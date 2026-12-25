import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { Sky } from 'three/addons/objects/Sky.js';

// --- Constants & Colors ---
const COLORS = {
    sky: 0x2c3e50,
    sunset: 0xe67e22,
    fog: 0x4a3a3a, // sunset-ish fog
    thread: 0xecf0f1,
    ground: 0x27ae60,
    enemy: 0x8e44ad,
    gold: 0xffd700,
    checkpoint: 0xffaa00,
    goal: 0x00ff00
};

const PHYSICS = {
    gravity: -0.015,
    jumpForce: 0.35,
    moveSpeed: 0.1,
    friction: 0.85,
    accel: 0.015,
    doubleJump: true
};

// --- Game State ---
const state = {
    phase: 'title', // 'title' | 'play' | 'gameOver' | 'victory'
    stage: 1,
    hp: 5,
    maxHp: 5,
    spools: 0,
    defeated: 0,
    enemiesAlive: 0,
    bossHp: 0,
    playerPos: { x: 0, y: 0, z: 0 },
    falls: 0,
    lastCheckpointPos: { x: 0, y: 5, z: 0 }
};

// --- Stages ---
const STAGES = {
    1: {
        name: "Village Slope",
        platData: [
            { x: 0, y: -2, w: 15, h: 1 },
            { x: 20, y: -1, w: 10, h: 1 },
            { x: 35, y: 0, w: 10, h: 1 },
            { x: 50, y: -2, w: 10, h: 1 },
            { x: 65, y: -1, w: 10, h: 1 },
            { x: 80, y: 0, w: 10, h: 1 },
            { x: 95, y: -2, w: 10, h: 1 },
            { x: 110, y: -1, w: 15, h: 1 },
            { x: 130, y: 0, w: 15, h: 1 },
            { x: 150, y: -2, w: 10, h: 1 },
            { x: 165, y: -1, w: 10, h: 1 },
            { x: 180, y: 0, w: 15, h: 1 },
            { x: 100, y: 2, w: 1, h: 4, type: 'breakable' },
        ],
        cpData: [
            { x: 35, y: 1 },
            { x: 80, y: 1 },
            { x: 130, y: 1 },
        ],
        spoolData: [
            { x: 5, y: -1 },    // Easy
            { x: 25, y: 0 },    // Easy
            { x: 55, y: 0 },    // Hard (jump)
            { x: 75, y: 1 },    // Hard (timing)
            { x: 115, y: 0 },   // Rest
            { x: 155, y: 0 },   // Hard
            { x: 175, y: 1 },   // Hard
            { x: 110, y: 2 },   // Hidden
        ],
        enemyData: [
            { x: 10, y: -1, type: 'lint' },
            { x: 25, y: 0, type: 'lint' },
            { x: 55, y: -1, type: 'shuttle' },
            { x: 75, y: 0, type: 'spider' },
            { x: 90, y: -1, type: 'crow' },
            { x: 155, y: -1, type: 'shuttle' },
            { x: 175, y: 0, type: 'spider' },
            { x: 190, y: -1, type: 'crow' },
        ],
        goal: { x: 200, y: -1 },
        windZones: []
    },
    2: {
        name: "Suspension Bridge",
        platData: [
            { x: 220, y: -2, w: 15, h: 1 },
            { x: 245, y: -1, w: 8, h: 1, type: 'sway', baseX: 245, range: 5, speed: 0.5 },
            { x: 275, y: 0, w: 10, h: 1 },
            { x: 305, y: -1, w: 8, h: 1, type: 'float', baseY: -1, range: 2, speed: 0.8 },
            { x: 335, y: -2, w: 10, h: 1 },
            { x: 365, y: -1, w: 10, h: 1 },
            { x: 395, y: 0, w: 25, h: 1 },
            { x: 280, y: 2, w: 1, h: 4, type: 'breakable' },
        ],
        cpData: [
            { x: 245, y: 1 },
            { x: 335, y: -1 },
        ],
        spoolData: [
            { x: 235, y: -1 }, // Safe
            { x: 255, y: 1 },  // Tempting (sway)
            { x: 310, y: 0 },  // Tempting (float)
            { x: 380, y: 1 },  // Safe
            { x: 295, y: 2 },  // Hidden
        ],
        enemyData: [
            { x: 240, y: -1, type: 'lint' },
            { x: 300, y: 0, type: 'shuttle' },
            { x: 370, y: -1, type: 'spider' },
        ],
        goal: { x: 420, y: 0 },
        windZones: [{ x1: 220, x2: 300, force: 0.005 }]
    },
    3: {
        name: "The Summit",
        platData: [
            { x: 440, y: -2, w: 20, h: 1 },
            { x: 475, y: 1, w: 10, h: 1, type: 'sway', baseX: 475, range: 7, speed: 0.7 },
            { x: 515, y: -1, w: 10, h: 1, type: 'float', baseY: -1, range: 3, speed: 0.5 },
            { x: 555, y: 0, w: 10, h: 1, type: 'sway', baseX: 555, range: 5, speed: 1.2 },
            { x: 595, y: 2, w: 25, h: 1 },
            { x: 640, y: 0, w: 60, h: 1 },
            { x: 530, y: 5, w: 1, h: 6, type: 'breakable' },
        ],
        cpData: [
            { x: 475, y: 2 },
            { x: 555, y: 1 },
        ],
        spoolData: [
            { x: 460, y: 0 },   // Safe
            { x: 490, y: 2 },   // Tempting (sway)
            { x: 525, y: 1 },   // Tempting (float)
            { x: 570, y: 2 },   // Tempting (sway)
            { x: 620, y: 1 },   // Safe
            { x: 545, y: 5 },   // Hidden
        ],
        enemyData: [
            { x: 460, y: -1, type: 'crow' },
            { x: 490, y: 1, type: 'crow' },
            { x: 530, y: 0, type: 'crow' },
            { x: 570, y: 1, type: 'crow' },
            { x: 610, y: -1, type: 'lint' },
        ],
        goal: { x: 680, y: 2 },
        windZones: [{ x1: 440, x2: 600, force: 0.02 }]
    },
    4: {
        name: "The Great Weaver",
        platData: [
            { x: 700, y: -2, w: 100, h: 1 },
        ],
        cpData: [],
        spoolData: [],
        enemyData: [
            { x: 750, y: 0, type: 'boss' },
        ],
        goal: { x: 780, y: -1 },
        windZones: []
    }
};

// --- Global Access ---
window.__game = {
    renderer: null,
    scene: null,
    camera: null,
    getState: () => ({ ...state })
};

class BackgroundManager {
    constructor(scene, camera) {
        this.scene = scene;
        this.camera = camera;
        this.mountains = [];
        this.clouds = [];
        this.particles = [];
        this.particlesMesh = null;
        this.init();
    }

