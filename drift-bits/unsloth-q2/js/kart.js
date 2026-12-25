// カートと乗り手の形 (オリジナル) と、コース上の物理。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 5 色の組み (ART)
export const PALETTE = {
  sora: '#4a9fd8', midori: '#4caf50', chairo: '#9a6a3f',
  shiro: '#f4eede', kin: '#e0a83c',
};

// 8 台: 色 + 帽子の形 + 形の細かな差 (I27) で見分ける。
// shape: len/wide = 車体の長さ・幅 / nose = 鼻の形 (round|flat|point)
//        wing = 後部ウイング / exhaust = マフラー本数 (1|2) / pod = 側部の形 (step|round)
export const KART_DEFS = [
  { name: 'きみ',    body: '#e0a83c', suit: '#9a6a3f', hat: 'cone',
    shape: { len: 1.00, wide: 1.00, nose: 'round', wing: false, exhaust: 2, pod: 'step' } },
  { name: 'しずく',  body: '#7ec3e8', suit: '#4a9fd8', hat: 'dome',
    shape: { len: 1.06, wide: 1.00, nose: 'flat',  wing: false, exhaust: 1, pod: 'round' } },
  { name: 'あおば',  body: '#4a9fd8', suit: '#f4eede', hat: 'ring',
    shape: { len: 1.00, wide: 1.08, nose: 'point', wing: true,  exhaust: 2, pod: 'step' } },
  { name: 'こんがり', body: '#9a6a3f', suit: '#f4eede', hat: 'disc',
    shape: { len: 0.94, wide: 1.00, nose: 'flat',  wing: false, exhaust: 1, pod: 'step' } },
  { name: 'わたぼう', body: '#f4eede', suit: '#79c477', hat: 'antenna',
    shape: { len: 1.04, wide: 1.00, nose: 'round', wing: false, exhaust: 2, pod: 'round' } },
  { name: 'こまめ',  body: '#79c477', suit: '#2f7d3c', hat: 'fin',
    shape: { len: 0.92, wide: 0.94, nose: 'point', wing: false, exhaust: 1, pod: 'step' } },
  { name: 'ほまれ',  body: '#2f7d3c', suit: '#e0a83c', hat: 'cone',
    shape: { len: 1.00, wide: 1.06, nose: 'flat',  wing: true,  exhaust: 2, pod: 'step' } },
  { name: 'かざみ',  body: '#f0cf7e', suit: '#4a9fd8', hat: 'twinfin',
    shape: { len: 1.08, wide: 1.00, nose: 'point', wing: false, exhaust: 1, pod: 'round' } },
];

const WHEEL_R = 0.28;

// ドリフトの加速 (I04): 段ごとの押し出しと実効最高速のおまけ。
// 段が上ほど強く・長く (長さは [0, 0.5, 0.9, 1.4] 秒・update で決める)。
const BOOST_PUSH = [0, 8, 10.5, 13]; // 加速中の押し出し (m/s²)
const BOOST_EFF = [0, 4, 5.5, 7];    // 加速中の実効最高速 (+m/s)

// 8 台で共有する材料 (draw call を増やさない)
// 材質ごとに roughness と metalness を変える (I22)。
// 金属 parts (コラム・パイプ・ハンドル・アンテナ棒) は METAL_MAT で、
// scene.environment (RoomEnvironment を PMREM した映り込み) を強く受けられるようにする。
const DARK_MAT = new THREE.MeshStandardMaterial({
  color: '#2b2b2b', roughness: 0.9, metalness: 0.0, envMapIntensity: 0.3, // タイヤ (ゴム)
});
const METAL_MAT = new THREE.MeshStandardMaterial({
  color: '#4a4e57', roughness: 0.3, metalness: 0.9, envMapIntensity: 1.2, // 金属 (鋼)
});
const SKIN_MAT = new THREE.MeshStandardMaterial({
  color: '#e8b98d', roughness: 0.65, metalness: 0.0, envMapIntensity: 0.5,
});
const ROD_MAT = new THREE.MeshStandardMaterial({
  color: '#cfd2d6', roughness: 0.35, metalness: 0.85, envMapIntensity: 1.0, // アンテナの棒 (金属)
});

// 形状に位置と向きを付けてからマージするための小道具 (非 index に揃える)
function put(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
  m.setPosition(x, y, z);
  g.applyMatrix4(m);
  return g;
}
const merge = list => mergeGeometries(list, false);

function buildHat(kind, mat) {
  let g;
  switch (kind) {
    case 'cone': {
      // 底を頭の真ん中より少し上へ (I27: 顔のパッチが見えるように)
      g = new THREE.ConeGeometry(0.22, 0.30, 12);
      g.translate(0, 0.07, 0);
      break;
    }
    case 'dome': g = new THREE.SphereGeometry(0.25, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2); break;
    case 'ring': {
      g = new THREE.TorusGeometry(0.19, 0.06, 8, 18);
      const m = new THREE.Mesh(g, mat);
      m.rotation.x = Math.PI / 2;
      return m;
    }
    case 'disc': g = new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14); break;
    case 'antenna': {
      const grp = new THREE.Group();
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), ROD_MAT);
      rod.position.y = 0.17;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), mat);
      ball.position.y = 0.38;
      grp.add(rod, ball);
      return grp;
    }
    case 'fin': g = new THREE.BoxGeometry(0.06, 0.3, 0.34); break;
    case 'twinfin': {
      const grp = new THREE.Group();
      for (const s of [1, -1]) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.22), mat);
        f.position.set(0, 0.12, 0.12 * s);
        f.rotation.x = 0.5 * s;
        grp.add(f);
      }
      return grp;
    }
    default: g = new THREE.SphereGeometry(0.2, 10, 8);
  }
  return new THREE.Mesh(g, mat);
}

