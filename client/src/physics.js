export const PLAYER_RADIUS = 0.4;
export const PLAYER_HEIGHT = 1.8;
export const EYE_HEIGHT = 1.62;
export const GRAVITY = 24.0;
export const STEP_HEIGHT = 0.45;
export const MAX_SNAP_DOWN = 0.35;
export const BALLISTIC_FIXED_DT = 1 / 120;
const MAX_FALL_SPEED = 35.0;
const EPS = 0.005;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Computes ramp surface height at the player's uphill-most footprint edge
 * so ascending/descending stays flush with top and bottom landings.
 */
export function getRampHeightForPlayer(ramp, x, z, radius) {
  if (ramp.axis === 'z') {
    const span = ramp.maxZ - ramp.minZ;
    if (span <= EPS) return ramp.yHigh;
    const sampleZ = clamp(z + ramp.direction * radius, ramp.minZ, ramp.maxZ);
    let t = (sampleZ - ramp.minZ) / span;
    if (ramp.direction === -1) t = 1 - t;
    return ramp.yLow + t * (ramp.yHigh - ramp.yLow);
  }
  const span = ramp.maxX - ramp.minX;
  if (span <= EPS) return ramp.yHigh;
  const sampleX = clamp(x + ramp.direction * radius, ramp.minX, ramp.maxX);
  let t = (sampleX - ramp.minX) / span;
  if (ramp.direction === -1) t = 1 - t;
  return ramp.yLow + t * (ramp.yHigh - ramp.yLow);
}

export function overlapsHorizontally(x, z, r, box) {
  return (
    x + r > box.minX + EPS &&
    x - r < box.maxX - EPS &&
    z + r > box.minZ + EPS &&
    z - r < box.maxZ - EPS
  );
}

export function hasHeadroom(x, z, r, y, colliders) {
  const top = y + PLAYER_HEIGHT - EPS;
  const bottom = y + EPS;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (b.minY < top && b.maxY > bottom && overlapsHorizontally(x, z, r, b)) return false;
  }
  return true;
}

function resolveHorizontalAxis(state, axis, delta, world) {
  if (delta === 0) return;
  const pos = state.position, vel = state.velocity, r = PLAYER_RADIUS;
  const { colliders, ramps } = world;
  pos[axis] += delta;
  let stepUpY = pos.y;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (!overlapsHorizontally(pos.x, pos.z, r, b)) continue;
    if (b.maxY <= pos.y + EPS || b.minY >= pos.y + PLAYER_HEIGHT - EPS) continue;
    if (b.maxY <= pos.y + STEP_HEIGHT && hasHeadroom(pos.x, pos.z, r, b.maxY, colliders)) {
      if (b.maxY > stepUpY) stepUpY = b.maxY;
      continue;
    }
    if (axis === 'x') {
      pos.x = delta > 0 ? b.minX - r : b.maxX + r;
      vel.x = 0;
    } else {
      pos.z = delta > 0 ? b.minZ - r : b.maxZ + r;
      vel.z = 0;
    }
  }

  for (let i = 0; i < ramps.length; i++) {
    const ramp = ramps[i];
    if (!overlapsHorizontally(pos.x, pos.z, r, ramp)) continue;
    const rampY = getRampHeightForPlayer(ramp, pos.x, pos.z, r);
    if (pos.y + STEP_HEIGHT < rampY && pos.y + PLAYER_HEIGHT > ramp.yLow + EPS) {
      if (axis === 'x') {
        pos.x = delta > 0 ? ramp.minX - r : ramp.maxX + r;
        vel.x = 0;
      } else {
        pos.z = delta > 0 ? ramp.minZ - r : ramp.maxZ + r;
        vel.z = 0;
      }
    }
  }

  if (stepUpY > pos.y) pos.y = stepUpY;
}

/**
 * Advances entity physics with substepped AABB collision, smooth ramp climbing,
 * downhill stickiness, ceiling checks, and deadly pit detection.
 */
