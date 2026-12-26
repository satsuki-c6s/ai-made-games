// 094c: 動きが重い時の案内。遊びの中で 1 秒 40 コマより少ない時が 5 秒続いたら、
//   1 回だけ、画面の下に小さく «動きが重い時は、設定 (O) の «軽い表示»» を 4 秒出す。
//   設定は自分では切りかえない。DOM と時計だけ (遊びの計算 js/sim/ は触れない)。
// createPerfHint(body, inPlay) → { stop() }。inPlay() = false の間は数えない。
export function createPerfHint(body, inPlay) {
  if (typeof document === 'undefined' || !body || typeof requestAnimationFrame !== 'function') {
    return { stop() {} };
  }
  const el = document.createElement('div');
  el.textContent = '動きが重い時は、設定 (O) の「軽い表示」';
  el.style.cssText =
    // 094c: 画面の左下 (下の真ん中はレベルの棒と重なる為)。
    'position:fixed;left:16px;bottom:12px;z-index:90;display:none;' +
    'pointer-events:none;font-family:"Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP",sans-serif;' +
    'font-size:18px;font-weight:800;color:#ffffff;white-space:nowrap;' +
    'background:rgba(42,34,48,0.72);border-radius:10px;padding:6px 14px;' +
    'text-shadow:-2px -2px 0 #26221c,2px -2px 0 #26221c,-2px 2px 0 #26221c,2px 2px 0 #26221c;';
  body.appendChild(el);

  let shown = false;      // 1 回だけ出す
  let hideT = 0;          // 出している残り秒
  let lowT = 0;           // 40 コマより少ない秒の連続
  let frames = 0, sec = 0, last = null;
  let raf = 0;
  function tick(ts) {
    raf = requestAnimationFrame(tick);
    if (last == null) { last = ts; return; }
    const dt = (ts - last) / 1000; last = ts;
    if (hideT > 0) { hideT -= dt; if (hideT <= 0) el.style.display = 'none'; }
    if (typeof inPlay === 'function' && !inPlay()) { lowT = 0; frames = 0; sec = 0; return; }
    frames++; sec += dt;
    if (sec >= 1) {
      const fps = frames / sec;
      frames = 0; sec -= 1;
      if (fps < 40) lowT += 1; else lowT = 0;
      if (!shown && lowT >= 5) { shown = true; el.style.display = 'block'; hideT = 4; }
    }
  }
  raf = requestAnimationFrame(tick);
  return { stop() { cancelAnimationFrame(raf); } };
}