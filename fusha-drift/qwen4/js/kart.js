// カートと乗り手の形 (第 1 回で決めた形を第 6 回に作り込んだもの)
// 車体色とヘルメットの飾りの形で 8 台を見分ける。
// 第 6 回の変更:
//   - 車輪 4 つが回る (poseKart に回った量 wheelAngle を渡す。ハブに目印の筋を入れて回転が見える)
//   - 車体に段 (低い下段・前輪のフェンダー・コックピットの縁) と足場付き
//   - ハンドルは柱の上の枢軸について、切ると回す (spinner)
//   - 乗り手は 1 つの枢軸 (rider) にまとめ、傾き+逆方向に首を振る
//   - 止まっている部品は material ごとに merge して draw call を減らす
//     (mergeGeometries + 頂点色。1 台あたり mesh は 10〜11 個)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 5 色の組み (明暗の派生含む)。詳細は /work/NOTES.md の冒頭。
export const PALETTE = {
  tachibana: 0xe8622d, // 橘
  shio: 0x2d7de8,      // 汐
  wakaba: 0x3fae5a,    // 若葉
  himawari: 0xf2c230,  // 陽向
  tetsuzumi: 0x3a3f4a, // 鉄墨
};

// 8 台: { 名前, 車体色, 飾りの形 }
export const KART_DEFS = [
  { name: '橘',   color: 0xe8622d, hat: 'cone' },     // 0: プレイヤー
  { name: '汐',   color: 0x2d7de8, hat: 'ball' },
  { name: '若葉', color: 0x3fae5a, hat: 'disc' },
  { name: '陽向', color: 0xf2c230, hat: 'box' },
  { name: '鉄墨', color: 0x565e6e, hat: 'pyramid' },
  { name: '淡橘', color: 0xf0925e, hat: 'ring' },
  { name: '深汐', color: 0x1f5aa8, hat: 'twin' },
  { name: '苔緑', color: 0x2c7a44, hat: 'crescent' },
];

const CREAM = 0xf4efe4;   // 帽子とハブの目印 (紙の色)
const RUBBER = 0x24262b;  // ゴムとバイザー
const HOOD = 0x565e6e;    // 乗り手の頭の地 (墨の明色)

function darker(hex, k = 0.55) {
  return new THREE.Color(hex).multiplyScalar(k);
}

// merge のために全部非 index へ。頂点色を 1 つの部品に 1色 刷り込む。
function flat(g) { return g.index ? g.toNonIndexed() : g; }
function paint(g, hex) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function put(g, x, y, z) { g.translate(x, y, z); return g; }

function makeHat(type, mat) {
  let g;
  switch (type) {
    case 'cone':     g = new THREE.ConeGeometry(0.16, 0.36, 12); break;
    case 'ball':     g = new THREE.SphereGeometry(0.13, 12, 10); break;
    case 'disc':     g = new THREE.CylinderGeometry(0.21, 0.23, 0.06, 14); break;
    case 'box':      g = new THREE.BoxGeometry(0.21, 0.21, 0.21); break;
    case 'pyramid':  g = new THREE.ConeGeometry(0.18, 0.32, 4); break;
    case 'ring':     g = new THREE.TorusGeometry(0.13, 0.05, 8, 16); break;
    case 'twin': {
      const grp = new THREE.Group();
      const s = new THREE.SphereGeometry(0.095, 10, 8);
      const a = new THREE.Mesh(s, mat); a.position.x = -0.1;
      const b = new THREE.Mesh(s, mat); b.position.x = 0.1;
      grp.add(a, b);
      return grp;
    }
    case 'crescent': g = new THREE.TorusGeometry(0.14, 0.045, 8, 14, Math.PI); break;
    default:         g = new THREE.SphereGeometry(0.1, 10, 8);
  }
  const m = new THREE.Mesh(g, mat);
  if (type === 'ring' || type === 'crescent') m.rotation.x = Math.PI / 2;
  return m;
}

