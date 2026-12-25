// audio.js — WebAudio の効果音 (回12・回48 で 2 周目・回82 で 3 周目)。音源は全部その場で合成 (外部の音は使わない)。
//
// 音の一覧 (play の名前):
//   poton   — 小物が落ちる (ぽとん・size が小さいほど高い・少しだけ揺らぐ)
//   dosun   — 大きい物が落ちる (どすん・size が大きいほど低い・低い余韻と部屋の反響)
//   wobble  — 大きすぎる物が縁で揺れる (きしみ・連打しないよう間隔あり)
//   grow    — 物が穴へ沈んで育つ (音程は连续で 1 段ずつ上がる — ART「音が 1 段上がる」)
//   goal    — 目標達成 (面のくりあ・三音アルペジオ + 上へ走るキラリ)
//   tick10  — 残り 10 秒 (上がる 2 ビープ + 低い地)
//   lose    — 負け (下へ沈む三音 + 低い drone)
//   count   — つづける よびの 数字 (回135・上がるほど高い 4 音 + 低い地)
//
// 回48 の 2 周目 (前の周より一段良く):
//   - master の前にコンプレッサー (何個でも落としても割れない)
//   - 落ちる音は size で音程 (小物 ぽとんは高い・大きい どすんは低い) + ±数% の揺らぎ
//     (連打しても機械くわしくない)
//   - poton に木の打撃と空洞の共鳴 / dosun に低い余韻と 0.1 秒後の薄い反響
//   - goal に上の声部とキラリ / tick10 に低い地 / lose に drone
//   - 音程の式 (potonPitch / dosunPitch / fallKindFor) は純関数にして node で試せる
//
// 回82 の 3 周目 (前の周より一段良く):
//   - 重い音に 主観的な重さ: dosun に サブの重なり (44→30Hz) と 2 回目の薄い反響
//   - poton に 収まり (0.055 秒後の很小的な 2 回目の接触) と やわらかい 土の「とっ」
//   - wobble を「きしみ」に: 下→上へ 曲がる 2 打 + 低い うなり (120→96Hz)
//   - grow に 泡の「ぶにょ」(低い 丸い 裏声) と 连续 2 以上での キラリ (段が 高いほど 明るい)
//   - goal に 根の C4 (重さ) と アルペジオの後の 3 音の 持続コード (C-E-G の ゆるい 高鳴り)
//   - tick10 に 3 回目の 高い ビープ (D6) と 心拍のような 低い 2 打
//   - lose に 風が 抜ける ような デチューンした 2 声の 下滑き + 締めの 低い 一打
//   - 優先 voice gate (PRIO): goal / tick10 / lose は 優先 1。門が 満杯のとき
//     一番 古い 優先 0 の 声を 追い払って (40ms の フェードで) 必ず 鳴らす。
//     同時の 上限 (MAX_VOICES 10) は 守ったまま — 追い出された 声は 消える。
//   - 各 play は 声ごとの gain バスを通す (追い払いの フェードに 使う)。
//   - wobble の クールダウンを voice の 予約の 前に 見る (満杯の 予約を 無駄に しない)。
//
// 音楽 (回29・回64 で 2 周目・回98 で 3 周目): 面ごとに少し違う短い曲をループで流す (SONGS)。
//   回64 の 2 周目 (前の周より一段良く):
//   - 曲ごとの B 句 (melodyB) を A/B でくり返し、ループが単調に進まない
//   - 残り 10 秒の速さ上げは段差ではなく なめらかな加速 (mus.target)
//   - 面の始めは 1.0 秒のフェードイン / 止めるときは 0.35 秒のフェードアウト
//     (面の切り替えや一時停止で曲がポキッと途切れない)
//   効果音より小さく (MUSIC_VOL 0.10)。play 中だけ鳴らし、面のくりあ・負け・
//   タイトルでは止める。音楽は voice gate を通さない (効果音の上限を塞がない)。
//
// 回98 の 3 周目 (前の周より一段良く):
//   - 和音 (chords): 各曲に 4 つの和音 (4 歩ごと)。低音は 和音の 根の 1 オクターブ
//     下 (bass[4n] === chords[n][0] - 12 を test で固定) なので、旋律と低音が
//     はすにならず "ひとつの曲" に 聞こえる。
//   - 拍 (pad): 和音の 3 音を やわらかい 正弦波で 静かに 長く (PAD_VOL 0.11)。
//     旋律より ずっと 下なので 曲が 横に 広がり、面の 性格が 出る。
//   - アルペジオ (arp): 面 1・3・5 だけ 高い 和音音を 静かに 散らす (ARP_VOL 0.13)。
//     面 2・4 (港と 雪の里) は 付けない — 面の 差が はっきり 出る。
//   - 余韻 (space): 面ごとに 違う 短い ディレイ (0.19〜0.42 秒・戻り 0.22・
//     ローパス 2200Hz)。雪の里は 長く 広げ、ビルの街は 短く 締める。
//   - 人間くささ (humanize): 打点 ±12ms・大きさ ±9% を 歩と 声ごとの 決まった
//     値で ずらす (Math.random では なく 純関数なので node で 再現できる)。
//   - 残り 10 秒の 加速を 段差から 勾配へ: musicRateFor は 10 秒で 1.0、
//     0 秒で HURRY_RATE (1.42) まで 一直線に 上がる (突然 飛ばない)。
//     加速の 途中では 打鍵が 2 歩に 1 回 へ 密になり、旋律も 数% 強くなる。
//     大きさは MUSIC_VOL のまま — 効果音より 小さい。
//
// 同時に鳴らす数には上限がある (voice gate)。M でミュート。
//
// 回116 の 4 周目 (前の周より一段良く):
//   - 位置 (pan): 落ちる音と 揺れる音を 穴の 左右の 位置へ 置く
//     (StereoPanner・無ければ 中央のまま)。カメラは +z 側から -z 側を 見るので
//     画面右 = +x = pan 正。物の 落ちる 方が  audible に 場所を 持つ。
//     panFor (純関数) は 穴からの ずれ (m) を -1〜1 へ 丸める。
//   - きしみの 低音 linked: wobble に 物の 大きさを 渡せるように
//     (大きい物ほど 低い きしみ — wobblePitch は potonPitch と 同じ 考え方)。
//   - 音楽の duck: 重要な音 (goal/tick10/lose) が 鳴る時だけ 曲を
//     DUCK_LEVEL (0.45) まで 0.07 秒で 下げ、0.9 秒後にもどす。
//     残り10秒の ビープが 曲に 埋もれない (止めない — 面は 続く)。
//   - 音の 立ち上がりに 4ms の attack (tone/noise とも): 開始時の
//     クリックノイズを 防ぐ (指数ランプは 0 から 始められないので 0.0001 から)。
//
// 回66 の 2 周目 (前の周より一段良く):
//   - 一時停止で 曲の 位置を 持ち越す (pauseMusic / resumeMusic):
//     つづけたら 止まった 所 (B 句の 途中でも) から フェードインで 戻る
//   -ミュート 切り替えは 60ms の ramp (即座の 0/0.5 飛ばしの クリックを 防ぐ)
//   - setMuted で 起動時の 設定 思い出し (main.js が localStorage を 預かる)
// node の test から使える純関数 (makeVoiceGate / comboPitch / potonPitch /
// dosunPitch / fallKindFor / jitter / panFor / wobblePitch / potonVol /
// throttleFor / growBodyFor / SONGS / musicRateFor) を切り出してある。

