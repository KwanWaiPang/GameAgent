import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CORRUGATION, corrugatedPanel, iso6346 } from '../src/render/depotFinish.ts';
import { createTracers, placeTracer } from '../src/render/tracers.ts';
import { createViewWeapon } from '../src/render/weapons.ts';

test('container codes keep a single ISO check digit', () => {
  assert.equal(iso6346('SLTU482915'), 0);
  assert.equal(iso6346('SLDU482193'), 8);
  assert.equal(iso6346('SLDU109477'), 4);
});

test('corrugated panels keep ridge depth inside the collision face', () => {
  const panel = corrugatedPanel(5.7, 2.26);
  panel.computeBoundingBox();
  const box = panel.boundingBox!;
  assert.ok(Math.abs(box.max.x - 2.85) < 1e-3);
  assert.ok(Math.abs(box.min.y + 1.13) < 1e-3);
  assert.ok(Math.abs(box.max.z - CORRUGATION.depth) < 1e-4);
  assert.ok(Math.abs(box.min.z) < 1e-6);
  const roof = corrugatedPanel(5.7, 2.4);
  roof.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
  roof.translate(0, 2.5 - CORRUGATION.depth, 0);
  roof.computeBoundingBox();
  assert.ok(Math.abs(roof.boundingBox!.max.y - 2.5) < 1e-3);
});

test('procedural rifles carry a red-dot tube and reticle', () => {
  for (const kind of ['rifle', 'm4'] as const) {
    const view = createViewWeapon(kind);
    assert.equal(view.userData.assetSource, 'procedural');
    assert.ok(view.getObjectByName('red-dot-tube'));
    assert.ok(view.getObjectByName('red-dot-reticle'));
    assert.ok(view.getObjectByName('red-dot-lens'));
  }
  assert.equal(createViewWeapon('pistol').getObjectByName('red-dot'), undefined);
});

test('tracer ribbons face the camera along the shot', () => {
  const [tracer] = createTracers(1);
  tracer.ax = 0; tracer.ay = 1.5; tracer.az = 0;
  tracer.bx = 0; tracer.by = 1.5; tracer.bz = -8;
  tracer.width = 0.04; tracer.life = tracer.max = 1;
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 2);
  placeTracer(tracer, camera);
  assert.ok(tracer.mesh.scale.y > 7);
  assert.equal(tracer.mesh.scale.x, 0.04);
  const material = tracer.mesh.material as THREE.ShaderMaterial;
  assert.equal(material.uniforms.uLife.value, 1);
});
