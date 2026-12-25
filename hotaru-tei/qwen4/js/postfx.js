// 後処理 (回 11): 選択的 Bloom の EffectComposer  chaining
//
//   bloomComposer : RenderPass → UnrealBloomPass
//                   (bloom レイヤー以外の object を黒く/隠して描き直し、
//                    弾・灯り・灯油の滴だけを抽出して blur する)
//   finalComposer : RenderPass → mix (元絵 + 純粋な bloom) → OutputPass → SMAAPass
//
// 注意 (この版の three r187 の UnrealBloomPass):
//   renderToScreen=false のとき、blur した bloom を readBuffer の絵に
//   「加算」で重ねて返す (needsSwap=false)。だから bloomComposer の
//   readBuffer (= renderTarget2) には "暗くした絵 + bloom" が入り、
//   素のまま mix すると対象 object が二重に明るくなる (白飛びの元)。
//   ここでは bloom の合成結果だけが入っている bloomPass.renderTargetsHorizontal[0]
//   (composite ステップの書き込み先・純粋な bloom) を mix の源にする。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

// bloom を効せる object はこのレイヤーに乗せる (main.js の markBloom 用)
export const BLOOM_LAYER = 1;

// 元絵 (linear HDR) + 純粋な bloom を足す。トーンマップは後の OutputPass がやるので
// ここでは線形のまま足す (ACES がハイライトをロールオフして白飛びしにくい)。
export const MixShader = {
  name: 'SelectiveBloomMixShader',
  uniforms: {
    baseTexture: { value: null },
    bloomTexture: { value: null },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D baseTexture;
    uniform sampler2D bloomTexture;
    varying vec2 vUv;
    void main() {
      vec4 base = texture2D( baseTexture, vUv );
      vec3 bloom = texture2D( bloomTexture, vUv ).rgb;
      gl_FragColor = vec4( base.rgb + bloom, base.a );
    }`,
};

// root 以下を bloom レイヤーに乗せる (layer 0 は残るので通常描画は変わらない)
export function markBloom(root) {
  root.traverse((o) => { o.layers.enable(BLOOM_LAYER); });
}

export function createPostFX(renderer, scene, camera, opts = {}) {
  const { strength = 0.85, radius = 0.55, threshold = 0.4 } = opts;
  const bloomLayers = new THREE.Layers();
  bloomLayers.set(BLOOM_LAYER);

  // --- bloom 側: 対象以外を黒くして描き直し、UnrealBloomPass で抽出 ---
  const bloomComposer = new EffectComposer(renderer);
  bloomComposer.renderToScreen = false;
  bloomComposer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(innerWidth, innerHeight), strength, radius, threshold);
  bloomComposer.addPass(bloomPass);

  // --- 終端側: 元絵 + 純粋な bloom → ACES/sRGB → SMAA ---
  // bloom の合成結果 (strength・radius 込み) は renderTargetsHorizontal[0] に入る。
  const mixPass = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: {
      baseTexture: { value: null },
      bloomTexture: { value: bloomPass.renderTargetsHorizontal[0].texture },
    },
    vertexShader: MixShader.vertexShader,
    fragmentShader: MixShader.fragmentShader,
    defines: {},
  }), 'baseTexture');

  const finalComposer = new EffectComposer(renderer);
  finalComposer.addPass(new RenderPass(scene, camera));
  finalComposer.addPass(mixPass);
  finalComposer.addPass(new OutputPass());
  finalComposer.addPass(new SMAAPass());

  // --- bloom 側の「暗くする/隠す」切り替え ---
  // 不透明な mesh は黒 material に差し替える (bloom を塞ぐ役割。影の形も保つ)。
  // 半透明で影を落とさない mesh・Points・Line・Sprite は隠す
  //   (黒く描くと加算の粒や霧の板が黒い点/黒い面になるため)。
  // 例外: 半透明でも castShadow の物 (くらげの鐘・砲身・渦殻の一部) は黒に差し替える。
  //   影の更新はこの bloom 側の描画中に行われるので、隠すとその影が欠けるため。
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
  const saved = new Map();   // object → { mat, vis }

  function darkenNonBloomed(obj) {
    if (!(obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite)) return;
    if (bloomLayers.test(obj.layers)) return;
    if (obj.isMesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const opaque = mats.length > 0 && mats.every((m) => m && !m.transparent);
      if (opaque || obj.castShadow) {
        saved.set(obj, { mat: obj.material, vis: obj.visible });
        obj.material = darkMat;
        return;
      }
    }
    saved.set(obj, { mat: null, vis: obj.visible });
    obj.visible = false;
  }

  function restoreAll() {
    for (const [obj, s] of saved) {
      if (s.mat) obj.material = s.mat;
      obj.visible = s.vis;
    }
    saved.clear();
  }

  function render() {
    scene.traverse(darkenNonBloomed);
    bloomComposer.render();
    restoreAll();
    finalComposer.render();
  }

  function setSize(width, height) {
    bloomComposer.setSize(width, height);
    finalComposer.setSize(width, height);
  }

  return {
    render, setSize,
    bloomComposer, finalComposer,
    bloomPass, mixPass, darkMat,
    darkenNonBloomed, restoreAll,
  };
}
