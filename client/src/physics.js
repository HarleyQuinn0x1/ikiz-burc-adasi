const PLAYER_RADIUS = 0.4, PLAYER_HEIGHT = 1.8;
export const EYE_HEIGHT = 1.62, CROUCH_HEIGHT = 1.22, CROUCH_EYE_HEIGHT = 1.06;
export const BALLISTIC_FIXED_DT = 1 / 120;
const GRAVITY = 24.0, STEP_HEIGHT = 0.45, MAX_SNAP_DOWN = 0.35, MAX_FALL_SPEED = 35.0, EPS = 0.005;
const GRID_CELL = 8, GRID_MIN = 48, GRID_MAX_CELLS = 36;
const EMPTY_ARR = [];
const _dummyBox = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };
const _moveRes = { fellInPit: false }, _candPt = { x: 0, y: 0, z: 0 }, _endPt = { x: 0, y: 0, z: 0 };
const _gridCache = new WeakMap();
const _qBufA = [], _qBufB = [];
let _qStamp = 1, _sT = 0, _sNx = 0, _sNy = 0, _sNz = 0;

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
const cellKey = (cx, cz) => ((cx + 512) << 11) | (cz + 512);

function getGrid(colliders) {
  const len = colliders.length;
  if (len <= GRID_MIN) return null;
  const sig = `${len}|${colliders[0].minX},${colliders[len - 1].maxZ}`;
  let g = _gridCache.get(colliders);
  if (g && g.sig === sig) return g;
  const cells = new Map(), large = [];
  for (let i = 0; i < len; i++) {
    const b = colliders[i];
    const x0 = Math.floor(b.minX / GRID_CELL), x1 = Math.floor(b.maxX / GRID_CELL);
    const z0 = Math.floor(b.minZ / GRID_CELL), z1 = Math.floor(b.maxZ / GRID_CELL);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > GRID_MAX_CELLS) { large.push(b); continue; }
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = cellKey(cx, cz);
        let arr = cells.get(k);
        if (!arr) { arr = []; cells.set(k, arr); }
        arr.push(b);
      }
    }
  }
  g = { sig, cells, large };
  _gridCache.set(colliders, g);
  return g;
}

function queryColliders(colliders, minX, maxX, minZ, maxZ, out) {
  const g = getGrid(colliders);
  if (!g) return colliders;
  out.length = 0;
  const st = ++_qStamp;
  const large = g.large;
  for (let i = 0; i < large.length; i++) { out.push(large[i]); large[i]._qs = st; }
  const x0 = Math.floor(minX / GRID_CELL), x1 = Math.floor(maxX / GRID_CELL);
  const z0 = Math.floor(minZ / GRID_CELL), z1 = Math.floor(maxZ / GRID_CELL);
  const cells = g.cells;
  for (let cx = x0; cx <= x1; cx++) {
    for (let cz = z0; cz <= z1; cz++) {
      const arr = cells.get(cellKey(cx, cz));
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const b = arr[i];
        if (b._qs !== st) { b._qs = st; out.push(b); }
      }
    }
  }
  return out;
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

const overlapsHorizontally = (x, z, r, box) =>
  x + r > box.minX + EPS && x - r < box.maxX - EPS && z + r > box.minZ + EPS && z - r < box.maxZ - EPS;

function hasHeadroom(x, z, r, y, colliders, height = PLAYER_HEIGHT) {
  const top = y + height - EPS, bottom = y + EPS;
  const list = queryColliders(colliders, x - r, x + r, z - r, z + r, _qBufB);
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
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
  const list = queryColliders(colliders, pos.x - r, pos.x + r, pos.z - r, pos.z + r, _qBufA);

  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (!overlapsHorizontally(pos.x, pos.z, r, b)) continue;
    if (b.maxY <= pos.y + EPS || b.minY >= pos.y + pH - EPS) continue;
    if (b.maxY <= pos.y + STEP_HEIGHT && hasHeadroom(pos.x, pos.z, r, b.maxY, colliders, pH)) {
      if (b.maxY > stepUpY) stepUpY = b.maxY;
      continue;
    }
    if (axis === 'x') { pos.x = delta > 0 ? b.minX - r : b.maxX + r; vel.x = 0; }
    else { pos.z = delta > 0 ? b.minZ - r : b.maxZ + r; vel.z = 0; }
  }

  for (let i = 0; i < ramps.length; i++) {
    const ramp = ramps[i];
    if (!overlapsHorizontally(pos.x, pos.z, r, ramp)) continue;
    const rampY = getRampHeightForPlayer(ramp, pos.x, pos.z, r);
    if (pos.y + STEP_HEIGHT < rampY && pos.y + pH > ramp.yLow + EPS) {
      if (axis === 'x') { pos.x = delta > 0 ? ramp.minX - r : ramp.maxX + r; vel.x = 0; }
      else { pos.z = delta > 0 ? ramp.minZ - r : ramp.maxZ + r; vel.z = 0; }
    }
  }
  if (stepUpY > pos.y) pos.y = stepUpY;
}

