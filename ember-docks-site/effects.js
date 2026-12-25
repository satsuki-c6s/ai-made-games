// effects.js — 火花・薬莢・弾痕・トレイサー (全部プールで再利用)
import * as THREE from 'three';
import { bulletHoleTexture, sparkTexture, dustTexture, tone, glowColor } from './textures.js';

const MAX_DECALS = 48;
const MAX_SHELLS = 32;
// 火花の粒の上限 (回 12)。従来は burst ごとに新しい Points を作っていて
// 上限がなく、撃つほど object と geometry/material の生成と破棄が増えていた。
// 1 個の Points に粒をまとめ、溢れたら一番古い枠から上書きする (リング)。
//   粒 240 は連射 (8 粒/発・0.115s) + ボット 4 体の火花でも寿命 0.35s 分の
//   同時粒数を大きく超える数。溢れても "古い火花が消える" だけで例外は起きない。
const MAX_SPARKS = 240;
// 粒の寿命は粒ごとにばらつかせる (回 53)。固定だと "一斉に消える" のが機械的に見える。
const SPARK_LIFE_MIN = 0.22;
const SPARK_LIFE_MAX = 0.48;
// 火花の "熱のばらつき" (回 53): vertexColors が橙の material 色 (linear 輝度 ×2.6 = 1.20)
// に掛かる。3 段階すべて linear 輝度 ×1.20 が bloom 閾値 0.82 を超える:
//   hot 0.951→1.14 / mid 0.841→1.01 / deep 0.794→0.95
// (テクスチャの中心はほぼ白なので、map を込んでも 0.82 を割らない)
const SPARK_TINT_HOT  = [1.0, 0.95, 0.82];
const SPARK_TINT_MID  = [1.0, 0.82, 0.58];
const SPARK_TINT_DEEP = [1.0, 0.76, 0.52];
// ---- 砂埃 (回 62 / I20 2 周目) ----
// ダッシュで足元が "蹴る" 埃。火花と contrasting な "冷たい" 側:
//   火花 = 橙 ×2.6 (linear 輝度 1.20 > bloom 閾値 0.82 = 光る)
//   砂埃 = 砂色 ×1.0 (linear 輝度 ~0.54 < 0.82 = 光らない、だけども "見える")
// 物理も違う: 軽い重力 (2.2) + 強い空気抵抗 (1.9) で "舞い上がってゆっくり沈む"。
// 床ではねない (火花はねる、砂埃はねない — これが "熱と冷た" の違いの読み)。
const MAX_DUST = 96;
const DUST_LIFE_MIN = 0.5;
const DUST_LIFE_MAX = 0.95;
// ---- 銃口の煙 (回 76 / I34 2 周目) ----
// 閃光 (0.06s) が "光" なら、煙は "物"。1 発ごとに 1〜2 粒が出 て、
// ゆっくり昇って溶ける。NormalBlending (光らない・少し隠れる) なので
// bloom 閾値 (0.82) の話ではない — "煙として読める低さ" を alpha で決める。
// RGBA vertex colors (itemSize 4) で粒ごとの alpha: three は itemSize===4 のとき
// USE_COLOR_ALPHA を立てる (vendor three.module.js の vertexAlphas 判定)。
// alpha は "0.12s で立ち上がる → 残りの寿命で二乗で消える" の 2 段カーブ
// (ポンと付いてポンと消えないように)。
const MAX_SMOKE = 64;
const SMOKE_LIFE_MIN = 0.8;
const SMOKE_LIFE_MAX = 1.35;
const SMOKE_ALPHA = 0.28;     // ピークの alpha (視界を隠さない "薄い" 量)
const SMOKE_FADE_IN = 0.12;   // 秒: alpha が上がる時間
// ---- 空中に浮くちり (回 76 / I34 2 周目) ----
// プレイヤーのまわりの空气に浮く砂ちり。additiv でとても薄い (peak の linear 輝度
// ~0.19..0.40 < bloom 閾値 0.82 = 光らない、だけども "空気が汚れていない" 読ませ)。
// プレイヤーを中心とした箱 (半径 13m × 高さ 0.15..6.5m) の中で wrap する
// (トールス: 端を出たら反対側から入る) ので、どこへ行っても "浮くちり" が在る。
const MAX_MOTES = 110;
const MOTE_RADIUS = 13;
const MOTE_Y_MIN = 0.15;
const MOTE_Y_MAX = 6.5;
const PARK_Y = -9999;      // 死んだ粒の隠し場所 (additiv なので色 0 でも消えるが、
                           // 画面外にも置いて二重の保険)
const SHELL_FADE = 0.35;   // 薬莢は寿命の最後の 0.35s で縮んで消える (ポンと消えないように)
// トレイサーのプール (回 15)。従来は撃つたびに新しい Line + geometry + material を
// 作って 0.07s で dispose していた (連射 + ボット 4 体で毎秒 ~10 回の生成と破棄)。
// 先に 24 本作ってリングで再利用し、毎発は position 属性の書き換えだけにする。
// 24 本は同時表示数 (自分のトレイサー ~1 + ボット数発) を大きく超える。
const MAX_TRACERS = 24;
const TRACER_LIFE = 0.07;  // 秒 (従来と同じ)

