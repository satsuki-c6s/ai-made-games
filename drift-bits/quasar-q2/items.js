// items.js - 種の鞘と道具 (I06・見た目の作り込み I13・釣り合い I18)
// 釣り合い (I18): 自分の道具には自分がかからない (owner)。盾は 1 回ではじいたで消える (見た目も)。
// 鞘: コースの数か所に横 1 列 (InstancedMesh・draw call 2)。拾われると 4 秒で戻る。
// 道具: 6 種。順位が後ろほど強い道具 (帆・突風の輪) が出やすい。E で使う。
//
// 道具ごとの見た目 (I13・既存のゲームの道具に似せない):
//   追い風の帆: 柱とBoom (岩灰) + 反った布の帆 (canvas の織り模様・頂点ごとに膨らんで揺れる)
//               + 柱先に翻る朱赤の小さな旗。使った時に帆が立ち上がる (0.35 秒で scale が上がる)。
//   つむじ風の種: ねじれた円錐 + 螺旋の帯を 1 メッシュにまとめて回す。まわりに土 (丸い粒) と
//               葉 (回る四角) を fx の粒で巻いて出す。
//   綿毛の群れ: 綿毛の玉 (核) + 46 個のふわふわな Points の雲。上下に揺れながら横に寄り添って漂う。
//               後ろにふわふわ離れる粒を trail で出す。
//   風見の盾: 光る (emissive + bloom) 朱赤の風見がカートのまわりを公転 + 足元に薄い空青の輪。
//             風見の後に光る粒の尾を引く。
//   干し草の壁: 真ん丸になった束 (LatheGeometry) + canvas の藁の模様 (麦金の筋 + 2 本の紐の帯)。
//   突風の輪: 順番に広がる 3 つの輪 + 輪の縁から外へ吹き出す風の粒。
import * as THREE from 'three';
import { C } from './world.js';
import { mergeGeos } from './kart.js';
import { BLOOM_LAYER } from './postfx.js';

export const ITEM_NAMES = ['追い風の帆', 'つむじ風の種', '綿毛の群れ', '風見の盾', '干し草の壁', '突風の輪'];
const STRONG = new Set(['追い風の帆', '突風の輪']); // 後ろの順位ほど出やすい

const UP = new THREE.Vector3(0, 1, 0);

// つむじが巻く土の色 (fx の土ぼこりと同じ系統・暗いので bloom しない)
const WHIRL_DIRT = [0xB59B72, 0x9B968F];

// ---- canvas の模様 (ART: 模様は canvas で作る) ----
function makeCanvasTex(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 帆の布: 麦金の地の織り目 (横に薄麦金・縦に暗麦金) + 朱赤の一本差し色
function sailTexture() {
  return makeCanvasTex(128, (g, s) => {
    g.fillStyle = '#E8C15A'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#F4DE9A'; g.lineWidth = 2;
    for (let y = 4; y < s; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); }
    g.strokeStyle = '#C9A44E'; g.lineWidth = 1;
    for (let x = 6; x < s; x += 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, s); g.stroke(); }
    g.fillStyle = '#D95B43'; g.fillRect(0, Math.round(s * 0.62), s, Math.round(s * 0.06));
  });
}

// 干し草の束: 麦金の地に短い藁の筋 (薄麦金・暗麦金) + 縦の 2 本の紐の帯 (岩灰の暗)
function hayTexture() {
  return makeCanvasTex(128, (g, s) => {
    g.fillStyle = '#E8C15A'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      const y = Math.random() * s, x = Math.random() * s, len = 6 + Math.random() * 14;
      g.strokeStyle = Math.random() < 0.5 ? '#F4DE9A' : '#C9A44E';
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (Math.random() - 0.5) * 2); g.stroke();
    }
    for (const x of [s * 0.28, s * 0.72]) {
      g.fillStyle = '#55514C'; g.fillRect(x - 3, 0, 6, s);
      g.strokeStyle = '#9B968F'; g.lineWidth = 1;
      for (let y = 0; y < s; y += 6) { g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y + 3); g.stroke(); }
    }
  });
}

