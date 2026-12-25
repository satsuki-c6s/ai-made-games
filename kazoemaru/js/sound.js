// sound.js - WebAudio の効果音 (I11・2周目)。
// 音は全部この file で合成する (外部の音・画像は使わない。RULES の決まり)。
// ここは絵の音だけ。計算 (rules.js) は触らない。
//
// 音のリスト:
//   jump(pan)      飛び移る (ぽよん + 着地の ぱち)
//   numberUp(v,pan) 数字が増える (数が大きいほど高い)
//   enemyFly(pan)  敵が ぽーんと飛ぶ (さがって遠ざかる)
//   gold(pan)      宝 (ちんころ + 高い きらっと)
//   mul(pan)       かけ算 (2 つの音が 1 つに 合わさる)
//   minus(pan)     引き算のわな (しゅんと縮む)
//   div(pan)       割り算のわな (ぱかっと半分)
//   win()          成功 (せいこうの 4 音 + 高い きらっと)
//   lose()         失敗 (おどけた すべる音 + ぷう)
//   toggleMute()   M キーで消す/つける
//
// 2周目 (回 45) で 良くした事:
//   - 声の管理を「上限を超えたら全部止め」から「優先度」付きにした。
//     win/lose (pri 3)・numberUp (pri 2) は 常に 残り、低い音 (pri 1) が
//     静かに 退場して 席を 譲る。 super重要な 音が 消えることは 無い。
//   - master の うしろに やわらかい compressor を 挟んだ。何音が 重なっても
//     割れない (ぱちんと ならせない)。
//   - 音を 左右に 回す (pan)。main.js が 部屋の 画面の 位置から 渡すので、
//     右の 部屋の 音は 右から 聞こえる。StereoPanner が 無い環境では 真ん中。
//   - numberUp の 高さの 幅を 広げた (1 → 300Hz・100万 → 1200Hz 前後)。
//     同じ音の 繰り返しが 機械くならないよう ごくわずかに ずらす (デチューン)。
//
// 音楽 (I26・2周目): export music = { start(place), stop(), isPlaying(), duck() }。
// 土地ごとに少し変える 短い明るい曲 (MUSIC 1〜5)。効果音より ずっと小さい
// (MUSIC_GAIN)。音楽は 声の 数 (MAX_VOICES) の 数に 入めない (効果音が 優先)。
// M で 消した ときは master が 0 に なるので 音楽も 消える。
//
// 3周目 (回 78) で 良くした事:
//   - 声の解放の セーフティネット: 声は onended でしかなかったが、
//     context が suspended の間 (currentTime が 凍る) は 発火しない。
//     漏れた声が MAX_VOICES を 埋め続けると 新しい音が 恒久的に
//     塞がれる ことが あり得た。各声に 「終わる 時刻 (end)」を 覚えさせ、
//     alloc のとき 時刻を 過ぎた声を 静かに 掃除する 網を 張った。
//   - M キーの ぱちん 直し: master の 音量を 即変更 していたのを
//     0.06 秒の ramp に した (切り替えの ときに パチッと 鳴らない)。
//   - numberUp の 连续の 上がり: 1.6 秒以内に 数字が 続くと 高さが
//     1 段階 (約 6%) ずつ 上がる (上限 +5 段階)。間が 空くと 戻る。
//     宝や かけ算が 続くと だんだん 高くなって 調子が 上がる 感じ。
//   - やわらかい 響き (エコー): 共有の ディレイ 1 本 (0.16 秒・
//     返し 0.22・湿り 0.12) を 効果音だけ に 差した。声の 数を 増やさない
//     (共有ノード)。createDelay が 無い環境では 無視 (従来どおり 真ん中)。
//
// I26 3周目 (回 93) で 良くした事 (音楽):
//   - 音楽に やわらかい ローパス (musicBus・3400Hz) を 掛けた。
//     曲が うしろ (奥) に 鳴り、効果音が 前に 出る。「効果音より 小さい」
//     を 音量だけで 無く 音色でも 守る。作れない環境は master に 直結。
//   - 琴の アルペジオ: 小節の 裏拍 (0.5 拍ずらし) に 和音の 音
//     (根の音+1 oct・根/5度/オクターブ/5度 を 巡る) を 静かに 鳴らす。
//     曲の 中声の 層が できる (和音の 受けは 小節ごとに そのまま)。
//   - 楽句の 詰め (fill): 4 ループに 1回、おわりの 2拍を 静かに 叩く
//     (低い  drum と 高い tap)。ループの 境が 聞こえる (明滅ではない)。
//   - 声の 数 (MAX_VOICES) と 効果音の 優先度は 無変更。
//
// 2周目 (回 60) で 良くした事:
//   - main.js に 繋いだ (1周目は 音の 作りだけ で 鳴る所が 無かった)。
//     startStage で 土地ごとの 曲を 流れ、勝ち/負けの ときは duck() で
//     少し 下げて 成功/失敗の 音を 立て、allClear と タイトルでは 止める。
//   - 曲を 3 層に した: メロディ (うしろに mel2 の 別フレーズを 交互に)
//     + 低い 支え + 小節ごとに やわらかい 和音の 受け (root と 5度)。
//   - 土地ごとの リズム: 草原/砂/雲の上は 静かな 拍 (shaker)、
//     きのこの森は わルツの 強弱、雪山の時計塔は チクタク (時計の 音)。
//   - メロディの 立ち上がりに ±6ms の ずれ (機械くならない。音の だけ)。
//   - duck(): 勝ち/負けの 瞬間に 音楽を 55% まで 下げて 1.4 秒で 戻す。

