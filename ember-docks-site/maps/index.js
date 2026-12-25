// maps/index.js — マップの登録と管理 (M02 / 回 79)。G24 の台帳 (maps.js) とは別:
//   maps.js    = "画面に出す" 台帳 (名前・数字キー・準備中の札)。純粋モジュール。
//   maps/index.js = "作る" 登録 (id → ビルダー) と 切替の仕組み (MapManager)。
//
// マップの標準の形 (build(scene) が返す物 — どのマップも同じ形):
//   id            : マップの id (maps.js の台帳と同じ)
//   half          : マップの半分の一辺 (端から端まで 2*half メートル・60〜80 の範囲)
//   colliders     : 遮蔽物の一覧 (THREE.Box3 の配列。物理とボットの遮蔽物探し)
//   cover         : 遮蔽物の 一覧 ({ x, z, w, d, h, cy } の配列。回 18 / N12。
//                   colliders から maps/coverdata.js の coverFromColliders で
//                   作る (別計算しない)。ボットは 隠れる時に この 一覧を
//                   読む (world.cover)。RULES の "遮蔽物 8 つ以上" と 同じ数え方
//                   (細い物と 高すぎる物を 除く)
//   rayTargets    : 弾のレイキャスト対象メッシュ
//   minimapRects  : 小さな地図の形 ({ x, z, w, d, h } の配列)
//   slopes        : 坂の定義 (physics.js の slopeHeightAt と同じ形)
//   stairSpecs    : 階段の 寸法の 台帳 (回 93 / N04 / G26。{ stepH, stepD, stepW }
//                   の 配列。階段が 無い マップは 空配列)。値の 妥当性
//                   (1 段 0.15〜0.3 / 奥行き 0.3 以上 / 幅 1.5 以上) は
//                   tools/maps-check.mjs の 仕事 (ここは 形の だけ 見る)
//   glowMeshes    : 光る物の InstancedMesh (演出用)
//   playerSpawn   : プレイヤーの出る所 { x, z, yaw }
//   botSpawns     : ボットの出る所 ({ x, z } × 4)
//   botWaypoints  : ボットの巡回点 ([[x, z], ...] × 4。3 形の点 [x, z, y] は
//                   "高い所の巡回点" — 回 88 / G24 2 周目)
//   botClimbs     : 高い所への上り口 ({ top: [x, z, y], via: [[x, z], ...] }。
//                   回 88 / G24 2 周目: ボットは これと 巡回点を 読んで
//                   どのマップでも 高い所へ 登れる — tools/botnav-check.mjs が 検査)
//   pickups       : 体力の箱の出る所 ({ x, z } × 2 — 回 80 / M16。
//                   どのマップでも 2 つ・拾うと回復・少し経つと再出現 (RULES)。
//                   main.js は world.pickups を createPickups に渡すだけ。
//                   回 90 (M16 2 周目): 箱の 地面の 高さは world.slopes から
//                   physics.js の slopeHeightAt で 計算する (坂の 上の 箱も
//                   同じ遊び)。場所の妥当性 (内側・遮蔽物の外・spawn から
//                   離れている) は tools/maps-check.mjs と tools/pickups-check.mjs
//                   が検査する (pickups-check は 台帳駆動で 選べる全部の マップを 見る)
//   sky / hemi / sun / fog / lamps : 空と霧と明かりの設定への参照
//   dispose()     : マップが scene に足した物を全部外して dispose する
//                   (geometry / material / texture / light / fog)。
//                   実装は maps/disposekit.js の disposeTree が 1 つ
//                   (回 24: 前の版は 4 ファイルに コピーで、実は 同じでは
//                   なかった — park は texture slot を 3つ しか 処理しなかった)。
//                   多重呼び出しは 各マップの disposed フラグで 止まる。
//
// MapManager: load(id) は前のマップを必ず dispose してから新しいマップを作る。
//   回 24: build が 途中で 例外を 投げた 時 (ビルダーが 壊れた 日) も
//   scene に 途中までの 物を 残さない — build の 前に snapshot した
//   children から 増えた 物を 全部 purgeSceneAdditions で 片付けてから
//   例外を 投げ直す。build が 返した id が 依頼した id と 違う 時も
//   形の破りとして 止める (登録と 中身の 食い違いを 早く 止める)。
//   今のところ選べるマップは harbor だけ (maps.js の available) なので、
//   遊びの中でマップは替わらない。替える仕組みは "ある" のがこの回の仕事。
//
// G24 2 周目 (回 84): "どのマップも同じ形" を **実行時に強制** する。
//   load() は build の後に mapShapeProblems(world) を実行し、形の破りがあれば
//   作った物 を dispose して 例外を投げる (壊れたマップが current にならない)。
//   これで ruins / park / site を足した日に "形の破りが gameplay の奥で壊れる"
//   のではなく、load の時点で 止まる (回 2 の教訓: 別計算・暗黙の破りを 早く 止める)。
//   検査は tools/maps-check.mjs の 7 が同じ関数を使う (検査と実行が 別計算にならない)。
import * as THREE from 'three';
import { buildHarbor } from './harbor.js';
import { buildRuins } from './ruins.js';
import { buildPark } from './park.js';
import { buildSite } from './site.js';
import { purgeSceneAdditions } from './disposekit.js';
import { TITLE_ORBIT } from '../titlecam.js';

