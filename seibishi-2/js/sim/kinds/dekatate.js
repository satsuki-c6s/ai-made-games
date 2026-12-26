// でかタテ (079): 部品倉庫の途中の大物。大きなタテ。
//   正面からは、ほとんど効きません。どすんと盾を床に刺した後の 2 秒は、前からも効きます。
// 歩く → 3.8 秒ごとに aim → stuck (2 回に 1 回は push)。
//   walk: 主人公へ歩く (walk.js。向き e.face は 1 秒 0.9 ラジアンまで回る)。
//   aim (1.0 秒): 止まって盾を持ち上げる。S.marks に circle (半径 4.2・
//     まん中は体から主人公の向きへ 3.0)。終わりに、円の中の主人公は 20 減る
//     (hurtPlayer を通す)・普通の敵は 150 減る。sfx 'slam'。
//   stuck (2.0 秒): 盾が床に刺さって動けない (e.face も止まる)。
//     この間、盾はどこからでも 1.0 倍 (前のからも効く)。
//   push (0.8 秒の band 予告・はば 4.2・長さ 13 → 1.2 秒、1 秒 9 メートルで
//     盾を前にまっすぐ走る): 触れた主人公は 18 減って (1 回だけ)、横へ 2.5 メートル
//     押される。触れた普通の敵は 150 減る。棚 (racks) は通りぬける。
// 盾 (guard): tate.js と同じ仕組み。正面 ±75 度・src が neji・spana・drone・
//   jisyaku の時だけ dmg × 0.10。stuck の間は 1.0 倍。
// 体力が半分を下回った時に 1 回、タテ 6 体を、体の後ろに半円で呼ぶ。
// 大物: 押されない・磁石で遅くならない (boss: true)。
// 倉庫 (soko) の mid だけが出る。ほかの場所の計算は変えない。
// S に新しい名前を足さない (帯は S.marks。S.spawned.dekatate は soko の init が作る)。
import { KINDS } from './index.js';
import { clamp, segmentAt, sfx } from '../data.js';
import { walk } from './walk.js';
import { hurtPlayer } from '../hurt.js';   // 073a: 当たりの入り口は hurtPlayer の 1 か所だけ

// 079: 数の表。後でこの数だけ直せる様に、ファイルの始めにまとめる。
export const DEKATE = {
  hp: 900,              // 体力 (096a: 1400 → 900)
  r: 1.9,               // 体の半径
  speed: 1.8,           // 歩く速さ
  dmg: 16,              // 体に触れた時の減り (contact)
  screws: 30,           // 直した時のねじ
  points: 1000,         // 直した時の点
  turn: 0.9,            // 向き (e.face) が回る速さ (ラジアン/秒)
  cycle: 3.8,           // 歩く → aim → stuck/push の 1 回 (秒)
  aimT: 1.0,            // aim の秒 (止まる・盾を持ち上げる)
  stuckT: 2.0,          // stuck の秒 (盾が床に刺さる)
  markR: 4.2,           // aim の円の半径
  markOff: 3.0,         // 円のまん中は体から主人公の向きへこの分
  slamDmg: 20,          // 円の中の主人公の減り
  slamEnemyDmg: 150,    // 円の中の普通の敵の減り
  pushAimT: 0.8,        // push の band 予告の秒
  pushT: 1.2,           // push の走る秒
  pushV: 9,             // 走る速さ (メートル/秒)
  pushBandW: 4.2,       // band のはば
  pushBandLen: 13,      // band の長さ
  pushDmg: 18,          // 触れた主人公の減り (1 回の push で 1 度だけ)
  pushSide: 2.5,        // 触れた主人公が横へ押される長さ (メートル)
  pushEnemyDmg: 150,    // 触れた普通の敵の減り (1 回の push で 1 体ずつ 1 度)
  callAt: 0.5,          // 呼ぶ体力の割合 (max に対する。半分を下回ったら 1 回)
  callN: 6,             // 呼ぶタテの数 (体の後ろの半円)
  guardAng: (75 * Math.PI) / 180,   // 盾のはば (ラジアン。差がこれより小さい時だけ受ける)
  block: 0.10,          // 盾で受けた時の damage の掛け数
};
const WALK_T = DEKATE.cycle - DEKATE.aimT - Math.max(DEKATE.stuckT, DEKATE.pushAimT + DEKATE.pushT);
const SFX_T = 0.3;      // 同じ敵の 'guard' の音の間隔 (秒)
const BLOCK_SRC = { neji: 1, spana: 1, drone: 1, jisyaku: 1 };

