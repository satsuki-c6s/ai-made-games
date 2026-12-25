// RULES の getState() の型を守る純粋関数。
// window.__game.getState() はこの関数だけを通して値を返す。
// どの値も正しい型で返すことを、node のテスト (test/state.test.js) で確かめる。

const PHASES = ['title', 'countdown', 'race', 'result'];

function num(v, d = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}

function clampInt(v, min, max, d) {
  const n = Math.round(num(v, d));
  return Math.min(max, Math.max(min, n));
}

export function buildState(s) {
  const src = s && typeof s === 'object' ? s : {};
  const pos = src.playerPos && typeof src.playerPos === 'object' ? src.playerPos : {};

  const phase = PHASES.includes(src.phase) ? src.phase : 'title';
  const laps = clampInt(src.laps, 1, 99, 3);
  const racers = clampInt(src.racers, 1, 99, 8);

  return {
    phase,
    course: clampInt(src.course, 1, 99, 1),
    lap: clampInt(src.lap, 1, laps, 1),
    laps,
    position: clampInt(src.position, 1, racers, 1),
    racers,
    finished: clampInt(src.finished, 0, racers, 0),
    timeMs: Math.max(0, Math.round(num(src.timeMs, 0))),
    speed: Math.max(0, num(src.speed, 0)),
    item: typeof src.item === 'string' && src.item.length > 0 ? src.item : null,
    itemsUsed: clampInt(src.itemsUsed, 0, 999, 0),
    drifting: Boolean(src.drifting),
    boosts: clampInt(src.boosts, 0, 999, 0),
    falls: clampInt(src.falls, 0, 999, 0),
    playerPos: {
      x: num(pos.x, 0),
      y: num(pos.y, 0),
      z: num(pos.z, 0),
    },
  };
}