// id → ビルダー。maps.js で available: true になったマップは必ずここにも登録する
// (tools/maps-check.mjs が台帳と登録の一致を検査する)。
export const MAP_BUILDERS = {
  harbor: buildHarbor,
  ruins: buildRuins, // 回 61 / G24 2 周目: 砂の遺跡 (M03)
  park: buildPark,   // 回 65 / M07: 夕方の 公園 (噴水の 水が 動く)
  site: buildSite,   // G24 の 4 マップ目: 建築現場 (まず遊べる形だけ。鉄骨と クレーンは 宿題)
};

// 回 44 (I26 3 周目): タイトル / マップを選ぶ画面の背景カメラの "マップごとの軌道"
// の台帳。 harbor の軌道は titlecam.js の既定値 (TITLE_ORBIT) と同一の定義を 1 個だけ
// 使う (別計算をしない = 回 2 の教訓)。マップを足したらここに軌道の entry を足す:
//   tools/title-check.mjs が "選べる全部のマップに軌道がある" ことと
//   "軌道がそのマップのコリジョンの内側・一番高い物より上を回ること" を検査する
//   (台帳駆動 = maps.js の available が true になった瞬間から検査が効く)。
export const MAP_TITLE_ORBITS = {
  harbor: TITLE_ORBIT,
  // 遺跡の軌道 (回 61): 半径 27±3.5 = 23.5..30.5m (マップの内側・外周壁より内)。
  // 高低 12±2.2 = 最低点 9.8m > 一番高い物 (柱 6.0m) の上端 + 2 = 8.0m。
  // 一周 ~85s (港と同じ "ゆっくり")。startAngle は 高い午後の日の 反対側
  // (太陽 (-30,34,-20) → カメラは (0.83,0.55) 方面) から 始めて 光を 画面に 入れる。
  ruins: {
    radius: 27,
    radiusWobble: 3.5,
    radiusWobbleRate: 0.5,
    height: 12,
    bob: 2.2,
    bobRate: 0.6,
    speed: 0.074,
    lookY: 2.0,
    lookDrift: 4,
    lookDriftRateX: 0.21,
    lookDriftRateZ: 0.29,
    startAngle: 0.588,
  },
  // 公園の 軌道 (回 65 / M07): 半径 26±3 = 23..29m (マップの 内側・外周の 生け垣より 内)。
  // 高低 11±2 = 最低点 9m > 一番高い物 (東屋の 柱 4.2m) の 上端 + 2 = 6.2m。
  // 一周 ~84s (港と 同じ "ゆっくり")。startAngle は 低い夕日の 反対側
  // (太陽 (-44,15,22) → カメラは (0.89,-0.45) 方面) から 始めて 光を 画面に 入れる。
  park: {
    radius: 26,
    radiusWobble: 3,
    radiusWobbleRate: 0.5,
    height: 11,
    bob: 2,
    bobRate: 0.6,
    speed: 0.075,
    lookY: 2.0,
    lookDrift: 4,
    lookDriftRateX: 0.21,
    lookDriftRateZ: 0.29,
    startAngle: 5.82,
  },
  // 現場の 軌道 (G24 の 4 マップ目): 半径 26±3 = 23..29m (マップの 内側・仮囲いより 内)。
  // 高低 13.5±2 = 最低点 11.5m > 一番高い物 (建てかけの ビルの 骨組み 9.0m —
  // 回 "見た目 N01b" で 足した) の 上端 + 2 = 11.0m。ビルは 中心から 半径 ~22m
  // 以内なので 軌道 (23..29m) は ビルの 外を 回る (コリジョンには 入らない)。
  // 一周 ~84s (港と 同じ "ゆっくり")。startAngle は 沈んだ太陽の 反対側
  // (太陽 (-42,9,-26) → カメラは (0.85,0.53) 方面) から 始めて 光を 画面に 入れる。
  site: {
    radius: 26,
    radiusWobble: 3,
    radiusWobbleRate: 0.5,
    height: 13.5,
    bob: 2,
    bobRate: 0.6,
    speed: 0.075,
    lookY: 2.0,
    lookDrift: 4,
    lookDriftRateX: 0.21,
    lookDriftRateZ: 0.29,
    startAngle: 2.4,
  },
};

