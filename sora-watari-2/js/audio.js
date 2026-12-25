// 音: WebAudio でその場でつくる (外部音源なし)。最初の操作で始める。
//
// I46 (回 120): 音量の 予算表 — 「全体の 大きさを そろえる」の 基準。
//   master (0.22) の 手前での ピークの 目安:
//     足音 footstep   ≤ 0.10 (うっすら — 何十回も 鳴る 音)
//     うなり hum      ≤ 0.19 (環境音 — 近寄った ときだけ 目覚める)
//     合図 roundStart ≤ 0.20 (ラウンドの 始まりの 一度きり)
//     既存の 一発音   0.2〜0.45 (ジャンプ/着地/はじかれ/ゴール 等)
//   一番 大きな 音 (着地 0.5・はじかれ 0.42) を 少し 締めて、
//   新規の 静かな 音 (足音・うなり) が 埋もれない 高さを 揃えた。
//   上限は リミッタ (-18dB・比 12) が 硬件で 締める (I18 から 据え置き)。
//
// I46 2周目 (回 150): 3音を 一段 良くした —
//   足音: 左右の 足を 交互に (高さ/明りょうさが 違う) + 歩間が 微かに
//     揺れる (main.js の ジッター)。メトロノームの ようでない。
//   うなり: 倍音 1本 + 棒の 回転に 合わせた トレモロ (速さが 上がると
//     速く 揺れる) + 近いほど 甲高く (lowpass の 掃引)。
//   合図: ラウンドごとに 違う 音高の 動機 (1=レ→ラ / 2=ミ→シ /
//     3=ラ→ミ の 低い 厳かな 合図) + 高い きらめき 1本。
//   音量の 予算を SFX_BUDGET に 集約 (test-audio が 番人)。
//
// I46 3周目 (回 181): 3音を 一段 良くした —
//   足音: 速い時 (k > 0.55) に 薄い 擦れ音 (高い 周波数の 小さじ
//     scrape・ピーク ≤0.035) を 足して 「速さ」が 耳でも 読めるように。
//     歩行頻度は main.js の 式が 一段 上がった (1.55 + 速さ×0.42)。
//   うなり: 近いほど 甲高く する 代わりに 低音そのものを 少し 上げる
//     (82→86 / 88→92 / 170→178 — 6 Hz の ビートは 保たれる) +
//     lowpass の 扫引を 広く (220→620 Hz)。近づいた 緊迫が 音でも 出ます。
//   合図: ラウンドごとの 動機に 3コメめの 音 (f1 の 8度上) を 足して
//     上昇する 呼びを 3音に (ピーク 0.14 — 予算 0.20 の 内側)。
//   全体の 大きさは そろったまま — 新規の 層は すべて 既存の
//   SFX_BUDGET の 内側に 収める (test-audio が 検査)。
//
// I46 4周目 (回 210): 3音を それぞれ 一段 良くした —
//   足音: 速い時ほど 高い  drum (140→164 Hz まで 掃引) — 「速さ」が
//     強さだけでなく 音程でも 読める (main.js の 歩行頻度は 速さの
//     変化にも 反応する — 加速すると 間隔が すぐ 詰まる)。
//   うなり: 近いほど トレモロの 揺れが 深くなる (depth 0.2→0.35) —
//     棒の 通過が 遠くでは 薄く、近づくと 明瞭に 揺れる。
//     予算を 守るため HUM_MAX 0.125 → 0.11 (0.11×1.25×1.35 = 0.1856
//     ≤ 0.19 — すぐ目の前 の ピークは 従来と ほぼ 同じ)。
//   合図: 3音の 呼びの 下に 低い 鐘の 土台 (base の 半分の 正弦・
//     長い 減衰・0.06) を 足して 「始まり」を 厳かに 締める。
//   M キーの ミュートと 音量の 予算表は 無変更 (そろったまま)。
//
// I58 (回 132): 音楽 — WebAudio で その場で 打つ 短い 曲 (外部 file なし)。
//   タイトル / ラウンド 1・2・決勝 / ゴール / 優勝 で 曲を 変える。
//   音量の 予算 (master の 手前での ピーク):
//     音楽 music ≤ 0.055 (MUSIC_GAIN 0.5 × 音符 ≤ 0.11 — 効果音より 必ず 小さい)
//     足音 ≤ 0.10 / うなり ≤ 0.19 / 合図 ≤ 0.20 / 一発音 0.2〜0.45
//   曲は 8分音符 の ステップ・シーケンサ (先読み 0.15 s) で 鳴らす。
//   3 層: 低い 土台 (triangle) + 旋律 (sine) + やわらかい 和音 (sine ×3)。
//
// I55 2周目 (回 159): タイトルメニューの 音 — menuMove (選びを 動かす
//   短い tick・方向で 高さ が 変わる) と menuConfirm (確定の 小さく
//   明るい chime)。予算 SFX_BUDGET.menu (0.22) に 収める。
//
// I58 2周目 (回 162): 音楽を 一段 良く — 曲を 3つの 方法で 太くした。
//   1) A/B 構成: 各曲に 違う 4小節の B 節を 足し、スケジューラが
//      A→B→A→B… と 交互に 鳴らす (4小節 単位の ループでは なく
//      8小節の 曲に なる)。B 節は 同じ 鍵と 速度で 旋律を 動かす
//      (タイトル=高い 火花 / R1・決勝=更高的な 駆動 / R2=休符を
//      増やして 深呼吸 / ゴール・優勝=もっと 明るい 方へ)。
//   2) drum 層: レースと お祝いの 曲 (round1/round2/final/goal/win)
//      に 8分音符の 強弱表 (2=低い  drum・1=高い tick) を 足した。
//      タイトルだけ drum なし (夢の みたい の まま)。ノイズは
//      ensure で 1回 作る 共有バッファを 使い回す (毎音符では
//      作らない)。ピークは MUSIC_PEAKS.drum (0.05) — 音楽全体で
//      効果音の 一番 小さい もの (足音 0.10) より 必ず 小さい。
//   3) パッドの detune: 和音の 各音を ±6 セント の 2本で 鳴らす
//      (ピークは 半分ずつ — 合計は 従来と 同じ)。僅かな 揺らぎで
//      和音が 太く なる (コーラス 効果)。
//
// I58 3周目 (回 192): 音楽を 一段 良く — 曲を 2つの 方法で 深くした。
//   1) C 節 (bridge): 各曲に 3つ目の 4小節を 足し、形を A→B→A→C に
//      (musicSectionFor が loop 1=B・loop 3=C を 選ぶ — 4ループの 形)。
//      C 節は A と 同じ 進行の 上で 旋律と 节奏を 動かす 「発展」
//      (タイトル=中域の 応答 / R1=裏拍の 土台+せめぎ合い / R2=流れる
//      2つ目の 朝 / 決勝=連続する 突き上げ / ゴール・優勝=更高的な
//      アルペジオと 行進)。C の 無い 曲は loop 3 が A に 戻る
//      (後方互換 — 2周目までと 同じ 形)。
//   2) 音楽バスの 残響 (echo): 付点8分音符 の フィードバックディレイ
//      (delayTime は 曲ごとの bpm に 合わせて _startMusic が 設定)。
//      wet 0.16・feedback 0.28 — 蓄積を 含めて も 音楽の ピークは
//      MUSIC_GAIN × 0.11 × (1 + wet×fb/(1−fb)) ≈ 0.058 で 効果音の
//      一番 小さい もの (足音 0.10) より 必ず 小さい (MUSIC_ECHO と
//      して 書き出し・test-audio が 予算を 検査)。
const MASTER_GAIN = 0.22;   // master の 既定 (ミュートで 0 へ)
const HUM_RANGE = 16;       // I46: うなりが 聞こえる 距離 (m)
const HUM_MAX = 0.11;       // I46: うなり の 最大ゲイン (すぐ目の前)
                            //   2周目: 0.15 → 0.125 — トレモロの 山 (×1.2)
                            //   を 含めて も 予算 0.19 の 内側に 収める。
                            //   4周目: 0.125 → 0.11 — 近いほど 深くなる
                            //   トレモロ (×1.35) の 分を 空ける
                            //   (0.11×1.25×1.35 = 0.1856 ≤ 0.19)。
