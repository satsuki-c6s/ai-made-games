// 面の中とボス戦の「コマの終わりの判定」(main.js の updateRun/updateBoss の末尾)。
// 純関数なので node で検査できる (回 104・I04 4 周目 — recordGate/shop/move と同じ発想)。
//
// RULES: 人数が 0 になったら負け。面の終わり (distance >= stageLength) は大ボス。
// ボス戦の末尾には 1 つ取り決めがある:
//   ボスの崩れが同じコマに終わった時 (onDead → phase はもう stageClear/victory)、
//   そのコマで人数が 0 になっても勝ちを負けで上書きしない。
//   (main.js では boss.update がコマの末尾の検査より先に動くので、
//    phase はすでに替わっている — bossEnd はそこを見る。)

// 面の中の末尾の判定: 'gameOver' | 'boss' | null
export function runEnd(soldiers, distance, stageLength) {
  if (soldiers <= 0) return 'gameOver';
  if (distance >= stageLength) return 'boss';
  return null;
}

// ボス戦の末尾の判定: 'gameOver' | null
// phase はコマの末尾の state.phase (ボスが倒れていれば 'stageClear' / 'victory')。
export function bossEnd(soldiers, phase) {
  if (soldiers <= 0 && phase === 'boss') return 'gameOver';
  return null;
}