import * as THREE from 'three';

let csTexCache = null;
let csEnvCache = null;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function mkCanvas(w = 256, h = w) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function fin(canvas, isColor = true) {
  if (!canvas) return null;
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function pair(size, seed, draw) {
  const cc = mkCanvas(size), bc = mkCanvas(size);
  if (!cc || !bc) return { map: null, bump: null };
  draw(cc.getContext('2d'), bc.getContext('2d'), makeRng(seed), size);
  return { map: fin(cc, true), bump: fin(bc, false) };
}

const buildAsphalt = () => pair(256, 1101, (c, b, rng) => {
  c.fillStyle = '#3b3e45'; c.fillRect(0, 0, 256, 256);
  b.fillStyle = '#808080'; b.fillRect(0, 0, 256, 256);
  for (const x of [48, 178]) { c.fillStyle = 'rgba(20,22,26,0.16)'; c.fillRect(x, 0, 30, 256); }
  for (let i = 0; i < 2400; i++) {
    const x = rng() * 256, y = rng() * 256, s = 1 + rng() * 2, hi = rng() > 0.5;
    c.fillStyle = hi ? 'rgba(130,134,142,0.16)' : 'rgba(20,22,25,0.22)'; c.fillRect(x, y, s, s);
    b.fillStyle = hi ? 'rgba(210,210,210,0.22)' : 'rgba(60,60,60,0.22)'; b.fillRect(x, y, s, s);
  }
  c.strokeStyle = 'rgba(18,18,22,0.58)'; b.strokeStyle = 'rgba(25,25,25,0.75)';
  c.lineWidth = 2; b.lineWidth = 2.5;
  for (let k = 0; k < 4; k++) {
    let x = rng() * 256, y = rng() * 256;
    c.beginPath(); b.beginPath(); c.moveTo(x, y); b.moveTo(x, y);
    for (let j = 0; j < 7; j++) { x += (rng() - 0.5) * 44; y += 10 + rng() * 26; c.lineTo(x, y); b.lineTo(x, y); }
    c.stroke(); b.stroke();
  }
});

const buildPlaster = (seed, baseHex, _chipRgb, tintShift = 0) => pair(256, seed, (c, b, rng) => {
  c.fillStyle = baseHex; c.fillRect(0, 0, 256, 256);
  b.fillStyle = '#848484'; b.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    const wave = Math.sin((y / 256) * Math.PI * 4 + seed) * 0.5 + 0.5;
    c.fillStyle = wave > 0.5
      ? `rgba(255,246,230,${0.02 + (wave - 0.5) * 0.045})`
      : `rgba(${68 + tintShift},52,38,${0.02 + (0.5 - wave) * 0.045})`;
    c.fillRect(0, y, 256, 8);
  }
  for (let i = 0; i < 1400; i++) {
    const x = rng() * 256, y = rng() * 256, w = 2 + rng() * 9, h = 2 + rng() * 7, hi = rng() > 0.49;
    c.fillStyle = hi ? `rgba(255,244,224,${0.025 + rng() * 0.035})` : `rgba(${72 + tintShift},54,38,${0.025 + rng() * 0.035})`;
    b.fillStyle = hi ? 'rgba(156,156,156,0.09)' : 'rgba(104,104,104,0.09)';
    c.fillRect(x, y, w, h); b.fillRect(x, y, w, h);
    if (x + w > 256) { c.fillRect(x - 256, y, w, h); b.fillRect(x - 256, y, w, h); }
    if (y + h > 256) { c.fillRect(x, y - 256, w, h); b.fillRect(x, y - 256, w, h); }
  }
  c.lineWidth = 1; b.lineWidth = 1;
  for (let k = 0; k < 5; k++) {
    let x = rng() * 256, y = rng() * 256;
    c.strokeStyle = 'rgba(54,42,30,0.12)'; b.strokeStyle = 'rgba(65,65,65,0.22)';
    c.beginPath(); b.beginPath(); c.moveTo(x, y); b.moveTo(x, y);
    for (let j = 0; j < 4; j++) { x += (rng() - 0.5) * 18; y += 8 + rng() * 16; c.lineTo(x, y); b.lineTo(x, y); }
    c.stroke(); b.stroke();
  }
});