// 顔の絵 (I27): 目の貼り (球の帽子状パッチに貼る)。通常は丸い目と笑み、
// つむじ風に当たった時はめまい (渦目の目 +波線の口) に切り替える。
function faceTexture(dizzy) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = '#2b2b2b';
  ctx.fillStyle = '#2b2b2b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  if (!dizzy) {
    for (const x of [38, 90]) { // 丸い目 (白いハイライト付き)
      ctx.beginPath(); ctx.arc(x, 52, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x + 3, 48, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2b2b2b';
    }
    ctx.beginPath(); // 小さな笑み
    ctx.arc(64, 76, 13, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  } else {
    for (const x of [38, 90]) { // 渦目の目
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 4.2; a += 0.14) {
        const r = 1.5 + a * 1.35;
        const px = x + Math.cos(a) * r, py = 52 + Math.sin(a) * r;
        if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.beginPath(); // 波線の口
    for (let i = 0; i <= 24; i++) {
      const x = 44 + i * 1.7, y = 86 + Math.sin(i * 0.85) * 4.5;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; // 球パッチの上面 (v=0) に画像の上来せるように
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const FACE_NORMAL = faceTexture(false);
export const FACE_DIZZY = faceTexture(true);

// 車輪 1 個の形 (軸は X 方向)。タイヤ + ハブ + 3 本のクランク (回っているのが見える)
function buildWheelGeo() {
  const parts = [
    put(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.24, 14), 0, 0, 0, 0, 0, Math.PI / 2),
    put(new THREE.CylinderGeometry(0.09, 0.09, 0.27, 10), 0, 0, 0, 0, 0, Math.PI / 2),
  ];
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const a = i * (Math.PI * 2 / 3) + (s > 0 ? 0 : Math.PI / 3);
      parts.push(put(new THREE.BoxGeometry(0.02, 0.17, 0.05),
        0.135 * s, 0.15 * Math.cos(a), 0.15 * Math.sin(a), a, 0, 0));
    }
  }
  return merge(parts);
}

// カート 1 台のメッシュを作る。group の原点は地面 (車体の中心下)。
// 同じ材料の部分は 1 つのメッシュにまとめて、draw call を増やさない。
export function buildKart(def) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group(); // 傾ける部分
  root.add(bodyGroup);

  // 車体 (I22): 金属の塗装。滑らかで映り込みが強い (RoomEnvironment + PMREM)
  const bodyMat = new THREE.MeshStandardMaterial({
    color: def.body, roughness: 0.28, metalness: 0.45, envMapIntensity: 1.1,
  });
  // スーツ (布): 映り込みを抑えてざらつかせる
  const suitMat = new THREE.MeshStandardMaterial({
    color: def.suit, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.35,
  });

  // --- 車体 (曲面と段): 底盘 + ノーズ + クーラー (曲がり) + 側段 + 後カバー + 後フェンダー ---
  // 8 台で形の細かな差 (I27): 長さ・幅・鼻の形・ウイング・マフラー本数・側部の形
  const sh = def.shape || {};
  const len = sh.len || 1, wide = sh.wide || 1;
  const nose = sh.nose || 'round', pod = sh.pod || 'step';
  const wing = !!sh.wing, exhaust = sh.exhaust == null ? 2 : sh.exhaust;
  const bodyParts = [
    put(new RoundedBoxGeometry(1.5 * wide, 0.34, 2.2 * len, 3, 0.12), 0, 0.42, 0), // 底盘
    put(new RoundedBoxGeometry(1.0, 0.22, 0.5, 3, 0.1), 0, 0.4, 1.25 * len),       // ノーズ
  ];
  if (nose === 'round') {
    bodyParts.push(put(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 12, 1, false, 0, Math.PI),
      0, 0.5, 1.0 * len, 0, 0, Math.PI / 2));                                      // 曲がったノーズクーラー
  } else if (nose === 'flat') {
    bodyParts.push(put(new THREE.BoxGeometry(1.1 * wide, 0.14, 0.5),
      0, 0.55, 1.02 * len, -0.12, 0, 0));                                           // 平たいノーズ
  } else {
    bodyParts.push(put(new THREE.ConeGeometry(0.2, 0.62, 10),
      0, 0.46, 1.3 * len, Math.PI / 2, 0, 0));                                      // とがったノーズ
  }
  for (const s of [1, -1]) { // 側部 (段か丸いポッド)
    if (pod === 'round') {
      bodyParts.push(put(new THREE.CylinderGeometry(0.09, 0.09, 1.4, 10), 0.8 * s, 0.33, 0, Math.PI / 2, 0, 0));
    } else {
      bodyParts.push(put(new RoundedBoxGeometry(0.18, 0.1, 1.4, 2, 0.04), 0.8 * s, 0.32, 0));
    }
  }
  bodyParts.push(put(new RoundedBoxGeometry(1.0, 0.32, 0.6, 2, 0.1), 0, 0.6, -0.95)); // 後のカバー
  if (wing) { // 後部ウイング (I27)
    bodyParts.push(put(new THREE.BoxGeometry(0.92, 0.05, 0.26), 0, 0.99, -1.1));
    for (const s of [1, -1]) {
      bodyParts.push(put(new THREE.BoxGeometry(0.05, 0.24, 0.14), 0.36 * s, 0.86, -1.1));
    }
  }
  for (const s of [1, -1]) { // 後輪の上のフェンダー (半円の弧)
    bodyParts.push(put(new THREE.TorusGeometry(0.34, 0.05, 8, 12, Math.PI),
      0.78 * s, WHEEL_R, -0.8, 0, Math.PI / 2, 0));
  }
  // 前のバンパー (I05・回 38): 曲がったバー + 2 本の支柱
  bodyParts.push(put(new THREE.TorusGeometry(0.42, 0.04, 6, 12, Math.PI),
    0, 0.30, 1.28 * len, Math.PI / 2, 0, 0));
  for (const s of [1, -1]) {
    bodyParts.push(put(new THREE.BoxGeometry(0.06, 0.10, 0.24), 0.35 * s, 0.30, 1.16 * len));
  }
  // 後のディフューザー (I05・回 38): 3 本のフィン
  for (const x of [-0.25, 0, 0.25]) {
    bodyParts.push(put(new THREE.BoxGeometry(0.04, 0.12, 0.28), x, 0.30, -1.22 * len));
  }
  // フットプレート (I05・回 38): 座席の前に小さな台。ブーツが載る
  bodyParts.push(put(new THREE.BoxGeometry(0.66, 0.05, 0.42), 0, 0.575, 0.18));
  const bodyMesh = new THREE.Mesh(merge(bodyParts), bodyMat);
  bodyGroup.add(bodyMesh);

  // --- 黒い装飾 (曲がり) : ステアリングコラム + マフラー (本数は 8 台で違う) ---
  const trimParts = [
    put(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), 0, 0.72, 0.32, -0.64, 0, 0),
  ];
  if (exhaust >= 1) trimParts.push(put(new THREE.CylinderGeometry(0.035, 0.045, 0.3, 8), 0.5, 0.45, -1.15, Math.PI / 2, 0, 0));
  if (exhaust >= 2) trimParts.push(put(new THREE.CylinderGeometry(0.035, 0.045, 0.3, 8), -0.5, 0.45, -1.15, Math.PI / 2, 0, 0));
  // マフラーの端 (I05・回 38): やや太いリング
  if (exhaust >= 1) trimParts.push(put(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), 0.5, 0.45, -1.33, Math.PI / 2, 0, 0));
  if (exhaust >= 2) trimParts.push(put(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), -0.5, 0.45, -1.33, Math.PI / 2, 0, 0));
  const trimMesh = new THREE.Mesh(merge(trimParts), METAL_MAT); // 金属の装飾 (I22)
  bodyGroup.add(trimMesh);

  // --- 座席 (クッション + 背もたれ・少し後ろに傾ける) ---
  const seatMesh = new THREE.Mesh(merge([
    put(new RoundedBoxGeometry(0.6, 0.14, 0.5, 2, 0.06), 0, 0.62, -0.55),
    put(new RoundedBoxGeometry(0.62, 0.55, 0.14, 2, 0.06), 0, 0.9, -0.82, -0.15, 0, 0),
    // ヘッドレスト (I05・回 38): 頭の下に小さなクッション
    put(new RoundedBoxGeometry(0.24, 0.20, 0.09, 2, 0.04), 0, 1.14, -0.84, -0.15, 0, 0),
    // サイドボルスター (I05・回 38): 座席の両脇
    put(new THREE.BoxGeometry(0.07, 0.16, 0.42), 0.29, 0.70, -0.55),
    put(new THREE.BoxGeometry(0.07, 0.16, 0.42), -0.29, 0.70, -0.55),
  ]), suitMat);
  bodyGroup.add(seatMesh);

  // --- ハンドル (コラム先に付き、切る時に回る) ---
  const swGroup = new THREE.Group();
  swGroup.position.set(0, 0.9, 0.19);
  swGroup.rotation.x = Math.atan2(-0.8, -0.6); // コラムの向きに合わせる
  const swParts = [
    put(new THREE.TorusGeometry(0.15, 0.028, 8, 16)),
    put(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8), 0, 0, 0, Math.PI / 2, 0, 0),
  ];
  for (let i = 0; i < 3; i++) {
    const a = i * (Math.PI * 2 / 3) + Math.PI / 2;
    swParts.push(put(new THREE.BoxGeometry(0.02, 0.13, 0.02),
      0.075 * Math.cos(a), 0.075 * Math.sin(a), 0, 0, 0, a - Math.PI / 2));
  }
  // グローブ (I05・回 38): リムの 3 時・9 時に。ハンドルと一緒に回る (切るのが読める)
  for (const s of [1, -1]) {
    swParts.push(put(new RoundedBoxGeometry(0.055, 0.05, 0.11, 2, 0.02), 0.155 * s, 0, 0.015));
  }
  const sw = new THREE.Mesh(merge(swParts), METAL_MAT); // ハンドルも金属 (I22)
  swGroup.add(sw);
  bodyGroup.add(swGroup);

  // --- 車輪 4 つ (前輪は pivot で切る) ---
  const wheelGeo = buildWheelGeo();
  const wheels = [];
  for (const [x, z] of [[0.78, 0.8], [-0.78, 0.8], [0.78, -0.8], [-0.78, -0.8]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, WHEEL_R, z);
    const w = new THREE.Mesh(wheelGeo, DARK_MAT);
    pivot.add(w);
    bodyGroup.add(pivot);
    wheels.push({ pivot, mesh: w, front: z > 0 });
  }

  // --- 乗り手 (腰を pivot にした group。傾けると体ごと傾く) ---
  const rider = new THREE.Group();
  rider.position.set(0, 0.62, -0.5);
  const suitParts = [
    put(new RoundedBoxGeometry(0.44, 0.5, 0.34, 2, 0.1), 0, 0.28, 0.02, 0.18, 0, 0), // 体 (前傾)
    put(new THREE.BoxGeometry(0.09, 0.09, 0.6), -0.2, 0.35, 0.37, 0.23, 0.1, 0),    // 左腕 (ハンドルまで)
  ];
  // 脚 (I05・回 38): 太腿は前へ・脛は下へ・ブーツはフットプレートの上
  for (const s of [1, -1]) {
    suitParts.push(put(new THREE.BoxGeometry(0.12, 0.12, 0.34), 0.13 * s, 0.08, 0.18, -0.36, 0, 0)); // 太腿
    suitParts.push(put(new THREE.BoxGeometry(0.10, 0.10, 0.30), 0.15 * s, 0.09, 0.46, 0.53, 0, 0));  // 脛
    suitParts.push(put(new RoundedBoxGeometry(0.11, 0.08, 0.18, 2, 0.03), 0.15 * s, 0.01, 0.66));    // ブーティー
  }
  const suitMesh = new THREE.Mesh(merge(suitParts), suitMat);
  // 右腕: 肩を pivot にした group (I27: 道具を使う時に手を上げる・振る)
  const armRPivot = new THREE.Group();
  armRPivot.position.set(0.2, 0.44, 0.08);
  const armRGeo = new THREE.BoxGeometry(0.09, 0.09, 0.58);
  armRGeo.translate(0, -0.03, 0.27); // 肩から前下へ伸びるようオフセット
  const armR = new THREE.Mesh(armRGeo, suitMat);
  armR.rotation.set(0.23, -0.1, 0); // 従来の右腕と同じ前下向き
  armRPivot.add(armR);
  rider.add(armRPivot);
  const head = new THREE.Mesh(merge([
    put(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8), 0, 0.56, 0.02), // 首
    put(new THREE.SphereGeometry(0.19, 14, 12), 0, 0.72, 0.02),          // 頭
  ]), SKIN_MAT);
  const hat = buildHat(def.hat, bodyMat);
  hat.position.set(0, 0.88, 0.02); // 頭の上 (head の子なので振り向きに付く)
  head.add(hat);
  // 顔 (I27): 目の絵を球の帽子状パッチで貼る。head の子なので振り向き・めまいに付く。
  // 材料は 1 台ずつ持つ (めまいの texture 切り替えが他の台に影響しないように)
  const face = new THREE.Mesh(
    new THREE.SphereGeometry(0.196, 12, 8, Math.PI / 2 - 0.85, 1.7, Math.PI / 2 - 0.4, 0.75),
    new THREE.MeshStandardMaterial({
      map: FACE_NORMAL, alphaTest: 0.35, roughness: 0.65, metalness: 0, envMapIntensity: 0.5,
    }));
  face.position.set(0, 0.72, 0.02); // 頭の球の中心 (表面よりわずかに大きい半径)
  head.add(face);
  rider.add(suitMesh, head);
  bodyGroup.add(rider);

  root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  // I28: 小さい部品は影を落とさない (顔のパッチと帽子の影は頭と体の影に隠れて
  // 見えない。影の draw call を減らす)
  face.castShadow = false;
  hat.traverse(o => { o.castShadow = false; });
  return { root, bodyGroup, wheels, rider, head, sw, armRPivot, face, bodyMesh, seatMesh, suitMesh };
}

