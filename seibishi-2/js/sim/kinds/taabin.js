// 大タービン (070): 発電所の屋上の最後の大物。大きな羽根車の大物。
// 歩く → 4.5 秒ごと (体力が半分より下なら 3.5 秒ごと) に 吸う → こま の順で使う。
//   吸う (3.0 秒): 止まる。まん中から 15 メートルの中の物を引きよせる:
//     主人公 1 秒 2.6 メートル (走れば逃げられる)・普通の敵 7 メートル・ねじ 6 メートル。
//     体の表面 (r + その物の r + 0.3) より近くには引かない。終わるとすぐふき飛ばす。
//   ふき飛ばす (1.5 秒。吸うのすぐ後): 始めの 0.35 秒は予告 (S.marks に半径 6 の circle)。
//     その後、円の中の主人公は 20 減って (1 回だけ) 外へ 6 メートル押される (0.35 秒)。
//     円の中の普通の敵は 90 減り、外へ 9 メートル押される。
//   こま (予告 0.8 秒 → 走る 2.2 秒): 主人公へ向かう帯 (はば 5・長さ 16) の予告の後、
//     予告の向きへ 1 秒 9 メートルで走る。場のふちではね返る (向きを反対に・横へ 25 度)。
//     触れた主人公は 22 減る (1 回だけ)・触れた普通の敵は 150 減る (1 回ずつ)。
// 体力が 2/3・1/3 を下回った時に 1 回ずつ、ハネを 12 体呼ぶ (タービンのまわり)。
// 大物: 押されない・磁石で遅くならない・置き直さない (boss: true)。
// 屋上 (okujo) の last だけが出る。ほかの場所の計算は変えない。
// S に新しい名前を足さない (circle/band は S.marks。押しの目印 blowPush は e の上)。
import { KINDS } from './index.js';
import { walk } from './walk.js';
import { segmentAt, sfx } from '../data.js';
import { hurtPlayer } from '../hurt.js';   // 073a: 当たりの入り口は hurtPlayer の 1 か所だけ

// 070: 数の表。後でこの数だけ直せる様に、ファイルの始めにまとめる。
export const TAABIN = {
  hp: 5600,            // 体力
  r: 2.3,              // 体の半径
  speed: 1.2,          // 歩く速さ
  dmg: 15,             // 体に触れた時の減り (contact)
  points: 1000,        // 倒した時の点
  walkEvery: 4.5,      // 歩く間の行動の間隔 (秒)
  walkEveryLow: 3.5,   // 体力が半分より下の時 (秒)
  suckT: 3.0,          // 吸う秒
  suckR: 15,           // 吸う範囲 (まん中から)
  suckPlayer: 2.6,     // 主人公の吸われる速さ (メートル/秒。走れば逃げられる)
  suckEnemy: 7,        // 普通の敵の吸われる速さ
  suckScrew: 6,        // ねじの吸われる速さ
  blowT: 1.5,          // ふき飛ばす秒 (吸うのすぐ後)
  blowTell: 0.35,      // ふき飛ばしの予告 (秒)
  blowR: 6,            // ふき飛ばしの円の半径
  blowDmg: 20,         // 円の中の主人公の減り (1 回だけ)
  blowPush: 6,         // 主人公が外へ押される距離 (メートル)
  blowPushT: 0.35,     // 主人公の押しの秒
  blowEnemyDmg: 90,    // 円の中の普通の敵の減り
  blowEnemyPush: 9,    // 普通の敵が外へ押される距離 (メートル)
  topTell: 0.8,        // こまの予告 (秒)
  topT: 2.2,           // こまが走る秒
  topSpeed: 9,         // こまの走る速さ (メートル/秒)
  bandW: 5,            // こまの帯のはば
  bandLen: 16,         // こまの帯の長さ
  topDmg: 22,          // 触れた主人公の減り (1 回だけ)
  topEnemyDmg: 150,    // 触れた普通の敵の減り (1 回ずつ)
  bounceDeg: 25,       // 場のふちではね返る時の横の角度 (度)
  spin: { walk: 1, suck: 4, blow: -6, top: 9 },   // 羽根の速さ (絵のため)
  callAt: [2 / 3, 1 / 3],   // ハネを呼ぶ体力の割合
  callN: 12,           // 1 回の呼びのハネの数
  callR: 8,            // 呼ぶ場所 (タービンの中心から)
  pattern: ['suck', 'top'],   // 行動の順 (吸うのすぐ後にふき飛ばす)
};