    init() {
        // 1. Mountains (Distant layers)
        const mountainColors = [0x2c3e50, 0x3d2b1f, 0x1a1a1a]; 
        for (let i = 0; i < 3; i++) {
            const geom = new THREE.PlaneGeometry(2000, 200, 20, 10);
            const pos = geom.attributes.position;
            for (let j = 0; j < pos.count; j++) {
                const x = pos.getX(j);
                const noise = Math.sin(x * 0.01) * 30 + Math.sin(x * 0.03) * 10;
                pos.setZ(j, noise * (1 - i * 0.3));
            }
            geom.computeVertexNormals();

            const mat = new THREE.MeshStandardMaterial({ 
                color: mountainColors[i], 
                roughness: 1, 
                metalness: 0 
            });
            const mesh = new THREE.Mesh(geom, mat);
            mesh.rotation.x = -Math.PI / 2;
            mesh.position.set(0, -20, -300 - (i * 200));
            this.scene.add(mesh);
            this.mountains.push({ mesh, depth: 300 + (i * 200) });
        }

        // 2. Clouds
        const cloudMat = new THREE.MeshStandardMaterial({ 
            color: 0xffffff, 
            transparent: true, 
            opacity: 0.15, 
            depthWrite: false 
        });
        for (let i = 0; i < 20; i++) {
            const geom = new THREE.SphereGeometry(10 + Math.random() * 15, 8, 8);
            const mesh = new THREE.Mesh(geom, cloudMat);
            mesh.position.set(Math.random() * 1000 - 500, 20 + Math.random() * 30, -100 - Math.random() * 200);
            this.scene.add(mesh);
            this.clouds.push({ mesh, speed: 0.05 + Math.random() * 0.1 });
        }

        // 3. Particles (Birds/Scraps)
        const particleCount = 100;
        const particleGeom = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        for (let i = 0; i < particleCount * 3; i++) {
            positions[i] = (Math.random() - 0.5) * 400;
        }
        particleGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const particleMat = new THREE.PointsMaterial({ 
            color: 0xecf0f1, 
            size: 0.5, 
            transparent: true, 
            opacity: 0.4 
        });
        this.particlesMesh = new THREE.Points(particleGeom, particleMat);
        this.scene.add(this.particlesMesh);
        this.particles = Array.from({ length: particleCount }, () => ({
            x: (Math.random() - 0.5) * 400,
            y: (Math.random() - 0.5) * 40,
            z: -100 - Math.random() * 200,
            speed: 0.2 + Math.random() * 0.5
        }));
    }

    update(playerX) {
        // Parallax for mountains
        for (const m of this.mountains) {
            m.mesh.position.x = -playerX * (m.depth * 0.001);
        }

        // Clouds
        for (const c of this.clouds) {
            c.mesh.position.x += c.speed;
            if (c.mesh.position.x > 500) c.mesh.position.x = -500;
        }

        // Particles
        const pos = this.particlesMesh.geometry.attributes.position.array;
        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];
            p.x += p.speed;
            if (p.x > 200) p.x = -200;
            pos[i * 3] = p.x;
            pos[i * 3 + 1] = p.y;
            pos[i * 3 + 2] = p.z;
        }
        this.particlesMesh.geometry.attributes.position.needsUpdate = true;
    }
}

class TextureGenerator {
    static createWoodTexture(baseColor) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = `#${baseColor.toString(16).padStart(6, '0')}`;
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = `rgba(0,0,0,0.2)`;
        ctx.lineWidth = 2;
        for (let i = 0; i < 20; i++) {
            ctx.beginPath();
            let x = Math.random() * 256;
            ctx.moveTo(x, 0);
            ctx.bezierCurveTo(x + 20, 85, x - 20, 170, x + 10, 256);
            ctx.stroke();
        }
        ctx.fillStyle = `rgba(255,255,255,0.05)`;
        for (let i = 0; i < 1000; i++) {
            ctx.fillRect(Math.random() * 256, Math.random() * 256, 1, 1);
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        return texture;
    }

    static createStoneTexture(baseColor) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = `#${baseColor.toString(16).padStart(6, '0')}`;
        ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 500; i++) {
            const size = Math.random() * 3;
            const grey = Math.floor(Math.random() * 50);
            ctx.fillStyle = `rgba(${grey},${grey},${grey},0.2)`;
            ctx.fillRect(Math.random() * 256, Math.random() * 256, size, size);
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        return texture;
    }

    static createClothTexture(baseColor) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = `#${baseColor.toString(16).padStart(6, '0')}`;
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = `rgba(0,0,0,0.1)`;
        ctx.lineWidth = 1;
        for (let i = 0; i < 256; i += 4) {
            ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        return texture;
    }

    static createThreadTexture(baseColor) {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = `#${baseColor.toString(16).padStart(6, '0')}`;
        ctx.fillRect(0, 0, 128, 128);
        ctx.lineWidth = 1;
        for (let i = 0; i < 40; i++) {
            ctx.strokeStyle = `rgba(255,255,255,0.2)`;
            ctx.beginPath(); ctx.moveTo(Math.random() * 128, Math.random() * 128); ctx.lineTo(Math.random() * 128, Math.random() * 128); ctx.stroke();
            ctx.strokeStyle = `rgba(0,0,0,0.1)`;
            ctx.beginPath(); ctx.moveTo(Math.random() * 128, Math.random() * 128); ctx.lineTo(Math.random() * 128, Math.random() * 128); ctx.stroke();
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        return texture;
    }
}

// --- Classes ---

