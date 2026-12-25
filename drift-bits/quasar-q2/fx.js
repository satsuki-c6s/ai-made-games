// fx.js - 粒の演出のまとめ (I12): ドリフトの火花・加速の風の筋・車輪の土ぼこり・ぶつかった時の粒・ゴールの紙吹雪
//
// 粒はすべて この 1 つの THREE.Points にまとめる (ring buffer・draw call +1)。
// 自作の ShaderMaterial で 1 粒ごとに 大きさ・色・透明度・回転・形 を変えられる:
//   shape 0 = 丸い粒子 (火花・風の筋・土ぼこり・ぶつかった粒)
//   shape 1 = 四角い粒 (紙吹雪・回転する)
//
// 光らせる物 (火花・風の筋・ぶつかった粒) は色を GLOW 倍 (>1) にして BLOOM_LAYER に置く。
// bloom の threshold (0.8) を超える分だけ光り、土ぼこり・紙吹雪は暗いので光らない。
// (sparks.js は fx.js に統合して無くなった・回 14)

import * as THREE from 'three';
import { BLOOM_LAYER } from './postfx.js';

export const DRIFT_SPARK_COLORS = [
  0xF4DE9A, // 0段目: 薄麦金
  0xE8C15A, // 1段目: 麦金
  0xD95B43, // 2段目: 朱赤
];

// 紙吹雪の色 (ART の色組み + 明度変化)
export const CONFETTI_COLORS = [
  0xD95B43, 0xB04A36, // 朱赤・暗朱赤
  0x4FA3D1, 0x8FD0EA, // 空青・薄空青
  0xE8C15A, 0xF4DE9A, // 麦金・薄麦金
  0x6FBF4A, 0x4E9E38, // 草緑・暗草緑
];

// 土ぼこりの色 (茶色の土 + 岩灰明・暗いので bloom しない)
const DUST_COLORS = [0xB59B72, 0x9B968F];

const GLOW = 2.2; // 光る粒の明るさの掛け算 (bloom の threshold 0.8 を超える)
const MAX = 1400; // 同時に出せる粒の数 (ring buffer)

const vertexShader = /* glsl */`
  attribute float size;
  attribute float alpha;
  attribute float rot;
  attribute float shape;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vRot;
  varying float vShape;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vColor = color;
    vAlpha = alpha;
    vRot = rot;
    vShape = shape;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(size * uScale / max(0.1, -mvPosition.z), 1.0, 64.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const fragmentShader = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  varying float vRot;
  varying float vShape;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float a;
    if (vShape > 0.5) {
      // 四角い粒 (紙吹雪): 回転してから角を丸めた長方形
      float c = cos(vRot), s = sin(vRot);
      vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
      vec2 d = abs(q) - vec2(0.55, 0.28);
      float r = length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0);
      a = 1.0 - smoothstep(-0.06, 0.06, r);
    } else {
      // 丸い粒 (中心が柔らかい)
      a = smoothstep(1.0, 0.1, length(p));
    }
    a *= vAlpha;
    if (a < 0.02) discard;
    gl_FragColor = vec4(vColor, a);
    #include <fog_fragment>
  }`;

