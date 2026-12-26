// バラ: 3 つの玉がねじ 1 本でつながったロボ (054)。動きはコロと同じ (主人公へ歩く)。
// 直すと (onDeath) ミニ 3 体にはじき出される (pump.js の jet の項目・0.35 秒・1.6 メートル)。
// 海へ落ちた時は分れない (port.tick が onDeath を呼ばずに消す)。
// 分かれた 3 体は敵の数の上限 200 をこえても出す (合わせて 260 まで。260 をこえる時は 1 体だけ)。
import { walk } from './walk.js';
import { segmentAt } from '../data.js';
import { KINDS } from './index.js';

const JET_T = 0.35;   // はじき出しの秒 (jet の項目。pump.js と同じ field)
// jetTick (pump.js) は jetX × (jetT / 0.5) × dt で動かす。0.35 秒は 21 刻みで
// Σ jetT × dt = 231/3600、合わせて jetX × 462/3600 動く。1.6 メートル:
const JET_V = 1.6 * 3600 / 462;
const SPLIT_CAP = 260;   // ミニの合計の上限 (普通の上限 200 をこえてよい)

function spawnMini(ctx, x, z, a) {
  const S = ctx.S;
  const K = KINDS.mini;
  const m = { id: ctx.nextId++, kind: 'mini', x, z, r: K.r, hp: 0, max: 0, st: 'walk', vx: 0, vz: 0 };
  ctx.stage.edge(ctx, m, K.r, true);
  // hp にはその時刻の倍率を掛ける (spawnEnemy と同じ)。
  m.hp = m.max = Math.round(K.hp * segmentAt(S.time, ctx.stage.waves)[5]);
  // はじき出し (pump.js の jet の項目)。はじかれている間、触れても減らない (jetSafe)。
  m.jetT = JET_T;
  m.jetX = Math.cos(a) * JET_V;
  m.jetZ = Math.sin(a) * JET_V;
  m.jetSafe = true;
  S.enemies.push(m);
  S.spawned.mini = (S.spawned.mini ?? 0) + 1;   // 港で出す時だけ名前を足す
}

export default {
  id: 'bara', name: 'バラ',
  hp: 60, r: 0.62, speed: 2.4, dmg: 10, screws: 1, points: 20,
  boss: false,                       // 大物でない (海へ落ちる・磁石で遅くなる)
  move(ctx, e, dt) { walk(ctx, e, dt); },
  onDeath(ctx, e) {
    // 054: ミニ 3 体を e の場所に作り、120 度ずつちがう向きへ 1.6 メートルはじき出す。
    const S = ctx.S;
    let n = 0;
    for (let i = 0; i < S.enemies.length; i++) if (!S.enemies[i].march) n++;
    // 上限 200 をこえても出す (合わせて 260 まで)。260 をこえる時は 1 体だけ。
    const count = n >= SPLIT_CAP ? 1 : Math.min(3, SPLIT_CAP - n);
    const a0 = (e.id % 6) * (Math.PI / 3);   // 基本の向き (id で変わる。乱数は使わない)
    for (let i = 0; i < count; i++) spawnMini(ctx, e.x, e.z, a0 + i * (Math.PI * 2 / 3));
  },
};