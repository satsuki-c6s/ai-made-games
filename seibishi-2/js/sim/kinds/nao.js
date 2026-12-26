// ナオ (077): おもなロボを直す、小さなロボ。発電所の屋上 (okujo) の extra だけに出す。
//   動き: 主人公から 6 メートルより近い時は、反対の向きへ 1 秒 3.0 で逃げる
//     (場のふちでは stage.edge がふち沿いにすべる)。9 メートルより遠い時は
//     主人公へ 1 秒 2.4。その間は e.link の敵の方へ 1 秒 1.6 (いなければ止まる)。
//   直す: 0.25 秒ごとに、7 メートルの中で、体力が減っていて (0 < hp < max)、
//     大物でもナオでもない敵のうち、一番近い 1 体を選び e.link = その id
//     (いなければ 0)。つながっている間、その敵の hp を 1 秒 12 増やす (max まで)。
//     増やした合計を S.naoHeal に足す (始めて使う時に作る。庭の S には足さない)。
//     つながっている時 sfx 'link' は 1 秒に 1 回まで (js/audio-nao.js が鳴らす)。
//   直った時: 0.25 秒の区切りで体力が増えたなら、ctx.rng() < 0.35 で修理箱 1 つを
//     その敵の場所に落とす (spawn.js の修理箱と同じ仕組み: { x, z, t: 0.6 })。
//     096b: 1 回の遊びで 1 つだけ (ctx.naoBoxed に覚える。1 つ落ちた後は ctx.rng() も呼ばない)。
//   同時に 6 体まで (cap: 6。こえる時は spawn.js の spawnEnemy がコロを出す)。
import { sfx } from '../data.js';
import { isBoss } from './roles.js';

const FLEE_D = 6;        // 主人公とこの距離より近い時は逃げる
const FLEE_SP = 3.0;     // 逃げる速さ (メートル/秒)
const CHASE_D = 9;       // 主人公とこの距離より遠い時は近づく
const CHASE_SP = 2.4;    // 近づく速さ (メートル/秒)
const LINK_SP = 1.6;     // つながった敵へ従う速さ (メートル/秒)
const PICK_R = 7;        // 直し先を選ぶ輪の半径 (メートル)
const PICK_T = 0.25;     // 直し先を選ぶ間隔 (秒)
const HEAL = 12;         // つながっている間の回復量 (hp/秒)
const SFX_T = 1.0;       // 'link' の音の間隔 (秒)
const BOX_P = 0.35;      // 直った時に修理箱が落ちる確率

export default {
  id: 'nao', name: 'ナオ',
  hp: 26, r: 0.5, speed: 2.4, dmg: 5, screws: 4, points: 40,
  boss: false,
  cap: 6,   // 同時に 6 体まで (こえる時は spawnEnemy がコロを出す)
  move(ctx, e, dt) {
    const S = ctx.S;
    // 1 体ごとの状態 (項目ごとに埋める。1 つの守りではまとめない)。
    if (e.healT == null) e.healT = 0;
    if (e.link == null) e.link = 0;
    if (e.linkSfx == null) e.linkSfx = 0;
    // 動き: 逃げる・近づく・つながった敵へ従う (walk と同じ取り決め:
    // はね飛ばされている間 (pushT・jetT) は自分で動かない)。
    if (e.st === 'walk' && !(e.pushT > 0) && !(e.jetT > 0)) {
      const p = S.player;
      const ddx = p.x - e.x, ddz = p.z - e.z;
      const d = Math.hypot(ddx, ddz) || 1;
      if (d < FLEE_D) {
        // 逃げる: 主人公と反対の向き。場のふちでは stage.edge がふち沿いにすべる。
        e.x -= (ddx / d) * FLEE_SP * dt;
        e.z -= (ddz / d) * FLEE_SP * dt;
      } else if (d > CHASE_D) {
        e.x += (ddx / d) * CHASE_SP * dt;
        e.z += (ddz / d) * CHASE_SP * dt;
      } else if (e.link) {
        const t = findById(S.enemies, e.link);
        if (t != null) {
          const tx = t.x - e.x, tz = t.z - e.z;
          const td = Math.hypot(tx, tz) || 1;
          e.x += (tx / td) * LINK_SP * dt;
          e.z += (tz / td) * LINK_SP * dt;
        }
      }
      ctx.stage.edge(ctx, e, e.r, true);
    }
    // 直す: つながっている間、その敵の hp を 1 秒 12 増やす (max まで)。
    // 相手が居なくなった・体力が満杯の時は つなぐのを切る。
    let healed = 0, healedTo = null;
    if (e.link) {
      const t = findById(S.enemies, e.link);
      if (t != null && t.hp > 0 && t.hp < t.max) {
        const add = Math.min(HEAL * dt, t.max - t.hp);
        if (add > 0) {
          t.hp += add;
          healed = add;
          healedTo = t;
          S.naoHeal = (S.naoHeal ?? 0) + add;
          if (!(e.linkSfx > 0)) {
            e.linkSfx = SFX_T;
            sfx(S, 'link', 1, e.x, e.z);
          }
        }
      } else {
        e.link = 0;
      }
    }
    if (e.linkSfx > 0) e.linkSfx = Math.max(0, e.linkSfx - dt);
    // 0.25 秒ごとに直し先を選ぶ。この区切りで体力が増えたなら 35% で修理箱。
    e.healT += dt;
    if (e.healT >= PICK_T) {
      e.healT -= PICK_T;
      let best = null, bd = PICK_R;
      const es = S.enemies;
      for (let i = 0; i < es.length; i++) {
        const o = es[i];
        if (o.id === e.id || o.kind === 'nao') continue;   // 大物でもナオでもない
        if (isBoss(o.kind)) continue;
        if (o.hp <= 0 || o.hp >= o.max) continue;          // 体力が減っている物だけ
        const od = Math.hypot(o.x - e.x, o.z - e.z);
        if (od <= bd) { bd = od; best = o; }
      }
      e.link = best != null ? best.id : 0;
      // 直った時: ctx.rng() < 0.35 で修理箱 1 つをその場所に (spawn.js と同じ仕組み)。
      // 096b: 1 回の遊びで 1 つだけ (ctx.naoBoxed に覚える。落ちた後は rng も呼ばない)。
      if (healed > 0 && healedTo != null && !ctx.naoBoxed && ctx.rng() < BOX_P) {
        ctx.naoBoxed = true;
        const b = { x: healedTo.x, z: healedTo.z, t: 0.6 };
        ctx.stage.edge(ctx, b, 0.5, false);
        S.boxes.push(b);
      }
    }
  },
};

// id で敵を探す (索引ループ。居なくなったら null)。
function findById(es, id) {
  for (let i = 0; i < es.length; i++) if (es[i].id === id) return es[i];
  return null;
}