// でかモグ (081): 発電所の屋上の途中の大物。大きなドリルの付いた、もぐらのロボ。
// 送風口に飛びこみ、主人公に近い、別の送風口から飛び出す。
// 飛び出した後は、目が回って 2 秒動けない。
// 歩く (2.5 秒) → dive (0.7 秒) → under (1.6 秒) → pop → dizzy (2.0 秒) → 歩く。
//   walk: 主人公へ歩く (walk.js)。
//   dive (0.7 秒): 一番近い送風口 (S.fans) のまん中へ、山なりに飛びこむ。
//     位置は、始めの所 (e.from) から送風口のまん中 (e.to) へまっすぐ。
//   under (1.6 秒): いない間 (e.under = true。工具は当たらない・触れても減らない・
//     磁石やドローンのねらいにしない)。始めに、飛びこんだ物とは別の送風口の
//     うち、主人公に一番近い物を選ぶ (e.to)。0.4 秒たったら、その場所に
//     S.marks の circle (半径 4.6・1.2 秒) と sfx 'digwarn'。
//   pop: 円の中の主人公は 20 減る (hurtPlayer を通す)・普通の敵は 150 減る。
//     大物は、その送風口のまん中に出る。sfx 'digpop'。すぐ dizzy へ。
//   dizzy (2.0 秒): 動かない。その間の減りは 1.5 倍 (guard が dmg * 1.5 を返す)。
// 送風口が warn・blow でも、でかモグには関係ない (blowTick は大物を見除ける)。
// 体力が半分を下回った時に 1 回、コロ 12 体を呼ぶ。
// 大物: 押されない・磁石で遅くならない (boss: true)。
// 屋上 (okujo) の mid だけが出る。ほかの場所の計算は変えない。
// S に新しい名前を足さない (帯は S.marks。S.spawned.dekamogu は okujo の init が作る)。
import { KINDS } from './index.js';
import { segmentAt, sfx } from '../data.js';
import { walk } from './walk.js';
import { hurtPlayer } from '../hurt.js';   // 073a: 当たりの入り口は hurtPlayer の 1 か所だけ

// 081: 数の表。後でこの数だけ直せる様に、ファイルの始めにまとめる。
export const DEKAMOGU = {
  hp: 1250,             // 体力
  r: 1.8,               // 体の半径
  speed: 2.4,           // 歩く速さ
  dmg: 15,              // 体に触れた時の減り (contact)
  screws: 30,           // 直した時のねじ
  points: 1000,         // 直した時の点
  walkT: 2.5,           // 歩く秒
  diveT: 0.7,           // dive の秒 (送風口へ飛びこむ)
  underT: 1.6,          // under の秒 (いない間)
  warnAt: 0.4,          // under の始めから何秒で予告を出すか
  markR: 4.6,           // 飛び出しの円の半径
  markDur: 1.2,         // 円の秒
  popPlayerDmg: 20,     // 円の中の主人公の減り
  popEnemyDmg: 150,     // 円の中の普通の敵の減り
  dizzyT: 2.0,          // dizzy の秒 (目を回して動けない)
  dizzyMul: 1.5,        // dizzy の間の減りの掛け数
  callAt: 0.5,          // 呼ぶ体力の割合 (max に対する。半分を下回ったら 1 回)
  callN: 12,            // 呼ぶコロの数 (体のまわりの輪)
};

// 体力が半分を下回った時に 1 回: コロ 12 体を e のまわり (r + 1.0 の輪) に
// 等しい間で出す。hp は出た時刻の倍率 (spawnEnemy と同じ)。
function callKoro(ctx, e) {
  const { S, stage } = ctx;
  const K = KINDS.koro;
  const mul = segmentAt(S.time, stage.waves)[5];
  for (let i = 0; i < DEKAMOGU.callN; i++) {
    const a = (i / DEKAMOGU.callN) * Math.PI * 2;
    const en = {
      id: ctx.nextId++, kind: 'koro',
      x: e.x + Math.cos(a) * (e.r + 1.0), z: e.z + Math.sin(a) * (e.r + 1.0),
      r: K.r, hp: 0, max: 0, st: 'walk', vx: 0, vz: 0,
    };
    stage.edge(ctx, en, K.r, false);
    en.hp = en.max = Math.round(K.hp * mul);
    S.enemies.push(en);
    S.spawned.koro = (S.spawned.koro ?? 0) + 1;   // 屋上で出す時だけ名前を足す
  }
}

