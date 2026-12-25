// botmodel.js — ボットの 外見 (geometry + material) を 作る file。
// bots.js から 役割ごとに 切り出した (回 55 / I37 コード整理)。動きは 変えない。
// bots.js の Bot._build() がこれを呼び、返った parts を Bot の field に 移す。
// 動かない parts (胴・頭・銃) は bakedGeo で 位置を焼いて 1 mesh に マージする。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, tone } from './textures.js';

// geometry に 位置・回転を 焼き込んでから マージする (draw call 減用)。
function bakedGeo(geo, x, y, z, rotX = 0){
  const g = geo.clone();
  const m = new THREE.Matrix4().makeRotationX(rotX);
  m.setPosition(x, y, z);
  g.applyMatrix4(m);
  return g;
}

// 目の emissive 強度 (bloom 閾値 0.8 を 超える強さ。回 8)。bots.js の reset/update も 読むので export。
export const EYE_GLOW = 4.2;

// ボットの 外見を 作る。bot = userData.bot に 立てる Bot 実体 (main.js の ヒット判定が 読む)。
// 返り値: { group, torsoMesh, bodyMat, darkMat, eyeMat, chestMat, legL/R, kneeL/R, armL/R, elbowL/R, muzzle }。
export function buildBotModel(bot){
  const M = {};
    const g = new THREE.Group();
    // 回 22: ボットの体も金属なので環境の映り込みを少し強めに (効き 0.55)。
    //   metalness 0.6→0.7 / roughness 0.5→0.45: "箱のロボット" ではなく "鉄のロボット" の読み
    // 体の彩度は青灰そのもの (I04 2 周目): 0.63 だと灰色に見え "敵" の読みが弱い
    // 回 64 (I22 2 周目): metalness 0.7 → 0.75 / roughness 0.45 → 0.42 /
    //   envMapIntensity 1.1 → 1.2 — "箱のロボット" でなく "鉄のロボット" の映り込み
    const matBody = new THREE.MeshStandardMaterial({ color: tone('bluegrey', 0.8, 0.95), roughness: 0.42, metalness: 0.75, envMapIntensity: 1.2 });
    // 被弾フラッシュの色 (赤橙) は一定なので、 emissive はここで一度だけ設定する (回 15)。
    // 従来は takeDamage / reset のたびに new THREE.Color を作って代入していた
    // (被弾ごとの object 生成)。強度だけ動かせば同じ見た目で生成はゼロ。
    matBody.emissive = new THREE.Color(PALETTE.redorange);
    matBody.emissiveIntensity = 0;
    // 暗い部分 (頭・脚・銃) も被弾/撃破で赤橙に光らせる (回 52 / I10):
    //   従来は胴 (matBody) だけが光って "体が赤橙に光る" が成立しなかった。
    //   強度は update で matBody と一緒に制御する (既定 0 = 光らない)
    const matDark = new THREE.MeshStandardMaterial({ color: tone('navy', 1.2, 0.9), roughness: 0.52, metalness: 0.65, envMapIntensity: 0.8 });
    matDark.emissive = new THREE.Color(PALETTE.redorange);
    matDark.emissiveIntensity = 0;
    M.darkMat = matDark;
    // 目の光: 赤橙の linear 輝度は ~0.235 と低いので、閾値 0.82 を超える 4.2 まで上げる
    // (回 8: 3.0 では 0.71 で閾値割れ → bloom されず "光って見えていなかった")
    M.eyeMat = new THREE.MeshStandardMaterial({
      color: tone('redorange', 0.24, 0.85), emissive: PALETTE.redorange, emissiveIntensity: EYE_GLOW, roughness: 0.4, envMapIntensity: 0.25 });
    M.bodyMat = matBody;

    // ---- 胴 (matBody: 被弾フラッシュが掛かる。胸のライトも橙のまま) ----
    // 胴 + 腰 + 肩当てを 1 mesh にマージ (固定 parts)。腕は別 group (振れる)
    const bodyGeo = mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.58, 0.6, 0.36), 0, 1.14, 0),   // 胴
      bakedGeo(new THREE.BoxGeometry(0.4, 0.16, 0.28), 0, 0.78, 0),   // 腰
      bakedGeo(new THREE.BoxGeometry(0.16, 0.14, 0.24), -0.36, 1.4, 0), // 肩当て L
      bakedGeo(new THREE.BoxGeometry(0.16, 0.14, 0.24), 0.36, 1.4, 0),  // 肩当て R
    ]);
    const torso = new THREE.Mesh(bodyGeo, matBody);
    g.add(torso);
    // 胸のライト (橙)
    M.chestMat = new THREE.MeshStandardMaterial({ color: tone('orange', 0.2, 0.85), emissive: PALETTE.orange, emissiveIntensity: 2.2, envMapIntensity: 0.25 });
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.05), M.chestMat);
    chest.position.set(0, 1.25, 0.19);
    g.add(chest);

    // ---- 頭 (matDark: 首 + 頭の箱 + sensor の球を 1 mesh にマージ) ----
    const headGeo = mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.12, 0.1, 0.12), 0, 1.49, 0),        // 首
      bakedGeo(new THREE.BoxGeometry(0.3, 0.26, 0.28), 0, 1.66, 0),        // 頭
      bakedGeo(new THREE.BoxGeometry(0.26, 0.09, 0.03), 0, 1.67, 0.145),   // 額のバイザー帯 (目の地)
      bakedGeo(new THREE.SphereGeometry(0.055, 8, 6), 0, 1.83, 0),         // sensor の球
    ]);
    const head = new THREE.Mesh(headGeo, matDark);
    g.add(head);
    // 目 (赤橙に光る 2 個。1 mesh にマージ。EYE_GLOW は bloom 閾値 0.82 の上)
    const eyeGeo = mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.065, 0.04, 0.025), -0.07, 1.67, 0.155),
      bakedGeo(new THREE.BoxGeometry(0.065, 0.04, 0.025), 0.07, 1.67, 0.155),
    ]);
    const eyes = new THREE.Mesh(eyeGeo, M.eyeMat);
    g.add(eyes);

    // ---- 脚 (回 35 / I17 2 周目: 膝で分割 — 太もも + 脛/足) ----
    // 従来は股関節から振るrigidな 1 枚の脚だった。膝の group を股関節の子に置き、
    // 歩き的时候に膝が曲がる (足が持ち上がる)。静止時の足の絶対位置は従来と同一
    // (股関節 0.72 → 膝 -0.34 → 脛 -0.27 → 足の中心 0.065 = 従来どおり)
    const thighGeo = () => new THREE.BoxGeometry(0.15, 0.34, 0.17); // 股 → 膝
    const shinGeo = () => mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.13, 0.27, 0.14), 0, -0.135, 0),    // 脛
      bakedGeo(new THREE.BoxGeometry(0.17, 0.09, 0.26), 0, -0.315, 0.04), // 足
    ]);
    M.legL = new THREE.Group();
    M.legL.position.set(-0.17, 0.72, 0);
    M.legL.add(new THREE.Mesh(thighGeo(), matDark));
    M.kneeL = new THREE.Group();
    M.kneeL.position.set(0, -0.34, 0);
    M.kneeL.add(new THREE.Mesh(shinGeo(), matDark));
    M.legL.add(M.kneeL);
    g.add(M.legL);
    M.legR = new THREE.Group();
    M.legR.position.set(0.17, 0.72, 0);
    M.legR.add(new THREE.Mesh(thighGeo(), matDark));
    M.kneeR = new THREE.Group();
    M.kneeR.position.set(0, -0.34, 0);
    M.kneeR.add(new THREE.Mesh(shinGeo(), matDark));
    M.legR.add(M.kneeR);
    g.add(M.legR);

    // ---- 腕 (回 35 / I17 2 周目: 肘で分割 — 上腕 + 前腕/手) ----
    // 肘の group を肩の子に置く。腕を振るときに肘が曲がる (手が前に出る読み)。
    // 銃と銃口は肘の子になるので前腕の動きに跟着する (静止時の絶対位置は従来と同一)
    const upperGeo = () => new THREE.BoxGeometry(0.11, 0.3, 0.12); // 肩 → 肘
    const foreGeo = () => mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.1, 0.26, 0.11), 0, -0.12, 0.02),  // 前腕
      bakedGeo(new THREE.BoxGeometry(0.09, 0.09, 0.11), 0, -0.28, 0.03), // 手
    ]);
    M.armL = new THREE.Group();
    M.armL.position.set(-0.4, 1.38, 0);
    M.armL.add(new THREE.Mesh(upperGeo(), matBody));
    M.elbowL = new THREE.Group();
    M.elbowL.position.set(0, -0.33, 0);
    M.elbowL.add(new THREE.Mesh(foreGeo(), matBody));
    M.armL.add(M.elbowL);
    g.add(M.armL);
    M.armR = new THREE.Group();
    M.armR.position.set(0.4, 1.38, 0);
    M.armR.add(new THREE.Mesh(upperGeo(), matBody));
    M.elbowR = new THREE.Group();
    M.elbowR.position.set(0, -0.33, 0);
    M.elbowR.add(new THREE.Mesh(foreGeo(), matBody));
    M.armR.add(M.elbowR);
    g.add(M.armR);
    // 銃 (elbowR の子なので前腕の動きについてくる。絶対位置は従来 (0,-0.62,0.18) と同一)
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.34), matDark);
    gun.position.set(0, -0.29, 0.18);
    M.elbowR.add(gun);
    // 銃口 (トレイサーの始点。肘の動き跟着。絶対位置は従来 (0,-0.62,0.37) と同一)
    M.muzzle = new THREE.Object3D();
    M.muzzle.position.set(0, -0.29, 0.37);
    M.elbowR.add(M.muzzle);

    g.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; o.userData.bot = bot; } });
    // 回 75 (M17): 目と 胸の ライトは 影を 落とさない。この 2 つの 影は
    //   体の 影の 中 (日の 角度で 体の 影は 身長の 2〜3 倍伸び、その 内側) に
    //   収まるので 見た目は 変えない。影パスで ボット 1 体あたり 2 描画 分 減る
    //   (4 体で 8 描画)。銃の 影は 腕の 影の 輪郭に 乗るので 残す
    eyes.castShadow = false;
    chest.castShadow = false;
    // 倒れる向きを "撃たれた方向" で制御するため、yaw → pitch の順で回す (YXZ)。
    // 既定の XYZ だと pitch が世界 X 軸回りになり、倒れる方向が yaw に関係なく固定される
    g.rotation.order = 'YXZ';
    M.group = g;
    M.torsoMesh = torso;
  return M;
}