class Player {
    constructor(scene, game) {
        this.scene = scene;
        this.game = game;
        this.mesh = new THREE.Group();
        this.parts = {};
        this.animTimer = 0;
        this.animState = 'idle';

        // Materials
        const bodyMat = new THREE.MeshStandardMaterial({ color: COLORS.thread, roughness: 0.8, transparent: true });
        const accentMat = new THREE.MeshStandardMaterial({ color: COLORS.sunset, roughness: 0.6 });
        const skinMat = new THREE.MeshStandardMaterial({ color: 0xffdbac, roughness: 0.5 });

        // 1. Body
        const bodyGeom = new THREE.CapsuleGeometry(0.35, 0.7, 4, 8);
        this.parts.body = new THREE.Mesh(bodyGeom, bodyMat);
        this.mesh.add(this.parts.body);

        // 2. Head & Hood
        this.parts.headGroup = new THREE.Group();
        this.parts.headGroup.position.y = 0.75;
        this.mesh.add(this.parts.headGroup);

        const headGeom = new THREE.SphereGeometry(0.25, 16, 16);
        this.parts.head = new THREE.Mesh(headGeom, skinMat);
        this.parts.headGroup.add(this.parts.head);

        const hoodGeom = new THREE.SphereGeometry(0.3, 16, 16);
        this.parts.hood = new THREE.Mesh(hoodGeom, accentMat);
        this.parts.hood.scale.set(1.05, 1.1, 1.05);
        this.parts.headGroup.add(this.parts.hood);

        // 3. Arms
        const armGeom = new THREE.CylinderGeometry(0.08, 0.08, 0.6);
        this.parts.armL = new THREE.Mesh(armGeom, bodyMat);
        this.parts.armL.position.set(-0.45, 0.2, 0);
        this.parts.armL.rotation.z = Math.PI / 4;
        this.mesh.add(this.parts.armL);

        this.parts.armR = new THREE.Mesh(armGeom, bodyMat);
        this.parts.armR.position.set(0.45, 0.2, 0);
        this.parts.armR.rotation.z = -Math.PI / 4;
        this.mesh.add(this.parts.armR);

        // 4. Legs
        const legGeom = new THREE.CylinderGeometry(0.1, 0.1, 0.6);
        this.parts.legL = new THREE.Mesh(legGeom, bodyMat);
        this.parts.legL.position.set(-0.2, -0.6, 0);
        this.mesh.add(this.parts.legL);

        this.parts.legR = new THREE.Mesh(legGeom, bodyMat);
        this.parts.legR.position.set(0.2, -0.6, 0);
        this.mesh.add(this.parts.legR);

        // 5. Kite Cloth
        const clothGeom = new THREE.PlaneGeometry(1, 1.5, 4, 4);
        const clothMat = new THREE.MeshStandardMaterial({ 
            map: TextureGenerator.createClothTexture(COLORS.thread),
            transparent: true, 
            opacity: 0.4, 
            side: THREE.DoubleSide 
        });
        this.parts.kite = new THREE.Mesh(clothGeom, clothMat);
        this.parts.kite.position.set(0, 0, -0.4);
        this.parts.kite.rotation.x = Math.PI / 2;
        this.mesh.add(this.parts.kite);

        // 6. Whip
        this.whipLength = 0;
        this.whipMaxLength = 3;
        this.whipState = 'idle'; // 'idle' | 'extending' | 'returning'
        this.whipTimer = 0;
        this.whipDirection = 1;
        this.whipCount = 0;

        this.whip = new THREE.Mesh(
            new THREE.CylinderGeometry(0.02, 0.02, 1),
            new THREE.MeshStandardMaterial({ 
                color: COLORS.sunset, 
                emissive: COLORS.sunset, 
                emissiveIntensity: 5 
            })
        );
        this.whip.rotation.z = Math.PI / 2;
        this.whip.visible = false;
        this.mesh.add(this.whip);

        // 7. Slide
        this.isSliding = false;
        this.slideTimer = 0;
        this.slideDuration = 60;
        this.slideSpeed = 0.25;
        this.isInvincible = false;
        this.invincibilityTimer = 0;

        this.scene.add(this.mesh);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;

        // Physics properties
        this.vel = new THREE.Vector3();
        this.onGround = false;
        this.jumpsLeft = 2;
        this.width = 0.7;
        this.height = 1.5;
        this.jumpRequested = false;
        this.jumpBuffer = 0;
        this.isGliding = false;
        this.hitTimer = 0; // For hit animation
        this.currentPlatform = null;
    }

    update(input, platforms, enemies, windZones = []) {
        // 0. Wind
        this.vel.x += (windZones.reduce((acc, wz) => {
            if (this.mesh.position.x >= wz.x1 && this.mesh.position.x <= wz.x2) {
                return acc + wz.force;
            }
            return acc;
        }, 0));

        // 1. Movement (Smooth acceleration/deceleration)
        const accel = PHYSICS.accel;
        const maxSpeed = PHYSICS.moveSpeed;
        if (input.left) {
            this.vel.x -= accel;
            if (this.vel.x < -maxSpeed) this.vel.x = -maxSpeed;
        } else if (input.right) {
            this.vel.x += accel;
            if (this.vel.x > maxSpeed) this.vel.x = maxSpeed;
        } else {
            this.vel.x *= PHYSICS.friction;
            if (Math.abs(this.vel.x) < 0.001) this.vel.x = 0;
        }

        // 2. Jump Buffer & Variable Jump Height
        if (input.jump) {
            this.jumpBuffer = 10;
        } else {
            this.jumpBuffer--;
        }

        if (this.jumpBuffer > 0 && !this.jumpRequested) {
            if (this.onGround) {
                this.vel.y = PHYSICS.jumpForce;
                this.onGround = false;
                this.jumpsLeft = 1;
                this.jumpBuffer = 0;
                this.jumpRequested = true;
            } else if (this.jumpsLeft > 0) {
                this.vel.y = PHYSICS.jumpForce * 0.8;
                this.jumpsLeft--;
                this.jumpBuffer = 0;
                this.jumpRequested = true;
            }
        }

        if (!input.jump) {
            if (this.jumpRequested && this.vel.y > 0) {
                this.vel.y *= 0.5; // Variable jump height
            }
            this.jumpRequested = false;
        }

        // 3. Gliding (2nd Jump)
        this.isGliding = (!this.onGround && this.jumpsLeft === 0);

        // 4. Slide (K)
        if (input.slide && !this.isSliding && this.whipState === 'idle') {
            this.isSliding = true;
            this.slideTimer = this.slideDuration;
            this.isInvincible = true;
        }

        if (this.isSliding) {
            this.slideTimer--;
            let moveDir = 1;
            if (input.left) moveDir = -1;
            else if (input.right) moveDir = 1;
            else if (this.vel.x < -0.01) moveDir = -1;
            else if (this.vel.x > 0.01) moveDir = 1;
            
            this.vel.x = moveDir * this.slideSpeed;

            if (this.slideTimer <= 0) {
                this.isSliding = false;
                this.isInvincible = false;
            }
        }

        // 5. Whip (J)
        if (input.attack && this.whipState === 'idle' && !this.isSliding) {
            this.whipState = 'extending';
            this.whipTimer = 15;
            this.whipDirection = (this.vel.x >= 0 ? 1 : (this.vel.x <= 0 ? -1 : 1));
            if (this.vel.x === 0) this.whipDirection = 1;
            
            this.whip.visible = true;
            this.whipLength = 0;
            this.whipCount = (this.whipCount % 3) + 1;
            if (this.whipCount === 3) this.whipMaxLength = 5; else this.whipMaxLength = 3;
        }

        if (this.whipState === 'extending') {
            this.whipTimer--;
            this.whipLength += 0.25;
            if (this.whipTimer <= 0 || this.whipLength >= this.whipMaxLength) {
                this.whipState = 'returning';
                this.whipTimer = 10;
            }
        } else if (this.whipState === 'returning') {
            this.whipTimer--;
            this.whipLength -= 0.25;
            if (this.whipTimer <= 0 || this.whipLength <= 0) {
                this.whipState = 'idle';
                this.whip.visible = false;
                this.whipLength = 0;
            }
        }

        if (this.whip.visible) {
            this.whip.scale.y = this.whipLength;
            this.whip.position.x = (this.whipLength / 2) * this.whipDirection;
        }

        // 6. Gravity & Physics
        let currentGravity = PHYSICS.gravity;
        if (this.isGliding) {
            currentGravity *= 0.3;
        }
        this.vel.y += currentGravity;

        // Apply velocity
        this.mesh.position.x += this.vel.x;
        this.mesh.position.y += this.vel.y;

        // 7. Collision with platforms
        this.onGround = false;
        this.currentPlatform = null;
        for (const p of platforms) {
            if (p.type === 'breakable' && p.broken) continue;

            // Side collision
            if (p.w < 2) {
                if (this.mesh.position.x + this.width/2 > p.x - p.w/2 &&
                    this.mesh.position.x - this.width/2 < p.x + p.w/2 &&
                    this.mesh.position.y - this.height/2 < p.y + p.h/2 &&
                    this.mesh.position.y + this.height/2 > p.y - p.h/2) {
                    
                    if (this.vel.x > 0) {
                        this.mesh.position.x = p.x - p.w/2 - this.width/2;
                    } else if (this.vel.x < 0) {
                        this.mesh.position.x = p.x + p.w/2 + this.width/2;
                    }
                    this.vel.x = 0;
                }
            }

            // Top collision (ground)
            if (this.mesh.position.x + this.width/2 > p.x - p.w/2 &&
                this.mesh.position.x - this.width/2 < p.x + p.w/2 &&
                this.mesh.position.y - this.height/2 > p.y - p.h/2 &&
                this.mesh.position.y - this.height/2 < p.y + p.h/2 + 0.1 &&
                this.vel.y <= 0) {
                
                this.mesh.position.y = p.y + p.h/2 + this.height/2;
                this.vel.y = 0;
                this.onGround = true;
                this.jumpsLeft = 2;
                this.isGliding = false;
                this.currentPlatform = p;

                // Handle platform-specific effects
                if (p.type === 'fall') {
                    p.timer = (p.timer || 0) + 0.1;
                    if (p.timer > 30) { // 30 frames (approx 0.5s)
                        p.isFalling = true;
                    }
                }
            }
        }

        if (this.onGround && this.currentPlatform) {
            this.mesh.position.x += this.currentPlatform.deltaX || 0;
            this.mesh.position.y += this.currentPlatform.deltaY || 0;
        }

        // 8. Collision with enemies
        if (this.whipState !== 'idle') {
            const tipX = this.mesh.position.x + (this.whipLength * this.whipDirection);
            const minX = Math.min(this.mesh.position.x, tipX);
            const maxX = Math.max(this.mesh.position.x, tipX);

            // Check breakable walls
            for (const p of platforms) {
                if (p.type === 'breakable' && !p.broken) {
                    if (p.x > minX - 0.5 && p.x < maxX + 0.5 &&
                        Math.abs(p.y - this.mesh.position.y) < p.h/2 + 0.5) {
                        p.broken = true;
                        p.mesh.visible = false;
                        if (this.game) this.game.triggerShake(0.3);
                    }
                }
            }

            for (const e of enemies) {
                if (e.mesh.position.x > minX - 0.5 && e.mesh.position.x < maxX + 0.5 &&
                    Math.abs(e.mesh.position.y - this.mesh.position.y) < 1.0) {
                    e.die();
                }
            }
        } else {
            for (const e of enemies) {
                const dist = this.mesh.position.distanceTo(e.mesh.position);
                if (dist < 1.0 && !this.isInvincible) {
                    const dir = new THREE.Vector3().subVectors(this.mesh.position, e.mesh.position).normalize();
                    state.hp--;
                    this.vel.x = dir.x * 0.3;
                    this.vel.y = 0.2;
                    this.invincibilityTimer = 60;
                    this.isInvincible = true;
                    this.hitTimer = 10; // Trigger hit animation
                    if (this.game) this.game.triggerShake(0.5);
                    if (state.hp <= 0) state.phase = 'gameOver';
                }
            }
        }

        if (this.invincibilityTimer > 0) {
            this.invincibilityTimer--;
            if (this.invincibilityTimer <= 0) {
                this.isInvincible = false;
            }
        }

        // 9. Fall off
        if (this.mesh.position.y < -10) {
            state.spools--;
            state.falls++;
            if (state.spools < 0) {
                state.spools = 0;
                state.hp--;
            }
            this.mesh.position.set(state.lastCheckpointPos.x, state.lastCheckpointPos.y, state.lastCheckpointPos.z);
            this.vel.set(0,0,0);
            this.invincibilityTimer = 60;
            this.isInvincible = true;
            if (state.hp <= 0) state.phase = 'gameOver';
        }

        // 10. Update state
        state.playerPos.x = this.mesh.position.x;
        state.playerPos.y = this.mesh.position.y;
        state.playerPos.z = this.mesh.position.z;

        // Animation Update
        this.animTimer += 0.15;
        if (this.hitTimer > 0) {
            this.hitTimer--;
            this.animState = 'hit';
        } else {
            if (this.isSliding) this.animState = 'sliding';
            else if (this.whipState !== 'idle') this.animState = 'whipping';
            else if (!this.onGround) this.animState = 'jumping';
            else if (Math.abs(this.vel.x) > 0.01) this.animState = 'running';
            else this.animState = 'idle';
        }
        this.applyAnimations();
    }

