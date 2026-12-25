import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCourse, buildEnvironment, heightAt } from './course.js';
import { MAX_SPEED, LAPS, roadState, maxSpeedFor, steerRateFor, accelFor, slopeDelta, offRoadDrag, tiltFor, DRIFT_STEER_MULT, DRIFT_DRAG, BOOST_TOP_SPEED, boostAccelFor, stepDrift } from './physics.js';
import { ParticleSystem } from './particles.js';
import { CARS, createCart } from './cart.js';
import { buildState } from './state.js';
import { ITEMS, rollItem, createSheathMesh, ItemSystem } from './items.js';
import { botDecision, shouldUseItem } from './bot.js';
import { drawItemIcon, speedFraction, isFinalLap } from './hud.js';
import { createComposer } from './postfx.js';

// ---------- renderer / scene / camera ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 3000);
camera.position.set(0, 60, 200);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

// ---------- 後処理 ----------
// EffectComposer → RenderPass → UnrealBloomPass → OutputPass → FXAA
// Bloom は火花・加速の光・鞘だけが光る強さ (postfx.js)
const { composer } = createComposer(renderer, scene, camera, window.innerWidth, window.innerHeight);

// ---------- 明かり ----------
const hemi = new THREE.HemisphereLight(0xbfd9e8, 0x7a9a5a, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2dc, 2.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 400;
sun.shadow.camera.left = -80;
sun.shadow.camera.right = 80;
sun.shadow.camera.top = 80;
sun.shadow.camera.bottom = -80;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(sun.target);

// 太陽の光輪 (空の奥に柔らかな光の輪)
const sunGlowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 246, 220, 1)');
  grad.addColorStop(0.22, 'rgba(255, 238, 196, 0.55)');
  grad.addColorStop(0.55, 'rgba(255, 232, 180, 0.18)');
  grad.addColorStop(1, 'rgba(255, 232, 180, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: sunGlowTex,
  transparent: true,
  opacity: 0.75,
  depthWrite: false,
  fog: false,
}));
sunGlow.scale.set(150, 150, 1);
scene.add(sunGlow);

// ---------- コースと景色 ----------
const course = createCourse();
const { samples, tangents, N, length, segLen, center } = course;
const env = buildEnvironment(scene, course);

// ---------- カート 8 台 ----------
const racers = CARS.map((spec, i) => {
  const built = createCart(spec);
  scene.add(built.group);
  return {
    spec,
    group: built.group,
    pitchGroup: built.pitchGroup,
    body: built.body,
    rider: built.rider,
    headGroup: built.headGroup,
    steeringWheel: built.steeringWheel,
    wheelMeshes: built.wheelMeshes,
    frontYawGroups: built.frontYawGroups,
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    speed: 0,
    steerVis: 0,
    totalProgress: 0,
    lap: 1,
    position: i + 1,
    finished: false,
    finishTime: null,
    nearestIdx: 0,
    lastIdx: 0,
    isPlayer: i === 0,
    accelRamp: 0,
    item: null,
    itemsUsed: 0,
    itemUseDelay: 0,
    itemHeldTime: 0,
    recoverT: 0,
    sailTime: 0,
    sailMesh: null,
    shieldTime: 0,
    shieldCharges: 0,
    shieldMesh: null,
    shieldFlash: 0,
    slowTime: 0,
    spinTime: 0,
  };
});
const player = racers[0];

// パーティクル (1 つの Points にまとめる)
const particles = new ParticleSystem(scene, 800);
const STAGE_COLORS = { 1: 0xffe9a0, 2: 0xffb347, 3: 0xff5a2a };

// 道具の効果 (つむじ風・綿毛・干し草の壁・突風の輪)
const itemSystem = new ItemSystem(scene);

// 種の鞘: コースの数か所に横 1 列に並べる (緑と金のどんぐり・光って回る)
const SHEATH_SPOTS = [15, 90, 180, 280, 370];
const SHEATH_LATERALS = [-3.5, 0, 3.5];
const sheaths = [];
for (const idx of SHEATH_SPOTS) {
  const p = samples[idx];
  const t = tangents[idx];
  const n = new THREE.Vector3(-t.z, 0, t.x).normalize();
  for (const lat of SHEATH_LATERALS) {
    const x = p.x + n.x * lat;
    const z = p.z + n.z * lat;
    const mesh = createSheathMesh();
    mesh.position.set(x, heightAt(x, z) + 1.6, z);
    scene.add(mesh);
    sheaths.push({ x, z, mesh, state: 'active', timer: 0, phase: Math.random() * Math.PI * 2 });
  }
}

