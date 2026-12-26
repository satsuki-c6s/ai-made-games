// 場内放送の kindごとの絵 (088a): three.js の物だけ (js/view/events/housou.js が呼ぶ)。
//   tool = 主人公のまわりに黄色の速い線 8 本 (回転する)。
//   rest = 普通の敵 (大物でない・地下にいない) の目の上に ⌒ (濃い色の半円) と、
//          頭の上に「♪」がたまに出て、左右にゆれる。
//   screw = 床のねじの絵は js/view/screws.js が onAir(S, 'screw') を見て描く (ここではない)。
// 毎コマ新しい物を作らない (InstancedMesh)。遊びの計算 (js/sim/) は変えない。
import * as THREE from 'three';
import { onAir } from '../../sim/events/housou.js';
import { isBoss } from '../../sim/kinds/roles.js';

const C_YELLOW = 0xffd02e;   // tool の線の黄
const C_DARK = 0x2a2230;     // ⌒ と ♪ の濃い色
const LINE_N = 8;            // tool の線の本数
const MARK_N = 64;           // ♪ と ⌒ の最大の数 (敵 200 のうち先頭から)

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const eul = new THREE.Euler();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();

// ♪ の形: 小さな玉 (頭) + 細い棒 (軸) + 旗 1 枚。1 つの geometry にまとめて InstancedMesh。
//   088e: 小さくて見えないので 1.8 倍の大きさ (原点のまわり全体を拡大)。
const NOTE_SCALE = 1.8;
function noteGeo() {
  const head = new THREE.SphereGeometry(0.10, 8, 6);
  head.translate(0, 0, 0);
  const stem = new THREE.CylinderGeometry(0.022, 0.022, 0.34, 5);
  stem.translate(0.085, 0.17, 0);
  const flag = new THREE.BoxGeometry(0.10, 0.05, 0.03);
  flag.translate(0.13, 0.32, 0);
  // 頂点色を付けられない単色材料で使うので、色は材料側 (mergeGeoms は頂点色用)。
  for (const g of [head, stem, flag]) g.scale(NOTE_SCALE, NOTE_SCALE, NOTE_SCALE);
  return { head, stem, flag };
}

export function buildHousouFx(scene) {
  const V = { lines: null, notes: null, eyes: null };
  // tool の線 (黄色い細い箱。主人公のまわりを回す)。
  V.lines = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.07, 0.07, 0.95),
    new THREE.MeshBasicMaterial({ color: C_YELLOW }),
    LINE_N
  );
  V.lines.visible = false;
  V.lines.frustumCulled = false;
  scene.add(V.lines);
  // rest の ♪ (頭・軸・旗の 3 mesh を 1 つの Group の形として instancing する代わり、
  //   3 本の InstancedMesh を同じ行列で描く。材料は単色)。
  const noteMat = new THREE.MeshBasicMaterial({ color: C_DARK });
  const g = noteGeo();
  V.noteHead = new THREE.InstancedMesh(g.head, noteMat, MARK_N);
  V.noteStem = new THREE.InstancedMesh(g.stem, noteMat, MARK_N);
  V.noteFlag = new THREE.InstancedMesh(g.flag, noteMat, MARK_N);
  for (const im of [V.noteHead, V.noteStem, V.noteFlag]) {
    im.visible = false;
    im.frustumCulled = false;
    scene.add(im);
  }
  // rest の ⌒ (半円の torus。開きを下に向けて、主人公の方へ向ける)。
  V.eyes = new THREE.InstancedMesh(
    new THREE.TorusGeometry(0.13, 0.038, 6, 12, Math.PI),
    new THREE.MeshBasicMaterial({ color: C_DARK }),
    MARK_N
  );
  V.eyes.visible = false;
  V.eyes.frustumCulled = false;
  scene.add(V.eyes);
  return V;
}

