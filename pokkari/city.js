// city.js — 面5「大きなビルの街」の物と配置 (回17・回53 で 2 周目)
// 物が 500 個以上になる面。描 draw call を 300 以下に収めるため、
// 物は全部 InstancedMesh で描く:
//   - 1 種 × 1 色ごとに「部品を 1 つの geometry へ焼き付けた」InstancedMesh を 2 個置く
//     (solid = 通常・影あり / fall = 落下中・clip シェーダー・影なし)。
//   - 落下中は solid 側の instance を 0 スケールにして fall 側へ移す (回6 と同じ見え)。
//   - o.group は scene に入れない Object3D のダミー。main.js の傾き・回転の計算は
//     そのまま使え、instSync が行列を instance へ書き写す。
// 色は「夕方前の金と青いガラス」(ART)。1 種 3 色以上。
// createTown / createHarbor / createPark / createSnow と同じ形 { objects, spawn } を返す。
import * as THREE from 'three';

export const KINDS = {
  // こもの (帯: こもの ≤0.7)
  cone: 0.35, mailbox: 0.45, trashcan: 0.5, planter: 0.6, vending: 0.7,
  // まちの道具 (帯: ≤1.1)
  hydrant: 0.8, streetlamp: 0.9, signboard: 1.1,
  // くるまときの帯 (≤1.9)
  tree: 1.6, car: 1.8, bus: 1.9,
  // いえとみせの帯 (≤3.2) — building は面の目標
  shop: 2.8, building: 3.2,
  // とうの帯 (≤4.5)
  tower: 4.5,
};

// bench(n) が面5で使う物 (小さい物中心)
export const BENCH_KINDS = ['cone', 'mailbox', 'trashcan', 'planter', 'vending',
  'hydrant', 'streetlamp', 'signboard', 'tree', 'car'];

// ---------- 色 (夕方前の金と青いガラス) ----------
export const COLORS = {
  cone: ['#ef7d33', '#e8543a', '#f2a63c'],
  mailbox: ['#d9534f', '#4a7fb5', '#5a9e6f'],
  trashcan: ['#4f8f6b', '#5a7fa8', '#a85f5f'],
  planter: ['#c96f4a', '#b5651d', '#a85f5f'],
  vending: ['#e05a4e', '#4a90c2', '#e8b23c'],
  hydrant: ['#e05a4e', '#d94040', '#e8763c'],
  streetlamp: ['#5a6570', '#6b5a4f', '#4f5a65'],
  signboard: ['#4a90c2', '#e0784e', '#6aa84f'],
  tree: ['#5f9e4a', '#6fae52', '#4f8f5a'],
  car: ['#e8543a', '#4a90c2', '#f2c14e'],
  bus: ['#f2c14e', '#e8763c', '#4a90c2'],
  shop: ['#e8b23c', '#e0784e', '#6fb3c9'],
  building: ['#d8b070', '#c8a060', '#e0c080'],
  tower: ['#c89858', '#b88848', '#d8a868'],
};
const WOOD = '#a9743f', WOOD_DARK = '#7c5327';
const GLASS = '#cfe8f5';        // 車の窓
const GLASS_BLUE = '#7fb0cc';   // ビルの青いガラス
const LAMP = '#fff3b0';         // 街灯の灯 (夕方前の温かい色)
const DARK = '#2e2a28';
const STONE = '#9aa2ac';

// ---------- geometry を 1 つに焼く ----------
// parts: { geo, color, x,y,z, rx,ry,rz } を non-indexed へ変換して連結する。
// 色は頂点色として焼き込む (material は 1 種 1 枚でいいように)。
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s1 = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();

