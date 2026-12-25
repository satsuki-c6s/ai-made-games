// camera.js - 追走カメラ (I19): 滑らかに追う・速さで画角を広げる・加速で引く・ぶつかると揺れる・ゴールで前のへ回り込む
// DOM を触らない純粋モジュール (node のテストからそのまま読める)。
import * as THREE from 'three';

export const BASE_FOV = 62;        // 基本の画角 (度)
export const FOV_SPEED_GAIN = 7;   // 最高速のときまで +7 度広がる
export const BOOST_PULL = 2.2;     // 加速中に後方へ引く量 (m)
export const GOAL_DIST = 5.5;      // ゴールカメラ: カートとの距離 (m)
export const SHAKE_DECAY = 5.5;    // 揺れの減衰 (1/s)

const _v = new THREE.Vector3();

export class ChaseCamera {
  constructor() {
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.fwd = new THREE.Vector3(0, 0, 1); // 滑らかな進行方向
    this.shakeAmp = 0;   // ぶつかりの揺れ (m・減衰する)
    this.boostPull = 0;  // 加速の引き (-1..1・滑らか)
    this.fov = BASE_FOV; // 今の画角
    this.goalT = 0;      // ゴールしてからの時間 (s)
    this.seeded = false; // pos/look を初期化したか
  }

  // 走り直し (startCountdown から)。camera を渡すと今のカメラ位置から滑らかに降りる
  reset(camera) {
    this.shakeAmp = 0;
    this.boostPull = 0;
    this.goalT = 0;
    this.seeded = false;
    if (camera) {
      this.pos.copy(camera.position);
      this.seeded = true;
    }
  }

  // ぶつかった時の揺れ (main の kartCollisions から・プレイヤーが絡んだ時だけ)
  shake(amp = 0.35) {
    this.shakeAmp = Math.min(0.6, Math.max(this.shakeAmp, amp));
  }

  // kart: { pos, heading, moveHeading, speed, maxSpeed, boostTime, finished }
  // 毎フレーム呼ぶ。camera へ適用するのは apply()。画角が変わった時 true を返す
  // (main が updateProjectionMatrix と粒のスケールの更新に使う)。
  update(dt, kart) {
    if (!Number.isFinite(kart.pos.x + kart.pos.y + kart.pos.z)) return false;
    const speedR = Math.min(1, Math.max(0, kart.speed / (kart.maxSpeed * 1.15)));

    // 滑らかな進行方向: moveHeading を追う (ドリフト中は滑り direction につき・カメラの振れが小さい)
    let mh = kart.moveHeading;
    if (!Number.isFinite(mh)) mh = kart.heading;
    if (!Number.isFinite(mh)) return false;
    _v.set(Math.sin(mh), 0, Math.cos(mh));
    if (!this.seeded) {
      this.fwd.copy(_v);
      this.pos.set(kart.pos.x - _v.x * 7.5, kart.pos.y + 3.6, kart.pos.z - _v.z * 7.5);
      this.look.set(kart.pos.x, kart.pos.y + 1.2, kart.pos.z);
      this.seeded = true;
    } else {
      this.fwd.lerp(_v, 1 - Math.exp(-dt * 5)).normalize();
    }

    // 加速で少し引く (滑らかに)
    this.boostPull += ((kart.boostTime > 0 ? 1 : 0) - this.boostPull) * Math.min(1, dt * 4);

    if (kart.finished) {
      // ゴールでカートの前に回り込む (I19): ゆっくり前へ回ってカートを見る
      this.goalT += dt;
      const orbit = Math.sin(this.goalT * 0.9) * 0.4; // 少し公転して命があるように
      const ang = (Number.isFinite(kart.heading) ? kart.heading : 0) + orbit;
      _v.set(kart.pos.x + Math.sin(ang) * GOAL_DIST, kart.pos.y + 2.1, kart.pos.z + Math.cos(ang) * GOAL_DIST);
      this.pos.lerp(_v, 1 - Math.exp(-dt * 1.7)); // 遅く回り込む
      _v.set(kart.pos.x, kart.pos.y + 1.2, kart.pos.z);
      this.look.lerp(_v, 1 - Math.exp(-dt * 3.2));
    } else {
      // 滑らかに追う (I19): 位置と向きを遅らせて追う (向きは位置より少し速く)
      const dist = 7.5 + Math.max(0, kart.speed) * 0.06 + this.boostPull * BOOST_PULL;
      _v.copy(kart.pos).addScaledVector(this.fwd, -dist);
      _v.y = kart.pos.y + 3.6;
      this.pos.lerp(_v, 1 - Math.exp(-dt * 4.2)); // 位置は遅れて追う
      _v.copy(kart.pos).addScaledVector(this.fwd, 6);
      _v.y = kart.pos.y + 1.2;
      this.look.lerp(_v, 1 - Math.exp(-dt * 6.5)); // 向きも遅れて追う
    }

    // ぶつかりの揺れ (I19): 減衰させながら位置に付け加える
    if (this.shakeAmp > 0.002) {
      this.shakeAmp *= Math.exp(-dt * SHAKE_DECAY);
      this.pos.x += (Math.random() - 0.5) * this.shakeAmp;
      this.pos.y += (Math.random() - 0.5) * this.shakeAmp * 0.7;
      this.pos.z += (Math.random() - 0.5) * this.shakeAmp;
    } else {
      this.shakeAmp = 0;
    }

    // 速さで画角を少し広げる (I19)・加速中も少しだけ
    const wantFov = BASE_FOV + speedR * FOV_SPEED_GAIN + this.boostPull * 2;
    let fovChanged = false;
    if (Math.abs(wantFov - this.fov) > 0.01) {
      this.fov += (wantFov - this.fov) * Math.min(1, dt * 3);
      fovChanged = true;
    }
    return fovChanged;
  }

  // three のカメラへ適用する
  apply(camera) {
    camera.position.copy(this.pos);
    camera.lookAt(this.look);
  }
}