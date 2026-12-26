// 066b: 主人公が隠れた時、形が白く透けて見える (stencil = 画面の 1 点ごとの印)。
//   js/view.js が buildPlayer の後に 1 回だけ addGhost(p) を呼ぶ。build の時だけ
//   (毎コマ新しい物を作らない)。遊びの計算 (js/sim/) は触らない。
// しくみ:
//   1. 主人公の部品は「見えた所に印 1 を付けながら」描く (stencilRef 1・
//      ReplaceStencilOp・renderOrder 5 = ほかの不透明の物を全部描いた後)。
//   2. 同じ形をもう 1 度、「奥にある所だけ」(depthFunc GreaterDepth) 白で描く。
//      印 1 の所には描かない (NotEqualStencilFunc) → 隠れた所だけ見える。
//      描いた所にも印 1 を付ける (ReplaceStencilOp) → 重ね塗りにならない。
//   共用の材料 (toon()・lineMat()) は必ず clone してから付ける (じかに変えると
//   全部のロボが変わる)。主人公だけの材料 (suitMat・shirtMat・helmMat・gloveMat・
//   boxMat・whiteLine・顔の材料) は clone せずにじかに足す (取った時の光が
//   同じ物を使っているため)。
//   光の輪 (pulse・pulseRim)・火花 (spark)・土けむり (dust) には付けない。
import * as THREE from 'three';
import { toon, lineMat } from './kit.js';

// kit.js の共用材料 (全部の物の 1 つ) の見分け。
const isShared = (m) => m === toon() || m === lineMat();

// 印 1 を付ける: 描いた所 (depth pass を通った所) を 1 に置き換える。
const mark = (m) => {
  m.stencilWrite = true;
  m.stencilRef = 1;
  m.stencilFunc = THREE.AlwaysStencilFunc;
  m.stencilZPass = THREE.ReplaceStencilOp;
  return m;
};

// 写し: 白・55%・奥にある所だけ・印 1 の所には描かない・描いた所にも印 1 を付ける。
const ghostMat = new THREE.MeshBasicMaterial({
  color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false,
  depthFunc: THREE.GreaterDepth,
  stencilWrite: true, stencilRef: 1,
  stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
});

// 足もとの緑の輪の写し: 隠れた所を濃さ 0.4 で見せる。印は付けない
// (輪の所でも体の写しを描ける様に)。ringG の子にする (始めの画面では輪と一緒に消す)。
const ringGhostMat = new THREE.MeshBasicMaterial({
  color: 0x22b573, transparent: true, opacity: 0.4, depthWrite: false,
  depthFunc: THREE.GreaterDepth, stencilWrite: false, stencilRef: 1,
  stencilFunc: THREE.NotEqualStencilFunc,
});

// 074a: 当たった後 (sim.inv > 0) の白いうわぬり。addFlash が体の部品ごとに
//   同じ形の写しを 1 枚付け、player.js が visible を切りかわせる (1 秒に 3 回まで)。
const flashMat = new THREE.MeshBasicMaterial({
  color: 0xffffff, transparent: true, opacity: 0.62, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
});

export function addFlash(p) {
  p.flashes = [];
  const parts = [];
  p.fig.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (o === p.spark || o.parent === p.spark) return;   // 火花には付けない
    if (o.userData.rim === true) return;                 // ふちの線には付けない
    if (o.name === 'ghost' || o.name === 'flash') return;
    parts.push(o);
  });
  for (const o of parts) {
    const f = new THREE.Mesh(o.geometry, flashMat);
    f.renderOrder = 6;
    f.name = 'flash';
    f.visible = false;
    o.add(f);
    p.flashes.push(f);
  }
}

export function addGhost(p) {
  const shared = new Map();   // 共用の材料 → 主人公だけの写し (1 種 1 clone)
  const own = (m) => isShared(m) ? (shared.get(m) ?? shared.set(m, m.clone()).get(m)) : m;
  const parts = [];
  p.fig.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (o === p.spark || o.parent === p.spark) return;   // 火花には付けない
    parts.push(o);
  });
  // 1) 部品の全部に印 1 (共用の材料は clone してから)。ほかの不透明の後へ。
  for (const o of parts) {
    o.material = mark(own(o.material));
    o.renderOrder = 5;
  }
  // 2) 体の部品 (ふちの線・火花ではない物) に同じ形の写しを 1 枚
  //    (部品の子なので、歩行の動きとつぶれにそのまま付く)。
  for (const o of parts) {
    if (o.userData.rim === true) continue;
    const g = new THREE.Mesh(o.geometry, ghostMat);
    g.renderOrder = 30;
    g.name = 'ghost';
    o.add(g);
  }
  // 3) 足もとの緑の輪: 同じ形の輪 (隠れた所を濃さ 0.4 で見せる)。
  const rg = new THREE.Mesh(p.ringG.geometry, ringGhostMat);
  rg.renderOrder = 29;
  rg.name = 'ghost';
  p.ringG.add(rg);
}