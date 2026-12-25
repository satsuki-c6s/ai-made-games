// おかしの箱づめ日和 — 盤の計算 (RULES 10)。画面の物を使わない。node でも試せる。
// grid: 14 行 × 7 列。g[段][列]。段 0 が一番下 … 段 11 が盤の上。段 12・13 は見えない段。
// (前の回は「段」と「grid の index」を混同して、消える・決まる段がずれるバグがあった。
//  この file では段 = index で統一する。)

export const COLS = 7;
export const ROWS = 12;          // 段 0..11
export const HIDDEN = 2;         // 見えない段 12, 13
export const TOTAL = ROWS + HIDDEN; // 14
export const EXIT_X = 3;         // 出口 = 列 3
export const EXIT_Y = 11;        // 段 11

// turn: 0=上 1=右 2=下 3=左 (段は上が大きい)
export const OFFSETS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

export function emptyGrid() {
  return Array.from({ length: TOTAL }, () => Array(COLS).fill(0));
}

// rows: 12 個の文字列、上の段 (段11) が先、1 行 7 字 ('.'=空, '1'..'5')
export function gridFromRows(rows) {
  const g = emptyGrid();
  for (let i = 0; i < ROWS; i++) {
    const s = rows[i] || '';
    const row = ROWS - 1 - i; // 段 11..0
    for (let c = 0; c < COLS; c++) {
      const ch = s.charCodeAt(c);
      g[row][c] = (ch >= 49 && ch <= 53) ? ch - 48 : 0;
    }
  }
  return g;
}

// starts.json 用: 下の 4 段 (rows[0]=段3 が先・1 行 7 字) を下に配置
export function gridFromBottom(rows4) {
  const g = emptyGrid();
  const n = rows4.length;
  for (let i = 0; i < n; i++) {
    const s = rows4[i] || '';
    const row = n - 1 - i; // 段 3,2,1,0
    for (let c = 0; c < COLS; c++) {
      const ch = s.charCodeAt(c);
      g[row][c] = (ch >= 49 && ch <= 53) ? ch - 48 : 0;
    }
  }
  return g;
}

export function rowsFromGrid(g) {
  const out = [];
  for (let r = ROWS - 1; r >= 0; r--) {
    out.push(g[r].map(v => (v ? String(v) : '.')).join(''));
  }
  return out;
}

export function inBounds(x, y) { return x >= 0 && x < COLS && y >= 0 && y < TOTAL; }

// 軸 (x,y) と turn から 2 個のマス [(軸),(相方)]
export function pairCells(x, y, turn) {
  const [dx, dy] = OFFSETS[turn];
  return [[x, y], [x + dx, y + dy]];
}

export function canPlace(g, cells) {
  return cells.every(([x, y]) => inBounds(x, y) && g[y][x] === 0);
}

// 組をそのまま下へ。進めなくなったら止まった位置のマス群を返す。
export function dropPair(g, cells) {
  let cur = cells.map(c => c.slice());
  for (;;) {
    const ok = cur.every(([x, y]) => y > 0 && g[y - 1][x] === 0);
    if (!ok) break;
    cur = cur.map(([x, y]) => [x, y - 1]);
  }
  return cur;
}

// A10 7 周目 (軽さ): 軸が着く段を 配列なし で求める。dropPair(g, pairCells(x, y, turn))[0][1]
// と 同じ答え (組は一緒に落ち、どちらか一方でも下へ行けなくな所で止まる)。main.js の
// update は 毎コマこれを要る — 前の dropPair は 毎コマ 数十の小さい配列と
// クロージャを作っていた (長く遊んだ後の ごみ = 重さ の元)。答えは 同じ物を使う。
export function landRow(g, x, y, turn) {
  const [dx, dy] = OFFSETS[turn];
  let yy = y;
  for (;;) {
    if (!(yy > 0 && g[yy - 1][x] === 0)) break;
    const py = yy + dy;
    if (!(py > 0 && g[py - 1][x + dx] === 0)) break;
    yy--;
  }
  return yy;
}

