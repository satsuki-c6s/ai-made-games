// ソラワタリ — 後処理 (I37: main.js から 役割ごとに 切り出した)。
// チェーン: Render (4× MSAA) → GTAO → Bloom → SMAA → Output → Grade
// (I38: GTAO を 追加 — 物の 接する所に やわらかい 陰。main.js の inline
//  チェーンと 同じ 値に 同期済み — どちらかを 変えたら もう 片方も 変える。)
// (I25 2周目・回 71: composer バッファに 4× MSAA — 細い線や 柵の エイリアス
//  は 几何の 端の 標本化不足なので MSAA が 直接効く。SMAA は 2 枚目として 据え置き。
//  FXAA は 入れない — 画面 全体を なめすので 床の 破線や 縞が boけ、
//  SMAA と 重ねても 追い越しの 利得が 薄い。)
//
// postprocessing の選び方 (I07): bloom の 閾値 0.85 は「光る物だけが光る強さ」の線。
//   光らない物の最大輝度: 道の上面 ~0.31 / 太陽向き垂直面 ~0.43 / 雲・空のすないろ ~0.81
//   (合成後はもっと下がる) → 全部 0.85 未満で bloom にかからない。
//   光る物の輝度: きんいろ emissive 2.6 → 1.57 / すみれ emissive 6.5 → 0.98 /
//   頭頂の光球 (basic ×2.2) → 1.33 / 太陽の光盤 (×1.5) → ~1.0 → 全部阈値 above。
//   (すみれは青寄りなので輝度重みが 0.072 しかなく、intensity を 6.5 まで上げる必要がある)
//
// SMAA は linear space で動くので OutputPass の前に置く
//   (vendor の SMAAPass.js の doc に明記)。
// ACES + sRGB は OutputPass が 1 回だけ行う (main.js の renderer の
// toneMapping 設定と 一組 — vendor three: レンダーターゲットへ描く時
// マテリアル側は tone mapping をスキップする)。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeGradeShader } from './grade.js';

// bloom の 強さ (回 29: strength 0.75 → 0.62・radius 0.6 → 0.5。
// 回 32: 0.62 → 0.48。回 47: 0.48 → 0.40。回 52 (I07 2周目): 0.55 / 0.6 —
// 阈値 0.85 が 光らない物の 最大輝度 (0.81) より上にある 限り strength を
// 上げても 霞まない ので、光る物の 後光だけを 一段 強くする。
// 阈値 0.85 は 据え置き (光る物だけが 光る のは 変えない)。
// main.js の inline チェーンと 同じ 値に 同期済み (test-post が 両者を 比べる)。
// 回 93 (I07 3周目): main.js と 同期 — 後光を 締めて 強く (霞み対策)。
// 回 118 (I44): 0.62 → 0.52 — 白飛び 削減 (点検の play 写真の 霞み)。
// main.js の inline チェーンと 同期 (test-post が 両者を 比べる)。
// 回 179 (I44 3周目): 0.52 → 0.46 — main.js の inline チェーン と 同期
// (点検の play 写真の 白飛び 三番手: 輪の 後光が 道を 霞ませる のを 詰める)。
// 回 208 (I44 4周目): strength 0.46 → 0.40・radius 0.45 → 0.38 — main.js と 同期。
//   点検の play 写真 (回 208) で 白飛び 画素 9.87% (上限 10% の すぐ 下)・
//   平均 158.8 (帯 110〜170 の 上側)。画素の 位置を 8×8 に 割って 見ると
//   235 以上の 画素は 一本の 斜めの 帯 (道の 縁の 光の 帯が camera の すぐ
//   横を 通るときの 後光) に 集まって いた — 帯の 幅は 後光の radius が
//   決めて いる ので、締めて 弱く する (光る物だけが 光る は 阈値 0.85 のまま)。
const BLOOM_STRENGTH = 0.40;
const BLOOM_RADIUS = 0.38;
const BLOOM_THRESHOLD = 0.85;

// I38: GTAO の 調整値 (main.js の 値と 同じ)。半径 0.8 m = 接する規模の
// 遮蔽 (+ 少し 余白)・半解像度 (setSize を intercept)・合成 0.9。
// 回 84 (I38 2周目): radius 0.5→0.8・distanceExponent 1→1.2・scale 1→1.3・
// blend 0.8→0.9 — 画素コスト (samples 16・半解像) は 変えずに 陰の 見える量だけ
// を 上げた。main.js の 注释と 同じ 意味 (tap を 中心に 寄せて 締める・
// pow(ao, scale) で 曲線が 深くなる・全面 暗転には しない)。
const GTAO_RADIUS = 0.8;
const GTAO_DIST_EXP = 1.2;
const GTAO_SCALE = 1.3;
const GTAO_SAMPLES = 16;
const GTAO_BLEND = 0.9;