// ---------- HUD / 画面 ----------
const hud = document.getElementById('hud');
const hudLap = document.getElementById('hud-lap');
const hudPosition = document.getElementById('hud-position');
const hudTime = document.getElementById('hud-time');
const hudSpeed = document.getElementById('hud-speed');
const speedFill = document.getElementById('speed-fill');
const hudItem = document.getElementById('hud-item');
const itemFrame = document.getElementById('item-frame');
const hudItemIcon = document.getElementById('hud-item-icon');
const finalLapBanner = document.getElementById('final-lap-banner');
const minimap = document.getElementById('minimap');
const mm = minimap.getContext('2d');
const titleEl = document.getElementById('title');
const countdownEl = document.getElementById('countdown');
const countdownNum = document.getElementById('countdown-num');
const resultEl = document.getElementById('result');
const resultList = document.getElementById('result-list');

function showOverlay(el) {
  el.classList.remove('hidden');
}
function hideOverlay(el) {
  el.classList.add('hidden');
}

// ---------- 道具 ----------
// HUD の枠で道具が回って決まる (拾った時)
let hudSpin = null; // { t, duration, final }

function triggerHudSpin(finalItem) {
  hudSpin = { t: 0, duration: 1.1, final: finalItem };
}

// 道具を使う (E・ボットの自動使用)
function useItem(cart) {
  const item = cart.item;
  if (!item) return false;
  cart.item = null;
  if (cart.isPlayer) player.itemsUsed = (player.itemsUsed ?? 0) + 1;
  const fx = Math.sin(cart.heading);
  const fz = Math.cos(cart.heading);
  switch (item) {
    case '追い風の帆':
      cart.sailTime = 3;
      itemSystem.setSail(cart, true);
      break;
    case 'つむじ風の種':
      itemSystem.spawnWhirlwind(cart.x - fx * 3, cart.z - fz * 3, cart);
      break;
    case '綿毛の群れ':
      itemSystem.spawnCotton(cart.x + fx * 5, cart.z + fz * 5, cart.heading, cart);
      break;
    case '風見の盾':
      cart.shieldTime = 6;
      cart.shieldCharges = 1;
      cart.shieldFlash = 0;
      itemSystem.setShield(cart, true);
      break;
    case '干し草の壁':
      itemSystem.spawnHayWall(cart.x - fx * 4.5, cart.z - fz * 4.5, cart.heading, cart);
      break;
    case '突風の輪':
      itemSystem.spawnGustRing(cart.x, cart.z, cart);
      break;
    default:
      return false;
  }
  return true;
}

// 鞘の更新 (回る・揺れる・拾う)。pickupEnabled の時だけ拾う。
function updateSheaths(dt, time, pickupEnabled) {
  for (const sh of sheaths) {
    if (sh.state === 'hidden') {
      sh.timer -= dt;
      if (sh.timer <= 0) {
        sh.state = 'active';
        sh.mesh.visible = true;
      }
      continue;
    }
    sh.mesh.rotation.y += dt * 1.2;
    sh.mesh.position.y = heightAt(sh.x, sh.z) + 1.6 + Math.sin(time * 1.6 + sh.phase) * 0.3;
    if (!pickupEnabled) continue;
    for (const cart of racers) {
      if (cart.item) continue; // 1 度に持てるのは 1 つ
      if (cart.finished) continue;
      const dx = cart.x - sh.x;
      const dz = cart.z - sh.z;
      if (dx * dx + dz * dz < 2.6 * 2.6) {
        cart.item = rollItem(cart.position);
        sh.state = 'hidden';
        sh.timer = 4.0;
        sh.mesh.visible = false;
        if (cart.isPlayer) triggerHudSpin(cart.item);
        else {
          cart.itemUseDelay = (0.8 + Math.random() * 2.2) / (cart.spec.skill ?? 1);
          cart.itemHeldTime = 0;
        }
        break;
      }
    }
  }
}

// ---------- 状態 ----------
let phase = 'title'; // 'title' | 'countdown' | 'race' | 'result'
let countdownT = 0;
let goFlashT = 0;
let raceTime = 0;
let finishedCount = 0;
let titleAngle = 0;
let finalLapShown = false; // 最後の周の知らせを出したか
let finalLapBannerT = 0; // 最後の周の知らせの残り時間
let lastItemDrawn; // 今表示している道具の絵 (毎フレーム描き直さないため)

const keys = {};

// ---------- 入力 ----------
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  keys[e.code] = true;
  if (e.code === 'Enter') onStart();
  if (e.code === 'KeyE' && phase === 'race') useItem(player);
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});
window.addEventListener('pointerdown', () => onStart());
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
});

