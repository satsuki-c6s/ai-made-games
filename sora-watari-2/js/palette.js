// 色の組み (ART.md で凍結した 5 色) と、走り手の色違い生成
import * as THREE from 'three';

export const PAL = {
  pine:   0x0e3b43, // こんまつ: 構造物・暗部
  sand:   0xf2e7ce, // すないろ: 床・雲・明るい面
  coral:  0xff6b4a, // さんごいろ: 障害物・警告
  gold:   0xffc24b, // きんいろ: 光る物
  violet: 0x7056d6, // すみれいろ: 空・神秘的な光
};

export const PAL_CSS = {
  pine: '#0e3b43', sand: '#f2e7ce', coral: '#ff6b4a', gold: '#ffc24b', violet: '#7056d6',
};

// ---------------------------------------------------------------- 派生の道具 (I04)
// 5 色以外の色はすべて「5 色の明度・彩度・混ぜ物」でつくる。新しい色相は増やさない。
// (危ない所 = さんごいろ 一本。すみれいろは「安全な光」= チェックポイント・門・空にだけ使う。)
function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function hexToRgb(hex) { return [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]; }
function rgbToHex(r, g, b) {
  return (Math.round(clamp01(r) * 255) << 16) |
         (Math.round(clamp01(g) * 255) << 8) |
          Math.round(clamp01(b) * 255);
}
function rgbToHsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (mx === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h, s, l];
}
function hslToRgb(h, s, l) {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = t => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}
// 明度・彩度の変奏 (dl/ds は HSL の絶対量)
export function shade(hex, dl, ds = 0) {
  const [h, s, l] = rgbToHsl(...hexToRgb(hex));
  return rgbToHex(...hslToRgb(h, clamp01(s + ds), clamp01(l + dl)));
}
// 混ぜ物 (sRGB 空間)
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(
    A[0] + (B[0] - A[0]) * t,
    A[1] + (B[1] - A[1]) * t,
    A[2] + (B[2] - A[2]) * t);
}
export function cssHex(hex) { return '#' + hex.toString(16).padStart(6, '0'); }
export function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
}

