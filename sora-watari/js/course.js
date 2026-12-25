// 3 つのコースと障害物 (回る棒・動く床・落ちる床・押し出す壁)。
// コースは -z 方向に延びる。床は AABB、当たりは自分で計算する。
//
// 床のきまり (main.js の物理とあわせる):
//   - 歩ける継ぎ目: 隙間 0.5 m 以下 (または重なり)
//   - とびこえる隙間: 2.0 m 以上 (ジャンプ距離 約 4.5 m)
//   - 階段は 0.3 m 刻みの連続箱 (step-up 物理でぼりる)
import * as THREE from 'three';
import { PAL } from './palette.js';
import {
  makeFloorTexture, makeFloorRoughTexture, makeWearRoughTexture, makeHazardTexture, makeWallTexture,
  makeTileTexture, makeMovingTexture, makeBannerTexture, makeSignTexture, makeSignForkTexture,
  makeFlagTexture,
} from './textures.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const ROAD_H = 0.7;          // 道の厚み
const WALL_H = 1.8;          // 押し出す壁の高さ
const WALL_T = 0.5;          // 壁の厚み
const WALL_BAND_SEG = 3;     // I20 2周目: 警告バンドを 壁ごとに 分ける 数 (sweep 用)
const BAR_Y = 0.55;          // 回る棒の高さ (床の上)

// ---------------------------------------------------------------- helpers

function boxGeo(w, h, d, uvx = 1, uvy = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uvx, uv.getY(i) * uvy);
  }
  return g;
}

// InstancedMesh 用の単位 geometry (大きさは instance の scale で变える)
function uvScale(g, x, y) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * x, uv.getY(i) * y);
  return g;
}
function unitBarGeo() { return uvScale(new THREE.BoxGeometry(1, 0.32, 0.32), 2, 1); }
function unitWallGeo() { return new THREE.BoxGeometry(WALL_T, WALL_H, 1.6); }
// I20 3周目: housing の 口の 警告枠 (mouthGlow) — 3 辺の枠 (上 + 両脇)。
//   口は 2.2 (z) × 2.4 (y) (housing の 手前面・中心 y = roadY + 0.9)。
//   枠は 口の 手前 (道側) x = side*(halfW+0.36) に 置き、壁の y/z 足場と
//   重ならない (両脇 |z|≥1.10 vs 壁 |z|≤0.80・上辺 y≥roadY+2.16 vs 壁頭 roadY+1.8)。
//   壁は e=0 で 口の 中 (housing の 中) に 隠れて いて、出るときは 枠の 内を
//   通って 出る — 「どこの 口から 出るか」が 光の 枠で 読める。
function unitMouthGeo() {
  const parts = [];
  const top = new THREE.BoxGeometry(0.1, 0.14, 2.5);
  top.translate(0, 1.3, 0);
  parts.push(top);
  for (const s of [-1, 1]) {
    const bar = new THREE.BoxGeometry(0.1, 2.6, 0.14);
    bar.translate(0, 0, s * 1.17);
    parts.push(bar);
  }
  const g = BufferGeometryUtils.mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;   // null の 可能性 → finish 側で ガード
}
function unitMoverGeo() { return uvScale(new THREE.BoxGeometry(1, ROAD_H, 1), 1, 0.9); }
function unitTileGeo() { return new THREE.BoxGeometry(1, 0.4, 1); }

// I10: 落ちる床の instance ごとの色 (instanceColor は texture に掛け算される)。
//   idle = 白 (模様そのまま) / shake = さんごいろ (警告色) へ寄せる + 明滅 /
//   fall = さんごいろ / return = すみれ色の閃 (2.2 倍) が白へ溶ける
const TILE_WHITE = new THREE.Color(1, 1, 1);
const TILE_WARN = new THREE.Color(PAL.coral);
const TILE_BACK = new THREE.Color(PAL.violet).multiplyScalar(2.2);
const _tileC = new THREE.Color();
// I10 3周目: 動く床の instance ごとの色 (速いときに少し明るく・転換点で暗く)
const _moverC = new THREE.Color();

// I20: 押し出す壁の 警告色 (instanceColor は texture に掛け算される)。
//   壁 itself: 警告 = さんごいろの 明滅 / 出ている間 = さんごいろ 一定 / 引込み = 白。
//   道の 警告バンド (wallLightsMesh): 警告 = 明るい さんごいろ 明滅 (bloom が拾う)
//   / 出ている間 = 明るい さんごいろ / 引込み = 暗い さんごいろ (場所の しるし)。
//   さんごいろ の 輝度 (linear) は 約 0.32/単位 なので bloom 阈値 0.85 を 超えるには
//   約 2.7 倍 必要 → 明滅の ピーク 3.4 / 一定 3.0 を 超えさせる。
const WALL_WHITE = new THREE.Color(1, 1, 1);
const WALL_WARN = new THREE.Color(PAL.coral);
const _wallC = new THREE.Color();

// 材質ごとの roughness / metalness (I05) + 環境の映り込み量 envMapIntensity (I22)。
//   scene.environmentIntensity = 0.5 (stage.js) が 全体の下地で、材質ごとの
//   envMapIntensity が 掛け算で 強さを 変える (実効 = 0.5 × envMapIntensity)。
//   硬い物・光る物 に 映り込みを 寄せ、石と 布には ほぼ 置かない:
//   石の道/落ちる床 = ざらつき強め・非金属・映り込み 弱い /
//   障害物の金属 = つやあり・金属多め・映り込み  strong /
//   壁 (回 50) = つやあり・金属多め (棒と 同じ 系統・専用の 模様) /
//   床 (回 50) = roughnessMap で 磨けた 所と 粗い 所を 変える /
//   動く床 = 塗装金属・中 / 構造物 (こんまつ) = 硬い金属・ strong /
//   光る物 = emissive 主体 + 金属映り込み (きんいろ/すみの 縁が 光を 拾う) /
//   垂れ幕 = 布・映り込み なし
// I07 2周目: 光る材質の emissive の 基準値 と 呼吸 (脈動) の 形。
//   基準値 は bloom 阈値 (0.85) より上 の 輝度 を 保つ:
//   きんいろ 2.6 → 輝度 1.57 / すみれ 6.5 → 0.97 (すみれは青寄りなので
//   輝度重みが 小さい ため intensity を 高くする)。
//   呼吸の 谷 (×(1-amp)) も 阈値より上 に 残す のが 条件 — 光が 「消える」
//   瞬間が 作れて しまわない ため: きんいろ ×0.92 → 1.44 /
//   すみれ ×0.92 → 0.90。main.js の updateGlowPulse が これを 使い、
//   test-post が 谷の 輝度 を 機械で 検査する。
export const GLOW_GOLD = 2.6;
export const GLOW_VIOLET = 6.5;
export const GLOW_PULSE = { amp: 0.08, hz: 2.2 };

function makeMaterials() {
  const floorTex = makeFloorTexture();
  const floorRoughTex = makeFloorRoughTexture();
  // 回 91: 摩耗の roughness は hazard と wall で 別々の 1 枚ずつ。
  //   共有に すると disposeCourseMaterials が 同じ texture を 2 回 解放して
  //   「二重解放」の 番人 (test-dispose) に 掛かる。模様は 乱数なので
  //   2 枚で 違う 摩耗 — 障害物ごとに 履歴が 違う ので むしろ 良い。
  const wearTexH = makeWearRoughTexture();
  const wearTexW = makeWearRoughTexture();
  const hazardTex = makeHazardTexture();
  const wallTex = makeWallTexture();
  const tileTex = makeTileTexture();
  const movingTex = makeMovingTexture();
  return {
    // 回 50 (I05 2周目): 床に roughnessMap を 載せた。走られて 磨けた 真ん中が
    // 滑らか (roughness 0.93 x map ~0.6)、継ぎ目と 石のふちは 粗い (x 1.0)。
    // 太陽の 照り返しが 場所ごとに 違う ので 道が 「通られた 道」に 読める。
    road: new THREE.MeshStandardMaterial({
      map: floorTex, roughnessMap: floorRoughTex,
      roughness: 0.93, metalness: 0.02, envMapIntensity: 0.3,
    }),
    // 回 91 (I05 3周目): 摩耗の roughnessMap を 載せた。縞の 塗装が 擦れて
    //   滑らかな 所と、こすり/欠けの 粗い 所が 面で 違う — 「制造された 金属」が 読める。
    hazard: new THREE.MeshStandardMaterial({ map: hazardTex, roughnessMap: wearTexH, roughness: 0.32, metalness: 0.55, envMapIntensity: 1.7 }),
    // 回 50: 押し出す壁は 専用の 模様 (1:1・枠と 大きい 危ない印) と 材質。
    // wallsMesh は 元から 別の InstancedMesh なので draw call は 増えない。
    wall: new THREE.MeshStandardMaterial({ map: wallTex, roughnessMap: wearTexW, roughness: 0.36, metalness: 0.5, envMapIntensity: 1.5 }),
    tile: new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.8, metalness: 0.03, envMapIntensity: 0.3 }),
    moving: new THREE.MeshStandardMaterial({ map: movingTex, roughness: 0.46, metalness: 0.3, envMapIntensity: 1.1 }),
    pine: new THREE.MeshStandardMaterial({ color: PAL.pine, roughness: 0.46, metalness: 0.4, envMapIntensity: 1.5 }),
    // I04 3周目: 危ない所の 手前しるし (warnBand) の 材質 — さんごいろ のまま。
    //   emissive を 持たない (危ないのは「光る物」では ない — 輝度は bloom 阈値
    //   0.85 より 下にある ので 後光が かからない)。床の 縁の 線 (gold) と
    //   役割が 違う: 縁 = 道の しるし (光る) / 手前しるし = 危ない (光らない)。
    warn: new THREE.MeshStandardMaterial({ color: PAL.coral, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.5 }),
    // 光る物 (I07): emissive を bloom 阈値 (0.85) より上に上げる。
    //   きんいろ 2.6 → 輝度 1.57 / すみれ 6.5 → 輝度 0.98
    //   (すみれは青寄りで輝度重みが小さいので intensity を高くする)
    // I22: 金属度 が高いので envMapIntensity も 強め — emissive の 上に
    //   環境の 鏡面が 乗って 「光る金属」の 質感になる (辉度は 変えない)。
    // I22 2周目: roughness を 一段 締めて 鏡を 研ぎ、envMapIntensity を 上げる
    //   (染色された env = 黄昏の 色の 映り込みが 乗る。辉度は 据え置きなので
    //   bloom 阈値 0.85 の 設計 (I07) は 無変更)。
    gold: new THREE.MeshStandardMaterial({
      color: PAL.gold, emissive: PAL.gold, emissiveIntensity: GLOW_GOLD, roughness: 0.2, metalness: 0.8,
      envMapIntensity: 2.0,
    }),
    violet: new THREE.MeshStandardMaterial({
      color: PAL.violet, emissive: PAL.violet, emissiveIntensity: GLOW_VIOLET, roughness: 0.24, metalness: 0.6,
      envMapIntensity: 2.0,
    }),
    banner: new THREE.MeshStandardMaterial({ map: makeBannerTexture(), roughness: 0.9, metalness: 0.0, envMapIntensity: 0.15, side: THREE.DoubleSide }),
    // I29: 看板 (木の板・模様は makeSignTexture) と 旗 (布・makeFlagTexture)。
    //   3 コースで共有 → disposeCourseMaterials が まとめて解放する。
    //   見かけの draw call は +2 (sign/flag の merge 先 1 つずつ・
    //   表示は 1 コースずつ なので 合計 +2)。
    sign: new THREE.MeshStandardMaterial({ map: makeSignTexture(), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 }),
    // I29 2周目: 分かれ道の看板 (左右の矢印)。模様だけが違うので材質は別・
    //   merge 先も 1 つ → 表示コースで draw call +1。
    signFork: new THREE.MeshStandardMaterial({ map: makeSignForkTexture(), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 }),
    flag: new THREE.MeshStandardMaterial({ map: makeFlagTexture(), roughness: 0.9, metalness: 0.0, envMapIntensity: 0.15, side: THREE.DoubleSide }),
  };
}

