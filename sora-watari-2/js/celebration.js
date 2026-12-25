// I34: ゴールの演出 — 紙吹雪・光・優勝の場面 (台上・カメラが回る)。
//   前の周 (I15/I30) のゴールは 「光の柱と弧の門 + fx.confetti の火花 48 個」
//   だけだった。火花は 光の粒子であって 紙吹雪ではない。このモジュールは:
//     1. 紙吹雪 — InstancedMesh の 小さい 四角い 片 360 枚 (1 draw call)。
//        5 色の組み (きんいろ/さんごいろ/すみれいろ/すないろ) から 1 枚ずつ
//        色を選び、落下 + 風でのたうち (回転) + 横ゆらぎ で 舞う。
//        生きた片が 0 のとき mesh を 隠して 更新を 丸ごと 飛ばす (I32 の 流儀)。
//     2. 光の柱 — ゴールした 瞬間に fx の 上昇の粒子 + 輪 + flash を 重ねる
//        (goalBurst)。優勝のときは 台上から 紙吹雪の 雨と 光の 粉が 静かに
//        立ちのぼる (update の rain/spark)。
//     3. 優勝の 台 (podium) — 3 段の 石段 (こんまつ) + きんいろの 縁 +
//        すみいろの 光の輪 (へイロー) + きんいろの 紋。優勝の ときにだけ
//        現れる (place/hide)。光る材質は このモジュールが 所有する 別々の
//        コピー (コースの 光る材质と 共有しない — 明滅が 混ざらないため)。
//   色は palette.js の PAL だけを使う (tools/test-palette-usage.mjs の 番人)。
//   影: 台の 石の 部分だけ castShadow (光る物は 影を 落とさない — 既存の 決まり)。
import * as THREE from 'three';
import { PAL } from './palette.js';
// I04 3周目: 光る材質の 基準値と 呼吸の 形は course.js の 一か所から。
//   台上の 明滅が コースの 光る物と 別々の リテラル (2.6 / 6.5) で
//   駆動していた — GLOW_GOLD/GLOW_VIOLET/GLOW_PULSE を 変えたとき
//   台上だけ 追いつかない 分裂を 防ぐ (番人: test-palette-usage (F))。
import { GLOW_GOLD, GLOW_VIOLET, GLOW_PULSE } from './course.js';
// 回 126 (I52): 台上 (表彰台 = 「台」) にも 構造物と同じ 金属パネルの
//   模様を 載せる。コースの pine 材質と 明滅が 混ざらないように 別々の
//   コピー (光る材質と同じ 流儀) なので、模様も 別々に 作り、
//   Podium.dispose で 解放する。
import { makePanelTexture } from './textures.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------- 紙吹雪

const MAX_CONF = 360;          // 同時の 纸吹雪の 上限 (1 draw call の 枠)
const CONF_GRAV = -3.4;        // 落下の 加速度 (軽い — 紙の 舞)
const CONF_DRAG = 1.4;         // 横の 抵抗 (1/秒)
const CONF_COLORS = [PAL.gold, PAL.coral, PAL.violet, PAL.sand];

class Confetti {
  constructor(scene, max = MAX_CONF) {
    this.max = max;
    this.alive = 0;
    // 状態は 素の配列 (object を 持たない — 360 分の GC を 増やさない)
    this.px = new Float32Array(max); this.py = new Float32Array(max); this.pz = new Float32Array(max);
    this.vx = new Float32Array(max); this.vy = new Float32Array(max); this.vz = new Float32Array(max);
    this.rx = new Float32Array(max); this.ry = new Float32Array(max); this.rz = new Float32Array(max);
    this.wx = new Float32Array(max); this.wy = new Float32Array(max); this.wz = new Float32Array(max);
    this.phase = new Float32Array(max);
    this.life = new Float32Array(max);
    this.size = new Float32Array(max);
    this.cursor = 0;
    const geo = new THREE.PlaneGeometry(0.11, 0.15);
    const mat = new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide, roughness: 0.5, metalness: 0.15, envMapIntensity: 1.2,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;   // 紙吹雪は 影を 落とさない (軽い 紙)
    this.mesh.visible = false;
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    // instanceColor の 枠を 先に 作る ( setColorAt を 1 回 呼ぶと できる)
    this.mesh.setColorAt(0, this._color.set(CONF_COLORS[0]));
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
  }

