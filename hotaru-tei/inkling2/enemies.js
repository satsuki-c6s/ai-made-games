import * as THREE from 'three';
import { glowTexture } from './textures.js';

let glowTex = null;
let spiralTex = null;

// 渦の巻き (平らな円盤に貼る渦巻き模様)
function spiralTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let a = 0; a < Math.PI * 6.5; a += 0.08) {
    const r = 3 + a * 2.3;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    if (a < 0.09) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 霧くらげ (オリジナル): 半透明の青白い霧の塊・波打つ裾・2 つの目
// 倒すと小さく分かれる (大きい方だけ)
export class FogGhost {
  constructor(scene, x, z, wave, small = false) {
    this.type = 'ghost';
    this.small = small;
    this.baseScale = small ? 0.55 : 1;
    this.baseY = small ? 0.72 : 1.15;
    this.group = new THREE.Group();
    this.group.position.set(x, this.baseY, z);
    this.group.scale.setScalar(this.baseScale);

    if (!glowTex) glowTex = glowTexture();

    // 体 (球を縦に少し伸ばす)
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0x9fd4e8, transparent: true, opacity: 0.78,
      emissive: 0x5fb6d8, emissiveIntensity: 0.6,
      roughness: 0.35, metalness: 0.05
    });
    this.body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 18, 14), this.bodyMat);
    this.body.scale.set(1, 1.18, 1);
    this.body.castShadow = true;
    this.group.add(this.body);

    // 波打つ裾 (霧に溶ける)
    const skirtGeo = new THREE.ConeGeometry(0.8, 1.25, 14, 3, true);
    const pos = skirtGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const wobble = Math.sin(ang * 5 + 1.3) * 0.16;
      pos.setY(i, vy + wobble);
    }
    skirtGeo.computeVertexNormals();
    this.skirt = new THREE.Mesh(skirtGeo, this.bodyMat);
    this.skirt.position.y = -0.85;
    this.group.add(this.skirt);

    // 目 (濃い紺)
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0a1a26 });
    this.eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
    this.eyeL.position.set(-0.3, 0.18, 0.72);
    this.eyeL.scale.set(1, 1.35, 0.5);
    this.eyeR = this.eyeL.clone();
    this.eyeR.position.x = 0.3;
    this.group.add(this.eyeL, this.eyeR);

    // 柔らかい光の粒
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x9fd4e8, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.glow.scale.set(3.4, 3.4, 1);
    this.glow.position.y = 0.1;
    this.group.add(this.glow);

    this.hp = 1;
    this.speed = small ? 2.7 : 2.0 + wave * 0.18;
    this.phase = Math.random() * Math.PI * 2;
    this.spawnT = 0;
    this.alive = true;
    this.knockX = 0;
    this.knockZ = 0;
    this.hitRadius = small ? 0.95 : 1.25;
    this.contactRadius = small ? 1.35 : 1.75;
    this.pendingShots = [];

    scene.add(this.group);
  }

  update(t, dt, target, islands) {
    if (!this.alive) return;
    this.spawnT += dt;

    // 船に寄ってくる
    const dx = target.x - this.group.position.x;
    const dz = target.z - this.group.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const nx = dx / d, nz = dz / d;
    // 横方向のゆらぎ
    const perpX = -nz, perpZ = nx;
    const wobble = Math.sin(t * 2.1 + this.phase) * 0.55;
    this.group.position.x += (nx * this.speed + perpX * wobble) * dt;
    this.group.position.z += (nz * this.speed + perpZ * wobble) * dt;

    // 押し返され (灯りの輪)
    if (this.knockX !== 0 || this.knockZ !== 0) {
      this.group.position.x += this.knockX * dt;
      this.group.position.z += this.knockZ * dt;
      const decay = Math.max(0, 1 - dt * 3.4);
      this.knockX *= decay;
      this.knockZ *= decay;
      if (Math.abs(this.knockX) < 0.05) this.knockX = 0;
      if (Math.abs(this.knockZ) < 0.05) this.knockZ = 0;
    }

    // 島の岸に入り込まない (押し返された時)
    if (islands) {
      for (const isl of islands) {
        const ix = this.group.position.x - isl.x;
        const iz = this.group.position.z - isl.z;
        const id = Math.hypot(ix, iz);
        const minD = isl.r + 0.7;
        if (id < minD && id > 0.001) {
          this.group.position.x = isl.x + (ix / id) * minD;
          this.group.position.z = isl.z + (iz / id) * minD;
        }
      }
    }

    // 揺らぎ
    this.group.position.y = this.baseY + Math.sin(t * 1.9 + this.phase) * 0.24;
    const pulse = 1 + Math.sin(t * 3.1 + this.phase) * 0.09;
    this.body.scale.set(pulse, 1.18 * pulse, pulse);
    this.skirt.rotation.z = Math.sin(t * 2.3 + this.phase) * 0.14;
    this.skirt.rotation.x = Math.cos(t * 1.7 + this.phase) * 0.1;
    this.glow.material.opacity = 0.42 + Math.sin(t * 2.6 + this.phase) * 0.12;

    // 船の方を向く
    this.group.rotation.y = Math.atan2(dx, dz);

    // 出現のフェードイン
    if (this.spawnT < 0.6) {
      const k = this.spawnT / 0.6;
      this.group.scale.setScalar(this.baseScale * (0.3 + 0.7 * k));
      this.bodyMat.opacity = 0.78 * k;
    }
  }

  dispose(scene) {
    scene.remove(this.group);
    this.body.geometry.dispose();
    this.skirt.geometry.dispose();
    this.eyeL.geometry.dispose();
    this.bodyMat.dispose();
    this.glow.material.dispose();
  }
}

