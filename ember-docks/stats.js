// stats.js — ゲームの成績 (回 38 / I36): 倒した数・当てた率・ラウンドごとの勝ち負け。
// 純粋モジュール: DOM も three も触らないので node でそのまま試せる
// (flow.js / state.js / titlecam.js と同じ方針、回 14 / 23 / 28)。
//
// 記録のしかた:
//   - recordShot(): 弾を発射するごとに 1 (player.js の onFire が呼ばれる時点。
//     空弾 (弾 0) では呼ばれないので "引き金来的もの" ではなく "実際に出た弾" 数)
//   - recordHit(): 発射した弾が **敵ロボット** に当たったごとに 1。
//     壁や床に当たった弾は "当てた" に入れない (命中率は "敵に当てた率")
//   - recordKill(): ロボットを倒したごとに 1
//   - recordRound(won, reason): ラウンドの終わりに 1 件積む (flow.js の endRound が呼ぶ)
//
// resetGame() は "ゲームのやり直し" (startGame) でのみ呼ぶ。
// ラウンドごとではない: 倒した数と命中率はゲーム全体の間を数える。
// ラウンドごとの勝ち負けは rounds に残る物として見せる。
//
// 回 78 (I36 2 周目): ラウンドごとの "倒した数" も rounds に残す。
//   recordKill が roundKills を増やし、recordRound がその値をスナップショットして
//   0 に戻す。endRound はラウンドごとに 1 回しか呼ばれない (phase guard) ので
//   スナップショットのタイミングは必ず "ラウンドの終わり" になる。
//   flow.js は触らない (recordRound の呼び出しは従来と同一)。
//
// 表示の組み立て (formatAccuracy / roundChipText / killGlyphPlan) もここに置く:
// DOM に触れない純粋関数なので node でそのまま検査できる (stats-check.mjs)。
// main.js は "値を書いて DOM に渡す" だけで、計算を二重に持たない (回 2 の教訓)。
export const KILL_GLYPH_MAX = 12; // 結果画面に並べる章の上限 (超えると "+N")

export function createStats(){
  return {
    shots: 0,   // 発射した弾の数
    hits: 0,    // 敵ロボットに当たった弾の数
    kills: 0,   // 倒したロボットの数
    roundKills: 0, // 今ラウンドの倒した数 (recordRound でスナップショットされる)
    rounds: [], // ラウンドごとの結果 { won, reason, kills } (古い順)

    resetGame(){
      this.shots = 0;
      this.hits = 0;
      this.kills = 0;
      this.roundKills = 0;
      this.rounds.length = 0;
    },

    recordShot(){ this.shots++; },
    recordHit(){ this.hits++; },
    recordKill(){ this.kills++; this.roundKills++; },
    recordRound(won, reason){
      this.rounds.push({ won: !!won, reason: reason || '', kills: this.roundKills });
      this.roundKills = 0;
    },

    // 命中率 (0..1)。1 発も撃たなければ null (0% ではなく "まだ数えない")。
    accuracy(){
      return this.shots > 0 ? this.hits / this.shots : null;
    },
    // ラウンドごとの勝ち数 / 負け数 (rounds から数える。game.playerWins とは別。
    // playerWins は "ゲームの勝ち数" で 5 勝で終わるのに対し、rounds は全ラウンドの記録)
    roundWins(){ return this.rounds.filter(r => r.won).length; },
    roundLosses(){ return this.rounds.filter(r => !r.won).length; },
  };
}

// ---- 表示の組み立て (純粋関数: 文字列と数だけ返す。DOM は触らない) ----

// 命中率の表示。1 発も撃たなければ "—" (0% に見せない)。
// 2 周目: 百分率と内訳を分けて返す (main.js が "34%" と "12 / 36 発" を別元素に書く)。
export function formatAccuracy(stats){
  const acc = stats.accuracy();
  if (acc === null) return { text: '—', detail: null };
  return {
    text: `${Math.round(acc * 100)}%`,
    detail: `${stats.hits} / ${stats.shots} 発`,
  };
}

// ラウンドごとのチップの文言: "R1 勝 · 4 倒した"。
// 倒した数は 2 周目で足したもの (1 周目は "R1 勝" だけだった)。
export function roundChipText(r, i){
  const kills = (r && Number.isInteger(r.kills) && r.kills >= 0) ? r.kills : 0;
  return `R${i + 1} ${r && r.won ? '勝' : '負'} · ${kills} 倒した`;
}

// 倒した数の章の並び方。上限を超えると "章 +N" にまとめる。
// { shown: 並べる章の数, overflow: 超えた数 (0 なら章之外的物は無い) }
export function killGlyphPlan(kills){
  const n = (Number.isInteger(kills) && kills > 0) ? kills : 0;
  return { shown: Math.min(n, KILL_GLYPH_MAX), overflow: Math.max(0, n - KILL_GLYPH_MAX) };
}