  // (x,y,z) から n 枚 を 打ち上げる (上と 横への ばらつきつき)。
  burst(x, y, z, n = 30, spread = 2.2, up = 4.6) {
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      if (this.life[i] <= 0) this.alive++;
      this.px[i] = x + (Math.random() - 0.5) * 0.5;
      this.py[i] = y + Math.random() * 0.4;
      this.pz[i] = z + (Math.random() - 0.5) * 0.5;
      const a = Math.random() * Math.PI * 2;
      const sp = spread * (0.35 + Math.random() * 0.65);
      this.vx[i] = Math.cos(a) * sp;
      this.vz[i] = Math.sin(a) * sp;
      this.vy[i] = up * (0.55 + Math.random() * 0.65);
      this.rx[i] = Math.random() * Math.PI * 2;
      this.ry[i] = Math.random() * Math.PI * 2;
      this.rz[i] = Math.random() * Math.PI * 2;
      this.wx[i] = (Math.random() - 0.5) * 9;
      this.wy[i] = (Math.random() - 0.5) * 9;
      this.wz[i] = (Math.random() - 0.5) * 9;
      this.phase[i] = Math.random() * Math.PI * 2;
      this.life[i] = 1.9 + Math.random() * 0.9;
      this.size[i] = 0.8 + Math.random() * 0.5;
      this._color.set(CONF_COLORS[(Math.random() * CONF_COLORS.length) | 0]);
      this.mesh.setColorAt(i, this._color);
    }
    this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = true;
  }

  update(dt, t) {
    if (this.alive === 0) { this.mesh.visible = false; return; }
    const d = this._dummy;
    let n = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        // 死んだ片は 枠を 空に (scale 0)
        d.position.set(0, -1000, 0); d.scale.setScalar(0);
        d.updateMatrix();
        this.mesh.setMatrixAt(i, d.matrix);
        this.alive--;
        continue;
      }
      // 落下 + 抵抗 + 風でのたうち
      this.vy[i] += CONF_GRAV * dt;
      const drag = Math.max(0, 1 - CONF_DRAG * dt);
      this.vx[i] *= drag; this.vz[i] *= drag;
      this.vx[i] += Math.sin(t * 2.7 + this.phase[i]) * 1.15 * dt;
      this.vz[i] += Math.cos(t * 2.3 + this.phase[i] * 1.7) * 0.85 * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      this.rx[i] += this.wx[i] * dt;
      this.ry[i] += this.wy[i] * dt;
      this.rz[i] += this.wz[i] * dt;
      // 最後は しぼんで 消える (per-instance の alpha は できないので scale)
      const s = this.size[i] * Math.min(1, this.life[i] / 0.5);
      d.position.set(this.px[i], this.py[i], this.pz[i]);
      d.rotation.set(this.rx[i], this.ry[i], this.rz[i]);
      d.scale.setScalar(s);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
      n++;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (n === 0) this.mesh.visible = false;
  }

  dispose(scene) {
    if (this._disposed) return;   // I14 3周目: 冪等
    this._disposed = true;
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
    this.alive = 0;
  }
}

// ---------------------------------------------------------------- 優勝の 台

const POD_TOP = 1.26;          // 台上の 高さ (3 段 × 0.42)

// merge の 前に index の 有無を 揃える (Box/Torus/Sphere は indexed・
// Octahedron は non-indexed — 混ざると mergeGeometries が 拒否する)。
function mergeNorm(list) {
  const nonIdx = list.some(g => !g.index);
  const out = nonIdx ? list.map(g => (g.index ? g.toNonIndexed() : g)) : list;
  const merged = BufferGeometryUtils.mergeGeometries(out);
  if (nonIdx) for (const g of out) if (g !== undefined && !list.includes(g)) g.dispose();
  return merged;
}

