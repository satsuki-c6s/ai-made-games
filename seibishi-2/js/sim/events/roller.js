// 地ならし機 (085): はば 5.6・長さ 4.4 の大きな機械が、場を 2 回まっすぐ横切る。
// 数の表:
//   warn 2・dur 17 | 速さ 7.5 メートル/秒 (085a: 13 → 17。場が広いので、
//     13 秒だと 2 回目の途中で機械が消える) | 場の外 4 メートルから走り始める
//   1 回目: prep の時の主人公の z の線を、x の向きに走る (左→右か右→左かは乱数)。
//     prep で S.marks に band (はば 5.6・場の端から端まで・dur 2) を置く。
//   2 回目: 1 回目が終わる 2 秒前に、主人公の x の線を z の向きに走る。
//     その時に band を置き、1 回目が反対の端を 4 メートルすぎたら始める。
//   当たり = 機械の長方形 (進む向きに 4.4・横に 5.6) の中にまん中の点が入ったら。
//     普通の敵: e.flat = true・e.lastHit = 'roller'・e.hp = 0 (1 回の通りで 1 度だけ)
//     大物: 体力 200 減る (1 回の通りで 1 度だけ)
//     主人公: hurtPlayer(ctx, 20) (1 回の通りで 1 度だけ) と、近い方の横へ
//       押し出す (線から 3.4 メートルの所まで)・その後に stage.edge。
//   棚・箱は通りぬける (stage.edge は呼ばない)。
//   sfx(S, 'roller', 1, x, z) を走る間 0.5 秒ごと (js/audio-roller.js)。
// S.roller = { x, z, dx, dz, on } (on = 走っている間だけ true)。
//   始めて使う時に作る (庭の S には始めから足さない)。出来事の終わりに null。
import { sfx } from '../data.js';
import { hurtPlayer } from '../hurt.js';
import { isBoss } from '../kinds/roles.js';

const W = 5.6;      // はば (進む向きに垂直)
const L = 4.4;      // 長さ (進む向き)
const V = 7.5;      // 速さ (メートル/秒)
const OUT = 4;      // 場の外何メートルから走り始めるか
const SND = 0.5;    // 音の間隔 (秒)
const P_DMG = 20;   // 主人公の減り
const B_DMG = 200;  // 大物の減り
const PUSH = 3.4;   // 主人公を押し出す距離 (線から)
const BAND = 2;     // 床の band の長さ (秒)

export default {
  id: 'roller', name: '地ならし機', warn: 2, dur: 17,
  prep(ctx, ev) {
    const { S, rng, stage } = ctx;
    ev.z1 = S.player.z;                 // 1 回目の線 (主人公の z)
    ev.dir = rng() < 0.5 ? 1 : -1;     // 左からか右からか
    // band: はば 5.6・場の端から端まで・dur 2。
    S.marks.push({
      shape: 'band', x: -stage.half.x, z: ev.z1, x2: stage.half.x, z2: ev.z1,
      w: W, t: 0, dur: BAND,
    });
  },
  start(ctx, ev) {
    const { S, stage } = ctx;
    const d = ev.dir;
    // 1 回目: 場の外 4 メートルから、x の向きに走り始める。
    S.roller = { x: -d * (stage.half.x + OUT), z: ev.z1, dx: d * V, dz: 0, on: true };
    ev.pass = 1;
    ev.tp = 0;          // 1 回目の走り始めてからの秒
    ev.hit = [];        // この通りで当たった物の id
    ev.pHit = false;    // この通りで主人公が当たったか
    ev.snd = 0;         // 音の timer
    ev.banded = false;  // 2 回目の band を置いたか
  },
  tick(ctx, ev, dt) {
    const { S, stage, rng } = ctx;
    const R = S.roller;
    if (!R) return;
    R.x += R.dx * dt;
    R.z += R.dz * dt;
    // 走る間、0.5 秒ごとに音。
    ev.snd -= dt;
    if (ev.snd <= 0) { ev.snd += SND; sfx(S, 'roller', 1, R.x, R.z); }
    // 当たり: まん中の点が長方形 (進む向きに 4.4・横に 5.6) の中。
    const hx = R.dx !== 0 ? L / 2 : W / 2;
    const hz = R.dx !== 0 ? W / 2 : L / 2;
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (ev.hit.indexOf(e.id) >= 0) continue;
      if (Math.abs(e.x - R.x) > hx || Math.abs(e.z - R.z) > hz) continue;
      ev.hit.push(e.id);
      if (isBoss(e.kind)) {
        e.hp -= B_DMG;   // 大物は 200 減る (1 回の通りで 1 度だけ)
      } else {
        e.flat = true; e.lastHit = 'roller'; e.hp = 0;
      }
    }
    // 主人公: hurtPlayer (1 回の通りで 1 度だけ) と、近い方の横へ押し出す。
    const p = S.player;
    if (!ev.pHit && Math.abs(p.x - R.x) <= hx && Math.abs(p.z - R.z) <= hz) {
      ev.pHit = true;
      hurtPlayer(ctx, P_DMG);
      if (R.dx !== 0) p.z = R.z + (p.z >= R.z ? PUSH : -PUSH);
      else p.x = R.x + (p.x >= R.x ? PUSH : -PUSH);
      stage.edge(ctx, p, p.r, false);
    }
    if (ev.pass === 1) {
      ev.tp += dt;
      // 1 回目が終わる 2 秒前: 主人公の x の線に band を置く。
      const t1 = (2 * (stage.half.x + OUT)) / V;   // 1 回目が終わる時刻
      if (!ev.banded && ev.tp >= t1 - 2) {
        ev.banded = true;
        ev.x2 = p.x;
        S.marks.push({
          shape: 'band', x: ev.x2, z: -stage.half.z, x2: ev.x2, z2: stage.half.z,
          w: W, t: 0, dur: BAND,
        });
      }
      // 1 回目が反対の端を 4 メートルすぎたら: 2 回目 (z の向き) を始める。
      if (ev.dir * R.x >= stage.half.x + OUT) {
        ev.pass = 2;
        ev.hit = [];
        ev.pHit = false;
        ev.d2 = rng() < 0.5 ? 1 : -1;
        R.x = ev.x2;
        R.z = -ev.d2 * (stage.half.z + OUT);
        R.dx = 0;
        R.dz = ev.d2 * V;
      }
    } else if (ev.d2 * R.z >= stage.half.z + OUT) {
      // 2 目目が反対の端を 4 メートルすぎたら、機械は場を出る。
      S.roller = null;
    }
  },
  end(ctx, ev) {
    ctx.S.roller = null;
  },
};