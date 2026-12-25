// コース: 閉じた輪 (I15: コース 1・2)。スプラインから道・縁石・土手・門を作る。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const UP = new THREE.Vector3(0, 1, 0);

// 谷を一周する制御点 (x, y=高さ, z)。约 800 m の輪。
const CONTROL_POINTS = [
  [   0, 0.0, -120],
  [  70, 1.5, -115],
  [ 130, 4.0,  -70],
  [ 150, 6.0,    0],
  [ 130, 4.5,   60],
  [  70, 2.0,  100],
  [   0, 0.5,  120],
  [ -70, 1.5,  105],
  [-120, 4.0,   60],
  [-100, 3.0,    0],
  [-130, 2.0,  -60],
  [ -70, 0.5, -110],
];

// コース 2「川沿いの崖」: 川 (東) に面した崖の上を走る細い道。
// 東の直線部 (z ≈ 0) で川の支流を木の橋が渡る。約 800 m の細長い輪。
const CLIFF_POINTS = [
  [  30, 5.0, -120],
  [  52, 6.0, -105],
  [  62, 7.0,  -65],
  [  60, 6.2,  -25],
  [  60, 6.2,   25],
  [  55, 6.5,   70],
  [  30, 7.5,  105],
  [ -20, 8.5,  115],
  [ -70, 7.5,   90],
  [ -95, 5.5,   40],
  [ -95, 4.5,  -30],
  [ -80, 5.0,  -85],
  [ -40, 5.5, -115],
];

// コース 3「風車の尾根」(I20): 登り下りを繰り返す尾根の上の道。約 900 m の輪。
// 高低差 1.5〜9.5 m で跳ねる登り下り (最大傾き 7% 前後)。道の両側に大きな
// 風車が並ぶ (world.js が置く)。西側は尾根の下の谷と川が遠くに見える。
const RIDGE_POINTS = [
  [  10, 1.5, -135],
  [  85, 3.0, -125],
  [ 145, 7.0,  -85],
  [ 170, 9.5,  -25],
  [ 150, 5.0,   35],
  [  85, 8.0,   95],
  [   5, 4.0,  120],
  [ -75, 9.0, 100],
[-135, 4.5,   50],
[-155, 2.0,  -20],
[-125, 7.5,  -85],
[ -55, 3.0, -130],
];

// 尾根の土手 (I20・コース 3): 道のまわりの (x, z) での高さ。
// 道のすぐ外 (縁石の外) から 24 m までなめらかに地面 (-0.05) へ下がる。
// world.js の地面 (谷と丘つきの地形) と、track.js の区切りの杭が同じ式を使う。
export function makeMoundField(track) {
  const { samples, halfWidth } = track;
  const CELL = 16;
  const bins = new Map();
  samples.forEach((s, i) => {
    const k = `${Math.floor(s.p.x / CELL)},${Math.floor(s.p.z / CELL)}`;
    let a = bins.get(k);
    if (!a) bins.set(k, a = []);
    a.push(i);
  });
  const INNER = halfWidth + 0.7;
  const OUTER = 24;
  return function moundH(x, z) {
    const kx = Math.floor(x / CELL), kz = Math.floor(z / CELL);
    let best = Infinity, by = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const a = bins.get(`${kx + dx},${kz + dz}`);
      if (!a) continue;
      for (const i of a) {
        const p = samples[i].p;
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < best) { best = d; by = p.y; }
      }
    }
    // 道のまわり (24 m) を外れたら土手の影響はなし (-Infinity: 地形の谷や丘が消えない)
    if (best === Infinity) return -Infinity;
    if (best <= INNER) return by - 0.02;
    const t = Math.min(1, (best - INNER) / (OUTER - INNER));
    const sm = t * t * (3 - 2 * t);
    return (by - 0.02) * (1 - sm) + (-0.05) * sm;
  };
}