function onStart() {
  if (phase === 'title' || phase === 'result') startRace();
}

function resetCarts() {
  const gp = samples[0];
  const gt = tangents[0];
  const gn = new THREE.Vector3(-gt.z, 0, gt.x).normalize();
  const laterals = [-4.5, -1.5, 1.5, 4.5];
  for (let i = 0; i < racers.length; i++) {
    const c = racers[i];
    const row = i < 4 ? 0 : 1;
    const lat = laterals[i % 4];
    const back = row === 0 ? 0 : 8;
    const pos = gp.clone().addScaledVector(gn, lat).addScaledVector(gt, -back);
    c.x = pos.x;
    c.z = pos.z;
    c.y = heightAt(c.x, c.z) + 0.05;
    c.heading = Math.atan2(gt.x, gt.z);
    c.speed = 0;
    c.steerVis = 0;
    c.accelRamp = 0;
    c.totalProgress = -back;
    c.lap = 1;
    c.position = i + 1;
    c.finished = false;
    c.finishTime = null;
    c.nearestIdx = 0;
    c.lastIdx = 0;
    c.drifting = false;
    c.driftTime = 0;
    c.driftStage = 0;
    c.boostTime = 0;
    c.boostStage = 0;
    c.boosts = 0;
    c.driftYaw = 0;
    c.sparkAcc = 0;
    c.streakAcc = 0;
    c.dustAcc = 0;
    c.lastCollisionFx = -10;
    c.item = null;
    c.itemsUsed = 0;
    c.itemUseDelay = 0;
    c.itemHeldTime = 0;
    c.recoverT = 0;
    c.sailTime = 0;
    c.shieldTime = 0;
    c.shieldCharges = 0;
    c.shieldFlash = 0;
    c.slowTime = 0;
    c.spinTime = 0;
    if (c.sailMesh) {
      c.pitchGroup.remove(c.sailMesh);
      c.sailMesh = null;
    }
    if (c.shieldMesh) {
      c.pitchGroup.remove(c.shieldMesh);
      c.shieldMesh = null;
    }
  }
  for (const sh of sheaths) {
    sh.state = 'active';
    sh.timer = 0;
    sh.mesh.visible = true;
  }
  itemSystem.clear();
  hudSpin = null;
  raceTime = 0;
  finishedCount = 0;
  finalLapShown = false;
  finalLapBannerT = 0;
  lastItemDrawn = undefined;
  hideOverlay(finalLapBanner);
}

function startRace() {
  resetCarts();
  particles.clear();
  phase = 'countdown';
  countdownT = 3.0;
  goFlashT = 0;
  hideOverlay(titleEl);
  hideOverlay(resultEl);
  showOverlay(countdownEl);
  showOverlay(hud);
}

// ---------- 走行 ----------
function findNearest(cart) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < N; i++) {
    const dx = samples[i].x - cart.x;
    const dz = samples[i].z - cart.z;
    const d = dx * dx + dz * dz;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  cart.nearestIdx = best;
}

function updateProgress(cart) {
  let delta = cart.nearestIdx - cart.lastIdx;
  if (delta > N / 2) delta -= N;
  if (delta < -N / 2) delta += N;
  cart.totalProgress += delta * segLen;
  cart.lastIdx = cart.nearestIdx;
  cart.lap = Math.max(1, Math.min(LAPS, Math.floor(cart.totalProgress / length) + 1));
  if (!cart.finished && cart.totalProgress >= LAPS * length) {
    cart.finished = true;
    cart.finishTime = raceTime;
    emitConfetti(cart);
  }
}

