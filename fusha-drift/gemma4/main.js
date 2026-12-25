import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

// --- Constants & Config ---
const COLORS = [
    0xFF4444, // Red
    0x44FF44, // Green
    0x4444FF, // Blue
    0xFFFF44, // Yellow
    0xFF44FF  // Pink
];

const COURSE_NAMES = ["果樹園の丘", "川沿いの崖", "風車の並ぶ尾根"];

window.HAT_TYPES = ['cone', 'box', 'sphere', 'cylinder', 'torus'];
window.TOTAL_RACERS = 8;
window.COURSE_LAPS = 3;
window.CHECKPOINT_COUNT = 20;

window.TOOL_TYPES = [
    '追い風の帆',
    'つむじ風の種',
    '綿毛の群れ',
    '風見の盾',
    '干し草の壁',
    '突風の輪'
];

// Terrain Config
window.TRACK_RADIUS = 100;
const TRACK_WIDTH = 16;
const GRASS_SLOWDOWN = 0.85;
const GRAVITY_STRENGTH = 20;

function getTerrainHeight(angle, courseIndex) {
    if (courseIndex === 0) { // Orchard Hill
        return Math.sin(angle * 1.5) * 4;
    } else if (courseIndex === 1) { // River Cliff
        return Math.sin(angle * 1.0) * 6;
    } else { // Windmill Ridge
        return Math.sin(angle * 2.5) * 12;
    }
}

function getTerrainBaseY(courseIndex) {
    if (courseIndex === 0) return 0;
    if (courseIndex === 1) return 0;
    return 30; // Windmill Ridge is high
}

function getTerrainSlope(angle, courseIndex) {
    const delta = 0.01;
    return (getTerrainHeight(angle + delta, courseIndex) - getTerrainHeight(angle, courseIndex)) / delta;
}

function isOnTrack(pos) {
    const dist = Math.sqrt(pos.x * pos.x + pos.z * pos.z);
    return dist >= window.TRACK_RADIUS - TRACK_WIDTH/2 && dist <= window.TRACK_RADIUS + TRACK_WIDTH/2;
}

// --- Sound Manager ---
class SoundManager {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.engineOsc = null;
        this.engineGain = null;
        this.screechOsc = null;
        this.screechGain = null;
    }

    init() {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.3;
        this.masterGain.connect(this.ctx.destination);
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    playEngine(speed) {
        if (!this.ctx) return;
        if (!this.engineOsc) {
            this.engineOsc = this.ctx.createOscillator();
            this.engineGain = this.ctx.createGain();
            this.engineOsc.type = 'sawtooth';
            this.engineOsc.connect(this.engineGain);
            this.engineGain.connect(this.masterGain);
            this.engineOsc.start();
        }
        const freq = 40 + (speed / 50) * 120;
        this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.1);
        this.engineGain.gain.setTargetAtTime(0.1 + (speed / 50) * 0.2, this.ctx.currentTime, 0.1);
    }

    stopEngine() {
        if (this.engineOsc) {
            this.engineOsc.stop();
            this.engineOsc = null;
        }
    }

    playScreech() {
        if (!this.ctx) return;
        if (!this.screechOsc) {
            this.screechOsc = this.ctx.createOscillator();
            this.screechGain = this.ctx.createGain();
            this.screechOsc.type = 'sawtooth';
            this.screechOsc.connect(this.screechGain);
            this.screechGain.connect(this.masterGain);
            this.screechOsc.start();
        }
        const freq = 800 + Math.random() * 400;
        this.screechOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.1);
        this.screechGain.gain.setTargetAtTime(0.05, this.ctx.currentTime, 0.1);
    }

    stopScreech() {
        if (this.screechOsc) {
            this.screechOsc.stop();
            this.screechOsc = null;
        }
    }

    playPickup() {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.2);
        osc.connect(gain);
        gain.connect(this.masterGain);
        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.2);
    }

    playTool() {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(440, this.ctx.currentTime + 0.3);
        osc.connect(gain);
        gain.connect(this.masterGain);
        gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.3);
    }

    playCollision() {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(150, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.3);
        osc.connect(gain);
        gain.connect(this.masterGain);
        gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.3);
    }

    playCount() {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, this.ctx.currentTime);
        osc.connect(gain);
        gain.connect(this.masterGain);
        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.2);
    }

    playGoal() {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1046.50, this.ctx.currentTime + 0.5);
        osc.connect(gain);
        gain.connect(this.masterGain);
        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.5);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.5);
    }
}

// --- State ---
let gameState = {
    phase: 'title', // 'title' | 'countdown' | 'race' | 'result'
    course: null,
    lap: 1,
    laps: COURSE_LAPS,
    position: 1,
    racers: [],
    finished: 0,
    timeMs: 0,
    speed: 0,
    item: null,
    itemsUsed: 0,
    drifting: false,
    wasDrifting: false,
    boosts: 0,
    falls: 0,
    playerPos: { x: 0, y: 0, z: 0 },
    pods: [],
    windmills: [],
    toolEffects: [],
    obstacles: []
};

let soundManager;

// --- Globals for __game ---
let renderer, scene, camera, composer, sunLight;

// --- UI Elements ---
const uiTitle = document.getElementById('title-screen');
const uiCountdown = document.getElementById('countdown-screen');
const uiCountdownText = document.getElementById('countdown-text');
const uiResult = document.getElementById('result-screen');
const uiResultList = document.getElementById('result-list');
const uiHud = document.getElementById('hud');

class HUDManager {
    constructor() {
        this.uiHud = document.getElementById('hud');
        this.uiHudLapText = document.getElementById('hud-lap-text');
        this.uiHudLapBarFill = document.getElementById('hud-lap-bar-fill');
        this.uiHudPosText = document.getElementById('hud-pos-text');
        this.uiHudTimeText = document.getElementById('hud-time-text');
        this.uiHudSpeedText = document.getElementById('hud-speed-text');
        this.uiHudSpeedCanvas = document.getElementById('hud-speed-canvas');
        this.uiHudSpeedCtx = this.uiHudSpeedCanvas.getContext('2d');
        this.uiHudItemCanvas = document.getElementById('hud-item-canvas');
        this.uiHudItemCtx = this.uiHudItemCanvas.getContext('2d');
        this.uiHudMapCanvas = document.getElementById('hud-map-canvas');
        this.uiHudMapCtx = this.uiHudMapCanvas.getContext('2d');
        this.uiHudCenterNotice = document.getElementById('hud-center-notice');
        
        this.lastNoticeText = null;
    }

    update(gameState, dt) {
        if (gameState.phase !== 'race') {
            this.uiHud.style.display = 'none';
            return;
        }
        this.uiHud.style.display = 'block';

        // Lap & Position
        this.uiHudLapText.innerText = `${gameState.lap}/${gameState.laps}`;
        this.uiHudLapBarFill.style.width = `${(gameState.lap / gameState.laps) * 100}%`;
        this.uiHudPosText.innerText = `${gameState.position}位`;

        // Time
        const seconds = gameState.timeMs / 1000;
        const mins = Math.floor(seconds / 60);
        const secs = (seconds % 60).toFixed(2);
        this.uiHudTimeText.innerText = `${mins.toString().padStart(2, '0')}:${secs.padStart(5, '0')}`;

        // Speed
        this.drawSpeed(gameState.speed);
        this.uiHudSpeedText.innerText = `${Math.round(gameState.speed * 2)}`;

        // Item
        this.drawItem(gameState.item);

        // Map
        this.drawMap(gameState);

        // Notice
        if (gameState.lap === gameState.laps && gameState.lap > 1) {
            this.showNotice("LAST LAP!");
        } else {
            this.hideNotice();
        }
    }

