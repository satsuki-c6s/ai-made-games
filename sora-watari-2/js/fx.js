// 効果: 土ぼこり・はじかれた粒と光・落ちた時のしぶきと雲の煙・ゴールの紙吹雪。
// I11: 粒は 2 つのプール (決まった数・使い回し) に分けた。
//   - sparks (加算合成): はじかれた粒・しぶきの光・紙吹雪。1 draw call。
//   - soft (通常合成・小さなシェーダ): 土ぼこり・雲の煙。粒ごとに
//     大きさ/透明度/膨らみを変えられるので「埃」らしくなる。1 draw call。
//   - flash (sprite 4 枚使い回し): 一瞬の光 (はじかれ・雲への落下)。見えている間だけ draw。
//   - waves (輪の mesh 3 枚使い回し・I24 3周目): チェックポイント通過と
//     走り直し地点に 広がる すみれいろの 衝撃波の 輪。使っている間だけ draw。
// 回 134 (I60): 走る時の効果 — 数を決めて 使い回し、道と 走り手を 隠さない量。
//   - streaks (LineSegments 12 本・1 draw call): 速い時に 流れすぎる 線。
//     speedLines() が 出し (阈値 STREAK_T・速さに 比例して 増える)、
//     update() が 流して 消す。加算合成・薄く (輝度 ≤ 0.52)。
//   - landRings (輪の mesh 4 枚使い回し): 中程度以上の 着地の 埃の 薄い輪。
//     全走り手で 共有 (満杯の時は 上書き)。通常合成・D.dust 色 — 光ではなく
//     埃として 読める (光る物 = きんいろ/すみ・I04)。
//   - goalLights (sprite 3 枚使い回し): ゴールに 残る きんいろの 光 (約 2 秒)。
//     celebration.goalBurst が 呼ぶ (ゴールした 人すべて)。
// 回 164 (I60 2周目): 4種を 磨き込み (数は そのまま・プールは 使い回し)。
//   - streaks: 走り手の 体を 横切らない — 両側 (|side| 0.55..1.7 m) に
//     だけ 出す。長さは 速さに 比例して 伸びる (明るさは そのまま ≤ 0.52)。
//   - landRings: 強い 着地 (impact > 9) で 主の輪の あとに 遅延の 残響の
//     輪 (同じ 池の 1スロット — 満杯の時は 上書き)。埃が 沈む 感じ。
//   - goalLights: 呼吸 (±10%・2秒で 約1.6巡) + ゆっくり 上昇 (0.30 m) —
//     ホタルコのように 光が "浮いて" 上がる。
// 回 194 (I60 3周目): 4種の 出し方を 一段 良く (数は そのまま・プールは 使い回し)。
//   - streaks: 横に 外へ ずれる (流れの うちに 走り手の 通る 道から 剥がれる —
//     空気の 流れ。速いほど 強い 0.22..0.52 m/s)。道の 中心は 空く。
//   - landRings: 主の輪は 速い フェードイン (0.08 s・ポンと 出ない)・
//     残響の 輪は impact に 比例して 大きく のんびり (埃が 遠くまで 転がる)。
//   - goalLights: 呼吸を 2つの 周波数に (主 5.0 + 倍音 11.3 — ホタルの
//     瞬き) + 上昇は ease-out (先に 上がって から のんびり) + 小さい 揺れ (±0.06 m)。
// I11 2周目: 粒の「出し方」に 向きと 輪 を 追加 (プールの 容量は 無変更)。
//   - dir/dirBias: 粒を 向きの 側へ かよせる (踏み込みの 土ぼこりを
//     後ろへ 蹴り出す など)。mesh は 増えない ので draw call も 変らない。
//   - ring: 粒を horizontal の 輪に 並べて 外へ 散らす (着地の 地面の 波・
//     はじかれた時の 衝撃波・雲から 立ちのぼる 煙の 柱)。
//   - flash に boost: すみれいろの 光は 輝度重みが 小さいので 倍率を
//     6 まで 上げる (bloom 阈値 0.85 を 超える ための 設計)。
// I11 3周目: 粒の 「形」と 「時間」 を 一段 良く (プールの 容量は 無変更)。
//   - ふわふわの 塊: soft プールを 円ではなく makePuffTexture の
//     不規則な 塊で 描く (粒ごとに 回転 aRot を 与えて 並べを 防ぐ)。
//   - 遅らせた 2番目の 波 (delay): 着地・はじかれ・雲への 落下で
//     主の 波の あとに 小さな 残響の 輪が 広がる (impact/強さに 比例)。
//     粒は 遅延中 動かず 透明のまま → 寿命の 減衰 (fadeIn) は 遅延の 後から
//     始まるので ふわっと 出続ける。
import * as THREE from 'three';
import { PAL, D } from './palette.js';
import { makeGlowTexture, makePuffTexture } from './textures.js';

const MAX_SPARK = 700;
const MAX_SOFT = 420;
const MAX_FLASH = 4;
const MAX_WAVE = 3;   // I24 3周目: 輪の 衝撃波 (チェックポイント通過・走り直し地点)
// 回 134 (I60): 走る時の効果の 数 (決まった数・使い回し)
const MAX_STREAK = 12;    // 速い時の 流れる線 (LineSegments 12 本 = 1 draw call)
const STREAK_T = 5.0;     // 阈値 — この 速さ (m/s) を 超えると 線が 出始める
const STREAK_FULL = 7.0;  // 出現率と 明るさが 最大になる 速さ — I42 3周目 (回 176)
//   の PLAYER_SPEED 8.0 よりは 0.1 m/s だけ 下 (最高速の すぐ 手前で
//    fullest)。値は 無変更 — 見た目は そのまま。回 206 (I42 4周目) で
//    PLAYER_SPEED が 8.5 に なっても 7.0 のまま — プレイヤーは 通常走行の
//    ほぼ 全速で fullest (見た目は そのまま・ボットの streak は 無変更)。
const MAX_LANDRING = 4;   // 着地の輪 (池 4 枚・全走り手で 共有)
const MAX_GOALLIGHT = 3;  // ゴールの光 (sprite 3 枚・ゴールごとに 1 枚)

// I32 (fps を守る): 粒の「生存数」を数えて、プールが空のときは
// 毎フレームの CPU ループと GPU バッファのアップロードを丸ごとスキップする。
// 粒が出るのは ジャンプ/着地/はじかれ/落下/ゴール の時だけで、
// 大半のフレームは 2 つのプールが 空 → 毎フレーム 1120 粒ぶん 走らせて
// いた 更新と アップロード (pos/col/aColor/aSize/aAlpha) が 不要になる。
// 粒の数 (プール容量) は 変えない: 最悪ケース (走り手 24 人が 同時に
// はじかれる 24×24=576 sparks・同時に 着地 24×16=384 soft) に 収まる
// 容量を 第 11回で 決めてあり、減らすと 目に見えて 粒が 切れる。
// 死んだ粒は position.y = -9999 のまま なので、アップロードを 止めても
// 画面に 残らない (最後の 1 コマは 必ず アップロードしてから 止まる)。
// 回 78 (I32 2周目) の 見直し: プールの 容量と 生存数スキップは そのまま
// 正解 (容量は 最悪ケースの 取り分・CPU ループと アップロードは 空のとき
// スキップ済み)。2周目で 削れるのは 「粒の 数」ではなく 「粒の 広がり」
// だった — 近距離の overdraw を SOFT_VS の gl_PointSize 上限で 押さえた
// (下参照)。stage.js の 光の粒 (MOTES 110) も 同様に 数ではなく
// 加算合成の 粒径 (size 1.5) が コストの 主なので 据え置き。

