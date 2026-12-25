// 味方 (わたげ兵) と弾 (光る種) の InstancedMesh。
// 敵 (いが団) は回 109 で js/swarm.js へ切り出した (600 行の決まり)。
// createEnemies はここから再 export する (main.js とテストの import はそのまま)。
import * as THREE from 'three';
import { easeOutBack } from './fx.js';
import { GOLDEN_ANGLE } from './geom.js';
import { allyGeometry } from './soldier.js';

const MAX_ALLY = 1200;
export function createSquad(scene) {
  const mesh = new THREE.InstancedMesh(
    allyGeometry(),
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAX_ALLY
  );
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;   // 最初の update まで全 instance が原点に重なるのを防ぐ
  scene.add(mesh);

  // 個別の色 (減ってしぼむ兵を赤くするための下地)。基本は 1 体ごとの薄い
  // 色かぶり (4 周目): 暖/寒の 5 種・各 channel 0.94〜1.06 の控えめな差で
  // 群れを「コピーの集まり」ではなく「集まった兵」に見せる。しぼむ時は赤、
  // しぼみ終わりは色かぶりへ戻す。
  const TINTS_ALLY = [
    [1, 1, 1], [1.05, 1.0, 0.94], [0.95, 0.99, 1.05], [1.02, 1.02, 0.97], [0.97, 1.0, 1.02],
  ];
  const tint = new Float32Array(MAX_ALLY * 3);
  const tintCol = new THREE.Color();
  const red = new THREE.Color(2.2, 0.5, 0.5);
  for (let i = 0; i < MAX_ALLY; i++) {
    const h5 = Math.sin(i * 183.3 + 269.5) * 43758.5453;
    const t3 = (((h5 - Math.floor(h5)) * TINTS_ALLY.length) | 0) * 3;
    const c = TINTS_ALLY[t3 / 3];
    tint[i * 3] = c[0]; tint[i * 3 + 1] = c[1]; tint[i * 3 + 2] = c[2];
    tintCol.setRGB(c[0], c[1], c[2]);
    mesh.setColorAt(i, tintCol);
  }

  // 1 体ごとの事前計算 (回 76): 角度のずれ・半径・cos/sin。金の角の螺旋は
  // 有限 n で cos(a) の平均に小さい残り差がある (1200 体で約 0.06 で回 50 の
  // 許容を超えていた)。update で静的部分の平均を引いて真ん中は squadX に
  // 厳密に残す。shown に依存する波とふさは毎コマ乗算だけで再計算 (三角関数なし)。
  const jitA = new Float64Array(MAX_ALLY);
  const jitB = new Float64Array(MAX_ALLY);
  const jitC = new Float64Array(MAX_ALLY);
  const jit4A = new Float64Array(MAX_ALLY);
  const jit5A = new Float64Array(MAX_ALLY);   // 歩幅のずれ (4 周目)
  const jit6A = new Float64Array(MAX_ALLY);   // 体の揺れの位相 (4 周目)
  const angA = new Float64Array(MAX_ALLY);    // 並ぶ角度 (4 周目: 呼吸の波)
  const cosA = new Float64Array(MAX_ALLY);
  const sinA = new Float64Array(MAX_ALLY);
  const rWaveA = new Float64Array(MAX_ALLY);
  for (let i = 0; i < MAX_ALLY; i++) {
    const h = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const jit = h - Math.floor(h);
    const h2 = Math.sin(i * 311.7 + 127.1) * 43758.5453;
    const h3 = Math.sin(i * 74.7 + 269.5) * 43758.5453;
    const h4 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const h5 = Math.sin(i * 311.7 + 74.7) * 43758.5453;
    const h6 = Math.sin(i * 74.7 + 311.7) * 43758.5453;
    jitA[i] = jit;
    jitB[i] = h2 - Math.floor(h2);
    jitC[i] = h3 - Math.floor(h3);
    jit4A[i] = h4 - Math.floor(h4);
    jit5A[i] = h5 - Math.floor(h5);
    jit6A[i] = h6 - Math.floor(h6);
    const a = i * GOLDEN_ANGLE + (jit - 0.5) * 0.6;
    angA[i] = a;
    cosA[i] = Math.cos(a);
    sinA[i] = Math.sin(a);
    const r = 0.36 * Math.sqrt(Math.max(0.02, i + jit * 1.3 - 0.45));
    // 自然な均一さ (3 周目): 2 つのセクターの密度の波。周波数 4 と 2 だけ
    // (差が 1 でない) — cos(a) への射影が 0 なので真ん中は squadX のまま。
    rWaveA[i] = r * (1 + 0.10 * Math.sin(a * 4 + 1.7) * Math.sin(a * 2 - 0.6));
  }

  const dummy = new THREE.Object3D();
  let count = 10;
  // 涌び/しぼみ中の index → 開始時刻 (-1 未満は「次の update で t を入れる」目印)。
  // Map でなく固定の配列 (毎コマの新しい物の確保を無くす・I15)。INACT は「無し」。
  const INACT = -1e9;
  const spawnAt = new Float64Array(MAX_ALLY).fill(INACT);
  const dyingAt = new Float64Array(MAX_ALLY).fill(INACT);
  const SPAWN_DUR = 0.5;
  const DIE_DUR = 0.4;
  const STAGGER = 0.006;   // 涌びのずれ (1 体ごと。外側へ波のように広がる)

  // instant: 面のリセットなど、エフェクトなしで即反映
  function setCount(n, instant) {
    const old = count;
    n = Math.max(0, Math.min(MAX_ALLY, Math.round(n)));
    if (!instant && n !== old) {
      if (n > old) {
        // 増えた兵は中央から外側へ順に涌びる (わっと広がる)
        for (let i = old; i < n; i++) spawnAt[i] = -1 - (i - old) * STAGGER;
        // しぼみ途中だった兵は生き返る (色かぶりへ戻す)
        for (let i = n; i < MAX_ALLY; i++) {
          if (dyingAt[i] !== INACT) {
            dyingAt[i] = INACT;
            tintCol.setRGB(tint[i * 3], tint[i * 3 + 1], tint[i * 3 + 2]);
            mesh.setColorAt(i, tintCol);
          }
        }
      } else {
        // 減った兵としぼみ終わりの物は消す
        for (let i = n; i < MAX_ALLY; i++) spawnAt[i] = INACT;
        for (let i = n; i < old; i++) dyingAt[i] = -1;
      }
    } else if (instant) {
      for (let i = 0; i < MAX_ALLY; i++) {
        if (dyingAt[i] !== INACT) {
          tintCol.setRGB(tint[i * 3], tint[i * 3 + 1], tint[i * 3 + 2]);
          mesh.setColorAt(i, tintCol);
        }
      }
      spawnAt.fill(INACT);
      dyingAt.fill(INACT);
    }
    count = n;
  }
  function drawn() { return Math.min(count, MAX_ALLY); }

  // lean: -1〜1 の左右の傾き (動いている向きに群れが寄る・回 50)。0 で従来どおり。
  function update(t, cx, cz, lean = 0) {
    // 待ち → 開始時刻 (配列を直接走査。毎コマの確保なし)
    for (let i = 0; i < count; i++) {
      const v = spawnAt[i];
      if (v !== INACT && v < 0) spawnAt[i] = t + (-v - 1) * STAGGER;
    }
    // しぼみの待ちも配列全体を見る (しぼみは count より大きい index にある)
    for (let i = 0; i < MAX_ALLY; i++) {
      const v = dyingAt[i];
      if (v !== INACT && v < 0) dyingAt[i] = t;
    }

    const shown = drawn();
    // 増えるほど広がる (大群の迫力・I26 4 周目): x 方向へ横に広げ、道を横いっぱいに。
    // 3 周目は +0.72 止まり (1900 体ぶん) だったが、1200 体でもう一段開く
    // ように傾きを強くした (1400 体ぶん・上限 +0.88)
    const xs = 1 + Math.min(0.88, shown / 1400);
    let maxI = shown;
    for (let i = shown; i < MAX_ALLY; i++) if (dyingAt[i] !== INACT) maxI = i + 1;
    mesh.count = Math.min(maxI, MAX_ALLY);

    // 呼吸の波 (4 周目): 密度の波がゆっくり群れを巡る — 群れが「静な格子」で
    // なく「生き物のように breathe する集まり」に見える。平均には同じ波を
    // 入れるので真ん中は squadX に厳密に残る (回 76 の仕組みのまま)。
    const breath = -t * 0.6 + 1.7;
    // 静的部分 (金の角の螺旋) の平均 (回 76): 引いて真ん中は squadX に厳密に残す。
    let sumX = 0;
    for (let i = 0; i < shown; i++) {
      sumX += rWaveA[i] * (i > shown * 0.72 ? 1 - 0.28 * jit4A[i] : 1) *
        (1 + 0.06 * Math.sin(angA[i] * 3 + breath)) * cosA[i];
    }
    const meanX = shown > 0 ? sumX / shown : 0;

    for (let i = 0; i < mesh.count; i++) {
      // 丸く自然な並び: 金の角 + 1 体ごとの角度と半径のずれ (事前計算・回 76)。
      // 角度もずらすので螺旋の腕が見えず、群れが「均等な玉」ではなく
      // 「自然に集まった群れ」に見える (2 周目)。
      const jit2 = jitB[i];
      const jit3 = jitC[i];
      let r = rWaveA[i];
      if (i > shown * 0.72) r *= 1 - 0.28 * jit4A[i];   // 外縁をふさふさと (均等な円縁にしない)
      // 歩きの弾みを 1 体ごとにずらす (金の角の位相 + 歩幅も少し違う)
      const phase = i * GOLDEN_ANGLE;
      const step = Math.sin(t * (6.8 + jit2 * 1.8) + phase);
      const hopAmp = 0.085 + jit2 * 0.05;   // 弾みの高さも 1 体ごと (3 周目)
      const stride = 0.75 + jit5A[i] * 0.5; // 歩幅 (横・前後の揺れの量) も 1 体ごと (4 周目)
      let s = 1;
      let hop = 0;
      let color = null;
      if (spawnAt[i] !== INACT) {
        const e = (t - spawnAt[i]) / SPAWN_DUR;
        if (e >= 1) spawnAt[i] = INACT;
        else if (e <= 0) { s = 0; }
        else {
          s = easeOutBack(e);                  // 小さい形から弾むように大きく
          hop = Math.sin(Math.PI * e) * 0.6;   // 同時にぴょんとはねる (2 周目は一段高く)
        }
      } else if (dyingAt[i] !== INACT) {
        const e = (t - dyingAt[i]) / DIE_DUR;
        if (e >= 1) {
          dyingAt[i] = INACT;
          // 同じ index を使い直す時に赤くならないよう色かぶりへ戻す (4 周目)
          tintCol.setRGB(tint[i * 3], tint[i * 3 + 1], tint[i * 3 + 2]);
          mesh.setColorAt(i, tintCol);
        } else {
          s = Math.max(0, 1 - e * e);          // しぼんで消える
          color = red;
        }
      }
      if (color) mesh.setColorAt(i, color);
      // 呼吸の波で半径をゆっくり変える (4 周目。平均には同じ波が入っているので
      // 真ん中は squadX のまま)
      r *= 1 + 0.06 * Math.sin(angA[i] * 3 + breath);
      dummy.position.set(
        cx + (r * cosA[i] - meanX) * xs + step * 0.03 * stride * s,   // 歩くと横にわずかに揺れる
        Math.abs(step) * hopAmp * s + hop,
        cz + r * sinA[i] + step * 0.045 * stride * s                  // 前後にも揺れて「踏み出す」歩み (3 周目)
      );
      // 前 (+z へ進む向き) に少しだけ前傾して「行進」の姿勢に (2 周目)。
      // 左右に動く時は群れ全体がその方へ傾く (動かし方への応え・回 50)。
      // 4 周目: 体がゆっくり左右に揺れて「立っている群れ」ではなく「歩く群れ」に。
      dummy.rotation.set(-0.06 + step * 0.05,
        Math.sin(i * 3.1) * 0.4 + Math.sin(t * 1.3 + jit6A[i] * 6.2832) * 0.06,
        step * 0.06 - lean * 0.16);
      // 1 体ごとの体の大きさのずれ (群れが均等な玉に見えないように)
      dummy.scale.setScalar(Math.max(0, s * (0.9 + jit3 * 0.2)));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  return { setCount, update, drawn };
}

export { createEnemies } from './swarm.js';
export { createBullets } from './bullets.js';
