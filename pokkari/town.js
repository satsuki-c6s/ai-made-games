// town.js — 面1「町か広場」の物と配置
import * as THREE from 'three';
import { drawWood, drawCardboard, drawBrick, drawCobble, drawGlass } from './textures.js'; // 面の模様 (回26)

export const KINDS = {
  cone: 0.35, mailbox: 0.45, flowerbed: 0.5, trashcan: 0.5, bench: 0.6, planter: 0.7,
  streetlamp: 0.9, bicycle: 1.0, signboard: 1.1,
  stall: 1.5, tree: 1.6, car: 1.8, fountain: 1.9,
  house: 2.8, shop: 3.2, tower: 4.5,
};

export const BENCH_KINDS = ['cone', 'flowerbed', 'trashcan', 'bench', 'planter',
  'streetlamp', 'bicycle', 'tree', 'car', 'stall'];

// 物の列 (回30): 小物を 1 列に並べる。間隔 1.25m で、穴が列に沿って
// 動くと 1 個ずつ順に落ちる (落下範囲の直径 1.2m より広い間隔)。
// test/feel.test.mjs が「全部並ぶこと・間隔・一直線」を確かめる。
export const ROWS = [
  // 東西の道 (南側) の東側 — コーンの列 6 個
  { kind: 'cone', n: 6, x0: 10.0, z0: -2.05, dx: 1, dz: 0 },
  // 東西の道 (南側) の西側 — 投函箱の列 5 個 (路肩の車 (-13,2.1) を避ける)
  { kind: 'mailbox', n: 5, x0: -16.25, z0: -2.05, dx: 1, dz: 0 },
  // 南北の道 (西側) — 花壇の列 4 本 (広場と始めの位置 (0,16) を避ける)
  { kind: 'flowerbed', n: 4, x0: -2.05, z0: 12.0, dx: 0, dz: 1 },
];

// ---------- 面の色 (回5) ----------
// 同じ町の配置を、面の色で変える。hue は物の色を回す量 (-0.5〜0.5)。
export const PALETTES = [
  { hue: 0.0,   ground: '#9cc973', spot: '#8fbd66', road: '#8e8e97', line: '#f5f0e0', walk: '#d8cdb8', plaza: '#d98a66' }, // 広場: 若草とれんが
  { hue: 0.32,  ground: '#62a88e', spot: '#549a80', road: '#7d8a94', line: '#f4f8f2', walk: '#c6d8d0', plaza: '#4f9494' }, // 港: 青緑と帆の白 (回69: 地面を深い青緑へ・回138: もう一段 深的な 青緑へ — 面4 の 雪から 離れる)
  { hue: -0.14, ground: '#e4abc0', spot: '#cf92a9', road: '#9a8e97', line: '#fdf4e2', walk: '#ecd2da', plaza: '#e8ac52' }, // 遊園地: 桃と黄 (回69: 広場を黄へ・回138: 地面を一段 深い桃へ — 面4 の 雪から 離れる)
  { hue: 0.52,  ground: '#d4ddec', spot: '#b6c5da', road: '#8e97a3', line: '#f2f5f8', walk: '#d2dae2', plaza: '#8aa6c4' }, // 雪の温泉の里: 雪 (青みのある白 — 回16・回69: 斑と広場を青へ・回138: 地面を一段 青く — 面2/3 の 空から 離れる)
  { hue: 0.07,  ground: '#c9ae5e', spot: '#b89a4e', road: '#8e8a80', line: '#f6eeda', walk: '#daccb0', plaza: '#d89a4e' }, // ビルの街: 夕方前の金 (回69: 地面を琥珀の金へ)
];

// 物の色を面の色に合わせて回す
function shiftColor(css, hue) {
  if (!hue) return css;
  const c = new THREE.Color(css);
  c.offsetHSL(hue, 0, 0);
  return '#' + c.getHexString();
}

// ---------- 色 ----------
// 色違いは ART の「1 種 3 色以上」より多めに (回26: 車・家・木・ごみ箱・ベンチ・街灯・投函箱)
// 回61: 色違いを 1〜2 色 ずつ 増やす (ART: 1 種 3 色以上 の 一段上)。
// 色の 数 を 変えても spawn の rnd() の 呼び回数は 変わらないので
// 物の 配置は そのままで、色だけ 変わる。
// 回95: 色違いを さらに 増やす (泉 1→3 — 泉の 石の 色も  builders が 使う /
// 屋台・自転車・看板・花壇・植木鉢・塔 に 1 色ずつ)。増やす色は 元の 平均の
// 明度に 近い 色を 選ぶ (test/look.test の 物の 代理色が 崩れない ため)。
// 回129: 6 種に 1 色ずつ 増やす (ごみ箱・街灯・自転車・泉・家・店)。
// 選ぶ色は その種の 平均の 明度に 近い色 (全体の 代理色の 平均が 動かない)。
const COLORS = {
  cone: ['#ef7d33', '#e8543a', '#f2a63c', '#e05a8a'],
  flowerbed: ['#b5651d', '#9c6b4f', '#7d8a5a', '#6f7fa8', '#a85f5f'],
  trashcan: ['#4f8f6b', '#5a7fa8', '#a85f5f', '#8f9aa5', '#7a6f8f', '#5f8f8a'],
  mailbox: ['#d9534f', '#4a7fb5', '#5a9e6f', '#e8b23c', '#e0784e'],
  bench: ['#a9743f', '#8d5a2b', '#b98a52', '#c9a05a', '#b06a4a'],
  planter: ['#c96f4a', '#b5651d', '#a85f5f', '#a87f5a', '#6f8fa8'],
  streetlamp: ['#5a6570', '#6b5a4f', '#4f5a65', '#5a7f75', '#5f6f8f', '#6a6258'],
  bicycle: ['#e05a4e', '#4a90c2', '#e8b23c', '#e87f9f', '#9e6fb5', '#4f9e8a'],
  signboard: ['#4a90c2', '#e0784e', '#6aa84f', '#9e6fb5', '#e8b23c'],
  stall: ['#e86a5a', '#4a90c2', '#e8b23c', '#b56f9e', '#6aa84f'],
  fountain: ['#cfc4b0', '#c2b8a6', '#d8d0c0', '#c6bba6'],
  tree: ['#5f9e4a', '#6fae52', '#4f8f5a', '#8fbf5a', '#4f7f3a', '#a8c95a'],
  car: ['#e8543a', '#4a90c2', '#f2c14e', '#7fb069', '#e87f9f', '#7fc9c2', '#b58fd8'],
  house: ['#f2e3c8', '#e8c8a8', '#d8e0c8', '#f0d0d0', '#c8dce8', '#d8c8e0', '#ead8c0'],
  shop: ['#e8b23c', '#e0784e', '#6fb3c9', '#d86a8a', '#7fae8a'],
  tower: ['#8fa3b8', '#b8a38f', '#9bb8a3', '#b88fa3', '#7f93a8'],
};
const HOUSE_ROOF = ['#c25a4a', '#8a6248', '#5a7a9e', '#a8543f', '#5f8a6a'];
const WOOD = '#a9743f', WOOD_DARK = '#7c5327', GLASS = '#cfe8f5';

// ---------- 部品 ----------
function M(color, opts) { return new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})); }
function mesh(geo, color, opts) { const m = new THREE.Mesh(geo, M(color, opts)); m.castShadow = true; return m; }
function box(w, h, d, color) { return mesh(new THREE.BoxGeometry(w, h, d), color); }
function cyl(rt, rb, h, color, seg) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 14), color); }
function sph(r, color, flat) { return mesh(new THREE.SphereGeometry(r, 10, 8), color, flat ? { flatShading: true } : undefined); }
// 模様付きの部品 (回26): material の userData.tex に模様名を置く。
// bakeGroup が この部品の uv を焼き込み、spawn が 模様用の material で描く。
function tbox(w, h, d, color, tag) { const m = box(w, h, d, color); m.material.userData.tex = tag; return m; }
function tcyl(rt, rb, h, color, tag, seg) { const m = cyl(rt, rb, h, color, seg); m.material.userData.tex = tag; return m; }

// ---------- 面の模様 (回26) ----------
// 模様は canvas 2D で描く (textures.js・外の画像は無い)。全部 白黒の明度 —
// 色は material の color / 頂点色が持つので、色違いは色で変わる。
// node (document が無い) では null を返す → material は map 無し (見た目は従来どおり)。
const TEX_DRAW = { wood: drawWood, cardboard: drawCardboard, brick: drawBrick, cobble: drawCobble, glass: drawGlass };
const texCanvases = {}; // kind -> canvas (面またぎで使い回す)
function patternCanvas(kind) {
  if (typeof document === 'undefined') return null;
  let c = texCanvases[kind];
  if (!c) {
    const draw = TEX_DRAW[kind];
    if (!draw) return null;
    try {
      c = document.createElement('canvas');
      c.width = c.height = 256;
      if (!draw(c, 7)) return null; // 描けなければ諦める (ゲームは壊さない)
      texCanvases[kind] = c;
    } catch (e) { return null; }
  }
  return c;
}
// repeat は「1 枚の模様が何回並ぶか」。物 parts の uv は bakeGroup が
// サイズごとに焼くので repeat は 1 のままでよい。道・広場などの flat はここで指定する。
function surfaceTex(kind, repeatX, repeatY) {
  const c = patternCanvas(kind);
  if (!c) return null;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeatX) t.repeat.set(repeatX, repeatY || repeatX);
  return t;
}

