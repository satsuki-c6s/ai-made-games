import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { Atoll } from './atoll.js';

/**
 * 蛍火艇と霧の環礁 - Prototype 2 (I06)
 */

// --- Constants & Config ---
const COLORS = {
    MIDNIGHT: 0x000814,
    ATOLL: 0x0a4d4d,
    WOOD: 0x5d4037,
    AMBER: 0xffcc33,
    MIST: 0xe0fbfc
};

// --- Game State ---
const state = {
    phase: 'title', // 'title', 'play', 'waveClear', 'boss', 'gameOver', 'victory'
    wave: 1,
    waves: 8,
    hp: 5,
    maxHp: 5,
    score: 0,
    combo: 0,
    defeated: 0,
    enemiesAlive: 0,
    bossHp: 0,
    maxBossHp: 0,
    oil: 0,
    power: 1,
    bursts: 3,
    shotsFired: 0,
    playerPos: { x: 0, y: 0, z: 0 },
    enemiesToSpawn: 0
};

// --- Classes ---

class ParticleSystem {
    constructor(scene, maxParticles = 5000) {
        this.scene = scene;
        this.maxParticles = maxParticles;
        this.count = 0;
        this.particles = [];

        const geometry = new THREE.SphereGeometry(0.1, 4, 4);
        const material = new THREE.MeshBasicMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });

        this.mesh = new THREE.InstancedMesh(geometry, material, maxParticles);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(this.mesh);

        this.dummy = new THREE.Object3D();
    }

    emit(pos, vel, color, size, life, decay) {
        if (this.count >= this.maxParticles) return;
        this.particles.push({
            pos: pos.clone(),
            vel: vel.clone(),
            color: color.clone(),
            size: size,
            life: life,
            decay: decay
        });
        this.count++;
    }

    update(deltaTime) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= deltaTime * p.decay;
            if (p.life <= 0) {
                this.particles.splice(i, 1);
                this.count--;
                continue;
            }
            p.pos.add(p.vel.clone().multiplyScalar(deltaTime));
        }

        for (let i = 0; i < this.count; i++) {
            const p = this.particles[i];
            this.dummy.position.copy(p.pos);
            const s = p.size * p.life;
            this.dummy.scale.set(s, s, s);
            this.dummy.updateMatrix();
            this.mesh.setMatrixAt(i, this.dummy.matrix);
            this.mesh.setColorAt(i, p.color);
        }

        this.mesh.instanceMatrix.needsUpdate = true;
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
        this.mesh.count = this.count;
    }
}

class Bullet {
    constructor(pos, dir, color = new THREE.Color(2, 1.6, 0.4), power = 1, shape = 'sphere') {
        let geometry;
        if (shape === 'box') {
            geometry = new THREE.BoxGeometry(0.2, 0.2, 0.2);
        } else if (shape === 'ring') {
            geometry = new THREE.RingGeometry(0.1, 0.2, 8);
        } else {
            geometry = new THREE.SphereGeometry(0.15 + (power - 1) * 0.05, 8, 8);
        }

        this.mesh = new THREE.Mesh(
            geometry,
            new THREE.MeshBasicMaterial({ color: color, side: shape === 'ring' ? THREE.DoubleSide : THREE.FrontSide })
        );
        this.mesh.position.copy(pos);
        this.dir = dir.clone().normalize();
        this.speed = 0.6;
        this.alive = true;
        this.color = color;
        this.power = power;
        this.trailTimer = 0;
    }
    update(scene, engine) {
        this.mesh.position.add(this.dir.clone().multiplyScalar(this.speed));
        if (this.mesh.position.length() > 100) this.alive = false;

        this.trailTimer += engine.deltaTime;
        if (this.trailTimer > 0.05) {
            engine.particles.emit(
                this.mesh.position.clone(),
                new THREE.Vector3(0, 0, 0),
                this.color,
                0.1,
                0.4,
                2.0
            );
            this.trailTimer = 0;
        }
    }
}

class KeroseneDrop {
    constructor(pos, scene) {
        this.scene = scene;
        this.mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.15, 8, 8),
            new THREE.MeshBasicMaterial({ color: COLORS.AMBER })
        );
        this.mesh.position.copy(pos);
        this.alive = true;
        this.speed = 0.05;
    }
    update(deltaTime, playerPos) {
        const target = new THREE.Vector3(playerPos.x, 0, playerPos.z);
        const dir = new THREE.Vector3().subVectors(target, this.mesh.position).normalize();
        this.mesh.position.add(dir.multiplyScalar(this.speed));
    }
}

class Enemy {
    constructor(pos, scene, color = COLORS.MIST) {
        this.scene = scene;
        this.mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.5, 8, 8),
            new THREE.MeshStandardMaterial({ color: color, transparent: true, opacity: 0.7, roughness: 0.5, metalness: 0.1 })
        );
        this.mesh.position.copy(pos);
        this.alive = true;
        this.hp = 1;
        this.scene.add(this.mesh);
        this.telegraphMesh = null;
    }
    showTelegraph(engine, color, duration) {
        if (this.telegraphMesh) this.scene.remove(this.telegraphMesh);
        const geo = new THREE.RingGeometry(0.6, 0.8, 32);
        const mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
        this.telegraphMesh = new THREE.Mesh(geo, mat);
        this.telegraphMesh.position.copy(this.mesh.position);
        this.telegraphMesh.rotation.x = Math.PI / 2;
        this.scene.add(this.telegraphMesh);

        const start = Date.now();
        const animate = () => {
            const elapsed = Date.now() - start;
            const progress = elapsed / (duration * 1000);
            if (progress < 1 && this.alive) {
                this.telegraphMesh.scale.setScalar(progress * 3);
                this.telegraphMesh.material.opacity = 0.8 * (1 - progress);
                requestAnimationFrame(animate);
            } else {
                if (this.telegraphMesh) {
                    this.scene.remove(this.telegraphMesh);
                    this.telegraphMesh = null;
                }
            }
        };
        animate();
    }
    update(playerPos, isInvulnerable, engine) {
        const target = new THREE.Vector3(playerPos.x, 0, playerPos.z);
        if (this.mesh.position.distanceTo(target) < 0.8) {
            if (!isInvulnerable) {
                this.alive = false;
                return 'hit_player';
            }
        }
        return null;
    }
    onDeath(engine) {
        if (this.telegraphMesh) {
            this.scene.remove(this.telegraphMesh);
            this.telegraphMesh = null;
        }
        const drop = new KeroseneDrop(this.mesh.position.clone(), engine.scene);
        engine.drops.push(drop);

        const color = new THREE.Color(COLORS.MIST);
        for (let i = 0; i < 20; i++) {
            const vel = new THREE.Vector3(
                (Math.random() - 0.5) * 0.05,
                0,
                (Math.random() - 0.5) * 0.05
            );
            engine.particles.emit(this.mesh.position.clone(), vel, color, 0.2, 1.0, 1.0);
        }
    }
}

