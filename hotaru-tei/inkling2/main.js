import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { createWorld, updateWorld } from './world.js';
import { createShip, updateShip, createWake, updateWake } from './ship.js';
import { FogGhost } from './enemies.js';
import { BigClam } from './boss.js';
import { OilDrop, powerFromOil } from './oil.js';
import { waveComposition, waveMixText, waveBannerText, spawnWave } from './waves.js';
import { makeParticles } from './effects.js';
import { Sfx } from './audio.js';

// ---------- DOM ----------
const canvas = document.getElementById('game-canvas');
const titleOverlay = document.getElementById('title-overlay');
const gameOverOverlay = document.getElementById('gameover-overlay');
const bannerEl = document.getElementById('wave-banner');
const bannerMainEl = document.getElementById('wave-banner-main');
const bannerSubEl = document.getElementById('wave-banner-sub');
const hudWave = document.getElementById('hud-wave');
const hudScore = document.getElementById('hud-score');
const hudDefeated = document.getElementById('hud-defeated');
const hudOil = document.getElementById('hud-oil');
const hudPower = document.getElementById('hud-power');
const hudBursts = document.getElementById('hud-bursts');
const hudSlip = document.getElementById('hud-slip');
const pipsEl = document.getElementById('hud-pips');
const bossBarEl = document.getElementById('boss-bar');
const bossLabelEl = document.getElementById('boss-label');
const bossFillEl = document.getElementById('boss-fill');
const victoryOverlay = document.getElementById('victory-overlay');
const vScore = document.getElementById('v-score');
const vDefeated = document.getElementById('v-defeated');
const goWave = document.getElementById('go-wave');
const goScore = document.getElementById('go-score');
const goDefeated = document.getElementById('go-defeated');

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 600);
camera.position.set(0, 30, 40);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.6, 0.45, 0.8);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
const fxaaPass = new FXAAPass();
composer.addPass(fxaaPass);
composer.setSize(window.innerWidth, window.innerHeight);

// ---------- world / ship ----------
const world = createWorld(scene);
const ship = createShip();
scene.add(ship.group);
ship.group.position.set(0, 0.42, 0);

const wake = createWake(scene);
// 粒子は 1 つの Points (カスタムシェーダ) にまとめる (光の粒・泡・霧の粒すべて)
const particles = makeParticles(scene, { max: 460 });
const particleTexture = particles.texture;
const sfx = new Sfx();

// 当たった時の光 (再利用できる点光源・フラッシュして消える)
const hitLight = new THREE.PointLight(0xffc46a, 0, 15, 2);
scene.add(hitLight);
function flashHitLight(x, y, z, color, intensity) {
  hitLight.position.set(x, y, z);
  hitLight.color.setHex(color);
  hitLight.intensity = intensity;
}


// ---- 粒子効果のヘルパー ----
// 当たった時の火花 (放射状に飛ぶ光の粒)
function spawnHitSparks(x, y, z, color, count = 7, speed = 6.5, bright = 1.6) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.35 + Math.random() * 0.85);
    particles.spawn(x, y, z, {
      color, scale: 0.3 + Math.random() * 0.35, life: 0.28 + Math.random() * 0.28,
      vx: Math.cos(a) * s, vy: 1.2 + Math.random() * 2.6, vz: Math.sin(a) * s,
      opacity: 0.9, drag: 3.2, bright
    });
  }
}

// 当たった時の光 (柔らかいフラッシュ)
function spawnGlowFlash(x, y, z, color, scale = 1.8, life = 0.22, opacity = 0.85, bright = 1.5) {
  particles.spawn(x, y, z, {
    color, scale, life, opacity, bright
  });
}

// 敵が霧になって消える (霧の粒 + 火花 + 光)
function spawnMistBurst(x, y, z, color, { mist = 13, sparks = 5, bright = 1.4 } = {}) {
  for (let i = 0; i < mist; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.3 + Math.random() * 1.7;
    particles.spawn(x, y, z, {
      color, scale: 0.9 + Math.random() * 1.2, life: 0.55 + Math.random() * 0.5,
      vx: Math.cos(a) * r, vy: 0.5 + Math.random() * 1.1, vz: Math.sin(a) * r,
      grow: 2.6 + Math.random() * 0.7, opacity: 0.5 + Math.random() * 0.15, drag: 1.4
    });
  }
  spawnHitSparks(x, y, z, color, sparks, 5.5, bright);
}

// 航跡の泡 (中央 + V 字の両端・外へ広がる)
function spawnWakeFoam(backX, backZ, heading, speedNow) {
  const sideX = Math.cos(heading);
  const sideZ = -Math.sin(heading);
  const spread = 1.0 + Math.random() * 0.4;
  // 中央の泡
  particles.spawn(backX, 0.55, backZ, {
    color: 0xffffff, scale: 0.85 + Math.random() * 0.4, life: 0.75,
    vy: 0.14, grow: 2.4, opacity: 0.5, drag: 0.8
  });
  // 両端の泡 (V 字・外へ広がる)
  const sideDist = 0.55;
  particles.spawn(backX + sideX * sideDist, 0.55, backZ + sideZ * sideDist, {
    color: 0xffffff, scale: 0.7 + Math.random() * 0.35, life: 0.65,
    vx: sideX * spread * 0.55, vz: sideZ * spread * 0.55, vy: 0.12,
    grow: 2.5, opacity: 0.45, drag: 0.9
  });
  particles.spawn(backX - sideX * sideDist, 0.55, backZ - sideZ * sideDist, {
    color: 0xffffff, scale: 0.7 + Math.random() * 0.35, life: 0.65,
    vx: -sideX * spread * 0.55, vz: -sideZ * spread * 0.55, vy: 0.12,
    grow: 2.5, opacity: 0.45, drag: 0.9
  });
  // 速い時は船首の泡も少し (速さ比例)
  if (speedNow > 6) {
    const bowX = backX + Math.sin(heading) * 2.6;
    const bowZ = backZ + Math.cos(heading) * 2.6;
    particles.spawn(bowX, 0.55, bowZ, {
      color: 0xffffff, scale: 0.55 + Math.random() * 0.3, life: 0.4,
      vy: 0.1, grow: 1.8, opacity: 0.4, drag: 0.8
    });
  }
}

