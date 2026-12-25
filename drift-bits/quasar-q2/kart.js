// kart.js - カートと乗り手の形・動きの計算
import * as THREE from 'three';
import { C, ROAD_HALF } from './world.js';

// 落ちる基準 (I14): 道の中心からこれ以上離れると落ちたことになる
// (道の半幅 4.5 + 草の縁 1.7 + 取り戻せる余白 2.8 = 9.0m)
export const FALL_DIST = ROAD_HALF + 4.5;

// 抵抗 (I03 2 周目): 転がり + 空気。常に掛かるので最高速は「壁」ではなく
// 漸近的に近づく (下りや boost では少し超えて、抜けたら引き戻される)。
// AERO_RES は最高速 (maxSpeed=24) で推力と釣り合うように決める。
export const ROLL_RES = 0.6;
export const AERO_RES = 0.0233;

// ドリフトの段 (I04 2 周目): 段が上がるほど滑りの減速が弱く・離した時の加速が強い
// (長い滑りのご褒美: 最高速を維持し易く・ bigger 段で bigger 加速)
export const DRIFT_SLIDE_DEC = [2.2, 1.85, 1.5];
export const BOOST_ACC = [15, 16.5, 18];

// 車輪のタイル模様の texture (I05 2 周目): 円盤の側面にタイルの筋を描き、
// 回っているのが見えるようにする (従来は単色の円盤で回転が見えなかった)。
// document が無い環境 (node テスト) では null を返し、texture 無しで動く。
let _tireTex = null;
function tireTexture() {
  if (_tireTex !== null) return _tireTex;
  _tireTex = false;
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#33312e'; g.fillRect(0, 0, 128, 64); // tire の地
  g.fillStyle = '#26241f'; g.fillRect(0, 0, 128, 8); g.fillRect(0, 56, 128, 8); // 側面の暗い帯
  g.fillStyle = '#57534d'; // タイルの块 (左右で段違いに)
  for (let i = 0; i < 16; i++) {
    const x = i * 8;
    g.fillRect(x + (i % 2 ? 2 : 0), 14, 5, 16);
    g.fillRect(x + (i % 2 ? 5 : 3), 34, 5, 16);
  }
  g.fillStyle = '#6e6a66'; // 摩耗の明るい筋
  for (let i = 0; i < 8; i++) g.fillRect(i * 16 + 6, 30, 2, 4);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  _tireTex = tex;
  return tex;
}

// 位置・向きを適用済みの geometry を 1 つにまとめる (material が同じもの同士・draw call を抑える)
export function mergeGeos(geos) {
  let posN = 0, idxN = 0;
  for (const g of geos) { posN += g.attributes.position.count; idxN += g.index.count; }
  const pos = new Float32Array(posN * 3);
  const nor = new Float32Array(posN * 3);
  const uv = new Float32Array(posN * 2);
  const idx = new Uint16Array(idxN);
  let po = 0, vo = 0, io = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, po);
    nor.set(g.attributes.normal.array, po);
    uv.set(g.attributes.uv.array, vo);
    const gi = g.index.array;
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + po / 3;
    po += g.attributes.position.count * 3;
    vo += g.attributes.position.count * 2;
    io += gi.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// 8 台の形の微差 (I27): 色と帽子に加えて、乗り手の体格・頭の大きさ・腕の太さ・
// 車輪の太さ・ノーズの長さ・背もたれの高さを subtly 変える (すべて 0.9〜1.1 の範囲)
const VARIANTS = [
  { torsoW: 1.00, torsoH: 1.00, head: 1.00, arm: 1.00, wheel: 1.00, nose: 1.00, back: 1.00 }, // 1 プレイヤー (基準)
  { torsoW: 1.06, torsoH: 0.96, head: 0.96, arm: 1.05, wheel: 1.04, nose: 0.94, back: 1.06 },
  { torsoW: 0.94, torsoH: 1.05, head: 1.05, arm: 0.92, wheel: 0.96, nose: 1.06, back: 0.94 },
  { torsoW: 1.03, torsoH: 1.02, head: 0.98, arm: 1.00, wheel: 1.03, nose: 1.10, back: 1.00 },
  { torsoW: 0.96, torsoH: 0.98, head: 1.02, arm: 1.08, wheel: 1.06, nose: 0.96, back: 1.04 },
  { torsoW: 1.05, torsoH: 1.00, head: 0.94, arm: 0.95, wheel: 0.98, nose: 1.04, back: 0.96 },
  { torsoW: 0.92, torsoH: 1.06, head: 1.04, arm: 1.02, wheel: 1.08, nose: 0.98, back: 1.08 },
  { torsoW: 1.02, torsoH: 0.94, head: 0.99, arm: 1.06, wheel: 1.02, nose: 1.08, back: 0.98 },
];
export function kartVariant(index) {
  return VARIANTS[((index % 8) + 8) % 8];
}