// 回132 の 4 周目 (前の周より一段良く):
//   - 応酬 (response): 面の旋律の 休み (0 の歩) に だけ 返答する
//     やわらかい 2 声目。面ごとの 別の 一行 (response) なので
//     「面の曲が 少し違う」が 旋律の 呼び答えまで 進む。
//     鳴る音は その歩の 和音の 音だけ・旋律より下 (test/music4 が 固定)。
//     respWave で 面の 性格 (港と 町と 雪は sine・遊園地と 街は triangle)。
//   - 残り 10 秒の 加速を一段 深く: 最後の 方 (hurry > HURRY_HAT_FULL)
//     では 打鍵が 毎歩 になる・余韻の 広がり (SPACE_WET) が
//     SPACE_WET_HURRY ぶん 広がる・応酬も RESP_HURRY ぶん 強くなる。
//     大きさは MUSIC_VOL のまま — 効果音より 小さい。
//
// 回151 の 5 周目 (前の周より一段良く):
//   - 同じ音の しきい (THROTTLE): poton / dosun / grow は THROTTLE 秒の
//     間を 置いてから 同じ名を 再び鳴らす (列の 連鎖や 相手が 同時で
//     落とした時にも 混合が 音の 壁に ならない)。優先 1 の 知らせ
//     (goal / tick10 / lose) は しきない。声の 門 (MAX_VOICES 10) は
//     従来どおり — しきいも 門も 超えた 音は 鳴らない。
//   - poton の 大きさが 大きいほど やや強く (potonVol): 小物の 帯で
//     「大きい物は ずしん」が 音の 大きさまで 進む (範囲 0.37〜0.5)。
//   - dosun に 破片: 衝突のあと 穴へ 落ちる物の かすかな 2 回
//     (着地の 重さのうしろに 砂と 小石の 音)。
//   - wobble に こすれの 摩擦: バンドパスの ノイズの きしみ
//     (木が 縁を こする 質感)。うなりと 2 打は 従来どおり。
//   - grow に 物の 体 (growBodyFor): 育った物の size を 渡すと
//     低い 重い 音が 1 足る (大きい物ほど 低い・重たい ぶにょ)。
//     main.js が 落ちた物の size を 渡す (店の 札と 星の チャイムは
//     size 無し = 従来どおり)。
//   - goal に 低オクターブの 根 (温かみ) / tick10 の ビープに
//     機械的な .tick (ノイズ) / lose に 風が 抜ける 息 (低い ノイズ)。
//     7 音すべてに 1 段 乗る。M の ミュートと 上限は 変えない。
//
// 同時に鳴らせる声の上限 (超えた新しい音は鳴らさない)
export const MAX_VOICES = 10;

// --- 音楽の曲 (回29・回64 で B 句・回98 で 和音と アルペジオ。純データなので node で試せる) ---
// 各曲は 16 歩 (8分音符) のループ。melody / melodyB / bass / arp は MIDI ノート (0 = 休み)。
//   bpm     — 速さ (80〜130)
//   wave    — 旋律の波形 (面の性格)
//   hat     — 真ん中の歩に小さな打鍵音 (リズムの感じ)
//   bassVol — 低音の大きさ
//   melodyB — B 句 (回64)。同じ調の別の 16 歩。A/B/A/B と 1 周ずつ 切り替わるので
//             ループが 2 小節ごとに 発展する (同じ 16 歩の延々 同じ にならない)。
//   chords  — 和音 4 つ (回98)。4 歩 (2 拍) ごとに 1 つ。低音は 根の 1 オクターブ下
//             (bass[4n] === chords[n][0] - 12 を test で固定) なので 旋律と 低音が
//             はすにならず、拍 (pad) も 同じ 和音を 静かに 支える。
//   arp     — 高い 和音音の 散らし (回98・面 1/3/5 だけ)。0 = 休み。
//   arpOct  — アルペジオを 和音の 音から 何 半音 上へ 置くか (12 か 24)。
//   space   — ディレイの 長さ (秒・回98)。面の 広がり (雪は 長く・街は 短く)。
//   response — 応酬の 一行 (回132)。旋律の 休み (melody と melodyB が
//             ともに 0) の歩に だけ 返る やわらかい 声。鳴る音は
//             その歩の 和音の 音名だけ・旋律より下・低音より上
//             (test/music4 が 固定)。面の 呼び答えが 違うので
//             「面の曲が 少し違う」が 旋律の かたちまで 進む。
//   respWave — 応酬の 波形 (面の 性格)。無ければ sine。
export const SONGS = {
  // 面1 町と広場 — ハ長調の pentatonic (五音階)。はねる三角波 (若草とれんが)
  1: {
    bpm: 112, wave: 'triangle', hat: true, bassVol: 0.5, space: 0.26,
    melody: [72, 0, 76, 79, 0, 81, 79, 76, 72, 0, 74, 76, 74, 0, 72, 0],
    melodyB: [79, 0, 81, 84, 0, 81, 79, 76, 74, 0, 76, 74, 72, 0, 0, 0],
    bass:   [48, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0, 45, 0, 0, 0],
    chords: [[60, 64, 67], [57, 60, 64], [55, 59, 62], [57, 60, 64]], // C / Am / G / Am
    arp:    [0, 84, 0, 91, 0, 81, 0, 88, 0, 86, 0, 79, 0, 84, 0, 88],
    arpOct: 24,
    // 応酬: 旋律の 休み (1/4/9/13/15) に C の 3 度と 根が 静かに 返る
    response: [0, 67, 0, 0, 64, 0, 0, 0, 0, 62, 0, 0, 0, 64, 0, 60],
    respWave: 'sine',
  },
  // 面2 港 — のんきでゆっくりした曲 (ニの音)。やわらかい正弦波 (青緑と帆の白)
  2: {
    bpm: 96, wave: 'sine', hat: false, bassVol: 0.55, space: 0.34,
    melody: [62, 0, 0, 65, 0, 69, 0, 0, 67, 0, 65, 0, 62, 0, 0, 0],
    melodyB: [69, 0, 0, 72, 0, 69, 0, 67, 65, 0, 62, 0, 65, 0, 0, 0],
    bass:   [38, 0, 0, 0, 41, 0, 0, 0, 43, 0, 0, 0, 41, 0, 0, 0],
    chords: [[50, 53, 57], [53, 57, 60], [55, 59, 62], [53, 57, 60]], // Dm / F / G / F
    // 応酬: のんきな 港は 休みが 長いぶん 6 回 返る (Dm/F/G の 3 度)
    response: [0, 57, 0, 0, 57, 0, 60, 0, 0, 62, 0, 59, 0, 0, 57, 0],
    respWave: 'sine',
  },
  // 面3 遊園地 — へ長調。はねるオクターブ (桃と黄)
  3: {
    bpm: 126, wave: 'triangle', hat: true, bassVol: 0.5, space: 0.22,
    melody: [72, 0, 77, 0, 81, 0, 77, 72, 74, 0, 77, 0, 81, 79, 77, 0],
    melodyB: [81, 0, 77, 74, 72, 0, 74, 77, 79, 0, 81, 0, 84, 0, 81, 0],
    bass:   [41, 0, 0, 0, 46, 0, 0, 0, 48, 0, 0, 0, 46, 0, 0, 0],
    chords: [[53, 57, 60], [58, 62, 65], [60, 64, 67], [58, 62, 65]], // F / Bb / C / Bb
    arp:    [0, 69, 0, 72, 0, 74, 0, 77, 0, 76, 0, 79, 0, 74, 0, 70],
    arpOct: 12,
    // 応酬: 遊園地は 旋律の 休み (1/5/9/11/15) に 5 回 (F/Bb/C の 音)
    response: [0, 57, 0, 0, 0, 62, 0, 0, 0, 64, 0, 67, 0, 0, 0, 62],
    respWave: 'triangle',
  },
  // 面4 雪の温泉の里 — イ短調の pentatonic。ゆっくりまばらな正弦波 (青い影と橙の灯)
  4: {
    bpm: 84, wave: 'sine', hat: false, bassVol: 0.55, space: 0.42,
    melody: [69, 0, 0, 0, 72, 0, 0, 76, 0, 0, 72, 0, 69, 0, 0, 0],
    melodyB: [76, 0, 0, 79, 0, 0, 76, 72, 69, 0, 72, 0, 76, 0, 0, 0],
    bass:   [45, 0, 0, 0, 41, 0, 0, 0, 43, 0, 0, 0, 45, 0, 0, 0],
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [57, 60, 64]], // Am / F / G / Am
    // 応酬: 雪の里は まばらに 5 回 (Am/F/G の 根と 3 度)
    response: [0, 60, 0, 0, 0, 57, 0, 0, 0, 59, 0, 0, 0, 60, 0, 64],
    respWave: 'sine',
  },
  // 面5 ビルの街 — ホ短調。進む打ち込み (夕方前の金と青いガラス)
  5: {
    bpm: 120, wave: 'square', hat: true, bassVol: 0.45, space: 0.19,
    melody: [64, 0, 67, 0, 71, 0, 67, 0, 62, 0, 66, 0, 71, 0, 74, 0],
    melodyB: [71, 0, 74, 0, 71, 0, 67, 0, 66, 0, 69, 0, 64, 0, 67, 0],
    bass:   [40, 0, 0, 0, 38, 0, 0, 0, 40, 0, 0, 0, 43, 0, 0, 0],
    chords: [[52, 55, 59], [50, 54, 57], [52, 55, 59], [55, 59, 62]], // Em / D / Em / G
    arp:    [0, 79, 0, 83, 0, 78, 0, 81, 0, 76, 0, 79, 0, 83, 0, 86],
    arpOct: 24,
    // 応酬: ビルの街は 7 回 (Em/D/G の 進む 音)
    response: [0, 55, 0, 0, 0, 57, 0, 54, 0, 59, 0, 55, 0, 59, 0, 62],
    respWave: 'triangle',
  },
};

