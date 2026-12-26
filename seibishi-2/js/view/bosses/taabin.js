// 大タービンの絵 (071): 発電所の屋上の最後の大物。大きな羽根車の大物。
// 主人公の 5 倍くらいの大きさ (半径 1 で作り、Group に e.r = 2.3 を掛ける。前は +z)。
// 足 3 本・平たい紫の体と黄色い帯・上の枠・回る羽根 6 枚 (水色と白)・まん中の半球と頭のねじ・
// 白目 2 とひとみ・まぶた・よこ長の口と中の板 3 枚・ほっぺ 2。ふちの線 0.04 (動く部品すべて。
// 目とほっぺには付けない)。
// 動き (draw) と隠す (hide) は js/view/bosses/taabinact.js に分けた (1 file 400 行の決まり)。
// 形と小道具は taabinparts.js・直った時の絵は taabinheal.js。
// 出てくる時: 上 6 から 0.45 秒で落ち、0.25 秒つぶれて戻る。床に白い輪。
// 直った時 (合計 4.85 秒。絵は js/view/bosses/taabinheal.js が描く)。
import * as THREE from 'three';
import { toon, lineMat, shell } from '../kit.js';
import { boltGeo } from '../kinds/bolt.js';
import {
  TAU, EYE_X, C_BLADE, C_WHITE, CONF_N, PETAL_N,
  LEG_N, BLADE_N, WIND_N, RING_N, CLOUD_N, TRAIL_N, DUST_N, CONF_COLORS, FOOT_XZ,
  _m, _q, _p, _s, _c,
  footGeo, bodyGeo, frameGeo, bladeGeo, hubGeo, whiteGeo, pupilGeo, lidGeo,
  mouthGeo, cheekGeo, happyGeo, starGeo, suckSpiralGeo,
} from './taabinparts.js';
import { collapse } from './taabinheal.js';
import { drawTaabin, hideTaabin } from './taabinact.js';

