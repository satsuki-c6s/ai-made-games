// 倒した時の処理 (002 で core.js から分けた)。計算は 1 字も変えない。
// 005: 場の外へ出ない計算は ctx.stage.edge がする (庭は従来と同じ)。
import { sfx } from './data.js';
import { KINDS } from './kinds/index.js';
import { spawnKillFx } from './fx.js';
import { countFixed } from './fixed.js';   // 096e: 直した数の集計 (js/sim/fixed.js)
import { isMid } from './kinds/roles.js';   // 043b: 大物の見分けは 1 か所から
import { guardHit } from './items/helmet.js';   // 050: 鉄かぶと

export function dropScrew(ctx, x, z, n) {
  const { S, rng } = ctx;
  if (n <= 0) return;
  // 地面のねじは 300 個まで。超えたら一番古い物を消して数を新しい物に足す。
  if (S.screws.length >= 300) n += S.screws.shift().n;
  // 少し跳ねて転がる (描画の目印。乱数は種つきなので同じ種なら毎回同じ)。
  const a = rng() * Math.PI * 2;
  const sp = 0.9 + rng() * 1.1;
  S.screws.push({
    x, z, n,
    y: 0.22 + rng() * 0.18,        // 落ち始める高さ
    vh: 1.6 + rng() * 1.0,         // 上むきの速さ (はねる)
    vx: Math.cos(a) * sp, vz: Math.sin(a) * sp,
    rest: false, fly: false, fd: 0, ra: 0,
  });
}

// 倒した敵: 点・ねじ・どの工具で倒したか(killsBy)。
export function killSweep(ctx) {
  const { S, rng } = ctx;
  let n = 0;
  let fx = null;                                   // 「ガシャ」の場所 (最初に倒れた 1 体)
  // A14 3 周目: for...of はループごとに新品のイテレータを作る。索引ループにする。
  for (let i = 0; i < S.enemies.length; i++) {
    const e = S.enemies[i];
    // 052: はね飛ばしの敵 (flyT > 0) は、体力が 0 より小さくても消さない
    // (着地してからいつもの決まりで消える。直した数には入る)。
    if (e.hp <= 0 && !(e.flyT > 0)) { n++; if (!fx) fx = e; }
  }
  if (n > 0) sfx(S, 'kill', n, fx.x, fx.z);       // 「ガシャ」(1 秒に続けて倒すほど高い)
  let firstFx = true;                              // 衝撃の輪は最初に倒れた 1 体だけに出す
  for (let i = S.enemies.length - 1; i >= 0; i--) {
    const e = S.enemies[i];
    if (e.hp > 0) continue;
    if (e.flyT > 0) continue;   // 052: とんでいる敵は、着陸するまで消さない
    S.enemies.splice(i, 1);
    const K = KINDS[e.kind];
    if (K.onDeath) K.onDeath(ctx, e);   // 038: バクなど (海へ落ちた時は呼ばない)
    if (K.boss) {
      // 大物を倒す: 長い「ガラガラ」と、重さの伝わる画面のゆれ (A11 2 周目)。
      // 乱数は消費しない (乱数列はズレない)。
      sfx(S, 'garagara', 0, e.x, e.z);
      S.shakeT = Math.max(S.shakeT, 0.25);
    }
    S.kills++;
    countFixed(S, e);   // 096e: 直した数を S.fixed にも数える
    if (e.gold) {
      // 083a: 金のゴツが直された: ねじ 40 個がまわり 1〜4 メートルに噴水のように散る + 500 点。
      // (S.kills には上の S.kills++ で 1 足す。bye の間も工具は当たる。)
      // (数は events/kin.js の表と同じ。いつものねじ・点は使わない。perfect は event に付ける。)
      for (let i = 0; i < 40; i++) {
        const a = rng() * Math.PI * 2;
        const d = 1 + rng() * 3;
        dropScrew(ctx, e.x + Math.cos(a) * d, e.z + Math.sin(a) * d, 1);
      }
      S.score += 500;
      if (S.event && S.event.id === 'kin') S.event.perfect = true;
      // 092: 金のゴツも内わけのどれか 1 つに必ず数える (連鎖は変えない)。
      if (e.lastHit === 'blast' && S.blastKills != null) S.blastKills++;
      else if (e.lastHit != null && S.killsBy[e.lastHit] != null) S.killsBy[e.lastHit]++;
      else S.otherKills = (S.otherKills ?? 0) + 1;
      spawnKillFx(S, rng, e, n, firstFx);
      firstFx = false;
      continue;
    }
    S.score += K.points;
    if (e.lastHit === 'blast' && S.blastKills != null) {
      // 038: 爆発で倒した: killsBy ではなく blastKills に数え、連鎖 (S.chain) に足す。
      S.blastKills++;
      S.chain.n++;
      S.chain.t = 0.6;
      // 060: 空気ボンベのはじけ (from: 'tank') は S.tankKills にも数える。
      if (e.blastFrom === 'tank' && S.tankKills != null) S.tankKills++;
    } else {
      // 092: 工具の表に無い物 (大物のいかり・ポンプ・びょう・そのほか) は
      // ねじ飛ばしではなく S.otherKills に数える (始めて使う時に作る)。
      const by = e.lastHit != null && S.killsBy[e.lastHit] != null ? e.lastHit : null;
      if (by != null) S.killsBy[by]++;
      else S.otherKills = (S.otherKills ?? 0) + 1;
    }
    if (isMid(ctx.stage, e.kind)) {
      // つかみクレーン: 3 ずつ 10 個と、修理箱 1 つ(RULES 7)。
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const b = { x: e.x + Math.cos(a) * 1.4, z: e.z + Math.sin(a) * 1.4 };
        ctx.stage.edge(ctx, b, 0.5, true);
        dropScrew(ctx, b.x, b.z, 3);
      }
      S.boxes.push({ x: e.x, z: e.z, t: 0.6 });
    } else {
      dropScrew(ctx, e.x, e.z, K.screws);
    }
    spawnKillFx(S, rng, e, n, firstFx);   // 部品と火花(描画用)
    firstFx = false;
  }
}