// 舞台の派生色 (I04)。値は前の回のハードコード色に近いかたちで選んだ
// (sRGB 距離 0.01〜0.07 程度)。見た目は変えず、出生地を 5 色にそろえた。
// 回 88 (I02 3周目): 地平の 霧を すみれ 寄り に (0.35 → 0.45)・天頂を 一段 深く。
//   点検写真の play/start は 地平が 薄い 桃に 白んで 影と 霞んで いた。
//   霧の 色 = 空の 地平帯の 色 (textures.js) なので 両方 一緒に 深くなる:
//   「遠くが 空の 色に 溶ける」 が 黄昏の 紫桃 として 読める。
//   (番人の ため 注釈は D の 外に 置く — test-palette-usage は ブロック内の
//    行を 1 行ずつ 見るので 中に 書くと 「直書き」 に かかる。)
// 回 118 (I44): fog の 混ぜ 0.45 → 0.55 — 地平の 霧を すみれ 寄りにもう
// 一段 深く (点検の play 写真の 薄い 桃の 白み を 抑える)。空の 地平帯
// (textures.js の 空の grad stop 0.52) と 影の シルエットも 同じ D.fog を
// 読むので 一起に 深くなる — 「遠くが 空の 色に 溶ける」は そのまま。
// 回 179 (I44 3周目): 0.55 → 0.60 — 点検の play 写真 (回 178) の 地平の
// 薄い 桃の 白みを もう一段 沈める (さんご の 混ざりを 減らす)。
// 空の 地平帯 と シルエットも 同じ D.fog を 読むので 一起に 深くなる。
export const D = {
  fog: mix(PAL.coral, PAL.violet, 0.60),      // 地平の霧・空の中低帯
  skyTop: shade(PAL.violet, -0.44, -0.10),    // 空の上端 (回 88: -0.38 → -0.44・天頂を 一段 深く)
  sun: shade(PAL.gold, 0.12),                 // 平行光 (黄昏)
  sunDisc: shade(PAL.gold, 0.15, -0.10),      // 太陽の光盤
  dust: shade(PAL.sand, -0.10),               // 土ぼこり
  visor: shade(PAL.pine, -0.10, -0.10),       // ホタルコの visor
  tileBase: shade(PAL.sand, -0.06),           // 落ちる床の地
  movingBase: shade(PAL.sand, -0.09, -0.03),  // 動く床の地
  glowMid: shade(PAL.gold, 0.10),             // 光の粒の中间帯
  // 回 123 (I49) — 時間帯の 派生色 (朝・夜・正午) は 5 色の mix/shade のみ。
  //   黄昏 (上の fog/skyTop/sun/sunDisc が そのまま) と 一组で
  //   applyStageMood (stage.js) が コースごとに 切り替える。
  //   (番人の ため 注釈に コロンを 書かない — test-palette-usage が
  //    D ブロック内の 行を 1 行ずつ 見る)
  morningFog: mix(PAL.sand, PAL.violet, 0.30),       // 朝の 地平の 霧 (薄い 桃紫)
  morningSkyTop: shade(PAL.violet, -0.16, -0.08),   // 朝の 天頂 (明るい 紫)
  morningSun: shade(PAL.gold, 0.16),                // 朝の 平行光 (明るい 暖色)
  morningSunDisc: shade(PAL.gold, 0.22, -0.06),     // 朝の 光盤
  morningHemiSky: mix(PAL.violet, PAL.sand, 0.22),  // 朝の 半球光・空
  morningHemiGround: shade(PAL.sand, -0.10),        // 朝の 半球光・地
  nightFog: mix(PAL.pine, PAL.violet, 0.45),        // 夜の 地平の 霧 (深い 紫松)
  nightSkyTop: shade(PAL.pine, -0.20, -0.06),      // 夜の 天頂 (ごく 深い)
  nightSun: mix(PAL.sand, PAL.violet, 0.30),       // 夜の 平行光 (月光 — 薄い 紫砂)
  nightSunDisc: mix(PAL.sand, PAL.violet, 0.12),   // 月の 光盤
  nightHemiSky: mix(PAL.violet, PAL.pine, 0.55),   // 夜の 半球光・空
  nightHemiGround: shade(PAL.pine, -0.12),         // 夜の 半球光・地
  // 回 145 (I70) — 正午 (day) の 派生色 (5 本目の コース「まひるのいしづたみ」)。
  dayFog: mix(PAL.violet, PAL.sand, 0.50),         // 正午の 地平の 霧 (薄い periwinkle)
  daySkyTop: shade(mix(PAL.violet, PAL.pine, 0.35), -0.16), // 正午の 天頂 (深い 青)
  daySun: mix(PAL.sand, PAL.gold, 0.30),           // 正午の 平行光 (白い 暖色)
  daySunDisc: shade(PAL.sand, 0.08, -0.04),        // 正午の 光盤
  dayHemiSky: mix(PAL.violet, PAL.sand, 0.35),     // 正午の 半球光・空
  dayHemiGround: shade(PAL.sand, -0.08),           // 正午の 半球光・地
  // 回 175 (I41 3周目) — 明け方 (dawn) の 派生色 (6 本目の コース「あけのいしづたみ」)。
  //   冷たい 青緑の 天頂 → 薄い 金サンゴの 地平。他の 4 時間帯 (黄昏/朝/夜/正午)
  //   が 暖色・紫寄り なのに だけ dawn は 青緑寄り — 舞台の 「時間帯」が
  //   はっきり 違う として 読める。(番人の ため 注釈に コロンを 書かない —
  //   test-palette-usage は D ブロック内の 行を 1 行ずつ 見る)
  dawnFog: mix(PAL.pine, PAL.sand, 0.45),          // 明け方の 地平の 霧 (青緑がすな)
  dawnSkyTop: shade(PAL.pine, -0.10, -0.06),      // 明け方の 天頂 (深い 青緑)
  dawnSun: mix(PAL.coral, PAL.gold, 0.40),        // 明け方の 平行光 (日の出の サンゴ金)
  dawnSunDisc: shade(PAL.coral, 0.10, -0.05),     // 明け方の 光盤
  dawnHemiSky: mix(PAL.pine, PAL.violet, 0.45),   // 明け方の 半球光・空
  dawnHemiGround: shade(PAL.sand, -0.12),         // 明け方の 半球光・地
  // 回 205 (I41 4周目) — 深夜 (midnight) の 派生色 (7 本目の コース「よよのほしみち」)。
  //   夜より一段 深い 紫砂 — 星と 月が 主役の 時間。
  //   (番人の ため 注釈に コロンを 書かない — test-palette-usage は D ブロック内の 行を 1 行ずつ 見る)
  midnightFog: mix(PAL.pine, PAL.violet, 0.55),   // 深夜の 地平の 霧 (深い 紫砂)
  midnightSkyTop: shade(PAL.pine, -0.26, -0.10), // 深夜の 天頂 (いちばん 深い)
  midnightSun: mix(PAL.sand, PAL.violet, 0.45),  // 深夜の 平行光 (月光 — 銀の 紫砂)
  midnightSunDisc: mix(PAL.sand, PAL.violet, 0.06), // 月の 光盤 (薄い すないろ)
  midnightHemiSky: mix(PAL.violet, PAL.pine, 0.62), // 深夜の 半球光・空
  midnightHemiGround: shade(PAL.pine, -0.18),    // 深夜の 半球光・地
};
export const D_CSS = Object.fromEntries(Object.entries(D).map(([k, v]) => [k, cssHex(v)]));