function updatePlayer(dt) {
  const up = keys['KeyW'] || keys['ArrowUp'];
  const down = keys['KeyS'] || keys['ArrowDown'];
  const left = keys['KeyA'] || keys['ArrowLeft'];
  const right = keys['KeyD'] || keys['ArrowRight'];
  let steerInput = 0;
  if (left) steerInput += 1;
  if (right) steerInput -= 1;

  // 加速の立ち上がり (最初は弱く・徐々に強くなる)
  if (up) player.accelRamp = Math.min(1, player.accelRamp + dt / 1.1);
  else player.accelRamp = Math.max(0, player.accelRamp - dt / 0.35);

  // ドリフト: Shift を押したまま曲がると滑る (状態は physics.js の stepDrift で進める)
  const driftKey = keys['ShiftLeft'] || keys['ShiftRight'];
  const d = stepDrift(player, driftKey, steerInput, player.speed, player.finished, dt);
  player.drifting = d.drifting;
  player.driftTime = d.driftTime;
  player.driftStage = d.driftStage;
  player.boostTime = d.boostTime;
  player.boostStage = d.boostStage;
  player.boosts = d.boosts;

  // 加速中の残り時間
  const boosting = player.boostTime > 0;

  // 路面と坂
  const st = roadState(player, samples, tangents);

  // 最高速 (草では低く・下り坂では少し上がる・加速中は少し上乗せ・帆で上乗せ・遅くなると下がる)
  const sailing = player.sailTime > 0;
  const slowed = player.slowTime > 0;
  let maxSpeed = maxSpeedFor(st) + (boosting ? BOOST_TOP_SPEED : 0) + (sailing ? 12 : 0);
  if (slowed) maxSpeed *= 0.5;

  // 加速・ブレーキ・減速
  if (up) {
    player.speed += accelFor(player.accelRamp) * dt;
    if (boosting) player.speed += boostAccelFor(player.boostStage) * dt;
    if (sailing) player.speed += 8 * dt;
  } else if (down) {
    player.speed -= 34 * dt;
  } else {
    player.speed -= 4.5 * dt;
  }
  // 坂の影響 (上りは遅く・下りは速く)
  player.speed += slopeDelta(st.slope) * dt;
  // 路面の外では余計に遅くなる
  player.speed -= offRoadDrag(st) * dt;
  // ドリフト中は余計に減速 (滑る分)
  if (player.drifting) player.speed -= DRIFT_DRAG * dt;
  // S で後ろに下がる (ブレーキと後ろ)
  if (down && player.speed <= 0.4) {
    player.speed = Math.max(player.speed - 9 * dt, -6);
  }
  player.speed = Math.max(-6, Math.min(maxSpeed, player.speed));

  // 曲がる速さを速さに合わせて変える (速いほど緩く)
  // ドリフト中は曲がりやすい
  const steerRate = steerRateFor(player.speed) * (player.drifting ? DRIFT_STEER_MULT : 1);
  player.heading += steerInput * steerRate * dt * (player.speed < 0 ? -1 : 1);

  player.x += Math.sin(player.heading) * player.speed * dt;
  player.z += Math.cos(player.heading) * player.speed * dt;
  player.steerVis += (steerInput - player.steerVis) * (1 - Math.exp(-dt * 6));

  // ドリフト中は車体を曲がり方向に少し振り出す (見た目)
  const targetYaw = player.drifting ? steerInput * 0.55 : 0;
  player.driftYaw += (targetYaw - player.driftYaw) * (1 - Math.exp(-dt * 8));
}

function updateBot(cart, dt) {
  // ぶつかった直後は立て直す (抜きはせず・曲がりの内側をなぞる)
  if (cart.recoverT > 0) cart.recoverT = Math.max(0, cart.recoverT - dt);

  const decision = botDecision(cart, racers, samples, tangents, {
    skill: cart.spec.skill,
  });
  const steer = decision.steer;

  // 速さに合わせて曲がる (速いほど緩く)
  const speedRatio = Math.min(cart.speed / MAX_SPEED, 1);
  const skill = cart.spec.skill ?? 1;
  const steerRate = (2.4 + 0.8 * skill) * (1 - 0.5 * speedRatio);
  cart.heading += steer * steerRate * dt;

  // 路面と坂
  const st = roadState(cart, samples, tangents);
  cart.speed += slopeDelta(st.slope) * dt;
  cart.speed -= offRoadDrag(st) * dt;

  // 目標速さ: 抜き時は少し速く・立て直し時は少し遅く・前にカートがいて抜けない時は遅くする
  let ts = cart.spec.targetSpeed;
  if (decision.overtaking && !decision.blocked) ts += 3;
  if (decision.recovering) ts = Math.min(ts, 22);
  if (decision.blocked) ts = Math.min(ts, 16);
  if (cart.speed < ts) cart.speed += 10 * dt;
  else cart.speed -= 14 * dt;

  let maxSpeed = maxSpeedFor(st);
  if (cart.sailTime > 0) maxSpeed += 12;
  if (cart.slowTime > 0) maxSpeed *= 0.5;
  cart.speed = Math.max(0, Math.min(maxSpeed, cart.speed));

  cart.x += Math.sin(cart.heading) * cart.speed * dt;
  cart.z += Math.cos(cart.heading) * cart.speed * dt;
  cart.steerVis += (steer - cart.steerVis) * (1 - Math.exp(-dt * 5));
}