    drawSpeed(speed) {
        const ctx = this.uiHudSpeedCtx;
        const w = this.uiHudSpeedCanvas.width;
        const h = this.uiHudSpeedCanvas.height;
        const cx = w / 2;
        const cy = h / 2;
        const radius = 40;

        ctx.clearRect(0, 0, w, h);

        // Gauge background
        ctx.beginPath();
        ctx.arc(cx, cy, radius, Math.PI * 0.8, Math.PI * 2.2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 5;
        ctx.stroke();

        // Speed arc
        const maxSpeed = 50;
        const currentSpeed = Math.min(speed * 2, maxSpeed);
        const angle = Math.PI * 0.8 + (currentSpeed / maxSpeed) * (Math.PI * 1.4);

        ctx.beginPath();
        ctx.arc(cx, cy, radius, Math.PI * 0.8, angle);
        ctx.strokeStyle = '#44FF44';
        ctx.lineWidth = 5;
        ctx.stroke();

        // Needle
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, -2);
        ctx.lineTo(radius - 5, 0);
        ctx.lineTo(0, 2);
        ctx.fillStyle = 'white';
        ctx.fill();
        ctx.restore();
    }

    drawItem(itemName) {
        const ctx = this.uiHudItemCtx;
        const w = this.uiHudItemCanvas.width;
        const h = this.uiHudItemCanvas.height;
        ctx.clearRect(0, 0, w, h);

        if (!itemName) return;

        ctx.save();
        ctx.translate(w / 2, h / 2);
        
        ctx.fillStyle = 'white';
        if (itemName === '追い風の帆') {
            ctx.beginPath();
            ctx.moveTo(-10, 10); ctx.lineTo(10, 0); ctx.lineTo(-10, -10);
            ctx.fill();
        } else if (itemName === 'つむじ風の種') {
            ctx.beginPath();
            for(let i=0; i<10; i++) {
                const r = i * 1.5;
                const a = i * 0.8;
                ctx.lineTo(Math.cos(a)*r, Math.sin(a)*r);
            }
            ctx.stroke();
        } else if (itemName === '綿毛の群れ') {
            for(let i=0; i<5; i++) {
                ctx.beginPath();
                ctx.arc(Math.sin(i)*10, Math.cos(i)*10, 3, 0, Math.PI*2);
                ctx.fill();
            }
        } else if (itemName === '風見の盾') {
            ctx.fillRect(-10, -10, 20, 20);
        } else if (itemName === '干し草の壁') {
            ctx.fillRect(-12, -8, 24, 16);
        } else if (itemName === '突風の輪') {
            ctx.beginPath();
            ctx.arc(0, 0, 12, 0, Math.PI*2);
            ctx.lineWidth = 3;
            ctx.stroke();
        }
        ctx.restore();
    }

    drawMap(gameState) {
        const ctx = this.uiHudMapCtx;
        const w = this.uiHudMapCanvas.width;
        const h = this.uiHudMapCanvas.height;
        const cx = w / 2;
        const cy = h / 2;
        const radius = 60;

        ctx.clearRect(0, 0, w, h);

        // Background circle
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Draw track line
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Draw racers
        gameState.racers.forEach((r, i) => {
            const angle = Math.atan2(r.pos.z, r.pos.x);
            const dist = Math.sqrt(r.pos.x * r.pos.x + r.pos.z * r.pos.z);
            
            const mapDist = (dist / TRACK_RADIUS) * radius;
            const mapX = cx + Math.cos(angle) * mapDist;
            const mapY = cy + Math.sin(angle) * mapDist;

            ctx.beginPath();
            ctx.arc(mapX, mapY, i === 0 ? 5 : 3, 0, Math.PI * 2);
            ctx.fillStyle = i === 0 ? '#FF4444' : 'rgba(255,255,255,0.7)';
            ctx.fill();
            
            if (i === 0) {
                ctx.strokeStyle = 'white';
                ctx.lineWidth = 1;
                ctx.stroke();
            }
        });
    }

    showNotice(text) {
        if (this.lastNoticeText === text) return;
        this.lastNoticeText = text;
        this.uiHudCenterNotice.innerText = text;
        this.uiHudCenterNotice.style.opacity = 1;
        setTimeout(() => {
            this.uiHudCenterNotice.style.opacity = 0;
            this.lastNoticeText = null;
        }, 2000);
    }

    hideNotice() {
        this.uiHudCenterNotice.style.opacity = 0;
        this.lastNoticeText = null;
    }
}

let hudManager;

// --- Functions ---

function createCanvasTexture(width, height, drawFn) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    drawFn(ctx, width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
}

function handleStart() {
    if (soundManager) soundManager.resume();
    if (gameState.phase === 'title') startCountdown();
    else if (gameState.phase === 'result') resetGame();
}

function startCountdown() {
    gameState.phase = 'countdown';
    uiTitle.style.display = 'none';
    uiResult.style.display = 'none';
    uiCountdown.style.display = 'block';
    
    let count = 3;
    uiCountdownText.innerText = count;
    if (soundManager) soundManager.playCount();
    
    const timer = setInterval(() => {
        count--;
        if (count > 0) {
            uiCountdownText.innerText = count;
            if (soundManager) soundManager.playCount();
        } else if (count === 0) {
            uiCountdownText.innerText = "GO!";
            if (soundManager) soundManager.playCount();
        } else {
            clearInterval(timer);
            uiCountdown.style.display = 'none';
            startRace();
        }
    }, 1000);
}

function startRace() {
    gameState.phase = 'race';
    uiHud.style.display = 'flex';
    gameState.timeMs = 0;
    gameState.finished = 0;
    gameState.lap = 1;
    if (soundManager) soundManager.playCount();
    
    gameState.racers.forEach(r => r.reset());
}

function resetGame() {
    gameState.phase = 'title';
    uiResult.style.display = 'none';
    uiTitle.style.display = 'block';
    uiHud.style.display = 'none';
    if (soundManager) soundManager.stopEngine();
    if (soundManager) soundManager.stopScreech();
    initCourse();
    gameState.toolEffects = [];
    gameState.racers.forEach(r => r.reset());
}

// --- Scenery Classes ---

class CollisionEffect {
    constructor(scene, position) {
        this.scene = scene;
        this.position = position.clone();
        this.active = true;
        this.timer = 0.5;

        const particleCount = 12;
        const particleGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const velocities = new Float32Array(particleCount * 3);

        for (let i = 0; i < particleCount; i++) {
            positions[i * 3] = 0;
            positions[i * 3 + 1] = 0;
            positions[i * 3 + 2] = 0;
            
            const speed = 2 + Math.random() * 3;
            const angle = Math.random() * Math.PI * 2;
            velocities[i * 3] = Math.cos(angle) * speed;
            velocities[i * 3 + 1] = Math.random() * 2;
            velocities[i * 3 + 2] = Math.sin(angle) * speed;
        }

        particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        particleGeo.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));

        const particleMat = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.2,
            transparent: true,
            opacity: 0.8
        });

        this.points = new THREE.Points(particleGeo, particleMat);
        this.points.position.copy(this.position);
        this.scene.add(this.points);
    }

    update(dt) {
        this.timer -= dt;
        const positions = this.points.geometry.attributes.position.array;
        const velocities = this.points.geometry.attributes.velocity.array;

        for (let i = 0; i < positions.length / 3; i++) {
            positions[i * 3] += velocities[i * 3] * dt;
            positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
            positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
        }
        this.points.geometry.attributes.position.needsUpdate = true;
        this.points.material.opacity = this.timer / 0.5;

        if (this.timer <= 0) {
            this.scene.remove(this.points);
            return false;
        }
        return true;
    }
}