// ---------- 物の作り手 (足は y=0) ----------
const BUILD = {
  cone(c) {
    const g = new THREE.Group();
    const base = box(0.62, 0.08, 0.62, c); base.position.y = 0.04; g.add(base);
    const body = mesh(new THREE.ConeGeometry(0.26, 0.8, 14), c); body.position.y = 0.48; g.add(body);
    const band = cyl(0.155, 0.185, 0.12, '#f6f2e8'); band.position.y = 0.52; g.add(band);
    // 回150: 上の 2 本目の 反射帯 (コーンを 一目で — 上から 見ても 帯が 2 本)
    const band2 = cyl(0.085, 0.105, 0.09, '#f6f2e8'); band2.position.y = 0.72; g.add(band2);
    return g;
  },
  mailbox(c) {
    const g = new THREE.Group();
    const post = tbox(0.1, 0.55, 0.1, WOOD, 'wood'); post.position.y = 0.27; g.add(post);
    const body = box(0.44, 0.26, 0.26, c); body.position.y = 0.66; g.add(body);
    const flag = box(0.04, 0.16, 0.04, '#f2c14e'); flag.position.set(0.24, 0.78, 0); g.add(flag);
    return g;
  },
  flowerbed(c) {
    const g = new THREE.Group();
    const rim = tbox(0.95, 0.28, 0.95, c, 'cardboard'); rim.position.y = 0.14; g.add(rim);
    // 回115: 土を 茶色く (緑の 土は 芝と 混ざって 花壇が 分からなかった)
    const soil = box(0.8, 0.3, 0.8, '#7a5230'); soil.position.y = 0.17; g.add(soil);
    const fc = ['#e86a8a', '#f2c14e', '#f6f2e8'];
    [[0.2, 0.15], [-0.22, 0.1], [0.05, -0.24], [-0.12, -0.15], [0.25, -0.05]].forEach((p, i) => {
      const f = sph(0.1, fc[i % 3]); f.position.set(p[0], 0.42, p[1]); g.add(f);
    });
    // 葉の 房 (花の 下に 緑を 敷く — 上から 見ても 花壇と 分かる)
    [[0.1, -0.05], [-0.08, 0.2], [0.02, 0.08]].forEach((p) => {
      const l = sph(0.08, '#4f8a3f'); l.position.set(p[0], 0.34, p[1]); g.add(l);
    });
    return g;
  },
  trashcan(c) {
    const g = new THREE.Group();
    const body = cyl(0.26, 0.22, 0.65, c); body.position.y = 0.32; g.add(body);
    const lid = cyl(0.3, 0.3, 0.07, c); lid.position.y = 0.68; g.add(lid);
    return g;
  },
  bench(c) {
    const g = new THREE.Group();
    [-0.5, 0.5].forEach((x) => { const l = tbox(0.08, 0.42, 0.4, WOOD_DARK, 'wood'); l.position.set(x, 0.21, 0); g.add(l); });
    const seat = tbox(1.15, 0.07, 0.42, c, 'wood'); seat.position.y = 0.45; g.add(seat);
    // 回115: 背もたれを 2 本の すのこ (一枚板より ベンチと 分かる)
    [0.66, 0.86].forEach((y) => {
      const s = tbox(1.15, 0.14, 0.06, c, 'wood'); s.position.set(0, y, -0.18); g.add(s);
    });
    // 背もたれ の 支柱 (すのこ を 座面 に 繋ぐ)
    [-0.5, 0.5].forEach((x) => { const p = tbox(0.06, 0.5, 0.06, WOOD_DARK, 'wood'); p.position.set(x, 0.69, -0.18); g.add(p); });
    // 手すり (回47: ベンチを一目で)
    [-0.52, 0.52].forEach((x) => { const a = tbox(0.1, 0.07, 0.42, c, 'wood'); a.position.set(x, 0.62, 0); g.add(a); });
    return g;
  },
  planter(c) {
    const g = new THREE.Group();
    const pot = cyl(0.3, 0.22, 0.34, c); pot.position.y = 0.17; g.add(pot);
    const rim = cyl(0.33, 0.33, 0.09, c); rim.position.y = 0.34; g.add(rim); // 縁 (回47)
    // 回150: 受けの 皿 (植木鉢を 一目で —  pots ではなく 鉢と 受け)
    const saucer = cyl(0.34, 0.36, 0.06, c); saucer.position.y = 0.03; g.add(saucer);
    const bush = sph(0.3, '#5f9e4a', true); bush.position.y = 0.55; g.add(bush);
    const fc = ['#e86a8a', '#f2c14e', '#f6f2e8'];
    [[0.18, 0.62, 0.1], [-0.15, 0.66, -0.12], [0.02, 0.72, 0.18]].forEach((p, i) => {
      const f = sph(0.07, fc[i]); f.position.set(p[0], p[1], p[2]); g.add(f);
    });
    return g;
  },
  streetlamp(c) {
    const g = new THREE.Group();
    const base = cyl(0.14, 0.18, 0.12, c); base.position.y = 0.06; g.add(base);
    // 回115: 土台の 受け (街灯が 地面に 立って見える)
    const plate = cyl(0.24, 0.28, 0.07, c); plate.position.y = 0.035; g.add(plate);
    const pole = cyl(0.05, 0.06, 2.3, c); pole.position.y = 1.2; g.add(pole);
    const arm = box(0.5, 0.06, 0.06, c); arm.position.set(0.2, 2.32, 0); g.add(arm);
    const lamp = sph(0.16, '#fff3b0'); lamp.position.set(0.42, 2.22, 0); g.add(lamp);
    // 帽子の hood (回47: 街灯を一目で)
    const hood = mesh(new THREE.ConeGeometry(0.2, 0.16, 10), c); hood.position.set(0.42, 2.4, 0); g.add(hood);
    // 回150: 反対側の 2 本目 (両腕の 街灯) — どの 方向から 見ても
    // 「腕と 電球」が 見えて 街灯と 一目で 分かる
    const arm2 = box(0.5, 0.06, 0.06, c); arm2.position.set(-0.2, 2.32, 0); g.add(arm2);
    const lamp2 = sph(0.16, '#fff3b0'); lamp2.position.set(-0.42, 2.22, 0); g.add(lamp2);
    const hood2 = mesh(new THREE.ConeGeometry(0.2, 0.16, 10), c); hood2.position.set(-0.42, 2.4, 0); g.add(hood2);
    return g;
  },
  bicycle(c) {
    const g = new THREE.Group();
    [-0.42, 0.42].forEach((x) => {
      // 回115: タイヤを やや太く (上から 見ても 車輪と 分かる)
      const w = mesh(new THREE.TorusGeometry(0.3, 0.05, 8, 20), '#2e2a28');
      w.position.set(x, 0.3, 0); g.add(w);
      const hub = sph(0.05, '#2e2a28'); hub.position.set(x, 0.3, 0); g.add(hub);
    });
    const frame = box(0.62, 0.05, 0.05, c); frame.position.set(0, 0.5, 0); g.add(frame);
    const tube = box(0.05, 0.4, 0.05, c); tube.position.set(0.25, 0.55, 0); tube.rotation.z = 0.3; g.add(tube);
    const bar = box(0.05, 0.05, 0.3, '#2e2a28'); bar.position.set(0.4, 0.78, 0); g.add(bar);
    const seat = box(0.18, 0.05, 0.1, '#2e2a28'); seat.position.set(-0.22, 0.72, 0); g.add(seat);
    // クランクと かごばこ (自転車を一目で)
    const crank = box(0.1, 0.1, 0.26, '#2e2a28'); crank.position.set(0.05, 0.42, 0); g.add(crank);
    const basket = tbox(0.24, 0.18, 0.22, '#c9a05a', 'cardboard'); basket.position.set(0.52, 0.68, 0); g.add(basket);
    // 回150: 後部の ラック (荷台) — 上から 見ても 自転車と 分かる
    const rack = box(0.26, 0.04, 0.18, '#2e2a28'); rack.position.set(-0.55, 0.66, 0); g.add(rack);
    // ダイヤの骨格 (回47: 自転車を一目で)
    const seatTube = box(0.05, 0.5, 0.05, c); seatTube.position.set(-0.12, 0.6, 0); seatTube.rotation.z = 0.12; g.add(seatTube);
    const topTube = box(0.6, 0.05, 0.05, c); topTube.position.set(0.1, 0.72, 0); g.add(topTube);
    return g;
  },
  signboard(c) {
    const g = new THREE.Group();
    [-0.5, 0.5].forEach((x) => { const p = tbox(0.07, 1.1, 0.07, WOOD_DARK, 'wood'); p.position.set(x, 0.55, 0); g.add(p); });
    const panel = tbox(1.25, 0.7, 0.08, c, 'wood'); panel.position.y = 1.35; g.add(panel); // 回61: パネルも 木目
    const face = box(1.05, 0.5, 0.03, '#f6f2e8'); face.position.set(0, 1.35, 0.05); g.add(face);
    return g;
  },
  stall(c) {
    const g = new THREE.Group();
    const base = tbox(1.7, 0.95, 1.25, WOOD, 'wood'); base.position.y = 0.47; g.add(base);
    const top = tbox(1.85, 0.08, 1.4, WOOD_DARK, 'wood'); top.position.y = 0.98; g.add(top);
    [[-0.8, -0.55], [0.8, -0.55], [-0.8, 0.55], [0.8, 0.55]].forEach((p) => {
      const pole = tcyl(0.04, 0.04, 1.05, WOOD_DARK, 'wood'); pole.position.set(p[0], 1.5, p[1]); g.add(pole);
    });
    const awn = tbox(2.0, 0.1, 1.6, c, 'cardboard'); // 回129: 屋上の テントも 厚紙 (屋台の 布の 感じ)
    awn.position.y = 2.05; g.add(awn);
    [-0.4, 0.4].forEach((z) => { const s = box(2.02, 0.06, 0.4, '#f6f2e8'); s.position.set(0, 2.11, z); g.add(s); });
    return g;
  },
  tree(c) {
    const g = new THREE.Group();
    const trunk = tcyl(0.13, 0.19, 0.85, '#8a5a33', 'wood'); trunk.position.y = 0.42; g.add(trunk);
    // 回115: 根の 膨らみと 縦に 長い 樹冠 (木が 背の高い 木と 分かる)
    const flare = tcyl(0.2, 0.26, 0.22, '#8a5a33', 'wood'); flare.position.y = 0.11; g.add(flare);
    const main = sph(0.8, c, true); main.position.y = 1.5; main.scale.set(1, 1.15, 1); g.add(main);
    const a = sph(0.5, c, true); a.position.set(0.5, 1.15, 0.22); g.add(a);
    const b = sph(0.45, c, true); b.position.set(-0.42, 1.25, -0.25); g.add(b);
    const top = sph(0.45, c, true); top.position.set(0.02, 1.95, -0.06); g.add(top); // 上の房 (回47)
    return g;
  },
  car(c) {
    const g = new THREE.Group();
    const body = box(2.9, 0.62, 1.45, c); body.position.y = 0.62; g.add(body);
    const cabin = tbox(1.5, 0.5, 1.3, GLASS, 'glass'); cabin.position.set(-0.15, 1.15, 0); g.add(cabin);
    // 回115: 前後の ガラス (ルーフを 細く して 窓の 帯を 見せる)
    // 回129: 前後の ガラスにも 模様の ガラス (cabin の ガラスへ 混ざる — mesh は 変わらない)
    const ws = tbox(0.06, 0.52, 1.2, GLASS, 'glass'); ws.position.set(0.66, 1.2, 0); ws.rotation.z = 0.45; g.add(ws);
    const rw = tbox(0.06, 0.52, 1.2, GLASS, 'glass'); rw.position.set(-0.96, 1.2, 0); rw.rotation.z = -0.45; g.add(rw);
    [[0.95, 0.72], [0.95, -0.72], [-0.95, 0.72], [-0.95, -0.72]].forEach((p) => {
      const w = cyl(0.3, 0.3, 0.2, '#2e2a28'); w.rotation.x = Math.PI / 2;
      w.position.set(p[0], 0.3, p[1]); g.add(w);
    });
    [0.45, -0.45].forEach((z) => { const h = sph(0.09, '#fff3b0'); h.position.set(1.46, 0.66, z); g.add(h); });
    // テールライトとバンパー (車の形を分かりやすく)
    [0.45, -0.45].forEach((z) => { const t = sph(0.07, '#d94040'); t.position.set(-1.46, 0.66, z); g.add(t); });
    const bf = box(0.14, 0.16, 1.5, '#c8c8cc'); bf.position.set(1.48, 0.4, 0); g.add(bf);
    const bb = box(0.14, 0.16, 1.5, '#c8c8cc'); bb.position.set(-1.48, 0.4, 0); g.add(bb);
    // 回150: 前後の 番号札 (車を 一目で — バンパーの 上に 白い 札)
    const plf = box(0.06, 0.12, 0.34, '#f6f2e8'); plf.position.set(1.56, 0.52, 0); g.add(plf);
    const plb = box(0.06, 0.12, 0.34, '#f6f2e8'); plb.position.set(-1.56, 0.52, 0); g.add(plb);
    // ルーフと hubcap (回47: 車を一目で)
    // 回115: ルーフを 細く (ガラスの  cabin が 囲まれて 車内と 分かる)
    const roofP = box(1.05, 0.1, 0.9, c); roofP.position.set(-0.15, 1.44, 0); g.add(roofP);
    // ミラー (回115)
    [0.72, -0.72].forEach((z) => { const mi = box(0.08, 0.06, 0.1, '#2e2a28'); mi.position.set(0.6, 1.22, z); g.add(mi); });
    [[0.95, 0.72], [0.95, -0.72], [-0.95, 0.72], [-0.95, -0.72]].forEach((p) => {
      const hc = cyl(0.13, 0.13, 0.06, '#e8e8ea'); hc.rotation.x = Math.PI / 2;
      hc.position.set(p[0], 0.3, p[1] + Math.sign(p[1]) * 0.1); g.add(hc);
    });
    return g;
  },
  fountain(c) {
    const g = new THREE.Group();
    // 回95: 泉の 石の 色を COLORS から (色違い 3 種)。柱も 石畳の 模様を 付ける
    // (basin と 同じ 模様 へ 混ざる ので mesh の 数は 変わらない)。
    const basin = tcyl(1.7, 1.8, 0.55, c, 'cobble', 24); basin.position.y = 0.27; g.add(basin); // 回61: 石畳の 泉
    const water = cyl(1.5, 1.5, 0.1, '#6fc3e8', 24); water.position.y = 0.52; g.add(water);
    const pillar = tcyl(0.22, 0.3, 0.9, c, 'cobble'); pillar.position.y = 0.9; g.add(pillar);
    const top = sph(0.3, '#6fc3e8'); top.position.y = 1.45; g.add(top);
    return g;
  },
  house(c, i) {
    const g = new THREE.Group();
    const body = tbox(3.1, 2.1, 2.7, c, 'cardboard'); body.position.y = 1.05; g.add(body); // 回61: 厚紙の 壁
    // 切妻の屋根 (回47: 三角の prism を突き出しつき。棟は x 方向・妻は ±x)
    const shape = new THREE.Shape();
    shape.moveTo(-1.85, 0); shape.lineTo(1.85, 0); shape.lineTo(0, 1.25); shape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: 3.3, bevelEnabled: false });
    roofGeo.translate(0, 0, -1.65);
    fitUV(roofGeo); // 回95: uv を 0〜1 へ 揃える (ExtrudeGeometry の uv は 形状の サイズで、
    // そのまま だと bakeGroup の 掛け算で 模様が 細かすぎる)
    // 回95: 屋根に 木目 (のっぺりした 面の 代表 — 戸と 同じ 模様 へ 混ざる ので
    // mesh の 数は 変わらない。ExtrudeGeometry は 面ごとの 法線なので flatShading は 不要)
    const roof = mesh(roofGeo, HOUSE_ROOF[i % 4], { flatShading: true });
    roof.material.userData.tex = 'wood';
    roof.rotation.y = Math.PI / 2; roof.position.y = 2.1; g.add(roof);
    const ridge = tbox(3.34, 0.12, 0.2, HOUSE_ROOF[i % 4], 'wood'); // 回129: 棟にも 木目 (屋根の 木目へ 混ざる — mesh は 変わらない)
    ridge.position.y = 3.35; g.add(ridge);
    // 煙突 (屋根の坂に立てる・家の形を分かりやすく)
    // 回95: 煙突に れんが (壁の 厚紙と 屋根の 木目の 間に れんがの 層が 入る)
    // 回115: 煙突を 高く (上から 見ても 側面が 見えて 煙突と 分かる)
    const chim = tbox(0.36, 1.2, 0.36, '#b0604a', 'brick'); chim.position.set(0.85, 3.1, -0.55); g.add(chim);
    const chimTop = box(0.46, 0.12, 0.46, '#8a4a38'); chimTop.position.set(0.85, 3.72, -0.55); g.add(chimTop);
    const chimHole = box(0.22, 0.06, 0.22, '#3a2a24'); chimHole.position.set(0.85, 3.78, -0.55); g.add(chimHole);
    const door = tbox(0.5, 0.9, 0.06, WOOD_DARK, 'wood'); door.position.set(0, 0.45, 1.36); g.add(door);
    const step = box(0.7, 0.1, 0.3, '#cfc4b0'); step.position.set(0, 0.05, 1.5); g.add(step);
    [-0.85, 0.85].forEach((x) => { const w = tbox(0.55, 0.55, 0.06, GLASS, 'glass'); w.position.set(x, 1.3, 1.36); g.add(w); });
    // 回150: 妻側 (±x) の 窓と 戸の 上の ポーチ — どの 方向から 見ても
    // 「家の 窓と 戸」が 見えて 家と 一目で 分かる
    [-1.56, 1.56].forEach((x) => { const sw = tbox(0.06, 0.5, 0.55, GLASS, 'glass'); sw.position.set(x, 1.3, 0); g.add(sw); });
    const porch = box(0.95, 0.06, 0.55, HOUSE_ROOF[i % 4]); porch.position.set(0, 1.12, 1.52); porch.rotation.x = 0.16; g.add(porch);
    [-0.4, 0.4].forEach((x) => { const pp = box(0.06, 1.05, 0.06, WOOD_DARK); pp.position.set(x, 0.55, 1.72); g.add(pp); });
    return g;
  },
  shop(c) {
    const g = new THREE.Group();
    const body = tbox(4.0, 2.3, 3.0, c, 'cardboard'); body.position.y = 1.15; g.add(body); // 回61: 厚紙の 壁
    const awn = box(4.2, 0.12, 1.1, '#f6f2e8'); awn.position.set(0, 2.0, 1.85); awn.rotation.x = 0.25; g.add(awn);
    // じまのよこおき (回47: 店を一目で)
    [-1.4, 0, 1.4].forEach((x) => { const s = box(0.55, 0.14, 1.14, '#e8543a'); s.position.set(x, 2.0, 1.85); s.rotation.x = 0.25; g.add(s); });
    // 屋上の parapet — 回115: 一枚板で なく 縁だけ (上から 見ると 屋根が 見える)
    [[0, 1.4, 4.0, 0.2], [0, -1.4, 4.0, 0.2]].forEach((p) => {
      const r = box(p[2], 0.28, p[3], '#f6f2e8'); r.position.set(p[0], 2.44, p[1]); g.add(r);
    });
    [[1.9, 0], [-1.9, 0]].forEach((p) => {
      const r = box(0.2, 0.28, 3.0, '#f6f2e8'); r.position.set(p[0], 2.44, p[1]); g.add(r);
    });
    const roofDeck = tbox(3.6, 0.1, 2.6, '#9a9aa2', 'cardboard'); // 回129: 屋上の  decking も 厚紙 (壁の 厚紙へ 混ざる — mesh は 変わらない)
    roofDeck.position.y = 2.36; g.add(roofDeck);
    const vent = box(0.5, 0.26, 0.5, '#c8c8cc'); vent.position.set(1.0, 2.5, -0.6); g.add(vent);
    const sign = box(2.6, 0.6, 0.12, '#f6f2e8'); sign.position.set(0, 2.62, 1.4); g.add(sign);
    const dot = sph(0.16, '#e8543a'); dot.position.set(0, 2.62, 1.5); g.add(dot);
    const door = tbox(0.7, 1.1, 0.06, WOOD_DARK, 'wood'); door.position.set(0, 0.55, 1.52); g.add(door);
    [-1.3, 1.3].forEach((x) => { const w = tbox(0.8, 0.8, 0.06, GLASS, 'glass'); w.position.set(x, 1.2, 1.52); g.add(w); });
    return g;
  },
  tower(c) {
    const g = new THREE.Group();
    const body = tbox(2.3, 5.6, 2.3, c, 'brick'); body.position.y = 2.8; g.add(body); // 回61: れんがの 塔
    const top = mesh(new THREE.ConeGeometry(1.9, 1.6, 4), HOUSE_ROOF[1], { flatShading: true });
    // 回129: 塔の 屋根にも 木目 (flat の 桶から 木目へ — mesh の 数は 変わらない)
    top.material.userData.tex = 'wood';
    top.rotation.y = Math.PI / 4; top.position.y = 6.4; g.add(top);
    for (let i = 0; i < 3; i++) {
      const w = tbox(1.6, 0.5, 0.06, GLASS, 'glass'); w.position.set(0, 1.4 + i * 1.4, 1.16); g.add(w);
    }
    // とけい面と尖塔 (回47: 塔を一目で)
    const clock = cyl(0.55, 0.55, 0.08, '#f6f2e8'); clock.rotation.x = Math.PI / 2; clock.position.set(0, 5.0, 1.16); g.add(clock);
    const spire = mesh(new THREE.ConeGeometry(0.14, 0.6, 8), '#8a7a5a'); spire.position.y = 7.4; g.add(spire);
    return g;
  },
};

