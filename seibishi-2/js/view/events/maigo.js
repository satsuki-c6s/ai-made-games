// 迷子のロボの絵 (088): 小さな水色のロボ (S.maigo) と おうちの印の絵だけ。
// ロボ: 高さ 0.8 の丸い体 (#6fd0f0)・大きなうるうるの目 (白い光 2 つ)・
//   黄色い帽子 (#ffd02e)・背中に赤いかばん。
//   wait = 足をもじもじ・まわりに水色の輪 (残り秒の減り方)・「?」と涙は maigofx.js。
//   follow = とことこ走り・頭の上に「♪」(maigofx.js)。
//   home = 両手を上げてはね・ハートと紙ふぶき (maigofx.js)。
// おうちの印: 小さな家 (高さ 1.6・屋根は赤・窓は黄) と 緑の輪 (半径 1.8)・
//   上に上下する緑の矢印。画面の外の印は js/maigotext.js。計算 (js/sim/) は変えない。
import * as THREE from 'three';
import { useLayer } from '../layers.js';
import { buildMaigoFx, syncMaigoFx } from './maigofx.js';

// 色 (16 進の number)。
const C_BODY = 0x6fd0f0;   // 体 (水色)
const C_LEG = 0x3f9cc4;    // 足 (濃い水色)
const C_HAT = 0xffd02e;    // 帽子 (黄)
const C_BAG = 0xe8453c;    // かばん (赤)
const C_WHITE = 0xffffff;
const C_PUPIL = 0x2a2230;
const C_WALL = 0xfff3d0;   // 家の壁 (クリーム)
const C_ROOF = 0xe8453c;   // 家の屋根 (赤)
const C_WIN = 0xffd02e;    // 家の窓 (黄)
const C_DOOR = 0x9a6a3f;
const C_GREEN = 0x3ecf6e;  // おうちの印の緑

// 1 体だけの物なので、色つきの individual な材料を作る (toon() は共用・頂点色用)。
function mat(color) { return new THREE.MeshToonMaterial({ color }); }

function basic(color, opacity) {
  return new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: opacity == null ? 1 : opacity,
    depthWrite: false, side: THREE.DoubleSide,
  });
}

// 迷子ロボ 1 体 (向きは +z。root の rotation.y で回す)。
function buildRobot(scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const R = { root };
  // 丸い体。
  R.body = new THREE.Mesh(new THREE.SphereGeometry(0.30, 14, 12), mat(C_BODY));
  R.body.position.y = 0.40;
  root.add(R.body);
  // 大きな目 2 つ (白い球 + ひとみ + うるうるの白い光 2 つ)。
  R.eyes = [];
  for (const side of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(side * 0.115, 0.46, 0.20);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), mat(C_WHITE));
    g.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat(C_PUPIL));
    pupil.position.set(0, -0.01, 0.075);
    g.add(pupil);
    // うるうるの光 2 つ (大きめ + ちいさめ)。
    const gl1 = new THREE.Mesh(new THREE.SphereGeometry(0.030, 8, 6),
      new THREE.MeshBasicMaterial({ color: C_WHITE }));
    gl1.position.set(-0.035, 0.045, 0.085);
    g.add(gl1);
    const gl2 = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6),
      new THREE.MeshBasicMaterial({ color: C_WHITE }));
    gl2.position.set(0.04, -0.03, 0.09);
    g.add(gl2);
    root.add(g);
    R.eyes.push(g);
  }
  // 黄色い帽子 (つば + 丸い山)。
  const hat = new THREE.Group();
  hat.position.y = 0.615;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.035, 16), mat(C_HAT));
  hat.add(brim);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), mat(C_HAT));
  dome.scale.set(1, 0.72, 1);
  dome.position.y = 0.02;
  hat.add(dome);
  root.add(hat);
  R.hat = hat;
  // 背中に赤いかばん。
  R.bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.12), mat(C_BAG));
  R.bag.position.set(0, 0.42, -0.30);
  root.add(R.bag);
  // 足 2 本 (もじもじする)。
  R.legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.13), mat(C_LEG));
    leg.position.set(side * 0.10, 0.09, 0);
    root.add(leg);
    R.legs.push(leg);
  }
  // 腕 2 本 (home の時は上げる)。
  R.arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mat(C_BODY));
    arm.position.set(side * 0.31, 0.42, 0);
    root.add(arm);
    R.arms.push(arm);
  }
  // にっこりの口 (小さな弧。かわいそうになりすぎない為)。
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.014, 6, 12, Math.PI),
    new THREE.MeshBasicMaterial({ color: C_PUPIL }));
  smile.position.set(0, 0.33, 0.275);
  smile.rotation.z = Math.PI;   // 下向きの弧 = にっこり
  root.add(smile);
  return R;
}

