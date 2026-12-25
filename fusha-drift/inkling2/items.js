// 道具と種の鞘 (RULES の 6 種)
// 鞘: 緑と金のどんぐりの形・光って回る・拾われたら 4 秒で戻る
// 道具: 帆・つむじ風・綿毛・風見の盾・干し草の壁・突風の輪
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from './course.js';
import { GLOW_BOOST } from './postfx.js';

// 6 種の道具 (名前は RULES のとおり)
export const ITEMS = [
  { key: 'sail', name: '追い風の帆' },
  { key: 'whirlwind', name: 'つむじ風の種' },
  { key: 'cotton', name: '綿毛の群れ' },
  { key: 'shield', name: '風見の盾' },
  { key: 'hay', name: '干し草の壁' },
  { key: 'gust', name: '突風の輪' },
];

export const STRONG_NAMES = ['追い風の帆', '突風の輪'];
export const WEAK_NAMES = ['つむじ風の種', '綿毛の群れ', '風見の盾', '干し草の壁'];

// 順位が後ろのカートほど強い道具 (帆・突風の輪) が出やすい
export function rollItem(position) {
  const pos = Number(position);
  const p = Number.isFinite(pos) ? Math.min(8, Math.max(1, Math.round(pos))) : 1;
  const strongChance = 0.12 + 0.63 * ((p - 1) / 7); // 1 位: 0.12・8 位: 0.75
  if (Math.random() < strongChance) {
    return STRONG_NAMES[Math.floor(Math.random() * STRONG_NAMES.length)];
  }
  return WEAK_NAMES[Math.floor(Math.random() * WEAK_NAMES.length)];
}

// 鞘の見た目: 緑と金のどんぐりの形 (1 つの形にまとめる・頂点色で色を出す)
function buildAcornGeometry() {
  const nut = new THREE.SphereGeometry(0.4, 10, 8);
  nut.scale(1, 1.3, 1);
  nut.translate(0, -0.1, 0);
  const cap = new THREE.ConeGeometry(0.38, 0.42, 10);
  cap.translate(0, 0.42, 0);
  const stem = new THREE.CylinderGeometry(0.05, 0.05, 0.22, 6);
  stem.translate(0, 0.68, 0);
  const colors = [new THREE.Color(0x5b9a4e), new THREE.Color(0xe0b23e), new THREE.Color(0x8a6b3a)];
  const parts = [nut, cap, stem].map((g, i) => {
    const geo = g.index ? g.toNonIndexed() : g;
    const count = geo.attributes.position.count;
    const colorArr = new Float32Array(count * 3);
    for (let j = 0; j < count; j++) {
      colorArr[j * 3] = colors[i].r;
      colorArr[j * 3 + 1] = colors[i].g;
      colorArr[j * 3 + 2] = colors[i].b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
    return geo;
  });
  return mergeGeometries(parts);
}

const acornGeo = buildAcornGeometry();
const acornMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });

// 光る円形のスプライト (鞘の光)
let glowTex = null;
function getGlowTexture() {
  if (glowTex) return glowTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 240, 190, 1)');
  grad.addColorStop(0.3, 'rgba(255, 225, 150, 0.5)');
  grad.addColorStop(1, 'rgba(255, 225, 150, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

// 白い柔らかい光のスプライト (綿毛・突風の輪の光)
let softTex = null;
function getSoftTexture() {
  if (softTex) return softTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.32)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  softTex = new THREE.CanvasTexture(c);
  softTex.colorSpace = THREE.SRGBColorSpace;
  return softTex;
}

export function createSheathMesh() {
  const group = new THREE.Group();
  const nut = new THREE.Mesh(acornGeo, acornMat);
  nut.castShadow = true;
  group.add(nut);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getGlowTexture(),
    // 色を GLOW_BOOST 倍にして Bloom のしきい値を超えるようにする
    color: new THREE.Color(0xffe9a0).multiplyScalar(GLOW_BOOST),
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  glow.scale.set(2.6, 2.6, 1);
  group.add(glow);
  return group;
}