const buildConcretePanels = () => pair(256, 1303, (c, b, rng) => {
  c.fillStyle = '#9f9b92'; c.fillRect(0, 0, 256, 256);
  b.fillStyle = '#8e8e8e'; b.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 128) {
    const v = 148 + Math.floor((rng() - 0.5) * 20);
    c.fillStyle = `rgb(${v},${v - 2},${v - 8})`; c.fillRect(x + 2, y + 2, 124, 60);
    c.fillStyle = 'rgba(42,40,36,0.45)'; c.fillRect(x, y, 128, 2); c.fillRect(x, y, 2, 64);
    b.fillStyle = '#383838'; b.fillRect(x, y, 128, 3); b.fillRect(x, y, 3, 64);
    for (const [hx, hy] of [[16, 16], [112, 16], [16, 48], [112, 48]]) {
      c.fillStyle = 'rgba(30,28,24,0.6)'; c.fillRect(x + hx, y + hy, 4, 4);
      b.fillStyle = '#202020'; b.fillRect(x + hx, y + hy, 5, 5);
    }
  }
  for (let i = 0; i < 1200; i++) {
    c.fillStyle = rng() > 0.5 ? 'rgba(255,250,240,0.06)' : 'rgba(25,24,20,0.08)';
    c.fillRect(rng() * 256, rng() * 256, 2 + rng() * 3, 2);
  }
});

const buildInteriorTile = () => pair(256, 1404, (c, b, rng) => {
  c.fillStyle = '#68635a'; c.fillRect(0, 0, 256, 256);
  b.fillStyle = '#3a3a3a'; b.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const v = 136 + Math.floor((rng() - 0.5) * 24);
    c.fillStyle = `rgb(${v},${v - 4},${v - 11})`; c.fillRect(x * 32 + 2, y * 32 + 2, 28, 28);
    b.fillStyle = '#b4b4b4'; b.fillRect(x * 32 + 2, y * 32 + 2, 28, 28);
    if (rng() > 0.85) {
      c.strokeStyle = 'rgba(40,35,30,0.5)'; c.beginPath();
      c.moveTo(x * 32 + 5, y * 32 + 4); c.lineTo(x * 32 + 24, y * 32 + 26); c.stroke();
    }
  }
});

const buildCorrugated = () => pair(128, 1505, (c, b, rng) => {
  for (let x = 0; x < 128; x += 8) {
    c.fillStyle = '#7e848b'; c.fillRect(x, 0, 4, 128); c.fillStyle = '#4c5258'; c.fillRect(x + 4, 0, 4, 128);
    b.fillStyle = '#d8d8d8'; b.fillRect(x, 0, 4, 128); b.fillStyle = '#383838'; b.fillRect(x + 4, 0, 4, 128);
  }
  for (let i = 0; i < 42; i++) {
    c.fillStyle = 'rgba(138,76,38,0.28)'; c.fillRect(rng() * 128, rng() * 128, 5 + rng() * 14, 4 + rng() * 18);
  }
});

const buildCrateWood = () => pair(128, 1606, (c, b, rng) => {
  c.fillStyle = '#9c6a3c'; c.fillRect(0, 0, 128, 128);
  b.fillStyle = '#808080'; b.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 21) {
    c.fillStyle = 'rgba(42,24,10,0.48)'; c.fillRect(0, y, 128, 2);
    b.fillStyle = '#2e2e2e'; b.fillRect(0, y, 128, 2);
  }
  c.fillStyle = '#b47f4b'; b.fillStyle = '#d4d4d4';
  for (const r of [[0, 0, 128, 14], [0, 114, 128, 14], [0, 0, 14, 128], [114, 0, 14, 128]]) {
    c.fillRect(...r); b.fillRect(...r);
  }
  c.strokeStyle = '#7e5028'; c.lineWidth = 10; c.beginPath(); c.moveTo(14, 114); c.lineTo(114, 14); c.stroke();
  for (let i = 0; i < 160; i++) {
    c.fillStyle = rng() > 0.5 ? 'rgba(55,30,12,0.18)' : 'rgba(225,180,120,0.12)';
    c.fillRect(rng() * 128, rng() * 128, 18 + rng() * 24, 1);
  }
});

const buildSandbags = () => pair(128, 1707, (c, b, rng) => {
  c.fillStyle = '#6f5d42'; c.fillRect(0, 0, 128, 128);
  b.fillStyle = '#202020'; b.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 4; r++) {
    const off = (r % 2) * 32;
    for (let x = -32; x < 128; x += 64) {
      const sh = 178 + Math.floor((rng() - 0.5) * 18);
      c.fillStyle = `rgb(${sh},${sh - 24},${sh - 58})`;
      c.beginPath(); c.roundRect?.(x + off + 3, r * 32 + 4, 58, 24, 9);
      if (!c.roundRect) c.rect(x + off + 3, r * 32 + 4, 58, 24);
      c.fill();
      b.fillStyle = '#d4d4d4';
      b.beginPath(); b.roundRect?.(x + off + 4, r * 32 + 5, 56, 22, 9);
      if (!b.roundRect) b.rect(x + off + 4, r * 32 + 5, 56, 22);
      b.fill();
    }
  }
});

