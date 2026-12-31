/**
 * Deterministic, stateless combat rules, tactical surround AI, elite poise,
 * and Lu Bu multi-phase boss mechanics. Neither rendering nor global state live here.
 */

export function chooseEnemyStrike(kind, hpRatio = 1, random = Math.random, context = {}) {
  if (kind === 'boss') {
    const enraged = hpRatio <= 0.55;
    const dist = Number(context.distance) || 0;

    // Long-range gap closer: Sky-Splitting Leap Slam (天崩跃斩)
    if (dist > 5.6 && context.lastType !== 'leap' && random() < (enraged ? 0.72 : 0.52)) {
      return {
        type: 'leap',
        clip: 'shockwave',
        windup: enraged ? 0.78 : 0.94,
        reach: 3.6,
        minReach: 0,
        arc: Math.PI * 2,
        damage: enraged ? 27 : 22,
        lunge: Math.min(9.5, Math.max(3.2, dist - 1.4)),
        recovery: enraged ? 1.55 : 1.95,
        label: '天崩跃斩',
      };
    }

    const roll = random();
    if (roll < (enraged ? 0.38 : 0.18)) {
      return {
        type: 'shockwave',
        clip: 'shockwave',
        windup: enraged ? 0.95 : 1.16,
        reach: 5.8,
        minReach: 1.0,
        arc: Math.PI * 2,
        damage: enraged ? 29 : 24,
        lunge: 0,
        recovery: enraged ? 1.95 : 2.3,
        label: '方天裂地',
      };
    }
    if (roll < 0.7) {
      return {
        type: 'cleave',
        clip: 'cleave',
        windup: enraged ? 0.56 : 0.84,
        reach: 4.75,
        minReach: 0,
        arc: 2.65,
        damage: enraged ? 23 : 18,
        lunge: 1.35,
        recovery: enraged ? 1.1 : 1.65,
        chainFollowup: enraged && !context.isChain,
        label: enraged ? '鬼神横扫' : '横扫千军',
      };
    }
    return {
      type: 'thrust',
      clip: 'thrust',
      windup: enraged ? 0.46 : 0.66,
      reach: 4.3,
      minReach: 0,
      arc: 1.08,
      damage: enraged ? 21 : 16,
      lunge: 2.1,
      recovery: enraged ? 0.95 : 1.45,
      label: '飞将突刺',
    };
  }

  const elite = kind === 'elite';
  if (elite && context.allowVariety && random() < 0.52) {
    return {
      type: 'cleave',
      clip: 'cleave',
      windup: 0.72,
      reach: 3.15,
      minReach: 0,
      arc: 2.25,
      damage: 14,
      lunge: 0.85,
      recovery: 1.55,
      label: '重戟横扫',
    };
  }
  return {
    type: 'thrust',
    clip: 'thrust',
    windup: elite ? 0.62 : 0.74,
    reach: elite ? 2.95 : 2.55,
    minReach: 0,
    arc: elite ? 1.75 : 1.6,
    damage: elite ? 12 : 7,
    lunge: elite ? 0.75 : 0.55,
    recovery: elite ? 1.42 : 1.78,
    label: elite ? '精锐突刺' : '长矛突刺',
  };
}

/** Yaw zero points towards negative Z, matching the existing battle controller. */
export function hitInStrike(strike, attacker, target, yaw) {
  if (!strike) return false;
  const dx = target.x - attacker.x;
  const dz = target.z - attacker.z;
  const dist = Math.hypot(dx, dz);
  if (dist > strike.reach) return false;
  if (strike.type === 'shockwave') return dist >= (strike.minReach ?? 1.0);
  if (strike.type === 'leap' || strike.arc >= Math.PI * 1.99) return true;
  const angle = Math.atan2(-dx, -dz);
  const delta = Math.atan2(Math.sin(angle - yaw), Math.cos(angle - yaw));
  return Math.abs(delta) <= strike.arc * 0.5;
}

export function canParry(parryRemaining, playerPosition, playerYaw, enemyPosition) {
  if (parryRemaining <= 0) return false;
  const dx = enemyPosition.x - playerPosition.x;
  const dz = enemyPosition.z - playerPosition.z;
  if (Math.hypot(dx, dz) > 5.0) return false;
  const direction = Math.atan2(-dx, -dz);
  const delta = Math.atan2(Math.sin(direction - playerYaw), Math.cos(direction - playerYaw));
  return Math.abs(delta) <= 1.36;
}

/** Wave engagement director: prevents unfair simultaneous pile-ons while keeping pressure active. */
export function canEnemyEngage(attackingNearby, kind) {
  if (kind === 'boss') return attackingNearby < 3;
  if (kind === 'elite') return attackingNearby < 2;
  return attackingNearby < 2;
}

