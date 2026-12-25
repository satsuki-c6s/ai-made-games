// Stage 1 (村の坂道) — checkpoint thread wheels, goal gate, gold spools
import * as THREE from 'three';
import { makeGlowTexture } from './textures.js';
import { enableBloomLayer } from './bloom.js';

const GOLD = 0xE8C25A;
const BROWN = 0x6B4A2F;
const WOOD_DARK = 0x5A3D26;

// --- 灯りのともる糸車 (lit thread wheel checkpoint) ---
export class Checkpoint {
  constructor(scene, x) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.pos = { x, y: 0 };
    this.activated = false;
    this.glow = null;
    this.light = null;
    this.glowMesh = null;

    // wooden stand
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 1.7, 0.28),
      new THREE.MeshStandardMaterial({ color: BROWN, roughness: 0.85, metalness: 0.05 })
    );
    stand.position.set(0, 0.85, 0);
    stand.castShadow = true;
    this.group.add(stand);

    // base
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.28, 0.8),
      new THREE.MeshStandardMaterial({ color: WOOD_DARK, roughness: 0.9, metalness: 0.02 })
    );
    base.position.set(0, 0.14, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    this.group.add(base);

    // thread wheel (gold)
    const wheelMat = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.7, emissive: GOLD, emissiveIntensity: 0.15 });
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.3, 28), wheelMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0, 1.95, 0);
    wheel.castShadow = true;
    enableBloomLayer(wheel);
    this.group.add(wheel);
    this.wheel = wheel;

    // spokes
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.45, 0.07), wheelMat);
      spoke.position.set(0, 1.95, 0.18);
      spoke.rotation.z = (i / 6) * Math.PI;
      enableBloomLayer(spoke);
      this.group.add(spoke);
    }

    // spool in the center
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.0, 16), wheelMat);
    spool.rotation.x = Math.PI / 2;
    spool.position.set(0, 1.95, 0.32);
    enableBloomLayer(spool);
    this.group.add(spool);

    // glow (off until activated)
    this.glowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 4.2),
      new THREE.MeshBasicMaterial({
        map: makeGlowTexture(), color: GOLD, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.glowMesh.position.set(0, 1.95, 0.1);
    enableBloomLayer(this.glowMesh);
    this.group.add(this.glowMesh);

    // point light (off until activated)
    this.light = new THREE.PointLight(GOLD, 0, 9, 2);
    this.light.position.set(0, 2.0, 0.6);
    this.group.add(this.light);

    this.group.position.set(this.pos.x, this.pos.y, 0);
  }

  update(dt, playerPos) {
    // spin the wheel slowly
    if (this.wheel) this.wheel.rotation.z += dt * 0.6;

    if (!this.activated && Math.abs(playerPos.x - this.pos.x) < 1.6 && playerPos.y < 2.2) {
      this.activate();
      return true;
    }
    if (this.activated) {
      // gentle glow pulse
      const pulse = 0.7 + Math.sin(performance.now() * 0.004) * 0.15;
      this.glowMesh.material.opacity += (pulse - this.glowMesh.material.opacity) * Math.min(1, dt * 4);
      this.light.intensity += (2.4 - this.light.intensity) * Math.min(1, dt * 4);
    }
    return false;
  }

  activate() {
    this.activated = true;
    this.glowMesh.material.opacity = 0.85;
    this.light.intensity = 2.4;
  }

  reset() {
    this.activated = false;
    this.glowMesh.material.opacity = 0;
    this.light.intensity = 0;
  }

  destroy() {
    this.group.parent?.remove(this.group);
  }
}

// --- ゴール (goal gate) ---
export class Goal {
  constructor(scene, x) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.pos = { x, y: 0 };
    this.reached = false;

    const goldMat = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.7, emissive: GOLD, emissiveIntensity: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2A2438, roughness: 0.8, metalness: 0.2 });

    // two pillars
    for (const px of [-1.4, 1.4]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.4, 0.5), goldMat);
      pillar.position.set(px, 1.7, 0);
      pillar.castShadow = true;
      this.group.add(pillar);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.7), darkMat);
      cap.position.set(px, 3.55, 0);
      this.group.add(cap);
    }

    // top thread wheel
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.28, 28), goldMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0, 4.1, 0);
    wheel.castShadow = true;
    enableBloomLayer(wheel);
    this.group.add(wheel);
    this.wheel = wheel;

    // spokes on the goal wheel
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.7, 0.08), goldMat);
      spoke.position.set(0, 4.1, 0.16);
      spoke.rotation.z = (i / 6) * Math.PI;
      enableBloomLayer(spoke);
      this.group.add(spoke);
    }

    // glow (always on, subtle)
    this.glowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 5.5),
      new THREE.MeshBasicMaterial({
        map: makeGlowTexture(), color: GOLD, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.glowMesh.position.set(0, 2.6, 0.1);
    enableBloomLayer(this.glowMesh);
    this.group.add(this.glowMesh);

    // point light
    this.light = new THREE.PointLight(GOLD, 1.6, 12, 2);
    this.light.position.set(0, 3.0, 0.8);
    this.group.add(this.light);

    this.group.position.set(this.pos.x, this.pos.y, 0);
  }

  update(dt, playerPos) {
    if (this.wheel) this.wheel.rotation.z += dt * 0.4;
    if (this.reached) return false;
    if (Math.abs(playerPos.x - this.pos.x) < 1.6 && playerPos.y < 2.5) {
      this.reached = true;
      return true;
    }
    return false;
  }

  reset() {
    this.reached = false;
  }

  destroy() {
    this.group.parent?.remove(this.group);
  }
}

// --- 金の糸巻き (gold spool) ---
export class Spool {
  constructor(scene, x, y = 1.3) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.pos = { x, y };
    this.collected = false;

    const goldMat = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.3, metalness: 0.75, emissive: GOLD, emissiveIntensity: 0.3 });
    // spool body (two discs + middle)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.55, 16), goldMat);
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;
    enableBloomLayer(body);
    this.group.add(body);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16), goldMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, 0, 0.3);
    enableBloomLayer(disc);
    this.group.add(disc);
    const disc2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16), goldMat);
    disc2.rotation.x = Math.PI / 2;
    disc2.position.set(0, 0, -0.3);
    enableBloomLayer(disc2);
    this.group.add(disc2);

    // glow
    this.glowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({
        map: makeGlowTexture(), color: GOLD, transparent: true, opacity: 0.7,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    enableBloomLayer(this.glowMesh);
    this.group.add(this.glowMesh);

    this.group.position.set(this.pos.x, this.pos.y, 0);
  }

  update(dt, playerPos) {
    if (this.collected) return false;
    // spin + bob
    this.group.rotation.y += dt * 2.2;
    this.group.position.y = this.pos.y + Math.sin(performance.now() * 0.003 + this.pos.x) * 0.18;
    this.glowMesh.material.opacity = 0.55 + Math.sin(performance.now() * 0.005 + this.pos.x) * 0.2;

    // touch check
    const dx = playerPos.x - this.pos.x;
    const dy = (playerPos.y + 1.0) - this.pos.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1.1) {
      this.collected = true;
      this.group.visible = false;
      return true;
    }
    return false;
  }

  reset() {
    this.collected = false;
    this.group.visible = true;
  }

  destroy() {
    this.group.parent?.remove(this.group);
  }
}