let ctx = null;          // AudioContext (初回の音のときだけ作る)
let master = null;       // 全体の音量
let muted = false;       // M で切り替え
const voices = [];       // いま鳴っている声 { g, pri, vol, end }
const MAX_VOICES = 10;   // 同時に鳴らす数の上限 (2周目: 8 → 10 + 優先度)
const MASTER_GAIN = 0.4;
let echoIn = null;       // 響きの 共有 送り (3周目。効果音だけ が 差す)
let musicBus = null;     // 音楽の ローパス (I26 3周目。作れなければ null)
let lastNumAt = -99;     // numberUp の 最後 の 時刻 (3周目: 连续)
let numCombo = 0;        // 连续の 段数 (0〜5。1.6 秒 空くと 0 に 戻る)

function ensureCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_GAIN;
    // やわらかい compressor: 何音が 重なっても 割れない (2周目)
    try {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 20;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.25;
      master.connect(comp);
      comp.connect(ctx.destination);
    } catch (e) {
      master.connect(ctx.destination);   // compressor が 無くても 鳴る
    }
    // やわらかい 響き (3周目): 共有の ディレイ 1 本。効果音の g だけが 差す。
    // 声の 数を 増やさない (共有ノード)。作れなければ 無視 (従来どおり)。
    try {
      if (ctx.createDelay) {
        const d = ctx.createDelay(0.5);
        d.delayTime.value = 0.16;
        const fb = ctx.createGain();
        fb.gain.value = 0.22;
        const wet = ctx.createGain();
        wet.gain.value = 0.12;
        d.connect(fb); fb.connect(d);   // 返し (フィードバック)
        d.connect(wet); wet.connect(master);
        echoIn = ctx.createGain();
        echoIn.gain.value = 0.35;
        echoIn.connect(d);
      }
    } catch (e) {
      echoIn = null;   // 響きが 無くても 鳴る
    }
    // 音楽の やわらかい ローパス (I26 3周目): 曲を うしろに 回し、
    // 効果音を 前に 出す。musicGain は ここを 通って master へ。
    // 作れない環境は musicBus = null (master 直結に 戻る)。
    try {
      if (ctx.createBiquadFilter) {
        musicBus = ctx.createBiquadFilter();
        musicBus.type = 'lowpass';
        musicBus.frequency.value = 3400;
        musicBus.Q.value = 0.4;
        musicBus.connect(master);
      }
    } catch (e) {
      musicBus = null;
    }
  } catch (e) {
    ctx = null;   // 音が無い環境でもゲームは動く (console に出さない)
  }
  return ctx;
}

