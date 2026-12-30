import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Simulation } from '../src/game/simulation.ts';
import { DEFAULT_SETTINGS, EMPTY_INPUT } from '../src/game/types.ts';
import { playableMaps, setActiveMap } from '../src/game/map.ts';
import { defenseWave, DEFENSE_UPGRADES, mapPlayableModes, modeForMap } from '../src/game/offlineModes.ts';
import { wallDistance } from '../src/game/collision.ts';
import { SOUND_LIBRARY } from '../src/render/audio.ts';
import { renderProceduralSound } from '../src/render/proceduralAudio.ts';

test('procedural maps and expanded offline mode matrix are self-contained', () => {
  assert.deepEqual(
    playableMaps(false).map(m => m.id),
    ['desert', 'snow', 'canyon'],
  );

  for (const id of ['desert', 'canyon'] as const) {
    setActiveMap(id);
    assert.deepEqual(mapPlayableModes(id), [
      'deathmatch',
      'bounty',
      'demolition',
      'defense',
      'armsRace',
      'pistolOnly',
      'knifeOnly',
    ]);
    assert.equal(modeForMap('demolition', id), 'demolition');
    assert.equal(modeForMap('bounty', id), 'bounty');
    assert.equal(modeForMap('hostageRescue', id), 'deathmatch');
  }

  setActiveMap('snow');
  assert.deepEqual(mapPlayableModes('snow'), [
    'deathmatch',
    'bounty',
    'defense',
    'armsRace',
    'pistolOnly',
    'knifeOnly',
  ]);
  assert.equal(modeForMap('bounty', 'snow'), 'bounty');
  assert.equal(modeForMap('demolition', 'snow'), 'deathmatch');

  setActiveMap('desert');
});

test('demolition bomb sites on desert and canyon are open and plantable', () => {
  for (const id of ['desert', 'canyon'] as const) {
    setActiveMap(id);
    const sim = new Simulation(19);
    sim.start('demolition');
    assert.equal(sim.state.sites.length, 2);

    for (const site of sim.state.sites) {
      // Ensure site center is not trapped inside a solid box
      assert.ok(wallDistance(site.x, 1.0, site.z, 0, 1, 0) > 3);
    }

    const carrier = sim.state.actors.find(a => a.hasBomb)!;
    assert.ok(carrier);
    // Freeze bots and plant on Site A
    for (const a of sim.state.actors) a.player = true;
    sim.state.player = carrier;
    const siteA = sim.state.sites[0];
    Object.assign(carrier, { x: siteA.x, z: siteA.z, y: 0, groundY: 0, moving: false });

    for (let i = 0; i < 210; i++) {
      sim.update(1 / 60, { ...EMPTY_INPUT, interact: true });
    }
    assert.equal(sim.state.bomb.status, 'planted');
    assert.equal(sim.state.phase, 'planted');
  }
  setActiveMap('desert');
});

test('defense mode supports 6 tactical upgrades and spawns wave 4 & 8 bosses', () => {
  setActiveMap('canyon');
  assert.equal(Object.keys(DEFENSE_UPGRADES).length, 6);
  const w4 = defenseWave(4);
  const w8 = defenseWave(8);
  assert.equal(w4[0].isBoss, true);
  assert.equal(w4[0].health, 260);
  assert.equal(w8[0].isBoss, true);
  assert.equal(w8[0].health, 400);

  const sim = new Simulation(11);
  sim.start('defense');
  sim.state.defense!.upgradePending = true;
  sim.state.defense!.health = 60;
  assert.equal(sim.chooseDefenseUpgrade('fortify'), true);
  assert.equal(sim.state.defense!.health, 85);

  sim.state.defense!.upgradePending = true;
  const beforeMoney = sim.state.player.money;
  assert.equal(sim.chooseDefenseUpgrade('bounty'), true);
  assert.equal(sim.state.player.money, beforeMoney + 600);

  sim.state.defense!.completed = 3;
  assert.equal(sim.startDefenseWave(), true);
  const boss = sim.state.actors.find(a => a.team === 'red' && a.isBoss);
  assert.ok(boss);
  assert.equal(boss.health, 260);
  assert.equal(boss.maxHealth, 260);
  setActiveMap('desert');
});

test('procedural audio synthesizer renders valid PCM for all 56 sound assets', () => {
  assert.equal(SOUND_LIBRARY.length, 56);
  for (const id of SOUND_LIBRARY) {
    const pcm = renderProceduralSound(id, 22050);
    assert.ok(pcm.length > 500, `${id} should produce non-empty PCM`);
    let peak = 0;
    for (let i = 0; i < pcm.length; i++) {
      assert.ok(Number.isFinite(pcm[i]), `${id} sample ${i} must be finite`);
      const av = Math.abs(pcm[i]);
      if (av > peak) peak = av;
    }
    assert.ok(peak > 0.05 && peak <= 1.0, `${id} peak ${peak} out of range`);
  }
});

test('a short bot match stays in play across difficulty levels', () => {
  setActiveMap('desert');
  for (const difficulty of ['rookie', 'normal', 'veteran'] as const) {
    const sim = new Simulation(7, { ...DEFAULT_SETTINGS, difficulty });
    sim.start('deathmatch');
    for (let i = 0; i < 120; i++) sim.update(1 / 60, EMPTY_INPUT);
    assert.equal(sim.state.phase, 'playing');
    assert.ok(sim.state.actors.length >= 4);
  }
});

test('rifle fire spends a round, tracks combat stats, and reload refills it', () => {
  setActiveMap('desert');
  const sim = new Simulation(3);
  sim.start('deathmatch');
  const player = sim.state.player;
  player.guns.rifle.cooldown = 0;
  assert.equal(sim.fire(player), true);
  assert.equal(player.guns.rifle.ammo, 29);
  assert.equal(sim.state.playerStats?.shotsFired, 1);
  player.guns.rifle.ammo = 0;
  assert.equal(sim.reload(player), true);
  for (let i = 0; i < 160; i++) sim.update(1 / 60, EMPTY_INPUT);
  assert.equal(player.guns.rifle.ammo, 30);
});
