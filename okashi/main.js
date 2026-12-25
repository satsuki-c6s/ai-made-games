// おかしの箱づめ日和 — F4 回り 3: 速さの検査・5 番目の組み方・version (RULES 1・2・3・4・5・6・7・10・11)
import * as THREE from 'three';
import {
  COLS, ROWS, TOTAL, EXIT_X, EXIT_Y,
  emptyGrid, gridFromRows, gridFromBottom, rowsFromGrid,
  dropPair, pairCells, landRow, hintColumns, tryShift, tryRotate,
  lockPair, findGroups, applyGravityRec, scoreFor, boxesFor, exitBlocked, TIMING,
  kindsFor, randPair, speedFor,
} from './board.js?v=f113';
import { roundRectShape, buildSweet } from './sweets.js?v=f113'; // A10 5 周目: 使っていない KIND_COLOR の import を消した (いらない物)
import { createFx } from './fx.js?v=f113';
import { createSound } from './sound.js?v=f113';
import { createBoxFx } from './boxfx.js?v=f113';
import { createMoveFx } from './movefx.js?v=f113';
import { createHintFx } from './hintfx.js?v=f113';
import { createShop } from './shop.js?v=f113';
import { createTitlePile, renderOverBoxes, countUp, popNum } from './screens.js?v=f113';
import { createOverFx } from './overfx.js?v=f113';
import { STARTS } from './starts-data.js?v=f113';

// ---- 定数 (RULES 7: 1280×720、1 マス 48〜52 px) ----
const W = 1280, H = 720;
const CELL = 50;
const BOARD_W = COLS * CELL, BOARD_H = ROWS * CELL;
const BOARD_X = (W - BOARD_W) / 2, BOARD_Y = 84; // 465・段11 のマスの左上
// 落ちる速さは board.js の speedFor (RULES 3)。操作の決まり:
const DAS_DELAY = 0.2, DAS_RATE = 0.06;   // 0.2 秒後から 0.06 秒ごとに 1 マス (RULES 3)
const SOFT_SPEED = 33, LOCK_TIME = 0.3;   // ↓ は 33 マス/秒・着いて 0.3 秒で決まる

// ---- 色 (ART: 平均 110〜190、235 以上の画素 20% 未満) ----
const C_WALL = 0x749cb2, C_FRAME = 0x8a6034;   // うすい水色の壁 (~150)・ケースのふち
const C_INNER = 0xead9b8, C_LINE = 0xd9c9a8;   // ケースの中 (~212 → ART 200〜225)・線
const KIND_NAME = { 1: 'いちご', 2: 'レモン', 3: 'チョコ', 4: 'ブルーベリー', 5: '抹茶' };

// ---- 状態 ----
const S = {
  phase: 'title',
  grid: emptyGrid(),
  pair: null,            // { a, b, x, yF, turn, landY }
  next: [[1, 2], [3, 3]],
  score: 0, best: 0, chain: 0, maxChain: 0,
  packed: 0, boxes: 0, pairCount: 0, placed: 0, time: 0,
  hintCols: [],
  lockT: 0,              // 着いている時間の合計 (横に動いても 0 に戻さない)
  soft: false,           // ↓ を押し続けている
  dasDir: 0, dasT: 0, dasAcc: 0, // ← → の押し続け
  res: null,             // 消えている最中 { chain, count, items, mode, t, moves }
  waitT: 0,              // 次の組が出るまでの 0.15 秒 (RULES 4)
  pending: null,         // 消し終わってから出す組
};
try { S.best = Number(localStorage.getItem('okashi-best') || 0); } catch { S.best = 0; }

function speed() { return speedFor(S.boxes); }

// ---- three.js ----
const canvas = document.getElementById('scene');
// A10 2 周目 (軽さ): powerPreference を入れる (2 台の GPU の機械で強い側を使う)。
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(W, H, false);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
// y 下向きカメラ (画面座標そのまま・真正面)
const camera = new THREE.OrthographicCamera(0, W, 0, H, 0.1, 2000);
camera.position.z = 800;

// お菓子 (立体) だけの照明。物理単位 (π 倍) で明るさを揃える。
scene.add(new THREE.AmbientLight(0xffffff, Math.PI * 0.72));
const dir = new THREE.DirectionalLight(0xfff4e0, Math.PI * 0.38);
dir.position.set(-300, -400, 700); // A01 8 周目: 日の光を窓の側 (左上) へ — 前の版は右上 300 で、ベベルと前面の梯度 (sweets.js topLight) が違う方を向いていた。強さは其のまま — 向きだけ。
scene.add(dir);

