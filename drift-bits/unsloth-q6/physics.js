// physics.js — カートの物理 (プレイヤー/ボット共通・回 4 で main.js から分離)
// 速さ・曲がる・滑る・坂・草の上・落ちた時の直し的计算。見た目の更新 (syncMesh) は呼ばない。
import * as THREE from 'three';
import { HALF_WIDTH } from './track.js';
import { createProgressSystem } from './progress.js';

export const MAX_SPEED = 26;
export const ACCEL = 18; // 立ち上がりは強い (最高速で転がり抵抗と釣り合う値に合わせる)
export const BRAKE = 22;
export const TURN_RATE = 2.1;
export const DRIFT_TURN = 1.55; // ドリフト中の追加回転倍率
export const GRASS_SPEED = 9; // 草の上での実質的な最高速 (m/s)
export const SLOPE_ACCEL = 22; // 坂の勾配から速さを変える強さ (登りで減・下りで増)

// ドリフトの段 (滑った秒数で火花の色が 3 段に変わる) と、離した時の加速
export const DRIFT_TIER_TIMES = [0.8, 1.8, 2.8]; // 段 1/2/3 に達する滑った秒数
export const BOOST_TIME = [0, 0.5, 0.9, 1.4]; // 段ごとの加速の長さ (段が上ほど長い)
export const BOOST_SPEED = 7; // 加速中の最高速の増減 (m/s)
export const BOOST_KICK = 2.5; // 加速始めた瞬間の速さの上げ (m/s)

// 落ちた後 (RULES「2 秒ほど遅れる」): 物理を止めて待ち、最後の区切りの地点から
// 少し上から下ろして走り直す
export const FALL_DELAY = 2.0; // 落ちから走り直しまでの秒数
export const RESPAWN_DROP = 4.5; // 走り直し時の道の面からの高さ (m)

