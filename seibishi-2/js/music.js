// 曲 (018)。WebAudio の合成だけで作る曲。外の file は使わない。
// createMusic(ctx, out) → { update(now, info), setMuted(b), setDuck(k), stop() }
//   info = { screen: 'title'|'play'|'choice'|'win'|'lose', time, boss, stage }
//   update は毎コマ呼ぶ。ctx.currentTime より 0.16 秒先までのこまを予約する。
//   同じこまを 2 回予約しない。時間が飛んだら今のこまから始め直す。
// 重なり (time の秒で足していく。増える時は 1 小節かけて音量を上げる):
//   0. はじめから: 軽い木琴 (019。こま 0,3,6,10,12 でその小節の和音を 12 高く。150 秒から半分)
//   1. はじめから: たいこ (0,8)・しゃらしゃら (2,6,10,14)・かね (4,12)・低い音
//   2. 60 秒から: 和音の裏打ち (2,6,10,14)・しゃらしゃらを 16 こま全部に (弱く)
//   3. 150 秒から: 主の節
//   4. 240 秒から: 細かい節 (和音の音を 1 こまずつ・12 高く)・たいこを 0,4,8,12 に
//   5. 大物の間: 大物の和音・低い音・速さ 150・たいこ 0,3,6,8,11,14・低い音 1.4 倍
// 始めの画面: 低い音なし・主の節をオルゴールで・100 拍。3 択: lowpass 700・音量 60%。
// 勝ち: 上がるファンファーレの後、始めの画面の曲。負け: 下がる 4 音の後、止まる。
// 022b: 大きさが時刻で変わる数を掛ける (始めの画面 1.5・0〜60 秒 3.0・60〜150 秒 1.9・
//   150 秒から 1.6)。変わり目は 8 秒かけてなめらかに (gain の linearRampToValueAtTime)。
//   3 択の 60%・setDuck・「音: 切」は、この数を掛けた後の音量に効く。
// 045: 場所ごとに曲を変える。info.stage (今の場所の id) で SONGS から選ぶ
//   (表に無い id は yard)。場所が変わったら、次の小節の頭から新しい曲にする。
//   港 (port) は手風琴の和音と船の鐘 (js/music-port.js)。重なり (60/150/240 秒・
//   大物) と始めの画面 (選んだ場所の曲の節をオルゴールで) の決まりは庭と同じ。
// 072: 部品倉庫 (soko) と発電所の屋上 (okujo) を同じ作りで足した
//   (音色は js/music-soko.js / js/music-okujo.js。まわりの音は js/music-amb.js)。
import {
  SONGS, TITLE_BPM, LOOP_TICKS, BASS_TICKS, BASS_OCTAVE_TICKS,
} from './songdata.js';
import { makePortInstruments } from './music-port.js';
import { makeMarchTaiko } from './music-taiko.js';   // 041 → 072: 400 行の決まりで分けた
import { makeSokoInstruments } from './music-soko.js';   // 072: 部品倉庫の音色
import { makeOkujoInstruments } from './music-okujo.js';   // 072: 発電所の屋上の音色
import { createStageAmbient } from './music-amb.js';   // 072: soko/okujo のまわりの音
import { makeEndSounds } from './music-end.js';

const LOOKAHEAD = 0.16;   // 予約する先 (秒)
const JUMP = 0.5;         // このより時間が飛んだら今のこまからやり直す
const VOL = 0.55;         // 全体の音量 (019: 録音で小さすぎたと測れたので上げた)
// 022b: 時刻で変わる大きさの倍数 (録音の平均が小さすぎたと測れたので掛ける)。
function volMult(screen, time) {
  if (screen === 'title') return 1.5;
  const t = time || 0;
  return t < 60 ? 3.0 : t < 150 ? 1.9 : 1.6;
}
const XYLO_TICKS = [0, 3, 6, 10, 12];   // 軽い木琴のこま (019)
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// 045: 場所の id から曲の表を選ぶ (表に無い id は yard)。
function songFor(id) { return SONGS[id] || SONGS.yard; }
function melMap(s) {
  const m = new Map();
  for (const [t, p, d] of s.melody) m.set(t, { p, d });
  return m;
}

