// 風車谷ドリフト杯 - カメラ (I19)
// 滑らかに追う (位置と向きを遅らせて追う)・速さで画角を広げる・
// 加速で少し引く・ぶつかると揺れる・ゴールでカートの前に回り込む。
import * as THREE from 'three';

const BASE_FOV = 62;      // 基本の画角
const FOV_SPEED = 0.28;   // 速さ 1 m/s ごとの画角の広がり
const FOV_SPEED_MAX = 9;  // 広がりの上限制 (最高速で +9 度)
const FOV_LAG = 2.5;      // 画角が追いつく速さ
const POS_LAG = 4.5;      // 位置の追いつき (従来どおり)
const LOOK_LAG = 6.5;     // 向きの追いつき (位置より速く、でも遅延させる)
const BOOST_BACK = 1.4;   // 加速中に少し引く距離
const BOOST_FOV = 2;      // 加速中に少し広げる画角
const GOAL_SPEED = 0.45;  // ゴール後の回り込み (rad/s)
const GOAL_R = 9.5;       // ゴール後の回り込みの半径
const GOAL_H = 3.2;       // ゴール後のカメラの高さ
const SHAKE_DUR = 0.35;   // 揺れの長さ (秒)

export function createCameraRig(camera) {
  const camPos = new THREE.Vector3(0, 30, 90);
  const camLook = new THREE.Vector3();
  const camLookSm = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  let fov = camera.fov;
  let shakeT = 0;      // 揺れの残り時間
  let shakeAmp = 0;    // 揺れの振幅
  let goalAngle = 0;   // ゴール後の回り込み角
  let inited = false;  // 初回コマは向きだけ即座に合わせる (タイトルからの丸投げ防止)
  let onFov = null;    // 画角が変わった時の通知 (粒のピクセル換算用)

  // ぶつかった時の揺れ (I19)。amp は最大の振れ幅 (m)。強い揺りほど後から効く。
  function shakeCamera(amp) {
    if (shakeT <= 0) { shakeT = SHAKE_DUR; shakeAmp = amp; }
    else if (amp > shakeAmp) shakeAmp = amp;
  }

  // ゴールで回り込む開始 (I19)。今のカメラの方位から始めるので視点は切れない。
  function beginGoalOrbit(k) {
    goalAngle = Math.atan2(camera.position.x - k.pos.x, camera.position.z - k.pos.z);
  }

  function update(dt, k, phase) {
    // 画角: 速さで少し広げる・加速でさらに少し (I19)
    let targetFov = BASE_FOV + Math.min(FOV_SPEED_MAX, Math.max(0, k.speed) * FOV_SPEED);
    if (k.boostTimer > 0) targetFov += BOOST_FOV;
    fov += (targetFov - fov) * (1 - Math.exp(-dt * FOV_LAG));
    if (Math.abs(fov - camera.fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      if (onFov) onFov();
    }

    fwd.set(Math.sin(k.yaw), 0, Math.cos(k.yaw));

    if (phase === 'result' && k.finished) {
      // ゴール: カートの前にゆっくり回り込む (I19)
      goalAngle += dt * GOAL_SPEED;
      camPos.set(
        k.pos.x + Math.sin(goalAngle) * GOAL_R,
        k.pos.y + GOAL_H,
        k.pos.z + Math.cos(goalAngle) * GOAL_R);
      camLook.set(k.pos.x, k.pos.y + 1.0, k.pos.z);
    } else {
      // 後ろ上から追う。速いと少し引く・加速中はさらに少し引く (I19)
      const back = 7.5 + Math.min(2.5, k.speed * 0.06) + (k.boostTimer > 0 ? BOOST_BACK : 0);
      camPos.copy(k.pos).addScaledVector(fwd, -back);
      camPos.y = k.pos.y + 4.3;
      camLook.copy(k.pos).addScaledVector(fwd, 5);
      camLook.y += 1.4;
    }

    // 滑らかに追う (I19): 位置も向き (注視点) も遅らせて追う。
    // 初回コマは注視点だけ即座に揃える (タイトルからの視点の丸投げを防ぐ)。
    camera.position.lerp(camPos, 1 - Math.exp(-dt * POS_LAG));
    if (!inited) { camLookSm.copy(camLook); inited = true; }
    else camLookSm.lerp(camLook, 1 - Math.exp(-dt * LOOK_LAG));
    camera.lookAt(camLookSm);

    // ぶつかった時の揺れ (I19): 減衰するジッター。位置とロールに少しだけ。
    if (shakeT > 0) {
      shakeT -= dt;
      const t = Math.max(0, shakeT / SHAKE_DUR);
      const a = shakeAmp * t * t;
      camera.position.x += (Math.random() - 0.5) * a;
      camera.position.y += (Math.random() - 0.5) * a * 0.6;
      camera.position.z += (Math.random() - 0.5) * a;
      camera.rotation.z += (Math.random() - 0.5) * a * 0.05;
    }
  }

  return {
    update, shakeCamera, beginGoalOrbit,
    setOnFov(fn) { onFov = fn; },
    get fov() { return fov; },
  };
}