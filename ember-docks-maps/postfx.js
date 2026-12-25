// postfx.js — 後処理チェーンとリサイズ (回 27 で main.js から切り出し)
//
// チェーンの順: RenderPass → GTAOPass → UnrealBloomPass → OutputPass → GradePass → SMAAPass → FXAAPass
//   - GTAO は Render の直後 (回 40 / I38): 物の接する所の暗さ (アンビエントオクルージョン)。
//     linear の beauty 画像に掛けるので Bloom の前に置く (光る物の閾値計算は
//     "暗くなった後の画" と揃う)。GTAOPass は GBuffer (normal+depth) を
//     自分で描き直すので、影の再描画を避けるため main.js が
//     shadowMap.autoUpdate=false + 毎フレーム needsUpdate を設定している。
//   - Bloom は Output の前: threshold は linear 輝度と比べる (回 8 で数値を揃えた)
//   - OutputPass が ACES トーンマップ + sRGB 変換をする
//   - GradePass (回 37 / I35): sRGB 画像に軽い周辺減光 (vignette) と色の調整。
//     AA の前に置くことで、AA は "最終的な画" 上でエッジ検出を続けられる。
//     vignette は滑らかな減光なので新しいエッジを作らない (AA の仕事は変わらない)。
//   - SMAAPass (回 67 / I25 2 周目): 1 周目 (回 1・回 27) は FXAA だけだった。
//     SMAA は "エッジ検出 → 探索 → 近傍ブレンド" の 3 パスで段差の階段を
//     本物のなめらかな線にする (FXAA の "輪郭を滲ませる" と違う仕事)。
//     ★ 置く場所は Output の後 (sRGB 画像の上)。vendor の SMAAPass の
//     JSDoc は "linear-srgb で動くので Output の前" と書くが、それは
//     "変換後の段階がない" 典型パイプライン向けの既定の助言。SMAA の
//     定数 (しきい値 RGB 差 0.1・area/search テクスチャ) は sRGB の知覚値
//     [0,1] 向けに調整されている (SMAAShader.js を読んで確認: 変換はせず
//     生の RGB 差をそのまま 0.1 と比べる)。このシーンでは
//       - linear 側に置くと: 暗部が linear で潰れて影のぎざぎざが見えなくなり
//         (sRGB 0.1↔0.3 の見える差が linear では 0.063 < 0.1)、
//         bloom の linear 輝度 1 を超える所 (光る物の回り) では差分が過剰に
//         大きく "光の回りが全部エッジ" になって滲む (回 27 の分析)。
//       - sRGB 側に置くと: 0.1 のしきい値が "見える差 25/255" として
//         設計どおり働き、影の縁も光の縁も正しく検出される。
//     なので Output + Grade の後の sRGB 画像に置く (FXAA と同じ側)。
//   - FXAA は最後に置く (回 1 からのまま): SMAA が取り残した細いエッジを
//     拾う 1 回の安い仕事。SMAA の前に置くと "ならされた縁" を検出すること
//     になり逆効果なので、必ず SMAA の後。
//     (ART は「SMAA か FXAA」のどちらでもよい — 両方入れているので決まり違反ではない)
//
// AA の解像度 (FXAA の resolution uniform・SMAA の edges/weights RT と
// 3 material の resolution uniform) は 1/(実効ピクセル)。EffectComposer.setSize は
// 論理サイズ × pixelRatio を各パスの setSize に渡すので、composer と renderer の
// pixelRatio が一致している限り画面の大きさ変更にも追従する (resizePostFX が担保)。
// SMAAPass.setSize は RT と uniform を受け取ったサイズで作り直すので、
// wrapper なしでリサイズに追従する (bloom / GTAO と違い "フル解像度が正解" のパス)。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { PALETTE } from './textures.js';

// Bloom のパラメータ (回 8: 光る物だけが閾値 0.82 を超えて光る)
// 回 49 (I07 2 周目): "光る強さ" を一段上げた。
//   threshold は "光る物だけが光る" の番人なので動かさない (0.82 のまま)。
//   strength 0.65 → 0.8: 閾値を超えた物の回りの halo が約 23% 強くなる。
//   radius 0.55 → 0.6: halo が少し wider になる (光の "広がり" の読み)。
//   光らない物の輝度は一番明るい夕日下面でも閾値未満 (tools/glow-check.mjs が
//   runtime で全 material を走査して "0 か 閾値以上" を検査する) ので、
//   強さを上げても "光る物だけが光る" は構造で保たれる。
export const BLOOM_STRENGTH = 0.8;
export const BLOOM_RADIUS = 0.6;
export const BLOOM_THRESHOLD = 0.82;

