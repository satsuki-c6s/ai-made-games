// js/layout.js - 数字と顔の 置き方の 純関数 (I31)。
// 浏览器の main.js と node の check.js の 両方から 読む (rules.js と同じ考え方:
// 計算は 純関数に)。ART「数字の 置き方」: 数字は 頭の上か 体のわき。
// 顔にも 数字のおたがいにも 重ならない。遠くの塔の数字も 読める大きさ。
//
// 数字の sprite は「字の高さ」(world 単位) で 決める。幅は texture の
// aspect (main.js の getLabelTexture が 文字を 測って 作る) に 従うので、
// けたの多い数字ほど 横に 広がり、高さは 全部の数字で 同じになる。
//
// 部屋の 内部は y -0.6 (床の 上端) 〜 0.8 (上の部屋の 床 slab 0.9 の うしろに
// 隠れないための 天井)。slab は 部屋の座標で y 0.9〜1.2。

// I05 4周目 (回 105): 数字を 一段 大きくした (敵 0.56 → 0.62・主 0.72 →
// 0.78・他 0.56 → 0.62)。側 の 札は 部屋の 外へ 出すぎない 決まり
// (check.js: inner + w ≤ 1.8・2 けたの 敵が 最大) の 中で 大きく できる
// 上限まで 一段 だけ 上げた。字の 丸さと 縁取りの 太さは main.js の
// getLabelTexture (I05 4周目) が 担う。
export const LABEL_H = {
  enemy: 0.62,
  boss: 0.78,
  gold: 0.62,
  mul: 0.62,
  minus: 0.62,
  div: 0.62,
};

// 敵と主の 数字の 置き方 (回 39)。ART「頭の上か 体のわき」:
// - 一番上 (主に 多い): 頭の上 (slab が 無いので 十分 な 高さ)
// - 一番上でない: 体のわき。部屋の 縦の すきま (頭と 上の部屋の 床) は
//   数字の 大きさでは 入らないので、柱の 手前 (z 0.95・柱の 前縁 0.75 より
//   手前) に 「柱に 掛かる 札」として 横に 出す。顔の 四角 (半幅 0.275・体倍率)
//   や 体の ふさ (半幅 0.54・体倍率) より 外側なので 重ならない。
export const SIDE_Y = 0.05;
export const SIDE_Z = 0.95;
export const SIDE_GAP = 0.06;    // 体の ふさの はしと 数字の 間
export const CLOUD_HALF = 0.54;  // 体の ふさの 半幅 (体倍率 1)

// 体のわきの 数字の x (部屋のローカル)。tx は 塔の x (0 なら 右側)。
export function labelSideX(kind, value, wWorld, tx) {
  const side = tx === 0 ? 1 : Math.sign(tx);
  return side * (CLOUD_HALF * cloudScale(kind, value) + wWorld / 2 + SIDE_GAP);
}

// かぞえ丸の 頭の上の数字の 高さ (ART「はねて大きくなり」)。
export const HERO_NUM_Y = 1.05;
// I05 4周目: かぞえ丸の 数字も 一段 大きく (基数 0.55 → 0.60)。頭の上
// (HERO_NUM_Y 1.05) のまま。下端 0.75 は 顔の 上端 (0.3 × 体倍率) より
// ずっと上 (check.js の 検査)。
export function heroNumHeight(v) {
  return 0.6 * (1 + Math.min(0.25, Math.log10(Math.max(1, v)) * 0.11));
}

// もくもくの体 (敵と主) の 大きさ。数が大きいほど体も大きい (ART「もくもく団」)。
// 部屋からはみ出さないよう 23 で 上限を 切る (回 39: 上の部屋の slab の 縁に
// 掛かる 札の 場所と 頭の 上端の すきまを 確保するため 36 から 下げた)。
// 主は 回 63 (I29 2周目): 基数 1.02 → 1.15。敵の 最大 (1.10) より
// 主の 最小 (1.22) が 常に 大きい (ART「大きなもくもく」)。
export function cloudScale(kind, value) {
  return (kind === 'boss' ? 1.15 : 0.78) + Math.min(value, 23) * 0.014;
}

