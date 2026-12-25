// 村の飾り (A07 二周目・ART): 小さな家と風車・かかし・柵の旗と花輪。
// 家には戸のとなりの窓と煙突の煙 (のぼって消える。update(time) で行列だけ更新)。
// 旗は風にたなびく。静止物は全部 InstancedMesh (RULES 11: 毎コマ新しい物を
// 作らない — 行列は作っておいた物の場所に書き込むだけ)。
import * as THREE from 'three';
import { D_MIN, D_MAX, crossY } from './ground.js';

function scatter(mesh, count, place) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    place(i, p, e, s);
    q.setFromEuler(e);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

// 風車の場所 (五周目: 家の寄せもここから作る)
const WINDMILLS = [[-17, 55], [19, 480], [-18, 950]];

// 風車 1 基 (塔 + 帽子 + 4 枚の羽。羽は向きの Group の中の Spin を回す)
function windmill(scene, gy, x, d, spinners, rate) {
  const y0 = gy(d) + crossY(x, d, rate); // 谷の坂に乗せる (A07 三周目・五周目: うねる)
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.7, 7, 10),
    new THREE.MeshLambertMaterial({ color: 0xefe6d2 }));
  tower.position.set(x, y0 + 3.5, -d);
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(1.35, 1.5, 10),
    new THREE.MeshLambertMaterial({ color: 0x8a5a34 }));
  cap.position.set(x, y0 + 7.6, -d);
  const orient = new THREE.Group(); // トラックの方を向かせる
  orient.position.set(x + (x < 0 ? 1.6 : -1.6), y0 + 7.0, -d);
  orient.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
  const spin = new THREE.Group();
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0xf4f9ff });
  for (let b = 0; b < 4; b++) {
    const holder = new THREE.Group();
    holder.rotation.z = b * Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.2, 0.06), bladeMat);
    blade.position.y = 1.8;
    holder.add(blade);
    spin.add(holder);
  }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0x6a4a2a }));
  spin.add(hub);
  orient.add(spin);
  scene.add(tower, cap, orient);
  spinners.push(spin);
  return { x, y: y0 + 8.3, z: -d };
}

