// 地ならし機の音 (085 → 086): 3 つ。
//   「ごろごろ」 (sfx 'roller'): 重い機械が走っている間、0.5 秒ごと (js/sim/events/roller.js)。
//     雑音を lowpass 180Hzへ。大きさは主人公からの近さで 0.02〜0.08。
//   「ぷわーん」警笛: 機械が走り始めた時 (S.roller が初めて出た時) に 2 回。
//     triangle 330Hz と 415Hz・0.35 秒。
//   ぺたんこ「ぺたっ」→「ぽよんっ」: 機械の近くで e.flat の敵が無くなった時。
//     ぺたっ (sine 180 → 90Hz・0.09 秒) の 0.25 秒後に ぽよんっ (sine 220 → 520Hz・0.12 秒)。
//     1 秒に 6 回までに抑える。
// js/sounds/index.js の表に 1 行足すだけで鳴る (js/soundframe.js はさわらない)。
// WebAudio の合成だけ (ctx と out を audio からもらう)。遊びの計算 (js/sim/) は変えない。
export function createRollerSfx({ audio }) {
  let prevOn = false;         // 警笛の目印 (走り始めた時だけ鳴らす)
  const seen = new Map();     // 機械の近くの敵 (id → 敵)。flat の検知用
  const plays = [];           // ぺたんこを鳴らした時刻 (1 秒に 6 回まで)

  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 「ごろごろ」: 雑音 0.45 秒 → lowpass 180Hz。大きさは近さで。
  function rumble(ctx, out, vol) {
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.45);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 180;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.47);
  }

  // 「ぷわーん」: triangle 330Hz と 415Hz が一緒に 0.35 秒。
  function horn(ctx, out, at) {
    for (const hz of [330, 415]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = hz;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.09, at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
      o.connect(g); g.connect(out);
      o.start(at); o.stop(at + 0.37);
    }
  }

  // 「ぺたっ」: 低い短い音 (sine 180 → 90Hz・0.09 秒)。
  function petan(ctx, out, at) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(180, at);
    o.frequency.exponentialRampToValueAtTime(90, at + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.1, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
    o.connect(g); g.connect(out);
    o.start(at); o.stop(at + 0.11);
  }

  // 「ぽよんっ」: sine 220 → 520Hz・0.12 秒。
  function boyon(ctx, out, at) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(220, at);
    o.frequency.exponentialRampToValueAtTime(520, at + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
    o.connect(g); g.connect(out);
    o.start(at); o.stop(at + 0.14);
  }

  // S.sfx の 'roller' だけを拾って鳴らす (大きさは近さで 0.02〜0.08)。
  function on(s, S) {
    if (s.k !== 'roller') return false;
    const r = ready();
    if (r != null) {
      const p = S.player;
      const d = p != null ? Math.hypot(p.x - s.x, p.z - s.z) : 15;
      const k = Math.max(0, Math.min(1, 1 - d / 30));
      rumble(r.ctx, r.out, 0.02 + 0.06 * k);
    }
    return true;
  }

  // 毎コマ: 警笛 (走り始めた時 2 回) と、ぺたんこ (flat の敵が無くなった時)。
  function tick(S, dt) {
    const ro = S.roller;
    const onNow = ro != null;
    if (onNow && !prevOn) {
      const r = ready();
      if (r != null) {
        horn(r.ctx, r.out, r.ctx.currentTime);
        horn(r.ctx, r.out, r.ctx.currentTime + 0.5);
      }
    }
    prevOn = onNow;
    if (!onNow) {
      if (seen.size > 0) seen.clear();
      return;
    }
    // 機械の近くの敵を覚えておく (絵の rollerghost.js と同じmargin)。
    const hx = (ro.dx !== 0 ? 2.2 : 2.8) + 2.5;
    const hz = (ro.dx !== 0 ? 2.8 : 2.2) + 2.5;
    const es = S.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (Math.abs(e.x - ro.x) <= hx && Math.abs(e.z - ro.z) <= hz) seen.set(e.id, e);
    }
    for (const id of seen.keys()) {
      const e = seen.get(id);
      if (es.indexOf(e) < 0) {
        seen.delete(id);
        if (e.flat === true) flatSound();
      }
    }
  }

  // ぺたんこ → 0.25 秒後にぽよんっ。1 秒に 6 回までに抑える。
  function flatSound() {
    const r = ready();
    if (r == null) return;
    const now = r.ctx.currentTime;
    while (plays.length > 0 && now - plays[0] >= 1) plays.shift();
    if (plays.length >= 6) return;
    plays.push(now);
    petan(r.ctx, r.out, now);
    boyon(r.ctx, r.out, now + 0.25);
  }

  function reset() {
    prevOn = false;
    seen.clear();
    plays.length = 0;
  }

  return { on, tick, reset };
}
