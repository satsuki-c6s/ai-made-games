// 光の弾と粒 (航跡・爆発・泡)
import * as THREE from 'three';
import { COLORS } from './palette.js';

// 光の弾 (回 23): 全部同じ形・同じ材質で違うのは位置と大きさだけなので、
// 1 つの InstancedMesh にまとめた (draw call 64 → 1。bloom 側でも 1)。
// 弾ごとの object (item.mesh) は論理用の Object3D で、位置・大きさはここが持つ
// (main.js の当たり判定や尾の粒はそのまま b.mesh.position / b.mesh.scale.x を読める)。
// 非アクティブは縮小 0 の行列で描画しない。
export class Bullets {
  constructor(scene, max = 64) {
    this.scene = scene;
    this.items = [];
    const geo = new THREE.SphereGeometry(0.18, 10, 8);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffe9c9, emissive: 0xffc878, emissiveIntensity: 4.5, roughness: 0.3,
    });
    this.mat = mat;   // 弾の段階 (回 12) で emissive を変える用に公開
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;   // 行列は毎フレーム変わる (舟のまわりなので常に描いてよい)
    scene.add(this.mesh);
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) {
      const holder = new THREE.Object3D();   // シーンには載せない (論理用の器)
      holder.visible = false;
      this.items.push({ mesh: holder, vel: new THREE.Vector3(), life: 0, active: false, trailT: 0, idx: i });
      this.mesh.setMatrixAt(i, this._zero);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  _write(b) {
    b.mesh.updateMatrix();
    this.mesh.setMatrixAt(b.idx, b.mesh.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  // scale: 弾の段階 (回 12) で大きく/明るくする用 (既定 1 で従来どおり)
  fire(x, z, dx, dz, speed = 30, scale = 1) {
    const b = this.items.find(b => !b.active);
    if (!b) return null;
    b.active = true;
    b.life = 1.7;
    b.trailT = 0;   // 尾の粒の間隔タイマ (回 13)
    b.vel.set(dx * speed, 0, dz * speed);
    b.mesh.position.set(x, 0.55, z);
    b.mesh.scale.setScalar(scale);
    b.mesh.visible = true;
    this._write(b);
    return b;
  }

  update(dt) {
    for (const b of this.items) {
      if (!b.active) continue;
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      const r = Math.hypot(b.mesh.position.x, b.mesh.position.z);
      if (b.life <= 0 || r > 75) { this.release(b); continue; }
      this._write(b);
    }
  }

  release(b) {
    b.active = false;
    b.mesh.visible = false;
    this.mesh.setMatrixAt(b.idx, this._zero);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  // 一回の遊びの弾を全部消す (main.js の startGame がやり直しのたびに呼ぶ・回 31)。
  // EnemyBullets / OilDrops と同じ形 (前の遊びの弾を次の遊びへ持ち越さない)。
  clearAll() {
    for (const b of this.items) this.release(b);
  }
}

// 敵の弾 (回 22): 形と色を敵の種ごとにそろえて、背景 (宵の海と紫の霧) から
// 一目で分かれるようにする。全部 bloom レイヤーに乗る (main.js) ので夜の背景で光る。
//   kiri  霧くらげ・大霧貝: やわらかな霧の玉 (淡い霧蘇色の発光球・大霧貝は大きい)
//   sango 錆びた浮標の砲台: 珊瑚色の破片 (進む向きへ尖った錐)
//   hane  影ウミツバメ: 月影色の羽針 (細長い針・速い)
//   tsuki 渦殻: 月影色の水滴 (進む向きに伸びた球)
// 未知の color は kiri に落ちる (従来互換)。
// 回 23: 種ごとに 1 つの InstancedMesh (同じ形・同じ材質で違うのは位置・向き・大きさだけ)。
// draw call は種の数 (4) だけになる (前はアクティブ弾の数ぶん)。弾ごとの object は
// 論理用の Object3D で、geometry/material/rotation/scale は従来どおり持つ
// (main.js の当たり判定とテストの読み取りはそのまま効く)。非アクティブは縮小 0 の行列で描画しない。
export class EnemyBullets {
  constructor(scene, max = 120) {
    this.items = [];
    const orbGeo = new THREE.SphereGeometry(0.26, 10, 8);
    const boltGeo = new THREE.ConeGeometry(0.17, 0.62, 6);
    boltGeo.rotateX(Math.PI / 2);          // +z (進む向き) へ尖らせる
    const dartGeo = new THREE.ConeGeometry(0.09, 0.85, 5);
    dartGeo.rotateX(Math.PI / 2);
    const dropGeo = new THREE.SphereGeometry(0.22, 10, 8);
    dropGeo.scale(1, 1, 1.5);              //進む向きに細長い水滴
    this.geos = { kiri: orbGeo, sango: boltGeo, hane: dartGeo, tsuki: dropGeo };
    this.mats = {
      kiri: new THREE.MeshStandardMaterial({ color: 0xf0e2ff, emissive: 0xb48ce0, emissiveIntensity: 4.2, roughness: 0.35 }),
      sango: new THREE.MeshStandardMaterial({ color: 0xffd2bd, emissive: 0xff8a6b, emissiveIntensity: 4.2, roughness: 0.35 }),
      hane: new THREE.MeshStandardMaterial({ color: 0xeaf3ff, emissive: 0xa8c6e8, emissiveIntensity: 4.6, roughness: 0.3 }),
      tsuki: new THREE.MeshStandardMaterial({ color: 0xdceafc, emissive: 0xa8c6e8, emissiveIntensity: 4.2, roughness: 0.35 }),
    };
    this.meshes = {};
    for (const kind of Object.keys(this.geos)) {
      const im = new THREE.InstancedMesh(this.geos[kind], this.mats[kind], max);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      scene.add(im);
      this.meshes[kind] = im;
    }
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) {
      const holder = new THREE.Object3D();   // シーンには載せない (論理用の器)
      holder.visible = false;
      this.items.push({ mesh: holder, vel: new THREE.Vector3(), life: 0, active: false, kind: 'kiri', idx: i });
    }
    for (const kind of Object.keys(this.meshes)) {
      for (let i = 0; i < max; i++) this.meshes[kind].setMatrixAt(i, this._zero);
      this.meshes[kind].instanceMatrix.needsUpdate = true;
    }
  }

  _write(b) {
    b.mesh.updateMatrix();
    const im = this.meshes[b.kind];
    im.setMatrixAt(b.idx, b.mesh.matrix);
    im.instanceMatrix.needsUpdate = true;
  }

  // scale: 大霧貝の霧の玉は 1.5 (大きい玉)。既定 1 で従来どおり。
  fire(x, z, dx, dz, speed, color = 'kiri', y = 0.7, scale = 1) {
    const b = this.items.find(b => !b.active);
    if (!b) return null;
    b.active = true;
    b.life = 5;
    b.vel.set(dx * speed, 0, dz * speed);
    b.mesh.position.set(x, y, z);
    const kind = this.geos[color] ? color : 'kiri';
    b.kind = kind;
    b.mesh.geometry = this.geos[kind];
    b.mesh.material = this.mats[kind];
    // 破片・針・水滴は進む向きへ向ける (玉は向きはいらない)
    b.mesh.rotation.set(0, Math.atan2(dx, dz), 0);
    b.mesh.scale.setScalar(scale);
    b.mesh.visible = true;
    this._write(b);
    return b;
  }

  update(dt) {
    for (const b of this.items) {
      if (!b.active) continue;
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      const r = Math.hypot(b.mesh.position.x, b.mesh.position.z);
      if (b.life <= 0 || r > 80) { this.release(b); continue; }
      this._write(b);
    }
  }

  release(b) {
    b.active = false;
    b.mesh.visible = false;
    const im = this.meshes[b.kind];
    im.setMatrixAt(b.idx, this._zero);
    im.instanceMatrix.needsUpdate = true;
  }

  clearAll() {
    for (const b of this.items) this.release(b);
  }
}

// 灯油の滴 (回 12): 倒した敵が落とす。少し漂って舟に吸い寄せられ、触れると集まる。
// 集まった数は main.js の S.oil に入り、HUD (灯油の滴) と弾の段階に反映される。
export class OilDrops {
  constructor(scene, max = 24) {
    this.items = [];
    const geo = new THREE.SphereGeometry(0.16, 10, 8);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffd9a0, emissive: 0xffb45e, emissiveIntensity: 3.4, roughness: 0.35,
    });
    this.mat = mat;
    for (let i = 0; i < max; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.items.push({ mesh, vel: new THREE.Vector3(), t: 0, life: 0, active: false, phase: 0 });
    }
  }

  spawn(x, z) {
    const d = this.items.find(d => !d.active);
    if (!d) return null;   // プールが満杯なら落とさない (draw call 対策)
    d.active = true;
    d.t = 0;
    d.life = 14;           // 長すぎると画面が滴だらけになる
    d.phase = Math.random() * Math.PI * 2;
    const a = Math.random() * Math.PI * 2;
    d.vel.set(Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6);
    d.mesh.position.set(x, 0.5, z);
    d.mesh.scale.set(1, 1.45, 1);   // しずく形 (縦に伸びた球)
    d.mesh.rotation.y = 0;
    d.mesh.visible = true;
    return d;
  }

  // 舟の位置へ向けて更新。集まった数を返す。
  update(dt, playerPos) {
    let got = 0;
    for (const d of this.items) {
      if (!d.active) continue;
      d.t += dt;
      d.life -= dt;
      const p = d.mesh.position;
      // 最初の 0.35 秒は漂う (落ちた場所が読める)。それからおさよより吸い寄せられる。
      if (d.t > 0.35) {
        const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 11 && dist > 0.001) {
          const pull = 26 * (1.25 - dist / 11);   // 近いほど強い
          d.vel.x += dx / dist * pull * dt;
          d.vel.z += dz / dist * pull * dt;
        }
      }
      const damp = Math.exp(-1.6 * dt);
      d.vel.x *= damp; d.vel.z *= damp;
      const sp = Math.hypot(d.vel.x, d.vel.z);
      if (sp > 15) { d.vel.x *= 15 / sp; d.vel.z *= 15 / sp; }
      p.x += d.vel.x * dt;
      p.z += d.vel.z * dt;
      p.y = 0.45 + Math.sin(d.t * 5 + d.phase) * 0.1;   // 水面でゆらゆら
      d.mesh.rotation.y += dt * 3;
      // 寿命が近い間は小さくまたたいてから消える
      if (d.life < 1.2) {
        const k = Math.max(0.001, d.life / 1.2);
        const blink = 0.6 + 0.4 * Math.sin(d.t * 22);
        d.mesh.scale.set(k * blink, 1.45 * k * blink, k * blink);
      }
      if (d.life <= 0) { this.release(d); continue; }
      const dx = playerPos.x - p.x, dz = playerPos.z - p.z;
      if (dx * dx + dz * dz < 1.15 * 1.15) {
        this.release(d);
        got++;
      }
    }
    return got;
  }

  release(d) { d.active = false; d.mesh.visible = false; }

  clearAll() { for (const d of this.items) this.release(d); }
}

