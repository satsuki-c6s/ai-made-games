// 跳ね返りの着地音 (A09 十三周目・RULES 9「跳ね返り」)。跳ね返りのもう半面。
// bounceSound は「跳ねる」 (hop の立ち上がり)。着地 (hop の終わり) の瞬間は絵に
// 土ぼこりと衝撃の輪がある (tirefx) が、音は静かだった。ここでの音: やわかい
// 低いドスン 1 + 土の雑音 (速いほど明るい)。bounceSound より小さい — 着地は
// 跳ねの結果で出来事ではない (うるさくしない)。
// 音の核 (ac・tone・noiseHit・master・muted) は sound.js が initLand で渡す。
let dep = null; // { ac, tone, noiseHit, master, isMuted }
export function initLand(d) { dep = d; }

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// pan = (tire.x - 自分.x) / 9、dist = までの距離 (m)、v = tire の速さ。
// 遠いほど小さい (bounceSound の near と同じ式)・速いほど土が明るい
export function landSound(pan = 0, dist = 0, v = 0) {
  if (!dep || dep.isMuted()) return;
  const c = dep.ac();
  if (!c) return;
  const near = dist > 0 ? clamp(1.3 - dist / 24, 0.3, 1) : 1;
  const k = clamp(v / 9.8, 0, 1);
  let dest = dep.master();
  if (c.createStereoPanner) {
    dest = c.createStereoPanner();
    dest.pan.value = clamp(pan / 9, -1, 1) * 0.8;
    dest.connect(dep.master());
  }
  dep.tone(88 + 20 * k, 0.12, 'sine', 0.05 * near, 0, -30, dest); // やわかいドスン
  dep.noiseHit(0.07, (0.014 + 0.012 * k) * near, 'lowpass', 300 + 500 * k, 0.005, dest); // 土
}
