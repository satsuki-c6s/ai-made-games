import * as THREE from 'three';
import { glowTexture } from './textures.js';

let glowTex = null;
let shellTex = null;

// 貝殻の模様 (放射状の稜線 + 同心円の帯 + 中心の琥珀色の光 + 縁の苔と珊瑚)
function shellTexture() {
  if (shellTex) return shellTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  // ベース: 深い青緑 → 縁で少し明るい
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 190);
  g.addColorStop(0, '#2a5a6a');
  g.addColorStop(0.45, '#3a6a78');
  g.addColorStop(0.8, '#2e5563');
  g.addColorStop(1, '#1e3a48');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // 放射状の稜線 (暗い線)
  ctx.strokeStyle = 'rgba(12,28,36,0.6)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.cos(a) * 200, 128 + Math.sin(a) * 200);
    ctx.stroke();
  }
  // 稜線のハイライト (明るい線・稜線の間)
  ctx.strokeStyle = 'rgba(140,190,200,0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    const a = ((i + 0.5) / 22) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.cos(a) * 200, 128 + Math.sin(a) * 200);
    ctx.stroke();
  }
  // 同心円の帯 (縁寄り)
  for (let r = 52; r < 180; r += 36) {
    ctx.strokeStyle = 'rgba(14,32,40,0.32)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // 縁の苔 (緑の斑点)
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 118 + Math.random() * 62;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    const rad = 3.5 + Math.random() * 8;
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(74,122,74,0.55)' : 'rgba(58,122,106,0.5)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  // 縁の珊瑚 (珊瑚色の斑点)
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 128 + Math.random() * 52;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    const rad = 2.5 + Math.random() * 4.5;
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,127,110,0.6)' : 'rgba(255,160,138,0.55)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  // 縁の暗がり
  const edge = ctx.createRadialGradient(128, 128, 150, 128, 128, 200);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 256, 256);
  // 中心の琥珀色の光
  const glow = ctx.createRadialGradient(128, 128, 4, 128, 128, 62);
  glow.addColorStop(0, 'rgba(255,184,77,0.32)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  shellTex = tex;
  return tex;
}

// InstancedMesh の設定ヘルパー
function setInstance(im, i, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  const p = new THREE.Vector3(x, y, z);
  const s = new THREE.Vector3(sx, sy, sz);
  m.compose(p, q, s);
  im.setMatrixAt(i, m);
}

