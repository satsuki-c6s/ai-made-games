// sound.js — 音 (RULES 9): 9 種類の音を全部 WebAudio で作る。遊びの logic は触らない。
// M で消せる。音は始めのキーかクリックの後に鳴らす (RULES 9)。
// 大きすぎる音や耳に痛い音にしない: マスター 0.15・1 音 0.5 以下・
// サインと三角波だけ・のこぎりは付けない・全部指数decay (クリックノイズもなし)・
// マスターのしたに低域通過 (6.2 kHz) を置き、耳に痛い高い倍音を残さない。
// A03 3 周目: 低域通過とマスターの間にソフトリミッタを置き、重なる音の
// 山をなめらかに押さえる (和音 + 積み上がり + 箱のアルペジオが同時に鳴っても
// 大きすぎない)。M の消しはマスターのゲートを 0.06 秒で下げる (パッと消えず
// クリックもしない)。
// A03 4 周目: 表の数字 (音数・高さの梯子・長さ) と上の決まりはそのまま。
// 表の外の軸を 3 本足す — ① 幅 (pan): 和音の音を左右に広げ、単音は真ん中の
// まま (「豊かになる」が空間でも読める)。②  bloom: 4 れんさ以上の shimmer 層
// がより長く鳴る (音量は変えない — ピークの式は其のまま)。③ 打ちのばらつき:
// 1 打ごとに很小のデチューンと音量 (繰り返しが機械的でない)。
// A03 7 周目: 表の数字と 6 周目までの軸は其のまま。shimmer 層 (オクターブの
// 薄い層) の音量も梯子にした — 2 れんさはうすく (0.13) → 3 れんさ (0.16) →
// 4 れんさ以上は厚く (0.2)。「豊かになる」が層の厚みでも段ごとに読める。
// A03 8 周目: 表の数字と 7 周目までの軸は其のまま。和音のしたの「土台」
// (sub 層 — 一番低い音の 1 オクターブしたの基音) の音量も梯子にした —
// 3 れんさはうすい土台 (0.22) → 4 れんさ以上は厚い土台 (0.3・其のまま)。
// 「高くなるほど、和音の足もとの太さが段ごとに読める」 (4 れんさ以上の
// 音の合計は其のまま — 3 れんさの側が一段薄くなるだけ)。
// A03 9 周目: 表の数字 (音数・高さ・長さ) と 8 周目までの軸は其のまま。
// 和音の「開き方」(roll — 時間の中の梯子) を足す: 前の周まで和音の音は
// 全部同じ瞬間に立ち上がっていた (機械的な一斉)。今は 1 音ずつ很小的な
// ずれで開く — 3 れんさは小さい roll (0.022 秒)、4 れんさ以上は広い roll
// (0.032 秒・左 → 真ん中 → 右の幅の梯子と同じ順で開く)。1・2 れんさは
// 単音のまま (roll 0・素朴)。「高くなるほど、和音が開いて鳴る」が時間の側で
// 段ごとに読める。roll は時間だけ (音量・高さ・長さは其のまま — 合計の検査式
// も其のまま・耳に痛い・大きすぎる音側に回らない)。
// A03 10 周目: 表の数字 (音数・高さ・長さ) と 9 周目までの軸は其のまま。
// 和音の「ゆれ」(ビブラート — 音の其中的な時間轴) を足す: 前の周まで和音の
// 全層は 立ち上がったあと 高さで  動かなかった (打ったら 静止する音)。
// 今は 3 れんさ以上の各音の 高さ を很小的な LFO が やさしく 揺らす —
// 3 れんさはうすく (4 セント)、4 れんさ以上はより 深く (7 セント)。
// 1・2 れんさは 揺らさない (素朴な鈴のまま)。揺れは 立ち上がりの 0.1 秒
// 後に 「入る」(立ち上がりは clean なまま — 生の楽器のゆれ)。
// 「高くなるほど、音が 揺れて 歌う」が 高さの側で 段ごとに 読める。
// 深さは很小的 (12 セント以下 — 耳に痛くない・表の ド・ミ・ソ の 高さから
// 外れない)。土台 (sub) と きらは 揺らさない — 土台は 地、和音が その上で
// 揺れる。音量・長さ・鳴り方は 其のまま (合計の検査式も 其のまま)。
// 表 (純データ) を export する為 test-sound.mjs が node でそのまま検査できる。

