// 動物の音 (A09・RULES 6「首に金色の鈴」・RULES 9「鈴・羊・牛」)。
// sound.js から十一周目に分けた (400 行制限・drums.js / crowdsound.js と同じ
// 分け方)。音の核 (ac・tone・noiseHit・master・muted) は sound.js が
// initAnimals で渡す。強みは従来どおり小さい (うるさくしない)。
// 十一周目: 音の形は変えない (分けただけ)。仕上げは sound.js の側。
let dep = null; // { ac, tone, noiseHit, master, isMuted }
export function initAnimals(d) { dep = d; }

// 鈴 (RULES 6・9): 出る 2 秒前から。金属の高い音 3 回 + 倍音 + 野分の残響。
// 強みは 0.09 以下。六周目: 打点の時刻をわずかに散らす。
// 九周目: 打順を 3 種から毎回選ぶ (鈴が毎回同じ合図に聞こえない)。
export function bellSound() {
  const d = 1 + (Math.random() - 0.5) * 0.012; // 鈴ごとのわずかなずれ
  const j = () => (Math.random() - 0.5) * 0.024;
  const pats = [
    [[2093, 0.09, 0], [2637, 0.08, 0.18], [2093, 0.09, 0.36]],
    [[2093, 0.09, 0], [2349, 0.08, 0.18], [2637, 0.09, 0.36]],
    [[2637, 0.08, 0], [2093, 0.09, 0.18], [2349, 0.09, 0.36]],
  ];
  const strikes = pats[Math.floor(Math.random() * pats.length)];
  for (const [f, g, at] of strikes) {
    dep.tone(f * d, 0.14, 'triangle', g, at + j());
    dep.tone(f * d * 2.76, 0.22, 'sine', g * 0.3, at + 0.005 + j());
  }
  for (const [f, g, at] of strikes) dep.tone(f * d, 0.12, 'triangle', g * 0.3, at + 0.3 + j());
}

// 首の鈴の chant (七周目): 動物が場にいる間、自分の鈴が鳴る。羊の小さい鈴は
// 高く軽い・牛の大きい鈴は低く。動物の方へパン、遠いほど小さい (うるさくしない)。
// animalbells.js が cool 付きで呼ぶ (群れ 5〜8 匹でも壁にならない)。
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function animalBell(pan = 0, kind = 'sheep', dist = 0) {
  if (dep.isMuted()) return;
  const c = dep.ac();
  if (!c) return;
  const near = dist > 0 ? clamp(1.25 - dist / 26, 0.12, 1) : 1;
  let dest = dep.master();
  if (c.createStereoPanner) {
    dest = c.createStereoPanner();
    dest.pan.value = clamp(pan / 9, -1, 1) * 0.8;
    dest.connect(dep.master());
  }
  const j = 1 + (Math.random() - 0.5) * 0.03;
  if (kind === 'cow') { // 大きい鈴: 低く、少しのびる
    dep.tone(1150 * j, 0.16, 'triangle', 0.012 * near, 0, -60, dest);
    dep.tone(1560 * j, 0.12, 'sine', 0.007 * near, 0.004, -40, dest);
  } else { // 小さい鈴: 高く、軽い
    dep.tone(2350 * j, 0.10, 'triangle', 0.009 * near, 0, -80, dest);
    dep.tone(3150 * j, 0.08, 'sine', 0.005 * near, 0.003, -50, dest);
  }
}

// 羊の鳴き声: 高い、短い、わずかに震える、低い体つき。六周目: 群れの応えの 2 声目。
// 九周目: 基音にわずかにずれた 2 声目のよれ (のびるバオー。群れ 1 匹ずつ
// 違う声で聞こえる)。強みは小さいまま (うるさくしない)
export function sheepSound() {
  const d = 1 + (Math.random() - 0.5) * 0.06;
  dep.tone(620 * d, 0.22, 'sawtooth', 0.05, 0, -140);
  dep.tone(620 * d * 1.013, 0.22, 'sawtooth', 0.026, 0.004, -120);
  dep.tone(930 * d, 0.18, 'sawtooth', 0.03, 0.02, -200);
  dep.tone(310 * d, 0.2, 'triangle', 0.03, 0, -70);
  const e = 1 + (Math.random() - 0.5) * 0.1;
  dep.tone(620 * e, 0.18, 'sawtooth', 0.026, 0.3, -120);
  dep.tone(310 * e, 0.16, 'triangle', 0.018, 0.3, -60);
}

// 牛の鳴き声: 低い、のこぎりを下へ。出しの息 (二周目)・頭ごとの高さのずれ (三周目)。
// 九周目: 2 回目のモー (牛はよく 2 回鳴く。2 声目は小さく低く)
export function cowSound() {
  const d = 1 + (Math.random() - 0.5) * 0.08;
  dep.tone(180 * d, 0.5, 'sawtooth', 0.07, 0, -60);
  dep.tone(90 * d, 0.5, 'sine', 0.06, 0, -20);
  dep.noiseHit(0.3, 0.02, 'lowpass', 500, 0.02);
  dep.tone(160 * d, 0.4, 'sawtooth', 0.042, 0.6, -55);
  dep.tone(80 * d, 0.4, 'sine', 0.036, 0.6, -18);
}
