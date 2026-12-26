// 097: 案内の字の取りまとめ。「どう遊ぶか」の案内の字は 1 度に 1 つだけ、ここから出す。
// createHintGuide(root) → { showGuide(text, seconds), update(S, screen, dt), reset() }。
// js/textframe.js が 1 つ作り、5 つの案内 (beltguide・fanguide・porttext・tateguide・tanktext)
// が showGuide に頼む。後から来た物は、前の物が消えるまで待つ。
// 待つ決まり (出さずに待つ。待っている間に 6 秒たったらあきらめる):
//   大物がいる (isBoss) / 出来事の帯 (S.event) が 'warn' か 'on' になって 2 秒経ちない / 画面が 'play' でない。
// 見た目: 上から 150px・まん中・30px 太字 #fffaf0・濃い下地 (#2a2230 の 72%・角丸 10px・左右 18px)・
// 左に小さな黄色い三角。出時 0.15 秒ではね、消時 0.25 秒でうすくなる。
// DOM の物だけ。遊びの計算 (js/sim/) は変えない。
import { isBoss } from './sim/kinds/roles.js';

const WAIT_MAX = 6;    // 待ってこの秒数がたったらあきらめる
const POP = 0.15;      // 出る時はねる秒
const FADE = 0.25;     // 消える時はうすくなる秒
const ON_WAIT = 2;     // S.event が 'on' になってからこの秒数は待つ

export function createHintGuide(root) {
  let el = null, txt = null;
  function ensure() {
    if (el != null) return;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    const host = (root && root.appendChild) ? root
      : (typeof document !== 'undefined' ? document.body : null);
    if (host == null) return;
    el = document.createElement('div');
    el.id = 'hint-guide';
    el.style.cssText =
      'position:absolute; display:none; pointer-events:none; top:150px; left:50%;' +
      'align-items:center; gap:10px; line-height:1; white-space:nowrap;' +
      'background:rgba(42,34,48,0.72); border-radius:10px; padding:8px 18px;' +
      'font-family:"Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP",sans-serif;' +
      'font-size:30px; font-weight:800; color:#fffaf0;' +
      'text-shadow:-2px -2px 0 #26221c,2px -2px 0 #26221c,-2px 2px 0 #26221c,' +
      '2px 2px 0 #26221c,0 -2px 0 #26221c,0 2px 0 #26221c,-2px 0 0 #26221c,2px 0 0 #26221c;';
    const tri = document.createElement('div');
    tri.style.cssText = 'width:0; height:0; flex:0 0 auto;' +
      'border-top:9px solid transparent; border-bottom:9px solid transparent;' +
      'border-left:12px solid #ffd02e;';
    txt = document.createElement('span');
    el.appendChild(tri);
    el.appendChild(txt);
    host.appendChild(el);
  }
  let state = 'idle';        // 'idle' | 'show' | 'fade'
  let pending = null;        // 待っている物 { text, seconds }
  let waitT = 0;             // 待っている秒
  let left = 0, popT = 0, fadeT = 0;
  let lastPhase = null, onT = 0;   // S.event が 'on' になってからの秒
  function blocked(S, screen) {
    if (screen !== 'play' || S == null) return true;
    const es = S.enemies;
    if (es != null) {
      for (let i = 0; i < es.length; i++) if (isBoss(es[i].kind)) return true;
    }
    const ev = S.event;
    if (ev != null && (ev.phase === 'warn' || (ev.phase === 'on' && onT < ON_WAIT))) return true;
    return false;
  }
  function applyPop() {
    const k = Math.min(1, popT / POP);
    el.style.transform = 'translateX(-50%) scale(' + (0.6 + 0.4 * k).toFixed(3) + ')';
    el.style.opacity = String(k);
  }
  function hideNow() {
    state = 'idle';
    left = 0; popT = 0; fadeT = 0;
    el.style.display = 'none';
    el.style.opacity = '';
  }
  function showGuide(text, seconds) {
    ensure();
    if (el == null) return;
    pending = { text, seconds };
    waitT = 0;
  }
  function update(S, screen, dt) {
    ensure();
    if (el == null) return;
    // S.event が 'on' になってからの秒 (2 秒の待ちのため)。
    const ph = (S != null && S.event) ? S.event.phase : null;
    if (ph === 'on') { if (lastPhase !== 'on') onT = 0; else onT += dt; }
    lastPhase = ph;
    if (state === 'show') {
      if (screen !== 'play') { hideNow(); return; }
      left -= dt;
      if (popT < POP) { popT += dt; applyPop(); }
      if (left <= 0) { state = 'fade'; fadeT = FADE; }
      return;
    }
    if (state === 'fade') {
      if (screen !== 'play') { hideNow(); return; }
      fadeT -= dt;
      el.style.opacity = String(Math.max(0, fadeT / FADE));
      if (fadeT <= 0) hideNow();
    }
    // idle: 待っている物を出してよい刻か見る。
    if (state === 'idle' && pending != null) {
      if (blocked(S, screen)) {
        waitT += dt;
        if (waitT >= WAIT_MAX) pending = null;   // あきらめる
        return;
      }
      const p = pending;
      pending = null;
      state = 'show';
      left = p.seconds; popT = 0; fadeT = 0;
      txt.textContent = p.text;
      el.style.display = 'flex';
      applyPop();
    }
  }
  function reset() {
    pending = null; waitT = 0;
    lastPhase = null; onT = 0;
    if (el != null) hideNow();
    else state = 'idle';
  }
  ensure();   // 作る (DOM の無い環境では el のまま null で残る)
  return { showGuide, update, reset };
}
