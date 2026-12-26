// 大かまどの絵 (025): 朱色の大きな炉のロボット。口の中で火が燃え、怒った目で主人公を見る。
// 主人公の 5 倍くらいの大きさ (半径 1 で作り、Group に e.r = 2.3 を掛ける。前は +z)。
// 足 4・炉の玉 (腹の帯とびょう)・口のわくと火と歯・白目とまぶた・頭のふた・煙突 2・
// 頭のふたの真ん中にゆるんで回る大きな金色のねじ・腕 2 (こぶし)。ふちの線 0.04 (動く部品すべて)。
// 直った時: 0〜0.35 秒で体はカメラの方へ回り、0.35 秒から顔がにっこり
// (白目を残してひとみとまぶたを消し、弧 ⌒ 2 つ + にっこりの口) に差し替わる。
// 動き (Walk): 体は |sin(now×3)|×0.06 はね、左右に 0.05 かたむく。足は 2 つずつ交互に上がる。
//   こぶしは前後に振る。煙突から白い丸い煙が 0.35 秒に 1 つ (0.3 → 0.7・0.9 秒で消える)。
// tell: 口の火が明るく、体は 1.08 倍にふくらんで小さくふるえ、こぶしを後ろへ引く。
//   床の帯は js/view/marks.js が描く (長さ 8.8・幅 e.r×2)。dash: 前へ 0.22 ラジアンかたむく。
// 体力が半分より下: 体が少し赤く、ねじは 2 倍速く回って高く浮き、まぶたが つり上がる。
// 当たった時: 真っ白にせず、体の色を 1.15 倍に明るくするだけ (0.08 秒・1 秒に 3 回まで)。
// 出てくる時: つかみクレーンと同じ (上 6 から 0.45 秒で落ち、0.25 秒つぶれて戻る。床に白い輪)。
// 直った時 (合計 2.45 秒 + きらっと紙ふぶき。絵は js/view/bosses/lastheal.js が描く):
//   頭の金色のねじが高く飛び、火がやさしい黄色になり、両方のこぶしを上げて振り、
//   はねて小さくなり、「きらっ」と星と紙ふぶき 90 枚。こわれて飛び散る絵は使わない。
// 描き物の数: 歩き 20 (足 1+ふち 1・体 1+ふち 1・顔 1+ふち 1・まぶた 1+ふち 1・火 1・ふた 1+ふち 1・
//   煙突 1+ふち 1・ねじ 1+ふち 1・腕 2+ふち 2・煙 1) + 影 2 (体・足)。220 の警報内におさめる。
import * as THREE from 'three';
import { toon, lineMat, shell } from '../kit.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { boltGeo } from '../kinds/bolt.js';
import {
  TAU, C_FIRE, FOOT_XZ, CHIM_XY, SMOKE_N, CONF_N, putSmoke, smokeTick,
  _m, _q, _p, _s, _c,
  footGeo, bodyGeo, faceGeo, happyFaceGeo, lidGeo, headLidGeo, chimneyGeo, armGeo, starGeo,
} from './lastparts.js';
import { collapse } from './lastheal.js';

