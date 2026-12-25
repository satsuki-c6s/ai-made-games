// 門の計算。three に依存しない (node の試しでも読める)。
// RULES: × と + はそのまま。÷ は小数を切り捨て。− は引く (0 より下は 0)。
// 上限 3000 人。人数は必ず整数。
// 面の門の並びは js/stages.js の 1 つの表 (STAGES) にある。

export function applyOp(n, op, v) {
  // 守り: 人数は整数 0〜3000 でしか存在しない。有限でない入力は 0、
  // 端数は切り捨ててから計算する (本物の人数は常に整数なので動作は変らない)。
  if (!Number.isFinite(n)) n = 0;
  n = Math.max(0, Math.min(3000, Math.round(n)));
  let after;
  switch (op) {
    case 'x': after = n * v; break;
    case '+': after = n + v; break;
    case '-': after = n - v; break;
    // ÷ は 0 で割らない (表の v は正の整数。守りだけ here に置く)
    case '/': after = (Number.isFinite(v) && v > 0) ? Math.floor(n / v) : n; break;
    default:  after = n; break;
  }
  if (!Number.isFinite(after)) after = 0;
  after = Math.round(after);
  return Math.max(0, Math.min(3000, after));
}

// RULES の印の値の表 (唯一の源): 当たり ×2 ×3 ×5 ×10 ×30 / +10 +30 +50 +100・
// 外れ −20 −50 / ÷2 ÷3。面の門の組 (stages.js) と node の試しがここから読む。
export const RULES_VALUES = {
  x: [2, 3, 5, 10, 30],
  '+': [10, 30, 50, 100],
  '-': [20, 50],
  '/': [2, 3],
};

// 門を通った 1 回の計算の道 (main.js の onGatePass と node の試しが共用する)。
// state.soldiers を更新し、state.gateLog に RULES の形の entry を 1 件足して返す。
// { id, stage, side, op, v, before, after } — before/after は式をかける前と後の本当の人数。
export function recordGate(state, pair, side) {
  const spec = pair[side];
  const before = state.soldiers;
  const after = applyOp(before, spec.op, spec.v);
  state.soldiers = after;
  state.gateLog.push({ id: pair.id, stage: state.stage, side, op: spec.op, v: spec.v, before, after });
  return { before, after };
}

// 当たり (青) の印。外れ (赤) は '-' と '/'。
export function isGoodOp(op) {
  return op === 'x' || op === '+';
}