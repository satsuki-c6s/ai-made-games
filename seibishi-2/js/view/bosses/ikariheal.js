// 大いかりが直った時の絵 (043): js/view/bosses/index.js が毎コマ呼ぶ (合計 4.85 秒)。
// t は直ってからの秒。d = { x, z, ry, r } (消えた時の場所と向き・半径)。now は同じコマの時計。
// 大かまどの lastheal.js と同じ時刻割り。こわれて飛び散る絵は使わない。
// 043c: 海のそば (x > 19) で直した時は、まず岸 (x ≤ 19) へ歩いてから帰る
//   (体が海の上に浮いて見えない所へ。歩く間もにっこりはまだで、いかりは後ろへ引きずる)。
//   0〜0.35: 頭の金色のねじが高く飛び、体は 1 回ちぢんでのび、いちばん近い回り方で
//     カメラの方 (yaw 0・前は +z) を向く。
//   0.35〜1.85: ひとみとまぶたを消して、にっこりの弧 ⌒ 2 つ + うすい桃色のほっぺ。
//     いかりを頭の上に高く持ち上げ (高さ 3.2 メートル)、旗のように左右へ大きく 3 回振る
//     (幅 左右 1.4 メートル)。くさりもつながったまま動く。6 本足で 3 回はずむ。
//   1.85〜2.45: 上へ 1.4 はねながら 1 回転して小さくなる。いかりとくさりも一緒に小さくなる。
//   2.4: 「きらっ」の星と紙ふぶき 90 枚 (2.4 秒)。
//   目・腕は ikari.js の hide() が元に戻す (次に大物が出た時)。
import * as THREE from 'three';
import { toon, lineMat } from '../kit.js';
import {
  TAU, GOLDEN, CONF_N,
  _m, _q, _e, _p, _s,
  happyArcGeo, cheekGeo, starGeo, updateChain,
} from './ikariparts.js';

// 043c: 海のそばで直した時、まず岸へ歩いてから帰る。
// 海は x > 22 から (js/view/stages/portwave.js)。体は半径 2.2 なので x = 19 まで safe。
const SHORE_X = 19;        // 043c: 歩いて行く所の x
const WALK_V = 4.0;        // 043c: 岸へ歩く速さ (メートル/秒)

// 043c: x で直した時の歩く時間 (陸なら 0)。index.js は絵の終わりの時刻に使う。
export function healWalkT(x) {
  return x > SHORE_X ? (x - SHORE_X) / WALK_V : 0;
}

// 直った時の物の作り (build のときだけ。ikari.js の build が呼ぶ):
// 飛ぶねじ・にっこりの顔 (弧 ⌒ とほっぺ)・星・紙ふぶき 90 枚。
// bolg / boltLine は頭のねじの geometry と its ふち (飛ぶねじも同じ物を使う)。
export function buildHeal(scene, bodyG, bodyMat, bolg, boltLine) {
  const flySpin = new THREE.Group();
  const flyBolt = new THREE.Mesh(bolg, toon());
  flyBolt.name = 'ikFlyBolt';
  flyBolt.scale.setScalar(0.6);
  flyBolt.add(new THREE.Mesh(boltLine, lineMat()));
  flySpin.add(flyBolt);
  flySpin.visible = false;
  scene.add(flySpin);
  const happyFace = new THREE.Group();
  const arcs = new THREE.Mesh(happyArcGeo(), bodyMat);
  arcs.name = 'ikArc';
  const cheeks = new THREE.Mesh(cheekGeo(), bodyMat);
  cheeks.name = 'ikCheek';
  happyFace.add(arcs, cheeks);
  happyFace.visible = false;
  bodyG.add(happyFace);
  const sg = starGeo();
  const starW = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const starY = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
    color: 0xffe98a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  starW.visible = false;
  starY.visible = false;
  scene.add(starW, starY);
  const confIM = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.22, 0.15),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true }),
    CONF_N);
  confIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  confIM.frustumCulled = false;
  confIM.count = 0;
  const palette = [0xff5a3c, 0xffd02e, 0x37b6ff, 0x7ad46b, 0xff8cc0, 0xffffff];
  const c = new THREE.Color();
  for (let i = 0; i < CONF_N; i++) confIM.setColorAt(i, c.setHex(palette[i % 6]));
  scene.add(confIM);
  return { flySpin, happyFace, starW, starY, confIM };
}

