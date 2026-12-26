import * as THREE from 'three';
import { expect, it } from 'vitest';
import { fitSilverWolf, wolfBite } from '../src/render/characters/silver_wolf';

it('leaves the shared rig alone, with a fuller ruff and stationary paws on the pack variant', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0.1, 0.2, 0.5, -0.1, 0.2, 0.5, 0, -0.5, 0.2], 3),
  );
  geometry.setAttribute(
    'skinIndex',
    new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], 4),
  );
  geometry.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4),
  );
  const bones = ['Neck1', 'FrontPaw_L'].map((name) => {
    const b = new THREE.Bone();
    b.name = name;
    return b;
  });
  const material = new THREE.MeshStandardMaterial();
  const wolf = new THREE.SkinnedMesh(geometry, material);
  wolf.bind(new THREE.Skeleton(bones));
  const packmate = wolf.clone();
  fitSilverWolf(wolf);
  fitSilverWolf(packmate);
  expect(wolf.geometry).toBe(packmate.geometry);
  expect(wolf.geometry.getAttribute('position').getX(0)).toBeGreaterThan(0.11);
  expect(wolf.geometry.getAttribute('position').getY(2)).toBe(-0.5);
  expect(geometry.getAttribute('color')).toBeUndefined();
  expect(material.vertexColors).toBe(false);
  expect(wolf.material.vertexColors).toBe(true);
});

it('adds a snap between the original bite endpoints, without changing duration or source', () => {
  const q = [0, 0, 0, 1];
  const track = new THREE.QuaternionKeyframeTrack(
    'Head.quaternion',
    [0, 0.5, 1],
    [...q, ...q, ...q],
  );
  const clip = new THREE.AnimationClip('Attack', 1, [track]);
  const bite = wolfBite(clip);
  const values = Array.from(bite.tracks[0].values);
  expect(bite.duration).toBe(clip.duration);
  expect(values.slice(0, 4)).toEqual(q);
  expect(values.slice(-4)).toEqual(q);
  expect(values[4]).not.toBe(0);
  expect(track.values[4]).toBe(0);
});
