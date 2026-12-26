// 床の印 (009 → 029b): 大物や出来事でも使う共通の物。帯と円の 2 種類。
// 029b: 赤い予告の形を LAYERS の red 段 (床 0.04) にそろえ、絵を塗り直した。
//   中は赤 #ff3b30 の濃さ 35% (床の模様がすける)・外のふちは白 (濃さ 90%)・
//   その内側に濃い赤 #c81e1e の細い線。ふちと線の幅は world 0.10 / 0.05 相当
//   (帯は幅 1.4 の時、円は半径 1.6 前後の時にちょうどよく読める様などこどおりに焼く)。
//   u (0〜1) が進むと、中の濃い赤 (濃さ 60%) が内側から広がって、いっぱい (= u 1) で当たる。
//   帯は根もとから先へ・円は中心から外へ。うすい帯は 2 枚の plane を umi 掛けで重ねる。
// 090d: 味方の印 (S.marks の friend: true。空の工事隊の鉄骨の帯) は水色で描く。
//   中は水色 #45b8e0 の濃さ 30%・外のふちと線は白 #ffffff・たまっていく色は
//   #2f9fd0 の濃さ 45%。形と動きは赤と同じ。高さは LAYERS の yellow 段 (赤い予告より下)。
//   InstancedMesh は水色用の同じ物をもう 1 組 (8 つ。赤の共用の材料は変えない)。
// canvas で作った模様 (帯・円・うすい帯・うすい円 × 赤・水色) と InstancedMesh 8 つ (各 24 まで)。
// begin() → band(...)・circle(...) × 数 → end() の順で 1 コマ使う。毎コマ新品を作らない。
import * as THREE from 'three';
import { LAYERS, useLayer, layerY } from './layers.js';

const MAX = 24;
// 086b: 赤い予告の高さは場所ごと (部品倉庫では動く床の板より上へ。syncMarks が毎コマ決める)。
let RED_Y = LAYERS.red.y;        // 赤い予告の高さ (ほかの場所 0.04)
let FILL_Y = RED_Y + 0.002;     // 同じ red 段の中で、うすい帯を少し上へ (0.042)
let BLUE_Y = LAYERS.yellow.y;   // 090d: 味方の水色の印の高さ (yellow 段。赤い予告より下)
let FILL_Y_B = BLUE_Y + 0.002;  // 同じ yellow 段の中で、うすい帯を少し上へ (0.032)

// 帯の模様 (256×64): 白いふち (濃さ 90%) → 濃い赤の細い線 → 赤 35% の中。
// ふち 5px・線 2px は帯の幅 1.4 の時に world 0.10 / 0.05 相当。
function bandTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255, 255, 255, 0.9)';   // 外のふち (白・濃さ 90%)
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#c81e1e';                    // ふちの内の濃い赤の細い線
  g.fillRect(5, 5, 246, 54);
  g.clearRect(7, 7, 242, 50);                 // 中をあけて (床をすけ)
  g.fillStyle = 'rgba(255, 59, 48, 0.35)';   // 中は赤 35%
  g.fillRect(7, 7, 242, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 円の模様 (128×128): 白いふち → 濃い赤の細い線 → 赤 35% の中。半径 64px = r。
function circleTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255, 255, 255, 0.9)';
  g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c81e1e';
  g.beginPath(); g.arc(64, 64, 57, 0, Math.PI * 2); g.fill();
  g.clearRect(0, 0, 128, 128);
  g.save();
  g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.clip();
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255, 59, 48, 0.35)';
  g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.fill();
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// うすい帯の模様 (256×64): 濃い赤 60% の長方形 (根もとから u 掛けで伸びる)。
function bandFillTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(200, 30, 30, 0.6)';    // 濃い赤 #c81e1e・濃さ 60%
  g.fillRect(6, 8, 244, 48);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// うすい円の模様 (128×128): 濃い赤 60% の円 (中心から u 掛けで広がる)。
function circleFillTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(200, 30, 30, 0.6)';
  g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 090d: 味方の水色の模様。形と動きは赤と同じで、色だけ替える。