class Rock {
    constructor(scene, position, radius) {
        this.scene = scene;
        this.position = position;
        this.radius = radius;

        const rockGeo = new THREE.IcosahedronGeometry(radius, 1);
        const rockMat = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.9 });
        this.mesh = new THREE.Mesh(rockGeo, rockMat);
        this.mesh.position.copy(position);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        this.scene.add(this.mesh);
    }
}

class Windmill {

    constructor(scene, position) {
        this.scene = scene;
        this.group = new THREE.Group();
        this.group.position.copy(position);

        const towerGeo = new THREE.CylinderGeometry(1.5, 2.5, 15, 8);
        const towerMat = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
        const tower = new THREE.Mesh(towerGeo, towerMat);
        tower.position.y = 7.5;
        tower.castShadow = true;
        this.group.add(tower);

        this.blades = new THREE.Group();
        this.blades.position.y = 15;
        this.group.add(this.blades);

        const bladeGeo = new THREE.BoxGeometry(0.5, 8, 0.1);
        const bladeMat = new THREE.MeshStandardMaterial({ color: 0xDDDDDD, side: THREE.DoubleSide });
        for (let i = 0; i < 4; i++) {
            const blade = new THREE.Mesh(bladeGeo, bladeMat);
            blade.rotation.z = (i * Math.PI) / 2;
            blade.position.y = 4;
            this.blades.add(blade);
        }

        this.scene.add(this.group);
    }

    update(dt) {
        this.blades.rotation.z += dt * 1.5;
    }
}

class Fence {
    constructor(scene, position, rotationY, scale = 1) {
        this.scene = scene;
        this.group = new THREE.Group();
        this.group.position.copy(position);
        this.group.rotation.y = rotationY;
        this.group.scale.setScalar(scale);

        const postGeo = new THREE.BoxGeometry(0.2, 1.2, 0.2);
        const railGeo = new THREE.BoxGeometry(3, 0.1, 0.1);
        const mat = new THREE.MeshStandardMaterial({ color: 0x553311 });

        for (let i = -1; i <= 1; i++) {
            const post = new THREE.Mesh(postGeo, mat);
            post.position.x = i * 2;
            post.position.y = 0.6;
            post.castShadow = true;
            this.group.add(post);
        }
        const rail1 = new THREE.Mesh(railGeo, mat);
        rail1.position.set(0, 0.8, 0);
        this.group.add(rail1);
        const rail2 = new THREE.Mesh(railGeo, mat);
        rail2.position.set(0, 0.4, 0);
        this.group.add(rail2);

        this.radius = 2.5;
        this.scene.add(this.group);
    }
}

// --- Input ---
const keys = {};
window.addEventListener('keydown', (e) => { 
    keys[e.code] = true; 
    if(e.code === 'Enter') handleStart(); 
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('mousedown', handleStart);

// --- Classes ---

class SeedPod {
    constructor(scene, position) {
        this.scene = scene;
        this.position = position;
        this.active = true;
        this.respawnTimer = 0;

        this.group = new THREE.Group();
        this.group.position.copy(position);

        // Acorn shape: Green bottom, Gold top
        const bottomGeo = new THREE.SphereGeometry(0.4, 12, 12);
        const bottomMat = new THREE.MeshStandardMaterial({ color: 0x228B22, emissive: 0x114411 });
        const bottom = new THREE.Mesh(bottomGeo, bottomMat);
        bottom.position.y = -0.2;
        this.group.add(bottom);

        const topGeo = new THREE.SphereGeometry(0.45, 12, 12);
        const topMat = new THREE.MeshStandardMaterial({ color: 0xFFD700, emissive: 0x554400 });
        const top = new THREE.Mesh(topGeo, topMat);
        top.position.y = 0.1;
        this.group.add(top);

        this.scene.add(this.group);
    }

    update(dt) {
        if (!this.active) {
            this.respawnTimer -= dt;
            if (this.respawnTimer <= 0) {
                this.active = true;
                this.group.visible = true;
            }
            return;
        }

        this.group.rotation.y += dt * 2;
        this.group.position.y = Math.sin(performance.now() * 0.005) * 0.2 + 0.3;
    }

    pickUp() {
        this.active = false;
        this.group.visible = false;
        this.respawnTimer = 4.0;
    }
}

class SailEffect {
    constructor(kart) {
        this.kart = kart;
        this.group = new THREE.Group();
        this.group.position.set(0, 0.5, -0.5);
        
        const sailGeo = new THREE.PlaneGeometry(1.2, 1.8);
        const sailMat = new THREE.MeshStandardMaterial({ 
            color: 0xffffff, 
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.8
        });
        this.mesh = new THREE.Mesh(sailGeo, sailMat);
        this.mesh.rotation.x = Math.PI / 2;
        this.group.add(this.mesh);
        
        this.kart.group.add(this.group);
        this.timer = 3.0;
    }
    update(dt) {
        this.timer -= dt;
        const scale = 1.0 + Math.sin(performance.now() * 0.01) * 0.1;
        this.mesh.scale.set(scale, scale, scale);
        if (this.timer <= 0) {
            this.kart.group.remove(this.group);
            return false;
        }
        return true;
    }
}

class WhirlwindEffect {
    constructor(scene, position) {
        this.scene = scene;
        this.position = position.clone();
        this.active = true;
        this.timer = 8.0;

        const particleCount = 100;
        const particleGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const colors = new Float32Array(particleCount * 3);
        const sizes = new Float32Array(particleCount);

        for (let i = 0; i < particleCount; i++) {
            positions[i * 3] = 0;
            positions[i * 3 + 1] = Math.random() * 3;
            positions[i * 3 + 2] = 0;
            
            const color = Math.random() > 0.5 ? new THREE.Color(0x8B4513) : new THREE.Color(0x228B22);
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
            
            sizes[i] = Math.random() * 0.2 + 0.1;
        }

        particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        particleGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

        const particleMat = new THREE.ShaderMaterial({
            uniforms: {
                time: { value: 0 }
            },
            vertexShader: `
                attribute float size;
                attribute vec3 color;
                varying vec3 vColor;
                uniform float time;
                void main() {
                    vColor = color;
                    vec3 pos = position;
                    float angle = time * 5.0 + position.y * 2.0;
                    float radius = position.y * 0.5 + sin(time + position.y) * 0.5;
                    pos.x = cos(angle) * radius;
                    pos.z = sin(angle) * radius;
                    pos.y += sin(time * 2.0 + position.y) * 0.5;
                    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
                    gl_PointSize = size * (300.0 / -mvPosition.z);
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: `
                varying vec3 vColor;
                void main() {
                    float dist = length(gl_PointCoord - vec2(0.5));
                    if (dist > 0.5) discard;
                    gl_FragColor = vec4(vColor, 1.0 - dist * 2.0);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });

        this.points = new THREE.Points(particleGeo, particleMat);
        this.points.position.copy(this.position);
        this.scene.add(this.points);
    }

    update(dt) {
        this.timer -= dt;
        this.points.material.uniforms.time.value += dt;
        if (this.timer <= 0) {
            this.scene.remove(this.points);
            return false;
        }
        return true;
    }
}

class DandelionEffect {
    constructor(scene, position, direction) {
        this.scene = scene;
        this.position = position.clone();
        this.direction = direction.clone().normalize();
        this.active = true;
        this.timer = 5.0;

        const particleCount = 50;
        const particleGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const velocities = new Float32Array(particleCount * 3);

        for (let i = 0; i < particleCount; i++) {
            positions[i * 3] = 0;
            positions[i * 3 + 1] = 0;
            positions[i * 3 + 2] = 0;
            
            velocities[i * 3] = (Math.random() - 0.5) * 0.5;
            velocities[i * 3 + 1] = Math.random() * 0.5;
            velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
        }

        particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        particleGeo.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));

        const particleMat = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.2,
            transparent: true,
            opacity: 0.6
        });

        this.points = new THREE.Points(particleGeo, particleMat);
        this.points.position.copy(this.position);
        this.scene.add(this.points);
    }

    update(dt) {
        this.timer -= dt;
        const positions = this.points.geometry.attributes.position.array;
        const velocities = this.points.geometry.attributes.velocity.array;

        for (let i = 0; i < positions.length / 3; i++) {
            positions[i * 3] += (velocities[i * 3] + this.direction.x * 0.5) * dt;
            positions[i * 3 + 1] += (velocities[i * 3 + 1] + 0.1) * dt; // drift up
            positions[i * 3 + 2] += (velocities[i * 3 + 2] + this.direction.z * 0.5) * dt;
        }
        this.points.geometry.attributes.position.needsUpdate = true;

        if (this.timer <= 0) {
            this.scene.remove(this.points);
            return false;
        }
        return true;
    }
}