// 段ごとの 石の箱 (こんまつ) + きんいろの 縁 + すみいろの 光の輪 + きんいろの 紋。
// 材质は 3 種類 (pine/gold/violet) — それぞれ merge して mesh は 3 つ。
function buildPodiumMeshes() {
  const pine = [];
  const gold = [];
  const violet = [];
  const tiers = [
    { w: 3.0, d: 2.2, y: 0.21 },
    { w: 2.3, d: 1.7, y: 0.63 },
    { w: 1.6, d: 1.2, y: 1.05 },
  ];
  for (const tr of tiers) {
    const box = new THREE.BoxGeometry(tr.w, 0.42, tr.d);
    box.translate(0, tr.y, 0);
    pine.push(box);
    // きんいろの 縁 (段の 上の ふち)
    const edge = new THREE.BoxGeometry(tr.w + 0.07, 0.06, tr.d + 0.07);
    edge.translate(0, tr.y + 0.21, 0);
    gold.push(edge);
  }
  // すみいろの 光の輪 — 優勝者の うしろの へイロー (門の 輪と同じ 系統)
  const halo = new THREE.TorusGeometry(0.95, 0.07, 8, 36);
  halo.translate(0, 2.35, -0.55);
  violet.push(halo);
  // きんいろの 紋 — 一段目の 正面の 八面体の 結晶
  const emblem = new THREE.OctahedronGeometry(0.17);
  emblem.translate(0, 0.63, 1.16);
  gold.push(emblem);
  // 両端の 灯り (観客席の 灯りと同じ ことば)
  for (const s of [-1, 1]) {
    const orb = new THREE.SphereGeometry(0.09, 6, 5);
    orb.translate(s * 1.32, 0.55, 1.0);
    gold.push(orb);
  }
  const mats = {
    // 回 126 (I52): 石段の 部分に 金属パネルの 模様 (継ぎ目 + 明るい縁 +
    //   リベット + 汚れ)。color (こんまつ) は そのまま — map は 掛け算。
    pine: new THREE.MeshStandardMaterial({ map: makePanelTexture(), color: PAL.pine, roughness: 0.46, metalness: 0.4, envMapIntensity: 1.5 }),
    // 光る材质は コースの物と 別の コピー (この 台の 明滅が 他を 揺らさない)
    gold: new THREE.MeshStandardMaterial({
      color: PAL.gold, emissive: PAL.gold, emissiveIntensity: GLOW_GOLD,
      roughness: 0.2, metalness: 0.8, envMapIntensity: 2.0,
    }),
    violet: new THREE.MeshStandardMaterial({
      color: PAL.violet, emissive: PAL.violet, emissiveIntensity: GLOW_VIOLET,
      roughness: 0.3, metalness: 0.5, envMapIntensity: 1.6,
    }),
  };
  const meshes = {};
  meshes.pine = new THREE.Mesh(mergeNorm(pine), mats.pine);
  meshes.pine.castShadow = true;
  meshes.pine.receiveShadow = true;
  meshes.gold = new THREE.Mesh(mergeNorm(gold), mats.gold);
  meshes.violet = new THREE.Mesh(mergeNorm(violet), mats.violet);
  // merge 済みの 元 geometry は 解放 (merge は データを コピーする)
  for (const g of [...pine, ...gold, ...violet]) g.dispose();
  return { meshes, mats };
}

class Podium {
  constructor(scene) {
    this.scene = scene;
    const { meshes, mats } = buildPodiumMeshes();
    this.group = new THREE.Group();
    this.group.add(meshes.pine, meshes.gold, meshes.violet);
    this.group.visible = false;
    this.active = false;
    this.x = 0; this.y = 0; this.z = 0;
    this.topY = 0;
    this.mats = mats;
    scene.add(this.group);
  }

