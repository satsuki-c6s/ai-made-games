// 非常ベル (050): 4 秒、ロボがぴたっと止まる。
// 効いている間 S.freeze に残りの秒を入れる (ふだんは 0)。
//   ・普通の敵は動かない (core.js は move を呼ばない。バクのふくらみも、行進も止まる)。
//   ・大物は dt を半分にする。
//   ・止まっている敵に触れても体力は減らない (kills.js の contact が見る)。
//   ・大波・ポンプ・爆発で押されるのは今までどおり。工具は当たる。
//   ・S.freeze > 0 の間も新しい敵は出る (spawnTick は変えない)。出た敵も止まる。
export default {
  id: 'bell', name: '非常ベル', note: '4 秒、ロボがぴたっと止まる', dur: 4,
  take(ctx, fx) { ctx.S.freeze = fx.dur; },
  tick(ctx, fx, dt) { ctx.S.freeze = Math.max(0, fx.dur - fx.t); },
  end(ctx, fx) { ctx.S.freeze = 0; },
};