// hatType: 'cone' | 'brim' | 'round' | 'flat' | 'flag' | 'tuft' | 'ring' | 'visor'
export function buildKartMesh(colorHex, hatType, variant = kartVariant(0)) {
  const group = new THREE.Group(); // 位置と向き
  const tilt = new THREE.Group();  // 傾き
  group.add(tilt);

  // 車体の金属 (I22): 金属度を上げて RoomEnvironment/PMREM の映り込みを乗せる
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.34, metalness: 0.5, envMapIntensity: 1.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x3c3a37, roughness: 0.8 });
  const suitMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: C.mugiLight, roughness: 0.7 });
  const iwaLightMat = new THREE.MeshStandardMaterial({ color: C.iwaLight, roughness: 0.8 });

  // 台盤の暗い部分 (I28): 台盤 + 座席 + 背もたれを 1 メッシュにまとめて draw call を抑える
  const chassisGeo = new THREE.BoxGeometry(1.15, 0.22, 2.0).translate(0, 0.3, 0);
  const seatGeo = new THREE.BoxGeometry(0.62, 0.12, 0.5).translate(0, 0.5, -0.25);
  const backGeo = new THREE.BoxGeometry(0.62, 0.5, 0.1);
  backGeo.scale(1, variant.back, 1); // 背もたれの高さも 8 台で微差 (I27)
  backGeo.rotateX(-0.15);
  backGeo.translate(0, 0.72, -0.52);
  // エンジンふたの左右に出る排気管 2 本 (I05 2 周目): 静なので台盤と同じ mesh に
  const exGeoL = new THREE.CylinderGeometry(0.045, 0.045, 0.5, 6);
  exGeoL.rotateX(Math.PI / 2);
  exGeoL.translate(-0.33, 0.42, -1.0);
  const exGeoR = new THREE.CylinderGeometry(0.045, 0.045, 0.5, 6);
  exGeoR.rotateX(Math.PI / 2);
  exGeoR.translate(0.33, 0.42, -1.0);
  const bodyDark = new THREE.Mesh(mergeGeos([chassisGeo, seatGeo, backGeo, exGeoL, exGeoR]), darkMat);
  bodyDark.castShadow = true; // 影は 台盤・ノーズ・フェンダー・エンジン・車輪 だけ (I28: 絞り込み)
  tilt.add(bodyDark);

  // ノーズ (前面の色付き部分・先が丸い・長さは 8 台で微差・I27)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.26, 0.55), bodyMat);
  nose.position.set(0, 0.42, 0.95);
  nose.scale.z = variant.nose;
  nose.castShadow = true;
  tilt.add(nose);
  // ノーズの先 (半円柱・上面が丸い) + 前輪のフェンダー 2 枚を 1 メッシュにまとめて draw call を抑える
  const noseTipGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.9, 12, 1, false, 0, Math.PI);
  noseTipGeo.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2)
    .premultiply(new THREE.Matrix4().makeTranslation(0, 0.42, 1.225)));
  const fenderGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12, 1, true, 0, Math.PI);
  const fenderMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.34, metalness: 0.5, envMapIntensity: 1.5, side: THREE.DoubleSide });
  // 前輪のフェンダー 2 枚 + 後輪のフェンダー 2 枚 (I05 2 周目: 後輪のフェンダーを追加)
  const frontBody = new THREE.Mesh(
    mergeGeos([noseTipGeo,
      fenderGeo.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(-0.62, 0.3, 0.72)),
      fenderGeo.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(0.62, 0.3, 0.72)),
      fenderGeo.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(-0.62, 0.3, -0.72)),
      fenderGeo.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(0.62, 0.3, -0.72))]),
    fenderMat);
  frontBody.castShadow = true;
  tilt.add(frontBody);
  // 段 (ノーズと台の間の一段) + ノーズ上面的なヘッドランプ (I05 2 周目)
  const stepGeo = new THREE.BoxGeometry(1.0, 0.1, 0.3);
  stepGeo.translate(0, 0.33, 0.62);
  const lampGeo = new THREE.SphereGeometry(0.08, 8, 6);
  lampGeo.translate(0, 0.56, 1.16);
  const step = new THREE.Mesh(mergeGeos([stepGeo, lampGeo]), iwaLightMat);
  tilt.add(step);
  // (ノーズ・エンジン・段はこのまま・段は iwaLightMat なので台盤とはまとめない)

  // 後部のエンジンふた
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.34, 0.45), bodyMat);
  engine.position.set(0, 0.52, -0.85);
  engine.castShadow = true;
  tilt.add(engine);

  // (座席と背もたれは台盤の bodyDark にまとめてある・I28)

  // ステアリング ( steer グループ: 曲がるとバーと腕が回る)
  const steer = new THREE.Group();
  steer.position.set(0, 0.92, 0.32);
  tilt.add(steer);
  // ステア柱とバー (I28): どちらも darkMat で steer 内で動かないので 1 メッシュに
  const columnGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6);
  columnGeo.rotateX(0.5);
  columnGeo.translate(0, -0.2, 0.1);
  const barGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6);
  barGeo.rotateZ(Math.PI / 2);
  steer.add(new THREE.Mesh(mergeGeos([columnGeo, barGeo]), darkMat));

  // 車輪 4 本 (太さは 8 台で微差・I27)
  // 車輪 4 本 (太さは 8 台で微差・I27): 側面にタイル模様 (I05 2 周目・回っているのが見える)
  const wheelGeo = new THREE.CylinderGeometry(0.3 * variant.wheel, 0.3 * variant.wheel, 0.24, 12);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, map: tireTexture() || undefined });
  const hubMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.28, metalness: 0.75, envMapIntensity: 1.6 });
  // ハブ: 中心の円柱 + 外側に 3 本のスポークを 1 メッシュに (I05 2 周目・回っているのが見える)
  const hubCoreGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.26, 8);
  hubCoreGeo.rotateZ(Math.PI / 2);
  const hubSpokeGeos = [hubCoreGeo];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.BoxGeometry(0.03, 0.2, 0.045);
    sp.rotateX((i * Math.PI * 2) / 3);
    sp.translate(0.135, 0, 0);
    hubSpokeGeos.push(sp);
  }
  const hubGeo = mergeGeos(hubSpokeGeos);
  const wheels = [];
  const wheelPivots = []; // 前輪は曲がりに使う
  for (const [x, z, front] of [[-0.62, 0.72, true], [0.62, 0.72, true], [-0.62, -0.72, false], [0.62, -0.72, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.3, z);
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.castShadow = true;
    pivot.add(w);
    const hub = new THREE.Mesh(hubGeo, hubMat);
    pivot.add(hub);
    tilt.add(pivot);
    wheels.push(w);
    wheelPivots.push(front ? pivot : null);
  }

  // 乗り手
  const rider = new THREE.Group();
  rider.position.set(0, 0, -0.25);
  tilt.add(rider);
  // 脚 2 本と体 (I28): どちらも suitMat で rider 内で動かないので 1 メッシュに。
  // 影は落とす (乗り手の影は台盤の上に乗るだけで、地面の影は台盤・車輪が作る・I28)
  const legGeos = [];
  for (const sx of [-0.16, 0.16]) {
    const lg = new THREE.BoxGeometry(0.16, 0.16, 0.42);
    lg.rotateX(0.35);
    lg.translate(sx, 0.62, 0.12);
    legGeos.push(lg);
  }
  const torsoGeo = new THREE.BoxGeometry(0.42, 0.5, 0.3).translate(0, 0.95, 0);
  rider.add(new THREE.Mesh(mergeGeos([...legGeos, torsoGeo]), suitMat));
  // 腕: ステアリングのグループに付ける (ハンドルを切ると腕も回る・太さは微差・I27)
  for (const sx of [-0.26, 0.26]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * variant.arm, 0.055 * variant.arm, 0.55, 6), suitMat);
    // 肩 (tilt 空間で (sx, 0.95, -0.25)) からバーまで伸ばす
    arm.position.set(sx, 0.0, -0.285);
    arm.rotation.x = Math.PI / 2 + 0.05;
    steer.add(arm);
  }
  // 手 (I05 2 周目): バールの端を握る skin の粒 2 個を 1 メッシュに。
  // steer グループに付くので、ハンドルを切ると手もバーと一緒に回る。
  const handGeoL = new THREE.SphereGeometry(0.058, 8, 6).translate(-0.24, 0.0, 0.02);
  const handGeoR = new THREE.SphereGeometry(0.058, 8, 6).translate(0.24, 0.0, 0.02);
  const hands = new THREE.Mesh(mergeGeos([handGeoL, handGeoR]), skinMat);
  steer.add(hands);

  // 首のグループ (I27): 頭・目・帽子をまとめて回す (曲がる時に首が向く・抜かれた時に振り向く)
  const headGrp = new THREE.Group();
  headGrp.position.set(0, 1.38, 0.02);
  headGrp.scale.setScalar(variant.head);
  rider.add(headGrp);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), skinMat); // 影は落とす (I28)
  headGrp.add(head);
  // 目 (I27): 前を向いた 2 つの暗い粒 (1 mesh にまとめて draw call +1)
  const eyeGeoL = new THREE.SphereGeometry(0.032, 8, 6).translate(-0.075, 0.03, 0.185);
  const eyeGeoR = new THREE.SphereGeometry(0.032, 8, 6).translate(0.075, 0.03, 0.185);
  const eyes = new THREE.Mesh(mergeGeos([eyeGeoL, eyeGeoR]), darkMat);
  headGrp.add(eyes);
  // まくらえの目 (I27): つむじで回されている間に見せる (通常は隠す・draw call は出ている時だけ)
  const dizzyGeoL = new THREE.TorusGeometry(0.042, 0.013, 6, 10).translate(-0.075, 0.03, 0.185);
  const dizzyGeoR = new THREE.TorusGeometry(0.042, 0.013, 6, 10).translate(0.075, 0.03, 0.185);
  const dizzyEyes = new THREE.Mesh(mergeGeos([dizzyGeoL, dizzyGeoR]), darkMat);
  dizzyEyes.visible = false;
  headGrp.add(dizzyEyes);

  // 帽子 (8 台の見分け・首のグループに付けるので振り向くと一緒に回る・I27)
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x3a4a56, roughness: 0.8 });
  const hat = new THREE.Group();
  hat.position.set(0, 0.14, 0);
  headGrp.add(hat);
  if (hatType === 'cone') {
    hat.add(new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.34, 10), hatMat));
  } else if (hatType === 'brim') {
    // つばと王冠 (I28): 同じ hatMat で 1 メッシュに
    const discGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.04, 14).translate(0, -0.06, 0);
    const crownGeo = new THREE.CylinderGeometry(0.15, 0.16, 0.14, 10);
    hat.add(new THREE.Mesh(mergeGeos([discGeo, crownGeo]), hatMat));
  } else if (hatType === 'round') {
    hat.add(new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatMat));
  } else if (hatType === 'flat') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.34), hatMat);
    cap.position.y = -0.02;
    hat.add(cap);
  } else if (hatType === 'flag') {
    hat.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.12, 10), hatMat));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 4), darkMat);
    pole.position.set(0.1, 0.25, 0);
    hat.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.01),
      new THREE.MeshStandardMaterial({ color: C.aka, roughness: 0.8 }));
    flag.position.set(0.22, 0.38, 0);
    hat.add(flag);
  } else if (hatType === 'tuft') {
    // つばなしの冠と 2 つの房 (I28): 同じ hatMat で 1 メッシュに
    const tuftGeos = [new THREE.CylinderGeometry(0.15, 0.16, 0.1, 10)];
    for (const sx of [-0.09, 0.09]) {
      const t = new THREE.ConeGeometry(0.06, 0.26, 6);
      t.rotateZ(sx > 0 ? -0.35 : 0.35);
      t.translate(sx, 0.16, 0);
      tuftGeos.push(t);
    }
    hat.add(new THREE.Mesh(mergeGeos(tuftGeos), hatMat));
  } else if (hatType === 'ring') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 14), hatMat);
    ring.position.y = 0.04;
    ring.rotation.x = Math.PI / 2;
    hat.add(ring);
  } else if (hatType === 'visor') {
    // 冠と前visor (I28): 同じ hatMat で 1 メッシュに
    const crownGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10);
    const vGeo = new THREE.BoxGeometry(0.26, 0.03, 0.2).translate(0, -0.04, 0.2);
    hat.add(new THREE.Mesh(mergeGeos([crownGeo, vGeo]), hatMat));
  }

  // 手振りの腕 (I27): 道具を使う時に上がる腕 (普段は隠す・draw call は出ている時だけ)
  const gestureArm = new THREE.Group();
  gestureArm.position.set(0.27, 1.14, 0);
  rider.add(gestureArm);
  const gArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * variant.arm, 0.05 * variant.arm, 0.5, 6), suitMat);
  gArm.position.y = -0.25; // 付け根から下へ垂れる形 (pivot が肩)
  gestureArm.add(gArm);
  gestureArm.visible = false;

  return { group, tilt, wheels, wheelPivots, rider, hat, headGrp, eyes, dizzyEyes, gestureArm, steer, hands };
}