// 灯りの輪 (L): 水面を広がる光の輪
export class Rings {
  constructor(scene, max = 3) {
    this.items = [];
    const geo = new THREE.RingGeometry(0.86, 1, 48);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < max; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: COLORS.hotarubi, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.items.push({ mesh, t: 0, dur: 0.55, maxR: 9, active: false });
    }
  }

  fire(x, z, maxR = 9) {
    const r = this.items.find(r => !r.active);
    if (!r) return null;
    r.active = true;
    r.t = 0;
    r.maxR = maxR;
    r.mesh.position.set(x, 0.35, z);
    r.mesh.scale.setScalar(0.01);
    r.mesh.visible = true;
    return r;
  }

  update(dt) {
    for (const r of this.items) {
      if (!r.active) continue;
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const e = 1 - (1 - k) * (1 - k);   // 最初に速く・しだいに遅く
      r.mesh.scale.setScalar(0.2 + e * r.maxR);
      r.mesh.material.opacity = (1 - k) * 0.9;
    }
  }
}

// 滑りの残像: 舟のうす暗い影を置いてフェードさせる
export class Ghosts {
  constructor(scene, makeMesh, max = 8) {
    this.items = [];
    for (let i = 0; i < max; i++) {
      const group = makeMesh();
      group.visible = false;
      scene.add(group);
      const mats = [];
      group.traverse(o => { if (o.isMesh) mats.push({ m: o.material, base: o.material.opacity }); });
      this.items.push({ group, mats, life: 0, maxLife: 0.35, active: false });
    }
  }

