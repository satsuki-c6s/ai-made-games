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
//   - samples は既定 16 から 10 に (DIRECTIONS 3 × STEPS 4 = 12 ステップ)。
//     ノイズは Poisson denoise (既定の pdSamples 16 / rings 2) がならす。
//   - radius 0.6m: コンテナ (2.6m)・木箱 (1.3m)・低い壁・床の "接する所" の
//     暗さが出る範囲。それより大きいと凹みの全局的な影になり "重い"。
//   - thickness 0.3: 視差方向の許容。大きくすると薄い物 (鉄柱など) の向こう
//     側まで暗くなる (漏れ)。小さすぎると接する所の暗さが消える。
//   - blendIntensity 0.75: 最終乗算 mix(1, ao, 0.75)。"軽く" の上限側。
// 影 (PCFShadowMap) とは別物: GTAO は "物の接する所の閉じた暗さ" を足すだけ。
export const GTAO_RESOLUTION_SCALE = 0.5;
export const GTAO_RADIUS = 0.6;          // メートル (世界単位)
export const GTAO_THICKNESS = 0.3;       // 視差方向の Occlusion 許容
export const GTAO_SAMPLES = 10;          // AO レイのサンプル数 (既定 16)
export const GTAO_BLEND_INTENSITY = 0.75; // 最終乗算の強さ (0..1]

// composer.setSize が渡す "実効サイズ" から GTAO の作業サイズを作る。
// 最低 4×4 (0 割防止: RT と解像度 uniform が 0 になる)。
export function gtaoWorkingSize(effWidth, effHeight){
  return [
    Math.max(4, Math.floor(effWidth * GTAO_RESOLUTION_SCALE)),
    Math.max(4, Math.floor(effHeight * GTAO_RESOLUTION_SCALE)),
  ];
}

// ---- 画面の仕上げ (回 37 / I35): vignette と色の調整 ----
// GradePass は OutputPass の後の sRGB 画像 (0..1 の知覚値) 上で動く。
// 色の調整は ART の 5 色から外れないことを構造で保証する:
//   - contrast / saturation は色相を保つ演算 (S 字カーブと luma からの補間)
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

      // 4) 周辺減光: 中心 d=0 → コーナ d=1。滑らかな減光だけなので
      //    新しいエッジは作らない (FXAA はその後で最終画をならす)
      vec2 p = vUv - 0.5;
      float d = length(p) * 1.41421356;
      float vig = smoothstep(uVignetteInner, uVignetteOuter, d);
      col *= 1.0 - uVignetteStrength * vig;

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
    distanceExponent: 1.0,
    scale: 1.0,
    samples: GTAO_SAMPLES,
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
}