// 滑った秒数 → 段 (0〜3)。火花の色や加速の長さはここから決める
export function driftTier(t) {
  if (t >= DRIFT_TIER_TIMES[2]) return 3;
  if (t >= DRIFT_TIER_TIMES[1]) return 2;
  if (t >= DRIFT_TIER_TIMES[0]) return 1;
  return 0;
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// samples / tangents / segLen / N / laps は track.js のコース標本から作る。
// progress (progress.js) が順位の計算 (区切り地点・周・ゴール) を担う。
// 渡さない場合は自分で作る (テスト用)。返り値から取り出せる。
export function createPhysics({ samples, tangents, segLen, N, laps, progress: progressIn }) {
  const progress = progressIn || createProgressSystem({ N, laps, trackLen: N * segLen });
  // 一番近い標本 (前のフレームの idx を手掛かりに近傍だけ調べる)
  function nearestIdx(x, z, hint) {
    let best = Infinity, bestI = hint;
    for (let kk = -30; kk <= 30; kk++) {
      const i = (hint + kk + N * 4) % N;
      const p = samples[i];
      const dx = p.x - x, dz = p.z - z;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; bestI = i; }
    }
    return bestI;
  }

  function lateralDist(k) {
    const p = samples[k.idx];
    const dx = k.pos.x - p.x, dz = k.pos.z - p.z;
    return Math.sqrt(dx * dx + dz * dz);
  }

  // 最後に通った区切りの地点から走り直す (少し上から下ろす。R キーからも使う)
  function respawn(k) {
    const i = progress.cpIdx[k.cp];
    const p = samples[i], t = tangents[i];
    k.pos.set(p.x, p.y + RESPAWN_DROP, p.z);
    k.heading = k.moveAngle = Math.atan2(t.x, t.z);
    k.speed = 0;
    k.idx = i;
    k.fallT = 0;
    k.drifting = false;
    k.driftTime = 0;
    k.spinTime = 0;
    k.boostTime = 0;
    k.steerVis = 0;
    return k;
  }

  // 戻り値: { boosted, fell, respawned } — fell = 落ちたコマ / respawned = 走り直したコマ
  function stepKart(k, dt, input, onFall, raceTime) {
    // 落ちている間: 物理を止めて待つ (見た目の沈みは main.js)。満了で区切りから直し
    if (k.fallT > 0) {
      k.fallT -= dt;
      if (k.fallT <= 0) {
        respawn(k);
        return { boosted: 0, fell: false, respawned: true };
      }
      return { boosted: 0, fell: false, respawned: false };
    }
    // 加速 (ドリフトの離しから): 決められた間だけ最高速が増える
    if (k.boostTime > 0) k.boostTime = Math.max(0, k.boostTime - dt);
    let maxSpeed = MAX_SPEED * (k.isPlayer ? 1 : k.skill) + (k.boostTime > 0 ? BOOST_SPEED : 0);
    // 追い風の帆: 帆が上がっている間 (3 秒) 最高速が上がる
    if (k.sailTime > 0) { k.sailTime = Math.max(0, k.sailTime - dt); maxSpeed += BOOST_SPEED; }
    // 綿毛・干し草に当たった後: 一定時間、最高速が下がる
    if (k.slowTime > 0) { k.slowTime = Math.max(0, k.slowTime - dt); maxSpeed *= 0.55; }
    const ratio = Math.min(Math.abs(k.speed) / maxSpeed, 1); // 最高速に対する比
    // アクセル・ブレーキ (立ち上がりは強く・最高速に近づくほど緩く)
    if (input.throttle > 0) {
      k.speed += ACCEL * input.throttle * (0.5 + 0.5 * (1 - ratio * ratio)) * dt;
    }
    if (input.brake > 0) {
      k.speed -= BRAKE * input.brake * (0.65 + 0.55 * ratio) * dt; // 速いほど強く効く
    }
    k.speed -= k.speed * 0.35 * dt; // 転がりの抵抗
    if (!input.throttle && !input.brake && Math.abs(k.speed) < 0.3) k.speed = 0;
    k.speed = THREE.MathUtils.clamp(k.speed, -7, maxSpeed);

    // 曲がる (速いほど緩く)
    const speedFactor = THREE.MathUtils.clamp(Math.abs(k.speed) / 8, 0, 1) * Math.sign(k.speed || 1);
    const drift = input.drift && Math.abs(input.steer) > 0.2 && k.speed > 9;
    let boosted = 0;
    if (drift) {
      k.driftTime += dt;
    } else if (k.drifting) {
      // 滑りが終わった → 段に合わせた短い加速 (段 1 未満なら加速なし)
      const tier = driftTier(k.driftTime);
      k.driftTime = 0;
      if (tier > 0) {
        boosted = tier;
        k.boostTime = BOOST_TIME[tier];
        k.speed = Math.min(k.speed + BOOST_KICK, maxSpeed);
      }
    }
    k.drifting = drift;
    const relax = 1 / (1 + ratio * ratio * 1.7);
    const rate = TURN_RATE * relax * (drift ? DRIFT_TURN : 1);
    k.heading += input.steer * rate * speedFactor * dt;

    // 進行方向 (ドリフト中は向きに追いつかない)
    const grip = drift ? 2.4 : 9;
    k.moveAngle += wrapAngle(k.heading - k.moveAngle) * Math.min(1, grip * dt);

    // 進む
    const dirX = Math.sin(k.moveAngle), dirZ = Math.cos(k.moveAngle);
    k.pos.x += dirX * k.speed * dt;
    k.pos.z += dirZ * k.speed * dt;

    // 道の上か
    k.idx = nearestIdx(k.pos.x, k.pos.z, k.idx);
    const lat = lateralDist(k);
    if (lat > HALF_WIDTH + 8) {
      // 落ちた (崖の下・川): about 2 秒後に最後の区切りの地点から走り直す
      if (onFall) onFall(k);
      k.fallT = FALL_DELAY;
      k.speed = 0;
      k.drifting = false;
      k.driftTime = 0;
      k.spinTime = 0;
      k.boostTime = 0;
      return { boosted: 0, fell: true, respawned: false };
    } else if (lat > HALF_WIDTH + 0.6) {
      // 路面の外 (草): 強い抵抗で最高速も下がる
      k.speed -= k.speed * (1.2 + Math.abs(k.speed) * 0.09) * dt;
      if (Math.abs(k.speed) > GRASS_SPEED) {
        k.speed = Math.sign(k.speed) * Math.max(GRASS_SPEED, Math.abs(k.speed) - 16 * dt);
      }
    }

    // 坂: 道の勾配で速さが変わる (登りは減速・下りは加速)
    const iUp = (k.idx + 2) % N, iDn = (k.idx - 2 + N) % N;
    const grad = (samples[iUp].y - samples[iDn].y) / (4 * segLen);
    const tS = tangents[k.idx];
    const alongMove = dirX * tS.x + dirZ * tS.z; // 進行方向と道のなす角 (+1 で順走)
    k.speed -= grad * alongMove * SLOPE_ACCEL * dt;

    // 区切り地点と周 (progress.js: 順位の計算。逆走・近道は s に反映されない)
    progress.update(k, k.idx);
    progress.markFinish(k, raceTime);

    // 地面の高さを道的に追わせる
    const p = samples[k.idx];
    k.pos.y += (p.y - k.pos.y) * Math.min(1, 10 * dt);

    // 見た目用の傾き (道の起伏へのピッチ・ブレーキ/アクセルで少し踏み込む)
    const alongHead = Math.sin(k.heading) * tS.x + Math.cos(k.heading) * tS.z;
    const pitchTarget = -Math.atan(grad * alongHead)
      + (input.brake > 0 ? 0.045 : 0) - (input.throttle > 0 ? 0.018 : 0);
    k.pitch += (pitchTarget - k.pitch) * Math.min(1, 7 * dt);

    // 見た目用のステアなめらしさ
    k.steerVis += (input.steer - k.steerVis) * Math.min(1, 8 * dt);

    return { boosted, fell: false, respawned: false };
  }

  return { stepKart, nearestIdx, lateralDist, respawn, progress };
}
