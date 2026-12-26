// はじける所の絵 (039): S.blasts (038) の safe / hot を、紙ふぶきの入った
// くす玉のように楽しく描く。黒い煙も火も出さない。
//   safe (直した時): 0〜0.12 秒、黄 #ffe27a と白の 12 の角の星 (半径 r・濃いふち・
//     まん中の半径 0.9 はあけて にっこりした体 (fixed.js) を見せる) が床の少し上へ広がる。
//     0.10〜0.40 秒、白い丸い雲 8 つ (0.9 → 1.4・大きさ 1.0/0.8/0.65 を混ぜる・
//     上半分白・下半分うすい水色 #d8ecfa・ふちはやわらかい青灰 #8aa4c0) が
//     外へ押し出されて小さくなる。床の上を白い輪が半径 r まで 0.25 秒で広がる。
//     小さな四角の紙 10 枚 (黄・水色・橙・桃) が跳ねる。
//   hot (近くではじけた時): 同じ形で色はだいだい #ff8a1f と赤 #ff5a3c。
//     はじけたバクの体 (ぐるぐる目の丸い体) が 1.5 → 0.4 倍にしぼみながら
//     くるくる回り、主人公と反対の向きへ山なりに 9 メートル飛んで消える (0.9 秒・白い空気の尾)。
// 画面全体は光らせない・ゆらさない (hot が主人公に当たった時だけ小さくゆれる)。
// 全部で InstancedMesh 9 枚 (各 24 まで)。毎コマ新しい物を作らない。
import * as THREE from 'three';
import { piece, join, toon } from './kit.js';
import { LAYERS, useLayer } from './layers.js';
import { confN } from '../lightmode.js';   // 094c: 軽い表示 «入» の時 紙ふぶきは半分

const MAX = 24;           // 同時の上限 (InstancedMesh 1 枚あたり)
const LIFE = 1.0;         // 1 所の絵の残り秒 (sim は 0.5 秒で消えるが、絵はここ持つ)
const STAR_T = 0.12;      // 星が広がる時間
const CLOUD_T0 = 0.10, CLOUD_T1 = 0.40;   // 雲
const RING_T = 0.25;      // 床の白い輪
const CONF_T = 0.9;       // 紙ふぶき
const FLY_T = 0.9;        // hot の体が飛ぶ時間
const FLY_D = 9;          // 飛ぶ距離 (メートル)
const SAFE_Y = 0xffe27a, SAFE_W = 0xffffff;   // safe の星 (黄・白)
const HOT_Y = 0xff8a1f, HOT_R = 0xff5a3c;     // hot の星 (だいだい・赤)
const PAPERS = [0xffd02e, 0x7ad7ff, 0xff8a1f, 0xff9fb2];   // 紙ふぶき 4 色
const LIFE_SAFE = 0.55, LIFE_HOT = 1.05;
const CLOUD_SZ = [1.0, 0.8, 0.65];   // 039a: 雲の玉の大きさ 3 種

// 種つきの小さい乱数 (0〜1)。sim の rng ではなく、絵のばらつきだけ (決定的)。
function rnd(seed, i) {
  let t = (seed + Math.imul(i + 1, 2654435761)) >>> 0;
  t = (t ^ (t >>> 13)) >>> 0;
  t = Math.imul(t, 0x5bd1e995) >>> 0;
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
}

// 12 の角の星 (外半径 1・内半径 0.60・まん中の穴 0.32)。床に伏せる (y 上き)。
function starGeo() {
  const s = new THREE.Shape();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 === 0 ? 1 : 0.60;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.32, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const g = new THREE.ShapeGeometry(s, 2);
  g.rotateX(-Math.PI / 2);
  return g;
}

