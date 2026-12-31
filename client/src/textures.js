import * as THREE from 'three';

let cache = null;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function mkCanvas(size = 128) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function finalize(canvas, rx = 1, ry = 1) {
  if (!canvas) return null;
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

function buildStoneBrick() {
  const c = mkCanvas(128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rng = makeRng(101);
  ctx.fillStyle = '#5c5850';
  ctx.fillRect(0, 0, 128, 128);
  const rows = 4;
  const rh = 128 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 32;
    for (let x = -32; x < 128; x += 64) {
      const shade = 138 + Math.floor((rng() - 0.5) * 30);
      const warm = Math.floor((rng() - 0.5) * 14);
      ctx.fillStyle = `rgb(${shade + warm},${shade + warm - 3},${shade - 10})`;
      ctx.fillRect(x + off + 2, r * rh + 2, 60, rh - 4);
      ctx.fillStyle = 'rgba(255,250,235,0.14)';
      ctx.fillRect(x + off + 2, r * rh + 2, 60, 4);
      ctx.fillStyle = 'rgba(30,25,20,0.18)';
      ctx.fillRect(x + off + 2, r * rh + rh - 6, 60, 4);
    }
  }
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(20,18,14,0.09)';
    ctx.fillRect(rng() * 128, rng() * 128, 2 + rng() * 3, 2);
  }
  return finalize(c);
}

function buildStoneTile() {
  const c = mkCanvas(128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rng = makeRng(202);
  ctx.fillStyle = '#6c6860';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const v = 160 + Math.floor((rng() - 0.5) * 24);
      ctx.fillStyle = `rgb(${v},${v - 2},${v - 8})`;
      ctx.fillRect(x * 32 + 2, y * 32 + 2, 28, 28);
      ctx.fillStyle = 'rgba(255,255,245,0.14)';
      ctx.fillRect(x * 32 + 2, y * 32 + 2, 28, 3);
    }
  }
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(rng() * 128, rng() * 128, 2, 2);
  }
  return finalize(c);
}

function buildSandstoneWall() {
  const c = mkCanvas(256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rng = makeRng(303);
  ctx.fillStyle = '#c8aa7a';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const shade = Math.floor((rng() - 0.5) * 16);
    ctx.fillStyle = `rgb(${210 + shade},${180 + shade},${132 + shade})`;
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = 'rgba(110,82,46,0.28)';
    ctx.fillRect(0, y + 30, 256, 2);
    const off = ((y / 32) % 2) * 32;
    for (let x = off; x < 256; x += 64) {
      ctx.fillStyle = 'rgba(115,86,48,0.18)';
      ctx.fillRect(x, y, 2, 32);
    }
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rng() > 0.45 ? 'rgba(255,244,214,0.09)' : 'rgba(110,76,38,0.1)';
    ctx.fillRect(rng() * 256, rng() * 256, 2 + rng() * 4, 1 + rng() * 2);
  }
  return finalize(c);
}

function buildDustSand() {
  const c = mkCanvas(256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rng = makeRng(404);
  ctx.fillStyle = '#d4b47c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 24; i++) {
    const y = (i / 24) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,238,195,0.14)' : 'rgba(155,118,64,0.12)';
    ctx.fillRect(0, y, 256, 6 + rng() * 6);
  }
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,245,215,0.16)' : 'rgba(125,92,48,0.16)';
    ctx.fillRect(rng() * 256, rng() * 256, 2 + rng() * 3, 2);
  }
  return finalize(c);
}

function buildWoodGrain() {
  const c = mkCanvas(128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rng = makeRng(505);
  ctx.fillStyle = '#7c4d28';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    ctx.fillStyle = `rgb(${120 + Math.floor(rng() * 22)},${74 + Math.floor(rng() * 14)},${36 + Math.floor(rng() * 10)})`;
    ctx.fillRect(0, y, 128, 30);
    ctx.fillStyle = 'rgba(40,22,10,0.45)';
    ctx.fillRect(0, y + 30, 128, 2);
  }
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = rng() > 0.4 ? 'rgba(52,28,12,0.2)' : 'rgba(205,152,96,0.12)';
    ctx.fillRect(0, rng() * 128, 128, 1 + rng() * 2);
  }
  return finalize(c);
}

function buildGrass() {
  const c = mkCanvas(128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rng = makeRng(606);
  ctx.fillStyle = '#3c8c30';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const x = rng() * 128;
    const y = rng() * 128;
    const r = rng();
    ctx.fillStyle = r > 0.66 ? 'rgba(116,204,74,0.26)' : r > 0.33 ? 'rgba(52,130,36,0.25)' : 'rgba(26,76,22,0.22)';
    ctx.fillRect(x, y, 2 + rng() * 3, 2 + rng() * 4);
  }
  return finalize(c);
}

function buildLeather() {
  const c = mkCanvas(128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rng = makeRng(707);
  ctx.fillStyle = '#4a2c18';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 550; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(112,68,36,0.22)' : 'rgba(28,16,8,0.24)';
    ctx.fillRect(rng() * 128, rng() * 128, 3, 3);
  }
  ctx.strokeStyle = 'rgba(24,14,8,0.35)';
  ctx.lineWidth = 2;
  for (let y = 16; y < 128; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y + 6);
    ctx.stroke();
  }
  return finalize(c);
}

function buildCamo(seed, base, swatches) {
  const c = mkCanvas(128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const rng = makeRng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 52; i++) {
    ctx.fillStyle = swatches[Math.floor(rng() * swatches.length)];
    const x = rng() * 128;
    const y = rng() * 128;
    const w = 10 + rng() * 24;
    const h = 8 + rng() * 18;
    ctx.fillRect(x, y, w, h);
    if (x + w > 128) ctx.fillRect(x - 128, y, w, h);
    if (y + h > 128) ctx.fillRect(x, y - 128, w, h);
  }
  return finalize(c);
}

export function getTextures() {
  if (cache) return cache;
  cache = {
    stoneBrick: buildStoneBrick(),
    stoneTile: buildStoneTile(),
    sandstoneWall: buildSandstoneWall(),
    dustSand: buildDustSand(),
    woodGrain: buildWoodGrain(),
    grass: buildGrass(),
    leather: buildLeather(),
    camoGreen: buildCamo(808, '#4e5d38', ['#333e24', '#6b7248', '#2a301e', '#7f7852']),
    camoDesert: buildCamo(909, '#c6ae82', ['#9b835b', '#e0cca4', '#7a6848', '#b0966c']),
  };
  return cache;
}

export function tiledTex(baseTex, rx = 1, ry = 1) {
  if (!baseTex) return null;
  if (rx === 1 && ry === 1) return baseTex;
  const t = baseTex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}