// I46 2周目: 音量の 予算表 — master (0.22) の 手前での ピークの 目安。
//   「全体の 大きさを そろえる」の 基準を 1つの 表に 集めた。
//   test-audio.mjs が 各音の 最大値が 予算の 内側に あることを 検査する。
//   (音楽の 予算は MUSIC_GAIN × MUSIC_PEAKS — 下の I58 節を 参照。)
export const SFX_BUDGET = {
  footstep: 0.10,   // 走る 足音 (何十回も 鳴る — うっすら)
  hum: 0.19,        // 回る棒の うなり (HUM_MAX 0.11 × sm 1.25 × トレモロ 1.35 = 0.1856)
  roundStart: 0.20, // ラウンドの 合図 ( horn の 1音あたり)
  oneShot: 0.45,    // 一発音の 上限 (着地 0.45・はじかれ 0.38)
  menu: 0.22,       // I55 2周目 (回 159): メニューの音
                    //   (動き tick 0.10+0.03 = 0.13・確定 chime 0.12)
};

// ---- I58: 音楽 (WebAudio の 短い 曲) ----
export const MUSIC_GAIN = 0.5;   // 音楽バスの ゲイン (master の 手前)
// I64 2周目 (回 168): 一時停止のあいだ 音楽を 下げる 倍率 —
//   「世界が 止まった」が 耳でも 読める (場面は 固まって 音楽だけ
//   後ろに 下がる)。下げても 予算は 下がる だけ (MUSIC_GAIN × 0.35)。
export const MUSIC_DUCK = 0.35;
export const MUSIC_PEAKS = { bass: 0.11, lead: 0.075, pad: 0.026,
  drum: 0.05 };   // I58 2周目: drum 層 (tick は この 0.55 倍)
