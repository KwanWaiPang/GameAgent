import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseEnemyStrike,
  hitInStrike,
  canParry,
  canEnemyEngage,
  computeSurroundMove,
  evaluateArmorHit,
  accumulateBossPosture,
} from './combat-director.js';

test('boss moves to more dangerous but telegraphed phase under half health', () => {
  const ordinary = chooseEnemyStrike('boss', 1, () => 0.1);
  const enraged = chooseEnemyStrike('boss', 0.49, () => 0.1);
  assert.equal(ordinary.type, 'shockwave');
  assert.equal(enraged.type, 'shockwave');
  assert.ok(enraged.damage > ordinary.damage);
  assert.ok(enraged.windup > 0.5);
});

test('shockwave covers its ring, but not the safe center', () => {
  const attack = chooseEnemyStrike('boss', 1, () => 0);
  assert.ok(hitInStrike(attack, { x: 0, z: 0 }, { x: 5, z: 0 }, 0));
  assert.ok(!hitInStrike(attack, { x: 0, z: 0 }, { x: 0.3, z: 0.2 }, 0));
  assert.ok(!hitInStrike(attack, { x: 0, z: 0 }, { x: 10, z: 0 }, 0));
});

test('boss closes long distance with leap slam covering landing circle', () => {
  const leap = chooseEnemyStrike('boss', 0.5, () => 0.2, { distance: 8.5, lastType: 'cleave' });
  assert.equal(leap.type, 'leap');
  assert.ok(leap.lunge >= 3.2);
  assert.ok(hitInStrike(leap, { x: 0, z: 0 }, { x: 0.2, z: 0.2 }, 0));
  assert.ok(hitInStrike(leap, { x: 0, z: 0 }, { x: 3.2, z: 0 }, 0));
  assert.ok(!hitInStrike(leap, { x: 0, z: 0 }, { x: 5.0, z: 0 }, 0));
});

test('front arc and rear angle are both tested', () => {
  const attack = chooseEnemyStrike('soldier');
  assert.ok(hitInStrike(attack, { x: 0, z: 0 }, { x: 0, z: -2 }, 0));
  assert.ok(!hitInStrike(attack, { x: 0, z: 0 }, { x: 0, z: 2 }, 0));
});

test('parry requires front-facing attacker and valid timing', () => {
  assert.ok(canParry(0.1, { x: 0, z: 0 }, 0, { x: 0, z: -2 }));
  assert.ok(!canParry(0.1, { x: 0, z: 0 }, 0, { x: 0, z: 2 }));
  assert.ok(!canParry(0, { x: 0, z: 0 }, 0, { x: 0, z: -2 }));
});

test('small groups do not all engage at once', () => {
  assert.ok(canEnemyEngage(1, 'soldier'));
  assert.ok(!canEnemyEngage(2, 'soldier'));
  assert.ok(canEnemyEngage(2, 'boss'));
});

test('surround director spreads outer enemies into flanking ring instead of single line', () => {
  const vanguard = computeSurroundMove({ id: 1, kind: 'soldier', x: 0, z: -6, reach: 2.1 }, 0, 8, { x: 0, z: 0 }, 1.0);
  const flankerA = computeSurroundMove({ id: 4, kind: 'soldier', x: 0, z: -6, reach: 2.1 }, 4, 8, { x: 0, z: 0 }, 1.0);
  const flankerB = computeSurroundMove({ id: 5, kind: 'soldier', x: 0, z: -6, reach: 2.1 }, 5, 8, { x: 0, z: 0 }, 1.0);
  assert.equal(vanguard.flanking, false);
  assert.equal(flankerA.flanking, true);
  assert.ok(flankerA.desiredDist > vanguard.desiredDist);
  assert.notEqual(Math.round(flankerA.vx * 100), Math.round(flankerB.vx * 100));
});

test('elite frontal poise reduces light 1-2 damage and shatters on heavy or flank', () => {
  const elite = { kind: 'elite', stun: 0, windup: 0, guardBroken: false, x: 0, z: 0, yaw: 0 };
  const frontPos = { x: 0, z: -2 };
  const rearPos = { x: 0, z: 2 };
  const light1 = evaluateArmorHit(elite, { kind: 'light', tier: 0 }, frontPos);
  assert.equal(light1.guarded, true);
  assert.ok(light1.damageScale < 0.7);

  const heavy = evaluateArmorHit(elite, { kind: 'heavy', tier: 0 }, frontPos);
  assert.equal(heavy.guarded, false);
  assert.equal(heavy.guardBreak, true);

  const backstab = evaluateArmorHit(elite, { kind: 'light', tier: 0 }, rearPos);
  assert.equal(backstab.guarded, false);
  assert.ok(backstab.damageScale > 1);
});

test('boss posture accumulates and triggers stagger break at threshold', () => {
  let state = accumulateBossPosture(0, 100, 'parry');
  assert.equal(state.broken, false);
  assert.equal(state.posture, 38);
  state = accumulateBossPosture(state.posture, 100, 'parry');
  assert.equal(state.broken, false);
  state = accumulateBossPosture(state.posture, 100, 'heavy');
  assert.equal(state.broken, true);
  assert.equal(state.posture, 0);
});
