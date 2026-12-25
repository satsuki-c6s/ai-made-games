// postfx.js - 後処理 (I10): 火花・加速の光・鞘だけが光る bloom + FXAA
//
// 構成 (ART の I10):
//   bloom composer: RenderPass (layer 1 のオブジェクトだけ・黒背景) → UnrealBloomPass
//   main composer:  RenderPass → 加算合成 ShaderPass (bloom を足す) → OutputPass → FXAA
//
// なぜ 2 つの composer か: UnrealBloomPass は threshold を超えた所を全部光らせるので、
// threshold だけで「火花・鞘だけ」にすると草や干し草 (明るい麦金) まで光ってしまう。
// layer 1 に光らせたい物だけを置いて別々に描画し、結果をメイン画面に足すのが確実。
//
// layer の付け根:
//   - 粒 (fx.js): 火花・風の筋・紙吹雪の 1 つの Points に BLOOM_LAYER を有効化 (光る粒だけが bloom)
//   - 種の鞘 (items.js): 実の emissive を上げて BLOOM_LAYER を有効化
//   - 加速の光: ドリフト離した時の火花の burst が spark その物なので同じ仕組みで光る

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

export const BLOOM_LAYER = 1; // この layer のオブジェクトだけが光る

// 加算合成のシェーダー (メインの描画に bloom を足す)
export function makeAddBloomShader() {
  return {
    uniforms: {
      tDiffuse: { value: null },
      tBloom: { value: null },
      strength: { value: 1.0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform sampler2D tBloom;
      uniform float strength;
      varying vec2 vUv;
      void main() {
        vec4 base = texture2D(tDiffuse, vUv);
        vec3 bloom = texture2D(tBloom, vUv).rgb;
        gl_FragColor = vec4(base.rgb + bloom * strength, base.a);
      }`,
  };
}

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    const size = renderer.getSize(new THREE.Vector2());

    // ---- bloom composer: layer 1 だけ (黒背景) → UnrealBloomPass ----
    this.bloomComposer = new EffectComposer(renderer);
    this.bloomComposer.setSize(size.x, size.y);
    this.bloomRenderPass = new RenderPass(scene, camera);
    this.bloomRenderPass.clearColor = new THREE.Color(0x000000);
    this.bloomRenderPass.clearAlpha = 1;
    this.bloomPass = new UnrealBloomPass(size, 0.8, 0.4, 0.8); // strength, radius, threshold
    this.bloomComposer.addPass(this.bloomRenderPass);
    this.bloomComposer.addPass(this.bloomPass);
    this.bloomComposer.renderToScreen = false; // 画面には出さず、テクスチャとして使う

    // ---- main composer: RenderPass → bloom 加算 → OutputPass → FXAA ----
    this.mainComposer = new EffectComposer(renderer);
    this.mainComposer.setSize(size.x, size.y);
    this.addBloomPass = new ShaderPass(makeAddBloomShader());
    this.mainComposer.addPass(new RenderPass(scene, camera));
    this.mainComposer.addPass(this.addBloomPass);
    this.mainComposer.addPass(new OutputPass()); // tone mapping + sRGB
    this.fxaaPass = new ShaderPass(FXAAShader); // 最後の pass は画面に出る
    this.mainComposer.addPass(this.fxaaPass);
    // 起動時の pixel ratio まで含めてサイズを揃える (composer の内部 target と bloom の target)
    this.setSize(size.x, size.y);
  }

  setFxaaResolution(w, h) {
    const pr = this.renderer.getPixelRatio();
    this.fxaaPass.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
  }

  setSize(w, h) {
    this.bloomComposer.setSize(w, h);
    this.mainComposer.setSize(w, h);
    this.setFxaaResolution(w, h);
  }

  render() {
    const savedMask = this.camera.layers.mask;
    // bloom: layer 1 の物だけを黒背景で描く (灯りも layer 0 なので照らされず、
    // 鞘は emissive の光だけが写る・火花は加算合成のまま)
    this.camera.layers.set(BLOOM_LAYER);
    this.bloomComposer.render();
    // 本体: layer 0 の物全部 (+ layer 1 の物も 0 に付いているので見える)
    this.camera.layers.mask = savedMask;
    this.addBloomPass.uniforms.tBloom.value = this.bloomComposer.readBuffer.texture;
    this.mainComposer.render();
  }
}