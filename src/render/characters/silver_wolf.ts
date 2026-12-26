import * as THREE from 'three';

// Pack wolves and the shaman's spirit form share the source file. Create a
// separate immutable coat for the pack without modifying that source, its
// bone weights, or the rare's fitted body. One per asset, never per spawn.
const coats = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const hides = new WeakMap<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();

function winterCoat(mesh: THREE.SkinnedMesh) {
  const src = mesh.geometry;
  const hit = coats.get(src);
  if (hit) return hit;
  const p = src.getAttribute('position');
  const j = src.getAttribute('skinIndex');
  const w = src.getAttribute('skinWeight');
  if (!p || !j || !w) return src;
  const positions = new Float32Array(p.count * 3);
  const colors = new Float32Array(p.count * 3);
  // Skin weights make continuous masks even where the head turns. Preserve
  // the eyes, feet and ear tips. Never displace paws or stretch the gait.
  const regions = mesh.skeleton.bones.map((b) => {
    if (b.name === 'Neck2' || b.name === 'Neck1') return 1;
    if (b.name === 'Chest' || b.name.startsWith('Scapula')) return 2;
    if (b.name === 'Head') return 3;
    if (b.name.startsWith('Spine') || b.name === 'Pelvis') return 4;
    if (b.name.startsWith('Tail')) return 5;
    return 0;
  });
  const weights = new Float32Array(6);
  for (let i = 0; i < p.count; i++) {
    weights.fill(0);
    for (let k = 0; k < 4; k++) weights[regions[j.getComponent(i, k)]] += w.getComponent(i, k);
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const mane = weights[1] + weights[2] * 0.55;
    const ventral = 1 - THREE.MathUtils.smoothstep(y, 0.04, 0.3);
    const silver =
      1.13 +
      weights[1] * 0.65 +
      weights[2] * 0.62 +
      weights[3] * 0.32 +
      weights[4] * 0.19 +
      weights[5] * 0.33 +
      ventral * 0.49;
    const saddle = 1 - weights[4] * 0.32 * (1 - ventral);
    positions[i * 3] = x * (1 + 0.19 * mane);
    positions[i * 3 + 1] = y + mane * (0.037 - 0.076 * ventral);
    positions[i * 3 + 2] = z - 0.021 * mane;
    colors[i * 3] = silver * saddle;
    colors[i * 3 + 1] = silver * saddle * 1.1;
    colors[i * 3 + 2] = silver * saddle * 1.28;
  }
  const geo = src.clone();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  coats.set(src, geo);
  return geo;
}

export function fitSilverWolf(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    const src = mesh.material as THREE.MeshStandardMaterial;
    if (!mesh.isSkinnedMesh || !src?.isMeshStandardMaterial) return;
    mesh.geometry = winterCoat(mesh);
    let coat = hides.get(src);
    if (!coat) {
      coat = src.clone();
      coat.vertexColors = true;
      coat.roughness = 0.88;
      coat.metalness = 0;
      hides.set(src, coat);
    }
    mesh.material = coat;
  });
}

/** Add anticipation, a quick snap and recovery to the authored attack.
 *  Work only on copied keys. Playback rate and damage timing are untouched. */
export function wolfBite(clip: THREE.AnimationClip) {
  const bite = clip.clone();
  if (clip.duration <= 0) return bite;
  const q = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const axis = new THREE.Vector3(1, 0, 0);
  for (const track of bite.tracks) {
    const bone = track.name.split('.')[0];
    const ear = bone === 'Ear_L' || bone === 'Ear_R';
    if (!track.name.endsWith('.quaternion') || !(ear || bone === 'Neck2' || bone === 'Head'))
      continue;
    for (let i = 1; i < track.times.length - 1; i++) {
      const t = track.times[i] / clip.duration;
      const weight = Math.sin(Math.PI * t);
      const angle = ear
        ? -0.32 * weight
        : (bone === 'Head' ? 0.22 : 0.12) * weight * Math.sin((t - 0.31) * 8);
      q.fromArray(track.values, i * 4)
        .multiply(turn.setFromAxisAngle(axis, angle))
        .normalize()
        .toArray(track.values, i * 4);
    }
  }
  return bite;
}