// soft プール用の小さいシェーダ (per-particle size/alpha)。
// 死んだ粒は position.y = -9999 に置いてあり、クリップで消える。
const SOFT_VS = `
attribute float aSize;
attribute float aAlpha;
attribute float aRot;
attribute vec3 aColor;
varying float vAlpha;
varying float vRot;
varying vec3 vColor;
void main() {
  vAlpha = aAlpha;
  vRot = aRot;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // 回 78 (I32 2周目・fps を 守る): 粒の ピクセル数を 上限で 押さえる。
  //   埃は 膨らむ (grow) ので、カメラの すぐ目の前の 粒は 1粒で 何百px の
  //   スプライトになり、加算合成なしでも 帯域を 食う (近距離の overdraw が
  //   fps の 突発的な 落ち込みの 原因になりやすい)。220px は 1080p で
  //   画面の 1/10 幅 — 正常距離 (2 m 以上) では 元の式が 220px 未満なので
  //   見た目は 変らず、camera 潜り込み時の だけ 抑えられる。
  gl_PointSize = min(aSize * (260.0 / max(1.0, -mv.z)), 220.0);
  gl_Position = projectionMatrix * mv;
}`;

const SOFT_FS = `
uniform sampler2D uMap;
varying float vAlpha;
varying float vRot;
varying vec3 vColor;
void main() {
  // 回 97 (I11 3周目): 円ではなく ふわふわの 塊の 模様を 使う。
  //   粒ごとに 回転 (vRot) を 掛けて 並べたように 見えないように する。
  vec2 uv = gl_PointCoord - vec2(0.5);
  float cs = cos(vRot), sn = sin(vRot);
  uv = mat2(cs, -sn, sn, cs) * uv + vec2(0.5);
  float a = texture2D(uMap, uv).a * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}`;