// おうちの印 (家 + 緑の輪 + 上下する緑の矢印)。
function buildHome(scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const H = { root };
  // 壁 (高さ 0.95) + 屋根 (赤い 4 面体。つぼまで高さ 1.6)。
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), mat(C_WALL));
  wall.position.y = 0.475;
  root.add(wall);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.70, 4), mat(C_ROOF));
  roof.position.y = 1.30;
  roof.rotation.y = Math.PI / 4;
  root.add(roof);
  // 窓 2 つ (黄。手前面) と ドア。
  for (const side of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.05), mat(C_WIN));
    win.position.set(side * 0.24, 0.58, 0.48);
    root.add(win);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.40, 0.05), mat(C_DOOR));
  door.position.set(0, 0.20, 0.48);
  root.add(door);
  // 緑の輪 (半径 1.8)。
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.62, 1.80, 48), basic(C_GREEN, 0.85));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  useLayer(ring, 'ally');
  root.add(ring);
  // 緑の矢印 (上を向く。上下する)。
  const arrow = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 10), basic(C_GREEN, 0.95));
  arrow.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.26, 12), basic(C_GREEN, 0.95));
  head.position.y = 0.30;
  arrow.add(head);
  arrow.position.y = 2.25;
  root.add(arrow);
  H.arrow = arrow;
  return H;
}

export function buildMaigo(scene) {
  // 残り秒の輪 (ロボのまわり。減り方で残りの秒を見せる)。
  const timer = new THREE.Mesh(new THREE.RingGeometry(0.50, 0.66, 32), basic(C_BODY, 0.75));
  timer.rotation.x = -Math.PI / 2;
  timer.position.y = 0.025;
  timer.visible = false;
  useLayer(timer, 'ring');
  scene.add(timer);
  const M = {
    robot: buildRobot(scene),
    home: buildHome(scene),
    timer,
    total: 28,   // warn 2 + dur 26 (js/sim/events/maigo.js と同じ)
  };
  // 粒と effect はロボの root の子として作る (向きについて動く)。
  M.fx = buildMaigoFx(M.robot.root);
  return M;
}

export function syncMaigo(M, sim, now) {
  const m = sim.maigo;
  const ev = sim.event;
  if (m == null || ev == null || ev.id !== 'maigo') {
    M.robot.root.visible = false;
    M.home.root.visible = false;
    M.timer.visible = false;
    if (M.fx != null) syncMaigoFx(M.fx, null, null, now);
    return;
  }
  const p = sim.player;
  const R = M.robot;
  R.root.visible = true;
  R.root.position.set(m.x, 0, m.z);
  // 向き: 主人公のほうを向く。
  R.root.rotation.y = Math.atan2(p.x - m.x, p.z - m.z);

  const st = m.st;
  let jump = 0;
  if (st === 'wait') {
    // 足をもじもじ (のろまに。かわいそうになりすぎない)。
    const s = Math.sin(now * 7);
    R.legs[0].position.y = 0.09 + Math.max(0, s) * 0.05;
    R.legs[1].position.y = 0.09 + Math.max(0, -s) * 0.05;
    R.body.position.y = 0.40 + Math.abs(s) * 0.02;
    R.arms[0].position.y = R.arms[1].position.y = 0.42;
  } else if (st === 'follow') {
    // とことこ走る (速い足 + 前にもたれ)。
    const s = Math.sin(now * 13);
    R.legs[0].position.y = 0.09 + Math.max(0, s) * 0.07;
    R.legs[1].position.y = 0.09 + Math.max(0, -s) * 0.07;
    R.body.position.y = 0.40 + Math.abs(s) * 0.05;
    R.body.rotation.x = 0.15;
    R.arms[0].position.y = R.arms[1].position.y = 0.42;
  } else {
    // home: 両手を上げてはね。
    R.body.rotation.x = 0;
    jump = Math.abs(Math.sin(now * 9)) * 0.25;
    R.legs[0].position.y = R.legs[1].position.y = 0.09;
    R.arms[0].position.y = R.arms[1].position.y = 0.62;
  }
  R.root.position.y = jump;

  // おうちの印 (家 + 緑の輪 + 上下する矢印)。
  const H = M.home;
  H.root.visible = true;
  H.root.position.set(m.hx, 0, m.hz);
  H.arrow.position.y = 2.25 + Math.sin(now * 3) * 0.15;

  // 残り秒の輪 (減り方を見せる。home の時は出さない)。
  const left = M.total - ev.t;
  const ratio = Math.max(0, Math.min(1, left / M.total));
  M.timer.visible = st !== 'home' && ratio > 0.02;
  if (M.timer.visible) {
    M.timer.position.set(m.x, 0.025, m.z);
    M.timer.scale.setScalar(Math.max(0.001, ratio));
  }

  // 「?」と涙・広がる輪・「♪」・ハートと紙ふぶき (maigofx.js)。
  if (M.fx != null) syncMaigoFx(M.fx, m, ev, now);
}
