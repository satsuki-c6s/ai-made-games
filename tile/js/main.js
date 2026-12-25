// タイル職人 — 描画と入力 (ART・RULES §3・§7)。core.js の状態を読むだけ。
(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  // ---- 画面の大きさ (I13) ----
  // canvas は窓に合わせる (CSS px)。横 (W ≥ H) は §7 の並び・縦 (H > W)
  // は上から 題と点 → 床 → 手元 を積む。layout の数は core.setViewport が
  // 計算して S.layout に入れ、getState().layout からも出る (§7・§11)。
  var CW = 1280, CH = 720;
  var core = window.__core;
  var S = core.S;
  var SKINS = window.SKINS;
  var ROOMS = window.ROOMS;

  function fit() {
    CW = Math.max(320, window.innerWidth || 1280);
    CH = Math.max(240, window.innerHeight || 720);
    // 高解像度の画面 (I13 2 周目): canvas を DPR 倍に 大きくして
    // CSS px で 描く (スマホなどで 鲜明に)。上限 2 (以上は 効果小・
    // 費用大)。ptr() は canvas の CSS サイズで割るから 其のまま。
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(CW * dpr);
    canvas.height = Math.round(CH * dpr);
    // I13 7 周目 (回 75): 窓が 下限 (320×240) より 小さい時は 切り取らず
    // CSS で 縮小して 全体を 見せる。下限は 上の帯の 床 (360 未満は
    // 題を 外す 決まり) と 置き場の 下限 (slotW 60 — 3 並べると 220)
    // のための物で、其のまで 下限の大きさの canvas を 窓に 置き、
    // 窓の 側が 端を 切っていた (body overflow hidden — Galaxy Fold
    // の 表画面 280×653 で 手元の タイルの 左右の 端が 切れていた)。
    // 今は 全体を scale 倍に 縮小 (ptr() は CSS サイズで割る為 入力は
    // 自動で 付いて 来る)。窓が 下限以上なら scale = 1 — 基準の
    // 1280×720 と 点検は ピクセル単位で 其のまま。
    var vw = window.innerWidth || 1280, vh = window.innerHeight || 720;
    var scale = Math.min(1, vw / CW, vh / CH);
    canvas.style.width = Math.round(CW * scale) + 'px';
    canvas.style.height = Math.round(CH * scale) + 'px';
    if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    core.setViewport(CW, CH);
  }
  window.addEventListener('resize', fit);
  fit();

  function ptr(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * CW / r.width, y: (e.clientY - r.top) * CH / r.height };
  }

  // ---- つかみと戻りの状態 ----
  var drag = null;    // { slot, piece, px, py }
  var returns = [];   // { slot, piece, x, y, tx, ty, t0 } 0.15 秒で手元へ戻る
  var kb = null;      // キーボードのカーソル { slot, x, y } (§3・null なら無し)
  var kbGlide = null; // I06 4 周目: 動きの滑り { fx, fy, t0 } — 矢印で動く時
                      // 幽霊の形と うすい赤を 古いマスから 新しいマスへ
                      // 滑らせる (見た目だけ — §3 の 置く先は 其のまま)。
                      // 選ぶ (数字キー) では 立たない (覚えている所に 現れる)。
  var KB_GLIDE = 90;  // 滑りの長さ (ms) — 1 マス (62px) を Ease-out で。
  var kbMem = [null, null, null]; // 置き場ごとの最後のカーソル位置 (I06 2 周目):
                                  // 1・2・3 で 置き場を 行き来すると 前の位置に 戻る。
                                  // その 置き場の 物が 変わったら (置いた・debug.load・
                                  // 新しい組) 消す — syncHand が 見る。
  var handRef = [null, null, null]; // 置き場の 物の 参照 (syncHand の 変化検出用)
  var clears = [];    // 消える演出 (みがく・ART): { cells, rows, cols, t0 }
  var comboFx = null; // れんぞく・2 列の字 (§7・ART): { c, lines, t0 }
  var settles = [];   // 沈み (I12): { x, y, id, t0 } — 置いたマスが 0.08 秒で少し沈んで戻る
  var scoreFx = null; // 点の増えた分 (I12): { pts, t0 } — 床の外に小さく出す

  function pieceSize(cells) {
    var w = 0, h = 0;
    for (var i = 0; i < cells.length; i++) {
      w = Math.max(w, cells[i][0] + 1);
      h = Math.max(h, cells[i][1] + 1);
    }
    return { w: w, h: h };
  }

  // 手元の縮小表示の大きさ (§7: 1 マス 29px)。置き場が狭い (縦長の狭い
  // 画面) 時は収まるまで下げる — 29px の決まりは 1280×720 基準の物。
  // I13 5 周目 (回 55): 高さも見る。幅だけだった為、低い 横長 (H < 368 —
  // 置き場の高さ < 140) で 縦 bar5 (5 マス・29px では 143px) が 置き場を
  // 超えて 画面の 下に 出て いた (640×300 で 下端 313.5 > 300 — つかむ前
  // から 切れ端が 画面の外の 物)。基準の 高さ 140 は 元から 3px の 溢れ
  // (143 対 140) を 許容して いる — (h + 5) / 5 は その 3px を 超えない
  // (h = 140 なら ちょうど 29 — 基準 1280×720 の 表示は 其のまま)。
  // 形の 最大の一辺は 5 (bar5) ので 幅と 同じ 5 で 割る。
  function miniSize() {
    var w = S.layout.slots[0].w;
    var h = S.layout.slots[0].h;
    return Math.min(29, Math.floor((w - 12) / 5), Math.floor((h + 5) / 5));
  }

  // I06 4 周目: カーソルの 今 描く 位置 (マス・絶対)。滑り中は「from」と
  // 「to」の間 (Ease-out — 速く 収まる)。終わったら kbGlide を 片付ける
  // (一方向だけ — 明滅しない・ART)。kb が 无ければ null (覚えも 片付ける)。
  function kbDrawPos(now) {
    if (!kb) { kbGlide = null; return null; }
    if (!kbGlide) return { x: kb.x, y: kb.y };
    var t = (now - kbGlide.t0) / KB_GLIDE;
    if (t >= 1) { kbGlide = null; return { x: kb.x, y: kb.y }; }
    if (t < 0) t = 0; // frame の 時刻が keydown より 仅かに 古い 時も。
    var e = 1 - (1 - t) * (1 - t); // Ease-out。
    return {
      x: kbGlide.fx + (kb.x - kbGlide.fx) * e,
      y: kbGlide.fy + (kb.y - kbGlide.fy) * e,
    };
  }

  // §3: つかんでいる間の形の外枠の左上の位置。
  function dragTopLeft() {
    var size = pieceSize(drag.piece.cells);
    var P = S.layout.pitch;
    return { x: drag.px - size.w * P / 2, y: drag.py - 1.5 * P - size.h * P / 2 };
  }

  // §3: 置く先のマス。
  function targetOf(tl) {
    var P = S.layout.pitch;
    return {
      x: Math.round((tl.x - S.layout.boardX) / P),
      y: Math.round((tl.y - S.layout.boardY) / P),
    };
  }

  // ---- 入力 (マウスと指を pointer events で 1 つに・RULES §3) ----
  // §3: 置けない所 (と指が奪われた所) では 0.15 秒で手元の元の場所へ戻る。
  // つかんでいた 58px の形から、手元の縮小 29px の表示の所へしごいて戻る。
  function startReturn(slotIdx, piece, tl) {
    sndReject(); // §8: 置けずに戻る — 低い「ポフ」。
    var size = pieceSize(piece.cells);
    var slot = S.layout.slots[slotIdx];
    var s = miniSize();
    returns.push({
      slot: slotIdx, piece: piece,
      x: tl.x, y: tl.y,
      tx: slot.x + (slot.w - size.w * s) / 2,
      ty: slot.y + (slot.h - size.h * s) / 2,
      t0: performance.now(),
    });
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (e.preventDefault) e.preventDefault();
    if (S.phase === 'title') {
      // §9: ボタンかスペースで始まる。ボタンの外では始めない
      // (終わり画面の「札の外では始めない」と同じ決まり)。
      var pt = ptr(e);
      var tb = titleBtnRect();
      if (pt.x >= tb.x && pt.x <= tb.x + tb.w &&
          pt.y >= tb.y && pt.y <= tb.y + tb.h) core.startGame();
      return;
    }
    if (S.phase === 'over') {
      // 「もう一度」ボタン (札の中・ART)。外を押しても始めない。
      var po = ptr(e);
      var ob = overBtnRect();
      if (po.x >= ob.x && po.x <= ob.x + ob.w &&
          po.y >= ob.y && po.y <= ob.y + ob.h) restart();
      return;
    }
    if (S.phase !== 'play' || drag) return; // つかみ中の 2 本目の指は黙って無視。
    var p = ptr(e);
    for (var i = 0; i < 3; i++) {
      var r = S.layout.slots[i];
      // 手元の置き場のどこを押してもつかめる (手のどこを押したかは関係ない)。
      if (S.hand[i] && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
        drag = { slot: i, piece: S.hand[i], px: p.x, py: p.y, pid: e.pointerId };
        // この置き場の戻りが途中なら取り消す (2 重描きしない為)。
        returns = returns.filter(function (a) { return a.slot !== i; });
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* だめでも続ける */ }
        sndGrab(); // §8: つかむ — 短い「コッ」。
        // I06 5 周目: マウスが カーソルを 取る — キーボードの カーソルも
        // 片付ける (カーソルは 一つ: 残すと 床に 二つの 形 — 幽霊と
        // つかんだ形 — が 出でて 紛らわしい)。覚え (kbMem) は 其のまま
        // (選び直せば 前の位置へ 戻る — Esc と 同じ 決まり)。
        if (kb) { kb = null; kbGlide = null; }
        break;
      }
    }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.pid) return;
    var p = ptr(e);
    drag.px = p.x; drag.py = p.y;
  });
  canvas.addEventListener('pointerup', function (e) {
    if (!drag || e.pointerId !== drag.pid) return;
    var tl = dragTopLeft();
    var t = targetOf(tl);
    if (core.canPlace(drag.piece.cells, t.x, t.y)) {
      placeWithFx(drag.slot, t.x, t.y);
    } else {
      startReturn(drag.slot, drag.piece, tl);
    }
    drag = null;
  });
  canvas.addEventListener('pointercancel', function (e) {
    if (!drag || e.pointerId !== drag.pid) return;
    // 指がシステムに奪われた時 (スクロール gesture 等) も置けない所と同じ戻り。
    startReturn(drag.slot, drag.piece, dragTopLeft());
    drag = null;
  });

  // 始める・もう一度はスペースか Enter (§3)。遊ぶ間はキーボード置き (§3)。
  // 1・2・3 で手元を選ぶ (置く先は (0,0) から — 同じ組の中で 選び直せば
  // 前の位置に戻る・I06 2 周目) → 矢印で 1 マスずつ →
  // Enter で置く・Esc でやめる。置けない所の Enter・何も選んでいない
  // Enter・床の端の 矢印・何も選んでいない 矢印 は 何も変えない
  // (低い「ポフ」だけ — §8 の 戻り音と 同じ。キーが 効いたと 分かる為)。
  // I06 6 周目: 返事は 一押しに 一つ — 押しっぱなし (repeat) では 返さない。
  // I06 7 周目: 「一押しに 一つ」を つかむ「コッ」にも 揃えた — 数字キーの
  // 押しっぱなしは repeat の たびに「コッ」が 流れた (延々と 鳴る ポフと
  // 同じ 症状)。repeat は 押しっぱなしの 副産物で 新しい 動作では 无い —
  // 最初の一押しだけ 鳴らし、repeatは 无音 (別の 押しは 其のまで 鳴る)。
  // マウスが つかんでいる間、キーは 干渉しない
  // (I06 5 周目: カーソルは 一つ)。
  // 回すキーは無い。遊ぶ途中のスペースでは始め直さない (§3 の通り — ここでは Space を触らない)。
  // 新しい回を始める (つかみ・戻り・演出・キーボードのカーソルは片付けてから)。
  function restart() {
    drag = null; returns = []; clears = []; kb = null; comboFx = null;
    kbGlide = null; // I06 4 周目: 滑りも 片付ける。
    kbMem = [null, null, null]; // I06 2 周目: カーソルの 覚えも 片付ける (新しい組)。
    roomFx = null; roomTextFx = null;
    settles = []; scoreFx = null; // 沈みと "+N" も片付ける (I12)。
    core.startGame();
  }

  // 画面から置く 1 本道 (マウスもキーボードも)。そろう列があれば演出を先に
  // 仕掛け (床は core.place がその場で消す — 演出は見た目だけ) から置く。
  // れんぞく (C ≥ 2) か 2 列以上の消えの時は 床の外の右上に 字も出す (§7・ART)。
  // 音 (§8) も ここだけを通る: 「コトッ」→ 消える → 全部空の和音 → 部屋 → 終わり。
  function placeWithFx(slot, tx, ty) {
    var p = S.hand[slot];
    if (!p) return false;
    var pv = core.previewClears(p.cells, tx, ty);
    var L = pv.rows.length + pv.cols.length;
    if (L) startClearFx(pv.rows, pv.cols, p, tx, ty);
    var roomBefore = S.room;
    var scoreBefore = S.score;
    var ok = core.place(slot, tx, ty);
    if (!ok) return false;
    // キーボードのカーソルは 置いた置き場では消す (第 17 回): 残すと
    // 次の組が出た時に 新しい形で 古いカーソルが (0,0) に出る。
    // I06 4 周目: 滑り (kbGlide) も 一緒に 片付ける。
    if (kb && kb.slot === slot) { kb = null; kbGlide = null; }
    sndPlace(); // §8: 「コトッ」。
    // "+N" (I12): 点が増えた分を床の外に小さく出す (0.8 秒)。
    var gained = S.score - scoreBefore;
    if (gained > 0) scoreFx = { pts: gained, t0: performance.now() };
    // 沈み (I12): 置いたタイルが 0.08 秒で少し沈んで戻る。消えるマスは
    // 除く (消える演出がその分をカバー — 空いた床にズレを描かない)。
    var rowSet = {}, colSet = {}, ri, ci;
    for (ri = 0; ri < pv.rows.length; ri++) rowSet[pv.rows[ri]] = 1;
    for (ci = 0; ci < pv.cols.length; ci++) colSet[pv.cols[ci]] = 1;
    for (var k = 0; k < p.cells.length; k++) {
      var bx = tx + p.cells[k][0], by = ty + p.cells[k][1];
      if (rowSet[by] || colSet[bx]) continue;
      settles.push({ x: bx, y: by, id: p.id, t0: performance.now() });
    }
    if (L) {
      sndClear(L, S.combo); // §8: 「キュッ」(れんぞくは高さを上げる)。
      startComboFx(S.combo, L); // C は置き終えた後の値 (core が +1 済み)。
    }
    if (L && boardEmpty()) sndEmpty(); // §8: 床が全部空の和音。
    // §6c: 消した列が 10 本に達したら部屋が移る (壁・飾り・目地の色だけ
    // 0.6 秒で)。床・タイル・手元・点・ルールは変えない。
    // §6c: チャイムは キュッの 終り から (回 83 — キュッの 表の 長さ
    // 0.25 + 0.06×(L−1))。部屋は 必ず 消えの 隣を 歩く (linesCleared
    // は 消えた時だけ 増える) ので L ≥ 1 — guard は 念の 為。
    if (S.room !== roomBefore) startRoomFx(roomBefore, S.room, L ? 0.25 + 0.06 * (L - 1) : 0);
    if (S.phase === 'over') sndOver(); // §8: 終わり — 下がる 3 音。
    return true;
  }

  // 床が全部空か (§8 の「床が全部空」の和音用)。
  function boardEmpty() {
    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) if (S.board[y][x] !== 0) return false;
    }
    return true;
  }

  // I06 2 周目: 手元の変化を 見る。置き場の 物が 変わったら (置いた・
  // debug.load・新しい組) その 置き場の カーソルと 覚えを 片付ける —
  // 違う形に カーソルを 引き継がない (第 17回の 老朽カーソルと 同じ手)。
  function syncHand() {
    for (var i = 0; i < 3; i++) {
      if (S.hand[i] !== handRef[i]) {
        // I14 2 周目: つかみ 中に 手元が 変わったら (キーボードで 置いた・
        // debug.load した) 老朽の つかんだ 形を 捨てる — 残すと 離した時に
        // 新しい 形で つかんだ 位置に 置かれてしまう (或いは 老朽の 形が
        // 指に 付いた 様に見えた)。つかむ 前に 変わって いた 物 (handRef
        // と 違う) は つかみの 原因で ない — 捨てるのは つかんだ 参照そのもの。
        // 回 28 の 直し: 比べる 相手は handRef では 无くて いまの 手元の
        // 物 (S.hand[i])。handRef は 最後の frame まで 古い — 「手元が
        // 変わって すぐ つかむ (frame が 未だ 走って いない) → つかみ 中に
        // 又 変わる」の 時、つかんだ 物は handRef と 違う 為 老朽が
        // 残って いた (回 27 の 検査が 捕まえた)。つかんだ 物が いまの
        // 手元と 違う なら つかみ 中に 変わった — 捨てる。つかむ 前に
        // 変わって いた 物 (つかんだ 物 = いまの 手元) は 其のまで。
        if (drag && drag.slot === i && drag.piece !== S.hand[i]) drag = null;
        // I14 5 周目 (回 57): 老朽の 戻りも 片付ける — 戻り (置けない所での
        // 離し・0.15 秒) の 途中に 手元が 変わったら (キーボードで 置いた・
        // debug.load した) 老朽の 形が 空の 置き場へ 飛び続ける (置いた形の
        // が 手元へ 帰って 来る 様に 見える)。戻りの 形は 離した時 の
        // hand[i] の 物 — hand[i] が 変わったら もはや 其の 置き場の物では
        // 無い (つかみの 老朽捨て と 同じ 手の 残り 一つ)。
        returns = returns.filter(function (a) { return a.slot !== i; });
        handRef[i] = S.hand[i];
        kbMem[i] = null;
        if (kb && kb.slot === i) { kb = null; kbGlide = null; } // I06 4 周目: 滑りも。
      }
    }
  }

  window.addEventListener('keydown', function (e) {
    var code = e.code || '';
    if (S.phase === 'title') {
      if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') {
        core.startGame(); e.preventDefault();
      }
      return;
    }
    if (S.phase === 'over') {
      // もう一度: スペースか Enter で 0.5 秒以内に新しい回 (§2)。
      if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') {
        restart(); e.preventDefault();
      }
      return;
    }
    if (S.phase !== 'play') return;
    syncHand(); // I06 2 周目: 変わった 置き場の カーソルと 覚えを 先に 片付ける。
    // I06 5 周目: マウスが つかんでいる間、キーボードは 干渉しない —
    // カーソルは 一つ (つかみが カーソルを 持っている。数字キーを 押すと
    // 床に 二つの 形が 出る)。つかみは 其のまま (何も変えない)。
    if (drag) return;
    var m = /^(Digit|Numpad)([123])$/.exec(code);
    if (m) {
      var i = parseInt(m[2], 10) - 1;
      if (S.hand[i]) {
        // I06 2 周目: 同じ 置き場の 押し直しは 位置を 其のまま。違う 置き場は
        // 覚えている 位置から (无ければ (0,0) — §3 の 其の通り)。
        if (!kb || kb.slot !== i) {
          var mem = kbMem[i];
          kb = { slot: i, x: mem ? mem.x : 0, y: mem ? mem.y : 0 };
          kbGlide = null; // I06 4 周目: 選び直しは 滑らない (其の所に 現れる)。
        }
        e.preventDefault();
        // I06 7 周目: 押しっぱなし (repeat) では 鳴らさない — 一押しに 一つ。
        // 6 周目の guard は「ポフ」の 家族に しか 効いていなかった が、
        // 数字キーを 押しっぱなしに すると repeat の たびに つかむ「コッ」
        // が 流れた (端で ポフが 延々と 鳴る のと 同じ 症状)。repeat は
        // 押しっぱなしの 副産物 — 新しい 動作では 无い。最初の一押しは
        // 鳴らし、repeatは 无音 (押して 離す まで 一度だけ)。別の 押し
        // (離して から 押す) は 其のまで 鳴る — guard は repeat だけを
        // 止める。置く「コトッ」は 其のまで (置く成功の repeatは 6 周目の
        // 「何も選んでいない Enter」の 節で 元から guard されて いる)。
        if (!e.repeat) sndGrab(); // §8: つかむ (キーボードでも)。
      } else {
        // I06 3 周目: 空の 置き場の 数字キー — 低い「ポフ」(§8: 置けずに
        // 戻る / 置けない Enter と 同じ音)。その 置き場は 空 — キーが
        // 効いたと 分かる。選びは 其のまま (何も変えない — 状態は 其のまま)。
        // I06 6 周目: 押しっぱなし (repeat) では 返事しない — 一度 返して
        // 静かになる (返事は 一押しに 一つ)。
        e.preventDefault();
        if (!e.repeat) sndReject();
      }
      return;
    }
    if (code === 'Escape') {
      // I06 9 周目 (回 96): 何も選んでいない Esc — 返事の 家族の 最後の 一員。
      // 6 周目 は Esc を ポフの 家族から 外した («取り消しは 違う 言葉 —
      // 幽霊と 枠の 消え方 自身が 返事») — その 理屈は 何か 選ばれて
      // いる時 に 成り立つ (消え方が 返事)。しかしまだ 何も 選んでいない
      // 時は 消える物も 无く、キーを 押しても 返事が 零だった — §3の キーの
      // うち「効いたが 何も 起きない」の 无音は此の 一つだけ。5 周目の
      // 「何も選んでいない Enter」と 同じ 家族 — 低い「ポフ」(§8: 置けずに
      // 戻る と 同じ音)。状態は 其のまま (取り消す物も 无い — §3の「何も
      // 変えない」の 其の通り)。preventDefaultは 付けない: 矢印と Enterの
      // 既定は ページの スクロール (6 周目が 止めた) だが、Escの 既定は
      // 全画面の 終了等 — ゲームが 止める 所では 无い (Escは ページを
      // 動さない)。何か 選ばれて いる時の Escは 其のまで 无音 (6 周目の
      // 決まり其のまで — 消え方が 返事)。返事は 一押しに 一つ (e.repeat —
      // 6・7 周目の 規則)。
      if (!kb && !e.repeat) sndReject();
      kb = null; kbGlide = null; return; // 覚えは 残す (選び直せば 戻る)。
    }
    // I06 4 周目: 矢印で 1 マスずつ — 幽霊の形と うすい赤は 古いマスから
    // 新しいマスへ 滑る (kbGlide・90ms Ease-out)。状態 (kb.x/kb.y) は
    // 即座 — 置く先は §3 の通り 其のまま (滑りは 見た目だけ)。滑り 途中の
    // 押し直しは 今 描く 所から 始まる (つっかえ没有 — 連続)。
    var mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code];
    if (!kb || !S.hand[kb.slot]) {
      // I06 5 周目: 何も 選んでいない Enter — 低い「ポフ」(§8: 戻りの音)。
      // 「いま 置く物は 無い」— キーが 効いたと 分かる (2 周目の 置けない
      // Enter と 3 周目の 空の 置き場の 数字キーと 同じ 家族)。状態は
      // 其のまま (§3 の「何も変えない」の 其の通り — 音は 状態では 無い)。
      // I06 6 周目: 何も 選んでいない 矢印も 同じ 家族 — 「選ぶ 前に
      // 動かそうとした」も 「いま 置く物は 無い」。其のまで 无音だった
      // (preventDefault も 无かった — ページが 動く のを 止める)。状態は
      // 其のまま (選びは 其のまで 数字キー)。
      if (code === 'Enter' || code === 'NumpadEnter') { e.preventDefault(); if (!e.repeat) sndReject(); }
      else if (mv) { e.preventDefault(); if (!e.repeat) sndReject(); }
      return;
    }
    if (mv) {
      e.preventDefault();
      var now = performance.now();
      var pos = kbDrawPos(now); // 今 描く 位置 (滑り 途中でも 其の所から)。
      var nx = Math.max(0, Math.min(7, kb.x + mv[0]));
      var ny = Math.max(0, Math.min(7, kb.y + mv[1]));
      if (nx !== kb.x || ny !== kb.y) {
        kbGlide = { fx: pos.x, fy: pos.y, t0: now };
        kb.x = nx; kb.y = ny;
        kbMem[kb.slot] = { x: nx, y: ny };
      } else if (!e.repeat) {
        // I06 6 周目: 床の 端では 動けない — 低い「ポフ」(返事の 家族)。
        // 「端に 在る」を 告げる (其のまで 无音だった — 幽霊が 動かない
        // だけだと フリーズした様に見える)。覚えは 其のまま (端では 動か
        // ない — 4 周目の 其のまで)。押しっぱなしでは 返事しない (端で
        // 押して 離す まで 一度だけ — 返事は 一押しに 一つ)。
        sndReject();
      }
    }
    else if (code === 'Enter' || code === 'NumpadEnter') {
      e.preventDefault();
      // 置けたらカーソルを消す。置けなければ 何も変えない (カーソルは残る) —
      // 低い「ポフ」だけ (§8: マウスの 戻りと 同じ音) キーが 効いたと 分かる為。
      // I06 6 周目: 押しっぱなし (repeat) では 返事しない (一押しに 一つ)。
      if (core.canPlace(S.hand[kb.slot].cells, kb.x, kb.y)) {
        placeWithFx(kb.slot, kb.x, kb.y);
        kb = null; kbGlide = null; // 滑り 途中でも 置く先は 論理の位置 (§3)。
      } else if (!e.repeat) {
        sndReject();
      }
    }
  });

  // ---- 部屋 (RULES §6c・ART) ----
  // 消した列の合計が 10 本になるたびに 台所 → 玄関 → 居間 → 庭 → 台所 と
  // 壁の色・飾り・目地の色だけを 0.6 秒で移す。床の 8×8・空きマス・
  // タイルの色・手元・点・ルールは変えない。room = floor(列 ÷ 10) + 1 は
  // core.js が数えている (ここは見た目だけ)。debug.place では演出は
  // かからない (I09 の決まり其の — 画面の 1 本道 placeWithFx だけ)。
  var ROOM_TRANS = 600;      // 色の移り 0.6 秒
  // I15 5 周目 (回 52): 飾りの 引き継ぎに 向きを 足した — 古い 飾りは
  // 消えながら 上へ 抜ける (持ち出される)、新しい 飾りは 上から 座って
  // 入る (据え付けられる)。DECOR_DRIFT px・一方向だけ (老は 上へだけ・
  // 新は 下り 其の場へだけ)・alpha と 同じ Ease の 包絡 — 明滅しない
  // (ART)。5px は 僅か: 帯の 物は 100〜300px の 面なので 8px (部屋の
  // 字の rise) では 帯には 目立ちすぎる、5px で 「持ち出され・
  // 据え付けられ」が 読める。
  var DECOR_DRIFT = 5;
  var ROOM_TEXT_LIFE = 1500; // 「n つ目の部屋」は 1.5 秒
  var roomFx = null;         // { from, to, t0 } 壁・目地・飾りの色移り
  var roomTextFx = null;     // { n, t0 } 「n つ目の部屋」

  function hexRgb(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  function rgbHex(r, g, b) {
    function c(v) { v = Math.round(Math.max(0, Math.min(255, v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return ('#' + c(r) + c(g) + c(b)).toUpperCase(); // 表と同じ大文字に。
  }
  function mixHex(a, b, t) {
    var A = hexRgb(a), B = hexRgb(b);
    return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }
  function shadeHex(h, k) {
    var A = hexRgb(h);
    return rgbHex(A[0] * k, A[1] * k, A[2] * k);
  }

  // いま描く壁・目地の色 (移り中は 2 つの部屋の間に)。t ≥ 1 で移りは終わり。
  // I15 2 周目: 移りは イーズ (smoothstep) — 始めと終わりが やわらかい
  // (「ゆっくり色が移る」§6c)。t は 0→1 の 一方向だけ (明滅しない)。
  function easeRoom(t) { return t * t * (3 - 2 * t); }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  // I15 6 周目 (回 62): 壁の 色移りに 向きを 足した — 上が 先に 着いて・
  // 下が 後に 着く。5 周目が 飾りの 引き継ぎに 向きを 足した (老は 上へ
  // 持ち出され・新は 上から 据え付けられ) が、壁は 仍 一様な 溶け
  // (gradient の 両端が 同じ t) で、移りの 中で 唯一 向きの 無い 要素
  // だった。今は 上の stop の t が ROOM_STAGGER 早く 着き・下の stop の
  // t が 遅れて 着く — 新しい 部屋の色は 「上から 塗られる」。飾りの
  // 引き継ぎ (新は 上から) と 同じ 言葉。両端とも tt = 1 で 着く
  // (合計 0.6 秒は 其のまで)・t は 一方向だけ (明滅しない — ART)・
  // gradient は 仍 2 stop (継ぎ目が 無い — 4 周目が 断ったのは 斜めの帯の
  // 継ぎ目で、此の回は 同じ 2 stop の 時間の ずれ。node の 検査が
  // 両端の 色を 固定する)。
  var ROOM_STAGGER = 0.15; // tt 比: 下は 上より 0.15 (0.09 秒) 遅れて 着く。
  function computeRoomView(now) {
    var idx = (S.room - 1) % 4;
    var from = idx, to = idx, t = 1, tt = 1;
    if (roomFx) {
      tt = (now - roomFx.t0) / ROOM_TRANS;
      from = roomFx.from; to = roomFx.to;
      if (tt >= 1) { roomFx = null; t = 1; }
      else t = easeRoom(tt < 0 ? 0 : tt);
    }
    var A = ROOMS[from], B = ROOMS[to];
    // 壁の 両端は ずれのある t (上から 塗られる)。目地は 床の 単一色
    // (上下が 無い) — 全体の t の まま。
    var tTop = easeRoom(clamp01(tt / (1 - ROOM_STAGGER)));
    var tBot = easeRoom(clamp01((tt - ROOM_STAGGER) / (1 - ROOM_STAGGER)));
    return {
      from: from, to: to, t: t, tt: tt, // tt = 移りの生の時間 (0〜1)。飾りは ずらす為。
      // I15 3 周目: 飾りの 引き継ぎ — 旧 0〜0.6 で 出、新 0.4〜1.0 で 入る
      // (frame の 参照)。2 つが 同じ 帯に 重ねて 現れる 時間 (t=0.5 で
      // 両方 0.5) が 無い — 幽霊の 二重像に ならない。
      wallTop: mixHex(A.wall, B.wall, tTop),
      wallBot: mixHex(shadeHex(A.wall, 0.86), shadeHex(B.wall, 0.86), tBot), // 右下は 0.86 倍 (ART)。
      grout: mixHex(A.grout, B.grout, t),
    };
  }

  // 飾りは壁より 15〜40 暗い線と面だけ (ART)。2 階調 (I15 2 周目):
  // 枠・柱・鉢などの 主色は壁の 0.80 倍 (差 ≈ 37)、窓の 板・戸の 面板・
  // 塀の 板などの 面は壁の 0.88 倍 (差 ≈ 22) — どちらも 15〜40 の内。
  // 面のほうが 1 段うすくて 飾りが 影ではなく 物として 読める。
  // 乱数なし・決まった形だけ。
  function decorColors(wall) {
    return { main: shadeHex(wall, 0.80), light: shadeHex(wall, 0.88) };
  }

  // I13 2 周目: 飾りを 画面の 大きさに 合わせる。飾りの 座標は
  // 1280×720 基準 (左の帯 x ≤ 394・右の帯 x ≥ 886・上の帯と手元の
  // 間 y 56..576)。他の 大きさでは 設計の 壁の 帯を 実際の 壁の
  // 帯へ 写す (1280×720 では 恒等変換 — 其のまま)。帯が 狭い
  // (縦長等 — 床が 横幅の 大半) 時は 描かない (床の 後ろに
  // 隠れる だけだった物を 描かない だけに変える)。
  function drawDecorFit(idx, dc, alpha, dy) {
    var L = S.layout;
    var boardRight = L.boardX + 8 * L.pitch - (L.pitch - L.cell);
    if (L.boardX < 120 || CW - boardRight < 120) return; // 帯が 狭い (縦長等)。
    var zoneTop = 56, zoneBot = L.slots[0].y;
    ctx.save();
    ctx.translate(0, zoneTop);
    ctx.scale(CW / 1280, (zoneBot - zoneTop) / 520); // 設計の 壁の 帯 (520 = 576 − 56)。
    ctx.translate(0, -56);
    drawRoomDecor(idx, dc, alpha, dy);
    ctx.restore();
  }

  function drawRoomDecor(idx, dc, alpha, dy) {
    ctx.save();
    // I15 5 周目 (回 52): 引き継ぎの ずらし — dy は frame が 渡す
    // (老は 0 → −DECOR_DRIFT・新は −DECOR_DRIFT → 0)。常の 描き
    // (移りの 外) は dy = 0 — 其の場。
    ctx.translate(0, dy || 0);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = dc.main;
    ctx.fillStyle = dc.main;
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    if (idx === 0) {
      // 台所: 窓 (4 つ切り) と さがし台。窓の 板だけ うすい 面。
      ctx.fillStyle = dc.light;
      ctx.fillRect(80, 140, 220, 170);
      ctx.fillStyle = dc.main;
      ctx.strokeRect(80, 140, 220, 170);
      ctx.beginPath();
      ctx.moveTo(190, 140); ctx.lineTo(190, 310);
      ctx.moveTo(80, 225); ctx.lineTo(300, 225);
      ctx.stroke();
      ctx.fillRect(68, 316, 244, 12); // 窓辺
      ctx.fillRect(960, 300, 220, 10); // たな 2 段
      ctx.fillRect(960, 392, 220, 10);
      for (var i = 0; i < 3; i++) {
        ctx.fillRect(978 + i * 66, 266, 26, 34); // たなの小物
        ctx.fillRect(996 + i * 66, 356, 26, 36);
      }
    } else if (idx === 1) {
      // 玄関: 戸と 腰掛け。戸の 2 つの 面板だけ うすい 面。
      ctx.fillStyle = dc.light;
      ctx.fillRect(116, 162, 128, 118);
      ctx.fillRect(116, 312, 128, 118);
      ctx.fillStyle = dc.main;
      ctx.strokeRect(90, 130, 180, 330);
      ctx.strokeRect(116, 162, 128, 118);
      ctx.strokeRect(116, 312, 128, 118);
      ctx.beginPath(); ctx.arc(244, 300, 9, 0, 7); ctx.fill(); // 取っ手
      ctx.fillRect(960, 430, 220, 14); // 腰掛け
      ctx.fillRect(976, 444, 14, 62);
      ctx.fillRect(1150, 444, 14, 62);
      ctx.fillRect(990, 372, 64, 58); // 腰掛け上の箱
    } else if (idx === 2) {
      // 居間: 窓 (2 つ切り) と たな・低い箪笥。窓の 板だけ うすい 面。
      ctx.fillStyle = dc.light;
      ctx.fillRect(70, 150, 250, 160);
      ctx.fillStyle = dc.main;
      ctx.strokeRect(70, 150, 250, 160);
      ctx.beginPath(); ctx.moveTo(195, 150); ctx.lineTo(195, 310); ctx.stroke();
      ctx.fillRect(58, 316, 274, 12);
      ctx.fillRect(950, 330, 240, 10); // たな
      for (var j = 0; j < 3; j++) ctx.fillRect(972 + j * 70, 296, 28, 34);
      ctx.fillRect(1060, 420, 90, 60); // 低い箪笥
    } else {
      // 庭: 植木と 塀。塀の 縦板だけ うすい 面 (日光の あたる 面)。
      ctx.fillStyle = dc.light;
      for (var k = 0; k < 5; k++) ctx.fillRect(950 + k * 56, 330, 16, 180);
      ctx.fillStyle = dc.main;
      ctx.fillRect(128, 436, 114, 76); // 植木鉢
      ctx.fillRect(118, 424, 134, 16);
      ctx.beginPath();
      ctx.moveTo(185, 424); ctx.lineTo(185, 306);
      ctx.moveTo(185, 384); ctx.lineTo(142, 336);
      ctx.moveTo(185, 356); ctx.lineTo(228, 310);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(185, 288, 26, 0, 7); ctx.fill();
      ctx.arc(136, 322, 17, 0, 7); ctx.fill();
      ctx.arc(234, 294, 17, 0, 7); ctx.fill();
      ctx.fillRect(938, 362, 262, 10); // 塀の 横桟
      ctx.fillRect(938, 458, 262, 10);
    }
    ctx.restore();
  }

  // 「n つ目の部屋」(RULES §6c: 床の外の右上・1.5 秒)。れんぞくの字
  // (910, 84〜) と重ならない所に置く。位置は sideFxPos (床の右・狭ければ床の上)。
  // I15 3 周目: 現れる 時も 0.12 秒の フェードイン (れんぞくの字の
  // COMBO_IN と 同じ 長さ)。I15 4 周目: 下がりと 出始めの 座り を
  // れんぞくの字 (I10 4 周目) と 揃える — 下りは Ease-out
  // (alpha = 1 − fade²・rise = 8 × fade²: いっぱいを 留めて から
  // 速く 抜ける)、出始めは 座り (scale 1.06 → 1.0・Ease-out・字の
  // 基準点を 軸)。床の外の 2 つの 告げの字 (れんぞく・部屋) が
  // 同じ 動きの 言葉で 出る。rise と 座りは とも一方向だけ —
  // 明滅しない (ART)。最後の 0.3 秒でうすくなる は 其のまで。
  var ROOM_TEXT_IN = 120;
  function drawRoomTextFx(now) {
    if (!roomTextFx) return;
    var age = now - roomTextFx.t0;
    if (age >= ROOM_TEXT_LIFE) { roomTextFx = null; return; }
    var fade = age <= ROOM_TEXT_LIFE - 300 ? 0 : (age - (ROOM_TEXT_LIFE - 300)) / 300;
    // I10 5 周目 (回 51): 上がりも Ease-out — れんぞくの字と 揃える
    // (床の外の 2 つの 告げの字が 同じ 動きの 言葉 — I15 4 周目の 原則)。
    var tIn = age < ROOM_TEXT_IN ? age / ROOM_TEXT_IN : 1;
    var alpha = (age < ROOM_TEXT_IN ? 1 - (1 - tIn) * (1 - tIn) : 1) * (1 - fade * fade);
    var rise = 8 * fade * fade; // うすくなる 間に 少し上へ (Ease-out —
                                // れんぞくの字と同じ形・一方向だけ)。
    var sc = 1.06 - 0.06 * (1 - (1 - tIn) * (1 - tIn)); // 座り (1.06 → 1.0)。
    var t = roomTextFx.n + ' つ目の部屋';
    var pos = sideFxPos(t, 28, 'room');
    if (!pos) return; // I13 4 周目: 収まらない — 描かない (カウンタが 伝える)。
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = pos.align;
    ctx.textBaseline = 'top';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillStyle = '#2F3A40'; // 壁 (約 180) との差 80 以上 (ART)。
    // 座りは 字の 基準点を 軸に (fillText の 座標は 其のまま — 左揃えは
    // 左端・右揃えは 右端の 基準点。点検の 位置の 検査も 其のまで)。
    ctx.save();
    ctx.translate(pos.x, pos.y - rise);
    ctx.scale(sc, sc);
    ctx.translate(-pos.x, -(pos.y - rise));
    ctx.fillText(t, pos.x, pos.y - rise);
    ctx.restore();
    ctx.restore();
  }

  // 「この部屋 n / 10」(RULES §6c: 題の下・上の帯の左)。n は いまの部屋で
  // 消した列の数 (linesCleared ÷ 10 の余り)。字は #2F3A40 (壁との差 80 以上)。
  function drawRoomCounter() {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#2F3A40';
    var text = 'この部屋 ' + (S.linesCleared % 10) + ' / 10';
    // I14 4 周目 (回 47): §7「字は 床と 手元に 重ねない」。極端な横長の
    // 画面 (幅 ~440 以下・高さ ~300 以下 — 320×240・400×300 など) では
    // 床の左端 (114〜150) が カウンタの 幅 (24〜~170) に 入り、y 70..90
    // で 床と 重なっていた (点検の 画面 1280×720 では 出ない — 床の左端
    // 394)。其の 時は 上の帯と 床の 間 (y 44..64 — 帯の字は ~40 で 終わり
    // 床は 64 から) に 退ける。通常の 画面 (1280×720・640×360・縦長など)
    // は 重ならないので 其のまま (24,70)。幅は 見積もり (CJK ≈ fs・数字 ≈
    // 0.6fs・空白 ≈ 0.3fs — drawTopBar と 同じ式): linesCleared % 10 は
    // 常 に 1 桁 なので 長さは 一定 (≈146)。
    var w = 4 * 20 + 0.3 * 20 + 0.6 * 20 + 0.3 * 20 + 0.6 * 20 + 0.3 * 20 + 0.6 * 20 * 2;
    var y = 70;
    var L = S.layout;
    var span = 8 * L.pitch - (L.pitch - L.cell);
    if (24 < L.boardX + span && 24 + w > L.boardX &&
        y < L.boardY + span && y + 20 > L.boardY) y = 44;
    ctx.fillText(text, 24, y);
  }

  // ---- 音 (RULES §8) ----
  // 音は全部 Web Audio で作る (外の音のファイルは使わない)。
  // 最初の操作まで音は出さない (ブラウザの決まり): AudioContext は最初の
  // 音の呼び出し (すべて用户的 gesture の内 — pointerdown/up・keydown) で
  // 遅く作り、suspended なら resume する。大きさの最大は 0.3 (MAX_GAIN)。
  // だめでもゲームは続ける (node のテスト等)。
  var audioCtx = null;
  var MAX_GAIN = 0.3;

  function audio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null; // 無ければ黙って続ける (node のテスト等)。
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended' && audioCtx.resume) {
        var r = audioCtx.resume(); // promise を返す事があっても待たない。
        if (r && r.catch) r.catch(function () {});
      }
      return audioCtx;
    } catch (e) { return null; }
  }

  // 音を AudioContext で鳴らす。無ければ・だめでも黙って続ける。
  function withAudio(fn) {
    try {
      var ac = audio();
      if (ac) fn(ac);
    } catch (e) { /* だめでもゲームは続ける */ }
  }

  // マスターバス (2 周目): 全部の音を 1 本の soft limiter (DynamicsCompressor)
  // の通して destination に 出す。前の周は 1 音ずつ 0.3 以下だっただけで、
  // 重ねなり (置く 0.28 + 消える 0.25〜0.3 が同じ瞬間・和音 + 消えるのしっぽ)
  // は 0.5 超えに なり得た (§8「大きさの最大は 0.3」の spirit に 反する)。
  // threshold −11 dB ≈ 0.282: 単音 (≤0.28) は 其のまま 通る (0.3 の peak は
  // soft knee の内で ~0.5 dB だけ — 聞こえない)。重ねなりは 0.3 付近に
  // 引き戻される (attack 0.003 秒 — 音の attack 0.006 より 早い)。
  // createDynamicsCompressor が 無い環境では destination に 直結 (其のまま)。
  var masterBus = null;
  function bus(ac) {
    if (!masterBus) {
      masterBus = ac.destination;
      if (ac.createDynamicsCompressor) {
        try {
          var c = ac.createDynamicsCompressor();
          c.threshold.value = -11; // ≈ 0.282 — 単音は 其のまま、重ねなりだけ 押さえる。
          c.knee.value = 6;
          c.ratio.value = 20;
          c.attack.value = 0.003;
          c.release.value = 0.1;
          c.connect(ac.destination);
          masterBus = c;
        } catch (e) { masterBus = ac.destination; }
      }
    }
    return masterBus;
  }

  // 1 音。freqs は [f] か [f0, f1] (dur のかけて exponential ramp)。
  // 包絡は 0.0001 → peak (短い attack) → 0.0001 (decay)。peak ≤ MAX_GAIN。
  // bell (2 周目): 伸びる音 (和音・チャイム・終わり) は 鐘の形の decay —
  // peak → 0.35×peak (長さの 35% のところ) → 0.0001 (終わり)。打音
  // (コッ・コトッ・ポフ・キュッ) は 1 回の decay のまま。
  // hold (I12 2 周目): 強い 消える (2 列以上・れんぞく) は peak を
  // 長さの 30% まで 保ってから decay する — 響きが 長くて 強い 一打。
  // I12 7 周目 (回 74): hold は 真偽値で 無く 「長さの 割合」に した
  // (true は 0.3 の 意味 — 古い 呼び方)。sndClear が 弱 0.3 / 強 0.45 を
  // 渡す (強い 消えるの 全輝度の 窓を 長く — sndClear の 注釈)。
  // attack (4 周目): 打機 (コッ・コトッ・ポフ・キュッ) は 鋭いまま
  // (0.006 秒)。鐘の音 (bell) は 柔らかく (0.02 秒 — マレットの 一打):
  // 前の周は bell でも 0.006 秒だっただけで、伸びる音が ビープの様に
  // 硬く 立って いた。打機の 立ち上がりは 其のまで 鋭い。
  // 二段の decay (6 周目): 滑り (周波数が 動く音 — コトッ・キュッ) の
  // 身份は 上がり/下がり そのもの。1回の 指数 decay (→ 0.0001) は
  // 長さの 38% 目で peak の 5% まで 落ちるので、滑りの 後半が ほぼ
  // 聞こえていなかった (コトッは 440→387 だけ・キュッは 1108 まで)。
  // 今は 長さの 85% まで やわらかく (peak の 5% まで) 下りてから、
  // 短い 尻尾 (15%) で 0.0001 へ — 滑りは 長さの 85% まで 聞こえる
  // (キュッは 1242Hz まで・コトッは 345Hz まで)。長さは 其のまま
  // (終い仍 dur — 表の 長さ其のまま)・peak ≤ 0.3 のまま。単音
  // (コッ・ポフ・和音・チャイム・終わり) は 滑りでない — 1回の
  // decay のまま (鐘の 膝は bell の 其のまで)。
  function tone(ac, type, freqs, when, dur, peak, bell, hold) {
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type;
    if (freqs.length === 2) {
      osc.frequency.setValueAtTime(freqs[0], when);
      osc.frequency.exponentialRampToValueAtTime(freqs[1], when + dur);
    } else {
      osc.frequency.setValueAtTime(freqs[0], when);
    }
    var p = Math.min(peak, MAX_GAIN);
    var atk = Math.min(bell ? 0.02 : 0.006, dur * 0.25);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(p, when + atk);
    if (bell) {
      gain.gain.exponentialRampToValueAtTime(p * 0.35, when + dur * 0.35);
    }
    if (hold) {
      gain.gain.setValueAtTime(p, when + dur * (hold === true ? 0.3 : hold));
      // peak を 少し 保つ (強く) — 保つ 長さは hold (割合)。
    }
    if (freqs.length === 2) {
      // 6 周目: 滑りの 音は 二段の decay — 85% まで やわらかく 下りて
      // (peak の 5% まで) から 短い 尻尾で 終える (上の 注釈)。
      gain.gain.exponentialRampToValueAtTime(p * 0.05, when + dur * 0.85);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    } else {
      gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    }
    osc.connect(gain);
    gain.connect(bus(ac)); // マスターバス通し (limiter が 重ねなりを 守る)。
    osc.start(when);
    osc.stop(when + dur + 0.02); // 0.02 秒のしっぽ (decay を切らない)。
  }

  // §8: つかむ — 短い「コッ」(三角波 660Hz・0.05 秒)。
  function sndGrab() { withAudio(function (ac) { tone(ac, 'triangle', [660], ac.currentTime + 0.01, 0.05, 0.25); }); }
  // §8: 置く — 「コトッ」(三角波 440 → 330Hz・0.08 秒)。
  function sndPlace() { withAudio(function (ac) { tone(ac, 'triangle', [440, 330], ac.currentTime + 0.01, 0.08, 0.28); }); }
  // §8: 置けずに戻る — 低い「ポフ」(サイン 180Hz・小さめ・0.10 秒)。
  function sndReject() { withAudio(function (ac) { tone(ac, 'sine', [180], ac.currentTime + 0.01, 0.10, 0.12); }); }
  // §8: 消える — 「キュッ」と上がる音 (サイン 880 → 1320Hz・0.25 秒)。
  // 2 列以上: 上の音を L 回、0.06 秒ずつ高さを上げて重ねる (1 回ごとに
  // 2 半音 — 全体の長さは 0.25 + 0.06×(L−1) 秒、表の長さどおり)。
  // れんぞく C ≥ 2: 消える音の高さを C ごとに半音 2 つ上げる (上限 8 半音)。
  // I12: 2 列以上の時は 1 音ずつ強く (peak 0.25 → 0.3 — §8 の大きさの最大)。
  // I12 2 周目: 2 列以上・れんぞく (C ≥ 2) の時は peak を 長さの 30% まで
  // 保つ (hold) — 響きが 長い分 強く 聞こえる (1 列の 其のまで: 1 回の decay)。
  // I12 3 周目: れんぞく (C ≥ 2・L=1) の peak も 0.3 に — 前の周の
  // コメントは「peak は 0.3 のまま」と 書いてあったが コードは L ≥ 2 だけ
  // 0.3 を 上げていた (れんぞくは 0.25 のまま — コメントと コードの
  // 食い違い)。回の 決まりは「2 列以上とれんぞくでは 音と字を 強くする」
  // なので strong (= L ≥ 2 か C ≥ 2) の 両方で peak 0.3 + hold に した。
  // I11 5 周目 (回 53): 1 列の 消え (C ≤ 1・L=1) も hold を 足した。
  // 前の周は「1 列は 其のまで: 1回の decay」だった が、その decay は
  // 表の 長さ (0.25 秒) の 半分ほどで 聞こえなく なり、「キュッ」の
  // 身份である 上がり (880→1320) の 後半が ほぼ 聞こえて いなかった
  // (指数 decay は 長さの 25% 目で peak の 14% まで 落ちる)。今は
  // 全ての 消えが peak を 長さの 30% まで 保つ (strong と 同じ形) —
  // 上がりの 最初の方を 全輝度で 聞かせてから 抜ける。strong / 1列の
  // 違いは peak (0.3 / 0.25) と 高さ (れんぞくは 上げる) に 残る。
  // I12 7 周目 (回 74): 強い 消えるの hold を 長さの 45% (0.1125 秒) に、
  // 弱い 消えるは 其のまで 30% (0.075 秒)。I11 5・6 周目で 全ての 消え
  // (1 列でも) が hold と 二段の decay を 持つ様に なって、strong と weakの
  // 違いは peak 0.3 対 0.25 (約 1.6 dB) だけ に なっていた — 回の 決まり
  // 「2 列以上とれんぞくでは 音を 強くする」が 音では ほぼ 聞こえない
  // 差に なっていた。§8 の 表は 長さ (0.25 秒)・peak (≤0.3)・重ね (0.06 秒)・
  // 高さ (れんぞくは 半音) を 決めて いるが 包絡の 全輝度の 窗口 (hold) は
  // 決めていない — 強い 側の 窓を 45% に 延ばすと 「強く」が より 長い
  // 響き (hold の 元の 意図: 2 周目の「響きが 長くて 強い 一打」) として
  // 聞える。弱の 「キュッ」の 身份 (I11 5 周目: 上がり 最初の方を 全輝度で)
  // は 其のまで 30%。strong の 上がりも 仍り 最初の方 (attack → hold)。
  // 長さ・peak・重ね・高さ・膝 (85%・5%)・終い (0.25 秒) は 其のまで。
  function sndClear(L, C) {
    withAudio(function (ac) {
      var base = C >= 2 ? Math.min(2 * C, 8) : 0;
      var strong = L >= 2 || C >= 2;
      var peak = strong ? 0.3 : 0.25;
      var holdAt = strong ? 0.45 : 0.3;
      var t0 = ac.currentTime + 0.01;
      for (var i = 0; i < L; i++) {
        var mul = Math.pow(2, (base + 2 * i) / 12);
        tone(ac, 'sine', [880 * mul, 1320 * mul], t0 + i * 0.06, 0.25, peak, false, holdAt);
      }
    });
  }
  // §8: 床が全部空 — 短い和音 3 つ (C・E・G・0.6 秒)。3 音は同時に鳴らす
  // (和音)。1 音 0.1 → 合計 0.3 (大きさの最大)。
  // I11 7 周目 (回 73): 和音は「キュッ」が 終わった 後 (0.25 秒) に 鳴る。
  // 和音は 必ず 消えの 隣を 歩く (床が 空に なるのは 消えた 後だけ) —
  // 其のまで 消えるのと 同じ 瞬間に 鳴って いた: 合計 (キュッ 0.25〜0.3 +
  // 和音 0.3 = 0.55〜0.6) が マスターバスの 閾 (−11 dB ≈ 0.282) を 超え、
  // limiter が 両方を 約 6 dB 引き戻した — ゲームの 一番大きな 報い (300 点)
  // が つぶれた 一音 になり、「キュッ」の 上がりも 和音の 暖かさ も
  // 聞えていなかった。今は「キュッ」(上がり・表の 長さ 0.25 秒) を 先に
  // 聞かせてから 和音 が 鳴る — 鐘の attack (0.02 秒) は キュッの 終り
  // (膝 85%・5% を 抜けた 所) の 下で 静かに 入り、「キュッ → 和音」の
  // 二つの 出来事として 聞える (L ≥ 2 の 重ねも 其のまで — 2 回目は
  // +0.06 秒 遅い だけ、和音は 仍り 最初の キュッの 終りから 0.25 秒)。
  // 和音の 数そのもの は 其のまで (C・E・G・同時・0.6 秒・1 音 0.1 —
  // 大きさの最大 0.3 の 内)。§8 は 二つの 音の 相対的な 先后を 出していない。
  // 部屋の チャイム (§6c) は 8 周目 (回 83) で キュッの 後に 回った
  // (playRoomChime の 注釈) — 和音と チャイムは 仍り 高さで 離れて
  // いる (3 周目)。
  var EMPTY_DELAY = 0.25;
  function sndEmpty() {
    withAudio(function (ac) {
      var t0 = ac.currentTime + 0.01 + EMPTY_DELAY;
      var freqs = [523.25, 659.25, 783.99]; // C5・E5・G5。
      for (var i = 0; i < 3; i++) tone(ac, 'sine', [freqs[i]], t0, 0.6, 0.1, true);
    });
  }
  // §8: 終わり — 下がる 3 音 (0.8 秒)。G4・E4・C4 を 0.25 秒ずつ・
  // 1 音 0.3 秒 → 最後の音が 0.8 秒目に終わる。
  // I11 9 周目 (回 93): 終わり は「コトッ」の 終り から 鳴る (OVER_DELAY)。
  // 終わり は 必ず 置く の 隣を 歩く (phase が "over" に なる 道は
  // placeWithFx の 1 本だけ — core.place の 直後に 見る) — 其のまで
  // 終わり は コトッ と 同じ tick (t0 = currentTime + 0.01) で 鳴って
  // いた: 合計 (コトッ 0.28 + 終わり 1音目 0.25 = 0.53) が マスターバス
  // の 閾 (−11 dB ≈ 0.282) を 超え、limiter が 両方を 引き戻した —
  // ゲームの 最期の 告げ (下がる 3 音) の 最初が つぶれて いた。
  // 7 周目の 和音 (回 73) と 8 周目の チャイム (回 83) と 同じ 論理
  // — 必ず 同じ 瞬間に なる 二つの 音は limiter では 無くて 時刻で
  // 分ける (「必ず 同時に なる 二つの 音」の 三つ目の 家族)。after =
  // コトッの 表の 長さ (0.08 秒): 終わり は コトッの 終り (二段の
  // decay が 85% で peak の 5% まで 抜けた 所 — 実質 无音) の 下で
  // 静かに 入る (attack 0.02 秒) —「コトッ (置く) → 終わり (告げ)」
  // の 二つの 出来事として 聞える。終わり の 数そのもの は 其のまで
  // (G4・E4・C4・0.25 秒ずつ・1 音 0.3 秒・bell・peak 0.25・全体
  // 0.8 秒 — §8 の 其のまで)。尚 終わり の 置きが 同時に 列を 消し
  // た時 (L ≥ 1 — 稀) は キュッ と の 重なりが 残る が、其の 重なりは
  // 「必ず」では 无い (limiterの 守る 側 — 回 73/83 の 線引き)。
  var OVER_DELAY = 0.08;
  function sndOver() {
    withAudio(function (ac) {
      var t0 = ac.currentTime + 0.01 + OVER_DELAY;
      var freqs = [392.0, 329.63, 261.63]; // 下がる 3 音。
      for (var i = 0; i < 3; i++) tone(ac, 'triangle', [freqs[i]], t0 + i * 0.25, 0.3, 0.25, true);
    });
  }
  // §6c の短い上がる 3 音 (全体 0.4 秒) — C6・E6・G6 の sine。
  // 3 周目: 全部空の和音 (§8 の C5・E5・G5) の 1 オクターブ上。前の周は
  // 同じ高さだった — 10 本目の消えで床が同時に空になる時 (和音と
  // チャイムが同じ瞬間に鳴る)、同じ高さが重なり 1 つの曖昧な音に
  // なっていた (limiter にも掛かる)。今は オクターブで 重なる —
  // 「部屋に移った」は 高い 軽い 音、「床が空いた」は 低い 暖かい 音。
  // peak は 0.2 (前の周 0.25): 高い サインは 同じ peak で 大きく聞こえる
  // (等しい loudness) — 軽い  accent の まま に する為。
  // 4 周目: 各音に 1 オクターブ上の 倍音 (0.06 = 基本の 0.3 倍・同じ鐘の
  // 包絡・同じ瞬間) を 足す — 前の周は 純サインの 3 ビープだっただけで、
  // 「チャイム」が 鐘でなく ブザーの様に 聞こえた。倍音を 足しても 基本は
  // 其のまま (C6・E6・G6・0.2・上がる 3 音・全体 0.4 秒以内 — §6c の 其のまで)。
  // 和音 (C5・E5・G5) は 純サインの まま — 「短い和音 3 つ」の 文字どおりで
  // 低い 暖かい 音 (鐘は 高い 側 の 身份)。倍音は 薄い 上乗せ (0.06) なので
  // 重なりは 基本に 乗るだけ (大きさの 最大 0.3 の 内・limiter の 其のまで)。
  // §8 の決まりを守る: 最初の操作 (置く) まで音は出さない (room は置く
  // だけで変わる)・大きさは最大 0.3 (実際 0.2 + 倍音 0.06)。
  // I11 8 周目 (回 83): チャイムは「キュッ」の 終り から 鳴る (after 秒
  // 遅れる)。部屋は 必ず 消えの 隣を 歩く (linesCleared は 消えた時だけ
  // 増える) — 其のまで チャイムは キュッ と 同じ tick (t0 = currentTime
  // + 0.01) で 鳴って いた: 合計 (キュッ 0.25〜0.3 + チャイム 0.26)
  // が マスターバスの 閾 (−11 dB ≈ 0.282) を 超え、limiter が 両方を
  // 引き戻した — 「キュッ」の 上がり (5・6 周目で 聞かせる 様に した
  // 身份) と チャイム の 鐘の 暖かさ が 潰れて いた。7 周目の 和音と
  // 同じ 論理 (必ず 同時に なる 二つの 音は limiter では 無くて 時刻で
  // 分ける — 回 73 の 残り手)。after = キュッの 表の 長さ (0.25 +
  // 0.06×(L−1) — placeWithFx が 渡す): チャイムは 最後の キュッの
  // 終り (膝 85%・5% を 抜けた 所 — 実質 无音) の 下で 静かに 入る
  // (attack 0.02 秒) —「キュッ (上がり) → チャイム (告げ)」の 二つの
  // 出来事として 聞える。チャイム の 数そのもの は 其のまで
  // (C6・E6・G6・0.12 秒ずつ・0.13 秒・0.2 + 倍音 0.06・鐘の 形・
  // 全体 0.4 秒以内 — §6c の 其のまで)。和音 (全部空) との 重なりは
  // 3 周目の 其のまで 高さ (1 オクターブ) で 分けてある — 此の回 は
  // キュッとの 重なり だけ。部屋移り の 告げ (視覚 0.6 秒) の 遅れは
  // 0.25〜0.37 秒 — 色移りの 途中に 鳴る (告げは 仍り 部屋移りの 隣)。
  function playRoomChime(after) {
    withAudio(function (ac) {
      var t0 = ac.currentTime + 0.01 + (after || 0);
      var freqs = [1046.50, 1318.51, 1567.98]; // C6・E6・G6 (和音の 1 オクターブ上)。
      for (var i = 0; i < 3; i++) {
        var when = t0 + i * 0.12;
        tone(ac, 'sine', [freqs[i]], when, 0.13, 0.2, true);
        tone(ac, 'sine', [freqs[i] * 2], when, 0.13, 0.06, true); // 1 オクターブ上の倍音。
      }
    });
  }

  function startRoomFx(fromRoom, toRoom, after) {
    roomFx = { from: (fromRoom - 1) % 4, to: (toRoom - 1) % 4, t0: performance.now() };
    roomTextFx = { n: toRoom, t0: performance.now() };
    playRoomChime(after);
  }

  // ---- 描画の道具 ----
  // しっくいの粒子 (I07 3 周目・4 周目・6 周目): ART は「うすい水色がかった
  // 灰色のしっくい壁」と書くが、gradient だけだと平滑すぎる。粒子と
  // こての斑を 1 回だけ作り (512×512 の pattern — 7 周目)、壁を 1 回の
  // fill で覆う。乱数は無い — 決まった hash (点検の再現性)。
  // 4 周目: 3 周目の 粒子は 1 画素 ずつで 散らばって いた為、壁の
  // 局所的な ばらつき ≈ 1.2/255 (play.png の 実測) で、目では
  // 「平滑な gradient」のままだった。粒子を 2×2 の 同一 alpha の
  // 塊 (こての 粒) に すると 同じ 不透明度でも 粒として 読める
  // (目は 隣り合う 画素を 統合する)。pattern は 128 → 256 に
  // (1280×720 で 横に 10 回 続いて いた 繰り返しが 5 回に)。
  // 粒子の不透明度は 小さいまま (暗い 粒 最大 10/255・塊 最大 8) —
  // 壁の gradient は そのままで、1 画素でも ART の色から 5 以内に
  // 収まる (点検の room) と 画面平均 (110〜190) を 動かさない。
  // 6 周目: 4 周目の 塊 (2×2・覆盖率 5%)は play.png の 壁を 3 倍に
  // 見ても かすかな 粒に 読めた (1x では 平滑な gradient のまま) —
  // 4 周目のノートが 残した 二つの 手 (域の幅・覆盖率)を 一緒に
  // 使う: 塊を 3×3 に (同じ 論理の 続き — 目は もっと大きな 面を 統合する
  // ので 2×2 より 粒として 読める)、暗い 塊 5% → 7%・明るい 塊
  // 4% → 5% (密度を 上げる)。alpha の 予算は 其のまま (1 画素でも
  // gradient から 5 以内・壁の 平均の ずれ −0.34 → −0.38 — 4 枚の
  // 写真の 110〜190 は 其のまで)。
  // 7 周目: 6 周目のノートが 残した 残り の 手 (域の幅と 覆盖率は
  // 使い済み・1 画素の alpha は 予算に 触れる) の 一つ — pattern の
  // 大きさ 256 → 512。1280×720 の 壁で 256 だと 横に 5 回・縦に
  // 2.8 回 続いて いた 同じ 粒の 配置が、512 だと 2.5 回と 1.4 回に
  // 減る (目は 繰り返しの 端を 知覚する — 8px の こての 斑の
  // 構造も 256 だと 横に 5 回 現れて いた)。画素ごとの 分布は
  // 其のまで (覆盖率・alpha の 予算・色の 値は 動かさない) ので
  // 壁の 平均の ずれは −0.38 のまま — 4 枚の 写真の 110〜190 は
  // 其のまで。取り引きは 一度きりの 構築 (262144 画素 — 3 周目から
  // 1 回だけ) と メモリ (1MB) だけ。
  // (域の hash は 細かい粒子と 違う salt — 其のまで。)
  // createPattern / createImageData が無い環境 (テストのスタブ等)
  // では 黙って 飛ばす (gradient が 壁の 其のまで)。
  var plaster = null, plasterTried = false;
  function hash2(x, y) {
    var h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function buildPlaster() {
    try {
      if (typeof ctx.createPattern !== 'function') return null;
      var oc = document.createElement('canvas');
      oc.width = 512; oc.height = 512;
      var octx = oc.getContext('2d');
      if (!octx || typeof octx.createImageData !== 'function' ||
          typeof octx.putImageData !== 'function') return null;
      var img = octx.createImageData(512, 512);
      var d = img.data;
      for (var y = 0; y < 512; y++) {
        for (var x = 0; x < 512; x++) {
          var v = hash2(x, y);
          var patch = hash2(x >> 3, y >> 3); // こての斑 (8px の域)。
          // 2×2 の 塊 (4 周目): 域の hash が 選んだら 4 画素とも
          // 同じ alpha — 粒として 読める 粒度。域の hash は 細かい
          // 粒子の hash と 違う salt を 使う (同じ 粒子に ならない)。
          // 6 周目: 域を 3×3 に (2×2 の 続き — 粒の 粒度を 1x で
          // 読める 幅へ)。覆盖率も 上げてる (暗い 7%・明るい 5%)。
          var ch = hash2(Math.floor(x / 3) + 7919, Math.floor(y / 3) + 104729);
          var i4 = (y * 512 + x) * 4;
          if (ch < 0.07) {           // 暗い 粒 (3×3 の 塊)。
            d[i4] = 52; d[i4 + 1] = 60; d[i4 + 2] = 64;
            d[i4 + 3] = 5 + Math.floor(patch * 4);
          } else if (ch > 0.95) {    // 明るい 粒 (こての 光の面)。
            d[i4] = 255; d[i4 + 1] = 253; d[i4 + 2] = 244;
            d[i4 + 3] = 4 + Math.floor(patch * 3);
          } else if (v < 0.07) {     // 細かい 暗い 粒子。
            d[i4] = 52; d[i4 + 1] = 60; d[i4 + 2] = 64;
            d[i4 + 3] = 6 + Math.floor(patch * 5);
          } else if (v > 0.95) {     // 細かい 明るい 粒子。
            d[i4] = 255; d[i4 + 1] = 253; d[i4 + 2] = 244;
            d[i4 + 3] = 5 + Math.floor(patch * 4);
          } else if (patch > 0.86) { // うすい こての 斑。
            d[i4] = 70; d[i4 + 1] = 78; d[i4 + 2] = 82;
            d[i4 + 3] = 3;
          }
        }
      }
      octx.putImageData(img, 0, 0);
      return ctx.createPattern(oc, 'repeat');
    } catch (e) { return null; }
  }

  function drawBackground(wallTop, wallBot) {
    // しっくい壁 (部屋の色の gradient・ART) + 粒子 + 斜めの日だまりの帯 1 つ。
    var g = ctx.createLinearGradient(0, 0, CW, CH);
    g.addColorStop(0, wallTop);
    g.addColorStop(1, wallBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CW, CH);
    if (!plasterTried) { plasterTried = true; plaster = buildPlaster(); }
    if (plaster) {
      ctx.fillStyle = plaster;
      ctx.fillRect(0, 0, CW, CH);
    }
    // 斜めの日だまりの帯 (ART: #FFF6DC・不透明度 0.18)。3 周目: 縁を
    // やわらかく — 帯の横幅への gradient。4 周目: 肩を なめらかに
    // (smoothstep の 様な stop の 列) — 3 周目の 直線 ramp は stop の
    // 境で 傾きが 途切れ、平滑な 壁の上に うすい 曲がりの 線が
    // 残った。頂は 其のまで 0.18 (ART)、縁は 0 (硬い縁は 無い)。
    // 帯は 床の 上を 通らない (壁の 上・飾り・床は この後に 描かれる)
    // ので 床の 色は 其のまま。
    // 8 周目: 帯の 中心を CW*0.3 → CW*0.75 へ。前の 周の 中心 384 は
    // 床の 左縁 (394) の 真上 — 頂 (局所 ±56px・global ±53) と 傾き
    // (+0.365/px) を 含めて y 56..556 の 全高で 床の 下に ほぼ 隠れ、
    // 壁に 見える のは 左の 肩の はみ出し (+3〜8/255) だけだった —
    // 点検の 写真では 壁が 平滑で ART の「日だまり」が 読めていなかった
    // (見本の 明るさ 177.4 対 我ら 174.8 の 差も 其の側)。CW*0.75 = 960
    // なら 頂は y 56 で 924..1036・y 556 で 1107..1219 — 右の 壁
    // (886..1280) の 中に 全高で 収まり、手元の 置き場 (≦940) の 右で
    // も 壁に 乗る。ART の 数 (頂 0.18・#FFF6DC・なめらかな 肩・
    // 帯 1 つ・傾き −0.35) は 其のまで — 動く のは 中心の 場所だけ。
    ctx.save();
    ctx.translate(CW * 0.75, 0);
    ctx.rotate(-0.35);
    var bg = ctx.createLinearGradient(-160, 0, 160, 0);
    bg.addColorStop(0, 'rgba(255,246,220,0)');
    bg.addColorStop(0.12, 'rgba(255,246,220,0.03)');
    bg.addColorStop(0.25, 'rgba(255,246,220,0.10)');
    bg.addColorStop(0.35, 'rgba(255,246,220,0.18)');
    bg.addColorStop(0.65, 'rgba(255,246,220,0.18)');
    bg.addColorStop(0.75, 'rgba(255,246,220,0.10)');
    bg.addColorStop(0.88, 'rgba(255,246,220,0.03)');
    bg.addColorStop(1, 'rgba(255,246,220,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(-160, -200, 320, CH + 480); // 縦長の画面でも帯が尽きない。
    ctx.restore();
  }

  // つや消しのタイル 1 マス (size px)。縁 2px の暗い線 + 左上 1px の光。
  // key (I07 5 周目): 粒の 選び方 の 番地 — 床は マス番 (y×8+x)、手元と
  // つかみは 置き場番、題は 粒の 番。同じ 番地なら 同じ 粒 (沈みのズレで
  // y が 動いても 粒は 泳がない — 明滅しない・ART)。
  function drawTile(x, y, size, id, key) {
    // id が表の外でも console エラーにしない (まず 1 の skin におとす)。
    var skin = SKINS[id - 1] || SKINS[0];
    ctx.fillStyle = skin.color;
    ctx.fillRect(x, y, size, size);

    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, size, size); ctx.clip();
    // つや消しの 面 (I07 5 周目): ART は「つや消しの 焼き物のタイル」と
    // 書くが、4 周目まで タイルは 平滑な 一色 だった — 画面上で 唯一
    //  material の 無い 面 (壁に しっくいの粒・空きマスに 点の模様は
    // 在った)。今は 窯の粒 4 つ: 象限ごとに 1 つ — 象限の 間で 粒が
    // 重ならなく (中心 [0.12,0.38]・半径 ≤0.11 — 象限の 外に 出ない)、
    // 不透明度の 予算は 1 層 分 (暗い粒 黒 0.04・明るい粒 白 0.04:
    // 輝度の ずれ 4 以内 — 6 色は ART の 100〜160 の内のまま・藍 105 →
    // 100.8・青磁 155 → 159)。面取りでなく つやでなく (ART) — 窯の
    // 面の 不均一。粒は (id, key) の hash で 選ぶ (乱数は 無い —
    // 点検の 再現性)。
    var k = key || 0;
    for (var sp = 0; sp < 4; sp++) {
      var hx = k * 31 + id * 7 + sp * 101;
      var h1 = hash2(hx, sp * 53 + 11);
      var h2 = hash2(hx + 1, sp * 53 + 29);
      var h3 = hash2(hx + 2, sp * 53 + 47);
      var h4 = hash2(hx + 3, sp * 53 + 65);
      ctx.fillStyle = h3 < 0.5 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)';
      ctx.beginPath();
      ctx.arc(x + size * ((sp & 1) * 0.5 + 0.12 + 0.26 * h1),
              y + size * ((sp >> 1) * 0.5 + 0.12 + 0.26 * h2),
              size * (0.07 + 0.04 * h4), 0, 7);
      ctx.fill();
    }
    var c = size / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = Math.max(1.5, size * 0.06);
    if (skin.pattern === 'cross') {
      ctx.beginPath();
      ctx.moveTo(x + size * 0.25, y + c); ctx.lineTo(x + size * 0.75, y + c);
      ctx.moveTo(x + c, y + size * 0.25); ctx.lineTo(x + c, y + size * 0.75);
      ctx.stroke();
    } else if (skin.pattern === 'dots') {
      var pts = [[0.32, 0.32], [0.68, 0.32], [0.32, 0.68], [0.68, 0.68]];
      for (var i = 0; i < pts.length; i++) {
        ctx.beginPath();
        ctx.arc(x + size * pts[i][0], y + size * pts[i][1], size * 0.08, 0, 7);
        ctx.fill();
      }
    } else if (skin.pattern === 'diag') {
      ctx.beginPath();
      for (var k = -1; k <= 1; k++) {
        ctx.moveTo(x + k * size, y);
        ctx.lineTo(x + k * size + size, y + size);
      }
      ctx.stroke();
    } else if (skin.pattern === 'circle') {
      ctx.beginPath();
      ctx.arc(x + c, y + c, size * 0.27, 0, 7);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 1.5, y + size - 1.5);
    ctx.lineTo(x + 1.5, y + 1.5);
    ctx.lineTo(x + size - 1.5, y + 1.5);
    ctx.stroke();
  }

  // 空きマス: 明るい素焼き (#D8CDB8) + うすい点の模様 (ART)。
  // 点は 4 つをひし形の並びに — 模様として読める。位置は決まった所
  // (マスの中の割合) で、画面が変わっても揺れない。
  function drawEmptyCell(x, y, size) {
    ctx.fillStyle = '#D8CDB8';
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = 'rgba(120,105,80,0.16)';
    ctx.beginPath();
    // 点は 4 つの丸ずつ (ひし形の並び)。arc の前に moveTo が要る —
    // 無しと前の arc の終点から次の arc の始点へ線が繋がり、fill が
    // 4 つの点でなく ひし形の面になる (第 18 回の間違い・第 19 回の直し)。
    var pts = [[0.5, 0.27], [0.73, 0.5], [0.5, 0.73], [0.27, 0.5]];
    var r = size * 0.045;
    for (var i = 0; i < 4; i++) {
      ctx.moveTo(x + size * pts[i][0] + r, y + size * pts[i][1]);
      ctx.arc(x + size * pts[i][0], y + size * pts[i][1], r, 0, 7);
    }
    ctx.fill();
  }

  // 沈み (I12・3 周目): 置いたタイルが SETTLE_MS (0.08 秒) で少し沈んで戻る。
  // 減衰ばねの 2 項 — 素早く 沈む (peak ≈ 3.1px・約 0.03 秒目) → 元の位置を
  // 上がって (≈ −1.1px) 収まる: 「どっ」と 座る 手ごたえ。3 周目: 上がり
  // の 係数を 1.3 → 2.0 に — 前の周の ≈ −0.6px は ほぼ 見えない 幅だった。
  // 2.0 でも 上がり ≈ −1.1px (2px を 超えない — 第 24回のノートが「1 画素の
  // 2 倍を 超えると 弾んだ 様に 見える」と 書いてある 幅の 内)。動きは
  // 0 → 沈む → 上がる → 収まり の 一続きで 明滅しない (ART)。床のタイルが
  // 置いた時と同じ id の時だけずらす (debug.load で床が変わったら効かない)。
  var SETTLE_MS = 80, SETTLE_DIP = 4.4, SETTLE_OVER = 2.0;
  function settleDip(u) {
    return SETTLE_DIP * Math.sin(Math.PI * u) * (1 - u)
         + SETTLE_OVER * Math.sin(2 * Math.PI * u) * u;
  }
  function settleMap(now) {
    var keep = [], m = null, i, s, age;
    for (i = 0; i < settles.length; i++) {
      s = settles[i];
      age = now - s.t0;
      if (age >= SETTLE_MS) continue; // 沈み終わり (元の位置に戻った)。
      if (S.board[s.y][s.x] !== s.id) continue; // タイルが変わった (消えた/新しい床)。
      keep.push(s);
      if (age > 0) {
        if (!m) m = {};
        m[s.y * 8 + s.x] = settleDip(age / SETTLE_MS);
      }
    }
    settles = keep;
    return m;
  }

  function drawBoard(rv, now) {
    var L = S.layout;
    var sm = settleMap(now);
    var size = 8 * L.pitch - (L.pitch - L.cell); // 492
    // 目地 (部屋ごとに色が変わる — RULES §6c。空きマスとタイルは其のまま)。
    ctx.fillStyle = rv.grout;
    ctx.fillRect(L.boardX, L.boardY, size, size);
    // マス
    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) {
        var cx = L.boardX + x * L.pitch;
        var cy = L.boardY + y * L.pitch;
        var v = S.board[y][x];
        if (v === 0) drawEmptyCell(cx, cy, L.cell);
        else drawTile(cx, cy + (sm ? (sm[y * 8 + x] || 0) : 0), L.cell, v, y * 8 + x);
      }
    }
  }

  function drawSlotFrame(r) {
    ctx.fillStyle = 'rgba(230,225,213,0.22)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = 'rgba(60,72,80,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  }

  // 選んでいる置き場 (I06・RULES §3): 面を一段明るく + 暗い枠 (#2F3A40・
  // 3px — 其のままの 2px の枠と分ける)。面積は小さい (明るさの決まりは其のまま)。
  // I06 8 周目 (回 86): 枠の 外に 光の 肩を 足した — 着地マークの はこ
  // (白 0.06・14px / 0.15・7px — I08 の 数と 同じ 二層) を 其のまで。
  // 選んでいる 置き場 と 床の 幽霊は 別々の 言葉だった: 置き場は 硬い 縁の
  // 暗い 枠、床は やわらかな 白の 滲み。今は 両方とも 同じ 光の 語彙を
  // 持つ —「この 駒が 選ばれた → あそこに 現れる」を 光が 繋ぐ
  // (回 76 の 残り手)。二層は 面の 前に 描く: 内の 半分は 面 (0.40) が
  // 覆い、外の 半分だけ が 壁へ 肩として 滲む (lw 14 → 7px・lw 7 → 3.5px)。
  // 置き場と 置き場 の 間 (20px)・床の 下端 (556) と 置き場の 上端 (576)
  // の 間 (20px) — 7px の 肩は どちらにも 届かない (床と 隣りの 置き場に
  // 触れない — 光の 決まり其の)。硬い 枠は 芯として 其のまで (暗い 枠が
  // 差を 運ぶ — 告げの字の 硬い 縁と 同じ 読み)。明滅しない (選んでいる
  // 間 constant)。明るさの 予算: 壁 (160〜186) への 白 0.06〜0.15 は
  // 局所的に +5〜10・輪の 面積は 仅か — 画面平均は 動かない (ART 110〜190)。
  function drawSlotSelected(r) {
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 14;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 7;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = 'rgba(230,225,213,0.40)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = '#2F3A40';
    ctx.lineWidth = 3;
    ctx.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
  }

  // 手元の置き場。つかんでいる所と戻りの anim の所は縮小表示を隠す。
  // I06: キーボードで選んでいる置き場は 枠と面を強くして 分かる様に。
  function drawHand(now) {
    for (var i = 0; i < 3; i++) {
      var r = S.layout.slots[i];
      drawSlotFrame(r);
      if (kb && kb.slot === i && S.hand[i]) drawSlotSelected(r);
      var p = S.hand[i];
      if (!p) continue;
      if (drag && drag.slot === i) continue;
      var animating = false;
      for (var j = 0; j < returns.length; j++) {
        if (returns[j].slot === i) { animating = true; break; }
      }
      if (animating) continue;
      // 縮小 29px で見せる (RULES §7・狭い置き場では miniSize が下げる)。
      var size = pieceSize(p.cells);
      var s = miniSize();
      var ox = r.x + (r.w - size.w * s) / 2;
      var oy = r.y + (r.h - size.h * s) / 2;
      for (var k = 0; k < p.cells.length; k++) {
        drawTile(ox + p.cells[k][0] * s, oy + p.cells[k][1] * s, s - 2, p.id, i + 1);
      }
    }
  }

  // 戻り中の形 (0.15 秒)。つかんでいた 58px から手元の縮小 29px へしごいて戻る。
  function drawReturns(now) {
    var keep = [];
    var L = S.layout;
    for (var i = 0; i < returns.length; i++) {
      var a = returns[i];
      var t = (now - a.t0) / 150;
      if (t >= 1) continue; // 手元に戻った (表示は drawHand が拾う)
      keep.push(a);
      var e = t * t * (3 - 2 * t); // イーズ
      var ms = miniSize();
      var step = L.pitch + (ms - L.pitch) * e; // 62 → 29 (狭い置き場では smaller)
      var x = a.x + (a.tx - a.x) * e;
      var y = a.y + (a.ty - a.y) * e;
      var cells = a.piece.cells;
      for (var k = 0; k < cells.length; k++) {
        drawTile(x + cells[k][0] * step, y + cells[k][1] * step, step - 2, a.piece.id, a.slot + 1);
      }
    }
    returns = keep;
  }

  // ---- 消える演出 (みがく・ART・9 周目) ----
  // 列の端から端へ白い光の帯が 0.25 秒で走り、タイルが 0.15 秒で縮んで消える。
  // 縮みは帯の後を follow する: 各マスは帯の中心がそのマスの中心を通る
  // 瞬間から縮め始める — 帯が「みがいて」消す (1 マス 1 マス 0.15 秒)。
  // 4 周目: 縮みの 形を 線形から Ease-in (ts²) に — マスは 帯が 通った
  // 直後 は ほぼ full size のまま 少し 留まり (光が まだ 乗って いる
  // 間)、その後 速く 縮んで 消える。「みがいて 取り除く」の 動き
  // (線形は 機械的な 均等な 溶け)。大きさは 一方向にだけ 減る —
  // 明滅しない。粒は 現れて 即 全輝度 (0.7) だった — 今は 0.025 秒の
  // フェードインで 帯から 溶け出す (上がり → 下がり の 一続きの 包絡・
  // 1 粒 1 サイクル — 明滅しない)。帯の 幾何 (3 層・床の外から 入って
  // 床の外へ・交わり 1 回) は 3 周目の 其のまで。
  // 5 周目: 演出の 向きを 揃えた。4 周目まで 縮みは マスの中心で
  // 対称だった — 帯は 向いて 走るのに マスその物は 其の場で 消え、
  // 粒は 行・列 関係なく 上へ 流れた (列の帯は 下へ 走るのに 粒は
  // 上へ — 帯に 逆らう)。今は 縮む マスも 粒も 帯の 走る方へ 流れる
  // (FX_SLIDE × ts² — 縮みと 同じ Ease-in・粒は FX_DRIFT): 布が
  // 通ると ごみは 布の 進む方へ 押される。「みがいて 取り除く」が
  // 一つの しぐさ (帯・マス・粒の 三つが 同じ 向きを 語る)。
  // 6 周目: 消えを 本物の「溶け」にした。4・5 周目まで マスは 縮みながら
  // 常に 全輝度 (終盤は 小さい 実の 四角が 突然 無くなる) で、粒は
  // 明るさを 失うだけで 大きさは 其のまでだった — 「実体」が 減らない。
  // 今は 縮む マスも 同じ 曲線で 溶ける (globalAlpha = 1 − ts² — 大きさ
  // と 実体が 同じ 言葉)、粒も 0.1 秒で 線形に 溶ける (半径 → 0)。
  // とも 一方向だけ (明滅しない)。溶けた マスの 下には 空きマス
  // (明るい 素焼き)が 現れる — 「払いのけられて 床に 溶けた」の 読み。
  // 7 周目: 帯の 一番外側を やわらかくした — 0.05 の 一层を 足した
  // (2.6 マス幅)。「足し物」の 四回目 (I08 の 白の はこ・赤の はこ・
  // からし色の帯の 肩と 同じ 読み: ART の 数は 動かずに やわらかさを
  // 足す)。3 層 (0.10/0.20/0.40) は 光の 中で 唯一 硬い 縁の 物だった
  // — 一番外側の 段 (0.10 → 0) が マスの 縁で 切れて 帯が「色を 塗った
  // 帯」に 読めていた (I08 7 周目の からし色の帯と 同じ 弱さ — 光の
  // 語彙は「滲み」)。0.05 の 層が 滲みの 尾を 一段 延ばす (合成段:
  // 0.05 → 0.145 → 0.316 → 0.59)。既存の 3 層の 幅・明るさ・幾何は
  // 其のまで (4 周目の 其のまで)。層ごとの 1 path・1 fill (交わり 1 回)
  // も 其のまで — 新しい層も 同じ 規則。明るさの 予算も 其のまで:
  // 帯の 下は 常に タイル (縮み途中を 含む・116〜155) で、空きマス
  // (205) の 下を 帯が 通る ことはない (タイルが 溶け終える 頃には
  // 帯は 通過済み — 縮みは 中心線が 通ってから 0.15 秒、帯の 旅は
  // 0.25 秒)。明滅しない (層の 明るさは 走り中 constant・見える
  // 面積は 0 から 増えて 0 へ 減る — clamp)。
  // 8 周目: 粒も「滲み」で 描く — radial gradient (中心 a → 縁 0)。
  // 粒は ゲームの 光の 中で 残って いた 唯一の 硬い 縁の 物だった:
  // 平面の fill (半径の 所で alpha が 0.7 → 0 に 跳ねる — 光ではなく
  // 点の 輪郭)。7 周目が 帯の 縁を やわらかくした 時、粒は 其のまま
  // 残っていた。今は 中心が 包絡の alpha のまま (頂 0.7 は 其のまで)・
  // 縁へ 向かって 0 へ 抜ける — 硬い 境界が 无い (白の はこ・からし色の
  // 帯の 肩・みがくの 帯の 4 層と 同じ 言葉)。数は 其のまで (1 列 12 個)・
  // 包絡 (0.025 秒の 上がり → 0.075 秒の 下がり)・流れ (FX_DRIFT・一方向)
  // ・半径 (2〜4px × (1 − pAge/100) — 足の幅は 其のまで・縁の だけが
  // やわらかい)・globalAlpha 1・1 粒 1 fill は 其のまで。平均の 明るさは
  // 平面より 低い (縁は 0 へ) — 明るさの 予算に 対しては 安全な 側。
  // 9 周目: 帯の 断面を 段から 連続の 滲みへ — 4 層の 平面 fill を
  // gradient に 置き換えた。層の 境の 硬い 段 (点検の 写真 clear.png で
  // 測った 明るさの 跳ね 17/29 が 1〜2px) が 光の 語彙 (滲み) の 中で
  // 残って いた — 粒 (8 周目) と 日だまりの 帯は 既にもう 連続なのに、
  // 帯の 断面だけ 段の ままだった。数は 4 層から 借りる (頂 0.59 =
  // 4 層の 合成の 頂・尾 1.3 マス = 一番広い層の 幅・核 ±0.26 マス =
  // 0.55 層の 半幅) — 見かけの 明るさは 其のまで、段だけ 无くなる。
  // 方角ごとに 1 path・1 fill; 交わりは 列の path に 行の rect を 穴と
  // して 入れる (evenodd) — 1 回だけ 塗る (層ごとの 規則と 同じ 理)。
  // 旅 (WH 2.6 マス)・時計・clamp・明滅しない の 決まりは 其のまで。
  // 帯は 床の外から 入って 床の外へ 出る (中心線は −WH/2 から span+WH/2 へ・
  // WH は 一番広い層の幅): 走り始め・走り終わりは 帯の見える部分が
  // 0 から 増えて 0 へ 減る (clamp) — 床の端で 硬く 途切れなかった
  // (2 周目は 左端に 幅 w/2 の帯が 突然 現れ・右端で 突然 消えていた)。
  // 帯の明るさは 走り中 constant のまま — 明滅しない。
  // 行と列の帯が 交わる所は 1 回だけ 塗る (層ごとに 1 つの path・1 回の
  // fill — I08 3 周目の はこと 同じ 理: 二重に 塗ると 交わりが 明るくなる)。
  // 光の粒は 1 列 12 個まで、消える間に帯の 走る方へ少しずれる
  // (一方向だけ — 5 周目。前は 行・列 関係なく 上へ)。
  // 粒の 大きさは 2〜4px の 決まった 並び (乱数は 無い)。
  // 明滅させない (明るさと大きさは一方向にだけ変わる)。
  // 演出は見た目だけで、getState の床は置いたすぐ後に消えた形になっている
  // (core.place がその場で消す。ここは其の後の「残り影」を描くだけ)。
  var FX_SHRINK = 150, FX_SWEEP = 250, FX_PLIFE = 100, FX_KEEP = 400;
  var FX_PARTS = 12; // 光の粒は 1 列 12 個まで (ART)。
  var FX_SLIDE = 10, FX_DRIFT = 10; // 5 周目: 帯の 走る方への 流れ (px)。
  // 9 周目: 帯の 旅の 幅 (マス) — 7 周目から の FX_BW[0] (2.6) の 其のまで
  // (fxCen / fxCellStart / 粒の 時計が 読む)。断面の gradient の stop の
  // 表 (FX_BST) は 4 層の 合成断面から 借りた 数: 頂 0.59・尾 1.3 マス・
  // 核 ±0.26 マス — 段を 取らずに 連続で 抜ける (対称に 鏡像される)。
  var FX_WH = 2.6;
  var FX_BST = [[0, 0], [0.06, 0.07], [0.15, 0.2], [0.3, 0.38], [0.4, 0.55], [0.5, 0.59]];

  // 帯の 走る方 (5 周目): 行は 左から右・列は 上から下。交わる マスは
  // 早い方の 帯に 従う (fxCellStart と 同じ 決まり — 同点なら 行)。
  // 縮み (FX_SLIDE) と 粒の 流れ (FX_DRIFT) は この 向きへ — 演出の
  // 三つ (帯・マス・粒) が 同じ しぐさの 一つになる。
  function fxSweepDir(fx, cl, L, span) {
    var wh = FX_WH * L.cell;
    var tr = fx.rows.indexOf(cl.y) >= 0 ? (cl.x * L.pitch + L.cell / 2 + wh / 2) / (span + wh) : -1;
    var tc = fx.cols.indexOf(cl.x) >= 0 ? (cl.y * L.pitch + L.cell / 2 + wh / 2) / (span + wh) : -1;
    if (tr < 0) return { x: 0, y: 1 };
    if (tc < 0) return { x: 1, y: 0 };
    return tc < tr ? { x: 0, y: 1 } : { x: 1, y: 0 };
  }

  // 帯の中心線 (4 層で 共有 — 同心)。床の外から 入って 床の外へ 出る:
  // tb=0 で 一番広い層が ちょうど 床の外の 手前 (−WH/2 ± WH/2)、tb=1 で
  // ちょうど 床の外の 奥 (span + WH/2 ± WH/2)。clamp で 見える部分が
  // 0 から 増えて 0 へ 減る (端で 硬く 途切れない — 明るさは constant)。
  function fxCen(tb, L, span) { var wh = FX_WH * L.cell; return -wh / 2 + tb * (span + wh); }

  // 粒の 不透明度 (4 周目): 0.025 秒の フェードイン (0 → 0.7) で 帯から
  // 溶け出し、その後の 0.075 秒で 0 へ。上がり → 下がり の 一続きの 包絡
  // (1 粒 1 サイクル — 明滅しない)。FX_PLIFE (0.1 秒) の 内。
  var FX_PIN = 25;
  function fxPartAlpha(pAge) {
    return 0.7 * Math.min(1, pAge / FX_PIN) * (pAge < FX_PIN ? 1 : 1 - (pAge - FX_PIN) / (FX_PLIFE - FX_PIN));
  }

  // 8 周目: 粒の 描き方 — radial gradient (中心 a → 縁 0) で 滲みの
  // 語彙に 揃える。半径 r は 其のまで (足の 幅は 変えない — 縁の だけが
  // やわらかい)。1 粒 1 path・1 回の fill (帯の 規則と 同じ)。globalAlpha
  // は 乗せない (包絡は fillStyle の 側 — 6 周目の 其のまで)。
  function fxDrawPart(x, y, r, a) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,250,235,' + a.toFixed(2) + ')');
    g.addColorStop(1, 'rgba(255,250,235,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }

  // 9 周目: 帯の 断面の gradient (対称 — 中心から 両端へ 抜ける)。
  // 行は 横・列は 縦 (方角ごとに 一つ)。stop の 表 FX_BST は 4 層の
  // 合成断面から 借りた 数 — 段を 取らずに 連続で 抜ける (滲みの 語彙)。
  function fxBandGrad(x0, y0, x1, y1) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (var k = 0; k < FX_BST.length; k++) {
      g.addColorStop(FX_BST[k][0], 'rgba(255,255,255,' + FX_BST[k][1] + ')');
      if (FX_BST[k][0] !== 0.5) g.addColorStop(1 - FX_BST[k][0], 'rgba(255,255,255,' + FX_BST[k][1] + ')');
    }
    return g;
  }

  function startClearFx(rows, cols, piece, tx, ty) {
    var cells = [], seen = {}, i, x, y, id, c;
    function put(px, py) {
      var k = py * 8 + px;
      if (seen[k]) return;
      seen[k] = 1;
      id = S.board[py][px];
      if (!id) {
        // 置いた形のマスはまだ床に無い (place はこのあと) — 形の id を使う。
        for (c = 0; c < piece.cells.length; c++) {
          if (tx + piece.cells[c][0] === px && ty + piece.cells[c][1] === py) { id = piece.id; break; }
        }
      }
      if (id) cells.push({ x: px, y: py, id: id });
    }
    for (i = 0; i < rows.length; i++) { y = rows[i]; for (x = 0; x < 8; x++) put(x, y); }
    for (i = 0; i < cols.length; i++) { x = cols[i]; for (y = 0; y < 8; y++) put(x, y); }
    clears.push({ cells: cells, rows: rows.slice(), cols: cols.slice(), t0: performance.now() });
  }

  // 帯の中心線 (fxCen) がマスの中心を通る時刻 (ms)。行は x・列は y で見る。
  // 交わるマスは 行と列の 早い方 (どちらの帯でも 消える)。
  function fxCellStart(fx, cl, L, span) {
    var wh = FX_WH * L.cell, t = -1, tc;
    if (fx.rows.indexOf(cl.y) >= 0) t = (cl.x * L.pitch + L.cell / 2 + wh / 2) / (span + wh) * FX_SWEEP;
    if (fx.cols.indexOf(cl.x) >= 0) {
      tc = (cl.y * L.pitch + L.cell / 2 + wh / 2) / (span + wh) * FX_SWEEP;
      if (t < 0 || tc < t) t = tc;
    }
    return t < 0 ? 0 : t;
  }

  function drawClearFx(now) {
    if (!clears.length) return;
    var keep = [];
    var L = S.layout;
    var span = 8 * L.pitch - (L.pitch - L.cell); // 492 (床の面の幅)
    var i, j, r, c, fx, age, ts, ts2, tb, s, cl, along, pAge, a, c0, c1, h, drift, sw, off;
    for (i = 0; i < clears.length; i++) {
      fx = clears[i];
      age = now - fx.t0;
      if (age >= FX_KEEP) continue; // 演出終わり (粒も終えている)。
      keep.push(fx);
      // タイルは 0.15 秒で縮んで消える。帯の中心が マスの中心を通るまで
      // full size のまま (床はもう消っているので、これが消える残りの影)。
      // 帯が通った所から 順に 縮む。縮みは Ease-in (ts²): 帯が 通った
      // 直後 は ほぼ full size のまま 少し 留まり、その後 速く 縮んで
      // 消える — 「みがいて 取り除く」(線形は 均等な 溶けで 機械的)。
      // ts=1 で ちょうど 0 (長さは 其のまで)。5 周目: 縮む 間に 帯の
      // 走る方へ FX_SLIDE × ts² ずらす (布が 押す 向き — 縮みと 同じ
      // Ease-in)。ずらしの 先は マスの内 (縮む 面の 先の辺は 29 −
      // 19×ts² ≤ 29 — マスから 出ない・壁に 出ない)。
      // 6 周目: 縮みながら 溶ける — globalAlpha = 1 − ts² (大きさと
      // 同じ 曲線 — 大きさも 実体も 一つの 言葉)。帯が 届く 前
      // (ts ≤ 0)は 1 のまま (先に 溶けない)。一方向だけ (明滅しない)。
      for (c = 0; c < fx.cells.length; c++) {
        cl = fx.cells[c];
        ts = (age - fxCellStart(fx, cl, L, span)) / FX_SHRINK;
        if (ts >= 1) continue;
        if (ts < 0) ts = 0;
        ts2 = ts * ts;
        s = L.cell * (1 - ts2);
        sw = fxSweepDir(fx, cl, L, span);
        off = FX_SLIDE * ts2;
        ctx.globalAlpha = 1 - ts2;
        drawTile(L.boardX + cl.x * L.pitch + (L.cell - s) / 2 + sw.x * off,
                 L.boardY + cl.y * L.pitch + (L.cell - s) / 2 + sw.y * off,
                 s, cl.id, cl.y * 8 + cl.x);
      }
      ctx.globalAlpha = 1; // 溶けを 戻す (帯と 粒は 其のまでの 描き方 —
      // globalAlphaに 乗せない。床の外の 字や 手元にも 残らない)。
      // 白い光の帯が 0.25 秒で端から端へ (断面の 明るさは走り中 constant
      // — 明滅しない)。行は左から右、列は上から下へ。高さは目地も含む
      // (min(pitch, 床の端まで))。帯は 床の外から 入って 床の外へ 出る
      // (fxCen)・床の面に clamp される (壁には 白を 出さない — 見える
      // 部分が 0 から 増えて 0 へ 減る)。9 周目: 断面は 連続の 滲み
      // (gradient) — 方角ごとに 1 つの path・1 回の fill。行と列の帯が
      // 交わる所は 1 回だけ 塗られる: 列の path に 行の rect を 穴として
      // 入れる (evenodd — 二重塗りで 交わりが 明るく ならない・I08 3 周目
      // と 同じ 理)。
      tb = age / FX_SWEEP;
      if (tb <= 1) {
        var whb = FX_WH * L.cell;
        var cen = fxCen(tb, L, span);
        c0 = Math.max(0, cen - whb / 2);
        c1 = Math.min(span, cen + whb / 2);
        if (c1 > c0) { // 帯はまだ 床の外 (走り始め・走り終わり)。
          if (fx.rows.length) {
            ctx.fillStyle = fxBandGrad(L.boardX + cen - whb / 2, 0, L.boardX + cen + whb / 2, 0);
            ctx.beginPath();
            for (r = 0; r < fx.rows.length; r++) {
              h = Math.min(L.pitch, span - fx.rows[r] * L.pitch);
              ctx.rect(L.boardX + c0, L.boardY + fx.rows[r] * L.pitch, c1 - c0, h);
            }
            ctx.fill();
          }
          if (fx.cols.length) {
            ctx.fillStyle = fxBandGrad(0, L.boardY + cen - whb / 2, 0, L.boardY + cen + whb / 2);
            ctx.beginPath();
            for (r = 0; r < fx.cols.length; r++) {
              h = Math.min(L.pitch, span - fx.cols[r] * L.pitch);
              ctx.rect(L.boardX + fx.cols[r] * L.pitch, L.boardY + c0, h, c1 - c0);
            }
            for (r = 0; r < fx.rows.length; r++) {
              h = Math.min(L.pitch, span - fx.rows[r] * L.pitch);
              ctx.rect(L.boardX + c0, L.boardY + fx.rows[r] * L.pitch, c1 - c0, h);
            }
            ctx.fill('evenodd');
          }
        }
      }
      // 光の粒: 帯が通る所から 1 個ずつ (1 列 12 個まで)、0.1 秒で消える。
      // 帯の中心線 (fxCen) が その 場所を 通る瞬間に 現れる — 帯に 乗って
      // 走る。位置と 大きさは 決まった物 (乱数なし・蓄積なし・大きさは
      // 2〜4px の 決まった 並び)。5 周目: 消える間に 帯の 走る方へ
      // FX_DRIFT ずらす (行は 右へ・列は 下へ — 帯に 乗って 流れる)。
      // 一方向だけ — 明滅しない。(4 周目まで 行・列 関係なく 上へ
      // ずれていた — 列の帯は 下へ 走るのに 粒は 上へ 帯に 逆らって
      // いた。今は マスの 流れと 同じ 向き — 演出の 三つが 揃う。)
      // 4 周目の 包絡 (0.025 秒の フェードイン 0 → 0.7・その後の 0.075 秒で
      // 0 へ — 上がり → 下がり の 一続き・1 粒 1 サイクル) は 其のまで。
      // 6 周目: 粒も 流れながら 溶ける — 半径を FX_PLIFE (0.1 秒) で
      // 線形に 0 へ (実体も 減る — 前は 明るさを 失うだけで 大きさ
      // は 其のまで)。基の 大きさ (2〜4px の 決まった 並び) と 包絡は
      // 其のまで。半径は 一方向だけ 減る (明滅しない)。
      var wh = FX_WH * L.cell;
      for (r = 0; r < fx.rows.length; r++) {
        for (j = 0; j < FX_PARTS; j++) {
          along = (j + 0.5) / FX_PARTS;
          pAge = age - (along * span + wh / 2) / (span + wh) * FX_SWEEP;
          if (pAge < 0 || pAge >= FX_PLIFE) continue;
          a = fxPartAlpha(pAge);
          drift = FX_DRIFT * (pAge / FX_PLIFE);
          fxDrawPart(L.boardX + along * span + ((j * 5) % 7 - 3) * 2 + drift,
                     L.boardY + fx.rows[r] * L.pitch + L.cell / 2 + ((j * 3) % 9 - 4) * 2,
                     (2 + ((j * 5) % 3)) * (1 - pAge / FX_PLIFE), a);
        }
      }
      for (r = 0; r < fx.cols.length; r++) {
        for (j = 0; j < FX_PARTS; j++) {
          along = (j + 0.5) / FX_PARTS;
          pAge = age - (along * span + wh / 2) / (span + wh) * FX_SWEEP;
          if (pAge < 0 || pAge >= FX_PLIFE) continue;
          a = fxPartAlpha(pAge);
          drift = FX_DRIFT * (pAge / FX_PLIFE);
          fxDrawPart(L.boardX + fx.cols[r] * L.pitch + L.cell / 2 + ((j * 3) % 9 - 4) * 2,
                     L.boardY + along * span + ((j * 5) % 7 - 3) * 2 + drift,
                     (2 + ((j * 5) % 3)) * (1 - pAge / FX_PLIFE), a);
        }
      }
    }
    clears = keep;
  }

  // ---- れんぞく・2 列の字 (RULES §7・ART) ----
  // C ≥ 2 の時「れんぞく ×C」、一度に 2 列以上消えた時「L 列」を
  // 床の外の右上 (床の右辺 886 より右・手元 y 576 より上) に、からし色の太字で。
  // 1.2 秒で消える (0.9 秒までいっぱい → 0.3 秒でうすくなる — 一方向だけ、
  // 明滅しない)。うすくなる 間に 少し上へずれる (一方向だけ)。
  // からし色 152 は壁 (160〜177) と差 80 未満なので、
  // 暗い縁 (ART「字と下地の明る差 80 以上」) を 1 本だけ敷く。
  // 3 周目 (回 31): 出始めを 0.12 秒の フェードインに (前は 突然 全輝度で
  // 現れた)。alpha の 上がり (フェードイン) と 下がり (フェードアウト)
  // は 一続きの 包絡 — 1 秒に 3 回より多く 明るさを 変えない (ART・明滅しない)。
  // 4 周目 (回 41): 下がり Ease-out (alpha = 1 − fade²) + 出始めの 座り
  // (scale 1.06 → 1.0・Ease-out・一方向)。直線の フェードは 0.9 秒から
  // すぐ 薄くなり「いっぱいの 間」が 短かった — fade² で いっぱいを 留めて
  // から 速く 抜ける。座りは「現れる」でなく「収まる」読みに (画面は
  // ゆらさない・明滅しない — ART)。位置 (床の外の右上・からし色の太字・
  // 暗い縁) と 1.2 秒で消える・床と手元に 重ねないは 其のまで。
  var COMBO_LIFE = 1200, COMBO_HOLD = 900, COMBO_IN = 120;
  function startComboFx(c, lines) {
    if (c >= 2 || lines >= 2) comboFx = { c: c, lines: lines, t0: performance.now() };
  }

  // I13 2 周目: 縦長で 床の外の字が 複数 同時に 出るときの階層。
  // 何が 効いているかで 高さが 決まる — "+N" (20) → 「n つ目の部屋」
  // (28) → れんぞく・N 列 (30/44・2 つなら 間 10) の 順に 床の上へ
  // 積む (階層の 間 8px)。床の上に 収まらなければ (上端 < 44 —
  // 上の帯の字に 触れる) "+N" は 床の 下 (床と手元の 間) へ。
  // 1 つだけ の 時は 前の周と 同じ 所 (床の 上・右揃え)。
  // 各字は 上端の y を 返す (textBaseline top)。れんぞくは 積みの
  // 下端 (描く側が そこから 上へ 積む)。
  function sideFxSlots() {
    var L = S.layout;
    var now = performance.now();
    var scoreOn = !!scoreFx && S.phase === 'play' && now - scoreFx.t0 < SCORE_LIFE;
    var roomOn = !!roomTextFx && now - roomTextFx.t0 < ROOM_TEXT_LIFE;
    var comboH = 0;
    if (comboFx && now - comboFx.t0 < COMBO_LIFE) {
      var n = 0;
      if (comboFx.c >= 2) { comboH += 32; n++; }
      if (comboFx.lines >= 2) { comboH += 44; n++; }
      if (n > 1) comboH += 8;
    }
    var boardBottom = L.boardY + 8 * L.pitch - (L.pitch - L.cell);
    var gap = L.slots[0].y - boardBottom;
    // I13 4 周目: 床の 上 の 積み (16 + 字 + 8 おき) の 上端が 44 (上の
    // 帯の 字) より 上 に 行ったら 下へ。先に "+N" (点 は 上の帯に 常に
    // ある)。それでも 足りなければ「部屋」も 床の 下へ (6 + 20 + 4 + 28
    // = 58 — 隙間 60 なら 3px の 余白)。隙間が なければ「部屋」は 描か
    // ない (れんぞくの 告げが 先 — §6c の「部屋」は カウンタが 常に
    // 伝えている)。2 周目の 既知の 限界 (480×800 で れんぞく + N 列 +
    // 部屋 + 点が 同時に 効くと 上端 11 — 帯の 字に 触れる) の 直し。
    var scoreBelow = false, roomBelow = false, roomHidden = false;
    var aboveH = function () {
      return 16 + comboH + (roomOn && !roomBelow && !roomHidden ? 36 : 0) +
        (scoreOn && !scoreBelow ? 28 : 0);
    };
    if (L.boardY - aboveH() < 44) {
      if (scoreOn && gap >= 28) scoreBelow = true; // "+N" を 床の 下へ。
      if (roomOn && L.boardY - aboveH() < 44) {
        if (gap >= 60) roomBelow = true;
        else roomHidden = true;
      }
    }
    var scoreBelowY = null, roomBelowY = null;
    if (scoreBelow) {
      scoreBelowY = boardBottom + (roomBelow ? 6 : 8);
      if (roomBelow) roomBelowY = boardBottom + 30;
    } else if (roomBelow) {
      roomBelowY = boardBottom + 6; // "+N" が 無い — 「部屋」だけ 床の 下。
    }
    var y = L.boardY - 16;
    var scoreY = null, roomY = null;
    if (scoreOn && !scoreBelow) { y -= 20; scoreY = y; y -= 8; }
    if (roomOn && !roomBelow && !roomHidden) { y -= 28; roomY = y; y -= 8; }
    // I13 4 周目: 低い 横長 (667×375 等 — スマホの 横) では 固定の 縦
    // (84/170/224) が 手元に 当たる (手元の 上端 231 — "+N" は
    // 224..244 が 置き場に 重なる — ART「字は 床と 手元に 重ねない」)。
    // 動く物の 下端が 手元の 上を 超えたら 縦の 柱が 収まらない →
    // 壁の帯の 上端 (56+8) から 下へ 積む (れんぞく → 部屋 → "+N"・
    // 間 8)。それでも 収まらなければ 後ろから 省く (れんぞくが 先 —
    // 点 は 上の帯に、部屋は カウンタに 常に ある)。
    var lim = L.slots[0].y - 4;
    var fy = fxLandY();
    var colOn = (scoreOn && fy.score + 20 > lim) ||
                (roomOn && fy.room + 28 > lim) ||
                (comboH > 0 && fy.combo + comboH > lim);
    var colY = { combo: null, room: null, score: null };
    if (colOn) {
      var cy = 64;
      if (comboH > 0 && cy + comboH <= lim) { colY.combo = cy; cy += comboH + 8; }
      if (roomOn && cy + 28 <= lim) { colY.room = cy; cy += 36; }
      if (scoreOn && cy + 20 <= lim) { colY.score = cy; }
    }
    return {
      scoreY: scoreY, roomY: roomY, comboBase: comboH ? y : null,
      scoreBelow: scoreBelow, roomBelow: roomBelow, roomHidden: roomHidden,
      scoreBelowY: scoreBelowY, roomBelowY: roomBelowY,
      colOn: colOn, colY: colY,
    };
  }

  // 床の外の字の位置 (§7・ART・I13)。横: 床の右辺 + 24
  // (1280×720 では x 910 — §7 の其の場所; y 84/170/224 — れんぞく・
  // 部屋・"+N")。右が狭い (縦長等) 時は 床の上・右揃え (仍り 床と
  // 手元の外)。I13 2 周目: 階層は sideFxSlots — 複数 同時に 出ても
  // 重ならない (1 つの 時は 前の周と 同じ 所)。れんぞくは y が
  // 積みの 下端。slot: 'combo' / 'room' / 'score'。
  // I13 6 周目 (回 65): 柱は 床の 上端に 錨を 下ろす — 横長は 床が
  // space の 真ん中に 来る様になった (core.js) ので、固定的な
  // 84/170/224 のままだと 床から 離れて 画面の 上に 残る。
  // 床の 上端 + 20/106/160 — 基準の boardY 64 では 84/170/224
  // (§7 の 其のまで・検査の 数も 其のまで)。
  function fxLandY() {
    var by = S.layout.boardY;
    return { combo: by + 20, room: by + 106, score: by + 160 };
  }
  // I13 4 周目: colOn (低い 横長) の 時は 柱の y (sideFxSlots.colY)。
  // 収まらなければ null — 描かない (れんぞくが 先)。縦長の 下 段も
  // 「部屋」は roomBelow / roomHidden を 見る。
  function sideFxPos(text, size, slot) {
    var L = S.layout;
    var right = L.boardX + 8 * L.pitch - (L.pitch - L.cell);
    var sl = sideFxSlots();
    if (right + 24 + text.length * size <= CW - 8) {
      if (sl.colOn) {
        var yc = sl.colY[slot];
        if (yc == null) return null;
        return { x: right + 24, y: yc, align: 'left' };
      }
      return { x: right + 24, y: fxLandY()[slot], align: 'left' };
    }
    // I13 9 周目 (回 95): 左端も 見る — 右揃えの 字は 床の右辺から
    // 左へ 伸びる。収まらなければ 描かない (4 周目「画面の 上に
    // 出ない 文は 描かない」の 横の 読み — 左で 切れた 切れ端は
    // 何も無いより 悪い)。狭い 縦長 (320×360 等) で「れんぞく ×2」
    // (7 字 × 32 = 224) が 床の右辺 (214) より 広くなる。
    if (right - text.length * size < 0) return null;
    if (slot === 'score' && sl.scoreBelow) {
      var bb = L.boardY + 8 * L.pitch - (L.pitch - L.cell);
      return { x: right, y: sl.scoreBelowY, align: 'right' }; // 床の 下 (床と手元の 間)。
    }
    if (slot === 'room') {
      if (sl.roomHidden) return null; // 収まらない — 描かない (カウンタが 伝える)。
      if (sl.roomBelow) return { x: right, y: sl.roomBelowY, align: 'right' };
    }
    var y = slot === 'score' ? sl.scoreY : slot === 'room' ? sl.roomY : sl.comboBase;
    // I13 4 周目: 画面の 上に 出ない所 (極端に 低い 縦長等) では
    // 描かない (切れ端が 画面の 上に 見えた 方が 悪い)。
    if (y == null || y < 0) return null;
    return { x: right, y: y, align: 'right' };
  }

  // "+N" (I12): 点が増えた分を床の外 (床の右辺 886 より右) に小さく出す。
  // 小さい太字 20px (ART の字の最小)・#2F3A40 (壁との差 80 以上 — ART)。
  // 0.8 秒。3 周目: 出始めを 0.12 秒の フェードインに (SCORE_IN —
  // れんぞくの字 (COMBO_IN・第 31回) と「n つ目の部屋」(ROOM_TEXT_IN・
  // 第 32回) と 同じ手。前は 突然 全輝度で 現れていた — 床の外の
  // 3 種類の字のうちの 最後だった)。alpha の 包絡は 上がり (0.12 秒)
  // → 保ち (0.5 秒まで) → 下がり (最後 0.3 秒) の 一続き — 1 秒に
  // 3 回より多く 明るさを 変えない (ART・明滅しない)。2 周目: のんびり
  // 10px 上へ 浮く (一方向だけ — 点が「上がる」読める。粒の drift と
  // 同じ 手)。5 周目 (回 54): 包絡の 形も 告げの字と 同じ 言葉に
  // 揃えた — 上がり Ease-out (1 − (1−t)²)・下がり Ease-out (1 − fade²)
  // (+ 座り 1.06 → 1.0)。前は 直線の ramp だけ — 告げの字 二つは
  // 42・51回で 揃えて「三種類を 一度に 揃えるのは 回を 超える作業」
  // と 残してあった (+N が 最後だった) — 此の回 (I12 の 回・"+N" は
  // I12 の 部品) が それを 完成させる。浮き (のんびり 10px・全期間)
  // は 其のまで — 一方向の 位置は 其の 自身の 性格 (告げの字は
  // 抜ける間に 浮く・"+N" は 全期間 浮く)。れんぞくの字 (910,84〜) と
  // 「n つ目の部屋」(910,170〜198) と重ならない所 (飾りの上の帯より上 —
  // 224 − 10 = 214 でも 部屋の字の下) に 1 つだけ。
  // 終わり 札は 床の外の右 (x 910〜) を 覆う (札の右辺 920) — "+N" は
  // 札の 下に 隠れて 切れ端だけ 見える (点検の over.png・第 22 回の 気づき)。
  // "+N" は 遊ぶ 間だけの 演出なので phase が play の時だけ 描く
  // (終わり 札は 点を 出すので 何も 失われない)。
  var SCORE_LIFE = 800, SCORE_HOLD = 500, SCORE_RISE = 10, SCORE_IN = 120;
  function drawScoreFx(now) {
    if (!scoreFx) return;
    if (S.phase !== 'play') return; // 終わり 札の下に "+N" を 見せない。
    var age = now - scoreFx.t0;
    if (age >= SCORE_LIFE) { scoreFx = null; return; }
    // 5 周目: 上がりも 下がりも Ease-out — 告げの字と 同じ 言葉
    // (一続き・一方向だけ — 明滅しない: ART)。
    var tIn = age < SCORE_IN ? age / SCORE_IN : 1;
    var fade = age <= SCORE_HOLD ? 0 : (age - SCORE_HOLD) / (SCORE_LIFE - SCORE_HOLD);
    var alpha = (age < SCORE_IN ? 1 - (1 - tIn) * (1 - tIn) : 1) * (1 - fade * fade);
    var rise = SCORE_RISE * (age / SCORE_LIFE); // のんびり 上へ (一方向だけ)。
    // 座り (5 周目): 1.06 → 1.0 (Ease-out) — 告げの字と 同じ しぐさ
    // (42回の 原則: 床の外の字は 一つの 言葉)。軸は 基準点
    // (pos.x, pos.y − rise) — fillText の 座標は 其のまま (位置の 検査も
    // 其のまで)。
    var sc = 1.06 - 0.06 * (1 - (1 - tIn) * (1 - tIn));
    var t = '+' + scoreFx.pts;
    var pos = sideFxPos(t, 20, 'score');
    if (!pos) return; // I13 4 周目: 低い 横長で 収まらない — 描かない。
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = pos.align;
    ctx.textBaseline = 'top';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#2F3A40';
    ctx.save();
    ctx.translate(pos.x, pos.y - rise);
    ctx.scale(sc, sc);
    ctx.translate(-pos.x, -(pos.y - rise));
    ctx.fillText(t, pos.x, pos.y - rise);
    ctx.restore();
    ctx.restore();
  }

  function drawComboFx(now) {
    if (!comboFx) return;
    var age = now - comboFx.t0;
    if (age >= COMBO_LIFE) { comboFx = null; return; }
    var fade = age <= COMBO_HOLD ? 0 : (age - COMBO_HOLD) / (COMBO_LIFE - COMBO_HOLD);
    // 4 周目: 下がり Ease-out — いっぱいを 留めて から 速く 抜ける
    // (一方向だけ — 明滅しない)。rise も 同じ 形に 揃える。
    // 5 周目 (回 51): 上がりも Ease-out (1 − (1−t)²) — 座りと 同じ
    // 言葉。直線の ramp は 60ms 目で 半分 しか 明るく 无かったのに
    // 座りは 87.5% 収まって いた — 明るさが 座りに 遅れて いた。
    // 今は とも「すばやく 着いて 収まる」(一方向だけ — 明滅しない)。
    var tIn = age < COMBO_IN ? age / COMBO_IN : 1;
    var alpha = age < COMBO_IN ? 1 - (1 - tIn) * (1 - tIn) : 1 - fade * fade;
    var rise = 8 * fade * fade; // うすくなる間に 少し上へ (一方向だけ — 明滅しない)。
    // 4 周目: 出始めの 座り — 1.06 → 1.0 (Ease-out・一方向)。
    var sc = 1.06 - 0.06 * (1 - (1 - tIn) * (1 - tIn));
    var msgs = [];
    // 5 周目 (回 54): れんぞくの字の 縁も 太く (5 → 7 — 「N 列」と
    // 同じ 重さ)。回の 決まり「2 列以上とれんぞくでは 音と字を
    // 強くする」の 字の 側 — 其のまで 音だけ 強かった (peak 0.3 +
    // hold + 高さ)。縁は 3.5px 外へ 広がる。
    // 6 周目 (回 64): れんぞくの字の 大きさも 上げた (30 → 32) —
    // 大きさは 34回が 横の 積み (84+30+10+44 = 168 が「n つ目の部屋」
    // (170) の上に 2px の 隙間) の 為に 断ったが、二つの 告げの字の
    // 間 (字間) を 詰める 手が 34回のノートに 残って いた — 字間を
    // 10 → 8 に すると 84 + 32 + 8 + 44 = 168 で 仍り 2px の 隙間が
    // 収まる。「N 列」の 位置は 其のまで (84 + 32 + 8 = 124)。縁は
    // 3.5px 外へ: れんぞくの字の 下端 116+3.5 = 119.5 と「N 列」の
    // 上端 124−3.5 = 120.5 の間 1px — 重ならない (検査の 其のまで)。
    // (出始めの 座り (scale 1.06) の間だけ 縁が 僅かに 触れることが
    // ある — とも 暗い #2F3A40 で 座り (0.12 秒) の間だけ、見えない。)
    if (comboFx.c >= 2) msgs.push({ t: 'れんぞく ×' + comboFx.c, size: 32, lw: 7 });
    // 2 列以上は強く (I12・2 周目): 字を 44px に (前の周 40px) + 縁を
    // 太く (7px — 前の周 5px)。画面はゆらさない・明滅しない (ART)。
    // 2 つ並んだ時の高さ: 84 + 32 + 8 + 44 = 168 で「n つ目の部屋」
    // (170) の上に 2px の 隙間を 残して 収まる (字間 12 → 10 → 8)。
    if (comboFx.lines >= 2) msgs.push({ t: comboFx.lines + ' 列', size: 44, lw: 7 });
    var L = S.layout;
    var right = L.boardX + 8 * L.pitch - (L.pitch - L.cell);
    var widest = 0;
    for (var i = 0; i < msgs.length; i++) {
      widest = Math.max(widest, msgs[i].t.length * msgs[i].size);
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2F3A40'; // 暗い縁 (差 80 以上)。
    ctx.fillStyle = '#BF9632';   // からし色 (ART)。
    // 81 回 (I10): 縁の 滲み — 硬い 縁の 外側に 二つの やわらかい 層
    // (みがくの 帯の 4 層と 同じ 言葉: 中心から 外へ 0.22 → 0.10 → 0)。
    // 91 回 (I10 9 周目): 滲みの 尾を 一段 延ばす — 一番外側に 0.05
    // (lw+18) を 足して 帯の 4 段 (0.05 → 0.10 → 0.20 → 0.40) と 同じ
    // 段の 数 に 揃える。第 70回 が 帯の 一番外側に 0.05 を 足した
    // (「滲みの 尾を 一段 延ばす」) のと 同じ 手 — 字の 滲みだけ
    // 3 段で 尾が 一段 短かった。硬い 縁 (lw) は 芯として 其のまで —
    // ART「字と下地の 明るさの 差 80 以上」は 其の 側が 担う (からし
    // 152 は 壁 160〜177 と 差 80 未満)。面 (fillText)・位置・包絡は
    // 其のまで (静かな 縁 — 明滅しない・画面を 光らせない: ART)。
    // 座りは 字の 左上を 軸に (fillText の 座標は 其のまま — 点検の
    // 位置の 検査も 其のまで)。幾何: 一番外側の 層は 字の 輪郭の 外
    // 12.5px (lw 25) — 床の 右 (886) の 外 (910 − 12.5 = 897.5)・
    // 手元の 上 (576)・上の帯の 字 (〜50) の 下 (84 − 12.5 = 71.5)。
    // 二つの 字の 間 (8px) は 0.05 の 暗い 縁が 仅かに 触れるが
    // 後から 描く 硬い 縁と 面が 覆う (見えない — 検査の 其のまで)。
    function comboMsg(t, size, lw, x, y) {
      ctx.font = 'bold ' + size + 'px system-ui, sans-serif';
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sc, sc);
      ctx.translate(-x, -y);
      ctx.lineWidth = lw + 18; ctx.globalAlpha = alpha * 0.05; ctx.strokeText(t, x, y);
      ctx.lineWidth = lw + 12; ctx.globalAlpha = alpha * 0.10; ctx.strokeText(t, x, y);
      ctx.lineWidth = lw + 6; ctx.globalAlpha = alpha * 0.22; ctx.strokeText(t, x, y);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = lw; ctx.strokeText(t, x, y);
      ctx.fillText(t, x, y);
      ctx.restore();
    }
    if (right + 24 + widest <= CW - 8) {
      // 床の右 (1280×720 では x 910・y 84 — §7 の其の場所)。
      // I13 4 周目: 低い 横長では 柱の y (sideFxSlots.colY.combo —
      // 手元に 当たる 固定の 84 を 使わない)。収まらなければ 描かない。
      // I13 6 周目: 床の 上に 錨を 下ろす (fxLandY — 高い 横長では
      // 床が 真ん中に 来るので 字も 床の 隣に 残る。基準では 仍り 84)。
      var sl = sideFxSlots();
      var yBase = sl.colOn ? sl.colY.combo : fxLandY().combo;
      if (yBase == null) { ctx.restore(); return; }
      ctx.textAlign = 'left';
      var y = yBase - rise;
      // 2 つ並んだ時の 間 (8px) も 軸が 左上なので 縮みで 詰まらない。
      for (i = 0; i < msgs.length; i++) {
        comboMsg(msgs[i].t, msgs[i].size, msgs[i].lw, right + 24, y);
        y += msgs[i].size + 8;
      }
    } else {
      // 右が狭い (縦長等): 床の上・右揃え。上へ積む
      // (最後の文が床にいちばん近い — 仍り 床と手元の外)。
      // I13 2 周目: 下端は sideFxSlots の階層 — "+N" や「n つ目の部屋」
      // が 同時に 出ても 重ならない (1 つの 時は 前の周と 同じ 所)。
      ctx.textAlign = 'right';
      var y2 = sideFxSlots().comboBase - rise;
      for (i = msgs.length - 1; i >= 0; i--) {
        y2 -= msgs[i].size;
        // I13 4 周目: 画面の 上に 出ない 文は 描かない (極端に
        // 低い 縦長 — 400×300 等 — で 切れ端が 見える だけだ)。
        // I13 9 周目 (回 95): 上端の 検査を 0 → 44 に (上の帯の字の
        // 下端 — sideFxSlots の 階層が 使うのと同じ 端)。带の字に
        // 触れる 文も 収まらない。rise (抜ける間に 上へ 8px) は
        // animation — 静止位置 (y2 + rise) で 見る (fade の 途中
        // で 消えると 明滅になる — ART)。左端も 見る — 右揃えは
        // 床の右辺から 左へ 伸びる (狭い 縦長で「れんぞく ×2」
        // 224 が 床の右辺 214 より 広い)。4 周目「収まらない 文は
        // 描かない」の 横の 読み — 带に 触れる 切れ端は 何も無いより 悪い。
        if (y2 + rise < 44 || right - msgs[i].t.length * msgs[i].size < 0) { y2 -= 8; continue; }
        // 座りは 縦長でも 字の 左上 (右揃えの 基準点) を 軸に。
        comboMsg(msgs[i].t, msgs[i].size, msgs[i].lw, right, y2);
        y2 -= 8;
      }
    }
    ctx.restore();
  }

  // 置ける所の光 (§3・ART): 置く先のマスを白 0.45、そこに置くとそろう列は
  // 列全体をからし色 0.30 で光らせる。マウスのつかみ中もキーボードのカーソルも同じ。
  function drawGlow(cells, tx, ty) {
    var L = S.layout;
    var pv = core.previewClears(cells, tx, ty);
    var i;
    // からし色 0.30 を先に (白の光はその上 — 置く先のマスは明るいままである)。
    // I08 4 周目: 帯を 連続に する。3 周目まで マスごとの 58×58 の rect
    // だった為、マスとマスの間の 目地 4px が 暗いまま 残り、「列全体を
    // からし色 0.30」の 帯が 光る マスの 点の列 (ダッシュ)に 見えた。
    // 今は 行の帯 = 床の 全幅 (行の 中の 目地も 含む)・列の帯 = 床の
    // 全高。1 つの path に まとめて 1 回 fill — 交わる マスも 自然に
    // 1 回だけ 塗られる (nonzero winding・3 周目の 直しを 其のまで)。
    // 帯の 色 (からし 0.30) と 置く先の 白 0.45 は ART の 其のまで。
    if (pv.rows.length || pv.cols.length) {
      var bw = 8 * L.pitch - (L.pitch - L.cell); // 床の面の幅 (1280×720 では 492)。
      var gr = L.pitch - L.cell; // 目地 (基準では 4px) — 帯の 肩が 滲む 幅。
      // I08 7 周目: 帯の 肩 — 帯の 隣り合う 目地 の 帯。帯の 縁は マスの
      // 縁で 切り (帯の 上下の 目地 帯は 床の 暗いまま) 帯は 「色を 塗った
      // 帯」に 読めて いた — 白の 光 (はこ・外光) と 赤の 光 (はこ・外光)
      // だけ が 「滲み」の 言葉なのに 帯だけ 硬い 縁だった。今は 帯の 上と
      // 下 (列の 帯は 左と右) の 目地 帯を からし色 0.10 で 温める (足し物
      // — 帯の 核 0.30 は 其のまで)。帯の 縁が 床の 格子 (目地) へ 溶ける。
      // 帯は 目地 (4px) だけ — 隣り合う マスには 届かない («そろう列は
      // どれか» の 意味は 其のまで)。床の面に clamp (行 0・列 0 の 上/左に
      // は 目地が 无い — 帯は 那里に 置かない・壁に 光を 出さない — みがく
      // 帯と 同じ 決まり)。1 つの path・1 回の fill (行と列の 肩の 交わりも
      // 1 回だけ 塗られる — 3 周目の 規則を 其のまで)。
      ctx.fillStyle = 'rgba(191,150,50,0.10)';
      ctx.beginPath();
      for (i = 0; i < pv.rows.length; i++) {
        var ry = L.boardY + pv.rows[i] * L.pitch;
        if (pv.rows[i] > 0) ctx.rect(L.boardX, ry - gr, bw, gr);
        if (pv.rows[i] < 7) ctx.rect(L.boardX, ry + L.cell, bw, gr);
      }
      for (i = 0; i < pv.cols.length; i++) {
        var cx0 = L.boardX + pv.cols[i] * L.pitch;
        if (pv.cols[i] > 0) ctx.rect(cx0 - gr, L.boardY, gr, bw);
        if (pv.cols[i] < 7) ctx.rect(cx0 + L.cell, L.boardY, gr, bw);
      }
      ctx.fill();
      // 帯の 核 (からし色 0.30・1 つの path・1 回の fill)。
      // I08 10 周目: 帯を 置く先の マスで 穴あけ する — 白 0.45 を
      // 素の 空きマス の上に 載せる。帯が 其の 下だと 白 0.45 は
      // からし色 0.30 の上に 乗って 空きマスとの 明るさの 差が 13.0 に
      // 落ちる (§3「空きマスより 明るさが 20 以上 高くなる」— 帯の
      // 无い マスでは 22.1 で ART の 見本 22.6 と 一致)。§3 の 二つの
      // 光は ぞれぞれの マスを 取る: 帯は 列の 残りを 照らし・白い
      // 光は 置く先の マスで 優先する。穴は マスで 割った 区間
      // (途切れに 耐える — 帯は 仍り 1 つの path・1 回の fill)。
      // 肩 (0.10) は 目地 上に あって マスと 重ならない — 其のまで。
      var hole = {};
      for (i = 0; i < cells.length; i++) {
        hole[(tx + cells[i][0]) + ',' + (ty + cells[i][1])] = 1;
      }
      ctx.fillStyle = 'rgba(191,150,50,0.30)';
      ctx.beginPath();
      for (i = 0; i < pv.rows.length; i++) {
        var hrow = pv.rows[i];
        var hxs = [];
        for (var hx = 0; hx < 8; hx++) if (hole[hx + ',' + hrow]) hxs.push(hx);
        var hcur = 0;
        for (var hk = 0; hk <= hxs.length; hk++) {
          var hend = hk < hxs.length ? hxs[hk] * L.pitch : bw;
          if (hend - hcur > 0) ctx.rect(L.boardX + hcur, L.boardY + hrow * L.pitch, hend - hcur, L.cell);
          if (hk < hxs.length) hcur = hxs[hk] * L.pitch + L.cell;
        }
      }
      for (i = 0; i < pv.cols.length; i++) {
        var hcol = pv.cols[i];
        var hys = [];
        for (var hy = 0; hy < 8; hy++) if (hole[hcol + ',' + hy]) hys.push(hy);
        var vcur = 0;
        for (var vk = 0; vk <= hys.length; vk++) {
          var vend = vk < hys.length ? hys[vk] * L.pitch : bw;
          if (vend - vcur > 0) ctx.rect(L.boardX + hcol * L.pitch, L.boardY + vcur, L.cell, vend - vcur);
          if (vk < hys.length) vcur = hys[vk] * L.pitch + L.cell;
        }
      }
      ctx.fill();
    }
    // 置く先のマスを白 0.45 で光らせる (ART)。マスごと — 形の マスと
    // マスの間の 目地は 床の タイルの 見ためと 同じ (光の面は マスの上)。
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (i = 0; i < cells.length; i++) {
      ctx.fillRect(L.boardX + (tx + cells[i][0]) * L.pitch,
                   L.boardY + (ty + cells[i][1]) * L.pitch,
                   L.cell, L.cell);
    }
  }

  // 着地マーク (I08 2 周目): 光の足の外の輪郭。つかんでいる形は 床に
  // 重なると白 0.45 の面を 隠してしまう (キーボードは 常に重なる) ので、
  // 輪郭だけ 形の上に 描く — 重ねても 置く先が 見える。白 0.45 は
  // 面の色と 同じ (ART)。目地や 空きマスの上には 載る (形の像素は 変えない)。
  function drawGlowOutline(cells, tx, ty) {
    var L = S.layout;
    var span = 8 * L.pitch - (L.pitch - L.cell); // 床の面の幅 (1280×720 では 492)。
    var inSet = {};
    var i, cx, cy;
    for (i = 0; i < cells.length; i++) {
      inSet[(tx + cells[i][0]) + ',' + (ty + cells[i][1])] = 1;
    }
    // I08 8 周目: はこを 床の面に clip する — 壁に 光を 出さない。
    // はこ (7px) と 外光 (14px) は 形の縁から 目地 へ・隣の マスへ 滲む
    // (3・4 周目)。但し 床の縁では「隣の」は 壁 — はこが 壁へ 滲出して
    // いた (床の縁に 沿った 仅かな fringe・+5〜17/255)。からし色の帯
    // (7 周目の 肩は clamp)・みがくの帯 (clamp)・キーボードの幽霊
    // (clip) — 光は 皆 床の面に 収まる («壁に 光を 出さない»)。着地マークは
    // 置く先 (床の内) に 描く ので、その はこも 床に 収まるべき。床の面
    // (492×492) に clip する — 目地は 面の内なので 目地・隣マスへの 滲みは
    // 其のまで 残る (切れるのは 壁へ の 滲みだけ)。赤の輪郭は clip しない
    // (drawDrag では 指の位置に — 形は その所へ、はこも 随之。drawKb では
    // 既に 床の clip の内)。
    ctx.save();
    ctx.beginPath();
    ctx.rect(L.boardX, L.boardY, span, span);
    ctx.clip();
    ctx.beginPath();
    for (i = 0; i < cells.length; i++) {
      cx = tx + cells[i][0]; cy = ty + cells[i][1];
      var x0 = L.boardX + cx * L.pitch, y0 = L.boardY + cy * L.pitch;
      // 足の内の辺は 描かない (輪郭だけ — 中に 格子を作らない)。
      if (!inSet[cx + ',' + (cy - 1)]) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + L.cell, y0); }
      if (!inSet[cx + ',' + (cy + 1)]) { ctx.moveTo(x0, y0 + L.cell); ctx.lineTo(x0 + L.cell, y0 + L.cell); }
      if (!inSet[(cx - 1) + ',' + cy]) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + L.cell); }
      if (!inSet[(cx + 1) + ',' + cy]) { ctx.moveTo(x0 + L.cell, y0); ctx.lineTo(x0 + L.cell, y0 + L.cell); }
    }
    // I08 3 周目: やわらかな 光の はこ。形のまわりを 目地へ 滲ませる。
    // 床に スナップすると (キーボードは 常に) 白 0.45 の面が 形に 完全に
    // 隠れ、光は 2px の 線に なって 見えた — 「光る」でなく「線」だった。
    // うすい 幅広の 線を一発 先に 描く (はこは 足し物 — 面の白 0.45 と
    // 帯の からし色 0.30 は ART の 其のまで)。幅 7px は 目地 4px + 隣の
    // マスへ 3px の 滲み (形の像素の 縁を 仅かに 明るく するだけ)。
    // I08 4 周目: はこの下に うすい 幅広の 一层を 足す — 光の 落ちを
    // なめらかに (0.45 の 輪郭 → 0.15 の はこ → 0.06 の 外光 → 壁)。
    // 外光 (白 0.06・14px) は 形の縁から 7px まで ゆるく 滲む — 光が
    // 「線」でなく「光」と 読める。3 層の stroke は 同じ 輪郭 path の
    // 二重 stroke (はこも 外光も 足し物 — 面の白 0.45 は 其のまで)。
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 7;
    ctx.stroke();
    // 光の足の 外の輪郭 (そのままで)。
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore(); // clip を 戻す (後の 描画に 床の面では 无い — 其のまで)。
  }

  // うすい赤の輪郭 (I08 5 周目): 置けない所でも 形の 境界を 赤で 示す。
  // 光の 着地マーク (drawGlowOutline) と 並列に — 置ける 状態は 形を
  // 白く 縁取り、置けない 状態は 形を 赤く 縁取る。面は 其のまで
  // (うすい赤 0.25 — ART の 数)。輪郭は 同じ 赤の 強い 側 (0.45 — 光の
  // 輪郭と 同じ 不透明度・幅も 2px)。足の内の辺は 描かない (輪郭だけ —
  // drawGlowOutline と 同じ 論理・中に 格子を 作らない)。ox, oy は 形の
  // 左上の ピクセル (マウスは 指の 位置・キーボードは 置く先の マス)。
  // I08 6 周目: 赤にも 白の 光と 同じ やわらかさを — はこ (赤 0.15・
  // 7px) と 外光 (赤 0.06・14px) を 輪郭の 手前に 足す。前は 面と
  // 2px の 線だけで「赤い 線」に 読めて いた — 置ける 状態の 光が
  // 3 層の やわらかい 滲みなのに 置けない 状態だけ 線だった。
  // 同じ 層の 構造 (外光 → はこ → 輪郭) を 赤にも 与えて 二つの 状態を
  // 一つの 言葉に する (白く 光る = 置ける・赤く 光る = 置けない)。
  // 層の 数と 幅は 白の 光の そのまま (はこも 外光も 足し物 —
  // うすい赤 0.25 の 面と ART の 数は 其のまで)。
  function drawRedOutline(cells, ox, oy) {
    var L = S.layout;
    var inSet = {};
    var i, cx, cy;
    for (i = 0; i < cells.length; i++) {
      inSet[cells[i][0] + ',' + cells[i][1]] = 1;
    }
    ctx.beginPath();
    for (i = 0; i < cells.length; i++) {
      cx = cells[i][0]; cy = cells[i][1];
      var x0 = ox + cx * L.pitch, y0 = oy + cy * L.pitch;
      if (!inSet[cx + ',' + (cy - 1)]) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + L.cell, y0); }
      if (!inSet[cx + ',' + (cy + 1)]) { ctx.moveTo(x0, y0 + L.cell); ctx.lineTo(x0 + L.cell, y0 + L.cell); }
      if (!inSet[(cx - 1) + ',' + cy]) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + L.cell); }
      if (!inSet[(cx + 1) + ',' + cy]) { ctx.moveTo(x0 + L.cell, y0); ctx.lineTo(x0 + L.cell, y0 + L.cell); }
    }
    // I08 6 周目: 外光 → はこ → 輪郭 (白の 光と 同じ 順・同じ 幅)。
    ctx.strokeStyle = 'rgba(220,40,40,0.06)';
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,40,40,0.15)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,40,40,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // つかんでいる形 + 置く所の光。
  function drawDrag() {
    if (!drag) return;
    var tl = dragTopLeft();
    var t = targetOf(tl);
    var cells = drag.piece.cells;
    var ok = core.canPlace(cells, t.x, t.y);
    var L = S.layout;

    if (ok) {
      drawGlow(cells, t.x, t.y);
    }
    // §3: つかんだ形は 58px のマスで、式の位置の外枠左上から並べる。
    for (var k = 0; k < cells.length; k++) {
      drawTile(tl.x + cells[k][0] * L.pitch, tl.y + cells[k][1] * L.pitch, L.cell, drag.piece.id, drag.slot + 1);
    }
    if (ok) drawGlowOutline(cells, t.x, t.y); // 着地マーク (形のの上)。
    if (!ok) {
      // 置けない所: うすい赤 0.25 (ART)。
      ctx.fillStyle = 'rgba(220,40,40,0.25)';
      for (var j = 0; j < cells.length; j++) {
        ctx.fillRect(tl.x + cells[j][0] * L.pitch, tl.y + cells[j][1] * L.pitch, L.cell, L.cell);
      }
      // I08 5 周目: 形の 境界を 赤く 縁取る (光の 着地マークと 並列)。
      drawRedOutline(cells, tl.x, tl.y);
    }
  }

  function drawTopBar() {
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2F3A40';
    // ART: 字は 20px 以上。狭い画面 (縦長等) では 最小の 20px に下げる。
    var fs = CW < 600 ? 20 : 28;
    ctx.font = 'bold ' + fs + 'px system-ui, sans-serif';
    // I13 4 周目: 3 つの字の 幅を 見積もる (CJK ≈ fs・数字 ≈ 0.6fs・
    // 空白 ≈ 0.3fs)。狭い画面 (360..600) では 点が 大きいと 題・点・
    // ベストが 重なる (400 で 6 桁の点: 真ん中の点の 右端 249 >
    // 右揃えの ベストの 左端 218 — 31px 重なる)。題が 収まらなければ 外す (<360 と
    // 同じ rule — 題の 画面に 題が ある)。点と ベストは 左・右で
    // 常に 収まる (360 で 7 桁でも 20px 余る — 8 桁と 360px の 両方
    // 同時に の 極端だけ 4px 超える — 8 桁の点は 実際には 出ない)。
    var dS = String(S.score).length, dB = String(S.best).length;
    var titleW = 5 * fs;
    var scoreW = 1.3 * fs + 0.6 * fs * dS;
    var bestW = 4.3 * fs + 0.6 * fs * dB;
    var fits = 24 + titleW + 12 <= CW / 2 - scoreW / 2 &&
               CW / 2 + scoreW / 2 + 12 <= CW - 24 - bestW;
    if (CW < 360 || !fits) {
      // 極端に狭い画面 (320px 等)・題が 収まらない画面: 題は外す
      // (題の画面にある)。点と 自己ベストだけにして 重ならない様に
      // (ART: 20px 以上は其のまま)。
      ctx.textAlign = 'left';
      ctx.fillText('点 ' + S.score, 24, 30);
      ctx.textAlign = 'right';
      ctx.fillText('自己ベスト ' + S.best, CW - 24, 30);
      return;
    }
    ctx.textAlign = 'left';
    ctx.fillText('タイル職人', 24, 30);
    ctx.textAlign = 'center';
    ctx.fillText('点 ' + S.score, CW / 2, 30);
    ctx.textAlign = 'right';
    ctx.fillText('自己ベスト ' + S.best, CW - 24, 30);
  }

  // ---- 題の字 (ART: タイルを並べて作った「タイル職人」の字) ----
  // 画面の外の canvas に字を描いて画素を読み、暗い所に小さいタイルを 1 マスずつ
  // 並べる (目地色の板の上)。外のファイルや字体は使わない (canvas だけ)。
  // 使えない環境 (スタブ等) では null が返り、文字 + 影の物さばきにおとす。
  // 3 周目 (回 31): 格子を 細かく (18 → 12・タイル 15 → 10)・字を 大きく
  // (150 → 168)。title.png で 字の 線が 粗くて 読みにくかった — 細い 格子に
  // すると 1 本の 線が 2 マス 以上 乗って 形の 輪郭が 読める。板は 約
  // 860×190 (1280×720 で k=1・「はじめる」の 上に 収まる)。
  var TITLE_STEP = 12, TITLE_TS = 10, TITLE_FS = 168, TITLE_PAD = 10;
  // I10 7 周目 (回 71): mask の 健全な 門 — 暗い マスの 比の 上限 (%)。
  // 点検の title.png で 板が 5 色の べた 一面 だった (字が 読めない):
  // sampling の 読み取りが 「全部 暗い」 garbage を 返した 環境が
  // あって、コードは它を 信じて マス 全部を タイルに した。本物の
  // 「タイル職人」(太字 168px・5 字) の mask は 板の 4〜6 割 程度
  // (線の 間と 字の 間と pad が 明るいまま) — 85% を 超える mask は
  // 字では 无い (読み取りの garbage)。其の 時だけ sampling を
  // 失敗と して 次の 手 (主 canvas → 文字+影) に 渡す。門は 比だけ
  // (形の 検査では 无い — 検査は test-title の まねが 持つ)。
  var TITLE_DARK_MAX = 85;
  // 字ごとに 1 色 (第 21 回): 11 色を 回すと 字の 形が  noise になる
  // (title.png で 字が 読めなかった)。字ごとに 1 色 なら 形が 読める。
  // タ イ ル 職 人 — れんが無地・桜が無地・若草が無地・からし十字・藍斜め。
  var TITLE_CHAR_IDS = [1, 6, 11, 2, 4];
  var titleMosaic = null, titleTried = false;
  // 題の板の位置と縮小 (1280×720 では §7 の其の場所)。outside canvas の
  // 手と 主 canvas の手 (I14 3 周目) の両方が使う — 同じ式を 2 箇所に
  // 書かない為。
  function titleBoardRect(m) {
    var lowH = CH < 480;
    var tb = titleBtnRect();
    var k = Math.min(1, (CW - 40) / m.w);
    var py;
    if (lowH) {
      var avail = tb.y - 16;
      if (avail > 40) k = Math.min(k, avail / m.h);
      py = Math.max(8, Math.round((tb.y - m.h * k) / 2));
    } else {
      py = Math.round(CH / 3 - m.h * k / 2);
      // I14 2 周目: 中高さの画面 (約 480..630) で 板と ボタンが 重なって
      // いた (ボタンが 板の 上に 描かれる)。ボタンの 上に 収まらなければ
      // 縮小して ボタンの上の 間へ 置く。1280×720 では 重ならないので
      // 其のまま (板は CH/3 の 真ん中)。
      if (py + m.h * k > tb.y - 16) {
        k = Math.min(k, (tb.y - 24) / m.h);
        py = Math.max(8, Math.round((tb.y - 16 - m.h * k) / 2));
      }
    }
    return { px: Math.round(CW / 2 - m.w * k / 2), py: py, k: k };
  }
  function buildTitleMosaic() {
    try {
      var text = 'タイル職人';
      var oc = document.createElement('canvas');
      var octx = oc.getContext('2d');
      if (!octx || typeof octx.measureText !== 'function' ||
          typeof octx.getImageData !== 'function') return null;
      octx.font = 'bold ' + TITLE_FS + 'px system-ui, sans-serif';
      var tw = octx.measureText(text).width;
      if (!tw || !isFinite(tw) || tw <= 0) return null;
      // 3 周目: 字ごとの 実際の 幅 (色の 境は ここから — 前は tw/5 で
      // 均等に分けていた為、字の 幅が 違う 字体では 色が 字から ずれる)。
      var charW = [];
      for (var wi = 0; wi < text.length; wi++) {
        var wch = octx.measureText(text.charAt(wi)).width;
        charW.push(wch > 0 && isFinite(wch) ? wch : tw / text.length);
      }
      var charBounds = [0];
      for (var bi = 0; bi < charW.length; bi++) charBounds.push(charBounds[bi] + charW[bi]);
      oc.width = Math.ceil(tw) + TITLE_PAD * 2;
      oc.height = TITLE_FS + TITLE_PAD * 2;
      octx = oc.getContext('2d'); // 大きさを変えた後に取り直す。
      octx.font = 'bold ' + TITLE_FS + 'px system-ui, sans-serif';
      octx.textBaseline = 'middle';
      octx.fillStyle = '#000';
      octx.fillText(text, TITLE_PAD, oc.height / 2);
      var data = octx.getImageData(0, 0, oc.width, oc.height).data;
      var tiles = [];
      var cellsTotal = 0, cellsHit = 0;
      for (var gy = 0; gy + TITLE_STEP <= oc.height; gy += TITLE_STEP) {
        for (var gx = 0; gx + TITLE_STEP <= oc.width; gx += TITLE_STEP) {
          cellsTotal++;
          // マス全体を見る (中心の 1 画素ではない): 線の細い環境では
          // 中心だけだと線を取りこぼして 散らばったタイルだけになる
          // (第 17 回の title.png で見えた)。
          // 4 周目 (回 41): 覆盖率 ≥ 25% — 前は「1 画素でも」だった為、
          // 線の先や縁で 角だけ かすった マスまで タイルになり、
          // 線の先が ぼつぼつの 粒に ほどけていた。25% で かすりの マスを
          // 除けて 線は 先が 尖って 収まる (太字 168px の 斜め線は 1 マス
          // 以上 幅なので 覆盖率は 十分 — 削られるのは 粒だけ)。
          var dark = 0;
          for (var sy = 0; sy < TITLE_STEP; sy++) {
            for (var sx = 0; sx < TITLE_STEP; sx++) {
              var qx = gx + sx, qy = gy + sy;
              if (data[(qy * oc.width + qx) * 4 + 3] > 100) dark++;
            }
          }
          var hit = dark * 4 >= TITLE_STEP * TITLE_STEP;
          if (hit) {
            // 色の並びは決まった物 (乱数なし — 点検の再現性のため)。
            // 字ごとの 実際の 幅の 境 (charBounds) で 5 つの 字に 分け、
            // 字ごとに 1 色 (TITLE_CHAR_IDS)。
            var rel = gx - TITLE_PAD;
            var ci = 0;
            while (ci < TITLE_CHAR_IDS.length - 1 && rel >= charBounds[ci + 1]) ci++;
            tiles.push({ x: gx, y: gy, id: TITLE_CHAR_IDS[ci] });
            cellsHit++;
          }
        }
      }
      // 7 周目: 健全な 門 — 全部 暗い 読み取り (garbage) は 字では
      // 无い。門を 通らなければ null (次の 手 へ)。
      if (cellsTotal > 0 && cellsHit * 100 >= cellsTotal * TITLE_DARK_MAX) return null;
      if (!tiles.length) return null;
      return { tiles: tiles, w: oc.width, h: oc.height };
    } catch (e) { return null; }
  }

  // I14 3 周目: 2 番目の 手 — 主 canvas で sampling する。点検の
  // browser では outside canvas (document.createElement) が 黙って
  // 壊れていた (しっくいの pattern と 同時に 落ちた — 壁が 平滑な
  // gradient のまま・題が 文字+影 の 代替に)。主 canvas は 実際に
  // 描けている canvas なので、黒い字を 書いて getImageData で 読み
  // 返し、そのあと 板で 覆う (同じ frame の内 — 黒い字は 見えない)。
  // outside canvas の 手は そのまで 先 (browser の 大半は そこで 通る)。
  // これも 駄目なら 文字+影 の 代替 (其のまで)。
  function buildTitleMosaicMain() {
    try {
      if (typeof ctx.measureText !== 'function' ||
          typeof ctx.getImageData !== 'function') return null;
      var text = 'タイル職人';
      ctx.font = 'bold ' + TITLE_FS + 'px system-ui, sans-serif';
      var tw = ctx.measureText(text).width;
      if (!tw || !isFinite(tw) || tw <= 0) return null;
      var charW = [];
      for (var wi = 0; wi < text.length; wi++) {
        var wch = ctx.measureText(text.charAt(wi)).width;
        charW.push(wch > 0 && isFinite(wch) ? wch : tw / text.length);
      }
      var charBounds = [0];
      for (var bi = 0; bi < charW.length; bi++) charBounds.push(charBounds[bi] + charW[bi]);
      var m = { w: Math.ceil(tw) + TITLE_PAD * 2, h: TITLE_FS + TITLE_PAD * 2 };
      var r = titleBoardRect(m);
      var dpr = canvas.width / CW;
      if (!(dpr > 0)) return null;
      var x0 = Math.round(r.px * dpr), y0 = Math.round(r.py * dpr);
      var sw = Math.max(1, Math.round(m.w * r.k * dpr));
      var sh = Math.max(1, Math.round(m.h * r.k * dpr));
      ctx.save();
      ctx.translate(r.px, r.py);
      ctx.scale(r.k, r.k);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#000';
      ctx.fillText(text, TITLE_PAD, m.h / 2);
      ctx.restore();
      var data = ctx.getImageData(x0, y0, sw, sh).data;
      // 4 周目 (回 41): マスごとに 暗い画素を 数えて から 覆盖率 ≥ 25% の
      // マスだけ タイルに (outside canvas の 手と 同じ手 — 前は「1 画素でも」
      // で 線の先や縁が ぼつぼつの 粒に ほどけていた)。
      var counts = {};
      for (var dy = 0; dy < sh; dy++) {
        for (var dx = 0; dx < sw; dx++) {
          var i4 = (dy * sw + dx) * 4;
          // 壁は 明るい (lum ~160〜180) — 黒い字の画素だけ 暗い。
          var lum = 0.299 * data[i4] + 0.587 * data[i4 + 1] + 0.114 * data[i4 + 2];
          if (lum > 100) continue;
          var mx = (dx + x0) / dpr / r.k - r.px / r.k;
          var my = (dy + y0) / dpr / r.k - r.py / r.k;
          var gx = Math.floor(mx / TITLE_STEP), gy = Math.floor(my / TITLE_STEP);
          if (gx * TITLE_STEP + TITLE_STEP > m.w || gy * TITLE_STEP + TITLE_STEP > m.h) continue;
          var key = gy * 10000 + gx;
          counts[key] = (counts[key] || 0) + 1;
        }
      }
      var tiles = [];
      for (var key in counts) {
        if (counts[key] * 4 < TITLE_STEP * TITLE_STEP) continue;
        var gx = key % 10000, gy = (key - gx) / 10000;
        var rel = gx * TITLE_STEP - TITLE_PAD;
        var ci = 0;
        while (ci < TITLE_CHAR_IDS.length - 1 && rel >= charBounds[ci + 1]) ci++;
        tiles.push({ x: gx * TITLE_STEP, y: gy * TITLE_STEP, id: TITLE_CHAR_IDS[ci] });
      }
      // 7 周目: 同じ 健全な 門 (outside の 手と)。black の 字を 消す
      // drawBackground の 前に 門を 通して、通らなければ null。
      var cellsTotal = Math.floor(m.w / TITLE_STEP) * Math.floor(m.h / TITLE_STEP);
      if (cellsTotal > 0 && tiles.length * 100 >= cellsTotal * TITLE_DARK_MAX) {
        ctx.textAlign = 'center';
        drawBackground('#A3B6C2', '#90A3AF');
        return null;
      }
      ctx.textAlign = 'center'; // 後の ボタンと 案内の 字用 (drawTitle の 其のまで)。
      // I10 6 周目 (回 61): 成功の 道でも 黒い字を 消す。前は 板が
      // 不透明に 覆う のを 頼りに していたが、此の回から 板は 座って
      // 入る (alpha 0 → 1 — 0.3 秒) 為、最初 の 0.3 秒は 黒い字が 板の
      // 下から 透ける。frame の 初めと 同じ 背景を 描き直す (板は その
      // 上に 同じ frame の 内で 描かれる — 黒い字は 見えない)。
      drawBackground('#A3B6C2', '#90A3AF');
      if (!tiles.length) return null;
      return { tiles: tiles, w: m.w, h: m.h };
    } catch (e) {
      try { ctx.textAlign = 'center'; drawBackground('#A3B6C2', '#90A3AF'); } catch (e2) {}
      return null;
    }
  }

  // はじめるボタンの位置 (drawTitle が使う)。1280×720 では §7 の其の
  // 場所 (510,400・260×76)。狭い/低い画面では横幅と位置を合わせる。
  function titleBtnRect() {
    var bw = Math.min(260, CW - 40);
    var bh = 76;
    var by = CH < 480 ? Math.max(8, CH - bh - 48) : CH - 320;
    return { x: CW / 2 - bw / 2, y: by, w: bw, h: bh };
  }

  // I10 6 周目 (回 61): 看板は 座って 入る — 告げの字の しぐさの 言葉を
  // 題の 画面へ。其のまで 題は 静止の ポスターだった: 床の外の 告げの字は
  // 「座る」(4 周目: scale 1.06 → 1.0・Ease-out)、"+N" も 座る (5 周目) —
  // 遊ぶ 作業場の 唯一の 静止画が、人が 最初に見る 題だった。
  // 今は 0.3 秒: alpha 0 → 1 (1 − (1−t)²) と scale 1.05 → 1.0 (同じ 曲線・
  // Ease-out — 「すばやく 着いて 座る」)。軸は 画面の 真ん中 (板・
  // ボタン・案内の 一まとめの 看板が 一つで 座る)。一方向だけ —
  // 明滅しない (ART)。sampling (黒い字の 読み取り) は 座りの 包絡の
  // 前で 済ませる (globalAlpha 0 の まま 読んだら 字が 消える)。
  var TITLE_SETTLE = 300;
  var titleShownAt = null;
  function drawTitle() {
    if (!titleTried) {
      titleTried = true;
      titleMosaic = buildTitleMosaic();
      // I14 3 周目: outside canvas が 黙って 壊れる環境 (点検の browser)
      // の為の 2 番目の 手 — 主 canvas で sampling する。
      if (!titleMosaic) titleMosaic = buildTitleMosaicMain();
    }
    var now = performance.now();
    if (titleShownAt == null) titleShownAt = now;
    var tS = Math.min(1, (now - titleShownAt) / TITLE_SETTLE);
    var eS = 1 - (1 - tS) * (1 - tS); // Ease-out — 告げの字と 同じ 言葉。
    ctx.save();
    ctx.globalAlpha = eS;
    var scT = 1.05 - 0.05 * eS;
    ctx.translate(CW / 2, CH / 2);
    ctx.scale(scT, scT);
    ctx.translate(-CW / 2, -CH / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (titleMosaic) {
      // 目地色の板 (タイルの看板) の上にタイルを並べる。狭い画面では
      // 丸ごと縮小 (k < 1 — 29px 等の基準は 1280×720 の物)。
      // 低い画面 (CH < 480) では 縦にも収める (ボタンの上有り)。
      var m = titleMosaic;
      var r = titleBoardRect(m);
      var px = r.px, py = r.py, k = r.k;
      // 4 周目 (回 41): 床は 空きマスと同じ 素焼き色 (#D8CDB8)。目地色
      // (≈136) は タイルの 色の帯 (100〜160) の 真ん中に あり、字の タイル
      // との 明るさの 差が 仅か 13 (若草 149・からし 152 対 136) だった —
      // title.png で 字が 壁に 溶けて 見えた。素焼きの 床 (≈205) では 5 色の
      // どれと 見ても 差 50 以上、床は「張るのを 待つ タイルの 床」
      // (床の 空きマスと 同じ色 — 作業場の 物語と 合う)。画面平均は
      // 約 +8 (165 → 約 173 — 110〜190 の内・205 < 235)。
      ctx.fillStyle = '#D8CDB8';
      ctx.fillRect(px, py, m.w * k, m.h * k);
      // I10 5 周目 (回 51): 目地 — 12px 格子 (TITLE_STEP) の隙間 2px の帯。
      // 遊ぶ 床は マスの間に rv.grout が 見えるのに、題の 板は 平滑な
      // 素焼き色 だった — タイルは 浮いて 見えた (各 タイルの 2px の
      // 暗い縁が 分けを 一手で 担って いた)。今は 隙間を 目地色
      // (#7D8A93 — 1 番目の部屋・台所の 目地、遊ぶ 床の 其のまで) に:
      // 板が「タイルを 並べた 板」と 読める (遊ぶ 床と 同じ 言葉 —
      // 作業場の 物語)。帯は 収まる マスの 間 (gx+10..gx+12) だけ —
      // 板の 余白 (収まらない 端の マス) は 素焼きのまま。明るさ: 板の
      // 30.6% × (205→136) → 画面平均 約 −3.7 (173 → 約 169 — 110〜190
      // の内・235 以上は 増えない・60 未満も 無い)。
      ctx.fillStyle = '#7D8A93';
      for (var gx = 0; gx + TITLE_STEP <= m.w; gx += TITLE_STEP) {
        ctx.fillRect(px + (gx + TITLE_TS) * k, py, (TITLE_STEP - TITLE_TS) * k, m.h * k);
      }
      for (var gy = 0; gy + TITLE_STEP <= m.h; gy += TITLE_STEP) {
        ctx.fillRect(px, py + (gy + TITLE_TS) * k, m.w * k, (TITLE_STEP - TITLE_TS) * k);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 1, py + 1, m.w * k - 2, m.h * k - 2);
      for (var i = 0; i < m.tiles.length; i++) {
        drawTile(px + m.tiles[i].x * k, py + m.tiles[i].y * k, TITLE_TS * k, m.tiles[i].id, i + 1);
      }
    } else {
      // 物さばきの代替 (task の canvas が使えない時だけ)。
      ctx.font = 'bold 76px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(47,58,64,0.35)';
      ctx.fillText('タイル職人', CW / 2 + 4, CH / 3 + 4);
      ctx.fillStyle = '#2F3A40';
      ctx.fillText('タイル職人', CW / 2, CH / 3);
    }
    // はじめるボタン (終わり札と同じ生成り・ART)。
    var tb2 = titleBtnRect();
    ctx.fillStyle = '#E6E1D5';
    ctx.fillRect(tb2.x, tb2.y, tb2.w, tb2.h);
    ctx.strokeStyle = '#7D8A93';
    ctx.lineWidth = 3;
    ctx.strokeRect(tb2.x + 1.5, tb2.y + 1.5, tb2.w - 3, tb2.h - 3);
    ctx.fillStyle = '#2F3A40';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('はじめる', CW / 2, tb2.y + tb2.h / 2 + 2);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(47,58,64,0.85)';
    var hintY = CH < 480 ? Math.min(CH - 12, tb2.y + tb2.h + 24) : CH - 200;
    ctx.fillText('ボタンかスペースで はじまる', CW / 2, hintY);
    // I06 2 周目: キーボードの 案内 (§3「マウスのない人用」)。低い画面と
    // 狭い画面では 収まらないので 出さない (字は 20px の 其のまま — ART)。
    if (CH >= 480 && CW >= 760) {
      ctx.fillText('キーボード: 1・2・3 で選ぶ・矢印で動く・Enter で置く・Esc でやめる', CW / 2, hintY + 30);
    }
    ctx.restore(); // 座りの 包絡 (globalAlpha と scale) を 片付ける。
  }

  // I06 3 周目: 幽霊の形の 透かし。選んでいる形を 0.85 で描く — 下に引いた
  // 白 0.45 の光が 形の少し透けて見える («置く先» が 形で 完全に隠れない —
  // §3 の光が キーボードでも 見える)。置いたタイルと 区別も つく (これは
  // プレビュー)。0.85 は 色の 身份を 保つ 幅 (レンガ ≈ 133 — 空きマス 205
  // との差は ART の 40 の内)。描いた後は 1 に 戻す (うすい赤や はこは 其のまま)。
  var KB_GHOST = 0.85;

  // キーボードのカーソル: 置く先のマスを見せる (マウスと同じ光の物さき)。
  // I06: 選んでいる形そのものも 58px で置く先の所に描く (マウスのつかみ中の
  // 「つかんだ形」と同じ大きさ・§3)。床の外のマスは描かない (うすい赤と同じ)。
  // 置けなければ床の内のマスにだけうすい赤。Esc や置く成功で消える。
  // I06 4 周目: 幽霊の形と うすい赤は 古いマスから 新しいマスへ 滑る
  // (kbDrawPos — 90ms Ease-out・見た目だけ §3 の 置く先は 其のまま)。滑りは
  // 床の面に clamp する (壁に 形くずしを 出さない — みがく帯と同じ決まり)。
  // 光 (からし色の帯 + 白 0.45 の面) と 着地マークは 置く先に 其のまま —
  // 帯を 滑らせると 床の外の壁に 出るので (みがく帯の clamp と 同じ理)。
  function drawKb(now) {
    if (!kb) return;
    var p = S.hand[kb.slot];
    if (!p) return; // つかんでマウスで置いた等、手元が無くなったら何も描かない。
    var L = S.layout;
    var cells = p.cells;
    var ok = core.canPlace(cells, kb.x, kb.y);
    var i, cx, cy;
    if (ok) {
      drawGlow(cells, kb.x, kb.y); // 光は 置く先に (帯は 床の外の壁に 出さない)。
    }
    // 選んでいる形 (58px — §3 の「つかんだ形」の大きさ)。光の下・赤の上。
    // I06 3 周目: KB_GHOST (0.85) — 下の光が 少し透けて見える。
    var pos = kbDrawPos(now);
    var ox = pos ? (pos.x - kb.x) * L.pitch : 0;
    var oy = pos ? (pos.y - kb.y) * L.pitch : 0;
    var span = 8 * L.pitch - (L.pitch - L.cell); // 床の面の幅 (1280×720 では 492)。
    ctx.save();
    ctx.beginPath();
    ctx.rect(L.boardX, L.boardY, span, span);
    ctx.clip(); // 滑り中に 床の外へ 出た 形くずしを 切らない (壁に 出さない)。
    if (ox || oy) ctx.translate(ox, oy);
    ctx.globalAlpha = KB_GHOST;
    for (i = 0; i < cells.length; i++) {
      cx = kb.x + cells[i][0]; cy = kb.y + cells[i][1];
      if (cx < 0 || cx >= 8 || cy < 0 || cy >= 8) continue; // 床の外は描かない。
      drawTile(L.boardX + cx * L.pitch, L.boardY + cy * L.pitch, L.cell, p.id, cy * 8 + cx);
    }
    ctx.globalAlpha = 1; // 1 に 戻す (後の うすい赤と はこは 其のまでの 描き方)。
    if (!ok) {
      ctx.fillStyle = 'rgba(220,40,40,0.25)';
      for (i = 0; i < cells.length; i++) {
        cx = kb.x + cells[i][0]; cy = kb.y + cells[i][1];
        if (cx < 0 || cx >= 8 || cy < 0 || cy >= 8) continue; // 床の外は描かない。
        ctx.fillRect(L.boardX + cx * L.pitch, L.boardY + cy * L.pitch, L.cell, L.cell);
      }
      // I08 5 周目: 形の 境界を 赤く 縁取る (マウスと 同じ)。滑りの
      // translate の 中なので 赤の面と 同じ 位置に 乗る (床の外は clip)。
      drawRedOutline(cells, L.boardX + kb.x * L.pitch, L.boardY + kb.y * L.pitch);
    }
    ctx.restore();
    if (ok) drawGlowOutline(cells, kb.x, kb.y); // 着地マーク (形のの上・置く先に 其のまま)。
  }

  // ---- 終わり画面 (RULES §2・§6b・ART) ----
  // 灰色を不透明度 0.22 で重ね (暗くしすぎない・明るさ 110 以上を保つ)。
  // その上に生成りの札 (#E6E1D5) で点・自己ベスト・消した列・「もう一度」。
  // 札とボタンは画面に合わせる (1280×720 では 札 (360,160)・ボタン (510,448))。
  function overCard() {
    var tw = Math.min(560, CW - 32), th = Math.min(400, CH - 32);
    return { tw: tw, th: th, tx: (CW - tw) / 2, ty: (CH - th) / 2 };
  }
  // 終わり札の 並び (RULES §2・ART)。1280×720 では 札 560×400 と
  // 其の数のまま (th 400 の時 sy = 1)。低い札 (th < 320 — CH 351 以下)
  // では 前の周の 其のオフセットだと 字が 互いに 重なり・ボタンが
  // 字に 重なり・案内が ボタンに 重なっていた (I14 2 周目・CH 240..351)。
  // 低い札では 字の 実際の 高さと 積む (字は 20px 以上 — ART)・ボタンと
  // 案内は 底から 余白を 取って 置く。drawOver と overBtnRect (当たり)
  // の 両方が ここを 読む (ずれない)。
  function overLayout() {
    var c = overCard();
    var tw = c.tw, th = c.th, tx = c.tx, ty = c.ty;
    var bw = Math.min(260, tw - 40);
    var bx = tx + (tw - bw) / 2;
    if (th >= 320) {
      var sy = th / 400; // ≤ 1 — 低い札では縦を詰める (§7 の其の位置)。
      return {
        tw: tw, th: th, tx: tx, ty: ty,
        lines: [
          { t: 'おわり', fs: 30, y: ty + 52 * sy },
          { t: '点 ' + S.score, fs: 44, y: ty + 130 * sy },
          { t: '自己ベスト ' + S.best, fs: 26, y: ty + 190 * sy },
          { t: '消した列 ' + S.linesCleared, fs: 26, y: ty + 232 * sy },
        ],
        btn: { x: bx, y: ty + th - 112, w: bw, h: 76 },
        btnFs: 34,
        hintY: ty + th - 24,
      };
    }
    var sy2 = th / 400;
    function fs(base) { return Math.max(20, Math.round(base * sy2)); }
    var f1 = fs(30), f2 = fs(44), f3 = fs(26);
    var y = ty + 12;
    var lines = [];
    lines.push({ t: 'おわり', fs: f1, y: y + f1 / 2 }); y += f1 + 10;
    lines.push({ t: '点 ' + S.score, fs: f2, y: y + f2 / 2 }); y += f2 + 8;
    lines.push({ t: '自己ベスト ' + S.best, fs: f3, y: y + f3 / 2 }); y += f3 + 6;
    lines.push({ t: '消した列 ' + S.linesCleared, fs: f3, y: y + f3 / 2 }); y += f3 + 10;
    // ボタンは 字の 下と 案内の 上の 間 (案内は 札の 底から 24 の 所)。
    var bh = Math.min(76, Math.max(44, th - (y - ty) - 30));
    return {
      tw: tw, th: th, tx: tx, ty: ty,
      lines: lines,
      btn: { x: bx, y: y, w: bw, h: bh },
      btnFs: fs(34),
      hintY: ty + th - 14,
    };
  }
  function overBtnRect() { return overLayout().btn; }
  function drawOver() {
    ctx.fillStyle = 'rgba(96,100,104,0.22)';
    ctx.fillRect(0, 0, CW, CH);
    var ol = overLayout();
    var tw = ol.tw, th = ol.th, tx = ol.tx, ty = ol.ty; // (360,160) — 1280×720 では其のまま。
    ctx.fillStyle = '#E6E1D5';
    ctx.fillRect(tx, ty, tw, th);
    ctx.strokeStyle = '#7D8A93';
    ctx.lineWidth = 3;
    ctx.strokeRect(tx + 1.5, ty + 1.5, tw - 3, th - 3);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2F3A40';
    for (var i = 0; i < ol.lines.length; i++) {
      ctx.font = 'bold ' + ol.lines[i].fs + 'px system-ui, sans-serif';
      ctx.fillText(ol.lines[i].t, CW / 2, ol.lines[i].y);
    }
    // 「もう一度」ボタン (生成りの札より一段暗い素焼き色で分ける)。
    var ob = ol.btn;
    ctx.fillStyle = '#D8CDB8';
    ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
    ctx.strokeStyle = '#7D8A93';
    ctx.lineWidth = 3;
    ctx.strokeRect(ob.x + 1.5, ob.y + 1.5, ob.w - 3, ob.h - 3);
    ctx.fillStyle = '#2F3A40';
    ctx.font = 'bold ' + ol.btnFs + 'px system-ui, sans-serif';
    ctx.fillText('もう一度', CW / 2, ob.y + ob.h / 2 + 2);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(47,58,64,0.85)';
    ctx.fillText('クリックかスペースで、すぐに新しい回', CW / 2, ol.hintY);
  }

  function drawPlay(now, rv) {
    drawTopBar();
    drawRoomCounter(); // 「この部屋 n / 10」(題の下・上の帯の左)。
    drawBoard(rv, now);
    drawClearFx(now); // 消える演出は床の上・手元の下 (見た目だけ)。
    // 戻りを先に片付けてから手元を描く (戻り終えたコマが同じコマに縮小表示へ戻る為)。
    drawReturns(now);
    drawHand(now);
    drawDrag();
    drawKb(now); // I06 4 周目: 滑りは frame の 時刻で 進む。
    drawComboFx(now); // 床の外の右上の字 (床と手元には重ねない)。
    drawScoreFx(now); // "+N" (I12・床の外の右・0.8 秒)。
    drawRoomTextFx(now); // 「n つ目の部屋」(床の外の右上・1.5 秒)。
  }

  function frame(now) {
    syncHand(); // I06 2 周目: 手元が変わったら (debug.load 等) カーソルを 片付ける。
    var rv = computeRoomView(now);
    if (S.phase === 'title') {
      // 題の背景は其のまま (ART の題の背景 — 部屋はまだ無い)。
      drawBackground('#A3B6C2', '#90A3AF');
    } else {
      drawBackground(rv.wallTop, rv.wallBot);
      // 飾り (RULES §6c: 線と面だけ)。移りは 引き継ぎ (I15 3 周目):
      // 古い部屋の飾りが 先に出て (0〜0.6)、新しい部屋の飾りが 後に
      // 入る (0.4〜1.0)。2 つの alpha が 同時に 0.2 を 超える 時間が
      // 無い — 同じ 帯に 二重に 重なる 幽霊像が 無い。壁と 目地は
      // 其のまで 0.6 秒 全体の クロスフェード (一方向だけ — 明滅しない)。
      if (rv.from !== rv.to) {
        var aOld = 1 - easeRoom(clamp01(rv.tt / 0.6));
        var aNew = easeRoom(clamp01((rv.tt - 0.4) / 0.6));
        // I15 5 周目 (回 52): 引き継ぎに 向きを — 老は 消えながら 上へ
        // (dy 0 → −5・持ち出される)、新は 上から 座って 入る
        // (dy −5 → 0・据え付けられる)。alpha と 同じ Ease の 包絡
        // (1 − aOld / 1 − aNew)・一方向だけ — 明滅しない (ART)。
        if (aOld > 0.004) drawDecorFit(rv.from, decorColors(ROOMS[rv.from].wall), aOld, -DECOR_DRIFT * (1 - aOld));
        if (aNew > 0.004) drawDecorFit(rv.to, decorColors(ROOMS[rv.to].wall), aNew, -DECOR_DRIFT * (1 - aNew));
      } else {
        drawDecorFit(rv.to, decorColors(ROOMS[rv.to].wall), 1, 0);
      }
    }
    if (S.phase === 'title') drawTitle();
    else {
      drawPlay(now, rv); // "over" の時も床と手元は札の下に見える。
      if (S.phase === 'over') drawOver();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