// 追い越し検出 (I27): カートが他の台を抜いた瞬間を覚えておく (_lookBack)。
// main.js が head を後ろに振るのに使う。gaps は前コマの相対位置 (s の差・輪の上)。
export function updatePassLook(karts, track) {
  const L = track.length;
  const wrap = d => { d = ((d % L) + L) % L; return d > L / 2 ? d - L : d; };
  for (let i = 0; i < karts.length; i++) {
    const k = karts[i];
    if (!k._gaps || k._gaps.length !== karts.length) k._gaps = new Float32Array(karts.length);
    if (k.fallTimer > 0 || k.finished) { k._gaps.fill(0); continue; } // 落ち直し・ゴール後は見送る
    for (let j = 0; j < karts.length; j++) {
      if (i === j) continue;
      const o = karts[j];
      const gap = wrap(o.s - k.s); // >0 = o が自分の前
      const prev = k._gaps[j];
      // o が前にいた (gap>0) のが、今自分の前に出た (gap<-0.5) → 抜いた
      if (prev > 0.5 && gap < -0.5 && Math.abs(gap) < 30 &&
          o.fallTimer <= 0 && !o.finished && k.speed > 1) {
        k._lookBack = 1.1;
        k._lookSide = (o.lateral - k.lateral) >= 0 ? 1 : -1;
        k._passJust = true;   // 抜いた (I32)
        o._passedJust = true; // 抜かれた (I32)
      }
      k._gaps[j] = gap;
    }
  }
}