// ---------- game state ----------
const game = {
  phase: 'title', // 'title' | 'play' | 'boss' | 'gameOver' | 'victory'
  wave: 1,
  waves: 8,
  hp: 5,
  maxHp: 5,
  score: 0,
  defeated: 0,
  oil: 0,
  power: 1,
  bursts: 3,
  shotsFired: 0,
  enemies: [],
  bullets: [],
  oilDrops: [],
  boss: null,
  bossJustKilled: false,
  victoryT: 0,
  victoryShown: false,
  invuln: 0,
  shake: 0,
  waveBreakT: 0,
  bannerT: 0,
  shootCooldown: 0,
  foamT: 0,
  lanternKick: 0,
  slipT: 0,
  slipCd: 0,
  slipDirX: 0,
  slipDirZ: 1,
  enemyBullets: [],
  aimAngle: Math.PI, // 北 (画面の上)
  aimTarget: Math.PI,
  mouseAim: false,
  mouseMovedT: 0,
  wallCooldown: 0,
};

const BULLET_SPEED = 30;
const BULLET_LIFE = 2.4;
const MAX_BULLETS = 40;
const SLIP_SPEED = 26;
const SLIP_TIME = 0.24;
const SLIP_CD = 1.0;
const BURST_RADIUS = 9.5;
const BURST_MAX = 3;
const WAVE_BREAK_TIME = 2.2;
const bulletGeo = new THREE.SphereGeometry(0.17, 10, 10);
const bulletMat = new THREE.MeshStandardMaterial({
  color: 0xffb84d, emissive: 0xffa63d, emissiveIntensity: 3.4, roughness: 0.3
});

// 弾の段階に応じた数・広がり・光 (1 段階: 1 発・直進 / 2 段階: 3 発・少し広がる / 3 段階: 5 発・広がる)
function spawnBullets(x, z, aimAngle) {
  const power = game.power;
  const count = power === 1 ? 1 : power === 2 ? 3 : 5;
  const spread = power === 1 ? 0 : power === 2 ? 0.11 : 0.22;
  const scale = 1 + (power - 1) * 0.18;
  const glowScale = 1.7 * scale + (power - 1) * 0.5;
  const glowOpacity = Math.min(0.95, 0.85 + (power - 1) * 0.05);
  for (let i = 0; i < count; i++) {
    if (game.bullets.length >= MAX_BULLETS) break;
    const off = (i - (count - 1) / 2) * spread;
    const angle = aimAngle + off;
    const mesh = new THREE.Mesh(bulletGeo, bulletMat);
    mesh.position.set(x, 1.0, z);
    mesh.scale.setScalar(scale);
    scene.add(mesh);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: particleTexture, color: 0xffb84d, transparent: true, opacity: glowOpacity,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    glow.scale.set(glowScale, glowScale, 1);
    glow.position.copy(mesh.position);
    scene.add(glow);
    const vx = Math.sin(angle) * BULLET_SPEED;
    const vz = Math.cos(angle) * BULLET_SPEED;
    game.bullets.push({ mesh, glow, vx, vz, life: BULLET_LIFE, trailT: 0 });
  }
  game.shotsFired++;
}

// ---- 敵の弾 (砲台の輪・ウミツバメの矢・渦殻の 3 方向) ----
const enemyBulletGeo = new THREE.SphereGeometry(0.16, 10, 10);
const enemyBulletMats = {};
function enemyBulletMat(color) {
  if (!enemyBulletMats[color]) {
    enemyBulletMats[color] = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 2.6, roughness: 0.3
    });
  }
  return enemyBulletMats[color];
}

function spawnEnemyBullet(x, z, angle, speed, opts = {}) {
  const color = opts.color || 0xff5a4d;
  const size = opts.size || 1;
  const mesh = new THREE.Mesh(enemyBulletGeo, enemyBulletMat(color));
  mesh.position.set(x, 1.0, z);
  mesh.scale.setScalar(size);
  scene.add(mesh);
  const vx = Math.sin(angle) * speed;
  const vz = Math.cos(angle) * speed;
  game.enemyBullets.push({
    mesh, vx, vz,
    life: opts.life || 5,
    radius: opts.radius || 0.3,
  });
}

function updateEnemyBullets(dt) {
  for (let i = game.enemyBullets.length - 1; i >= 0; i--) {
    const b = game.enemyBullets[i];
    b.life -= dt;
    b.mesh.position.x += b.vx * dt;
    b.mesh.position.z += b.vz * dt;
    const d = Math.hypot(b.mesh.position.x, b.mesh.position.z);
    let dead = b.life <= 0 || d > 95;

    // 舟との当たり
    if (!dead && game.phase === 'play' && game.invuln <= 0) {
      const dx = b.mesh.position.x - ship.group.position.x;
      const dz = b.mesh.position.z - ship.group.position.z;
      if (Math.hypot(dx, dz) < b.radius + 0.75) {
        game.hp--;
        game.invuln = 1.0;
        game.shake = 0.55;
        game.lanternKick = 1;
        sfx.hurt();
        spawnGlowFlash(ship.group.position.x, 1.2, ship.group.position.z, 0xff6a4d, 2.6, 0.38, 0.85, 1.6);
        spawnHitSparks(ship.group.position.x, 1.2, ship.group.position.z, 0xff8a5a, 8, 6.5, 1.6);
        flashHitLight(ship.group.position.x, 1.5, ship.group.position.z, 0xff6a4d, 34);
        dead = true;
        if (game.hp <= 0) {
          gameOver();
          // 残りの弾は消す
          for (let j = game.enemyBullets.length - 1; j >= 0; j--) {
            const bb = game.enemyBullets[j];
            scene.remove(bb.mesh);
          }
          game.enemyBullets = [];
          return;
        }
      }
    }

    if (dead) {
      scene.remove(b.mesh);
      game.enemyBullets.splice(i, 1);
    }
  }
}

function showBanner(main, sub = '', dur = 1.7) {
  bannerMainEl.textContent = main;
  bannerSubEl.textContent = sub;
  bannerEl.classList.add('show');
  game.bannerT = dur;
}