  spawn(pos, rotY) {
    const g = this.items.find(g => !g.active);
    if (!g) return;
    g.active = true;
    g.life = g.maxLife;
    g.group.position.set(pos.x, 0.06, pos.z);
    g.group.rotation.y = rotY;
    g.group.visible = true;
  }

  update(dt) {
    for (const g of this.items) {
      if (!g.active) continue;
      g.life -= dt;
      if (g.life <= 0) {
        g.active = false;
        g.group.visible = false;
        continue;
      }
      const k = g.life / g.maxLife;
      for (const { m, base } of g.mats) m.opacity = base * k;
    }
  }
}

// 粒 (回 13): 航跡の泡・弾の尾・当たった時の粒と光・敵が霧になって消える粒を
// すべて 1 つの Points にまとめる。粒ごとに大きさ (開始→終了) と透明度を持つので、
// 泡は広がりながら消え、尾は細って消え、霧は大きくてゆっくりほどける。
// gl_PointSize は透视で縮める (three の PointsMaterial と同じ式・uScale は描画バッファ高さ/2)。
const PARTICLE_VS = /* glsl */`
    attribute float aSize;
    attribute float aAlpha;
    attribute vec3 aColor;
    uniform float uScale;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vColor = aColor;
      vAlpha = aAlpha;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * uScale / max(0.1, -mv.z);
      gl_Position = projectionMatrix * mv;
    }`;

const PARTICLE_FS = /* glsl */`
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec2 uv = gl_PointCoord - 0.5;
      float d = length(uv) * 2.0;
      if (d > 1.0) discard;
      float a = 1.0 - d;
      a *= a;   // 丸くてやわらかな減衰 (加算ブレンダーなので中心が光る)
      gl_FragColor = vec4(vColor, a * vAlpha);
    }`;

