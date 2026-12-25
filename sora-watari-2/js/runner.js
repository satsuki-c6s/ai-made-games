// 走り手ホタルコの見た目 (★ 外からの指示 12-12 12:3x で 形を 作り替えた):
//   部品のはずし = 頭 (頭頂の 光球・きんいろ ×2.2 で bloom が 拾う) /
//   体 (上下 2 つの 四角すいを 合わせた 八面体・高さ:幅 ≈ 1.6:1 の 半透明の 殻 +
//   中の 光る 核) / 手足 (体から 離れて 浮く 小さな 三角の 結晶 4 つ・体には つながらない)
//   / 飾り (体を 周る 欠片 1〜3 枚・I09 2周目)。
//   付けない物: カプセル形・豆形・ゼリー形の体 / 襟巻き / マント / 布の 飾り / 顔の 帯。
// 24 人の 見分け: 殻と 核の 体色 (palette.runnerColor) + 結晶の 差し色 (runnerAccent) +
//   体格の ばらつき (体の 高さ・幅・結晶の 大きさ・浮く 広さ・光球の 大きさ) +
//   周る 欠片 (飾り) の 枚数・傾き・速さ (I09 2周目: 1〜3 枚が 体を 周る) +
//   影の ばらつき (体の x 幅 fx・z 奥行き fz・I09 3周目: 色と 違う 輪郭の channel)。
// 回 95 (I09 3周目): 殻を一段 -solid に (opacity 0.55 → 0.66) — 点検の 写真で
//   体が 霞んで 読めていなかった のが 原因。殻が 濃く なった 分は 核の 倍率
//   2.4 → 3.0・核の 大きさ 0.55 → 0.60 で 「中が 光る」を 保つ (殻の 透かし
//   0.34 × 3.0 ≈ 従来の 0.45 × 2.4)。結晶 0.85 → 0.92・欠片 0.9 → 0.95 で
//   手足と 飾りの 輪郭を 読ませる。
// draw call: 殻 1 + 核 1 + 結晶 1 (24×4 instance) + 光球 1 + 周る 欠片 1 (24×3) = 5。
import * as THREE from 'three';
import { PAL, runnerColor, runnerAccent } from './palette.js';

const N_MAX = 24;

// 体格のばらつき (i から決定的に)。画面上の輪郭が色と違って読めるようにする。
// I09 2周目: 幅 (w)・結晶の 縦の 伸び (cl)・周る 欠片 (oc/or/ot/os/op) を 足した。
function variant(i) {
  return {
    h: 0.94 + ((i * 5) % 7) / 7 * 0.08,        // 体の高さ 0.94..1.02 (背丈 budget のため控えめ)
    w: 0.92 + ((i * 17) % 5) / 5 * 0.16,       // 体の幅 0.92..1.08 (輪郭の 太さ)
    // I09 3周目: 影の ばらつき — 八面体の 断面を x/z で 別々に 細く/太く。
    //   色が 読めない 距離でも 輪郭の 形で 見分けられる channel (fx 5 種・fz 7 種)。
    fx: 0.94 + ((i * 7) % 5) / 5 * 0.12,       // 体の x 幅 0.94..1.06
    fz: 0.94 + ((i * 29) % 7) / 7 * 0.12,      // 体の z 奥行き 0.94..1.06
    cs: 0.88 + ((i * 11) % 6) / 6 * 0.28,      // 結晶の大きさ 0.88..1.16
    cl: 0.85 + ((i * 19) % 6) / 6 * 0.40,      // 結晶の縦の伸び 0.85..1.25 (尖り)
    sp: 0.85 + ((i * 13) % 9) / 9 * 0.30,      // 結晶が 浮く 広さ 0.85..1.15
    ob: 0.92 + ((i * 3) % 5) / 5 * 0.16,       // 頭頂の光球の大きさ 0.92..1.08
    // 周る 欠片 (飾り): 1〜3 枚・半径・傾き・速さ・位相 (i から決定的)
    oc: 1 + (i % 3),                           // 枚数 1..3
    or: 0.46 + ((i * 23) % 5) / 5 * 0.14,      // 軌道半径 0.46..0.60 (殻の外を 周る)
    ot: ((i * 29) % 7) / 7 * 0.9 - 0.45,       // 軌道面の傾き -0.45..0.45 rad
    os: 0.9 + ((i * 31) % 5) / 5 * 0.9,        // 速さ 0.9..1.8 rad/s
    op: ((i * 37) % 10) / 10 * Math.PI * 2,    // 位相
  };
}