class MistDrifter extends Enemy {
    constructor(pos, scene, scale = 1.0) {
        super(pos, scene, COLORS.MIST);
        this.mesh.scale.setScalar(scale);
        this.speed = 0.04 * scale;
        this.offset = Math.random() * Math.PI * 2;
        this.timer = Math.random() * 10;
    }
    update(playerPos, isInvulnerable, engine) {
        const res = super.update(playerPos, isInvulnerable, engine);
        if (res) return res;
        this.timer += engine.deltaTime;
        const target = new THREE.Vector3(playerPos.x, 0, playerPos.z);
        const dir = new THREE.Vector3().subVectors(target, this.mesh.position).normalize();
        const driftX = Math.sin(this.timer * 1.5 + this.offset) * 0.05;
        const driftZ = Math.cos(this.timer * 1.2 + this.offset) * 0.05;
        this.mesh.position.add(dir.multiplyScalar(this.speed));
        this.mesh.position.x += driftX;
        this.mesh.position.z += driftZ;
        return null;
    }
    onDeath(engine) {
        super.onDeath(engine);
        for (let i = 0; i < 15; i++) {
            const vel = new THREE.Vector3((Math.random() - 0.5) * 0.05, 0, (Math.random() - 0.5) * 0.05);
            engine.particles.emit(this.mesh.position.clone(), vel, new THREE.Color(COLORS.MIST), 0.3, 1.0, 1.0);
        }
    }
}

class CrystalSentry extends Enemy {
    constructor(pos, scene) {
        super(pos, scene, 0x9c27b0);
        this.mesh.geometry = new THREE.OctahedronGeometry(0.7, 0);
        this.mesh.material = new THREE.MeshStandardMaterial({ 
            color: 0x9c27b0, metalness: 0.8, roughness: 0.2, transparent: true, opacity: 0.9 
        });
        this.shootTimer = 0;
        this.shootInterval = 2.5;
        this.telegraphDuration = 0.7;
        this.speed = 0.02;
        this.isTelegraphing = false;
    }
    update(playerPos, isInvulnerable, engine) {
        const res = super.update(playerPos, isInvulnerable, engine);
        if (res) return res;
        const target = new THREE.Vector3(playerPos.x, 0, playerPos.z);
        this.mesh.position.add(new THREE.Vector3().subVectors(target, this.mesh.position).normalize().multiplyScalar(this.speed));
        this.mesh.rotation.y += engine.deltaTime * 1.5;
        this.mesh.rotation.z += engine.deltaTime * 0.5;
        this.shootTimer += engine.deltaTime;
        if (!this.isTelegraphing && this.shootTimer >= this.shootInterval - this.telegraphDuration) {
            this.isTelegraphing = true;
            this.showTelegraph(engine, 0x9c27b0, this.telegraphDuration);
        }
        if (this.isTelegraphing && this.shootTimer >= this.shootInterval) {
            this.shootTimer = 0;
            this.isTelegraphing = false;
            const count = 16;
            for (let i = 0; i < count; i++) {
                const angle = (i / count) * Math.PI * 2;
                const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
                const b = new Bullet(this.mesh.position.clone().add(new THREE.Vector3(0, 0.5, 0)), dir, 0x9c27b0, 1, 'box');
                engine.bullets.push(b);
                engine.scene.add(b.mesh);
            }
        }
        return null;
    }
    onDeath(engine) {
        super.onDeath(engine);
        for (let i = 0; i < 15; i++) {
            const vel = new THREE.Vector3((Math.random() - 0.5) * 0.2, 0, (Math.random() - 0.5) * 0.2);
            engine.particles.emit(this.mesh.position.clone(), vel, new THREE.Color(0x9c27b0), 0.2, 1.5, 2.0);
        }
    }
}

class FlutterSwarm extends Enemy {
    constructor(pos, scene) {
        super(pos, scene, 0x333333);
        this.mesh.visible = false;
        this.members = [];
        const count = 6;
        const geo = new THREE.TetrahedronGeometry(0.2, 0);
        const mat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5 });
        for (let i = 0; i < count; i++) {
            const m = new THREE.Mesh(geo, mat);
            this.scene.add(m);
            this.members.push({
                mesh: m,
                offset: new THREE.Vector3((Math.random()-0.5)*2, 0, (Math.random()-0.5)*2),
                phase: Math.random() * Math.PI * 2,
                speed: 0.05 + Math.random() * 0.03
            });
        }
    }
    update(playerPos, isInvulnerable, engine) {
        const res = super.update(playerPos, isInvulnerable, engine);
        if (res) return res;
        const target = new THREE.Vector3(playerPos.x, 0, playerPos.z);
        const dir = new THREE.Vector3().subVectors(target, this.mesh.position).normalize();
        this.mesh.position.add(dir.multiplyScalar(0.1));
        this.members.forEach(m => {
            m.phase += engine.deltaTime * 5;
            const flutterX = Math.sin(m.phase) * 0.3;
            const flutterZ = Math.cos(m.phase * 1.5) * 0.3;
            m.mesh.position.copy(this.mesh.position).add(m.offset).add(new THREE.Vector3(flutterX, 0, flutterZ));
            m.mesh.rotation.x += 0.1;
            m.mesh.rotation.y += 0.1;
        });
        return null;
    }
    onDeath(engine) {
        super.onDeath(engine);
        this.members.forEach(m => {
            const vel = new THREE.Vector3((Math.random()-0.5)*0.2, 0, (Math.random()-0.5)*0.2);
            engine.particles.emit(m.mesh.position.clone(), vel, new THREE.Color(0x333333), 0.2, 1.0, 1.0);
            engine.scene.remove(m.mesh);
        });
    }
}

