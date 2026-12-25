import { FogGhost, BuoyCannon, Seabird, VortexShell } from './enemies.js';

// 波ごとの敵の構成 (霧くらげ・錆びた浮標の砲台・影ウミツバメの群れ・渦殻)
export function waveComposition(wave) {
  const table = [
    null,
    { ghosts: 3, buoys: 0, flocks: 0, vortex: 0 },
    { ghosts: 3, buoys: 0, flocks: 0, vortex: 1 },
    { ghosts: 3, buoys: 0, flocks: 1, vortex: 0 },
    { ghosts: 2, buoys: 1, flocks: 0, vortex: 1 },
    { ghosts: 3, buoys: 1, flocks: 1, vortex: 0 },
    { ghosts: 2, buoys: 1, flocks: 1, vortex: 1 },
    { ghosts: 3, buoys: 1, flocks: 2, vortex: 1 },
    { ghosts: 3, buoys: 2, flocks: 2, vortex: 2 },
  ];
  return table[Math.min(wave, 8)];
}

// 波ごとの敵の出方 (出方・数・向き) — 第 1〜4 波は固定の方角から出す
// angle は atan2(dx, dz) の向き (0 = 南/画面下 +z・PI = 北/画面上 -z)
export const WAVE_PATTERNS = {
  1: { ghostDir: Math.PI, ghostSpread: 0.9, vortexDirs: [], flockDir: null, buoyAway: false },
  2: { ghostDir: 0, ghostSpread: 0.9, vortexDirs: [Math.PI], flockDir: null, buoyAway: false },
  3: { ghostDir: -Math.PI / 2, ghostSpread: 0.9, vortexDirs: [], flockDir: { x: -1, z: 0 }, buoyAway: false },
  4: { ghostDir: -Math.PI / 4, ghostSpread: 0.8, vortexDirs: [(3 * Math.PI) / 4], flockDir: null, buoyAway: true },
  // 第 5〜8 波: 固定の方角から出す (方角は波ごとに変えて散らばりを少し残す)
  5: { ghostDir: Math.PI, ghostSpread: 0.9, vortexDirs: [], flockDir: { x: -1, z: 0 }, buoyAway: true },
  6: { ghostDir: 0, ghostSpread: 0.9, vortexDirs: [(3 * Math.PI) / 4], flockDir: { x: 1, z: 0 }, buoyAway: true },
  7: { ghostDir: -(Math.PI / 3), ghostSpread: 1.0, vortexDirs: [(Math.PI * 1.25)], flockDir: { x: -1, z: 0 }, buoyAway: true },
  8: { ghostDir: Math.PI, ghostSpread: 1.1, vortexDirs: [0, Math.PI], flockDir: { x: 1, z: 0 }, buoyAway: true },
};

// 波の構成を表示用の文字列に (「霧くらげ ×3・渦殻 ×1」)
export function waveMixText(comp) {
  const parts = [];
  if (comp.ghosts) parts.push(`霧くらげ ×${comp.ghosts}`);
  if (comp.buoys) parts.push(`砲台 ×${comp.buoys}`);
  if (comp.flocks) parts.push(`影ウミツバメ ×${comp.flocks} 群`);
  if (comp.vortex) parts.push(`渦殻 ×${comp.vortex}`);
  return parts.join('・');
}

// 波のバナー用の文字列 (第 8 波は「最後の波」)
export function waveBannerText(wave) {
  const comp = waveComposition(wave);
  const sub = waveMixText(comp);
  return {
    main: `第 ${wave} 波`,
    sub: wave === 8 ? `最後の波・${sub}` : sub,
  };
}

function spawnGhost(scene, game, wave, angle) {
  const radius = 40 + Math.random() * 5;
  const x = Math.sin(angle) * radius;
  const z = Math.cos(angle) * radius;
  game.enemies.push(new FogGhost(scene, x, z, wave));
}

function spawnVortex(scene, game, wave, angle) {
  const radius = 40 + Math.random() * 5;
  const x = Math.sin(angle) * radius;
  const z = Math.cos(angle) * radius;
  game.enemies.push(new VortexShell(scene, x, z, wave));
}

function spawnBuoy(scene, game, ship, wave, awayFromShip = false) {
  // 環礁の中・船から離れた場所に固定
  const p = ship.group.position;
  for (let tries = 0; tries < 12; tries++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 18 + Math.random() * 16;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    const d = Math.hypot(x - p.x, z - p.z);
    if (!awayFromShip || d > 20) {
      game.enemies.push(new BuoyCannon(scene, x, z, wave));
      return;
    }
  }
  // 最後の手段: 船と反対側
  const angle = Math.atan2(p.x, p.z) + Math.PI;
  const radius = 24 + Math.random() * 10;
  game.enemies.push(new BuoyCannon(scene, Math.sin(angle) * radius, Math.cos(angle) * radius, wave));
}

function spawnFlock(scene, game, wave, dirX = null, dirZ = null) {
  // 列で横切る (方向は波で決まる・列の横方向に並ぶ)
  const n = 3 + Math.floor(Math.random() * 2); // 3〜4 羽
  let dx, dz;
  if (dirX !== null && dirZ !== null) {
    dx = dirX; dz = dirZ;
  } else {
    const dirAngle = Math.random() * Math.PI * 2;
    dx = Math.cos(dirAngle); dz = Math.sin(dirAngle);
  }
  const perpX = -dz, perpZ = dx;
  const startDist = 55;
  const offset = (Math.random() - 0.5) * 30;
  for (let i = 0; i < n; i++) {
    const perpOffset = (i - (n - 1) / 2) * 2.4 + offset;
    const x = -dx * startDist + perpX * perpOffset;
    const z = -dz * startDist + perpZ * perpOffset;
    game.enemies.push(new Seabird(scene, x, z, dx, dz, wave));
  }
}

// 波を出す (第 1〜4 波は固定の方角から・5 波以降はランダム)
export function spawnWave({ scene, game, ship }, wave) {
  const comp = waveComposition(wave);
  const pattern = WAVE_PATTERNS[wave];
  for (let i = 0; i < comp.ghosts; i++) {
    const angle = pattern
      ? pattern.ghostDir + (Math.random() - 0.5) * pattern.ghostSpread
      : Math.random() * Math.PI * 2;
    spawnGhost(scene, game, wave, angle);
  }
  for (let i = 0; i < comp.buoys; i++) spawnBuoy(scene, game, ship, wave, pattern ? pattern.buoyAway : false);
  for (let i = 0; i < comp.flocks; i++) {
    const dir = pattern && pattern.flockDir ? pattern.flockDir : null;
    spawnFlock(scene, game, wave, dir ? dir.x : null, dir ? dir.z : null);
  }
  for (let i = 0; i < comp.vortex; i++) {
    const dir = pattern && pattern.vortexDirs.length
      ? pattern.vortexDirs[i % pattern.vortexDirs.length]
      : null;
    const angle = dir !== null
      ? dir + (Math.random() - 0.5) * 0.5
      : Math.random() * Math.PI * 2;
    spawnVortex(scene, game, wave, angle);
  }
}