export default {
  id: 'taabin',

  build(scene) {
    const mat = toon().clone();          // 体 (頂点色 × mat.color。当たった時 1.15 倍)
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);
    const bodyG = new THREE.Group();    // ゆれとかがみとふくらみの内側
    root.add(bodyG);

    // 足 3 本 (120 度ずつ。InstancedMesh で 1 描き。ふちの線も対の InstancedMesh)。
    const fg = footGeo();
    const feetIM = new THREE.InstancedMesh(fg, toon(), LEG_N);
    feetIM.name = 'feet';
    feetIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    feetIM.castShadow = true;
    feetIM.frustumCulled = false;
    const feetLineIM = new THREE.InstancedMesh(shell(fg, 0.04), lineMat(), LEG_N);
    feetLineIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    feetLineIM.frustumCulled = false;
    for (let i = 0; i < LEG_N; i++) {
      _m.compose(_p.set(FOOT_XZ[i][0], 0.17, FOOT_XZ[i][1]), _q.identity(), _s.set(1, 1, 1));
      feetIM.setMatrixAt(i, _m);
      feetLineIM.setMatrixAt(i, _m);
    }
    bodyG.add(feetIM, feetLineIM);

    // 体 (平たい丸 + 帯。ふちは体の Mesh の子)。
    const bg = bodyGeo();
    const body = new THREE.Mesh(bg, mat);
    body.name = 'taBody';
    body.castShadow = true;
    bodyG.add(body);
    body.add(new THREE.Mesh(shell(bg, 0.04), lineMat()));

    // 上の枠 (目より後ろ)。
    const frg = frameGeo();
    const frame = new THREE.Mesh(frg, toon());
    frame.name = 'taFrame';
    bodyG.add(frame);
    frame.add(new THREE.Mesh(shell(frg, 0.04), lineMat()));

    // 羽根 6 枚 (ねじれた板。水色と白を 1 枚おき。pivot が e.spin の速さで回る)。
    const bladePivots = [];
    const blades = [];
    for (let i = 0; i < BLADE_N; i++) {
      const piv = new THREE.Group();
      piv.position.set(0, 1.50, -0.16);
      piv.rotation.y = (i / BLADE_N) * TAU;
      const blg = bladeGeo(i % 2 ? C_WHITE : C_BLADE);
      const bl = new THREE.Mesh(blg, toon());
      bl.name = 'taBlade';
      bl.position.set(0.40, 0, 0);
      bl.add(new THREE.Mesh(shell(blg, 0.04), lineMat()));
      piv.add(bl);
      bodyG.add(piv);
      bladePivots.push(piv);
      blades.push(bl);
    }

    // 羽根のまん中 (半球) + 頭のねじ (bolt.js 0.5。ゆるんで回る)。
    const hg = hubGeo();
    const hub = new THREE.Mesh(hg, toon());
    hub.name = 'taHub';
    bodyG.add(hub);
    hub.add(new THREE.Mesh(shell(hg, 0.04), lineMat()));

    const boltSpin = new THREE.Group();
    boltSpin.position.set(0, 1.62, -0.16);
    const bolg = boltGeo();
    const boltLine = shell(bolg, 0.04);   // 直った時飛ぶねじも同じふちを使う
    const bolt = new THREE.Mesh(bolg, toon());
    bolt.name = 'taBolt';
    bolt.scale.setScalar(0.5);
    bolt.add(new THREE.Mesh(boltLine, lineMat()));
    boltSpin.add(bolt);
    bodyG.add(boltSpin);

    // 白目 2 つ (ふちの線は付けない)。
    const white = new THREE.Mesh(whiteGeo(), toon());
    white.name = 'taWhite';
    bodyG.add(white);

    // ひとみ (group がまん中を軸にぐるぐる回る。ふちの線は付けない)。
    const pupilG = new THREE.Group();
    pupilG.position.set(0, 1.12, 0.86);
    pupilG.rotation.x = EYE_X;
    const pupil = new THREE.Mesh(pupilGeo(), toon());
    pupil.name = 'taPupil';
    pupilG.add(pupil);
    bodyG.add(pupilG);

    // まぶた (まん中が低い。ふちの線は付けない)。
    const lids = new THREE.Mesh(lidGeo(), toon());
    lids.name = 'taLid';
    bodyG.add(lids);

    // 口 (よこ長・はば 0.7。中にうすい横の板 3 枚。吸う時に 1.6 倍に開く)。
    const mg = mouthGeo();
    const mouth = new THREE.Mesh(mg, toon());
    mouth.name = 'taMouth';
    mouth.position.set(0, 0.74, 0.94);
    mouth.add(new THREE.Mesh(shell(mg, 0.04), lineMat()));
    bodyG.add(mouth);

    // ほっぺ 2 つ (ふちの線は付けない)。
    const cheek = new THREE.Mesh(cheekGeo(), toon());
    cheek.name = 'taCheek';
    bodyG.add(cheek);

    // 直った時のにっこりの弧 ⌒ (普段は隠し。taabinheal.js が 0.35 秒で見せる)。
    const happy = new THREE.Mesh(happyGeo(), toon());
    happy.name = 'taHappy';
    happy.visible = false;
    bodyG.add(happy);

    // こまの時の羽根のぼけた円 (普段は隠し)。
    const blur = new THREE.Mesh(
      new THREE.CircleGeometry(0.82, 26),
      new THREE.MeshBasicMaterial({
        color: C_BLADE, transparent: true, opacity: 0.5,
        side: THREE.DoubleSide, depthWrite: false }));
    blur.name = 'taBlur';
    blur.rotation.x = -Math.PI / 2;
    blur.position.set(0, 1.53, -0.16);
    blur.visible = false;
    bodyG.add(blur);

    // 吸う時の風の線 24 本 (白と水色。濃さ 45%)。
    const windIM = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.05, 0.05),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }),
      WIND_N);
    windIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    windIM.frustumCulled = false;
    windIM.visible = false;
    for (let i = 0; i < WIND_N; i++) windIM.setColorAt(i, _c.setHex(i % 2 ? C_WHITE : C_BLADE));
    scene.add(windIM);

    // 吸う時の床のうすい水色のうずの輪 (床の印。ふちの線は付けない)。
    const spiral = new THREE.Mesh(suckSpiralGeo(),
      new THREE.MeshBasicMaterial({ color: C_BLADE, transparent: true, opacity: 0.4, depthWrite: false }));
    spiral.name = 'taSpiral';
    spiral.visible = false;
    scene.add(spiral);

    // ふき飛ばす時の白い風の輪 3 本。
    const ringGeo = new THREE.RingGeometry(0.88, 1.0, 28);
    const rings = [];
    for (let k = 0; k < RING_N; k++) {
      const rm = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.75,
        side: THREE.DoubleSide, depthWrite: false }));
      rm.rotation.x = -Math.PI / 2;
      rm.visible = false;
      scene.add(rm);
      rings.push(rm);
    }

    // ふき飛ばす時の丸い雲 10。
    const cloudIM = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }),
      CLOUD_N);
    cloudIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    cloudIM.frustumCulled = false;
    cloudIM.visible = false;
    scene.add(cloudIM);

    // こまの紫と白の風の尾 + 土けむり。
    const trailIM = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 8, 6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }),
      TRAIL_N);
    trailIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    trailIM.frustumCulled = false;
    trailIM.visible = false;
    scene.add(trailIM);
    const dustIM = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x9a8a7a, transparent: true, opacity: 0.5, depthWrite: false }),
      DUST_N);
    dustIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    dustIM.frustumCulled = false;
    dustIM.visible = false;
    scene.add(dustIM);

    // 出てくる時の床の白い輪。
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    ring.visible = false;
    scene.add(ring);

    // 直った時飛ぶねじ (普段は隠し。world の位置へ置く)。
    const flySpin = new THREE.Group();
    const flyBolt = new THREE.Mesh(bolg, toon());
    flyBolt.name = 'flyBolt';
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

    // 紙ふぶき 90 枚 (直った時の最後に。色は CONF_COLORS を回す)。
    const confIM = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.22, 0.15),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true }),
      CONF_N);
    confIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    confIM.frustumCulled = false;
    confIM.count = 0;
    for (let i = 0; i < CONF_N; i++) confIM.setColorAt(i, _c.setHex(CONF_COLORS[i % CONF_COLORS.length]));
    scene.add(confIM);

    // 直った時に舞い上がる色の紙 (花びらのように)。
    const petalIM = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.22, 0.15),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true }),
      PETAL_N);
    petalIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    petalIM.frustumCulled = false;
    petalIM.count = 0;
    for (let i = 0; i < PETAL_N; i++) petalIM.setColorAt(i, _c.setHex(CONF_COLORS[i % CONF_COLORS.length]));
    scene.add(petalIM);

    const mkArr = (n) => new Float32Array(n);
    return {
      root, bodyG, feetIM, feetLineIM, mat,
      bladePivots, blades, boltSpin, pupilG, pupil, lids, mouth, happy, blur,
      windIM, spiral, rings, cloudIM, trailIM, dustIM,
      trlT0: mkArr(TRAIL_N), trlX: mkArr(TRAIL_N), trlY: mkArr(TRAIL_N), trlZ: mkArr(TRAIL_N),
      dusT0: mkArr(DUST_N), dusX: mkArr(DUST_N), dusY: mkArr(DUST_N), dusZ: mkArr(DUST_N),
      trailI: 0, dustI: 0, trailN: 0,
      ring, flySpin, starW, starY, confIM, petalIM,
      seen: false, t0: 0, dying: false, happyOn: false,
      bladeAng: 0, topAng: 0, prevNow: 0, mouthS: 1, blowT0: -1,
      trailT: 0, dustT: 0, flashUntil: 0, lastFlash: -1,
      flyX: 0, flyY: 0, flyZ: 0, tLand: 0,
    };
  },

  // 生きている時 (js/view/bosses/taabinact.js)。
  draw: drawTaabin,

  // 隠す (同じく taabinact.js)。
  hide: hideTaabin,

  // 直った時 (index.js が毎コマ呼ぶ。絵は js/view/bosses/taabinheal.js が描く)。
  collapse,
};