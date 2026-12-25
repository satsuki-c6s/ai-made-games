// ドリフトの火花と加速の風 (I04) + 土ぼこり・当たった粒・紙吹雪 (I12)。
// 火花は滑った時間で 3 段の色に変わる (金 → 橙 → 白熱)。
// 加算混合 + toneMapped=false + 線形値 2.2 超で、ブルームを光らせる。
// 粒子は 2 個の Points (プール) でまとめる: 火花・風 (加算) と
// 土ぼこり・粒・紙吹雪 (通常混合・丸と四角のマスク)。draw call を増やさない。
import * as THREE from 'three';

const MAX = 160; // 火花・風の粒子のプール数

// 3 段の火花の色 (線形 HDR・閾値 2.2 を超える)
export const SPARK_COLORS = [
  [3.2, 2.1, 0.7],  // 1 段目: 金
  [3.4, 1.2, 0.30], // 2 段目: 濃い橙
  [3.6, 3.3, 2.6],  // 3 段目: 白熱
];
// 加速の風 (段ごとに白金的 → 白熱)
const BOOST_COLORS = [
  [2.9, 2.5, 1.7], // 1 段目: 白金的
  [3.2, 2.7, 1.9], // 2 段目
  [3.6, 3.4, 2.8], // 3 段目: 白熱
];

// --- 土ぼこり・当たった粒・紙吹雪 (I12) ---
const SOFT_MAX = 600; // 通常混合の粒子のプール数

// I28: 1 回の呼び出しで出す粒の数に上限を置く。土ぼこりは 8 台ぶんの
// カートが同じ蓄積器を使うため、dt が大きいコマに一気に溜まる。
// 上限で切り詰め、超過分は捨てて次のコマに持ち越さない。
export const DUST_CAP = 8;    // 1 コマ・1 台の土ぼこりの上限
export const SPARK_CAP = 12;  // ドリフト火花 1 回の上限
export const BOOST_CAP = 10;  // 加速の風の筋 1 回の上限
export const VORTEX_CAP = 8;  // つむじ風の土 1 回の上限
export const GUST_CAP = 10;   // 突風の風の筋 1 回の上限
export const SAIL_CAP = 6;    // 帆の風の筋 1 回の上限 (I06 深化・回 39)
// 土 (線形値・ブルーム閾値 2.2 を下回る = 光らない)
const DUST_COLORS = [[0.45, 0.33, 0.22], [0.38, 0.28, 0.19]];
// 道具に当たった時の粒 (つむじ風・綿毛・突風・干し草・落ちた時)
const HIT_COLORS = {
  whirl: [0.55, 0.75, 0.85],
  fluff: [0.90, 0.89, 0.85],
  gust:  [0.55, 0.75, 0.85],
  hay:   [0.62, 0.48, 0.26],
  block: [0.95, 0.72, 0.30], // 盾ではね返した時 (I18): 金の粒 (通常混合で光らない)
  fall:  [0.45, 0.33, 0.22],
};
// 紙吹雪: ART の 5 色 (THREE.Color が sRGB → 線形へ変換する)
const CONFETTI_COLORS = ['#4a9fd8', '#4caf50', '#9a6a3f', '#f4eede', '#e0a83c']
  .map(h => new THREE.Color(h));
// 突風の輪の風の筋 (I13): 淡い青の加算。輝度は閾値 2.2 を下回る (光らせない)
const GUST_STREAK = [1.4, 1.8, 2.2];
// 追い風の帆の風の筋 (I06 深化・回 39): 青みのある白。これも閾値割れ (光らせない)
const SAIL_WIND = [1.1, 1.5, 1.7];
// 種の鞘を拾った時の粒 (I06 深化・回 39): みどりときん (線形値・通常混合で光らない)
const PICKUP_COLORS = [[0.07, 0.43, 0.08], [0.74, 0.39, 0.05]];

