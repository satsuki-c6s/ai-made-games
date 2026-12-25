// shop.js — 店の景色 (ART: 晴れた昼の焼き菓子の店)。絵だけ。遊びの logic は触らない。
// 窓の光・木の作業台・うすい水色の壁・棚・粉の袋・小さな花。
// 全部盤より奥 (z <= -30) に置く為、盤のじゃまにならない。
// 明るさは ART の数の中: 地はうすい水色 (平均 ~150)・窓の玻璃は 235 未満・
// 光はうすい (透明度 0.10〜0.12) で、画面の平均を 110〜190 の中に保つ。
import * as THREE from 'three';

const C_FRAME = 0x8a6034;   // 窓のふち・棚の木
const C_GLASS = 0xe8dcbc;   // 窓の玻璃 (各画素 235 未満)
const C_SILL = 0xa97c4a;    // 窓のさん
const C_TABLE = 0x96693c;   // 木の作業台
const C_TABLE_EDGE = 0x7d5730;
const C_GRAIN = 0x8a5c33;   // 台の木の目
const C_SACK = 0xcbb59a;    // 粉の袋
const C_SACK2 = 0xbfa88c;
const C_KNOT = 0x9a8266;    // 袋のくくった口
const C_POT = 0xb05f1d;     // 小さな花の つぼ
const C_STEM = 0x63ae4b;    // 茎
const C_HEART = 0xf6cc3c;   // 花の中心
const C_SUN = 0xfff3dd;     // 日の光 (うすい・透明)
const C_GLASS_HI = 0xeae4cc; // 玻璃の上の半面 (明るい側・各画素 235 未満)
const C_SUN_DISC = 0xe9c98c; // 窓の内の小さい日 (235 未満)
const C_SHADOW = 0x5a3c20;  // もののしたの陰 (うすい)
const C_FOLD = 0xb59a7c;    // 粉の袋の折り目
const C_RAIL = 0x688fa6;    // 壁の腰帯 (壁よりすこし暗い)
const C_RAIL_HI = 0x8ab0c4; // 腰帯の上のうすい明線
const C_WALL_SEAM = 0x6a92a8; // 壁の板のめ (壁よりすこし暗い・6 周目)
const C_WALL_SEAM2 = 0x648ca2; // 板のめのうすい別の色 (手仕事の板・8 周目)
const C_WOOD_KNOT = 0x6e4a28; // 台のふし (台より暗い・6 周目)
const C_PIN = 0xb98d5f;     // こねをのばす棒の身
const C_BOWL = 0xd8c6a4;    // こねのあわ (陶の器)
const C_DOUGH = 0xe6d3a3;   // あわのこね (235 未満)
const C_FLOUR = 0xefe7d4;   // 台の粉のあと (うすい・透明度で使う)
const C_MOTE = 0xe9c98c;    // 光の中の粉の舞 (小さい日と同じ色)
const C_HILL_FAR = 0xc2d8b8;  // 窓の外の遠い丘 (うすい)
const C_HILL_NEAR = 0xa9c6a2; // 窓の外の近い丘 (すこし暗い)
const C_CLOUD = 0xe9e1cd;     // 雲 (各画素 235 未満)

// 手仕事のばらつき (9 周目): 花・雲・袋・粉の舞が「同じ Stamp の繰り返し」だった
// (花 3 輪は同じ形のpentagon・雲 2 輪は同じ丸 3 つの集まり・袋 3 袋は同じ割合・
// 舞の位相は i × 1.7 の等差)。黄金比の列の小数部で 1 つずつ違う値を決める
// (決定的・隣り不同・周期なし — 回 106/114 の型)。色と数は其のまま。
const GR = 0.6180339887498949;
const gr = i => ((i + 1) * GR) % 1;

