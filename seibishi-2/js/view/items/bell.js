// 非常ベルの絵 (051g): S.freeze > 0 の間 (4 秒)、止まった事がひと目で分かる絵。
// 計算 (js/sim/) は変えない。毎コマ新しい物を作らない。
//   音の輪 3 つ … 主人公から、半径 1 → 16 へ 0.6 秒で広がる。0.2 秒ずつずれて 3 つ。
//     太さ 0.35 の輪・白 (濃さ 0.8 → 0) と、その内側に #ff5a4d の細い輪。
//     太さは world で保つ (js/view/items/magcan.js と同じ shader の平面・uniform uR/uO)。
//   頭の上の「!」 … 止まっている普通の敵、近い順に 60 体まで。
//     051j: 「!」を太くして見やすくした。たての棒 はば 0.24・たかさ 0.58
//     (上が太く下が細い)・丸の半径 0.24・体の上 0.35。
//     濃いふち (#2a2230・はば 0.06) をまわり全部に。ふちの内側に #ff5a4d を少し (0.03)。
//     いつもカメラの方を向く (B.cam は view.js が置く)。
//     出る時 0.12 秒で 0 → 1.2 → 1 倍。残り 0.8 秒は少し縮む (0.85 倍)。
//   大物 (roles.js の isBoss) には「!」を付けない (半分の速さで動く為)。
//   体の止まり方 (動き止め・1.06 倍・ふるえ) は js/view/kinds/index.js が描く。
import * as THREE from 'three';
import { LAYERS, useLayer } from '../layers.js';
import { piece, join, shell, lineMat } from '../kit.js';
import { isBoss } from '../../sim/kinds/roles.js';

const RING_T = 0.6;        // 輪が 1 → 16 へ広がる秒
const RING_GAP = 0.2;      // 3 つのずれ
const RING_R0 = 1, RING_R1 = 16;
const RING_HW = 0.175;     // 白い輪の半分の太さ (太さ 0.35)
const RED_HW = 0.055;      // 内側の赤い細い輪の半分の太さ
const RING_O = 0.8;        // 白い輪の濃さ (0.8 → 0)
const RED_O = 0.9;
const PLANE = 33;          // 輪の平面の大きさ (半径 16 + ふち)

const EXCL_MAX = 60;       // 「!」の上限 (近い順に 60 体まで)
const POP_T = 0.12;        // 出る時: 0 → 1.2 → 1 倍の秒
const TOP = { koro: 2.1, gotsu: 2.7, don: 1.7, baku: 2.5 };   // 体の上 (× e.r)

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// 輪の材料。半径は uniform で動かす (太さは world で一定)。magcan.js と同じ形。
function ringMat(color, hw) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uR: { value: RING_R0 },
      uO: { value: 0 },
      uC: { value: new THREE.Color(color) },
    },
    vertexShader: [
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = uv;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform float uR;',
      'uniform float uO;',
      'uniform vec3 uC;',
      'varying vec2 vUv;',
      'void main() {',
      '  vec2 d = (vUv - 0.5) * ' + PLANE.toFixed(1) + ';',
      '  float r = length(d);',
      '  float a = 1.0 - smoothstep(' + (hw - 0.04).toFixed(3) + ', ' +
        (hw + 0.02).toFixed(3) + ', abs(r - uR));',
      '  if (a <= 0.001) discard;',
      '  gl_FragColor = vec4(uC, a * uO);',
      '}',
    ].join('\n'),
    transparent: true,
    depthWrite: false,
  });
}