function buildSidewalk() {
  const cc = mkCanvas(128);
  if (!cc) return null;
  const c = cc.getContext('2d'), rng = makeRng(1808);
  c.fillStyle = '#9c988e'; c.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const v = 186 + Math.floor((rng() - 0.5) * 14);
    c.fillStyle = `rgb(${v},${v - 2},${v - 6})`; c.fillRect(x * 32 + 2, y * 32 + 2, 28, 28);
  }
  return fin(cc, true);
}

const buildD2Sandstone = () => pair(256, 2101, (c, b, rng) => {
  c.fillStyle = '#cbb082'; c.fillRect(0, 0, 256, 256);
  b.fillStyle = '#585858'; b.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * 32;
    for (let x = -32; x < 288; x += 64) {
      const v = Math.floor((rng() - 0.5) * 16);
      c.fillStyle = `rgb(${219 + v},${194 + v},${148 + v})`; c.fillRect(x + off + 1, r * 32 + 1, 62, 30);
      c.fillStyle = 'rgba(255,244,218,0.16)'; c.fillRect(x + off + 1, r * 32 + 1, 62, 2);
      b.fillStyle = `rgb(${152 + v},${152 + v},${152 + v})`; b.fillRect(x + off + 2, r * 32 + 2, 60, 28);
    }
  }
  for (let i = 0; i < 1600; i++) {
    const x = rng() * 256, y = rng() * 256, hi = rng() > 0.5;
    c.fillStyle = hi ? 'rgba(255,245,215,0.08)' : 'rgba(115,82,42,0.08)'; c.fillRect(x, y, 2, 2);
    b.fillStyle = hi ? 'rgba(200,200,200,0.12)' : 'rgba(85,85,85,0.12)'; b.fillRect(x, y, 2, 2);
  }
});

const buildD2Sand = () => pair(256, 2102, (c, b, rng) => {
  c.fillStyle = '#d8be8f'; c.fillRect(0, 0, 256, 256);
  b.fillStyle = '#808080'; b.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const rip = Math.sin((y / 256) * Math.PI * 12) * 0.5 + 0.5;
    c.fillStyle = `rgba(255,242,208,${rip * 0.1})`; c.fillRect(0, y, 256, 1);
    const bv = Math.floor(110 + rip * 40);
    b.fillStyle = `rgb(${bv},${bv},${bv})`; b.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 2200; i++) {
    const x = rng() * 256, y = rng() * 256, hi = rng() > 0.45;
    c.fillStyle = hi ? 'rgba(255,244,214,0.12)' : 'rgba(132,96,52,0.11)'; c.fillRect(x, y, 1 + rng() * 2, 1.5);
    b.fillStyle = hi ? 'rgba(195,195,195,0.14)' : 'rgba(72,72,72,0.14)'; b.fillRect(x, y, 2, 1);
  }
});

const buildD2Timber = () => pair(256, 2103, (c, b, rng) => {
  c.fillStyle = '#5c3f26'; c.fillRect(0, 0, 256, 256);
  b.fillStyle = '#686868'; b.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    const v = Math.floor((rng() - 0.5) * 18);
    c.fillStyle = `rgb(${112 + v},${76 + v},${46 + Math.floor(v * 0.6)})`; c.fillRect(x + 1, 0, 30, 256);
    c.fillStyle = 'rgba(28,18,10,0.65)'; c.fillRect(x, 0, 2, 256);
    b.fillStyle = '#a8a8a8'; b.fillRect(x + 2, 0, 28, 256);
    b.fillStyle = '#282828'; b.fillRect(x, 0, 2, 256);
  }
  for (let i = 0; i < 480; i++) {
    c.fillStyle = rng() > 0.5 ? 'rgba(42,24,10,0.18)' : 'rgba(182,134,84,0.1)';
    c.fillRect(rng() * 256, rng() * 256, 1, 14 + rng() * 28);
  }
  for (const ry of [44, 128, 212]) {
    c.fillStyle = '#383838'; c.fillRect(0, ry - 8, 256, 16);
    b.fillStyle = '#d4d4d4'; b.fillRect(0, ry - 8, 256, 16);
    for (let x = 16; x < 256; x += 32) {
      c.fillStyle = '#1f2022'; c.fillRect(x - 3, ry - 3, 6, 6);
      b.fillStyle = '#f2f2f2'; b.fillRect(x - 3, ry - 3, 6, 6);
    }
  }
});

