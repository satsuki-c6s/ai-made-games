// harbor.js — 面2「港」の物と配置 (回13・回83 で 3 周目・回117 で 4 周目・回152 で 5 周目)
// 専用の地形 (岸壁・水・桟橋・防波堤・きん・灯台) と物 (木箱・たる・浮き輪・小舟・荷車・倉庫・大きな起重機)。
// createTown と同じ形 { objects, spawn } を返すので、main.js は面の切り替えだけで使う。
import * as THREE from 'three';
import { placeRows } from './rows.js'; // 物の列の共通機械 (回65)
import { drawWood } from './textures.js'; // 木目の模様 (回152: 港の 木箱・戸・桟橋 に 広げる)

export const KINDS = {
  // こもの (帯: こもの ≤0.7)
  rope: 0.45, lifebuoy: 0.5, crate: 0.6, buoy: 0.7,
  // まちの道具 (帯: ≤1.1)
  barrel: 0.8, handcart: 1.0, anchor: 1.1,
  // くるまときの帯 (≤1.9) — 港の船はここ
  boat: 1.5, fishing: 1.8,
  // いえとみせの帯 (≤3.2)
  warehouse: 2.8,
  // とうの帯 (≤4.5)
  crane: 4.5,
};

// bench(n) が面2で使う物 (小さい物中心・船も少し)
export const BENCH_KINDS = ['rope', 'lifebuoy', 'crate', 'buoy', 'barrel',
  'handcart', 'anchor', 'crate', 'lifebuoy', 'boat'];

// 物の列 (回65: 回30 の ROWS を面2 にも)。小物を 1.25m 間隔で並べる。
// 穴が列に沿って動くと 1 個ずつ順に落ちる (連続の倍率と噛み合う)。
// 量は従来どおり: 散らし (scatter) の一部を列に変えるので
// 小物の合計 size は変わらない (test/harbor.test の境を守る)。
export const ROWS = [
  // 岸壁から南へ抜ける道の東側 — 木箱の列 5 個 (道の x ±3.5 の外)
  { kind: 'crate', n: 5, x0: 4.5, z0: -6, dx: 0, dz: 1, rotY: 0 },
  // 岸壁より南の陸 — 浮き輪の列 4 本 (起重機・荷車・いかりを避ける)
  { kind: 'lifebuoy', n: 4, x0: -13, z0: -9, dx: 1, dz: 0, rotY: 0 },
];

// ---------- 色 (港: 青緑と帆の白・起重機は明るい色) ----------
const COLORS = {
  rope: ['#d8c49a', '#c9b080', '#e0d0a8'],
  lifebuoy: ['#e8543a', '#f2f0e8', '#f2a63c'],
  crate: ['#b98a52', '#a9743f', '#c9a05a'],
  buoy: ['#e8543a', '#f2c14e', '#4a90c2'],
  barrel: ['#8d5a2b', '#a9743f', '#7c5327'],
  handcart: ['#4a90c2', '#e0784e', '#6aa84f'],
  anchor: ['#4f5a65', '#5a6570', '#3f4a55'],
  boat: ['#e8543a', '#4a90c2', '#f2c14e', '#6fb3c9'],
  fishing: ['#4a7fb5', '#e0784e', '#5a9e6f'],
  warehouse: ['#e8e4d8', '#d8e0e8', '#e0e8d8', '#f0e8d0'],
  crane: ['#e8b23c', '#e0784e', '#4a90c2'],
};
const WOOD = '#a9743f', WOOD_DARK = '#7c5327', GLASS = '#cfe8f5';
const ROOF = '#5a7a9e';

// ---------- 部品 ----------
function M(color, opts) { return new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})); }
function mesh(geo, color, opts) { const m = new THREE.Mesh(geo, M(color, opts)); m.castShadow = true; return m; }
function box(w, h, d, color) { return mesh(new THREE.BoxGeometry(w, h, d), color); }
function cyl(rt, rb, h, color, seg) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 14), color); }
function sph(r, color, flat) { return mesh(new THREE.SphereGeometry(r, 10, 8), color, flat ? { flatShading: true } : undefined); }

