// park.js — 面3「遊園地」の物と配置 (回14・回50 で 2 周目・回84 で 3 周目・回118 で 4 周目)
// 専用の地形 (広場・環状の道・列車の線路) と物 (風船の束・綿あめ・券売所・
// バンカー・屋台・回る乗り物・小さな列車・大きな観覧車)。
// createTown / createHarbor と同じ形 { objects, spawn } を返す。
//
// 回118 (4 周目): 目標を 大きな観覧車 に (rules.js の STAGES[2])。
//   物の数・size・位置の仕組みは 変えない (育つ量の境 test/park.test.mjs はそのまま)。
//   - 地形の足し物 (物ではない — objects に入れない):
//     ・街灯の間の 旗飾り (4 張 — しなる 綱と 下向きの 三角の 旗 28 枚)
//     ・広場と 環状の道の間の 日よけ 4 張 (桃と黄の 縞の 天幕)
//     ・入口の 券のゲート 2 個 (回転アーム — 道を 挟む)
//   - 5 種の専用物の 細部 (件数と size は 不変):
//     ・風船の束: ひもの 集まる輪 + 砂袋の 札
//     ・屋台: 天幕のしたの あたたかい電球 3
//     ・回る乗り物: 土台の 段 2 + 柱の 輪 2
//     ・小さな列車: 前照灯の 光 + 客車の屋根の 手すり 2 本ずつ + 前面的 衝動 2
//     ・大きな観覧車: 脚の 基礎 4 + 軸の はじみ 2
//
// 回84 (3 周目): 5 種の専用物と地形を 1 段良く (物の数・size・位置は 変えない —
//   育つ量の境 test/park.test.mjs と 釣り合い test/balance.test.mjs はそのまま)。
//   - 風船の束: 風船にてんのとびら (ハイライト) + 砂袋にりぼん
//   - 屋台: カウンター前の縞のスカート + 立てためぬ board
//   - 回る乗り物: 竿の上のあたたかい電球 6 + 天幕のふちの破りひら 12
//   - 小さな列車: すくい前板 + ボイラーの手すり + 乗室の札 +
//     最後部の客車 (手すりとはためく小さな旗)
//   - 大きな観覧車: はえ沿いのあたたかい電球 16 + A 型の脚の間の渡り梁 +
//     町の中を向く乗り場と段 + 入口の札
//   - 地形: 環状の道のまわりの街灯 8 (あたたかい球) + 入口の道の両側の
//     低い fence (物ではない — objects に入れない)
//
// 回50 (2 周目): 面の 5 種の専用物の形を一段良くし、地形を面 1・2 と違う並びに。
//   - 風船の束: 風船に結び目と大きさの違い
//   - 屋台: 天幕のてっぺん + 波打つのだれ + 上の商品 + 前の札
//   - 回る乗り物: 縞の天幕 (6 分割) + 貝がらのふち + てっぺんの玉
//   - 小さな列車: 機関車を ボイラー + 煙突 + ドーム + 側棒 + 前照灯 に
//   - 大きな観覧車: A 型の脚の交差補強 + 中心のハブ + 内側の縁 + 座席の屋根
//   - 地形: 環状の道を 16 分割のさんばーすと、広場の内側の輪、花壇 8、
//     南の入口の旗柱 2 本と縞の幕 (物ではない — objects に入れない)。
//   物の数・size・位置は 1 周目と同じ (育つ量の境 test/park.test.mjs と
//   釣り合い test/balance.test.mjs はそのまま)。
import * as THREE from 'three';
import { placeRows } from './rows.js'; // 物の列の共通機械 (回65)
import { drawWood } from './textures.js'; // 木目の模様 (回153: 遊園地にも 広げる)

export const KINDS = {
  // こもの (帯: こもの ≤0.7)
  balloon: 0.5, cotton: 0.65,
  // まちの道具 (帯: ≤1.1)
  booth: 0.9, bumper: 1.0,
  // くるまときの帯 (≤1.9) — 遊園地の乗り物はここ
  stall: 1.5, merry: 1.8,
  // いえとみせの帯 (≤3.2)
  train: 2.8,
  // とうの帯 (≤4.5)
  ferris: 4.5,
};

// bench(n) が面3で使う物 (小さい物中心・乗り物も少し)
export const BENCH_KINDS = ['balloon', 'cotton', 'booth', 'bumper', 'balloon',
  'cotton', 'booth', 'bumper', 'stall', 'merry'];

// 物の列 (回65: 回30 の ROWS を面3 にも。回66 で 定義を 直し た)。
// 小物を 1.25m 間隔で並べる。穴が列に沿って動くと 1 個ずつ順に落ちる
// (連続の倍率と噛み合う)。量は従来どおり: 散らし (scatter) の一部を
// 列に変えるので 小物の合計 size は 変わらない (test/park.test の境を 守る)。
export const ROWS = [
  // 西側の 芝生 (広場と 環状の道の間・横道を 避けて) — 風船の束の列 5 本
  { kind: 'balloon', n: 5, x0: -12, z0: -4, dx: 0, dz: 1, rotY: 0 },
  // 東側の 芝生 (回る乗り物 (11,8) の北) — 綿あめの列 4 本
  { kind: 'cotton', n: 4, x0: 10, z0: -6, dx: 0, dz: 1, rotY: 0 },
];

// ---------- 色 (遊園地: 桃と黄・ミントの差し色) ----------
const COLORS = {
  balloon: ['#e8543a', '#f2c14e', '#7fc8a8', '#e88ab0'],
  cotton: ['#f2a0b5', '#a8c8e8', '#f6f2e8'],
  booth: ['#e88ab0', '#f2c14e', '#7fc8a8'],
  bumper: ['#e8543a', '#4a90c2', '#f2c14e', '#9a6ac8'],
  stall: ['#e86a5a', '#f2a63c', '#5a9ec2'],
  merry: ['#e8543a', '#f2c14e', '#e88ab0'],
  train: ['#e8543a', '#4a90c2', '#6aa84f'],
  ferris: ['#e8b23c', '#e88ab0', '#5a9ec2'],
};
const CREAM = '#f6f2e8', DARK = '#2e2a28', GLASS = '#cfe8f5';

// ---------- 木目 (回153: textures.js を 遊園地へ 広げる — 港の applyWood と 同じ作法) ----------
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
      if (!drawWood(c, 21)) return null; // 描けなければ 諦める (ゲームは 壊さない)
      woodPatternCanvas = c;
    } catch (e) { return null; }
  }
  return woodPatternCanvas;
}
// repeat は「1 枚の 模様が 何回 並ぶか」。物の 部品の uv は 面ごとに 0〜1 なので
// repeat 1 のままでよい。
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

// ---------- 部品 ----------
function M(color, opts) { return new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})); }
function mesh(geo, color, opts) { const m = new THREE.Mesh(geo, M(color)); m.castShadow = true; return m; }
// あたたかい光の球 (回84: 電球 — emissive は lampGlobe と同じ組み)
function glow(r) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8),
    M('#ffdf9e', { emissive: 0x7a5c1e }));
  m.castShadow = true;
  return m;
}
function box(w, h, d, color) { return mesh(new THREE.BoxGeometry(w, h, d), color); }
function cyl(rt, rb, h, color, seg) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 14), color); }
function sph(r, color, flat) { return mesh(new THREE.SphereGeometry(r, 10, 8), color, flat ? { flatShading: true } : undefined); }