export class Particles {
  constructor(scene, max = MAX) {
    this.max = max;
    this.cursor = 0;
    const f3 = () => new Float32Array(max * 3);
    const f1 = () => new Float32Array(max);
    this.positions = f3();
    this.colors = f3();
    this.vel = f3();
    this.sizes = f1();
    this.alphas = f1();
    this.baseAlphas = f1();
    this.rots = f1();
    this.spins = f1();
    this.shapes = f1();
    this.gravs = f1();
    this.damps = f1();
    this.life = f1();
    this.maxLife = f1();
    this.fadeT = f1();
    this._tmpColor = new THREE.Color();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alphas, 1));
    geo.setAttribute('rot', new THREE.BufferAttribute(this.rots, 1));
    geo.setAttribute('shape', new THREE.BufferAttribute(this.shapes, 1));
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uScale: { value: 600 } },
      ]),
      vertexShader,
      fragmentShader,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.layers.enable(BLOOM_LAYER); // 光る粒だけが bloom パスに写る
    scene.add(this.points);
  }

  // 粒のピクセルの大きさを画面の高さと FOV から決める (gl_PointSize は画素単位)
  setPointScale(drawHeightPx, fovDeg) {
    this.material.uniforms.uScale.value =
      drawHeightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  // 一般的な粒を 1 つばらまく (o: x,y,z, vx,vy,vz, color, glow, size, life,
  // grav, damp, spin, shape, alpha, fadeT)
  spawn(o) {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    const j = idx * 3;
    this.positions[j] = o.x;
    this.positions[j + 1] = o.y;
    this.positions[j + 2] = o.z;
    this.vel[j] = o.vx || 0;
    this.vel[j + 1] = o.vy || 0;
    this.vel[j + 2] = o.vz || 0;
    const c = this._tmpColor.set(o.color);
    const g = o.glow ? GLOW : 1;
    this.colors[j] = c.r * g;
    this.colors[j + 1] = c.g * g;
    this.colors[j + 2] = c.b * g;
    this.sizes[idx] = o.size !== undefined ? o.size : 0.3;
    this.baseAlphas[idx] = o.alpha !== undefined ? o.alpha : 1;
    this.alphas[idx] = this.baseAlphas[idx];
    this.rots[idx] = Math.random() * Math.PI * 2;
    this.spins[idx] = o.spin || 0;
    this.shapes[idx] = o.shape || 0;
    this.gravs[idx] = o.grav || 0;
    this.damps[idx] = o.damp || 0;
    this.maxLife[idx] = o.life || 0.5;
    this.life[idx] = this.maxLife[idx];
    this.fadeT[idx] = o.fadeT || 0; // 0 なら life 全体で均等に薄くなる
  }

  // ドリフトの火花 (後輪から・段に合わせた色・滑った方向へ流れる)
  // size は段に合わせて大きくする用 (I04 2 周目・既定は従来どおり 0.3)
  spark(x, y, z, colorHex, n, vx = 0, vy = 0, vz = 0, size = 0.3) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 0.3,
        y: y + Math.random() * 0.15,
        z: z + (Math.random() - 0.5) * 0.3,
        vx: vx + (Math.random() - 0.5) * 3,
        vy: vy + 1 + Math.random() * 2.5,
        vz: vz + (Math.random() - 0.5) * 3,
        color: colorHex, glow: true,
        size: size, life: 0.35 + Math.random() * 0.3,
        grav: -5, damp: 0.6, shape: 0, alpha: 1,
      });
    }
  }

  // 加速の風の筋 (dirX/dirZ は進行と反対の向き・光って後へ流れる)
  wind(x, y, z, dirX, dirZ, n) {
    for (let i = 0; i < n; i++) {
      const sp = 5 + Math.random() * 5;
      this.spawn({
        x: x + (Math.random() - 0.5) * 0.5,
        y: y + (Math.random() - 0.5) * 0.4,
        z: z + (Math.random() - 0.5) * 0.5,
        vx: dirX * sp + (Math.random() - 0.5) * 1.6,
        vy: (Math.random() - 0.3) * 0.8,
        vz: dirZ * sp + (Math.random() - 0.5) * 1.6,
        color: 0xF4DE9A, glow: true,
        size: 0.22, life: 0.22 + Math.random() * 0.16,
        grav: 0, damp: 2.5, shape: 0, alpha: 0.9,
      });
    }
  }

  // 車輪の土ぼこり (strength が大きいほど濃い・草の上やドリフトで出す)
  dust(x, y, z, n, strength = 1) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 0.4,
        y: y + Math.random() * 0.2,
        z: z + (Math.random() - 0.5) * 0.4,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 0.5 + Math.random() * 0.9,
        vz: (Math.random() - 0.5) * 1.4,
        color: DUST_COLORS[(Math.random() * DUST_COLORS.length) | 0],
        glow: false,
        size: 0.4 + Math.random() * 0.35,
        life: 0.5 + Math.random() * 0.5,
        grav: -0.6, damp: 1.8, shape: 0,
        alpha: Math.min(0.6, 0.32 * strength),
      });
    }
  }

  // ぶつかった時の粒 (薄麦金のかけら + 土ぼこりは main が別途 dust で出す)
  hit(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x, y, z,
        vx: (Math.random() - 0.5) * 7,
        vy: 2 + Math.random() * 4,
        vz: (Math.random() - 0.5) * 7,
        color: 0xF4DE9A, glow: true,
        size: 0.18, life: 0.3 + Math.random() * 0.2,
        grav: -7, damp: 1.2, shape: 0, alpha: 1,
      });
    }
  }

  // 水しぶき (I14): 川に落ちた時に水面から跳ねる (白と薄空青・光らない)
  splash(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.random() * 1.6;
      this.spawn({
        x: x + Math.cos(a) * rr,
        y: y + Math.random() * 0.3,
        z: z + Math.sin(a) * rr,
        vx: Math.cos(a) * (1 + Math.random() * 3),
        vy: 3 + Math.random() * 5,
        vz: Math.sin(a) * (1 + Math.random() * 3),
        color: Math.random() < 0.5 ? 0xEAF6FF : 0x8FD0EA,
        glow: false,
        size: 0.22 + Math.random() * 0.3,
        life: 0.45 + Math.random() * 0.5,
        grav: -9, damp: 1.2, shape: 0, alpha: 0.9,
      });
    }
  }

  // ゴールの紙吹雪 (四角い粒が回転しながら舞い落ちる)
  confetti(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 3,
        y: y + Math.random() * 1.5,
        z: z + (Math.random() - 0.5) * 3,
        vx: (Math.random() - 0.5) * 4,
        vy: 3 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 4,
        color: CONFETTI_COLORS[(Math.random() * CONFETTI_COLORS.length) | 0],
        glow: false,
        size: 0.16 + Math.random() * 0.1,
        life: 2.2 + Math.random() * 1.2,
        grav: -3.2, damp: 0.4,
        spin: (Math.random() - 0.5) * 12,
        shape: 1, alpha: 0.95, fadeT: 0.5, // 最後 0.5 秒で薄くなる
      });
    }
  }

  update(dt) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] += this.gravs[i] * dt;
      const d = Math.exp(-this.damps[i] * dt);
      this.vel[j] *= d;
      this.vel[j + 1] *= d;
      this.vel[j + 2] *= d;
      this.positions[j] += this.vel[j] * dt;
      this.positions[j + 1] += this.vel[j + 1] * dt;
      this.positions[j + 2] += this.vel[j + 2] * dt;
      this.rots[i] += this.spins[i] * dt;
      const ft = this.fadeT[i] > 0 ? this.fadeT[i] : this.maxLife[i];
      const a = this.baseAlphas[i] * Math.min(1, Math.max(0, this.life[i] / ft));
      this.alphas[i] = this.life[i] <= 0 ? 0 : a;
    }
    if (any) {
      const g = this.points.geometry;
      g.attributes.position.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
      g.attributes.alpha.needsUpdate = true;
      g.attributes.rot.needsUpdate = true;
    }
  }
}