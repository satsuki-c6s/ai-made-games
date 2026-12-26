// 093f: 音の通り道 (graph)。js/audio.js の unlock() の中から分けた (1 file 400 行の決まり)。
// 中身は分ける前とまったく同じ:
//   master (音量 VOL) → compressor → destination。
//   残響 2 つ (庭の広がり conv/wet + 大音の残響 convBig/wetBig) は master の後ろ。
//   sfxIn (効果音) と musicIn (曲) は別の Gain (はじめは 1)。どちらも master につなぐ。
//     大きさは js/audio.js の setSfxVol / setMusicVol が変える (0〜10 → gain = v ÷ 7)。
//   M キーのフェードは master と wetBig の側 (js/audio.js の toggle)。
// convBig も返す: js/audio.js の mkBus が「大音の残響送り」に使う (BIGSEND の物だけ送る)。
export function buildGraph(ctx, VOL) {
  const master = ctx.createGain();
  master.gain.value = VOL;
  // 大群で何声も重なっても割れない様に、compressor を 1 本挟む (019 で調整)。
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.knee.value = 20;
  comp.ratio.value = 6;
  comp.attack.value = 0.004;
  comp.release.value = 0.16;
  master.connect(comp);
  comp.connect(ctx.destination);
  // 庭の広がり (A02 3 周目): 雑音の減衰で合成した残響をうすく掛ける。
  // 外の file は使わない。master の後なので M のフェードは両方に効く。
  if (ctx.createConvolver) {
    const irLen = Math.floor(ctx.sampleRate * 0.55);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < irLen; i++) {
        const t = i / irLen;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.8) * (i < 40 ? i / 40 : 1);
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.16;
    master.connect(conv);
    conv.connect(wet);
    wet.connect(comp);
  }
  // 大音の残響 (5 周目): より長くて暗い IR (減衰が急・頭のみフェードイン)。
  // 大事な音だけが送る。master の後ではないので M のフェードは wetBig 側で。
  let convBig = null;
  let wetBig = null;
  if (ctx.createConvolver) {
    const irLen = Math.floor(ctx.sampleRate * 1.5);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < irLen; i++) {
        const t = i / irLen;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.4) * (i < 60 ? i / 60 : 1);
      }
    }
    convBig = ctx.createConvolver();
    convBig.buffer = ir;
    wetBig = ctx.createGain();
    wetBig.gain.value = 0.5;
    convBig.connect(wetBig);
    wetBig.connect(comp);
  }
  // 効果音と曲の取り口 (093f): 別々の Gain。はじめは 1 (今と同じ大きさ)。
  const sfxIn = ctx.createGain();
  sfxIn.gain.value = 1;
  sfxIn.connect(master);
  const musicIn = ctx.createGain();
  musicIn.gain.value = 1;
  musicIn.connect(master);
  return { master, wetBig, convBig, sfxIn, musicIn };
}
