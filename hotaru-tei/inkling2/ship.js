import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { woodTexture, glowTexture } from './textures.js';

// 航跡のテクスチャ (白のグラデーション・端をフェード)
function wakeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.42)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  // 横端をフェード (柔らかい帯)
  const g2 = ctx.createLinearGradient(0, 0, 64, 0);
  g2.addColorStop(0, 'rgba(0,0,0,1)');
  g2.addColorStop(0.28, 'rgba(0,0,0,0)');
  g2.addColorStop(0.72, 'rgba(0,0,0,0)');
  g2.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, 64, 64);
  ctx.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 蛍火艇 (オリジナル): 丸みのある船体・明るい甲板・船尾の灯籠・船首の小灯り
// 屋根 (アーチ型の小さなキャノピー)・マストと旗・櫂・航跡
export function createShip() {
  const group = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.82, metalness: 0.05 });
  const deckMat = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xc9a06a, roughness: 0.85, metalness: 0 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.7, metalness: 0.3 });
  const rimMat = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0x3a2a1c, roughness: 0.78, metalness: 0.08 });
  const canvasMat = new THREE.MeshStandardMaterial({
    color: 0xe8d8b0, roughness: 0.9, metalness: 0, side: THREE.DoubleSide,
    emissive: 0x2a1f10, emissiveIntensity: 0.35
  });
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xffb84d, emissive: 0xffa63d, emissiveIntensity: 0.7,
    side: THREE.DoubleSide, roughness: 0.8, metalness: 0
  });

  // 船体 (長さ 2.5・幅 1.15・高さ 0.55)
  const hull = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.55, 2.5, 4, 0.22), woodMat);
  hull.position.y = 0.32;
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // 船縁 (ガンウェル) — 甲板の外周に沿った細い縁
  const rim = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.14, 2.2, 3, 0.06), rimMat);
  rim.position.y = 0.58;
  rim.castShadow = true;
  group.add(rim);

  // 船首の尖り
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 8), woodMat);
  bow.rotation.x = Math.PI / 2;
  bow.position.set(0, 0.42, 1.55);
  bow.castShadow = true;
  group.add(bow);

  // 甲板
  const deck = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.16, 2.0, 3, 0.07), deckMat);
  deck.position.y = 0.66;
  deck.castShadow = true;
  group.add(deck);

  // マスト (船首寄りの中央)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 1.32, 6), darkMat);
  mast.position.set(0, 1.38, 0.68);
  mast.castShadow = true;
  group.add(mast);

  // 旗 (マストの先端・琥珀色)
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), flagMat);
  flag.position.set(0.22, 1.94, 0.68);
  flag.castShadow = true;
  group.add(flag);

  // 屋根 (アーチ型の小さなキャノピー・甲板の中央)
  const roofPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.85, 6), darkMat);
  roofPostL.position.set(-0.36, 1.12, -0.12);
  roofPostL.castShadow = true;
  group.add(roofPostL);
  const roofPostR = roofPostL.clone();
  roofPostR.position.x = 0.36;
  group.add(roofPostR);

  const roofGeo = new THREE.CylinderGeometry(0.52, 0.52, 1.05, 14, 1, true, -Math.PI / 2, Math.PI);
  const roof = new THREE.Mesh(roofGeo, canvasMat);
  roof.rotation.x = -Math.PI / 2;
  roof.position.set(0, 1.52, -0.12);
  roof.castShadow = true;
  group.add(roof);
  // 屋根の稜線
  const roofRidge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 1.05), rimMat);
  roofRidge.position.set(0, 2.04, -0.12);
  group.add(roofRidge);

  // 船尾の灯りの柱
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.15, 6), darkMat);
  post.position.set(0, 1.15, -0.95);
  post.castShadow = true;
  group.add(post);

  // 灯籠 (発光する小球 + 籠)
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffb84d, emissive: 0xffa63d, emissiveIntensity: 2.6, roughness: 0.4
  });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), lanternMat);
  lantern.position.set(0, 1.78, -0.95);
  group.add(lantern);
  const cage = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 6, 14), darkMat);
  cage.rotation.x = Math.PI / 2;
  cage.position.set(0, 1.78, -0.95);
  group.add(cage);
  const cageTop = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.22, 8), darkMat);
  cageTop.position.set(0, 2.06, -0.95);
  group.add(cageTop);

  // 船首の小灯り
  const bowLampMat = new THREE.MeshStandardMaterial({
    color: 0xffb84d, emissive: 0xffa63d, emissiveIntensity: 1.8, roughness: 0.4
  });
  const bowLamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), bowLampMat);
  bowLamp.position.set(0, 0.78, 1.35);
  group.add(bowLamp);

  // 櫂 (左舷・滑る時に外に突き出す)
  const oarGroup = new THREE.Group();
  oarGroup.position.set(-0.5, 0.78, 0.15);
  const oarShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 6), darkMat);
  oarShaft.rotation.z = Math.PI / 2;
  oarShaft.position.set(-0.62, 0, 0);
  oarShaft.castShadow = true;
  oarGroup.add(oarShaft);
  const oarBlade = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.05, 0.55, 2, 0.02), woodMat);
  oarBlade.position.set(-1.28, 0, 0);
  oarBlade.castShadow = true;
  oarGroup.add(oarBlade);
  oarGroup.rotation.z = 0.42;
  oarGroup.rotation.y = 0.25;
  group.add(oarGroup);

  // 灯りの点光源
  const lanternLight = new THREE.PointLight(0xffb84d, 26, 24, 2);
  lanternLight.position.set(0, 1.85, -0.95);
  group.add(lanternLight);

  // 船の周りの柔らかい光の粒 (見栄え)
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffb84d, transparent: true, opacity: 0.4,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  glow.scale.set(3.2, 3.2, 1);
  glow.position.set(0, 1.7, -0.95);
  group.add(glow);

  // 水面に広がる灯りの反射 (見栄え)
  const reflMat = new THREE.MeshBasicMaterial({
    map: glowTexture(), color: 0xffb84d, transparent: true, opacity: 0.2,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const refl = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.6), reflMat);
  refl.rotation.x = -Math.PI / 2;
  refl.position.set(0, 0.75, 0);
  group.add(refl);

  return {
    group,
    lantern, lanternMat, bowLamp, bowLampMat,
    lanternLight, glow,
    glowMat: glow.material,
    reflMat,
    post,
    mast, flag, flagMat,
    roof, roofRidge,
    oarGroup, oarShaft, oarBlade,
    // 状態
    vel: new THREE.Vector3(),
    heading: 0,
    swayT: Math.random() * 10,
    speedNow: 0,
  };
}

