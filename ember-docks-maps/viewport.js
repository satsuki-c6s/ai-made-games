// viewport.js — 「窓の大きさ / devicePixelRatio の変化」の同期 (回 71 / I28 2 周目)
//
// 回 30 (I28 1 周目) は「renderer と composer が同じ比を使う」ことを
// 構造的に保証した (effectivePixelRatio + resizePostFX、tools/resize-check.mjs)。
// この 2 周目が足すのは **いつ適用するか**:
//
//   1. まとめ (coalesce): ドラッグリサイズ中、resize は連続して発火する
//      (1 秒間に数十回)。1 回ごとに全レンダーターゲット (GTAO / bloom の
//      5 段 mip / SMAA の 3 RT / composer の RT) を作り直すとかくつき、
//      途中のサイズが次々と画面を流れる。dirty を立てて 1 フレームに
//      1 回だけ最新のサイズを適用する。**最後の状態は必ず適用する**
//      (末尾を落とす debounce にしない)。
//
//   2. dpr の変化は resize イベントを伴わないことがある: ウィンドウを
//      違う DPI の画面へ動かす、一部のズーム環境。二重の保険を掛ける:
//        - matchMedia('(resolution: Xdppx)') で比の変化を待つ (main.js、
//          変化のたびに新しい比で再 arm する)
//        - メインループの check() が毎フレーム実効比を比べる (このモジュール。
//          matchMedia が発火しない環境でも拾う)
//      上限をまたぐ dpr 変化 (2.5→3 など、実効比はどちらも 2) は
//      作り直しが要らないので、check() は **上限適用後の比** を比べる
//      (無駄な RT 再構築をしない)。
//
// このモジュールは DOM に触らない (スケジューラと getter を呼び出し側が
// 注入する)。なので tools/viewport-check.mjs が node で行動を検証できる。
export function createViewportSync({ getLogicalSize, getDevicePixelRatio, effectiveRatio, apply, schedule }){
  let queued = false;
  let appliedRatio = null;
  let appliedW = null;
  let appliedH = null;

  function flush(){
    queued = false;
    const [w, h] = getLogicalSize();
    const pr = effectiveRatio(getDevicePixelRatio());
    // 何も変わっていなければ何もしない (偽の resize イベントや
    // 上限をまたぐ dpr 変化での RT 再構築を防ぐ)
    if (pr === appliedRatio && w === appliedW && h === appliedH) return false;
    appliedRatio = pr; appliedW = w; appliedH = h;
    apply(w, h, pr);
    return true;
  }

  function request(){
    if (!queued){
      queued = true;
      schedule(flush);
    }
  }

  return {
    /** resize / orientationchange / matchMedia の変化から呼ぶ → 次のフレームで適用 */
    request,
    /** 同期的に適用したい時 (検査と特殊経路用)。変わった時だけ true を返す */
    flush,
    /** メインループの保険: 実効比が変わったら再構築を要求 (安い比較だけ) */
    check(){
      if (effectiveRatio(getDevicePixelRatio()) !== appliedRatio) request();
    },
    /** 初期化時のサイズを記録する (createPostFX が同じサイズを既に
     *  設定しているので、最初の flush を no-op にするため) */
    markApplied(){
      const [w, h] = getLogicalSize();
      appliedRatio = effectiveRatio(getDevicePixelRatio());
      appliedW = w; appliedH = h;
    },
    get pending(){ return queued; },
  };
}