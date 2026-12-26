// 工場の庭 (030): 今の庭の景色と、空と光の数の表。
// build(group) … 地面 (ground.js)・町 (town.js)・動く物 (townmove.js)・煙突の煙を
//   渡された THREE.Group に入れて作り、動かすのに要る物を T で返す。
// sync(T, sim, now) … 動く物と煙を動かす (前の syncScenery の中の、その部分)。
// 毎コマ新しい物を作らない。
import * as THREE from 'three';
import { buildGround } from '../ground.js';   // 床の模様と床 (A05 2 周目)
import { buildTown, CHIMNEYS } from '../town.js';            // 町の動かない物 (012)
import { buildTownMove, syncTownMove } from '../townmove.js'; // 町の動く物 (012)

const SMOKE_PER = 7;         // 1 本の煙突の かたまり 数

// 煙突の煙 (A13): 白い丸いかたまりが升って広がり消えるを繰り返す (012: 白 #ffffff)。
function buildSmoke(group) {
  const im = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }),
    CHIMNEYS.length * SMOKE_PER
  );
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const c = new THREE.Color(0xffffff);
  for (let i = 0; i < CHIMNEYS.length * SMOKE_PER; i++) im.setColorAt(i, c);
  im.frustumCulled = false;
  group.add(im);
  return im;
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const sm = new THREE.Matrix4();
const sq = new THREE.Quaternion();
const sp = new THREE.Vector3();
const ss = new THREE.Vector3();
const scol = new THREE.Color();
const SMOKE_LIGHT = new THREE.Color(0xffffff);    // 012: 白い煙
const SMOKE_DARK = new THREE.Color(0x8a8177);    // 4 分後の濃い灰

function build(group) {
  buildGround(group);
  const town = buildTown(group);        // 柵・道・建物・煙突・木・コンテナ (012)
  const tmove = buildTownMove(group);   // フォークリフト・旗・雲の影 (012)
  const smoke = buildSmoke(group);
  return { town, tmove, smoke };
}

// sim.time と now だけで描く (計算しない)。
function sync(T, sim, now) {
  const p = Math.min(1, Math.max(0, (sim.time - 240) / 15));

  // 町の動く物 (012): フォークリフト・旗・雲の影。
  syncTownMove(T.tmove, sim, now);

  // 煙: かたまりごとに升って (loop) 広がり、しぼむ。4 分後は 濃く・大きい・横へ。
  sq.identity();
  const sizeMul = 0.6 + 0.7 * p;
  let i = 0;
  for (let ci = 0; ci < CHIMNEYS.length; ci++) {
    const cx = CHIMNEYS[ci][0], cz = CHIMNEYS[ci][1], ch = CHIMNEYS[ci][2];
    for (let k = 0; k < SMOKE_PER; k++) {
      const age = (now * 0.06 + k / SMOKE_PER + cx * 0.013 + 1) % 1;
      const shape = Math.min(1, age * 4) * (age > 0.75 ? (1 - age) / 0.25 : 1);
      const s = (0.8 + age * 2.4) * sizeMul * shape;
      sp.set(cx + age * 5 + Math.sin(age * 5 + k * 1.7) * 0.5, ch + age * 13, cz);
      ss.set(s, s, s);
      sm.compose(sp, sq, ss);
      T.smoke.setMatrixAt(i, sm);
      scol.copy(SMOKE_LIGHT).lerp(SMOKE_DARK, p);
      T.smoke.setColorAt(i, scol);
      i++;
    }
  }
  T.smoke.instanceMatrix.needsUpdate = true;
  if (T.smoke.instanceColor) T.smoke.instanceColor.needsUpdate = true;
}

export default {
  id: 'yard',
  // 空と光の数の表 (030: 前の buildScenery/syncScenery の数をそのまま写す)。
  look: {
    sky: [                          // dome の絵: [色, 場所] × 4 (天頂 → 中 → 下 → 地平)
      ['#6fa3d2', 0],              // A05 5 周目: 天頂をもう一段深く (よく晴れた昼)
      ['#9fc9e6', 0.5],            // ART「空は明るい青」
      ['#c9dbe6', 0.82],
      ['#dde5e4', 1],
    ],
    background: 0x9fc9e6,          // 明るい青の空 (ART)。dome が隠す。
    fog: { color: 0xdcedf2, near: 100, far: 240 },   // 遠くだけ霞ませる。庭の中 (60 以内) は入らない。
    late: {                        // 4 分後の色 (A13)。量は sky.js が掛ける。
      sky: 0xd9b489,               // 空の暖色 (dome と background)
      fog: 0xffe3c2,               // 霞 (遠くの工場が 暖かる)
      cloud: 0xf2e0c8,             // 雲
      amount: { bg: 0.55, dome: 0.72, fog: 0.4, cloud: 0.45 },
    },
    hemi: { sky: 0xeef6ff, ground: 0xd9cdb8, power: 1.55 },
    sun: { color: 0xfff0d0, power: 1.9, from: [-11, 26, 12] },
    clouds: true,
  },
  build,
  sync,
};