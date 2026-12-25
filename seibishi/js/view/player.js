// 主人公の整備士の絵 (ART「主人公」のかたち)。毎コマ新しい物を作らない。
// 丸いヘルメット・若草色のつなぎ・橙の大きな手袋・背中の道具箱・点の目。
// 歩くと体が弾んで手足が動き、動く向きへ体を向ける。
// 足もとの輪 (白い輪の外に濃い緑のふち) と体のふちの線で、大群の中でも見分ける。
// 2 周目: 上からのカメラでも読める形 (ヘルメットの橙のとさか・えり・ベルト・
// 道具箱の金具)。歩みは前かがみ・つま先の上げ・頭のうなずきまで付ける。
// 3 周目: 上からのカメラで「緑のつなぎ・橙の手袋・道具箱」を読める様に。
//   肩当て (つなぎ色)・ wider な道具箱 (上から覗く)・ 大きい手袋と開いた腕・
//   太い緑のふちの輪・歩行の左右の揺り。sim は触っていない (絵だけ)。
// 4 周目: 上からでも「緑のつなぎ」が主役になる様に肩当てを大きくして
//   首の後ろの渡りも加えた (combine なので draw call は増えない)。橙の手袋と
//   つばに濃いふちの線を付けた (明るい床と大群の中でもはえる)。歩行に体の
//   よじり (rotation.y の揺り) を足した。draw call +3 (手袋のふち 2・つばのふち 1)。
// 5 周目: 歩みを「生きている」へ。頭の遅れ (体のよじりに従って首がゆっくり
//   揺れる)・靴の上げ幅 (前の脚が持ち上がる弧。上からでも歩幅が読める)・
//   手袋の遅れ (腕よりゆっくり追いつくふにゃふにゃ手袋)・肩当ての濃いふち
//   (緑が床と大群ではえる)。draw call +1 (肩当てのふち)。ふちの材料は共用。
// 6 周目: 「生きている」を一段深く。止まると胸が呼吸して上下する (0.8 Hz・
//   彫像にならない)・歩くと着地で潰けて天辺で伸びる (重み)・足を踏み出すと
//   足もとに土けむりの粒が 2 つ (静止画でも歩みが読める。12 粒使い回し・
//   draw call +1)。sim は触っていない (絵だけ)。
import * as THREE from 'three';
import { mergeGeoms, tf } from './geom.js';

const C_SUIT = 0x2f9e6b;    // 若草色のつなぎ
const C_GLOVE = 0xff8c1a;   // 橙の大きな手袋
const C_SKIN = 0xf0c8a0;
const C_HELM = 0xf5f2e8;    // 丸いヘルメット (薄いアイボリー。黄色いヘルメットは ART で禁止)
const C_RIDGE = 0xff8c1a;   // ヘルメットのとさか (橙。上からでも丸さが読める)
const C_COLLAR = 0x1d6b45;  // えり (濃い緑。頭と胴を分ける)
const C_BELT = 0x4a3a26;    // ベルト (濃い茶)
const C_METAL = 0xc8ccd4;   // 道具箱の金具 (銀)
const C_BOX = 0x8a6b3f;     // 背中の道具箱
const C_BOXLID = 0x5f4a2c;
const C_BOOT = 0x3b434e;    // 靴 (暗い鋼)
const C_LINE = 0x14231c;    // 体のふちの線 (床 160〜190 との差 60 以上)
const C_DUST = 0x6f695e;    // 足もとの土けむり (群れの土けむりと同じ色)
const C_DUSTFADE = 0xb7b0a4; // 土けむりが消える時の床の中間色 (色で薄れる)
const colDust = new THREE.Color(C_DUST);
const colDustFade = new THREE.Color(C_DUSTFADE);

// ふちの線は全部でこの 1 つの材料を共用する (5 周目。毎コマではないが作り直さない)。
const lineMat = new THREE.MeshBasicMaterial({ color: C_LINE, side: THREE.BackSide });

// ふちの線: 同じ geometry を少し大きい BackSide の濃い面で重ねる (1 mesh 追加)。
function addOutline(mesh, grow) {
  const o = new THREE.Mesh(mesh.geometry, lineMat);
  o.scale.multiplyScalar(grow);
  mesh.add(o);
}