// 平らな面は BoxGeometry の薄い板 + MeshBasicMaterial (PlaneGeometry は暗くなった為)。
scene.background = new THREE.Color(C_WALL);
function slab(w, h, d, color, x, y, z, opacity) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ color, transparent: opacity !== undefined, opacity: opacity ?? 1 })
  );
  m.position.set(x, y, z);
  scene.add(m);
  return m;
}

// ---- 店の景色 (ART: 晴れた昼・窓の光・木の作業台・棚・粉の袋・小さな花) ----
createShop({ scene });

// ---- 盤のケース (ART: 透明ケース・中はクリーム 200〜225)。ふち は内側の後ろに。 ----
const frame = new THREE.Mesh(
  new THREE.ExtrudeGeometry(roundRectShape(BOARD_W + 24, BOARD_H + 24, 16), {
    depth: 6, bevelEnabled: true, bevelThickness: 2, bevelSize: 2, bevelSegments: 3, curveSegments: 24,
  }),
  new THREE.MeshBasicMaterial({ color: C_FRAME })
);
frame.position.set(BOARD_X + BOARD_W / 2, BOARD_Y + BOARD_H / 2, -8); scene.add(frame);
const inner = slab(BOARD_W, BOARD_H, 2, C_INNER, BOARD_X + BOARD_W / 2, BOARD_Y + BOARD_H / 2, 0);
// マスの境 (薄い線)。z 成分を必ず入れる (前の回の斜線の正体)。
{
  const pts = [];
  for (let c = 0; c <= COLS; c++) {
    const x = BOARD_X + c * CELL;
    pts.push(x, BOARD_Y, 2, x, BOARD_Y + BOARD_H, 2);
  }
  for (let r = 0; r <= ROWS; r++) {
    const y = BOARD_Y + r * CELL;
    pts.push(BOARD_X, y, 2, BOARD_X + BOARD_W, y, 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: C_LINE, transparent: true, opacity: 0.55 })));
}

// A10 2 周目 (軽さ): 静かな形 (店・ケース・線) の行列を凍結する。動く物
// (お菓子・演出・題の山) はこのあとに作る為、影響を受けない。
// A10 5 周目 (軽さ): 漂う雲と粉 (userData.drift) は外す — 凍ると漂いが死ぬ (回 72 の動きが凍結の中にいた)。
scene.traverse(o => { if (!o.userData.drift) { o.matrixAutoUpdate = false; o.updateMatrix(); } });

// ---- お菓子 (sweets.js の形)。protos は種類ごとの見本 ----
const protos = {};
for (let k = 1; k <= 5; k++) protos[k] = buildSweet(k);
// 題の画面: お菓子がケースの中にゆっくり積もる (A07)。題の間だけ動く。
const titlePile = createTitlePile({ scene, protos, boardX: BOARD_X, boardY: BOARD_Y, cell: CELL });

const candyLayer = new THREE.Group(); scene.add(candyLayer);
const overfx = createOverFx({ candyLayer, boardY: BOARD_Y, cell: CELL, boardX: BOARD_X }); // 終わりの灰色がかり (RULES 9: 上から順に 0.8 秒): 絵だけ・logic は触らない
const pool = [];
const poolByKind = { 1: [], 2: [], 3: [], 4: [], 5: [] }; // A10: 探いを種類ごとに絞る
function acquire(kind) {
  const list = poolByKind[kind];
  let it = null;
  for (const p of list) if (!p.inUse) { it = p; break; }
  if (!it) {
    it = { kind, obj: protos[kind].clone(true) }; it.obj.matrixAutoUpdate = false; // A10 3 周目: 行列も凍結
    list.push(it);
    pool.push(it);
    candyLayer.add(it.obj);
  }
  it.inUse = true; it.obj.visible = true;
  const o = it.obj; // A10 3 周目: 縮め・傾げは変わったらだけ書いて updateMatrix (行列は凍結)
  if (o.scale.x !== 1 || o.scale.y !== 1 || o.rotation.z !== 0) { o.scale.set(1, 1, 1); o.rotation.z = 0; o.updateMatrix(); }
  return o;
}
function cellCenter(c, r) { return { x: BOARD_X + (c + 0.5) * CELL, y: BOARD_Y + (11 - r + 0.5) * CELL }; }

// ---- 矢印と列の光 (RULES 2・8): hintfx.js (絵だけ・logic は触らない)。 ----
const hint = createHintFx({ scene, cellCenter, boardY: BOARD_Y, boardH: BOARD_H });