class SpiralCore extends Enemy {
    constructor(pos, scene) {
        super(pos, scene, 0x00ffff);
        this.mesh.geometry = new THREE.TorusGeometry(0.6, 0.2, 8, 24);
        this.mesh.material = new THREE.MeshStandardMaterial({ color: 0x00ffff, transparent: true, opacity: 0.6, emissive: 0x00ffff, emissiveIntensity: 0.5 });
        this.angle = 0;
        this.isImploding = false;
    }
    update(playerPos, isInvulnerable, engine) {
        const res = super.update(playerPos, isInvulnerable, engine);
        if (res) return res;
        if (this.isImploding) {
            this.mesh.scale.multiplyScalar(0.9);
            if (this.mesh.scale.x < 0.01) this.alive = false;
            return null;
        }
        const target = new THREE.Vector3(playerPos.x, 0, playerPos.z);
        const dist = this.mesh.position.distanceTo(target);
        this.angle += engine.deltaTime * 2;
        const spiralX = Math.cos(this.angle) * 0.5;
        const spiralZ = Math.sin(this.angle) * 0.5;
        const dir = new THREE.Vector3().subVectors(target, this.mesh.position).normalize();
        this.mesh.position.add(dir.multiplyScalar(0.06));
        this.mesh.position.x += spiralX * 0.1;
        this.mesh.position.z += spiralZ * 0.1;
        this.mesh.rotation.x += engine.deltaTime;
        this.mesh.rotation.y += engine.deltaTime;
        if (dist < 5) this.isImploding = true;
        return null;
    }
    onDeath(engine) {
        super.onDeath(engine);
    }
}

class Oomogigai extends Enemy {
    constructor(pos, scene, engine) {
        super(pos, scene, 0x4488ff);
        this.engine = engine;
        this.hp = 40;
        this.maxHp = 40;
        this.phase = 1;
        this.timer = 0;
        this.vulnerable = true;
        this.bossTelegraphing = false;
        
        scene.remove(this.mesh);
        this.group = new THREE.Group();
        this.mesh = this.group;
        scene.add(this.mesh);
        this.mesh.position.copy(pos);

        this.shellOpenFactor = 0;
        this.createVisuals();
    }

    createVisuals() {
        const clamTexture = this.makeClamTexture('#5d4037', '#3e2723');
        const shellMat = new THREE.MeshStandardMaterial({ 
            map: clamTexture, 
            roughness: 0.8, 
            metalness: 0.1 
        });

        const shellGeo = new THREE.SphereGeometry(1.5, 32, 32);
        shellGeo.scale(1, 0.6, 1);

        this.topShell = new THREE.Mesh(shellGeo, shellMat.clone());
        this.topShell.position.y = 0.2;
        this.topShell.rotation.x = -Math.PI / 2.5;
        this.group.add(this.topShell);

        this.bottomShell = new THREE.Mesh(shellGeo, shellMat.clone());
        this.bottomShell.position.y = -0.2;
        this.bottomShell.rotation.x = Math.PI / 2.5;
        this.group.add(this.bottomShell);

        this.mossGroup = new THREE.Group();
        const mossGeo = new THREE.IcosahedronGeometry(0.2, 1);
        const mossMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32 });
        for (let i = 0; i < 20; i++) {
            const moss = new THREE.Mesh(mossGeo, mossMat);
            const angle = Math.random() * Math.PI * 2;
            const r = 1.4 + Math.random() * 0.2;
            moss.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
            this.mossGroup.add(moss);
        }
        this.group.add(this.mossGroup);

        const wpGeo = new THREE.SphereGeometry(0.5, 16, 16);
        this.wpMat = new THREE.MeshBasicMaterial({ color: 0xffcc33, transparent: true, opacity: 0.8 });
        this.weakPoint = new THREE.Mesh(wpGeo, this.wpMat);
        this.weakPoint.position.y = 0;
        this.group.add(this.weakPoint);
        
        this.wpLight = new THREE.PointLight(0xffcc33, 50, 10);
        this.weakPoint.add(this.wpLight);
    }

    makeClamTexture(color1, color2) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = color1;
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = color2;
        ctx.lineWidth = 8;
        for(let i=0; i<15; i++) {
            ctx.beginPath();
            ctx.moveTo(Math.random()*256, Math.random()*256);
            ctx.quadraticCurveTo(Math.random()*256, Math.random()*256, Math.random()*256, Math.random()*256);
            ctx.stroke();
        }
        return new THREE.CanvasTexture(canvas);
    }

    update(playerPos, isInvulnerable, engine) {
        this.timer += engine.deltaTime;
        const target = new THREE.Vector3(playerPos.x, 0, playerPos.z);
        const distToPlayer = this.mesh.position.distanceTo(target);

        if (this.phase === 1) {
            const targetOpen = 0.1 + Math.sin(this.timer * 2) * 0.05;
            this.shellOpenFactor = THREE.MathUtils.lerp(this.shellOpenFactor, targetOpen, 0.1);
            this.vulnerable = true;
            this.wpMat.opacity = 0.2;
            
            if (this.timer > 4.5 && !this.bossTelegraphing) {
                this.bossTelegraphing = true;
                this.showTelegraph(engine, 0xe0fbfc, 0.5);
            }

            if (this.timer > 5) {
                this.attackFogRing(engine);
                this.timer = 0;
                this.bossTelegraphing = false;
            }
        } else if (this.phase === 2) {
            this.shellOpenFactor = THREE.MathUtils.lerp(this.shellOpenFactor, 0.8, 0.1);
            this.vulnerable = false;
            this.wpMat.opacity = 1.0;
            if (this.timer < 2) {
                const dir = new THREE.Vector3().subVectors(target, this.mesh.position).normalize();
                this.mesh.position.add(dir.multiplyScalar(0.15));
                if (distToPlayer < 2.5) return 'hit_player';
            } else if (this.timer < 4) {
                if (this.timer > 2.0 && !this.bossTelegraphing) {
                    this.bossTelegraphing = true;
                    this.showTelegraph(engine, 0xe0fbfc, 1.5);
                }
                this.attackFogCloud(engine);
            } else {
                this.timer = 0;
                this.phase = 3;
                this.bossTelegraphing = false;
            }
        } else if (this.phase === 3) {
            this.shellOpenFactor = THREE.MathUtils.lerp(this.shellOpenFactor, 0.3, 0.1);
            this.vulnerable = true;
            this.wpMat.opacity = 0.5;
            if (this.timer > 4) {
                this.attackJellyfish(engine);
                this.timer = 0;
                this.phase = 1;
                this.bossTelegraphing = false;
            }
        }

        const openY = this.shellOpenFactor * 1.5;
        this.topShell.position.y = openY;
        this.topShell.rotation.x = -Math.PI / 2.5 - (this.shellOpenFactor * 0.5);
        this.bottomShell.position.y = -openY;
        this.bottomShell.rotation.x = Math.PI / 2.5 + (this.shellOpenFactor * 0.5);
        this.mossGroup.rotation.y += engine.deltaTime * 0.5;

        if (distToPlayer < 3.0 && !isInvulnerable) return 'hit_player';
        if (this.vulnerable) return super.update(playerPos, isInvulnerable, engine);
        return null;
    }

    attackFogRing(engine) {
        const ringGeo = new THREE.RingGeometry(0.5, 1.0, 32);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xe0fbfc, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.copy(this.mesh.position);
        ring.rotation.x = Math.PI / 2;
        engine.scene.add(ring);
        const start = Date.now();
        const duration = 3000;
        const animateRing = () => {
            const elapsed = Date.now() - start;
            const progress = elapsed / duration;
            if (progress < 1) {
                ring.scale.set(progress * 15, progress * 15, 1);
                ring.material.opacity = 0.5 * (1 - progress);
                requestAnimationFrame(animateRing);
            } else {
                engine.scene.remove(ring);
            }
        };
        animateRing();
    }

    attackFogCloud(engine) {
        const color = new THREE.Color(0xe0fbfc);
        for (let i = 0; i < 50; i++) {
            const vel = new THREE.Vector3((Math.random() - 0.5) * 0.2, 0, (Math.random() - 0.5) * 0.2);
            engine.particles.emit(this.mesh.position.clone(), vel, color, 1.0, 3.0, 1.0);
        }
    }

    attackJellyfish(engine) {
        for (let i = 0; i < 3; i++) {
            const offset = new THREE.Vector3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4);
            const baby = new MistDrifter(this.mesh.position.clone().add(offset), engine.scene, 0.8);
            engine.enemies.push(baby);
            state.enemiesAlive++;
        }
    }

    onDeath(engine) {
        super.onDeath(engine);
        const color = new THREE.Color(0xe0fbfc);
        for (let i = 0; i < 100; i++) {
            const vel = new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3);
            engine.particles.emit(this.mesh.position.clone(), vel, color, 0.5, 2.0, 2.0);
        }
    }
}

