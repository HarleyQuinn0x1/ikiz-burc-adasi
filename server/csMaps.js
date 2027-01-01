export const CS_MAPS = ['dust2', 'crossfire', 'city'];
export const DEFAULT_CS_MAP = 'dust2';
export const normalizeCsMap = (id) => (CS_MAPS.includes(id) ? id : DEFAULT_CS_MAP);

export const CITY_BLUE_SPAWNS = [
  { x: -5, y: 0, z: -44, yaw: Math.PI },
  { x: 0, y: 0, z: -44, yaw: Math.PI },
  { x: 5, y: 0, z: -44, yaw: Math.PI },
];

export const CITY_RED_SPAWNS = [
  { x: -5, y: 1.4, z: 44, yaw: 0 },
  { x: 0, y: 1.4, z: 44, yaw: 0 },
  { x: 5, y: 1.4, z: 44, yaw: 0 },
];

export const CITY_FFA_SPAWNS = [
  { x: 0, y: 0, z: -44, yaw: Math.PI },
  { x: 0, y: 1.4, z: 44, yaw: 0 },
  { x: -24, y: 0, z: -36, yaw: -Math.PI * 0.5 },
  { x: 24, y: 0, z: -36, yaw: Math.PI * 0.5 },
  { x: -25, y: 0, z: -8, yaw: -Math.PI * 0.5 },
  { x: 25, y: 0, z: -8, yaw: Math.PI * 0.5 },
  { x: -26, y: 0, z: 20, yaw: -Math.PI * 0.3 },
  { x: 26, y: 0, z: 20, yaw: Math.PI * 0.3 },
  { x: -13, y: 0, z: 8, yaw: -Math.PI * 0.25 },
  { x: 13, y: 0, z: 8, yaw: Math.PI * 0.25 },
];

const MAP_DEFS = {
  dust2: {
    blue: [
      { x: 6, y: 0, z: -42, yaw: 2.25 },
      { x: 10, y: 0, z: -43, yaw: 2.35 },
      { x: 14, y: 0, z: -41, yaw: 2.45 },
    ],
    red: [
      { x: -11, y: 3.0, z: 37, yaw: 0 },
      { x: -8, y: 3.0, z: 38, yaw: 0 },
      { x: -5, y: 3.0, z: 37, yaw: 0 },
    ],
    ffa: [
      { x: -15, y: 3.0, z: 37, yaw: 0 },
      { x: 10, y: 0, z: -42, yaw: 2.35 },
      { x: 29, y: 3.2, z: -49, yaw: 2.6 },
      { x: -37, y: 1.6, z: -48, yaw: -0.6 },
      { x: 35, y: 1.4, z: -20, yaw: 0 },
      { x: -6, y: 2.2, z: 8, yaw: 0 },
      { x: -36, y: 2.0, z: -12, yaw: 0 },
      { x: 3, y: 2.8, z: -18, yaw: 0 },
      { x: -17.5, y: 0.8, z: -39.5, yaw: -1.5 },
      { x: 22.5, y: 1.8, z: 25.5, yaw: 0.4 },
    ],
    buyZone: (team, p) => (
      team === 'blue'
        ? p.x >= -2 && p.x <= 22 && p.z >= -48 && p.z <= -34
        : p.x >= -30 && p.x <= 4 && p.z >= 28 && p.z <= 45
    ),
  },
  crossfire: {
    blue: [
      { x: -5, y: 4.2, z: 29, yaw: 0 },
      { x: 0, y: 4.2, z: 30, yaw: 0 },
      { x: 5, y: 4.2, z: 29, yaw: 0 },
    ],
    red: [
      { x: -7, y: 3.0, z: -34, yaw: Math.PI },
      { x: 0, y: 3.0, z: -35, yaw: Math.PI },
      { x: 7, y: 3.0, z: -34, yaw: Math.PI },
    ],
    ffa: [
      { x: 0, y: 4.2, z: 30, yaw: 0 },
      { x: 0, y: 3.0, z: -35, yaw: Math.PI },
      { x: -9, y: 3.0, z: 0, yaw: 1.5 },
      { x: 9, y: 3.0, z: 0, yaw: -1.5 },
      { x: -22, y: 6.8, z: -4, yaw: -1.5 },
      { x: 22, y: 6.8, z: -4, yaw: 1.5 },
      { x: 0, y: 8.0, z: 30, yaw: 0 },
      { x: 22, y: 10.2, z: -28, yaw: 2.5 },
      { x: 0, y: 0, z: 0, yaw: 0 },
      { x: -28, y: 3.0, z: -4, yaw: -1.5 },
    ],
    buyZone: (team, p) => (team === 'blue' ? p.z >= 18 : p.z <= -22),
  },
  city: {
    blue: CITY_BLUE_SPAWNS,
    red: CITY_RED_SPAWNS,
    ffa: CITY_FFA_SPAWNS,
    buyZone: (team, p) => (team === 'blue' ? p.z <= -33.0 : p.z >= 33.0),
  },
};

export function getCsMapSpawn(mapId, modeKey, team, slotIndex = 0) {
  const def = MAP_DEFS[normalizeCsMap(mapId)];
  if (modeKey === 'FFA') return { ...def.ffa[slotIndex % def.ffa.length] };
  const arr = team === 'blue' ? def.blue : def.red;
  return { ...arr[slotIndex % arr.length] };
}

export function isInCsBuyZone(mapId, team, pos) {
  if (!pos) return false;
  return MAP_DEFS[normalizeCsMap(mapId)].buyZone(team, pos);
}