// カート 1 台の物理 (コース座標: s = 進行距離, lateral = 路肩からの横ずれ)
export class Kart {
  // ゴム紐 (I29) の全体スイッチ (テストで comparison 用に off にできる)
  static rubberBand = true;

  constructor(def, track, isPlayer, skill = 1.0) {
    this.def = def;
    this.track = track;
    this.isPlayer = isPlayer;
    this.skill = skill;
    this.maxSpeed = 23 * (0.92 + 0.08 * skill);
    // ボットの性格 (上手さと少しずらす): ラインへ寄る度合いと、抜き去る気性
    const rnd = () => Math.random() - 0.5;
    const clamp01 = v => Math.max(0, Math.min(1, v));
    this.line = clamp01(0.35 + 0.6 * skill + rnd() * 0.15);
    this.passAggr = clamp01(0.25 + 3.75 * (skill - 0.8) + rnd() * 0.25);
    // 曲がりの個性 (I07 深化・回 40): 曲がりをどれだけ強く寄せて曲げられるか (横G) と、
    // どれだけ先まで見通せるか。上手さにベースして、それぞれランダムでずらす。
    this.corner = clamp01(0.2 + 0.8 * skill + rnd() * 0.25);
    this.lookBase = 7 + 6 * skill;
    this.reset(0, 0);
    this.lapPhase = Math.random() * Math.PI * 2;
    this.laneAmp = 1.2 + Math.random() * 1.6;
    this.laneFreq = 0.008 + Math.random() * 0.008;
    this.noiseSeed = Math.random() * 100;
  }