export class Effects {
  constructor(scene){
    this.scene = scene;
    this.shells = [];   // { pos, vel, rot, rotVel, life, settled, flat }
    // 薬莢のレコードをプールする (回 83 / I14): MAX_SHELLS 本分を先に作って
    // 使い回す。従来は撃つごとに新しいレコード + Vector3 の clone が 3 個できて
    // いた (長く遊んだ時のがれ)。死んだら / clearAll したら _shellFree へ返す。
    // レコードはただの object なので dispose の対象外 (Vector3 は GPU 資源ではない)。
    this._shellFree = [];
    for (let i = 0; i < MAX_SHELLS; i++){
      this._shellFree.push({
        pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        rot: new THREE.Vector3(), rotVel: new THREE.Vector3(),
        life: 0, settled: false, flat: 0,
      });
    }
    // トレイサーはプール (回 15): 生成と破棄をなくして "長く遊んでも重くならない" 状態にする
    this.tracers = [];  // { line, life } — 作は construction で 24 本に固定
    this.tracerNext = 0;
    for (let i = 0; i < MAX_TRACERS; i++){
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position',
        new THREE.BufferAttribute(new Float32Array(6), 3).setUsage(THREE.DynamicDrawUsage));
      const mat = new THREE.LineBasicMaterial({
        transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false; // 両端の座標は毎回変わる (バウンディングSphere を毎フレーム計算しない)
      this.scene.add(line);
      this.tracers.push({ line, life: 0 });
    }
    this.decalIndex = 0;
    this.decalGeo = new THREE.PlaneGeometry(0.16, 0.16);
    this.decalMat = new THREE.MeshBasicMaterial({
      map: bulletHoleTexture(), transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4,
    });
    // 弾痕は InstancedMesh プール (48 枚まで 1 draw call。従来は 1 枚 1 mesh だった)
    this.decalPool = new THREE.InstancedMesh(this.decalGeo, this.decalMat, MAX_DECALS);
    this.decalPool.count = 0;
    this.decalPool.frustumCulled = false; // マトリクスは毎回変わる
    this.decalPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.decalPool);
    this.decalCount = 0; // 置いた枚数 (count に使う)
    this._decalObj = new THREE.Object3D();
    this._decalTint = new THREE.Color();
    // 薬莢も同じく InstancedMesh プール。
    // 回 53: 箱から円柱 (6 面) に。横看成 "筒" として読める。三角形 12→24/個。
    this.shellGeo = new THREE.CylinderGeometry(0.02, 0.026, 0.11, 6, 1);
    // 薬莢は真鍮 so 映り込みを強めに (回 22: 効き 0.7)。飛んでいる間 "光る小片" として読める
    // 回 64: envMapIntensity 1.4 → 1.5 (真鍮のテカりに染めた夕方を乗せる)
    this.shellMat = new THREE.MeshStandardMaterial({ color: tone('orange', 0.92, 0.78), roughness: 0.35, metalness: 0.9, envMapIntensity: 1.5 });
    this.shellPool = new THREE.InstancedMesh(this.shellGeo, this.shellMat, MAX_SHELLS);
    this.shellPool.count = 0;
    this.shellPool.frustumCulled = false;
    this.shellPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.shellPool);
    this._shellM4 = new THREE.Matrix4();
    this._shellQ = new THREE.Quaternion();
    this._shellE = new THREE.Euler();
    this._shellS = new THREE.Vector3(1, 1, 1);
    // 火花は additiv。画面に乗る "色 × opacity" が bloom 閾値 (0.82)
    // を超えるように linear を直接上げる (橙 0.462 × 2.6 = 1.20。回 8)。
    // 減衰は material の opacity ではなく **粒ごとの色** で行う (vertexColors):
    // 共有 material なら 1 粒ずつフェードできないため。additiv なので
    // 色 0 = 何も乗らない = 見えない。peak の輝度は従来どおり 1.20。
    // 回 53: map (sparkTexture) で "四角い点" を "丸い光" に。
    // 粒ごとの熱のばらつき (sparkBase) と寿命のばらつき (sparkMaxLife) も持つ。
    this.sparkMat = new THREE.PointsMaterial({
      color: glowColor('orange', 2.6), size: 0.09, map: sparkTexture(), vertexColors: true,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.sparkGeo = new THREE.BufferGeometry();
    const sparkPos = new Float32Array(MAX_SPARKS * 3);
    const sparkCol = new Float32Array(MAX_SPARKS * 3);
    for (let i = 0; i < MAX_SPARKS; i++) sparkPos[i * 3 + 1] = PARK_Y;
    this.sparkGeo.setAttribute('position',
      new THREE.BufferAttribute(sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.sparkGeo.setAttribute('color',
      new THREE.BufferAttribute(sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.sparkPool = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparkPool.frustumCulled = false; // 粒の位置は毎回変わる
    this.scene.add(this.sparkPool);
    this.sparkVel = new Float32Array(MAX_SPARKS * 3);
    this.sparkBase = new Float32Array(MAX_SPARKS * 3); // 粒ごとの熱 (減衰の基準色)
    this.sparkMaxLife = new Float32Array(MAX_SPARKS); // 粒ごとの寿命 (フェードの分母)
    this.sparkLife = new Float32Array(MAX_SPARKS); // 0 = 死んでいる
    this.sparkNext = 0; // 次の枠 (溢れたらここが "一番古い粒" を指す)
    // 砂埃プール (回 62)。火花と同じ構造 (position/color 属性 + 粒ごとの寿命) で
    // material だけ "冷たい側": 砂色 ×1.0 (bloom 閾値未満)、粒は大きい (0.3)。
    // additiv なので色 0 = 見えない。
    // 回 76 (I34 2 周目): map を sparkTexture (丸い光の点) から dustTexture
    // (回 36 / I34 の 1 周目に作って未使用だった "やわらかい塊") に変えた。
    // 埃は "光の点" ではなく "塊" として読める。同じテクスチャを烟/ちりとも共有。
    const puffTex = dustTexture();
    this.dustMat = new THREE.PointsMaterial({
      color: glowColor('sand', 1.0), size: 0.3, map: puffTex, vertexColors: true,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(MAX_DUST * 3);
    const dustCol = new Float32Array(MAX_DUST * 3);
    for (let i = 0; i < MAX_DUST; i++) dustPos[i * 3 + 1] = PARK_Y;
    this.dustGeo.setAttribute('position',
      new THREE.BufferAttribute(dustPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.dustGeo.setAttribute('color',
      new THREE.BufferAttribute(dustCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.dustPool = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPool.frustumCulled = false; // 粒の位置は毎回変わる
    this.scene.add(this.dustPool);
    this.dustVel = new Float32Array(MAX_DUST * 3);
    this.dustBase = new Float32Array(MAX_DUST * 3); // 粒ごとの明暗 (減衰の基準色)
    this.dustMaxLife = new Float32Array(MAX_DUST);
    this.dustLife = new Float32Array(MAX_DUST); // 0 = 死んでいる
    this.dustPhase = new Float32Array(MAX_DUST); // 舞うときの位相 (回 76)
    this.dustNext = 0;
    // ---- 銃口の煙プール (回 76 / I34 2 周目) ----
    // color 属性は itemSize 4 (RGBA) → 粒ごとの alpha。rgb は粒ごとの明暗の
    // ばらつきだけ (色は material 側の砂色のくすんだ版が持つ)。
    this.smokeMat = new THREE.PointsMaterial({
      color: tone('sand', 1.0, 0.5), size: 0.34, map: puffTex, vertexColors: true,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    });
    this.smokeGeo = new THREE.BufferGeometry();
    const smokePos = new Float32Array(MAX_SMOKE * 3);
    const smokeCol = new Float32Array(MAX_SMOKE * 4);
    for (let i = 0; i < MAX_SMOKE; i++) smokePos[i * 3 + 1] = PARK_Y;
    this.smokeGeo.setAttribute('position',
      new THREE.BufferAttribute(smokePos, 3).setUsage(THREE.DynamicDrawUsage));
    this.smokeGeo.setAttribute('color',
      new THREE.BufferAttribute(smokeCol, 4).setUsage(THREE.DynamicDrawUsage));
    this.smokePool = new THREE.Points(this.smokeGeo, this.smokeMat);
    this.smokePool.frustumCulled = false; // 粒の位置は毎回変わる
    this.scene.add(this.smokePool);
    this.smokeVel = new Float32Array(MAX_SMOKE * 3);
    this.smokeBase = new Float32Array(MAX_SMOKE * 3); // 粒ごとの明暗 (rgb の基準)
    this.smokeMaxLife = new Float32Array(MAX_SMOKE);
    this.smokeLife = new Float32Array(MAX_SMOKE); // 0 = 死んでいる
    this.smokePhase = new Float32Array(MAX_SMOKE); // 揺れの位相
    this.smokeNext = 0;
    // ---- 浮遊ちりプール (回 76 / I34 2 周目) ----
    // additiv・とても薄い。初回の update(dt, center) で player のまわりに
    // 初期化 (lazy)。タイトル画面では update が呼ばれないので " PARK のまま"
    // = 見えない (タイトルカメラの軌道上に浮く事がない)。
    this.moteMat = new THREE.PointsMaterial({
      color: glowColor('sand', 1.0), size: 0.075, map: puffTex, vertexColors: true,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.moteGeo = new THREE.BufferGeometry();
    const motePos = new Float32Array(MAX_MOTES * 3);
    const moteCol = new Float32Array(MAX_MOTES * 3);
    for (let i = 0; i < MAX_MOTES; i++) motePos[i * 3 + 1] = PARK_Y;
    this.moteGeo.setAttribute('position',
      new THREE.BufferAttribute(motePos, 3).setUsage(THREE.DynamicDrawUsage));
    this.moteGeo.setAttribute('color',
      new THREE.BufferAttribute(moteCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.motePool = new THREE.Points(this.moteGeo, this.moteMat);
    this.motePool.frustumCulled = false;
    this.scene.add(this.motePool);
    this.moteVel = new Float32Array(MAX_MOTES * 3);
    this.moteBase = new Float32Array(MAX_MOTES * 3);
    this.motePhase = new Float32Array(MAX_MOTES);
    this._motesInit = false;
    this._t = 0; // 粒の揺れ用の経過時間 (smoke / dust / mote で共有)
  }

  // 当たった所の火花 (プール。溢れたら一番古い粒から上書きされる)
  spark(position, normal, count = 10){
    const pos = this.sparkGeo.attributes.position.array;
    const col = this.sparkGeo.attributes.color.array;
    for (let i = 0; i < count; i++){
      const s = this.sparkNext;
      this.sparkNext = (this.sparkNext + 1) % MAX_SPARKS;
      pos[s*3] = position.x; pos[s*3+1] = position.y; pos[s*3+2] = position.z;
      // 熱のばらつき (回 53): 40% hot / 35% mid / 25% deep
      const t = Math.random();
      const tint = t < 0.4 ? SPARK_TINT_HOT : (t < 0.75 ? SPARK_TINT_MID : SPARK_TINT_DEEP);
      this.sparkBase[s*3] = tint[0];
      this.sparkBase[s*3+1] = tint[1];
      this.sparkBase[s*3+2] = tint[2];
      col[s*3] = tint[0]; col[s*3+1] = tint[1]; col[s*3+2] = tint[2]; // 寿命に応じて update で減衰
      // 寿命のばらつき (回 53): 粒ごとに 0.22..0.48s (一斉に消えないように)
      const life = SPARK_LIFE_MIN + Math.random() * (SPARK_LIFE_MAX - SPARK_LIFE_MIN);
      this.sparkLife[s] = life;
      this.sparkMaxLife[s] = life;
      // 速さ: おおむね法線沿い + 速い筋 (streak) を 25% 混ぜる (回 53)
      let speed = 2 + Math.random() * 3;
      if (Math.random() < 0.25) speed *= 1.7;
      this.sparkVel[s*3]     = (Math.random()-0.5) * 1.8 + normal.x * speed;
      this.sparkVel[s*3 + 1] = (Math.random()-0.5) * 1.8 + normal.y * speed;
      this.sparkVel[s*3 + 2] = (Math.random()-0.5) * 1.8 + normal.z * speed;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.color.needsUpdate = true;
  }

  // 砂埃の粒出しの本体 (回 76 で dust / footDust から共有)。speeds: back/up/lat の
  // 速さの範囲 [min, max]。position / backDir は同期的に読み切るため、呼び出し側
  // の一時ベクトルの使い回しで安全 (spark と同じ)。
  _spawnDust(position, backDir, count, backMin, backMax, upMin, upMax, lat){
    const pos = this.dustGeo.attributes.position.array;
    const col = this.dustGeo.attributes.color.array;
    for (let i = 0; i < count; i++){
      const s = this.dustNext;
      this.dustNext = (this.dustNext + 1) % MAX_DUST;
      // 出し位置的に足元の少し後ろ (進行方向の逆向き) に散らす
      pos[s*3]     = position.x - backDir.x * 0.2 + (Math.random()-0.5) * 0.35;
      pos[s*3+1]   = position.y + Math.random() * 0.12;
      pos[s*3+2]   = position.z - backDir.z * 0.2 + (Math.random()-0.5) * 0.35;
      // 明暗のばらつき (砂色。vertexColors は material 色に掛かるので
      // peak = 砂色 ×1.0 × 0.98 ≈ linear 輝度 0.53 < bloom 閾値 0.82 = 光らない)
      const b = 0.72 + Math.random() * 0.26;
      this.dustBase[s*3] = b;
      this.dustBase[s*3+1] = b * 0.96;
      this.dustBase[s*3+2] = b * 0.88;
      col[s*3] = this.dustBase[s*3];
      col[s*3+1] = this.dustBase[s*3+1];
      col[s*3+2] = this.dustBase[s*3+2];
      // 寿命のばらつき (一斉に消えないように。火花より長め = "舞う" 時間)
      const life = DUST_LIFE_MIN + Math.random() * (DUST_LIFE_MAX - DUST_LIFE_MIN);
      this.dustLife[s] = life;
      this.dustMaxLife[s] = life;
      this.dustPhase[s] = Math.random() * Math.PI * 2; // 舞いの位相 (回 76)
      // 速さ: 逆向き (backDir の逆) + 横の広がり + ゆっくり上へ
      const back = backMin + Math.random() * (backMax - backMin);
      this.dustVel[s*3]     = -backDir.x * back + (Math.random()-0.5) * lat;
      this.dustVel[s*3 + 1] = upMin + Math.random() * (upMax - upMin);
      this.dustVel[s*3 + 2] = -backDir.z * back + (Math.random()-0.5) * lat;
    }
    this.dustGeo.attributes.position.needsUpdate = true;
    this.dustGeo.attributes.color.needsUpdate = true;
  }

  // ダッシュが蹴る砂埃 (回 62 / I20 2 周目)。backDir: ダッシュの進行方向 (水平)。
  // 粒は backDir の逆向きに流れてゆっくり舞い上がる (回 76 で "強く蹴る" 側の
  // 速さのまま。挙動は従来と同一の範囲)。
  dust(position, backDir, count = 12){
    this._spawnDust(position, backDir, count, 1.6, 3.8, 0.7, 2.0, 1.4);
  }

  // 走る時の足元の土ぼこり (回 76 / I34 2 周目)。ダッシュ埃と同じプールですが
  // 速さは "少し蹴る" 側: 逆向きの流れは弱く、舞い上がりも低い。
  // backDir: 移動方向 (埃は逆向きに流れる)。歩みより走りの方が粒が多い
  // (呼び出し側が count を選ぶ)。
  footDust(position, backDir, count = 3){
    this._spawnDust(position, backDir, count, 0.5, 1.3, 0.35, 0.9, 0.7);
  }

  // 銃口の煙 (回 76 / I34 2 周目)。撃つごとに 1〜2 粒 (プレイヤー 2 / ボット 1)。
  // 初速は "撃った方向 (ゆっくり) + 上 + ばらつき"。その後、浮力と強い空気抵抗で
  // "ゆっくり昇って溶ける"。position / dir は同期的に読み切る (spark と同じ)。
  smoke(position, dir, count = 2){
    const pos = this.smokeGeo.attributes.position.array;
    const col = this.smokeGeo.attributes.color.array;
    for (let i = 0; i < count; i++){
      const s = this.smokeNext;
      this.smokeNext = (this.smokeNext + 1) % MAX_SMOKE;
      // 出し位置は銃口の少し前 (撃った方向へ 0.05m) に散らす
      pos[s*3]     = position.x + dir.x * 0.05 + (Math.random()-0.5) * 0.06;
      pos[s*3+1]   = position.y + dir.y * 0.05 + (Math.random()-0.5) * 0.06;
      pos[s*3+2]   = position.z + dir.z * 0.05 + (Math.random()-0.5) * 0.06;
      // 明暗のばらつき (Normal blending なので rgb は "煙の灰み" の強さだけ)
      const b = 0.85 + Math.random() * 0.3;
      this.smokeBase[s*3] = b;
      this.smokeBase[s*3+1] = b;
      this.smokeBase[s*3+2] = b;
      col[s*4] = b; col[s*4+1] = b; col[s*4+2] = b;
      col[s*4+3] = 0; // alpha は update で立ち上がる (ポンと付かないように)
      const life = SMOKE_LIFE_MIN + Math.random() * (SMOKE_LIFE_MAX - SMOKE_LIFE_MIN);
      this.smokeLife[s] = life;
      this.smokeMaxLife[s] = life;
      this.smokePhase[s] = Math.random() * Math.PI * 2;
      // 速さ: 撃った方向 (ゆっくり — 煙は弾より遅い) + 上 + 横の広がり
      const fwd = 0.9 + Math.random() * 1.1;
      this.smokeVel[s*3]     = dir.x * fwd + (Math.random()-0.5) * 0.5;
      this.smokeVel[s*3 + 1] = dir.y * fwd + 0.35 + Math.random() * 0.4;
      this.smokeVel[s*3 + 2] = dir.z * fwd + (Math.random()-0.5) * 0.5;
    }
    this.smokeGeo.attributes.position.needsUpdate = true;
    this.smokeGeo.attributes.color.needsUpdate = true;
  }

  // 薬莢 (プール。溢れたら古い物から消える — そのレコードはプールへ返す)
  // 回 83 / I14: レコードは _shellFree から取る (new も clone もしない)。
  // position / rightDir は同期的に読み切る (spark と同じ) ので、呼び出し側の
  // 一時ベクトルの使い回し安全。分布 (速さ・回転・横倒きの向き) は従来と同一。
  shell(position, rightDir){
    if (this.shells.length >= MAX_SHELLS) this._shellFree.push(this.shells.shift());
    const s = this._shellFree.pop();
    s.pos.copy(position);
    s.vel.copy(rightDir).multiplyScalar(1.6 + Math.random());
    s.vel.x += Math.random() - 0.5;
    s.vel.y += 1.6 + Math.random();
    s.vel.z += Math.random() - 0.5;
    s.rot.set(0, 0, 0);
    s.rotVel.set(Math.random()*10, Math.random()*10, Math.random()*10);
    s.life = 1.6;
    // 着地状態 (回 53): 弱いバウンドのあと "横になって止まる"
    s.settled = false;
    s.flat = Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2;
    this.shells.push(s);
  }

  // 弾痕 (プールの次の枠を使う。溢れたら従来どおり古い所から上書き)
  decal(position, normal){
    let i;
    if (this.decalCount < MAX_DECALS){
      i = this.decalCount++;
    } else {
      i = this.decalIndex;
      this.decalIndex = (this.decalIndex + 1) % MAX_DECALS;
    }
    const o = this._decalObj;
    o.position.copy(position).addScaledVector(normal, 0.012);
    o.lookAt(position.clone().add(normal));
    o.rotation.z = Math.random() * Math.PI * 2;
    // 大きさと明暗のばらつき (回 53): 48 枚すべて同じだと機械的に見える。
    // 明暗は instanceColor (砂色の明Variation。系統は palette-check の対象内)。
    o.scale.setScalar(0.8 + Math.random() * 0.5);
    o.updateMatrix();
    this.decalPool.setMatrixAt(i, o.matrix);
    this._decalTint.copy(tone('sand', 0.78 + Math.random() * 0.3, 0.9));
    this.decalPool.setColorAt(i, this._decalTint);
    this.decalPool.instanceColor.needsUpdate = true;
    this.decalPool.count = this.decalCount;
    this.decalPool.instanceMatrix.needsUpdate = true;
  }

  // トレイサー (線が一瞬光る)。プールから 1 本取って座標と色だけ書き換える (回 15)。
  // 溢れたら一番古い枠から上書きする (火花・薬莢と同じ発想)。
  tracer(from, to, color){
    const t = this.tracers[this.tracerNext];
    this.tracerNext = (this.tracerNext + 1) % MAX_TRACERS;
    const pos = t.line.geometry.attributes.position.array;
    pos[0] = from.x; pos[1] = from.y; pos[2] = from.z;
    pos[3] = to.x;   pos[4] = to.y;   pos[5] = to.z;
    t.line.geometry.attributes.position.needsUpdate = true;
    t.line.material.color.copy(color === undefined ? glowColor('orange', 2.6) : color);
    t.line.material.opacity = 0.9;
    t.line.visible = true;
    t.life = TRACER_LIFE;
  }

  // center (Vector3 | null): 浮遊ちりを "プレイヤーのまわり" に保つための中心
  // (回 76)。null の時はちりの更新をスキップする (タイトル画面など)。
  update(dt, center){
    this._t += dt;
    // 火花 (粒ごとの寿命・重力・減衰。死んだ粒は PARK_Y に隠す)
    {
      const pos = this.sparkGeo.attributes.position.array;
      const col = this.sparkGeo.attributes.color.array;
      let alive = false;
      for (let s = 0; s < MAX_SPARKS; s++){
        if (this.sparkLife[s] <= 0) continue;
        alive = true;
        this.sparkLife[s] -= dt;
        if (this.sparkLife[s] <= 0){
          this.sparkLife[s] = 0;
          pos[s*3+1] = PARK_Y;
          col[s*3] = 0; col[s*3+1] = 0; col[s*3+2] = 0;
          continue;
        }
        this.sparkVel[s*3+1] -= 9.8 * dt;
        // 空気抵抗 (回 53): 速く減速して "火花" として読ませる
        // (重力だけだと "ふわりと浮く点" に見える)
        const drag = Math.max(0, 1 - 2.2 * dt);
        this.sparkVel[s*3] *= drag;
        this.sparkVel[s*3+1] *= drag;
        this.sparkVel[s*3+2] *= drag;
        pos[s*3]   += this.sparkVel[s*3] * dt;
        pos[s*3+1] += this.sparkVel[s*3+1] * dt;
        pos[s*3+2] += this.sparkVel[s*3+2] * dt;
        // 床ではねる (回 53): 落ちた火花は床を抜けないで跳ねて滑る
        if (pos[s*3+1] < 0.025 && this.sparkVel[s*3+1] < 0){
          pos[s*3+1] = 0.025;
          this.sparkVel[s*3+1] *= -0.32;
          this.sparkVel[s*3] *= 0.72;
          this.sparkVel[s*3+2] *= 0.72;
        }
        const f = this.sparkLife[s] / this.sparkMaxLife[s]; // additiv なので色がそのまま減衰
        col[s*3] = this.sparkBase[s*3] * f;
        col[s*3+1] = this.sparkBase[s*3+1] * f;
        col[s*3+2] = this.sparkBase[s*3+2] * f;
      }
      if (alive){
        this.sparkGeo.attributes.position.needsUpdate = true;
        this.sparkGeo.attributes.color.needsUpdate = true;
      }
    }
    // 砂埃 (回 62): 軽い重力 + 強い空気抵抗で "舞い上がってゆっくり沈む"。
    // 床ではねない (火花はねる — 熱と冷たの違い)。色は寿命に応じて線形減衰。
    {
      const pos = this.dustGeo.attributes.position.array;
      const col = this.dustGeo.attributes.color.array;
      let alive = false;
      for (let s = 0; s < MAX_DUST; s++){
        if (this.dustLife[s] <= 0) continue;
        alive = true;
        this.dustLife[s] -= dt;
        if (this.dustLife[s] <= 0){
          this.dustLife[s] = 0;
          pos[s*3+1] = PARK_Y;
          col[s*3] = 0; col[s*3+1] = 0; col[s*3+2] = 0;
          continue;
        }
        this.dustVel[s*3+1] -= 2.2 * dt;
        const drag = Math.max(0, 1 - 1.9 * dt);
        this.dustVel[s*3] *= drag;
        this.dustVel[s*3+1] *= drag;
        this.dustVel[s*3+2] *= drag;
        pos[s*3]   += this.dustVel[s*3] * dt;
        pos[s*3+1] += this.dustVel[s*3+1] * dt;
        pos[s*3+2] += this.dustVel[s*3+2] * dt;
        // 床を抜けない (はねない。沈んで "座る")
        if (pos[s*3+1] < 0.02){
          pos[s*3+1] = 0.02;
          if (this.dustVel[s*3+1] < 0) this.dustVel[s*3+1] = 0;
        }
        // 舞い (回 76): 粒ごとの位相で横に少量。"直線では落ちない" 読み
        pos[s*3]   += Math.sin(this._t * 2.3 + this.dustPhase[s]) * 0.22 * dt;
        pos[s*3+2] += Math.cos(this._t * 1.9 + this.dustPhase[s] * 1.4) * 0.22 * dt;
        const f = this.dustLife[s] / this.dustMaxLife[s];
        col[s*3] = this.dustBase[s*3] * f;
        col[s*3+1] = this.dustBase[s*3+1] * f;
        col[s*3+2] = this.dustBase[s*3+2] * f;
      }
      if (alive){
        this.dustGeo.attributes.position.needsUpdate = true;
        this.dustGeo.attributes.color.needsUpdate = true;
      }
    }
    // 銃口の煙 (回 76): 浮力 + 強い空気抵抗 + 揺れ。alpha は "0.12s で上がる
    // → 残りの寿命で二乗で消える"。死んだ粒は PARK_Y + alpha 0。
    {
      const pos = this.smokeGeo.attributes.position.array;
      const col = this.smokeGeo.attributes.color.array;
      let alive = false;
      for (let s = 0; s < MAX_SMOKE; s++){
        if (this.smokeLife[s] <= 0) continue;
        alive = true;
        this.smokeLife[s] -= dt;
        if (this.smokeLife[s] <= 0){
          this.smokeLife[s] = 0;
          pos[s*3+1] = PARK_Y;
          col[s*4+3] = 0;
          continue;
        }
        // 浮力 (煙は空気より軽い) + 強い空気抵抗 (遠くまで飛らない)
        this.smokeVel[s*3+1] += 0.5 * dt;
        const drag = Math.max(0, 1 - 2.4 * dt);
        this.smokeVel[s*3] *= drag;
        this.smokeVel[s*3+1] *= drag;
        this.smokeVel[s*3+2] *= drag;
        pos[s*3]   += this.smokeVel[s*3] * dt;
        pos[s*3+1] += this.smokeVel[s*3+1] * dt;
        pos[s*3+2] += this.smokeVel[s*3+2] * dt;
        // 揺れ (粒ごとの位相)
        pos[s*3]   += Math.sin(this._t * 1.7 + this.smokePhase[s]) * 0.10 * dt;
        pos[s*3+2] += Math.cos(this._t * 1.4 + this.smokePhase[s] * 1.7) * 0.10 * dt;
        // alpha: 立ち上がり → 二乗で消える (床は抜けない — 煙は沈まない)
        const age = this.smokeMaxLife[s] - this.smokeLife[s];
        const fin = Math.min(1, age / SMOKE_FADE_IN);
        const fout = this.smokeLife[s] / this.smokeMaxLife[s];
        col[s*4+3] = SMOKE_ALPHA * fin * fout * fout;
      }
      if (alive){
        this.smokeGeo.attributes.position.needsUpdate = true;
        this.smokeGeo.attributes.color.needsUpdate = true;
      }
    }
    // 浮遊ちり (回 76): lazy 初期化 → 流れ + 揺れ → 箱の中で wrap。
    if (center){
      const pos = this.moteGeo.attributes.position.array;
      const col = this.moteGeo.attributes.color.array;
      if (!this._motesInit){
        this._motesInit = true;
        for (let s = 0; s < MAX_MOTES; s++){
          pos[s*3]   = center.x + (Math.random()*2-1) * MOTE_RADIUS;
          pos[s*3+1] = MOTE_Y_MIN + Math.random() * (MOTE_Y_MAX - MOTE_Y_MIN);
          pos[s*3+2] = center.z + (Math.random()*2-1) * MOTE_RADIUS;
          this.moteVel[s*3]   = (Math.random()-0.5) * 0.24;
          this.moteVel[s*3+1] = (Math.random()-0.5) * 0.10;
          this.moteVel[s*3+2] = (Math.random()-0.5) * 0.24;
          this.motePhase[s] = Math.random() * Math.PI * 2;
          // 明暗のばらつき (peak の linear 輝度 ~0.19..0.40 < bloom 閾値 0.82)
          const b = 0.35 + Math.random() * 0.4;
          this.moteBase[s*3] = b;
          this.moteBase[s*3+1] = b * 0.97;
          this.moteBase[s*3+2] = b * 0.9;
          col[s*3] = this.moteBase[s*3];
          col[s*3+1] = this.moteBase[s*3+1];
          col[s*3+2] = this.moteBase[s*3+2];
        }
        this.moteGeo.attributes.color.needsUpdate = true;
      }
      for (let s = 0; s < MAX_MOTES; s++){
        pos[s*3]   += (this.moteVel[s*3]   + Math.sin(this._t * 0.5  + this.motePhase[s]) * 0.06) * dt;
        pos[s*3+1] += (this.moteVel[s*3+1] + Math.sin(this._t * 0.35 + this.motePhase[s] * 2.1) * 0.03) * dt;
        pos[s*3+2] += (this.moteVel[s*3+2] + Math.cos(this._t * 0.45 + this.motePhase[s] * 1.3) * 0.06) * dt;
        // wrap (トールス): 箱の端を出たら反対側から入る (密度が "片側" に
        // 寄らない)。高さは band の中で折り返す。
        const rx = pos[s*3] - center.x;
        if (rx > MOTE_RADIUS) pos[s*3] -= MOTE_RADIUS * 2;
        else if (rx < -MOTE_RADIUS) pos[s*3] += MOTE_RADIUS * 2;
        const rz = pos[s*3+2] - center.z;
        if (rz > MOTE_RADIUS) pos[s*3+2] -= MOTE_RADIUS * 2;
        else if (rz < -MOTE_RADIUS) pos[s*3+2] += MOTE_RADIUS * 2;
        if (pos[s*3+1] < MOTE_Y_MIN) pos[s*3+1] += (MOTE_Y_MAX - MOTE_Y_MIN);
        else if (pos[s*3+1] > MOTE_Y_MAX) pos[s*3+1] -= (MOTE_Y_MAX - MOTE_Y_MIN);
      }
      this.moteGeo.attributes.position.needsUpdate = true;
    }
    // 薬莢
    for (let i = this.shells.length - 1; i >= 0; i--){
      const s = this.shells[i];
      s.life -= dt;
      if (s.life <= 0){
        this.shells.splice(i, 1);
        this._shellFree.push(s); // プールへ返す (回 83 / I14)
        continue;
      }
      s.vel.y -= 9.8 * dt;
      s.pos.addScaledVector(s.vel, dt);
      if (s.pos.y < 0.03){
        s.pos.y = 0.03;
        s.vel.y = Math.abs(s.vel.y) * 0.35;
        s.vel.x *= 0.6; s.vel.z *= 0.6;
        s.rotVel.multiplyScalar(0.5);
        // 着地 (回 53): バウンドが弱くなったら "座る" (無限に跳ね続けない)
        if (s.vel.y < 0.55){ s.settled = true; s.vel.y = 0; }
      }
      if (s.settled){
        // 滑って止まり、横になって回転が止まる (回 53)
        const fr = Math.max(0, 1 - 4 * dt);
        s.vel.x *= fr; s.vel.z *= fr;
        s.rotVel.multiplyScalar(Math.max(0, 1 - 10 * dt));
        s.rot.x += (s.flat - s.rot.x) * Math.min(1, dt * 10);
      }
      s.rot.x += s.rotVel.x * dt;
      s.rot.y += s.rotVel.y * dt;
      s.rot.z += s.rotVel.z * dt;
    }
    // マトリクスを全部書き直して count だけ描く。
    // 寿命の最後の SHELL_FADE 秒は縮んで消す (InstancedMesh は 1 枚ずつ opacity を
    // 変えられないので、スケールで "消える" を作る)
    for (let i = 0; i < this.shells.length; i++){
      const s = this.shells[i];
      this._shellE.set(s.rot.x, s.rot.y, s.rot.z);
      this._shellQ.setFromEuler(this._shellE);
      const sc = Math.min(1, s.life / SHELL_FADE);
      this._shellS.set(sc, sc, sc);
      this._shellM4.compose(s.pos, this._shellQ, this._shellS);
      this.shellPool.setMatrixAt(i, this._shellM4);
    }
    this.shellPool.count = this.shells.length;
    this.shellPool.instanceMatrix.needsUpdate = true;
    // トレイサー (プール: opacity を減衰させて、寿命切れで隠すだけ。生成と破棄はしない)
    for (let i = 0; i < this.tracers.length; i++){
      const t = this.tracers[i];
      if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0){
        t.life = 0;
        t.line.visible = false;
      } else {
        t.line.material.opacity = 0.9 * (t.life / TRACER_LIFE);
      }
    }
  }

  clearAll(){
    // トレイサーは隠すだけ (プールはそのまま次ラウンドで再利用する。破棄しない)
    for (const t of this.tracers){ t.life = 0; t.line.visible = false; }
    while (this.shells.length) this._shellFree.push(this.shells.pop()); // 全部プールへ (回 83 / I14)
    this.shellPool.count = 0;
    this.decalCount = 0;
    this.decalIndex = 0;
    this.decalPool.count = 0;
    // 火花プールを全部 "死んだ粒" に戻す
    const pos = this.sparkGeo.attributes.position.array;
    const col = this.sparkGeo.attributes.color.array;
    for (let s = 0; s < MAX_SPARKS; s++){
      this.sparkLife[s] = 0;
      pos[s*3+1] = PARK_Y;
      col[s*3] = 0; col[s*3+1] = 0; col[s*3+2] = 0;
    }
    this.sparkNext = 0;
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.color.needsUpdate = true;
    // 砂埃プールも同じく (回 62)
    const dpos = this.dustGeo.attributes.position.array;
    const dcol = this.dustGeo.attributes.color.array;
    for (let s = 0; s < MAX_DUST; s++){
      this.dustLife[s] = 0;
      dpos[s*3+1] = PARK_Y;
      dcol[s*3] = 0; dcol[s*3+1] = 0; dcol[s*3+2] = 0;
    }
    this.dustNext = 0;
    this.dustGeo.attributes.position.needsUpdate = true;
    this.dustGeo.attributes.color.needsUpdate = true;
    // 煙プールも同じく (回 76)
    const spos = this.smokeGeo.attributes.position.array;
    const scol = this.smokeGeo.attributes.color.array;
    for (let s = 0; s < MAX_SMOKE; s++){
      this.smokeLife[s] = 0;
      spos[s*3+1] = PARK_Y;
      scol[s*4+3] = 0;
    }
    this.smokeNext = 0;
    this.smokeGeo.attributes.position.needsUpdate = true;
    this.smokeGeo.attributes.color.needsUpdate = true;
    // 浮遊ちりも PARK へ (回 76)。次の update(dt, center) で新しい位置の
    // まわりに初始化し直す (ラウンドの転送で "その場に残る" 事がない)。
    const mpos = this.moteGeo.attributes.position.array;
    const mcol = this.moteGeo.attributes.color.array;
    for (let s = 0; s < MAX_MOTES; s++){
      mpos[s*3+1] = PARK_Y;
      mcol[s*3] = 0; mcol[s*3+1] = 0; mcol[s*3+2] = 0;
    }
    this._motesInit = false;
    this.moteGeo.attributes.position.needsUpdate = true;
    this.moteGeo.attributes.color.needsUpdate = true;
  }

  // dispose (回 83 / I14): このクラスが scene に足した物を全部外して
  // geometry / material / texture を dispose する。
  //   - 粒・弾痕・薬莢・トレイサーはプールで "作って捨てる" をしない設計なので
  //     遊びのあいだは clearAll() で足りる (ラウンドごとにリセットされるだけ)。
  //     dispose は "scene を丸ごと壊す時" (マップの作り直し・検査の後片付け) の出口。
  //   - texture はこのクラスが作っている物 (弾痕・火花・砂埃の puff) だけ。
  //     puffTex は dust / smoke / mote の 3 material で共有だが dispose は多重安全。
  //   - 呼び出し後はこの Effects は使えない (また new する)。
  dispose(){
    for (const t of this.tracers){
      this.scene.remove(t.line);
      t.line.geometry.dispose();
      t.line.material.dispose();
    }
    this.tracers.length = 0;
    const pools = [
      [this.decalPool, this.decalGeo, this.decalMat],
      [this.shellPool, this.shellGeo, this.shellMat],
      [this.sparkPool, this.sparkGeo, this.sparkMat],
      [this.dustPool, this.dustGeo, this.dustMat],
      [this.smokePool, this.smokeGeo, this.smokeMat],
      [this.motePool, this.moteGeo, this.moteMat],
    ];
    for (const [obj, geo, mat] of pools){
      this.scene.remove(obj);
      geo.dispose();
      for (const key of ['map', 'alphaMap', 'emissiveMap']){
        const t = mat[key];
        if (t && typeof t.dispose === 'function') t.dispose();
      }
      mat.dispose();
    }
    // 薬莢のレコードはただの object (GPU 資源ではない) — 数えを空にするだけ
    this.shells.length = 0;
    this._shellFree.length = 0;
  }
}