function releaseVoice(rec) {
  const i = voices.indexOf(rec);
  if (i >= 0) voices.splice(i, 1);
}

// いちばん 低く重要度の 低い声を 静かに 退場させる (2周目: 席を譲る)
function retire(rec) {
  releaseVoice(rec);
  try {
    const now = ctx.currentTime;
    rec.g.gain.cancelScheduledValues(now);
    rec.g.gain.setValueAtTime(Math.max(0.0002, rec.g.gain.value), now);
    rec.g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
  } catch (e) { /* 無視 */ }
}

// 3周目: onended が 発火しなかった 声を 掃除する (セーフティネット)。
// context が suspended の間や、browser が event を 捨てたときに
// 声が 漏れて MAX_VOICESを 埋め続けるのを 防ぐ。時刻を 過ぎた声は
// 鳴り終わっている ので fade なしで 外す。
function sweepVoices(c) {
  const now = c.currentTime;
  for (let i = voices.length - 1; i >= 0; i--) {
    const v = voices[i];
    if (v.end != null && now >= v.end) voices.splice(i, 1);
  }
}

// 声を 1 つ 確保する。鳴らせないとき (muted・context 無し・上限で
// 優先度が 足りない) は null。確保できたら { g を 繋ぐ前 } の 記録。
function alloc(pri, vol) {
  if (muted) return null;
  const c = ensureCtx();
  if (!c) return null;
  const p = pri || 1;   // 優先度なしの音は 1 (低い音) として 扱う
  if (c.state === 'suspended') { try { c.resume().catch(() => {}); } catch (e) { /* 無視 */ } }
  sweepVoices(c);   // 3周目: 終わっている 声を 先に 掃除 (席を 空ける)
  if (voices.length >= MAX_VOICES) {
    // 上限にいっぱい: 新しい音の 優先度が いちばん低い声より 高いときだけ、
    // その声 (同優先度なら いちばん小さい音) を 退場させて 席を 譲る。
    let worst = null;
    for (const v of voices) {
      if (!worst || v.pri < worst.pri || (v.pri === worst.pri && v.vol < worst.vol)) worst = v;
    }
    if (!worst || p <= worst.pri) return null;
    retire(worst);
  }
  return { pri: p, vol: vol || 0 };
}

// 左右の 回し (pan: -1 左 … 1 右)。StereoPanner が 無い環境では 無視。
function makePanner(c, pan) {
  if (!pan) return null;
  try {
    if (!c.createStereoPanner) return null;
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    return p;
  } catch (e) { return null; }
}

// 1 つの音を鳴らす。type: osc の形。f0→f1: 周波数の移り。t: 何秒後から。
// dur: 長さ。vol: 大きさ。pan: 左右 (-1〜1)。pri: 優先度 (大きいほど 残りやすい)。
function tone(type, f0, f1, t, dur, vol, pan, pri) {
  const rec = alloc(pri, vol);
  if (!rec) return;
  const c = ctx;   // alloc の ensureCtx の 後で 取ります (初回の音で 安全に)
  const t0 = c.currentTime + t;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, f0), t0);
  if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  // やわらかい立ち上がり・払い (ぱちんと鳴らせない)
  const atk = Math.min(0.02, dur * 0.25);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  const p = makePanner(c, pan);
  if (p) { g.connect(p); p.connect(master); } else { g.connect(master); }
  if (echoIn) { try { g.connect(echoIn); } catch (e) { /* 無視 */ } }   // 3周目: 響き
  rec.end = t0 + dur + 0.05;   // 3周目: 終わる 時刻 (掃除の 網)
  voices.push(rec);
  osc.onended = () => { releaseVoice(rec); };
  try { osc.start(t0); osc.stop(t0 + dur + 0.02); } catch (e) { releaseVoice(rec); }
}