class Player {
    constructor(scene) {
        this.scene = scene;
        this.group = new THREE.Group();
        
        // Hull
        const hullGeo = new THREE.BoxGeometry(1, 0.4, 1.8);
        const hullMat = new THREE.MeshStandardMaterial({ color: COLORS.WOOD, roughness: 0.8 });
        this.hull = new THREE.Mesh(hullGeo, hullMat);
        this.hull.castShadow = true;
        this.group.add(this.hull);

        // Bow (front)
        const bowGeo = new THREE.ConeGeometry(0.5, 0.6, 4);
        const bow = new THREE.Mesh(bowGeo, hullMat);
        bow.rotation.x = Math.PI / 2;
        bow.rotation.z = Math.PI / 4;
        bow.position.set(0, 0, -1.1);
        this.group.add(bow);

        // Canopy
        const canopyGeo = new THREE.BoxGeometry(0.8, 0.05, 1.0);
        const canopyMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.9 });
        this.canopy = new THREE.Mesh(canopyGeo, canopyMat);
        this.canopy.position.set(0, 0.4, 0);
        this.group.add(this.canopy);

        // Mast
        const mastGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.8);
        const mastMat = new THREE.MeshStandardMaterial({ color: COLORS.WOOD });
        this.mast = new THREE.Mesh(mastGeo, mastMat);
        this.mast.position.set(0, 0.4, 0);
        this.group.add(this.mast);

        // Lantern
        this.lantern = new THREE.Mesh(
            new THREE.SphereGeometry(0.15, 8, 8),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.6, 0.4) })
        );
        this.lantern.position.set(0, 0.5, 0);
        this.group.add(this.lantern);

        // Lantern Light
        this.light = new THREE.PointLight(COLORS.AMBER, 200, 25);
        this.light.position.copy(this.lantern.position);
        this.group.add(this.light);

        // Oars
        const oarGeo = new THREE.BoxGeometry(0.05, 0.05, 0.7);
        const oarMat = new THREE.MeshStandardMaterial({ color: COLORS.WOOD });
        this.oars = [];
        for (let i = 0; i < 2; i++) {
            const oar = new THREE.Mesh(oarGeo, oarMat);
            oar.position.set(i === 0 ? 0.55 : -0.55, 0, 0);
            this.group.add(oar);
            this.oars.push(oar);
        }

        // Fins (ひれ)
        const finGeo = new THREE.BoxGeometry(0.1, 0.1, 0.4);
        const finMat = new THREE.MeshStandardMaterial({ color: COLORS.WOOD, roughness: 0.8 });
        this.fins = [];
        for (let i = 0; i < 2; i++) {
            const fin = new THREE.Mesh(finGeo, finMat);
            fin.position.set(i === 0 ? 0.4 : -0.4, -0.2, 0);
            this.group.add(fin);
            this.fins.push(fin);
        }

        this.scene.add(this.group);
        this.pos = new THREE.Vector3(0, 0.25, 0);
        this.vel = new THREE.Vector3();
        this.accel = 0.015;
        this.friction = 0.96;
        this.isInvulnerable = false;
        this.invulnerableTimer = 0;
        this.maxSpeed = 0.25;
        this.lastShotTime = 0;
        this.shotCooldown = 200;

        this.isSliding = false;
        this.slideTimer = 0;
        this.slideCooldown = 0;
        this.burstCooldown = 0;
        this.lanternFlicker = 0;
    }

    update(keys, bullets, scene, atollRadius, deltaTime, engine) {
        if (this.invulnerableTimer > 0) {
            this.invulnerableTimer -= deltaTime;
            if (this.invulnerableTimer <= 0) {
                this.isInvulnerable = false;
            }
        }
        const inputDir = new THREE.Vector3();
        if (keys['w'] || keys['arrowup']) inputDir.z -= 1;
        if (keys['s'] || keys['arrowdown']) inputDir.z += 1;
        if (keys['a'] || keys['arrowleft']) inputDir.x -= 1;
        if (keys['d'] || keys['arrowright']) inputDir.x += 1;

        if (inputDir.length() > 0) {
            inputDir.normalize().multiplyScalar(this.accel);
            this.vel.add(inputDir);
        }

        // Slide (K)
        if (keys['k'] && !this.isSliding && this.slideCooldown <= 0) {
            this.isSliding = true;
            this.slideTimer = 0.5;
            this.slideCooldown = 1.0;
            const boostDir = this.vel.length() > 0.01 ? this.vel.clone().normalize() : new THREE.Vector3(0, 0, -1);
            this.vel.add(boostDir.multiplyScalar(0.3));
        }

        if (this.isSliding) {
            this.slideTimer -= deltaTime;
            if (this.slideTimer <= 0) {
                this.isSliding = false;
            }
        }
        if (this.slideCooldown > 0) {
            this.slideCooldown -= deltaTime;
        }

        // Light Ring (L)
        if (keys['l'] && state.bursts > 0 && this.burstCooldown <= 0) {
            engine.triggerBurst(this);
            state.bursts--;
            this.burstCooldown = 5.0;
        }
        if (this.burstCooldown > 0) {
            this.burstCooldown -= deltaTime;
        }

        // Shooting (J)
        if (keys['j']) {
            this.shoot(bullets, engine.targetDir, scene);
        }

        this.vel.multiplyScalar(this.friction);

        if (this.vel.length() > this.maxSpeed) {
            this.vel.setLength(this.maxSpeed);
        }

        const nextPos = this.pos.clone().add(this.vel);
        const distFromCenter = Math.sqrt(nextPos.x * nextPos.x + nextPos.z * nextPos.z);
        
        if (distFromCenter > atollRadius - 1.0) {
            this.vel.set(0, 0, 0);
        } else {
            this.pos.copy(nextPos);
        }

        this.group.position.copy(this.pos);

        if (this.vel.length() > 0.01) {
            // Animate oars
            const oarAngle = Math.sin(Date.now() * 0.005) * 0.3;
            this.oars[0].rotation.z = oarAngle;
            this.oars[1].rotation.z = -oarAngle;

            // Animate fins
            const finAngle = Math.sin(Date.now() * 0.01) * 0.2;
            this.fins[0].rotation.x = finAngle;
            this.fins[1].rotation.x = -finAngle;

            const angle = Math.atan2(this.vel.x, this.vel.z);
            this.group.rotation.y = angle;
            const tilt = -this.vel.x * 1.5; 
            this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, tilt, 0.1);
        } else {
            this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, 0, 0.1);
        }

        // Lantern flicker
        if (this.lanternFlicker > 0) {
            this.lanternFlicker -= deltaTime;
            this.light.intensity = 60 + (Math.random() * 150 * this.lanternFlicker);
        } else {
            this.light.intensity = 60 + (Math.sin(Date.now() * 0.01) * 5);
        }

        // Spawn wake
        if (this.vel.length() > 0.05) {
            engine.spawnWake(this.pos.clone().add(new THREE.Vector3(0, 0, 0.9)));
        }

        state.playerPos = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
    }

    shoot(bullets, targetDir, scene) {
        const now = Date.now();
        if (now - this.lastShotTime < this.shotCooldown) return;
        this.lastShotTime = now;

        const power = state.power;
        const bulletColor = new THREE.Color(2, 1.6, 0.4);
        if (power === 2) bulletColor.multiplyScalar(1.2);
        if (power === 3) bulletColor.multiplyScalar(1.5);

        const angle = Math.atan2(targetDir.x, targetDir.z);
        const shoot = (offset) => {
            const dir = new THREE.Vector3(Math.sin(angle + offset), 0, Math.cos(angle + offset)).normalize();
            const b = new Bullet(this.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), dir, bulletColor, power);
            bullets.push(b);
            scene.add(b.mesh);
        };

        if (power === 1) {
            shoot(0);
        } else if (power === 2) {
            shoot(0);
            shoot(0.2);
            shoot(-0.2);
        } else if (power === 3) {
            shoot(0);
            shoot(0.4);
            shoot(-0.4);
            shoot(0.2);
            shoot(-0.2);
        }

        state.shotsFired++;
        this.lanternFlicker = 0.2;
    }
}

