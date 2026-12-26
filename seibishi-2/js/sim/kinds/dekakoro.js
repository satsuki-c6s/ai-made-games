// でかコロ (073): 港の途中の大物。ボウリングの玉のようにころがる大きなコロ。
// 直すたびに ぽんっと小さなコロに分かれて、体が小さくなる。
// 歩く → 3.6 秒ごとに aim → roll の順で使う。
//   aim (0.9 秒): 止まる。主人公へ向かう band (はば = 体の直径・長さ 18) を S.marks に出す。
//   roll (1.7 秒): 予告の向きへ 1 秒 11 メートルでころがる。遊ぶ場所のふちに当たったら
//     はね返る (向きを反対に)。先に触れた主人公は 16 減る (1 回の roll で 1 度だけ)。
//     触れた普通の敵は 150 減る (でかコロは止まらない)。
// 体力が 2/3・1/3 を下回った時に 1 回ずつ: まわり (r + 1.0 の輪) にコロ 12 体を等しい間で出す
//   (0.5 秒は主人公に触れても減らない。jetSafe・jetT。jetTick が jetT を減らす)。
//   体の半径は 2.0 → 1.65 → 1.3、歩く速さは 2.0 → 2.5 → 3.0。
// 大物: 押されない・磁石で遅くならない・置き直さない (boss: true)。
// 港 (port) の mid だけが出る (つかみクレーンは庭だけ)。ほかの場所の計算は変えない。
// S に新しい名前を足さない (帯は S.marks。S.spawned.dekakoro は port の init が作る)。
import { KINDS } from './index.js';
import { segmentAt, sfx } from '../data.js';
import { hurtPlayer } from '../hurt.js';   // 073a: 当たりの入り口は hurtPlayer の 1 か所だけ

// 073: 数の表。後でこの数だけ直せる様に、ファイルの始めにまとめる。
export const DEKAKORO = {
  hp: 1300,             // 体力
  r: 2.0,               // 体の半径 (step 0)
  speed: 2.0,           // 歩く速さ (step 0)
  dmg: 16,              // 体に触れた時の減り (contact)
  screws: 30,           // 直した時のねじ
  points: 1000,         // 直した時の点
  cycle: 3.6,           // 歩く → aim → roll の 1 回 (秒)
  aimT: 0.9,            // aim の秒 (止まる・予告)
  rollT: 1.7,           // roll の秒
  rollV: 11,            // ころがる速さ (メートル/秒)
  bandLen: 18,          // 予告の帯の長さ
  rollDmg: 16,          // 先に触れた主人公の減り (1 回の roll で 1 度だけ)
  rollEnemyDmg: 150,    // 触れた普通の敵の減り (1 回の roll で 1 体ずつ 1 度)
  splitAt: [2 / 3, 1 / 3],   // 分かれる体力の割合 (max に対する)
  splitN: 12,           // 1 回の分かれのコロの数
  splitSafe: 0.5,       // 分かれたコロが主人公に触れても減らない秒
  rSteps: [2.0, 1.65, 1.3],     // 体の半径 (step 0・1・2)
  speedSteps: [2.0, 2.5, 3.0],  // 歩く速さ (step 0・1・2)
};

// コロ 12 体を e のまわり (r + 1.0 の輪) に等しい間で出す。
// 0.5 秒は主人公に触れても減らない (contact が見る jetSafe・jetT)。
// jetTick (pump.js) が jetT を減らす。jetX・jetZ は 0 (その間はその場に立つ)。
// 港では海へ出られない様に edge は isEnemy = false で挟む (陸の上に置く)。
function splitKoro(ctx, e) {
  const { S, stage } = ctx;
  const K = KINDS.koro;
  const mul = segmentAt(S.time, stage.waves)[5];
  for (let i = 0; i < DEKAKORO.splitN; i++) {
    const a = (i / DEKAKORO.splitN) * Math.PI * 2;
    const en = {
      id: ctx.nextId++, kind: 'koro',
      x: e.x + Math.cos(a) * (e.r + 1.0), z: e.z + Math.sin(a) * (e.r + 1.0),
      r: K.r, hp: 0, max: 0, st: 'walk', vx: 0, vz: 0,
    };
    stage.edge(ctx, en, K.r, false);
    en.hp = en.max = Math.round(K.hp * mul);   // 出た時刻の倍率 (spawnEnemy と同じ)
    en.jetT = DEKAKORO.splitSafe;
    en.jetX = 0; en.jetZ = 0;
    en.jetSafe = true;
    S.enemies.push(en);
    S.spawned.koro = (S.spawned.koro ?? 0) + 1;   // 港で出す時だけ名前を足す
  }
}

