// envmap.js — 環境の映り込み (RoomEnvironment + PMREM) — 回 40 (I22 3 周目)
// 回 24 (I22) は材質ごとの envMapIntensity で "映り込みの量" を設計し、
// 回 64 (I22 2 周目) は環境そのものを ART の 5 色に染めた。
//
// この回 (3 周目) は "染めた環境" を一段上げる:
//   1) 部屋の殻を 一様な青灰 → 縦のグラデーション にした (頂点色):
//      上 = 深い紺 (天頂) → 中間 = 青灰 (空) → 地平線 = 橙の帯 → 下 = 砂色 (地面の跳ね)。
//      金属に映る "回り" が 上は暗い紺・横は橙がかった空・下は砂色 になり、
//      "夕方の空がコンテナに映る" が 面として読める。
//      (RoomEnvironment の殻は uv を消してあるため、模様の代わりに頂点色を使う。
//       箱 (InstancedMesh) と殻は同じ geometry instance を共有しているので、
//       殻の geometry だけ 取り替える。古い geometry は箱がまだ使っているので
//       ここでは dispose しない — envScene.dispose() が traverse で全部片付ける)
//   2) 夕日のテカり (glint) を 1 枚追加: SUN_DIR の向き (影と同じ方位) に
//      小さな面積光のパネルを置き、橙 × 40 の一番明るい面にする。
//      滑らかな金属 (鉄 0.35 / 薬莢 0.35 / 塗膜 ~0.34) に "夕日の点" が映る。
//      回 64 の主の明かり (PointLight) は 照らす役のままで、こちらは 映る役。
//   3) 材質の见直し (maps/harbor.js): 床の envMapIntensity 0.4 → 0.5。
//      油染み (roughness 0.45) が 環境を少し多く映して "濡れている" 読みになる。
//      コンテナ (0.58/1.0/1.7)・鉄 (0.35/0.95/1.5)・銃・ボット・薬莢は 据え置き
//      (回 64 の値が 染めた環境と噛み合っている)。
// 色はすべて tone() の明Variation (新しい色リテラル 0 個)。
// PMREM がこれをぼかして、金属に "夕方の映り込み" を乗せる。
//
// 注意: 染めるのは envScene だけ。シーン本体の光 (hemi / 夕日) は maps/harbor.js の
// ままなので、遊びと影の向きは不変。
// 回 61 (G24 2 周目): 日の向きを 引数に した (sunDir = 既定で 港の SUN_DIR)。
//   main.js は マップが 替わる時に world.sun.position から 新しい 向きを 渡して
//   環境を 作り直すので、"映り込みのテカリ" が そのマップの 影の向きと 必ず 一致する
//   (宿題だった "マップごとの 映り込み" の 向き側)。殻の グラデーション (紺橙)
//   は 港の 夕方の物のままで、昼の 殻は 次の 宿題。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { tone } from './textures.js';
import { SUN_POS } from './maps/harbor.js';

// 夕日の向き (maps/harbor.js の平行光と同じ定数から)。影の向きと映り込みの向きを揃える。
export const SUN_DIR = SUN_POS.clone().normalize();

// 部屋の殻の中心 (RoomEnvironment の room メッシュのローカル位置)。
// パネルの "どちら側か" はこの中心からの向きで判定する。
const ROOM_CENTER = new THREE.Vector3(-0.757, 13.219, 0.717);

// 染めの色 (すべて tone() 由来。線形輝度は橙 0.462 / 青灰 ~0.09 なので、
// 白 (1.0) のスタジオより暗い → bloom 閾値 (0.82) を超えるリスクは下がる側)。
const WARM = tone('orange', 1.05, 1.0);    // 夕日側のパネルと主の明かり
const COOL = tone('bluegrey', 1.35, 0.7);  // 反対側のパネル (空の映り)
const BOUNCE = tone('sand', 0.7, 0.85);    // 箱 (地面の跳ね)

// 反対側パネルの弱め係数。天井 (y > 15) は "頭の上の空" としてさらに弱める。
// 弱めると線形輝度が下がり、金属のテカりが bloom 閾値を超えるリスクも下がる。
const COOL_DIM = 0.6;
const CEIL_DIM = 0.5;

// ---- 夕日のテカり (glint) の設定 ----
const GLINT_SIZE = 2.4;        // パネルの一辺 (m)。小さめ = 点在するテカり
const GLINT_DIST = 17.5;       // 部屋の中心からの距離 (壁の内側・主の明かりより少し奥)
const GLINT_INTENSITY = 40;    // 橙 × 40。面積光パネル (50) より少し控えめで、
                               // 主の明かり (移動後) と 二重になりすぎないように

// ---- 殻のグラデーション (頂点色) ----
// t = 0 が床 (砂色の跳ね) / t = 1 が天井 (紺)。地平線は t ≈ 0.5。
// 帯の境目をなめらかにするため 6 段階の stop を間に置く。
// 線形輝度は 上 (紺 ~0.02) < 中間 (青灰 ~0.09) < 地平線 (橙 ~0.46 × 明Var) なので、
// "空が上ほど暗い" 夕方の読みになる。
const SHELL_STOPS = [
  [0.00, tone('sand', 0.62, 0.8)],      // 地面の跳ね (箱の BOUNCE より少し暗め)
  [0.30, tone('sand', 0.55, 0.85)],    // 地面 → 地平線の境い
  [0.46, tone('orange', 0.38, 0.9)],   // 地平線の下 (橙を弱める)
  [0.54, tone('orange', 0.55, 0.95)],  // 地平線の橙の帯
  [0.70, tone('bluegrey', 0.85, 0.8)], // 空の中間 (青灰)
  [1.00, tone('navy', 1.05, 1.0)],     // 天頂 (深い紺)
];
const SHELL_SEGMENTS = 16; // 縦の分割 (グラデーションの階段を減らす)

