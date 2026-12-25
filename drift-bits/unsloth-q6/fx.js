// fx.js — やわらかな粒 (土ぼこり・紙吹雪・衝突の埃) を 1 つの Points にまとめる (回 13)
// 加算合成の火花 (main.js の sparks) とは別に、通常合成の粒用。
// パーティクルごとに: 色 / サイズ (衰えまで変化する) / アルファ (フェード) /
// 回転 (紙吹雪のひらひら) / 形 (0 = やわらかな丸、1 = 紙片の長方形) を持つ。
// 重力・抗力・横たわりの揺れも particle ごとに設定できる。
import * as THREE from 'three';

const VERT = `
uniform float uScale;
attribute vec3 aColor;
attribute float aSize;
attribute float aAlpha;
attribute float aRot;
attribute float aShape;
varying vec3 vColor;
varying float vAlpha;
varying float vRot;
varying float vShape;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vRot = aRot;
  vShape = aShape;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // uScale は描画バッファの高さに合わせる (高 DPI でも同じ大きさになる)
  gl_PointSize = aSize * (uScale / max(1.0, -mv.z));
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = `
varying vec3 vColor;
varying float vAlpha;
varying float vRot;
varying float vShape;
void main() {
  float a;
  vec3 c = vColor;
  if (vShape > 0.5) {
    // 紙片: 回転した長方形。軽い折り目の陰影をつける
    vec2 uv = gl_PointCoord - 0.5;
    float cr = cos(vRot), sr = sin(vRot);
    uv = vec2(cr * uv.x - sr * uv.y, sr * uv.x + cr * uv.y) + 0.5;
    vec2 d = abs(uv - 0.5);
    a = step(d.x, 0.40) * step(d.y, 0.24);
    c *= 0.82 + 0.18 * sin(uv.y * 12.566);
  } else {
    // やわらかな丸 (土ぼこりの房)
    float d = length(gl_PointCoord - 0.5);
    a = smoothstep(0.5, 0.10, d);
  }
  if (a * vAlpha < 0.02) discard;
  gl_FragColor = vec4(c, a * vAlpha);
}
`;

// scene に Points を 1 つ追加して、粒のプールを返す。
// emit(o): { x, y, z, vx, vy, vz, color:[r,g,b], size0, size1, life, alpha,
//            gravity (正で下向き), drag, spin (rad/s), sway (横の揺れ), shape (0|1) }
export function createSoftParticles(scene, { max = 800 } = {}) {
  const pos = new Float32Array(max * 3);
  const col = new Float32Array(max * 3);
  const size = new Float32Array(max);
  const alpha = new Float32Array(max);
  const rot = new Float32Array(max);
  const shape = new Float32Array(max);
  const vel = new Float32Array(max * 3);
  const life = new Float32Array(max);
  const maxLife = new Float32Array(max);
  const size0 = new Float32Array(max);
  const size1 = new Float32Array(max);
  const alpha0 = new Float32Array(max);
  const grav = new Float32Array(max);
  const drag = new Float32Array(max);
  const spin = new Float32Array(max);
  const swayAmp = new Float32Array(max);
  const swayPhase = new Float32Array(max);
  const swayT = new Float32Array(max);
  let cursor = 0;
  let alive = 0;
  let dirty = false;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute('aRot', new THREE.BufferAttribute(rot, 1));
  geo.setAttribute('aShape', new THREE.BufferAttribute(shape, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: { uScale: { value: 380 } },
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 2;
  scene.add(points);
  for (let i = 0; i < max; i++) pos[i * 3 + 1] = -100; // 死んだ粒は画面外へ

  function emit(o) {
    const i = cursor;
    cursor = (cursor + 1) % max;
    if (life[i] <= 0) alive++; // 上書きされる粒が生き物なら数えない
    const i3 = i * 3;
    pos[i3] = o.x; pos[i3 + 1] = o.y; pos[i3 + 2] = o.z;
    vel[i3] = o.vx || 0; vel[i3 + 1] = o.vy || 0; vel[i3 + 2] = o.vz || 0;
    const c = o.color;
    col[i3] = c[0]; col[i3 + 1] = c[1]; col[i3 + 2] = c[2];
    size0[i] = o.size0 != null ? o.size0 : 0.3;
    size1[i] = o.size1 != null ? o.size1 : size0[i];
    size[i] = size0[i];
    alpha0[i] = o.alpha != null ? o.alpha : 0.5;
    alpha[i] = alpha0[i];
    life[i] = maxLife[i] = o.life != null ? o.life : 0.6;
    grav[i] = o.gravity || 0;
    drag[i] = o.drag || 0;
    spin[i] = o.spin || 0;
    rot[i] = Math.random() * Math.PI * 2;
    shape[i] = o.shape || 0;
    swayAmp[i] = o.sway || 0;
    swayPhase[i] = Math.random() * Math.PI * 2;
    swayT[i] = 0;
    dirty = true;
  }

  function update(dt) {
    for (let i = 0; i < max; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) {
        life[i] = 0;
        alpha[i] = 0;
        pos[i * 3 + 1] = -100;
        dirty = true;
        alive--;
        continue;
      }
      const i3 = i * 3;
      swayT[i] += dt;
      vel[i3 + 1] -= grav[i] * dt; // gravity は正で下向き
      if (swayAmp[i] > 0) {
        // 紙吹雪のひらひら (横にゆっくり揺れる)
        vel[i3] += Math.sin(swayT[i] * 6.3 + swayPhase[i]) * swayAmp[i] * dt;
        vel[i3 + 2] += Math.cos(swayT[i] * 5.1 + swayPhase[i]) * swayAmp[i] * dt;
      }
      const dr = Math.max(0, 1 - drag[i] * dt);
      vel[i3] *= dr; vel[i3 + 1] *= dr; vel[i3 + 2] *= dr;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
      const f = life[i] / maxLife[i]; // 残りの割合
      size[i] = size0[i] + (size1[i] - size0[i]) * (1 - f);
      alpha[i] = alpha0[i] * Math.pow(f, 0.75);
      rot[i] += spin[i] * dt;
    }
    if (dirty) {
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aColor.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
      geo.attributes.aAlpha.needsUpdate = true;
      geo.attributes.aRot.needsUpdate = true;
      geo.attributes.aShape.needsUpdate = true;
      dirty = false;
    }
  }

  function clear() {
    for (let i = 0; i < max; i++) {
      life[i] = 0;
      alpha[i] = 0;
      pos[i * 3 + 1] = -100;
    }
    alive = 0;
    dirty = true;
  }

  // 描画バッファの高さ (デバイス px) を渡すと粒の画面上の大きさが DPI に依らず同じになる
  function setViewport(deviceHeight) {
    mat.uniforms.uScale.value = Math.max(1, (deviceHeight || 0) * 0.36);
  }

  return { points, emit, update, clear, setViewport, get alive() { return alive; } };
}