export const MASTER_GAIN = 0.15; // 画面の音量の上限 ( RULES 9: 耳に痛くしない)
export const LOWPASS_HZ = 6200;  // 耳に痛い高い倍音を斬る (明るさは残す)
// ソフトリミッタ (A03 3 周目): 重なる音のピークをなめらかに押さえる。
// ratio は控えめ (3)・リリースは遅め (0.18 秒) で「つぶれない」音のまま。
export const COMPRESSOR = { threshold: -20, knee: 24, ratio: 3, attack: 0.004, release: 0.18 };
// M のゲートランプの長さ (秒)。0 にして即消し・パッと戻らない為の足し物。
export const MUTE_RAMP = 0.06;
const DO = 523.25, MI = 659.25, SO = 783.99; // ド (C5)・ミ (E5)・ソ (G5)

// 鈴の倍音 (表の音数を変えない — 1 音の「豊かさ」の其中的なもの):
// [倍率, 音量の比, 長さの比]。基音 + 2.76 (鈴の鉄 partical) + 5.4 (やわらかい上倍音)。
// 上の倍音ほど速くしむ為、電子ビープではなく鐘 (bell) らしさになる。
export const BELL_PARTIALS = [[1, 1, 1], [2.76, 0.22, 0.45], [5.4, 0.09, 0.28]];
// 和音のぬくもり (A09 2 周目): 3 れんさ以上の和音だけ、同じ音的高度を +6 セント
// ずらしたうすい 1 層を各音に足す (chorus のぬくもり)。表の音数 (2 / 3) は変えない。
export const CHORD_WARMTH = 0.3;
export const CHORD_WARMTH_CENTS = 6;
// 土台の厚みの梯子 (A03 8 周目): 和音のしたの sub 層 (一番低い音の 1
// オクターブしたの基音・真ん中・乾いたまま) の音量比も段ごとに上げる —
// 3 れんさはうすい土台 (0.22) → 4 れんさ以上は厚い土台 (0.3・前の回の
// 其のまま)。shimmer (上)・響き (部屋)・bell (鈴の地) の梯子が揃った為、
// 「下 (足もと)」だけが平坦だった — 段を越えるほど和音の足もとの太さが
// 読める。上限は小さい (0.35 以下・大きすぎる音側に回らない)。
export const CHAIN_SUB_LADDER = [0.22, 0.3]; // [3 れんさ, 4 れんさ以上]
// れんさの「豊かさ」の梯子 (A03 3 周目): 2 れんさ以上は、和音・単音の各音の
// 上の 1 オクターブにうすい shimmer 層を足す (基音より速くしむ・音量はうすい)。
// 表の音数 (1 / 1 / 2 / 3) と高さの梯子 (ド・ミ・ソ…) は変えない —
// 「豊かになる」を倍音の側でも段ごとに読ませる (1 れんさは鈴のままで素朴)。
// 厚みの梯子 (A03 7 周目): shimmer の音量比も段ごとに上げる —
// 2 れんさはうすく (0.13) → 3 れんさ (0.16・前の回の其のまま) → 4 れんさ以上
// は厚く (0.2)。長さの比 (0.5・bloom 0.9) は其のまま — 「鳴る強さ」の軸だけ
// (回 80 の「明るさは長さでなく音量で」と同じ型)。上限は小さい (0.25 以下)。
export const CHAIN_SHIMMER_LADDER = [0.13, 0.16, 0.2]; // [2 れんさ, 3 れんさ, 4 れんさ以上]
export const CHAIN_SHIMMER_DUR = 0.5;   // しみの長さの比 (基音より速くしむ)
// 3 れんさの「きら」ともばね (3 周目・A09): 和音のあと 0.07 秒置いて、
// いちばん高い音の 1 オクターブしたに很小の 1 音 (うすく・短く)。
// 「和音が鳴って → きらっと光る」の 2 段が耳で読める (表の音数 2 / 3 は変えない)。
// 4 周目 (A09): きらを 2 打にする — 1 打めは右・2 打め (0.14 秒後ろ・より上・
// よりうすく) は左。「ちら・ちらっと」が左右で読める (幅の梯子と同じ言葉)。
// 音量はどちらも很小 (表の和音と混ぜない・検査で主より小さいを固定)。
export const CHAIN_SPARK = { gain: 0.1, delay: 0.07, dur: 0.14, mul: 2, pan: 0.2 };
export const CHAIN_SPARK2 = { gain: 0.07, delay: 0.14, dur: 0.12, mul: 3, pan: -0.2 };
// 幅の梯子 (A03 4 周目): 和音の音を左右に広げる ( StereoPanner・無い環境では
// 真ん中のまま)。単音 (1・2 れんさ) は真ん中 — 「素朴」は中心の絵。
// 表の音数 (1 / 1 / 2 / 3) は変えない — 「豊かになる」が空間でも読める。
export const CHAIN_PAN = { pair: 0.22, trio: 0.3 };
// 開きの梯子 (A03 9 周目): 和音の音を 1 音ずつ很小的なずれで開く (roll)。
// 前の周まで和音は全部同じ瞬間に立ち上がっていた (機械的な一斉) —
// れんさが進むほど和音が開いて鳴る (時間の側の梯子)。幅の梯子と同じ順
// (左 → 真ん中 → 右) で開く為、空間と時間の話が同じ絵になる。
// ずれは很小的 (和音として読める幅: 3 音で 0.064 秒まで) — 音量・高さ・
// 長さは変えない (表の数字と 8 周目までの軸は其のまま)。
export const CHAIN_ROLL = { pair: 0.022, trio: 0.032 };
// 揺れの梯子 (A03 10 周目): 和音の「声」が 高さで やさしく 揺れる —
// れんさが 進むほど 深く (時間の側の 開き (roll) の 次は 高さの側)。
// rate は LFO の 速さ (Hz・很小的な 速さ — 揺れが 震えでなく 歌になる幅)。
// pair / trio は 深さ (セント・很小的 — 表の 高さから 外れない・
// 耳に痛い側に 回らない)。in は 深さに 達するまでの 秒 (立ち上がりの
// ああと 「入る」 — 打った瞬間は clean)。1・2 れんさは 0 (素朴)。
export const CHAIN_VIB = { rate: 5.2, pair: 4, trio: 7 };
export const CHAIN_VIB_IN = 0.1;
// bloom (A03 4 周目): 4 れんさ以上の shimmer 層がより長く鳴る (0.5 → 0.9)。
// 音量は変えない (一番大きな音の合計の式は其のまま) — 「長く鳴る」だけ。
export const CHAIN_BLOOM_DUR = 0.9;
// 響き (A03 5 周目): れんさが進むほど、和音が「部屋に響く」。
// フィードバック遅延 + 低域通過 (2.4 kHz — 響きは暗く、耳に痛い音を残さない)。
// 段の梯子: send 1・2 れんさ 0 (乾いた素朴な鈴) → 3 れんさ 0.09 → 4 れんさ以上
// 0.15。遅れも wider (0.13 → 0.17 秒)・フィードバックも少し長く (0.26 → 0.32)
// — 「より高いほど、広い部屋で鳴る」。表の音数・高さ・長さは変えない。
// 響きはリミッタ (comp) へ入り、マスターのゲート (M の消し) も一緒に覆う。
// 単音 (1・2 れんさ)・sub 層・きら・箱・積み上がり・終わりは乾いたまま
// (響きは 3 れんさ以上の和音の側だけの軸)。
export const CHAIN_ROOM = { delay: 0.17, delay3: 0.13, cut: 2400, fb: 0.32, fb3: 0.26, send3: 0.09, send4: 0.15 };
// 鈴の明るさの梯子 (A03 6 周目): 鈴の「自身の音色」も れんさが進むほど豊かに。
// 高さの梯子 (ド・ミ・ソ・+半音) と層の梯子 (shimmer・sub・響き・幅) は
// 揃っていたが、鈴そのものの音色は 1 れんさと 9 れんさで同じだった —
// 「豊かになる」が足し物の層だけで、鈴の地が動いていなかった。
// 上の倍音 (2.76 / 5.4) の音量を段ごとに少しだけ大きくする (4 段)。
// 長さの比 (0.45 / 0.28) は変えない — 鈴のやわらかさ (速くしむ) は其のまま、
// 長くもしない (大きすぎる音・耳に痛い音側に回らない)。基音も其のまま
// (高さは表の ド・ミ・ソ)。箱・終わり・積み上がりは素の音色のまま (素朴)。
export const CHAIN_BELL = [
  [[1, 1, 1], [2.76, 0.22, 0.45], [5.4, 0.09, 0.28]], // 1 れんさ (基 — 素朴)
  [[1, 1, 1], [2.76, 0.25, 0.45], [5.4, 0.10, 0.28]], // 2 れんさ
  [[1, 1, 1], [2.76, 0.28, 0.45], [5.4, 0.12, 0.28]], // 3 れんさ
  [[1, 1, 1], [2.76, 0.32, 0.45], [5.4, 0.15, 0.28]], // 4 れんさ以上
];
// 箱のアルペジオの幅 (A03 4 周目): 1 音ずつ左右に交互 (うすい)。
export const BOX_PAN = 0.16;
// 打ちのばらつき (A03 4 周目): 1 打ごとに很小のデチューンと音量の随机。
// 同じ音が機械的に反復しない。上限は小さい (耳に痛い・大きすぎない側)。
export const HUMANIZE = { cents: 3, gain: 0.06 };