// 錆びた浮標の砲台 (オリジナル): 動かず輪の形に弾を撒く
export class BuoyCannon {
  constructor(scene, x, z, wave) {
    this.type = 'buoy';
    this.wave = wave;
    this.group = new THREE.Group();
    this.group.position.set(x, 0.85, z);

    if (!glowTex) glowTex = glowTexture();

    const rustMat = new THREE.MeshStandardMaterial({
      color: 0x8a5a3a, roughness: 0.75, metalness: 0.35,
      emissive: 0x2a1408, emissiveIntensity: 0.4
    });
    const darkMetal = new THREE.MeshStandardMaterial({
      color: 0x3a3f4a, roughness: 0.5, metalness: 0.7
    });

    // 浮標の本体 (錆びた円柱)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.3, 0.85, 14), rustMat);
    base.position.y = 0;
    base.castShadow = true;
    this.group.add(base);

    // 縁の金属リング
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.14, 8, 20), darkMetal);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.42;
    this.group.add(collar);

    // 砲身 (狙う向きに回る)
    this.cannon = new THREE.Group();
    this.cannon.position.y = 0.55;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.7, 10), darkMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, 0.75);
    barrel.castShadow = true;
    this.cannon.add(barrel);
    const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 6, 12), darkMetal);
    muzzle.position.set(0, 0, 1.55);
    this.cannon.add(muzzle);
    this.group.add(this.cannon);

    // 灯り (上の小さな琥珀色のランプ)
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffb84d, emissive: 0xffa63d, emissiveIntensity: 2.2, roughness: 0.4
    });
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.55, 6), darkMetal);
    lampPost.position.set(0, 0.75, -0.55);
    this.group.add(lampPost);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), lampMat);
    lamp.position.set(0, 1.1, -0.55);
    this.group.add(lamp);
    this.lampMat = lampMat;

    // 柔らかい光の粒
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xff8a5a, transparent: true, opacity: 0.4,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.glow.scale.set(3.2, 3.2, 1);
    this.glow.position.y = 0.4;
    this.group.add(this.glow);

    this.hp = 3;
    this.speed = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.spawnT = 0;
    this.alive = true;
    this.knockX = 0;
    this.knockZ = 0;
    this.hitRadius = 1.6;
    this.contactRadius = 1.9;
    this.fireTimer = 1.4 + Math.random() * 1.2;
    this.fireInterval = Math.max(1.7, 2.5 - wave * 0.08);
    this.ringOffset = Math.random() * Math.PI * 2;
    this.pendingShots = [];

    scene.add(this.group);
  }

  update(t, dt, target, islands) {
    if (!this.alive) return;
    this.spawnT += dt;

    // 水に揺れる
    this.group.position.y = 0.85 + Math.sin(t * 1.6 + this.phase) * 0.18;
    this.group.rotation.z = Math.sin(t * 1.3 + this.phase) * 0.06;
    this.group.rotation.x = Math.cos(t * 1.1 + this.phase) * 0.05;

    // 砲身を船に向ける
    const dx = target.x - this.group.position.x;
    const dz = target.z - this.group.position.z;
    this.cannon.rotation.y = Math.atan2(dx, dz);

    // ランプの明滅
    this.lampMat.emissiveIntensity = 1.8 + Math.sin(t * 4.2 + this.phase) * 0.7;
    this.glow.material.opacity = 0.32 + Math.sin(t * 2.4 + this.phase) * 0.1;

    // 輪の形に弾を撒く
    this.fireTimer -= dt;
    if (this.fireTimer <= 0 && this.spawnT > 1.2) {
      this.fireTimer = this.fireInterval;
      const count = 10;
      const speed = 6.5 + this.wave * 0.25;
      for (let i = 0; i < count; i++) {
        const a = this.ringOffset + (i / count) * Math.PI * 2;
        this.pendingShots.push({
          x: this.group.position.x, z: this.group.position.z,
          angle: a, speed, life: 5.5,
          radius: 0.3, color: 0xff5a4d, size: 1.0
        });
      }
      this.ringOffset += 0.35;
    }
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material.dispose();
      }
    });
  }
}