// ---------- 物の作り手 (足は y=0) ----------
const BUILD = {
  // 風船の束 (砂袋にひもを結んだ 5 つの風船)
  balloon(c, ci) {
    const g = new THREE.Group();
    const bag = box(0.32, 0.22, 0.32, '#8a7a5a'); bag.position.y = 0.11; g.add(bag);
    const cols = [c, '#f2c14e', '#7fc8a8', '#e88ab0', CREAM];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + ci;
      const r = 0.15;
      const h = 0.95 + (k % 3) * 0.18;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const col = cols[(k + ci) % 5];
      const str = cyl(0.012, 0.012, h - 0.22, CREAM, 6);
      str.position.set(x * 0.6, (h + 0.22) / 2, z * 0.6); g.add(str);
      const br = 0.16 + (k % 2) * 0.025; // 風船の大きさを少し変える (回50)
      const b = sph(br, col, true);
      b.position.set(x, h, z); g.add(b);
      // 風船の足元の結び目 (回50: 風船として一目で分かる)
      const knot = mesh(new THREE.ConeGeometry(0.05, 0.1, 6), col);
      knot.rotation.x = Math.PI;
      knot.position.set(x, h - br - 0.03, z); g.add(knot);
      // てんのとびら (回84: 風船の左上に小さい明るい点 — 風船として読める)
      const hl = sph(0.045, '#fdf6e8');
      hl.userData.hl = true;
      hl.position.set(x - br * 0.56, h + br * 0.61, z + br * 0.41);
      g.add(hl);
    }
    // 砂袋のりぼん (回84: 前の面に向いた 2 枚の羽と真ん中の玉)
    [-1, 1].forEach((s) => {
      const bow = mesh(new THREE.ConeGeometry(0.07, 0.14, 6), c);
      bow.rotation.z = s * Math.PI / 2;
      bow.position.set(s * 0.09, 0.16, 0.17); g.add(bow);
    });
    const bowk = sph(0.04, CREAM); bowk.position.set(0, 0.16, 0.17); g.add(bowk);
    // 砂袋の りぼんすず (回153: 砂袋の 左右から 下を向く 2 本の 尾ひれ —
    // 風船が 揺れても 尾ひれが 動くので 風船の束として 一目で分かる)
    [-1, 1].forEach((s) => {
      const tail = mesh(new THREE.ConeGeometry(0.05, 0.24, 5), s > 0 ? '#e8543a' : CREAM);
      tail.rotation.x = Math.PI; // 下を向く
      tail.rotation.z = s * 0.25;
      tail.userData.rtail = true;
      tail.position.set(s * 0.14, 0.16, -0.1);
      g.add(tail);
    });
    // ひもが 集まる輪 (回118: ひもを リボンで 結んだ 所)
    const bring = mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 14), '#e8543a');
    bring.rotation.x = Math.PI / 2;
    bring.position.y = 0.5;
    bring.userData.bring = true;
    g.add(bring);
    // 砂袋の小さな札 (回118: 白い 札 — 風船の 売り物 の しるし)
    const btag = box(0.1, 0.14, 0.02, CREAM);
    btag.userData.btag = true;
    btag.position.set(0.11, 0.13, 0.165);
    btag.rotation.y = -0.3;
    g.add(btag);
    return g;
  },
  // 綿あめ (カップと綿の山)
  cotton(c) {
    const g = new THREE.Group();
    const cup = cyl(0.16, 0.12, 0.3, CREAM); cup.position.y = 0.15; g.add(cup);
    const band = cyl(0.165, 0.165, 0.08, c); band.position.y = 0.24; g.add(band);
    const stick = cyl(0.03, 0.03, 0.55, '#e8dcc8', 8); stick.position.y = 0.55; g.add(stick);
    const f1 = sph(0.24, c, true); f1.position.y = 0.9; g.add(f1);
    const f2 = sph(0.16, CREAM, true); f2.position.set(0.15, 0.98, 0.08); g.add(f2);
    const f3 = sph(0.14, c, true); f3.position.set(-0.13, 0.95, -0.07); g.add(f3);
    return g;
  },
  // 券売所 (小さな箱・とんがり屋根・窓口)
  booth(c) {
    const g = new THREE.Group();
    // 回153: 券売所の 本体に 木目 (小さな 箱が 一目で)
    const body = applyWood(box(0.95, 1.25, 0.95, c)); body.position.y = 0.62; g.add(body);
    const roof = mesh(new THREE.ConeGeometry(0.85, 0.5, 4), CREAM, { flatShading: true });
    roof.rotation.y = Math.PI / 4; roof.position.y = 1.5; g.add(roof);
    const win = box(0.55, 0.45, 0.05, GLASS); win.position.set(0, 0.85, 0.49); g.add(win);
    const awn = box(0.75, 0.06, 0.35, '#f2c14e'); awn.position.set(0, 1.16, 0.6); awn.rotation.x = 0.3; g.add(awn);
    return g;
  },
  // バンカー (子ども乗りのバンカー車・ゴムふちと つえ)
  bumper(c) {
    const g = new THREE.Group();
    const rim = mesh(new THREE.TorusGeometry(0.6, 0.15, 10, 20), DARK);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.17; g.add(rim);
    const body = box(1.0, 0.4, 0.82, c); body.position.y = 0.44; g.add(body);
    const nose = box(0.25, 0.28, 0.6, c); nose.position.set(0.6, 0.4, 0); g.add(nose);
    const seat = box(0.38, 0.34, 0.48, DARK); seat.position.set(-0.18, 0.78, 0); g.add(seat);
    const pole = cyl(0.03, 0.03, 0.95, '#6a6258', 8); pole.position.set(-0.32, 1.3, 0); g.add(pole);
    const ball = sph(0.08, '#f2c14e'); ball.position.set(-0.32, 1.8, 0); g.add(ball);
    return g;
  },
  // 屋台 (カウンター・縞の日よけ・旗)
  stall(c, ci) {
    const g = new THREE.Group();
    // 回153: カウンターと 上面に 木目 (板の 継ぎ目が 乗る — 屋台の 台が 一目で)
    const counter = applyWood(box(1.9, 1.0, 1.1, CREAM)); counter.position.y = 0.5; g.add(counter);
    const top = applyWood(box(2.0, 0.08, 1.2, '#c9a05a')); top.position.y = 1.04; g.add(top);
    [[-0.85, -0.5], [0.85, -0.5], [-0.85, 0.5], [0.85, 0.5]].forEach((p) => {
      const pole = cyl(0.04, 0.04, 1.25, '#8a7a5a', 8); pole.position.set(p[0], 1.65, p[1]); g.add(pole);
    });
    // 縞の日よけ (5 本の帯)
    for (let i = 0; i < 5; i++) {
      const s = box(0.44, 0.08, 1.55, i % 2 ? CREAM : c);
      s.position.set(-0.88 + i * 0.44, 2.3, 0); g.add(s);
    }
    // てっぺんの小さなてんじょう (回50: 屋台の天幕が一目で分かる)
    const peak = mesh(new THREE.ConeGeometry(1.42, 0.5, 4), c, { flatShading: true });
    peak.rotation.y = Math.PI / 4; peak.position.y = 2.58; g.add(peak);
    const valance = box(2.2, 0.22, 0.05, c); valance.position.set(0, 2.16, 0.78); g.add(valance);
    // 波打つのだれ (回50: 6 個の小さな玉が交互の色)
    for (let i = 0; i < 6; i++) {
      const sc = sph(0.1, i % 2 ? CREAM : c, true);
      sc.position.set(-0.9 + i * 0.36, 2.04, 0.78); g.add(sc);
    }
    // カウンターの上の商品 (回50: コップ 2 とおかし箱)
    const cup1 = cyl(0.09, 0.07, 0.18, '#e8543a', 10); cup1.position.set(-0.5, 1.17, 0.2); g.add(cup1);
    const cup2 = cyl(0.09, 0.07, 0.18, '#7fc8a8', 10); cup2.position.set(-0.18, 1.17, -0.18); g.add(cup2);
    const goods = box(0.3, 0.22, 0.3, '#f2c14e'); goods.position.set(0.45, 1.19, 0.1); g.add(goods);
    // 前の札 (回50: 白い丸札と色の点)
    const sign = cyl(0.3, 0.3, 0.06, CREAM, 16); sign.rotation.x = Math.PI / 2;
    sign.position.set(0, 1.62, 0.56); g.add(sign);
    const dot = cyl(0.15, 0.15, 0.07, c, 12); dot.rotation.x = Math.PI / 2;
    dot.position.set(0, 1.62, 0.58); g.add(dot);
    // カウンター前の縞のスカート (回84: 5 本の交互の帯)
    for (let i = 0; i < 5; i++) {
      const sk = box(0.36, 0.62, 0.05, i % 2 ? CREAM : c);
      sk.userData.skirt = true;
      sk.position.set(-0.72 + i * 0.36, 0.55, 0.575); g.add(sk);
    }
    // カウンターに立てためぬ board (回84: 白い札と色の上と 3 本の帯)
    const menu = box(0.4, 0.5, 0.04, CREAM);
    menu.userData.menu = true;
    menu.position.set(0.72, 1.35, 0.25); menu.rotation.x = -0.12; g.add(menu);
    const mframe = box(0.46, 0.06, 0.06, c); mframe.position.set(0.72, 1.62, 0.21); g.add(mframe);
    for (let i = 0; i < 3; i++) {
      const md = box(0.26, 0.05, 0.02, i % 2 ? c : '#f2c14e');
      md.position.set(0.72, 1.44 - i * 0.12, 0.29); g.add(md);
    }
    // もくばこの 商品 (回153: カウンターのそばの 木箱と 中の 商品 2)
    const crate = applyWood(box(0.52, 0.36, 0.42, '#c9a05a'));
    crate.userData.crate = true;
    crate.position.set(-1.32, 0.18, 0.25);
    crate.rotation.y = 0.3;
    g.add(crate);
    const cg1 = sph(0.09, '#e8543a', true); cg1.position.set(-1.4, 0.42, 0.18); g.add(cg1);
    const cg2 = sph(0.08, '#7fc8a8', true); cg2.position.set(-1.22, 0.41, 0.32); g.add(cg2);
    // 天幕のしたにさがった あたたかい電球 3 (回118: 屋台が 夜でも 光る)
    for (let i = 0; i < 3; i++) {
      const bl = glow(0.07);
      bl.userData.sbulb = true;
      bl.position.set(-0.6 + i * 0.6, 2.02, 0.66);
      g.add(bl);
    }
    const fp = cyl(0.025, 0.025, 0.5, '#8a7a5a', 6); fp.position.set(0, 3.0, 0); g.add(fp);
    const flag = box(0.34, 0.2, 0.03, '#f2c14e'); flag.position.set(0.18, 3.18, 0); g.add(flag);
    flag.userData.wave = ci * 1.3; // はためく目印 (回32: main.js の wavers が回す)
    return g;
  },
  // 回る乗り物 (中心の柱・上与え・まわりの小さな車 6 台)
  merry(c, ci) {
    const g = new THREE.Group();
    // 回153: 土台の 平台に 木目 + ふちの 黄の輪 (平台が 一目で)
    const base = applyWood(cyl(1.6, 1.7, 0.3, '#e8dcc8', 20)); base.position.y = 0.15; g.add(base);
    const mbrim = mesh(new THREE.TorusGeometry(1.7, 0.06, 8, 28), '#f2c14e');
    mbrim.rotation.x = Math.PI / 2;
    mbrim.userData.mbrim = true;
    mbrim.position.y = 0.3;
    g.add(mbrim);
    const pole = cyl(0.12, 0.12, 2.5, CREAM, 10); pole.position.y = 1.5; g.add(pole);
    // 天幕: 縞の 6 分割 (回50: まわりの乗り物の天幕が一目で分かる)
    for (let k = 0; k < 6; k++) {
      const seg = mesh(new THREE.ConeGeometry(1.9, 0.9, 8, 1, false,
        (k / 6) * Math.PI * 2, Math.PI * 2 / 6), k % 2 ? CREAM : c);
      seg.position.y = 2.95; g.add(seg);
    }
    const trim = cyl(1.92, 1.92, 0.1, CREAM, 12); trim.position.y = 2.52; g.add(trim);
    // 貝がらのふち (回50: 12 個の小さな玉が交互の色)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const sc = sph(0.12, k % 2 ? CREAM : c, true);
      sc.position.set(Math.cos(a) * 1.88, 2.44, Math.sin(a) * 1.88); g.add(sc);
    }
    // 土台の段 2 (回118: 乗るための あがき — 低い段が はなれ)
    const mstep1 = cyl(0.75, 0.8, 0.14, '#d8ccb8', 14);
    mstep1.userData.mstep = true;
    mstep1.position.set(0, 0.07, 2.15);
    g.add(mstep1);
    const mstep2 = cyl(0.65, 0.7, 0.14, '#e8dcc8', 14);
    mstep2.userData.mstep = true;
    mstep2.position.set(0, 0.21, 1.85);
    g.add(mstep2);
    // 中央の柱の輪 2 (回118: 柱の 装飾)
    [1.0, 2.0].forEach((y) => {
      const pr = mesh(new THREE.TorusGeometry(0.17, 0.045, 8, 16), '#f2c14e');
      pr.rotation.x = Math.PI / 2;
      pr.position.y = y;
      pr.userData.mpring = true;
      g.add(pr);
    });
    // てっぺんの玉と旗 (回50)
    const fin = sph(0.14, '#f2c14e'); fin.position.y = 3.46; g.add(fin);
    const fp = cyl(0.03, 0.03, 0.45, '#8a7a5a', 6); fp.position.y = 3.75; g.add(fp);
    const flag = box(0.3, 0.18, 0.03, '#f2c14e'); flag.position.set(0.16, 3.92, 0); g.add(flag);
    flag.userData.wave = ci * 0.9; // はためく目印 (回32)
    // 天幕のふちの破りひら (回84: 12 個の下向きの小さな三角 — 天幕がひらひら)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + Math.PI / 12;
      const pen = mesh(new THREE.ConeGeometry(0.11, 0.22, 3), k % 2 ? CREAM : c);
      pen.rotation.x = Math.PI;
      pen.position.set(Math.cos(a) * 1.92, 2.3, Math.sin(a) * 1.92);
      pen.userData.pennant = true;
      g.add(pen);
    }
    // まわりの車 (動物は出さない — 小さな車だけ) — 回る部品 (回32)
    const spin = new THREE.Group();
    const seatCols = [c, '#f2c14e', '#7fc8a8'];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + ci * 0.3;
      const car = box(0.5, 0.42, 0.5, seatCols[k % 3]);
      car.position.set(Math.cos(a) * 1.25, 0.55, Math.sin(a) * 1.25);
      spin.add(car);
      const rod = cyl(0.025, 0.025, 1.9, CREAM, 6);
      rod.position.set(Math.cos(a) * 1.25, 1.7, Math.sin(a) * 1.25);
      spin.add(rod);
      // 竿の上のあたたかい電球 (回84: 回ると光がまわる)
      const bulb = glow(0.09);
      bulb.userData.bulb = true;
      bulb.position.set(Math.cos(a) * 1.25, 2.62, Math.sin(a) * 1.25);
      spin.add(bulb);
    }
    g.add(spin);
    g.userData.spin = spin; // 回る乗り物の部品 (createPark の anim が回す)
    return g;
  },
  // 小さな列車 (機関車 + 客車 2 両)
  train(c, ci) {
    const g = new THREE.Group();
    const carCol = COLORS.train[(ci + 1) % COLORS.train.length];
    // 機関車 (回50: ボイラー + 煙突 + ドーム + 側棒 + 前照灯 — 列車として一目で分かる)
    const frame = box(2.3, 0.5, 1.25, c); frame.position.set(-1.9, 0.5, 0); g.add(frame);
    const boiler = cyl(0.44, 0.44, 1.5, c, 12);
    boiler.rotation.z = Math.PI / 2; boiler.position.set(-1.75, 1.1, 0); g.add(boiler);
    const smokebox = cyl(0.46, 0.46, 0.3, DARK, 12);
    smokebox.rotation.z = Math.PI / 2; smokebox.position.set(-0.95, 1.1, 0); g.add(smokebox);
    const chim = cyl(0.12, 0.16, 0.5, DARK, 10); chim.position.set(-1.2, 1.7, 0); g.add(chim);
    const chimTop = cyl(0.19, 0.19, 0.12, DARK, 10); chimTop.position.set(-1.2, 1.97, 0); g.add(chimTop);
    const dome = sph(0.2, '#f2c14e'); dome.position.set(-1.85, 1.5, 0); g.add(dome);
    const cab = box(0.95, 1.0, 1.35, CREAM); cab.position.set(-2.7, 1.35, 0); g.add(cab);
    const cabRoof = box(1.1, 0.12, 1.5, c); cabRoof.position.set(-2.7, 1.92, 0); g.add(cabRoof);
    const cabWin = box(0.5, 0.4, 0.05, GLASS); cabWin.position.set(-2.7, 1.5, 0.69); g.add(cabWin);
    // 炭たき (回153: 乗室の うしろの 黒い箱と 石炭 3 — 機関車の しっぽが 一目で)
    const coalbox = box(0.7, 0.5, 1.2, DARK);
    coalbox.userData.coalbox = true;
    coalbox.position.set(-3.55, 0.75, 0); g.add(coalbox);
    [[-3.7, 0.28], [-3.45, -0.2], [-3.3, 0.3]].forEach((p, i) => {
      const ck = sph(0.16 + (i % 2) * 0.03, '#1c1a18', true);
      ck.userData.coal = true;
      ck.position.set(p[0], 1.05, p[1]);
      g.add(ck);
    });
    // くちべえ (回153: ドームの そばの 小さな 笛 — 列車の 顔の 上)
    const wh = cyl(0.05, 0.06, 0.18, '#f2c14e', 8);
    wh.userData.whistle = true;
    wh.position.set(-1.85, 1.78, 0.14); g.add(wh);
    const whb = sph(0.05, '#e8543a'); whb.position.set(-1.85, 1.9, 0.14); g.add(whb);
    const lamp = box(0.16, 0.16, 0.2, '#f2c14e'); lamp.position.set(-0.78, 1.62, 0); g.add(lamp);
    // 前照灯の あたたかい光 (回118: 列車の 顔が 光る)
    const hlamp = glow(0.09);
    hlamp.userData.hlamp = true;
    hlamp.position.set(-0.66, 1.62, 0);
    g.add(hlamp);
    const beam = box(0.14, 0.34, 1.3, c); beam.position.set(-0.72, 0.55, 0); g.add(beam);
    // 車輪と側棒 (回50)
    [[-2.7, 0.64], [-1.5, 0.64], [-2.7, -0.64], [-1.5, -0.64]].forEach((p) => {
      const w = cyl(0.3, 0.3, 0.12, DARK, 12); w.rotation.x = Math.PI / 2;
      w.position.set(p[0], 0.3, p[1]); g.add(w);
    });
    [0.72, -0.72].forEach((z) => {
      const rod = box(1.5, 0.07, 0.05, '#8a7a5a'); rod.position.set(-2.1, 0.3, z); g.add(rod);
    });
    // 客車 2 両
    [0.3, 2.5].forEach((x) => {
      const car = box(1.7, 0.8, 1.15, carCol); car.position.set(x, 0.75, 0); g.add(car);
      const roof = box(1.85, 0.12, 1.3, CREAM); roof.position.set(x, 1.21, 0); g.add(roof);
      [-0.4, 0.4].forEach((dx) => {
        const w1 = box(0.4, 0.35, 0.05, GLASS); w1.position.set(x + dx, 0.85, 0.59); g.add(w1);
      });
      [x - 0.55, x + 0.55].forEach((wx) => {
        const w = cyl(0.24, 0.24, 0.1, DARK, 12); w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.24, 0.55); g.add(w);
        const w2 = cyl(0.24, 0.24, 0.1, DARK, 12); w2.rotation.x = Math.PI / 2;
        w2.position.set(wx, 0.24, -0.55); g.add(w2);
      });
    });
    // すくい前板 (回84: 奔ばりのしたに傾いた板 — 列車の前面として一目で分かる)
    const plow = box(0.5, 0.42, 1.15, c);
    plow.userData.plow = true;
    plow.position.set(-0.82, 0.28, 0); plow.rotation.z = -0.55; g.add(plow);
    // ボイラー_SIDE の手すり (回84)
    [0.46, -0.46].forEach((z) => {
      const hr = cyl(0.025, 0.025, 1.4, '#8a7a5a', 6);
      hr.rotation.z = Math.PI / 2; hr.position.set(-1.75, 1.35, z); g.add(hr);
    });
    // 乗室の札 (回84: 白い小さな札)
    const plate = box(0.3, 0.18, 0.03, CREAM);
    plate.userData.plate = true;
    plate.position.set(-2.7, 1.75, 0.7); g.add(plate);
    // 客車の屋根の てすり (回118: 1 両に 2 本 — 屋根が 乗室の 屋根と 分かる)
    [0.3, 2.5].forEach((x) => {
      [0.55, -0.55].forEach((z) => {
        const hr = box(1.5, 0.045, 0.045, '#8a7a5a');
        hr.userData.proil = true;
        hr.position.set(x, 1.5, z);
        g.add(hr);
        [x - 0.6, x + 0.6].forEach((px) => {
          const pp = cyl(0.022, 0.022, 0.24, '#8a7a5a', 6);
          pp.position.set(px, 1.38, z);
          g.add(pp);
        });
      });
    });
    // 機関車の 前面的 衝動 2 (回118: 前面の 下端の 小さな 円柱)
    [0.4, -0.4].forEach((z) => {
      const bf = cyl(0.09, 0.09, 0.14, DARK, 10);
      bf.rotation.z = Math.PI / 2;
      bf.userData.buffer = true;
      bf.position.set(-0.6, 0.55, z);
      g.add(bf);
    });
    // 連結棒
    const link = box(0.55, 0.06, 0.06, DARK); link.position.set(-0.75, 0.45, 0); g.add(link);
    const link2 = box(0.55, 0.06, 0.06, DARK); link2.position.set(1.45, 0.45, 0); g.add(link2);
    // 最後部の客車 (回84: 手すりとはためく小さな旗 — 列車のしめくくり)
    const co = box(1.35, 0.7, 1.15, '#e8543a');
    co.userData.caboose = true;
    co.position.set(4.3, 0.72, 0); g.add(co);
    const coRoof = box(1.5, 0.1, 1.3, CREAM); coRoof.position.set(4.3, 1.12, 0); g.add(coRoof);
    const coWin = box(0.4, 0.32, 0.05, GLASS); coWin.position.set(4.3, 0.82, 0.59); g.add(coWin);
    [[3.72, 0.5], [4.88, 0.5], [3.72, -0.5], [4.88, -0.5]].forEach((p) => {
      const rp = cyl(0.025, 0.025, 0.3, '#8a7a5a', 6);
      rp.position.set(p[0], 1.32, p[1]); g.add(rp);
    });
    [0.5, -0.5].forEach((z) => {
      const rail = box(1.3, 0.04, 0.04, '#8a7a5a'); rail.position.set(4.3, 1.46, z); g.add(rail);
    });
    [3.85, 4.75].forEach((wx) => {
      const w = cyl(0.22, 0.22, 0.1, DARK, 12); w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.22, 0.55); g.add(w);
      const w2 = cyl(0.22, 0.22, 0.1, DARK, 12); w2.rotation.x = Math.PI / 2;
      w2.position.set(wx, 0.22, -0.55); g.add(w2);
    });
    const link3 = box(0.5, 0.06, 0.06, DARK); link3.position.set(3.45, 0.45, 0); g.add(link3);
    const cfp = cyl(0.02, 0.02, 0.4, '#8a7a5a', 6); cfp.position.set(4.3, 1.36, 0); g.add(cfp);
    const cflag = box(0.26, 0.16, 0.03, '#f2c14e'); cflag.position.set(4.44, 1.5, 0); g.add(cflag);
    cflag.userData.wave = ci * 0.8 + 0.5; // はためく目印 (回32)
    return g;
  },
  // 大きな観覧車 (A 型の支え・はえの車 8 席)
  ferris(c) {
    const g = new THREE.Group();
    const base = box(4.6, 0.4, 3.6, '#c8b8a0'); base.position.y = 0.2; g.add(base);
    // A 型の支え (左右 2 組・はえは x-y 平面)
    [-1.35, 1.35].forEach((z) => {
      [-1, 1].forEach((s) => {
        const leg = box(0.28, 5.5, 0.28, c);
        leg.position.set(s * 1.1, 2.75, z);
        leg.rotation.z = s * 0.415;
        g.add(leg);
      });
    });
    // A 型の脚の間の交差補強 (回50: 脚が 1 本ずつではなく組みに見える)
    [-1.35, 1.35].forEach((z) => {
      const b1 = box(3.3, 0.14, 0.14, CREAM); b1.position.set(0, 1.5, z); g.add(b1);
      const b2 = box(2.0, 0.14, 0.14, CREAM); b2.position.set(0, 3.0, z); g.add(b2);
    });
    // 前後の A 型の脚の間の渡り梁 (回84: 脚のしたに 2 段 — 組みが組みに見える)
    [[4.2, 0.46], [2.2, 1.34]].forEach((p) => {
      [-1, 1].forEach((s) => {
        const cb = box(0.12, 0.12, 2.8, CREAM);
        cb.position.set(s * p[1], p[0], 0); g.add(cb);
      });
    });
    const hubY = 5.2;
    // はえ (縁の torus と 8 本の spokes) — 回る部品 (回32)
    const wheel = new THREE.Group();
    wheel.position.y = hubY;
    const rim = mesh(new THREE.TorusGeometry(3.4, 0.12, 10, 36), CREAM);
    wheel.add(rim);
    // 内側の縁 (回50: はえに奥行きが出る)
    const rim2 = mesh(new THREE.TorusGeometry(1.7, 0.07, 8, 24), c);
    wheel.add(rim2);
    for (let k = 0; k < 4; k++) {
      const spoke = box(0.09, 6.8, 0.09, CREAM);
      spoke.rotation.z = (k / 4) * Math.PI;
      wheel.add(spoke);
    }
    // はえ沿いのあたたかい電球 (回84: 16 個 — はえと一緒に回る)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + Math.PI / 16;
      const bl = glow(0.09);
      bl.userData.fbulb = true;
      bl.position.set(Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0.2);
      wheel.add(bl);
    }
    g.add(wheel);
    // 中心のハブ (回50: 軸のまわりの受け)
    const hubDisc = cyl(0.5, 0.5, 0.6, '#8a7a5a', 12);
    hubDisc.rotation.x = Math.PI / 2; hubDisc.position.y = hubY; g.add(hubDisc);
    // はりの中心の軸
    const axle = cyl(0.22, 0.22, 2.9, '#8a7a5a', 10);
    axle.rotation.x = Math.PI / 2; axle.position.y = hubY; g.add(axle);
    // 座席のはしご (8 つ・縁にぶら下がる小さな箱。上で回るとつり下がったまま)
    const cabCols = [c, '#f2c14e', '#7fc8a8', '#e88ab0'];
    const cabins = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const cab = box(0.6, 0.55, 0.6, cabCols[k % 4]);
      cab.position.set(Math.cos(a) * 3.4, hubY + Math.sin(a) * 3.4 - 0.42, 0);
      // 座席の小さな屋根 (回50: 子 mesh として回りまわりについてくる)
      const cabRoof = box(0.68, 0.08, 0.68, CREAM);
      cabRoof.position.y = 0.31; cab.add(cabRoof);
      g.add(cab);
      cabins.push(cab);
    }
    // 脚のふとの 基礎 4 (回118: 支えが 土台に 立つ)
    [[2.21, 1.35], [2.21, -1.35], [-2.21, 1.35], [-2.21, -1.35]].forEach((p) => {
      const ft = box(0.55, 0.26, 0.55, '#b8a888');
      ft.userData.foot = true;
      ft.position.set(p[0], 0.52, p[1]);
      g.add(ft);
    });
    // 軸の両端の はじみ 2 (回118: 黄の小さな 玉 — 軸の 止まり)
    [1.45, -1.45].forEach((z) => {
      const hc = sph(0.26, '#f2c14e');
      hc.userData.hubcap = true;
      hc.position.set(0, hubY, z);
      g.add(hc);
    });
    // 乗り場と段 (回84: 町の中を向いた側 — spawn の rotY が中心を向く)
    const plat = box(2.4, 0.28, 1.5, '#e8dcc8');
    plat.userData.platform = true;
    plat.position.set(0, 0.5, 2.35); g.add(plat);
    const step1 = box(1.6, 0.16, 0.5, '#d8ccb8'); step1.position.set(0, 0.34, 3.25); g.add(step1);
    const step2 = box(1.6, 0.16, 0.5, '#d8ccb8'); step2.position.set(0, 0.18, 3.7); g.add(step2);
    // 乗り場の くいりてすり (回153: 平台の そばの 支柱 4 と てすり 2 —
    // ならぶ 所が 一目で。段の 真ん前 (x 0) は 空けて 通れる)
    [[1.12, 1.75], [1.12, 2.95], [-1.12, 1.75], [-1.12, 2.95]].forEach((p) => {
      const qp = cyl(0.045, 0.045, 0.5, '#8a7a5a', 6);
      qp.userData.qrail = true;
      qp.position.set(p[0], 0.89, p[1]);
      g.add(qp);
    });
    [1.12, -1.12].forEach((x) => {
      [1.05, 0.85].forEach((y) => {
        const ql = cyl(0.03, 0.03, 1.2, '#e8dcc8', 6);
        ql.rotation.x = Math.PI / 2;
        ql.position.set(x, y, 2.35);
        g.add(ql);
      });
    });
    // 入口の札 (回84: 白い札と色の点 — 乗り場のそば)
    const sp = cyl(0.05, 0.05, 1.3, '#8a7a5a', 6); sp.position.set(1.6, 0.65, 2.9); g.add(sp);
    const sb = box(0.9, 0.55, 0.06, CREAM);
    sb.userData.esign = true;
    sb.position.set(1.6, 1.35, 2.9); g.add(sb);
    const sd = cyl(0.14, 0.14, 0.08, c, 10); sd.rotation.x = Math.PI / 2;
    sd.position.set(1.6, 1.35, 2.95); g.add(sd);
    g.userData.ferris = { wheel, cabins, hubY }; // createPark の anim が回す
    return g;
  },
};

