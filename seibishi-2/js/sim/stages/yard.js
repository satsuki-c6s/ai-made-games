// 工場の庭 (005 → 060)。060: 赤い空気ボンベ 6 本 (js/sim/tanks.js)。
// half は場の広さ (まん中から端まで)。edge は場の外へ出ない計算 (前の clampToField と同じ)。
// 096c: アイテムと出来事を出す (はじめての人の場所)。アイテムは港と同じ表、出来事は 2 回だけ。
import { clamp, SEGMENTS } from '../data.js';
import { initTanks, tankTick } from '../tanks.js';

const HALF = { x: 31, z: 31 };

export default {
  id: 'yard', name: '工場の庭',
  half: HALF,
  waves: SEGMENTS,              // 時間の表 (data.js の SEGMENTS)
  mid: 'mid', last: 'last',     // 2:30 と 5:00 の大物の種類
  tail: { koro: 1.6, hane: 0.4, max: 30 },   // 096: 5:00 の後の小さな群れ (最後の大物が場にいる間だけ)
  // 096c: 箱から出るアイテム (港の岸壁と同じ表)。
  items: { pump: 3, battery: 2, magcan: 2, bell: 2, helmet: 2, goldscrew: 1, lift: 2 },
  crateFix: { 3: 'lift' },   // 097i: 2:25 の箱はフォークリフト
  // 096c: 出来事。はじめての人の場所なので、2 回だけです。
  events: { list: ['kin', 'rain', 'torokko'], times: [96, 190] },
  // 019: 敵の出方の波。28 秒〜280 秒の間、20 秒押しよせて 8 秒息つぎ。
  // 全部を平均すると今と同じ数 (20 × 1.28 + 8 × 0.30 = 28)。surge の無い場所では出ない。
  surge: { from: 28, to: 280, push: 20, rest: 8, up: 1.28, down: 0.30 },
  init(ctx) { initTanks(ctx); },          // 060: 空気ボンベ 6 本と S.tankKills
  tick(ctx, dt) { tankTick(ctx, dt); },   // 060: ボンベの計算
  edge(ctx, o, r) {             // 場の外へ出ない (庭は isEnemy を見ない)
    o.x = clamp(o.x, -(HALF.x - r), HALF.x - r);
    o.z = clamp(o.z, -(HALF.z - r), HALF.z - r);
  },
};
