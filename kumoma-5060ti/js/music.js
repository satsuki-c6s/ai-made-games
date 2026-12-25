// 雲間の灯台 - 音楽 (WebAudio で作る。外部の音源・ファイルは使わない)
// I38: ステージごとの違う短い曲の繰り返し + ボスの曲 + タイトルの曲。効果音より小さく。
//
// 仕組み:
//   (1) main.js の frame() が毎フレーム updateMusic(phase, stage) を呼ぶ。
//       phase と stage から曲名を決め、変わった時だけ切り替える (古い曲は 0.6 秒でフェードアウト、
//       新しい曲は 0.8 秒でフェードイン)。同じ曲名なら何もしない (毎フレーム呼んでも安全)。
//   (2) 曲は「ステップ表」: 8分音符ステップ × 小節数。各層 (layer) は
//       [step, midi, durSteps, vel] の配列。lookahead スケジューラ (setInterval 100ms) が
//       0.45 秒先までノードを予約し、表の終わりで先頭へ戻る (短い曲の繰り返し)。
//       ステップの長さは 60/bpm/2 秒 (8分音符)。曲の長さは 14〜29 秒 (短い曲)。
//   (2b) 緊迫の段 (I38 2周目): 層に tense: 1 か 2 を付けられる。track.tense が
//       層の tense 以上 の時だけ鳴る (主の曲は再起動しないので、層が現れる・消えるだけ)。
//       ステージの曲: 1 = 途中の波から (柔らかい鼓動)、2 = 最後の波 (高い鈴のアクセント)。
//       ボスの曲: 2 = 暴走 (体力半分未満・外れの太鼓と 8分音符の帽子と 余分な半音のぶつかり)。
//       main.js の frame() が phase と wave (とボスの暴走) から段を渡す。
//       層の足し算だけで、曲の本体 (アルペジオ・旋律・足) は変えない。
//   (3) 音量: 全ての曲は musicBus (gain 0.22) → master (0.5) → コンプレッサー を通る。
//       音符の peak は ≤ 0.55 なので、実効音量は効果音 (peak 0.045〜0.42) より小さい。
//       音楽は声数の上限 (MAX_VOICES) の対象外 (効果音を詰まらせないため)。
//   (4) 曲は自作の音符の並び (和音進行からアルペジオ/ベース/メロディを生成 + 手書きの旋律)。
//       既存の曲に似せない。音色もその場で合成する (三角波の弾き /  sine の鈴 / ドローン /
//       ノイズの太鼓) で、既存の音源を真似ない。
//   (5) AudioContext が作れない環境 (getAudio() === null) では全て何もしない
//       (console のエラーも増やさない)。tab が非表示で interval が遅れても
//       resync (nextTime を now へ戻す) でつまずかない。
import { getAudio } from './audio.js';

export const MUSIC_LEVEL = 0.22; // musicBus の音量 (効果音より小さく)