// ---------------------------------------------------------------- course

class Course {
  constructor(index, name, mats, opts = {}) {
    this.index = index;
    this.name = name;
    this.mats = mats;
    // 回 70: 掃引の残像 (trail) は 既定で OFF。回 53 の 外からの 知らせ:
    //   「回る棒の軌跡 (加算合成のリング) を隠すと headless の写真に 3Dが
    //    戻る」 — 回 53 から 写真が 全部 松青の 地のまま だった のと 一致する。
    //    仕組みは 突き止められていない (renderer.info は 全パイプラインが
    //    回っている 数を出す) ので、唯一の 証拠に基づく 一手として
    //    既定で 消し、code path は opts.trail で 残す (test-course が 両方tested)。
    //    main.js の context-lost 診断と 合わせて 次回の 点検で 原因を 確定させる。
    this.trailEnabled = !!opts.trail;
    this.group = new THREE.Group();
    this.group.name = 'course' + index;
    this.platforms = [];     // 当たり (AABB)
    this.obstacles = [];     // spinBar / pushWall
    this.checkpoints = [];   // {x,y,z}
    this.routes = [];        // [[{x,y,z},...], ...] ボットの道順
    this.gaps = [];          // {z, x0, x1} とびの縁 (z = 跳び出す床の縁)
    this.staticGeos = [];    // merge する静的な床
    this.decor = { pine: [], gold: [], violet: [], banner: [], sign: [], signFork: [], flag: [], warn: [] }; // 静的な装飾 (材質ごとに merge)
    this.bars = [];          // 回る棒 (InstancedMesh でまとめる)
    // 回 102 (★★): カメラが 入って はいけない 縦の筒 (門の柱)。
    //   camera.js の camPushOutCyl / pickCamOrbitRadius が 読む。
    //   物理は 付けない (飾りの 当たり — 走り手は 通れるが カメラは 通らない)。
    this.camBlockers = [];
    this.walls = [];         // 押し出す壁 (同左)
    this.movers = [];        // 動く床 (同左)
    this.tiles = [];         // 落ちる床 (同左)
    this._o3 = new THREE.Object3D();   // 行列計算用 (scene には入れない)
    this.length = 0;
    this.goalZ = 0;
    this.spawn = { x: 0, y: 0, z: -2 };
    this.kinds = [];
    this.time = 0;
  }

  _kind(k) { if (!this.kinds.includes(k)) this.kinds.push(k); }

  // 静的な道 (merge 対象) + 縁の光る線 (I07)
  addRoad(x, zStart, zEnd, w, y = 0) {
    const d = Math.abs(zEnd - zStart);
    const cz = (zStart + zEnd) / 2;
    const geo = boxGeo(w, ROAD_H, d, w / 4, d / 4);
    geo.translate(x, y - ROAD_H / 2, cz);
    this.staticGeos.push(geo);
    // 道の縁の線: きんいろの光る帯 (ART: 「光る物 = 門・輪・道の縁の線」)。
    // 床より 0.035 m だけ出っ張らす (めり込みは 0.025)。gold 材質なので門・光球と
    // 同じ merge 先 → draw call は増えない。段差やギャップ处では道ごとに自然に切れる。
    for (const s of [-1, 1]) {
      const edge = new THREE.BoxGeometry(0.14, 0.06, d);
      edge.translate(x + s * (w / 2 - 0.24), y + 0.005, cz);
      this.decor.gold.push(edge);
    }
    this.platforms.push({
      kind: 'road', x0: x - w / 2, x1: x + w / 2, z0: cz - d / 2, z1: cz + d / 2,
      topY: y, baseTopY: y, mesh: null, move: null, tile: null,
    });
    return y;
  }

  // 階段 (0.3 m ずつの連続箱・step-up 物理でぼりる)
  addStairs(x, zStart, zEnd, w, y0, y1, steps) {
    const len = Math.abs(zEnd - zStart);
    const stepLen = len / steps;
    for (let i = 0; i < steps; i++) {
      const y = y0 + (y1 - y0) * (i / steps);
      const z0 = zStart - i * stepLen;
      const z1 = z0 - stepLen;
      const h = y - y0 + ROAD_H + 0.6;
      const geo = boxGeo(w, h, stepLen + 0.02, w / 4, stepLen / 4);
      geo.translate(x, y - h / 2, (z0 + z1) / 2);
      this.staticGeos.push(geo);
      this.platforms.push({
        kind: 'road', x0: x - w / 2, x1: x + w / 2, z0: z1, z1: z0,
        topY: y, baseTopY: y, mesh: null, move: null, tile: null,
      });
    }
  }

  // 動く床 (InstancedMesh: finish() でまとめる)
  addMoving(x, z, w, d, y, axis, amp, speed, phase) {
    const p = {
      kind: 'moving', x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2,
      topY: y, baseTopY: y, move: null, tile: null,
      baseX: x, baseZ: z, y, w, d,
      move: { axis, amp, speed, phase, off: 0, delta: 0 },
    };
    this.platforms.push(p);
    this.movers.push(p);
    this._kind('movingFloor');
    return p;
  }

  // 落ちる床 (InstancedMesh: finish() でまとめる)
  addTile(x, z, w, d, y) {
    const p = {
      kind: 'tile', x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2,
      topY: y, baseTopY: y, move: null, tile: null,
      baseX: x, baseZ: z, w, d,
      tile: {
        state: 'idle', timer: 0, vy: 0, fallY: 0, rotX: 0, rotZ: 0, jx: 0, jz: 0,
        rs: 1,        // I10: return 中の現れ具合 (0→1)
        _ev: null,    // I10: main.js がconsumeするイベント ('fell' | 'reform' | 'dust')
        // I10 3周目: 落下の姿勢 (床ごとに違う回転の速さ + 少し水平に流れる)
        // と 揺れ中の 欠片の イベント間隔
        sx: 0, sz: 0, vx: 0, vz: 0, _dustT: 0,
      },
    };
    this.platforms.push(p);
    this.tiles.push(p);
    this._kind('fallingTile');
    return p;
  }

  // 回る棒 (柱は静的 → merge、棒は回転するので InstancedMesh)
  // I08: 高さ (opts.height) と 太さ (opts.thick) を 変えられる。
  //   低い棒 (既定 BAR_Y = 0.55) は ジャンプで越えられる。
  //   高い棒 (height 1.7 など、棒の下端が 頭上 1.3 より上) は 走って潜り抜ける
  //   (o.under = true。bot はこれを待たない)。speed の符号で回る向きが変わる。
  // I08 2周目: opts.noPost — 柱を 作らない (二段の棒で 高い棒の 柱を 共用する用)。
  addSpinBar(x, z, y, len, speed, phase = 0, opts = {}) {
    const h = opts.height !== undefined ? opts.height : BAR_Y;
    const thick = opts.thick !== undefined ? opts.thick : 0.32;
    if (!opts.noPost) {
      // 柱: 地面から 棒の下端まで (地面に 0.35 m めり込ませる)
      const postH = h + thick / 2 + 0.35;
      const post = new THREE.CylinderGeometry(0.18, 0.26, postH, 10);
      post.translate(x, y + postH / 2 - 0.35, z);
      this.decor.pine.push(post);
    }
    const o = {
      kind: 'spinBar', x, z, y: y + h, len, speed, phase,
      angle: phase, thick, h,
      under: h - thick / 2 - 0.09 > 1.3,   // 立ったまま (足 0・頭 1.3) なら潜り抜ける高さか
      mark: null,                          // I08 3周目: 'up' (∧ 跳べる) / 'down' (∨ 潜る) / null
    };
    // I08 3周目: 「通れる方向」の演出 — 棒の 手前 (進行方向から 1.7 m) に
    //   きんいろの シェブロンの 印 を 道の上に 敷く。
    //   ∧ (up) = ジャンプで 越えられる 低い棒 / ∨ (down) = 潜り抜ける 高い棒
    //   (跳ばない)。decor.gold に merge されるので draw call は 増えない。
    //   二段の棒 (noPost の 低い棒 + noMark の 高い棒)には 付けない:
    //   「跳ぶ → 潜る」の タイミング 問題で 1 枚の 印は 誤解を うむため。
    if (!opts.noPost && !opts.noMark) {
      o.mark = o.under ? 'down' : 'up';
      this.barMark(x, z + 1.7, y, o.mark === 'up');
    }
    this.obstacles.push(o);
    this.bars.push(o);
    this._kind('spinBar');
  }

  // I08 3周目: 「通れる方向」の しるし — 道の上に 敷く きんいろの シェブロン。
  //   up=true: ∧ (峰が 進行方向 -z を 向き、腕は 後ろ +z へ 開く) = 跳べる。
  //   up=false: ∨ (峰が 後ろ +z、腕は 前 -z へ) = 潜って 通り抜ける (跳ばない)。
  //   床より 0.03 m だけ 出っ張らす (縁の 光る帯と同じ 流儀)。黄金 (光る物)
  //   なので bloom が 拾い、黄昏の 道の上に 読める。
  barMark(x, z, y, up) {
    const L = 0.5, W = 0.14, T = 0.05;
    const parts = [];
    for (const s of [-1, 1]) {
      const g = boxGeo(W, T, L);
      g.translate(0, 0, L / 2);            // 内端を 原点に、+z へ 延ばす
      g.rotateY(s * Math.PI / 4);         // 腕を ±x +z の 後ろへ 開く (∧)
      parts.push(g);
    }
    const geo = BufferGeometryUtils.mergeGeometries(parts);
    for (const g of parts) g.dispose();
    if (!geo) { console.warn('course: barMark merge failed — skipping mark'); return; }
    if (!up) geo.rotateY(Math.PI);        // ∨: 峰が +z、腕は -z へ
    geo.translate(x, y + 0.03, z);
    this.decor.gold.push(geo);
  }

