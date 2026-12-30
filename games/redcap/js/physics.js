/**
 * Pure physics constants, collision helpers, and player kinematics for Redcap.
 * Zero DOM dependencies so it can be unit-tested directly in Node.
 */

export const TILE = 16;
export const VIEW_W = 256;
export const VIEW_H = 240;
export const STEP = 1 / 60;

// Solid tiles from all sides. Note: hidden blocks ('x', 'h') are NOT here;
// they only solidify when bumped from underneath while ascending.
export const SOLID = new Set("#=-Ic{}[]u?!@$UMbB");
export const HIDDEN_BLOCKS = new Set("xh");
export const ONEWAY = new Set("_"); // semi-solid canopy/bridge platforms (stand on top, jump through from below)
export const ICY = new Set("I");
export const HAZARD = new Set("L^");
export const WATER = new Set("~");

export const QITEM = {
  "?": "coin",
  "!": "powerup", // dynamic: mushroom when small, fire flower when big/fire
  "@": "flower",
  $: "star",
  U: "oneup",
  M: "multicoin", // 8-coin brick
  x: "coin",
  h: "oneup",
};

export const PLAYER_W = 12;
export const SMALL_H = 15;
export const BIG_H = 28;
export const DUCK_H = 15;

export const PHYS = {
  walkAcc: 0.058,
  runAcc: 0.092,
  decel: 0.078,
  skid: 0.165,
  iceAccMul: 0.48,
  iceDecel: 0.017,
  iceSkid: 0.05,
  airAccMul: 0.8,
  airReverseMul: 0.92,
  maxWalk: 1.65,
  maxRun: 2.75,
  maxSwim: 1.38,
  maxSwimRun: 1.68,
  gravHold: 0.132,
  gravApex: 0.098,
  gravRelease: 0.34,
  gravFall: 0.34,
  maxFall: 4.5,
  swimGrav: 0.052,
  swimStroke: 2.15,
  swimSurfaceHop: 3.55,
  swimMaxFall: 1.35,
  jumpSlow: 4.08,
  jumpMed: 4.48,
  jumpFast: 4.92,
  coyoteTime: 0.095,
  jumpBuffer: 0.115,
  cornerFixPx: 4,
  stompBounce: 3.5,
  stompBounceHigh: 5.05,
  springBounce: 5.4,
  springBounceHigh: 6.75,
};

export function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function isSolidTile(ch) {
  return SOLID.has(ch);
}

export function isHiddenTile(ch) {
  return HIDDEN_BLOCKS.has(ch);
}

export function isOneWayTile(ch) {
  return ONEWAY.has(ch);
}

/**
 * Compute speed-scaled jump impulse (standing -> walking -> full sprint).
 */
export function computeJumpVelocity(absVx) {
  if (absVx >= 2.05) return -PHYS.jumpFast;
  if (absVx >= 1.05) {
    const t = (absVx - 1.05) / 1.0;
    return -(PHYS.jumpMed + (PHYS.jumpFast - PHYS.jumpMed) * t);
  }
  const t = Math.min(1, absVx / 1.05);
  return -(PHYS.jumpSlow + (PHYS.jumpMed - PHYS.jumpSlow) * t);
}

/**
 * Check if a rectangle overlaps any solid tile in a tile getter function.
 */
export function overlapsSolid(tileAt, x, y, w, h) {
  const x0 = Math.floor(x / TILE);
  const x1 = Math.floor((x + w - 0.01) / TILE);
  const y0 = Math.floor(y / TILE);
  const y1 = Math.floor((y + h - 0.01) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (isSolidTile(tileAt(tx, ty))) return true;
    }
  }
  return false;
}

/**
 * Safely update player crouch state & hitbox height while keeping feet planted
 * and respecting overhead ceiling clearance.
 */
export function updateCrouchState(p, wantDown, tileAt) {
  if (p.power === "small") {
    p.duck = false;
    p.h = SMALL_H;
    return;
  }
  // Allow starting a crouch on ground, and preserve crouch while airborne if already crouched
  const targetDuck = p.onGround ? wantDown : p.duck;
  if (targetDuck && !p.duck) {
    const diff = BIG_H - DUCK_H;
    p.y += diff;
    p.h = DUCK_H;
    p.duck = true;
  } else if (!targetDuck && p.duck) {
    const diff = BIG_H - DUCK_H;
    // Check if there is enough overhead headroom to stand up
    if (!overlapsSolid(tileAt, p.x, p.y - diff, p.w, BIG_H)) {
      p.y -= diff;
      p.h = BIG_H;
      p.duck = false;
    } else {
      // Ceiling prevents standing — remain crouched
      p.duck = true;
      p.h = DUCK_H;
    }
  } else {
    p.h = p.duck ? DUCK_H : BIG_H;
  }
}