// ざっという音 (はっ・っ!)。filter の周波数を f0→f1 動かす。
function noise(t, dur, f0, f1, vol, pan, pri) {
  const rec = alloc(pri, vol);
  if (!rec) return;
  const c = ctx;   // alloc の ensureCtx の 後で 取ります
  const t0 = c.currentTime + t;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(Math.max(40, f0), t0);
  if (f1 && f1 !== f0) filter.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.02, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter); filter.connect(g);
  const p = makePanner(c, pan);
  if (p) { g.connect(p); p.connect(master); } else { g.connect(master); }
  if (echoIn) { try { g.connect(echoIn); } catch (e) { /* 無視 */ } }   // 3周目: 響き
  rec.end = t0 + dur + 0.05;   // 3周目: 終わる 時刻 (掃除の 網)
  voices.push(rec);
  src.onended = () => { releaseVoice(rec); };
  try { src.start(t0); src.stop(t0 + dur + 0.02); } catch (e) { releaseVoice(rec); }
}

// 鳴らしてよいときだけ fn を実行する (try/catch で音の事故をゲームに波及させない)。
// 声の 確保は tone/noise の alloc が 1 音ずつ 見るので、ここでの 判定は 無い。
function play(fn) {
  try { fn(); } catch (e) { /* 音が鳴れなくても無視 */ }
}

// ---------- 音楽 (I26) ----------
// 土地ごとに少し変える 短い明るい曲。声の 数 (MAX_VOICES) には 入れない
// (効果音が 優先)。master の うしろに 繋がるので M で 一緒に 消える。
const MUSIC_GAIN = 0.09;   // 効果音 (最大 0.30 × master) より小さい

function midiHz(n) { return 440 * Math.pow(2, (n - 69) / 12); }

// mel: 1 音 1 拍 (0 は 休み)。mel2: 交互に 流れる 別フレーズ (同じ 長さ)。
// bass: 2 拍 1 音 (うしろで 支える 低い音)。chords: 小節ごとの 根の音
// (root と 5度を やわらかく 重ねる)。rhythm: 土地ごとの 拍の 形
// ('flat'=静かな 拍 / 'waltz'=3 拍子の 強弱 / 'tock'=チクタク の 時計)。
// 土地ごとに 速さ・形・音が 違う (草原=明るい 朝 / 砂=あったかい 昼 /
// きのこ=3 拍子の わルツ / 雪山=ゆっくりした 時計 / 雲の上=夕焼けの 金)。
const MUSIC = {
  1: { bpm: 116, wave: 'triangle',   // 草原: 明るい 朝 (ハ長調)
       mel:  [72, 76, 79, 76, 81, 79, 76, 74, 72, 74, 76, 79, 76, 74, 72, 0],
       mel2: [76, 79, 84, 79, 81, 79, 76, 74, 72, 74, 76, 79, 81, 79, 76, 0],
       bass: [48, 55, 53, 55, 48, 55, 53, 55],
       chords: [48, 53, 55, 48], rhythm: 'flat' },
  2: { bpm: 108, wave: 'triangle',   // 砂の市場: あったかい 昼 (ニ長調)
       mel:  [74, 78, 81, 78, 83, 81, 78, 76, 74, 76, 78, 81, 78, 76, 74, 0],
       mel2: [78, 81, 86, 81, 83, 81, 78, 76, 74, 76, 78, 81, 83, 81, 78, 0],
       bass: [50, 57, 55, 57, 50, 57, 55, 57],
       chords: [50, 55, 57, 50], rhythm: 'flat' },
  3: { bpm: 126, wave: 'sine',       // きのこの森: 3 拍子の わルツ (ト長調・4 小節)
       mel:  [67, 71, 74, 76, 74, 71, 72, 76, 79, 74, 71, 67],
       mel2: [67, 71, 74, 76, 74, 71, 72, 76, 79, 76, 74, 71],
       bass: [43, 50, 52, 59, 48, 55],
       chords: [43, 48, 50, 48], rhythm: 'waltz' },
  4: { bpm: 84,  wave: 'sine',       // 雪山の時計塔: ゆっくりした 晴れ (ヘ長調)
       mel:  [77, 79, 81, 84, 81, 79, 77, 0, 74, 77, 79, 82, 79, 77, 74, 0],
       mel2: [77, 79, 81, 84, 86, 84, 81, 79, 77, 79, 81, 84, 81, 79, 77, 0],
       bass: [41, 48, 43, 50, 41, 48, 43, 50],
       chords: [41, 46, 41, 46], rhythm: 'tock' },
  5: { bpm: 96,  wave: 'triangle',   // 雲の上の城: 夕焼けの 金 (イ長調)
       mel:  [69, 73, 76, 81, 79, 76, 73, 71, 69, 73, 76, 81, 83, 81, 76, 0],
       mel2: [69, 73, 76, 81, 83, 81, 76, 73, 74, 78, 81, 86, 83, 81, 76, 0],
       bass: [45, 52, 50, 57, 45, 52, 50, 57],
       chords: [45, 50, 47, 45], rhythm: 'flat' },
};

