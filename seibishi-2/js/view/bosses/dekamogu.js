// でかモグ (082): 発電所の屋上の途中の大物。絵の入口 (build/draw/hide)。
// 形は dekamoguparts.js、動きは dekamoguact.js、直った時の絵は dekamoguheal.js。
// 半径 1 で作り (前は +z)、e.r (1.8) を掛ける。向きは e.face (絵の yaw = π/2 − face)。
//   walk … 手をぐるぐる回しながら、よちよち (体が上下にゆれる)。
//   dive … 高さ 4 の山なりに飛び、頭から送風口に入る (最後の 0.15 秒で小さくなる)。
//          入った時、羽根の輪から白い風と木の葉。
//   under … いない間 (root は隠す)。飛び出す送風口がだんだん明るい橙に光り、
//          下から細い風と、ドリルの先が 3 回のぞく。
//   pop … ドリルを上にして「ばーんっ」と高さ 5 まで飛び出し、1 回転して着地
//          (白い輪 2 本・土けむり 12・床のねじがはねる)。
//   dizzy … その場でふらふら、目がぐるぐる、頭の上に黄色い星 3 つが回る。
//          体がふわっと黄色く光る (1 秒に 1 回)。
// 当たった時: 体の色を 1.15 倍に明るくする (1 秒に 3 回まで)。
// 動いた所にはふちの線 (shell 0.045) を子として付ける (目・ほっぺ・光は除く)。
import * as THREE from 'three';
import { toon, lineMat, shell } from '../kit.js';
import { boltGeo } from '../kinds/bolt.js';
import { drawDekamogu, hideDekamogu } from './dekamoguact.js';
import { collapse as collapseDekamogu } from './dekamoguheal.js';
import {
  C_STAR, feetGeo, bodyGeo, faceGeo, lidGeo, happyFaceGeo, helmetGeo,
  drillGeo, whiskerGeo, handGeo, glowGeo, starGeo, happyGeo,
} from './dekamoguparts.js';

const LINE = 0.045;   // ふちの線の厚さ (半径 1 の時。出来上がりで 0.08 メートル)