// 左右に 1 マス (RULES 3)。行けなければ null。
export function tryShift(g, x, y, turn, dx) {
  const nx = x + dx;
  if (!canPlace(g, pairCells(nx, y, turn))) return null;
  return { x: nx, y, turn, kicked: false };
}

// 回す (RULES 3)。dir = +1 で右回り (上→右→下→左)、-1 で左回り。
// 相方の行き先がふさがっていたら軸を反対の側へ 1 マスずらして回す。
// それでもふさがっていたら回らない (null)。
export function tryRotate(g, x, y, turn, dir) {
  const nt = (turn + dir + 4) % 4;
  const [dx, dy] = OFFSETS[nt];
  if (canPlace(g, [[x, y], [x + dx, y + dy]])) return { x, y, turn: nt, kicked: false };
  const kx = x - dx, ky = y - dy; // 軸を相方の反対の側へ 1 マス
  if (canPlace(g, [[kx, ky], [kx + dx, ky + dy]])) return { x: kx, y: ky, turn: nt, kicked: true };
  return null;
}

// kinds = [軸の種類, 相方の種類]。2 個は別々にそれぞれの列の下まで落ち、
// 下の個から順に決める (RULES 3)。同じ列でも上の個は下の個に載って決まる。
// 決まった後のマス [[軸],[相方]] を返す。
export function lockPair(g, cells, kinds) {
  const order = cells[0][1] <= cells[1][1] ? [0, 1] : [1, 0];
  const settled = [null, null];
  for (const i of order) {
    let [x, y] = cells[i];
    while (y > 0 && g[y - 1][x] === 0) y--;
    g[y][x] = kinds[i];
    settled[i] = [x, y];
  }
  return settled;
}

// 段 0..11 で上下左右に 4 つ以上つながった所を全部 (全部同時に消す)
export function findGroups(g) {
  const seen = Array.from({ length: TOTAL }, () => Array(COLS).fill(false));
  const groups = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const v = g[r][c];
      if (!v || seen[r][c]) continue;
      const stack = [[r, c]];
      seen[r][c] = true;
      const cells = [];
      while (stack.length) {
        const [rr, cc] = stack.pop();
        cells.push([cc, rr]);
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nr = rr + dr, nc = cc + dc;
          if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS &&
              !seen[nr][nc] && g[nr][nc] === v) {
            seen[nr][nc] = true;
            stack.push([nr, nc]);
          }
        }
      }
      if (cells.length >= 4) groups.push({ kind: v, cells });
    }
  }
  return groups;
}

// 上のお菓子を下まで落とす (RULES 4.2)。動いた所を { x, from, to, kind } で記録して返す。
export function applyGravityRec(g) {
  const moves = [];
  for (let c = 0; c < COLS; c++) {
    let write = 0;
    for (let r = 0; r < TOTAL; r++) {
      const v = g[r][c];
      if (!v) continue;
      g[r][c] = 0;
      g[write][c] = v;
      if (write !== r) moves.push({ x: c, from: r, to: write, kind: v });
      write++;
    }
  }
  return moves;
}

// n 回目の消しの倍率 = n × (n + 1) ÷ 2 (RULES 5)
export function chainMult(n) { return (n * (n + 1)) / 2; }

// RULES 5: 1 回の点 = 消えた数 × 10 × 倍率 (n れんさ目の倍率)。
export function scoreFor(count, chain) { return count * 10 * chainMult(chain); }

// RULES 5: 24 個で箱が 1 つ完成。余りは次の箱に入る。
export const BOX_SIZE = 24;
export function boxesFor(packed) { return Math.floor(packed / BOX_SIZE); }

// RULES 4: 1 回の時間は 0.6 秒 — 光る 0.3 → 箱へ飛ぶ 0.1 → 落ちる 0.2。
// 決まってから次の組が出るまで 0.15 秒 (れんさの時は、終わってから 0.15 秒)。
export const TIMING = { GLOW: 0.3, FLY: 0.1, FALL: 0.2, NEXT: 0.15 };

