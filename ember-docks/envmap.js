// envmap.js — 環境の映り込み (RoomEnvironment + PMREM) — 回 64 (I22 2 周目)
// 回 24 (I22) は材質ごとの envMapIntensity で "映り込みの量" を設計したが、
// 環境そのものは RoomEnvironment のまま = 中間の白いスタジオだった。
// 金属に映るのは灰色の面ばかりで、"夕港の映り込み" として読めていなかった。
//
// この回は PMREM の前に環境そのものを ART の 5 色に染める:
//   - 部屋の殻 (空側の埋め) = 暗い青灰  → 白いスタジオの均一な埋まりを消す
//   - 箱 (地面の跳ね)        = 砂色    → 下からの跳ねが砂色の港の地として読める
//   - 面積光のパネル 6 枚: 夕日側 (SUN_DIR との dot > 0.45) = 橙の明Variation、
//     反対側 = 青灰の明Variation を置いて弱める (天井はさらに弱める)
//     閾値 0.45: -x の壁のパネル 2 枚 (dot 0.50 / 1.00) が夕日側に入り、
//     "西の壁が夕日を浴びる" 読みになる。+x / +z / -z と天井 (dot <= 0.28) は反対側
//   - 主の明かり (PointLight) = 橙、夕日の方位 (SUN_POS の向き) へ動かす
//     → 金属のテカりが "西からの夕日" の方向から来る
// 色はすべて tone() の明Variation (新しい色リテラル 0 個)。
// PMREM がこれをぼかして、金属に "夕方の映り込み" を乗せる。
//
// 注意: 染めるのは envScene だけ。シーン本体の光 (hemi / 夕日) は world.js の
// ままなので、遊びと影の向きは不変。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { tone } from './textures.js';
import { SUN_POS } from './world.js';

// 夕日の向き (world.js の平行光と同じ定数から)。影の向きと映り込みの向きを揃える。
export const SUN_DIR = SUN_POS.clone().normalize();

// 部屋の殻の中心 (RoomEnvironment の room メッシュのローカル位置)。
// パネルの "どちら側か" はこの中心からの向きで判定する。
const ROOM_CENTER = new THREE.Vector3(-0.757, 13.219, 0.717);

// 染めの色 (すべて tone() 由来。線形輝度は橙 0.462 / 青灰 ~0.09 なので、
// 白 (1.0) のスタジオより暗い → bloom 閾値 (0.82) を超えるリスクは下がる側)。
const WARM = tone('orange', 1.05, 1.0);    // 夕日側のパネルと主の明かり
const COOL = tone('bluegrey', 1.35, 0.7);  // 反対側のパネル (空の映り)
const SHELL = tone('bluegrey', 0.5, 0.75); // 部屋の殻 (空側の埋め・暗くして均一性を消す)
const BOUNCE = tone('sand', 0.7, 0.85);    // 箱 (地面の跳ね)

// 反対側パネルの弱め係数。天井 (y > 15) は "頭の上の空" としてさらに弱める。
// 弱めると線形輝度が下がり、金属のテカりが bloom 閾値を超えるリスクも下がる。
const COOL_DIM = 0.6;
const CEIL_DIM = 0.5;

/**
 * RoomEnvironment のシーンを夕方の色に染める (PMREM の前に呼ぶ)。
 * 戻り値: { warm, cool } — パネルの枚数 (検査用)。
 */
export function tintEnvironment(envScene){
  let warm = 0, cool = 0;
  const dir = new THREE.Vector3();
  envScene.traverse((o) => {
    if (o.isPointLight){
      // 主の明かり: 橙にして夕日の方位へ (部屋の中心から SUN_DIR の向きに 13m)。
      // 元の位置 (ほぼ真上) だと "天井からの埋まり" になり、映り込みに方角が出ない。
      o.color.copy(WARM);
      o.position.copy(SUN_DIR).multiplyScalar(13).add(ROOM_CENTER);
      return;
    }
    if (!o.isMesh) return;
    const m = o.material;
    if (m.isMeshLambertMaterial && m.emissive){
      // 面積光のパネル: 向きで夕日側か反対側かを決める (dot > 0.45 が夕日側)。
      dir.copy(o.position).sub(ROOM_CENTER).normalize();
      if (dir.dot(SUN_DIR) > 0.45){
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
      // 部屋の殻 (BackSide) = 空側の埋め / 箱 = 地面の跳ね
      if (m.side === THREE.BackSide) m.color.copy(SHELL);
      else m.color.copy(BOUNCE);
    }
  });
  return { warm, cool };
}

/**
 * PMREM で環境贴图を作り scene.environment に設定する。
 * 戻り値: { texture, warm, cool } — 検査用 (main.js は使わないが node の検査が読む)。
 */
export function createEnvironment(renderer, scene){
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const info = tintEnvironment(envScene);
  const envTex = pmrem.fromScene(envScene, 0.04).texture;
  scene.environment = envTex;
  // 台数は回 24 のまま 0.5。染めた環境は線形輝度が白いスタジオより低いので、
  // 台数を上げなくても金属の映り込みは従来より "読める" 側に出る。
  scene.environmentIntensity = 0.5;
  envScene.dispose(); // PMREM が作ったら RoomEnvironment の geometry/material は不要
  pmrem.dispose();
  return { texture: envTex, ...info };
}