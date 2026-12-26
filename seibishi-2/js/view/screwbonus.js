// 017a: 大きなねじの飾り (床の光・星・取り数の表示)。
// js/view/screws.js の buildScrews が作り、syncScrewStuff が毎コマ呼ぶ。
// 毎コマ新しい物を作らない (InstancedMesh 2 つと Sprite 4 個は build の時だけ)。
import * as THREE from 'three';
import { screwScale } from './screws.js';

const MAX = 400;   // 地面のねじの上限と同じ

// 使い回しの一時変数。
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const QI = new THREE.Quaternion();   // 回転なし (光の用)
const eul = new THREE.Euler();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();

// 白い 4 つ角の星 (床と平行・上を向く)。
function starGeo() {
  const R = 0.5, r = 0.13;
  const s = new THREE.Shape();
  s.moveTo(0, R);
  s.lineTo(r, r); s.lineTo(R, 0); s.lineTo(r, -r);
  s.lineTo(0, -R); s.lineTo(-r, -r); s.lineTo(-R, 0); s.lineTo(-r, r);
  s.closePath();
  const g = new THREE.ShapeGeometry(s, 4);
  g.rotateX(-Math.PI / 2);
  return g;
}

export function buildScrewBonus(scene) {
  // n が 5 以上: 床にうすい金の丸い光 (#ffe9a0・濃さ 40%・ねじの 1.5 倍)。
  const glowGeo = new THREE.CircleGeometry(0.56, 18);
  glowGeo.rotateX(-Math.PI / 2);
  const glow = new THREE.InstancedMesh(
    glowGeo,
    new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.4, depthWrite: false }),
    MAX);
  // n が 10 以上: ねじの上で白い 4 つ角の星が 1.2 秒に 1 回きらっと光る。
  const star = new THREE.InstancedMesh(
    starGeo(),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }),
    MAX);
  for (const im of [glow, star]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    scene.add(im);
  }
  // 取り数の表示 (4 個まで): 金の字・濃いふち。canvas の模様は使う時だけ描き直す。
  const pops = [];
  for (let i = 0; i < 4; i++) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 64;
    const tex = new THREE.CanvasTexture(c);
    const spr = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    spr.visible = false;
    spr.userData = { pop: null, canvas: c, tex };
    scene.add(spr);
    pops.push(spr);
  }
  return { glow, star, pops };
}

// 「+数」を canvas に描く (金の字 #ffd45e・濃い茶のふち)。
function drawPop(spr, n) {
  const c = spr.userData.canvas;
  const x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  x.font = 'bold 44px sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineWidth = 8;
  x.lineJoin = 'round';
  x.strokeStyle = '#5a3608';
  x.strokeText('+' + n, 64, 34);
  x.fillStyle = '#ffd45e';
  x.fillText('+' + n, 64, 34);
  spr.userData.tex.needsUpdate = true;
}

export function syncScrewBonus(bonus, sim, now) {
  if (!bonus) return;
  const { glow, star, pops } = bonus;
  const screws = sim.screws;
  let g = 0, st = 0;
  for (let i = 0; i < screws.length; i++) {
    const sc = screws[i];
    if (sc.fly) continue;                 // 吸いついて飛ぶ物は除く
    const n = sc.n || 1;
    const k = screwScale(sc);             // ねじの大きさ (js/view/screws.js と同じ)
    if (n >= 5 && g < MAX) {
      pos.set(sc.x, 0.02, sc.z);
      const s = k * 1.5;                  // ねじの 1.5 倍
      scl.set(s, 1, s);
      m.compose(pos, QI, scl);
      glow.setMatrixAt(g++, m);
    }
    if (n >= 10 && st < MAX) {
      // きらり: 1.2 秒に 1 回・0.22 秒だけ (時刻は位置の hash で 1 個ずつずらす。決定的)。
      const h = (Math.imul(Math.round(sc.x * 8) + 7, 2654435761) ^
        Math.imul(Math.round(sc.z * 8) + 3, 40503)) >>> 0;
      const t = (now + (h % 1200) / 1000) % 1.2;
      if (t < 0.22) {
        const s = 0.4 * Math.sin(Math.PI * t / 0.22);
        pos.set(sc.x, 0.2 + 0.62 * k, sc.z);
        eul.set(0, now * 1.5 + (h % 628) / 100, 0);
        q.setFromEuler(eul);
        scl.set(s, 1, s);
        m.compose(pos, q, scl);
        star.setMatrixAt(st++, m);
      }
    }
  }
  glow.count = g;
  star.count = st;
  glow.instanceMatrix.needsUpdate = true;
  star.instanceMatrix.needsUpdate = true;

  // 取り数の表示: 主人公の頭の上。0.6 秒で上へゆきながら消える (4 個まで)。
  const px = sim.player.x, pz = sim.player.z;
  const list = sim.screwPops || [];
  for (let i = 0; i < pops.length; i++) {
    const spr = pops[i];
    const pop = list[i];
    if (!pop) { spr.visible = false; spr.userData.pop = null; continue; }
    if (spr.userData.pop !== pop) { drawPop(spr, pop.n); spr.userData.pop = pop; }
    const u = Math.max(0, Math.min(1, pop.t / 0.6));   // 1 → 0
    spr.visible = true;
    spr.position.set(px, 1.75 + (1 - u) * 0.7, pz);
    spr.scale.set(0.9, 0.45, 1);
    spr.material.opacity = Math.min(1, u * 2);
  }
}
