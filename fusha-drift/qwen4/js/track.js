// コース: 昼の谷を一周する閉じた輪 (第 22 回から 2 本目「風車の尾根」も)。
// 道 (canvas 模様のアスファルト)・縁石・スタートとゴールの門・区切りの印。
// コースごとの形・起伏・落ちる所・地面の高さは COURSE_DEFS に集約してある。
import * as THREE from 'three';

export const TRACK_WIDTH = 12;
export const SAMPLES = 600;

// 区切りの地点 (第 13 回): コースを一周する 24 か所 (規定は 16 以上)。
// 順位は「周 + 区切りの番地 + 次の区切りまでの割合」で毎コマ決める (main.js)。
// 区切り k は t = k / CHECKPOINTS の位置。スタートとゴールの門が区切り 0。
export const CHECKPOINTS = 24;

// 道の起伏: t (0〜1 の閉じた輪) に沿やかな丘を載せる。継ぎ目で連続。
// 最大勾配は約 8% (波長 345 m と 207 m) → 登りで減速・下りで加速が体感できる。
export function trackHeight(t) {
  const a = t * Math.PI * 2;
  return 3.6 + 2.2 * Math.sin(a * 3 + 0.7) + 1.3 * Math.sin(a * 5 + 2.1);
}

// コース 3 「風車の尾根」の起伏 (第 22 回): 高い尾根の上を登り下りする。
// 高低 34.6〜50.8 m・最大勾配 約 12% (コース 1 の 7.5% よりきつい)。
// 波は 2 周・3 周・5 周の正弦の足し算なので継ぎ目で連続。
export function ridgeHeight(t) {
  const a = t * Math.PI * 2;
  return 44 + 6.0 * Math.sin(a * 2 + 0.6) + 2.6 * Math.sin(a * 3 + 2.0) + 0.9 * Math.sin(a * 5 + 4.0);
}

// ---- コース定義 (第 22 回): 形・起伏・落ちる所・地面をコースごとに持つ ----
// control: 中心線の制御点 (x, z)。height: 道の起伏。fallZones: 落ちる所 (第 16 回)。
// bank: 道の下の土手 (null なら作らない — 尾根は world.js が大きな地形を作る)。
// groundAt(lat, roadY): 道から横に外れた所の地面の高さ (草の上の kart が浮かない用)。
// ridge: 尾根の断面 (world.js が使う。shoulder = 草の肩の端、foot = 斜面のつま先)。
export const COURSE_DEFS = [
  {
    name: '風車谷・果樹の丘',
    control: [
      [0, -135], [75, -155], [145, -110], [180, -25], [150, 65],
      [75, 125], [-15, 150], [-105, 120], [-165, 45], [-170, -45], [-95, -120],
    ],
    height: trackHeight,
    fallZones: [
      { t0: 0.40, t1: 0.52, side: -1, kind: 'river', lat0: 7.0, lat1: 30, depth: 2.8, waterY: -1.2 },
      { t0: 0.68, t1: 0.82, side: +1, kind: 'cliff', lat0: 7.0, lat1: 26, depth: 9 },
    ],
    bank: { bottomY: -2, width: 10 },
    groundAt: null,
  },
  null, // 1: 川沿いの崖 — じゅんびちゅう (title.js の COURSES に対応)
  {
    name: '風車の尾根',
    // 長い尾根の輪 (約 1083 m)。南東に S カーブ (最小曲率半径 24 m)。
    // 尾根の斜面 (横 44 m まで) がぶつからないよう、非隣接の道は 90 m 以上離してある。
    control: [
      [0, -150], [80, -158], [152, -128], [192, -64], [184, 6],
      [136, 42], [88, 24], [40, 56], [-16, 84], [-76, 108],
      [-142, 104], [-192, 58], [-200, -20], [-160, -90], [-100, -136],
    ],
    height: ridgeHeight,
    // 両側とも崖下 (谷の底 -30 m)。落ちる所の判定は次の回 (falls) で使う。
    fallZones: [
      { t0: 0.0, t1: 1.0, side: +1, kind: 'cliff', lat0: 7.0, lat1: 44, depth: 78 },
      { t0: 0.0, t1: 1.0, side: -1, kind: 'cliff', lat0: 7.0, lat1: 44, depth: 78 },
    ],
    bank: null, // 尾根の地形は world.js が作る
    groundAt: (lat, roadY) => {
      const a = Math.abs(lat);
      if (a <= 22) {
        // 草の肩: 道の縁 (6.9) から肩の端 (22) へわずかに下がる
        const f = Math.max(0, (a - 6.9) / (22 - 6.9));
        return (roadY - 0.05) - 0.75 * f;
      }
      if (a >= 44) return -30; // 谷の底
      const f = (a - 22) / (44 - 22);
      return (roadY - 0.8) * (1 - f) + (-30) * f;
    },
    ridge: { shoulder: 22, foot: 44, floorY: -30 },
  },
];

