// からまり蜘蛛 (tangled spider) — descends from the ceiling on a thread.
// Only hittable once it's tangled (swaying at the bottom). Danger: comes from above.
import * as THREE from 'three';

const VIOLET = 0x453A5E;
const DARK = 0x2E2640;
const GOLD = 0xE8C25A;

export class Spider {
  constructor(scene, x, platform) {
    this.group = new THREE.Group();
    scene.add(this.group);

    // thread (extends from spider up to the ceiling)
    this.thread = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1, 5),
      new THREE.MeshBasicMaterial({ color: 0xF2E8D8, transparent: true, opacity: 0.85 })
    );
    this.group.add(this.thread);

    // body (flattened sphere)
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 16, 12),
      new THREE.MeshStandardMaterial({ color: VIOLET, roughness: 0.9, metalness: 0.05 })
    );
    body.scale.set(1, 0.85, 0.9);
    body.castShadow = true;
    this.group.add(body);

    // head (smaller, lower)
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 10),
      new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.85 })
    );
    head.position.set(0, -0.3, 0.1);
    this.group.add(head);

    // gold eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: GOLD });
    for (const ex of [-0.08, 0.08]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
      eye.position.set(ex, -0.28, 0.26);
      this.group.add(eye);
    }

    // gold thread strands wrapped around the body (tangled look)
    const strandMat = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.5, metalness: 0.4 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const strand = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 6, 16), strandMat);
      strand.rotation.set(a, a * 0.7, 0);
      this.group.add(strand);
    }

    // legs (8)
    this.legs = [];
    const legMat = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.85 });
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1;
      const idx = i % 4;
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.02, 0.55, 5),
        legMat
      );
      leg.geometry.translate(0, -0.275, 0);
      leg.position.set(side * 0.28, -0.05, (idx - 1.5) * 0.12);
      leg.rotation.z = side * (0.7 + idx * 0.15);
      this.group.add(leg);
      this.legs.push({ mesh: leg, side, idx });
    }

    this.platform = platform;
    this.pos = { x, y: 7.5, z: 0 };
    this.alive = true;
    this.tangled = false; // true once it reaches the bottom and sways
    this.falling = false;
    this.fallVy = 0;
    this.time = 0;
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
  }

  update(dt, playerPos) {
    if (this.falling) {
      // thread snapped — spider falls off screen
      this.fallVy -= 18 * dt;
      this.pos.y += this.fallVy * dt;
      this.group.rotation.z += dt * 6;
      this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
      if (this.pos.y < -10) {
        this.alive = false;
        this.group.visible = false;
      }
      return null;
    }

    if (!this.alive) return null;
    this.time += dt;

    // drift horizontally toward the player (clamped to platform)
    const dx = playerPos.x - this.pos.x;
    const target = Math.sign(dx) * 1.6;
    this.pos.x += target * dt;
    this.pos.x = Math.max(this.platform.x + 1.0, Math.min(this.platform.x + this.platform.w - 1.0, this.pos.x));

    if (!this.tangled) {
      // descend toward the player's height
      this.pos.y -= 1.5 * dt;
      if (this.pos.y <= 1.7) {
        this.pos.y = 1.7;
        this.tangled = true;
      }
    } else {
      // sway side to side
      const sway = Math.sin(this.time * 2.4) * 0.5;
      this.pos.x += sway * dt * 0.6;
      this.pos.x = Math.max(this.platform.x + 0.8, Math.min(this.platform.x + this.platform.w - 0.8, this.pos.x));
      this.group.rotation.z = Math.sin(this.time * 2.4) * 0.35;
    }

    // leg wiggle
    for (const leg of this.legs) {
      leg.mesh.rotation.z = leg.side * (0.7 + leg.idx * 0.15) + Math.sin(this.time * 6 + leg.idx) * 0.25;
    }

    // thread: from spider up to the ceiling (y=12)
    const topY = 12;
    const threadLen = Math.max(0.1, topY - this.pos.y);
    this.thread.scale.y = threadLen;
    this.thread.position.y = threadLen / 2;

    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    return null;
  }

  hitByWhip(box) {
    if (!this.alive || this.falling) return false;
    if (!this.tangled) return false; // only hittable once tangled (swaying at the bottom)
    const r = 0.5;
    if (this.pos.x + r < box.x0 || this.pos.x - r > box.x1) return false;
    if (this.pos.y + r < box.y0 || this.pos.y - r > box.y1) return false;
    this.alive = false;
    this.falling = true;
    this.fallVy = 0;
    this.thread.visible = false;
    this.group.visible = true; // keep visible while falling
    return true;
  }

  touchesPlayer(playerPos, playerRadius) {
    if (!this.alive || this.falling) return false;
    const dx = this.pos.x - playerPos.x;
    const dy = this.pos.y - (playerPos.y + 1.0);
    const d = Math.sqrt(dx * dx + dy * dy);
    return d < 0.45 + playerRadius;
  }

  destroy() {
    this.group.parent?.remove(this.group);
  }
}
