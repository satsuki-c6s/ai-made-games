// 遊びの画面と操作 (RULES 2・7・9・10)。始めの画面・遊ぶ画面・勝ち負け・止め続ける。
// 計算は sim.js の createSim の S を、経った時間の分だけ刻みで進めて描くだけ。
import * as THREE from 'three';
import { createSim } from './sim.js';
import { createEnv } from './env.js';
import { overlapsOnScreen, ghostStep } from './occlusion.js';
import { cameraPose, followCamX } from './cam.js';
import { tireVisibility, tireScreenPos, meBlocked, blockHyst } from './arrow.js';
import { updateMarkers } from './markers.js';
import { RING_Y, ringTilt, ringLift, ringPulse } from './ring.js';
import { setPersonGhost } from './person.js';
import {
  bellSound, sheepSound, cowSound, awwSound, setMuted, isMuted,
  stepSound, bounceSound, landSound, cheerSound, fallThud, setRoll, setCling, setCrowdSteps, startDrums, stopDrums, setDrumUrgent,
} from './sound.js';
import { createClingRing } from './clingring.js';
import { animalBells } from './animalbells.js';
import { createTitleDemo, fillEnd } from './screens.js';
import { crowdSurge } from './gamemotion.js';

const DT = 1 / 60;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const $ = (id) => document.getElementById(id);