export function moveAndCollide(state, deltaX, deltaZ, dt, world) {
  const pos = state.position, vel = state.velocity, r = PLAYER_RADIUS;
  const { colliders, ramps } = world;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(deltaX), Math.abs(deltaZ)) / (r * 0.5)));
  const dx = deltaX / steps, dz = deltaZ / steps, subDt = dt / steps;

  for (let s = 0; s < steps; s++) {
    const wasOnGround = state.onGround;
    const prevY = pos.y;
    resolveHorizontalAxis(state, 'x', dx, world);
    resolveHorizontalAxis(state, 'z', dz, world);

    vel.y = Math.max(vel.y - GRAVITY * subDt, -MAX_FALL_SPEED);
    const prevTop = pos.y + PLAYER_HEIGHT;
    pos.y += vel.y * subDt;

    if (vel.y > 0) {
      const newTop = pos.y + PLAYER_HEIGHT;
      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        if (!overlapsHorizontally(pos.x, pos.z, r, b)) continue;
        if (b.minY >= prevTop - 0.1 && b.minY < newTop) {
          pos.y = b.minY - PLAYER_HEIGHT;
          vel.y = 0;
          break;
        }
      }
    }

    const maxSupportY = Math.max(prevY, pos.y) + STEP_HEIGHT + EPS;
    let supportY = -Infinity;
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      if (!overlapsHorizontally(pos.x, pos.z, r, b)) continue;
      if (b.maxY <= maxSupportY && b.maxY > supportY) supportY = b.maxY;
    }
    for (let i = 0; i < ramps.length; i++) {
      const ramp = ramps[i];
      if (!overlapsHorizontally(pos.x, pos.z, r, ramp)) continue;
      const rampY = getRampHeightForPlayer(ramp, pos.x, pos.z, r);
      if (rampY <= maxSupportY && rampY > supportY) supportY = rampY;
    }

    if (supportY > -Infinity && vel.y <= 0 && pos.y <= supportY + EPS) {
      pos.y = supportY;
      vel.y = 0;
      state.onGround = true;
    } else if (wasOnGround && vel.y <= 0 && supportY > -Infinity && pos.y - supportY <= MAX_SNAP_DOWN) {
      pos.y = supportY;
      vel.y = 0;
      state.onGround = true;
    } else {
      state.onGround = false;
    }

    if (pos.y < world.killY) return { fellInPit: true };
  }
  return { fellInPit: false };
}