  place(x, y, z) {
    this.x = x; this.y = y; this.z = z;
    this.topY = y + POD_TOP;
    this.group.position.set(x, y, z);
    this.group.visible = true;
    this.active = true;
  }

  hide() {
    this.group.visible = false;
    this.active = false;
  }

  // 光の 呼吸 (I07 の GLOW_PULSE と 同じ 形 — 谷でも bloom 阈値より上)
  update(dt, t) {
    if (!this.active) return;
    const k = 1 + GLOW_PULSE.amp * Math.sin(t * GLOW_PULSE.hz);
    this.mats.gold.emissiveIntensity = GLOW_GOLD * k;
    this.mats.violet.emissiveIntensity = GLOW_VIOLET * (1 + GLOW_PULSE.amp * Math.sin(t * GLOW_PULSE.hz + 1.1));
  }

  dispose() {
    if (this._disposed) return;   // I14 3周目: 冪等
    this._disposed = true;
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    // 回 126 (I52): 材質の texture スロットも 解放 (pine の map —
    //   disposeCourseMaterials と 同じ 見方。isTexture をもつ物だけを 拾う)。
    for (const m of Object.values(this.mats)) {
      for (const key of Object.keys(m)) {
        const v = m[key];
        if (v && v.isTexture) v.dispose();
      }
      m.dispose();
    }
    this.active = false;
  }
}

// ---------------------------------------------------------------- 組み立て

// 喜ぶ 跳び — 決まった 周期で 放物線の 跳び。y は 0 以上 (台上の 上)。
//   time: 経過時間 / period: 周期 (秒) / height: 頂点の 高さ。
//   純粋関数 — node の テストで 形を 検査できる (tools/test-celebration.mjs)。
export function cheerHop(time, period, height) {
  if (period <= 0 || height <= 0) return 0;
  const ph = (time % period) / period;
  return 4 * height * ph * (1 - ph);
}

// 回 186 (I51 3周目): 優勝者の 跳びの 値 — main.js の updateWinnerScene
//   (台上の 跳び) と winCamPose への 見る先の 追尾 (hop) が 同じ値を
//   使う (分裂防止)。camera.js は 純関数のまま 数値を 受け取るだけ。
export const WIN_HOP_PERIOD = 1.6;   // 秒 (1 跳びの 周期)
export const WIN_HOP_HEIGHT = 0.5;   // メートル (頂点の 高さ)

