// geometry を 1 つに combining する小さい道具 (工具の絵用)。
// build のときだけ使う (毎コマ新しい物を作らない、RULES 12)。
// UV は付けない (工具の絵は texture を使わない)。position と normal だけ。
import * as THREE from 'three';

// list: [{ g, m, c }]。m は無いときは単位行列。全部まとめて 1 つの BufferGeometry にする。
// c (色) を 1 つでも持つ物は頂点色に焼き込む (A14 4 周目: 主人公のえり・ベルト・
// とさかを 1 つの mesh にcombine 為。material の色と頂点色は掛け算なので見た目は同じ)。
// c は number (0xffd02e) でも文字列 ('#ffd02e') でもよい (084: setHex だと文字列が
// NaN になり頂点色が 0 = 真っ黒になる為、set に变えた)。
export function mergeGeoms(list) {
  const parts = [];
  let total = 0;
  let hasC = false;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (it.c != null) hasC = true;
    const ng = it.g.index ? it.g.toNonIndexed() : it.g;
    if (it.m) ng.applyMatrix4(it.m);
    total += ng.attributes.position.count;
    parts.push(ng);
  }
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = hasC ? new Float32Array(total * 3) : null;
  const cc = new THREE.Color();
  let o = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    pos.set(p.attributes.position.array, o);
    nor.set(p.attributes.normal.array, o);
    if (col) {
      cc.set(list[i].c != null ? list[i].c : 0xffffff);
      const n = p.attributes.position.count;
      for (let k = 0; k < n; k++) {
        col[o + k * 3] = cc.r;
        col[o + k * 3 + 1] = cc.g;
        col[o + k * 3 + 2] = cc.b;
      }
    }
    o += p.attributes.position.array.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

// さびの模様を頂点色に焼き込む (A04 3 周目)。位置の hash で決定的 (毎コマ同じ模様)。
// 体の色 (instanceColor) に掛け算で乗るので、白光りとはさびの濃さのゆらぎが両方残る。
// 約 2 分 の頂点に濃いさびの斑 (ART「さびた赤茶と暗い鋼」の範囲)。texture は作らない。
// A04 6 周目: 斑のあとに「擦れて明るいさび」の斑 (t 0.2〜0.3) を足した。
// 濃い斑と明るい斑が並んで上からでもさびの模様が読める (色はさびの範囲の中)。
export function rustify(geo, seed) {
  const p = geo.attributes.position;
  const n = p.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let h = Math.imul(Math.round(p.getX(i) * 512) * 73856093
      ^ Math.round(p.getY(i) * 512) * 19349663
      ^ Math.round(p.getZ(i) * 512) * 83492791
      ^ seed) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    h = (Math.imul(h, 668265263) >>> 0);
    h = (h ^ (h >>> 16)) >>> 0;
    const t = (h % 997) / 997;
    const patch = t < 0.2 ? 1 - t / 0.2 : 0;      // 斑の強い順に 2 分まで
    const wear = t >= 0.2 && t < 0.3 ? 1 - (t - 0.2) / 0.1 : 0;  // 擦れて明るいさび
    const k = 1 - patch * 0.5 + wear * 0.45;
    arr[i * 3] = k;
    arr[i * 3 + 1] = k * (1 - patch * 0.25 + wear * 0.12);  // 赤み寄りの暗さ (さび)
    arr[i * 3 + 2] = k * (1 - patch * 0.3 + wear * 0.2);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// 平行移動だけの Matrix4 (combine の作業用)。
export function tf(x, y, z) {
  const m = new THREE.Matrix4();
  m.makeTranslation(x, y, z);
  return m;
}