export default {
  id: 'dekamogu',
  happyGeo,   // にっこりの体は海に浮かぶ時 (portwave の HAPPY) も使う

  build(scene) {
    const mat = toon().clone();   // 当たった時の明るさ用 (共用の toon は変えない)
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);

    // 足 2 つ (動かない)。
    const fg = feetGeo();
    const feet = new THREE.Mesh(fg, mat);
    feet.name = 'dmFeet';
    feet.add(new THREE.Mesh(shell(fg, LINE), lineMat()));
    root.add(feet);

    // 体 (よちよちする組)。
    const bodyG = new THREE.Group();
    root.add(bodyG);
    const bg = bodyGeo();
    const body = new THREE.Mesh(bg, mat);
    body.name = 'dmBody';
    body.add(new THREE.Mesh(shell(bg, LINE), lineMat()));
    bodyG.add(body);

    // 顔の組 (0, 1.36, 0.78)。dizzy で faceG がぐるぐる回す。
    const faceG = new THREE.Group();
    faceG.position.set(0, 1.36, 0.78);
    bodyG.add(faceG);
    const face = new THREE.Mesh(faceGeo(), mat);
    face.name = 'dmFace';
    faceG.add(face);
    const lid = new THREE.Mesh(lidGeo(), mat);
    lid.name = 'dmLid';
    faceG.add(lid);
    // にっこりの弧 + ほっぺ (直った時に出す)。
    const happy = new THREE.Mesh(happyFaceGeo(), mat);
    happy.name = 'dmHappy';
    happy.visible = false;
    faceG.add(happy);

    // ヘルメット (後ろへ 12 度)。
    const helmetG = new THREE.Group();
    helmetG.position.set(0, 1.62, 0);
    helmetG.rotation.x = -12 * (Math.PI / 180);
    bodyG.add(helmetG);
    const hg = helmetGeo();
    const helmet = new THREE.Mesh(hg, mat);
    helmet.name = 'dmHelmet';
    helmet.add(new THREE.Mesh(shell(hg, LINE), lineMat()));
    helmetG.add(helmet);

    // 鼻のドリル (回る。drillG が (0, 0.98, 1.10))。
    const drillG = new THREE.Group();
    drillG.position.set(0, 0.98, 1.10);
    bodyG.add(drillG);
    const dg = drillGeo();
    const drill = new THREE.Mesh(dg, mat);
    drill.name = 'dmDrill';
    drill.add(new THREE.Mesh(shell(dg, LINE), lineMat()));
    drillG.add(drill);

    // ひげ 4 本。
    const wg = whiskerGeo();
    const whisker = new THREE.Mesh(wg, mat);
    whisker.name = 'dmWhisker';
    whisker.add(new THREE.Mesh(shell(wg, LINE), lineMat()));
    bodyG.add(whisker);

    // 手 2 つ (ぐるぐる回す。handG が (±1.02, 0.80, 0.40))。
    const hands = [];
    const handG = [];
    const hgd = handGeo();
    const hline = shell(hgd, LINE);
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(side * 1.02, 0.80, 0.40);
      bodyG.add(g);
      const h = new THREE.Mesh(hgd, mat);
      h.name = 'dmHand';
      h.add(new THREE.Mesh(hline, lineMat()));
      g.add(h);
      handG.push(g);
      hands.push(h);
    }

    // 体が黄色く光る (dizzy の「今がチャンス」の印)。
    const glow = new THREE.Mesh(glowGeo(), new THREE.MeshBasicMaterial({
      color: 0xffe08a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.name = 'dmGlow';
    glow.visible = false;
    bodyG.add(glow);

    // dizzy の黄色い星 3 つ (頭の上を回る)。動く物なのでふちの線も付ける。
    const stars = [];
    const stg = starGeo();
    const stline = shell(stg, LINE);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(stg, new THREE.MeshBasicMaterial({ color: C_STAR }));
      m.name = 'dmStar';
      m.add(new THREE.Mesh(stline, lineMat()));
      m.visible = false;
      bodyG.add(m);
      stars.push(m);
    }

    // 頭のねじ (回って浮く)。
    const boltTilt = new THREE.Group();
    boltTilt.position.set(0, 2.42, -0.06);
    const boltSpin = new THREE.Group();
    boltTilt.add(boltSpin);
    const bolg = boltGeo();
    const boltLine = shell(bolg, LINE);
    const bolt = new THREE.Mesh(bolg, mat);
    bolt.name = 'dmBolt';
    bolt.scale.setScalar(0.55);
    bolt.add(new THREE.Mesh(boltLine, lineMat()));
    boltSpin.add(bolt);
    bodyG.add(boltTilt);

    // 直った時に飛ぶねじ (頭から飛び去る)。
    const flyTilt = new THREE.Group();
    const flySpin = new THREE.Group();
    flyTilt.add(flySpin);
    const flyBolt = new THREE.Mesh(bolg, mat);
    flyBolt.name = 'dmFlyBolt';
    flyBolt.scale.setScalar(0.55);
    flyBolt.add(new THREE.Mesh(boltLine, lineMat()));
    flySpin.add(flyBolt);
    flyTilt.visible = false;
    scene.add(flyTilt);

    // pop の着地: 白い輪 2 本 + 土けむり 12 + 床のねじ 6 本。
    const rings = [];
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 24),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true,
          opacity: 0.85, side: THREE.DoubleSide }));
      m.name = 'dmRing';
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      rings.push(m);
    }
    const dustIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xb59a7a, transparent: true, opacity: 0.8 }), 12);
    dustIM.name = 'dmDust';
    dustIM.count = 0;
    dustIM.frustumCulled = false;
    scene.add(dustIM);
    const screws = [];
    const sg = boltGeo();
    const sline = shell(sg, LINE);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(sg, mat);
      m.name = 'dmScrew';
      m.scale.setScalar(0.18);
      m.add(new THREE.Mesh(sline, lineMat()));
      m.visible = false;
      scene.add(m);
      screws.push(m);
    }

    // dive の入り: 羽根の輪から白い風 12 + 木の葉 8。
    const windIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.05, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), 12);
    windIM.name = 'dmWind';
    windIM.count = 0;
    windIM.frustumCulled = false;
    scene.add(windIM);
    const leafIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x7ad46b, transparent: true,
        opacity: 0.9, side: THREE.DoubleSide }), 8);
    leafIM.name = 'dmLeaf';
    leafIM.count = 0;
    leafIM.frustumCulled = false;
    scene.add(leafIM);

    // under: 飛び出す送風口の中の橙の光 + 下からの細い風 8 + のぞくドリルの先。
    const ventGlow = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24),
      new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true,
        opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide }));
    ventGlow.name = 'dmVentGlow';
    ventGlow.rotation.x = -Math.PI / 2;
    ventGlow.visible = false;
    scene.add(ventGlow);
    const ventWindIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.5, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }), 8);
    ventWindIM.name = 'dmVentWind';
    ventWindIM.count = 0;
    ventWindIM.frustumCulled = false;
    scene.add(ventWindIM);
    const peekG = drillGeo();
    const peek = new THREE.Mesh(peekG, mat);
    peek.name = 'dmPeek';
    peek.add(new THREE.Mesh(shell(peekG, LINE), lineMat()));
    peek.visible = false;
    scene.add(peek);

    // 直った時の星 + 紙ふぶき 60 枚。
    const kg = starGeo();
    const starW = new THREE.Mesh(kg, new THREE.MeshBasicMaterial({ color: 0xffffff,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const starY = new THREE.Mesh(kg, new THREE.MeshBasicMaterial({ color: 0xffe98a,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    starW.name = 'dmStarW';
    starY.name = 'dmStarY';
    starW.visible = false;
    starY.visible = false;
    scene.add(starW, starY);
    const conf = [];
    const cg = new THREE.PlaneGeometry(0.2, 0.14);
    const palette = [0xff5a3c, 0xffd02e, 0x37b6ff, 0x7ad46b, 0xff8cc0, 0xffffff];
    for (let i = 0; i < 60; i++) {
      const m = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({
        color: palette[i % 6], side: THREE.DoubleSide, transparent: true }));
      m.name = 'dmConf';
      m.visible = false;
      scene.add(m);
      conf.push(m);
    }

    // 粒の覚え (最初に作り、毎コマは配列の再作成をしない)。
    const dust = [];
    for (let i = 0; i < 12; i++) dust.push({ t0: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, sz: 1, life: 1 });
    const wind = [];
    for (let i = 0; i < 12; i++) wind.push({ t0: -1, x: 0, y: 0, z: 0, a: 0, sp: 1, life: 1 });
    const leaf = [];
    for (let i = 0; i < 8; i++) leaf.push({ t0: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, life: 1 });
    const screw = [];
    for (let i = 0; i < 6; i++) screw.push({ t0: -1, x: 0, y: 0, z: 0, vy: 0, a: 0 });

    return {
      root, bodyG, faceG, face, lid, happy, helmetG, drillG, whisker,
      handG, hands, glow, stars, boltTilt, boltSpin, flyTilt, flySpin,
      rings, dustIM, screws, windIM, leafIM, ventGlow, ventWindIM, peek,
      starW, starY, conf, mat,
      dust, wind, leaf, screw,
      seen: false, t0: 0, dying: false, happyOn: false,
      flashUntil: 0, lastFlash: -1, prevSt: 'walk',
      popT: -1, popDone: false, landT: -1, ringR: 1, ringX: 0, ringZ: 0,
      flyX: 0, flyY: 0, flyZ: 0, tLand: 0,
    };
  },

  // 1 コマの絵 (dekamoguact.js)。
  draw(b, e, now, sim) { drawDekamogu(b, e, now, sim); },

  // 隠す (次に出た時は全部元に戻る)。
  hide(b) { hideDekamogu(b); },

  // 直った時の絵 (dekamoguheal.js。4.85 秒)。
  collapse(b, d, t, now) { collapseDekamogu(b, d, t, now); },

  // 海へ落ちる体 (051l。港の bigWave は boss を落とさないが、形をそろうために)。
  fall(b, x, y, z, yaw, pitch, roll, r, now) {
    const root = b.root;
    root.visible = true;
    root.position.set(x, y, z);
    root.rotation.set(pitch, yaw, roll, 'YXZ');
    root.scale.set(r, r, r);
  },
};