// ---------- 遊園地をつくる ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 中央の広場・環状の道・4 方向の横道・南の入口道・列車の線路 (全部 holeAware)
export function createPark(scene, holeAware, stage) {
  const objects = [];
  let id = 1;
  const rnd = mulberry32(20261218);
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
    objects.push(o);
    placed.push({ x, z, r: size });
    return o;
  }

  // ----- 地形 -----
  const plazaMat = holeAware(new THREE.MeshLambertMaterial({ color: '#f0d9a8' }));
  const edgeMat = holeAware(new THREE.MeshLambertMaterial({ color: '#d8a068' }));
  const pathMat = holeAware(new THREE.MeshLambertMaterial({ color: '#e6c692' })); // 回69: いちばん黄の道 (桃と黄)
  const trackMat = holeAware(new THREE.MeshLambertMaterial({ color: '#a89a88' }));
  const railMat = holeAware(new THREE.MeshLambertMaterial({ color: '#6a6258' }));
  const tieMat = holeAware(new THREE.MeshLambertMaterial({ color: '#8a7a5a' }));
  // 回153: 枕木に 木目 (共有 material なので 1 枚で 28 本すべて — draw call は 増えない)
  { const tt = woodTex(); if (tt) { tieMat.map = tt; tieMat.needsUpdate = true; } }

  function flat(geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  function disc(r, mat, x, z, y) {
    const m = flat(new THREE.CircleGeometry(r, 48), mat, x, y, z);
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  function ring(ri, ro, mat, y) {
    const m = flat(new THREE.RingGeometry(ri, ro, 64), mat, 0, y, 0);
    m.rotation.x = -Math.PI / 2;
    return m;
  }

  // 中央の広場 (面1 の広場と違う — 黄砂地の円 + ふちの輪 + 内側の輪)
  disc(7, plazaMat, 0, 0, 0.05);
  ring(6.3, 7, edgeMat, 0.052);
  ring(3.1, 3.5, edgeMat, 0.054); // 内側の輪 (回50: 回る乗り物を囲む目印)
  // 環状の道: 16 分割のさんばーすと (回50: 面1 の格子・面2 の水と違う並び)
  const burstMat = holeAware(new THREE.MeshLambertMaterial({ color: '#f0e2c2' }));
  for (let k = 0; k < 16; k++) {
    const seg = flat(new THREE.RingGeometry(14, 16.5, 8, 1,
      (k / 16) * Math.PI * 2, Math.PI * 2 / 16), k % 2 ? pathMat : burstMat, 0, 0.02, 0);
    seg.rotation.x = -Math.PI / 2;
    seg.userData.sunburst = true;
  }
  // 広場のまわりの花壇 (回50: 桃と黄とミントの小さな円 8 個)
  const bedMats = ['#e88ab0', '#f2c14e', '#7fc8a8']
    .map((col) => holeAware(new THREE.MeshLambertMaterial({ color: col })));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const bed = disc(0.85, bedMats[k % 3],
      Math.cos(a) * 8.8, Math.sin(a) * 8.8, 0.045);
    bed.userData.flowerbed = true;
  }
  // 4 方向の横道 (広場 → 環状の道)
  flat(new THREE.BoxGeometry(3, 0.04, 7.5), pathMat, 0, 0.021, 10.5);
  flat(new THREE.BoxGeometry(3, 0.04, 7.5), pathMat, 0, 0.021, -10.5);
  flat(new THREE.BoxGeometry(7.5, 0.04, 3), pathMat, 10.5, 0.021, 0);
  flat(new THREE.BoxGeometry(7.5, 0.04, 3), pathMat, -10.5, 0.021, 0);
  // 南の入口の道 (環状の道から町の端へ)
  flat(new THREE.BoxGeometry(4, 0.04, 25), pathMat, 0, 0.021, 29);
  // 列車の線路 (砂利の帯 + 2 本のレール + 枕木)
  ring(23.5, 26.5, trackMat, 0.02);
  ring(24.2, 24.45, railMat, 0.024);
  ring(25.55, 25.8, railMat, 0.024);
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const tie = flat(new THREE.BoxGeometry(0.5, 0.035, 2.6), tieMat,
      Math.cos(a) * 25, 0.023, Math.sin(a) * 25);
    tie.rotation.y = -a;
  }

  // ----- 南の入口の門 (回50: 旗柱 2 本 + 縞の幕) -----
  // 物ではない (objects に入れない — 育つ量と釣り合いに出さない)。
  // 幕は空中なので穴は下を抜ける。旗柱は風車と同じ扱い (placed に入れてばらまきを止める)。
  function entranceFlag(x, z, phase) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pole = cyl(0.07, 0.09, 4.2, '#8a7a5a', 8); pole.position.y = 2.1; g.add(pole);
    const cap = sph(0.12, '#f2c14e'); cap.position.y = 4.25; g.add(cap);
    const pen = box(0.55, 0.32, 0.03, '#e8543a');
    pen.position.set(0.3, 3.85, 0); pen.userData.wave = phase; g.add(pen);
    scene.add(g);
    g.userData.entrance = true;
    placed.push({ x, z, r: 0.7 });
  }
  entranceFlag(-2.9, 24, 0.4);
  entranceFlag(2.9, 24, 2.1);
  const banner = new THREE.Group();
  banner.position.set(0, 3.5, 24);
  const banCols = ['#e8543a', '#f2c14e', '#7fc8a8', '#e88ab0'];
  for (let k = 0; k < 7; k++) {
    const s = box(0.78, 0.5, 0.04, banCols[k % 4]);
    s.position.set(-2.34 + k * 0.78, 0, 0); banner.add(s);
  }
  scene.add(banner);
  banner.userData.entrance = true;

  // ----- 環状の道のまわりの街灯 (回84: 8 本 — あたたかい球の灯) -----
  // 物ではない (objects に入れない)。placed に入れて ばらまきを止める。
  const lampGlobeMat = holeAware(new THREE.MeshLambertMaterial({
    color: '#ffe9b0', emissive: 0x8a6a20,
  }));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    // 半径 17.9: 屋台 (15.25)・券売所 (18)・バンカー (20) のどれも
    // 0.3m 以上の余裕で収まる (free() の弾きを 0 に する 半径)。
    const x = Math.cos(a) * 17.9, z = Math.sin(a) * 17.9;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pole = cyl(0.06, 0.09, 3.1, '#8a7a5a', 8); pole.position.y = 1.55; g.add(pole);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), lampGlobeMat);
    globe.position.y = 3.25; g.add(globe);
    const cap = mesh(new THREE.ConeGeometry(0.2, 0.18, 8), '#e8543a');
    cap.position.y = 3.5; g.add(cap);
    scene.add(g);
    g.userData.lamp = true;
    placed.push({ x, z, r: 0.5 });
  }

  // ----- 街灯の間の旗飾り (回118: 4 張 — しなる綱と 下向きの三角の旗) -----
  // 物ではない (objects に入れない)。旗は空中なので穴は下を抜ける。
  // 街灯 (半径 17.9・角度 22.5°+45°k) の 偶数の間 (0-1・2-3・4-5・6-7) に 渡す。
  const garlandCols = ['#e8543a', '#f2c14e', '#7fc8a8', '#e88ab0'];
  for (const k of [0, 2, 4, 6]) {
    const a0 = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const a1 = ((k + 1) / 8) * Math.PI * 2 + Math.PI / 8;
    const p0 = new THREE.Vector3(Math.cos(a0) * 17.9, 3.0, Math.sin(a0) * 17.9);
    const p1 = new THREE.Vector3(Math.cos(a1) * 17.9, 3.0, Math.sin(a1) * 17.9);
    const N = 8; // 綱の区画 8 → 吊る旗 7 枚 (端は街灯に つながる)
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const p = p0.clone().lerp(p1, t);
      p.y -= 0.75 * Math.sin(Math.PI * t); // 真ん中で しなる (たわみ)
      pts.push(p);
    }
    const g = new THREE.Group();
    for (let i = 0; i < N; i++) {
      const a = pts[i], b = pts[i + 1];
      const rope = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, a.distanceTo(b)),
        M('#8a7a5a'));
      rope.position.copy(a).lerp(b, 0.5);
      rope.lookAt(b);
      rope.userData.grope = true;
      g.add(rope);
    }
    for (let i = 1; i < N; i++) {
      const pen = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 3),
        M(garlandCols[i % 4]));
      pen.rotation.x = Math.PI; // 下を向く (回る乗り物の破りひらと同じ)
      pen.position.copy(pts[i]);
      pen.position.y -= 0.14;
      pen.userData.gpennant = true;
      g.add(pen);
    }
    scene.add(g);
    g.userData.garland = true;
  }

  // ----- 広場と環状の道の間の 日よけ 4 張 (回118: 縞の天幕 — 物ではない) -----
  // 対角 (45°/135°/225°/315°・半径 10) に 置く — 横道 (軸)・花壇 (8.8)・
  // 回る乗り物 ((0,0)/(-10,-9)/(11,8))と 0.4m 以上の余裕 (手計算で 確認)。
  // 柱は placed に入れて ばらまきを止める (天幕は 空中なので 穴は 下を抜ける)。
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const x = Math.cos(a) * 10, z = Math.sin(a) * 10;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pole = cyl(0.05, 0.06, 2.4, '#8a7a5a', 8); pole.position.y = 1.2; g.add(pole);
    const canopyCol = k % 2 ? '#e88ab0' : '#f2c14e'; // 桃と黄の 交互 (面3 の 組み)
    for (let s = 0; s < 8; s++) {
      const seg = mesh(new THREE.ConeGeometry(1.35, 0.55, 8, 1, false,
        (s / 8) * Math.PI * 2, Math.PI * 2 / 8), s % 2 ? CREAM : canopyCol);
      seg.position.y = 2.35;
      seg.userData.pseg = true;
      g.add(seg);
    }
    const fin = sph(0.12, '#e8543a'); fin.position.y = 2.72; g.add(fin);
    scene.add(g);
    g.userData.parasol = true;
    placed.push({ x, z, r: 0.5 });
  }

  // ----- 入口の 券のゲート 2 個 (回118: 回転アーム — 物ではない) -----
  // 入口の道 (x -2..2) を 挟む 2 本。アームは 3 本ずつ (朱と クリーム)。
  // placed に入れて ばらまきを止める (屋台 (4.8,21)・券売所 (-4.5,20)とは 3m 以上)。
  for (const gx of [-1.2, 1.2]) {
    const g = new THREE.Group();
    g.position.set(gx, 0, 21.8);
    const post = cyl(0.09, 0.11, 1.0, '#e8dcc8', 10); post.position.y = 0.5; g.add(post);
    const cap = sph(0.11, '#e8543a'); cap.position.y = 1.05; g.add(cap);
    for (let s = 0; s < 3; s++) {
      const piv = new THREE.Group();
      piv.position.y = 0.78;
      piv.rotation.y = (s / 3) * Math.PI * 2 + gx;
      const arm = box(0.06, 0.06, 0.6, s % 2 ? '#e8543a' : CREAM);
      arm.position.z = 0.3;
      arm.userData.garm = true;
      piv.add(arm);
      g.add(piv);
    }
    scene.add(g);
    g.userData.gate = true;
    placed.push({ x: gx, z: 21.8, r: 0.4 });
  }

  // ----- 入口の道の両側の低い fence (回84: 支柱と手すり — 物ではない) -----
  [-2.7, 2.7].forEach((fx) => {
    for (let k = 0; k < 4; k++) {
      const z = 26.5 + k * 3.6;
      const post = box(0.16, 0.9, 0.16, CREAM);
      post.userData.fence = true;
      post.position.set(fx, 0.45, z);
      scene.add(post);
      const pcap = sph(0.1, k % 2 ? '#e8543a' : '#f2c14e');
      pcap.position.set(fx, 0.95, z);
      scene.add(pcap);
      placed.push({ x: fx, z, r: 0.35 });
    }
    [28.3, 31.9, 35.5].forEach((z) => {
      const rail = box(0.08, 0.08, 3.6, '#e8dcc8');
      rail.position.set(fx, 0.62, z);
      scene.add(rail);
    });
  });

  // ----- 入口の fence の間の 旗飾り (回153: 支柱の 間にしなる 綱と 三角の旗) -----
  // 物ではない (objects に入れない — 育つ量と釣り合いに出さない)。
  // 綱と旗は 空中なので 穴は 下を抜ける。てすり (y 0.62) の 上を 通る
  // 高さに 収める (旗の 下端 0.73 > てすり 上端 0.66 — 交差しない)。
  const egCols = ['#e8543a', '#f2c14e', '#7fc8a8', '#e88ab0'];
  for (const fx of [-2.7, 2.7]) {
    for (let k = 0; k < 3; k++) {
      const z0 = 26.5 + k * 3.6, z1 = z0 + 3.6;
      const g = new THREE.Group();
      const N = 3; // 綱の区画 3 → 吊る旗 2 枚 (端は 支柱に つながる)
      const pts = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        pts.push(new THREE.Vector3(fx, 1.1 - 0.2 * Math.sin(Math.PI * t), z0 + (z1 - z0) * t));
      }
      for (let i = 0; i < N; i++) {
        const a = pts[i], b = pts[i + 1];
        const rope = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, a.distanceTo(b)), M('#8a7a5a'));
        rope.position.copy(a).lerp(b, 0.5);
        rope.lookAt(b);
        rope.userData.egrope = true;
        g.add(rope);
      }
      for (let i = 1; i < N; i++) {
        const pen = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 3), M(egCols[(k + i) % 4]));
        pen.rotation.x = Math.PI; // 下を向く (街灯の間の旗飾りと同じ)
        pen.position.copy(pts[i]);
        pen.position.y -= 0.09;
        pen.userData.egpen = true;
        g.add(pen);
      }
      scene.add(g);
      g.userData.egarth = true;
    }
  }

  // ----- 物の配置 -----
  // 大きな観覧車 2 台 (北側の外周・町の見張り役。中心を向く)
  for (const [x, z] of [[-28, -22], [26, -27]]) {
    if (free(x, z, 4.5)) spawn('ferris', x, z, Math.atan2(-x, -z));
  }

  // 回る乗り物 3 台 (真ん中の広場 + 芝生の上 2 台)
  for (const [x, z] of [[0, 0], [-10, -9], [11, 8]]) {
    if (free(x, z, 1.8)) spawn('merry', x, z);
  }

  // 屋台 9 つ (環状の道の上 + 入口のそば 1 つ)
  const stallAngles = [5, 55, 115, 150, 175, 200, 240, 290, 330, 350];
  for (const deg of stallAngles) {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 15.25, z = Math.sin(a) * 15.25;
    if (free(x, z, 1.5)) spawn('stall', x, z, -a + Math.PI / 2);
  }
  if (free(4.8, 21, 1.5)) spawn('stall', 4.8, 21, Math.PI);

  // 小さな列車 6 編成 (線路の上・接線方向)
  for (const deg of [15, 95, 140, 200, 260, 320]) {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 25, z = Math.sin(a) * 25;
    if (free(x, z, 2.8)) spawn('train', x, z, -a - Math.PI / 2);
  }

  // バンカー 10 台 (環状の道と線路の間の芝生 + 入口のそば)
  for (const deg of [40, 65, 95, 145, 165, 225, 285, 305, 345]) {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 20, z = Math.sin(a) * 20;
    if (free(x, z, 1.0)) spawn('bumper', x, z);
  }
  for (const [x, z] of [[5.5, 26], [-5.5, 30], [5.5, 36]]) {
    if (free(x, z, 1.0)) spawn('bumper', x, z);
  }

  // 券売所 6 つ (環状の道の外側 + 入口)
  for (const deg of [10, 80, 130, 215, 275, 320]) {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 18, z = Math.sin(a) * 18;
    if (free(x, z, 0.9)) spawn('booth', x, z, -a - Math.PI / 2);
  }
  if (free(-4.5, 20, 0.9)) spawn('booth', -4.5, 20, Math.PI / 2);

  // ばらまき (小物・線路の帯は避ける)
  // ----- 物の列 (回65: 回30 の ROWS を面3 にも) -----
  // 散らしの前に置く (散らしは列を避けて配置される)。列の分だけ散らしを減らす。
  placeRows(ROWS, { placed, kindSize: (k) => KINDS[k], spawn,
    maxAbs: 40 });

  function scatter(kind, count) {
    let tries = 0, n = 0;
    while (n < count && tries < 600) {
      tries++;
      const x = (rnd() * 2 - 1) * 40, z = (rnd() * 2 - 1) * 40;
      const r = Math.hypot(x, z);
      if (r > 22.8 && r < 27.2) continue; // 線路の上には置かない
      if (!free(x, z, KINDS[kind])) continue;
      spawn(kind, x, z);
      n++;
    }
  }
  // 数の根拠 (test/park.test.mjs):
  //   小物だけで 車ときの帯のしきい値 (2.111) に届く量
  //   小物+中物では 列車のしきい値 (3.556) に届かない量
  //   全部落としたら 観覧車のしきい値 (5.0) に届く量
  // 回65: 風船 5 本と綿あめ 4 本を列 (ROWS) に回したので散らしを減らす (合計は同じ)。
  scatter('balloon', 21);
  scatter('cotton', 20);

  // ----- 動く装飾 (回32: 動く町) — 物と同じ list に乗るが、落としたり返しはしない -----
  const anim = [];
  for (const o of objects) {
    const f = o.group.userData.ferris;
    if (f) {
      // 観覧車はゆっくり回る (座席はつり下がったまま 1 周 ~28 秒)
      // 回67: 回る 速さを ギストで ゆっくり 揺らす (一様に 回らない) +
      // 座席が つり革の ように 少しくるく 揺れる ( Pendulum )。
      const phase = o.id * 0.7;
      anim.push((time) => {
        const th = phase + time * 0.22 + 0.06 * Math.sin(time * 0.19 + phase);
        f.wheel.rotation.z = th;
        for (let k = 0; k < f.cabins.length; k++) {
          const a = (k / 8) * Math.PI * 2 + th;
          f.cabins[k].position.set(Math.cos(a) * 3.4, f.hubY + Math.sin(a) * 3.4 - 0.42, 0);
          f.cabins[k].rotation.z = Math.sin(time * 1.25 + k * 0.9) * 0.1;
        }
      });
    }
    const spin = o.group.userData.spin;
    if (spin) {
      // 回る乗り物 (1 周 ~9 秒)
      const phase = o.id * 1.3;
      anim.push((time) => { spin.rotation.y = phase + time * 0.7; });
      // 回136 (動く町 4 周目): 乗り物 全体が 少々の 上下揺り — おもちゃの
      // 回転木馬が 息をして 浮く ように (振幅 0.035m・縦の 傾き 0.012 rad)。
      // idle の 時だけ (落下や縁の揺れは position/quaternion を 書き直すので
      // 競らない — 舟と 木と 同じ 決まり)。
      anim.push((time) => {
        if (o.state !== 'idle') return;
        o.group.position.y = 0.035 * Math.sin(time * 1.15 + phase * 2.0);
        o.group.rotation.z = 0.012 * Math.sin(time * 0.9 + phase);
      });
    }
  }

  return { objects, spawn, anim };
}