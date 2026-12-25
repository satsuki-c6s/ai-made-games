// ソラワタリ — ラウンド状態機械 (I21)。
// 純粋な論理: THREE も DOM も 音も 知らない。main.js が ゲーム本体で使い、
// node (tools/test-gamstate.mjs) が 同じ模块で ラウンドを 早回しして
// getState() の 数 (通れる数・脱落の数・finished・qualifyCount・…) を 確かめる。
//
// 副作用 (UI・音・物理) は main.js の 仕事: tick() は 出来事 (event) の
// 配列を 返すだけなので、node では 画面なしで 1 ラウンドを 何 hundred 倍の
// 速さで 進められる。
//
// 不変条件 (test-gamstate.mjs が 検証する):
//   - play 中: finished <= qualifyCount (tick の 締め切りで 必ず 守られる)
//   - finishOrder に 同じ id が 2回 出ない (onGoal は 重複を 拒む)
//   - qualifiedIds = finishOrder.slice(0, qualifyCount) (endRound で スナップショット・I13)
//   - 通った数 (qualifiedIds.length) + 脱落の数 (pool - qualifiedIds.length)
//     = pool の 人数
//   - timeLeft は play 中に 単調減少、roundTime は 単調増加
//   - I64 (回 138): pause/resume/toTitle — Esc で 止める。paused の
//     あいだ tick() は 何も 進めない (時間と 走り手も 止まる)。

export const QUALIFY = [16, 8, 1];     // ラウンドごとの 通れる数
export const ROUND_TIME = 150;        // 2 分 30 秒
export const COUNT_TIME = 3.0;        // 始まりの 3・2・1
export const ROUND_INTRO_TIME = 2.4;  // I13 2周目: カウントの 前の ラウンド紹介
export const ROUND_END_TIME = 4.2;    // ラウンドの 終わりの 表示時間