// 5 色を HSL の順に並べたもの (runners の色違いはこの上から補間する)
const RAMP = [PAL.pine, PAL.violet, PAL.coral, PAL.gold, PAL.sand].map(h => {
  const c = new THREE.Color(h);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return hsl;
});

function lerp(a, b, t) { return a + (b - a) * t; }
function lerpHue(a, b, t) {
  let d = b - a;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return (a + d * t + 1) % 1;
}

// 走り手の色位置: i を 7 ずつ飛ばして並べる (gcd(7,24)=1 で 24 通りすべて使う)。
// 開始グリッドは id 順に 8 列 × 3 列 なので、隣り合う id (= 画面上の隣) が
// 色の Ramp の隣り合いにならないようにする (I09: 24 人を見分ける)。
function rampPos(i, n) { return (i * 7) % n; }

// Ramp (5 色の HSL) の t (0..4) から HSL を作る共通部 (I09 2周目で
// Color ではなく {h,s,l} を返す — 分離表が HSL を動かすため)
function rampHsl(t, dl, ds) {
  const seg = Math.min(RAMP.length - 2, Math.floor(t));
  const f = t - seg;
  const a = RAMP[seg], b = RAMP[seg + 1];
  const h = lerpHue(a.h, b.h, f);
  const s = lerp(a.s, b.s, f);
  const l0 = lerp(a.l, b.l, f);
  const l = Math.min(0.82, Math.max(0.22, l0 + dl));
  return { h, s: Math.min(0.9, s + ds), l };
}

// ---- I09 2周目: 知覚距離の分離表
// Ramp の HSL 補間だけだと、Ramp 上で隣り合う位置 (特に きんいろ→すないろ の
// 区間 — 色相が 40° 付近でほとんど 動かない) が 知覚的にほぼ 同色に なる。
// 実測 (Lab ΔE76・24 人): 体色の 最小 4.6 / 差し色の 最小 2.5 — 「24 人を
// 色違いで 見分ける」の 線 (目で見分ける には ΔE 10 以上 要る) を 下回っていた。
// ここでは n ごとに 1 回だけ 決定的な 表を 作り、近すぎる 2 色を 見つけたら
// 後ろ側の 明度 → 彩度 → 色相 の 順に 小さい 刻みで 押し離す (乱数是 無い)。
// 押し上げの 上限は 元の変奏 (明度 0.24..0.80・彩度 0.95) の 中に 収める。
// 回 95 (I09 3周目): 11 → 14 に 上げた。構築的な greedy の 閾値を 上げると
//   達成できる 最小 ΔE も 上がる (実測: 体 11.99→14.25・差し 11.40→12.35・
//   画面上の 隣り 22.4→35.4)。15 に すると 差し色の 最小が 11.79 へ 下がる
//   (候補が 尽きる 領域へ 入る) ので 14 が sweet spot。
const MIN_BODY_DE = 14;
const MIN_ACCENT_DE = 14;