// ---- 消えの演出 (RULES 4・9): 白く光る → 箱へ飛ぶ (boxfx.js) → 落ちる ----
const glowPool = [];
const glowGeo = new THREE.BoxGeometry(CELL - 4, CELL - 4, 2); // 面の形は 1 つ使い回す (A10)
// A10 7 周目 (軽さ): 光の池は材質 1 つ使い回す — 同コマの光るマスは 皆 同じ色と
// 透明度 (れんさの金・脈動の k)。池の material を 1 つに絞り、1 コマ 1 回だけ書く。
const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthTest: false });
function glowBox() {
  // A10 2 周目 (軽さ): find の閉じ込めを作らず、素のループで使う。
  let m = null;
  for (const g2 of glowPool) if (!g2.inUse) { m = g2; break; }
  if (!m) {
    m = { inUse: false, mesh: new THREE.Mesh(glowGeo, glowMat) };
    m.mesh.position.z = 14; m.mesh.matrixAutoUpdate = false; // A10 9 周目: 行列は凍結 — 光っている間だけ updateMatrix
    m.mesh.renderOrder = 5;
    scene.add(m.mesh);
    glowPool.push(m);
  }
  m.inUse = true; m.mesh.visible = true;
  return m.mesh;
}

function syncCandies(dt) {
  for (const p of pool) p.inUse = false;
  // 光のふちも毎フレーム使い直す。戻さないと同じ組が盤に張り付く (点検の白い面)。
  for (const g2 of glowPool) g2.inUse = false;
  // 落ちの演出 (0.2 秒): 動いたお菓子は元の位置からなめらかに
  const R = S.res;
  // A10 2 周目 (軽さ): 落ちの地図は 'fall' に入った時に 1 回だけ (鍵は 列 × TOTAL + 段)。
  const fallMap = (R && R.mode === 'fall') ? R.fallMap : null;
  // 決まったお菓子 (段 0..11)
  for (let r = 0; r < ROWS; r++) {
    const row = S.grid[r];
    for (let c = 0; c < COLS; c++) {
      const v = row[c];
      if (!v) continue;
      const o = acquire(v);
      // A10 2 周目 (軽さ): 位置は cellCenter の object を作らず直接計算する。
      const px = BOARD_X + (c + 0.5) * CELL;
      let y = BOARD_Y + (11 - r + 0.5) * CELL;
      if (fallMap) {
        const mv = fallMap.get(c * TOTAL + r);
        if (mv) {
          const y0 = BOARD_Y + (11 - mv.from + 0.5) * CELL;
          // 落ちのはずみ (movefx): 近い物から先に動き出し、TIMING.FALL でみんな同時に着く。
          // 距離は落ちたマス数 (from - to・正) — 前の版は負の値の為、はずみも伸びもつかないかった (回 60)。
          // 種 (7 周目): 出発時刻の 1 個ずつのばらつきは fallScale と同じ種 (動きと伸びがずれない)。
          const d = mv.from - mv.to;
          y = y0 + (y - y0) * mfx.fallK(R.t, d, TIMING.FALL, mv.x * TOTAL + mv.from);
          const fsc = mfx.fallScale(R.t, d, TIMING.FALL, mv.x * TOTAL + mv.from); o.scale.set(fsc.sx, fsc.sy, 1); o.updateMatrix(); // 動いている間だけ縦に伸びる + 1 個ずつのばらつき (5 周目)
        }
      }
      // A10 3 周目 (軽さ): 行列は凍結 — 変わったらだけ書いて updateMatrix 1 回。
      if (o.position.x !== px || o.position.y !== y) { o.position.set(px, y, 6); o.updateMatrix(); }
    }
  }
  // 光る (0.3 秒・1 回だけ脈動) と 箱へ飛ぶ (0.1 秒)
  if (R) {
    if (R.mode === 'glow') {
      const k = Math.sin(Math.PI * Math.min(R.t / TIMING.GLOW, 1));
      glowMat.color.setHex(R.chain >= 3 ? 0xffd27a : 0xffffff); glowMat.opacity = 0.75 * k; // A10 7 周目: 使い回しの材質は 1 コマ 1 回だけ書く (3 れんさ以上は金の光 A09)
      for (const it of R.items) {
        const m = glowBox();
        // A10 2 周目 (軽さ): 位置は直接計算 (毎コマの object 作りを止める)。
        m.position.set(BOARD_X + (it.x + 0.5) * CELL, BOARD_Y + (11 - it.y + 0.5) * CELL, 14);
        const s = 1 + 0.1 * k;
        m.scale.set(s, s, 1); m.updateMatrix(); // A10 9 周目: 動いた時だけ行列を書く (凍結の内)
      }
    }
  }
  // 落ちている組 (段 12・13 にいても描く・なめらかに: 横と回りは 0.06 秒でつなぎ、着くときつぶれる)
  if (S.pair) {
    const { a, b, yF, turn } = S.pair;
    // 落ちている間の伸び (表示だけ): 速く落ちるほど縦に少し伸びる。logic と時間は変えない。
    const fs = yF > S.pair.landY ? (S.soft ? Math.max(SOFT_SPEED, speed()) : speed()) : 0;
    mfx.update(dt, S.pair.x, turn, fs);
    const v = mfx.visual();
    const ax = BOARD_X + (v.x + 0.5) * CELL;
    const ay = BOARD_Y + (11 - (yF + v.kick) + 0.5) * CELL + v.dy * CELL; // つぶれの底 anchoring (5 周目・したは床に付いたまま)
    const rad = v.angle * Math.PI / 180;
    const oa = acquire(a);
    oa.position.set(ax, ay, 6);
    const ob = acquire(b);
    ob.position.set(ax + Math.cos(rad) * CELL, ay + Math.sin(rad) * CELL, 6);
    oa.rotation.z = v.tilt * Math.PI / 180; ob.rotation.z = v.tiltB * Math.PI / 180; // 軸はすべりの傾き・相方は回り中の傾き (表示だけ)
    oa.scale.set(v.sx, v.sy, 1); ob.scale.set(v.sx, v.sy, 1); oa.updateMatrix(); ob.updateMatrix(); // 組は毎コマ動く (A10 3 周目)
  }
  for (const p of pool) if (!p.inUse) p.obj.visible = false;
  for (const g2 of glowPool) if (!g2.inUse) g2.mesh.visible = false;
  // 矢印と列の光 (RULES 2: 落ちている組と重ならない列の上)。
  let hintCol = null;
  if (S.phase === 'play' && S.pair && S.pairCount === 1 && S.hintCols.length)
    hintCol = S.hintCols.find(c => c !== S.pair.x);
  hint.update(dt, hintCol);
}