const buildCfCanyonRock = () => pair(256, 2201, (c, b, rng) => {
  const bands = ['#9b5238', '#b06444', '#86422c', '#c27952', '#7a3b28', '#a85d3d'];
  for (let y = 0; y < 256;) {
    const h = 8 + Math.floor(rng() * 18), bv = 100 + Math.floor(rng() * 80);
    c.fillStyle = bands[Math.floor(rng() * bands.length)]; c.fillRect(0, y, 256, h);
    b.fillStyle = `rgb(${bv},${bv},${bv})`; b.fillRect(0, y, 256, h);
    c.fillStyle = 'rgba(42,18,10,0.34)'; c.fillRect(0, y, 256, 2);
    b.fillStyle = '#383838'; b.fillRect(0, y, 256, 2);
    y += h;
  }
  for (let i = 0; i < 1400; i++) {
    c.fillStyle = rng() > 0.5 ? 'rgba(255,212,175,0.08)' : 'rgba(55,22,12,0.12)';
    c.fillRect(rng() * 256, rng() * 256, 3 + rng() * 14, 1 + rng() * 2);
  }
});

const buildCfConcrete = () => pair(256, 2202, (c, b, rng) => {
  c.fillStyle = '#929592'; c.fillRect(0, 0, 256, 256);
  b.fillStyle = '#8c8c8c'; b.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) {
    const v = 148 + Math.floor((rng() - 0.5) * 10);
    c.fillStyle = `rgb(${v},${v + 2},${v - 2})`; c.fillRect(x + 2, y + 2, 60, 60);
    c.fillStyle = 'rgba(255,255,248,0.12)'; c.fillRect(x + 2, y + 2, 60, 2);
    c.fillStyle = 'rgba(38,40,38,0.42)'; c.fillRect(x, y, 64, 2); c.fillRect(x, y, 2, 64);
    b.fillStyle = '#363636'; b.fillRect(x, y, 64, 2); b.fillRect(x, y, 2, 64);
  }
  for (let i = 0; i < 1100; i++) {
    c.fillStyle = rng() > 0.5 ? 'rgba(245,245,240,0.04)' : 'rgba(30,32,30,0.06)';
    c.fillRect(rng() * 256, rng() * 256, 1 + rng() * 12, 1 + rng() * 2);
  }
});

const buildCfMetalDeck = () => pair(256, 2203, (c, b) => {
  c.fillStyle = '#42474e'; c.fillRect(0, 0, 256, 256);
  b.fillStyle = '#505050'; b.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 32) {
    c.fillStyle = 'rgba(130,140,152,0.22)'; b.fillStyle = '#d4d4d4';
    c.fillRect(x + 6, y + 12, 10, 3); b.fillRect(x + 6, y + 12, 10, 3);
    c.fillRect(x + 20, y + 20, 3, 10); b.fillRect(x + 20, y + 20, 3, 10);
    c.fillStyle = 'rgba(20,22,26,0.4)'; c.fillRect(x, y, 32, 1); c.fillRect(x, y, 1, 32);
  }
  for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64)
    for (const [rx, ry] of [[6, 6], [58, 6], [6, 58], [58, 58]]) {
      c.fillStyle = '#6c737c'; c.fillRect(x + rx - 2, y + ry - 2, 4, 4);
      b.fillStyle = '#f0f0f0'; b.fillRect(x + rx - 2, y + ry - 2, 4, 4);
    }
});

const buildCfHazard = () => pair(256, 2204, (c, b) => {
  c.fillStyle = '#2d2f33'; c.fillRect(0, 0, 256, 256);
  b.fillStyle = '#787878'; b.fillRect(0, 0, 256, 256);
  c.fillStyle = '#d19a2a';
  for (let i = -256; i < 512; i += 64) {
    c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 32, 0);
    c.lineTo(i - 224, 256); c.lineTo(i - 256, 256); c.closePath(); c.fill();
  }
  c.strokeStyle = 'rgba(20,22,24,0.38)'; c.lineWidth = 4; c.strokeRect(2, 2, 252, 252);
  b.strokeStyle = '#383838'; b.lineWidth = 6; b.strokeRect(2, 2, 252, 252);
});