// カート 1 台を作る。向き: 進行方向は +z。
export function makeKart(def) {
  const root = new THREE.Group();
  const lean = new THREE.Group(); // 曲が時に傾く部分
  root.add(lean);

  const bodyShade = darker(def.color, 0.7);
  const podShade = darker(def.color, 0.75);

  // --- 車体 (頂点色付きで 1 mesh に merge) ---
  const bodyParts = [
    // さなぎ型の本体
    paint(put(flat(new RoundedBoxGeometry(1.5, 0.5, 2.5, 4, 0.17)), 0, 0.55, 0), def.color),
    // 下の段 (窄い下箱 → 段付きに見える)
    paint(put(flat(new RoundedBoxGeometry(1.26, 0.3, 2.15, 3, 0.1)), 0, 0.34, 0), bodyShade),
    // 低い鼻先
    paint(put(flat(new RoundedBoxGeometry(1.0, 0.32, 0.85, 3, 0.13)), 0, 0.48, 1.5), def.color),
    // 背後のヒレ (尾膜)
    paint(put(flat(new THREE.BoxGeometry(0.1, 0.6, 0.75)), 0, 1.05, -1.2), def.color),
    // サイドポッド
    paint(put(flat(new RoundedBoxGeometry(0.28, 0.3, 1.3, 3, 0.1)), -0.78, 0.5, -0.1), podShade),
    paint(put(flat(new RoundedBoxGeometry(0.28, 0.3, 1.3, 3, 0.1)), 0.78, 0.5, -0.1), podShade),
    // 前輪のフェンダー (上半分の筒。車輪の真上に取り付く)
    paint(put(flat(new THREE.CylinderGeometry(0.46, 0.46, 0.36, 14, 1, false, 0, Math.PI)).rotateZ(Math.PI / 2), -0.8, 0.34, 0.95), def.color),
    paint(put(flat(new THREE.CylinderGeometry(0.46, 0.46, 0.36, 14, 1, false, 0, Math.PI)).rotateZ(Math.PI / 2), 0.8, 0.34, 0.95), def.color),
    // コックピットの縁 (座席まわりの painted rim)
    paint(put(flat(new THREE.TorusGeometry(0.4, 0.055, 8, 20)).rotateX(Math.PI / 2), 0, 0.84, -0.35), def.color),
  ];
  // 車体: 金属塗装 (第 24 回 / I22)。metalness 0.5 + clearcoat で
  // RoomEnvironment (PMREM) の映り込みが乗る。roughness 0.28 でテリが読める。
  const bodyMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.28, metalness: 0.5,
    clearcoat: 0.55, clearcoatRoughness: 0.22,
  });
  const bodyMesh = new THREE.Mesh(mergeGeometries(bodyParts, false), bodyMat);
  lean.add(bodyMesh);

  // --- 暗い部品 (バー・座席・足場・ステア柱) を 1 mesh に ---
  // 暗い部品 (バー・座席・足場・ステア柱): machined 金属。映り込み強め。
  const darkMat = new THREE.MeshStandardMaterial({ color: PALETTE.tetsuzumi, roughness: 0.42, metalness: 0.62 });
  const darkParts = [
    flat(new THREE.BoxGeometry(1.55, 0.12, 0.12)).translate(0, 0.4, 1.9),          // 前端のバー
    flat(new THREE.BoxGeometry(0.72, 0.55, 0.2)).translate(0, 0.98, -0.62),        // 座席の背もたれ
    flat(new THREE.BoxGeometry(0.7, 0.12, 0.55)).translate(0, 0.76, -0.38),        // 座席の座面
    flat(new THREE.BoxGeometry(0.16, 0.05, 0.8)).translate(-0.76, 0.32, -0.1),     // 左の足場
    flat(new THREE.BoxGeometry(0.16, 0.05, 0.8)).translate(0.76, 0.32, -0.1),      // 右の足場
    flat(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8)).rotateX(-0.5).translate(0, 0.95, 0.42), // ステア柱
  ];
  const darkMesh = new THREE.Mesh(mergeGeometries(darkParts, false), darkMat);
  lean.add(darkMesh);

  // --- ハンドル (切ると回す spinner。柱の上の枢軸に載る) ---
  const steerPivot = new THREE.Group();
  steerPivot.position.set(0, 1.05, 0.32);
  steerPivot.rotation.x = -0.5; // 柱と同じ傾き
  lean.add(steerPivot);
  const spinner = new THREE.Group();
  steerPivot.add(spinner);
  // 輪と交差する 2 本のスポーク (軸は +Y。rotation.y で回せるように geometry を寝かせる)
  const swParts = [
    flat(new THREE.TorusGeometry(0.2, 0.045, 8, 18)).rotateX(Math.PI / 2),
    flat(new THREE.BoxGeometry(0.38, 0.035, 0.05)),
    flat(new THREE.BoxGeometry(0.05, 0.035, 0.38)),
  ];
  const steerWheel = new THREE.Mesh(mergeGeometries(swParts, false), darkMat);
  spinner.add(steerWheel);

  // --- 乗り手 (1 つの枢軸 rider。傾いて、逆に首を振る) ---
  const rider = new THREE.Group();
  rider.position.set(0, 0.85, -0.45);
  lean.add(rider);

  // 乗り手の服: 布 (roughness 1・metalness 0)。金属と対比して素材が分かれる。
  const suitMat = new THREE.MeshStandardMaterial({ color: darker(def.color, 0.5), roughness: 1, metalness: 0 });
  const torsoParts = [
    flat(new THREE.CapsuleGeometry(0.25, 0.34, 4, 10)).translate(0, 0.29, 0.15),   // 体
    flat(new THREE.BoxGeometry(0.09, 0.09, 0.55)).rotateX(0.5).translate(-0.2, 0.31, 0.43), // 左腕 (ハンドルへ)
    flat(new THREE.BoxGeometry(0.09, 0.09, 0.55)).rotateX(0.5).translate(0.2, 0.31, 0.43),  // 右腕
  ];
  const torsoMesh = new THREE.Mesh(mergeGeometries(torsoParts, false), suitMat);
  rider.add(torsoMesh);

  // 頭 + ヘルメット + バイザー (頂点色で 1 mesh)
  // ヘルメット: つやのあるシェル (roughness 0.24・metalness 0.2)。
  const headMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.2 });
  const headParts = [
    paint(flat(new THREE.SphereGeometry(0.23, 14, 10)).translate(0, 0.66, 0.17), HOOD),      // 頭 (地)
    paint(flat(new THREE.SphereGeometry(0.26, 16, 12)).translate(0, 0.74, 0.1), def.color),  // ヘルメット (車体色)
    paint(flat(new THREE.BoxGeometry(0.28, 0.09, 0.1)).translate(0, 0.68, 0.36), RUBBER),    // バイザー
  ];
  const headMesh = new THREE.Mesh(mergeGeometries(headParts, false), headMat);
  rider.add(headMesh);

  const hatMat = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.6, metalness: 0 });
  const hat = makeHat(def.hat, hatMat);
  hat.position.set(0, 1.0, 0.1);
  rider.add(hat);

  // --- 車輪 4 つ (ゴム+ハブ+目印を頂点色で 1 mesh。前輪は曲がる枢軸入り) ---
  // 車輪: ゴムは粗く非金属 (roughness 0.88・metalness 0.05)。ハブの目印も同じ面。
  const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.05 });
  function wheelGeo() {
    return mergeGeometries([
      paint(flat(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 18)).rotateZ(Math.PI / 2), RUBBER),
      paint(flat(new THREE.CylinderGeometry(0.16, 0.16, 0.33, 10)).rotateZ(Math.PI / 2), def.color),
      // ハブの両面に目印の筋 (回っているのが見える)
      paint(flat(new THREE.BoxGeometry(0.02, 0.26, 0.07)).translate(-0.17, 0, 0), CREAM),
      paint(flat(new THREE.BoxGeometry(0.02, 0.26, 0.07)).translate(0.17, 0, 0), CREAM),
    ], false);
  }
  const wGeo = wheelGeo();
  const wheels = [];
  const steerPivots = [];
  const spots = [
    [-0.8, 0.95, true], [0.8, 0.95, true],     // 前
    [-0.82, -0.9, false], [0.82, -0.9, false], // 後
  ];
  for (const [x, z, front] of spots) {
    const w = new THREE.Mesh(wGeo, wheelMat);
    w.position.set(x, 0.34, z);
    if (front) {
      const pivot = new THREE.Group();
      pivot.position.copy(w.position);
      w.position.set(0, 0, 0);
      pivot.add(w);
      lean.add(pivot);
      steerPivots.push(pivot);
    } else {
      lean.add(w);
    }
    wheels.push(w);
  }

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });

  return { root, lean, steerPivots, spinner, rider, hat, wheels };
}

