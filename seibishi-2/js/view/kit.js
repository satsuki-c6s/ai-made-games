// 敵の絵みんなで使う道具 (006)。絵本のような姿: 1 種 1 色・濃いふちの線・大きな目。
// piece (部品) / join (まとめ) / shell (ふちの線) / toon / lineMat / Batch (束)。
// js/view/kinds/ の 1 種 1 file が使う。遊びの計算 (js/sim) は触らない。
import * as THREE from 'three';

// 使い回しの一時変数 (file の上で 1 つずつ。毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

// 部品 1 つ。置き場所の計算 (scale → rot (XYZ の順) → at) をしてから頂点に色を塗る。
// geo は変えない (clone するか toNonIndexed した物を使う)。頂点色入りの geometry を返す。
// 027: line: false を付けると、その部品はふちの元の形には入らない ( userData.noLine )。
// join にそのまま渡せる。ふちの元は lineParts で作り、Batch の lineGeo へ渡す。
export function piece(geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, line = true } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const sc = typeof scale === 'number' ? [scale, scale, scale] : scale;
  _e.set(rot[0], rot[1], rot[2], 'XYZ');
  _q.setFromEuler(_e);
  _p.set(at[0], at[1], at[2]);
  _s.set(sc[0], sc[1], sc[2]);
  _m.compose(_p, _q, _s);
  g.applyMatrix4(_m);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) {
    col[i * 3] = _c.r;
    col[i * 3 + 1] = _c.g;
    col[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!line) g.userData.noLine = true;
  return g;
}

// 027: ふちの元の形。line: false の部品 (白目・ひとみ・光・びょう・まぶた・板・帯など、
// 小さい物) を除いた、外から見える大きい部品だけを集めた geometry を返す。
// ふちの元になる部品が 0 個または全部の時は null (Batch は体の形そのままを使う)。
export function lineParts(pieces) {
  const keep = [];
  for (let i = 0; i < pieces.length; i++) {
    if (pieces[i].userData.noLine !== true) keep.push(pieces[i]);
  }
  if (keep.length === 0 || keep.length === pieces.length) return null;
  return join(keep);
}

// 全部を 1 つの geometry (position・normal・color) にまとめる。build のときだけ使う。
export function join(pieces) {
  let total = 0;
  for (let i = 0; i < pieces.length; i++) total += pieces[i].attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  let o = 0;
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    pos.set(p.attributes.position.array, o);
    nor.set(p.attributes.normal.array, o);
    col.set(p.attributes.color.array, o);
    o += p.attributes.position.array.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// ふちの線の形。同じ場所 (小数 3 桁で同じ) の頂点の法線を足して平均した向きへ、
// w だけ外へ動かした geometry を返す。角ばった形でも線が切れない (共有頂点をまたぐ)。
export function shell(geo, w) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const count = p.count;
  const acc = new Map();
  for (let i = 0; i < count; i++) {
    const k = Math.round(p.getX(i) * 1000) + ',' +
      Math.round(p.getY(i) * 1000) + ',' + Math.round(p.getZ(i) * 1000);
    let a = acc.get(k);
    if (a == null) { a = [0, 0, 0]; acc.set(k, a); }
    a[0] += n.getX(i);
    a[1] += n.getY(i);
    a[2] += n.getZ(i);
  }
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const k = Math.round(p.getX(i) * 1000) + ',' +
      Math.round(p.getY(i) * 1000) + ',' + Math.round(p.getZ(i) * 1000);
    const a = acc.get(k);
    const len = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
    const x = a[0] / len, y = a[1] / len, z = a[2] / len;
    pos[i * 3] = p.getX(i) + x * w;
    pos[i * 3 + 1] = p.getY(i) + y * w;
    pos[i * 3 + 2] = p.getZ(i) + z * w;
    nor[i * 3] = x;
    nor[i * 3 + 1] = y;
    nor[i * 3 + 2] = z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

// 全部で 1 つのtoonmaterial (頂点色 × 3 段の明暗)。build のときだけ作る。
// 051a: この材料は全部の物で共用する。transparent・opacity・color・depthWrite などを
//   後から変えないでください。変えたい時は toon().clone() で別物を作ってから変える。
let _toon = null;
export function toon() {
  if (_toon == null) {
    const tex = new THREE.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    _toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: tex });
    _toon.userData.shared = true; // 088c: 共用のしるし。useLayer は写しに替えてから変える
  }
  return _toon;
}