/** 3D slab test for line segment p0 -> p1 against an axis-aligned bounding box. */
export function raycastSegmentAABB(p0, p1, box) {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  let tMin = 0, tMax = 1;
  let nx = 0, ny = 0, nz = 0;

  const axes = [
    [p0.x, dx, box.minX, box.maxX, -1, 0, 0],
    [p0.y, dy, box.minY, box.maxY, 0, -1, 0],
    [p0.z, dz, box.minZ, box.maxZ, 0, 0, -1],
  ];

  for (let i = 0; i < 3; i++) {
    const [o, d, minB, maxB, ax, ay, az] = axes[i];
    if (Math.abs(d) < 1e-8) {
      if (o < minB || o > maxB) return null;
      continue;
    }
    const inv = 1 / d;
    let t1 = (minB - o) * inv;
    let t2 = (maxB - o) * inv;
    let sign = 1;
    if (t1 > t2) {
      const tmp = t1; t1 = t2; t2 = tmp; sign = -1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = ax * sign; ny = ay * sign; nz = az * sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  return {
    t: tMin,
    point: { x: p0.x + dx * tMin, y: p0.y + dy * tMin, z: p0.z + dz * tMin },
    normal: { x: nx, y: ny, z: nz },
    box,
  };
}

/** Intersects segment p0 -> p1 against a sloped ramp top surface within its bounds. */
export function raycastSegmentRamp(p0, p1, ramp) {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  const rise = ramp.yHigh - ramp.yLow;
  let slope, runCoord0, dCoord;

  if (ramp.axis === 'z') {
    const span = ramp.maxZ - ramp.minZ;
    if (span <= EPS) return null;
    slope = (rise / span) * ramp.direction;
    runCoord0 = ramp.direction === -1 ? p0.z - ramp.maxZ : p0.z - ramp.minZ;
    dCoord = dz;
  } else {
    const span = ramp.maxX - ramp.minX;
    if (span <= EPS) return null;
    slope = (rise / span) * ramp.direction;
    runCoord0 = ramp.direction === -1 ? p0.x - ramp.maxX : p0.x - ramp.minX;
    dCoord = dx;
  }

  const f0 = p0.y - (ramp.yLow + slope * runCoord0);
  const df = dy - slope * dCoord;
  if (Math.abs(df) < 1e-8) return null;
  const t = -f0 / df;
  if (t < 0 || t > 1) return null;

  const px = p0.x + dx * t, py = p0.y + dy * t, pz = p0.z + dz * t;
  if (px < ramp.minX || px > ramp.maxX || pz < ramp.minZ || pz > ramp.maxZ) return null;

  const nLen = Math.hypot(1, slope);
  const normal =
    ramp.axis === 'z'
      ? { x: 0, y: 1 / nLen, z: -slope / nLen }
      : { x: -slope / nLen, y: 1 / nLen, z: 0 };

  return { t, point: { x: px, y: py, z: pz }, normal, type: 'stone' };
}

/** Finds closest hit along segment p0 -> p1 against static colliders, ramps, and alive dummies. */
export function raycastSegmentWorld(p0, p1, world, dummies = []) {
  let best = null;
  const { colliders, ramps } = world;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const hit = raycastSegmentAABB(p0, p1, b);
    if (hit && (!best || hit.t < best.t)) {
      best = { t: hit.t, point: hit.point, normal: hit.normal, type: b.material || 'stone' };
    }
  }

  for (let i = 0; i < ramps.length; i++) {
    const hit = raycastSegmentRamp(p0, p1, ramps[i]);
    if (hit && (!best || hit.t < best.t)) best = hit;
  }

  for (let i = 0; i < dummies.length; i++) {
    const d = dummies[i];
    if (!d.alive) continue;
    const box = {
      minX: d.position.x - 0.42, maxX: d.position.x + 0.42,
      minY: d.position.y, maxY: d.position.y + 1.85,
      minZ: d.position.z - 0.42, maxZ: d.position.z + 0.42,
    };
    const hit = raycastSegmentAABB(p0, p1, box);
    if (hit && (!best || hit.t < best.t)) {
      best = { t: hit.t, point: hit.point, normal: hit.normal, type: 'dummy', dummy: d };
    }
  }

  return best;
}

/** Melee raycast + angular cone check against alive dummies, falling back to static wall hits. */
export function checkMeleeHit(origin, forward, range, halfAngleRad, world, dummies = []) {
  const end = {
    x: origin.x + forward.x * range,
    y: origin.y + forward.y * range,
    z: origin.z + forward.z * range,
  };
  const worldHit = raycastSegmentWorld(origin, end, world, []);
  const cosLimit = Math.cos(halfAngleRad);
  let bestDummy = null;

  for (let i = 0; i < dummies.length; i++) {
    const d = dummies[i];
    if (!d.alive) continue;
    const targetY = clamp(origin.y, d.position.y + 0.35, d.position.y + 1.7);
    const tx = d.position.x, tz = d.position.z;
    const vx = tx - origin.x, vy = targetY - origin.y, vz = tz - origin.z;
    const dist = Math.hypot(vx, vy, vz);
    if (dist > range + 0.42 || dist < 1e-4) continue;

    const dot = (vx * forward.x + vy * forward.y + vz * forward.z) / dist;
    if (dot < cosLimit) continue;

    const targetPt = { x: tx, y: targetY, z: tz };
    if (raycastSegmentWorld(origin, targetPt, world, []) !== null) continue;
    if (!bestDummy || dist < bestDummy.distance) {
      bestDummy = { type: 'dummy', dummy: d, point: targetPt, distance: dist };
    }
  }

  if (bestDummy) return bestDummy;
  return worldHit || null;
}