function srgbToLab(r, g, b) {
  const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const R = lin(r), G = lin(g), B = lin(b);
  let X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  let Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function hslToLab(h, s, l) {
  const [r, g, b] = hslToRgb(h, s, l);
  return srgbToLab(r, g, b);
}
function deHsl(a, b) {
  const A = hslToLab(a.h, a.s, a.l), B = hslToLab(b.h, b.s, b.l);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}
// 構築的な 分離 (決定的・乱数是 無い): 前まで 決まった 色を 全部 避ける
//   最小の 調整を 順に 試して、最初に見つかった 候補を 採用する。
//   候補の 並べかた = 調整の 大きさの 順 (明度 → 彩度 → 色相 の 重み)。
//   「近すぎる 組を 後から 押し離す」 relaxation の 形だと、5 色の 組みの
//   中では きんいろ/すないろ/さんごいろ が Lab の ほぼ 一直線上に あり
//   (明度・彩度が ほぼ 同じ)、6 色ずつ 入る 区間に 明度だけ の 度合いが
//   足りず 振れて いた (回 54 の 実測)。前側を 固定して 後ろを 選ぶ 構築的な
//   形なら 振れず、候補が 無い時だけ 最良 (最小の 違反) を 選ぶ。
const DL_STEPS = [0, -0.04, 0.04, -0.08, 0.08, -0.12, 0.12];
const DS_STEPS = [0, -0.10, 0.10, -0.20, 0.20];
const DH_STEPS = [0, -0.02, 0.02, -0.04, 0.04];
function separate(list, minDE, lMin, lMax) {
  const out = [];
  for (let j = 0; j < list.length; j++) {
    const base = list[j];
    const cands = [];
    for (const dl of DL_STEPS) for (const ds of DS_STEPS) for (const dh of DH_STEPS) {
      const l = base.l + dl;
      const s = base.s + ds;
      if (l < lMin || l > lMax || s < 0.15 || s > 0.95) continue;
      cands.push({ h: (base.h + dh + 1) % 1, s, l, cost: Math.abs(dl) * 2 + Math.abs(ds) + Math.abs(dh) * 1.5 });
    }
    cands.sort((a, b) => a.cost - b.cost);
    let best = cands[0] || { ...base };
    let bestD = -1;
    for (const c of cands) {
      let d = Infinity;
      for (const o of out) d = Math.min(d, deHsl(c, o));
      if (d >= minDE) { best = c; bestD = d; break; }
      if (d > bestD) { bestD = d; best = c; }
    }
    out.push(best);
  }
  return out;
}

// 体色と差し色の 基礎 HSL (分離前)
function bodyBase(i, n) {
  const pos = rampPos(i, n);
  const t = (pos / n) * (RAMP.length - 1);
  // 明度 +/− で見分けを足す (3 段階)
  const dl = [(pos % 3) - 1] * 0.10;
  return rampHsl(t, dl, 0.08);
}
function accentBase(i, n) {
  const pos = (rampPos(i, n) + 12) % n;
  const t = (pos / n) * (RAMP.length - 1);
  const seg = Math.min(RAMP.length - 2, Math.floor(t));
  const f = t - seg;
  const a = RAMP[seg], b = RAMP[seg + 1];
  const h = lerpHue(a.h, b.h, f);
  const s = lerp(a.s, b.s, f);
  const l0 = lerp(a.l, b.l, f);
  // 体が暗いなら差し色は明るく、体が明るいなら暗く (輪郭が読める)
  const l = l0 < 0.5 ? Math.min(0.80, l0 + 0.28) : Math.max(0.24, l0 - 0.28);
  return { h, s: Math.min(0.95, s + 0.15), l };
}

const _kitCache = new Map();
function kit(n) {
  let k = _kitCache.get(n);
  if (!k) {
    const body = [], accent = [];
    for (let i = 0; i < n; i++) { body.push(bodyBase(i, n)); accent.push(accentBase(i, n)); }
    // separate() は 新し配列を 返す (元の list は 変更しない)
    k = { body: separate(body, MIN_BODY_DE, 0.22, 0.82), accent: separate(accent, MIN_ACCENT_DE, 0.24, 0.80) };
    _kitCache.set(n, k);
  }
  return k;
}

// 走り手の体色: 5 色の組みから HSL 補間 + 明度差で作り分ける (I09: 位置を飛ばす)
// I09 2周目: 分離表を 通した 値 (近すぎる 2 人が 同色に ならない)
export function runnerColor(i, n) {
  const c = kit(n).body[i];
  return new THREE.Color().setHSL(c.h, c.s, c.l);
}

// 走り手の差し色 (I09): 結晶・周る 欠片の 差し色。
// 体色から Ramp の半ぶん (12) 飛ばした位置 = 補色の寄せ、明度を反対側へ寄せて
// 体とcontrast をとる。色相は 5 色の組みのまま (新しい色相は増やさない)。
export function runnerAccent(i, n) {
  const c = kit(n).accent[i];
  return new THREE.Color().setHSL(c.h, c.s, c.l);
}