// ---------- 物の作り手 (足は y=0) ----------
const BUILD = {
  // 縄の巻き (3 段の輪)
  rope(c) {
    const g = new THREE.Group();
    [[0.3, 0.075, 0.075], [0.22, 0.065, 0.2], [0.14, 0.055, 0.31]].forEach(([r, t, y]) => {
      const ring = mesh(new THREE.TorusGeometry(r, t, 8, 20), c);
      ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring);
    });
    return g;
  },
  // 浮き輪 (地面に.flatに置く・白い.patch付き)
  lifebuoy(c) {
    const g = new THREE.Group();
    const ring = mesh(new THREE.TorusGeometry(0.34, 0.13, 10, 24), c);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.13; g.add(ring);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const p = box(0.15, 0.1, 0.15, '#f6f2e8');
      p.position.set(Math.cos(a) * 0.34, 0.22, Math.sin(a) * 0.34); g.add(p);
    }
    return g;
  },
  // 木箱 (縁の板つき・回117: ふたに板のすのこ 2 本 — 上から見ても「木箱」)
  // 回152: 本体に 木目 (textures.js の drawWood — 板の 継ぎ目が 乗る)
  crate(c) {
    const g = new THREE.Group();
    const b = applyWood(box(0.85, 0.72, 0.85, c)); b.position.y = 0.36; g.add(b);
    [0.1, 0.62].forEach((y) => { const s = box(0.9, 0.1, 0.9, WOOD_DARK); s.position.y = y; g.add(s); });
    const lid = box(0.7, 0.06, 0.7, WOOD); lid.position.y = 0.75; g.add(lid);
    [-0.2, 0.2].forEach((z) => { const s = box(0.72, 0.05, 0.12, WOOD_DARK); s.position.set(0, 0.79, z); g.add(s); });
    return g;
  },
  // 浮き (水上に浮かぶ・綱と灯つき)
  buoy(c) {
    const g = new THREE.Group();
    const b = sph(0.34, c, true); b.position.y = 0.3; g.add(b);
    const band = cyl(0.36, 0.36, 0.1, '#f6f2e8'); band.position.y = 0.3; g.add(band);
    const pole = cyl(0.03, 0.03, 0.3, '#2e2a28'); pole.position.y = 0.72; g.add(pole);
    const tip = sph(0.07, '#f2c14e'); tip.position.y = 0.9; g.add(tip);
    return g;
  },
  // たる (鉄の輪 2 本・回117: ふたと栓 — 上から見ても「たる」)
  barrel(c) {
    const g = new THREE.Group();
    const b = cyl(0.3, 0.34, 0.78, c); b.position.y = 0.39; g.add(b);
    [0.18, 0.6].forEach((y) => { const h = cyl(0.35, 0.35, 0.06, '#4f4a44'); h.position.y = y; g.add(h); });
    const lid = cyl(0.27, 0.27, 0.05, '#c9a05a'); lid.position.y = 0.8; g.add(lid);
    const bung = cyl(0.06, 0.06, 0.05, '#4f4a44'); bung.position.y = 0.84; g.add(bung);
    return g;
  },
  // 荷車 (台・2 本の取手・車輪・積まれた荷)
  handcart(c) {
    const g = new THREE.Group();
    // 回152: 台と 積まれた 木箱の 荷に 木目
    const bed = applyWood(box(1.35, 0.1, 0.85, c)); bed.position.y = 0.42; g.add(bed);
    const lip = box(1.35, 0.24, 0.07, c); lip.position.set(0, 0.56, 0.4); g.add(lip);
    const lip2 = box(1.35, 0.24, 0.07, c); lip2.position.set(0, 0.56, -0.4); g.add(lip2);
    // 回83: 台に積まれた荷 (港の荷車らしさ)
    const cargo = applyWood(box(0.72, 0.42, 0.62, '#b98a52')); cargo.position.set(-0.12, 0.68, 0); g.add(cargo);
    const cargo2 = box(0.4, 0.26, 0.4, WOOD_DARK); cargo2.position.set(0.42, 0.6, 0.12); g.add(cargo2);
    [-0.47, 0.47].forEach((z) => {
      const w = cyl(0.3, 0.3, 0.08, '#2e2a28'); w.rotation.x = Math.PI / 2;
      w.position.set(0, 0.3, z); g.add(w);
    });
    [-0.28, 0.28].forEach((z) => {
      const h = box(0.55, 0.05, 0.05, WOOD_DARK); h.position.set(0.9, 0.5, z); h.rotation.z = 0.12; g.add(h);
    });
    // 回117: 取手をつなぐ 横棒 と 荷の上的な 縄の巻き
    const bar = box(0.05, 0.05, 0.62, WOOD_DARK); bar.position.set(1.12, 0.53, 0); g.add(bar);
    const coil = mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 18), '#d8c49a');
    coil.rotation.x = Math.PI / 2; coil.position.set(-0.12, 0.91, 0); g.add(coil);
    const leg = box(0.05, 0.38, 0.05, WOOD_DARK); leg.position.set(-0.5, 0.19, 0); g.add(leg);
    return g;
  },
  // いかり (軸・横棒・Uの腕)
  anchor(c) {
    const g = new THREE.Group();
    const shaft = cyl(0.06, 0.06, 0.95, c); shaft.position.y = 0.55; g.add(shaft);
    const bar = box(0.55, 0.07, 0.07, c); bar.position.y = 0.82; g.add(bar);
    const ring = mesh(new THREE.TorusGeometry(0.09, 0.03, 6, 14), c); ring.position.y = 1.06; g.add(ring);
    const arms = mesh(new THREE.TorusGeometry(0.4, 0.06, 8, 18, Math.PI), c);
    arms.rotation.z = Math.PI; arms.position.y = 0.5; g.add(arms);
    return g;
  },
  // 小舟 (とんがり舟首・座り板 2 枚・回83: マストとはためく旗)
  boat(c, ci) {
    const g = new THREE.Group();
    const hull = box(2.3, 0.42, 1.05, c); hull.position.y = 0.24; g.add(hull);
    const bow = mesh(new THREE.ConeGeometry(0.45, 0.8, 4), c, { flatShading: true });
    bow.rotation.z = -Math.PI / 2; bow.position.set(1.45, 0.3, 0); g.add(bow);
    [-0.5, 0.5].forEach((x) => { const s = box(0.14, 0.07, 0.95, WOOD_DARK); s.position.set(x, 0.46, 0); g.add(s); });
    const rim = box(2.34, 0.06, 1.09, '#f6f2e8'); rim.position.y = 0.46; g.add(rim);
    // 回117: 舟の内部の床 と 渡し置いた 2 本の櫂 — 上から見ても「小舟」
    const floor = box(1.9, 0.05, 0.8, WOOD_DARK); floor.position.y = 0.44; g.add(floor);
    [-0.25, 0.25].forEach((z, k) => {
      const oar = box(1.2, 0.045, 0.09, WOOD);
      oar.position.set(0.2, 0.52, z); oar.rotation.y = k === 0 ? 0.22 : -0.22; g.add(oar);
      const blade = box(0.22, 0.04, 0.16, WOOD_DARK);
      blade.position.set(0.82, 0.52, z + (k === 0 ? 0.14 : -0.14)); blade.rotation.y = oar.rotation.y; g.add(blade);
    });
    const mast = cyl(0.035, 0.045, 0.95, WOOD_DARK); mast.position.set(-0.7, 0.9, 0); g.add(mast);
    const pennant = box(0.4, 0.16, 0.03, '#e8543a'); pennant.position.set(-0.5, 1.3, 0); g.add(pennant);
    pennant.userData.wave = ci; // はためく目印 (回32: main.js の wavers が回す)
    return g;
  },
  //  fishing 舟 ( cabin と mast つき)
  fishing(c, ci) {
    const g = new THREE.Group();
    const hull = box(2.9, 0.5, 1.25, c); hull.position.y = 0.28; g.add(hull);
    const bow = mesh(new THREE.ConeGeometry(0.55, 0.9, 4), c, { flatShading: true });
    bow.rotation.z = -Math.PI / 2; bow.position.set(1.85, 0.34, 0); g.add(bow);
    const cabin = box(1.0, 0.7, 0.9, '#f6f2e8'); cabin.position.set(-0.5, 0.85, 0); g.add(cabin);
    const roof = box(1.15, 0.08, 1.0, c); roof.position.set(-0.5, 1.24, 0); g.add(roof);
    const mast = cyl(0.05, 0.06, 1.6, WOOD_DARK); mast.position.set(0.6, 1.3, 0); g.add(mast);
    const flag = box(0.35, 0.2, 0.03, '#e8543a'); flag.position.set(0.79, 1.95, 0); g.add(flag);
    flag.userData.wave = ci; // はためく目印 (回32: main.js の wavers が回す)
    return g;
  },
  // 倉庫 (平屋根・大きい引き戸・回83: 屋根のてっぺんと換気口)
  warehouse(c) {
    const g = new THREE.Group();
    const body = box(4.6, 2.4, 3.4, c); body.position.y = 1.2; g.add(body);
    const roof = box(4.9, 0.25, 3.7, ROOF); roof.position.y = 2.52; g.add(roof);
    const ridge = box(4.95, 0.16, 0.55, '#4a6a8e'); ridge.position.y = 2.72; g.add(ridge);
    [-1.3, 1.3].forEach((x) => { const v = box(0.55, 0.34, 0.55, '#8a94a0'); v.position.set(x, 2.78, 0); g.add(v); });
    const band = box(4.65, 0.3, 3.45, '#f6f2e8'); band.position.y = 2.05; g.add(band);
    // 回152: 大きい 引き戸に 木目 (縦の 板の 感じ)
    const door = applyWood(box(2.2, 1.7, 0.08, '#6a7a8a')); door.position.set(0, 0.85, 1.72); g.add(door);
    const rail = box(2.6, 0.08, 0.1, '#4f5a65'); rail.position.set(0, 1.78, 1.72); g.add(rail);
    [-1.7, 1.7].forEach((x) => { const w = box(0.6, 0.5, 0.06, GLASS); w.position.set(x, 1.3, 1.72); g.add(w); });
    // 回117: 戸の両ばとの 壁柱 と 屋根の 天窓 2 本 — 上から見ても「倉庫」
    [-1.95, 1.95].forEach((x) => { const p = box(0.2, 2.3, 0.12, '#f6f2e8'); p.position.set(x, 1.15, 1.72); g.add(p); });
    [-1.0, 1.0].forEach((z) => { const sk = box(2.6, 0.08, 0.5, '#bfe0ee'); sk.position.set(0, 2.68, z); g.add(sk); });
    return g;
  },
  // 大きな起重機 (水 side へ jib・ cable と hook・回83: 塔の X ブレースと旗)
  crane(c, ci) {
    const g = new THREE.Group();
    const base = box(2.6, 0.5, 2.6, '#6a7078'); base.position.y = 0.25; g.add(base);
    const tower = box(0.9, 4.6, 0.9, c); tower.position.y = 2.8; g.add(tower);
    [1.4, 2.6, 3.8].forEach((y) => { const s = box(1.0, 0.12, 1.0, '#4f5a65'); s.position.y = y; g.add(s); });
    // 回83: 塔の前面と背面の X ブレース (鉄骨の感じ)
    [-0.48, 0.48].forEach((z) => {
      [-0.193, 0.193].forEach((rz) => {
        const b = box(0.1, 4.7, 0.06, '#4f5a65');
        b.position.set(0, 2.8, z); b.rotation.z = rz; g.add(b);
      });
    });
    const cab = box(1.5, 1.1, 1.3, '#f6f2e8'); cab.position.set(0, 5.35, 0.4); g.add(cab);
    const glass = box(1.2, 0.6, 0.1, GLASS); glass.position.set(0, 5.45, 1.06); g.add(glass);
    const jib = box(0.4, 0.35, 5.5, c); jib.position.set(0, 5.9, -2.6); g.add(jib);
    const counter = box(1.2, 0.9, 1.4, '#6a7078'); counter.position.set(0, 5.75, 1.6); g.add(counter);
    const cable = box(0.05, 2.4, 0.05, '#2e2a28'); cable.position.set(0, 4.6, -4.9); g.add(cable);
    // 回117: ケーブルの 上を 走る 台車 と ジブの したの 補強 — 起重機の 骨格
    const trolley = box(0.55, 0.3, 0.55, '#4f5a65'); trolley.position.set(0, 5.6, -4.9); g.add(trolley);
    [-1.4, -2.9, -4.2].forEach((z) => { const st = box(0.12, 0.42, 0.12, '#4f5a65'); st.position.set(0, 5.55, z); g.add(st); });
    const hook = box(0.3, 0.35, 0.3, '#e8b23c'); hook.position.set(0, 3.3, -4.9); g.add(hook);
    // 回117: 釣り合いの おもりに 黄の じま (起重機の 色を 強く)
    const stripe = box(1.24, 0.3, 1.44, '#e8b23c'); stripe.position.set(0, 5.75, 1.6); g.add(stripe);
    // 回83: jib のさきにはためく旗 (港の目印)
    const pennant = box(0.55, 0.2, 0.03, '#e8543a'); pennant.position.set(0, 6.17, -5.15); g.add(pennant);
    pennant.userData.wave = ci;
    // 回152: 塔の はしご (2 本の レールと 段 — 横から 見ても「起重機の 塔」)
    // z は ブレース (0.48) より 外側 (交差 しない)
    [-0.18, 0.18].forEach((x) => {
      const r = box(0.05, 4.2, 0.05, '#4f5a65'); r.position.set(x, 2.6, 0.56); g.add(r);
    });
    for (let i = 0; i < 9; i++) {
      const rung = box(0.36, 0.04, 0.04, '#4f5a65'); rung.position.set(0, 0.8 + i * 0.45, 0.56); g.add(rung);
    }
    return g;
  },
};

