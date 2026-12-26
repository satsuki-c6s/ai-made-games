// 床に敷く物の重なりの順 (029)。下から上へ 7 段の表。全部の file がここを使う。
//   renderOrder と高さ (y) はこの表の値。depthWrite は全部 false (おたがいの色をかくさない)。
//   高さは 0.01 ずつ。同じ段の中で順番が必要な物だけ 0.005 以内のずらしを許す (例: ふちと中身)。
// カメラは常に上からなので、高い物ほど後に描かれて上に見える (transparent は renderOrder → z 順)。
export const LAYERS = {
  ground: { y: 0, order: 0 },     // 床の模様 (ground.js。不透明なのでそのままで一番下)
  stain: { y: 0.01, order: 1 },   // ぬれた色・こげ (土けむりなど、床の汚れ)
  ally: { y: 0.02, order: 2 },    // 味方の輪と光 (緑・青・桃紫。スパナ・ドローン・磁石・ねじ)
  yellow: { y: 0.03, order: 3 },  // 黄色い印 (落ちる鉄骨の的)
  red: { y: 0.04, order: 4 },     // 赤い予告 (大物の帯と円。marks.js)
  glow: { y: 0.05, order: 5 },    // 主人公の白い光 (足もとの glow)
  ring: { y: 0.06, order: 6 },    // 主人公の足もとの輪 (白いつのまと、ねじを取った光の輪)
};

// 086b: 部品倉庫 (soko) だけ、床の印を動く床の板 (一番上の面 0.065) より上へ。
//   順番は表と同じ (yellow < red < glow < ring)。ほかの場所の高さは変えない。
const SOKO_Y = { yellow: 0.085, red: 0.095, glow: 0.1, ring: 0.105 };
export function layerY(name, stage) {
  return stage === 'soko' && SOKO_Y[name] != null ? SOKO_Y[name] : LAYERS[name].y;
}

// mesh (または InstancedMesh) に段を 1 つ付ける。renderOrder と depthWrite を表から取る。
// 高さは position.y を呼び出し側で LAYERS[段].y から決める (毎フレーム動かす物もある為)。
export function useLayer(mesh, name) {
  const L = LAYERS[name];
  mesh.renderOrder = L.order;
  if (mesh.material != null) {
    if (mesh.material.userData.shared) {          // 088c: 共用の材料は変えない。写しに替える
      mesh.material = mesh.material.clone();
      mesh.material.userData.shared = false;
    }
    mesh.material.depthWrite = false;
  }
  return mesh;
}