// 1 回の消し (RULES 4.1・4.2): 4 つ以上つながった所を全部同時に消し、落とす。
// 同時に 2 組でも 1 回 (1 つの steps)。
// 返り値 { cells, count, moves }。消える所がなければ null。
export function clearOnce(g) {
  const groups = findGroups(g);
  if (!groups.length) return null;
  const cells = [];
  let count = 0;
  for (const gr of groups) {
    count += gr.cells.length;
    for (const [x, y] of gr.cells) { g[y][x] = 0; cells.push([x, y]); }
  }
  const moves = applyGravityRec(g);
  return { cells, count, moves };
}

// 消える所が無くなるまで { 全部同時に消す → 落とす } を繰り返す。
// steps: 各消しの { chains, count, cells, moves }。段12・13 の残りは最後に取りのぞく (RULES 4.5)。
export function resolve(g) {
  const steps = [];
  let chains = 0, score = 0, cleared = 0;
  for (;;) {
    const res = clearOnce(g);
    if (!res) break;
    chains++;
    score += scoreFor(res.count, chains);
    cleared += res.count;
    steps.push({ chains, count: res.count, cells: res.cells, moves: res.moves });
  }
  // 段 12・13 の取りのぞき
  let trimmed = 0;
  for (let r = ROWS; r < TOTAL; r++) {
    for (let c = 0; c < COLS; c++) {
      if (g[r][c]) { trimmed++; g[r][c] = 0; }
    }
  }
  return { chains, score, cleared, steps, trimmed };
}

// RULES 1・2: 種類のとび出し口。始めは 1〜4 の 4 種類。箱が 3 つ完成したら 5 も出る。
export function kindsFor(boxes) { return boxes >= 3 ? 5 : 4; }

// RULES 2: 2〜6 組目は 1〜3 の 3 種類だけ。7 組目からは出てよい種類の全部。
// pairNum = 何組目か (今から引く組の番号)。boxes = 完成した箱の数。
// rnd はテストのために外から渡せる (決め打ちの列も試せる)。
export function randKind(pairNum, boxes, rnd = Math.random) {
  const n = kindsFor(boxes);
  const allowed = pairNum >= 7
    ? Array.from({ length: n }, (_, i) => i + 1)
    : [1, 2, 3];
  return allowed[Math.floor(rnd() * allowed.length)];
}
export function randPair(pairNum, boxes, rnd = Math.random) {
  return [randKind(pairNum, boxes, rnd), randKind(pairNum, boxes, rnd)];
}

// RULES 3: 落ちる速さ = 1 秒に (1.4 + 1.2 × 完成した箱の数) マス。
export const SPEED_BASE = 1.4, SPEED_PER_BOX = 1.2;
export function speedFor(boxes) { return SPEED_BASE + SPEED_PER_BOX * boxes; }

// RULES 6: 負けの検査。次の組を出す時に出口 (列 3・段 11) にお菓子が有ったら終わり。
export function exitBlocked(g) { return g[EXIT_Y][EXIT_X] !== 0; }

// 回さない置き方: 軸を列 col・段11、相方を段12 に置いて落とす。
// 消えてれんさした回数を返す (盤は変えない)。
export function simulateColumn(g, a, b, col) {
  const g2 = g.map(row => row.slice());
  const cells = dropPair(g2, [[col, EXIT_Y], [col, EXIT_Y + 1]]);
  lockPair(g2, cells, [a, b]);
  return resolve(g2).chains;
}

// 3 れんさ以上になる列全部 (RULES 2 の矢印用)
export function hintColumns(g, a, b) {
  const out = [];
  for (let c = 0; c < COLS; c++) {
    if (simulateColumn(g, a, b, c) >= 3) out.push(c);
  }
  return out;
}