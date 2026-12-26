// 主人公の絵つくり (013 → 021b): buildPlayer だけ。動き (syncPlayer) は player.js に残す。
// 021b: 顔と服を作り直した (かわいらしい整備士。絵だけ。sim は触っていない)。
//   頭: 球 0.33 (20×14)・耳・前髪 (上の 45%)・縦めの目+光・ほっぺ・にっこりの口。
//     顔の物は頭の表面から 0.02 ほど出して、どの向きでもうまらない。
//   ヘルメット (headG は (0, 1.20, 0) へ): まるい上 (球 0.37 の上半分)・
//     つばは前だけ (半径 0.46・厚さ 0.05・前の 140 度・前を 10 度上げる)。
//     後ろと横は細い帯 (半径 0.39・高さ 0.07)。橙の太い線 (半径 0.36)。
//     前のまん中に黄色い歯車のしるし (半径 0.09・歯 6 つ・後ろへ 35 度)。
//     つばの下のふちは目の上の端より 0.04 上 (目がにかくれない)。
//   服: 半そでのシャツ (肩の玉 0.15 と腕) クリーム #fff3dc。
//     つなぎ (緑) は胴の半径 0.22 (上)・0.30 (下)。肩ひも・黄色いボタン・胸のポケット。
//     靴は角の丸い箱 0.20×0.15×0.32 #6e4a26・底 #fff3dc (厚さ 0.04)。
//     右手 (side -1) の手袋に銀のスパナを combine (柄のまん中が手・上へ立てて持つ。
//     手袋の物なので走ると腕と一緒に振れる。draw call もふやさずに済む)。
//   ふち: 遊びの時は今のまま (内 #2a2230 + 外 白)。始めの画面の時は
//     view が渡すフラグで外の白いふち (whiteLine) と足もとの白い光・緑の輪を消す。
//   絵の大きさは 1.25 倍のまま (足もとの輪は 1 倍)。当たる大きさは sim のまま。
// 029b: 足もとの輪と光を layers.js の表にそろえた (ring 0.06・glow 0.05・
//   取った時の光の輪も ring 段・足もとの土けむりは stain 段)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join, shell, toon, lineMat } from './kit.js';
import { LAYERS, useLayer } from './layers.js';
import { SUITS } from './suit.js';   // 091b: 作業服の色は js/view/suit.js が決める

const C_SUIT = SUITS.green.suit;    // つなぎ (緑)
const C_SHIRT = 0xfff3dc;   // 半そでのシャツと靴の底 (クリーム)
const C_GLOVE = 0xff8a1f;   // 手袋とヘルメットのとさか (橙)
const C_SKIN = 0xffd2a8;    // 肌
const C_EAR = 0xffc190;     // 耳
const C_HAIR = 0x5a3a28;    // 前髪 (茶)
const C_EYE = 0x2a2230;     // 目
const C_CHEEK = 0xff9d8a;   // ほっぺ
const C_MOUTH = 0x8a3a2a;   // 口
const C_HELM = 0xffffff;    // 丸いヘルメット (白)
const C_TRIM = SUITS.green.trim;    // 肩ひも (濃い緑)
const C_BTN = 0xffd02e;     // ボタンと歯車のしるし (黄)
const C_POCKET = SUITS.green.pocket;  // 胸のポケット
const C_BOOT = 0x6e4a26;    // 靴 (茶)
const C_WRENCH = 0xd5dbe3;  // スパナ (銀)
const C_METAL = 0xc8ccd4;   // 道具箱の金具 (銀)
const C_BOX = 0xb8793d;     // 背中の道具箱
const C_BOXLID = 0x6e4a26;  // 道具箱の蓋 (濃い茶)

// 外側の白いふち (主人公だけの印)。内側の濃いふち (#2a2230) は kit の lineMat。
const whiteLine = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });

// 二重のふち: 同じ geometry の BackSide を 2 枚重ねる (内 0.045・外 0.10)。
// 外側の線は内側より大きい為、内側の線は奥に隠れて、外側だけに白が見える。
// whites に外側の白いふちを集める (始めの画面ではここだけ消す)。
function addRim(mesh, geo, whites) {
  const inner = new THREE.Mesh(shell(geo, 0.045), lineMat());
  const outer = new THREE.Mesh(shell(geo, 0.10), whiteLine);
  // 066b: ふちの線の目印 (playerghost.js が写しを付けない為)。
  inner.userData.rim = true;
  outer.userData.rim = true;
  mesh.add(inner, outer);
  whites.push(outer);
}

