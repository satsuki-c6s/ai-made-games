// 昼の谷: 空・地面・明かり・風車・果樹の畝・柵・山・雲。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeObject } from './dispose.js';
import { makeMoundField } from './track.js';

// コース 3 (I20) のうねむ地形: 西の谷 + いくつかの丘 + 尾根の土手 (track.js と同じ式)。
function makeTerrainH(moundH) {
  const HILLS = [
    [260, 260, 6, 130], [-80, 300, 5, 110], [300, -180, 5.5, 120],
    [-150, -320, 4, 100], [120, -330, 4.5, 110],
  ];
  const VX = -340, VH = 95, VD = 9.5; // 谷 (コースの西)
  return function terrainH(x, z) {
    const t = Math.max(0, Math.min(1, 1 - Math.abs(x - VX) / VH));
    let h = -0.05 - VD * (t * t * (3 - 2 * t));
    for (const [hx, hz, amp, rad] of HILLS) {
      const d2 = ((x - hx) ** 2 + (z - hz) ** 2) / (rad * rad);
      if (d2 < 9) h += amp * Math.exp(-d2);
    }
    return Math.max(h, moundH(x, z));
  };
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 空と遠景 (I25): 霧の色は空の地平の色に合わせる (main.js が使う)
export const SKY_HORIZON = '#dfe9da';

// 空 (I25): canvas で描く。時間の色合い (午後の暖かい地平) と雲の層。
// 層 1: 高い巻雲 (細長く霞んだ筋) / 層 2: 積雲 (やわらかい塊の房)
// 層 3: 地平に掛かるもやの帯。球の v=0.5 が地平なので、雲は v<0.5 に置く。
function skyTexture() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    // 時間の色合い: zenith の深い青 → 淡い青 → 地平の暖かもや
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, '#2f7fc4');
    g.addColorStop(0.32, '#7ec0e8');
    g.addColorStop(0.5, '#c4e0e2');
    g.addColorStop(0.62, SKY_HORIZON);
    g.addColorStop(1.0, '#efe6cd');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 太陽側の暖かい光り (光輪スプライトと同じ方をやわらかく照らす)
    const warm = ctx.createRadialGradient(w * 0.72, h * 0.40, 0, w * 0.72, h * 0.40, w * 0.30);
    warm.addColorStop(0, 'rgba(255,240,205,0.35)');
    warm.addColorStop(1, 'rgba(255,240,205,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, w, h);
    // 層 1: 高い巻雲 (細長く霞んだ筋)
    for (let i = 0; i < 14; i++) {
      const cx = Math.random() * w;
      const cy = h * (0.06 + Math.random() * 0.16);
      const rw = 90 + Math.random() * 160;
      const rh = rw * (0.05 + Math.random() * 0.05);
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rw);
      grad.addColorStop(0, 'rgba(252,252,248,0.55)');
      grad.addColorStop(1, 'rgba(252,252,248,0)');
      ctx.fillStyle = grad;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, rh / rw);
      ctx.beginPath();
      ctx.arc(0, 0, rw, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // 層 2: 積雲 (房ごとに集まったやわらかい塊。下は陰)
    for (let c = 0; c < 9; c++) {
      const cx = Math.random() * w;
      const cy = h * (0.16 + Math.random() * 0.24);
      const n = 3 + (Math.random() * 4 | 0);
      for (let j = 0; j < n; j++) {
        const ox = (j - n / 2) * (26 + Math.random() * 22);
        const oy = (Math.random() - 0.5) * 14;
        const rw = 26 + Math.random() * 40;
        const grad = ctx.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, rw);
        grad.addColorStop(0, 'rgba(250,250,246,0.92)');
        grad.addColorStop(0.7, 'rgba(244,246,242,0.55)');
        grad.addColorStop(1, 'rgba(244,246,242,0)');
        ctx.fillStyle = grad;
        ctx.save();
        ctx.translate(cx + ox, cy + oy + rw * 0.25);
        ctx.scale(1, 0.55);
        ctx.beginPath();
        ctx.arc(0, 0, rw, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // 積雲の下の陰 (青み)
      const shade = ctx.createRadialGradient(cx, cy + 26, 0, cx, cy + 26, 70);
      shade.addColorStop(0, 'rgba(150,180,200,0.18)');
      shade.addColorStop(1, 'rgba(150,180,200,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(cx - 70, cy - 20, 140, 90);
    }
    // 層 3: 地平に掛かるもやの帯 (v≈0.42〜0.55)
    const haze = ctx.createLinearGradient(0, h * 0.40, 0, h * 0.56);
    haze.addColorStop(0, 'rgba(238,240,226,0)');
    haze.addColorStop(0.6, 'rgba(238,240,226,0.45)');
    haze.addColorStop(1, 'rgba(238,240,226,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, h * 0.40, w, h * 0.16);
  });
}

// 鳥の群れ (I25): 1 羽の絵 (はばたきの「︶」形) を canvas に描く
function birdTexture() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#3c4b55';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    // 左右の翼 (先が上を向く弧)
    ctx.beginPath();
    ctx.moveTo(6, 38);
    ctx.quadraticCurveTo(18, 20, 31, 32);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(33, 32);
    ctx.quadraticCurveTo(46, 20, 58, 38);
    ctx.stroke();
  });
}

function grassTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    // 地色
    ctx.fillStyle = '#5da24e';
    ctx.fillRect(0, 0, w, h);
    // 草のむら (I22): 大きい明暗の斑 (日当たりの違いと湿りのような)
    for (let i = 0; i < 16; i++) {
      const cx = Math.random() * w, cy = Math.random() * h;
      const r = 26 + Math.random() * 60;
      const dark = Math.random() < 0.5;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, dark ? 'rgba(30,74,28,0.16)' : 'rgba(196,224,140,0.13)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    // 刈り跡の帯 (明暗が交互。I08 深化: 帯を広く・コントラストを上げて読めるように)
    for (let x = 0; x < w; x += 128) {
      ctx.fillStyle = (x / 128) % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(20,60,20,0.12)';
      ctx.fillRect(x, 0, 64, h);
    }
    // 果樹園の畝 (淡い土の帯)
    ctx.fillStyle = 'rgba(154,106,63,0.10)';
    for (let y = 0; y < h; y += 32) ctx.fillRect(0, y, w, 6);
    // 草の房 (I22: 房ごとにまとまって茂るむら)
    for (let c = 0; c < 90; c++) {
      const bx = Math.random() * w, by = Math.random() * h;
      const n = 24 + (Math.random() * 40 | 0);
      const lush = 0.5 + Math.random() * 0.5; // 房ごとの茂り差
      for (let i = 0; i < n; i++) {
        const g = (80 + Math.random() * 70) * (0.75 + lush * 0.4);
        ctx.fillStyle = `rgba(${g * 0.55 | 0},${g},${g * 0.45 | 0},0.4)`;
        ctx.fillRect(bx + (Math.random() - 0.5) * 26, by + (Math.random() - 0.5) * 26, 2, 3);
      }
    }
    // 小さな花 (しろ・きん)。I08 深化: 散らした 1 個ではなく房にして読めるように
    for (let c = 0; c < 46; c++) {
      const fx = Math.random() * w, fy = Math.random() * h;
      const n = 5 + (Math.random() * 7 | 0);
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(244,238,222,0.9)' : 'rgba(224,168,60,0.9)';
        ctx.fillRect(fx + (Math.random() - 0.5) * 18, fy + (Math.random() - 0.5) * 18, 2, 2);
      }
    }
  });
}

// 葉の塊の模様 (I08 深化): 灰緑のむら + 明るい葉のハイライト + 暗い隙間。
// 实例色 (緑) が掛けられる地なので、地色は明るい灰緑にする。
function leafTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e2ecd8';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      const g = 170 + (Math.random() * 85 | 0);
      ctx.fillStyle = `rgba(${g},${g},${g},0.25)`;
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // 明るい葉のハイライト (日の当たる側)
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.10 + Math.random() * 0.22})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    // 暗い隙間 (塊の内部)
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(70,90,60,${0.10 + Math.random() * 0.16})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
  });
}

// 柵の木材の模様 (I08 深化): 木目 + 節 + 風化。支柱は縦 (v 方向)、
// 横木は texture.rotation で 90 度回して長さに沿う木目にする。
function woodTexture() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#e6d6be'; // 明るい地 (材料色と掛けて木の色にする)
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(${90 + Math.random() * 60 | 0},${64 + Math.random() * 40 | 0},${40 + Math.random() * 26 | 0},${0.25 + Math.random() * 0.3})`;
      ctx.lineWidth = 1 + Math.random() * 1.5;
      ctx.beginPath();
      const x0 = Math.random() * w;
      ctx.moveTo(x0, 0);
      for (let y = 0; y <= h; y += 8) ctx.lineTo(x0 + Math.sin(y * 0.2 + i) * 1.5, y);
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) { // 節
      const kx = Math.random() * w, ky = Math.random() * h;
      const g = ctx.createRadialGradient(kx, ky, 0, kx, ky, 4);
      g.addColorStop(0, 'rgba(60,40,22,0.7)');
      g.addColorStop(1, 'rgba(60,40,22,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(kx, ky, 4, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 200; i++) { // 風化
      ctx.fillStyle = `rgba(120,110,95,${0.04 + Math.random() * 0.1})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
}

// 木の樹皮の模様 (I22): 縦の筋・節・苔のむら
function barkTexture() {
  return canvasTexture(64, 128, (ctx, w, h) => {
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(0, 0, w, h);
    // 縦の樹皮の筋 (明暗が交互に細い帯)
    for (let x = 0; x < w; x += 3) {
      const d = Math.random();
      ctx.fillStyle = d < 0.4 ? 'rgba(52,34,18,0.5)' : d < 0.75 ? 'rgba(122,82,48,0.35)' : 'rgba(150,106,64,0.3)';
      ctx.fillRect(x, 0, 2 + Math.random() * 2, h);
    }
    // 横のひび (樹皮の割れ)
    ctx.strokeStyle = 'rgba(40,26,14,0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      const y = Math.random() * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      let x = 0;
      while (x < w) { x += 6 + Math.random() * 10; ctx.lineTo(x, y + (Math.random() - 0.5) * 5); }
      ctx.stroke();
    }
    // 節 (2〜3 個)
    for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) {
      const kx = 8 + Math.random() * (w - 16), ky = Math.random() * h;
      const g = ctx.createRadialGradient(kx, ky, 0, kx, ky, 5);
      g.addColorStop(0, 'rgba(46,30,16,0.8)');
      g.addColorStop(0.6, 'rgba(90,60,34,0.5)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(kx, ky, 5, 0, Math.PI * 2); ctx.fill();
    }
    // 苔のむら (根元側 = v の下)
    for (let i = 0; i < 260; i++) {
      const y = h * (0.55 + Math.random() * 0.45);
      ctx.fillStyle = `rgba(96,132,64,${0.08 + Math.random() * 0.18})`;
      ctx.fillRect(Math.random() * w, y, 2, 2);
    }
  });
}

