import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 5 色の組み (NOTES.md 参照)
export const COLORS = {
  windmillBlue: 0x3e7cb1,
  fruitRed: 0xc94f4f,
  hayGold: 0xe0b23e,
  valleyGreen: 0x5b9a4e,
  stone: 0xcfc8b8,
};

// 8 台の見分け方 (色 + 帽子の形)
export const CARS = [
  { name: 'あなた', color: COLORS.fruitRed, hat: 'round', targetSpeed: 0, skill: 1.0 },
  { name: '果実号', color: COLORS.windmillBlue, hat: 'triangle', targetSpeed: 27, skill: 0.75 },
  { name: '風車号', color: COLORS.hayGold, hat: 'crown', targetSpeed: 26.5, skill: 0.85 },
  { name: '干し草号', color: COLORS.valleyGreen, hat: 'horns', targetSpeed: 27.5, skill: 0.95 },
  { name: '谷号', color: COLORS.fruitRed, hat: 'feather', targetSpeed: 28.5, skill: 1.05 },
  { name: '川号', color: COLORS.windmillBlue, hat: 'ears', targetSpeed: 29, skill: 1.15 },
  { name: '丘号', color: COLORS.hayGold, hat: 'star', targetSpeed: 29.5, skill: 1.25 },
  { name: '雲号', color: COLORS.valleyGreen, hat: 'ball', targetSpeed: 30, skill: 1.35 },
];

// 形をまとめるときはすべて非インデックスにして揃える
function nonIndexed(geo) {
  return geo.index ? geo.toNonIndexed() : geo;
}

function mergeParts(parts) {
  return mergeGeometries(parts.map(nonIndexed));
}

function darken(hex, f) {
  return new THREE.Color(hex).multiplyScalar(f);
}

function lighten(hex, f) {
  return new THREE.Color(hex).lerp(new THREE.Color(0xffffff), f);
}

// 帽子の形 (8 種・形で見分ける)
// すべての部品を 1 つの形にまとめて返す (同じ色の 1 つのメッシュになる)
function buildHatGeometry(kind) {
  const parts = [];
  switch (kind) {
    case 'round': {
      const cap = new THREE.SphereGeometry(0.38, 12, 8);
      cap.scale(1, 0.55, 1);
      cap.translate(0, 0.14, 0);
      const brim = new THREE.CylinderGeometry(0.44, 0.44, 0.08, 12);
      brim.translate(0, 0.03, 0);
      parts.push(cap, brim);
      break;
    }
    case 'triangle': {
      const cone = new THREE.ConeGeometry(0.42, 0.62, 8);
      cone.translate(0, 0.3, 0);
      parts.push(cone);
      break;
    }
    case 'crown': {
      const ring = new THREE.TorusGeometry(0.32, 0.08, 6, 14);
      ring.rotateX(Math.PI / 2);
      ring.translate(0, 0.1, 0);
      parts.push(ring);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const bud = new THREE.SphereGeometry(0.09, 6, 5);
        bud.translate(Math.cos(a) * 0.32, 0.2, Math.sin(a) * 0.32);
        parts.push(bud);
      }
      break;
    }
    case 'horns': {
      const base = new THREE.SphereGeometry(0.34, 10, 8);
      base.scale(1, 0.5, 1);
      base.translate(0, 0.08, 0);
      parts.push(base);
      for (const s of [-1, 1]) {
        const horn = new THREE.ConeGeometry(0.09, 0.42, 6);
        horn.rotateZ(-s * 0.5);
        horn.translate(s * 0.22, 0.3, 0);
        parts.push(horn);
      }
      break;
    }
    case 'star': {
      const star = new THREE.OctahedronGeometry(0.3);
      star.translate(0, 0.32, 0);
      parts.push(star);
      break;
    }
    case 'ears': {
      const base = new THREE.SphereGeometry(0.34, 10, 8);
      base.scale(1, 0.5, 1);
      base.translate(0, 0.08, 0);
      parts.push(base);
      for (const s of [-1, 1]) {
        const ear = new THREE.ConeGeometry(0.1, 0.44, 6);
        ear.rotateZ(-s * 0.35);
        ear.translate(s * 0.3, 0.34, 0);
        parts.push(ear);
      }
      break;
    }
    case 'feather': {
      const feather = new THREE.BoxGeometry(0.12, 0.78, 0.28);
      feather.rotateZ(-0.45);
      feather.translate(0.18, 0.42, 0);
      parts.push(feather);
      break;
    }
    case 'ball': {
      const ball = new THREE.SphereGeometry(0.24, 10, 8);
      ball.translate(0, 0.28, 0);
      parts.push(ball);
      break;
    }
    default: {
      const ball = new THREE.SphereGeometry(0.24, 10, 8);
      ball.translate(0, 0.28, 0);
      parts.push(ball);
    }
  }
  return mergeParts(parts);
}

