// 風車谷ドリフト杯 — 粒子システム (第 14 回)
// ドリフトの火花・加速の風の筋・車輪の土ぼこり・ぶつかった時の粒・ゴールの紙吹雪を、
// すべて 1 つの Points (draw call +1) にまとめる。
// 粒ごとの属性: 位置・色 (HDR も可)・サイズ (成長可)・アルファ (フェード可)・
//   形 (0 = 丸い粒子・1 = 四角い紙片)・回転 (紙片のひらひらに使う)。
// 合成は通常ブレンディング (depthWrite なし)。火花は色を閾値 1.2 を超える HDR にして
//   アルファ 1 のうちは bloom が光らせる。アルファが下がると光も自然に消える。
import * as THREE from 'three';

const VERT = `
attribute vec3 aColor;
attribute float aSize;
attribute float aAlpha;
attribute float aShape;
attribute float aRot;
uniform float uScale;
varying vec3 vColor;
varying float vAlpha;
varying float vShape;
varying float vRot;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vShape = aShape;
  vRot = aRot;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // aSize は「おおよそこの太さの世界単位」。画面高さ px からピクセル換算する
  gl_PointSize = aSize * uScale / max(0.5, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
varying vec3 vColor;
varying float vAlpha;
varying float vShape;
varying float vRot;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float mask;
  if (vShape > 0.5) {
    // 四角い紙片: 回転させて角を丸めた矩形のマスク (紙吹雪)
    float c = cos(vRot);
    float s = sin(vRot);
    vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);
    vec2 d2 = abs(ruv) - vec2(0.30, 0.20);
    float dd = length(max(d2, vec2(0.0))) + min(max(d2.x, d2.y), 0.0);
    mask = 1.0 - smoothstep(-0.03, 0.03, dd);
  } else {
    // 丸い粒子: 中心が強く、ふちがふんわり (火花・土ぼこり・風の筋)
    mask = 1.0 - smoothstep(0.10, 0.5, length(uv));
  }
  float a = mask * vAlpha;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor, a);
}`;

export function createParticles(scene, max = 1400) {
  const pos = new Float32Array(max * 3);
  const col = new Float32Array(max * 3);
  const siz = new Float32Array(max);
  const alp = new Float32Array(max);
  const shp = new Float32Array(max);
  const rot = new Float32Array(max);
  const data = [];
  for (let i = 0; i < max; i++) {
    data.push({
      life: 0, max: 1, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1,
      size: 0.1, alpha: 1, grav: 0, drag: 0, grow: 0, vr: 0,
      sway: 0, swayF: 0, phase: 0, fade: 'hold',
    });
    pos[i * 3 + 1] = -1000; // 見えない所へ
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(siz, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alp, 1));
  geo.setAttribute('aShape', new THREE.BufferAttribute(shp, 1));
  geo.setAttribute('aRot', new THREE.BufferAttribute(rot, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 600 } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  let cursor = 0;

  // 画面サイズが変わったら main.js から呼ぶ (gl_PointSize のピクセル換算)。
  // 換算は従来の PointsMaterial と同じ「画面高さ/2」。(画角でも割らないのは、
  // 前の回の火花の見た目 (size 0.17) をそのまま引き継ぐため)
  function setScale(heightPx) {
    mat.uniforms.uScale.value = heightPx * 0.5;
  }

  // o: { x, y, z, vx, vy, vz, r, g, b, size, life, alpha, grav, drag, grow,
  //      vr, sway, swayF, shape (0 丸 / 1 紙片), fade ('linear' | 'hold') }
  function spawn(o) {
    const i = cursor;
    cursor = (cursor + 1) % max;
    const s = data[i];
    s.life = s.max = o.life;
    s.vx = o.vx || 0; s.vy = o.vy || 0; s.vz = o.vz || 0;
    s.r = o.r; s.g = o.g; s.b = o.b;
    s.size = o.size || 0.15;
    s.alpha = o.alpha !== undefined ? o.alpha : 1;
    s.grav = o.grav || 0;
    s.drag = o.drag || 0;
    s.grow = o.grow || 0;
    s.vr = o.vr || 0;
    s.sway = o.sway || 0;
    s.swayF = o.swayF || 0;
    s.phase = Math.random() * Math.PI * 2;
    s.fade = o.fade || 'hold';
    pos[i * 3] = o.x; pos[i * 3 + 1] = o.y; pos[i * 3 + 2] = o.z;
    col[i * 3] = s.r; col[i * 3 + 1] = s.g; col[i * 3 + 2] = s.b;
    siz[i] = s.size;
    alp[i] = s.alpha;
    shp[i] = o.shape || 0;
    rot[i] = Math.random() * Math.PI * 2;
  }

  function update(dt) {
    for (let i = 0; i < max; i++) {
      const s = data[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) { pos[i * 3 + 1] = -1000; alp[i] = 0; continue; }
      s.vy -= s.grav * dt; // grav が正なら落下、負なら浮き上がり (土ぼこり)
      if (s.drag > 0) {
        const k = Math.max(0, 1 - s.drag * dt);
        s.vx *= k; s.vy *= k; s.vz *= k;
      }
      pos[i * 3] += s.vx * dt + (s.sway > 0 ? Math.sin(s.life * s.swayF + s.phase) * s.sway * dt : 0);
      pos[i * 3 + 1] += s.vy * dt;
      pos[i * 3 + 2] += s.vz * dt;
      if (s.grow !== 0) { s.size = Math.max(0.02, s.size + s.grow * dt); siz[i] = s.size; }
      if (s.vr !== 0) rot[i] += s.vr * dt;
      // アルファの消え方: 'linear' は最初から一直線 (火花)、
      // 'hold' は最初の 40% はそのまま、残り 60% でゆっくり消える (土ぼこり・紙吹雪)
      const f = s.life / s.max;
      alp[i] = s.alpha * (s.fade === 'linear' ? f : Math.min(1, f / 0.6));
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aShape.needsUpdate = true;
    geo.attributes.aRot.needsUpdate = true;
  }

  function clear() {
    for (let i = 0; i < max; i++) {
      data[i].life = 0;
      pos[i * 3 + 1] = -1000;
      alp[i] = 0;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
  }

  return { points, spawn, update, clear, setScale };
}
