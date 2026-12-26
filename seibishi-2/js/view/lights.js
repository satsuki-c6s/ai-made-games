// 光と影 (010 で js/view.js から分けた。011 で光の色と向きを変えた)。
// buildLights(scene) → { set(look), sync(px, pz) }: 昼の光を主人公について動かす。
// set(look) は場所の表 (js/view/stages/) が 色・強さ・太陽の場所を渡す (030)。
import * as THREE from 'three';

export function buildLights(scene) {
  // 011: 明るくはっきりした昼の光。空は青白い光、地面からの跳ね返りは暖かい砂色。
  // 太陽は主人公から (-11, 26, 12) = 手前の左上。物の手前の面が明るくなり、
  // 影は右の奥へ短く落ちる。影の範囲 ±24・2048 はそのまま。
  const hemi = new THREE.HemisphereLight(0xeef6ff, 0xd9cdb8, 1.55);
  const sun = new THREE.DirectionalLight(0xfff0d0, 1.9);
  sun.position.set(-11, 26, 12);
  sun.castShadow = true;
  sun.shadow.normalBias = 0.03;   // 丸い体の影のにじみ (acne) 防止
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -24; sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 24; sun.shadow.camera.bottom = -24;
  sun.shadow.camera.far = 90;
  sun.shadow.bias = -0.0004;
  scene.add(hemi, sun, sun.target);

  // 太陽の場所 (look.sun.from。set が無い時は build と同じ向き)。
  let fx = -11, fy = 26, fz = 12;

  // 場所の look から 色・強さ・太陽の場所を set する (場所が変わった時だけ)。
  function set(look) {
    hemi.color.set(look.hemi.sky);
    hemi.groundColor.set(look.hemi.ground);
    hemi.intensity = look.hemi.power;
    sun.color.set(look.sun.color);
    sun.intensity = look.sun.power;
    fx = look.sun.from[0]; fy = look.sun.from[1]; fz = look.sun.from[2];
  }

  // 太陽と目標を主人公の位置へ (build と同じ向き)。
  function sync(px, pz) {
    sun.position.set(px + fx, fy, pz + fz);   // 手前の左上 (build と同じ向き)
    sun.target.position.set(px, 0, pz);
  }

  return { set, sync };
}