// ---- HUD (HTML) ----
const el = id => document.getElementById(id);
const hud = el('hud'), titleEl = el('title'), overEl = el('over');
// れんさの強さの演出 (RULES 9) は fx.js (絵だけ・logic は触らない)。
const fx = createFx({ scene, camera, frame, chainEl: el('chain-text'), cellCenter, boardX: BOARD_X, boardY: BOARD_Y, boardW: BOARD_W, boardH: BOARD_H });
const snd = createSound(); // 音 (RULES 9): WebAudio の 9 種類。M で消せる。
const mfx = createMoveFx(); // なめらかさ (RULES 9): 横・回り 0.06 秒・着くつぶれ・落ちのはずみ。
const boxCells = [], pipDots = [], nextChips = []; // 左の箱の 24 マス・右の点・つぎ 2 行のかたち
{
  const bg = el('box-grid');
  for (let i = 0; i < 24; i++) { const d = document.createElement('div'); d.className = 'box-cell'; bg.appendChild(d); boxCells.push(d); }
  const pips = document.createElement('div');
  pips.id = 'box-pips';
  for (let i = 0; i < 24; i++) { const d = document.createElement('div'); d.className = 'pip'; pips.appendChild(d); pipDots.push(d); }
  // 点の上の小さい字 (A08: 点が「いまの箱の入り」だと一目で分かる)。
  const plab = document.createElement('div');
  plab.id = 'pip-label';
  plab.textContent = 'いまの箱の入り';
  const nl = el('next-list');
  nl.parentNode.insertBefore(plab, nl.nextSibling);
  nl.parentNode.insertBefore(pips, plab.nextSibling);
  // A10 3 周目 (軽さ): つぎ 2 行はここで 1 回だけ作る。syncHud は色と名前だけ替える。
  for (let i = 0; i < 2; i++) {
    const row = document.createElement('div'); row.className = 'next-row';
    const lab = document.createElement('span'); lab.className = 'next-label'; lab.textContent = i ? 'そのつぎ' : 'つぎ';
    const c0 = chip(1), c1 = chip(1), pair = document.createElement('span');
    pair.className = 'next-pair'; pair.appendChild(c0); pair.appendChild(c1);
    row.appendChild(lab); row.appendChild(pair); nl.appendChild(row); nextChips.push(c0, c1);
  }
}
// 箱づめの絵 (RULES 5・9): 消えたお菓子が 1 つずつ仕切りへ入り、24 個でふた・リボン・左へすべり。
const boxfx = createBoxFx({ stage: el('stage'), hud: el('hud'), wrap: el('box-wrap'), lid: el('box-lid'), ribbon: el('box-ribbon'), cells: boxCells, grid: el('box-grid'), cellCenter });
function chip(kind) { // A08 4 周目: お菓子のかたち (色面でなく) — 形と色で一目で分かる
  const d = document.createElement('div'), s = document.createElement('div');
  d.className = 'next-chip'; s.className = `shape k${kind}`;
  d.appendChild(s); d.title = KIND_NAME[kind];
  return d;
}
function chipColor(d, kind) { // A10 3 周目: かたちと名前だけ替える (枠は使い回す)
  if (d.dataset.k === String(kind)) return; d.dataset.k = kind; d.firstChild.className = `shape k${kind}`; d.title = KIND_NAME[kind]; popNum(d); // A08 7 周目: 組が 変わった札だけ はじける (同じ組の再同期では 動かない)
}
// A08 7 周目: 数は 変わった時だけ 書いて 1 回 はじける (popNum は screens.js) — 目が変わりに向く (札の字は 壊さない)。
function setNum(id, v) { const e = el(id); if (e.textContent !== String(v)) { e.textContent = String(v); popNum(e); } }
function syncHud() {
  setNum('score', S.score); setNum('best', S.best); setNum('box-count-num', S.boxes); // 数は大きい字の span (A08 3 周目)・7 周目で 変わったら はじける
  el('speed-line').textContent = `落ちる速さ: ${speed().toFixed(1)} マス/秒 (箱 ${S.boxes})`; // 点検が写真から読めるように、箱が変わったそのフレームでも出す。
  // 式も写真から確かめられるように (RULES 3: 1.4 + 1.2 × 箱)。
  el('speed-formula').textContent = `式: 1.4 + 1.2 × ${S.boxes} = ${speed().toFixed(1)}`;
  el('packed-line').textContent = `つめた: ${S.packed} (24 で 1 箱)`; // つめた数は monotonic (左の箱は 24 で wrap する為)
  // RULES 7: 左の箱の入りは boxfx が届いた順に描く (種類のかたち)。右の点はここでの更新。
  const n = S.packed % 24;
  for (let i = 0; i < 24; i++) pipDots[i].className = i < n ? 'pip on' : 'pip';
  chipColor(nextChips[0], S.next[0][0]); chipColor(nextChips[1], S.next[0][1]); chipColor(nextChips[2], S.next[1][0]); chipColor(nextChips[3], S.next[1][1]);
  const ct = el('chain-text'); ct.classList.remove('yield'); ct.textContent = S.chain >= 2 ? `${S.chain} れんさ` : ''; // A08 6 周目: 次のれんさの字はまた現れる (spawnPair が付けた yield を外す)
}

