// ビューポート (I28): resize と DPR の扱い。
// 純粋な論理 (three も DOM も 知らない) なので node で 検証できる
// (gamstate.js / flow.js / camera.js と 同じ流儀 — tools/test-viewport.mjs)。
//
// 背景:
// - EffectComposer は 構築時に renderer.getPixelRatio() を 1回だけ 読む
//   (vendor three/addons/postprocessing/EffectComposer.js の 61行目)。
//   そのあとで renderer の pixel ratioだけ 変えると composer の 内部
//   レンダーターゲットが 古い比のままだって 絵が ぼやけたり ずれる。
//   → DPR を 変えるときは composer.setPixelRatio() も 呼ぶ 必要がある。
// - 窓が 極端に 小さい/0 のとき aspect が NaN になって 投影行列が 壊れる。
//   → 寸法を 2px 未満に ならさない。
// - DPR に 上限を 決める (点検の 決まり): 4K + DPR 2 の 機械で 4倍の
//   ピクセルを 描くと fps が 落ちる。上限 1.75 で 十分 鮮やか。
//
// 2周目 (回 74) の 追加 — 「前の周より 一段良く」:
// 1. **resize の まとめ (coalesce)**: 窓を ドラッグして 変えると resize は
//    1秒に 何十回も 発火する。そのたびに setSize すると レンダーターゲットの
//    再確保が 繰り返されて xCA カクツカや 一瞬の 空白が 起きる。
//    requestAnimationFrame に まとめして 「1コマに 1回」 まで 絞る
//    (rAF が 無い環境は 従来どおり 同期)。
// 2. **同じ値の 再適用を 飛ばす**: 窓の 大きさも DPRも 前と 同じなら
//    applyViewport を 呼ばない (キーボードの 表示で 発火する 見せかけの
//    resize など、GPU の 再確保が 要らない 事象を 無視する)。
// 3. **DPR 変化の 見張り (matchMedia)**: ウィンドウを DPRの 違うモニターへ
//    動かしたり OSの 拡大率を 変えると、resize が 発火しないことが ある
//    (窓の CSS px は そのままなのに 画素比だけ 変わる)。
//    `(resolution: <dpr>dppx)` の メディアクエリを 購読して、
//    発火したら 再適用 + 新しい DPRで メディアクエリを 張り直す。
//    matchMedia が 無い環境は 見張りなし (従来どおり resize だけ)。
//    見せかけの 発火でも 2. の 重複スキップで 無害。

export const MAX_DPR = 1.75;

// 回 78 (I32 2周目・fps を 守る): 描画スケール の 上限/下限。
//   1 = フル解像 ( usual )・0.75 = 画素数の 56% (fps が 落ちた 機械の 取り分)。
//   下限 0.5 (画素 25%) — ここより 落ちると 絵が 粗すぎで 「遊ぶ」では なくなる。
export const SCALE_MAX = 1;
export const SCALE_MIN = 0.5;

// 寸法を 安全な 整数に (2px 未満 / NaN / 負 を 2 に はさむ)
export function clampSize(v) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < 2) return 2;
  return n;
}

// DPRを 上限付きで 決める (無効な値は 1)
export function clampDpr(dpr) {
  const n = Number(dpr);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(n, MAX_DPR);
}

// 描画スケールを [SCALE_MIN, SCALE_MAX] に はさむ (無効な値は 1)
export function clampScale(s) {
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, n));
}

// 窓の 大きさ (width/height) と 画素比 (dpr) を camera / renderer / composer に
// 反映する。init と resize の 両方から 呼ぶ (1つの 経路に 揃える)。
// scale (省略時 1) は 回 78 の fps 番人 (FpsGovernor) が 下げる 描画スケール。
//   effective pixelRatio = clampDpr(dpr) × clampScale(scale)。
//   DPR 上限の 後から 掛ける ので、MAX_DPR の 決まり (4K+DPR2 で 4倍の
//   ピクセルを 描かない) は 壊れない — scale は それの 上乗せの 取り分。
export function applyViewport(camera, renderer, composer, width, height, dpr, scale = 1) {
  const w = clampSize(width);
  const h = clampSize(height);
  const pr = clampDpr(dpr) * clampScale(scale);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  if (composer) {
    // composer の 保持する pixel ratio を 更新してから setSize
    // (setPixelRatio は 内部で setSize を 呼び直すので 順序が 大事:
    //  ratio → size の 順で 両方 新しい 値に なる)
    if (typeof composer.setPixelRatio === 'function') composer.setPixelRatio(pr);
    composer.setSize(w, h);
  }
  return { width: w, height: h, pixelRatio: pr, aspect: w / h };
}

