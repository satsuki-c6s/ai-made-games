// audio.js — WebAudio で作る音 (外部音源なし)
let ctx = null;
let master = null;
let started = false;

export function initAudio(){
  if (started) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    // リミッタ (回 20): 連射 (8.7 発/秒) + ボット 4 体の撃つ音が重なり、
    // master を抜けた値が 1.0 を超えるとクリップ (割れた音) になる。
    // master の後にコンプレッサを 1 個置き、ピークを quietly 抑える。
    // 音の性質 (波形・周波数) は変えないので遊びは不変。
    try {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;  // dB: この下は素直に通す
      comp.knee.value = 24;
      comp.ratio.value = 8;        // 超えたら 8:1 で抑える
      comp.attack.value = 0.003;
      comp.release.value = 0.12;
      master.connect(comp);
      comp.connect(ctx.destination);
    } catch(e){
      // コンプレッサが使えない環境では master を直接出す (音は鳴り続ける)
      master.connect(ctx.destination);
    }
    started = true;
    // 環境音 (2 周目): 音が始まった simultaneously 港の風と遠くの海を鳴らし始める。
    // 最初のクリック/Enter (userStart → initAudio) が唯一の入口なので、
    // "最初のクリックか Enter で音を始める" の条件をここで満たす。
    startAmbient();
  } catch(e){ /* 音がなくても遊べる */ }
}

export function resumeAudio(){
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

function now(){ return ctx ? ctx.currentTime : 0; }

function env(gain, t0, a, peak, d){
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peak, t0 + a);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
}