// 十三周目 (A07): 谷の坂 (crossY) の上げ幅を坂の傾きにしたがわせる (ground.js の
// rateFn)。急 = 谷の壁が高く村が坂を登る絵・なだらか = 開けた草原。rate を渡さない
// 時 (点検の素の呼び) は crossY の既定 (真ん中 0.5) なので従来どおり
export function createVillage(scene, gy, rate) {
  const hc = new THREE.Color();
  const cy = (x, d) => crossY(x, d, rate);
  const spinners = [];
  const windSpots = [];

  // --- 小さな家 (ART: 小さな家と風車)。柵の外 (x = ±16..23)。壁・屋根・戸・
  // 煙突・戸のとなりの窓。5 ごとの家は村の寄せ (うしろうしろに 1 軒おまけ)
  // 四周目: 3 ごとの家に 2 軒の寄せ (村の絵)。柵の外 (|x| >= 15) を崩さない
  const houseCount = Math.floor((D_MAX - D_MIN) / 65);
  const hspots = [];
  for (let i = 0; i < houseCount; i++) {
    const d = D_MIN + 30 + i * 65;
    const side = i % 2 ? -1 : 1;
    hspots.push({ d, side, x: side * (16 + (i % 3) * 3.5) });
    if (i % 5 === 4) hspots.push({ d: d + 10, side, x: side * (19 + (i % 2) * 3) });
    // (i % 5 === 4 のおまけ house と重ならないようにずらす)
    if (i % 3 === 2 && i % 5 !== 4) {
      hspots.push({ d: d + 9, side, x: side * (15.5 + (i % 2) * 3) });
      hspots.push({ d: d - 8, side: -side, x: -side * (17 + (i % 3) * 2) });
    }
  }
  // 五周目: 風車のまわりの家の寄せ (各 3 軒)。家がばらばらでなく「村」
  // として読める。x は柵の外 (|x| >= 15.5) に保つ。d は 65 m の家の間隔から
  // ずらす (重ならない)
  for (const [wx, wd] of WINDMILLS) {
    const side = wx < 0 ? -1 : 1;
    for (const [dd, dx] of [[12, 0], [24, -3], [-30, 2]]) {
      const x = side * Math.min(24, Math.max(15.5, Math.abs(wx + dx)));
      hspots.push({ d: wd + dd, side, x });
    }
  }
  const hn = hspots.length;
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 2.6, 3.5),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), hn);
  const roofs = new THREE.InstancedMesh(
    (() => { const g = new THREE.ConeGeometry(3.1, 1.7, 4); g.rotateY(Math.PI / 4); return g; })(),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), hn);
  const doors = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 1.6, 0.9),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), hn);
  const chim = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 1.1, 0.4),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), hn);
  const wins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.55, 0.55),
    new THREE.MeshLambertMaterial({ color: 0x5a7a9a }), hn * 2);
  const WALL = [0xf0e6d2, 0xe8d8b8, 0xd8e0e8, 0xe8c8b0];
  const ROOF = [0xa8683a, 0x8a5a34, 0xb0713a];
  const houseSpots = [];
  scatter(walls, hn, (i, p, e, s) => {
    const h = hspots[i], chy = cy(h.x, h.d);
    p.set(h.x, gy(h.d) + 1.3 + chy, -h.d); e.set(0, 0, 0); s.set(1, 1, 1);
    walls.setColorAt(i, hc.setHex(WALL[i % 4]));
    houseSpots.push({ x: h.x, y: gy(h.d) + 4.3 + chy, z: -h.d });
  });
  scatter(roofs, hn, (i, p, e, s) => {
    const h = hspots[i];
    p.set(h.x, gy(h.d) + 3.45 + cy(h.x, h.d), -h.d); e.set(0, 0, 0); s.set(1, 1, 1);
    roofs.setColorAt(i, hc.setHex(ROOF[i % 3]));
  });
  scatter(doors, hn, (i, p, e, s) => {
    const h = hspots[i];
    p.set(h.x - h.side * 2.02, gy(h.d) + 0.8 + cy(h.x, h.d), -h.d); e.set(0, 0, 0); s.set(1, 1, 1);
    doors.setColorAt(i, hc.setHex(0x6a4a2a));
  });
  scatter(chim, hn, (i, p, e, s) => {
    const h = hspots[i];
    p.set(h.x + h.side * 1.1, gy(h.d) + 3.6 + cy(h.x, h.d), -h.d + 0.9); e.set(0, 0, 0); s.set(1, 1, 1);
    chim.setColorAt(i, hc.setHex(0x9a8a7a));
  });
  scatter(wins, hn * 2, (i, p, e, s) => {
    const h = hspots[i >> 1], k = i % 2 ? 1 : -1;
    p.set(h.x - h.side * 2.02, gy(h.d) + 1.5 + cy(h.x, h.d), -h.d + k * 0.9);
    e.set(0, 0, 0); s.set(1, 1, 1);
  });
  for (const m of [walls, roofs, doors, chim, wins]) { m.frustumCulled = false; scene.add(m); }

  // --- 煙突の煙 (家ごとに 2 個の玉)。のぼって広がり、最後はしぼんで消える
  // (寿命のまわり)。update(time) で行列だけ更新 (毎コマ新しい物を作らない)
  const smoke = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xe8e8e4 }), hn * 2);
  smoke.frustumCulled = false;
  scene.add(smoke);
  const smokes = hspots.map((h, i) => ({
    x: h.x + h.side * 1.1, y: gy(h.d) + 4.2 + cy(h.x, h.d), z: -h.d + 0.9, ph: (i * 0.37) % 1,
  }));
  const sm = new THREE.Matrix4(), sq = new THREE.Quaternion(), se = new THREE.Euler();
  const sp = new THREE.Vector3(), ss = new THREE.Vector3();
  function smokeAt(time) {
    for (let i = 0; i < smokes.length; i++) {
      const c = smokes[i];
      for (let j = 0; j < 2; j++) {
        const ph = (time * 0.22 + c.ph + j * 0.5) % 1;
        sp.set(c.x + ph * 0.9, c.y + ph * 2.4, c.z + ph * 0.3);
        const k = (0.45 + ph * 0.9) * (ph > 0.75 ? (1 - ph) / 0.25 : 1);
        ss.set(k, k * 0.85, k);
        sq.setFromEuler(se.set(0, 0, 0));
        sm.compose(sp, sq, ss);
        smoke.setMatrixAt(i * 2 + j, sm);
      }
    }
    smoke.instanceMatrix.needsUpdate = true;
  }

  // --- 風車 3 基 (羽は回る。ART: 小さな家と風車)
  windSpots.push(
    windmill(scene, gy, WINDMILLS[0][0], WINDMILLS[0][1], spinners, rate),
    windmill(scene, gy, WINDMILLS[1][0], WINDMILLS[1][1], spinners, rate),
    windmill(scene, gy, WINDMILLS[2][0], WINDMILLS[2][1], spinners, rate));

  // --- かかし (ART: 応援する人の代わりの小さな飾り)。柵の外に 80 m ごと
  const scareD = [];
  for (let d = -40; d <= 1560; d += 80) scareD.push(d);
  const scareSpots = [];
  const sParts = [
    [new THREE.CylinderGeometry(0.06, 0.07, 2.2, 6), 0x8a5a34, (p, y0) => p.set(0, y0 + 1.1, 0)],
    [new THREE.CylinderGeometry(0.05, 0.05, 1.5, 5), 0x8a5a34, (p, y0, e) => { e.set(0, 0, Math.PI / 2); p.set(0, y0 + 1.62, 0); }],
    [new THREE.BoxGeometry(0.55, 0.75, 0.3), 0xffffff, (p, y0) => p.set(0, y0 + 1.5, 0)],
    [new THREE.SphereGeometry(0.22, 8, 6), 0xd8b45a, (p, y0) => p.set(0, y0 + 2.15, 0)],
    [new THREE.CylinderGeometry(0.34, 0.34, 0.05, 10), 0xc9a84a, (p, y0) => p.set(0, y0 + 2.32, 0)],
    [new THREE.ConeGeometry(0.24, 0.3, 8), 0xc9a84a, (p, y0) => p.set(0, y0 + 2.45, 0)],
  ];
  const SHIRT = [0x7a5aa0, 0x3a6ea5, 0xa85632, 0x2e7d5a];
  // 七周目 (A07): かかしをゆっくり揺らす (応援する人の代わりの飾り)。
  // 部品のオフセットと回りを覚えておき、update(time) で行列だけ書き直す
  // (毎コマ新しい物を作らない。RULES 11)
  const scareParts = [];
  sParts.forEach(([geo, color, at], pi) => {
    const mesh = new THREE.InstancedMesh(geo,
      new THREE.MeshLambertMaterial({ color: 0xffffff }), scareD.length);
    const offs = [], euls = [];
    scatter(mesh, scareD.length, (i, p, e, s) => {
      const side = i % 2 ? -1 : 1;
      const d = scareD[i];
      at(p, 0, e);
      offs.push(p.clone()); euls.push(e.clone());
      p.x += side * 13.6; p.z += -d; p.y += gy(d) + cy(side * 13.6, d);
      s.set(1, 1, 1);
      if (pi === 2) mesh.setColorAt(i, hc.setHex(SHIRT[i % 4]));
    });
    mesh.frustumCulled = false;
    scene.add(mesh);
    scareParts.push({ mesh, offs, euls });
  });
  const scm = new THREE.Matrix4(), scq = new THREE.Quaternion(), sce = new THREE.Euler();
  const scp = new THREE.Vector3(), scs = new THREE.Vector3(1, 1, 1);
  const sqt = new THREE.Quaternion(), sqp = new THREE.Quaternion();
  const ZAX = new THREE.Vector3(0, 0, 1);
  function scareAt(time) {
    for (let i = 0; i < scareD.length; i++) {
      const side = i % 2 ? -1 : 1;
      const d = scareD[i];
      const a = 0.05 * Math.sin(time * 0.9 + d * 0.31 + side * 1.7);
      sqt.setFromAxisAngle(ZAX, a);
      const ca = Math.cos(a), sa = Math.sin(a);
      const bx = side * 13.6, by = gy(d) + cy(side * 13.6, d), bz = -d;
      for (let pi = 0; pi < scareParts.length; pi++) {
        const o = scareParts[pi].offs[i], eu = scareParts[pi].euls[i];
        scp.set(bx + o.x * ca - o.y * sa, by + o.x * sa + o.y * ca, bz + o.z);
        sqp.copy(sqt).multiply(scq.setFromEuler(eu));
        scm.compose(scp, sqp, scs);
        scareParts[pi].mesh.setMatrixAt(i, scm);
      }
    }
    for (const sp of scareParts) sp.mesh.instanceMatrix.needsUpdate = true;
  }
  scareAt(0);
  for (let i = 0; i < scareD.length; i++) {
    scareSpots.push({ x: (i % 2 ? -1 : 1) * 13.6, y: gy(scareD[i]) + 2.4 + cy(13.6, scareD[i]), z: -scareD[i] });
  }

  // --- 柵の旗と花輪 (ART: 柵のそばに村の旗と、応援する人の代わりの飾り)。
  // 旗は update(time) で風にたなびかせる (杖のまわりの y 回り)
  const flagCount = Math.floor((D_MAX - D_MIN) / 6) * 2;
  const flagData = [];
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.035, 0.035, 1.0, 5),
    new THREE.MeshLambertMaterial({ color: 0x8a5a34 }), flagCount);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(
    new Float32Array([0, 0, 0, 0.6, 0.08, 0, 0, -0.3, 0]), 3));
  tri.computeVertexNormals();
  const pennants = new THREE.InstancedMesh(tri,
    new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), flagCount);
  const FLAG = [0xf2d13e, 0xffffff, 0xe88fb4, 0x7ab0e0];
  const fc = new THREE.Color();
  scatter(poles, flagCount, (i, p, e, s) => {
    const side = i < flagCount / 2 ? -1 : 1;
    const d = D_MIN + 3 + (i % (flagCount / 2)) * 6;
    p.set(side * 12.15, gy(d) + 1.25 + cy(12.15, d), -d); e.set(0, 0, 0); s.set(1, 1, 1);
    flagData.push({ side, d });
  });
  scatter(pennants, flagCount, (i, p, e, s) => {
    const { side, d } = flagData[i];
    p.set(side * 12.15, gy(d) + 1.72 + cy(12.15, d), -d);
    e.set(0, side < 0 ? 0 : Math.PI, 0); // 右の柵は旗を内側へ
    s.set(1, 1, 1);
    pennants.setColorAt(i, fc.setHex(FLAG[i % 4]));
  });
  poles.frustumCulled = pennants.frustumCulled = false;
  scene.add(poles, pennants);
  const fm = new THREE.Matrix4(), fq = new THREE.Quaternion(), fe = new THREE.Euler();
  const fp = new THREE.Vector3(), fs = new THREE.Vector3(1, 1, 1);
  function flagsAt(time) {
    for (let i = 0; i < flagCount; i++) {
      const { side, d } = flagData[i];
      fp.set(side * 12.15, gy(d) + 1.72 + cy(12.15, d), -d);
      fe.set(0, (side < 0 ? 0 : Math.PI) + Math.sin(time * 2.1 + d * 0.55) * 0.32, 0);
      fq.setFromEuler(fe);
      fm.compose(fp, fq, fs);
      pennants.setMatrixAt(i, fm);
    }
    pennants.instanceMatrix.needsUpdate = true;
  }

  const garlandCount = Math.floor((D_MAX - D_MIN) / 18) * 2;
  const garlands = new THREE.InstancedMesh(
    new THREE.TorusGeometry(0.32, 0.06, 6, 14),
    new THREE.MeshLambertMaterial({ color: 0x3f7a2e }), garlandCount);
  scatter(garlands, garlandCount, (i, p, e, s) => {
    const side = i < garlandCount / 2 ? -1 : 1;
    const d = D_MIN + 12 + (i % (garlandCount / 2)) * 18;
    p.set(side * 12.0, gy(d) + 0.62, -d); e.set(0, 0, 0); s.set(1, 1, 1);
  });
  const garFlow = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.055, 6, 4),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), garlandCount * 5);
  const GFLOW = [0xffffff, 0xf2d13e, 0xe88fb4, 0xffffff, 0xf2d13e];
  scatter(garFlow, garlandCount * 5, (i, p, e, s) => {
    const gi = Math.floor(i / 5), a = (i % 5) * 1.256 + 0.4;
    const side = gi < garlandCount / 2 ? -1 : 1;
    const d = D_MIN + 12 + (gi % (garlandCount / 2)) * 18;
    p.set(side * 12.0 + Math.cos(a) * 0.32, gy(d) + 0.62 + Math.sin(a) * 0.32, -d);
    e.set(0, 0, 0); s.set(1, 1, 1);
    garFlow.setColorAt(i, fc.setHex(GFLOW[i % 5]));
  });
  garlands.frustumCulled = garFlow.frustumCulled = false;
  scene.add(garlands, garFlow);

  // --- 七周目 (A07): 坂の帯 (40 mごと) の所、道の真上に祭りの旗の輪。
  // 柱は柵の外 (±12.15。柵の旗の杖 (6 mごと) と重ならない間隔)、
  // 輪は真ん中へ 0.7 沈めて 2.4 m (人の頭とタイヤの上)。旗は update(time) で
  // はためる (柵の旗と同じ回り方)。門 (始めの画面) と違い遊びの中も祭り
  // 九周目 (A07): 輪を坂の帯の**境目** (d = 40 の倍数) に合わせた。色の帯が
  // 切り替わる所に輪がかかり、「坂の急となだららかの切り替え」が祭り饰りでも
  // 読める (前は帯の真ん中 20 + 40k だった)
  const BUN_D0 = 40, BUN_STEP = 40, BUN_NF = 13;
  const bunCount = Math.floor((D_MAX - BUN_D0) / BUN_STEP) + 1;
  const bpoles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.05, 0.07, 3.4, 6),
    new THREE.MeshLambertMaterial({ color: 0x8a5a34 }), bunCount * 2);
  const btri = new THREE.BufferGeometry();
  btri.setAttribute('position', new THREE.BufferAttribute(
    new Float32Array([0, 0, 0, 0.62, 0.1, 0, 0.06, -0.34, 0]), 3));
  btri.computeVertexNormals();
  const bpennants = new THREE.InstancedMesh(btri,
    new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), bunCount * BUN_NF);
  const bunData = [];
  scatter(bpoles, bunCount * 2, (i, p, e, s) => {
    const side = i < bunCount ? -1 : 1;
    const d = BUN_D0 + (i % bunCount) * BUN_STEP;
    p.set(side * 12.15, gy(d) + 1.7 + cy(12.15, d), -d);
    e.set(0, 0, 0); s.set(1, 1, 1);
  });
  scatter(bpennants, bunCount * BUN_NF, (i, p, e, s) => {
    const b = Math.floor(i / BUN_NF), k = i % BUN_NF;
    const d = BUN_D0 + b * BUN_STEP;
    const t = (k + 0.5) / BUN_NF;
    const x = -12.15 + 24.3 * t;
    const y = gy(d) + 3.1 - 0.7 * Math.sin(Math.PI * t) + cy(12.15, d);
    p.set(x, y, -d); e.set(0, 0, 0); s.set(1, 1, 1);
    bunData.push({ x, y, z: -d, ph: d * 0.5 + k * 0.9 });
    bpennants.setColorAt(i, fc.setHex(FLAG[(b + k) % 4]));
  });
  bpoles.frustumCulled = bpennants.frustumCulled = false;
  scene.add(bpoles, bpennants);
  const bm = new THREE.Matrix4(), bq = new THREE.Quaternion(), be = new THREE.Euler();
  const bp = new THREE.Vector3(), bs = new THREE.Vector3(1, 1, 1);
  function buntingAt(time) {
    for (let i = 0; i < bunData.length; i++) {
      const c = bunData[i];
      bp.set(c.x, c.y, c.z);
      bq.setFromEuler(be.set(0, Math.sin(time * 2.2 + c.ph) * 0.35, 0));
      bm.compose(bp, bq, bs);
      bpennants.setMatrixAt(i, bm);
    }
    bpennants.instanceMatrix.needsUpdate = true;
  }
  buntingAt(0);

  // --- 七周目 (A07): 家の戸から柵までの踏み石の道 (村の絵)。家のまわりと
  // 柵の外の土地が坂の上なので、石 1 個ずつ自分の x の谷の坂に載せる
  // (浮いたりめり込んだりしない)。道の真ん中 (遊びの帯) には出さない
  const STONE_N = 5;
  const stones = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.34, 0.38, 0.07, 7),
    new THREE.MeshLambertMaterial({ color: 0xb9ac97 }), hn * STONE_N);
  scatter(stones, hn * STONE_N, (i, p, e, s) => {
    const h = hspots[(i / STONE_N) | 0], k = i % STONE_N;
    const x0 = h.x - h.side * 2.6, x1 = h.side * 12.6;
    const x = x0 + (x1 - x0) * (k / (STONE_N - 1));
    const d = h.d + (k % 2 ? 0.5 : -0.4);
    p.set(x, gy(d) + cy(x, d) + 0.03, -d);
    e.set(0, (i * 0.7) % 3.14, 0); s.set(1, 1, 1);
  });
  stones.frustumCulled = false;
  scene.add(stones);

  // 色を入れた InstancedMesh は GPU へ送る目印 (env.js の花と同じ)
  scene.traverse((o) => { if (o.isInstancedMesh && o.instanceColor) o.instanceColor.needsUpdate = true; });

  smokeAt(0);
  flagsAt(0);

  return {
    // 羽・煙・旗だけ更新 (毎コマ新しい物を作らない)
    update(time) {
      for (let i = 0; i < spinners.length; i++) spinners[i].rotation.z = time * 0.6 + i * 0.7;
      smokeAt(time);
      flagsAt(time);
      buntingAt(time);
      scareAt(time);
    },
    // 点検用 (test/check-scenery.js): 画面上に出る物の場所と mesh
    spots: {
      houses: houseSpots, windmills: windSpots, scarecrows: scareSpots,
      windows: hn * 2, smoke: hn * 2, flags: flagCount, garlands: garlandCount,
      pennants, smokeMesh: smoke,
      // 七周目 (A07): 旗の輪と踏み石とかかしのゆれ
      bunting: bunCount, buntingMesh: bpennants, buntingPoles: bpoles,
      stones: hn * STONE_N, stoneMesh: stones, scareMesh: scareParts[0].mesh,
    },
  };
}