export function createMusic(ctx, out) {
  // 繋ぎ: 楽器 → mix → (3 択の lowpass) → duck → 音量 → out
  const mix = ctx.createGain(); mix.gain.value = 1;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000;
  const duck = ctx.createGain(); duck.gain.value = 1;
  const vol = ctx.createGain(); vol.gain.value = VOL;
  mix.connect(lp); lp.connect(duck); duck.connect(vol); vol.connect(out);

  // しゃらしゃら用の雑音 (0.2 秒)。
  const noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  // 045: 今の曲と、主の節の引き先 (こま → 音)。場所が変わったら小節の頭で差し替える。
  let songId = 'yard';
  let song = songFor(songId);
  let mel = melMap(song);
  let pendingSong = null;    // 次の小節の頭に切り替える曲の id

  let mode = 'title';        // 'title' | 'play' | 'stopped'
  let prevScreen = null;
  let muted = false;
  let started = false;
  let boss = false;
  let choice = false;
  let anchorCtx = 0;         // こま 0 (anchorTick) の ctx 時刻
  let anchorTick = 0;
  let nextTick = 0;          // 予約済みの次のこま (同じこまを 2 回予約しない)
  let lastNow = -1;

  // 022b: 大きさ。vol = VOL × curMult (3 択なら 60%・止めなら 0)。
  let curMult = 1;
  let volReady = false;   // 初回の大きさは掛け算で即決 (なめらかさの ramps の対象外)
  function targetGain() { return muted ? 0 : VOL * curMult * (choice ? 0.6 : 1); }
  function rampGain(to, dur) {
    const t = ctx.currentTime;
    vol.gain.cancelScheduledValues(t);
    vol.gain.setValueAtTime(vol.gain.value, t);
    vol.gain.linearRampToValueAtTime(to, t + dur);
  }

  // --- 楽器 (どれも短く、軽い音) ---
  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  }
  // 低い音: triangle + lowpass 600。同じ高さの 1 オクターブ上の square
  // (lowpass 900・0.10) を重ねる (019: 小さなスピーカーにも聞こえる様に)。
  function bassNote(t, m, mul) {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    const g = ctx.createGain();
    env(g, t, 0.012, 0.24 * mul, 0.24);
    o.connect(f); f.connect(g); g.connect(mix);
    o.start(t); o.stop(t + 0.3);
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = hz(m + 12);
    const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 900;
    const g2 = ctx.createGain();
    env(g2, t, 0.012, 0.10 * mul, 0.24);
    o2.connect(f2); f2.connect(g2); g2.connect(mix);
    o2.start(t); o2.stop(t + 0.3);
  }
  // 和音: sawtooth 2 本を少しずらして lowpass 2600・短く切る。
  function chordHit(t, notes, mul) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
    const g = ctx.createGain();
    env(g, t, 0.006, 0.17 * mul, 0.16);
    f.connect(g); g.connect(mix);
    for (const m of notes) {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.value = hz(m); o.detune.value = det;
        o.connect(f); o.start(t); o.stop(t + 0.19);
      }
    }
  }
  // 主の節: square + lowpass 3600・軽いふるえ (5.5Hz)。
  // 同じ節を 1 オクターブ下の triangle (0.12) で重ねる (019)。
  function melodyNote(t, m, durSec) {
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz(m);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5;
    const lg = ctx.createGain(); lg.gain.value = hz(m) * 0.006;
    lfo.connect(lg); lg.connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3600;
    const g = ctx.createGain();
    env(g, t, 0.01, 0.34, durSec);
    const g2 = ctx.createGain();
    env(g2, t, 0.01, 0.12, durSec);
    o.connect(f); f.connect(g); f.connect(g2); g.connect(mix); g2.connect(mix);
    o.start(t); o.stop(t + durSec + 0.05);
    lfo.start(t); lfo.stop(t + durSec + 0.05);
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = hz(m - 12);
    o2.connect(f); o2.start(t); o2.stop(t + durSec + 0.05);
  }
  // たいこ: sine 120→45Hz。
  function drum(t) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.1);
    const g = ctx.createGain();
    env(g, t, 0.004, 0.30, 0.14);
    o.connect(g); g.connect(mix);
    o.start(t); o.stop(t + 0.18);
    // 始めの 0.012 秒に 1,800Hz の短い「カチッ」(019: 小さなスピーカーにも鳴りが分かる)。
    const c = ctx.createOscillator(); c.type = 'square'; c.frequency.value = 1800;
    const cg = ctx.createGain();
    env(cg, t, 0.001, 0.10, 0.012);
    c.connect(cg); cg.connect(mix);
    c.start(t); c.stop(t + 0.03);
  }
  // かね (工場らしい音): square 1050Hz と 1580Hz を 0.05 秒。
  function bell(t) {
    const g = ctx.createGain();
    env(g, t, 0.003, 0.12, 0.05);
    g.connect(mix);
    for (const f0 of [1050, 1580]) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f0;
      o.connect(g); o.start(t); o.stop(t + 0.07);
    }
  }
  // しゃらしゃら: 雑音 highpass 7000・0.03 秒。
  function shaker(t, v) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = ctx.createGain();
    env(g, t, 0.002, 0.13 * v, 0.03);
    src.connect(f); f.connect(g); g.connect(mix);
    src.start(t); src.stop(t + 0.05);
  }
  // 細かい節 (アルペジオ): triangle。
  function arpNote(t, m) {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m);
    const g = ctx.createGain();
    env(g, t, 0.004, 0.20, 0.09);
    o.connect(g); g.connect(mix);
    o.start(t); o.stop(t + 0.12);
  }
  // オルゴール (始めの画面): sine + 3 倍の高さの弱い sine・余韻 0.6 秒。
  function musicBox(t, m) {
    const f0 = hz(m);
    const g1 = ctx.createGain(); env(g1, t, 0.004, 0.62, 0.6); g1.connect(mix);
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = f0;
    o1.connect(g1); o1.start(t); o1.stop(t + 0.65);
    const g2 = ctx.createGain(); env(g2, t, 0.004, 0.20, 0.3); g2.connect(mix);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f0 * 3;
    o2.connect(g2); o2.start(t); o2.stop(t + 0.35);
  }
  // 軽い木琴 (019): triangle + 3 倍の高さの sine・余韻 0.18 秒。
  function xyloNote(t, m, peak) {
    const f0 = hz(m);
    const g = ctx.createGain(); env(g, t, 0.003, peak, 0.18); g.connect(mix);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f0;
    o.connect(g); o.start(t); o.stop(t + 0.22);
    const g2 = ctx.createGain(); env(g2, t, 0.003, peak * 0.4, 0.18); g2.connect(mix);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f0 * 3;
    o2.connect(g2); o2.start(t); o2.stop(t + 0.22);
  }
  // 041: 小太鼓「タンタカタン」(大行進の間だけ。js/music-taiko.js に分けた)。
  const marchI = makeMarchTaiko(ctx, mix, env, noiseBuf);
  // 港だけの音色 (045): 手風琴の和音と船の鐘 (js/music-port.js)。
  const port = makePortInstruments(ctx, mix, env, hz);
  // 072: 部品倉庫と発電所の屋上の音色と、まわりの音。
  const sokoI = makeSokoInstruments(ctx, mix, env, hz, noiseBuf);
  const okujoI = makeOkujoInstruments(ctx, mix, env, hz);
  const stageAmb = createStageAmbient(ctx, out);
  // 勝ち・負けの付け音 (js/music-end.js に分けた)。
  const endS = makeEndSounds(ctx, mix, env, hz);

  // --- こまごとの鳴らし方 ---
  function scheduleTick(tick, t, info) {
    const loop = ((tick % LOOP_TICKS) + LOOP_TICKS) % LOOP_TICKS;
    const bar = (loop / 16) | 0;
    const sub = loop % 16;
    if (mode === 'title') {
      const n = mel.get(loop);
      if (n) musicBox(t, n.p);
      return;
    }
    const chords = boss ? song.bossChords : song.chords;
    const bassN = boss ? song.bossBass : song.bass;
    const isPort = song.timbre === 'port';
    const isSoko = song.timbre === 'soko';
    const isOkujo = song.timbre === 'okujo';
    const time = info.time || 0;
    const L2 = time >= 60, L3 = time >= 150, L4 = time >= 240;
    // 軽い木琴 (019): 0 秒から。その小節の和音の音を順に (12 高く)。
    // 150 秒からは半分の大きさ (主の節に邪魔をしない)。
    const xi = XYLO_TICKS.indexOf(sub);
    if (xi >= 0) xyloNote(t, chords[bar][xi % 3] + 12, time >= 150 ? 0.08 : 0.16);
    // たいこ
    const drumTicks = boss ? [0, 3, 6, 8, 11, 14] : (L4 ? [0, 4, 8, 12] : [0, 8]);
    if (drumTicks.indexOf(sub) >= 0) drum(t);
    // 041: 大行進の間は、小太鼓「タンタカタン」を曲の速さに合わせて重ねる。
    if (info.march) {
      if (sub === 0 || sub === 6 || sub === 8 || sub === 14) marchI.tan(t);
      else if (sub === 3 || sub === 11) marchI.ka(t);
    }
    // しゃらしゃら (60 秒からは 16 こま全部に。強いのは元の 4 か所)
    if (sub === 2 || sub === 6 || sub === 10 || sub === 14) shaker(t, 1);
    else if (L2) shaker(t, 0.45);
    // かね (港は船の鐘に替わる。4 小節に 1 回)
    if (isPort) {
      if (sub === 0 && (bar === 0 || bar === 4)) port.shipBell(t);
    } else if (sub === 4 || sub === 12) bell(t);
    // 072: 部品倉庫の時計の「ち・か・ち・か」と、発電所の屋上の下りるきらきら
    //   (4 小節に 1 回)。間隔は曲の速さに合わせる。
    if (isSoko && sub === 0 && (bar === 0 || bar === 4)) {
      sokoI.clockTick(t, 60 / (boss ? song.bossBpm : song.bpm) / 2);
    }
    if (isOkujo && sub === 0 && (bar === 0 || bar === 4)) okujoI.sparkles(t);
    // 低い音 (大物は 1.4 倍)
    if (BASS_TICKS.indexOf(sub) >= 0) {
      let m = bassN[bar];
      if (BASS_OCTAVE_TICKS.indexOf(sub) >= 0) m += 12;
      bassNote(t, m, boss ? 1.4 : 1);
    }
    // 和音の裏打ち (60 秒から・大物の間は常時)。港は手風琴。
    if ((L2 || boss) && (sub === 2 || sub === 6 || sub === 10 || sub === 14)) {
      if (isPort) port.accordionHit(t, chords[bar], 1);
      // 072: soko は 1・3 拍目の裏の短い「ちゃ」、okujo はやわらかいのばした音。
      else if (isSoko) { if (sub === 2 || sub === 10) sokoI.chordCha(t, chords[bar], 1); }
      else if (isOkujo) okujoI.chordPad(t, chords[bar], 1);
      else chordHit(t, chords[bar], 1);
    }
    // 主の節 (150 秒から)
    if (L3) {
      const n = mel.get(loop);
      if (n) {
        const dSec = n.d * (60 / (boss ? song.bossBpm : song.bpm) / 4) * 0.95;
        // 072: soko は木琴・okujo は笛 (庭と港は前と同じ)。
        if (isSoko) sokoI.melodyNote(t, n.p);
        else if (isOkujo) okujoI.melodyNote(t, n.p, dSec);
        else melodyNote(t, n.p, dSec);
      }
    }
    // 細かい節 (240 秒から): 和音の音を 1 こまずつ・12 高く
    if (L4 && sub % 2 === 0) {
      const c = chords[bar];
      arpNote(t, c[(sub / 2) % 3] + 12);
    }
  }

  function setMode(m, atCtx) {
    mode = m; anchorCtx = atCtx; anchorTick = 0; nextTick = 0;
  }
  // 3 択: 全部に lowpass 700・音量 60% (0.15 秒で変わる)。60% は掛けた後の音量に効く。
  function applyChoice(on) {
    choice = on;
    const t = ctx.currentTime;
    lp.frequency.cancelScheduledValues(t);
    lp.frequency.setValueAtTime(lp.frequency.value, t);
    lp.frequency.linearRampToValueAtTime(on ? 700 : 20000, t + 0.15);
    rampGain(targetGain(), 0.15);
  }

  function update(now, info) {
    // 022b: 大きさの倍数が時刻や画面で変わったら 8 秒かけて変える。
    const mult = volMult(info.screen, info.time);
    if (!volReady) {
      volReady = true;
      curMult = mult;
      vol.gain.value = targetGain();
    } else if (mult !== curMult) {
      curMult = mult;
      rampGain(targetGain(), 8);
    }
    if (muted) { lastNow = now; return; }
    const scr = info.screen;
    if (!started) {
      started = true;
      prevScreen = scr;
      if (scr === 'title') setMode('title', now + 0.05);
      else setMode('play', now + 0.05);
    } else if (scr !== prevScreen) {
      prevScreen = scr;
      if (scr === 'win') { endS.fanfare(now + 0.05); setMode('title', now + 0.05 + 1.6); }
      else if (scr === 'lose') { endS.loseNotes(now + 0.05); setMode('stopped', now); }
      else if (scr === 'title') setMode('title', now + 0.05);
      else setMode('play', now + 0.05);   // play / choice
      lastNow = now;   // 切り替えの直後は「時間の飛び」と見なさない
    }
    // 072: 部品倉庫と発電所の屋上のまわりの音 (曲とは別・小さく。止まった後も
    //   少しずつ下げる為に、stopped の戻りの前に呼ぶ)。
    stageAmb.update(now, info);
    if (mode === 'stopped') return;
    // 3 択の音の切り替え (lowpass と音量)
    const wantChoice = scr === 'choice';
    if (wantChoice !== choice) applyChoice(wantChoice);
    // 大物の切り替え: 速さが変わる所なので、今のこまから新しい速さで繋ぐ
    const isBoss = scr !== 'title' && !!info.boss;
    if (mode === 'play' && isBoss !== boss) {
      boss = isBoss;
      anchorTick = nextTick; anchorCtx = now + 0.02;
    }
    // 045: 場所が変わったら、次の小節の頭から新しい曲にする。
    const wantId = SONGS[info.stage] ? info.stage : 'yard';
    if (mode !== 'stopped' && wantId !== songId) pendingSong = wantId;
    // 時間が飛んだら (画面が隠れた等) 今のこまから始め直す
    if (lastNow >= 0 && now - lastNow > JUMP) {
      anchorTick = nextTick; anchorCtx = now + 0.02;
    }
    lastNow = now;
    // ctx.currentTime より LOOKAHEAD 秒先までのこまを予約する
    let bpm = mode === 'title' ? TITLE_BPM : (boss ? song.bossBpm : song.bpm);
    let td = 60 / bpm / 4;
    let guard = 0;
    while (guard++ < 512) {
      const tTime = anchorCtx + (nextTick - anchorTick) * td;
      if (tTime > now + LOOKAHEAD) break;
      if (tTime < now - 0.25) { anchorTick = nextTick; anchorCtx = now; continue; }
      // 045: 小節の頭に着いたら、新しい曲に切り替える (速さもその曲の物)。
      if (pendingSong && nextTick % 16 === 0) {
        songId = pendingSong; pendingSong = null;
        song = songFor(songId); mel = melMap(song);
        bpm = mode === 'title' ? TITLE_BPM : (boss ? song.bossBpm : song.bpm);
        td = 60 / bpm / 4;
      }
      scheduleTick(nextTick, tTime, info);
      nextTick++;
    }
  }

  // M の「音: 切」で曲も止まる。0 は掛けた後の音量に対して。
  function setMuted(b) {
    muted = b;
    stageAmb.setMuted(b);   // 072: まわりの音も一緒に止まる
    rampGain(targetGain(), 0.06);
  }
  // 大事な効果音の時、0.3 秒だけ 55% に下げる。
  function setDuck() {
    const t = ctx.currentTime;
    duck.gain.cancelScheduledValues(t);
    duck.gain.setValueAtTime(duck.gain.value, t);
    duck.gain.linearRampToValueAtTime(0.55, t + 0.03);
    duck.gain.setValueAtTime(0.55, t + 0.3);
    duck.gain.linearRampToValueAtTime(1, t + 0.45);
  }
  function stop() {
    mode = 'stopped';
    const t = ctx.currentTime;
    vol.gain.cancelScheduledValues(t);
    vol.gain.setValueAtTime(vol.gain.value, t);
    vol.gain.linearRampToValueAtTime(0, t + 0.15);
  }

  return { update, setMuted, setDuck, stop };
}