function bake(parts) {
  const pos = [], nor = [], col = [];
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    _e.set(p.rx || 0, p.ry || 0, p.rz || 0);
    _q.setFromEuler(_e);
    _v.set(p.x || 0, p.y || 0, p.z || 0);
    _m4.compose(_v, _q, _s1);
    g.applyMatrix4(_m4);
    const pa = g.attributes.position.array;
    const na = g.attributes.normal.array;
    _c.set(p.color);
    for (let i = 0; i < pa.length; i += 3) {
      pos.push(pa[i], pa[i + 1], pa[i + 2]);
      nor.push(na[i], na[i + 1], na[i + 2]);
      col.push(_c.r, _c.g, _c.b);
    }
    if (g !== p.geo) g.dispose();
    p.geo.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

// ---------- 部品 (足は y=0・形状は面1〜4 の物と同じ作り手) ----------
function P(geo, color, x, y, z, rx, ry, rz) {
  return { geo, color, x: x || 0, y: y || 0, z: z || 0, rx: rx || 0, ry: ry || 0, rz: rz || 0 };
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg) => new THREE.CylinderGeometry(rt, rb, h, seg || 12);
const cone = (r, h, seg) => new THREE.ConeGeometry(r, h, seg || 12);
const sph = (r) => new THREE.SphereGeometry(r, 10, 8);

export const PARTS = {
  cone(c) {
    return [
      P(box(0.62, 0.08, 0.62), c, 0, 0.04, 0),
      P(cone(0.26, 0.8), c, 0, 0.48, 0),
      P(cyl(0.185, 0.215, 0.09), '#f6f2e8', 0, 0.3, 0),  // 下の帯 (回53)
      P(cyl(0.155, 0.185, 0.12), '#f6f2e8', 0, 0.52, 0),
    ];
  },
  mailbox(c) {
    return [
      P(box(0.1, 0.55, 0.1), WOOD, 0, 0.27, 0),
      P(box(0.44, 0.26, 0.26), c, 0, 0.66, 0),
      P(box(0.04, 0.16, 0.04), '#f2c14e', 0.24, 0.78, 0),
    ];
  },
  trashcan(c) {
    return [
      P(cyl(0.26, 0.22, 0.65), c, 0, 0.32, 0),
      P(cyl(0.3, 0.3, 0.07), c, 0, 0.68, 0),
    ];
  },
  planter(c) {
    return [
      P(cyl(0.3, 0.22, 0.34), c, 0, 0.17, 0),
      P(sph(0.3), '#5f9e4a', 0, 0.55, 0),
      P(sph(0.07), '#e86a8a', 0.18, 0.62, 0.1),
      P(sph(0.07), '#f2c14e', -0.15, 0.66, -0.12),
      P(sph(0.07), '#f6f2e8', 0.02, 0.72, 0.18),
    ];
  },
  vending(c) {
    return [
      P(box(0.9, 1.5, 0.7), c, 0, 0.75, 0),
      P(box(0.7, 1.0, 0.05), '#f6f2e8', 0, 0.9, 0.36),
      P(box(0.5, 0.12, 0.05), DARK, 0, 0.32, 0.36),
      P(box(0.06, 1.2, 0.5), '#f6f2e8', 0.46, 0.85, 0),  // 横のパネル (回53)
      P(box(0.95, 0.08, 0.75), '#f6f2e8', 0, 1.53, 0),
    ];
  },
  hydrant(c) {
    return [
      P(cyl(0.34, 0.38, 0.12), '#5a5248', 0, 0.06, 0),
      P(cyl(0.24, 0.28, 0.62), c, 0, 0.42, 0),
      P(sph(0.24), c, 0, 0.76, 0),
      P(cyl(0.08, 0.08, 0.56, 8), '#a83a30', 0, 0.5, 0, 0, 0, Math.PI / 2),
      P(sph(0.07), '#a83a30', 0, 0.94, 0),
    ];
  },
  streetlamp(c) {
    return [
      P(cyl(0.14, 0.18, 0.12, 10), c, 0, 0.06, 0),
      P(cyl(0.05, 0.06, 2.3, 8), c, 0, 1.2, 0),
      P(box(0.5, 0.06, 0.06), c, 0.2, 2.32, 0),
      P(sph(0.14), LAMP, 0.42, 2.22, 0),
      // 回87 (3 周目): 灯の上の合皮と根元のカラーと斜めの支え
      P(cone(0.2, 0.18, 8), '#3a4048', 0.42, 2.38, 0),
      P(cyl(0.09, 0.11, 0.1, 8), '#3a4048', 0, 0.17, 0),
      P(box(0.05, 0.5, 0.05), c, 0.14, 2.12, 0, 0, 0, -0.7),
    ];
  },
  signboard(c) {
    return [
      P(box(0.07, 1.1, 0.07), WOOD_DARK, -0.5, 0.55, 0),
      P(box(0.07, 1.1, 0.07), WOOD_DARK, 0.5, 0.55, 0),
      P(box(1.25, 0.7, 0.08), c, 0, 1.35, 0),
      P(box(1.05, 0.5, 0.03), '#f6f2e8', 0, 1.35, 0.05),
    ];
  },
  tree(c) {
    return [
      P(cyl(0.13, 0.19, 0.85, 10), '#8a5a33', 0, 0.42, 0),
      P(sph(0.8), c, 0, 1.5, 0),
      P(sph(0.5), c, 0.5, 1.15, 0.22),
      P(sph(0.45), c, -0.42, 1.25, -0.25),
    ];
  },
  car(c) {
    return [
      P(box(2.9, 0.62, 1.45), c, 0, 0.62, 0),
      P(box(1.5, 0.5, 1.3), GLASS, -0.15, 1.15, 0),
      P(cyl(0.3, 0.3, 0.2, 10), DARK, 0.95, 0.3, 0.72, Math.PI / 2),
      P(cyl(0.3, 0.3, 0.2, 10), DARK, 0.95, 0.3, -0.72, Math.PI / 2),
      P(cyl(0.3, 0.3, 0.2, 10), DARK, -0.95, 0.3, 0.72, Math.PI / 2),
      P(cyl(0.3, 0.3, 0.2, 10), DARK, -0.95, 0.3, -0.72, Math.PI / 2),
      P(sph(0.09), LAMP, 1.46, 0.66, 0.45),
      P(sph(0.09), LAMP, 1.46, 0.66, -0.45),
      P(sph(0.07), '#d94040', -1.46, 0.66, 0.45),
      P(sph(0.07), '#d94040', -1.46, 0.66, -0.45),
    ];
  },
  bus(c) {
    return [
      P(box(4.6, 1.5, 1.6), c, 0, 0.95, 0),
      P(box(4.7, 0.55, 1.5), GLASS, 0, 1.35, 0),
      P(box(4.7, 0.18, 1.62), '#f6f2e8', 0, 0.75, 0),
      P(box(4.4, 0.12, 1.5), '#f6f2e8', 0, 1.78, 0),
      P(cyl(0.32, 0.32, 0.22, 10), DARK, 1.5, 0.32, 0.75, Math.PI / 2),
      P(cyl(0.32, 0.32, 0.22, 10), DARK, 1.5, 0.32, -0.75, Math.PI / 2),
      P(cyl(0.32, 0.32, 0.22, 10), DARK, -1.5, 0.32, 0.75, Math.PI / 2),
      P(cyl(0.32, 0.32, 0.22, 10), DARK, -1.5, 0.32, -0.75, Math.PI / 2),
      P(sph(0.08), LAMP, 2.32, 0.6, 0.5),
      P(sph(0.08), LAMP, 2.32, 0.6, -0.5),
      P(box(1.4, 0.24, 1.1), '#c8c8c0', -0.6, 1.96, 0),  // 屋根の換気 (回53)
    ];
  },
  shop(c) {
    return [
      P(box(4.0, 2.3, 3.0), c, 0, 1.15, 0),
      // じまの軒 (回53: 1 枚 -> 4 じま)
      P(box(0.58, 0.12, 1.1), c, -0.9, 2.0, 1.85, 0.25),
      P(box(0.58, 0.12, 1.1), '#f6f2e8', -0.3, 2.0, 1.85, 0.25),
      P(box(0.58, 0.12, 1.1), c, 0.3, 2.0, 1.85, 0.25),
      P(box(0.58, 0.12, 1.1), '#f6f2e8', 0.9, 2.0, 1.85, 0.25),
      P(box(2.6, 0.6, 0.12), '#f6f2e8', 0, 2.62, 1.4),
      P(sph(0.16), '#e8543a', 0, 2.62, 1.5),
      P(box(0.7, 1.1, 0.06), WOOD_DARK, 0, 0.55, 1.52),
      P(box(0.8, 0.8, 0.06), GLASS, -1.3, 1.2, 1.52),
      P(box(0.8, 0.8, 0.06), GLASS, 1.3, 1.2, 1.52),
      // 屋根の札 (回53)
      P(box(0.1, 0.7, 0.1), DARK, -0.7, 2.65, -0.8),
      P(box(0.1, 0.7, 0.1), DARK, 0.7, 2.65, -0.8),
      P(box(1.8, 0.6, 0.12), c, 0, 3.1, -0.8),
      P(box(1.5, 0.35, 0.06), '#f6f2e8', 0, 3.1, -0.72),
      // 回87 (3 周目): 札の 絵だけの一覧 (丸と 四角と 三角) と 戸前の 段と 窓の ひさし
      P(cyl(0.13, 0.13, 0.05, 10), '#e8543a', -0.45, 3.1, -0.67, Math.PI / 2),
      P(box(0.22, 0.22, 0.05), '#4a90c2', 0, 3.1, -0.67),
      P(cone(0.15, 0.22, 8), '#6aa84f', 0.45, 3.07, -0.67),
      P(box(0.9, 0.1, 0.4), '#b8a888', 0, 0.05, 1.85),
      P(box(0.95, 0.08, 0.4), '#e8543a', -1.3, 1.72, 1.62, 0.3),
      P(box(0.95, 0.08, 0.4), '#e8543a', 1.3, 1.72, 1.62, 0.3),
    ];
  },
  building(c) {
    const parts = [
      P(box(4.2, 5.6, 4.2), c, 0, 2.8, 0),
      P(box(4.3, 0.7, 4.3), GLASS_BLUE, 0, 1.5, 0),
      P(box(4.3, 0.7, 4.3), GLASS_BLUE, 0, 3.0, 0),
      P(box(4.3, 0.7, 4.3), GLASS_BLUE, 0, 4.5, 0),
      // 隅のピラスター 4 本 (回53)
      P(box(0.4, 5.6, 0.4), '#b09058', 1.95, 2.8, 1.95),
      P(box(0.4, 5.6, 0.4), '#b09058', -1.95, 2.8, 1.95),
      P(box(0.4, 5.6, 0.4), '#b09058', 1.95, 2.8, -1.95),
      P(box(0.4, 5.6, 0.4), '#b09058', -1.95, 2.8, -1.95),
      P(box(4.4, 0.25, 4.4), '#e8d8b8', 0, 5.7, 0),
      P(box(1.6, 0.8, 1.6), '#8a7a5a', 0, 6.1, 0),            // 屋上の換気機
      P(cyl(0.5, 0.55, 0.75, 10), '#8a7a5a', 1.35, 6.2, 1.35), // 貯水タンク (回53)
      P(cone(0.58, 0.35, 10), '#6a5a42', 1.35, 6.72, 1.35),
      P(cyl(0.05, 0.05, 1.5, 6), DARK, -1.5, 6.55, -1.5),      // アンテナ (回53)
      P(sph(0.12), '#e05a4e', -1.5, 7.35, -1.5),
      P(box(1.7, 0.12, 0.9), '#f6f2e8', 0, 1.45, 2.5),         // 入口の軒 (回53)
      P(box(1.0, 1.2, 0.06), WOOD_DARK, 0, 0.6, 2.13),
      P(box(0.9, 0.9, 0.06), GLASS, -1.35, 0.85, 2.13),        // 1 階の窓 (回53)
      P(box(0.9, 0.9, 0.06), GLASS, 1.35, 0.85, 2.13),
      // 回87 (3 周目): ガラス帯の 縦桟 (4 面 × 2 本)
      P(box(0.1, 3.7, 0.1), '#8a7a5a', 1.05, 3.0, 2.16),
      P(box(0.1, 3.7, 0.1), '#8a7a5a', -1.05, 3.0, 2.16),
      P(box(0.1, 3.7, 0.1), '#8a7a5a', 1.05, 3.0, -2.16),
      P(box(0.1, 3.7, 0.1), '#8a7a5a', -1.05, 3.0, -2.16),
      P(box(0.1, 3.7, 0.1), '#8a7a5a', 2.16, 3.0, 1.05),
      P(box(0.1, 3.7, 0.1), '#8a7a5a', 2.16, 3.0, -1.05),
      P(box(0.1, 3.7, 0.1), '#8a7a5a', -2.16, 3.0, 1.05),
      P(box(0.1, 3.7, 0.1), '#8a7a5a', -2.16, 3.0, -1.05),
      // 屋上の 胸壁 (回87)
      P(box(4.4, 0.3, 0.2), '#c8a868', 0, 5.95, 2.1),
      P(box(4.4, 0.3, 0.2), '#c8a868', 0, 5.95, -2.1),
      P(box(0.2, 0.3, 4.4), '#c8a868', 2.1, 5.95, 0),
      P(box(0.2, 0.3, 4.4), '#c8a868', -2.1, 5.95, 0),
      // 戸前の 段と 屋上の エアコン室外機 (回87)
      P(box(1.4, 0.12, 0.5), '#b8a888', 0, 0.06, 2.55),
      P(box(1.2, 0.12, 0.4), '#c8b898', 0, 0.18, 2.4),
      P(box(0.5, 0.4, 0.4), '#9a9a92', -1.35, 6.05, 0.9),
      P(box(0.5, 0.4, 0.4), '#9a9a92', -1.35, 6.05, 0.25),
    ];
    // 回121 (4 周目): 夕方前の灯る窓 (温かい色 — 白く飛ばさない)。
    // ガラス帯の間の壁 (y 2.25 / 3.75 の 2 列) に 4 面ずつ 3 扇。
    // 縦桟 (x/z ±1.05) や 隅のピラスター (±1.95) と 重ならない位置。
    for (const [y, wc] of [[2.25, '#ffd27a'], [3.75, '#ffc063']]) {
      for (const t of [-1.45, 0, 1.45]) {
        parts.push(P(box(0.5, 0.45, 0.06), wc, t, y, 2.14));
        parts.push(P(box(0.5, 0.45, 0.06), wc, t, y, -2.14));
        parts.push(P(box(0.06, 0.45, 0.5), wc, 2.14, y, t));
        parts.push(P(box(0.06, 0.45, 0.5), wc, -2.14, y, t));
      }
    }
    return parts;
  },
  tower(c) {
    const parts = [
      P(box(3.6, 0.6, 3.6), STONE, 0, 0.3, 0),
      P(box(2.8, 7.0, 2.8), c, 0, 4.1, 0),
      P(box(2.9, 0.6, 2.9), GLASS_BLUE, 0, 1.8, 0),
      P(box(2.9, 0.6, 2.9), GLASS_BLUE, 0, 3.4, 0),
      P(box(2.9, 0.6, 2.9), GLASS_BLUE, 0, 5.0, 0),
      P(box(2.9, 0.6, 2.9), GLASS_BLUE, 0, 6.6, 0),
      // 隅のバトレス 4 本 (回53)
      P(box(0.32, 6.4, 0.32), STONE, 1.42, 3.2, 1.42),
      P(box(0.32, 6.4, 0.32), STONE, -1.42, 3.2, 1.42),
      P(box(0.32, 6.4, 0.32), STONE, 1.42, 3.2, -1.42),
      P(box(0.32, 6.4, 0.32), STONE, -1.42, 3.2, -1.42),
      // 展望デッキ (回53)
      P(box(3.5, 0.35, 3.5), '#e8d8b8', 0, 7.35, 0),
      P(box(3.2, 0.5, 3.2), GLASS_BLUE, 0, 7.75, 0),
      P(cone(1.1, 1.8, 4), '#8a6248', 0, 8.9, 0, 0, Math.PI / 4),
      P(sph(0.18), '#ff9a3c', 0, 9.9, 0),
      // 入口 (回53)
      P(box(1.3, 1.5, 0.06), WOOD_DARK, 0, 0.75, 1.83),
      P(box(1.7, 0.12, 0.8), '#f6f2e8', 0, 1.65, 2.05),
      // 回87 (3 周目): デッキの 手すり柱と 隅の 尖塔と 戸前の 段
      P(box(0.1, 0.55, 0.1), '#8a7a5a', 1.62, 7.75, 1.62),
      P(box(0.1, 0.55, 0.1), '#8a7a5a', -1.62, 7.75, 1.62),
      P(box(0.1, 0.55, 0.1), '#8a7a5a', 1.62, 7.75, -1.62),
      P(box(0.1, 0.55, 0.1), '#8a7a5a', -1.62, 7.75, -1.62),
      P(cone(0.1, 0.3, 6), '#c89858', 1.62, 8.15, 1.62),
      P(cone(0.1, 0.3, 6), '#c89858', -1.62, 8.15, 1.62),
      P(cone(0.1, 0.3, 6), '#c89858', 1.62, 8.15, -1.62),
      P(cone(0.1, 0.3, 6), '#c89858', -1.62, 8.15, -1.62),
      P(box(1.6, 0.12, 0.5), '#b8a888', 0, 0.06, 2.35),
      P(box(1.4, 0.12, 0.4), '#c8b898', 0, 0.18, 2.2),
    ];
    // 回121 (4 周目): 夕方前の灯る窓 (building と同じ 2 色)。
    // ガラス帯の間の壁 (y 2.6 / 4.2 / 5.8 の 3 列) に 4 面ずつ 2 扇。
    // 隅のバトレス (±1.42) と 重ならない位置。
    for (const [y, wc] of [[2.6, '#ffd27a'], [4.2, '#ffc063'], [5.8, '#ffd27a']]) {
      for (const t of [-0.65, 0.65]) {
        parts.push(P(box(0.45, 0.4, 0.06), wc, t, y, 1.44));
        parts.push(P(box(0.45, 0.4, 0.06), wc, t, y, -1.44));
        parts.push(P(box(0.06, 0.4, 0.45), wc, 1.44, y, t));
        parts.push(P(box(0.06, 0.4, 0.45), wc, -1.44, y, t));
      }
    }
    return parts;
  },
};

// ---------- 町のつくり手 ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 道の带 (ばらまきの物が道上に置かれないように)
// 中心の十字 (半幅 3)・輪郭道路 ±24 (半幅 2.5)。
// (回19: 補助の格子 ±12 をやめた — 道の带で町の 77% が埋まり
//  物が 500 個以上入る余白がなかった。4 マス目のビルしきはそのまま開く。)
function onRoad(x, z, margin) {
  const m = margin || 0;
  return Math.abs(z) < 4.2 + m || Math.abs(x) < 4.2 + m ||
    Math.abs(Math.abs(z) - 24) < 3.9 + m || Math.abs(Math.abs(x) - 24) < 3.9 + m;
}

// 歩道の帯 (回53): 中心の十字と輪郭道路のそばに 1.2m 幅の帯を区間分けして敷く。
// 区間は中心 (|t| < 4.35) と輪郭の道+歩道の帯 (20.05 < |t| < 27.95) を避けるので
// 道・もう一方の歩道・角と重ならない (z-fight なし)。test/city2.test が検証する。
export function sidewalkRects() {
  const rects = [];
  const segs = [[-46, -27.95], [-20.05, -4.35], [4.35, 20.05], [27.95, 46]];
  // 4 本の線: 中心の道 (z=±3.7 / x=±3.7) と輪郭の道 (±20.85 と ±27.15)
  for (const c of [3.7, -3.7, 20.85, -20.85, 27.15, -27.15]) {
    for (const [a, b] of segs) {
      const len = b - a, mid = (a + b) / 2;
      rects.push({ x: mid, z: c, w: len, d: 1.2 }); // 横走りの帯
      rects.push({ x: c, z: mid, w: 1.2, d: len }); // 縦走りの帯
    }
  }
  return rects;
}

export function createCity(scene, holeAware, clipMaterial, stage) {
  const objects = [];
  let id = 1;
  const rnd = mulberry32(20261222);
  const placed = [];

  function free(x, z, r) {
    if (Math.abs(x) > 43 || Math.abs(z) > 43) return false;
    for (const p of placed) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < r + p.r + 0.4) return false;
    }
    return true;
  }

  // ----- InstancedMesh の取り分 (1 種 × 1 色ごとに solid/fall の 2 枚) -----
  const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const fallMat = clipMaterial
    ? clipMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }))
    : new THREE.MeshLambertMaterial({ vertexColors: true });
  const geoByKind = {}; // kind -> [geometry per color]
  const slotsByKind = {}; // kind -> [{ solid, fall, cap, used }] per color
  const spawnedByKind = {}; // kind -> 何個出したか (色は round-robin)
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

  for (const kind of Object.keys(KINDS)) {
    geoByKind[kind] = COLORS[kind].map((c, ci) => bake(PARTS[kind](c, ci)));
    slotsByKind[kind] = COLORS[kind].map(() => {
      const cap = 24;
      const solid = new THREE.InstancedMesh(geoByKind[kind][0], solidMat, cap);
      const fall = new THREE.InstancedMesh(geoByKind[kind][0], fallMat, cap);
      for (const m of [solid, fall]) {
        m.frustumCulled = false; // instance は町全体に散る (culling は外す)
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < cap; i++) m.setMatrixAt(i, ZERO);
        scene.add(m);
      }
      solid.castShadow = true;
      solid.receiveShadow = true;
      fall.castShadow = false; // 落下物の影は出さない (回6 と同じ)
      return { solid, fall, cap, used: 0 };
    });
  }

  function spawn(kind, x, z, rotY) {
    const size = KINDS[kind];
    const n = spawnedByKind[kind] || 0;
    spawnedByKind[kind] = n + 1;
    const ci = n % COLORS[kind].length; // 色は round-robin (1 種 3 色以上が見える)
    let slot = slotsByKind[kind][ci];
    if (slot.used >= slot.cap) {
      // bench(n) であふれたら取り分を増やす (新しい solid/fall の 2 枚)
      const cap = Math.max(64, slot.cap * 2);
      const solid = new THREE.InstancedMesh(geoByKind[kind][ci], solidMat, cap);
      const fall = new THREE.InstancedMesh(geoByKind[kind][ci], fallMat, cap);
      for (const m of [solid, fall]) {
        m.frustumCulled = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < cap; i++) m.setMatrixAt(i, ZERO);
        scene.add(m);
      }
      solid.castShadow = true;
      solid.receiveShadow = true;
      fall.castShadow = false;
      slot = { solid, fall, cap, used: 0 };
      slotsByKind[kind][ci] = slot;
    }
    const idx = slot.used++;
    slot.solid.setMatrixAt(idx, new THREE.Matrix4()); // ひとまず単位行列 (すぐ上書き)
    slot.solid.instanceMatrix.needsUpdate = true;

    // o.group は scene に入れないダミー (main.js の傾き・回転計算がそのまま使える)
    const group = new THREE.Object3D();
    group.position.set(x, 0, z);
    group.rotation.y = rotY !== undefined ? rotY : rnd() * Math.PI * 2;
    group.updateMatrix();
    slot.solid.setMatrixAt(idx, group.matrix);
    slot.solid.instanceMatrix.needsUpdate = true;

    const o = {
      id: id++, kind, size, group, x, z,
      state: 'idle', t: 0, fallDur: 0,
      dx: 0, dz: 0, axis: new THREE.Vector3(1, 0, 0),
      baseRotY: group.rotation.y,
      inst: { solid: slot.solid, fall: slot.fall, id: idx },
    };
    objects.push(o);
    placed.push({ x, z, r: size });
    return o;
  }

  // ----- 地形: 道の格子 + 歩道 + 横断歩道 (回53) -----
  const roadMat = holeAware(new THREE.MeshLambertMaterial({ color: '#95897a' })); // 回69: 琥珀がかった道 (夕方前の金)
  const lineMat = holeAware(new THREE.MeshLambertMaterial({ color: '#f6eeda' }));
  const walkMat = holeAware(new THREE.MeshLambertMaterial({ color: '#c9c0ae' }));
  function flat(geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  // 輪郭道路は中心の道路より 0.002 低い (交差で面が重ならないように — 回53)
  function road(x, z, w, d, y) {
    const yy = y === undefined ? 0.02 : y;
    flat(new THREE.BoxGeometry(w, 0.04, d), roadMat, x, yy, z);
    if (w > d) flat(new THREE.BoxGeometry(w, 0.045, 0.25), lineMat, x, yy + 0.005, z);
    else flat(new THREE.BoxGeometry(0.25, 0.045, d), lineMat, x, yy + 0.005, z);
  }
  road(0, 0, 92, 6); road(0, 0, 6, 92);
  road(0, 24, 92, 5, 0.018); road(0, -24, 92, 5, 0.018);
  road(24, 0, 5, 92, 0.018); road(-24, 0, 5, 92, 0.018);
  // 歩道の帯 (全部 holeAware なので穴は抜ける — 回11 の広場と同じ扱い)
  for (const r of sidewalkRects()) {
    flat(new THREE.BoxGeometry(r.w, 0.04, r.d), walkMat, r.x, 0.02, r.z);
  }
  // 横断歩道 (中心の十字の 4 か所・白は中心線より 0.001 上 — 回11 と同じ)
  for (const s of [1, -1]) {
    for (const off of [-1.125, -0.375, 0.375, 1.125]) {
      flat(new THREE.BoxGeometry(0.6, 0.045, 5.8), lineMat, s * 18.75 + off, 0.026, 0);
      flat(new THREE.BoxGeometry(5.8, 0.045, 0.6), lineMat, 0, 0.026, s * 18.75 + off);
    }
  }

  // ----- 物の配置 -----
  // 塔 6 本 (外周の見張り役 — 町の四つの角と外側の 2 か所)
  for (const [x, z] of [[-34, -34], [34, 34], [-34, 34], [34, -34], [38, 17.75], [-38, -17.75]]) {
    if (free(x, z, 4.5)) spawn('tower', x, z, Math.atan2(-x, -z));
  }
  // ビル 16 本 (内側の 4 マス目 — 青いガラスの街の芯)
  // 真ん中の 4 本 (6.5, 6.5) は屋上ファンの取り分として覚える (回53)
  const centerBuildings = [];
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    for (const [a, b] of [[6.5, 6.5], [6.5, 17.75], [17.75, 6.5], [17.75, 17.75]]) {
      if (free(a * sx, b * sz, 3.2)) {
        const bo = spawn('building', a * sx, b * sz,
          Math.atan2(-a * sx, -b * sz) + (rnd() - 0.5) * 0.24); // 向きを少しずらす (回53)
        if (a === 6.5 && b === 6.5) centerBuildings.push(bo);
      }
    }
  }
  // 店 12 軒 (外側のマス目 — ビルの外周に店ならみ)
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    for (const [a, b] of [[34, 6.5], [6.5, 34], [17.75, 34]]) {
      if (free(a * sx, b * sz, 2.8)) spawn('shop', a * sx, b * sz, Math.atan2(-a * sx, -b * sz));
    }
  }
  // バス 10 台と車 40 台 (道の路肩に停める — バスを先に置く)
  const spots = [];
  for (let t = -40; t <= 40; t += 5) {
    if (Math.abs(t) < 5.5 || Math.abs(Math.abs(t) - 12) < 3.5 || Math.abs(Math.abs(t) - 24) < 3.5) continue;
    spots.push([t, 2.1], [t, -2.1], [2.1, t], [-2.1, t]);
  }
  for (const t of [-35, -30, 30, 35]) {
    spots.push([t, 26.1], [t, -26.1], [26.1, t], [-26.1, t]);
  }
  let busN = 0, carN = 0;
  for (const [x, z] of spots) {
    if (busN < 10) {
      if (free(x, z, 1.9)) { spawn('bus', x, z, Math.abs(x) > Math.abs(z) ? 0 : Math.PI / 2); busN++; }
    } else if (carN < 40) {
      if (free(x, z, 1.8)) { spawn('car', x, z, Math.abs(x) > Math.abs(z) ? 0 : Math.PI / 2); carN++; }
    }
  }
  // ばらまき (木・街灯・看板・消火栓と 5  kinds の小物)
  // (回19: ±12 の道を外して余白が増えたので量を増やした。小物の合計 size が
  //  80m 以上にならないと greedy が塔の帯 (holeR 5.0) まで育たない — city.test の境)
  function scatter(kind, count) {
    let tries = 0, n = 0;
    while (n < count && tries < 20000) {
      tries++;
      const x = (rnd() * 2 - 1) * 42, z = (rnd() * 2 - 1) * 42;
      if (onRoad(x, z, 0.4)) continue;
      if (!free(x, z, KINDS[kind])) continue;
      spawn(kind, x, z);
      n++;
    }
    return n;
  }
  scatter('tree', 26);
  scatter('streetlamp', 30);
  scatter('signboard', 16);
  scatter('hydrant', 20);
  scatter('cone', 80);
  scatter('mailbox', 70);
  scatter('trashcan', 80);
  scatter('planter', 70);
  scatter('vending', 60);
  // 足りない分は小物でつめる (RULES: 面5 は物が 500 個以上)
  const smallKinds = ['cone', 'mailbox', 'trashcan', 'planter', 'vending'];
  let guard = 0;
  while (objects.length < 510 && guard < 120000) {
    guard++;
    const kind = smallKinds[Math.floor(rnd() * smallKinds.length)];
    const x = (rnd() * 2 - 1) * 42, z = (rnd() * 2 - 1) * 42;
    if (onRoad(x, z, 0.4)) continue;
    if (!free(x, z, KINDS[kind])) continue;
    spawn(kind, x, z);
  }

  // ----- 屋上の換気ファン (回53: 動く町) -----
  // 真ん中のビル 4 本の屋根に回すファンを置く。ビルが飲まれたらファンも隠す
  // (毎フレーム動くので影は落とさない — 影マップは手動更新のため)。
  const anim = [];
  const fanMat = new THREE.MeshLambertMaterial({ color: '#5a5248' });
  const bladeMat = new THREE.MeshLambertMaterial({ color: '#c8c0b0' });
  const fans = [];
  for (const bo of centerBuildings) {
    const g = new THREE.Group();
    g.position.set(bo.x, 0, bo.z);
    g.rotation.y = bo.baseRotY;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.3, 10), fanMat);
    base.position.set(0, 5.95, -1.45);
    base.castShadow = false;
    g.add(base);
    const rotor = new THREE.Group();
    rotor.position.set(0, 6.2, -1.45);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), fanMat);
    hub.castShadow = false;
    rotor.add(hub);
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Object3D();
      pivot.rotation.y = i * (Math.PI * 2 / 3);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.16), bladeMat);
      blade.position.x = 0.34;
      blade.castShadow = false;
      pivot.add(blade);
      rotor.add(pivot);
    }
    g.add(rotor);
    scene.add(g);
    fans.push({ g, rotor, bo });
  }
  anim.push((time, dt) => {
    for (let i = 0; i < fans.length; i++) {
      const f = fans[i];
      f.rotor.rotation.y += dt * (1.1 + i * 0.23); // 速さを少しずらす
      f.g.visible = f.bo.state !== 'gone';
    }
  });

  // ----- 街灯の灯りだめ (回87・3 周目) -----
  // 街灯の根元に 橙の 光の だめを 1 枚の InstancedMesh で 置く
  // (additive・低 opacity・depthWrite なし — 白く飛ばさない)。holeAware なので
  // 穴の まわりでは 消える。街灯が 落ち始めたら その灯りだめも 隠す。
  const lamps = objects.filter((o) => o.kind === 'streetlamp');
  if (lamps.length) {
    const haloGeo = new THREE.CircleGeometry(0.9, 20);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = holeAware(new THREE.MeshBasicMaterial({
      color: '#ffb45e', transparent: true, opacity: 0.12,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const haloMesh = new THREE.InstancedMesh(haloGeo, haloMat, lamps.length);
    haloMesh.frustumCulled = false;
    haloMesh.castShadow = false;
    const hm = new THREE.Matrix4();
    lamps.forEach((o, i) => {
      hm.makeTranslation(o.x, 0.05, o.z);
      haloMesh.setMatrixAt(i, hm);
    });
    haloMesh.instanceMatrix.needsUpdate = true;
    scene.add(haloMesh);
    const haloIdle = lamps.map(() => true);
    anim.push((time, dt) => {
      for (let i = 0; i < lamps.length; i++) {
        const idle = lamps[i].state === 'idle';
        if (idle === haloIdle[i]) continue;
        haloIdle[i] = idle;
        if (idle) hm.makeTranslation(lamps[i].x, 0.05, lamps[i].z);
        else hm.makeScale(0, 0, 0);
        haloMesh.setMatrixAt(i, hm);
        haloMesh.instanceMatrix.needsUpdate = true;
      }
    });
  }

  // ----- 塔の頂の べーこんの 明かり (回87・3 周目) -----
  // 頂の 球を ほんのり 橙の 光で 包む (additive・低 opacity)。opacity を
  // ゆっくり 変える (周期 約 5.5 秒・明滅ではない)。塔が 落ち始めたら 隠す。
  const towers = objects.filter((o) => o.kind === 'tower');
  if (towers.length) {
    const beaconMat = new THREE.MeshBasicMaterial({
      color: '#ff9a3c', transparent: true, opacity: 0.2,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const beaconMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 10, 8), beaconMat, towers.length);
    beaconMesh.frustumCulled = false;
    beaconMesh.castShadow = false;
    const bm = new THREE.Matrix4();
    towers.forEach((o, i) => {
      bm.makeTranslation(o.x, 9.9, o.z);
      beaconMesh.setMatrixAt(i, bm);
    });
    beaconMesh.instanceMatrix.needsUpdate = true;
    scene.add(beaconMesh);
    const beaconIdle = towers.map(() => true);
    anim.push((time, dt) => {
      // ゆっくりな 明かり (0.16〜0.23・周期 約 5.5 秒 — 明滅ではない)
      beaconMat.opacity = 0.195 + 0.035 * Math.sin(time * 1.15);
      for (let i = 0; i < towers.length; i++) {
        const idle = towers[i].state === 'idle';
        if (idle === beaconIdle[i]) continue;
        beaconIdle[i] = idle;
        if (idle) bm.makeTranslation(towers[i].x, 9.9, towers[i].z);
        else bm.makeScale(0, 0, 0);
        beaconMesh.setMatrixAt(i, bm);
        beaconMesh.instanceMatrix.needsUpdate = true;
      }
    });
  }

  return { objects, spawn, anim };
}