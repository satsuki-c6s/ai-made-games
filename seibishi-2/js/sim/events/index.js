// 出来事の表 (005 → 040 → 083): 1 出来事 1 表の項。EVENTS (id → 表) と eventTick。
// 1 つの出来事の形: { id, name, warn: 2, dur, prep(ctx, ev), start(ctx, ev), tick(ctx, ev, dt), end(ctx, ev) }
//   prep は予告の始まり (phase 'warn') の時に 1 回。start は時刻ちょうどに 1 回。
// S.event = 今の出来事 { id, name, phase: 'warn' | 'on', t, dur, … }
// 場の events = { list: [出来事の id], times: [時刻], fixed: { 時刻: id } }。null なら何も起きない。
// 083: fixed にある時刻は、その物。ほかの時刻は list から乱数で選ぶ
//   (1 回の遊びの中で、同じ物は出ない。足りなければ何も起きない)。
// 試しのために、S.forceEvent に id が入っていたら、次の出来事は (fixed でも) それにする
//   (使ったら消す。S に始めから名前を足さない — 無い時は従来どおり)。
// 乱数は stage.events のある時だけ使う。
import march from './march.js';
import rain from './rain.js';
import kin from './kin.js';
import roller from './roller.js';   // 085: 地ならし機
import fence from './fence.js';     // 085a: 電気の柵
import maigo from './maigo.js';     // 087: 迷子のロボ
import housou from './housou.js';   // 087a: 場内放送
import torokko from './torokko.js'; // 087b: 暴走トロッコ

export const EVENTS = { march, rain, kin, roller, fence, maigo, housou, torokko };

// 各時刻に何が来るかを list から順に選ぶ (ctx.evPlan)。乱数は ctx.rng だけ。
function buildPlan(ctx) {
  const { rng, stage } = ctx;
  const { list, times, fixed } = stage.events;
  const plan = [];
  const used = {};   // 1 回の遊びで既に出た物 (同じ物は出ない)
  if (fixed) for (const k in fixed) used[fixed[k]] = true;
  for (let i = 0; i < times.length; i++) {
    const time = times[i];
    let id = fixed ? fixed[time] : undefined;   // fixed にある時刻は、その物
    if (id == null) {
      // list から乱数で選ぶ。同じ物は出ない。足りなければ何も起きない。
      const avail = [];
      for (let m = 0; m < list.length; m++) if (!used[list[m]]) avail.push(list[m]);
      if (avail.length === 0) { plan.push({ id: null, time }); continue; }
      id = avail[Math.floor(rng() * avail.length)];
    }
    used[id] = true;
    plan.push({ id, time });
  }
  ctx.evPlan = plan;
}

// 次を待つ条件: 最後の大物が出ている。
function blocked(ctx) {
  const { S, stage } = ctx;
  for (let i = 0; i < S.enemies.length; i++) {
    if (S.enemies[i].kind === stage.last) return true;
  }
  return false;
}

export function eventTick(ctx, dt) {
  const { S, stage } = ctx;
  if (!stage.events) return;
  if (!ctx.evPlan) buildPlan(ctx);
  const ev = S.event;
  if (ev) {
    const def = EVENTS[ev.id];
    ev.t += dt;
    // warn 秒の予告の後に、時刻ちょうどに始まる。
    if (ev.phase === 'warn' && ev.t >= (def.warn || 0)) {
      ev.phase = 'on';
      if (def.start) def.start(ctx, ev);
    }
    if (ev.phase === 'on') {
      if (def.tick) def.tick(ctx, ev, dt);
      // dur 秒続いたら end して終わる (t は warn の所から数える)。
      if (ev.t >= (def.warn || 0) + ev.dur) {
        if (def.end) def.end(ctx, ev);
        S.event = null;
      }
    }
    return;
  }
  // 今の出来事が無い時: 表の次の時刻を見る。
  const plan = ctx.evPlan;
  while (ctx.evIdx < plan.length) {
    const slot = plan[ctx.evIdx];
    // 083: 試しのために S.forceEvent に id があれば、次の出来事は (fixed でも) それ。
    const forced = S.forceEvent != null && EVENTS[S.forceEvent] != null ? S.forceEvent : null;
    const id = forced != null ? forced : slot.id;
    if (id == null) { ctx.evIdx++; continue; }   // 足りなければ何も起きない
    const def = EVENTS[id];
    if (!def) { ctx.evIdx++; continue; }
    const warn = def.warn || 0;
    if (S.time < slot.time - warn) break;             // まだ時刻ではない
    if (slot.time < ctx.t0) { ctx.evIdx++; continue; } // 始めの時に過ぎた時刻は出さない
    if (blocked(ctx)) {
      // 最後の大物が出ている時: 5 秒ずつ待って次を確かめる。
      ctx.evWait = 5;
      return;
    }
    if (ctx.evWait > 0) {
      ctx.evWait -= dt;
      if (ctx.evWait > 0) return;
    }
    ctx.evWait = 0;
    ctx.evIdx++;
    if (forced != null) S.forceEvent = null;   // 使ったら消す (1 回だけ)
    ctx.evDone[id] = true;
    S.event = { id, name: def.name, phase: 'warn', t: 0, dur: def.dur };
    if (def.prep) def.prep(ctx, S.event);   // 予告の時に決める物 (列と行の数など)
    break;
  }
}
