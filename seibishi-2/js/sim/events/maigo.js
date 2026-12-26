// 迷子のロボ (087): 小さなロボ (味方) をおうちの印まで連れて行く出来事。
// 数の表:
//   warn 2・dur 26 | prep: 主人公から 10 メートルで canSpawn(x, z, 0.8) が通る所
//     (向きは乱数・16 回まで)。おうちの印 (hx, hz) = そこから 14 メートルより遠くで
//     canSpawn が通る所 (30 回まで。無ければ、ためした中で一番遠い所)
//   wait: 主人公が 1.4 より近づいたら 'follow'・sfx 'maigo'
//   follow: 主人公の 1.1 後ろ (主人公からこの子への向き) へ 1 秒 6 メートルまでで動く。
//     敵・波・風・工具は、この子には何もしない (S.enemies には入れない)
//   おうちの印から 1.8 より近くなったら 'home'・S.event.perfect = true・
//     床のねじ全部に pull = true (吸い寄せ缶と同じ目印)・S.hp = min(maxHp, hp + 25)・
//     S.score += 1000・sfx 'home'・その 1.5 秒後に出来事を終える (t を終わりの時刻まで)
//   時間切れ = 何も減らない。出来事の終わりに S.maigo = null。
// S.maigo = { x, z, hx, hz, st } は prep の時に作る (庭の S には足さない)。
import { sfx } from '../data.js';

const WARN = 2;           // 予告の秒数 (ev.t はここから数える)
const DUR = 26;           // 出来事の長さ (秒)
const R = 0.8;            // canSpawn の半径 (メートル)
const SPAWN_D = 10;       // prep の場所: 主人公からの距離 (メートル)
const SPAWN_TRIES = 16;   // 場所のやり直し (向きは乱数)
const HOME_MIN = 14;      // おうちの印: 出た場所からこの距離より遠く
const HOME_SPAN = 10;     // おうちの印の距離 = 14 + 乱数 × 10
const HOME_TRIES = 30;    // おうちの印のやり直し
const WAIT_D = 1.4;       // 主人公がここまで近づいたら follow
const BEHIND = 1.1;       // 主人公の後ろの追かける距離 (メートル)
const V = 6;              // 速さ (メートル/秒)
const HOME_D = 1.8;       // おうちの印に着いたと見る距離 (メートル)
const HOME_WAIT = 1.5;    // 着いてから出来事を終えるまで (秒)
const HEAL = 25;          // ごほうびの体力
const SCORE = 1000;       // ごほうびの点

// canSpawn が通る所か (場ごとにできる所を使う)。
function can(ctx, x, z) {
  const { stage } = ctx;
  if (stage.canSpawn) return stage.canSpawn(x, z, R);
  return Math.abs(x) <= stage.half.x - R && Math.abs(z) <= stage.half.z - R;
}

export default {
  id: 'maigo', name: '迷子のロボ', warn: WARN, dur: DUR,
  prep(ctx, ev) {
    const { S, rng } = ctx;
    // 出た場所: 主人公から 10 メートル、canSpawn が通る所 (16 回まで)。
    let x = S.player.x + SPAWN_D, z = S.player.z;
    for (let i = 0; i < SPAWN_TRIES; i++) {
      const a = rng() * Math.PI * 2;
      x = S.player.x + Math.cos(a) * SPAWN_D;
      z = S.player.z + Math.sin(a) * SPAWN_D;
      if (can(ctx, x, z)) break;
    }
    // おうちの印: そこから 14 メートルより遠く、canSpawn が通る所 (30 回まで)。
    // 無ければ、ためした中で一番遠い所。
    let hx = x + HOME_MIN, hz = z, best = -1;
    for (let i = 0; i < HOME_TRIES; i++) {
      const a = rng() * Math.PI * 2;
      const d = HOME_MIN + rng() * HOME_SPAN;
      const px = x + Math.cos(a) * d;
      const pz = z + Math.sin(a) * d;
      const dd = Math.hypot(px - x, pz - z);
      if (dd > best) { best = dd; hx = px; hz = pz; }
      if (can(ctx, px, pz)) { hx = px; hz = pz; break; }
    }
    S.maigo = { x, z, hx, hz, st: 'wait' };
  },
  tick(ctx, ev, dt) {
    const { S, stage } = ctx;
    const m = S.maigo;
    if (!m) return;
    const p = S.player;
    if (m.st === 'wait') {
      // 主人公が 1.4 より近づいたら付いてくる。
      if (Math.hypot(p.x - m.x, p.z - m.z) < WAIT_D) {
        m.st = 'follow';
        sfx(S, 'maigo');
      }
      return;
    }
    if (m.st === 'home') {
      // 着いてから 1.5 秒後に出来事を終える (t を終わりの時刻まで進める)。
      ev.homeT += dt;
      if (ev.homeT >= HOME_WAIT) S.event.t = WARN + ev.dur;
      return;
    }
    // follow: 主人公の 1.1 後ろ (主人公からこの子への向き) へ動く。
    const dx = m.x - p.x, dz = m.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    const tx = p.x + (dx / d) * BEHIND;
    const tz = p.z + (dz / d) * BEHIND;
    const mx = tx - m.x, mz = tz - m.z;
    const md = Math.hypot(mx, mz);
    if (md > 0.0001) {
      const step = Math.min(md, V * dt);
      m.x += (mx / md) * step;
      m.z += (mz / md) * step;
    }
    if (stage.edge) stage.edge(ctx, m, R);
    // おうちの印に着いた。
    if (Math.hypot(m.x - m.hx, m.z - m.hz) < HOME_D) {
      m.st = 'home';
      ev.homeT = 0;
      S.event.perfect = true;
      // 床のねじを全部集める (吸い寄せ缶と同じ pull の目印)。
      for (let i = 0; i < S.screws.length; i++) S.screws[i].pull = true;
      S.hp = Math.min(S.maxHp, S.hp + HEAL);
      S.score += SCORE;
      sfx(S, 'home', 1, m.x, m.z);
    }
  },
  end(ctx, ev) {
    ctx.S.maigo = null;
  },
};