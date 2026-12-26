// 大いかり (042): くさりの付いた大きないかりを 1 周ふり回す、6 本足の重機。
// 当たるのは「輪の所」だけ (e.ring: r0 5.0〜r1 7.6)。いかりの先は半径 6.3・大きさ 1.3 の丸。
// 輪の外へ逃げたり、ふところ (体のすぐそば) へ飛びこめば当たらない。
// 歩く → 4 秒ごと (体力が半分より下なら 3 秒ごと) に swing → swing → slam の順で使う。
// 体力が 2/3・1/3 を下回った時に 1 回ずつ、海と反対側の端からコロを 10 体出す。
// いかりが床にささった間 (e.stuck) は動かず、受けるダメージが 1.5 倍。
// 大物: 押されない・磁石で遅くならない・置き直さない (boss: true)。
// 港 (port) の last だけが出る。庭 (yard) の計算は変えない。
import { KINDS } from './index.js';
import { segmentAt, sfx } from '../data.js';
import { hurtPlayer } from '../hurt.js';   // 073a: 当たり (鉄かぶと・フォークリフト・無敵) は hurtPlayer の中

// 042: 数の表。後でこの数だけ直せる様に、ファイルの始めにまとめる。
export const IKARI = {
  hp: 5200,            // 体力
  speed: 1.5,          // 歩く速さ
  dmg: 15,             // 体に触れた時の減り (contact)
  points: 1000,        // 倒した時の点
  walkEvery: 4,        // 歩く間の行動の間隔 (秒)
  walkEveryLow: 3,     // 体力が半分より下の時 (秒)
  tell: 1.1,           // swing の予告 (秒)
  swing: 1.2,          // 1 周ふり回す時間 (秒)
  ring: { r0: 5.0, r1: 7.6 },   // 当たる輪の内側と外側の半径
  tipDist: 6.3,        // 体からいかりの先までの距離
  tipSize: 1.3,        // いかりの先の丸の半径
  swingDmg: 22,        // ふりで主人公が当たる減り (1 回のふりで 1 度だけ)
  swingPush: 4,        // ふでに当たった主人公が外へ押される距離 (メートル)
  swingPushT: 0.3,     // 押しの残り秒
  enemyDmg: 120,       // ふでに当たる普通の敵の減り
  enemyFly: 9,         // 普通の敵が回る向きの外へ飛ぶ距離 (メートル)
  enemyFlyT: 0.6,      // 飛びの残り秒 (pushT と同じ考え)
  slamTell: 0.9,       // slam の予告 (秒)。床に赤い円を出す
  slamMarkR: 2.8,      // slam の赤い円の半径
  slamDmg: 24,         // 円の中の主人公の減り
  slamEnemyDmg: 150,   // 円の中の普通の敵の減り
  stuck: 0.8,          // いかりが床にささっている秒
  stuckMul: 1.5,       // ささっている間、受けるダメージの掛け数
  callAt: [2 / 3, 1 / 3],      // コロを呼ぶ体力の割合
  callN: 10,           // 1 回の呼びのコロの数
  pattern: ['swing', 'swing', 'slam'],   // 行動の順
};

const TAU = Math.PI * 2;

// コロを呼ぶ: 海と反対側の端 (港は左のはし) から 10 体。
function summonKoro(ctx) {
  const { S, stage, rng } = ctx;
  let n = 0;
  for (let i = 0; i < S.enemies.length; i++) if (!S.enemies[i].march) n++;
  if (n >= 200) return;   // 上限。いっぱいの時は出さない
  const K = KINDS.koro;
  const lx = stage.left != null ? stage.left + 2 : -(stage.half.x - 2);
  const mul = segmentAt(S.time, stage.waves)[5];
  for (let i = 0; i < IKARI.callN; i++) {
    const z = -27 + (i / (IKARI.callN - 1)) * 54 + (rng() - 0.5) * 2;
    const e = {
      id: ctx.nextId++, kind: 'koro', x: lx, z,
      r: K.r, hp: 0, max: 0, st: 'walk', vx: 0, vz: 0,
    };
    stage.edge(ctx, e, K.r, true);
    e.hp = e.max = Math.round(K.hp * mul);   // 出た時刻の倍率 (spawnEnemy と同じ)
    S.enemies.push(e);
    S.spawned.koro++;
  }
}