class WeatherVaneEffect {
    constructor(kart) {
        this.kart = kart;
        this.group = new THREE.Group();
        this.group.position.set(0, 1.2, 0);
        
        const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8);
        const poleMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa });
        const pole = new THREE.Mesh(poleGeo, poleMat);
        this.group.add(pole);

        const vaneGeo = new THREE.BoxGeometry(0.4, 0.1, 0.1);
        const vaneMat = new THREE.MeshStandardMaterial({ 
            color: 0xffffff, 
            emissive: 0xffffff, 
            emissiveIntensity: 2.0 
        });
        const vane = new THREE.Mesh(vaneGeo, vaneMat);
        vane.position.y = 0.2;
        this.group.add(vane);

        this.kart.group.add(this.group);
        this.timer = 6.0;
    }
    update(dt) {
        this.timer -= dt;
        this.group.rotation.y += dt * 10.0;
        if (this.timer <= 0) {
            this.kart.group.remove(this.group);
            return false;
        }
        return true;
    }
}

class HayBaleEffect {
    constructor(scene, position) {
        this.scene = scene;
        this.position = position.clone();
        this.active = true;
        this.timer = 10.0;

        const baleGeo = new THREE.BoxGeometry(1.5, 1.0, 1.0);
        const baleMat = new THREE.MeshStandardMaterial({ 
            map: createCanvasTexture(256, 256, (ctx, w, h) => {
                ctx.fillStyle = '#edc9af';
                ctx.fillRect(0, 0, w, h);
                ctx.strokeStyle = '#c4a484';
                ctx.lineWidth = 2;
                for(let i=0; i<20; i++) {
                    ctx.beginPath();
                    ctx.moveTo(Math.random()*w, 0);
                    ctx.lineTo(Math.random()*w, h);
                    ctx.stroke();
                }
            })
        });
        this.mesh = new THREE.Mesh(baleGeo, baleMat);
        this.mesh.position.copy(this.position);
        this.mesh.castShadow = true;
        this.scene.add(this.mesh);
    }
    update(dt) {
        this.timer -= dt;
        if (this.timer <= 0) {
            this.scene.remove(this.mesh);
            return false;
        }
        return true;
    }
}

class GustRingEffect {
    constructor(scene, position) {
        this.scene = scene;
        this.position = position.clone();
        this.active = true;
        this.timer = 2.0;
        this.radius = 0;

        const particleCount = 100;
        const particleGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const colors = new Float32Array(particleCount * 3);

        for (let i = 0; i < particleCount; i++) {
            const angle = (i / particleCount) * Math.PI * 2;
            positions[i * 3] = Math.cos(angle);
            positions[i * 3 + 1] = Math.sin(angle);
            positions[i * 3 + 2] = 0;
            
            colors[i * 3] = 1;
            colors[i * 3 + 1] = 1;
            colors[i * 3 + 2] = 1;
        }

        particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const particleMat = new THREE.PointsMaterial({
            size: 0.5,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending
        });

        this.points = new THREE.Points(particleGeo, particleMat);
        this.points.position.copy(this.position);
        this.points.position.y += 0.5;
        this.scene.add(this.points);
    }
    update(dt) {
        this.timer -= dt;
        this.radius += dt * 20.0;
        this.points.scale.setScalar(this.radius);
        this.points.material.opacity = Math.max(0, 0.8 - (this.radius / 40.0));
        
        if (this.timer <= 0) {
            this.scene.remove(this.points);
            return false;
        }
        return true;
    }
}

class SplashEffect {
    constructor(scene, position) {
        this.scene = scene;
        this.position = position.clone();
        this.active = true;
        this.timer = 1.0;

        const particleCount = 30;
        const particleGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const velocities = new Float32Array(particleCount * 3);
        const colors = new Float32Array(particleCount * 3);

        for (let i = 0; i < particleCount; i++) {
            positions[i * 3] = position.x;
            positions[i * 3 + 1] = position.y;
            positions[i * 3 + 2] = position.z;
            
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 5 + 2;
            velocities[i * 3] = Math.cos(angle) * speed;
            velocities[i * 3 + 1] = Math.random() * 5 + 2;
            velocities[i * 3 + 2] = Math.sin(angle) * speed;

            const color = Math.random() > 0.5 ? new THREE.Color(0x8B4513) : new THREE.Color(0x228B22);
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
        }

        particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        particleGeo.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));
        particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const particleMat = new THREE.PointsMaterial({
            size: 0.3,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending,
            vertexColors: true
        });

        this.points = new THREE.Points(particleGeo, particleMat);
        this.scene.add(this.points);
    }

    update(dt) {
        this.timer -= dt;
        const positions = this.points.geometry.attributes.position.array;
        const velocities = this.points.geometry.attributes.velocity.array;

        for (let i = 0; i < positions.length / 3; i++) {
            positions[i * 3] += velocities[i * 3] * dt;
            positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
            positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
            velocities[i * 3 + 1] -= 15.0 * dt; // gravity
        }
        this.points.geometry.attributes.position.needsUpdate = true;

        if (this.timer <= 0) {
            this.scene.remove(this.points);
            return false;
        }
        return true;
    }
}