// ---- 組を出す (RULES 2 の式は board.js の randPair / kindsFor) ----
function spawnPair(a, b) {
  const cells = dropPair(S.grid, [[EXIT_X, EXIT_Y], [EXIT_X, EXIT_Y + 1]]);
  S.pair = { a, b, x: EXIT_X, yF: EXIT_Y, turn: 0, landY: cells[0][1], landed: false };
  mfx.newPair(EXIT_X, 0);
  S.pairCount++;
  S.lockT = 0;
  S.hintCols = S.pairCount === 1 ? hintColumns(S.grid, a, b) : [];
  el('chain-text').classList.add('yield'); // A08 6 周目: れんさの字は落ちる組に退く (RULES 7: お菓子に重ねない)
}

// 決まる (RULES 3): 2 個は別々に落ちる (lockPair)。消え・れんさ (RULES 4) の後、次の組。
function lockNow() {
  const p = S.pair;
  const yi = Math.round(p.yF);
  const cells = pairCells(p.x, yi, p.turn);
  lockPair(S.grid, cells, [p.a, p.b]);
  S.pair = null;
  S.placed++;
  S.lockT = 0;
  // 表示されていた「つぎ」そのものを出す (消し・れんさの終わりで出す)。
  const nxt = S.next[0];
  S.next = [S.next[1], randPair(S.pairCount + 3, S.boxes)];
  S.pending = nxt;
  startResolve();
}

