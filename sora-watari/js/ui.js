// 画面の表示: HUD・カウント・ラウンド結末・タイトル・ゲームオーバー。
import { fmtTime, summarize } from './results.js';
import { QUALIFY, ROUND_TIME } from './gamstate.js';   // I12 2周目: 「1/3」と 時間の 帯の 分母

export class UI {
  constructor() {
    this.hud = document.getElementById('hud');
    this.hudRoundN = document.getElementById('hud-round-n');
    this.hudTimeN = document.getElementById('hud-time-n');
    this.hudTimeBox = document.getElementById('hud-time');
    this.hudTimeFill = document.getElementById('hud-time-fill');   // I12 2周目
    this.hudRankN = document.getElementById('hud-rank-n');
    this.hudRankBox = document.getElementById('hud-rank');
    this.hudRankDelta = document.getElementById('hud-rank-delta');
    this.hudGoalN = document.getElementById('hud-goal-n');
    this.hudGoalBox = document.getElementById('hud-goal');
    this.hudGoalFill = document.getElementById('hud-goal-fill');   // I12 2周目
    this.hudGoalPlus = document.getElementById('hud-goal-plus');   // I30 2周目: +1 の 浮き上がり
    this.hudAliveN = document.getElementById('hud-alive-n');
    this._rankDeltaTimer = null;
    this.center = document.getElementById('center');
    this.centerMain = document.getElementById('center-main');
    this.centerSub = document.getElementById('center-sub');
    this.centerFlow = document.getElementById('center-flow');   // I13 3周目
    this.title = document.getElementById('title');
    this.gameover = document.getElementById('gameover');
    this.goResult = document.getElementById('go-result');
    this.goSub = document.getElementById('go-sub');
    this.goStats = document.getElementById('go-stats');   // I36: 成績の表
    this.fallFlashEl = document.getElementById('fall-flash');   // I24 2周目
    this.respawnFadeEl = document.getElementById('respawn-fade');   // I24 2周目
    this._centerTimer = null;
  }

  showTitle() {
    this.title.classList.remove('hidden');
    this.gameover.classList.add('hidden');
    this.hud.classList.add('hidden');
    this.center.classList.add('hidden');
  }

  hideTitle() { this.title.classList.add('hidden'); }

  showHUD(round, qualifyCount) {
    this.hud.classList.remove('hidden');
    this.hudRoundN.textContent = `${round}/${QUALIFY.length}`;
    this.hudGoalN.textContent = `0/${qualifyCount}`;
    // I12 2周目: 帯を ラウンドの 始めの 値に リセット (時間の 帯は 満タン・
    // ゴール帯は からっぽ)。setHUD が 毎フレーム 上書き する ので 1 フレームだけ。
    if (this.hudTimeFill) this.hudTimeFill.style.width = '100%';
    if (this.hudGoalFill) this.hudGoalFill.style.width = '0%';
    if (this.hudGoalPlus) this.hudGoalPlus.classList.remove('show');   // I30 2周目
    this.clearRankDelta();   // I30: ラウンドの 始めは 前のラウンドの 矢印を 消す
    // I12 3周目: ラウンドの 始めに HUD が 上から すっと 入る (箱ごとの
    //   flash/pulse と 取り合わない よう #hud 全体の 1 本)。付け直しても
    //   再生される (_replayAnim — カウントの はじけ と 同じ 手順)。
    this._replayAnim(this.hud, 'enter');
  }