  // 押し出す壁 (housing は静的 → merge、壁は動くので InstancedMesh)
  // I20: 出る前に 光って 知らせる — warnK (警告ウィンドウ 0.75 s) を 立て、
  //   道の 上に 警告バンド (wallLightsMesh) を 明滅させる。
  //   出る 間隔は 壁ごとに ずらす (period/phase を コースの 設計で 混ぜる)。
  addPushWall(z, side, roadY, halfW, reach, period, phase) {
    const housing = boxGeo(1.0, WALL_H + 1.2, 2.2, 1, 1);
    housing.translate(side * (halfW + 0.9), roadY + (WALL_H + 1.2) / 2 - 0.3, z);
    this.decor.pine.push(housing);
    // I20 3周目: 警告ウィンドウの 長さを 壁ごとに 変える (0.66〜0.86 s)。
    //   phase を 黄金比で ハッシュして 使う — 隣り合う 壁の 警告が 同調して
    //   「ピカピカ」に ならなく なる。出る 間隔 (period/phase) は 元から 壁ごとに
    //   ずれているので、それに 警告の 長さも 加わって リズムが 有机になる。
    const wf = ((phase * 0.618033988749895) % 1 + 1) % 1;
    const o = {
      kind: 'pushWall', z, side, roadY, halfW, reach, period, phase,
      warnDur: 0.66 + 0.2 * wf,   // I20 3周目: この壁の 警告ウィンドウ (秒)
      e: 0, prevE: 0,
      warnK: 0,    // I20: 1/2 = 出る直前の 警告ウィンドウ (光って 知らせる)
      warnP: 0,    // I20 2周目: 警告の 進行 0→1 (バンドの sweep が 使う)
      _ws: false,  // I20: 警告音の 一度だけ 鳴らした フラグ (main.js が使う)
      _wt: false,  // I20 3周目: 遅い警告 (warnK 2) 入りの tick 音 フラグ
      _ev: null,   // I20 2周目: 'launch' = 出始めた瞬間 (main.js が 埃+音を consume)
    };
    this.obstacles.push(o);
    this.walls.push(o);
    this._kind('pushWall');
  }

  // チェックポイント (光る輪 + 柱 + 光球) — 全部静的なので材質ごとに merge
  addCheckpoint(x, y, z, w) {
    const ring = new THREE.TorusGeometry(Math.min(2.4, w / 2 - 0.3), 0.07, 8, 40);
    ring.rotateX(Math.PI / 2);
    ring.translate(x, y + 0.06, z);
    this.decor.violet.push(ring);
    for (const s of [-1, 1]) {
      const post = new THREE.CylinderGeometry(0.07, 0.09, 1.6, 8);
      post.translate(x + s * (w / 2 - 0.15), y + 0.8, z);
      this.decor.pine.push(post);
      const orb = new THREE.SphereGeometry(0.14, 10, 8);
      orb.translate(x + s * (w / 2 - 0.15), y + 1.7, z);
      this.decor.gold.push(orb);
    }
    this.checkpoints.push({ x, y, z });
  }

  // 門 (スタート / ゴール) — 静的なので材質ごとに merge
  // I15: ゴール門は 背を 高く (h 8) + 光の柱の ベーコン (梁の上 + 柱の上) を 載せて
  //   遠くから でも ゴールが 分かる形に。ベーコンは きんいろ (emissive 2.6 →
  //   輝度 1.57 > bloom 阈値 0.85) なので bloom が 拾って 光る。
  //   全部 decor.gold / decor.pine に入る (merge 先は既存) → draw call は 増えない。
  // I15 2周目: ベーコンを 高く (6.5 → 9)・太く (0.5 → 0.6)、梁の上に
  //   すみいろの 光の輪 (ヘイロー・輝度 0.98 > 阈値) を 追加。
  //   「遠くから見える」の 3 要素: 高さ + 輝度 (bloom) + 輪の 形。
  addGate(z, w, y, isGoal) {
    const h = isGoal ? 8 : 5;
    for (const s of [-1, 1]) {
      const pillar = new THREE.CylinderGeometry(0.35, 0.5, h, 10);
      pillar.translate(s * (w / 2 + 0.7), y + h / 2, z);
      this.decor.pine.push(pillar);
      // 回 102 (★★): 柱は カメラの 筒当たり (半径 0.5 の 柱に 余白 0.05)。
      //   ゴール門の 前を 周回する カメラが 柱の 中に 入って 画面が
      //   柱だけで 埋まる のを 止める (camera.js の camPushOutCyl 等)。
      this.camBlockers.push({
        x: s * (w / 2 + 0.7), z, r: 0.55,
        y0: y - 0.6, y1: y + h + 0.6,
      });
      const trim = new THREE.CylinderGeometry(0.42, 0.42, 0.25, 10);
      trim.translate(s * (w / 2 + 0.7), y + h - 0.4, z);
      this.decor.gold.push(trim);
    }
    const beam = boxGeo(w + 2.4, 0.7, 0.7, 3, 1);
    beam.translate(0, y + h, z);
    this.decor.pine.push(beam);
    const glow = boxGeo(w + 2.0, 0.18, 0.18, 1, 1);
    glow.translate(0, y + h - 0.55, z);
    (isGoal ? this.decor.gold : this.decor.violet).push(glow);
    const banner = new THREE.PlaneGeometry(w * 0.7, 1.1);
    banner.translate(0, y + h - 1.4, z);
    this.decor.banner.push(banner);
    if (isGoal) {
      // 梁の真上の 光の柱 (遠景のしるし) — I15 2周目: 高く・太く
      const beacon = boxGeo(0.6, 9.0, 0.6);
      beacon.translate(0, y + h + 5.0, z);
      this.decor.gold.push(beacon);
      // I15 2周目: 梁の上に すみいろの 光の輪 (へイロー)。
      //   torus は xy 平面 (門の 正面から 見える)。emissive 6.5 → 輝度 0.98
      //   > bloom 阈値 0.85 なので 光る。decor.violet の merge 先は既存。
      const halo = new THREE.TorusGeometry(1.3, 0.12, 8, 32);
      halo.translate(0, y + h + 1.7, z);
      this.decor.violet.push(halo);
      // 柱の上の 小さい灯り 2 本 (I15 2周目: 少し高く)
      for (const s of [-1, 1]) {
        const sb = boxGeo(0.28, 3.6, 0.28);
        sb.translate(s * (w / 2 + 0.7), y + h + 1.8, z);
        this.decor.gold.push(sb);
      }
    }
  }

  // I29 2周目: 道の縁の柵 — 石の 縁石 (curb) の 上に 柱 2 本の レール。
  //   x は 道の縁の 少し外 (云の海側)。物理は 付けない (装飾だけ —
  //   縁から 落ちた 走り手は 柵の 外を 通るが、柱は 細く 低いので 目立たない)。
  //   柱は decor.pine・灯りの 蓋は decor.gold (bloom が 拾う ちいさな 灯)。
  //   merge 先は 既存 → draw call は 増えない。
  addFence(x, zStart, zEnd, y) {
    const d = Math.abs(zEnd - zStart);
    const cz = (zStart + zEnd) / 2;
    // 縁石 (柵の 足場・道の縁から 0.03 m 外側)
    const curb = boxGeo(0.5, 0.5, d, 1, d / 4);
    curb.translate(x, y - 0.12, cz);
    this.decor.pine.push(curb);
    // 柱 (2.2 m ごと) + 3 本ごとに きんいろの 灯りの 蓋
    const n = Math.max(2, Math.round(d / 2.2));
    for (let i = 0; i <= n; i++) {
      const z = zStart + (zEnd - zStart) * (i / n);
      const post = boxGeo(0.1, 0.62, 0.1);
      post.translate(x, y + 0.42, z);
      this.decor.pine.push(post);
      if (i % 3 === 0) {
        const cap = boxGeo(0.16, 0.1, 0.16);
        cap.translate(x, y + 0.78, z);
        this.decor.gold.push(cap);
      }
    }
    // 横の レール 2 本
    for (const ry of [0.42, 0.68]) {
      const rail = boxGeo(0.07, 0.07, d);
      rail.translate(x, y + ry, cz);
      this.decor.pine.push(rail);
    }
  }

  // I29 2周目: 旗 — 柱 (pine) + 布 (flag) + 柱の先の 灯り (gold)。
  //   dir = 布が 広がる向き (+1 = +x 側へ)。yaw で わずかに 向きを ずらす
  //   (全部が ぴったり same 方向に ならないように)。
  addFlag(x, z, y, dir = 1, yaw = 0) {
    const pole = new THREE.CylinderGeometry(0.045, 0.06, 1.7, 8);
    pole.translate(x, y + 0.85, z);
    this.decor.pine.push(pole);
    const cloth = new THREE.PlaneGeometry(0.85, 0.5);
    cloth.translate(0.48 * dir, 1.45, 0);
    cloth.rotateY(yaw);
    cloth.translate(x, y, z);
    this.decor.flag.push(cloth);
    const tip = new THREE.SphereGeometry(0.07, 6, 4);
    tip.translate(x, y + 1.78, z);
    this.decor.gold.push(tip);
  }

  // I29 2周目: 看板 — 木の板 (sign / signFork) + 2 本の柱 (pine)。
  //   board は +z を 向く (走ってくる 人に 正面から 見える)。
  addSign(x, z, y, fork = false, yaw = 0) {
    const board = boxGeo(2.0, 1.3, 0.12);
    board.translate(0, 1.35, 0);
    board.rotateY(yaw);
    board.translate(x, y, z);
    this.decor[fork ? 'signFork' : 'sign'].push(board);
    for (const s of [-1, 1]) {
      const post = boxGeo(0.12, 1.1, 0.12);
      post.translate(s * 0.8, 0.55, 0);
      post.rotateY(yaw);
      post.translate(x, y, z);
      this.decor.pine.push(post);
    }
  }

  // I29 2周目: 観客席 — 段違いの 石段 (pine) + 手前の 垂れ幕 (banner) +
  //   一番上の段の 灯り (gold) + 浮き島の 台座 (pine)。
  //   x は 道の外側。dir = 道から 遠ざかる向き (+1 = +x 側が 後ろの段)。
  //   観客の 代わりは 灯り — 舞台は 光の精霊の 世界なので 「光の 観客席」。
  addStand(x, z, w, d, y, dir) {
    // 台座 (浮き島の 柱・雲の海に 沈むまで)
    const base = boxGeo(d + 0.6, 1.6, w + 0.6);
    base.translate(x, y - 1.0, z);
    this.decor.pine.push(base);
    // 段 (3 段・道から 遠ざかるほど 高い)
    for (let i = 0; i < 3; i++) {
      const di = d - i * 0.6;
      const hi = 0.45 * (i + 1);
      const step = boxGeo(di, hi, w);
      step.translate(x + dir * i * 0.3, y - 0.2 + hi / 2, z);
      this.decor.pine.push(step);
    }
    // 手前の垂れ幕 (道から 見える面)
    const banner = new THREE.PlaneGeometry(w * 0.8, 0.8);
    banner.rotateY(-dir * Math.PI / 2);
    banner.translate(x - dir * (d / 2 + 0.06), y + 0.35, z);
    this.decor.banner.push(banner);
    // 一番上の段の 灯り 4 個 (観客の 代わり・bloom が 拾う)
    const topY = y - 0.2 + 1.35;
    for (let i = 0; i < 4; i++) {
      const orb = new THREE.SphereGeometry(0.09, 6, 5);
      orb.translate(x + dir * 0.6, topY + 0.09, z - w / 2 + w * (0.2 + 0.2 * i));
      this.decor.gold.push(orb);
    }
  }

