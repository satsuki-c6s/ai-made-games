// snow.js — 面4「雪の温泉の里」の物と配置 (回16・回52 で 2 周目・回86 で 3 周目)
// 専用の地形 (小川・温泉の湯・石の道) と物 (雪だるま・灯ろう・湯おけ・
// 木の橋・宿・湯の塔・雪だま・雪松)。
// 雪は白く飛ばさず、青い影と橙の灯で見せる (ART):
//   雪は青みのある白 (#eef2f6 前後)、灯りは橙の emissive、地形の影は青い差し光。
// 回52 (2 周目): 6 種の専用物の形を一段良く (物の数・size・位置は 1 周目と同じ)。
//   灯りに橙の輪 (additive・低 opacity — 白く飛ばさない)・雪の盛土 (flat・穴は抜ける)。
// 回86 (3 周目): 「青い影と橙の灯」を 1 段上げる (物の数・size・位置は 2 周目と同じ)。
//   物の部品: 煤の目・肩の雪・つり氷 (青い ICE)・とび石・手水・湯の管・雪の輪。
//   地形: 温泉のまわりの橙の灯りの輪・青い影の斑 (aoshadow)・湯の噴気口 2 か所。
// 回120 (4 周目): 「青い影と橙の灯」の 4 周目 (物の数・size・位置は 3 周目と同じ)。
//   物: 雪だるまの手提灯・灯ろうの灯りの紙・湯おけの湯気 3 本目・橋の入口の灯ろう・
//       宿の門前の石灯ろう 2 本・湯の塔の暖簾と根元の灯り石。すべてに 青い影の雪 (SNOW_SHADE)。
//   地形: 小川とばし (とび石 4 か所・flat)・温泉の灯り石 6 個 (橙の emissive)。
// createTown / createHarbor / createPark と同じ形 { objects, spawn } を返す。
// 回133 (気持ちよさ 4 周目): 物の列 (ROWS) を 面4 にも広げる (rows.js の共通機械)。
//   小物を 1.25m 間隔で並べるので、穴が列に沿って動くと高々 1 個ずつ順に落ちる
//   (続けて落とすと倍率が上がる — 回30 の comboMult と噛み合う)。
//   列の分だけ散らしを減らす (物の数は 94 のまま・育つ量の境は test/snow が守る)。
// 回155 (5 周目): 「青い影と橙の灯」の 5 周目 (物の数・size・位置は 4 周目と同じ)。
//   木目 (textures.js の drawWood) を 湯おけ・橋の床・宿の縁側・湯の塔の本体に。
//   物の部品: 湯おけの 薪の山・雪だるまの 掃き雪の箒・灯ろうの 雪解けの 水たまりと
//   吊る灯りの 橙の輪・橋の 反対側の入口の灯籠・宿の 門前の 下駄と 暖簾のしたの
//   橙の灯・湯の塔の 見張りの旗。すべてに 青い影の雪 (SNOW_SHADE) を 1 枚。
//   地形: 青い影の斑 2 か所追加 (計 7)。
import * as THREE from 'three';
import { placeRows } from './rows.js'; // 物の列の共通機械 (回65 と同じ・回133 で面4 にも)
import { drawWood } from './textures.js'; // 木目 (回152 の港・回153 の遊園地と同じ作法)

// 物の列 (回133): 面1〜3 と同じ 付け方 (rows.js が rowId / rowIndex を付ける)。
export const ROWS = [
  // 小川の東岸 (小川と南北の道のあいだ) — 雪だまの列 5 個
  { kind: 'snowball', n: 5, x0: -6.2, z0: -10, dx: 0, dz: 1, rotY: 0 },
  // 温泉の湯の東側 (石のふちと灯ろうの外) — 湯おけの列 4 本
  { kind: 'yuoke', n: 4, x0: 24, z0: 2, dx: 0, dz: 1, rotY: 0 },
  // 西の雪野 (東西の道の南・雪松と盛土の外) — 雪だるまの列 4 体
  { kind: 'yukidaruma', n: 4, x0: -20, z0: -7, dx: 1, dz: 0, rotY: 0 },
];

export const KINDS = {
  // こもの (帯: こもの ≤0.7)
  snowball: 0.45, yuoke: 0.55, yukidaruma: 0.65,
  // まちの道具 (帯: ≤1.1)
  ishidourou: 0.9,
  // くるまときの帯 (≤1.9) — 里の橋と雪松はここ
  hashi: 1.6, matsu: 1.7,
  // いえとみせの帯 (≤3.2) — 里の宿はここ (面の目標)
  ryokan: 2.8,
  // とうの帯 (≤4.5)
  tou: 4.5,
};

// bench(n) が面4で使う物 (小さい物中心・橋と雪松も少し)
export const BENCH_KINDS = ['snowball', 'yuoke', 'yukidaruma', 'ishidourou',
  'snowball', 'yuoke', 'yukidaruma', 'ishidourou', 'matsu', 'hashi'];

// ---------- 色 (雪の温泉の里: 青い影と橙の灯) ----------
const COLORS = {
  snowball: ['#eef2f6', '#e6ecf2', '#f2f5f8'],
  yuoke: ['#a9743f', '#8d5a2b', '#b98a52'],
  yukidaruma: ['#eef2f6', '#e8eef4', '#f2f5f8'],
  ishidourou: ['#8a9098', '#7a8088', '#99a1a9'],
  hashi: ['#a9743f', '#8d5a2b', '#b98a52'],
  matsu: ['#4a6a52', '#3f5f4a', '#557a5f'],
  ryokan: ['#a87a52', '#8a6248', '#b8895a', '#9a7050'],
  tou: ['#8a6248', '#7a5a42', '#9a7050'],
};
const SCARF = ['#e8763c', '#4a7fb5', '#c25a4a']; // 雪だるまのまきもの (橙为主)
const NOREN = ['#c25a4a', '#4a7fb5', '#e8763c']; // 宿の暖簾
const SNOW = '#eef2f6'; // 雪の白 (青みのある白 — 白く飛ばさない)
const SNOW_SHADE = '#dce6f0'; // 青い影の雪 (回120: SNOW と 影の斑 #c9d6e8 のあいだの青み)
const ICE = '#cfe2ee'; // つり氷 (薄い青 — 白ではなく青い影的一侧・回86)
const WOOD_DARK = '#7c5327';
const ROOF = '#5a6472'; // 雪に覆える前の屋根 (青っぽい暗い板)
const STONE = '#9aa2ac';

// ---------- 木目 (回155: textures.js を 雪の里へ 広げる — 港と 遊園地 と 同じ作法) ----------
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
      if (!drawWood(c, 33)) return null; // 描けなければ 諦める (ゲームは 壊さない)
      woodPatternCanvas = c;
    } catch (e) { return null; }
  }
  return woodPatternCanvas;
}
// repeat は「1 枚の 模様が 何回 並ぶか」。物の 部品の uv は 面ごとに 0〜1 なので
// repeat 1 のままでよい。橋の 床のような 長い板は repeat を 上げる。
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

