// gunmodel.js — 一人称の銃モデル (geometry + material + 銃口の光/閃光/核)。
// player.js から 役割ごとに 切り出した (回 55 / I37 コード整理)。動きは 変えない。
// Player._buildGun() がこれを呼び、返った parts を Player の field に 移し、
// camera に 足す。アニメ 状態 (閃光の timer / sway) は ここに 持たない (Player の 持ち物)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, tone, glowColor, flashTexture } from './textures.js';

// geometry に 位置・回転を 焼き込んでから マージする (draw call 減用)。
// 銃の parts は 全て group に 対して 固定なので、材質ごとに 1 つの mesh できる。
function bakedGeo(geo, x, y, z, rotX = 0){
  const g = geo.clone();
  const m = new THREE.Matrix4().makeRotationX(rotX);
  m.setPosition(x, y, z);
  g.applyMatrix4(m);
  return g;
}

// 銃モデルを 作る。group は 原点に ある (Player が gunBase を 設定し position に copy する)。
// 返り値: { group, mag, magBase, magBaseRot, muzzle, muzzleLight, muzzleFlash, muzzleCore, trimMat, accentMat }。
export function buildGunModel(){
    const g = new THREE.Group();
    // 回 22: 銃は金属 so 環境の映り込みを強めに (envMapIntensity 1.3 = 効き 0.65)。
    //   metalness 0.7→0.8 / roughness 0.5→0.45: 銃身とレシーバーが "鉄として" 読める
    // 回 51: 明かりを一段上げた (点検写真で銃が "黒い塊" に見えていた)。紺の明Variation:
    //   本体 1.25→1.55 / 暗い部分 0.75→1.05。色相と彩度はそのまま (ART の "明暗の variation")。
    // 回 64 (I22 2 周目): metalness 0.8 → 0.85 / roughness 0.45 → 0.42 /
    //   envMapIntensity 1.3 → 1.4 — 銃身とレシーバーが染めた夕方の環境を映す
    // 回 81 (I09 3 周目): 点検写真で銃が "橙の帯を持つ黒い塊" のままだった真因は
    //   metalness 0.85 — 金属は 拡散反射がほぼ 0 で、見える光は 環境の映り込み
    //   だけ。夕方の環境は 暗いので 映り込みも 暗い = 黒い塊。metalness を 0.62 /
    //   0.5 に 下げて 半球光と 夕日の 拡散反射を 乗せ、明かりは 一段だけ 上げた
    //   (紺の明Variation: 本体 1.55→1.8 / 暗い 1.05→1.3)。色相と 彩度は そのまま。
    const matBody = new THREE.MeshStandardMaterial({ color: tone('navy', 1.8, 1.0), roughness: 0.5, metalness: 0.62, envMapIntensity: 1.15 });
    const matDark = new THREE.MeshStandardMaterial({ color: tone('navy', 1.3, 0.85), roughness: 0.58, metalness: 0.5, envMapIntensity: 0.85 });
    // 砂色の縁 (回 81): 光らない 4 部品。暗い 本体を 砂色で 割って 部品を 読ませる。
    //   砂色は ART の 5 色の うち 1 つ (明暗の variation は tone() 経由)。
    const matTrim = new THREE.MeshStandardMaterial({ color: tone('sand', 0.72, 0.9), roughness: 0.6, metalness: 0.15, envMapIntensity: 0.7 });
    const matAccent = new THREE.MeshStandardMaterial({
      color: tone('orange', 0.2, 0.85), emissive: PALETTE.orange, emissiveIntensity: 2.4, roughness: 0.5, envMapIntensity: 0.3 });

    // 本体 (matBody)
    const bodyGeo = mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.085, 0.115, 0.40), 0, 0, 0),          // レシーバー
      bakedGeo(new THREE.BoxGeometry(0.075, 0.075, 0.24), 0, 0.012, -0.30),  // ハンドガード
      bakedGeo(new THREE.BoxGeometry(0.012, 0.05, 0.12), 0.048, 0.01, -0.08),   // 空弾口のふた (右側)
      bakedGeo(new THREE.BoxGeometry(0.014, 0.014, 0.05), 0.05, 0.032, 0.06),   // 充電ノブ (右側)
      bakedGeo(new THREE.BoxGeometry(0.05, 0.03, 0.10), 0, 0.035, 0.27),        // ストックの頬置き
      bakedGeo(new THREE.BoxGeometry(0.065, 0.10, 0.02), 0, -0.02, 0.36),       // butt パッド
    ]);
    g.add(new THREE.Mesh(bodyGeo, matBody));
    // 暗い部分 (matDark): 銃身とマズルは円柱、他は箱
    const darkGeo = mergeGeometries([
      bakedGeo(new THREE.CylinderGeometry(0.021, 0.021, 0.34, 10), 0, 0.015, -0.44, Math.PI / 2), // 銃身
      bakedGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.07, 10), 0, 0.015, -0.62, Math.PI / 2), // マズル
      bakedGeo(new THREE.CylinderGeometry(0.040, 0.040, 0.016, 10), 0, 0.015, -0.585, Math.PI / 2), // ブレーキのリング
      bakedGeo(new THREE.CylinderGeometry(0.040, 0.040, 0.016, 10), 0, 0.015, -0.63, Math.PI / 2), //   "
      bakedGeo(new THREE.BoxGeometry(0.05, 0.14, 0.065), 0, -0.115, 0.10, 0.28),   // グリップ (後ろに傾ける)
      bakedGeo(new THREE.BoxGeometry(0.06, 0.09, 0.16), 0, -0.02, 0.27),           // ストック
      bakedGeo(new THREE.BoxGeometry(0.012, 0.05, 0.014), 0, 0.078, -0.55),        // フロントサイトの柱
      bakedGeo(new THREE.BoxGeometry(0.006, 0.04, 0.012), -0.016, 0.075, -0.55),   //   翼 (左)
      bakedGeo(new THREE.BoxGeometry(0.006, 0.04, 0.012), 0.016, 0.075, -0.55),    //   翼 (右)
      bakedGeo(new THREE.BoxGeometry(0.05, 0.028, 0.02), 0, 0.076, 0.02),          // リアサイトの帯
      bakedGeo(new THREE.BoxGeometry(0.014, 0.02, 0.02), -0.017, 0.086, 0.02),     //   切り欠きの壁 (左)
      bakedGeo(new THREE.BoxGeometry(0.014, 0.02, 0.02), 0.017, 0.086, 0.02),      //   切り欠きの壁 (右)
      bakedGeo(new THREE.BoxGeometry(0.010, 0.035, 0.010), 0, -0.07, 0.052, 0.3),  // 引き金
      bakedGeo(new THREE.BoxGeometry(0.012, 0.008, 0.09), 0, -0.096, 0.045),       // 触れ金の床
      bakedGeo(new THREE.BoxGeometry(0.012, 0.045, 0.008), 0, -0.076, 0.005),      // 触れ金の前壁
    ]);
    g.add(new THREE.Mesh(darkGeo, matDark));
    // 弾倉 (回 51: 別 mesh に分離)。geometry は弾倉の中心を原点に焼き、
    // mesh の position/rotation で base 姿勢を持たせる (リロードの "抜けて入る" の
    // 回転軸を弾倉自身にできるため)。底のプレートは少し出っ張らして "入る" を読ませる。
    const magGeo = mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.055, 0.13, 0.075), 0, 0, 0),
      bakedGeo(new THREE.BoxGeometry(0.062, 0.02, 0.082), 0, -0.065, 0),
    ]);
    const mag = new THREE.Mesh(magGeo, matDark);
    const magBase = new THREE.Vector3(0, -0.11, -0.055);
    const magBaseRot = 0.12; // 従来どおり少し前傾
    mag.position.copy(magBase);
    mag.rotation.x = magBaseRot;
    g.add(mag);
    // 橙のアクセント (発光。帯はレシーバーより少し太くして両側から読ませる)
    const accentGeo = mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.09, 0.016, 0.22), 0, 0.048, -0.04),
      bakedGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 10), 0, 0.015, -0.285, Math.PI / 2),
    ]);
    g.add(new THREE.Mesh(accentGeo, matAccent));
    // 砂色の縁 (回 81): 空弾口のふたの枠 (右側) + ハンドガードの側板 2 + butt パッドの帯。
    //   どの面も 本体の面と 同一路面上に ない (埋め込みは 0.5〜3mm) ので z-fighting しない。
    const trimGeo = mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.012, 0.056, 0.13), 0.050, 0.010, -0.08),   // 空弾口のふたの枠 (右側)
      //   側板の 前縁 (z -0.22) は レシーバーの 前 (z -0.20) と 同一路面上に
      //   ない (z-fighting 防止)。Handguard (-0.42..-0.18) の 上には 収まる。
      bakedGeo(new THREE.BoxGeometry(0.008, 0.05, 0.18), -0.041, 0.012, -0.31),   // ハンドガードの側板 (左)
      bakedGeo(new THREE.BoxGeometry(0.008, 0.05, 0.18), 0.041, 0.012, -0.31),    // ハンドガードの側板 (右)
      bakedGeo(new THREE.BoxGeometry(0.05, 0.06, 0.008), 0, -0.02, 0.371),        // butt パッドの帯
    ]);
    g.add(new THREE.Mesh(trimGeo, matTrim));

    g.traverse(o => { if (o.isMesh){ o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });

    // 銃口 (光と火花の位置): マズルの先
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.015, -0.68);
    g.add(muzzle);

    // 銃口の光 (一瞬)
    const muzzleLight = new THREE.PointLight(tone('orange', 1.1, 1.12), 0, 6, 2);
    muzzleLight.position.copy(muzzle.position);
    g.add(muzzleLight);
    // 銃口の光の面 (回 8 → 9): PointLight だけでは "照らす" だけで bloom 阈値を超えない。
    // additiv の面を橙 × 3.0 (linear 輝度 ~1.39 > 0.82) で一瞬見せて bloom させる。
    // 回 9: 四角の面を星型のテクスチャ (flashTexture) に変え、0.06s でフェードアウト。
    // "ポン" と付くのではなく "一瞬の閃光" として読ませるため。
    const muzzleFlash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      new THREE.MeshBasicMaterial({
        map: flashTexture(),
        color: glowColor('orange', 3.0), transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }));
    muzzleFlash.position.copy(muzzle.position);
    muzzleFlash.visible = false;
    muzzleFlash.frustumCulled = false; // この mesh は traverse の後に加えられたので、ここで直接切る
    g.add(muzzleFlash);
    // 回 26: 閃光の "核" (外側の星より小さく・明るく・速く消える 2 枚目の面)。
    // 面は従来と同じ写法 (additiv + depthWrite なし + frustumCulled=false)。
    // peak 輝度: glowColor('orange', 3.6) × opacity 0.9 → bloom 閾値 0.82 を超える。
    const muzzleCore = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.2),
      new THREE.MeshBasicMaterial({
        map: flashTexture(),
        color: glowColor('orange', 3.6), transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }));
    muzzleCore.position.copy(muzzle.position);
    muzzleCore.visible = false;
    muzzleCore.frustumCulled = false;
    g.add(muzzleCore);

  return {
    group: g, mag, magBase, magBaseRot,
    muzzle, muzzleLight, muzzleFlash, muzzleCore,
    trimMat: matTrim, accentMat: matAccent,
  };
}