// ---- カートの動きの計算 ----
export class Kart {
  constructor({ color, hat, isPlayer = false, skill = 1, index = 0 }) {
    this.mesh = buildKartMesh(color, hat);
    this.color = color; // 車体色 (HUD の地図の点などで使う・回 10 の崩れの根本原因)
    this.hat = hat; // 帽子の形 (結果の画面の顔の絵などで使う・I24)
    this.isPlayer = isPlayer;
    this.skill = skill;
    this.index = index;
    this.maxSpeed = 24 * skill;       // m/s
    this.accel = 14 * skill;
    this.steerRate = 2.1;
    this.pos = new THREE.Vector3();
    this.heading = 0;
    this.speed = 0;
    this.slopeAlong = 0; // 進行方向の勾配 (+ が登り)
    this.slopeSmooth = 0; // 勾配を滑らかにしたもの (傾きに使う・I03 2 周目)
    this.pitchVis = 0;   // 道の起伏に沿った傾き (見せかけ)
    this.accelPitch = 0; // 加速/ブレーキのピッチ目標 (サスペンションの動き・I03 2 周目)
    this.pitchAccVis = 0; // 加速/ブレーキのピッチ (滑らかに)
    this.sampleIdx = 0;
    this.s = 0;
    this.lap = 1;
    this.started = false;
    this.finished = false;
    this.finishTime = 0;
    this.steerVis = 0; // 見せかけのハンドル角度
    this.offRoad = false;
    // 走りの立て直し (I07): 低速が続いたら切り易くして、道へ戻る
    this.stuckTime = 0;
    this.recovering = false;
    this.lineLat = 0; // ボットのレーシングラインの横位置 (smooth 済み・I07)
    this.persona = null; // ボットの性格 (main が作る・I07)
    this.rubberMul = 1; // ゴム紐の倍率 (I29・main がボットごとに毎コマ設定する)
    // ドリフト (I04)
    this.drifting = false;   // 今滑っているか (getState().drifting)
    this.driftTime = 0;      // 滑り続けてからの時間 (s)
    this.driftStage = -1;    // 火花の段 -1/0..2 (0.45s/1.1s/1.9s で 0→1→2)
    this.driftStageUp = false; // 段が上がったコマ (main が消费: 火花の burst と音)
    this.moveHeading = 0;    // 進行方向 (ドリフト中は heading からずれる = 滑り)
    this.boostTime = 0;      // ドリフト離した時の加速の残り時間 (s)
    this.boostStage = 0;     // 直近の加速の段 (火花の Burst 用)
    this.boostTriggered = false; // 加速が始まった (main が boosts を数える)
    // 始まりの加速 (I23): GO の瞬間に main が設定する
    this.launch = null;          // null | 'boost' (短い加速) | 'spin' (空回り)
    this.launchT = 0;            // 始まりの残り時間 (s)
    this.launchTriggered = false; // 始まりの加速が始まった (main が粒と音で使う)
    this.hitT = 0; // ぶつかった粒のクールダウン (s・main が使う)
    this.confettiDone = false; // ゴールの紙吹雪を 1 度だけ出すためのフラグ (I12)
    // 乗り手の動き (I27)
    this.headYaw = 0;      // 首の向き (曲がる時に向く・抜かれた時に振り返る)
    this.lookBackT = 0;    // 振り向きの残り時間 (s・main が detectOvertakes で付ける)
    this.gestureT = 0;     // 手振りの残り時間 (s・道具を使う/拾う時に main が付ける)
    this.gestureDur = 1;   // 手振りの長さ (s・ gestureT と一緒に付ける)
    // 落ち・走り直し (I14)
    this.falling = false;      // 今落ちているか (2 秒間の落下中)
    this.fallT = 0;            // 落下の残り時間 (s・0 でリスポーン)
    this.fallKind = 'cliff';   // 'cliff' (崖の下・土) | 'water' (川)
    this.fallY = 0;            // 落下中の見かけの高さ (pos.y に入る)
    this.fallVy = 0;           // 落下の縦の速さ
    this.fallImpactDone = false; // 地面/水面に撞いたか (main が粒で使う)
    this.dropVis = 0;          // リスポーン後の「少し上から下ろす」見かけの高さ
    this.hopVis = 0;           // 跳ねる所の見かけの高さ (I20・crest を速く越えた時)
    this.hopLand = false;      // 跳ねの着地 (main が消费: 土煙)
    this.checkpointS = 0;      // 最後に通った区切りの s (スタート線 s=0 も区切り)
    this.fallStarted = false;  // 落ちた (main が消费: 粒と falls の数)
    this.fallImpact = false;   // 撞いた (main が消费: 水しぶき/土煙)
    this.respawned = false;    // 走り直した (main が消费: 着地の土煙)
    this.dropLand = false;     // 上から下り着地した (main が消费: 土煙)
    // 道具 (I06)
    this.item = null;        // 持っている道具の名前 (無ければ null)
    this.itemUseT = 0;       // ボットが使うまでの待ち時間 (s)
    this.sailTime = 0;       // 追い風の帆の残り時間 (s)
    this.spinTime = 0;       // つむじ風で回っている残り時間 (s)
    this.slowTime = 0;       // 綿毛で最高速が落ちている残り時間 (s)
    this.shieldTime = 0;     // 風見の盾の残り時間 (s)
    this.sailMesh = null;    // 帆の見た目 (items.js が作る)
    this.sailRise = 0;       // 帆が立ち上がってからの時間 (s・I13)
  }

