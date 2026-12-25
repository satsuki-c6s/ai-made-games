// 地面の高さの表 (RULES 1: 坂の高さは絵だけに使う)。純粋な計算 (three・DOM なし)。
// node の点検 (test/check-camera.js) でも同じ表を使うのでここに分けてある。
export const D_MIN = -120, D_MAX = 2000;
export const RATE = [0.10, 0.18, 0.28]; // 1 進むごとに下がる高さ: なだらか・ふつう・急
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// なめらかな坂の傾き (0.10..0.28)。高さの表と同じ考え方だが広く (6 m) 混ぜて、
// 色と飾りや谷の坂がバンド状に切れないようにする (scenery.js の色と同じ混ぜ)
export function makeRateFn(slopeAt) {
  return (d) => {
    let s = 0;
    for (const o of [-3, -2, -1, 0, 1, 2, 3]) s += RATE[slopeAt(d + o)];
    return s / 7;
  };
}

// 地面の高さの表 (0.5 mごと)。つなぎ目は 2 mかけてなめらかに (RULES 1)。
// 二周目 (A07): 4 m から 2 m へ狭めた。なめらかさは保ったまま、坂の帯の
// 境目に「折れ」が出て、目で坂の急となだらかが読める
export function makeHeightTable(slopeAt) {
  const n = Math.ceil((D_MAX - D_MIN) / 0.5) + 1;
  const h = new Float32Array(n);
  const rateAt = (d) => {
    let s = 0;
    for (const o of [-1, 0, 1]) s += RATE[slopeAt(d + o)];
    return s / 3;
  };
  for (let i = 1; i < n; i++) {
    const d = D_MIN + (i - 0.5) * 0.5;
    h[i] = h[i - 1] - rateAt(d) * 0.5;
  }
  return h;
}

// 柵の外 (|x| > 12) の谷の坂 (A07 三周目): 道から離れるほど地面が上がる。
// 遊びの帯 (|x| <= 12) は 0 なので、人・タイヤ・輪・柵・道はまったく変らない。
// 帯の外には家・風車・かかし・木・丘をこの坂に乗せて、村を坂の上に見える。
// 上には頭打ち (3.2) を付けて、遠くの丘でも高さがおかしくならないように
// 五周目 (A07): 上がり方が距離にしたがってうねる (wave)。横の土地が丘のように
// 起伏して、村が「坂の上の村」として読める
// 十二周目 (A07): 上がり方が**坂の傾きにしたがう** (rateFn)。急 = 谷の壁が高く
// 村が坂を登る絵・なだらか = 開けた草原。地平線と家の並びで坂の急となだらかが
// 色でなく**形**でも読める。rateFn を渡さない時 (点検の素の呼び) は真ん中 (0.5)。
// 十三周目 (A07): 絵の側 (env/scenery/village/animalView) が rateFn を渡すように
// 繋いだ。前は誰も渡していなくて、谷の壁はどんな坂でも同じ高さだった
// wave は 0.1125..1.00 なので「帯の中は 0」と「頭打ち 3.2」はどんな距離でも
// どんな傾きでも変らない
export function crossY(x, d = 0, rateFn = null) {
  const t = Math.max(0, Math.abs(x) - 12);
  const n = rateFn ? clamp((rateFn(d) - 0.10) / 0.18, 0, 1) : 0.5;
  const wave = (0.15 + 0.85 * n) * (0.75 + 0.25 * Math.sin(d / 29 + 1.3));
  return 3.2 * (1 - Math.exp(-t / 14)) * wave;
}

export function groundY(table, d) {
  const f = clamp((d - D_MIN) / 0.5, 0, table.length - 1.001);
  const i = Math.floor(f);
  return table[i] + (table[i + 1] - table[i]) * (f - i);
}