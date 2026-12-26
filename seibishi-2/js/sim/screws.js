// ねじと修理箱の動き (RULES 7)。落ちたねじの跳ねと転がり、吸付时的な弧の目印もここ。
// 取れる数・吸う速さ 14・拾える距離 0.7 は RULES のとおり変えない。
// 跳ねと弧は「描画の目印」字段 (sc.y・sc.fly など) で、計算の決まりは変えない。
// 005: ctx を受け、場の外へ出ない計算は ctx.stage.edge がする。
// 050: 吸い寄せ缶の pull — まっすぐ主人公へ飛ぶ (速さ 8 から 1 秒に 40 ずつ、最大 34)。
import { clamp, sfx } from './data.js';
import { TOOLS } from './tools/index.js';
import { onAir } from './events/housou.js';   // 087a: 場内放送 'screw'

const GRAV = 9;        // 跳ねの重力 (目印の動き。RULES の数ではない)
const BOUNCE = 0.42;   // 床についた時の跳ね返りの割合
const ROLL_F = 2.6;    // 転がりの減り (1 秒あたり)
const ARC = 0.7;       // 弧のいちばん高い所 (目印)

// 017a: 床の近いねじを 1 つの大きなねじにまとめる (mergeScrews)。
const MERGE_EVERY = 30;    // 0.5 秒に 1 回 (30 刻みに 1 回)
const MERGE_DIST = 3.2;    // 主人公から近いねじはまとめない
const CELL = 1.8;          // 床のますの目 (メートル)

export function screwTick(ctx, dt) {
  const { S, stage } = ctx;
  const px = S.player.x, pz = S.player.z;
  // 落ちたねじは少し跳ねて転がる (dropScrew が付けた目印だけ動く)。
  // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。順は従来と同じ。
  for (let i = 0; i < S.screws.length; i++) {
    const sc = S.screws[i];
    if (sc.grow > 0) sc.grow = Math.max(0, sc.grow - dt);   // 017a: 絵のための残り秒
    if (sc.pull) continue;   // 050: 吸い寄せ缶のねじは下の pull の所がまっすぐ運ぶ
    if (sc.fly || sc.rest === true || sc.vh == null) continue;   // 手作業で置いたねじは静止
    sc.vh -= GRAV * dt;
    sc.y += sc.vh * dt;
    if (sc.y <= 0) {
      sc.y = 0;
      sc.vh = -sc.vh * BOUNCE;
      if (sc.vh < 0.8) { sc.vh = 0; sc.vx = 0; sc.vz = 0; sc.rest = true; }
    }
    sc.x += sc.vx * dt; sc.z += sc.vz * dt;
    const f = Math.max(0, 1 - ROLL_F * dt);
    sc.vx *= f; sc.vz *= f;
    // 転がりの角度の目印 (A08 2 周目。描画が回し方を知る為。乱数は消費しない)。
    const spd = Math.hypot(sc.vx, sc.vz);
    if (spd > 0.01) sc.ra = (sc.ra || 0) + spd * dt / 0.165;
    stage.edge(ctx, sc, 0.4, false);
  }
  // 磁石があれば吸う距離も輪の半径になる (RULES 7)。無い時は 2.2 のみ。
  const pull = S.tools.jisyaku > 0 ? TOOLS.jisyaku.ring[S.tools.jisyaku - 1] : 2.2;
  for (let i = S.screws.length - 1; i >= 0; i--) {
    const sc = S.screws[i];
    const d = Math.hypot(sc.x - px, sc.z - pz);
    // 050: 吸い寄せ缶 (pull) — どんなに遠くても主人公へまっすぐ飛ぶ。
    // 速さは 8 から始まって 1 秒に 40 ずつ増える (最大 34)。着いたら (0.7) 今の決まりで拾う。
    if (sc.pull) {
      if (d < 0.7) {
        // 087a: 場内放送 'screw' — 拾った時の数が 2 倍。
        S.exp += sc.n * (onAir(S, 'screw') ? 2 : 1); S.screws.splice(i, 1); sfx(S, 'screw');
        if (sc.n >= 5) {
          S.screwPops.push({ n: sc.n, t: 0.6 });
          if (S.screwPops.length > 4) S.screwPops.shift();
        }
        continue;
      }
      if (sc.pullV == null) sc.pullV = 8;
      sc.x += ((px - sc.x) / d) * sc.pullV * dt;
      sc.z += ((pz - sc.z) / d) * sc.pullV * dt;
      sc.pullV = Math.min(34, sc.pullV + 40 * dt);
      // 弧はやすめる: 地面上をまっすぐ飛ぶ目印にする (乱数は消費しない)。
      sc.y = 0; sc.vh = 0; sc.vx = 0; sc.vz = 0; sc.rest = true; sc.fly = false;
      continue;
    }
    if (d > pull) {
      // 弧の途中で主人公から離れたら、その所からまっすぐ落ちる。
      if (sc.fly) { sc.fly = false; sc.rest = false; sc.vh = 0; sc.vx = 0; sc.vz = 0; }
      continue;
    }
    if (!sc.fly) { sc.fly = true; sc.fd = d; sc.rest = true; sc.vh = 0; }
    if (d < 0.7) {
      // 087a: 場内放送 'screw' — 拾った時の数が 2 倍。
      S.exp += sc.n * (onAir(S, 'screw') ? 2 : 1); S.screws.splice(i, 1); sfx(S, 'screw');
      // 017a: 大きいねじ (n が 5 から) を取ると、主人公の頭の上に数を 1 つ (4 個まで)。
      if (sc.n >= 5) {
        S.screwPops.push({ n: sc.n, t: 0.6 });
        if (S.screwPops.length > 4) S.screwPops.shift();
      }
      continue;
    }
    // 吸付いている間、自分の軸のまわりに回す (目印。乱数は消費しない)。
    sc.ra = (sc.ra || 0) + dt * 22;
    sc.x += ((px - sc.x) / d) * 14 * dt;  // 1 秒に 14 で飛んで来る
    sc.z += ((pz - sc.z) / d) * 14 * dt;
    // 弧をえがいて飛んでくる (RULES 10「飛んできて」)。真ん中がいちばん高い。
    const u = clamp((sc.fd - d) / Math.max(0.3, sc.fd - 0.7), 0, 1);
    sc.y = ARC * Math.sin(Math.PI * u);
  }
  for (let i = S.boxes.length - 1; i >= 0; i--) {
    const b = S.boxes[i];
    if (b.t > 0) { b.t = Math.max(0, b.t - dt); continue; }   // 空から落ちている間
    if (Math.hypot(b.x - px, b.z - pz) <= S.player.r + 0.5) {
      S.hp = Math.min(S.maxHp, S.hp + 30);
      S.boxes.splice(i, 1);
    }
  }
  // 017a: 取り数の表示 (描画の目印) の t を進める。
  for (let i = S.screwPops.length - 1; i >= 0; i--) {
    const p = S.screwPops[i];
    p.t -= dt;
    if (p.t <= 0) S.screwPops.splice(i, 1);
  }
  mergeScrews(ctx);
}