  // 道順の waypoint (segs: {x | x0/x1, z0, z1, y} を z の大きい順に)
  // x0→x1 に沿ってよこに寄る坂道もかける (分かれ道の接近に使う)
  addRoute(segs) {
    const wps = [];
    for (const s of segs) {
      const d = Math.abs(s.z1 - s.z0);
      const n = Math.max(1, Math.round(d / 5));
      const x0 = s.x0 !== undefined ? s.x0 : s.x;
      const x1 = s.x1 !== undefined ? s.x1 : s.x;
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        wps.push({ x: x0 + (x1 - x0) * f, y: s.y, z: s.z0 + (s.z1 - s.z0) * f });
      }
    }
    this.routes.push(wps);
  }

  addGap(z, x0, x1) { this.gaps.push({ z, x0, x1 }); }

  // I04 3周目: 危ない所の 手前しるし — 障害物ゾーン の 入口の 床に 敷く
  //   さんごいろの 薄い 帯 (幅 w・奥行き 0.5 m)。上面は 道の 縁の 線と
  //   同じ 出っ張り (y+0.035) なので 床に 埋まらない。
  //   危ない色 (さんごいろ) が 床 にも 出る: 障害物 (縞・警告バンド) と
  //   HUD (時間 30 秒以下・びん 下がり・脱落) と 並べて 「床の 手前 しるし」
  //   が 加わった。静的なので decor.warn に merge され mesh は +1 (コースごと)。
  warnBand(x, z, w, y) {
    const g = boxGeo(w, 0.06, 0.5, w / 4, 0.125);
    g.translate(x, y + 0.005, z);
    this.decor.warn.push(g);
  }

  finish() {
    if (this.staticGeos.length) {
      // I27 の 教訓: mergeGeometries は 失敗すると null を 返す。
      // null を Mesh に 渡すと モジュール評価が 止まるので 必ず 確認してから。
      const mergedGeo = BufferGeometryUtils.mergeGeometries(this.staticGeos);
      if (!mergedGeo) console.warn('course: static merge failed — skipping floor mesh');
      else {
        const merged = new THREE.Mesh(mergedGeo, this.mats.road);
        merged.receiveShadow = true;
        merged.castShadow = true;
        this.group.add(merged);
      }
      // I14 後片付け: merge の元 geometry は GPU に上げられないので merge 後すぐ解放
      for (const g of this.staticGeos) g.dispose();
      this.staticGeos.length = 0;
    }
    // 静的な装飾 (門・チェックポイント・柱・housing・垂れ幕・看板・旗) を材質ごとに merge
    for (const key of ['pine', 'gold', 'violet', 'banner', 'sign', 'signFork', 'flag', 'warn']) {
      if (!this.decor[key].length) continue;
      const decorGeo = BufferGeometryUtils.mergeGeometries(this.decor[key]);
      if (!decorGeo) console.warn(`course: ${key} merge failed — skipping decor`);
      else {
        const mesh = new THREE.Mesh(decorGeo, this.mats[key]);
        mesh.castShadow = key === 'pine';
        mesh.receiveShadow = key === 'pine';
        this.group.add(mesh);
      }
      // I14 後片付け: merge の元 geometry を merge 後すぐ解放
      for (const g of this.decor[key]) g.dispose();
      this.decor[key].length = 0;
    }
    // 動く部品を InstancedMesh にまとめる (種類ごとに 1 draw call)
    const mk = (list, geo, mat) => {
      if (!list.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.castShadow = true; im.receiveShadow = true;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(im);
      return im;
    };
    this.barsMesh = mk(this.bars, unitBarGeo(), this.mats.hazard);
    if (this.bars.length && this.trailEnabled) {
      // I08 2周目: 掃引の 残像 — 棒の 先の 後ろに 残る 弧の fans (加算合成・さんごいろ)。
      //   回 70: 既定 OFF (上の constructor の コメント)。opts.trail: true で 復活。
      //   速さと 回る向きが 一目で 読める (速い棒ほど 明るい)。
      //   座標は 棒の local 系 (local +x = 物理の 軸)。+x の 先は local -z へ
      //   (φ が 増える 側) 動くので 残像は φ ∈ [-0.95, 0]、-x の 先は φ ∈ [π, π+0.95]。
      const seg = (start) => {
        const g = new THREE.RingGeometry(0.3, 1, 12, 1, start, 0.95);
        g.rotateX(-Math.PI / 2);   // xy 平面 → xz 平面 (φ は -z 方向へ 増える)
        return g;
      };
      const g1 = seg(-0.95), g2 = seg(Math.PI);
      const tg = BufferGeometryUtils.mergeGeometries([g1, g2]);
      g1.dispose(); g2.dispose();
      if (!tg) console.warn('course: trail merge failed — skipping trail');
      else {
        const tm = new THREE.MeshBasicMaterial({
          color: 0xffffff, transparent: true, opacity: 0.5,
          blending: THREE.AdditiveBlending, depthWrite: false,
          side: THREE.DoubleSide, fog: false,
        });
        this.trailMat = tm;   // このコースが所有 → dispose で解放 (wallLightMat と 同じ 流儀)
        this.trailMesh = new THREE.InstancedMesh(tg, tm, this.bars.length);
        this.trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(this.trailMesh);
        // 明るさは |speed| ごとに finish で 1 回だけ 決める (毎フレーム 書き直さない)
        const c = new THREE.Color();
        this.bars.forEach((b, i) => {
          c.copy(PAL.coral).multiplyScalar(0.35 + 0.4 * Math.min(2.0, Math.abs(b.speed)));
          this.trailMesh.setColorAt(i, c);
        });
        this.trailMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
    }
    this.wallsMesh = mk(this.walls, unitWallGeo(), this.mats.wall);
    this.moversMesh = mk(this.movers, unitMoverGeo(), this.mats.moving);
    if (this.moversMesh) {
      // I10 3周目: instanceColor を白で初期化 (_updateInstances が毎フレーム書き直す)
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < this.movers.length; i++) this.moversMesh.setColorAt(i, white);
      this.moversMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.tilesMesh = mk(this.tiles, unitTileGeo(), this.mats.tile);
    if (this.wallsMesh) {
      // I20: 壁の instanceColor を白で初期化 (毎フレーム _updateInstances が書き直す)
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < this.walls.length; i++) this.wallsMesh.setColorAt(i, white);
      this.wallsMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    if (this.walls.length) {
      // I20: 警告バンド — 壁の 出うる 範囲に 敷かれた 薄い さんごいろの 帯。
      //   MeshBasic + instanceColor (1.0 を 超えてよい → bloom が 拾う)。
      //   壁ごとに 1 本 → draw call は 1 (InstancedMesh)。
      const lg = new THREE.BoxGeometry(1, 0.05, 1);
      const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.wallLightMat = lm;   // I20: このコースが所有 (共有 mats に入らない) → dispose で解放
      // I20 2周目: 壁ごとに 3 分割 (housing 側 → 道真ん中へ 光が sweep する)。
      //   instance を 3 倍に しても draw call は 1 のまま (InstancedMesh)。
      this.wallLightsMesh = new THREE.InstancedMesh(lg, lm, this.walls.length * WALL_BAND_SEG);
      this.wallLightsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(this.wallLightsMesh);
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < this.walls.length * WALL_BAND_SEG; i++) this.wallLightsMesh.setColorAt(i, white);
      this.wallLightsMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      // I20 3周目: housing の 口の 警告枠 — 出る 場所そのもの が 光る。
      //   警告バンド (道の上) とは 違って 「どの 口から 出るか」を housing に
      //   直接 教える。同じ MeshBasic + instanceColor の 流儀 (bloom が 拾う)。
      //   壁ごとに 1 つ → draw call は 1 (InstancedMesh)。
      const mg = unitMouthGeo();
      if (mg) {
        const mm = new THREE.MeshBasicMaterial({ color: 0xffffff });
        this.mouthGlowMat = mm;   // このコースが所有 → dispose で解放 (wallLightMat と 同じ 流儀)
        this.mouthGlowMesh = new THREE.InstancedMesh(mg, mm, this.walls.length);
        this.mouthGlowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(this.mouthGlowMesh);
        for (let i = 0; i < this.walls.length; i++) this.mouthGlowMesh.setColorAt(i, white);
        this.mouthGlowMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      } else {
        console.warn('course: mouth frame merge failed — skipping mouthGlow');
      }
    }
    if (this.tilesMesh) {
      // I10: instanceColor を白で初期化 (毎フレーム _updateInstances が書き直す)
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < this.tiles.length; i++) this.tilesMesh.setColorAt(i, white);
      this.tilesMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this._updateInstances();
    this.group.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  }

  // InstancedMesh の行列を論理状態から作り直す (每フレーム呼ぶ・数十 instance で十分軽い)
  _updateInstances() {
    const o3 = this._o3;
    if (this.barsMesh) {
      this.bars.forEach((b, i) => {
        o3.position.set(b.x, b.y, b.z);
        // I08 2周目: 描きの 向きを 物理の 軸 (sin a, cos a) に 合わせる。
        //   local +x は (cos θ, -sin θ) へ 写る → θ = a - π/2 で 物理の 軸になる。
        //   (旧 rotation.y = a は 物理と 90° ずれて いて、見た目の 棒と 当たりが
        //    直交していた。回 53 で 発見。物理は 無変更・描きだけ 直した。)
        o3.rotation.set(0, b.angle - Math.PI / 2, 0);
        // 単位 geometry は 太さ 0.32 → 太さは scale で变える (I08)
        o3.scale.set(b.len * 2, b.thick / 0.32, b.thick / 0.32);
        o3.updateMatrix();
        this.barsMesh.setMatrixAt(i, o3.matrix);
        if (this.trailMesh) {
          // 残像は 棒と 同じ 向き・同じ 軸で 回す (半径は len)
          o3.scale.set(b.len, 1, b.len);
          o3.updateMatrix();
          this.trailMesh.setMatrixAt(i, o3.matrix);
        }
      });
      this.barsMesh.instanceMatrix.needsUpdate = true;
      if (this.trailMesh) this.trailMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.wallsMesh) {
      this.walls.forEach((w, i) => {
        // I20 2周目: 警告の 間、壁の 端が housing から のぞく (peek)。
        //   描きだけ — 物理の e は 変えない (hitPushWalls の 0.15 閾の 下なので
        //   当たりにも 影響しない)。早い警告 = ゆっくり ぞく / 遅い = 速く 震える。
        const peek = w.warnK
          ? 0.05 + 0.07 * (0.5 + 0.5 * Math.sin(this.time * (w.warnK === 2 ? 23 : 8) + i * 1.7))
          : 0;
        o3.position.set(
          w.side * (w.halfW + 0.35 - w.e - peek) + w.side * WALL_T / 2,
          w.roadY + WALL_H / 2, w.z);
        o3.rotation.set(0, 0, 0);
        o3.scale.set(1, 1, 1);
        o3.updateMatrix();
        this.wallsMesh.setMatrixAt(i, o3.matrix);
        // I20: 壁の 色 — 早い警告 = ゆっくり 明滅 / 遅い警告 = 速い 明滅 /
        //   出ている間 = さんごいろ 一定 / 引込み = 白
        if (w.warnK === 2) {
          const blink = 0.5 + 0.5 * Math.sin(this.time * 26 + i * 2.1);
          _wallC.copy(WALL_WARN).multiplyScalar(1.1 + 2.1 * blink);
        } else if (w.warnK === 1) {
          const blink = 0.5 + 0.5 * Math.sin(this.time * 10 + i * 2.1);
          _wallC.copy(WALL_WARN).multiplyScalar(0.8 + 1.6 * blink);
        } else if (w.e > 0.05) {
          _wallC.copy(WALL_WARN).multiplyScalar(1.5);
        } else {
          _wallC.copy(WALL_WHITE);
        }
        this.wallsMesh.setColorAt(i, _wallC);
      });
      this.wallsMesh.instanceMatrix.needsUpdate = true;
      if (this.wallsMesh.instanceColor) this.wallsMesh.instanceColor.needsUpdate = true;
    }
    if (this.wallLightsMesh) {
      // I20 2周目: 壁ごとに 3 分割の 帯。警告ウィンドウでは housing 側の
      //   断片から 順に 光る (sweep = 「どっちから 出るか」が 読める)。
      //   後半 (warnK 2) は 全部が 速く 明滅 (「もうすぐ」)。
      const SEG = WALL_BAND_SEG;
      this.walls.forEach((w, i) => {
        const segW = w.reach / SEG;
        for (let k = 0; k < SEG; k++) {
          // k=0 が 壁の housing 側に 近い / k=SEG-1 が 道真ん中 側
          o3.position.set(w.side * (w.halfW - segW * (k + 0.5)), w.roadY + 0.03, w.z);
          o3.rotation.set(0, 0, 0);
          o3.scale.set(Math.max(0.4, segW - 0.12), 1, 1.6);
          o3.updateMatrix();
          this.wallLightsMesh.setMatrixAt(i * SEG + k, o3.matrix);
          let c;
          if (w.warnK === 1) {
            // sweep: 断片 k は warnP ≥ k*0.2 で 灯る (60% までで 全部灯る)
            const lit = w.warnP >= k * 0.2;
            const blink = 0.5 + 0.5 * Math.sin(this.time * 10 + i * 2.1);
            c = lit ? 1.3 + 1.7 * blink : 0.22;
          } else if (w.warnK === 2) {
            const blink = 0.5 + 0.5 * Math.sin(this.time * 26 + i * 2.1);
            c = 1.4 + 2.2 * blink;
          } else if (w.e > 0.05) {
            c = 3.0;
          } else {
            c = 0.35;
          }
          _wallC.copy(WALL_WARN).multiplyScalar(c);
          this.wallLightsMesh.setColorAt(i * SEG + k, _wallC);
        }
      });
      this.wallLightsMesh.instanceMatrix.needsUpdate = true;
      if (this.wallLightsMesh.instanceColor) this.wallLightsMesh.instanceColor.needsUpdate = true;
    }
    if (this.mouthGlowMesh) {
      // I20 3周目: 口の 枠が 警告と 同期して 光る —
      //   warnK 1 = warnP に 伴って 徐々 に 明るく (ゆっくり 明滅・「準備」) /
      //   warnK 2 = 速い 明滅・明るい (bloom 阈値 超え・「もうすぐ」) /
      //   出ている間 = 一定の 明るい さんごいろ / 引込み = 暗い (場所の しるし)。
      this.walls.forEach((w, i) => {
        o3.position.set(w.side * (w.halfW + 0.36), w.roadY + 0.9, w.z);
        o3.rotation.set(0, 0, 0);
        o3.scale.set(1, 1, 1);
        o3.updateMatrix();
        this.mouthGlowMesh.setMatrixAt(i, o3.matrix);
        let c;
        if (w.warnK === 2) {
          const blink = 0.5 + 0.5 * Math.sin(this.time * 26 + i * 2.1);
          c = 1.6 + 2.2 * blink;
        } else if (w.warnK === 1) {
          const blink = 0.5 + 0.5 * Math.sin(this.time * 10 + i * 2.1);
          c = (0.55 + 1.5 * w.warnP) * (0.7 + 0.5 * blink);
        } else if (w.e > 0.05) {
          c = 2.8;
        } else {
          c = 0.3;
        }
        _wallC.copy(WALL_WARN).multiplyScalar(c);
        this.mouthGlowMesh.setColorAt(i, _wallC);
      });
      this.mouthGlowMesh.instanceMatrix.needsUpdate = true;
      if (this.mouthGlowMesh.instanceColor) this.mouthGlowMesh.instanceColor.needsUpdate = true;
    }
    if (this.moversMesh) {
      this.movers.forEach((p, i) => {
        const m = p.move;
        o3.position.set(
          p.baseX + (m.axis === 'x' ? m.off : 0),
          p.y - ROAD_H / 2,
          p.baseZ + (m.axis === 'z' ? m.off : 0));
        // I10: 動きの方向へ slightly 傾ける (押されて動いている感じ)。
        //   物理の AABB は変えない (見た目のtilt だけ・最大 0.05 rad)
        const tilt = Math.max(-0.05, Math.min(0.05, (m.vel || 0) * 0.02));
        if (m.axis === 'x') o3.rotation.set(0, 0, -tilt);
        else o3.rotation.set(tilt, 0, 0);
        o3.scale.set(p.w, 1, p.d);
        o3.updateMatrix();
        this.moversMesh.setMatrixAt(i, o3.matrix);
        // I10 3周目: 速く運んでいるときだけ少し明るく (転換点 vel≈0 では 暗い)。
        //   「床が 自ら 動かしている」が 明度で 読める (物理は 無変更)。
        const sp = Math.min(1, Math.abs(m.vel || 0) / 2.2);
        _moverC.setScalar(0.94 + 0.2 * sp);
        this.moversMesh.setColorAt(i, _moverC);
      });
      this.moversMesh.instanceMatrix.needsUpdate = true;
      if (this.moversMesh.instanceColor) this.moversMesh.instanceColor.needsUpdate = true;
    }
    if (this.tilesMesh) {
      this.tiles.forEach((p, i) => {
        const tl = p.tile;
        if (tl.state === 'gone') {
          // 見えない間は scale 0 (draw call は減らないが appearance は同じ)
          o3.position.set(0, -9999, 0);
          o3.rotation.set(0, 0, 0);
          o3.scale.set(0, 0, 0);
        } else if (tl.state === 'return') {
          // I10: 現れる — 薄い板が下から上がり、膨らんで元の形になる
          const e = tl.rs;
          o3.position.set(p.baseX, p.baseTopY - 0.2 + tl.fallY, p.baseZ);
          o3.rotation.set(0, 0, 0);
          o3.scale.set(p.w * (0.3 + 0.7 * e), Math.max(0.1, e), p.d * (0.3 + 0.7 * e));
        } else {
          o3.position.set(p.baseX + tl.jx, p.baseTopY - 0.2 + tl.fallY, p.baseZ + tl.jz);
          o3.rotation.set(tl.rotX, 0, tl.rotZ);
          o3.scale.set(p.w, 1, p.d);
        }
        // I10: 色 (shake = さんごいろへ寄せて明滅 / fall = さんごいろ /
        //      return = すみれの閃が白へ溶ける / idle = 白)
        if (tl.state === 'shake') {
          const k = Math.max(0, Math.min(1, 1 - tl.timer / 0.9));
          // I10 3周目: 落ちる 直前に 近づくほど 明滅が 速く 明るく (hot)。
          //   「もうすぐ落ちる」が 色だけで 読める (周波数 20→56 Hz・ピーク 1.45倍)。
          const hz = 20 + 36 * k;
          const flick = 0.86 + (0.10 + 0.12 * k) * Math.sin(this.time * hz + i * 1.7);
          const hot = 1 + 0.45 * Math.max(0, (k - 0.7) / 0.3);
          _tileC.copy(TILE_WHITE).lerp(TILE_WARN, 0.2 + 0.8 * k).multiplyScalar(flick * hot);
        } else if (tl.state === 'fall') {
          _tileC.copy(TILE_WARN);
        } else if (tl.state === 'return') {
          _tileC.copy(TILE_BACK).lerp(TILE_WHITE, tl.rs);
        } else {
          _tileC.copy(TILE_WHITE);
        }
        this.tilesMesh.setColorAt(i, _tileC);
        o3.updateMatrix();
        this.tilesMesh.setMatrixAt(i, o3.matrix);
      });
      this.tilesMesh.instanceMatrix.needsUpdate = true;
      if (this.tilesMesh.instanceColor) this.tilesMesh.instanceColor.needsUpdate = true;
    }
  }

  // I14 後片付け: このコースが所有する geometry (merge 済み本体 + instanced の単位
  // geometry + instance バッファ) を解放して scene から外す。
  // 材質と模様 (texture) は 3 コースで共有なので、全コースを破棄するとき
  // disposeCourseMaterials() でまとめて解放する (二重解放しない)。
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.group.traverse(o => {
      if (!o.isMesh) return;
      if (o.isInstancedMesh) o.dispose();   // instanceMatrix / instanceColor の解放
      o.geometry.dispose();
    });
    // I20: 警告バンドの材質は このコースが所有 (共有 mats 外) なので ここで解放
    if (this.wallLightMat) { this.wallLightMat.dispose(); this.wallLightMat = null; }
    // I20 3周目: 口の 警告枠の 材質も 同じ 流儀
    if (this.mouthGlowMat) { this.mouthGlowMat.dispose(); this.mouthGlowMat = null; }
    // I08 2周目: 掃引の 残像の 材質も このコースが所有
    if (this.trailMat) { this.trailMat.dispose(); this.trailMat = null; }
    this.group.clear();
    if (this.group.parent) this.group.parent.remove(this.group);
    this.staticGeos.length = 0;
    for (const k of ['pine', 'gold', 'violet', 'banner', 'sign', 'signFork', 'flag', 'warn']) this.decor[k].length = 0;
    this.platforms.length = 0;
    this.obstacles.length = 0;
    this.checkpoints.length = 0;
    this.routes.length = 0;
    this.gaps.length = 0;
    this.bars.length = 0; this.walls.length = 0;
    this.movers.length = 0; this.tiles.length = 0;
    this.barsMesh = this.wallsMesh = this.moversMesh = this.tilesMesh = null;
    this.wallLightsMesh = null;
    this.mouthGlowMesh = null;
    this.trailMesh = null;
  }

  reset() {
    this.time = 0;
    for (const p of this.platforms) {
      if (p.move) {
        p.move.off = 0; p.move.delta = 0; p.move.vel = 0;
        const hw = p.w / 2, hd = p.d / 2;
        p.x0 = p.baseX - hw; p.x1 = p.baseX + hw;
        p.z0 = p.baseZ - hd; p.z1 = p.baseZ + hd;
      }
      if (p.tile) {
        const tl = p.tile;
        tl.state = 'idle'; tl.timer = 0; tl.vy = 0;
        tl.fallY = 0; tl.rotX = 0; tl.rotZ = 0; tl.jx = 0; tl.jz = 0;
        tl.rs = 1; tl._ev = null;
        tl.sx = 0; tl.sz = 0; tl.vx = 0; tl.vz = 0; tl._dustT = 0;   // I10 3周目
        p.topY = p.baseTopY;
      }
    }
    for (const o of this.obstacles) {
      if (o.kind === 'spinBar') o.angle = o.phase;
      if (o.kind === 'pushWall') { o.e = 0; o.prevE = 0; o.warnK = 0; o.warnP = 0; o._ws = false; o._wt = false; o._ev = null; }
    }
    this._updateInstances();
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    for (const p of this.platforms) {
      if (p.move) {
        const m = p.move;
        const off = m.amp * Math.sin(m.speed * t + m.phase);
        m.delta = off - m.off;
        m.off = off;
        m.vel = m.delta / dt;   // I10: 速さ (tilt と ジャンプ引継ぎで使う)
        if (m.axis === 'x') {
          p.x0 = p.baseX - p.w / 2 + off; p.x1 = p.baseX + p.w / 2 + off;
        } else {
          p.z0 = p.baseZ - p.d / 2 + off; p.z1 = p.baseZ + p.d / 2 + off;
        }
      }
      if (p.tile) {
        const tl = p.tile;
        if (tl.state === 'shake') {
          tl.timer -= dt;
          // I10: 揺れが 強まっていく (k: 0→1) + 小さな回転の揺れ
          const k = Math.max(0, Math.min(1, 1 - tl.timer / 0.9));
          tl.jx = (Math.random() - 0.5) * (0.06 + 0.09 * k);
          tl.jz = (Math.random() - 0.5) * (0.06 + 0.09 * k);
          tl.rotZ = (Math.random() - 0.5) * 0.06 * k;
          // I10 3周目: 揺れているあいだ 継ぎ目から 欠片が 散る (イベント → main.js が 埃)
          tl._dustT -= dt;
          if (tl._dustT <= 0) {
            tl._dustT = 0.22 + Math.random() * 0.12;
            if (!tl._ev) tl._ev = 'dust';
          }
          if (tl.timer <= 0) {
            tl.state = 'fall'; tl.vy = 0; tl.timer = 2.2; tl._ev = 'fell';
            // I10 3周目: 床ごとに 違う 落下姿勢 (回転の速さ + 少し水平に 流れる)
            tl.sx = (1.0 + Math.random() * 1.3) * (Math.random() < 0.5 ? -1 : 1);
            tl.sz = (0.7 + Math.random() * 1.0) * (Math.random() < 0.5 ? -1 : 1);
            tl.vx = (Math.random() - 0.5) * 0.6;
            tl.vz = (Math.random() - 0.5) * 0.6;
          }
        } else if (tl.state === 'fall') {
          tl.vy -= 18 * dt;
          tl.fallY += tl.vy * dt;
          tl.rotX += tl.sx * dt;   // I10 3周目: 床ごとの 回転の速さ
          tl.rotZ += tl.sz * dt;
          tl.jx += tl.vx * dt;     // I10 3周目: 少し 水平に 流れる
          tl.jz += tl.vz * dt;
          tl.timer -= dt;
          p.topY = -999;   // 落ちている間は当たりなし
          if (tl.timer <= 0) { tl.state = 'gone'; tl.timer = 2.0; }
        } else if (tl.state === 'gone') {
          tl.timer -= dt;
          if (tl.timer <= 0) {
            // I10: 戻る — 'return' で 0.4 s かけて現れる (その間も当たりは有的)
            tl.state = 'return'; tl.timer = 0.4;
            tl.rs = 0; tl.fallY = -0.25;
            tl.vy = 0; tl.rotX = 0; tl.rotZ = 0; tl.jx = 0; tl.jz = 0;
            tl.sx = 0; tl.sz = 0; tl.vx = 0; tl.vz = 0; tl._dustT = 0;   // I10 3周目
            p.topY = p.baseTopY;
            tl._ev = 'reform';
          }
        } else if (tl.state === 'return') {
          tl.timer -= dt;
          const s = Math.max(0, Math.min(1, 1 - tl.timer / 0.4));
          tl.rs = s * s * (3 - 2 * s);      // smoothstep
          tl.fallY = -0.25 * (1 - s);
          if (tl.timer <= 0) {
            tl.state = 'idle'; tl.rs = 1; tl.fallY = 0;
            p.topY = p.baseTopY;
          }
        }
      }
    }
    for (const o of this.obstacles) {
      if (o.kind === 'spinBar') {
        o.angle += o.speed * dt;
      } else if (o.kind === 'pushWall') {
        o.prevE = o.e;
        const TAU = Math.PI * 2;
        const th = (TAU * t) / o.period + o.phase;
        const s = Math.sin(th);
        const pulse = Math.max(0, s);
        o.e = o.reach * pulse * pulse;
        // I20: 警告ウィンドウ — 壁が 出始める 直前 (sinが 正に 転ぶ 直前) の
        //   0.75 s (実時間)。角度に 直すため period で 割る。
        //   th mod TAU が (TAU - warnW, TAU) の 間 = 出る直前。
        // I20 2周目: ウィンドウを 2 段階に 分けた —
        //   前半 60% = warnK 1 (早い警告: バンドが housing 側から 道真ん中へ
        //   sweep する = 「どっちから 出るか」が 読める) /
        //   後半 40% = warnK 2 (遅い警告: 速い 明滅 = 「もうすぐ」)。
        //   warnP = 警告の 進行 (0→1)。バンドの sweep と 明滅の 切り替えが 使う。
        // I20 3周目: ウィンドウの 長さ を 壁ごとに 変えた (o.warnDur 0.66〜0.86 s)。
        const warnW = (TAU * o.warnDur) / o.period;
        const m = ((th % TAU) + TAU) % TAU;
        if (m > TAU - warnW) {
          o.warnP = (m - (TAU - warnW)) / warnW;
          o.warnK = o.warnP > 0.6 ? 2 : 1;
        } else {
          o.warnP = 0;
          o.warnK = 0;
        }
        // I20 2周目: 出始めた瞬間の イベント — prevE===0 && e>0 は 1 サイクルに
        //   1回 だけ 立つ。main.js が  consume して 埃と 低い 音 を 出す。
        if (o.prevE === 0 && o.e > 0) o._ev = 'launch';
      }
    }
    this._updateInstances();
  }
}