// カート同士の柔らかい衝突: 押し合う・速さを少し落とす・ボットは立て直す
function resolveCollisions() {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minDist = 2.3;
      if (dist > 0.001 && dist < minDist) {
        const overlap = minDist - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * overlap * 0.5;
        a.z -= nz * overlap * 0.5;
        b.x += nx * overlap * 0.5;
        b.z += nz * overlap * 0.5;
        a.speed *= 0.98;
        b.speed *= 0.98;
        if (!a.isPlayer) a.recoverT = 0.6;
        if (!b.isPlayer) b.recoverT = 0.6;
        emitCollisionParticles(a, b);
      }
    }
  }
}

// ボットは道具を場面に合わせて使う (後ろに置く物は追われている時・前へ投げる物は前にカートがいる時)
function updateBotItem(cart, dt) {
  if (!cart.item) return;
  cart.itemHeldTime = (cart.itemHeldTime ?? 0) + dt;
  cart.itemUseDelay -= dt;
  if (cart.itemUseDelay <= 0 && shouldUseItem(cart, racers)) {
    useItem(cart);
    return;
  }
  // 長く持っても使わなかったら使う (フォールバック)
  if (cart.itemHeldTime > 15) useItem(cart);
}

function updateCartMesh(cart, dt) {
  cart.y = heightAt(cart.x, cart.z) + 0.05;
  cart.group.position.set(cart.x, cart.y, cart.z);
  cart.group.rotation.y = cart.heading;
  // 道の起伏に沿って傾く (上り下りと横の傾き)
  const tilt = tiltFor(cart);
  cart.pitchGroup.rotation.x = tilt.pitch;
  cart.pitchGroup.rotation.z = tilt.roll;
  cart.pitchGroup.rotation.y = cart.driftYaw ?? 0;
  cart.body.rotation.z = -cart.steerVis * (cart.drifting ? 0.5 : 0.35);
  cart.rider.rotation.z = -cart.steerVis * (cart.drifting ? 0.62 : 0.45);
  // 乗り手は曲がる方向を向き・ハンドルは切る
  cart.headGroup.rotation.y = cart.steerVis * 0.35;
  cart.steeringWheel.rotation.z = cart.steerVis * 1.2;
  for (const w of cart.wheelMeshes) {
    w.rotation.x += (cart.speed * dt) / 0.42;
  }
  for (const yaw of cart.frontYawGroups) {
    yaw.rotation.y = cart.steerVis * 0.4;
  }
}

// ドリフトの火花と加速の筋を発射する (プレイヤーだけ)
function emitDriftSparks(dt) {
  if (player.drifting) {
    player.sparkAcc += dt * 110;
    const color = STAGE_COLORS[player.driftStage] ?? STAGE_COLORS[1];
    const fx = Math.sin(player.heading);
    const fz = Math.cos(player.heading);
    const rx = Math.cos(player.heading);
    const rz = -Math.sin(player.heading);
    while (player.sparkAcc >= 1) {
      player.sparkAcc -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      const wx = player.x - fx * 0.82 + rx * side * 0.92;
      const wz = player.z - fz * 0.82 + rz * side * 0.92;
      const back = 4 + Math.random() * 5;
      particles.emit({
        kind: 'spark',
        x: wx, y: player.y + 0.35, z: wz,
        vx: -fx * back + rx * side * (1 + Math.random() * 2.5) + (Math.random() - 0.5) * 2,
        vy: 1.2 + Math.random() * 2.2,
        vz: -fz * back + rz * side * (1 + Math.random() * 2.5) + (Math.random() - 0.5) * 2,
        color,
        life: 0.28 + Math.random() * 0.3,
        size: 0.5,
      });
    }
  }
  if (player.boostTime > 0) {
    player.streakAcc += dt * 90;
    const fx = Math.sin(player.heading);
    const fz = Math.cos(player.heading);
    const rx = Math.cos(player.heading);
    const rz = -Math.sin(player.heading);
    while (player.streakAcc >= 1) {
      player.streakAcc -= 1;
      const off = (Math.random() - 0.5) * 1.4;
      const wx = player.x - fx * 1.6 + rx * off;
      const wz = player.z - fz * 1.6 + rz * off;
      const back = 12 + Math.random() * 6;
      particles.emit({
        kind: 'streak',
        x: wx, y: player.y + 0.5 + Math.random() * 0.6, z: wz,
        vx: -fx * back, vy: 0.5 + Math.random(), vz: -fz * back,
        color: 0xfff3c8,
        life: 0.25 + Math.random() * 0.2,
        size: 0.45,
      });
    }
  }
}