  reset(s, lateral) {
    this.s = s;
    this.lateral = lateral;
    this.latVel = 0;
    this.speed = 0;
    this.steer = 0;
    this.grade = 0;      // 今の地点の坂の傾き (正 = 上り)
    this.gradeSm = 0;    // 傾きの平滑値 (坂の切り替わりのガタつきを抑える・I03)
    this.offroad = false; // 路肩の外 (草) にいるか
    this.drifting = false;
    this.braking = false; // ブレーキを踏んでいるか (I05・回 38: 車体の前傾)
    this.driftTime = 0;   // 滑っている時間 (秒)
    this.driftStage = 0;  // 火花の段 (1〜3・滑っていない間 0)
    this.boostTimer = 0;  // ドリフト離した時の加速の残り秒数
    this.boostStage = 0;  // 直近の加速の段
    this.boosts = 0;      // ドリフト加速の数
    this.boostJustGranted = false; // 今コマに加速 granted を受け取ったか (main が消す)
    this.driftStageJust = false;   // 今コマに段が上がったか (main が光を放って消す)
    // 始まりの加速 (I23): カウントの「1」の間にアクセルを押すと GO で短加速。
    // 早すぎると空回り (1 秒間、アクセルの効き方が 1/4 になる)。
    this.launchArmed = null;   // 'ok' | 'fail' | null (GO の直前に main が決める)
    this.wheelspinTimer = 0;   // 空回りの残り秒数
    // 道具 (I06)
    this.item = null;        // 持っている道具 (null = 無し)
    this.itemDelay = 0;      // ボットが道具を使うまでの待ち (秒)
    this.itemHold = 0;       // ボットが道具を持ち始めた時間 (I07: 取りすぎない)
    this.sailTimer = 0;      // 追い風の帆の残り秒数
    this.spinTimer = 0;      // つむじ風で回っている残り秒数
    this.spinDur = 0.9;      // 1 回転にかかる時間
    this.slowTimer = 0;      // 綿毛で最高速が下がる残り秒数
    this.shieldTimer = 0;    // 風見の盾の残り秒数
    this.lap = 1;
    this.cpJust = false; // 区切りの跨ぎフラグ (I11 深化)
    this.finished = false;
    this.finishTime = 0;
    this.fallTimer = 0;
    this.falls = 0;
    // 落ち直し (I14): 少し上から下ろす着地と、水しぶきの判定
    this.dropY = 0;          // 着地の高さ (0 = 地面)
    this.dropVel = 0;
    this._landed = false;    // 着地したコマ (main が土煙を出す)
    this._fallWater = false; // 川に落ちたか (I14: 水しぶき用)
    this._restart = false;   // R による走り直しか (I14)
    this.recoverTimer = 0;   // 道具に当たった後の立て直し (I07・秒)
    // 追い越しの約束 (I07 深化・回 40): 一度決めた側は抜くまで揺れない。
    // 真後ろで待ちすぎたら ( _waitTimer ) 無理やりに抜ける。
    this._passSide = 0;      // 約束した側 (+1 右 / -1 左 / 0 なし)
    this._passTimer = 0;     // 約束の残り秒数
    this._waitTimer = 0;     // 前のカートの真後ろで待った時間 (秒)
    this._rubber = 1;        // ゴム紐の倍率 (I29・1 = 変化なし)
    // 乗り手の動き (I27)
    this.gestureTimer = 0;   // 道具を使う時の手振り (秒)
    this._lookBack = 0;      // 抜いた後の振り向き (秒)
    this._lookSide = 1;      // 振り向く側 (+1/-1)
    this._passJust = false;  // このコマに抜いた (I32: 知らせ用・1 コマで消す)
    this._passedJust = false;// このコマに抜かれた (I32: 知らせ用・1 コマで消す)
    this._gaps = null;       // 他カートとの相対位置 (前コマ・追い越し検出用)
    this.progress = 0;
    // 区切り (I11): 16 か所を順にまたいでものだけ数える。
    // cpCount = 正方向の跨ぎの純数 (逆走で跨ぐと減る・0 未満にもなりうる)。
    // lastCpS = 数えた最後の区切りの s。次の区切りは (cpCount+1) % numCp で決まる。
    this.numCp = this.track.numCheckpoints || 16;
    this.cpCount = 0;
    this.lastCpS = 0;
    this.cpJust = false; // このコマに区切りをまたいだ (I11 深化・main が音を出して消す)
    this.yaw = 0;
    this.pos = new THREE.Vector3();
    this.place();
  }

  // 周の表示 (1〜3)。cpCount から決める (逆走では戻らないが、跨ぎの純数として下がる)
  _updateLap() {
    this.lap = Math.max(1, Math.min(3, Math.floor(this.cpCount / this.numCp) + 1));
  }

  // 区切りの跨ぎ判定 (I11): prevS -> curS の移動から、
  // 「順方向に次の区切り (cpCount+1)%numCp を跨いだか」だけを数える。
  // 逆走 (curS < prevS) では跨いだ 1 つ手前の区切りを取り消す。
  // 近道はコース座標上存在しないが、順不同の跨ぎも数えないので成立しない。
  _crossCheckpoints(prevS, curS, raceTime) {
    const T = this.track, L = T.length;
    const seg = L / this.numCp;
    const mod = v => ((v % L) + L) % L;
    let d = curS - prevS;
    if (d > L / 2) d -= L;        // 正方向の折り返し (0 を跨いで L 側へ)
    else if (d < -L / 2) d += L;  // 逆走の折り返し (0 の手前でバックして L 側へ)
    if (Math.abs(d) < 1e-9) return;
    const n = this.numCp;
    if (d > 0) {
      const k = (this.cpCount + 1) % n; // 次の区切り (番号は numCp でラップ)
      const off = mod(k * seg - prevS);
      if (off >= 0 && off <= d) {
        this.cpCount++;
        this.lastCpS = k * seg;
        this.cpJust = true; // またいだコマ (I11 深化: 順位の刻みを audible にする)
        if (k === 0 && this.cpCount >= n * 3) {
          // 3 周目のゴール: ゴールは最初の跨ぎだけ記録する (上書き防止)
          if (!this.finished) {
            this.finished = true;
            this.finishTime = raceTime;
          }
        }
        this._updateLap();
      }
    } else {
      const j = ((this.cpCount % n) + n) % n; // 直前に跨いだ区切り (バックして越えたら取り消す)
      const off = mod(prevS - j * seg);
      if (off >= 0 && off <= -d) {
        this.cpCount--;
        this.lastCpS = ((j - 1 + n) % n) * seg; // 取り消しの後は 1 つ手前が「最後の区切り」
        this._updateLap();
      }
    }
  }

  place() {
    const f = this.track.frameAt(this.s);
    this.pos.copy(f.p).addScaledVector(f.right, this.lateral);
    // つむじ風で当たっている間は、その場で 1 回転する
    const spin = this.spinTimer > 0
      ? (1 - this.spinTimer / this.spinDur) * Math.PI * 2 : 0;
    this.yaw = f.yaw + this.steer * 0.3 + spin;
  }

  // 始まりの加速 (I23): GO の直前に「押したタイミング」を渡す。
  // armLaunch は最初のものだけ採用 (二重に_ARM しない)。
  armLaunch(mode) {
    if (this.launchArmed === null) this.launchArmed = mode;
  }