// ---- 消える・れんさ (RULES 4・5) ----
// 光る 0.3 秒 → 箱へ飛ぶ 0.1 秒 → 落ちる 0.2 秒。終わってから 0.15 秒で次の組。
function startResolve() {
  const groups = findGroups(S.grid);
  if (groups.length) beginGlow(groups, 1);
  else finishResolve();
}

function beginGlow(groups, chain) {
  const items = [];
  let count = 0;
  for (const gr of groups) {
    count += gr.cells.length;
    for (const [x, y] of gr.cells) items.push({ x, y, kind: gr.kind });
  }
  snd.chain(chain); // 消える: れんさが進むほど高く豊かに (RULES 9)
  S.res = { chain, count, items, mode: 'glow', t: 0, moves: [] };
}

function updateResolve(dt) {
  const R = S.res;
  R.t += dt;
  if (R.mode === 'glow') {
    if (R.t >= TIMING.GLOW) {
      for (const it of R.items) S.grid[it.y][it.x] = 0;
      R.mode = 'fly'; R.t = 0;
      boxfx.startFly(R.items, S.packed, R.chain); // 1 つずつ箱へ (RULES 5・9・3 れんさは金の光)
    }
  } else if (R.mode === 'fly') {
    if (R.t >= TIMING.FLY) {
      R.moves = applyGravityRec(S.grid);
      // A10 2 周目 (軽さ): 落ちの地図をここで 1 回だけ作る (syncCandies は毎コマ使う)。
      R.fallMap = new Map();
      for (const mv of R.moves) R.fallMap.set(mv.x * TOTAL + mv.to, mv);
      // RULES 5: 点 = 消えた数 × 10 × 倍率。消えたお菓子は箱に入る (24 個で 1 箱)。
      S.score += scoreFor(R.count, R.chain);
      const wasBoxes = S.boxes;
      S.packed += R.count;
      S.boxes = boxesFor(S.packed);
      snd.boxIf(S.boxes); // 箱の完成: 明るい 4 音 (RULES 9)
      if (S.boxes > wasBoxes) boxfx.complete(S.boxes * 24); // ふた・リボン・左へすべり (遊びは止めない)
      S.chain = R.chain;
      if (R.chain > S.maxChain) S.maxChain = R.chain;
      syncHud(); fx.chainBurst(R.chain, R.items, R.moves); // れんさの強さの演出と落ちの着く粉の予約 (RULES 9・回 60)
      R.mode = 'fall'; R.t = 0;
    }
  } else if (R.mode === 'fall') {
    if (R.t >= TIMING.FALL) {
      const nextChain = R.chain + 1;
      S.res = null;
      const groups = findGroups(S.grid);
      if (groups.length) beginGlow(groups, nextChain);
      else finishResolve();
    }
  }
}

function finishResolve() {
  // RULES 4.5: 段 12・13 に残ったお菓子を取りのぞく。
  for (let r = ROWS; r < TOTAL; r++)
    for (let c = 0; c < COLS; c++) S.grid[r][c] = 0;
  S.waitT = TIMING.NEXT; // 決まってから次の組が出るまで 0.15 秒
}

function beginPlay(grid, pairAB, next) {
  S.grid = grid;
  S.score = 0; S.chain = 0; S.maxChain = 0; S.packed = 0; S.boxes = 0;
  S.placed = 0; S.time = 0; S.pairCount = 0;
  S.res = null; S.waitT = 0; S.pending = null;
  S.next = next;
  S.phase = 'play';
  titleEl.classList.add('hidden');
  overEl.classList.add('hidden');
  hud.classList.remove('hidden');
  el('chain-text').textContent = ''; fx.reset(); boxfx.reset(); overfx.reset();
  trySpawnPair(pairAB[0], pairAB[1]);
  syncHud();
}

// ---- 終わり (RULES 6): 出口がふさがったら終わり。点・箱・時間は 0 に戻る。 ----
function endGame() {
  S.phase = 'over'; fx.release(); boxfx.reset(); snd.over(); // 終わり: 下がる 3 音 (RULES 9)・橙色のといは回 66 (0.6 秒でしんで去る)
  S.pair = null; S.pending = null; S.res = null; S.waitT = 0; S.soft = false; S.dasDir = 0;
  const prevBest = S.best;
  if (S.score > prevBest) {
    S.best = S.score;
    try { localStorage.setItem('okashi-best', String(S.best)); } catch { /* 消えてもよい */ }
  }
  renderOverBoxes(el('over-boxrow'), S.boxes); // 完成した箱を並べる (RULES 6)
  el('over-record').classList.toggle('hidden', !(S.score > prevBest)); // 新記録の札 (A07)
  countUp(el('over-score'), S.score); // てんは 0 から数え上げる (カードが見えてから。A07 4 周目)
  el('over-boxes').textContent = String(S.boxes);
  el('over-chain').textContent = String(S.maxChain);
  el('over-best').textContent = String(S.best);
  hud.classList.add('hidden');
  // 終わりカードは灰色がかり (0.8 秒) のあとに出す (tick)。画面は暗くしない。
  overfx.start();
}