export function contact(ctx) {
  const S = ctx.S;
  // 触れた時の減り: 同時に触れた時は一番大きい 1 つだけ。0.7 秒は次が当たらない。
  if (S.inv > 0) return;
  // 052: フォークリフトに乗っている間は、何に当たっても体力は減らない。
  if (S.ride) return;
  // 050: 非常ベル — 止まっている (S.freeze > 0) 敵に触れても体力は減らない。
  if ((S.freeze || 0) > 0) return;
  let worst = 0;
  // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  for (let i = 0; i < S.enemies.length; i++) {
    const e = S.enemies[i];
    // 052: はね飛ばしの敵は、触れても主人公に当たらない。
    if (e.flyT > 0) continue;
    // 058: 地中の敵 (e.under) は、触れても主人公に当たらない。
    if (e.under) continue;
    // 083: 金のゴツ (e.gold) は、触れても主人公に当たらない。
    if (e.gold) continue;
    // 054: バラから分かれたミニは、はじき出されている間 (jetT > 0) 触れても当たらない。
    if (e.jetSafe && e.jetT > 0) continue;
    if (Math.hypot(e.x - S.player.x, e.z - S.player.z) <= S.player.r + e.r) {
      worst = Math.max(worst, KINDS[e.kind].dmg);
    }
  }
  if (worst > 0) {
    // 050: 鉄かぶと — S.guard が残っていれば減らさない (外へ押す + 0.8 秒当たらない + clang)。
    if (guardHit(ctx)) return;
    S.hp -= worst * S.rush;   // 031a: 残業の掛け数は触れた時の減りにも掛ける
    S.inv = 0.7;
    sfx(S, 'hurt');   // 低い「ドン」
  }
}