// 水色の帯の模様 (256×64): 白いふち (濃さ 90%) → 白い線 → 水色 30% の中。
function bandTextureF() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255, 255, 255, 0.9)';   // 外のふち (白・濃さ 90%)
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#ffffff';                    // ふちの内の白い線
  g.fillRect(5, 5, 246, 54);
  g.clearRect(7, 7, 242, 50);                 // 中をあけて (床をすけ)
  g.fillStyle = 'rgba(69, 184, 224, 0.30)';  // 中は水色 #45b8e0・30%
  g.fillRect(7, 7, 242, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 水色の円の模様 (128×128): 白いふち → 白い線 → 水色 30% の中。半径 64px = r。
function circleTextureF() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255, 255, 255, 0.9)';
  g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(64, 64, 57, 0, Math.PI * 2); g.fill();
  g.clearRect(0, 0, 128, 128);
  g.save();
  g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.clip();
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(69, 184, 224, 0.30)';
  g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.fill();
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 水色のうすい帯の模様 (256×64): #2f9fd0 45% の長方形 (根もとから u 掛けで伸びる)。
function bandFillTextureF() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(47, 159, 208, 0.45)';   // #2f9fd0・濃さ 45%
  g.fillRect(6, 8, 244, 48);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 水色のうすい円の模様 (128×128): #2f9fd0 45% の円 (中心から u 掛けで広がる)。
function circleFillTextureF() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(47, 159, 208, 0.45)';
  g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function buildMarks(scene) {
  // 床に伏せた 1×1 の平面 (長さは local x)。帯も円も同じ形で、模様だけで見分ける。
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mkIM = (tex, layer) => {
    const im = new THREE.InstancedMesh(geo.clone(),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), MAX);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    im.visible = false;
    useLayer(im, layer);
    scene.add(im);
    return im;
  };
  // 帯・円 (うすい) の 4 枚 (赤い予告。red 段)。うすい帯は少し上 (FILL_Y) に置く。
  const bandIM = mkIM(bandTexture(), 'red');
  const circleIM = mkIM(circleTexture(), 'red');
  const bandFillIM = mkIM(bandFillTexture(), 'red');
  const circleFillIM = mkIM(circleFillTexture(), 'red');
  bandFillIM.renderOrder = LAYERS.red.order;   // 同じ red 段 (useLayer で既についてある)
  // 090d: 味方の水色の同じ物をもう 1 組 (yellow 段。赤い材料は共用しない)。
  const bandIMF = mkIM(bandTextureF(), 'yellow');
  const circleIMF = mkIM(circleTextureF(), 'yellow');
  const bandFillIMF = mkIM(bandFillTextureF(), 'yellow');
  const circleFillIMF = mkIM(circleFillTextureF(), 'yellow');
  bandFillIMF.renderOrder = LAYERS.yellow.order;

  return {
    bandIM, circleIM, bandFillIM, circleFillIM,
    bandIMF, circleIMF, bandFillIMF, circleFillIMF,   // 090d: 味方の水色
    nb: 0, nc: 0, nbf: 0, ncf: 0,

    begin() { this.nb = 0; this.nc = 0; this.nbf = 0; this.ncf = 0; },

    // 帯: (x, z) が根もと。yaw の向きへ長さ len・幅 w。うすい帯は根もとから u 掛けで伸びる。
    // friend = true の時 (味方) は水色の束へ。形と動きは赤と同じ。
    band(x, z, yaw, len, w, u, friend) {
      const n = friend ? this.nbf : this.nb;
      if (n >= MAX) return;
      if (u < 0) u = 0; else if (u > 1) u = 1;
      if (u <= 0.01) return;
      const yB = friend ? BLUE_Y : RED_Y;
      const yF = friend ? FILL_Y_B : FILL_Y;
      _e.set(0, yaw - Math.PI / 2, 0);   // 平面の長さ (local x) を yaw の前へ向ける
      _q.setFromEuler(_e);
      // うすい帯 (中身): 根もとから len・うすい分は u 掛けで伸びる。
      const L = len * u;
      _p.set(x + Math.sin(yaw) * L * 0.5, yF, z + Math.cos(yaw) * L * 0.5);
      _s.set(L, 1, w);
      _m.compose(_p, _q, _s);
      (friend ? bandFillIMF : bandFillIM).setMatrixAt(n, _m);
      // うすい帯 (ふち・中): 常に full size。
      _p.set(x + Math.sin(yaw) * len * 0.5, yB, z + Math.cos(yaw) * len * 0.5);
      _s.set(len, 1, w);
      _m.compose(_p, _q, _s);
      (friend ? bandIMF : bandIM).setMatrixAt(n, _m);
      if (friend) this.nbf++; else this.nb++;
    },

    // 円: (x, z) が中心。半径 r。うすい円は中心から u 掛けで広がる。
    circle(x, z, r, u, friend) {
      const n = friend ? this.ncf : this.nc;
      if (n >= MAX) return;
      if (u < 0) u = 0; else if (u > 1) u = 1;
      if (u <= 0.01) return;
      const yB = friend ? BLUE_Y : RED_Y;
      const yF = friend ? FILL_Y_B : FILL_Y;
      _e.set(0, 0, 0);
      _q.setFromEuler(_e);
      // うすい円 (中身): 中心から u 掛けで広がる。
      const d = 2 * r * u;
      _p.set(x, yF, z);
      _s.set(d, 1, d);
      _m.compose(_p, _q, _s);
      (friend ? circleFillIMF : circleFillIM).setMatrixAt(n, _m);
      // うすい円 (ふち・中): 常に full size。
      _p.set(x, yB, z);
      _s.set(2 * r, 1, 2 * r);
      _m.compose(_p, _q, _s);
      (friend ? circleIMF : circleIM).setMatrixAt(n, _m);
      if (friend) this.ncf++; else this.nc++;
    },

    end() {
      bandIM.count = this.nb;
      circleIM.count = this.nc;
      bandFillIM.count = this.nb;
      circleFillIM.count = this.nc;
      bandIM.visible = circleIM.visible = this.nb + this.nc > 0;
      bandFillIM.visible = circleFillIM.visible = this.nb + this.nc > 0;
      bandIM.instanceMatrix.needsUpdate = true;
      circleIM.instanceMatrix.needsUpdate = true;
      bandFillIM.instanceMatrix.needsUpdate = true;
      circleFillIM.instanceMatrix.needsUpdate = true;
      bandIMF.count = this.nbf;
      circleIMF.count = this.ncf;
      bandFillIMF.count = this.nbf;
      circleFillIMF.count = this.ncf;
      bandIMF.visible = circleIMF.visible = this.nbf + this.ncf > 0;
      bandFillIMF.visible = circleFillIMF.visible = this.nbf + this.ncf > 0;
      bandIMF.instanceMatrix.needsUpdate = true;
      circleIMF.instanceMatrix.needsUpdate = true;
      bandFillIMF.instanceMatrix.needsUpdate = true;
      circleFillIMF.instanceMatrix.needsUpdate = true;
    },
  };
}