// 組を出す (RULES 6: 出す時に出口がふさがっていたら終わり)。
function trySpawnPair(a, b) {
  if (exitBlocked(S.grid)) { endGame(); return; }
  spawnPair(a, b);
}

function startGame(id) {
  let st = id != null ? STARTS.find(s => s.id === id) : null;
  if (!st) st = STARTS[Math.floor(Math.random() * STARTS.length)];
  // starts の rows は下の 4 段 (RULES 2)。下に配置する。
  beginPlay(gridFromBottom(st.rows), st.pair, [randPair(2, 0), randPair(3, 0)]);
}

// ---- 動かす・回す (RULES 3) ----
function doShift(dir) {
  if (S.phase !== 'play' || !S.pair) return;
  const p = S.pair;
  const r = tryShift(S.grid, p.x, Math.round(p.yF), p.turn, dir);
  if (r) { p.x = r.x; snd.move(); } // 動かす: 木をたたく音 (RULES 9)
}
function doRotate(dir) {
  if (S.phase !== 'play' || !S.pair) return;
  const p = S.pair;
  const yi = Math.round(p.yF);
  const r = tryRotate(S.grid, p.x, yi, p.turn, dir);
  if (!r) return;
  p.x = r.x; p.turn = r.turn; snd.move(); // 回す: 同じく木をたたく音
  if (r.kicked) { mfx.kick(p.yF - r.y); p.yF = r.y; } // ずらして回った時だけ位置を変える (表示は 0.06 秒でつなぐ)
}

// ---- 更新 ----
function update(dt) {
  if (S.phase !== 'play') return;
  S.time += dt;
  if (!S.pair) {
    // 消えている・落ちている・次の組を待っている (RULES 4: 次の組は出さない)
    if (S.res) updateResolve(dt);
    else if (S.waitT > 0) {
      S.waitT -= dt;
      if (S.waitT <= 0) { S.waitT = 0; trySpawnPair(S.pending[0], S.pending[1]); }
    }
    return;
  }
  // 左右の押し続け (RULES 3: 0.2 秒後から 0.06 秒ごとに 1 マス)
  if (S.dasDir !== 0) {
    S.dasT += dt;
    if (S.dasT >= DAS_DELAY) {
      S.dasAcc += dt;
      while (S.dasAcc >= DAS_RATE) { S.dasAcc -= DAS_RATE; doShift(S.dasDir); }
    }
  }
  const p = S.pair;
  const yi = Math.round(p.yF);
  // 今の位置から着く段を求める (横に動いたり回した後に作り直す)
  const landY = landRow(S.grid, p.x, yi, p.turn); // A10 7 周目 (軽さ): 配列なし (dropPair と同じ答え)
  p.landY = landY;
  const fall = S.soft ? Math.max(SOFT_SPEED, speed()) : speed();
  if (p.yF > landY) {
    p.yF = Math.max(landY, p.yF - fall * dt);
    p.landed = false;
  } else {
    p.yF = landY;
    if (!p.landed) { p.landed = true; snd.land(); mfx.land(); fx.landPuff(BOARD_X + (p.x + 0.5) * CELL, BOARD_Y + (12 - yi + (p.turn === 2 ? 1 : 0)) * CELL, S.soft ? 1 : 0.5); } // 着く: 低い「とん」とつぶれと很小的な粉 (RULES 9・回 60)
    if (S.soft) { lockNow(); return; } // ↓ 押したまま着いたら、すぐ決まる
    // 着いている時間の合計 0.3 秒で決まる (横に動いても合計は 0 に戻さない)
    S.lockT += dt;
    if (S.lockT >= LOCK_TIME) lockNow();
  }
}