/** Substepped AABB + spatial-grid collision, ramp climbing, ceiling check & pit detection. */
export function moveAndCollide(state, deltaX, deltaZ, dt, world) {
  const pos = state.position, vel = state.velocity, r = PLAYER_RADIUS;
  const pH = state.crouching ? CROUCH_HEIGHT : PLAYER_HEIGHT;
  const { colliders, ramps } = world;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(deltaX), Math.abs(deltaZ)) / (r * 0.5)));
  const dx = deltaX / steps, dz = deltaZ / steps, subDt = dt / steps;

  for (let s = 0; s < steps; s++) {
    const wasOnGround = state.onGround, prevY = pos.y;
    resolveHorizontalAxis(state, 'x', dx, world);
    resolveHorizontalAxis(state, 'z', dz, world);

    vel.y = Math.max(vel.y - GRAVITY * subDt, -MAX_FALL_SPEED);
    const prevTop = pos.y + pH;
    pos.y += vel.y * subDt;
    const list = queryColliders(colliders, pos.x - r, pos.x + r, pos.z - r, pos.z + r, _qBufA);

    if (vel.y > 0) {
      const newTop = pos.y + pH;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (!overlapsHorizontally(pos.x, pos.z, r, b)) continue;
        if (b.minY >= prevTop - 0.1 && b.minY < newTop) { pos.y = b.minY - pH; vel.y = 0; break; }
      }
    }

    const maxSupportY = Math.max(prevY, pos.y) + STEP_HEIGHT + EPS;
    let supportY = -Infinity, supportMat = 'stone';
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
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
      pos.y = supportY; vel.y = 0; state.onGround = true; state.groundMaterial = supportMat;
    } else if (wasOnGround && vel.y <= 0 && supportY > -Infinity && pos.y - supportY <= MAX_SNAP_DOWN) {
      pos.y = supportY; vel.y = 0; state.onGround = true; state.groundMaterial = supportMat;
    } else state.onGround = false;

    if (pos.y < world.killY) { _moveRes.fellInPit = true; return _moveRes; }
  }
  _moveRes.fellInPit = false;
  return _moveRes;
}

function _raySlab(p0, p1, box, maxT) {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  let tMin = 0, tMax = maxT, nx = 0, ny = 0, nz = 0;

  if (Math.abs(dx) < 1e-8) { if (p0.x < box.minX || p0.x > box.maxX) return false; }
  else {
    const inv = 1 / dx;
    let t1 = (box.minX - p0.x) * inv, t2 = (box.maxX - p0.x) * inv, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tMin) { tMin = t1; nx = s; ny = 0; nz = 0; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }
  if (Math.abs(dy) < 1e-8) { if (p0.y < box.minY || p0.y > box.maxY) return false; }
  else {
    const inv = 1 / dy;
    let t1 = (box.minY - p0.y) * inv, t2 = (box.maxY - p0.y) * inv, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tMin) { tMin = t1; nx = 0; ny = s; nz = 0; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }
  if (Math.abs(dz) < 1e-8) { if (p0.z < box.minZ || p0.z > box.maxZ) return false; }
  else {
    const inv = 1 / dz;
    let t1 = (box.minZ - p0.z) * inv, t2 = (box.maxZ - p0.z) * inv, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tMin) { tMin = t1; nx = 0; ny = 0; nz = s; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }
  _sT = tMin; _sNx = nx; _sNy = ny; _sNz = nz;
  return true;
}

