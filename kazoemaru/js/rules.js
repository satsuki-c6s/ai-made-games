// rules.js - 「かぞえ丸と五つの塔」の純粋な計算。
// three.js / DOM / 時計 / Math.random を使わない。node でそのまま動く。
// 画面 (main.js) と simulate はこの同じ関数を使う。

// kind: 'enemy' | 'gold' | 'mul' | 'minus' | 'div' | 'boss'

export function createRun(stage) {
  return {
    stage,
    power: stage.start,   // かぞえ丸の今の数
    towerIndex: 0,        // 今いる塔 (0 から)
    done: new Set(),      // 入った部屋の id
    result: null,         // 'win' | 'lose' | null
    reason: null,         // 'boss' | 'enemy' | 'trap' | null
    steps: 0,             // 入った部屋の数 (負けた部屋も数える)
    trace: [],            // 入るたびの、入った後の数の配列 (負けた部屋分は入れない)
  };
}

// 星の決まり: 1 回目で勝つと 3・2 回目で 2・それより後は 1。
// (挑戦回数は 1 から。変な入力でも 1〜3 の星を返す。)
export function starsForAttempt(attempt) {
  const a = Math.max(1, Math.floor(attempt) || 1);
  return a === 1 ? 3 : a === 2 ? 2 : 1;
}

// I04 4周目: 流れの論理 (どの面から始めるか・勝ちの後はどこへ・全部おわりの
// 合計の星) も 純関数として ここに置く。main.js と check.js が 同じ関数を 使う
// (勝ち負けと数の計算と同じ 決まり)。stages は面のデータの配列 (id は 1 から)。

// まだ勝っていない一番前の面の index (stars が 0 か 無い面)。全部勝っていたら
// 0 (面 1 から)。stages が空なら -1。
export function firstUnplayedIndex(stages, stars) {
  if (!Array.isArray(stages) || stages.length === 0) return -1;
  for (let i = 0; i < stages.length; i++) {
    const st = Array.isArray(stars) ? stars[stages[i].id - 1] : 0;
    if (!st) return i;
  }
  return 0;
}

// 勝ちの後の次の面の index。最後の面の時は -1 (その後はおわりの がめん)。
export function nextStageIndex(stages, idx) {
  if (!Array.isArray(stages)) return -1;
  return idx + 1 < stages.length ? idx + 1 : -1;
}

// 全部おわりの合計の星: { total, max } (max = 面の数 × 1面あたりの星)。
// おかしな値 (正の整数では無い物・負の数) は 0 として 数える。
export function allClearTotal(stars, perStage = 3) {
  const n = Array.isArray(stars) ? stars.length : 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const s = stars[i];
    total += Number.isInteger(s) && s > 0 ? s : 0;
  }
  return { total, max: n * perStage };
}

// id から { room, tower, floor } を探す。無ければ null。tower/floor は 0 から。
export function findRoom(stage, id) {
  for (let t = 0; t < stage.towers.length; t++) {
    const rooms = stage.towers[t].rooms;
    for (let f = 0; f < rooms.length; f++) {
      if (rooms[f].id === id) return { room: rooms[f], tower: t, floor: f };
    }
  }
  return null;
}

export function currentTower(run) {
  return run.stage.towers[run.towerIndex];
}

// 今クリックで入れる部屋 (今の塔で、まだ入っていない物)。結果が決まっていれば空。
export function enterable(run) {
  if (run.result) return [];
  return currentTower(run).rooms.filter((r) => !run.done.has(r.id));
}

export function canEnter(run, id) {
  if (run.result) return false;
  const fr = findRoom(run.stage, id);
  return !!fr && fr.tower === run.towerIndex && !run.done.has(id);
}

// 1 部屋を計算して run を進める。{ ok } を返す (ok=false は負けた部屋)。
// steps と done は必ず増える。power と trace は、数が無事だった時だけ動く。
export function applyRoom(run, room) {
  if (!canEnter(run, room.id)) return { ok: false, error: true };
  run.steps++;
  run.done.add(room.id);
  let ok = true;
  switch (room.kind) {
    case 'enemy':
    case 'boss':
      if (run.power > room.value) {
        run.power += room.value;
        run.trace.push(run.power);
        if (room.kind === 'boss') { run.result = 'win'; run.reason = 'boss'; }
      } else {
        ok = false;
        run.result = 'lose';
        run.reason = room.kind; // 'enemy' か 'boss'
      }
      break;
    case 'gold':
      run.power += room.value;
      run.trace.push(run.power);
      break;
    case 'mul':
      run.power *= room.value;
      run.trace.push(run.power);
      break;
    // わな (minus/div): 数が 0 以下になったら負け。負けるときの power は
    // 「負けた部屋に入る前の数」 (RULES) なので、0 以下の時は power を変えない。
    case 'minus': {
      const np = run.power - room.value;
      if (np <= 0) { ok = false; run.result = 'lose'; run.reason = 'trap'; }
      else { run.power = np; run.trace.push(np); }
      break;
    }
    case 'div': {
      const np = Math.floor(run.power / room.value);
      if (np <= 0) { ok = false; run.result = 'lose'; run.reason = 'trap'; }
      else { run.power = np; run.trace.push(np); }
      break;
    }
    default:
      ok = false;
      break;
  }
  return { ok };
}

// id の部屋を 1 つ進める (画面の enterRoom と simulate の共用の入り口)。
// 入れない部屋の時は { ok: false, error: true }。それ以外は applyRoom の { ok }。
// steps/trace/power の計算も、塔の進み方も、ここで決まる (simulate と画面で同じになる)。
export function step(run, id) {
  if (!canEnter(run, id)) return { ok: false, error: true };
  const res = applyRoom(run, findRoom(run.stage, id).room);
  advanceTower(run);
  return res;
}

// 今の塔の部屋を全部済ませたら、次の塔へ自動で進む (前の塔には戻れない)。
export function advanceTower(run) {
  if (run.result) return;
  const t = currentTower(run);
  const allDone = t.rooms.every((r) => run.done.has(r.id));
  if (allDone && run.towerIndex < run.stage.towers.length - 1) run.towerIndex++;
}

// 画面を動かさず、順番 (部屋の id の配列) で進めた結果を返す。
export function simulate(stage, order) {
  const run = createRun(stage);
  if (!Array.isArray(order)) {
    return { result: 'error', reason: 'bad-move', steps: 0, power: run.power, trace: [] };
  }
  for (const id of order) {
    const res = step(run, id);
    if (res.error) {
      return { result: 'error', reason: 'bad-move', steps: run.steps, power: run.power, trace: run.trace.slice() };
    }
    if (run.result) break;
  }
  return {
    result: run.result || 'open',
    reason: run.reason,
    steps: run.steps,
    power: run.power,
    trace: run.trace.slice(),
  };
}