// Effects: consolidated particle system (single Points per blend mode),
// light pool for hit/pickup flashes, whip trail, unspool.
// All particles are batched into one THREE.Points each (dust = normal blend,
// sparks = additive) so the draw call count stays flat.
import * as THREE from 'three';
import { makeGlowTexture, makeDustTexture } from './textures.js';
import { enableBloomLayer } from './bloom.js';

const GOLD = 0xE8C25A;
const CREAM = 0xF2E8D8;

const PARTICLE_VERT = `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aAlpha;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (uScale / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;
const PARTICLE_FRAG = `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float a = tex.a * vAlpha;
    if (a < 0.02) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

// One THREE.Points object holding every live particle of a given blend mode.
class ParticlePoints {
  constructor(scene, { max, map, blending }) {
    this.max = max;
    this.particles = [];
    this.geometry = new THREE.BufferGeometry();
    this.posArray = new Float32Array(max * 3);
    this.colorArray = new Float32Array(max * 3);
    this.sizeArray = new Float32Array(max);
    this.alphaArray = new Float32Array(max);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.posArray, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colorArray, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizeArray, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphaArray, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uScale: { value: 1000 } },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    scene.add(this.points);
  }
  setScale(s) { this.material.uniforms.uScale.value = s; }
  spawn(opts) {
    if (this.particles.length >= this.max) this.particles.shift();
    this.particles.push({
      x: opts.x, y: opts.y, z: opts.z ?? 0.3,
      vx: opts.vx ?? 0, vy: opts.vy ?? 0, vz: opts.vz ?? 0,
      life: opts.life ?? 0.5, age: 0,
      size: opts.size ?? 0.3,
      color: opts.color ?? new THREE.Color(0xffffff),
      grow: opts.grow ?? 0,
      gravity: opts.gravity ?? 0,
      alpha: opts.alpha ?? 1,
    });
  }
  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) { this.particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    const n = this.particles.length;
    for (let i = 0; i < n; i++) {
      const p = this.particles[i];
      const t = p.age / p.life;
      this.posArray[i * 3] = p.x;
      this.posArray[i * 3 + 1] = p.y;
      this.posArray[i * 3 + 2] = p.z;
      this.colorArray[i * 3] = p.color.r;
      this.colorArray[i * 3 + 1] = p.color.g;
      this.colorArray[i * 3 + 2] = p.color.b;
      this.sizeArray[i] = p.size * (1 + p.grow * t);
      this.alphaArray[i] = p.alpha * Math.max(0, 1 - t);
    }
    this.geometry.setDrawRange(0, n);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aColor.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.aAlpha.needsUpdate = true;
  }
}

// A small pool of point lights reused for hit / pickup / hurt flashes.
class LightPool {
  constructor(scene, count = 6) {
    this.lights = [];
    for (let i = 0; i < count; i++) {
      const light = new THREE.PointLight(GOLD, 0, 10, 2);
      light.position.set(0, -100, 0);
      scene.add(light);
      this.lights.push({ light, age: 0, life: 0, maxIntensity: 0 });
    }
  }
  flash(x, y, z, color, intensity, life = 0.35, range = 10) {
    let best = null;
    for (const l of this.lights) {
      if (l.age >= l.life) { best = l; break; }
    }
    if (!best) {
      best = this.lights[0];
      for (const l of this.lights) {
        if (l.age / l.life > best.age / best.life) best = l;
      }
    }
    best.light.position.set(x, y, z);
    best.light.color.setHex(color);
    best.light.distance = range;
    best.age = 0;
    best.life = life;
    best.maxIntensity = intensity;
  }
  update(dt) {
    for (const l of this.lights) {
      if (l.age >= l.life) { l.light.intensity = 0; continue; }
      l.age += dt;
      const t = l.age / l.life;
      const f = Math.max(0, 1 - t);
      l.light.intensity = l.maxIntensity * f * f;
    }
  }
}

