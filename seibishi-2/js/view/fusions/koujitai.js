// 空の工事隊の絵 (090c): 合体工具「空の工事隊」(js/sim/fusions/koujitai.js) の絵。
//   0.7 秒の予告の間、黄色いヘルメットの小さなドローン 4 機が、長い鉄骨
//   (橙 #ff8a1f・H の形・長さ 9) をつって高さ 8 → 7 へすーっと下りてくる。
//   0.7 秒で はなす → どすん: 鉄骨は 0.15 秒で床へ落ち、床に白い帯の輪がはじけ、
//   土けむり 14 が立ち、画面が 0.05 だけゆれる (rig.kick)。
//   ドローン は手を振って上へ帰る (1.3 秒)。鉄骨は 0.6 秒で小さくなって消える。
//   音は js/audio-bigbeam.js (sfx 'bigbeam'。sim が予告の始めに鳴らす)。
// 遊びの計算 (js/sim/) は変えない。絵だけ。毎コマ新しい物を作らない。
import * as THREE from 'three';
import { useLayer } from '../layers.js';
import { landFx, dustTick, dustDraw } from './koujitaiact.js';   // 090c: 着地と土けむり

const TAU = Math.PI * 2;
const WARN = 0.7;        // 予告の長さ (js/sim/fusions/koujitai.js の T.warn と同じ)
const LEN = 9;           // 鉄骨の長さ (メートル)
const WIDTH = 1.8;       // 鉄骨のはば (メートル)
const Y0 = 8, Y1 = 7;   // つって下りする高さ (予告の間 8 → 7。090d: 始めの高さを 8 まで下げた)
const DROP = 0.15;       // はなして床へ落ちる時間 (秒)
const SHRINK = 0.6;      // 鉄骨が小さくなって消える時間 (秒)
const RET_T = 1.3;       // ドローンが手を振って帰る時間 (秒)
const MAXJ = 4;          // 同時に動く鉄骨の上限 (5 秒に 1 本なら十分)
const C_BEAM = 0xff8a1f;    // 鉄骨の橙
const C_HELMET = 0xffd21f;  // ドローンの黄色いヘルメット
const C_BODY = 0xf4f4f4;    // ドローンの体 (白)
const C_ROTOR = 0x555c66;   // ドローンの羽 (濃い灰)
const C_WHITE = 0xffffff;   // 白い帯の輪

// 種つきの小さい乱数と土けむりは koujitaiact.js にある (絵の側だけ。sim は触らない)。

// H の形の鉄骨 (はなれ 2 本 + 腹板 1 枚)。橙の Lambert 1 種で 3 箱。
function beamGroup() {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: C_BEAM });
  const flange = new THREE.BoxGeometry(LEN, 0.42, 0.34);
  const web = new THREE.BoxGeometry(LEN, 0.24, WIDTH - 0.68);
  const f1 = new THREE.Mesh(flange, mat);
  const f2 = new THREE.Mesh(flange, mat);
  f1.position.z = WIDTH / 2 - 0.17;
  f2.position.z = -(WIDTH / 2 - 0.17);
  g.add(f1, f2, new THREE.Mesh(web, mat));
  g.visible = false;
  return g;
}

// 黄色いヘルメットの小さなドローン。体 +ヘルメット + 回る羽 + 手 (腕) 2 本。
// 腕の pivot は肩 (geometry を +x へ寄せてある)。手を振る時に回す。
function droneGroup() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: C_BODY });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.5), bodyMat);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 12, 8, 0, TAU, 0, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: C_HELMET }));
  helmet.position.y = 0.12;
  const rotor = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.1),
    new THREE.MeshLambertMaterial({ color: C_ROTOR }));
  rotor.position.y = 0.48;
  const armGeo = new THREE.BoxGeometry(0.42, 0.08, 0.08);
  armGeo.translate(0.21, 0, 0);            // 肩を pivot に
  const a1 = new THREE.Mesh(armGeo, bodyMat);
  const a2 = new THREE.Mesh(armGeo, bodyMat);
  a1.position.set(0.22, -0.02, 0.16);
  a2.position.set(-0.22, -0.02, -0.16);
  a2.rotation.y = Math.PI;
  g.add(body, helmet, rotor, a1, a2);
  g.visible = false;
  g.userData.rotor = rotor;
  g.userData.arms = [a1, a2];
  return g;
}