// 動かす・回す: 木をたたくような短い音 0.03 秒。
// 周波数を少し下げる (木をたたく「とっ」の落ち) — 一定のビープより木に近い。
export function moveSpec() { return { freq: 1150, freqTo: 860, dur: 0.03, gain: 0.22 }; }
// 着く: 低い「とん」0.06 秒。周波数が少し下がる (やわらかい着地)。
export function landSpec() { return { freq: 165, freqTo: 126, dur: 0.06, gain: 0.5 }; }

// 消える (れんさ): れんさが進むほど、音が高く豊かになる (RULES 9)。
// 1 れんさ: 鈴のような音 (ド) 0.25 秒 / 2 れんさ: 音が 1 つ上がる (ミ) /
// 3 れんさ: 2 音の和音 (ソ) 0.4 秒 / 4 れんさ以上: 3 音の和音 0.6 秒
// (3 れんさの和音より上 + 1 音上に乗る)・れんさごとに 1 音上がる
// (半音・12 音まで。それ以上は高くしすぎない)。
// sub: 3 れんさ以上の和音だけ、いちばん低い音の 1 オクターブしたに
// うすい基音 1 層を足す (和音の「豊かさ」— 表の音数 2 / 3 は変えない)。
// 厚みの梯子 (8 周目): 土台の音量比も段ごとに上がる (CHAIN_SUB_LADDER)。
// shimmer: 2 れんさ以上、各音の上にうすいオクターブ層 (豊かさの梯子・
// 厚みも段ごとに上がる — CHAIN_SHIMMER_LADDER)。
export function chainSpec(chain) {
  if (chain >= 4) {
    const k = 2 ** (Math.min(chain - 4, 12) / 12);
    return { notes: [SO, DO * 2, MI * 2].map(f => f * k), dur: 0.6, gain: 0.32, sub: CHAIN_SUB_LADDER[1],
      shimmer: CHAIN_SHIMMER_LADDER[2], roll: CHAIN_ROLL.trio, vib: CHAIN_VIB.trio,
      bloom: true, bell: 3, pan: [-CHAIN_PAN.trio, 0, CHAIN_PAN.trio],
      send: CHAIN_ROOM.send4, roomDelay: CHAIN_ROOM.delay, roomFb: CHAIN_ROOM.fb };
  }
  if (chain === 3) return { notes: [SO, DO * 2], dur: 0.4, gain: 0.32, sub: CHAIN_SUB_LADDER[0], bell: 2, // 2 音の和音 (ソ)
    shimmer: CHAIN_SHIMMER_LADDER[1], roll: CHAIN_ROLL.pair, vib: CHAIN_VIB.pair,
    pan: [-CHAIN_PAN.pair, CHAIN_PAN.pair],
    send: CHAIN_ROOM.send3, roomDelay: CHAIN_ROOM.delay3, roomFb: CHAIN_ROOM.fb3 };
  if (chain === 2) return { notes: [MI], dur: 0.25, gain: 0.34, bell: 1, // 1 つ上がる (ミ)
    shimmer: CHAIN_SHIMMER_LADDER[0], roll: 0, vib: 0, pan: [0], send: 0 };
  return { notes: [DO], dur: 0.25, gain: 0.34, bell: 0, roll: 0, vib: 0, pan: [0], send: 0 }; // 鈴 (ド) — shimmer なし (素朴)
}