// 車輪の土ぼこり (道の外・速い時)。プレイヤーはしっかり・ボットは控えめに。
function emitWheelDust(cart, dt, isPlayer) {
  if (cart.speed < 3) return; // 止まっている時は土ぼこりを出さない
  const st = roadState(cart, samples, tangents);
  const offRoad = !st.onRoad;
  const fast = cart.speed > 30;
  if (!offRoad && !fast) return;
  const rate = isPlayer ? (offRoad ? 46 : 14) : (offRoad ? 10 : 0);
  cart.dustAcc = (cart.dustAcc ?? 0) + dt * rate;
  const fx = Math.sin(cart.heading);
  const fz = Math.cos(cart.heading);
  const rx = Math.cos(cart.heading);
  const rz = -Math.sin(cart.heading);
  while (cart.dustAcc >= 1) {
    cart.dustAcc -= 1;
    const side = Math.random() < 0.5 ? -1 : 1;
    const wx = cart.x - fx * 0.8 + rx * side * 0.92;
    const wz = cart.z - fz * 0.8 + rz * side * 0.92;
    const col = offRoad ? 0xa9c184 : 0xc9b18a; // 草の上は緑がかった・道の上は土色
    particles.emit({
      kind: 'dust',
      x: wx, y: cart.y + 0.25, z: wz,
      vx: -fx * 2 + rx * side * (1 + Math.random() * 2) + (Math.random() - 0.5) * 1.5,
      vy: 0.8 + Math.random() * 1.2,
      vz: -fz * 2 + rz * side * (1 + Math.random() * 2) + (Math.random() - 0.5) * 1.5,
      color: col,
      life: 0.7 + Math.random() * 0.45,
      size: 0.5 + Math.random() * 0.3,
    });
  }
}

// ぶつかった時の粒 (クールダウン付きで 1 回にまとめる)
function emitCollisionParticles(a, b) {
  const now = gameTime;
  if ((a.lastCollisionFx ?? -10) + 0.35 > now && (b.lastCollisionFx ?? -10) + 0.35 > now) return;
  const mx = (a.x + b.x) / 2;
  const mz = (a.z + b.z) / 2;
  const my = Math.max(a.y, b.y) + 0.8;
  for (let k = 0; k < 12; k++) {
    const ang = Math.random() * Math.PI * 2;
    const sp = 2.5 + Math.random() * 4;
    particles.emit({
      kind: 'collision',
      x: mx, y: my, z: mz,
      vx: Math.cos(ang) * sp,
      vy: 1.5 + Math.random() * 2.5,
      vz: Math.sin(ang) * sp,
      color: Math.random() < 0.5 ? 0xf5f0e0 : 0xcfc8b8,
      life: 0.35 + Math.random() * 0.3,
      size: 0.35 + Math.random() * 0.3,
    });
  }
  a.lastCollisionFx = now;
  b.lastCollisionFx = now;
}

// ゴールの紙吹雪 (ゴールしたカートの周りに 1 回まとめて)
const CONFETTI_COLORS = [0x3e7cb1, 0xc94f4f, 0xe0b23e, 0x5b9a4e, 0xcfc8b8, 0xf5f0e0];
function emitConfetti(cart) {
  for (let k = 0; k < 70; k++) {
    const ang = Math.random() * Math.PI * 2;
    const sp = 2 + Math.random() * 6;
    particles.emit({
      kind: 'confetti',
      x: cart.x + (Math.random() - 0.5) * 1.5,
      y: cart.y + 1.5 + Math.random() * 2.5,
      z: cart.z + (Math.random() - 0.5) * 1.5,
      vx: Math.cos(ang) * sp,
      vy: 3.5 + Math.random() * 4.5,
      vz: Math.sin(ang) * sp,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      life: 1.6 + Math.random() * 0.9,
      size: 0.3 + Math.random() * 0.25,
    });
  }
}

// ---------- カメラ ----------
const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();
const _forward = new THREE.Vector3();

function updateCamera(dt) {
  _forward.set(Math.sin(player.heading), 0, Math.cos(player.heading));
  _desired.set(player.x, player.y, player.z).addScaledVector(_forward, -10).add(new THREE.Vector3(0, 6, 0));
  camera.position.lerp(_desired, 1 - Math.exp(-dt * 3.5));
  _look.set(player.x, player.y, player.z).addScaledVector(_forward, 8).add(new THREE.Vector3(0, 1.5, 0));
  camera.lookAt(_look);
}

function updateTitleCamera(dt) {
  titleAngle += dt * 0.1;
  camera.position.set(
    center.x + Math.sin(titleAngle) * 250,
    85,
    center.z + Math.cos(titleAngle) * 250
  );
  camera.lookAt(center.x, 0, center.z);
}