// 帆の生地の模様 (白と石灰の横縞 + 金の縁)
let sailTex = null;
function getSailTexture() {
  if (sailTex) return sailTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f0e0';
  g.fillRect(0, 0, 128, 128);
  // 縦縞 (幅方向に縞)
  for (let i = 0; i < 6; i++) {
    if (i % 2 === 0) continue;
    g.fillStyle = 'rgba(207, 200, 184, 0.35)';
    g.fillRect(i * 21.3, 0, 21.3, 128);
  }
  // 下の縁 (金)
  g.fillStyle = '#e0b23e';
  g.fillRect(0, 112, 128, 16);
  g.fillStyle = 'rgba(138, 107, 58, 0.6)';
  g.fillRect(0, 110, 128, 3);
  // 上の縁 (細い石灰)
  g.fillStyle = 'rgba(207, 200, 184, 0.9)';
  g.fillRect(0, 0, 128, 5);
  sailTex = new THREE.CanvasTexture(c);
  sailTex.colorSpace = THREE.SRGBColorSpace;
  return sailTex;
}

// 帆の形: 膨らんだ三角の生地 (中央が前に膨らむ)
function buildSailGeometry() {
  const geo = new THREE.PlaneGeometry(1.5, 2.0, 10, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -0.75..0.75 (幅)
    const y = pos.getY(i); // -1..1 (高さ)
    const fx = Math.max(0, 1 - Math.pow(x / 0.85, 2));
    const fy = Math.max(0, 1 - Math.pow(y / 1.15, 2));
    pos.setZ(i, 0.45 * fx * fy);
  }
  geo.computeVertexNormals();
  return geo;
}

// 帆の見た目: ポール + 膨らんだ三角の帆 (カートに立てる・立って膨らむ)
export function createSailMesh() {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 2.3, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a6b3a, roughness: 0.8 })
  );
  pole.position.set(0, 2.15, -0.75);
  pole.castShadow = true;
  group.add(pole);
  const sail = new THREE.Mesh(
    buildSailGeometry(),
    new THREE.MeshStandardMaterial({
      map: getSailTexture(),
      roughness: 0.75,
      side: THREE.DoubleSide,
    })
  );
  sail.position.set(0, 2.2, -1.15);
  sail.castShadow = true;
  // 最初は畳まれた状態 (立ち上がるアニメーションの始点)
  sail.scale.set(0.3, 0.1, 0);
  group.add(sail);
  group.userData.sail = sail;
  return group;
}

// つむじ風の見た目: 金色の輪の塔 (下が広く上が細い) + 白い芯 + 土と葉が巻く渦
export function createWhirlwindMesh() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xe0b23e,
    roughness: 0.5,
    metalness: 0.2,
    transparent: true,
    opacity: 0.75,
    emissive: 0xe0b23e,
    emissiveIntensity: 0.25,
  });
  const rings = [];
  for (let i = 0; i < 4; i++) {
    // 下が広く・上が細い (漏斗型)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5 - i * 0.32, 0.11, 6, 18), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.75 + i * 0.55;
    group.add(ring);
    rings.push(ring);
  }
  const core = new THREE.Mesh(
    new THREE.ConeGeometry(0.5, 2.3, 8),
    new THREE.MeshStandardMaterial({ color: 0xf5f0e0, roughness: 0.6, transparent: true, opacity: 0.5 })
  );
  core.position.y = 0.35;
  group.add(core);
  // 土と葉が巻く渦 (点の群れ・漏斗形に回る)
  const swirl = createSwirlPoints();
  group.add(swirl.points);
  group.userData.rings = rings;
  group.userData.swirl = swirl;
  return group;
}