// 白い帯の輪 (鉄骨の帯のまわりの、はば 0.5 の白い枠)。床に伏せる。
function bandRingGeo() {
  const ow = LEN / 2 + 0.5, oh = WIDTH / 2 + 0.5;
  const iw = LEN / 2, ih = WIDTH / 2;
  const s = new THREE.Shape();
  s.moveTo(-ow, -oh); s.lineTo(ow, -oh); s.lineTo(ow, oh); s.lineTo(-ow, oh);
  s.closePath();
  const h = new THREE.Path();
  h.moveTo(-iw, -ih); h.lineTo(-iw, ih); h.lineTo(iw, ih); h.lineTo(iw, -ih);
  h.closePath();
  s.holes.push(h);
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

export function buildKoujitai(scene) {
  const beams = [];
  const drones = [];
  const rings = [];
  for (let i = 0; i < MAXJ; i++) {
    const b = beamGroup();
    scene.add(b);
    beams.push(b);
    for (let k = 0; k < 4; k++) {
      const d = droneGroup();
      scene.add(d);
      drones.push(d);
    }
    const r = new THREE.Mesh(bandRingGeo(), new THREE.MeshBasicMaterial({
      color: C_WHITE, transparent: true, opacity: 0, depthWrite: false,
      side: THREE.DoubleSide,
    }));
    r.visible = false;
    r.frustumCulled = false;
    useLayer(r, 'ring');
    scene.add(r);
    rings.push(r);
  }
  // 土けむり (全 job 共用の InstancedMesh。玉を 1 個ずつ)。動きは koujitaiact.js。
  const dust = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.32, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xc8b295, transparent: true, opacity: 0.85 }),
    MAXJ * 14);
  dust.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dust.count = 0;
  dust.frustumCulled = false;
  scene.add(dust);
  return {
    beams, drones, rings, dust,
    slots: new Array(MAXJ).fill(null),   // 1 slot = 1 本の鉄骨の絵の仕事
    lastNow: -1,
    m: new THREE.Matrix4(), q: new THREE.Quaternion(),
    eul: new THREE.Euler(), pos: new THREE.Vector3(), scl: new THREE.Vector3(),
  };
}

// 鉄骨とドローン 4 機の置き場所 (job の所)。鉄骨は (x, y, z)・向き -a。
const DRONE_OFF = [[3.2, 1.35], [3.2, -1.35], [-3.2, 1.35], [-3.2, -1.35]];

function placeBeam(V, slot, x, y, z, a, scale) {
  const b = V.beams[slot];
  b.visible = true;
  b.position.set(x, y, z);
  b.rotation.y = -a;
  b.scale.setScalar(Math.max(0.001, scale));
}

function placeDrones(V, slot, j, now, y, rise, wave) {
  const cos = Math.cos(j.a), sin = Math.sin(j.a);
  for (let k = 0; k < 4; k++) {
    const d = V.drones[slot * 4 + k];
    const ox = DRONE_OFF[k][0] * (1 + rise * 0.4);
    const oz = DRONE_OFF[k][1] * (1 + rise * 0.4);
    d.visible = true;
    d.position.set(j.x + ox * cos - oz * sin, y + 0.75 + rise, j.z + ox * sin + oz * cos);
    d.rotation.y = -j.a;
    d.userData.rotor.rotation.y = now * 30 + k * 1.7 + slot;
    const arms = d.userData.arms;
    if (wave) {
      // 手を振ってさようなら (肩で上下に振る)。
      const w = Math.sin(now * 12 + k * 1.3 + slot) * 0.7;
      arms[0].rotation.z = 0.5 + w;
      arms[1].rotation.z = 0.5 - w;
    } else {
      // 鉄骨をつって下げる (腕は下を向く)。
      arms[0].rotation.z = -1.25;
      arms[1].rotation.z = -1.25;
    }
  }
}

