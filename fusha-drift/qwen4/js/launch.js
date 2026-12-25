// 風車谷ドリフト杯 — 始まりの加速 (第 25 回 / I23)
// 純粋な判定モジュール (three も DOM も触らない。itemcollide.js と同じ流儀)。
//
// ルール: カウントの「1」の間にアクセルを押し始めると、出だしで短く加速する。
// 早すぎると (「3」「2」の間に押すと) 少し空回りする。ボットも時々成功する。
//
// countdownT は 3.0 から 0 へ数える。表示は Math.ceil(countdownT):
//   (2, 3] → 「3」・(1, 2] → 「2」・(0, 1] → 「1」

export const PERFECT_WINDOW = 1.0; // 「1」の間 (countdownT <= 1.0)

// アクセルを最初に押した瞬間の countdownT (押していなければ null) → 結果
//   'perfect' … 「1」の間に押した → 出だし加速
//   'early'   … 「3」「2」の間に押した (またはそれ以前から押している) → 空回り
//   'none'    … GO までに押していない → 通常スタート
export function classifyPress(pressT) {
  if (pressT === null || pressT === undefined) return 'none';
  if (pressT <= 0) return 'none'; // カウント終了後の押下は数えない (保険)
  if (pressT <= PERFECT_WINDOW) return 'perfect';
  return 'early';
}

// ボットの出だし成功率: 上手いほど高い (skill 0.2 → 約 26%・0.95 → 約 67%)。
// 成功すると短い出だし加速。失敗しても通常スタート (罰は無い)。
export function botLaunchChance(skill) {
  const s = Math.max(0, Math.min(1, skill));
  return 0.15 + 0.55 * s;
}

// ボット 1 台の出だし: 'boost' (成功) か 'none' (通常)。rand は注入できる (テスト用)。
export function botLaunchOutcome(skill, rand = Math.random) {
  return rand() < botLaunchChance(skill) ? 'boost' : 'none';
}