export class RunnerVisuals {
  constructor(scene, count) {
    this.count = count;
    this._scene = scene;   // I14: dispose で 外すために 覚えておく
    // 背丈のbudget: 高い回る棒の下端 1.54 m の下を潜り抜けるので、
    // 頭のてっぺん (光球の上面) は ~1.50 m に収める。
    //   体: 八面体 (半径 0.30 → 幅 0.60) を Y 1.6 倍 → 高さ 0.96。中心 y 0.66 →
    //   上面のてっぺん ~1.14。光球の中心 ~1.31 + bob 0.03 + 半径 ~0.10 → ~1.44 < 1.50。
    const bodyGeo = new THREE.OctahedronGeometry(0.30, 0);   // 上下 2 つの 四角すい
    const coreGeo = new THREE.OctahedronGeometry(0.165, 0);  // 中の 光る 核
    const crystalGeo = new THREE.TetrahedronGeometry(0.105, 0);  // 三角の 結晶
    const orbGeo = new THREE.SphereGeometry(0.09, 10, 8);
    const shardGeo = new THREE.OctahedronGeometry(0.055, 0);     // 周る 欠片 (飾り)

    // 殻: 半透明 (opacity 0.55)・depthWrite を 消して 中の 核を 透かす。
    //   核は 不透明なので 不透明パスで 先に 描かれ、殻が その上に 混ざる →
    //   「半透明で、中が 光る」が 深度順の 細工なしに 成り立つ。
    // I22 2周目: roughness を 一段 締めて envMapIntensity を 上げる —
    //   染色された 環境 (黄昏の 色) の 鏡面が 結晶に 乗って 「硬的な 光」になる。
    //   半透明 (opacity) は 据え置きなので 「半透明で、中が 光る」は 崩れない。
    // 回 95 (I09 3周目): opacity 0.55 → 0.66。点検の 写真 (title/start) で
    //   24 人が 部品の 集まりに 読めていた のが 原因 — 殻の シルエットが 霞んで
    //   いた。0.66 でも 「半透明で、中が 光る」は 核の 倍率 3.0 で 保つ (下参照)。
    const shellMat = new THREE.MeshStandardMaterial({
      transparent: true, opacity: 0.66, depthWrite: false,
      roughness: 0.28, metalness: 0.05, envMapIntensity: 1.05,
    });
    // 核: basic の 体色 ×3.0 (linear)。輝度は accent ではなく 体色で 決めるので
    //   暗い 体色の 走り手も 中の 光は 消えない (光の 精霊なので)。
    //   回 95: 殻が 濃く なって 透かし (1-opacity) が 0.34 に 下がった 分を
    //   2.4 → 3.0 で 補う (0.34 × 3.0 ≈ 0.45 × 2.4 = 従来の 透かし 核の 明るさ)。
    const coreMat = new THREE.MeshBasicMaterial();
    // 結晶: 半透明の 結晶 (差し色)。殻より やや 濃く して 輪郭を 読ませる。
    // 回 95: 0.85 → 0.92 — 手足の 結晶の 輪郭を 一段 読ませる (結晶らしさ)。
    const crystalMat = new THREE.MeshStandardMaterial({
      transparent: true, opacity: 0.92,
      roughness: 0.2, metalness: 0.15, envMapIntensity: 1.3,
    });
    // 頭頂の光球 (I07): basic の きんいろ を 2.2 倍 (linear) にして bloom 阈値 0.85 を
    // 超える輝度 (1.33) にする。Hex のままだと輝度 0.60 で bloom にかからなかった。
    const orbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(PAL.gold).multiplyScalar(2.2),
    });
    // 周る 欠片 (I09 2周目・飾り): 結晶より 一回り 小さく・やや 硬い 光沢。
    //   形 (八面体) と 動き (周る) で 手足の 結晶と 混同しない。
    // 回 95: 0.9 → 0.95 — 飾りの 欠片の 輪郭を 読ませる (結晶より やや 硬い 光沢)。
    const shardMat = new THREE.MeshStandardMaterial({
      transparent: true, opacity: 0.95,
      roughness: 0.26, metalness: 0.25, envMapIntensity: 1.4,
    });
    // I07 2周目: 光球の 呼吸 の ために 基準色 (倍率 なし)を 覚えておく。
    //   setOrbGlow(k) で 倍率 2.2 × k を 書き換える (main.js の updateGlowPulse)。
    this._orbBase = new THREE.Color(PAL.gold);

    this.body = new THREE.InstancedMesh(bodyGeo, shellMat, count);
    this.core = new THREE.InstancedMesh(coreGeo, coreMat, count);
    this.orb = new THREE.InstancedMesh(orbGeo, orbMat, count);
    // 結晶 4 つ (上 2 = 腕の 役 / 下 2 = 脚の 役) は 同じ geometry + material なので
    // 1 つの InstancedMesh に まとめる (instance i*4+k)。
    this.crystal = new THREE.InstancedMesh(crystalGeo, crystalMat, count * 4);
    // 周る 欠片 3 つ (instance i*3+k) — 枚数が 人ごとに 違う ので 余った 枠は
    //   scale 0 に して 隠す (draw call は 1 のまま)。
    this.orbit = new THREE.InstancedMesh(shardGeo, shardMat, count * 3);

    for (const m of [this.body, this.core, this.orb, this.crystal, this.orbit]) {
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
    }
    // 影は 殻だけ (八面体の 影が 走者の 輪郭を 地面に 描く)。核・結晶・光球は
    // 光る物なので 影を 落とさない (浮遊結晶の 影は 床の 模様と 混ざって 読めない)。
    this.body.castShadow = true;
    this._meshes = [this.body, this.core, this.orb, this.crystal, this.orbit];
    // 殻・核に体色、結晶と 周る 欠片に差し色
    this.body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.core.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.crystal.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 4 * 3), 3);
    this.orbit.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3 * 3), 3);

    // 体格のばらつき (setColors の前に作っておく)
    this.variants = [];
    for (let i = 0; i < count; i++) this.variants.push(variant(i));

    // 各部品の作業用 Object3D (行列計算のみ・scene には入れない)
    this._root = new THREE.Object3D();
    this._parts = {};
    for (const k of ['body', 'core', 'orb', 'cr0', 'cr1', 'cr2', 'cr3', 'shard']) {
      const o = new THREE.Object3D();
      this._parts[k] = o;
    }
    this._m = new THREE.Matrix4();
  }

  // I07 2周目: 頭頂の 光球の 呼吸 — main.js の updateGlowPulse が 毎フレーム 呼ぶ。
  //   k=1 が 基準 (×2.2 → 輝度 1.33)。呼吸の 谷 (k=0.92 → 1.22) も bloom
  //   阈値 0.85 より上 に 残るので 光は 消えない。24 人ぶんの 光が いっしょに
  //   脈打つ ので 1回 の color 書き換え だけで 足りる (shared material)。
  setOrbGlow(k) {
    this.orb.material.color.copy(this._orbBase).multiplyScalar(2.2 * k);
  }

  // I14 後片付け: geometry・材質を解放して scene から外す (使い回し设计なので
  // 通常は 呼ばない。将来 走り手を 作り直すと き 破棄 経路が これ)。
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (const m of this._meshes) {
      m.dispose();               // instanceMatrix / instanceColor の解放
      m.geometry.dispose();
      m.material.dispose();
      this._scene.remove(m);
    }
    this._meshes.length = 0;
  }

  // kit: [{color, accent}] (makeRunnerColors の返り値)
  setColors(kit) {
    const set = (mesh, idxs, c) => {
      for (const j of idxs) mesh.instanceColor.setXYZ(j, c.r, c.g, c.b);
    };
    for (let i = 0; i < this.count; i++) {
      const { color, accent } = kit[i];
      set(this.body, [i], color);
      // 核は 体色を 3.0 倍 (linear) — 半透明の 殻の 中が 光る 根拠 (回 95: 殻 0.66 用)。
      const cc = (this._tmpC || (this._tmpC = new THREE.Color())).copy(color).multiplyScalar(3.0);
      set(this.core, [i], cc);
      // 結晶は 差し色を 1.35 倍 (明るい accent は 結晶として 読める)
      const ac = (this._tmpC2 || (this._tmpC2 = new THREE.Color())).copy(accent).multiplyScalar(1.35);
      set(this.crystal, [i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3], ac);
      // 周る 欠片も 同じ 差し色 (形と 動きで 見分ける)
      set(this.orbit, [i * 3, i * 3 + 1, i * 3 + 2], ac);
    }
    for (const key of ['body', 'core', 'crystal', 'orbit']) {
      this[key].instanceColor.needsUpdate = true;
    }
  }

  // runners: [{pos, yaw, state, animPhase, visible, scale, ...}]
  update(runners) {
    const P = this._parts;
    for (let i = 0; i < this.count; i++) {
      const r = runners[i];
      if (!r || !r.visible) {
        // 見えない人は遠ざけておく
        this._m.makeScale(0, 0, 0);
        this.body.setMatrixAt(i, this._m);
        this.core.setMatrixAt(i, this._m);
        this.orb.setMatrixAt(i, this._m);
        for (let k = 0; k < 4; k++) this.crystal.setMatrixAt(i * 4 + k, this._m);
        for (let k = 0; k < 3; k++) this.orbit.setMatrixAt(i * 3 + k, this._m);
        continue;
      }
      const sc = r.scale || 1;
      const v = this.variants[i];
      // root: 位置と向き (はじかれた時の回転もここで作る)
      const root = this._root;
      root.position.copy(r.pos);
      root.position.y += r.yOff || 0;
      this._e = this._e || new THREE.Euler();
      this._e.set(r.leanX || 0, r.yaw, r.leanZ || 0, 'YXZ');
      root.rotation.copy(this._e);
      root.scale.setScalar(sc);
      root.updateMatrix();

      const t = r.animPhase || 0;
      const st = r.state;
      const sp = r.sp || 0;
      const velY = r.velY || 0;
      const runAmt = Math.max(0, Math.min(1, (sp - 0.4) / 4.5));  // 0=立ちどまり・1=全速
      const running = st === 'run' && r.onGround && runAmt > 0.02;
      const hit = st === 'hit';
      const getup = st === 'getup';
      const diving = st === 'dive';
      const air = !r.onGround && !hit && !getup;
      // 起き上がりの 進行: 0=落ちたばかり (伏せ) → 1=立った。
      // I17 2周目: 2段階 — まず 腕が 地面を 押す (gu)、体が その 半拍 おくれて
      //   上がる (gBody)。どちらも smoothstep で 加速/減速 を つける。
      const guRaw = getup
        ? 1 - Math.max(0, Math.min(1, (r.stateT || 0) / Math.max(0.01, r.stateDur || 0.5)))
        : 1;
      const gu = guRaw * guRaw * (3 - 2 * guRaw);
      const gb = Math.max(0, Math.min(1, (guRaw - 0.15) / 0.85));
      const gBody = gb * gb * (3 - 2 * gb);
      // I54 3周目 (回 189): 起き上がり の 慣性 — 頭頂の 光球は 体が 上がるのに
      //   半拍 おくれて 上がる (ぐRaw の 窓を 0.22 から 始める)。 guRaw=1 で
      //   ちょうど 収束する (背丈の budget・test-runneranim の サンプリング点
      //   0.5/0.25/0 では 窓の 外か 収束点 — 無影響)。
      const gOrbRaw = getup ? Math.max(0, Math.min(1, (guRaw - 0.22) / 0.78)) : 1;
      const gOrb = gOrbRaw * gOrbRaw * (3 - 2 * gOrbRaw);
      const sq = Math.min(1, (r.landT || 0) / 0.22);   // 着地つぶれ (I03)
      const flail = Math.sin(t * 13);                  // はじかれて回る时 の 手足りの はじけ
      // I17 2周目: はじかれ終盤 (stateT が 0 へ 減る) で ばたばたを 収束させる。
      //   「回って いる うちに 力が 抜けて 起き上がる 支度」が 読める。
      const hitFade = hit ? Math.max(0.35, Math.min(1, (r.stateT || 0) / 0.3)) : 1;

      // 体 (八面体): 走る時は上下に揺れる (量 ∝ 速さ)・着地 then つぶれる・
      //   倒れている時は 低く 伏せる・はじかれた時 は 少し 前傾 (回転は root の leanZ)
      const bodyBob = running
        ? Math.abs(Math.sin(t * 9)) * 0.05 * runAmt
        : Math.sin(t * 2.2 + i) * 0.012 + 0.012;      // 立ちどまり: 呼吸の ような 揺れ
      let bodyY = 0.66 + bodyBob - sq * 0.16;
      // I54 2周目 (回 158): 起き上がり の 最後 18% で 小さな 上書き (pop) —
      //   「勢いよく 立ち上がる」が 見える。guRaw=1 (站立) では sin(π)=0 で
      //   ちょうど 元の 高さ に 収束する (背丈の budget は 無変更 —
      //   run の 上書き 0.05 より 低い だけ)。test-runneranim の 第5節も
      //   サンプリング点 (stateT 0.5/0.25/0) では pop=0 で 無影響。
      const gPop = getup
        ? 0.05 * Math.sin(Math.max(0, Math.min(1, (guRaw - 0.82) / 0.18)) * Math.PI)
        : 0;
      if (getup) bodyY = 0.44 + (0.66 - 0.44) * gBody - sq * 0.1 + gPop;
      const sqY = 1 - 0.26 * sq;               // つぶれ跟着地での光球の高さ追従
      P.body.position.set(0, bodyY, 0);
      // 空中: 上昇中は 少し 前傾 (つめ)、下降では ほぼ 縦 (着地 構え)
      const tuck = Math.max(-1, Math.min(1, velY * 0.08));   // >0 上昇・<0 下降
      let bodyRX = running ? 0.06 + 0.12 * runAmt
        : (air ? (diving ? 0.85 : -0.02 - Math.max(0, tuck) * 0.1) : 0.02);
      if (getup) bodyRX = 1.15 * (1 - gBody) + 0.1 + 0.12 * gPop;   // I54 3周目: 立ち上がりの 一瞬の つめ (走り出す 構え)
      // I17 2周目: はじかれの 体はグラグラ (回転に 追いつめる 不安定さ)。
      if (hit) bodyRX = 0.25 + Math.sin(t * 11) * 0.12 * hitFade;
      // 走る時 の 横の 揺れ (I09 2周目): 結晶が 腕/脚を 振るのと 同期した
      //   小さな roll — 横顔で「走っている」が 読める。
      //   I17 2周目: はじかれでも グラグラ 揺らす (収束は hitFade)。
      const rollZ = running ? Math.sin(t * 9) * 0.05 * runAmt
        : (hit ? Math.sin(t * 13 + 1) * 0.18 * hitFade : 0);
      // I17 2周目: 走る時 の yaw ねじれ — 歩調と 同期した 小さな ねじり。
      //   roll と 合わせて 後ろ/横 からの 視点でも「走っている」が 読める。
      const yawSway = running ? Math.sin(t * 9) * 0.07 * runAmt : 0;
      P.body.rotation.set(bodyRX, yawSway, rollZ);
      // I09 3周目: x/z に 影の ばらつき (fx/fz) を 乗せる — 断面の 形で 見分ける。
      P.body.scale.set((1 + 0.18 * sq) * v.w * v.fx, (1 - 0.26 * sq) * v.h, (1 + 0.18 * sq) * v.w * v.fz);
      P.body.updateMatrix();
      this._m.multiplyMatrices(root.matrix, P.body.matrix);
      this.body.setMatrixAt(i, this._m);
      // 核は 殻の 中に (同じ 姿勢・0.55 倍) — 中が 光る 核。
      //   走る時 は 呼吸の ように 脈打つ (I09 2周目・結晶の 振り子と 位相を ずらす)。
      const corePulse = running ? 1 + 0.06 * Math.sin(t * 9 + 1.2) : 1 + 0.03 * Math.sin(t * 2.2 + i);
      P.core.position.copy(P.body.position);
      P.core.rotation.copy(P.body.rotation);
      P.core.scale.set(0.60 * (1 + 0.18 * sq) * v.w * v.fx * corePulse,
        0.60 * (1 - 0.26 * sq) * v.h * corePulse,
        0.60 * (1 + 0.18 * sq) * v.w * v.fz * corePulse);
      P.core.updateMatrix();
      this._m.multiplyMatrices(root.matrix, P.core.matrix);
      this.core.setMatrixAt(i, this._m);

      // 頭頂の光球: ふわふわ (八面体の てっぺん の 上)。第2高調波を 足して
      //   機械的な 1 周期では なく ふわふわに (I09 2周目)。
      // I54 3周目 (回 189): 起き上がり中 は 体が 上がるのに おくれて 上がる
      //   (慣性 — 「光が 追いついて くる」が 起き上がり の 一部に なる)。
      const orbBob = Math.sin(t * 3 + i) * 0.03 + Math.sin(t * 5.3 + i * 2.1) * 0.012;
      const orbBaseY = getup ? 0.44 + (0.66 - 0.44) * gOrb - sq * 0.1 : bodyY;
      P.orb.position.set(0, orbBaseY + 0.48 * v.h * sqY + 0.16 + orbBob, 0);
      P.orb.rotation.set(0, 0, 0);
      P.orb.scale.setScalar(v.ob);
      P.orb.updateMatrix();
      this._m.multiplyMatrices(root.matrix, P.orb.matrix);
      this.orb.setMatrixAt(i, this._m);

      // 浮く 三角の 結晶 4 つ (体から 離れて・つながらない):
      //   上 2 (cr0/cr1) = 腕の 役・下 2 (cr2/cr3) = 脚の 役。
      //   走る: 上は 前後へ 振る・下は 逆向き / ジャンプ: 上昇は 体へ つめる・
      //   下降は 開いて 前へ / 飛び込み: 後ろへ 流す / はじかれ: ばたばた /
      //   起き上がり: 低い・近い 所から 开いて 立つ / ゴール: 上2が 手を 振る。
      // I17 2周目: 最高点の 浮遊量 (|velY| が 小さい 間だけ 1 へ 近づく)
      const apex = (air && Math.abs(velY) < 2.5) ? 1 - Math.abs(velY) / 2.5 : 0;
      const spread = v.sp * (air ? (tuck > 0 ? 0.62 : 1.08) * (1 + 0.12 * apex) : 1)
        * (getup ? 0.55 + 0.45 * gu + 0.06 * gPop : 1);   // I54 3周目: 立ち上がりの 一瞬 開き過ぎ (gPop と 同窓 — guRaw=1 で 収束)
      let pumpU = 0, pumpL = 0;                 // 上/下 の 前後 (z)
      let liftU = 0, liftL = 0;                 // 上/下 の 上下 (y)
      if (getup) {
        // I17 2周目: 腕は gu 0.5 まで 地面を 押し続けて から 離す (2段階)。
        const push = gu < 0.5 ? 1 : (1 - gu) / 0.5;
        pumpU = pumpL = 0.20 * push;
        liftU = liftL = -0.10 * (1 - gu);
      } else if (hit) {
        // I17 2周目: ばたばたに 高頻度の じッターを 足す (機械的に 見えない)。
        //   終盤は hitFade で 収束。
        pumpU = (flail + 0.3 * Math.sin(t * 17 + i * 2.3)) * 0.26 * hitFade;
        pumpL = (-flail + 0.3 * Math.sin(t * 15 + i)) * 0.26 * hitFade;
        liftU = (0.06 + 0.04 * Math.sin(t * 19 + i)) * hitFade;
        liftL = -0.06 * hitFade;
      } else if (diving) {
        pumpU = pumpL = -0.30;                  // 後ろへ 流す
        liftU = liftL = -0.05;
      } else if (running) {
        // I17 2周目: 歩容の 非対称 — sin に 2次 高調波を 足して
        //   「後ろへ 蹴る 区間が 鋭く・前へ 戻す 区間が 緩い」走りの リズムに。
        //   sin(2p) は p=0 と p=π/2 で 0 なので 検証の サンプリング点は 動かない。
        const p9 = t * 9;
        const stride = Math.sin(p9) + 0.16 * Math.sin(2 * p9);
        pumpU = stride * 0.24 * runAmt;
        pumpL = -pumpU;
        liftU = Math.abs(Math.sin(p9)) * 0.04 * runAmt;
        liftL = 0;
      } else if (air) {
        pumpU = pumpL = -tuck * 0.20;           // 上昇: 後ろへ / 下降: 前へ
        liftU = liftL = 0.05;
        // I17 2周目: 最高点の 浮遊 — 結晶が外・上へ 流れ、じょうずの 頂点の
        //   滞空が 読める (spread も (1+0.12*apex) 開く)。
        if (apex > 0) {
          pumpU += apex * 0.06; pumpL -= apex * 0.03;
          liftU += apex * 0.07; liftL += apex * 0.05;
        }
        // I17 2周目: 急降下 (velY < -6) は 着地構え — 脚を さらに 前へ 伸ばす。
        if (velY < -6) {
          const ld = Math.min(1, (-velY - 6) / 4);
          pumpL += ld * 0.14;
        }
      } else {
        pumpU = Math.sin(t * 2.2 + i) * 0.03;   // 立ちどまり: 呼吸の 揺れ
        pumpL = -pumpU;
      }
      const wave = st === 'finish' ? Math.sin(t * 10) * 0.30 : 0;
      const spin = t * 1.6 + i;                 // 結晶は のんびり 回す (結晶らしさ)
      // 左右は 逆向き (走れば 腕/脚が 交互に 振れる のを 結晶で 見せる)
      this._crystalMatrix(i, 0, -spread * 0.42, bodyY + 0.16 + liftU + wave, pumpU, spin, v, root);
      this._crystalMatrix(i, 1, spread * 0.42, bodyY + 0.16 + liftU - wave, -pumpU, -spin, v, root);
      this._crystalMatrix(i, 2, -spread * 0.38, bodyY - 0.30 + liftL, pumpL, -spin * 0.8, v, root);
      this._crystalMatrix(i, 3, spread * 0.38, bodyY - 0.30 + liftL, -pumpL, spin * 0.8, v, root);

      // 周る 欠片 (I09 2周目・飾り): 体を 傾いた 円で 周る 1〜3 枚。
      //   はじかれ: 軌道が 開いて 速く / ゴール: 速く / 飛び込み・上昇: つめる /
      //   下降: 開く / 起き上がり: 低く。手足の 結晶と 同じ「呼吸」で 動く。
      const oSpeed = v.os * (hit ? 2.2 : st === 'finish' ? 1.8 : 1);
      const oR = v.or * (hit ? 1.45 : diving ? 0.8 : air ? (tuck > 0 ? 0.72 : 1.1) : 1);
      const oY = bodyY + 0.06 - (getup ? 0.10 * (1 - gu) : 0);
      const shard = P.shard;
      for (let k = 0; k < 3; k++) {
        if (k >= v.oc) {
          this._m.makeScale(0, 0, 0);
          this.orbit.setMatrixAt(i * 3 + k, this._m);
          continue;
        }
        const ang = v.op + t * oSpeed + k * (Math.PI * 2 / v.oc);
        shard.position.set(Math.cos(ang) * oR,
          oY + Math.sin(ang) * oR * Math.sin(v.ot),
          Math.sin(ang) * oR * Math.cos(v.ot));
        shard.rotation.set(ang * 0.9, ang * 1.3, ang * 0.5);
        shard.scale.setScalar(0.55 * v.cs);
        shard.updateMatrix();
        this._m.multiplyMatrices(root.matrix, shard.matrix);
        this.orbit.setMatrixAt(i * 3 + k, this._m);
      }
    }
    for (const m of [this.body, this.core, this.orb, this.crystal, this.orbit]) {
      m.instanceMatrix.needsUpdate = true;
    }
  }

  // 結晶 1 個: x に 左右・y に 高さ・z に 前後 (pump) を 置いて 回す。
  _crystalMatrix(i, k, x, y, z, spin, v, root) {
    const P = this._parts;
    const key = 'cr' + k;
    P[key].position.set(x, y, (z || 0) + 0.05);
    P[key].rotation.set(spin * 0.7, spin, spin * 0.4);
    // 縦に 伸びる 結晶 (I09 2周目): 人ごとに 尖り方が 違う
    P[key].scale.set(v.cs, v.cs * v.cl, v.cs);
    P[key].updateMatrix();
    this._m.multiplyMatrices(root.matrix, P[key].matrix);
    this.crystal.setMatrixAt(i * 4 + k, this._m);
  }
}

// 走り手 24 人の色と差し色 (I09: 体色 + 差し色の kit)
export function makeRunnerColors(n) {
  const kit = [];
  for (let i = 0; i < n; i++) {
    kit.push({ color: runnerColor(i, n), accent: runnerAccent(i, n) });
  }
  return kit;
}