const DEG25 = (25 * Math.PI) / 180;

// ハネを 12 体呼ぶ: タービンのまわり (半径 8)。
function summonHane(ctx, e) {
  const { S, stage, rng } = ctx;
  let n = 0;
  for (let i = 0; i < S.enemies.length; i++) if (!S.enemies[i].march) n++;
  if (n >= 200) return;   // 上限。いっぱいの時は出さない
  const K = KINDS.hane;
  const mul = segmentAt(S.time, stage.waves)[5];
  for (let i = 0; i < TAABIN.callN; i++) {
    const a = (i / TAABIN.callN) * Math.PI * 2 + rng() * 0.5;
    const en = {
      id: ctx.nextId++, kind: 'hane',
      x: e.x + Math.cos(a) * TAABIN.callR, z: e.z + Math.sin(a) * TAABIN.callR,
      r: K.r, hp: 0, max: 0, st: 'walk', vx: 0, vz: 0,
    };
    stage.edge(ctx, en, K.r, true);
    en.hp = en.max = Math.round(K.hp * mul);   // 出た時刻の倍率 (spawnEnemy と同じ)
    S.enemies.push(en);
    S.spawned.hane++;
  }
}

// 吸う: 主人公・普通の敵・ねじを、まん中へ引きよせる
// (体の表面 r + その物の r + 0.3 より近くには引かない)。
function suckTick(ctx, e, dt) {
  const S = ctx.S;
  const K = TAABIN;
  // 主人公: 1 秒 2.6 メートル (走れば逃げられる)。
  const p = S.player;
  let dx = e.x - p.x, dz = e.z - p.z;
  let d = Math.hypot(dx, dz);
  const minP = e.r + p.r + 0.3;
  if (d > minP && d <= K.suckR) {
    const nd = Math.max(minP, d - K.suckPlayer * dt);
    p.x = e.x - (dx / d) * nd;
    p.z = e.z - (dz / d) * nd;
    ctx.stage.edge(ctx, p, p.r, false);
  }
  // 普通の敵: 1 秒 7 メートル (集まる。まとめて直せる)。
  for (let i = 0; i < S.enemies.length; i++) {
    const en = S.enemies[i];
    if (en === e || en.march || KINDS[en.kind].boss) continue;
    if (en.flyT > 0) continue;   // 空を飛んでいる物は引かない
    dx = e.x - en.x; dz = e.z - en.z;
    d = Math.hypot(dx, dz);
    const minD = e.r + en.r + 0.3;
    if (d > minD && d <= K.suckR) {
      const nd = Math.max(minD, d - K.suckEnemy * dt);
      en.x = e.x - (dx / d) * nd;
      en.z = e.z - (dz / d) * nd;
      ctx.stage.edge(ctx, en, en.r, true);
    }
  }
  // ねじ: 1 秒 6 メートル (ねじの r は 0)。
  const sc = S.screws;
  for (let i = 0; i < sc.length; i++) {
    const s = sc[i];
    dx = e.x - s.x; dz = e.z - s.z;
    d = Math.hypot(dx, dz);
    const minD = e.r + 0.3;
    if (d > minD && d <= K.suckR) {
      const nd = Math.max(minD, d - K.suckScrew * dt);
      s.x = e.x - (dx / d) * nd;
      s.z = e.z - (dz / d) * nd;
    }
  }
}