function resetGame() {
  // 敵を片付ける
  for (const e of game.enemies) e.dispose(scene);
  game.enemies = [];
  for (const b of game.bullets) {
    scene.remove(b.mesh);
    scene.remove(b.glow);
    b.glow.material.dispose();
  }
  game.bullets = [];
  for (const d of game.oilDrops) d.dispose(scene);
  game.oilDrops = [];
  if (game.boss) {
    game.boss.dispose(scene);
    game.boss = null;
  }
  game.bossJustKilled = false;
  game.wave = 1;
  game.hp = game.maxHp;
  game.score = 0;
  game.defeated = 0;
  game.oil = 0;
  game.power = 1;
  game.bursts = 3;
  game.shotsFired = 0;
  game.invuln = 0;
  game.shake = 0;
  game.waveBreakT = 0;
  game.shootCooldown = 0;
  game.aimAngle = Math.PI;
  game.aimTarget = Math.PI;
  game.wallCooldown = 0;
  game.slipT = 0;
  game.slipCd = 0;
  game.slipDirX = 0;
  game.slipDirZ = 1;
  game.victoryT = 0;
  game.victoryShown = false;
  world.lhTarget = 0;
  for (const b of game.enemyBullets) {
    scene.remove(b.mesh);
  }
  game.enemyBullets = [];
  ship.group.position.set(0, 0.42, 0);
  ship.heading = Math.PI;
  ship.vel.set(0, 0, 0);
  spawnWave({ scene, game, ship }, 1);
  const wt = waveBannerText(1);
  showBanner(wt.main, wt.sub);
}

function startGame() {
  sfx.ensure();
  sfx.start();
  resetGame();
  game.phase = 'play';
  titleOverlay.classList.add('hidden');
  gameOverOverlay.classList.add('hidden');
  victoryOverlay.classList.add('hidden');
}

function gameOver() {
  game.phase = 'gameOver';
  world.lhTarget = 0;
  // 大霧貝を片付ける
  if (game.boss) {
    game.boss.dispose(scene);
    game.boss = null;
  }
  // 敵の弾を消す
  for (const b of game.enemyBullets) {
    scene.remove(b.mesh);
  }
  game.enemyBullets = [];
  // 灯油の滴も消す
  for (const d of game.oilDrops) d.dispose(scene);
  game.oilDrops = [];
  sfx.gameOver();
  goWave.textContent = String(game.wave);
  goScore.textContent = String(game.score);
  goDefeated.textContent = String(game.defeated);
  gameOverOverlay.classList.remove('hidden');
  victoryOverlay.classList.add('hidden');
}

// 大霧貝を出す (4 波目・8 波目の後)
// 8 波目の後は「大霧貝の強い版」(大きい・速い・多い)
function spawnBoss(wave) {
  const final = wave === 8;
  const hp = final ? 55 : 30;
  const p = ship.group.position;
  const angle = Math.atan2(p.x, p.z) + Math.PI + (Math.random() - 0.5) * 0.8;
  const x = Math.sin(angle) * 26;
  const z = Math.cos(angle) * 26;
  game.boss = new BigClam(scene, x, z, { hp, wave, final });
  game.phase = 'boss';
  showBanner('大霧貝', final ? '最後の大霧貝' : '殻を開けた時だけ弱点に当たる');
  sfx.bossStage();
}

// 大霧貝を倒した
function killBoss() {
  const boss = game.boss;
  if (!boss) return;
  const x = boss.group.position.x, y = boss.group.position.y, z = boss.group.position.z;
  boss.dispose(scene);
  game.boss = null;
  // 大きな霧の爆発
  spawnMistBurst(x, y, z, 0x9fd4e8, { mist: 26, sparks: 10, bright: 1.6 });
  spawnGlowFlash(x, y, z, 0xffb84d, 3.4, 0.4, 0.9, 1.6);
  flashHitLight(x, y + 1, z, 0x9fd4e8, 60);
  sfx.bossDie();
  game.score += 1000;
  game.defeated++;
  game.shake = Math.max(game.shake, 0.5);
  // 灯油の滴を 3 滴落とす
  for (let i = 0; i < 3; i++) {
    game.oilDrops.push(new OilDrop(scene, x + (Math.random() - 0.5) * 2.4, z + (Math.random() - 0.5) * 2.4));
  }
  if (game.wave === 8) {
    // クリア: 灯台に火がともる
    game.phase = 'victory';
    game.victoryT = 0;
    game.victoryShown = false;
    world.lhTarget = 1;
    sfx.victory();
    lighthouseBurst();
    showBanner('灯台に火がともった', 'クリア', 2.4);
  } else {
    game.phase = 'play';
    game.bossJustKilled = true;
    game.waveBreakT = 1.6;
    showBanner('大霧貝 撃破', '次の波へ');
  }
}

// 灯台に火がともる: 光の粒が灯台から舞う
function lighthouseBurst() {
  const lh = world.lighthouse.position;
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 2.4;
    particles.spawn(
      lh.x + Math.cos(a) * r, 8.5 + Math.random() * 1.6, lh.z + Math.sin(a) * r,
      { color: 0xffd98a, scale: 3.2 + Math.random() * 3.4, life: 1.3 + Math.random() * 0.9,
        vx: Math.cos(a) * 2.2, vy: 1.4 + Math.random() * 2.2, vz: Math.sin(a) * 2.2,
        opacity: 0.75, grow: 1.6, bright: 1.6 }
    );
  }
}

function showVictory() {
  vScore.textContent = String(game.score);
  vDefeated.textContent = String(game.defeated);
  victoryOverlay.classList.remove('hidden');
}

// ---------- 滑り (K) と灯りの輪 (L) ----------
const rings = [];
function spawnRing(x, z) {
  const geo = new THREE.RingGeometry(0.82, 1.0, 64);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffd98a, transparent: true, opacity: 0.95,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.78, z);
  scene.add(mesh);
  rings.push({ mesh, life: 0, maxLife: 0.5, maxR: BURST_RADIUS });
}

function updateRings(dt) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.life += dt;
    const k = r.life / r.maxLife;
    if (k >= 1) {
      scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
      rings.splice(i, 1);
      continue;
    }
    const ease = 1 - Math.pow(1 - k, 2);
    const s = 0.5 + ease * r.maxR;
    r.mesh.scale.set(s, s, 1);
    r.mesh.material.opacity = 0.95 * (1 - k);
  }
}