  // GO の瞬間に決定を反映する。ok = 短加速 (ドリフト加速と同じ押し出し・
  // boosts は増やさない)。fail = 空回り (1 秒間アクセルが弱まる)。
  applyLaunch() {
    if (this.launchArmed === 'ok') {
      this.boostTimer = 0.7;
      this.boostStage = 1;
      this.boostJustGranted = true;
    } else if (this.launchArmed === 'fail') {
      this.wheelspinTimer = 1.0;
    }
    this.launchArmed = null;
  }

  // 道具が当たったか: 盾 (風見の盾) があれば 1 回はね返して盾を消す。
  // true = はね返された (効果は起きない)
  shieldBlocks() {
    if (this.shieldTimer > 0) { this.shieldTimer = 0; return true; }
    return false;
  }

  fall() {
    this.falls++;
    this._respawn(false);
  }

  // R での走り直し (I14): 落ちた事には数えない。動けない間は効かない。
  restart() {
    if (this.fallTimer > 0 || this.finished) return false;
    this._respawn(true);
    return true;
  }

  // 最後の区切りの地点から走り直す (I11・I14)。byRestart は R からの時。
  _respawn(byRestart) {
    this.fallTimer = 2.0;
    this._fallPos = this.pos.clone(); // 落ちた地点の粒 (I12・I14) のために覚えておく
    this._fallWater = !!(this.track.river && this.track.river.isRiver(this.s, this.lateral));
    this._restart = !!byRestart;
    this.drifting = false; // 落ちている間は滑っていない
    this.driftTime = 0;
    this.driftStage = 0;
    this.driftStageJust = false;
    this.boostTimer = 0;
    this.wheelspinTimer = 0; // 空回りも止まる (I23)
    this.spinTimer = 0; // 落ちている間は回らない
    this.sailTimer = 0;
    this.recoverTimer = 0; // 落ち直しは立て直しと別物
    this._gaps = null;   // 位置が変わったので追い越し検出のリセット (I27)
    // 最後に通った (数えた) 区切りの地点から走り直す (I11)
    this.s = this.lastCpS + 0.5;
    this.lateral = 0;
    this.latVel = 0;
    this.speed = 0;
    this.place();
  }

  // input: { accel, brake, steer, drift } (ボットは AI が作る)
  update(dt, input, raceTime) {
    this.cpJust = false; // 跨ぎフラグは毎コマリセット (跨いだコマだけ立つ・I11 深化)
    if (this.fallTimer > 0) {
      this.fallTimer -= dt;
      if (this.fallTimer <= 0) {
        this.fallTimer = 0;
        // 少し上から下ろす (I14): 見えた瞬間から地面まで落とす
        this.dropY = 2.6;
        this.dropVel = 0;
      }
      return;
    }
    // 落ち直しの着地 (I14): 上から下ろして着地する
    if (this.dropY > 0) {
      this.dropVel -= 22 * dt;
      this.dropY += this.dropVel * dt;
      if (this.dropY <= 0) {
        this.dropY = 0;
        this.dropVel = 0;
        this._landed = true;
      }
    }
    const T = this.track;
    const hw = T.halfWidth;

    // 路面の状態: 坂の傾きと、路肩の外 (草) か
    this.grade = T.gradeAt(this.s);
    // 傾きを平滑する (I03): サンプル境界でのガタつきを抑え、坂の力と車体の傾きがなめらか
    this.gradeSm += (this.grade - this.gradeSm) * Math.min(1, dt * 5);
    this.offroad = Math.abs(this.lateral) > hw + 0.7;

    // 縦: トルクカーブ (I03)。低速で強く (立ち上がりのキレ)、中速からゆるく抜ける。
    // a = 18 - 3.5sf - 6sf²: 発進 18 → 中速 14.8 → 最高速 8.5 m/s²
    const sf = Math.min(1, Math.max(0, this.speed / this.maxSpeed));
    if (input.accel) {
      let a = 18 - 3.5 * sf - 6 * sf * sf;
      // 坂 (I03): 上りは实効的に重い (アクセルの効き方が下がる)・下りは少し軽くなる
      a *= 1 - (this.gradeSm > 0 ? 8 : 4) * this.gradeSm;
      // 草 (I03): エンジンが唸を失う (アクセルの効き方 60%)
      if (this.offroad) a *= 0.6;
      // 空回り (I23): 早すぎた発進の 1 秒間はアクセルの効き方が 1/4
      if (this.wheelspinTimer > 0) a *= 0.25;
      this.speed += a * dt;
    }
    else if (input.brake) this.speed -= (20 + 14 * sf) * dt; // ブレーキは速いほど強く (I03)
    else {
      // 惰行: 比例抵抗 + 転がりの定抵抗 (I03)。ゆっくり流れるまま止まる。
      this.speed -= this.speed * 0.6 * dt;
      if (Math.abs(this.speed) > 0.01) {
        this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 0.9 * dt);
      }
    }

    this.braking = !!input.brake; // 車体の前傾 (I05・回 38) のために覚える

    // 坂: 上りは減速、下りは加速 (傾きに比例・平滑値でなめらかに)
    this.speed -= 20 * this.gradeSm * dt;

    // 草 (路肩の外): 強い抵抗で遅くなる
    if (this.offroad) this.speed -= this.speed * 1.7 * dt;

    if (this.speed < -6) this.speed = -6;

    // 実効最高速: 上りは下がり、下りは少し上がる (草では大きく下がる)。
    // 一気に切らず、超過分を慢慢と引いて戻す (手応えを柔らかく)。
    let effMax = this.maxSpeed * (1 - Math.max(0, this.gradeSm) * 2.5)
      + (this.gradeSm < 0 ? Math.min(6, -this.gradeSm * 110) : 0);
    if (this.boostTimer > 0) effMax += BOOST_EFF[this.boostStage] || 0; // 加速中は段ごとに速く走れる
    if (this.sailTimer > 0) effMax += 4;  // 帆を立てている間だけ速く走れる
    if (this.slowTimer > 0) effMax *= 0.6; // 綿毛にあたると最高速が下がる
    if (this.offroad) effMax *= 0.55;
    effMax = Math.min(effMax, this.maxSpeed + 8);
    if (this.speed > effMax) this.speed = Math.max(effMax, this.speed - 12 * dt);