// I58 3周目 (回 192): 音楽バスの 残響 — 付点8分音符 の フィードバック
//   ディレイ。蓄積ピーク = MUSIC_GAIN × peak × (1 + wet×fb/(1−fb))
//   ≈ 0.058 < 足音の 予算 0.10 (test-audio が 検査する)。
export const MUSIC_ECHO = { wet: 0.16, feedback: 0.28 };
// 曲の 表 — すべて 8分音符 の 32 ステップ (4 小節)。
//   数値 = MIDI ノット番号・0 = 休符・pad は 和音の 配列。
//   6つの 曲は すべて 自作の 一般的進行 (既存の 曲に 似せない)。
//   test-audio.mjs が 形と 音量の 予算を 検査する。
export const MUSIC_TRACKS = {
  // タイトル — おだやかで 夢の みたい (Aマイナー・のんびり)
  title: {
    bpm: 60,
    bass: [45,0,0,0,0,0,0,0, 41,0,0,0,0,0,0,0, 48,0,0,0,0,0,0,0, 43,0,0,0,0,0,0,0],
    lead: [0,0,69,0,72,0,0,0, 0,0,74,0,72,0,0,0, 0,0,76,0,74,0,0,0, 0,71,0,0,69,0,0,0],
    pad:  [[57,60,64],0,0,0,0,0,0,0, [53,57,60],0,0,0,0,0,0,0, [55,60,64],0,0,0,0,0,0,0, [55,59,62],0,0,0,0,0,0,0],
    // B 節 (I58 2周目): 高い 火花が まばらに — 土台と 和音は 同じ
    //   進行で 低い 声部 (ホタルが 浮き上がる みたい)
    b: {
      bass: [45,0,0,0,0,0,0,0, 41,0,0,0,0,0,0,0, 48,0,0,0,0,0,0,0, 43,0,0,0,0,0,0,0],
      lead: [0,0,0,0,81,0,0,0, 0,0,0,0,77,0,0,0, 0,0,0,0,79,0,0,0, 0,76,0,0,74,0,0,0],
      pad:  [[52,57,60],0,0,0,0,0,0,0, [50,53,57],0,0,0,0,0,0,0, [48,52,55],0,0,0,0,0,0,0, [50,55,59],0,0,0,0,0,0,0],
    },
    // C 節 (I58 3周目): 進行は A の まま — 旋律が 中域で 応答し合う
    //   (B の 高い 火花と A の まばらさの 間 — 夢の 発展)
    c: {
      bass: [45,0,0,0,0,0,0,0, 41,0,0,0,0,0,0,0, 48,0,0,0,0,0,0,0, 43,0,0,0,0,0,0,0],
      lead: [0,0,72,74, 76,0,74,0, 0,0,72,0, 69,0,72,0, 0,0,76,74, 72,0,74,0, 0,0,71,0, 69,0,0,0],
      pad:  [[57,60,64],0,0,0,0,0,0,0, [53,57,60],0,0,0,0,0,0,0, [55,60,64],0,0,0,0,0,0,0, [55,59,62],0,0,0,0,0,0,0],
    },
  },
  // ラウンド 1 — 黄昏の 暖かさで 前へ (Aマイナー〜C・足が 速い)
  round1: {
    bpm: 92,
    bass: [45,0,45,52, 0,45,0,52, 41,0,41,48, 0,41,0,48, 43,0,43,50, 0,43,0,50, 45,0,45,52, 0,52,55,57],
    lead: [69,72,76,72, 69,72,76,79, 65,69,72,69, 65,69,72,76, 67,71,74,71, 67,71,74,78, 69,72,76,72, 76,0,79,0],
    pad:  [[57,60,64],0,0,0,[55,60,64],0,0,0, [53,57,60],0,0,0,[50,53,57],0,0,0, [55,59,62],0,0,0,[53,57,60],0,0,0, [57,60,64],0,0,0,[55,59,62],0,0,0],
    // I58 2周目: drum — 1小節に 2回低い drum (強拍) + 高い tick。
    //   4小節目の 末尾に 小さな fill (走りの 曲に 歩調を 付ける)。
    drum: [2,0,1,0, 2,0,1,0, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,0, 2,0,1,0, 2,1,2,0],
    // B 節: 旋律が 更高的な 駆動 (最後は 上昇して A 節に 帰る)
    b: {
      bass: [45,0,45,52, 0,45,0,52, 41,0,41,48, 0,41,0,48, 43,0,43,50, 0,43,0,50, 45,0,52,0, 55,0,57,0],
      lead: [76,0,72,76, 79,0,76,0, 72,0,69,72, 76,0,72,0, 74,0,71,74, 78,0,74,0, 76,79,84,0, 81,0,79,0],
      pad:  [[57,60,64],0,0,0,[55,60,64],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0, [57,60,64],0,0,0,[53,57,60],0,0,0, [57,60,64],0,0,0,[55,59,62],0,0,0],
      drum: [2,0,1,0, 2,0,1,0, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,0, 2,0,1,0, 2,1,2,2],
    },
    // C 節 (I58 3周目): 土台が 裏拍に 動いて 旋律と せめぎ合う
    //   (進行は A の まま — 2つ目の 駆動)
    c: {
      bass: [45,0,52,0, 45,0,52,0, 41,0,48,0, 41,0,48,0, 43,0,50,0, 43,0,50,0, 45,0,52,0, 55,0,57,0],
      lead: [76,0,72,0, 69,0,72,76, 74,0,72,0, 69,0,72,0, 71,0,74,0, 78,0,74,0, 76,0,79,0, 81,0,79,76],
      pad:  [[57,60,64],0,0,0,[55,60,64],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0, [57,60,64],0,0,0,[53,57,60],0,0,0, [57,60,64],0,0,0,[55,59,62],0,0,0],
      drum: [2,0,1,0, 2,0,1,0, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,0, 2,0,1,0, 2,1,2,2],
    },
  },
  // ラウンド 2 — 朝の 開けた 感じ (Fメジャー・明るく)
  round2: {
    bpm: 84,
    bass: [41,0,0,48, 0,0,41,0, 46,0,0,53, 0,0,46,0, 48,0,0,55, 0,0,48,0, 41,0,0,48, 0,0,43,0],
    lead: [65,0,69,0, 72,0,74,0, 69,0,65,0, 67,0,69,0, 72,0,74,0, 77,0,74,0, 69,0,65,0, 67,0,65,0],
    pad:  [[53,57,60],0,0,0,[55,60,65],0,0,0, [58,62,65],0,0,0,[53,58,62],0,0,0, [55,60,64],0,0,0,[57,60,64],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0],
    // I58 2周目: drum — 朝は 軽く (1小節に drum 1 + tick 2)
    drum: [2,0,0,1, 0,0,1,0, 2,0,0,1, 0,0,1,0, 2,0,0,1, 0,0,1,0, 2,0,0,1, 0,0,1,2],
    // B 節: 旋律が 一段 明るく (B 節は drum なし — 深呼吸の 節)
    b: {
      bass: [41,0,0,48, 0,0,41,0, 46,0,0,53, 0,0,46,0, 48,0,0,55, 0,0,48,0, 41,0,43,0, 46,0,48,0],
      lead: [77,0,74,0, 72,0,69,0, 74,0,77,0, 81,0,77,0, 79,0,74,0, 72,0,74,0, 77,0,72,0, 74,0,0,0],
      pad:  [[53,57,60],0,0,0,[50,53,57],0,0,0, [53,58,62],0,0,0,[50,53,57],0,0,0, [55,60,64],0,0,0,[53,57,60],0,0,0, [50,53,57],0,0,0,[53,57,60],0,0,0],
    },
    // C 節 (I58 3周目): 進行と drum は A の まま — 旋律が 流れる
    //   2つ目の 朝 (B の 深呼吸の 後 に 歩調を 戻す)
    c: {
      bass: [41,0,0,48, 0,0,41,0, 46,0,0,53, 0,0,46,0, 48,0,0,55, 0,0,48,0, 41,0,0,48, 0,0,43,0],
      lead: [69,0,72,0, 74,0,72,0, 69,0,65,0, 67,0,69,0, 72,0,74,0, 77,0,74,0, 72,0,69,0, 65,0,0,0],
      pad:  [[53,57,60],0,0,0,[55,60,65],0,0,0, [58,62,65],0,0,0,[53,58,62],0,0,0, [55,60,64],0,0,0,[57,60,64],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0],
      drum: [2,0,0,1, 0,0,1,0, 2,0,0,1, 0,0,1,0, 2,0,0,1, 0,0,1,0, 2,0,0,1, 0,0,1,2],
    },
  },
  // 決勝 — 夜の 締まり (Aマイナー・低い 鼓動が 駆ける)
  final: {
    bpm: 100,
    bass: [33,0,33,0, 36,0,33,0, 33,0,33,0, 31,0,33,0, 33,0,33,0, 36,0,33,0, 38,0,36,0, 33,0,31,0],
    lead: [0,0,69,0, 0,72,0,0, 0,0,75,0, 0,74,0,0, 0,0,69,0, 0,72,0,0, 0,0,79,0, 76,0,74,0],
    pad:  [[57,60,64],0,0,0,0,0,0,0, [55,58,62],0,0,0,0,0,0,0, [57,60,64],0,0,0,0,0,0,0, [55,59,62],0,0,0,0,0,0,0],
    // I58 2周目: drum — 決勝の 鼓動 (tick を 厚く・末尾は fill)
    drum: [2,0,1,1, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,1, 2,1,2,2],
    // B 節: 旋律が 更高的な せめぎあい (土台が 上升して 締める)
    b: {
      bass: [33,0,33,0, 36,0,33,0, 33,0,33,0, 31,0,33,0, 33,0,33,0, 36,0,33,0, 38,0,40,0, 41,0,43,0],
      lead: [0,72,0,75, 0,79,0,0, 0,72,0,75, 0,79,0,81, 0,72,0,75, 0,79,0,0, 84,0,83,0, 81,0,79,0],
      pad:  [[53,57,60],0,0,0,0,0,0,0, [55,59,62],0,0,0,0,0,0,0, [50,53,57],0,0,0,0,0,0,0, [57,60,64],0,0,0,0,0,0,0],
      drum: [2,0,1,1, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,1, 2,1,2,2],
    },
    // C 節 (I58 3周目): 土台と drum は A の まま — 旋律が 連続して
    //   突き上げる (最後の 締まり — 休止を 減らして 息を 切らせない)
    c: {
      bass: [33,0,33,0, 36,0,33,0, 33,0,33,0, 31,0,33,0, 33,0,33,0, 36,0,33,0, 38,0,36,0, 33,0,31,0],
      lead: [69,0,72,0, 75,0,72,0, 74,0,72,0, 69,0,0,0, 69,0,72,0, 75,0,79,0, 76,0,74,0, 72,0,0,0],
      pad:  [[57,60,64],0,0,0,0,0,0,0, [55,58,62],0,0,0,0,0,0,0, [57,60,64],0,0,0,0,0,0,0, [55,59,62],0,0,0,0,0,0,0],
      drum: [2,0,1,1, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,1, 2,1,2,2],
    },
  },
  // ゴール — 通った 直後の 華やかし (Cメジャー・上昇する アルペジオ)
  goal: {
    bpm: 104,
    bass: [48,0,48,55, 0,48,0,55, 41,0,41,48, 0,41,0,48, 43,0,43,50, 0,43,0,50, 48,0,52,55, 57,0,0,0],
    lead: [60,64,67,72, 76,0,72,0, 65,69,72,77, 81,0,77,0, 67,71,74,79, 83,0,79,0, 72,76,79,84, 0,0,0,0],
    pad:  [[60,64,67],0,0,0,[57,60,64],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0, [60,64,67],0,0,0,[57,60,64],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0],
    // I58 2周目: drum — お祝いの 歩調 (tick を 厚く)
    drum: [2,0,1,0, 2,1,1,0, 2,0,1,0, 2,1,1,1, 2,0,1,0, 2,1,1,0, 2,0,1,0, 2,2,1,0],
    // B 節: アルペジオが もっと 高い 方へ (紙ふぶりが 上がる)
    b: {
      bass: [48,0,48,55, 0,48,0,55, 41,0,41,48, 0,41,0,48, 43,0,43,50, 0,43,0,50, 48,0,52,0, 55,0,0,0],
      lead: [76,79,84,0, 83,0,79,0, 77,81,84,0, 83,0,79,0, 84,0,83,0, 79,0,76,0, 72,0,76,0, 79,0,0,0],
      pad:  [[60,64,67],0,0,0,[57,60,64],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0, [60,64,67],0,0,0,[55,59,62],0,0,0, [60,64,67],0,0,0,[57,60,64],0,0,0],
      drum: [2,0,1,0, 2,1,1,0, 2,0,1,0, 2,1,1,1, 2,0,1,0, 2,1,1,0, 2,0,1,0, 2,2,1,0],
    },
    // C 節 (I58 3周目): 土台と drum は A の まま — アルペジオが
    //   2度目の 山 (D6 まで 上がって 降りる — 祝いの 続き)
    c: {
      bass: [48,0,48,55, 0,48,0,55, 41,0,41,48, 0,41,0,48, 43,0,43,50, 0,43,0,50, 48,0,52,55, 57,0,0,0],
      lead: [72,76,79,0, 84,0,79,0, 77,81,84,0, 81,0,77,0, 79,83,86,0, 83,0,79,0, 84,0,79,76, 72,0,0,0],
      pad:  [[60,64,67],0,0,0,[57,60,64],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0, [60,64,67],0,0,0,[57,60,64],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0],
      drum: [2,0,1,0, 2,1,1,0, 2,0,1,0, 2,1,1,1, 2,0,1,0, 2,1,1,0, 2,0,1,0, 2,2,1,0],
    },
  },
  // 優勝 — 祝いの 行進 (Fメジャー・堂々と)
  win: {
    bpm: 96,
    bass: [41,0,0,0, 48,0,0,0, 46,0,0,0, 41,0,48,0, 41,0,0,0, 48,0,0,0, 43,0,0,0, 48,0,55,0],
    lead: [65,69,72,77, 72,69,65,0, 67,71,74,79, 74,71,67,0, 65,69,72,77, 81,0,77,0, 72,0,0,0, 77,0,0,0],
    pad:  [[53,57,60],0,0,0,[55,60,64],0,0,0, [58,62,65],0,0,0,[53,57,60],0,0,0, [60,64,67],0,0,0,[58,62,65],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0],
    // I58 2周目: drum — 行進の 歩調 (堂々と・末尾は 小さな fill)
    drum: [2,0,1,0, 2,0,1,0, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,0, 2,0,1,0, 2,0,2,0],
    // B 節: 旋律が 一段 明るく (土台が 8分音符で 歩く — 行進が 強まる)
    b: {
      bass: [41,0,41,0, 48,0,48,0, 46,0,46,0, 41,0,48,0, 41,0,41,0, 48,0,48,0, 43,0,43,0, 48,0,53,0],
      lead: [77,0,72,0, 77,0,81,0, 79,0,74,0, 77,0,0,0, 77,0,72,0, 77,0,81,0, 84,0,0,0, 81,0,77,0],
      pad:  [[53,57,60],0,0,0,[55,60,64],0,0,0, [58,62,65],0,0,0,[53,57,60],0,0,0, [60,64,67],0,0,0,[55,59,62],0,0,0, [58,62,65],0,0,0,[53,57,60],0,0,0],
      drum: [2,0,1,0, 2,0,1,0, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,0, 2,0,1,0, 2,0,2,0],
    },
    // C 節 (I58 3周目): 土台は B と 同じ 8分音符の 歩み — 旋律が
    //   和音の 音で 堂々と 告げる (最後の 行進)
    c: {
      bass: [41,0,41,0, 48,0,48,0, 46,0,46,0, 41,0,48,0, 41,0,41,0, 48,0,48,0, 43,0,43,0, 48,0,53,0],
      lead: [72,76,77,0, 72,0,77,0, 74,77,79,0, 74,0,79,0, 72,76,77,0, 81,0,77,0, 79,0,77,0, 72,0,0,0],
      pad:  [[53,57,60],0,0,0,[55,60,64],0,0,0, [58,62,65],0,0,0,[53,57,60],0,0,0, [60,64,67],0,0,0,[58,62,65],0,0,0, [53,57,60],0,0,0,[55,59,62],0,0,0],
      drum: [2,0,1,0, 2,0,1,0, 2,0,1,0, 2,0,1,1, 2,0,1,0, 2,0,1,0, 2,0,1,0, 2,0,2,0],
    },
  },
};