// uv を 0〜1 へ 張り直す (回95): ExtrudeGeometry の uv は 形状の 座標で
// 与えられるので、bakeGroup の サイズごとの 掛け算の 前に 揃える。
function fitUV(geo) {
  const uv = geo.attributes && geo.attributes.uv;
  if (!uv) return geo;
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const su = (maxU - minU) || 1, sv = (maxV - minV) || 1;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) - minU) / su, (uv.getY(i) - minV) / sv);
  }
  return geo;
}

// ---------- 部品の焼き込み (回24・模様は回26) ----------
// 1 個の物の部品 (Box/Cylinder/Sphere…) を 1 つの geometry へ焼き込む。
// 色は頂点色として焼き込む (material.color と同じ THREE.Color の値を使うので
// 見た目は変わらない)。flatShading の部品 (木の葉・家の屋根など) は
// flat 用の geometry に分ける — 面 1 の見た目はそのままで、
// draw call は 1 個あたり 2 以下になる (回24: bench(500) の重さ)。
//
// 回26: userData.tex の付いた部品 (木目・厚紙・ガラス) は 模様ごとの
// bucket へ焼き込む。uv も焼き込み、部品のサイズごとに模様の密度を
// ほぼ揃える (TEX_TILE メートル = 1 模様の繰り返し)。
const TEX_TILE = 0.6;

