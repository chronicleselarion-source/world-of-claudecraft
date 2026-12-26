// One draw on the local rig. Pleats, woven border and compass share the same
// surface; hinge motion follows the chest without adding a bone to the skin.
import * as THREE from 'three';
import type { WocWorn } from './woc_parts_core';

const dyes: Record<string, number> = {
  warrior: 0x244a96,
  paladin: 0x295ab6,
  hunter: 0x165873,
  rogue: 0x423e78,
  priest: 0x516cb5,
  mage: 0x3548a4,
  druid: 0x24604e,
  warlock: 0x582e69,
  shaman: 0x256886,
};
const gold = new THREE.Color(0xedbc64);
const silk = new THREE.Color(0xffedb5);
const shade = new THREE.Color(0x9a582b);
const cloth = new THREE.MeshStandardMaterial({
  name: 'wayfarer',
  side: THREE.DoubleSide,
  vertexColors: true,
  roughness: 0.73,
  metalness: 0.09,
});
const cache = new Map<number, THREE.BufferGeometry>();

/** Cosmetic underlayers only. Never cover a face, spawn a weapon or mutate
 *  the equipped-item snapshot (the paperdoll and stats keep the real slots). */
export function travelLayers(worn: WocWorn, kit: WocWorn): WocWorn {
  const result = { ...worn };
  for (const slot of ['chest', 'arms', 'hands', 'waist', 'feet']) {
    if (!result[slot] && kit[slot]) result[slot] = kit[slot];
  }
  return result;
}

function mantleGeometry(dye: number) {
  const existing = cache.get(dye);
  if (existing) return existing;
  const color = new THREE.Color(dye);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  // u spans the shoulders, t runs down to the centre point of the hem.
  function point(u: number, t: number, paint: THREE.Color, light: number, lift = 0) {
    const wave = Math.cos(12.56 * u + 0.32 * t) * (0.008 + t * 0.006);
    const x = u * (0.139 + t * 0.043 + 0.014 * Math.cos(t * 6)) + 0.016 * t * t;
    const y = -0.61 * t + (0.092 * u * u - 0.028 * Math.cos(8 * u)) * t * t - 0.016 * u * u;
    const z =
      -0.052 * Math.sin(Math.min(1, t * 3.1) * 1.57) - 0.093 * t + wave + 0.046 * u * u - lift;
    positions.push(x, y, z);
    colors.push(paint.r * light, paint.g * light, paint.b * light);
    return positions.length / 3 - 1;
  }
  const steps = [
    -1,
    -0.98,
    -0.942,
    -0.92,
    -0.9,
    ...Array.from({ length: 25 }, (_, i) => (i - 12) / 14),
    0.9,
    0.92,
    0.942,
    0.98,
    1,
  ];
  const rows = [
    0, 0.02, 0.04, 0.085, 0.14, 0.24, 0.37, 0.55, 0.72, 0.87, 0.923, 0.93, 0.958, 0.974, 1,
  ];
  for (let j = 0; j < rows.length; j++) {
    for (let i = 0; i < steps.length; i++) {
      const t = rows[j];
      const u = steps[i];
      const edge = Math.abs(u);
      const trim = (edge >= 0.942 && edge <= 0.98) || j === 1 || j === 12 || j === 13;
      const seam = edge === 0.9 || j === 10;
      const v = point(
        u,
        t,
        trim ? gold : seam ? shade : color,
        (0.88 - Math.cos(12.56 * u + 0.32 * t) * 0.27) * (1.12 - 0.42 * t),
      );
      if (i && j) {
        const a = v - steps.length;
        indices.push(a - 1, a, v, v, v - 1, a - 1);
      }
    }
  }
  // Faceted brass embroidery. Close to the fabric rather than a floating badge.
  function rosette(cx: number, cy: number, radius: number) {
    const c = point(cx, cy, silk, 1.3, 0.024);
    for (let i = 0; i < 16; i++) {
      const ray = (k: number) => {
        const a = (k * Math.PI) / 8;
        const r = radius * (k % 2 ? 0.23 : k % 4 ? 0.53 : k % 8 ? 0.79 : 1);
        return point(
          cx + Math.sin(a) * r,
          cy + Math.cos(a) * r * 0.33,
          k % 2 ? shade : gold,
          1,
          0.018,
        );
      };
      indices.push(c, ray(i), ray(i + 1));
    }
  }
  rosette(0, 0.56, 0.37);
  rosette(0, 0.795, 0.102);
  rosette(-0.74, 0.86, 0.087);
  rosette(0.74, 0.86, 0.087);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  cache.set(dye, geo);
  return geo;
}

export class WayfarerMantle {
  private phase = 0;
  private flare = 0;
  private constructor(private readonly mesh: THREE.Mesh) {}

  static attach(model: THREE.Object3D, key: string, fit: string) {
    const chest = model.getObjectByName('chest');
    if (!chest) return null;
    const family = key.split('_')[1];
    const mesh = new THREE.Mesh(mantleGeometry(dyes[family] ?? dyes.warrior), cloth);
    mesh.name = 'wayfarer_mantle';
    mesh.position.set(0, 0.119, fit === 'female' ? -0.066 : -0.082);
    mesh.scale.x = fit === 'female' ? 0.83 : 1;
    mesh.userData.skinAtlasTarget = false;
    mesh.userData.bodyMesh = true;
    mesh.frustumCulled = false;
    chest.add(mesh);
    return new WayfarerMantle(mesh);
  }

  update(dt: number, moving: boolean, still: boolean) {
    this.phase = still
      ? 0
      : (this.phase + Math.min(dt, 0.1) * (moving ? 7.3 : 1.75)) % (Math.PI * 2);
    this.flare = still ? 0 : THREE.MathUtils.damp(this.flare, moving ? 1 : 0, 7.5, dt);
    this.mesh.rotation.x = this.flare * 0.37 + Math.sin(this.phase) * (0.027 + 0.063 * this.flare);
    this.mesh.rotation.z = Math.sin(this.phase * 2) * (0.013 + 0.043 * this.flare);
  }
}
