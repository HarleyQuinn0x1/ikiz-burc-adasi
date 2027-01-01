const PLAYER_RADIUS = 0.4;
const PLAYER_HEIGHT = 1.8;
export const EYE_HEIGHT = 1.62;
export const CROUCH_HEIGHT = 1.22;
export const CROUCH_EYE_HEIGHT = 1.06;
const GRAVITY = 24.0;
const STEP_HEIGHT = 0.45;
const MAX_SNAP_DOWN = 0.35;
export const BALLISTIC_FIXED_DT = 1 / 120;
const MAX_FALL_SPEED = 35.0;
const EPS = 0.005;
const EMPTY_ARR = [];
const _dummyBox = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };
const _moveRes = { fellInPit: false };
const _candPt = { x: 0, y: 0, z: 0 };
const _endPt = { x: 0, y: 0, z: 0 };

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function getRampHeightForPlayer(ramp, x, z, radius) {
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

function overlapsHorizontally(x, z, r, box) {
  return (
    x + r > box.minX + EPS &&
    x - r < box.maxX - EPS &&
    z + r > box.minZ + EPS &&
    z - r < box.maxZ - EPS
  );
}

function hasHeadroom(x, z, r, y, colliders, height = PLAYER_HEIGHT) {
  const top = y + height - EPS;
  const bottom = y + EPS;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (b.minY < top && b.maxY > bottom && overlapsHorizontally(x, z, r, b)) return false;
  }
  return true;
}

export function canStandUp(state, world) {
  return hasHeadroom(state.position.x, state.position.z, PLAYER_RADIUS, state.position.y, world.colliders, PLAYER_HEIGHT);
}

function resolveHorizontalAxis(state, axis, delta, world) {
  if (delta === 0) return;
  const pos = state.position, vel = state.velocity, r = PLAYER_RADIUS;
  const pH = state.crouching ? CROUCH_HEIGHT : PLAYER_HEIGHT;
  const { colliders, ramps } = world;
  pos[axis] += delta;
  let stepUpY = pos.y;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (!overlapsHorizontally(pos.x, pos.z, r, b)) continue;
    if (b.maxY <= pos.y + EPS || b.minY >= pos.y + pH - EPS) continue;
    if (b.maxY <= pos.y + STEP_HEIGHT && hasHeadroom(pos.x, pos.z, r, b.maxY, colliders, pH)) {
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
    if (pos.y + STEP_HEIGHT < rampY && pos.y + pH > ramp.yLow + EPS) {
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
  const pH = state.crouching ? CROUCH_HEIGHT : PLAYER_HEIGHT;
  const { colliders, ramps } = world;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(deltaX), Math.abs(deltaZ)) / (r * 0.5)));
  const dx = deltaX / steps, dz = deltaZ / steps, subDt = dt / steps;

  for (let s = 0; s < steps; s++) {
    const wasOnGround = state.onGround;
    const prevY = pos.y;
    resolveHorizontalAxis(state, 'x', dx, world);
    resolveHorizontalAxis(state, 'z', dz, world);

    vel.y = Math.max(vel.y - GRAVITY * subDt, -MAX_FALL_SPEED);
    const prevTop = pos.y + pH;
    pos.y += vel.y * subDt;

    if (vel.y > 0) {
      const newTop = pos.y + pH;
      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        if (!overlapsHorizontally(pos.x, pos.z, r, b)) continue;
        if (b.minY >= prevTop - 0.1 && b.minY < newTop) {
          pos.y = b.minY - pH;
          vel.y = 0;
          break;
        }
      }
    }

    const maxSupportY = Math.max(prevY, pos.y) + STEP_HEIGHT + EPS;
    let supportY = -Infinity, supportMat = 'stone';
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      if (!overlapsHorizontally(pos.x, pos.z, r, b)) continue;
      if (b.maxY <= maxSupportY && b.maxY > supportY) { supportY = b.maxY; supportMat = b.material || 'stone'; }
    }
    for (let i = 0; i < ramps.length; i++) {
      const ramp = ramps[i];
      if (!overlapsHorizontally(pos.x, pos.z, r, ramp)) continue;
      const rampY = getRampHeightForPlayer(ramp, pos.x, pos.z, r);
      if (rampY <= maxSupportY && rampY > supportY) { supportY = rampY; supportMat = 'stone'; }
    }

    if (supportY > -Infinity && vel.y <= 0 && pos.y <= supportY + EPS) {
      pos.y = supportY;
      vel.y = 0;
      state.onGround = true;
      state.groundMaterial = supportMat;
    } else if (wasOnGround && vel.y <= 0 && supportY > -Infinity && pos.y - supportY <= MAX_SNAP_DOWN) {
      pos.y = supportY;
      vel.y = 0;
      state.onGround = true;
      state.groundMaterial = supportMat;
    } else {
      state.onGround = false;
    }

    if (pos.y < world.killY) { _moveRes.fellInPit = true; return _moveRes; }
  }
  _moveRes.fellInPit = false;
  return _moveRes;
}

