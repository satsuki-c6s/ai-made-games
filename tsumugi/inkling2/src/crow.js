// 風見の鴉の人形 (weathervane crow doll) — circles in the air, then dives at the player.
// Only hittable during the dive (armored while circling). Danger: the dive attack.
import * as THREE from 'three';

const VIOLET = 0x453A5E;
const DARK = 0x2E2640;
const GOLD = 0xE8C25A;

export class Crow {
  constructor(scene, x, platform) {
    this.group = new THREE.Group();
    scene.add(this.group);

    // body: elongated dark crow
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 16, 12),
      new THREE.MeshStandardMaterial({ color: VIOLET, roughness: 0.85, metalness: 0.1 })
    );
    body.scale.set(1.4, 0.8, 0.7);
    body.castShadow = true;
    this.group.add(body);

    // head
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 10),
      new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.85 })
    );
    head.position.set(0.45, 0.15, 0);
    this.group.add(head);

    // gold beak
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.35, 8),
      new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.4, metalness: 0.6 })
    );
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.72, 0.12, 0);
    this.group.add(beak);

    // gold weathervane tail (feather)
    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.7, 6),
      new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.4, metalness: 0.6 })
    );
    tail.rotation.z = Math.PI / 2;
    tail.position.set(-0.75, 0.05, 0);
    this.group.add(tail);

    // wings
    const wingMat = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.9, side: THREE.DoubleSide });
    this.wingL = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), wingMat);
    this.wingL.position.set(-0.1, 0.1, 0.15);
    this.group.add(this.wingL);
    this.wingR = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), wingMat);
    this.wingR.position.set(-0.1, 0.1, -0.15);
    this.group.add(this.wingR);

    // weathervane rod (thin gold line through the body)
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.6, 5),
      new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.7 })
    );
    rod.rotation.z = Math.PI / 2;
    this.group.add(rod);

    this.platform = platform;
    this.anchor = { x, y: 4.5 };
    this.pos = { x, y: 4.5, z: 0 };
    this.alive = true;
    this.state = 'circle'; // 'circle' | 'warning' | 'dive' | 'return'
    this.time = 0;
    this.stateTime = 0;
    this.orbitAngle = Math.random() * Math.PI * 2;
    this.diveTarget = { x, y: 4.5 };
    this.diveVel = { x: 0, y: 0 };
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
  }

  update(dt, playerPos) {
    if (!this.alive) return null;
    this.time += dt;
    this.stateTime += dt;

    if (this.state === 'circle') {
      // orbit around the anchor
      const orbitRadius = 2.4;
      this.orbitAngle += dt * 1.6;
      this.pos.x = this.anchor.x + Math.cos(this.orbitAngle) * orbitRadius;
      this.pos.y = this.anchor.y + Math.sin(this.orbitAngle * 1.3) * 0.8;
      this.pos.x = Math.max(this.platform.x + 0.8, Math.min(this.platform.x + this.platform.w - 0.8, this.pos.x));
      // spin (armored while circling)
      this.group.rotation.z = Math.sin(this.time * 5) * 0.4;
      // flap wings
      this.wingL.rotation.x = Math.sin(this.time * 8) * 0.6;
      this.wingR.rotation.x = -Math.sin(this.time * 8) * 0.6;

      // start warning after a few seconds
      if (this.stateTime > 2.5) {
        this.state = 'warning';
        this.stateTime = 0;
      }
    } else if (this.state === 'warning') {
      // spin faster, flash (telegraph the dive)
      this.group.rotation.z = Math.sin(this.time * 18) * 0.7;
      this.wingL.rotation.x = Math.sin(this.time * 20) * 0.9;
      this.wingR.rotation.x = -Math.sin(this.time * 20) * 0.9;
      if (this.stateTime > 0.7) {
        // start dive
        this.state = 'dive';
        this.stateTime = 0;
        this.diveTarget = { x: playerPos.x, y: playerPos.y + 1.0 };
        const dx = this.diveTarget.x - this.pos.x;
        const dy = this.diveTarget.y - this.pos.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const speed = 11;
        this.diveVel = { x: (dx / dist) * speed, y: (dy / dist) * speed };
      }
    } else if (this.state === 'dive') {
      // dive toward the target
      this.pos.x += this.diveVel.x * dt;
      this.pos.y += this.diveVel.y * dt;
      // face the dive direction
      this.group.rotation.z = Math.atan2(this.diveVel.y, this.diveVel.x);
      this.wingL.rotation.x = Math.sin(this.time * 22) * 1.1;
      this.wingR.rotation.x = -Math.sin(this.time * 22) * 1.1;
      // check if reached the target or timed out
      const dx = this.diveTarget.x - this.pos.x;
      const dy = this.diveTarget.y - this.pos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 0.8 || this.stateTime > 2.0) {
        this.state = 'return';
        this.stateTime = 0;
      }
    } else if (this.state === 'return') {
      // fly back to the anchor
      const dx = this.anchor.x - this.pos.x;
      const dy = this.anchor.y - this.pos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const speed = 6;
      if (dist < 0.5 || this.stateTime > 3.0) {
        this.state = 'circle';
        this.stateTime = 0;
        this.orbitAngle = Math.atan2(this.pos.y - this.anchor.y, this.pos.x - this.anchor.x);
      } else {
        this.pos.x += (dx / dist) * speed * dt;
        this.pos.y += (dy / dist) * speed * dt;
        this.group.rotation.z = Math.atan2(dy, dx) * 0.5;
        this.wingL.rotation.x = Math.sin(this.time * 12) * 0.7;
        this.wingR.rotation.x = -Math.sin(this.time * 12) * 0.7;
      }
    }

    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    return null;
  }

  hitByWhip(box) {
    if (!this.alive) return false;
    if (this.state !== 'dive') return false; // only hittable during the dive
    const r = 0.55;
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
    return d < 0.5 + playerRadius;
  }

  destroy() {
    this.group.parent?.remove(this.group);
  }
}
