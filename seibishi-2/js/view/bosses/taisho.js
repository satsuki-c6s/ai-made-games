// コンテナ大将の絵 (066): 背中に大きな箱を積んだ、力持ちの大物。
// 主人公の 2 倍くらいの大きさ (半径 1 で作り、Group に e.r = 2.2 を掛ける。前は +z)。
// 足 2・青い体と胸の板 (箱の絵)・頭と白目とひとみとまぶた・ねじりはちまきと頭のねじ・
// 腕 2 (大きな手)・背中の箱 3 つ。ふちの線 0.041 (動く部品すべて。目の物・ほっぺはのぞく)。
// 動きは taishoact.js (投げる・落ちた所・すべる) と taishofx.js (土けむり・火花・背中の箱)。
// 直った時の絵は taishoheal.js。js/view/bosses/index.js が毎コマ draw / collapse / hide を呼ぶ。
import * as THREE from 'three';
import { toon, lineMat, shell } from '../kit.js';
import { crateMat } from '../stages/bigboxes.js';
import { boltGeo } from '../kinds/bolt.js';
import {
  TAU, C_SLIDE, CONF_N, DUST_N, SPARK_N, FALL_N, _c,
  footGeo, bodyGeo, chestGeo, headGeo, whitesGeo, pupilsGeo, lidsGeo, happyGeo,
  turbanGeo, armGeo, backBoxGeo, crateGeo, starGeo,
} from './taishoparts.js';
import { backSway, tickParts } from './taishofx.js';
import { actThrow, actLand, actSlide } from './taishoact.js';
import { collapse } from './taishoheal.js';

const BACK_Y = [[0, 1.50, -0.85], [0, 2.20, -0.85], [0, 2.90, -0.85]];

