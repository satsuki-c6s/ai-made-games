// 貨物船 (033a・033b): 体・上の建物・積んだコンテナ 24 個。
// 033b の直し: portmove.js が 421 行で 400 行の上限を超えたので、船の所を分けた。
// buildShip(group) は build のとき 1 回だけ動く (毎コマ新しい物を作らない)。
// 船の上下と左右のかたむき (syncPortMove の先頭 2 行) は portmove.js に残す。
// draw call: 船 (体 + 上 + 積コンテナ) 3。
import * as THREE from 'three';
import { piece, join, toon } from '../kit.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
const YELLOW = 0xffc21f;
// 船の上のコンテナの 5 色 (順に入れる) (033b)。
const SHIP_COLORS = [0xff7a3c, 0xffb21a, 0x2f7fe0, 0x35b48a, 0xfff3d6];

// 033a: emissive = 頂点色 × 0.25 の材料 (toon は共用なので clone して差し替える)。
// three r187 では vColor が vec4 なので、掛けるのは vColor.rgb (vec3)。
// (vec3 × vec4 はシェーダーのコンパイルエラーになる: 033a の点検で落ちた所)。
// portmove.js の浮きもここから取りに行く。
export function emissiveToon() {
  const m = toon().clone();
  m.emissive.setRGB(0.25, 0.25, 0.25);
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec3 totalEmissiveRadiance = emissive;',
      'vec3 totalEmissiveRadiance = emissive * vColor.rgb;');
  };
  return m;
}

// 台形のスラブ (後ろの矩形 zb/wb → 前の矩形 zf/wf・高さ y0〜y1)。
// とがった前の船体はこれを重ねて作る (6 面すべて。向きは外を向く)。
function slabGeo(zb, wb, zf, wf, y0, y1) {
  const hb = wb / 2, hf = wf / 2;
  const v = [];
  const quad = (a, b, c, d) => {
    v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    v.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  };
  quad([hb, y1, zb], [hf, y1, zf], [hf, y0, zf], [hb, y0, zb]);      // 右
  quad([-hb, y1, zb], [-hb, y0, zb], [-hf, y0, zf], [-hf, y1, zf]);  // 左
  quad([-hf, y0, zf], [hf, y0, zf], [hf, y1, zf], [-hf, y1, zf]);    // 前
  quad([hb, y0, zb], [-hb, y0, zb], [-hb, y1, zb], [hb, y1, zb]);    // 後ろ
  quad([-hb, y1, zb], [-hf, y1, zf], [hf, y1, zf], [hb, y1, zb]);    // 上
  quad([-hb, y0, zb], [hb, y0, zb], [hf, y0, zf], [-hf, y0, zf]);    // 下
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

// --- 貨物船 (033a) --- 長さ 34 (z -17〜17・前がとがる)・幅 9・高さ 5 (y -2.5〜2.5)。
// 横腹 #2f6fb5・上から 1/4 白 #fff6e4 の帯・その下赤 #ff5a4a の細い線・船の下 #c8453a。
function hullGeo() {
  const p = [];
  p.push(piece(slabGeo(-17, 8.4, 17, 1.6, -2.5, -1.3), 0xc8453a));         // 船の下
  p.push(piece(slabGeo(-17, 8.5, 17, 1.62, -1.3, -1.05), 0xf6f2e8));       // 白い線
  p.push(piece(slabGeo(-17, 8.6, 17, 1.64, -1.05, 1.49), 0x2f6fb5));       // 横腹
  p.push(piece(slabGeo(-17.02, 8.66, 17.02, 1.66, 1.49, 1.61), 0xff5a4a)); // 赤い細い線
  p.push(piece(slabGeo(-17.04, 8.68, 17.04, 1.68, 1.61, 2.5), 0xfff6e4));  // 白い帯
  // 水ぎわの白い泡の線 (船より 0.35 はみ出す)。
  p.push(piece(slabGeo(-17.4, 9.3, 17.5, 2.2, -1.78, -1.62), 0xffffff));
  return join(p);
}

// 船の上に積むコンテナ (033b)。左の壁のコンテナと同じ材質 (白い体 + 灰色のすじ・
// 頂点色付き) と形 (はば 2.4 × 高さ 2.0 × 長さ 4.8)。すじは横 (はば 0.16・
// 長さ 4.6 の 3 本ずつ、左右の面)。体は白なので、instance 色がそのまま乗る。
function shipContainerGeo() {
  const p = [];
  p.push(piece(box, 0xffffff, { scale: [2.4, 2.0, 4.8] }));
  for (let i = 0; i < 3; i++) {
    const y = -0.55 + i * 0.55;
    p.push(piece(box, 0xc9c9c9, { at: [1.21, y, 0], scale: [0.06, 0.16, 4.6] }));
    p.push(piece(box, 0xc9c9c9, { at: [-1.21, y, 0], scale: [0.06, 0.16, 4.6] }));
  }
  return join(p);
}

// 上の建物 (白い 4 段 + 橋の窓 + 煙突)。
function topGeo() {
  const p = [];
  const cream = 0xfff6e6;
  p.push(piece(box, cream, { at: [0, 3.15, -13], scale: [7.4, 1.3, 6] }));
  p.push(piece(box, cream, { at: [0, 4.45, -12.8], scale: [6.4, 1.3, 5.2] }));
  p.push(piece(box, cream, { at: [0, 5.75, -12.6], scale: [5.4, 1.3, 4.4] }));
  p.push(piece(box, cream, { at: [0, 7.05, -12.4], scale: [4.6, 1.3, 3.6] }));
  p.push(piece(box, 0x3a4a5a, { at: [0, 7.25, -10.55], scale: [4.7, 0.6, 0.1] })); // 橋の窓
  p.push(piece(cyl, YELLOW, { at: [0, 4.2, -16.4], scale: [0.7, 3.4, 0.7] }));
  p.push(piece(cyl, 0xd9503f, { at: [0, 5.2, -16.4], scale: [0.74, 0.8, 0.74] }));
  return join(p);
}

// 貨物船 (x = 32・z = -14。向きは z)。体 + 上の建物 + 積んだコンテナ 24 個。
export function buildShip(group) {
  const ship = new THREE.Group();
  ship.position.set(32, 0, -14);
  const hull = new THREE.Mesh(hullGeo(), emissiveToon());
  hull.castShadow = true;
  ship.add(hull);
  const top = new THREE.Mesh(topGeo(), toon());
  top.castShadow = true;
  ship.add(top);
  const shipCont = new THREE.InstancedMesh(shipContainerGeo(), toon(), 24);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  let ci = 0;
  for (let tier = 0; tier < 3; tier++) {
    for (let row = 0; row < 4; row++) {
      for (let c2 = 0; c2 < 2; c2++) {
        m.makeTranslation(c2 ? 2.3 : -2.3, 3.62 + tier * 2.0, -8.4 + row * 4.8);
        shipCont.setMatrixAt(ci, m);
        shipCont.setColorAt(ci, col.setHex(SHIP_COLORS[ci % 5]));
        ci++;
      }
    }
  }
  shipCont.castShadow = true;
  ship.add(shipCont);
  group.add(ship);
  return { ship, shipCont };
}