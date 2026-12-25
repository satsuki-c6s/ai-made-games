// はぐれ杼 (stray shuttle) — a flying 機織りの道具 that hovers and fires thread bolts.
// Bullet: a glowing thread bolt that travels toward the player.
import * as THREE from 'three';
import { makeGlowTexture } from './textures.js';

export class Bullet {
  constructor(scene, x, y, vx, vy) {
    this.scene = scene;
    this.pos = { x, y };
    this.vel = { x: vx, y: vy };
    this.life = 5;
    this.alive = true;
    this.radius = 0.32;

    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.16),
      new THREE.MeshBasicMaterial({
        map: makeGlowTexture(), color: 0xF2E8D8, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })
    );
    this.mesh.position.set(x, y, 0.35);
    this.mesh.rotation.z = Math.atan2(vy, vx);
    scene.add(this.mesh);

    this.core = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xE8C25A, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    this.core.position.set(0, 0, 0.01);
    this.mesh.add(this.core);
  }

  update(dt) {
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.life -= dt;
    if (this.life <= 0 || this.pos.x < -25 || this.pos.x > 110 || this.pos.y < -12 || this.pos.y > 30) {
      this.alive = false;
    }
    this.mesh.position.set(this.pos.x, this.pos.y, 0.35);
  }

  hitsPlayer(playerPos) {
    if (!this.alive) return false;
    const dx = this.pos.x - playerPos.x;
    const dy = this.pos.y - (playerPos.y + 1.0);
    return Math.sqrt(dx * dx + dy * dy) < this.radius + 0.45;
  }

  destroy() {
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    if (this.core) {
      this.core.geometry.dispose();
      this.core.material.dispose();
    }
  }
}

export class Shuttle {
  constructor(scene, x, platform) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    // body: flattened ellipsoid (shuttle / boat shape)
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x33506E, roughness: 0.65, metalness: 0.2 })
    );
    body.scale.set(1.6, 0.55, 0.45);
    body.castShadow = true;
    this.group.add(body);

    // gold thread band around the waist
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.05, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xE8C25A, roughness: 0.4, metalness: 0.6, emissive: 0xE8C25A, emissiveIntensity: 0.3 })
    );
    band.rotation.y = Math.PI / 2;
    this.group.add(band);

    // nose ring
    const tip = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.045, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xE8C25A, roughness: 0.35, metalness: 0.7 })
    );
    tip.position.set(0.85, 0, 0);
    tip.rotation.y = Math.PI / 2;
    this.group.add(tip);

    // soft gold glow
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({
        map: makeGlowTexture(), color: 0xE8C25A, transparent: true, opacity: 0.32,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.group.add(glow);

    this.platform = platform;
    this.pos = { x, y: 2.2, z: 0 };
    this.alive = true;
    this.speed = 1.1;
    this.fireTimer = 2.5;
    this.time = 0;
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
  }

  // returns a Bullet when it fires, otherwise null
  update(dt, playerPos) {
    if (!this.alive) return null;
    this.time += dt;

    // drift toward the player (clamped to the platform)
    const dx = playerPos.x - this.pos.x;
    const target = Math.sign(dx) * this.speed;
    this.pos.x += target * dt;
    this.pos.x = Math.max(this.platform.x + 1.2, Math.min(this.platform.x + this.platform.w - 1.2, this.pos.x));

    // hover bob + gentle tilt
    this.pos.y = 2.2 + Math.sin(this.time * 2.2) * 0.22;
    this.group.rotation.z = Math.sin(this.time * 1.7) * 0.12 + (dx > 0 ? -0.06 : 0.06);
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);

    // fire a thread bolt at the player (only when in range)
    this.fireTimer -= dt;
    if (this.fireTimer <= 0 && Math.abs(playerPos.x - this.pos.x) < 14) {
      this.fireTimer = 2.4;
      const tx = playerPos.x, ty = playerPos.y + 1.0;
      const dx2 = tx - this.pos.x, dy2 = ty - this.pos.y;
      const dist = Math.sqrt(dx2 * dx2 + dy2 * dy2) || 1;
      const speed = 7.5;
      return new Bullet(this.scene, this.pos.x, this.pos.y, (dx2 / dist) * speed, (dy2 / dist) * speed);
    }
    return null;
  }

  hitByWhip(box) {
    if (!this.alive) return false;
    const r = 0.62;
    if (this.pos.x + r < box.x0 || this.pos.x - r > box.x1) return false;
    if (this.pos.y + r < box.y0 || this.pos.y - r > box.y1) return false;
    this.alive = false;
    this.group.visible = false;
    return true;
  }

  touchesPlayer(playerPos, playerRadius) {
    if (!this.alive) return false;
    const dx = this.pos.x - playerPos.x;
    const dy = this.pos.y - (playerPos.y + 1.0);
    const d = Math.sqrt(dx * dx + dy * dy);
    return d < 0.55 + playerRadius;
  }

  destroy() {
    this.group.parent?.remove(this.group);
  }
}
