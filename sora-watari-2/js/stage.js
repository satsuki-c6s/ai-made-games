// 舞台: 雲海の上の浮き島ベルトウェイ。空・雲・浮石・光。
import * as THREE from 'three';
import { PAL, D, mix, shade } from './palette.js';
import { makeSkyTexture, makeMorningSkyTexture, makeNightSkyTexture, makeDaySkyTexture,
  makeDawnSkyTexture, makeMidnightSkyTexture,
  makeCloudTexture, makeGlowTexture, makeRockTexture,
  makeCloudSeaTexture, makeAbyssTexture, makeSilhouetteTexture, makeHazeTexture, SUN_DIRS } from './textures.js';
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

// 回 130 (I56): 遠くの景色を 3 段の 重なりにする —
//   近くの島 (85-150 m) / 中くらいの島 (150-230 m) / 遠くの山か雲の壁 (230-305 m)。
//   1 層 = merge した 1 mesh (1 draw call)。時間帯 6 Variants (dusk/morning/night/
//   nightSpire/day/dawn) を 起動時に 全部 作り、applyStageMood が 可視を 切り替える
//   (同時に 1 組だけ 見える → コースごとに 景色が 変わる)。点検の draw call は
//   見える 3 mesh ぶんだけ 増える (上限 300 の 十分 下)。
//   霧で 溶かす: 材質は fog 有効・fogMix は 手前 0.16 → 中 0.40 → 奥 0.66。
//   奥の層は 霧 70-95% に のっかる 薄い 幽霊 (回 69 の silB と 同じ 読み方)。
//   回 160 (I56 2周目): 前より 一段 良く —
//   (a) 手前/中 の 層も variant ごとに 変える (前は 奥の層だけ 違う 形)。
//       夜 = 霧の 谷から 刺さる 尖塔の 林 / 正午 = 石の 段 (メサ) /
//       朝 = やわらかい 雲の 丘 (dome) — 5 コースの 景色が はっきり 分かれる。
//   (b) シルエットの 模様を 時間帯ごとに 作り直す (霧の 色 = D.*Fog) —
//       前は 全部 黄昏の 霧色 だっただめ 夜と 正午の 遠景が 空と 合わなかった。
//   (c) dusk の 配置は 回 130 の 値と rng の 消費順を 同一に して ある
//       (R1 = 点検写真の 連続性 — 黄昏の 景色は 変わらない)。
//   merge の 契約 (回 28): cone/cylinder/sphere は 全部 indexed → 揃っている。
//   null ガードも 同じ (merge 失敗で ゲームを 止めない)。
//   層の spec: kind (islands/spires/domes/mesas/mix) + n + dist/y/r/h の 帯。
//   near の avoidCorridor は 帯道の 真下 (x≈0 の 走廊) を 避ける (回 130 の まま)。
//   回 190 (I56 3周目): 奥の 層を 一段 密に (n を +30〜40%) — 3 段の
//   重なりが 地平で 途切れず 読める 密度に。rng の 消費は near/mid の 後
//   (奥の ループだけ) なので 手前/中 の 配置は 無変更 (黄昏の 点検写真の
//   連続性を 守る — 目立つのは 手前/中 の 層)。さらに 層の 中で 距離で
//   溶ける 勾配を 足す (buildFarScenery の paintDepthTint — 3 段の
//   离散な fogMix ではなく 连续の 大気遠近 へ)。
const FAR_STYLES = {
  // 黄昏 — 尖塔と 鋭い 峰 (回 69 の silA/silB の 性格を 継ぐ)。
  //   数値は 回 130 の そのまま (rng の 順も 同じ → 配置が 変わらない)。
  dusk: {
    seed: 777001,
    near: {
      kind: 'islands', n: 11, dist: [85, 150], y: [-4, 8],
      r: [5, 9], hBot: [12, 26], capH: [2, 3.5], avoidCorridor: true,
      under: { n: 5, dist: [100, 170], y: [-24, -10], r: [4, 7], h: [18, 30], seg: 7 },
    },
    mid: {
      kind: 'mix', n: 10, dist: [150, 230], y: [-8, 10],
      r: [6, 12], h: [22, 45], hBot: [16, 32], capH: [2.5, 4.5], seg: 7,
    },
    far: { kind: 'peaks', n: 16, r: [22, 40], h: [45, 95], seg: 6, yBase: [-16, -10], dist: [235, 300] },
  },
  // 朝 — 雲の壁: 重なった 潰した 球の dome が 地平を 埋める (やわらかい 輪郭)。
  //   回 160: 中 層も 雲の 丘に して 3 段とも やわらかい 性格を 揃える
  //   (きえるとびいし — 落ちる 橋の 背景が 雲に 包まれる)。
  morning: {
    seed: 777002,
    near: {
      kind: 'islands', n: 9, dist: [85, 150], y: [-2, 10],
      r: [4, 8], hBot: [10, 20], capH: [2, 3], avoidCorridor: true,
      under: { n: 3, dist: [100, 170], y: [-22, -12], r: [3, 6], h: [14, 24], seg: 7 },
    },
    mid: { kind: 'domes', n: 8, dist: [150, 230], y: [-8, 4], r: [22, 40], sy: [0.32, 0.48] },
    far: { kind: 'domes', n: 22, r: [55, 85], sy: [0.30, 0.42], y: [-10, -2], dist: [240, 300] },
  },
  // 夜 — 高い 鋭い 尾根 (月光の シルエットが 夜空に 刺さる)。
  //   回 160: 手前 を 「尖塔の 林」に — 霧の 谷から 細い 尖塔が 刺さる
  //   (おしだすろうか — 決勝の 締まりに 合わせて 鋭く)。
  night: {
    seed: 777003,
    near: {
      kind: 'spires', n: 12, dist: [85, 160], y: [-26, -8],
      r: [3, 6], h: [26, 46], seg: 6, avoidCorridor: true,
    },
    mid: {
      kind: 'mix', n: 9, dist: [150, 230], y: [-8, 10],
      r: [5, 10], h: [24, 48], hBot: [14, 28], capH: [2.5, 4], seg: 7,
    },
    far: { kind: 'ridges', n: 18, r: [16, 30], h: [70, 120], seg: 5, yBase: [-16, -10], dist: [230, 295] },
  },
  // くものこうかいだん (夜・4 本目) — 夜霧に 沈む 尖塔の 林 (峰より 低く 細い)。
  //   回 160: 手前/中 も 尖塔に して 手前→奥まで 尖塔の 林
  //   (night の 手前より 高く 太く — 2本の 夜を 遠景でも 分ける)。
  nightSpire: {
    seed: 777004,
    near: {
      kind: 'spires', n: 10, dist: [85, 150], y: [-20, -4],
      r: [4, 7], h: [20, 36], seg: 7, avoidCorridor: true,
    },
    mid: { kind: 'spires', n: 8, dist: [150, 230], y: [-10, 6], r: [5, 9], h: [26, 44], seg: 7 },
    far: { kind: 'spires', n: 18, r: [10, 20], h: [30, 60], seg: 7, y: [-6, 8], dist: [230, 295] },
  },
  // 回 145 (I70): 正午 (5 本目「まひるのいしづたみ」) — いしづたみ:
  //   平らな 天板の 広い 岩の 島 (メサ) が 地平に 立つ (雲海は 正午の 明るさ)。
  //   回 160: 手前/中 も 石の 棚に して 手前→奥まで いしづたみ
  //   (まひるの 石が 空に 浮かぶ 群島に 読める)。
  day: {
    seed: 777005,
    near: {
      kind: 'mesas', n: 12, dist: [85, 150], y: [-4, 8],
      r: [5, 10], h: [8, 18], seg: 7, avoidCorridor: true,
    },
    mid: { kind: 'mesas', n: 9, dist: [150, 230], y: [-8, 10], r: [9, 16], h: [12, 26], seg: 7 },
    far: { kind: 'mesas', n: 15, r: [26, 48], h: [22, 48], seg: 7, y: [-8, 4], dist: [235, 300] },
  },
  // 回 175 (I41 3周目): 明け方 (6 本目「あけのいしづたみ」) — 石柱
  //   (columnar basalt): 背の 高い 石柱が 霧から 立つ (尖塔=cone・ドーム・
  //   メサ・峰と は 違う 形)。backlight の コースなので 地平の 光に
  //   剪影になって 立つ (手前→奥まで 石柱の 林)。
  dawn: {
    seed: 777006,
    near: {
      kind: 'columns', n: 12, dist: [85, 150], y: [-6, 10],
      r: [3, 6], h: [18, 34], seg: 7, avoidCorridor: true,
    },
    mid: { kind: 'columns', n: 9, dist: [150, 230], y: [-8, 8], r: [4, 8], h: [24, 44], seg: 7 },
    far: { kind: 'columns', n: 16, r: [8, 18], h: [30, 64], seg: 7, y: [-8, 6], dist: [235, 300] },
  },
  // 回 205 (I41 4周目): 深夜 (7 本目「よよのほしみち」) — 星の 欠片
  //   (shards): 上下に 尖った 結晶の 双錐体 が 雲の海に 浮かぶ (石柱・尖塔・
  //   メサ・峰と は 違う 形)。月光に 縁が 照らされて 星の 欠片の 林に 読める
  //   (手前→奥まで shards)。seg は 低め (5) — 鋭い 輪郭。
  midnight: {
    seed: 777007,
    near: {
      kind: 'shards', n: 11, dist: [85, 150], y: [-10, 6],
      r: [2.5, 5], h: [14, 30], seg: 5, avoidCorridor: true,
    },
    mid: { kind: 'shards', n: 9, dist: [150, 230], y: [-8, 8], r: [3, 6], h: [18, 40], seg: 5 },
    far: { kind: 'shards', n: 16, r: [6, 12], h: [26, 56], seg: 5, y: [-8, 6], dist: [235, 300] },
  },
};