// I25 2周目 (回 71): composer バッファの MSAA 数 (main.js の MSAA_SAMPLES と
// 同じ値に 同期済み — test-post が 両者を 比べる)。
export const MSAA_SAMPLES = 4;

// renderer / scene / camera から 後処理チェーンを 組んで 返す。
// width/height は 初期の 窓サイズ (そのあとの 追従は viewport.js の
// applyViewport が composer.setPixelRatio + setSize で 行う — 経路は 1本)。
export function makePostprocessing(renderer, scene, camera, width, height) {
  // I25 2周目: MSAA を 乗せた バッファを 渡す (既定の composer 作りだと
  // samples 0 = エイリアスそのもの)。setSize は samples を 保持する。
  const rt = new THREE.WebGLRenderTarget(
    Math.max(2, Math.round(width)),
    Math.max(2, Math.round(height)),
    { type: THREE.HalfFloatType, samples: MSAA_SAMPLES });
  rt.texture.name = 'EffectComposer.rt1';
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  // I38: GTAO — RenderPass の 直後 (Bloom の 前)。値と 半解像の 取り方は
  // main.js の 注释と 同じ (fps ≥ 30 を 守る ため 半解像)。
  const gtao = new GTAOPass(scene, camera, width, height,
    undefined, { radius: GTAO_RADIUS, distanceExponent: GTAO_DIST_EXP, thickness: 1, scale: GTAO_SCALE, samples: GTAO_SAMPLES });
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = GTAO_BLEND;
  const gtaoSetSize = gtao.setSize.bind(gtao);
  gtao.setSize = (w, h) => gtaoSetSize(Math.max(2, Math.round(w / 2)), Math.max(2, Math.round(h / 2)));
  composer.addPass(gtao);
  // UnrealBloomPass の 引数 (初期 resolution) は 構築時のみ 使われ、
  // そのあとも setSize で 追従する (bloom の mip は 常に 半解像度から)。
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(width, height), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD);
  composer.addPass(bloom);
  // SMAAPass の コンストラクタは 引数を 取らない (vendor の SMAAPass.js: constructor())。
  // 解像度は EffectComposer.setSize が 全パスに 「窓サイズ × pixelRatio」を 渡すので
  // ここに 窓サイズを 渡す必要は ない (I32)。
  // I25 3周目 (回 111): SMAA の 品質 — main.js と 同じ 値に 同期済み
  // (test-post が 両者を 比べる)。search 16 = 長い 細い 縁の 探索上限・
  // threshold 0.08 = 低コントラストの 細い 線も 縁として 拾う 下限
  // (床の 模様の 粒を 誤認しない ため 0.05 まで 下げない)。
  const smaa = new SMAAPass();
  smaa._materialEdges.defines.SMAA_THRESHOLD = '0.08';
  smaa._materialWeights.defines.SMAA_MAX_SEARCH_STEPS = '16';
  composer.addPass(smaa);
  composer.addPass(new OutputPass());
  // I35: 仕上げの 1 枚 (周辺減光 + 分割トーン + 軽い彩度) を OutputPass の 後ろに。
  // OutputPass が ACES + sRGB を 1回 行ったあとの 値を 読むので、調整量が
  // 画面上の 見た目に ほぼそのまま 効く (js/grade.js の 注释)。tint は
  // 5 色の組み (すみれ=影・きんいろ=光) から つくる — 新しい色相は 増やさない。
  const gradePass = new ShaderPass(makeGradeShader());
  gradePass.name = 'GradePass';
  composer.addPass(gradePass);
  return {
    composer, gtao, bloom, gradePass,
    // I14 2周目: チェーン 全体の 解放経路 (main.js の disposePost と 同じ 流儀 —
    // パースを 先に 解放してから composer)。test-post の 番守りの 外。
    dispose() {
      if (this._disposed) return;
      this._disposed = true;
      for (const pass of composer.passes) {
        if (pass && pass.dispose) pass.dispose();
      }
      composer.dispose();
    },
  };
}