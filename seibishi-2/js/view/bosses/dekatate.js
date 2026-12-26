// でかタテ (080): 部品倉庫の途中の大物。絵の入口 (build/draw/hide)。
// 形は decatateparts.js、動きは decatateact.js、直った時の絵は decatateheal.js。
// 半径 1 で作り (前は +z)、e.r (1.9) を掛ける。向きは e.face (絵の yaw = π/2 − face)。
//   歩く … 盾を前に、どすん、どすん (体が上下にゆれる)。
//   aim … 盾を両手で頭の上まで持ち上げて、前へ傾く (赤い円の予告は marks.js)。
//   stuck … 盾が前へ 25 度たおれ、下の 0.3 が床にうまる。床のひび 8 本・
//     白い輪・土けむり。体の後ろと頭が黄色くふわっと光る (1 秒に 1 回)。
//   push … 前かがみで走る (後ろに土けむりと白いすじ)。
//   guardT … 盾が 0.06 引っこみ、六角の輪と火花。
// 動いた所にはふちの線 (shell 0.045) を子として付ける (目とほっぺは除く)。
import * as THREE from 'three';
import { toon, lineMat, shell } from '../kit.js';
import { boltGeo } from '../kinds/bolt.js';
import { drawDekatate, hideDekatate } from './dekatateact.js';
import { collapse as collapseDekatate } from './dekatateheal.js';
import {
  C_GEAR, feetGeo, bodyGeo, faceGeo, happyFaceGeo, glowGeo, shieldGeo, gearGeo,
  armGeo, crackGeo, starGeo, happyGeo,
} from './dekatateparts.js';

const LINE = 0.045;   // ふちの線の厚さ (半径 1 の時。出来上がりで 0.09 メートル)