function hideMarks(V) {
  V.noteHead.visible = V.noteStem.visible = V.noteFlag.visible = false;
  V.eyes.visible = false;
}

function hideAll(V) {
  V.lines.visible = false;
  hideMarks(V);
}

// tool: 主人公のまわりに黄色の速い線 8 本 (半径 1.3・高さ 0.9・1 秒 3 回転)。
function syncLines(V, sim, now) {
  const p = sim.player;
  const a0 = now * 6.0 * Math.PI;      // 速い回転
  for (let i = 0; i < LINE_N; i++) {
    const a = a0 + (Math.PI * 2 * i) / LINE_N;
    const r = 1.3 + 0.12 * Math.sin(now * 9 + i * 2.1);
    pos.set(p.x + Math.cos(a) * r, 0.9 + 0.1 * Math.sin(now * 7 + i), p.z + Math.sin(a) * r);
    // 線の長い軸 (z) を半径の向きへ。
    eul.set(0, Math.atan2(Math.cos(a), Math.sin(a)), 0, 'YXZ');
    q.setFromEuler(eul);
    scl.set(1, 1, 1);
    m.compose(pos, q, scl);
    V.lines.setMatrixAt(i, m);
  }
  V.lines.instanceMatrix.needsUpdate = true;
  V.lines.visible = true;
}

// rest: 普通の敵の ⌒ と ♪。♪ はたまに出て (1.6 秒の巡りのうち 1.0 秒だけ)、左右にゆれる。
function syncRest(V, sim, now) {
  const es = sim.enemies;
  const px = sim.player.x, pz = sim.player.z;
  let n = 0;
  for (let i = 0; i < es.length && n < MARK_N; i++) {
    const e = es[i];
    if (isBoss(e.kind) || e.under === true) continue;
    const yaw = Math.atan2(px - e.x, pz - e.z);
    // ⌒ (目の上。体の上寄り・主人公の方を向く)。
    eul.set(0, yaw, 0, 'YXZ');
    q.setFromEuler(eul);
    pos.set(e.x, e.r * 1.15 + 0.12, e.z);
    scl.set(1, 1, 1);
    m.compose(pos, q, scl);
    V.eyes.setMatrixAt(n, m);
    // ♪ (頭の上。hash で時刻をずらして「たまに」出す。左右にゆれる)。
    const h = (Math.imul(e.id + 1, 2654435761) >>> 0) % 1600 / 1000;
    const cyc = (now * 1.0 + h) % 1.6;
    if (cyc < 1.0) {
      const sway = Math.sin(now * 2.6 + e.id * 1.7) * 0.28;
      const up = e.r * 2 + 0.55 + 0.1 * Math.sin(now * 3.1 + e.id);
      pos.set(e.x + sway, up, e.z);
      eul.set(0, yaw + sway * 1.5, 0, 'YXZ');
      q.setFromEuler(eul);
      m.compose(pos, q, scl);
      V.noteHead.setMatrixAt(n, m);
      V.noteStem.setMatrixAt(n, m);
      V.noteFlag.setMatrixAt(n, m);
    }
    n++;
  }
  V.eyes.count = n;
  V.noteHead.count = V.noteStem.count = V.noteFlag.count = n;
  V.eyes.instanceMatrix.needsUpdate = true;
  V.noteHead.instanceMatrix.needsUpdate = true;
  V.noteStem.instanceMatrix.needsUpdate = true;
  V.noteFlag.instanceMatrix.needsUpdate = true;
  V.eyes.visible = n > 0;
  V.noteHead.visible = V.noteStem.visible = V.noteFlag.visible = n > 0;
}

export function syncHousouFx(V, ev, sim, now) {
  if (ev == null || ev.id !== 'housou') { hideAll(V); return; }
  if (onAir(sim, 'tool')) syncLines(V, sim, now);
  else V.lines.visible = false;
  if (onAir(sim, 'rest')) syncRest(V, sim, now);
  else hideMarks(V);
}
