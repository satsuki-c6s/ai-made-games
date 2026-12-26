// 敵の色表 (016): 倒した時の部品 (js/view/fx.js) と はじける光の輪の色。
// 敵の絵と同じ言葉 (1 種 1 色)。知らない種類は黄色。
// 043c: 大いかり (青緑) を足した。表に無い種類は KINDS[kind].color があれば使い、
//   無ければ黄色 (従来どおり)。js/view/fx.js の色表は KINDS の全部の種から作る。
import { KINDS } from '../sim/kinds/index.js';

export const KIND_COLORS = {
  koro: 0xf2553d,   // コロ
  hane: 0x3aa7f0,   // ハネ
  gotsu: 0x7b57d6,  // ゴツ
  don: 0xff5fa2,    // ドン
  mid: 0xff9f1c,    // つかみクレーン
  last: 0xe8604c,   // 大かまど
  ikari: 0x1fa3b8,  // 大いかり (043c)
};
export const KIND_COLOR_UNKNOWN = 0xffd02e;   // 知らない種類の色

export function kindColorHex(kind) {
  if (KIND_COLORS[kind] != null) return KIND_COLORS[kind];
  const K = KINDS[kind];
  if (K != null && K.color != null) return K.color;   // 043c: 表に無い種は kind の表から
  return KIND_COLOR_UNKNOWN;
}