let musicWanted = 0;       // 鳴らしたい 土地 (0 = 止める)
let musicTimer = null;     // 次の ループを 予約する timer
let musicGain = null;      // 今の ループの 音量 (始まるたびに 作り直す)
let musicLoopCount = 0;    // 何ループ鳴らしたか (mel と mel2 を 交互に)
let musicNoiseBuf = null;  // 拍の ざっつ用に 共用の 短い ノイズ (1 ループ 何十回でも 再使用)

// 音楽の 1 音 (tone と ちがう: master ではなく musicGain に 繋ぎ、
// 声の 数 を 増やさない)
function musicTone(wave, f, t, dur, vol) {
  const c = ctx;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(Math.max(20, f), t);
  const atk = Math.min(0.03, dur * 0.3);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(musicGain);
  try { osc.start(t); osc.stop(t + dur + 0.02); } catch (e) { /* 無視 */ }
}

// 拍の ざっつ (shaker/チクタク)。musicTone と 同じく musicGain に 繋ぐので
// 声の 数 を 増やさない。ノイズは 1 枚 共用 (ループごとに 作り直さない)。
function musicNoise(t, dur, f, q, vol) {
  const c = ctx;
  if (!musicNoiseBuf) {
    const len = Math.max(1, Math.floor(c.sampleRate * 0.12));
    musicNoiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = musicNoiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = musicNoiseBuf;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = f;
  filter.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter); filter.connect(g);
  g.connect(musicGain);
  try { src.start(t); src.stop(t + dur + 0.02); } catch (e) { /* 無視 */ }
}

// 土地ごとの 拍 (すべて 効果音より ずっと小さい)。明滅ではなく 音の 強弱。
function scheduleMusicRhythm(m, t0, beat, beats) {
  if (m.rhythm === 'waltz') {
    // 3 拍子: 小節の 頭が 強うしろ 2 拍が 弱 (きのこの森)
    for (let i = 0; i < beats; i++) {
      const strong = i % 3 === 0;
      musicNoise(t0 + i * beat, 0.05, strong ? 900 : 2400, 1.5, strong ? 0.055 : 0.028);
    }
  } else if (m.rhythm === 'tock') {
    // チクタク: 低い トク と 高い チク が 交互 (雪山の 時計塔)
    for (let i = 0; i < beats; i++) {
      if (i % 2 === 0) musicNoise(t0 + i * beat, 0.045, 700, 2.5, 0.05);
      else musicNoise(t0 + i * beat, 0.035, 2600, 2.5, 0.035);
    }
  } else {
    // flat: 静かな 砂の 振る 音 (草原・砂の市場・雲の上)
    for (let i = 0; i < beats; i++) {
      musicNoise(t0 + i * beat, 0.04, 5200, 1.2, i % 4 === 0 ? 0.03 : 0.018);
    }
  }
}