function trySlip() {
  if (game.phase !== 'play') return;
  if (game.slipCd > 0 || game.slipT > 0) return;
  const moveX = (keys['d'] ? 1 : 0) - (keys['a'] ? 1 : 0);
  const moveZ = (keys['s'] ? 1 : 0) - (keys['w'] ? 1 : 0);
  let dirX, dirZ;
  if (Math.hypot(moveX, moveZ) > 0) {
    const l = Math.hypot(moveX, moveZ);
    dirX = moveX / l; dirZ = moveZ / l;
  } else {
    // 横へ: 狙いの向きに垂直 (船の右 = ローカル -X)
    dirX = -Math.cos(game.aimAngle);
    dirZ = Math.sin(game.aimAngle);
  }
  game.slipDirX = dirX;
  game.slipDirZ = dirZ;
  game.slipT = SLIP_TIME;
  game.slipCd = SLIP_CD;
  sfx.slip();
  const p = ship.group.position;
  particles.spawn(p.x, 0.55, p.z, {
    color: 0xffffff, scale: 1.7, life: 0.55, vy: 0.3, grow: 2.8, opacity: 0.7, drag: 1.2
  });
  particles.spawn(p.x, 0.55, p.z, {
    color: 0xffffff, scale: 1.1, life: 0.45, vy: 0.2, grow: 2.2, opacity: 0.5, drag: 1.2
  });
}

function tryBurst() {
  if (game.phase !== 'play') return;
  if (game.bursts <= 0) return;
  game.bursts--;
  const p = ship.group.position;
  spawnRing(p.x, p.z);
  // 周りの敵の弾を消す
  for (let i = game.enemyBullets.length - 1; i >= 0; i--) {
    const b = game.enemyBullets[i];
    const d = Math.hypot(b.mesh.position.x - p.x, b.mesh.position.z - p.z);
    if (d < BURST_RADIUS) {
      scene.remove(b.mesh);
      game.enemyBullets.splice(i, 1);
    }
  }
  // 近くの敵を押し返す
  for (const e of game.enemies) {
    const dx = e.group.position.x - p.x;
    const dz = e.group.position.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d < BURST_RADIUS) {
      const f = (1 - d / BURST_RADIUS) * 24 + 8;
      e.knockX += (dx / d) * f;
      e.knockZ += (dz / d) * f;
    }
  }
  sfx.burst();
  game.lanternKick = 1;
  game.shake = Math.max(game.shake, 0.32);
  spawnGlowFlash(p.x, 1.3, p.z, 0xffd98a, 3.6, 0.42, 0.85, 1.6);
  spawnHitSparks(p.x, 1.2, p.z, 0xffd98a, 10, 7.5, 1.7);
  flashHitLight(p.x, 1.6, p.z, 0xffd98a, 42);
}

// ---------- input ----------
// W A S D: 移動 / ← ↑ → ↓: 狙う向き / J かクリック: 撃つ / Enter: 始める
const keys = {};

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'enter') {
    if (game.phase === 'title' || game.phase === 'gameOver' || game.phase === 'victory') startGame();
    return;
  }
  if (k === 'k') { trySlip(); return; }
  if (k === 'l') { tryBurst(); return; }
  keys[k] = true;
});
window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; });

// マウス: 狙う向き (マウス移動で狙い・クリックで撃つ)
const mouseNdc = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
let mouseDown = false;

function updateMouseAim() {
  raycaster.setFromCamera(mouseNdc, camera);
  const t = (0.5 - raycaster.ray.origin.y) / raycaster.ray.direction.y;
  if (t > 0) {
    const px = raycaster.ray.origin.x + raycaster.ray.direction.x * t;
    const pz = raycaster.ray.origin.z + raycaster.ray.direction.z * t;
    const dx = px - ship.group.position.x;
    const dz = pz - ship.group.position.z;
    if (Math.hypot(dx, dz) > 0.5) {
      game.aimTarget = Math.atan2(dx, dz);
      game.mouseAim = true;
      game.mouseMovedT = 0;
    }
  }
}