// ---- 標準の形の検査 (G24 2 周目) ----
// world (build が返した物) の形の破りを 全部 返す (空配列なら 形は正しい)。
// 見るのは "形の約束" だけ: 値の 妥当性 (spawn が 遮蔽物の 外 など) は
// tools/maps-check.mjs と tools/pickups-check.mjs の 仕事 (ここは 二重に しない)。
export function mapShapeProblems(world){
  const bad = [];
  const need = (cond, msg) => { if (!cond) bad.push(msg); };
  if (!world || typeof world !== 'object') return ['world が object でない'];
  need(typeof world.id === 'string' && world.id.length > 0, 'id は 空でない文字列');
  need(typeof world.half === 'number' && Number.isFinite(world.half) &&
    world.half >= 30 && world.half <= 40,
    'half は 30〜40 の数値 (端から端まで 60〜80 m = RULES)');
  need(Array.isArray(world.colliders) &&
    world.colliders.every(b => b instanceof THREE.Box3),
    'colliders は THREE.Box3 の配列');
  // 回 18 (N12): 遮蔽物の 一覧も マップの データ (ボットが 隠れる時に 読む)。
  // 8 つ以上 = RULES の "遮蔽物 8 つ以上" と 同じ 下限。
  need(Array.isArray(world.cover) && world.cover.length >= 8 &&
    world.cover.every(c => c &&
      Number.isFinite(c.x) && Number.isFinite(c.z) &&
      Number.isFinite(c.w) && Number.isFinite(c.d) && Number.isFinite(c.h)),
    'cover は { x, z, w, d, h } の配列 × 8 以上 (遮蔽物の一覧 = マップの データ)');
  need(Array.isArray(world.rayTargets) &&
    world.rayTargets.every(o => o && o.isObject3D),
    'rayTargets は Object3D の配列');
  need(Array.isArray(world.minimapRects) &&
    world.minimapRects.every(r => r && Number.isFinite(r.x) && Number.isFinite(r.z) &&
      Number.isFinite(r.w) && Number.isFinite(r.d) && Number.isFinite(r.h)),
    'minimapRects は { x, z, w, d, h } の配列');
  need(Array.isArray(world.slopes) &&
    world.slopes.every(s => s && Number.isFinite(s.x0) && Number.isFinite(s.x1) &&
      Number.isFinite(s.z0) && Number.isFinite(s.z1) &&
      (s.axis === 'x' || s.axis === 'z') &&
      Number.isFinite(s.y0) && Number.isFinite(s.y1)),
    'slopes は { x0, x1, z0, z1, axis, y0, y1 } の配列 (physics.js と同じ形)');
  // 回 93 (N04 / G26): 階段の 寸法の 台帳も マップの データ。
  need(Array.isArray(world.stairSpecs) && world.stairSpecs.every(s => s &&
    Number.isFinite(s.stepH) && Number.isFinite(s.stepD) && Number.isFinite(s.stepW)),
    'stairSpecs は { stepH, stepD, stepW } の配列 (階段が 無ければ 空配列)');
  // 回 95 (N06): stairSpot は 任意の マップデータ (ある時だけ 有限数でなければ
  // ならない)。main.js の stairSpotOf が 読み、点検の stairSpot(mapId) になる。
  if (world.stairSpot !== undefined && world.stairSpot !== null){
    need(Number.isFinite(world.stairSpot.x) && Number.isFinite(world.stairSpot.z) &&
      Number.isFinite(world.stairSpot.yaw),
      'stairSpot (ある時) は { x, z, yaw } の 有限数');
  }
  need(Array.isArray(world.glowMeshes), 'glowMeshes は配列');
  need(world.playerSpawn && Number.isFinite(world.playerSpawn.x) &&
    Number.isFinite(world.playerSpawn.z) && Number.isFinite(world.playerSpawn.yaw),
    'playerSpawn は { x, z, yaw }');
  need(Array.isArray(world.botSpawns) && world.botSpawns.length === 4 &&
    world.botSpawns.every(s => s && Number.isFinite(s.x) && Number.isFinite(s.z)),
    'botSpawns は { x, z } × 4 (RULES: ボット 4 体)');
  need(Array.isArray(world.botWaypoints) && world.botWaypoints.length === 4 &&
    world.botWaypoints.every(w => Array.isArray(w) && w.length >= 2 &&
      w.every(p => Array.isArray(p) && p.length >= 2 &&
        Number.isFinite(p[0]) && Number.isFinite(p[1]))),
    'botWaypoints は [x, z] × 4 組 (各 2 点以上)');
  // 回 88 (G24 2 周目 / M13): "高い所への上り口" も マップの データ。
  // ボットは 巡回点 (3 形の点) と この 上り口を 読んで どのマップでも 動ける
  // (tools/botnav-check.mjs が 動きを 検査する)。値の 妥当性 (上り口が 地面に
  // ある など) は tools/maps-check.mjs の 仕事。
  need(Array.isArray(world.botClimbs) && world.botClimbs.length >= 1 &&
    world.botClimbs.every(c => c &&
      Array.isArray(c.top) && c.top.length === 3 &&
      c.top.every(v => Number.isFinite(v)) &&
      Array.isArray(c.via) && c.via.length >= 1 &&
      c.via.every(v => Array.isArray(v) && v.length >= 2 &&
        Number.isFinite(v[0]) && Number.isFinite(v[1]))),
    'botClimbs は { top: [x,z,y], via: [[x,z],...] } × 1 以上 (高い所への 上り口)');
  need(Array.isArray(world.pickups) && world.pickups.length === 2 &&
    world.pickups.every(s => s && Number.isFinite(s.x) && Number.isFinite(s.z)),
    'pickups は { x, z } × 2 (体力の箱 = どのマップも同じ遊び)');
  // 回 24: main.js の mapInfo() が 読む 数値も 形の 約束に 入れた。
  //   stairCount / propCount は どのマップも 持つ (無ければ mapInfo が
  //   0 を 返して 点検の 数字が 静かに 狂う — 早く 止める 方が 良い)。
  need(Number.isInteger(world.stairCount) && world.stairCount >= 0,
    'stairCount は 0 以上の整数 (mapInfo().stairs の 階段の 数)');
  need(Number.isInteger(world.propCount) && world.propCount >= 0,
    'propCount は 0 以上の整数 (mapInfo().props の 小物の 数)');
  // hideouts (三方囲みの 隠れ場所) は 任意 (site は 無い)。ある時だけ 形を 見る。
  if (world.hideouts !== undefined){
    need(Array.isArray(world.hideouts) && world.hideouts.every(h => h &&
      Number.isFinite(h.x) && Number.isFinite(h.z) && typeof h.open === 'string',
      'hideouts (ある時) は { x, z, open } の配列'));
  }
  // update (毎フレームの 動き) も 任意 (park の 水 / site の クレーン)。
  if (world.update !== undefined){
    need(typeof world.update === 'function', 'update (ある時) は 関数');
  }
  need(world.sky && world.sky.isMesh === true, 'sky は Mesh (空の球)');
  need(world.hemi && world.hemi.isHemisphereLight === true, 'hemi は半球光');
  need(world.sun && world.sun.isDirectionalLight === true && world.sun.castShadow === true,
    'sun は 影を落とす平行光 (ART)');
  need(world.fog && world.fog.isFog === true, 'fog は Fog (ART: 遠くが溶ける)');
  need(Array.isArray(world.lamps) && world.lamps.every(l => l && l.isLight === true),
    'lamps は light の配列');
  need(typeof world.dispose === 'function', 'dispose がある (切替時に 全部片付ける)');
  return bad;
}