  // 始まりの加速 (I23): GO のコマに main が呼ぶ
  // 'boost': 0.7 秒間、上乗せの押し出し (カウントの「1」の間にアクセルを押した時)
  // 'spin': 0.5 秒間、加速がほぼ止まる (早すぎた時・空回り)
  applyLaunch(kind) {
    this.launch = kind;
    this.launchT = kind === 'boost' ? 0.7 : 0.5;
    this.launchTriggered = true;
  }

  // 滑り続けてからの時間で火花の段 (0.45s で 1・1.1s で 2・1.9s で 3 段)
  driftStageFor(t) {
    return t >= 1.9 ? 2 : t >= 1.1 ? 1 : t >= 0.45 ? 0 : -1;
  }

  // ドリフトを離す (段が上ほど長い加速)
  endDrift() {
    if (!this.drifting) return;
    this.drifting = false;
    const stage = this.driftStage;
    this.driftTime = 0;
    this.driftStage = -1;
    if (stage >= 0) {
      this.boostTime = [0.45, 0.8, 1.3][stage];
      this.boostStage = stage;
      this.boostTriggered = true;
    }
  }

  placeOnCourse(course, s, lateral) {
    const i = ((Math.round(s * course.N) % course.N) + course.N) % course.N;
    const p = course.samples[i];
    const n = course.normals[i];
    this.pos.set(p.x + n.x * lateral, p.y, p.z + n.z * lateral);
    const t = course.tangents[i];
    this.heading = Math.atan2(t.x, t.z);
    this.moveHeading = this.heading;
    this.speed = 0;
    this.drifting = false;
    this.driftTime = 0;
    this.driftStage = -1;
    this.driftStageUp = false;
    this.boostTime = 0;
    this.boostTriggered = false;
    this.launch = null;
    this.launchT = 0;
    this.launchTriggered = false;
    this.hitT = 0;
    this.confettiDone = false;
    this.headYaw = 0;
    this.lookBackT = 0;
    this.gestureT = 0;
    this.falling = false;
    this.fallT = 0;
    this.fallKind = 'cliff';
    this.fallY = 0;
    this.fallVy = 0;
    this.fallImpactDone = false;
    this.dropVis = 0;
    this.hopVis = 0;
    this.hopLand = false;
    this.checkpointS = 0;
    this.fallStarted = false;
    this.fallImpact = false;
    this.respawned = false;
    this.dropLand = false;
    this.item = null;
    this.itemUseT = 0;
    this.sailTime = 0;
    this.spinTime = 0;
    this.slowTime = 0;
    this.shieldTime = 0;
    // 前の回の帆の見た目を取り外す (残すと次の回で帆が残り・二重に作られる・I13)
    if (this.sailMesh && this.sailMesh.parent) this.sailMesh.parent.remove(this.sailMesh);
    this.sailMesh = null;
    this.sailRise = 0;
    this.slopeAlong = 0;
    this.slopeSmooth = 0;
    this.pitchVis = 0;
    this.accelPitch = 0;
    this.pitchAccVis = 0;
    this.stuckTime = 0;
    this.recovering = false;
    this.rubberMul = 1; // ゴム紐 (I29): 走り直しの時に残らない
    this.lineLat = 0;
    this.sampleIdx = i;
    this.s = i / course.N;
    this.lap = 1;
    this.started = false;
    this.finished = false;
    this.finishTime = 0;
    this.mesh.group.position.copy(this.pos);
    this.mesh.group.rotation.y = this.heading;
  }

