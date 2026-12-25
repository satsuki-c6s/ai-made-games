// items.js — 種の鞘と道具 (6 種)
// 鞘: 光って回るどんぐりの形 (苔緑の胴 + 金の笠)。道を横切る 1 列に並べ、
//     拾われると 4 秒で戻る。InstancedMesh 1 つ (draw call +1) にまとめる。
// 道具: 追い風の帆 / つむじ風の種 / 綿毛の群れ / 風見の盾 / 干し草の壁 / 突風の輪。
// 動きと当たりの計算はここ。見た目の部品 (帆・風見) はカートの子として付ける。
// 回 14: 道具ごとの見た目を作り込んだ (帆が立って膨らむ・つむじが土と葉を巻く・
//        綿毛がふわふわ漂う・風見が回って光る・干し草の束の模様・突風の輪が広がる)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ITEM_IDS = ['sail', 'tornado', 'fluff', 'shield', 'hay', 'gust'];
export const ITEM_NAMES = {
  sail: '追い風の帆',
  tornado: 'つむじ風の種',
  fluff: '綿毛の群れ',
  shield: '風見の盾',
  hay: '干し草の壁',
  gust: '突風の輪',
};

// 道具を使えるか (回 19): プレイヤーの E 鍵の閾門。main.js の usePlayerItem が使う。
//   レース中 (phase === 'race') ・ 道具を持っている ・ 抽選 (HUD のルーレット) が終わっている。
// 落ちている間 (fallT) も使える (道具は落ちた場に置く)。itemsUsed は使ったコマに 1 だけ足す。
export function canUseItem(phase, item, roulette) {
  return phase === 'race' && !!item && !roulette;
}