export function makeGameState(runnerCount = 24) {
  const allIds = [];
  for (let i = 0; i < runnerCount; i++) allIds.push(i);

  const gs = {
    phase: 'title',           // title|countdown|play|paused|roundEnd|gameOver
    round: 1,
    timeLeft: ROUND_TIME,
    roundTime: 0,
    countdownT: 0,
    roundEndT: 0,
    countStep: -1,
    introShown: false,    // I13 2周目: この countdown で 紹介を 出したか
    finished: 0,
    qualifyCount: QUALIFY[0],
    finishOrder: [],
    qualifiedIds: [],         // このラウンドで通った id (endRound で確定・I13)
    playerPool: null,         // 次ラウンドに出る走り手の id (null = 全人)
    playerStatus: 'running',  // running|qualified|out|won
    playerFalls: 0,
    pausedFrom: null,         // I64: 一時停止の 前の phase (countdown|play・null = 停止中ではない)
  };

  function poolIds() { return gs.playerPool || allIds; }

  function beginRound() {
    const pool = poolIds();
    gs.timeLeft = ROUND_TIME;
    gs.roundTime = 0;
    gs.finished = 0;
    // 通れる数は pool の人数を超えない (I13): ラウンド 1 で 16 人未満しか
    // ゴールしなかったとき、ラウンド 2 の pool が 8 人未満でも
    // 「ゴールした全員が通れる」ように 締切り回数の 上限を しめる。
    gs.qualifyCount = Math.min(QUALIFY[gs.round - 1], pool.length);
    gs.finishOrder = [];
    gs.qualifiedIds = [];
    gs.countStep = -1;
    gs.introShown = false;   // I13 2周目
    gs.playerStatus = 'running';
    gs.phase = 'countdown';
    // I13 2周目: countdown = 紹介 (ROUND_INTRO_TIME) + 3・2・1 (COUNT_TIME)。
    // 紹介の あいだ は count 出来事を 出さない (main.js が コース名を 見せる)。
    gs.countdownT = COUNT_TIME + ROUND_INTRO_TIME;
  }

  function endRound() {
    gs.phase = 'roundEnd';
    gs.roundEndT = ROUND_END_TIME;
    // 通った人は ここで 確定 (I13): roundEnd の 表示あいだ走者は動き回り、
    // ゴールラインを 越える人が いる。結末 (通った/脱落) は 締切の 瞬間の
    // finishOrder で 決める ので、後から 追いつく ことは ない。
    gs.qualifiedIds = gs.finishOrder.slice(0, gs.qualifyCount);
    const playerQualified = gs.qualifiedIds.includes(0);
    if (playerQualified) {
      gs.playerPool = gs.qualifiedIds;
      gs.playerStatus = gs.round === 3 ? 'won' : 'qualified';
    } else {
      gs.playerStatus = 'out';
    }
    return playerQualified;
  }

  return {
    gs,
    poolIds,

    startGame() {
      gs.round = 1;
      gs.playerPool = null;
      gs.playerFalls = 0;
      beginRound();
    },

    // ゴール (main.js の checkGoal が 呼ぶ)。roundEnd / gameOver 中も
    // finished / finishOrder は 動く (残りの走りを見せる 表示用) が、
    // qualifiedIds は endRound で 確定済みなので 結末は 変わらない。
    // 同じ id の 2回目の ゴールは 数えない (false を 返す)。
    onGoal(id) {
      if (gs.finishOrder.includes(id)) return false;
      gs.finished++;
      gs.finishOrder.push(id);
      return true;
    },

    onPlayerFall() { gs.playerFalls++; },

    // I64 (回 138): 一時停止 — play / countdown のときだけ できる。
    //   前の phase を pausedFrom に 覚えて resume で 戻す。
    //   paused の あいだ tick() は 時間を 進めない (時間と 走り手が 止まる)。
    pause() {
      if (gs.phase !== 'play' && gs.phase !== 'countdown') return false;
      gs.pausedFrom = gs.phase;
      gs.phase = 'paused';
      return true;
    },

    resume() {
      if (gs.phase !== 'paused') return false;
      gs.phase = gs.pausedFrom || 'play';
      gs.pausedFrom = null;
      return true;
    },

    // I64: タイトルにもどる — 数を 起動時 (title) の 状態に リセットする。
    //   startGame と 違い ラウンドは 始めない (phase は title のまま)。
    toTitle() {
      gs.phase = 'title';
      gs.round = 1;
      gs.timeLeft = ROUND_TIME;
      gs.roundTime = 0;
      gs.countdownT = 0;
      gs.roundEndT = 0;
      gs.countStep = -1;
      gs.introShown = false;
      gs.finished = 0;
      gs.qualifyCount = QUALIFY[0];
      gs.finishOrder = [];
      gs.qualifiedIds = [];
      gs.playerPool = null;
      gs.playerStatus = 'running';
      gs.playerFalls = 0;
      gs.pausedFrom = null;
    },

    // 時間を dt 進める。返り値は 出来事の 配列:
    //   {type:'roundIntro', round, qualifyCount}  I13 2周目: ラウンドの 紹介
//     (countdown の 最初だけ。コース名と 通れる数 を 見せる 用)
//   {type:'count', n}       カウント 3・2・1
    //   {type:'go'}             カウント 終わり (プレイ開始)
    //   {type:'roundEnd', qualified}  ラウンドの 締め切り (qualified = プレイヤーが通った)
    //   {type:'nextRound', round}     次のラウンドへ
    //   {type:'gameOver', win}        ゲームの 終わり
    tick(dt) {
      const ev = [];
      // I64: 一時停止中は 何も 進めない (時間と 走り手も 止まる)。
      if (gs.phase === 'paused') return ev;
      if (gs.phase === 'countdown') {
        if (!gs.introShown) {
          gs.introShown = true;
          ev.push({ type: 'roundIntro', round: gs.round, qualifyCount: gs.qualifyCount });
        }
        gs.countdownT -= dt;
        if (gs.countdownT > COUNT_TIME) return ev;   // 紹介の あいだ: 数字は 出さない
        const step = Math.ceil(gs.countdownT);
        if (step !== gs.countStep && step >= 1 && step <= 3) {
          gs.countStep = step;
          ev.push({ type: 'count', n: step });
        }
        if (gs.countdownT <= 0) {
          gs.phase = 'play';
          gs.countStep = -1;
          ev.push({ type: 'go' });
        }
      } else if (gs.phase === 'play') {
        gs.roundTime += dt;
        gs.timeLeft -= dt;
        // ラウンド終了判定: 通れる数に 達したら / 制限時間が 切ったら
        if (gs.finished >= gs.qualifyCount || gs.timeLeft <= 0) {
          ev.push({ type: 'roundEnd', qualified: endRound() });
        }
      } else if (gs.phase === 'roundEnd') {
        gs.roundEndT -= dt;
        if (gs.roundEndT <= 0) {
          const playerQualified = gs.qualifiedIds.includes(0);
          if (playerQualified && gs.round < 3) {
            gs.round++;
            beginRound();
            ev.push({ type: 'nextRound', round: gs.round });
          } else {
            gs.phase = 'gameOver';
            const win = playerQualified && gs.round === 3;
            gs.playerStatus = win ? 'won' : 'out';
            ev.push({ type: 'gameOver', win });
          }
        }
      }
      return ev;
    },

    // getState() の 11 フィールド (RULES の 形)。
    // 純分 (phase/round/timeLeft/finished/qualifyCount/playerStatus/falls)
    // は ここから、视图分 (playerRank/playerPos/obstacleKinds) は
    // main.js が 渡す。runnersAlive は ここで runners から 計算する
    // (テストは 偽の runners 配列を 渡して 同じコードを 検証する)。
    snapshot(view) {
      let alive = 0;
      for (const r of view.runners) if (r.visible && !r.finished) alive++;
      return {
        phase: gs.phase,
        round: gs.round,
        timeLeft: gs.timeLeft,
        runnersAlive: alive,
        finished: gs.finished,
        qualifyCount: gs.qualifyCount,
        playerStatus: gs.playerStatus,
        playerRank: view.playerRank,
        playerPos: view.playerPos,
        falls: gs.playerFalls,
        obstacleKinds: view.obstacleKinds,
      };
    },
  };
}
