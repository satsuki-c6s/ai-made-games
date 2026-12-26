// 爆発 (038。バク用)。addBlast が S.blasts に足し、blastTick を毎刻み
// 工具の後・killSweep の前に呼ぶ (core.js)。
// safe: 主人公には当たらない。hot: 主人公にも当たる (18。無敵の間は当たらない)。
// 大物には半分。当たった敵は e.lastHit = 'blast' (killSweep が blastKills に数える)。
// 1 刻みではじけるのは 6 つまで (残りは次の刻み)。はじけた物は絵のために 0.5 秒残す。
import { sfx } from './data.js';
import { KINDS } from './kinds/index.js';
import { guardHit } from './items/helmet.js';   // 050: 鉄かぶと

const DONE_T = 0.5;   // はじけた後の残り秒 (絵のため)
const FIRE_MAX = 6;   // 1 刻みではじける数

export function addBlast(ctx, o) {
  const S = ctx.S;
  S.blasts.push({
    x: o.x, z: o.z, r: o.r, dmg: o.dmg, type: o.type,
    wait: o.wait, chain: !!o.chain, done: false, t: 0,
    from: o.from || null,   // 060: だれのはじけか ('tank' など。killSweep が数える)
  });
}

// はじける: 輪の中の敵に damage (大物は半分)・主人公には hot の時だけ当たる。
function fire(ctx, b) {
  const S = ctx.S;
  sfx(S, 'boom', 1, b.x, b.z);
  const es = S.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (e.hp <= 0) continue;                       // もう倒れた敵には当たらない
    if (Math.hypot(e.x - b.x, e.z - b.z) > b.r + e.r) continue;
    const dmg = KINDS[e.kind].boss ? b.dmg * 0.5 : b.dmg;
    e.hp -= dmg;
    e.lastHit = 'blast';
    e.blastFrom = b.from;                         // 060: はじけの元 (killSweep が tankKills に使う)
    e.hitT = 0.08;                                // 工具と同じ白っぽく光る目印
  }
  // 052: フォークリフトに乗っている間は、爆発にも当たらない。
  if (b.type === 'hot' && S.inv <= 0 && !S.ride) {
    if (Math.hypot(S.player.x - b.x, S.player.z - b.z) <= b.r + S.player.r) {
      // 050: 鉄かぶと — S.guard が残っていれば減らさない (外へ押す + 0.8 秒 + clang)。
      if (!guardHit(ctx)) {
        S.hp -= 18;
        S.inv = 0.7;                                // 触れた時と同じ無敵の時間
        sfx(S, 'hurt');
      }
    }
  }
}

export function blastTick(ctx, dt) {
  const S = ctx.S;
  if (S.blasts == null) return;   // 庭など extra の無い場所にはこの字段が無い
  const bs = S.blasts;
  // 1) wait が 0 になった物をはじける (1 刻み 6 つまで。残りは次の刻み)
  let fired = 0;
  for (let i = 0; i < bs.length; i++) {
    const b = bs[i];
    if (b.done) continue;
    b.wait -= dt;
    if (b.wait <= 0 && fired < FIRE_MAX) {
      fire(ctx, b);
      b.done = true;
      b.t = 0;
      fired++;
    }
  }
  // 2) はじけた物の t (0.5 秒をこしたら消す)
  for (let i = bs.length - 1; i >= 0; i--) {
    const b = bs[i];
    if (b.done && (b.t += dt) >= DONE_T) bs.splice(i, 1);
  }
  // 3) 続けてはじけた数 (S.chain): 爆発で倒れた敵を足し、0.6 秒次の爆発が無ければ終わり。
  if (S.chain != null && S.chain.n > 0) {
    S.chain.t -= dt;
    if (S.chain.t <= 0) {
      const n = S.chain.n;
      S.chain.n = 0;
      if (n > 5) {
        S.chainEnd = { n, t: 1.4 };               // 字のため
        if (n > S.bestChain) S.bestChain = n;
        S.score += n * 10;
      }
    }
  }
  if (S.chainEnd != null && (S.chainEnd.t -= dt) <= 0) S.chainEnd = null;
}