class FogLayer {
    constructor(scene, width, height, y) {
        this.scene = scene;
        const geometry = new THREE.PlaneGeometry(width, height, 1, 1);
        const material = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.NormalBlending,
            uniforms: {
                uTime: { value: 0 },
                uPlayerPos: { value: new THREE.Vector3() },
                uLightRadius: { value: 10.0 },
                uFogDensity: { value: 0.5 },
                uColor: { value: new THREE.Color(COLORS.MIST) }
            },
            vertexShader: `
                uniform float uTime;
                varying vec2 vUv;
                varying float vDist;
                uniform vec3 uPlayerPos;

                void main() {
                    vUv = uv;
                    vec3 pos = position;
                    pos.x += sin(uTime * 0.2 + uv.y * 5.0) * 2.0;
                    pos.z += cos(uTime * 0.3 + uv.x * 5.0) * 2.0;
                    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
                    vDist = distance(worldPos.xz, uPlayerPos.xz);
                    gl_Position = projectionMatrix * viewMatrix * worldPos;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform float uLightRadius;
                uniform float uFogDensity;
                uniform vec3 uColor;
                varying vec2 vUv;
                varying float vDist;

                float fogNoise(vec2 p, float t) {
                    float v = 0.0;
                    v += sin(p.x * 0.5 + t) * cos(p.y * 0.5 + t) * 0.5;
                    v += sin(p.x * 1.2 + t * 1.5) * cos(p.y * 1.2 + t * 1.5) * 0.25;
                    return v;
                }

                void main() {
                    float n = fogNoise(vUv * 5.0, uTime);
                    float mask = smoothstep(uLightRadius, uLightRadius + 8.0, vDist);
                    float alpha = uFogDensity * mask * (0.5 + 0.5 * n);
                    gl_FragColor = vec4(uColor, alpha);
                }
            `
        });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.position.set(0, y, 0);
        this.mesh.rotation.x = -Math.PI / 2;
        this.scene.add(this.mesh);
    }

    update(time, playerPos, lightRadius, density) {
        this.mesh.material.uniforms.uTime.value = time;
        this.mesh.material.uniforms.uPlayerPos.value.copy(playerPos);
        this.mesh.material.uniforms.uLightRadius.value = lightRadius;
        this.mesh.material.uniforms.uFogDensity.value = density;
    }
}

class FogManager {
    constructor(scene, camera) {
        this.scene = scene;
        this.camera = camera;
        this.layers = [];
        this.layers.push(new FogLayer(scene, 120, 120, 0.5));
        this.layers.push(new FogLayer(scene, 120, 120, 0.8));
        this.layers.push(new FogLayer(scene, 120, 120, 1.1));
    }

    update(time, playerPos, lightRadius, density) {
        for (const layer of this.layers) {
            layer.update(time, playerPos, lightRadius, density);
        }
    }
}

// --- Main Game Engine ---

class GameEngine {
    constructor() {
        this.lastTime = performance.now();
        this.deltaTime = 0;

        this.initScene();
        this.initLights();
        this.initEnvironment();
        
        this.cameraShake = 0;
        this.player = new Player(this.scene);
        this.bullets = [];
        this.enemies = [];
        this.drops = [];
        this.particles = new ParticleSystem(this.scene);
        this.keys = {};
        this.mouse = new THREE.Vector2();
        this.targetDir = new THREE.Vector3(0, 0, -1);
        this.waveTransitionTimer = 0;
        this.waveTransitionText = '';
        this.nextSpawnTimer = 0;

        this.setupEventListeners();
        this.animate();
    }