export function buildPlayer(scene) {
  const g = new THREE.Group();

  // 足もとの輪: 白い輪の外に濃い緑のふち (ART「見分け」)。弾みないので g の直下。
  const ringW = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.68, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  ringW.rotation.x = -Math.PI / 2; ringW.position.y = 0.03;
  const ringG = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.94, 32), new THREE.MeshBasicMaterial({ color: 0x1d6b45 }));
  ringG.rotation.x = -Math.PI / 2; ringG.position.y = 0.02;
  g.add(ringW, ringG);

  // 体 (ここから上が弾む)。2 頭身半: 足・胴・大きな頭とヘルメット。
  const torso = new THREE.Group();
  g.add(torso);

  const suitMat = new THREE.MeshLambertMaterial({ color: C_SUIT });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.56, 12), suitMat);
  body.position.y = 0.66; body.castShadow = true;
  addOutline(body, 1.1);
  torso.add(body);

  // 足 2 本 (腰のひざから振る。_boot は足先が少し前)。
  const legGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.3, 8);
  const bootGeo = new THREE.BoxGeometry(0.16, 0.1, 0.24);
  const bootMat = new THREE.MeshLambertMaterial({ color: C_BOOT });
  const legs = [];
  const boots = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.12, 0.44, 0);
    const leg = new THREE.Mesh(legGeo, suitMat);
    leg.position.y = -0.15; leg.castShadow = true;
    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(0, -0.32, 0.03); boot.castShadow = true;
    hip.add(leg, boot);
    torso.add(hip);
    legs.push(hip);
    boots.push(boot);
  }

  // 腕 2 本 (肩から振る。先っぺに橙の大きな手袋)。
  const armGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.32, 8);
  const gloveGeo = new THREE.SphereGeometry(0.17, 10, 8);
  const gloveMat = new THREE.MeshLambertMaterial({ color: C_GLOVE });
  const arms = [];
  const gloves = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.29, 0.86, 0);
    const arm = new THREE.Mesh(armGeo, suitMat);
    arm.position.y = -0.16; arm.castShadow = true;
    const glove = new THREE.Mesh(gloveGeo, gloveMat);
    glove.position.y = -0.36; glove.castShadow = true;
    // 橙のふちの線 (4 周目): 明るい床 (160〜190) とさび赤の敵の上ではえる。
    const gloveLine = new THREE.Mesh(gloveGeo, lineMat);
    gloveLine.scale.setScalar(1.18);
    glove.add(gloveLine);
    shoulder.add(arm, glove);
    torso.add(shoulder);
    arms.push(shoulder);
    gloves.push(glove);
  }
  // 肩当て (若草色): 上からのカメラでヘルメットのまわりに緑が見える (ART のつなぎ)。
  // 4 周目: 大きくして高く (ヘルメット+つば (半径 0.34) の外にはみ出す)。
  // 首の後ろの渡りも同じ combine に入れる (後ろ姿と横から見た時の緑の帯)。影は付けない。
  // 5 周目: 少し大きく (0.15 → 0.17) と、同じ形を少し大きい BackSide の濃い面で
  //   ふちめる (緑が床 (160〜190) とさび赤の敵の上ではえる。ART「見分け」)。
  const padGeo = () => mergeGeoms([
    { g: new THREE.SphereGeometry(0.17, 10, 8), m: tf(-0.3, 0.9, 0) },
    { g: new THREE.SphereGeometry(0.17, 10, 8), m: tf(0.3, 0.9, 0) },
    { g: new THREE.BoxGeometry(0.5, 0.15, 0.18), m: tf(0, 0.92, -0.12) },
  ]);
  const pads = new THREE.Mesh(padGeo(), suitMat);
  const padLine = new THREE.Mesh(padGeo(), lineMat);
  torso.add(pads, padLine);

  // 頭 (点の目と小さな口) と丸いヘルメット (小さなつば付き)。
  // 5 周目: 頭・顔・ヘルメット・つばを 1 つの group (首の真ん中) に入れた。
  //   体のよじりに従ってゆっくり揺れる (頭の遅れ。二次動作) 為。
  const headG = new THREE.Group();
  headG.position.set(0, 1.16, 0);
  torso.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), new THREE.MeshLambertMaterial({ color: C_SKIN }));
  head.castShadow = true;
  headG.add(head);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x22201c });
  // 点の目と小さな口を combine して 1 つに (draw call を 3 から 1 へ)。
  const face = new THREE.Mesh(mergeGeoms([
    { g: new THREE.SphereGeometry(0.035, 6, 6), m: tf(-0.09, 0, 0.24) },
    { g: new THREE.SphereGeometry(0.035, 6, 6), m: tf(0.09, 0, 0.24) },
    { g: new THREE.BoxGeometry(0.08, 0.02, 0.02), m: tf(0, -0.11, 0.26) },
  ]), eyeMat);
  headG.add(face);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: C_HELM }));
  helmet.position.y = 0.06; helmet.castShadow = true;
  addOutline(helmet, 1.09);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.045, 14), helmet.material);
  brim.position.y = 0.06; brim.castShadow = true;
  // つばのふちの線 (4 周目): 白い つば のふちが濃いので上からでもヘルメットが読める。
  const brimLine = new THREE.Mesh(brim.geometry, lineMat);
  brimLine.scale.setScalar(1.07);
  brim.add(brimLine);
  headG.add(helmet, brim);

  // えり (濃い緑)・ベルト (濃い茶)・とさか (橙) を 1 つの mesh に combine した
  // (A14 4 周目: draw call −2。頂点色なので見た目は従来と同じ。とさかは前・後ろに
  // 渡って上からのカメラでも丸いヘルメットと読める)。
  const ridgeM = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  ridgeM.setPosition(0, 1.22, 0);
  const trim = new THREE.Mesh(mergeGeoms([
    { g: new THREE.CylinderGeometry(0.17, 0.21, 0.09, 10), m: tf(0, 0.97, 0), c: C_COLLAR },
    { g: new THREE.CylinderGeometry(0.315, 0.32, 0.08, 12), m: tf(0, 0.46, 0), c: C_BELT },
    { g: new THREE.TorusGeometry(0.30, 0.035, 6, 16, Math.PI), m: ridgeM, c: C_RIDGE },
  ]), new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }));
  torso.add(trim);

  // 背中に四角い道具箱 (蓋の帯つき)。歩くとゆれる。
  // 道具箱: 広くして少し高く (上からのカメラで肩の後ろから覗く。ART「背中の道具箱」)。
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.22), new THREE.MeshLambertMaterial({ color: C_BOX }));
  box.position.set(0, 0.86, -0.34); box.castShadow = true;
  addOutline(box, 1.12);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.24), new THREE.MeshLambertMaterial({ color: C_BOXLID }));
  lid.position.y = 0.1;
  box.add(lid);
  // 道具箱の金具: 持ち手のとさか + 蓋からのはみ出すスパナ (combine して 1 つ)。
  const hw = new THREE.Mesh(mergeGeoms([
    { g: new THREE.TorusGeometry(0.07, 0.02, 6, 12, Math.PI), m: tf(0, 0.13, 0) },
    { g: new THREE.BoxGeometry(0.05, 0.2, 0.04), m: tf(0.11, 0.2, 0) },
    { g: new THREE.BoxGeometry(0.1, 0.06, 0.045), m: tf(0.11, 0.31, 0) },
  ]), new THREE.MeshLambertMaterial({ color: C_METAL }));
  box.add(hw);
  torso.add(box);

  // ねじを取った時の小さな光 (RULES 10)。ヘルメットの上にでる金色のひとりはな。
  // はには濃い茶のふち (ART「差の数」)。光っている間だけ見せる (0.3 秒)。
  const spark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11),
    new THREE.MeshBasicMaterial({ color: 0xffc21a }));
  const sparkRim = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.15),
    new THREE.MeshBasicMaterial({ color: 0x4a2f08, side: THREE.BackSide }));
  spark.add(sparkRim);
  spark.position.y = 1.6;
  spark.visible = false;
  g.add(spark);

  // 取った時の足もとの光の輪 (A08 2 周目)。金色の芯に濃い茶のふち (ART「差の数」)。
  // 上からのカメラでも読める様に足もとに出す (0.25 秒で広って消える)。
  const pulse = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.78, 32),
    new THREE.MeshBasicMaterial({ color: 0xffc21a, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  pulse.rotation.x = -Math.PI / 2; pulse.position.y = 0.05;
  const pulseRim = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 0.95, 32),
    new THREE.MeshBasicMaterial({ color: 0x4a2f08, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  pulseRim.rotation.x = -Math.PI / 2; pulseRim.position.y = 0.04;
  pulse.visible = pulseRim.visible = false;
  g.add(pulse, pulseRim);

  // 足もとの土けむり (6 周目): 足を踏むと同じ刻みに粒が 2 つでる。12 粒を
  //   InstancedMesh 1 つで使い回す (+1 draw call)。scene 直下に置く (体について
  //   回らない為。踏み出した所に土が残る)。色を床の中間色へ寄せて消す。
  const dust = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), 12);
  dust.position.y = 0.045;
  dust.frustumCulled = false;
  const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < 12; i++) { dust.setMatrixAt(i, zeroM); dust.setColorAt(i, colDust); }
  scene.add(dust);

  scene.add(g);
  return {
    group: g, torso, box, arms, legs, boots, head: headG, gloves, phase: 0, lastNow: 0,
    lastPx: 0, lastPz: 0, gloveLag: [0, 0],
    spark, mats: { suit: suitMat, helm: helmet.material, glove: gloveMat },
    glowT: 0, lastExp: 0, lastSim: null, pulse, pulseRim, pulseT: 0,
    // A08 6 周目: 続けて取ると光りが少し強くなる (音の「続くと高く」と同じ道理)。
    combo: 1, comboT: -9,
    dust, dustPool: Array.from({ length: 12 }, () => ({ t: 0, x: 0, z: 0 })),
    dustNext: 0, dustOn: false, m4: new THREE.Matrix4(), col: new THREE.Color(),
    lastStep: 0,
  };
}

