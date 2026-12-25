// 舞台: 雲海の上の浮き島ベルトウェイ。空・雲・浮石・光。
import * as THREE from 'three';
import { PAL, D, mix, shade } from './palette.js';
import { makeSkyTexture, makeCloudTexture, makeGlowTexture, makeRockTexture,
  makeCloudSeaTexture, makeAbyssTexture, makeSilhouetteTexture } from './textures.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

export const CLOUD_Y = -16;   // 雲の海の上
export const KILL_Y = -13;    // これより下は落ちた

// I22 2周目: RoomEnvironment を 黄昏の 色に 染める (PMREM の 前 に 呼ぶ)。
//   RoomEnvironment は 中性の 白い 部屋 — 回 25 が 指摘した「黄昏の 紫/桃の 空と
//   色が 合わない」の 回答。 geometry・光盤の 位置・辉度 (emissiveIntensity) は
//   RoomEnvironment のまま (ART「RoomEnvironment と PMREM」の 決まりを 壊さない)
//   ので、変えるのは 色だけ:
//     光盤 (Lambert の emissive) = 高さの 勾配 —
//       上 (y>=17) きんいろ (D.sun・太陽の 方) /
//       中 (12<=y<17) すみれ×すないろ (空) /
//       下 (y<12) さんご×すないろ (地平の 灯り)。
//       空の グラデーション (上 すみれ → 地平 さんご/きんいろ) と 同じ 並び。
//     部屋の 壁 (BackSide) = すみれ×すないろ を 暗く (黄昏の 室内)。
//     箱 (前面の Standard) = こんまつ×すみれ (暗い 形 → 映り込みの コントラスト)。
//     PointLight = D.sun (暖かい 主光)。
//   色は 全部 palette.js の mix/shade からの 派生 (hex リテラルなし —
//   test-palette-usage の 番人の 外に 出ない)。 test-envtint が 染色を 検査する。
export function tintRoomEnvironment(env) {
  const wallCol = shade(mix(PAL.violet, PAL.sand, 0.45), -0.08);
  const boxCol = mix(PAL.pine, PAL.violet, 0.45);
  const panelCol = (y) => (
    y >= 17 ? D.sun
    : y >= 12 ? mix(PAL.violet, PAL.sand, 0.30)
    : mix(PAL.coral, PAL.sand, 0.40)
  );
  env.traverse((o) => {
    if (o.isPointLight) { o.color.set(D.sun); return; }
    if (!o.isMesh) return;
    const m = o.material;
    if (m.isMeshLambertMaterial) m.emissive.set(panelCol(o.position.y));
    else if (m.side === THREE.BackSide) m.color.set(wallCol);
    else m.color.set(boxCol);
  });
}