function bladeTexture() {
  return canvasTexture(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e8e0cc';
    ctx.fillRect(0, 0, w, h);
    // 木目 (I22): 板に沿う波打つ細い線
    for (let i = 0; i < 90; i++) {
      const y0 = Math.random() * h;
      ctx.strokeStyle = `rgba(${150 + Math.random() * 60 | 0},${130 + Math.random() * 50 | 0},${96 + Math.random() * 40 | 0},${0.12 + Math.random() * 0.2})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, y0 + Math.sin(x * 0.09 + i) * 1.6);
      ctx.stroke();
    }
    // 節 (木目の目)
    for (let i = 0; i < 4; i++) {
      const kx = Math.random() * w, ky = Math.random() * h;
      const g = ctx.createRadialGradient(kx, ky, 0, kx, ky, 4);
      g.addColorStop(0, 'rgba(122,82,48,0.55)');
      g.addColorStop(1, 'rgba(122,82,48,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(kx, ky, 4, 0, Math.PI * 2); ctx.fill();
    }
    // 板 (横のすのこ): 継ぎ目の陰 + 板ごとの色むら
    for (let y = 0, row = 0; y < h; y += 16, row++) {
      ctx.fillStyle = row % 2 ? 'rgba(122,82,48,0.06)' : 'rgba(255,252,240,0.06)';
      ctx.fillRect(0, y, w, 16);
      ctx.fillStyle = 'rgba(96,64,36,0.45)'; // 継ぎ目
      ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; // 継ぎ目の上の擦れ
      ctx.fillRect(0, y + 2, w, 1);
    }
    // 風雨の汚れ (端ほど古い)
    for (let i = 0; i < 500; i++) {
      const edge = Math.min(Math.random(), Math.random()); // 0 に寄りやすい
      ctx.fillStyle = `rgba(110,96,70,${0.04 + edge * 0.14})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    // 枠
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(0, 0, 6, h);
    ctx.fillRect(w - 6, 0, 6, h);
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, h - 6, w, 6);
    // 枠のねじの陰
    ctx.fillStyle = 'rgba(52,34,18,0.5)';
    for (let y = 8; y < h; y += 24) {
      ctx.fillRect(2, y, 2, 2);
      ctx.fillRect(w - 4, y, 2, 2);
    }
  });
}

