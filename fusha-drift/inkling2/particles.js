// パーティクル (火花・加速の筋・土ぼこり・ぶつかった時の粒・ゴールの紙吹雪)
// 1 つの Points にまとめる (ShaderMaterial・頂点ごとにサイズと透明度を持つ)。
// 種類ごとの動きは KIND_PARAMS で決める。
import * as THREE from 'three';
import { GLOW_BOOST } from './postfx.js';

export const PARTICLE_KINDS = {
  SPARK: 'spark', // ドリフトの火花 (光る・重力で落ちる・暗くなる)
  STREAK: 'streak', // 加速の風の筋 (光る・後ろに流れる・フェード)
  DUST: 'dust', // 車輪の土ぼこり (大きくなる・上がる・薄くなる)
  COLLISION: 'collision', // ぶつかった時の粒 (短い寿命・重力)
  CONFETTI: 'confetti', // ゴールの紙吹雪 (色とりどり・揺れて落ちる)
};

// 種類ごとの動き (重力は m/s^2・正は上向き・drag は 1 秒あたりの減衰率・growth は寿命で大きくなる量)
const KIND_PARAMS = {
  spark: { gravity: -9.5, drag: 0.0, growth: 0.0, alpha: 1.0, glow: true, dim: true, flutter: 0 },
  streak: { gravity: 0.0, drag: 0.0, growth: 0.0, alpha: 1.0, glow: true, dim: true, flutter: 0 },
  dust: { gravity: 1.6, drag: 1.3, growth: 1.5, alpha: 0.45, glow: false, dim: false, flutter: 0 },
  collision: { gravity: -6.5, drag: 2.2, growth: 0.5, alpha: 1.0, glow: false, dim: false, flutter: 0 },
  confetti: { gravity: -2.3, drag: 0.8, growth: 0.0, alpha: 1.0, glow: false, dim: false, flutter: 3.0 },
};

const VERT = `
attribute float aSize;
attribute float aAlpha;
varying vec3 vColor;
varying float vAlpha;
uniform float uScale;
void main() {
  vColor = color;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  float a = (1.0 - smoothstep(0.1, 0.5, d)) * vAlpha;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor, a);
}
`;

export class ParticleSystem {
  constructor(scene, max = 800) {
    this.max = max;
    this.positions = new Float32Array(max * 3);
    this.baseColors = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.alphas = new Float32Array(max);
    this.velocities = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.size0 = new Float32Array(max);
    this.growth = new Float32Array(max);
    this.gravity = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.alpha0 = new Float32Array(max);
    this.flutter = new Float32Array(max);
    this.phase = new Float32Array(max);
    this.dim = new Uint8Array(max);
    this.cursor = 0;
    this.time = 0;

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uScale: { value: 400 } },
      transparent: true,
      depthWrite: false,
      vertexColors: true,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    for (let i = 0; i < max; i++) this.positions[i * 3 + 1] = -1000;
  }

  // 画面の高さとピクセル比に合わせて点の大きさを決める
  setViewport(height, pixelRatio) {
    this.mat.uniforms.uScale.value = pixelRatio * height * 0.5;
  }

  emit(opts = {}) {
    const kind = opts.kind ?? 'spark';
    const p = KIND_PARAMS[kind] ?? KIND_PARAMS.spark;
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.positions[i * 3] = opts.x ?? 0;
    this.positions[i * 3 + 1] = opts.y ?? 0;
    this.positions[i * 3 + 2] = opts.z ?? 0;
    this.velocities[i * 3] = opts.vx ?? 0;
    this.velocities[i * 3 + 1] = opts.vy ?? 0;
    this.velocities[i * 3 + 2] = opts.vz ?? 0;
    const c = opts.color instanceof THREE.Color ? opts.color : new THREE.Color(opts.color ?? 0xffffff);
    const boost = p.glow ? GLOW_BOOST : 1;
    this.baseColors[i * 3] = c.r * boost;
    this.baseColors[i * 3 + 1] = c.g * boost;
    this.baseColors[i * 3 + 2] = c.b * boost;
    this.colors[i * 3] = this.baseColors[i * 3];
    this.colors[i * 3 + 1] = this.baseColors[i * 3 + 1];
    this.colors[i * 3 + 2] = this.baseColors[i * 3 + 2];
    this.life[i] = opts.life ?? 0.4;
    this.maxLife[i] = this.life[i];
    this.size0[i] = opts.size ?? 0.5;
    this.growth[i] = p.growth;
    this.gravity[i] = p.gravity;
    this.drag[i] = p.drag;
    this.alpha0[i] = p.alpha;
    this.flutter[i] = p.flutter;
    this.phase[i] = Math.random() * Math.PI * 2;
    this.dim[i] = p.dim ? 1 : 0;
    this.sizes[i] = this.size0[i];
    this.alphas[i] = 0;
  }

  update(dt) {
    this.time += dt;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -1000;
        this.alphas[i] = 0;
        this.colors[i * 3] = 0;
        this.colors[i * 3 + 1] = 0;
        this.colors[i * 3 + 2] = 0;
        continue;
      }
      const t = this.life[i] / this.maxLife[i];
      // 重力と抵抗
      this.velocities[i * 3 + 1] += this.gravity[i] * dt;
      const drag = Math.max(0, 1 - this.drag[i] * dt);
      this.velocities[i * 3] *= drag;
      this.velocities[i * 3 + 1] *= drag;
      this.velocities[i * 3 + 2] *= drag;
      // 紙吹雪の揺れ (寿命が減るほど弱く)
      if (this.flutter[i] > 0) {
        const f = this.flutter[i] * t;
        this.velocities[i * 3] += Math.sin(this.time * 6 + this.phase[i]) * f * dt;
        this.velocities[i * 3 + 2] += Math.cos(this.time * 5 + this.phase[i] * 1.7) * f * dt;
      }
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      // サイズ (土ぼこりは寿命が減るほど大きくなる)
      this.sizes[i] = this.size0[i] + this.growth[i] * (1 - t);
      // 透明度 (出た直後は薄く・寿命が減るほど薄く)
      const fadeIn = Math.min(1, (1 - t) * 8);
      const fadeOut = Math.min(1, t * 2.5);
      this.alphas[i] = this.alpha0[i] * fadeIn * fadeOut;
      // 色 (火花・加速の筋は寿命が減るほど暗く)
      if (this.dim[i]) {
        const dim = 0.25 + 0.75 * t;
        this.colors[i * 3] = this.baseColors[i * 3] * dim;
        this.colors[i * 3 + 1] = this.baseColors[i * 3 + 1] * dim;
        this.colors[i * 3 + 2] = this.baseColors[i * 3 + 2] * dim;
      } else {
        this.colors[i * 3] = this.baseColors[i * 3];
        this.colors[i * 3 + 1] = this.baseColors[i * 3 + 1];
        this.colors[i * 3 + 2] = this.baseColors[i * 3 + 2];
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }

  clear() {
    for (let i = 0; i < this.max; i++) {
      this.life[i] = 0;
      this.positions[i * 3 + 1] = -1000;
      this.alphas[i] = 0;
      this.colors[i * 3] = 0;
      this.colors[i * 3 + 1] = 0;
      this.colors[i * 3 + 2] = 0;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }
}
