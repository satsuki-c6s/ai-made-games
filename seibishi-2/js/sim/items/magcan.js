// 吸い寄せ缶 (050): 取った時に場にある全部のねじに pull = true を付ける。
// pull のねじは js/sim/screws.js が動かす: どんなに遠くても主人公へまっすぐ飛ぶ。
// 速さは 8 から始まって 1 秒に 40 ずつ増える (最大 34)。主人公に着いたら (0.7)
// 今の決まりで拾う。3 択で止まっている間 (phase が 'choice') は step が進まないので動かない。
export default {
  id: 'magcan', name: '吸い寄せ缶', note: '落ちているねじが、ぜんぶ飛んでくる', dur: 0,
  take(ctx, fx) {
    const S = ctx.S;
    for (let i = 0; i < S.screws.length; i++) S.screws[i].pull = true;
  },
};