// 転がりの轍 (A02 十三周目): タイヤが転がって地面に残す迹。すじ (streak.js) は
// 「進む先の道」で、轍は「通り過ぎた道」。出し間隔を時間の固定 (STEP) にしたので
// 轍の間隔 = 速さ × STEP (速さが読める)、轍の曲がりは向き a の戻りに従う
// (どこへ曲がったか読める)。遠くから読めるのは地面の迹 (round 132 の教訓)。
// 坂に沿って寝かせるデカール (InstancedMesh 1 つ。draw call +1)。
// 毎コマ新しい物を作らない (RULES 11)。sim の数と決まりには触らない。絵だけ。
import * as THREE from 'three';

const MAX = 48;     // プール。寿命 0.9 秒 ÷ 間隔 0.05 秒 ≒ 18 個生きます。追いつく
const LIFT = 0.02;  // 地面の法線に沿った持ち上げ (めりこまないぶん)
const STEP = 0.05;  // 出し間隔 (秒)。間隔 = 速さ × STEP (60 fps なら 3 コマごと)
const LIFE = 0.9;   // 寿命 (秒)
const BACK = 0.5;   // タイヤの中心から接地面までの距離 (半径 0.6 の内側)
const WID = 0.55;   // 轍の幅 (進む向きに垂直 = 踏み板の幅)
const LEN = 0.18;   // 轍の長さ (進む向き)

// 踏み板の轍 (canvas: 縦に引き伸ばしたやわらかい玉。土のすじより濃い)
function treadTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createTireTrail(scene, gy) {
  // 土の道より濃い茶 (踏み板で噛み起こした土。草にも道にも乗る小さい面)
  const COLS = [0x6b563e, 0x7a6248, 0x5f4c37].map((h) => new THREE.Color(h));
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: treadTexture(), color: 0xffffff, transparent: true, opacity: 0.55,
      depthWrite: false,
    }),
    MAX
  );
  mesh.name = 'tireTread';
  mesh.frustumCulled = false;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  scene.add(mesh);

  const ps = [];
  for (let i = 0; i < MAX; i++) {
    ps.push({ x: 0, y: -99, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, t: 9, max: 1 });
  }
  let next = 0, acc = 0;

  // 毎コマ使う scratch (新しい object を作らない)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const nrm = new THREE.Vector3(), tan = new THREE.Vector3(), lat = new THREE.Vector3();

  function hideAll() {
    s3.set(0, 0, 0);
    for (let i = 0; i < MAX; i++) mesh.setMatrixAt(i, m4.compose(v1.set(0, -99, 0), q.identity(), s3));
    mesh.instanceMatrix.needsUpdate = true;
  }
  hideAll();

  // 轍を 1 個 (x, d, a = 出したときの tire の場所と向き)。縦軸は進む向きに垂直
  // (踏み板の幅)。坂に沿って寝かせるので、つなぎ目の坂でもめりこまない
  function mark(x, d, a) {
    const i = next;
    next = (next + 1) % MAX;
    const p = ps[i];
    const e = 0.3;
    const rate = -(gy(d + e) - gy(d - e)) / (2 * e); // 坂の傾き (0..0.28)
    // 横の向き (水平面の進む向きに垂直): 世界 (cos a, 0, sin a)
    const hx = Math.cos(a), hz = Math.sin(a);
    nrm.set(0, 1, -rate).normalize(); // 地面の法線 (坂の下の側へ傾く)
    tan.set(hx, rate * hz, hz).normalize(); // 縦軸 (地面の面に在る)
    lat.crossVectors(tan, nrm); // = 進む向き (面の表が上を向く)
    m4.makeBasis(lat, tan, nrm);
    q.setFromRotationMatrix(m4);
    p.x = x + nrm.x * LIFT; p.y = gy(d) + nrm.y * LIFT; p.z = -d + nrm.z * LIFT;
    p.qx = q.x; p.qy = q.y; p.qz = q.z; p.qw = q.w;
    p.t = 0; p.max = LIFE;
    mesh.setColorAt(i, COLS[(i * 7 + 3) % 3]); // 粒ごとに違う土 (slot の式で乱数ではない)
    mesh.instanceColor.needsUpdate = true;
  }

  // t = S.tire。地面で転がっている間だけ、時間の固定の間隔で出す
  function update(t, dt) {
    if (t.v > 1.5 && t.hop <= 0) {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        mark(t.x - Math.sin(t.a) * BACK, t.d - Math.cos(t.a) * BACK, t.a);
      }
    } else acc = 0;
    // 寿命: 一瞬で出て (0.06 秒)、最後は縮んで消える (粒ごとの透明度は無いので、
    // 縮んで消える形で「消えていく」見せ方を出す。scuff.js と同じ考え方)
    for (let i = 0; i < MAX; i++) {
      const p = ps[i];
      if (p.t >= p.max) {
        mesh.setMatrixAt(i, m4.compose(v1.set(p.x, p.y, p.z), q.identity(), s3.set(0, 0, 0)));
        continue;
      }
      p.t += dt;
      const k = Math.min(1, p.t / p.max);
      const grow = Math.min(1, p.t / 0.06);
      const shrink = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
      const sc = grow * shrink;
      q.set(p.qx, p.qy, p.qz, p.qw);
      mesh.setMatrixAt(i, m4.compose(v1.set(p.x, p.y, p.z), q, s3.set(sc * WID, sc * LEN, 1)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function reset() {
    for (const p of ps) p.t = p.max;
    acc = 0;
    hideAll();
  }

  return { mesh, update, reset };
}