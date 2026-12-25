// 共用の geometry の道具 (回 67 の重なり片付け): 頂点色 / とげとげの jitter / 金の角。
// 以前 units.js / boss.js / giants.js に同じ colorize が 3 重、boss / giants に同じ
// jitter が 2 重、金の角 2.399963 が 8 か所に並んでいたのを 1 か所へ寄せた。
// 純関数だけ (状態を持たない・three だけを使う)。動きと見た目は分け前と同一。
import * as THREE from 'three';

// 金の角 (rad): とげを散らしたり固まりを埋めたりする時の均等な角度のずれ。
export const GOLDEN_ANGLE = 2.399963;

// geometry に頂点色を焼き込む (merge して 1 mesh にするため)。
export function colorize(geo, hex) {
  const col = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// いが団と同じ手触りの jitter (flat shading と合わせてとげとげに)。
export function jitter(geo, amount) {
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const h = Math.sin(v.x * 91.7 + v.y * 47.3 + v.z * 13.1) * 43758.5453;
    v.multiplyScalar(1 + (h - Math.floor(h) - 0.5) * amount);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}