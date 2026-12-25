// 画面の表示: HUD・カウント・ラウンド結末・タイトル・ゲームオーバー。
import { fmtTime, fmtGap, summarize } from './results.js';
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
    this.hudMute = document.getElementById('hud-mute');   // I46 2周目: 音 OFF の しるし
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
    this.goBest = document.getElementById('go-best');   // I63 (回 137): 一番の記録
    this.fallFlashEl = document.getElementById('fall-flash');   // I24 2周目
    this.respawnFadeEl = document.getElementById('respawn-fade');   // I24 2周目
    // I59 (回 133): ラウンドの 終わりの 成績表 (通った 走り手の
    //   びん・なまえ・じかん を 3秒 見せる — showRoundResults)。
    this.roundResults = document.getElementById('round-results');
    this.rrTitle = document.getElementById('rr-title');
    this.rrRows = document.getElementById('rr-rows');
    this.rrMe = document.getElementById('rr-me');
    this._rrTimer = null;
    // I55: タイトルメニューと あそびかた パネル (要素は DOM stub の
    //   検査でも 返るので null ガードは 付けなくても 動くが、
    //   古い stub 環境への 備えとして 付ける)。
    this.menuItems = ['menu-start', 'menu-help', 'menu-sound']
      .map(id => document.getElementById(id));
    this.titleMenu = document.getElementById('title-menu');   // I55 3周目: aria-activedescendant の 入れ物
    this.menuSoundState = document.getElementById('menu-sound-state');
    this.titleHelpPanel = document.getElementById('title-help-panel');
    // I64 (回 138): 一時停止画面 (Esc) — メニューは タイトルメニューと 同じ形。
    this.pause = document.getElementById('pause');
    this.pauseInfo = document.getElementById('pause-info');   // I64 2周目: ラウンドと 残り時間
    this.pauseInfo2 = document.getElementById('pause-info2'); // I64 3周目: コース名・のこり走り手・順位
    this.pauseMenuItems = ['pause-resume', 'pause-totitle']
      .map(id => document.getElementById(id));
    this.pauseMenu = document.getElementById('pause-menu');   // I64 3周目: aria-activedescendant の 入れ物
    this._centerTimer = null;
  }

  showTitle() {
    this.title.classList.remove('hidden');
    this.gameover.classList.add('hidden');
    this.hud.classList.add('hidden');
    this.center.classList.add('hidden');
    this.hidePause();         // I64: 一時停止画面は 常に 隠す (もどった時に 残さない)
    this.hideRoundResults();   // I59: タイトルに戻ったら 成績表も 隠す
  }

  hideTitle() { this.title.classList.add('hidden'); }

  // I55: タイトルメニュー — 選ばれている 項目を 光らせる。
  //   sel = 項目の 番号 (0 はじめる / 1 あそびかた / 2 音 入/切)。
  //   -1 なら 全部 外す。選びの 状態は main.js の titleMenuSel が 持つ。
  setTitleMenu(sel) {
    this.menuItems.forEach((el, i) => {
      if (el) {
        el.classList.toggle('sel', i === sel);
        // I55 3周目 (回 189): aria-selected — 読み上げでも 選びが 読める。
        //   DOM stub に setAttribute が 無い環境への 備えで ガード。
        if (el.setAttribute) el.setAttribute('aria-selected', i === sel ? 'true' : 'false');
      }
    });
    // I55 3周目 (回 189): aria-activedescendant — メニューの 選びを
    //   今の 項目に 指す (role="menu" の 子として 読み上げが 追う)。
    if (this.titleMenu && this.titleMenu.setAttribute && sel >= 0 && this.menuItems[sel]) {
      this.titleMenu.setAttribute('aria-activedescendant', this.menuItems[sel].id);
    }
  }

  // I55: 音メニューの いまの 状態 — 項目の 名前は「音 入/切」のままで、
  //   芯の しるし (入/切) と 地 (muted なら 沈める) だけ 切り替える。
  //   I46 2周目: 遊ぶ画面の HUD に も 「おと 切」の しるしを 出す
  //   (M キーで 消したあいだ 中央の 一時的な 表示では 分からなく
  //   なるので — 消えている 間に 常に見え続ける)。
  setSoundState(muted) {
    if (this.menuSoundState) this.menuSoundState.textContent = muted ? '切' : '入';
    const el = this.menuItems[2];
    if (el) el.classList.toggle('muted', !!muted);
    if (this.hudMute) this.hudMute.classList.toggle('hidden', !muted);
  }

  // I55: あそびかた パネルの 開け閉め (hidden クラスの 付け外し)。
  setHelpOpen(open) {
    if (this.titleHelpPanel) this.titleHelpPanel.classList.toggle('hidden', !open);
  }

  // I64 (回 138): 一時停止画面 — 見せる/隠す と メニューの 選びの 光。
  //   sel = 項目の 番号 (0 つづける / 1 タイトルにもどる)。選びの 状態は
  //   main.js の pauseMenuSel が 持つ (タイトルメニュー と 同じ 分担)。
  //   I64 2周目 (回 168): info { round, timeLeft} が あれば ラウンドと
  //   残り時間を 表示する (時間は 止まっている ので 止まった 瞬間の
  //   値が 表示中 変わらない)。info なしなら 空に する (従来どおり)。
  //   I64 3周目 (回 198): info に course / alive / rank が あれば
  //   2行目 (#pause-info2) に 「コース名 ・ のこり走り手 N ・ いま X位」
  //   を 出す (同じく 止まった 瞬間の 値)。無い 欄は 省く。
  showPause(info) {
    if (this.pause) this.pause.classList.remove('hidden');
    if (this.pauseInfo) {
      if (info) {
        const m = Math.floor(Math.max(0, info.timeLeft) / 60);
        const s = Math.floor(Math.max(0, info.timeLeft) % 60);
        this.pauseInfo.textContent =
          `ラウンド ${info.round} — のこり ${m}:${String(s).padStart(2, '0')}`;
      } else {
        this.pauseInfo.textContent = '';
      }
    }
    if (this.pauseInfo2) {
      const parts = [];
      if (info) {
        if (info.course) parts.push(info.course);
        if (typeof info.alive === 'number') parts.push(`のこり走り手 ${info.alive}`);
        if (typeof info.rank === 'number') parts.push(`いま ${info.rank} ばん目`);
      }
      this.pauseInfo2.textContent = parts.join(' ・ ');
    }
  }
  hidePause() {
    if (this.pause) this.pause.classList.add('hidden');
  }
  setPauseMenu(sel) {
    this.pauseMenuItems.forEach((el, i) => {
      if (el) {
        el.classList.toggle('sel', i === sel);
        // I64 3周目 (回 198): aria-selected — タイトルメニュー (I55 3周目)
        //   と 同じ 規則。読み上げでも 選びが 読める。DOM stub に
        //   setAttribute が 無い環境への 備えで ガード。
        if (el.setAttribute) el.setAttribute('aria-selected', i === sel ? 'true' : 'false');
      }
    });
    // I64 3周目 (回 198): aria-activedescendant — メニューの 選びを
    //   今の 項目に 指す (role="menu" の 子として 読み上げが 追う)。
    if (this.pauseMenu && this.pauseMenu.setAttribute && sel >= 0 && this.pauseMenuItems[sel]) {
      this.pauseMenu.setAttribute('aria-activedescendant', this.pauseMenuItems[sel].id);
    }
  }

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
  //   I63 (回 137): best = js/best.js の mergeBest().best (+ isNew/hadPrev)
  //   — 「これまでの一番」を 表の したに 見せる (null なら 一番の 欄は 出ない)。
  showGameOver(win, sub, stats = [], best = null) {
    this.gameover.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.center.classList.add('hidden');
    // 回 94: 「らんで脱落…」(崩れた日本語) を 正しい 「脱落…」に 直した。
    //   何ラウンドで 落ちたかは goSub (「ラウンド N で たおれました。」) が 伝える。
    this.goResult.textContent = win ? 'ゆうしょう!' : '脱落…';
    this.goResult.className = win ? 'win' : 'lose';
    this.goSub.textContent = sub;
    // I63 2周目 (回 167): 表の コース名列 と 行ごとの しんきろく しるしは
    //   best (rowFlags) から 作る ので 一緒に 渡す。
    this._buildStats(stats, best);
    this._buildBest(best);
  }

  // 成績の表を 組み直す (毎回 からっぽにして から — やり直しのたびに
  // 前のゲームの行が 残らないように)。
  // I36 2周目: (1) 行が 一段ずつ 浮き上がる (inline の animation +
  //   animationDelay — 行は 毎回 作り直されるので 再生は 自動)。
  //   (2) 一番良い 順位の 通った行を きんいろの 縁で 光らせる (go-best)。
  //   (3) 一番下の 「ごうけい」行 (results.js の summarize — 落ちた回数の
  //   合計・かかった時間の合計・通ったラウンド数・最高の順位)。
  // I63 2周目 (回 167): (4) コース名列 (らうんどの となり に その
  //   ラウンドの コース名が 読める — s.course・無ければ '—')。
  //   (5) しんきろく しるし — best.rowFlags[i] が 真の行に きんいろの
  //   小さな 札 (go-newtag・go-newrec)。「どの 行が 記録を 伸びたか」が
  //   表の 中で 一目で 分かる (はじめての 記録では 付かない —
  //   best.js の rowNewFlags と 同じ 約束)。
  _buildStats(stats, best = null) {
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
      return row;   // I63 2周目 (回 167): しんきろく の 札を 行に 足す ために 返す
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
      ['go-round', 'らうんど'], ['go-course', 'コース'], ['go-rank', 'びん'],
      ['go-falls', 'おとした'], ['go-time', 'かかった時間'],
      ['go-mark', 'けっか'],
    ], 0);
    stats.forEach((s, i) => {
      const flags = (best && best.rowFlags && best.rowFlags[i]) || null;
      const isNewRow = !!(flags && (flags.rank || flags.time));
      const row = mkRow(`go-row ${s.qualified ? 'go-qual' : 'go-out'}${i === bestIdx ? ' go-best' : ''}${isNewRow ? ' go-newrec' : ''}`, [
        ['go-round', `${s.round}`],
        ['go-course', s.course || '—'],
        ['go-rank', s.rank > 0 ? `${s.rank}位` : '-'],
        ['go-falls', `${s.falls}回`],
        ['go-time', fmtTime(s.time)],
        ['go-mark', s.qualified ? 'つうか' : '脱落'],
      ], 0.08 + i * 0.09);
      if (isNewRow) {
        // しんきろく の 札 (go-newtag) — 行の 右上に 浮かぶ (CSS の
        //   position:absolute なので grid の 列を 壊さない)。
        const tag = document.createElement('span');
        tag.className = 'go-newtag';
        tag.textContent = 'しんきろく!';
        row.appendChild(tag);
      }
    });
    // ごうけい 行 (I36 2周目): 通った ラウンドが 無ければ 順位と時間は '—'
    mkRow('go-row go-total', [
      ['go-round', 'ごうけい'],
      ['go-course', ''],
      ['go-rank', sum.bestRank > 0 ? `最高${sum.bestRank}位` : '—'],
      ['go-falls', `${sum.totalFalls}回`],
      ['go-time', sum.roundsCleared > 0 ? fmtTime(sum.totalTime) : '—'],
      ['go-mark', `${sum.roundsCleared}/3`],
    ], 0.08 + stats.length * 0.09 + 0.06);
  }

  hideGameOver() { this.gameover.classList.add('hidden'); }

  // I63 (回 137): 一番の記録 の欄 — 成績の表の したに 「これまでの一番」を
  //   1 行で 見せる (びん・さいそく じかん・ゆうしょう かいすう・ちょうせん
  //   かいすう)。isNew なら きんいろの しんきろく しるしを 付ける。
  //   best = { bestRank, bestTime, wins, runs, isNew, hadPrev } か null。
  _buildBest(best) {
    const box = this.goBest;
    if (!box) return;
    while (box.firstChild) box.removeChild(box.firstChild);
    if (!best) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const mk = (cls, text) => {
      const el = document.createElement('span');
      el.className = cls;
      el.textContent = text;
      return el;
    };
    // 見出し — 過去の記録が 一度でも あれば 「これまでの一番」、
    // はじめなら 「はじめての きろく」。(しんきろく しるしは isNew のみ)
    const head = document.createElement('div');
    head.className = 'go-best-head';
    head.appendChild(mk('go-best-title', best.hadPrev ? 'これまでの いちばん' : 'はじめての きろく'));
    if (best.isNew) {
      // 行は 毎回 作り直される ので しるしは 自動で 再生される
      //   (_buildStats の 行と 同じ 手順)。
      head.appendChild(mk('go-best-new', 'しんきろく!'));
    }
    box.appendChild(head);
    const row = document.createElement('div');
    row.className = 'go-best-row';
    row.style.animation = 'go-in 0.45s ease both';
    row.style.animationDelay = best.isNew ? '0.30s' : '0.10s';
    row.appendChild(mk('go-best-k', 'びん'));
    row.appendChild(mk('go-best-v', best.bestRank > 0 ? `${best.bestRank}位` : '—'));
    row.appendChild(mk('go-best-k', 'さいそく'));
    row.appendChild(mk('go-best-v', best.bestTime !== null ? fmtTime(best.bestTime) : '—'));
    // I63 3周目 (回 197): 合計時間の 一番 — 3 ラウンドの 時間の 合計の
    //   記録 (best.js の bestTotal)。古い 記録/検査の 値で キーが 無くても
    //   '—' に 寄せる (表が 壊れない)。
    row.appendChild(mk('go-best-k', 'ごうけい'));
    row.appendChild(mk('go-best-v',
      (typeof best.bestTotal === 'number' && isFinite(best.bestTotal) && best.bestTotal >= 0)
        ? fmtTime(best.bestTotal) : '—'));
    row.appendChild(mk('go-best-k', 'ゆうしょう'));
    row.appendChild(mk('go-best-v', `${best.wins} かい`));
    row.appendChild(mk('go-best-k', 'ちょうせん'));
    row.appendChild(mk('go-best-v', `${best.runs} かい`));
    box.appendChild(row);
    // I63 2周目 (回 167): 「まえの いちばん」の 比べる 欄 —
    //   過去の 記録が 在って、その 中に 順位か 時間の いずれかが
    //   在るときだけ 出す (はじめての 記録や 記録なしの 前では
    //   比べるものが 無いので 出さない)。伸びた 量が 一目で 読める。
    const pb = best.prevBest;
    if (best.hadPrev && pb && (pb.bestRank > 0 || pb.bestTime !== null)) {
      const prevRow = document.createElement('div');
      prevRow.className = 'go-best-prev';
      const rp = pb.bestRank > 0 ? `${pb.bestRank}位` : '—';
      const tp = pb.bestTime !== null ? fmtTime(pb.bestTime) : '—';
      // I63 3周目 (回 197): 合計時間の 比べる 欄も 一緒に 出す
      //   (前の 記録に 合計が 無ければ '—')。
      const ttp = (typeof pb.bestTotal === 'number' && isFinite(pb.bestTotal) && pb.bestTotal >= 0)
        ? fmtTime(pb.bestTotal) : '—';
      prevRow.textContent = `まえの いちばん ・ びん ${rp} ・ さいそく ${tp} ・ ごうけい ${ttp}`;
      box.appendChild(prevRow);
    }
  }

  // I59 (回 133): ラウンドの 終わりの 成績表 — 通った 走り手の
  //   びん・なまえ・じかん を 表で 3秒 見せて から 次へ。
  //   rows = [{ rank, name, time, isPlayer }] (ゴールの 順番)。
  //   me = { rank, name } か null — 脱落した時 に 何位だったか を 出す。
  //   自分の行 (isPlayer) は きんいろの 縁で 目立たせる (rr-you)。
  //   3 秒後 に 自分で 隠れる (hideRoundResults でも すぐ 消せる —
  //   nextRound / gameOver の 出来事で main.js が 呼ぶ)。
  //   I59 2周目 (回 163):
  //   (1) 表の 上に「N にんが とおった」を 添える (結末の 数が 読める)。
  //   (2) 脱落した時 — 表の 一番したに 切り分けの 線 (rr-cut) と
  //       自分の行 (rr-you rr-out: びん・なまえ・じかん '—')を 足す。
  //       「通った人たちの 其中で 何番目だったか」が 表の 中で 読める。
  //       (rr-me の さんごいろの 一文は そのまま 残す)。
  //   I59 3周目 (回 193): 自分の行を もう一段 目立たせる —
  //   css の rr-you が きんいろの 後光を 呼吸させ なまえの 前に
  //   ◆ を 出す (メニューの 選びの しるし と 同じ 設計言語)。
  //   2位 以降の じかん栏に リーダーとの 差 (+x.x) を 添える
  //   (results.js の fmtGap — 表の 列は そのまま 3列)。
  showRoundResults(rows, me = null) {
    const box = this.roundResults;
    if (!box || !this.rrRows) return;
    if (this._rrTimer) { clearTimeout(this._rrTimer); this._rrTimer = null; }
    if (this.rrTitle) {
      this.rrTitle.textContent = (rows && rows.length)
        ? `この らうんど の けっか ・ ${rows.length} にんが とおった`
        : 'この らうんど の けっか';
    }
    const rowsBox = this.rrRows;
    while (rowsBox.firstChild) rowsBox.removeChild(rowsBox.firstChild);
    const mkRow = (cls, cells, delay = 0) => {
      const row = document.createElement('div');
      row.className = cls;
      if (delay > 0) {
        // 行は 毎回 作り直される ので go-in は 自動で 再生される
        //   (_buildStats と 同じ 手順 — 一段ずつ 浮き上がる)。
        row.style.animation = 'go-in 0.35s ease both';
        row.style.animationDelay = `${delay.toFixed(2)}s`;
      }
      for (const [c, text, sub] of cells) {
        const el = document.createElement('span');
        el.className = c;
        el.textContent = text;
        if (sub) {
          // I59 3周目: 欄の うち の 小さい 注記 (リーダーとの 差 など) —
          //   入れ子的な span (grid の 3列は 変わらない)。
          const g = document.createElement('span');
          g.className = 'rr-gap';
          g.textContent = sub;
          el.appendChild(g);
        }
        row.appendChild(el);
      }
      rowsBox.appendChild(row);
      return row;
    };
    mkRow('rr-row rr-head', [
      ['rr-rank', 'びん'], ['rr-name', 'なまえ'], ['rr-time', 'じかん'],
    ]);
    // I59 3周目: リーダーとの 差 — 2位 以降の じかんの うしろに
    //   小さい "+x.x" (fmtGap — リーダー自身 や 時間の 無い 行は '')。
    const leaderT = (rows && rows.length && typeof rows[0].time === 'number')
      ? rows[0].time : null;
    (rows || []).forEach((r, i) => {
      const gapSub = (leaderT !== null && typeof r.time === 'number')
        ? fmtGap(r.time - leaderT) : '';
      mkRow(`rr-row${r.isPlayer ? ' rr-you' : ''}`, [
        ['rr-rank', `${r.rank}`],
        ['rr-name', r.name || '—'],
        ['rr-time', fmtTime(r.time), gapSub],
      ], 0.05 + i * 0.04);
    });
    // I59 2周目: 脱落した時 — 通った 行の したに 切り分けの 線と
    //   自分の行を 足す (自分の行が 表に 無い 場合だけ — つうった
    //   人は 上の 行で もう 目立っている)。
    const playerInRows = (rows || []).some(r => r.isPlayer);
    if (me && me.rank > 0 && !playerInRows) {
      const base = 0.05 + (rows ? rows.length : 0) * 0.04;
      mkRow('rr-row rr-cut', [
        ['rr-rank', ''], ['rr-name', '── つうれる ここまで ──'], ['rr-time', ''],
      ], base);
      mkRow('rr-row rr-you rr-out', [
        ['rr-rank', `${me.rank}`],
        ['rr-name', me.name || 'あなた'],
        ['rr-time', '—'],
      ], base + 0.05);
    }
    // 脱落した時 — 何位だったか を さんごいろで 出す (I04: 脱落=さんごいろ)。
    if (me && me.rank > 0) {
      if (this.rrMe) {
        this.rrMe.textContent = `あなたは ${me.rank} 位…`;
        this.rrMe.classList.remove('hidden');
      }
    } else if (this.rrMe) {
      this.rrMe.textContent = '';
      this.rrMe.classList.add('hidden');
    }
    box.classList.remove('hidden');
    this._replayAnim(box, 'rr-in');   // 表が 一段 浮き上がる (付け直しても 再生)
    // 3秒 見せて から 隠す (roundEnd フェーズは 4.2 秒 — あとの 1.2 秒は
    //   残りの 走りを 見せる あいだ)。main.js が 出来事で 隠す場合も
    //   タイマーは clear される ので 二重に 隠れても 無害。
    this._rrTimer = setTimeout(() => { this._rrTimer = null; this.hideRoundResults(); }, 3000);
  }

  hideRoundResults() {
    if (this._rrTimer) { clearTimeout(this._rrTimer); this._rrTimer = null; }
    if (this.roundResults) this.roundResults.classList.add('hidden');
  }
}