    // 操舵 (滑らかな入力)。速いほど曲がりが緩くなる。
    const target = Math.max(-1, Math.min(1, input.steer));
    this.steer += (target - this.steer) * Math.min(1, dt * 8);

    const wasDrifting = this.drifting;
    this.drifting = !!(input.drift && Math.abs(this.steer) > 0.25 && this.speed > 8);
    if (this.drifting) {
      this.driftTime += dt;
      // 滑った時間で火花が 3 段に変わる。上がったコマはフラグを立てる (main が光を放つ)
      const prevStage = this.driftStage;
      this.driftStage = this.driftTime >= 2.0 ? 3 : this.driftTime >= 0.8 ? 2 : 1;
      if (this.driftStage > prevStage) this.driftStageJust = true;
      // 滑ると速さを失う (見返しが加速): 切り込むほど擦れる。
      // 失った速さは離した時の段に合わせた加速で取り戻す (リスクと見返り)。
      this.speed -= this.speed * 0.20 * Math.abs(this.steer) * dt;
    } else {
      // 離すと段に合わせた短い加速 (段が上ほど長い)
      if (wasDrifting && this.driftTime >= 0.5) {
        this.boostStage = this.driftTime >= 2.0 ? 3 : this.driftTime >= 0.8 ? 2 : 1;
        this.boostTimer = [0, 0.5, 0.9, 1.4][this.boostStage];
        this.boosts++;
        this.boostJustGranted = true;
      }
      this.driftTime = 0;
      this.driftStage = 0;
    }
    if (this.boostTimer > 0) {
      this.boostTimer -= dt;
      this.speed += (BOOST_PUSH[this.boostStage] || 8) * dt; // 短いが確かな押し出し (段が上ほど強い)
    }
    if (this.wheelspinTimer > 0) this.wheelspinTimer -= dt; // 空回り (I23)
    // 道具の時間切れ (I06) と立て直し (I07)
    if (this.recoverTimer > 0) this.recoverTimer -= dt;
    if (this.sailTimer > 0) { this.sailTimer -= dt; this.speed += 7 * dt; } // 帆: 押し出される
    if (this.spinTimer > 0) this.spinTimer -= dt;
    if (this.slowTimer > 0) this.slowTimer -= dt;
    if (this.shieldTimer > 0) this.shieldTimer -= dt;
    const grip = this.drifting ? 1.9 : 1.0;
    // 止まりかけはほぼ切れ、中速で一番切りやすく、速いほど緩くする。
    // ブレーキ中に曲げると荷重が前に乗って切りやすい (I03: トレーラーブライキングの手応え)。
    const brakeBias = (input.brake && Math.abs(this.steer) > 0.2) ? 1.12 : 1;
    const steerRate = (3.5 + 7.5 * (1 - sf)) * Math.min(1, sf * 4 + 0.15) * brakeBias;
    this.latVel += this.steer * steerRate * grip * dt;
    // 草はぐにゃぐにゃして横滑りが収まりにくい
    this.latVel *= Math.exp(-dt * (this.drifting ? 1.5 : (this.offroad ? 9 : 7)));
    this.lateral += this.latVel * dt;

    // 進行 (区切り 16 か所を順にまたいでものだけ数える: 逆走・引き返しは計上しない)
    const prev = this.s;
    this.s += this.speed * dt;
    if (this.s >= T.length) this.s -= T.length;
    if (this.s < 0) this.s += T.length;
    this._crossCheckpoints(prev, this.s, raceTime);
    // 順位用の進み量: 跨いだ区切りの数 × 区間長 + 最後の区切りからの距離
    const seg = T.length / this.numCp;
    let delta = this.s - this.lastCpS;
    if (delta > T.length / 2) delta -= T.length;
    else if (delta < -T.length / 2) delta += T.length;
    this.progress = this.cpCount * seg + delta;

    // はみ出し → 落ちる (草の路肩を越えると落ちる)
    if (Math.abs(this.lateral) > hw + 2.2) this.fall();