class Kart {
    constructor(index, isPlayer, scene) {
        this.index = index;
        this.isPlayer = isPlayer;
        this.isBot = !isPlayer;
        this.group = new THREE.Group();
        this.sparks = [];
        this.wheels = [];
        this.reset();
    }

    reset() {
        if (this.sparks) {
            this.sparks.forEach(s => { if (s.mesh) this.group.remove(s.mesh); });
            this.sparks = [];
        }
        this.totalProgress = 0;
        this.lap = 1;
        this.speed = 0;
        this.facingAngle = 0;
        this.movementAngle = 0;
        this.driftTimer = 0;
        this.driftStage = 0;
        this.boostTimer = 0;
        this.boostStage = 0;
        this.drifting = false;
        this.pos = new THREE.Vector3();
        this.targetPos = new THREE.Vector3();
        this.finishedFlag = false;
        this.item = null;
        this.shieldTimer = 0;
        this.itemsUsed = 0;
        this.skill = 0.5 + Math.random() * 1.0;
        this.timeMs = 0;
        this.progress = 0;
        this.checkpointIndex = -1;
        this.lastCheckpointPos = new THREE.Vector3();
        this.isFalling = false;
        this.fallTimer = 0;
        this.effects = [];
        this.updatePosition();
        this.group.position.copy(this.pos);
        this.group.rotation.set(0, 0, 0);
    }

    lerpAngle(a, b, t) {
        let delta = b - a;
        while (delta < -Math.PI) delta += Math.PI * 2;
        while (delta > Math.PI) delta -= Math.PI * 2;
        return a + delta * t;
    }

    createSparks() {
        if (this.sparks) this.sparks.forEach(s => { if (s.mesh) this.group.remove(s.mesh); });
        this.sparks = [];
        const particleCount = 15;
        const particleGeo = new THREE.SphereGeometry(0.1, 4, 4);
        const particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        for (let i = 0; i < particleCount; i++) {
            const p = new THREE.Mesh(particleGeo, particleMat.clone());
            p.visible = false;
            this.group.add(p);
            this.sparks.push({ mesh: p, velocity: new THREE.Vector3(), life: 0 });
        }
    }

    updateSparks(dt) {
        const colors = [0xffffff, 0xffaa00, 0xff4400, 0xffffff];
        const color = colors[this.driftStage];
        this.sparks.forEach(s => {
            if (s.mesh && s.life > 0) {
                s.life -= dt;
                s.mesh.position.add(s.velocity.clone().multiplyScalar(dt));
                s.mesh.visible = s.life > 0;
            } else if (s.mesh && this.drifting && this.driftStage > 0) {
                s.life = 0.1 + Math.random() * 0.2;
                s.mesh.visible = true;
                s.mesh.material.color.setHex(color);
                s.mesh.position.set(Math.random() * 0.4 - 0.2, -0.1, Math.random() * 0.4 - 0.2);
                const speed = 2 + Math.random() * 4;
                const sideAngle = this.facingAngle + (Math.random() > 0.5 ? Math.PI/2 : -Math.PI/2);
                s.velocity.set(Math.cos(sideAngle) * speed, Math.random() * 2 - 1, Math.sin(sideAngle) * speed);
            }
        });
    }

    setupMesh(scene) {
        const colorIdx = this.index % COLORS.length;
        const color = COLORS[colorIdx];
        const hatType = HAT_TYPES[this.index % HAT_TYPES.length];

        // Chassis
        const chassisGeo = new THREE.BoxGeometry(1.0, 0.4, 1.8);
        const chassisMat = new THREE.MeshStandardMaterial({ color });
        const chassis = new THREE.Mesh(chassisGeo, chassisMat);
        chassis.castShadow = true;
        this.group.add(chassis);

        // Wheels
        const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
        const wheelPositions = [
            [-0.6, -0.1, 0.7], [0.6, -0.1, 0.7],
            [-0.6, -0.1, -0.7], [0.6, -0.1, -0.7]
        ];
        this.wheels = [];
        wheelPositions.forEach(pos => {
            const wheel = new THREE.Mesh(wheelGeo, wheelMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(...pos);
            wheel.castShadow = true;
            this.group.add(wheel);
            this.wheels.push(wheel);
        });

        // Driver
        const bodyGeo = new THREE.CapsuleGeometry(0.2, 0.5, 4, 8);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffdbac });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.set(0, 0.5, 0);
        body.castShadow = true;
        this.group.add(body);