// 回 78 (I32 2周目・fps を 守る): 描画スケールの 番人 (純粋な 論理 —
//   three も DOM も 知らない。test-viewport が 番人)。
//   点検の fps は 60 (上限) なので 正常な 機械では 一度も 発火しない。
//   発火するのは 遅い 機械だけ: コマが 持続的に 重いときだけ 解像度を
//   一段 下げて fps を 取り戻し、軽くなってから 一段 戻す。
//   閾値の 取り方: 60Hz vsync の 1コマ = 16.7 ms。
//     down: EMA > 20 ms (<50 fps) が 1.5 s 続いた → 一段 下げる。
//     up:   EMA < 17.6 ms (≳57 fps) が 4 s 続いた → 一段 戻す。
//     17.6〜20 ms は 「様子見」の 帯 (境界で ちかちかしない)。
//   EMA の 時定数 0.6 s — 一瞬の spike (コンパイル・GC・タブ復帰) では
//   発火しない (hold は 「条件が continuous に 続いた 時間」なので
//   1コマの spike では 0.05 s しか 積もらない)。
//   feed は 「スケールが 変わったコマ」だけ 新しい値を 返す (null = 据え置き)。
//   呼び出し側 (main.js) は 変わったときだけ applyViewport を 呼ぶ —
//   レンダーターゲットの 再確保は コマの 再確保を 伴うので、変らないコマは
//   何もしないのが 契約。
export class FpsGovernor {
  constructor(opts = {}) {
    this.levels = Array.isArray(opts.levels) && opts.levels.length
      ? opts.levels.map(clampScale) : [1, 0.75];
    this.downMs = Number(opts.downMs) > 0 ? Number(opts.downMs) : 20;
    this.upMs = Number(opts.upMs) > 0 ? Number(opts.upMs) : 17.6;
    this.downHold = Number(opts.downHold) > 0 ? Number(opts.downHold) : 1.5;
    this.upHold = Number(opts.upHold) > 0 ? Number(opts.upHold) : 4;
    this.warmup = Number(opts.warmup) >= 0 ? Number(opts.warmup) : 1.0;
    this.ema = 16.7;
    this.downT = 0;
    this.upT = 0;
    this.warm = 0;
    this.level = 0;
  }

  get scale() { return this.levels[this.level]; }

  // dt: 秒 (main.js は 0.05 で 上限を 切った値を 渡す — 10 fps 以下的な
  //   コマも 50 ms として 数えるので down 判定に 十分)。変化したときだけ
  //   新しいスケールを 返す。
  feed(dt) {
    const d = Number(dt);
    if (!Number.isFinite(d) || d <= 0) return null;
    if (this.warm < this.warmup) { this.warm += d; return null; }
    const ms = d * 1000;
    const a = 1 - Math.exp(-d / 0.6);
    this.ema += (ms - this.ema) * a;
    if (this.ema > this.downMs) { this.downT += d; this.upT = 0; }
    else if (this.ema < this.upMs) { this.upT += d; this.downT = 0; }
    else { this.downT = 0; this.upT = 0; }
    if (this.downT >= this.downHold && this.level < this.levels.length - 1) {
      this.level += 1; this.downT = 0; return this.scale;
    }
    if (this.upT >= this.upHold && this.level > 0) {
      this.level -= 1; this.upT = 0; return this.scale;
    }
    return null;
  }
}

// window の resize (と orientationchange) を 購読して applyViewport に 繋ぐ。
// 2周目: rAF に まとめ + 同じ値の 再適用スキップ + DPR 変化の 見張り。
// 戻り値は apply の 関数 (テストや 手動の 再適用に 使える — 常時 反映)。
// getScale (省略可): 現在の 描画スケールを 返す 関数 (回 78 の FpsGovernor)。
//   resize が 発火しても スケールを 1に 戻さないために 毎回 読む。
//   無い環境は 従来どおり スケール 1。
export function bindViewportResize(camera, renderer, composer, win, getScale) {
  // 直近に 反映した 値 (同じ値の 再適用を 飛ばす ための 記憶)
  let last = null;

  // 常時 反映する apply (手動用・戻り値)。last も ここから 更新する。
  const apply = () => {
    const scale = typeof getScale === 'function' ? getScale() : 1;
    const r = applyViewport(
      camera, renderer, composer,
      win.innerWidth, win.innerHeight, win.devicePixelRatio, scale,
    );
    last = { w: r.width, h: r.height, pr: r.pixelRatio };
    return r;
  };

  // イベント用: rAF に まとめ、同じ値なら スキップ。
  let queued = false;
  const applyIfChanged = () => {
    const w = win.innerWidth, h = win.innerHeight, dpr = win.devicePixelRatio;
    if (last && clampSize(w) === last.w && clampSize(h) === last.h
        && clampDpr(dpr) === last.pr) return;   // 何も 変わっていない
    apply();
  };
  const runQueued = () => { queued = false; applyIfChanged(); };
  const onResizeEvent = () => {
    if (queued) return;                          // このコマの 予約は 既にある
    if (typeof win.requestAnimationFrame === 'function') {
      queued = true;
      win.requestAnimationFrame(runQueued);
    } else {
      runQueued();                               // rAF の 無い環境は 同期
    }
  };
  win.addEventListener('resize', onResizeEvent);
  // モバイルの 画面回転では resize が 発火するが、発火しない 環境への 念のため
  win.addEventListener('orientationchange', onResizeEvent);

  // DPR の 見張り (2周目): resize が 発火しない DPR 変化 (モニター间の 移動・
  // OSの 拡大率変更) を matchMedia の resolution クエリで 捕まえる。
  // 発火したら 再適用して、新しい DPRの クエリに 張り直す (クエリは
  // 「現在の DPR」に 一致すると 発火する 作りのため)。
  if (typeof win.matchMedia === 'function') {
    const watchDpr = () => {
      const dpr = Number(win.devicePixelRatio);
      const q = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
      let mq;
      try { mq = win.matchMedia(`(resolution: ${q}dppx)`); }
      catch { return; }                          // クエリ未対応の 環境は 諦める
      const onChange = () => { watchDpr(); applyIfChanged(); };
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
      else if (typeof mq.addListener === 'function') mq.addListener(onChange);  // 旧 Safari
    };
    watchDpr();
  }

  return apply;
}