// 共有のノイズバッファ (回 15)。従来はノイズ音を出すたびに新しい AudioBuffer を
// 作って random で埋めていた (0.1s × 44.1kHz ≈ 4,400 サンプルの生成が毎発)。
// 連射 + ボット 4 体で毎秒 ~10 回。ここも 1 秒分を一度だけ作り、
//  random なオフセットから再生する (波形の繰り返しは聞こえない)。
let noiseBuf = null;
function noiseSource(){
  if (!noiseBuf){
    const len = ctx.sampleRate; // 1 秒分
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  return src;
}
// 再生オフセット (バッファ 1 秒・最長再生 0.32s を超えない範囲で random)
function noiseOffset(){ return Math.random() * 0.5; }

// ---- 方角と距離 (2 周目): パンとこもり ----
// 2 周目の方眼: 4 体のボットが全部 "自分の真横" から撃こえると同じ音量で
// 鳴ると方角が読めない。撃ったボットの方向 (プレイヤーの向き基準の右側が +)
// を StereoPanner に渡して、左右から聞こえるようにする。
//
// panFrom(dx, dz, yaw): 音源までの差 (dx, dz) を " listener の右方向" で割ったもの。
// three の yaw は Y 軸回り: 正面 = (-sin yaw, -cos yaw)、右 = (cos yaw, -sin yaw)。
// 右にいる音源ほど +1、左に -1、正面/背面は 0。プレイヤーの真上/真下は関係ない
// (水平面だけで十分: 撃つ音の上下の差は距離で読める)。
export function panFrom(dx, dz, yaw){
  const d = Math.hypot(dx, dz);
  if (!d) return 0;
  const p = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d;
  return Math.max(-1, Math.min(1, p));
}

// パッナーを作る (pan が無い/使えない環境では null → 中央)。出力は master まで。
function connectOut(node, pan){
  if (typeof pan === 'number' && Number.isFinite(pan) && ctx.createStereoPanner){
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(p);
    p.connect(master);
  } else {
    node.connect(master);
  }
}

// こもり (2 周目): 遠い音は空気吸されて高域が抜ける。distanceGain (回 20) の
// 値から cutoff を決める: 近い (vol~1) 10100Hz ≈ 透明、34m (vol~0.18) ~2300Hz、
// 55m 直前 (vol~0.08) ~1360Hz。bandpass の後にこれを置く。
function muffler(vol){
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 600 + 9500 * Math.max(0, Math.min(1, vol));
  f.Q.value = 0.5;
  return f;
}

// 距離による音量低下 (回 20)。逆二乗の近似: 16m で 0.5、FIRE_RANGE 34m で ~0.18。
// 55m 以遠は鳴らさない (マップの端から端 ~70m で "聞こえない距離" を切る)。
// 連続関数のまま 0 に落としたくないので、55m で 0.08 → 0 の段はあるが
// この音量では耳で切り替わりは聞こえない。
const AUDIBLE_RANGE = 55;
function distanceGain(dist){
  let d = 0;
  if (typeof dist === 'number'){
    if (!Number.isNaN(dist)) d = Math.max(0, dist); // Infinity のまま → 以下で 0 になる
  }
  if (d >= AUDIBLE_RANGE) return 0;
  const k = d / 16;
  return 1 / (1 + k * k);
}

// 撃つ音 — ノイズバースト + 低いブップ
// 回 50: 帯域とブップの周波数に少し random を足す。連射 8.7 発/秒が
// "同じ音の反復" に読めるのを防ぐ (音量と性質は従来どおり)。
export function sfxShoot(){
  if (!ctx) return;
  const t = now();
  const src = noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 250; f.Q.value = 0.8;
  const g = ctx.createGain();
  env(g, t, 0.002, 0.55, 0.1);
  src.connect(f).connect(g).connect(master);
  src.start(t, noiseOffset()); src.stop(t + 0.13);

  const o = ctx.createOscillator();
  o.type = 'square';
  o.frequency.setValueAtTime(210 + Math.random() * 25, t);
  o.frequency.exponentialRampToValueAtTime(60, t + 0.08);
  const g2 = ctx.createGain();
  env(g2, t, 0.002, 0.3, 0.08);
  o.connect(g2).connect(master);
  o.start(t); o.stop(t + 0.1);
}

// ボットの撃つ音 (少し異ならせる)。dist (m) で音量が下がり (回 20)、
// pan (-1..1) で左右に回る (2 周目)。遠いほど低域のこもりも入る (muffler)。
// 4 体のボットが同じ音量・同じ方向で鳴ると "全部自分の真横" になり、
// 距離も方角も読めない。近い敵ほど大きく、右から撃たれたらは右から聞こえる。
export function sfxBotShoot(dist, pan){
  if (!ctx) return;
  const vol = distanceGain(dist);
  if (vol <= 0.02) return; // 遠すぎる → 鳴らさない
  const t = now();
  const src = noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.2;
  const lp = muffler(vol);
  const g = ctx.createGain();
  env(g, t, 0.002, 0.22 * vol, 0.09);
  src.connect(f).connect(lp).connect(g);
  connectOut(g, pan);
  src.start(t, noiseOffset()); src.stop(t + 0.11);
}

// リロード — 2つのクリック。delay (秒) で全体を遅らせる (回 50: 空弾の乾いた音と
// 重ねないため)。手動の R は delay 0 = 従来どおり。
export function sfxReload(delay = 0){
  if (!ctx) return;
  const t = now() + (Number.isFinite(delay) && delay > 0 ? delay : 0);
  for (const [dt, freq] of [[0, 700], [0.55, 500]]){
    const o = ctx.createOscillator();
    o.type = 'triangle'; o.frequency.value = freq;
    const g = ctx.createGain();
    env(g, t + dt, 0.002, 0.25, 0.06);
    o.connect(g).connect(master);
    o.start(t + dt); o.stop(t + dt + 0.08);
  }
}

// 弾がなくなったカチャ (回 9: 乾いた機械音の 2 打に)。
// 回 50: "予備がある空" (hasReserve=true) と "予備のない弾なし" (false) を分ける。
//   予備あり: 従来どおりの乾いた 2 打 (+ 周波数の jitter)。リロードのクリックと繋がる
//   帯域なので "あとで込み込む" 読み。
//   予備なし: 低いドスン + 小さい乾いた 1 打。"これで終わり" の読みで、
//   自動リロードが起きないので音だけで詰みが伝わる。
export function sfxEmpty(hasReserve = true){
  if (!ctx) return;
  const t = now();
  if (hasReserve){
    // 2 打目をおさえて "からっ、っ" という手応え (回 9)。周波数は ±5% jitter。
    for (const [dt, peak, freq] of [[0, 0.22, 2600], [0.06, 0.12, 2000]]){
      const src = noiseSource();
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = freq * (0.95 + Math.random() * 0.1); f.Q.value = 1.6;
      const g = ctx.createGain();
      env(g, t + dt, 0.001, peak, 0.03);
      src.connect(f).connect(g).connect(master);
      src.start(t + dt, noiseOffset()); src.stop(t + dt + 0.04);
    }
  } else {
    // 予備なし: 低いドスン (lowpass ノイズ) + 小さい乾いた 1 打
    const src = noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 420;
    const g = ctx.createGain();
    env(g, t, 0.001, 0.16, 0.06);
    src.connect(f).connect(g).connect(master);
    src.start(t, noiseOffset()); src.stop(t + 0.08);
    const src2 = noiseSource();
    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass'; f2.frequency.value = 1500; f2.Q.value = 1.6;
    const g2 = ctx.createGain();
    env(g2, t + 0.02, 0.001, 0.09, 0.03);
    src2.connect(f2).connect(g2).connect(master);
    src2.start(t + 0.02, noiseOffset()); src2.stop(t + 0.06);
  }
}

// 当たり (敵に当たった) — 高いチク。
// 2 周目: 開始周波数に ±7% の jitter を足す。連射中に "同じ音の反復" に
// 読まれるのを防ぐ (撃つ音の回 50 と同じ考え。音量と性質は従来どおり)。
export function sfxHit(){
  if (!ctx) return;
  const t = now();
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(1300 + Math.random() * 200, t);
  o.frequency.exponentialRampToValueAtTime(850 + Math.random() * 100, t + 0.05);
  const g = ctx.createGain();
  env(g, t, 0.001, 0.3, 0.06);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.07);
}