  // I30: 同じ class を 付け直しても アニメーションは 再生されない ので、
  //   class を 外して 再計算を 挟み (offsetWidth を 読む) から 付け直す
  //   (カウントの はじけ と 同じ 手順 — I12)。
  _replayAnim(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  clearRankDelta() {
    if (this._rankDeltaTimer) { clearTimeout(this._rankDeltaTimer); this._rankDeltaTimer = null; }
    if (this.hudRankDelta) {
      this.hudRankDelta.textContent = '';
      this.hudRankDelta.classList.remove('up');
      this.hudRankDelta.classList.remove('down');
    }
  }

  // I30: rankDelta = 動いた コマ数 (正 = 上がった / 負 = 落ちた / 0 = 変化なし・毎フレーム)。
  //   I30 2周目: 矢印の ほかに コマ数を 添える (▲2 など) — 「どれだけ
  //   動いたか」が 一眼で 読める。変化の 通知は 矢印が 1.6 秒 表示される
  //   (main.js の rankWatch が Debounce 済みなので ちかちか しない)。
  //   goalPulse = ゴールした人の 数が 増えた帧 true (ゴール箱が ぽよん と
  //   脈打つ + 「+1」が 箱の 上から 浮き上がる — I30 2周目)。
  setHUD({ round, timeLeft, rank, finished, qualifyCount, alive, rankDelta = 0, goalPulse = false }) {
    this.hudRoundN.textContent = `${round}/${QUALIFY.length}`;
    const m = Math.floor(Math.max(0, timeLeft) / 60);
    const s = Math.floor(Math.max(0, timeLeft) % 60);
    this.hudTimeN.textContent = `${m}:${String(s).padStart(2, '0')}`;
    // 危ない所 = さんごいろ: のこり時間が 30 秒を切ったら warning 色に (I04)
    this.hudTimeBox.classList.toggle('low', timeLeft <= 30);
    // I12 2周目: 進みぐあいの 帯。時間は 150 秒から 減る 割合・
    // ゴールは 通れる数に対する ゴール数 (css の 色は そのまま —
    // low の時だけ さんごいろに なる)。
    if (this.hudTimeFill) {
      const tp = Math.max(0, Math.min(1, timeLeft / ROUND_TIME));
      this.hudTimeFill.style.width = `${(tp * 100).toFixed(1)}%`;
    }
    if (this.hudGoalFill) {
      const gp = qualifyCount > 0 ? Math.max(0, Math.min(1, finished / qualifyCount)) : 0;
      this.hudGoalFill.style.width = `${(gp * 100).toFixed(1)}%`;
    }
    this.hudRankN.textContent = rank ? `${rank}位` : '-';
    if (rankDelta) {
      const n = Math.abs(rankDelta);
      this.hudRankDelta.textContent = (rankDelta > 0 ? '▲' : '▼') + n;
      this.hudRankDelta.classList.toggle('up', rankDelta > 0);
      this.hudRankDelta.classList.toggle('down', rankDelta < 0);
      this._replayAnim(this.hudRankBox, 'flash');
      this._replayAnim(this.hudRankDelta, 'pop');   // I30 2周目: 矢印が ぷつん と 現れる
      if (this._rankDeltaTimer) clearTimeout(this._rankDeltaTimer);
      this._rankDeltaTimer = setTimeout(() => {
        this._rankDeltaTimer = null;
        this.clearRankDelta();
      }, 1600);
    }
    this.hudGoalN.textContent = `${finished}/${qualifyCount}`;
    if (goalPulse) {
      this._replayAnim(this.hudGoalBox, 'pulse');
      // I30 2周目: 「+1」が ゴール箱の 上から 浮き上がって 消える
      if (this.hudGoalPlus) this._replayAnim(this.hudGoalPlus, 'show');
    }
    this.hudAliveN.textContent = String(alive);
  }

  hideHUD() { this.hud.classList.add('hidden'); }

  // 中央の大きな表示。dur 秒後に自動で消える (null なら残す)
  // count=true の時だけ カウント样式 (大きく・はじける) を付けて アニメーションを最初から再生する
  // warn=true の時だけ さんごいろ (warning の 色 — I04 の 決まり・I13 3周目)
  setCenter(main, sub = '', dur = null, small = false, count = false, warn = false) {
    this.center.classList.remove('hidden');
    this.center.classList.toggle('small', small);
    this.centerMain.classList.toggle('warn', warn);
    // I12 3周目: カウントの あいだだけ 画面の 中央を 暗くする 幕
    //   (css の #center.counting::before — 明るい 空でも 数字が 浮く)。
    this.center.classList.toggle('counting', count);
    this.centerMain.classList.toggle('count', count);
    // I12 2周目: GO! だけ すみれいろの 後光 (3・2・1 は きんいろのまま)。
    this.centerMain.classList.toggle('go', count && main === 'GO!');
    if (count) {
      // 同じ class を付け直しても アニメーションは 再生されない ので、style を 外して 再計算を 挟む
      this.centerMain.style.animation = 'none';
      void this.centerMain.offsetWidth;
      this.centerMain.style.animation = '';
      // I12 3周目: しまる 輪 (::before) も 数字の 入れ替えでは 再生されない ので
      //   class 'ring' を 付け直す (3 → 2 → 1 → GO! たび に 最初から 回る)。
      this._replayAnim(this.centerMain, 'ring');
    } else {
      this.centerMain.classList.remove('ring');
    }
    this.centerMain.textContent = main;
    this.centerSub.textContent = sub;
    if (this._centerTimer) { clearTimeout(this._centerTimer); this._centerTimer = null; }
    if (dur) {
      this._centerTimer = setTimeout(() => this.center.classList.add('hidden'), dur * 1000);
    }
  }

  hideCenter() {
    if (this._centerTimer) { clearTimeout(this._centerTimer); this._centerTimer = null; }
    this.center.classList.add('hidden');
    this.setFlowRound(0);   // I13 3周目: 紹介の 構造も 一緒に 隠す
  }

  // I13 3周目: ラウンド紹介の したに 勝ち残り 構造 (16 → 8 → 1) を 見せる。
  //   round = いまの ラウンド (1〜3・QUALIFY の 何番目か)。0 なら 隠す。
  //   「次のコース」への 切り替えと 一緒に 「どこまで 残されてするか」が
  //   一眼で 読めるようにする (main.js の roundIntro 出来事から 呼ぶ)。
  setFlowRound(round) {
    const el = this.centerFlow;
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
    if (!round) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    QUALIFY.forEach((n, i) => {
      if (i > 0) {
        const arr = document.createElement('span');
        arr.className = 'flow-arr';
        arr.textContent = '→';
        el.appendChild(arr);
      }
      const s = document.createElement('span');
      s.className = i === round - 1 ? 'flow-now' : 'flow-num';
      s.textContent = String(n);
      el.appendChild(s);
    });
  }

  // I24 2周目: 落ちた時の さんごいろの 縁の 明滅と、走り直し時の 雲の 膜。
  //   class を 外して 再計算を 挟み から 付け直す (_replayAnim と 同じ 手順)。
  //   要素が 無い 環境 (古い DOM stub など) では 何もしない。
  fallFlash() {
    if (this.fallFlashEl) this._replayAnim(this.fallFlashEl, 'on');
  }
  respawnFade() {
    if (this.respawnFadeEl) this._replayAnim(this.respawnFadeEl, 'on');
  }

  // I36: 結果の画面 — 優勝/脱落 のほかに 各ラウンドの成績
  //   (順位・落ちた回数・かかった時間・通った/脱落) を 表で 見せる。
  //   stats = js/results.js の makeRoundStats().list (空なら 表は 出ない)。
  showGameOver(win, sub, stats = []) {
    this.gameover.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.center.classList.add('hidden');
    // 回 94: 「らんで脱落…」(崩れた日本語) を 正しい 「脱落…」に 直した。
    //   何ラウンドで 落ちたかは goSub (「ラウンド N で たおれました。」) が 伝える。
    this.goResult.textContent = win ? 'ゆうしょう!' : '脱落…';
    this.goResult.className = win ? 'win' : 'lose';
    this.goSub.textContent = sub;
    this._buildStats(stats);
  }

  // 成績の表を 組み直す (毎回 からっぽにして から — やり直しのたびに
  // 前のゲームの行が 残らないように)。
  // I36 2周目: (1) 行が 一段ずつ 浮き上がる (inline の animation +
  //   animationDelay — 行は 毎回 作り直されるので 再生は 自動)。
  //   (2) 一番良い 順位の 通った行を きんいろの 縁で 光らせる (go-best)。
  //   (3) 一番下の 「ごうけい」行 (results.js の summarize — 落ちた回数の
  //   合計・かかった時間の合計・通ったラウンド数・最高の順位)。
  _buildStats(stats) {
    const box = this.goStats;
    if (!box) return;
    while (box.firstChild) box.removeChild(box.firstChild);
    if (!stats || stats.length === 0) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const mkRow = (cls, cells, delay = 0) => {
      const row = document.createElement('div');
      row.className = cls;
      row.style.animation = 'go-in 0.45s ease both';
      row.style.animationDelay = `${delay.toFixed(2)}s`;
      for (const [c, text] of cells) {
        const el = document.createElement('span');
        el.className = c;
        el.textContent = text;
        row.appendChild(el);
      }
      box.appendChild(row);
    };
    // 一番良い 順位を 持つ 通った行 (最初に見つかった行に 付ける)
    const sum = summarize(stats);
    let bestIdx = -1;
    if (sum.bestRank > 0) {
      for (let i = 0; i < stats.length; i++) {
        if (stats[i].qualified && stats[i].rank === sum.bestRank) { bestIdx = i; break; }
      }
    }
    mkRow('go-head', [
      ['go-round', 'らうんど'], ['go-rank', 'びん'],
      ['go-falls', 'おとした'], ['go-time', 'かかった時間'],
      ['go-mark', 'けっか'],
    ], 0);
    stats.forEach((s, i) => {
      mkRow(`go-row ${s.qualified ? 'go-qual' : 'go-out'}${i === bestIdx ? ' go-best' : ''}`, [
        ['go-round', `${s.round}`],
        ['go-rank', s.rank > 0 ? `${s.rank}位` : '-'],
        ['go-falls', `${s.falls}回`],
        ['go-time', fmtTime(s.time)],
        ['go-mark', s.qualified ? 'つうか' : '脱落'],
      ], 0.08 + i * 0.09);
    });
    // ごうけい 行 (I36 2周目): 通った ラウンドが 無ければ 順位と時間は '—'
    mkRow('go-row go-total', [
      ['go-round', 'ごうけい'],
      ['go-rank', sum.bestRank > 0 ? `最高${sum.bestRank}位` : '—'],
      ['go-falls', `${sum.totalFalls}回`],
      ['go-time', sum.roundsCleared > 0 ? fmtTime(sum.totalTime) : '—'],
      ['go-mark', `${sum.roundsCleared}/3`],
    ], 0.08 + stats.length * 0.09 + 0.06);
  }

  hideGameOver() { this.gameover.classList.add('hidden'); }
}