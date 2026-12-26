// 大行進 (040): たくさんのコロが、列をそろえて場をまっすぐ横切る。主人公は追わない。
// 予告 (warn) の時に列と行の数を決め (prep)、時刻ちょうどに場の外へ並べる (start)。
// e.march のある敵は KINDS の move を呼ばない: marchMove が
//   z += dir × 5.5 × dt、x は元の列 (x0) へ 1 秒に 1.5 で戻す。
// 場の反対の端を 3 メートルすぎたら静かに消える (marchSweep。倒した数に入れない)。
// 敵の数の上限 200 には数えない (spawn.js)。S.spawned.koro にも足さない。
import { clamp, segmentAt, sfx } from '../data.js';
import { KINDS } from '../kinds/index.js';

const V = 5.5;          // 行進の速さ (1 秒に 5.5 メートル)
const COL_GAP = 1.2;    // 列の間 (真ん中から真ん中へ)
const ROW_GAP = 1.15;   // 行の間
const BACK = 32;        // 場の外 (z = ±32 から後ろへ)
const OUT = 3;          // 反対の端をすぎたら消える (メートル)
const STEP_T = 0.24;    // 足音の間隔
const BACK_V = 1.5;     // 元の列へ戻る速さ (1 秒に 1.5)

export default {
  id: 'march', name: '大行進', warn: 2, dur: 16,
  // 予告の時に決める: 列と行の数・まん中の x・向き・幅 (床の印と絵のため)。
  prep(ctx, ev) {
    const { S, rng, stage } = ctx;
    const big = S.time >= 150;
    const cols = big ? 12 : 6;
    const rows = big ? 22 : 20;
    ev.n = cols * rows;          // 120 体か 264 体 (この場所で一番の大群)
    ev.cols = cols;
    ev.w = big ? 14.5 : 7.5;
    // 列のまん中の x = 主人公の x。列の幅が岸からはみ出さない様に挟む。
    const left = stage.left != null ? stage.left : -31;
    const sea = stage.sea != null ? stage.sea : 31;
    ev.x = clamp(S.player.x, left + ev.w / 2 + 0.5, sea - ev.w / 2 - 0.5);
    ev.dir = rng() < 0.5 ? 1 : -1;   // 上から下 (1) か、下から上 (-1)
  },
  // 始まり: 決めた列と行のコロを、場の外 (z = ±32 から後ろへ) に並べる。
  start(ctx, ev) {
    const { S, stage } = ctx;
    const rows = ev.n / ev.cols;
    // hp は、その時刻の普通のコロと同じ。
    const hp = Math.round(KINDS.koro.hp * segmentAt(S.time, stage.waves)[5]);
    const z0 = ev.dir > 0 ? -BACK : BACK;
    for (let c = 0; c < ev.cols; c++) {
      const x = ev.x + (c - (ev.cols - 1) / 2) * COL_GAP;
      for (let r = 0; r < rows; r++) {
        const e = {
          id: ctx.nextId++, kind: 'koro',
          x, z: z0 - ev.dir * r * ROW_GAP,
          r: KINDS.koro.r, hp, max: hp,
          st: 'walk', vx: 0, vz: 0,
          march: { v: V, dir: ev.dir, row: r, col: c, x0: x },
        };
        S.enemies.push(e);   // S.spawned.koro には足さない
      }
    }
    ev.total = ev.n;
    ev.left = ev.n;
    ev.escaped = 0;
    ev.stepT = 0;
    sfx(S, 'march');
  },
  tick(ctx, ev, dt) {
    const { S } = ctx;
    // 足音: 始まりの後、0.24 秒ごと。
    ev.stepT += dt;
    while (ev.stepT >= STEP_T) { ev.stepT -= STEP_T; sfx(S, 'step'); }
    // 残りの数 (消えた物・直した物を除く)。
    let left = 0;
    for (let i = 0; i < S.enemies.length; i++) if (S.enemies[i].march) left++;
    ev.left = left;
    // 1 体も逃がさずに全部直したら: 修理箱を 1 つ、主人公の近くに落とす。
    if (left === 0 && ev.escaped === 0 && !ev.perfect) {
      ev.perfect = true;
      const a = ctx.rng() * Math.PI * 2;
      const b = { x: S.player.x + Math.cos(a) * 8, z: S.player.z + Math.sin(a) * 8, t: 0.6 };
      ctx.stage.edge(ctx, b, 0.5, false);
      S.boxes.push(b);
    }
  },
  end() { /* 行進のコロは出来事が終わっても動き続け、端をすぎたら消える。ここでは何もしない。 */ },
};

// 行進の敵の動き (core.js が KINDS の move の代わりに呼ぶ)。
// z += dir × 5.5 × dt。x は押された時 (pushT・jetT) だけ変わり、元の列へ 1 秒に 1.5 で戻る。
// stage.edge は呼ばない (行進中の敵には場の z の止めを効かせない)。
export function marchMove(e, dt) {
  e.z += e.march.dir * e.march.v * dt;
  const dx = e.march.x0 - e.x;
  const step = BACK_V * dt;
  if (dx > step) e.x += step;
  else if (dx < -step) e.x -= step;
  else e.x = e.march.x0;
}

// 場の反対の端を 3 メートルすぎたら静かに消える (倒した数に入れない)。
// core.js が毎刻み呼ぶ (出来事が終わった後も動き続ける行進の物も消す)。
export function marchSweep(ctx) {
  const { S, stage } = ctx;
  const hz = stage.half.z + OUT;
  const ev = S.event;
  const marchEv = ev && ev.id === 'march' ? ev : null;
  for (let i = S.enemies.length - 1; i >= 0; i--) {
    const e = S.enemies[i];
    if (!e.march) continue;
    if ((e.march.dir > 0 && e.z > hz) || (e.march.dir < 0 && e.z < -hz)) {
      S.enemies.splice(i, 1);
      if (marchEv) marchEv.escaped++;
    }
  }
}