    applyAnimations() {
        const t = this.animTimer;

        // Reset limb/body states
        this.parts.armL.rotation.z = Math.PI / 4;
        this.parts.armR.rotation.z = -Math.PI / 4;
        this.parts.legL.rotation.x = 0;
        this.parts.legR.rotation.x = 0;
        this.parts.body.rotation.x = 0;
        this.parts.body.scale.set(1, 1, 1);
        this.parts.kite.visible = false;
        this.parts.kite.scale.set(1, 1, 1);

        if (this.animState === 'running') {
            const angle = Math.sin(t) * 0.5;
            this.parts.legL.rotation.x = angle;
            this.parts.legR.rotation.x = -angle;
            this.parts.armL.rotation.z = Math.PI / 4 - angle;
            this.parts.armR.rotation.z = -Math.PI / 4 + angle;
        } else if (this.animState === 'jumping') {
            this.parts.legL.rotation.x = -0.5;
            this.parts.legR.rotation.x = -0.5;
            this.parts.armL.rotation.z = Math.PI / 2;
            this.parts.armR.rotation.z = -Math.PI / 2;
            this.parts.kite.visible = true;
            this.parts.kite.scale.set(1.5, 2, 1.5);
        } else if (this.animState === 'sliding') {
            this.parts.body.rotation.x = -0.5;
            this.parts.legL.rotation.x = -1;
            this.parts.legR.rotation.x = -1;
            this.parts.armL.rotation.z = Math.PI / 2;
            this.parts.armR.rotation.z = -Math.PI / 2;
            this.parts.kite.visible = true;
            this.parts.kite.scale.set(0.5, 0.5, 0.5);
        } else if (this.animState === 'whipping') {
            const swing = Math.sin(this.whipTimer * 0.5) * 0.5;
            this.parts.armR.rotation.z = -Math.PI / 4 - swing;
            this.parts.armL.rotation.z = Math.PI / 4 + swing;
        } else if (this.animState === 'hit') {
            const shake = Math.sin(this.hitTimer * 0.8) * 0.2;
            this.mesh.rotation.z = shake;
            this.parts.body.scale.set(1.3, 0.7, 1.3);
        } else if (this.isInvincible && Math.floor(this.invincibilityTimer / 5) % 2 === 0) {
            this.parts.body.material.opacity = 0.5;
        } else { // idle
            this.parts.body.material.opacity = 1.0;
            const breathe = Math.sin(t * 0.5) * 0.02;
            this.parts.body.scale.set(1 + breathe, 1 - breathe, 1 + breathe);
        }
    }
}

