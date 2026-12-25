// タイル職人 — 盤・手元・点の計算と点検用の口 (RULES §5・§6・§11)。
// 画面は描かない。描画と入力は main.js。
(function () {
  'use strict';

  var N = 8; // 8×8 の床

  // §7: 画面の並び (I13)。横 (W ≥ H) は §7 の通り: 上の帯 56 → 床 → 手元。
  // 縦 (H > W) は上から 題と点 → 床 → 手元 を積む。数は CSS px
  // (画面の左上から)。基準は 1280×720 の §7 の数 (床の左上 (394,64)・
  // P = 62・手元 y 576) — 収まらなければ P を下げる (マス = P − 4)。
  // §7: 「画面の大きさが変わったら値も変える」 — main.js は読み込みと
  // resize で setViewport を呼ぶ (getState().layout も随之して変わる)。
  function computeLayout(W, H) {
    W = Math.max(1, W | 0);
    H = Math.max(1, H | 0);
    var portrait = H > W;
    var TOP_H = 56;                  // §7: 上の帯の高さ。
    var SLOT_GAP = 20;
    var slotW = Math.min(200, Math.floor((W - 2 * SLOT_GAP) / 3));
    if (slotW < 60) slotW = 60;      // 極端に狭い画面でも置き場は残す。
    // 置き場の高さも 極端に低い画面では下げる (§7 の 200×140 は
    // 1280×720 基準の物)。床と手元が重ならない様に 半分まで。
    var slotH = Math.min(140, Math.floor((H - TOP_H - 32) / 2));
    if (slotH < 60) slotH = 60;
    // 床: 8×8・一辺 8P − 4 (マス = P − 4・目地 4px)。収まる所まで下げる。
    var availW = W - 32;
    var availH = portrait
      ? H - TOP_H - slotH - 54     // 上: 字 30 + 余白 8・下: 隙間 8 + 手元 + 8。
                                   // (I13 2 周目: 36 だと ほぼ正方形の縦長で
                                   //  床が手元に 重なる — 600×700 で 10px・
                                   //  320×480 で 6px。54 なら 隙間 ≥ 8 が 保証される。)
      : H - TOP_H - 8 - slotH - 24; // 床上 8・手元下 4・手元上 20 (§7 の間隔)。
    var P = Math.min(62, Math.floor((availW + 4) / 8), Math.floor((availH + 4) / 8));
    if (P < 12) P = 12;              // 極小画面でも床は消さない (マス 8px)。
    var cell = P - 4;
    var boardSize = 8 * P - (P - cell);
    var boardX = Math.round((W - boardSize) / 2); // 横の真ん中 (§7)。
    var boardY, slotY;
    if (portrait) {
      slotY = H - slotH - 8;
      // 「この部屋 n / 10」(題の下・左) の字の分を空けてから床を真ん中に。
      boardY = TOP_H + 30 + Math.max(8, Math.round((slotY - (TOP_H + 30) - boardSize) / 2));
    } else {
      slotY = H - slotH - 4;         // 720 の時 576 (§7)。
      // I13 6 周目 (回 65): 横長は 床を 帯と手元の間の  space の 真ん中に
      // (§7「真ん中: 8×8 の床」)。其のまで 床は 上に 張り付いて (64) で
      // 高い 横長 (1920×1080 等) では 床の 下に 380px の 空白が 出来た
      // (2560×1440 で 740px) — 壁の 海が 出来て 構図が 上と 下に 寄った。
      // 基準 1280×720 では availH = 492 = 床の 大きさ → ちょうど 64
      // (§7 の 其のまで)。幅が Pを 律する 低い 横長では 床の 下端が
      // 手元に 近いので max(0, …) で 64 より上に は 行かない (P の
      // 切り捨ての 分だけ 仅かに 下がる 事が ある — 帯の 下は 其のまで)。
      boardY = TOP_H + 8 + Math.max(0, Math.floor((availH - boardSize) / 2));
    }
    var total = 3 * slotW + 2 * SLOT_GAP;
    var x0 = Math.round((W - total) / 2);
    var slots = [];
    for (var i = 0; i < 3; i++) {
      slots.push({ x: x0 + i * (slotW + SLOT_GAP), y: slotY, w: slotW, h: slotH });
    }
    return { boardX: boardX, boardY: boardY, pitch: P, cell: cell, slots: slots };
  }

  // 画面の大きさを core に伝える (main.js の fit から)。S.layout を差し替える。
  function setViewport(W, H) { S.layout = computeLayout(W, H); }

  // §5 の重み (始め w0・終わり w1)。
  var W0 = { dot: 3, bar2: 5, bar3: 5, bar4: 2, bar5: 1, sq2: 5, sq3: 0.5, el3: 5, el5: 0.5, tee: 2, rect23: 1 };
  var W1 = { dot: 0.3, bar2: 0.5, bar3: 1.5, bar4: 3, bar5: 4, sq2: 2, sq3: 5, el3: 1.5, el5: 5, tee: 3, rect23: 5 };

  // 乱数 (seed から・mulberry32)。
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function emptyBoard() {
    var b = [];
    for (var y = 0; y < N; y++) b.push(new Array(N).fill(0));
    return b;
  }

  // ---- 状態 (盤・手元・点) ----
  var S = {
    phase: 'title',            // "title" | "play" | "over"
    board: emptyBoard(),       // board[y][x]・0 = 空・1〜11 = 形の id
    hand: [null, null, null],  // {id, cells} か null
    score: 0,
    best: 0,
    turn: 0,                   // 組の数 (1 組目 = 0)
    combo: 0,                  // れんぞく (消える置き方が続いた回数・resolveClears が計算)
    linesCleared: 0,           // 消した列の合計 (resolveClears が数える)
    room: 1,                   // 部屋 (floor(列 ÷ 10) + 1・壁や飾りの表示は次の回)
    seed: 0,
    rng: Math.random,
    pendingSeed: null,         // debug.setSeed で次回の seed
    layout: computeLayout(1280, 720), // §7 の基準 (394・64・62・58・y 576)。
  };

  try { S.best = parseInt(localStorage.getItem('tileBest') || '0', 10) || 0; } catch (e) { /* 無ければ 0 */ }
  function saveBest() {
    try { localStorage.setItem('tileBest', String(S.best)); } catch (e) { /* だめでも続ける */ }
  }

  function pieceById(id) { return window.PIECES[id - 1]; }

  // §5: 1 つ引き出す。重み = (1−t)×w0 + t×w1・t = min(1, turn/25)。
  function drawPiece() {
    var t = Math.min(1, S.turn / 25);
    var ids = window.PIECES.map(function (p) { return p.id; });
    var weights = ids.map(function (id) {
      var name = pieceById(id).name;
      return (1 - t) * W0[name] + t * W1[name];
    });
    var total = weights.reduce(function (a, b) { return a + b; }, 0);
    var r = S.rng() * total;
    var id = ids[ids.length - 1];
    for (var i = 0; i < ids.length; i++) {
      r -= weights[i];
      if (r < 0) { id = ids[i]; break; }
    }
    var def = pieceById(id);
    var cells = def.cells[Math.floor(S.rng() * def.cells.length)];
    return { id: id, cells: cells.map(function (c) { return c.slice(); }) };
  }

  // §5: 全部置ける組だけを出す。3 つを 6 通りの順番で引き、どれか 1 つの
  // 順番・どこかの置き方で 3 つとも置けるかを調べる (途中で消える列も含める)。
  // 検査は S.board の写しの上で行う (本物の床は変えない)。
  function canPlaceOn(board, cells, x, y) {
    for (var i = 0; i < cells.length; i++) {
      var bx = x + cells[i][0], by = y + cells[i][1];
      if (bx < 0 || bx >= N || by < 0 || by >= N) return false;
      if (board[by][bx] !== 0) return false;
    }
    return true;
  }

  function copyBoard(board) {
    return board.map(function (r) { return r.slice(); });
  }

  // 写しの床から揃った列を取り除く (検査用・点やれんぞくは計算しない)。
  function clearOn(board) {
    var fullRows = [], fullCols = [], y, x, all, i, j;
    for (y = 0; y < N; y++) {
      all = true;
      for (x = 0; x < N; x++) if (board[y][x] === 0) { all = false; break; }
      if (all) fullRows.push(y);
    }
    for (x = 0; x < N; x++) {
      all = true;
      for (y = 0; y < N; y++) if (board[y][x] === 0) { all = false; break; }
      if (all) fullCols.push(x);
    }
    for (i = 0; i < fullRows.length; i++) {
      for (x = 0; x < N; x++) board[fullRows[i]][x] = 0;
    }
    for (j = 0; j < fullCols.length; j++) {
      for (y = 0; y < N; y++) board[y][fullCols[j]] = 0;
    }
  }

  // order の順番に 3 つを置き切るtry。どこかの置き方で成功したら true。
  function trySeq(board, order, depth) {
    if (depth === 3) return true;
    var p = order[depth];
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        if (!canPlaceOn(board, p.cells, x, y)) continue;
        var nb = copyBoard(board);
        for (var k = 0; k < p.cells.length; k++) {
          nb[y + p.cells[k][1]][x + p.cells[k][0]] = p.id;
        }
        clearOn(nb); // 途中で消える列も含めて調べる (§5)。
        if (trySeq(nb, order, depth + 1)) return true;
      }
    }
    return false;
  }

  var PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

  function trioPlaceable(trio) {
    var board = copyBoard(S.board);
    for (var i = 0; i < PERMS.length; i++) {
      var order = PERMS[i].map(function (j) { return trio[j]; });
      if (trySeq(board, order, 0)) return true;
    }
    return false;
  }

  // §5: 3 つ引き、全部置ける組だけを出す。40 回引いても見つからなければ
  // その時点で終わり (手元は最後に引いた組のまま・phase は "over")。
  function dealHand() {
    var last = null;
    for (var attempt = 0; attempt < 40; attempt++) {
      var trio = [drawPiece(), drawPiece(), drawPiece()];
      if (trioPlaceable(trio)) { S.hand = trio; return; }
      last = trio;
    }
    S.hand = last;
    S.phase = 'over';
  }

  // 置けるか: 形のどれかのマスが床の外か、埋まったマスに当たれば false。
  function canPlace(cells, x, y) {
    for (var i = 0; i < cells.length; i++) {
      var bx = x + cells[i][0], by = y + cells[i][1];
      if (bx < 0 || bx >= N || by < 0 || by >= N) return false;
      if (S.board[by][bx] !== 0) return false;
    }
    return true;
  }

  // §3: そこに置くとそろう列の予め (描画用)。床も点も変えない (写しの上で見る)。
  // 置ける所の光 (からし色 0.30) が主。返す物は {rows: y[], cols: x[]}。
  function previewClears(cells, x, y) {
    var rows = [], cols = [];
    var b = copyBoard(S.board);
    for (var k = 0; k < cells.length; k++) {
      b[y + cells[k][1]][x + cells[k][0]] = 1; // 0 で無ければ良い (値は問わない)。
    }
    var ry, cx, all;
    for (ry = 0; ry < N; ry++) {
      all = true;
      for (cx = 0; cx < N; cx++) if (b[ry][cx] === 0) { all = false; break; }
      if (all) rows.push(ry);
    }
    for (cx = 0; cx < N; cx++) {
      all = true;
      for (ry = 0; ry < N; ry++) if (b[ry][cx] === 0) { all = false; break; }
      if (all) cols.push(cx);
    }
    return { rows: rows, cols: cols };
  }

  // §6b: 手元に残った形のどれか 1 つでも床のどこかに置けるか。
  // 置ける形が 1 つでもあれば終わりにしない (「まだ置ける形が手元にある間は終わらない」)。
  function anyPlaceable() {
    for (var i = 0; i < S.hand.length; i++) {
      var p = S.hand[i];
      if (!p) continue;
      for (var y = 0; y < N; y++) {
        for (var x = 0; x < N; x++) {
          if (canPlace(p.cells, x, y)) return true;
        }
      }
    }
    return false;
  }

  // §6b: どれも置けなければ phase を "over" にする。
  // 置くたび・新しい組を出した後・debug.load の後に呼ぶ (0.6 秒以内 — ここでは即セット)。
  function checkOver() {
    if (S.phase === 'play' && !anyPlaceable()) S.phase = 'over';
  }

  // §6: 列がそろった時の処理を 1 つの関数にまとめる。
  // 画面で置いた時も debug.place も この中を通る (place から呼ぶだけ)。
  // 縦と横が同時にそろったら両方とも数える (交わるマスは 1 回だけ消す)。
  // 点の式・れんぞく (C)・床が全部空の 300 点をここで計算する。
  // 消えた列の数を返す (0 なら何も消えていない・C は 0 に戻る)。
  function resolveClears() {
    var fullRows = [], fullCols = [];
    var y, x, all;
    for (y = 0; y < N; y++) {
      all = true;
      for (x = 0; x < N; x++) if (S.board[y][x] === 0) { all = false; break; }
      if (all) fullRows.push(y);
    }
    for (x = 0; x < N; x++) {
      all = true;
      for (y = 0; y < N; y++) if (S.board[y][x] === 0) { all = false; break; }
      if (all) fullCols.push(x);
    }
    var L = fullRows.length + fullCols.length;
    if (L === 0) {
      // 消えなかったら れんぞくは 0 に戻る (§6)。
      S.combo = 0;
      return 0;
    }
    // 消す (交わるマスは 0 にしてもう一度消えるだけなので 1 回だけ数える)。
    for (var i = 0; i < fullRows.length; i++) {
      for (x = 0; x < N; x++) S.board[fullRows[i]][x] = 0;
    }
    for (var j = 0; j < fullCols.length; j++) {
      for (y = 0; y < N; y++) S.board[y][fullCols[j]] = 0;
    }
    // れんぞく: 消える置き方が続いた回数 C (今回の置き方で +1 する)。
    S.combo += 1;
    var C = S.combo;
    // 消えた点 = floor(10 × L × L × (1 + 0.5 × (C − 1))) (§6)。
    var pts = Math.floor(10 * L * L * (1 + 0.5 * (C - 1)));
    S.linesCleared += L;
    // §6c: 部屋 = floor(消した列 ÷ 10) + 1 (表示は次の回・数だけ先に)。
    S.room = Math.floor(S.linesCleared / 10) + 1;
    // 消えた後に床が全部空なら 300 点を足す (れんぞくの倍は掛けない)。
    var empty = true;
    for (y = 0; y < N && empty; y++) {
      for (x = 0; x < N; x++) if (S.board[y][x] !== 0) { empty = false; break; }
    }
    if (empty) pts += 300;
    S.score += pts;
    return L;
  }

  // 手元 i を床の (x,y) に置く。置けなければ false で何も変えない。
  // 画面の pointerup も debug.place も この 1 つを通る。
  function place(i, x, y) {
    var p = S.hand[i];
    if (!p || S.phase !== 'play') return false;
    if (!canPlace(p.cells, x, y)) return false;
    for (var k = 0; k < p.cells.length; k++) {
      S.board[y + p.cells[k][1]][x + p.cells[k][0]] = p.id;
    }
    S.hand[i] = null;
    // §6: 置いた時 = マスの数 × 1 点。そのあと 列がそろった時の処理
    // (消える点・れんぞく・全部空の 300) を resolveClears に 1 つで任せる。
    S.score += p.cells.length;
    resolveClears();
    if (S.score > S.best) { S.best = S.score; saveBest(); }
    // 3 つとも null になったら、すぐ次の組 (turn を 1 増やす)。
    if (S.hand[0] === null && S.hand[1] === null && S.hand[2] === null) {
      S.turn += 1;
      dealHand();
    }
    // §6b: 置く (消える・新しい組を出す) 終わった後に 1 回見る。
    checkOver();
    return true;
  }

  function newGame(seed) {
    S.seed = seed;
    S.rng = mulberry32(seed);
    S.board = emptyBoard();
    S.score = 0; S.turn = 0; S.combo = 0; S.linesCleared = 0; S.room = 1;
    S.phase = 'play';
    dealHand();
  }

  function initialSeed() {
    try {
      var m = /[?&]seed=(\d+)/.exec(location.search);
      if (m) return parseInt(m[1], 10);
    } catch (e) { /* location が無ければ時刻 */ }
    return Date.now() % 2147483647;
  }

  function startGame() {
    var seed = S.pendingSeed !== null ? S.pendingSeed : initialSeed();
    S.pendingSeed = null;
    newGame(seed);
  }

  // ---- 点検用の口 (RULES §11) ----
  function getState() {
    return {
      phase: S.phase,
      board: S.board.map(function (r) { return r.slice(); }),
      hand: S.hand.map(function (h) {
        return h ? { id: h.id, cells: h.cells.map(function (c) { return c.slice(); }) } : null;
      }),
      score: S.score,
      best: S.best,
      turn: S.turn,
      combo: S.combo,
      linesCleared: S.linesCleared,
      room: S.room,
      seed: S.seed,
      layout: {
        boardX: S.layout.boardX,
        boardY: S.layout.boardY,
        pitch: S.layout.pitch,
        cell: S.layout.cell,
        slots: S.layout.slots.map(function (s) { return { x: s.x, y: s.y, w: s.w, h: s.h }; }),
      },
    };
  }

  var debug = {
    // 次回の seed (今の回は変えない)。
    setSeed: function (n) { S.pendingSeed = n; },
    // 床と手元を置き換える。点とれんぞくは 0 に戻す。
    // 消した列・room・turn は変えない。phase は "play" にする。
    // 受け取った物の形が少し違っても console エラーにしない (8×8 に切り詰め)。
    load: function (board, hand) {
      S.board = emptyBoard();
      for (var y = 0; y < N; y++) {
        for (var x = 0; x < N; x++) {
          var row = board && board[y];
          S.board[y][x] = row ? (row[x] | 0) : 0;
        }
      }
      S.hand = [0, 1, 2].map(function (i) {
        var h = hand && hand[i];
        if (!h || !h.cells || !h.cells.length) return null;
        return {
          id: h.id | 0,
          cells: h.cells.map(function (c) { return [c[0] | 0, c[1] | 0]; }),
        };
      });
      S.score = 0;
      S.combo = 0;
      S.phase = 'play';
      // §6b: load の後も見る (置けない手元なら即 "over")。
      checkOver();
    },
    // 手元 i を床の (x,y) に置く。画面で置いた時と同じ処理。
    place: function (i, x, y) { return place(i, x, y); },
  };

  window.__game = { getState: getState, debug: debug };
  // 内部利用用 (main.js の描画と入力)。点検の口ではない。
  window.__core = {
    S: S,
    startGame: startGame,
    newGame: newGame,
    canPlace: canPlace,
    previewClears: previewClears,
    place: place,
    pieceById: pieceById,
    computeLayout: computeLayout,
    setViewport: setViewport,
  };
})();