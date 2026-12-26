// 吸い寄せ缶の絵 (051f): S.itemTake (id が magcan) と pull = true のねじの描画だけ。
// 計算 (js/sim/) は変えない。毎コマ新しい物を作らない。
//   縮む輪 3 つ … 主人公のまわりに、半径 7 → 0.6 へ 0.5 秒で縮む。0.12 秒ずつずれて 3 つ。
//     太さ 0.22・#c86bff・濃さ 0.75。床の少し上 (y 0.08)。
//   ねじの尾 … pull のねじの後ろに、金色 #ffd24a の細い尾。長さ = 速さ × 0.05 (0.3〜1.4)・
//     太さ 0.10・後ろへ細くうすく。多くても 160 本を 1 つの InstancedMesh で。
//   まん中の光 … 飛んでいるねじが 1 個でもある間、主人公の足もとに金色の丸
//     (半径 0.9・足し算で光る・濃さ 0.5)。
import * as THREE from 'three';
import { LAYERS, useLayer } from '../layers.js';

const RING_T = 0.5;        // 輪が縮む秒 (7 → 0.6)
const RING_GAP = 0.12;     // 3 つのずれ
const RING_R0 = 7, RING_R1 = 0.6;
const RING_HW = 0.11;      // 輪の半分の太さ (太さ 0.22)
const C_RING = 0xc86bff;
const RING_O = 0.75;
const PLANE = 16;          // 輪の平面の大きさ (半径 7 + ふち)

const TAIL_MAX = 160;      // 尾の上限 (1 つの InstancedMesh)
const C_TAIL = 0xffd24a;
const TAIL_HW = 0.05;      // 尾の根もとの半径 (太さ 0.10)
const TAIL_TIP = 0.012;    // 尾のさきの半径 (後ろへ細く)
const TAIL_Y = 0.15;

const GLOW_R = 0.9;
const GLOW_O = 0.5;

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _dir = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// 縮む輪の材料。半径は uniform で動かす (太さは world で 0.22 のまま)。
function ringMat() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uR: { value: RING_R0 },
      uO: { value: RING_O },
      uC: { value: new THREE.Color(C_RING) },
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
      '  float a = 1.0 - smoothstep(' + (RING_HW - 0.04).toFixed(2) + ', ' +
        (RING_HW + 0.02).toFixed(2) + ', abs(r - uR));',
      '  if (a <= 0.001) discard;',
      '  gl_FragColor = vec4(uC, a * uO);',
      '}',
    ].join('\n'),
    transparent: true,
    depthWrite: false,
  });
}

// 尾の形。根もと (太い側) が原点で +y へ伸びる。根もとが明るく、さきへ行うすい。
function tailGeo() {
  const g = new THREE.CylinderGeometry(TAIL_TIP, TAIL_HW, 1, 6, 1, true);
  g.translate(0, 0.5, 0);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color(C_TAIL);
  for (let i = 0; i < pos.count; i++) {
    const k = 1 - 0.78 * pos.getY(i);   // y 0 → 1: 明るさ 1 → 0.22
    col[i * 3] = c.r * k;
    col[i * 3 + 1] = c.g * k;
    col[i * 3 + 2] = c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export function buildMagcan(scene) {
  const B = {};
  B.lastNow = -1; B.dt = 0;
  B.takeId = null; B.takeT = -1; B.t = 99;   // 取りの経過秒 (無い時は大きい値)

  // 縮む輪 3 つ (半径 1 の平面。太さは shader が world で決める)。
  const plane = new THREE.PlaneGeometry(PLANE, PLANE);
  plane.rotateX(-Math.PI / 2);
  B.rings = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(plane, ringMat());
    m.visible = false;
    m.frustumCulled = false;
    useLayer(m, 'ring');
    scene.add(m);
    B.rings.push(m);
  }

  // ねじの尾 (多くても 160 本を 1 つの InstancedMesh で)。
  B.tails = new THREE.InstancedMesh(tailGeo(), new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }), TAIL_MAX);
  B.tails.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  B.tails.count = 0;
  B.tails.frustumCulled = false;
  scene.add(B.tails);

  // まん中の光 (足もとの金色の丸。足し算で光る)。
  const glowGeo = new THREE.CircleGeometry(GLOW_R, 24);
  glowGeo.rotateX(-Math.PI / 2);
  B.glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({
    color: C_TAIL, transparent: true, opacity: GLOW_O,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  B.glow.visible = false;
  B.glow.frustumCulled = false;
  useLayer(B.glow, 'ally');
  scene.add(B.glow);

  return B;
}

// sim の state を描くだけ。計算はしない。
export function syncMagcan(B, sim, now) {
  if (B.lastNow < 0) { B.lastNow = now; B.dt = 0; }
  B.dt = Math.min(0.1, Math.max(0, now - B.lastNow));
  B.lastNow = now;

  // 取りの字 (S.itemTake) が新しくなった刻みを見る (t が上がり直す or id が替わる)。
  const it = sim.itemTake;
  let fresh = false;
  if (it != null) {
    if (it.id !== B.takeId || it.t > B.takeT) fresh = true;
    B.takeId = it.id;
    B.takeT = it.t;
  } else {
    B.takeId = null;
    B.takeT = -1;
  }
  if (fresh && it.id === 'magcan') B.t = 0;
  else B.t += B.dt;

  // 縮む輪 3 つ (0.12 秒ずつずれて 7 → 0.6 へ 0.5 秒)。
  const px = sim.player.x, pz = sim.player.z;
  for (let i = 0; i < 3; i++) {
    const p = (B.t - i * RING_GAP) / RING_T;
    const m = B.rings[i];
    if (p > 0 && p < 1) {
      m.visible = true;
      m.position.set(px, 0.08, pz);
      const u = m.material.uniforms;
      u.uR.value = RING_R0 + (RING_R1 - RING_R0) * p;
      u.uO.value = RING_O * (p > 0.85 ? (1 - p) / 0.15 : 1);
    } else {
      m.visible = false;
    }
  }

  // ねじの尾 (pull のねじの後ろに。多くても 160 本)。
  const sc = sim.screws;
  let n = 0, any = false;
  for (let i = 0; i < sc.length; i++) {
    const s = sc[i];
    if (!s.pull) continue;
    any = true;
    if (n >= TAIL_MAX) continue;
    const dx = s.x - px, dz = s.z - pz;
    const d = Math.hypot(dx, dz);
    if (d < 0.001) continue;
    // 後ろ = 主人公から遠ざかる向き (+y をその向きへ)。
    _dir.set(dx / d, 0, dz / d);
    _q.setFromUnitVectors(UP, _dir);
    const len = Math.min(1.4, Math.max(0.3, (s.pullV || 8) * 0.05));
    _p.set(s.x, TAIL_Y, s.z);
    _s.set(1, len, 1);
    _m.compose(_p, _q, _s);
    B.tails.setMatrixAt(n++, _m);
  }
  B.tails.count = n;
  B.tails.instanceMatrix.needsUpdate = true;

  // まん中の光 (飛んでいるねじが 1 個でもある間)。
  B.glow.visible = any;
  if (any) B.glow.position.set(px, LAYERS.ally.y + 0.003, pz);
}