// 大霧貝 (オリジナル): 霧を吐く巨大な二枚貝
// 殻を開けた時だけ弱点 (琥珀色の芯) に当たる
// 3 段階: 霧の弾の輪・殻を閉じて突進・小さな霧くらげを吐く
export class BigClam {
  constructor(scene, x, z, opts = {}) {
    this.type = 'boss';
    this.wave = opts.wave || 4;
    this.final = opts.final === true;
    this.hp = opts.hp || (this.final ? 55 : 30);
    this.maxHp = this.hp;
    this.group = new THREE.Group();
    this.group.position.set(x, 0.95, z);
    // 最後の大霧貝 (強い版): 大きく・速く・多く
    const scale = this.final ? 1.32 : 1.0;
    this.baseScale = scale;
    this.group.scale.setScalar(scale);

    if (!glowTex) glowTex = glowTexture();
    const shell = shellTexture();

    // 下の殻 (ボウル型)
    this.lowerShellMat = new THREE.MeshStandardMaterial({
      map: shell, color: this.final ? 0x33505e : 0x4a7a88, roughness: 0.55, metalness: 0.25,
      emissive: this.final ? 0x1a1018 : 0x12303a, emissiveIntensity: 0.5, side: THREE.DoubleSide
    });
    this.lowerShell = new THREE.Mesh(
      new THREE.SphereGeometry(2.7, 28, 14, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58),
      this.lowerShellMat
    );
    this.lowerShell.position.y = 0.1;
    this.lowerShell.castShadow = true;
    this.group.add(this.lowerShell);

    // 下の殻の縁 (苔のリム)
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x3a6a4a, roughness: 0.85, metalness: 0.05,
      emissive: 0x16301c, emissiveIntensity: 0.4
    });
    const lowerRim = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.18, 10, 48), rimMat);
    lowerRim.rotation.x = Math.PI / 2;
    lowerRim.position.y = 0.76;
    lowerRim.castShadow = true;
    this.group.add(lowerRim);

    // 縁の苔 (flattened spheres)
    const mossGeo = new THREE.SphereGeometry(0.28, 8, 6);
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x4a7a4a, roughness: 0.9, metalness: 0.02,
      emissive: 0x1a3a1a, emissiveIntensity: 0.35
    });
    const mossCount = 14;
    this.moss = new THREE.InstancedMesh(mossGeo, mossMat, mossCount);
    for (let i = 0; i < mossCount; i++) {
      const a = (i / mossCount) * Math.PI * 2 + Math.random() * 0.4;
      const r = 2.35 + Math.random() * 0.35;
      const sc = 0.7 + Math.random() * 0.7;
      setInstance(this.moss, i, Math.cos(a) * r, 0.78, Math.sin(a) * r, sc, sc * 0.45, sc, Math.random() * Math.PI);
    }
    this.moss.instanceMatrix.needsUpdate = true;
    this.moss.castShadow = true;
    this.group.add(this.moss);

    // 縁の珊瑚 (小さな枝)
    const coralGeo = new THREE.ConeGeometry(0.16, 0.7, 6);
    const coralMat = new THREE.MeshStandardMaterial({
      color: 0xff7f6e, roughness: 0.6, metalness: 0.05,
      emissive: 0x6a2418, emissiveIntensity: 0.5
    });
    const coralCount = 16;
    this.coral = new THREE.InstancedMesh(coralGeo, coralMat, coralCount);
    for (let i = 0; i < coralCount; i++) {
      const cluster = Math.floor(i / 4);
      const a = (cluster / 4) * Math.PI * 2 + 0.5 + Math.random() * 0.3;
      const r = 2.3 + Math.random() * 0.3;
      const sc = 0.6 + Math.random() * 0.6;
      setInstance(this.coral, i,
        Math.cos(a) * r + (Math.random() - 0.5) * 0.3,
        0.85 + Math.random() * 0.1,
        Math.sin(a) * r + (Math.random() - 0.5) * 0.3,
        sc, sc * (0.8 + Math.random() * 0.5), sc,
        Math.random() * Math.PI, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7);
    }
    this.coral.instanceMatrix.needsUpdate = true;
    this.coral.castShadow = true;
    this.group.add(this.coral);

    // 縁のバンドル (小さな貝殻の突起)
    const barnGeo = new THREE.SphereGeometry(0.16, 7, 6);
    const barnMat = new THREE.MeshStandardMaterial({
      color: 0xd8cfc0, roughness: 0.7, metalness: 0.1,
      emissive: 0x2a2418, emissiveIntensity: 0.25
    });
    const barnCount = 10;
    this.barnacles = new THREE.InstancedMesh(barnGeo, barnMat, barnCount);
    for (let i = 0; i < barnCount; i++) {
      const a = (i / barnCount) * Math.PI * 2 + 0.2;
      const r = 2.4 + Math.random() * 0.3;
      const sc = 0.7 + Math.random() * 0.6;
      setInstance(this.barnacles, i, Math.cos(a) * r, 0.74, Math.sin(a) * r, sc, sc * 0.6, sc);
    }
    this.barnacles.instanceMatrix.needsUpdate = true;
    this.group.add(this.barnacles);

    // 上の殻 (ドーム型・ヒンジで開く)
    this.upperPivot = new THREE.Group();
    this.upperPivot.position.set(0, 1.05, -2.35);
    this.upperShellMat = new THREE.MeshStandardMaterial({
      map: shell, color: this.final ? 0x3d5a68 : 0x5a8a98, roughness: 0.5, metalness: 0.3,
      emissive: this.final ? 0x1a1018 : 0x16323c, emissiveIntensity: 0.55, side: THREE.DoubleSide
    });
    this.upperShell = new THREE.Mesh(
      new THREE.SphereGeometry(2.7, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      this.upperShellMat
    );
    this.upperShell.position.set(0, 0, 2.35);
    this.upperShell.castShadow = true;
    this.upperPivot.add(this.upperShell);

    // 上の殻の縁 (苔のリム) — 上の殻に付く
    const upperRim = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.16, 10, 48), rimMat);
    upperRim.rotation.x = Math.PI / 2;
    upperRim.position.y = -0.66;
    upperRim.castShadow = true;
    this.upperShell.add(upperRim);

    // 上の殻の波形の縁 (scallop bumps) — 上の殻に付く
    const bumpGeo = new THREE.SphereGeometry(0.24, 8, 6);
    const bumpMat = new THREE.MeshStandardMaterial({
      color: 0x4a7a88, roughness: 0.6, metalness: 0.2,
      emissive: 0x12303a, emissiveIntensity: 0.4
    });
    const bumpCount = 14;
    this.bumps = new THREE.InstancedMesh(bumpGeo, bumpMat, bumpCount);
    for (let i = 0; i < bumpCount; i++) {
      const a = (i / bumpCount) * Math.PI * 2;
      const sc = 0.8 + Math.random() * 0.5;
      setInstance(this.bumps, i, Math.cos(a) * 2.5, -0.66, Math.sin(a) * 2.5, sc, sc * 0.6, sc);
    }
    this.bumps.instanceMatrix.needsUpdate = true;
    this.upperShell.add(this.bumps);

    // 上の殻の苔 — 上の殻に付く
    const upMossCount = 8;
    this.upMoss = new THREE.InstancedMesh(mossGeo, mossMat, upMossCount);
    for (let i = 0; i < upMossCount; i++) {
      const a = (i / upMossCount) * Math.PI * 2 + 0.3;
      const r = 2.2 + Math.random() * 0.4;
      const sc = 0.6 + Math.random() * 0.6;
      setInstance(this.upMoss, i, Math.cos(a) * r, -0.55, Math.sin(a) * r, sc, sc * 0.4, sc, Math.random() * Math.PI);
    }
    this.upMoss.instanceMatrix.needsUpdate = true;
    this.upperShell.add(this.upMoss);

    this.group.add(this.upperPivot);

    // ヒンジ (後ろの金属の軸) + 稜線
    const hingeMat = new THREE.MeshStandardMaterial({
      color: 0x2a3038, roughness: 0.45, metalness: 0.75
    });
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 3.6, 12), hingeMat);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(0, 1.05, -2.35);
    this.group.add(hinge);
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.7, 10), hingeMat);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(0, 1.32, -2.35);
    this.group.add(ridge);

    // 弱点 (琥珀色の芯) — 層状の発光
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0xffb84d, emissive: 0xffa63d, emissiveIntensity: 3.2, roughness: 0.3
    });
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 14), this.coreMat);
    this.core.position.set(0, 1.35, 0.25);
    this.group.add(this.core);

    // 弱点の内側の芯 (さらに明るい小球)
    this.coreInnerMat = new THREE.MeshBasicMaterial({ color: 0xfff0c0 });
    this.coreInner = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), this.coreInnerMat);
    this.coreInner.position.set(0, 1.35, 0.25);
    this.group.add(this.coreInner);

    // 弱点の光 (柔らかいスプライト)
    this.coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffb84d, transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.coreGlow.scale.set(4.2, 4.2, 1);
    this.coreGlow.position.set(0, 1.35, 0.25);
    this.group.add(this.coreGlow);

    // 弱点のエネルギーリング (平らな輪・脈動)
    this.energyRingMat = new THREE.MeshBasicMaterial({
      color: 0xffc46a, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    this.energyRing = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.07, 8, 40), this.energyRingMat);
    this.energyRing.rotation.x = Math.PI / 2;
    this.energyRing.position.set(0, 1.35, 0.25);
    this.group.add(this.energyRing);

    // 弱点の周りの光の粒 (3 つ・公転)
    this.coreSparks = [];
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: 0xffd98a, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      sp.scale.set(0.7, 0.7, 1);
      this.group.add(sp);
      this.coreSparks.push(sp);
    }

    // 弱点の点光源 (殻が開いている時だけ)
    this.coreLight = new THREE.PointLight(0xffb84d, 0, 16, 2);
    this.coreLight.position.set(0, 1.5, 0.25);
    this.group.add(this.coreLight);

    // 周りの霧の粒 (環境) — 前後 2 枚
    this.mist = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x9fd4e8, transparent: true, opacity: 0.34,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.mist.scale.set(7.5, 7.5, 1);
    this.mist.position.set(0, 0.7, 0);
    this.group.add(this.mist);
    this.mistBack = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x6fb8d8, transparent: true, opacity: 0.22,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.mistBack.scale.set(11, 11, 1);
    this.mistBack.position.set(0, 0.5, 0);
    this.group.add(this.mistBack);

    // 警告のリング (前触れ)
    const warnGeo = new THREE.RingGeometry(2.9, 3.4, 48);
    const warnMat = new THREE.MeshBasicMaterial({
      color: 0xff7f6e, transparent: true, opacity: 0,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false
    });
    this.warnRing = new THREE.Mesh(warnGeo, warnMat);
    this.warnRing.rotation.x = -Math.PI / 2;
    this.warnRing.position.y = 0.55;
    this.group.add(this.warnRing);

    this.hitRadius = this.final ? 4.1 : 3.1;
    this.contactRadius = this.final ? 4.5 : 3.4;
    this.spawnT = 0;
    this.alive = true;
    this.knockX = 0;
    this.knockZ = 0;

    // 状態
    this.stage = 1;
    this.shellOpen = 0.2;
    this.shellVel = 0;
    this.shellTarget = 1;
    this.shellPhase = 'open'; // 'open' | 'close'
    this.shellTimer = 2.4;
    this.attackTimer = this.final ? 1.5 : 2.2;
    this.warnT = 0;
    this.warnMax = 1;
    this.state = 'idle'; // 'idle' | 'warn' | 'charge'
    this.chargeT = 0;
    this.chargeDirX = 0;
    this.chargeDirZ = 1;
    this.swell = 0; // 膨らみ (スプリット前触れ)
    this.shake = 0; // 殻閉じ前触れの揺れ
    this.events = [];
    this.pendingShots = [];
    this.pendingSpits = [];
    this.pendingMists = [];
    this.mistTimer = 0;
    this.prevShellOpen = 0.2;
    this.phase = Math.random() * Math.PI * 2;

    scene.add(this.group);
  }

  // 殻を開けた時だけ弱点に当たる
  weakPointOpen() {
    return this.shellOpen > 0.55 && this.state !== 'charge';
  }

  // 段階の判定 (体力の残りで 3 段階)
  updateStage() {
    const frac = this.hp / this.maxHp;
    const newStage = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (newStage !== this.stage) {
      this.stage = newStage;
      this.events.push('stage');
      this.attackTimer = 1.1;
      this.warnT = 0;
      this.state = 'idle';
    }
  }

  executeAttack(target) {
    const p = this.group.position;
    if (this.stage === 1) {
      // 霧の弾の輪
      const count = this.final ? 18 : 14;
      const speed = this.final ? 8.5 : 7.5;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + this.phase;
        this.pendingShots.push({
          x: p.x, z: p.z, angle: a, speed, life: 5.5,
          radius: 0.34, color: 0x9fd4e8, size: 1.15
        });
      }
      this.events.push('ring');
      this.attackTimer = this.final ? 2.1 : 2.7;
    } else if (this.stage === 2) {
      // 殻を閉じて突進
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      this.chargeDirX = dx / d;
      this.chargeDirZ = dz / d;
      this.chargeT = this.final ? 0.85 : 0.7;
      this.state = 'charge';
      this.shellPhase = 'close';
      this.shellTimer = 1.4;
      this.events.push('charge');
    } else {
      // 小さな霧くらげを吐く + 霧を吐く
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      const base = Math.atan2(dx, dz);
      const n = this.final ? 3 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2); // 2〜3 体 / 3〜4 体
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * 0.5;
        this.pendingSpits.push({
          x: p.x + Math.sin(a) * 2.6,
          z: p.z + Math.cos(a) * 2.6,
        });
      }
      this.pendingMists.push({ x: p.x, y: p.y + 1.5, z: p.z, count: this.final ? 16 : 10, color: 0x9fd4e8, spread: 2.2 });
      this.events.push('spit');
      this.attackTimer = this.final ? 2.7 : 3.4;
    }
  }

  update(t, dt, target, islands) {
    if (!this.alive) return;
    this.spawnT += dt;

    this.updateStage();

    // 殻の開閉 (スプリング・少しオーバーシュート)
    if (this.state === 'charge') {
      this.shellTarget = 0;
    } else if (this.state === 'warn' && this.stage === 2) {
      this.shellTarget = 0;
    } else {
      this.shellTarget = this.shellPhase === 'open' ? 1 : 0;
    }
    const k = 30, damp = 6.5;
    this.shellVel += (this.shellTarget - this.shellOpen) * k * dt;
    this.shellVel *= Math.max(0, 1 - damp * dt);
    this.shellOpen += this.shellVel * dt;
    this.shellOpen = Math.max(-0.05, Math.min(1.15, this.shellOpen));
    const wobble = Math.sin(t * 9) * 0.045 * Math.min(1, Math.abs(this.shellVel) * 0.5);
    this.upperPivot.rotation.x = -this.shellOpen * 1.85 + wobble;

    if (this.state !== 'charge') {
      this.shellTimer -= dt;
      if (this.shellTimer <= 0) {
        if (this.shellPhase === 'open') {
          this.shellPhase = 'close';
          this.shellTimer = 1.4;
        } else {
          this.shellPhase = 'open';
          this.shellTimer = 2.4;
        }
      }
    }

    // 殻が開いた瞬間に霧を吐く
    const p = this.group.position;
    if (this.prevShellOpen < 0.5 && this.shellOpen >= 0.5) {
      this.pendingMists.push({ x: p.x, y: p.y + 1.3, z: p.z, count: 12, color: 0x9fd4e8, spread: 2.6 });
    }
    this.prevShellOpen = this.shellOpen;
    // 開いている間は定期的に霧を吐く
    if (this.shellOpen > 0.6) {
      this.mistTimer -= dt;
      if (this.mistTimer <= 0) {
        this.mistTimer = 0.55;
        this.pendingMists.push({ x: p.x, y: p.y + 1.5, z: p.z, count: 5, color: 0x9fd4e8, spread: 1.9 });
      }
    }

    // 弱点の見え方 (開いている時だけ明るく・大きく・脈動)
    const open = this.shellOpen;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.4 + this.phase);
    this.core.scale.setScalar(0.35 + 0.65 * open);
    this.coreMat.emissiveIntensity = 1.2 + open * 2.4 + pulse * 0.8 * open;
    this.coreInnerMat.color.setHSL(0.11, 0.9, 0.72 + pulse * 0.18);
    this.coreInner.scale.setScalar(0.8 + pulse * 0.35);
    this.coreGlow.material.opacity = open * (0.55 + pulse * 0.3);
    const glowScale = 2.2 + open * 2.4 + pulse * 0.5 * open;
    this.coreGlow.scale.set(glowScale, glowScale, 1);
    this.coreLight.intensity = open * (14 + pulse * 8);
    this.energyRing.material.opacity = open * (0.45 + pulse * 0.4);
    const ringScale = 0.9 + pulse * 0.15 + open * 0.2;
    this.energyRing.scale.set(ringScale, ringScale, 1);
    // 周りの光の粒 (公転)
    for (let i = 0; i < this.coreSparks.length; i++) {
      const a = t * 2.2 + (i / this.coreSparks.length) * Math.PI * 2 + this.phase;
      const sp = this.coreSparks[i];
      sp.position.set(Math.cos(a) * 1.7, 1.35 + Math.sin(t * 2.8 + i) * 0.35, 0.25 + Math.sin(a) * 1.7);
      sp.material.opacity = open * (0.5 + pulse * 0.4);
      const ss = 0.5 + pulse * 0.3;
      sp.scale.set(ss, ss, 1);
    }

    // 警告リング (前触れ)
    if (this.state === 'warn') {
      const k = 1 - this.warnT / this.warnMax; // 0 → 1
      this.warnRing.material.opacity = 0.5 + Math.sin(t * 18) * 0.25;
      const s = 1 + Math.sin(t * 10) * 0.06 + k * 0.3;
      this.warnRing.scale.set(s, s, 1);
    } else {
      this.warnRing.material.opacity = Math.max(0, this.warnRing.material.opacity - dt * 2.2);
    }

    // 膨らみ (スプリット前触れ)
    this.swell = Math.max(0, this.swell - dt * 1.6);
    const swellScale = this.baseScale * (1 + this.swell * 0.22);
    this.group.scale.set(swellScale, this.baseScale * (1 + this.swell * 0.14), swellScale);

    // 揺れ (殻閉じ前触れ)
    this.shake = Math.max(0, this.shake - dt * 2.2);

    // 動き
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    const nx = dx / d, nz = dz / d;

    if (this.state === 'charge') {
      // 突進
      this.chargeT -= dt;
      const chargeSpeed = this.final ? 17.5 : 15;
      p.x += this.chargeDirX * chargeSpeed * dt;
      p.z += this.chargeDirZ * chargeSpeed * dt;
      if (this.chargeT <= 0) {
        this.state = 'idle';
        this.attackTimer = this.stage === 2 ? (this.final ? 3.6 : 4.4) : (this.final ? 2.5 : 3.0);
        this.shellPhase = 'open';
        this.shellTimer = 2.2;
      }
    } else {
      // ゆっくり船に寄る
      const speed = this.final ? 1.45 : 1.15;
      p.x += nx * speed * dt;
      p.z += nz * speed * dt;
    }

    // 環礁の縁に入り込まない
    const r = Math.hypot(p.x, p.z);
    if (r > 44) {
      p.x *= 44 / r;
      p.z *= 44 / r;
    }
    // 島の岸に入り込まない
    if (islands) {
      for (const isl of islands) {
        const ix = p.x - isl.x;
        const iz = p.z - isl.z;
        const id = Math.hypot(ix, iz);
        const minD = isl.r + 3.2;
        if (id < minD && id > 0.001) {
          p.x = isl.x + (ix / id) * minD;
          p.z = isl.z + (iz / id) * minD;
        }
      }
    }

    // 揺らぎと向き
    p.y = 0.95 + Math.sin(t * 1.4 + this.phase) * 0.22;
    this.group.rotation.y = Math.atan2(dx, dz);
    this.group.rotation.z = Math.sin(t * 1.1 + this.phase) * 0.05
      + (this.shake > 0 ? Math.sin(t * 30) * 0.08 * this.shake : 0);
    this.group.rotation.x = Math.cos(t * 0.9 + this.phase) * 0.04;

    // 周りの霧 (環境)
    this.mist.material.opacity = 0.28 + Math.sin(t * 2.2 + this.phase) * 0.1;
    const mistScale = 7.5 + Math.sin(t * 1.8 + this.phase) * 0.7;
    this.mist.scale.set(mistScale, mistScale, 1);
    this.mistBack.material.opacity = 0.18 + Math.sin(t * 1.6 + this.phase + 1.2) * 0.08;
    const mistBackScale = 11 + Math.sin(t * 1.3 + this.phase) * 1.1;
    this.mistBack.scale.set(mistBackScale, mistBackScale, 1);

    // 攻撃のタイマー
    if (this.state === 'idle') {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.state = 'warn';
        if (this.stage === 1) {
          this.warnT = this.warnMax = this.final ? 0.7 : 0.9;
          this.shellPhase = 'open';
          this.shellTimer = 2.4;
          this.events.push('warn');
        } else if (this.stage === 2) {
          this.warnT = this.warnMax = this.final ? 0.8 : 1.0;
          this.shake = 1.0;
          this.events.push('warn');
        } else {
          this.warnT = this.warnMax = this.final ? 0.65 : 0.8;
          this.swell = 1.0;
          this.shellPhase = 'open';
          this.shellTimer = 2.4;
          this.events.push('warn');
        }
      }
    } else if (this.state === 'warn') {
      this.warnT -= dt;
      if (this.warnT <= 0) {
        this.executeAttack(target);
        if (this.state !== 'charge') this.state = 'idle';
      }
    }
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material.dispose();
      }
    });
  }
}
