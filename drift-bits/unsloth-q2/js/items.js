// 種の鞘と道具 6 種 (I06)。
// 鞘: コースの数か所に横 1 列。緑と金のどんぐりの形で光って回り、
//     拾われると 4 秒で戻る。拾うと 6 種から 1 つ (順位が後ろほど強い道具)。
// 道具: E で使う (ボットは自分で使う)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeObject } from './dispose.js';

export const ITEMS = [
  { id: 'sail',   name: '追い風の帆' },
  { id: 'whirl',  name: 'つむじ風の種' },
  { id: 'fluff',  name: '綿毛の群れ' },
  { id: 'shield', name: '風見の盾' },
  { id: 'hay',    name: '干し草の壁' },
  { id: 'gust',   name: '突風の輪' },
];

// 順位 1〜8 の重み。順位が後ろのカートほど強い道具 (帆・突風の輪) が出やすい。
const WEIGHTS = {
  //  1位 2位 3位 4位 5位 6位 7位 8位
  sail:   [1, 2, 3, 4, 5, 6, 7, 8],
  whirl:  [6, 6, 5, 5, 4, 4, 3, 3],
  fluff:  [6, 6, 5, 5, 4, 4, 3, 3],
  shield: [6, 6, 5, 5, 4, 4, 3, 3],
  hay:    [6, 6, 5, 5, 4, 4, 3, 3],
  gust:   [0, 1, 2, 3, 4, 5, 6, 8],
};

// 順位から道具を 1 つ引く (rand はテスト用に変えられる)
export function pickItem(rank, rand = Math.random) {
  const r = Math.max(1, Math.min(8, rank | 0)) - 1;
  let total = 0;
  for (const it of ITEMS) total += WEIGHTS[it.id][r];
  let x = rand() * total;
  for (const it of ITEMS) {
    x -= WEIGHTS[it.id][r];
    if (x <= 0) return it;
  }
  return ITEMS[ITEMS.length - 1];
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 干し草の模様 (茶の地 + 藁の線)
function hayTexture() {
  return canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#c9a05c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      const g = 150 + Math.random() * 70;
      ctx.strokeStyle = `rgba(${g},${g * 0.78 | 0},${g * 0.45 | 0},0.6)`;
      ctx.lineWidth = 1 + Math.random() * 1.5;
      const y = Math.random() * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + (Math.random() - 0.5) * 8);
      ctx.stroke();
    }
    // 束ねひも (2 本)
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    for (const x of [w * 0.3, w * 0.7]) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
  });
}

// 干し草の束 (I13): 丸い束の模様に沿う藁 + 束ねひもの 2 本の帯
function hayBaleTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c9a05c';
    ctx.fillRect(0, 0, w, h);
    // 藁 (束の軸に沿う = 縦の線)
    for (let i = 0; i < 240; i++) {
      const g = 150 + Math.random() * 70;
      ctx.strokeStyle = `rgba(${g},${g * 0.78 | 0},${g * 0.45 | 0},0.55)`;
      ctx.lineWidth = 1 + Math.random() * 1.5;
      const x = Math.random() * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (Math.random() - 0.5) * 12, h);
      ctx.stroke();
    }
    // 束ねひも (横 2 本の帯 + 影)
    for (const y of [h * 0.34, h * 0.66]) {
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.strokeStyle = 'rgba(60,38,20,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, y + 5); ctx.lineTo(w, y + 5); ctx.stroke();
    }
    // 干し草のむら (I22): 湿った暗い斑と、日当りの良い明るい藁
    for (let i = 0; i < 7; i++) {
      const cx = Math.random() * w, cy = Math.random() * h;
      const r = 14 + Math.random() * 30;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(120,88,44,0.22)');
      g.addColorStop(1, 'rgba(120,88,44,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    for (let i = 0; i < 120; i++) { // 明るい藁のハイライト
      const g = 205 + Math.random() * 45;
      ctx.strokeStyle = `rgba(${g},${g * 0.85 | 0},${g * 0.55 | 0},${0.25 + Math.random() * 0.3})`;
      ctx.lineWidth = 1;
      const x = Math.random() * w;
      ctx.beginPath();
      ctx.moveTo(x, Math.random() * h);
      ctx.lineTo(x + (Math.random() - 0.5) * 10, Math.random() * h);
      ctx.stroke();
    }
  });
}