// 1 ループを 全部 スケジュールして、おわりの 少し手前で 次の ループを 予約する。
// ループごとに 新しい musicGain を 作るので、stop した 後の 古い 音が
// 再び 鳴らない。
function scheduleMusicLoop(place) {
  const c = ensureCtx();
  if (!c || !musicWanted) return;
  if (c.state === 'suspended') {
    //  gesture の 前で 鳴らせない 時は 少し待って から 試す
    try { c.resume().catch(() => {}); } catch (e) { /* 無視 */ }
    musicTimer = setTimeout(() => {
      musicTimer = null;
      if (musicWanted === place) scheduleMusicLoop(place);
    }, 300);
    return;
  }
  const m = MUSIC[place] || MUSIC[1];
  const beat = 60 / m.bpm;
  const t0 = c.currentTime + 0.08;
  try {
    musicGain = c.createGain();
    musicGain.gain.value = MUSIC_GAIN;
    musicGain.connect(musicBus || master);   // I26 3周目: ローパスを 通す
    // メロディ: mel と mel2 を 交互に (同じ 曲が 延々でも 機械くならない)。
    // 立ち上がりに ±6ms の ずれ (音の だけ。計算には 関与しない)。
    const loopNo = musicLoopCount;
    const mel = (m.mel2 && loopNo % 2 === 1) ? m.mel2 : m.mel;
    musicLoopCount++;
    for (let i = 0; i < mel.length; i++) {
      const n = mel[i];
      if (n) musicTone(m.wave, midiHz(n), t0 + i * beat + (Math.random() - 0.5) * 0.012, beat * 0.85, 0.5);
    }
    for (let i = 0; i < m.bass.length; i++) {
      const n = m.bass[i];
      if (n) musicTone('sine', midiHz(n), t0 + i * beat * 2, beat * 1.7, 0.32);
    }
    // 小節ごとの やわらかい 和音の 受け (root と 5度。曲の 土台が 太る)
    if (m.chords) {
      const barBeats = m.rhythm === 'waltz' ? 3 : 4;
      for (let i = 0; i * barBeats < mel.length; i++) {
        const root = m.chords[i % m.chords.length];
        const ts = t0 + i * barBeats * beat;
        musicTone('sine', midiHz(root), ts, beat * barBeats * 0.9, 0.10);
        musicTone('sine', midiHz(root + 7), ts, beat * barBeats * 0.9, 0.06);
      }
      // 琴の アルペジオ (I26 3周目): 裏拍に 和音の 音 (根の音の 1 oct 上を
      // 根/5度/オクターブ/5度 で 巡る) を 静かに。小節を 超えて 続き、
      // メロディの 裏に からむらのある 中声の 層が できる。
      const arp = [0, 7, 12, 7];
      for (let i = 0; i * barBeats < mel.length; i++) {
        const root = m.chords[i % m.chords.length];
        for (let b = 0; b < barBeats; b++) {
          const n = root + 12 + arp[(i * barBeats + b) % arp.length];
          musicTone('sine', midiHz(n), t0 + (i * barBeats + b + 0.5) * beat, beat * 0.42, 0.055);
        }
      }
    }
    // 楽句の 詰め (I26 3周目): 4 ループに 1回、おわりの 2拍を 静かに 叩く。
    // ループの 境が 聞こえて 曲が 「続き続ける 物」では 無く「かたまる 物」になる。
    if (loopNo % 4 === 3) {
      musicNoise(t0 + (mel.length - 2) * beat, 0.10, 380, 2.2, 0.065);
      musicNoise(t0 + (mel.length - 1) * beat, 0.05, 2400, 2.5, 0.045);
    }
    scheduleMusicRhythm(m, t0, beat, mel.length);
    const loopMs = m.mel.length * beat * 1000;
    musicTimer = setTimeout(() => {
      musicTimer = null;
      if (musicWanted === place) scheduleMusicLoop(place);
    }, Math.max(200, loopMs - 150));
  } catch (e) {
    musicTimer = null;   // 鳴れなくても ゲームは 動く
  }
}

