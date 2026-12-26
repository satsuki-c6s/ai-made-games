// 場内放送 (087a): 屋上 (okujo) の出来事。warn 2・dur 12。
// prep の時に乱数で 3 つの kind のうち 1 つを選び、S.event.kind と S.event.text に入れる。
//   screw | ただいま、ねじ 2 ばいタイム! | ねじを拾った時の数が 2 倍 (js/sim/screws.js)
//   tool  | ただいま、工具が 大いそがし! | 工具の間の時間が 0.6 倍 (js/sim/core.js の toolTick)
//   rest  | ただいま、ロボは ひとやすみ! | 普通の敵の動く速さが 0.45 倍 (大物はそのまま。js/sim/core.js)
// 効き目の見分けはここだけ: onAir(S, kind)。S に新しい名前は足さない (S.event を見るだけ)。
// 庭は出来事が無い (S.event は null) ので、onAir はいつも false = 計算は変わらない。
const KINDS = ['screw', 'tool', 'rest'];
const TEXTS = {
  screw: 'ただいま、ねじ 2 ばいタイム!',
  tool: 'ただいま、工具が 大いそがし!',
  rest: 'ただいま、ロボは ひとやすみ!',
};

// S.event が場内放送で、phase が 'on' で、kind が同じなら true。
export function onAir(S, kind) {
  const e = S.event;
  return e != null && e.id === 'housou' && e.phase === 'on' && e.kind === kind;
}

export default {
  id: 'housou', name: '場内放送', warn: 2, dur: 12,
  prep(ctx, ev) {
    ev.kind = KINDS[Math.floor(ctx.rng() * KINDS.length)];
    ev.text = TEXTS[ev.kind];
  },
};