// ---------- 港の地形 ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 木目 (回152: textures.js を 港に 広げる) ----------
// 模様は 白黒の 明度 (textures.js) — 色は material の color が 持つので
// 色違いは 従来どおり 色で 変わる。node (document が 無い) では null →
// map 無し (見た目は 従来どおり・配置の 計算は そのまま)。
let woodPatternCanvas = null;
function woodPattern() {
  if (typeof document === 'undefined') return null;
  if (!woodPatternCanvas) {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      if (!drawWood(c, 7)) return null; // 描けなければ 諦める (ゲームは 壊さない)
      woodPatternCanvas = c;
    } catch (e) { return null; }
  }
  return woodPatternCanvas;
}
// repeat は「1 枚の 模様が 何回 並ぶか」。物の 部品の uv は 面ごとに 0〜1 なので
// repeat 1 のままでよい。桟橋の ように 長い 板は repeat を 上げる。
function woodTex(repeatX, repeatY) {
  const c = woodPattern();
  if (!c) return null;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeatX) t.repeat.set(repeatX, repeatY || repeatX);
  return t;
}
// 物の用に 1 枚の 模様を 使い回す (material は 部品ごとに 違うので texture だけ 共有)。
let woodObjTexCache;
function woodObjTex() {
  if (woodObjTexCache === undefined) woodObjTexCache = woodTex();
  return woodObjTexCache;
}
// mesh の material に 木目を 載せる (模様无効なら 何もしない)。
function applyWood(m) {
  const t = woodObjTex();
  if (t) { m.material.map = t; m.material.needsUpdate = true; }
  return m;
}

