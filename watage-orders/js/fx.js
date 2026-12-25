// 門の瞬間の效果: 舞う綿毛の粒 + 飛ぶ式の字 (ART「増える瞬間」)。
// 粒と字はプールして使い回す (ART「粒は数を決めて使い回す」)。
import * as THREE from 'three';
import { createDust } from './dust.js';

const MAX_FLUFF = 240;
const MAX_TEXTS = 6;
const FLUFF_LIFE = 1.7;
const MAX_RING = 4;      // 門の輪の光 (増える/減る時の地上の輪)
const RING_LIFE = 0.65;
const MAX_FRUIT = 220;
const MAX_LEAF = 180;
const MAX_SHARD = 160;   // いが団が倒れた時に散るとげかけら (2 周目)
const MAX_FLASH = 96;    // 撃つ時の小さな光と当たった敵の光り (使い回し・3 周目で増やす)
const MAX_POPRING = 48;  // 当たった敵の光りの広がる輪 (3 周目)
const MAX_SPARK = 160;   // 当たって散る小さな光の粒

// やわらかい黄の光の輪 (弾の光・撃つ光・当たった光で使い回す)。
// 中心も白 (255) にしない — たくさん重なっても白くならない量 (ART「弾」)。
export function glowTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255,244,190,0.85)');
  grad.addColorStop(0.45, 'rgba(255,233,122,0.30)');
  grad.addColorStop(1.0, 'rgba(255,233,122,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// しっぽが引く光る筋 (弾の 2 周目・回 56 / 3 周目・回 90): 頭 (canvas の上)
// が明るくしっぽ (下) へ細くなって消れる ** comet の形**。2 周目は丸い
// 光の玉だったのを、横に細くなるしっぽ付きの筋にして「飛んでいる筋」だと
// 一目で分かるようにした。additive + 薄くなので重なっても白くならない。
// 弾の plane は rotateX(-π/2) で横に寝て進み方向 (z) に伸びる:
// local +y (v=1) が世界 -z (頭の側) になる向きで canvas の上を頭に使う。
export function streakTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  // 横に細くなるしっぽ: 頭 (上) から下へ幅と明るさを落とす
  for (let y = 0; y < 64; y += 2) {
    const k = y / 63;                        // 0 = 頭・1 = しっぽ
    const w = 12 + 50 * (1 - k) * (1 - k);   // 頭が太い・しっぽへ細い
    const a = 0.9 * (1 - k) * (1 - k * 0.35);
    g.fillStyle = `rgba(255,236,150,${a.toFixed(3)})`;
    g.fillRect(32 - w / 2, y, w, 3);
  }
  // 頭の光 (進み方向の先が brightest)
  const head = g.createRadialGradient(32, 6, 1, 32, 6, 15);
  head.addColorStop(0.0, 'rgba(255,248,210,0.95)');
  head.addColorStop(0.5, 'rgba(255,233,122,0.45)');
  head.addColorStop(1.0, 'rgba(255,233,122,0)');
  g.fillStyle = head;
  g.fillRect(0, 0, 64, 26);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 撃つ時の小さな光 (3 周目・回 90): 4 本の光の筋の星 (sparkle)。
// 丸い光玉だと「門の光」と混ざるので、撃つ光は星の形で別物にする。
export function sparkTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const core = g.createRadialGradient(32, 32, 1, 32, 32, 16);
  core.addColorStop(0.0, 'rgba(255,248,210,0.95)');
  core.addColorStop(0.5, 'rgba(255,233,122,0.5)');
  core.addColorStop(1.0, 'rgba(255,233,122,0)');
  g.fillStyle = core;
  g.fillRect(0, 0, 64, 64);
  for (const rot of [0, Math.PI / 2]) {
    g.save();
    g.translate(32, 32);
    g.rotate(rot);
    const beam = g.createLinearGradient(0, -30, 0, 30);
    beam.addColorStop(0.0, 'rgba(255,233,122,0)');
    beam.addColorStop(0.5, 'rgba(255,244,190,0.8)');
    beam.addColorStop(1.0, 'rgba(255,233,122,0)');
    g.fillStyle = beam;
    g.fillRect(-3, -30, 6, 60);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 当たった敵の光りの広がる輪 (3 周目・回 90): 中央が抜けたやわらかい輪。
export function ringTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255,233,122,0)');
  grad.addColorStop(0.55, 'rgba(255,233,122,0)');
  grad.addColorStop(0.78, 'rgba(255,244,190,0.75)');
  grad.addColorStop(1.0, 'rgba(255,233,122,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function textTexture(str, fill) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.font = 'bold 185px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 34;
  g.strokeStyle = '#12233c';
  g.strokeText(str, 256, 134);
  g.strokeText(str, 256, 134);
  g.fillStyle = fill;
  g.fillText(str, 256, 134);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// はねるように 0 → 1 を超えて落ち着く (兵の涌びと字のポップで使う)
export function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const p = x - 1;
  return 1 + c3 * p * p * p + c1 * p * p;
}

export function createFx(scene) {
  // --- 綿毛の粒 (小さい白いイコサヘドラル) ---
  const fluffMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.07, 0),
    new THREE.MeshBasicMaterial({ color: 0xf7f4ea, transparent: true, opacity: 0.92 }),
    MAX_FLUFF
  );
  fluffMesh.frustumCulled = false;
  fluffMesh.count = 0;
  scene.add(fluffMesh);
  const fluff = [];
  for (let i = 0; i < MAX_FLUFF; i++) {
    fluff.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: FLUFF_LIFE, phase: 0 });
  }

  // --- 飛ぶ式の字 (スプライト・文字ごとにテクスチャを使い回す) ---
  const texCache = new Map();
  const texts = [];
  for (let i = 0; i < MAX_TEXTS; i++) {
    const mat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 11;
    sprite.visible = false;
    scene.add(sprite);
    texts.push({ sprite, mat, active: false, t: 0, x: 0, y: 0, z: 0, phase: 0, base: 3.0 });
  }

  // --- 門の輪の光 (増える瞬間の 2 周目): 地面で広がって消える轮 ---
  // 当たりは青 / 外れは赤 (門の花・板と同じ色組み)。additive で薄く、
  // depthWrite false なので兵や門を隠さない (ART「光る物だけ」)。
  const rings = [];
  for (let i = 0; i < MAX_RING; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x3f7fe0, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
    rings.push({ mesh, mat, active: false, t: 0 });
  }

  function ringBurst(x, z, good, color) {
    let slot = null;
    for (const r of rings) if (!r.active) { slot = r; break; }
    if (!slot) slot = rings[0];   // 埋まっていたら一番古いを差し替え
    slot.active = true;
    slot.t = 0;
    slot.mesh.visible = true;
    slot.mesh.position.set(x, 0.06, z);
    slot.mesh.scale.setScalar(1);
    // 色は呼び出し側で替えられる (巨人の踏みつけは茶の土の輪・回 44)
    slot.mat.color.set(color === undefined ? (good ? 0x3f7fe0 : 0xd94f4f) : color);
    slot.mat.opacity = 0.85;
  }

  // --- 敵が倒れた時に散る粒: 実 (茶の小さい球) と葉 (緑の小さい cone) ---
  const fruitMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.075, 0),   // 2 周目: 少し大きくして遠くから読める量に
    new THREE.MeshLambertMaterial({ color: 0x6b4a2f }),
    MAX_FRUIT
  );
  fruitMesh.frustumCulled = false;
  fruitMesh.count = 0;
  scene.add(fruitMesh);
  const leafMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.05, 0.15, 4),
    new THREE.MeshLambertMaterial({ color: 0x6f9e46, flatShading: true }),
    MAX_LEAF
  );
  leafMesh.frustumCulled = false;
  leafMesh.count = 0;
  scene.add(leafMesh);

  function makePool(max) {
    const arr = [];
    for (let i = 0; i < max; i++) {
      // cr/cg/cb = 粒ごとの色のばらつき (3 周目・回 90: 実/葉/かけらが
      // すべて同じ色ではなく「はじけた」感じにする)。1 = 素の色。
      arr.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, age: 0, life: 1, cr: 1, cg: 1, cb: 1 });
    }
    return arr;
  }
  const fruits = makePool(MAX_FRUIT);
  const leaves = makePool(MAX_LEAF);
  const sparks = makePool(MAX_SPARK);

  // いがのとげかけら (2 周目): いが団が倒れると体のとげが外れて散る。
  // 実 (茶) と葉 (緑) に加えて「いががはじけた」を紫で示す。
  const shardMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.035, 0.14, 4),
    new THREE.MeshLambertMaterial({ color: 0x71304c, flatShading: true }),
    MAX_SHARD
  );
  shardMesh.frustumCulled = false;
  shardMesh.count = 0;
  scene.add(shardMesh);
  const shards = makePool(MAX_SHARD);

  // --- 撃つ時の小さな光と当たった敵の光り (additive の光の plane・プール) ---
  // additive なので「暗くする = 消える」。instanceColor で毎コマ薄くする。
  // 3 周目 (回 90): 光の texture を星 (sparkle) に — 撃つ光と当たった光が
  // 「ぱっと星がはじける」形になる。丸い玉の弾の光 (glowTexture) と混ざらない。
  const flashMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: sparkTexture(), color: 0xffffff, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
    MAX_FLASH
  );
  flashMesh.frustumCulled = false;
  flashMesh.count = 0;
  flashMesh.renderOrder = 5;
  scene.add(flashMesh);
  const flashes = [];
  for (let i = 0; i < MAX_FLASH; i++) {
    flashes.push({ alive: false, x: 0, y: 0, z: 0, age: 0, life: 0.1, size: 0.5, grow: 0, r: 1, g: 0.9, b: 0.5 });
  }

  // 当たった敵の光りの広がる輪 (3 周目): 星の光 + 輪が同時に点く。
  // additive + 薄く + depthWrite false なので敵を隠さない。
  const popRingMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: ringTexture(), color: 0xffe97a, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
    MAX_POPRING
  );
  popRingMesh.frustumCulled = false;
  popRingMesh.count = 0;
  popRingMesh.renderOrder = 5;
  scene.add(popRingMesh);
  const pops = makePool(MAX_POPRING);
  const _col = new THREE.Color();

  function emit(pool, x, y, z, size, life, grow, r, g, b) {
    let p = null;
    for (const f of pool) if (!f.alive) { p = f; break; }
    if (!p) p = pool[0];   // 埋まっていたら一番古いを差し替え
    p.alive = true;
    p.x = x; p.y = y; p.z = z;
    p.age = 0; p.life = life; p.size = size; p.grow = grow;
    p.r = r; p.g = g; p.b = b;
  }

  function flash(x, y, z, size, life, grow, r, g, b) {
    emit(flashes, x, y, z, size, life, grow, r, g, b);
  }

  // 撃つ時の小さな光: 種の口から一瞬の星 (縮んで消える・3 周目で少し大きく)
  function muzzle(x, y, z) {
    flash(x, y, z, 0.5, 0.14, -0.6, 1.0, 0.93, 0.55);
  }

  // 当たった敵の光り: 種が当たった瞬間に星がぱっと広がり + 輪が外へ抜ける。
  // size は呼び出し側で替えられる (巨人の被弾は大きい光・回 44)
  function hitFlash(x, y, z, size = 0.5) {
    flash(x, y, z, size, 0.17, 1.2, 1.0, 0.9, 0.5);
    emit(pops, x, y, z, size * 1.1, 0.24, 2.4, 1.0, 0.9, 0.5);
  }

  // --- 当たって散る小さな光の粒 (種のはじけ) ---
  // 2 周目 (回 56): 光の粒は additive — 「光の粒」だと一目で分かる。
  // 很小さ + 短い life + depthWrite false なので白くならない量。
  const sparkMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.045, 0),
    new THREE.MeshBasicMaterial({
      color: 0xffe97a, blending: THREE.AdditiveBlending, depthWrite: false,
    }),
    MAX_SPARK
  );
  sparkMesh.frustumCulled = false;
  sparkMesh.count = 0;
  scene.add(sparkMesh);

  function take(pool) {
    for (const p of pool) if (!p.alive) return p;
    return pool[0];   // 埋まっていたら一番古いを差し替え
  }

  // 粒ごとの色のばらつき (3 周目・回 90): 同じ色で集えると「プラモデルの
  // 破片」に見えるので、素の色 (cr/cg/cb = 1) のまわりに ±15% ずらす。
  function vary(p, spread = 0.3) {
    p.cr = 1 + (Math.random() - 0.5) * spread;
    p.cg = 1 + (Math.random() - 0.5) * spread;
    p.cb = 1 + (Math.random() - 0.5) * spread;
  }

  // 敵が倒れた瞬間: 実と葉が散る (ART「敵は倒れると実と葉が散る」)
  function enemyBurst(x, z) {
    for (let i = 0; i < 4; i++) {
      const p = take(fruits);
      p.alive = true;
      p.x = x; p.y = 0.3; p.z = z;
      const a = Math.random() * 6.283;
      const sp = 1.2 + Math.random() * 1.6;
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = 1.6 + Math.random() * 1.8;
      p.rx = Math.random() * 6.283; p.ry = Math.random() * 6.283; p.rz = Math.random() * 6.283;
      p.age = 0;
      p.life = 0.75 + Math.random() * 0.35;
      vary(p);
    }
    for (let i = 0; i < 3; i++) {
      const p = take(leaves);
      p.alive = true;
      p.x = x; p.y = 0.35; p.z = z;
      const a = Math.random() * 6.283;
      const sp = 0.8 + Math.random() * 1.2;
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = 1.2 + Math.random() * 1.4;
      p.rx = Math.random() * 6.283; p.ry = Math.random() * 6.283; p.rz = Math.random() * 6.283;
      p.age = 0;
      p.life = 0.9 + Math.random() * 0.4;
      vary(p);
    }
    // いがのとげかけら: 実より速く飛んで中程で地面に着く (2 周目)
    for (let i = 0; i < 2; i++) {
      const p = take(shards);
      p.alive = true;
      p.x = x; p.y = 0.3; p.z = z;
      const a = Math.random() * 6.283;
      const sp = 1.4 + Math.random() * 1.6;
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = 1.8 + Math.random() * 1.6;
      p.rx = Math.random() * 6.283; p.ry = Math.random() * 6.283; p.rz = Math.random() * 6.283;
      p.age = 0;
      p.life = 0.55 + Math.random() * 0.35;
      vary(p, 0.36);
    }
    // 小さな光の粒 (種のはじけ): 速く飛んで短い時間で消える (2 周目: 3 個に)
    for (let i = 0; i < 3; i++) {
      const p = take(sparks);
      p.alive = true;
      p.x = x; p.y = 0.32; p.z = z;
      const a = Math.random() * 6.283;
      const sp = 1.6 + Math.random() * 1.8;
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = 2.0 + Math.random() * 1.6;
      p.rx = Math.random() * 6.283; p.ry = Math.random() * 6.283; p.rz = Math.random() * 6.283;
      p.age = 0;
      p.life = 0.3 + Math.random() * 0.25;
      vary(p, 0.24);
    }
  }

  function getTexture(str, good) {
    const key = (good ? 'g:' : 'b:') + str;
    let tex = texCache.get(key);
    if (!tex) {
      tex = textTexture(str, good ? '#ffffff' : '#ff5a5a'); // 減る時は赤い字
      texCache.set(key, tex);
    }
    return tex;
  }

  function spawnFluff(x, y, z, count) {
    let left = count;
    for (const f of fluff) {
      if (left <= 0) break;
      if (f.alive) continue;
      f.alive = true;
      f.x = x + (Math.random() - 0.5) * 5.2;
      f.y = y + Math.random() * 3.0;
      f.z = z + (Math.random() - 0.5) * 0.8;
      f.vx = (Math.random() - 0.5) * 1.4;
      f.vy = 1.1 + Math.random() * 1.7;
      f.vz = 0.4 + Math.random() * 0.9;   // 群れのほうへ流れる
      f.age = 0;
      f.life = FLUFF_LIFE * (0.7 + Math.random() * 0.6);
      f.phase = Math.random() * 6.28;
      left--;
    }
  }

  function flyText(x, y, z, str, good, delta) {
    let slot = texts.find((s) => !s.active);
    if (!slot) slot = texts[0];   // 埋まっていたら一番古いを差し替え
    slot.active = true;
    slot.t = 0;
    slot.x = x; slot.y = y; slot.z = z + 0.3;
    slot.phase = Math.random() * 6.28;
    // 増減の大きさで字の基準サイズ (×30 の見せ場は一段大きい字)
    slot.base = 3.0 + Math.min(1.5, Math.abs(delta || 0) / 500);
    slot.mat.map = getTexture(str, good);
    slot.mat.opacity = 1;
    slot.mat.rotation = 0;
    slot.sprite.visible = true;
  }

  // 門を通った瞬間: 綿毛が舞い、式の字が飛び、地面に輪の光が広がる
  function gateBurst(gateX, gateZ, str, good, delta) {
    const n = Math.max(16, Math.min(80, 20 + Math.round(Math.abs(delta) / 6)));
    spawnFluff(gateX, 0.5, gateZ, n);
    flyText(gateX, 2.3, gateZ, str, good, delta);
    ringBurst(gateX, gateZ, good);
  }

  const dummy = new THREE.Object3D();
  const dustSys = createDust(scene);   // 巨人の足元の埃 (js/dust.js・600 行の決まり)

  // 散る粒: 放物線で飛び、地面に着いてからしごれる (葉はゆらゆら)
  function updateDebris(pool, mesh, dt, t, grav, flutter) {
    let n = 0;
    for (const p of pool) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= p.life) { p.alive = false; continue; }
      p.vy -= grav * dt;
      p.x += p.vx * dt + (flutter ? Math.sin(t * 6 + p.rx) * 0.6 * dt : 0);
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05) { p.y = 0.05; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; }
      const k = p.age / p.life;
      const s = k < 0.7 ? 1 : (1 - k) / 0.3;   // 最後の 30% でしごれる
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx + p.age * 4, p.ry, p.rz + p.age * 3);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      // 粒ごとの色のばらつき (3 周目): 描いた index ごとに instanceColor を書く
      _col.setRGB(p.cr, p.cg, p.cb);
      mesh.setColorAt(n, _col);
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function update(dt, t) {
    updateDebris(fruits, fruitMesh, dt, t, 8.5, false);
    updateDebris(leaves, leafMesh, dt, t, 3.5, true);
    updateDebris(shards, shardMesh, dt, t, 8.0, false);
    updateDebris(sparks, sparkMesh, dt, t, 7.5, false);
    dustSys.update(dt);
    // 光 (撃つ・当たった): 広がって (または縮んで) 暗く消える。
    // 星の光 (flashMesh) と当たる輪 (popRingMesh) の両方がここを通る。
    updateFlashes(flashes, flashMesh, dt);
    updateFlashes(pops, popRingMesh, dt);
    // 綿毛: 舞い上がり、ゆらゆら、しごかれて消える
    let n = 0;
    for (const f of fluff) {
      if (!f.alive) continue;
      f.age += dt;
      if (f.age >= f.life) { f.alive = false; continue; }
      f.vy -= 0.55 * dt;                 // 綿毛はゆっくり降る
      f.x += (f.vx + Math.sin(t * 2.4 + f.phase) * 0.7) * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      if (f.y < 0.1) f.y = 0.1;
      const k = Math.min(1, f.age / f.life);
      const s = Math.sin(Math.PI * k);   // 0 → 1 → 0
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(f.phase + t, f.phase, 0);
      dummy.scale.setScalar(0.4 + 0.6 * s);
      dummy.updateMatrix();
      fluffMesh.setMatrixAt(n++, dummy.matrix);
    }
    fluffMesh.count = n;
    fluffMesh.instanceMatrix.needsUpdate = true;

    // 字: ポップして飛び、しごかれて消える (2 周目: 大きく・わずかに傾いて舞う)
    for (const s of texts) {
      if (!s.active) continue;
      s.t += dt;
      const life = 1.15;
      if (s.t >= life) { s.active = false; s.sprite.visible = false; continue; }
      const k = s.t / life;
      const pop = easeOutBack(Math.min(1, s.t / 0.28));
      const sc = s.base * (0.4 + 0.75 * pop) * (1 - 0.25 * k);
      s.sprite.scale.set(sc, sc * 0.5, 1);
      s.sprite.position.set(
        s.x + Math.sin(s.t * 3 + s.phase) * 0.25,
        s.y + 2.6 * (1 - (1 - k) * (1 - k)),   // ぐんっと上がる
        s.z
      );
      s.mat.rotation = Math.sin(s.t * 3 + s.phase) * 0.12;
      s.mat.opacity = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
    }
    // 輪の光: 地面で広がって (easeOut) 消える
    for (const r of rings) {
      if (!r.active) continue;
      r.t += dt;
      const k = r.t / RING_LIFE;
      if (k >= 1) { r.active = false; r.mesh.visible = false; continue; }
      const s = 1 + 8.5 * (1 - (1 - k) * (1 - k));
      r.mesh.scale.setScalar(s);
      r.mat.opacity = 0.85 * (1 - k);
    }
  }

  // 光のプールの更新 (additive なので暗くすれば消える・毎コマの確保なし)
  function updateFlashes(pool, mesh, dt) {
    let nf = 0;
    for (const f of pool) {
      if (!f.alive) continue;
      f.age += dt;
      if (f.age >= f.life) { f.alive = false; continue; }
      const k = f.age / f.life;
      const s = Math.max(0.01, f.size * (1 + f.grow * k));
      dummy.position.set(f.x, f.y, f.z);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(nf, dummy.matrix);
      const br = 1 - k;
      _col.setRGB(f.r * br, f.g * br, f.b * br);
      mesh.setColorAt(nf, _col);
      nf++;
    }
    mesh.count = nf;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function clear() {
    for (const f of fluff) f.alive = false;
    fluffMesh.count = 0;
    for (const p of fruits) p.alive = false;
    for (const p of leaves) p.alive = false;
    for (const p of shards) p.alive = false;
    for (const p of sparks) p.alive = false;
    dustSys.clear();
    for (const f of flashes) f.alive = false;
    for (const p of pops) p.alive = false;
    for (const r of rings) { r.active = false; r.mesh.visible = false; }
    fruitMesh.count = 0;
    leafMesh.count = 0;
    shardMesh.count = 0;
    sparkMesh.count = 0;
    flashMesh.count = 0;
    popRingMesh.count = 0;
    for (const s of texts) { s.active = false; s.sprite.visible = false; }
  }

  // 今生きている粒の総数 (flow.test.mjs の片付け検査用)。遊びの動作は変えない。
  function counts() {
    let n = 0;
    for (const f of fluff) if (f.alive) n++;
    for (const s of texts) if (s.active) n++;
    for (const r of rings) if (r.active) n++;
    for (const p of fruits) if (p.alive) n++;
    for (const p of leaves) if (p.alive) n++;
    for (const p of shards) if (p.alive) n++;
    for (const p of sparks) if (p.alive) n++;
    n += dustSys.count();
    for (const f of flashes) if (f.alive) n++;
    for (const p of pops) if (p.alive) n++;
    return n;
  }

  return { gateBurst, ringBurst, enemyBurst, muzzle, hitFlash, spawnFluff, dust: dustSys.dust, update, clear, counts };
}