canvas.addEventListener('mousemove', (e) => {
  mouseNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  updateMouseAim();
});
canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  if (game.phase === 'title' || game.phase === 'gameOver' || game.phase === 'victory') {
    startGame();
    return;
  }
  mouseDown = true;
  updateMouseAim();
});
window.addEventListener('mouseup', () => { mouseDown = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// タイトル・ゲームオーバーのオーバーレイ上でもクリックで始まる
titleOverlay.addEventListener('click', () => { if (game.phase === 'title') startGame(); });
gameOverOverlay.addEventListener('click', () => { if (game.phase === 'gameOver') startGame(); });
victoryOverlay.addEventListener('click', () => { if (game.phase === 'victory') startGame(); });

// ---------- resize ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- HUD ----------
const pips = [];
for (let i = 0; i < game.maxHp; i++) {
  const div = document.createElement('div');
  div.className = 'pip';
  pipsEl.appendChild(div);
  pips.push(div);
}

function updateHud() {
  hudWave.textContent = game.phase === 'boss' ? 'ボス' : `${game.wave}/${game.waves}`;
  hudScore.textContent = String(game.score);
  hudDefeated.textContent = String(game.defeated);
  hudOil.textContent = String(game.oil);
  hudPower.textContent = `${game.power} 段`;
  hudBursts.textContent = String(game.bursts);
  if (game.slipCd <= 0 && game.slipT <= 0) {
    hudSlip.textContent = '滑り 準備';
    hudSlip.classList.add('ready');
  } else {
    hudSlip.textContent = `滑り ${Math.max(0, game.slipCd).toFixed(1)}`;
    hudSlip.classList.remove('ready');
  }
  for (let i = 0; i < pips.length; i++) {
    pips[i].classList.toggle('on', i < game.hp);
  }
  if (game.boss) {
    bossBarEl.style.display = 'block';
    const stage = game.boss.stage;
    const stageLabel = ['Ⅰ', 'Ⅱ', 'Ⅲ'][stage - 1] || '';
    bossLabelEl.textContent = game.boss.final ? `大霧貝 最終 ${stageLabel}` : `大霧貝 ${stageLabel}`;
    bossBarEl.classList.toggle('final', game.boss.final === true);
    bossFillEl.style.width = `${Math.max(0, (game.boss.hp / game.boss.maxHp) * 100)}%`;
  } else {
    bossBarEl.style.display = 'none';
    bossBarEl.classList.remove('final');
  }
}

// ---------- loop ----------
const clock = new THREE.Clock();
let elapsed = 0;

function update(dt) {
  elapsed += dt;
  const t = elapsed;

  // バナー
  if (game.bannerT > 0) {
    game.bannerT -= dt;
    if (game.bannerT <= 0) bannerEl.classList.remove('show');
  }

  // 狙い: 矢印キーで固定方向に (マウスが動いた時はマウス優先)
  if (keys['arrowleft']) game.aimTarget = Math.atan2(-1, 0);
  else if (keys['arrowright']) game.aimTarget = Math.atan2(1, 0);
  else if (keys['arrowup']) game.aimTarget = Math.atan2(0, -1);
  else if (keys['arrowdown']) game.aimTarget = Math.atan2(0, 1);
  game.mouseMovedT += dt;
  // 狙いを滑らかに合わせる
  let aimDiff = game.aimTarget - game.aimAngle;
  while (aimDiff > Math.PI) aimDiff -= Math.PI * 2;
  while (aimDiff < -Math.PI) aimDiff += Math.PI * 2;
  game.aimAngle += aimDiff * Math.min(1, dt * 14);

  if (game.phase === 'play' || game.phase === 'boss') {
    // 滑りのタイマー
    if (game.slipCd > 0) game.slipCd -= dt;
    if (game.slipT > 0) {
      game.slipT -= dt;
      if (game.slipT <= 0) {
        // 滑りの後の滑り込み (少しだけ残して静止へ)
        ship.vel.x = game.slipDirX * 5;
        ship.vel.z = game.slipDirZ * 5;
      }
    }

    // 移動・傾き
    const moveX = (keys['d'] ? 1 : 0) - (keys['a'] ? 1 : 0);
    const moveZ = (keys['s'] ? 1 : 0) - (keys['w'] ? 1 : 0);
    const slip = { active: game.slipT > 0, dirX: game.slipDirX, dirZ: game.slipDirZ, speed: SLIP_SPEED };
    const shipState = {
      shoot: game.lanternKick,
      slip: game.slipT > 0 ? Math.min(1, game.slipT / SLIP_TIME) : 0,
      hurt: game.invuln > 0 ? Math.min(1, game.invuln / 1.0) : 0,
    };
    const { moving, wallHit } = updateShip(ship, t, dt, moveX, moveZ, game.aimAngle, world.islands, slip, shipState);
    if (wallHit && game.wallCooldown <= 0) {
      game.wallCooldown = 0.35;
      sfx.bump();
      game.lanternKick = Math.max(game.lanternKick, 0.5);
      particles.spawn(wallHit.x, 0.55, wallHit.z, {
        color: 0xffffff, scale: 1.6, life: 0.65, vy: 0.35, grow: 2.8, opacity: 0.65, drag: 1.0
      });
      particles.spawn(wallHit.x, 0.55, wallHit.z, {
        color: 0xffffff, scale: 1.0, life: 0.5, vy: 0.25, grow: 2.2, opacity: 0.5, drag: 1.0
      });
    }
    if (game.wallCooldown > 0) game.wallCooldown -= dt;

    // 航跡 (泡・V 字の泡の筋)
    game.foamT -= dt;
    if (moving && game.foamT <= 0) {
      game.foamT = 0.06;
      const backDist = 1.35;
      const backX = ship.group.position.x - Math.sin(ship.heading) * backDist;
      const backZ = ship.group.position.z - Math.cos(ship.heading) * backDist;
      spawnWakeFoam(backX, backZ, ship.heading, ship.speedNow);
    }

    // 滑りの残像
    if (game.slipT > 0) {
      const p = ship.group.position;
      particles.spawn(p.x, 1.0, p.z, {
        color: 0xffd98a, scale: 1.6, life: 0.34, opacity: 0.6, bright: 1.5
      });
      particles.spawn(p.x, 1.0, p.z, {
        color: 0xffd98a, scale: 0.8, life: 0.26, opacity: 0.8, bright: 1.8
      });
      particles.spawn(p.x, 0.55, p.z, {
        color: 0xffffff, scale: 1.1, life: 0.42, vy: 0.18, grow: 2.2, opacity: 0.5, drag: 1.0
      });
    }

    // 撃つ
    game.shootCooldown -= dt;
    const wantShoot = keys['j'] || mouseDown;
    if (wantShoot && game.shootCooldown <= 0) {
      game.shootCooldown = 0.18;
      const bx = ship.group.position.x + Math.sin(game.aimAngle) * 1.5;
      const bz = ship.group.position.z + Math.cos(game.aimAngle) * 1.5;
      spawnBullets(bx, bz, game.aimAngle);
      game.lanternKick = 1;
      sfx.shoot();
      // リコイル (弾を撃つと舟が少し押し戻される)
      ship.vel.x -= Math.sin(game.aimAngle) * 1.5;
      ship.vel.z -= Math.cos(game.aimAngle) * 1.5;
      // マズルフラッシュ
      spawnGlowFlash(bx, 1.1, bz, 0xffb84d, 2.1, 0.18, 0.9, 1.7);
      spawnHitSparks(bx, 1.1, bz, 0xffd98a, 3, 4.5, 1.7);
    }

    // 弾の更新
    for (let i = game.bullets.length - 1; i >= 0; i--) {
      const b = game.bullets[i];
      b.life -= dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.z += b.vz * dt;
      b.glow.position.copy(b.mesh.position);
      b.trailT -= dt;
      if (b.trailT <= 0) {
        b.trailT = 0.04;
        // 弾の尾: 芯の明るい粒 + 少し後ろへ流れる柔らかい粒
        particles.spawn(b.mesh.position.x, 1.0, b.mesh.position.z, {
          color: 0xffb84d, scale: 0.62 + (game.power - 1) * 0.22, life: 0.3, opacity: 0.8,
          vx: -b.vx * 0.06, vz: -b.vz * 0.06, bright: 1.7
        });
        particles.spawn(b.mesh.position.x, 1.0, b.mesh.position.z, {
          color: 0xffc46a, scale: 1.05 + (game.power - 1) * 0.3, life: 0.24, opacity: 0.4,
          vx: -b.vx * 0.04, vz: -b.vz * 0.04, bright: 1.3
        });
      }
      const dist = Math.hypot(b.mesh.position.x, b.mesh.position.z);
      let dead = b.life <= 0 || dist > 95;

      // 大霧貝との当たり (殻を開けた時だけ弱点に当たる)
      if (!dead && game.boss) {
        const boss = game.boss;
        const bdx = boss.group.position.x - b.mesh.position.x;
        const bdz = boss.group.position.z - b.mesh.position.z;
        if (Math.hypot(bdx, bdz) < boss.hitRadius) {
          if (boss.weakPointOpen()) {
            boss.hp--;
            const ex = boss.group.position.x, ey = boss.group.position.y, ez = boss.group.position.z;
            spawnHitSparks(ex, ey + 1.2, ez, 0xffb84d, 8, 6.5, 1.6);
            spawnGlowFlash(ex, ey + 1.2, ez, 0xffb84d, 2.2, 0.22, 0.85, 1.6);
            flashHitLight(ex, ey + 1.6, ez, 0xffc46a, 30);
            sfx.hit();
            if (boss.hp <= 0) killBoss();
          } else {
            // 殻を閉じている: 当たっても無効
            spawnHitSparks(b.mesh.position.x, 1.0, b.mesh.position.z, 0x9fd4e8, 3, 3.5, 1.3);
            sfx.clank();
          }
          dead = true;
        }
      }

      // 敵との当たり
      if (!dead) {
        for (let j = game.enemies.length - 1; j >= 0; j--) {
          const e = game.enemies[j];
          if (!e.alive) continue;
          const dx = e.group.position.x - b.mesh.position.x;
          const dz = e.group.position.z - b.mesh.position.z;
          if (Math.hypot(dx, dz) < e.hitRadius) {
            e.hp--;
            if (e.hp <= 0) {
              killEnemy(j, true);
            } else {
              // 当たった時の粒と光 (倒しきれなかった)
              const ex = e.group.position.x, ey = e.group.position.y, ez = e.group.position.z;
              spawnHitSparks(ex, ey, ez, 0xffb84d, 7, 6.5, 1.6);
              spawnGlowFlash(ex, ey, ez, 0xffb84d, 1.7, 0.2, 0.8, 1.6);
              flashHitLight(ex, ey + 0.6, ez, 0xffc46a, 26);
              sfx.hit();
              // 少し押し返す (砲台は動かない)
              if (e.type !== 'buoy' && e.type !== 'bird') {
                const d = Math.hypot(dx, dz) || 1;
                e.knockX += (dx / d) * 6;
                e.knockZ += (dz / d) * 6;
              }
            }
            dead = true;
            break;
          }
        }
      }

      if (dead) {
        scene.remove(b.mesh);
        scene.remove(b.glow);
        b.glow.material.dispose();
        game.bullets.splice(i, 1);
      }
    }

    // 敵の更新
    for (let i = game.enemies.length - 1; i >= 0; i--) {
      const e = game.enemies[i];
      e.update(t, dt, ship.group.position, world.islands);
      // 飛び去った敵 (ウミツバメが範囲外へ) は消える
      if (!e.alive) {
        e.dispose(scene);
        game.enemies.splice(i, 1);
        continue;
      }
      if (game.slipT > 0) continue; // 滑りの間は当たらない
      // 出現直後の敵は当たらない (分裂した小さな霧くらげが即座に当たらないように)
      if (e.spawnT < 0.6) continue;
      const dx = e.group.position.x - ship.group.position.x;
      const dz = e.group.position.z - ship.group.position.z;
      if (Math.hypot(dx, dz) < e.contactRadius) {
        // 触れた: 灯芯が減る
        if (game.invuln <= 0) {
          game.hp--;
          game.invuln = 1.0;
          game.shake = 0.55;
          game.lanternKick = 1;
          sfx.hurt();
          spawnGlowFlash(ship.group.position.x, 1.2, ship.group.position.z, 0xff6a4d, 2.6, 0.38, 0.85, 1.6);
          spawnHitSparks(ship.group.position.x, 1.2, ship.group.position.z, 0xff8a5a, 8, 6.5, 1.6);
          flashHitLight(ship.group.position.x, 1.5, ship.group.position.z, 0xff6a4d, 34);
          if (game.hp <= 0) {
            killEnemy(i, false);
            gameOver();
            return;
          }
        }
        killEnemy(i, false);
      }
    }

    // 敵の弾を実際に発射する (敵が溜めた pendingShots を流す)
    for (const e of game.enemies) {
      if (e.pendingShots && e.pendingShots.length) {
        for (const s of e.pendingShots) {
          spawnEnemyBullet(s.x, s.z, s.angle, s.speed, s);
        }
        e.pendingShots.length = 0;
        if (e.type === 'buoy') sfx.cannon();
        else if (e.type === 'bird') sfx.birdShot();
        else if (e.type === 'vortex') sfx.vortexShot();
      }
    }

    // 大霧貝の更新 (3 段階・前触れ・突進・霧くらげ吐き)
    if (game.boss) {
      game.boss.update(t, dt, ship.group.position, world.islands);
      // イベント (前触れ・発射・突進・吐く・段階変更) の音と表示
      for (const ev of game.boss.events) {
        if (ev === 'warn') sfx.bossWarn();
        else if (ev === 'ring') sfx.bossRing();
        else if (ev === 'charge') sfx.bossCharge();
        else if (ev === 'spit') sfx.bossSpit();
        else if (ev === 'stage') {
          sfx.bossStage();
          const stage = game.boss.stage;
          const label = ['Ⅰ', 'Ⅱ', 'Ⅲ'][stage - 1] || '';
          const action = stage === 1 ? '霧の弾の輪' : stage === 2 ? '殻を閉じて突進' : '小さな霧くらげを吐く';
          showBanner(`大霧貝 ${label}`, action, 1.6);
        }
      }
      game.boss.events.length = 0;
      // 霧の弾の輪 (敵の弾として流す)
      for (const s of game.boss.pendingShots) {
        spawnEnemyBullet(s.x, s.z, s.angle, s.speed, s);
      }
      game.boss.pendingShots.length = 0;
      // 小さな霧くらげを吐く (敵として出す)
      for (const sp of game.boss.pendingSpits) {
        game.enemies.push(new FogGhost(scene, sp.x, sp.z, game.wave, true));
      }
      game.boss.pendingSpits.length = 0;
      // 大霧貝の吐く霧 (殻が開いた瞬間・開いている間・吐く時)
      for (const m of game.boss.pendingMists) {
        spawnMistBurst(m.x, m.y, m.z, m.color, { mist: m.count, sparks: 0, bright: 1.1 });
      }
      game.boss.pendingMists.length = 0;

      // 大霧貝に触れた (灯芯が減る・大霧貝は倒れない)
      if (game.slipT <= 0) {
        const dx = game.boss.group.position.x - ship.group.position.x;
        const dz = game.boss.group.position.z - ship.group.position.z;
        if (Math.hypot(dx, dz) < game.boss.contactRadius) {
          if (game.invuln <= 0) {
            game.hp--;
            game.invuln = 1.0;
            game.shake = 0.55;
            game.lanternKick = 1;
            sfx.hurt();
            spawnGlowFlash(ship.group.position.x, 1.2, ship.group.position.z, 0xff6a4d, 2.6, 0.38, 0.85, 1.6);
            spawnHitSparks(ship.group.position.x, 1.2, ship.group.position.z, 0xff8a5a, 8, 6.5, 1.6);
            flashHitLight(ship.group.position.x, 1.5, ship.group.position.z, 0xff6a4d, 34);
            if (game.hp <= 0) {
              gameOver();
              return;
            }
          }
        }
      }
    }

    // 敵の弾の更新
    updateEnemyBullets(dt);
    if (game.phase !== 'play' && game.phase !== 'boss') return;

    // 灯油の滴: 舟に吸い寄せられる・集めると弾が強くなる (3 段階)
    for (let i = game.oilDrops.length - 1; i >= 0; i--) {
      const d = game.oilDrops[i];
      d.update(dt, t, ship.group.position);
      const dx = d.group.position.x - ship.group.position.x;
      const dz = d.group.position.z - ship.group.position.z;
      if (Math.hypot(dx, dz) < 1.15) {
        const before = game.power;
        game.oil++;
        game.power = powerFromOil(game.oil);
        sfx.pickup();
        spawnGlowFlash(d.group.position.x, 1.1, d.group.position.z, 0xffd98a, 2.1, 0.32, 0.8, 1.6);
        spawnHitSparks(d.group.position.x, 1.1, d.group.position.z, 0xffd98a, 5, 4.5, 1.6);
        if (game.power > before) {
          sfx.powerUp();
          spawnGlowFlash(ship.group.position.x, 1.5, ship.group.position.z, 0xffd98a, 3.6, 0.5, 0.85, 1.6);
          spawnHitSparks(ship.group.position.x, 1.5, ship.group.position.z, 0xffd98a, 10, 7.0, 1.7);
          flashHitLight(ship.group.position.x, 1.6, ship.group.position.z, 0xffd98a, 40);
        }
        d.dispose(scene);
        game.oilDrops.splice(i, 1);
        continue;
      }
      if (!d.alive) {
        d.dispose(scene);
        game.oilDrops.splice(i, 1);
      }
    }

    // 無敵時間
    if (game.invuln > 0) game.invuln -= dt;

    // 波の切れ目: 短い休みのあと次の波へ (大霧貝戦中は休みを入れない)
    if (game.phase === 'play') {
      if (game.enemies.length === 0) {
        // 休みの間は残りの敵の弾を消す (休みのため)
        if (game.waveBreakT <= 0) {
          for (const b of game.enemyBullets) {
            scene.remove(b.mesh);
          }
          game.enemyBullets = [];
          game.waveBreakT = WAVE_BREAK_TIME;
        }
        game.waveBreakT -= dt;
        // 休みの表示 (カウントダウン)
        bannerMainEl.textContent = game.bossJustKilled ? '大霧貝 撃破' : `第 ${game.wave} 波 クリア`;
        bannerSubEl.textContent = `次の波まで ${Math.max(0, game.waveBreakT).toFixed(1)} 秒`;
        bannerEl.classList.add('show');
        game.bannerT = 0.2;
        if (game.waveBreakT <= 0) {
          if (game.bossJustKilled) {
            // 大霧貝を倒した → 次の波へ
            game.bossJustKilled = false;
            game.wave++;
            game.bursts = Math.min(BURST_MAX, game.bursts + 1);
            spawnWave({ scene, game, ship }, game.wave);
            const wt = waveBannerText(game.wave);
            showBanner(wt.main, wt.sub);
            sfx.wave();
          } else if (game.wave === 4 || game.wave === 8) {
            // 4 波目・8 波目の後は大霧貝
            spawnBoss(game.wave);
          } else {
            game.wave++;
            game.bursts = Math.min(BURST_MAX, game.bursts + 1);
            spawnWave({ scene, game, ship }, game.wave);
            const wt = waveBannerText(game.wave);
            showBanner(wt.main, wt.sub);
            sfx.wave();
          }
        }
      } else {
        game.waveBreakT = 0;
      }
    }
  } else {
    // クリア: 灯台が灯り・少し待ってからクリア画面
    if (game.phase === 'victory') {
      game.victoryT += dt;
      if (game.victoryT > 1.7 && !game.victoryShown) {
        game.victoryShown = true;
        showVictory();
      }
    }
    // タイトル・ゲームオーバー・クリア: 舟は静止・敵はゆらゆら
    ship.group.position.y = 0.42 + Math.sin(t * 1.7) * 0.13;
    let diff = game.aimAngle - ship.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ship.group.rotation.y += diff * Math.min(1, dt * 4);
    ship.heading = ship.group.rotation.y;
    ship.speedNow = 0;
    // 旗は静かに揺れる
    ship.flag.rotation.y = Math.sin(t * 6.5) * 0.18;
    ship.flag.rotation.z = Math.sin(t * 4.2) * 0.12;
    for (let i = game.enemies.length - 1; i >= 0; i--) {
      const e = game.enemies[i];
      e.update(t, dt, ship.group.position, world.islands);
      if (e.pendingShots) e.pendingShots.length = 0;
      if (!e.alive) {
        e.dispose(scene);
        game.enemies.splice(i, 1);
      }
    }
  }

  // 灯りのキック (撃つ時に灯りが強まる)
  if (game.lanternKick > 0) game.lanternKick = Math.max(0, game.lanternKick - dt * 5);
  const hurtFlicker = game.invuln > 0 && (game.phase === 'play' || game.phase === 'boss')
    ? (Math.sin(t * 34) > 0 ? 1.5 : 0.45)
    : 1;
  const lanternBoost = 1 + game.lanternKick * 1.15;
  ship.lanternMat.emissiveIntensity = 2.6 * lanternBoost * hurtFlicker;
  ship.bowLampMat.emissiveIntensity = 1.8 * lanternBoost * hurtFlicker;
  ship.lanternLight.intensity = 26 * lanternBoost * hurtFlicker;
  ship.glowMat.opacity = 0.36 * lanternBoost * hurtFlicker;
  ship.reflMat.opacity = 0.2 * lanternBoost * hurtFlicker;
  if (game.phase === 'gameOver') {
    ship.lanternMat.emissiveIntensity = 0.7;
    ship.bowLampMat.emissiveIntensity = 0.5;
    ship.lanternLight.intensity = 4.5;
    ship.glowMat.opacity = 0.14;
    ship.reflMat.opacity = 0.06;
  }

  // 世界の更新
  updateWorld(world, t, dt, ship.group.position);

  // 航跡
  updateWake(wake, ship, dt);

  // 粒子
  particles.setScale(renderer.domElement.height, camera.fov);
  particles.update(dt);
  updateRings(dt);
  // 当たった時の光は減衰して消える
  if (hitLight.intensity > 0) hitLight.intensity = Math.max(0, hitLight.intensity - dt * 130);

  // カメラ
  updateCamera(dt, t);

  // 揺れ
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 1.6);

  updateHud();
}

// 敵のタイプ別の消える色
const KILL_COLORS = {
  ghost: 0x9fd4e8,
  buoy: 0xff8a5a,
  bird: 0x8a7aff,
  vortex: 0x6ee7d8,
};

function killEnemy(index, byBullet) {
  const e = game.enemies[index];
  if (!e) return;
  const x = e.group.position.x, y = e.group.position.y, z = e.group.position.z;
  const type = e.type;
  const small = e.small;
  e.dispose(scene);
  game.enemies.splice(index, 1);
  // 霧の粒になって消える (色は敵の種類に合わせる)
  const killColor = KILL_COLORS[type] || 0x9fd4e8;
  spawnMistBurst(x, y, z, killColor, { mist: 14, sparks: 6, bright: 1.5 });
  flashHitLight(x, y + 0.6, z, killColor, 30);
  if (byBullet) {
    spawnGlowFlash(x, y, z, 0xffb84d, 2.2, 0.24, 0.85, 1.6);
    game.score += 100;
    game.defeated++;
    sfx.die();
    // 灯油の滴を落とす (倒した敵が落とす)
    game.oilDrops.push(new OilDrop(scene, x + (Math.random() - 0.5) * 0.9, z + (Math.random() - 0.5) * 0.9));
    // 霧くらげは小さく分かれる (大きい方だけ)
    if (type === 'ghost' && !small) {
      for (let k = 0; k < 2; k++) {
        const a = Math.random() * Math.PI * 2;
        const smallGhost = new FogGhost(
          scene, x + Math.cos(a) * 0.9, z + Math.sin(a) * 0.9, game.wave, true
        );
        game.enemies.push(smallGhost);
      }
    }
  }
}

// ---------- camera ----------
const camTarget = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
function updateCamera(dt, t) {
  if (game.phase === 'title') {
    const a = t * 0.1;
    camTarget.set(Math.sin(a) * 38, 27, Math.cos(a) * 38);
    lookTarget.set(0, 1.5, 0);
  } else if (game.phase === 'victory') {
    // クリア: ゆっくり舟の周りを回る (灯台を見せる)
    const a = t * 0.16;
    const p = ship.group.position;
    camTarget.set(p.x + Math.sin(a) * 30, 24, p.z + Math.cos(a) * 30);
    lookTarget.set(p.x, 1.2, p.z);
  } else {
    const p = ship.group.position;
    if (game.boss) {
      // 大霧貝の時は引いて全体を見せる
      const b = game.boss.group.position;
      const mx = (p.x + b.x) / 2, mz = (p.z + b.z) / 2;
      camTarget.set(mx, 33, mz + 23);
      lookTarget.set(mx, 0.6, mz);
    } else {
      camTarget.set(p.x, 26, p.z + 17);
      lookTarget.set(p.x, 0.6, p.z);
    }
  }
  const k = Math.min(1, dt * 3.2);
  camera.position.lerp(camTarget, k);
  camera.lookAt(lookTarget);
  if (game.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * game.shake;
    camera.position.y += (Math.random() - 0.5) * game.shake * 0.6;
    camera.position.z += (Math.random() - 0.5) * game.shake;
  }
}

// ---------- getState / window.__game ----------
function getState() {
  return {
    phase: game.phase,
    wave: game.wave,
    waves: game.waves,
    hp: game.hp,
    maxHp: game.maxHp,
    score: game.score,
    defeated: game.defeated,
    enemiesAlive: game.enemies.length,
    bossHp: game.boss ? game.boss.hp : 0,
    oil: game.oil,
    power: game.power,
    bursts: game.bursts,
    shotsFired: game.shotsFired,
    playerPos: {
      x: ship.group.position.x,
      y: ship.group.position.y,
      z: ship.group.position.z,
    },
  };
}
window.__game = { renderer, scene, camera, getState };

// ---------- start (タイトル画面) ----------
game.phase = 'title';
game.wave = 1;
game.hp = game.maxHp;
game.score = 0;
game.defeated = 0;
game.shotsFired = 0;
game.oil = 0;
game.power = 1;
game.bursts = 3;
game.slipT = 0;
game.slipCd = 0;
bannerEl.classList.remove('show');

// ---------- render loop ----------
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  update(dt);
  composer.render();
}
loop();