// ---------------------------------------------------------------- 3 つのコース

function buildCourse1(mats, opts) {
  // かぜのたすきみち (~146 m): 回る棒 + 動く床
  // I15 2周目: 分かれ道を 左右非対称に —
  //   左 = 細い道 (3.0 m) に 低い棒 2 本 (跳ぶ リズムの 道) /
  //   右 = 幅のある道 (4.0 m) に 高い棒 (潜る) + 低い棒。
  //   また 高い細路の あとに 見晴らしの広場 (8 m・y=2.4) を 足して
  //   高低差を 「細い → 広い → 降りる」の 三段階に。
  //   高低差は 階段 (0.3 m 刻み) だけで 作る (step-up 物理で ぼのぼの 登れる)。
  const c = new Course(0, 'かぜのたすきみち', mats, opts);
  c.addRoad(0, 4, -10, 10, 0);                      // スタート (幅のある道・門の柱も乗る幅)
  c.addRoad(0, -10, -34, 6, 0);                     // 棒ゾーン 1
  // I08: 高さ・向き・速さの違う棒を混ぜる。
  //   低い棒 (0.55 m) は ジャンプで越えられ、高い棒 (1.7 m) は 走って潜り抜ける
  c.warnBand(0, -13.5, 6, 0);                                 // 棒ゾーン 1 の 入口 (I04 3周目)
  c.addSpinBar(0, -16, 0, 2.6, 1.6, 0);                       // 低い・遅い (導入)
  // I08 2周目: 二段の棒 — 1 本の 柱に 低い棒と 高い棒が 逆向きに 乗る。
  //   低い棒は 跳び、高い棒は 潜る。「跳ぶ → 潜る」の リズムが 1 箇所に 詰まる。
  //   柱は 高い棒の 方 (低い棒の 下端まで 届く) を 作らせ、低い棒は noPost。
  c.addSpinBar(0, -22, 0, 2.4, 1.9, 0.6, { noPost: true });   // 低い (跳べる)
  c.addSpinBar(0, -22, 0, 2.8, -1.3, 2.2, { height: 1.7, noMark: true }); // 高い (潜る)・逆向き・同柱
  c.addSpinBar(0, -28, 0, 3.0, -2.4, 1.2);                    // 低い・速い・逆向き
  c.addGap(-34, -3, 3);
  // 動く床の橋 (3 枚、左右に動く)
  // 回 91: 橋の 入口に 手前しるし (I04 の 決まり「障害物ゾーン 入口」を
  //   動く床に まで 及ぼす — 番人 test-palette-usage が 数えて いる)。
  //   (縁 -34 の 手前 — 床の 上で 帯が 浮かない 位置)
  c.warnBand(0, -33.5, 6, 0);
  c.addMoving(0, -39.5, 4.0, 3.6, 0, 'x', 1.2, 1.3, 0);
  c.addMoving(0, -45.0, 4.0, 3.6, 0, 'x', 1.2, 1.3, 2.1);
  c.addMoving(0, -51.5, 4.0, 3.6, 0, 'x', 1.2, 1.3, 4.2);
  c.addGap(-41.3, -2, 2);
  c.addGap(-46.8, -2, 2);
  c.addRoad(0, -53, -59, 6, 0);                     // 分かれ道の 接近 (幅のある道)
  // 分かれ道 (I15 2周目: 非対称)。左は 細い道 (3.0 m)・低い棒 2 本
  //   (跳ぶ リズム)、右は 幅のある道 (4.0 m)・高い棒 (潜る) + 低い棒。
  //   真ん中 (-1.2 〜 0.8) は 雲の海 — 外れたら 落ちる (奈落)。
  //   车道は 接近道と 2 m 重ねて 続ける。
  // 回 91: 分かれ道の 棒ゾーン 入口にも 手前しるし (左右の 车道の 手前)。
  c.warnBand(0, -55.5, 6, 0);
  c.addRoad(-2.7, -57, -84, 3.0, 0);
  c.addRoad(2.8, -57, -84, 4.0, 0);
  c.addSpinBar(-2.7, -66, 0, 2.0, 1.5, 0.4);                  // 左: 低い・遅い (跳べる)
  c.addSpinBar(-2.7, -76, 0, 2.2, -2.3, 1.2);                 // 左: 低い・速い・逆向き
  c.addSpinBar(2.8, -66, 0, 2.4, -1.6, 2.0, { height: 1.7 }); // 右: 高い (潜る)
  c.addSpinBar(2.8, -76, 0, 2.0, 1.2, 0.6);                   // 右: 低い・遅い
  c.addRoad(0, -84, -92, 10, 0);                   // 合流 (幅のある広場)
  c.addStairs(0, -92, -104, 5, 0, 2.4, 8);          // 昇り段 (高低差)
  c.addRoad(0, -104, -116, 3.4, 2.4);               // 高い細路 (細い道)
  c.warnBand(0, -107.5, 3.4, 2.4);             // 高い細路の 入口 (I04 3周目)
  c.addSpinBar(0, -110, 2.4, 1.8, 1.8, 0.8);        // 高い細路の 低い棒 (跳べる)
  c.addRoad(0, -116, -124, 8, 2.4);                 // 見晴らしの広場 (I15 2周目)
  c.addStairs(0, -124, -134, 5, 2.4, 0, 8);         // 降り段
  c.addRoad(0, -134, -146, 9, 0);                   // ゴールへ (門の柱も乗る幅)
  // チェックポイントは とびの縁から 2 m 以上後ろ (I03 の 不変条件)
  c.addCheckpoint(0, 0, -12, 6);
  c.addCheckpoint(0, 0, -32, 6);
  c.addCheckpoint(0, 0, -55, 6);
  c.addCheckpoint(0, 0, -86, 6);
  c.addCheckpoint(0, 2.4, -119, 8);                // 見晴らしの広場の真ん中
  c.addGate(2, 8, 0, false);
  c.goalZ = -142;
  c.addGate(-144, 7, 0, true);
  c.length = 146;
  // 2 系統のルート (分かれ道): 接近区間で x0→x1 に よこへ寄ってから 车道に 入る
  c.addRoute([
    { x: 0, z0: 0, z1: -34, y: 0 }, { x: 0, z0: -36, z1: -53, y: 0 },
    { x0: 0, x1: -2.7, z0: -54, z1: -58, y: 0 }, { x: -2.7, z0: -58, z1: -84, y: 0 },
    { x: 0, z0: -84, z1: -92, y: 0 }, { x: 0, z0: -92, z1: -104, y: 1.2 },
    { x: 0, z0: -104, z1: -116, y: 2.4 }, { x: 0, z0: -116, z1: -124, y: 2.4 },
    { x: 0, z0: -124, z1: -144, y: 1.2 },
  ]);
  c.addRoute([
    { x: 0, z0: 0, z1: -34, y: 0 }, { x: 0, z0: -36, z1: -53, y: 0 },
    { x0: 0, x1: 2.8, z0: -54, z1: -58, y: 0 }, { x: 2.8, z0: -58, z1: -84, y: 0 },
    { x: 0, z0: -84, z1: -92, y: 0 }, { x: 0, z0: -92, z1: -104, y: 1.2 },
    { x: 0, z0: -104, z1: -116, y: 2.4 }, { x: 0, z0: -116, z1: -124, y: 2.4 },
    { x: 0, z0: -124, z1: -144, y: 1.2 },
  ]);
  c.finish();
  return c;
}

