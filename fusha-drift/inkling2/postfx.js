// 後処理 (EffectComposer → RenderPass → UnrealBloomPass → OutputPass → FXAA)
// Bloom は火花・加速の光・鞘だけが光る強さにする:
//   火花と鞘の光は色を GLOW_BOOST 倍にしてしきい値を超えるようにする
//   (particles.js / items.js)。それ以外の景色はしきい値を超えないようにする。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';

export const BLOOM_STRENGTH = 0.65;
export const BLOOM_RADIUS = 0.4;
export const BLOOM_THRESHOLD = 2.75;
// 火花・加速の筋・鞘の光をしきい値を超える明るさにする倍率
export const GLOW_BOOST = 6;

export function createComposer(renderer, scene, camera, width, height) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    BLOOM_STRENGTH,
    BLOOM_RADIUS,
    BLOOM_THRESHOLD
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  composer.addPass(new FXAAPass());
  composer.setSize(width, height);
  return { composer, bloomPass };
}