// 影ウミツバメ (オリジナル): 列で横切る
export class Seabird {
  constructor(scene, x, z, dirX, dirZ, wave) {
    this.type = 'bird';
    this.group = new THREE.Group();
    this.group.position.set(x, 2.6, z);

    if (!glowTex) glowTex = glowTexture();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1a2438, roughness: 0.6, metalness: 0.3,
      emissive: 0x0a1020, emissiveIntensity: 0.5
    });
    this.body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bodyMat);
    this.body.scale.set(0.9, 0.65, 1.7);
    this.body.castShadow = true;
    this.group.add(this.body);

    // 翼
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x141c2e, roughness: 0.7, metalness: 0.2, side: THREE.DoubleSide
    });
    this.wingL = new THREE.Group();
    this.wingL.position.set(-0.3, 0.05, 0);
    const wingMeshL = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.75), wingMat);
    wingMeshL.rotation.x = -Math.PI / 2;
    wingMeshL.position.x = -0.85;
    this.wingL.add(wingMeshL);
    this.group.add(this.wingL);

    this.wingR = new THREE.Group();
    this.wingR.position.set(0.3, 0.05, 0);
    const wingMeshR = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.75), wingMat);
    wingMeshR.rotation.x = -Math.PI / 2;
    wingMeshR.position.x = 0.85;
    this.wingR.add(wingMeshR);
    this.group.add(this.wingR);

    // 小さな光の粒
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x8a7aff, transparent: true, opacity: 0.35,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.glow.scale.set(2.2, 2.2, 1);
    this.group.add(this.glow);

    this.hp = 1;
    this.speed = 8.5 + wave * 0.35;
    this.dirX = dirX;
    this.dirZ = dirZ;
    this.phase = Math.random() * Math.PI * 2;
    this.spawnT = 0;
    this.alive = true;
    this.knockX = 0;
    this.knockZ = 0;
    this.hitRadius = 0.95;
    this.contactRadius = 1.35;
    this.shootTimer = 1.2 + Math.random() * 1.6;
    this.pendingShots = [];

    scene.add(this.group);
  }

  update(t, dt, target, islands) {
    if (!this.alive) return;
    this.spawnT += dt;

    // 列で横切る
    this.group.position.x += this.dirX * this.speed * dt;
    this.group.position.z += this.dirZ * this.speed * dt;
    this.group.position.y = 2.6 + Math.sin(t * 3.1 + this.phase) * 0.35;

    // 向き (進む向きへ)
    this.group.rotation.y = Math.atan2(this.dirX, this.dirZ);

    // 翼を羽ばたかせる
    const flap = Math.sin(t * 11 + this.phase) * 0.55;
    this.wingL.rotation.z = -flap;
    this.wingR.rotation.z = flap;

    // 範囲を外れたら消える (倒していなくても)
    const d = Math.hypot(this.group.position.x, this.group.position.z);
    if (d > 64) { this.alive = false; return; }

    // 船に向かって弾を撃つ
    this.shootTimer -= dt;
    if (this.shootTimer <= 0 && this.spawnT > 0.8) {
      this.shootTimer = 1.7 + Math.random() * 0.8;
      const dx = target.x - this.group.position.x;
      const dz = target.z - this.group.position.z;
      const a = Math.atan2(dx, dz);
      this.pendingShots.push({
        x: this.group.position.x, z: this.group.position.z,
        angle: a, speed: 15, life: 3.5,
        radius: 0.24, color: 0xb48aff, size: 0.9
      });
    }
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material.dispose();
      }
    });
  }
}