// I06 3周目: 背景の mesh たち (空・雲・海面・霧・奈落・シルエット・光の粒・浮石)
//   を 作り出す。光・太陽の光盤・PMREM は buildStage のまま。
//   test-drawcalls が この 関数を 直接 呼んで 実物と 同じ draw call を 数える —
//   番人の 手書き 複製が 実物と 乖離する のを 防ぐ (回 92: 番人 61 に対し
//   点検 76 だった — 背景の plane 6 枚と 印が 数えられていなかった)。
export function buildStageBackground(scene) {
  const skyGeo = new THREE.SphereGeometry(420, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({
    map: makeSkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.name = 'sky';
  scene.add(sky);

  // 雲の海: 半透明の plane が 2 枚 (ゆっくり流れる)
  const cloudTex = makeCloudTexture();
  cloudTex.repeat.set(3, 3);
  const cloudTex2 = makeCloudTexture();
  cloudTex2.repeat.set(2, 2);
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex, transparent: true, opacity: 0.9, depthWrite: false, fog: false,
    side: THREE.DoubleSide,
  });
  const cloudMat2 = new THREE.MeshBasicMaterial({
    map: cloudTex2, transparent: true, opacity: 0.7, depthWrite: false, fog: false,
    side: THREE.DoubleSide,
  });
  const cloud1 = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), cloudMat);
  cloud1.rotation.x = -Math.PI / 2;
  cloud1.position.y = CLOUD_Y;
  const cloud2 = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), cloudMat2);
  cloud2.rotation.x = -Math.PI / 2;
  cloud2.position.y = CLOUD_Y - 6;
  scene.add(cloud1, cloud2);

  // 回 69 (I23 2周目): 下の 落ちる所 を 3 層の 谷にする (見て分かる奈落)。
  //   海面 (y=CLOUD_Y-1.5): 半透明の 地つき plane — 雲の海が 「面」として 読める。
  //     半透明のまま なので 下の 奈落が すきまから のぞける (深さ)。
  //   霧の層 (y=-40): 海面と 奈落の 底の 間を ゆっくり 流れる 薄い 雲の plane。
  //   奈落の 底 (y=-70): 中心が 暗く → 外が 霧に 溶ける 放射。fog 有効 なので
  //     遠縁は 地平の 霧と 繋がる → 「底の ない 霧の谷」。
  //   見おろしたとき: 雲の plane (上) → 海面 → 霧の層 → 暗い 底 の 4 層。
  const seaTex = makeCloudSeaTexture();
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400),
    new THREE.MeshBasicMaterial({
      map: seaTex, transparent: true, opacity: 0.95, depthWrite: false,
      side: THREE.DoubleSide,
    }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = CLOUD_Y - 1.5;
  sea.name = 'sea';
  const mistTex = makeCloudTexture();
  mistTex.repeat.set(2, 2);
  const mist = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1600),
    new THREE.MeshBasicMaterial({
      map: mistTex, transparent: true, opacity: 0.5, depthWrite: false,
      side: THREE.DoubleSide,
    }));
  mist.rotation.x = -Math.PI / 2;
  mist.position.y = -40;
  mist.name = 'mist';
  const abyss = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1600),
    new THREE.MeshBasicMaterial({ map: makeAbyssTexture() }));
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.y = -70;
  abyss.name = 'abyss';
  scene.add(sea, mist, abyss);

  // 回 69 (I23 2周目): 遠景の シルエットを 2 層 (霧に 溶ける)。
  //   層 A (140-210 m): 浮島 の 尖塔 (下を 向く cone + 平らな 上ぶた)。
  //     さらに 「谷の 尖塔」 6 本 (頂が 霧の谷から のぞく・100-180 m) を 足して
  //     見おろしたときも 谷に 形が あるように。
  //   層 B (230-310 m): 広くて 低い 遠い 島 — fog 61-96% で かすかな 幽霊。
  //   色は pine×fog の 混ぜ (fog 有効 → 距離で 自然に 溶ける)。
  //   merge の 契約 (回 28): cone と cylinder は 全部 indexed → 揃っている。
  //   null ガードも 同じ (merge 失敗で ゲームを 止めない)。
  const rngS = mulberry32(777001);
  const silGeosA = [];
  const silGeosB = [];
  const spire = (list, x, z, yTop, r, h) => {
    const capH = Math.max(1.2, r * 0.35);
    const cone = new THREE.ConeGeometry(r, h, 7);
    cone.rotateX(Math.PI);            // 頂を 下へ
    const cap = new THREE.CylinderGeometry(r * 0.82, r, capH, 7);
    cap.translate(0, h / 2 + capH / 2, 0);
    const yBase = yTop - h / 2 - capH;
    cone.translate(x, yBase, z);
    cap.translate(x, yBase, z);
    list.push(cone, cap);
  };
  for (let i = 0; i < 12; i++) {
    const ang = rngS() * Math.PI * 2;
    const dist = 140 + rngS() * 70;
    spire(silGeosA, Math.cos(ang) * dist, Math.sin(ang) * dist - 80,
      -5 + rngS() * 13, 6 + rngS() * 8, 25 + rngS() * 30);
  }
  for (let i = 0; i < 6; i++) {   // 谷の 尖塔 (霧の谷から 頂が のぞく)
    const ang = rngS() * Math.PI * 2;
    const dist = 100 + rngS() * 80;
    spire(silGeosA, Math.cos(ang) * dist, Math.sin(ang) * dist - 80,
      -25 + rngS() * 15, 5 + rngS() * 7, 20 + rngS() * 25);
  }
  for (let i = 0; i < 10; i++) {
    const ang = rngS() * Math.PI * 2;
    const dist = 230 + rngS() * 80;
    spire(silGeosB, Math.cos(ang) * dist, Math.sin(ang) * dist - 80,
      -10 + rngS() * 14, 14 + rngS() * 16, 30 + rngS() * 40);
  }
  const mkSil = (geos, fogMix, name) => {
    const geo = BufferGeometryUtils.mergeGeometries(geos);
    geos.forEach((q) => q.dispose());
    if (!geo) { console.warn('stage: ' + name + ' merge failed — skipping'); return null; }
    // 回 91 (I05 3周目): 一色の 切り抜き から 縦の 勾配 + 層 + 遠くの 灯り の 模様 へ。
    //   cone/cylinder の uv (v 下0→上1) に 合わせて 描いた 模様を 載せる。
    //   色は 白 (模様が もつ) — fog は 有効のまま なので 距離で 自然に 溶ける。
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: makeSilhouetteTexture(fogMix), fog: true,
    }));
    mesh.name = name;
    scene.add(mesh);
    return mesh;
  };
  const silA = mkSil(silGeosA, 0.30, 'silhouettes-near');
  const silB = mkSil(silGeosB, 0.62, 'silhouettes-far');

  // 回 69 (I23 2周目): 雲の海から のぼる 光の粒 (奈落が 「生きている」ことと
  //   「下」の 位置を 伝える)。加算合成・fog 無効・frustumCulled=false
  //   (粒が boxed の 中で 往復するため bounding では 誤って 消える — 回 27 の 教訓)。
  const MOTES = 110;
  const motePos = new Float32Array(MOTES * 3);
  const moteSeed = [];
  const rngM = mulberry32(424242);
  for (let i = 0; i < MOTES; i++) {
    moteSeed.push({
      x: -80 + rngM() * 160, z: -200 + rngM() * 240,
      y: CLOUD_Y - 2 + rngM() * 18,
      speed: 0.5 + rngM() * 0.9, phase: rngM() * Math.PI * 2,
    });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
    map: makeGlowTexture(), color: new THREE.Color(mix(PAL.gold, PAL.sand, 0.35)),
    size: 1.5, sizeAttenuation: true, transparent: true, opacity: 0.75,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  motes.name = 'motes';
  motes.frustumCulled = false;
  scene.add(motes);

  // 遠景の浮石 (松青色・merge して 1 draw call)
  const rockGeos = [];
  const rng = mulberry32(20261212);
  for (let i = 0; i < 26; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 90 + rng() * 220;
    const s = 4 + rng() * 14;
    const geo = new THREE.IcosahedronGeometry(s, 1);
    // 下にとがった感じ
    const pos = geo.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const y = pos.getY(v);
      if (y < 0) pos.setY(v, y * (1.6 + rng() * 0.8));
      pos.setX(v, pos.getX(v) * (0.8 + rng() * 0.4));
    }
    geo.computeVertexNormals();
    geo.translate(
      Math.cos(ang) * dist,
      -6 + rng() * 30 - (dist > 200 ? 8 : 0),
      Math.sin(ang) * dist - 80
    );
    rockGeos.push(geo);
  }
  // I27 の 教訓: mergeGeometries は 失敗すると null を 返す。
  // null を new Mesh に 渡すと updateMorphTargets で TypeError が 出て
  // モジュール評価が 止まる (fps 0・ゲームが 始まらない) ので、
  // 結果を 必ず 確認してから Mesh に 渡す。失敗時は 浮石を 省いて
  // ゲームを 動かし続ける (console.warn だけ — error ではない)。
  const rockGeo = BufferGeometryUtils.mergeGeometries(rockGeos);
  if (!rockGeo) console.warn('stage: rocks merge failed — skipping rocks');
  const rocks = rockGeo ? new THREE.Mesh(
    rockGeo,
    // 岩の模様 (canvas) + 完全な非金属 (ざらつき 1.0)。色は模様側がもつので白。
    new THREE.MeshStandardMaterial({
      map: makeRockTexture(), color: 0xffffff, roughness: 1.0, metalness: 0.0, flatShading: true,
      envMapIntensity: 0.2,   // I22: 岩は 完全な 非金属 — 映り込みは ほぼ 置かない
    })
  ) : null;
  if (rocks) {
    rocks.name = 'rocks';
    scene.add(rocks);
  }

  return {
    sky, cloud1, cloud2, sea, mist, abyss, silA, silB, motes, rocks,
    // I06 2周目: GTAO の G-buffer から 除外する 舞台の mesh (光盤は buildStage が 足す)。
    //   merge 失敗で rocks / silA / silB が null の 事が あるので filter。
    bg: [sky, cloud1, cloud2, mist, sea, abyss, rocks, silA, silB, motes].filter(Boolean),
    // update (雲を 流す・光の粒) が 使う texture と 状態
    cloudTex, cloudTex2, seaTex, mistTex, moteGeo, motePos, moteSeed, MOTES,
  };
}

