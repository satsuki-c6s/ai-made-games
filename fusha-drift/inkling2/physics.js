// カートの走りの計算 (純粋な関数・node でもテストできる)
// 速さ・曲がる・坂・路面の外・最高速などのルールをここにまとめる。
import { heightAt } from './course.js';

export const MAX_SPEED = 38;
export const LAPS = 3;
export const ROAD_HALF_WIDTH = 6.0;
export const SHOULDER_HALF_WIDTH = 7.6;

// 道の状態: 道の中心からの横の距離・路面の種類・前進方向の勾配
export function roadState(cart, samples, tangents) {
  const p = samples[cart.nearestIdx];
  const t = tangents[cart.nearestIdx];
  const dx = cart.x - p.x;
  const dz = cart.z - p.z;
  const lateral = Math.abs(dx * t.z - dz * t.x);
  const fx = Math.sin(cart.heading);
  const fz = Math.cos(cart.heading);
  const fwdH = heightAt(cart.x + fx * 2, cart.z + fz * 2);
  const backH = heightAt(cart.x - fx * 2, cart.z - fz * 2);
  const slope = (fwdH - backH) / 4; // 上りが正
  return {
    lateral,
    slope,
    onRoad: lateral <= ROAD_HALF_WIDTH,
    onShoulder: lateral <= SHOULDER_HALF_WIDTH,
  };
}

// 路面と坂に合わせた最高速 (草では低く・下り坂では少し上がる)
export function maxSpeedFor(st, base = MAX_SPEED) {
  let maxSpeed = base;
  if (!st.onRoad) maxSpeed = st.onShoulder ? 24 : 13;
  if (st.slope < 0) maxSpeed += Math.min(-st.slope * 40, 6);
  return maxSpeed;
}

// 曲がる速さを速さに合わせて変える (速いほど緩く)
export function steerRateFor(speed, base = MAX_SPEED) {
  const speedRatio = Math.min(Math.abs(speed) / base, 1);
  return 3.1 * (1 - 0.62 * speedRatio) * Math.min(Math.abs(speed) / 7, 1);
}

// 加速の立ち上がり (最初は弱く・徐々に強くなる)
export function accelFor(ramp) {
  return 26 * (0.35 + 0.65 * ramp);
}

// 坂の影響 (上りは遅く・下りは速く)
export function slopeDelta(slope) {
  return -slope * 18; // m/s^2
}

// 路面の外では余計に遅くなる (m/s^2)
export function offRoadDrag(st) {
  if (st.onRoad) return 0;
  return st.onShoulder ? 6 : 12;
}

// カートの傾き (道の起伏に沿って傾く)
export function tiltFor(cart) {
  const fx = Math.sin(cart.heading);
  const fz = Math.cos(cart.heading);
  const rx = Math.cos(cart.heading);
  const rz = -Math.sin(cart.heading);
  const fwdH = heightAt(cart.x + fx * 2, cart.z + fz * 2);
  const backH = heightAt(cart.x - fx * 2, cart.z - fz * 2);
  const rightH = heightAt(cart.x + rx * 1.5, cart.z + rz * 1.5);
  const leftH = heightAt(cart.x - rx * 1.5, cart.z - rz * 1.5);
  return {
    pitch: -Math.atan2(fwdH - backH, 4), // 上り下り (正は前が下がる)
    roll: Math.atan2(rightH - leftH, 3), // 横の傾き (正は右が上がる)
  };
}

// ---- ドリフト (Shift を押したまま曲がると滑る) ----
// 滑った時間で火花の色が 3 段に変わり・離すと段に合わせた短い加速がつく。
export const DRIFT_MIN_SPEED = 8; // これより速い時だけ滑れる (m/s)
export const DRIFT_STAGE_THRESHOLDS = [0.45, 1.0]; // 段 2 と段 3 の境 (秒)
export const DRIFT_STEER_MULT = 1.55; // ドリフト中は曲がりやすい
export const DRIFT_DRAG = 3.5; // ドリフト中の余計な減速 (m/s^2)
export const BOOST_TOP_SPEED = 9; // 加速中に上乗せされる最高速 (m/s)

// 滑った時間から段を決める (1〜3)
export function driftStageFor(driftTime) {
  const t = Number(driftTime);
  if (!Number.isFinite(t) || t < 0) return 1;
  if (t < DRIFT_STAGE_THRESHOLDS[0]) return 1;
  if (t < DRIFT_STAGE_THRESHOLDS[1]) return 2;
  return 3;
}

// 離した時の加速の長さ (段が上ほど長い)
export function boostDurationFor(stage) {
  const s = Number(stage);
  if (!Number.isFinite(s) || s < 1) return 0;
  return 0.5 + 0.35 * Math.min(3, Math.round(s));
}

// 加速の強さ (段が上ほど強い)
export function boostAccelFor(stage) {
  const s = Number(stage);
  if (!Number.isFinite(s) || s < 1) return 0;
  return 30 + 8 * Math.min(3, Math.round(s));
}

// ドリフトの状態を進める (純粋関数)
// state: { drifting, driftTime, driftStage, boostTime, boostStage, boosts }
// 引数: driftKey (Shift を押しているか)・steerInput (曲がっている方向)・speed・finished・dt
// 返す: 新しい状態オブジェクト (入力のオブジェクトは変更しない)
export function stepDrift(state, driftKey, steerInput, speed, finished, dt) {
  const next = {
    drifting: !!state.drifting,
    driftTime: Number(state.driftTime) || 0,
    driftStage: Number(state.driftStage) || 0,
    boostTime: Math.max(0, (Number(state.boostTime) || 0) - dt),
    boostStage: Number(state.boostStage) || 0,
    boosts: Number(state.boosts) || 0,
  };
  const canDrift = driftKey && steerInput !== 0 && speed > DRIFT_MIN_SPEED && !finished;
  if (canDrift) {
    if (!next.drifting) {
      next.drifting = true;
      next.driftTime = 0;
      next.driftStage = 1;
    }
    next.driftTime += dt;
    next.driftStage = driftStageFor(next.driftTime);
  } else if (next.drifting) {
    // 離した → 段に合わせた短い加速 (段が上ほど長い)
    next.boostStage = next.driftStage;
    next.boostTime = boostDurationFor(next.boostStage);
    next.boosts += 1;
    next.drifting = false;
    next.driftTime = 0;
    next.driftStage = 0;
  }
  return next;
}