// 形の破りがあれば 例外 (mapShapeProblems と 同じ検査なので 検査と実行が ずれない)。
export function validateMapShape(world){
  const bad = mapShapeProblems(world);
  if (bad.length) throw new Error('マップが 標準の形でない: ' + bad.join(' / '));
}

export function createMapManager(scene){
  let current = null;
  let currentId = null;
  return {
    get current(){ return current; },
    get currentId(){ return currentId; },
    // id のマップを scene に作り、前のマップがあれば dispose してから返す。
    // 登録のない id は例外 (存在しないマップを作ろうとして壊れるより止める方が安全)。
    load(id){
      const build = MAP_BUILDERS[id];
      if (!build) throw new Error(`maps/index.js: マップ "${id}" のビルダーがない`);
      if (current){
        current.dispose();
        current = null;
        currentId = null;
      }
      // 回 24: build の 途中で 壊れた 時の 片付けの ため、scene の 現状を
      //   snapshot する (build が 成功 しても 形の 検査で 止まる 時に 使う)。
      const before = scene.children.slice();
      const fogBefore = scene.fog;
      let next;
      try {
        next = build(scene);
      } catch (e){
        // build が 途中で 例外を 投げた: scene に 足された 途中までの 物を
        //   全部 外して から 例外を 投げ直す (壊れた 物が current に
        //   なって "遊びの中で壊れる" のを 防ぐ — 形の 検査と 同じ 考え)。
        purgeSceneAdditions(scene, before);
        scene.fog = fogBefore;
        throw e;
      }
      // G24 2 周目: 形の検査。破りがあれば 作った物を 片付けてから 止める
      // (壊れたマップが current になって "遊びの中で壊れる" のを 防ぐ)。
      const bad = mapShapeProblems(next);
      // 回 24: 依頼した id と 作った id の 一致も 形の破りとして 見る。
      if (next && next.id !== id) bad.push(`id が "${id}" なのに build は "${next.id}" を 返した`);
      if (bad.length){
        try { next.dispose(); } catch (e){ /* 片付けの失敗は 例外を 隠さない */ }
        // dispose が 見逃した 物 (root の 外に 直接 scene へ 足した 物など)
        // も 念のため purge する (多重 dispose は 安全)。
        purgeSceneAdditions(scene, before);
        scene.fog = fogBefore;
        throw new Error(`maps/index.js: マップ "${id}" が 標準の形でない: ${bad.join(' / ')}`);
      }
      current = next;
      currentId = id;
      return current;
    },
  };
}