// ふき飛ばし (予告の後の 1 回): 円の中の主人公と普通の敵。
function blowHit(ctx, e) {
  const S = ctx.S;
  const K = TAABIN;
  // 主人公: 20 減って (1 回だけ) 外へ 6 メートル (0.35 秒。e.blowPush)。
  const p = S.player;
  let dx = p.x - e.x, dz = p.z - e.z;
  let d = Math.hypot(dx, dz);
  if (d <= K.blowR + p.r) {
    hurtPlayer(ctx, K.blowDmg);
    if (d <= 1e-6) { const a = ctx.rng() * Math.PI * 2; dx = Math.cos(a); dz = Math.sin(a); d = 1; }
    dx /= d; dz /= d;
    e.blowPush = {
      t: K.blowPushT, x0: p.x, z0: p.z,
      x1: p.x + dx * K.blowPush, z1: p.z + dz * K.blowPush,
    };
  }
  // 普通の敵: 90 減って外へ 9 メートル。
  for (let i = 0; i < S.enemies.length; i++) {
    const en = S.enemies[i];
    if (en === e || en.march || KINDS[en.kind].boss) continue;
    dx = en.x - e.x; dz = en.z - e.z;
    d = Math.hypot(dx, dz);
    if (d > K.blowR + en.r) continue;
    en.hp -= K.blowEnemyDmg;
    if (d <= 1e-6) { const a = ctx.rng() * Math.PI * 2; dx = Math.cos(a); dz = Math.sin(a); d = 1; }
    en.x += (dx / d) * K.blowEnemyPush;
    en.z += (dz / d) * K.blowEnemyPush;
    ctx.stage.edge(ctx, en, en.r, true);
  }
}

