// 予備電池 (050): 10 秒、工具が 2 倍はやい。
// 効いている間 S.haste = 2 (ふだんは 1)。core.js は toolTick に dt * S.haste を渡す。
// 主人公の動き・敵・ねじには掛けない。
// もう 1 つ取ったら残りの秒を 10 に戻す (重ねない: 入っている fx の t を 0 にして、
// fx.dur を 0 にして itemTick に新しい fx を押し込ませない)。
export default {
  id: 'battery', name: '予備電池', note: '10 秒、工具が 2 倍はやい', dur: 10,
  take(ctx, fx) {
    const S = ctx.S;
    let found = false;
    for (let i = 0; i < S.effects.length; i++) {
      if (S.effects[i].id === 'battery') { S.effects[i].t = 0; found = true; }
    }
    if (found) fx.dur = 0;   // 重ねない: 前の fx を 10 秒に戻すだけ
    S.haste = 2;
  },
  tick(ctx, fx, dt) { ctx.S.haste = 2; },
  end(ctx, fx) { ctx.S.haste = 1; },
};