import * as THREE from 'three';

// Shared clock for all wind sway (flora.js sets uTime every frame).
export const uTime = { value: 0 };

// Wind sway in the vertex shader + ground-colour blend at the root.
// Geometry needs a per-vertex float attribute `aH` (0 = root, 1 = tip).
// Instanced attributes: `aPhase` (per-instance sway offset), `aBase` (root colour).
export function makeWindMaterial(params, amp) {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.customProgramCacheKey = () => 'wind' + amp.toFixed(4);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader =
      'uniform float uTime;\nattribute float aPhase;\nattribute float aH;\nattribute vec3 aBase;\n' +
      sh.vertexShader
        .replace('#include <common>',
          '#include <common>\nvarying vec3 vBase;\nvarying float vH;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vH = aH; vBase = aBase;
          float ph = uTime * 1.15 + aPhase;
          float k = aH * aH * ${amp.toFixed(4)};
          transformed.x += (sin(ph) + 0.35 * sin(ph * 1.93 + 1.1)) * k;
          transformed.z += 0.55 * cos(ph * 0.81 + 0.6) * k;`);
    sh.fragmentShader =
      'varying vec3 vBase;\nvarying float vH;\n' +
      sh.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n  diffuseColor.rgb = mix(vBase, diffuseColor.rgb, smoothstep(0.04, 0.5, vH));');
  };
  return mat;
}