    initScene() {
        try {
            this.scene = new THREE.Scene();
            this.scene.background = new THREE.Color(COLORS.MIDNIGHT);

            this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
            this.camera.position.set(0, 20, 20);
            this.camera.lookAt(0, 0, 0);

            this.renderer = new THREE.WebGLRenderer({ antialias: true });
            this.renderer.setSize(window.innerWidth, window.innerHeight);
            this.renderer.setPixelRatio(window.devicePixelRatio);
            this.renderer.shadowMap.enabled = true;
            this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
            this.renderer.outputColorSpace = THREE.SRGBColorSpace;
            document.body.appendChild(this.renderer.domElement);

            // Post-processing
            this.composer = new EffectComposer(this.renderer);
            this.composer.addPass(new RenderPass(this.scene, this.camera));

            const bloomPass = new UnrealBloomPass(
                new THREE.Vector2(window.innerWidth, window.innerHeight),
                1.0, // strength
                0.4, // radius
                1.0  // threshold
            );
            this.composer.addPass(bloomPass);

            this.composer.addPass(new SMAAPass(window.innerWidth, window.innerHeight));
            this.composer.addPass(new OutputPass());

            window.__game = {
                renderer: this.renderer,
                scene: this.scene,
                camera: this.camera,
                getState: () => ({
                    phase: state.phase,
                    wave: state.wave,
                    waves: state.waves,
                    hp: state.hp,
                    maxHp: state.maxHp,
                    score: state.score,
                    defeated: state.defeated,
                    enemiesAlive: state.enemiesAlive,
                    bossHp: state.bossHp,
                    oil: state.oil,
                    power: state.power,
                    bursts: state.bursts,
                    shotsFired: state.shotsFired,
                    playerPos: { ...state.playerPos }
                })
            };
        } catch (e) {
            console.error("Failed to initialize scene:", e);
            // Fallback to prevent total crash
            this.renderer = new THREE.WebGLRenderer();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
            document.body.appendChild(this.renderer.domElement);
            this.scene = new THREE.Scene();
            this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
            this.composer = null;
            window.__game = {
                renderer: this.renderer,
                scene: this.scene,
                camera: this.camera,
                getState: () => ({
                    phase: state.phase,
                    wave: state.wave,
                    waves: state.waves,
                    hp: state.hp,
                    maxHp: state.maxHp,
                    score: state.score,
                    defeated: state.defeated,
                    enemiesAlive: state.enemiesAlive,
                    bossHp: state.bossHp,
                    oil: state.oil,
                    power: state.power,
                    bursts: state.bursts,
                    shotsFired: state.shotsFired,
                    playerPos: { ...state.playerPos }
                })
            };
        }
    }

    initLights() {
        // Moon light (Directional)
        const moonLight = new THREE.DirectionalLight(0xaaaaff, 50.0);
        moonLight.position.set(20, 40, 20);
        moonLight.castShadow = true;
        moonLight.shadow.mapSize.set(2048, 2048);
        moonLight.shadow.camera.left = -50;
        moonLight.shadow.camera.right = 50;
        moonLight.shadow.camera.top = 50;
        moonLight.shadow.camera.bottom = -50;
        this.scene.add(moonLight);

        // Hemisphere light (Sky/Ground)
        const hemiLight = new THREE.HemisphereLight(0x000814, 0x0a4d4d, 30.0);
        this.scene.add(hemiLight);
    }

    initEnvironment() {
        // Water (I07: Wave movement, Reflections, Depth-based brightness, Shore foam)
        const waterGeo = new THREE.PlaneGeometry(200, 200, 128, 128);
        const waterMat = new THREE.MeshStandardMaterial({ 
            color: COLORS.ATOLL, 
            roughness: 0.1, 
            metalness: 0.4,
            transparent: true,
            opacity: 0.8
        });

        waterMat.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = { value: 0 };
            shader.uniforms.uAtollRadius = { value: 40 };
            this.waterShader = shader;

            shader.vertexShader = `
                uniform float uTime;
                uniform float uAtollRadius;
                varying float vDistanceToCenter;
                ${shader.vertexShader}
            `.replace(
                `#include <begin_vertex>`,
                `
                float dist = length(position.xy);
                float wave = sin(position.x * 0.1 + uTime) * cos(position.z * 0.1 + uTime) * 0.5;
                vec3 transformed = vec3(position.x, position.y + wave, position.z);
                vDistanceToCenter = dist;
                `
            );

            shader.fragmentShader = `
                varying float vDistanceToCenter;
                uniform float uAtollRadius;
                ${shader.fragmentShader}
            `.replace(
                `#include <color_fragment>`,
                `
                float brightness = (vDistanceToCenter < uAtollRadius) ? 2.0 : 0.8;
                float foam = smoothstep(uAtollRadius - 1.5, uAtollRadius, vDistanceToCenter) * (1.0 - smoothstep(uAtollRadius, uAtollRadius + 1.5, vDistanceToCenter));
                diffuseColor.rgb *= brightness;
                if (foam > 0.1) diffuseColor.rgb += vec3(0.8, 0.8, 1.0) * foam;
                `
            );
        };

        this.water = new THREE.Mesh(waterGeo, waterMat);
        this.water.rotation.x = -Math.PI / 2;
        this.water.receiveShadow = true;
        this.scene.add(this.water);

        // Atoll (Detailed)
        this.atoll = new Atoll(this.scene, this, COLORS);