export function makeCelebration(scene, fx) {
  const confetti = new Confetti(scene);
  const podium = new Podium(scene);
  let rainT = 0;
  let sparkT = 0;
  let lightT = 0;   // 回 125 (I51): 優勝の 光 — 台上から 定期的に flash と 輪
  let burstT = 0;   // 回 125 (I51): 紙吹雪の 連発 (雨の 合間に 大きな 一斉)
  // 回 155 (I51 2周目): 光の 色 交互 (きん↔すみ・光る物 の 2色を 両方 使う)
  // と 光の柱 (goalBurst の 柱の 拡大版・4.8秒ごと) の タイマー。
  let lightN = 0;
  let pillarT = 4.8;   // 最初の 柱は 4.8秒後 (startWin の 大きな 一斉と 重ねない)
  // 回 186 (I51 3周目): finale — 光の柱の 2倍間隔 (9.6秒) の 大きな 一斉。
  //   紙吹雪の 天から の 雨 + 両側からの 射撃 + きんいろの flash + すみいろの
  //   大きい 輪 — 「祝う光と 紙吹雪の 山場」を 場面の 途中に 入れる。
  let finaleT = 9.6;

  return {
    confetti,
    podium,
    get active() { return podium.active; },

    // ゴールした 瞬間の 演出 — 紙吹雪の 打ち上げ + 光の柱 + flash。
    //   fx.confetti の 火花 (既存) の 上に 重ねる。
    goalBurst(x, y, z) {
      confetti.burst(x, y + 1.3, z, 40);
      if (fx) {
        // 光の柱 — きんいろの 粉が 上へ 立ちのぼる
        fx.spawn(x, y + 0.4, z, {
          count: 16, color: PAL.gold, speed: 0.9, up: 5.2, spread: 0.45,
          life: 1.15, size: 0.5, gravity: 1.3,
        });
        // すみいろの 輪 — ゴールの 輪郭が 一瞬 開く
        fx.spawn(x, y + 1.1, z, {
          count: 12, color: PAL.violet, ring: true, ringR: 0.3, speed: 2.7,
          up: 0.9, life: 0.5, size: 0.42, gravity: -1.0,
        });
        fx.flash(x, y + 1.5, z, PAL.gold, 3.0);
        // 回 134 (I60): ゴールの光 — 門の 開いた 所に きんいろの 光を
        //   約 2 秒 残す (goalBurst は ゴールした 人すべてから 呼ばれる —
        //   池 3 枚を 回すので 複数人の ゴールが 重なっても 壊れない)。
        fx.goalLight(x, y + 2.0, z);
      }
    },

    // 優勝 — 台上へ。走り手は main.js が 台上に 留める (updateWinnerScene)。
    //   x/y は 省略可 (道の 上に 合わせた 値 — main.js が 路面に 寄せて 渡す)。
    startWin(player, x, y) {
      const px = x !== undefined ? x : player.pos.x;
      const py = y !== undefined ? y : player.pos.y;
      podium.place(px, py, player.pos.z);
      // 大きな 紙吹雪 3 連発 + flash
      confetti.burst(podium.x, podium.topY + 1.0, podium.z, 60, 3.0, 5.2);
      confetti.burst(podium.x - 1.6, podium.topY + 0.4, podium.z + 0.8, 30, 2.2, 4.4);
      confetti.burst(podium.x + 1.6, podium.topY + 0.4, podium.z + 0.8, 30, 2.2, 4.4);
      if (fx) {
        fx.flash(podium.x, podium.topY + 1.6, podium.z, PAL.gold, 4.2);
        fx.spawn(podium.x, podium.topY + 0.5, podium.z, {
          count: 26, color: PAL.gold, speed: 1.4, up: 6.0, spread: 0.8,
          life: 1.5, size: 0.6, gravity: 1.2,
        });
      }
    },

    // 優勝の 場面の 継続 — 台上から 紙吹雪の 雨 + 光の粉が 静かに 立ちのぼる。
    //   回 125 (I51): 光で 祝う — 1.6 秒ごとに 台上の 上で きんいろの
    //   flash と すみいろの 開く輪、3.4 秒ごとに 紙吹雪の 大きな 一斉。
    //   紙吹雪の 雨は そのまま (花火の ように 派手すぎない 間隔)。
    update(dt, t) {
      confetti.update(dt, t);
      podium.update(dt, t);
      if (!podium.active) return;
      rainT -= dt;
      if (rainT <= 0) {
        rainT = 0.5;
        confetti.burst(
          podium.x + (Math.random() - 0.5) * 1.6,
          podium.topY + 3.6,
          podium.z + (Math.random() - 0.5) * 1.2,
          5, 1.1, 0.6,
        );
      }
      sparkT -= dt;
      if (sparkT <= 0 && fx) {
        sparkT = 0.28;
        fx.spawn(
          podium.x + (Math.random() - 0.5) * 2.4,
          podium.y + 0.2,
          podium.z + (Math.random() - 0.5) * 1.8,
          {
            count: 1, color: PAL.gold, speed: 0.25, up: 1.5, spread: 0.2,
            life: 1.7, size: 0.34, gravity: 0.55,
          },
        );
      }
      // 回 125 (I51): 光の 花火 — flash と 輪 (谷でも bloom 阈値より上)
      // 回 155 (I51 2周目): 色を 交互に — きんいろの flash の 時だけ
      //   すみいろの 輪、すみいろの flash の 時だけ きんいろの 輪
      //   (光る物 の 2色 (I04) を 両方 使って 祝う)。
      lightT -= dt;
      if (lightT <= 0) {
        lightT = 1.6;
        lightN++;
        if (fx) {
          const goldFirst = lightN % 2 === 1;
          fx.flash(podium.x, podium.topY + 2.4, podium.z,
            goldFirst ? PAL.gold : PAL.violet, 2.6);
          fx.spawn(podium.x, podium.topY + 1.6, podium.z, {
            count: 10, color: goldFirst ? PAL.violet : PAL.gold, ring: true, ringR: 0.5,
            speed: 1.8, up: 1.1, spread: 0.3, life: 0.75, size: 0.4,
            gravity: -0.5,
          });
        }
      }
      // 回 155 (I51 2周目): 光の柱 — 台上から きんいろの 粉が 立ちのぼる
      //   (goalBurst の 柱を 大きくした 優勝版・4.8秒ごと)。flash より
      //   のどかな 間隔で 「祝う光」が 絶えない。
      pillarT -= dt;
      if (pillarT <= 0) {
        pillarT = 4.8;
        if (fx) {
          fx.spawn(podium.x, podium.topY + 0.3, podium.z, {
            count: 18, color: PAL.gold, speed: 0.5, up: 6.4, spread: 0.35,
            life: 1.5, size: 0.5, gravity: 1.2,
          });
          // 回 186 (I51 3周目): 柱の 付け音 — 台上の すぐ横で きんいろの
          //   小さな flash (光の柱が 「見える」 瞬間に 光を 添える)。
          fx.flash(podium.x, podium.topY + 1.2, podium.z, PAL.gold, 1.6);
        }
      }
      // 回 186 (I51 3周目): finale — 9.6秒ごとの 大きな 一斉 (紙吹雪の 雨
      //   + flash + 大きい 輪)。draw call を 増やさ ない (既存の プールと
      //   Confetti のみ)。
      finaleT -= dt;
      if (finaleT <= 0) {
        finaleT = 9.6;
        confetti.burst(podium.x, podium.topY + 4.6, podium.z, 40, 3.2, 5.0);
        confetti.burst(podium.x - 1.9, podium.topY + 1.0, podium.z + 0.6, 16, 1.8, 4.8);
        confetti.burst(podium.x + 1.9, podium.topY + 1.0, podium.z + 0.6, 16, 1.8, 4.8);
        if (fx) {
          fx.flash(podium.x, podium.topY + 3.0, podium.z, PAL.gold, 3.4);
          fx.spawn(podium.x, podium.topY + 2.0, podium.z, {
            count: 14, color: PAL.violet, ring: true, ringR: 0.7,
            speed: 2.4, up: 1.4, spread: 0.35, life: 0.9, size: 0.44,
            gravity: -0.4,
          });
        }
      }
      // 回 125 (I51): 紙吹雪の 連発 — 雨の 合間に いっぺんに 降る 大きな 一斉
      // 回 155 (I51 2周目):  twin の 側面 射撃 — 台の 両端から 中心へ
      //   (優勝者を 紙吹雪で 枠どる・3連発の startWin と 呼応する)。
      burstT -= dt;
      if (burstT <= 0) {
        burstT = 3.4;
        confetti.burst(podium.x, podium.topY + 3.2, podium.z, 26, 2.4, 3.6);
        confetti.burst(podium.x - 1.7, podium.topY + 0.6, podium.z + 0.4, 14, 1.6, 4.6);
        confetti.burst(podium.x + 1.7, podium.topY + 0.6, podium.z + 0.4, 14, 1.6, 4.6);
      }
    },

    stop() {
      podium.hide();
      rainT = 0; sparkT = 0; lightT = 0; burstT = 0;
      lightN = 0; pillarT = 4.8;   // 回 155: 次の 優勝で 最初から (柱は 即 出ない)
      finaleT = 9.6;               // 回 186: finale も 最初から
    },

    dispose() {
      confetti.dispose(scene);
      podium.dispose();
    },
  };
}