function buildCourse2(mats, opts) {
  // きえるとびいし (~158 m): 落ちる床 + 回る棒 (分かれ道つき)
  // I15 2周目: 上の道を 「幅のある道 → 細い道 → 見晴らしの広場 → 細い道 →
  //   ゴールへ」の リズムに。広場に チェックポイントを 1 つ 足して
  //   高低差の 上で ひと息 つく 場所を 作った。
  const c = new Course(1, 'きえるとびいし', mats, opts);
  c.addRoad(0, 4, -14, 10, 0);
  // 落ちる床の橋 1 (まっすぐ・5 枚)
  c.warnBand(0, -13.0, 4.6, 0);                // 落ちる床の 橋 1 の 入口 (I04 3周目)
  for (let i = 0; i < 5; i++) c.addTile(0, -18 - i * 5.4, 3.8, 3.8, 0);
  c.addGap(-14, -1.6, 1.6);
  c.addGap(-19.9, -1.6, 1.6);
  c.addGap(-25.3, -1.6, 1.6);
  c.addGap(-30.7, -1.6, 1.6);
  c.addGap(-36.1, -1.6, 1.6);
  c.addRoad(0, -41.5, -48, 6, 0);                   // 休憩道
  // 分かれ道: 左 (x=-2.6) と右 (x=+2.6) の落ちる床 (5 枚ずつ)
  c.warnBand(0, -46.5, 6, 0);                  // 分かれ道の 落ちる床の 入口 (I04 3周目)
  for (let i = 0; i < 5; i++) {
    c.addTile(-2.6, -52 - i * 5.4, 3.4, 3.4, 0);
    c.addTile(2.6, -52 - i * 5.4, 3.4, 3.4, 0);
  }
  c.addGap(-48, -4.1, -1.1);
  c.addGap(-48, 1.1, 4.1);
  for (let i = 0; i < 4; i++) {
    const z = -53.7 - i * 5.4;
    c.addGap(z, -4.1, -1.1);
    c.addGap(z, 1.1, 4.1);
  }
  c.addRoad(0, -75, -84, 8, 0);                     // 合流
  // 回る棒の路地 (I08: 高さ・向き・速さ・太さを混ぜる)
  c.addRoad(0, -84, -112, 5, 0);
  c.warnBand(0, -87.5, 5, 0);                  // 回る棒の 路地の 入口 (I04 3周目)
  c.addSpinBar(0, -90, 0, 2.4, 2.2, 0);                          // 低い・速い
  c.addSpinBar(0, -98, 0, 2.6, -1.6, 1.4, { height: 1.7 });     // 高い (潜り抜ける)
  c.addSpinBar(0, -106, 0, 2.2, -2.7, 2.8, { thick: 0.44 });    // 低い・最速・太い
  // 昇り段 (階段)
  c.addStairs(0, -112, -126.4, 5, 0, 3.6, 12);
  // I15: 上の道を 幅のある道 → 細い道 → 広場 → 細い道 → ゴールへ に 分ける。
  //   棒は 幅のある方の区間に 置く (細い高い道では はじかれたら 落ちるため)。
  //   細い道 (3.4 m) は 障害物のない「ひと息」の区間に する。
  c.addRoad(0, -126, -134, 6, 3.6);                 // 上の道 (幅)
  c.warnBand(0, -127.5, 6, 3.6);               // 上の道の 棒の 入口 (I04 3周目)
  c.addSpinBar(0, -130, 3.6, 2.0, 1.5, 0.5);        // 上の道の 低い棒 (跳べる)
  c.addRoad(0, -134, -139, 3.4, 3.6);               // 上の細路 1 (細い道)
  c.addRoad(0, -139, -146, 8.5, 3.6);               // 見晴らしの広場 (I15 2周目)
  c.addRoad(0, -146, -151, 3.4, 3.6);               // 上の細路 2 (細い道)
  c.addRoad(0, -151, -158, 9, 3.6);                 // ゴールへ (門の柱も乗る幅)
  // チェックポイントはとびの縁から 2 m 以上後ろに:
  // 縁すぐだと リスポーン (速度 0) ですぐ とび window が開き、
  // 立ちどまり とび で 穴に落ちる ループ になる (I03 で発見)
  c.addCheckpoint(0, 0, -12, 8);
  c.addCheckpoint(0, 0, -44, 6);
  c.addCheckpoint(0, 0, -75, 8);
  c.addCheckpoint(0, 0, -112, 5);
  c.addCheckpoint(0, 3.6, -126, 6);
  c.addCheckpoint(0, 3.6, -142.5, 8);               // 見晴らしの広場の真ん中 (I15 2周目)
  c.addGate(2, 8, 0, false);
  c.goalZ = -154;
  c.addGate(-156, 7, 3.6, true);
  c.length = 158;
  // 2 系統のルート (分かれ道)
  c.addRoute([
    { x: 0, z0: 0, z1: -14, y: 0 }, { x: 0, z0: -16, z1: -41, y: 0 },
    { x0: 0, x1: -2.6, z0: -42, z1: -47, y: 0 }, { x: -2.6, z0: -48, z1: -74, y: 0 },
    { x: 0, z0: -76, z1: -112, y: 0 }, { x: 0, z0: -112, z1: -126, y: 1.8 },
    { x: 0, z0: -126, z1: -156, y: 3.6 },
  ]);
  c.addRoute([
    { x: 0, z0: 0, z1: -14, y: 0 }, { x: 0, z0: -16, z1: -41, y: 0 },
    { x0: 0, x1: 2.6, z0: -42, z1: -47, y: 0 }, { x: 2.6, z0: -48, z1: -74, y: 0 },
    { x: 0, z0: -76, z1: -112, y: 0 }, { x: 0, z0: -112, z1: -126, y: 1.8 },
    { x: 0, z0: -126, z1: -156, y: 3.6 },
  ]);
  c.finish();
  return c;
}

