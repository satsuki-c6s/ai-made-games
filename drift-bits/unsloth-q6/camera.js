// camera.js — カメラの追いかた (回 20 / I19)
// ART「カメラ: 滑らかに追う・加速で少し引く・ゴールで回り込む」と
// 「速く走る時の画角の広がり」を 1 か所にまとめる。
//   - 位置と見どころ (lookAt の先) の両方を遅らせて追う (滑らかに追う)
//   - 速さで画角を少し広げる (62° → 最高速で +7°)
//   - 加速 (ドリフト加速・追い風の帆) 中はいったん後ろへ引く
//   - ぶつかると少し揺れる (bumpT が引く間・減衰サイン)
//   - ゴールするとカートの真後ろからゆっくり回って前へ回り込む
// three の camera オブジェクトだけが必要なので node でそのままテストできる。
import * as THREE from 'three';

export const CAM_FOV_BASE = 62;     // 基本の画角 (度)
export const CAM_FOV_SPEED = 7;     // 最高速の時に追加で広がる画角 (度)
export const CAM_BOOST_PULL = 1.8;  // 加速中に引く量 (m)
export const CAM_SHAKE_TIME = 0.6;  // ぶつかり揺れの長さ (秒・bot.js の bumpT と同じ)

export function createChaseCamera(camera, opts = {}) {
  const o = Object.assign({
    back: 6.5,          // カートの真後ろの距離 (m)
    backSpeed: 0.06,    // 速さに伴って引ける量 (m per m/s)
    height: 3.4,        // カートより上の高さ (m)
    lookAhead: 4,       // 見どころはカートの前方 (m)
    lookHeight: 1.2,    // 見どころの高さ (m)
    posRate: 5,         // 位置の追いつき率 (大きいほど即追う)
    lookRate: 6,        // 見どころの追いつき率
    fovSpeed: CAM_FOV_SPEED,
    fovRate: 3,         // 画角の追いつき率
    boostPull: CAM_BOOST_PULL,
    boostRate: 3.2,     // 加速の引き込み/戻りの率
    boostFov: 2.5,      // 加速中にさらに広がる画角 (度)
    boostHeight: 0.45,  // 加速中に少し上がる高さ (m)
    orbitRate: 0.55,    // ゴール回り込みの角速度 (rad/s)
    orbitIn: 0.9,       // 回り込みの混ざる率 (ゴール後)
    orbitOut: 5,        // 追跡へ戻る率 (再開時)
    orbitRadius: 7.6,   // 回り込みの半径 (m)
    orbitHeight: 2.6,   // 回り込みの高さ (m)
    shakeAmp: 0.18,     // ぶつかり揺れの振幅 (m)
    titleRadius: 190,   // タイトルの周回半径
    titleHeight: 55,
    titleRate: 0.12,    // タイトルの周回速度 (rad/s)
  }, opts);

  const camPos = camera.position.clone();
  const lookTarget = camera.position.clone();
  const smoothLook = new THREE.Vector3(0, 5, 0);
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  let fov = camera.fov;
  let boostPull = 0;
  let orbitT = 0;      // 0 = 追跡、1 = ゴールの回り込み
  let orbitAngle = 0;  // 真後ろ (heading + π) からの回り込み角
  let titleAngle = 0;

  function setFov(target, dt, rate) {
    fov += (target - fov) * (1 - Math.exp(-dt * rate));
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  // 追いかたの目標 (ゴールの回り込みを混ぜる前)
  function chaseTargets(p) {
    const sp = Math.abs(p.speed);
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const back = o.back + sp * o.backSpeed + boostPull * o.boostPull;
    camPos.set(
      p.pos.x - fx * back,
      p.pos.y + o.height + boostPull * o.boostHeight,
      p.pos.z - fz * back,
    );
    lookTarget.set(
      p.pos.x + fx * o.lookAhead,
      p.pos.y + o.lookHeight,
      p.pos.z + fz * o.lookAhead,
    );
  }

  function update(dt, time, phase, player) {
    if (phase === 'title') {
      // タイトル: 谷全体をゆっくり周回 (従来どおり)
      titleAngle += dt * o.titleRate;
      camPos.set(Math.cos(titleAngle) * o.titleRadius, o.titleHeight, Math.sin(titleAngle) * o.titleRadius);
      camera.position.lerp(camPos, 1 - Math.exp(-dt * 3));
      smoothLook.set(0, 5, 0);
      camera.lookAt(smoothLook);
      setFov(CAM_FOV_BASE, dt, 6);
      return;
    }
    const p = player;
    const sp = Math.abs(p.speed);

    // ゴールの回り込み: finished になったらゆっくり前へ (約 6 秒で真後ろ → 真前)
    const wantOrbit = p.finished ? 1 : 0;
    orbitT += (wantOrbit - orbitT) * (1 - Math.exp(-dt * (wantOrbit ? o.orbitIn : o.orbitOut)));
    if (orbitT > 0.002) orbitAngle += dt * o.orbitRate * orbitT;
    const blend = orbitT * orbitT * (3 - 2 * orbitT); // smoothstep

    // 加速で引く (ドリフト加速・追い風の帆。出入りはなめらかに)
    const boosting = p.boostTime > 0 || p.sailTime > 0;
    boostPull += ((boosting ? 1 : 0) - boostPull) * (1 - Math.exp(-dt * o.boostRate));

    chaseTargets(p);

    if (blend > 0.001) {
      // 回り込み: 真後ろ (heading + π) からカートのまわりを回って真前へ。
      // 回りながら少しずつ近づく (カートの真前で見せる構図に寄せる)
      const a = p.heading + Math.PI + orbitAngle;
      const R = o.orbitRadius - blend * 1.2;
      tmpA.set(
        p.pos.x + Math.sin(a) * R,
        p.pos.y + o.orbitHeight + blend * 0.6,
        p.pos.z + Math.cos(a) * R,
      );
      camPos.lerp(tmpA, blend);
      tmpB.set(p.pos.x, p.pos.y + 1.1, p.pos.z); // 見どころはカートそのもの
      lookTarget.lerp(tmpB, blend);
    }

    // 位置と見どころの両方を遅らせて追う (滑らかに追う)
    camera.position.lerp(camPos, 1 - Math.exp(-dt * o.posRate));
    smoothLook.lerp(lookTarget, 1 - Math.exp(-dt * o.lookRate));
    camera.lookAt(smoothLook);

    // ぶつかり揺れ (bumpT は当たってから 0.6 秒。減衰する細かい振動)
    if (p.bumpT > 0) {
      const k = Math.min(p.bumpT / CAM_SHAKE_TIME, 1);
      const amp = k * k * o.shakeAmp;
      camera.position.x += Math.sin(time * 51.3) * amp;
      camera.position.y += Math.sin(time * 63.7 + 1.7) * amp * 0.8;
      camera.position.z += Math.sin(time * 44.9 + 3.1) * amp;
    }

    // 画角: 速さで少し広げ、加速中はさらに少し
    setFov(
      CAM_FOV_BASE + Math.min(sp / 26, 1) * o.fovSpeed + boostPull * o.boostFov,
      dt, o.fovRate,
    );
  }

  // 真後ろへ瞬間移動 (再開・走り直しの時。カメラが遠くから飛んでくるのを防ぐ)
  function snapBehind(p) {
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    camera.position.set(p.pos.x - fx * o.back, p.pos.y + o.height, p.pos.z - fz * o.back);
    smoothLook.set(p.pos.x + fx * o.lookAhead, p.pos.y + o.lookHeight, p.pos.z + fz * o.lookAhead);
    camera.lookAt(smoothLook);
    boostPull = 0;
    orbitT = 0;
    orbitAngle = 0;
    fov = CAM_FOV_BASE;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  return {
    update,
    snapBehind,
    // テスト用: 現在の内部状態
    debug() {
      return { fov, boostPull, orbitT, orbitAngle, smoothLook: smoothLook.clone() };
    },
  };
}