// 曲がりの傾き・前輪の角度・ハンドルの切り・乗り手の傾き・車輪の回転を更新する
// steerVis: +1 左入り, -1 右入り (外側に傾く) / wheelAngle: 車輪が回った量 (rad)
export function poseKart(k, steerVis, speedFactor, wheelAngle = 0) {
  k.lean.rotation.z += ((steerVis * 0.16 * speedFactor) - k.lean.rotation.z) * 0.2;
  for (const p of k.steerPivots) {
    p.rotation.y += ((-steerVis * 0.42) - p.rotation.y) * 0.3;
  }
  // ハンドルは切った方向へ回す (車輪より大きめにはっきり見せる)
  k.spinner.rotation.y += ((steerVis * 0.9) - k.spinner.rotation.y) * 0.3;
  // 乗り手は車体と逆向きに傾いで、首を切り方向へ振る
  k.rider.rotation.z = -steerVis * 0.12 * speedFactor;
  k.rider.rotation.y += ((steerVis * 0.18 * speedFactor) - k.rider.rotation.y) * 0.25;
  for (const w of k.wheels) w.rotation.x = wheelAngle;
}

// ---- 乗り手の順位に合わせた動き (第 26 回 / I24) ----
// poseKart のあとに呼ぶ (rotation.z に足し算で載る)。mood は js/result.js の
// moodForRank: 'win' (1 位) / 'happy' (2〜3 位) / 'sad' (4〜8 位) / null ( usual )。
// t はゴールしてからの秒数。腕は車体と一緒に融合済みなので、動きは
// 乗り手全体の跳ね・沈み・傾きと、帽子のはねで見せる。
const RIDER_Y = 0.85; // rider の元の位置 (makeKart の rider.position.set と同じ)
const HAT_Y = 1.0;    // 帽子の rider からの相対の高さ
export function poseReaction(k, mood, t) {
  const rider = k.rider;
  const hat = k.hat;
  if (!mood) {
    //  usual: 反応の前の位置へなめらかに戻す (再戦時に残らない)
    rider.position.y += (RIDER_Y - rider.position.y) * 0.15;
    rider.rotation.x += (0 - rider.rotation.x) * 0.15;
    hat.position.y += (HAT_Y - hat.position.y) * 0.15;
    return;
  }
  if (mood === 'win') {
    // 大きく喜ぶ: 上下に跳ね、背を反らし、帽子が少しはねる
    const b = Math.abs(Math.sin(t * 6.5));
    rider.position.y = RIDER_Y + b * 0.24;
    rider.rotation.x = -0.16 - b * 0.06;
    rider.rotation.z += Math.sin(t * 6.5) * 0.1;
    hat.position.y = HAT_Y + Math.abs(Math.sin(t * 6.5 - 0.6)) * 0.12;
  } else if (mood === 'happy') {
    // 小さく喜ぶ: やさしく跳ねるだけ
    const b = Math.abs(Math.sin(t * 4.5));
    rider.position.y = RIDER_Y + b * 0.1;
    rider.rotation.x = -0.06;
    hat.position.y = HAT_Y + b * 0.05;
  } else {
    // がっかり: 前かがみに沈んで、ゆっくり摇れる
    rider.position.y = RIDER_Y - 0.07;
    rider.rotation.x = 0.3 + Math.sin(t * 1.2) * 0.03;
    rider.rotation.z += Math.sin(t * 0.8) * 0.05;
    hat.position.y = HAT_Y - 0.05;
  }
}
