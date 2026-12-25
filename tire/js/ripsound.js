// 引きはがしの音 (A05 十三周目): しがみついている人が岩・牛・柵・じゃまではがされた
// 瞬間の音。sound.js から十三周目に分けた (400 行制限。animalsound.js と同じ分け方)。
// 音の核 (ac・tone・noiseHit・master・muted) は sound.js が initRip で渡す。
// 形: はがれの雑音 2 (bandpass が下りる) + 低いドスン + 布の擦れ。強みは小さい
// (うるさくしない。grab ドスン (setCling の入り切り) とは別物)。
let dep = null; // { ac, tone, noiseHit, master, isMuted }
export function initRip(d) { dep = d; }

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// pan = (はがされた人 - 自分) / 9、dist = までの距離 (m)。遠いほど小さい
export function ripSound(pan = 0, dist = 0) {
  if (!dep || dep.isMuted()) return;
  const c = dep.ac();
  if (!c) return;
  const near = dist > 0 ? clamp(1.25 - dist / 26, 0.12, 1) : 1;
  let dest = dep.master();
  if (c.createStereoPanner) {
    dest = c.createStereoPanner();
    dest.pan.value = clamp(pan / 9, -1, 1) * 0.8;
    dest.connect(dep.master());
  }
  // はがれ: 高い帯域の雑音が下りる 2 発 + 低いドスン + 布の擦れ (上から下へ)
  dep.noiseHit(0.12, 0.016 * near, 'bandpass', 1400, 0, dest);
  dep.noiseHit(0.09, 0.010 * near, 'bandpass', 900, 0.03, dest);
  dep.tone(90, 0.12, 'sine', 0.020 * near, 0.01, -30, dest);
  dep.tone(1200, 0.06, 'triangle', 0.006 * near, 0.0, -500, dest);
}
