import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const source = readFileSync(new URL('./character-assets.js', import.meta.url), 'utf8');
const { matchAnimationClips, resolveFallbackState } = await import('data:text/javascript,' + encodeURIComponent(source));
const clips = ['Idle', 'Walking', 'Run', 'Attack01', 'Attack02', 'Attack03', 'PowerStrike', 'Parry', 'Roll', 'HitReact', 'Death']
  .map((name) => ({ name, duration: 1 }));

test('maps named animation clips independently of case, including 3-stage combos and parry', () => {
  const states = matchAnimationClips(clips, { heavy: 'PowerStrike' });
  assert.equal(states.idle.name, 'Idle');
  assert.equal(states.walk.name, 'Walking');
  assert.equal(states.run.name, 'Run');
  assert.equal(states.attack.name, 'Attack01');
  assert.equal(states.attack1.name, 'Attack01');
  assert.equal(states.attack2.name, 'Attack02');
  assert.equal(states.attack3.name, 'Attack03');
  assert.equal(states.heavy.name, 'PowerStrike');
  assert.equal(states.parry.name, 'Parry');
  assert.equal(states.dodge.name, 'Roll');
  assert.equal(states.hit.name, 'HitReact');
  assert.equal(states.death.name, 'Death');
});

test('does not silently invent missing required clips', () => {
  const states = matchAnimationClips([{ name: 'Idle' }]);
  assert.equal(states.idle.name, 'Idle');
  assert.equal(states.walk, undefined);
  assert.equal(states.attack, undefined);
});

test('custom clip names override fallback aliases', () => {
  const states = matchAnimationClips([{ name: 'Attack01' }, { name: 'MyUltimate' }], { skill: 'MyUltimate' });
  assert.equal(states.skill.name, 'MyUltimate');
});

test('resolveFallbackState gracefully falls back when optional clips are absent', () => {
  const minimal = { idle: 'I', walk: 'W', attack: 'A' };
  assert.equal(resolveFallbackState(minimal, 'run'), 'W');
  assert.equal(resolveFallbackState(minimal, 'attack2'), 'A');
  assert.equal(resolveFallbackState(minimal, 'attack3'), 'A');
  assert.equal(resolveFallbackState(minimal, 'shockwave'), 'A');
  assert.equal(resolveFallbackState(minimal, 'parry'), 'I');
});

test('shipped manifest and Three Kingdoms GLB binaries are valid glTF 2.0 rigged assets', () => {
  const manifest = JSON.parse(readFileSync(new URL('./assets/characters/manifest.json', import.meta.url), 'utf8'));
  for (const kind of ['hero', 'boss', 'soldier', 'elite']) {
    const entry = manifest.characters[kind];
    assert.ok(entry?.file, `manifest missing ${kind}`);
    const glbUrl = new URL(entry.file, import.meta.url);
    assert.ok(existsSync(glbUrl), `missing GLB file for ${kind}`);
    const buf = readFileSync(glbUrl);
    assert.equal(buf.readUInt32LE(0), 0x46546c67, 'invalid glTF magic');
    assert.equal(buf.readUInt32LE(4), 2, 'expected glTF version 2');
    assert.equal(buf.readUInt32LE(8), buf.byteLength, 'GLB length mismatch');
    const jsonLen = buf.readUInt32LE(12);
    assert.equal(buf.readUInt32LE(16), 0x4e4f534a, 'expected JSON chunk');
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
    assert.ok(gltf.skins?.length >= 1, `${kind} missing skin`);
    assert.ok(gltf.skins[0].joints.length >= 20, `${kind} skeleton too simple`);
    assert.ok(gltf.nodes.some((n) => n.name === 'WeaponTip'), `${kind} missing WeaponTip socket`);
    const mapped = matchAnimationClips(gltf.animations, entry.clips);
    assert.ok(mapped.idle && mapped.walk && mapped.attack, `${kind} missing required Idle/Walk/Attack clips`);
    assert.ok(mapped.hit && mapped.death, `${kind} missing Hit/Death clips`);
  }
});