// 渦殻 (オリジナル): 水の渦をまとって突っ込む
export class VortexShell {
  constructor(scene, x, z, wave) {
    this.type = 'vortex';
    this.group = new THREE.Group();
    this.group.position.set(x, 1.0, z);

    if (!glowTex) glowTex = glowTexture();
    if (!spiralTex) spiralTex = spiralTexture();

    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xe8b8a0, roughness: 0.45, metalness: 0.15,
      emissive: 0x5a2a1a, emissiveIntensity: 0.5
    });
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), shellMat);
    this.shell.scale.set(1, 0.62, 1.35);
    this.shell.castShadow = true;
    this.group.add(this.shell);

    // 渦のリング (弧つきで回転が見える)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x6ee7d8, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.13, 8, 36, Math.PI * 1.5), ringMat);
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = -0.35;
    this.group.add(this.ring);

    // 渦の渦巻き (平らな円盤)
    const discMat = new THREE.MeshBasicMaterial({
      map: spiralTex, color: 0x6ee7d8, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1.35, 28), discMat);
    this.disc.rotation.x = -Math.PI / 2;
    this.disc.position.y = -0.32;
    this.group.add(this.disc);

    // 光の粒
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x6ee7d8, transparent: true, opacity: 0.45,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.glow.scale.set(3.6, 3.6, 1);
    this.group.add(this.glow);

    this.hp = 2;
    this.speed = 3.3 + wave * 0.18;
    this.phase = Math.random() * Math.PI * 2;
    this.spawnT = 0;
    this.alive = true;
    this.knockX = 0;
    this.knockZ = 0;
    this.hitRadius = 1.35;
    this.contactRadius = 1.7;
    this.spreadTimer = 2.2 + Math.random() * 1.4;
    this.pendingShots = [];

    scene.add(this.group);
  }

  update(t, dt, target, islands) {
    if (!this.alive) return;
    this.spawnT += dt;

    // 船に寄ってくる (渦をまとって)
    const dx = target.x - this.group.position.x;
    const dz = target.z - this.group.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const nx = dx / d, nz = dz / d;
    const perpX = -nz, perpZ = nx;
    const wobble = Math.sin(t * 2.8 + this.phase) * 2.3;
    this.group.position.x += (nx * this.speed + perpX * wobble) * dt;
    this.group.position.z += (nz * this.speed + perpZ * wobble) * dt;

    // 押し返され (灯りの輪)
    if (this.knockX !== 0 || this.knockZ !== 0) {
      this.group.position.x += this.knockX * dt;
      this.group.position.z += this.knockZ * dt;
      const decay = Math.max(0, 1 - dt * 3.4);
      this.knockX *= decay;
      this.knockZ *= decay;
      if (Math.abs(this.knockX) < 0.05) this.knockX = 0;
      if (Math.abs(this.knockZ) < 0.05) this.knockZ = 0;
    }

    // 島の岸に入り込まない
    if (islands) {
      for (const isl of islands) {
        const ix = this.group.position.x - isl.x;
        const iz = this.group.position.z - isl.z;
        const id = Math.hypot(ix, iz);
        const minD = isl.r + 0.7;
        if (id < minD && id > 0.001) {
          this.group.position.x = isl.x + (ix / id) * minD;
          this.group.position.z = isl.z + (iz / id) * minD;
        }
      }
    }

    // 揺らぎ
    this.group.position.y = 1.0 + Math.sin(t * 2.2 + this.phase) * 0.22;
    this.ring.rotation.z = t * 2.4 + this.phase;
    this.disc.rotation.z = -t * 3.2 + this.phase;
    this.shell.rotation.y = Math.atan2(dx, dz);
    this.glow.material.opacity = 0.38 + Math.sin(t * 3.1 + this.phase) * 0.12;

    // 船の近くで 3 方向に弾を撒く
    this.spreadTimer -= dt;
    if (this.spreadTimer <= 0 && d < 14 && this.spawnT > 1.0) {
      this.spreadTimer = 2.6;
      const base = Math.atan2(dx, dz);
      for (const off of [-0.38, 0, 0.38]) {
        this.pendingShots.push({
          x: this.group.position.x, z: this.group.position.z,
          angle: base + off, speed: 9, life: 4.5,
          radius: 0.3, color: 0x6ee7d8, size: 1.0
        });
      }
    }
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material.dispose();
      }
    });
  }
}
