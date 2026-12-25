// 地面の筋 (A08 十二周目): 押す・よろける・服をつかまれる・転がる・起き上がる
// が残す迹。追っかけカメラ (RULES 1: 上から後ろ) では体が小さく、 joint の曲がり
// より**地面の筋**がいちばん遠くから読める。デカール: 坂に沿って寝かせる面
// (InstancedMesh 1 つ。draw call +1)。毎コマ新しい物を作らない (RULES 11)。
// sim の数と決まりには触らない。絵だけ。
import * as THREE from 'three';

const MAX = 96; // 十三周目: 出来事ごとの筋 (扇・ pair・ tick) で粒が増えた。この数なら追いつく
const LIFT = 0.025; // 地面の法線に沿った持ち上げ (めりこまないぶん)

// 十三周目 (A08): 出来事ごとの筋の形。土の色を掛ける濃さ (tint)・寿命 (life)・
// 幅 (wid) の掛け算だけ。十二周目までは全部同じすじだったが、これで
// 「引かれた・押された・よろけた・転んだ」が迹だけで区別できる
// (draw call は +1 のまま。粒ごとの色は instanceColor なので増えない)
const KINDS = {
  plain: { tint: 1.0, life: 1.0, wid: 1.0 },
  drag: { tint: 0.78, life: 1.35, wid: 0.8 }, // 引かれて遅れた帯 (濃く・長生き)
  skid: { tint: 0.9, life: 0.95, wid: 1.5 }, // 横滑り (広い)
  stumble: { tint: 0.88, life: 1.05, wid: 0.9 }, // よろけた扇
  roll: { tint: 0.82, life: 1.1, wid: 1.0 }, // 転がり (濃く)
  impact: { tint: 0.7, life: 1.2, wid: 1.2 }, // つまずき・接触の点 (一番濃い)
  lunge: { tint: 0.95, life: 0.9, wid: 0.85 }, // じゃました側の踏み込み
  hand: { tint: 0.92, life: 1.0, wid: 0.9 }, // 起き上がりの手つき
};

// 土のすじ (canvas。crowdfx の土ぼこりと同じやわらかい玉)
function smudgeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,0.85)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.4)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createScuffs(scene) {
  // 土の道より濃い茶 (草にも道にも乗る。ART の明るさを壊さない小さい面)
  const COLS = [0xa98a5f, 0x97784f, 0xb5946a].map((h) => new THREE.Color(h));
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: smudgeTexture(), color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false,
    }),
    MAX
  );
  mesh.name = 'crowdScuff';
  mesh.frustumCulled = false;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  scene.add(mesh);

  const ps = [];
  for (let i = 0; i < MAX; i++) {
    ps.push({ x: 0, y: -99, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, w: 0, l: 0, t: 9, max: 1 });
  }
  let next = 0;
  const tint = new THREE.Color(); // mark でのみ使う scratch (毎コマではない)

  // 毎コマ使う scratch (新しい object を作らない)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const n = new THREE.Vector3(), t = new THREE.Vector3(), lat = new THREE.Vector3();

  function hideAll() {
    s3.set(0, 0, 0);
    for (let i = 0; i < MAX; i++) mesh.setMatrixAt(i, m4.compose(v1.set(0, -99, 0), q.identity(), s3));
    mesh.instanceMatrix.needsUpdate = true;
  }
  hideAll();

  // 筋を 1 本 (x, d = 面の真ん中。gy = 地面の高さの関数。dirX/dirD = 筋の向き
  // (世界の横と d)。len/wid = 筋の長さと幅。kind = 出来事ごとの形 (KINDS))。
  // 坂に沿って寝かせるので、つなぎ目の坂でもめりこまない (面の法線を地面の法線と同じにする)
  function mark(x, d, gy, dirX, dirD, len, wid, kind) {
    const K = KINDS[kind] || KINDS.plain;
    const i = next;
    next = (next + 1) % MAX;
    const p = ps[i];
    const e = 0.3;
    const rate = -(gy(d + e) - gy(d - e)) / (2 * e); // 坂の傾き (0..0.28)
    let hx = dirX, hz = -dirD; // 世界の向き (z = -d)
    const hl = Math.hypot(hx, hz) || 1;
    hx /= hl; hz /= hl;
    n.set(0, 1, -rate).normalize(); // 地面の法線 (坂の下の側へ傾く)
    t.set(hx, rate * hz, hz).normalize(); // 筋の向き (地面の面に在る)
    lat.crossVectors(t, n); // lat × t = n (面の表が上を向く)
    m4.makeBasis(lat, t, n);
    q.setFromRotationMatrix(m4);
    p.x = x + n.x * LIFT; p.y = gy(d) + n.y * LIFT; p.z = -d + n.z * LIFT;
    p.qx = q.x; p.qy = q.y; p.qz = q.z; p.qw = q.w;
    p.w = wid * K.wid; p.l = len;
    p.t = 0; p.max = (1.1 + Math.random() * 0.3) * K.life;
    tint.copy(COLS[(Math.random() * COLS.length) | 0]).multiplyScalar(K.tint);
    mesh.setColorAt(i, tint);
    mesh.instanceColor.needsUpdate = true;
  }

  // 寿命: 一瞬で出て (0.07 秒)、最後は縮んで消える (粒ごとの透明度は無いので、
  // 縮んで消える形で「消えていく」見せ方を出す)
  function update(dt) {
    for (let i = 0; i < MAX; i++) {
      const p = ps[i];
      if (p.t >= p.max) {
        mesh.setMatrixAt(i, m4.compose(v1.set(p.x, p.y, p.z), q.identity(), s3.set(0, 0, 0)));
        continue;
      }
      p.t += dt;
      const k = Math.min(1, p.t / p.max);
      const grow = Math.min(1, p.t / 0.07);
      const shrink = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      const sc = grow * shrink;
      q.set(p.qx, p.qy, p.qz, p.qw);
      mesh.setMatrixAt(i, m4.compose(v1.set(p.x, p.y, p.z), q, s3.set(sc * p.w, sc * p.l, 1)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function alive() {
    let a = 0;
    for (const p of ps) if (p.t < p.max) a++;
    return a;
  }

  function reset() {
    for (const p of ps) p.t = p.max;
    hideAll();
  }

  return { mesh, mark, update, alive, reset };
}