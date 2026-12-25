// 終わりの画面の集計と勝った人の札 (A10 十周目)。文だけを作る (札は
// index.html・埋めは screens.js の fillEnd)。数は S.count (RULES 10) から。
// 祭り報告の 1 行: 何回の飛びつき・しがみつき・じゃま・転びがあったか。
export function reportText(S) {
  const c = (S && S.count) || {};
  const jam = (c.pull || 0) + (c.push || 0) + (c.back || 0);
  const fall = (c.fallRock || 0) + (c.fallCow || 0) + (c.manSheep || 0);
  return `この回: 飛びつき ${c.dive || 0} ・ しがみつき ${c.grab || 0}`
    + ` ・ じゃま ${jam} ・ 転び ${fall}`;
}

// 負けの時は「だれが勝ったか」を 1 枚 (勝った人は id + 1 の番地)。
// 勝ちの時と自分が勝った時は出さない (順位札がすでに語っている)。
export function winnerText(S, screen) {
  if (screen !== 'lose' || !S || !(S.winner > 0)) return ''; // -1 は勝者なし・0 は自分
  return `勝ったのは ${S.winner + 1} 番目`;
}