export function buildStage(scene, renderer) {
  // 霧と空
  // 回 47 (I02 2周目): near 50→85・far 240→320。旧値だとコース奥 (150 m 付近)
  // で 霧 53% かかって 道が 霞んで 見えた (点検写真の 白一色)。ART の
  // 「遠くが 空の 色に 溶ける」は 保つ (空の 地平帯の 色 = D.fog のまま) が、
  // 手前〜中距離の 輪郭を 戻す。浮石 (90-310 m) は 引き続き 溶ける。
  scene.fog = new THREE.Fog(D.fog, 85, 320);
  // I06 3周目: 背景の mesh は buildStageBackground が 作る (番人が 数えるのと同じ 関数)。
  const bg = buildStageBackground(scene);

  // 光: 半球光 (空 すみれ / 地 すないろ) + 平行光 (黄昏・影)
  // 影を追跡カメラから見える方向へ (左前 -x/-z へ落ちる)。半球光は弱めて影のコントラストを出す。
  // 回 32 の 白飛び 見直し: sun 3.0 → 2.6 (照らされる面が ~13% 下がる)。
  // 回 88 (I02 3周目): 影を 「一段 見える」 黄昏の 陰影 へ —
  //   点検写真 (回 87) の play/start は 明るさ平均 157-160 で 霞んで 影が 読めない。
  //   原因は 地面からの 跳ね返り (半球光の 地色 すないろ = 明るい) と 全面の 白飛び。
  //   - 半球光 0.55 → 0.46 (影が すみれに 沈む 量を 一段 深く)
  //   - 地色 すないろ → shade(sand, -0.16) の 暗い 砂 (道から 跳ねる 光を 抑える)
  //   - 太陽 2.6 → 2.85 (照らされる面は 据え置き〜 slightly 明るく・影と の 差だけ 出る)
  //   全体は exposure 0.80 → 0.77 (main.js) で 一緒に 締める (黄昏の 明るさ へ)。
  const hemiGround = shade(PAL.sand, -0.16);
  const hemi = new THREE.HemisphereLight(PAL.violet, hemiGround, 0.46);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(D.sun, 2.85);
  sun.castShadow = true;
  // 回 47 (I02 2周目): shadow map 2048 → 4096 (ART「2048 以上」の 一段上)。
  // texel 5.4 cm → 2.7 cm で 影の 縁が しまる。PCFSoftShadowMap は radius を
  // 使わない (柔らかさは PCF の サンプル幅が 担う) ので soft は 据え置き。
  // 三角形 29k/500k・draw call 68/300 の 余裕で 影パスの コストは 小さい。
  // 回 78 (I32 2周目・fps を 守る): 影の 範囲 ±55 → ±40 に 詰めた。
  //   帯道は 幅 ~10 m しか なく ±55 (110 m 箱) は 4096² の 大半を 空と 奈落に
  //   使っていた。±40 (80 m 箱) なら texel 2.7 cm → 2.0 cm で 影の 縁が
  //   一段 しまる (見た目は 良くなる だけ)。さらに フラストラム外の 遠景の
  //   柱・門・チェックポイントが 影パスの 描画から 外れるので 影パスの
  //   draw call も 減る。camera は 走者の 後ろ上から 見おろすので 手前〜40 m
  //   (fog 85 より 手前) の 影が 画面に 写る 範囲は しっかり 覆う。
  //   mapSize 4096 は 据え置き (ART の 一段上を 戻さない — 点検の fps 60 /
  //   三角形 30k / draw call 74 の 余裕で 影パスは 払える)。
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.camera.left = -40;
  sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 40;
  sun.shadow.camera.bottom = -40;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 240;
  // vendor の WebGLShadowMap は shadow map を (再)確保したコマに しか
  // camera.updateProjectionMatrix() を 呼ばない (three.module.js の
  // `if (shadow.map === null || typeChanged)`)。範囲を 後から 変えることを
  // 想定して 明示する (初回でも 無害 — 同じ値で 作り直すだけ)。
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  // 回 88 (I02 3周目): normalBias — 八面体の 走り手 や 丸い 棒の ような
  //   曲面/低ポリ で shadow acne と peter-panning の 境目を 締める
  //   (法線 方向に だけ サンプルを 押し、影の 付きは 変えない)。
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  // 光の方向 (影の落ちる向きと揃える)。太陽の光盤もこの向きに置く。
  const SUN_DIR = new THREE.Vector3(36, 42, 58).normalize();

  // 空にうかべる太陽の光盤 (黄昏の位置)。加算合成でやわらかく光る。
  // 色を 1.5 倍 (I07) にして bloom 阈値 0.85 を超える輝度 (~1.0) に — 光源として光る。
  // 回 32: opacity 0.9 → 0.75 (加算で 空の 地平帯を 白く 押し上げる 量を 抑える。
  // 中心の 輝度は 据え置きなので bloom は 拾い続ける)。
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture(), color: new THREE.Color(D.sunDisc).multiplyScalar(1.5),
    transparent: true, opacity: 0.75,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  sunDisc.scale.set(140, 140, 1);
  // I38: GTAO の G-buffer (法線/深度の 再描画) から 除外する。
  // overrideMaterial は allowOverride:true の material に しか 適用されない
  // (vendor three.module.js の renderObjects) ので、false に すると
  // 光盤は 自分の material (加算合成・depthWrite:false) で 描かれる →
  // 深度を 書かない → AO の 対象に ならない (sprite が 平面の クアッドに
  // 化けて 深度を 書く ことを 防ぐ)。main の 描画には 影響なし。
  sunDisc.material.allowOverride = false;
  scene.add(sunDisc);

  // 環境の映り込み (RoomEnvironment + PMREM・I22 で本格運用)
  //   旧 0.25 は低すぎてほぼ無効だった (第 8回のメモ「env が弱いと金属が暗く見える」の正体)。
  //   0.5 まで上げてから、材質ごとの envMapIntensity で 硬い物・光る物 に 映り込みを
  //   寄せる (course.js / runner.js の 値と 一組)。拡散光は 半球光が 主に 担うので
  //   全体の 明るさは ほぼ 据え置き (映り込みは 鏡面側だけ 强くなる)。
  // I22 2周目: PMREM の前に tintRoomEnvironment で 5色に 染める —
  //   映り込みが 黄昏の 色を 帯びる (回 25 の「中性の白は 空と合わない」への 回答)。
  //   壁の 明度が 下がるので environmentIntensity は 据え置き (0.5) のまま —
  //   全体が 暗く見えるなら 0.55 が 次の 調整枠 (NOTES 回 68)。
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  tintRoomEnvironment(roomEnv);
  const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();
  roomEnv.dispose();   // I14: 使わなくなった環境シーンの geometry・材質を解放 (vendor の API)

  return {
    sun,
    // I06 2周目: GTAO の G-buffer から 除外する 舞台の mesh たち。
    //   空・雲・浮石・光盤 は AO に 寄与しない (空は 内側から 見ると 面が 表で 描かれず
    //   実質 空振り・雲と 浮石は 车道から 遠すぎる (AO 半径 0.5 m)・光盤は depth を 書かない)。
    //   main.js が gtao.render を 包んで 描画の 間だけ 隠し draw call を 削る (look 不変)。
    //   rocks は merge 失敗で null の 事が ある ので 除いて おく (bg.bg 側で filter 済み)。
    bg: [...bg.bg, sunDisc],
    // I14 後片付け: 舞台が所有する geometry・材質・模様・影マップ・環境反射を解放する。
    // 現在の設計では 舞台は 起動時 1 回だけ作り ラウンドまたぎで 使い回すので
    // 通常は 呼ばない。将来 舞台を 作り直すと き の 破棄経路。
    dispose() {
      if (this._disposed) return;
      this._disposed = true;
      for (const m of bg.bg) {          // filter 済みなので null は 無い
        m.geometry.dispose();
        if (m.material.map) m.material.map.dispose();
        m.material.dispose();
      }
      sunDisc.material.dispose();   // 光盤の texture は 共有 (下記で 1 回だけ解放)
      sunDisc.material.map.dispose();
      for (const o of [...bg.bg, sunDisc, hemi, sun, sun.target]) {
        if (o) scene.remove(o);
      }
      if (scene.environment === envTex) scene.environment = null;
      envTex.dispose();
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    },
    update(dt, t, focus) {
      // 雲を流す
      bg.cloudTex.offset.x = t * 0.004;
      bg.cloudTex.offset.y = t * 0.002;
      bg.cloudTex2.offset.x = -t * 0.003;
      // 回 69: 海面と 霧の層も ゆっくり 流す (谷が 静止画で ない)
      bg.seaTex.offset.x = t * 0.0015;
      bg.mistTex.offset.x = -t * 0.002;
      // 光の粒は 海面から のぼり、上まで 行ったら 下へ 戻る
      for (let i = 0; i < bg.MOTES; i++) {
        const s = bg.moteSeed[i];
        s.y += s.speed * dt;
        if (s.y > CLOUD_Y + 16) s.y = CLOUD_Y - 2;
        bg.motePos[i * 3] = s.x + Math.sin(t * 0.3 + s.phase) * 0.6;
        bg.motePos[i * 3 + 1] = s.y;
        bg.motePos[i * 3 + 2] = s.z;
      }
      bg.moteGeo.attributes.position.needsUpdate = true;
      // 影の中心を focus (プレイヤー付近) に追従。太陽は右後ろ上から → 影は走者の左前へ。
      sun.position.copy(focus).addScaledVector(SUN_DIR, 110);
      sun.target.position.set(focus.x - 6, focus.y, focus.z - 14);
      sun.target.updateMatrixWorld();
      // 光盤は focus の遠い方 (空の方向) に置く
      sunDisc.position.copy(focus).addScaledVector(SUN_DIR, 380);
    },
  };
}

// 決定論的乱数 (毎回同じ浮石)
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}