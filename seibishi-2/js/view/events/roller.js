// 地ならし機の絵 (086): はば 5.6・長さ 4.4 の大きな機械が場を 2 回まっすぐ横切る。
// S.roller = { x, z, dx, dz, on } (js/sim/events/roller.js)。計算は変えない。絵だけ。
//   前のローラー (円柱 半径 1.35・はば 5.4・灰青 #8fa3b5・白い太い線 4 本)・
//   車体 角丸の箱 4.4 × 1.5 × 2.4 黄 #ffc21a・運転席 (柱 4 本と橙 #ff8a1f の屋根)・
//   後ろのローラー 2 つ・上の丸い目のような明かり 2 つとにっこりの口・えんとつ。
//   ふちの線 0.10 (shell)。向きは前が +z (Math.atan2(dx, dz) で回す)。
// 動き (回る・ゆれ・煙・土けむり・床の帯・画面のゆれ) は js/view/events/rollerfx.js。
// ぺたんこになった敵の絵は js/view/events/rollerghost.js。
import * as THREE from 'three';
import { piece, join, shell, toon, lineMat } from '../kit.js';
import { buildRollerFx, syncRollerFx } from './rollerfx.js';   // 086: 動き (回り・ゆれ・煙・土けむり・床の帯)
import { buildRollerGhost, syncRollerGhost } from './rollerghost.js'; // 086: ぺたんこになった敵の絵

const C_BODY = 0xffc21a;   // 車体の黄
const C_ROOF = 0xff8a1f;   // 屋根の橙
const C_DRUM = 0x8fa3b5;   // 前のローラーの灰青
const C_REAR = 0x6f8296;   // 後ろのローラー
const C_WHITE = 0xffffff;
const C_DARK = 0x2a2230;
const LINE_W = 0.10;       // ふちの線