export function createWorld(scene, track) {
  const group = new THREE.Group();
  scene.add(group);

  // コース 3 (I20): 尾根。地面は谷と丘つきの地形、道のまわりは尾根の土手。
  const ridge = track.course === 3;
  const moundH = ridge ? makeMoundField(track) : null;
  const terrainH = ridge ? makeTerrainH(moundH) : null;
  let valleyRiverPts = []; // 谷の川の軌跡 (果樹を避けるため)

  // --- 空 ---
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(850, 32, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false })
  );
  sky.name = 'sky';
  group.add(sky);

  // --- 地面 ---
  const grassTex = grassTexture();
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(90, 90);
  if (ridge) {
    // 谷と丘と尾根の土手を持つ地形 (1 メッシュ)
    const terGeo = new THREE.PlaneGeometry(1760, 1760, 140, 140);
    terGeo.rotateX(-Math.PI / 2);
    const pa = terGeo.attributes.position;
    for (let i = 0; i < pa.count; i++) pa.setY(i, terrainH(pa.getX(i), pa.getZ(i)));
    terGeo.computeVertexNormals();
    const terrain = new THREE.Mesh(terGeo, new THREE.MeshStandardMaterial({
      map: grassTex, roughness: 1.0, metalness: 0,
    }));
    terrain.name = 'terrain';
    terrain.receiveShadow = true;
    group.add(terrain);
  } else {
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(820, 48),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1.0, metalness: 0 })
    );
    ground.name = 'ground';
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    group.add(ground);
  }

  // --- 川 (I14): コースの東側 (外側) を沿って流れる崖下の川 ---
  // 落ちると水しぶき (main.js) が上がる。果樹の畝と柵は川のまわりを空ける。
  const rv = track.river;
  const rs = track.samples;
  const rN = rs.length;
  const rL = track.length;
  const ri0 = Math.max(0, Math.floor(rN * rv.s0 / rL));
  const ri1 = Math.min(rN - 1, Math.ceil(rN * rv.s1 / rL));
  // 川の真ん中の軌跡 (果樹を置かないための距離判定にも使う)
  const riverPts = [];
  for (let i = ri0; i <= ri1; i += 3) {
    const sm = rs[i];
    riverPts.push([
      sm.p.x + sm.right.x * rv.side * (track.halfWidth + 7),
      sm.p.z + sm.right.z * rv.side * (track.halfWidth + 7),
    ]);
  }
  const waterTex = canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#4a9fd8'; // そら
    ctx.fillRect(0, 0, w, h);
    // 流れの筋 (明るい帯)
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = `rgba(216,236,248,${0.05 + Math.random() * 0.13})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 70, 2);
    }
    // 光の点
    for (let i = 0; i < 130; i++) {
      ctx.fillStyle = `rgba(250,252,252,${0.08 + Math.random() * 0.22})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    // 岸の土の帯 (リボンの両端 = 川の両岸)
    ctx.fillStyle = '#8a6038';
    ctx.fillRect(0, 0, w, 8);
    ctx.fillRect(0, h - 8, w, 8);
  });
  waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
  waterTex.repeat.set(14, 1);
  const wv = [], wuv = [], widx = [];
  if (!ridge) {
    for (let i = ri0; i <= ri1 + 1; i++) {
    const sm = rs[i % rN];
    // 両端は細く narrow させて、途切れずに草へ溶けるようにする
    const f = Math.max(0.2, Math.min(1, (i - ri0) / 8, (ri1 + 1 - i) / 8));
    const cOff = rv.side * (track.halfWidth + 6.95);
    const halfW = 5.55 * f;
    wv.push(sm.p.x + sm.right.x * (cOff - rv.side * halfW), 0.02,
      sm.p.z + sm.right.z * (cOff - rv.side * halfW),
      sm.p.x + sm.right.x * (cOff + rv.side * halfW), 0.02,
      sm.p.z + sm.right.z * (cOff + rv.side * halfW));
      wuv.push(i / 8, 0, i / 8, 1);
    }
    // 上面が上を向く巻順 (道と同じ)
    for (let i = 0; i < ri1 + 1 - ri0; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      widx.push(a, c, b, b, c, d);
    }
  } else {
    // 谷の川 (I20): 尾根の西の谷底を蛇行して流れる。尾根の上から遠くに見える。
    for (let z = -520; z <= 520; z += 26) {
      const x = -340 + 26 * Math.sin(z * 0.011) + 10 * Math.sin(z * 0.031);
      valleyRiverPts.push([x, terrainH(x, z) + 0.15, z]);
    }
    for (let i = 0; i < valleyRiverPts.length; i++) {
      const [x, y, z] = valleyRiverPts[i];
      const nxt = valleyRiverPts[Math.min(i + 1, valleyRiverPts.length - 1)];
      const prv = valleyRiverPts[Math.max(i - 1, 0)];
      let tx = nxt[0] - prv[0], tz = nxt[2] - prv[2];
      const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const rx = -tz, rz = tx;
      const f = Math.max(0.2, Math.min(1, i / 4, (valleyRiverPts.length - 1 - i) / 4));
      const hwv = 3.5 * f;
      wv.push(x + rx * hwv, y, z + rz * hwv, x - rx * hwv, y, z - rz * hwv);
      wuv.push(i / 4, 0, i / 4, 1);
    }
    for (let i = 0; i < valleyRiverPts.length - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      widx.push(a, c, b, b, c, d);
    }
  }
  const riverGeo = new THREE.BufferGeometry();
  riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(wv, 3));
  riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2));
  riverGeo.setIndex(widx);
  riverGeo.computeVertexNormals();
  const riverMesh = new THREE.Mesh(riverGeo, new THREE.MeshStandardMaterial({
    // 水面 (I22): 滑らかで金属度少し。空と PMREM の環境が映り込む。
    // I02: 粗さを 0.22 へ。太陽の映り込み (白い筋) をやわらかく散らす。
    map: waterTex, roughness: 0.22, metalness: 0.2, envMapIntensity: 0.75,
  }));
  riverMesh.name = ridge ? 'valley-river' : 'river';
  riverMesh.receiveShadow = true;
  group.add(riverMesh);

  // --- 明かり (昼: 半球光 + 太陽 1 本。環境光を抑えて影とコントラストを出す) ---
  const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x7fa05a, 0.44);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.0);
  // 高度 43° くらいにして、影がカートの横へ伸びる角度にする
  const SUN_DIR = new THREE.Vector3(60, 68, 40).normalize();
  sun.position.copy(SUN_DIR).multiplyScalar(110);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // 影の範囲を ±50 に詰める (2048 ÷ 100 m ≈ 20 px/m。従来 ±60 は 17 px/m)
  sun.shadow.camera.left = -50;
  sun.shadow.camera.right = 50;
  sun.shadow.camera.top = 50;
  sun.shadow.camera.bottom = -50;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 320;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02; // 影のにじみ (peter-panning) を防ぐ
  // 柔らかい影 (I02): r187 の PCF は 5 タップの Vogel ディスクで shadowRadius を
  // 使う (three.module.js の getShadow)。半径 3 テキセル ≈ 15 cm の半影。
  sun.shadow.radius = 3.0;
  scene.add(sun);
  scene.add(sun.target);

  // --- 太陽の光輪 (空の方向に 1 枚。加算混合で HDR の芯を作り、ブルームを光らせる) ---
  const glowTex = canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0.0, 'rgba(255,246,220,1)');
    g.addColorStop(0.25, 'rgba(255,238,200,0.55)');
    g.addColorStop(0.6, 'rgba(255,230,180,0.12)');
    g.addColorStop(1.0, 'rgba(255,230,180,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex,
    color: new THREE.Color(2.4, 2.0, 1.5), // HDR の芯 (ブルーム閾値より上)
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  }));
  sunGlow.scale.set(300, 300, 1);
  sunGlow.name = 'sun-glow';
  group.add(sunGlow);

  // --- 風車 (I28: InstancedMesh にまとめる。塔・帽・羽根の 3 個の IM で
  // 全部の風車を描く (従来は 1 基 3 メッシュ)。羽根の回りは实例行列を毎フレーム更新) ---
  const windmills = [];
  const roadSamples = track.samples;
  const N = roadSamples.length;
  const L = track.length;
  // 材質ごとに roughness と metalness を変える (I22)
  const towerMat = new THREE.MeshStandardMaterial({ color: '#f4eede', roughness: 0.62, metalness: 0.02 });
  const bladeMat = new THREE.MeshStandardMaterial({ map: bladeTexture(), roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide });
  const capMat = new THREE.MeshStandardMaterial({ color: '#4a9fd8', roughness: 0.42, metalness: 0.08 });
  // 単位のかたち (大きさは实例行列の scale で掛ける)
  const towerGeo = new THREE.CylinderGeometry(1.4, 2.4, 11, 10);
  const capGeo = new THREE.ConeGeometry(1.7, 2.4, 10);
  const bladeGeos = [];
  for (let i = 0; i < 4; i++) {
    const bg = new THREE.BoxGeometry(0.7, 6.5, 0.12);
    bg.translate(0, 3.4, 0);
    bg.rotateZ((i * Math.PI) / 2);
    bladeGeos.push(bg);
  }
  const bladeGeo = mergeGeometries(bladeGeos);
  function makeWindmill(x, z, scale, y = 0, yaw = 0, spin = 0.9) {
    windmills.push({ x, y, z, s: scale, yaw, spin, spinNow: Math.random() * Math.PI * 2 });
  }
  if (ridge) {
    // 大きな風車 (I20): 道の両側に並び、道がその間を抜ける
    const GIANT = [[0.08, 2.4], [0.24, 2.0], [0.42, 2.6], [0.60, 2.2], [0.78, 2.5]];
    for (const [f, sc] of GIANT) {
      const sm = roadSamples[Math.floor(f * N) % N];
      for (const side of [1, -1]) {
        const x = sm.p.x + sm.right.x * (track.halfWidth + 6) * side;
        const z = sm.p.z + sm.right.z * (track.halfWidth + 6) * side;
        const yaw = Math.atan2(sm.p.x - x, sm.p.z - z);
        makeWindmill(x, z, sc, terrainH(x, z), yaw, 0.5);
      }
    }
    // 谷の底に中くらいの風車 2 基 (遠くの眺め)
    for (const zi of [13, 25]) {
      const [vx, , vz] = valleyRiverPts[zi];
      makeWindmill(vx + 9, vz, 1.1, terrainH(vx + 9, vz), 0, 0.9);
    }
  } else {
    // I08 深化: 大きさを上げて道から読める大きさに。6 基目は道から見える所へ。
    makeWindmill(-190, -40, 1.8);
    makeWindmill(210, -120, 1.55);
    makeWindmill(180, 150, 1.9);
    makeWindmill(-160, 170, 1.45);
    makeWindmill(20, -230, 1.7);
    for (const [cx, cz] of [[-70, -130], [130, -30], [-30, 110], [60, 190]]) {
      let ok = true;
      for (let i = 0; i < N; i += 3) {
        const p = roadSamples[i].p;
        if ((p.x - cx) ** 2 + (p.z - cz) ** 2 < 45 * 45) { ok = false; break; }
      }
      if (ok) for (const [rx, rz] of riverPts) {
        if ((rx - cx) ** 2 + (rz - cz) ** 2 < 25 * 25) { ok = false; break; }
      }
      if (ok) { makeWindmill(cx, cz, 1.6); break; }
    }
  }
  // 風車を InstancedMesh にまとめる (I28): 塔・帽・羽根の 3 個で全部の基を描く
  const towerIM = new THREE.InstancedMesh(towerGeo, towerMat, windmills.length);
  const capIM = new THREE.InstancedMesh(capGeo, capMat, windmills.length);
  const bladeIM = new THREE.InstancedMesh(bladeGeo, bladeMat, windmills.length);
  towerIM.name = 'windmill-towers';
  capIM.name = 'windmill-caps';
  bladeIM.name = 'windmill-blades';
  towerIM.castShadow = capIM.castShadow = bladeIM.castShadow = true;
  const wmPos = new THREE.Vector3();
  const wmQuat = new THREE.Quaternion();
  const wmScl = new THREE.Vector3();
  const wmY = new THREE.Vector3(0, 1, 0);
  const wmM = new THREE.Matrix4();
  const wmRz = new THREE.Matrix4();
  windmills.forEach((w, i) => {
    wmQuat.setFromAxisAngle(wmY, w.yaw);
    wmScl.set(w.s, w.s, w.s);
    wmM.compose(wmPos.set(w.x, w.y + 5.5 * w.s, w.z), wmQuat, wmScl);
    towerIM.setMatrixAt(i, wmM);
    wmM.compose(wmPos.set(w.x, w.y + 12.2 * w.s, w.z), wmQuat, wmScl);
    capIM.setMatrixAt(i, wmM);
    // 羽根の土台: T(位置)・RY(向き)・T(ハブ)・S(大きさ)。回りは RZ を掛けて毎フレーム更新
    w.base = new THREE.Matrix4()
      .makeTranslation(w.x, w.y, w.z)
      .multiply(new THREE.Matrix4().makeRotationY(w.yaw))
      .multiply(new THREE.Matrix4().makeTranslation(0, 11 * w.s, 2.2 * w.s))
      .multiply(new THREE.Matrix4().makeScale(w.s, w.s, w.s));
    wmRz.makeRotationZ(w.spinNow);
    bladeIM.setMatrixAt(i, wmM.copy(w.base).multiply(wmRz));
  });
  group.add(towerIM, capIM, bladeIM);

  // --- 果樹 (InstancedMesh: 幹・葉の塊・実。コース沿いに畝を並べる) ---
  const spots = [];
  // 道の両側に 2 列ずつ (果樹園の畝)。門のまわりは空ける。
  // コース 3 は尾根の上なので畝は置かない (遠くの木立と谷の木だけで景色を作る)。
  if (!ridge) for (let i = 0; i < N; i += 4) {
    const sm = roadSamples[i];
    const s = (i / N) * L;
    if (s < 16 || s > L - 16) continue;
    if (rv.isRiver(s, rv.side * 10.5)) continue; // 川のまわりは空ける (I14)
    for (const off of [10.5, 16.5]) {
      for (const side of [1, -1]) {
        if (Math.random() < 0.10) continue; // 間引き
        spots.push([
          sm.p.x + sm.right.x * off * side,
          sm.p.z + sm.right.z * off * side,
          0.8 + Math.random() * 0.8,
        ]);
      }
    }
  }
  // 畝の外にまばらな木立 (遠景の深さ)
  let guard = 0;
  while (spots.length < 560 && guard < 3000) {
    guard++;
    const a = Math.random() * Math.PI * 2;
    const r = 30 + Math.random() * 390;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    let ok = true;
    for (let i = 0; i < N; i += 6) {
      const p = roadSamples[i].p;
      const dx = p.x - x, dz = p.z - z;
      if (dx * dx + dz * dz < 20 * 20) { ok = false; break; }
    }
    if (ok) for (const [rx, rz] of riverPts) { // 川の上と近辺は空ける (I14)
      const ddx = rx - x, ddz = rz - z;
      if (ddx * ddx + ddz * ddz < 16 * 16) { ok = false; break; }
    }
    if (ok && ridge) { // 谷の底と谷の川のまわりは空ける (I20)
      if (terrainH(x, z) < -5) ok = false;
      for (const [vx, , vz] of valleyRiverPts) {
        const ddx = vx - x, ddz = vz - z;
        if (ddx * ddx + ddz * ddz < 16 * 16) { ok = false; break; }
      }
    }
    if (ok) spots.push([x, z, 0.8 + Math.random() * 0.9]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.3, 7);
  // 葉の塊 (I08 深化): 低いPOLYの塊 4 つを 1 形状にまとめる (80 三角形・従来と同じ)。
  // 1 個の球だと遠景で「粒」に見えるが、塊の集まりなら「葉の房」の輪郭が読める。
  const canopyGeo = (() => {
    const blobs = [
      [0, 0, 0, 1.0],
      [0.62, 0.28, 0.22, 0.66],
      [-0.52, 0.42, -0.34, 0.6],
      [0.08, -0.34, 0.6, 0.58],
    ];
    return mergeGeometries(blobs.map(([ox, oy, oz, r]) => {
      const g = new THREE.IcosahedronGeometry(r, 0);
      g.translate(ox, oy, oz);
      return g;
    }));
  })();
  const fruitGeo = new THREE.IcosahedronGeometry(0.16, 0);
  const barkTex = barkTexture(); // 樹皮の canvas 模様 (I22)
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
  barkTex.repeat.set(2, 1);
  const leafTex = leafTexture(); // 葉の canvas 模様 (I08 深化)
  const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: '#c9b49a', roughness: 0.95, metalness: 0 });
  const canopyMat = new THREE.MeshStandardMaterial({ map: leafTex, color: '#ffffff', roughness: 0.9 });
  const fruitMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, spots.length);
  const fruits = new THREE.InstancedMesh(fruitGeo, fruitMat, spots.length * 5);
  trunks.name = 'trees-trunk';
  canopies.name = 'trees-canopy';
  fruits.name = 'trees-fruit';
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const dir = new THREE.Vector3();
  spots.forEach(([x, z, s], i) => {
    const base = ridge ? terrainH(x, z) : 0; // 地形の上から植える (I20)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
    m4.compose(pos.set(x, base + 0.65 * s, z), q, scl.set(s, s, s));
    trunks.setMatrixAt(i, m4);
    const cy = base + (1.3 + 0.9) * s;
    m4.compose(pos.set(x, cy, z), q, scl.set(s, s * 0.9, s));
    canopies.setMatrixAt(i, m4);
    // 明度を変えた緑
    col.setHSL(0.31 + Math.random() * 0.05, 0.5, 0.32 + Math.random() * 0.14);
    canopies.setColorAt(i, col);
    // 実 (きんの明度違い) を葉の塊の表面に 5 個ずつ (I08 深化: 従来は塊の
    // 内部 (半径 1.0 < 葉 1.15) で見えていなかった。表面 (1.0〜1.3) に置く)
    for (let k = 0; k < 5; k++) {
      const a2 = Math.random() * Math.PI * 2;
      const fr = 1.02 + Math.random() * 0.26;
      m4.compose(
        pos.set(x + Math.cos(a2) * fr * s, cy + (Math.random() - 0.42) * 0.9 * s, z + Math.sin(a2) * fr * s),
        q, scl.set(s, s, s));
      fruits.setMatrixAt(i * 5 + k, m4);
      col.setHSL(0.10 + Math.random() * 0.04, 0.65, 0.45 + Math.random() * 0.15);
      fruits.setColorAt(i * 5 + k, col);
    }
  });
  trunks.castShadow = canopies.castShadow = true;
  group.add(trunks, canopies, fruits);

  // --- 柵 (道の外側・木製の支柱と 2 本の横木。InstancedMesh でまとめる) ---
  const fencePosts = [];
  const fenceRails = [];
  const fw = track.halfWidth + 3.4;
  let prev = null;
  for (let i = 0; i < N; i += 2) {
    const sm = roadSamples[i];
    const s = (i / N) * L;
    if (s < 10 || s > L - 10) { prev = null; continue; } // 門のまわりは空ける
    const out = sm.p.x * sm.right.x + sm.p.z * sm.right.z;
    const side = out >= 0 ? 1 : -1;
    if (rv.isRiver(s, fw * side)) { prev = null; continue; } // 川の上には柵を置かない (I14)
    const x = sm.p.x + sm.right.x * fw * side;
    const z = sm.p.z + sm.right.z * fw * side;
    const y = ridge ? terrainH(x, z) : sm.p.y; // 尾根の斜面の上 (I20)
    fencePosts.push([x, y, z]);
    if (prev && prev.side === side) {
      const dx = x - prev.x, dz = z - prev.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.5 && len < 6) {
        const yaw = Math.atan2(-dz, dx);
        const mx = (x + prev.x) / 2, mz = (z + prev.z) / 2, my = (y + prev.y) / 2;
        fenceRails.push([mx, my + 0.42, mz, yaw, len]);
        fenceRails.push([mx, my + 0.82, mz, yaw, len]);
      }
    }
    prev = { x, y, z, side };
  }
  // 柵の木材 (I22): 支柱と横木で粗さを少し変える。I08 深化: 木目の模様を掛ける
  const woodTex = woodTexture();
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  const railTex = woodTex.clone();
  railTex.rotation = Math.PI / 2; // 横木は長さに沿う木目
  railTex.needsUpdate = true;
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: '#8a6038', roughness: 1, metalness: 0 });
  const railMat = new THREE.MeshStandardMaterial({ map: railTex, color: '#9a6a3f', roughness: 0.88, metalness: 0 });
  const postMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.12, 1.1, 6), woodMat, fencePosts.length);
  const railMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.14, 0.08), railMat, fenceRails.length);
  postMesh.name = 'fence-posts';
  railMesh.name = 'fence-rails';
  fencePosts.forEach(([x, y, z], i) => {
    m4.compose(pos.set(x, y + 0.55, z), q.identity(), scl.set(1, 1, 1));
    postMesh.setMatrixAt(i, m4);
  });
  fenceRails.forEach(([x, y, z, yaw, len], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    m4.compose(pos.set(x, y, z), q, scl.set(len, 1, 1));
    railMesh.setMatrixAt(i, m4);
  });
  // I28: 柵は影を落とさない (低い物で、影はほぼ見えない。影の draw call を減らす)
  group.add(postMesh, railMesh);

  // --- 遠くの山 (I25: 3 重の重なり。手前ほど濃く、遠いほど霧に溶ける) ---
  // 霧 (160〜620) に乗せて: 手前の輪 (≈470) はくっきり、中段 (≈570) は半透明、
  // 一番遠い輪 (≈670) は霞んで空に溶ける。材料ごとに 3 メッシュ。
  const mountainRings = [
    { mat: new THREE.MeshLambertMaterial({ color: '#5f8570' }), r0: 430, r1: 510, n: 9, h0: 55, h1: 110 },
    { mat: new THREE.MeshLambertMaterial({ color: '#7fa3b8' }), r0: 540, r1: 610, n: 10, h0: 65, h1: 120 },
    { mat: new THREE.MeshLambertMaterial({ color: '#a9c3cf' }), r0: 640, r1: 710, n: 12, h0: 75, h1: 140 },
  ];
  mountainRings.forEach((ring, ri) => {
    const coneGeos = [];
    // I08 深化: 手前の輪は頂点色で雪の頂 (しろ)。材料色を白にして頂点色で
    // 地色→白のグラデーションを持たせる (マージは 1 メッシュのまま)。
    const snow = ri === 0;
    if (snow) ring.mat.vertexColors = true;
    const baseCol = ring.mat.color.clone();
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * Math.PI * 2 + ri * 0.7 + Math.random() * 0.4;
      const r = ring.r0 + Math.random() * (ring.r1 - ring.r0);
      const hgt = ring.h0 + Math.random() * (ring.h1 - ring.h0);
      const g = new THREE.ConeGeometry(110 + Math.random() * 90, hgt, 5 + ((i + ri) % 2));
      if (snow) {
        const pos = g.attributes.position;
        const cols = new Float32Array(pos.count * 3);
        const tmp = new THREE.Color(1, 1, 1);
        for (let v = 0; v < pos.count; v++) {
          const t = THREE.MathUtils.smoothstep(pos.getY(v) / hgt + 0.5, 0.62, 0.85);
          tmp.setRGB(
            THREE.MathUtils.lerp(baseCol.r, 1, t),
            THREE.MathUtils.lerp(baseCol.g, 1, t),
            THREE.MathUtils.lerp(baseCol.b, 1, t));
          cols[v * 3] = tmp.r; cols[v * 3 + 1] = tmp.g; cols[v * 3 + 2] = tmp.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      }
      g.rotateY(Math.random() * Math.PI);
      g.translate(Math.cos(a) * r, hgt / 2 - 6, Math.sin(a) * r);
      coneGeos.push(g);
    }
    if (snow) ring.mat.color.set('#ffffff');
    const m = new THREE.Mesh(mergeGeometries(coneGeos), ring.mat);
    m.name = `mountains-${'abc'[ri]}`;
    group.add(m);
  });

  // --- 3D の雲 (全部で 1 メッシュにまとめる) ---
  // I02: 頂点色で体積感を出す。上は白、下は青みのある陰 (空の環境光の地色)。
  // 従来は平らな白の紙切りだった。
  const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, fog: false });
  const cloudGeos = [];
  const cloudTop = new THREE.Color(1.0, 1.0, 0.98);
  const cloudBottom = new THREE.Color(0.62, 0.68, 0.80); // 青みの陰 (空の地色より暗く)
  // I08 深化: 塊ごとに 1 個の主球 + 3〜5 個の従属球の房。球ごとの影だけでなく
  // 横方向 (x) にも陰を掛けて、どの角度から見ても「房」が読めるようにする。
  for (let i = 0; i < 8; i++) {
    const s0 = 13 + Math.random() * 15;
    const puffs = [[0, 0, 0, s0]];
    const n = 3 + (i % 3);
    for (let j = 0; j < n; j++) {
      puffs.push([
        (j - n / 2 + 0.5) * s0 * 0.75 + (Math.random() - 0.5) * s0 * 0.3,
        (Math.random() - 0.35) * s0 * 0.3,
        (Math.random() - 0.5) * s0 * 0.5,
        s0 * (0.45 + Math.random() * 0.3),
      ]);
    }
    const cluster = [];
    for (const [ox, oy, oz, s] of puffs) {
      const g = new THREE.SphereGeometry(s, 10, 8);
      // 球の局所座標を 0..1 に直して、下ほど陰・横はわずかに陰になるよう混ぜる
      const pos = g.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      const tmp = new THREE.Color();
      for (let v = 0; v < pos.count; v++) {
        const t = THREE.MathUtils.clamp(pos.getY(v) / s * 0.5 + 0.5, 0, 1);
        tmp.copy(cloudBottom).lerp(cloudTop, t * t * (3 - 2 * t)); // smoothstep
        const side = 0.86 + 0.14 * THREE.MathUtils.clamp(pos.getX(v) / s * 0.5 + 0.5, 0, 1);
        cols[v * 3] = tmp.r * side; cols[v * 3 + 1] = tmp.g * side; cols[v * 3 + 2] = tmp.b * side;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.translate(ox, oy, oz);
      cluster.push(g);
    }
    const a = Math.random() * Math.PI * 2;
    const r = 250 + Math.random() * 350;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const cyy = 130 + Math.random() * 70;
    for (const g of cluster) { g.translate(cx, cyy, cz); cloudGeos.push(g); }
  }
  const clouds = new THREE.Mesh(mergeGeometries(cloudGeos), cloudMat);
  clouds.name = 'clouds';
  group.add(clouds);

  // --- 動く雲の影 (I25): 地面 (尾根なら地形) に沿った 1 枚。
  // 手前の ShaderMaterial で world xz の Procedural な blob を流し、
  // 青みの暗い色を薄く重ねる (通常混合・光らない)。depthTest で
  // 木や建物の上には出ない。遠景は霧に合わせてフェードする。 ---
  const shadowGeo = ridge
    ? (() => {
        // 尾根: 地形と同じ関数で低解像の平面を作り、地形に密着させる
        const g = new THREE.PlaneGeometry(1760, 1760, 100, 100);
        g.rotateX(-Math.PI / 2);
        const pa = g.attributes.position;
        for (let i = 0; i < pa.count; i++) pa.setY(i, terrainH(pa.getX(i), pa.getZ(i)) + 0.15); // z-fighting 防止の余裕
        return g;
      })()
    : (() => {
        // 平地: 地面 (-0.05) の上・道 (p.y+0.05) の下の 1 枚 (2 三角形で十分)
        const g = new THREE.PlaneGeometry(1640, 1640, 1, 1);
        g.rotateX(-Math.PI / 2);
        g.translate(0, 0.01, 0);
        return g;
      })();
  const cloudShadowMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vWorld;
      float band(vec2 p, vec2 dir, float f, float s) {
        return sin(dot(p, dir) * f + uTime * s);
      }
      void main() {
        vec2 p = vWorld.xz;
        // 3 重のsinの積でやわらかい雲の blob をつくる (3 方向で流れる)
        float n = band(p, vec2(1.0, 0.35), 0.012, 0.050)
                + 0.6 * band(p + vec2(37.0, 11.0), vec2(-0.3, 1.0), 0.021, 0.037)
                + 0.35 * band(p * 1.7 + vec2(91.0, 47.0), vec2(0.8, -0.6), 0.043, 0.061);
        n /= 1.95;
        float d = smoothstep(0.18, 0.62, n);
        // 遠景は霧に合わせて消す (地平で影が途切れないように)
        float fade = 1.0 - smoothstep(420.0, 640.0, length(p - cameraPosition.xz));
        float a = d * 0.17 * fade;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.16, 0.20, 0.26), a);
      }`,
  });
  const cloudShadow = new THREE.Mesh(shadowGeo, cloudShadowMat);
  cloudShadow.name = 'cloud-shadow';
  cloudShadow.renderOrder = 1;
  group.add(cloudShadow);

  // --- 鳥の群れ (I25): 3 群れ × 9 羽。Points 1 個ずつ (draw call +3)。
  // 羽ごとの位相で上下に揺らし (はばたき)、群れは空をゆっくり回る。 ---
  const birdTex = birdTexture();
  const birdFlocks = [];
  for (let f = 0; f < 3; f++) {
    const n = 9;
    const pos = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      // V 字型 (後ろへ引いた 2 列)
      const row = Math.floor(i / 2);
      const side = i % 2 === 0 ? 1 : -1;
      pos[i * 3] = -row * 2.4;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 1.5;
      pos[i * 3 + 2] = side * row * 1.3;
      phase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 600 }, uMap: { value: birdTex } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uTime;
        uniform float uScale;
        attribute float aPhase;
        varying float vA;
        void main() {
          vec3 p = position;
          // はばたき (羽ごとの位相で上下に揺れる)
          p.y += sin(uTime * 6.5 + aPhase) * 0.55;
          p.x += sin(uTime * 0.9 + aPhase * 1.7) * 0.4;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = max(1.0, -mv.z);
          gl_PointSize = 1.7 * uScale / d;
          vA = 1.0 - smoothstep(520.0, 760.0, d); // 遠景は霞ませる
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uMap;
        varying float vA;
        void main() {
          vec4 c = texture2D(uMap, gl_PointCoord);
          float a = c.a * vA;
          if (a < 0.03) discard;
          gl_FragColor = vec4(c.rgb, a);
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = `birds-${f}`;
    pts.frustumCulled = false; // 群れは動くので裁剪を信じない
    group.add(pts);
    birdFlocks.push({
      obj: pts, mat,
      cx: (Math.random() - 0.5) * 240,
      cz: (Math.random() - 0.5) * 240,
      r: 170 + Math.random() * 110,
      y: 95 + Math.random() * 45,
      speed: 0.018 + Math.random() * 0.016,
      phase0: Math.random() * Math.PI * 2,
    });
  }

  let worldT = 0; // 世界の時間の通算 (雲の影・鳥の群れ用)

  return {
    sun,
    terrainH, // コース 3 の地形の高さ (他は null)。テストと配置用
    // 粒のピクセル換算 (main.js の setFxScale から呼ぶ。鳥の gl_PointSize 用)
    setScale(px) {
      for (const f of birdFlocks) f.mat.uniforms.uScale.value = px;
    },
    // コースの切り替え (I16) で古い世界を片付ける
    dispose() {
      disposeObject(group);
      scene.remove(hemi);
      if (hemi.dispose) hemi.dispose();
      scene.remove(sun);
      scene.remove(sun.target);
      if (sun.shadow && sun.shadow.map) sun.shadow.map.dispose();
      if (sun.dispose) sun.dispose();
    },
    update(dt, focus) {
      worldT += dt;
      // 風車の羽根 (I28: InstancedMesh の实例行列を更新する)
      for (let i = 0; i < windmills.length; i++) {
        const w = windmills[i];
        w.spinNow += dt * w.spin;
        wmRz.makeRotationZ(w.spinNow);
        bladeIM.setMatrixAt(i, wmM.copy(w.base).multiply(wmRz));
      }
      bladeIM.instanceMatrix.needsUpdate = true;
      waterTex.offset.x += dt * 0.05; // 川の流れ (I14)
      // 動く雲の影 (I25): 時間を進めて地面を流す
      cloudShadowMat.uniforms.uTime.value += dt;
      // 3D の雲もゆっくり回す (I25: 空が動いて見える)
      clouds.rotation.y += dt * 0.004;
      // 鳥の群れ (I25): はばたきの時間と群れの回り道
      for (const f of birdFlocks) {
        f.mat.uniforms.uTime.value += dt;
        const a = worldT * f.speed + f.phase0;
        f.obj.position.set(
          f.cx + Math.cos(a) * f.r,
          f.y + Math.sin(worldT * 0.13 + f.phase0) * 4,
          f.cz + Math.sin(a) * f.r);
      }
      // 影の範囲をプレイヤーの近くに合わせる
      sun.position.copy(SUN_DIR).multiplyScalar(110).add(focus);
      sun.target.position.copy(focus);
      sun.target.updateMatrixWorld();
      // 太陽の光輪も同じ方向に置く
      sunGlow.position.copy(SUN_DIR).multiplyScalar(700).add(focus);
    },
  };
}