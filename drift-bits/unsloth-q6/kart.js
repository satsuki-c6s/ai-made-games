// kart.js — カートと乗り手 (オリジナルの形) を組み立てる
// 同色の静かな部品は mergeGeometries で 1 メッシュにまとめて draw call を抑える。
// 動く部品 (車輪の spin / steer、ハンドル、帽子の風車、乗り手の頭) だけ別グループ。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SKIN = 0xd9a077; // 赤土の明るい変調
const DARK = 0x2b2e31; // 墨の暗い変調
const ACCENT = 0xE9A63B; // 山吹
const TIRE = 0x33373c;

function mat(color, roughness = 0.5, metalness = 0.15) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

//  geometry を変換してから渡す (scale → rotateXYZ → translate)
function place(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  if (sx !== 1 || sy !== 1 || sz !== 1) geo.scale(sx, sy, sz);
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  if (x || y || z) geo.translate(x, y, z);
  return geo;
}

function mergedMesh(geos, material, shadow = true) {
  // RoundedBoxGeometry は index なし・他は index 付きなので、まとめてから非 index に揃える
  const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const mesh = new THREE.Mesh(mergeGeometries(flat), material);
  mesh.castShadow = shadow;
  return mesh;
}

// hatType: 0 三角 / 1 平円 / 2 二つ角 / 3 風車 / 4 一羽
export function buildKart(bodyColor, hatType) {
  const root = new THREE.Group(); // 向き = +z が前
  const body = new THREE.Group(); // 曲がって傾く部分
  root.add(body);

  const bodyMat = mat(bodyColor, 0.35, 0.35);
  const jacketMat = mat(bodyColor, 0.7, 0.05);
  const darkMat = mat(DARK, 0.8, 0.1);
  const accentMat = mat(ACCENT, 0.45, 0.45);
  const skinMat = mat(SKIN, 0.8, 0);
  const tireMat = mat(TIRE, 0.95, 0.05);

  // --- 車体 (曲面や段): 山吹の部品を 1 メッシュに ---
  const chassis = mergedMesh([
    place(new RoundedBoxGeometry(1.25, 0.3, 2.0, 3, 0.1), 0, 0.36, 0),        // 主たらい
    place(new RoundedBoxGeometry(0.72, 0.24, 0.95, 2, 0.08), 0, 0.52, -0.18), // 中央のこぶ (段)
    place(new RoundedBoxGeometry(0.78, 0.2, 0.62, 2, 0.08), 0, 0.33, 1.22),   // ノーズ
    place(new THREE.SphereGeometry(0.4, 12, 10), 0, 0.33, 1.42, 0, 0, 0, 0.95, 0.5, 0.62), // 丸い鼻先
    place(new RoundedBoxGeometry(0.26, 0.24, 1.15, 2, 0.07), 0.7, 0.36, -0.1),   // サイドポンツーン
    place(new RoundedBoxGeometry(0.26, 0.24, 1.15, 2, 0.07), -0.7, 0.36, -0.1),
    place(new THREE.TorusGeometry(0.42, 0.06, 8, 12, Math.PI), 0.78, 0.36, -0.72, 0, Math.PI / 2, 0), // 後フェンダー
    place(new THREE.TorusGeometry(0.42, 0.06, 8, 12, Math.PI), -0.78, 0.36, -0.72, 0, Math.PI / 2, 0),
  ], bodyMat);
  body.add(chassis);

  // 墨の静かな部品 (床・エンジン・バンパー・座席・ステア柱) を 1 メッシュに
  body.add(mergedMesh([
    place(new THREE.BoxGeometry(1.1, 0.08, 1.9), 0, 0.18, 0),                 // 床
    place(new RoundedBoxGeometry(0.62, 0.3, 0.42, 2, 0.06), 0, 0.52, -0.98), // エンジンブロック
    place(new RoundedBoxGeometry(1.0, 0.1, 0.12, 2, 0.04), 0, 0.26, 1.6),    // 前バンパー
    place(new RoundedBoxGeometry(0.62, 0.14, 0.55, 2, 0.05), 0, 0.62, -0.42), // 座席の座面
    place(new RoundedBoxGeometry(0.6, 0.62, 0.14, 2, 0.05), 0, 0.92, -0.7, -0.15), // 背もたれ
    place(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 8), 0, 0.75, 0.49, -0.5), // ステア柱
  ], darkMat));

  // 山吹の静かな部品 (マフラー 2 本)
  body.add(mergedMesh([
    place(new THREE.CylinderGeometry(0.05, 0.06, 0.55, 8), 0.26, 0.62, -1.12, -1.1),
    place(new THREE.CylinderGeometry(0.05, 0.06, 0.55, 8), -0.26, 0.62, -1.12, -1.1),
  ], accentMat));

  // --- ハンドル (丸いステアリング。rotation.z を回して切る) ---
  const steerWheel = new THREE.Group();
  steerWheel.position.set(0, 0.99, 0.36);
  steerWheel.rotation.x = -0.5; // 上端が乗り手側 (−z) に傾く
  {
    const spokes = [new THREE.TorusGeometry(0.19, 0.028, 8, 16)];
    spokes.push(place(new THREE.BoxGeometry(0.36, 0.035, 0.03)));
    spokes.push(place(new THREE.BoxGeometry(0.035, 0.36, 0.03)));
    const rim = new THREE.Mesh(mergeGeometries(spokes), darkMat);
    rim.castShadow = true;
    const hub = new THREE.Mesh(place(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10), 0, 0, 0, Math.PI / 2), accentMat);
    steerWheel.add(rim, hub);
  }
  body.add(steerWheel);

  // --- 車輪 4 本: steer (前だけ回す) → spin (回る) の二段グループ ---
  // 前輪は steer の後に spin が回るので、切ったままでも正しい軸で転がる。
  const WHEEL_R = 0.32;
  const tireGeo = place(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.26, 16), 0, 0, 0, 0, 0, Math.PI / 2);
  const capGeo = mergeGeometries([
    place(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 10), 0, 0, 0, 0, 0, Math.PI / 2), // ハブ
    place(new THREE.BoxGeometry(0.02, 0.34, 0.06), 0.155, 0, 0),  // 外側の十字 (回転が見える)
    place(new THREE.BoxGeometry(0.02, 0.06, 0.34), 0.155, 0, 0),
    place(new THREE.BoxGeometry(0.02, 0.34, 0.06), -0.155, 0, 0),
    place(new THREE.BoxGeometry(0.02, 0.06, 0.34), -0.155, 0, 0),
  ]);
  const wheels = [];
  for (const [x, z, front] of [[0.8, 0.8, true], [-0.8, 0.8, true], [0.8, -0.72, false], [-0.8, -0.72, false]]) {
    const steer = new THREE.Group();
    steer.position.set(x, WHEEL_R, z);
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spin.add(tire, new THREE.Mesh(capGeo, accentMat));
    steer.add(spin);
    body.add(steer);
    wheels.push({ steer, spin, front, r: WHEEL_R });
  }

  // --- 乗り手 ---
  const rider = new THREE.Group();
  rider.position.z = -0.28;
  body.add(rider);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.34, 4, 10), jacketMat);
  torso.position.y = 0.95;
  torso.castShadow = true;
  rider.add(torso);

  // 頭 (グループなので首から傾く)。目も子に入れて一緒に傾げる。
  const head = new THREE.Group();
  head.position.y = 1.42;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), skinMat);
  headMesh.castShadow = true;
  head.add(headMesh);
  head.add(mergedMesh([
    place(new THREE.SphereGeometry(0.035, 8, 6), 0.09, 0.04, 0.2),
    place(new THREE.SphereGeometry(0.035, 8, 6), -0.09, 0.04, 0.2),
  ], darkMat, false));
  rider.add(head);

  // 腕 2 本 (ハンドルまで) + 手袋
  rider.add(mergedMesh([
    place(new THREE.CylinderGeometry(0.055, 0.05, 0.6, 8), 0.24, 1.06, 0.3, 1.75),
    place(new THREE.CylinderGeometry(0.055, 0.05, 0.6, 8), -0.24, 1.06, 0.3, 1.75),
  ], skinMat));
  rider.add(mergedMesh([
    place(new THREE.SphereGeometry(0.07, 8, 6), 0.24, 0.99, 0.62),
    place(new THREE.SphereGeometry(0.07, 8, 6), -0.24, 0.99, 0.62),
  ], darkMat, false));

  // 脚 + ブーツ (墨)
  rider.add(mergedMesh([
    place(new THREE.CylinderGeometry(0.07, 0.06, 0.55, 8), 0.15, 0.62, 0.2, 2.1),
    place(new THREE.CylinderGeometry(0.07, 0.06, 0.55, 8), -0.15, 0.62, 0.2, 2.1),
    place(new THREE.BoxGeometry(0.13, 0.1, 0.24), 0.16, 0.45, 0.5),
    place(new THREE.BoxGeometry(0.13, 0.1, 0.24), -0.16, 0.45, 0.5),
  ], darkMat, false));

  // マフラー色のスカーフ (首巻き + 後ろにたなびく尾)
  rider.add(mergedMesh([
    place(new THREE.CylinderGeometry(0.16, 0.18, 0.1, 10), 0, 1.2, 0),
    place(new THREE.BoxGeometry(0.14, 0.04, 0.4), 0.1, 1.16, -0.26, 0.35),
  ], accentMat, false));

  // --- 帽子 (バンドは車体色で 8 台の見分けを強調) ---
  const hat = new THREE.Group();
  hat.position.y = 0.13; // head グループ (y 1.42) の子 → 頭とともに傾く
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.235, 0.08, 12), accentMat);
  band.position.y = 0.05;
  hat.add(band);
  if (hatType === 0) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.42, 12), darkMat);
    cone.position.y = 0.28;
    cone.castShadow = true;
    hat.add(cone);
  } else if (hatType === 1) {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 14), darkMat);
    brim.position.y = 0.1;
    hat.add(brim);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), accentMat);
    knob.position.y = 0.17;
    hat.add(knob);
  } else if (hatType === 2) {
    hat.add(mergedMesh([
      place(new THREE.ConeGeometry(0.08, 0.3, 8), 0.14, 0.24, 0, 0, 0, -0.5),
      place(new THREE.ConeGeometry(0.08, 0.3, 8), -0.14, 0.24, 0, 0, 0, 0.5),
    ], darkMat));
  } else if (hatType === 3) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 6), darkMat);
    pole.position.y = 0.16;
    hat.add(pole);
    // 風車の羽 (顔の側 = +z を向いて rotation.z で回る)
    const vanes = [];
    for (let k = 0; k < 4; k++) {
      // まず中心から羽の長さ分だけ退かせてから回す (place は回してから動かすのでここは直接)
      const vane = new THREE.BoxGeometry(0.06, 0.2, 0.02);
      vane.translate(0, 0.11, 0);
      vane.rotateZ((k * Math.PI) / 2);
      vanes.push(vane);
    }
    const pin = new THREE.Mesh(mergeGeometries(vanes), accentMat);
    pin.position.set(0, 0.3, 0.06);
    hat.add(pin);
    hat.userData.pin = pin;
  } else {
    const feather = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.42), accentMat);
    feather.position.set(0, 0.18, -0.18);
    feather.rotation.x = 0.5;
    hat.add(feather);
  }
  head.add(hat);

  root.userData.parts = { body, rider, torso, head, steerWheel, wheels, hat };
  return root;
}