// 橙の灯 (emissive — 影に橙の灯を見せる。白く光らせない)
function glowMat() {
  return new THREE.MeshLambertMaterial({ color: '#40260f', emissive: '#ff9a3c' });
}
function glowBox(w, h, d) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glowMat());
  m.castShadow = true;
  return m;
}
// 橙の灯りの輪 (回52): additive・低 opacity・depthWrite なし —
// 灯りのまわりをほんのり橙に染める (bloom は弱く — ART。白く飛ばさない)。
function halo(r) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8),
    new THREE.MeshBasicMaterial({
      color: '#ff9a3c', transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  m.castShadow = false;
  return m;
}

// ---------- 部品 ----------
function M(color, opts) { return new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})); }
function mesh(geo, color, opts) { const m = new THREE.Mesh(geo, M(color)); m.castShadow = true; return m; }
function box(w, h, d, color) { return mesh(new THREE.BoxGeometry(w, h, d), color); }
function cyl(rt, rb, h, color, seg) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 14), color); }
function sph(r, color, flat) { return mesh(new THREE.SphereGeometry(r, 10, 8), color, flat ? { flatShading: true } : undefined); }

// ---------- 物の作り手 (足は y=0) ----------
const BUILD = {
  // 雪だま (ころがした 2 つの雪だま)
  snowball(c) {
    const g = new THREE.Group();
    const s = sph(0.3, c, true); s.position.y = 0.24; s.scale.y = 0.82; g.add(s);
    const s2 = sph(0.16, '#f2f5f8', true); s2.position.set(0.22, 0.12, 0.14); g.add(s2);
    return g;
  },
  // 湯おけ (木の桶・湯面と湯気)
  yuoke(c) {
    const g = new THREE.Group();
    const tub = cyl(0.42, 0.36, 0.5, c); tub.position.y = 0.25; g.add(tub);
    const band = cyl(0.43, 0.43, 0.08, '#5a5248'); band.position.y = 0.42; g.add(band);
    const water = cyl(0.36, 0.36, 0.04, '#a8ccd8'); water.position.y = 0.48; g.add(water);
    const s1 = sph(0.09, '#e8eef2', true); s1.position.set(0.1, 0.64, 0.05); g.add(s1);
    const s2 = sph(0.07, '#e8eef2', true); s2.position.set(-0.08, 0.74, -0.04); g.add(s2);
    // --- 回52 (2 周目): 板の目地 (縦の板 6 本) + 下の輪 + 柄杓 (縁に掛ける) ---
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const st = box(0.05, 0.42, 0.03, WOOD_DARK);
      st.position.set(Math.sin(a) * 0.395, 0.24, Math.cos(a) * 0.395);
      st.rotation.y = a;
      g.add(st);
    }
    const band2 = cyl(0.385, 0.385, 0.06, '#5a5248'); band2.position.y = 0.1; g.add(band2);
    const ladleHandle = cyl(0.025, 0.025, 0.5, WOOD_DARK, 6);
    ladleHandle.rotation.z = Math.PI / 2 - 0.25;
    ladleHandle.position.set(0.18, 0.56, 0.12); g.add(ladleHandle);
    const ladleCup = cyl(0.09, 0.07, 0.09, WOOD_DARK, 8);
    ladleCup.position.set(0.42, 0.63, 0.12); g.add(ladleCup);
    // --- 回86 (3 周目): 縁の タオル + 縁の 雪の輪 + 根元の 小石 ---
    const tw1 = box(0.26, 0.05, 0.16, '#e8eef2'); tw1.position.set(-0.16, 0.53, -0.3); g.add(tw1);
    const tw2 = box(0.22, 0.05, 0.14, '#dfe8ee'); tw2.position.set(-0.14, 0.58, -0.29); tw2.rotation.y = 0.2; g.add(tw2);
    const snr = cyl(0.44, 0.44, 0.03, SNOW); snr.position.y = 0.505; g.add(snr);
    [[0.3, 0.28], [-0.32, 0.18], [0.1, -0.42]].forEach((p, i) => {
      const pb = sph(0.07 + i * 0.012, '#8a9098'); pb.position.set(p[0], 0.05, p[1]); g.add(pb);
    });
    // --- 回120 (4 周目): 縁の 青い影の雪 + 3 本目の 湯気 ---
    const ys = sph(0.14, SNOW_SHADE, true); ys.scale.y = 0.45;
    ys.position.set(-0.3, 0.52, 0.22); ys.userData.r120 = 'snowshade'; g.add(ys);
    const s3 = sph(0.06, '#e8eef2', true); s3.position.set(0.02, 0.86, 0.08);
    s3.userData.r120 = 'steam3'; g.add(s3);
    // --- 回155 (5 周目): 桶の本体に 木目 + 根元の 薪の山 + 青い影の雪 ---
    applyWood(tub).userData.r155 = 'woodgrain';
    [[0.62, 0.07, -0.18, 0], [0.66, 0.07, 0.06, 0.3], [0.63, 0.17, -0.06, 0.15]].forEach((p) => {
      const log = cyl(0.06, 0.06, 0.5, WOOD_DARK, 8);
      log.rotation.z = Math.PI / 2; log.rotation.y = p[3];
      log.position.set(p[0], p[1], p[2]);
      log.userData.r155 = 'firewood'; g.add(log);
    });
    const ys155 = sph(0.12, SNOW_SHADE, true); ys155.scale.y = 0.4;
    ys155.position.set(0.35, 0.04, 0.4); ys155.userData.r155 = 'snowshade'; g.add(ys155);
    return g;
  },
  // 雪だるま (雪の玉 3 つ・ニンジンのはな・まきもの・枝の腕)
  yukidaruma(c, ci) {
    const g = new THREE.Group();
    const b1 = sph(0.42, c, true); b1.position.y = 0.34; g.add(b1);
    const b2 = sph(0.3, c, true); b2.position.y = 0.9; g.add(b2);
    const b3 = sph(0.22, c, true); b3.position.y = 1.3; g.add(b3);
    // 煤のボタンとめ
    const coal = '#2e2a28';
    [[0, 0.82, 0.27], [0, 0.98, 0.26]].forEach((p) => {
      const k = sph(0.035, coal); k.position.set(p[0], p[1], p[2]); g.add(k);
    });
    // ニンジンのはな (橙 — 灯りと同じ色合わせ)
    const nose = mesh(new THREE.ConeGeometry(0.05, 0.22, 8), '#e8863c');
    nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.3, 0.28); g.add(nose);
    // まきもの (橙为主)
    const sc = SCARF[ci % SCARF.length];
    const scarf = cyl(0.24, 0.27, 0.1, sc); scarf.position.y = 1.1; g.add(scarf);
    const tail = box(0.08, 0.3, 0.05, sc); tail.position.set(0.15, 0.96, 0.2); g.add(tail);
    // 枝の腕
    const arm = cyl(0.025, 0.025, 0.5, WOOD_DARK, 6);
    arm.rotation.z = Math.PI / 2 - 0.35; arm.position.set(0.4, 0.95, 0); g.add(arm);
    const arm2 = cyl(0.025, 0.025, 0.5, WOOD_DARK, 6);
    arm2.rotation.z = -Math.PI / 2 + 0.35; arm2.position.set(-0.4, 0.95, 0); g.add(arm2);
    // --- 回52 (2 周目): 足の下の雪の盛土・ほくろのほほえみ・枝の指・雪の帽子・マフラーの結び目 ---
    const mound = sph(0.55, c, true); mound.scale.y = 0.3; mound.position.y = 0.06; g.add(mound);
    // ほほえみ (鼻の下の煤 3 つ)
    [[-0.09, 1.23], [0, 1.2], [0.09, 1.23]].forEach((p) => {
      const k = sph(0.028, coal); k.position.set(p[0], p[1], 0.2); g.add(k);
    });
    // 枝の指 (腕の先の小さな枝 2 本ずつ)
    const f1 = cyl(0.018, 0.018, 0.18, WOOD_DARK, 5);
    f1.rotation.z = -0.7; f1.position.set(0.7, 0.94, 0.05); g.add(f1);
    const f2 = cyl(0.018, 0.018, 0.16, WOOD_DARK, 5);
    f2.rotation.z = 0.5; f2.position.set(0.68, 0.82, -0.06); g.add(f2);
    const f3 = cyl(0.018, 0.018, 0.18, WOOD_DARK, 5);
    f3.rotation.z = 0.7; f3.position.set(-0.7, 0.94, 0.05); g.add(f3);
    const f4 = cyl(0.018, 0.018, 0.16, WOOD_DARK, 5);
    f4.rotation.z = -0.5; f4.position.set(-0.68, 0.82, -0.06); g.add(f4);
    // 雪の帽子 (頭のてっぺんにのる雪)
    const cap = mesh(new THREE.ConeGeometry(0.16, 0.14, 8), SNOW, { flatShading: true });
    cap.position.y = 1.53; g.add(cap);
    // マフラーの結び目 (垂れた側のそば)
    const knot = box(0.09, 0.11, 0.07, sc); knot.position.set(-0.18, 1.04, 0.18); g.add(knot);
    // --- 回86 (3 周目): 煤の目 + 肩の雪 + マフラーの房 ---
    [[-0.08, 1.36, 0.19], [0.08, 1.36, 0.19]].forEach((p) => {
      const e = sph(0.035, coal); e.position.set(p[0], p[1], p[2]); g.add(e);
    });
    [[-0.3, 1.0, 0], [0.3, 1.0, 0]].forEach((p) => {
      const sh = sph(0.12, SNOW, true); sh.scale.y = 0.45; sh.position.set(p[0], p[1], p[2]); g.add(sh);
    });
    [[0.12, 0.82, 0.22], [0.19, 0.87, 0.15]].forEach((p) => {
      const fr = box(0.05, 0.12, 0.04, sc); fr.position.set(p[0], p[1], p[2]); g.add(fr);
    });
    // --- 回120 (4 周目): 青い影の雪 + 手先の小さな橙の灯籠 (里の夜の見張り) ---
    const ssh = sph(0.26, SNOW_SHADE, true); ssh.scale.set(0.5, 0.9, 0.9);
    ssh.position.set(-0.3, 0.62, 0); ssh.userData.r120 = 'snowshade'; g.add(ssh);
    const lant = glowBox(0.1, 0.14, 0.1); lant.position.set(-0.68, 0.76, 0);
    lant.userData.r120 = 'lantern'; g.add(lant);
    const lgl = halo(0.16); lgl.position.set(-0.68, 0.76, 0);
    lgl.userData.r120 = 'halo'; g.add(lgl);
    // --- 回155 (5 周目): 雪を 掃く箒 (体のそばに 立てかける) + 帽子のそばの 青い影の雪 ---
    const broomH = cyl(0.025, 0.025, 0.85, WOOD_DARK, 6);
    broomH.rotation.z = 0.35; broomH.position.set(0.62, 0.45, 0.18);
    broomH.userData.r155 = 'broom'; g.add(broomH);
    const broomT = cyl(0.05, 0.11, 0.22, '#c9a05a', 8);
    broomT.rotation.z = 0.35; broomT.position.set(0.5, 0.13, 0.18);
    broomT.userData.r155 = 'broom'; g.add(broomT);
    const sh155 = sph(0.12, SNOW_SHADE, true); sh155.scale.y = 0.5;
    sh155.position.set(0.1, 1.5, -0.06); sh155.userData.r155 = 'snowshade'; g.add(sh155);
    return g;
  },
  // 灯ろう (石の灯ろう — 橙の灯りと雪の帽子)
  ishidourou(c) {
    const g = new THREE.Group();
    const base = cyl(0.34, 0.42, 0.22, c); base.position.y = 0.11; g.add(base);
    const pillar = cyl(0.12, 0.15, 0.7, c); pillar.position.y = 0.55; g.add(pillar);
    const platform = cyl(0.3, 0.24, 0.12, c); platform.position.y = 0.94; g.add(platform);
    // 灯りの箱 (橙の灯)
    const lamp = glowBox(0.4, 0.34, 0.4); lamp.position.y = 1.18; g.add(lamp);
    // 石の帽子と雪
    const cap = mesh(new THREE.ConeGeometry(0.42, 0.28, 4), c, { flatShading: true });
    cap.rotation.y = Math.PI / 4; cap.position.y = 1.5; g.add(cap);
    const snowcap = mesh(new THREE.ConeGeometry(0.3, 0.16, 4), SNOW, { flatShading: true });
    snowcap.rotation.y = Math.PI / 4; snowcap.position.y = 1.6; g.add(snowcap);
    const top = sph(0.07, c); top.position.y = 1.76; g.add(top);
    // --- 回52 (2 周目): 灯り箱の枠 + 受けの輪 + 中台の雪 + 橙の輪 ---
    [[-0.225, -0.225], [0.225, -0.225], [-0.225, 0.225], [0.225, 0.225]].forEach((p) => {
      const post = box(0.05, 0.36, 0.05, '#5a5248'); post.position.set(p[0], 1.18, p[1]); g.add(post);
    });
    const ring = cyl(0.24, 0.28, 0.07, c); ring.position.y = 1.02; g.add(ring);
    const drift = sph(0.16, SNOW, true); drift.scale.y = 0.4; drift.position.set(0.18, 1.0, -0.1); g.add(drift);
    const gl = halo(0.42); gl.position.y = 1.18; g.add(gl);
    // --- 回86 (3 周目): 中台のしたの支え + 根元の雪 + 中台のしたの つり氷 ---
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach((p) => {
      const b = box(0.05, 0.34, 0.05, c);
      b.rotation.z = p[0] * 0.75; b.rotation.x = -p[1] * 0.75;
      b.position.set(p[0] * 0.14, 0.82, p[1] * 0.14); g.add(b);
    });
    const bd = sph(0.2, SNOW, true); bd.scale.y = 0.35; bd.position.set(0.26, 0.07, 0.16); g.add(bd);
    [[0.2, 0.14], [-0.17, -0.13]].forEach((p) => {
      const ic = mesh(new THREE.ConeGeometry(0.035, 0.16, 6), ICE);
      ic.rotation.x = Math.PI; ic.position.set(p[0], 0.82, p[1]); g.add(ic);
    });
    // --- 回120 (4 周目): 青い影の雪 (根元と帽子のそば) + 中台から吊る 橙の灯りの紙 ---
    const bs1 = sph(0.24, SNOW_SHADE, true); bs1.scale.y = 0.4;
    bs1.position.set(-0.24, 0.06, -0.18); bs1.userData.r120 = 'snowshade'; g.add(bs1);
    const bs2 = sph(0.16, SNOW_SHADE, true); bs2.scale.y = 0.5;
    bs2.position.set(-0.2, 1.52, 0.14); bs2.userData.r120 = 'snowshade'; g.add(bs2);
    const paper = glowBox(0.09, 0.16, 0.09); paper.position.set(0.22, 0.8, 0.1);
    paper.userData.r120 = 'lantern'; g.add(paper);
    // --- 回155 (5 周目): 根元の 雪解けの 水たまり (湯の青 — 青い影) +
    //     反対側の 雪だまり + 吊る灯りの 下に 橙の輪 (灯に橙) ---
    const melt = cyl(0.34, 0.36, 0.025, '#a2c8d6', 16);
    melt.position.set(0, 0.015, 0.5); melt.castShadow = false;
    melt.userData.r155 = 'melt'; g.add(melt);
    const bs155 = sph(0.18, SNOW_SHADE, true); bs155.scale.y = 0.4;
    bs155.position.set(0.1, 0.05, -0.28); bs155.userData.r155 = 'snowshade'; g.add(bs155);
    const gl155 = halo(0.15); gl155.position.set(0.22, 0.8, 0.1);
    gl155.userData.r155 = 'halo'; g.add(gl155);
    return g;
  },
  // 木の橋 (小川を渡る — 床と手すり・雪の帯)
  hashi(c) {
    const g = new THREE.Group();
    const deck = box(5.4, 0.16, 2.0, c); deck.position.y = 0.42; g.add(deck);
    // 板の目地
    for (let i = 0; i < 4; i++) {
      const p = box(0.08, 0.18, 2.02, WOOD_DARK); p.position.set(-1.8 + i * 1.2, 0.43, 0); g.add(p);
    }
    // 手すり (両側)
    [-0.95, 0.95].forEach((z) => {
      const rail = box(5.4, 0.08, 0.08, WOOD_DARK); rail.position.set(0, 1.05, z); g.add(rail);
      [-2.4, -0.8, 0.8, 2.4].forEach((x) => {
        const post = box(0.1, 0.62, 0.1, WOOD_DARK); post.position.set(x, 0.72, z); g.add(post);
      });
      // 手すりの上の雪
      const sn = box(5.4, 0.05, 0.14, SNOW); sn.position.set(0, 1.11, z); g.add(sn);
    });
    // 支え
    [-1.6, 1.6].forEach((x) => {
      const leg = box(0.16, 0.42, 1.8, WOOD_DARK); leg.position.set(x, 0.16, 0); g.add(leg);
    });
    // --- 回52 (2 周目): 床 under の横木 + 端の斜めの補強 + 床の雪 ---
    [-1.8, 0, 1.8].forEach((x) => {
      const beam = box(0.22, 0.12, 2.3, WOOD_DARK); beam.position.set(x, 0.3, 0); g.add(beam);
    });
    [[-2.55, 1], [2.55, -1]].forEach((p) => {
      const b1 = box(0.1, 0.7, 0.1, WOOD_DARK);
      b1.rotation.z = p[1] * 0.7; b1.position.set(p[0], 0.35, 0.7); g.add(b1);
      const b2 = box(0.1, 0.7, 0.1, WOOD_DARK);
      b2.rotation.z = -p[1] * 0.7; b2.position.set(p[0], 0.35, -0.7); g.add(b2);
    });
    [[-1.2, 0.4], [0.3, -0.5], [1.6, 0.3]].forEach((p) => {
      const sn = box(0.9, 0.04, 0.55, SNOW); sn.position.set(p[0], 0.52, p[1]); g.add(sn);
    });
    // --- 回86 (3 周目): 端の 石の 橋台 + 上の雪 + 床のしたの つり氷 ---
    [-3.0, 3.0].forEach((x) => {
      const ab = box(0.6, 0.45, 2.3, STONE); ab.position.set(x, 0.16, 0); g.add(ab);
      const ac = box(0.66, 0.06, 2.36, SNOW); ac.position.set(x, 0.41, 0); g.add(ac);
    });
    [[-1.5, 0.85], [-0.5, -0.85], [0.5, 0.85], [1.5, -0.85]].forEach((p) => {
      const ic = mesh(new THREE.ConeGeometry(0.04, 0.24, 6), ICE);
      ic.rotation.x = Math.PI; ic.position.set(p[0], 0.22, p[1]); g.add(ic);
    });
    // --- 回120 (4 周目): 入口の 手すりに吊る 橙の灯籠 2 個 + 床の 青い影の雪 ---
    //   (柱 (-2.4) と (-0.8) のあいだ — 柱の 中に 入らない 位置)
    [[-2.1, 0.95], [-2.1, -0.95]].forEach((p) => {
      const l = glowBox(0.1, 0.14, 0.1); l.position.set(p[0], 0.9, p[1]);
      l.userData.r120 = 'lantern'; g.add(l);
    });
    const hs = box(1.2, 0.04, 0.5, SNOW_SHADE); hs.position.set(2.0, 0.52, -0.55);
    hs.userData.r120 = 'snowshade'; g.add(hs);
    // --- 回155 (5 周目): 床の本体に 木目 (長い板 — repeat 4) +
    //     反対側の入口の 灯籠 2 個 (回120 の 対) + 床の 青い影の雪 ---
    const dt = woodTex(4, 1);
    if (dt) { deck.material.map = dt; deck.material.needsUpdate = true; }
    deck.userData.r155 = 'woodgrain';
    [[2.1, 0.95], [2.1, -0.95]].forEach((p) => {
      const l = glowBox(0.1, 0.14, 0.1); l.position.set(p[0], 0.9, p[1]);
      l.userData.r155 = 'lantern'; g.add(l);
    });
    const hs155 = box(1.0, 0.04, 0.45, SNOW_SHADE); hs155.position.set(-0.2, 0.52, 0.72);
    hs155.userData.r155 = 'snowshade'; g.add(hs155);
    return g;
  },
  // 雪松 (雪をのせた松の木)
  matsu(c) {
    const g = new THREE.Group();
    const trunk = cyl(0.14, 0.2, 0.7, WOOD_DARK); trunk.position.y = 0.35; g.add(trunk);
    const tiers = [
      [1.15, 1.5, 0.95], // [半径, 高さ, 中心 y]
      [0.9, 1.3, 1.75],
      [0.62, 1.1, 2.5],
    ];
    for (const [r, h, y] of tiers) {
      const cone = mesh(new THREE.ConeGeometry(r, h, 10), c);
      cone.position.y = y; g.add(cone);
    }
    // 雪の肩 (段の境にのる白い帯)
    const sh1 = mesh(new THREE.ConeGeometry(0.98, 0.3, 10), SNOW, { flatShading: true });
    sh1.position.y = 1.35; g.add(sh1);
    const sh2 = mesh(new THREE.ConeGeometry(0.7, 0.26, 10), SNOW, { flatShading: true });
    sh2.position.y = 2.12; g.add(sh2);
    // 頂の雪
    const tip = mesh(new THREE.ConeGeometry(0.32, 0.55, 10), SNOW, { flatShading: true });
    tip.position.y = 3.0; g.add(tip);
    return g;
  },
  // 宿 (雪をのせた屋根・橙の窓と door 前の灯ろう・暖簾)
  ryokan(c, ci) {
    const g = new THREE.Group();
    const body = box(3.6, 2.0, 2.8, c); body.position.y = 1.0; g.add(body);
    // 屋根 (暗い板) と its 上の雪
    const roof = mesh(new THREE.ConeGeometry(2.9, 1.2, 4), ROOF, { flatShading: true });
    roof.rotation.y = Math.PI / 4; roof.position.y = 2.6; g.add(roof);
    const snow = mesh(new THREE.ConeGeometry(2.5, 0.55, 4), SNOW, { flatShading: true });
    snow.rotation.y = Math.PI / 4; snow.position.y = 2.9; g.add(snow);
    // 橙の窓 2 つ (灯り)
    const w1 = glowBox(0.6, 0.55, 0.06); w1.position.set(-0.9, 1.15, 1.42); g.add(w1);
    const w2 = glowBox(0.6, 0.55, 0.06); w2.position.set(0.9, 1.15, 1.42); g.add(w2);
    // 戸と 暖簾
    const door = box(0.7, 1.1, 0.06, '#5a4632'); door.position.set(0, 0.55, 1.42); g.add(door);
    const noren = box(0.95, 0.35, 0.05, NOREN[ci % NOREN.length]);
    noren.position.set(0, 1.32, 1.45); g.add(noren);
    // 石の段と  door 前の小さな灯ろう (橙の灯)
    const step = box(0.9, 0.1, 0.4, STONE); step.position.set(0, 0.05, 1.62); g.add(step);
    const lamp = glowBox(0.16, 0.22, 0.16); lamp.position.set(0.62, 1.0, 1.5); g.add(lamp);
    // 煙突
    const chim = box(0.3, 0.7, 0.3, '#6a5a4a'); chim.position.set(-1.0, 2.9, -0.4); g.add(chim);
    // --- 回52 (2 周目): 軒 + 軒先の雪 + 側面の窓 + 縁側 + 札 + 根元の雪 + 灯りの輪 ---
    const eaves = box(4.1, 0.1, 3.3, WOOD_DARK); eaves.position.y = 2.03; g.add(eaves);
    const eaveSnow = box(4.14, 0.05, 0.34, SNOW); eaveSnow.position.set(0, 2.1, 1.5); g.add(eaveSnow);
    const w3 = glowBox(0.06, 0.5, 0.5); w3.position.set(-1.82, 1.2, -0.4); g.add(w3);
    const w4 = glowBox(0.06, 0.5, 0.5); w4.position.set(1.82, 1.2, 0.4); g.add(w4);
    const engawa = box(3.9, 0.09, 0.6, WOOD_DARK); engawa.position.set(0, 0.045, 1.7); g.add(engawa);
    const sign = box(0.44, 0.6, 0.05, '#e8dcc0'); sign.position.set(1.55, 1.55, 1.55); g.add(sign);
    const signRod = cyl(0.02, 0.02, 0.3, WOOD_DARK, 5); signRod.position.set(1.55, 1.95, 1.55); g.add(signRod);
    const d1 = sph(0.4, SNOW, true); d1.scale.y = 0.35; d1.position.set(-1.7, 0.1, 1.5); g.add(d1);
    const d2 = sph(0.34, SNOW, true); d2.scale.y = 0.35; d2.position.set(1.75, 0.08, 1.35); g.add(d2);
    const gl = halo(0.22); gl.position.set(0.62, 1.0, 1.5); g.add(gl);
    // --- 回86 (3 周目): 煙突の 雪のぶた + 手水 (石と湯と湯気) + 軒のしたの つり氷 ---
    const chimSnow = box(0.34, 0.06, 0.34, SNOW); chimSnow.position.set(-1.0, 3.28, -0.4); g.add(chimSnow);
    const tb = cyl(0.2, 0.24, 0.3, STONE); tb.position.set(1.35, 0.15, 2.2); g.add(tb);
    const tbw = cyl(0.15, 0.15, 0.03, '#a8ccd8'); tbw.position.set(1.35, 0.31, 2.2); g.add(tbw);
    const tbs = sph(0.07, '#e8eef2', true); tbs.position.set(1.35, 0.48, 2.2); g.add(tbs);
    [[-1.3, 1.6], [0, 1.62], [1.3, 1.6]].forEach((p) => {
      const ic = mesh(new THREE.ConeGeometry(0.035, 0.2, 6), ICE);
      ic.rotation.x = Math.PI; ic.position.set(p[0], 1.9, p[1]); g.add(ic);
    });
    // --- 回120 (4 周目): 門前の 石の灯ろう 2 本 (橙の灯) + 屋根のそばの 青い影の雪 ---
    [-0.95, 0.95].forEach((x) => {
      const post = box(0.09, 0.55, 0.09, STONE); post.position.set(x, 0.27, 2.2);
      post.userData.r120 = 'stonepost'; g.add(post);
      const l = glowBox(0.15, 0.19, 0.15); l.position.set(x, 0.64, 2.2);
      l.userData.r120 = 'lantern'; g.add(l);
    });
    const rs = sph(0.5, SNOW_SHADE, true); rs.scale.set(0.7, 0.35, 0.9);
    rs.position.set(-1.55, 2.68, 0); rs.userData.r120 = 'snowshade'; g.add(rs);
    // --- 回155 (5 周目): 縁側に 木目 + 門前の 下駄 2 + 暖簾のしたの 橙の灯 +
    //     屋根の反対側の 青い影の雪 ---
    applyWood(engawa).userData.r155 = 'woodgrain';
    [[-0.22, 0.125], [0.06, 0.125]].forEach((p) => {
      const gt = box(0.13, 0.07, 0.24, WOOD_DARK);
      gt.position.set(p[0], p[1], 1.78); gt.userData.r155 = 'geta'; g.add(gt);
    });
    const nl = glowBox(0.8, 0.09, 0.04); nl.position.set(0, 1.1, 1.44);
    nl.userData.r155 = 'norenlight'; g.add(nl);
    const rs155 = sph(0.5, SNOW_SHADE, true); rs155.scale.set(0.7, 0.35, 0.9);
    rs155.position.set(1.55, 2.68, 0); rs155.userData.r155 = 'snowshade'; g.add(rs155);
    return g;
  },
  // 湯の塔 (里の見張り役 — 橙の灯りと 湯気の管)
  tou(c) {
    const g = new THREE.Group();
    const base = box(3.4, 0.5, 3.4, STONE); base.position.y = 0.25; g.add(base);
    const body = box(2.4, 3.4, 2.4, c); body.position.y = 2.2; g.add(body);
    const mid = box(2.6, 0.16, 2.6, WOOD_DARK); mid.position.y = 3.0; g.add(mid);
    // 橙の窓 3 つ (灯り)
    [1.4, 2.4, 3.4].forEach((y) => {
      const w = glowBox(0.55, 0.5, 0.06); w.position.set(0, y, 1.22); g.add(w);
    });
    // 大きな雪の屋根
    const roof = mesh(new THREE.ConeGeometry(2.2, 1.4, 4), ROOF, { flatShading: true });
    roof.rotation.y = Math.PI / 4; roof.position.y = 4.6; g.add(roof);
    const snow = mesh(new THREE.ConeGeometry(1.9, 0.6, 4), SNOW, { flatShading: true });
    snow.rotation.y = Math.PI / 4; snow.position.y = 4.95; g.add(snow);
    // 頂の灯ろう (大きな橙の灯)
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), glowMat());
    lantern.position.y = 5.6; g.add(lantern);
    const cap = mesh(new THREE.ConeGeometry(0.42, 0.3, 8), ROOF); cap.position.y = 5.98; g.add(cap);
    // 湯気の管
    const pipe = cyl(0.12, 0.14, 1.0, '#6a7078', 8); pipe.position.set(0.9, 4.2, -0.9); g.add(pipe);
    const steam = sph(0.18, '#e8eef2', true); steam.position.set(0.9, 4.9, -0.9); g.add(steam);
    // --- 回52 (2 周目): 中のバルコニーの手すり + 隅の補強 + 入口 + 灯籠の枠 + 橙の輪 ---
    [[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]].forEach((p) => {
      const post = box(0.08, 0.4, 0.08, WOOD_DARK); post.position.set(p[0], 3.28, p[1]); g.add(post);
    });
    [[0, -1.25, 2.5, 0.06], [0, 1.25, 2.5, 0.06]].forEach((p) => {
      const rail = box(p[2], 0.06, p[3], WOOD_DARK); rail.position.set(p[0], 3.45, p[1]); g.add(rail);
    });
    [[-1.25, 0], [1.25, 0]].forEach((p) => {
      const rail = box(0.06, 0.06, 2.5, WOOD_DARK); rail.position.set(p[0], 3.45, p[1]); g.add(rail);
    });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((p) => {
      const b = box(0.12, 1.0, 0.12, WOOD_DARK);
      b.rotation.z = p[0] * 0.6; b.rotation.x = -p[1] * 0.6;
      b.position.set(p[0] * 1.3, 0.9, p[1] * 1.3); g.add(b);
    });
    const ep1 = box(0.16, 1.0, 0.16, WOOD_DARK); ep1.position.set(-0.55, 0.5, 1.75); g.add(ep1);
    const ep2 = box(0.16, 1.0, 0.16, WOOD_DARK); ep2.position.set(0.55, 0.5, 1.75); g.add(ep2);
    const lintel = box(1.5, 0.14, 0.2, ROOF); lintel.position.set(0, 1.05, 1.75); g.add(lintel);
    const lintelSnow = box(1.54, 0.05, 0.26, SNOW); lintelSnow.position.set(0, 1.14, 1.75); g.add(lintelSnow);
    [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]].forEach((p) => {
      const post = box(0.05, 0.5, 0.05, WOOD_DARK); post.position.set(p[0], 5.55, p[1]); g.add(post);
    });
    const lring = cyl(0.3, 0.34, 0.06, WOOD_DARK); lring.position.y = 5.28; g.add(lring);
    const gl = halo(0.5); gl.position.y = 5.6; g.add(gl);
    // --- 回86 (3 周目): 2 本目の 湯気の管 + 屋根のしたの つり氷 + 中の帯の 雪 ---
    const pipe2 = cyl(0.1, 0.12, 0.8, '#6a7078', 8); pipe2.position.set(-0.85, 4.1, 0.85); g.add(pipe2);
    const steam2 = sph(0.14, '#e8eef2', true); steam2.position.set(-0.85, 4.7, 0.85); g.add(steam2);
    [[1.35, 1.35], [-1.35, 1.35], [1.35, -1.35], [-1.35, -1.35]].forEach((p) => {
      const ic = mesh(new THREE.ConeGeometry(0.05, 0.28, 6), ICE);
      ic.rotation.x = Math.PI; ic.position.set(p[0], 3.78, p[1]); g.add(ic);
    });
    const bandsnow = cyl(1.36, 1.36, 0.05, SNOW); bandsnow.position.y = 3.11; g.add(bandsnow);
    // --- 回120 (4 周目): 入口の 橙の暖簾 + 根元の 灯り石 2 個 + 屋根の 青い影の雪 ---
    const noren = box(0.9, 0.42, 0.05, '#e8763c'); noren.position.set(0, 0.78, 1.76);
    noren.userData.r120 = 'noren'; g.add(noren);
    [[-1.3, 1.3], [1.3, 1.3]].forEach((p) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), glowMat());
      s.position.set(p[0], 0.58, p[1]); s.castShadow = false;
      s.userData.r120 = 'litstone'; g.add(s);
    });
    const ts = sph(0.4, SNOW_SHADE, true); ts.scale.set(0.7, 0.35, 0.9);
    ts.position.set(-1.25, 4.7, 0); ts.userData.r120 = 'snowshade'; g.add(ts);
    // --- 回155 (5 周目): 本体に 木目 (木の見張り塔) + 頂の 見張りの旗 +
    //     根元の 青い影の雪 ---
    applyWood(body).userData.r155 = 'woodgrain';
    const pole = cyl(0.02, 0.02, 0.7, WOOD_DARK, 6); pole.position.set(0, 6.3, 0);
    pole.userData.r155 = 'flag'; g.add(pole);
    const pen = box(0.3, 0.16, 0.02, '#e8763c'); pen.position.set(0.16, 6.5, 0);
    pen.userData.r155 = 'flag'; g.add(pen);
    const bs155 = sph(0.5, SNOW_SHADE, true); bs155.scale.set(0.8, 0.3, 0.8);
    bs155.position.set(1.5, 0.52, -1.2); bs155.userData.r155 = 'snowshade'; g.add(bs155);
    return g;
  },
};