// 順位ごとの重み: 後ろほど強い道具 (帆・突風の輪) が出やすい
//   実測 (回 19・Monte Carlo): 帆+輪の率は 1 位 ≈ 11% → 8 位 ≈ 52% (単調増加)。
export function pickItem(rank, rand = Math.random) {
  const f = Math.min(1, Math.max(0, (rank - 1) / 7));
  const table = [
    ['sail', 0.4 + 2.6 * f],
    ['gust', 0.3 + 2.7 * f],
    ['tornado', 1.5],
    ['fluff', 1.5],
    ['shield', 1.4],
    ['hay', 1.2],
  ];
  let total = 0;
  for (const [, w] of table) total += w;
  let r = rand() * total;
  for (const [id, w] of table) { r -= w; if (r <= 0) return id; }
  return 'tornado';
}

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 頂点色を 1 つの値で塗る (1 を超えると bloom で光る)
function paint(geo, r, g, b) {
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// sRGB の hex をリニアの頂点色に変換して塗る
function paintHex(geo, hex) {
  const c = new THREE.Color(hex);
  return paint(geo, c.r, c.g, c.b);
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

export function createItemSystem({ scene, samples, tangents, N, HALF_WIDTH, onPickup, onBlocked, onHit }) {
  const sys = { effects: [] };
  let fxTime = 0; // 見た目のアニメーション用の時間

  // --- 種の鞘 (どんぐりの形・InstancedMesh) ---
  const ROW_U = [0.12, 0.42, 0.72]; // コースのどこに並べるか
  const LATERAL = [-2.6, 0, 2.6];   // 道を横切る 1 列
  function podGeometry() {
    const body = new THREE.SphereGeometry(0.34, 12, 10);
    body.scale(1, 1.25, 1);
    paint(body, 0.55, 1.05, 0.42); // 苔緑 (光る)
    const cap = new THREE.SphereGeometry(0.38, 12, 6, 0, Math.PI * 2, 0, 1.15);
    cap.translate(0, 0.16, 0);
    paint(cap, 1.5, 1.15, 0.45); // 金 (光る)
    const stem = new THREE.CylinderGeometry(0.04, 0.06, 0.2, 6);
    stem.translate(0, 0.56, 0);
    paint(stem, 1.5, 1.15, 0.45);
    return mergeGeometries([body, cap, stem].map((g) => g.toNonIndexed()));
  }
  const pods = new THREE.InstancedMesh(
    podGeometry(),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
    ROW_U.length * LATERAL.length
  );
  pods.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pods.frustumCulled = false;
  scene.add(pods);
  const podData = [];
  ROW_U.forEach((u, ri) => {
    const i = Math.round(u * N) % N;
    const p = samples[i], t = tangents[i];
    const side = new THREE.Vector3(-t.z, 0, t.x);
    LATERAL.forEach((off, li) => {
      podData.push({
        x: p.x + side.x * off, y: p.y + 1.0, z: p.z + side.z * off,
        active: true, respawn: 0, phase: (ri * LATERAL.length + li) * 0.7,
      });
    });
  });

  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const v3 = new THREE.Vector3();
  const sc3 = new THREE.Vector3();
  const eu3 = new THREE.Euler();
  let podTime = 0;

  function hidePod(i, pod) {
    q4.identity();
    v3.set(pod.x, pod.y, pod.z);
    sc3.set(0, 0, 0);
    m4.compose(v3, q4, sc3);
    pods.setMatrixAt(i, m4);
  }

  function updatePods(dt, karts) {
    podTime += dt;
    for (let i = 0; i < podData.length; i++) {
      const pod = podData[i];
      if (!pod.active) {
        pod.respawn -= dt;
        if (pod.respawn <= 0) pod.active = true;
        else { hidePod(i, pod); continue; }
      }
      // 拾われ判定 (1 度に持てるのは 1 つ。持ち中のカートには触れない。落ちているカートも触れない)
      for (const k of karts) {
        if (k.item || k.itemPending || k.fallT > 0) continue;
        const dx = k.pos.x - pod.x, dz = k.pos.z - pod.z;
        if (dx * dx + dz * dz < 1.7 * 1.7 && Math.abs(k.pos.y + 0.5 - pod.y) < 2.4) {
          pod.active = false;
          pod.respawn = 4;
          if (onPickup) onPickup(k);
          break;
        }
      }
      if (!pod.active) { hidePod(i, pod); continue; }
      q4.setFromAxisAngle(Y_AXIS, podTime * 1.8 + pod.phase);
      v3.set(pod.x, pod.y + Math.sin(podTime * 2 + pod.phase) * 0.15, pod.z);
      sc3.set(1, 1, 1);
      m4.compose(v3, q4, sc3);
      pods.setMatrixAt(i, m4);
    }
    pods.instanceMatrix.needsUpdate = true;
  }

  // --- 道具ごとの見た目 ---

  // つむじ風 (斜じまの円筒が回る。縁を softly にフェードさせる)
  const tornadoTex = canvasTexture(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(205,238,245,0.95)';
    ctx.lineWidth = 11;
    for (let i = -1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(-4, i * 30);
      ctx.lineTo(s + 4, i * 30 - 38);
      ctx.stroke();
    }
    // 漏斗の縁 (上下) をやわらかく溶かす
    ctx.globalCompositeOperation = 'destination-in';
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, 'rgba(0,0,0,0.25)');
    g.addColorStop(0.18, 'rgba(0,0,0,1)');
    g.addColorStop(0.82, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = 'source-over';
  });
  tornadoTex.wrapS = tornadoTex.wrapT = THREE.RepeatWrapping;
  const tornadoGeo = new THREE.CylinderGeometry(0.24, 0.85, 1.9, 12, 3, true);
  const tornadoMat = new THREE.MeshBasicMaterial({
    map: tornadoTex, transparent: true, side: THREE.DoubleSide,
    depthWrite: false, color: 0xd6f1f7,
  });

  // つむじが巻く土と葉 (1 つの InstancedMesh。葉 1 枚 + 土の固まりの组み)
  function debrisGeometry() {
    const leaf = new THREE.PlaneGeometry(0.2, 0.13);
    paintHex(leaf, 0x6B8F4E); // 苔緑の葉
    const clod = new THREE.IcosahedronGeometry(0.06, 0);
    clod.translate(0.08, -0.02, 0); // 葉の旁边に小さな土
    paintHex(clod, 0x8C4A30); // 赤土の暗い変調
    return mergeGeometries([leaf.toNonIndexed(), clod.index ? clod.toNonIndexed() : clod]);
  }
  const debrisGeo = debrisGeometry();
  const debrisMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const DEBRIS_N = 12;
  function makeTornado() {
    const g = new THREE.Group();
    const funnel = new THREE.Mesh(tornadoGeo, tornadoMat);
    g.add(funnel);
    const debris = new THREE.InstancedMesh(debrisGeo, debrisMat, DEBRIS_N);
    debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    debris.frustumCulled = false;
    g.add(debris);
    const bits = [];
    for (let i = 0; i < DEBRIS_N; i++) {
      bits.push({
        a: Math.random() * Math.PI * 2,          // 回りの角
        h: Math.random(),                        // 高さの割合 (0=下・1=上)
        rise: 0.22 + Math.random() * 0.3,        // 登る速さ
        spin: (Math.random() - 0.5) * 9,         // 自身 の回転
        tilt: Math.random() * Math.PI,
        rOff: Math.random() * 0.28,              // 漏斗の壁からの離れ
        sc: 0.7 + Math.random() * 0.6,
      });
    }
    g.userData = { funnel, debris, bits };
    return g;
  }

  // 綿毛 (たんぽぽの綿毛 1 粒の絵。粒ごとにふわふわ漂う)
  const fluffTex = canvasTexture(64, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const cx = s / 2, cy = s * 0.4;
    // 冠毛 (上から放射状の白い糸と先の tiny な玉)
    ctx.strokeStyle = 'rgba(255,255,250,0.85)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI * 0.95 + (i / 10) * Math.PI * 0.9;
      const x2 = cx + Math.cos(a) * s * 0.34;
      const y2 = cy + Math.sin(a) * s * 0.34;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,250,0.9)';
      ctx.beginPath();
      ctx.arc(x2, y2, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // 軸と種
    ctx.strokeStyle = 'rgba(250,248,235,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, s * 0.78);
    ctx.stroke();
    ctx.fillStyle = 'rgba(233,220,180,0.95)';
    ctx.beginPath();
    ctx.ellipse(cx, s * 0.82, 2.2, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // やわらかな光の地
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, s / 2);
    g.addColorStop(0, 'rgba(255,255,250,0.28)');
    g.addColorStop(1, 'rgba(250,250,240,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  const fluffMat = new THREE.PointsMaterial({
    size: 0.55, map: fluffTex, transparent: true, opacity: 0.95,
    depthWrite: false, color: 0xfdfdf6,
  });
  function makeFluffCloud() {
    const n = 22;
    const pos = new Float32Array(n * 3);
    const bits = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 1.15;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 1.1;
      pos[i * 3 + 2] = Math.sin(a) * r;
      bits.push({
        ang: a, rad: r,
        angV: (Math.random() - 0.5) * 1.4,        // 中心の回りのゆっくりの回り
        y0: pos[i * 3 + 1],
        bobW: 1.4 + Math.random() * 1.6,          // 上下の揺れ
        bobPh: Math.random() * Math.PI * 2,
        bobAmp: 0.14 + Math.random() * 0.26,
        spread: 0.04 + Math.random() * 0.08,      // ゆっくり広がる
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, fluffMat);
    pts.frustumCulled = false;
    pts.userData = { bits };
    return pts;
  }

  // 風見の盾 (回る風見。棒 + 矢じり + 尾びれを頂点色で 1 メッシュに)
  function shieldGeometry() {
    const rod = new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6);
    rod.translate(0, 0.48, 0);
    paint(rod, 0.22, 0.24, 0.26); // 墨
    const tip = new THREE.ConeGeometry(0.13, 0.4, 8);
    tip.rotateZ(-Math.PI / 2);
    tip.translate(0.5, 0.86, 0);
    paint(tip, 1.5, 1.1, 0.42); // 金 (光る)
    const fin = new THREE.BoxGeometry(0.26, 0.2, 0.03);
    fin.translate(-0.42, 0.86, 0);
    paint(fin, 0.45, 0.85, 1.0); // 川青 (光る)
    return mergeGeometries([rod, tip, fin].map((g) => g.toNonIndexed()));
  }
  const shieldGeo = shieldGeometry();
  const shieldMat = new THREE.MeshBasicMaterial({ vertexColors: true });

  // 干し草の壁 (側面: 藁の筋 + 紐の 2 本。端面: 巻いた藁の渦)。
  // 側面と端面を 1 つのアトラス (左半=側面・右半=端面) にまとめ、
  // CylinderGeometry の UV を掛け直して 1 メッシュ・1 マテリアルで描く。
  function drawHaySide(ctx, s) {
    ctx.fillStyle = '#d9b95c';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      ctx.strokeStyle = Math.random() < 0.5 ? '#b8963f' : '#e8cd7d';
      ctx.lineWidth = 1 + Math.random() * 2;
      const y = Math.random() * s;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(s, y + (Math.random() - 0.5) * 8);
      ctx.stroke();
    }
    // 下側の影 (地面に置かれている感じ)
    const sh = ctx.createLinearGradient(0, s * 0.7, 0, s);
    sh.addColorStop(0, 'rgba(90,70,30,0)');
    sh.addColorStop(1, 'rgba(90,70,30,0.35)');
    ctx.fillStyle = sh;
    ctx.fillRect(0, 0, s, s);
    // 束ねる紐 2 本 (墨の暗い色。破れ目の付き)
    for (const x of [s * 0.28, s * 0.72]) {
      ctx.strokeStyle = '#5c4a26';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, s);
      ctx.stroke();
      ctx.strokeStyle = '#8a6f33';
      ctx.lineWidth = 2;
      for (let y = 0; y < s; y += 7) {
        ctx.beginPath();
        ctx.moveTo(x - 3, y);
        ctx.lineTo(x + 3, y + 4);
        ctx.stroke();
      }
    }
  }
  function drawHayCap(ctx, s) {
    // 端面: 中心から外へ巻いた藁の同心円 (渦)
    ctx.fillStyle = '#c9a94f';
    ctx.fillRect(0, 0, s, s);
    const cx = s / 2, cy = s / 2;
    for (let r = s * 0.48, i = 0; r > 3; r -= 5.5, i++) {
      ctx.strokeStyle = i % 2 ? '#e3c777' : '#b8963f';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      // 完全な円でなく、少し開いた弧 (巻きのすじ)
      ctx.arc(cx, cy, r, i * 0.5, i * 0.5 + Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.fillStyle = '#a3813a';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const hayAtlas = (() => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.save();
    drawHaySide(ctx, 128);
    ctx.restore();
    ctx.save();
    ctx.translate(128, 0);
    drawHayCap(ctx, 128);
    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  function hayBodyGeometry() {
    const body = new THREE.CylinderGeometry(0.7, 0.7, 1.8, 14);
    // UV の掛け直し: 側面 (normal.y ≈ 0) は左半分、端面は右半分へ
    const n = body.attributes.normal, uv = body.attributes.uv;
    for (let i = 0; i < n.count; i++) {
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.5 + uv.getX(i) * 0.5, uv.getY(i));
      else uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i));
    }
    body.rotateZ(Math.PI / 2); // 軸を横 (x) に向ける
    return body;
  }
  function hayStrawGeometry() {
    // 束からはみ出す藁の茎 5 本 (local: 軸は y)
    const parts = [];
    for (let i = 0; i < 5; i++) {
      const straw = new THREE.CylinderGeometry(0.018, 0.012, 0.55, 4);
      const a = (i / 5) * Math.PI * 2 + Math.random();
      const y = -0.7 + Math.random() * 1.4;
      straw.rotateZ(0.9 + Math.random() * 0.5); // 外へ開く角度
      straw.rotateY(a);
      straw.translate(Math.cos(a) * 0.72, y, Math.sin(a) * 0.72);
      parts.push(paintHex(straw, 0xd9b95c).toNonIndexed());
    }
    const g = mergeGeometries(parts);
    g.rotateZ(Math.PI / 2);
    return g;
  }
  const hayGeo = hayBodyGeometry();
  const hayStrawGeo = hayStrawGeometry();
  const hayMat = new THREE.MeshStandardMaterial({ map: hayAtlas, roughness: 1 });
  const hayStrawMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  function makeHayBale() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(hayGeo, hayMat);
    body.castShadow = true;
    const straws = new THREE.Mesh(hayStrawGeo, hayStrawMat);
    straws.castShadow = true;
    g.add(body);
    g.add(straws);
    return g;
  }

  // 突風の輪 (広がる加算合成の輪。やわらかな帯の絵 2 枚がずれて重なる)
  const gustTex = canvasTexture(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.52, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.82, 'rgba(255,255,255,0.3)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  const gustPlane = new THREE.PlaneGeometry(2, 2);
  gustPlane.rotateX(-Math.PI / 2);
  function makeGust() {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(gustPlane, new THREE.MeshBasicMaterial({
      map: gustTex, color: new THREE.Color(1.3, 1.6, 1.7), transparent: true, opacity: 0.9,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const inner = new THREE.Mesh(gustPlane, new THREE.MeshBasicMaterial({
      map: gustTex, color: new THREE.Color(1.7, 2.0, 2.1), transparent: true, opacity: 0.7,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    g.add(outer);
    g.add(inner);
    g.userData = { outer, inner };
    return g;
  }

  // 追い風の帆 (カートの子。帆柱 + 膨らむ布。布は canvas の継ぎ目と風 swirling の紋)
  const sailTex = canvasTexture(128, (ctx, s) => {
    ctx.fillStyle = '#efe9d6';
    ctx.fillRect(0, 0, s, s);
    // 布の継ぎ目 (縦の淡い線と stitch)
    for (const x of [s * 0.33, s * 0.66]) {
      ctx.strokeStyle = 'rgba(160,150,120,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, s);
      ctx.stroke();
      ctx.fillStyle = 'rgba(160,150,120,0.55)';
      for (let y = 6; y < s; y += 14) ctx.fillRect(x - 1.5, y, 3, 3);
    }
    // 風 swirling の紋 (苔緑の小さな弧 3 つ)
    ctx.strokeStyle = 'rgba(107,143,78,0.75)';
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(s * 0.5, s * (0.3 + i * 0.2), s * 0.13, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    // 上下の縁の陰
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, 'rgba(120,110,85,0.35)');
    g.addColorStop(0.12, 'rgba(120,110,85,0)');
    g.addColorStop(0.88, 'rgba(120,110,85,0)');
    g.addColorStop(1, 'rgba(120,110,85,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  function makeSail() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6),
      new THREE.MeshStandardMaterial({ color: 0x3A3F44, roughness: 0.6 })
    );
    pole.position.y = 0.75;
    g.add(pole);
    const sailGeo = new THREE.PlaneGeometry(0.85, 1.15, 8, 6);
    const base = new Float32Array(sailGeo.attributes.position.count * 2);
    {
      const p = sailGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        base[i * 2] = p.getX(i);
        base[i * 2 + 1] = p.getY(i);
        p.setZ(i, Math.sin((p.getX(i) / 0.85 + 0.5) * Math.PI) * 0.16);
      }
      sailGeo.computeVertexNormals();
    }
    const sail = new THREE.Mesh(sailGeo, new THREE.MeshStandardMaterial({
      map: sailTex, roughness: 0.85, side: THREE.DoubleSide,
    }));
    sail.position.set(0.45, 0.85, 0);
    sail.rotation.y = Math.PI / 2;
    g.add(sail);
    g.visible = false;
    g.userData = { sail, base, deploy: 1, phase: Math.random() * Math.PI * 2 };
    return g;
  }

  const sails = new Map(); // kart.id → sail group
  const shields = new Map(); // kart.id → { mesh, angle, phase }

  function getSail(k) {
    let s = sails.get(k.id);
    if (!s) { s = makeSail(); s.position.set(0, 0.45, -1.05); k.mesh.add(s); sails.set(k.id, s); }
    return s;
  }
  function getShield(k) {
    let s = shields.get(k.id);
    if (!s) {
      // 盾ごとに素材を分けて、光の脈拍をずらせるようにする
      const mesh = new THREE.Mesh(shieldGeo, shieldMat.clone());
      scene.add(mesh);
      s = { mesh, angle: k.id * 1.3, phase: k.id * 0.9 };
      shields.set(k.id, s);
    }
    return s;
  }

  // --- 効果の生成と除去 ---
  function addEffect(e) {
    if (e.mesh) scene.add(e.mesh);
    sys.effects.push(e);
  }
  function removeEffect(idx) {
    const e = sys.effects[idx];
    if (e.mesh) scene.remove(e.mesh);
    sys.effects.splice(idx, 1);
  }

  // 道具が当たったか (盾があれば 1 回はね返して消える)
  function tryHit(k, kind) {
    if (k.shieldTime > 0) {
      k.shieldTime = 0;
      if (onBlocked) onBlocked(k, kind);
      return true;
    }
    if (onHit) onHit(k, kind); // 実際に当たった (回 18: 音など用。無ければ従来どおり)
    return false;
  }

  function distXZ(ax, az, bx, bz) {
    const dx = ax - bx, dz = az - bz;
    return Math.sqrt(dx * dx + dz * dz);
  }

  // --- 道具を使う ---
  sys.useItem = function (k) {
    const id = k.item;
    if (!id) return;
    k.item = null;
    const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
    const lx = -fz, lz = fx; // 進行方向の右
    if (id === 'sail') {
      k.sailTime = 3;
      const s = getSail(k);
      s.userData.deploy = 0; // 帆柱が立ち上がる所から
      s.scale.y = 0.3; // 縮んだ所から (animateSail が伸ばす)
      s.visible = true;
    } else if (id === 'tornado') {
      const mesh = makeTornado();
      const x = k.pos.x - fx * 2.4, z = k.pos.z - fz * 2.4;
      mesh.position.set(x, k.pos.y + 0.95, z);
      addEffect({ type: 'tornado', mesh, x, z, owner: k.id, age: 0, life: 8 });
    } else if (id === 'fluff') {
      const mesh = makeFluffCloud();
      const x = k.pos.x + fx * 3.2, z = k.pos.z + fz * 3.2;
      mesh.position.set(x, k.pos.y + 0.9, z);
      addEffect({ type: 'fluff', mesh, x, z, y: k.pos.y + 0.9, vx: fx * 9, vz: fz * 9, owner: k.id, age: 0, life: 6 });
    } else if (id === 'shield') {
      k.shieldTime = 6;
      getShield(k).mesh.visible = true;
    } else if (id === 'hay') {
      for (const off of LATERAL) {
        const mesh = makeHayBale();
        const x = k.pos.x - fx * 3.6 + lx * off;
        const z = k.pos.z - fz * 3.6 + lz * off;
        mesh.position.set(x, k.pos.y + 0.7, z);
        mesh.rotation.y = Math.atan2(-fx, -fz); // 軸を道の横に向ける
        addEffect({ type: 'hay', mesh, x, z, owner: k.id, age: 0, life: 10 });
      }
    } else if (id === 'gust') {
      const mesh = makeGust();
      mesh.position.set(k.pos.x, k.pos.y + 0.25, k.pos.z);
      addEffect({ type: 'gust', mesh, owner: k.id, age: 0, life: 0.9, pushed: new Set() });
    }
  };

  // --- 帆のアニメ (立つ + 膨らむ + ひらひら) ---
  function animateSail(s, dt) {
    const u = s.userData;
    u.deploy = Math.min(1, u.deploy + dt * 2.4);
    const ease = 1 - Math.pow(1 - u.deploy, 3);
    s.scale.y = 0.3 + 0.7 * ease; // 帆柱が下から伸びて上がる
    const p = u.sail.geometry.attributes.position;
    const amp = 0.16 + 0.12 * ease + 0.05 * Math.sin(fxTime * 7.3 + u.phase);
    for (let i = 0; i < p.count; i++) {
      const t = u.base[i * 2] / 0.85 + 0.5; // 0..1 (帆の横幅方向)
      const z = Math.sin(t * Math.PI) * amp
        + Math.sin(t * Math.PI * 2 + fxTime * 8.5 + u.phase) * 0.03 * ease; // 布のささやめ
      p.setZ(i, z);
    }
    p.needsUpdate = true;
    u.sail.geometry.computeVertexNormals();
    s.rotation.z = Math.sin(fxTime * 3.1 + u.phase) * 0.035 * ease;
  }

  // --- 毎フレーム ---
  sys.update = function (dt, karts) {
    fxTime += dt;
    updatePods(dt, karts);

    // 帆と盾はカートに伴う見た目
    for (const k of karts) {
      const s = sails.get(k.id);
      if (s) {
        s.visible = k.sailTime > 0;
        if (s.visible) animateSail(s, dt);
      }
      const sh = shields.get(k.id);
      if (sh) {
        if (k.shieldTime > 0) {
          k.shieldTime = Math.max(0, k.shieldTime - dt);
          sh.angle += dt * 3.4; // 従来より速く回る
          const r = 1.7;
          sh.mesh.position.set(
            k.pos.x + Math.cos(sh.angle) * r,
            k.pos.y + 0.3 + Math.sin(fxTime * 4.2 + sh.phase) * 0.14, // ふわふわ浮く
            k.pos.z + Math.sin(sh.angle) * r
          );
          sh.mesh.rotation.y = -sh.angle; // 矢じりを進行方向に
          sh.mesh.rotation.z = Math.sin(fxTime * 3.0 + sh.phase) * 0.18; // 風に揺れる
          // 光の脈拍 (金と川青の頂点色が bloom を越えて明滅する)
          sh.mesh.material.color.setScalar(1.15 + 0.5 * (0.5 + 0.5 * Math.sin(fxTime * 5.6 + sh.phase)));
          if (k.shieldTime <= 0) sh.mesh.visible = false;
        } else if (sh.mesh.visible) {
          sh.mesh.visible = false;
        }
      }
    }

    // 効果の更新と当たり
    for (let i = sys.effects.length - 1; i >= 0; i--) {
      const e = sys.effects[i];
      e.age += dt;
      if (e.age >= e.life) { removeEffect(i); continue; }

      if (e.type === 'tornado') {
        const { funnel, debris, bits } = e.mesh.userData;
        funnel.rotation.y += dt * 9;
        e.mesh.position.x = e.x + Math.sin(e.age * 5) * 0.12;
        e.mesh.position.z = e.z + Math.cos(e.age * 4.3) * 0.12;
        const fade = Math.min(1, (e.life - e.age) / 0.6);
        e.mesh.scale.set(1, fade, 1);
        // 土と葉が漏斗に沿って回りながら登る (下で離れ・上で密)
        for (let j = 0; j < bits.length; j++) {
          const b = bits[j];
          b.h += b.rise * dt;
          if (b.h > 1) b.h -= 1;
          b.a += dt * (6.5 - b.h * 2.5);
          const y = -0.95 + b.h * 1.9;
          const r = 0.85 - ((y + 0.95) / 1.9) * 0.61 + 0.14 + b.rOff;
          v3.set(Math.cos(b.a) * r, y, Math.sin(b.a) * r);
          eu3.set(b.tilt + fxTime * b.spin, b.a, b.tilt);
          q4.setFromEuler(eu3);
          sc3.setScalar(b.sc);
          m4.compose(v3, q4, sc3);
          debris.setMatrixAt(j, m4);
        }
        debris.instanceMatrix.needsUpdate = true;
        for (const k of karts) {
          if (k.id === e.owner && e.age < 1.2) continue; // 置いた直後の本人は除く
          if (k.fallT > 0 || k.spinTime > 0) continue; // 落ちているカートは当たらない
          if (distXZ(k.pos.x, k.pos.z, e.mesh.position.x, e.mesh.position.z) < 1.7) {
            if (!tryHit(k, 'tornado')) k.spinTime = 1.2; // 1 回転して遅くなる
          }
        }
      } else if (e.type === 'fluff') {
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        e.vx *= Math.max(0, 1 - 0.35 * dt);
        e.vz *= Math.max(0, 1 - 0.35 * dt);
        e.mesh.position.set(e.x, e.y + Math.sin(e.age * 2.2) * 0.15, e.z);
        // 粒ごとにふわふわ漂う (中心の回りのゆっくりの回り + 上下の揺れ +缓慢な広がり)
        const p = e.mesh.geometry.attributes.position;
        const bits = e.mesh.userData.bits;
        for (let j = 0; j < bits.length; j++) {
          const b = bits[j];
          b.ang += b.angV * dt;
          b.rad += b.spread * dt;
          p.setXYZ(j,
            Math.cos(b.ang) * b.rad,
            b.y0 + Math.sin(e.age * b.bobW + b.bobPh) * b.bobAmp,
            Math.sin(b.ang) * b.rad);
        }
        p.needsUpdate = true;
        for (const k of karts) {
          if (k.id === e.owner && e.age < 0.8) continue;
          if (k.fallT > 0 || k.slowTime > 0) continue;
          if (distXZ(k.pos.x, k.pos.z, e.x, e.z) < 2.3 && Math.abs(k.pos.y + 0.5 - e.y) < 1.8) {
            if (!tryHit(k, 'fluff')) k.slowTime = 2; // 2 秒間、最高速が落ちる
          }
        }
      } else if (e.type === 'hay') {
        for (const k of karts) {
          if (k.id === e.owner && e.age < 1.0) continue;
          if (k.fallT > 0 || k.slowTime > 0) continue;
          if (distXZ(k.pos.x, k.pos.z, e.x, e.z) < 1.9) {
            if (!tryHit(k, 'hay')) { k.slowTime = 1.5; k.speed *= 0.55; }
          }
        }
      } else if (e.type === 'gust') {
        const { outer, inner } = e.mesh.userData;
        const t = e.age / e.life;
        const r = 0.6 + t * 8.5;
        // 帯の絵は plane の 0.7 の所にあるので、帯の中心が半径 r になるよう掛け直す
        outer.scale.set(r / 0.7, 1, r / 0.7);
        outer.material.opacity = 0.9 * Math.pow(1 - t, 1.2);
        // 内の輪は少し遅れて追いつく (輪が重なる風押し)
        const ri = Math.max(0.01, (r * 0.66 - 0.4) / 0.7);
        inner.scale.set(ri, 1, ri);
        inner.material.opacity = 0.7 * Math.pow(1 - t, 1.6);
        inner.rotation.y += dt * 2.2;
        outer.rotation.y -= dt * 1.3;
        for (const k of karts) {
          if (k.id === e.owner || e.pushed.has(k.id) || k.fallT > 0) continue; // 落ちているカートは押さない
          const d = distXZ(k.pos.x, k.pos.z, e.mesh.position.x, e.mesh.position.z);
          if (d < r) {
            e.pushed.add(k.id);
            if (tryHit(k, 'gust')) continue;
            // 中心から遠ざかる方向へ横に押す
            const inv = d > 0.01 ? 1 / d : 0;
            const px = (k.pos.x - e.mesh.position.x) * inv;
            const pz = (k.pos.z - e.mesh.position.z) * inv;
            k.pos.x += px * 2.4;
            k.pos.z += pz * 2.4;
            k.speed *= 0.85;
          }
        }
      }
    }
  };

  // --- レースのやり直し ---
  sys.reset = function () {
    while (sys.effects.length) removeEffect(sys.effects.length - 1);
    for (const pod of podData) { pod.active = true; pod.respawn = 0; }
    for (const [, s] of sails) { s.visible = false; s.userData.deploy = 1; s.rotation.z = 0; s.scale.y = 1; }
    for (const [, s] of shields) s.mesh.visible = false;
  };

  // --- コースの作り直し (回 17): カートに付けた帆を取り外して捨てる ---
  sys.dispose = function () {
    sys.reset();
    for (const [, s] of sails) { if (s.parent) s.parent.remove(s); }
    sails.clear();
    shields.clear();
  };

  return sys;
}
