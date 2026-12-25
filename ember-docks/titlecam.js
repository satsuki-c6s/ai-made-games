// titlecam.js — タイトル画面のカメラ (回 28 / I26、回 68 で 2 周目)
// マップの上をゆっくり一周するカメラ。純粋モジュール (DOM に触らない) なので
// tools/title-check.mjs が node で軌道の形をそのまま検査できる。
//
// 軌道の設計 (world.js の数値から):
//   radius 29 ± wobble 3 = 26..32m: 外壁 (35m) の内側 → "マップの上" を一周する。
//     半径をゆっくり変える (wobbleRate 0.5 = 一周の 4 倍の周期) と
//     "真円の軌道" から外れて、回遊している読みになる。
//   height 13 = 一番高い物 (積層コンテナ 5.2 / 外壁 4.5 / 通路 2.2) より十分上
//   speed 0.07 rad/s → 一周 ~90 秒 ("ゆっくり")
//   lookAt は中心 (0, lookY, 0) のまわりを ±lookDrift m だけゆっくり動かす
//     (2 周目): 視点が完全に固定された機械的なパノラマではなく、
//     "街を見渡している" 読みになる。動かしても一周の周期より十分遅く
//     (rate 0.23 / 0.31) して、軌道の揺れとかぶらない周期にする。
//   startAngle: load 時の 1 コマ (main.js の同期描画) が **夕方の光の側** を
//     向く角度。太陽は (-45, 18, -30) 方向なので、カメラは反対側 (0.83, 0.55)
//     から見てはじめて光が画面に入る。
// 高低の揺れ (bob) は周りと別の周期 (bobRate) にして機械的な往復感を出さない。
import * as THREE from 'three';

export const TITLE_ORBIT = {
  radius: 29,
  radiusWobble: 3,      // 半径の揺れ幅 (26..32m)
  radiusWobbleRate: 0.5, // 一周の 4 倍の周期 (機械的でない揺れ)
  height: 13,
  bob: 2.2,
  bobRate: 0.6,
  speed: 0.07,
  lookY: 2.5,           // マップの中央より少し上を見る (地面ではなく街が見える角度)
  lookDrift: 3,         // lookAt の目標の揺れ幅 (m)
  lookDriftRateX: 0.23, // 一周より十分遅い周期
  lookDriftRateZ: 0.31,
  startAngle: 0.585,    // load 時の 1 コマが夕方の光の側を向く角度
};

export function createTitleCam(){
  let t = 0;
  const cam = {
    update(dt, camera){
      t += dt * TITLE_ORBIT.speed;
      const a = t + TITLE_ORBIT.startAngle;
      const r = TITLE_ORBIT.radius +
        Math.sin(a * TITLE_ORBIT.radiusWobbleRate) * TITLE_ORBIT.radiusWobble;
      camera.position.set(
        Math.cos(a) * r,
        TITLE_ORBIT.height + Math.sin(a * TITLE_ORBIT.bobRate) * TITLE_ORBIT.bob,
        Math.sin(a) * r);
      camera.lookAt(
        Math.sin(a * TITLE_ORBIT.lookDriftRateX) * TITLE_ORBIT.lookDrift,
        TITLE_ORBIT.lookY,
        Math.cos(a * TITLE_ORBIT.lookDriftRateZ) * TITLE_ORBIT.lookDrift);
      return cam;
    },
    reset(){ t = 0; },
    get t(){ return t; },
  };
  return cam;
}