// 回 160 (I56 2周目): シルエットの 霧に 溶ける 色 = 時間帯ごとの fog。
//   textures.js の makeSilhouetteTexture(fogMix, fogCol) に 渡す。
const FAR_FOG = {
  dusk: D.fog,
  morning: D.morningFog,
  night: D.nightFog,
  nightSpire: D.nightFog,
  day: D.dayFog,
  dawn: D.dawnFog,
  midnight: D.midnightFog,
};

// 乱数の 帯から 1つ (rng の 消費は 1回 — 配置の 再現を 壊さない)
function rand(rng, band) { return band[0] + rng() * (band[1] - band[0]); }

// 浮き島: 平らな 上ぶた (cylinder) + 下を 向く cone (奈落に 沈む 側)
function islandGeo(list, x, z, yTop, r, hBot, capH) {
  const cap = new THREE.CylinderGeometry(r * 0.9, r, capH, 7);
  cap.translate(x, yTop - capH / 2, z);
  const cone = new THREE.ConeGeometry(r, hBot, 7);
  cone.rotateX(Math.PI);
  cone.translate(x, yTop - capH - hBot / 2, z);
  list.push(cap, cone);
}
// 尖塔: 下を 向く cone + 上ぶた (回 69 の silA の 形)
function spireGeo(list, x, z, yTop, r, h, seg) {
  const capH = Math.max(1.2, r * 0.35);
  const cone = new THREE.ConeGeometry(r, h, seg);
  cone.rotateX(Math.PI);
  const cap = new THREE.CylinderGeometry(r * 0.82, r, capH, seg);
  cap.translate(0, h / 2 + capH / 2, 0);
  const yBase = yTop - h / 2 - capH;
  cone.translate(x, yBase, z);
  cap.translate(x, yBase, z);
  list.push(cone, cap);
}
// 遠くの 峰: 地平に 立つ cone (山)
function peakGeo(list, x, z, yBase, r, h, seg) {
  const cone = new THREE.ConeGeometry(r, h, seg);
  cone.translate(x, yBase + h / 2, z);
  list.push(cone);
}
// 雲の壁: 潰した 球 (dome) — 地平に 重なる やわらかい 盛上がり
function domeGeo(list, x, z, y, r, sy) {
  const s = new THREE.SphereGeometry(r, 10, 6);
  s.scale(1, sy, 1);
  s.translate(x, y, z);
  list.push(s);
}
// 回 145 (I70): いしづたみ (メサ) — 平らな 天板 + 下へ 細くなる 柱の 胴。
//   遠景の 島が 「山」で なく 「岩の 台地」に 読める ように する。
function mesaGeo(list, x, z, yTop, r, h, seg) {
  const capH = Math.max(2.0, r * 0.16);
  const cap = new THREE.CylinderGeometry(r * 0.92, r, capH, seg);
  cap.translate(x, yTop - capH / 2, z);
  const body = new THREE.CylinderGeometry(r * 0.96, r * 0.5, h, seg);
  body.translate(x, yTop - capH - h / 2, z);
  list.push(cap, body);
}
// 回 175 (I41 3周目): 石柱 (columnar basalt) — 上ぶたが 広い 背の 高い 石柱。
//   明け方の 遠景の 「いしづたみ」 — 尖塔 (cone)・ドーム・メサ・峰と
//   は 違う 形 ( cylinder の 胴 + やや 広い 天板)。
function columnGeo(list, x, z, yTop, r, h, seg) {
  const capH = Math.max(1.0, r * 0.22);
  const cap = new THREE.CylinderGeometry(r * 1.05, r * 0.9, capH, seg);
  cap.translate(x, yTop - capH / 2, z);
  const body = new THREE.CylinderGeometry(r * 0.82, r, h, seg);
  body.translate(x, yTop - capH - h / 2, z);
  list.push(cap, body);
}
// 回 205 (I41 4周目): 星の 欠片 (shards) — 上下に 尖った 結晶の 双錐体。
//   深夜の 遠景の 「星の 林」 — 上ぶたが 尖った 石柱 (columns) と 違う 形
//   (底が 平らで なく 下にも 尖る — 雲の海に 浮かぶ 欠片に 読める)。
//   merge の 契約 (indexed) を 守るため cone 2本で 作る。
function shardGeo(list, x, z, y, r, h, seg) {
  const upH = h * 0.62, dnH = h * 0.38;
  const up = new THREE.ConeGeometry(r, upH, seg);
  up.translate(x, y + upH / 2, z);
  const dn = new THREE.ConeGeometry(r, dnH, seg);
  dn.rotateX(Math.PI);
  dn.translate(x, y - dnH / 2, z);
  list.push(up, dn);
}

