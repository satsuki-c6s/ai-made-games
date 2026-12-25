// 世界: 昼の空・明かり・地面・果樹の並び・柵・草の房・風車・山・雲 (第 9 回)
// 景色は draw call を気にしてまとめる: 山は 1 メッシュ・風車は 1 基 2 メッシュ・
// 果樹/柵の柱/草の房/雲は InstancedMesh・柵の横木は 1 メッシュに融合。
// 第 27 回 (I25): 空と遠景 — 空の canvas (時間の色合い・雲の層)・山の重なり 3 段・
// 地面を流れる雲の影・鳥の群れ。霧の色は空の地平に合わせる。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TRACK_WIDTH } from './track.js';

// 風車の置き場 [x, z, 向き, 羽根の速さ]。果樹の列はここを避けて植える。
const MILL_SPOTS = [
  [-280, 190, 0.6, 0.9],
  [260, 230, 2.4, 0.7],
  [40, -280, 4.2, 1.1],
  [-330, -140, 1.6, 0.8],
  [330, 60, 3.4, 1.0],
];

// 第 27 回 (I25): 空を canvas で描き直す — 「時間の色合い」(昼・太陽側の暖色) と
// 「雲の層」(高い巻雲の筋 + 中層の積雲) を重ねる。太陽の向き (SUN_OFF = 95,115,62)
// と一致する位置に光のだだみ を置く: 球の uv は x = phi/2π・y は天頂が canvas 上端。
// phi = atan2(62, -95) ≈ 2.563 rad → x ≈ 835。高度 44.6° → y ≈ 254。
const SUN_GLOW_X = 835, SUN_GLOW_Y = 254;

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 1024;
  const g = c.getContext('2d');
  // 時間の色合い: 昼。天頂の青を少し深く、地平は霞がかった白 (霧の色と合わせる)
  const grad = g.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0, '#2a67bd');    // 天頂の青 (従来より一段深く)
  grad.addColorStop(0.42, '#6fabde');
  grad.addColorStop(0.68, '#bcd9ec');
  grad.addColorStop(0.86, '#e2ecf3'); // 地平に近づく白 (fog の色)
  grad.addColorStop(1, '#eaf1f5');
  g.fillStyle = grad;
  g.fillRect(0, 0, 2048, 1024);

  // 太陽側の暖色の光のだだみ (SUN_OFF の方角・高度に合わせる)
  const glow = g.createRadialGradient(SUN_GLOW_X, SUN_GLOW_Y, 20, SUN_GLOW_X, SUN_GLOW_Y, 330);
  glow.addColorStop(0, 'rgba(255,246,216,0.62)');
  glow.addColorStop(0.35, 'rgba(255,240,205,0.28)');
  glow.addColorStop(1, 'rgba(255,240,205,0)');
  g.fillStyle = glow;
  g.fillRect(SUN_GLOW_X - 340, SUN_GLOW_Y - 340, 680, 680);
  const core = g.createRadialGradient(SUN_GLOW_X, SUN_GLOW_Y, 4, SUN_GLOW_X, SUN_GLOW_Y, 95);
  core.addColorStop(0, 'rgba(255,252,240,0.85)');
  core.addColorStop(1, 'rgba(255,252,240,0)');
  g.fillStyle = core;
  g.fillRect(SUN_GLOW_X - 100, SUN_GLOW_Y - 100, 200, 200);

  // 雲の層 1: 高い巻雲 — 天顶に薄い横筋 (横に長い楕円をいくつも)
  for (let i = 0; i < 16; i++) {
    const cx = Math.random() * 2048;
    const cy = 60 + Math.random() * 200;
    const rx = 130 + Math.random() * 220;
    const ry = 5 + Math.random() * 10;
    const a = 0.10 + Math.random() * 0.14;
    g.save();
    g.translate(cx, cy);
    g.scale(1, ry / rx);
    const rg = g.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    rg.addColorStop(0, `rgba(250,252,252,${a})`);
    rg.addColorStop(0.7, `rgba(248,251,252,${a * 0.5})`);
    rg.addColorStop(1, 'rgba(248,251,252,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(0, 0, rx, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // 雲の層 2: 中層の積雲 — やわらかい円の束 (canvas の y が小さいほど頭上)
  const puff = (x, y, r, a) => {
    const rg = g.createRadialGradient(x, y, r * 0.15, x, y, r);
    rg.addColorStop(0, `rgba(252,252,250,${a})`);
    rg.addColorStop(0.65, `rgba(247,250,252,${a * 0.5})`);
    rg.addColorStop(1, 'rgba(247,250,252,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < 26; i++) {
    const cx = Math.random() * 2048;
    const cy = 210 + Math.random() * 230;
    const n = 5 + Math.floor(Math.random() * 6);
    const base = 24 + Math.random() * 38;
    for (let k = 0; k < n; k++) {
      const ox = (k - n / 2) * base * (0.7 + Math.random() * 0.5);
      const oy = Math.sin(k * 1.7 + i) * base * 0.3 - Math.random() * base * 0.35;
      puff(cx + ox, cy + oy, base * (0.7 + Math.random() * 0.7), 0.45 + Math.random() * 0.3);
    }
  }
  // 地平ぎみの霞 (天球の赤道より上だけ)
  const haze = g.createLinearGradient(0, 380, 0, 512);
  haze.addColorStop(0, 'rgba(230,238,244,0)');
  haze.addColorStop(1, 'rgba(230,238,244,0.85)');
  g.fillStyle = haze;
  g.fillRect(0, 380, 2048, 132);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function grassTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#5f9e46';
  g.fillRect(0, 0, 512, 512);
  // 刈り取りの筋 (明暗の帯。タイル 33 m の中に 8 本 → 約 4 m ごと)
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(20,40,10,0.05)';
    g.fillRect(i * 64, 0, 64, 512);
  }
  for (let i = 0; i < 90; i++) { // 暗い斑
    g.fillStyle = `rgba(58,110,44,${0.12 + Math.random() * 0.18})`;
    g.beginPath();
    g.ellipse(Math.random() * 512, Math.random() * 512, 20 + Math.random() * 60, 14 + Math.random() * 40, Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // むら (第 24 回 / I22): 大きな淡暗の斑を radial グラデで重ねる。
  // 刈り取りの筋とは別の、草原が「均一でない草」として読めるむら。
  for (let i = 0; i < 30; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 45 + Math.random() * 95;
    const bright = Math.random() < 0.5;
    const rg = g.createRadialGradient(x, y, r * 0.15, x, y, r);
    rg.addColorStop(0, bright ? 'rgba(158,206,96,0.17)' : 'rgba(38,82,30,0.17)');
    rg.addColorStop(1, bright ? 'rgba(158,206,96,0)' : 'rgba(38,82,30,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 3200; i++) { // 草の粒
    const v = Math.random();
    g.fillStyle = v < 0.5 ? 'rgba(120,180,80,0.5)' : 'rgba(70,130,50,0.5)';
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 3);
  }
  // 粒のむら: 淡い黄緑の密生と暗い疎生の小斑 (むらを細かく割る)
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 10 + Math.random() * 26;
    const rg = g.createRadialGradient(x, y, 1, x, y, r);
    const pale = Math.random() < 0.5;
    rg.addColorStop(0, pale ? 'rgba(190,220,120,0.20)' : 'rgba(44,92,36,0.22)');
    rg.addColorStop(1, pale ? 'rgba(190,220,120,0)' : 'rgba(44,92,36,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 260; i++) { // 小さな花 (紙色と陽向)
    const x = Math.random() * 512, y = Math.random() * 512;
    g.fillStyle = Math.random() < 0.6 ? 'rgba(244,239,228,0.75)' : 'rgba(242,194,48,0.75)';
    g.fillRect(x, y, 2.2, 2.2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(90, 90);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 木の樹皮の模様 (第 24 回 / I22): 縦の筋と節。幹の InstancedMesh に張る。
function barkTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6e5138';
  g.fillRect(0, 0, 128, 128);
  // 縦の樹皮の筋 (ゆががった二次ベジェ。明暗の派生色だけを使う)
  const cols = ['#7a5a3a', '#5e442c', '#8a6a48', '#54402a', '#93714e'];
  for (let i = 0; i < 26; i++) {
    const x = (i / 26) * 128 + Math.random() * 3;
    g.strokeStyle = cols[i % cols.length];
    g.lineWidth = 2 + Math.random() * 3.5;
    g.beginPath();
    g.moveTo(x, -4);
    g.quadraticCurveTo(x + (Math.random() - 0.5) * 7, 64, x + (Math.random() - 0.5) * 5, 132);
    g.stroke();
  }
  // 節 (暗い同心の楕円が 2〜3 こ)
  for (let i = 0; i < 3; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    for (let k = 3; k >= 1; k--) {
      g.strokeStyle = k % 2 ? 'rgba(60,44,28,0.7)' : 'rgba(90,66,44,0.7)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(x, y, k * 2.2, k * 3.4, 0.3, 0, Math.PI * 2);
      g.stroke();
    }
  }
  // 根ぎわの暗い汚れ (下 15%)
  const grad = g.createLinearGradient(0, 108, 0, 128);
  grad.addColorStop(0, 'rgba(40,30,20,0)');
  grad.addColorStop(1, 'rgba(40,30,20,0.35)');
  g.fillStyle = grad;
  g.fillRect(0, 108, 128, 20);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// geometry に一色の頂点色を刷り込む (merge して 1 メッシュにするための下準備)
function colored(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// ---- 果樹の並び (果樹園): 向き の違う 4 つの区画に、行と列で植える ----
function buildOrchard(scene, track) {
  const { samples } = track;
  const clear = (x, z) => {
    for (let i = 0; i < samples.length; i += 4) {
      const dx = samples[i].x - x, dz = samples[i].z - z;
      if (dx * dx + dz * dz < 23 * 23) return false; // 土手 (17 m) と柵 (18.5 m) の外
    }
    for (const m of MILL_SPOTS) {
      const dx = m[0] - x, dz = m[1] - z;
      if (dx * dx + dz * dz < 30 * 30) return false;
    }
    return true;
  };
  const spots = [];
  const patches = [
    { cx: -55, cz: -15, ang: 0.35, rows: 6, cols: 13, sp: 9.5 },  // 輪の内側・北西
    { cx: 80, cz: 45, ang: -0.55, rows: 5, cols: 11, sp: 9.5 },   // 輪の内側・南東
    { cx: -250, cz: 130, ang: 0.9, rows: 5, cols: 10, sp: 10 },   // 輪の外側・北西
    { cx: 265, cz: -95, ang: -0.2, rows: 5, cols: 10, sp: 10 },   // 輪の外側・南東
  ];
  for (const p of patches) {
    const ca = Math.cos(p.ang), sa = Math.sin(p.ang);
    for (let r = 0; r < p.rows; r++) {
      for (let c = 0; c < p.cols; c++) {
        // 行は整然と、木ごとに小さな乱数だけ (果樹園の並び)
        const u = (c - (p.cols - 1) / 2) * p.sp + (Math.random() - 0.5) * 1.6;
        const v = (r - (p.rows - 1) / 2) * p.sp + (Math.random() - 0.5) * 1.6;
        const x = p.cx + u * ca - v * sa;
        const z = p.cz + u * sa + v * ca;
        if (x * x + z * z > 430 * 430) continue;
        if (!clear(x, z)) continue;
        spots.push([x, z]);
      }
    }
  }
  const nT = spots.length;
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.4, 7);
  trunkGeo.translate(0, 1.2, 0);
  // 樹皮の canvas 模様 (第 24 回)。色は模様が持つので白 (乗算で変えない)。
  const trunkMat = new THREE.MeshStandardMaterial({ map: barkTexture(), color: 0xffffff, roughness: 0.95, metalness: 0 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, nT);
  // 葉の塊は 1 木あたり 2 つ (主の塊 + 脇の塊) → InstancedMesh は 1 つのまま
  const leafGeo = new THREE.SphereGeometry(1.8, 7, 6);
  leafGeo.scale(1, 0.85, 1);
  leafGeo.translate(0, 3.1, 0);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, nT * 2);
  const fruitGeo = new THREE.SphereGeometry(0.16, 5, 4);
  const fruitMat = new THREE.MeshStandardMaterial({ color: 0xf08c28, roughness: 0.6 });
  const fruits = new THREE.InstancedMesh(fruitGeo, fruitMat, nT * 4);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s3 = new THREE.Vector3();
  const leafColor = new THREE.Color();
  let fi = 0;
  spots.forEach(([x, z], i) => {
    const sc2 = 0.8 + Math.random() * 0.7;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
    s3.set(sc2, sc2, sc2);
    m4.compose(new THREE.Vector3(x, 0, z), q, s3);
    trunks.setMatrixAt(i, m4);
    // 主の塊
    leaves.setMatrixAt(i * 2, m4);
    leafColor.setHSL(0.29 + Math.random() * 0.06, 0.5 + Math.random() * 0.2, 0.34 + Math.random() * 0.12);
    leaves.setColorAt(i * 2, leafColor);
    // 脇の塊 (主より少し暗く)
    const a = Math.random() * Math.PI * 2;
    const off = new THREE.Vector3(Math.cos(a) * 1.1 * sc2, -0.5 * sc2, Math.sin(a) * 1.1 * sc2);
    m4.compose(new THREE.Vector3(x, 0, z), q, s3.set(sc2 * 0.72, sc2 * 0.72, sc2 * 0.72));
    m4.multiply(new THREE.Matrix4().makeTranslation(off.x / (sc2 * 0.72), off.y / (sc2 * 0.72), off.z / (sc2 * 0.72)));
    leaves.setMatrixAt(i * 2 + 1, m4);
    leafColor.multiplyScalar(0.82);
    leaves.setColorAt(i * 2 + 1, leafColor);
    for (let k = 0; k < 4; k++) {
      // 葉の塊の表面より少し外に出して、実が見えるようにする
      const fa = Math.random() * Math.PI * 2, r = (1.65 + Math.random() * 0.35) * sc2;
      m4.compose(
        new THREE.Vector3(x + Math.cos(fa) * r, (2.4 + Math.random() * 1.2) * sc2, z + Math.sin(fa) * r),
        q, s3.set(1, 1, 1)
      );
      fruits.setMatrixAt(fi++, m4);
    }
  });
  trunks.castShadow = true;
  leaves.castShadow = true;
  trunks.computeBoundingSphere();
  leaves.computeBoundingSphere();
  fruits.computeBoundingSphere();
  scene.add(trunks, leaves, fruits);
  return nT;
}

// ---- 柵 (コースの外の両側・Ground y=0 に立てる) ----
function buildFence(scene, track) {
  const { samples, normals } = track;
  const LAT = 18.5; // 土手のつま先 (17 m) の外
  const STEP = 2;   // 標本 2 こまき (約 3.4 m) に 1 本
  const postPos = [];
  for (const s of [1, -1]) {
    for (let i = 0; i < samples.length; i += STEP) {
      const p = samples[i], n = normals[i];
      postPos.push([p.x + n.x * LAT * s, p.z + n.z * LAT * s]);
    }
  }
  const postGeo = new THREE.BoxGeometry(0.14, 1.15, 0.14);
  postGeo.translate(0, 0.575, 0);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xc9a24f, roughness: 0.9 });
  const posts = new THREE.InstancedMesh(postGeo, postMat, postPos.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  postPos.forEach(([x, z], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI);
    m4.compose(new THREE.Vector3(x, 0, z), q, one);
    posts.setMatrixAt(i, m4);
  });
  posts.castShadow = true;
  posts.computeBoundingSphere();
  scene.add(posts);

  // 横木 2 本はセグメントごとに箱を融合して 1 メッシュに
  const railParts = [];
  for (const s of [1, -1]) {
    for (let i = 0; i < samples.length; i += STEP) {
      const j = (i + STEP) % samples.length;
      const p = samples[i], n = normals[i];
      const p2 = samples[j], n2 = normals[j];
      const x1 = p.x + n.x * LAT * s, z1 = p.z + n.z * LAT * s;
      const x2 = p2.x + n2.x * LAT * s, z2 = p2.z + n2.z * LAT * s;
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz) * 1.06;
      const ang = Math.atan2(dx, dz);
      for (const ry of [0.5, 0.92]) {
        const g = new THREE.BoxGeometry(0.07, 0.13, len);
        g.rotateY(ang);
        g.translate((x1 + x2) / 2, ry, (z1 + z2) / 2);
        railParts.push(g);
      }
    }
  }
  const railMat = new THREE.MeshStandardMaterial({ color: 0xd8b45a, roughness: 0.9 });
  const rails = new THREE.Mesh(mergeGeometries(railParts, false), railMat);
  rails.geometry.computeBoundingSphere();
  scene.add(rails);
}

// ---- 岩 (第 23 回 / I21): 土手の上の障害物。InstancedMesh 1 つ + 当たりは円 ----
// 置き場: 横 9.5〜15 m (土手の斜面・ボットの線 ±4.7 m の外・柵 18.5 m の内)。
// 見た目は鉄墨の明暗 2 色の平らな面 (5 色の組みの鉄墨とその明色)。draw call +1。
function buildRocks(scene, track) {
  const { samples, normals } = track;
  const inLat = TRACK_WIDTH / 2 + 1.0; // 土手の上端 (7 m・草の房と同じ式)
  const outLat = inLat + 10;           // 土手の下端 y=-2
  //  rock の形: 十二面体をゆがめた单一の形 (instance ごとに回転と縮尺で変える)
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const pos = geo.attributes.position;
  const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < pos.count; i++) {
    const k = 0.78 + hash(i + 1) * 0.44; // 頂点ごとに半径をゆがげて不揃いな岩にする
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  // 岩はわずかに湿ったテリ (roughness 0.82・metalness 0.06。第 24 回)
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.06, flatShading: true });
  const N = 16;
  const inst = new THREE.InstancedMesh(geo, mat, N);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s3 = new THREE.Vector3();
  const col = new THREE.Color();
  const rocks = [];
  const grays = [0x3a3f4a, 0x565e6e]; // 鉄墨とその明色
  let placed = 0, guard = 0;
  while (placed < N && guard++ < 400) {
    const si = Math.floor(Math.random() * samples.length);
    const p = samples[si], n = normals[si];
    const s = Math.random() < 0.5 ? 1 : -1;
    const lat = 9.5 + Math.random() * 5.5; // 斜面の上から下へ
    const r = 0.9 + Math.random() * 0.7;
    const x = p.x + n.x * lat * s, z = p.z + n.z * lat * s;
    // 既存の岩と近すぎず置き (固まらないように 6 m 離す)
    if (rocks.some((o) => (o.x - x) * (o.x - x) + (o.z - z) * (o.z - z) < 36)) continue;
    const topY = p.y + 0.04;
    const y = topY + ((lat - inLat) / (outLat - inLat)) * (-2 - topY);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
    s3.set(r, r * (0.62 + Math.random() * 0.3), r); // 平たい岩
    m4.compose(new THREE.Vector3(x, y + r * 0.18, z), q, s3); // 少し埋めて置く
    inst.setMatrixAt(placed, m4);
    col.setHex(grays[placed % 2]);
    inst.setColorAt(placed, col);
    rocks.push({ x, z, r: r * 0.95 }); // 当たりは円の半径 (見た目の縮尺より少し小)
    placed++;
  }
  inst.count = placed;
  inst.castShadow = true;
  inst.computeBoundingSphere();
  scene.add(inst);
  return rocks;
}

// ---- 草の房 (土手の斜面上に instanced。道端の手前を密にする) ----
function tuftTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  const greens = ['rgba(63,174,90,0.95)', 'rgba(44,122,68,0.95)', 'rgba(111,196,127,0.9)'];
  for (let i = 0; i < 16; i++) {
    const x = 6 + Math.random() * 52;
    const h = 22 + Math.random() * 38;
    const lean = (Math.random() - 0.5) * 16;
    g.strokeStyle = greens[i % 3];
    g.lineWidth = 2 + Math.random() * 1.5;
    g.beginPath();
    g.moveTo(x, 64);
    g.quadraticCurveTo(x + lean * 0.4, 64 - h * 0.6, x + lean, 64 - h);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildTufts(scene, track) {
  const { samples, normals } = track;
  const inLat = TRACK_WIDTH / 2 + 1.0; // 土手の上端 (track.js と同じ)
  const outLat = inLat + 10;           // 土手の下端 y=-2
  const p1 = new THREE.PlaneGeometry(1.0, 0.8);
  p1.translate(0, 0.4, 0);
  const p2 = p1.clone();
  p2.rotateY(Math.PI / 2);
  const geo = mergeGeometries([p1, p2], false);
  const mat = new THREE.MeshStandardMaterial({
    map: tuftTexture(), alphaTest: 0.45, side: THREE.DoubleSide,
    color: 0xffffff, roughness: 1, metalness: 0,
  });
  const N = 650;
  const inst = new THREE.InstancedMesh(geo, mat, N);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s3 = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const si = Math.floor(Math.random() * samples.length);
    const p = samples[si], n = normals[si];
    const s = Math.random() < 0.5 ? 1 : -1;
    const lat = 8.2 + Math.random() * 8.0; // 土手の斜面の上から下へ
    const topY = p.y + 0.04;
    const y = topY + ((lat - inLat) / (outLat - inLat)) * (-2 - topY) - 0.06;
    const x = p.x + n.x * lat * s, z = p.z + n.z * lat * s;
    const sc2 = 0.8 + Math.random() * 0.7;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI);
    s3.set(sc2, sc2 * (0.8 + Math.random() * 0.5), sc2);
    m4.compose(new THREE.Vector3(x, y, z), q, s3);
    inst.setMatrixAt(i, m4);
    col.setHSL(0.28 + Math.random() * 0.07, 0.45 + Math.random() * 0.25, 0.32 + Math.random() * 0.14);
    inst.setColorAt(i, col);
  }
  inst.computeBoundingSphere();
  scene.add(inst);
}