// 航跡 (白い泡の帯・船の後ろに広がる)
export function createWake(scene) {
  const geo = new THREE.PlaneGeometry(1.7, 7);
  const mat = new THREE.MeshBasicMaterial({
    map: wakeTexture(), color: 0xffffff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(0, 0.06, -3.5);
  const group = new THREE.Group();
  group.add(mesh);
  scene.add(group);
  return { group, mesh, mat };
}

export function updateWake(wake, ship, dt) {
  const p = ship.group.position;
  wake.group.position.set(p.x, 0, p.z);
  wake.group.rotation.y = ship.heading;
  const speed = ship.speedNow;
  const targetOpacity = Math.min(0.38, speed * 0.055);
  wake.mat.opacity += (targetOpacity - wake.mat.opacity) * Math.min(1, dt * 5);
}

export function updateShip(ship, t, dt, moveX, moveZ, aimAngle, islands, slip, state) {
  const g = ship.group;
  const shoot = state ? state.shoot : 0;
  const slipAmt = state ? state.slip : 0;
  const hurt = state ? state.hurt : 0;

  // 移動: 慣性と水の抵抗
  const len = Math.hypot(moveX, moveZ);
  const MAX_SPEED = 9.6;
  const ACCEL_RATE = 5.0;   // 入力時の加速 (慣性)
  const DRAG_RATE = 1.9;    // 入力なしの水の抵抗
  if (slip && slip.active) {
    // 滑り: 一気に横へ (慣性・抵抗は無視)
    ship.vel.x = slip.dirX * slip.speed;
    ship.vel.z = slip.dirZ * slip.speed;
  } else {
    let targetVX = 0, targetVZ = 0;
    if (len > 0) {
      targetVX = (moveX / len) * MAX_SPEED;
      targetVZ = (moveZ / len) * MAX_SPEED;
    }
    const rate = len > 0 ? ACCEL_RATE : DRAG_RATE;
    ship.vel.x += (targetVX - ship.vel.x) * Math.min(1, dt * rate);
    ship.vel.z += (targetVZ - ship.vel.z) * Math.min(1, dt * rate);
  }

  g.position.x += ship.vel.x * dt;
  g.position.z += ship.vel.z * dt;

  // 壁: 島の岸 + 環礁の外側
  let wallHit = null;
  if (islands) {
    for (const isl of islands) {
      const dx = g.position.x - isl.x;
      const dz = g.position.z - isl.z;
      const d = Math.hypot(dx, dz);
      const minD = isl.r + 1.05;
      if (d < minD) {
        const nx = d > 0.001 ? dx / d : 1;
        const nz = d > 0.001 ? dz / d : 0;
        g.position.x = isl.x + nx * minD;
        g.position.z = isl.z + nz * minD;
        const vInto = ship.vel.x * nx + ship.vel.z * nz;
        if (vInto < 0) {
          ship.vel.x -= vInto * nx;
          ship.vel.z -= vInto * nz;
          if (-vInto > 2.2) wallHit = { x: g.position.x, z: g.position.z, nx, nz };
        }
      }
    }
  }
  // 環礁の外側 (半径 48)
  const d = Math.hypot(g.position.x, g.position.z);
  const maxR = 48;
  if (d > maxR) {
    const nx = g.position.x / d, nz = g.position.z / d;
    g.position.x = nx * maxR;
    g.position.z = nz * maxR;
    const vOut = ship.vel.x * nx + ship.vel.z * nz;
    if (vOut > 0) {
      ship.vel.x -= vOut * nx;
      ship.vel.z -= vOut * nz;
      if (vOut > 2.2) wallHit = { x: g.position.x, z: g.position.z, nx: -nx, nz: -nz };
    }
  }

  // 向き: 狙う向きへ滑らかに (forward = +Z, aimAngle = atan2(ax, az))
  let diff = aimAngle - ship.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  ship.heading += diff * Math.min(1, dt * 8);
  g.rotation.y = ship.heading;

  // 傾き (進む向きへ・前後・左右)
  const forwardX = Math.sin(ship.heading);
  const forwardZ = Math.cos(ship.heading);
  const localFwd = ship.vel.x * forwardX + ship.vel.z * forwardZ;
  const localRight = ship.vel.x * forwardZ - ship.vel.z * forwardX;
  const speedNow = Math.hypot(ship.vel.x, ship.vel.z);
  ship.speedNow = speedNow;

  ship.swayT += dt;
  const sway = ship.swayT;
  // 速度に応じた傾き + 揺れ (速いほど傾く)
  const targetPitch = -localFwd * 0.022 + Math.sin(sway * 1.1) * 0.035;
  const targetRoll = localRight * 0.036 + Math.sin(sway * 1.45) * 0.055;
  g.rotation.x += (targetPitch - g.rotation.x) * Math.min(1, dt * 6);
  g.rotation.z += (targetRoll - g.rotation.z) * Math.min(1, dt * 6);
  // 速いほど少し沈み込み・揺れ
  const bob = Math.sin(sway * 1.7) * 0.13 + Math.sin(sway * 2.6) * 0.045 * Math.min(1, speedNow / 6);
  g.position.y = 0.42 + bob - Math.min(0.05, speedNow * 0.004);

  // 撃つ・滑る・やられる動きを部品に付ける
  // 旗: 撃つ時・滑る時に強く揺れる
  const flagWave = Math.sin(sway * 6.5) * (0.18 + shoot * 0.5 + slipAmt * 0.55)
    + Math.sin(sway * 11.3) * 0.06;
  ship.flag.rotation.y = flagWave;
  ship.flag.rotation.z = Math.sin(sway * 4.2) * 0.12 + slipAmt * 0.35;

  // マスト: 撃つ時に少し前へ傾く
  ship.mast.rotation.x = shoot * 0.12 + Math.sin(sway * 1.3) * 0.02;

  // 屋根: やられる時・滑る時に揺れる
  const roofWobble = Math.sin(sway * 5.2) * (hurt * 0.16 + slipAmt * 0.1);
  ship.roof.rotation.z = roofWobble;
  ship.roofRidge.rotation.z = roofWobble;

  // 櫂: 滑る時に外へ突き出す・やられる時に揺れる
  const oarTarget = 0.42 + slipAmt * 0.55 + hurt * Math.sin(sway * 9.0) * 0.22;
  ship.oarGroup.rotation.z += (oarTarget - ship.oarGroup.rotation.z) * Math.min(1, dt * 10);
  ship.oarGroup.rotation.y = 0.25 + slipAmt * 0.55 + hurt * Math.sin(sway * 7.3) * 0.18;

  return { localFwd, moving: len > 0, wallHit };
}
