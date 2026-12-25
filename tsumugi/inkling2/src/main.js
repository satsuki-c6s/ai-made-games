// 糸車峠のツムギ — main entry
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BLOOM_LAYER } from './bloom.js';

import { buildWorld, PLATFORMS } from './world.js';
import { Player } from './player.js';
import { FuzzBall } from './enemy.js';
import { Shuttle } from './shuttle.js';
import { Spider } from './spider.js';
import { Crow } from './crow.js';
import { Checkpoint, Goal, Spool } from './stage.js';
import { Effects } from './effects.js';
import { Audio } from './audio.js';
import { Hud } from './hud.js';

// ---------- renderer / scene / camera ----------
const container = document.getElementById('game-container');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.42;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 220);
camera.position.set(2, 4.5, 13);

// ---------- composer ----------
// Selective bloom: the bloom pass renders only the bloom layer (糸巻き・
// 灯りの糸車・鞭の光), then the result is composited over the base render.
const bloomComposer = new EffectComposer(renderer);
bloomComposer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.55, 0.4, 0.45
);
bloomComposer.addPass(bloomPass);
bloomComposer.renderToScreen = false;

const finalComposer = new EffectComposer(renderer);
finalComposer.addPass(new RenderPass(scene, camera));
const compositeShader = {
  uniforms: {
    baseTexture: { value: null },
    bloomTexture: { value: null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D baseTexture;
    uniform sampler2D bloomTexture;
    varying vec2 vUv;
    void main() {
      vec4 base = texture2D(baseTexture, vUv);
      vec4 bloom = texture2D(bloomTexture, vUv);
      gl_FragColor = vec4(base.rgb + bloom.rgb, 1.0);
    }`,
};
const compositePass = new ShaderPass(compositeShader, 'baseTexture');
// sample just the blurred halo (not the glow objects) to avoid doubling
compositePass.uniforms['bloomTexture'].value = bloomPass.renderTargetsHorizontal[0].texture;
finalComposer.addPass(compositePass);
finalComposer.addPass(new OutputPass());
finalComposer.addPass(new FXAAPass());

function render() {
  camera.layers.set(BLOOM_LAYER);
  bloomComposer.render();
  camera.layers.set(0);
  finalComposer.render();
}

// ---------- world / player / enemy / fx ----------
const world = buildWorld(scene);
const player = new Player(scene);
const effects = new Effects(scene, renderer, camera);
const audio = new Audio();
const hud = new Hud();

let enemies = [];
let bullets = [];
let slideDustTimer = 0;
function spawnEnemies() {
  for (const e of enemies) e.destroy();
  enemies = [];
  const A = PLATFORMS[0];   // -6..12
  const B1 = PLATFORMS[1];  // 17..25
  const B2 = PLATFORMS[2];  // 28..32
  const C1 = PLATFORMS[3];  // 36..47
  const C2 = PLATFORMS[4];  // 50..58
  const D1 = PLATFORMS[5];  // 62..71
  enemies.push(new FuzzBall(scene, 6, A));
  enemies.push(new Shuttle(scene, 10.5, A));
  enemies.push(new Spider(scene, 21, B1));
  enemies.push(new Crow(scene, 30, B2));
  enemies.push(new FuzzBall(scene, 40, C1));
  enemies.push(new Shuttle(scene, 54, C2));
  enemies.push(new Crow(scene, 66, D1));
}
spawnEnemies();

// --- stage 1: checkpoints, goal, spools ---
const checkpoints = [
  new Checkpoint(scene, 38),  // start of C1 (36..47)
  new Checkpoint(scene, 63),  // start of D1 (62..71)
];
const goal = new Goal(scene, 78);  // end of D2 (74..80)

let spools = [];
let spoolsCollected = 0;
function spawnSpools() {
  for (const s of spools) s.destroy();
  spools = [];
  spoolsCollected = 0;
  const positions = [2, 13.5, 23, 33, 42, 52, 64, 74];
  for (const x of positions) {
    spools.push(new Spool(scene, x));
  }
}
spawnSpools();

let checkpointX = 0;  // last activated checkpoint (respawn point)

// ---------- state ----------
let phase = 'title';
let defeated = 0;
let shake = 0;
const clock = new THREE.Clock();

const input = { left: false, right: false, jump: false, jumpReleased: false, whip: false, slide: false };

// ---------- DOM ----------
const titleEl = document.getElementById('title');
const gameOverEl = document.getElementById('gameover');
const stageClearEl = document.getElementById('stageclear');
const hudEl = document.getElementById('hud');

function showTitle() {
  phase = 'title';
  titleEl.classList.remove('hidden');
  gameOverEl.classList.add('hidden');
  if (stageClearEl) stageClearEl.classList.add('hidden');
  hudEl.classList.add('hidden');
}
function showStageBanner() {
  const el = document.getElementById('stage-banner');
  if (!el) return;
  el.classList.remove('show');
  void el.offsetWidth;  // reflow so the animation restarts
  el.classList.add('show');
}
function startGame() {
  if (phase === 'play') return;
  audio.ensure();
  audio.start();
  phase = 'play';
  titleEl.classList.add('hidden');
  gameOverEl.classList.add('hidden');
  if (stageClearEl) stageClearEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  showStageBanner();
}
function resetStage() {
  player.reset();
  for (const b of bullets) b.destroy();
  bullets = [];
  spawnEnemies();
  spawnSpools();
  for (const c of checkpoints) c.reset();
  goal.reset();
  checkpointX = 0;
  defeated = 0;
  shake = 0;
}
function restartGame() {
  audio.ensure();
  resetStage();
  startGame();
}
function gameOver() {
  phase = 'gameOver';
  gameOverEl.classList.remove('hidden');
  hudEl.classList.add('hidden');
  audio.gameOver();
}
function stageClear() {
  phase = 'stageClear';
  if (stageClearEl) stageClearEl.classList.remove('hidden');
  const stats = document.getElementById('stageclear-stats');
  if (stats) {
    stats.innerHTML = `金の糸巻き <b>${spoolsCollected}</b> 個 ・ 倒した数 <b>${defeated}</b> 体 ・ 糸玉 <b>${player.hp}</b>`;
  }
  hudEl.classList.add('hidden');
  audio.stageClear();
}

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const code = e.code;
  if (code === 'ArrowLeft' || code === 'KeyA') input.left = true;
  if (code === 'ArrowRight' || code === 'KeyD') input.right = true;
  if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
    input.jump = true;
    e.preventDefault();
  }
  if (code === 'KeyJ') input.whip = true;
  if (code === 'KeyK') input.slide = true;
  if (code === 'Enter') {
    if (phase === 'title') startGame();
    else if (phase === 'gameOver' || phase === 'stageClear') restartGame();
  }
});
window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'ArrowLeft' || code === 'KeyA') input.left = false;
  if (code === 'ArrowRight' || code === 'KeyD') input.right = false;
  if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') input.jumpReleased = true;
});
const restartBtn = document.getElementById('restart-btn');
if (restartBtn) {
  restartBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (phase === 'gameOver' || phase === 'stageClear') restartGame();
  });
}

const startBtn = document.getElementById('start-btn');
if (startBtn) {
  startBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (phase === 'title') startGame();
  });
}

window.addEventListener('mousedown', () => {
  if (phase === 'title') startGame();
  else if (phase === 'gameOver' || phase === 'stageClear') restartGame();
});
window.addEventListener('touchstart', () => {
  if (phase === 'title') startGame();
  else if (phase === 'gameOver' || phase === 'stageClear') restartGame();
}, { passive: true });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  bloomComposer.setSize(window.innerWidth, window.innerHeight);
  finalComposer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- loop ----------
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (phase === 'title') {
    // idle scene: slow camera drift, player idle
    player.update(dt, { left: false, right: false, jump: false, whip: false }, PLATFORMS);
    const drift = Math.sin(t * 0.25) * 2.5;
    camera.position.x += ((player.pos.x + 2 + drift) - camera.position.x) * Math.min(1, dt * 2);
    camera.position.y += (4.5 - camera.position.y) * Math.min(1, dt * 2);
    camera.lookAt(camera.position.x, 1.8, 0);
    world.update(dt, camera.position.x);
    effects.update(dt);
    render();
    input.jump = false;
    input.jumpReleased = false;
    input.whip = false;
    input.slide = false;
    return;
  }

  if (phase === 'play') {
    const events = player.update(dt, input, PLATFORMS);

    // sounds / effects from events
    if (events.jumped) { audio.jump(); effects.dust(player.pos.x, player.pos.y + 0.05, 4); }
    if (events.doubleJumped) { audio.doubleJump(); effects.dust(player.pos.x, player.pos.y + 0.05, 5); }
    if (events.landed) effects.dust(player.pos.x, player.pos.y + 0.05, 6);
    if (events.slid) { audio.slide(); effects.dust(player.pos.x, player.pos.y + 0.05, 6); }
    if (events.whipped) {
      audio.whip(player.whipStrong);
      effects.whipTrail(player.pos.x + player.facing * 0.4, player.pos.y + 1.15, player.facing, player.whipStrong);
    }

    // checkpoints (activate on touch → respawn point)
    for (const c of checkpoints) {
      if (c.update(dt, player.pos)) {
        checkpointX = c.pos.x;
        audio.checkpoint();
        effects.checkpointFlash(c.pos.x, 1.95);
        shake = Math.max(shake, 0.15);
      }
    }

    // spools (collect on touch)
    for (const s of spools) {
      if (s.update(dt, player.pos)) {
        spoolsCollected++;
        audio.spool();
        effects.spoolPickup(s.pos.x, s.pos.y);
      }
    }

    // goal (reach → stage clear)
    if (goal.update(dt, player.pos)) {
      stageClear();
      // still render this frame
      camera.position.x += ((player.pos.x + 2) - camera.position.x) * Math.min(1, dt * 4);
      camera.position.y += ((player.pos.y + 4.4) - camera.position.y) * Math.min(1, dt * 4);
      camera.lookAt(player.pos.x + 1.5, player.pos.y + 1.7, 0);
      world.update(dt, camera.position.x);
      effects.update(dt);
      render();
      input.jump = false;
      input.jumpReleased = false;
      input.whip = false;
      input.slide = false;
      return;
    }

    // slide dust trail
    if (player.sliding) {
      slideDustTimer -= dt;
      if (slideDustTimer <= 0) {
        effects.dust(player.pos.x - player.facing * 0.4, player.pos.y + 0.05, 2);
        slideDustTimer = 0.07;
      }
    }

    // whip hits (enemies + bullets)
    const box = player.whipHitbox();
    if (box) {
      for (const e of enemies) {
        if (e.alive && e.hitByWhip(box)) {
          defeated++;
          audio.defeat();
          effects.hitFlash(e.pos.x, e.pos.y, player.whipStrong);
          effects.unspool(e.pos.x, e.pos.y, player.whipStrong ? 6 : 4);
          if (player.whipStrong) shake = Math.max(shake, 0.3);
        }
      }
      for (const b of bullets) {
        if (b.alive && b.pos.x + b.radius > box.x0 && b.pos.x - b.radius < box.x1 && b.pos.y + b.radius > box.y0 && b.pos.y - b.radius < box.y1) {
          b.alive = false;
          effects.hitFlash(b.pos.x, b.pos.y, false);
        }
      }
    }

    // enemy updates + touch damage
    for (const e of enemies) {
      const bullet = e.update(dt, player.pos);
      if (bullet) {
        bullets.push(bullet);
        audio.shoot();
      }
      if (e.alive && e.touchesPlayer(player.pos, 0.45)) {
        if (player.takeDamage()) {
          audio.hurt();
          shake = 0.4;
          effects.hurtFlash(player.pos.x, player.pos.y + 1.0);
        }
      }
    }

    // bullets: move, dodge while sliding, damage on hit
    for (const b of bullets) {
      b.update(dt);
      if (b.alive && !player.sliding && b.hitsPlayer(player.pos)) {
        b.alive = false;
        if (player.takeDamage()) {
          audio.hurt();
          shake = 0.4;
          effects.hurtFlash(player.pos.x, player.pos.y + 1.0);
        }
      }
    }
    for (let i = bullets.length - 1; i >= 0; i--) {
      if (!bullets[i].alive) {
        bullets[i].destroy();
        bullets.splice(i, 1);
      }
    }

    // fall check (respawn at last checkpoint)
    if (player.pos.y < -9) {
      player.fall(checkpointX);
      audio.hurt();
      shake = 0.5;
    }

    // game over
    if (player.hp <= 0) {
      gameOver();
    }

    // camera
    const targetX = player.pos.x + 2;
    const targetY = player.pos.y + 4.4;
    camera.position.x += (targetX - camera.position.x) * Math.min(1, dt * 4);
    camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 4);
    camera.position.z = 13;
    shake = Math.max(0, shake - dt * 1.6);
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;
    camera.position.x += sx;
    camera.position.y += sy;
    camera.lookAt(player.pos.x + 1.5, player.pos.y + 1.7, 0);

    world.update(dt, camera.position.x);
    effects.update(dt);
    hud.update({
      phase, stage: 1, hp: player.hp, maxHp: 5, spools: spoolsCollected,
      defeated, enemiesAlive: enemies.filter(e => e.alive).length,
      bossHp: 0, playerPos: player.pos, falls: player.falls,
      whipChain: player.whipChain % 3,
      slideReady: player.slideCooldown <= 0 && !player.sliding,
      slideCooldown: player.slideCooldown,
    });

    render();
    input.jump = false;
    input.jumpReleased = false;
    input.whip = false;
    input.slide = false;
    return;
  }

  if (phase === 'gameOver' || phase === 'stageClear') {
    // keep rendering behind overlay
    world.update(dt, camera.position.x);
    effects.update(dt);
    render();
    input.jump = false;
    input.jumpReleased = false;
    input.whip = false;
    input.slide = false;
    return;
  }
}

// ---------- __game hook ----------
window.__game = {
  renderer,
  scene,
  camera,
  getState: () => ({
    phase,
    stage: 1,
    hp: player.hp,
    maxHp: 5,
    spools: spoolsCollected,
    defeated,
    enemiesAlive: enemies.filter(e => e.alive).length,
    bossHp: 0,
    playerPos: { x: player.pos.x, y: player.pos.y, z: player.pos.z },
    falls: player.falls,
  }),
};

showTitle();
tick();