// 顔の四角の 上端。getState の face 四角は anchor (0.06・体倍率) を 中心に
// 0.4・体倍率なので、上端は 0.26・体倍率。
export function faceTopY(kind, value) {
  return 0.26 * cloudScale(kind, value);
}

// 部屋の数字の 位置 (部屋のローカル座標)。{ y, z, h } = sprite の 中心と高さ。
// - 敵と主: 一番上は 頭の上。一番上でなければ 体のわき (SIDE_Y / SIDE_Z、
//   x は labelSideX)。柱の 手前なので depth で 隠れず、顔にも 体にも 重ならない。
// - gold/mul/minus/div: 中身 (たす・びん・とげ・うずまき) の 上。
export function labelBox(kind, value, isTop) {
  const h = LABEL_H[kind];
  if (kind === 'enemy' || kind === 'boss') {
    if (isTop) return { y: 0.95 * cloudScale(kind, value) + 0.28, z: 0, h };
    return { y: SIDE_Y, z: SIDE_Z, h };
  }
  // I05 4周目: 高さ 0.62 に 合わせて 中身の 上端 (PROP_TOP) と 天井 0.8 の
  // 間にはまり直す (下端 0.15 ≥ PROP_TOP の 最大 0.14・上端 0.77 ≤ 0.8)。
  const y = { gold: 0.46, mul: 0.46, minus: 0.36, div: 0.46 }[kind];
  return { y, z: 0, h };
}

// 各中身の 上端 (数字が 中に 重ならないための 下限)。
export const PROP_TOP = { gold: -0.02, mul: 0.135, minus: -0.1, div: 0.14 };

// ---------- 画面の 大きさに 応じた 数字の 下限 (I31 2周目・3周目) ----------
// 縦長・横幅の 狭い 画面では 塔が 引いて 描かれ、数字が 読めない 大きさ
// (10 画素 前後) まで 小さく なりうる (ART「遠くの塔の数字も 読める
// 大きさにする」)。sprite の 画面上の 高さの 下限を 決め、足りない時だけ
// world 側で 大きくする (上限付き。大きくしすぎると 隣の塔の 数字や
// 体と 近づくので 頭打ち。重なりは check-labels.mjs で 点検)。camera が
// 離れるほど 必要になる 係数は 純関数なので、main.js と check-labels.mjs が
// 同じ式で 点検できる。
// 3周目 (回 98): 2周目の 下限 15 画素は 遠くの塔の 数字に とって
// 「読める」の 一歩手前だった (点検の 最小 14.8 画素)。下限を 18 画素へ、
// 頭打ちを 2.4 倍へ 上げた。幅は 3 けた以上で 詰めた (getLabelTexture の
// 0.94) ので、横の 広がりは 2周目より 狭いままで 収まる (check-labels で
// 全部の 画面・全部の 面の 重なりを 点検済み)。
export const MIN_LABEL_PX = 18;      // 数字の 画面上の 高さの 下限 (3周目)
export const MAX_LABEL_GROW = 2.4;   // world 側で 大きくしてよい 倍率の 上限 (3周目)

// 画面上の 1 world の 画素数 (main.js の rectOf と同じ式)。ch は 画面の
// 高さ (画素)、dist は sprite から camera までの 距離、fovDeg は 縦の 画角。
export function pxPerWorld(ch, dist, fovDeg) {
  return ch / (2 * dist * Math.tan(Math.PI * fovDeg / 360));
}

// world の高さ worldH が 画面上で minPx 未満の時だけ 大きくする 倍率を 返す。
// 足りていれば 1 (変更なし)。上限 cap を 超えない (超えても cap まで)。
export function labelGrow(worldH, pxPerWorldNow, minPx = MIN_LABEL_PX, cap = MAX_LABEL_GROW) {
  const px = worldH * pxPerWorldNow;
  if (!(px > 0)) return 1;
  if (px >= minPx) return 1;
  return Math.min(cap, minPx / px);
}