// ---------- HUD ----------
function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function drawMinimap() {
  const w = 150;
  const h = 150;
  mm.clearRect(0, 0, w, h);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of samples) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const scale = Math.min((w - 16) / (maxX - minX), (h - 16) / (maxZ - minZ));
  const ox = (w - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = (h - (maxZ - minZ) * scale) / 2 - minZ * scale;
  mm.strokeStyle = '#cfc8b8';
  mm.lineWidth = 3;
  mm.beginPath();
  for (let i = 0; i < N; i++) {
    const x = samples[i].x * scale + ox;
    const y = samples[i].z * scale + oy;
    if (i === 0) mm.moveTo(x, y);
    else mm.lineTo(x, y);
  }
  mm.closePath();
  mm.stroke();
  // スタート/ゴールの印 (道の始点に白い短い線)
  const sx = samples[0].x * scale + ox;
  const sy = samples[0].z * scale + oy;
  const st = tangents[0];
  const ang = Math.atan2(st.z * scale, st.x * scale);
  mm.save();
  mm.translate(sx, sy);
  mm.rotate(ang);
  mm.fillStyle = '#f5f0e0';
  mm.fillRect(-1.5, -7, 3, 14);
  mm.restore();
  for (const c of racers) {
    const x = c.x * scale + ox;
    const y = c.z * scale + oy;
    mm.fillStyle = '#' + c.spec.color.toString(16).padStart(6, '0');
    mm.beginPath();
    mm.arc(x, y, c.isPlayer ? 5 : 3.5, 0, 7);
    mm.fill();
    if (c.isPlayer) {
      mm.strokeStyle = '#ffffff';
      mm.lineWidth = 1.5;
      mm.stroke();
    }
  }
}

function updateHUD(dt) {
  const finalLap = isFinalLap(player.lap, LAPS);
  hudLap.textContent = `周 ${player.lap}/${LAPS}`;
  hudLap.classList.toggle('final', finalLap);
  hudPosition.innerHTML = `<span class="pos-num">${Math.round(player.position)}</span><span class="pos-suffix">位</span>`;
  hudTime.textContent = formatTime(raceTime);
  const kmh = Math.round(Math.max(0, player.speed) * 3.6);
  hudSpeed.textContent = `${kmh} km/h`;
  speedFill.style.width = `${speedFraction(kmh) * 100}%`;
  // 最後の周の知らせ (最初に届いた時だけ・2.6 秒見せる)
  if (finalLap && !finalLapShown && phase === 'race') {
    finalLapShown = true;
    finalLapBannerT = 2.6;
    finalLapBanner.classList.remove('hidden');
    // アニメーションをやり直す
    finalLapBanner.style.animation = 'none';
    void finalLapBanner.offsetWidth;
    finalLapBanner.style.animation = '';
  }
  if (finalLapBannerT > 0) {
    finalLapBannerT -= dt;
    if (finalLapBannerT <= 0) hideOverlay(finalLapBanner);
  }
  // 道具: 拾った時は HUD の枠で回って決まる・持っていれば絵と名前を出す
  if (hudSpin && player.item !== hudSpin.final) hudSpin = null; // 使ったら回しは終わる
  if (hudSpin) {
    hudSpin.t += dt;
    const idx = Math.floor(hudSpin.t / 0.12) % ITEMS.length;
    const name = ITEMS[idx].name;
    hudItem.textContent = name;
    hudItem.classList.add('spinning');
    itemFrame.classList.add('spinning');
    drawItemIcon(hudItemIcon, name);
    if (hudSpin.t >= hudSpin.duration) {
      hudItem.textContent = hudSpin.final;
      hudItem.classList.remove('spinning');
      itemFrame.classList.remove('spinning');
      drawItemIcon(hudItemIcon, hudSpin.final);
      lastItemDrawn = hudSpin.final;
      hudSpin = null;
    }
  } else {
    const name = player.item ?? null;
    hudItem.textContent = name ?? '—';
    hudItem.classList.remove('spinning');
    itemFrame.classList.remove('spinning');
    if (name !== lastItemDrawn) {
      drawItemIcon(hudItemIcon, name);
      lastItemDrawn = name;
    }
  }
  drawMinimap();
}

function showResult() {
  hideOverlay(finalLapBanner);
  finalLapBannerT = 0;
  const sorted = [...racers].sort((a, b) => a.position - b.position);
  resultList.innerHTML = sorted
    .map(
      (c, i) =>
        `<li><span class="pos">${i + 1}</span><span class="name">${c.spec.name}</span><span class="time">${
          c.finishTime != null ? formatTime(c.finishTime) : '—'
        }</span></li>`
    )
    .join('');
  showOverlay(resultEl);
}