// タイトル画面で選べるコース (1 本目が既定)
export const COURSES = [
  { name: '風車谷', desc: '果樹園と川沿いの崖の道', halfWidth: 5.0, points: CONTROL_POINTS, cliff: false },
  { name: '川沿いの崖', desc: '川沿いの細い崖道と木の橋', halfWidth: 3.6, points: CLIFF_POINTS, cliff: true },
  { name: '風車の尾根', desc: '大きな風車の間を抜ける尾根と谷の眺め', halfWidth: 4.2, points: RIDGE_POINTS, cliff: false },
];

function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  // 模様 (色) は sRGB・数値データ (roughness など) は線形のまま
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

function asphaltTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5a5a58';
    ctx.fillRect(0, 0, w, h);
    // 石畳の粒 (大小 2 種類・明度を変えてむらを出す)
    for (let i = 0; i < 2600; i++) {
      const g = 68 + Math.random() * 54;
      ctx.fillStyle = `rgb(${g},${g},${g - 4})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    for (let i = 0; i < 700; i++) { // 大きな石の粒 (光を当てる側)
      const g = 108 + Math.random() * 40;
      ctx.fillStyle = `rgba(${g},${g},${g - 4},0.5)`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
    // 石畳の継ぎ目 (横の目地 + 段違いの縦目地)
    ctx.strokeStyle = 'rgba(38,38,36,0.55)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let row = 0; row < h / 32; row++) {
      const off = (row % 2) * 64; // 段違いの目地 (レンガ積み)
      for (let x = off; x <= w; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x % w, row * 32); ctx.lineTo(x % w, (row + 1) * 32);
        ctx.stroke();
      }
    }
    // 6 m ごとの伸缩継ぎ目 (uv の u は 6 m で繰り返す = x=0 と x=128)
    for (const x of [0, 128]) {
      ctx.fillStyle = 'rgba(30,30,28,0.7)';
      ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = 'rgba(120,120,116,0.25)'; // 継ぎ目の擦れた縁
      ctx.fillRect(x + 3, 0, 2, h);
    }
    // 摩耗のやわらかい帯 (走っている真ん中)
    ctx.fillStyle = 'rgba(30,30,30,0.10)';
    ctx.fillRect(0, h / 2 - 26, w, 52);
    // 路肩の白線 (v 方向の端・二重線)
    ctx.fillStyle = '#f4eede';
    ctx.fillRect(0, 6, w, 5);
    ctx.fillRect(0, 15, w, 3);
    ctx.fillRect(0, h - 11, w, 5);
    ctx.fillRect(0, h - 18, w, 3);
    // 中央の破線 (u 方向に繰り返す)
    ctx.fillStyle = '#e0a83c';
    ctx.fillRect(0, h / 2 - 3, w * 0.45, 6);
  });
}

// 道の roughness 地図 (I22): 白っぽいほどざらつく。
// 摩耗の真ん中は滑らか (暗い)・継ぎ目と粒はざらつく (明るい)。
function asphaltRoughnessTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => { // srgb=false (線形)

    ctx.fillStyle = '#e8e8e8'; // 基本: ざらつき (roughness 1.0 掛けでほぼそのまま)
    ctx.fillRect(0, 0, w, h);
    // 摩耗の帯 (走られている真ん中は滑らか)
    ctx.fillStyle = '#9a9a9a';
    ctx.fillRect(0, h / 2 - 26, w, 52);
    // 粒のざらつき
    for (let i = 0; i < 1800; i++) {
      const g = 200 + Math.random() * 55;
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    // 継ぎ目はざらつく (明るい線)
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    for (let y = 0; y <= h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (const x of [0, 128]) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, 0, 3, h);
    }
  }, false);
}

function curbTexture() {
  return canvasTexture(128, 32, (ctx, w, h) => {
    // 交互色のブロック (しろ・みどり)
    ctx.fillStyle = '#f4eede';
    ctx.fillRect(0, 0, w / 2, h);
    ctx.fillStyle = '#2f7d3c';
    ctx.fillRect(w / 2, 0, w / 2, h);
    // 汚れと擦れ
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = `rgba(60,50,40,${0.04 + Math.random() * 0.08})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    // 縁の陰 (上下面の境)
    ctx.fillStyle = 'rgba(40,35,30,0.25)';
    ctx.fillRect(0, 0, w, 2);
    ctx.fillRect(0, h - 2, w, 2);
    // 車線の擦れ (I08 深化: 内縁 = 車輪が触れる側の摩耗帯)
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = `rgba(150,140,120,${0.05 + Math.random() * 0.08})`;
      ctx.fillRect(Math.random() * w, Math.random() < 0.5 ? 2 : h - 7, 6 + Math.random() * 14, 5);
    }
  });
}

function dirtTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#8a6038';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const g = 100 + Math.random() * 60;
      ctx.fillStyle = `rgba(${g},${g * 0.72 | 0},${g * 0.45 | 0},0.5)`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 3, 2);
    }
  });
}

// 崖の岩の模様 (コース 2 の土手: 層とひび割れ)
function rockTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#8d8578';
    ctx.fillRect(0, 0, w, h);
    // 岩の層 (横の帯)
    for (let y = 0; y < h; y += 14 + Math.random() * 10) {
      ctx.fillStyle = `rgba(${100 + Math.random() * 40 | 0},${95 + Math.random() * 35 | 0},${85 + Math.random() * 30 | 0},0.35)`;
      ctx.fillRect(0, y, w, 5 + Math.random() * 8);
    }
    // ひび割れ
    ctx.strokeStyle = 'rgba(55,50,45,0.4)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      let x = Math.random() * w, y = Math.random() * h;
      ctx.moveTo(x, y);
      for (let j = 0; j < 4; j++) {
        x += (Math.random() - 0.5) * 24; y += Math.random() * 14;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // 砂利
    for (let i = 0; i < 700; i++) {
      const g = 110 + Math.random() * 50;
      ctx.fillStyle = `rgba(${g},${g * 0.96 | 0},${g * 0.88 | 0},0.4)`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
}

function bannerTexture() {
  return canvasTexture(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2f7d3c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e0a83c';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#f4eede';
    ctx.font = 'bold 72px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('風車谷ドリフト杯', w / 2, h / 2 + 4);
  });
}

function checkerTexture() {
  return canvasTexture(128, 32, (ctx, w, h) => {
    for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) {
      ctx.fillStyle = (x + y) % 2 ? '#f4eede' : '#3a3a38';
      ctx.fillRect(x * w / 8, y * h / 2, w / 8, h / 2);
    }
  });
}