// ---- 遠くの山: 3 段の輪を 1 メッシュに融合 (頂点色 + 雪・第 27 回で遠景を 1 段追加) ----
// 手前の緑がみの丘 → 奥の雪の峰 → さらに奥の霞んだ青灰色の峰 (霧に 6〜7 割溶けて
// 薄いシルエットになる)。3 段が重なりで、地平が「遠さ」を読む。
function buildMountains(scene) {
  const parts = [];
  const ring = (count, r0, r1, h0, h1, rad0, cA, cB, cSnow) => {
    const colA = new THREE.Color(cA), colB = new THREE.Color(cB);
    const colS = cSnow === null ? null : new THREE.Color(cSnow);
    const c = new THREE.Color();
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + Math.random() * 0.5;
      const r = r0 + Math.random() * (r1 - r0);
      const h = h0 + Math.random() * (h1 - h0);
      const rad = rad0 + Math.random() * rad0 * 0.7;
      const geo = new THREE.ConeGeometry(rad, h, 6, 3);
      const pos = geo.attributes.position;
      const arr = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const f = (pos.getY(i) + h / 2) / h; // 0=山麓 1=山頂
        if (colS && f > 0.72) c.lerpColors(colB, colS, (f - 0.72) / 0.28);
        else c.lerpColors(colA, colB, Math.min(1, f / 0.72));
        arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      geo.translate(Math.cos(a) * r, h / 2 - 6, Math.sin(a) * r);
      parts.push(geo);
    }
  };
  ring(9, 470, 620, 50, 110, 95, 0x6a8a6e, 0x8fa3b5, null);   // 手前の丘 (緑がみ)
  ring(12, 760, 1000, 160, 320, 150, 0x7f95aa, 0xaebccb, 0xdfe7ee); // 奥の峰 (雪・白飛びしない明り取り)
  ring(11, 1060, 1260, 210, 390, 175, 0x9db3c6, 0xc2d2de, 0xe8eef3); // 遠景の峰 (霧に溶ける青灰・第 27 回)
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  const mt = new THREE.Mesh(mergeGeometries(parts, false), mat);
  mt.geometry.computeBoundingSphere();
  scene.add(mt);
}