// ---- 曲の材料 ----
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 和音進行からアルペジオを作る (小節ごと 8 ステップ・パターンは和音の音の index。
// index が和音の音数を超えたら 1 オクターブ上へ回る)
function arpNotes(chords, pattern, vel) {
  const notes = [];
  chords.forEach((chord, bar) => {
    for (let k = 0; k < 8; k++) {
      const pi = pattern[k % pattern.length];
      const m = chord[pi % chord.length] + 12 * Math.floor(pi / chord.length);
      notes.push([bar * 8 + k, m, 1, k % 4 === 0 ? vel * 1.2 : vel]);
    }
  });
  return notes;
}
// パッド: 小節ごとに和音の 3 音を長い音で (2 オシレーターのディチューン + ローパスは合成側)
function padNotes(chords, vel) {
  const notes = [];
  chords.forEach((ch, bar) => {
    for (let i = 0; i < 3; i++) notes.push([bar * 8, ch[i % ch.length], 8, vel * (i === 0 ? 1 : 0.72)]);
  });
  return notes;
}
// ベース: 小節の頭と裏拍 (root + 5度)
function bassNotes(roots, vel) {
  const notes = [];
  roots.forEach((r, bar) => {
    notes.push([bar * 8, r[0], 4, vel]);
    if (r[1] !== undefined) notes.push([bar * 8 + 4, r[1], 3, vel * 0.8]);
  });
  return notes;
}
// ベースの裏拍のみ (ステージ 2 の轻い揺れ)
function bassOffbeat(roots, vel) {
  const notes = [];
  roots.forEach((r, bar) => {
    notes.push([bar * 8 + 2, r, 1.6, vel]);
    notes.push([bar * 8 + 6, r + 7, 1.6, vel * 0.7]);
  });
  return notes;
}
// 太鼓と帽子の並び (drum は midi を使わない)
function kicks(bars, steps, vel) {
  const notes = [];
  for (let bar = 0; bar < bars; bar++) for (const s of steps) notes.push([bar * 8 + s, 0, 1, vel]);
  return notes;
}

// 和音 (midi)。アルペジオ用は低め、タイトル用は高め。
const ARP = {
  D: [50, 57, 62, 66, 69], Bm: [47, 54, 59, 62, 66], G: [43, 50, 55, 59, 62], A: [45, 52, 57, 61, 64],
  Em: [40, 47, 52, 55, 59], C: [36, 43, 48, 52, 55],
};
const ARP_HI = {
  D: [57, 62, 66, 69], Bm: [54, 59, 62, 66], G: [50, 55, 59, 62], A: [52, 57, 61, 64],
};

// ボスのオスティナート: 低い E の 8分音符の足。4 小節と 8 小節の終わりに半音の上がり。
function ostinato() {
  const notes = [];
  for (let bar = 0; bar < 8; bar++) {
    for (let k = 0; k < 8; k++) {
      let m = 40; // E2
      if (bar === 3 && k >= 6) m = 41 + (k - 6);
      if (bar === 7 && k >= 4) m = 40 + (k - 4);
      notes.push([bar * 8 + k, m, 0.9, k % 4 === 0 ? 0.5 : 0.34]);
    }
  }
  return notes;
}

// ---- 曲 (全部で 5 つ: タイトル / ステージ 1〜3 / ボス) ----
// どれも 14〜29 秒の短い繰り返し。stage1 は夜明け (D の明るく静かなアルペジオ)、
// stage2 は昼の終わり (G の轻い裏拍ベース + 帽子)、stage3 は宵 (E のドローン + 疎らな鈴 + 低いいびき)、
// boss は低い E の足 + 太鼓 + 半音のぶつかり (stab)。タイトルは遅い鈴のアルペジオ + パッド。
// 2周目: タイトルを 4 小節 → 8 小節 (A/B の 2 段。後半は旋律と高いきらめきが加わる) に伸ばし、
// ステージの曲とボスの曲に緊迫の層 (tense) を足した (上の (2b) 参照)。
export const SONGS = {
  title: {
    bpm: 66, bars: 8,
    layers: [
      { inst: 'pad', notes: padNotes([[50, 57, 62], [47, 54, 59], [43, 50, 55], [45, 52, 57], [50, 57, 62], [47, 54, 59], [43, 50, 55], [45, 52, 57]], 0.26) },
      { inst: 'bell', notes: arpNotes([ARP_HI.D, ARP_HI.Bm, ARP_HI.G, ARP_HI.A, ARP_HI.D, ARP_HI.Bm, ARP_HI.G, ARP_HI.A], [0, 1, 2, 3, 4, 3, 2, 1], 0.32) },
      { inst: 'bass', notes: bassNotes([[38, 45], [35, 42], [43, 50], [45, 52], [38, 45], [35, 42], [43, 50], [45, 52]], 0.38) },
      // A の旋律 (Bm の F#5 → G の D5 → A の C#5/B4)
      { inst: 'bell', notes: [[10, 78, 3, 0.4], [18, 74, 3, 0.38], [26, 73, 2, 0.4], [30, 71, 2, 0.36]] },
      // B の旋律 (D の A5 → Bm の F#5 → G の D5/B4 → A の C#5。A と違う並び)
      { inst: 'bell', notes: [[42, 81, 3, 0.42], [46, 78, 2, 0.4], [50, 74, 3, 0.42], [54, 71, 2, 0.38], [58, 73, 4, 0.42]] },
      // B の高いきらめき (疎らで很小的な鈴)
      { inst: 'bell', notes: [[36, 90, 2, 0.16], [60, 86, 2, 0.16]] },
    ],
  },
  stage1: {
    bpm: 92, bars: 8,
    layers: [
      { inst: 'pluck', notes: arpNotes([ARP.D, ARP.Bm, ARP.G, ARP.A, ARP.D, ARP.Bm, ARP.G, ARP.A], [0, 1, 2, 3, 4, 3, 2, 1], 0.36) },
      { inst: 'bass', notes: bassNotes([[38, 45], [35, 42], [43, 50], [45, 52], [38, 45], [35, 42], [43, 50], [45, 52]], 0.36) },
      // 2 コ目の旋律 (D5 → Bm の F#5 → G の A5 → A の E5/D5)
      { inst: 'bell', notes: [[34, 74, 3, 0.46], [42, 78, 2, 0.42], [46, 81, 4, 0.46], [54, 76, 3, 0.42], [58, 74, 4, 0.44]] },
      // 緊迫 1 (途中の波から): 柔らかい鼓動 (很小声の太鼓)
      { inst: 'kick', notes: kicks(8, [0, 4], 0.12), tense: 1 },
      // 緊迫 2 (最後の波): 高い鈴のアクセント (Bm の D6 と G の A5)
      { inst: 'bell', notes: [[22, 86, 2, 0.24], [54, 81, 2, 0.26]], tense: 2 },
    ],
  },
  stage2: {
    bpm: 108, bars: 8,
    layers: [
      { inst: 'pluck', notes: arpNotes([ARP.G, ARP.Em, ARP.C, [38, 45, 50, 54, 57], ARP.G, ARP.Em, ARP.C, [38, 45, 50, 54, 57]], [0, 1, 2, 3, 4, 3, 2, 1], 0.4) },
      { inst: 'bass', notes: bassOffbeat([43, 40, 36, 38, 43, 40, 36, 38], 0.4) },
      { inst: 'hat', notes: kicks(8, [2, 6], 0.08) },
      // 2 コ目の旋律 (G5 → Em の E5 → C の D5 → D の B4/G5)
      { inst: 'bell', notes: [[34, 79, 2, 0.46], [38, 76, 2, 0.42], [42, 74, 3, 0.46], [50, 71, 2, 0.42], [54, 79, 4, 0.46]] },
      // 緊迫 1 (途中の波から): 裏拍の太鼓 (帽子と並んだ軽い足)
      { inst: 'kick', notes: kicks(8, [0, 4], 0.13), tense: 1 },
      // 緊迫 2 (最後の波): 鈴のアクセント (D の F#5 と D の A5)
      { inst: 'bell', notes: [[30, 78, 2, 0.24], [62, 81, 2, 0.24]], tense: 2 },
    ],
  },
  stage3: {
    bpm: 84, bars: 8,
    layers: [
      // 低い E のドローン (曲全体を 1 音で包む)
      { inst: 'bass', notes: [[0, 40, 64, 0.3]] },
      // 2 小節ごとのパッド (Em → C → Am → B)
      { inst: 'pad', notes: padNotes([[52, 55, 59], [52, 55, 59], [48, 52, 55], [48, 52, 55], [45, 48, 52], [45, 48, 52], [47, 51, 54], [47, 51, 54]], 0.2) },
      // 疎らな鈴の旋律 (宵の静けさ)
      { inst: 'bell', notes: [[4, 64, 4, 0.46], [12, 67, 3, 0.4], [20, 72, 4, 0.46], [28, 71, 5, 0.4], [36, 69, 4, 0.46], [44, 67, 3, 0.4], [52, 71, 4, 0.46], [60, 75, 4, 0.42]] },
      // 低いいびき (小節の頭と裏拍・很小的な太鼓)
      { inst: 'kick', notes: kicks(8, [0, 4], 0.14) },
      // 緊迫 1 (途中の波から): 埋めのいびき (既にあるいびき の間を埋める)
      { inst: 'kick', notes: kicks(8, [2, 6], 0.12), tense: 1 },
      // 緊迫 2 (最後の波): 低い stab のぶつかり (Em の E3 と B の D#3 が交互に暗く鳴る)
      { inst: 'stab', notes: [[0, 52, 2, 0.18], [24, 51, 2, 0.16], [32, 52, 2, 0.18], [56, 51, 2, 0.16]], tense: 2 },
    ],
  },
  boss: {
    bpm: 132, bars: 8,
    layers: [
      { inst: 'bass', notes: ostinato() },
      { inst: 'kick', notes: kicks(8, [0, 4], 0.34) },
      { inst: 'hat', notes: kicks(8, [2, 6], 0.09) },
      // 半音のぶつかり (4 小節目と 8 小節目の頭: E に対する Eb/D)
      { inst: 'stab', notes: [[24, 51, 2, 0.32], [24, 57, 2, 0.26], [56, 50, 2, 0.32], [56, 56, 2, 0.26]] },
      // 暴走 (tense 2 = 体力半分未満): 外れの太鼓 + 8分音符の帽子 + 余分な半音のぶつかり
      { inst: 'kick', notes: kicks(8, [2, 6], 0.2), tense: 2 },
      { inst: 'hat', notes: kicks(8, [0, 1, 2, 3, 4, 5, 6, 7], 0.05), tense: 2 },
      { inst: 'stab', notes: [[8, 51, 1, 0.22], [40, 51, 1, 0.22]], tense: 2 },
    ],
  },
};

// ---- 状態 ----
let bus = null;   // musicBus (master につながる gain)。最初に曲が鳴る時に作る。
let cur = null;   // 鳴っている曲 { name, song, gain, timer, step, nextTime, stepDur, total }
let wantName = null; // 鳴らしたい曲 (同じなら切り替えない)
let noiseBuf = null;

// ノイズバッファ (太鼓・帽子の材料)。music 用に 1 度だけ作る。
function noiseFor(a) {
  if (!noiseBuf) {
    const n = Math.floor(a.ctx.sampleRate * 0.5);
    noiseBuf = a.ctx.createBuffer(1, n, a.ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

// ---- 合成 (全て musicBus へ。peak は ≤ 0.55) ----
function pluck(a, dest, t, f, dur, vel) {
  const o = a.ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = f;
  const g = a.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
}
function bell(a, dest, t, f, dur, vel) {
  const o = a.ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = f;
  const g = a.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
  // 高い倍音 (鈴のきらめき・很小声)
  const o2 = a.ctx.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = f * 2.01;
  const g2 = a.ctx.createGain();
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(vel * 0.22, t + 0.01);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.6);
  o2.connect(g2); g2.connect(dest);
  o2.start(t); o2.stop(t + dur + 0.05);
}
function bassNote(a, dest, t, f, dur, vel) {
  const o = a.ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = f;
  const g = a.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
}
function padNote(a, dest, t, f, dur, vel) {
  const g = a.ctx.createGain();
  const lp = a.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 850;
  lp.Q.value = 0.6;
  const atk = Math.min(0.4, dur * 0.35);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  lp.connect(g); g.connect(dest);
  for (const det of [1, 1.006]) { // わずかにディチューンした 2 本のこさぎ
    const o = a.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f * det;
    o.connect(lp);
    o.start(t); o.stop(t + dur + 0.05);
  }
}
function stab(a, dest, t, f, dur, vel) {
  const o = a.ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = f;
  const g = a.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
}
function kick(a, dest, t, vel) {
  const s = a.ctx.createBufferSource();
  s.buffer = noiseFor(a);
  s.loop = true;
  const f = a.ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(260, t);
  f.frequency.exponentialRampToValueAtTime(65, t + 0.14);
  const g = a.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 0.3); s.stop(t + 0.2);
}
function hat(a, dest, t, vel) {
  const s = a.ctx.createBufferSource();
  s.buffer = noiseFor(a);
  s.loop = true;
  const f = a.ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 6500;
  const g = a.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 0.3); s.stop(t + 0.06);
}

const SYNTH = { pluck, bell, bass: bassNote, pad: padNote, stab, kick, hat };

// ---- スケジューラ ----
// 曲の層を step ごとの配列に prepared する (毎フレームの探索をなくす)。
function prepSong(song) {
  if (song.prep) return song.prep;
  const total = song.bars * 8;
  song.prep = song.layers.map((l) => {
    const byStep = new Array(total);
    for (const n of l.notes) {
      const s = ((n[0] % total) + total) % total;
      (byStep[s] || (byStep[s] = [])).push(n);
    }
    return { inst: l.inst, byStep, tense: l.tense || 0 };
  });
  return song.prep;
}

function scheduleStep(a, track, step, t) {
  const prep = prepSong(track.song);
  const sd = track.stepDur;
  for (const layer of prep) {
    if (layer.tense > track.tense) continue; // 緊迫の層は段が足りない時鳴らさない
    const notes = layer.byStep[step];
    if (!notes) continue;
    const synth = SYNTH[layer.inst];
    if (!synth) continue;
    for (const n of notes) {
      try { synth(a, track.gain, t, mtof(n[1]), n[2] * sd * 0.92, n[3]); } catch (e) { /* 無音で続行 */ }
    }
  }
}

function tick(a, track) {
  const ctx = a.ctx;
  if (ctx.state !== 'running') {
    if (ctx.resume) ctx.resume();
    return; // 止まっている間は何も予約しない (resume 後に resync される)
  }
  const now = ctx.currentTime;
  if (track.nextTime < now - 0.25) track.nextTime = now + 0.05; // resync (tab 切り替えなど)
  try {
    while (track.nextTime < now + 0.45) {
      scheduleStep(a, track, track.step, track.nextTime);
      track.step = (track.step + 1) % track.total; // 表の終わりで先頭へ (短い曲の繰り返し)
      track.nextTime += track.stepDur;
    }
  } catch (e) { /* 無音で続行 */ }
}

function setSong(a, name, tense) {
  if (name === wantName) return;
  wantName = name;
  // 古い曲: タイマーを止めて 0.6 秒でフェードアウト (予約済みの音は gain ごと静かになる)
  if (cur) {
    const old = cur;
    cur = null;
    clearInterval(old.timer);
    try {
      const t = a.ctx.currentTime;
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setValueAtTime(Math.max(0.0001, old.gain.gain.value || 0.0001), t);
      old.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    } catch (e) { /* 無音で続行 */ }
  }
  if (!name) return; // 曲なし (勝ち/負けの後は効果音だけ)
  const song = SONGS[name];
  if (!song) return;
  try {
    if (!bus) {
      bus = a.ctx.createGain();
      bus.gain.value = MUSIC_LEVEL; // 効果音より小さく (master 0.5 のさらに下)
      bus.connect(a.master);
    }
    const gain = a.ctx.createGain();
    gain.gain.value = 0.0001;
    gain.connect(bus);
    const t = a.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(1, t + 0.8); // フェードイン
    const track = {
      name, song, gain,
      tense: (tense | 0), // 緊迫の段 (I38 2周目)。同じ曲の間に変えても再起動しない
      step: 0,
      nextTime: t + 0.12,
      stepDur: 30 / song.bpm, // 8分音符 = 60/bpm/2
      total: song.bars * 8,
      timer: 0,
    };
    track.timer = setInterval(() => tick(a, track), 100);
    cur = track;
  } catch (e) { /* 音が鳴れなくても遊びは続ける */ }
}

// ---- 外から呼ぶ口 ----
// phase と stage から曲を決める。frame() から毎フレーム呼ぶ (同じ曲名なら何もしない)。
// tense (0/1/2) は緊迫の段 (I38 2周目): ステージの曲は途中の波で 1・最後の波で 2、
// ボスの曲は暴走 (体力半分未満) で 2。段が変わっても曲は再起動しない (層の出し入れだけ)。
export function updateMusic(phase, stage, tense) {
  const a = getAudio();
  if (!a) return; // 音が作れていない環境では何もしない
  let name = null;
  if (phase === 'title') name = 'title';
  else if (phase === 'boss') name = 'boss';
  else if (phase === 'victory' || phase === 'gameOver') name = null; // 効果音 (勝ち/負け) の後に静けさ
  else if (phase === 'intro' || phase === 'build' || phase === 'wave' || phase === 'stageClear' || phase === 'paused') {
    const s = Math.min(3, Math.max(1, stage | 0));
    name = 'stage' + s;
  }
  if (name === wantName) {
    if (cur) cur.tense = tense | 0; // 同じ曲の間は緊迫の段だけ更新 (タイマーは触らない)
    return;
  }
  setSong(a, name, tense);
}