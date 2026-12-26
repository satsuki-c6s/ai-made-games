// 大物を出す所 (RULES 4): つかみクレーン (mid)・大かまど (last)・大いかり (ikari。042: 港の last)。
// 動きは kinds/mid.js・kinds/last.js・kinds/ikari.js にある (003 で分割)。
// 大物 2 種は押されない・磁石で遅くならない (kind の表の boss: true を見る)。
// 005: ctx を受け、場の広さは ctx.stage から読む。
import { clamp, sfx } from './data.js';
import { KINDS } from './kinds/index.js';
import { bossName } from './kinds/roles.js';   // 043b: 大物の見分けは 1 か所から

// 大物を出す: 主人公から 20 の輪の上。 simultaneous の 200 体上限に関係なく出し、体力の倍率は掛けない。
export function spawnBoss(ctx, rng, nextId, kind) {
  const { S, stage } = ctx;
  const K = KINDS[kind];
  let x = 0, z = 0;
  for (let tries = 0; tries < 32; tries++) {
    const a = rng() * Math.PI * 2;
    x = S.player.x + Math.cos(a) * 20;
    z = S.player.z + Math.sin(a) * 20;
    if (Math.abs(x) <= stage.half.x - K.r && Math.abs(z) <= stage.half.z - K.r) break;
  }
  x = clamp(x, -(stage.half.x - K.r), stage.half.x - K.r);
  z = clamp(z, -(stage.half.z - K.r), stage.half.z - K.r);
  const e = { id: nextId++, kind, x, z, r: K.r, hp: K.hp, max: K.hp, st: 'walk', vx: 0, vz: 0 };
  if (kind === 'last') { e.bossT = 5; e.stT = 0; e.sumT = 8; }
  // 042: 大いかりの始めの状態 (動きの表は kinds/ikari.js の IKARI)。
  if (kind === 'ikari') {
    e.bossT = 4; e.stT = 0; e.pat = 0; e.stuck = 0; e.hpPrev = K.hp;
    e.ax = x; e.az = z; e.callA = false; e.callB = false;
  }
  S.enemies.push(e);
  S.spawned[kind]++;
  // 大物が出る: 名前が出る (RULES 10。赤い回転灯は描画側の目印として t と kind を使う)。
  // 低い警報 2 回もこの目印から鳴らす。
  S.bossBanner = { name: bossName(kind), kind, t: 2 };
  sfx(S, 'alarm', 0, x, z);
  return e;
}