// sim の state を描くだけ。計算はしない (view.js の sync から呼ぶ)。
export function syncPlayer(p, sim, now) {
  const px = sim.player.x, pz = sim.player.z;
  const dt = Math.min(0.1, Math.max(0, now - p.lastNow));
  p.lastNow = now;
  const moving = Math.abs(px - p.lastPx) + Math.abs(pz - p.lastPz) > 1e-6;
  p.lastPx = px; p.lastPz = pz;

  // 動く向きへ体を向ける (sim.face は動く向き。止まった間は前回の向き)。
  p.group.position.set(px, 0, pz);
  p.group.rotation.y = Math.atan2(sim.face.x, sim.face.z);

  // 歩行: 歩いている間だけ位相を進める。止まると手足は元の位置へ戻る。
  if (moving) p.phase += dt * 9;
  const swing = moving ? Math.sin(p.phase) : 0;
  const k = Math.min(1, dt * 12);   // 止まると滑らかに元へ
  p.arms[0].rotation.x += ((swing * 0.7) - p.arms[0].rotation.x) * k;
  p.arms[1].rotation.x += ((-swing * 0.7) - p.arms[1].rotation.x) * k;
  p.legs[0].rotation.x += ((-swing * 0.8) - p.legs[0].rotation.x) * k;
  p.legs[1].rotation.x += ((swing * 0.8) - p.legs[1].rotation.x) * k;
  // つま先の上げ: 前に振った脚の靴だけ先を持ち上げる (歩幅が読める)。
  // 5 周目: 靴そのものも上げる (前の脚が持ち上がる弧。上からでも歩幅が読める)。
  const f0 = moving ? Math.max(0, swing) : 0;
  const f1 = moving ? Math.max(0, -swing) : 0;
  p.boots[0].rotation.x += ((-0.5 * f0) - p.boots[0].rotation.x) * k;
  p.boots[1].rotation.x += ((-0.5 * f1) - p.boots[1].rotation.x) * k;
  p.boots[0].position.y = -0.32 + f0 * 0.07;
  p.boots[1].position.y = -0.32 + f1 * 0.07;
  // 手袋の遅れ (5 周目): 手袋は腕よりゆっくり追いつく (ふにゃふにゃの大きな手袋)。
  // 世界角度 = 追いついた角度 になる様、腕の現在角度から引いて入れる。
  const kl = Math.min(1, dt * 7);
  p.gloveLag[0] += ((swing * 0.7) - p.gloveLag[0]) * kl;
  p.gloveLag[1] += ((-swing * 0.7) - p.gloveLag[1]) * kl;
  p.gloves[0].rotation.x = p.gloveLag[0] - p.arms[0].rotation.x;
  p.gloves[1].rotation.x = p.gloveLag[1] - p.arms[1].rotation.x;
  // 腕は外にも開く (止まった時も少し開いて、上から橙の手袋が見える。体と重ならない)。
  const out = moving ? 0.17 : 0.13;
  p.arms[0].rotation.z += ((-out) - p.arms[0].rotation.z) * k;
  p.arms[1].rotation.z += ((out) - p.arms[1].rotation.z) * k;
  // 歩いている間は前にかがむ (走りに近い姿勢)。止まると元へ。
  p.torso.rotation.x += ((moving ? 0.1 : 0) - p.torso.rotation.x) * k;
  // 歩くと体がよじる (4 周目): 手足の振りと逆向きに腰からねじる。止まると元へ。
  p.torso.rotation.y += ((moving ? Math.sin(p.phase) * 0.09 : 0) - p.torso.rotation.y) * k;
  // 歩くと体が左右にも揺れる (弾みと合わせて歩幅が読める)。止まると元へ。
  p.torso.rotation.z += ((moving ? Math.sin(p.phase) * 0.05 : 0) - p.torso.rotation.z) * k;
  // 頭は 1 歩に 2 回小さくうなずく。5 周目: 体のよじりに従ってゆっくり揺れる
  //   (頭の遅れ。逆向きに半分従うので体に対して頭が揺れて見える)。止まると元へ。
  p.head.rotation.x += ((moving ? Math.sin(p.phase * 2) * 0.06 : 0) - p.head.rotation.x) * k;
  p.head.rotation.y += ((moving ? -Math.sin(p.phase) * 0.045 : 0) - p.head.rotation.y) * k;
  // 体が弾む (足もとの輪は床のまま)。道具箱はゆっくりゆれる。
  p.torso.position.y = moving ? Math.abs(Math.sin(p.phase)) * 0.07 : 0;
  p.box.rotation.z += ((moving ? Math.sin(p.phase) * 0.12 : 0) - p.box.rotation.z) * k;
  // 呼吸と着地のつぶれ (6 周目): 止まると胸が小さく上下する (0.8 Hz・彫像に
  //   ならない)。歩くと着地 (弾みの底) で潰けて天辺で伸びる (重み)。上からの
  //   カメラでも つぶれと伸び が silhouette の脈動として読める。
  const br = moving ? 0 : Math.sin(now * 5) * 0.012;
  const land = moving ? (1 + Math.cos(p.phase * 2)) * 0.5 : 0;
  const apex = moving ? 1 - land : 0;
  p.torso.scale.y += ((1 + br - land * 0.05 + apex * 0.035) - p.torso.scale.y) * k;
  p.torso.scale.x += ((1 - br * 0.6 + land * 0.045 - apex * 0.025) - p.torso.scale.x) * k;
  p.torso.scale.z = p.torso.scale.x;
  // 足もとの土けむり (6 周目): 足を踏むと同じ刻み (位相が π の倍数を越える)
  //   に粒が 2 つでる。粒は 0.45 秒で広って色で消える (12 粒使い回し)。
  if (moving) {
    const step = Math.floor(p.phase / Math.PI);
    if (step !== p.lastStep) {
      p.lastStep = step;
      for (let s = 0; s < 2; s++) {
        const d = p.dustPool[p.dustNext % 12];
        p.dustNext++;
        d.t = 0.45;
        d.x = px + sim.face.z * (s ? 0.14 : -0.14);
        d.z = pz - sim.face.x * (s ? 0.14 : -0.14);
      }
    }
  }
  let dustAny = false;
  for (let i = 0; i < 12; i++) if (p.dustPool[i].t > 0) { dustAny = true; break; }
  if (dustAny || p.dustOn) {
    for (let i = 0; i < 12; i++) {
      const d = p.dustPool[i];
      if (d.t > 0) {
        d.t = Math.max(0, d.t - dt);
        const u = 1 - d.t / 0.45;
        const r = 0.1 + u * 0.26;
        p.m4.makeScale(r, 1, r).setPosition(d.x, 0, d.z);
        p.col.copy(colDust).lerp(colDustFade, u);
        p.dust.setColorAt(i, p.col);
      } else {
        p.m4.makeScale(0, 0, 0);
      }
      p.dust.setMatrixAt(i, p.m4);
    }
    p.dust.instanceMatrix.needsUpdate = true;
    if (p.dust.instanceColor) p.dust.instanceColor.needsUpdate = true;
    p.dustOn = dustAny;
  }

  // 0.7 秒の点滅は 1 秒に 3 回まで (RULES 3・10)。
  p.group.visible = sim.inv <= 0 || Math.floor(now * 3) % 2 === 0;

  // ねじを取った時の小さな光 (RULES 10「飛んできて主人公が小さく光る」)。
  // exp が増えた刻みを view が見る (sim は触らない)。新しい sim ではリセット。
  if (p.lastSim !== sim) { p.lastSim = sim; p.lastExp = sim.exp; p.glowT = 0; p.pulseT = 0; p.combo = 1; p.comboT = -9; }
  if (sim.exp > p.lastExp) {
    // A08 6 周目: 1 秒以内の連続で combo が上がり (6 まで)、光りが強くなる。
    p.combo = (now - p.comboT < 1) ? Math.min(6, p.combo + 1) : 1;
    p.comboT = now;
    p.glowT = 0.3; p.pulseT = 0.25;
  }
  p.lastExp = sim.exp;
  const cb = 1 + 0.1 * (p.combo - 1);   // 1 〜 1.5
  // 足もとの光の輪: 0.5 から 1.6 まで広って消える (取った 0.25 秒だけ)。
  if (p.pulseT > 0) {
    p.pulseT = Math.max(0, p.pulseT - dt);
    const u = 1 - p.pulseT / 0.25;
    const r = 0.5 + u * 1.1;
    p.pulse.visible = p.pulseRim.visible = true;
    p.pulse.scale.set(r, r, 1);
    p.pulseRim.scale.set(r * 1.06, r * 1.06, 1);
    p.pulse.material.opacity = Math.min(1, 0.9 * cb) * (1 - u);
    p.pulseRim.material.opacity = Math.min(1, 0.7 * cb) * (1 - u);
  } else if (p.pulse.visible) {
    p.pulse.visible = p.pulseRim.visible = false;
  }
  if (p.glowT > 0) {
    p.glowT = Math.max(0, p.glowT - dt);
    const gl = p.glowT / 0.3;   // 1 → 0 にうしなう
    p.mats.suit.emissive.setRGB(0.4 * gl * cb, 0.3 * gl * cb, 0.02 * gl);
    p.mats.helm.emissive.setRGB(0.3 * gl * cb, 0.22 * gl * cb, 0.01 * gl);
    p.mats.glove.emissive.setRGB(0.35 * gl * cb, 0.2 * gl * cb, 0);
    p.spark.visible = true;
    p.spark.position.y = 1.55 + (1 - gl) * 0.3;
    p.spark.scale.setScalar((0.5 + gl * 0.7) * (1 + 0.08 * (p.combo - 1)));
    p.spark.rotation.y += dt * 7;
  } else if (p.spark.visible) {
    p.mats.suit.emissive.setRGB(0, 0, 0);
    p.mats.helm.emissive.setRGB(0, 0, 0);
    p.mats.glove.emissive.setRGB(0, 0, 0);
    p.spark.visible = false;
  }
}