export default {
  id: 'dekatate',
  happyGeo,   // にっこりの体は海に浮かぶ時 (portwave の HAPPY) も使う

  build(scene) {
    const mat = toon().clone();   // 当たった時の明るさ用 (共用の toon は変えない)
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);

    // 足 2 つ (動かない)。
    const fg = feetGeo();
    const feet = new THREE.Mesh(fg, mat);
    feet.name = 'dkFeet';
    feet.add(new THREE.Mesh(shell(fg, LINE), lineMat()));
    root.add(feet);

    // 体 (ゆれる组み)。
    const bodyG = new THREE.Group();
    root.add(bodyG);
    const bg = bodyGeo();
    const body = new THREE.Mesh(bg, mat);
    body.name = 'dkBody';
    body.add(new THREE.Mesh(shell(bg, LINE), lineMat()));
    bodyG.add(body);

    // ひとみ + まぶた (直った時に消す)。白目は体と同じ mesh に付いている。
    const face = new THREE.Mesh(faceGeo(), mat);
    face.name = 'dkFace';
    bodyG.add(face);

    // にっこりの弧 + ほっぺ (直った時に出す)。
    const happy = new THREE.Mesh(happyFaceGeo(), mat);
    happy.name = 'dkHappy';
    happy.visible = false;
    bodyG.add(happy);

    // 体の後ろと頭の黄色い光 (stuck の時だけ)。
    const glow = new THREE.Mesh(glowGeo(), new THREE.MeshBasicMaterial({
      color: 0xffe08a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.name = 'dkGlow';
    glow.visible = false;
    bodyG.add(glow);

    // 大盾の组み (休みの位置 (0, 0.86, 0.92)。腕 2 本も一緒に動く)。
    const shieldG = new THREE.Group();
    shieldG.position.set(0, 0.86, 0.92);
    bodyG.add(shieldG);
    const sg = shieldGeo();
    const shield = new THREE.Mesh(sg, mat);
    shield.name = 'dkShield';
    shield.add(new THREE.Mesh(shell(sg, LINE), lineMat()));
    shieldG.add(shield);
    const gear = new THREE.Mesh(gearGeo(),
      new THREE.MeshBasicMaterial({ color: C_GEAR }));
    gear.name = 'dkGear';
    gear.position.set(0, 0, 0.13);
    shieldG.add(gear);
    for (const side of [-1, 1]) {
      const ag = armGeo(side);
      const arm = new THREE.Mesh(ag, mat);
      arm.name = 'dkArm';
      arm.add(new THREE.Mesh(shell(ag, LINE), lineMat()));
      shieldG.add(arm);
    }

    // 頭のねじ (回って浮く)。
    const boltTilt = new THREE.Group();
    boltTilt.position.set(0, 1.96, -0.22);
    const boltSpin = new THREE.Group();
    boltTilt.add(boltSpin);
    const bolg = boltGeo();
    const boltLine = shell(bolg, LINE);
    const bolt = new THREE.Mesh(bolg, mat);
    bolt.name = 'dkBolt';
    bolt.scale.setScalar(0.58);
    bolt.add(new THREE.Mesh(boltLine, lineMat()));
    boltSpin.add(bolt);
    bodyG.add(boltTilt);

    // 直った時に飛ぶねじ (頭から飛び去る)。
    const flyTilt = new THREE.Group();
    const flySpin = new THREE.Group();
    flyTilt.add(flySpin);
    const flyBolt = new THREE.Mesh(bolg, mat);
    flyBolt.name = 'dkFlyBolt';
    flyBolt.scale.setScalar(0.58);
    flyBolt.add(new THREE.Mesh(boltLine, lineMat()));
    flySpin.add(flyBolt);
    flyTilt.visible = false;
    scene.add(flyTilt);

    // 盾が刺さった所: 床のひび 8 本 + 白い輪。
    const crack = new THREE.Mesh(crackGeo(),
      new THREE.MeshBasicMaterial({ color: 0xa0784a }));
    crack.name = 'dkCrack';
    crack.visible = false;
    scene.add(crack);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true,
        opacity: 0.85, side: THREE.DoubleSide }));
    ring.name = 'dkRing';
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    scene.add(ring);

    // 土けむり (stuck の突っ込み・push の走りの後。1 つの InstancedMesh)。
    const dustIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xb59a7a, transparent: true, opacity: 0.8 }), 24);
    dustIM.name = 'dkDust';
    dustIM.count = 0;
    dustIM.frustumCulled = false;
    scene.add(dustIM);

    // push の後ろの白いすじ。
    const streakIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.04, 0.16),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }), 12);
    streakIM.name = 'dkStreak';
    streakIM.count = 0;
    streakIM.frustumCulled = false;
    scene.add(streakIM);

    // stuck の時のは汗の粒 3 つ。
    const sweatIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0x9fe8ff }), 3);
    sweatIM.name = 'dkSweat';
    sweatIM.count = 0;
    sweatIM.frustumCulled = false;
    scene.add(sweatIM);

    // 盾で受けた時 (guardT): 六角の輪 + 火花 3 つ。
    const ringFx = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true,
        opacity: 0.9, side: THREE.DoubleSide }));
    ringFx.name = 'dkRingFx';
    ringFx.visible = false;
    scene.add(ringFx);
    const sparks = [];
    const spg = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(spg, new THREE.MeshBasicMaterial({ color: 0xffd02e }));
      m.name = 'dkSpark';
      m.visible = false;
      scene.add(m);
      sparks.push(m);
    }

    // 直った時の星 + 紙ふぶき 60 枚。
    const stg = starGeo();
    const starW = new THREE.Mesh(stg, new THREE.MeshBasicMaterial({ color: 0xffffff,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const starY = new THREE.Mesh(stg, new THREE.MeshBasicMaterial({ color: 0xffe98a,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    starW.visible = false;
    starY.visible = false;
    scene.add(starW, starY);
    const conf = [];
    const cg = new THREE.PlaneGeometry(0.2, 0.14);
    const palette = [0xff5a3c, 0xffd02e, 0x37b6ff, 0x7ad46b, 0xff8cc0, 0xffffff];
    for (let i = 0; i < 60; i++) {
      const m = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({
        color: palette[i % 6], side: THREE.DoubleSide, transparent: true }));
      m.visible = false;
      scene.add(m);
      conf.push(m);
    }

    // 土けむりの粒 (最初に作り、毎コマは配列の再作成をしない)。
    const dust = [];
    for (let i = 0; i < 24; i++) dust.push({ t0: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, sz: 1, life: 1 });
    const streak = [];
    for (let i = 0; i < 12; i++) streak.push({ t0: -1, x: 0, z: 0, yaw: 0, life: 1 });

    return {
      root, bodyG, feet, face, happy, glow, mat, shieldG, gear,
      boltTilt, boltSpin, flyTilt, flySpin,
      crack, ring, dustIM, streakIM, sweatIM, ringFx, sparks, starW, starY, conf,
      dust, streak,
      seen: false, t0: 0, dying: false, happyOn: false,
      flashUntil: 0, lastFlash: -1, prevSt: 'walk', dustN: -1,
      flyX: 0, flyY: 0, flyZ: 0, tLand: 0,
    };
  },

  // 1 コマの絵 (dekatateact.js)。
  draw(b, e, now, sim) { drawDekatate(b, e, now, sim); },

  // 隠す (次に出た時は全部元に戻る)。
  hide(b) { hideDekatate(b); },

  // 直った時の絵 (dekatateheal.js。4.85 秒)。
  collapse(b, d, t, now) { collapseDekatate(b, d, t, now); },

  // 海へ落ちる体 (051l。港の bigWave は boss を落とさないが、形をそろうために)。
  fall(b, x, y, z, yaw, pitch, roll, r, now) {
    const root = b.root;
    root.visible = true;
    root.position.set(x, y, z);
    root.rotation.set(pitch, yaw, roll, 'YXZ');
    root.scale.set(r, r, r);
  },
};