export class FX {
  constructor(scene) {
    this._scene = scene;   // I14: dispose で 外すために 覚えておく
    this._c = new THREE.Color();
    this._glow = makeGlowTexture();
    this._puff = makePuffTexture();   // 回 97: soft プールの 塊の 模様

    // ---- sparks (加算合成): 粒と光
    this.pos = new Float32Array(MAX_SPARK * 3);
    this.col = new Float32Array(MAX_SPARK * 3);
    this.vel = new Float32Array(MAX_SPARK * 3);
    this.life = new Float32Array(MAX_SPARK);     // 残り時間
    this.maxLife = new Float32Array(MAX_SPARK);
    this.grav = new Float32Array(MAX_SPARK);
    this.delay = new Float32Array(MAX_SPARK);  // 回 97: 遅延 (秒・0なら 即生成)
    this.base = new Float32Array(MAX_SPARK * 3); // 元の色 (減衰に使う)
    this.next = 0;
    for (let i = 0; i < MAX_SPARK; i++) this.pos[i * 3 + 1] = -9999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.35, map: this._glow, vertexColors: true,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.visible = false;   // I06 2周目: 粒が 空のときは 描かない (update で 切り替える)
    scene.add(this.points);

    // ---- soft (通常合成): 土ぼこり・雲の煙
    this.spos = new Float32Array(MAX_SOFT * 3);
    this.scol = new Float32Array(MAX_SOFT * 3);
    this.ssize = new Float32Array(MAX_SOFT);
    this.salpha = new Float32Array(MAX_SOFT);
    this.svel = new Float32Array(MAX_SOFT * 3);
    this.ssize0 = new Float32Array(MAX_SOFT);
    this.sgrow = new Float32Array(MAX_SOFT);
    this.slife = new Float32Array(MAX_SOFT);
    this.smax = new Float32Array(MAX_SOFT);
    this.salpha0 = new Float32Array(MAX_SOFT);
    this.sgrav = new Float32Array(MAX_SOFT);
    this.sdrag = new Float32Array(MAX_SOFT);
    this.srot = new Float32Array(MAX_SOFT);    // 回 97: 粒ごとの 向き (初期角)
    this.sspin = new Float32Array(MAX_SOFT);   // 回 97: 回転の 速さ (rad/s・符号あり)
    this.sdelay = new Float32Array(MAX_SOFT);  // 回 97: 遅延 (秒・0なら 即生成)
    this.snext = 0;
    for (let i = 0; i < MAX_SOFT; i++) this.spos[i * 3 + 1] = -9999;

    // I32: 生存数 (spawn で +1・死んだ時 -1)。0 のとき update をスキップする。
    this._alive = 0;      // sparks
    this._sAlive = 0;     // soft
    this._flashAlive = 0; // flash sprites
    this._waveAlive = 0;  // I24 3周目: 輪の 衝撃波

    const sgeo = new THREE.BufferGeometry();
    sgeo.setAttribute('position', new THREE.BufferAttribute(this.spos, 3));
    sgeo.setAttribute('aColor', new THREE.BufferAttribute(this.scol, 3));
    sgeo.setAttribute('aSize', new THREE.BufferAttribute(this.ssize, 1));
    sgeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.salpha, 1));
    const aRotAttr = new THREE.BufferAttribute(this.srot, 1);
    aRotAttr.setUsage(THREE.DynamicDrawUsage);   // 回 97: 毎フレーム 回る
    sgeo.setAttribute('aRot', aRotAttr);
    const smat = new THREE.ShaderMaterial({
      vertexShader: SOFT_VS, fragmentShader: SOFT_FS,
      uniforms: { uMap: { value: this._puff } },
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    });
    this.soft = new THREE.Points(sgeo, smat);
    this.soft.frustumCulled = false;
    this.soft.visible = false;   // I06 2周目: 同上
    scene.add(this.soft);

    // ---- flash (sprite 4 枚): はじかれた時の一瞬の光
    this.flashes = [];
    this.flashNext = 0;
    for (let i = 0; i < MAX_FLASH; i++) {
      const sm = new THREE.SpriteMaterial({
        map: this._glow, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, opacity: 0,
      });
      // I38: GTAO の G-buffer から 除外 (stage.js の 光盤 と 同じ 理由)。
      // flash は 走者の 近くで 2.5 m の クアッドが 深度を 書いて
      // 一瞬の 陰の 欠けに なる のを 防ぐ。main の 描画には 影響なし。
      sm.allowOverride = false;
      const s = new THREE.Sprite(sm);
      s.visible = false;
      scene.add(s);
      this.flashes.push({ s, life: 0, max: 0.28, scale: 2.5 });
    }

    // ---- waves (輪の mesh 3 枚): I24 3周目 — チェックポイントを 通った /
    //   走り直し地点に 広がる すみれいろの 衝撃波の 輪。水平の RingGeometry
    //   を 共有し、scale と opacity だけ 毎フレーム 変える (加算合成・
    //   depthWrite なし)。使っている間だけ draw call (空のとき visible=false)。
    //   flash と 同じく allowOverride=false (GTAO の G-buffer から 除外)。
    this.waves = [];
    this.waveNext = 0;
    this._waveGeo = new THREE.RingGeometry(0.82, 1.0, 48);
    this._waveGeo.rotateX(-Math.PI / 2);   // 水平の 輪 (床に 沿って 広がる)
    for (let i = 0; i < MAX_WAVE; i++) {
      const wm = new THREE.MeshBasicMaterial({
        color: new THREE.Color(PAL.violet), transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      wm.allowOverride = false;
      const m = new THREE.Mesh(this._waveGeo, wm);
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.waves.push({ m, life: 0, max: 0.55, r0: 0.4, r1: 3.0 });
    }

    // ---- speed streaks (I60): 速い時に 流れすぎる 線。LineSegments 12 本
    //   (1 draw call・GTAO は Line を 自動で 隠す)。speedLines() が _spawn する
    //   ので 更新は update() に 任せる。加算合成・depthWrite なし・薄く。
    this.streakPos = new Float32Array(MAX_STREAK * 6);
    this.streakCol = new Float32Array(MAX_STREAK * 6);
    this.sx = new Float32Array(MAX_STREAK);   // 線の 先 (頭)
    this.sy = new Float32Array(MAX_STREAK);
    this.sz = new Float32Array(MAX_STREAK);
    this.sdx = new Float32Array(MAX_STREAK);  // 向き (spawn 時の 進行方向の 単位ベクトル)
    this.sdz = new Float32Array(MAX_STREAK);
    this.sbk = new Float32Array(MAX_STREAK);  // 後方への 流れの 速さ (m/s)
    this.slen = new Float32Array(MAX_STREAK);
    // I61fix: streak の 寿命 — soft プールの slife/smax (MAX_SOFT=420) と 同名
    //   で 上書きし、index ≥ 12 の soft 粒の slife/smax が undefined になり
    //   ssize が NaN になる 問題 (test-fx)。streak 専用名に 分離した。
    this.streakLife = new Float32Array(MAX_STREAK);
    this.streakMax = new Float32Array(MAX_STREAK);
    this.scr = new Float32Array(MAX_STREAK);  // 元の 色 (毎フレーム 減衰を 掛ける)
    this.scg = new Float32Array(MAX_STREAK);
    this.scb = new Float32Array(MAX_STREAK);
    // 回 194 (I60 3周目): 線の 横への 外側 流れ — 後ろへ 流れる うちに
    //   走り手の 通る 道から 剥がれる (空気の 流れ)。|sv| 0.22..0.52 m/s。
    this.svx = new Float32Array(MAX_STREAK);
    this.svz = new Float32Array(MAX_STREAK);
    this.streakNext = 0;
    this._streakAlive = 0;
    this._streakAcc = 0;   // spawn の 蓄積 (速さに 比例して 進む)
    const kgeo = new THREE.BufferGeometry();
    kgeo.setAttribute('position', new THREE.BufferAttribute(this.streakPos, 3));
    kgeo.setAttribute('color', new THREE.BufferAttribute(this.streakCol, 3));
    const kmat = new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.streaks = new THREE.LineSegments(kgeo, kmat);
    this.streaks.frustumCulled = false;
    this.streaks.visible = false;   // I60: 線が 無いコマは 描かない
    scene.add(this.streaks);

    // ---- 着地の輪 (I60): 中程度以上の 着地で 広がる 埃の 薄い輪。池 4 枚
    //   (全走り手で 共有・満杯の時は 古い 方を 上書き)。waves と 同じ 形
    //   (水平の RingGeometry 共有・scale と opacity だけ 毎フレーム 変える)
    //   だけ、色は D.dust・通常合成 — 「光」でなく 「埃」。
    this.landRings = [];
    this._lrNext = 0;
    this._lrAlive = 0;
    this._lrGeo = new THREE.RingGeometry(0.72, 1.0, 36);
    this._lrGeo.rotateX(-Math.PI / 2);   // 水平の 輪 (床に 沿って 広がる)
    for (let i = 0; i < MAX_LANDRING; i++) {
      const lm = new THREE.MeshBasicMaterial({
        color: new THREE.Color(D.dust), transparent: true, opacity: 0,
        depthWrite: false, side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(this._lrGeo, lm);
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.landRings.push({ m, life: 0, max: 0.4, r0: 0.24, r1: 1.1, op: 0.4, delay: 0 });
    }

    // ---- ゴールの光 (I60): ゴール門の 開いた 所に 残る きんいろの 光
    //   (約 2 秒・上昇 → 保ち → ゆっくり 消える)。池 3 枚 (ゴールごとに
    //   1 枚・満杯の時は 上書き)。加算合成・きんいろ ×1.7 (bloom 阈値 0.85
    //   を 超える — flash と 同じ 設計)。flash と 同じく allowOverride=false。
    this.goalLights = [];
    this._glNext = 0;
    this._glAlive = 0;
    for (let i = 0; i < MAX_GOALLIGHT; i++) {
      const gm = new THREE.SpriteMaterial({
        map: this._glow, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, opacity: 0,
      });
      gm.color.set(PAL.gold).multiplyScalar(1.7);
      gm.allowOverride = false;
      const s = new THREE.Sprite(gm);
      s.visible = false;
      scene.add(s);
      this.goalLights.push({ s, life: 0, max: 2.0, scale: 2.6, y0: 0, x0: 0, z0: 0 });
    }
  }

  // I14 後片付け: プールの geometry・材質・模様 (glow texture)・flash を解放して
  // scene から外す。粒の配列は JS の GC に 任せる (GPU 資源ではない)。
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._scene.remove(this.points, this.soft);
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.soft.geometry.dispose();
    this.soft.material.dispose();
    for (const f of this.flashes) {
      this._scene.remove(f.s);
      f.s.material.dispose();   // sprite の geometry は three 内部の共有なので 触らない
    }
    this.flashes.length = 0;
    // I24 3周目: 輪の 衝撃波も 解放 (geometry は 3 枚で 共有 1 枚)
    for (const w of this.waves) {
      this._scene.remove(w.m);
      w.m.material.dispose();
    }
    this.waves.length = 0;
    this._waveGeo.dispose();
    // 回 134 (I60): 走る時の効果 3 種も 解放 (test-dispose の 番人が 見る)
    this._scene.remove(this.streaks);
    this.streaks.geometry.dispose();
    this.streaks.material.dispose();
    for (const w of this.landRings) {
      this._scene.remove(w.m);
      w.m.material.dispose();   // geometry は 4 枚で 共有 1 枚 (下で 解放)
    }
    this.landRings.length = 0;
    this._lrGeo.dispose();
    for (const g of this.goalLights) {
      this._scene.remove(g.s);
      g.s.material.dispose();   // sprite の geometry は three 内部の 共有
    }
    this.goalLights.length = 0;
    this._puff.dispose();       // 回 97: soft の 塊の 模様
    this._glow.dispose();       // points と flash と goalLight の material が 共有 1 枚
  }

  // ---- 生成 (sparks)
  spawn(x, y, z, opts = {}) {
    const {
      count = 10, color = PAL.gold, speed = 3, up = 2, spread = 1,
      life = 0.7, gravity = -6, dir = null, dirBias = 0, ring = false, ringR = 0.25,
      delay = 0,
    } = opts;
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX_SPARK;
      if (this.life[i] <= 0) this._alive++;   // 空いてる slot を 使う時だけ 数える
      // I11 2周目: ring = 粒を 半径 ringR の 輪に 等間隔に 並べる (衝撃波・波)
      const a = ring ? (n / count) * Math.PI * 2 + Math.random() * 0.25
                     : Math.random() * Math.PI * 2;
      const r = ring ? ringR : Math.random() * spread * 0.3;
      this.pos[i * 3] = x + Math.cos(a) * r;
      this.pos[i * 3 + 1] = y + Math.random() * 0.15;
      this.pos[i * 3 + 2] = z + Math.sin(a) * r;
      const sp = speed * (0.4 + Math.random() * 0.6);
      const bx = dir ? dir.x * dirBias * speed : 0;   // 向きの かよせ
      const bz = dir ? dir.z * dirBias * speed : 0;
      this.vel[i * 3] = Math.cos(a) * sp + bx;
      this.vel[i * 3 + 1] = up * (0.5 + Math.random());
      this.vel[i * 3 + 2] = Math.sin(a) * sp + bz;
      this.life[i] = this.maxLife[i] = life * (0.6 + Math.random() * 0.8);
      this.grav[i] = gravity;
      this.delay[i] = delay;   // 回 97: 遅延中 は col が 0 のまま → 見えない
      this._c.set(color);
      // 少し明度を変えてばらつかせる
      const j = 0.85 + Math.random() * 0.3;
      this.base[i * 3] = Math.min(1, this._c.r * j);
      this.base[i * 3 + 1] = Math.min(1, this._c.g * j);
      this.base[i * 3 + 2] = Math.min(1, this._c.b * j);
    }
  }

  // ---- 生成 (soft: 土ぼこり・煙)
  spawnSoft(x, y, z, opts = {}) {
    const {
      count = 8, color = D.dust, speed = 1.5, up = 1, spread = 0.8,
      life = 0.6, size = 0.5, grow = 1.5, gravity = -1, alpha = 0.5, drag = 2,
      dir = null, dirBias = 0, ring = false, ringR = 0.25,
      spin = 0.9, delay = 0,
    } = opts;
    for (let n = 0; n < count; n++) {
      const i = this.snext;
      this.snext = (this.snext + 1) % MAX_SOFT;
      if (this.slife[i] <= 0) this._sAlive++;
      const a = ring ? (n / count) * Math.PI * 2 + Math.random() * 0.25
                     : Math.random() * Math.PI * 2;
      const r = ring ? ringR : Math.random() * spread * 0.35;
      this.spos[i * 3] = x + Math.cos(a) * r;
      this.spos[i * 3 + 1] = y + Math.random() * 0.12;
      this.spos[i * 3 + 2] = z + Math.sin(a) * r;
      const sp = speed * (0.4 + Math.random() * 0.6);
      const bx = dir ? dir.x * dirBias * speed : 0;
      const bz = dir ? dir.z * dirBias * speed : 0;
      this.svel[i * 3] = Math.cos(a) * sp + bx;
      this.svel[i * 3 + 1] = up * (0.5 + Math.random());
      this.svel[i * 3 + 2] = Math.sin(a) * sp + bz;
      this.slife[i] = this.smax[i] = life * (0.6 + Math.random() * 0.8);
      this.ssize0[i] = size * (0.7 + Math.random() * 0.6);
      this.sgrow[i] = grow;
      this.sgrav[i] = gravity;
      this.sdrag[i] = drag;
      this.salpha0[i] = alpha * (0.75 + Math.random() * 0.5);
      // 回 97: 粒ごとに 違う 向き・回る 速さ・遅延 (煙は ゆっくり 回る)
      this.srot[i] = Math.random() * Math.PI * 2;
      this.sspin[i] = (Math.random() * 2 - 1) * spin;
      this.sdelay[i] = delay;
      this._c.set(color);
      const j = 0.85 + Math.random() * 0.3;
      this.scol[i * 3] = Math.min(1, this._c.r * j);
      this.scol[i * 3 + 1] = Math.min(1, this._c.g * j);
      this.scol[i * 3 + 2] = Math.min(1, this._c.b * j);
    }
  }

  // ---- 一瞬の光 (はじかれた時・雲に落ちた時)
  // I24 3周目: 水平の 衝撃波の 輪 — r1 まで 広がって 消える (加算合成)。
  //   flash と 同じく プールから 使うので draw call は 最大 3 まで。
  wave(x, y, z, r1 = 3.0, life = 0.55) {
    const w = this.waves[this.waveNext];
    this.waveNext = (this.waveNext + 1) % MAX_WAVE;
    if (w.life <= 0) this._waveAlive++;
    w.life = w.max = life;
    w.r1 = r1;
    w.m.position.set(x, y, z);
    w.m.scale.setScalar(w.r0);
    w.m.material.opacity = 0.85;
    w.m.visible = true;
  }

  // ---- I60: 速い時の 流れる線 — 走者が 速い時に 前に 出て 後ろへ 流れすぎる 線。
  //   speed > STREAK_T の时だけ 出す (出現率 6..22 本/秒・速さに 比例)。
  //   spawn 位置は 走り手の 前 (1.2〜3.4 m)・横 ±1.7 m・足より 0.25〜1.7 m。
  //   向きは 進行方向、後ろへ speed×0.55 で 流れる — 走り手が 追い越して
  //   「速さ」が 読める。量は 薄く (最大 12 本・輝度 ≤ 0.52) —
  //   道と 走り手を 隠さない。
  speedLines(dt, x, y, z, dirX, dirZ, speed) {
    if (speed <= STREAK_T) { this._streakAcc = 0; return; }
    const k = Math.min(1, (speed - STREAK_T) / (STREAK_FULL - STREAK_T));
    this._streakAcc += dt * (6 + 16 * k);   // 6..22 本/秒
    const dl = Math.hypot(dirX, dirZ) || 1;
    const fx0 = dirX / dl, fz0 = dirZ / dl;   // 進行方向
    const rx = -fz0, rz = fx0;                // 右 (横 ずらし 用)
    const back = speed * 0.55;                // 後方への 流れ
    while (this._streakAcc >= 1) {
      this._streakAcc -= 1;
      const i = this.streakNext;
      this.streakNext = (this.streakNext + 1) % MAX_STREAK;
      if (this.streakLife[i] <= 0) this._streakAlive++;
      const ahead = 1.2 + Math.random() * 2.2;
      // 回 164 (I60 2周目): 線は 走り手の 体を 横切らない — 両側
      //   (|side| 0.55..1.7 m) に だけ 出す。「速さ」の 表示で
      //   走り手を 隠さない (道も 線の 間が 見える)。
      const side = (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 1.15);
      this.sx[i] = x + fx0 * ahead + rx * side;
      this.sy[i] = y + 0.25 + Math.random() * 1.45;
      this.sz[i] = z + fz0 * ahead + rz * side;
      this.sdx[i] = fx0; this.sdz[i] = fz0;
      this.sbk[i] = back;
      // 回 194 (I60 3周目): 横に 外へ ずらす 流れ — 線が 後ろへ 流れる
      //   うちに 中心 (走り手の 通る 道) から 剥がれる。速いほど 強い
      //   (0.22..0.52 m/s) — 道の 中心は 常に 空く。
      const smag = 0.22 + 0.30 * k;
      const ssgn = side < 0 ? -1 : 1;
      this.svx[i] = rx * ssgn * smag;
      this.svz[i] = rz * ssgn * smag;
      // 回 164 (I60 2周目): 長さを 速さに 比例して 伸ばす (速いほど 長い)。
      //   明るさは 変えない (薄さの 約束 ≤ 0.52 は そのまま)。
      this.slen[i] = (0.7 + Math.random() * 0.6) * (0.85 + 0.5 * k);
      this.streakLife[i] = this.streakMax[i] = 0.36 + Math.random() * 0.16;
      // きんいろ に すないろを 少し 混ぜた 色 — 明るさは 速さに 比例して
      // 上がる が 薄く 保つ (0.30..0.52)
      this._c.set(PAL.gold);
      const j = 0.30 + 0.22 * k;
      this.scr[i] = Math.min(1, this._c.r * j);
      this.scg[i] = Math.min(1, this._c.g * j);
      this.scb[i] = Math.min(1, this._c.b * j);
    }
  }

  // ---- I60: 着地の輪 — 中程度以上の 着地 (impact ≥ 5.5・main.js が 絞る)
  //   で 広がる 埃の 薄い輪。k = impact/14 (landDust と 同じ 目盛り)。
  //   池 4 枚を 回す (満杯の時は 古い 方を 上書き) — 何回でも 呼べる。
  landRing(x, y, z, impact = 8) {
    const k = Math.max(0, Math.min(1, impact / 14));
    this._landRingOne(x, y, z, 0.24, 0.80 + 0.60 * k, 0.30 + 0.16 * k, 0.30 + 0.12 * k, 0);
    // 回 164 (I60 2周目): 強い 着地 (impact > 9) では 主の輪の あとに
    //   遅延の 残響の 輪 — 同じ 池 4 枚の 1スロット (満杯の時は 上書き)。
    //   残響は 小さく 薄く 長い (埃が 地面を 転がって 沈む 感じ)。
    if (impact > 9) {
      // 回 194 (I60 3周目): 残響を impact に 比例して 大きく のんびり —
      //   強い 着地ほど 埃が 遠くまで 転がって 沈む 感じ。
      this._landRingOne(x, y, z, 0.18, 0.50 + 0.62 * k, 0.16 + 0.10 * k, 0.38, 0.09 + 0.09 * k);
    }
  }

  // 着地の輪 1枚を 池から 使う (landRing の 主/残響の 両方から 呼ぶ)。
  //   delay > 0 の間は 透明のまま (寿命も 進めない) — update() が 明けから
  //   広げ始める (粒の delay と 同じ 約束)。
  _landRingOne(x, y, z, r0, r1, op, life, delay) {
    const w = this.landRings[this._lrNext];
    this._lrNext = (this._lrNext + 1) % MAX_LANDRING;
    if (w.life <= 0) this._lrAlive++;
    w.life = w.max = life;
    w.r0 = r0;
    w.r1 = r1;
    w.op = op;
    w.delay = delay;
    w.m.position.set(x, y, z);
    w.m.scale.setScalar(r0);
    w.m.material.opacity = delay > 0 ? 0 : op;
    w.m.visible = true;
  }

  // ---- I60: ゴールの光 — ゴールした 瞬間、門の 開いた 所に きんいろの
  //   光を 残す (約 2 秒)。celebration.goalBurst が 呼ぶ (ゴールした 人
  //   すべて)。池 3 枚を 回す — 複数人の ゴールが 重なっても 壊れない。
  goalLight(x, y, z) {
    const g = this.goalLights[this._glNext];
    this._glNext = (this._glNext + 1) % MAX_GOALLIGHT;
    if (g.life <= 0) this._glAlive++;
    g.life = g.max = 2.0;
    g.y0 = y;
    g.x0 = x;   // 回 194: 揺れの 基準 (ホタルのように 浮く)
    g.z0 = z;
    g.s.visible = true;
    g.s.position.set(x, y, z);
    g.s.material.opacity = 0;
    g.s.scale.setScalar(g.scale * 0.7);
  }

  // ---- 一瞬の光 (はじかれた時・雲に落ちた時)
  // I11 2周目: boost を 引数に。色ごとに bloom 阈値 (0.85) を 超えるのに
  //   必要な倍率が 違う (きんいろ 1.6 で 足りる・すみれいろ は 6 必要 —
  //   輝度重みが 小さいため)。boost は 呼び出し側の 責任。
  flash(x, y, z, color, scale = 2.5, boost = 1.6) {
    const f = this.flashes[this.flashNext];
    this.flashNext = (this.flashNext + 1) % MAX_FLASH;
    if (f.life <= 0) this._flashAlive++;
    f.life = f.max = 0.28;
    f.scale = scale;
    f.s.visible = true;
    f.s.position.set(x, y, z);
    f.s.material.color.set(color).multiplyScalar(boost);  // bloom が拾う明るさ
    f.s.material.opacity = 0.9;
    f.s.scale.setScalar(scale * 0.4);
  }

  // ---- 效果图案 (呼び出しは従来と変わらない)
  dust(x, y, z, n = 8) {
    // 土ぼこり (落ちる床が崩れる時など・汎用)
    this.spawnSoft(x, y + 0.05, z, {
      count: n, color: D.dust, speed: 1.4, up: 0.9, spread: 0.7,
      life: 0.55, size: 0.5, grow: 1.6, gravity: -1.2, alpha: 0.5, drag: 2.2,
    });
  }

  jumpDust(x, y, z, dirX = 0, dirZ = 0) {
    // 踏み込み (I11 2周目): 土ぼこりを 「後ろへ 蹴り出す」形に。
    //   dir = 後ろ向き (main.js が yaw から 渡す)。かよせ 0.55 で
    //   走っている 向きと 逆の 側に 埃が 流れる — 「蹴った」が 読める。
    //   足もとの 小さな 輪 (ring) も 残す (量 は 従来と ほぼ 同じ)。
    const hasDir = dirX !== 0 || dirZ !== 0;
    const dl = hasDir ? Math.hypot(dirX, dirZ) : 1;
    const dir = hasDir ? { x: dirX / dl, z: dirZ / dl } : null;
    this.spawnSoft(x, y + 0.05, z, {
      count: 8, color: D.dust, speed: 2.0, up: 0.7, spread: 0.5,
      life: 0.45, size: 0.42, grow: 1.8, gravity: -1.0, alpha: 0.45, drag: 2.6,
      dir, dirBias: 0.55,
    });
    this.spawnSoft(x, y + 0.03, z, {
      count: 5, color: D.dust, speed: 1.2, up: 0.4, ring: true, ringR: 0.22,
      life: 0.35, size: 0.34, grow: 1.6, gravity: -0.8, alpha: 0.35, drag: 3.0,
    });
  }

  landDust(x, y, z, impact = 6) {
    // 着地: 落下速度 impact に 比例して 量と 広がりと 太さを 変える
    const k = Math.min(1, impact / 14);
    const n = 6 + Math.round(10 * k);
    this.spawnSoft(x, y + 0.05, z, {
      count: n, color: D.dust,
      speed: 1.6 + 2.6 * k, up: 0.8 + 1.2 * k, spread: 0.6 + 0.8 * k,
      life: 0.5 + 0.25 * k, size: 0.45 + 0.2 * k, grow: 1.7,
      gravity: -1.2, alpha: 0.5, drag: 2.4,
    });
    // I11 2周目: 地面を 転がる 「波」 — 低い 輪の 埃が 外へ 転がる。
    //   drag を 強めて 上へ 行かせず 地面に 沿わせて 広げる。
    //   回 97: 輪の 半径を impact に 比例して 広げ、強い 着地では
    //   主の 波の あとに 遅らせた 残響の 輪が 続く (delay)。
    this.spawnSoft(x, y + 0.04, z, {
      count: 6 + Math.round(8 * k), color: D.dust,
      speed: 2.2 + 2.5 * k, up: 0.25, ring: true, ringR: 0.26 + 0.3 * k,
      life: 0.4 + 0.2 * k, size: 0.4, grow: 2.0,
      gravity: -0.6, alpha: 0.4, drag: 3.2,
    });
    if (k > 0.3) {
      this.spawnSoft(x, y + 0.04, z, {
        count: 5 + Math.round(6 * k), color: D.dust,
        speed: 1.4 + 1.8 * k, up: 0.2, ring: true, ringR: 0.18,
        life: 0.42, size: 0.36, grow: 2.0,
        gravity: -0.5, alpha: 0.32, drag: 3.0,
        delay: 0.09 + 0.09 * k,
      });
    }
    if (impact > 10) {
      // 強い着地だけ きんいろの 小さな 粒 (土が 跳ねる 感じ)
      this.spawn(x, y + 0.1, z, {
        count: 5, color: PAL.sand, speed: 2.2, up: 1.6, spread: 0.7,
        life: 0.35, gravity: -6,
      });
    }
  }

  hitBurst(x, y, z, k = 0.5) {
    // はじかれた粒 (さんごいろ) + 光の粒 (きんいろ) + 埃 + 一瞬の 光
    // I08 3周目: k (0..1・はじきの 強さ = 棒の 速さから 決まる) で
    //   粒の 量・速さと 一瞬の 光の 大きさを 拡げる。
    //   速い棒ほど 派手な 粒 → 「速さが 違う」が FX でも 読める。
    const kk = Math.max(0, Math.min(1, k));
    this.spawn(x, y + 0.7, z, { count: Math.round(12 + 10 * kk), color: PAL.coral, speed: 4 + 2.4 * kk, up: 3, spread: 1.2, life: 0.6, gravity: -8 });
    this.spawn(x, y + 0.7, z, { count: Math.round(6 + 6 * kk), color: PAL.gold, speed: 3, up: 4, spread: 0.8, life: 0.5, gravity: -8 });
    // I11 2周目: 水平の 「衝撃波」 — さんごいろの 粒が 輪に 並んで 外へ。
    //   上を 向く 粒と 違い 地面に 沿って 広がる ので 「叩かれた」が 読める。
    this.spawn(x, y + 0.5, z, {
      count: Math.round(10 + 10 * kk), color: PAL.coral, speed: 5 + 3 * kk, up: 0.4, ring: true, ringR: 0.2,
      life: 0.32, gravity: -2,
    });
    // 回 97: 衝撃波の 「残響」 — 主の 輪の あとに 小さい さんごいろの 輪が
    //   少し 遅れて 広がる (強い はじきほど 大きい・遅い)。
    this.spawn(x, y + 0.45, z, {
      count: Math.round(8 + 6 * kk), color: PAL.coral, speed: 3.5 + 2.5 * kk, up: 0.3, ring: true, ringR: 0.14,
      life: 0.3, gravity: -2, delay: 0.07 + 0.06 * kk,
    });
    this.spawnSoft(x, y + 0.6, z, {
      count: 6, color: D.dust, speed: 1.8, up: 1.0, spread: 0.8,
      life: 0.5, size: 0.5, grow: 1.5, gravity: -1.0, alpha: 0.35, drag: 2.5,
    });
    this.flash(x, y + 0.7, z, PAL.gold, 1.9 + 1.4 * kk);
  }

  splash(x, y, z) {
    // 雲に落ちた時: 光の粒の しぶき + 雲の 煙 (大きく ゆっくり 立ちのぼる)
    this.spawn(x, y, z, { count: 22, color: PAL.sand, speed: 2.5, up: 5, spread: 1.6, life: 1.1, gravity: -4 });
    this.spawn(x, y, z, { count: 10, color: PAL.violet, speed: 1.5, up: 6, spread: 1.0, life: 1.3, gravity: -3 });
    this.spawnSoft(x, y + 0.2, z, {
      count: 10, color: PAL.sand, speed: 1.6, up: 1.6, spread: 1.4,
      life: 1.4, size: 1.1, grow: 2.2, gravity: 0.4, alpha: 0.55, drag: 1.6,
    });
    this.spawnSoft(x, y + 0.2, z, {
      count: 5, color: D.dust, speed: 1.0, up: 0.8, spread: 1.0,
      life: 1.7, size: 0.9, grow: 2.0, gravity: 0.2, alpha: 0.4, drag: 1.8,
    });
    // I11 2周目: 雲から 立ちのぼる 「煙の 柱」 — 輪に 並んだ 大きな 雲の
    //   粒が ゆっくり 上へ (雲の海に 落ちた ことが 遠くからでも 読める)。
    this.spawnSoft(x, y + 0.1, z, {
      count: 8, color: PAL.sand, speed: 1.1, up: 2.6, ring: true, ringR: 0.5,
      life: 1.6, size: 1.2, grow: 2.4, gravity: 0.3, alpha: 0.5, drag: 1.4,
    });
    // 回 97: 雲の 表面を 伝う 2番目の 波 — 主の しぶき の 後に
    //   ゆっくり 広がる すないろの 輪 (落ちた 場所が 遠くからでも 読める)。
    this.spawnSoft(x, y + 0.05, z, {
      count: 10, color: PAL.sand, speed: 1.5, up: 0.25, ring: true, ringR: 0.55,
      life: 1.2, size: 0.9, grow: 2.2, gravity: 0.1, alpha: 0.4, drag: 1.5,
      delay: 0.26,
    });
    // すみれいろの 一瞬の 光 (雲の海に 落ちた 印)。boost 6 で
    //   輝度 0.9 > bloom 阈値 0.85 (きんいろの flash と 同じ 設計)。
    this.flash(x, y + 0.6, z, PAL.violet, 3.0, 6.0);
  }

  checkpointPulse(x, y, z, strength = 1) {
    // I24: チェックポイントを 通った瞬間 — すみれいろ (安全な光) の
    //   粒が のぼって 一瞬の 光。プールから 使うので draw call は 増えない。
    // I24 2周目: 水平の 輪を 追加 (遠くからでも 「通った」が 読める) +
    //   strength (進みぐあい 0〜1) で 粒と 光の 大きさを 伸ばす。
    this.spawn(x, y + 0.5, z, { count: 14, color: PAL.violet, speed: 2.0, up: 3.6, spread: 1.1, life: 0.7, gravity: -3 });
    this.spawn(x, y + 0.3, z, { count: 6, color: PAL.gold, speed: 1.5, up: 2.4, spread: 0.6, life: 0.5, gravity: -3 });
    this.spawn(x, y + 0.2, z, {
      count: 10 + Math.round(6 * strength), color: PAL.violet,
      speed: 3.2, up: 0.5, spread: 0.5, ring: true, ringR: 0.3,
      life: 0.5, gravity: -1.5,
    });
    // I24 3周目: 水平の 衝撃波の 輪 — strength (進みぐあい) で 広がりも 上がる。
    //   「通った」が 輪の 形でも 読める (粒だけでなく 遠くからでも)。
    this.wave(x, y + 0.12, z, 2.4 + 1.4 * strength, 0.55);
    this.flash(x, y + 1.2, z, PAL.violet, 2.4 + 0.8 * strength);
  }

  respawnGlow(x, y, z) {
    // I24 2周目: 走り直し地点 (チェックポイント) に 立つ 光の柱 —
    //   すみれいろ (安全な光) の 粒が 上へ のぼり、雲の 煙の 輪が 広がる。
    //   「ここから もういちど」が 画面で 読める。プールから 使うので
    //   draw call は 増えない。
    this.spawn(x, y + 0.2, z, { count: 16, color: PAL.violet, speed: 1.2, up: 4.2, spread: 0.7, life: 0.9, gravity: 1.2 });
    this.spawnSoft(x, y + 0.1, z, {
      count: 8, color: PAL.sand, speed: 0.9, up: 2.2, ring: true, ringR: 0.4,
      life: 1.1, size: 1.0, grow: 1.8, gravity: 0.4, alpha: 0.45, drag: 1.2,
    });
    // I24 3周目: 「こっちへ 走る」の 目印 — すみれの 粒が 進行方向 (-z)
    //   へ 流れる (リスポーン直後の 向きが 一目で 分かる)。
    this.spawn(x, y + 0.5, z, {
      count: 10, color: PAL.violet, speed: 2.4, up: 0.5, spread: 0.4,
      dir: { x: 0, z: -1 }, dirBias: 0.85, life: 0.55, gravity: -0.6,
    });
    // I24 3周目: 走り直し地点の 輪 — 「ここから」が 読める。
    this.wave(x, y + 0.12, z, 2.2, 0.6);
    this.flash(x, y + 0.8, z, PAL.violet, 2.2, 5.0);
  }

  confetti(x, y, z) {
    const cols = [PAL.gold, PAL.coral, PAL.violet, PAL.sand];
    for (const c of cols) {
      this.spawn(x, y + 1.5, z, { count: 12, color: c, speed: 3.5, up: 5, spread: 1.5, life: 1.6, gravity: -5 });
    }
  }

  update(dt) {
    // sparks (I32: 生存者が いるコマだけ 回す・空のときは アップロードも しない)
    if (this._alive > 0) {
      for (let i = 0; i < MAX_SPARK; i++) {
      if (this.life[i] <= 0) continue;
      // 回 97: 遅延中 は 動かず 見えない (col は 0 のまま・寿命も 減らさない)
      if (this.delay[i] > 0) { this.delay[i] -= dt; continue; }
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this._alive--;
        this.pos[i * 3 + 1] = -9999;
        this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0;
        continue;
      }
      this.vel[i * 3 + 1] += this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = this.life[i] / this.maxLife[i];
        this.col[i * 3] = this.base[i * 3] * f;
        this.col[i * 3 + 1] = this.base[i * 3 + 1] * f;
        this.col[i * 3 + 2] = this.base[i * 3 + 2] * f;
      }
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
    }

    // soft (土ぼこり・煙): drag 付き・膨らみ・フェードイン/アウト (I32: 同上)
    if (this._sAlive > 0) {
      for (let i = 0; i < MAX_SOFT; i++) {
      if (this.slife[i] <= 0) continue;
      // 回 97: 遅延中 は 動かず 透明のまま (寿命も 減らさない →
      //   フェードインは 遅延の 後に 始まる)。粒の 回転は 遅延中も 続ける。
      if (this.sdelay[i] > 0) {
        this.sdelay[i] -= dt;
        this.srot[i] += this.sspin[i] * dt;
        continue;
      }
      this.slife[i] -= dt;
      if (this.slife[i] <= 0) {
        this._sAlive--;
        this.spos[i * 3 + 1] = -9999;
        this.salpha[i] = 0;
        continue;
      }
      this.srot[i] += this.sspin[i] * dt;
      const drag = Math.max(0, 1 - this.sdrag[i] * dt);
      this.svel[i * 3] *= drag;
      this.svel[i * 3 + 2] *= drag;
      this.svel[i * 3 + 1] = this.svel[i * 3 + 1] * drag + this.sgrav[i] * dt;
      this.spos[i * 3] += this.svel[i * 3] * dt;
      this.spos[i * 3 + 1] += this.svel[i * 3 + 1] * dt;
      this.spos[i * 3 + 2] += this.svel[i * 3 + 2] * dt;
      const f = this.slife[i] / this.smax[i];   // 1 → 0
      const age = 1 - f;
      const fadeIn = Math.min(1, age / 0.12);   //  sudden に 出ない
      const fadeOut = Math.min(1, f / 0.45);    //  最後は やわらかく 消える
        this.salpha[i] = this.salpha0[i] * fadeIn * fadeOut;
        this.ssize[i] = this.ssize0[i] * (1 + this.sgrow[i] * age);
      }
      const sa = this.soft.geometry.attributes;
      sa.position.needsUpdate = true;
      sa.aColor.needsUpdate = true;
      sa.aSize.needsUpdate = true;
      sa.aAlpha.needsUpdate = true;
      sa.aRot.needsUpdate = true;   // 回 97: 粒ごとの 回転
    }

    // flash: 大きく 広がって すぐ 消える (I32: 同上)
    if (this._flashAlive > 0) for (const f of this.flashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) { f.s.visible = false; f.s.material.opacity = 0; this._flashAlive--; continue; }
      const k = 1 - f.life / f.max;            // 0 → 1
      f.s.scale.setScalar(f.scale * (0.4 + k * 1.4));
      f.s.material.opacity = 0.9 * (1 - k) * (1 - k);
    }

    // waves (I24 3周目): 輪が 広がって 消える (ease-out・加算合成の フェード)
    if (this._waveAlive > 0) for (const w of this.waves) {
      if (w.life <= 0) continue;
      w.life -= dt;
      if (w.life <= 0) { w.m.visible = false; w.m.material.opacity = 0; this._waveAlive--; continue; }
      const k = 1 - w.life / w.max;            // 0 → 1
      const e = 1 - (1 - k) * (1 - k);         // ease-out (素早く 出て ゆっくり 止まる)
      w.m.scale.setScalar(w.r0 + (w.r1 - w.r0) * e);
      w.m.material.opacity = 0.85 * (1 - k) * (1 - k);
    }

    // speed streaks (I60): 後ろへ 流れて 消える (頭が 明るく 尻が 暗い)
    if (this._streakAlive > 0) {
      for (let i = 0; i < MAX_STREAK; i++) {
        if (this.streakLife[i] <= 0) continue;
        this.streakLife[i] -= dt;
        if (this.streakLife[i] <= 0) {
          this._streakAlive--;
          // 死んだ線は 色を 0 に (加算合成で 見えない)
          const od = i * 6;
          this.streakCol[od] = this.streakCol[od + 1] = this.streakCol[od + 2] = 0;
          this.streakCol[od + 3] = this.streakCol[od + 4] = this.streakCol[od + 5] = 0;
          continue;
        }
        this.sx[i] -= this.sdx[i] * this.sbk[i] * dt;
        this.sz[i] -= this.sdz[i] * this.sbk[i] * dt;
        this.sx[i] += this.svx[i] * dt;   // 回 194: 横への 外側 流れ
        this.sz[i] += this.svz[i] * dt;
        const f = this.streakLife[i] / this.streakMax[i];   // 1 → 0
        const age = 1 - f;
        const a = Math.min(1, age / 0.10) * Math.min(1, f / 0.45);
        const o = i * 6;
        this.streakPos[o] = this.sx[i];
        this.streakPos[o + 1] = this.sy[i];
        this.streakPos[o + 2] = this.sz[i];
        this.streakPos[o + 3] = this.sx[i] - this.sdx[i] * this.slen[i];
        this.streakPos[o + 4] = this.sy[i];
        this.streakPos[o + 5] = this.sz[i] - this.sdz[i] * this.slen[i];
        this.streakCol[o] = this.scr[i] * a;
        this.streakCol[o + 1] = this.scg[i] * a;
        this.streakCol[o + 2] = this.scb[i] * a;
        this.streakCol[o + 3] = this.scr[i] * a * 0.12;   // 尻は 暗く (テーパー)
        this.streakCol[o + 4] = this.scg[i] * a * 0.12;
        this.streakCol[o + 5] = this.scb[i] * a * 0.12;
      }
      this.streaks.geometry.attributes.position.needsUpdate = true;
      this.streaks.geometry.attributes.color.needsUpdate = true;
    }
    this.streaks.visible = this._streakAlive > 0;

    // 着地の輪 (I60): 広がって 消える (waves と 同じ ease-out)。
    //   回 164 (I60 2周目): delay の間は 動かない・透明のまま (残響の 輪)。
    if (this._lrAlive > 0) for (const w of this.landRings) {
      if (w.life <= 0) continue;
      if (w.delay > 0) { w.delay -= dt; continue; }
      w.life -= dt;
      if (w.life <= 0) { w.m.visible = false; w.m.material.opacity = 0; this._lrAlive--; continue; }
      const k = 1 - w.life / w.max;            // 0 → 1
      const e = 1 - (1 - k) * (1 - k);         // ease-out
      w.m.scale.setScalar(w.r0 + (w.r1 - w.r0) * e);
      // 回 194 (I60 3周目): 速い フェードイン (0.08 s) — 輪が ポンと
      //   全輝度で 出ない (埃が 立ちのぼる 感じ)。ピークは 無変更。
      const fin = Math.min(1, (k * w.max) / 0.08);
      w.m.material.opacity = w.op * fin * (1 - k) * (1 - k);
    }

    // ゴールの光 (I60): 0.22 s で 立ち、保って、最後 1.0 s で 消える
    //   (scaleは ゆっくり 広がる — 呼吸の ように)
    if (this._glAlive > 0) for (const g of this.goalLights) {
      if (g.life <= 0) continue;
      g.life -= dt;
      if (g.life <= 0) { g.s.visible = false; g.s.material.opacity = 0; this._glAlive--; continue; }
      const k = 1 - g.life / g.max;            // 0 → 1
      const age = k * g.max;
      // 回 164 (I60 2周目): 呼吸 + ゆっくり 上昇 — ホタルコのように 光が
      //   浮いて 上がる。上限 0.8 で 抑える (道と 走り手を 隠さない量)。
      // 回 194 (I60 3周目): 呼吸を 2つの 周波数に (主 5.0 + 倍音 11.3 —
      //   ホタルの 瞬き・ピーク 0.7×1.12 = 0.784 のまま) + 上昇は ease-out
      //   (先に 上がって から のんびり 浮く) + 小さい 揺れ (±0.06 m)。
      const breathe = 1 + 0.08 * Math.sin(age * 5.0) + 0.04 * Math.sin(age * 11.3 + 1.0);
      const a = Math.min(1, age / 0.22) * Math.min(1, (g.max - age) / 1.0) * 0.7 * breathe;
      g.s.material.opacity = Math.min(0.8, a);
      const rise = 1 - (1 - k) * (1 - k);   // ease-out (前重型)
      g.s.position.y = g.y0 + 0.30 * rise;
      g.s.position.x = g.x0 + 0.06 * Math.sin(age * 2.3);
      g.s.position.z = g.z0 + 0.06 * Math.cos(age * 1.9);
      g.s.scale.setScalar(g.scale * (0.7 + 0.3 * k));
    }

    // I06 2周目: プールが 空のとき 非表示にして 本描画の draw call を 2 つ 削る。
    //   死んだ粒は 元々 y=-9999 (画面外・col/aAlpha も 0) なので 隠しても 画面は 変わらない。
    //   spawn は update の 前に 起きる (updateRunner → fx.update → render) ので、
    //   生まれたての粒は もう _alive に入っており、このコマに visible が 正しく 戻る。
    this.points.visible = this._alive > 0;
    this.soft.visible = this._sAlive > 0;
  }
}