// 渦巻く土と葉の点 (1 つあたり 64 個・漏斗形に回る)
function createSwirlPoints() {
  const N = 64;
  const positions = new Float32Array(N * 3);
  const colors = new Float32Array(N * 3);
  const data = [];
  const palette = [0x8a6b3a, 0x5b9a4e, 0xe0b23e, 0x6fae4e, 0xa9804a]; // 土・葉・金・明るい葉・明るい土
  for (let i = 0; i < N; i++) {
    const c = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    data.push({
      r: 0.4 + Math.random() * 1.15,
      h: Math.random(),
      speed: 2.2 + Math.random() * 2.6,
      rise: 0.22 + Math.random() * 0.35,
      phase: Math.random() * Math.PI * 2,
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.26,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, data, N };
}

// 渦巻く点を更新 (漏斗形に上へ巻いていく・下でリセット)
function updateSwirl(swirl, dt) {
  const pos = swirl.points.geometry.attributes.position;
  for (let i = 0; i < swirl.N; i++) {
    const d = swirl.data[i];
    d.phase += dt * d.speed;
    d.h += dt * d.rise;
    if (d.h > 1) d.h -= 1;
    const y = -0.9 + d.h * 2.6;
    const radius = d.r * (1.2 - d.h * 0.6); // 下が広く・上が細い
    pos.setXYZ(i, Math.cos(d.phase) * radius, y, Math.sin(d.phase) * radius);
  }
  pos.needsUpdate = true;
}

// 綿毛の雲の見た目: 白い球の群れ (ふわふわ漂う・各球が上下に揺れる)
export function createCottonMesh() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.88 });
  const puffs = [];
  for (let i = 0; i < 9; i++) {
    const r = 0.5 + Math.random() * 0.55;
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    const bx = (Math.random() - 0.5) * 2.6;
    const by = (Math.random() - 0.5) * 0.8;
    const bz = (Math.random() - 0.5) * 2.6;
    s.position.set(bx, by, bz);
    s.scale.y = 0.62;
    group.add(s);
    puffs.push({ mesh: s, bx, by, bz, phase: Math.random() * Math.PI * 2, speed: 1.1 + Math.random() * 1.3 });
  }
  // 白い柔らかい光のハロー (ふわふわ感)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getSoftTexture(),
    color: 0xffffff,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  }));
  halo.scale.set(4.6, 2.4, 1);
  halo.position.y = -0.3;
  group.add(halo);
  group.userData.puffs = puffs;
  group.userData.mat = mat;
  group.userData.halo = halo;
  return group;
}

// 干し草の模様 (金色の地に細い草の線)
let hayTex = null;
function getHayTexture() {
  if (hayTex) return hayTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e0b23e';
  g.fillRect(0, 0, 256, 128);
  // 細い草の線 (水平方向に曲がる)
  for (let i = 0; i < 110; i++) {
    const y = Math.random() * 128;
    const shade = Math.random();
    g.strokeStyle = shade < 0.4 ? 'rgba(160, 120, 40, 0.55)' : shade < 0.75 ? 'rgba(255, 230, 150, 0.5)' : 'rgba(190, 150, 60, 0.45)';
    g.lineWidth = 1.2 + Math.random() * 2.2;
    g.beginPath();
    g.moveTo(-8, y);
    g.quadraticCurveTo(128, y + (Math.random() - 0.5) * 16, 264, y + (Math.random() - 0.5) * 12);
    g.stroke();
  }
  // 小さな結び目
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 128;
    g.fillStyle = 'rgba(120, 90, 40, 0.35)';
    g.beginPath();
    g.ellipse(x, y, 3 + Math.random() * 4, 2 + Math.random() * 2, 0, 0, Math.PI * 2);
    g.fill();
  }
  hayTex = new THREE.CanvasTexture(c);
  hayTex.colorSpace = THREE.SRGBColorSpace;
  hayTex.wrapS = THREE.RepeatWrapping;
  hayTex.wrapT = THREE.RepeatWrapping;
  return hayTex;
}