// 自分が当たった — 低いドスン
export function sfxHurt(){
  if (!ctx) return;
  const t = now();
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(160, t);
  o.frequency.exponentialRampToValueAtTime(50, t + 0.15);
  const g = ctx.createGain();
  env(g, t, 0.004, 0.5, 0.18);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.2);
}

// 足音 — _FILTER 付きノイズの短いクリック
export function sfxStep(){
  if (!ctx) return;
  const t = now();
  const src = noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 500 + Math.random() * 200;
  const g = ctx.createGain();
  env(g, t, 0.002, 0.10, 0.05);
  src.connect(f).connect(g).connect(master);
  src.start(t, noiseOffset()); src.stop(t + 0.06);
}

// ダッシュ — 風切り
export function sfxDash(){
  if (!ctx) return;
  const t = now();
  const src = noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.Q.value = 2;
  f.frequency.setValueAtTime(400, t);
  f.frequency.exponentialRampToValueAtTime(2400, t + 0.25);
  const g = ctx.createGain();
  env(g, t, 0.03, 0.3, 0.25);
  src.connect(f).connect(g).connect(master);
  src.start(t, noiseOffset()); src.stop(t + 0.32);
}

// 数えの音 (回 14): 1 数字 1 打。数字が小さいほど高い (3:660 / 2:770 / 1:880)。
// 数えの終わりの sfxRoundStart (上昇 2 音) と混ざらない短い三角波。
export function sfxCountTick(n){
  if (!ctx) return;
  const t = now();
  const k = Math.min(3, Math.max(1, n | 0));
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = 660 + (3 - k) * 110;
  const g = ctx.createGain();
  env(g, t, 0.004, 0.28, 0.14);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.18);
}

// マップを選ぶ画面の UI 音 (G24): 短い三角波のブリップ。
// 数えの音 (sfxCountTick 660〜880) より一段高くとって区別する。
// 選択の移動でも "始めた"  confirming でも同じ音 (短 enough で混同しない)。
export function sfxUiSelect(){
  if (!ctx) return;
  const t = now();
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(990, t);
  o.frequency.exponentialRampToValueAtTime(1320, t + 0.06);
  const g = ctx.createGain();
  env(g, t, 0.004, 0.16, 0.09);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.12);
}

// "選べない" の音 (G24 2 周目): 低い 四角波の 2 打 (from sfxUiSelect の 高い
// 三角波 bridge と 明確に 別物)。準備中の マップを 数字キーで 押した時と
// クリックした時に 鳴らす (main.js)。短いので 選択音と 混同しない。
export function sfxUiDeny(){
  if (!ctx) return;
  const t = now();
  for (const [dt, f] of [[0, 240], [0.09, 170]]){
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(f, t + dt);
    const g = ctx.createGain();
    env(g, t + dt, 0.004, 0.1, 0.06);
    o.connect(g).connect(master);
    o.start(t + dt); o.stop(t + dt + 0.09);
  }
}

// ラウンドの始まり — 上昇する 2 音
export function sfxRoundStart(){
  if (!ctx) return;
  const t = now();
  for (const [dt, f1, f2] of [[0, 330, 440], [0.18, 440, 660]]){
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f1, t + dt);
    o.frequency.exponentialRampToValueAtTime(f2, t + dt + 0.12);
    const g = ctx.createGain();
    env(g, t + dt, 0.01, 0.3, 0.16);
    o.connect(g).connect(master);
    o.start(t + dt); o.stop(t + dt + 0.2);
  }
}

// 体力の箱の拾得 (回 29 / I27) — 上昇する 2 音の,chime。
// ラウンド開始の sfxRoundStart (330→440→660) と似せるが 1 音高く (520→660→990):
//   "得をした" 読みで、ラウンドの合図と混同しない。
export function sfxPickup(){
  if (!ctx) return;
  const t = now();
  for (const [dt, f1, f2] of [[0, 520, 660], [0.09, 660, 990]]){
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f1, t + dt);
    o.frequency.exponentialRampToValueAtTime(f2, t + dt + 0.1);
    const g = ctx.createGain();
    env(g, t + dt, 0.008, 0.24, 0.12);
    o.connect(g).connect(master);
    o.start(t + dt); o.stop(t + dt + 0.16);
  }
}