export function getCsTextures() {
  if (csTexCache) return csTexCache;
  csTexCache = {
    asphalt: buildAsphalt(), plaster: buildPlaster(1201, '#d8c39f', '#9a543c', 0),
    terracotta: buildPlaster(1202, '#c58a6a', '#8c4330', 18), slate: buildPlaster(1203, '#88949c', '#5a5f64', -12),
    concrete: buildConcretePanels(), tile: buildInteriorTile(), metal: buildCorrugated(),
    crate: buildCrateWood(), sandbags: buildSandbags(), sidewalk: buildSidewalk(),
    d2Sandstone: buildD2Sandstone(), d2Sand: buildD2Sand(), d2Timber: buildD2Timber(),
    cfCanyonRock: buildCfCanyonRock(), cfConcrete: buildCfConcrete(),
    cfMetalDeck: buildCfMetalDeck(), cfHazard: buildCfHazard(),
  };
  return csTexCache;
}

export function tiledPair(colorTex, bumpTex, rx = 1, ry = 1) {
  const clone = (t) => {
    if (!t || (rx === 1 && ry === 1)) return t || null;
    const c = t.clone(); c.wrapS = THREE.RepeatWrapping; c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(rx, ry); c.needsUpdate = true; return c;
  };
  return { map: clone(colorTex), bumpMap: clone(bumpTex) };
}

const SKY_STOPS = {
  dust2: [[0, '#1f64a8'], [0.3, '#5a9ed4'], [0.5, '#bfd9e8'], [0.59, '#f2dfc0'], [0.72, '#d8be92'], [1, '#9c7c50']],
  crossfire: [[0, '#18498a'], [0.3, '#4982c2'], [0.51, '#b8cae0'], [0.6, '#ebb990'], [0.74, '#b87654'], [1, '#78442f']],
  city: [[0, '#1e5b96'], [0.32, '#4a90c8'], [0.52, '#a7cde2'], [0.6, '#e8d7be'], [0.7, '#78a5be'], [1, '#2a6f97']],
};

export function buildCsSkyDome(theme = 'city') {
  const cv = mkCanvas(256, 128), fallback = theme === 'dust2' ? 0x89bad9 : theme === 'crossfire' ? 0x6b9ed4 : 0x7cb8d8;
  let tex = null;
  if (cv) {
    const c = cv.getContext('2d'), grad = c.createLinearGradient(0, 0, 0, 128);
    for (const [s, col] of (SKY_STOPS[theme] || SKY_STOPS.city)) grad.addColorStop(s, col);
    c.fillStyle = grad; c.fillRect(0, 0, 256, 128);
    const sx = theme === 'dust2' ? 192 : theme === 'crossfire' ? 158 : 184, sy = theme === 'crossfire' ? 36 : 48;
    const sun = c.createRadialGradient(sx, sy, 2, sx, sy, theme === 'crossfire' ? 30 : 36);
    sun.addColorStop(0, theme === 'dust2' ? 'rgba(255,248,218,0.96)' : 'rgba(255,252,235,0.96)');
    sun.addColorStop(0.28, theme === 'crossfire' ? 'rgba(255,220,170,0.5)' : 'rgba(255,226,165,0.52)');
    sun.addColorStop(1, 'rgba(255,220,160,0)');
    c.fillStyle = sun; c.fillRect(sx - 44, Math.max(0, sy - 44), 88, 88);
    tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  }
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: tex ? 0xffffff : fallback, side: THREE.BackSide, fog: false, depthWrite: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(185, 18, 12), mat);
  dome.frustumCulled = false; dome.matrixAutoUpdate = false; dome.updateMatrix();
  return dome;
}

export function getCsEnvMap(renderer) {
  if (csEnvCache) return csEnvCache;
  if (!renderer || typeof THREE.PMREMGenerator !== 'function') return null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x9bc4de);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0x3b82c4, side: THREE.DoubleSide }));
    top.position.y = 8; top.rotation.x = Math.PI * 0.5; envScene.add(top);
    const bot = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0xa69272, side: THREE.DoubleSide }));
    bot.position.y = -8; bot.rotation.x = Math.PI * 0.5; envScene.add(bot);
    const sun = new THREE.Mesh(new THREE.SphereGeometry(2.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0c2 }));
    sun.position.set(12, 10, 8); envScene.add(sun);
    csEnvCache = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose(); return csEnvCache;
  } catch { return null; }
}