/**
 * Move an axis-aligned body against tile grid with optional corner correction,
 * one-way platforms, and hit-from-below hidden blocks.
 */
export function moveBody(body, dx, dy, tileAt, opts = {}) {
  const { allowCornerFix = false, allowHidden = false, onBump = null } = opts;

  if (dx !== 0) {
    body.x += dx;
    const x0 = Math.floor(body.x / TILE);
    const x1 = Math.floor((body.x + body.w - 0.01) / TILE);
    const y0 = Math.floor(body.y / TILE);
    const y1 = Math.floor((body.y + body.h - 0.01) / TILE);
    if (dx > 0) {
      for (let ty = y0; ty <= y1; ty++) {
        if (isSolidTile(tileAt(x1, ty))) {
          body.x = x1 * TILE - body.w;
          body.vx = 0;
          return "right";
        }
      }
    } else {
      for (let ty = y0; ty <= y1; ty++) {
        if (isSolidTile(tileAt(x0, ty))) {
          body.x = (x0 + 1) * TILE;
          body.vx = 0;
          return "left";
        }
      }
    }
  }

  if (dy !== 0) {
    const prevY = body.y;
    const prevBottom = prevY + body.h;
    body.y += dy;
    const nx0 = Math.floor(body.x / TILE);
    const nx1 = Math.floor((body.x + body.w - 0.01) / TILE);
    const ny0 = Math.floor(body.y / TILE);
    const ny1 = Math.floor((body.y + body.h - 0.01) / TILE);

    if (dy > 0) {
      for (let tx = nx0; tx <= nx1; tx++) {
        const ch = tileAt(tx, ny1);
        const tileTop = ny1 * TILE;
        const hitOneWay = isOneWayTile(ch) && prevBottom <= tileTop + 3.5;
        if (isSolidTile(ch) || hitOneWay) {
          body.y = tileTop - body.h;
          body.vy = 0;
          body.onGround = true;
          return "down";
        }
      }
    } else {
      // Ascending: check solid tiles and hidden blocks hit strictly from below
      const hitCols = [];
      for (let tx = nx0; tx <= nx1; tx++) {
        const ch = tileAt(tx, ny0);
        const tileBottom = (ny0 + 1) * TILE;
        const hitHidden = allowHidden && isHiddenTile(ch) && prevY >= tileBottom - 3.5;
        if (isSolidTile(ch) || hitHidden) {
          hitCols.push({ tx, ch, hidden: hitHidden });
        }
      }

      if (hitCols.length > 0) {
        // Horizontal corner correction: if only grazing one corner by <= cornerFixPx
        // and it's a normal solid block (not a ? block the player wants to bump),
        // gently nudge around the corner to preserve jump flow!
        if (allowCornerFix && hitCols.length === 1 && !hitCols[0].hidden && !QITEM[hitCols[0].ch]) {
          const hitTx = hitCols[0].tx;
          const tileLeft = hitTx * TILE;
          const tileRight = tileLeft + TILE;
          const overlapLeft = body.x + body.w - tileLeft;
          const overlapRight = tileRight - body.x;

          if (overlapLeft > 0 && overlapLeft <= PHYS.cornerFixPx && !isSolidTile(tileAt(hitTx - 1, ny0))) {
            const shiftedX = tileLeft - body.w - 0.02;
            if (!overlapsSolid(tileAt, shiftedX, body.y, body.w, body.h)) {
              body.x = shiftedX;
              return null;
            }
          } else if (overlapRight > 0 && overlapRight <= PHYS.cornerFixPx && !isSolidTile(tileAt(hitTx + 1, ny0))) {
            const shiftedX = tileRight + 0.02;
            if (!overlapsSolid(tileAt, shiftedX, body.y, body.w, body.h)) {
              body.x = shiftedX;
              return null;
            }
          }
        }

        body.y = (ny0 + 1) * TILE;
        body.vy = 0;
        if (onBump) {
          // Pick the tile closest to body center for natural single-block bump
          const cx = body.x + body.w * 0.5;
          hitCols.sort((a, b) => Math.abs((a.tx + 0.5) * TILE - cx) - Math.abs((b.tx + 0.5) * TILE - cx));
          onBump(hitCols[0].tx, ny0, body);
        }
        return "up";
      }
    }
  }
  return null;
}
