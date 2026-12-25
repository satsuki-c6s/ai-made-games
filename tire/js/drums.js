// 太鼓 (RULES 9: 音楽は短い太鼓のくり返し)。sound.js から分けた (RULES 11 の
// 400 行制限)。音の核 (ac・master・toneAt) は sound.js が initDrums で渡す。
// 8 拍のぐるぐる。二周目: 4 周ごとの埋め (最後の 2 拍が別のどん) と、刻みの
// わずかなずれ (±6 ms。機械的に鳴り続けない)。拍の形は drumVoice (純粋。点検できる)。
// 三周目: 奇数周のちりちりが高い ka 入れ替え (呼と応え。8 拍おなじ密度で
// 色だけ替わるのでうるさくしない)。
// 五周目: 最後の形 (RULES 7「最後の 1 本!」) で setDrumUrgent(true) —
// 刻みが 0.22 → 0.17 秒と速く・どんが高く (165 Hz)。 tire が速さ 3 で
// 一直線の最後の 1 本が「焦って届ける」太鼓になる。拍の形 (drumVoice) は
// 変らないのでうるさくしない (速さだけで焦りが読める)。
// 六周目: 拍ごとの高さのずれ (±2.5%) — 人の刻みは毎回同じ高さでは鳴らない。
// 七周目: _don の低い影 (0.09 秒後の 0.028 の残響) — 屋外の祭りの太鼓の
// 響き。うすいのでうるさくしない (とん/か/ちりには付けない)。
// 九周目: tire が近い時 (near) どんが強み 1.15 倍 — 追いつめられる祭り
// が太鼓でも読める。拍の形 (drumLevels) は純粋のまま (点検できる)。
let dep = null; // { ac, toneAt, master }
export function initDrums(d) { dep = d; }

let urgent = false, near = false;
export function setDrumUrgent(u, n = false) { urgent = !!u; near = !!n; }
export function drumStepLen() { return urgent ? 0.17 : 0.22; } // 点検用 (刻みの長さ)

// どん/埋めの高さともう强み (純粋。九周目: near でどんが強くなる)
export function drumLevels(step, cycle, isNear = near) {
  const v = drumVoice(step, cycle);
  if (v === 'fill') return { v, hi: 175, lo: 62, g: 0.13 };
  if (v === 'don') return { v, hi: urgent ? 165 : 150, lo: urgent ? 58 : 50,
    g: 0.11 * (isNear ? 1.15 : 1) };
  return { v, hi: 0, lo: 0, g: 0 };
}

export function drumVoice(step, cycle) {
  if (cycle % 4 === 3 && step >= 6) return 'fill'; // 4 周ごとの埋め
  if (step % 4 === 0) return 'don';   // どん (低い)
  if (step % 2 === 0) return 'ton';   // とん (ふちを叩く)
  if (cycle % 2 === 1) return 'ka';   // 奇数周は高い ka (三周目)
  return 'chiri';                     // ちりちり (軽い音)
}
function drumBeat(step, t0) {
  const L = drumLevels(step, drumCycle);
  const ctx = dep.ac();
  if (!ctx) return;
  const j = 1 + (Math.random() - 0.5) * 0.05; // 六周目: 拍ごとの高さのずれ
  if (L.v === 'don' || L.v === 'fill') { // どん (埋めは少し高く強め。最後の形はどんも高い)
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    const hi = L.hi * j;
    const lo = L.lo * j;
    o.frequency.setValueAtTime(hi, t0);
    o.frequency.exponentialRampToValueAtTime(lo, t0 + 0.12);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(L.g, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    o.connect(g); g.connect(dep.master());
    o.start(t0); o.stop(t0 + 0.2);
    if (L.v === 'don') { // 七周目: 低い影 (うすい残響。だんの拍だけ)
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(hi * 0.98, t0 + 0.09);
      o2.frequency.exponentialRampToValueAtTime(lo, t0 + 0.21);
      g2.gain.setValueAtTime(0.0001, t0 + 0.09);
      g2.gain.exponentialRampToValueAtTime(0.028, t0 + 0.1);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
      o2.connect(g2); g2.connect(dep.master());
      o2.start(t0 + 0.09); o2.stop(t0 + 0.3);
    }
  } else if (L.v === 'ton') {
    dep.toneAt(700 * j, 0.05, 'triangle', 0.04, t0);
  } else if (L.v === 'ka') {
    dep.toneAt(950 * j, 0.04, 'triangle', 0.016, t0);
  } else {
    dep.toneAt(1300 * j, 0.03, 'square', 0.012, t0);
  }
}

let drumTimer = null, drumNext = 0, drumStep = 0, drumCycle = 0;

export function startDrums() {
  const c = dep.ac();
  if (!c || drumTimer) return;
  drumNext = c.currentTime + 0.1;
  drumStep = 0;
  drumCycle = 0;
  drumTimer = setInterval(() => { // 刻みは先 0.25 秒ぶんまで予約する
    const ctx = dep.ac();
    if (!ctx) return;
    while (drumNext < ctx.currentTime + 0.25) {
      drumBeat(drumStep, drumNext);
      drumNext += drumStepLen() + (Math.random() - 0.5) * 0.012; // 人の刻みのずれ
      drumStep++;
      if (drumStep === 8) { drumStep = 0; drumCycle++; }
    }
  }, 80);
}

export function stopDrums() {
  if (drumTimer) { clearInterval(drumTimer); drumTimer = null; }
}