// 帆 (I13): しろの地に継ぎ目 + きの裾帯
function sailTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f4eede';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(154,106,63,0.35)'; // 継ぎ目
    ctx.lineWidth = 2;
    for (const x of [0.25, 0.5, 0.75]) {
      ctx.beginPath(); ctx.moveTo(x * w, 0); ctx.lineTo(x * w, h); ctx.stroke();
    }
    ctx.fillStyle = '#e0a83c'; // 裾の金帯
    ctx.fillRect(0, h - 10, w, 10);
    ctx.fillStyle = 'rgba(154,106,63,0.12)'; // 擦れ
    for (let i = 0; i < 12; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 6, 3);
  });
}

// 綿毛 (I13): 真ん中の玉から fibre が放射する小さな房
function fluffTexture() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2 + 0.2;
      const r = 15 + (i % 3) * 5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
      ctx.beginPath(); // 先の小枝
      ctx.moveTo(cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7);
      ctx.lineTo(cx + Math.cos(a + 0.5) * r * 0.95, cy + Math.sin(a + 0.5) * r * 0.95);
      ctx.stroke();
    }
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 9);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
  });
}

// マージ用の小道具 (kart.js と同じ流儀: 非 index に揃えて変換を掛けてから)
function put(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
  m.setPosition(x, y, z);
  g.applyMatrix4(m);
  return g;
}