export default {
  id: 'taabin', name: '大タービン', color: 0x35b6c9,   // 070: 羽根車のような青緑 (部品の色)
  hp: TAABIN.hp, r: TAABIN.r, speed: TAABIN.speed, dmg: TAABIN.dmg,
  screws: 0, points: TAABIN.points,
  boss: true,
  move(ctx, e, dt) {
    const S = ctx.S;
    const K = TAABIN;
    // 始めの状態 (spawnBoss は 'last'・'ikari' だけ初期化する為、ここで作る)。
    if (e.bossT == null) {
      e.bossT = K.walkEvery; e.pat = 0; e.stT = 0;
      e.callA = false; e.callB = false;
      e.spin = K.spin.walk; e.dx = 0; e.dz = 0;
      e.blowDone = false; e.blowPush = null; e.hitP = false;
    }
    // 体力が 2/3・1/3 を下回った時に 1 回ずつ、ハネを 12 体呼ぶ。
    if (!e.callA && e.hp < e.max * K.callAt[0]) { e.callA = true; summonHane(ctx, e); }
    if (!e.callB && e.hp < e.max * K.callAt[1]) { e.callB = true; summonHane(ctx, e); }
    // ふき飛ばしで外へ押されている主人公 (0.35 秒で 6 メートル)。
    const bp = e.blowPush;
    if (bp) {
      bp.t -= dt;
      const u = bp.t <= 0 ? 1 : 1 - bp.t / K.blowPushT;
      const p = S.player;
      p.x = bp.x0 + (bp.x1 - bp.x0) * u;
      p.z = bp.z0 + (bp.z1 - bp.z0) * u;
      ctx.stage.edge(ctx, p, p.r, false);
      if (bp.t <= 0) e.blowPush = null;
    }
    // 031: 港の波に押されている間 (pushT > 0) は行動しない。036: 押し出しポンプも同じ。
    if (e.pushT > 0 || e.jetT > 0) return;
    if (e.st === 'walk') {
      walk(ctx, e, dt);
      e.bossT -= dt;
      if (e.bossT <= 0) {
        const act = K.pattern[e.pat % K.pattern.length];
        e.pat++;
        e.bossT = e.hp < e.max / 2 ? K.walkEveryLow : K.walkEvery;
        if (act === 'suck') {
          // 吸う: 止まって、15 メートルの中の物を引きよせる。終わるとすぐふき飛ばす。
          e.st = 'suck'; e.stT = K.suckT;
          sfx(S, 'suck', 0, e.x, e.z);
        } else {
          // こま: 予告 0.8 秒 (主人公へ向かう帯) → 走る 2.2 秒。
          e.st = 'top'; e.stT = K.topTell + K.topT;
          const ddx = S.player.x - e.x, ddz = S.player.z - e.z;
          const d = Math.hypot(ddx, ddz) || 1;
          e.dx = ddx / d; e.dz = ddz / d;
          e.hitP = false;
          S.marks.push({
            shape: 'band', x: e.x, z: e.z,
            x2: e.x + e.dx * K.bandLen, z2: e.z + e.dz * K.bandLen,
            w: K.bandW, t: 0, dur: K.topTell,
          });
          sfx(S, 'top', 0, e.x, e.z);
        }
      }
    } else if (e.st === 'suck') {
      // 吸う (3.0 秒): 止まる。
      e.stT -= dt;
      suckTick(ctx, e, dt);
      if (e.stT <= 0) {
        // ふき飛ばし (1.5 秒): 始めの 0.35 秒は予告 (半径 6 の円)。
        e.st = 'blow'; e.stT = K.blowT; e.blowDone = false;
        S.marks.push({ shape: 'circle', x: e.x, z: e.z, r: K.blowR, t: 0, dur: K.blowTell });
        sfx(S, 'blow', 0, e.x, e.z);
      }
    } else if (e.st === 'blow') {
      // ふき飛ばし: 予告 (0.35 秒) の後に 1 回だけ当たる。
      e.stT -= dt;
      if (!e.blowDone && e.stT <= K.blowT - K.blowTell) {
        e.blowDone = true;
        blowHit(ctx, e);
      }
      if (e.stT <= 0) e.st = 'walk';
    } else {
      // こま: 始めの 0.8 秒は予告 (止まる)。その後 e.dx・e.dz の向きへ 1 秒 9 メートル。
      e.stT -= dt;
      if (e.stT <= K.topT) {
        const limX = ctx.stage.half.x - e.r;
        const limZ = ctx.stage.half.z - e.r;
        let nx = e.x + e.dx * K.topSpeed * dt;
        let nz = e.z + e.dz * K.topSpeed * dt;
        let hit = false;
        // 場のふちではね返る (向きを反対に)。
        if (nx < -limX) { nx = -limX; e.dx = -e.dx; hit = true; }
        else if (nx > limX) { nx = limX; e.dx = -e.dx; hit = true; }
        if (nz < -limZ) { nz = -limZ; e.dz = -e.dz; hit = true; }
        else if (nz > limZ) { nz = limZ; e.dz = -e.dz; hit = true; }
        if (hit) {
          // 横へ 25 度 (向きは乱数。同じ種なら毎回同じ)。
          const ph = DEG25 * (ctx.rng() < 0.5 ? 1 : -1);
          const c = Math.cos(ph), s = Math.sin(ph);
          const rx = e.dx * c - e.dz * s;
          const rz = e.dx * s + e.dz * c;
          e.dx = rx; e.dz = rz;
        }
        e.x = nx; e.z = nz;
        ctx.stage.edge(ctx, e, e.r, true);
        // 触れた主人公は 22 減る (1 回だけ)。
        const p = S.player;
        if (!e.hitP && Math.hypot(p.x - e.x, p.z - e.z) <= e.r + p.r) {
          e.hitP = true;
          hurtPlayer(ctx, K.topDmg);
        }
        // 触れた普通の敵は 150 減る (1 回のこまで 1 度ずつ)。
        for (let i = 0; i < S.enemies.length; i++) {
          const en = S.enemies[i];
          if (en === e || en.march || KINDS[en.kind].boss) continue;
          if (en.topBy === e.id) continue;
          if (Math.hypot(en.x - e.x, en.z - e.z) <= e.r + en.r) {
            en.topBy = e.id;
            en.hp -= K.topEnemyDmg;
          }
        }
      }
      if (e.stT <= 0) e.st = 'walk';
    }
    // 羽根の速さ (絵のため。今の state に合わせる)。
    e.spin = K.spin[e.st] != null ? K.spin[e.st] : K.spin.walk;
  },
};