// ---- 点検用の口 (RULES 11) ----
function getState() {
  return {
    version: 'f113',
    phase: S.phase,
    busy: S.phase === 'play' && (!S.pair || S.res !== null || S.waitT > 0),
    rows: rowsFromGrid(S.grid),
    pair: S.pair ? {
      a: S.pair.a, b: S.pair.b, x: S.pair.x,
      y: Math.round(S.pair.yF), yf: S.pair.yF, turn: S.pair.turn,
    } : null,
    next: S.next.map(p => p.slice()),
    score: S.score, best: S.best, chain: S.chain, maxChain: S.maxChain,
    packed: S.packed, boxes: S.boxes, kinds: kindsFor(S.boxes),
    speed: speed(), placed: S.placed, time: S.time,
    // 今かかっている速さ (↓ 押している間は 33)。点検は state から写真の測り方と比べる。
    fallSpeed: S.pair ? (S.soft ? Math.max(SOFT_SPEED, speed()) : speed()) : null,
    soft: S.soft, // ↓ を押し続けている (点検が測り窓から ↓ を切り分けられる為)
    board: { x: BOARD_X, y: BOARD_Y, cell: CELL },
  };
}
const debug = {
  start(id) { startGame(id); },
  set({ rows, pair, next }) {
    const r12 = [];
    for (let i = 0; i < ROWS; i++) r12.push(rows && rows[i] ? rows[i] : '.......');
    beginPlay(gridFromRows(r12), pair || [1, 1],
      next && next.length === 2 ? next.map(p => p.slice()) : [randPair(2, 0), randPair(3, 0)]);
  },
};
window.__game = { getState, debug };

// ---- 入力 (RULES 3: ← → ↑ X Z ↓、P で休む) ----
function onEnter() {
  // 題でも終わりでも、Enter ですぐもう一度 (RULES 3・6)。
  if (S.phase === 'title' || S.phase === 'over') startGame(null);
}
function togglePause() {
  if (S.phase === 'play') {
    S.phase = 'paused';
    S.soft = false; S.dasDir = 0;
    el('chain-text').classList.remove('yield'); el('chain-text').textContent = 'きゅうけい中 (Pでもどる)'; fx.reset(); // A08 6 周目: 休みの字も yield の外
  } else if (S.phase === 'paused') {
    S.phase = 'play';
    syncHud();
  }
}
window.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); onEnter(); return; }
  if (e.key === 'p' || e.key === 'P') { e.preventDefault(); togglePause(); return; }
  if (S.phase !== 'play' || !S.pair) return;
  switch (e.key) {
    case 'ArrowLeft':
    case 'ArrowRight': {
      e.preventDefault();
      if (e.repeat) break;
      const dir = e.key === 'ArrowLeft' ? -1 : 1;
      doShift(dir);
      S.dasDir = dir; S.dasT = 0; S.dasAcc = 0;
      break;
    }
    case 'ArrowUp': case 'x': case 'X':
      e.preventDefault();
      if (!e.repeat) doRotate(1); // 右回り: 上 → 右 → 下 → 左
      break;
    case 'z': case 'Z':
      e.preventDefault();
      if (!e.repeat) doRotate(-1); // 左回り
      break;
    case 'ArrowDown':
      e.preventDefault();
      S.soft = true;
      break;
  }
});
window.addEventListener('keyup', e => {
  if (e.key === 'ArrowLeft' && S.dasDir === -1) S.dasDir = 0;
  if (e.key === 'ArrowRight' && S.dasDir === 1) S.dasDir = 0;
  if (e.key === 'ArrowDown') S.soft = false;
});
el('start-btn').addEventListener('click', onEnter);
el('retry-btn').addEventListener('click', onEnter);

// ---- 画面を縮める (RULES 7) ----
const stage = el('stage');
function resize() {
  // RULES 7: 1 マス 48〜52 px。縮めるだけ (大きくすると速さの見かけが狂う)。
  const s = Math.min(1, window.innerWidth / W, window.innerHeight / H);
  stage.style.transform = `translate(-50%, -50%) scale(${s})`;
}
window.addEventListener('resize', resize);
resize();

// ---- main ループ ----
let last = performance.now();
function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  update(dt);
  if (S.phase === 'play') { fx.update(dt, S.grid); boxfx.update(dt); snd.stackTick(dt, S.grid); } // 演出と積み上がりの音は遊んでいる間だけ
  else if (S.phase === 'over') { fx.update(dt, null); if (overfx.update(dt)) overEl.classList.remove('hidden'); } // とい (回 66) + 灰色がかり終わりで終わりカード
  syncCandies(S.phase === 'play' ? dt : 0);
  titlePile.setVisible(S.phase === 'title');
  if (S.phase === 'title') titlePile.update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);