// 羊と牛の体。MOTION.md 4・6 の表どおり: 部品名・親・原点の場所。
// 前が +z・上が +y・動物の左が +x。立った時、どの部品も回転 0。
// 色は ART.md: 羊はもこもこの白い毛・黒っぽい顔・金色の鈴。牛は白地に茶のぶち・桃色の鼻・大きな鈴。
// A06: 毛・顔・耳・しっぽ・鈴をかわいく本物らしく。耳は Group (動きがゆらめる)。
// 羊の毛玉は wool 配列 (ゆれ用)。鈴は体の革ひもの所についている pivot Group (歩くと揺れる)。
// 四周目: 毛と鈴に canvas の模様 (ART 11: 模様は canvas。node では作らなくて素の色)。
// 毛玉は玉ごとに大きさをずらす (群れが金物でなく雲に見える)。牛に舌 (かむと出す)。
// 五周目: 目にハイライト (かわいく・生きている読み方)、羊の鼻のボタン。
// 七周目: 耳の内側 (内耳。かわいくも本物らしく)、耳の大きさを 1 匹ずつ (animalView が渡す)、
// 毛の texture に毛のうねり (輪郭の弧)。目は eyes 配列に出す (動きがまばたきする)。
// 八周目: 牛のしっぽを 2 節 (tailTip Group。先のふさが遅れてついてくる。Mesh は増やさない)、
// 牛の鼻に texture (口のすじと陰。かわいくも本物らしく)、毛の房の並びを 1 匹ずつ
// (woolSeed。群れが同じ毛の形で見えない)、鈴のぶら下がり所 (basePos。かむと首も下がる)。
// 十二周目: 羊のしっぽも 2 節 (tailTip。毛玉が遅れてついてくる)、羊の鼻先を長く
// (本物の羊は先の細いつつば)、ぶちの並びを 1 匹ずつ (patchSeed。牛の群れが同じ
// ぶちで見えない)、耳の垂れ (earDroop) と鈴の大きさ (bellScale) を 1 匹ずつ。
// 鼻孔 (nostrils) と鼻 (muzzle) を parts に出す (かむとひらめ・かむとつぶれる)。
// 十四周目: 羊の鼻先に texture (口のすじと陰。牛の鼻と同じ canvas。黒い顔に口の読み方が入る)、
// 前髪 (头上的の毛玉) の大きさを 1 匹ずつ (woolSeed/patchSeed)、
// 牛の鼻と舌に元の場所・元の向き (basePos/baseRotX。動きがかむ時に使う)。
// 群れ 1 匹ずつの外見のずれは animalView が毛色・ぶち色・耳の大きさの引数で渡す。
// Mesh は羊 40・牛 40 (点検の上限 40。RULES 11 の 34 は人ので、動物は draw call の計算で 40:
// 見える羊 16 + 牛 3 で 40×19 = 760 mesh。前の回の 1393 + 約 40 ≒ 1433 で上限 3000 の下)。
import * as THREE from 'three';

const geoCache = new Map();
function geo(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}
const matCache = new Map();
function mat(color) {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  return matCache.get(color);
}