class EnemyParticle {
    constructor(scene, pos, color, size) {
        this.scene = scene;
        const geom = new THREE.SphereGeometry(size, 4, 4);
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
        this.mesh = new THREE.Mesh(geom, mat);
        this.mesh.position.copy(pos);
        this.vel = new THREE.Vector3((Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2);
        this.life = 1.0;
        this.decay = 0.02 + Math.random() * 0.03;
        scene.add(this.mesh);
    }
    update() {
        this.mesh.position.add(this.vel);
        this.life -= this.decay;
        this.mesh.material.opacity = this.life;
        if (this.life <= 0) {
            this.scene.remove(this.mesh);
            return false;
        }
        return true;
    }
}

class Enemy {
    constructor(scene, x, y, type) {
        this.scene = scene;
        this.x = x;
        this.y = y;
        this.type = type;
        this.dead = false;
        this.isDying = false;
        this.deathTimer = 0;
        this.particles = [];
        this.mesh = new THREE.Group();
        this.mesh.position.set(x, y, 0);
        this.scene.add(this.mesh);
        if (this.type === 'boss') this.mesh.castShadow = true;
        this.initVisuals();
    }

    initVisuals() {
        if (this.type === 'lint') {
            const coreMat = new THREE.MeshStandardMaterial({ map: TextureGenerator.createThreadTexture(COLORS.enemy), roughness: 0.5 });
            const core = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8), coreMat);
            this.mesh.add(core);
            for (let i = 0; i < 15; i++) {
                const fuzz = new THREE.Mesh(new THREE.SphereGeometry(0.1, 4, 4), coreMat);
                fuzz.position.set((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8);
                this.mesh.add(fuzz);
            }
            this.velX = (Math.random() - 0.5) * 0.05;
            this.noiseTimer = Math.random() * 100;
        } else if (this.type === 'shuttle') {
            this.mesh.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: COLORS.sunset })));
            this.velX = 0.08;
            this.startX = this.x;
            this.timer = 0;
        } else if (this.type === 'spider') {
            const coreMat = new THREE.MeshStandardMaterial({ color: COLORS.enemy });
            this.mesh.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), coreMat));
            for (let i = 0; i < 6; i++) {
                const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6), coreMat);
                leg.rotation.z = Math.PI / 3 * (i % 3 === 0 ? 1 : -1);
                leg.rotation.x = Math.PI / 3 * (i < 3 ? 1 : -1);
                this.mesh.add(leg);
            }
            this.targetY = this.y;
            this.mesh.position.y = 10;
            this.thread = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
            this.thread.position.y = 5;
            this.mesh.add(this.thread);
        } else if (this.type === 'crow') {
            const mat = new THREE.MeshStandardMaterial({ color: 0x333333 });
            const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.8, 8), mat);
            mesh.rotation.x = Math.PI / 2;
            this.mesh.add(mesh);
            this.state = 'circling';
            this.timer = 0;
            this.mesh.position.y = 8;
        }
    }

    update(player) {
        if (this.dead) return;
        if (this.isDying) {
            this.deathTimer--;
            for (let i = this.particles.length - 1; i >= 0; i--) {
                if (!this.particles[i].update()) this.particles.splice(i, 1);
            }
            if (this.deathTimer <= 0) {
                this.dead = true;
                this.mesh.visible = false;
            }
            return;
        }

        if (this.type === 'lint') {
            const dx = player.mesh.position.x - this.mesh.position.x;
            this.noiseTimer += 0.1;
            this.mesh.position.x += (dx > 0 ? 1 : -1) * 0.03 + Math.sin(this.noiseTimer) * 0.01;
        } else if (this.type === 'shuttle') {
            this.timer += 0.05;
            this.mesh.position.x += this.velX;
            this.mesh.position.y += Math.sin(this.timer) * 0.02;
            if (Math.abs(this.mesh.position.x - this.startX) > 15) this.velX *= -1;
        } else if (this.type === 'spider') {
            if (this.mesh.position.y > this.targetY) {
                this.mesh.position.y -= 0.02;
                this.thread.scale.y = this.mesh.position.y;
                this.thread.position.y = this.mesh.position.y / 2;
            }
        } else if (this.type === 'crow') {
            this.timer += 0.05;
            if (this.state === 'circling') {
                this.mesh.position.x += Math.sin(this.timer) * 0.1;
                this.mesh.position.y += Math.cos(this.timer) * 0.05;
                if (this.timer > 100) this.state = 'diving';
            } else {
                const dir = new THREE.Vector3().subVectors(player.mesh.position, this.mesh.position).normalize();
                this.mesh.position.add(dir.multiplyScalar(0.15));
            }
        }
    }

    die() {
        if (this.dead || this.isDying) return;
        this.isDying = true;
        this.deathTimer = 30;
        this.createDeathParticles();
        state.defeated++;
    }

    createDeathParticles() {
        let color = COLORS.enemy;
        let size = 0.1;
        if (this.type === 'lint') { color = COLORS.enemy; size = 0.08; }
        else if (this.type === 'shuttle') { color = COLORS.sunset; size = 0.15; }
        else if (this.type === 'spider') { color = COLORS.enemy; size = 0.05; }
        else if (this.type === 'crow') { color = 0x333333; size = 0.1; }

        for (let i = 0; i < 15; i++) {
            this.particles.push(new EnemyParticle(this.scene, this.mesh.position, color, size));
        }
        if (this.type === 'spider' && this.thread) {
            this.thread.visible = false;
        }
    }
}

class Boss extends Enemy {
    constructor(scene, x, y) {
        super(scene, x, y, 'boss');
        this.maxHp = 100;
        this.hp = 100;
        this.phase = 1;
        this.phaseTimer = 0;
        this.bullets = [];
        this.armTimer = 0;
        this.armVisible = false;
        
        // 1. Main Frame Group
        this.frameGroup = new THREE.Group();
        this.mesh.add(this.frameGroup);

        const woodMat = new THREE.MeshStandardMaterial({ map: TextureGenerator.createWoodTexture(0x3d2b1f), roughness: 0.9 });
        
        // Pillars
        const pillarGeom = new THREE.CylinderGeometry(0.2, 0.2, 5);
        const p1 = new THREE.Mesh(pillarGeom, woodMat); p1.position.set(-1.5, 0, 0);
        const p2 = new THREE.Mesh(pillarGeom, woodMat); p2.position.set(1.5, 0, 0);
        const p3 = new THREE.Mesh(pillarGeom, woodMat); p3.position.set(-1.5, 2.5, 0);
        const p4 = new THREE.Mesh(pillarGeom, woodMat); p4.position.set(1.5, 2.5, 0);
        this.frameGroup.add(p1, p2, p3, p4);
        this.pillars = [p1, p2, p3, p4];

        // Beams
        const beamGeom = new THREE.BoxGeometry(3.5, 0.3, 0.3);
        const b1 = new THREE.Mesh(beamGeom, woodMat); b1.position.set(0, -2.5, 0);
        const b2 = new THREE.Mesh(beamGeom, woodMat); b2.position.set(0, 2.5, 0);
        const b3 = new THREE.Mesh(beamGeom, woodMat); b3.position.set(0, 0, 0);
        this.frameGroup.add(b1, b2, b3);
        this.beams = [b1, b2, b3];

        // 2. Thread Bundles
        this.threads = [];
        const threadGeom = new THREE.CylinderGeometry(0.05, 0.05, 4);
        const threadMat = new THREE.MeshStandardMaterial({ map: TextureGenerator.createThreadTexture(COLORS.thread), roughness: 0.5 });
        for (let i = 0; i < 12; i++) {
            const t = new THREE.Mesh(threadGeom, threadMat);
            t.position.set((Math.random() - 0.5) * 2.5, 0, 0);
            this.frameGroup.add(t);
            this.threads.push(t);
        }

        // 3. Shuttle Arm
        this.shuttleArm = new THREE.Group();
        const shuttleGeom = new THREE.BoxGeometry(1.5, 0.4, 0.4);
        const shuttleMat = new THREE.MeshStandardMaterial({ color: COLORS.sunset });
        const shuttleMesh = new THREE.Mesh(shuttleGeom, shuttleMat);
        shuttleMesh.position.set(0, -0.2, 0);
        this.shuttleArm.add(shuttleMesh);
        this.shuttleArm.position.set(0, 0, 0);
        this.mesh.add(this.shuttleArm);
        this.armTimer = 0;

        // 4. Eyes
        const eyeGeom = new THREE.SphereGeometry(0.3, 16, 16);
        this.eyeMat = new THREE.MeshStandardMaterial({ 
            color: 0xff0000, 
            emissive: 0xff0000, 
            emissiveIntensity: 1 
        });
        this.eyeL = new THREE.Mesh(eyeGeom, this.eyeMat);
        this.eyeL.position.set(-0.5, 1, 1.5);
        this.eyeR = new THREE.Mesh(eyeGeom, this.eyeMat);
        this.eyeR.position.set(0.5, 1, 1.5);
        this.mesh.add(this.eyeL, this.eyeR);
    }