export function collapse(b, d, t, now) {
  const r = d.r;
  // 043c: 海のそば (x > 19) で直した時は、まず岸 (x ≤ 19) へ歩いてから帰る。
  const walkT = healWalkT(d.x);
  if (t < walkT) {
    const root = b.root;
    const u = t / walkT;
    const x = d.x + (SHORE_X - d.x) * u;
    root.visible = true;
    root.position.set(x, 0, d.z);
    root.scale.set(r, r, r);
    // 歩きながら岸の方 (−x) へ回る (いちばん近い回り方)。
    let dy = -Math.PI / 2 - d.ry;
    while (dy > Math.PI) dy -= TAU;
    while (dy < -Math.PI) dy += TAU;
    root.rotation.y = d.ry + dy * u;
    // 歩き: 体は上下 0.05・6 本足を 3 本ずつ交互に (ikari.js の歩きと同じ)。
    const sp = Math.sin(now * 5);
    b.bodyG.position.y = Math.abs(sp) * 0.05;
    b.bodyG.position.x = 0;
    for (let i = 0; i < 6; i++) {
      const lift = (i % 2 === 0 ? sp > 0 : sp < 0) ? Math.abs(sp) * 0.16 : 0;
      b.legs[i].position.y = 0.66 + lift;
    }
    // 頭のねじは回り続ける。いかりは右後ろへ引きずる (歩きと同じ。くさりも付いてくる)。
    b.boltSpin.visible = true;
    b.boltSpin.rotation.y = now * TAU * 0.6;
    const yaw = root.rotation.y;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const ax = x + (-fx + fz) * (2.6 / Math.SQRT2);
    const az = d.z + (-fz - fx) * (2.6 / Math.SQRT2);
    b.anchorG.visible = true;
    b.anchorG.rotation.set(0.12, yaw, 0.08);
    b.anchorG.position.set(ax, 0, az);
    root.updateMatrixWorld(true);
    updateChain(b, ax, 0, az);
    return;
  }
  // 043c: 歩く間は無かったことにして、いつもの直った絵 (岸のふち hx で描く)。
  t = t - walkT;
  const hx = walkT > 0 ? SHORE_X : d.x;
  const ry0 = walkT > 0 ? -Math.PI / 2 : d.ry;
  if (!b.dying) {
    b.dying = true;
    b.happyOn = false;
    b.boltSpin.visible = false;        // 頭のねじは高く飛ぶ (飛び散る絵は使わない)
    b.flySpin.visible = true;
    // ねじの飛び出し (頭のねじの world の位置から)。
    const z0 = -0.15 * r;
    const cs = Math.cos(ry0), sn = Math.sin(ry0);
    b.flyX = hx + z0 * sn;
    b.flyZ = d.z + z0 * cs;
    b.flyY = 2.15 * r;
    // 床まで落ちる時刻 (y0 + 15t − 10t² = 0.25 × ねじの大きさ)。
    const yLand = 0.25 * 0.60 * r;
    b.tLand = (15 + Math.sqrt(225 + 40 * (b.flyY - yLand))) / 40;
  }

  const root = b.root;
  root.visible = true;
  root.position.set(hx, 0, d.z);
  root.scale.set(r, r, r);
  b.bodyG.position.x = 0;
  // 043c: 歩きの上下と足の上げ下げを止める (歩きから直った絵へつなげる)。
  b.bodyG.position.y = 0;
  for (let i = 0; i < 6; i++) b.legs[i].position.y = 0.66;

  // 0.35 秒: ひとみとまぶたを消して、にっこりの弧 ⌒ とほっぺを出す。
  if (t >= 0.35 && !b.happyOn) {
    b.happyOn = true;
    b.pupils.visible = false;
    b.lids.visible = false;
    b.happyFace.visible = true;
  }

  // 飛び散らない飛ぶねじ (解析的に: 上へ 15・下へ引く力 20・1 秒に 3 回転)。
  if (t <= b.tLand) {
    b.flySpin.position.set(b.flyX, b.flyY + 15 * t - 10 * t * t, b.flyZ);
    b.flySpin.rotation.y = t * TAU * 3;
    b.flySpin.scale.setScalar(1);
  } else if (t <= b.tLand + 0.12) {
    const k = 1 - (t - b.tLand) / 0.12;
    b.flySpin.position.set(b.flyX, 0.25 * 0.60 * r, b.flyZ);
    b.flySpin.rotation.y = b.tLand * TAU * 3;
    b.flySpin.scale.setScalar(k);
  } else {
    b.flySpin.visible = false;
  }

  // 体: 1 回ちぢんで (0.8) のびる (1.15)。向きは歩き終わり (ry0) → いちばん近い回り方でカメラの方。
  let sy = 1;
  if (t < 0.35) {
    const u = t / 0.35;
    sy = u < 0.5 ? 1 - 0.4 * u : 0.8 + 0.7 * (u - 0.5);
    root.rotation.y = ry0 * (1 - u);
  } else {
    root.rotation.y = 0;
    if (t < 0.55) sy = 1.15 - 0.15 * ((t - 0.35) / 0.2);
  }
  root.scale.set(r, r * sy, r);

  // いかりの場所と高さ (頭の上。旗のように振る)。くさりはつながったまま動く。
  let ax = hx, ay = 3.2, az = d.z;
  let ash = 1;                          // いかりとくさりの縮小 (1.85 から)
  if (t >= 0.35 && t < 1.85) {
    // 0.35〜1.85: 左右へ大きく 3 回振る (幅 1.4 メートル)。6 本足で 3 回はずむ。
    const u = (t - 0.35) / 1.5;
    const ramp = Math.min(1, u / 0.15);
    const wave = Math.sin(u * Math.PI * 6) * ramp;
    ax = hx + wave * 1.4;
    ay = 3.2;
    b.bodyG.position.y = Math.abs(Math.sin(u * Math.PI * 3)) * 0.12;
    for (let i = 0; i < 6; i++) {
      b.legs[i].position.y = 0.66 + (i % 2 === 0 ? Math.max(0, wave) : Math.max(0, -wave)) * 0.1;
    }
    b.anchorG.rotation.set(0, 0, -wave * 0.5);
  } else if (t >= 1.85) {
    // 1.85〜2.45: いかりとくさりも一緒に小さくなる。
    const u = Math.min(1, (t - 1.85) / 0.6);
    ash = 1 - u;
    ay = 3.2 * ash;
    b.anchorG.rotation.set(0, 0, 0);
    for (let i = 0; i < 6; i++) b.legs[i].position.y = 0.66;
  }
  b.anchorG.visible = ash > 0.01;
  b.anchorG.position.set(ax, ay, az);
  b.anchorG.scale.setScalar(ash);

  // 1.85〜2.45: 上へ 1.4 はねながら 1 回転して小さくなる。
  if (t >= 1.85 && t < 2.45) {
    const u = (t - 1.85) / 0.6;
    root.position.y = 1.4 * 4 * u * (1 - u);
    root.rotation.y = TAU * u;
    const k = 1 - u;
    root.scale.set(r * k, r * k, r * k);
  } else if (t >= 2.45) {
    root.visible = false;
    b.anchorG.visible = false;
  }

  // くさり (腕の先からいかりの輪へ。いかりと一緒に小さくなる)。
  root.updateMatrixWorld(true);
  if (b.anchorG.visible) {
    updateChain(b, ax, ay, az);
    if (ash < 1) {
      // くさりの玉も一緒に小さくする (たるんだ線は隠して、玉だけ縮める)。
      b.chainLine.visible = false;
      for (let i = 0; i < b.chainIM.count; i++) {
        b.chainIM.getMatrixAt(i, _m);
        _m.scale(_s.set(ash, ash, ash));
        b.chainIM.setMatrixAt(i, _m);
      }
      b.chainIM.instanceMatrix.needsUpdate = true;
    }
  } else {
    b.chainIM.visible = false;
    b.chainLine.visible = false;
  }

  // 最後の「きらっ」と紙ふぶき (2.4 から: 星 0.45 秒・紙ふぶき 2.4 秒)。
  if (t >= 2.4) {
    const v = (t - 2.4) / 0.45;
    if (v < 1) {
      const s = 4.5 * Math.sin(Math.PI * v);
      b.starW.visible = true;
      b.starY.visible = true;
      b.starW.position.set(hx, 2.6, d.z);
      b.starY.position.set(hx, 2.6, d.z);
      b.starW.scale.set(s, s, 1);
      b.starY.scale.set(s * 1.35, s * 1.35, 1);
    } else {
      b.starW.visible = false;
      b.starY.visible = false;
    }
    const w = (t - 2.4) / 2.4;
    const tt = t - 2.4;
    if (w < 1) {
      b.confIM.count = CONF_N;
      b.confIM.material.opacity = 1 - w;
      for (let i = 0; i < CONF_N; i++) {
        const a = i * GOLDEN;
        const spd = 3.0 + (i % 5) * 0.7;
        const vy = 4.0 + (i % 7) * 0.5;
        _p.set(hx + Math.cos(a) * spd * tt,
          2.2 + vy * tt - 4.9 * tt * tt,
          d.z + Math.sin(a) * spd * tt);
        _e.set(tt * (2 + i % 3), tt * 3, a);
        _q.setFromEuler(_e);
        _m.compose(_p, _q, _s.set(1, 1, 1));
        b.confIM.setMatrixAt(i, _m);
      }
      b.confIM.instanceMatrix.needsUpdate = true;
    } else {
      b.confIM.count = 0;
    }
  }
}