// Bloom の解像度スケール (回 34 / I32: fps を守る)。
// UnrealBloomPass は 5 段の mip blur + composite を毎フレームやるので、
// 後処理のうち fillrate が最も重い。bloom は "ぼやけた光" の効果なので
// 線形解像度を 1/2 にしても (fillrate は 1/4) 見た目はほぼ変わらない:
// 最終の合成はフル解像度の quad が bloom テクスチャを bilinear で
// サンプリングするだけなので、光の "広がり" は同じで "輪郭の鋭さ" だけ
// やわらぐ (radius 0.55 の glow では知覚しにくい)。
// threshold / strength / radius の数値 (回 8 の "光る物だけが光る") は不変。
export const BLOOM_RESOLUTION_SCALE = 0.5;

// composer.setSize が渡す "実効サイズ" (論理サイズ × pixelRatio) から
// bloom の作業サイズを作る。最低 4×4 (0 割防止: mip が 0 割れする)。
export function bloomWorkingSize(effWidth, effHeight){
  return [
    Math.max(4, Math.floor(effWidth * BLOOM_RESOLUTION_SCALE)),
    Math.max(4, Math.floor(effHeight * BLOOM_RESOLUTION_SCALE)),
  ];
}

// ---- 接する所の暗さ (回 40 / I38): GTAO ----
// GTAOPass は "軽く" の守備範囲を数値で決める:
//   - 作業サイズは実効ピクセルの 1/2 (bloom と同じ理由: AO は滑らかな効果なので
//     線形解像度を落っても見た目はほぼ変わらない。fillrate は 1/4)。
//     setSize の wrapper を通す (回 34 の教訓: リサイズでフル解像度に戻さない)。
//   - radius 0.6m: コンテナ (2.6m)・木箱 (1.3m)・低い壁・床の "接する所" の
//     暗さが出る範囲。それより大きいと凹みの全局的な影になり "重い"。
//   - thickness 0.3: 視差方向の許容。大きくすると薄い物 (鉄柱など) の向こう
//     側まで暗くなる (漏れ)。小さすぎると接する所の暗さが消える。
//   - blendIntensity 0.75: 最終乗算 mix(1, ao, 0.75)。"軽く" の上限側。
// 影 (PCFShadowMap) とは別物: GTAO は "物の接する所の閉じた暗さ" を足すだけ。
//
// 回 81 (I38 2 周目): "一段良く" は 4 つの値と 1 つの読み直し。
//   1) distanceExponent 1.0 → 1.25。GTAOShader のサンプルオフセットは
//      sampleDir × radius × pow((j+1)/STEPS, distanceExponent) で決まる
//      (vendor の GTAOShader.js 223 行を確認)。指数を上げるとサンプルが
//      面付近に寄り、AO が "広い soft 影" ではなく "接する所の閉じた暗さ" を
//      測るようになる (凹みの線が締まる)。1.25 は "締まる" の量で、
//      2 以上は凹みの全局的な閉じになり "重い" 側に出る。
//   2) scale 1.0 → 1.1。ao = pow(ao, scale) (同 shader 255 行) は
//      閉じた所 (ao < 1) だけ deep になり、開けた所 (ao = 1) は 1 のまま。
//      "接する所の暗さ" を 1 段出す量 (blend 0.75 の上限側は変えない)。
//   3) samples 10 → 12 (既定 16 の間)。締まった AO はノイズが目立ちやすい
//      ので 1 段増やす。重さは 1/2 解像度の AO パスだけで +20%。
//      点検の fps が落ちたらここを 10 に戻すのが最初の選択枝。
//   4) denoise の "ゲート" を [0,1] の AO に合わせて締めた (vendor 既定は
//      白黒画像向けでは緩すぎる)。PoissonDenoiseShader の重みは
//      lumaSimilarity = max(1 - lumaDiff / lumaPhi, 0)・
//      depthSimilarity = max(1 - depthDiff / depthPhi, 0)・
//      normalSimilarity = pow(max(dot, 0), normalPhi) (vendor を読んで確認)。
//      AO は 0..1 なので lumaDiff は 1 以下: 既定 lumaPhi 10 では重みが
//      常に 0.9 以上 = "ゲートがほぼ効いていない" で、接する所の暗さまで
//      radius 8 テクセル (1/2 解像度 = 画面 16px) で平滑化されてにじむ。
//      depthPhi 2m も "段差 2m まで同じ面" という緩さで、容器と床の接する
//      所の階調をならす。そこで:
//        lumaPhi 1.0  — AO の "縁" (差 1) で重み 0 = 接する所の線を保つ
//        depthPhi 0.5 — 0.5m の段差でゲート (同じ面内の平滑化は保つ)
//        normalPhi 4  — 面の曲がり (creases) で重みを落とす (既定 3)
//      radius 8 / samples 16 / rings 2 / radiusExponent 2 は vendor 既定のまま
//      (ゲートを締めたうえでカーネルの広さは従来と同一)。
//   マップ非依存: このブロックは maps/ を import しない (gtao-check が検査)。
//   チェーンは scene 全体に掛かるので "今あるマップ全部" に自動で効く。
export const GTAO_RESOLUTION_SCALE = 0.5;
export const GTAO_RADIUS = 0.6;          // メートル (世界単位)
export const GTAO_THICKNESS = 0.3;       // 視差方向の Occlusion 許容
export const GTAO_SAMPLES = 12;          // AO レイのサンプル数 (既定 16・回 81: 10→12)
export const GTAO_DISTANCE_EXPONENT = 1.25; // サンプルの面寄り度 (回 81: 1.0→1.25)
export const GTAO_SCALE = 1.1;           // 閉じた所の deep さ (回 81: 1.0→1.1)
export const GTAO_BLEND_INTENSITY = 0.75; // 最終乗算の強さ (0..1]
// Poisson denoise の重み (回 81): [0,1] の AO に合わせて締めた値
export const GTAO_PD_SAMPLES = 16;       // カーネルのサンプル数 (vendor 既定)
export const GTAO_PD_RINGS = 2;          // カーネルのリング数 (vendor 既定)
export const GTAO_PD_RADIUS_EXPONENT = 2; // カーネルの半径指数 (vendor 既定)
export const GTAO_PD_RADIUS = 8;         // カーネル半径 (texel・1/2 解像度基準)
export const GTAO_PD_LUMA_PHI = 1.0;     // AO の縁でゲート (vendor 既定 10 は緩い)
export const GTAO_PD_DEPTH_PHI = 0.5;    // 段差 0.5m でゲート (vendor 既定 2)
export const GTAO_PD_NORMAL_PHI = 4;     // crease でゲート (vendor 既定 3)

