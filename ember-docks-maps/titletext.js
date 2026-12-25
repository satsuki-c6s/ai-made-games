// titletext.js — タイトルの名の文字の計画 (純粋モジュール: DOM に触らない)。
// 回 44 (I26 3 周目): 名前の文字を 1 文字ずつ span で包んで "文字のデザイン" を
// 付けた (style.css の .tl: 1 文字ずつ遅らせて立ち上がる入り + 光の帯の波)。
// span を作る仕事は main.js の側なので、"計画" (何文字・どれが空白か・並び) だけを
// ここに置く。tools/title-check.mjs が node で計画そのものを検査できる。
//
// 計画の形: { i: 並び順, ch: 元の文字, space: 空白か } の配列。
// 空白 (半角スペースと NO-BREAK SPACE の両方) は space: true になる。
// index.html の名前は "EMBER\u00a0DOCKS" なので、間の空白は nbsp 1 個。
export function letterPlan(text){
  const out = [];
  const chars = Array.from(text || '');
  for (let i = 0; i < chars.length; i++){
    const ch = chars[i];
    out.push({ i, ch, space: ch === ' ' || ch === '\u00a0' });
  }
  return out;
}