// 曲の速さの倍率 (回98): 残り 10 秒から 一直線に 上がる。10 秒で 1.0
// (段差が 無い)・0 秒で HURRY_RATE まで。timeLeft が 0 や 負 (= くりあ後)・
// 有限では 無い 値の時は 等速に もどす。なめらかさは audio.js の mus.rate が
// target へ 寄る 動きが ならす える (回64 から)。
export const HURRY_RATE = 1.42;
export const HURRY_WINDOW = 10;
export function musicRateFor(timeLeft) {
  const t = Number(timeLeft);
  if (!Number.isFinite(t) || t <= 0 || t >= HURRY_WINDOW) return 1.0;
  return 1.0 + (HURRY_RATE - 1.0) * (1.0 - t / HURRY_WINDOW);
}

// 加速の 強さ (0〜1): musicRateFor の 上げを 何割 進んだか。打鍵の 密度や
// 旋律の 大きさに 使う (回98)。値が 無効でも 0 に 落ちる。
export function hurryAmountFor(timeLeft) {
  const a = (musicRateFor(timeLeft) - 1.0) / (HURRY_RATE - 1.0);
  if (!Number.isFinite(a)) return 0;
  return Math.max(0, Math.min(1, a));
}

// --- 音楽の 声の 大きさ (回98)。効果音 (0.5〜0.9) より ずっと 小さい ---
export const PAD_VOL = 0.11;        // 和音の 拍 (3 音 とも 同じ 大きさ)
export const ARP_VOL = 0.13;        // 高い 和音音の 散らし
export const HAT_VOL = 0.12;        // 打鍵 (従来どおり)
// --- 応酬と 加速の 深さ (回132)。効果音 (0.5〜0.9) より ずっと 小さい ---
export const RESP_VOL = 0.09;       // 応酬 (旋律の 休みへ 返る やわらかい 2 声目)
export const RESP_HURRY = 0.15;     // 加速中は 応酬が この割で 強くなる
export const HURRY_HAT_FULL = 0.55; // この 強さから 打鍵が 毎歩 (最後の 方)
export const SPACE_WET_HURRY = 0.25; // 加速中は 余韻の 広がりも この割 増える
export const SPACE_FEEDBACK = 0.22; // ディレイの 戻り (大きくすると 汚れる)
export const SPACE_WET = 0.5;       // ディレイに 送る 量

// 面の 余韻の 長さを ディレイの 秒に 直す (回98・純関数なので node で 試せる)。
// 値が 无効でも 0.28 秒 (真ん中) に 落ちる。範囲 0.05〜0.9 秒 (ループが 汚れない)。
export function spaceSeconds(v) {
  const s = Number(v);
  if (!Number.isFinite(s) || s <= 0) return 0.28;
  return Math.max(0.05, Math.min(0.9, s));
}

// 歩の 応酬の 音 (回132・純関数)。曲に response が 無ければ 0。
// 鳴る 音は データの 決まりで その歩の 和音の 音だけ (test/music4 が 固定)。
export function responseFor(song, step) {
  if (!song || !Array.isArray(song.response) || song.response.length === 0) return 0;
  const s = Math.floor(Number(step));
  if (!Number.isFinite(s)) return 0;
  const n = ((s % 16) + 16) % 16;
  const v = song.response[n];
  return Number.isInteger(v) && v > 0 ? v : 0;
}

// 応酬の 波形 (面の 性格)。無効でも sine (投げる 所を 作らない)。
export function respWaveFor(song) {
  const w = song && song.respWave;
  return (w === 'sine' || w === 'triangle' || w === 'square') ? w : 'sine';
}

// 歩 (16 歩の ループの 中) から 和音の 番目 (0〜3) を 求める (回98・純関数)。
export function chordIndexAt(step) {
  const s = Math.floor(Number(step));
  const n = Number.isFinite(s) ? ((s % 16) + 16) % 16 : 0;
  return Math.floor(n / 4);
}

// 歩に 重なる 和音 (回98)。曲に chords が 無ければ null (拍は 鳴らさない)。
export function chordFor(song, step) {
  if (!song || !Array.isArray(song.chords) || song.chords.length === 0) return null;
  const c = song.chords[chordIndexAt(step) % song.chords.length];
  return Array.isArray(c) ? c : null;
}

// 拍を 鳴らす 歩か (回98): 和音の 変わり目 (4 歩ごと) だけ。
export function padOnAt(step) {
  const s = Math.floor(Number(step));
  if (!Number.isFinite(s)) return false;
  return ((s % 4) + 4) % 4 === 0;
}

// --- 人間くささ (回98・純関数) ---
// Math.random では なく 歩と 声 (salt) から 決まる 値なので node の test で
// 同じ ずらしを 再現できる。打点は ±HUMAN_TIME 秒・大きさは ±HUMAN_VEL 倍。
export const HUMAN_TIME = 0.012;
export const HUMAN_VEL = 0.09;
function hash01(a, b) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177) | 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}
export function humanize(step, salt = 0) {
  const s = Math.floor(Number(step)) || 0;
  const t = hash01(s, Math.floor(salt) * 7919 + 13);
  const v = hash01(s + 9176, Math.floor(salt) * 104729 + 7);
  return { dt: (t * 2 - 1) * HUMAN_TIME, dv: (v * 2 - 1) * HUMAN_VEL };
}

// 音楽の大きさ (効果音 0.5〜0.9 よりはっきり小さい・回29 から 変えない)
export const MUSIC_VOL = 0.1;
// master の 大きさ (回66 で 定数化:ミュート の ramp の 終点と 同じ 値を 使う)
export const MASTER_VOL = 0.5;
//ミュート の 切り替え ramp (秒)。即座に 0/0.5 へ 飛ばすと クリックノイズが
//出ることが あるので、60ms の 短い ramp で なめらかに (回66)。
export const MUTE_FADE = 0.06;
// 面の始めのフェードイン (秒) と 止めるときのフェードアウト (秒) (回64)
export const MUSIC_FADE_IN = 1.0;
export const MUSIC_FADE_OUT = 0.35;