// ---------- メインループ ----------
const clock = new THREE.Clock();

let gameTime = 0;

function update(dt) {
  gameTime += dt;
  // 風車の羽根と雲は常に回る
  for (const blade of env.blades) blade.rotation.z += dt * 0.6;
  emitDriftSparks(dt);
  particles.update(dt);
  for (const cl of env.clouds) {
    cl.position.x += dt * 2;
    if (cl.position.x > 750) cl.position.x = -750;
  }
  updateSheaths(dt, gameTime, phase === 'race');
  itemSystem.update(dt, racers, gameTime);

  if (phase === 'title') {
    updateTitleCamera(dt);
    for (const c of racers) updateCartMesh(c, dt);
    return;
  }

  if (phase === 'countdown') {
    countdownT -= dt;
    const n = Math.ceil(countdownT);
    if (n >= 1) {
      countdownNum.textContent = String(n);
    } else {
      phase = 'race';
      goFlashT = 0.7;
      countdownNum.textContent = 'GO!';
    }
    for (const c of racers) updateCartMesh(c, dt);
    updateCamera(dt);
    return;
  }

  if (phase === 'race') {
    raceTime += dt;
    if (goFlashT > 0) {
      goFlashT -= dt;
      if (goFlashT <= 0) hideOverlay(countdownEl);
    }
    for (const c of racers) findNearest(c);
    updatePlayer(dt);
    for (const c of racers) {
      if (!c.isPlayer) {
        updateBot(c, dt);
        // ボットは道具を場面に合わせて使う (上手さはボットごとに違う)
        updateBotItem(c, dt);
      }
    }
    resolveCollisions();
    for (const c of racers) updateProgress(c);
    const sorted = [...racers].sort((a, b) => b.totalProgress - a.totalProgress);
    sorted.forEach((c, i) => {
      c.position = i + 1;
    });
    finishedCount = racers.filter((c) => c.finished).length;
    for (const c of racers) updateCartMesh(c, dt);
    emitWheelDust(player, dt, true);
    for (const c of racers) {
      if (!c.isPlayer) emitWheelDust(c, dt, false);
    }
    updateCamera(dt);
    updateHUD(dt);
    if (player.finished) {
      // ゴールしたらドリフトと加速は終わる
      player.drifting = false;
      player.driftTime = 0;
      player.driftStage = 0;
      player.boostTime = 0;
      phase = 'result';
      showResult();
    }
    return;
  }

  if (phase === 'result') {
    for (const c of racers) findNearest(c);
    for (const c of racers) {
      if (!c.isPlayer) {
        updateBot(c, dt);
        updateBotItem(c, dt);
      }
    }
    resolveCollisions();
    for (const c of racers) updateProgress(c);
    const sorted = [...racers].sort((a, b) => b.totalProgress - a.totalProgress);
    sorted.forEach((c, i) => {
      c.position = i + 1;
    });
    finishedCount = racers.filter((c) => c.finished).length;
    for (const c of racers) updateCartMesh(c, dt);
    for (const c of racers) {
      if (!c.isPlayer) emitWheelDust(c, dt, false);
    }
    updateCamera(dt);
    updateHUD(dt);
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  update(dt);
  // 太陽はプレイヤーの近くに追う
  sun.position.set(player.x + 60, 100, player.z + 40);
  sun.target.position.set(player.x, 0, player.z);
  sun.target.updateMatrixWorld();
  // 太陽の光輪も同じ方向に追う
  sunGlow.position.set(player.x + 360, 600, player.z + 240);
  composer.render();
}

// ---------- 初期配置 ----------
resetCarts();
for (const c of racers) updateCartMesh(c, 0);
updateTitleCamera(0);
showOverlay(titleEl);
hideOverlay(hud);

function updateParticleViewport() {
  particles.setViewport(window.innerHeight, renderer.getPixelRatio());
}
updateParticleViewport();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  updateParticleViewport();
});

// ---------- 点検用の口 ----------
window.__game = {
  renderer,
  scene,
  camera,
  getState: () =>
    buildState({
      phase,
      course: 1,
      lap: player.lap,
      laps: LAPS,
      position: player.position,
      racers: racers.length,
      finished: finishedCount,
      timeMs: raceTime * 1000,
      speed: player.speed,
      item: player.item ?? null,
      itemsUsed: player.itemsUsed ?? 0,
      drifting: player.drifting ?? false,
      boosts: player.boosts ?? 0,
      falls: player.falls ?? 0,
      playerPos: { x: player.x, y: player.y, z: player.z },
    }),
};

animate();