        // Hat
        let hat;
        const hatMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
        if (hatType === 'cone') {
            hat = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.4, 12), hatMat);
        } else if (hatType === 'box') {
            hat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), hatMat);
        } else if (hatType === 'sphere') {
            hat = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), hatMat);
        } else if (hatType === 'cylinder') {
            hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.4, 12), hatMat);
        } else { // torus
            hat = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.05, 8, 12), hatMat);
        }
        hat.position.set(0, 1.0, 0);
        hat.castShadow = true;
        this.group.add(hat);

        this.createSparks();
    }

    updatePosition() {
        const radius = TRACK_RADIUS;
        const angle = this.movementAngle;
        const y = getTerrainHeight(angle);
        this.pos.set(
            Math.cos(angle) * radius,
            y + 0.3,
            Math.sin(angle) * radius
        );
        
        const lookAhead = 0.01;
        const targetAngle = angle + lookAhead;
        const targetY = getTerrainHeight(targetAngle);
        this.targetPos.set(
            Math.cos(targetAngle) * radius,
            targetY + 0.3,
            Math.sin(targetAngle) * radius
        );
    }

    update(dt, course, racers) {
        // 1. Checkpoint update
        const currentCheckpointIndex = Math.floor(this.progress * CHECKPOINT_COUNT);
        if (currentCheckpointIndex !== this.checkpointIndex) {
            this.checkpointIndex = currentCheckpointIndex;
            const angle = this.progress * Math.PI * 2;
            this.lastCheckpointPos.set(
                Math.cos(angle) * TRACK_RADIUS,
                getTerrainHeight(angle) + 0.5,
                Math.sin(angle) * TRACK_RADIUS
            );
        }

        // 2. Falling detection
        if (!this.isFalling && !this.finishedFlag) {
            const terrainY = getTerrainHeight(this.movementAngle);
            if (!isOnTrack(this.pos) && this.pos.y < terrainY - 1.5) {
                this.isFalling = true;
                this.fallTimer = 2.0;
                gameState.falls++;
                const splash = new SplashEffect(this.scene, this.pos.clone());
                this.effects.push(splash);
            }
        }

        // 3. Respawn logic
        if (this.isFalling) {
            this.fallTimer -= dt;
            this.pos.y -= 10.0 * dt; // Fall down
            if (this.fallTimer <= 0) {
                this.isFalling = false;
                this.pos.copy(this.lastCheckpointPos);
                this.speed = 0;
                this.progress = this.checkpointIndex / CHECKPOINT_COUNT;
                this.movementAngle = this.progress * Math.PI * 2;
                this.facingAngle = this.movementAngle;
            }
        }

        // 4. Update effects
        for (let i = this.effects.length - 1; i >= 0; i--) {
            if (!this.effects[i].update(dt)) {
                this.effects.splice(i, 1);
            }
        }

        if (this.isFalling) {
            this.updatePosition();
            this.group.position.copy(this.pos);
            this.updateSparks(dt);
            return;
        }

        if (this.isPlayer) {
            // Accel/Brake
            if (keys['KeyW'] || keys['ArrowUp']) this.speed += 35 * dt;
            else if (keys['KeyS'] || keys['ArrowDown']) this.speed -= 60 * dt;
            else this.speed *= 0.98;
            this.speed = Math.min(this.speed, 50);
            if (this.speed < 0) this.speed = 0;

            // Steering (facingAngle)
            const steeringSensitivity = 2.5 / (1 + (this.speed / 25));
            if (keys['KeyA'] || keys['ArrowLeft']) this.facingAngle -= steeringSensitivity * dt;
            if (keys['KeyD'] || keys['ArrowRight']) this.facingAngle += steeringSensitivity * dt;

            // Drift
            const isTurning = keys['KeyA'] || keys['ArrowLeft'] || keys['KeyD'] || keys['ArrowRight'];
            const isDriftingNow = (keys['ShiftLeft'] || keys['ShiftRight']) && isTurning;

            if (isDriftingNow) {
                this.drifting = true;
                this.driftTimer += dt;
                if (this.driftTimer > 3.0) this.driftStage = 3;
                else if (this.driftTimer > 2.0) this.driftStage = 2;
                else if (this.driftTimer > 1.0) this.driftStage = 1;
                else this.driftStage = 0;
                this.movementAngle = this.lerpAngle(this.movementAngle, this.facingAngle, 0.5 * dt);
            } else {
                if (this.driftTimer > 0) {
                    if (this.driftStage > 0) {
                        this.boostTimer = this.driftStage * 0.5;
                        this.boostStage = this.driftStage;
                    }
                    this.driftTimer = 0;
                    this.driftStage = 0;
                }
                this.drifting = false;
                this.movementAngle = this.lerpAngle(this.movementAngle, this.facingAngle, 2.0 * dt);
            }

            // Grass/Slope
            if (!isOnTrack(this.pos)) this.speed *= (1 - (1 - GRASS_SLOWDOWN) * dt * 10);
            this.speed += getTerrainSlope(this.facingAngle) * GRAVITY_STRENGTH * dt;

            // Boost
            if (this.boostTimer > 0) this.boostTimer -= dt;
            const boostMultiplier = this.boostTimer > 0 ? (1 + this.boostStage * 0.3) : 1;

            // Shield
            if (this.shieldTimer > 0) {
                this.shieldTimer -= dt;
                if (!this.shieldMesh) {
                    const shieldGeo = new THREE.SphereGeometry(1.5, 16, 16);
                    const shieldMat = new THREE.MeshBasicMaterial({ 
                        color: 0x00ffff, 
                        transparent: true, 
                        opacity: 0.2, 
                        side: THREE.BackSide 
                    });
                    this.shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
                    this.group.add(this.shieldMesh);
                }
                this.shieldMesh.material.opacity = 0.2 + Math.sin(performance.now() * 0.01) * 0.1;
            } else {
                if (this.shieldMesh) {
                    this.group.remove(this.shieldMesh);
                    this.shieldMesh = null;
                }
            }

            // Progress
            const circumference = Math.PI * 2 * TRACK_RADIUS;
            const progressDelta = ((this.speed * boostMultiplier) / circumference) * dt * 10;
            this.progress += progressDelta;
            this.movementAngle = this.progress * Math.PI * 2;

            if (this.progress >= 1) {
                this.progress -= 1;
                this.lap++;
                if (this.lap > COURSE_LAPS) this.finish();
            }
            if (this.progress < 0) this.progress = 0;

            // Visuals
            let roll = 0;
            if (keys['KeyA'] || keys['ArrowLeft']) roll = 0.25;
            if (keys['KeyD'] || keys['ArrowRight']) roll = -0.25;
            this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, roll, 0.1);
            const slope = getTerrainSlope(this.facingAngle);
            let targetPitch = -slope * 0.5;
            if (keys['KeyW'] || keys['ArrowUp']) targetPitch -= 0.1;
            if (keys['KeyS'] || keys['ArrowDown']) targetPitch += 0.1;
            this.group.rotation.x = THREE.MathUtils.lerp(this.group.rotation.x, targetPitch, 0.1);
            
            this.updateSparks(dt);
            this.updatePosition();
            this.group.position.copy(this.pos);
            this.group.lookAt(this.targetPos);

            // Use Tool
            if (keys['KeyE']) {
                this.useTool(racers);
                if (this.isPlayer && soundManager) soundManager.playTool();
            }

        } else {
            // Bot
            const baseSpeed = 30 + (this.index * 1.2);
            this.speed = baseSpeed * (0.95 + Math.random() * 0.1 * this.skill);
            
            const targetRadius = TRACK_RADIUS + Math.sin(this.progress * Math.PI * 2 * 2 + this.index) * (TRACK_WIDTH * 0.2);
            const targetAngle = this.progress * Math.PI * 2;
            
            let obstacle = null;
            let minDist = 8;
            racers.forEach(r => {
                if (r !== this && !r.finishedFlag) {
                    const d = this.pos.distanceTo(r.pos);
                    if (d < minDist) {
                        const angleToR = Math.atan2(r.pos.z - this.pos.z, r.pos.x - this.pos.x);
                        let diff = Math.abs(this.facingAngle - angleToR);
                        while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
                        if (diff < Math.PI / 2) {
                            minDist = d;
                            obstacle = r;
                        }
                    }
                }
            });

            let targetFacing = targetAngle;
            if (obstacle) {
                targetFacing = obstacle.facingAngle + (Math.random() > 0.5 ? Math.PI/2 : -Math.PI/2);
            }

            this.facingAngle = this.lerpAngle(this.facingAngle, targetFacing, 2.0 * this.skill * dt);
            this.movementAngle = this.lerpAngle(this.movementAngle, this.facingAngle, 1.5 * dt);
            
            const pathCircumference = Math.PI * 2 * targetRadius;
            this.progress += (this.speed / pathCircumference) * dt * 10;

            if (this.progress >= 1) {
                this.progress -= 1;
                this.lap++;
                if (this.lap > COURSE_LAPS) this.finish();
            }
            if (this.progress < 0) this.progress = 0;

            if (this.speed < 5) this.speed += 10 * dt;

            if (this.item && Math.random() < 0.01 * this.skill) {
                this.useTool(racers);
            }

            this.drifting = false;
            this.driftStage = 0;
            this.boostTimer = 0;
            this.boostStage = 0;
            this.updatePosition();
            this.group.position.copy(this.pos);
            this.group.lookAt(this.targetPos);
            this.updateSparks(dt);
        }
    }

    useTool(racers) {
        if (!this.item) return;
        if (this.itemsUsed >= 5) return;

        // Spawn effect
        if (this.item === '追い風の帆') {
            this.createSailEffect();
        } else if (this.item === 'つむじ風の種') {
            gameState.toolEffects.push(new WhirlwindEffect(scene, this.pos));
        } else if (this.item === '綿毛の群れ') {
            const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(this.group.quaternion);
            gameState.toolEffects.push(new DandelionEffect(scene, this.pos.clone().add(dir.multiplyScalar(5)), dir));
        } else if (this.item === '風見の盾') {
            this.createWeatherVaneEffect();
            this.shieldTimer = 6.0;
        } else if (this.item === '干し草の壁') {
            for(let i=0; i<3; i++) {
                const offset = new THREE.Vector3(Math.sin(i * 2) * 2, 0, Math.cos(i * 2) * 2);
                gameState.toolEffects.push(new HayBaleEffect(scene, this.pos.clone().add(offset)));
            }
        } else if (this.item === '突風の輪') {
            gameState.toolEffects.push(new GustRingEffect(scene, this.pos));
        }

        let target = null;
        let minDist = Infinity;
        if (racers) {
            racers.forEach(r => {
                if (r !== this) {
                    const d = this.pos.distanceTo(r.pos);
                    if (d < minDist) {
                        minDist = d;
                        target = r;
                    }
                }
            });
        }

        if (target) {
            const angleToTarget = Math.atan2(target.pos.z - this.pos.z, target.pos.x - this.pos.x);
            let diff = Math.abs(this.facingAngle - angleToTarget);
            while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
            
            if (diff < Math.PI / 2) {
                console.log(`${this.isPlayer ? 'Player' : 'Bot ' + this.index} throws item forward!`);
            } else {
                console.log(`${this.isPlayer ? 'Player' : 'Bot ' + this.index} drops item behind!`);
            }
        }

        this.itemsUsed++;
        if (this.isPlayer) gameState.itemsUsed++;
        if (this.isPlayer) gameState.item = null;
        this.item = null;
    }

    createSailEffect() {
        if (this.sailEffect) this.group.remove(this.sailEffect.group);
        this.sailEffect = new SailEffect(this);
        this.group.add(this.sailEffect.group);
    }

    createWeatherVaneEffect() {
        if (this.weatherVaneEffect) this.group.remove(this.weatherVaneEffect.group);
        this.weatherVaneEffect = new WeatherVaneEffect(this);
        this.group.add(this.weatherVaneEffect.group);
    }

    finish() {
        if (this.finishedFlag) return;
        this.finishedFlag = true;
        gameState.finished++;
    }
}