// 一番近い送風口 (S.fans)。無ければ null。
function nearestFan(S, x, z, notId) {
  const fans = S.fans;
  if (fans == null) return null;
  let best = null, bestD = Infinity;
  for (let i = 0; i < fans.length; i++) {
    const f = fans[i];
    if (f.id === notId) continue;
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best;
}

export default {
  id: 'dekamogu', name: 'でかモグ', color: 0xb8763a,   // 081: ドリルの茶 (部品の色)
  hp: DEKAMOGU.hp, r: DEKAMOGU.r, speed: DEKAMOGU.speed, dmg: DEKAMOGU.dmg,
  screws: DEKAMOGU.screws, points: DEKAMOGU.points,
  boss: true,
  move(ctx, e, dt) {
    const S = ctx.S;
    const K = DEKAMOGU;
    // 始めの状態 (spawnBoss は st: 'walk' だけ作る為、ここで作る)。項目ごとに、無い時だけ埋める。
    if (e.stT == null) e.stT = 0;
    if (e.called == null) e.called = false;
    if (e.warned == null) e.warned = false;
    if (e.inId == null) e.inId = -1;       // 飛びこんだ送風口の id (dive の始めに作る)
    // 体力が半分を下回った時に 1 回、コロ 12 体を呼ぶ。
    if (!e.called && e.hp < e.max * K.callAt) { e.called = true; callKoro(ctx, e); }
    e.stT += dt;
    if (e.st === 'walk') {
      // 主人公へ歩く (大波やポンプで押されている間だけは自分で歩かない)。
      walk(ctx, e, dt);
      // 歩く 2.5 秒ごとに dive (一番近い送風口へ飛びこむ)。送風口が無ければ歩くまま。
      if (e.stT >= K.walkT) {
        const f = nearestFan(S, e.x, e.z, -1);
        if (f != null) {
          e.st = 'dive'; e.stT = 0;
          e.inId = f.id;
          e.from = { x: e.x, z: e.z };
          e.to = { x: f.x, z: f.z };
        } else {
          e.stT = 0;
        }
      }
    } else if (e.st === 'dive') {
      // 山なりに飛びこむ (0.7 秒)。位置は e.from から e.to (送風口のまん中) へまっすぐ。
      // (山なりの高さは絵の側が e.stT と e.from・e.to から作る。)
      // (点検などで st だけ仕込んだ時の為: e.from・e.to が無ければ作る。)
      if (e.from == null || e.to == null) {
        const f = nearestFan(S, e.x, e.z, e.inId);
        e.from = { x: e.x, z: e.z };
        e.to = f != null ? { x: f.x, z: f.z } : { x: e.x, z: e.z };
      }
      const u = Math.min(1, e.stT / K.diveT);
      e.x = e.from.x + (e.to.x - e.from.x) * u;
      e.z = e.from.z + (e.to.z - e.from.z) * u;
      if (e.stT >= K.diveT) {
        // 送風口のまん中に着く。いない間 (under) へ。
        e.x = e.to.x; e.z = e.to.z;
        e.under = true;
        e.warned = false;
        // 飛びこんだ物とは別の送風口のうち、主人公に一番近い物を選ぶ。
        const p = S.player;
        const f = nearestFan(S, p.x, p.z, e.inId) ?? nearestFan(S, p.x, p.z, -1);
        e.to = { x: f.x, z: f.z };
        e.st = 'under'; e.stT = 0;
      }
    } else if (e.st === 'under') {
      // いない間 (1.6 秒)。工具は当たらない・触れても減らない・磁石やドローンの
      // ねらいにしない (e.under を見る所が全部見除ける)。
      // (点検などで st だけ仕込んだ時の為: e.to が無ければ一番近い送風口を選ぶ。)
      if (e.to == null) {
        const f = nearestFan(S, e.x, e.z, e.inId) ?? nearestFan(S, e.x, e.z, -1);
        if (f != null) e.to = { x: f.x, z: f.z };
      }
      // 0.4 秒たったら、飛び出す場所に円の印と 'digwarn'。
      if (!e.warned && e.stT >= K.warnAt && e.to != null) {
        e.warned = true;
        S.marks.push({ shape: 'circle', x: e.to.x, z: e.to.z, r: K.markR, t: 0, dur: K.markDur });
        sfx(S, 'digwarn', 1, e.to.x, e.to.z);
      }
      if (e.stT >= K.underT && e.to != null) {
        // pop: 送風口のまん中から飛び出す。
        e.x = e.to.x; e.z = e.to.z;
        e.under = false;
        e.warned = false;
        sfx(S, 'digpop', 1, e.x, e.z);
        // 円の中の主人公は 20 減る (hurtPlayer を通す)。
        const p = S.player;
        if (Math.hypot(p.x - e.x, p.z - e.z) <= K.markR + p.r) hurtPlayer(ctx, K.popPlayerDmg);
        // 円の中の普通の敵は 150 減る。
        const es = S.enemies;
        for (let i = 0; i < es.length; i++) {
          const en = es[i];
          if (en === e || en.march || KINDS[en.kind].boss) continue;
          if (Math.hypot(en.x - e.x, en.z - e.z) <= K.markR + en.r) en.hp -= K.popEnemyDmg;
        }
        // すぐ dizzy へ (目を回して 2.0 秒動けない)。
        e.st = 'dizzy'; e.stT = 0;
      }
    } else if (e.st === 'dizzy') {
      // 動かない (2.0 秒)。その間の減りは 1.5 倍 (guard が返す)。
      if (e.stT >= K.dizzyT) { e.st = 'walk'; e.stT = 0; }
    }
  },
  // 目を回している間 (dizzy) の減りは 1.5 倍 (タテと同じ guard の仕組み)。
  // hurt が返す数を使う (tools/common.js の hit)。ほかの時は元の数 (全部通る)。
  guard(S, e, dmg, src) {
    if (e.st === 'dizzy') return dmg * DEKAMOGU.dizzyMul;
    return dmg;
  },
};