// 箱の完成: 明るい 4 音 0.6 秒 (ド・ミ・ソ・ドのアルペジオ)。
// bell: true — 鈴の倍音で鳴らす (「明るい」を倍音の側でも出す)。
export function boxSpec() { return { notes: [DO, MI, SO, DO * 2], total: 0.6, gain: 0.28, bell: true }; }
// 積み上がり (段 9 以上): 1.5 秒ごとに小さい音。A11 2 周目: 段が高いほど
// 少しだけ高く・少しだけ大きく (どきどきが段ごとに強くなる)。小ささはそのまま。
export function stackSpec(level = 9) {
  const k = Math.max(0, Math.min(2, (level == null ? 9 : level) - 9));
  return { freq: 880 + 55 * k, dur: 0.09, gain: 0.1 + 0.015 * k, every: 1.5 };
}
// 積み上がりの上の倍音 (うすい 1 層 — 鈴と同じ「1 音の其中的なもの」)。
export const STACK_PARTIAL = 0.22;
// A11 3 周目 (どきどき): 心臓の 2 番目の音 — 主の音の 0.22 秒後ろに、
// より低い「どん」が 1 打。主の音より小さく (音量比 0.45・検査で守る)。
// 表の「1.5 秒ごとに小さい音」は 1 打のまま — 2 番目の音はそれの残り。
export const STACK_DUB = 0.22;      // 2 番目の音のずれ (秒)
export const STACK_DUB_GAIN = 0.45; // 2 番目の音の音量比 (主より小さい)
// 回 121 (A11 9 周目): 残るほど強く打つ — 音も fx.js のふちと同じ時計で強くなる。
// 1.5 秒の周期と表の「小さい音」は其のまま — 音量だけがゆっくり上がる
// (12 秒で上限 ×1.35)。fx.js の STACK_HEAT_MAX / STACK_HEAT_GAIN と同じ秒と比。
export const STACK_HEAT_MAX = 12;
export const STACK_HEAT_GAIN = 0.35;
// 終わり: 下がる 3 音 0.8 秒 (ソ・ミ・ド)。A03 3 周目: bell の倍音で鳴らす
// (ビープではなく鈴が下がる絵 — 表の音数と長さは変えない)。
export function overSpec() { return { notes: [SO, MI, DO], total: 0.8, gain: 0.28, bell: true }; }

