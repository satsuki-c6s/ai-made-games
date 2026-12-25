// 入力: キーボード (← → / A D / M / Enter / Space / Esc / 店の 1・2) と
// マウス・タッチのドラッグ。main.js から切り出し (回 34)。分け前の動きと同一。
// 始める・面の進める・一時停止の判断は state.phase から読む (main.js の state を共有)。
import { dragMove, dragRelease } from './move.js';

export function createInput({ state, keys, steer, canvas, sound, ui,
  showIntro, startRun, toTitle, buyStart, buyPower, onResume }) {
  let dragging = false;
  let dragId = -1;
  let lastPX = 0;
  let lastDragT = 0;   // dragMove の dt 用 (0 = まだ無い)
  let pausedFrom = 'run';

  window.addEventListener('keydown', (e) => {
    sound.unlock();   // 最初の Enter (かクリック) で音を始める
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    if (e.code === 'KeyM') sound.toggleMute();
    // 始める・面の始め・次の面・もう一度: Enter か Space かクリック。一時停止は Esc のみ。
    // 店では 1 と 2 で買う (RULES)
    if (state.phase === 'stageClear') {
      if (e.code === 'Digit1' || e.code === 'Numpad1') { buyStart(); return; }
      if (e.code === 'Digit2' || e.code === 'Numpad2') { buyPower(); return; }
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      if (state.phase === 'title' || state.phase === 'gameOver') showIntro();
      else if (state.phase === 'stageClear') {
        if (state.stage < state.stages) state.stage++;
        showIntro();
      }
      else if (state.phase === 'victory') toTitle();
      else if (state.phase === 'intro') startRun();
      else if (state.phase === 'paused') { state.phase = pausedFrom; ui.showOverlay(null); onResume(); }
    }
    if (e.code === 'Escape') {
      if (state.phase === 'run' || state.phase === 'boss') {
        pausedFrom = state.phase;
        state.phase = 'paused'; ui.showOverlay('paused');
      }
      else if (state.phase === 'paused') { state.phase = pausedFrom; ui.showOverlay(null); onResume(); }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  });

  // マウス/タッチ: 押したまま左右に動かす (タイトル等はクリックで開始)。
  // 画面の横幅をまるごと引いたら道の端から端まで動く (move.js の dragScale)。
  window.addEventListener('pointerdown', (e) => {
    sound.unlock();   // クリックでも音を始める
    // 店のボタンを押したときは面を進めない
    if (e.target && e.target.closest && e.target.closest('.shopBtn')) return;
    if (state.phase === 'title' || state.phase === 'gameOver') {
      showIntro();
      return;
    }
    if (state.phase === 'stageClear') {
      if (state.stage < state.stages) state.stage++;
      showIntro();
      return;
    }
    if (state.phase === 'victory') { toTitle(); return; }
    if (state.phase === 'intro') { startRun(); return; }
    if (state.phase === 'run' || state.phase === 'boss') {
      dragging = true;
      dragId = e.pointerId;
      lastPX = e.clientX;
      lastDragT = 0;
      steer.dragV = 0;
      steer.drag = true;   // ドラッグ中はキーを二重入力させない (move.js の steerUpdate)
      // capture して、指やマウスが画面の外へ出ても move/up の取りこぼしを無くす
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 古いは無視 */ }
      }
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== dragId) return;
    if (state.phase !== 'run' && state.phase !== 'boss') return;
    const now = performance.now();
    const dt = lastDragT > 0 ? (now - lastDragT) / 1000 : 0;
    lastDragT = now;
    state.squadX = dragMove(steer, e.clientX - lastPX, window.innerWidth, dt);
    lastPX = e.clientX;
  });
  // allowGlide: 指を離した時だけ速さを handoff して滑らかに止める。
  // pointercancel (割り込み) と blur (窓の外) ではすべりず「その場で止まる」。
  function endDrag(e, allowGlide = true) {
    if (e && dragId !== -1 && e.pointerId !== undefined && e.pointerId !== dragId) return;
    const was = dragging;
    dragging = false;
    dragId = -1;
    lastDragT = 0;
    steer.drag = false;
    if (!was) return;
    if (allowGlide) dragRelease(steer);
    else { steer.dragV = 0; steer.glide = false; steer.v = 0; }
  }
  window.addEventListener('pointerup', (e) => endDrag(e, true));
  window.addEventListener('pointercancel', (e) => endDrag(e, false));   // タッチの割り込み (通知・ジェスチャー) でも止める

  // 窓の外へ行った時: 押したままのキーとドラッグを取りこぼして「離した」にする
  // (戻った時に勝手に動き続けたり右へ滑り続けたりしない)
  window.addEventListener('blur', () => {
    keys.left = false;
    keys.right = false;
    endDrag(null, false);
    steer.dir = 0;
  });

  // 店のボタンのクリック (1 と 2 のキーでも買える)
  document.getElementById('buyStart').addEventListener('click', buyStart);
  document.getElementById('buyPower').addEventListener('click', buyPower);
}