// 層を 1つ 埋める (kind ごとの 配置)。rng の 消費順を 守る —
//   dusk の spec は 回 130 の 旧コードと 同じ 順で 消費する
//   (islands: tries 回しの ang/dist → 本体の y/r/hBot/capH・
//    mix: ang/dist/yTop → 0.55 の 判定 → サイズ)。
function fillLayer(geos, rng, spec) {
  const kind = spec.kind;
  if (kind === 'islands' || kind === 'spires' || kind === 'columns' || kind === 'shards') {
    for (let i = 0; i < spec.n; i++) {
      // 近くの層: 帯道の 真下 (x≈0 の 走廊) を 避けて 両側に (avoidCorridor)
      let x = 0, z = 0;
      for (let tries = 0; tries < 8; tries++) {
        const ang = rng() * Math.PI * 2;
        const dist = rand(rng, spec.dist);
        x = Math.cos(ang) * dist;
        z = Math.sin(ang) * dist - 80;
        if (!spec.avoidCorridor || Math.abs(x) > 28) break;
      }
      if (spec.avoidCorridor && Math.abs(x) <= 28) continue;   // 走廊に 乗る ものは 省く
      if (kind === 'islands') {
        islandGeo(geos, x, z, rand(rng, spec.y), rand(rng, spec.r),
          rand(rng, spec.hBot), rand(rng, spec.capH));
      } else if (kind === 'spires') {
        spireGeo(geos, x, z, rand(rng, spec.y), rand(rng, spec.r), rand(rng, spec.h), spec.seg);
      } else if (kind === 'shards') {
        // 回 205 (I41 4周目): 星の 欠片 (深夜の near/mid 層 — avoidCorridor も 同じ)
        shardGeo(geos, x, z, rand(rng, spec.y), rand(rng, spec.r), rand(rng, spec.h), spec.seg);
      } else {
        // 回 175 (I41 3周目): 石柱 (明け方の near 層 — avoidCorridor も 同じ)
        columnGeo(geos, x, z, rand(rng, spec.y), rand(rng, spec.r), rand(rng, spec.h), spec.seg);
      }
    }
  } else if (kind === 'domes') {
    for (let i = 0; i < spec.n; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = rand(rng, spec.dist);
      domeGeo(geos, Math.cos(ang) * dist, Math.sin(ang) * dist - 80,
        rand(rng, spec.y), rand(rng, spec.r), rand(rng, spec.sy));
    }
  } else if (kind === 'mesas') {
    for (let i = 0; i < spec.n; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = rand(rng, spec.dist);
      mesaGeo(geos, Math.cos(ang) * dist, Math.sin(ang) * dist - 80,
        rand(rng, spec.y), rand(rng, spec.r), rand(rng, spec.h), spec.seg);
    }
  } else if (kind === 'mix') {
    // 尖塔と 浮き島の 混ぜ (回 130 の 中層)
    for (let i = 0; i < spec.n; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = rand(rng, spec.dist);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist - 80;
      const yTop = rand(rng, spec.y);
      if (rng() < 0.55) spireGeo(geos, x, z, yTop, rand(rng, spec.r), rand(rng, spec.h), spec.seg);
      else islandGeo(geos, x, z, yTop, rand(rng, spec.r), rand(rng, spec.hBot), rand(rng, spec.capH));
    }
  }
}