export class Particles {
  constructor(scene, max = 1200) {
    this.max = max;
    this.cursor = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.siz = new Float32Array(max);    // 現在の大きさ (aSize)
    this.alp = new Float32Array(max);    // 現在の透明度 (aAlpha)
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.szA = new Float32Array(max);    // 開始の大きさ
    this.szB = new Float32Array(max);    // 終了の大きさ (泡は扩大・尾は縮小)
    this.alA = new Float32Array(max);    // 基準の透明度
    this.drag = new Float32Array(max);   // 横速度の減衰 (1 フレームごとの係数)
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.siz, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alp, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } },
      vertexShader: PARTICLE_VS,
      fragmentShader: PARTICLE_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;   // 霧の板より手前 (光の粒は霧に覆わせない)
    scene.add(this.points);
    this._c = new THREE.Color();
  }

  // gl_PointSize の透视係数。main.js がリサイズ時と起動時に呼ぶ (描画バッファ高さ/2)。
  setViewportScale(scale) {
    this.points.material.uniforms.uScale.value = scale;
  }

  // opts: { size, sizeEnd, alpha, drag, } (既定は回 12 までの見た目に近い)
  spawn(x, y, z, vx, vy, vz, color, life, opts = {}) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this._c.set(color);
    this.col[i * 3] = this._c.r; this.col[i * 3 + 1] = this._c.g; this.col[i * 3 + 2] = this._c.b;
    const s = opts.size !== undefined ? opts.size : 0.32;
    this.szA[i] = s;
    this.szB[i] = opts.sizeEnd !== undefined ? opts.sizeEnd : s * 0.25;
    this.alA[i] = opts.alpha !== undefined ? opts.alpha : 0.95;
    this.drag[i] = opts.drag !== undefined ? opts.drag : 0.94;
    this.siz[i] = s;
    this.alp[i] = this.alA[i];
    this.life[i] = life;
    this.maxLife[i] = life;
  }

  burst(p, color, n, speed, life = 0.7, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.spawn(
        p.x, p.y + 0.6, p.z,
        Math.cos(a) * s, 0.6 + Math.random() * 1.6, Math.sin(a) * s,
        color, life * (0.6 + Math.random() * 0.7), opts);
    }
  }

  // 当たった時の光 (回 13): 大きい粒が 1 個ぱっと広がって消える (追加の draw call なし)
  flash(p, color, size = 1.5, life = 0.22) {
    this.spawn(p.x, (p.y !== undefined ? p.y : 0.5) + 0.1, p.z, 0, 0, 0, color, life, {
      size: size * 0.5, sizeEnd: size * 1.7, alpha: 1, drag: 0.8,
    });
  }

  // 敵が霧になって消える (回 13): 大きくてゆっくり上へほどけるやわらかな粒
  // opts: { speed, size, sizeEnd, alpha, life, rise }
  mist(p, color, n, opts = {}) {
    const speed = opts.speed !== undefined ? opts.speed : 1.3;
    const size = opts.size !== undefined ? opts.size : 0.8;
    const sizeEnd = opts.sizeEnd !== undefined ? opts.sizeEnd : size * 2.1;
    const alpha = opts.alpha !== undefined ? opts.alpha : 0.38;
    const life = opts.life !== undefined ? opts.life : 1.1;
    const rise = opts.rise !== undefined ? opts.rise : 0.7;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random());
      this.spawn(
        p.x + (Math.random() - 0.5) * 0.7,
        (p.y !== undefined ? p.y : 0) + 0.4 + Math.random() * 0.7,
        p.z + (Math.random() - 0.5) * 0.7,
        Math.cos(a) * s, rise * (0.4 + Math.random()), Math.sin(a) * s,
        color, life * (0.6 + Math.random() * 0.8),
        {
          size: size * (0.7 + Math.random() * 0.6),
          sizeEnd: sizeEnd * (0.7 + Math.random() * 0.6),
          alpha, drag: 0.93,
        });
    }
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -999;
        this.siz[i] = 0;
        this.alp[i] = 0;
        continue;
      }
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3] *= this.drag[i];
      this.vel[i * 3 + 2] *= this.drag[i];
      const k = this.life[i] / this.maxLife[i];   // 1 → 0
      this.siz[i] = this.szB[i] + (this.szA[i] - this.szB[i]) * k;
      this.alp[i] = this.alA[i] * k;              // しだいに消える (前は突然消えた)
    }
    const at = this.points.geometry.attributes;
    at.position.needsUpdate = true;
    at.aColor.needsUpdate = true;
    at.aSize.needsUpdate = true;
    at.aAlpha.needsUpdate = true;
  }
}