// 体力が半分を下回った時に 1 回: タテ 6 体を e の後ろ (主人公と反対の向き) の
// 半円 (r + 1.2 の輪) に等しい間で出す。hp は出た時刻の倍率 (spawnEnemy と同じ)。
function callTate(ctx, e) {
  const { S, stage } = ctx;
  const K = KINDS.tate;
  const mul = segmentAt(S.time, stage.waves)[5];
  const back = Math.atan2(e.z - S.player.z, e.x - S.player.x);   // 主人公と反対の向き
  const n = DEKATE.callN;
  for (let i = 0; i < n; i++) {
    const a = back - Math.PI / 2 + (i / (n - 1)) * Math.PI;      // 後ろの半円
    const en = {
      id: ctx.nextId++, kind: 'tate',
      x: e.x + Math.cos(a) * (e.r + 1.2), z: e.z + Math.sin(a) * (e.r + 1.2),
      r: K.r, hp: 0, max: 0, st: 'walk', vx: 0, vz: 0,
    };
    stage.edge(ctx, en, K.r, true);
    en.hp = en.max = Math.round(K.hp * mul);
    S.enemies.push(en);
    S.spawned.tate = (S.spawned.tate ?? 0) + 1;   // 倉庫で出す時だけ名前を足す
  }
}