export default {
  id: 'dekakoro', name: 'でかコロ', color: 0xd9432f,   // 073: コロより濃い朱 (部品の色)
  hp: DEKAKORO.hp, r: DEKAKORO.r, speed: DEKAKORO.speed, dmg: DEKAKORO.dmg,
  screws: DEKAKORO.screws, points: DEKAKORO.points,
  boss: true,
  move(ctx, e, dt) {
    const S = ctx.S;
    const K = DEKAKORO;
    // 始めの状態 (spawnBoss は st: 'walk' だけ作る為、ここで作る)。
    // 073 直し: 1 つの守り (stT == null) だと、stT: 0 付きや roll だけ
    //  仕込んだ state で作る時 (spawnBoss の 'last'/'ikari' と同じ形) に
    //  spd・dx・rollA・splitN が undefined のまま残り、場所が NaN になったり
    //  分かれが起きなかったりする。項目ごとに、無い時だけ埋める。
    if (e.stT == null) e.stT = 0;
    if (e.dx == null) e.dx = 0;
    if (e.dz == null) e.dz = 1;
    if (e.rollA == null) e.rollA = 0;
    if (e.step == null) e.step = 0;
    if (e.splitN == null) e.splitN = 0;
    if (e.hitP == null) e.hitP = false;
    if (e.shrinkT == null) e.shrinkT = 0;
    if (e.spd == null) e.spd = K.speedSteps[e.step];
    // 絵のため: 分かれた後のつぶれ (毎刻み減らす)。
    if (e.shrinkT > 0) e.shrinkT -= dt;
    // 体力が 2/3・1/3 を下回った時に 1 回ずつ分かれる。体は小さく、速くなる。
    if (e.splitN < 2 && e.hp < e.max * K.splitAt[e.splitN]) {
      e.splitN++;
      e.step = e.splitN;
      e.r = K.rSteps[e.step];
      e.spd = K.speedSteps[e.step];
      e.shrinkT = 0.5;
      splitKoro(ctx, e);
      sfx(S, 'split', 1, e.x, e.z);
    }
    e.stT += dt;
    if (e.st === 'walk') {
      // 主人公へ歩く (大波やポンプで押されている間だけは自分で歩かない。walk.js と同じ)。
      if (!(e.pushT > 0) && !(e.jetT > 0)) {
        const p = S.player;
        const dx = p.x - e.x, dz = p.z - e.z;
        const d = Math.hypot(dx, dz) || 1;
        e.x += (dx / d) * e.spd * dt;
        e.z += (dz / d) * e.spd * dt;
        ctx.stage.edge(ctx, e, e.r, true);
      }
      // 歩く 1.0 秒 (+ aim 0.9 + roll 1.7 = 3.6 秒ごと) に aim へ。
      if (e.stT >= K.cycle - K.aimT - K.rollT) {
        e.st = 'aim'; e.stT = 0;
        const p = S.player;
        const dx = p.x - e.x, dz = p.z - e.z;
        const d = Math.hypot(dx, dz) || 1;
        e.dx = dx / d; e.dz = dz / d;
        e.hitP = false;
        // 主人公へ向かう帯 (はば = 体の直径・長さ 18)。aim の間だけ床にある。
        S.marks.push({
          shape: 'band', x: e.x, z: e.z,
          x2: e.x + e.dx * K.bandLen, z2: e.z + e.dz * K.bandLen,
          w: e.r * 2, t: 0, dur: K.aimT,
        });
        sfx(S, 'rollaim', 1, e.x, e.z);
      }
    } else if (e.st === 'aim') {
      // 止まる (0.9 秒)。終わるところがる。
      if (e.stT >= K.aimT) {
        e.st = 'roll'; e.stT = 0;
        sfx(S, 'roll', 1, e.x, e.z);
      }
    } else if (e.st === 'roll') {
      // 予告の向きへ 1 秒 11 メートルでころがる。ふちに当たったらはね返る。
      const px = e.x, pz = e.z;
      const nx = e.x + e.dx * K.rollV * dt;
      const nz = e.z + e.dz * K.rollV * dt;
      e.x = nx; e.z = nz;
      ctx.stage.edge(ctx, e, e.r, true);
      // 場のふちで挟まれた時だけ、向きを反対にはね返す。
      if (e.x !== nx) e.dx = -e.dx;
      if (e.z !== nz) e.dz = -e.dz;
      // ころがった角度 (進んだ長さ ÷ 半径。絵のため)。
      e.rollA += Math.hypot(e.x - px, e.z - pz) / e.r;
      // 先に触れた主人公は 16 減る (1 回の roll で 1 度だけ)。
      const p = S.player;
      if (!e.hitP && Math.hypot(p.x - e.x, p.z - e.z) <= e.r + p.r) {
        e.hitP = true;
        hurtPlayer(ctx, K.rollDmg);
      }
      // 触れた普通の敵は 150 減る (1 回の roll で 1 体ずつ 1 度)。でかコロは止まらない。
      for (let i = 0; i < S.enemies.length; i++) {
        const en = S.enemies[i];
        if (en === e || en.march || KINDS[en.kind].boss) continue;
        if (en.rollBy === e.id) continue;
        if (Math.hypot(en.x - e.x, en.z - e.z) <= e.r + en.r) {
          en.rollBy = e.id;
          en.hp -= K.rollEnemyDmg;
        }
      }
      if (e.stT >= K.rollT) { e.st = 'walk'; e.stT = 0; }
    }
  },
};