// ---- 鳥の群れ (第 27 回 / I25): 3 群れ × 7 羽を 1 つの Points で描く ----
// 空の canvas とは別に、遠くの空を動く「命」を足す。各群れは円周をゆっくり進み、
// 羽は V  Formation で追う + 上下にゆれる (はばたきは距離があるため規模の小さな揺れで足りる)。
// draw call +1・三角形 +0 (Points)。
function buildBirds(scene) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 32);
  // 鳥の silhouette: とびの「M」形 (鉄墨。5 色の組みの鉄墨)
  g.strokeStyle = '#3a3f4a';
  g.lineWidth = 3.6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(6, 21);
  g.quadraticCurveTo(18, 8, 32, 18);
  g.quadraticCurveTo(46, 8, 58, 21);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const FLOCKS = [
    { R: 200, y: 78, speed: 0.030, phase: 0.0, dir: 1 },
    { R: 265, y: 96, speed: 0.022, phase: 2.1, dir: -1 },
    { R: 330, y: 118, speed: 0.017, phase: 4.0, dir: 1 },
  ];
  const per = 7;
  const n = FLOCKS.length * per;
  const pos = new Float32Array(n * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: tex, size: 4.5, sizeAttenuation: true, color: 0x4a5160,
    alphaTest: 0.25, depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; // 位置を毎コマ変えるので culling は外す
  scene.add(pts);
  let t = 0;
  return {
    update(dt) {
      t += dt;
      let k = 0;
      for (const f of FLOCKS) {
        const a = f.phase + t * f.speed * f.dir;
        const cx = Math.cos(a) * f.R, cz = Math.sin(a) * f.R;
        const tx = -Math.sin(a) * f.dir, tz = Math.cos(a) * f.dir; // 進む方向 (接線)
        const nx = Math.cos(a), nz = Math.sin(a);                 // 外側 (横)
        for (let i = 0; i < per; i++) {
          const back = i * 3.2;
          const lat = (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 2.4;
          pos[k * 3] = cx - tx * back + nx * lat;
          pos[k * 3 + 1] = f.y + Math.sin(t * 1.7 + i * 1.3 + f.phase) * 0.8;
          pos[k * 3 + 2] = cz - tz * back + nz * lat;
          k++;
        }
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

// ---- 雲: 球の房を 1 つの geometry に融合して instanced (空に浮く) ----
function buildClouds(scene) {
  const puffs = [];
  for (let k = 0; k < 6; k++) {
    const s = new THREE.SphereGeometry(0.5 + Math.random() * 0.5, 7, 6);
    s.scale(1.35, 0.6, 1);
    s.translate((k - 2.5) * 0.55 + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.5);
    puffs.push(s);
  }
  const geo = mergeGeometries(puffs, false);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, fog: false });
  const N = 16;
  const inst = new THREE.InstancedMesh(geo, mat, N);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s3 = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 260 + Math.random() * 620;
    const sc2 = 16 + Math.random() * 26;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
    s3.set(sc2, sc2 * 0.8, sc2);
    m4.compose(new THREE.Vector3(Math.cos(a) * r, 140 + Math.random() * 120, Math.sin(a) * r), q, s3);
    inst.setMatrixAt(i, m4);
  }
  inst.computeBoundingSphere();
  scene.add(inst);
  return inst;
}

// ---- 風車: 1 基 = 立て物 (柱+冠) 1 メッシュ + 回る羽根 1 メッシュ ----
// 風車の羽根の板 (第 24 回 / I22): 砂陽系の木の板 4 枚 + 木目 + 鉄墨の骨組み。
// 板ごとの明暗と節で「板を並べた羽根」が読める。色は 5 色の派生 (砂陽) のみ。
function sailTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d8b45a';
  g.fillRect(0, 0, 64, 256);
  // 縦の板 4 枚: 板ごとに薄い明暗 + 継ぎ目
  const plankCols = ['#d8b45a', '#cfa94e', '#e0bd66', '#c8a248'];
  for (let p = 0; p < 4; p++) {
    const x0 = p * 16;
    g.fillStyle = plankCols[p];
    g.fillRect(x0, 0, 16, 256);
    // 木目 (縦のうねる細い線)
    for (let k = 0; k < 5; k++) {
      const x = x0 + 2 + Math.random() * 12;
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(140,106,44,0.5)' : 'rgba(240,220,160,0.4)';
      g.lineWidth = 0.8 + Math.random();
      g.beginPath();
      g.moveTo(x, -4);
      g.quadraticCurveTo(x + (Math.random() - 0.5) * 4, 128, x + (Math.random() - 0.5) * 3, 260);
      g.stroke();
    }
    // 節 (1〜2 こ)
    if (Math.random() < 0.8) {
      const kx = x0 + 4 + Math.random() * 8, ky = Math.random() * 240;
      g.fillStyle = 'rgba(120,90,38,0.65)';
      g.beginPath();
      g.ellipse(kx, ky, 1.6, 2.6, 0.2, 0, Math.PI * 2);
      g.fill();
    }
    // 板の継ぎ目 (鉄墨の暗い線)
    g.fillStyle = 'rgba(58,63,74,0.55)';
    g.fillRect(x0, 0, 1.6, 256);
  }
  // 骨組み: 横の骨と斜めの支え (鉄墨。従来どおりの形)
  g.strokeStyle = '#3a3f4a';
  g.lineWidth = 4;
  for (let y = 0; y < 256; y += 42) { // 横の骨
    g.beginPath(); g.moveTo(0, y + 2); g.lineTo(64, y + 2); g.stroke();
  }
  for (let y = 0; y < 256; y += 42) { // 斜めの支え
    g.beginPath(); g.moveTo(4, y + 4); g.lineTo(60, y + 40); g.stroke();
  }
  g.fillStyle = '#3a3f4a';
  g.fillRect(0, 0, 6, 256); g.fillRect(58, 0, 6, 256); // 縦の縁
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 風車の柱の壁 (第 24 回): 白い地に薄い横の板の継ぎ目と汚れ。
// 頂点色 (クリーム) と乗算されるので、地は白〜灰のままに描く。
function millWallTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  // 横の板の継ぎ目 (32 px ごと。薄い影 + その上のハイライト)
  for (let y = 0; y < 256; y += 32) {
    g.fillStyle = 'rgba(90,84,70,0.16)';
    g.fillRect(0, y, 256, 2);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.fillRect(0, y + 2, 256, 2);
  }
  // 雨じみ (下からの薄い汚れ)
  for (let i = 0; i < 8; i++) {
    const x = Math.random() * 256;
    const grad = g.createLinearGradient(0, 150 + Math.random() * 60, 0, 256);
    grad.addColorStop(0, 'rgba(96,90,76,0)');
    grad.addColorStop(1, 'rgba(96,90,76,0.14)');
    g.fillStyle = grad;
    g.fillRect(x, 150, 6 + Math.random() * 14, 106);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildMills(scene) {
  const spinners = [];
  const sailTex = sailTexture();
  // 柱は壁の模様 (板の継ぎ目と雨じみ) を頂点色に乗せて。羽根は木の板 (第 24 回)。
  const staticMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: millWallTexture(), roughness: 0.85, metalness: 0 });
  const bladeMat = new THREE.MeshStandardMaterial({ map: sailTex, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  for (const [x, z, facing, speed] of MILL_SPOTS) {
    const mill = new THREE.Group();
    mill.position.set(x, 0, z);
    mill.rotation.y = facing;
    // 立て物: 柱 + 冠 を融合 (1 draw call)
    const pole = colored(new THREE.CylinderGeometry(1.5, 2.7, 24, 10), 0xe8e2d2);
    pole.translate(0, 12, 0);
    const cap = colored(new THREE.ConeGeometry(2.1, 2.8, 10), 0x3a3f4a);
    cap.translate(0, 25.4, 0);
    const base = colored(new THREE.CylinderGeometry(3.2, 3.6, 1.2, 10), 0x565e6e);
    base.translate(0, 0.6, 0);
    const statics = new THREE.Mesh(mergeGeometries([pole, cap, base], false), staticMat);
    statics.castShadow = true;
    mill.add(statics);
    // 羽根: 4 枚 + 中心の軸を融合して 1 メッシュ → mesh.rotation.z で回す
    const blades = [];
    for (let k = 0; k < 4; k++) {
      const b = new THREE.BoxGeometry(1.5, 10.5, 0.16);
      b.translate(0, 5.8, 0);
      b.rotateZ((k * Math.PI) / 2);
      blades.push(b);
    }
    const hub = new THREE.CylinderGeometry(0.55, 0.55, 1.0, 8);
    hub.rotateX(Math.PI / 2);
    blades.push(hub);
    const bladeMesh = new THREE.Mesh(mergeGeometries(blades, false), bladeMat);
    bladeMesh.position.set(0, 22.6, 2.1);
    bladeMesh.castShadow = true;
    mill.add(bladeMesh);
    spinners.push({ mesh: bladeMesh, speed });
    scene.add(mill);
  }
  return spinners;
}

export function buildWorld(scene, track) {
  // 第 12 回: far 1250 → 1600。タイトル camera で奥の峰が霧で白紙切りだったのを和らげる
  // 第 27 回: 霧の色を空の地平 (skyTexture の #e2ecf3) に合わせる
  scene.fog = new THREE.Fog(0xe2ecf3, 300, 1600);

  // 空の天球
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1400, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })
  );
  scene.add(sky);

  // 明かり: 半球光 + 太陽の平行光 (影はプレイヤーの近くに追従)
  const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x8fae6a, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  // カートの周りだけ影の範囲を絞る (2048 map を密に使う → 影がくっきり柔らかく)
  sc.left = -48; sc.right = 48; sc.top = 48; sc.bottom = -48;
  sc.near = 10; sc.far = 420;
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  // 太陽の向き: 高さ 45 度くらい → 影が伸びて形が読みやすい
  const SUN_OFF = new THREE.Vector3(95, 115, 62);

  // 地面 (草原) + 流れる雲の影 (第 27 回 / I25)。
  // 影は onBeforeCompile で ground のシェーダーに小さな GLSL を差し込む: 世界座標の
  // xz と時間のサイン波の積で「雲の塊」を作り、albedo を最大 16% だけ暗くする。
  // 差し込み先 (#include <common> / <begin_vertex> / <map_fragment>) は three の
  // どの版にもある定型的なマーカーなので、万一見つからなくても置換は効かず
  // 「影が無いだけ」で済む (描画は壊れない)。GLSL は sin/smoothstep だけで単純。
  const groundMat = new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1, metalness: 0 });
  let cloudShadowShader = null;
  groundMat.onBeforeCompile = (shader) => {
    shader.uniforms.uCloudT = { value: 0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform float uCloudT;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 sp = vWPos.xz;
        float n = sin(sp.x * 0.012 + uCloudT * 0.06) * sin(sp.y * 0.010 - uCloudT * 0.045)
                + 0.7 * sin(sp.x * 0.006 - uCloudT * 0.023 + 1.7) * sin(sp.y * 0.008 + uCloudT * 0.019 - 0.6);
        float sh = smoothstep(0.30, 1.05, n);
        diffuseColor.rgb *= 1.0 - 0.16 * sh;
      }`);
    cloudShadowShader = shader;
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  buildOrchard(scene, track);
  buildFence(scene, track);
  const rocks = buildRocks(scene, track); // 第 23 回: 岩 (当たりは main.js が使う)
  buildTufts(scene, track);
  buildMountains(scene);
  const clouds = buildClouds(scene);
  const birds = buildBirds(scene); // 第 27 回: 鳥の群れ
  const spinners = buildMills(scene);

  return {
    sun,
    SUN_OFF,
    rocks,
    update(dt) {
      for (const s of spinners) s.mesh.rotation.z += dt * s.speed;
      clouds.rotation.y += dt * 0.004; // 雲はゆっくり流れる
      birds.update(dt);                // 鳥の群れは円周を進む
      if (cloudShadowShader) cloudShadowShader.uniforms.uCloudT.value += dt; // 雲の影を流す
    },
  };
}