/** Zero-allocation 3D slab test for line segment p0 -> p1 against an AABB. */
export function raycastSegmentAABB(p0, p1, box, maxT = 1) {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  let tMin = 0, tMax = maxT, nx = 0, ny = 0, nz = 0;

  if (Math.abs(dx) < 1e-8) { if (p0.x < box.minX || p0.x > box.maxX) return null; }
  else {
    const inv = 1 / dx;
    let t1 = (box.minX - p0.x) * inv, t2 = (box.maxX - p0.x) * inv, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tMin) { tMin = t1; nx = s; ny = 0; nz = 0; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (Math.abs(dy) < 1e-8) { if (p0.y < box.minY || p0.y > box.maxY) return null; }
  else {
    const inv = 1 / dy;
    let t1 = (box.minY - p0.y) * inv, t2 = (box.maxY - p0.y) * inv, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tMin) { tMin = t1; nx = 0; ny = s; nz = 0; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (Math.abs(dz) < 1e-8) { if (p0.z < box.minZ || p0.z > box.maxZ) return null; }
  else {
    const inv = 1 / dz;
    let t1 = (box.minZ - p0.z) * inv, t2 = (box.maxZ - p0.z) * inv, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tMin) { tMin = t1; nx = 0; ny = 0; nz = s; }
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

function raycastSegmentRamp(p0, p1, ramp) {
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
export function raycastSegmentWorld(p0, p1, world, dummies = EMPTY_ARR) {
  let best = null, bestT = 1;
  const { colliders, ramps } = world;

  const sMinX = p0.x < p1.x ? p0.x : p1.x, sMaxX = p0.x > p1.x ? p0.x : p1.x;
  const sMinY = p0.y < p1.y ? p0.y : p1.y, sMaxY = p0.y > p1.y ? p0.y : p1.y;
  const sMinZ = p0.z < p1.z ? p0.z : p1.z, sMaxZ = p0.z > p1.z ? p0.z : p1.z;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (b.maxX < sMinX || b.minX > sMaxX || b.maxY < sMinY || b.minY > sMaxY || b.maxZ < sMinZ || b.minZ > sMaxZ) continue;
    const hit = raycastSegmentAABB(p0, p1, b, bestT);
    if (hit && (!best || hit.t < bestT)) {
      bestT = hit.t;
      best = { t: hit.t, point: hit.point, normal: hit.normal, type: b.material || 'stone' };
    }
  }

  for (let i = 0; i < ramps.length; i++) {
    const hit = raycastSegmentRamp(p0, p1, ramps[i]);
    if (hit && (!best || hit.t < bestT)) { bestT = hit.t; best = hit; }
  }

  for (let i = 0; i < dummies.length; i++) {
    const d = dummies[i];
    if (!d.alive) continue;
    const dH = d.crouching ? 1.36 : 2.02;
    _dummyBox.minX = d.position.x - 0.54; _dummyBox.maxX = d.position.x + 0.54;
    _dummyBox.minY = d.position.y; _dummyBox.maxY = d.position.y + dH;
    _dummyBox.minZ = d.position.z - 0.54; _dummyBox.maxZ = d.position.z + 0.54;
    const hit = raycastSegmentAABB(p0, p1, _dummyBox, bestT);
    if (hit && (!best || hit.t <= bestT + 1e-6)) {
      bestT = hit.t;
      best = { t: hit.t, point: hit.point, normal: hit.normal, type: 'dummy', dummy: d };
    }
  }

  return best;
}

/** Two-stage melee check: direct torso/head AABB ray first, then close-quarters/cone fallback. */
export function checkMeleeHit(origin, forward, range, halfAngleRad, world, dummies = EMPTY_ARR) {
  const segLen = range + 0.35;
  _endPt.x = origin.x + forward.x * segLen;
  _endPt.y = origin.y + forward.y * segLen;
  _endPt.z = origin.z + forward.z * segLen;
  const cosLimit = Math.cos(halfAngleRad);
  let bestDummy = null;

  for (let i = 0; i < dummies.length; i++) {
    const d = dummies[i];
    if (!d.alive) continue;
    const dx = d.position.x, dy = d.position.y, dz = d.position.z;
    const dH = d.crouching ? 1.4 : 2.05;
    _dummyBox.minX = dx - 0.6; _dummyBox.maxX = dx + 0.6;
    _dummyBox.minY = dy; _dummyBox.maxY = dy + dH;
    _dummyBox.minZ = dz - 0.6; _dummyBox.maxZ = dz + 0.6;

    let hitPt = null, dist = 0;
    const direct = raycastSegmentAABB(origin, _endPt, _dummyBox, 1);
    if (direct) {
      hitPt = direct.point;
      dist = direct.t * segLen;
    } else {
      if (origin.y < dy - 0.5 || origin.y > dy + dH + 0.25) continue;
      const hDist = Math.hypot(dx - origin.x, dz - origin.z);
      const aimY = clamp(origin.y + forward.y * hDist, dy + 0.35, dy + (d.crouching ? 1.15 : 1.72));
      const vx = dx - origin.x, vy = aimY - origin.y, vz = dz - origin.z;
      dist = Math.hypot(vx, vy, vz);
      const dot = dist > 1e-4 ? (vx * forward.x + vy * forward.y + vz * forward.z) / dist : 1;
      const okClose = dist <= 1.2 && dot > -0.15;
      const okCone = dist <= range + 0.45 && dot >= cosLimit;
      if (!okClose && !okCone) continue;
      hitPt = { x: dx, y: aimY, z: dz };
    }

    _candPt.x = dx; _candPt.y = dy + (d.crouching ? 0.85 : 1.25); _candPt.z = dz;
    const wObs = raycastSegmentWorld(origin, _candPt, world, EMPTY_ARR);
    if (wObs && wObs.t < 0.85) continue;
    if (!bestDummy || dist < bestDummy.distance) {
      bestDummy = { type: 'dummy', dummy: d, point: hitPt, distance: dist };
    }
  }

  if (bestDummy) return bestDummy;
  _endPt.x = origin.x + forward.x * range;
  _endPt.y = origin.y + forward.y * range;
  _endPt.z = origin.z + forward.z * range;
  return raycastSegmentWorld(origin, _endPt, world, EMPTY_ARR) || null;
}