// composer.setSize が渡す "実効サイズ" から GTAO の作業サイズを作る。
// 最低 4×4 (0 割防止: RT と解像度 uniform が 0 になる)。
export function gtaoWorkingSize(effWidth, effHeight){
  return [
    Math.max(4, Math.floor(effWidth * GTAO_RESOLUTION_SCALE)),
    Math.max(4, Math.floor(effHeight * GTAO_RESOLUTION_SCALE)),
  ];
}

// ---- 画面の仕上げ (回 37 / I35): vignette と色の調整 ----
// 回 53 (I35 2 周目): "一段良く" の中身は 3 つ。量は "軽い" の守備範囲のまま。
//   1) vignette を **アスペクト補正** にした。従来は uv 空間の半径 (d =
//      length(uv-0.5)×√2) なので、横に長い窗口では減光の輪郭が画面より
//      横に引き伸ばされ "コーナだけが沈む" 形になっていた。本物のレンズの
//      減光は画面座標でほぼ円。uv にアスペクトを掛けてからコーナ距離で
//      正規化するので、コーナは常に d=1 (減光量は従来と同一)、縁の中央は
//      窗口の比に応じてゆるやかに (横長ほど減りが浅く) なる。
//      uAspect は createPostFX と resizePostFX の両方がlogicalSize の比で
//      書く (1 箇所の規則: aa-check / resize-check が検査)。
//   2) 減光した縁だけ **彩度を少し落とす** (コーナで 15% まで)。レンズの
//      周辺減光は光の量だけでなく "色も薄れる" ので、それを出す。luma へ
//      補間するだけなので色相は不変 (ART の 5 色の系統は変わらない)。
//   3) 出力の直前に **dither (±0.5/255 のハッシュノイズ)** を足す。滑らかな
//      減光と空のグラデーションは 8bit 出力で band (階調の段) になりやすい。
//      各チャンネルに同じ量を足すので色相は不変。AA の後ろではなく前に
//      置く (段を壊すのは "ならされる前" の画)。量しきい値は 1/255 の半分
//      なので知覚できる変化はしない (band を 1 段減らすのが仕事)。
// 色の調整は ART の 5 色から外れないことを構造で保証する:
//   - contrast / saturation / corner desat は色相を保つ演算
//     (S 字カーブ・luma からの補間・luma への補間)
//   - tint は PALETTE の紺 (影側) と橙 (光側) をそのまま加算する。
//     新しい色リテラルは作らない (uniform の値も hex の byte から直接作る)
// 量は "軽い" の守備範囲: 端の減光は最大 18%、tint は各 3〜4.5%。
export const GRADE_VIGNETTE_STRENGTH = 0.18; // 画面端 (コーナ) の最大減光
export const GRADE_VIGNETTE_INNER = 0.45;    // ここの内側は減光なし
export const GRADE_VIGNETTE_OUTER = 1.0;     // こことコーナ (d=1) の間だけ減光
export const GRADE_CONTRAST = 0.12;          // S 字カーブへの補間量 (中間調のコントラスト)
export const GRADE_SATURATION = 0.10;        // luma から遠ざける量 (色相は不変)。0.06→0.10: 5 色の彩度を出す (I04 2 周目)
export const GRADE_SHADOW_TINT = 0.03;       // 影に紺を足す量
export const GRADE_HIGHLIGHT_TINT = 0.045;   // 明るい所に橙を足す量 (夕方の雰囲気)
export const GRADE_CORNER_DESAT = 0.15;      // 減光した縁の彩度を下げる量 (回 53 / I35 2 周目)
export const GRADE_DITHER = 1.0 / 255.0;     // band 防止のノイズの振幅 (±半分) (回 53)