// 全部で 1 つのふちの材料 (裏向きだけ描く。体の少し大きい shell を重ねて線にする)。
// 051a: この材料も全部の物で共用する。transparent・opacity・color・depthWrite などを
//   後から変えないでください。変えたい時は lineMat().clone() で別物を作ってから変える。
let _line = null;
export function lineMat() {
  if (_line == null) {
    _line = new THREE.MeshBasicMaterial({ color: 0x2a2230, side: THREE.BackSide });
    _line.userData.shared = true; // 088c: 共用のしるし
  }
  return _line;
}

// 同じ形をたくさん描く束。体の InstancedMesh (toon) とふちの InstancedMesh の 2 個。
// begin → put × 数 → end の順で 1 コマ使う。毎コマ新品を作らない。
// 027: lineGeo を渡すと、ふちの線は体の形ではなく lineGeo (外から見える大きい部品だけ) から作る。
// shadow: false にすると影を落とさない (027: 影は体の束だけ)。
export class Batch {
  constructor(scene, geo, { max = 220, line = 0.08, shadow = true, lineGeo = null } = {}) {
    this.max = max;
    this.n = 0;
    // 043: yaw に足す回り (大いかりに飛ばされた敵はくるくる回る)。通常是 0。
    this.yawAdd = 0;
    // 053: y と pitch に足す量 (フォークリフトではね飛ばしの山なりと前回り用)。通常是 0。
    this.yAdd = 0;
    this.pitchAdd = 0;
    this.body = new THREE.InstancedMesh(geo, toon(), max);
    this.body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.body.count = 0;
    this.body.frustumCulled = false;
    this.body.castShadow = shadow;
    _c.setRGB(1, 1, 1);
    for (let i = 0; i < max; i++) this.body.setColorAt(i, _c);
    scene.add(this.body);
    this.lineIM = null;
    if (line > 0) {
      this.lineIM = new THREE.InstancedMesh(shell(lineGeo || geo, line), lineMat(), max);
      this.lineIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.lineIM.count = 0;
      this.lineIM.frustumCulled = false;
      scene.add(this.lineIM);
    }
  }

  begin() { this.n = 0; }

  // 1 体を置く。向きは Euler 'YXZ'。体の色は (1 + flash × 1.8) × tint。
  // 039: col (THREE.Color) を渡すと、白 tint の代わりにその色を掛ける
  //   (バクの fuse で体が黄 → だいだい になる為。無い時は従来どおり)。
  // 043: yaw に this.yawAdd を足す (大いかりの吹き飛びの回り用)。
  // 053: y に this.yAdd、pitch に this.pitchAdd を足す (はね飛ばし用)。通常是 0。
  put(x, y, z, yaw, pitch, roll, sx, sy, sz, flash, tint, col) {
    if (this.n >= this.max) return;
    _e.set(pitch + this.pitchAdd, yaw + this.yawAdd, roll, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(x, y + this.yAdd, z);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    const i = this.n++;
    this.body.setMatrixAt(i, _m);
    const k = (1 + flash * 1.8) * tint;
    if (col != null) _c.setRGB(col.r * k, col.g * k, col.b * k);
    else _c.setRGB(k, k, k);
    this.body.setColorAt(i, _c);
    if (this.lineIM != null) this.lineIM.setMatrixAt(i, _m);
  }

  // 出来上がった行列そのままで 1 体を置く (回転の合成が必要な所。例: ハネの羽根)。
  // 053: yAdd は行列の y 成分に足す (ハネの体と羽根が一緒に上がる)。pitchAdd は付けない。
  putM(m, flash, tint) {
    if (this.n >= this.max) return;
    if (this.yAdd !== 0) m.elements[13] += this.yAdd;
    const i = this.n++;
    this.body.setMatrixAt(i, m);
    const k = (1 + flash * 1.8) * tint;
    _c.setRGB(k, k, k);
    this.body.setColorAt(i, _c);
    if (this.lineIM != null) this.lineIM.setMatrixAt(i, m);
  }

  end() {
    this.body.count = this.n;
    this.body.instanceMatrix.needsUpdate = true;
    if (this.body.instanceColor != null) this.body.instanceColor.needsUpdate = true;
    if (this.lineIM != null) {
      this.lineIM.count = this.n;
      this.lineIM.instanceMatrix.needsUpdate = true;
    }
  }
}