export default {
  id: 'dekatate', name: 'でかタテ', color: 0x35528c,   // 079: タテより濃い鋼の青 (部品の色)
  hp: DEKATE.hp, r: DEKATE.r, speed: DEKATE.speed, dmg: DEKATE.dmg,
  screws: DEKATE.screws, points: DEKATE.points,
  boss: true,
  move(ctx, e, dt) {
    const S = ctx.S;
    const K = DEKATE;
    // 始めの状態 (spawnBoss は st: 'walk' だけ作る為、ここで作る)。項目ごとに、無い時だけ埋める。
    if (e.stT == null) e.stT = 0;
    if (e.dx == null) e.dx = 0;
    if (e.dz == null) e.dz = 1;
    if (e.alt == null) e.alt = 0;        // 2 回に 1 回 push の目印
    if (e.hitP == null) e.hitP = false;
    if (e.called == null) e.called = false;
    if (e.face == null) e.face = Math.atan2(S.face.z, S.face.x);
    // 盾の光と 'guard' の音の間隔の残り秒 (毎刻み減らす)。
    if (e.guardT > 0) e.guardT = Math.max(0, e.guardT - dt);
    if (e.guardSfx > 0) e.guardSfx = Math.max(0, e.guardSfx - dt);
    // 体力が半分を下回った時に 1 回、タテ 6 体を呼ぶ。
    if (!e.called && e.hp < e.max * K.callAt) { e.called = true; callTate(ctx, e); }
    // 向き: 歩きと aim の間だけ、主人公の方へ 1 秒に 0.9 ラジアンまで (stuck・push は止まる)。
    if (e.st === 'walk' || e.st === 'aim') {
      const want = Math.atan2(S.player.z - e.z, S.player.x - e.x);
      let d = want - e.face;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const max = K.turn * dt;
      e.face += d > max ? max : d < -max ? -max : d;
    }
    e.stT += dt;
    if (e.st === 'walk') {
      // 主人公へ歩く (棚の回りこみは walk.js の target がする。大波やポンプで
      // 押されている間だけは自分で歩かない)。
      walk(ctx, e, dt);
      // 歩く 0.8 秒 (+ aim 1.0 + stuck/push 2.0 = 3.8 秒ごと) に aim へ。
      if (e.stT >= WALK_T) {
        e.st = 'aim'; e.stT = 0;
        const p = S.player;
        const dx = p.x - e.x, dz = p.z - e.z;
        const d = Math.hypot(dx, dz) || 1;
        e.dx = dx / d; e.dz = dz / d;
        e.hitP = false;
        // 円のまん中は、体から主人公の向きへ 3.0。aim の間だけ床にある。
        S.marks.push({
          shape: 'circle', x: e.x + e.dx * K.markOff, z: e.z + e.dz * K.markOff,
          r: K.markR, t: 0, dur: K.aimT,
        });
      }
    } else if (e.st === 'aim') {
      // 止まって盾を持ち上げる (1.0 秒)。終わるところがる (どすん)。
      if (e.stT >= K.aimT) {
        const cx = e.x + e.dx * K.markOff, cz = e.z + e.dz * K.markOff;
        sfx(S, 'slam', 1, e.x, e.z);
        // 円の中の主人公は 20 減る (hurtPlayer を通す)。
        const p = S.player;
        if (Math.hypot(p.x - cx, p.z - cz) <= K.markR + p.r) hurtPlayer(ctx, K.slamDmg);
        // 円の中の普通の敵は 150 減る。
        const es = S.enemies;
        for (let i = 0; i < es.length; i++) {
          const en = es[i];
          if (en === e || en.march || KINDS[en.kind].boss) continue;
          if (Math.hypot(en.x - cx, en.z - cz) <= K.markR + en.r) en.hp -= K.slamEnemyDmg;
        }
        // 2 回に 1 回は push (盾を前にまっすぐ走る)。ほかは stuck (盾を床に刺す)。
        if (e.alt % 2 === 1) {
          e.st = 'push'; e.stT = 0;
          e.face = Math.atan2(e.dz, e.dx);   // 走る向きへ向ける (以降止まる)
          S.marks.push({
            shape: 'band', x: e.x, z: e.z,
            x2: e.x + e.dx * K.pushBandLen, z2: e.z + e.dz * K.pushBandLen,
            w: K.pushBandW, t: 0, dur: K.pushAimT,
          });
        } else {
          e.st = 'stuck'; e.stT = 0;
        }
        e.alt++;
      }
    } else if (e.st === 'stuck') {
      // 盾が床に刺さって動けない (2.0 秒。e.face も止まる。盾は 1.0 倍)。
      if (e.stT >= K.stuckT) { e.st = 'walk'; e.stT = 0; }
    } else if (e.st === 'push') {
      // 予告 0.8 秒 (band は上で出した) → 1.2 秒、1 秒 9 メートルで走る。
      // 棚 (racks) は通りぬける: stage.edge は呼ばず、場のふちでは挟む。
      if (e.stT >= K.pushAimT) {
        e.x += e.dx * K.pushV * dt;
        e.z += e.dz * K.pushV * dt;
        const half = ctx.stage.half;
        e.x = clamp(e.x, -(half.x - e.r), half.x - e.r);
        e.z = clamp(e.z, -(half.z - e.r), half.z - e.r);
        // 触れた主人公は 18 減って (1 回の push で 1 度だけ)、横へ 2.5 メートル押される。
        const p = S.player;
        if (!e.hitP && Math.hypot(p.x - e.x, p.z - e.z) <= e.r + p.r) {
          e.hitP = true;
          hurtPlayer(ctx, K.pushDmg);
          // 横へ: 走っている向きから見て、主人公がいる方へ。
          const side = e.dx * (p.z - e.z) - e.dz * (p.x - e.x) >= 0 ? 1 : -1;
          p.x += -e.dz * side * K.pushSide;
          p.z += e.dx * side * K.pushSide;
          ctx.stage.edge(ctx, p, p.r, false);
        }
        // 触れた普通の敵は 150 減る (1 回の push で 1 体ずつ 1 度)。でかタテは止まらない。
        const es = S.enemies;
        for (let i = 0; i < es.length; i++) {
          const en = es[i];
          if (en === e || en.march || KINDS[en.kind].boss) continue;
          if (en.pushBy === e.id) continue;
          if (Math.hypot(en.x - e.x, en.z - e.z) <= e.r + en.r) {
            en.pushBy = e.id;
            en.hp -= K.pushEnemyDmg;
          }
        }
      }
      if (e.stT >= K.pushAimT + K.pushT) { e.st = 'walk'; e.stT = 0; }
    }
  },
  // 盾: 主人公がいる向きと e.face の差が 75 度より小さく、src が工具の時だけ
  // dmg × 0.10 を返す (hit がその数を体力に入れる)。ほかは元の数 (全部通る)。
  // stuck の間 (盾が床に刺さっている間) は、どこからでも 1.0 倍。
  guard(S, e, dmg, src) {
    if (e.st === 'stuck') return dmg;
    if (!BLOCK_SRC[src]) return dmg;
    if (e.face == null) return dmg;
    const ang = Math.atan2(S.player.z - e.z, S.player.x - e.x);
    let d = ang - e.face;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) >= DEKATE.guardAng) return dmg;
    e.guardT = 0.12;
    S.blocks = (S.blocks ?? 0) + 1;
    if (!(e.guardSfx > 0)) {
      e.guardSfx = SFX_T;
      sfx(S, 'guard', 1, e.x, e.z);
    }
    return dmg * DEKATE.block;
  },
};