// ---------- 雪の里をつくる ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 小川と温泉の湯の位置 (物の配置と橋の位置がこの 2 か所に合わせる)
const STREAM_X = -10; // 小川 (南北に流れる・幅 3.6)
const POOL = { x: 16, z: 6, r: 4.5 }; // 温泉の湯

// 氷と湯の模様 (青い地 + 明るい筋 — 白く飛ばさない)
// node の試しでは document が無いので模様なし (配置の計算だけできる)
function iceTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#a9c6d6';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#c4dae6';
  for (let i = 0; i < 70; i++) {
    g.fillRect(Math.random() * 120, Math.random() * 126, 5 + Math.random() * 9, 1.5);
  }
  g.fillStyle = '#8fb2c6';
  for (let i = 0; i < 36; i++) {
    g.fillRect(Math.random() * 120, Math.random() * 126, 4 + Math.random() * 7, 1.3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 24);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createSnow(scene, holeAware, stage) {
  const objects = [];
  let id = 1;
  const rnd = mulberry32(20261219);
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
    // 揺れの位相 (回32: 動く町) — 位置から決める (rnd を増やさないので配置は従来どおり)
    if (kind === 'matsu') o.swayPhase = (x * 0.7 + z * 1.3) % 6.283;
    objects.push(o);
    placed.push({ x, z, r: size });
    return o;
  }

  // ----- 地形: 小川・温泉の湯・石の道 (全部 holeAware なので穴はどの面でも抜ける) -----
  function flat(geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  const waterMat = holeAware(new THREE.MeshLambertMaterial({ map: iceTexture() }));
  const poolMat = holeAware(new THREE.MeshLambertMaterial({ color: '#a2c8d6' }));
  const bankMat = holeAware(new THREE.MeshLambertMaterial({ color: '#bccad8' })); // 回69: 青い岸 (青い影)
  const pathMat = holeAware(new THREE.MeshLambertMaterial({ color: '#adb8c8' })); // 回69: 青みの強い石の道
  const stoneMat = holeAware(new THREE.MeshLambertMaterial({ color: STONE }));
  const steamMat = holeAware(new THREE.MeshLambertMaterial({ color: '#e8eef2' }));

  // 小川 (南北に流れる・岸の帯つき)
  const stream = flat(new THREE.PlaneGeometry(3.6, 84), waterMat, STREAM_X, 0.03, 0);
  stream.rotation.x = -Math.PI / 2;
  flat(new THREE.BoxGeometry(0.6, 0.04, 84), bankMat, STREAM_X - 2.1, 0.02, 0);
  flat(new THREE.BoxGeometry(0.6, 0.04, 84), bankMat, STREAM_X + 2.1, 0.02, 0);

  // 温泉の湯 (湯だまの湯 + 石のふち + 湯気)
  const pool = flat(new THREE.CircleGeometry(POOL.r, 40), poolMat, POOL.x, 0.035, POOL.z);
  pool.rotation.x = -Math.PI / 2;
  const rim = flat(new THREE.RingGeometry(POOL.r, POOL.r + 0.9, 40), stoneMat, POOL.x, 0.028, POOL.z);
  rim.rotation.x = -Math.PI / 2;
  // 湯気 (小さな白い玉 — 白く飛ばさない很小的もの)。ゆらゆらする (回32)。
  const steams = [];
  // 回86: 噴気口 2 か所 (湯のふちの外) の 湯気も 上の steams の 列に 加える
  [[POOL.x - 1.2, POOL.z - 1.0, 0.5], [POOL.x + 1.4, POOL.z + 0.8, 0.65], [POOL.x + 0.2, POOL.z + 1.6, 0.42],
    [POOL.x - 4.8, POOL.z - 3.6, 0.4], [POOL.x + 3.4, POOL.z + 5.0, 0.46]]
    .forEach(([x, z, r]) => {
      const s = flat(new THREE.SphereGeometry(r, 8, 6), steamMat, x, 0.35 + r, z);
      s.castShadow = false;
      s.userData.baseY = s.position.y;
      s.userData.baseX = x; // 回67: 横の ずれにも 基準を 持つ
      s.userData.baseZ = z;
      steams.push(s);
    });

  // 石の道 (南北の通り + 東西の道 2 本 + 湯への小道)
  flat(new THREE.BoxGeometry(3, 0.04, 84), pathMat, 2, 0.02, 0);
  flat(new THREE.BoxGeometry(84, 0.042, 3), pathMat, 0, 0.021, -3);
  flat(new THREE.BoxGeometry(40, 0.044, 2.6), pathMat, 0, 0.022, 20);
  flat(new THREE.BoxGeometry(10, 0.046, 2.6), pathMat, 8, 0.023, 6);

  // 雪の盛土 (回52): 道の上にはらない空き地にのる薄い雪 (flat — 歩道と同じ扱いで
  // 穴は抜ける)。青みのある白 (#e8eef6 — 地面 #d4ddec より少しだけ青い白)。
  const driftMat = holeAware(new THREE.MeshLambertMaterial({ color: '#e8eef6' }));
  [[11.5, 10.5, 1.8], [21, 1.5, 1.5], [13, -6, 1.6], [-16, -8, 2.0],
    [-20, 10, 1.7], [-6, 26, 1.9], [26, 24.5, 1.6]].forEach((p) => {
    const d = flat(new THREE.CircleGeometry(p[2], 18), driftMat, p[0], 0.05, p[1]);
    d.rotation.x = -Math.PI / 2;
    d.scale.set(1, 0.75, 1); // 長い方向的につぶす (local y = 回転後の world z)
    d.userData.snowdrift = true;
  });

  // --- 回86 (3 周目): 青い影と橙の灯の 地形 ---
  // 温泉の汤のまわりの 橙の灯りの輪 (additive・低 opacity — 雪を白く飛ばさない)。
  const poolGlow = flat(new THREE.RingGeometry(POOL.r + 0.9, POOL.r + 2.6, 40),
    new THREE.MeshBasicMaterial({
      color: '#ff9a3c', transparent: true, opacity: 0.1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }), POOL.x, 0.06, POOL.z);
  poolGlow.rotation.x = -Math.PI / 2;
  poolGlow.userData.poollight = true;
  // 青い影の斑 (地面 #d4ddec より青い #c9d6e8 — 雪の上にある影の青を見せる)。
  // flat なので穴は抜ける (盛土と同じ扱い)。道・湯・小川・盛土を避ける。
  const shadeMat = holeAware(new THREE.MeshLambertMaterial({ color: '#c9d6e8' }));
  [[-24, -8, 2.2], [-4, -20, 1.8], [20, -26, 2.0], [30, 8, 1.7], [-2, 32, 1.9]].forEach((p) => {
    const s = flat(new THREE.CircleGeometry(p[2], 18), shadeMat, p[0], 0.048, p[1]);
    s.rotation.x = -Math.PI / 2;
    s.scale.set(1, 0.7, 1);
    s.userData.aoshadow = true;
  });
  // 回155 (5 周目): 青い影の斑 2 か所 追加 (道・湯・小川・盛土を避けた 空き地)。
  [[-30, 30, 1.8], [24, -30, 1.6]].forEach((p) => {
    const s = flat(new THREE.CircleGeometry(p[2], 18), shadeMat, p[0], 0.048, p[1]);
    s.rotation.x = -Math.PI / 2;
    s.scale.set(1, 0.7, 1);
    s.userData.aoshadow = true;
    s.userData.r155 = 'aoshadow';
  });
  // 湯の噴気口 (湯のふちの外に 半ばうまった石 2 つ — 湯気は上の steams に加えた)
  const ventMat = holeAware(new THREE.MeshLambertMaterial({ color: '#7a828c' }));
  [[POOL.x - 4.8, POOL.z - 3.6], [POOL.x + 3.4, POOL.z + 5.0]].forEach(([x, z]) => {
    const v = flat(new THREE.SphereGeometry(0.3, 8, 6), ventMat, x, 0.1, z);
    v.scale.y = 0.5;
    v.castShadow = false;
    v.userData.vent = true;
  });

  // --- 回120 (4 周目): とび石と 灯り石 (物にしない地形) ---
  // とび石: 橋のない 4 か所で 小川を 渡る 石の 一歩 (flat — 穴は 下を抜ける)。
  //   橋の z (-34・-28・-22・-16・-3・3・9・20・33) から 2.7 以上 離して 置く。
  const tobiMat = holeAware(new THREE.MeshLambertMaterial({ color: '#8f98a4' }));
  for (const z of [-31, -19, 0, 26.5]) {
    for (const dx of [-1.2, 0, 1.2]) {
      const s = flat(new THREE.CylinderGeometry(0.5, 0.55, 0.09, 10), tobiMat,
        STREAM_X + dx, 0.045, z);
      s.userData.tobiishi = true;
    }
  }
  // 灯り石: 温泉の 石のふち の外側 (半径 5.75) に 橙の 小さな 灯り 6 個。
  //   灯ろう (21.5, 6) の 方向 (角 180°) は 避ける。散らしの物は 湯から 6.5 以内を
  //   避けるので 乗らない (回117 の きん と同じ 確認)。影は 落とさない (小さい)。
  const litMat = new THREE.MeshLambertMaterial({ color: '#40260f', emissive: '#ff9a3c' });
  [-90, -45, 15, 45, 90, 135].forEach((deg) => {
    const a = deg * Math.PI / 180;
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), litMat);
    s.position.set(POOL.x + Math.cos(a) * 5.75, 0.1, POOL.z + Math.sin(a) * 5.75);
    s.scale.y = 0.62;
    s.castShadow = false;
    s.userData.litstone = true;
    scene.add(s);
  });

  // ----- 物の配置 -----
  // 湯の塔 2 本 (対角の外周 — 町の見張り役)
  for (const [x, z] of [[-30, -26], [30, 26]]) {
    if (free(x, z, 4.5)) spawn('tou', x, z, Math.atan2(-x, -z));
  }

  // 宿 8 軒 (温泉の湯のまわりと東の通り沿い・湯の方を向く)
  const ryokanSpots = [
    [22, -6], [25, 10], [18, 16], [9, -14],
    [27, -16], [12, 24], [22, 26], [8, -26],
  ];
  for (const [x, z] of ryokanSpots) {
    if (free(x, z, 2.8)) spawn('ryokan', x, z, Math.atan2(POOL.x - x, POOL.z - z));
  }

  // 木の橋 9 本 (小川を渡る — 道のある 2 か所と、そば道のない 7 か所)
  // 回33: 面4 の育つ量を増やす (競う相手は橋 1.6 を食べられない — しきい値 1.778 まで r が届かない)。
  //   小物+中物では宿のしきい値に届かない design (test/snow.test) は橋と雪松の増設では変わらない。
  for (const z of [-34, -28, -22, -16, -3, 3, 9, 20, 33]) {
    if (free(STREAM_X, z, 1.6)) spawn('hashi', STREAM_X, z, 0);
  }

  // 雪松 11 本 (小川の西と里の外周)
  for (const [x, z] of [[-22, -12], [-18, 14], [-28, 4], [-24, -30],
    [28, -6], [30, 16], [-16, -34], [14, -32],
    [20, -20], [-30, 20], [8, 30]]) {
    if (free(x, z, 1.7)) spawn('matsu', x, z);
  }

  // 灯ろう 12 本 (通りのそばと温泉の湯のまわり)
  for (const [x, z] of [[4.6, -30], [4.6, -16], [4.6, -1], [4.6, 13], [4.6, 27], [4.6, 38],
    [10.5, 6], [21.5, 6], [14, 13], [-6.5, -3], [-13.5, 9], [16, -8]]) {
    if (free(x, z, 0.9)) spawn('ishidourou', x, z);
  }

  // ----- 物の列 (回133: 面4 にも ROWS を) -----
  // 散らしの前に置く (散らしは列を避けて配置される)。列の分だけ散らしを減らす。
  placeRows(ROWS, { placed, kindSize: (k) => KINDS[k], spawn,
    maxAbs: 41 });

  // ばらまき (小物 — 小川と温泉の湯の上には置かない)
  function scatter(kind, count) {
    let tries = 0, n = 0;
    while (n < count && tries < 600) {
      tries++;
      const x = (rnd() * 2 - 1) * 40, z = (rnd() * 2 - 1) * 40;
      if (Math.abs(x - STREAM_X) < 3.2) continue; // 小川の上には置かない
      if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 2.0) continue; // 湯の上には置かない
      if (!free(x, z, KINDS[kind])) continue;
      spawn(kind, x, z);
      n++;
    }
  }
  // 数の根拠 (test/snow.test.mjs):
  //   小物だけで くるまときの帯のしきい値 (2.111) に届く量
  //   小物+中物では 宿のしきい値 (3.556) に届かない量
  //   全部落としたら 湯の塔のしきい値 (5.0) に届く量
  // 回133: 雪だま 5・湯おけ 4・雪だるま 4 を列 (ROWS) に回したので散らしを減らす
  //   (合計は同じ — 育つ量の境は 変わらない)。
  scatter('snowball', 15);
  scatter('yuoke', 12);
  scatter('yukidaruma', 12);

  // ----- 動く装飾 (回32: 動く町) — 小川が流れる・湯気がゆらゆら・雪松がゆれる -----
  const anim = [];
  if (waterMat.map) {
    // 回67: 小川は 南へ 流れたら 少しくに 寄る (まっすぐ 滑らない)
    anim.push((time) => {
      waterMat.map.offset.y = -time * 0.05;
      waterMat.map.offset.x = Math.sin(time * 0.3) * 0.02;
    });
  }
  if (steams.length) {
    // 回67: 湯気が 上へ 揺れるだけでなく 横にも ゆらゆら (風で たなびく)
    anim.push((time) => {
      for (let i = 0; i < steams.length; i++) {
        const s = steams[i];
        s.position.y = s.userData.baseY + Math.sin(time * 1.4 + i * 2.1) * 0.09;
        s.position.x = s.userData.baseX + Math.sin(time * 0.6 + i * 1.9) * 0.08;
        s.position.z = s.userData.baseZ + Math.cos(time * 0.5 + i * 1.3) * 0.06;
      }
    });
  }
  // 雪松がゆれる (idle だけ。落ちている雪松はそのまま)
  // 回67: 風が 里を 横切る 揺れ (面1 の 木と 同じ 組み — 位置から 決まる 風速の 波)
  anim.push((time) => {
    for (const o of objects) {
      if (o.kind !== 'matsu' || o.state !== 'idle') continue;
      const gust = 0.55 + 0.45 * Math.sin(time * 0.29 + o.x * 0.05 + o.z * 0.04);
      o.group.rotation.z = Math.sin(time * 1.0 + o.swayPhase) * 0.016 * gust;
      o.group.rotation.x = Math.sin(time * 0.83 + o.swayPhase * 1.7) * 0.012 * gust;
    }
  });

  // ----- 降る 雪 (回136: 動く町 4 周目) — 物ではない (scene の 飾り) -----
  // 里に 静かに 降る 雪。THREE.Points 1 枚 (draw call +1) で 240 個の 雪の 粒。
  // 上 (13m) から ゆっくり 降りて (0.5〜1.0 m/s) 地面に 着いたら 上へ 戻す。
  // 横には 風の 息 (sin(0.2t) — 風車と 同じ 信号) と 少々の ゆらゆら。
  // 影は 落とさない (動く物)。白く 飛ばさない: 粒は 小さい (0.22m)・
  // 色は 雪の 青みのある白 (#eef2f6)・透明度 0.55 (ART の 面の色)。
  // node では document が 無いので 丸い 模様なし (角の 粒でも 目立たない)。
  const SNOW_NUM = 240;
  const snowfall = (() => {
    const pos = new Float32Array(SNOW_NUM * 3);
    const base = new Float32Array(SNOW_NUM * 2); // 横の 基準 (x, z)
    const speed = new Float32Array(SNOW_NUM);
    const phase = new Float32Array(SNOW_NUM);
    for (let i = 0; i < SNOW_NUM; i++) {
      const x = (Math.random() * 2 - 1) * 44;
      const z = (Math.random() * 2 - 1) * 44;
      base[i * 2] = x; base[i * 2 + 1] = z;
      pos[i * 3] = x;
      pos[i * 3 + 1] = Math.random() * 13;
      pos[i * 3 + 2] = z;
      speed[i] = 0.5 + Math.random() * 0.5;
      phase[i] = Math.random() * 6.283;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = (() => {
      if (typeof document === 'undefined') return null;
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 32;
        const g = c.getContext('2d');
        if (!g) return null;
        const gr = g.createRadialGradient(16, 16, 2, 16, 16, 15);
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(0.55, 'rgba(255,255,255,0.75)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 32, 32);
        return new THREE.CanvasTexture(c);
      } catch (e) { return null; }
    })();
    const mat = new THREE.PointsMaterial({
      color: '#eef2f6', size: 0.22, map: tex || null, transparent: true,
      opacity: 0.55, depthWrite: false, sizeAttenuation: true,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false; // 粒が 動くので 境界の 計算を しない
    pts.castShadow = false;
    pts.userData.snowfall = true;
    scene.add(pts);
    return { pts, pos, base, speed, phase, geo };
  })();
  anim.push((time, dt) => {
    const d = dt || 0.016; // node の 試しでは dt が 無いので 固定の 1 コマぶん
    const wind = 0.55 + 0.45 * Math.sin(time * 0.2); // 風の 息 (風車と 同じ)
    for (let i = 0; i < SNOW_NUM; i++) {
      let y = snowfall.pos[i * 3 + 1] - snowfall.speed[i] * d;
      if (y < 0) y += 13; // 地面に 着いたら 上へ (降る 雪は 尽きない)
      snowfall.pos[i * 3 + 1] = y;
      snowfall.pos[i * 3] = snowfall.base[i * 2]
        + Math.sin(time * 0.45 + snowfall.phase[i]) * 0.45 + wind * 0.35;
      snowfall.pos[i * 3 + 2] = snowfall.base[i * 2 + 1]
        + Math.cos(time * 0.38 + snowfall.phase[i] * 1.3) * 0.35;
    }
    snowfall.geo.attributes.position.needsUpdate = true;
  });

  return { objects, spawn, anim };
}