    update(player) {
        this.phaseTimer++;
        const hpRatio = this.hp / this.maxHp;

        // Visual degradation
        this.updateVisuals(hpRatio);

        if (this.phase === 1) {
            if (this.phaseTimer % 60 === 0) this.shootBullet(player);
            if (hpRatio < 0.66) this.phase = 2;
        } else if (this.phase === 2) {
            if (this.phaseTimer % 180 === 0) { this.armVisible = true; this.armTimer = 0; }
            if (this.armVisible) {
                this.armTimer += 0.05;
                this.shuttleArm.rotation.z = Math.sin(this.armTimer) * 2;
                if (this.armTimer > Math.PI * 2) {
                    this.armVisible = false;
                    this.shuttleArm.rotation.z = 0;
                }
                const armWorldPos = new THREE.Vector3();
                this.shuttleArm.getWorldPosition(armWorldPos);
                if (player.mesh.position.distanceTo(armWorldPos) < 1.5) {
                    state.hp--;
                    player.hitTimer = 10;
                    if (player.game) player.game.triggerShake(0.8);
                }
            }
            if (hpRatio < 0.33) this.phase = 3;
        } else if (this.phase === 3) {
            // Flickering eyes
            const flicker = Math.random() > 0.1 ? 1 : 0;
            this.eyeMat.color.set(flicker ? 0xffffff : 0x440000);
            this.eyeMat.emissive.set(flicker ? 0xffffff : 0x440000);
            if (this.phaseTimer % 120 === 0) {
                this.eyeMat.emissiveIntensity = 10;
                setTimeout(() => this.eyeMat.emissiveIntensity = 1, 100);
            }
        }

        // Bullets
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.mesh.position.add(b.vel);
            if (b.mesh.position.distanceTo(player.mesh.position) < 1.0) {
                state.hp--;
                player.hitTimer = 10;
                this.bullets.splice(i, 1);
                this.scene.remove(b.mesh);
            } else if (b.mesh.position.y < -5 || b.mesh.position.x > 300) {
                this.bullets.splice(i, 1);
                this.scene.remove(b.mesh);
            }
        }
        state.bossHp = this.hp;
    }

    updateVisuals(ratio) {
        // Phase 2: Some threads and beams gone
        if (ratio < 0.66) {
            for (let i = 0; i < this.threads.length; i++) {
                if (i % 3 === 0) this.threads[i].visible = false;
            }
            if (this.beams[1].visible) this.beams[1].visible = false;
        } else {
            for (let i = 0; i < this.threads.length; i++) this.threads[i].visible = true;
            this.beams[1].visible = true;
        }

        // Phase 3: More destruction
        if (ratio < 0.33) {
            for (let i = 0; i < this.pillars.length; i++) {
                if (i % 2 === 0) this.pillars[i].visible = false;
            }
            for (let i = 0; i < this.threads.length; i++) {
                if (i % 2 !== 0) this.threads[i].visible = false;
            }
        } else {
            for (let i = 0; i < this.pillars.length; i++) this.pillars[i].visible = true;
        }
    }

    shootBullet(player) {
        const bGeom = new THREE.SphereGeometry(0.2, 8, 8);
        const bMat = new THREE.MeshBasicMaterial({ color: COLORS.sunset });
        const bMesh = new THREE.Mesh(bGeom, bMat);
        bMesh.position.copy(this.mesh.position);
        this.scene.add(bMesh);
        const dir = new THREE.Vector3().subVectors(player.mesh.position, this.mesh.position).normalize();
        this.bullets.push({ mesh: bMesh, vel: dir.multiplyScalar(0.2) });
    }

    die() { super.die(); state.phase = 'victory'; }
}

class Game {
    constructor() {
        this.shakeIntensity = 0;
        this.setupScene();
        this.setupLights();
        this.setupPostProcessing();
        this.setupInput();
        
        this.player = null;
        this.enemies = [];
        this.platforms = [];
        this.checkpoints = [];
        this.checkpointMeshes = [];
        this.spools = [];
        this.spoolsMeshes = [];
        this.goalMeshes = [];
        this.goal = null;
        this.windZones = [];
        this.backgroundManager = null;
        
        this.initLevel();
        this.animate();

        window.addEventListener('keydown', (e) => this.handleKey(e, true));
        window.addEventListener('keyup', (e) => this.handleKey(e, false));
        window.addEventListener('mousedown', () => this.handleClick());
        window.addEventListener('keydown', (e) => { if(e.key === 'Enter') this.handleClick(); });
    }

    setupScene() {
        this.renderer = new THREE.WebGLRenderer({
            canvas: document.getElementById('game-canvas'),
            antialias: true
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMappingExposure = 0.8;

        window.__game.renderer = this.renderer;

        this.scene = new THREE.Scene();
        this.scene.background = null; 
        this.scene.fog = new THREE.FogExp2(COLORS.fog, 0.02);
        window.__game.scene = this.scene;

        this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 2, 10);
        this.camera.lookAt(0, 0, 0);
        window.__game.camera = this.camera;

        this.sky = new Sky();
        this.sky.scale.setScalar(450000);
        this.scene.add(this.sky);

        this.backgroundManager = new BackgroundManager(this.scene, this.camera);

        this.gameGroup = new THREE.Group();
        this.scene.add(this.gameGroup);
    }

    setupLights() {
        const sunPos = new THREE.Vector3().set(50, 5, 50);
        this.sky.material.uniforms['sunPosition'].value.copy(sunPos);
        this.sky.material.uniforms['turbidity'].value = 10;
        this.sky.material.uniforms['rayleigh'].value = 3;
        this.sky.material.uniforms['mieCoefficient'].value = 0.005;
        this.sky.material.uniforms['mieDirectionalG'].value = 0.7;

        const ambient = new THREE.HemisphereLight(0xe67e22, 0x2c3e50, 1.2);
        this.scene.add(ambient);

        const sun = new THREE.DirectionalLight(0xffaa00, 1.5);
        sun.position.copy(sunPos);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 2048;
        sun.shadow.mapSize.height = 2048;
        sun.shadow.camera.left = -50;
        sun.shadow.camera.right = 50;
        sun.shadow.camera.top = 50;
        sun.shadow.camera.bottom = -50;
        sun.shadow.camera.near = 0.1;
        sun.shadow.camera.far = 500;
        this.scene.add(sun);
    }

    triggerShake(intensity) {
        this.shakeIntensity = intensity;
    }

    setupPostProcessing() {
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));