// t が落ちる所の内か (margin だけ外へ広げて見る)。zones を渡さない時はコース 1 の分。
export function zoneAtT(t, margin = 0, zones = COURSE_DEFS[0].fallZones) {
  for (const z of zones) {
    if (t >= z.t0 - margin && t <= z.t1 + margin) return z;
  }
  return null;
}

function asphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#4b4e54';
  g.fillRect(0, 0, 256, 256);
  // 細かい粒の模様
  for (let i = 0; i < 3200; i++) {
    const v = 58 + Math.random() * 44;
    g.fillStyle = `rgba(${v},${v + 2},${v + 6},${0.22 + Math.random() * 0.3})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1.4, 1.4);
  }
  // 走りの線 (レースライン寄り) のタイヤ痕: 暗い帯を 2 本
  for (const cx of [88, 168]) {
    const wg = g.createLinearGradient(cx - 26, 0, cx + 26, 0);
    wg.addColorStop(0, 'rgba(28,30,34,0)');
    wg.addColorStop(0.5, 'rgba(28,30,34,0.20)');
    wg.addColorStop(1, 'rgba(28,30,34,0)');
    g.fillStyle = wg;
    g.fillRect(cx - 26, 0, 52, 256);
  }
  // 両端の白線 (uv の u 方向が道の幅)
  g.fillStyle = '#e8e4da';
  g.fillRect(7, 0, 6, 256);
  g.fillRect(243, 0, 6, 256);
  // 白線の擦れ (粒を乗せて古くする)
  for (let i = 0; i < 150; i++) {
    g.fillStyle = 'rgba(75,78,84,0.5)';
    const x = Math.random() < 0.5 ? 7 + Math.random() * 6 : 243 + Math.random() * 6;
    g.fillRect(x, Math.random() * 256, 1.6, 2.5);
  }
  // 中央の破線
  g.fillStyle = '#e8e4da';
  for (let y = 0; y < 256; y += 44) g.fillRect(124, y, 7, 26);
  // ---- 継ぎ目と補修 (第 24 回 / I22): 舗装の slab の継ぎ目 ----
  // 1 タイル = 12 m。64 px ごと (約 3 m) に横の収縮継ぎ目を入れ、
  // slab ごとに極めて薄い明暗を変えて「区画として読める」道にする。
  for (let y = 0; y < 256; y += 64) {
    // slab の地色のかすかな差 (継ぎ目で光の取り方が変わる)
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.03)';
    g.fillRect(0, y, 256, 64);
    // 継ぎ目: 暗い線 + その下の摩耗した明るい線
    g.fillStyle = 'rgba(22,24,28,0.4)';
    g.fillRect(0, y, 256, 2);
    g.fillStyle = 'rgba(210,208,200,0.10)';
    g.fillRect(0, y + 2, 256, 2);
  }
  // 縦の継ぎ目 (lane の真ん中・ずらしながら 2 か所)
  for (const [cx, y0] of [[64, 30], [190, 150]]) {
    g.fillStyle = 'rgba(22,24,28,0.3)';
    g.fillRect(cx, y0, 2, 120);
  }
  // 補修の跡 (暗い patch・縁が摩耗して明るい)
  for (let i = 0; i < 3; i++) {
    const px = 20 + Math.random() * 200, py = Math.random() * 240;
    const pw = 22 + Math.random() * 26, ph = 16 + Math.random() * 20;
    g.fillStyle = 'rgba(30,32,37,0.30)';
    g.fillRect(px, py, pw, ph);
    g.strokeStyle = 'rgba(200,198,190,0.12)';
    g.lineWidth = 2;
    g.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
  }
  // ひび割れ (縁から伸びる細い暗い線が数本)
  g.strokeStyle = 'rgba(20,22,26,0.35)';
  g.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    const x0 = Math.random() < 0.5 ? 12 + Math.random() * 20 : 224 + Math.random() * 20;
    let x = x0, y = Math.random() * 256;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (Math.random() - 0.5) * 14;
      y += 8 + Math.random() * 16;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 道の roughness map (第 24 回): 粒と走りの線で「光のツヤ」にむらを出す。
// 白 (1) = 粗い・黒 (0) = 滑らか。tire 痕の帯と補修跡だけ滑らか (暗く) する。
function asphaltRoughnessTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ececec'; // roughness 0.925 相当
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const v = 200 + Math.floor(Math.random() * 55);
    g.fillStyle = `rgba(${v},${v},${v},0.5)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // 走りの線 (タイヤ痕) は締まって滑らか
  for (const cx of [88, 168]) {
    const wg = g.createLinearGradient(cx - 26, 0, cx + 26, 0);
    wg.addColorStop(0, 'rgba(150,150,150,0)');
    wg.addColorStop(0.5, 'rgba(150,150,150,0.55)');
    wg.addColorStop(1, 'rgba(150,150,150,0)');
    g.fillStyle = wg;
    g.fillRect(cx - 26, 0, 52, 256);
  }
  // 補修跡も滑らか
  for (let i = 0; i < 3; i++) {
    g.fillStyle = 'rgba(140,140,140,0.4)';
    g.fillRect(20 + Math.random() * 200, Math.random() * 240, 22 + Math.random() * 26, 16 + Math.random() * 20);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4; // colorSpace はリニアのまま (roughnessMap は sRGB にしない)
  return t;
}

// 縁石の模様: 1 タイル = 2 コマ分 (橘と白の 1 ブロックずつ)。
// u = 幅の向き (内側 0 → 外側 1)、v = 道の長さが進む向き。
function curbTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#e8622d';
  g.fillRect(0, 0, 64, 32);
  g.fillStyle = '#f4efe4';
  g.fillRect(0, 32, 64, 32);
  // 粒と汚れ
  for (let i = 0; i < 300; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.10)';
    g.fillRect(Math.random() * 64, Math.random() * 64, 1.5, 1.5);
  }
  // ブロックの継ぎ目
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, 0, 64, 2);
  g.fillRect(0, 32, 64, 2);
  // 内側の縁は明るく、外側の縁は暗く (立ち上がりが読めるように)
  const shade = g.createLinearGradient(0, 0, 64, 0);
  shade.addColorStop(0, 'rgba(255,255,255,0.18)');
  shade.addColorStop(0.25, 'rgba(255,255,255,0)');
  shade.addColorStop(0.8, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.28)');
  g.fillStyle = shade;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function bannerTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3f4a';
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#f2c230';
  g.fillRect(0, 0, 1024, 10);
  g.fillRect(0, 118, 1024, 10);
  g.fillStyle = '#f4efe4';
  g.font = 'bold 72px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('風車谷ドリフト杯', 512, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildTrack(scene, courseIdx = 0) {
  const def = COURSE_DEFS[courseIdx];
  const pts3 = def.control.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts3, true, 'catmullrom', 0.5);
  const length = curve.getLength();

  const samples = [], tangents = [], normals = [];
  for (let i = 0; i < SAMPLES; i++) {
    const t = i / SAMPLES;
    const p = curve.getPointAt(t);
    p.y = def.height(t); // 道の高低 (x/z は平面の形のまま)
    const tan = curve.getTangentAt(t); tan.y = 0; tan.normalize();
    samples.push(p);
    tangents.push(tan);
    normals.push(new THREE.Vector3(tan.z, 0, -tan.x)); // 左側きめ
  }

  // ---- レースライン (第 8 回): 曲がりの内側への横ズレ ----
  // 符号付き曲率 (正 = 左カーブ)。内側 = 左きめ側なので横ズレは曲率の符号どおり。
  // 移動平均でなめらかにして、曲がりの入り口と出口の切り替わりをなめらかにする。
  const segLen = length / SAMPLES;
  const curv = new Float32Array(SAMPLES);
  const SP = 6; // ±6 サンプル (約 7 m) のタangent の向き差から曲率を見る
  for (let i = 0; i < SAMPLES; i++) {
    const t1 = tangents[(i - SP + SAMPLES) % SAMPLES];
    const t2 = tangents[(i + SP) % SAMPLES];
    // xz 平面の cross は左カーブで負になる (t1.x*t2.z - t1.z*t2.x)。符号を戻して
    // 「正 = 左カーブ (内側は +normal 側)」に合わせておく。
    const cross = t1.z * t2.x - t1.x * t2.z;
    curv[i] = cross / (2 * SP * segLen);
  }
  const raceLat = new Float32Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    raceLat[i] = Math.max(-3.8, Math.min(3.8, curv[i] * 210));
  }
  {
    // 移動平均 (窓 21・3 回) → 横ズレの切り替わりをなめらかに
    const W = 21;
    for (let pass = 0; pass < 3; pass++) {
      const src = raceLat.slice();
      for (let i = 0; i < SAMPLES; i++) {
        let s = 0;
        for (let k = -10; k <= 10; k++) s += src[(i + k + SAMPLES) % SAMPLES];
        raceLat[i] = s / W;
      }
    }
  }

  const group = new THREE.Group();
  scene.add(group);

  // ---- 道の帯 ----
  {
    const pos = [], uv = [], idx = [];
    const hw = TRACK_WIDTH / 2;
    let dist = 0;
    for (let i = 0; i <= SAMPLES; i++) {
      const j = i % SAMPLES;
      if (i > 0) dist += samples[j].distanceTo(samples[(i - 1) % SAMPLES]);
      const p = samples[j], n = normals[j];
      pos.push(p.x + n.x * hw, p.y + 0.02, p.z + n.z * hw);
      pos.push(p.x - n.x * hw, p.y + 0.02, p.z - n.z * hw);
      const v = dist / 12;
      uv.push(0, v, 1, v);
    }
    for (let i = 0; i < SAMPLES; i++) {
      const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // roughness は map が持ち出す (粒 0.92・tire 痕 0.55 前後)。metalness 0 のまま。
    const mat = new THREE.MeshStandardMaterial({
      map: asphaltTexture(), roughnessMap: asphaltRoughnessTexture(),
      roughness: 1, metalness: 0,
    });
    const road = new THREE.Mesh(geo, mat);
    road.receiveShadow = true;
    group.add(road);
  }

  // ---- 縁石 (canvas の模様: 橘と白の交互ブロック) ----
  {
    const pos = [], uv = [], idx = [];
    const hw = TRACK_WIDTH / 2, cw = 1.0;
    let dist = 0;
    for (let i = 0; i <= SAMPLES; i++) {
      const j = i % SAMPLES;
      if (i > 0) dist += samples[j].distanceTo(samples[(i - 1) % SAMPLES]);
      const p = samples[j], n = normals[j];
      const v = dist / 3.44; // 1 タイル = 2 コマ分 (約 3.4 m)
      for (const s of [1, -1]) {
        pos.push(p.x + n.x * hw * s, p.y + 0.12, p.z + n.z * hw * s);
        pos.push(p.x + n.x * (hw + cw) * s, p.y + 0.06, p.z + n.z * (hw + cw) * s);
        uv.push(0, v, 1, v);
      }
    }
    for (let i = 0; i < SAMPLES; i++) {
      const a = i * 4, b = a + 1, c = a + 2, d = a + 3;
      const e = a + 4, f = a + 5, g2 = a + 6, h = a + 7;
      idx.push(a, e, b, b, e, f);       // 左側
      idx.push(c, d, g2, d, h, g2);     // 右側
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: curbTexture(), roughness: 0.8 });
    const curb = new THREE.Mesh(geo, mat);
    curb.receiveShadow = true;
    group.add(curb);
  }

  // ---- 道の下の土手 (丘の分、道が地面から浮かないように草の斜面を敷く) ----
  // コース 3 (尾根) では def.bank = null: 大きな尾根の地形は world.js が作る。
  if (def.bank) {
    const pos = [], col = [], idx = [];
    const cTop = new THREE.Color(0x4c8a3f), cBot = new THREE.Color(0x2c5a2c);
    const inLat = TRACK_WIDTH / 2 + 1.0, outLat = inLat + 10;
    for (let i = 0; i <= SAMPLES; i++) {
      const j = i % SAMPLES;
      const p = samples[j], n = normals[j];
      const tj = j / SAMPLES;
      for (const s of [1, -1]) {
        // 落ちる所の側 (第 16 回): 土手は作らない (那里は川・崖に落ちる)。
        // 頂点構造は崩さないため、潰れた四角形 (同一点 2 個) を押して索引を保つ。
        const z = zoneAtT(tj, 0, def.fallZones);
        if (z && z.side === s) {
          pos.push(
            p.x + n.x * inLat * s, p.y + 0.04, p.z + n.z * inLat * s,
            p.x + n.x * inLat * s, p.y + 0.04, p.z + n.z * inLat * s
          );
          const v0 = 0.85 + 0.15 * Math.sin(j * 0.7);
          col.push(cTop.r * v0, cTop.g * v0, cTop.b * v0, cTop.r * v0, cTop.g * v0, cTop.b * v0);
          continue;
        }
        pos.push(p.x + n.x * inLat * s, p.y + 0.04, p.z + n.z * inLat * s);
        pos.push(p.x + n.x * outLat * s, -2, p.z + n.z * outLat * s);
        const v = 0.85 + 0.15 * Math.sin(j * 0.7);
        col.push(cTop.r * v, cTop.g * v, cTop.b * v, cBot.r, cBot.g, cBot.b);
      }
    }
    for (let i = 0; i < SAMPLES; i++) {
      const a = i * 4, b = a + 1, c = a + 2, d = a + 3;
      const e = a + 4, f = a + 5, g2 = a + 6, h = a + 7;
      idx.push(a, e, b, b, e, f);
      idx.push(c, d, g2, d, h, g2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide,
    });
    const bank = new THREE.Mesh(geo, mat);
    bank.receiveShadow = true;
    group.add(bank);
  }

  // ---- スタートライン (白い帯) ----
  {
    const p = samples[0], n = normals[0];
    const geo = new THREE.PlaneGeometry(TRACK_WIDTH, 2.2);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.8 }));
    m.position.set(p.x, p.y + 0.08, p.z);
    m.rotation.y = Math.atan2(tangents[0].x, tangents[0].z);
    m.receiveShadow = true;
    group.add(m);
  }

  // ---- スタートとゴールの門 ----
  {
    const p = samples[0], n = normals[0], tan = tangents[0];
    // 門の柱: 塗装された鉄。RoomEnvironment の映り込みが乗る金属度 (第 24 回)
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.38, metalness: 0.65 });
    const gate = new THREE.Group();
    for (const s of [1, -1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.5, 0.7), postMat);
      post.position.set(p.x + n.x * (TRACK_WIDTH / 2 + 2) * s, p.y + 3.75, p.z + n.z * (TRACK_WIDTH / 2 + 2) * s);
      post.castShadow = true;
      gate.add(post);
    }
    const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTexture(), roughness: 0.7 });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(TRACK_WIDTH + 5.4, 1.5, 0.5), bannerMat);
    banner.position.set(p.x, p.y + 6.8, p.z);
    banner.rotation.y = Math.atan2(tan.x, tan.z);
    banner.castShadow = true;
    gate.add(banner);
    group.add(gate);
  }

  // ---- 区切りの印 (控えめな旗) 3 か所 ----
  {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.7 });
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.7, side: THREE.DoubleSide });
    for (const k of [1, 2, 3]) {
      const i = Math.floor(SAMPLES * k / 4);
      const p = samples[i], n = normals[i];
      // 落ちる所の上 (第 16 回): 旗は安全側の立てる。t=0.75 は崖の所なので側を反転する
      const z = zoneAtT(i / SAMPLES, 0, def.fallZones);
      const s = z ? -z.side : 1;
      const x = p.x + n.x * (TRACK_WIDTH / 2 + 1.6) * s, z2 = p.z + n.z * (TRACK_WIDTH / 2 + 1.6) * s;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8), poleMat);
      pole.position.set(x, p.y + 1.3, z2);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), flagMat);
      flag.position.set(x + 0.45 * s, p.y + 2.3, z2);
      group.add(pole, flag);
    }
  }

  return {
    curve, length, samples, tangents, normals, curv, raceLat,
    heightAt: def.height, groundAt: def.groundAt || null,
    ridge: def.ridge || null, fallZones: def.fallZones, group,
  };
}