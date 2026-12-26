// 箱 (036): stage.items がアイテムの id と重みの表の時だけ、箱が降りてくる。
// 0:40 に始めの 1 つ、その後 35 秒ごと (最後の大物が出てからも続く)。
// 主人公から 7〜10 メートル (乱数)・向きも乱数。場の中は stage.canSpawn (r = 1.0)。
// 箱は 1.2 秒の落下傘 (fall が 0 になるまで取れない)。降りた後 25 秒で消える。
// 主人公が 0.9 メートルより近づいたら取る。乱数は ctx.rng だけ。
import { sfx } from '../data.js';
import { ITEMS } from './index.js';
import { jetTick } from './pump.js';

const FIRST_T = 40;    // 始めの箱は 0:40
const EVERY_T = 35;    // その後 35 秒ごと
const FALL_T = 1.2;    // 落下傘で降りている残り秒
const LIFE_T = 25;     // 降りた後、何秒で消えるか
const TAKE_D = 0.9;    // この距離より近づいたら取れる
const R = 1.0;         // canSpawn の半径

// 重みと乱数で 1 つ選ぶ。同じ物が 3 回続かない (種が 1 つの時は避けられない)。
function pickItem(ctx) {
  const table = ctx.stage.items;
  const ids = Object.keys(table);
  let total = 0;
  for (let i = 0; i < ids.length; i++) total += table[ids[i]];
  let pick = ids[ids.length - 1];
  for (let n = 0; n < 8; n++) {
    let v = ctx.rng() * total;
    for (let i = 0; i < ids.length; i++) {
      v -= table[ids[i]];
      if (v < 0) { pick = ids[i]; break; }
    }
    if (!(ctx.crateItem === pick && ctx.crateRun >= 2)) break;
  }
  ctx.crateRun = ctx.crateItem === pick ? (ctx.crateRun || 0) + 1 : 1;
  ctx.crateItem = pick;
  return pick;
}

export function crateTick(ctx, dt) {
  const { S, rng, stage } = ctx;
  // 始めた時刻までに降りるはずの箱の番号 (途中から始めた時は全部出さない)。
  if (ctx.crateN == null) {
    ctx.crateN = S.time < FIRST_T ? 0 : Math.floor((S.time - FIRST_T) / EVERY_T) + 1;
  }
  // 1) 箱を出す (0:40 から 35 秒ごと。大物の後も続く)。
  while (S.time >= FIRST_T + EVERY_T * ctx.crateN) {
    const n = ctx.crateN;   // 097i: 箱の番号 (ctx.crateN を 1 増やす前)
    ctx.crateN++;
    let item = pickItem(ctx);
    // 097i: 場所の表に crateFix (箱の番号 → アイテムの id) があれば、その id に置きかえる。
    const fix = stage.crateFix && stage.crateFix[n];
    if (fix) { item = fix; ctx.crateItem = fix; }
    // 場所: 主人公から 7〜10 メートル・向きも乱数。場の中は canSpawn (16 回ためす)。
    let x = 0, z = 0, ok = false;
    for (let tries = 0; tries < 16 && !ok; tries++) {
      const a = rng() * Math.PI * 2;
      const d = 7 + rng() * 3;
      x = S.player.x + Math.cos(a) * d;
      z = S.player.z + Math.sin(a) * d;
      if (!stage.canSpawn || stage.canSpawn(x, z, R)) ok = true;
    }
    if (!ok) {
      // 16 回ためしてもだめな時は edge で場へ押し込む。
      const c = { x, z };
      stage.edge(ctx, c, R, false);
      x = c.x; z = c.z;
    }
    S.crates.push({ id: ctx.nextId++, item, x, z, fall: FALL_T, t: 0 });
  }
  // 2) 降り方と寿命と取り方。
  for (let i = S.crates.length - 1; i >= 0; i--) {
    const c = S.crates[i];
    if (c.fall > 0) { c.fall = Math.max(0, c.fall - dt); continue; }   // 降りる間取れない
    c.t += dt;
    if (c.t >= LIFE_T) { S.crates.splice(i, 1); continue; }
    const d = Math.hypot(c.x - S.player.x, c.z - S.player.z);
    if (d < TAKE_D) {
      S.crates.splice(i, 1);
      const def = ITEMS[c.item];
      if (def) {
        const fx = { id: c.item, t: 0, dur: def.dur || 0 };
        if (def.take) def.take(ctx, fx);
        if (fx.dur > 0) S.effects.push(fx);
      }
      sfx(S, 'item');
      S.itemTake = {
        id: c.item,
        name: def ? def.name : c.item,
        note: def ? def.note : '',
        t: 1.5,
      };
    }
  }
  // 3) 取りの字 (毎刻み減らし、0 で null)。
  if (S.itemTake && (S.itemTake.t -= dt) <= 0) S.itemTake = null;
  // 4) 押し出しポンプの動きと水の輪の絵 (fx の寿命より長く続く物もここ)。
  jetTick(ctx, dt);
}