// 017a: 床に止まっていて主人公から MERGE_DIST より遠いねじを、
// 1.8 メートルのますごとに 1 つの大きなねじへまとめる。
// ・n の合計は変えない。乱数は使わない。残るねじは動かさない (grow だけ付ける)。
// ・ますの表 (ctx.mergeCells) と配列の束 (ctx.mergePool) は使い回す (毎回新品を作らない)。
export function mergeScrews(ctx) {
  const { S } = ctx;
  ctx.mergeN++;
  if (ctx.mergeN % MERGE_EVERY !== 0) return;   // 0.5 秒に 1 回だけ
  const screws = S.screws;
  const px = S.player.x, pz = S.player.z;
  const cells = ctx.mergeCells, pool = ctx.mergePool;
  cells.clear();
  for (let i = 0; i < screws.length; i++) {
    const sc = screws[i];
    if (sc.rest !== true || sc.fly) continue;
    if (Math.hypot(sc.x - px, sc.z - pz) <= MERGE_DIST) continue;
    const key = (Math.floor(sc.x / CELL) + 64) * 256 + Math.floor(sc.z / CELL) + 64;
    let arr = cells.get(key);
    if (!arr) { arr = pool.pop() || []; cells.set(key, arr); }
    arr.push(i);
  }
  cells.forEach((arr) => {
    if (arr.length >= 2) {
      // 一番 n の大きい 1 つに、ほかの n を全部足して、ほかを消す。
      let best = arr[0], sum = 0;
      for (let j = 0; j < arr.length; j++) {
        sum += screws[arr[j]].n;
        if (screws[arr[j]].n > screws[best].n) best = arr[j];
      }
      for (let j = 0; j < arr.length; j++) {
        if (arr[j] !== best) screws[arr[j]].gone = true;
      }
      screws[best].n = sum;
      screws[best].grow = 0.25;   // 絵のための残り秒 (毎刻み減らす)
    }
    arr.length = 0;
    pool.push(arr);
  });
  for (let i = screws.length - 1; i >= 0; i--) {
    if (screws[i].gone) { delete screws[i].gone; screws.splice(i, 1); }
  }
}