        this.fogManager = new FogManager(this.scene, this.camera);
    }

    setupEventListeners() {
        window.addEventListener('keydown', (e) => {
            this.keys[e.key.toLowerCase()] = true;
            if (e.key === 'Enter' && state.phase === 'title') this.startGame();
            if (e.key === 'Enter' && state.phase === 'gameOver') this.startGame();
            if (e.key === 'j' && state.phase === 'play') this.player.shoot(this.bullets, this.targetDir, this.scene);

            // Aiming with arrow keys
            if (state.phase === 'play') {
                const aimDir = new THREE.Vector3();
                if (e.key === 'ArrowUp') aimDir.z -= 1;
                if (e.key === 'ArrowDown') aimDir.z += 1;
                if (e.key === 'ArrowLeft') aimDir.x -= 1;
                if (e.key === 'ArrowRight') aimDir.x += 1;
                if (aimDir.length() > 0) {
                    this.targetDir.add(aimDir.normalize());
                    this.targetDir.clampLength(0, 1);
                }
            }
        });
        window.addEventListener('keyup', (e) => this.keys[e.key.toLowerCase()] = false);
        
        window.addEventListener('mousedown', () => {
            if (state.phase === 'title') this.startGame();
            if (state.phase === 'play') this.player.shoot(this.bullets, this.targetDir, this.scene);
            if (state.phase === 'waveClear') {
                state.phase = 'play';
                document.getElementById('wave-clear-screen').style.display = 'none';
                this.spawnEnemy();
            }
            if (state.phase === 'victory') this.startGame();
        });

        window.addEventListener('mousemove', (e) => {
            this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
            
            // Calculate target direction from mouse
            this.targetDir.set(this.mouse.x * 10, 0, this.mouse.y * 10).normalize();
        });

        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
            if (this.composer) {
                this.composer.setSize(window.innerWidth, window.innerHeight);
            }
        });

        // Title screen click
        document.getElementById('title-screen').addEventListener('click', () => {
            if (state.phase === 'title') this.startGame();
        });
    }

    startGame() {
        state.phase = 'play';
        state.hp = 5;
        state.score = 0;
        state.wave = 1;
        state.bursts = 3;
        state.playerPos = { x: 0, y: 0, z: 0 };
        state.bossHp = 0;
        state.maxBossHp = 0;
        this.boss = null;
        this.player.pos.set(0, 0.25, 0);
        this.player.group.position.set(0, 0, 0);
        this.bullets = [];
        this.enemies = [];
        
        // Reset Camera
        this.camera.position.set(0, 20, 20);
        this.camera.lookAt(0, 0, 0);

        // Reset Lighthouse
        this.atoll.lhLight.intensity = 0;
        
        document.getElementById('title-screen').style.display = 'none';
        document.getElementById('wave-clear-screen').style.display = 'none';
        document.getElementById('victory-screen').style.display = 'none';
        document.getElementById('game-over-screen').style.display = 'none';
        document.getElementById('hud').style.display = 'block';
        
        this.player.isInvulnerable = false;
        this.player.invulnerableTimer = 0;
        this.setWaveEnemies();
        this.spawnEnemy();
    }

    setWaveEnemies() {
        if (state.wave === 4 || state.wave === 8) {
            state.enemiesToSpawn = 0;
        } else if (state.wave === 1) {
            state.enemiesToSpawn = 3;
        } else if (state.wave === 2) {
            state.enemiesToSpawn = 4;
        } else if (state.wave === 3) {
            state.enemiesToSpawn = 5;
        } else if (state.wave === 5) {
            state.enemiesToSpawn = 5;
        } else if (state.wave === 6) {
            state.enemiesToSpawn = 6;
        } else if (state.wave === 7) {
            state.enemiesToSpawn = 7;
        } else {
            state.enemiesToSpawn = 0;
        }
    }
    spawnEnemy() {
        if (state.wave === 4 && !this.boss) {
            this.boss = new Oomogigai(new THREE.Vector3(0, 0.5, 0), this.scene, this);
            this.enemies.push(this.boss);
            state.bossHp = this.boss.hp;
            state.maxBossHp = this.boss.maxHp;
            state.enemiesAlive = this.enemies.length;
            return;
        }
        if (state.wave === 8 && !this.boss) {
            this.boss = new Oomogigai(new THREE.Vector3(0, 0.5, 0), this.scene, this);
            this.boss.hp = 120;
            this.boss.maxHp = 120;
            this.boss.mesh.scale.setScalar(2.0);
            this.enemies.push(this.boss);
            state.bossHp = this.boss.hp;
            state.maxBossHp = this.boss.maxHp;
            state.enemiesAlive = this.enemies.length;
            return;
        }

        if (state.enemiesToSpawn <= 0) return;
        state.enemiesToSpawn--;

        const angle = Math.random() * Math.PI * 2;
        const dist = 35;
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        const pos = new THREE.Vector3(x, 0.5, z);

        let enemy;
        if (state.wave < 4) {
            enemy = new MistDrifter(pos, this.scene);
        } else {
            const types = [MistDrifter, CrystalSentry, FlutterSwarm, SpiralCore];
            const Type = types[Math.floor(Math.random() * types.length)];
            enemy = new Type(pos, this.scene);
        }

        this.enemies.push(enemy);
        state.enemiesAlive = this.enemies.length;
    }

    triggerBurst(player) {
        const ringGeo = new THREE.RingGeometry(0.1, 1.5, 32);
        const ringMat = new THREE.MeshBasicMaterial({ color: COLORS.AMBER, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.copy(player.pos);
        ring.rotation.x = Math.PI / 2;
        this.scene.add(ring);

        // Animation for ring
        const start = Date.now();
        const duration = 500;
        const animateRing = () => {
            const elapsed = Date.now() - start;
            const progress = elapsed / duration;
            if (progress < 1) {
                ring.scale.set(progress * 10, progress * 10, 1);
                ring.material.opacity = 1 - progress;
                requestAnimationFrame(animateRing);
            } else {
                this.scene.remove(ring);
            }
        };
        animateRing();

        // Add sparks
        const burstColor = COLORS.AMBER;
        for (let i = 0; i < 30; i++) {
            const vel = new THREE.Vector3(
                (Math.random() - 0.5) * 0.3,
                0,
                (Math.random() - 0.5) * 0.3
            );
            this.particles.emit(player.pos.clone(), vel, new THREE.Color(burstColor), 0.2, 0.8, 2.0);
        }

        // Effect: Destroy bullets and push enemies
        const radius = 10;
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            if (b.mesh.position.distanceTo(player.pos) < radius) {
                this.scene.remove(b.mesh);
                this.bullets.splice(i, 1);
            }
        }
        for (let i = 0; i < this.enemies.length; i++) {
            const e = this.enemies[i];
            if (e.mesh.position.distanceTo(player.pos) < radius) {
                const pushDir = new THREE.Vector3().subVectors(e.mesh.position, player.pos).normalize();
                e.mesh.position.add(pushDir.multiplyScalar(5));
            }
        }
    }

    showWaveClear() {
        state.phase = 'waveClear';
        const screen = document.getElementById('wave-clear-screen');
        const text = document.getElementById('wave-clear-text');
        text.innerText = `Wave ${state.wave - 1} Clear!`;
        screen.style.display = 'flex';
    }

    showVictory() {
        state.phase = 'victory';
        this.lhLight.intensity = 200;
        const screen = document.getElementById('victory-screen');
        screen.style.display = 'flex';
        document.getElementById('victory-score').innerText = `Score: ${state.score}`;
        document.getElementById('victory-defeated').innerText = `Defeated: ${state.defeated}`;
    }

    gameOver() {
        state.phase = 'gameOver';
        document.getElementById('hud').style.display = 'none';
        const screen = document.getElementById('game-over-screen');
        screen.style.display = 'flex';
        
        // Also show title screen if it was hidden, but we want game over screen instead
        document.getElementById('title-screen').style.display = 'none';
        document.getElementById('game-over-score').innerText = `Score: ${state.score}`;
        document.getElementById('game-over-defeated').innerText = `Defeated: ${state.defeated}`;
    }

    spawnWake(pos) {
        this.particles.emit(pos, new THREE.Vector3(0, 0, 0), new THREE.Color(0xffffff), 0.05, 0.5, 2.0);
    }

    update() {
        const now = performance.now();
        this.deltaTime = (now - this.lastTime) / 1000;
        this.lastTime = now;

        if (state.phase === 'play') {
            const atollRadius = 40;
            this.player.update(this.keys, this.bullets, this.scene, atollRadius, this.deltaTime, this);
            
            // Update Fog
            this.fogManager.update(performance.now() / 1000, this.player.pos, 18.0, 0.1 + state.wave * 0.15);

            // Update Particles
            this.particles.update(this.deltaTime);

            // Update Drops
            for (let i = this.drops.length - 1; i >= 0; i--) {
                const d = this.drops[i];
                d.update(this.deltaTime, this.player.pos);
                const dist = d.mesh.position.distanceTo(this.player.pos);
                if (dist < 0.6) {
                    state.oil++;
                    state.power = Math.min(3, Math.floor(state.oil / 4) + 1);
                    this.scene.remove(d.mesh);
                    this.drops.splice(i, 1);
                } else if (dist > 60) {
                    this.scene.remove(d.mesh);
                    this.drops.splice(i, 1);
                }
            }

            // Update Bullets
            for (let i = this.bullets.length - 1; i >= 0; i--) {
                const b = this.bullets[i];
                b.update(this.scene, this);
                if (!b.alive) {
                    this.scene.remove(b.mesh);
                    this.bullets.splice(i, 1);
                }
            }

            // Update Enemies
            for (let i = this.enemies.length - 1; i >= 0; i--) {
                const e = this.enemies[i];
                const result = e.update(state.playerPos, this.player.isSliding, this);
                
                if (result === 'hit_player') {
                    state.hp--;
                    state.combo = 0;
                    if (state.hp <= 0) {
                        this.gameOver();
                    }
                    this.player.isInvulnerable = true;
                    this.player.invulnerableTimer = 1.0;
                    this.player.lanternFlicker = 1.0;
                } else {
                    // Check bullet collisions if not hit by player
                    for (let j = this.bullets.length - 1; j >= 0; j--) {
                        const b = this.bullets[j];
                        const collisionTarget = e.weakPoint ? e.weakPoint.getWorldPosition(new THREE.Vector3()) : e.mesh.position;
                        if (b.mesh.position.distanceTo(collisionTarget) < 1.2) {
                            // Impact effect
                            const impactColor = b.color.clone();
                            for (let k = 0; k < 12; k++) {
                                const vel = new THREE.Vector3(
                                    (Math.random() - 0.5) * 0.15,
                                    0,
                                    (Math.random() - 0.5) * 0.15
                                );
                                this.particles.emit(b.mesh.position.clone(), vel, impactColor, 0.15, 0.6, 2.0);
                            }

                            if (e instanceof Oomogigai) {
                                e.hp -= b.power;
                                state.bossHp = e.hp;
                                if (e.hp <= 0) {
                                    e.alive = false;
                                }
                            } else {
                                e.alive = false;
                            }

                            // Remove bullet
                            this.scene.remove(b.mesh);
                            this.bullets.splice(j, 1);

                            if (e.alive === false) {
                                state.combo++;
                                state.score += 100 * state.combo;
                                state.defeated++;
                                e.onDeath(this);
                            }

                            break; 
                        }
                    }
                }

                if (!e.alive) {
                    this.scene.remove(e.mesh);
                    this.enemies.splice(i, 1);
                    state.enemiesAlive = this.enemies.length;
                    
                    if (e instanceof Oomogigai) {
                        this.boss = null;
                        state.bossHp = 0;
                        state.maxBossHp = 0;
                    }

                                                            if (state.enemiesAlive === 0) {
                        if (state.enemiesToSpawn > 0) {
                            this.spawnEnemy();
                        } else if (state.wave === 4 || state.wave === 8) {
                            state.phase = 'waveClear';
                            state.wave++;
                            this.setWaveEnemies();
                            this.showWaveClear();
                        } else {
                            state.wave++;
                            if (state.wave > 8) {
                                state.phase = 'victory';
                                this.showVictory();
                            } else {
                                state.bursts = Math.min(3, state.bursts + 1);
                                this.setWaveEnemies();
                                this.spawnEnemy();
                            }
                        }
                    }
                }
            }

            // Camera follow
            const camTarget = new THREE.Vector3(this.player.pos.x, 15, this.player.pos.z + 15);
            this.camera.position.lerp(camTarget, 0.1);
            this.camera.lookAt(this.player.pos.x, 0, this.player.pos.z);

            // Update HUD
            document.getElementById('stat-hp').innerText = `灯芯: ${state.hp}/${state.maxHp}`;
            document.getElementById('stat-score').innerText = `Score: ${state.score}`;
            document.getElementById('stat-combo').innerText = `Combo: x${state.combo}`;
            document.getElementById('stat-oil').innerText = `灯油: ${state.oil}`;
            document.getElementById('stat-power').innerText = `弾: ${state.power}`;
            document.getElementById('stat-bursts').innerText = `灯りの輪: ${state.bursts}`;
            document.getElementById('stat-wave').innerText = `Wave: ${state.wave}/${state.waves}`;
            document.getElementById('stat-defeated').innerText = `倒した数: ${state.defeated}`;
            
            const bossHpEl = document.getElementById('stat-boss-hp');
            if (state.bossHp > 0) {
                bossHpEl.style.display = 'block';
                const percent = Math.floor((state.bossHp / state.maxBossHp) * 100);
                bossHpEl.innerText = `大霧貝 HP: ${percent}%`;
            } else {
                bossHpEl.style.display = 'none';
            }
        }
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        this.update();

        if (state.phase === 'title') {
            const time = performance.now() * 0.0005;
            const radius = 40;
            this.camera.position.x = Math.cos(time) * radius;
            this.camera.position.z = Math.sin(time) * radius;
            this.camera.position.y = 25;
            this.camera.lookAt(0, 0, 0);
        }

        if (this.waterShader) {
            this.waterShader.uniforms.uTime.value = performance.now() / 1000;
        }
        this.atoll.update(state);
        if (this.composer) {
            this.composer.render();
        } else {
            this.renderer.render(this.scene, this.camera);
        }
    }
}

// Start the engine
new GameEngine();