// 干し草の束の見た目: 模様のある束 + 上からはみ出す草の棒 + 茶色の帯
export function createHayBundleMesh() {
  const group = new THREE.Group();
  const hay = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.88, 1.1, 14),
    new THREE.MeshStandardMaterial({ map: getHayTexture(), roughness: 0.9 })
  );
  hay.position.y = 0.55;
  hay.castShadow = true;
  group.add(hay);
  // 上のフタ (少し暗め)
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.74, 0.12, 14),
    new THREE.MeshStandardMaterial({ color: 0xb8860b, roughness: 0.95 })
  );
  cap.position.y = 1.14;
  group.add(cap);
  // 上からはみ出す草の棒
  const stickMat = new THREE.MeshStandardMaterial({ color: 0xe8c25a, roughness: 0.9 });
  for (let i = 0; i < 8; i++) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 4), stickMat);
    const a = (i / 8) * Math.PI * 2 + Math.random() * 0.5;
    const r = 0.15 + Math.random() * 0.4;
    stick.position.set(Math.cos(a) * r, 1.3, Math.sin(a) * r);
    stick.rotation.set((Math.random() - 0.5) * 1.1, 0, (Math.random() - 0.5) * 1.1);
    group.add(stick);
  }
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.1, 6, 16),
    new THREE.MeshStandardMaterial({ color: 0x8a6b3a, roughness: 0.9 })
  );
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.55;
  group.add(band);
  return group;
}

// 突風の輪の見た目: 広がる青白い輪 (2 つ・後ろの輪は遅れて広がる) + 柔らかい光
export function createGustRingMesh() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xbfe3ff,
    roughness: 0.3,
    metalness: 0.1,
    transparent: true,
    opacity: 0.85,
    emissive: 0x9fd0ff,
    emissiveIntensity: 0.45,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.2, 8, 48), mat);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  const mat2 = new THREE.MeshStandardMaterial({
    color: 0xd8ecff,
    roughness: 0.3,
    metalness: 0.1,
    transparent: true,
    opacity: 0.5,
    emissive: 0xbfe3ff,
    emissiveIntensity: 0.35,
  });
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.12, 8, 40), mat2);
  ring2.rotation.x = Math.PI / 2;
  group.add(ring2);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getSoftTexture(),
    color: 0xbfe3ff,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  glow.scale.set(5, 5, 1);
  group.add(glow);
  group.userData.ring = ring;
  group.userData.ring2 = ring2;
  group.userData.glow = glow;
  return group;
}

// 風見の盾の見た目: 回る青い輪 + 金の風見 (回って光る)
export function createShieldMesh() {
  const group = new THREE.Group();
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x3e7cb1,
    roughness: 0.3,
    metalness: 0.4,
    emissive: 0x3e7cb1,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.85,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.12, 8, 32), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.0;
  group.add(ring);
  // 風見 (回る): 金の三角 + 尾 + 支柱
  const vaneGroup = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe0b23e,
    roughness: 0.35,
    metalness: 0.5,
    emissive: 0xe0b23e,
    emissiveIntensity: 0.7,
  });
  const vane = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.95, 6), goldMat);
  vane.position.set(0.45, 2.7, 0);
  vane.rotation.z = -Math.PI / 2;
  vaneGroup.add(vane);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.08), goldMat);
  tail.position.set(-0.5, 2.7, 0);
  vaneGroup.add(tail);
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a6b3a, roughness: 0.8 })
  );
  mast.position.set(0, 1.85, 0);
  vaneGroup.add(mast);
  group.add(vaneGroup);
  // 金色の光のスプライト (光る)
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getGlowTexture(),
    color: new THREE.Color(0xe0b23e).multiplyScalar(3.0),
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  glow.scale.set(3.2, 3.2, 1);
  glow.position.y = 2.7;
  group.add(glow);
  group.userData.vaneGroup = vaneGroup;
  group.userData.glow = glow;
  group.userData.ring = ring;
  return group;
}

// 道具の効果をまとめるクラス (つむじ風・綿毛・干し草の壁・突風の輪)
export class ItemSystem {
  constructor(scene) {
    this.scene = scene;
    this.whirlwinds = [];
    this.cottons = [];
    this.hays = [];
    this.gusts = [];
  }