        const bloomPass = new UnrealBloomPass(
            new THREE.Vector2(window.innerWidth, window.innerHeight),
            0.6, // strength
            0.4, // radius
            1.5  // threshold
        );
        this.composer.addPass(bloomPass);

        this.composer.addPass(new SMAAPass(this.renderer));
        this.composer.addPass(new OutputPass());
    }

    setupInput() {
        this.input = { left: false, right: false, jump: false, attack: false, slide: false };
    }

    handleKey(e, isDown) {
        if (state.phase !== 'play') {
            if (isDown) {
                if (state.phase === 'title' || state.phase === 'victory') {
                    this.handleClick();
                } else if (state.phase === 'gameOver') {
                    if (e.key === 'Enter') {
                        this.resetStage(true);
                    } else if (e.key.toLowerCase() === 'r') {
                        this.resetStage(false);
                    } else if (e.key === 'Escape') {
                        this.resetGame();
                    }
                }
            }
            return;
        }
        if (e.key === 'a' || e.key === 'ArrowLeft') this.input.left = isDown;
        if (e.key === 'd' || e.key === 'ArrowRight') this.input.right = isDown;
        if (e.key === 'w' || e.key === ' ' || e.key === 'ArrowUp') this.input.jump = isDown;
        if (e.key === 'j') this.input.attack = isDown;
        if (e.key === 'k') this.input.slide = isDown;
    }

    handleClick() {
        if (state.phase === 'title') {
            state.phase = 'play';
            document.getElementById('title-screen').classList.add('hidden');
            document.getElementById('hud').classList.remove('hidden');
            document.getElementById('game-over').classList.add('hidden');
            document.getElementById('victory-screen').classList.add('hidden');
            this.showAnnouncement(`STAGE ${state.stage}`);
        } else if (state.phase === 'gameOver') {
            this.resetStage(true);
        } else if (state.phase === 'victory') {
            this.resetGame();
        }
    }

    showAnnouncement(text) {
        const el = document.getElementById('announcement');
        if (!el) return;
        el.innerText = text;
        el.classList.remove('hidden');
        el.classList.remove('announcement-anim');
        void el.offsetWidth; // trigger reflow
        el.classList.add('announcement-anim');
        setTimeout(() => {
            el.classList.add('hidden');
        }, 3000);
    }

    resetStage(fromCheckpoint) {
        if (fromCheckpoint) {
            // We'll set position after initLevel
        } else {
            state.hp = state.maxHp;
            state.spools = 0;
            state.defeated = 0;
            state.falls = 0;
            state.playerPos = { x: 0, y: 0, z: 0 };
            state.lastCheckpointPos = { x: 0, y: 5, z: 0 };
        }
        
        state.phase = 'play';
        document.getElementById('game-over').classList.add('hidden');
        document.getElementById('hud').classList.remove('hidden');
        this.initLevel();

        if (fromCheckpoint) {
            this.player.mesh.position.set(state.lastCheckpointPos.x, state.lastCheckpointPos.y, state.lastCheckpointPos.z);
            this.player.vel.set(0, 0, 0);
            state.hp = state.maxHp;
        } else {
            this.player.mesh.position.set(0, 5, 0);
            this.player.vel.set(0, 0, 0);
        }

        this.showAnnouncement(fromCheckpoint ? "CONTINUED" : "RESTARTED");
    }

    resetGame() {
        state.phase = 'title';
        state.hp = 5;
        state.defeated = 0;
        state.spools = 0;
        state.falls = 0;
        state.playerPos = { x: 0, y: 0, z: 0 };
        state.lastCheckpointPos = { x: 0, y: 5, z: 0 };
        state.stage = 1;
        document.getElementById('title-screen').classList.remove('hidden');
        document.getElementById('game-over').classList.add('hidden');
        document.getElementById('victory-screen').classList.add('hidden');
        document.getElementById('hud').classList.add('hidden');
        this.initLevel();
    }

    initLevel() {
        // Clear only game objects
        while(this.gameGroup.children.length > 0){ 
            this.gameGroup.remove(this.gameGroup.children[0]); 
        }

        const stageData = STAGES[state.stage];
        this.platforms = [];
        this.enemies = [];
        this.checkpoints = [];
        this.checkpointMeshes = [];
        this.spools = [];
        this.spoolsMeshes = [];
        this.goalMeshes = [];
        this.windZones = stageData.windZones;

        // Create Platforms
        for (const d of stageData.platData) {
            const platform = { ...d }; // Clone to avoid mutating STAGES
            const geom = new THREE.BoxGeometry(platform.w, platform.h, 2);
            let mat;
            if (platform.type === 'breakable') {
                mat = new THREE.MeshStandardMaterial({ map: TextureGenerator.createWoodTexture(COLORS.sunset), roughness: 0.6 });
            } else {
                mat = new THREE.MeshStandardMaterial({ map: TextureGenerator.createStoneTexture(COLORS.ground), roughness: 0.8 });
            }
            const mesh = new THREE.Mesh(geom, mat);
            mesh.position.set(platform.x, platform.y, 0);
            mesh.receiveShadow = true;
            this.gameGroup.add(mesh);
            
            const p = { ...platform, mesh: mesh, deltaX: 0, deltaY: 0, broken: false };
            if (p.type === 'sway') {
                p.baseX = p.baseX;
                p.range = p.range;
                p.speed = p.speed;
            } else if (p.type === 'float') {
                p.baseY = p.baseY;
                p.range = p.range;
                p.speed = p.speed;
            }
            this.platforms.push(p);
        }

        // Create Checkpoints
        for (const d of stageData.cpData) {
            const group = new THREE.Group();
            const ringGeom = new THREE.TorusGeometry(1, 0.1, 16, 32);
            const ringMat = new THREE.MeshStandardMaterial({ color: COLORS.sunset, emissive: COLORS.sunset, emissiveIntensity: 5 });
            const ring = new THREE.Mesh(ringGeom, ringMat);
            group.add(ring);
            
            const spokeGeom = new THREE.BoxGeometry(2, 0.05, 0.05);
            const spoke = new THREE.Mesh(spokeGeom, ringMat);
            group.add(spoke);

            group.position.set(d.x, d.y, 0);
            this.gameGroup.add(group);
            this.checkpointMeshes.push(group);
            this.checkpoints.push({ x: d.x, y: d.y, lit: false, mesh: group });

            const light = new THREE.PointLight(COLORS.sunset, 15, 10);
            light.position.set(d.x, d.y + 2, 0);
            this.scene.add(light);
        }

        // Create Spools
        for (const d of stageData.spoolData) {
            const geom = new THREE.SphereGeometry(0.3, 16, 16);
            const mat = new THREE.MeshStandardMaterial({ color: COLORS.gold, emissive: COLORS.gold, emissiveIntensity: 5 });
            const mesh = new THREE.Mesh(geom, mat);
            mesh.position.set(d.x, d.y, 0);
            this.gameGroup.add(mesh);
            this.spools.push({ x: d.x, y: d.y });
            this.spoolsMeshes.push(mesh);
        }

        // Create Goal
        const goalData = stageData.goal;
        const goalGeom = new THREE.CylinderGeometry(2, 2, 0.5, 32);
        const goalMat = new THREE.MeshStandardMaterial({ color: COLORS.ground, emissive: COLORS.sunset, emissiveIntensity: 0.5 });
        const goalMesh = new THREE.Mesh(goalGeom, goalMat);
        goalMesh.position.set(goalData.x, goalData.y, 0);
        goalMesh.rotation.x = Math.PI / 2;
        this.gameGroup.add(goalMesh);
        this.goalMeshes.push(goalMesh);
        this.goal = goalData;

        // Create Enemies
        for (const d of stageData.enemyData) {
            if (d.type === 'boss') {
                this.enemies.push(new Boss(this.gameGroup, d.x, d.y));
                state.phase = 'boss';
            } else {
                this.enemies.push(new Enemy(this.gameGroup, d.x, d.y, d.type));
            }
        }

        // Create Player
        this.player = new Player(this.gameGroup, this);
        this.player.mesh.position.set(state.lastCheckpointPos.x, state.lastCheckpointPos.y, state.lastCheckpointPos.z);
    }

    updateHUD() {
        document.getElementById('hud-stage').innerText = `STAGE ${state.stage}`;
        document.getElementById('hud-gold').innerText = `金の糸巻き: ${state.spools}`;
        document.getElementById('hud-defeated').innerText = `倒した数: ${state.defeated}`;
        
        const hpFill = document.getElementById('hud-hp-fill');
        const hpText = document.getElementById('hud-hp-text');
        if (hpFill) {
            const percent = (state.hp / state.maxHp) * 100;
            hpFill.style.width = `${percent}%`;
        }
        if (hpText) {
            hpText.innerText = state.hp;
        }

        const bossContainer = document.getElementById('hud-boss-hp-container');
        if (state.phase === 'boss') {
            bossContainer.classList.remove('hidden');
            const bossFill = document.getElementById('hud-boss-hp-fill');
            if (bossFill) bossFill.style.width = `${(state.bossHp / 100) * 100}%`;
            const bossText = document.getElementById('hud-boss-hp-text');
            if (bossText) bossText.innerText = Math.ceil(state.bossHp);
        } else {
            bossContainer.classList.add('hidden');
        }

        if (state.phase === 'victory') {
            document.getElementById('hud-stage').innerText = "STAGE CLEAR!";
        }
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        if (state.phase === 'title') {
            // Camera slowly scrolls over Stage 1
            this.camera.position.x += 0.02;
            if (this.camera.position.x > 150) this.camera.position.x = 0;
            this.camera.lookAt(this.camera.position.x + 10, 2, 0);
            
            if (this.player) this.player.mesh.visible = false;
        } else if (state.phase === 'play') {
            if (this.player) this.player.mesh.visible = true;
            if (this.backgroundManager) this.backgroundManager.update(this.player.mesh.position.x);
            // Update moving platforms
            for (const p of this.platforms) {
                p.deltaX = 0;
                p.deltaY = 0;
                const time = Date.now() * 0.002 * (p.speed || 1);
                if (p.type === 'sway') {
                    const oldX = p.x;
                    p.x = p.baseX + Math.sin(time) * p.range;
                    p.deltaX = p.x - oldX;
                    p.mesh.position.x = p.x;
                } else if (p.type === 'float') {
                    const oldY = p.y;
                    p.y = p.baseY + Math.sin(time) * p.range;
                    p.deltaY = p.y - oldY;
                    p.mesh.position.y = p.y;
                }
            }

            this.player.update(this.input, this.platforms, this.enemies, this.windZones);
            for (const e of this.enemies) e.update(this.player);
            this.enemies = this.enemies.filter(e => !e.dead);
            state.enemiesAlive = this.enemies.length;

            // Checkpoints
            for (const cp of this.checkpoints) {
                if (!cp.lit) {
                    const dist = this.player.mesh.position.distanceTo(new THREE.Vector3(cp.x, cp.y, 0));
                    if (dist < 1.5) {
                        cp.lit = true;
                        state.lastCheckpointPos = { x: cp.x, y: cp.y + 1, z: 0 };
                        cp.mesh.children.forEach(child => {
                            if (child.material) {
                                child.material.emissiveIntensity = 10;
                            }
                        });
                    }
                }
            }
            for (const cpMesh of this.checkpointMeshes) {
                cpMesh.rotation.z += 0.02;
            }

            // Spools
            for (let i = this.spools.length - 1; i >= 0; i--) {
                const s = this.spools[i];
                const dist = this.player.mesh.position.distanceTo(new THREE.Vector3(s.x, s.y, 0));
                if (dist < 1.0) {
                    state.spools++;
                    this.gameGroup.remove(this.spoolsMeshes[i]);
                    this.spools.splice(i, 1);
                    this.spoolsMeshes.splice(i, 1);
                }
            }

            // Goal
            const goalDist = this.player.mesh.position.distanceTo(new THREE.Vector3(this.goal.x, this.goal.y, 0));
            if (goalDist < 2.0) {
                if (state.stage < 4) {
                    state.stage++;
                    this.initLevel();
                    this.showAnnouncement(`STAGE ${state.stage}`);
                } else {
                    state.phase = 'victory';
                    this.showAnnouncement("STAGE CLEAR!");
                }
            }

            // Camera follow
            const lookAheadFactor = 5;
            const targetCamX = this.player.mesh.position.x + (this.player.vel.x * lookAheadFactor);
            const targetCamY = this.player.mesh.position.y + 2;
            
            let targetCamZ = 10;
            if (state.phase === 'boss') {
                targetCamZ = 18; // Zoom out for boss
            }

            const lerpSpeed = 0.05;
            this.camera.position.x += (targetCamX - this.camera.position.x) * lerpSpeed;
            this.camera.position.y += (targetCamY - this.camera.position.y) * lerpSpeed;
            this.camera.position.z += (targetCamZ - this.camera.position.z) * lerpSpeed;

            // Apply shake
            if (this.shakeIntensity > 0) {
                this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
                this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
                this.shakeIntensity *= 0.9; // decay
                if (this.shakeIntensity < 0.01) this.shakeIntensity = 0;
            }

            this.camera.lookAt(this.player.mesh.position.x, this.player.mesh.position.y, 0);

            this.updateHUD();
        } else if (state.phase === 'gameOver' || state.phase === 'victory') {
            if (this.player) this.player.mesh.visible = false;
            document.getElementById('game-over').classList.toggle('hidden', state.phase !== 'gameOver');
            document.getElementById('victory-screen').classList.toggle('hidden', state.phase !== 'victory');
        }

        this.composer.render();
    }
}

new Game();
