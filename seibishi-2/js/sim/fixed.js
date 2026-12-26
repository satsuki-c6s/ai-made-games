// 096e: 直した数の集計 (js/sim/fixed.js)。純粋な数だけ。
//   countFixed は、ロボを直す 4 か所 (js/sim/kills.js・stages/port.js の海・
//   stages/okujo.js の風・stages/soko.js のじどう修理機) の S.kills++ のすぐ下に呼ぶ。
//   種類を S.fixed { 種類: 数 } に数える。金のゴツ (e.gold) は 'kin' として数える。
//   乱数も順番もほかの数も変えない。S.fixed は始めて使う時に作る
//   (庭の守りと同じ: S に始めから新しい名前を足さない)。
//   終わりには js/book.js の bookEnd が S.fixed を読んで save.met へ足す。
export function countFixed(S, e) {
  if (!S.fixed) S.fixed = {};
  const k = e.gold ? 'kin' : e.kind;
  S.fixed[k] = (S.fixed[k] || 0) + 1;
}