// I58 2周目: 鳴らす 節を 選ぶ — 偶数ループは A 節 (tr そのもの)、
//   奇数ループは B 節 (tr.b)。B 節の 無い 曲 (後方互換) は いつも A。
//   I58 3周目 (回 192): 形を A→B→A→C に — loop 1 が B・loop 3 が C
//   (tr.c)。C 節の 無い 曲は loop 3 が A に 戻る (2周目までと 同じ)。
//   スケジューラは ループごとの 切り替わりに だけ この 関数を 使う
//   (test-audio が 番人)。
export function musicSectionFor(tr, loop) {
  if (!tr) return tr;
  const ph = ((loop % 4) + 4) % 4;
  if (ph === 1 && tr.b) return tr.b;
  if (ph === 3 && tr.c) return tr.c;
  return tr;
}

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;     // I46: M キーで 切り替える 音の on/off
    this._hum = null;       // I46: 回る棒の うなり ( osc2本 + ゲイン )
    this._lastStep = 0;     // I46: 足音の throttle
    this._lastLand = 0;
    this._lastJump = -1;   // I18 2周目: ジャンプの throttle (初回は必ず鳴らす)
    this._lastHit = -1;
    this._lastFall = -1;
    this._lastCrack = 0;
    this._lastRumble = 0;
    this._lastReform = 0;
    this._lastWallWarn = 0;
    this._lastWallOut = 0;
    this._lastWallPush = 0;   // I20 3周目
    this._lastWallTick = 0;   // I20 3周目
    this._lastCp = 0;
    this._lastMenu = -1;     // I55 2周目: メニューの 動き tick の throttle
    this._lastMenuOk = -1;   // I55 2周目: メニューの 確定 chime の throttle
    this._musicWanted = null;   // I58: 欲しい 曲の名前 (ctx が 無い 間も 覚える)
    this._music = null;         // I58: 鳴っている 曲 { name, g, step, nextTime, timer }
    this._musicNoiseBuf = null; // I58 2周目: drum 層の 共有ノイズバッファ
    this._musicDuckMul = 1;     // I64 2周目: 一時停止の 下げ度 (1 = 通常)
    this._musicIn = null;       // I58 3周目: 音楽バス (残響の 手前)
    this._musicDelay = null;    // I58 3周目: 残響の ディレイ (曲ごとに 速さを 合わせる)
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    // I46: ミュート 状態を 覚えて いるなら 最初から 0 (ミュート中に
    //   ensure されても 鳴らない)
    this.master.gain.value = this.muted ? 0 : MASTER_GAIN;
    // I18: リミッタ — 優勝の和音など 何音も 重なっても 割れない (しきい -18dB・比 12)。
    // master 0.22 は 「大きすぎない」 のが 第一目標 なので、上限を 硬件で 締める。
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -18;
    this.limiter.knee.value = 8;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.12;
    this.master.connect(this.limiter);
    this.limiter.connect(this.ctx.destination);
    // I58: 最初の 操作で 曲を 始める (Autoplay 政策 — ctx は ここまで 作らない)
    // I58 2周目: drum 層の 共有ノイズバッファを 1回 だけ 作る
    //   (毎音符では 作らない — 0.25 s ぶん・減衰付きの 白い 噪声)。
    if (!this._musicNoiseBuf) {
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.25));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      this._musicNoiseBuf = buf;
    }
    // I58 3周目 (回 192): 音楽バスの 残響 — 付点8分音符 の
    //   フィードバックディレイ。バス (_musicIn) は master の 手前に
    //   1つだけ 作り、曲の ゲインは ここに 繋ぐ (効果音は master 直结し
    //   の まま — 残響が 効果音に かからない)。delayTime は 曲ごとの
    //   bpm に 合わせて _startMusic が 設定する (ここでの 既定は 中間)。
    if (!this._musicIn) {
      this._musicIn = this.ctx.createGain();
      this._musicIn.connect(this.master);
      const dly = this.ctx.createDelay(1.0);
      dly.delayTime.value = 0.5;
      const fb = this.ctx.createGain();
      fb.gain.value = MUSIC_ECHO.feedback;
      const wet = this.ctx.createGain();
      wet.gain.value = MUSIC_ECHO.wet;
      this._musicIn.connect(dly);
      dly.connect(fb); fb.connect(dly);
      dly.connect(wet); wet.connect(this.master);
      this._musicDelay = dly;
    }
    if (this._musicWanted && !this._music) this._startMusic(this._musicWanted);
  }

  _env(gain, t0, a, d, peak = 1) {
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  _tone(freq, t0, dur, type = 'sine', peak = 0.5, slideTo = null) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    this._env(g, t0, 0.01, dur, peak);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  // filterTo を 渡すと filterFreq から filterTo へ 掃引する (風の 音など)
  _noise(t0, dur, peak = 0.4, filterFreq = 1200, filterTo = null) {
    if (!this.ctx) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq;
    if (filterTo) f.frequency.exponentialRampToValueAtTime(filterTo, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.value = peak;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  }

  jump() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastJump < 0.07) return;   // I18 2周目: 連打 throttle
    this._lastJump = now;
    // I18 2周目: 回数の多い音なので 少し 高さを変えて 単調さを 消す +
    // 軽い 風切り (whoosh) を 重ねて 「跳んだ」が 読めるように。
    const d = 1 + (Math.random() - 0.5) * 0.06;
    this._tone(340 * d, now, 0.16, 'sine', 0.3, 620 * d);
    this._noise(now, 0.12, 0.08, 700, 2600);
  }
  land(impact = 8) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastLand < 0.09) return;
    this._lastLand = now;
    // 着地の強さで音の太さと高さを変える (I03)
    // I46: 上限 0.5 → 0.45 — 足音/うなり/合図と 全体の 大きさを そろえる
    const peak = Math.min(0.45, 0.16 + impact * 0.02);
    this._noise(now, 0.08 + Math.min(0.07, impact * 0.005), peak, 480 + impact * 45);
    // I18 2周目: 低い  drum を 重ねる — 着地の 「重さ」が 出ます。
    // impact が 強いほど 太く低く (ノイズの 側と 同じ 強さの 式)。
    this._tone(100 + impact * 2, now, 0.12, 'sine', Math.min(0.28, 0.08 + impact * 0.012), 46);
  }
  dive() { if (!this.ctx) return; this._tone(500, this.ctx.currentTime, 0.22, 'triangle', 0.3, 180); }
  crack() {   // I10: 落ちる床が揺れ始める (石の ひび)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastCrack < 0.15) return;
    this._lastCrack = now;
    this._noise(now, 0.1, 0.3, 900);
    this._tone(150, now, 0.14, 'square', 0.16, 75);
  }
  rumble() {  // I10: 落ちる床が落ちるとき (低い  rumble)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastRumble < 0.2) return;
    this._lastRumble = now;
    this._noise(now, 0.3, 0.35, 300);
    this._tone(90, now, 0.35, 'sine', 0.25, 45);
  }
  reform() {  // I10: 落ちる床が戻るとき (やわらかい 光の音)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastReform < 0.25) return;
    this._lastReform = now;
    this._tone(620, now, 0.28, 'sine', 0.1, 930);
  }
  wallWarn() { // I20: 押し出す壁が 出始める (2 回の 短い 警告ビープ)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWallWarn < 0.2) return;
    this._lastWallWarn = now;
    this._tone(520, now, 0.06, 'square', 0.09);
    this._tone(520, now + 0.11, 0.06, 'square', 0.09);
  }
  wallOut() { // I20 2周目: 壁が 出た (低い ドスン + 短い 摩擦ノイズ)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWallOut < 0.25) return;
    this._lastWallOut = now;
    this._noise(now, 0.16, 0.3, 500);
    this._tone(130, now, 0.22, 'sine', 0.22, 55);
  }
  wallPush() { // I20 3周目: 壁が 走り手を 押し出した (短い 低い 押し 音)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWallPush < 0.2) return;
    this._lastWallPush = now;
    this._noise(now, 0.1, 0.2, 420);
    this._tone(95, now, 0.14, 'sine', 0.16, 60);
  }
  wallTick() { // I20 3周目: 警告が 後半 (warnK 2) に入った — 高い 機械の tick 一発
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWallTick < 0.15) return;
    this._lastWallTick = now;
    this._tone(880, now, 0.045, 'square', 0.07);
  }
  checkpoint(step = 0, total = 3) { // I24: チェックポイントを 通った (明るく 短い 2音の chime)
    // I24 2周目: 通った 数に 合わせて 高さ が 上がる (0 → 1 で 4度分)。
    //   ゴールに 近づくほど 明るく — 進みぐあいが 音でも 読める。
    //   低い 土台 (1オクターブ下) を 重ねて 薄く ならないように。
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastCp < 0.25) return;
    this._lastCp = now;
    const k = total > 1 ? Math.min(1, Math.max(0, step / (total - 1))) : 0;
    const mul = Math.pow(2, k * 5 / 12);
    this._tone(784 * mul, now, 0.12, 'sine', 0.2);
    this._tone(1174.7 * mul, now + 0.09, 0.2, 'sine', 0.18);
    this._tone(392 * mul, now, 0.24, 'sine', 0.09);
    // I24 3周目: 通しすぎた 感じの 風の sweep (上に 掃引する 薄い 音)。
    //   chime の 前に 重なる と 雑音に なるので 少し 遅らせて 出す。
    this._noise(now + 0.05, 0.18, 0.045, 800, 2600);
  }
  respawn() { // I24 2周目: チェックポイントから 走り直し (やわらかい 上昇の 光の音)。
    //   落ちた音 (fall: 下へ 掃引する 風) と 逆の 形で 「もういちど」を 鳴らす。
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(392, now, 0.22, 'sine', 0.1, 523.3);
    this._tone(784, now + 0.1, 0.26, 'sine', 0.08);
    this._noise(now, 0.3, 0.05, 900, 2400);   // 雲が 晴れる やわらかい 風
  }
  hit() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastHit < 0.12) return;   // I18 2周目: 棒に 連続して 触れても 割れない
    this._lastHit = now;
    const t = now;
    // I46: 0.42 → 0.38 — 一番 大きな 一発音を 少し 締める (予算表参照)
    this._noise(t, 0.14, 0.38, 2200);
    this._tone(190, t, 0.2, 'square', 0.22, 85);
    // I18 2周目: twang (はじき飛ばされる 時の 残響) を 1 本 足す。
    this._tone(330, t + 0.02, 0.3, 'triangle', 0.16, 105);
  }
  fall() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastFall < 0.35) return;  // I18 2周目: 連鎖落下でも 重ならない
    this._lastFall = now;
    const t = now;
    this._tone(600, t, 0.7, 'sine', 0.26, 90);
    // I18 2周目: 下へ 掃引する 風 (雲の海へ 落ちる 感じ)。
    this._noise(t, 0.85, 0.14, 1500, 180);
  }
  // ---- I46 (回 120): 新規の 3音 + ミュート ----

  footstep(speed = 7, foot = 0) {
    // 走る 足音 — 間隔は 呼び手 (main.js) が 速さで 決める (+ 微かな 揺れ)。
    //   ここでは 速さに 合わせて 強さと 明瞭さだけ を 変える
    //   (遅い = 柔らかく 小さい / 速い = 明瞭に)。土を 踏む 音:
    //   短い ノイズ + 低い drum の 2層。何十回も 鳴るので ピークは 低い。
    //   I46 2周目: foot (0/1) で 左右の 足を 交互に — 左は 低く 柔らかく、
    //   右は 高く 明瞭に (仅かだが 足運びが 聞える)。予算 SFX_BUDGET.footstep
    //   の 内側に 収める (ノイズ ≤0.10・drum ≤0.08)。
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastStep < 0.1) return;   // 連打 throttle
    this._lastStep = now;
    const k = Math.min(1, Math.max(0, (speed - 1) / 6));
    const side = foot ? 1 : 0;
    const d = (1 + (Math.random() - 0.5) * 0.14) * (side ? 1.09 : 0.93);
    this._noise(now, 0.045 + k * 0.02, 0.05 + k * 0.05,
      (420 + k * 620) * (side ? 1.18 : 0.88));
    // I46 4周目: 速いほど 高い drum (140→164 Hz・扫引も 85→99) —
    //   速さが 音程でも 読める (ピークは 無変更 — 予算の 内側)。
    this._tone((140 + k * 24) * d, now, 0.05, 'sine', 0.045 + k * 0.035,
      (85 + k * 14) * d);
    // I46 3周目: 速い時の 擦れ音 — k > 0.55 で 薄い 高い 噪声を 1本
    //   (土を 蹴り出す 感じ)。ピーク ≤ 0.02+0.45×0.033 ≈ 0.035 —
    //   予算 SFX_BUDGET.footstep (0.10) の 内側に 収める。
    if (k > 0.55) {
      this._noise(now + 0.014, 0.035, 0.02 + (k - 0.55) * 0.033,
        2400 * (side ? 1.12 : 0.94), 1400);
    }
  }

  startHum() {
    // 回る棒の うなり — 僅かに ずらした 低音 2本 (82/88 Hz = 6 Hz の ビート)
    //   を lowpass 越しに 出す。鳴らしっぱなしで ゲインだけ 距離で 動かす
    //   (updateHum)。Oscillator は stop() まで 生き続けるので、
    //   使い捨てない (毎フレーム 作り直さない)。
    //   I46 2周目: 倍音 o3 (2倍の 高さ・薄い) + 回転 トレモロ —
    //   tg (乗算ノード・基準 1.0) に lfo が ±0.2 だけ 揺さを 足す
    //   (棒の 通過が 音でも 読める)。lfo の 速さは updateHum が
    //   棒の 速さに 合わせて 動かす (作り直さない)。加算で なく
    //   乗算なので ゲインが 0の 所では 震れない (予算も 守れる)。
    if (!this.ctx || this._hum) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.value = 0.0001;
    const tg = this.ctx.createGain();
    tg.gain.value = 1.0;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 340;   // 甲高く ならないように (うなりは 低く)
    const o1 = this.ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = 82;
    const o2 = this.ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = 88;
    // 倍音 — 2オクターブの 端 (164/176 の 中間 170) を 薄く 重ねる。
    const o3 = this.ctx.createOscillator();
    o3.type = 'sine';
    o3.frequency.value = 170;
    const g3 = this.ctx.createGain();
    g3.gain.value = 0.3;
    // トレモロ — lfo が tg (乗算) を 0.8〜1.2 に 揺らす。
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.8;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 0.2;
    o1.connect(f); o2.connect(f); o3.connect(g3); g3.connect(f);
    lfo.connect(lfoDepth); lfoDepth.connect(tg.gain);
    f.connect(tg); tg.connect(g); g.connect(this.master);
    o1.start(t); o2.start(t); o3.start(t); lfo.start(t);
    this._hum = { o1, o2, o3, g3, lfo, lfoDepth, f, tg, g };
  }

  updateHum(dist, speed = 3) {
    // 近いほど 大きい (二乗で 落ちる — 遠ざけると すぐ 消える 感じ)。
    //   dist が null/不定 (play でない・棒が ない) なら 0 へ。
    //   speed (棒の 角速度) が 速いほど 一段 強く (最大 1.25倍)。
    if (!this.ctx) return;
    if (dist == null || !Number.isFinite(dist)) {
      if (this._hum) this._hum.g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
      return;
    }
    this.startHum();
    if (!this._hum) return;
    const k = Math.max(0, 1 - dist / HUM_RANGE);
    const sm = Math.min(1.25, 0.75 + speed * 0.12);
    const target = Math.max(0.0001, HUM_MAX * k * k * sm);
    const t = this.ctx.currentTime;
    this._hum.g.gain.setTargetAtTime(target, t, 0.08);
    // I46 2周目: 近いほど 甲高く (240→520 Hz の lowpass 掃引 — 遠くでは
    //    そのまま 低く 抑える)。トレモロは 棒の 速さで 揺れる (2枚の 棒が
    //   1回転で 2回 通る 感じ = speed/π Hz・0.25〜1.6 に 抑える)。
    this._hum.f.frequency.setTargetAtTime(220 + k * 400, t, 0.1);
    // I46 3周目: 近いほど 低音そのものも 一段 上げる (82→86 / 88→92 /
    //   倍音 170→178)。2つの 基本音の 差 6 Hz は 保たれるので ビートは
    //   そのまま — 「棒が 迫って いる」緊迫が 音程でも 読める。
    this._hum.o1.frequency.setTargetAtTime(82 + k * 4, t, 0.12);
    this._hum.o2.frequency.setTargetAtTime(88 + k * 4, t, 0.12);
    this._hum.o3.frequency.setTargetAtTime(170 + k * 8, t, 0.12);
    const lfoHz = Math.min(1.6, Math.max(0.25, speed / Math.PI));
    this._hum.lfo.frequency.setTargetAtTime(lfoHz, t, 0.15);
    // I46 4周目: 近いほど トレモロの 揺れが 深い (0.2→0.35) —
    //   遠くでは 薄く 震えるだけ、近づくと 棒の 通過が 明瞭に 揺れる。
    //   (HUM_MAX 0.11 と 合わせて 予算 0.19 の 内側に 収める。)
    this._hum.lfoDepth.gain.setTargetAtTime(0.2 + k * 0.15, t, 0.15);
  }

  stopHum() {
    // うなりを 止める (約 0.6 s で フェードして osc を 解放)。
    //   teardown と roundEnd の ために。冪等。
    if (!this._hum) return;
    const h = this._hum;
    this._hum = null;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    h.g.gain.setTargetAtTime(0.0001, t, 0.1);
    h.o1.stop(t + 0.7);
    h.o2.stop(t + 0.7);
    h.o3.stop(t + 0.7);   // I46 2周目: 倍音と トレモロも 一緒に 止める
    h.lfo.stop(t + 0.7);
  }

  roundStart(round = 1) {
    // ラウンドの 始まりの 合図 — 低い 3音 が 上昇する horn。
    //   カウントの ビープ (440 の 短い 音) や GO の 和音 (A メジャー)
    //   と 形が 違う — 「ラウンドが 始まり、まもなく カウント」が
    //   音でも 読める。紹介 (roundIntro) の 同時 に 鳴らす。
    //   I46 2周目: ラウンドごとに 動機を 変える — R1 (黄昏) は 従来どおり
    //   レ→ラ、R2 (朝) は 半音 上げて 開けた 感じ、R3 (決勝・夜) は
    //   低い ラ→ミ の 厳かな 合図 (伸びも 長い)。引数なしは R1 (互換)。
    //   I46 3周目: 動機を 3音の 上昇に した — 3コメめは f1 の 8度上
    //   (R1: レ→ラ→レ / R2: ミ→シ→ミ / R3: ラ→ミ→ラ)。呼びが 一段
    //   力強く なる。予算 SFX_BUDGET.roundStart (horn 1音 ≤0.20) の 内側。
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const r = round === 3 ? 3 : (round === 2 ? 2 : 1);
    let f1, f2, base, dur1, dur2;
    if (r === 3) { f1 = 220; f2 = 329.6; base = 110; dur1 = 0.5; dur2 = 0.62; }
    else if (r === 2) { f1 = 329.6; f2 = 493.9; base = 164.8; dur1 = 0.4; dur2 = 0.48; }
    else { f1 = 293.7; f2 = 440; base = 146.8; dur1 = 0.42; dur2 = 0.5; }
    this._tone(f1, t, dur1, 'triangle', 0.2);
    this._tone(f2, t + 0.16, dur2, 'triangle', 0.18);
    // I46 3周目: 3コメめの 音 (f1 の 8度上・薄く 短く) — 上昇の 呼びを 締める。
    this._tone(f1 * 2, t + 0.34, dur2 * 0.9, 'triangle', 0.14);
    this._tone(base, t, dur2 + 0.1, 'sine', 0.09);   // 低い 土台
    // I46 2周目: 2音めの 上に 薄い きらめき (8度上・非常に 小さい)。
    this._tone(f2 * 2, t + 0.18, dur2 * 0.6, 'sine', 0.05);
    // I46 4周目: 低い 鐘の 土台 (base の 半分・長い 減衰) —
    //   3音の 呼びを 厳かに 締める (0.06 — 予算 0.20 の 内側)。
    this._tone(base / 2, t, dur2 + 0.35, 'sine', 0.06);
    this._noise(t + 0.02, 0.4, 0.04, 700, 2400);   // やわらかい 風 うねり
  }

  // ---- I55 2周目 (回 159): タイトルメニューの 音 ----

  menuMove(dir = 0) {
    // 選びを 動かす — やわらかい 短い tick。方向が 音でも 読める:
    //   下/右 (dir>0) は 高く・上/左 (dir<0) は 低く・ホバー (0) は 中間。
    //   連続して 鳴るので ピークは 低く (osc 0.10 + 倍音 0.03)。
    //   予算 SFX_BUDGET.menu の 内側。
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastMenu < 0.045) return;   // 連打 throttle
    this._lastMenu = now;
    const f = dir > 0 ? 740 : (dir < 0 ? 600 : 660);
    this._tone(f, now, 0.05, 'sine', 0.1);
    this._tone(f * 2, now, 0.035, 'sine', 0.03);   // 薄い 倍音
  }

  menuConfirm() {
    // 選びの 確定 (あそびかた / 音 入切) — 小さく 明るい 2音の chime。
    //   「はじめる」では 鳴らさない (カウントの ビープが 引き継ぐ —
    //   重ねない)。「選んだ」が 音でも 読める。
    //   予算 SFX_BUDGET.menu の 内側 (1音 ≤ 0.12)。
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastMenuOk < 0.12) return;
    this._lastMenuOk = now;
    this._tone(784, now, 0.09, 'sine', 0.12);
    this._tone(1174.7, now + 0.07, 0.14, 'sine', 0.1);
  }

  // ---- I58 (回 132): 音楽 (WebAudio の 短い 曲) ----

  _musicNote(t, midi, dur, type, peak, dest, detune = 0) {
    // 1音符 = osc 1本 + ゲイン (音楽バス 越しに master へ)。
    //   周波数は MIDI → Hz (440 の 12等分)。
    //   I58 2周目: detune (セント) — パッドを ±6セントの 2本で 鳴らして
    //   僅かな 揺らぎ (コーラス) を 出す 用に 使う。
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    if (detune) o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.05, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
  }

  _musicDrum(t, kind, dest) {
    // I58 2周目: drum 層 — 共有ノイズバッファを 使い回す (毎音符では
    //   buffer を 作らない)。kind 2 = 低い drum (lowpass 越しの 噪声 +
    //   下へ 掃引する 低い 正弦)、kind 1 = 高い tick (bandpass の 薄い
    //   噪声)。ピークは MUSIC_PEAKS.drum (tick は 0.55 倍) — 音楽全体で
    //   効果音より 必ず 小さい (予算は test-audio が 検査)。
    if (!this.ctx || !this._musicNoiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._musicNoiseBuf;
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    let peak, dur;
    if (kind === 2) {
      f.type = 'lowpass'; f.frequency.value = 240;
      peak = MUSIC_PEAKS.drum; dur = 0.12;
    } else {
      f.type = 'bandpass'; f.frequency.value = 1900;
      peak = MUSIC_PEAKS.drum * 0.55; dur = 0.05;
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t);
    if (kind === 2) {
      // 低い drum の 重さ — 85 → 45 Hz へ 掃引する 短い 正弦。
      const o = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(85, t);
      o.frequency.exponentialRampToValueAtTime(45, t + dur);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(MUSIC_PEAKS.drum * 0.8, t + 0.008);
      og.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.02);
      o.connect(og); og.connect(dest);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }

  _musicScheduleStep(tr, m, step, t) {
    // 1ステップ = 8分音符。3層 (土台 / 旋律 / 和音) を 表の 値で 鳴らす。
    //   I58 2周目: 節は musicSectionFor が 選ぶ (A→B→A→B…)。
    //   パッドは detune ±6セントの 2本 (ピークは 半分ずつ — 合計は
    //   従来と 同じ)。drum が 有れば 強弱表の 値で 鳴らす。
    const sec = musicSectionFor(tr, m.loop);
    const stepDur = 60 / tr.bpm / 2;
    const b = sec.bass[step];
    if (b) this._musicNote(t, b, stepDur * 3.2, 'triangle', MUSIC_PEAKS.bass, m.g);
    const l = sec.lead[step];
    if (l) this._musicNote(t, l, stepDur * 1.7, 'sine', MUSIC_PEAKS.lead, m.g);
    const p = sec.pad[step];
    if (p) for (const n of p) {
      this._musicNote(t, n, stepDur * 7, 'sine', MUSIC_PEAKS.pad * 0.5, m.g, -6);
      this._musicNote(t, n, stepDur * 7, 'sine', MUSIC_PEAKS.pad * 0.5, m.g, 6);
    }
    const d = sec.drum ? sec.drum[step] : 0;
    if (d) this._musicDrum(t, d, m.g);
  }

  _musicTick() {
    // 先読み スケジューラ — 0.15 s ぶん 先に 音符を 積む (setInterval 50 ms)。
    const m = this._music;
    if (!m || !this.ctx) return;
    if (this.ctx.state !== 'running') {
      // 止まっている 間は 現在地に 追いつかせる (再開時に バーストしない)
      m.nextTime = this.ctx.currentTime + 0.06;
      return;
    }
    const tr = MUSIC_TRACKS[m.name];
    if (!tr) return;
    const nSteps = tr.bass.length;   // 32 ステップ (4 小節)
    const stepDur = 60 / tr.bpm / 2;
    const ahead = this.ctx.currentTime + 0.15;
    let guard = 0;
    while (m.nextTime < ahead && guard++ < 64) {
      this._musicScheduleStep(tr, m, m.step, m.nextTime);
      m.step = (m.step + 1) % nSteps;
      if (m.step === 0) m.loop++;   // I58 2周目: 1周するごとに A↔B
      m.nextTime += stepDur;
    }
  }

  _startMusic(name) {
    // 曲を 始める — 新しい ゲインで 1.0 s に わたって 立て、前の 曲は
    // 0.25 s の 時定数で 消す (クロスフェード — 切れない)。
    if (!this.ctx || !MUSIC_TRACKS[name]) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    // I64 2周目: 一時停止の あいだ に 始まった 曲も 下げた 状態から
    //   立てる (_musicDuckMul は resume で 1に 戻る — 下げっぱなしにしない)。
    g.gain.linearRampToValueAtTime(MUSIC_GAIN * this._musicDuckMul, t + 1.0);
    // I58 3周目: 音楽バス (残響の 手前) に 繋ぐ — バスが 無ければ
    //   (ensure 前 など) master 直结し の まま。
    g.connect(this._musicIn || this.master);
    // I58 3周目: 残響の 速さを 曲の 速さに 合わせる —
    //   付点8分音符 = 1.5 × 8分音符 (60/bpm/2)。最大 1.0 s に 丸める
    //   (遅い bpm でも ディレイの 上限の 内)。
    if (this._musicDelay) {
      const tr = MUSIC_TRACKS[name];
      this._musicDelay.delayTime.value =
        Math.min(1.0, 60 / tr.bpm / 2 * 1.5);
    }
    const old = this._music;
    if (old) {
      clearInterval(old.timer);
      old.g.gain.setTargetAtTime(0.0001, t, 0.25);
      const to = setTimeout(() => old.g.disconnect(), 1600);
      if (typeof to.unref === 'function') to.unref();
    }
    const m = { name, g, step: 0, loop: 0, nextTime: t + 0.08, timer: null };
    m.timer = setInterval(() => this._musicTick(), 50);
    if (m.timer && typeof m.timer.unref === 'function') m.timer.unref();
    this._music = m;
    this._musicTick();   // 最初の 分を すぐ 積む
  }

  _fadeMusicOut() {
    const m = this._music;
    if (!m) return;
    this._music = null;
    clearInterval(m.timer);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    m.g.gain.setTargetAtTime(0.0001, t, 0.3);
    const to = setTimeout(() => m.g.disconnect(), 2000);
    if (typeof to.unref === 'function') to.unref();
  }

  setMusicTrack(name) {
    // I58: 鸣っている 曲を 変える (main.js の ループが 毎フレーム 呼ぶ)。
    //   name が null / 未知の 曲名 → 静かに 消す。同じ名前の 呼び出しは
    //   no-op (毎フレーム 呼ばれても クロスフェードし直しらない)。
    //   ctx が 無い 間も 欲しい 曲を 覚えて おき、ensure の ときに 始める。
    if (name != null && !MUSIC_TRACKS[name]) name = null;
    if (name === this._musicWanted) return;
    this._musicWanted = name;
    if (!this.ctx) return;
    if (name == null) { this._fadeMusicOut(); return; }
    this._startMusic(name);
  }

  stopMusic() {
    // I58: 曲を 止める (teardown と 検査用)。setMusicTrack(null) と 同じ。
    this._musicWanted = null;
    this._fadeMusicOut();
  }

  setMusicDuck(on) {
    // I64 2周目 (回 168): 一時停止の あいだ 音楽を 下げる/戻す。
    //   鳴っている 曲の ゲインを 0.12 s の 時定数で なめらかに 移す
    //   (クロスフェードの 曲の 切り替わりと 同じ 道具 — 切れない)。
    //   ctx が 無い 間も 倍率を 覚えて おき、ensure で 始まる 曲に
    //   反映される (_startMusic の ランプ先)。同じ 値の 呼び出しは
    //   無害 (毎フレーム 呼べない 所但在意ではない — pause/resume
    //   の 出来事から だけ 呼ぶ)。
    this._musicDuckMul = on ? MUSIC_DUCK : 1;
    const m = this._music;
    if (!this.ctx || !m) return;
    const t = this.ctx.currentTime;
    m.g.gain.setTargetAtTime(MUSIC_GAIN * this._musicDuckMul, t, 0.12);
  }

  setMuted(m) {
    // I46: 音の on/off — master の ゲインを 0 / 既定へ なめらかに 移す。
    //   ctx が 無い 間も muted 状態は 覚えて おき、ensure の ときに 反映する。
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER_GAIN,
        this.ctx.currentTime, 0.03);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  count(n) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (n > 0) {
      this._tone(440, t, 0.15, 'sine', 0.35);
      this._tone(220, t, 0.15, 'sine', 0.12);   // I18 2周目: 低い 层 (数字の 重さ)
    } else {
      // I18 2周目: GO は 3 音の 和音 (A メジャー) — 「始まり」が 数字と 違う物に なる。
      [880, 1108.7, 1318.5].forEach((f, i) => this._tone(f, t + i * 0.015, 0.45, 'sine', 0.2));
      this._tone(440, t, 0.45, 'sine', 0.15);
    }
  }
  goal() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => this._tone(f, t + i * 0.09, 0.25, 'triangle', 0.3));
    // I18 2周目: 低い 土台 + 高い きらめき — アルペジオの 前後を 埋める。
    this._tone(261.6, t, 0.6, 'sine', 0.14);
    this._tone(2093, t + 0.38, 0.3, 'sine', 0.07);
  }
  out() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [392, 330, 262].forEach((f, i) => this._tone(f, t + i * 0.13, 0.3, 'sine', 0.26));
    // I18 2周目: 低い パッド (脱落の 沈む 感じ) を UNDER に 引く。
    this._tone(130.8, t, 0.8, 'sine', 0.1, 98);
  }
  win() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047, 1319].forEach((f, i) => this._tone(f, t + i * 0.12, 0.5, 'triangle', 0.32));
    [523, 659, 784].forEach(f => this._tone(f, t + 0.65, 0.9, 'sine', 0.2));
    // I18 2周目: 高い きらめき ×2 (紙ふぶきの 華やかし)。
    this._tone(1568, t + 0.65, 0.4, 'sine', 0.07);
    this._tone(2093, t + 0.78, 0.5, 'sine', 0.06);
  }
}