/**
 * Tactical surround & flanking steering:
 * Distributes enemies into angular slots around the player so outer troops circle and flank
 * instead of clumping into a single conga line.
 */
export function computeSurroundMove(enemy, slotIndex, totalActive, playerPos, elapsed = 0) {
  const ex = enemy.x ?? enemy.model?.position?.x ?? 0;
  const ez = enemy.z ?? enemy.model?.position?.z ?? 0;
  const toPlayerX = playerPos.x - ex;
  const toPlayerZ = playerPos.z - ez;
  const dist = Math.max(0.01, Math.hypot(toPlayerX, toPlayerZ));

  if (enemy.kind === 'boss') {
    return {
      vx: toPlayerX / dist,
      vz: toPlayerZ / dist,
      flanking: false,
      desiredDist: (enemy.reach || 3.3) * 0.85,
    };
  }

  // First 3 closest/indexed enemies press directly; remaining enemies fan out to surround ring
  const isVanguard = slotIndex < 3 || totalActive <= 3;
  const ringSlots = Math.max(4, totalActive);
  const goldenAngle = (slotIndex * 2.39996) % (Math.PI * 2);
  const orbitDrift = Math.sin(elapsed * 0.55 + (enemy.id || slotIndex) * 1.7) * 0.45;
  const slotAngle = goldenAngle + orbitDrift;
  const standoff = isVanguard ? (enemy.reach || 2.2) * 0.82 : 3.7 + (slotIndex % 3) * 0.65;

  const goalX = playerPos.x + Math.sin(slotAngle) * standoff;
  const goalZ = playerPos.z + Math.cos(slotAngle) * standoff;
  let gx = goalX - ex;
  let gz = goalZ - ez;
  const gLen = Math.hypot(gx, gz);

  if (gLen < 0.35 && !isVanguard) {
    // Strafe tangentially when holding surround position
    const dir = (enemy.id || slotIndex) % 2 === 0 ? 1 : -1;
    gx = (-toPlayerZ / dist) * dir * 0.65;
    gz = (toPlayerX / dist) * dir * 0.65;
  } else if (gLen > 0.01) {
    gx /= gLen;
    gz /= gLen;
  }
  void ringSlots;
  return {
    vx: gx,
    vz: gz,
    flanking: !isVanguard,
    desiredDist: standoff,
  };
}

/**
 * Elite ironclad frontal poise: resists light combo hits 1-2 from the front unless stunned,
 * winding up, flanked, or struck by Light-3 / Heavy / Riposte / Musou.
 */
export function evaluateArmorHit(enemy, attack, attackerPos) {
  if (enemy.kind !== 'elite' || enemy.stun > 0 || enemy.windup > 0 || enemy.guardBroken) {
    return { guarded: false, damageScale: 1, stunScale: 1, knockScale: 1 };
  }
  const breaker = attack.kind === 'heavy' || attack.kind === 'skill' || attack.riposte || (attack.tier ?? 0) >= 2;
  const ex = enemy.model ? enemy.model.position.x : enemy.x;
  const ez = enemy.model ? enemy.model.position.z : enemy.z;
  const eyaw = enemy.model ? enemy.model.rotation.y : (enemy.yaw || 0);
  const dx = attackerPos.x - ex;
  const dz = attackerPos.z - ez;
  const angleToAttacker = Math.atan2(-dx, -dz);
  const delta = Math.atan2(Math.sin(angleToAttacker - eyaw), Math.cos(angleToAttacker - eyaw));
  const frontal = Math.abs(delta) <= 1.18;

  if (!frontal) {
    return { guarded: false, damageScale: 1.15, stunScale: 1.1, knockScale: 1 };
  }
  if (breaker) {
    return { guarded: false, guardBreak: true, damageScale: 1.1, stunScale: 1.25, knockScale: 1.15 };
  }
  return { guarded: true, damageScale: 0.52, stunScale: 0.32, knockScale: 0.3 };
}

/**
 * Boss Posture / Stagger accumulation (架势破防系统).
 */
export function accumulateBossPosture(currentPosture, maxPosture, eventKind = 'light') {
  const gain = eventKind === 'parry'
    ? 38
    : eventKind === 'skill'
      ? 34
      : eventKind === 'heavy'
        ? 24
        : eventKind === 'light3'
          ? 14
          : 7;
  const next = currentPosture + gain;
  if (next >= maxPosture) {
    return { posture: 0, broken: true };
  }
  return { posture: next, broken: false };
}
