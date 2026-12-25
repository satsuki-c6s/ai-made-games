// I31: 光の演出 (2周目) — 動光の材質 2 種。
//   (1) チェックポイントの輪: 輪の上を 光の 慧星が 一周する (round ごとに 位相を ずらす)。
//   (2) ゴール門の 光: 光の柱を 光が 登る (vertical rise) / へイローを 2つの
//       明るい点が 回る (orbit) / 梁の 光帯を 波が 横切る (lateral wave)。
//
// 設計 (I07 の bloom 阈値 0.85 と 揃える):
//   出力は「輝度 (luminance) で 設計」する。色の 出生地は palette.js のみ
//   (uColor / aCol は THREE.Color(PAL.*) — linear 作業空間)。
//   シェーダは 輝度重み w = dot(color, 0.2126/0.7152/0.0722) を 割り、
//   「輝度 = base + amp × band」を 直接 作る。これで きんいろでも
//   すみれいろでも 同じ 辉度カーブになる (青寄りでも 阈値を 超えられる)。
//   band の 谷でも 辉度が 阈値 0.85 より上 に 残る のが 条件
//   (光が「消える」瞬間を 作らない — GLOW_PULSE と 同じ 決まり):
//     RING: base 0.92 (峰 ~1.80) / GATE: base 0.95 (峰 ~1.67)。
// 回 93 (I07 3周目): 峰を 下げた (RING comet 1.05→0.62・GATE amp 1.05→0.62)。
//   峰 2.1〜2.3 の ままだと ACES が 色を 白く 潰して (青チャネルが 4 まで
//   抜ける)、輪と 門の 動光が すみれ/きんいろ で なく 白く 読めて いた
//   (回 92 の 点検写真)。峰を 1.7 前後に 収めると 阈値 0.85 は 超えたまま
//   で 色相が 残る — 慧星と 登る光が 「色の 光」に 読める。
//
// 霧: material.fog = true + fog chunk 込み (WebGLRenderer が
//   material.fog===true の 材質に fog uniform を 流す — vendor の
//   setProgram に 明記)。遠くの 門が 霧に 溶けて 空に 揃う。
//
// 所有: 材質は コースごとに 1 つ 作り、Course.dispose() が 解放する
//   (共有 mats に入れない — wallLightMat と 同じ 流儀)。
import * as THREE from 'three';
import { PAL } from './palette.js';

// 辉度設計 (test-course / test-post が 谷の 辉度 > 0.85 を 検査する)
export const RING_LUM = { base: 0.92, comet: 0.62, tail: 0.14, shimmer: 0.12 };
export const GATE_LUM = { base: 0.95, amp: 0.62, shimmer: 0.10 };

const LUMA_W = 'vec3(0.2126, 0.7152, 0.0722)';

function fogUniforms() {
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
  u.uTime = { value: 0 };
  return u;
}

// ---------------------------------------------------------------- 輪の 慧星
const RING_VERT = `
uniform float uTime;
uniform vec3 uColor;
attribute vec4 aRing;   // x = 輪の中心 x, y = 輪の中心 z, z = 位相, w = 未使用
varying float vI;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float ang = atan(wp.z - aRing.y, wp.x - aRing.x);
  float head = ang - uTime * 1.5 + aRing.z;
  float comet = pow(0.5 + 0.5 * cos(head), 10.0);
  float tail = pow(0.5 + 0.5 * cos(head + 1.1), 3.0);
  float shimmer = 0.5 + 0.5 * sin(uTime * 1.6 + aRing.z * 2.7);
  float lum = ${RING_LUM.base.toFixed(2)}
    + ${RING_LUM.comet.toFixed(2)} * comet
    + ${RING_LUM.tail.toFixed(2)} * tail
    + ${RING_LUM.shimmer.toFixed(2)} * shimmer;
  float w = max(dot(uColor, ${LUMA_W}), 1e-4);
  vI = lum / w;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const RING_FRAG = `
uniform vec3 uColor;
varying float vI;
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4(uColor * vI, 1.0);
  #include <fog_fragment>
}
`;

export function makeRingFlowMaterial() {
  const uniforms = fogUniforms();
  uniforms.uColor = { value: new THREE.Color(PAL.violet) };
  return new THREE.ShaderMaterial({ uniforms, vertexShader: RING_VERT, fragmentShader: RING_FRAG, fog: true });
}

// 輪の geometry に 「中心と位相」を 頂点属性として 付ける (merge 用)。
// 輪は xz 平面 (rotateX 済み) なので 中心は (x, z) で 足りる。
export function attachRingAttr(geo, cx, cz, phase) {
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = cx; a[i * 4 + 1] = cz; a[i * 4 + 2] = phase; }
  geo.setAttribute('aRing', new THREE.BufferAttribute(a, 4));
  return geo;
}

// ---------------------------------------------------------------- 門の 動光
// aFlow = (kind, p0, p1, phase):
//   kind 0 (登る光): p0 = 部の 下端 y, p1 = 部の 高さ (光の 帯が 下から上へ)
//   kind 1 (回る光): p0 = 中心 x, p1 = 中心 y (へイローの 2つの 明るい点)
//   kind 2 (横切る 波): 未使用 (x 方向の 波 — 梁の 光帯)
const GATE_VERT = `
uniform float uTime;
attribute vec4 aFlow;
attribute vec3 aCol;
varying vec3 vC;
varying float vI;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float band;
  if (aFlow.x < 0.5) {
    float h = fract((wp.y - aFlow.y) / aFlow.z - uTime * 0.16 + aFlow.w);
    band = pow(0.5 + 0.5 * cos(6.2831853 * h), 3.0);
  } else if (aFlow.x < 1.5) {
    float th = atan2(wp.y - aFlow.z, wp.x - aFlow.y);
    band = pow(0.5 + 0.5 * cos(2.0 * th - uTime * 1.1 + aFlow.w * 6.2831853), 4.0);
  } else {
    band = 0.5 + 0.5 * sin(wp.x * 1.4 - uTime * 2.4 + aFlow.w * 6.2831853);
  }
  float shimmer = 0.5 + 0.5 * sin(uTime * 1.9 + aFlow.w * 9.4);
  float lum = ${GATE_LUM.base.toFixed(2)}
    + ${GATE_LUM.amp.toFixed(2)} * band
    + ${GATE_LUM.shimmer.toFixed(2)} * shimmer;
  float w = max(dot(aCol, ${LUMA_W}), 1e-4);
  vI = lum / w;
  vC = aCol;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const GATE_FRAG = `
varying vec3 vC;
varying float vI;
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4(vC * vI, 1.0);
  #include <fog_fragment>
}
`;

export function makeGateGlowMaterial() {
  const uniforms = fogUniforms();
  return new THREE.ShaderMaterial({ uniforms, vertexShader: GATE_VERT, fragmentShader: GATE_FRAG, fog: true });
}

// 門の 光る部品に 「動きの 種」と「色」を 頂点属性として 付ける (merge 用)。
export function attachGlowAttr(geo, kind, p0, p1, phase, colorHex) {
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 4);
  const c = new Float32Array(n * 3);
  const col = new THREE.Color(colorHex);   // PAL の 色 (linear 作業空間)
  for (let i = 0; i < n; i++) {
    a[i * 4] = kind; a[i * 4 + 1] = p0; a[i * 4 + 2] = p1; a[i * 4 + 3] = phase;
    c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
  }
  geo.setAttribute('aFlow', new THREE.BufferAttribute(a, 4));
  geo.setAttribute('aCol', new THREE.BufferAttribute(c, 3));
  return geo;
}