// --- Course ---
function initCourse() {
    if (gameState.course) scene.remove(gameState.course);
    
    gameState.course = new THREE.Group();
    gameState.windmills = [];

    // 1. Textures
    const grassTex = createCanvasTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#228B22';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 1000; i++) {
            ctx.fillStyle = '#1a6b1a';
            ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
    });
    grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(100, 100);

    const roadTex = createCanvasTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#333333';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 500; i++) {
            ctx.fillStyle = '#3a3a3a';
            ctx.fillRect(Math.random() * w, Math.random() * h, 4, 4);
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(w / 2 - 5, 0, 10, h);
    });
    roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(50, 50);

    // 2. Ground
    const groundGeo = new THREE.PlaneGeometry(2000, 2000);
    const groundMat = new THREE.MeshStandardMaterial({ map: grassTex });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    gameState.course.add(ground);

    // 3. Road
    const segments = 128;
    const geometry = new THREE.BufferGeometry();
    const vertices = [];
    const indices = [];

    for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        const y = getTerrainHeight(angle);
        const rIn = TRACK_RADIUS - TRACK_WIDTH / 2;
        const rOut = TRACK_RADIUS + TRACK_WIDTH / 2;

        vertices.push(Math.cos(angle) * rIn, y, Math.sin(angle) * rIn);
        vertices.push(Math.cos(angle) * rOut, y, Math.sin(angle) * rOut);
    }

    for (let i = 0; i < segments; i++) {
        const v1 = i * 2;
        const v2 = i * 2 + 1;
        const v3 = (i + 1) * 2;
        const v4 = (i + 1) * 2 + 1;

        indices.push(v1, v2, v3);
        indices.push(v2, v4, v3);
    }

    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const trackMat = new THREE.MeshStandardMaterial({ map: roadTex, side: THREE.DoubleSide });
    const track = new THREE.Mesh(geometry, trackMat);
    track.receiveShadow = true;
    gameState.course.add(track);

    // 4. Scenery: Trees (InstancedMesh)
    const treeCount = 150;
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.5, 3, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5C4033 });
    const leafGeo = new THREE.IcosahedronGeometry(1.5, 1);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x228B22 });
    const treeInstanced = new THREE.InstancedMesh(leafGeo, leafMat, treeCount);
    const trunkInstanced = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    
    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = TRACK_RADIUS + 20 + Math.random() * 100;
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        const y = getTerrainHeight(angle);

        dummy.position.set(x, y + 1.5, z);
        dummy.updateMatrix();
        treeInstanced.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, y + 1.5, z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        trunkInstanced.setMatrixAt(i, dummy.matrix);
    }
    treeInstanced.castShadow = true;
    trunkInstanced.castShadow = true;
    gameState.course.add(treeInstanced);
    gameState.course.add(trunkInstanced);

    // 5. Scenery: Windmill
    const windmill = new Windmill(scene, new THREE.Vector3(TRACK_RADIUS + 40, 0, 0));
    gameState.windmills.push(windmill);

    // 6. Scenery: Fences
    for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2;
        const dist = TRACK_RADIUS + TRACK_WIDTH/2 + 1;
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        new Fence(scene, new THREE.Vector3(x, 0, z), angle + Math.PI/2);
    }

    // 7. Scenery: Mountains (Background)
    const mountainGeo = new THREE.ConeGeometry(100, 100, 4);
    const mountainMat = new THREE.MeshStandardMaterial({ color: 0x445566 });
    for (let i = 0; i < 5; i++) {
        const mountain = new THREE.Mesh(mountainGeo, mountainMat);
        const angle = (i / 5) * Math.PI * 2;
        mountain.position.set(Math.cos(angle) * 500, 0, Math.sin(angle) * 500);
        mountain.rotation.y = Math.random() * Math.PI;
        scene.add(mountain);
    }

    // 8. Scenery: Clouds
    const cloudGeo = new THREE.SphereGeometry(10, 8, 8);
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 20; i++) {
        const cloud = new THREE.Mesh(cloudGeo, cloudMat);
        cloud.position.set(Math.random() * 1000 - 500, 100 + Math.random() * 50, Math.random() * 1000 - 500);
        cloud.scale.set(Math.random() * 3 + 1, 0.5, Math.random() * 2 + 1);
        scene.add(cloud);
    }

    // 9. Seed Pods
    gameState.pods = [];
    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const pos = new THREE.Vector3(
            Math.cos(angle) * TRACK_RADIUS,
            1,
            Math.sin(angle) * TRACK_RADIUS
        );
        gameState.pods.push(new SeedPod(scene, pos));
    }

    scene.add(gameState.course);
}

// --- Main Loop ---