  // 盾: 当たる道具を 1 回はね返す (盾があれば 1 回は吸収して無効化)
  shieldAbsorbs(cart) {
    if (cart.shieldCharges > 0) {
      cart.shieldCharges -= 1;
      cart.shieldFlash = 0.45;
      return true;
    }
    return false;
  }

  spawnWhirlwind(x, z, owner) {
    const mesh = createWhirlwindMesh();
    mesh.position.set(x, heightAt(x, z) + 1.1, z);
    this.scene.add(mesh);
    this.whirlwinds.push({ x, z, mesh, t: 0, duration: 8, hitSet: new Set(), owner });
  }

  spawnCotton(x, z, heading, owner) {
    const mesh = createCottonMesh();
    mesh.position.set(x, heightAt(x, z) + 1.6, z);
    this.scene.add(mesh);
    this.cottons.push({ x, z, heading, mesh, t: 0, duration: 6, hitSet: new Set(), owner, phase: Math.random() * 7 });
  }

  spawnHayWall(x, z, heading, owner) {
    const group = new THREE.Group();
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const rx = Math.cos(heading);
    const rz = -Math.sin(heading);
    const bundles = [];
    for (const lat of [-2.6, 0, 2.6]) {
      const bx = x + rx * lat;
      const bz = z + rz * lat;
      const mesh = createHayBundleMesh();
      mesh.position.set(bx, heightAt(bx, bz) - 0.05, bz);
      group.add(mesh);
      bundles.push({ x: bx, z: bz, mesh, hitSet: new Set() });
    }
    this.scene.add(group);
    this.hays.push({ group, bundles, t: 0, duration: 10, owner });
  }

  spawnGustRing(x, z, owner) {
    const mesh = createGustRingMesh();
    mesh.position.set(x, heightAt(x, z) + 1.1, z);
    this.scene.add(mesh);
    this.gusts.push({ x, z, mesh, t: 0, duration: 1.4, maxRadius: 15, hitSet: new Set(), owner });
  }

  // 帆・盾の見た目をカートに付ける/外す
  setSail(cart, active) {
    if (active && !cart.sailMesh) {
      cart.sailMesh = createSailMesh();
      cart.sailAnim = 0;
      cart.pitchGroup.add(cart.sailMesh);
    } else if (!active && cart.sailMesh) {
      cart.pitchGroup.remove(cart.sailMesh);
      cart.sailMesh = null;
      cart.sailAnim = 0;
    }
  }

  setShield(cart, active) {
    if (active && !cart.shieldMesh) {
      cart.shieldMesh = createShieldMesh();
      cart.pitchGroup.add(cart.shieldMesh);
    } else if (!active && cart.shieldMesh) {
      cart.pitchGroup.remove(cart.shieldMesh);
      cart.shieldMesh = null;
    }
  }