// MIDI ノート → 周波数 (Hz)
export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// voice gate: 鳴っている声を now+dur まで数える。上限以上なら新しい音を断る。
// 回82: prio (0 か 1) と stop を 受け取る。門が 満杯で prio 1 の 音が 来たときだけ、
// 一番 古い (end が 最も早い) prio 0 の 声を 追い払って stop() を 呼ぶ。
// prio 0 の 音は いつでも 断る (追い出さない)。stop は 純関数の 側では 呼ばれない
// だけ — 呼ばれても 投げない (createAudio が フェードで 使う)。
export function makeVoiceGate(max = MAX_VOICES) {
  const voices = []; // { end, prio, stop }
  return {
    active(now) {
      for (let i = voices.length - 1; i >= 0; i--) if (voices[i].end <= now) voices.splice(i, 1);
      return voices.length;
    },
    tryClaim(now, dur, prio = 0, stop = null) {
      this.active(now);
      const p = prio > 0 ? 1 : 0;
      if (voices.length >= max) {
        if (p <= 0) return false;
        // 一番古い prio 0 を 追い出す (重要な音が 必ず 聞こえるように)
        let idx = -1;
        for (let i = 0; i < voices.length; i++) {
          if (voices[i].prio === 0 && (idx < 0 || voices[i].end < voices[idx].end)) idx = i;
        }
        if (idx < 0) return false; // 全部 優先 の 門は 追い出さない
        const evicted = voices.splice(idx, 1)[0];
        if (evicted && typeof evicted.stop === 'function') {
          try { evicted.stop(); } catch (e) { /* 投げない */ }
        }
      }
      voices.push({ end: now + dur, prio: p, stop });
      return true;
    },
    reset() { voices.length = 0; },
  };
}

// 育つ音の音程: 连续が 1 上がるごとに全音 1 段ずつ上げる (8 段まで)。
export function comboPitch(step) {
  const s = Math.max(0, Math.min(8, Math.floor(step) || 0));
  return Math.pow(2, (s * 2) / 12);
}

// --- 落ちる音の音程 (回48・純関数なので node で試せる) ---
// 小物の帯 (size 0.3〜0.7) で 大きいほど低い 音程係数。
// コーン 0.35 → 1.14 / 植木鉢 0.7 → 0.93 のように「小さい物は高い」。
export function potonPitch(size) {
  let s = Number(size);
  if (!Number.isFinite(s)) s = 0.5;
  s = Math.max(0.2, Math.min(1.0, s));
  return 1.35 - s * 0.6;
}
// どすんの基本周波数 (Hz): size が大きいほど低い (家 2.8 → 116 / 塔 4.5 → 96)。
// 下限 60Hz で張り上げない。大きい物ほど少し強くもする (volFor で使う)。
export function dosunPitch(size) {
  let s = Number(size);
  if (!Number.isFinite(s)) s = 1;
  s = Math.max(0, Math.min(7.5, s)); // 7.5 でちょうど 60Hz の下限に届く
  return Math.max(60, 150 - s * 12);
}
// 落ちる音の選び方: 小物の帯なら ぽとん・それ以上なら どすん (main.js の SMALL_MAX と同じ境)。
export function fallKindFor(size, smallMax = 0.7) {
  return (Number(size) || 0) <= smallMax ? 'poton' : 'dosun';
}
// 打撃音の揺らぎ: base の ±amount を rnd でずらす (連打が機械くわしくないように)。
export function jitter(base, amount, rnd = Math.random) {
  const a = Math.max(0, amount || 0);
  return base * (1 + ((rnd() * 2 - 1) * a));
}

// --- 位置と きしみと duck (回116・4 周目: 純関数なので node で 試せる) ---
// pan: 穴からの ずれ (m) を 左右の 位置 (-1 左端 / +1 右端) へ 丸める。
// カメラは 穴の +z 側から -z 側を 見る向きなので 画面右 = +x = pan 正。
// 落ちる物は 穴の すぐそばなので 10m で いっぱいに なる (それ以遠は 同位置)。
export const PAN_RANGE = 10;
export function panFor(dx, range = PAN_RANGE) {
  const d = Number(dx);
  if (!Number.isFinite(d)) return 0;
  const r = Number(range);
  if (!Number.isFinite(r) || r <= 0) return 0;
  return Math.max(-1, Math.min(1, d / r));
}

// 揺れの きしみの 音程: 大きい物ほど 低い きしみ (街灯 0.9 → 1.22 /
// 家 2.8 → 1.01 / 塔 4.5 → 0.82)。potonPitch と 同じ「小さい物は高い」。
export function wobblePitch(size) {
  let s = Number(size);
  if (!Number.isFinite(s)) s = 1;
  s = Math.max(0.5, Math.min(5, s));
  return 1.32 - s * 0.11;
}

// --- 回151: 5 周目 (大きさとしきいと 体 — 純関数なので node で 試せる) ---
// poton の 大きさ: 小さい物は やや 弱い (コーン 0.35 → 0.396 /
// 植木鉢 0.7 → 0.452)。小物の 帯の 範囲で 0.37〜0.5 に 収まるので
// 「大きい物は ずしん」が 音の 大きさまで 進む (無効でも 0.5 の値)。
export const POTON_VOL_BASE = 0.45;
export function potonVol(size) {
  let s = Number(size);
  if (!Number.isFinite(s)) s = 0.5;
  s = Math.max(0.2, Math.min(1.0, s));
  return 0.34 + s * 0.16;
}

// 同じ音の しきい (秒): 同じ名が 再び鳴る までの 最小間隔。
// 列の 連鎖や 相手が 同時で 落とした時、混合が 音の 壁に ならない。
// wobble は 独自の 0.4 秒 クールダウン (play 側) を 持つので 0。
// 優先 1 (goal / tick10 / lose) は play 側で しきない (知らせの音)。
export const THROTTLE = { poton: 0.05, dosun: 0.08, grow: 0.05 };
export function throttleFor(name) {
  const t = THROTTLE[name];
  return Number.isFinite(t) && t > 0 ? t : 0;
}

// 育つ音の 低い 体: 育った物の size を 渡すと 低い 重い 音が 1 足る
// (小物 0.35 → 165Hz / 家 2.8 → 131Hz / 塔 4.5 → 107Hz — 大きい物ほど
// 低い・重たい ぶにょ)。size が 无効なら null (店の 札と 星の
// チャイムは 従来どおり — 体なしの 育つ音)。
export function growBodyFor(size) {
  let s = Number(size);
  if (!Number.isFinite(s) || s <= 0) return null;
  s = Math.max(0.2, Math.min(7.5, s));
  return {
    f: Math.max(90, 170 - s * 14),
    v: Math.min(0.14, 0.06 + s * 0.016),
  };
}

// 音楽の duck (回116): 重要な音 (goal/tick10/lose) が 鳴る時だけ
// 曲を DUCK_LEVEL 倍まで 下げて DUCK_HOLD 秒保ち、DUCK_RELEASE で もどす。
// 曲は 止めない (tick10 のあとも 面は 続く)。
export const DUCK_LEVEL = 0.45;
export const DUCK_FADE = 0.07;
export const DUCK_HOLD = 0.9;
export const DUCK_RELEASE = 0.25;

// --- 音の 優先 (回82・純関数なので node で試せる) ---
// 優先 1 = goal / tick10 / lose (勝ち負けや 時間不足の 知らせ)。
// 門が 満杯のとき この 3 つは 古い 落とする音を 追い払って 必ず 鳴る。
// 他 (poton / dosun / wobble / grow) は 優先 0 — 满杯なら 断られる (従来どおり)。
export const PRIO = { poton: 0, dosun: 0, wobble: 0, grow: 0, count: 0, goal: 1, tick10: 1, lose: 1 };
export function priorityFor(name) {
  return PRIO[name] === 1 ? 1 : 0;
}