export function createShop({ scene }) {
  // A10 (軽さ): 同じ形の板は geometry を、同じ色・同じ透明度の材質は 1 つ使い回す。
  const geoCache = new Map(), matCache = new Map();
  // 平らな面は薄い BoxGeometry の板 (MeshBasicMaterial)。z が大きいほど手前。
  function slab(w, h, d, color, x, y, z, opacity) {
    const gk = w + 'x' + h + 'x' + d;
    let g = geoCache.get(gk);
    if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(gk, g); }
    const mk = color + '|' + (opacity ?? 1);
    let m = matCache.get(mk);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color, transparent: opacity !== undefined, opacity: opacity ?? 1 });
      matCache.set(mk, m);
    }
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  // 花の頭: 花びら 5 枚の丸 + 中心。顔は付けない (RULES 13)。形と材質は使い回す (A10)。
  const petalGeo = new THREE.CircleGeometry(6, 12);
  const heartGeo = new THREE.CircleGeometry(5, 12);
  const petalMats = new Map();
  // 平らな丸 (CircleGeometry / ShapeGeometry) は one-sided の為、y 下向きの
  // 投影 (camera の top 0・bottom H) で裏面になり見えない (回 72 で確かめた:
  // 小さい日・花びら・あわ・粉の舞が写真に写っていなかった)。DoubleSide で両面を描く。
  function petalMat(color) {
    let m = petalMats.get(color);
    if (!m) { m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }); petalMats.set(color, m); }
    return m;
  }
  function flowerHead(x, y, petal, z0, seed) {
    const rot = (gr(seed + 1) - 0.5) * 0.9;          // 花ごとの回り (Stamp でない)
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5 + rot +
        (gr(seed * 5 + i * 3) - 0.5) * 0.24;         // 花びらごとに很小的な角度のずれ
      const ps = 0.86 + 0.28 * gr(seed * 7 + i * 5 + 1); // 花びらの大きさ (1 枚ずつ違う)
      const m = new THREE.Mesh(petalGeo, petalMat(petal));
      m.scale.set(ps, ps, 1);
      m.position.set(x + Math.cos(a) * 8, y + Math.sin(a) * 8, z0 + 0.5);
      m.userData.flower = seed;
      m.userData.petal = i;
      scene.add(m);
    }
    const c = new THREE.Mesh(heartGeo, new THREE.MeshBasicMaterial({ color: C_HEART, side: THREE.DoubleSide }));
    c.position.set(x, y, z0 + 0.6);
    c.userData.flower = seed;
    scene.add(c);
  }
  const leafGeo = new THREE.CircleGeometry(4, 10);
  function flower(x, yPot, petal, z0 = -44, seed = 0) {
    // つぼ・茎の高さ・葉の位置は花ごとに很小的な違い (手仕事の花)。
    const pw = 36 * (0.88 + 0.24 * gr(seed + 2));
    const ph = 26 * (0.9 + 0.2 * gr(seed + 4));
    const sh = 26 * (0.9 + 0.2 * gr(seed + 6));
    // つぼのしたは面の其上 (はみ出しで浮かない — 中心でなくしたを錨にする)。
    const pot = slab(pw, ph, 4, C_POT, x, yPot + (26 - ph) / 2, z0); // つぼ
    pot.userData.flower = seed;
    pot.userData.pot = 1;
    const top = yPot + 13 - ph;                     // つぼの上の面
    const stem = slab(4, sh, 2, C_STEM, x, top - sh / 2, z0); // 茎 (つぼの上から)
    stem.userData.flower = seed;
    // 茎の葉 2 枚 (花が「生えた」絵。顔は付けない・茎の高さにalongして違う所)
    const l1 = new THREE.Mesh(leafGeo, petalMat(C_STEM));
    l1.position.set(x - 6, top - sh * 0.72 - 3 * gr(seed + 8), z0 + 0.4);
    const l2 = new THREE.Mesh(leafGeo, petalMat(C_STEM));
    l2.position.set(x + 6, top - sh * 0.42 - 3 * gr(seed + 9), z0 + 0.4);
    l1.userData.flower = seed;
    l2.userData.flower = seed;
    scene.add(l1, l2);
    flowerHead(x, top - sh - 7, petal, z0, seed);   // 頭
  }
  function sack(x, y, w, h, color, seed = 0) {
    // 折り目と口の割合は袋ごとに很小的な違い (同じ型の Stamp でない)。
    const body = slab(w, h, 4, color, x, y, -44);   // 袋
    body.userData.sack = seed;
    const fold = slab(w * (0.5 + 0.22 * gr(seed + 61)), 3, 1, C_FOLD,
      x, y - h * (0.05 + 0.2 * gr(seed + 67)), -43.5); // 折り目
    fold.userData.sack = seed;
    const knot = slab(w * (0.26 + 0.1 * gr(seed + 71)), 12, 4, C_KNOT,
      x, y - h / 2 - 5, -44);                       // くくった口
    knot.userData.sack = seed;
  }

  // ---- 窓 (左上・うすい水色の壁に)。玻璃は ART の 235 未満に収める。
  // 左の箱のグリッド (x 36〜330) より広くして、はしと上が見えるようにする。 ----
  slab(430, 290, 1, C_SUN, 190, 125, -46, 0.07);     // 窓のまわりの光のはり (ふちの後ろ)
  slab(340, 214, 5, C_FRAME, 190, 125, -45);         // 窓のふち
  slab(316, 190, 4, C_GLASS, 190, 125, -44);         // 玻璃
  slab(316, 91, 1, C_GLASS_HI, 190, 75.5, -43.8);   // 玻璃の上の半面 (空が明るい側)

  // ---- 窓の外の眺め (5 周目): 遠い丘と、ゆっくり漂う雲。玻璃が「平面」でなく
  // 「外の見える窓」になる — 日の光の「出所」。丘はドーム (ShapeGeometry) で
  // 玻璃の内に収める (底は玻璃のした 218)。雲は丸 3 つの集まり。
  // 玻璃より後 (added later)・まぐさより前 (added earlier) に置く — まぐさの
  // 格子が丘と雲を横切る (bar が外の前にある絵)。
  function dome(r, color, x, y) {
    // 画面は +y が下。弧を shape 空間の -y 側に取る (画面上は上へ膨らむ)。
    const s = new THREE.Shape();
    s.moveTo(-r, 0);
    for (let i = 1; i < 16; i++) {
      const a = Math.PI - (i * Math.PI) / 16;
      s.lineTo(Math.cos(a) * r, -Math.sin(a) * r);
    }
    s.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 16),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    m.position.set(x, y, -43.75);
    scene.add(m);
    return m;
  }
  dome(55, C_HILL_FAR, 95, 218);
  dome(40, C_HILL_NEAR, 200, 218);
  dome(48, C_HILL_FAR, 300, 218);
  // 雲: 1 輪につき丸 3 つ。漂いは粉の舞と同じ型 (位置の正弦・明滅でない)。
  // 周期 ~52 秒 (ω 0.12) — 0.1 秒で 0.13 px 未満 (検査で言う)。
  function cloud(x, y, ph, seed) {
    // 丸 3 つの集まりの形は雲ごとに很小的な違い (同じ Stamp の雲でしない)。
    for (let k = 0; k < 3; k++) {
      const dx = (k - 1) * 14 + (gr(seed * 3 + k * 5 + 1) - 0.5) * 10;
      const dy = (gr(seed * 7 + k * 11 + 2) - 0.5) * 10;
      const r = 7 + 8 * gr(seed * 13 + k * 17 + 3);
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 12), petalMat(C_CLOUD));
      m.position.set(x + dx, y + dy, -43.7);
      m.userData.drift = { bx: x + dx, by: y + dy, ph };
      m.onBeforeRender = () => {
        const t = performance.now() / 1000, d = m.userData.drift;
        m.position.x = d.bx + Math.sin(t * 0.12 + d.ph) * 10;
        m.position.y = d.by + Math.cos(t * 0.09 + d.ph) * 3;
      };
      scene.add(m);
    }
  }
  cloud(250, 66, 0.7, 0);
  cloud(140, 100, 2.9, 1);

  const disc = new THREE.Mesh(new THREE.CircleGeometry(15, 20),
    new THREE.MeshBasicMaterial({ color: C_SUN_DISC, side: THREE.DoubleSide }));
  disc.position.set(105, 72, -43.7);                // 窓の内の小さい日 (丸)
  scene.add(disc);
  slab(8, 190, 3, C_FRAME, 190, 125, -43.5);         // まぐさ (縦)
  slab(316, 8, 3, C_FRAME, 190, 125, -43.5);         // まぐさ (横)
  slab(360, 14, 4, C_SILL, 190, 239, -44);           // さん
  slab(44, 4, 1, C_SHADOW, 300, 233.5, -43.7, 0.15); // つぼの陰 (さん上・つぼの後ろ)
  flower(300, 219, 0xf0789a, -43.6, 0);              // さん上的小さな花 (玻璃の前)
  // 玻璃の反射の筋 2 本 (うすい・傾く)。ガラスが「面」で読める (玻璃より手前・
  // まぐさより奥)。色は上の半面と同じ (各画素 235 未満)。
  const gl1 = slab(26, 120, 1, C_GLASS_HI, 150, 130, -43.6, 0.5);
  const gl2 = slab(16, 90, 1, C_GLASS_HI, 250, 110, -43.6, 0.5);
  // 10 周目: 反射の筋 2 本も 同じ傾き (-0.5) だった — 筋ごとに 很小的な差。
  gl1.rotation.z = -0.5 + (gr(109) - 0.5) * 0.08;
  gl2.rotation.z = -0.5 + (gr(110) - 0.5) * 0.08;

  // ---- 壁の腰帯 (水平の明線 2 本)。無地の壁に奥行きを足す (盤より奥) ----
  slab(1280, 5, 1, C_RAIL, 640, 302, -46.5);
  slab(1280, 3, 1, C_RAIL_HI, 640, 297.5, -46.5);

  // ---- 壁の板のめ (6 周目・8 周目): 壁は 1 色の平らな面だった (腰帯 1 本
  // だけ)。6 周目は很小的な縦のめを足したが、5 本は 256 px 間隔の完全な
  // 等間隔・同じ幅 3 px・同じ色 — 機械の格子だった (7 周目の台の筋と同じ
  // 敵)。8 周目はめを「板ごとの継ぎ目」にした: 板の幅が不同的な 7 本
  // (すき間 92〜252 px・どのすき間も同じでない)、幅 2/3 px の 2 種、
  // 色もうすい 2 種 (板ごとにうすい染みの違い)。腰帯 (z -46.5) より奥
  // (z -46.6) — 腰帯はめの前を通る。窓と盤のうしろは隠れても構わない。 ----
  const SEAM_X = [96, 262, 388, 640, 872, 1010, 1188];
  const SEAM_W = [3, 2, 3, 2, 3, 2, 3];
  const SEAM_C = [C_WALL_SEAM, C_WALL_SEAM2, C_WALL_SEAM, C_WALL_SEAM2,
    C_WALL_SEAM, C_WALL_SEAM2, C_WALL_SEAM];
  for (let i = 0; i < SEAM_X.length; i++) {
    slab(SEAM_W[i], 528, 1, SEAM_C[i], SEAM_X[i], 264, -46.6);
  }

  // ---- 日の光 (窓の右の壁と、台の上。うすいので盤のじゃまにならない) ----
  // 壁の光は「窓の形の光の面」にする: 2 × 2 の暖色の面 + まぐさの陰の十字。
  // 「窓から日がさす」が壁の上で読める (前の版はうすい面 1 枚だった)。
  // 盤より奥 (z -44) の為、盤のうしろは隠れても盤のじゃまにならない。
  // 10 周目: その 2 × 2 は 完全な格子だった (同じ 70×70・すきま 一律 6 px・
  // 十字も 定位置) — 機械の格子。本物の窓の光は 揺れる: 行ごとの横のすきま
  // (3〜10)・列ごとの縦のすきま (3〜10)・面 8 枚の大きさ (64〜76)・全体
  // (±3) を 1 枚ずつ 手置きする (黄金比の列・決定的・周期なし)。まぐさの陰は
  // 面 4 枚の 範囲の 中心に 追随する。色・数・透明度・z は 其のまま。
  const wallCX = 445 + (gr(83) - 0.5) * 6, wallCY = 150 + (gr(84) - 0.5) * 6;
  const wX = [], wW = [], wY = [], wH = [];
  for (let j = 0; j < 2; j++) {
    const g = 3 + 7 * gr(75 + j), wl = 64 + 12 * gr(77 + j), wr = 64 + 12 * gr(79 + j);
    wX.push([wallCX - g / 2 - wl / 2, wallCX + g / 2 + wr / 2]);
    wW.push([wl, wr]);
  }
  for (let i = 0; i < 2; i++) {
    const g = 3 + 7 * gr(81 + i), h0 = 64 + 12 * gr(85 + i), h1 = 64 + 12 * gr(87 + i);
    wY.push([wallCY - g / 2 - h0 / 2, wallCY + g / 2 + h1 / 2]);
    wH.push([h0, h1]);
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++)
      slab(wW[j][i], wH[i][j], 1, C_SUN, wX[j][i], wY[i][j], -44, 0.12);
  const wTop = Math.min(wY[0][0] - wH[0][0] / 2, wY[1][0] - wH[1][0] / 2);
  const wBot = Math.max(wY[0][1] + wH[0][1] / 2, wY[1][1] + wH[1][1] / 2);
  const wL = Math.min(wX[0][0] - wW[0][0] / 2, wX[1][0] - wW[1][0] / 2);
  const wR = Math.max(wX[0][1] + wW[0][1] / 2, wX[1][1] + wW[1][1] / 2);
  slab(6, wBot - wTop + 8, 1, C_FRAME, (wL + wR) / 2, (wTop + wBot) / 2, -43.9, 0.35); // まぐさの陰 (縦)
  slab(wR - wL + 8, 6, 1, C_FRAME, (wL + wR) / 2, (wTop + wBot) / 2, -43.9, 0.35);     // まぐさの陰 (横)
  slab(380, 70, 1, C_SUN, 300, 600, -39, 0.12);      // 台の光
  // 窓から台へさす斜めの光の筋 2 本 (傾ける・うすい)。晴れた昼の読ませ物。
  // 10 周目: 筋 2 本は 同じ傾き (-0.32) だった — 同じ Stamp。筋ごとに 很小的な
  // 差 (±0.03 rad・どちらも 傾いたまま)。幅・位置・透明度は 其のまま。
  const rayA = slab(64, 240, 1, C_SUN, 285, 320, -43, 0.12);
  const rayB = slab(44, 200, 1, C_SUN, 370, 455, -43, 0.11);
  rayA.rotation.z = -0.32 + (gr(107) - 0.5) * 0.06;
  rayB.rotation.z = -0.32 + (gr(108) - 0.5) * 0.06;

  // ---- 木の作業台 (した) と木の目 ----
  slab(1280, 180, 6, C_TABLE, 640, 630, -40);        // 台
  slab(1280, 26, 6, C_TABLE_EDGE, 640, 540, -39);   // 台のふち
  slab(1280, 6, 1, C_SHADOW, 640, 524, -46, 0.12);  // 壁と台の接線の陰 (台が壁に立つ)
  // ---- 板ごとの木目 (7 周目): 横 3 本の目は全幅の一直線 (機械の筋) だった。
  // 板のすき目 (x 120・300・980・1160・したの C_TABLE_EDGE) で 5 枚の板に
  // 切り、板ごとに很小的な上下のずれ (±2 px) と很小的な継ぎ目のすき (2 px)
  // を付けた — 木目が「板のもの」になる (手仕事の筋)。色・厚み・z は其のまま。
  // 盤 (z -8) の奥 (z -39) の為、盤のじゃまにならない。 ----
  const PLANKS = [[2, 117], [123.5, 296.5], [303.5, 976.5], [983.5, 1156.5], [1163.5, 1278]];
  const GRAIN_ROWS = [600, 645, 690];
  const GRAIN_DY = [[0, -2, 1.5, -1, 2], [-1.5, 2, -2, 1, -1], [1, -1, 2, -2, 1.5]];
  for (let r = 0; r < 3; r++) {
    for (let p = 0; p < 5; p++) {
      const [x0, x1] = PLANKS[p];
      slab(x1 - x0, 3, 1, C_GRAIN, (x0 + x1) / 2, GRAIN_ROWS[r] + GRAIN_DY[r][p], -39);
    }
  }
  // ---- 台のふしと很小的な木目 (6 周目): 台は 1 色の面 + 横 3 本の線だった。
  // ふし 2 つ (很小的な丸) と很小的な木目 4 本 (横線の合間の所) が平さを割る。
  // 見える所 (盤と HUD の外) に置く。丸は DoubleSide (回 72 の型)。 ----
  const knotA = new THREE.Mesh(new THREE.CircleGeometry(5, 10), petalMat(C_WOOD_KNOT));
  knotA.position.set(170, 668, -38.4);
  const knotB = new THREE.Mesh(new THREE.CircleGeometry(4, 10), petalMat(C_WOOD_KNOT));
  knotB.position.set(1060, 655, -38.4);
  scene.add(knotA, knotB);
  slab(60, 3, 1, C_GRAIN, 80, 640, -38.4);
  slab(44, 3, 1, C_GRAIN, 330, 566, -38.4);
  slab(56, 3, 1, C_GRAIN, 980, 640, -38.4);
  slab(40, 3, 1, C_GRAIN, 1200, 586, -38.4);
  slab(3, 176, 1, C_TABLE_EDGE, 120, 630, -38.5);    // 板のすき目 (たて)
  slab(3, 176, 1, C_TABLE_EDGE, 300, 630, -38.5);
  slab(3, 176, 1, C_TABLE_EDGE, 980, 630, -38.5);
  slab(3, 176, 1, C_TABLE_EDGE, 1160, 630, -38.5);
  slab(430, 22, 1, C_SHADOW, 640, 700, -38, 0.14);   // ケースのしたの陰 (はしだけ見える)

  // ---- 光の筋の着地 (5 周目): 斜めの筋が台のふちで終わっていたのを、
  // 「窓の形の光の面」2 × 2 + まぐさの陰の十字で着かせる。光の道 (外 → 窓 →
  // 壁 → 台) が完成する。台の表面 (z -37) の手前・盤 (z -8) の奥。
  // 10 周目: 着地も 完全な 2 × 2 だった (同じ 55×38・すきま 一律) — 壁の光と
  // 同じ型で 面ごとに 手置き (行ごとの横のすきま・列ごとの縦のすきま・大きさ・
  // 全体)。まぐさの陰は 面の範囲の 中心に 追随する。色・数・透明度・z は 其のまま。
  const poolCX = 415 + (gr(93) - 0.5) * 6, poolCY = 606 + (gr(94) - 0.5) * 6;
  const pX = [], pW = [], pY = [], pH = [];
  for (let j = 0; j < 2; j++) {
    const g = 3 + 5 * gr(95 + j), wl = 50 + 10 * gr(97 + j), wr = 50 + 10 * gr(99 + j);
    pX.push([poolCX - g / 2 - wl / 2, poolCX + g / 2 + wr / 2]);
    pW.push([wl, wr]);
  }
  for (let i = 0; i < 2; i++) {
    const g = 3 + 5 * gr(101 + i), h0 = 34 + 8 * gr(103 + i), h1 = 34 + 8 * gr(105 + i);
    pY.push([poolCY - g / 2 - h0 / 2, poolCY + g / 2 + h1 / 2]);
    pH.push([h0, h1]);
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++)
      slab(pW[j][i], pH[i][j], 1, C_SUN, pX[j][i], pY[i][j], -36.5, 0.12);
  const pTop = Math.min(pY[0][0] - pH[0][0] / 2, pY[1][0] - pH[1][0] / 2);
  const pBot = Math.max(pY[0][1] + pH[0][1] / 2, pY[1][1] + pH[1][1] / 2);
  const pL = Math.min(pX[0][0] - pW[0][0] / 2, pX[1][0] - pW[1][0] / 2);
  const pR = Math.max(pX[0][1] + pW[0][1] / 2, pX[1][1] + pW[1][1] / 2);
  slab(6, pBot - pTop + 8, 1, C_FRAME, (pL + pR) / 2, (pTop + pBot) / 2, -36.4, 0.3);
  slab(pR - pL + 8, 6, 1, C_FRAME, (pL + pR) / 2, (pTop + pBot) / 2, -36.4, 0.3);

  // ---- 右の棚: 棚の板と 3 本の粉の袋と小さな花 ----
  slab(360, 16, 5, C_FRAME, 1072, 508, -45);         // 棚の板
  slab(356, 5, 1, C_SHADOW, 1072, 520, -44.4, 0.13);// 棚の下の陰 (壁に)
  slab(10, 26, 4, C_FRAME, 930, 529, -45);           // 棚の支え
  slab(10, 26, 4, C_FRAME, 1214, 529, -45);
  sack(962, 466, 92, 68, C_SACK, 0);
  sack(1064, 471, 80, 58, C_SACK2, 1);
  sack(1140, 477, 56, 46, C_SACK, 2);               // 小さい粉の袋 (3 番目)
  slab(84, 4, 1, C_SHADOW, 962, 501.5, -43.9, 0.15);  // 袋のしたの陰 (棚の上)
  slab(72, 4, 1, C_SHADOW, 1064, 501.5, -43.9, 0.15);
  slab(50, 4, 1, C_SHADOW, 1140, 501.5, -43.9, 0.15);
  flower(1222, 487, 0xf0789a, -44, 1);              // いちご色の小さな花

  // ---- 左の台の上: 白い小さな花と こねをのばす棒 ----
  // 花は台 (z -40) の前に置いて見せる (前は台の後ろで隠れていた)。
  slab(48, 4, 1, C_SHADOW, 110, 624.5, -38.6, 0.15); // つぼの陰 (台の上)
  flower(110, 610, 0xfff6e8, -38.5, 2);
  const pinGeo = new THREE.CylinderGeometry(11, 11, 110, 12);
  const handGeo = new THREE.CylinderGeometry(5, 5, 16, 10);
  const pin = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: C_PIN }));
  pin.rotation.z = Math.PI / 2;
  pin.position.set(250, 585, -38);
  scene.add(pin);
  for (const hx of [187, 313]) {
    const hand = new THREE.Mesh(handGeo, new THREE.MeshBasicMaterial({ color: C_FRAME }));
    hand.rotation.z = Math.PI / 2;
    hand.position.set(hx, 585, -38);
    scene.add(hand);
  }
  slab(150, 5, 1, C_SHADOW, 250, 599, -38.6, 0.13);  // 棒の陰 (台の上)
  // 台の粉のあと (棒のした) と もろこ 3 つ。「働いた所」が読める (うすい)。
  slab(90, 10, 1, C_FLOUR, 210, 612, -38.4, 0.4);
  slab(56, 8, 1, C_FLOUR, 300, 618, -38.4, 0.35);
  slab(7, 5, 1, C_GRAIN, 350, 610, -38.4);
  slab(5, 4, 1, C_GRAIN, 160, 620, -38.4);
  slab(6, 4, 1, C_GRAIN, 860, 612, -38.4);

  // ---- 右の台の上: こねのあわと こね ----
  const bowlShape = new THREE.Shape();
  bowlShape.moveTo(-26, 0); bowlShape.lineTo(26, 0);
  bowlShape.lineTo(16, 24); bowlShape.lineTo(-16, 24);
  bowlShape.closePath();
  const bowl = new THREE.Mesh(new THREE.ShapeGeometry(bowlShape),
    new THREE.MeshBasicMaterial({ color: C_BOWL, side: THREE.DoubleSide }));
  bowl.position.set(900, 578, -38);
  scene.add(bowl);
  const dough = new THREE.Mesh(new THREE.CircleGeometry(12, 14),
    new THREE.MeshBasicMaterial({ color: C_DOUGH, side: THREE.DoubleSide }));
  dough.position.set(900, 570, -37.9);
  scene.add(dough);
  slab(56, 5, 1, C_SHADOW, 900, 604, -38.6, 0.13);   // あわの陰 (台の上)

  // ---- 光の中の粉の舞 (光の塵)。很小の暖色の粒 7 つがゆっくり漂う ----
  // 周期 ~18〜23 秒の正弦の漂い (明滅ではない — ART: 1 秒に 3 回より多くしない)。
  // 動きは onBeforeRender の内 (main.js は 600 行の決まりの為、呼び出しを足さない)。
  // 粒 2 集まり: 光の筋の所 (題と終わりで見える) と 盤の右の細い壁 (遊びで見える)。
  const moteGeo = new THREE.CircleGeometry(2.6, 8);
  const moteMat = new THREE.MeshBasicMaterial({ color: C_MOTE, side: THREE.DoubleSide });
  const moteSpots = [[270, 240], [320, 330], [380, 420], [300, 470],
    [835, 150], [850, 300], [840, 430]];
  for (let i = 0; i < moteSpots.length; i++) {
    const m = new THREE.Mesh(moteGeo, moteMat);
    const [bx, by] = moteSpots[i];
    m.position.set(bx, by, -42);
    // 位相は等差 (i × 1.7) でなく黄金比の列・漂いの広がりも粒ごとに很小的な
    // 違い (同じ Stamp の粒でしない)。広がり 9/7 の内 (検査の上限其のまま)。
    m.userData.drift = { bx, by, ph: gr(i + 31) * Math.PI * 2,
      ax: 6.5 + 2.5 * gr(i + 41), ay: 4.5 + 2.5 * gr(i + 53) };
    m.onBeforeRender = () => {
      const t = performance.now() / 1000, d = m.userData.drift;
      m.position.x = d.bx + Math.sin(t * 0.35 + d.ph) * d.ax;
      m.position.y = d.by + Math.cos(t * 0.27 + d.ph) * d.ay;
    };
    scene.add(m);
  }

  // 景色は盤より奥 (z <= -30) だけ。盤のケース (z -8) の前に出さない。
  return { };
}