// 丸い雲 (平たい玉。039a: 玉を細かくして、上半分白・下半分うすい水色の頂点色)。
function cloudGeo() {
  const g = new THREE.SphereGeometry(1, 16, 12);
  g.scale(1, 0.72, 1);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(0xffffff);
  const bot = new THREE.Color(0xd8ecfa);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const u = Math.max(0, Math.min(1, (pos.getY(i) + 0.08) / 0.16));  // やわらかい境目
    c.lerpColors(bot, top, u);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// 床の白い輪 (canvas の模様。外半径は plane の半分の 0.97)。
function ringTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  g.lineWidth = 14;
  g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ぐるぐる目の丸い体 (hot で飛ぶ、はじけたバク)。happyGeo ではなくこれ。
class Spiral extends THREE.Curve {
  getPoint(t, target) {
    const a = t * Math.PI * 3.6;
    const r = 0.015 + 0.085 * t;
    target = target || new THREE.Vector3();
    return target.set(Math.cos(a) * r, Math.sin(a) * r, 0);
  }
}
function popBodyGeo() {
  const parts = [
    piece(new THREE.SphereGeometry(1, 12, 8), 0xff8a1f, { at: [0, 0.70, 0], scale: [0.86, 0.62, 0.86] }),
  ];
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0xffffff,
      { at: [sgn * 0.30, 0.78, 0.66], scale: [0.17, 0.19, 0.06], line: false }));
    parts.push(piece(new THREE.TubeGeometry(new Spiral(), 36, 0.02, 4), 0x2a2230,
      { at: [sgn * 0.30, 0.78, 0.73], line: false }));
  }
  return join(parts);
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const ZAX = new THREE.Vector3(0, 0, 1);

function mkIM(scene, geo, mat, max, layer) {
  const im = new THREE.InstancedMesh(geo, mat, max);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false;
  im.castShadow = false;
  _c.setRGB(1, 1, 1);
  for (let i = 0; i < max; i++) im.setColorAt(i, _c);
  if (layer != null) useLayer(im, layer);
  scene.add(im);
  return im;
}

export function buildBlast(scene) {
  const basic = (opts) => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false }, opts));
  const B = {
    seen: new WeakSet(),     // 見た事のある S.blasts の物
    list: [],                // 自分の表 (start は view の now)
    free: [],                // 使い回しの所
    n: 0,                    // 通し番号 (種の乱数用)
    prevInv: 0,              // 主人公の無敵の前の値 (hot の当たりでゆれる為)
    hotX: 0, hotZ: 0, hotT: -9, hotR: 0,
    starD: null, starY: null, starW: null,   // 星 (濃いふち・黄・白)
    cloudD: null, cloud: null,               // 雲 (ふち・中)
    ring: null, papers: null, body: null, trail: null,
  };
  const sg = starGeo();
  B.starD = mkIM(scene, sg, basic({ color: 0x2a2230 }), MAX, 'ring');
  B.starY = mkIM(scene, sg, basic({}), MAX, 'ring');
  B.starW = mkIM(scene, sg, basic({}), MAX, 'ring');
  const cg = cloudGeo();
  // 039a: ふちの線はやわらかい青灰 #8aa4c0 (雲のかたまりの外側だけに見える)。
  B.cloudD = mkIM(scene, cg, basic({ color: 0x8aa4c0 }), MAX, null);
  B.cloud = mkIM(scene, cg, basic({ vertexColors: true }), MAX, null);
  const rg = new THREE.PlaneGeometry(1, 1);
  rg.rotateX(-Math.PI / 2);
  B.ring = mkIM(scene, rg, basic({ map: ringTexture() }), 8, 'ring');
  B.papers = mkIM(scene, new THREE.BoxGeometry(0.14, 0.03, 0.10),
    new THREE.MeshToonMaterial({ color: 0xffffff }), MAX, null);
  B.body = mkIM(scene, popBodyGeo(), toon(), 8, null);
  B.trail = mkIM(scene, new THREE.SphereGeometry(1, 6, 5), basic({ color: 0xffffff }), MAX, null);
  return B;
}

