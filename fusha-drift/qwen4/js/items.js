// 種の鞘と道具 6 種 (第 7 回)
// 第 15 回: 道具ごとの見た目を作り込んだ (どれも既存のゲームの道具に似せない)。
//   - 追い風の帆: 柱が立って帆が横木から下りて開き、風で後ろへ膨らむ。
//     布は canvas の模様 (陽向の継ぎ目 + 橘の縁)。柱の上には橘の旗がひらひら。
//   - つむじ風の種: 3 本の腕にもつれた漏斗が回り、根もとから土の粒と
//     若葉の葉が舞い上がる (粒は共通の粒子システムから出す)。
//   - 綿毛の群れ: 綿毛一本ずつのスプライト (canvas: ふわの光 + 放射する糸 + 種) が
//     個別に漂い、後ろに小さな種を落とす。
//   - 風見の盾: 風見 (陽向の矢じり + 汐の尾) が柱のまわりを回り、
//     矢じりは HDR の光で脈打つ (bloom の閾値 1.2 を越えて光る)。
//   - 干し草の束: 茎の canvas 模様 + 両端から突き出す茎 + 紐の帯 (2 材质)。
//   - 突風の輪: 主の輪に追いつく細い輪 2 つ + 帯に沿って汐の粒が散る。
// 動きと当たりの計算は main.js が持ち、ここは形と寿命のある見せ物の生成・更新。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SAMPLES } from './track.js';

export const ITEM_NAMES = ['追い風の帆', 'つむじ風の種', '綿毛の群れ', '風見の盾', '干し草の壁', '突風の輪'];

// 順位 (1〜8) から道具を 1 つ引く。後ろほど強い道具が出やすい。
export function pickItemName(position) {
  const strong = position >= 6 ? 3.2 : position >= 4 ? 1.6 : 0.6;
  const table = [
    ['追い風の帆', strong],
    ['突風の輪', strong * 0.95],
    ['つむじ風の種', 1.2],
    ['綿毛の群れ', 1.1],
    ['風見の盾', 1.1],
    ['干し草の壁', 1.0],
  ];
  let sum = 0;
  for (const [, w] of table) sum += w;
  let x = Math.random() * sum;
  for (const [name, w] of table) {
    x -= w;
    if (x <= 0) return name;
  }
  return table[0][0];
}

// merge のために非 index へ。頂点色を刷り込む (kart.js と同じ流儀)。
function flat(g) { return g.index ? g.toNonIndexed() : g; }
function paint(g, hex) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

// 線形色 (粒子システムに渡す用)
const linC = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

// ---- canvas の模様 (第 15 回: 道具ごとの布・茎・綿毛・粒) ----
function makeCanvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  return cv;
}