// 勝ち/負けの 瞬間に 音楽を 少し 下げて 成功/失敗の 音を 立てる
// (scale: 何割まで 下げるか。dur: 何秒で 元へ 戻るか)。
function duckMusic(scale, dur) {
  const c = ctx;
  if (!c || !musicGain) return;
  try {
    const g = musicGain.gain;
    const now = c.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0002, g.value), now);
    g.linearRampToValueAtTime(MUSIC_GAIN * (scale || 0.55), now + 0.12);
    g.linearRampToValueAtTime(MUSIC_GAIN, now + (dur || 1.4));
  } catch (e) { /* 無視 */ }
}

function startMusic(place) {
  const p = place || 1;
  if (musicWanted === p && musicGain) return;   // 同じ 土地: 流し続ける
  stopMusic(0.15);
  musicWanted = p;
  const c = ensureCtx();
  if (!c) return;   // 音が無い環境でも ゲームは 動く
  if (c.state === 'suspended') { try { c.resume().catch(() => {}); } catch (e) { /* 無視 */ } }
  scheduleMusicLoop(p);
}

function stopMusic(fade) {
  musicWanted = 0;
  if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
  const c = ctx;
  const g = musicGain;
  musicGain = null;
  if (!c || !g) return;
  const f = fade || 0.25;
  try {
    g.gain.setValueAtTime(g.gain.value, c.currentTime);
    g.gain.linearRampToValueAtTime(0.0001, c.currentTime + f);
    setTimeout(() => { try { g.disconnect(); } catch (e) { /* 無視 */ } }, (f + 0.2) * 1000);
  } catch (e) { /* 無視 */ }
}

export const music = {
  start(place) { try { startMusic(place); } catch (e) { /* 無視 */ } },
  stop() { try { stopMusic(); } catch (e) { /* 無視 */ } },
  duck(scale, dur) { try { duckMusic(scale, dur); } catch (e) { /* 無視 */ } },
  isPlaying() { return musicWanted !== 0; },
};