export function syncBlast(B, sim, now, kick) {
  const S = sim;
  // --- 1) 見た事のないはじけ物を自分の表に写す ---
  const bs = S.blasts;
  if (bs != null) {
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (!b.done || B.seen.has(b)) continue;
      B.seen.add(b);
      // 主人公と反対の向き (hot の体が飛ぶ向き)。
      let dx = b.x - S.player.x, dz = b.z - S.player.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.01) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
      const en = B.free.length ? B.free.pop()
        : { x: 0, z: 0, r: 0, type: '', start: 0, dx: 0, dz: 0, seed: 0, life: 0 };
      en.x = b.x; en.z = b.z; en.r = b.r; en.type = b.type; en.start = now;
      en.dx = dx; en.dz = dz;
      en.seed = (B.n++ * 2654435761) >>> 0;
      en.life = b.type === 'hot' ? LIFE_HOT : LIFE_SAFE;
      B.list.push(en);
      if (b.type === 'hot') { B.hotX = b.x; B.hotZ = b.z; B.hotT = now; B.hotR = b.r; }
    }
  }
  // --- 2) 終えた物を捨てる ---
  let w = 0;
  for (let i = 0; i < B.list.length; i++) {
    const en = B.list[i];
    if (now - en.start <= en.life) B.list[w++] = en;
    else B.free.push(en);
  }
  B.list.length = w;

  // --- 3) 描く ---
  let nD = 0, nY = 0, nW = 0, nCD = 0, nC = 0, nR = 0, nP = 0, nB = 0, nT = 0;
  for (let i = 0; i < B.list.length; i++) {
    const en = B.list[i];
    const T = now - en.start;
    const hot = en.type === 'hot';
    const r = en.r;
    // 星 (0〜0.12 秒): 濃いふち → 黄 (hot はだいだい) → 白 (hot は赤)。
    if (T <= STAR_T) {
      const u = T / STAR_T;
      const s = r * (0.25 + 0.75 * u);
      const y = LAYERS.ring.y;
      _q.identity();
      _m.compose(_p.set(en.x, y - 0.004, en.z), _q, _s.set(s * 1.12, 1, s * 1.12));
      B.starD.setMatrixAt(nD, _m); nD++;
      _m.compose(_p.set(en.x, y, en.z), _q, _s.set(s, 1, s));
      B.starY.setMatrixAt(nY, _m);
      _c.set(hot ? HOT_Y : SAFE_Y); B.starY.setColorAt(nY, _c); nY++;
      _e.set(0, u * 0.5, 0); _q.setFromEuler(_e);
      _m.compose(_p.set(en.x, y + 0.004, en.z), _q, _s.set(s * 0.72, 1, s * 0.72));
      B.starW.setMatrixAt(nW, _m);
      _c.set(hot ? HOT_R : SAFE_W); B.starW.setColorAt(nW, _c); nW++;
    }
    // 雲 (0.10〜0.40 秒): 8 つが外へ押し出されて小さくなる (大きさは 3 種を混ぜる)。
    if (T >= CLOUD_T0 && T <= CLOUD_T1) {
      const u = (T - CLOUD_T0) / (CLOUD_T1 - CLOUD_T0);
      const k = (0.9 + 0.5 * u) * (1 - u * u * 0.92);
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * Math.PI * 2 + rnd(en.seed, j) * 0.6;
        const dist = r * 0.30 + u * r * 0.55;
        const cy = 0.45 + u * 0.5 + rnd(en.seed, j + 8) * 0.2;
        const cx = en.x + Math.cos(a) * dist, cz = en.z + Math.sin(a) * dist;
        const sz = k * CLOUD_SZ[j % 3];
        _q.identity();
        _m.compose(_p.set(cx, cy, cz), _q, _s.set(sz * 1.15, sz * 1.15, sz * 1.15));
        B.cloudD.setMatrixAt(nCD, _m); nCD++;
        _m.compose(_p.set(cx, cy, cz), _q, _s.set(sz, sz, sz));
        B.cloud.setMatrixAt(nC, _m);
        // 039a: safe は白 (下半分のうすい水色は頂点色)。hot は 2 色を混ぜる。
        _c.set(hot ? (j % 2 ? HOT_R : HOT_Y) : 0xffffff);
        B.cloud.setColorAt(nC, _c); nC++;
      }
    }
    // 床の白い輪 (0〜0.25 秒): 半径 r まで広がる。
    if (T <= RING_T) {
      const u = T / RING_T;
      const R = 0.3 + u * (r - 0.3);
      _q.identity();
      _m.compose(_p.set(en.x, LAYERS.ring.y - 0.002, en.z), _q, _s.set(R * 2.06, 1, R * 2.06));
      B.ring.setMatrixAt(nR, _m); nR++;
    }
    // 紙ふぶき 10 枚 (0〜0.9 秒): 山なりに跳ねて、床ではねる。
    //   094c: 軽い表示 «入» の時は半分 (confN)。
    if (T <= CONF_T) {
      const k = T > 0.7 ? Math.max(0, (CONF_T - T) / 0.2) : 1;
      const nConf = confN(10);
      for (let j = 0; j < nConf; j++) {
        const a = rnd(en.seed, j + 16) * Math.PI * 2;
        const sp = 1.6 + rnd(en.seed, j + 26) * 2.6;
        const vy = 2.6 + rnd(en.seed, j + 36) * 2.2;
        const rv = 6 + rnd(en.seed, j + 46) * 8;
        let py = 0.35 + vy * T - 6.5 * T * T;
        if (py < 0.05) py = 0.05 + Math.abs(Math.sin(T * 9 + j)) * 0.06;
        _e.set(T * rv, a + T * rv * 0.7, T * rv * 0.5);
        _q.setFromEuler(_e);
        _m.compose(_p.set(en.x + Math.cos(a) * sp * T, py, en.z + Math.sin(a) * sp * T),
          _q, _s.set(k, k, k));
        B.papers.setMatrixAt(nP, _m);
        _c.set(PAPERS[j % 4]); B.papers.setColorAt(nP, _c); nP++;
      }
    }
    // hot: はじけたバクの体 (1.5 → 0.4 倍・くるくる・山なりに 9 メートル)。
    if (hot && T <= FLY_T) {
      const u = T / FLY_T;
      const k = 0.5 * (1.5 - 1.1 * u) * (T > 0.75 ? Math.max(0, (FLY_T - T) / 0.15) : 1);
      const px = en.x + en.dx * FLY_D * u;
      const pz = en.z + en.dz * FLY_D * u;
      const py = 0.7 + 2.6 * u - 1.6 * u * u;
      _e.set(Math.sin(u * 9) * 0.5, u * Math.PI * 4, Math.cos(u * 7) * 0.4);
      _q.setFromEuler(_e);
      _m.compose(_p.set(px, py, pz), _q, _s.set(k, k, k));
      B.body.setMatrixAt(nB, _m); nB++;
      // 白い空気の尾 (うしろに 5 つ)。
      for (let j = 1; j <= 5 && nT < MAX; j++) {
        const u2 = u - j * 0.09;
        if (u2 <= 0) continue;
        const tk = 0.24 * (1 - j / 6) * (1 - u * 0.5);
        _q.identity();
        _m.compose(_p.set(en.x + en.dx * FLY_D * u2, 0.7 + 2.6 * u2 - 1.6 * u2 * u2,
          en.z + en.dz * FLY_D * u2), _q, _s.set(tk, tk, tk));
        B.trail.setMatrixAt(nT, _m); nT++;
      }
    }
  }
  const put = (im, n, col) => {
    im.count = n;
    im.visible = n > 0;
    if (n > 0) {
      im.instanceMatrix.needsUpdate = true;
      if (col && im.instanceColor != null) im.instanceColor.needsUpdate = true;
    }
  };
  put(B.starD, nD, false); put(B.starY, nY, true); put(B.starW, nW, true);
  put(B.cloudD, nCD, false); put(B.cloud, nC, true);
  put(B.ring, nR, false); put(B.papers, nP, true);
  put(B.body, nB, false); put(B.trail, nT, false);

  // --- 4) hot が主人公に当たった時だけ、小さくゆれる ---
  if (kick != null && S.inv > 0.65 && B.prevInv <= 0.65 && now - B.hotT < 0.2 &&
      Math.hypot(S.player.x - B.hotX, S.player.z - B.hotZ) <= B.hotR + S.player.r + 0.5) {
    kick(0.15);
  }
  B.prevInv = S.inv;
}