function bakeGroup(group) {
  const buckets = {
    smooth: { pos: [], nor: [], col: [] },
    flat: { pos: [], nor: [], col: [] },
  };
  const tex = {}; // tag -> { pos, nor, col, uv }
  group.updateMatrixWorld(true); // group は原点・単位行列 (spawn の前に焼く)
  group.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld); // applyMatrix4 は法線も直す
    const pa = g.attributes.position.array;
    const na = g.attributes.normal.array;
    const c = m.material.color;
    const tag = m.material.userData ? m.material.userData.tex : null;
    if (tag) {
      // 模様付きの部品: uv も焼く (部品のサイズごとに模様の密度を揃える)
      // 回129: flatShading の 部品に 模様が付いたら (塔の 屋根など)
      // 面ごとの 法线に し直す (非 index 化済みなので computeVertexNormals は
      // 面ごとの 法线 → flat の 面が 保たれる)
      if (m.material.flatShading) g.computeVertexNormals();
      let b = tex[tag];
      if (!b) { b = tex[tag] = { pos: [], nor: [], col: [], uv: [] }; }
      g.computeBoundingBox();
      const bb = g.boundingBox;
      const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z;
      const ua = g.attributes.uv ? g.attributes.uv.array : null;
      for (let i = 0; i < pa.length; i += 3) {
        b.pos.push(pa[i], pa[i + 1], pa[i + 2]);
        b.nor.push(na[i], na[i + 1], na[i + 2]);
        b.col.push(c.r, c.g, c.b);
        if (ua) {
          // 面の法線の向きから uv の伸ばし方を選ぶ (箱の各面で模様が歪まない)
          const ax = Math.abs(na[i]), ay = Math.abs(na[i + 1]), az = Math.abs(na[i + 2]);
          let du, dv;
          if (ax >= ay && ax >= az) { du = sz / TEX_TILE; dv = sy / TEX_TILE; }
          else if (ay >= az) { du = sx / TEX_TILE; dv = sz / TEX_TILE; }
          else { du = sx / TEX_TILE; dv = sy / TEX_TILE; }
          const vi = (i / 3) * 2;
          b.uv.push(ua[vi] * du, ua[vi + 1] * dv);
        } else {
          b.uv.push(0, 0);
        }
      }
    } else {
      const b = m.material.flatShading ? buckets.flat : buckets.smooth;
      for (let i = 0; i < pa.length; i += 3) {
        b.pos.push(pa[i], pa[i + 1], pa[i + 2]);
        b.nor.push(na[i], na[i + 1], na[i + 2]);
        b.col.push(c.r, c.g, c.b);
      }
    }
    g.dispose();
  });
  function build(b, withUv) {
    if (b.pos.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    if (withUv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    return geo;
  }
  const texTags = Object.keys(tex).filter((k) => tex[k].pos.length > 0);
  const out = { smooth: build(buckets.smooth, false), flat: build(buckets.flat, false), tex: {}, texTags };
  for (const k of texTags) out.tex[k] = build(tex[k], true);
  return out;
}

// ---------- 町をつくる ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createTown(scene, holeAware, stage) {
  const pal = PALETTES[((stage || 1) - 1) % PALETTES.length];
  const objects = [];
  let id = 1;
  const rnd = mulberry32(20261216);
  const placed = []; // {x,z,r} 重なり防止

  // ----- 焼いた geometry の取り分け (kind × 色ごとに 1 度だけ焼く) -----
  // material は object ごとに持つ (落下中の clip は main.js の fallClip が
  // その object の material にだけ効かせるため — 共有すると全部が切れる)。
  const bakedByKind = {}; // kind -> [{ smooth, flat } per 色]
  function bakedFor(kind, ci) {
    let arr = bakedByKind[kind];
    if (!arr) { arr = []; bakedByKind[kind] = arr; }
    if (!arr[ci]) {
      const c = shiftColor(COLORS[kind][ci], pal.hue);
      const g = BUILD[kind](c, ci);
      arr[ci] = bakeGroup(g);
    }
    return arr[ci];
  }

  // 道と歩道の带 (ばらまきの物が歩道上に置かれないように)
  function onRoad(x, z, margin) {
    const m = margin || 0;
    return Math.abs(z) < 4.2 + m || Math.abs(x) < 4.2 + m ||
      Math.abs(Math.abs(z) - 24) < 3.9 + m || Math.abs(Math.abs(x) - 24) < 3.9 + m;
  }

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
    const baked = bakedFor(kind, ci);
    const group = new THREE.Group();
    if (baked.smooth) {
      const m = new THREE.Mesh(baked.smooth, new THREE.MeshLambertMaterial({ vertexColors: true }));
      m.castShadow = true;
      group.add(m);
    }
    if (baked.flat) {
      const m = new THREE.Mesh(baked.flat, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
      m.castShadow = true;
      group.add(m);
    }
    // 模様付きの部品 (回26): 模様ごとの mesh。map は白黒の明度で、
    // 色は頂点色が持つので色違いはそのまま効く。node では map が null。
    for (const tag of baked.texTags) {
      const m = new THREE.Mesh(baked.tex[tag], new THREE.MeshLambertMaterial({
        vertexColors: true, map: surfaceTex(tag),
      }));
      m.castShadow = true;
      group.add(m);
    }
    group.position.set(x, 0, z);
    group.rotation.y = rotY !== undefined ? rotY : rnd() * Math.PI * 2;
    scene.add(group);
    const o = {
      id: id++, kind, size, group, x, z,
      state: 'idle', t: 0, fallDur: 0,
      dx: 0, dz: 0, axis: new THREE.Vector3(1, 0, 0),
      baseRotY: group.rotation.y,
    };
    // 揺れの位相 (回32: 動く町) — 位置から決める (rnd を増やさないので配置は従来どおり)
    if (kind === 'tree') o.swayPhase = (x * 0.7 + z * 1.3) % 6.283;
    objects.push(o);
    placed.push({ x, z, r: size });
    return o;
  }

  // ----- 地面の模様 (道・広場・歩道) — 面の色 -----
  // 道と歩道は石畳、広場はれんが (回26)。模様は白黒の明度で、
  // 色は pal (面の色) が持つので面の色違いはそのまま効く。
  // repeat は「1 模様の広がり方」: 道の石は 1 模 2.4m (石 ~0.5m)、
  // 歩道は 1 模 1.2m (石 ~0.24m)、広場のれんがは 1 模 ~1.2m (れんが ~0.6×0.3m)。
  const lineMat = holeAware(new THREE.MeshLambertMaterial({ color: pal.line }));
  const plazaMat = holeAware(new THREE.MeshLambertMaterial({
    color: pal.plaza, map: surfaceTex('brick', 17, 17),
  }));

  function flat(geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  // 道 (石畳の模様・中心線つき)。道ごとに模様の repeat を サイズに合わせる。
  function road(x, z, w, d) {
    const mat = holeAware(new THREE.MeshLambertMaterial({
      color: pal.road, map: surfaceTex('cobble', w / 2.4, d / 2.4),
    }));
    flat(new THREE.BoxGeometry(w, 0.04, d), mat, x, 0.02, z);
    if (w > d) flat(new THREE.BoxGeometry(w, 0.045, 0.25), lineMat, x, 0.025, z);
    else flat(new THREE.BoxGeometry(0.25, 0.045, d), lineMat, x, 0.025, z);
  }
  road(0, 0, 92, 6); road(0, 0, 6, 92);
  road(0, 24, 92, 5); road(0, -24, 92, 5);
  road(24, 0, 5, 92); road(-24, 0, 5, 92);

  // 歩道 (道の両側・交差点と広場を避けて区切る)
  // 中心の道: 道は半幅 3・歩道は 3.0〜4.2。広場 (歩道 ring まで 12.5) と
  // 輪郭道路 (21.5〜26.5) を避けて区間を分ける。
  // 回47: 各歩道の 道側ふちに 路縁石 (cx/cz/cw/cd) を足す — 歩道の帯が
  // 一目で「歩道」に見える。cx/cz は路縁石の中心 (歩道の帯の内側)。
  const walkSegs = [];
  for (const s of [1, -1]) {
    // 東西の道 (z=±3.6) の歩道 — 路縁石は 道側 3.0〜3.18
    for (const [a, b] of [[12.5, 21.5], [26.5, 46]]) {
      const m = s * (a + b) / 2;
      walkSegs.push({ x: m, z: s * 3.6, w: b - a, d: 1.2, cx: m, cz: s * 3.09, cw: b - a, cd: 0.18 });
      walkSegs.push({ x: s * 3.6, z: m, w: 1.2, d: b - a, cx: s * 3.09, cz: m, cw: 0.18, cd: b - a });
    }
    // 輪郭道路の歩道 (内側 20.8・外側 27.2)。中心の道 (±3) と
    // もう一方の輪郭道路 (±24) を避けて区切る。路縁石は 道側 (内側歩道は
    // 21.22〜21.4・外側歩道は 26.60〜26.78)。
    for (const off of [20.8, 27.2]) {
      const co = off === 20.8 ? 21.31 : 26.69;
      for (const [a, b] of [[3, 21.5], [26.5, 46]]) {
        const m = s * (a + b) / 2;
        walkSegs.push({ x: m, z: s * off, w: b - a, d: 1.2, cx: m, cz: s * co, cw: b - a, cd: 0.18 });
        walkSegs.push({ x: s * off, z: m, w: 1.2, d: b - a, cx: s * co, cz: m, cw: 0.18, cd: b - a });
      }
    }
  }
  // 歩道 (石畳の細かい石)。区間ごとに repeat を サイズに合わせる。
  function walkBox(w, d, x, z) {
    const mat = holeAware(new THREE.MeshLambertMaterial({
      color: pal.walk, map: surfaceTex('cobble', w / 1.2, d / 1.2),
    }));
    flat(new THREE.BoxGeometry(w, 0.042, d), mat, x, 0.021, z);
  }
  // 路縁石 (回47): 歩道より少し高く・明るいあたたかい色
  const curbMat = holeAware(new THREE.MeshLambertMaterial({ color: shiftColor('#eae2cd', pal.hue) }));
  for (const sg of walkSegs) {
    walkBox(sg.w, sg.d, sg.x, sg.z);
    flat(new THREE.BoxGeometry(sg.cw, 0.056, sg.cd), curbMat, sg.cx, 0.028, sg.cz);
  }

  // 横断歩道 (交差点のそば。白の帯を並べる)
  function zebraH(cx, cz) { // 南北の道を渡る (帯は x 方向に長い)
    for (let i = 0; i < 4; i++) flat(new THREE.BoxGeometry(4.4, 0.045, 0.45), lineMat, cx, 0.026, cz - 1.125 + i * 0.75);
  }
  function zebraV(cx, cz) { // 東西の道を渡る (帯は z 方向に長い)
    for (let i = 0; i < 4; i++) flat(new THREE.BoxGeometry(0.45, 0.045, 4.4), lineMat, cx - 1.125 + i * 0.75, 0.026, cz);
  }
  zebraH(24, 5.2); zebraV(28.5, 0);
  zebraH(-24, -5.2); zebraV(-28.5, 0);
  zebraV(5.2, 24); zebraH(0, 28.5);
  zebraV(-5.2, -24); zebraH(0, -28.5);

  // 広場と歩道
  const plaza = flat(new THREE.CircleGeometry(10, 48), plazaMat, 0, 0.05, 0);
  plaza.rotation.x = -Math.PI / 2;
  const walkRingMat = holeAware(new THREE.MeshLambertMaterial({
    color: pal.walk, map: surfaceTex('cobble', 10, 10),
  }));
  const walk = flat(new THREE.RingGeometry(10, 12.5, 48), walkRingMat, 0, 0.045, 0);
  walk.rotation.x = -Math.PI / 2;
  // 広場のふちの明るいれんがの輪 (広場の形が分かる)
  const plazaEdgeMat = holeAware(new THREE.MeshLambertMaterial({ color: shiftColor('#eab08a', pal.hue) }));
  const plazaEdge = flat(new THREE.RingGeometry(9.1, 9.8, 48), plazaEdgeMat, 0, 0.052, 0);
  plazaEdge.rotation.x = -Math.PI / 2;
  // 広場の内側の輪 (回47: 泉のまわりの目印 — 広場が「作られた広場」に見える)
  const plazaInner = flat(new THREE.RingGeometry(4.6, 5.05, 48), plazaEdgeMat, 0, 0.052, 0);
  plazaInner.rotation.x = -Math.PI / 2;

  // ----- 物の配置 -----
  // 泉 (広場の真ん中)
  const fountainObj = spawn('fountain', 0, 0, 0);

  // 家 (内側の 4 象限) — 回115: 輪郭道路に 面した 3 連の 家並み ( terrace )。
  // 前は ばらばらの 3 軒で 芝の 隙間が 目だった。間隔 3.4m (家の 幅 3.1)
  // で ほぼ 隣り合わせに 並べ、戸を 輪郭道路の 歩道 (20.2) に 向ける。
  // 門前の 小道も 引く (外周の 家と 同じ 作法)。
  const houseSpots = [[11.6, 16.6], [15.0, 16.6], [18.4, 16.6]];
  const houseObjs = []; // 回101: 煙を 付ける 家を探す (配置は 従来どおり)
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    for (const [hx, hz] of houseSpots) {
      const x = hx * sx, z = hz * sz;
      // 回115: 家並みは 意図的に 隣接 (間隔 3.4m) なので、互いを 邪魔とは
      // 数えない (free() は 固定の 配置の 重なりだけ 防ぐ ため だった。
      // 列の 物と 同じ 考え方 — rows.js の 註を 見る)。
      // 戸は 輪郭道路の 方 (sz の 向き) へ。わずかに だけ 回して 自然に
      const face = sz > 0 ? 0 : Math.PI;
      houseObjs.push(spawn('house', x, z, face + (rnd() - 0.5) * 0.12));
      // 門前の 小道 (家の前 → 輪郭道路の 内側歩道)
      walkBox(1.3, 2.1, x, sz * 19.15);
    }
  }
  // 家 (外周) — 輪郭道路の外側に、門前の小道つき
  const outerHouses = [[32, 10], [32, -10], [-32, 10], [-32, -10],
    [10, 32], [-10, 32], [10, -32], [-10, -32]];
  for (const [x, z] of outerHouses) {
    if (!free(x, z, 2.8)) continue;
    // 回47: 外周の家は 輪郭道路の faces (路沿い) へ向ける — 家並みの列になる
    const face = Math.abs(x) > Math.abs(z)
      ? (x > 0 ? -Math.PI / 2 : Math.PI / 2)
      : (z > 0 ? Math.PI : 0);
    houseObjs.push(spawn('house', x, z, face + (rnd() - 0.5) * 0.12));
    // 門前の小道 (家の前 → 輪郭道路の歩道)
    if (Math.abs(x) > Math.abs(z)) walkBox(2.9, 1.4, Math.sign(x) * 29.25, z);
    else walkBox(1.4, 2.9, x, Math.sign(z) * 29.25);
  }
  // 店 (広場のそばと外周)
  const shopSpots = [[14.5, 7.5], [14.5, -7.5], [-14.5, 7.5], [-14.5, -7.5], [17, 30.5], [-17, -30.5]];
  for (const [x, z] of shopSpots) {
    if (free(x, z, 3.2)) spawn('shop', x, z, Math.atan2(-x, -z));
  }
  // 塔
  [[35, 35], [-35, -35]].forEach(([x, z]) => { if (free(x, z, 4.5)) spawn('tower', x, z, 0.4); });

  // 車 (路肩に停める)
  const carSpots = [
    [-13, 2.1, 0], [-17, 2.1, 0], [13, 2.1, 0], [17, 2.1, 0], [-33, 2.1, 0], [33, 2.1, 0],
    [-2.1, -13, Math.PI / 2], [-2.1, -17, Math.PI / 2], [2.1, 13, Math.PI / 2], [2.1, 17, Math.PI / 2],
    [2.1, -33, Math.PI / 2], [-2.1, 33, Math.PI / 2],
  ];
  for (const [x, z, r] of carSpots) {
    if (free(x, z, 1.8)) spawn('car', x, z, r + (rnd() - 0.5) * 0.1);
  }

  // 並木 (道のそば)
  const treeSpots = [];
  for (const x of [-40, -31, -15, 15, 31, 40]) {
    treeSpots.push([x, 4.8], [x, -4.8]);
    treeSpots.push([4.8, x], [-4.8, x]);
  }
  for (const x of [-34, -12, 12, 34]) {
    treeSpots.push([x, 28.8], [x, -28.8], [28.8, x], [-28.8, x]);
  }
  // 回115: 内側の 木を 家並みの 列の 手前 (広場と 家の 間) と 店の そばへ。
  // 前は (14,14)/(20,20) に 植えてあったが、新しい 家並みと 干渉する。
  for (const [x, z] of [[10.2, 11.6], [10.2, -11.6], [-10.2, 11.6], [-10.2, -11.6],
    [18.6, 10.8], [18.6, -10.8], [-18.6, 10.8], [-18.6, -10.8],
    [20, 4.8], [20, -4.8], [-20, 4.8], [-20, -4.8],
    [38, 4.8], [38, -4.8], [-38, 4.8], [-38, -4.8],
    [4.8, 38], [-4.8, 38], [4.8, -38], [-4.8, -38]]) {
    treeSpots.push([x, z]);
  }
  // 回150: 並木の 2 列め — 輪郭道路の 外側歩道 (27.2) に 1 列めの 外 (28.8,
  // 芝) と 半歩 ずらして 植える。1 列め (±12/±34) と 交互なので 二重の
  // 並木が 道に 沿って 続き、町が 「並木のある 町」に 読める。位置は 店
  // (17,30.5)・1 列め・街灯・塔・外周の 家と 離して 選び、12 とも free()
  // を 通る (test/town5.test.mjs が 全部 並ぶことと 重なり 無いことを 固定)。
  for (const [x, z] of [
    [6, 27.2], [30, 27.2], [38, 27.2],
    [-6, -27.2], [-30, -27.2], [-38, -27.2],
    [27.2, 8], [27.2, 30], [27.2, 38],
    [-27.2, -8], [-27.2, -30], [-27.2, -38],
  ]) {
    treeSpots.push([x, z]);
  }
  for (const [x, z] of treeSpots) {
    if (free(x, z, 1.6)) spawn('tree', x, z);
  }

  // 街灯 (広場取り巻き + 交差点)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * 11.5, z = Math.sin(a) * 11.5;
    if (free(x, z, 0.9)) spawn('streetlamp', x, z, -a + Math.PI);
  }
  for (const [x, z] of [[4.6, 4.6], [-4.6, 4.6], [4.6, -4.6], [-4.6, -4.6]]) {
    if (free(x, z, 0.9)) spawn('streetlamp', x, z, 0);
  }

  // 屋台 (広場の上・4 方向)
  for (const a of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
    const x = Math.cos(a) * 8.5, z = Math.sin(a) * 8.5;
    if (free(x, z, 1.5)) spawn('stall', x, z, -a + Math.PI / 2);
  }

  // ベンチ (広場の外周)
  for (const deg of [25, 65, 115, 155, 205, 245, 295, 335]) {
    const a = deg * Math.PI / 180;
    const x = Math.cos(a) * 9.6, z = Math.sin(a) * 9.6;
    if (free(x, z, 0.6)) spawn('bench', x, z, -a - Math.PI / 2);
  }
  // 植木鉢 (広場の内周)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * 6.2, z = Math.sin(a) * 6.2;
    if (free(x, z, 0.7)) spawn('planter', x, z);
  }
  // 花壇 (広場の four 隅・対角の角に 1 つずつ)
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    if (free(sx * 6.4, sz * 6.4, 0.5)) spawn('flowerbed', sx * 6.4, sz * 6.4, 0);
  }
  // 花壇 (歩道 ring の 4 方向・対角) — 回47: 散らしではなく 決まった位置に
  // (広場の入り口の花壇。散らしの 4 本と同じ数なので 育つ量は変わらない)
  for (const [x, z] of [[7.92, 7.92], [-7.92, 7.92], [7.92, -7.92], [-7.92, -7.92]]) {
    if (free(x, z, 0.5)) spawn('flowerbed', x, z, 0);
  }
  // 街灯 (輪郭道路と中心の道の交差点の外側)
  for (const [x, z] of [[28.6, 4.9], [-28.6, -4.9], [4.9, -28.6], [-4.9, 28.6]]) {
    if (free(x, z, 0.9)) spawn('streetlamp', x, z, Math.atan2(-x, -z));
  }
  // 看板 (道のそば) — 回47: 輪郭道路の アスファルトの上に載っていた 2 枚を
  // 路外の草の上 (歩道の外側) へ。向きは 道路の方へ
  for (const [x, z, r] of [[20, -8, 0], [-20, 8, 0], [22, 28.6, Math.PI], [-22, -28.6, 0]]) {
    if (free(x, z, 1.1)) spawn('signboard', x, z, r);
  }

  // ----- 物の列 (回30: 列が順に落ちる並び) -----
  // 小物を 1 列に並べる。穴が列に沿って動くと 1 個ずつ順に落ちる
  // (間隔 1.25m > 始めの穴の落下範囲の直径 1.2m なので、同時に落ちるのは
  // 高々 1 個)。連続で落とすと倍率が上がる (回30) のと噛み合う。
  // 量は従来どおり: 散らし (scatter) の一部を列に変えるので、
  // 小物の合計 size は変わらない (test/growth.test.mjs の境を守る)。
  // 散らしの前に置くので、散らしは列を避けて配置される。
  // 列のメンバーは「意図的に隣接」なので、互いを邪魔とは数えない
  // (free() の 0.4m 余りは固定の配置だけ against)。
  const rowSlots = []; // placed のうち列の物がいる index
  for (let ri = 0; ri < ROWS.length; ri++) {
    const row = ROWS[ri];
    const size = KINDS[row.kind];
    for (let i = 0; i < row.n; i++) {
      const x = row.x0 + row.dx * 1.25 * i;
      const z = row.z0 + row.dz * 1.25 * i;
      if (Math.abs(x) > 41 || Math.abs(z) > 41) continue;
      let ok = true;
      for (let p = 0; p < placed.length; p++) {
        if (rowSlots.includes(p)) continue; // 列の物は隣接していい
        const q = placed[p];
        if (Math.hypot(q.x - x, q.z - z) < q.r + size + 0.4) { ok = false; break; }
      }
      if (!ok) continue; // 固定の配置に邪魔された時だけスキップ
      const o = spawn(row.kind, x, z, row.rotY !== undefined ? row.rotY : 0);
      if (o) { o.rowId = ri; o.rowIndex = i; } // 回99: 列の 仲間 (chainStep が使う)
      rowSlots.push(placed.length - 1);
    }
  }

  // ばらまき (小物) — 道の上 OK の物と NG の物
  function scatter(kind, count, allowRoad) {
    let tries = 0;
    let n = 0;
    while (n < count && tries < 400) {
      tries++;
      const x = (rnd() * 2 - 1) * 38, z = (rnd() * 2 - 1) * 38;
      if (!allowRoad && onRoad(x, z, 0.5)) continue;
      if (!free(x, z, KINDS[kind])) continue;
      spawn(kind, x, z);
      n++;
    }
  }
  // 回30: 各物の一部を列 (ROWS) に回したので、散らしの数を下げる
  // ----- 動く装飾 (回32: 動く町) — 物ではない (落としたり返さない・growth にも出ない) -----
  const anim = []; // 毎フレーム呼ぶ部品の並び (main.js の frame が回す。一時停止では止まる
  const wavers = []; // 装飾の旗 (物ではない — main.js の collectWavers が集める。回67)

  // 風車 2 基 (外周・中心を向く)。はえが回る。はえは影を落とさない
  // (影マップは静止のまま — 動く物の影のズレを作らない。shadow.test の決まり)。
  function windmill(x, z, speed, phase) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(-x, -z); // 中心の方を向く
    const tower = mesh(new THREE.CylinderGeometry(0.55, 0.95, 4.4, 12), '#f2e8d8');
    tower.position.y = 2.2; g.add(tower);
    // 回61: 風車の 塔も 厚紙の 模様を 付ける (のっぺりした 面を 減らす)。
    // 装飾の 物なので holeAware ではない (従来どおり)。
    const tw = surfaceTex('cardboard');
    if (tw) { tower.material.map = tw; tower.material.needsUpdate = true; }
    const band = cyl(0.72, 0.72, 0.16, '#c25a4a', 12); band.position.y = 3.4; g.add(band);
    const door = box(0.55, 0.85, 0.1, '#8a5a3a'); door.position.set(0, 0.42, 0.9); g.add(door);
    // 回129: 風車の 戸に 木目・窓に ガラス (のっぺりした面を 減らす — mesh は 変わらない)
    const dwTex = surfaceTex('wood');
    if (dwTex) { door.material.map = dwTex; door.material.needsUpdate = true; }
    const win = box(0.32, 0.32, 0.08, '#cfe8f5'); win.position.set(0, 2.5, 0.72); g.add(win);
    const winTex = surfaceTex('glass');
    if (winTex) { win.material.map = winTex; win.material.needsUpdate = true; }
    const roof = mesh(new THREE.ConeGeometry(0.9, 1.05, 12), '#c25a4a');
    roof.position.y = 4.9; g.add(roof);
    // はえ (回る部分: 軸 + 4 枚の羽)
    const hub = new THREE.Group();
    hub.position.set(0, 4.15, 1.0);
    const axle = cyl(0.1, 0.1, 0.55, '#8a7a5a', 8);
    axle.rotation.x = Math.PI / 2; hub.add(axle);
    const blades = new THREE.Group();
    const pitchBlades = []; // 回136: 羽のピッチ (風向きの軸のまわりのねじれ)
    for (let k = 0; k < 4; k++) {
      const hold = new THREE.Group();
      hold.rotation.z = (k / 4) * Math.PI * 2;
      const blade = box(0.3, 2.5, 0.05, k % 2 ? '#f6f2e8' : '#e8b23c');
      blade.position.y = 1.5;
      blade.castShadow = false; // 動く物は影を落とさない
      // 回136 (動く町 4 周目): 羽に 少々の ピッチ (ねじれ) を 付ける —
      // 平べったい 板ではなく 本物の 風車の 帆の ような 面になる。
      // ギストと 同じ 信号 (sin(0.2t+phase))で 風が 強い時だけ ねじれる。
      blade.rotation.y = 0.3;
      pitchBlades.push(blade);
      hold.add(blade);
      blades.add(hold);
    }
    hub.add(blades);
    g.add(hub);
    // 回67: 屋根に 風向の 旗 (はためく — 物ではないので town.wavers へ)。
    // 影は 落とさない (動く物は 影を 落とさない 決まり)。
    const pole = cyl(0.03, 0.03, 0.95, '#8a7a5a', 6);
    pole.position.set(0, 5.75, 0); pole.castShadow = false; g.add(pole);
    const penn = box(0.52, 0.26, 0.02, '#e8543a');
    // 幾何を ずらして mesh の 原点を 棒に 合わせる (rotation.z が 棒の まわり)
    penn.geometry.translate(0.28, 0, 0);
    penn.position.set(0, 6.1, 0);
    penn.castShadow = false;
    penn.userData.wave = phase;
    g.add(penn);
    wavers.push(penn);
    // 回101 (動く町 3 周目): 屋根に 風見鶏 — 風向の 矢印が はえの ギストと
    // 同じ 信号で ゆっくり 振れる (風が 向く 方へ 向く 見え)。影は 落とさない。
    const vpole = cyl(0.025, 0.025, 0.7, '#8a7a5a', 6);
    vpole.position.set(0.35, 5.3, 0); vpole.castShadow = false; g.add(vpole);
    const vane = new THREE.Group();
    vane.position.set(0.35, 5.62, 0);
    const vshaft = box(0.66, 0.04, 0.04, '#c25a4a'); vshaft.castShadow = false; vane.add(vshaft);
    const vtip = mesh(new THREE.ConeGeometry(0.1, 0.26, 6), '#c25a4a');
    vtip.rotation.z = -Math.PI / 2; vtip.position.x = 0.46; vtip.castShadow = false; vane.add(vtip);
    const vtail = box(0.18, 0.18, 0.02, '#e8b23c'); vtail.position.x = -0.38; vtail.castShadow = false; vane.add(vtail);
    g.add(vane);
    scene.add(g);
    g.userData.windmill = { blades, vane, pitchBlades };
    placed.push({ x, z, r: 1.7 }); // ばらまきの物がそばに来ないように
    // 回67: ギスト — 回る 速さを ゆっくり 強く 弱く (一様に 回らない)。
    // angle = phase + speed * (time + A*sin(w*t)) は 速度が speed*(1±A*w) で 揺れる。
    // 回101: 風見鶏も 同じ ギストの 信号 (sin(0.2t+phase))で 振れる —
    // はえが 強まる時と 矢印の 振れが 合う (風が 一本の 息で 吹える 感じ)。
    anim.push((time) => {
      const gust = Math.sin(time * 0.2 + phase); // はえの ギストと 同じ 息
      blades.rotation.z = phase + speed * (time + 1.8 * gust);
      // 回136: 風が 強い時 (gust が 高い) ほど 羽の ピッチが 深くなる
      // (0.18〜0.46 rad — 帆が 風に 追う 見え。影は 落とさないまま)。
      const pitch = 0.32 + 0.14 * gust;
      for (const b of pitchBlades) b.rotation.y = pitch;
      vane.rotation.y = phase * 1.3 + 0.5 * gust
        + 0.22 * Math.sin(time * 0.061 + phase * 2.1);
    });
  }
  windmill(-37, 16, 0.55, 0.7);
  windmill(36, -18, 0.42, 2.9);

  // 木がゆれる (idle の木だけ。落ちたり縁で揺れている木はそのまま)
  // 回67: 風が 町を 横切る 揺れ — 位置から 決まる ゆっくりな 風速の 波で
  // 振幅を 変える (一本ずつ 別々に 揺れるのではなく、風が 吹いて 過ぎる 感じ)。
  // 縦 (z) だけでなく 横 (x) も 少し 揺らして 3 次的に (落下は quaternion で
  // 上書きされるので 残らない)。
  // 回101: 高い方の 重音を 足す (2.9 / 2.3 の 速い 揺れが 小さな 振幅で
  // 重なる — 葉が 風に かすめる 感じ。振幅は 小さいので 影の ズレは 出ない)。
  anim.push((time) => {
    for (const o of objects) {
      if (o.kind !== 'tree' || o.state !== 'idle') continue;
      const gust = 0.55 + 0.45 * Math.sin(time * 0.31 + o.x * 0.055 + o.z * 0.045);
      o.group.rotation.z = Math.sin(time * 1.1 + o.swayPhase) * 0.028 * gust
        + Math.sin(time * 2.9 + o.swayPhase * 2.1) * 0.007 * gust;
      o.group.rotation.x = Math.sin(time * 0.87 + o.swayPhase * 1.7) * 0.018 * gust
        + Math.sin(time * 2.3 + o.swayPhase * 1.1) * 0.005 * gust;
    }
  });

  // ----- 煙突の 煙 (回101: 動く町 3 周目) — 物ではない (scene の 飾り) -----
  // 3 軒の 煙突から 煙の 玉が 3 個ずつ 立ちのぼる (周期 3.6 秒・ずらしあり)。
  // 玉は 共有の sphere geometry (大きさは scale)・material は 玉ごとに 1 枚
  // (透明度を 個別に 変えるため)。影は 落とさない (動く物)。
  // 煙の グループは scene に 直接 置く (物の group の 外 — 焼いた geometry と
  // 混ぜない)。家は 落とされると state が idle では なくなるので、その時だけ
  // 煙も 隠れる (家ごとの 状態を 見に 行く)。
  const smokeGeo = new THREE.SphereGeometry(1, 8, 6);
  const smokeSystems = [];
  function addSmoke(o, phase) {
    const g = new THREE.Group();
    // 煙突の 上端 (家の ローカル (0.85, 3.5, -0.55) を 世界へ —
    // 家は spawn の時に 回って からは 回らないので 一度だけ 計算でよい)
    const th = o.group.rotation.y;
    const lx = 0.85, lz = -0.55;
    g.position.set(o.x + lx * Math.cos(th) + lz * Math.sin(th), 3.5,
      o.z - lx * Math.sin(th) + lz * Math.cos(th));
    const puffs = [];
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(smokeGeo, new THREE.MeshBasicMaterial({
        color: '#f4f1ea', transparent: true, opacity: 0, depthWrite: false,
      }));
      m.castShadow = false;
      g.add(m);
      puffs.push({ mesh: m, off: k / 3 });
    }
    g.userData.smoke = true;
    scene.add(g);
    smokeSystems.push({ g, puffs, phase, o });
  }
  // 家は 決まった 3 軒 (rnd を 増やさないので 配置は 従来どおり)
  [1, 5, 9].forEach((ix, k) => { if (houseObjs[ix]) addSmoke(houseObjs[ix], k * 0.37); });
  anim.push((time) => {
    for (const s of smokeSystems) {
      // 縁で揺れている間 (wobble) は 家が 立っているままなので 煙も 見える。
      // 落ち始め ('falling') と 消えた後 ('gone') だけ 隠す。
      s.g.visible = s.o.state !== 'falling' && s.o.state !== 'gone';
      if (!s.g.visible) continue;
      // 回136: 横流れの 強さを 風の 息で ゆるく 変える (風車の ギストと
      // 同じ 信号 — 町中が 一本の 風で 吹える 感じ)。0.32〜0.72 の 間。
      const wind = 0.55 + 0.45 * Math.sin(time * 0.2 + s.phase);
      for (const p of s.puffs) {
        const t = (time / 3.6 + p.off + s.phase) % 1;
        // 立ちのぼり + 風で したたむ 横流れ (+x へ 強まる) + 少々の ゆらゆら
        p.mesh.position.set(
          (0.28 + 0.44 * wind) * t * t + Math.sin(time * 0.45 + p.off * 6.28 + s.phase * 3) * 0.14 * t,
          0.15 + t * 1.8,
          Math.sin(time * 0.3 + s.phase) * 0.12 * t);
        const sc = 0.09 + t * 0.23; // 上へ 行くほど 広がる (煙が 拡散する)
        p.mesh.scale.set(sc, sc * 0.85, sc);
        // 出た時と 消える時だけ 透明 (途中で 明滅させない)
        p.mesh.material.opacity = 0.3 * Math.min(t / 0.12, 1) * (1 - Math.max(0, (t - 0.55) / 0.45));
      }
    }
  });

  // ----- 泉の 波紋 (回101: 動く町 3 周目) — 物ではない (scene の 飾り) -----
  // 泉の 水 (上端 0.57) の すぐ上に 薄い 輪 (RingGeometry — 模様は 使わない)
  // を 3 枚、違う 速さで 逆向きに 回す (視差 — 水が 動いて 見える)。
  // 泉は 物なので state !== 'idle' の時 (落とされた時)は 隠す。
  if (fountainObj) {
    const ripG = new THREE.Group();
    ripG.position.set(fountainObj.x, 0.585, fountainObj.z);
    const rings = [];
    // [内半径, 外半径, 回る速さ, 透明度] — 内ほど 明るく (泉の 中心の 水が 動いて 見える)
    [[0.55, 0.62, 0.25, 0.4], [0.85, 0.92, -0.18, 0.3], [1.15, 1.22, 0.12, 0.2]].forEach(([r0, r1, sp, op]) => {
      const hold = new THREE.Group();
      const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 36),
        new THREE.MeshBasicMaterial({
          color: '#eaf6ff', transparent: true, opacity: op,
          depthWrite: false, side: THREE.DoubleSide,
        }));
      m.rotation.x = -Math.PI / 2;
      m.castShadow = false;
      hold.add(m);
      hold.userData.sp = sp;
      ripG.add(hold);
      rings.push(hold);
    });
    ripG.userData.ripple = true;
    scene.add(ripG);
    anim.push((time) => {
      // 泉が 縁で揺れている間 (wobble)は 見える。落ち始めたら 隠れる。
      ripG.visible = fountainObj.state !== 'falling' && fountainObj.state !== 'gone';
      for (const hold of rings) hold.rotation.y = time * hold.userData.sp;
      const s = 1 + 0.03 * Math.sin(time * 0.9); // 少々の 呼吸 (波が 寄る)
      ripG.scale.set(s, 1, s);
    });
  }

  scatter('cone', 4, true);
  // 花壇は 決まった位置 (上の 4+4) にしたので 散らしは増やさない
  // ゴミ箱は 6 に絞る: 広場の角と交差点に花壇・街灯を増やしたぶん、
  // 「こもの+中物を全部落としても家に届かない」余裕 (test/growth.test.mjs) を保つ。
  scatter('trashcan', 6, false);
  scatter('mailbox', 1, false);
  scatter('bicycle', 6, false);

  return { objects, spawn, anim, wavers };
}