export default {
  id: 'ikari', name: '大いかり',
  hp: IKARI.hp, r: 2.2, speed: IKARI.speed, dmg: IKARI.dmg,
  screws: 0, points: IKARI.points,
  boss: true,
  move(ctx, e, dt) {
    const S = ctx.S;
    const K = IKARI;
    // ささっている間、受けるダメージは 1.5 倍: 前の刻みに受けた減りの半分を足す。
    if (e.stuck > 0 && e.hp < e.hpPrev) e.hp -= (e.hpPrev - e.hp) * (K.stuckMul - 1);
    e.hpPrev = e.hp;
    // 体力が 2/3・1/3 を下回った時に 1 回ずつ、コロを 10 体呼ぶ。
    if (!e.callA && e.hp < e.max * K.callAt[0]) { e.callA = true; summonKoro(ctx); }
    if (!e.callB && e.hp < e.max * K.callAt[1]) { e.callB = true; summonKoro(ctx); }
    // 普通の敵の吹き飛び (回る向きの外へ。pushT と同じ考え。港では海へ落ちる)。
    for (let i = 0; i < S.enemies.length; i++) {
      const en = S.enemies[i];
      if (en.knockT > 0) {
        const sp = en.knockSp * (en.knockT / en.knockDur);
        en.x += en.knockX * sp * dt;
        en.z += en.knockZ * sp * dt;
        en.knockT -= dt;
        ctx.stage.edge(ctx, en, en.r, true);
      }
    }
    // 主人公の押し (ふりに当たった時、外へ 4 メートル・0.3 秒)。
    const pk = S.player.knock;
    if (pk && pk.t > 0) {
      S.player.x += pk.x * pk.sp * dt;
      S.player.z += pk.z * pk.sp * dt;
      pk.t -= dt;
      ctx.stage.edge(ctx, S.player, S.player.r, false);
    }
    // 031: 港の波に押されている間 (pushT > 0) は行動しない (波が運ぶ)。
    if (e.pushT > 0 || e.jetT > 0) return;
    const ddx = S.player.x - e.x, ddz = S.player.z - e.z;
    const d = Math.hypot(ddx, ddz) || 1;
    if (e.st === 'walk') {
      e.x += (ddx / d) * K.speed * dt;
      e.z += (ddz / d) * K.speed * dt;
      ctx.stage.edge(ctx, e, e.r, true);
      // いかりの先 (絵の目印。いつも入れる): 体の右前 3 メートル。
      const fx = ddx / d, fz = ddz / d;
      const rx = fz, rz = -fx;                       // 体の右側
      e.ax = e.x + (fx + rx) * (3 / Math.SQRT2);
      e.az = e.z + (fz + rz) * (3 / Math.SQRT2);
      e.bossT -= dt;
      if (e.bossT <= 0) {
        const act = K.pattern[e.pat % K.pattern.length];
        e.pat++;
        e.bossT = e.hp < e.max / 2 ? K.walkEveryLow : K.walkEvery;
        if (act === 'swing') {
          e.st = 'tell'; e.stT = K.tell;
          e.ring = { r0: K.ring.r0, r1: K.ring.r1 };
          // 始めの向きは主人公の反対側から。回る向きは 1 か -1 (乱数)。
          e.ang = Math.atan2(ddz, ddx) + Math.PI;
          e.dir = ctx.rng() < 0.5 ? 1 : -1;
          e.hitP = false;
          sfx(S, 'chain', 0, e.x, e.z);
        } else {
          // slam の予告: 主人公のいる所を中心に赤い円。いかりは円の上へ。
          e.st = 'slamTell'; e.stT = K.slamTell;
          e.sx = S.player.x; e.sz = S.player.z;
          e.ax = e.sx; e.az = e.sz;
          S.marks.push({ shape: 'circle', x: e.sx, z: e.sz, r: K.slamMarkR, t: 0, dur: K.slamTell });
          sfx(S, 'chain', 0, e.x, e.z);
        }
      }
    } else if (e.st === 'tell') {
      // swing の予告: 止まって、いかりを後ろへ引く。
      e.stT -= dt;
      const pull = e.ang - e.dir * 0.9 * Math.max(0, e.stT / K.tell);
      e.ax = e.x + Math.cos(pull) * K.tipDist;
      e.az = e.z + Math.sin(pull) * K.tipDist;
      if (e.stT <= 0) {
        e.st = 'swing'; e.stT = K.swing; e.hitP = false;
        sfx(S, 'swing', 0, e.x, e.z);
      }
    } else if (e.st === 'swing') {
      // 1 周 (2π): 始めはゆっくり、だんだん速く。角度 = 2π × u²(3 − 2u)。
      e.stT -= dt;
      const u = Math.min(1, Math.max(0, 1 - e.stT / K.swing));
      const ang = e.ang + e.dir * TAU * (u * u * (3 - 2 * u));
      e.ax = e.x + Math.cos(ang) * K.tipDist;
      e.az = e.z + Math.sin(ang) * K.tipDist;
      // 当たるのはいかりの先の丸だけ (輪の外・中は当たらない)。
      if (!e.hitP && Math.hypot(S.player.x - e.ax, S.player.z - e.az) <= K.tipSize + S.player.r) {
        e.hitP = true;
        // 073a: hurtPlayer が 無敵・フォークリフト・鉄かぶと を 1 か所で見る。
        hurtPlayer(ctx, K.swingDmg);
        // 主人公は外へ 4 メートル押される (0.3 秒)。
        let px = S.player.x - e.ax, pz = S.player.z - e.az;
        const pd = Math.hypot(px, pz) || 1;
        px /= pd; pz /= pd;
        S.player.knock = { x: px, z: pz, t: K.swingPushT, sp: K.swingPush / K.swingPushT };
      }
      // 普通の敵: 120 減り、回る向きの外へ 9 メートル飛ぶ (1 回のふりで 1 度だけ)。
      const tx = -Math.sin(ang) * e.dir, tz = Math.cos(ang) * e.dir;
      for (let i = 0; i < S.enemies.length; i++) {
        const en = S.enemies[i];
        if (en === e || en.march || KINDS[en.kind].boss) continue;
        if (en.swungBy === e.id) continue;
        if (Math.hypot(en.x - e.ax, en.z - e.az) <= K.tipSize + en.r) {
          en.swungBy = e.id;
          en.hp -= K.enemyDmg;
          en.knockX = tx; en.knockZ = tz;
          en.knockT = K.enemyFlyT; en.knockDur = K.enemyFlyT;
          en.knockSp = (2 * K.enemyFly) / K.enemyFlyT;
        }
      }
      if (e.stT <= 0) {
        e.st = 'walk';
        e.bossT = e.hp < e.max / 2 ? K.walkEveryLow : K.walkEvery;
      }
    } else if (e.st === 'slamTell') {
      // slam の予告: 赤い円の上でいいかりを待つ (ax・az は円の上)。
      e.stT -= dt;
      if (e.stT <= 0) {
        // いかりが落ちる: 円の中の主人公は 24 減る・普通の敵は 150 減る。
        e.st = 'slam'; e.stuck = K.stuck;
        e.ax = e.sx; e.az = e.sz;
        sfx(S, 'slam', 0, e.sx, e.sz);
        if (Math.hypot(S.player.x - e.sx, S.player.z - e.sz) <= K.slamMarkR + S.player.r) {
          // 073a: hurtPlayer が 無敵・フォークリフト・鉄かぶと を 1 か所で見る。
          hurtPlayer(ctx, K.slamDmg);
        }
        for (let i = 0; i < S.enemies.length; i++) {
          const en = S.enemies[i];
          if (en === e || en.march || KINDS[en.kind].boss) continue;
          if (Math.hypot(en.x - e.sx, en.z - e.sz) <= K.slamMarkR + en.r) en.hp -= K.slamEnemyDmg;
        }
      }
    } else {
      // いかりが床にささったまま (e.stuck): 大物は動かない。0.8 秒後もどる。
      e.stuck -= dt;
      if (e.stuck <= 0) {
        e.stuck = 0;
        e.st = 'walk';
        e.bossT = e.hp < e.max / 2 ? K.walkEveryLow : K.walkEvery;
      }
    }
  },
};