  // 落ちた時の状態 (update から呼ぶ): 2 秒間の落下 → 区切りへリスポーン
  startFall(course) {
    if (this.falling) return;
    this.falling = true;
    this.fallT = 2.0;
    this.fallKind = course.river && course.river.contains(this.pos.x, this.pos.z) ? 'water' : 'cliff';
    this.fallY = this.pos.y;
    this.fallVy = 0;
    this.fallImpactDone = false;
    this.fallStarted = true;
    this.speed = 0;
    this.drifting = false;
    this.driftTime = 0;
    this.driftStage = -1;
    this.driftStageUp = false;
    this.boostTime = 0;
    this.boostTriggered = false;
    this.launch = null;
    this.launchT = 0;
  }

  // 最後に通った区切りへ走り直す (少し上から下ろす・I14)
  respawn(course) {
    const i = ((Math.round(this.checkpointS * course.N) % course.N) + course.N) % course.N;
    const p = course.samples[i];
    const n = course.normals[i];
    const lat = Math.max(-2.5, Math.min(2.5, this.lateral || 0));
    this.pos.set(p.x + n.x * lat, p.y, p.z + n.z * lat);
    const t = course.tangents[i];
    this.heading = Math.atan2(t.x, t.z);
    this.moveHeading = this.heading;
    this.speed = 0;
    this.drifting = false;
    this.driftTime = 0;
    this.driftStage = -1;
    this.driftStageUp = false;
    this.boostTime = 0;
    this.boostTriggered = false;
    this.launch = null;
    this.launchT = 0;
    this.spinTime = 0;
    this.slowTime = 0;
    this.sailTime = 0;
    this.shieldTime = 0;
    this.stuckTime = 0;
    this.recovering = false;
    this.rubberMul = 1; // ゴム紐 (I29)
    this.falling = false;
    this.fallT = 0;
    this.fallImpactDone = false;
    this.dropVis = 2.6; // 少し上から下ろす
    this.hopVis = 0;
    this.hopLand = false;
    this.sampleIdx = i;
    this.s = i / course.N;
    this.respawned = true;
    this.mesh.group.position.copy(this.pos);
    this.mesh.group.rotation.y = this.heading;
  }