  update(dt, racers, time) {
    // 帆・盾の時間を進める (見た目も)
    for (const cart of racers) {
      if (cart.sailTime > 0) {
        cart.sailTime = Math.max(0, cart.sailTime - dt);
        if (cart.sailTime <= 0) {
          this.setSail(cart, false);
        } else if (cart.sailMesh) {
          // 帆が立って膨らむ (0 → 1 のアニメーション) + 風で揺れる
          cart.sailAnim = Math.min(1, (cart.sailAnim ?? 0) + dt * 2.4);
          const a = cart.sailAnim;
          const ease = 1 - Math.pow(1 - a, 3); // ゆっくり立ち上がる
          const sail = cart.sailMesh.userData.sail;
          if (sail) {
            sail.scale.set(
              0.3 + 0.7 * ease,
              0.1 + 0.9 * ease,
              ease * (1 + 0.15 * Math.sin(time * 5.5))
            );
            sail.rotation.y = 0.06 * Math.sin(time * 4.5) * ease;
          }
        }
      }
      if (cart.shieldTime > 0) {
        cart.shieldTime = Math.max(0, cart.shieldTime - dt);
        if (cart.shieldTime <= 0) this.setShield(cart, false);
        else if (cart.shieldMesh) {
          cart.shieldMesh.rotation.y += dt * 2.2;
          const vaneGroup = cart.shieldMesh.userData.vaneGroup;
          if (vaneGroup) vaneGroup.rotation.y += dt * 4.5;
          const glow = cart.shieldMesh.userData.glow;
          if (glow) glow.material.opacity = 0.4 + Math.sin(time * 4) * 0.13;
          const ring = cart.shieldMesh.userData.ring;
          if (ring) ring.material.emissiveIntensity = 0.35 + Math.sin(time * 3) * 0.15;
          if (cart.shieldFlash > 0) {
            cart.shieldFlash = Math.max(0, cart.shieldFlash - dt);
            const s = 1 + cart.shieldFlash * 0.9;
            cart.shieldMesh.scale.set(s, 1, s);
          } else {
            cart.shieldMesh.scale.set(1, 1, 1);
          }
        }
      }
      // 遅くなる (slowTime) と 1 回転 (spinTime)
      if (cart.slowTime > 0) cart.slowTime = Math.max(0, cart.slowTime - dt);
      if (cart.spinTime > 0) {
        cart.spinTime = Math.max(0, cart.spinTime - dt);
        cart.heading += (Math.PI * 2 / 0.8) * dt;
      }
    }

    // つむじ風: 8 秒間その場で回る・触れたカートは 1 回転して遅くなる
    for (let i = this.whirlwinds.length - 1; i >= 0; i--) {
      const w = this.whirlwinds[i];
      w.t += dt;
      w.mesh.rotation.y += dt * 2.2;
      w.mesh.position.y = heightAt(w.x, w.z) + 1.1 + Math.sin(time * 2 + w.x) * 0.2;
      // 土と葉が巻く渦
      const swirl = w.mesh.userData.swirl;
      if (swirl) updateSwirl(swirl, dt);
      // 輪がゆらゆら揺れる
      const rings = w.mesh.userData.rings;
      if (rings) {
        for (let j = 0; j < rings.length; j++) {
          const s = 1 + 0.08 * Math.sin(time * 3 + j * 1.3);
          rings[j].scale.set(s, s, 1);
        }
      }
      for (const cart of racers) {
        if (cart === w.owner) continue;
        if (w.hitSet.has(cart)) continue;
        const dx = cart.x - w.x;
        const dz = cart.z - w.z;
        if (dx * dx + dz * dz < 3.2 * 3.2) {
          w.hitSet.add(cart);
          if (this.shieldAbsorbs(cart)) continue;
          cart.spinTime = 0.8;
          cart.slowTime = Math.max(cart.slowTime, 2.0);
        }
      }
      if (w.t >= w.duration) {
        this.scene.remove(w.mesh);
        this.whirlwinds.splice(i, 1);
      }
    }

    // 綿毛の群れ: 前へゆっくり漂う・前のカートに当たると 2 秒間最高速が落ちる
    for (let i = this.cottons.length - 1; i >= 0; i--) {
      const c = this.cottons[i];
      c.t += dt;
      c.x += Math.sin(c.heading) * 4 * dt;
      c.z += Math.cos(c.heading) * 4 * dt;
      c.mesh.position.set(c.x, heightAt(c.x, c.z) + 1.6 + Math.sin(time * 1.5 + c.phase) * 0.3, c.z);
      // 各球がふわふわ上下に揺れる
      const puffs = c.mesh.userData.puffs;
      if (puffs) {
        for (const p of puffs) {
          p.mesh.position.y = p.by + Math.sin(time * p.speed + p.phase) * 0.22;
          p.mesh.position.x = p.bx + Math.sin(time * 0.7 + p.phase * 1.3) * 0.14;
          p.mesh.position.z = p.bz + Math.cos(time * 0.6 + p.phase) * 0.14;
        }
      }
      const halo = c.mesh.userData.halo;
      if (halo) halo.material.opacity = 0.3 + Math.sin(time * 1.8 + c.phase) * 0.08;
      const fade = c.t > c.duration - 1 ? Math.max(0, (c.duration - c.t) / 1) : 1;
      c.mesh.userData.mat.opacity = 0.88 * fade;
      for (const cart of racers) {
        if (cart === c.owner) continue;
        if (c.hitSet.has(cart)) continue;
        const dx = cart.x - c.x;
        const dz = cart.z - c.z;
        if (dx * dx + dz * dz < 4 * 4) {
          c.hitSet.add(cart);
          if (this.shieldAbsorbs(cart)) continue;
          cart.slowTime = Math.max(cart.slowTime, 2.0);
        }
      }
      if (c.t >= c.duration) {
        this.scene.remove(c.mesh);
        this.cottons.splice(i, 1);
      }
    }

    // 干し草の壁: 後ろに 3 つ置く・ぶつかると遅くなる・10 秒で消える
    for (let i = this.hays.length - 1; i >= 0; i--) {
      const h = this.hays[i];
      h.t += dt;
      const fade = h.t > h.duration - 1.5 ? Math.max(0, (h.duration - h.t) / 1.5) : 1;
      for (const bundle of h.bundles) {
        bundle.mesh.scale.setScalar(0.6 + 0.4 * fade);
        for (const cart of racers) {
          if (cart === h.owner) continue;
          if (bundle.hitSet.has(cart)) continue;
          const dx = cart.x - bundle.x;
          const dz = cart.z - bundle.z;
          if (dx * dx + dz * dz < 1.8 * 1.8) {
            bundle.hitSet.add(cart);
            if (this.shieldAbsorbs(cart)) continue;
            cart.slowTime = Math.max(cart.slowTime, 1.5);
          }
        }
      }
      if (h.t >= h.duration) {
        this.scene.remove(h.group);
        this.hays.splice(i, 1);
      }
    }

    // 突風の輪: 自分の周りに風の輪を広げ・近くのカートを横に押す
    for (let i = this.gusts.length - 1; i >= 0; i--) {
      const g = this.gusts[i];
      g.t += dt;
      const p = Math.min(1, g.t / g.duration);
      const radius = 2 + (g.maxRadius - 2) * p;
      const ring = g.mesh.userData.ring;
      const ring2 = g.mesh.userData.ring2;
      const glow = g.mesh.userData.glow;
      if (ring) {
        ring.scale.set(radius, radius, 1);
        ring.material.opacity = 0.85 * (1 - p);
      }
      if (ring2) {
        // 後ろの輪は遅れて広がる
        const r2 = radius * 0.7;
        ring2.scale.set(r2, r2, 1);
        ring2.material.opacity = 0.5 * (1 - p);
      }
      if (glow) {
        glow.material.opacity = 0.35 * (1 - p);
        const gs = 3 + radius * 0.35;
        glow.scale.set(gs, gs, 1);
      }
      g.mesh.rotation.y += dt * 2;
      for (const cart of racers) {
        if (cart === g.owner) continue;
        if (g.hitSet.has(cart)) continue;
        const dx = cart.x - g.x;
        const dz = cart.z - g.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (Math.abs(dist - radius) < 2.5) {
          g.hitSet.add(cart);
          if (this.shieldAbsorbs(cart)) continue;
          const nx = dist > 0.01 ? dx / dist : 1;
          const nz = dist > 0.01 ? dz / dist : 0;
          cart.x += nx * 3.5;
          cart.z += nz * 3.5;
          cart.heading += (Math.random() - 0.5) * 0.4;
        }
      }
      if (g.t >= g.duration) {
        this.scene.remove(g.mesh);
        this.gusts.splice(i, 1);
      }
    }
  }

  clear() {
    for (const w of this.whirlwinds) this.scene.remove(w.mesh);
    for (const c of this.cottons) this.scene.remove(c.mesh);
    for (const h of this.hays) this.scene.remove(h.group);
    for (const g of this.gusts) this.scene.remove(g.mesh);
    this.whirlwinds = [];
    this.cottons = [];
    this.hays = [];
    this.gusts = [];
  }
}