function buildCourse3(mats, opts) {
  // おしだすろうか (~196 m): 決勝コース — 4 種類すべての障害物 + 山場
  // I15 2周目: 回廊 2 を 4 m 圧縮して 余白を作り、ゴール手前に
  //   昇り段 (3.6 → 4.8) を 足した — ゴール門が 高い 台地に 立つ。
  //   「遠くから見えるゴール」の 形を 一段 強くした。
  // I33: ゴール手前に 一番の 山場 を 作った —
  //   (1) 落ちる床の 広場 (4 行 × 3 列・全幅が 落ちる床。安全的な 縁は ない)
  //   (2) 大きな 回る棒 (len 5.0・遅い・太い) の 広場 — 昇り段の 直前。
  //   これで obstacleKinds が 4 種類すべて になる (決勝の 特別感)。
  // I33 2周目: 山場を 「最後の 舞台」に 一段 上げた —
  //   twin の 大きな 回る棒 (逆向きに 2 本・はさみ打つ) +
  //   光の 観客席 4 席 + 入口の 看板と旗 + 広場の 真上の 光の輪。
  //   障害物 4 種類 + 山場 + 演出 = 決勝コース の 特別感。
  const c = new Course(2, 'おしだすろうか', mats, opts);
  c.addRoad(0, 4, -10, 10, 0);
  // 回廊 1 (両側から壁)
  c.addRoad(0, -12, -42, 6.4, 0);
  // スタート道と回廊の間の 2 m の穴 (とびこえる隙間として登録)
  c.addGap(-10, -3.2, 3.2);
  // I20: 出る間隔を 壁ごとに ずらした (period も phase も 全部の壁で 異なる)。
  //   昔は 対の壁が 逆向き (phase + π) で 同期していたが、0.2〜0.5 s ずつ
  //   ずれさせて 「片方 → もう片方」の 波に した。period が 違うので
  //   同じ rhythm に 慣れても すぐ ずれる (学習が 効かない)。
  c.warnBand(0, -13.5, 6.4, 0);                // 回廊 1 の 入口 (I04 3周目)
  c.addPushWall(-18, 1, 0, 3.2, 2.1, 3.6, 0.0);
  c.addPushWall(-18, -1, 0, 3.2, 2.1, 3.6, 1.1);
  c.addPushWall(-26, -1, 0, 3.2, 2.1, 3.0, 2.4);
  c.addPushWall(-26, 1, 0, 3.2, 2.1, 3.2, 3.3);
  c.addPushWall(-34, 1, 0, 3.2, 2.3, 2.9, 4.6);
  c.addPushWall(-34, -1, 0, 3.2, 2.3, 3.4, 5.5);
  // 動く床の区間
  c.addMoving(0, -47, 4.0, 3.4, 0, 'x', 1.3, 1.5, 0);
  c.addMoving(0, -52.5, 4.0, 3.4, 0, 'x', 1.3, 1.5, 2.4);
  c.addMoving(0, -58, 4.0, 3.4, 0, 'x', 1.3, 1.5, 4.8);
  c.addGap(-42, -2, 2);
  c.addGap(-48.7, -2, 2);
  c.addGap(-54.2, -2, 2);
  c.addRoad(0, -59.5, -74, 6.4, 0);
  // 回廊 2 (狭い 押し出し — 両側が  slightly ずれて 出る)
  // I15 2周目: 4 m 圧縮 (-104 → -100)。壁の z も 4 m 手前に 寄せる。
  c.addRoad(0, -74, -100, 6.4, 0);
  // I20: 「同時押し出し」は やめ、対の壁を 0.15〜0.35 s ずらした。
  //    squeeze の 締まりは 残るが、両方と も 真ん中に いる 必要が ない
  //   (片方の壁が 出ている 間に 另一方の 側へ 寄って 回避できる)。
  c.warnBand(0, -75.5, 6.4, 0);                // 回廊 2 の 入口 (I04 3周目)
  c.addPushWall(-80, 1, 0, 3.2, 2.4, 2.8, 0.6);
  c.addPushWall(-80, -1, 0, 3.2, 2.4, 2.8, 1.0);
  c.addPushWall(-87, 1, 0, 3.2, 2.4, 2.7, 2.9);
  c.addPushWall(-87, -1, 0, 3.2, 2.4, 2.9, 3.2);
  c.addPushWall(-94, 1, 0, 3.2, 2.6, 2.6, 5.0);
  c.addPushWall(-94, -1, 0, 3.2, 2.6, 2.5, 5.4);
  // 昇り段 (階段)
  c.addStairs(0, -100, -114.4, 5, 0, 3.6, 12);
  c.addRoad(0, -114, -130, 6, 3.6);                 // 上の道 (幅のある道)
  c.warnBand(0, -115.5, 6, 3.6);               // 上の道の 棒の 入口 (I04 3周目)
  c.addSpinBar(0, -122, 3.6, 2.6, 2.0, 0.5);       // 上の道の 低い棒 (跳べる)
  // 分かれ道: 左右の 細い车道 (接近道と 2 m 重ねないで、上の道の縁 -130 から 続く)
  c.addRoad(-2.7, -130, -148, 3.4, 3.6);
  c.addRoad(2.7, -130, -148, 3.4, 3.6);
  c.addSpinBar(-2.7, -139, 3.6, 1.8, 1.6, 0.5);                  // 左: 低い (跳べる)
  c.addSpinBar(2.7, -139, 3.6, 2.0, -1.8, 2.0, { height: 1.7 }); // 右: 高い (潜る)
  // ゴール手前の 合流板 (车道 2 本を 1 つの 広い道に 合わせて 門の柱を 乗せる)
  c.addRoad(0, -144, -152, 10, 3.6);
  // I33: 山場 1 — 落ちる床の 広場 (4 行 × 3 列)。
  //   行: 3.4×3.4 m の 床が 3 列 (x = -3.55 / 0 / 3.55・列の継ぎ目 0.1 m は 歩ける隙間)。
  //   行と行の 穴は 1.8 m (とびこえる隙間として 登録・ジャンプ距離 約 4.5 m)。
  //   全幅が 落ちる床 なので「安全的な 縁の ルート」は ない — 乗ると 揺れて
  //   落ちる (0.9 s) → 5.5 s で 戻る。止まると 床ごと 落ちる (決勝の 山場)。
  //   チェックポイントは 入口の 2 m 後ろ (-150) に 置いてある (I03 の 不変条件)。
  c.warnBand(0, -151.5, 10, 3.6);             // 落ちる床の 広場の 入口 (I04 3周目)
  const PLAZA_XS = [-3.55, 0, 3.55];
  const PLAZA_ROW_Z = [-153.7, -158.9, -164.1, -169.3];
  for (const z of PLAZA_ROW_Z) {
    for (const x of PLAZA_XS) c.addTile(x, z, 3.4, 3.4, 3.6);
    c.addGap(z - 1.7, -5.3, 5.3);   // 行の 奥縁 (= とびの縁)
  }
  // I33: 山場 2 — 大きな 回る棒 の 広場 ( solid な道)。昇り段の 直前。
  //   len 5.0 (扫引 直径 10 m = 道の 全幅)・遅い (0.95 rad/s)・太い (0.5)。
  //   低い棒 (h 0.55) なので ジャンプで 越えられる — 「大きくて 遅い 一撃」を
  //   読み切って 跳ぶ / 払われて 吹び飛ぶ の 山場。細い道ではなく 幅のある道に
  //   置く (第 18回の 教訓: 細い高い道の 棒は 確実に 落ちる)。
  // I33 2周目: 山場 2 を 「 twin の 大きな棒」に — 逆向きに 回る 2 本の
  //   遅い 巨大な棒が はさみ打つ 広場。1 本目 (z -176.0・速さ 0.95・太さ 0.5)
  //   と 2 本目 (z -180.5・逆向き 1.25・太さ 0.44・phase ずらし)。軸の 間隔
  //   4.5 m で 2 本の 扫引円 (半径 5.0 / 4.6) が 重なり、間（ま）に 安全な
  //   窓が できる 時間が 回る — 「2 度 跳ぶ / 2 度 読む」山場。
  //   どちらも 低い棒 (h 0.55・跳べる) なので 1周目 と 同じ 読み方。
  //   棒 2 の 扫引が 昇り段 (-184 から) の 上を かすめるが、棒の 下端 (3.93)
  //   が 段の 上面 (3.9 以下) より 上なので 干渉しない (tip -185.1 で 段 0 の 上)。
  c.addRoad(0, -172.8, -184, 10.5, 3.6);
  c.warnBand(0, -175.5, 10.5, 3.6);           // twin の 大きな棒の 広場の 入口 (I04 3周目)
  c.addSpinBar(0, -176.0, 3.6, 5.0, 0.95, 0.0, { thick: 0.5 });
  c.addSpinBar(0, -180.5, 3.6, 4.6, -1.25, 2.1, { thick: 0.44 });
  // I33 2周目: 決勝の 演出 — 山場を 「最後の 舞台」に する。
  //   (a) 光の 観客席 4 席 (落ちる床の 広場と 大きな棒の 広場の 両側)。
  //       灯りの 観客 (gold・bloom が 拾う) が 沿って 山場を 見守る。
  //       addStand は 静的 → pine/banner/gold に merge され mesh は 増えない。
  //   (b) 合流板の 入口に 看板 1 + 旗 4 (山場への 入口の しるし)。
  //       sign/flag は 新しい merge 先 → 表示コースで mesh +2 (予算 300 の うち)。
  //   (c) 大きな棒の 広場の 真上に きんいろの 光の輪 ( crowned の しるし)。
  //       gold (emissive 2.6 → 輝度 1.57 > bloom 阈値) で 浮く 輪が 回る。
  //       すみれ (安全な光・I04) ではなく きんいろ (光る物/舞台の しるし)。
  c.addStand(-8.0, -161.5, 10, 2.6, 3.6, -1);
  c.addStand(8.0, -161.5, 10, 2.6, 3.6, 1);
  c.addStand(-8.3, -178.4, 8, 2.6, 3.6, -1);
  c.addStand(8.3, -178.4, 8, 2.6, 3.6, 1);
  c.addSign(4.2, -148.5, 3.6, false, -0.3);
  c.addFlag(-4.5, -145.5, 3.6, -1, 0.2);
  c.addFlag(4.5, -145.5, 3.6, 1, -0.2);
  c.addFlag(-4.5, -151.0, 3.6, -1, 0.35);
  c.addFlag(4.5, -151.0, 3.6, 1, -0.35);
  const crown = new THREE.TorusGeometry(2.4, 0.12, 8, 40);
  crown.rotateX(Math.PI / 2);            // 水平の輪 (広場の 真上から 見える)
  crown.translate(0, 3.6 + 5.2, -178.2);
  c.decor.gold.push(crown);
  // I15 2周目: ゴール手前の 昇り段 (3.6 → 4.8) — ゴール門を 高い 台地に。
  c.addStairs(0, -184, -188.8, 6, 3.6, 4.8, 4);
  // ゴールへ (門の柱も乗る幅・台地上)
  c.addRoad(0, -188.8, -196, 10, 4.8);
  c.addCheckpoint(0, 0, -12, 8);
  c.addCheckpoint(0, 0, -40, 6.4);   // とびの縁 (-42) から 2 m 後ろ
  c.addCheckpoint(0, 0, -61, 6.4);
  c.addCheckpoint(0, 0, -100, 6.4);
  c.addCheckpoint(0, 3.6, -116, 6);
  c.addCheckpoint(0, 3.6, -128, 6);   // 分かれ道の 直前 (真ん中の道)
  c.addCheckpoint(0, 3.6, -150, 8);   // I33: 落ちる床の 広場の 直前 (入口 -152 から 2 m 後ろ)
  // I33 2周目: twin の 棒 (軸 -176.0 / -180.5) の 手前 2.0 m に 下げた。
  //   軸の 真上 (0.5 m など) に 置くと リスポーンした すぐ 棒に 触る
  //   (棒の 線分は 常に 軸を 含む)。2.0 m なら 棒が 横を 向く 間 安全。
  c.addCheckpoint(0, 3.6, -174.0, 8); // I33: 大きな棒の 直前 (とびの縁 -171.0 を 越えた solid の上)
  c.addCheckpoint(0, 4.8, -190.5, 8); // I15 2周目: 昇り段の 上の ゴール道
  c.addGate(2, 8, 0, false);
  c.goalZ = -192;
  c.addGate(-194, 7.5, 4.8, true);   // 台地上的の 広い門
  c.length = 196;
  // 2 系統のルート (分かれ道)
  c.addRoute([
    { x: 0, z0: 0, z1: -42, y: 0 }, { x: 0, z0: -44, z1: -61, y: 0 },
    { x: 0, z0: -61, z1: -100, y: 0 }, { x: 0, z0: -100, z1: -114, y: 1.8 },
    { x: 0, z0: -114, z1: -128, y: 3.6 },
    { x0: 0, x1: -2.7, z0: -128, z1: -132, y: 3.6 }, { x: -2.7, z0: -132, z1: -146, y: 3.6 },
    { x0: -2.7, x1: 0, z0: -146, z1: -150, y: 3.6 }, { x: 0, z0: -150, z1: -194, y: 3.6 },
  ]);
  c.addRoute([
    { x: 0, z0: 0, z1: -42, y: 0 }, { x: 0, z0: -44, z1: -61, y: 0 },
    { x: 0, z0: -61, z1: -100, y: 0 }, { x: 0, z0: -100, z1: -114, y: 1.8 },
    { x: 0, z0: -114, z1: -128, y: 3.6 },
    { x0: 0, x1: 2.7, z0: -128, z1: -132, y: 3.6 }, { x: 2.7, z0: -132, z1: -146, y: 3.6 },
    { x0: 2.7, x1: 0, z0: -146, z1: -150, y: 3.6 }, { x: 0, z0: -150, z1: -194, y: 3.6 },
  ]);
  c.finish();
  return c;
}

