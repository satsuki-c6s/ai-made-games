// state.js - 点検用の getState() が返す値を作る (型と範囲を守る)
// main.js から使われる。node のテスト (test/state-test.mjs) でもそのまま検証できる。

//有限でない数 (NaN・Infinity) は 0 に置き換える。点検の値が壊れないための守り。
export function num(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

// E キーのエッジ (I18・道具の釣り合い): 押したコマと持った時にだけ「使った」と数える。
// main.js の race ループが毎コマこれを呼ぶ。kart.item が無い時や押し続けている間は数えない。
// 戻り値 { used, prevE }: used が true の時だけ main が useItem を呼ぶ (二重に使わせない)。
export function itemUseEdge(state, kart, eNow, prevE) {
  let used = false;
  if (eNow && !prevE && kart && kart.item) {
    used = true;
    state.itemsUsed = Math.max(0, Math.floor(num(state.itemsUsed, 0))) + 1;
  }
  return { used, prevE: !!eNow };
}

// getState() の落とし物 (回 35・I01): ranking() や snapshot の計算が例外を投げた時
// に返す、 RULES の 15 キーを正しい型・範囲で満たす object。点検には常に
// 正しい形の値が返り・例外が外に出ない。
export function emptySnapshot() {
  return {
    phase: 'title',
    course: 1,
    lap: 1,
    laps: 3,
    position: 8,
    racers: 8,
    finished: 0,
    timeMs: 0,
    speed: 0,
    item: null,
    itemsUsed: 0,
    drifting: false,
    boosts: 0,
    falls: 0,
    playerPos: { x: 0, y: 0, z: 0 },
  };
}

// state: メインの状態オブジェクト / player: プレイヤーの Kart
// karts: 8 台すべて / order: 順位順に並べた配列 (先頭が 1 位)
export function snapshot(state, player, karts, order) {
  const laps = Math.max(1, Math.round(num(state.laps, 3)));
  const lap = Math.min(Math.max(1, Math.round(num(player.lap, 1))), laps);
  const pos = order.indexOf(player);
  return {
    phase: typeof state.phase === 'string' ? state.phase : 'title',
    course: Math.round(num(state.course, 1)),
    lap,
    laps,
    position: pos >= 0 ? pos + 1 : karts.length,
    racers: karts.length,
    finished: karts.filter((k) => k && k.finished).length,
    timeMs: Math.max(0, Math.floor(num(state.raceTime, 0))),
    speed: Math.max(0, num(player.speed, 0)),
    item: typeof state.item === 'string' ? state.item : null,
    itemsUsed: Math.max(0, Math.floor(num(state.itemsUsed, 0))),
    drifting: state.drifting === true,
    boosts: Math.max(0, Math.floor(num(state.boosts, 0))),
    falls: Math.max(0, Math.floor(num(state.falls, 0))),
    playerPos: {
      x: num(player.pos && player.pos.x, 0),
      y: num(player.pos && player.pos.y, 0),
      z: num(player.pos && player.pos.z, 0),
    },
  };
}
