/* 夕焼けタイル渡り - ロジック + 描画
 * ロジック部分 (Game, phaseAt など) は node から require してテストできる。
 * 外部ライブラリ・ネットワーク不使用。
 */
(function (global) {
'use strict';

var COLS = 5;
var ROWS = 8;

var PHASES = { GREEN: 'green', YELLOW: 'yellow', RED: 'red', HOLE: 'hole' };

// 面の難易度 1 における各フェーズの時間 (ms)
var BASE = { green: 2200, yellow: 1600, red: 900, hole: 2600 };

// 面が進むほど速く (下限あり)
function speedFactor(level) {
  return Math.max(0.45, Math.pow(0.92, level - 1));
}

function tileDurations(level) {
  var f = speedFactor(level);
  return {
    green: BASE.green * f,
    yellow: BASE.yellow * f,
    red: BASE.red * f,
    hole: BASE.hole * f
  };
}

function cycleTotal(d) {
  return d.green + d.yellow + d.red + d.hole;
}

// 時刻 time におけるタイルのフェーズを返す。offset はタイルごとのずれ (ms)。
function phaseAt(time, offset, d) {
  var total = cycleTotal(d);
  var t = ((time + offset) % total + total) % total;
  if (t < d.green) return { phase: PHASES.GREEN, remain: d.green - t };
  t -= d.green;
  if (t < d.yellow) return { phase: PHASES.YELLOW, remain: d.yellow - t };
  t -= d.yellow;
  if (t < d.red) return { phase: PHASES.RED, remain: d.red - t };
  t -= d.red;
  return { phase: PHASES.HOLE, remain: d.hole - t };
}

// 決まりごとの本体。DOM に依存しない。
function Game(rng) {
  this.rng = rng || Math.random;
  this.reset();
}

Game.prototype.reset = function () {
  this.status = 'title'; // title | play | gameover
  this.score = 0;
  this.lives = 3;
  this.level = 1;
  this.message = '';
  this.messageUntil = 0;
  this.startLevel();
  this.status = 'title';
};

Game.prototype.startLevel = function () {
  this.d = tileDurations(this.level);
  var total = cycleTotal(this.d);
  this.offsets = [];
  for (var i = 0; i < COLS * ROWS; i++) {
    this.offsets.push(this.rng() * total);
  }
  this.player = { col: 2, row: ROWS - 1 }; // 下の端から出発
  this.time = 0;
  this.safeUntil = 900; // 出現直後の即崩落ミス防止 (ms)
  this.status = 'play';
  this.message = '';
};

Game.prototype.phaseAt = function (row, col) {
  return phaseAt(this.time, this.offsets[row * COLS + col], this.d);
};

Game.prototype.flash = function (msg, ms) {
  this.message = msg;
  this.messageUntil = this.time + (ms || 900);
};

Game.prototype.miss = function () {
  this.lives -= 1;
  this.flash('ミス!', 900);
  if (this.lives <= 0) {
    this.status = 'gameover';
    return;
  }
  // 下の端に戻ってやり直し
  this.player = { col: 2, row: ROWS - 1 };
  this.safeUntil = this.time + 900;
};

Game.prototype.clearLevel = function () {
  // 基本点 + 早さボーナス (速いほど多い)
  var elapsedSec = this.time / 1000;
  var base = 100 + (this.level - 1) * 50;
  var bonus = Math.max(0, 200 - Math.floor(elapsedSec) * 5);
  this.score += base + bonus;
  this.level += 1;
  this.startLevel();
};

// dc: 左右 (-1/0/1), dr: 前後 (-1/0/1)
Game.prototype.move = function (dc, dr) {
  if (this.status !== 'play') return;

  // 一番上のマスで上へ => 出口到着で面クリア
  if (dr === -1 && this.player.row === 0) {
    this.clearLevel();
    return;
  }

  var c = this.player.col + dc;
  var r = this.player.row + dr;
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return; // 端では移動しない

  this.player = { col: c, row: r };
  if (this.phaseAt(r, c).phase === PHASES.HOLE) {
    this.miss(); // 穴に乗った
  }
};

Game.prototype.update = function (dt) {
  if (this.status !== 'play') return;
  this.time += dt;
  if (this.time < this.safeUntil) return; // 出現直後は無敵
  if (this.phaseAt(this.player.row, this.player.col).phase === PHASES.HOLE) {
    this.miss(); // 乗っているタイルが崩れた
  }
};

// Enter などの決定ボタン
Game.prototype.confirm = function () {
  if (this.status === 'title') {
    this.score = 0;
    this.lives = 3;
    this.level = 1;
    this.startLevel();
  } else if (this.status === 'gameover') {
    this.reset();
    this.startLevel();
  }
};

var api = {
  COLS: COLS,
  ROWS: ROWS,
  PHASES: PHASES,
  BASE: BASE,
  speedFactor: speedFactor,
  tileDurations: tileDurations,
  cycleTotal: cycleTotal,
  phaseAt: phaseAt,
  Game: Game
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
}
global.TileBridge = api;

/* ------------------------------------------------------------------ */
/* 以下はブラウザ用 (canvas 描画 + 入力)                                 */
/* ------------------------------------------------------------------ */

if (typeof document === 'undefined') return;

function init() {
  var canvas = document.getElementById('game');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');

  var TILE = 60, GAP = 6, MARGIN = 20, HUD = 64;
  var W = MARGIN * 2 + COLS * TILE + (COLS - 1) * GAP;
  var H = HUD + ROWS * TILE + (ROWS - 1) * GAP + MARGIN;
  canvas.width = W;
  canvas.height = H;

  var game = new Game();

  var COLORS = {
    green: '#5aa84f',
    yellow: '#e8c545',
    red: '#d9534a',
    hole: '#241a2e'
  };

  function tileXY(col, row) {
    return {
      x: MARGIN + col * (TILE + GAP),
      y: HUD + row * (TILE + GAP)
    };
  }

  function drawBackground() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#3b2a52');
    g.addColorStop(0.5, '#8a4a6b');
    g.addColorStop(1, '#e08a5a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // 夕焼けの丸
    ctx.fillStyle = 'rgba(255, 210, 140, 0.85)';
    ctx.beginPath();
    ctx.arc(W - 60, 46, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHUD() {
    ctx.fillStyle = '#fff2df';
    ctx.font = 'bold 18px monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('面 ' + game.level, MARGIN, HUD / 2);
    ctx.textAlign = 'center';
    ctx.fillText('点数 ' + game.score, W / 2, HUD / 2);
    ctx.textAlign = 'right';
    var hearts = '';
    for (var i = 0; i < game.lives; i++) hearts += '♥';
    ctx.fillStyle = '#ff8f8f';
    ctx.fillText(hearts || '—', W - MARGIN, HUD / 2);
  }

  function drawTiles() {
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var p = game.phaseAt(r, c);
        var pos = tileXY(c, r);
        var color = COLORS[p.phase];
        // 赤で崩落 imminent のとき点滅
        if (p.phase === PHASES.RED && p.remain < 300 && Math.floor(game.time / 120) % 2 === 0) {
          color = '#ffd9d4';
        }
        ctx.fillStyle = color;
        ctx.fillRect(pos.x, pos.y, TILE, TILE);
        if (p.phase === PHASES.HOLE) {
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.strokeRect(pos.x + 6.5, pos.y + 6.5, TILE - 13, TILE - 13);
        } else {
          ctx.strokeStyle = 'rgba(0,0,0,0.18)';
          ctx.strokeRect(pos.x + 0.5, pos.y + 0.5, TILE - 1, TILE - 1);
        }
      }
    }
    // 出口の目印 (最上段の上に矢印)
    ctx.fillStyle = '#fff2df';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▲ 出口 (最上段から↑で抜ける)', W / 2, HUD - 12);
  }

  function drawPlayer() {
    var pos = tileXY(game.player.col, game.player.row);
    var cx = pos.x + TILE / 2, cy = pos.y + TILE / 2;
    ctx.fillStyle = '#fff6e8';
    ctx.beginPath();
    ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2a52';
    ctx.beginPath();
    ctx.arc(cx - 6, cy - 3, 3, 0, Math.PI * 2);
    ctx.arc(cx + 6, cy - 3, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b2a52';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy + 3, 7, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  function drawMessage() {
    if (game.time < game.messageUntil && game.message) {
      ctx.fillStyle = '#fff2df';
      ctx.font = 'bold 26px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(game.message, W / 2, HUD + 40);
    }
  }

  function drawOverlay(title, lines) {
    ctx.fillStyle = 'rgba(20, 12, 30, 0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd9a0';
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, W / 2, H / 2 - 70);
    ctx.fillStyle = '#fff2df';
    ctx.font = '16px monospace';
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], W / 2, H / 2 - 20 + i * 26);
    }
  }

  function render() {
    drawBackground();
    if (game.status === 'play') {
      drawHUD();
      drawTiles();
      drawPlayer();
      drawMessage();
    } else if (game.status === 'title') {
      drawTiles(); // 背景として動く床を見せる
      drawOverlay('夕焼けタイル渡り', [
        '矢印キーで 1 マスずつ移動',
        'タイルは 緑→黄→赤 のち崩れる',
        '最上段の出口から↑でクリア',
        '',
        'Enter でスタート'
      ]);
    } else if (game.status === 'gameover') {
      drawTiles();
      drawOverlay('ゲームオーバー', [
        '点数: ' + game.score,
        '面に到達: ' + game.level,
        '',
        'Enter でやり直し'
      ]);
    }
  }

  var KEYS = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1]
  };

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      game.confirm();
      e.preventDefault();
      return;
    }
    var mv = KEYS[e.key];
    if (mv) {
      game.move(mv[0], mv[1]);
      e.preventDefault();
    }
  });

  var last = null;
  function loop(ts) {
    if (last === null) last = ts;
    var dt = Math.min(100, ts - last); // 極端なコマ落ち対策で上限
    last = ts;
    game.update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

})(typeof window !== 'undefined' ? window : globalThis);