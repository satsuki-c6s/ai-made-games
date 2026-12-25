// titlecam.js — タイトル画面のカメラ (回 28 / I26、回 68 で 2 周目、回 44 で 3 周目)
// マップの上をゆっくり一周するカメラ。純粋モジュール (DOM に触らない) なので
// tools/title-check.mjs が node で軌道の形をそのまま検査できる。
//
// 軌道の設計 (maps/harbor.js の数値から):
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
//
// 回 44 (3 周目) の 2 つの足し算:
//   1) **マップごとの軌道**: createTitleCam(orbit) / setOrbit(orbit) で軌道の引数を
//      渡せる。既定 (TITLE_ORBIT) は港の値。maps/index.js の MAP_TITLE_ORBITS が
//      "マップごとの軌道の台帳" で、マップが増えたらそこへ足す
//      (tools/title-check.mjs が "選べる全部のマップに軌道がある" と
//      "軌道がそのマップの物に当たらない" を検査する)。
//   2) **着地の blend (settle)**: 遊びの視点からタイトル / マップを選ぶ画面へ
//      戻るとき、カメラの位置が軌道の位置へ "瞬間移動" していた (つなぎ目が見える)。
//      beginSettle(camera) で今の視点から TITLE_SETTLE_TIME 秒かけて
//      smoothstep で軌道へ寄せる (位置 lerp + 向き slerp)。初回 load では使わない
//      (main.js が 0 コマ目を軌道の位置で同期描画するため)。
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

// 遊びの視点から軌道への寄りの時間 (秒)。速すぎると "戻る" が読めず、
// 遅すぎるとマップを選ぶ画面の操作感と噛み合わない。1.6 秒で "つなぎ目がない"
// ことが読める量 (検査は推移で見る)。
export const TITLE_SETTLE_TIME = 1.6;

export function createTitleCam(orbit){
  let o = orbit || TITLE_ORBIT;
  let t = 0;
  let settleT = -1; // <0 = 軌道上を回っている。>=0 = 遊びの視点から寄っている
  const fromPos = new THREE.Vector3();
  const fromQuat = new THREE.Quaternion();
  // 軌道の "向き" を算出ための作り物。lookAt は Object3D と camera で "規約が逆"
  // (Object3D.lookAt は +Z を target へ、camera は -Z を target へ向ける) なので、
  // 作り物には Matrix4.lookAt (camera 規約) を直接使う。これで camera に
  // copy した時の forward ((0,0,-1)) が target を向く (検査の dot が 1 になる)。
  const dummy = new THREE.Object3D();
  const target = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const m4 = new THREE.Matrix4();
  const cam = {
    update(dt, camera){
      t += dt * o.speed;
      const a = t + o.startAngle;
      const r = o.radius +
        Math.sin(a * o.radiusWobbleRate) * o.radiusWobble;
      dummy.position.set(
        Math.cos(a) * r,
        o.height + Math.sin(a * o.bobRate) * o.bob,
        Math.sin(a) * r);
      target.set(
        Math.sin(a * o.lookDriftRateX) * o.lookDrift,
        o.lookY,
        Math.cos(a * o.lookDriftRateZ) * o.lookDrift);
      m4.lookAt(dummy.position, target, up);
      dummy.quaternion.setFromRotationMatrix(m4);
      if (settleT >= 0){
        settleT += dt;
        const u = Math.min(1, settleT / TITLE_SETTLE_TIME);
        const e = u * u * (3 - 2 * u); // smoothstep (両端で速度 0 → つなぎ目がない)
        camera.position.lerpVectors(fromPos, dummy.position, e);
        camera.quaternion.slerpQuaternions(fromQuat, dummy.quaternion, e);
        if (u >= 1) settleT = -1;
      } else {
        camera.position.copy(dummy.position);
        camera.quaternion.copy(dummy.quaternion);
      }
      return cam;
    },
    reset(){ t = 0; settleT = -1; },
    // 遊びの視点 (camera の今の位置・向き) から軌道への寄り始める。
    // 呼んだ瞬間の camera は 1 mm も動かない (寄り初めの e = 0 のため)。
    beginSettle(camera){
      fromPos.copy(camera.position);
      fromQuat.copy(camera.quaternion);
      settleT = 0;
    },
    // マップごとの軌道へ切り替える (maps/index.js の MAP_TITLE_ORBITS から)。
    // 位相 t は保つ (軌道の参数が変わっても "回っている途中" を続ける)。
    setOrbit(next){ o = next || TITLE_ORBIT; },
    get orbit(){ return o; },
    get t(){ return t; },
    get settling(){ return settleT >= 0; },
  };
  return cam;
}