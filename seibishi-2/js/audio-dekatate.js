// でかタテの音 (080): 3 つ。
//   'slam' … 盾が床に刺さった時の「どすんっ」(sine 80 → 40Hz 0.22 秒 +
//     square 240Hz 0.05 秒)。途中の大物がいる時だけ鳴らして true を返す。
//     居なければ false (大いかりの slam は audio.js の playIkari へ)。
//   'guard' … 盾で受けた時の「かいん」。タテの音を 0.7 倍の高さで
//     (triangle 875Hz + square 1309Hz・0.07 秒・大きさ 0.05)。出来事の場所が
//     途中の大物の時だけ鳴らして true。無ければ false (タテのかいんは
//     audio-tate.js へ。表でも audio-tate.js の前に置く)。
//   「んーっ」… stuck で盾を引っぱる時の力入れの音 (tick)。triangle 180 → 240Hz
//     0.3 秒・小さく・stuck の間に 2 回。
// 大物の見分けは js/sim/kinds/roles.js の isMid (id をじかに書かない)。
import { isMid } from './sim/kinds/roles.js';

export function createDekatateSfx({ audio }) {
  let strainId = -1;   // いま「んーっ」を鳴らしている敵の id
  let strainN = 0;     // その stuck で鳴らした数 (0・1・2)
  let strainT = -1;    // 前の stT (新しい stuck を見る為)

  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }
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

  // 出来事の場所 (x, z) に一番近い敵 (1 メートルの中) が途中の大物か。
  //   出来事の x・z は音を鳴らした敵の場所。タテと大物はいとこの間に立てるので、
  //   「附近以大物がいる」だとタテのかいんを取り違える為、一番近い敵を見る。
  function midAt(S, x, z) {
    const es = S.enemies;
    if (es == null) return false;
    let best = null, bestD = 1.0;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      const d = x != null && z != null ? Math.hypot(e.x - x, e.z - z)
        : (x != null ? Math.abs(e.x - x) : (z != null ? Math.abs(e.z - z) : 0));
      if (d < bestD) { bestD = d; best = e; }
    }
    return best != null && isMid(S.stage, best.kind);
  }

  function on(s, S) {
    const dx = s.x != null && S.player ? s.x - S.player.x : undefined;
    const dz = s.z != null && S.player ? s.z - S.player.z : undefined;
    if (s.k === 'slam') {
      if (!midAt(S, s.x, s.z)) return false;   // 大いかりの slam は audio.js へ
      slam(dx, dz);
      return true;
    }
    if (s.k === 'guard') {
      if (!midAt(S, s.x, s.z)) return false;   // タテのかいんは audio-tate.js へ
      guard(dx, dz);
      return true;
    }
    return false;
  }

  // 「どすんっ」: 盾が床に刺さった時の低い音 + 金属の板 1 枚。
  function slam(dx, dz) {
    const r = ready();
    if (r == null) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
    const g = mkBus(ctx, out, dx, 0.5 / (1 + dist * 0.08));
    // sine 80 → 40Hz (0.22 秒)。
    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(80, now);
    o1.frequency.exponentialRampToValueAtTime(40, now + 0.22);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(1, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    o1.connect(g1); g1.connect(g);
    o1.start(now); o1.stop(now + 0.24);
    // square 240Hz (金属の板。0.05 秒)。
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.setValueAtTime(240, now);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.3, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    o2.connect(g2); g2.connect(g);
    o2.start(now); o2.stop(now + 0.06);
  }

  // 「かいん」: タテの音の 0.7 倍の高さ (1250 × 0.7 = 875・1870 × 0.7 = 1309)。
  function guard(dx, dz) {
    const r = ready();
    if (r == null) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
    const g = mkBus(ctx, out, dx, 0.05 / (1 + dist * 0.08));
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(875, now);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(1, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    o1.connect(g1); g1.connect(g);
    o1.start(now); o1.stop(now + 0.08);
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.setValueAtTime(1309, now);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.35, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    o2.connect(g2); g2.connect(g);
    o2.start(now); o2.stop(now + 0.08);
  }

  // 「んーっ」: stuck で盾を引っぱる力入れの音 (小さく 2 回)。
  function strain(dx, dz) {
    const r = ready();
    if (r == null) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
    const g = mkBus(ctx, out, dx, 0.04 / (1 + dist * 0.08));
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(180, now);
    o.frequency.linearRampToValueAtTime(240, now + 0.3);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(1, now + 0.05);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    o.connect(og); og.connect(g);
    o.start(now); o.stop(now + 0.32);
  }

  // stuck の間、0.1 秒と 1.0 秒に 1 回ずつ「んーっ」。
  function tick(S, dt) {
    if (S == null || S.phase !== 'play') return;
    const es = S.enemies;
    if (es == null) return;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!isMid(S.stage, e.kind)) continue;
      if (e.st !== 'stuck') {
        if (e.id === strainId) { strainId = -1; strainN = 0; strainT = -1; }
        continue;
      }
      const stT = e.stT || 0;
      if (e.id !== strainId || stT < strainT) {
        strainId = e.id; strainN = 0;
      }
      strainT = stT;
      if (strainN < 2 && stT >= (strainN === 0 ? 0.1 : 1.0)) {
        const dx = S.player ? e.x - S.player.x : undefined;
        const dz = S.player ? e.z - S.player.z : undefined;
        strain(dx, dz);
        strainN++;
      }
      break;   // 途中の大物は 1体だけ
    }
  }

  function reset() {
    strainId = -1;
    strainN = 0;
    strainT = -1;
  }

  return { on, tick, reset };
}