// 「!」の形 (051j)。丸 (半径 0.24) の真ん中を原点に、たての棒 (はば 0.24・たかさ 0.58・
// 上が太く下が細い) を上へ。棒は上の丸 (半径 0.12)・下の丸 (半径 0.09)・
// その間の台形 (半径 0.12 → 0.09) で作る。
function exclGeo() {
  const bar = new THREE.CylinderGeometry(0.12, 0.09, 0.37, 10);
  bar.translate(0, 0.615, 0);   // 0.43〜0.80 (上の丸の中心まで)
  const top = new THREE.SphereGeometry(0.12, 10, 8);
  top.translate(0, 0.80, 0);    // 棒の上はね 0.92 (丸の上 0.24 のうしろ 0.10)
  const bot = new THREE.SphereGeometry(0.09, 10, 8);
  bot.translate(0, 0.43, 0);
  return join([
    piece(bar, 0xffffff, { line: false }),
    piece(top, 0xffffff, { line: false }),
    piece(bot, 0xffffff, { line: false }),
    piece(new THREE.SphereGeometry(0.24, 12, 10), 0xffffff, { line: false }),
  ]);
}

export function buildBell(scene) {
  const B = {
    cam: null,            // view.js が置く (「!」はカメラの方を向く)
    lastSim: null,
    frzOn: false,         // 前に見た時 freeze が掛かっていたか
    frzStart: 0,          // freeze が出た刻み (now)
  };

  // 音の輪: 白い太い輪 3 と、内側の赤い細い輪 3 (平面は使い回し)。
  const plane = new THREE.PlaneGeometry(PLANE, PLANE);
  plane.rotateX(-Math.PI / 2);
  B.ringsW = [];
  B.ringsR = [];
  for (let i = 0; i < 3; i++) {
    const w = new THREE.Mesh(plane, ringMat(0xffffff, RING_HW));
    w.visible = false;
    w.frustumCulled = false;
    useLayer(w, 'ring');
    scene.add(w);
    B.ringsW.push(w);
    const rd = new THREE.Mesh(plane, ringMat(0xff5a4d, RED_HW));
    rd.visible = false;
    rd.frustumCulled = false;
    useLayer(rd, 'ring');
    scene.add(rd);
    B.ringsR.push(rd);
  }

  // 「!」: 白い本体と、うしろの濃いふち (はば 0.06・BackSide の shell) と、
  //   ふちの内側の赤い細いふち (はば 0.03・#ff5a4d)。多くても 60 体。
  const g = exclGeo();
  B.white = new THREE.InstancedMesh(g,
    new THREE.MeshBasicMaterial({ vertexColors: true }), EXCL_MAX);
  B.rim = new THREE.InstancedMesh(shell(g, 0.06), lineMat(), EXCL_MAX);
  B.rimRed = new THREE.InstancedMesh(shell(g, 0.03),
    new THREE.MeshBasicMaterial({ color: 0xff5a4d, side: THREE.BackSide }), EXCL_MAX);
  B.white.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  B.rim.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  B.rimRed.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  B.white.count = 0;
  B.rim.count = 0;
  B.rimRed.count = 0;
  B.white.visible = false;
  B.rim.visible = false;
  B.rimRed.visible = false;
  B.white.frustumCulled = false;
  B.rim.frustumCulled = false;
  B.rimRed.frustumCulled = false;
  scene.add(B.white);
  scene.add(B.rim);
  scene.add(B.rimRed);

  // 近い順の slot 60 個 (build の時だけ作る。毎コマ新品の配列は作らない)。
  B.cand = [];
  for (let i = 0; i < EXCL_MAX; i++) B.cand.push({ d2: 0, e: null });
  return B;
}

function hideAll(B) {
  B.white.count = 0;
  B.rim.count = 0;
  B.rimRed.count = 0;
  B.white.visible = false;
  B.rim.visible = false;
  B.rimRed.visible = false;
  for (let i = 0; i < 3; i++) {
    B.ringsW[i].visible = false;
    B.ringsR[i].visible = false;
  }
}