// 水の模様 (青い地 + 明るい波の筋 + 暗い筋)
// node の試しでは document が無いので模様なし (配置の計算だけできる)
function waterTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  // 回103: 水と 波の 筋を 0.9 倍の 深い 青緑へ (面の 2 の 色の 距離を 上げる。
  // look.test の 水 の hex と 同じ 源)
  g.fillStyle = '#478eb0';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#6da9c2';
  for (let i = 0; i < 80; i++) {
    g.fillRect(Math.random() * 120, Math.random() * 126, 6 + Math.random() * 10, 1.6);
  }
  g.fillStyle = '#3980a4';
  for (let i = 0; i < 40; i++) {
    g.fillRect(Math.random() * 120, Math.random() * 126, 5 + Math.random() * 8, 1.4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(12, 4);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 岸壁の縁の警戒帯の模様 (黄と濃い灰の斜め stripes)
// node の試しでは document が無いので模様なし (何も足さない)
function hazardTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#e8b23c';
  g.fillRect(0, 0, 32, 32);
  g.strokeStyle = '#3a3f44';
  g.lineWidth = 8;
  for (let i = -1; i <= 2; i++) {
    g.beginPath();
    g.moveTo(i * 16, 36);
    g.lineTo(i * 16 + 20, -4);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(48, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 岸壁の範囲 (z: -20 〜 -11.6) と桟橋 (x: -26 / 0 / 26)
const PIER_XS = [-26, 0, 26];

export function createHarbor(scene, holeAware, stage) {
  const objects = [];
  let id = 1;
  const rnd = mulberry32(20261217);
  const placed = [];

  function free(x, z, r) {
    if (Math.abs(x) > 41 || Math.abs(z) > 41) return false;
    for (const p of placed) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < r + p.r + 0.4) return false;
    }
    return true;
  }

  function spawn(kind, x, z, rotY) {
    const size = KINDS[kind];
    const ci = Math.floor(rnd() * COLORS[kind].length);
    const c = COLORS[kind][ci];
    const group = BUILD[kind](c, ci);
    group.position.set(x, 0, z);
    group.rotation.y = rotY !== undefined ? rotY : rnd() * Math.PI * 2;
    scene.add(group);
    const o = {
      id: id++, kind, size, group, x, z,
      state: 'idle', t: 0, fallDur: 0,
      dx: 0, dz: 0, axis: new THREE.Vector3(1, 0, 0),
      baseRotY: group.rotation.y,
    };
    // 回101: 小舟の ようすの 位相 (位置から 決める — rnd を 増やさないので
    // 配置は 従来どおり)。idle の 舟だけ 水面で ゆらゆら する。
    if (kind === 'boat') o.bobPhase = (x * 0.8 + z * 1.1) % 6.283;
    objects.push(o);
    placed.push({ x, z, r: size });
    return o;
  }

  // ----- 地形: 水・岸壁・桟橋 (全部 holeAware なので穴はどの面でも抜ける) -----
  function flat(geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  const waterMat = holeAware(new THREE.MeshLambertMaterial({ map: waterTexture() }));
  const quayMat = holeAware(new THREE.MeshLambertMaterial({ color: '#a2aca4' })); // 回69: 青緑がかったコンクリート (面の青緑)
  const jointMat = holeAware(new THREE.MeshLambertMaterial({ color: '#8a867c' }));
  const edgeMat = holeAware(new THREE.MeshLambertMaterial({ color: '#7a8a90' }));
  const pierMat = holeAware(new THREE.MeshLambertMaterial({ color: WOOD }));
  const plankMat = holeAware(new THREE.MeshLambertMaterial({ color: WOOD_DARK }));
  // 回152: 桟橋の 板に 木目 (長い 板は 模様の 並ぶ 数を 上げる)
  {
    const pt = woodTex(2, 6);
    if (pt) { pierMat.map = pt; pierMat.needsUpdate = true; }
    const kt = woodTex(3, 1);
    if (kt) { plankMat.map = kt; plankMat.needsUpdate = true; }
  }
  const pathMat = holeAware(new THREE.MeshLambertMaterial({ color: '#bcc8c0' })); // 回69: 青緑の道

  // 水 (北側・岸壁より手前 z < -19.5)
  const water = flat(new THREE.PlaneGeometry(94, 28), waterMat, 0, 0.03, -33.5);
  water.rotation.x = -Math.PI / 2;

  // 回67 (動く町 2 周目): 水面の キラメキ — 水より 少し上 (0.036) に
  // 白い 点の 薄层を 重ねて 逆向きに 流す (水の 模様と 違う 速さ = 視差)。
  // 桟橋の 板 (上端 0.051) より 低いので 桟橋の 下では 隠れる。
  // node では document が 無いので 模様なし (何も 足さない)。
  let sparkleMat = null;
  {
    const sparkTex = (() => {
      if (typeof document === 'undefined') return null;
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 24; i++) {
        g.fillRect(Math.random() * 126, Math.random() * 127, 2 + Math.random() * 4, 1.2);
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(10, 3);
      return t;
    })();
    if (sparkTex) {
      sparkleMat = holeAware(new THREE.MeshBasicMaterial({
        map: sparkTex, transparent: true, depthWrite: false, opacity: 0.3,
      }));
      const sparkle = new THREE.Mesh(new THREE.PlaneGeometry(94, 28), sparkleMat);
      sparkle.position.set(0, 0.036, -33.5);
      sparkle.rotation.x = -Math.PI / 2;
      scene.add(sparkle);
    }
  }

  // 回136 (動く町 4 周目): 水面の 波の 筋 — 3 枚目の 薄い層。
  // 水の 模様と キラメキと 違う 速さで 流れる 横筋 (視差 — 水が 何層も
  // 動いて 見える)。透明度 0.12 (とても 薄い — 水面を 白く 飛ばさない)。
  // 高さ 0.033 (水 0.03 と キラメキ 0.036 の あいだ)。桟橋の 板 (0.051) より
  // 低いので 桟橋の 下では 隠れる。node では document が 無いので 模様なし。
  let waveMat = null;
  {
    const waveTex = (() => {
      if (typeof document === 'undefined') return null;
      try {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 64;
        const g = c.getContext('2d');
        if (!g) return null;
        g.strokeStyle = 'rgba(240,250,252,0.8)';
        g.lineWidth = 2;
        for (let i = 0; i < 7; i++) {
          const y0 = 6 + i * 8 + Math.random() * 3;
          g.beginPath();
          for (let x = 0; x <= 128; x += 4) {
            const yy = y0 + Math.sin(x * 0.12 + i * 1.7) * 1.6;
            if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
          }
          g.stroke();
        }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(5, 2);
        return t;
      } catch (e) { return null; }
    })();
    if (waveTex) {
      waveMat = holeAware(new THREE.MeshBasicMaterial({
        map: waveTex, transparent: true, depthWrite: false, opacity: 0.12,
      }));
      const wavePlane = new THREE.Mesh(new THREE.PlaneGeometry(94, 28), waveMat);
      wavePlane.position.set(0, 0.033, -33.5);
      wavePlane.rotation.x = -Math.PI / 2;
      scene.add(wavePlane);
    }
  }

  // 岸壁 (コンクリートの帯 + 伸缩目地 + 水側のふち)
  flat(new THREE.BoxGeometry(86, 0.04, 8.4), quayMat, 0, 0.02, -15.8);
  for (let x = -36; x <= 36; x += 8) {
    flat(new THREE.BoxGeometry(0.14, 0.042, 8.4), jointMat, x, 0.022, -15.8);
  }
  flat(new THREE.BoxGeometry(86, 0.05, 0.8), edgeMat, 0, 0.026, -19.6);

  // 回83: 岸壁の縁の警戒帯 (黄と濃い灰の斜め模様の細い帯)
  {
    const hz = hazardTexture();
    const hzMat = holeAware(new THREE.MeshLambertMaterial(hz ? { map: hz } : { color: '#e8b23c' }));
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(80, 0.55), hzMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.045, -18.9);
    strip.receiveShadow = true;
    scene.add(strip);
  }

  // 回83: 起重機のレール (岸壁の上を 2 本・起重機はレールをまたぐ)
  const railMat = holeAware(new THREE.MeshLambertMaterial({ color: '#55606a' }));
  [-15.1, -16.9].forEach((z) => {
    flat(new THREE.BoxGeometry(80, 0.05, 0.18), railMat, 0, 0.025, z);
  });

  // 回83: 防波堤 (港の basin を守る 石の 帯 + さきの 白と朱の ふち)
  const stoneMat = holeAware(new THREE.MeshLambertMaterial({ color: '#8f958c' }));
  const tipWhiteMat = holeAware(new THREE.MeshLambertMaterial({ color: '#e8e4d8' }));
  const tipRedMat = holeAware(new THREE.MeshLambertMaterial({ color: '#d8543a' }));
  flat(new THREE.BoxGeometry(56, 0.06, 3.2), stoneMat, -8, 0.03, -41);
  flat(new THREE.BoxGeometry(2.6, 0.064, 3.2), tipWhiteMat, 21.3, 0.032, -41);
  flat(new THREE.BoxGeometry(1.0, 0.068, 3.2), tipRedMat, 23.1, 0.034, -41);

  // 回83: 岸壁の ふちに かぶさる 泡の 線 (水との 境が やわらかく 見える)
  const foamMat = holeAware(new THREE.MeshBasicMaterial({
    color: '#dfe9e4', transparent: true, opacity: 0.5, depthWrite: false,
  }));
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(86, 0.5), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(0, 0.056, -19.35);
  scene.add(foam);

  // 桟橋 3 本 (水へ伸びる・板の目地つき)
  for (const px of PIER_XS) {
    flat(new THREE.BoxGeometry(5, 0.05, 16.5), pierMat, px, 0.026, -28.2);
    for (let z = -21; z >= -36; z -= 1.5) {
      flat(new THREE.BoxGeometry(5, 0.052, 0.14), plankMat, px, 0.028, z);
    }
  }

  // ----- 回117 (4 周目): 地形の 3D 部品 — きん / 灯台 / 桟橋の 杭 -----
  // flat() は 床の 面专用だが、これは 立ち上がる 部品なので
  // 同じ holeAware + 影 (reset で shadowsDirty が 1 回 描き直す)。
  function solid(geo, color, x, y, z, opts) {
    const m = new THREE.Mesh(geo, holeAware(new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {}))));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  // きん (係留柱): 岸壁の ふち (水際) に 1 本ずつ — 真ん中 (桟橋の 入口) を 除く
  const postMat = '#3f4a55', capMat = '#e8b23c';
  for (let x = -35; x <= 35; x += 7) {
    if (x === 0) continue; // 真ん中の 桟橋の 入口は あける
    solid(new THREE.CylinderGeometry(0.18, 0.22, 0.5, 10), postMat, x, 0.25, -19.55);
    solid(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 10), capMat, x, 0.55, -19.55);
  }

  // 灯台: 防波堤の さき (朱と白の ふちのそば) — 港の 目印
  {
    const lx = 22.6, lz = -41;
    solid(new THREE.CylinderGeometry(1.05, 1.15, 0.35, 14), '#d8d4c8', lx, 0.24, lz);
    solid(new THREE.CylinderGeometry(0.8, 0.95, 1.1, 14), '#e8e4d8', lx, 0.95, lz);
    solid(new THREE.CylinderGeometry(0.68, 0.8, 1.1, 14), '#d8543a', lx, 2.05, lz);
    solid(new THREE.CylinderGeometry(0.56, 0.68, 1.0, 14), '#e8e4d8', lx, 3.1, lz);
    solid(new THREE.CylinderGeometry(0.75, 0.75, 0.12, 14), '#3f4a55', lx, 3.66, lz);
    // 灯室 (橙の 灯 — ART: 灯に橙・白く 光らせない)
    solid(new THREE.CylinderGeometry(0.42, 0.42, 0.55, 12), '#ffd27a', lx, 4.0, lz, { emissive: '#b05a10' });
    const roof = solid(new THREE.ConeGeometry(0.55, 0.5, 12), '#d8543a', lx, 4.5, lz);
    solid(new THREE.SphereGeometry(0.08, 8, 6), '#3f4a55', lx, 4.8, lz);
    roof.rotation.y = Math.PI / 12;
  }

  // 桟橋の 杭: 各桟橋の 4 隅 (水に 立って いる 見せ) — 暗い 木
  for (const px of PIER_XS) {
    for (const [ox, oz] of [[-2.2, -21.8], [2.2, -21.8], [-2.2, -35.6], [2.2, -35.6]]) {
      solid(new THREE.CylinderGeometry(0.16, 0.18, 0.9, 8), '#5a4632', px + ox, 0.0, oz);
    }
  }

  // 倉庫しきの コンクリートの apron と、岸壁から南へ抜ける道
  const whSpots = [[-26, 16], [-10, 18], [6, 16], [22, 18], [34, 6]];
  for (const [wx, wz] of whSpots) {
    flat(new THREE.BoxGeometry(6.5, 0.04, 5.5), quayMat, wx, 0.02, wz + 0.5);
  }
  flat(new THREE.BoxGeometry(7, 0.04, 26), pathMat, 0, 0.02, 2);

  // ----- 物の配置 -----
  // 大きな起重機 2 本 (岸壁の上・jib は水 side へ)
  for (const [x, z] of [[-15, -16], [15, -16]]) {
    if (free(x, z, 4.5)) spawn('crane', x, z, 0);
  }

  // 倉庫 5 軒 (南の倉庫しき・戸は南へ)
  for (const [wx, wz] of whSpots) {
    if (free(wx, wz, 2.8)) spawn('warehouse', wx, wz, 0);
  }

  // 小舟 8 艘 (桟橋のそばの水上・桟橋に parallel)
  const boatSpots = [[-21.2, -25], [-30.8, -26], [-21.5, -31], [4.8, -25],
    [-4.8, -27], [4.5, -32], [21.2, -25], [30.8, -27]];
  for (const [x, z] of boatSpots) {
    if (free(x, z, 1.5)) spawn('boat', x, z, Math.PI / 2 + (rnd() - 0.5) * 0.2);
  }

  // 回152: 小舟の 係留綱 — 舟のそばの 桟橋のふちへ 細い 縄を 張る
  // (港の「つながっている」感じ)。桟橋の 板より 上 (0.12)・影は 落とさない
  // (細い 綱の 影は 噪点)。holeAware なので 穴の 上では 消える。
  {
    const ropeMat = holeAware(new THREE.MeshLambertMaterial({ color: '#d8c49a' }));
    const up = new THREE.Vector3(0, 1, 0);
    for (const o of objects) {
      if (o.kind !== 'boat') continue;
      // 一番近い 桟橋と その ふち (幅 5 → ±2.5)
      let px = PIER_XS[0], bd = Infinity;
      for (const q of PIER_XS) { const d = Math.abs(o.x - q); if (d < bd) { bd = d; px = q; } }
      const side = o.x >= px ? 1 : -1;
      const ex = px + side * 2.5;
      const ez = Math.max(-36, Math.min(-20.5, o.z)); // 桟橋の z の範囲に 収める
      const dx = ex - o.x, dz = ez - o.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.6) continue; // 桟橋のど真ん中なら 綱は 無い
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 6), ropeMat);
      rope.position.set((o.x + ex) / 2, 0.12, (o.z + ez) / 2);
      rope.quaternion.setFromUnitVectors(up, new THREE.Vector3(dx / len, 0, dz / len));
      rope.castShadow = false;
      rope.receiveShadow = false;
      scene.add(rope);
    }
  }

  // fishing 舟 4 艘 (桟橋から離れた水上)
  const fishSpots = [[-13, -30, 0.3], [13, -29, -0.2], [-33, -34, 0.5], [33, -33, -0.4]];
  for (const [x, z, r] of fishSpots) {
    if (free(x, z, 1.8)) spawn('fishing', x, z, r);
  }

  // 浮き 6 個 (水上・桟橋から離れて)
  for (const [x, z] of [[-8, -24], [8, -24], [-18, -38], [18, -37], [-36, -26], [36, -25]]) {
    if (free(x, z, 0.7)) spawn('buoy', x, z);
  }

  // 荷車 8 台 (岸壁と道と倉庫しき。起重機のまわりは free() で避ける)
  for (const [x, z] of [[-6, -14.5], [4, -13.5], [-19, -11], [10, -12],
    [-2, 2], [10, 6], [-16, 8], [28, -2]]) {
    if (free(x, z, 1.0)) spawn('handcart', x, z);
  }

  // いかり 5 本 (岸壁のそば)
  for (const [x, z] of [[-22, -12], [7, -15], [22, -12], [-30, -16], [30, -14]]) {
    if (free(x, z, 1.1)) spawn('anchor', x, z);
  }

  // ばらまき (小物・岸壁より南の陸だけ)
  // (回19: 始めの穴 (0,16) のまわり 1.5m を空けた — 浮き輪が始めの位置に
  //  載って「何も押さないのに 1 個落ちる」バグの対策)
  function scatter(kind, count, zMin, zMax) {
    let tries = 0, n = 0;
    while (n < count && tries < 500) {
      tries++;
      const x = (rnd() * 2 - 1) * 40, z = zMin + rnd() * (zMax - zMin);
      if (Math.hypot(x, z - 16) < 1.5) continue;
      if (!free(x, z, KINDS[kind])) continue;
      spawn(kind, x, z);
      n++;
    }
  }
  // ----- 物の列 (回65: 回30 の ROWS を面2 にも) -----
  // 散らしの前に置く (散らしは列を避けて配置される)。列の分だけ散らしを減らす。
  placeRows(ROWS, { placed, kindSize: (k) => KINDS[k], spawn,
    maxAbs: 40 });

  // 数の根拠 (test/harbor.test.mjs): 小物+中物の合計で倉庫のしきい値 (3.556) に
  // 届かないように、また全部落としたら起重機のしきい値 (5.0) に届くように選ぶ。
  // 回65: 浮き輪 4 本と木箱 5 本を列 (ROWS) に回したので散らしを減らす (合計は同じ)。
  scatter('lifebuoy', 10, -18, 40);
  scatter('crate', 13, -18, 40);
  scatter('rope', 8, -18, 40);
  scatter('barrel', 12, -18, 36);

  // ----- 動く装飾 (回32: 動く町) — 水面が流れる -----
  // node の試しでは水に模様なし (map null) なので何も足さない。
  const anim = [];
  if (waterMat.map) {
    anim.push((time) => {
      // 回67: 流れる 速さに ゆっくりな うねりを 足す (一方向に 滑らない)
      waterMat.map.offset.x = time * 0.012 + Math.sin(time * 0.16) * 0.05;
      waterMat.map.offset.y = Math.sin(time * 0.25) * 0.03; // 波がわずかに寄る
      if (sparkleMat) {
        sparkleMat.map.offset.x = -time * 0.02; // キラメキは 逆向き (視差)
        sparkleMat.map.offset.y = Math.sin(time * 0.21) * 0.02;
      }
      // 回136: 波の 筋も 別の 速さで (水の 模様より ゆっくり・逆向き)
      if (waveMat) {
        waveMat.map.offset.x = -time * 0.008 + Math.sin(time * 0.11) * 0.04;
        waveMat.map.offset.y = Math.sin(time * 0.19) * 0.02;
      }
    });
  }

  // 回101 (動く町 3 周目): 小舟が 水面で ゆらゆら — idle の 舟だけ。
  // 上下に 2 つの 周期を 重ねて (うねり)、縦横に 少々の 傾き。
  // 落下や縁の揺れは quaternion / position を 書き直すので 競らない
  // (木と 同じ 決まり: state が idle の時だけ)。
  const boats = objects.filter((o) => o.kind === 'boat');
  if (boats.length) {
    anim.push((time) => {
      for (const o of boats) {
        if (o.state !== 'idle') continue;
        const ph = o.bobPhase;
        o.group.position.y = 0.03 * Math.sin(time * 0.9 + ph)
          + 0.014 * Math.sin(time * 1.7 + ph * 1.6);
        o.group.rotation.z = 0.028 * Math.sin(time * 0.7 + ph);
        o.group.rotation.x = 0.022 * Math.sin(time * 0.83 + ph * 1.3);
      }
    });
  }

  // 回136 (動く町 4 周目): 浮きも 水面で ゆらゆら — 舟より 小さい 振幅
  // (浮きは 轻いので 小刻みに 揺れる)。位相は 位置から (spawn の rnd を
  // 増やさないので 配置は 従来どおり)。idle の 浮きだけ (舟と 同じ 決まり)。
  const buoys = objects.filter((o) => o.kind === 'buoy');
  if (buoys.length) {
    anim.push((time) => {
      for (const o of buoys) {
        if (o.state !== 'idle') continue;
        const ph = (o.x * 0.9 + o.z * 1.2) % 6.283;
        o.group.position.y = 0.018 * Math.sin(time * 1.1 + ph)
          + 0.009 * Math.sin(time * 2.1 + ph * 1.6);
        o.group.rotation.z = 0.02 * Math.sin(time * 0.9 + ph);
        o.group.rotation.x = 0.016 * Math.sin(time * 1.05 + ph * 1.3);
      }
    });
  }

  return { objects, spawn, anim };
}