// 霧の 谷から 頂が のぞく 尖塔 (コースより 下 — 見おろしたとき 谷に 形を)。
//   near 層の 本体の 後ろに 足す (rng の 順: 本体 → under)。
function fillUnderSpires(geos, rng, spec) {
  for (let i = 0; i < spec.n; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = rand(rng, spec.dist);
    spireGeo(geos, Math.cos(ang) * dist, Math.sin(ang) * dist - 80,
      rand(rng, spec.y), rand(rng, spec.r), rand(rng, spec.h), spec.seg);
  }
}

export function buildFarScenery(scene) {
  // 回 190 (I56 3周目): 層の 中で 距離で 溶ける 勾配 (大気遠近の 连续)。
  //   各 piece の 中心 (x,z) から 輪の 中心 (0,-80) までの 距離を 帯 [d0,d1] で
  //   正規化 — 奥端は 白 (模様のまま = 層の fogMix)、手前端は 少し 締まった
  //   色 (すないろ×こんまつ 0.10 の tint — 表示空間で ~15% だけ 締まる 控えめ)。
  //   頂点色は 暗くする 向きだけ (≤1) — 新しい texture/mesh は 増やさ ない
  //   (draw call 無変更)。3 段の 离散な fogMix (0.16/0.40/0.66) が 连续の 勾配に。
  const tintNear = new THREE.Color(mix(PAL.sand, PAL.pine, 0.10));
  const WHITE = new THREE.Color(0xffffff);
  const _ctr = new THREE.Vector3();
  function paintDepthTint(geos, band) {
    const d0 = band[0], d1 = band[1];
    const col = new THREE.Color();
    for (const g of geos) {
      g.computeBoundingBox();
      g.boundingBox.getCenter(_ctr);
      const d = Math.hypot(_ctr.x, _ctr.z + 80);
      const t = Math.min(1, Math.max(0, (d - d0) / (d1 - d0)));
      col.copy(WHITE).lerp(tintNear, 1 - t);
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
  }
  // 回 160 (I56 2周目): シルエットの 模様も variant ごとに 作る —
  //   霧に 溶ける 色が 時間帯の fog と 合う (前は 全部 黄昏の 霧色)。
  //   21 枚 (7 variant × 3 層) の 64×256 canvas — メモリは 無視できる。
  const layers = {};
  const meshes = [];
  const textures = [];
  for (const key of Object.keys(FAR_STYLES)) {
    const st = FAR_STYLES[key];
    const fogCol = FAR_FOG[key] || D.fog;
    const texNear = makeSilhouetteTexture(0.16, fogCol);
    const texMid = makeSilhouetteTexture(0.40, fogCol);
    const texFar = makeSilhouetteTexture(0.66, fogCol);
    textures.push(texNear, texMid, texFar);
    const rng = mulberry32(st.seed);
    const nearGeos = [];
    const midGeos = [];
    const farGeos = [];
    fillLayer(nearGeos, rng, st.near);
    if (st.near.under) fillUnderSpires(nearGeos, rng, st.near.under);
    fillLayer(midGeos, rng, st.mid);
    // 遠くの層 (230-305 m): 峰 / 雲の壁 / 尾根 / 尖塔の林 / メサ。
    //   輪に 均等配置 (地平を 網目なく 埋める — 回 130 の まま)。
    for (let i = 0; i < st.far.n; i++) {
      const ang = (i / st.far.n) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const dist = st.far.dist[0] + rng() * (st.far.dist[1] - st.far.dist[0]);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist - 80;
      const f = st.far;
      if (f.kind === 'domes') {
        domeGeo(farGeos, x, z, rand(rng, f.y),
          rand(rng, f.r), rand(rng, f.sy));
      } else if (f.kind === 'spires') {
        spireGeo(farGeos, x, z, rand(rng, f.y),
          rand(rng, f.r), rand(rng, f.h), f.seg);
      } else if (f.kind === 'mesas') {
        mesaGeo(farGeos, x, z, rand(rng, f.y),
          rand(rng, f.r), rand(rng, f.h), f.seg);
      } else if (f.kind === 'columns') {
        // 回 175 (I41 3周目): 石柱の 林 (明け方の 奥の層)
        columnGeo(farGeos, x, z, rand(rng, f.y),
          rand(rng, f.r), rand(rng, f.h), f.seg);
      } else if (f.kind === 'shards') {
        // 回 205 (I41 4周目): 星の 欠片の 林 (深夜の 奥の層)
        shardGeo(farGeos, x, z, rand(rng, f.y),
          rand(rng, f.r), rand(rng, f.h), f.seg);
      } else {
        peakGeo(farGeos, x, z, rand(rng, f.yBase),
          rand(rng, f.r), rand(rng, f.h), f.seg);
      }
    }
    const mk = (geos, tex, name, band) => {
      paintDepthTint(geos, band);
      const geo = BufferGeometryUtils.mergeGeometries(geos);
      geos.forEach((q) => q.dispose());
      if (!geo) { console.warn('stage: ' + name + ' merge failed — skipping'); return null; }
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, fog: true, vertexColors: true }));
      mesh.name = name;
      mesh.visible = false;   // 時間帯の 可視は applyStageMood が 決める
      scene.add(mesh);
      meshes.push(mesh);
      return mesh;
    };
    layers[key] = [
      mk(nearGeos, texNear, 'far-' + key + '-near', st.near.dist),
      mk(midGeos, texMid, 'far-' + key + '-mid', st.mid.dist),
      mk(farGeos, texFar, 'far-' + key + '-far', st.far.dist),
    ];
  }
  // 初期の 可視: dusk (点検の 写真が 前々と 比べられる 形を 保つ)
  for (const m of layers.dusk) if (m) m.visible = true;
  return { layers, meshes, textures };
}

