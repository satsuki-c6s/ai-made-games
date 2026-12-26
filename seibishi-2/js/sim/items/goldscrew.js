// 金のねじ (050 → 051k): 取ってから 0.6 秒后经て、足りない分のねじ (S.need - S.exp) を足す。
// take では何もしない (頭の上で回る大きな金のねじの絵を見せる為)。
// end で足りない分を足し、同じ刻みの終わりに levelTick (core.js の 9)) がレベルを上げる。
// 0.6 秒の間に 2 つ目を取ったら、end が 1 つずつ呼ばれて 2 つ分上がる。
export default {
  id: 'goldscrew', name: '金のねじ', note: 'すぐに 1 レベル上がる', dur: 0.6,
  take() {},
  end(ctx) {
    const S = ctx.S;
    if (S.need > S.exp) S.exp = S.need;
  },
};