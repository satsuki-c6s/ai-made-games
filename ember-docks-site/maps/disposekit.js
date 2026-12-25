// maps/disposekit.js — マップの "片付け" の 唯一の 実装 (M02 / 回 24)。
// 前の版では dispose が 4 ファイルに コピーされて いたが、実は 同じ では
// なかった (park は texture の slot を 3つ しか 処理しなかった / site は
// bumpMap が 抜けていた)。コピーは 1枚でも 差し替えを 忘れると 漏れる。
// ここに 1つに まとめてある:
//   - どのマップの dispose も この disposeTree を 使う (形が 完全に 同じ)
//   - MapManager の "build が 途中で 壊れた 時の 片付け" も これを 使う
//   - texture の slot の 一覧 (TEX_SLOTS) も ここが 唯一の 事実
// 多重 dispose に 対しては 各マップの dispose が disposed フラグで 止める
// (texture.dispose / geometry.dispose は 多重に 呼ばれても 安全だが、
//  "2回目は 何もしない" を 保証して 検査しやすく する)。

// material が 持つ texture の slot の 一覧 (全部 dispose する)。
// colorSpace の 決まりは 作った 側が 持つ (roughness/bump は NoColorSpace)。
export const TEX_SLOTS = [
  'map', 'roughnessMap', 'metalnessMap', 'emissiveMap',
  'alphaMap', 'normalMap', 'aoMap', 'envMap', 'bumpMap',
];

// root の 下を 全部 dispose する (root 自身は scene から 外す 仕事をしない —
// 呼び出し側が scene.remove(root) を する。MapManager の 途中までの build の
// 片付けでも 同じ 関数を 使う)。
//   - InstancedMesh は instanceMatrix の GPU 側も dispose する
//   - light は shadow map (sun の 2048² など) を 明示的に dispose する
export function disposeTree(root){
  root.traverse((obj) => {
    if (obj.isInstancedMesh && typeof obj.dispose === 'function') obj.dispose();
    if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
    const mats = obj.material
      ? (Array.isArray(obj.material) ? obj.material : [obj.material])
      : [];
    for (const m of mats){
      for (const key of TEX_SLOTS){
        const t = m[key];
        if (t && typeof t.dispose === 'function') t.dispose();
      }
      if (typeof m.dispose === 'function') m.dispose();
    }
    if (obj.isLight){
      if (obj.shadow && obj.shadow.map && typeof obj.shadow.map.dispose === 'function'){
        obj.shadow.map.dispose();
      }
      if (typeof obj.dispose === 'function') obj.dispose();
    }
  });
}

// scene に build の 途中で 足された 物を 全部 外して dispose する
// (build が 途中で 例外を 投げた 時の 片付け — MapManager.load が 使う)。
// before は build の 前に snapshot した scene.children の 配列。
// 霧 (scene.fog) は ここでは 触らない — 霧は scene の 物なので、
// snapshot から 戻すのは load の 仕事。
export function purgeSceneAdditions(scene, before){
  for (const obj of scene.children.slice()){
    if (before.includes(obj)) continue;
    scene.remove(obj);
    disposeTree(obj);
  }
}