export function createItems(scene, track, karts, kartMeshes, ui, getRank = () => 1,
  onHit = null, fxHooks = null) {
  const L = track.length;
  const hw = track.halfWidth;

  // --- 種の鞘: 数か所 × 横 1 列 ---
  const POD_ROWS = [0.16, 0.38, 0.62, 0.85]; // コースの進行の割合
  const POD_LAT = [-3.2, -1.6, 0, 1.6, 3.2]; // 横 1 列
  const pods = [];
  for (const fr of POD_ROWS) {
    // I06 深化 (回 39): 各行を基準点 ±60 m で一番キツい曲がりの地点に置く。
    // 「曲がりの入り口 = 道具が要る所」に鞘が現れるので、拾う判断がコースの形と噛み合う。
    const base = fr * L;
    let rowS = base, rowK = -1;
    for (let d = -60; d <= 60; d += 2) {
      const s = ((base + d) % L + L) % L;
      const kk = Math.abs(track.curvatureAt(s));
      if (kk > rowK) { rowK = kk; rowS = s; }
    }
    for (const lat of POD_LAT) {
      const f = track.frameAt(rowS);
      const pos = f.p.clone().addScaledVector(f.right, lat);
      pos.y += 1.0; // 道から浮いて光る
      pods.push({ s: rowS, lateral: lat, pos, active: true, respawn: 0,
        spawnT: 0, phase: Math.random() * Math.PI * 2 });
    }
  }

  // どんぐりの形: 緑のたね + 金のふた (軸付き)。InstancedMesh で 2 draw call。
  const bodyGeo = new THREE.SphereGeometry(0.34, 12, 10);
  bodyGeo.scale(1, 1.22, 1);
  const capGeo = mergeGeometries([
    put(new THREE.SphereGeometry(0.37, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.14, 0),
    put(new THREE.CylinderGeometry(0.045, 0.07, 0.2, 8), 0, 0.4, 0),
  ], false);
  // 鞘は光る (RULES: 光る鞘)。emissive の輝度 × 強度をブルーム閾値 2.2 (線形 HDR) より上にして、
  // UnrealBloomPass でだけ光らせる (昼の光に混ざらない)。pulse でかすかに明滅する。
  const POD_BODY_GLOW = 8.6;
  const POD_CAP_GLOW = 6.2;
  const podBodyMat = new THREE.MeshStandardMaterial({
    color: '#4caf50', emissive: '#3fae4a', emissiveIntensity: POD_BODY_GLOW, roughness: 0.45,
  });
  const podCapMat = new THREE.MeshStandardMaterial({
    color: '#e0a83c', emissive: '#e0a83c', emissiveIntensity: POD_CAP_GLOW, roughness: 0.4, metalness: 0.3,
  });
  const podBodies = new THREE.InstancedMesh(bodyGeo, podBodyMat, pods.length);
  const podCaps = new THREE.InstancedMesh(capGeo, podCapMat, pods.length);
  podBodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  podCaps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  podBodies.frustumCulled = podCaps.frustumCulled = false; // 实例の位置で裁剪されないように
  scene.add(podBodies, podCaps);

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(),
    _e = new THREE.Euler(), _p = new THREE.Vector3(),
    _one = new THREE.Vector3(1, 1, 1), _zero = new THREE.Vector3(0, 0, 0),
    _sv = new THREE.Vector3();

  function updatePods(t, dt) {
    const pulse = 1 + 0.16 * Math.sin(t * 2.6); // 明滅しても輝度は閾値 2.2 を下回らない
    podBodyMat.emissiveIntensity = POD_BODY_GLOW * pulse;
    podCapMat.emissiveIntensity = POD_CAP_GLOW * pulse;
    for (let i = 0; i < pods.length; i++) {
      const p = pods[i];
      if (p.active) {
        // I06 深化 (回 39): 戻った鞘は 0.5 秒で地面から育つ (spawnT が残っている間)
        if (p.spawnT > 0) p.spawnT = Math.max(0, p.spawnT - dt);
        const u = p.spawnT > 0 ? 1 - p.spawnT / 0.5 : 1;
        const g = u * u * (3 - 2 * u); // smoothstep で育つ
        _e.set(0, t * 1.4 + p.phase, 0); // ゆっくり回る
        _q.setFromEuler(_e);
        _p.set(p.pos.x, p.pos.y + Math.sin(t * 2 + p.phase) * 0.12, p.pos.z);
        _sv.setScalar(g);
        _m.compose(_p, _q, _sv);
      } else {
        _q.identity();
        _p.set(p.pos.x, -999, p.pos.z); // 拾われた間は隠す
        _m.compose(_p, _q, _zero);
      }
      podBodies.setMatrixAt(i, _m);
      podCaps.setMatrixAt(i, _m);
    }
    podBodies.instanceMatrix.needsUpdate = true;
    podCaps.instanceMatrix.needsUpdate = true;
  }

  // s の差を輪の上で最短に (−L/2〜L/2)
  function wrapDelta(d) {
    d = ((d % L) + L) % L;
    return d > L / 2 ? d - L : d;
  }

  function checkPickups(dt) {
    for (const p of pods) {
      if (!p.active) {
        p.respawn -= dt; // 拾われた鞘は 4 秒で戻る
        if (p.respawn <= 0) {
          p.active = true;
          p.spawnT = 0.5; // I06 深化 (回 39): 地面から育って戻る
          if (fxHooks) fxHooks('respawn', p.pos.x, p.pos.y, p.pos.z, 0, null);
        }
        continue;
      }
      for (const k of karts) {
        if (k.fallTimer > 0 || k.item) continue; // 持っている間は拾えない
        if (Math.abs(wrapDelta(k.s - p.s)) < 1.5 &&
            Math.abs(k.lateral - p.lateral) < 1.5) {
          p.active = false;
          p.respawn = 4; // 拾われた鞘は 4 秒で戻る
          // I06 深化 (回 39): 拾った所から緑と金の粒が舞い上がる
          if (fxHooks) fxHooks('pickup', p.pos.x, p.pos.y, p.pos.z, 0, k);
          const item = pickItem(getRank(k));
          k.item = item;
          if (k.isPlayer) {
            if (ui) ui.startRoulette(item.name); // HUD の枠で回って決まる
          } else {
            k.itemDelay = 0.6 + Math.random() * 1.8; // ボットは少し考えてから使う
            k.itemHold = 0; // 持ち始めた時間 (I07: 取りすぎない)
          }
          break;
        }
      }
    }
  }

  // --- つむじ風の種 (I13: 土と葉を巻いて回る) ---
  // 円錐は内外で逆向きに回し + 揺れる。葉は共有 InstancedMesh (1 風 8 枚)、
  // 土は fx の粒子 (fxHooks の vortex)。
  const whirlMat = new THREE.MeshBasicMaterial({
    color: '#cfe9d4', transparent: true, opacity: 0.5,
    side: THREE.DoubleSide, depthWrite: false,
  });
  function makeWhirlMesh() {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.6, 12, 1, true), whirlMat);
    outer.position.y = 1.3;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.6, 10, 1, true), whirlMat);
    inner.position.y = 0.8;
    g.add(outer, inner);
    g.userData.outer = outer;
    g.userData.inner = inner;
    return g;
  }
  const LEAVES_PER_WHIRL = 8;
  const LEAF_MAX = 64;
  const leafIM = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.2, 0.13),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    LEAF_MAX);
  leafIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leafIM.frustumCulled = false;
  scene.add(leafIM);
  {
    // 葉の色: みどりの明暗を混ぜる
    const c = new THREE.Color();
    for (let i = 0; i < LEAF_MAX; i++) {
      c.set(i % 2 ? '#2f7d3c' : '#79c477');
      leafIM.setColorAt(i, c);
    }
    leafIM.instanceColor.needsUpdate = true;
  }
  let whirls = [];
  function spawnWhirl(k) {
    const s = ((k.s - 3.5) % L + L) % L; // かートの後ろに落とす
    const f = track.frameAt(s);
    const g = makeWhirlMesh();
    g.position.copy(f.p).addScaledVector(f.right, k.lateral);
    g.position.y += 0.1;
    scene.add(g);
    whirls.push({ s, lateral: k.lateral, t: 8, g, hit: new Set(),
      age: 0, spin: Math.random() * Math.PI * 2 });
  }
  // 葉はつむじ風のまわりを這い上がって回る (使っていない枠は隠す)
  function updateLeaves() {
    let slot = 0;
    for (const w of whirls) {
      if (slot + LEAVES_PER_WHIRL > LEAF_MAX) break;
      for (let j = 0; j < LEAVES_PER_WHIRL; j++) {
        const h = (w.age * 1.15 + j * 0.325) % 2.6; // 這い上がる
        const ang = w.spin * 1.1 + j * (Math.PI * 2 / LEAVES_PER_WHIRL) + h * 1.6;
        const r = 0.32 + h * 0.5; // 高さが上がるほど巻く半径も広がる
        _e.set(0.7, ang + Math.PI / 2, 0.3);
        _q.setFromEuler(_e);
        _p.set(w.g.position.x + Math.cos(ang) * r,
          w.g.position.y + 0.15 + h,
          w.g.position.z + Math.sin(ang) * r);
        _sv.setScalar(0.75 + 0.3 * Math.sin(j * 2.3 + w.age));
        _m.compose(_p, _q, _sv);
        leafIM.setMatrixAt(slot++, _m);
      }
    }
    _m.makeScale(0, 0, 0);
    for (; slot < LEAF_MAX; slot++) leafIM.setMatrixAt(slot, _m);
    leafIM.instanceMatrix.needsUpdate = true;
  }
  function updateWhirls(dt) {
    for (const w of whirls) {
      w.t -= dt;
      w.age += dt;
      w.spin += dt * 8; // その場で回り続ける
      const ud = w.g.userData;
      ud.outer.rotation.y = w.spin;        // 内外で逆向き
      ud.inner.rotation.y = -w.spin * 1.7;
      w.g.rotation.z = Math.sin(w.age * 3.1) * 0.06; // グラグラ揺れる
      const s = 1 + 0.07 * Math.sin(w.age * 5.3);
      w.g.scale.set(s, 1 + 0.09 * Math.sin(w.age * 4.1 + 1), s);
      if (fxHooks) fxHooks('vortex', w.g.position.x, w.g.position.y, w.g.position.z, dt);
      for (const k of karts) {
        if (w.hit.has(k) || k.fallTimer > 0) continue;
        if (Math.abs(wrapDelta(k.s - w.s)) < 1.6 &&
            Math.abs(k.lateral - w.lateral) < 1.6) {
          w.hit.add(k);
          if (k.shieldBlocks()) { // 盾でねば返す: 風ははじかれて消える (I18)
            if (onHit) onHit(k, 'block');
            w.t = 0;
            continue;
          }
          if (onHit) onHit(k, 'whirl'); // 当たった時の粒 (I12)
          k.spinTimer = k.spinDur; // 1 回転して遅くなる
          k.speed *= 0.55;
          k.recoverTimer = 1.6; // 当たったら立て直す (I07・ボットが中心へ戻る)
        }
      }
    }
    whirls = whirls.filter(w => {
      if (w.t <= 0) { scene.remove(w.g); return false; }
      return true;
    });
    updateLeaves();
  }

  // --- 綿毛の群れ (I13: ふわふわ漂う) ---
  // 房の texture (繊維が放射する) + 1 個ずつ揺らめく。
  const fluffMat = new THREE.PointsMaterial({
    color: '#fbfaf2', size: 0.55, map: fluffTexture(),
    transparent: true, opacity: 0.95, depthWrite: false,
  });
  function makeFluffMesh() {
    const n = 26;
    const pos = new Float32Array(n * 3);
    const base = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.1;
      base[i * 3] = Math.cos(a) * r;
      base[i * 3 + 1] = 0.6 + Math.random() * 1.2;
      base[i * 3 + 2] = Math.sin(a) * r;
      phase[i] = Math.random() * Math.PI * 2;
      pos[i * 3] = base[i * 3];
      pos[i * 3 + 1] = base[i * 3 + 1];
      pos[i * 3 + 2] = base[i * 3 + 2];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, fluffMat);
    pts.userData.base = base;
    pts.userData.phase = phase;
    return pts;
  }
  let fluffs = [];
  function spawnFluff(k) {
    const s = (k.s + 2) % L; // かートの少し前
    const f = track.frameAt(s);
    const g = makeFluffMesh();
    g.position.copy(f.p).addScaledVector(f.right, k.lateral);
    scene.add(g);
    fluffs.push({ s, lateral: k.lateral, t: 6, g, hit: new Set(),
      phase: Math.random() * Math.PI * 2 });
  }
  function updateFluffs(dt) {
    for (const f of fluffs) {
      f.t -= dt;
      f.s = (f.s + 7 * dt) % L; // 前へゆっくり漂う
      const fr = track.frameAt(f.s);
      f.g.position.copy(fr.p).addScaledVector(fr.right, f.lateral);
      f.g.position.y += 0.1 * Math.sin(t * 2 + f.phase); // 雲ごと上下に揺れる
      f.g.rotation.y += dt * 0.6;
      // 1 個ずつふわふわ揺らめく (I13)
      const pa = f.g.geometry.attributes.position;
      const base = f.g.userData.base, phase = f.g.userData.phase;
      for (let i = 0; i < phase.length; i++) {
        const ph = phase[i];
        pa.setXYZ(i,
          base[i * 3] + Math.cos(t * 1.3 + ph) * 0.16,
          base[i * 3 + 1] + Math.sin(t * 1.9 + ph * 1.7) * 0.12,
          base[i * 3 + 2] + Math.sin(t * 1.1 + ph) * 0.16);
      }
      pa.needsUpdate = true;
      for (const k of karts) {
        if (f.hit.has(k) || k.fallTimer > 0) continue;
        if (Math.abs(wrapDelta(k.s - f.s)) < 1.8 &&
            Math.abs(k.lateral - f.lateral) < 1.8) {
          f.hit.add(k);
          if (k.shieldBlocks()) { // 盾でねば返す: 綿毛の雲ははじかれて消える (I18)
            if (onHit) onHit(k, 'block');
            f.t = 0;
            continue;
          }
          if (onHit) onHit(k, 'fluff');
          k.slowTimer = 2; // 2 秒間、最高速が落ちる
          k.recoverTimer = 1.2;
        }
      }
    }
    fluffs = fluffs.filter(f => {
      if (f.t <= 0) { scene.remove(f.g); return false; }
      return true;
    });
  }

  // --- 突風の輪 (I13: 3 枚の輪が時間差で広がり + 風の筋) ---
  const gustMat = new THREE.MeshBasicMaterial({
    color: '#a8d8f0', transparent: true, opacity: 0.7, depthWrite: false,
  });
  const GUST_RINGS = 3;
  const GUST_SPREAD = 1.05; // 1 枚の輪が広がる時間
  const GUST_GAP = 0.18;    // 輪と輪の時間差
  let gusts = [];
  function spawnGust(k) {
    const g = new THREE.Group();
    const rings = [];
    for (let i = 0; i < GUST_RINGS; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 8, 40), gustMat.clone());
      ring.rotation.x = Math.PI / 2;
      ring.visible = false;
      g.add(ring);
      rings.push(ring);
    }
    const f = track.frameAt(k.s);
    g.position.copy(f.p).addScaledVector(f.right, k.lateral);
    g.position.y += 0.6;
    scene.add(g);
    const t0 = GUST_GAP * (GUST_RINGS - 1) + GUST_SPREAD + 0.25;
    gusts.push({ s: k.s, lateral: k.lateral, owner: k, t: t0, t0, g, rings, hit: new Set() });
  }
  function updateGusts(dt) {
    for (const g of gusts) {
      g.t -= dt;
      const age = g.t0 - g.t;
      let rHit = 0; // 当たり判定は一番広がっている輪の半径
      for (let i = 0; i < g.rings.length; i++) {
        const p = (age - i * GUST_GAP) / GUST_SPREAD;
        const ring = g.rings[i];
        if (p <= 0 || p >= 1) { ring.visible = false; continue; }
        ring.visible = true;
        const r = 1 + 7 * p;
        ring.scale.set(r, r, 1);
        ring.material.opacity = 0.75 * Math.pow(1 - p, 1.15);
        rHit = Math.max(rHit, r);
      }
      if (rHit > 0 && fxHooks) fxHooks('gust', g.g.position.x, g.g.position.y, g.g.position.z, dt);
      for (const k of karts) {
        if (rHit <= 0) break;
        if (k === g.owner || g.hit.has(k) || k.fallTimer > 0) continue; // 使った本人は押されない (I18)
        const ds = wrapDelta(k.s - g.s), dl = k.lateral - g.lateral;
        if (Math.hypot(ds, dl) < rHit) {
          g.hit.add(k);
          if (k.shieldBlocks()) { // 盾でねば返す: 風の輪ははじかれて消える (I18)
            if (onHit) onHit(k, 'block');
            g.t = 0;
            continue;
          }
          if (onHit) onHit(k, 'gust');
          k.latVel += (dl >= 0 ? 1 : -1) * 4.5; // 横に押す
          k.recoverTimer = 1.2; // 押されたら立て直す (I07)
        }
      }
    }
    gusts = gusts.filter(g => {
      if (g.t <= 0) { scene.remove(g.g); return false; }
      return true;
    });
  }

  // --- 干し草の壁 (I13: 丸い束 + 束ねひも + 端の藁) ---
  const hayMat = new THREE.MeshStandardMaterial({ map: hayBaleTexture(), roughness: 1 });
  const strawMat = new THREE.MeshStandardMaterial({ color: '#d9b45c', roughness: 1 });
  const baleGeo = new THREE.CylinderGeometry(0.52, 0.52, 1.7, 14, 1, false);
  baleGeo.rotateZ(Math.PI / 2); // 束を横に寝かせる (軸を x 方向に)
  // 束の両端から突き出す藁 (5 本ずつまとめて 1 メッシュ)
  const strawEndsGeo = (() => {
    const parts = [];
    for (const side of [1, -1]) {
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        const g = new THREE.ConeGeometry(0.035, 0.42, 5);
        g.rotateZ(side * Math.PI / 2); // 外向き
        g.translate(side * 1.03, Math.cos(a) * 0.3, Math.sin(a) * 0.3);
        parts.push(g.toNonIndexed());
      }
    }
    return mergeGeometries(parts, false);
  })();
  let hay = [];
  function spawnHay(k) {
    for (const off of [-2.6, 0, 2.6]) {
      const lat = Math.max(-(hw - 1.2), Math.min(hw - 1.2, k.lateral + off));
      const s = ((k.s - 2.5) % L + L) % L;
      const f = track.frameAt(s);
      const grp = new THREE.Group();
      const m = new THREE.Mesh(baleGeo, hayMat);
      m.castShadow = true;
      const ends = new THREE.Mesh(strawEndsGeo, strawMat);
      grp.add(m, ends);
      grp.position.copy(f.p).addScaledVector(f.right, lat);
      grp.position.y += 0.55;
      grp.rotation.y = f.yaw + Math.PI / 2; // 道に平行に並べる
      scene.add(grp);
      hay.push({ s, lateral: lat, t: 10, m: grp, hit: new Set() });
    }
  }
  function updateHay(dt) {
    for (const b of hay) {
      b.t -= dt;
      if (b.t < 1.5) b.m.position.y -= dt * 0.8; // 消える前にずぶっと沈む
      for (const k of karts) {
        if (b.hit.has(k) || k.fallTimer > 0) continue;
        if (Math.abs(wrapDelta(k.s - b.s)) < 1.3 &&
            Math.abs(k.lateral - b.lateral) < 1.4) {
          b.hit.add(k);
          if (k.shieldBlocks()) { // 盾でねば返す: 干し草の束ははじかれて消える (I18)
            if (onHit) onHit(k, 'block');
            b.t = 0;
            continue;
          }
          if (onHit) onHit(k, 'hay');
          k.speed *= 0.45; // ぶつかると遅くなる
          k.recoverTimer = 1.6;
        }
      }
    }
    hay = hay.filter(b => {
      if (b.t <= 0) { scene.remove(b.m); return false; }
      return true;
    });
  }

  // --- 風見の盾 (I13: 風見は輪より速く回り、光る) ---
  // emissive の輝度 (Rec.709 ≈0.44) × 強度 > ブルーム閾値 2.2 で光らせる。
  const VANE_GLOW = 5.4;
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e0a83c', emissive: '#e0a83c', emissiveIntensity: VANE_GLOW,
    roughness: 0.4, metalness: 0.4,
  });
  const vaneMat = new THREE.MeshStandardMaterial({ color: '#f4eede', roughness: 0.6 });
  const shields = kartMeshes.map(() => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.05, 8, 28), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.1;
    const vane = new THREE.Group(); // 風見の軸: 輪より速く回る
    const arrow = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.05), vaneMat);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 8), goldMat);
    head.rotation.z = -Math.PI / 2;
    head.position.x = 0.5;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.02), goldMat);
    tail.position.x = -0.4;
    arrow.add(shaft, head, tail);
    arrow.position.set(1.55, 1.1, 0);
    vane.add(arrow);
    g.add(ring, vane);
    g.userData.vane = vane;
    g.visible = false;
    scene.add(g);
    return g;
  });

  // --- 追い風の帆 (I13: 帆が立って膨らむ) ---
  // 枕状に膨らんだ曲面の帆。使うとマストから立ち上がり (scale.y)、
  // 風を受けて横に膨らむ (scale.z) + たなびく。
  const sailMat = new THREE.MeshStandardMaterial({
    color: '#ffffff', map: sailTexture(), roughness: 0.7, side: THREE.DoubleSide,
  });
  const mastMat = new THREE.MeshStandardMaterial({ color: '#9a6a3f', roughness: 0.9 });
  const sailGeo = (() => {
    const geo = new THREE.PlaneGeometry(0.8, 1.15, 10, 8);
    geo.translate(0.4, 0.575, 0); // マスト側の縁を u=0 に
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const u = pa.getX(i) / 0.8, v = pa.getY(i) / 1.15;
      pa.setZ(i, 0.3 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)); // 枕状の膨らみ
    }
    geo.computeVertexNormals();
    return geo;
  })();
  const sails = kartMeshes.map(m => {
    const g = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 1.5, 8), mastMat);
    mast.position.set(0, 1.15, -1.05);
    const sail = new THREE.Mesh(sailGeo, sailMat);
    sail.position.set(0, 0.5, -1.05);
    sail.rotation.y = Math.PI / 2; // 進行方向に直角に立てる (膨らみは横)
    g.add(mast, sail);
    g.visible = false;
    m.root.add(g);
    return { g, sail, anim: 0 };
  });

  // --- ボットの道具のタイミング (I07): 場面に合わせて使う ---
  // ds = wrapDelta(他の台の s - 自分の s)。正 = 前、負 = 後ろ。
  function near(k, dsLo, dsHi) {
    for (const o of karts) {
      if (o === k || o.fallTimer > 0 || o.finished) continue;
      const ds = wrapDelta(o.s - k.s);
      if (ds > dsLo && ds < dsHi) return true;
    }
    return false;
  }
  function botShouldUse(k) {
    if (k.itemHold > 7) return true; // 7 秒以上取りすぎない
    const it = k.item;
    if (!it) return false;
    switch (it.id) {
      case 'sail': {
        // 直線で使う: 前方 24 m に急曲がりがない かつ 一定以上の速さ。
        // 追い越しかけ (ゴム紐が働いている・I29) なら、遅くても使う (I07 深化・回 40)。
        let sharp = 0;
        for (const off of [8, 16, 24]) {
          sharp = Math.max(sharp, Math.abs(track.curvatureAt(k.s + off)));
        }
        return sharp < 0.006 && (k.speed > k.maxSpeed * 0.45 || k._rubber > 1.05);
      }
      case 'whirl':
        // 後ろに置く物 (即効の罠): 背後 9 m 以内に誰かが近づいた時 (I07 深化・回 40)
        return near(k, -9, -1);
      case 'hay':
        // 後ろに置く物 (長持ちする壁): 背後 1〜14 m に誰か (追われている時)
        return near(k, -14, -1);
      case 'fluff':
        return near(k, 2, 30);   // 前へ投げる物: 前にカートがいる時
      case 'gust':
        return near(k, -7, 7);   // 近くの押し: 前後 7 m 以内に誰か
      case 'shield':
        // 守り: 当たる道具は後ろから落とす物が多いので、背後 12 m 以内に誰かがいる時 (回 40)
        return near(k, -12, 1);
    }
    return true;
  }

  // --- 使う ---
  let used = 0; // 使われた道具の数 (テスト・集計用)
  function use(k) {
    const it = k.item;
    if (!it) return false;
    k.item = null;
    used++;
    k.gestureTimer = 0.9; // 道具を使う時の手振り (I27・main.js が腕を上げる)
    switch (it.id) {
      case 'sail':   k.sailTimer = 3; break;        // 3 秒間速くなる
      case 'whirl':  spawnWhirl(k); break;          // 後ろに落とす
      case 'fluff':  spawnFluff(k); break;          // 前へ漂う
      case 'shield': k.shieldTimer = 6; break;      // 6 秒囲む
      case 'hay':    spawnHay(k); break;            // 後ろに 3 つ
      case 'gust':   spawnGust(k); break;           // 輪を広げる
    }
    return true;
  }

  // --- リセット (再戦のとき) ---
  function reset() {
    for (const w of whirls) scene.remove(w.g);
    for (const f of fluffs) scene.remove(f.g);
    for (const g of gusts) scene.remove(g.g);
    for (const b of hay) scene.remove(b.m);
    whirls = []; fluffs = []; gusts = []; hay = [];
    for (const p of pods) { p.active = true; p.respawn = 0; p.spawnT = 0; }
    for (const s of sails) { s.anim = 0; s.g.visible = false; }
    for (const g of shields) g.visible = false;
  }

  let t = 0;
  function update(dt) {
    t += dt;
    updatePods(t, dt);
    checkPickups(dt);
    // ボットは自分で道具を使う: 場面が合ったら使い、合わなければ少し待って再検討
    // 立て直し中・回転中・落ちている間は使わない (I07 深化・回 40)
    for (const k of karts) {
      if (!k.isPlayer && k.item &&
          k.recoverTimer <= 0 && k.spinTimer <= 0 && k.fallTimer <= 0) {
        k.itemHold += dt;
        k.itemDelay -= dt;
        if (k.itemDelay <= 0) {
          if (botShouldUse(k)) use(k);
          else k.itemDelay = 0.4 + Math.random() * 0.5;
        }
      }
    }
    updateWhirls(dt);
    updateFluffs(dt);
    updateGusts(dt);
    updateHay(dt);
    // 盾と帆の見た目 (I13)
    goldMat.emissiveIntensity = VANE_GLOW + 0.25 * Math.sin(t * 5); // 光の明滅
    for (let i = 0; i < karts.length; i++) {
      const k = karts[i];
      const sh = shields[i];
      if (k.shieldTimer > 0) {
        sh.visible = true;
        sh.position.copy(k.pos);
        sh.rotation.y += dt * 1.6;                   // 輪はゆっくり
        sh.userData.vane.rotation.y += dt * 4.5;     // 風見は速く回る
      } else if (sh.visible) {
        sh.visible = false;
      }
      // I06 深化 (回 39): 帆が立っている間、かートの後ろに風の筋を引く (8 台全部)
      if (k.sailTimer > 0 && fxHooks) {
        fxHooks('sail', k.pos.x, k.pos.y, k.pos.z, dt, k);
      }
      const sa = sails[i];
      const want = k.sailTimer > 0 ? 1 : 0;
      sa.anim += (want - sa.anim) * Math.min(1, dt * (want ? 3.2 : 8));
      sa.g.visible = sa.anim > 0.02;
      if (sa.g.visible) {
        const e = sa.anim * sa.anim * (3 - 2 * sa.anim); // 滑らかに立つ
        sa.g.scale.y = 0.25 + 0.75 * e;                        // 帆が立つ
        sa.sail.scale.z = 0.35 + 0.65 * e + 0.1 * e * Math.sin(t * 11); // 膨らむ + たなびく
        sa.sail.scale.x = 0.85 + 0.15 * e;
        sa.g.rotation.z = Math.sin(t * 9) * 0.04 * e;
      }
    }
  }

  // コースの切り替え (I16) でこのコースの道具_world を片付ける
  function dispose() {
    reset(); // 場に出ている効果 (つむじ風・綿毛・突風・干し草) を外す
    disposeObject(podBodies);
    disposeObject(podCaps);
    disposeObject(leafIM);
    for (const g of shields) disposeObject(g);
    for (const s of sails) disposeObject(s.g);
  }

  return {
    pods, use, update, reset, pickItem, dispose,
    // 見た目テスト用の内訳 (I13)
    parts: { sails, shields, leafIM, goldMat },
    // テストと点検用の内訳 (今 active な効果の数)
    get counts() {
      return { whirls: whirls.length, fluffs: fluffs.length, gusts: gusts.length, hay: hay.length, used };
    },
  };
}