// 角丸の箱: 角丸の長方形 (はば w・長さ L) を H だけ押して、おとして H を高さにする。
function roundedBox(w, H, L, r) {
  const sh = new THREE.Shape();
  const hw = w / 2, hl = L / 2;
  sh.moveTo(-hw + r, -hl);
  sh.lineTo(hw - r, -hl);
  sh.quadraticCurveTo(hw, -hl, hw, -hl + r);
  sh.lineTo(hw, hl - r);
  sh.quadraticCurveTo(hw, hl, hw - r, hl);
  sh.lineTo(-hw + r, hl);
  sh.quadraticCurveTo(-hw, hl, -hw, hl - r);
  sh.lineTo(-hw, -hl + r);
  sh.quadraticCurveTo(-hw, -hl, -hw + r, -hl);
  const g = new THREE.ExtrudeGeometry(sh, { depth: H, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);   // 長さは z へ、押した深さは y へ
  g.translate(0, -H / 2, 0);
  return g;
}

export function buildRoller(scene) {
  const root = new THREE.Group();
  root.visible = false;   // S.roller が無い時は隠す (draw call を足さない)
  scene.add(root);

  // --- 車体 (柱・屋根・えんとつ付き。ゆれは bodyGrp に付ける) ---
  const bodyGrp = new THREE.Group();
  root.add(bodyGrp);
  const boxGeo = roundedBox(2.4, 1.5, 4.4, 0.35);
  const postGeo = new THREE.BoxGeometry(0.13, 1.1, 0.13);
  const roofGeo = new THREE.BoxGeometry(2.35, 0.16, 2.9);
  const chimGeo = new THREE.CylinderGeometry(0.13, 0.17, 0.95, 10);
  const bodyPieces = [
    piece(boxGeo, C_BODY, { at: [0, 2.1, 0] }),
    piece(postGeo, C_DARK, { at: [-0.95, 3.4, 0.75], line: false }),
    piece(postGeo, C_DARK, { at: [0.95, 3.4, 0.75], line: false }),
    piece(postGeo, C_DARK, { at: [-0.95, 3.4, -1.55], line: false }),
    piece(postGeo, C_DARK, { at: [0.95, 3.4, -1.55], line: false }),
    piece(roofGeo, C_ROOF, { at: [0, 4.03, -0.4] }),
    piece(chimGeo, C_DARK, { at: [0.9, 3.3, 1.3], line: false }),
  ];
  const bodyMesh = new THREE.Mesh(join(bodyPieces), toon());
  bodyMesh.castShadow = true;
  bodyGrp.add(bodyMesh);
  // ふちの線: 外から見える大きい部品 (車体と屋根) だけ。
  const bodyLine = new THREE.Mesh(shell(join([
    piece(boxGeo, C_BODY, { at: [0, 2.1, 0] }),
    piece(roofGeo, C_ROOF, { at: [0, 4.03, -0.4] }),
  ]), LINE_W), lineMat());
  bodyGrp.add(bodyLine);
  // 目と口: 車体の上 (camera は上からlookする。上に置くと見える)。
  const eyeGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.07, 14);
  const mouthGeo = new THREE.TorusGeometry(0.26, 0.05, 6, 12, Math.PI);
  mouthGeo.rotateX(-Math.PI / 2);
  mouthGeo.rotateY(Math.PI);   // 前に (+z) ぽっこりにしたにっこり
  const faceMesh = new THREE.Mesh(join([
    piece(eyeGeo, C_WHITE, { at: [-0.5, 2.89, 1.55], line: false }),
    piece(eyeGeo, C_WHITE, { at: [0.5, 2.89, 1.55], line: false }),
    piece(mouthGeo, C_DARK, { at: [0, 2.89, 1.9], line: false }),
  ]), toon());
  bodyGrp.add(faceMesh);

  // --- 前のローラー (回る。白い太い線 4 本つき) ---
  const drumGrp = new THREE.Group();
  drumGrp.position.set(0, 1.35, 1.6);
  root.add(drumGrp);
  const cylGeo = new THREE.CylinderGeometry(1.35, 1.35, 5.4, 22);
  cylGeo.rotateZ(Math.PI / 2);   // 軸を x へ (進む向きに垂直)
  const drumPieces = [piece(cylGeo, C_DRUM)];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    drumPieces.push(piece(new THREE.BoxGeometry(5.0, 0.1, 0.6), C_WHITE, {
      rot: [a, 0, 0], at: [0, 1.37 * Math.cos(a), 1.37 * Math.sin(a)], line: false,
    }));
  }
  const drumMesh = new THREE.Mesh(join(drumPieces), toon());
  drumMesh.castShadow = true;
  drumGrp.add(drumMesh);
  const drumLine = new THREE.Mesh(shell(piece(cylGeo, C_DRUM), LINE_W), lineMat());
  drumGrp.add(drumLine);

  // --- 後ろのローラー 2 つ (回る。軸は x) ---
  const rearGrp = new THREE.Group();
  rearGrp.position.set(0, 0.55, -1.8);
  root.add(rearGrp);
  const rcyl = new THREE.CylinderGeometry(0.55, 0.55, 1.15, 14);
  rcyl.rotateZ(Math.PI / 2);
  const rearMesh = new THREE.Mesh(join([
    piece(rcyl, C_REAR, { at: [-0.72, 0, 0] }),
    piece(rcyl, C_REAR, { at: [0.72, 0, 0] }),
  ]), toon());
  rearMesh.castShadow = true;
  rearGrp.add(rearMesh);
  const rearLine = new THREE.Mesh(shell(join([
    piece(rcyl, C_REAR, { at: [-0.72, 0, 0] }),
    piece(rcyl, C_REAR, { at: [0.72, 0, 0] }),
  ]), LINE_W), lineMat());
  rearGrp.add(rearLine);

  return {
    root, bodyGrp, drumGrp, rearGrp,
    fx: buildRollerFx(scene),
    ghost: buildRollerGhost(scene),
  };
}

export function syncRoller(R, sim, now, kick) {
  const ro = sim.roller;
  R.root.visible = ro != null;
  if (ro != null) {
    R.root.position.set(ro.x, 0, ro.z);
    R.root.rotation.y = Math.atan2(ro.dx, ro.dz);   // 前 (+z) が進む向き
  }
  syncRollerFx(R, sim, now, kick);
  syncRollerGhost(R.ghost, sim, now);
}