/** 3D slab test for line segment p0 -> p1 against an AABB. */
export function raycastSegmentAABB(p0, p1, box, maxT = 1) {
  if (!_raySlab(p0, p1, box, maxT)) return null;
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  return {
    t: _sT,
    point: { x: p0.x + dx * _sT, y: p0.y + dy * _sT, z: p0.z + dz * _sT },
    normal: { x: _sNx, y: _sNy, z: _sNz },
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
  const normal = ramp.axis === 'z' ? { x: 0, y: 1 / nLen, z: -slope / nLen } : { x: -slope / nLen, y: 1 / nLen, z: 0 };
  return { t, point: { x: px, y: py, z: pz }, normal, type: 'stone' };
}

/** Finds closest hit along p0 -> p1 against spatial-hashed colliders, ramps & alive dummies. */
export function raycastSegmentWorld(p0, p1, world, dummies = EMPTY_ARR) {
  let bestT = 1, bestKind = 0, bestNx = 0, bestNy = 0, bestNz = 0, bestType = 'stone', bestDummy = null;
  const { colliders, ramps } = world;
  const sMinX = p0.x < p1.x ? p0.x : p1.x, sMaxX = p0.x > p1.x ? p0.x : p1.x;
  const sMinY = p0.y < p1.y ? p0.y : p1.y, sMaxY = p0.y > p1.y ? p0.y : p1.y;
  const sMinZ = p0.z < p1.z ? p0.z : p1.z, sMaxZ = p0.z > p1.z ? p0.z : p1.z;
  const list = queryColliders(colliders, sMinX, sMaxX, sMinZ, sMaxZ, _qBufA);

  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b.maxX < sMinX || b.minX > sMaxX || b.maxY < sMinY || b.minY > sMaxY || b.maxZ < sMinZ || b.minZ > sMaxZ) continue;
    if (_raySlab(p0, p1, b, bestT) && (bestKind === 0 || _sT < bestT)) {
      bestT = _sT; bestKind = 1; bestNx = _sNx; bestNy = _sNy; bestNz = _sNz; bestType = b.material || 'stone'; bestDummy = null;
    }
  }
  for (let i = 0; i < ramps.length; i++) {
    const hit = raycastSegmentRamp(p0, p1, ramps[i]);
    if (hit && (bestKind === 0 || hit.t < bestT)) {
      bestT = hit.t; bestKind = 1; bestNx = hit.normal.x; bestNy = hit.normal.y; bestNz = hit.normal.z; bestType = 'stone'; bestDummy = null;
    }
  }
  for (let i = 0; i < dummies.length; i++) {
    const d = dummies[i];
    if (!d.alive) continue;
    _dummyBox.minX = d.position.x - 0.54; _dummyBox.maxX = d.position.x + 0.54;
    _dummyBox.minY = d.position.y; _dummyBox.maxY = d.position.y + (d.crouching ? 1.36 : 2.02);
    _dummyBox.minZ = d.position.z - 0.54; _dummyBox.maxZ = d.position.z + 0.54;
    if (_raySlab(p0, p1, _dummyBox, bestT) && (bestKind === 0 || _sT <= bestT + 1e-6)) {
      bestT = _sT; bestKind = 2; bestNx = _sNx; bestNy = _sNy; bestNz = _sNz; bestDummy = d;
    }
  }
  if (bestKind === 0) return null;
  const point = { x: p0.x + (p1.x - p0.x) * bestT, y: p0.y + (p1.y - p0.y) * bestT, z: p0.z + (p1.z - p0.z) * bestT };
  const normal = { x: bestNx, y: bestNy, z: bestNz };
  return bestKind === 2 ? { t: bestT, point, normal, type: 'dummy', dummy: bestDummy } : { t: bestT, point, normal, type: bestType };
}

/** Two-stage melee check: direct torso/head AABB ray first, then close-quarters/cone fallback. */
export function checkMeleeHit(origin, forward, range, halfAngleRad, world, dummies = EMPTY_ARR) {
  const segLen = range + 0.35;
  _endPt.x = origin.x + forward.x * segLen; _endPt.y = origin.y + forward.y * segLen; _endPt.z = origin.z + forward.z * segLen;
  const cosLimit = Math.cos(halfAngleRad);
  let bestDummy = null;

  for (let i = 0; i < dummies.length; i++) {
    const d = dummies[i];
    if (!d.alive) continue;
    const dx = d.position.x, dy = d.position.y, dz = d.position.z, dH = d.crouching ? 1.4 : 2.05;
    _dummyBox.minX = dx - 0.6; _dummyBox.maxX = dx + 0.6; _dummyBox.minY = dy; _dummyBox.maxY = dy + dH; _dummyBox.minZ = dz - 0.6; _dummyBox.maxZ = dz + 0.6;
    let hitPt = null, dist = 0;
    const direct = raycastSegmentAABB(origin, _endPt, _dummyBox, 1);
    if (direct) { hitPt = direct.point; dist = direct.t * segLen; }
    else {
      if (origin.y < dy - 0.5 || origin.y > dy + dH + 0.25) continue;
      const hDist = Math.hypot(dx - origin.x, dz - origin.z);
      const aimY = clamp(origin.y + forward.y * hDist, dy + 0.35, dy + (d.crouching ? 1.15 : 1.72));
      const vx = dx - origin.x, vy = aimY - origin.y, vz = dz - origin.z;
      dist = Math.hypot(vx, vy, vz);
      const dot = dist > 1e-4 ? (vx * forward.x + vy * forward.y + vz * forward.z) / dist : 1;
      if (!(dist <= 1.2 && dot > -0.15) && !(dist <= range + 0.45 && dot >= cosLimit)) continue;
      hitPt = { x: dx, y: aimY, z: dz };
    }
    _candPt.x = dx; _candPt.y = dy + (d.crouching ? 0.85 : 1.25); _candPt.z = dz;
    const wObs = raycastSegmentWorld(origin, _candPt, world, EMPTY_ARR);
    if (wObs && wObs.t < 0.85) continue;
    if (!bestDummy || dist < bestDummy.distance) bestDummy = { type: 'dummy', dummy: d, point: hitPt, distance: dist };
  }
  if (bestDummy) return bestDummy;
  _endPt.x = origin.x + forward.x * range; _endPt.y = origin.y + forward.y * range; _endPt.z = origin.z + forward.z * range;
  return raycastSegmentWorld(origin, _endPt, world, EMPTY_ARR) || null;
}