  update(dt, input, course, raceTime) {
    if (this.hitT > 0) this.hitT -= dt; // ぶつかった粒のクールダウン (I12)
    // 落下中 (I14): 物理を止めて、見かけの高さを落としてから区切りへ戻す
    if (this.falling) {
      this.fallT -= dt;
      this.fallVy -= 14 * dt;
      this.fallY += this.fallVy * dt;
      const target = this.fallKind === 'water' ? 0.05 : 0.12;
      if (this.fallY <= target) {
        this.fallY = target;
        if (!this.fallImpactDone) { this.fallImpactDone = true; this.fallImpact = true; }
      }
      this.pos.y = this.fallY;
      if (this.fallT <= 0) this.respawn(course);
      return;
    }
    if (this.finished) {
      // ゴール後もゆっくり走って止める
      this.speed = Math.max(0, this.speed - 8 * dt);
      this.endDrift();
      this.accelPitch = 0;
    } else if (input.locked) {
      this.speed = 0;
      this.endDrift();
      this.accelPitch = 0;
    } else {
      // ---- ドリフト (Shift を押したまま曲がる) ----
      const wantDrift = !!input.drift && this.speed > 6 && Math.abs(input.steer) > 0.05;
      if (wantDrift) {
        if (!this.drifting) {
          this.drifting = true;
          this.driftTime = 0;
          this.driftStage = -1;
        }
        const prevStage = this.driftStage;
        this.driftTime += dt;
        this.driftStage = this.driftStageFor(this.driftTime);
        if (this.driftStage > prevStage) this.driftStageUp = true; // 段が上がった (main: burst と音)
        this.speed -= DRIFT_SLIDE_DEC[Math.max(0, this.driftStage)] * dt; // 滑りは減速・段が上ほど弱い
      } else if (this.drifting) {
        this.endDrift(); // 離した: 段に合わせた短い加速
      }
      // 道具の効き目: 帆は速く・綿毛は最高速が落ちる・草では従来どおり遅い
      let capMul = this.offRoad ? 0.5 : 1;
      if (this.slowTime > 0) capMul *= 0.55;
      if (this.sailTime > 0) capMul *= 1.25;
      const maxS = this.maxSpeed * (this.rubberMul || 1) * capMul; // ゴム紐 (I29) は最高速にだけ効く
      const r = Math.min(1, this.speed / this.maxSpeed);
      // 始まりの加速 (I23): GO の瞬間に main が設定する
      // 'boost': 短い上乗せの押し出し・'spin': 空回りで加速がほぼ止まる
      let launchAccMul = 1;
      if (this.launch === 'boost' && this.launchT > 0) {
        this.launchT -= dt;
        this.speed += 9 * dt; // 上乗せの押し出し (0.7 秒間)
        if (this.launchT <= 0) this.launch = null;
      } else if (this.launch === 'spin' && this.launchT > 0) {
        this.launchT -= dt;
        launchAccMul = 0.22; // 車輪は回るが cart はほとんど進まない
        if (this.launchT <= 0) this.launch = null;
      }
      if (input.throttle) {
        // 立ち上がりは強く、最高速にも少し伸びが残る (空気抵抗と釣り合って漸近的に頭打ち・I03 2 周目)
        this.speed += this.accel * Math.max(0, 1.42 - 0.42 * r * r) * launchAccMul * dt;
      } else if (input.brake) {
        // 速いほどブレーキが効く (咬み込みは速さに比例)
        this.speed -= (10 + 8 * r) * dt;
      }
      // 転がり + 空気の抵抗 (常に掛かる): 速いほど強く、最高速は滑らかに近づく
      this.speed -= (ROLL_RES + AERO_RES * this.speed * this.speed) * dt;
      if (this.offRoad) this.speed -= (3.2 + 0.85 * this.speed) * dt; // 草では大きく遅くなる (速いほど強く)
      if (this.sailTime > 0) this.speed += 6 * dt; // 帆: 3 秒間、上乗せの押し出し
      // 坂: 登れば遅く、下れば速く (進行方向の勾配に比例)
      this.speed -= 27.4 * this.slopeAlong * dt;
      this.speed = Math.max(0, Math.min(this.speed, maxS * 1.15)); // 下りは最高速を少し超えていい
      // 立て直しの検出: 低速が続いたら recovering (道具で押されて止まった時に使う)
      if (this.speed < 1.5) this.stuckTime += dt;
      else this.stuckTime = 0;
      this.recovering = this.stuckTime > 0.9;

      // 曲がる (速いほど緩く・ドリフト中はよく切れる)
      // つむじ風で回っている間: 1 回転して遅くなる (steer は効かない)
      if (this.spinTime > 0) {
        this.heading += 7.0 * dt;
        this.spinTime -= dt;
      }
      const steer = input.steer;
      // 立て直し中 (低速が続いた) は、遅くても切り易くする (止まって曲がれない事なく)
      const grip = Math.min(1, Math.max(this.speed, this.recovering ? 3 : 0) / 6);
      const steerEff = this.steerRate * grip * (1 - 0.45 * Math.min(1, this.speed / this.maxSpeed)) * (this.drifting ? 1.55 : 1);
      this.heading += steer * steerEff * dt;
      // 曲がり磨耗: 速いほど切り続けると速度が失える (コーナの手前でブレーキを置く手応え・I03 2 周目)
      const scrub = Math.abs(steer) * Math.min(1, this.speed / this.maxSpeed) * (this.drifting ? 1.2 : 2.4);
      this.speed -= scrub * dt;
      this.steerVis += (steer - this.steerVis) * Math.min(1, dt * 10);
      // 加速/ブレーキのピッチ目標 (サスペンションの動き・I03 2 周目): 加速で前が上がり・ブレーキで前が潜る
      this.accelPitch = input.throttle ? 0.024 : input.brake ? -0.045 : 0;
      if (this.sailTime > 0) this.sailTime -= dt;
      if (this.slowTime > 0) this.slowTime -= dt;
      if (this.shieldTime > 0) this.shieldTime -= dt;

      // 進行方向: 通常は heading に追いつくが、ドリフト中は遅れてずれる (滑り)
      const follow = this.drifting ? 3.2 : 10;
      let dh = this.heading - this.moveHeading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      this.moveHeading += dh * Math.min(1, dt * follow);
      this.pos.x += Math.sin(this.moveHeading) * this.speed * dt;
      this.pos.z += Math.cos(this.moveHeading) * this.speed * dt;

      // ドリフト離した時の加速 (段が上ほど長い)
      if (this.boostTime > 0) {
        this.boostTime -= dt;
        this.speed += BOOST_ACC[Math.min(2, this.boostStage || 0)] * dt; // 段が上ほど強い加速
        this.speed = Math.min(this.speed, this.maxSpeed * 1.3);
      }
    }

    // リスポーン後の「上から下ろす」 (I14): 着地したら main が土煙を出す
    if (this.dropVis > 0) {
      this.dropVis -= dt * 7.5;
      if (this.dropVis <= 0) { this.dropVis = 0; this.dropLand = true; }
    }
    // 跳ねる所の跳ね (I20): 着地したら main が土煙を出す
    if (this.hopVis > 0) {
      this.hopVis -= dt * 3.4;
      if (this.hopVis <= 0) { this.hopVis = 0; this.hopLand = true; }
    }

    // コース上的な位置と周の進み
    const prevS = this.s;
    const near = course.nearest(this.pos.x, this.pos.z, this.sampleIdx);
    this.sampleIdx = near.idx;
    this.s = near.idx / course.N;
    this.pos.y = course.samples[near.idx].y;
    this.offRoad = near.dist > 4.5 + 1.7;
    // 区切りの進み (I14): 通った区切りを記録 (走り直しの先)
    if (prevS > 0.75 && this.s < 0.25) this.checkpointS = 0; // スタート線
    else for (const ck of course.checkpoints || []) {
      if (prevS < ck && this.s >= ck) this.checkpointS = ck; // サンプルの真上でも拾う (>=)
    }
    // 落ちた (I14): 道の中心から FALL_DIST 以上離れたら
    if (near.dist > FALL_DIST) this.startFall(course);
    // 跳ねる所 (I20): course.jumps の s を前に越えた時、速ければ跳ねる
    if (course.jumps && course.jumps.length && this.speed > 8) {
      for (const js of course.jumps) {
        if (prevS < js && this.s >= js) {
          this.hopVis = Math.min(1.5, 0.5 + this.speed * 0.05);
          break;
        }
      }
    }
    // 進行方向の勾配 (坂の計算と傾きに使う)
    const tg = course.tangents[this.sampleIdx];
    this.slopeAlong = course.slopes[this.sampleIdx] *
      (Math.sin(this.heading) * tg.x + Math.cos(this.heading) * tg.z);
    // 勾配を滑らかに (サンプル境界での跳ねをならす・傾きに使う・I03 2 周目)
    this.slopeSmooth += (this.slopeAlong - this.slopeSmooth) * Math.min(1, dt * 6);

    // スタート線 (s=0) を前に進んで越えた
    if (prevS > 0.75 && this.s < 0.25) {
      if (!this.started) {
        this.started = true; // 1 周目のはじまり (ライン越え)
      } else if (!this.finished) {
        this.lap += 1;
        if (this.lap > 3) {
          this.finished = true;
          this.finishTime = raceTime;
        }
      }
    } else if (prevS < 0.25 && this.s > 0.75) {
      // 逆に越えた場合は取り消し (1 周目のはじまりだけ戻す)
      if (this.started && this.lap === 1) this.started = false;
    }
  }