// I06 3周目: 背景の mesh たち (空・雲・海面・霧・奈落・遠景・光の粒・浮石)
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
  // 回 123 (I49): 朝と 夜の 空の 模様も 起動時に 1回だけ 作る
  //   (差し替えは map の 入れ替えだけ — 舞台は 作り直さない)。
  const skyMorningTex = makeMorningSkyTexture();
  const skyNightTex = makeNightSkyTexture();
  const skyDayTex = makeDaySkyTexture();   // 回 145 (I70): 正午の 5 本目コース用
  const skyDawnTex = makeDawnSkyTexture(); // 回 175 (I41 3周目): 明け方の 6 本目コース用
  const skyMidnightTex = makeMidnightSkyTexture(); // 回 205 (I41 4周目): 深夜の 7 本目コース用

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

  // 回 190 (I56 3周目): 地平の もや — 地平を 霧に 溶かす 雲の壁。
  //   大きな 開いた シリンダ (半径 350・内側から 見る) — 下端 (y=-50) は
  //   地平より 下へ 沈めて 雲の海と 繋げ、上端は 透明に 消える。
  //   色は applyStageMood が 時間帯ごとの fog で 染める (fog と 同じ色 =
  //   地平が 空の 霧に 溶ける)。不透明な 遠景 (230-305 m) は 深度を 書くので
  //   もや (350 m) は その 後ろに 隠れ — 島や 峰の 間 (すきま) だけを 埋める。
  //   renderOrder 1: 雲の海/海面 (透明・renderOrder 0) の 後ろに 描いて
  //   遠い 地平を 繋げる (深度テストは depthWrite=false でも 効く —
  //   不透明の 深度と 照合される)。GTAO には 出ない (bg.bg 入り — 背景)。
  const hazeTex = makeHazeTexture();
  const haze = new THREE.Mesh(
    new THREE.CylinderGeometry(350, 350, 150, 48, 1, true),
    new THREE.MeshBasicMaterial({
      map: hazeTex, transparent: true, depthWrite: false, fog: false,
      side: THREE.BackSide, color: new THREE.Color(D.fog),
    }));
  haze.position.y = 25;
  haze.name = 'haze';
  haze.renderOrder = 1;
  scene.add(haze);

  // 回 130 (I56): 遠くの景色 3 段 (近くの島 / 中くらいの島 / 遠くの山か雲の壁)
  //   × 時間帯 6 variants (回 160: 手前/中 も variant ごと・回 175: 明け方 追加)。
  //   buildFarScenery が 全部 作り、applyStageMood が
  //   可視を 切り替える (回 69 の silA/silB は ここに 置き換わった)。
  const far = buildFarScenery(scene);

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
    sky, cloud1, cloud2, sea, mist, abyss, motes, rocks,
    // 回 153 (I49 2周目): 雲の海・海面・霧の 材質 — applyStageMood が 時間帯で
    //   色を 染める (夜は 雲の海が 沈んで 光る物 が 主役に なる — 明るい所と
    //   暗い所の 差で 奥行きが 分かる)。黄昏は 白 (無染め) で 旧観のまま。
    cloudMats: [cloudMat, cloudMat2, sea.material, mist.material],
    // 回 130 (I56): 遠景 3 段 (applyStageMood が 可視を 切り替える)
    farLayers: far.layers, farTextures: far.textures,
    // 回 190 (I56 3周目): 地平の もや (applyStageMood が fog 色に 染める)
    haze, hazeTex,
    // 回 123 (I49): 時間帯の 空の 模様 (applyStageMood が 差し替える)
    skyMorningTex, skyNightTex, skyDayTex, skyDawnTex,
    // I06 2周目: GTAO の G-buffer から 除外する 舞台の mesh (光盤は buildStage が 足す)。
    //   merge 失敗で rocks / 遠景の mesh が null の 事が あるので filter。
    bg: [sky, cloud1, cloud2, mist, sea, abyss, rocks, ...far.meshes, motes, haze].filter(Boolean),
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
  // 回 179 (I44 3周目): near 100 → 122・far 320 → 344 — 点検の play 写真で
  // 中距離の 道と 走り手が 霞んで いた のを 道が 読める 範囲まで 霧を 後ろへ
  // ずらす (STAGE_MOODS.dusk と 同じ 値 — applyStageMood が 上書き する ため
  // 初期値は どちらでも 描画に 影響しない が 表と 揃えて おく)。
  scene.fog = new THREE.Fog(D.fog, 122, 344);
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
  const hemi = new THREE.HemisphereLight(PAL.violet, hemiGround, 0.40);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(D.sun, 3.00);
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
  //   回 153 (I49 2周目): 方角を 時間帯ごとに 変える (STAGE_MOODS.sunDir)。
  //   applyStageMood が この ベクトルを 書き換えるので update() は クロージャの
  //   SUN_DIR を 読み続ける (参照の 入れ替えでは 無い)。黄昏の 初期値は
  //   旧値 (36,42,58) のまま — 点検写真の 連続性。
  const SUN_DIR = new THREE.Vector3().fromArray(SUN_DIRS.dusk).normalize();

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
    // 回 153 (I49 2周目): 光の 方角 (applyStageMood が 書き換える 可変ベクトル)。
    sunDir: SUN_DIR,
    // 回 153 (I49 2周目): 雲・海面・霧の 材質 (applyStageMood が 染める)。
    cloudMats: bg.cloudMats,
    // 回 123 (I49): applyStageMood が 触る 差し替え先 (空・霧・半球光・
    //   平行光・光盤)。黄昏の 初期値は buildStage の そのまま。
    sky: bg.sky,
    hemi,
    sunDisc,
    fog: scene.fog,
    skyDuskTex: bg.sky.material.map,
    skyMorningTex: bg.skyMorningTex,
    skyNightTex: bg.skyNightTex,
    skyDayTex: bg.skyDayTex,
    skyDawnTex: bg.skyDawnTex,
    skyMidnightTex: bg.skyMidnightTex,
    // 回 130 (I56): 遠景 3 段の 時間帯 variants (applyStageMood が 可視を 替える)
    farLayers: bg.farLayers,
    // 回 190 (I56 3周目): 地平の もや (applyStageMood が fog 色に 染める)
    haze: bg.haze,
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
      // 回 123 (I49): 朝と 夜の 空の 模様も 解放 (mood によって どちらかが
      //   使われていても 漏らさない — Texture.dispose は 冪等)。
      if (bg.skyMorningTex) bg.skyMorningTex.dispose();
      if (bg.skyNightTex) bg.skyNightTex.dispose();
    if (bg.skyDayTex) bg.skyDayTex.dispose();
      // 回 175 (I41 3周目): 明け方の 模様も 解放 (同じ 流儀)
      if (bg.skyDawnTex) bg.skyDawnTex.dispose();
      // 回 205 (I41 4周目): 深夜の 模様も 解放 (同じ 流儀)
      if (bg.skyMidnightTex) bg.skyMidnightTex.dispose();
      // 回 130 (I56): 遠景 3 段の 共有 模様 (geometry/材質は bg.bg の ループで
      //   解放済み — Texture.dispose は 冪等なので 多重でも 安全)。
      for (const t of bg.farTextures) t.dispose();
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

