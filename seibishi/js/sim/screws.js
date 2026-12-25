// ねじと修理箱の動き (RULES 7)。落ちたねじの跳ねと転がり、吸付时的な弧の目印もここ。
// 取れる数・吸う速さ 14・拾える距離 0.7 は RULES のとおり変えない。
// 跳ねと弧は「描画の目印」字段 (sc.y・sc.fly など) で、計算の決まりは変えない。
import { FIELD, clamp, sfx, TOOLS } from './data.js';

const GRAV = 9;        // 跳ねの重力 (目印の動き。RULES の数ではない)
const BOUNCE = 0.42;   // 床についた時の跳ね返りの割合
const ROLL_F = 2.6;    // 転がりの減り (1 秒あたり)
const ARC = 0.7;       // 弧のいちばん高い所 (目印)

export function screwTick(S, dt) {
  const px = S.player.x, pz = S.player.z;
  // 落ちたねじは少し跳ねて転がる (dropScrew が付けた目印だけ動く)。
  // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。順は従来と同じ。
  for (let i = 0; i < S.screws.length; i++) {
    const sc = S.screws[i];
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
    sc.x = clamp(sc.x, -(FIELD - 0.4), FIELD - 0.4);
    sc.z = clamp(sc.z, -(FIELD - 0.4), FIELD - 0.4);
  }
  // 磁石があれば吸う距離も輪の半径になる (RULES 7)。無い時は 2.2 のみ。
  const pull = S.tools.jisyaku > 0 ? TOOLS.jisyaku.ring[S.tools.jisyaku - 1] : 2.2;
  for (let i = S.screws.length - 1; i >= 0; i--) {
    const sc = S.screws[i];
    const d = Math.hypot(sc.x - px, sc.z - pz);
    if (d > pull) {
      // 弧の途中で主人公から離れたら、その所からまっすぐ落ちる。
      if (sc.fly) { sc.fly = false; sc.rest = false; sc.vh = 0; sc.vx = 0; sc.vz = 0; }
      continue;
    }
    if (!sc.fly) { sc.fly = true; sc.fd = d; sc.rest = true; sc.vh = 0; }
    if (d < 0.7) { S.exp += sc.n; S.screws.splice(i, 1); sfx(S, 'screw'); continue; }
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
}