// 着地・土けむりの絵と動き (landFx / dustTick / dustDraw) は koujitaiact.js にある。

function hideSlot(V, slot) {
  V.beams[slot].visible = false;
  V.rings[slot].visible = false;
  for (let k = 0; k < 4; k++) V.drones[slot * 4 + k].visible = false;
}

// js/view/fusions/index.js の syncFusionViews が毎コマ呼ぶ。
export function syncKoujitai(V, sim, now, kick) {
  const dt = V.lastNow < 0 ? 0 : Math.min(0.1, Math.max(0, now - V.lastNow));
  V.lastNow = now;
  V.stage = sim.stage;
  const beams = sim.beams2 || [];
  // 新しい鉄骨 → 空の slot へ (既に見た鉄骨は object の参照で判断する)。
  for (let i = 0; i < beams.length; i++) {
    const b = beams[i];
    let seen = false;
    for (let s = 0; s < MAXJ; s++) {
      const j = V.slots[s];
      if (j != null && j.b === b) { seen = true; break; }
    }
    if (seen) continue;
    const slot = V.slots.indexOf(null);
    if (slot < 0) break;
    V.slots[slot] = {
      b, phase: 'carry', t: 0, x: b.x, z: b.z, a: b.a,
      seed: slot * 97 + 13, dust: [],
    };
  }
  // S.beams2 から居なくなった鉄骨 = はなされた (予告終わり) → 落ちる。
  for (let s = 0; s < MAXJ; s++) {
    const j = V.slots[s];
    if (j != null && j.phase === 'carry' && beams.indexOf(j.b) < 0) {
      j.phase = 'drop';
      j.t = 0;
    }
  }
  // 各 slot の絵。
  for (let slot = 0; slot < MAXJ; slot++) {
    const j = V.slots[slot];
    if (j == null) continue;
    if (j.phase === 'carry') {
      // つってすーっと下りる (高さ 8 → 7。少しゆれる)。
      const u = 1 - Math.max(0, j.b.t) / WARN;
      const y = Y0 + (Y1 - Y0) * u + Math.sin(now * 3 + j.seed) * 0.12;
      placeBeam(V, slot, j.x, y, j.z, j.a, 1);
      placeDrones(V, slot, j, now, y, 0, false);
    } else if (j.phase === 'drop') {
      // はなす → 床へ (速く落ちる)。ドローンはその場で待っている。
      j.t += dt;
      const u = Math.min(1, j.t / DROP);
      const y = Y1 + (0.35 - Y1) * u * u;
      placeBeam(V, slot, j.x, y, j.z, j.a, 1);
      placeDrones(V, slot, j, now, Y1, 0, false);
      if (u >= 1) {
        j.phase = 'land';
        j.t = 0;
        landFx(V, j, slot, kick);
      }
    } else {
      // どすん: 鉄骨は 0.6 秒で小さくなって消える。ドローンは手を振って上へ帰る。
      j.t += dt;
      const su = Math.min(1, j.t / SHRINK);
      placeBeam(V, slot, j.x, 0.35 * (1 - su * 0.6), j.z, j.a, 1 - su);
      if (su >= 1) V.beams[slot].visible = false;
      const ru = Math.min(1, j.t / RET_T);
      placeDrones(V, slot, j, now, Y1, ru * 9, true);
      // 白い帯の輪 (はじけて 0.45 秒で消える)。
      const r = V.rings[slot];
      const ru2 = Math.min(1, j.t / 0.45);
      r.scale.setScalar(1 + ru2 * 0.3);
      r.material.opacity = 0.9 * (1 - ru2);
      if (ru2 >= 1) r.visible = false;
      if (j.t >= RET_T) {
        hideSlot(V, slot);
        V.slots[slot] = null;
      }
    }
    dustTick(j, dt);
  }
  dustDraw(V);
}

export default { build: buildKoujitai, sync: syncKoujitai };