// 回 123 (I49): コースごとの 時間帯。色は palette.js の D (5 色の mix/shade)、
//   光の 参数は ここに 1 か所。舞台は 起動時 1回だけ 作り、差し替えは
//   applyStageMood が map と 光の 参数だけ 替える (回 114 の 教訓 —
//   幾何は 一切 変えない)。env は 全時間帯 据え置き。
//   回 153 (I49 2周目): 光の 方角 (sunDir) と 雲の 染色 (cloudTint) を 追加。
//   方角を 時間帯ごとに 変えることで 「朝は 長い 影・正午は 短い 影・
//   夜は 横からの 月光」 と 読め、奥行きが 影の 差で 分かる。影の
//   フラストラム (±40 の 直交箱) は 方角が 違っても 走者の 回り 40 m を
//   覆うので 壊れない (shadow camera は focus に 追従する 作りのまま)。
//   半球光と 平行光の 比 (hemiInt/sunInt) を 0.10〜0.16 に 締めた —
//   照らされる面と 影の 面の 差を 大きくして 奥行きを 出す (回 88 の
//   「影を 一段 見える」の 続き)。霧の near も 送り出して 中距離の 輪郭を
//   残した (霞んで 一色に なる のを 防ぐ)。
//   dusk の 値は buildStage の 初期値と 同じ (点検の 写真が 前々と
//   比べられる 形を 保つ — R1 = かぜのたすきみち = 黄昏)。
export const STAGE_MOODS = {
  dusk: {
    // 回 179 (I44 3周目): 100/320 → 122/344 — 道と 走り手が 霧に 埋もれず
    // 見える 距離を 延ばす (buildStage の 初期値と 同じ。test-mood の EXP も
    // 一緒に 更新して ある)。
    fog: D.fog, fogNear: 122, fogFar: 344,
    hemiSky: PAL.violet, hemiGround: shade(PAL.sand, -0.16), hemiInt: 0.40,
    sun: D.sun, sunInt: 3.00,
    disc: D.sunDisc, discScale: 140, discOpacity: 0.75,
    sunDir: SUN_DIRS.dusk, cloudTint: 0xffffff,
  },
  morning: {
    // 朝 — 全体が 一段 明るく、地平は 薄い 桃金。霧は 少し 遠くへ
    //   (開放感)。半球光を 上げて 影の 中も 読める 明るさに。
    //   回 153: 陽は 左後ろの 低い 方角 (SUN_DIRS.morning) — 長い 影。
    fog: D.morningFog, fogNear: 105, fogFar: 340,
    hemiSky: D.morningHemiSky, hemiGround: D.morningHemiGround, hemiInt: 0.48,
    sun: D.morningSun, sunInt: 3.30,
    disc: D.morningSunDisc, discScale: 118, discOpacity: 0.62,
    sunDir: SUN_DIRS.morning, cloudTint: mix(PAL.sand, PAL.gold, 0.18),
  },
  night: {
    // 夜 — 環境は 暗く、光る物 (縁・門・頭頂の 光球) が 主役。月光も
    //   影を 落とす (影の コントラストで 奥行き)。霧は 近くへ 寄せて
    //   遠景を 深く 沈める (明るい 所と 暗い 所の 差を 大きく)。
    //   回 153: 月光は 右からの 横方角 (SUN_DIRS.night) — 横の 影が
    //   段や 障害物の 形を 読ませる。雲の海も 深い 紫砂に 染める。
    fog: D.nightFog, fogNear: 80, fogFar: 280,
    hemiSky: D.nightHemiSky, hemiGround: D.nightHemiGround, hemiInt: 0.22,
    sun: D.nightSun, sunInt: 1.90,
    disc: D.nightSunDisc, discScale: 66, discOpacity: 0.90,
    sunDir: SUN_DIRS.night, cloudTint: mix(PAL.pine, PAL.violet, 0.30),
  },
  // 回 145 (I70): 正午 (day) — 5 本目の コース「まひるのいしづたみ」の 時間帯。
  //   3 時間帯で 一番 明るい。空は 深い 青、地平は 薄い periwinkle。
  //   霧は 一番 遠く (晴れた 空気)。半球光と 平行光は 強い が
  //   exposure は 0.70 のまま (床の 白飛びに 注意)。
  //   回 153: 陽は 高い 真上 (SUN_DIRS.day) — 短い 影と 強い 上面の 差。
  day: {
    fog: D.dayFog, fogNear: 110, fogFar: 360,
    hemiSky: D.dayHemiSky, hemiGround: D.dayHemiGround, hemiInt: 0.54,
    sun: D.daySun, sunInt: 3.50,
    disc: D.daySunDisc, discScale: 96, discOpacity: 0.50,
    sunDir: SUN_DIRS.day, cloudTint: shade(PAL.sand, 0.04),
  },
  // 回 175 (I41 3周目): 明け方 (dawn) — 6 本目の コース「あけのいしづたみ」。
  //   冷たい 青緑の 天頂 → 薄い 金サンゴの 地平。陽は 左前の 低い 方角
  //   (SUN_DIRS.dawn) — 唯一の backlight (他は 後ろ/上)。明るさは
  //   夜と 黄昏の 間 (夜が 明けてくる 時間)。霧は 黄昏より 少し 遠く。
  dawn: {
    fog: D.dawnFog, fogNear: 95, fogFar: 300,
    hemiSky: D.dawnHemiSky, hemiGround: D.dawnHemiGround, hemiInt: 0.34,
    sun: D.dawnSun, sunInt: 2.60,
    disc: D.dawnSunDisc, discScale: 110, discOpacity: 0.68,
    sunDir: SUN_DIRS.dawn, cloudTint: mix(PAL.sand, PAL.pine, 0.45),
  },
  // 回 205 (I41 4周目): 深夜 (midnight) — 7 本目の コース「よよのほしみち」。
  //   夜より一段 深い 紫砂 — 星と 月が 主役。月は 高い 前上
  //   (SUN_DIRS.midnight) — 鋭い 影が 段と 障害物の 形を 読ませる。
  //   霧は 夜より 少し 遠く (月の 光で 中距離の 輪郭を 残す)。
  midnight: {
    fog: D.midnightFog, fogNear: 88, fogFar: 290,
    hemiSky: D.midnightHemiSky, hemiGround: D.midnightHemiGround, hemiInt: 0.18,
    sun: D.midnightSun, sunInt: 1.50,
    disc: D.midnightSunDisc, discScale: 58, discOpacity: 0.95,
    sunDir: SUN_DIRS.midnight, cloudTint: mix(PAL.pine, PAL.violet, 0.40),
  },
};