// 帆の布: 陽向の黄 + 縦のパネルの継ぎ目 + 横のステッチ + 橘の縁取り
function sailTexture() {
  const cv = makeCanvas(128, 128);
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#f6d465');
  grad.addColorStop(0.5, '#f2c230');
  grad.addColorStop(1, '#e2b024');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  // 縦のパネル (布を縫い合わせた継ぎ目)
  g.strokeStyle = 'rgba(160, 110, 20, 0.45)';
  g.lineWidth = 2;
  for (const x of [32, 64, 96]) {
    g.beginPath(); g.moveTo(x, 8); g.lineTo(x, 120); g.stroke();
  }
  // 横のステッチ (破線 2 本)
  g.strokeStyle = 'rgba(140, 95, 15, 0.55)';
  g.lineWidth = 1.5;
  g.setLineDash([5, 4]);
  for (const y of [42, 88]) {
    g.beginPath(); g.moveTo(8, y); g.lineTo(120, y); g.stroke();
  }
  g.setLineDash([]);
  // 橘の縁取り
  g.strokeStyle = '#e8622d';
  g.lineWidth = 8;
  g.strokeRect(4, 4, 120, 120);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 干し草: 陽向の地に軸に沿った茎の筋 (縦) + 節
function strawTexture() {
  const cv = makeCanvas(256, 128);
  const g = cv.getContext('2d');
  g.fillStyle = '#d8b45a';
  g.fillRect(0, 0, 256, 128);
  const cols = ['#e8cf8a', '#c8a44a', '#a8863a', '#b99a4e', '#9aa05a', '#f0dfa8'];
  for (let i = 0; i < 170; i++) {
    const x = Math.random() * 256;
    const y0 = Math.random() * 128 - 20;
    const len = 30 + Math.random() * 95;
    g.strokeStyle = cols[(Math.random() * cols.length) | 0];
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    g.moveTo(x, y0);
    g.quadraticCurveTo(x + (Math.random() - 0.5) * 9, y0 + len * 0.5,
      x + (Math.random() - 0.5) * 7, y0 + len);
    g.stroke();
  }
  // 節 (暗い小さな楕円)
  for (let i = 0; i < 12; i++) {
    g.fillStyle = 'rgba(120, 92, 34, 0.55)';
    g.beginPath();
    g.ellipse(Math.random() * 256, Math.random() * 128, 2.5, 4.5, Math.random(), 0, 7);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

// 紐の縄のより目 (第 24 回 / I22): 斜めの暗い線が交互に並ぶ。帯の筒に張る。
function ropeTexture() {
  const cv = makeCanvas(64, 32);
  const g = cv.getContext('2d');
  g.fillStyle = '#a8863a';
  g.fillRect(0, 0, 64, 32);
  // より目: 右上がりの斜線 (暗) とその隣の淡い線
  for (let x = -32; x < 64; x += 8) {
    g.strokeStyle = 'rgba(96,74,28,0.65)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x, 34);
    g.lineTo(x + 14, -2);
    g.stroke();
    g.strokeStyle = 'rgba(214,180,104,0.5)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x + 3, 34);
    g.lineTo(x + 17, -2);
    g.stroke();
  }
  // 紐の毛羽立ち
  for (let i = 0; i < 40; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(150,116,48,0.5)' : 'rgba(226,196,120,0.5)';
    g.fillRect(Math.random() * 64, Math.random() * 32, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

// 綿毛一本: ふわふわの光 + 中心から放射する糸 (先についてる小さな種)
function fluffTexture() {
  const cv = makeCanvas(64, 64);
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 253, 246, 0.9)');
  grad.addColorStop(0.5, 'rgba(250, 246, 236, 0.4)');
  grad.addColorStop(1, 'rgba(250, 246, 236, 0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill();
  g.lineWidth = 1.4;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const r1 = 9, r2 = 23 + (i % 3) * 2.5;
    g.strokeStyle = 'rgba(255, 255, 250, 0.75)';
    g.beginPath();
    g.moveTo(32 + Math.cos(a) * r1, 32 + Math.sin(a) * r1);
    g.quadraticCurveTo(
      32 + Math.cos(a) * (r1 + r2) * 0.55, 32 + Math.sin(a) * (r1 + r2) * 0.55,
      32 + Math.cos(a + 0.14) * r2, 32 + Math.sin(a + 0.14) * r2);
    g.stroke();
    g.fillStyle = 'rgba(255, 255, 250, 0.9)';
    g.beginPath();
    g.arc(32 + Math.cos(a + 0.14) * r2, 32 + Math.sin(a + 0.14) * r2, 1.6, 0, 7);
    g.fill();
  }
  // 真ん中の種 (砂陽)
  g.fillStyle = 'rgba(216, 180, 90, 0.9)';
  g.beginPath(); g.arc(32, 32, 3, 0, 7); g.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// つむじ風の粒用: やわらかい丸 (角が見えないように)
function dotTexture() {
  const cv = makeCanvas(32, 32);
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---- 種の鞘 (どんぐりの形・1 色の頂点色 + 金の光) ----
function podGeometry() {
  // 実 (若葉の緑・縦に長い球)
  const body = paint(flat(new THREE.SphereGeometry(0.32, 12, 10)), 0x3fae5a);
  body.scale(1, 1.2, 1);
  // 帽子 (陽向の金・上半分の球)
  const cap = paint(
    flat(new THREE.SphereGeometry(0.345, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)),
    0xf2c230);
  cap.translate(0, 0.14, 0);
  // 軸 (鉄墨の小さな筒)
  const stem = paint(flat(new THREE.CylinderGeometry(0.045, 0.06, 0.18, 8)), 0x3a3f4a);
  stem.translate(0, 0.5, 0);
  return mergeGeometries([body, cap, stem], false);
}

// コースに横 1 列ずつ並べる。InstancedMesh 1 つ (draw call 1)。
export function createPods(scene, track) {
  const rows = [0.10, 0.28, 0.46, 0.64, 0.82]; // 面の t の位置 (門 0 を避ける)
  const lats = [-4.6, -2.3, 0, 2.3, 4.6];      // 横 1 列 (道幅 12 の内側)
  const count = rows.length * lats.length;

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.4, metalness: 0.1,
    // 金の光: 輝度 ~1.4 で bloom の閾値 1.2 を超えて光る (第 12 回で閾値に合わせて上げ)
    emissive: 0xf2c230, emissiveIntensity: 2.4,
  });
  const inst = new THREE.InstancedMesh(podGeometry(), mat, count);
  inst.castShadow = true;
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(inst);

  const pods = [];
  rows.forEach((t, ri) => lats.forEach((lat, li) => {
    const i = Math.floor(t * SAMPLES) % SAMPLES;
    const p = track.samples[i], n = track.normals[i];
    pods.push({
      x: p.x + n.x * lat, y: p.y + 1.3, z: p.z + n.z * lat,
      alive: true, respawn: 0, phase: (ri * lats.length + li) * 1.7,
    });
  }));

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(),
    e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  let time = 0;

  // racing: true の時だけ拾いと 4 秒の復帰が進む (タイトルでは回り続けるだけ)
  function update(dt, racers, onPickup, racing) {
    time += dt;
    for (let i = 0; i < pods.length; i++) {
      const pod = pods[i];
      if (!pod.alive) {
        if (racing) {
          pod.respawn -= dt;
          if (pod.respawn <= 0) pod.alive = true;
        }
      } else if (racing) {
        for (const r of racers) {
          const dx = r.pos.x - pod.x, dz = r.pos.z - pod.z;
          if (dx * dx + dz * dz < 2.6 && Math.abs(r.pos.y + 0.6 - pod.y) < 2.4) {
            if (onPickup(pod, r)) { pod.alive = false; pod.respawn = 4; }
            break;
          }
        }
      }
      const sc = pod.alive ? 1 : 0.0001; // 無くなったら見えない所へ潰す
      const y = pod.y + (pod.alive ? Math.sin(time * 2 + pod.phase) * 0.16 : -50);
      e.set(0, time * 1.6 + pod.phase, 0);
      q.setFromEuler(e);
      v.set(pod.x, y, pod.z);
      s.set(sc, sc, sc);
      m4.compose(v, q, s);
      inst.setMatrixAt(i, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  return { update };
}

// ---- 道具の見せ物 (寿命のある物。当たり判定は main.js が配列を見て行う) ----
// particles: 共通の粒子システム (第 14 回)。つむじ風の土と葉・綿毛の種・輪の粒を出す。
export function createItemFx(scene, particles = null) {
  const clothTex = sailTexture();
  const strawTex = strawTexture();
  const fluffTex = fluffTexture();
  const dotTex = dotTexture();

  // 巻き上げる土と葉・散る粒の色 (線形)
  const DIRT_C = linC(0xc9a55b);
  const DIRT_D = linC(0x8a744a);
  const LEAF_C = linC(0x3fae5a);
  const LEAF_D = linC(0x2c7a44);
  const SEED_C = linC(0xf4efe4);
  const RING_C = linC(0xbfe0ff);

  const whirls = [], fluffs = [], bales = [], rings = [];

  // 共有する material (dispose しない物)
  const SHARED_MATS = new Set();

  // つむじ風: 3 本の腕にもつれた漏斗 (土色 → 淡汐の粒)。その場で回り、
  // 根もとから土の粒と葉を舞い上げる (第 15 回)。
  function spawnWhirl(x, y, z, owner) {
    const ARMS = 3, PER = 26, N = ARMS * PER;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const cDirt = new THREE.Color(0xc9a55b), cAir = new THREE.Color(0x9fc8f0);
    const c = new THREE.Color();
    let i = 0;
    for (let arm = 0; arm < ARMS; arm++) {
      for (let k = 0; k < PER; k++, i++) {
        const h = k / (PER - 1);                       // 0 = 根もと, 1 = 上端
        const a = (arm / ARMS) * Math.PI * 2 + h * 4.6; // 腕ごとにずれてねじれる
        const r = 0.22 + h * 0.72 + (Math.random() - 0.5) * 0.06;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = h * 2.3;
        pos[i * 3 + 2] = Math.sin(a) * r;
        c.copy(cDirt).lerp(cAir, Math.min(1, h * 1.4)); // 根もとが土色、上は淡い風
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      map: dotTex, size: 0.3, vertexColors: true,
      transparent: true, opacity: 0.9, depthWrite: false,
    });
    const mesh = new THREE.Points(geo, mat);
    mesh.position.set(x, y + 0.05, z);
    scene.add(mesh);
    whirls.push({ mesh, x, y, z, owner, t: 8, hit: new Set(), dirtT: 0, leafT: 0 });
  }

  // 綿毛の群れ: 綿毛一本ずつのスプライトが個別に漂う塊 (第 15 回)。
  // 大きな綿毛 12 + 小さな種 14 の 2 つの Points。後ろに種を落とす。
  function spawnFluff(x, y, z, heading, owner) {
    function cloud(n, size, rMin, rMax) {
      const base = new Float32Array(n * 3);
      const ph = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
        const r = rMin + Math.random() * (rMax - rMin);
        base[i * 3] = Math.sin(b) * Math.cos(a) * r;
        base[i * 3 + 1] = Math.cos(b) * r * 0.6;
        base[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r;
        ph[i] = Math.random() * 6.28;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
      const mat = new THREE.PointsMaterial({
        map: fluffTex, size, transparent: true, opacity: 0.95,
        depthWrite: false, alphaTest: 0.03,
      });
      const mesh = new THREE.Points(geo, mat);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      return { mesh, base, ph, n };
    }
    const puffs = cloud(12, 0.5, 0.25, 0.75);
    const seeds = cloud(14, 0.16, 0.45, 1.05);
    fluffs.push({
      meshes: [puffs.mesh, seeds.mesh], clouds: [puffs, seeds],
      x, y, z, owner, t: 4, hit: new Set(),
      vx: Math.sin(heading) * 8.5, vz: Math.cos(heading) * 8.5,
      phase: Math.random() * 6, seedT: 0,
    });
  }

  // 干し草の束 (第 15 回): 茎の canvas 模様の筒 + 両端から突き出す茎 + 紐の帯。
  // 茎と紐を material の配列 (2 group) で 1 mesh に。
  const baleGeo = (() => {
    const cyl = new THREE.CylinderGeometry(0.62, 0.62, 1.15, 14);
    cyl.rotateZ(Math.PI / 2); // 軸を横 (x) へ
    // 突き出す茎: 両端から角度を変えて伸びる細い筒
    const strands = [];
    for (let i = 0; i < 10; i++) {
      const s = new THREE.CylinderGeometry(0.012, 0.022, 0.34 + Math.random() * 0.22, 5);
      s.translate(0, 0.17, 0); // 根元を原点・先を +y へ
      const side = i % 2 === 0 ? 1 : -1;
      s.rotateZ(-side * (0.9 + Math.random() * 0.5)); // 端の外へ傾ける
      const a = Math.random() * Math.PI * 2;
      s.rotateY(a);
      s.translate(side * 0.55, Math.sin(a) * 0.28, Math.cos(a) * 0.28);
      strands.push(s);
    }
    const straw = mergeGeometries([cyl, ...strands], false);
    const bands = [];
    for (const off of [-0.32, 0.32]) {
      const band = new THREE.CylinderGeometry(0.65, 0.65, 0.09, 14);
      band.rotateZ(Math.PI / 2);
      band.translate(off, 0, 0);
      bands.push(band);
    }
    const bandGeo = mergeGeometries(bands, false);
    return mergeGeometries([straw, bandGeo], true); // group 0 = 茎, 1 = 紐
  })();
  const baleMat = new THREE.MeshStandardMaterial({ map: strawTex, roughness: 1, metalness: 0 });
  // 紐の帯 (第 24 回 / I22): より目の細い canvas 模様 (縄のより目)。地色は従来どおり。
  const bandMat = new THREE.MeshStandardMaterial({ map: ropeTexture(), color: 0xffffff, roughness: 1, metalness: 0 });
  SHARED_MATS.add(baleMat).add(bandMat);

  // 干し草の壁: 後ろに 3 つ (横に 2.3 m ずつ)。束ごとに roll を変えて同じに見せない。
  function spawnHay(x, y, z, heading, owner) {
    const fx0 = Math.sin(heading), fz0 = Math.cos(heading);
    const sx = Math.cos(heading), sz = -Math.sin(heading); // 横きめ
    for (const k of [-1, 0, 1]) {
      const mesh = new THREE.Mesh(baleGeo, [baleMat, bandMat]);
      const bx = x - fx0 * 2.6 + sx * k * 2.3;
      const bz = z - fz0 * 2.6 + sz * k * 2.3;
      mesh.position.set(bx, y + 0.62, bz);
      mesh.rotateY(heading);
      mesh.rotateX((Math.random() - 0.5) * 0.9); // 軸のまわりの roll (茎の模様がずれる)
      mesh.castShadow = true;
      scene.add(mesh);
      bales.push({ mesh, x: bx, y, z: bz, alive: true, t: 10, owner });
    }
  }

  // 突風の輪 (第 15 回): 主の輪 + 追いつく細い輪 2 つ。帯に沿って汐の粒が散る。
  function spawnRing(x, y, z, owner) {
    function torus(tube, opacity) {
      const geo = new THREE.TorusGeometry(1, tube, 8, 40);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xbfe0ff, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y + 0.5, z);
      scene.add(mesh);
      return mesh;
    }
    const mesh = torus(0.09, 0.85);
    const echoes = [torus(0.05, 0.5), torus(0.035, 0.3)];
    rings.push({ mesh, echoes, x, y, z, owner, t: 0, radius: 0.5, hit: new Set(), emitT: 0 });
  }

  // 追い風の帆 (第 15 回): 柱が立って帆が下りて開き、風で後ろへ膨らむ。
  // group = 柱+横木 (鉄墨) / 帆 (canvas 布の格子・毎コマ膨らみを更新) / 橘の旗。
  function makeSail() {
    const group = new THREE.Group();
    // 柱と横木 (1 mesh)
    const mast = new THREE.CylinderGeometry(0.035, 0.045, 1.5, 8);
    mast.translate(0, 1.3, -0.55);
    const spar = new THREE.CylinderGeometry(0.028, 0.028, 1.2, 8);
    spar.rotateZ(Math.PI / 2);
    spar.translate(0, 2.0, -0.55);
    const pole = new THREE.Mesh(
      mergeGeometries([mast, spar], false),
      new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.5, metalness: 0.3 }));
    pole.castShadow = true;
    group.add(pole);
    // 帆: 上端を横木に掛けた格子の布 (11×9 頂点)。膨らみは毎コマ更新する。
    const W = 1.1, H = 0.95;
    const sailGeo = new THREE.PlaneGeometry(W, H, 10, 8);
    sailGeo.translate(0, -H / 2, 0); // 上端を y=0 に (scale.y で横木から開く)
    const base = sailGeo.attributes.position.array.slice();
    const posAttr = sailGeo.attributes.position;
    const sail = new THREE.Mesh(sailGeo, new THREE.MeshStandardMaterial({
      map: clothTex, side: THREE.DoubleSide, roughness: 0.75, metalness: 0,
    }));
    sail.position.set(0, 1.98, -0.55);
    sail.castShadow = true;
    group.add(sail);
    // 柱の上の橘の旗 (ひらひら)
    const flagGeo = new THREE.PlaneGeometry(0.3, 0.14, 4, 1);
    flagGeo.translate(0.15, 0, 0); // 左端を柱に付ける
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({
      color: 0xe8622d, side: THREE.DoubleSide, roughness: 0.8,
    }));
    flag.position.set(0, 2.12, -0.55);
    group.add(flag);

    // t: 通し時刻 / age: 帆を使いはじめてからの秒
    function tick(t, age) {
      // 帆が立つ: 0.35 秒で柱ごと伸びる → 0.12 秒後から帆が 0.45 秒かけて下りて開く
      const rise = Math.min(1, age / 0.35);
      const ease = rise * rise * (3 - 2 * rise);
      group.scale.y = 0.25 + 0.75 * ease;
      const unroll = Math.min(1, Math.max(0, (age - 0.12) / 0.45));
      sail.scale.y = 0.12 + 0.88 * (unroll * unroll * (3 - 2 * unroll));
      // 膨らみ: 風で後ろ (-z) へ + 布を伝う小さな波
      const amp = 0.17 * ease * (0.8 + 0.2 * Math.sin(t * 6.5));
      const arr = posAttr.array;
      for (let i = 0; i < posAttr.count; i++) {
        const x0 = base[i * 3], y0 = base[i * 3 + 1];
        const u = x0 / W + 0.5;   // 0..1 (幅)
        const v = -y0 / H;        // 0..1 (上 → 下)
        const bell = Math.sin(Math.PI * u);
        let z = -amp * bell * (0.45 + 0.55 * Math.sin(Math.PI * v));
        z -= 0.03 * bell * Math.sin(u * 9.4 + t * 7.5) * Math.sin(Math.PI * v);
        arr[i * 3] = x0 * (1 - 0.1 * v);            // 下ほど窄い台形 (上広下窄)
        arr[i * 3 + 1] = y0 - 0.04 * bell * v;      // 下端が少し垂れる
        arr[i * 3 + 2] = z;
      }
      posAttr.needsUpdate = true;
      sailGeo.computeVertexNormals();
      // 旗ひらひら
      flag.rotation.y = Math.sin(t * 9) * 0.45 + 0.2;
      flag.scale.x = 0.85 + 0.15 * Math.sin(t * 11 + 1);
    }
    group.userData.tick = tick;
    return group;
  }

  // 風見の盾 (第 15 回): 鉄墨の柱 + 汐の環 + 回る風見 (陽向の矢じり + 汐の尾)。
  // 矢じりは HDR の emissive で脈打って光る (輝度 1.33〜2.15 で常に閾値 1.2 を超える)。
  function makeShield() {
    const group = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 1.0, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.5, metalness: 0.3 }));
    group.add(pole);
    // 環 (汐の小さな輪) — 風見の回りの目印
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.018, 6, 20),
      new THREE.MeshStandardMaterial({ color: 0x2d7de8, roughness: 0.4, metalness: 0.2 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.38;
    group.add(ring);
    // 回る風見: 柱のまわりを 9 rad/s で回り、矢じりが光って脈打つ
    const vane = new THREE.Group();
    vane.position.y = 0.4;
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xf2c230, emissive: 0xf2c230, emissiveIntensity: 3.0,
      roughness: 0.4, metalness: 0.2,
    });
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 10), arrowMat);
    arrow.rotation.z = -Math.PI / 2; // 先を +x へ
    arrow.position.x = 0.3;
    vane.add(arrow);
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.2, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x2d7de8, roughness: 0.5 }));
    tail.position.x = -0.22;
    vane.add(tail);
    group.add(vane);
    group.userData.tick = (t) => {
      vane.rotation.y = t * 9;
      // 脈打つ光: 輝度 1.33〜2.15 (陽向の線形輝度 ~0.58 × 2.3〜3.7) で bloom に乗る
      arrowMat.emissiveIntensity = 3.0 + 0.7 * Math.sin(t * 5);
    };
    return group;
  }

  function disposeMesh(m) {
    scene.remove(m);
    m.geometry?.dispose?.();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) if (mat && !SHARED_MATS.has(mat)) mat.dispose();
  }

  function remove(list, i) {
    const it = list[i];
    for (const m of (it.meshes || [it.mesh])) disposeMesh(m);
    if (it.echoes) for (const e of it.echoes) disposeMesh(e);
    list.splice(i, 1);
  }

  function update(dt) {
    // つむじ風: 回る + 根もとから土と葉を巻き上げる
    for (let i = whirls.length - 1; i >= 0; i--) {
      const w = whirls[i];
      w.t -= dt;
      w.mesh.rotation.y += 9 * dt;
      const pulse = 1 + 0.07 * Math.sin(w.t * 6);
      w.mesh.scale.set(pulse, 1, pulse);
      if (w.t < 1) w.mesh.material.opacity = Math.max(0, w.t) * 0.9;
      if (particles) {
        // 土の粒: 根もとを tangential に飛び、ゆっくり浮いて消える (~11 粒/秒)
        w.dirtT -= dt;
        if (w.dirtT <= 0) {
          w.dirtT = 0.09;
          const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 0.35;
          const c = Math.random() < 0.5 ? DIRT_C : DIRT_D;
          particles.spawn({
            x: w.x + Math.cos(a) * r, y: w.y + 0.12, z: w.z + Math.sin(a) * r,
            vx: -Math.sin(a) * 2.6 + Math.cos(a) * 0.5,
            vy: 2.0 + Math.random() * 1.6,
            vz: Math.cos(a) * 2.6 + Math.sin(a) * 0.5,
            r: c[0], g: c[1], b: c[2],
            size: 0.15 + Math.random() * 0.08, grow: 0.3,
            life: 0.7 + Math.random() * 0.4,
            grav: -0.6, drag: 1.1, alpha: 0.55, fade: 'hold',
          });
        }
        // 葉: 舞い上がってからひらひら落ちていく (~4 枚/秒)
        w.leafT -= dt;
        if (w.leafT <= 0) {
          w.leafT = 0.24;
          const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 0.3;
          const c = Math.random() < 0.5 ? LEAF_C : LEAF_D;
          particles.spawn({
            x: w.x + Math.cos(a) * r, y: w.y + 0.2, z: w.z + Math.sin(a) * r,
            vx: -Math.sin(a) * 2.2, vy: 1.6 + Math.random() * 1.2, vz: Math.cos(a) * 2.2,
            r: c[0], g: c[1], b: c[2],
            size: 0.13, life: 1.1 + Math.random() * 0.5,
            grav: 1.5, drag: 0.7, sway: 1.4, swayF: 6,
            vr: (Math.random() - 0.5) * 12, shape: 1, alpha: 0.9, fade: 'hold',
          });
        }
      }
      if (w.t <= 0) remove(whirls, i);
    }
    // 綿毛: 塊ごと漂い + 一本ずつふわふわ + 種を落とす
    for (let i = fluffs.length - 1; i >= 0; i--) {
      const f = fluffs[i];
      f.t -= dt;
      f.x += f.vx * dt; f.z += f.vz * dt;
      f.vx *= Math.max(0, 1 - 0.35 * dt); f.vz *= Math.max(0, 1 - 0.35 * dt);
      const bobY = Math.sin(f.t * 2.6 + f.phase) * 0.22;
      for (const cl of f.clouds) {
        const p = cl.mesh.geometry.attributes.position;
        for (let j = 0; j < cl.n; j++) {
          p.array[j * 3] = cl.base[j * 3] + Math.sin(f.t * 1.8 + cl.ph[j]) * 0.12;
          p.array[j * 3 + 1] = cl.base[j * 3 + 1] + Math.sin(f.t * 2.3 + cl.ph[j] * 1.7) * 0.14;
          p.array[j * 3 + 2] = cl.base[j * 3 + 2] + Math.cos(f.t * 1.6 + cl.ph[j] * 0.8) * 0.12;
        }
        p.needsUpdate = true;
        cl.mesh.position.set(f.x, f.y + bobY, f.z);
      }
      if (particles) {
        // 後ろへ落とす小さな種 (~10 粒/秒)
        f.seedT -= dt;
        if (f.seedT <= 0) {
          f.seedT = 0.1;
          particles.spawn({
            x: f.x + (Math.random() - 0.5) * 0.8,
            y: f.y + bobY + (Math.random() - 0.5) * 0.5,
            z: f.z + (Math.random() - 0.5) * 0.8,
            vx: f.vx * 0.15 + (Math.random() - 0.5) * 0.6,
            vy: 0.1 + Math.random() * 0.3,
            vz: f.vz * 0.15 + (Math.random() - 0.5) * 0.6,
            r: SEED_C[0], g: SEED_C[1], b: SEED_C[2],
            size: 0.08, life: 0.9 + Math.random() * 0.4,
            sway: 1.1, swayF: 4, drag: 0.8, alpha: 0.9, fade: 'hold',
          });
        }
      }
      if (f.t < 0.8) {
        const o = Math.max(0, f.t / 0.8) * 0.95;
        for (const m of f.meshes) m.material.opacity = o;
      }
      if (f.t <= 0) remove(fluffs, i);
    }
    // 干し草の束: 当たった (または寿命) → 潰れて消える
    for (let i = bales.length - 1; i >= 0; i--) {
      const b = bales[i];
      b.t -= dt;
      if (!b.alive || b.t <= 0) {
        const k = Math.max(0.001, b.mesh.scale.x - 4 * dt);
        b.mesh.scale.setScalar(k);
        if (k <= 0.01) remove(bales, i);
      }
    }
    // 突風の輪: 主の輪 + 追いつく輪 + 帯に沿って汐の粒
    for (let i = rings.length - 1; i >= 0; i--) {
      const g = rings[i];
      g.t += dt;
      g.radius = 0.5 + g.t * 9.5; // 0.9 秒で約 9 m まで広がる
      g.mesh.scale.set(g.radius, 1, g.radius);
      g.mesh.position.y = g.y + 0.5 + Math.sin(g.t * 9) * 0.06;
      const fade = g.t > 0.9 ? Math.max(0, 1 - (g.t - 0.9) / 0.4) : 1;
      // 追いつく 2 つの輪 (0.1 / 0.2 秒遅れて・細く・薄く)
      const delays = [0.1, 0.2];
      for (let k = 0; k < 2; k++) {
        const e = g.echoes[k];
        const tt = g.t - delays[k];
        const r = tt > 0 ? 0.5 + tt * 9.5 : 0.001;
        e.scale.set(r, 1, r);
        e.position.y = g.mesh.position.y;
        e.material.opacity = (tt > 0 ? 1 : 0) * fade * (k === 0 ? 0.5 : 0.3);
      }
      if (g.t > 0.9) g.mesh.material.opacity = fade * 0.85;
      if (particles && g.t < 0.95) {
        // 輪の帯に沿って散る汐の粒 (~66 粒/秒)
        g.emitT -= dt;
        if (g.emitT <= 0) {
          g.emitT = 0.03;
          for (let k = 0; k < 2; k++) {
            const a = Math.random() * Math.PI * 2;
            const r = g.radius * (0.92 + Math.random() * 0.16);
            particles.spawn({
              x: g.x + Math.cos(a) * r, y: g.y + 0.2 + Math.random() * 0.5,
              z: g.z + Math.sin(a) * r,
              vx: -Math.sin(a) * 1.8 + Math.cos(a) * 1.2,
              vy: 0.6 + Math.random() * 0.8,
              vz: Math.cos(a) * 1.8 + Math.sin(a) * 1.2,
              r: RING_C[0], g: RING_C[1], b: RING_C[2],
              size: 0.1, life: 0.4 + Math.random() * 0.2,
              drag: 1.4, alpha: 0.8, fade: 'linear',
            });
          }
        }
      }
      if (g.t > 1.3) remove(rings, i);
    }
  }

  function clearAll() {
    while (whirls.length) remove(whirls, 0);
    while (fluffs.length) remove(fluffs, 0);
    while (bales.length) remove(bales, 0);
    while (rings.length) remove(rings, 0);
  }

  return {
    update, clearAll, spawnWhirl, spawnFluff, spawnHay, spawnRing,
    makeSail, makeShield, whirls, fluffs, bales, rings,
  };
}
