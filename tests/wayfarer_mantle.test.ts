import * as THREE from 'three';
import { expect, it } from 'vitest';
import { travelLayers, WayfarerMantle } from '../src/render/characters/wayfarer_mantle';

it('does not cover a hidden helm, replace real gear or mutate the outfit', () => {
  const worn = Object.freeze({ head: null, chest: 'earned', feet: null, arms: null });
  expect(
    travelLayers(worn, {
      head: 'helm',
      chest: 'shirt',
      feet: 'boots',
      arms: 'pads',
      weapon: 'bow',
    }),
  ).toEqual({ head: null, chest: 'earned', feet: 'boots', arms: 'pads' });
  expect(worn.feet).toBeNull();
});

it('mounts on a chest, reuses geometry and settles on reduced motion', () => {
  const body = new THREE.Group();
  expect(WayfarerMantle.attach(body, 'player_hunter', 'male')).toBeNull();
  const chest = new THREE.Bone();
  chest.name = 'chest';
  body.add(chest);
  const a = WayfarerMantle.attach(body, 'player_hunter', 'male');
  WayfarerMantle.attach(body, 'player_hunter', 'female');
  const [m, n] = chest.children as THREE.Mesh[];
  expect(m.geometry).toBe(n.geometry);
  expect(m.geometry.getAttribute('position').count).toBeLessThan(800);
  expect(m.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
  a?.update(0.1, true, false);
  expect(m.rotation.x).toBeGreaterThan(0.1);
  expect(n.rotation.x).toBe(0);
  a?.update(0.1, true, true);
  expect(m.rotation.x).toBe(0);
});