export class Effects {
  constructor(scene, renderer, camera) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.glowTex = makeGlowTexture();
    this.dustTex = makeDustTexture();
    this.dustPoints = new ParticlePoints(scene, { max: 220, map: this.dustTex, blending: THREE.NormalBlending });
    this.sparkPoints = new ParticlePoints(scene, { max: 340, map: this.glowTex, blending: THREE.AdditiveBlending });
    this.lights = new LightPool(scene, 6);
    this.trails = [];
  }

  _updatePointScale() {
    if (!this.renderer || !this.camera) return;
    const h = this.renderer.domElement.height;
    const fov = this.camera.fov * Math.PI / 180;
    const s = h / (2 * Math.tan(fov / 2));
    this.dustPoints.setScale(s);
    this.sparkPoints.setScale(s);
  }

  // small puff at (x, y) — dust (normal blend, brownish)
  dust(x, y, count = 5) {
    for (let i = 0; i < count; i++) {
      this.dustPoints.spawn({
        x: x + (Math.random() - 0.5) * 0.5,
        y: y + Math.random() * 0.15,
        z: 0.1,
        vx: (Math.random() - 0.5) * 1.6,
        vy: 0.8 + Math.random() * 1.2,
        life: 0.5 + Math.random() * 0.3,
        size: 0.3 + Math.random() * 0.15,
        color: new THREE.Color(0xBEA082),
        grow: 1.6,
        alpha: 0.85,
      });
    }
  }

  // gold burst sparks at (x, y) — additive, gravity
  burst(x, y, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 4.5;
      this.sparkPoints.spawn({
        x, y, z: 0.3,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp + 1.5,
        life: 0.45 + Math.random() * 0.3,
        size: 0.2 + Math.random() * 0.12,
        color: new THREE.Color(Math.random() < 0.7 ? GOLD : CREAM),
        grow: 0.4,
        gravity: -9,
        alpha: 1,
      });
    }
  }

  // whip trail arc — soft wide tube + bright bloom core, grows outward
  whipTrail(x, y, facing, strong = false) {
    const len = strong ? 3.6 : 2.6;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1.2 * facing, 0.75, 0),
      new THREE.Vector3(len * facing, 0.35, 0)
    );
    const group = new THREE.Group();
    group.position.set(x, y, 0.25);

    const soft = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 12, strong ? 0.16 : 0.1, 6, false),
      new THREE.MeshBasicMaterial({
        color: GOLD, transparent: true, opacity: strong ? 0.5 : 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    soft.userData.baseOpacity = strong ? 0.5 : 0.35;
    group.add(soft);

    const core = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 12, strong ? 0.055 : 0.035, 6, false),
      new THREE.MeshBasicMaterial({
        color: strong ? 0xF2D98A : CREAM, transparent: true, opacity: 1,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    core.userData.baseOpacity = 1;
    enableBloomLayer(core);
    group.add(core);

    this.scene.add(group);
    this.trails.push({ group, age: 0, life: strong ? 0.34 : 0.26, uniformScale: false, strong });

    // sparks along the arc
    const sparkCount = strong ? 10 : 6;
    for (let i = 0; i < sparkCount; i++) {
      const t = Math.random();
      const p = curve.getPoint(t);
      this.sparkPoints.spawn({
        x: x + p.x, y: y + p.y, z: 0.3,
        vx: (Math.random() - 0.5) * 1.2,
        vy: 0.5 + Math.random() * 1.5,
        life: 0.3 + Math.random() * 0.25,
        size: 0.14 + Math.random() * 0.12,
        color: new THREE.Color(strong ? 0xF2D98A : GOLD),
        grow: 0.5,
        gravity: -4,
        alpha: 0.9,
      });
    }
  }

  // thread unspool: curved lines that grow outward and fade + thread sparks
  unspool(x, y, count = 4) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const len = 1.2 + Math.random() * 1.4;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(a) * len * 0.6, Math.sin(a) * len * 0.6 + 0.4, 0),
        new THREE.Vector3(Math.cos(a) * len, Math.sin(a) * len, 0)
      );
      const group = new THREE.Group();
      group.position.set(x, y, 0.2);
      const m = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 10, 0.03, 5, false),
        new THREE.MeshBasicMaterial({ color: CREAM, transparent: true, opacity: 0.95, depthWrite: false })
      );
      m.userData.baseOpacity = 0.95;
      group.add(m);
      this.scene.add(group);
      this.trails.push({ group, age: 0, life: 0.6, uniformScale: true, strong: false });

      // thread sparks along the strand
      for (let j = 0; j < 3; j++) {
        const t = Math.random();
        const p = curve.getPoint(t);
        this.sparkPoints.spawn({
          x: x + p.x, y: y + p.y, z: 0.3,
          vx: (Math.random() - 0.5) * 1.0,
          vy: 0.3 + Math.random() * 1.0,
          life: 0.35 + Math.random() * 0.2,
          size: 0.1 + Math.random() * 0.08,
          color: new THREE.Color(CREAM),
          grow: 0.3,
          gravity: -3,
          alpha: 0.8,
        });
      }
    }
  }

  // whip hit on an enemy: burst + light flash
  hitFlash(x, y, strong = false) {
    this.burst(x, y, strong ? 28 : 18);
    this.lights.flash(x, y, 0.4, GOLD, strong ? 5.5 : 4.0, 0.35, 10);
  }

  // spool pickup: burst + light flash + rising sparkles
  spoolPickup(x, y) {
    this.burst(x, y, 12);
    this.lights.flash(x, y, 0.4, GOLD, 4.5, 0.4, 10);
    for (let i = 0; i < 6; i++) {
      this.sparkPoints.spawn({
        x: x + (Math.random() - 0.5) * 0.6,
        y: y + (Math.random() - 0.5) * 0.4,
        z: 0.3,
        vx: (Math.random() - 0.5) * 0.6,
        vy: 1.5 + Math.random() * 1.5,
        life: 0.5 + Math.random() * 0.3,
        size: 0.12 + Math.random() * 0.1,
        color: new THREE.Color(GOLD),
        grow: 0.3,
        alpha: 0.9,
      });
    }
  }

  // player hurt: burst + warm light flash
  hurtFlash(x, y) {
    this.burst(x, y, 10);
    this.lights.flash(x, y, 0.4, 0xF2A35A, 3.5, 0.3, 8);
  }

  // checkpoint activation: burst + light flash
  checkpointFlash(x, y) {
    this.burst(x, y, 22);
    this.lights.flash(x, y, 0.4, GOLD, 4.5, 0.4, 12);
  }

  update(dt) {
    this._updatePointScale();
    this.dustPoints.update(dt);
    this.sparkPoints.update(dt);
    this.lights.update(dt);
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i];
      t.age += dt;
      if (t.age >= t.life) {
        this.scene.remove(t.group);
        t.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
        this.trails.splice(i, 1);
        continue;
      }
      const k = t.age / t.life;
      const growT = Math.min(1, k / 0.4);
      const s = 0.35 + 0.65 * growT;
      if (t.uniformScale) t.group.scale.set(s, s, s);
      else t.group.scale.set(s, 1, 1);
      const fade = 1 - k;
      for (const child of t.group.children) {
        if (child.isMesh) child.material.opacity = child.userData.baseOpacity * fade;
      }
    }
  }
}
