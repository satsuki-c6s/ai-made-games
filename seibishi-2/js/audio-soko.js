// 部品倉庫の音 (062 → 064): じどう修理機が敵を直している時の「がしゃん・ぴろりん」
// (sfx 'fix')、主人公が入口ではね返される時の「ぼよん」(sfx 'boing')、
// 動く床低い音 (064。三角波 80Hz。床の上にいる時だけ少し大きく)。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-rivet.js と audio-tank.js と同じ流儀: ctx と out を audio からもらう)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createSokoSfx({ audio }) → { on(s, S), tick(S, dt) } (078a の形)。
// 動く床の低い音の目印 (毎コマの beltOn) もこの file の中 (078a)。
export function createSokoSfx({ audio }) {
  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }
  // パン付きの出力 bus を 1 つ作る。
  function mkBus(ctx, out, dx, vol) {
    const g = ctx.createGain();
    g.gain.value = vol;
    if (dx != null && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, dx / 14));
      g.connect(p);
      p.connect(out);
    } else {
      g.connect(out);
    }
    return g;
  }
  // 短いビープ 1 つ (f0 → f1 へうしろへ動いても良い)。
  function beep(ctx, out, type, f0, f1, t0, dur, vol) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 != null) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(out);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  let lastFix = -9;    // いちばん近い「がしゃん」の時刻 (1 秒に 5 回まで)
  let belt = null;     // 動く床の低い音 { o, g } (1 回だけ作る)

  // S.sfx の 'fix' と 'boing' を鳴らす (062)。
  function on(s, S) {
    const dx = s.x != null ? s.x - S.player.x : undefined;
    const dz = s.z != null ? s.z - S.player.z : undefined;
    if (s.k === 'fix') { fix(s.n, dx, dz); return true; }
    if (s.k === 'boing') { boing(dx, dz); return true; }
    return false;
  }

  // 064: 動く床の低い音 (部品倉庫の時だけ)。とても小さく。
  //   主人公が床の上にいる時だけ少し大きく。phase が終わったらうしろへ。
  function tick(S, dt) {
    let bOn = false, near = false;
    if (S.phase === 'play' && S.stage === 'soko' && S.belts != null) {
      bOn = true;
      const p = S.player;
      const bs = S.belts;
      for (let i = 0; i < bs.length; i++) {
        const b = bs[i];
        if (Math.abs(p.z - b.z) < b.w / 2 &&
            p.x >= Math.min(b.x0, b.x1) && p.x <= Math.max(b.x0, b.x1)) { near = true; break; }
      }
    }
    beltOn(bOn, near);
  }

  // 「がしゃん・ぴろりん」: square 220Hz 0.04 秒 + 660・880・1100Hz を 0.05 秒ずつ
  // (小さく)。1 秒に 5 回まで (多い時は鳴らさない)。n は入った数。
  function fix(n, dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      if (now - lastFix < 0.2) return;
      lastFix = now;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const vol = Math.min(0.20, 0.10 + 0.025 * Math.min(4, n || 1)) / (1 + dist * 0.10);
      const g = mkBus(ctx, out, dx, vol);
      beep(ctx, g, 'square', 220, null, now, 0.04, 0.5);
      const fs = [660, 880, 1100];
      for (let i = 0; i < 3; i++) {
        beep(ctx, g, 'square', fs[i], null, now + 0.05 + i * 0.05, 0.05, 0.2);
      }
  }

  // 「ぼよん」: sine 180 → 420 → 240Hz・0.3 秒。
  function boing(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.30 / (1 + dist * 0.10));
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(180, now);
      o.frequency.exponentialRampToValueAtTime(420, now + 0.12);
      o.frequency.exponentialRampToValueAtTime(240, now + 0.3);
      g.gain.setValueAtTime(1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      o.connect(g);
      o.start(now); o.stop(now + 0.32);
  }

  // 動く床の低い音: triangle 80Hz・うしろで回し続ける。とても小さく、
  // 主人公が床の上 (near) の時だけ少し大きく。on = false でうしろへ。
  function beltOn(on, near) {
      if (!on) {
        if (belt != null) {
          const r = ready();
          if (r != null) belt.g.gain.setTargetAtTime(0, r.ctx.currentTime, 0.08);
        }
        return;
      }
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      if (belt == null) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = 80;
        const g = ctx.createGain();
        g.gain.value = 0;
        o.connect(g); g.connect(out);
        o.start();
        belt = { o, g };
      }
      belt.g.gain.setTargetAtTime(near ? 0.05 : 0.014, ctx.currentTime, 0.12);
    }

  return { on, tick };
}
