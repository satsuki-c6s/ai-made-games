// postfx.js — 後処理の鎖 (ART「色の出し方」どおり)
//   EffectComposer → RenderPass → UnrealBloomPass → OutputPass → FXAAPass
// - bloom は閾値 0.88 (リニア値)。火花 (1.7〜2.5)・加速の光 (2.5)・種の鞘 (頂点色 > 1)
//   だけが閾値を超えて「光る強さ」。昼の空や砂 (リニア ~0.5〜0.7) は超えない。
// - OutputPass がトーンマッピング (ACES) と sRGB 変換を最後に掛ける。
// - FXAA は変換後の画像に掛ける (最後)。
// - シーンの描画先 (composer のバッファ) には MSAA 4x を付ける。
//   (renderer の antialias は canvas 用で、composer 経由では効かないため使わない)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';

// bloom の設定 (変更したら tests/postfx.test.mjs も見る)
export const BLOOM = { strength: 0.35, radius: 0.5, threshold: 0.88 };
// composer バッファの MSAA
export const MSAA_SAMPLES = 4;

export function createPostFX(renderer, scene, camera, width, height) {
  const composer = new EffectComposer(renderer);
  // デフォルトのバッファは HalfFloat (HDR のまま bloom できる)。
  // 先に作ってから samples を付ける (WebGL2 のマルチサンプルバッファになる)。
  composer.renderTarget1.samples = MSAA_SAMPLES;
  composer.renderTarget2.samples = MSAA_SAMPLES;

  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(width, height), BLOOM.strength, BLOOM.radius, BLOOM.threshold,
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const fxaa = new FXAAPass();
  composer.addPass(fxaa);

  return { composer, bloom, fxaa };
}