export function createFx(scene) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX * 3);
  const col = new Float32Array(MAX * 3);
  pos.fill(-9999); // 見えない所に置いておく
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.42,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  const vel = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);   // 残り秒数
  const span = new Float32Array(MAX);   // 元の寿命 (減光の割合用)
  let cursor = 0;
  let driftAccum = 0;
  let boostAccum = 0;

  // --- 通常混合の粒子 (土ぼこり・粒・紙吹雪) ---
  const sGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(SOFT_MAX * 3);
  const sCol = new Float32Array(SOFT_MAX * 3);
  const sSize = new Float32Array(SOFT_MAX);
  const sAlpha = new Float32Array(SOFT_MAX);
  const sShape = new Float32Array(SOFT_MAX); // 0 = 丸い粉、1 = 四角い紙片
  sPos.fill(-9999);
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  sGeo.setAttribute('size', new THREE.BufferAttribute(sSize, 1));
  sGeo.setAttribute('alpha', new THREE.BufferAttribute(sAlpha, 1));
  sGeo.setAttribute('shape', new THREE.BufferAttribute(sShape, 1));
  const sMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: { uScale: { value: 600 } }, // 画角からのピクセル換算 (main.js が設定)
    vertexShader: `
      uniform float uScale;
      attribute float size;
      attribute float alpha;
      attribute float shape;
      attribute vec3 color;
      varying float vAlpha;
      varying float vShape;
      varying vec3 vColor;
      void main() {
        vColor = color; vAlpha = alpha; vShape = shape;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * uScale / max(0.1, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vAlpha;
      varying float vShape;
      varying vec3 vColor;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        float round = smoothstep(0.5, 0.28, d);
        float square = step(max(abs(uv.x), abs(uv.y)), 0.42);
        float m = mix(round, square, vShape);
        float a = vAlpha * m;
        if (a <= 0.01) discard;
        gl_FragColor = vec4(vColor, a);
      }`,
  });
  const softPoints = new THREE.Points(sGeo, sMat);
  softPoints.frustumCulled = false;
  scene.add(softPoints);

  const sVel = new Float32Array(SOFT_MAX * 3);
  const sLife = new Float32Array(SOFT_MAX);
  const sSpan = new Float32Array(SOFT_MAX);
  const sGrav = new Float32Array(SOFT_MAX);
  const sDrag = new Float32Array(SOFT_MAX);
  const sGrow = new Float32Array(SOFT_MAX);
  const sAlpha0 = new Float32Array(SOFT_MAX);
  const sSize0 = new Float32Array(SOFT_MAX);
  const sFlutter = new Float32Array(SOFT_MAX); // 紙吹雪のゆらぎ
  const sPhase = new Float32Array(SOFT_MAX);
  let sCursor = 0;
  let dustAccum = 0;
  let vortexAccum = 0;
  let gustAccum = 0;
  let sailAccum = 0;

  function spawn(x, y, z, vx, vy, vz, c, t) {
    const i = cursor;
    cursor = (cursor + 1) % MAX;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    life[i] = t; span[i] = t;
  }

  // カートの後ろ (後輪のあたり) のワールド座標と向きを出す
  function rearPoint(k, side) {
    const sx = Math.sin(k.yaw), cz = Math.cos(k.yaw);
    // 進行方向の逆向き + 左右 (right = (cos, 0, -sin) 系)
    const rx = cz, rz = -sx;
    return {
      x: k.pos.x - sx * 0.9 + rx * 0.78 * side,
      y: k.pos.y + 0.12,
      z: k.pos.z - cz * 0.9 + rz * 0.78 * side,
      bx: -sx, bz: -cz, rx, rz,
    };
  }

  function spawnSoft(x, y, z, vx, vy, vz, c, o) {
    const i = sCursor;
    sCursor = (sCursor + 1) % SOFT_MAX;
    sPos[i * 3] = x; sPos[i * 3 + 1] = y; sPos[i * 3 + 2] = z;
    sVel[i * 3] = vx; sVel[i * 3 + 1] = vy; sVel[i * 3 + 2] = vz;
    sCol[i * 3] = c[0]; sCol[i * 3 + 1] = c[1]; sCol[i * 3 + 2] = c[2];
    sSize0[i] = o.size; sSize[i] = o.size;
    sAlpha0[i] = o.alpha; sAlpha[i] = o.alpha;
    sShape[i] = o.shape || 0;
    sLife[i] = o.life; sSpan[i] = o.life;
    sGrav[i] = o.grav; sDrag[i] = o.drag;
    sGrow[i] = o.grow || 0;
    sFlutter[i] = o.flutter || 0;
    sPhase[i] = Math.random() * Math.PI * 2;
  }

  return {
    points,
    softPoints,
    // 画角に合わせたピクセル換算 (gl_PointSize はデバイスピクセル)
    setScale(px) { sMat.uniforms.uScale.value = px; },
    // ドリフト中: 後輪から火花を散らす (段は k.driftStage)。
    // 火花は滑り (latVel) の逆向きに飛び、段が上ほど速く散る。
    emitDrift(k, dt) {
      const stage = Math.max(1, Math.min(3, k.driftStage | 0));
      const c = SPARK_COLORS[stage - 1];
      const slide = Math.abs(k.latVel) > 0.15
        ? -Math.sign(k.latVel) * (0.5 + Math.min(1.5, Math.abs(k.latVel) * 0.45)) : 0;
      const spd = 1 + (stage - 1) * 0.25;
      driftAccum += dt * (60 + stage * 30); // 段が上ほど多く出る
      let n = 0;
      while (driftAccum >= 1 && n < SPARK_CAP) {
        driftAccum -= 1; n++;
        const side = Math.random() < 0.5 ? 1 : -1;
        const r = rearPoint(k, side);
        const back = (2.5 + Math.random() * 2.5) * spd;
        const lat = ((0.8 + Math.random() * 1.6) * side + slide) * spd;
        spawn(
          r.x, r.y, r.z,
          r.bx * back + r.rx * lat, 1.2 + Math.random() * 1.8, r.bz * back + r.rz * lat,
          c, 0.35 + Math.random() * 0.25);
      }
      if (driftAccum > SPARK_CAP) driftAccum = SPARK_CAP; // 超過分は捨てる (I28)
    },
    // 段が上がった時の閃光 (I04): 後輪の両側から、段の色で輪に火花を散らす
    emitStageUp(k) {
      const stage = Math.max(1, Math.min(3, k.driftStage | 0));
      const c = SPARK_COLORS[stage - 1];
      for (let j = 0; j < 14; j++) {
        const a = (j / 14) * Math.PI * 2;
        const r = rearPoint(k, j % 2 ? 1 : -1);
        const spd = 2.4 + Math.random() * 1.8;
        spawn(
          r.x, r.y, r.z,
          Math.cos(a) * spd + r.bx * 1.6, 1.5 + Math.random() * 1.3,
          Math.sin(a) * spd + r.bz * 1.6,
          c, 0.3 + Math.random() * 0.18);
      }
    },
    // 加速中: かートの後ろから風の筋を引く (段ごとに白金的 → 白熱)
    emitBoost(k, dt) {
      const c = BOOST_COLORS[Math.max(0, Math.min(2, (k.boostStage | 0) - 1))];
      boostAccum += dt * 70;
      let n = 0;
      while (boostAccum >= 1 && n < BOOST_CAP) {
        boostAccum -= 1; n++;
        const sx = Math.sin(k.yaw), cz = Math.cos(k.yaw);
        const off = (Math.random() - 0.5) * 1.2;
        spawn(
          k.pos.x - sx * 1.4 + cz * off, k.pos.y + 0.3 + Math.random() * 0.3,
          k.pos.z - cz * 1.4 - sx * off,
          -sx * (5 + Math.random() * 3), 0.4 + Math.random() * 0.6, -cz * (5 + Math.random() * 3),
          c, 0.3 + Math.random() * 0.15);
      }
      if (boostAccum > BOOST_CAP) boostAccum = BOOST_CAP; // I28
    },
    // 車輪の土ぼこり (I12): 草の上やドリフト中に後輪から舞う
    emitDust(k, dt) {
      dustAccum += dt * (14 + k.speed * 1.6 + (k.drifting ? 22 : 0));
      let n = 0;
      while (dustAccum >= 1 && n < DUST_CAP) {
        dustAccum -= 1; n++;
        const side = Math.random() < 0.5 ? 1 : -1;
        const r = rearPoint(k, side);
        const c = DUST_COLORS[Math.random() < 0.5 ? 0 : 1];
        spawnSoft(
          r.x, r.y, r.z,
          r.bx * (1.2 + Math.random() * 1.8) + r.rx * (0.4 + Math.random() * 0.8),
          0.6 + Math.random() * 0.9,
          r.bz * (1.2 + Math.random() * 1.8) + r.rz * (0.4 + Math.random() * 0.8),
          c, { life: 0.5 + Math.random() * 0.35, size: 0.45, grow: 1.8,
               alpha: 0.34, grav: 2.2, drag: 2.0, shape: 0 });
      }
      if (dustAccum > DUST_CAP) dustAccum = DUST_CAP; // I28: 8 台ぶんの蓄積を防ぐ
    },
    // ぶつかった時の粒 (I12): 中心から散らす
    emitBurst(x, y, z, c, n, spd, o = {}) {
      for (let j = 0; j < n; j++) {
        const a = Math.random() * Math.PI * 2;
        const v = spd * (0.4 + Math.random() * 0.8);
        spawnSoft(x, y, z,
          Math.cos(a) * v, 1.0 + Math.random() * spd * 0.5, Math.sin(a) * v,
          c, { life: o.life || (0.35 + Math.random() * 0.3), size: o.size || 0.28,
               grow: o.grow || 0.6, alpha: o.alpha || 0.8, grav: o.grav ?? 6,
               drag: o.drag ?? 1.5, shape: o.shape || 0 });
      }
    },
    // 川に落ちた時の水しぶき (I14): 青い滴と白い泡が上がる。通常混合 (光らせない)
    emitSplash(x, y, z) {
      const WATER = [0.07, 0.35, 0.69]; // そら (線形値)
      const FOAM = [0.82, 0.88, 0.92];  // 泡 (しろの明度)
      for (let j = 0; j < 40; j++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 0.8;
        const spd = 2.2 + Math.random() * 3.4;
        const foam = Math.random() < 0.3;
        spawnSoft(x + Math.cos(a) * r, y + 0.15, z + Math.sin(a) * r,
          Math.cos(a) * spd * 0.55, spd, Math.sin(a) * spd * 0.55,
          foam ? FOAM : WATER,
          { life: 0.4 + Math.random() * 0.35, size: foam ? 0.34 : 0.24,
            grow: 0.5, alpha: 0.85, grav: 9.5, drag: 0.4, shape: 0 });
      }
      // 水面上に広がるうねり (大きい粉)
      for (let j = 0; j < 10; j++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 1.2 + Math.random() * 1.4;
        spawnSoft(x, y + 0.05, z, Math.cos(a) * spd, 0.4, Math.sin(a) * spd,
          WATER, { life: 0.5 + Math.random() * 0.3, size: 0.5, grow: 1.6,
            alpha: 0.5, grav: 3.0, drag: 1.8, shape: 0 });
      }
    },
    // 道具に当たった時 (I12): kind は whirl / fluff / gust / hay / fall
    emitHit(k, kind) {
      const c = HIT_COLORS[kind] || HIT_COLORS.fall;
      this.emitBurst(k.pos.x, k.pos.y + 0.5, k.pos.z, c, 18, 3.2);
    },
    // つむじ風の土 (I13): 中心のまわりを巻いて舞い上がる
    emitVortex(x, y, z, dt) {
      vortexAccum += dt * 20;
      let n = 0;
      while (vortexAccum >= 1 && n < VORTEX_CAP) {
        vortexAccum -= 1; n++;
        const a = Math.random() * Math.PI * 2;
        const r0 = 0.3 + Math.random() * 0.5;
        const spd = 2.2 + Math.random() * 1.6; // 巻く速さ (接線方向)
        const c = DUST_COLORS[Math.random() < 0.5 ? 0 : 1];
        spawnSoft(
          x + Math.cos(a) * r0, y + 0.15 + Math.random() * 0.3, z + Math.sin(a) * r0,
          -Math.sin(a) * spd + Math.cos(a) * 0.5, 1.1 + Math.random() * 1.3,
          Math.cos(a) * spd + Math.sin(a) * 0.5,
          c, { life: 0.5 + Math.random() * 0.3, size: 0.32, grow: 1.5,
               alpha: 0.32, grav: 2.4, drag: 2.2, shape: 0 });
      }
      if (vortexAccum > VORTEX_CAP) vortexAccum = VORTEX_CAP; // I28
    },
    // 突風の輪の風の筋 (I13): 中心から外へ流れる加算の筋
    emitGust(x, y, z, dt) {
      gustAccum += dt * 42;
      let n = 0;
      while (gustAccum >= 1 && n < GUST_CAP) {
        gustAccum -= 1; n++;
        const a = Math.random() * Math.PI * 2;
        const spd = 5 + Math.random() * 4;
        spawn(
          x + Math.cos(a) * 0.4, y + Math.random() * 0.4, z + Math.sin(a) * 0.4,
          Math.cos(a) * spd - Math.sin(a) * 2.5, 0.2 + Math.random() * 0.5,
          Math.sin(a) * spd + Math.cos(a) * 2.5,
          GUST_STREAK, 0.35 + Math.random() * 0.2);
      }
      if (gustAccum > GUST_CAP) gustAccum = GUST_CAP; // I28
    },
    // 種の鞘を拾った時 (I06 深化・回 39): みどりと金の粒が舞い上がる。
    // 通常混合 (ブルームを光らせない)。n は復帰時の小さな粒 (8) 用。
    emitPickup(x, y, z, n = 14) {
      for (let j = 0; j < n; j++) {
        const a = Math.random() * Math.PI * 2;
        const v = 1.5 + Math.random() * 1.3;
        const c = PICKUP_COLORS[j % 2];
        spawnSoft(x, y, z,
          Math.cos(a) * v, 1.5 + Math.random() * 1.5, Math.sin(a) * v,
          c, { life: 0.4 + Math.random() * 0.3, size: 0.26, grow: 0.8,
               alpha: 0.9, grav: 3.5, drag: 1.6, shape: 0 });
      }
    },
    // 追い風の帆の風の筋 (I06 深化・回 39): かートの後ろから淡い青白の筋を引く
    emitSailWind(k, dt) {
      sailAccum += dt * 30;
      let n = 0;
      while (sailAccum >= 1 && n < SAIL_CAP) {
        sailAccum -= 1; n++;
        const sx = Math.sin(k.yaw), cz = Math.cos(k.yaw);
        const off = (Math.random() - 0.5) * 1.6;
        spawn(
          k.pos.x - sx * 1.6 + cz * off, k.pos.y + 0.5 + Math.random() * 0.8,
          k.pos.z - cz * 1.6 - sx * off,
          -sx * (4 + Math.random() * 2), 0.3 + Math.random() * 0.5,
          -cz * (4 + Math.random() * 2),
          SAIL_WIND, 0.3 + Math.random() * 0.2);
      }
      if (sailAccum > SAIL_CAP) sailAccum = SAIL_CAP; // I28
    },
    // ゴールの紙吹雪 (I12): 門の上から 5 色の紙片が舞い降りる
    emitConfetti(pos, n) {
      for (let j = 0; j < n; j++) {
        const c = CONFETTI_COLORS[j % CONFETTI_COLORS.length];
        spawnSoft(
          pos.x + (Math.random() - 0.5) * 7,
          pos.y + 3.5 + Math.random() * 3.5,
          pos.z + (Math.random() - 0.5) * 7,
          (Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 1.4, (Math.random() - 0.5) * 2.4,
          [c.r, c.g, c.b],
          { life: 2.2 + Math.random() * 1.2, size: 0.3, grow: 0, alpha: 0.95,
            grav: 1.6, drag: 1.2, flutter: 2.2, shape: 1 });
      }
    },
    update(dt) {
      for (let i = 0; i < MAX; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        if (life[i] <= 0) {
          col[i * 3] = 0; col[i * 3 + 1] = 0; col[i * 3 + 2] = 0;
          pos[i * 3 + 1] = -9999;
          continue;
        }
        vel[i * 3 + 1] -= 7.5 * dt; // 軽い重力
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        // 寿命に応じて減光 (寿命の最後まで 25% まで。閾値を下回るとブルームを消す)
        const decay = Math.pow(0.25, dt / span[i]);
        col[i * 3] *= decay; col[i * 3 + 1] *= decay; col[i * 3 + 2] *= decay;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      // 土ぼこり・粒・紙吹雪 (I12)
      for (let i = 0; i < SOFT_MAX; i++) {
        if (sLife[i] <= 0) continue;
        sLife[i] -= dt;
        if (sLife[i] <= 0) {
          sAlpha[i] = 0; sPos[i * 3 + 1] = -9999;
          continue;
        }
        const age = sSpan[i] - sLife[i];
        sVel[i * 3 + 1] -= sGrav[i] * dt;
        const d = Math.exp(-sDrag[i] * dt);
        sVel[i * 3] *= d; sVel[i * 3 + 2] *= d;
        sPos[i * 3] += sVel[i * 3] * dt;
        sPos[i * 3 + 1] += sVel[i * 3 + 1] * dt;
        sPos[i * 3 + 2] += sVel[i * 3 + 2] * dt;
        if (sFlutter[i] > 0) { // 紙吹雪はゆらぎながら落ちる
          sPos[i * 3] += Math.sin(age * 8 + sPhase[i]) * sFlutter[i] * dt;
          sPos[i * 3 + 2] += Math.cos(age * 6.3 + sPhase[i]) * sFlutter[i] * 0.7 * dt;
        }
        const f = sLife[i] / sSpan[i];
        sAlpha[i] = sAlpha0[i] * Math.min(1, f * 1.6);
        sSize[i] = sSize0[i] * (1 + sGrow[i] * (1 - f));
      }
      sGeo.attributes.position.needsUpdate = true;
      sGeo.attributes.color.needsUpdate = true;
      sGeo.attributes.size.needsUpdate = true;
      sGeo.attributes.alpha.needsUpdate = true;
    },
  };
}