// hex → sRGB の 0..1 成分。THREE.Color は作業空間 (linear) に変換するので使わず、
// byte を直接割る (uniform は "画像と同じ sRGB の値" でなければならない)。
function srgb01(hexValue){
  return new THREE.Vector3(
    ((hexValue >> 16) & 255) / 255,
    ((hexValue >> 8) & 255) / 255,
    (hexValue & 255) / 255);
}

export const GradeShader = {
  name: 'GradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uVignetteStrength: { value: GRADE_VIGNETTE_STRENGTH },
    uVignetteInner: { value: GRADE_VIGNETTE_INNER },
    uVignetteOuter: { value: GRADE_VIGNETTE_OUTER },
    uContrast: { value: GRADE_CONTRAST },
    uSaturation: { value: GRADE_SATURATION },
    uShadowTint: { value: srgb01(PALETTE.navy) },
    uShadowTintAmt: { value: GRADE_SHADOW_TINT },
    uHighlightTint: { value: srgb01(PALETTE.orange) },
    uHighlightTintAmt: { value: GRADE_HIGHLIGHT_TINT },
    uCornerDesat: { value: GRADE_CORNER_DESAT },
    uAspect: { value: 16 / 9 }, // createPostFX / resizePostFX がlogicalSize の比で上書き
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uVignetteStrength;
    uniform float uVignetteInner;
    uniform float uVignetteOuter;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uShadowTintAmt;
    uniform float uHighlightTintAmt;
    uniform float uCornerDesat;
    uniform float uAspect;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    varying vec2 vUv;

    void main(){
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // 1) 中間調のコントラスト: S 字カーブへ少し補間 (色相は不変)
      vec3 sc = col * col * (3.0 - 2.0 * col);
      col = mix(col, sc, uContrast);

      // 2) 彩度を少し上げる: luma から遠ざける (色相は不変)
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, 1.0 + uSaturation);

      // 3) split tint: 影は紺・明るい所は橙 (どちらも ART の色をそのまま足す)
      col += uShadowTint * uShadowTintAmt * (1.0 - smoothstep(0.0, 0.55, l));
      col += uHighlightTint * uHighlightTintAmt * smoothstep(0.55, 1.0, l);

      // 4) 周辺減光: アスペクト補正済み (回 53)。画面座標で円の輪郭。
      //    uv に aspect を掛けてコーナ距離 (0.5×√(a²+1)) で割るので、
      //    コーナは常に d=1・減光量は従来 (最大 18%) と同一。縁の中央は
      //    窗口が横長になるほど浅くなる (本物のレンズの減光の形)。
      //    滑らかな減光だけなので新しいエッジは作らない (AA はその後で
      //    最終画をならす)
      vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
      float d = length(p) / (0.5 * sqrt(uAspect * uAspect + 1.0));
      float vig = smoothstep(uVignetteInner, uVignetteOuter, d);

      // 5) 減光した縁だけ彩度を少し落とす (luma へ補間 = 色相は不変)。
      //    レンズの周辺減光は "光が量が減る" だけでなく "色が薄れる" ので、
      //    その薄れを出す。コーナで最大 uCornerDesat (15%)。
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, vec3(l2), uCornerDesat * vig);

      col *= 1.0 - uVignetteStrength * vig;

      // 6) dither: band 防止 (回 53)。滑らかな減光と空のグラデーションの
      //    8bit の階調の段を壊す。ハッシュノイズを ±半振幅だけ足す
      //    (全チャンネル同じ量なので色相は不変)。clamp の前なので
      //    端の値は 0..1 に収まったまま出力される
      float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * (1.0 / 255.0);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
    }`,
};

// pixelRatio の上限 (回 30 / I28): devicePixelRatio は 2 まで。
// 4K 画面 + 2.5x などの環境では実効ピクセルが爆発して fps が落ちるため。
// 読み取れない・0 以下の環境は 1 に戻す (NaN が renderer 全体に伝播するのを防ぐ)。
// 初期化 (main.js) とリサイズハンドラの両方がこの 1 関数を通ることで、
// "どちらの経路でも同じ比になる" を構造で保証する (tools/resize-check.mjs が検査)。
export const MAX_PIXEL_RATIO = 2;
export function effectivePixelRatio(devicePixelRatio){
  const dpr = Number(devicePixelRatio);
  if (!Number.isFinite(dpr) || dpr <= 0) return 1;
  return Math.min(dpr, MAX_PIXEL_RATIO);
}

// チェーンを作る。width/height は初期の論理サイズ (addPass が実効サイズで
// 各パスの setSize を呼ぶので、後の resizePostFX で必ず上書きされる)。
export function createPostFX(renderer, scene, camera, width, height){
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // 接する所の暗さ (回 40 / I38): Render の直後。GBuffer (normal+depth) を
  // 自分で描き直すので、影の再描画は main.js が needsUpdate 1 回に揃えている。
  const [gw, gh] = gtaoWorkingSize(width, height);
  const gtao = new GTAOPass(scene, camera, gw, gh);
  gtao.output = GTAOPass.OUTPUT.Default; // beauty × mix(1, ao, intensity)
  gtao.blendIntensity = GTAO_BLEND_INTENSITY;
  gtao.updateGtaoMaterial({
    radius: GTAO_RADIUS,
    thickness: GTAO_THICKNESS,
    distanceExponent: GTAO_DISTANCE_EXPONENT,
    scale: GTAO_SCALE,
    samples: GTAO_SAMPLES,
  });
  // denoise の重み (回 81): vendor 既定 (lumaPhi 10 / depthPhi 2 / normalPhi 3)
  // は [0,1] の AO には緩すぎるので締めた値を明示する (source of truth は上の定数)。
  // samples / rings / radiusExponent を変えると pdMaterial の define が
  // 作り直されるので、構築時に 1 回呼ぶだけで十分 (リサイズでは変わらない)。
  gtao.updatePdMaterial({
    samples: GTAO_PD_SAMPLES,
    rings: GTAO_PD_RINGS,
    radiusExponent: GTAO_PD_RADIUS_EXPONENT,
    radius: GTAO_PD_RADIUS,
    lumaPhi: GTAO_PD_LUMA_PHI,
    depthPhi: GTAO_PD_DEPTH_PHI,
    normalPhi: GTAO_PD_NORMAL_PHI,
  });
  // composer.setSize は各パスへ "実効サイズ" を渡すので、bloom と同じく
  // スケールを通し直す (リサイズ後も常に作業サイズが GTAO_RESOLUTION_SCALE)。
  const gtaoBaseSetSize = gtao.setSize.bind(gtao);
  gtao.setSize = (w, h) => {
    const [sw, sh] = gtaoWorkingSize(w, h);
    gtaoBaseSetSize(sw, sh);
  };
  // GBuffer 除外: transparent かつ depthWrite=false の mesh (弾痕デカール・
  // 銃口の閃光の面・体力の箱のグロー) は、override material (MeshNormalMaterial)
  // で深度を書かれると "元絵にない halo" の AO が出来る。このパスの描画中だけ
  // 隠して終わりに戻す (finally)。Points/Line (火花・トレイサー) は
  // GTAOPass 自身が _overrideVisibility で隠すので这里では触らない。
  // 空の球は transparent でない (depthWrite=false だけ) ので GBuffer に残り、
  // 距離が遠いので AO は 1 (何も暗くならない)。
  const gtaoBaseRender = gtao.render.bind(gtao);
  gtao.render = (renderer, writeBuffer, readBuffer, deltaTime, maskActive) => {
    const hidden = [];
    scene.traverse((o) => {
      if (o.visible && o.isMesh && o.material && !Array.isArray(o.material) &&
          o.material.transparent === true && o.material.depthWrite === false){
        o.visible = false;
        hidden.push(o);
      }
    });
    try {
      gtaoBaseRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    } finally {
      for (const o of hidden) o.visible = true;
    }
  };
  composer.addPass(gtao);
  const [bw, bh] = bloomWorkingSize(width, height);
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(bw, bh), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD);
  // composer.setSize は各パスへ "実効サイズ" を渡すので、bloom だけ
  // スケールを通し直す (リサイズ後も常に作業サイズが 1/2 になる)。
  // UnrealBloomPass.setSize は width/2 から mip を作り直すので、
  // ここでの 1/2 が重なり最初の mip は実効サイズ の 1/4 になる。
  const bloomBaseSetSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => {
    const [sw, sh] = bloomWorkingSize(w, h);
    bloomBaseSetSize(sw, sh);
  };
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // 画面の仕上げ (回 37 / I35): sRGB 画像に vignette と色の調整。
  // FXAA の前に置く (FXAA は最終画の上でエッジ検出を続ける)。
  const grade = new ShaderPass(GradeShader);
  // アスペクト補正 vignette の初期比 (回 53)。リサイズは resizePostFX が
  // logicalSize の比で書き直す (規則は 1 箇所: aa-check / resize-check が検査)
  grade.material.uniforms.uAspect.value =
    (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0)
      ? width / height : 16 / 9;
  composer.addPass(grade);
  // SMAA (回 67 / I25 2 周目): sRGB の最終画像上で段差のエッジをならす。
  // setSize は composer.setSize が実効サイズで呼ぶ (フル解像度が正解なので
  // wrapper は不要)。area/search テクスチャは base64 の data URL なので
  // 外部リソースなし (ART の決まり)。
  const smaa = new SMAAPass();
  composer.addPass(smaa);
  const fxaa = new FXAAPass();
  composer.addPass(fxaa);
  return { composer, bloom, gtao, grade, smaa, fxaa };
}

// 論理サイズの規則 (回 71 / I28 2 周目): 1 以上・整数・有限。
// 初期化 (main.js の camera aspect と renderer.setSize) とリサイズ
// (resizePostFX) の両経路がこの 1 関数を通ることで、「同じ窓の大きさなら
// 必ず同じ状態になる」を保証する (0 割防止: FXAA の 1/0 = Infinity 対策)。
export function logicalSize(width, height){
  const w = Math.floor(Number(width));
  const h = Math.floor(Number(height));
  return [
    Number.isFinite(w) && w > 0 ? w : 1,
    Number.isFinite(h) && h > 0 ? h : 1,
  ];
}

// リサイズ: renderer と composer は同じ pixelRatio を使わなければならない。
// 旧版の resize は setSize しか呼ばず、devicePixelRatio が変わった時
// (ウィンドウを別 DPI の画面へ動かす等) に canvas の backing store と
// FXAA の解像度が古い比のまま残り、ぎざぎざ (または滲み) が出ていた。
// pixelRatio は呼び出し側 (main.js) が min(devicePixelRatio, 2) で渡す。
export function resizePostFX(postfx, renderer, camera, width, height, pixelRatio){
  const [w, h] = logicalSize(width, height);   // 0 割防止 (FXAA の 1/0 = Infinity 対策)
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h);
  // composer の内部 pixelRatio を同期 (setPixelRatio は旧論理サイズでsetSizeを
  // 1回呼ぶ) → 新しい論理サイズで全部のパス (FXAA の解像度含む) をsetSizeし直す
  postfx.composer.setPixelRatio(pixelRatio);
  postfx.composer.setSize(w, h);
  // Grade のアスペクト補正 vignette を新しい論理比に追従させる (回 53)。
  // w/h は logicalSize 済み (1 以上) なので 0 割れない
  if (postfx.grade && postfx.grade.material.uniforms.uAspect){
    postfx.grade.material.uniforms.uAspect.value = w / h;
  }
}