export function createTrack(scene, courseIndex = 0) {
  const def = COURSES[courseIndex] || COURSES[0];
  const pts = def.points.map(p => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
  const length = curve.getLength();
  const halfWidth = def.halfWidth;
  const N = 560;

  // サンプル: 位置・接線・右 vec・yaw
  const samples = [];
  for (let i = 0; i < N; i++) {
    const t = i / N;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    tan.y = 0; tan.normalize();
    const right = new THREE.Vector3().crossVectors(tan, UP).normalize();
    samples.push({ p, tan, right, yaw: Math.atan2(tan.x, tan.z) });
  }

  const group = new THREE.Group();
  scene.add(group);

  // --- 道のリボン ---
  const roadTex = asphaltTexture();
  roadTex.wrapS = THREE.RepeatWrapping;
  roadTex.wrapT = THREE.ClampToEdgeWrapping;
  // roughness 地図 (I22): 真ん中は滑らか・継ぎ目と粒はざらつく
  const roadRoughTex = asphaltRoughnessTexture();
  roadRoughTex.wrapS = THREE.RepeatWrapping;
  roadRoughTex.wrapT = THREE.ClampToEdgeWrapping;
  const roadGeo = new THREE.BufferGeometry();
  const rv = [], ru = [], ri = [];
  for (let i = 0; i <= N; i++) {
    const s = samples[i % N];
    const lx = s.p.x + s.right.x * halfWidth, lz = s.p.z + s.right.z * halfWidth;
    const rx = s.p.x - s.right.x * halfWidth, rz = s.p.z - s.right.z * halfWidth;
    rv.push(lx, s.p.y + 0.05, lz, rx, s.p.y + 0.05, rz);
    const u = (i / N) * length / 6;
    ru.push(u, 0, u, 1);
  }
  // 上面が上を向くよう (a,c,b)(b,c,d) の順に巻く
  for (let i = 0; i < N; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    ri.push(a, c, b, b, c, d);
  }
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2));
  roadGeo.setIndex(ri);
  roadGeo.computeVertexNormals();
  const road = new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({
    map: roadTex, roughnessMap: roadRoughTex,
    roughness: 1.0, metalness: 0.0,
  }));
  road.name = 'road';
  road.receiveShadow = true;
  group.add(road);

  // --- 縁石 (canvas の交互色リボン。上面が上を向く巻順にする) ---
  const curbTex = curbTexture();
  curbTex.wrapS = THREE.RepeatWrapping;
  curbTex.wrapT = THREE.ClampToEdgeWrapping;
  function curb(side) {
    const geo = new THREE.BufferGeometry();
    const v = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const s = samples[i % N];
      const ex = s.p.x + s.right.x * halfWidth * side;
      const ez = s.p.z + s.right.z * halfWidth * side;
      const ox = s.p.x + s.right.x * (halfWidth + 0.7) * side;
      const oz = s.p.z + s.right.z * (halfWidth + 0.7) * side;
      v.push(ex, s.p.y + 0.06, ez, ox, s.p.y + 0.10, oz);
      uv.push(i / 4, 0, i / 4, 1);
    }
    for (let i = 0; i < N; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      if (side > 0) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: curbTex }));
    m.name = side > 0 ? 'curb-pos' : 'curb-neg';
    m.receiveShadow = true;
    return m;
  }
  group.add(curb(1), curb(-1));

  // --- 川 (I14・I15) ---
  // コース 1: 東側 (外側) を沿って流れる崖下の川 (s ∈ [0.20L, 0.36L])。
  // コース 2: 東の崖沿いの広い川。支流が橋の下を渡る。
  // 側 (side) は範囲内のサンプルの p・right の平均の符号 (外側)。
  let riverT0, riverT1;
  if (def.cliff) {
    // 川帯 (x > 42) に隣接するサンプルの連続する s の範囲
    let tMin = 1, tMax = 0;
    for (let i = 0; i < N; i++) {
      if (samples[i].p.x > 42) {
        const t = i / N;
        tMin = Math.min(tMin, t); tMax = Math.max(tMax, t);
      }
    }
    riverT0 = Math.max(0, tMin - 0.02);
    riverT1 = Math.min(1, tMax + 0.02);
  } else {
    riverT0 = 0.20; riverT1 = 0.36;
  }
  let _dotSum = 0;
  for (let i = 0; i < N; i++) {
    const t = i / N;
    if (t < riverT0 || t > riverT1) continue;
    const sm = samples[i];
    _dotSum += sm.p.x * sm.right.x + sm.p.z * sm.right.z;
  }
  const riverSide = _dotSum >= 0 ? 1 : -1;
  const river = {
    s0: riverT0 * length,
    s1: riverT1 * length,
    side: riverSide,
    // s と横ずれから「川の上か」を判定する (落ちると水しぶきを出す)
    isRiver(s, lateral) {
      let t = (s / length) % 1;
      if (t < 0) t += 1;
      if (t < riverT0 || t > riverT1) return false;
      return lateral * riverSide > halfWidth; // 川は道の外側から始まる
    },
  };
  // コース 3 (I20): 川は尾根の下の谷 (道の遠く) に流れる。道のすぐ外には
  // 川がないので、落ちたら水しぶきではなく土煙を出す (谷の川は world.js が置く)。
  if (courseIndex === 2) {
    river.s0 = 0; river.s1 = 0;
    river.isRiver = () => false;
  }

  // --- 木の橋 (I15・コース 2): 東の直線部で道が川の支流を渡る ---
  const bridge = (() => {
    if (!def.cliff) return null;
    let bi = 0, bd = Infinity;
    for (let i = 0; i < N; i++) {
      const dx = samples[i].p.x - 60, dz = samples[i].p.z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = i; }
    }
    const s = bi / N * length;
    return { s0: s - 15, s1: s + 15, side: riverSide };
  })();
  function inBridge(s) {
    if (!bridge) return false;
    let t = ((s % length) + length) % length;
    const b0 = ((bridge.s0 % length) + length) % length;
    const b1 = ((bridge.s1 % length) + length) % length;
    return b0 <= b1 ? (t >= b0 && t <= b1) : (t >= b0 || t <= b1);
  }

  // --- 土手のスカート (道から地面へ)。コース 2 は橋の所で途切れて谷になる ---
  function skirtSpans() {
    if (!bridge) return [[0, N]];
    const spans = [];
    let start = 0;
    for (let i = 0; i < N; i++) {
      if (inBridge((i / N) * length)) {
        if (i > start) spans.push([start, i]);
        start = i + 1;
      }
    }
    if (start < N) spans.push([start, N]);
    // 橋が s=0 をまたぐ場合は最初の区間と最後の区間をつなげる
    if (spans.length > 1 && inBridge(0)) {
      const last = spans.pop();
      spans[0] = [last[0], spans[0][1] + N];
    }
    return spans.length ? spans : [[0, N]];
  }

  function skirt(side) {
    // 川側の土手は岩の模様 (コース 2)
    const tex = (def.cliff && side === riverSide) ? rockTexture() : dirtTexture();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const v = [], idx = [], uvs = [];
    for (const [i0, i1] of skirtSpans()) {
      const base = v.length / 3;
      for (let i = i0; i <= i1; i++) {
        const s = samples[i % N];
        const ex = s.p.x + s.right.x * halfWidth * side;
        const ez = s.p.z + s.right.z * halfWidth * side;
        v.push(ex, s.p.y + 0.04, ez, ex, -1.5, ez);
        uvs.push(i / 8, 0, i / 8, 1);
      }
      // 外側を向く巻順 (side=-1 は反転)
      for (let i = i0; i < i1; i++) {
        const a = base + (i - i0) * 2, b = a + 1, c = a + 2, d = a + 3;
        if (side > 0) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex }));
    m.name = side > 0 ? 'skirt-pos' : 'skirt-neg';
    return m;
  }
  group.add(skirt(1), skirt(-1));

  // --- スタート/ゴール ---
  const s0 = samples[0];
  const gate = new THREE.Group();
  gate.position.copy(s0.p);
  gate.rotation.y = s0.yaw;
  const postMat = new THREE.MeshStandardMaterial({ color: '#f4eede', roughness: 0.6 });
  const postGeo = new THREE.BoxGeometry(0.6, 5.5, 0.6);
  // I28: 門の支柱 2 本を 1 つのメッシュにまとめる
  const postGeo1 = postGeo.clone(); postGeo1.translate(-(halfWidth + 1.6), 2.75, 0);
  const postGeo2 = postGeo.clone(); postGeo2.translate(halfWidth + 1.6, 2.75, 0);
  const gatePosts = new THREE.Mesh(mergeGeometries([postGeo1, postGeo2]), postMat);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 4.4, 0.7, 0.5),
    new THREE.MeshStandardMaterial({ color: '#e0a83c', roughness: 0.35, metalness: 0.5 })); // 金の金属 (I22)
  bar.position.y = 5.2;
  const bannerGeo = new THREE.PlaneGeometry(halfWidth * 2 + 3.6, 1.5);
  const banner = new THREE.Mesh(bannerGeo,
    new THREE.MeshBasicMaterial({ map: bannerTexture(), side: THREE.FrontSide }));
  banner.position.set(0, 4.1, 0);
  // 走り込む側からも読めるよう、裏面にも同じ文字を向ける
  const bannerBack = new THREE.Mesh(bannerGeo,
    new THREE.MeshBasicMaterial({ map: bannerTexture(), side: THREE.FrontSide }));
  bannerBack.rotation.y = Math.PI;
  bannerBack.position.set(0, 4.1, -0.02);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth * 2, 1.6),
    new THREE.MeshBasicMaterial({ map: checkerTexture() }));
  line.rotation.x = -Math.PI / 2;
  line.rotation.z = Math.PI / 2;
  line.position.y = 0.07;
  gate.add(gatePosts, bar, banner, bannerBack, line);
  gate.traverse(o => { o.castShadow = true; });
  group.add(gate);

  // --- 区切りの地点 (I11: 16 か所・等間隔。順位と落ち直しの基準) ---
  // cp0 = スタート/ゴール線。cp4・8・12 は 4 等分点 (金の球の目印つき)。
  const NUM_CP = 16;
  const cpS = [];
  for (let k = 0; k < NUM_CP; k++) cpS.push(k * length / NUM_CP);

  // 4 等分点の金の球のポスト (従来どおりの見た目)
  // I28: 支柱は 1 つのメッシュに、球も 1 つのメッシュにまとめる (12 → 2 draw call)
  const cpPositions = [];
  const cpPostGeos = [];
  const cpBallGeos = [];
  for (let k = 1; k <= 3; k++) {
    const s = samples[Math.floor(N * k / 4)];
    cpPositions.push(new THREE.Vector3().copy(s.p));
    for (const side of [1, -1]) {
      const px = s.p.x + s.right.x * (halfWidth + 0.9) * side;
      const py = s.p.y + 0.45;
      const pz = s.p.z + s.right.z * (halfWidth + 0.9) * side;
      const post = new THREE.CylinderGeometry(0.12, 0.16, 0.9, 8);
      post.translate(px, py, pz);
      cpPostGeos.push(post);
      const ball = new THREE.SphereGeometry(0.2, 10, 8);
      ball.translate(px, py + 0.6, pz);
      cpBallGeos.push(ball);
    }
  }
  if (cpPostGeos.length) {
    const postMat2 = new THREE.MeshStandardMaterial({ color: '#f4eede', roughness: 0.7 });
    const ballMat = new THREE.MeshStandardMaterial({ color: '#e0a83c', roughness: 0.25, metalness: 0.6 }); // 金の金属 (I22)
    group.add(new THREE.Mesh(mergeGeometries(cpPostGeos), postMat2));
    group.add(new THREE.Mesh(mergeGeometries(cpBallGeos), ballMat));
  }

  // その他の 12 か所: 道の外側の小さな木 Stake (1 材料にまとめて 1 draw call)
  // (落ちる境界 hw+2.2 の外側・柵 hw+3.4 の内側に置き、カートが Stake を貫かないようにする)
  const stakeGeos = [];
  const stakeGeoBase = new THREE.CylinderGeometry(0.07, 0.1, 0.55, 6);
  // コース 3: 杭は尾根の土手の上 (world.js の地形と同じ高さ) に立てる
  const moundH = courseIndex === 2 ? makeMoundField({ samples, halfWidth }) : null;
  for (let k = 1; k < NUM_CP; k++) {
    if (k % 4 === 0) continue; // 4 等分点は金のポストがある
    const sk = k * length / NUM_CP;
    const s = samples[Math.floor(N * k / NUM_CP)];
    for (const side of [1, -1]) {
      if (river.isRiver(sk, (halfWidth + 2.6) * side)) continue; // 川の上には置かない (I14)
      const sx = s.p.x + s.right.x * (halfWidth + 2.6) * side;
      const sz = s.p.z + s.right.z * (halfWidth + 2.6) * side;
      const sy = moundH ? moundH(sx, sz) + 0.27 : 0.27;
      const g = stakeGeoBase.clone();
      g.translate(sx, sy, sz);
      stakeGeos.push(g);
    }
  }
  stakeGeoBase.dispose();
  if (stakeGeos.length) {
    const stakeMesh = new THREE.Mesh(
      mergeGeometries(stakeGeos, false),
      new THREE.MeshLambertMaterial({ color: '#8a6038' }));
    stakeMesh.name = 'cp-stakes';
    // I28: 小さな杭は影を落とさない (影の draw call を減らす)
    group.add(stakeMesh);
  }

  // --- 坂の傾き (dy/ds) ---
  // サンプル間の高低差から、各点での進行方向の傾きを求める (線形補間用)。
  const spacing = length / N;
  const grades = new Array(N);
  for (let i = 0; i < N; i++) {
    const a = samples[(i - 1 + N) % N].p.y;
    const b = samples[(i + 1) % N].p.y;
    grades[i] = (b - a) / (2 * spacing);
  }

  // 配列を距離 s でサンプリング (隣り合う 2 点の間を線形補間)
  function sampleArray(arr, s) {
    let t = (s / length) % 1;
    if (t < 0) t += 1;
    const x = t * N;
    const i = Math.floor(x) % N;
    const f = x - Math.floor(x);
    const j = (i + 1) % N;
    return arr[i] * (1 - f) + arr[j] * f;
  }

  // 距離 s での傾き (正 = 上り)
  const gradeAt = s => sampleArray(grades, s);

  // --- 曲率と内側方向 (ボットのレーシングライン用・I07) ---
  // curvs: 符号付き曲率 (1/m)。接線が回る向きが正。
  // insides: その点で曲がりの内側が右vecのどちら側か (-1..1)。
  const curvs = new Array(N);
  const insides = new Array(N);
  for (let i = 0; i < N; i++) {
    const a = samples[(i - 1 + N) % N].tan;
    const b = samples[(i + 1) % N].tan;
    const dot = a.x * b.x + a.z * b.z;
    const crossY = a.z * b.x - a.x * b.z; // >0 = +x 側へ曲がる
    curvs[i] = Math.atan2(crossY, dot) / (2 * spacing);
    const a2 = samples[(i - 2 + N) % N].tan;
    const b2 = samples[(i + 2) % N].tan;
    const r = samples[i].right;
    const ix = b2.x - a2.x, iz = b2.z - a2.z;
    const l = Math.hypot(ix, iz) || 1;
    insides[i] = (ix * r.x + iz * r.z) / l;
  }
  const curvatureAt = s => sampleArray(curvs, s);
  const insideAt = s => sampleArray(insides, s);

  // 距離 s でのフレーム (位置・接線・右・yaw)
  const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _r = new THREE.Vector3();
  function frameAt(s) {
    let t = (s / length) % 1;
    if (t < 0) t += 1;
    const p = curve.getPointAt(t, _p);
    const tan = curve.getTangentAt(t, _t);
    tan.y = 0; tan.normalize();
    _r.crossVectors(tan, UP).normalize();
    return { p, tan, right: _r, yaw: Math.atan2(tan.x, tan.z) };
  }

  return {
    curve, length, halfWidth, samples, group, frameAt, gradeAt,
    curvatureAt, insideAt, river, bridge,
    course: courseIndex + 1,
    name: def.name,
    checkpoints: cpPositions.map(p => p.clone()),
    numCheckpoints: NUM_CP,
    checkpointS: cpS,
    start: { p: s0.p.clone(), yaw: s0.yaw },
  };
}