export const sfx = {
  // 飛び移る: ぽよん (さがって上がる 2音) + 着地の ぱち (2周目)
  jump(pan) {
    play(() => {
      tone('sine', 280, 480, 0, 0.10, 0.30, pan);
      tone('sine', 480, 620, 0.07, 0.08, 0.22, pan);
      noise(0.42, 0.05, 700, 300, 0.06, pan);   // 着地 (0.45 秒の 飛びの すき)
    });
  },

  // 数字が増える: 数が大きいほど高い。「ぽん」とはねる 2音 + 高い きらっと (2周目)。
  // 高さは log10 で抑えた幅 (2周目: 1 → 300Hz 前後・100 → 475・10000 → 750・
  // 100万 → 1200 前後)。同じ音を 繰り返しても 機械くならないよう ±1.5% ずらす。
  // 3周目: 1.6 秒以内に 続くと 1 段階 (約 6%) ずつ 上がる (上限 +5 段階)。
  numberUp(v, pan) {
    play(() => {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      if (now - lastNumAt <= 1.6) numCombo = Math.min(5, numCombo + 1);
      else numCombo = 0;
      lastNumAt = now;
      const base = 300 * Math.pow(2, Math.min(6, Math.log10(Math.max(1, v))) * 0.33);
      const f = base * Math.pow(2, numCombo / 12);   // 连续の 上がり (3周目)
      const det = 1 + (Math.random() - 0.5) * 0.03;
      tone('triangle', f * det, f * det, 0, 0.09, 0.30, pan, 2);
      tone('triangle', f * 1.5 * det, f * 1.5 * det, 0.06, 0.12, 0.26, pan, 2);
      tone('sine', f * 2 * det, f * 2 * det, 0.12, 0.10, 0.09, pan, 2);
    });
  },

  // 敵が ぽーんと飛ぶ: さがって遠ざかる音 + からっと風
  enemyFly(pan) {
    play(() => {
      tone('sine', 780, 190, 0, 0.45, 0.20, pan);
      noise(0, 0.4, 1600, 300, 0.10, pan);
    });
  },

  // 宝: ちん、ころ、きらっと (2周目: 高い 3音めを 静かに 足した)
  gold(pan) {
    play(() => {
      tone('triangle', 988, 988, 0, 0.09, 0.26, pan);
      tone('triangle', 1319, 1319, 0.08, 0.16, 0.26, pan);
      tone('sine', 1976, 1976, 0.16, 0.12, 0.10, pan);
    });
  },

  // かけ算: 2 つの音が離れていて、1 つの音に 合わさって上がる
  mul(pan) {
    play(() => {
      tone('triangle', 392, 784, 0, 0.32, 0.24, pan);
      tone('triangle', 588, 784, 0, 0.32, 0.24, pan);
      tone('triangle', 784, 784, 0.30, 0.14, 0.26, pan);
    });
  },

  // 引き算のわな: しゅんと 縮む (さがって 細くなる)
  minus(pan) {
    play(() => {
      tone('triangle', 520, 130, 0, 0.34, 0.26, pan);
    });
  },

  // 割り算のわな: ぱかっと 半分 (2 つに 割れる 短い音)
  div(pan) {
    play(() => {
      tone('square', 330, 300, 0, 0.07, 0.14, pan);
      tone('square', 220, 190, 0.09, 0.09, 0.14, pan);
      noise(0, 0.06, 900, 500, 0.08, pan);
    });
  },

  // 成功: せいこうの 4 音 (ど・み・そ・ど↑) + 高い きらっと 2 つ (2周目)。
  // 優先度 3: 上限に いっぱいでも 必ず 鳴る (低い音が 席を 譲る)。
  win() {
    play(() => {
      tone('triangle', 523, 523, 0.00, 0.12, 0.26, 0, 3);
      tone('triangle', 659, 659, 0.12, 0.12, 0.26, 0, 3);
      tone('triangle', 784, 784, 0.24, 0.12, 0.26, 0, 3);
      tone('triangle', 1047, 1047, 0.36, 0.30, 0.30, 0, 3);
      tone('sine', 1568, 1568, 0.52, 0.14, 0.10, 0, 3);
      tone('sine', 2093, 2093, 0.62, 0.18, 0.08, 0, 3);
    });
  },

  // 失敗: すべる 音 (おどけて。こわくしない) + ぷう (2周目)。優先度 3。
  lose() {
    play(() => {
      tone('triangle', 392, 330, 0.00, 0.16, 0.24, 0, 3);
      tone('triangle', 330, 262, 0.16, 0.16, 0.24, 0, 3);
      tone('triangle', 262, 98, 0.32, 0.45, 0.26, 0, 3);
      noise(0.55, 0.12, 500, 200, 0.07, 0, 3);   // ぷう (おどけ)
    });
  },

  // M キー: 音を消す/つける。true なら「消した」。
  // 3周目: 音量を 0.06 秒で ゆらして 切り替える (ぱちん を 鳴らせない)。
  toggleMute() {
    muted = !muted;
    const v = muted ? 0 : MASTER_GAIN;
    try {
      if (ctx && master) {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(master.gain.value, now);
        master.gain.linearRampToValueAtTime(v, now + 0.06);
      }
    } catch (e) {
      try { if (master) master.gain.value = v; } catch (e2) { /* 無視 */ }
    }
    return muted;
  },
  isMuted() { return muted; },
};