export function createGame(seed) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  $('stage').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd3f2);
  scene.fog = new THREE.Fog(0x9fd3f2, 55, 200);
  // 縦の画角 50 度: RULES 1 のカメラの場所 (7.5 後ろ・6 上・9 先) のまま、
  // 自分の頭から足までと 15 以内のタイヤが画面に入る広さ (30 度だと足が画面外)
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 400);

  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6da33f, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4dc, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -16; sc.right = 16; sc.top = 14; sc.bottom = -10; sc.near = 1; sc.far = 120;
  scene.add(sun, sun.target);

  let S = null;          // 今の S (始まる前は null)
  let env = null;        // 景色 (種は同じなので 1 回だけ作る)
  let demo = null;       // 始めの画面の後ろの群れ (screens.js。一度だけ作る)
  let newBest = false;   // 終わりの画面の「新記録」札
  let screen = 'title';  // 'title' | 'play' | 'win' | 'lose' | 'paused'
  let camX = 0, visSt = { b: false, bT: 0 }, selfSt = { b: false, bT: 0 }; // 隠れ目印の記憶 (八周目・十周目)
  const marks = { arrow: $('arrow'), edge: $('arrow-edge'), peek: $('peek'), me: $('meself') };
  const selfMark = { show: false, x: 0, y: 0 }; // 自分の目印の置き場 (毎コマ object を作らない)
  let acc = 0;
  let last = performance.now();
  const keys = {};
  const edge = { jump: false, dive: false, push: false };
  const bellPlayed = new Set(); // 鳴らした鈴 (kind+at)。1 回の鈴は 1 回だけ
  let bellKey = ''; // 鈴の絵の表示 (変わったらだけ DOM を作る)
  let footT = 0;   // 足音の刻み
  let prevHop = 0; // 跳ね返りの検出用 (前のコマの tire.hop)
  let canvasOff = { x: 0, y: 0 }; // canvas の画面の中での左上 (矢印の置き場に使う)
  const clingRing = createClingRing(scene); // しがみつきの輪 (RULES 9)

  function ensureEnv() {
    if (env) return;
    const probe = createSim(seed);
    env = createEnv(scene, probe.slopeAt);
  }

  function start() {
    ensureEnv();
    S = createSim(seed);
    camX = 0;
    acc = 0;
    if (env) env.tireFx.reset(); // 粒子と tire の回り (また見始める)
    if (env) env.crowdFx.reset(); // 土ぼこり・草の舞い (また見始める)
    if (demo) demo.hide(); // 祭り門は始めの画面だけ (遊びの絵を変えない)
    bellPlayed.clear();
    bellKey = '';
    footT = 0;
    prevHop = 0;
    if (!isMuted()) startDrums();
    setDrumUrgent(false); // 最後の形の太鼓はまた通常から (五周目)
    // うすく描いた人は元に戻す (RULES 1)
    if (env) { visSt.b = false; visSt.bT = 0; selfSt.b = false; selfSt.bT = 0; for (const c of env.crowd) { if (c.ghost) { c.ghost = false; c.ghT = 0; setPersonGhost(c.meshes, false); } } }
    screen = 'play';
    showScreen();
  }

  // 続けて勝った数と一番早い勝ちの秒は、画面を閉じても残す (RULES 7)
  function rememberResult() {
    newBest = false;
    try {
      localStorage.setItem('tireFest.streak', String(S.streak));
      if (screen === 'win') {
        const best = bestSec();
        if (!best || S.time < best) { localStorage.setItem('tireFest.best', String(S.time)); newBest = true; }
      }
    } catch (e) { /* 保存できない環境では諦める */ }
  }

  function showScreen() {
    $('title').style.display = screen === 'title' ? 'flex' : 'none';
    $('end').style.display = (screen === 'win' || screen === 'lose') ? 'flex' : 'none';
    $('paused').style.display = screen === 'paused' ? 'flex' : 'none';
    $('hud').style.display = screen === 'play' ? 'flex' : 'none';
    $('hud-animals').style.display = screen === 'play' ? 'flex' : 'none';
    // 秒・順位・記録と札の埋め (RULES 7) は screens.js (game.js は 400 目のため)
    if (screen === 'win' || screen === 'lose') fillEnd(S, screen, newBest, bestSec());
  }

  function bestSec() {
    try {
      const v = Number(localStorage.getItem('tireFest.best'));
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch (e) { return 0; }
  }

  // 始めの画面の記録 (RULES 7: 一番早い秒と連勝は閉じても残る)
  function refreshTitle() {
    let s = '';
    try {
      const st = Number(localStorage.getItem('tireFest.streak') || '0');
      if (Number.isFinite(st) && st > 0) s = `連勝 ${st} 回`;
    } catch (e) { /* 保存できない環境では諦める */ }
    const b = bestSec();
    $('title-rec').textContent = b ? `一番早い勝ち ${b.toFixed(1)} 秒${s ? ' ・ ' + s : ''}` : s;
  }

  // --- 入力 (RULES 2) ---
  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    Space: 'jump', ShiftLeft: 'dive', ShiftRight: 'dive', KeyJ: 'dive', KeyK: 'push',
  };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter') {
      if (screen === 'title' || screen === 'win' || screen === 'lose') start();
      else if (screen === 'paused') { screen = 'play'; showScreen(); }
      e.preventDefault();
      return;
    }
    if (e.code === 'Escape') {
      if (screen === 'play') {
        screen = 'paused';
        setRoll(0, false); setCling(false); setCrowdSteps(0, 0); stopDrums(); clingRing.hide();
        showScreen();
      } else if (screen === 'paused') {
        screen = 'play';
        if (!isMuted()) startDrums();
        showScreen();
      }
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyM') { // 音の入り切り (RULES 9)
      const m = !isMuted();
      setMuted(m);
      if (m) stopDrums();
      else if (screen === 'play') startDrums();
      return;
    }
    const k = KEYMAP[e.code];
    if (!k) return;
    if (!keys[k]) {
      if (k === 'jump') edge.jump = true;
      if (k === 'dive') edge.dive = true;
      if (k === 'push') edge.push = true;
    }
    keys[k] = true;
    if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    const k = KEYMAP[e.code];
    if (k) keys[k] = false;
  });
  for (const btn of document.querySelectorAll('[data-btn]')) {
    btn.addEventListener('click', () => {
      const b = btn.getAttribute('data-btn');
      if (b === 'start' || b === 'retry') start();
      else if (b === 'resume' && screen === 'paused') {
        screen = 'play';
        if (!isMuted()) startDrums();
        showScreen();
      }
    });
  }

  function readInput() {
    let x = 0, z = 0;
    if (keys.left) x -= 1;
    if (keys.right) x += 1;
    if (keys.up) z = 1;
    else if (keys.down) z = -1;
    const inp = { x, z, jump: edge.jump, dive: edge.dive, push: edge.push };
    edge.jump = edge.dive = edge.push = false;
    return inp;
  }

  // --- 絵の更新 ---
  const v3 = new THREE.Vector3();
  const v3a = new THREE.Vector3();
  const v3b = new THREE.Vector3();
  const v3f = new THREE.Vector3();
  function draw(dt) {
    if (!env) { renderer.render(scene, camera); return; }
    const gy = env.groundY;
    if (!S) { // 始めの画面: 後ろで tire を追いかける群れ (A10・screens.js)
      if (!demo) demo = createTitleDemo(env, scene);
      env.streak.visible = false;
      env.ring.visible = false;
      env.updateRocks([]);
      demo.update(dt, camera, gy, sun);
      renderer.render(scene, camera);
      return;
    }
    const me = S.people[0];
    const tire = S.tire;
    env.updateRocks(S.rocks); // 岩 (RULES 10: 名前は rocks の InstancedMesh)
    env.updateAnimals(S.animals, S.time); // 羊と牛 (RULES 6: 動きの部屋と同じ体と動き)

    // 人 (MOTION 8)。runN = 近くに走る人の数・panSum = その横のずれの合計・nearN = もっと近い (6 m・5 m) 走る人の数・speedSum = その走りの速さの合計 (A09)
    let runN = 0, panSum = 0, nearN = 0, speedSum = 0;
    for (let i = 0; i < S.people.length; i++) {
      const p = S.people[i];
      const c = env.crowd[i];
      if ((p.st === 'run' || p.st === 'jump') && Math.abs(p.d - me.d) < 12 && Math.abs(p.x - me.x) < 9) { runN++; panSum += p.x - me.x; speedSum += p.vd; if (Math.abs(p.d - me.d) < 6 && Math.abs(p.x - me.x) < 5) nearN++; }
      c.parts.person.visible = true;
      const st = (S.winner !== -1 && S.winner === p.id) ? 'win' : p.st;
      const tp = p.target >= 0 ? S.people[p.target] : null;
      // wave: なだれの波 (十三周目 A03)。二つの波の重ね (はしけ・ひく)。位相差は人ごとに小さい
      c.motion.update({ st, dist: p.d, tell: p.tell, dx: tp ? tp.x - p.x : 0, vx: p.vx, pulled: p.pulled, grab: p.grabT, follow: p.followT, fs: p.followS, wave: crowdSurge(S.time, p.d, (c.gait.surgeP - 0.5) * 0.9), pitch: Math.atan(env.rate(p.d)) }, dt); // pitch: 十四周目 (A03) 坂に沿って傾く (MOTION 8)
      c.parts.person.position.set(p.x, gy(p.d), -p.d);
      // 転ぶドスン (A09 六周目): fall/roll になった瞬間、16 m 以内だけ (草の舞いと同じ所)
      if ((p.st === 'fall' || p.st === 'roll') && c.prevSt !== 'fall' && c.prevSt !== 'roll' && Math.abs(p.d - me.d) < 16) fallThud((p.x - me.x) / 9, Math.abs(p.d - me.d));
      // 大勢の走り (ART A03・A08): 走る・転がる足もとの土ぼこり・転ぶと草が舞う
      env.crowdFx.personTrail(p, gy, dt, c, crowdSurge(S.time, p.d, (c.gait.surgeP - 0.5) * 0.9)); // 土ぼこりは波のてっぺんで多く (十三周目)
      // 向きはなめらかに回す (押された時横向きになりすぎない)
      let want = Math.atan2(p.vx, Math.max(p.vd, 0.001));
      if (st === 'pushed') want = c.head; // 押されている間は今の方角のまま (傾きで向きを見せる)
      let dh = want - c.head;
      while (dh > Math.PI) dh -= 2 * Math.PI;
      while (dh < -Math.PI) dh += 2 * Math.PI;
      c.head += dh * Math.min(1, dt * 12);
      c.parts.person.rotation.y = Math.PI - c.head;
    }
    env.ring.visible = true;

    // タイヤと その手ごたえ (ART: 印・土ぼこり・小石・すじ・跳ね返り)
    env.tireFx.update(tire, dt, camera);
    // 大勢の土ぼこり・草の舞い (ART A03)
    env.crowdFx.update(dt, camera, gy);

    // 自分の足もとの輪 (坂に沿って寝かせて全部見える。つなぎ目では曲がりぶん持ち上げる)
    env.ring.position.set(me.x, gy(me.d) + RING_Y + ringLift(gy, me.d), -me.d);
    env.ring.rotation.x = ringTilt(gy, me.d);
    env.ringEdgeMat.color.setHex(S.canReach ? 0xe8c832 : 0x1f5a2a);
    ringPulse(env.ring, S.canReach, S.time); // 今飛べば届く時、輪が小さくゆれる

    // カメラ (RULES 1): 自分の 7.5 後ろ・足もとから 6 上・9 先の地面を見る。横は自分の x の 0.7 倍へなめらかに
    camX = followCamX(camX, me.x, dt);
    const pose = cameraPose(me, gy, camX);
    camera.position.set(pose.px, pose.py, pose.pz);
    camera.lookAt(pose.tx, pose.ty, pose.tz);

    // 影は自分のまわりに
    sun.position.set(me.x + 18, gy(me.d) + 26, -me.d + 14);
    sun.target.position.set(me.x, gy(me.d), -me.d);

    // RULES 1: カメラと自分の間にいる人は不透明度 0.3 に薄く描く。重ならなくなったら元に戻す
    v3a.set(me.x, gy(me.d) + 0.9, -me.d);
    camera.getWorldDirection(v3f);
    for (let i = 1; i < S.people.length; i++) {
      const p = S.people[i];
      const c = env.crowd[i];
      v3b.set(p.x, gy(p.d) + 0.9, -p.d);
      const g0 = c.ghost;
      ghostStep(c, overlapsOnScreen(camera.position, v3f, 50, 16 / 9, v3a, v3b, 0.35), dt);
      if (c.ghost !== g0) setPersonGhost(c.meshes, c.ghost);
    }

    // タイヤが画面の外なら端に矢印、画面の中でも隠れている (坂の出っ張り・岩・牛・羊・
    // 群れ) ならその場所の点 (A04 六周目・七周目)。群れは tire.by !== -1 の時は測らない。計算は arrow.js
    v3.set(tire.x, gy(tire.d) + 0.6, -tire.d);
    const vis = tireVisibility(camera.position, v3f, 50, 16 / 9, v3, S.rocks, S.animals, gy,
      renderer.domElement.clientWidth, renderer.domElement.clientHeight, 46, tire.by === -1 ? S.people : null, env.crowd, dt, visSt);
    // 岩や牛や tire の体が自分を隠している時 (A04 十周目・十一周目): 人はうすく
    // 描かれる (RULES 1) が、岩と牛と tire は隠れたままになる → 頭の上の目印
    v3b.set(me.x, gy(me.d) + 0.9, -me.d);
    selfSt.b = blockHyst(selfSt, meBlocked(camera.position, v3b, S.rocks, S.animals, gy, 0.05, S.tire), dt);
    v3.set(me.x, gy(me.d) + 1.6, -me.d);
    const hp = tireScreenPos(camera.position, v3f, 50, 16 / 9, v3,
      renderer.domElement.clientWidth, renderer.domElement.clientHeight);
    selfMark.show = selfSt.b && hp.on; selfMark.x = hp.x; selfMark.y = hp.y;
    updateMarkers(marks, vis, selfMark, canvasOff, screen === 'play');

    // HUD (RULES 9): タイヤまでの距離・かかった秒・続けて勝った数
    if (screen === 'play') {
      const dist = Math.hypot(tire.x - me.x, tire.d - me.d);
      $('hud-dist').textContent = `タイヤまで ${dist.toFixed(1)} m`;
      $('hud-time').textContent = `${S.time.toFixed(1)} 秒`;
      $('hud-streak').textContent = `連勝 ${S.streak}`;
      if (S.last) $('hud-last').style.display = 'block';
      else $('hud-last').style.display = 'none';
      // 音 (RULES 9): 転がる (tire が遠いほど小さい・tire の方へパン)・足音 (人の数と方へ)・跳ね返り・しがみつの高まりと輪
      setRoll(tire.v, true, dist, (tire.x - me.x) / 9, tire.hop > 0.05, Math.abs(tire.a)); // 空中は転がる音が下がる (八周目)・曲がりがき (十二周目)
      setDrumUrgent(S.last, dist < 8); // 最後の形は太鼓が急 (五周目)・tire が近いとどんが強み (九周目)
      setCrowdSteps(runN, dt, runN ? panSum / runN : 0, runN ? nearN / runN : 0, crowdSurge(S.time, me.d, 0), runN ? speedSum / runN : 0); // nearHint は八周目・波の呼吸は十二周目 (十三周目から二つの波)・速さの重みは十三周目
      animalBells(S, me, dt); // 場にいる動物の首の鈴 (八周目)
      if (me.st === 'run' || me.st === 'jump') { footT += dt; if (footT >= 0.3) { footT = 0; stepSound(me.vd); } } // 速いほど重い足音 (十一周目)
      else footT = 0;
      if (tire.hop > 0.05 && prevHop <= 0.05) bounceSound((tire.x - me.x) / 9, dist, tire.v); // 遠さで減衰・速さで高く (九周目)
      else if (tire.hop <= 0.05 && prevHop > 0.05) landSound((tire.x - me.x) / 9, dist, tire.v); // 着地のもう半面 (十三周目)
      prevHop = tire.hop;
      if (tire.by !== -1) {
        setCling(true, tire.held / tire.need, tire.by === 0); // 自分は開いた音色 (輪の緑と同じ読み方)
        clingRing.update(tire.x, gy(tire.d) + 2.1, -tire.d,
          tire.held / tire.need, tire.by, camera.quaternion);
      } else { setCling(false); clingRing.hide(); }
      // 鈴と鳴き声と小さな絵 (RULES 6): 出る 2 秒前から、鈴と鳴き声と、
      // 画面の上の小さな絵で知らせる
      for (const b of S.bells) {
        const key = b.kind + b.at;
        if (b.at - S.time <= 2 && !bellPlayed.has(key)) {
          bellPlayed.add(key);
          bellSound();
          if (b.kind === 'sheep') sheepSound();
          else cowSound();
        }
      }
      const pend = S.bells.filter(b => b.at - S.time <= 2);
      const bkey = pend.map(b => b.kind + b.at.toFixed(2)).join(',');
      if (bkey !== bellKey) {
        bellKey = bkey;
        $('hud-animals').innerHTML = pend.map(b =>
          `<span class="warn"><span class="ic ic-${b.kind}"></span>${b.kind === 'sheep' ? 'ひつじが来る!' : 'うしが来る!'}</span>`
        ).join('');
      }
      $('hud-animals').style.display = pend.length ? 'flex' : 'none';
    }

    renderer.render(scene, camera);
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (screen === 'play' && S) {
      acc += dt;
      let n = 0;
      let inp = null;
      while (acc >= DT && n < 5) { // 1 コマで 5 刻みまで
        // 刻みが起きるコマでのみ入力を読む (高いリフレッシュレートでも入力を失わない)
        if (!inp) inp = readInput();
        else inp = { x: inp.x, z: inp.z, jump: false, dive: false, push: false };
        S.step(inp);
        acc -= DT;
        n++;
        if (S.phase !== 'play') break;
      }
      if (S.phase !== 'play') {
        screen = S.phase; // 'win' | 'lose'
        S.streak = screen === 'win' ? S.streak + 1 : 0;
        rememberResult();
        setRoll(0, false); setCling(false); setCrowdSteps(0, 0); stopDrums(); clingRing.hide();
        if (screen === 'win') cheerSound(); else awwSound(); // 負けは低いあ〜 (九周目)
        showScreen();
      }
    }
    draw(dt);
    requestAnimationFrame(frame);
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    let cw = w, ch = w * 9 / 16;
    if (ch > h) { ch = h; cw = h * 16 / 9; }
    renderer.setSize(cw, ch);
    camera.aspect = 16 / 9;
    camera.updateProjectionMatrix();
    const r = renderer.domElement.getBoundingClientRect();
    canvasOff = { x: r.left, y: r.top };
  }
  window.addEventListener('resize', resize);
  resize();
  ensureEnv();
  refreshTitle();
  showScreen();
  requestAnimationFrame(frame);

  return {
    renderer, scene, camera,
    getState: () => ({ screen, sim: S }),
    toWorld: (x, d) => env ? env.toWorld(x, d) : { x, y: 0, z: -d },
  };
}