export function buildCourses(opts = {}) {
  const mats = makeMaterials();
  const courses = [buildCourse1(mats, opts), buildCourse2(mats, opts), buildCourse3(mats, opts)];
  // I14: 材質は 3 コースで共有。teardown 時にdisposeCourseMaterials(courses.mats)
  // で まとめて 解放できるように 配列に 添えておく。
  courses.mats = mats;
  return courses;
}

// I14 後片付け: 共有材質 + その上の模様 (texture) をすべて解放する。
// 全コースの dispose() と 合わせて 使う (1 回だけ呼ぶこと)。
// I14 2周目: map だけでなく 材質の texture スロットを 全部 解放する。
//   道の材質は roughnessMap をもつ (回 50) ので、map だけ 解放すると
//   roughnessMap が 漏れていた。isTexture をもつ プロパティを 一般に 拾うので、
//   将来 normalMap などの スロットが 増えても 漏れない。
export function disposeCourseMaterials(mats) {
  // I14 3周目: 冪等 — 2 回目に 呼ばれても 何もしない (以前は 毎回
  //   材質と 模様を 解放して いて、teardown の 再実行で 二重解放に なっていた)。
  //   フラグは 回し終わってから 立てる (Object.keys(mats) の 回しに
  //   _disposed が 混ざらないように)。
  if (mats._disposed) return;
  for (const k of Object.keys(mats)) {
    const m = mats[k];
    if (!m) continue;
    for (const key of Object.keys(m)) {
      const v = m[key];
      if (v && v.isTexture) v.dispose();
    }
    m.dispose();
  }
  mats._disposed = true;
}

export { Course, WALL_H, WALL_T, BAR_Y, ROAD_H };