// 足もとのやわらかい光の円 (半径 2.2・濃さ 25%・中心から外へ薄くなる)。
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function buildPlayer(scene) {
  const g = new THREE.Group();
  const whites = [];   // 外の白いふち (始めの画面では消す)

  // 足もと (床の上。絵の 1.25 倍の影響を受けない様に g の直下)。
  // 029b: glow 段 (床 0.05)・輪は ring 段 (床 0.06)。赤い帯・黄色い印・土けむりより上。
  //   輪は transparent (useLayer の depthWrite=false と合わせて、transparent 経路で
  //   renderOrder 6 = 一番最後に描画される。不透明のままだと赤い帯の下になる)。
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false }));
  glow.position.y = LAYERS.glow.y;
  useLayer(glow, 'glow');
  const ringW = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.84, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
  ringW.position.y = LAYERS.ring.y;
  useLayer(ringW, 'ring');
  const ringG = new THREE.Mesh(
    new THREE.RingGeometry(0.84, 1.06, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: C_SUIT, transparent: true }));
  ringG.position.y = LAYERS.ring.y;
  useLayer(ringG, 'ring');
  g.add(glow, ringW, ringG);

  // 絵の本体 (ここから上が 1.25 倍。弾むのは torso)。
  const fig = new THREE.Group();
  fig.scale.setScalar(1.25);
  g.add(fig);
  const torso = new THREE.Group();
  fig.add(torso);

  // 材料は toon。kit の共用材料を clone して、取った時の光 (emissive) を
  // 主人公だけの物にする (共用材料を変えると敵全部が光る)。
  const suitMat = toon().clone();
  const shirtMat = toon().clone();   // 腕だけ (取った時の光は体だけの物)
  const helmMat = toon().clone();
  const gloveMat = toon().clone();
  const boxMat = toon().clone();

  // 体 (胴+肩当て+首の後ろの渡り+肩ひも+ボタン+胸のポケットを 1 つに。
  // 頂点色: 胴と渡りはつなぎ色、肩当てはシャツ色、肩ひもは濃い緑、
  // ボタンは黄、ポケットは薄い緑)。
  const torsoGeo = join([
    piece(new THREE.CylinderGeometry(0.22, 0.30, 0.56, 12), C_SUIT, { at: [0, 0.66, 0] }),
    piece(new THREE.SphereGeometry(0.15, 8, 6), C_SHIRT, { at: [-0.28, 0.90, 0] }),
    piece(new THREE.SphereGeometry(0.15, 8, 6), C_SHIRT, { at: [0.28, 0.90, 0] }),
    piece(new THREE.BoxGeometry(0.5, 0.15, 0.18), C_SUIT, { at: [0, 0.92, -0.12] }),
    piece(new THREE.BoxGeometry(0.075, 0.30, 0.05), C_TRIM, { at: [-0.12, 0.84, 0.20] }),
    piece(new THREE.BoxGeometry(0.075, 0.30, 0.05), C_TRIM, { at: [0.12, 0.84, 0.20] }),
    piece(new THREE.SphereGeometry(0.032, 6, 4), C_BTN, { at: [-0.12, 0.73, 0.27] }),
    piece(new THREE.SphereGeometry(0.032, 6, 4), C_BTN, { at: [0.12, 0.73, 0.27] }),
    piece(new THREE.BoxGeometry(0.20, 0.14, 0.04), C_POCKET, { at: [0, 0.64, 0.29] }),
  ]);
  const body = new THREE.Mesh(torsoGeo, suitMat);
  body.castShadow = true;
  addRim(body, torsoGeo, whites);
  torso.add(body);

  // 足 2 本 (腰のひざから振る。靴は角の丸い箱+底の帯。ふちは付けない)。
  // 066a: 円柱そのままでは頂点色が無く toon() で真っ黒になる為、
  // piece でつなぎ色を頂点に塗ってから join する。
  const legGeo = join([piece(new THREE.CylinderGeometry(0.08, 0.09, 0.3, 8), C_SUIT)]);
  const bootGeo = join([
    piece(new RoundedBoxGeometry(0.20, 0.15, 0.32, 1, 0.04), C_BOOT),
    piece(new THREE.BoxGeometry(0.20, 0.04, 0.32), C_SHIRT, { at: [0, -0.055, 0] }),
  ]);
  const legs = [];
  const boots = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.12, 0.44, 0);
    const leg = new THREE.Mesh(legGeo, suitMat);
    leg.position.y = -0.15; leg.castShadow = true;
    const boot = new THREE.Mesh(bootGeo, toon());
    boot.position.set(0, -0.32, 0.03); boot.castShadow = true;
    hip.add(leg, boot);
    torso.add(hip);
    legs.push(hip);
    boots.push(boot);
  }

  // 腕 2 本 (肩から振る。半そでのシャツ色。先っぺに橙の大きな手袋 1.2 倍と二重のふち)。
  // 右手 (side -1) の手袋には銀のスパナを combine してある: 柄のまん中が手で、
  // 上へ立てて持つ (口が上を向く C 字型の頭)。手袋の物なので走ると腕と一緒に振れる。
  // 066a: 円柱そのままでは頂点色が無く toon() で真っ黒になる為、
  // piece でシャツ色を頂点に塗ってから join する。
  const armGeo = join([piece(new THREE.CylinderGeometry(0.06, 0.06, 0.32, 8), C_SHIRT)]);
  const gloveGeo = piece(new THREE.SphereGeometry(0.17 * 1.2, 10, 8), C_GLOVE);
  const wrenchGeo = join([
    piece(new RoundedBoxGeometry(0.08, 0.50, 0.05, 1, 0.02), C_WRENCH),
    piece(new THREE.TorusGeometry(0.11, 0.045, 8, 14, Math.PI * 1.5), C_WRENCH,
      { at: [0, 0.32, 0], rot: [0, 0, Math.PI * 0.75] }),
  ]);
  const arms = [];
  const gloves = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.29, 0.86, 0);
    const arm = new THREE.Mesh(armGeo, shirtMat);
    arm.position.y = -0.16; arm.castShadow = true;
    const gGeo = side === -1 ? join([gloveGeo, wrenchGeo]) : gloveGeo;
    const glove = new THREE.Mesh(gGeo, gloveMat);
    glove.position.y = -0.36; glove.castShadow = true;
    addRim(glove, gGeo, whites);
    shoulder.add(arm, glove);
    torso.add(shoulder);
    arms.push(shoulder);
    gloves.push(glove);
  }

  // 頭 (肌) と二重のふち。headG は (0, 1.20, 0)。
  const headG = new THREE.Group();
  headG.position.set(0, 1.20, 0);
  torso.add(headG);
  const headGeo = piece(new THREE.SphereGeometry(0.33, 20, 14), C_SKIN);
  const head = new THREE.Mesh(headGeo, toon());
  head.castShadow = true;
  addRim(head, headGeo, whites);
  headG.add(head);

  // 前髪: 球 0.335 の上の 45% だけ (ふちは付けない。ヘルメットの下から前髪が出る)。
  const hair = new THREE.Mesh(
    piece(new THREE.SphereGeometry(0.335, 16, 5, 0, Math.PI * 2, 0, Math.PI * 0.45),
      C_HAIR, { at: [0, 0.015, -0.01] }),
    toon());
  headG.add(hair);

  // 顔: 縦めの目 2+光 2+ほっぺ 2+にっこりの口を combine して 1 つに (draw call 1)。
  // 目は頭の表面 (その高さで 0.306 前後) から 0.02 ほど出し、どの向きでもうまらない。
  const face = new THREE.Mesh(join([
    piece(new THREE.SphereGeometry(0.5, 8, 6), C_EYE,
      { at: [-0.115, -0.045, 0.305], scale: [0.052, 0.085, 0.03] }),
    piece(new THREE.SphereGeometry(0.5, 8, 6), C_EYE,
      { at: [0.115, -0.045, 0.305], scale: [0.052, 0.085, 0.03] }),
    piece(new THREE.SphereGeometry(0.02, 6, 4), 0xffffff, { at: [-0.097, -0.015, 0.335] }),
    piece(new THREE.SphereGeometry(0.02, 6, 4), 0xffffff, { at: [0.133, -0.015, 0.335] }),
    piece(new THREE.SphereGeometry(0.5, 6, 4), C_CHEEK,
      { at: [-0.19, -0.115, 0.265], scale: [0.055, 0.035, 0.02] }),
    piece(new THREE.SphereGeometry(0.5, 6, 4), C_CHEEK,
      { at: [0.19, -0.115, 0.265], scale: [0.055, 0.035, 0.02] }),
    // にっこり: 下向きの開いた弧 (半円の torus を z に 180 度回す)。
    piece(new THREE.TorusGeometry(0.05, 0.014, 6, 12, Math.PI), C_MOUTH,
      { at: [0, -0.125, 0.315], rot: [0, 0, Math.PI] }),
  ]), new THREE.MeshBasicMaterial({ vertexColors: true }));
  headG.add(face);

  // ヘルメット: まるい上 (球 0.37 の上半分)・前の 140 度だけのつば・
  // 後ろと横の細い帯・橙の太い線・黄色い歯車のしるしを 1 つの geometry に combine。
  // つばの下のふち (y 0.095) は目の上の端 (y -0.0025) より 0.04 上にある。
  // つばは前の扇形を extrude して横に寝かせ、前を 10 度上げた物。
  const brimShape = new THREE.Shape();
  brimShape.moveTo(0, 0);
  brimShape.absarc(0, 0, 0.46, -Math.PI * 160 / 180, -Math.PI * 20 / 180, false);
  brimShape.lineTo(0, 0);
  const brimGeo = new THREE.ExtrudeGeometry(brimShape,
    { depth: 0.05, bevelEnabled: false, curveSegments: 12 });
  brimGeo.rotateX(-Math.PI / 2);
  brimGeo.translate(0, -0.025, 0);
  // 歯車のしるし: 丸い板+歯 6 つをまん中に作ってから、後ろへ 35 度傾けて
  // 前のまん中 (0, 0.27, 0.33) に置く (つばの上。めりこまない様に表面へ出す)。
  const gearParts = [
    piece(new THREE.CylinderGeometry(0.062, 0.062, 0.024, 10), C_BTN, { rot: [Math.PI / 2, 0, 0] }),
  ];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    gearParts.push(piece(new THREE.BoxGeometry(0.034, 0.034, 0.024), C_BTN,
      { at: [0.075 * Math.cos(a), 0.075 * Math.sin(a), 0], rot: [0, 0, a] }));
  }
  const gearGeo = join(gearParts);
  gearGeo.rotateX(-Math.PI * 35 / 180);
  gearGeo.translate(0, 0.27, 0.33);
  const helmGeo = join([
    piece(new THREE.SphereGeometry(0.37, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2),
      C_HELM, { at: [0, 0.10, 0] }),
    piece(brimGeo, C_HELM, { rot: [-Math.PI * 10 / 180, 0, 0], at: [0, 0.12, 0.03] }),
    piece(new THREE.CylinderGeometry(0.39, 0.39, 0.07, 20, 1, true,
      Math.PI * 70 / 180, Math.PI * 220 / 180), C_HELM, { at: [0, 0.09, 0] }),
    piece(new THREE.TorusGeometry(0.36, 0.055, 6, 16, Math.PI), C_GLOVE,
      { at: [0, 0.10, 0], rot: [0, Math.PI / 2, 0] }),
    gearGeo,
  ]);
  const helmet = new THREE.Mesh(helmGeo, helmMat);
  helmet.castShadow = true;
  addRim(helmet, helmGeo, whites);
  headG.add(helmet);

  // えりとベルト (濃い緑) を 1 つの mesh に。
  const trim = new THREE.Mesh(join([
    piece(new THREE.CylinderGeometry(0.17, 0.21, 0.09, 10), C_TRIM, { at: [0, 0.97, 0] }),
    piece(new THREE.CylinderGeometry(0.315, 0.32, 0.08, 12), C_TRIM, { at: [0, 0.46, 0] }),
  ]), toon());
  torso.add(trim);

  // 背中に四角い道具箱 (蓋の帯+銀の金具を combine。歩くとゆれる。二重のふち)。
  // 箱の中心を原点にした geometry なので、rotation.z の揺れが正しく回る。
  const boxGeo = join([
    piece(new THREE.BoxGeometry(0.46, 0.3, 0.22), C_BOX),
    piece(new THREE.BoxGeometry(0.48, 0.06, 0.24), C_BOXLID, { at: [0, 0.1, 0] }),
    piece(new THREE.TorusGeometry(0.07, 0.02, 6, 12, Math.PI), C_METAL, { at: [0, 0.13, 0] }),
    piece(new THREE.BoxGeometry(0.05, 0.2, 0.04), C_METAL, { at: [0.11, 0.2, 0] }),
    piece(new THREE.BoxGeometry(0.1, 0.06, 0.045), C_METAL, { at: [0.11, 0.31, 0] }),
  ]);
  const box = new THREE.Mesh(boxGeo, boxMat);
  box.position.set(0, 0.86, -0.34); box.castShadow = true;
  addRim(box, boxGeo, whites);
  torso.add(box);

  // ねじを取った時の小さな光 (RULES 10)。ヘルメットの上にでる金色のひとりはな。
  // 029c: ふちは 細い白い物 (太さ 0.45 倍)。光っている間だけ見せる (0.3 秒)。
  const spark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11),
    new THREE.MeshBasicMaterial({ color: 0xffc21a }));
  const sparkRim = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.128),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }));
  spark.add(sparkRim);
  spark.position.y = 1.6;
  spark.visible = false;
  fig.add(spark);

  // 取った時の足もとの光の輪 (A08 2 周目)。029c: ふちは 細い 白 → うすい黄 の物
  // (太さ 0.45 倍・player.js が色と濃さを動かす)。
  // 上からのカメラでも読める様に足もとに出す (0.25 秒で広って消える)。
  // 029b: ring 段 (白い輪より 0.005 ずつ上。表のずれの範囲)。
  const pulse = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.78, 32),
    new THREE.MeshBasicMaterial({ color: 0xffc21a, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  pulse.rotation.x = -Math.PI / 2; pulse.position.y = LAYERS.ring.y + 0.005;
  useLayer(pulse, 'ring');
  const pulseRim = new THREE.Mesh(
    new THREE.RingGeometry(0.8735, 0.95, 32),   // 029c: 太さ 0.45 倍
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  pulseRim.rotation.x = -Math.PI / 2; pulseRim.position.y = LAYERS.ring.y + 0.0025;
  useLayer(pulseRim, 'ring');
  pulse.visible = pulseRim.visible = false;
  g.add(pulse, pulseRim);

  // 足もとの土けむり (6 周目): 足を踏むと同じ刻みに粒が 2 つでる。12 粒を
  //   InstancedMesh 1 つで使い回す (+1 draw call)。scene 直下に置く (体について
  //   回らない為。踏み出した所に土が残る)。
  const dust = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), 12);
  dust.position.y = LAYERS.stain.y;   // 029b: 土けむりは stain 段 (床の汚れ)
  useLayer(dust, 'stain');
  dust.frustumCulled = false;
  const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  const colDust = new THREE.Color(0x6f695e);
  for (let i = 0; i < 12; i++) { dust.setMatrixAt(i, zeroM); dust.setColorAt(i, colDust); }
  scene.add(dust);

  scene.add(g);

  // 091b: 作業服の色 (js/view/suit.js)。頂点色の緑の所を集めて、金色に替える
  //   時の data を作る (build の時だけ。毎コマではない)。view.js が使う。
  const _sc = new THREE.Color();
  function suitSlot(geo) {
    const arr = geo.attributes.color.array;
    const idx = { suit: [], trim: [], pocket: [] };
    const hexes = { suit: C_SUIT, trim: C_TRIM, pocket: C_POCKET };
    for (let i = 0; i < arr.length; i += 3) {
      for (const k of ['suit', 'trim', 'pocket']) {
        _sc.set(hexes[k]);
        if (Math.abs(arr[i] - _sc.r) < 0.004 &&
            Math.abs(arr[i + 1] - _sc.g) < 0.004 &&
            Math.abs(arr[i + 2] - _sc.b) < 0.004) {
          idx[k].push(i);
          break;
        }
      }
    }
    return { geo, idx };
  }
  const suitTargets = { green: {}, gold: {} };
  for (const k of ['suit', 'trim', 'pocket']) {
    _sc.set(SUITS.green[k]);
    suitTargets.green[k] = [_sc.r, _sc.g, _sc.b];
    _sc.set(SUITS.gold[k]);
    suitTargets.gold[k] = [_sc.r, _sc.g, _sc.b];
  }
  const suitData = { slots: [suitSlot(torsoGeo), suitSlot(legGeo)], targets: suitTargets };

  return {
    // 066b: fig を出す (playerghost.js が体の部品をたどる為)。
    group: g, fig, torso, box, arms, legs, boots, head: headG, gloves, phase: 0, lastNow: 0,
    suit: suitData,   // 091b: 作業服の色の所 (js/view/suit.js の applySuitTo が使う)
    lastPx: 0, lastPz: 0, gloveLag: [0, 0],
    spark, mats: { suit: suitMat, helm: helmMat, glove: gloveMat },
    glowT: 0, lastExp: 0, lastSim: null, pulse, pulseRim, pulseT: 0,
    // A08 6 周目: 続けて取ると光りが少し強くなる (音の「続くと高く」と同じ道理)。
    combo: 1, comboT: -9,
    dust, dustPool: Array.from({ length: 12 }, () => ({ t: 0, x: 0, z: 0 })),
    dustNext: 0, dustOn: false, m4: new THREE.Matrix4(), col: new THREE.Color(),
    lastStep: 0,
    // 021b: 始めの画面では消す物 (外の白いふち・足もとの白い光・緑の輪)。
    whites, glow, ringW, ringG, titleOn: null,
  };
}