// 始めの画面の群れが持つ手旗 (A10 十周目)。祭りらしさ: 30 人それぞれが
// 小さな旗 (杖 + 三角旗) を持ち、走りの腕とともに翻る。
// 旗は scene の Group の中の Mesh (person の子ではない → 1 人 34 Mesh の
// 予算に触らない)。毎コマ handR の世界位置へ追いつき・杖は縦のまま・風で翻る。
// 作りは 1 回だけ (RULES 11: 毎コマ新しい物を作らない)。start で hide()。
import * as THREE from 'three';

const FLAG = [0xf2d13e, 0xffffff, 0xe88fb4, 0x7ab0e0]; // 門の旗と同じ 4 色 (ART)
const POLE = 0x6a4222; // 柵のふちと同じ茶

// 杖 (細い箱) + 三角旗を 1 つの非 index geometry に。頂点色: 杖は茶・旗は
// 人ごとの色 (material は vertexColors の 1 つ使い回し → Mesh は 1 個/人)
function makeFlagGeo(color) {
  const box = new THREE.BoxGeometry(0.028, 0.55, 0.028).toNonIndexed();
  box.translate(0, 0.225, 0); // 下端 -0.05 (手に握らせる)
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0.014, 0.50, 0, 0.40, 0.42, 0, 0.014, 0.32, 0,
  ]), 3));
  const bp = box.attributes.position.array;
  const tp = tri.attributes.position.array;
  const pos = new Float32Array(bp.length + tp.length);
  pos.set(bp, 0);
  pos.set(tp, bp.length);
  const n = pos.length / 3;
  const col = new Float32Array(n * 3);
  const c1 = new THREE.Color(POLE), c2 = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const c = i * 3 < bp.length ? c1 : c2;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function createTitleFlags(env, scene) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const flags = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < env.crowd.length; i++) {
    const mesh = new THREE.Mesh(makeFlagGeo(FLAG[i % 4]), mat);
    mesh.frustumCulled = false;
    group.add(mesh);
    flags.push(mesh);
  }
  scene.add(group);

  function update(t) {
    for (let i = 0; i < flags.length; i++) {
      const c = env.crowd[i];
      c.parts.person.updateMatrixWorld(true);
      c.parts.handR.getWorldPosition(v);
      const f = flags[i];
      f.position.set(v.x, v.y + 0.02, v.z); // 握り所の少し上
      // 杖は縦のまま・外へ少し傾け・旗は杖のまわりに翻す (腕の振りに重ねる)
      f.rotation.set(0, Math.sin(t * 5 + i * 0.7) * 0.55, -0.22);
    }
  }

  function hide() { group.visible = false; }
  return { group, flags, update, hide };
}