// ラウンドの終わり — 下降
export function sfxRoundEnd(){
  if (!ctx) return;
  const t = now();
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(440, t);
  o.frequency.exponentialRampToValueAtTime(110, t + 0.5);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 1200;
  const g = ctx.createGain();
  env(g, t, 0.02, 0.25, 0.55);
  o.connect(f).connect(g).connect(master);
  o.start(t); o.stop(t + 0.6);
}

// ゲームの勝ち / 負け
export function sfxGameWin(){
  if (!ctx) return;
  const t = now();
  const notes = [440, 550, 660, 880];
  notes.forEach((f, i) => {
    const o = ctx.createOscillator();
    o.type = 'triangle'; o.frequency.value = f;
    const g = ctx.createGain();
    env(g, t + i * 0.13, 0.01, 0.3, 0.25);
    o.connect(g).connect(master);
    o.start(t + i * 0.13); o.stop(t + i * 0.13 + 0.3);
  });
}
export function sfxGameLose(){
  if (!ctx) return;
  const t = now();
  const notes = [330, 262, 220, 110];
  notes.forEach((f, i) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = f;
    const g = ctx.createGain();
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass'; flt.frequency.value = 900;
    env(g, t + i * 0.16, 0.01, 0.22, 0.3);
    o.connect(flt).connect(g).connect(master);
    o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.35);
  });
}

// ボットが倒れた音。撃つ音と同じく距離で音量が下がる (回 20)、
// pan で左右に回る (2 周目)。倒れる音の開始 cutoff も距離で下げる
// (遠くの "ドッ&quot; はこもって聞こえる)。
export function sfxBotDown(dist, pan){
  if (!ctx) return;
  const vol = distanceGain(dist);
  if (vol <= 0.02) return;
  const t = now();
  const src = noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(400 + 1600 * vol, t);
  f.frequency.exponentialRampToValueAtTime(200, t + 0.25);
  const g = ctx.createGain();
  env(g, t, 0.005, 0.4 * vol, 0.25);
  src.connect(f).connect(g);
  connectOut(g, pan);
  src.start(t, noiseOffset()); src.stop(t + 0.28);
}

// ---- 環境音 (2 周目): 港の風 + 遠くの海 ----
// initAudio (最初のクリック/Enter) で一度だけ始まる。ループノイズ 2 層を
// ゆっくり動く LFO で揺らす: 風 (lowpass 300Hz 前後、突然風が吹くように
// cutoff と音量が揺れる) と 海 (bandpass 520Hz、よりゆっくり)。
// 音量のピークは ~0.07 で、撃つ音 (0.55) の 1/8 以下。コンプレッサの
// threshold (-10dB) にも届かないので、ゲーム音の前に出ない。
// 遊びには影響しない (音源は none、collider にも入れない)。
let ambient = null;
function startAmbient(){
  if (!ctx || ambient) return;
  const t = now();
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(master);

  // 風: ループノイズ → lowpass (LFO が cutoff を揺らす) → gain (別の LFO が揺らす)
  const wind = noiseSource();
  wind.loop = true;
  const wlp = ctx.createBiquadFilter();
  wlp.type = 'lowpass'; wlp.frequency.value = 300; wlp.Q.value = 0.4;
  const wg = ctx.createGain(); wg.gain.value = 0.05;
  const wlfo = ctx.createOscillator(); wlfo.frequency.value = 0.08; // ~12 秒ごとの突風
  const wlfoG = ctx.createGain(); wlfoG.gain.value = 130;
  wlfo.connect(wlfoG); wlfoG.connect(wlp.frequency);
  const wlfo2 = ctx.createOscillator(); wlfo2.frequency.value = 0.045;
  const wlfo2G = ctx.createGain(); wlfo2G.gain.value = 0.02;
  wlfo2.connect(wlfo2G); wlfo2G.connect(wg.gain);
  wind.connect(wlp); wlp.connect(wg); wg.connect(out);
  wind.start(t); wlfo.start(t); wlfo2.start(t);

  // 海: ループノイズ → bandpass → gain (よりゆっくり揺れる)
  const sea = noiseSource();
  sea.loop = true;
  const sbp = ctx.createBiquadFilter();
  sbp.type = 'bandpass'; sbp.frequency.value = 520; sbp.Q.value = 0.5;
  const sg = ctx.createGain(); sg.gain.value = 0.022;
  const slfo = ctx.createOscillator(); slfo.frequency.value = 0.11;
  const slfoG = ctx.createGain(); slfoG.gain.value = 0.01;
  slfo.connect(slfoG); slfoG.connect(sg.gain);
  sea.connect(sbp); sbp.connect(sg); sg.connect(out);
  sea.start(t); slfo.start(t);

  ambient = { out };
}

// テスト用: 環境音が始まっているか (node の smoke 検査から読む)
export function ambientActive(){ return !!ambient; }