export default {
  id: 'last',

  build(scene) {
    const mat = toon().clone();          // 体 (頂点色 × mat.color。当たった時 1.15 倍・半分以下で赤く)
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);
    const bodyG = new THREE.Group();    // はねるとかたむくとふくらみの内側
    root.add(bodyG);

    // 足 4 本 (2 つずつ交互に上がる。InstancedMesh で 1 描き。ふちの線も対の InstancedMesh)。
    const footG = footGeo();
    const feetIM = new THREE.InstancedMesh(footG, toon(), 4);
    feetIM.name = 'feet';
    feetIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    feetIM.castShadow = true;
    feetIM.frustumCulled = false;
    const feetLineIM = new THREE.InstancedMesh(shell(footG, 0.04), lineMat(), 4);
    feetLineIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    feetLineIM.frustumCulled = false;
    for (let i = 0; i < 4; i++) {
      _m.compose(_p.set(FOOT_XZ[i][0], 0.20, FOOT_XZ[i][1]), _q.identity(), _s.set(1, 1, 1));
      feetIM.setMatrixAt(i, _m);
      feetLineIM.setMatrixAt(i, _m);
    }
    bodyG.add(feetIM, feetLineIM);

    // 炉の体 (ふちの線 0.04。ふちは体の Mesh の子。部品の動きと大きさに跟着する)。
    const bg = bodyGeo();
    const body = new THREE.Mesh(bg, mat);
    body.name = 'body';
    body.castShadow = true;
    bodyG.add(body);
    body.add(new THREE.Mesh(shell(bg, 0.04), lineMat()));

    // 顔の静かな部品 (口のわく・歯・白目・ひとみ。ふちの線 0.04)。
    // 直った時 (lastheal.js) は 0.35 秒で geometry を happyFaceGeo に差し替える
    // (白目は残ってひとみがにっこり弧 ⌒ 2 つ・口もにっこり。まぶたは隠す)。hide() で戻す。
    const fg = faceGeo();
    const fgLine = shell(fg, 0.04);
    const face = new THREE.Mesh(fg, toon());
    face.name = 'face';
    bodyG.add(face);
    const faceLine = new THREE.Mesh(fgLine, lineMat());
    bodyG.add(faceLine);
    const hfg = happyFaceGeo();
    const hfgLine = shell(hfg, 0.04);

    // まぶた (体力が半分より下で つり上がる。1 つの mesh。ふちの線 0.04)。
    const lg = lidGeo();
    const lids = new THREE.Mesh(lg, toon());
    lids.name = 'lids';
    lids.add(new THREE.Mesh(shell(lg, 0.04), lineMat()));
    bodyG.add(lids);

    // 口の火 (光る材料。明るさがゆらぐ)。
    const fireMat = new THREE.MeshBasicMaterial({ color: C_FIRE });
    const fire = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.42, 0.10, 2, 0.10), fireMat);
    fire.name = 'fire';
    fire.position.set(0, 0.98, 1.03);
    bodyG.add(fire);

    // 頭のふた (後ろのふちがひも。コロを呼ぶ時 0.3 秒ぱかっと開く)。
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 2.26, -0.62);
    const hg = headLidGeo();
    const lid = new THREE.Mesh(hg, toon());
    lid.name = 'lid';
    lid.position.set(0, 0, 0.52);
    lid.add(new THREE.Mesh(shell(hg, 0.04), lineMat()));
    lidPivot.add(lid);
    bodyG.add(lidPivot);

    // 煙突 2 本 (ふちの線 0.04)。
    const cg = chimneyGeo();
    const chimney = new THREE.Mesh(cg, toon());
    chimney.name = 'chimney';
    chimney.add(new THREE.Mesh(shell(cg, 0.04), lineMat()));
    bodyG.add(chimney);

    // 頭のふたの真ん中の大きな金色のねじ (ゆるんで回り・ゆっくり浮き沈み)。
    const boltSpin = new THREE.Group();
    boltSpin.position.set(0, 2.46, -0.10);
    const bolg = boltGeo();
    const boltLine = shell(bolg, 0.04);   // 直った時飛ぶねじも同じふちを使う
    const bolt = new THREE.Mesh(bolg, toon());
    bolt.name = 'bolt';
    bolt.scale.setScalar(0.60);
    bolt.add(new THREE.Mesh(boltLine, lineMat()));
    boltSpin.add(bolt);
    bodyG.add(boltSpin);

    // 腕 2 本 (肩がひも。前後に振る・tell で後ろへ・dash で前へ・直った時上げて振る)。
    const arms = [];
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const arm = new THREE.Group();
      arm.position.set(side * 1.05, 1.25, 0.15);
      const ag = armGeo(side);            // 左右は鏡像なので、ふちもそれぞれ
      const armM = new THREE.Mesh(ag, toon());
      armM.name = 'arm';
      armM.add(new THREE.Mesh(shell(ag, 0.04), lineMat()));
      arm.add(armM);
      bodyG.add(arm);
      arms.push(arm);
    }

    // 煙突の煙 (白い丸い玉。InstancedMesh で 1 描き)。
    const smokeIM = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }),
      SMOKE_N);
    smokeIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    smokeIM.frustumCulled = false;
    smokeIM.visible = false;
    scene.add(smokeIM);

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
    flyBolt.scale.setScalar(0.60);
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

    const smkT0 = new Float32Array(SMOKE_N);
    const smkX = new Float32Array(SMOKE_N);
    const smkY = new Float32Array(SMOKE_N);
    const smkZ = new Float32Array(SMOKE_N);
    const smkBig = new Uint8Array(SMOKE_N);

    return {
      root, bodyG, feetIM, feetLineIM, mat, fireMat, lids, lidPivot, boltSpin, arms,
      face, faceLine, fg, fgLine, hfg, hfgLine,
      smokeIM, smkT0, smkX, smkY, smkZ, smkBig, smokeI: 0, smokeT: 0,
      ring, flySpin, starW, starY, confIM,
      seen: false, t0: 0, dying: false, happyOn: false,
      armX: [0, 0], flashUntil: 0, lastFlash: -1,
      sumPrev: 0, lidT: 0, puffN: 0, fireCalm: false,
      flyX: 0, flyY: 0, flyZ: 0, tLand: 0,
      lastR: 2.3, lastX: 0, lastZ: 0,
    };
  },

  // 生きている時 (e は S.enemies の大かまど)。
  draw(b, e, now, sim) {
    if (!b.seen) {
      b.seen = true; b.t0 = now; b.dying = false; b.puffN = 0;
      b.sumPrev = e.sumT; b.smokeT = now + 0.35; b.fireCalm = false;
      for (let i = 0; i < SMOKE_N; i++) b.smkT0[i] = 0;
    }
    const t = now - b.t0;
    const r = e.r;
    const root = b.root;
    root.visible = true;
    root.position.set(e.x, 0, e.z);
    root.rotation.y = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const angry = e.hp < e.max / 2;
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

    // 歩き: 体はねて左右にかたむく。足は 2 つずつ交互に上がる。
    const sp = Math.sin(now * 3);
    if (st === 'walk') {
      b.bodyG.position.y = Math.abs(sp) * 0.06;
      b.bodyG.rotation.z = sp * 0.05;
    } else {
      b.bodyG.position.y = 0;
      b.bodyG.rotation.z = 0;
    }
    for (let i = 0; i < 4; i++) {
      const lift = i < 2 ? Math.max(0, sp) : Math.max(0, -sp);
      _m.compose(_p.set(FOOT_XZ[i][0], 0.20 + lift * 0.16, FOOT_XZ[i][1]),
        _q.identity(), _s.set(1, 1, 1));
      b.feetIM.setMatrixAt(i, _m);
      b.feetLineIM.setMatrixAt(i, _m);
    }
    b.feetIM.instanceMatrix.needsUpdate = true;
    b.feetLineIM.instanceMatrix.needsUpdate = true;

    // tell: 体が 1.08 倍にふくらんで小さくふるえ、こぶしを後ろへ引く。
    // dash: 前へ 0.22 ラジアンかたむき、こぶしを前へ。
    let bs = 1;
    if (st === 'tell') {
      const u = Math.min(1, Math.max(0, 1 - (e.stT || 0)));
      bs = 1 + 0.08 * u;
      b.bodyG.position.x = Math.sin(now * 47) * 0.02;
    } else {
      b.bodyG.position.x = 0;
    }
    b.bodyG.scale.setScalar(bs);
    b.bodyG.rotation.x = st === 'dash' ? 0.22 : 0;

    // こぶし: 歩きは前後に振る (左右交互)。tell で後ろ (+0.55)、dash で前 (−0.7)。
    const swing = sp * 0.28;
    for (let i = 0; i < 2; i++) {
      const target = st === 'walk'
        ? (i === 0 ? swing : -swing)
        : st === 'tell' ? 0.55 : -0.7;
      b.armX[i] += (target - b.armX[i]) * 0.2;
      b.arms[i].rotation.x = b.armX[i];
    }

    // 頭のねじ: 1 秒に 0.6 回転 + ゆっくり浮き沈み。半分より下は 2 倍速く・高く。
    b.boltSpin.rotation.y = now * TAU * (angry ? 1.2 : 0.6);
    b.boltSpin.position.y = 2.46 + Math.sin(now * 2.2) * 0.06 + (angry ? 0.22 : 0);

    // まぶた: 半分より下は つり上がる (低くなる)。
    b.lids.position.y = angry ? -0.06 : 0;

    // 頭のふた: コロを呼ぶ時 (sumT が 8 に戻った時) 0.3 秒ぱかっと開き、大きな煙。
    if (e.sumT > b.sumPrev) {
      b.lidT = now;
      putSmoke(b, e, now, true);
      putSmoke(b, e, now, true);
    }
    b.sumPrev = e.sumT;
    let open = 0;
    if (b.lidT > 0) {
      const u = (now - b.lidT) / 0.3;
      if (u >= 0 && u < 1) open = Math.sin(Math.PI * u);
      else b.lidT = 0;
    }
    b.lidPivot.rotation.x = -0.85 * open;

    // 煙突から白い丸い煙 (0.35 秒に 1 つ)。
    b.smokeIM.visible = true;
    if (now >= b.smokeT) {
      b.smokeT = now + 0.35;
      putSmoke(b, e, now, false);
    }
    smokeTick(b, now);

    // 口の火: 明るさがゆらぐ。tell の間はもっと明るい。
    const fk = st === 'tell' ? 1.7 : 0.85 + 0.15 * Math.sin(now * 9.3);
    b.fireMat.color.setHex(C_FIRE).multiplyScalar(fk);

    // 当たった時: 真っ白にせず、体の色を 1.15 倍に明るく (0.08 秒・1 秒に 3 回まで)。
    if (e.hitT > 0 && now - b.lastFlash > 1 / 3) {
      b.lastFlash = now;
      b.flashUntil = now + 0.08;
    }
    const f = now < b.flashUntil ? 1.15 : 1;
    if (angry) b.mat.color.setRGB(1.22 * f, 0.82 * f, 0.78 * f);
    else b.mat.color.setScalar(f);
  },

  // 隠す (いない時と、直った絵が終わった時)。
  hide(b) {
    b.root.visible = false;
    b.ring.visible = false;
    b.flySpin.visible = false;
    b.starW.visible = false;
    b.starY.visible = false;
    b.confIM.count = 0;
    b.boltSpin.visible = true;
    b.lids.position.y = 0;
    b.lids.visible = true;              // 直った時に隠したまぶたを戻す (次に大物が出た時)
    b.lidPivot.rotation.x = 0;
    b.face.geometry = b.fg;               // 直った顔 (にっこり弧) を普通の顔に戻す
    b.faceLine.geometry = b.fgLine;
    b.happyOn = false;
    b.bodyG.position.set(0, 0, 0);
    b.bodyG.rotation.set(0, 0, 0);
    b.bodyG.scale.setScalar(1);
    for (let i = 0; i < 2; i++) {
      b.arms[i].rotation.set(0, 0, 0);
      b.arms[i].position.y = 1.25;       // 直った時に上げた肩を戻す
      b.armX[i] = 0;
    }
    for (let i = 0; i < SMOKE_N; i++) b.smkT0[i] = 0;
    smokeTick(b, 1e9);
    b.smokeIM.visible = false;
    b.seen = false;
    b.dying = false;
    b.fireCalm = false;
    b.mat.color.setScalar(1);
    b.fireMat.color.setHex(C_FIRE);
  },

  // 直った時 (index.js が毎コマ呼ぶ。絵は js/view/bosses/lastheal.js が描く)。
  collapse,
};