// 綿毛の雲の 1 粒: 中心が白く外側が薄麦金に溶ける柔らかい円
function fluffTexture() {
  return makeCanvasTex(64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.5, 'rgba(244,222,154,0.55)');
    gr.addColorStop(1, 'rgba(244,222,154,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
}

// ---- HUD の形の絵 (canvas に描く・既存のものの形は使わない) ----
export function drawItemIcon(g, s, name) {
  g.clearRect(0, 0, s, s);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const cx = s / 2, cy = s / 2;
  if (!name) {
    g.strokeStyle = '#9b968f';
    g.lineWidth = s * 0.05;
    g.setLineDash([s * 0.08, s * 0.08]);
    g.beginPath(); g.arc(cx, cy, s * 0.3, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    return;
  }
  if (name === '追い風の帆') {
    g.strokeStyle = '#6E6A66'; g.lineWidth = s * 0.06;
    g.beginPath(); g.moveTo(cx - s * 0.16, cy + s * 0.3); g.lineTo(cx - s * 0.16, cy - s * 0.3); g.stroke();
    g.fillStyle = '#E8C15A';
    g.beginPath(); g.moveTo(cx - s * 0.12, cy - s * 0.28); g.lineTo(cx + s * 0.26, cy + s * 0.08); g.lineTo(cx - s * 0.12, cy + s * 0.08); g.closePath(); g.fill();
  } else if (name === 'つむじ風の種') {
    g.strokeStyle = '#4FA3D1'; g.lineWidth = s * 0.07;
    g.beginPath();
    for (let a = 0; a <= Math.PI * 4; a += 0.25) {
      const r = s * 0.05 + a * s * 0.03;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  } else if (name === '綿毛の群れ') {
    g.strokeStyle = '#6E6A66'; g.lineWidth = s * 0.03;
    g.beginPath(); g.moveTo(cx - s * 0.1, cy + s * 0.08); g.lineTo(cx - s * 0.1, cy + s * 0.32); g.stroke();
    g.fillStyle = '#F4DE9A';
    for (const [dx, dy] of [[-0.16, -0.02], [0.02, -0.14], [0.16, 0.0], [-0.02, 0.1]]) {
      g.beginPath(); g.arc(cx + dx * s, cy + dy * s, s * 0.12, 0, Math.PI * 2); g.fill();
    }
  } else if (name === '風見の盾') {
    g.strokeStyle = '#6E6A66'; g.lineWidth = s * 0.05;
    g.beginPath(); g.moveTo(cx, cy + s * 0.32); g.lineTo(cx, cy - s * 0.06); g.stroke();
    g.fillStyle = '#D95B43';
    g.beginPath(); g.moveTo(cx, cy - s * 0.34); g.lineTo(cx + s * 0.2, cy - s * 0.04); g.lineTo(cx - s * 0.2, cy - s * 0.04); g.closePath(); g.fill();
  } else if (name === '干し草の壁') {
    g.fillStyle = '#E8C15A';
    for (let i = 0; i < 3; i++) g.fillRect(cx - s * 0.28, cy - s * 0.24 + i * s * 0.18, s * 0.56, s * 0.14);
    g.strokeStyle = '#B04A36'; g.lineWidth = s * 0.03;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx - s * 0.28, cy - s * 0.17 + i * s * 0.18); g.lineTo(cx + s * 0.28, cy - s * 0.17 + i * s * 0.18); g.stroke(); }
  } else if (name === '突風の輪') {
    g.strokeStyle = '#4FA3D1'; g.lineWidth = s * 0.06;
    g.beginPath(); g.arc(cx, cy, s * 0.3, -Math.PI * 0.4, Math.PI * 0.4); g.stroke();
    g.beginPath(); g.arc(cx, cy, s * 0.16, -Math.PI * 0.4, Math.PI * 0.4); g.stroke();
  }
}

// ---- 道具の見た目を作る (共有 geometry/material) ----
function makeShared() {
  const sailMat = new THREE.MeshStandardMaterial({ map: sailTexture(), roughness: 0.8, side: THREE.DoubleSide });
  const mastMat = new THREE.MeshStandardMaterial({ color: C.iwa, roughness: 0.9 });
  const pennantMat = new THREE.MeshStandardMaterial({ color: C.aka, roughness: 0.7, side: THREE.DoubleSide });
  const whirlMat = new THREE.MeshStandardMaterial({ color: C.sora, roughness: 0.6, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
  const fluffCoreMat = new THREE.MeshStandardMaterial({ color: C.mugiLight, roughness: 1 });
  const vaneMat = new THREE.MeshStandardMaterial({ color: C.aka, emissive: C.aka, emissiveIntensity: 0.75, roughness: 0.7 });
  const shieldRingMat = new THREE.MeshBasicMaterial({ color: C.soraLight, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
  const hayMat = new THREE.MeshStandardMaterial({ map: hayTexture(), roughness: 1 });
  const ringMat = new THREE.MeshBasicMaterial({ color: C.sora, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  const fluffTex = fluffTexture();
  return { sailMat, mastMat, pennantMat, whirlMat, fluffCoreMat, vaneMat, shieldRingMat, hayMat, ringMat, fluffTex };
}

export class ItemSystem {
  // fx (粒) は任意: 渡すとつむじの土と葉・綿毛の trail・風見の尾・突風の粒が fx に乗る
  constructor(scene, fx = null) {
    this.scene = scene;
    this.fx = fx;
    this.pods = [];
    this.effects = [];
    this.time = 0;
    this.shared = makeShared();
    this._buildPodMeshes();
  }

  _buildPodMeshes() {
    // どんぐりの形: 金の実 + 草緑のふた (とがは茎)
    const bodyGeo = new THREE.SphereGeometry(0.34, 12, 10);
    bodyGeo.scale(1, 1.2, 1);
    const capGeo = mergeGeos([
      new THREE.SphereGeometry(0.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.CylinderGeometry(0.05, 0.08, 0.22, 6).translate(0, 0.61, 0),
    ]);
    const bodyMat = new THREE.MeshStandardMaterial({ color: C.mugi, emissive: C.mugi, emissiveIntensity: 1.5, roughness: 0.5 }); // 鞘は光る (I10)
    const capMat = new THREE.MeshStandardMaterial({ color: C.kusa, emissive: C.kusaDark, emissiveIntensity: 0.5, roughness: 0.6 });
    this.podBody = new THREE.InstancedMesh(bodyGeo, bodyMat, 64);
    this.podCap = new THREE.InstancedMesh(capGeo, capMat, 64);
    this.podBody.frustumCulled = false;
    this.podCap.frustumCulled = false;
    this.podBody.layers.enable(BLOOM_LAYER); // 鞘だけが光る (I10)
    this.podCap.layers.enable(BLOOM_LAYER);
    this.podBody.count = this.podCap.count = 0;
    this.scene.add(this.podBody, this.podCap);
  }

  // コースの数か所に横 1 列 (道の左右に 3 つ)。
  // 門のすぐ後ろ (s=0.03) とゴールの直前 (s=0.90) にも 1 列ずつ置く (I06 の 2 周目):
  // スタートから少し走れば鞘に届くので、道具の枠と E の使い方が最初から写る。
  // コースが変わってもう一度呼ばれたら、作った鞘を新しいコースに置き直す (I20)。
  spawnPods(course, rows = [0.03, 0.12, 0.32, 0.52, 0.72, 0.9], lats = [-2.6, 0, 2.6]) {
    const fresh = this.pods.length === 0;
    let k = 0;
    for (const s of rows) {
      for (const lat of lats) {
        const i = ((Math.round(s * course.N) % course.N) + course.N) % course.N;
        const p = course.samples[i];
        const n = course.normals[i];
        const pos = new THREE.Vector3(p.x + n.x * lat, p.y + 1.0, p.z + n.z * lat);
        if (fresh) {
          this.pods.push({ pos, active: true, respawn: 0, phase: Math.random() * Math.PI * 2 });
        } else if (this.pods[k]) {
          this.pods[k].pos.copy(pos);
          this.pods[k].active = true;
          this.pods[k].respawn = 0;
        }
        k++;
      }
    }
    this.podBody.count = this.podCap.count = this.pods.length;
  }

  reset() {
    for (const p of this.pods) { p.active = true; p.respawn = 0; }
    for (const e of this.effects) this.scene.remove(e.obj);
    this.effects = [];
  }

  // 順位が後ろほど強い道具が出やすい
  rollItem(rank) {
    const r = Math.max(1, Math.min(8, rank || 4));
    const w = ITEM_NAMES.map((n) => (STRONG.has(n) ? 1 + (r - 1) * 0.35 : 1));
    let total = 0;
    for (const x of w) total += x;
    let pick = Math.random() * total;
    for (let i = 0; i < w.length; i++) {
      pick -= w[i];
      if (pick <= 0) return ITEM_NAMES[i];
    }
    return ITEM_NAMES[ITEM_NAMES.length - 1];
  }

  useItem(kart) {
    const name = kart.item;
    if (!name) return null;
    kart.item = null;
    const fwd = new THREE.Vector3(Math.sin(kart.moveHeading), 0, Math.cos(kart.moveHeading));
    const behind = kart.pos.clone().addScaledVector(fwd, -2.6);
    if (name === '追い風の帆') {
      kart.sailTime = 3;
      kart.sailRise = 0; // 帆が立ち上がる (0.35 秒)
      this._sailMesh(kart).visible = true;
    } else if (name === 'つむじ風の種') {
      const obj = new THREE.Mesh(this._whirlGeo(), this.shared.whirlMat);
      obj.position.set(behind.x, kart.pos.y + 0.8, behind.z);
      this.scene.add(obj);
      this.effects.push({ kind: 'whirl', obj, t: 8, hit: new Set(), emit: 0, owner: kart });
    } else if (name === '綿毛の群れ') {
      const obj = this._fluffGroup();
      const front = kart.pos.clone().addScaledVector(fwd, 3.2);
      obj.position.set(front.x, kart.pos.y + 1.0, front.z);
      this.scene.add(obj);
      this.effects.push({ kind: 'fluff', obj, t: 6, dir: fwd.clone(), hit: new Set(), emit: 0, owner: kart,
        base: obj.position.clone(), travel: 0 });
    } else if (name === '風見の盾') {
      kart.shieldTime = 6;
      const obj = this._shieldGroup(kart);
      this.scene.add(obj);
      this.effects.push({ kind: 'shield', obj, t: 6, kart, emit: 0 });
    } else if (name === '干し草の壁') {
      for (const lat of [-2.4, 0, 2.4]) {
        const obj = new THREE.Mesh(this._hayGeo(), this.shared.hayMat);
        obj.rotation.z = Math.PI / 2;
        const n = this._right(fwd);
        obj.position.set(behind.x + n.x * lat, kart.pos.y + 0.45, behind.z + n.z * lat);
        this.scene.add(obj);
        this.effects.push({ kind: 'hay', obj, t: 10, hit: new Set(), owner: kart });
      }
    } else if (name === '突風の輪') {
      const obj = new THREE.Group();
      const rings = [];
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 32), this.shared.ringMat.clone());
        m.rotation.x = Math.PI / 2;
        m.visible = false;
        obj.add(m);
        rings.push(m);
      }
      obj.position.set(kart.pos.x, kart.pos.y + 0.5, kart.pos.z);
      this.scene.add(obj);
      this.effects.push({ kind: 'gust', obj, t: 1.2, radius: 2, hit: new Set(), rings, emit: 0, owner: kart });
    }
    return name;
  }

  _right(fwd) { return new THREE.Vector3(fwd.z, 0, -fwd.x); }

  // 綿毛の核 (球 6 個を merge・1 mesh)
  _fluffGeo() {
    if (!this._fluff) {
      const parts = [];
      for (const [x, y, z, r] of [[0, 0, 0, 0.3], [0.35, 0.2, 0.1, 0.22], [-0.3, 0.15, -0.2, 0.24], [0.1, -0.3, 0.3, 0.2], [-0.15, 0.35, 0.35, 0.18], [0.3, -0.15, -0.35, 0.2]]) {
        parts.push(new THREE.SphereGeometry(r, 8, 6).translate(x, y, z));
      }
      this._fluff = mergeGeos(parts);
    }
    return this._fluff;
  }

  // 綿毛の群れ: 核の玉 + 46 個のふわふわな Points の雲 (1 粒ごとに揺れる)
  _fluffGroup() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(this._fluffGeo(), this.shared.fluffCoreMat);
    core.scale.setScalar(0.75);
    g.add(core);
    const N = 46;
    const pos = new Float32Array(N * 3);
    const base = new Float32Array(N * 3);
    const phase = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const b = Math.acos(Math.random() * 2 - 1);
      const r = 0.62 * Math.cbrt(Math.random());
      base[i * 3] = Math.sin(b) * Math.cos(a) * r;
      base[i * 3 + 1] = Math.cos(b) * r * 0.8;
      base[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r;
      phase[i] = Math.random() * Math.PI * 2;
    }
    pos.set(base);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.16, map: this.shared.fluffTex, color: C.mugiLight,
      transparent: true, opacity: 0.95, depthWrite: false, sizeAttenuation: true,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    g.add(pts);
    g.userData.cloud = { pts, base, phase, N };
    return g;
  }

  // 風見の盾: 光る風見 (公転) + 足元の薄い輪 (1 Group・draw call +2)
  _shieldGroup(kart) {
    const g = new THREE.Group();
    const vane = new THREE.Mesh(this._vaneGeo(), this.shared.vaneMat);
    vane.layers.enable(BLOOM_LAYER); // 風見は光る (I13)
    g.add(vane);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.025, 6, 40), this.shared.shieldRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.layers.enable(BLOOM_LAYER);
    g.add(ring);
    g.position.set(kart.pos.x, kart.pos.y, kart.pos.z);
    return g;
  }

  _vaneGeo() {
    if (!this._vane) {
      this._vane = mergeGeos([
        new THREE.BoxGeometry(0.5, 0.14, 0.02).translate(0.25, 0, 0),
        new THREE.ConeGeometry(0.14, 0.3, 6).rotateZ(-Math.PI / 2).translate(0.62, 0, 0),
        new THREE.BoxGeometry(0.22, 0.2, 0.02).translate(-0.3, 0, 0),
      ]);
    }
    return this._vane;
  }

  // つむじ: ねじれた開けた円錐 + 螺旋の帯 (1 メッシュにまとめて回す・draw call +0)
  _whirlGeo() {
    if (!this._whirl) {
      const cone = new THREE.ConeGeometry(0.8, 1.5, 12, 1, true);
      cone.translate(0, 0.75, 0);
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const a = t * Math.PI * 5;
        const r = 0.18 + t * 0.62;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0.12 + t * 1.3, Math.sin(a) * r));
      }
      const helix = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.05, 5, false);
      this._whirl = mergeGeos([cone, helix]);
    }
    return this._whirl;
  }

  // 干し草の束: 真ん丸になった断面 (LatheGeometry・横に寝かせる)
  _hayGeo() {
    if (!this._hay) {
      const profile = [
        new THREE.Vector2(0.02, -0.35), new THREE.Vector2(0.36, -0.35),
        new THREE.Vector2(0.45, -0.14), new THREE.Vector2(0.46, 0),
        new THREE.Vector2(0.45, 0.14), new THREE.Vector2(0.36, 0.35),
        new THREE.Vector2(0.02, 0.35),
      ];
      this._hay = new THREE.LatheGeometry(profile, 12).rotateZ(Math.PI / 2);
    }
    return this._hay;
  }

  // 帆: 柱と Boom (岩灰・1 mesh) + 反った布の帆 (頂点ごとに膨らませる) + 翻る朱赤の旗
  _sailMesh(kart) {
    if (!kart.sailMesh) {
      const g = new THREE.Group();
      const mastBoom = mergeGeos([
        new THREE.CylinderGeometry(0.028, 0.045, 1.55, 6).translate(0, 0.775, 0),
        new THREE.CylinderGeometry(0.018, 0.018, 0.95, 5).rotateZ(Math.PI / 2).translate(0.475, 1.05, 0),
      ]);
      g.add(new THREE.Mesh(mastBoom, this.shared.mastMat));
      // 帆の曲面の格子 (u: Mast から先へ・v: 下から上)
      const NU = 7, NV = 9;
      const base = new Float32Array(NU * NV * 3);
      const pos = new Float32Array(NU * NV * 3);
      const uv = new Float32Array(NU * NV * 2);
      const idx = [];
      for (let j = 0; j < NV; j++) {
        for (let i = 0; i < NU; i++) {
          const u = i / (NU - 1), v = j / (NV - 1);
          const k = j * NU + i;
          const w = 0.88 * (1 - 0.72 * v); // 上ほど細い
          base[k * 3] = u * w;
          base[k * 3 + 1] = 0.18 + v * 1.22;
          base[k * 3 + 2] = Math.sin(u * Math.PI) * (0.16 + 0.14 * (1 - v)); // 前 (+z) へ反る
          uv[k * 2] = u; uv[k * 2 + 1] = v;
        }
      }
      for (let j = 0; j < NV - 1; j++) {
        for (let i = 0; i < NU - 1; i++) {
          const a = j * NU + i, b = a + 1, c = a + NU, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      pos.set(base);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo, this.shared.sailMat));
      // 柱先の小さな旗 (翻る)
      const penGeo = new THREE.BufferGeometry();
      penGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.3, 0.06, 0, 0, 0.12, 0], 3));
      penGeo.computeVertexNormals();
      const pen = new THREE.Mesh(penGeo, this.shared.pennantMat);
      pen.position.set(0, 1.5, 0);
      g.add(pen);
      g.position.set(0, 0.5, -1.0);
      g.visible = false;
      kart.mesh.group.add(g);
      kart.sailMesh = g;
      kart.sailRise = 0;
      g.userData.sail = { geo, base, NU, NV, pen };
    }
    return kart.sailMesh;
  }

  // 帆の立ち上がり・膨らみ・揺れ (毎フレーム・63 頂点程度で軽い)
  _animateSail(k, dt) {
    const g = k.sailMesh;
    const s = g.userData.sail;
    k.sailRise = Math.min(1, (k.sailRise || 0) + dt / 0.35);
    const rise = 1 - (1 - k.sailRise) * (1 - k.sailRise); // easeOut
    g.scale.y = 0.15 + 0.85 * rise; // 使った時に帆が立ち上がる
    const swell = 0.75 + 0.45 * Math.sin(this.time * 5.5 + k.index); // 膨らみの脈動
    const arr = s.geo.attributes.position.array;
    for (let j = 0; j < s.NV; j++) {
      for (let i = 0; i < s.NU; i++) {
        const kk = j * s.NU + i;
        const u = i / (s.NU - 1);
        const flutter = 0.035 * Math.sin(this.time * 7 + j * 0.9) * u; // 柱に近いほど揺れない
        arr[kk * 3 + 2] = s.base[kk * 3 + 2] * swell * (0.5 + 0.5 * rise) + flutter;
      }
    }
    s.geo.attributes.position.needsUpdate = true;
    s.geo.computeVertexNormals();
    s.pen.rotation.y = Math.sin(this.time * 9 + k.index) * 0.6; // 旗を翻らせる
    g.rotation.y = Math.sin(this.time * 3 + k.index) * 0.05; // 帆全体が風で向きを変える
  }

  // つむじのまわりを土と葉が巻いて回る (fx の粒・35ms ごとに 1 粒)
  _emitWhirl(e, dt) {
    if (!this.fx) return;
    e.emit = (e.emit || 0) + dt;
    const p = e.obj.position;
    while (e.emit > 0.035) {
      e.emit -= 0.035;
      const a = Math.random() * Math.PI * 2;
      const r = 0.45 + Math.random() * 0.55;
      const x = p.x + Math.cos(a) * r;
      const z = p.z + Math.sin(a) * r;
      const y = p.y + 0.15 + Math.random() * 1.15;
      const tx = -Math.sin(a) * 4.2, tz = Math.cos(a) * 4.2; // 接線の向きへ
      if (Math.random() < 0.35) {
        // 葉: 回る四角い粒 (草緑・暗草緑)
        this.fx.spawn({
          x, y, z,
          vx: tx + (Math.random() - 0.5) * 1.2, vy: 0.8 + Math.random() * 0.8, vz: tz + (Math.random() - 0.5) * 1.2,
          color: Math.random() < 0.5 ? C.kusa : C.kusaDark, glow: false,
          size: 0.2, life: 0.8 + Math.random() * 0.4,
          grav: -1.1, damp: 1.4, spin: (Math.random() - 0.5) * 10, shape: 1, alpha: 0.9,
        });
      } else {
        // 土: 丸い粒 (茶色・岩灰明・半透明)
        this.fx.spawn({
          x, y, z,
          vx: tx * 0.8 + (Math.random() - 0.5) * 1.2, vy: 0.5 + Math.random() * 0.7, vz: tz * 0.8 + (Math.random() - 0.5) * 1.2,
          color: WHIRL_DIRT[(Math.random() * WHIRL_DIRT.length) | 0], glow: false,
          size: 0.26 + Math.random() * 0.14, life: 0.5 + Math.random() * 0.25,
          grav: -0.9, damp: 1.7, shape: 0, alpha: 0.55,
        });
      }
    }
  }

  // 突風の輪の縁から外へ風の粒を吹き出す
  _emitGust(e, dt) {
    if (!this.fx) return;
    e.emit = (e.emit || 0) + dt;
    while (e.emit > 0.05) {
      e.emit -= 0.05;
      const a = Math.random() * Math.PI * 2;
      const r = Math.max(0.5, e.radius - 0.3);
      this.fx.spawn({
        x: e.obj.position.x + Math.cos(a) * r,
        y: e.obj.position.y + Math.random() * 0.4,
        z: e.obj.position.z + Math.sin(a) * r,
        vx: Math.cos(a) * 7, vy: 0.4, vz: Math.sin(a) * 7,
        color: C.soraLight, glow: false,
        size: 0.22, life: 0.3, grav: 0, damp: 2.2, shape: 0, alpha: 0.6,
      });
    }
  }

  // onHit(k, kind, e): 道具に当たった時 (盾ではじかれた除く・I32 の画面の知らせ用)
  update(dt, karts, rankOf, onPickup, onBlocked, onHit) {
    this.time += dt;

    // ---- 鞘: 回る・揺れる・4 秒で戻る ----
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < this.pods.length; i++) {
      const p = this.pods[i];
      if (!p.active) {
        p.respawn -= dt;
        if (p.respawn <= 0) p.active = true;
      }
      if (p.active) {
        q.setFromAxisAngle(UP, this.time * 1.6 + p.phase);
        v.set(p.pos.x, p.pos.y + Math.sin(this.time * 2.2 + p.phase) * 0.12, p.pos.z);
        sc.setScalar(1 + 0.05 * Math.sin(this.time * 3 + p.phase)); // 息のように少し膨らむ
        m4.compose(v, q, sc);
      } else {
        m4.makeScale(0, 0, 0);
      }
      this.podBody.setMatrixAt(i, m4);
      this.podCap.setMatrixAt(i, m4);
    }
    if (this.pods.length) {
      this.podBody.instanceMatrix.needsUpdate = true;
      this.podCap.instanceMatrix.needsUpdate = true;
      // 光りの脈動 (I06 の 2 周目): 実とふたがゆっくり明滅する (材料 1 個ずつなので軽い)
      this.podBody.material.emissiveIntensity = 1.5 + 0.35 * Math.sin(this.time * 2.4);
      this.podCap.material.emissiveIntensity = 0.5 + 0.18 * (0.5 + 0.5 * Math.sin(this.time * 2.4 + Math.PI));
    }

    // ---- 拾い: 触ったら 1 つ持つ (持っていたら差し替え) ----
    for (const k of karts) {
      if (!k || k.finished) continue;
      for (const p of this.pods) {
        if (!p.active) continue;
        const dx = p.pos.x - k.pos.x, dz = p.pos.z - k.pos.z;
        if (dx * dx + dz * dz < 1.5 * 1.5) {
          p.active = false;
          p.respawn = 4;
          const name = this.rollItem(rankOf ? rankOf.get(k) : 4);
          k.item = name;
          if (onPickup) onPickup(k, name);
        }
      }
    }

    // ---- 帆の表示と立ち上がり・膨らみ ----
    for (const k of karts) {
      if (k && k.sailMesh) {
        k.sailMesh.visible = k.sailTime > 0;
        if (k.sailTime > 0) this._animateSail(k, dt);
      }
    }

    // ---- 道具の効き目と当たり ----
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.t -= dt;
      this._animate(e, dt);
      if (e.t <= 0) { this.scene.remove(e.obj); this.effects.splice(i, 1); continue; }
      this._collide(e, karts, onBlocked, dt, onHit);
    }
  }

  _animate(e, dt) {
    if (e.kind === 'whirl') {
      e.obj.rotation.y += dt * 10;
      e.obj.position.y += Math.sin(this.time * 6) * 0.004;
      e.obj.rotation.z = Math.sin(this.time * 3) * 0.06; // つかの間の傾き
      this._emitWhirl(e, dt);
    } else if (e.kind === 'fluff') {
      // 前へ漂いながら: 上下に揺れ・進行と直角に寄り添う・ゆっくり回る
      e.travel = (e.travel || 0) + 5 * dt;
      const px = -e.dir.z, pz = e.dir.x; // 進行と直角の向き
      const sway = Math.sin(this.time * 1.3) * 0.35;
      e.obj.position.set(
        e.base.x + e.dir.x * e.travel + px * sway,
        e.base.y + Math.sin(this.time * 1.8) * 0.12,
        e.base.z + e.dir.z * e.travel + pz * sway,
      );
      e.obj.rotation.y += dt * 0.8;
      // 雲の 1 粒ごとにふわふわ揺れる
      const c = e.obj.userData.cloud;
      const arr = c.pts.geometry.attributes.position.array;
      for (let i = 0; i < c.N; i++) {
        arr[i * 3] = c.base[i * 3] + Math.sin(this.time * 1.6 + c.phase[i]) * 0.07;
        arr[i * 3 + 1] = c.base[i * 3 + 1] + Math.sin(this.time * 1.2 + c.phase[i] * 1.7) * 0.06;
        arr[i * 3 + 2] = c.base[i * 3 + 2] + Math.cos(this.time * 1.4 + c.phase[i]) * 0.07;
      }
      c.pts.geometry.attributes.position.needsUpdate = true;
      // 後ろにふわふわ離れる綿毛の trail
      if (this.fx) {
        e.emit = (e.emit || 0) + dt;
        if (e.emit > 0.14) {
          e.emit = 0;
          this.fx.spawn({
            x: e.obj.position.x + (Math.random() - 0.5) * 0.4,
            y: e.obj.position.y + (Math.random() - 0.5) * 0.3,
            z: e.obj.position.z + (Math.random() - 0.5) * 0.4,
            vx: -e.dir.x * 0.6 + (Math.random() - 0.5) * 0.5,
            vy: -0.1 + Math.random() * 0.2,
            vz: -e.dir.z * 0.6 + (Math.random() - 0.5) * 0.5,
            color: C.mugiLight, glow: false,
            size: 0.13, life: 1.3, grav: -0.22, damp: 1.3, shape: 0, alpha: 0.5,
          });
        }
      }
    } else if (e.kind === 'shield') {
      const k = e.kart;
      const a = this.time * 5;
      const g = e.obj;
      g.position.set(k.pos.x, k.pos.y, k.pos.z);
      const vane = g.children[0];
      vane.position.set(Math.cos(a) * 1.3, 1.3 + Math.sin(this.time * 4) * 0.12, Math.sin(a) * 1.3);
      vane.rotation.y = -a;
      const ring = g.children[1];
      ring.position.y = 0.12;
      ring.material.opacity = 0.3 + 0.15 * Math.sin(this.time * 6); // 輪が脈打つ
      // 風見の後に光る粒の尾を引く
      if (this.fx) {
        this.fx.spawn({
          x: g.position.x + vane.position.x,
          y: g.position.y + vane.position.y,
          z: g.position.z + vane.position.z,
          vx: -Math.sin(a) * 1.5, vy: 0.3, vz: Math.cos(a) * 1.5,
          color: C.mugiLight, glow: true,
          size: 0.12, life: 0.35, grav: -0.5, damp: 1.5, shape: 0, alpha: 0.9,
        });
      }
    } else if (e.kind === 'hay') {
      // 束は転がらずに静かに座る (模様が主役なので動きは控えめ・わずかに揺れるだけ)
      e.obj.rotation.x = Math.sin(this.time * 2 + e.obj.position.x) * 0.02;
    } else if (e.kind === 'gust') {
      // 3 つの輪が順番に広がり・薄くなる
      const total = 1.2 - e.t;
      let maxR = 0;
      for (let i = 0; i < e.rings.length; i++) {
        const lt = total - i * 0.3;
        const m = e.rings[i];
        if (lt <= 0) { m.visible = false; continue; }
        m.visible = true;
        const p = Math.min(1, lt / 1.0);
        const rr = 2 + (1 - (1 - p) * (1 - p)) * 5; // easeOut で広がる
        m.scale.set(rr, 1, rr);
        m.position.y = lt * 0.22; // 広げるにつれて少し上がる
        m.material.opacity = Math.max(0, 1 - lt / 1.25) * 0.75;
        if (rr > maxR) maxR = rr;
      }
      e.radius = maxR;
      this._emitGust(e, dt);
    }
  }

  // 盾ではじかえる (I18): 盾は 1 回ではじいたで消える (見た目も外す・残すと「まだ付いている」に見える)
  _block(k, onBlocked) {
    k.shieldTime = 0;
    for (const e of this.effects) {
      if (e.kind === 'shield' && e.kart === k) e.t = 0; // はじいた瞬間に盾の見た目を取り去る
    }
    if (onBlocked) onBlocked(k);
  }

  _collide(e, karts, onBlocked, dt, onHit) {
    for (const k of karts) {
      if (!k || k.finished) continue;
      // 自分の道具には自分がかからない (I18): 自分の綿毛を追いつめて当たる・
      // 自分の突風の輪で自分の速さが落ちる・自分の干し草にバックで当たる、をなくす。
      if (e.owner && k === e.owner) continue;
      const dx = e.obj.position.x - k.pos.x;
      const dz = e.obj.position.z - k.pos.z;
      const d2 = dx * dx + dz * dz;
      if (e.kind === 'whirl') {
        if (d2 < 1.6 * 1.6 && !e.hit.has(k)) {
          e.hit.add(k);
          if (k.shieldTime > 0) this._block(k, onBlocked);
          else { k.spinTime = 0.9; k.speed *= 0.45; if (onHit) onHit(k, 'whirl', e); }
        }
      } else if (e.kind === 'fluff') {
        if (d2 < 1.7 * 1.7 && !e.hit.has(k)) {
          e.hit.add(k);
          if (k.shieldTime > 0) this._block(k, onBlocked);
          else { k.slowTime = 2; if (onHit) onHit(k, 'fluff', e); }
          e.t = 0; // 当たると消える
        }
      } else if (e.kind === 'hay') {
        if (d2 < 1.1 * 1.1 && !e.hit.has(k)) {
          e.hit.add(k);
          if (k.shieldTime > 0) this._block(k, onBlocked);
          else { k.speed *= 0.5; if (onHit) onHit(k, 'hay', e); }
          e.t = 0; // 束は当たると消える
        }
      } else if (e.kind === 'gust') {
        const d = Math.sqrt(d2);
        if (d < e.radius && !e.hit.has(k)) {
          e.hit.add(k);
          const len = Math.max(0.001, Math.sqrt(d2));
          const px = dx / len, pz = dz / len; // 輪の中心から外へ
          k.pos.x += px * 9 * dt;
          k.pos.z += pz * 9 * dt;
          k.speed *= Math.max(0.6, 1 - 1.2 * dt);
          if (onHit) onHit(k, 'gust', e);
        }
      }
    }
  }
}