// sim の state を描くだけ。計算はしない。
export function syncBell(B, sim, now) {
  // 新しい sim (もう一度) では目印をリセットする。
  if (B.lastSim !== sim) {
    B.lastSim = sim;
    B.frzOn = false;
    hideAll(B);
  }
  const fz = (sim.freeze || 0) > 0;
  if (fz && !B.frzOn) { B.frzOn = true; B.frzStart = now; }
  else if (!fz) B.frzOn = false;
  if (!fz) { hideAll(B); return; }

  const age = now - B.frzStart;
  const px = sim.player.x, pz = sim.player.z;

  // 音の輪 3 つ (0.2 秒ずつずれて、半径 1 → 16 へ 0.6 秒・濃さ 0.8 → 0)。
  for (let i = 0; i < 3; i++) {
    const p = (age - i * RING_GAP) / RING_T;
    const w = B.ringsW[i], rd = B.ringsR[i];
    if (p > 0 && p < 1) {
      const r = RING_R0 + (RING_R1 - RING_R0) * p;
      const fade = 1 - p;
      w.visible = rd.visible = true;
      w.position.set(px, LAYERS.ring.y, pz);
      rd.position.set(px, LAYERS.ring.y + 0.002, pz);
      w.material.uniforms.uR.value = r;
      w.material.uniforms.uO.value = RING_O * fade;
      rd.material.uniforms.uR.value = r * 0.85;
      rd.material.uniforms.uO.value = RED_O * fade;
    } else {
      w.visible = rd.visible = false;
    }
  }

  // 頭の上の「!」: 止まっている普通の敵、近い順に 60 体まで (挿入整列)。
  const es = sim.enemies;
  let n = 0;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (isBoss(e.kind)) continue;   // 大物は半分の速さで動く為、「!」は付けない。
    const dx = e.x - px, dz = e.z - pz;
    const d2 = dx * dx + dz * dz;
    if (n < EXCL_MAX) {
      let j = n++;
      while (j > 0 && B.cand[j - 1].d2 > d2) {
        B.cand[j].d2 = B.cand[j - 1].d2;
        B.cand[j].e = B.cand[j - 1].e;
        j--;
      }
      B.cand[j].d2 = d2;
      B.cand[j].e = e;
    } else if (d2 < B.cand[EXCL_MAX - 1].d2) {
      let j = EXCL_MAX - 1;
      while (j > 0 && B.cand[j - 1].d2 > d2) {
        B.cand[j].d2 = B.cand[j - 1].d2;
        B.cand[j].e = B.cand[j - 1].e;
        j--;
      }
      B.cand[j].d2 = d2;
      B.cand[j].e = e;
    }
  }

  // 出る時 0.12 秒で 0 → 1.2 → 1 倍。残り 0.8 秒は少し縮む (0.85 倍)。
  let s = 1;
  if (age < POP_T) s = age < 0.08 ? 15 * age : 1.2 - 5 * (age - 0.08);
  if (sim.freeze <= 0.8) s *= 0.85;
  _q.identity();
  if (B.cam != null) _q.copy(B.cam.quaternion);   // いつもカメラの方を向く。
  for (let i = 0; i < n; i++) {
    const e = B.cand[i].e;
    // 体の上 (hane は飛んでいる為、体の高さに足す) から 0.35 の上 (051j)。
    const top = e.kind === 'hane' ? e.r * 2.9 + 0.35 : (TOP[e.kind] || 2.0) * e.r;
    _p.set(e.x, top + 0.35 + 0.24, e.z);
    _s.set(s, s, s);
    _m.compose(_p, _q, _s);
    B.white.setMatrixAt(i, _m);
    B.rim.setMatrixAt(i, _m);
    B.rimRed.setMatrixAt(i, _m);
  }
  B.white.count = n;
  B.rim.count = n;
  B.rimRed.count = n;
  B.white.visible = B.rim.visible = B.rimRed.visible = n > 0;
  B.white.instanceMatrix.needsUpdate = true;
  B.rim.instanceMatrix.needsUpdate = true;
  B.rimRed.instanceMatrix.needsUpdate = true;
}