// びょう (056): ビスが口から飛ばすリベット。
// S.rivets = [{ x, z, vx, vz, t, from }]。bis の出る港 (port) だけで作り、
// 庭 (yard) の S には始めから足さない (fireRivet が無い時に作る)。
// 速さ 13・t 1.3 秒・半径 0.22・40 個まで (超えたら古い物から消す)。
// 主人公に当たったら 12 減る (無敵の決まりは触れた時と同じ: フォークリフトの
//   間・非常ベルの間は減らない。鉄かぶとは guardHit)。当たったら消える。
// 飛ばした本人のほかの敵に当たったら 45 の強さ (大物には 20) + 消える。
//   e.lastHit = 'rivet'、直した数は S.rivetKills に足す (createSim で 0)。
import { sfx } from './data.js';
import { KINDS } from './kinds/index.js';
import { guardHit } from './items/helmet.js';

// 056: 数の表。
export const RIVET = {
  speed: 13, life: 1.3, r: 0.22, max: 40,
  dmg: 12,        // 主人公の減り
  eDmg: 45,       // 普通の敵の減り
  bossDmg: 20,    // 大物の減り
};

// ビス e が aim の stT が 0 になった刻みから、1 つ飛ばす。
export function fireRivet(ctx, e) {
  const S = ctx.S;
  if (S.rivets == null) S.rivets = [];
  const x = e.x + e.ax * (e.r + 0.2), z = e.z + e.az * (e.r + 0.2);
  S.rivets.push({
    x, z,
    vx: e.ax * RIVET.speed, vz: e.az * RIVET.speed,
    t: RIVET.life, from: e.id,
  });
  if (S.rivets.length > RIVET.max) S.rivets.shift();
  sfx(S, 'rivet', 1, x, z);
}

// 毎刻み (core.js の step が blastTick の後に呼ぶ)。S.rivets が無ければ何もしない
// (庭は従来どおり)。乱数は使わない。
export function rivetTick(ctx, dt) {
  const S = ctx.S;
  const rs = S.rivets;
  if (rs == null) return;
  for (let i = rs.length - 1; i >= 0; i--) {
    const r = rs[i];
    r.x += r.vx * dt;
    r.z += r.vz * dt;
    r.t -= dt;
    let dead = r.t <= 0;
    if (!dead &&
        Math.hypot(r.x - S.player.x, r.z - S.player.z) <= RIVET.r + S.player.r) {
      // 主人公: 無敵の決まりは触れた時と同じ (フォークリフト・非常ベルの間は
      // 減らない。鉄かぶとは guardHit が外へ押して 0.8 秒無敵にする)。
      if (!S.ride && !(S.inv > 0) && !((S.freeze || 0) > 0)) {
        if (guardHit(ctx)) {
          dead = true;
          sfx(S, 'clink', 1, r.x, r.z);
        } else {
          S.hp -= RIVET.dmg;
          S.inv = 0.7;
          dead = true;
          sfx(S, 'clink', 1, r.x, r.z);
        }
      }
    }
    if (!dead) {
      // 飛ばした本人のほかの敵: 45 (大物には 20)。
      const es = S.enemies;
      for (let j = 0; j < es.length; j++) {
        const en = es[j];
        if (en.id === r.from) continue;
        if (Math.hypot(r.x - en.x, r.z - en.z) <= RIVET.r + en.r) {
          en.hp -= KINDS[en.kind].boss ? RIVET.bossDmg : RIVET.eDmg;
          en.lastHit = 'rivet';
          S.rivetKills = (S.rivetKills || 0) + 1;
          dead = true;
          sfx(S, 'clink', 1, r.x, r.z);
          break;
        }
      }
    }
    if (dead) rs.splice(i, 1);
  }
}