import * as THREE from 'three';
import { glowTexture } from './textures.js';

// 粒子システム — 1 つの Points (カスタムシェーダ) にまとめる
// 光の粒・泡・霧の粒すべてを 1 つの Points で描く (draw call を減らす)
export class ParticleSystem {
  constructor(scene, { max = 420, texture = null } = {}) {
    this.max = max;
    this.scene = scene;
    this.texture = texture || glowTexture();
    this.particles = [];
    for (let i = 0; i < max; i++) {
      this.particles.push({
        active: false, life: 0, maxLife: 1,
        x: 0, y: -100, z: 0,
        vx: 0, vy: 0, vz: 0,
        scale: 1, grow: 0, opacity: 0.6, drag: 0,
        r: 1, g: 1, b: 1,
      });
    }
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.opacities = new Float32Array(max);
    for (let i = 0; i < max; i++) {
      this.positions[i * 3 + 1] = -100;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aOpacity', new THREE.BufferAttribute(this.opacities, 1).setUsage(THREE.DynamicDrawUsage));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: this.texture },
        uScale: { value: 600 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aOpacity;
        varying vec3 vColor;
        varying float vOpacity;
        uniform float uScale;
        void main() {
          vColor = aColor;
          vOpacity = aOpacity;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float size = aSize * (uScale / -mvPosition.z);
          gl_PointSize = min(size, 300.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTexture;
        varying vec3 vColor;
        varying float vOpacity;
        void main() {
          vec4 tex = texture2D(uTexture, gl_PointCoord);
          float a = tex.a * vOpacity;
          if (a < 0.012) discard;
          gl_FragColor = vec4(vColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
    this.geo = geo;
    this.mat = mat;
  }

  // 画面高さ (device px) とカメラの fov から点の大きさの係数を決める
  setScale(heightPx, fovDeg) {
    this.mat.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  spawn(x, y, z, {
    color = 0xffffff, scale = 1, life = 0.5,
    vx = 0, vy = 0, vz = 0,
    grow = 0, opacity = 0.6, drag = 0, bright = 1,
  } = {}) {
    const p = this.particles.find(i => !i.active);
    if (!p) return;
    p.active = true;
    p.life = 0;
    p.maxLife = life;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.scale = scale;
    p.grow = grow;
    p.opacity = opacity;
    p.drag = drag;
    const c = new THREE.Color(color);
    p.r = c.r * bright; p.g = c.g * bright; p.b = c.b * bright;
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const p = this.particles[i];
      if (!p.active) {
        if (this.opacities[i] !== 0) this.opacities[i] = 0;
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.opacities[i] = 0;
        this.positions[i * 3 + 1] = -100;
        continue;
      }
      const k = p.life / p.maxLife;
      if (p.drag > 0) {
        const d = Math.max(0, 1 - dt * p.drag);
        p.vx *= d; p.vy *= d; p.vz *= d;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.scale * (1 + p.grow * k);
      this.positions[i * 3] = p.x;
      this.positions[i * 3 + 1] = p.y;
      this.positions[i * 3 + 2] = p.z;
      this.colors[i * 3] = p.r;
      this.colors[i * 3 + 1] = p.g;
      this.colors[i * 3 + 2] = p.b;
      this.sizes[i] = s;
      this.opacities[i] = p.opacity * (1 - k);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aOpacity.needsUpdate = true;
  }

  dispose(scene) {
    scene.remove(this.points);
    this.geo.dispose();
    this.mat.dispose();
  }
}

export function makeParticles(scene, opts = {}) {
  return new ParticleSystem(scene, opts);
}