// canvas の texture (ART 11: 模様は canvas で作る)。document が無い (node の点検) の
// では作らないので、その時は素の色になる (絵の点検はブラウザの進行役の所)。
const texCache = new Map();
function tex(key, make) {
  if (typeof document === 'undefined') return null;
  if (!texCache.has(key)) texCache.set(key, make());
  return texCache.get(key);
}
// 種つきの simple 乱数 (毎回おなじ模様。Math.random は使わない)
function lcg(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const clamp8 = (x) => x < 0 ? 0 : x > 255 ? 255 : x | 0;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// 毛の texture: 白黒の細かい明暗の粒 (很小的なうねり) + 濃い丸の少し (毛の房の影)。
// 白黒なので material の色 (毛色) をそのまま乗せられる (色の点検もそのままで動く)。
function woolTexture() {
  return tex('wool', () => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const img = g.createImageData(128, 128);
    const rnd = lcg(7);
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const i = (y * 128 + x) * 4;
        // 二重の sin のうねり + 粒の雑音 = ふさふさの毛 (白を基準に暗くするだけ)
        const n = 9 * Math.sin(x * 0.55 + y * 0.21) * Math.sin(y * 0.47)
          + 8 * Math.sin(x * 0.23 - y * 0.61) + (rnd() - 0.5) * 22;
        const v = clamp8(246 + n);
        img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // 毛の房のあいだの影 (うすい濃い丸。ART: 影は青みの灰色)
    for (let k = 0; k < 46; k++) {
      g.fillStyle = 'rgba(90,95,110,0.10)';
      const r = 3 + rnd() * 5;
      g.fillRect(rnd() * 128 - r, rnd() * 128 - r, r * 2, r * 2);
    }
    // 七周目: 毛のうねり (輪郭の弧)。本物の毛の房はくるくる巻くので、
    // 暗い弧と明るい弧を交互に描いて「巻いている」読み方を入れる。
    // 白黒なので material の色 (毛色) をそのまま乗せられる。
    g.lineWidth = 1.6;
    for (let k = 0; k < 110; k++) {
      const cx = rnd() * 128, cy = rnd() * 128, r = 2.5 + rnd() * 3.5;
      const a0 = rnd() * 6.283, a1 = a0 + 3.5 + rnd() * 2.0;
      g.strokeStyle = k % 2 ? 'rgba(105,110,125,0.20)' : 'rgba(255,255,255,0.35)';
      g.beginPath();
      g.arc(cx, cy, r, a0, a1);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

// 鼻の texture (八周目): 白 + 口のすじ (暗い弧) + 上の陰 + 下のつや。白黒なので
// material の色 (桃色) をそのまま乗せられる。本物の牛の鼻の読み方。
function muzzleTexture() {
  return tex('muzzle', () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(150,95,95,0.20)'; g.fillRect(0, 0, 64, 14);   // 鼻孔の側の陰
    g.strokeStyle = 'rgba(120,70,70,0.55)'; g.lineWidth = 3;          // 口のすじ
    g.beginPath(); g.arc(32, 40, 18, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0, 52, 64, 6); // 下のつや
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

// 鈴の texture: 白 + 横のすき間 (ひび) + ひびの先 + つや。白黒なので material の
// 色 (金) をそのまま乗せられる。球の uv の真ん中の帯がすき間になる (本物の鈴の読み方)。
function bellTexture() {
  return tex('bell', () => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#c8c8c8'; g.fillRect(0, 22, 64, 4);   // すき間の上の陰
    g.fillStyle = '#3c3c3c'; g.fillRect(0, 28, 64, 5);   // すき間
    g.fillStyle = '#e8e8e8'; g.fillRect(0, 33, 64, 3);   // すき間の下の光
    g.fillStyle = '#585858'; g.fillRect(28, 40, 8, 7);   // ひびの先 (舌)
    g.fillStyle = '#ffffff'; g.fillRect(0, 8, 64, 3);    // 上のつや
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

// 毛と鈴の material (texture があれば色と掛け合わせて使う。キャッシュして使い回す)
function woolMat(color) {
  const t = woolTexture();
  const key = 'wool' + color + (t ? 't' : '');
  if (!matCache.has(key)) matCache.set(key, t
    ? new THREE.MeshLambertMaterial({ color, map: t })
    : new THREE.MeshLambertMaterial({ color }));
  return matCache.get(key);
}
function bellMat() {
  const t = bellTexture();
  const key = 'bell' + (t ? 't' : '');
  if (!matCache.has(key)) matCache.set(key, t
    ? new THREE.MeshLambertMaterial({ color: 0xd9a520, map: t })
    : new THREE.MeshLambertMaterial({ color: 0xd9a520 }));
  return matCache.get(key);
}
// 鼻の material (八周目。texture があれば色と掛け合わせる)
function muzzleMat(color) {
  const t = muzzleTexture();
  const key = 'muzzle' + color + (t ? 't' : '');
  if (!matCache.has(key)) matCache.set(key, t
    ? new THREE.MeshLambertMaterial({ color, map: t })
    : new THREE.MeshLambertMaterial({ color }));
  return matCache.get(key);
}
// 八周目: 毛の房の並びを 1 匹ずつ (woolSeed)。種つきの hash (Math.random でない)。
function hsh(a, b, c) {
  const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return x - Math.floor(x);
}
function part(name, x, y, z) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  return g;
}
function add(parent, g, color, x = 0, y = 0, z = 0, material) {
  const m = new THREE.Mesh(g, material || mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const SPH = (r, w = 12, h = 10) => geo(`s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
const CAP = (r, len) => geo(`cap${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 4, 10));
const CYL = (r1, r2, h, s = 8) => geo(`c${r1},${r2},${h},${s}`, () => new THREE.CylinderGeometry(r1, r2, h, s));
const TOR = (r, tube) => geo(`t${r},${tube}`, () => new THREE.TorusGeometry(r, tube, 8, 16));

// 4 本の足 (F=前 +z・B=後ろ -z・L=左 +x)。上腿 → ひざ → 下腿 → ひづめ。
// ひづめ (hoof) は足首の所に付いた、世界の向きを保つ丸いクッション: 動きがrotation を打ち消して
// 地面と平行に保つので、着地中ひづめの底は地面の同じ点に載る (すべらない・めりこまない)。
// legInfo は動き (animalMotion.js) が IK に使う長さ (upper+lower = 腿からひづめの底)。
function addLegs(root, spec) {
  const legs = {};
  const info = { upper: spec.upper, lower: spec.lower, hipY: spec.hipY, hoofH: spec.hoofH };
  const shinLen = spec.lower - spec.hoofH;
  for (const [n, sx, sz] of [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]]) {
    const leg = part('leg' + n, sx * spec.hx, spec.hipY, sz * spec.hz);
    add(leg, CAP(spec.r1, spec.upper - 2 * spec.r1), spec.legColor, 0, -spec.upper / 2, 0);
    root.add(leg);
    const shin = part('shin' + n, 0, -spec.upper, 0);
    add(shin, CAP(spec.r2, shinLen - 2 * spec.r2), spec.legColor, 0, -shinLen / 2, 0);
    // ひづめの原点 = ひづめの底の接地点 (下腿の先)。メッシュはその上に乗る。
    const hoof = part('hoof' + n, 0, -spec.lower, 0);
    const hm = add(hoof, SPH(spec.rh), spec.hoofColor, 0, spec.hoofH / 2, 0.005);
    hm.scale.set(1.1, spec.hoofH / (2 * spec.rh), 1.2);
    shin.add(hoof);
    leg.add(shin);
    legs['leg' + n] = leg;
    legs['shin' + n] = shin;
    legs['hoof' + n] = hoof;
  }
  return { legs, info };
}

// たれた耳 (羊) / 横耳 (牛)。耳は Group: 付け根を中心に回せるように、
// メッシュは Group の少し外に置き、回しは Group の rotation.z に集める。
// userData.baseRotZ = 作った時の向き (動きがここからゆらめせる)。
// 七周目: 耳の内側に内耳 (うすい色の薄い玉。手前 face にはみ出させて読ませる)。
// es = 耳の大きさの倍率 (群れ 1 匹ずつ。animalView が渡す。既定 1)。
function addEar(parent, o) {
  const es = o.es || 1;
  const ear = part('ear' + (o.s > 0 ? 'L' : 'R'), o.s * o.x, o.y, o.z);
  const m = add(ear, SPH(o.r), o.color, o.s * o.off, 0, 0);
  m.scale.set(o.sx * es, o.sy * es, o.sz * es);
  const inner = add(ear, SPH(o.r * 0.62, 8, 6), o.inner, o.s * o.off, 0, o.sz * o.r * 0.95);
  inner.scale.set(o.sx * 0.62 * es, o.sy * 0.62 * es, o.sz * 0.30 * es);
  ear.rotation.z = o.s * o.rot;
  ear.userData.baseRotZ = o.s * o.rot;
  parent.add(ear);
  return ear;
}

// --- 羊 (MOTION 4): 体 (0, 0.62, 0)。長さ 1.1・高さ 0.75・幅 0.7 のもこもこ。足は短い。---
export function createSheep(opts = {}) {
  const o = Object.assign({ wool: 0xf6f3ea, face: 0x4a4038, hoof: 0x2e2824, bell: 0xd9a520, collar: 0x6a4a2a, inner: 0x6a5648, earScale: 1, earDroop: 1, bellScale: 1 }, opts);
  const sheep = new THREE.Group();
  sheep.name = 'sheep';

  const body = part('body', 0, 0.62, 0);
  // 毛: 中の玉 + 重なった毛玉 10 個 (全体で 長さ 1.1・高さ 0.75・幅 0.7 に収める)。
  // 毛玉は wool 配列に出す (動きが歩くと少しゆらす。ART: 歩くと毛がゆれる)。
  const woolM = woolMat(o.wool);
  const core = add(body, SPH(0.30), o.wool, 0, 0, 0, woolM);
  core.scale.set(1.05, 1.10, 1.60);
  // 毛玉は「背の稜 + 両側の房 + おなかの房 + 前の胸」で不規則に (本物の羊の雲のよう)。
  // 大きさは 0.12〜0.14 と varied。全体で 長さ 1.1・高さ 0.75・幅 0.7 の内。
  // 四周目: 1 匹ずつ (玉ごとに) 大きさを 0.90〜1.00 だけ縮める (黄金比で)。
  // 縮めるだけなので 幅 0.7 の内 (側面の玉 x ±0.21 + 半径 0.14 がちょうど 0.70)。
  // 回りはずらさない: 球は回っても絵は同じなのに、点検の AABB (expandByObject は
  // 回った箱の角を通す) だけが膨らんで 幅 0.7 を超えて測られるため (四周目で分かった)。
  const wool = [];
  const woolSpots = [
    [0, 0.22, 0.22, 0.14], [0, 0.23, -0.06, 0.14], [0, 0.20, -0.32, 0.13],
    [0.21, 0.06, 0.12, 0.14], [-0.21, 0.06, 0.12, 0.14],
    [0.19, 0.02, -0.20, 0.13], [-0.19, 0.02, -0.20, 0.13],
    [0, -0.16, 0.14, 0.13], [0, -0.14, -0.16, 0.12],
    [0, 0.04, 0.40, 0.13],
  ];
  // 八周目: woolSeed があれば毛の房の並びと大きさを 1 匹ずつずらす (本物の群れは
  // 1 匹ずつ毛の生え方が違う)。ずらしても MOTION 4 の内 (幅 0.7・高さ 0.75・長さ 1.1)
  // に収めるよう、玉ごとの許りの幅で挟む。既定 (seed 0) は従来どおりの並び。
  const ws = o.woolSeed || 0;
  for (const [i, [x0, y0, z0, r]] of woolSpots.entries()) {
    let x = x0, y = y0, z = z0;
    const sc = ws
      ? (0.90 + 0.10 * ((i * 0.6180339887) % 1)) * (0.96 + 0.04 * hsh(ws, i, 3))
      : 0.90 + 0.10 * ((i * 0.6180339887) % 1);
    if (ws) {
      x += (hsh(ws, i, 1) - 0.5) * 0.024;
      y += (hsh(ws, i, 2) - 0.5) * 0.030;
      z += (hsh(ws, i, 4) - 0.5) * 0.040;
      const mx = 0.349 - r * sc, my = 0.369 - r * sc, mz = 0.522 - r * sc;
      x = Math.min(mx, Math.max(-mx, x));
      y = Math.min(my, Math.max(-my, y));
      z = Math.min(mz, Math.max(-mz, z));
    }
    const m = add(body, SPH(r, 10, 8), o.wool, x, y, z, woolM);
    m.scale.setScalar(sc);
    wool.push({ m, y0: y });
  }
  sheep.add(body);

  // 頭 (体の前の上): 黒っぽい顔・前髪のような白い毛玉・目・鼻・たれた耳・首の金色の鈴。
  // 白い前髪は黒い顔とのコントラストでかわいくする (ART: 黒っぽい顔)。
  const head = part('sheepHead', 0, 0.20, 0.40);
  const skull = add(head, SPH(0.13), o.face, 0, 0.02, 0.08);
  skull.scale.set(0.85, 1.10, 1.00);
  const fore = add(head, SPH(0.07, 10, 8), o.wool, 0, 0.15, 0.04, woolM); // 白い前髪
  // 十四周目: 前髪の大きさを 1 匹ずつ (woolSeed。群れが同じ前髪で見えない)
  const fs = ws ? 0.90 + 0.20 * hsh(ws, 99, 1) : 1;
  fore.scale.set(1.25 * fs, 0.85 * fs, 1.05 * fs);
  // 鼻先 (十二周目: 縦に細く長く。本物の羊のつのばは細い。鼻のボタンは先に出す)
  // 十四周目: texture (口のすじと陰。牛の鼻と同じ canvas。黒い顔に口の読み方が入る)
  const snout = add(head, SPH(0.06, 10, 8), o.face, 0, -0.06, 0.19, muzzleMat(o.face));
  snout.scale.set(0.92, 0.82, 1.35);
  const eyes = [];
  for (const s of [1, -1]) {
    // 目: 黒っぽい顔に大きい黒目 (本物らしく。前の回の生成りの目は玉の目に見えた)
    // 八周目: 目を少し大きく (かわいく。本物の羊の黒い目は大きい)
    const eye = add(head, SPH(0.033, 8, 6), 0x201812, s * 0.068, 0.055, 0.152);
    // 目のハイライト (五周目。黒目に一点の白い光。両目と同じ側 = 光の向きが揃う。
    // 玉の表面 (中心から 0.033) にのせる。かわいくも「生きている」読み方の目印)
    const hl = add(head, SPH(0.0095, 6, 5), 0xffffff, s * 0.068 + 0.009, 0.070, 0.178);
    // 七周目: まばたき用 (動きが scale.y を潰す)。目と光の両方
    eyes.push(eye, hl);
    // 頬の白い毛玉 (本物の羊のふさふさの頬。黒い顔とのコントラストでかわいい)
    const cheek = add(head, SPH(0.055, 10, 8), o.wool, s * 0.10, -0.03, 0.10, woolM);
    cheek.scale.set(0.75, 0.95, 0.95);
  }
  // 鼻のボタン (五周目。鼻先の濃い点。本物の羊の鼻の読み方。鼻先 (0,-0.06,0.19) の表面に出す)
  add(head, SPH(0.022, 8, 6), 0x3a322c, 0, -0.045, 0.252);
  // たれた耳:  paddel 形 (横に広く・下へ)。付け根から回る Group。内耳つき (七周目)。
  const earL = addEar(head, { s: 1, x: 0.13, y: 0.00, z: 0.02, r: 0.05, color: o.face, inner: o.inner, off: 0.01, sx: 0.55, sy: 1.15, sz: 0.80, rot: 1.15 * o.earDroop, es: o.earScale });
  const earR = addEar(head, { s: -1, x: 0.13, y: 0.00, z: 0.02, r: 0.05, color: o.face, inner: o.inner, off: 0.01, sx: 0.55, sy: 1.15, sz: 0.80, rot: 1.15 * o.earDroop, es: o.earScale });
  body.add(head);
  // 首の革ひも (鈴を掛ける。茶。ART: 首に金色の鈴)
  const collar = add(body, TOR(0.085, 0.016), o.collar, 0, 0.10, 0.40);
  collar.rotation.x = 0.30;

  // しっぽ (体の後ろ): 短い垂れた毛玉 (本物の羊のしっぽは下を向く)
  // 十二周目: 2 節にする (tailTip Group。毛玉は tailTip の子で、付け根から少し離して
  // おくので動きが遅れて追いつくとふさが振れる。牛のしっぽと同じ読み方。Mesh は増えない)
  const tail = part('tail', 0, 0.08, -0.52);
  const tailTip = part('tailTip', 0, 0.06, 0.06);
  const tailM = add(tailTip, SPH(0.09, 10, 8), o.wool, 0, -0.07, -0.08, woolM);
  tailM.scale.set(0.90, 0.85, 1.25);
  tail.add(tailTip);
  body.add(tail);

  // 鈴: 革ひもの中心についている pivot Group の子 (首からさががる。頭の回りでは揺れない)。
  // 動きが歩きのリズムで pivot を回す (rotation.x)。Group は Mesh を数えない。
  // texture: 金 + すき間 + ひび (本物の鈴の読み方。四周目)
  const bellPivot = part('bellPivot', 0, 0.10, 0.40);
  bellPivot.userData.basePos = { x: 0, y: 0.10, z: 0.40 }; // 八周目: かむと首も下がる
  const bellM = add(bellPivot, SPH(0.045, 10, 8), o.bell, 0, -0.12, 0.08, bellMat()); // 金色の鈴
  bellM.scale.setScalar(o.bellScale); // 十二周目: 鈴の大きさも 1 匹ずつ
  body.add(bellPivot);

  const { legs, info } = addLegs(body, {
    hx: 0.2, hz: 0.3, hipY: -0.24, upper: 0.19, lower: 0.19, hoofH: 0.05,
    r1: 0.045, r2: 0.038, rh: 0.05, legColor: o.face, hoofColor: o.hoof,
  });

  return { root: sheep, body, head, tail, tailTip, earL, earR, wool, eyes, bell: bellPivot, legInfo: info, ...legs };
}

// --- 牛 (MOTION 6): 体 (0, 1.15, 0)。長さ 1.9・高さ 1.0・幅 1.0。羊の 2 倍くらい大きく。---
export function createCow(opts = {}) {
  const o = Object.assign({ hide: 0xf2efe6, patch: 0x7a4a2a, nose: 0xe8a0a8, hoof: 0x3a322c, bell: 0xd9a520, horn: 0xd9cfa8, collar: 0x6a4a2a, inner: 0xe9c9b4, earScale: 1, patchSeed: 0, earDroop: 1, bellScale: 1 }, opts);
  const cow = new THREE.Group();
  cow.name = 'cow';

  const body = part('body', 0, 1.15, 0);
  const torso = add(body, CAP(0.5, 0.9, 12), o.hide, 0, 0, 0);
  torso.rotation.x = Math.PI / 2; // 縦に長い胴 (長さ 1.9)
  // 茶のぶち (表面にうっすら乗った丸。canvas でなくメッシュなので node の点検でも動く)。
  // 本物のホルスタインはぶちが不規則なので、大きさと傾きを variety つきで置く。
  // 十二周目: patchSeed があればぶちの場所と大きさを 1 匹ずつずらす (本物の群れは
  // 1 頭ずつぶちの生え方が違う)。ずらしても胴 (長さ 1.9・高さ 1.0・幅 1.0) の内に
  // 収めるようはさんである。既定 (seed 0) は従来どおりの並び。
  const ps = o.patchSeed || 0;
  let pi = 0;
  for (const [x0, y0, z0, k0, tilt] of [
    [0.23, 0.23, 0.45, 1.0, 0.3], [-0.23, 0.23, -0.15, 0.9, -0.2],
    [0.30, -0.10, -0.55, 1.1, 0.5], [-0.28, -0.15, 0.30, 0.8, -0.4],
    [0.05, 0.30, -0.78, 0.9, 0.2],
  ]) {
    pi++;
    let x = x0, y = y0, z = z0, k = k0;
    if (ps) {
      k = k0 * (0.92 + 0.16 * hsh(ps, pi, 1));
      x = clamp(x + (hsh(ps, pi, 2) - 0.5) * 0.10, -0.32, 0.32);
      y = clamp(y + (hsh(ps, pi, 3) - 0.5) * 0.10, -0.34, 0.34);
      z = clamp(z + (hsh(ps, pi, 4) - 0.5) * 0.12, -0.80, 0.80);
    }
    const p = add(body, SPH(0.25, 10, 8), o.patch, x, y, z);
    p.scale.set(0.9 * k, 0.9 * k, 1.3 * k);
    p.rotation.x = tilt;
  }
  cow.add(body);

  // 頭 (体の前の上): 顔・目・桃色の鼻・横耳・短い角・前髪・首の鈴。
  // 右目にぶち 1 枚 (本物の牛の「目の上のぶち」。かわいくも本物らしくもする)。
  const head = part('cowHead', 0, 0.30, 0.92);
  head.userData.basePos = { x: 0, y: 0.30, z: 0.92 }; // 草食べでここから下げる (動きが使う)
  const skull = add(head, SPH(0.22), o.hide, 0, 0, 0.08);
  skull.scale.set(0.90, 1.00, 1.10);
  const facePatch = add(head, SPH(0.10, 10, 8), o.patch, 0.13, 0.13, 0.12); // 右目の上のぶち
  facePatch.scale.set(0.95, 0.90, 0.45);
  const muzzle = add(head, SPH(0.13), o.nose, 0, -0.10, 0.28, muzzleMat(o.nose));
  muzzle.scale.set(1.15, 0.85, 0.95);                                    // 丸い桃色の鼻 (口のすじつき)
  muzzle.userData.baseScale = { x: 1.15, y: 0.85, z: 0.95 };             // 十二周目: かむとつぶれる
  muzzle.userData.basePos = { x: 0, y: -0.10, z: 0.28 };                 // 十四周目: かむと横に擦る
  const eyes = [];
  const nostrils = []; // 十二周目: かむとひらめせるように parts に出す
  for (const s of [1, -1]) {
    const eye = add(head, SPH(0.038, 8, 6), 0x2a2118, s * 0.10, 0.08, 0.20); // 目 (少し大きい)
    // 目のハイライト (五周目。羊と同じ側 = 光の向きが揃う。玉の表面 (0.038) にのせる)
    const hl = add(head, SPH(0.011, 6, 5), 0xffffff, s * 0.10 + 0.011, 0.096, 0.233);
    eyes.push(eye, hl); // 七周目: まばたき用
    nostrils.push(add(head, SPH(0.020, 8, 6), 0x4a3030, s * 0.05, -0.09, 0.395)); // 鼻孔
    const horn = add(head, CYL(0.020, 0.035, 0.14), o.horn, s * 0.12, 0.23, 0.05); // 短い角
    horn.rotation.z = -s * 0.55;                                         // 外へ少し開く
  }
  const fore = add(head, SPH(0.055, 8, 6), o.patch, 0, 0.235, 0.12);    // 前髪 (角の間)
  // 十四周目: 前髪の大きさを 1 匹ずつ (patchSeed)
  const fs = ps ? 0.90 + 0.20 * hsh(ps, 99, 2) : 1;
  fore.scale.set(1.30 * fs, 0.60 * fs, 0.90 * fs);
  // 舌 (桃色。鼻のしたから出ている。かむと動きが少し伸ばす — 四周目。かわいくも本物らしく)
  const tongue = add(head, CAP(0.028, 0.05), 0xe07080, 0, -0.17, 0.34);
  tongue.rotation.x = 0.9; // 前下を向く (鼻先から少し出た形)
  tongue.userData.baseRotX = 0.9; // 十四周目: かむと丸める (動きがここから戻す)
  // 横耳: 大きくて丸い paddel (本物の牛の耳は横へ wider に開く)。内耳つき (七周目)。
  const earL = addEar(head, { s: 1, x: 0.24, y: 0.10, z: 0.02, r: 0.10, color: o.patch, inner: o.inner, off: 0.05, sx: 1.45, sy: 0.55, sz: 0.80, rot: 0.65 * o.earDroop, es: o.earScale });
  const earR = addEar(head, { s: -1, x: 0.24, y: 0.10, z: 0.02, r: 0.10, color: o.patch, inner: o.inner, off: 0.05, sx: 1.45, sy: 0.55, sz: 0.80, rot: 0.65 * o.earDroop, es: o.earScale });
  body.add(head);
  // 首の革ひも (鈴を掛ける。茶)
  const collar = add(body, TOR(0.15, 0.024), o.collar, 0, 0.20, 0.90);
  collar.rotation.x = 0.45;
  // 鈴: 革ひもの中心の pivot Group の子 (首からさががる。頭の回りでは揺れない)。
  const bellPivot = part('bellPivot', 0, 0.20, 0.90);
  bellPivot.userData.basePos = { x: 0, y: 0.20, z: 0.90 }; // 八周目: かむと首も下がる
  const bellM = add(bellPivot, SPH(0.10, 10, 8), o.bell, 0, -0.16, 0.10, bellMat()); // 大きな鈴
  bellM.scale.setScalar(o.bellScale); // 十二周目: 鈴の大きさも 1 匹ずつ
  body.add(bellPivot);
  // 乳房 (桃色。おなかの後ろ足の間。本物らしく)
  const udder = add(body, SPH(0.13, 10, 8), o.nose, 0, -0.44, -0.52);
  udder.scale.set(1.0, 0.80, 1.0);

  // しっぽ (体の後ろの上): 細いしっぽと先のふさ (ふさは少し大きい)。
  // 八周目: 2 節にしっぽ (tailTip Group。棒の真ん中について、先のふさが子)。
  // 動きがしっぽの回りを遅れて tailTip に乗せるので、ふさが「ついてくる」
  // (本物の牛のしっぽの振り方)。Group は Mesh を数えない (予算 40 のまま)。
  const tail = part('tail', 0, 0.40, -0.88);
  add(tail, CYL(0.020, 0.028, 0.55), o.hide, 0, -0.28, 0);
  const tailTip = part('tailTip', 0, -0.30, 0);
  add(tailTip, SPH(0.07, 8, 6), o.patch, 0, -0.28, 0);
  tail.add(tailTip);
  body.add(tail);

  const { legs, info } = addLegs(body, {
    hx: 0.3, hz: 0.6, hipY: -0.35, upper: 0.36, lower: 0.44, hoofH: 0.07,
    r1: 0.085, r2: 0.062, rh: 0.075, legColor: o.hide, hoofColor: o.hoof,
  });

  return { root: cow, body, head, tail, tailTip, earL, earR, eyes, nostrils, muzzle, bell: bellPivot, tongue, legInfo: info, ...legs };
}