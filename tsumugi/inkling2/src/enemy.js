// Enemy: 糸くずの毛玉 (fuzz ball of thread) — rolls toward the player
import * as THREE from 'three';
import { makeFuzzTexture } from './textures.js';

export class FuzzBall {
  constructor(scene, x, platform) {
    this.group = new THREE.Group();
    scene.add(this.group);

    this.radius = 0.62;
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(this.radius, 20, 16),
      new THREE.MeshStandardMaterial({ map: makeFuzzTexture(), roughness: 0.95, metalness: 0.02 })
    );
    body.castShadow = true;
    this.group.add(body);

    // gold thread strands sticking out
    const strandMat = new THREE.MeshStandardMaterial({ color: 0xE8C25A, roughness: 0.5, metalness: 0.5 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4), strandMat);
      strand.position.set(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0);
      strand.rotation.z = a + Math.PI / 2;
      this.group.add(strand);
    }

    this.platform = platform;
    this.pos = { x, y: 0.62, z: 0 };
    this.vx = 0;
    this.alive = true;
    this.speed = 8.0;
    this.patrolDir = 1;
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
  }

  update(dt, playerPos) {
    if (!this.alive) return;
    const dx = playerPos.x - this.pos.x;
    const dist = Math.abs(dx);

    if (dist < 11 && playerPos.y < 4) {
      // roll toward player
      this.vx = Math.sign(dx) * this.speed;
    } else {
      // patrol
      this.vx = this.patrolDir * this.speed * 0.6;
      if (this.pos.x > this.platform.x + this.platform.w - 0.8) this.patrolDir = -1;
      if (this.pos.x < this.platform.x + 0.8) this.patrolDir = 1;
    }

    this.pos.x += this.vx * dt;
    // keep on platform
    this.pos.x = Math.max(this.platform.x + 0.6, Math.min(this.platform.x + this.platform.w - 0.6, this.pos.x));

    // roll rotation
    this.group.rotation.z -= (this.vx * dt) / this.radius;

    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
  }

  hitByWhip(box) {
    if (!this.alive) return false;
    const r = this.radius;
    if (this.pos.x + r < box.x0 || this.pos.x - r > box.x1) return false;
    if (this.pos.y + r < box.y0 || this.pos.y - r > box.y1) return false;
    this.alive = false;
    this.group.visible = false;
    return true;
  }

  touchesPlayer(playerPos, playerRadius) {
    if (!this.alive) return false;
    const dx = this.pos.x - playerPos.x;
    const dy = (this.pos.y - 0.1) - (playerPos.y + 0.9);
    const d = Math.sqrt(dx * dx + dy * dy);
    return d < this.radius + playerRadius;
  }

  destroy() {
    this.group.parent?.remove(this.group);
  }
}