// 時間帯の 差し替え (空の map・霧・半球光・平行光・光盤の 5 つだけ)。
//   回 130 (I56): 遠景 3 段の 可視も 切り替える (farKey が 無い 呼び出しは
//   mood と 同じ variant — test-mood の 代用 stage は farLayers を 持たない)。
//   未知の mood は dusk に 落とす (安全側)。stage は buildStage の 戻り値。
export function applyStageMood(stage, mood, farKey) {
  const m = STAGE_MOODS[mood] || STAGE_MOODS.dusk;
  const key = STAGE_MOODS[mood] ? mood : 'dusk';
  const tex = mood === 'morning' ? stage.skyMorningTex
    : mood === 'night' ? stage.skyNightTex
    : mood === 'day' ? stage.skyDayTex
    : mood === 'dawn' ? stage.skyDawnTex
    : mood === 'midnight' ? stage.skyMidnightTex
    : stage.skyDuskTex;
  if (tex && stage.sky.material.map !== tex) {
    stage.sky.material.map = tex;
    stage.sky.material.needsUpdate = true;
  }
  // 回 130 (I56): 遠くの景色 — 1 組だけ 見える (コースごとに 景色が 変わる)
  if (stage.farLayers) {
    const want = farKey && stage.farLayers[farKey] ? farKey : key;
    for (const k of Object.keys(stage.farLayers)) {
      for (const mesh of stage.farLayers[k]) if (mesh) mesh.visible = (k === want);
    }
  }
  stage.fog.color.set(m.fog);
  stage.fog.near = m.fogNear;
  stage.fog.far = m.fogFar;
  stage.hemi.color.set(m.hemiSky);
  stage.hemi.groundColor.set(m.hemiGround);
  stage.hemi.intensity = m.hemiInt;
  stage.sun.color.set(m.sun);
  stage.sun.intensity = m.sunInt;
  // 回 153 (I49 2周目): 光の 方角 と 雲の 染色 — 代用 stage (番人の mkStage) が
  //   持たない 場合は 黙って 飛ばす (guard)。
  if (stage.sunDir && m.sunDir) stage.sunDir.fromArray(m.sunDir).normalize();
  if (stage.cloudMats) {
    for (const mat of stage.cloudMats) mat.color.set(m.cloudTint);
  }
  // 回 190 (I56 3周目): 地平の もやも 時間帯の fog 色に 染める (代用 stage は
  //   haze を 持たない — guard)。fog と 同じ色なので 地平が 空の 霧に 溶ける。
  if (stage.haze) stage.haze.material.color.set(m.fog);
  // 光盤は 黄昏と同じ 1.5 倍 (bloom 阈値 0.85 を 超える 輝度を 保つ)
  stage.sunDisc.material.color.set(m.disc).multiplyScalar(1.5);
  stage.sunDisc.scale.set(m.discScale, m.discScale, 1);
  stage.sunDisc.material.opacity = m.discOpacity;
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