  syncMesh(dt) {
    const g = this.mesh.group;
    // pos.y は落下中 fallY を入れている (I14)。dropVis は上から下ろし分・hopVis は跳ね分 (I20)
    g.position.set(this.pos.x, this.pos.y + this.dropVis + this.hopVis, this.pos.z);
    g.rotation.y = this.heading;
    const t = this.mesh.tilt;
    const grip = Math.min(1, this.speed / 8);
    // ドリフト中は外側にさらに傾く
    t.rotation.z = -this.steerVis * (0.14 + (this.drifting ? 0.1 : 0)) * grip;
    // 道の起伏に沿って傾く (登りほど前が上がる・滑らかに・I03 2 周目で勾配も滑らかに)
    const targetPitch = Math.atan(this.slopeSmooth);
    this.pitchVis += (targetPitch - this.pitchVis) * Math.min(1, dt * 8);
    // 加速/ブレーキのピッチ (サスペンションの動き・I03 2 周目): 速さが上がっている時だけ効く
    this.pitchAccVis += (this.accelPitch * grip - this.pitchAccVis) * Math.min(1, dt * 6);
    const bump = this.offRoad ? 0.026 : 0.004; // 草の上はガタガタ (一段強く)
    const hopPitch = this.hopVis > 0 ? -0.16 : 0; // 跳ねている間、前が少し上がる (I20)
    t.rotation.x = -(this.pitchVis + this.pitchAccVis) + hopPitch + Math.sin(performance.now() * 0.02 + this.index) * bump * grip;
    // 落下中 (I14): 前が下を向いて落ちる
    if (this.falling) { t.rotation.x = -0.5; t.rotation.z = 0.18; }
    // 乗り手: 曲がると内側に傾く・ドリフト中は前傾・体はわずかに逆方向へ向く (I05 2 周目)
    this.mesh.rider.rotation.z = -this.steerVis * 0.16 * grip;
    this.mesh.rider.rotation.x = (this.drifting ? -0.1 : 0) * grip;
    this.mesh.rider.rotation.y = -this.steerVis * 0.05 * grip;
    // 乗り手の動き (I27): 首は曲がりに向いて・抜かれた時は振り返る・回された時は目を回す
    const m = this.mesh;
    this.gestureT = Math.max(0, this.gestureT - dt);
    this.lookBackT = Math.max(0, this.lookBackT - dt);
    const dizzy = this.spinTime > 0;
    m.dizzyEyes.visible = dizzy;
    m.eyes.visible = !dizzy;
    const headTarget = this.lookBackT > 0 ? 2.3 : this.steerVis * 0.35;
    this.headYaw += (headTarget - this.headYaw) * Math.min(1, dt * 6);
    m.headGrp.rotation.y = this.headYaw;
    m.headGrp.rotation.z = dizzy ? Math.sin(performance.now() * 0.02 + this.index) * 0.3 : 0;
    // 手振り (I27): 道具を使うと腕が上がる・振り子のように小刻みに振れる
    if (this.gestureT > 0) {
      m.gestureArm.visible = true;
      const p = 1 - this.gestureT / this.gestureDur; // 0..1
      const raise = p < 0.25 ? p / 0.25 : p > 0.75 ? (1 - p) / 0.25 : 1;
      m.gestureArm.rotation.x = 2.55 * Math.min(1, raise);
      m.gestureArm.rotation.z = raise > 0.9 ? Math.sin(performance.now() * 0.025) * 0.35 : 0;
    } else if (m.gestureArm.visible) {
      m.gestureArm.visible = false;
      m.gestureArm.rotation.x = 0;
      m.gestureArm.rotation.z = 0;
    }
    // ゴール後の喜び (I24): 乗り手が上下に跳ねて後ろに反る (カメラはカートの前を回り込む)
    if (this.finished && !this.falling) {
      const b = Math.abs(Math.sin(performance.now() * 0.006 + this.index));
      this.mesh.rider.position.y = b * 0.14;
      this.mesh.rider.rotation.x = -0.12;
    } else if (this.mesh.rider.position.y !== 0) {
      this.mesh.rider.position.y = 0;
    }
    // ハンドルを切る (バーと腕が一同に回る)
    this.mesh.steer.rotation.x = this.steerVis * 0.55;
    for (const w of this.mesh.wheels) w.rotation.x += this.speed * dt / 0.3;
    for (const p of this.mesh.wheelPivots) {
      if (p) p.rotation.y = this.steerVis * 0.45;
    }
  }
}