/**
 * 縦のグラデーションの頂点色を持つ箱の geometry を作る (殻の取り替え用)。
 * BoxGeometry(1,1,1, 1,SEG,1) の y は -0.5..0.5 → t = y + 0.5 で 0..1。
 */
function makeShellGeometry(){
  const g = new THREE.BoxGeometry(1, 1, 1, 1, SHELL_SEGMENTS, 1);
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++){
    const t = Math.min(1, Math.max(0, pos.getY(i) + 0.5));
    // はさんでいる 2 つの stop を見つけて 線形補間 (stop は t の昇順)。
    let a = SHELL_STOPS[0], b = SHELL_STOPS[SHELL_STOPS.length - 1];
    for (let s = 0; s < SHELL_STOPS.length - 1; s++){
      if (t >= SHELL_STOPS[s][0] && t <= SHELL_STOPS[s + 1][0]){
        a = SHELL_STOPS[s]; b = SHELL_STOPS[s + 1]; break;
      }
    }
    const span = b[0] - a[0];
    const k = span > 0 ? (t - a[0]) / span : 0;
    c.copy(a[1]).lerp(b[1], k);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * RoomEnvironment のシーンを夕方の色に染める (PMREM の前に呼ぶ)。
 * 戻り値: { warm, cool, glint } — 枚数 (検査用)。
 */
export function tintEnvironment(envScene, sunDir = SUN_DIR){
  let warm = 0, cool = 0;
  const dir = new THREE.Vector3();
  envScene.traverse((o) => {
    if (o.isPointLight){
      // 主の明かり: 橙にして夕日の方位へ (部屋の中心から sunDir の向きに 13m)。
      // 元の位置 (ほぼ真上) だと "天井からの埋まり" になり、映り込みに方角が出ない。
      o.color.copy(WARM);
      o.position.copy(sunDir).multiplyScalar(13).add(ROOM_CENTER);
      return;
    }
    if (!o.isMesh) return;
    const m = o.material;
    if (m.isMeshLambertMaterial && m.emissive){
      // 面積光のパネル: 向きで夕日側か反対側かを決める (dot > 0.45 が夕日側)。
      dir.copy(o.position).sub(ROOM_CENTER).normalize();
      if (dir.dot(sunDir) > 0.45){
        m.emissive.copy(WARM);
        warm++;
      } else {
        m.emissive.copy(COOL);
        m.emissiveIntensity *= (o.position.y > 15 ? CEIL_DIM : COOL_DIM);
        cool++;
      }
      return;
    }
    if (m.isMeshStandardMaterial){
      if (m.side === THREE.BackSide){
        // 部屋の殻: 一様な青灰 → 縦のグラデーション (頂点色) に取り替える。
        // geometry は箱 (InstancedMesh) と共有なので "取り替えるだけ" (dispose しない)。
        o.geometry = makeShellGeometry();
        m.vertexColors = true;
        m.color.set(0xffffff); // 頂点色を掛ける地は白 (色は頂点側の仕事)
        m.needsUpdate = true;
      } else {
        // 箱 (地面の跳ね)
        m.color.copy(BOUNCE);
      }
    }
  });

  // 夕日のテカり: SUN_DIR の向きに小さな橙の面積光のパネルを 1 枚。
  // PMREM の cube camera は シーンの原点 (world origin) にある
  // (vendor の PMREMGenerator.fromScene の options.position = _origin を確認)。
  // RoomEnvironment は scene.position.y = -3.5 を持つので、パネルの表 (+z) を
  // "world 原点" へ向けるには updateMatrixWorld してから lookAt(0,0,0) する。
  // (ROOM_CENTER へ向けると ~24° ずれて 横顔になり、テカリが見えなくなる)
  const glint = new THREE.Mesh(
    new THREE.PlaneGeometry(GLINT_SIZE, GLINT_SIZE),
    new THREE.MeshLambertMaterial({ color: 0x000000, emissive: WARM, emissiveIntensity: GLINT_INTENSITY })
  );
  glint.name = 'env-sun-glint';
  glint.position.copy(sunDir).multiplyScalar(GLINT_DIST).add(ROOM_CENTER);
  envScene.add(glint);
  envScene.updateMatrixWorld(true);
  glint.lookAt(0, 0, 0); // PMREM の視点 (world 原点)

  return { warm, cool, glint: 1 };
}

/**
 * PMREM で環境マップを作り scene.environment に設定する。
 * 戻り値: { texture, warm, cool, glint } — 検査用 (main.js は使わないが node の検査が読む)。
 */
export function createEnvironment(renderer, scene, sunDir = SUN_DIR){
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const info = tintEnvironment(envScene, sunDir);
  const envTex = pmrem.fromScene(envScene, 0.04).texture;
  scene.environment = envTex;
  // 台数は回 24 のまま 0.5。染めた環境は線形輝度が白いスタジオより低いので、
  // 台数を上げなくても金属の映り込みは従来より "読める" 側に出る。
  scene.environmentIntensity = 0.5;
  envScene.dispose(); // PMREM が作ったら RoomEnvironment の geometry/material は不要
  pmrem.dispose();
  return { texture: envTex, ...info };
}