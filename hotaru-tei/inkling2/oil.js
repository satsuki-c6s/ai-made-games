import * as THREE from 'three';
import { glowTexture } from './textures.js';

let glowTex = null;

// 灯油の滴 (オリジナル): 倒した敵が落とす琥珀色の滴
// 舟に吸い寄せられる・集めると弾が強くなる (3 段階)
export class OilDrop {
  constructor(scene, x, z) {
    this.group = new THREE.Group();
    this.group.position.set(x, 0.55, z);

    if (!glowTex) glowTex = glowTexture();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffb84d, emissive: 0xffa63d, emissiveIntensity: 2.8,
      roughness: 0.25, metalness: 0.1
    });
    this.drop = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mat);
    this.drop.scale.set(1, 1.35, 1);
    this.group.add(this.drop);
    this.tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 10), mat);
    this.tip.position.y = 0.36;
    this.group.add(this.tip);

    // 柔らかい光の粒 (ブルームで光る)
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffb84d, transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.glow.scale.set(2.1, 2.1, 1);
    this.group.add(this.glow);

    this.phase = Math.random() * Math.PI * 2;
    this.life = 14;
    this.alive = true;
    this.vx = (Math.random() - 0.5) * 2.2;
    this.vz = (Math.random() - 0.5) * 2.2;

    scene.add(this.group);
  }

  // dt: 経過秒・t: 累計時間・shipPos: 舟の位置
  update(dt, t, shipPos) {
    if (!this.alive) return;

    // 出現直後の散らばり (すぐに消える)
    this.group.position.x += this.vx * dt;
    this.group.position.z += this.vz * dt;
    const decay = Math.max(0, 1 - dt * 3);
    this.vx *= decay;
    this.vz *= decay;

    // 舟に吸い寄せられる (半径 11 以内・近づくほど強く)
    const dx = shipPos.x - this.group.position.x;
    const dz = shipPos.z - this.group.position.z;
    const d = Math.hypot(dx, dz);
    const MAGNET = 11;
    if (d < MAGNET && d > 0.001) {
      const pull = (1 - d / MAGNET) * 18 + 4;
      this.group.position.x += (dx / d) * pull * dt;
      this.group.position.z += (dz / d) * pull * dt;
    }

    // 揺らぎ (浮かぶ・ゆらゆら回る)
    this.group.position.y = 0.55 + Math.sin(t * 3.2 + this.phase) * 0.12;
    this.group.rotation.y = t * 2 + this.phase;
    this.glow.material.opacity = 0.55 + Math.sin(t * 5 + this.phase) * 0.2;

    // 寿命 (あと少しで消える)
    this.life -= dt;
    if (this.life <= 0) { this.alive = false; return; }
    if (this.life < 1.2) {
      const k = this.life / 1.2;
      this.glow.material.opacity *= k;
      this.drop.material.emissiveIntensity = 2.8 * k;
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

// 灯油の滴の数から弾の段階を決める (1〜3 段階)
export function powerFromOil(oil) {
  return 1 + (oil >= 5 ? 1 : 0) + (oil >= 12 ? 1 : 0);
}