// sim の state を描くだけ。計算はしない。
// tell のドン全部に、鼻先から長さ 5.4・幅 1.4 の帯 (tell 0.7 秒で u が 0 → 1)。
// tell の大かまどに、根もとから長さ 8.8・幅は体の幅 (e.r × 2) の帯 (025。tell 1 秒)。
// S.marks (005) があれば同じ形で描く (今は空)。
export function syncMarks(M, sim, now) {
  // 086b: 部品倉庫だけ、赤い予告を動く床の板の一番上の面 + 0.03 へ。
  RED_Y = layerY('red', sim.stage);
  FILL_Y = RED_Y + 0.002;
  BLUE_Y = layerY('yellow', sim.stage);   // 090d: 味方の水色は yellow 段 (赤い予告より下)
  FILL_Y_B = BLUE_Y + 0.002;
  M.begin();
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    // 039: fuse のバクの足もとの赤い円 (半径 2.6・0.9 秒でいっぱいになる)。
    if (e.kind === 'baku' && e.st === 'fuse') {
      let u = 1 - e.stT / 0.9;
      if (u < 0) u = 0; else if (u > 1) u = 1;
      M.circle(e.x, e.z, 2.6, u);
      continue;
    }
    if (e.st !== 'tell') continue;
    if (e.kind === 'don') {
      let u = 1 - e.stT / 0.7;            // あとどれだけで始まるか
      if (u < 0) u = 0; else if (u > 1) u = 1;
      const yaw = Math.atan2(e.vx, e.vz);
      const tip = 2.0 * e.r;              // 鼻先 (体の前からおよそ 2.0 × e.r)
      M.band(e.x + Math.sin(yaw) * tip, e.z + Math.cos(yaw) * tip, yaw, 5.4, 1.4, u);
    } else if (e.kind === 'last') {
      let u = 1 - e.stT;                  // tell は 1 秒
      if (u < 0) u = 0; else if (u > 1) u = 1;
      const yaw = Math.atan2(e.vx, e.vz);
      M.band(e.x, e.z, yaw, 8.8, e.r * 2, u);
    }
  }
  const ms = sim.marks;
  if (ms != null) {
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i];
      let u = m.dur > 0 ? m.t / m.dur : 1;
      if (u < 0) u = 0; else if (u > 1) u = 1;
      if (m.shape === 'band') {
        const dx = m.x2 - m.x, dz = m.z2 - m.z;
        // 057: ビスの赤い帯は、残り 0.25 秒から細くなる。
        let w = m.w || 1;
        const left = m.dur - m.t;
        if (left < 0.25) w *= Math.max(0, left) / 0.25;
        M.band(m.x, m.z, Math.atan2(dx, dz), Math.hypot(dx, dz), w, u, m.friend);
      } else {
        M.circle(m.x, m.z, m.r, u, m.friend);
      }
    }
  }
  M.end();
}