// 回135: つづける よびの 数字 (3・2・1)。数字が 上がるほど 高い。
// C5→E5→G5→C6 の 明るい 4 音 (曲と ぶつからない) + 低い地 (C4) で 丸く。
// step は 0 始まり (表示の 3 で 0) — 範囲外は 端に クランプ (純関数)。
export const COUNT_NOTES = [523, 659, 784, 1047];
export const COUNT_BASS = 262;
export function countStepFor(step) {
  return Math.max(0, Math.min(COUNT_NOTES.length - 1, Math.round(Number(step) || 0)));
}
export function countNote(step) {
  return COUNT_NOTES[countStepFor(step)];
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let noiseBuf = null;
  let lastWobble = -1;
  const lastAt = {}; // 回151: 音ごとの 最後の 鳴った 時刻 (しきい用)
  const gate = makeVoiceGate();
  // 乱数付きの音程 (回48): play のたびに ±数% ずらす
  const jit = (f, amt) => jitter(f, amt);
  // 音楽 (回29): 別の gain (効果音より小さい) へつなぐsequencer
  let musicGain = null;
  let musicTimer = null;
  // 余韻の ディレイ (回98): musicWetIn → delay → lowpass → musicGain (+ 戻り)
  let musicWetIn = null;
  let musicDelay = null;
  const mus = { stage: 0, step: 0, nextTime: 0, rate: 1, target: 1 };
  // 一時停止で 持ち越す 曲の 位置 (回66): { stage, step, rate, target }。
  // pauseMusic が 残し、resumeMusic が 戻す。startMusic / stopMusic では 消す
  // (新しい面や タイトルへは 最初から)。
  let pausedMus = null;

  // AudioContext は最初のユーザー操作 (Enter / クリック) でつくる (autoplay 政策)。
  function ensure() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : MASTER_VOL;
        // 回48: master の前にコンプレッサー (何個でも落としても割れない)。
        // 無い環境でもそのまま繋ぐ (投げない)。
        try {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -18;
          comp.knee.value = 20;
          comp.ratio.value = 4;
          comp.attack.value = 0.003;
          comp.release.value = 0.25;
          master.connect(comp);
          comp.connect(ctx.destination);
        } catch (e) {
          master.connect(ctx.destination);
        }
        // 共有のノイズ用バッファ (0.5 秒・白ノイズ)
        noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      // startMusic が AudioContext の前に呼ばれていたら、ここで始める (回29)
      if (mus.stage && musicTimer === null) {
        ensureMusicGain();
        ensureMusicSpace(); // 余韻の ディレイ (回98)
        setMusicSpace(mus.stage);
        mus.nextTime = ctx.currentTime + 0.05;
        musicTimer = setInterval(scheduleMusic, 60);
        fadeMusicTo(MUSIC_VOL, MUSIC_FADE_IN); // 面の始めは静かに 立ち上がる (回64)
      }
      return true;
    } catch (e) {
      return false; // 音がなくてもゲームは動く (console を汚さない)
    }
  }

  // master の 大きさを muted の 値へ 動かす (回66)。
  // fade=true なら 短い ramp (クリックノイズを 防ぐ)、でなければ 即座。
  // 出来なければ 今の値のまま (console を 汚さない)。
  function applyMute(fade) {
    if (!ctx || !master) return;
    try {
      const t = ctx.currentTime;
      const g = master.gain;
      g.cancelScheduledValues(t);
      if (fade) {
        const from = Math.max(0.0001, Math.min(g.value, 1));
        g.setValueAtTime(from, t);
        g.exponentialRampToValueAtTime(muted ? 0.0001 : MASTER_VOL, t + MUTE_FADE);
      } else {
        g.setValueAtTime(muted ? 0 : MASTER_VOL, t);
      }
    } catch (e) {
      try { master.gain.value = muted ? 0 : MASTER_VOL; } catch (e2) {}
    }
  }

  function toggleMute() {
    muted = !muted;
    applyMute(true); // 回66: なめらかに (即座の 0/0.5 飛ばしに しない)
    return muted;
  }

  // 最初からミュートに しておく 経路 (回66: 設定の 思い出し)。
  // ramp は 無し (Context の 作りたて か 無音の 時だけ 使う)。
  function setMuted(v) {
    muted = !!v;
    applyMute(false);
    return muted;
  }

  // --- 合成の部品 ---
  // tone: 周波数 f0→f1 の OscillatorNode + 減衰エンベロープ。
  // dest は 声ごとの バス (回82)。無ければ master (音楽など の 既存の 経路)。
  function tone(t0, f0, f1, dur, type, vol, dest) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    // 回116: 4ms の attack (開始時の クリックノイズを 防ぐ)
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(dest || master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }
  // noise: フィルタ通したノイズのバースト (dest は tone と同じ)
  function noise(t0, dur, filterType, freq, vol, dest) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    const g = ctx.createGain();
    // 回116: tone と 同じ 4ms の attack (クリックを 防ぐ)
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    s.connect(f).connect(g).connect(dest || master);
    s.start(t0);
    s.stop(t0 + dur + 0.02);
  }

  // 声の長さ (gate が数える)。回48 の長い音 (反響・drone) に合わせて更新。
  const DUR = {
    poton: 0.35, dosun: 0.95, wobble: 0.4, grow: 0.45,
    goal: 1.7, tick10: 0.8, lose: 2.1, count: 0.25,
  };

  function play(name, opts = {}) {
    if (muted || !ctx || ctx.state !== 'running') return;
    // 回82: wobble の クールダウンは voice の 予約の 前に 見る
    // (満杯の 予約を 無駄に せず・鳴らなかった 予約で 他を 塞がない)。
    if (name === 'wobble' && ctx.currentTime - lastWobble < 0.4) return;
    const dur = DUR[name] || 0.4;
    const prio = priorityFor(name); // 回82: goal / tick10 / lose は 優先 1
    // 回151: 同じ音の しきい (優先 0 だけ — 知らせの音は しきない)。
    // 列の 連鎖や 相手が 同時で 落とした時、同じ音が THROTTLE 秒の
    // 間を 詰めない (混合が 音の 壁に ならない)。門 (MAX_VOICES) は
    // 従来どおり — しきいも 門も 超えた 音は 鳴らない。
    const thr = throttleFor(name);
    if (prio === 0 && thr > 0) {
      const prev = lastAt[name];
      if (prev !== undefined && ctx.currentTime - prev < thr) return;
    }
    // 回82: 声ごとの gain バス (追い払いの フェードに 使う)。作れなければ
    // master に 直結 (追い払いなしでも 音は 鳴る — 投げない)。
    let bus = null;
    try { bus = ctx.createGain(); bus.connect(master); } catch (e) { bus = null; }
    let dest = bus || master;
    // 回116: 位置の 音 (優先 0 の 落ちる音と 揺れ) だけ pan で 左右へ 置く。
    // goal/tick10/lose は 知らせの 音なので 中央のまま。StereoPanner が
    // 無い環境は 従来どおり 中央 (投げない)。
    if (bus && prio === 0) {
      const pan = Number(opts.pan);
      if (Number.isFinite(pan) && Math.abs(pan) > 0.001) {
        try {
          const p = ctx.createStereoPanner();
          p.pan.value = Math.max(-1, Math.min(1, pan));
          bus.disconnect();
          bus.connect(p);
          p.connect(master);
          dest = p;
        } catch (e) { /* panner が 無ければ 中央のまま */ }
      }
    }
    let stopped = false;
    const stop = () => {
      if (stopped || !bus) return;
      stopped = true;
      try {
        const t = ctx.currentTime;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
        bus.gain.exponentialRampToValueAtTime(0.0001, t + 0.04); // 40ms の やわらかい 追い出し
      } catch (e) { /* 投げない */ }
    };
    if (!gate.tryClaim(ctx.currentTime, dur, prio, stop)) {
      // 同時の上限を超えたら鳴らさない (優先 1 なら 古い 優先 0 を 追い出す)
      if (bus) { try { bus.disconnect(); } catch (e) { /* 投げない */ } }
      return;
    }
    if (thr > 0) lastAt[name] = ctx.currentTime; // 回151: しきいの 基準 (鳴った時だけ)
    if (prio === 1) duckMusic(); // 回116: 重要な音の 時だけ 曲を 一時的に 下げる
    if (name === 'wobble') lastWobble = ctx.currentTime;
    const t0 = ctx.currentTime + 0.01;
    switch (name) {
      case 'poton': { // ぽとん: 木の打撃 + 空洞の共鳴 + 収まり (size が小さいほど高い)
        const p = potonPitch(opts.size);
        const f = jit(540, 0.04);
        // 回151: 大きさが 大きいほど やや 強い (potonVol — 小物の 帯で 0.37〜0.5)
        const v = potonVol(opts.size) / POTON_VOL_BASE;
        tone(t0, f * p, 170 * p, 0.13, 'sine', 0.45 * v, dest);      // 本体の落下
        noise(t0, 0.03, 'highpass', 2600, 0.1 * v, dest);            // 当たる音 (カラリ)
        tone(t0, jit(920, 0.06) * p, 620 * p, 0.05, 'triangle', 0.12 * v, dest); // 木の打撃
        tone(t0 + 0.01, jit(300, 0.05) * p, 240 * p, 0.2, 'sine', 0.18 * v, dest); // 空洞の「ぽん」
        // 回82: 収まり — 很小的な 2 回目の 接触 (物が 穴の中で おさまる)
        tone(t0 + 0.055, jit(680, 0.05) * p, 480 * p, 0.045, 'triangle', 0.05 * v, dest);
        noise(t0 + 0.012, 0.09, 'lowpass', 800, 0.045 * v, dest);    // やわらかい 土の「とっ」
        break;
      }
      case 'dosun': { // どすん: 重い落下 (size が大きいほど低い・サブの重みと 2 回の反響)
        const size = opts.size || 1;
        const f0 = dosunPitch(size);
        const vol = Math.min(0.95, 0.75 + size * 0.04); // 大きい物ほど強い (上限付き)
        tone(t0, jit(f0, 0.03), f0 * 0.35, 0.32, 'sine', vol, dest);
        tone(t0, f0 * 0.5, 34, 0.5, 'sine', vol * 0.5, dest);        // 低い余韻 (地面が鳴る)
        tone(t0, 44, 30, 0.42, 'sine', vol * 0.32, dest);            // 回82: サブの重なり (胸に 响く)
        noise(t0, 0.22, 'lowpass', 300, vol * 0.55, dest);           // 土の砂 (ドスッ)
        // 部屋の反響: 薄いコピー 2 回 (1 回目は 重さ、2 回目は かすか 遠く)
        tone(t0 + 0.1, f0 * 0.9, f0 * 0.4, 0.25, 'sine', vol * 0.22, dest);
        tone(t0 + 0.21, f0 * 0.8, f0 * 0.45, 0.2, 'sine', vol * 0.09, dest);
        // 回151: 破片 — 衝突のあと 穴へ 落ちる物の かすかな 2 回
        // (着地の 重さのうしろに 砂と 小石が 転がる 音)
        noise(t0 + 0.14, 0.12, 'bandpass', 1500, vol * 0.06, dest);
        noise(t0 + 0.3, 0.1, 'bandpass', 1100, vol * 0.035, dest);
        break;
      }
      case 'wobble': { // きしみ: 下→上へ 曲がる 2 打 + 低い うなり (0.4 秒に 1 回まで)
        const wp = wobblePitch(opts.size); // 回116: 大きい物ほど 低い きしみ
        const b = jit(330 * wp, 0.06);
        tone(t0, b, b * 0.78, 0.09, 'triangle', 0.13, dest);         // 力む (下へ)
        tone(t0 + 0.1, b * 1.06, b * 0.85, 0.11, 'triangle', 0.11, dest); // 跳ね返る (上へ)
        tone(t0 + 0.26, jit(310 * wp, 0.06), 260 * wp, 0.1, 'triangle', 0.08, dest);
        tone(t0, jit(120 * wp, 0.04), 96 * wp, 0.28, 'sine', 0.07, dest); // 回82: 低い うなり
        noise(t0 + 0.02, 0.09, 'bandpass', 760 * wp, 0.03, dest);     // 回151: こすれの 摩擦 (木が 縁を こする)
        break;
      }
      case 'grow': { // 育つ: 上へ進む小さな音 + 泡の「ぶにょ」 (连续で 1 段ずつ上がる)
        const step = Math.max(0, Math.min(8, Math.floor(opts.step || 0) || 0));
        const f = 380 * comboPitch(step);
        noise(t0, 0.02, 'highpass', 3000, 0.05, dest);               // 沈む時のカラリ (很小的打撃)
        tone(t0, f, f * 1.5, 0.16, 'sine', 0.3, dest);
        tone(t0, f * 1.004, f * 1.51, 0.16, 'sine', 0.12, dest);     // かすかなうねり (2 声)
        tone(t0 + 0.05, f * 2, f * 3, 0.12, 'sine', 0.08, dest);
        tone(t0, f * 0.5, f * 0.62, 0.09, 'sine', 0.09, dest);       // 回82: 泡の「ぶにょ」(低い 丸い 裏声)
        // 回151: 育った物の 低い 体 (size が 渡された時だけ — 大きい物ほど
        // 低い・重たい ぶにょ。店の 札と 星の チャイムは 従来どおり)
        const gb = growBodyFor(opts.size);
        if (gb) tone(t0, gb.f, gb.f * 0.82, 0.13, 'sine', gb.v, dest);
        // 回82: 连续 2 以上で キラリ (段が 高いほど 明るく — 音が 1 段上がる の 伴走)
        if (step >= 2) tone(t0 + 0.09, f * 4, f * 5.2, 0.09, 'sine', 0.035 + step * 0.004, dest);
        break;
      }
      case 'goal': // 目標達成: 根の C4 + 三音アルペジオ + 持続コード + 上へ走るキラリ
        tone(t0, 262, 262, 0.55, 'sine', 0.12, dest);                // 回82: 根の C4 (重さ)
        tone(t0, 131, 131, 0.5, 'sine', 0.06, dest);                 // 回151: 低オクターブの 根 (温かみ)
        tone(t0, 523, 523, 0.14, 'triangle', 0.3, dest);
        tone(t0 + 0.1, 659, 659, 0.14, 'triangle', 0.3, dest);
        tone(t0 + 0.2, 784, 784, 0.3, 'triangle', 0.35, dest);
        tone(t0 + 0.32, 1047, 1047, 0.4, 'sine', 0.15, dest);
        tone(t0 + 0.2, 659, 659, 0.3, 'sine', 0.12, dest);           // 上の声部 (G と並行の E)
        // 回82: アルペジオの後の 持続コード (C-E-G の ゆるい 高鳴り — ただー の 余韻)
        tone(t0 + 0.3, 523, 523, 0.85, 'sine', 0.06, dest);
        tone(t0 + 0.3, 659, 659, 0.85, 'sine', 0.05, dest);
        tone(t0 + 0.3, 784, 784, 0.85, 'sine', 0.05, dest);
        tone(t0 + 0.42, 1319, 1319, 0.1, 'sine', 0.07, dest);        // キラリ 3 音 (上へ走る)
        tone(t0 + 0.5, 1568, 1568, 0.1, 'sine', 0.07, dest);
        tone(t0 + 0.58, 2093, 2093, 0.18, 'sine', 0.06, dest);
        noise(t0 + 0.42, 0.25, 'highpass', 6000, 0.04, dest);        // 砂のキラリ
        break;
      case 'tick10': // 残り 10 秒: 上がるビープ 3 回 + 低い地 + 心拍の 2 打
        tone(t0, 880, 880, 0.09, 'square', 0.12, dest);
        tone(t0 + 0.16, 988, 988, 0.09, 'square', 0.12, dest);
        tone(t0 + 0.32, 1175, 1175, 0.12, 'square', 0.13, dest);     // 回82: 3 回目 (D6 へ 上がる)
        noise(t0, 0.015, 'highpass', 5200, 0.05, dest);              // 回151: 機械的な .tick (1 回目)
        noise(t0 + 0.16, 0.015, 'highpass', 5200, 0.05, dest);       // (2 回目)
        noise(t0 + 0.32, 0.015, 'highpass', 5200, 0.055, dest);      // (3 回目)
        tone(t0, 220, 220, 0.3, 'sine', 0.1, dest);                  // 低い地 (うなり)
        tone(t0 + 0.06, 116, 82, 0.09, 'sine', 0.13, dest);          // 回82: 心拍 1 (どくン)
        tone(t0 + 0.22, 116, 82, 0.09, 'sine', 0.09, dest);          // 回82: 心拍 2
        break;
      case 'lose': // 負け: 下へ沈む三音 + drone + 風が抜ける下滑き + 締めの一打
        tone(t0, 392, 392, 0.22, 'sine', 0.3, dest);
        tone(t0 + 0.22, 330, 330, 0.22, 'sine', 0.3, dest);
        tone(t0 + 0.44, 262, 240, 0.6, 'sine', 0.3, dest);
        tone(t0, 196, 98, 1.5, 'sine', 0.16, dest);                  // drone (低い下地)
        // 回82: 風が 抜ける ような デチューンの 2 声の 下滑き (しぼんでいく)
        tone(t0 + 0.44, 258, 176, 0.9, 'triangle', 0.055, dest);
        tone(t0 + 0.47, 252, 170, 0.9, 'triangle', 0.045, dest);
        noise(t0 + 0.44, 0.9, 'lowpass', 480, 0.035, dest);          // 回151: 風が 抜ける 息 (低い ノイズ)
        tone(t0 + 1.15, 72, 46, 0.5, 'sine', 0.18, dest);            // 回82: 締めの 低い 一打
        break;
      case 'count': { // 回135: つづける よびの 数字 — 上がるほど 高い 4 音 + 低い地
        const f = countNote(opts.step);
        tone(t0, jit(f, 0.008), f, 0.22, 'triangle', 0.4, dest);      // 本体 (明るい)
        tone(t0, f * 2, f * 2, 0.1, 'sine', 0.1, dest);               // 薄い 倍音 (キラリ)
        tone(t0, COUNT_BASS, COUNT_BASS, 0.25, 'sine', 0.18, dest);   // 低い地 (丸く)
        break;
      }
    }
  }

  // --- 音楽 (回29・回64 で 2 周目) ---
  // musicGain は効果音の master の下ではなく横に置く (効果音より小さく)。
  function ensureMusicGain() {
    if (!musicGain) {
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.0001; // 無音から 始めて fadeMusicTo が 持ち上げる
      musicGain.connect(master);
    }
  }

  // musicGain を v へ secs 秒で なめらかに 動かす (回64)。指数ランプは
  // 0 に できないので 0.0001 まで。ctx が 無ければ 何もしない (投げない)。
  function fadeMusicTo(v, secs) {
    if (!ctx || !musicGain) return;
    try {
      const t = ctx.currentTime;
      const g = musicGain.gain;
      g.cancelScheduledValues(t);
      const from = Math.max(0.0001, Math.min(g.value, 1));
      g.setValueAtTime(from, t);
      g.exponentialRampToValueAtTime(Math.max(0.0001, v), t + Math.max(0.01, secs));
    } catch (e) {
      // できなければ 今の値のまま (console を 汚さない)
    }
  }

  // 音楽の 余韻 (回98): 面ごとに 違う 短い ディレイ。musicGain の 手前で
  // 戻すので フェードイン / フェードアウト / ミュートが そのまま 効く。
  // 作れない環境では musicWetIn が null のまま (旋律は そのまま 鳴る)。
  function ensureMusicSpace() {
    if (!ctx || !musicGain || musicWetIn) return;
    try {
      const song = SONGS[mus.stage];
      const d = ctx.createDelay(1.0);
      d.delayTime.value = spaceSeconds(song && song.space);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      const fb = ctx.createGain();
      fb.gain.value = SPACE_FEEDBACK;
      musicWetIn = ctx.createGain();
      musicWetIn.gain.value = SPACE_WET;
      musicWetIn.connect(d);
      d.connect(lp);
      lp.connect(fb);
      fb.connect(d); // 戻り (ループ)
      lp.connect(musicGain);
      musicDelay = d;
    } catch (e) {
      musicWetIn = null;
      musicDelay = null;
    }
  }

  // 面の 余韻の 長さを 面ごとに 差し替える (回98)。跳ばせず 0.1 秒で 寄せる
  // (面の 切り替えで ディレイの 長さが ポキッと 変わらない)。
  function setMusicSpace(stage) {
    if (!ctx || !musicDelay) return;
    try {
      const song = SONGS[stage];
      musicDelay.delayTime.setTargetAtTime(spaceSeconds(song && song.space), ctx.currentTime, 0.1);
    } catch (e) { /* 投げない */ }
  }

  // 音楽の duck (回116): 重要な音が 鳴る時だけ 曲を 短く 下げる。
  // 曲が 鳴っていない (mus.stage 0) 時は 何もしない。面の 切り替えや
  // 止めるときは cancelDuck が タイマーを 取り消す (次の曲に 持ち越さない)。
  let duckTimer = null;
  function cancelDuck() {
    if (duckTimer !== null) { clearTimeout(duckTimer); duckTimer = null; }
  }
  function duckMusic() {
    if (!ctx || !musicGain || !mus.stage) return;
    cancelDuck();
    fadeMusicTo(Math.max(0.0001, MUSIC_VOL * DUCK_LEVEL), DUCK_FADE);
    duckTimer = setTimeout(() => {
      duckTimer = null;
      if (mus.stage) fadeMusicTo(MUSIC_VOL, DUCK_RELEASE);
    }, DUCK_HOLD * 1000);
  }

  // 音楽用の 1 音 (エンベロープは 立ち上がり atk 秒・ゆるい減衰)。
  // 回98: 立ち上がりを 引数に した (拍は 0.12 秒と やわらかく 立ち上がる)。
  // 出来た 音は ディレイにも 送る (musicWetIn が 作れている時だけ)。
  function musicNote(t, midi, dur, type, vol, atk = 0.02) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = midiToFreq(midi);
    const a = Math.max(0.005, Math.min(atk, dur * 0.5));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + a);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(musicGain);
    if (musicWetIn) g.connect(musicWetIn);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // 音楽用の小さな打鍵音 (hat はノイズを musicGain へ)。vol は 加速で 上げる (回98)。
  function musicHat(t, vol = HAT_VOL) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.001, vol), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(f).connect(g).connect(musicGain);
    s.start(t);
    s.stop(t + 0.07);
  }

  // lookahead のスケジューラ: 0.2 秒先まで音を予約する (60ms ごとの呼出し)
  function scheduleMusic() {
    if (!ctx || ctx.state !== 'running' || !mus.stage) return;
    const song = SONGS[mus.stage];
    if (!song) return;
    // 回64: 速さは 段差で なく なめらかに。target へ 1 回 (60ms) に 0.05 ずつ
    // 寄る → 1.0 → 1.42 が 約 0.5 秒 (残り 10 秒の 勾配に 追いつく 速さ)。
    const dr = mus.target - mus.rate;
    mus.rate += Math.max(-0.05, Math.min(0.05, dr));
    // 回98: 加速の 強さ (0〜1)。打鍵の 密度と 旋律の 大きさに 使う。
    const hurry = Math.max(0, Math.min(1, (mus.rate - 1) / (HURRY_RATE - 1)));
    // 回132: 加速中は 余韻の 広がりも 少し 開く (曲が 活気づく)。
    // 加速が 収まれば hurry 0 で SPACE_WET に 戻る (setTargetAtTime が なめらかに)。
    if (musicWetIn) {
      try {
        musicWetIn.gain.setTargetAtTime(SPACE_WET * (1 + SPACE_WET_HURRY * hurry), ctx.currentTime, 0.1);
      } catch (e) { /* 投げない */ }
    }
    const stepDur = 60 / song.bpm / 2 / mus.rate; // 8分音符
    if (mus.nextTime < ctx.currentTime) mus.nextTime = ctx.currentTime + 0.05;
    const ahead = ctx.currentTime + 0.2;
    while (mus.nextTime < ahead) {
      const i = ((mus.step % 16) + 16) % 16;
      // 回64: A/B 句を 1 周ずつ 切り替える (同じ 16 歩の 延々 同じ にならない)
      const phrase = (mus.step >> 4) & 1;
      const mel = (phrase && song.melodyB) ? song.melodyB : song.melody;
      // 回98: 打点と 大きさの 小さな ずれ (決まった 値なので node で 再現できる)
      const hm = humanize(mus.step, 1);
      const m = mel[i];
      if (m) musicNote(mus.nextTime + hm.dt * 0.6, m, stepDur * (1.8 - 0.25 * hurry),
        song.wave || 'triangle', 0.5 * (1 + hm.dv) * (1 + 0.06 * hurry), 0.02);
      // 回132: 応酬 — 旋律の 休み (m が 0 の歩) に だけ 面ごとの 2 声目が 返る。
      // 旋律と 重ならないので 声の 数が 増えず、面の 曲の 呼び答えが 違う。
      const r = responseFor(song, mus.step);
      if (r && !m) musicNote(mus.nextTime + humanize(mus.step, 5).dt, r, stepDur * 1.6,
        respWaveFor(song), RESP_VOL * (1 + hm.dv) * (1 + RESP_HURRY * hurry), 0.05);
      const b = song.bass[i];
      if (b) musicNote(mus.nextTime + humanize(mus.step, 2).dt * 0.4, b, stepDur * 3.2,
        'sine', (song.bassVol || 0.5) * (1 + 0.05 * humanize(mus.step, 3).dv), 0.03);
      // 回98: 拍 — 和音の 変わり目で 3 音を 静かに 長く (曲を 横に 広げる)
      if (song.chords && padOnAt(mus.step)) {
        const ch = chordFor(song, mus.step);
        if (ch) {
          for (let k = 0; k < ch.length; k++) {
            musicNote(mus.nextTime + 0.006 * k, ch[k], stepDur * 3.6, 'sine', PAD_VOL, 0.12);
          }
        }
      }
      // 回98: アルペジオ — 面 1/3/5 だけ。高い 和音音を 静かに 散らす
      if (song.arp) {
        const a = song.arp[i];
        if (a) musicNote(mus.nextTime + humanize(mus.step, 4).dt, a, stepDur * 1.2,
          'triangle', ARP_VOL * (1 + 0.08 * hurry), 0.01);
      }
      // 打鍵: 通常は 真ん中の歩。加速中は 2 歩に 1 回、最後の 方
      // (hurry > HURRY_HAT_FULL) では 毎歩 へ 密に (urgency・回132)
      if (song.hat || hurry > 0.15) {
        const on = hurry > HURRY_HAT_FULL ? true : (hurry > 0.15 ? (i % 2 === 0) : (i % 4 === 2));
        if (on) musicHat(mus.nextTime, HAT_VOL * (1 + 0.35 * hurry));
      }
      mus.nextTime += stepDur;
      mus.step++;
    }
  }

  // play の始めに面の曲を流し始める (intro では鳴らさない)。
  // 持ち越しの 曲の 位置は 消す (新しい面は 最初から)。
  function startMusic(stage) {
    cancelDuck(); // 回116: 前の面の duck を 持ち越さない
    pausedMus = null;
    mus.stage = SONGS[stage] ? stage : 1;
    mus.step = 0;
    mus.rate = 1;
    mus.target = 1;
    if (!ctx) return; // AudioContext が無い間は待って、ensure 後に始まる
    ensureMusicGain();
    ensureMusicSpace(); // 面の 余韻の 長さも ここで 合わせる (回98)
    setMusicSpace(mus.stage);
    mus.nextTime = ctx.currentTime + 0.05;
    if (musicTimer === null) musicTimer = setInterval(scheduleMusic, 60);
    fadeMusicTo(MUSIC_VOL, MUSIC_FADE_IN); // 静かに 立ち上がる (回64)
  }

  // 面のくりあ・負け・タイトルでは止める (次の面の曲は startMusic が差し替える)。
  // 回64: 新しい音を 予約しない だけでなく、鳴り始めの音を 0.35 秒で フェード
  // アウト して 途切れを やわらかく する (予約済みの音は 最大 0.2 秒先まで)。
  function stopMusic() {
    cancelDuck(); // 回116: duck の 戻しを 止めた曲に 当てない
    mus.stage = 0;
    pausedMus = null; // 止めた 曲の 位置は 持たない (回66)
    if (musicTimer !== null) { clearInterval(musicTimer); musicTimer = null; }
    fadeMusicTo(0.0001, MUSIC_FADE_OUT);
  }

  // 一時停止 (回66): 曲を 0.35 秒の フェードで 止めつつ、位置を 持ち越す。
  // resumeMusic が 同じ 歩 (A/B 句の 途中でも) から 戻す。
  // 鳴っていない 時 (mus.stage 0) は 何も しない。
  function pauseMusic() {
    if (!mus.stage) return false;
    cancelDuck(); // 回116: 一時停止の フェードと duck の 戻しが 競らないように
    pausedMus = { stage: mus.stage, step: mus.step, rate: mus.rate, target: mus.target };
    mus.stage = 0;
    if (musicTimer !== null) { clearInterval(musicTimer); musicTimer = null; }
    fadeMusicTo(0.0001, MUSIC_FADE_OUT);
    return true;
  }

  // 一時停止から 戻す (回66): 持ち越した 位置から フェードインで 再開。
  // AudioContext が 無い間は 位置だけ 戻し、ensure() が 後に 始める。
  // 持ち越しが 無ければ false (main.js は startMusic に 戻す)。
  function resumeMusic() {
    if (!pausedMus) return false;
    const p = pausedMus;
    pausedMus = null;
    mus.stage = p.stage;
    mus.step = p.step;
    mus.rate = p.rate;
    mus.target = p.target;
    if (!ctx) return true; // ensure() の 「曲を 始める」経路に 乗る
    ensureMusicGain();
    ensureMusicSpace();
    setMusicSpace(mus.stage);
    mus.nextTime = ctx.currentTime + 0.05;
    if (musicTimer === null) musicTimer = setInterval(scheduleMusic, 60);
    fadeMusicTo(MUSIC_VOL, MUSIC_FADE_IN);
    return true;
  }

  // 残り時間の速さ (musicRateFor の値を毎フレーム渡す)。
  // 回64: 即座に 切り替えず target として 持つ (scheduleMusic が なめらかに 寄る)。
  function setMusicRate(rate) {
    const r = Number(rate);
    if (Number.isFinite(r) && r > 0) mus.target = Math.min(2, Math.max(0.5, r));
  }

  return {
    ensure,
    play,
    toggleMute,
    setMuted,
    isMuted: () => muted,
    resetVoices: () => gate.reset(),
    startMusic,
    stopMusic,
    pauseMusic,
    resumeMusic,
    setMusicRate,
  };
}