    this.place();
  }

  // ボット AI (I07): レーシングライン (曲がりの内側を取る)・前のカートを抜く・
  // 当たったら立て直す。上手さ (skill) と性格 (line / passAggr) で動きを変える。
  aiInput(dt, raceTime, allKarts) {
    const T = this.track;
    const hw = T.halfWidth;
    const L = T.length;
    const wrapDelta = d => { d = ((d % L) + L) % L; return d > L / 2 ? d - L : d; };
    const clamp1 = v => Math.max(-1, Math.min(1, v));

    // 当たった後の立て直し: 中心へ戻ってアクセル全開 (回転・減速の後)
    if (this.recoverTimer > 0) {
      return {
        accel: true, brake: false,
        steer: clamp1(-this.lateral * 0.6 - this.latVel * 0.5),
        drift: false,
      };
    }

    // --- レーシングライン: 前方の一番曲がりのキツい所へ、内側 (エイペックス) を狙う ---
    // 上手いほど先まで見通す (lookBase・回 40)。サンプリングも 5 点 (従来 3 点) で細かく。
    const look = Math.min(40, this.lookBase + this.speed * 0.9);
    let kMax = 0, kOff = 0;
    for (const f of [0.2, 0.4, 0.6, 0.8, 1.0]) {
      const k = T.curvatureAt(this.s + look * f);
      if (Math.abs(k) > Math.abs(kMax)) { kMax = k; kOff = look * f; }
    }
    let targetLat;
    const sharp = Math.abs(kMax);
    if (sharp > 0.004) {
      // 内側は insideAt の符号側。ラインへ寄る度合い (line) が高いほど端まで寄る
      const inside = T.insideAt(this.s + kOff);
      const apex = (hw - 1.2) * Math.min(1, sharp / 0.016) * (0.45 + 0.55 * this.line);
      targetLat = inside * apex;
      // 出口 (I07 深化・回 40): 曲がり先が緩んできたら、外へ広げて戻る (drive-out)。
      // エイペックスまで内側に寄って、出口で外へ — コースを抜けるラインの形。
      const kAfter = Math.abs(T.curvatureAt(this.s + kOff + 14));
      if (kAfter < sharp * 0.45) {
        const t = Math.min(1, 1 - kAfter / (sharp * 0.45));
        targetLat += -inside * (hw - 1.4) * 0.45 * t;
      }
    } else {
      // 直線: 车道を少しゆらぎながら走る (従来どおり)
      targetLat = Math.sin(this.s * this.laneFreq + this.lapPhase) * this.laneAmp;
    }

    // --- 前のカートを抜く: 近いなら空いている側へ、近すぎたら一拍引く ---
    let block = null;
    for (const o of allKarts) {
      if (o === this || o.fallTimer > 0 || o.finished) continue;
      const ds = wrapDelta(o.s - this.s);
      if (ds > 0.5 && ds < 11 && Math.abs(o.lateral - this.lateral) < 2.1) {
        if (!block || ds < block.ds) block = { o, ds };
      }
    }
    // 約束 (I07 深化・回 40): 一度決めた側は 2.2 秒間そのまま (前後に揺れない)。
    // 真後ろで待ちすぎたら (2.4 秒) 無理やりに抜ける気性 (passAggr) を出す。
    let slow = false;
    if (block) {
      const o = block.o;
      const committed = this._passSide !== 0 && this._passTimer > 0;
      if (block.ds < 6 || this.passAggr > 0.45 || committed) {
        if (!committed) {
          const side = o.lateral <= 0 ? 1 : -1; // 前の台が左なら右へ
          this._passSide = side;
          this._passTimer = 2.2;
        }
        let passLat = o.lateral + this._passSide * 2.4;
        if (Math.abs(passLat) > hw - 1.2) passLat = o.lateral - this._passSide * 2.4;
        passLat = Math.max(-(hw - 1.2), Math.min(hw - 1.2, passLat));
        if (block.ds < 9) targetLat = passLat;
        // 真後ろで近すぎれば突っ込まない: 前の台の速さに合わせて待つ
        if (block.ds < 4.5 && Math.abs(o.lateral - this.lateral) < 1.3 &&
            this.speed > o.speed) {
          slow = true;
          this._waitTimer += dt;
        }
      }
    } else {
      this._passSide = 0;
      this._passTimer = 0;
      this._waitTimer = 0;
    }
    if (this._passTimer > 0) {
      this._passTimer -= dt;
      if (this._passTimer <= 0) this._passSide = 0; // 約束が尽きたら次に取り直す
    }
    // 待ちすぎの無理やり抜き (I07 深化・回 40): 何秒でも后についているだけでは終わらない
    if (slow && this._waitTimer > 2.4 && this.passAggr > 0.3) slow = false;

    // --- 操舵: 目標ラインへ追従 (端にいる時は中心へ) ---
    let steer = (targetLat - this.lateral) * 0.5 - this.latVel * 0.4;
    if (Math.abs(this.lateral) > hw - 1.6) {
      steer = -Math.sign(this.lateral) * 1.2;
    }
    steer = clamp1(steer);

    // --- 速さ: 曲がりでは落とす ---
    // 上手いほどゆらぎが少ない (I07 深化・回 40)
    const wobble = 1 + 0.055 * (1.05 - this.skill) * Math.sin(raceTime * 0.7 + this.noiseSeed);
    let targetSpeed = this.maxSpeed * this.skill * wobble;

    // --- ゴム紐 (I29): 大きく離れたボットは少し速く・先頭のボットは少し遅く ---
    // 差は progress (m) で測る。デッドゾーン (25 m・最後の周は 15 m) を
    // 超えてから掛けるので、近い距離ではそのままの速さで走れる。
    // 最後の周はバンドを強めて競り合いにする (上限もデッドゾーンも狭く)。
    // 曲がりの速度上限 (次の行) の前挂けるので、曲がりで暴れて落ちない。
    let rubber = 1;
    const player = allKarts.find(k => k.isPlayer);
    if (Kart.rubberBand !== false && player && player !== this && !player.finished) {
      const gap = player.progress - this.progress; // 正 = ボットがプレイヤーより後ろ
      const finalLap = this.lap >= 3;
      const dead = finalLap ? 15 : 25;
      if (gap > dead) {
        // 離されすぎ: 少し速く (最後の周は少し强く)
        const cap = finalLap ? 0.14 : 0.10;
        rubber = 1 + Math.min(cap, (gap - dead) * 0.0025);
      } else if (gap < -dead) {
        // 先行されすぎ: 少し遅く (最後の周は少し弱く)
        const cap = finalLap ? 0.10 : 0.07;
        rubber = 1 - Math.min(cap, (-gap - dead) * 0.002);
      }
    }
    this._rubber = rubber;
    targetSpeed *= rubber;

    // 曲がりの速度上限 (I07 深化・回 40): ブレーキ距離を走査して、一番キツい曲がり
    // に「間に合うように」ブレーキを掛ける。v = √(aLat/k + 2×aBrake×距離) は、
    // その地点でこの速さなら aBrake で止められるという物理の形 (1 点サンプリングではない)。
    // 曲がりを強く寄せられる度合い (corner) はボットごとに違う (上手さ + ランダム)。
    const aLat = 6.5 + 6 * this.corner;
    const aBrake = 16; // ブレーキ減速の控えめな値 (実際は 20+14sf)
    const brakeDist = Math.max(12, this.speed * this.speed / (2 * aBrake));
    let vLimit = targetSpeed;
    for (let off = 6; off <= brakeDist; off += 5) {
      const k = Math.abs(T.curvatureAt(this.s + off));
      if (k > 1e-4) {
        const v = Math.sqrt(aLat / k + 2 * aBrake * off);
        if (v < vLimit) vLimit = v;
      }
    }
    targetSpeed = Math.min(targetSpeed, vLimit);

    const accel = slow ? this.speed < block.o.speed
      : this.speed < targetSpeed;
    const brake = slow ? this.speed > block.o.speed + 2.5
      : this.speed > targetSpeed * 1.15;
    return { accel, brake, steer, drift: false };
  }
}