export default {
  id: 'taisho',

  build(scene) {
    const mat = toon().clone();          // 体 (頂点色 × mat.color。当たった時 1.15 倍)
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);
    const bodyG = new THREE.Group();    // はねるとかたむくとつぶみの内側
    root.add(bodyG);

    const addLine = (mesh, geo) => { mesh.add(new THREE.Mesh(shell(geo, 0.041), lineMat())); };

    // 足 2 本 (太い丸い箱。(±0.50, 0.21, 0.05))。
    const fg = footGeo();
    const feet = [];
    for (let i = 0; i < 2; i++) {
      const f = new THREE.Mesh(fg, toon());
      f.name = 'tsFoot';
      f.position.set(i === 0 ? -0.50 : 0.50, 0.21, 0.05);
      f.castShadow = true;
      addLine(f, fg);
      bodyG.add(f);
      feet.push(f);
    }

    // 体 (角丸の箱。ふちの線は体の Mesh の子)。
    const bg = bodyGeo();
    const body = new THREE.Mesh(bg, mat);
    body.name = 'tsBody';
    body.castShadow = true;
    addLine(body, bg);
    bodyG.add(body);

    // 胸の板 (黄 + 箱の絵 (白)) と頭。
    const cg = chestGeo();
    const chest = new THREE.Mesh(cg, toon());
    chest.name = 'tsChest';
    addLine(chest, cg);
    bodyG.add(chest);
    const hg = headGeo();
    const head = new THREE.Mesh(hg, toon());
    head.name = 'tsHead';
    head.castShadow = true;
    addLine(head, hg);
    bodyG.add(head);

    // 目 (白目・ひとみ・まぶた・にっこりの顔。ふちの線は付けない)。
    const whites = new THREE.Mesh(whitesGeo(), toon());
    whites.name = 'tsWhites';
    bodyG.add(whites);
    const pupils = new THREE.Mesh(pupilsGeo(), toon());
    pupils.name = 'tsPupils';
    bodyG.add(pupils);
    const lids = new THREE.Mesh(lidsGeo(), toon());
    lids.name = 'tsLids';
    bodyG.add(lids);
    const happy = new THREE.Mesh(happyGeo(), toon());
    happy.name = 'tsHappy';
    happy.visible = false;
    bodyG.add(happy);

    // ねじりはちまき (頭の上に寝かせる。目より後ろ)。
    const tg = turbanGeo();
    const turban = new THREE.Group();
    turban.name = 'tsTurban';
    turban.position.set(0, 2.25, -0.08);
    const turbanM = new THREE.Mesh(tg, toon());
    addLine(turbanM, tg);
    turban.add(turbanM);
    bodyG.add(turban);

    // 頭のねじ (はちまきの輪のまん中。ゆるんで回る・ゆっくり浮き沈み)。
    const boltSpin = new THREE.Group();
    boltSpin.name = 'tsBoltSpin';
    boltSpin.position.set(0, 2.28, -0.08);
    const bolg = boltGeo();
    const boltLine = shell(bolg, 0.041);   // 直った時飛ぶねじも同じふちを使う
    const bolt = new THREE.Mesh(bolg, toon());
    bolt.name = 'tsBolt';
    bolt.scale.setScalar(0.5);
    addLine(bolt, bolg);
    boltSpin.add(bolt);
    bodyG.add(boltSpin);

    // 腕 2 本 (肩 (±0.92, 1.35, 0.10) がひも。前後に振る・throw で上げる・slide で出す)。
    const arms = [];
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const arm = new THREE.Group();
      arm.name = 'tsArm';
      arm.position.set(side * 0.92, 1.35, 0.10);
      const ag = armGeo(side);
      const armM = new THREE.Mesh(ag, toon());
      addLine(armM, ag);
      arm.add(armM);
      bodyG.add(arm);
      arms.push(arm);
    }

    // 背中の箱 3 つ (紫・白。少しおくれてゆれる。直った時に一緒にはずむ)。
    // backG は背中の箱だけを入れる group (ゆるれはここだけに掛ける)。
    const backG = new THREE.Group();
    backG.name = 'tsBackG';
    bodyG.add(backG);
    const backBoxes = [];
    for (let i = 0; i < 3; i++) {
      const g = backBoxGeo(i);
      const m = new THREE.Mesh(g, toon());
      m.name = 'tsBack' + i;
      m.position.set(BACK_Y[i][0], BACK_Y[i][1], BACK_Y[i][2]);
      m.castShadow = true;
      addLine(m, g);
      backG.add(m);
      backBoxes.push(m);
    }

    // 投げる箱 (両手で持つ。上へ投げて画面の上へ飛んでいく。壁の箱と同じ材料。赤)。
    const cgGeo = crateGeo();
    const cgLine = shell(cgGeo, 0.041);
    const thrown = new THREE.Mesh(cgGeo, crateMat(0xff5a4a));
    thrown.name = 'tsThrown';
    thrown.scale.setScalar(0.5);
    thrown.add(new THREE.Mesh(cgLine, lineMat()));
    thrown.visible = false;
    scene.add(thrown);

    // 落ちる箱 3 つ (e.aim の 3 か所。上 14 メートルから 0.25 秒で落ちる。色は壁の箱と同じ 赤・紫・黄)。
    const fall = [];
    for (let i = 0; i < FALL_N; i++) {
      const m = new THREE.Mesh(cgGeo, crateMat([0xff5a4a, 0x9a6cf0, 0xffd02e][i]));
      m.name = 'tsFall' + i;
      m.add(new THREE.Mesh(cgLine, lineMat()));
      m.visible = false;
      scene.add(m);
      fall.push(m);
    }

    // すべる箱 (壁の箱と同じ実寸と同じ材料。紫。火花と土けむりを引いてすべる)。
    const slideBox = new THREE.Mesh(cgGeo, crateMat(C_SLIDE));
    slideBox.name = 'tsSlideBox';
    slideBox.add(new THREE.Mesh(cgLine, lineMat()));
    slideBox.visible = false;
    scene.add(slideBox);

    // 箱の影 3 つ (e.aim の 3 か所。だんだん濃く大きくなる)。
    const shGeo = new THREE.PlaneGeometry(1, 1);
    shGeo.rotateX(-Math.PI / 2);
    const shadows = [];
    for (let i = 0; i < FALL_N; i++) {
      const m = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({
        color: 0x241a2e, transparent: true, opacity: 0, depthWrite: false }));
      m.position.y = 0.05;
      m.visible = false;
      scene.add(m);
      shadows.push(m);
    }

    // 白い輪 (出てくる時 1 つ + 落ちた所 3 か所)。
    const ringGeo = new THREE.RingGeometry(0.75, 1.0, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const mkRing = () => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      m.position.y = 0.03;
      m.visible = false;
      scene.add(m);
      return m;
    };
    const ring = mkRing();
    const landRings = [mkRing(), mkRing(), mkRing()];

    // 土けむり (立ちのぼってしぼむ玉) と火花 (黄)。InstancedMesh で 1 描き。
    const dustIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x8d949c, transparent: true, opacity: 0.45, depthWrite: false }),
      DUST_N);
    const sparkIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xffd02e }), SPARK_N);
    for (const im of [dustIM, sparkIM]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      im.visible = false;
      scene.add(im);
    }
    const mkParts = (n) => {
      const a = new Float32Array(n * 6);   // t0, x, y, z, vx, vy
      return { a, n };
    };
    const dust = mkParts(DUST_N);
    const spark = mkParts(SPARK_N);

    // 直った時飛ぶねじ (普段は隠し。world の位置へ置く)。
    const flySpin = new THREE.Group();
    const flyBolt = new THREE.Mesh(bolg, toon());
    flyBolt.name = 'tsFlyBolt';
    flyBolt.scale.setScalar(0.5);
    flyBolt.add(new THREE.Mesh(boltLine, lineMat()));
    flySpin.add(flyBolt);
    flySpin.visible = false;
    scene.add(flySpin);

    // 「きらっ」の星 (白 + その後ろに 1.35 倍の黄色)。
    const sg = starGeo();
    const starW = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const starY = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
      color: 0xffe98a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    starW.visible = false;
    starY.visible = false;
    scene.add(starW, starY);

    // 紙ふぶき 90 枚 (直った時の最後に。色は 6 色を回す。InstancedMesh で 1 描き)。
    const confIM = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.22, 0.15),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true }),
      CONF_N);
    confIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    confIM.frustumCulled = false;
    confIM.count = 0;
    const palette = [0xff5a3c, 0xffd02e, 0x37b6ff, 0x7ad46b, 0xff8cc0, 0xffffff];
    for (let i = 0; i < CONF_N; i++) confIM.setColorAt(i, _c.setHex(palette[i % 6]));
    scene.add(confIM);

    return {
      root, bodyG, backG, feet, mat, pupils, lids, happy, boltSpin, arms, backBoxes, backY: BACK_Y,
      thrown, fall, slideBox, shadows, ring, landRings, dustIM, sparkIM, dust, spark,
      dustI: 0, sparkI: 0, sparkT: 0, dustT: 0,
      flySpin, starW, starY, confIM,
      seen: false, t0: 0, dying: false, happyOn: false,
      armX: [0, 0], flashUntil: 0, lastFlash: -1,
      landT0: 0, landAim: null, throwPrev: '',
      flyX: 0, flyY: 0, flyZ: 0, tLand: 0,
    };
  },

  // 生きている時 (e は S.enemies のコンテナ大将)。
  draw(b, e, now, sim) {
    if (!b.seen) {
      b.seen = true; b.t0 = now; b.dying = false;
      b.landT0 = 0; b.landAim = null; b.throwPrev = '';
      for (let i = 0; i < b.dust.n; i++) b.dust.a[i * 6] = 0;
      for (let i = 0; i < b.spark.n; i++) b.spark.a[i * 6] = 0;
    }
    const t = now - b.t0;
    const r = e.r;
    const root = b.root;
    root.visible = true;
    root.position.set(e.x, 0, e.z);
    root.rotation.y = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const st = e.st;

    // 出てくる時: 上 6 から 0.45 秒で落ちて (着地は速づく)、0.25 秒つぶれて戻る。床に白い輪。
    let sy = 1, sxz = 1;
    if (t < 0.45) {
      const u = t / 0.45;
      root.position.y = 6 * (1 - u * u);
      b.ring.visible = true;
      b.ring.position.set(e.x, 0.03, e.z);
      const rs = r * (0.6 + 0.9 * u);
      b.ring.scale.set(rs, rs, rs);
      b.ring.material.opacity = 0.85;
    } else if (t < 0.7) {
      const v = (t - 0.45) / 0.25;
      const sn = Math.sin(Math.PI * v);
      sy = 1 - 0.25 * sn;               // 高さ 0.75 倍までつぶれて戻る
      sxz = 1 + 0.12 * sn;
      b.ring.visible = true;
      b.ring.position.set(e.x, 0.03, e.z);
      const rs = r * (1.5 + 0.5 * v);
      b.ring.scale.set(rs, rs, rs);
      b.ring.material.opacity = 0.85 * (1 - v);
    } else {
      b.ring.visible = false;
    }
    root.scale.set(r * sxz, r * sy, r * sxz);

    // 歩き: どすどすと左右に 0.08 かたむき、足は交互に上がる。
    // 背中の箱が少しおくれてゆれる (backG だけ。taishofx.js)。
    const sp = Math.sin(now * 3.4);
    if (st === 'walk') {
      b.bodyG.position.y = Math.abs(sp) * 0.05;
      b.bodyG.rotation.z = sp * 0.08;
      b.bodyG.rotation.x = 0;
      backSway(b, now);
    } else {
      b.bodyG.position.y = 0;
      b.bodyG.rotation.z = 0;
      b.bodyG.rotation.x = st === 'slide' ? 0.12 : 0;
      b.backG.rotation.set(0, 0, 0);
    }
    for (let i = 0; i < 2; i++) {
      const lift = i === 0 ? Math.max(0, sp) : Math.max(0, -sp);
      b.feet[i].position.y = 0.21 + (st === 'walk' ? lift * 0.10 : 0);
    }

    // 頭のねじ: 1 秒に 0.8 回転 + ゆっくり浮き沈み。
    b.boltSpin.rotation.y = now * TAU * 0.8;
    b.boltSpin.position.y = 2.28 + Math.sin(now * 2.2) * 0.04;

    // 腕: 歩きは前後に振る (左右交互)。throw は taishoact.js。slide は右 (i = 1) を前へ。
    const swing = sp * 0.22;
    for (let i = 0; i < 2; i++) {
      let target = st === 'walk' ? (i === 0 ? swing : -swing) : 0;
      if (st === 'slide') target = i === 1 ? -1.1 : 0.5;
      b.armX[i] += (target - b.armX[i]) * 0.25;
      b.arms[i].rotation.x = b.armX[i];
      b.arms[i].rotation.z = 0;
    }

    // 投げる (taishoact.js): 持ち上げ → 上へ → e.aim の影と落ちる箱。
    if (st === 'throw') {
      actThrow(b, e, r);
    } else {
      b.thrown.visible = false;
      for (let i = 0; i < FALL_N; i++) { b.fall[i].visible = false; b.shadows[i].visible = false; }
      // 落ちた所の土けむりと白い輪 (taishoact.js)。
      actLand(b, e, now, r);
    }

    // すべる (taishoact.js): 箱と火花と土けむり。
    actSlide(b, e, now);
    tickParts(b.dustIM, b.dust, now);
    tickParts(b.sparkIM, b.spark, now);

    // 当たった時: 真っ白にせず、体の色を 1.15 倍に明るく (0.08 秒・1 秒に 3 回まで)。
    if (e.hitT > 0 && now - b.lastFlash > 1 / 3) {
      b.lastFlash = now;
      b.flashUntil = now + 0.08;
    }
    b.mat.color.setScalar(now < b.flashUntil ? 1.15 : 1);
  },

  // 隠す (いない時と、直った絵が終わった時)。
  hide(b) {
    b.root.visible = false;
    b.ring.visible = false;
    for (let i = 0; i < 3; i++) b.landRings[i].visible = false;
    b.thrown.visible = false;
    b.slideBox.visible = false;
    b.flySpin.visible = false;
    b.starW.visible = false;
    b.starY.visible = false;
    b.confIM.count = 0;
    for (let i = 0; i < FALL_N; i++) { b.fall[i].visible = false; b.shadows[i].visible = false; }
    b.boltSpin.visible = true;
    b.pupils.visible = true;            // 直った時に消したひとみとまぶたを戻す
    b.lids.visible = true;
    b.happy.visible = false;
    b.bodyG.position.set(0, 0, 0);
    b.bodyG.rotation.set(0, 0, 0);
    b.bodyG.scale.setScalar(1);
    b.backG.rotation.set(0, 0, 0);
    for (let i = 0; i < 2; i++) {
      b.arms[i].rotation.set(0, 0, 0);
      b.armX[i] = 0;
      b.feet[i].position.y = 0.21;
    }
    for (let i = 0; i < 3; i++) {
      const m = b.backBoxes[i];
      m.visible = true;
      m.position.set(b.backY[i][0], b.backY[i][1], b.backY[i][2]);
      m.rotation.set(0, 0, 0);
      m.scale.setScalar(1);
    }
    for (let i = 0; i < b.dust.n; i++) b.dust.a[i * 6] = 0;
    for (let i = 0; i < b.spark.n; i++) b.spark.a[i * 6] = 0;
    tickParts(b.dustIM, b.dust, 1e9);
    tickParts(b.sparkIM, b.spark, 1e9);
    b.dustIM.visible = false;
    b.sparkIM.visible = false;
    b.seen = false;
    b.dying = false;
    b.happyOn = false;
    b.landT0 = 0; b.landAim = null; b.throwPrev = '';
    b.mat.color.setScalar(1);
  },

  // 直った時 (index.js が毎コマ呼ぶ。絵は js/view/bosses/taishoheal.js)。
  collapse,
};