function init() {
    soundManager = new SoundManager();
    soundManager.init();
    hudManager = new HUDManager();
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB);
    scene.fog = new THREE.Fog(0x87CEEB, 100, 600);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.body.appendChild(renderer.domElement);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
    scene.add(ambientLight);

    sunLight = new THREE.DirectionalLight(0xffffff, 3.0);
    sunLight.position.set(50, 100, 50);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.left = -150;
    sunLight.shadow.camera.right = 150;
    sunLight.shadow.camera.top = 150;
    sunLight.shadow.camera.bottom = -150;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 1000;
    scene.add(sunLight);

    // Sky
    const sky = new Sky();
    sky.scale.setScalar(450000);
    scene.add(sky);
    const sun = new THREE.Vector3().copy(sunLight.position).normalize();
    sky.material.uniforms['sunPosition'].value.copy(sun);

    // Post-processing
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));

    const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.3, // strength
        0.4, // radius
        0.85 // threshold
    );
    composer.addPass(bloomPass);

    const smaaPass = new SMAAPass(renderer);
    composer.addPass(smaaPass);

    composer.addPass(new OutputPass());

    // Ground
    const groundGeo = new THREE.PlaneGeometry(2000, 2000);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x228B22 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    scene.add(ground);

    // Course & Racers
    initCourse();
    for (let i = 0; i < TOTAL_RACERS; i++) {
        gameState.racers.push(new Kart(i, i === 0, scene));
    }

    window.addEventListener('resize', onWindowResize);
    requestAnimationFrame(animate);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (composer) composer.setSize(window.innerWidth, window.innerHeight);
}

let lastTime = performance.now();
function animate() {
    requestAnimationFrame(animate);
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.1); // Cap dt to prevent jumps
    lastTime = now;

    if (gameState.phase === 'race') {
        if (keys['KeyR']) resetGame();
        gameState.timeMs += dt * 1000;
        
        // Update Pods
        gameState.pods.forEach(pod => pod.update(dt));

        // Update Windmills
        if (gameState.windmills) {
            gameState.windmills.forEach(w => w.update(dt));
        }

        gameState.racers.forEach(r => {
            r.update(dt, gameState.course, gameState.racers);

            // Check Pod Collision
            gameState.pods.forEach(pod => {
                if (pod.active) {
                    const dist = r.pos.distanceTo(pod.position);
                    if (dist < 2.0) {
                        pod.pickUp();
                        
                        // Item balancing: lower rank (higher rank number) gets better items
                        let item;
                        if (r.rank >= 6) {
                            const rand = Math.random();
                            if (rand < 0.4) item = '追い風の帆';
                            else if (rand < 0.8) item = '突風の輪';
                            else item = TOOL_TYPES[Math.floor(Math.random() * TOOL_TYPES.length)];
                        } else {
                            item = TOOL_TYPES[Math.floor(Math.random() * TOOL_TYPES.length)];
                        }
                        r.item = item;

                        if (r.isPlayer) {
                            gameState.item = r.item;
                            if (soundManager) soundManager.playPickup();
                        }
                    }
                }
            });

            // Check Tool Collision
            gameState.toolEffects.forEach(effect => {
                if (r.shieldTimer > 0) return;
                if (effect instanceof WhirlwindEffect) {
                    if (r.pos.distanceTo(effect.position) < 4.0) {
                        r.facingAngle += 0.2;
                        r.speed *= 0.95;
                        if (r.isPlayer && soundManager) soundManager.playCollision();
                    }
                } else if (effect instanceof DandelionEffect) {
                    if (r.pos.distanceTo(effect.position) < 3.0) {
                        r.speed *= 0.9;
                        if (r.isPlayer && soundManager) soundManager.playCollision();
                    }
                } else if (effect instanceof HayBaleEffect) {
                    if (r.pos.distanceTo(effect.position) < 1.5) {
                        r.speed *= 0.7;
                        if (r.isPlayer && soundManager) soundManager.playCollision();
                    }
                } else if (effect instanceof GustRingEffect) {
                    if (r.pos.distanceTo(effect.position) < effect.radius + 3.0 && r.pos.distanceTo(effect.position) > effect.radius - 3.0) {
                        const dir = r.pos.clone().sub(effect.position).normalize();
                        r.pos.x += dir.x * 0.5;
                        r.pos.z += dir.z * 0.5;
                        if (r.isPlayer && soundManager) soundManager.playCollision();
                    }
                }
            });
        });

        // Update Tool Effects
        for (let i = gameState.toolEffects.length - 1; i >= 0; i--) {
            const effect = gameState.toolEffects[i];
            if (!effect.update(dt)) {
                gameState.toolEffects.splice(i, 1);
            }
        }

        // Update Player State
        const player = gameState.racers[0];
        gameState.speed = player.speed;
        gameState.lap = player.lap;
        gameState.drifting = player.drifting;
        gameState.boosts = player.boostStage;

        // Engine & Drift Sound
        if (player.speed > 0) {
            if (soundManager) soundManager.playEngine(player.speed);
        } else {
            if (soundManager) soundManager.stopEngine();
        }

        if (gameState.drifting && !gameState.wasDrifting) {
            if (soundManager) soundManager.playScreech();
        } else if (!gameState.drifting && gameState.wasDrifting) {
            if (soundManager) soundManager.stopScreech();
        }
        gameState.wasDrifting = gameState.drifting;

        // Calculate ranks for all racers
        const sortedRacers = [...gameState.racers].sort((a, b) => {
            if (a.lap !== b.lap) return a.lap - b.lap;
            return b.progress - a.progress;
        });
        gameState.racers.forEach((r, i) => {
            r.rank = i + 1;
        });
        gameState.position = player.rank;
        gameState.playerPos = { x: player.pos.x, y: player.pos.y, z: player.pos.z };

        // Camera follow
        const camOffset = new THREE.Vector3(0, 5, -12);
        camOffset.applyQuaternion(player.group.quaternion);
        camera.position.copy(player.pos).add(camOffset);
        camera.lookAt(player.pos);

        // Shadow camera follow
        sunLight.shadow.camera.position.set(player.pos.x, 50, player.pos.z);
        sunLight.shadow.camera.lookAt(player.pos);
        sunLight.shadow.camera.updateProjectionMatrix();

        // Update UI
        hudManager.update(gameState, dt);

        // Check Finish
        if (player.finishedFlag && gameState.finished === 1) {
            showResults();
        }
    } else if (gameState.phase === 'title') {
        camera.position.set(0, 100, 250);
        camera.lookAt(0, 0, 0);
    } else if (gameState.phase === 'countdown') {
        camera.position.set(0, 100, 250);
        camera.lookAt(0, 0, 0);
    } else if (gameState.phase === 'result') {
        // Static
    }

    composer.render();
}

function showResults() {
    gameState.phase = 'result';
    uiHud.style.display = 'none';
    uiCountdown.style.display = 'none';
    uiResult.style.display = 'block';
    if (soundManager) soundManager.playGoal();
    
    // Sort racers
    const sorted = [...gameState.racers].sort((a, b) => {
        if (a.lap !== b.lap) return a.lap - b.lap;
        return b.progress - a.progress;
    });
    uiResultList.innerHTML = '';
    sorted.forEach((r, i) => {
        const item = document.createElement('div');
        item.innerText = `${i + 1}位: ${r.isPlayer ? 'あなた' : 'ボット ' + r.index}`;
        uiResultList.appendChild(item);
    });
}

// Expose to window
window.__game = {
    renderer,
    scene,
    camera,
    getState: () => ({
        phase: gameState.phase,
        course: gameState.course,
        lap: gameState.lap,
        laps: gameState.laps,
        position: gameState.position,
        racers: gameState.racers,
        finished: gameState.finished,
        timeMs: gameState.timeMs,
        speed: gameState.speed,
        item: gameState.item,
        itemsUsed: gameState.itemsUsed,
        drifting: gameState.drifting,
        boosts: gameState.boosts,
        falls: gameState.falls,
        playerPos: gameState.playerPos
    })
};

init();