export function createSound() {
  let ctx = null, master = null, filter = null, muted = false, stackT = 0, stackHeat = 0, lastBox = 0;
  let roomSend = null, roomDly = null, roomFb = null; // 響き (A03 5 周目)
  const stackEvery = stackSpec().every; // A10: 毎フレーム作らない (使い回す)
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);

  // 始めのキーかクリックの後だけ AudioContext を作る (RULES 9)。
  // A10 2 周目 (console のエラーを 0 に): 作りの途中で失敗しても
  // 半端な ctx / filter を残さず、例外も Promise 拒否も出さない。
  function ensure() {
    if (!ctx && AC) {
      try {
        const c = new AC();
        // 音 → 低域通過 (耳に痛い高い倍音を斬る) → マスター → 出力。
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = LOWPASS_HZ;
        f.Q.value = 0.7;
        // ソフトリミッタ: 重なる音の山をなめらかに押さえる (A03 3 周目)。
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = COMPRESSOR.threshold;
        comp.knee.value = COMPRESSOR.knee;
        comp.ratio.value = COMPRESSOR.ratio;
        comp.attack.value = COMPRESSOR.attack;
        comp.release.value = COMPRESSOR.release;
        const m = c.createGain();
        m.gain.value = MASTER_GAIN;
        f.connect(comp);
        comp.connect(m);
        m.connect(c.destination);
        // 響き (A03 5 周目): send → 遅延 → 低域通過 → フィードバック (輪) → リミッタ。
        // send のゲートは 0 (鳴らす和音の時だけ chain が值を置く為、
        // 動かない音は響かない)。響きは comp の前 — リミッタと M の両方が覆う。
        const send = c.createGain();
        send.gain.value = 0;
        const dly = c.createDelay(0.6);
        dly.delayTime.value = CHAIN_ROOM.delay;
        const rlp = c.createBiquadFilter();
        rlp.type = 'lowpass';
        rlp.frequency.value = CHAIN_ROOM.cut;
        rlp.Q.value = 0.7;
        const rfb = c.createGain();
        rfb.gain.value = CHAIN_ROOM.fb;
        send.connect(dly);
        dly.connect(rlp);
        rlp.connect(rfb);
        rfb.connect(dly);
        rlp.connect(comp);
        filter = f; master = m; ctx = c;
        roomSend = send; roomDly = dly; roomFb = rfb;
      } catch { ctx = null; filter = null; master = null; roomSend = null; roomDly = null; roomFb = null; }
    }
    // resume は Promise を返す為、拒否 (自動再生の決まり等) なら握りつぶす
    // (console の Uncaught (in promise) にならない為)。
    if (ctx && ctx.state === 'suspended') {
      try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* 無視 */ }
    }
  }

  // 1 音: 指数なめらかな立ち上がり・decay (クリックも耳に痛い倍音もなし)。
  // freqTo があると周波数が指数滑り込みで下がる (木をたたく音・とん)。
  // cents があると少しずらす (和音のぬくもり層用)。
  // pan があると左右に広げる (StereoPanner・無い環境では真ん中のまま)。
  // vib があると高さが很小的に揺れる (LFO → detune・10 周目 — 立ち上がりの
  // 後に CHAIN_VIB_IN で 深さに 達する: 打った瞬間は clean)。
  // 打ちのばらつき: 1 打ごとに很小のデチューンと音量の随机 (機械的反復なし)。
  function tone(freq, t0, dur, gain, type = 'sine', freqTo, cents = 0, pan = 0, wet = false, vib = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    const jc = (Math.random() - 0.5) * 2 * HUMANIZE.cents;
    const jg = 1 + (Math.random() - 0.5) * 2 * HUMANIZE.gain;
    if (cents + jc) o.detune.value = cents + jc;
    if (freqTo) o.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain * jg, t0 + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p); p.connect(filter);
    } else g.connect(filter);
    if (wet && roomSend) g.connect(roomSend); // 響きの側 (5 周目)
    // 揺れ (10 周目): LFO が detune を很小的に揺らす (深さは セント)。
    // 0 から 立ち上がる為、立ち上がりは clean のまま (揺れは 後から 入る)。
    if (vib > 0) {
      const lo = ctx.createOscillator(), lg = ctx.createGain();
      lo.type = 'sine';
      lo.frequency.value = CHAIN_VIB.rate;
      lg.gain.setValueAtTime(0, t0);
      lg.gain.linearRampToValueAtTime(vib, t0 + CHAIN_VIB_IN);
      lo.connect(lg); lg.connect(o.detune);
      lo.start(t0); lo.stop(t0 + dur + 0.05);
    }
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  // 鈴: 倍音のとおりに基音 + やわらかい倍音 (上の倍音ほど速くしむ)。
  // partials は其のまま BELL_PARTIALS (箱・終わり・積み上がり) — れんさの
  // 和音だけ CHAIN_BELL の段 (明るさの梯子・6 周目) を受け取る。
  function bell(freq, t0, dur, gain, cents = 0, pan = 0, wet = false, partials = BELL_PARTIALS, vib = 0) {
    for (const [mul, amp, len] of partials) {
      tone(freq * mul, t0, dur * len, gain * amp, 'sine', undefined, cents, pan, wet, vib);
    }
  }
  // muted や AudioContext 前なら鳴らさない (始めのキーかクリックの後だけ鳴らす)。
  function play(fn) {
    if (muted || !ctx) return;
    ensure();
    fn(ctx.currentTime + 0.01);
  }

  const api = {
    // 動かす・回す (← → ↑ X Z): 木をたたく音 (周波数が少し下がる)。
    move() { play(t => { const s = moveSpec(); tone(s.freq, t, s.dur, s.gain, 'triangle', s.freqTo); }); },
    // 着く: 低い「とん」(周波数が少し下がる)。
    land() { play(t => { const s = landSpec(); tone(s.freq, t, s.dur, s.gain, 'sine', s.freqTo); }); },
    // 消える (れんさが進むほど高く豊かに)。3 れんさ以上は和音のしたに
    // うすい基音 1 層 (sub) を足し、各音に +6 セントのうすい層 (ぬくもり) を
    // 足す (表の音数は変えない — 倍音と層は 1 音の其中的なもの)。
    chain(n) { play(t => {
      const s = chainSpec(n);
      // 響き (5 周目): この和音の send・遅れ・フィードバックを置く
      // (3 れんさ以上の和音だけ — 1・2 れんさは乾いたまま「素朴」)。
      const wet = !!(roomSend && s.send);
      if (wet) {
        try {
          roomSend.gain.setValueAtTime(s.send, t);
          roomDly.delayTime.setValueAtTime(s.roomDelay, t);
          roomFb.gain.setValueAtTime(s.roomFb, t);
        } catch { /* 無視 */ }
      }
      s.notes.forEach((f, i) => {
        const pan = s.pan ? s.pan[i] : 0;
        // 開き (9 周目): 和音の音は 1 音ずつ很小的なずれで開く (roll)。
        // 単音 (roll 0) は其のまま — 「素朴」は一斉で鳴る和音の無い音。
        const ti = t + i * (s.roll || 0);
        // 明るさの梯子 (6 周目): 鈴の自身の倍音も段ごとに明るく (長さは其のまま)。
        // 揺れ (10 周目): 和音の「声」(本体・ぬくもり・shimmer) は 很小的に
        // 揺れる — 土台 (sub) と きらは 其のまま (地は 揺れない)。
        const vib = s.vib || 0;
        bell(f, ti, s.dur, s.gain, 0, pan, wet, CHAIN_BELL[s.bell], vib);
        if (s.sub) bell(f, ti, s.dur, s.gain * CHORD_WARMTH, CHORD_WARMTH_CENTS, pan, wet, BELL_PARTIALS, vib);
        // 豊かさの梯子: 2 れんさ以上は上のオクターブにうすい層 (速くしむ)。
        // 厚みの梯子 (7 周目): 層の音量も段ごとに上がる (長さは其のまま)。
        // bloom (4 周目): 4 れんさ以上はさらに長く鳴る (長さは其のまま)。
        if (s.shimmer) tone(f * 2, ti, s.dur * (s.bloom ? CHAIN_BLOOM_DUR : CHAIN_SHIMMER_DUR),
          s.gain * s.shimmer, 'sine', undefined, 0, pan, wet, vib);
      });
      // sub 層は真ん中・和音の開きより先に着く (土台は最初に座り、和音が
      // その上で開く — 厚みの梯子 8 周目 其のまま)。揺れは 載せない (地は 揺れない)。
      if (s.sub) tone(s.notes[0] / 2, t, s.dur, s.gain * s.sub);
      // 3 れんさの「きら」(3 周目・4 周目で 2 打): 和音のあとに很小の上の音が
      // 右 → 左と 2 打 (うすく短く・表の音数は変えない)。
      if (s.sub) {
        const top = s.notes[s.notes.length - 1];
        tone(top * CHAIN_SPARK.mul, t + CHAIN_SPARK.delay, CHAIN_SPARK.dur,
          s.gain * CHAIN_SPARK.gain, 'sine', undefined, 0, CHAIN_SPARK.pan);
        tone(top * CHAIN_SPARK2.mul, t + CHAIN_SPARK2.delay, CHAIN_SPARK2.dur,
          s.gain * CHAIN_SPARK2.gain, 'sine', undefined, 0, CHAIN_SPARK2.pan);
      }
    }); },
    // 箱の完成: 箱が増えた時だけ明るい 4 音 (bell の倍音で)。減ったら (もう一度) 数え直す。
    boxIf(boxes) {
      if (boxes > lastBox) play(t => {
        const s = boxSpec(), d = s.total / s.notes.length;
        // 幅 (4 周目): 1 音ずつ左右に交互 (うすい) — アルペジオが揺れる。
        s.notes.forEach((f, i) => { const pan = (i % 2 ? BOX_PAN : -BOX_PAN);
          s.bell ? bell(f, t + i * d, d * 1.7, s.gain, 0, pan)
                 : tone(f, t + i * d, d * 1.7, s.gain, 'sine', undefined, 0, pan); });
      });
      lastBox = boxes;
    },
    // 積み上がり: 段 9 以上にお菓子がある間、1.5 秒ごとに小さい音。
    // 段ごとに少し高く・少し大きく (fx.js のふちの強さと同じ見方)。
    stackTick(dt, grid) {
      let lv = null;
      if (grid) for (let r = 11; r >= 9; r--) if (grid[r] && grid[r].some(Boolean)) { lv = r; break; } // A10 3 周目: クロージャを作らない
      if (lv == null) { stackT = 0; stackHeat = 0; return; } // 回 121: 下りたら熱も零る
      stackT += dt;
      stackHeat += dt; // 回 121: 熱は危険の長さと一緒に積む (fx.js と同じ時計)
      if (stackT >= stackEvery) {
        // 回 110 (A11 8 周目): はみ出しを次の拍へ残す (main.js の dasAcc と同じ型)。
        //前は stackT = 0 ではみ出しを捨て、1 拍ごとに最大 1 コマ遅れが
        // 溜まった (59.7 fps で 40 拍後 ~0.3 秒) — lub-dub が fx.js の脈動の
        // ピーク (1.5・3.0 秒…) からずれていく。引くだけで拍は 1.5 秒の格子に
        // 残り、絵の光と音が遊びのあいだずれない (dt は 0.05 に clamped ので
        // 1 回の引きで足りる)。表の 1.5 秒は其のまま。
        stackT -= stackEvery;
        play(t => {
          const s = stackSpec(lv);
          // 回 121: 残るほど強く打つ — 音量もふちと同じ時計で上がる (12 秒で上限)。
          const gk = 1 + STACK_HEAT_GAIN * Math.min(1, stackHeat / STACK_HEAT_MAX);
          tone(s.freq, t, s.dur, s.gain * gk);
          tone(s.freq * 2.76, t, s.dur * 0.45, s.gain * STACK_PARTIAL * gk);
          // 3 周目 (どきどき): 0.22 秒後ろに低い「どん」— 心臓の 2 番目の音。
          tone(s.freq * 0.5, t + STACK_DUB, s.dur * 0.8, s.gain * STACK_DUB_GAIN * gk);
        });
      }
    },
    // 終わり: 下がる 3 音 (bell の倍音で — ビープではなく鈴が下がる)。
    over() { play(t => { const s = overSpec(); const d = s.total / s.notes.length; s.notes.forEach((f, i) => s.bell ? bell(f, t + i * d, d * 1.8, s.gain) : tone(f, t + i * d, d * 1.8, s.gain)); }); },
    // M で消す: 鳴っている音もマスターのゲートを 0.06 秒で下げる
    // (パッと消えるとクリックノイズ・戻しもパッと鳴らない為)。
    toggleMute() {
      muted = !muted;
      if (master && ctx) {
        try {
          const t = ctx.currentTime;
          master.gain.cancelScheduledValues(t);
          master.gain.setValueAtTime(master.gain.value, t);
          master.gain.linearRampToValueAtTime(muted ? 0 : MASTER_GAIN, t + MUTE_RAMP);
        } catch { /* 無視 */ }
      }
      return muted;
    },
    isMuted() { return muted; },
  };

  if (typeof window !== 'undefined') {
    // M で音を消す (RULES 3)。どのキーよりも先に ensure する (最初のキーで鳴らせる)。
    window.addEventListener('keydown', e => {
      ensure();
      if (e.key === 'm' || e.key === 'M') { e.preventDefault(); api.toggleMute(); }
    });
    window.addEventListener('pointerdown', ensure);
  }
  return api;
}