// 8 台の色と帽子 (NOTES.md)

// 走りの進み (I27): 順位と同じ基準 (周 → s)。抜かれた判定に使う。
export function progressOf(k) {
  return (k.started ? 1e6 : 0) + k.lap * 1e3 + k.s;
}

// 抜いた組 (I32): {passed: 抜かれた側, by: 抜いた側} の組を返す。
// main が画面の知らせ (「抜いた」「抜かれた」) に使う・純粋関数。
// 落ちている/ゴールしたカートは判定しない (落下中は s が進まないため)。
export function overtakePairs(karts, prevProgs) {
  const pairs = [];
  if (!Array.isArray(karts) || !Array.isArray(prevProgs)) return pairs;
  for (let i = 0; i < karts.length; i++) {
    const a = karts[i];
    if (!a || a.falling || a.finished) continue;
    for (let j = 0; j < karts.length; j++) {
      if (i === j) continue;
      const b = karts[j];
      if (!b || b.falling || b.finished) continue;
      const pd = (prevProgs[i] || 0) - (prevProgs[j] || 0);
      const cd = progressOf(a) - progressOf(b);
      if (pd === 0 || cd === 0) continue;
      if (Math.sign(pd) !== Math.sign(cd) && pd > 0 && cd < 0) pairs.push({ passed: a, by: b });
    }
  }
  return pairs;
}

// 抜かれた判定 (I27): 前のコマからこのコマに progress が追い抜かれたら、
// 抜かれた側を返す (main が lookBackT を付けて振り向かせる・純粋関数)。
export function detectOvertakes(karts, prevProgs) {
  return overtakePairs(karts, prevProgs).map((p) => p.passed);
}

// 始まりの加速の判定 (I23): アクセルを押し始めた時のカウントの数字
// 1 = 好タイミング (短い加速)・3 や 2 = 早すぎ (空回り)
export function launchKindFromPress(countdownNum) {
  return countdownNum === 1 ? 'boost' : 'spin';
}

// ボットの始まり (I23): 時々成功する (boost)・時々早すぎ (spin)・時々何もしない
export function rollBotLaunch(rand) {
  const r = rand();
  if (r < 0.5) return 'boost';
  if (r < 0.65) return 'spin';
  return null;
}

export const ROSTER = [
  { color: C.aka, hat: 'cone' },    // 1 プレイヤー
  { color: C.sora, hat: 'brim' },
  { color: C.mugi, hat: 'round' },
  { color: C.kusa, hat: 'flat' },
  { color: C.iwa, hat: 'flag' },
  { color: C.soraLight, hat: 'tuft' },
  { color: C.kusaDark, hat: 'ring' },
  { color: C.mugiLight, hat: 'visor' },
];