export function createCart(spec) {
  const group = new THREE.Group();
  const pitchGroup = new THREE.Group();
  group.add(pitchGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: spec.color,
    roughness: 0.3,
    metalness: 0.6,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: darken(spec.color, 0.45),
    roughness: 0.55,
    metalness: 0.25,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: lighten(spec.color, 0.35),
    roughness: 0.45,
    metalness: 0.3,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: COLORS.stone,
    roughness: 0.5,
    metalness: 0.15,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x6e6a5e,
    roughness: 0.85,
    metalness: 0.1,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: COLORS.stone,
    roughness: 0.4,
    metalness: 0.4,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x35322e,
    roughness: 0.3,
    metalness: 0.5,
  });

  // 車体 (曲面と段を重ねた形)
  const bodyParts = [];
  const mainBody = new RoundedBoxGeometry(1.7, 0.5, 2.5, 3, 0.15);
  mainBody.translate(0, 0.66, 0);
  const hump = new RoundedBoxGeometry(1.15, 0.32, 1.25, 2, 0.12);
  hump.translate(0, 0.95, -0.35);
  const nose = new RoundedBoxGeometry(1.3, 0.34, 0.7, 2, 0.12);
  nose.translate(0, 0.58, 1.42);
  const rearDeck = new RoundedBoxGeometry(1.5, 0.26, 0.55, 2, 0.1);
  rearDeck.translate(0, 0.82, -1.15);
  const spoiler = new THREE.BoxGeometry(1.5, 0.08, 0.3);
  spoiler.translate(0, 1.32, -1.35);
  for (const s of [-1, 1]) {
    const strut = new THREE.BoxGeometry(0.09, 0.42, 0.09);
    strut.translate(s * 0.5, 1.08, -1.35);
    bodyParts.push(strut);
  }
  const skirtL = new THREE.BoxGeometry(0.18, 0.24, 1.9);
  skirtL.translate(-0.88, 0.42, 0);
  const skirtR = new THREE.BoxGeometry(0.18, 0.24, 1.9);
  skirtR.translate(0.88, 0.42, 0);
  bodyParts.push(mainBody, hump, nose, rearDeck, spoiler, skirtL, skirtR);
  const body = new THREE.Mesh(mergeParts(bodyParts), bodyMat);
  body.castShadow = true;
  pitchGroup.add(body);

  // 座席とハンドルの柱 (暗色)
  const darkParts = [];
  const seatBase = new RoundedBoxGeometry(1.05, 0.3, 0.95, 2, 0.1);
  seatBase.translate(0, 1.02, -0.55);
  const backrest = new RoundedBoxGeometry(1.05, 0.72, 0.26, 2, 0.1);
  backrest.rotateX(-0.15);
  backrest.translate(0, 1.44, -0.82);
  const headrest = new RoundedBoxGeometry(0.55, 0.18, 0.16, 2, 0.07);
  headrest.translate(0, 1.74, -0.84);
  const column = new THREE.CylinderGeometry(0.07, 0.09, 0.5, 8);
  column.rotateX(-0.45);
  column.translate(0, 1.22, 0.12);
  darkParts.push(seatBase, backrest, headrest, column);
  const dark = new THREE.Mesh(mergeParts(darkParts), darkMat);
  dark.castShadow = true;
  pitchGroup.add(dark);

  // 4 輪 (回る・前輪は切れる)
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.38, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = (() => {
    const hub = new THREE.CylinderGeometry(0.22, 0.22, 0.44, 6);
    hub.rotateZ(Math.PI / 2);
    const cap = new THREE.CylinderGeometry(0.09, 0.09, 0.48, 6);
    cap.rotateZ(Math.PI / 2);
    return mergeParts([hub, cap]);
  })();
  const wheelMeshes = [];
  const frontYawGroups = [];
  const wheelPos = [
    { x: -0.92, z: 0.82, front: true },
    { x: 0.92, z: 0.82, front: true },
    { x: -0.92, z: -0.82, front: false },
    { x: 0.92, z: -0.82, front: false },
  ];
  for (const wp of wheelPos) {
    const yaw = new THREE.Group();
    yaw.position.set(wp.x, 0.42, wp.z);
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat);
    wheel.add(hub);
    yaw.add(wheel);
    pitchGroup.add(yaw);
    wheelMeshes.push(wheel);
    if (wp.front) frontYawGroups.push(yaw);
  }

  // ハンドル (切る)
  const wheelParts = [];
  const rim = new THREE.TorusGeometry(0.26, 0.05, 8, 18);
  wheelParts.push(rim);
  const spokeGeo = new THREE.BoxGeometry(0.05, 0.44, 0.05);
  for (let i = 0; i < 3; i++) {
    const s = spokeGeo.clone();
    s.rotateZ((i / 3) * Math.PI * 2);
    wheelParts.push(s);
  }
  const cap = new THREE.SphereGeometry(0.08, 8, 6);
  wheelParts.push(cap);
  const steeringWheel = new THREE.Mesh(mergeParts(wheelParts), darkMat);
  steeringWheel.position.set(0, 1.42, 0.05);
  steeringWheel.rotation.x = Math.PI + 0.45;
  steeringWheel.castShadow = true;
  pitchGroup.add(steeringWheel);

  // 乗り手 (頭・体・腕・帽子)
  const rider = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.5, 4, 8), darkMat);
  torso.position.set(0, 1.38, -0.35);
  torso.castShadow = true;
  rider.add(torso);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.92, -0.35);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), stoneMat);
  head.castShadow = true;
  headGroup.add(head);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.2), visorMat);
  visor.position.set(0, 0.05, 0.26);
  headGroup.add(visor);
  const hat = new THREE.Mesh(buildHatGeometry(spec.hat), hatMat);
  hat.position.set(0, 0.24, 0);
  hat.castShadow = true;
  headGroup.add(hat);
  rider.add(headGroup);

  const armParts = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.BoxGeometry(0.15, 0.15, 0.62);
    arm.rotateX(0.35);
    arm.rotateY(-s * 0.25);
    arm.translate(s * 0.33, 1.5, -0.1);
    armParts.push(arm);
  }
  const arms = new THREE.Mesh(mergeParts(armParts), stoneMat);
  arms.castShadow = true;
  rider.add(arms);
  pitchGroup.add(rider);

  // 後ろの旗 (色で見分ける)
  const flagParts = [];
  const pole = new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6);
  pole.translate(0.62, 1.5, -1.3);
  const flag = new THREE.BoxGeometry(0.34, 0.22, 0.02);
  flag.translate(0.62 + 0.17, 1.78, -1.3);
  flagParts.push(pole, flag);
  const flagMesh = new THREE.Mesh(mergeParts(flagParts), hatMat);
  flagMesh.castShadow = true;
  pitchGroup.add(flagMesh);

  return {
    group,
    pitchGroup,
    body,
    dark,
    rider,
    headGroup,
    steeringWheel,
    wheelMeshes,
    frontYawGroups,
  };
}
