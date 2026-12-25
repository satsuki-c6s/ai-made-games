// 坂の世界 (A07 二周目・ART): 遠くの丘 (手前と奥の 2 段)・雲・急な所の乾いた
// 土と石と枯れ草・なだらかな所の道のそばの花。村の飾り (家・風車・かかし・
// 旗と花輪) は js/village.js。
// 六周目 (A07): 草の束と野の花を env.js から移し、草の束を坂の傾きに連動
// させた (急 = 短い乾いた黄の草・なだらか = 背の高い生い茂る黄緑の草)。地面の
// 色の 3 段と斑は「地面の絵」、草の束は「草の絵」なので、草でも坂の急となだらかが
// 読める。雲は輪ごとに反転させて 6 個の並びのくり返しが読めないようにする。
// 十一周目 (A07): 丘の斜面に木の日 (horizon の村の絵)。道の texture は
// js/roadtex.js (env.js の道が使う)。
// 九周目 (A07): 柵と村の間の空いた草原に**村の畑 (作物の列)** を入れた
// (家の外 |x| >= 27。谷の坂に 1 個ずつ載せる)。なだらかな所の野の花は
// 1 輪ずつでなく**群れ (8 輪の drift)** にして祭り草の絵を読ませ、丘は
// 大きさとつぶし方を人ごとに変えて horizon の単調さを止めた。
// 坂の高さは絵だけに使う (RULES 1)。ここでは slopeAt で「どこに・何色を」決める。
// 坂の急となだらかは、色の 3 段 (なだらか = lush な黄緑・ふつう = 中・急 = 乾いた
// 暖色) と、つなぎ目の地面の折れ (ground.js) で目にする。
// 静止物は全部 InstancedMesh (RULES 11: 毎コマ新しい物を作らない)。
import * as THREE from 'three';
import { RATE, D_MIN, D_MAX, crossY } from './ground.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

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

// なめらかな坂の傾き (0.10..0.28)。高さの表と同じ考え方だが広く (6 m) 混ぜて、
// 色と飾りがバンド状に切れないようにする
export function makeRateFn(slopeAt) {
  return (d) => {
    let s = 0;
    for (const o of [-3, -2, -1, 0, 1, 2, 3]) s += RATE[slopeAt(d + o)];
    return s / 7;
  };
}

// 地面の色: 3 段。なだらか = 草が生い茂る明るい黄緑、ふつう = 中の緑、
// 急 = 乾いた暖色 (黄ばんだ茶)。四周目でもう一段差を強くした (写真では 3 段
// も境目が読めなかった)。七周目: 写真ではまだ帯が読めなかったのでさらに
// 一段差を強くした (なだらかの緑を上げ、急の茶を深くする)。ART の平均の
// 明るさ 130〜190 の内におさめる幅に留める (計算: なだらか ~190・急 ~160)
export function makeSlopeColorFn(slopeAt) {
  const rate = makeRateFn(slopeAt);
  const G = [0.80, 1.20, 0.62], M = [0.98, 1.02, 0.88], S = [1.25, 0.72, 0.30];
  const c = new THREE.Color();
  return (d) => {
    const r = rate(d);
    const t1 = clamp((r - 0.10) / 0.08, 0, 1); // なだらか → ふつう
    const t2 = clamp((r - 0.18) / 0.08, 0, 1); // ふつう → 急
    c.setRGB(
      G[0] + (M[0] - G[0]) * t1 + (S[0] - M[0]) * t2,
      G[1] + (M[1] - G[1]) * t1 + (S[1] - M[1]) * t2,
      G[2] + (M[2] - G[2]) * t1 + (S[2] - M[2]) * t2);
    return c;
  };
}

export function createScenery(scene, slopeAt, gy) {
  const rate = makeRateFn(slopeAt);
  // 十三周目 (A07): 谷の坂 (crossY) の上げ幅を坂の傾きにしたがわせる (ground.js の
  // rateFn)。急 = 谷の壁が高く村が坂を登る絵・なだらか = 開けた草原。坂の急と
  // なだらかが色でなく**形**でも読める (家の並びと地平線の高さで)
  const cy = (x, d) => crossY(x, d, rate);
  const steepAt = (d) => rate(d) > 0.215;
  const gentleAt = (d) => rate(d) < 0.135;
  const rnd = (i, n) => ((i * 37 + 11) % n) / n; // 種つきの代わり (表示は毎回おなじ)
  const hc = new THREE.Color();

  // --- 遠くの丘 (ART: 丸い丘)。手前の段と奥の段。天辺がその所の地面より上
  // 出る高さに並べる (地平線に沈めない)。四周目: 丘を大きくして重ね、遠いほど
  // 空の青に寄せる (霞の遠近。fog は 200 で切れるので色で霞ませる)
  const SKY = new THREE.Color(0x9fd3f2);
  const hillCount = Math.floor((D_MAX - D_MIN) / 34);
  const hills = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 14, 9),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), hillCount);
  const HILL = [0x79b04a, 0x6fa544, 0x84b852, 0x74aa48];
  const hillData = [];
  scatter(hills, hillCount, (i, p, e, s) => {
    const d = D_MIN + 18 + i * 34;
    const side = i % 2 ? -1 : 1;
    // 九周目: 大きさと横の位置を人ごとに (前の 16..37 の 4 種は horizon が
    // 単調だった)。柵と家 (|x| >= 26 まで) には入れない constraint はそのまま
    const x = side * (38 + (i % 6) * 12);
    const r = Math.min(14 + ((i * 7) % 5) * 6, Math.abs(x) - 26);
    // 谷の坂 (crossY) に座らせる (三周目: 丘が地平線に沈まない。五周目: うねる)
    p.set(x, gy(d) + cy(x, d) - r * 0.5, -d);
    // 九周目: つぶし方も 3 種 (丸い丘の輪郭が人ごとに違う)
    e.set(0, 0, 0); s.set(r, r * (0.75 + (i % 3) * 0.08), r);
    hills.setColorAt(i, hc.setHex(HILL[i % 4]).lerp(SKY, clamp(d / 240, 0, 0.45)));
    hillData.push({ x: p.x, y: p.y, z: p.z, sx: s.x, sy: s.y, sz: s.z, d });
  });
  hills.frustumCulled = false;
  scene.add(hills);

  // 十一周目 (A07): 丘の slope に木の日 (ART: 遠くに丸い丘・村)。丘の真ん前
  // (+z 側 = 遊び側) の上半球に 5 個ずつ。色は丘と同じ霞寄せ。1 つの
  // InstancedMesh (draw call +1)。丘は動かないので行列は一度だけ
  const TREE_PER = 5;
  const hillTrees = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.55, 1.3, 5),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), hillCount * TREE_PER);
  const TREEC = new THREE.Color(0x4a7a34);
  scatter(hillTrees, hillCount * TREE_PER, (i, p, e, s) => {
    const h = hillData[Math.floor(i / TREE_PER)];
    const k = i % TREE_PER;
    const a = -0.8 + k * 0.4; // 真ん前 (+z) のまわり -0.8..0.8 ラジアン
    const dy = 0.45 + (k % 3) * 0.2;
    // 単位方向へ直して丘の楕円の面上にのせる (面上 = 点検が測る)
    const len = Math.hypot(Math.sin(a) * 0.75, dy, Math.cos(a) * 0.75 + 0.25);
    const ux = Math.sin(a) * 0.75 / len, uy = dy / len, uz = (Math.cos(a) * 0.75 + 0.25) / len;
    p.set(h.x + ux * h.sx, h.y + uy * h.sy, h.z + uz * h.sz);
    e.set(0, 0, 0);
    const tk = 0.8 + ((i * 7) % 5) * 0.12;
    s.set(tk, tk, tk);
    hillTrees.setColorAt(i, hc.copy(TREEC).lerp(SKY, clamp(h.d / 240, 0, 0.45)));
  });
  hillTrees.frustumCulled = false;
  scene.add(hillTrees);
  const hillCount2 = Math.floor((D_MAX - D_MIN) / 55);
  const hillsFar = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), hillCount2);
  const HILL2 = [0x6f9a58, 0x74a061, 0x6a9455, 0x7aa768];
  scatter(hillsFar, hillCount2, (i, p, e, s) => {
    const d = D_MIN + 40 + i * 55;
    const side = i % 2 ? -1 : 1;
    const x = side * (100 + (i % 4) * 22);
    const r = Math.min(34 + (i % 5) * 10, Math.abs(x) - 80);
    p.set(x, gy(d) + cy(x, d) - r * 0.5, -d);
    e.set(0, 0, 0); s.set(r, r * 0.7, r);
    hillsFar.setColorAt(i, hc.setHex(HILL2[i % 4]).lerp(SKY, 0.55));
  });
  hillsFar.frustumCulled = false;
  scene.add(hillsFar);

  // --- 雲 (ART: 青い空と白い雲)。画面の空の帯 (水平より少し下) に来る高さに。
  // 1 輪 6 個の玉を全部 1 つの InstancedMesh に (静止物なので行列は一度だけ)。
  // 四周目: 光を当てない material (Lambert の影側が灰色の玉に見えた) で purely
  // 白い雲。大きく平たくして 26 m ごとに (四周目の 35 m は空が抜けていた)
  const cloudCount = Math.floor((D_MAX - D_MIN) / 26);
  const PUFFS = [
    [0, 0, 0, 1], [1.6, 0.22, 0.3, 0.82], [-1.5, 0.14, -0.25, 0.74], [0.6, 0.45, 0.15, 0.62],
    [-0.6, 0.3, 0.22, 0.56], [2.6, 0.1, -0.1, 0.5],
  ];
  const puffs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xf8fbff }), cloudCount * 6);
  const cloudSpots = [];
  scatter(puffs, cloudCount * 6, (i, p, e, s) => {
    const ci = Math.floor(i / 6), j = i % 6;
    const d = D_MIN + 30 + ci * 26;
    const k = 2.6 + (ci % 3) * 1.0;
    const o = PUFFS[j];
    const cx = -50 + (ci % 7) * 15 + o[0] * k;
    const cy = gy(d) + 8 + (ci % 4) * 2 + o[1] * k;
    p.set(cx, cy, -d + o[2] * k);
    e.set(0, ci % 2 ? Math.PI : 0, 0); // 六周目: 輪ごとに反転 (並びが読めない)
    s.set(o[3] * k, o[3] * k * 0.5, o[3] * k);
    if (j === 0) cloudSpots.push({ x: cx, y: cy, z: -d });
  });
  puffs.frustumCulled = false;
  scene.add(puffs);

  // --- 急な所: 乾いた土の斑と、土の道のふちの石と枯れ草の束。
  // なだらかな所: 道のそばの花の群れ (坂の急となだらかが目で分かる飾り)
  const steepD = [], gentleD = [];
  for (let d = D_MIN + 2; d < D_MAX; d += 2) {
    if (steepAt(d)) steepD.push(d);
    else if (gentleAt(d)) gentleD.push(d);
  }
  const PATCH_MAX = Math.min(steepD.length, 500);
  const patches = new THREE.InstancedMesh(
    (() => { const g = new THREE.CircleGeometry(1, 10); g.rotateX(-Math.PI / 2); return g; })(),
    new THREE.MeshLambertMaterial({ color: 0xc8a670 }), PATCH_MAX);
  scatter(patches, PATCH_MAX, (i, p, e, s) => {
    const d = steepD[Math.floor(i * steepD.length / PATCH_MAX)];
    const side = i % 2 ? -1 : 1;
    p.set(side * (4 + rnd(i, 7)), gy(d) + 0.015, -d);
    e.set(0, rnd(i, 3) * 3, 0);
    const k = 1.3 + rnd(i, 5) * 2.0;
    s.set(k, 1, k * 0.8);
  });
  patches.frustumCulled = false;
  scene.add(patches);

  const KERB_MAX = Math.min(steepD.length * 2, 900);
  const kerbs = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.15),
    new THREE.MeshLambertMaterial({ color: 0x7d8794, flatShading: true }), KERB_MAX);
  scatter(kerbs, KERB_MAX, (i, p, e, s) => {
    const d = steepD[Math.floor((i >> 1) * steepD.length / Math.max(1, KERB_MAX >> 1))];
    p.set((i % 2 ? 3.55 : -3.55), gy(d) + 0.05, -d);
    e.set(rnd(i, 3), rnd(i, 5) * 3, rnd(i, 7));
    const k = 0.7 + rnd(i, 4) * 0.7;
    s.set(k, k * 0.7, k);
  });
  kerbs.frustumCulled = false;
  scene.add(kerbs);

  const DRY_MAX = Math.min(steepD.length * 2, 700);
  const dry = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.05, 0.34, 4),
    new THREE.MeshLambertMaterial({ color: 0xc9b060 }), DRY_MAX);
  scatter(dry, DRY_MAX, (i, p, e, s) => {
    const d = steepD[Math.floor((i >> 1) * steepD.length / Math.max(1, DRY_MAX >> 1))];
    const side = i % 2 ? -1 : 1;
    p.set(side * (3.4 + rnd(i, 9) * 7), gy(d) + 0.15, -d + rnd(i, 5) * 2);
    e.set(0, rnd(i, 3) * 3, ((i % 5) - 2) * 0.08);
    const k = 0.8 + rnd(i, 4) * 0.8;
    s.set(k, k, k);
  });
  dry.frustumCulled = false;
  scene.add(dry);

  // 九周目: 1 輪ずつでなく 8 輪の群れ (drift)。まばらな点でなく「草の群れ」
  // として読める。置き場 (道のそば・なだらかな所) は従来どおり
  const GFLOW_MAX = Math.min(gentleD.length * 4, 1500);
  const DRIFT = 8;
  const gflow = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.065, 6, 4),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), GFLOW_MAX);
  const GF = [0xffffff, 0xf2d13e, 0xe88fb4];
  scatter(gflow, GFLOW_MAX, (i, p, e, s) => {
    const di = Math.floor(i / DRIFT);
    const d = gentleD[di % gentleD.length];
    const side = di % 2 ? -1 : 1;
    const cx = side * (5.0 + rnd(di, 9) * 2.0);
    const a = rnd(i, 7) * 6.28, rr = rnd(i, 5) * 1.3;
    p.set(cx + Math.cos(a) * rr, gy(d) + 0.08, -d + Math.sin(a) * rr);
    e.set(0, 0, 0); s.set(1, 1, 1);
    gflow.setColorAt(i, hc.setHex(GF[i % 3]));
  });
  gflow.frustumCulled = false;
  scene.add(gflow);

  // --- 四周目: なだらかな所の草の茂み (明るい黄緑の斑)。色の 3 段と並べて
  // 「ここはなだらか」を地面の絵でも読ませる
  const MEAD_MAX = Math.min(gentleD.length, 400);
  const meadows = new THREE.InstancedMesh(
    (() => { const g = new THREE.CircleGeometry(1, 10); g.rotateX(-Math.PI / 2); return g; })(),
    new THREE.MeshLambertMaterial({ color: 0xa9d36e }), MEAD_MAX);
  scatter(meadows, MEAD_MAX, (i, p, e, s) => {
    const d = gentleD[Math.floor(i * gentleD.length / MEAD_MAX)];
    const side = i % 2 ? -1 : 1;
    p.set(side * (4.5 + rnd(i, 7) * 5), gy(d) + 0.012, -d);
    e.set(0, rnd(i, 3) * 3, 0);
    const k = 1.4 + rnd(i, 5) * 2.2;
    s.set(k, 1, k * 0.8);
  });
  meadows.frustumCulled = false;
  scene.add(meadows);

  // --- 四周目: 土の道のふちの小石 (全長)。道の輪郭を絵でも出す
  const PEB_MAX = Math.floor((D_MAX - D_MIN) / 3) * 2;
  const pebbles = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.09),
    new THREE.MeshLambertMaterial({ color: 0x8d97a4, flatShading: true }), PEB_MAX);
  scatter(pebbles, PEB_MAX, (i, p, e, s) => {
    const d = D_MIN + (i >> 1) * 3 + rnd(i, 3);
    const side = i % 2 ? -1 : 1;
    p.set(side * (3.35 + rnd(i, 5) * 0.9), gy(d) + 0.04, -d);
    e.set(rnd(i, 3), rnd(i, 5) * 3, rnd(i, 7));
    const k = 0.7 + rnd(i, 4) * 0.8;
    s.set(k, k * 0.7, k);
  });
  pebbles.frustumCulled = false;
  scene.add(pebbles);

  // --- 五周目: 道の両ふちの花のえだ (白・黄・桃のくり返し)。草と花の祭りらしさを
  // 道の輪郭で読ませる。遊びの帯の中 (|x| < 5) なので crossY = 0、道も人も変らない
  const BORDER_STEP = 0.8;
  const borderCount = Math.floor((D_MAX - D_MIN) / BORDER_STEP) * 2;
  const borders = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.07, 6, 4),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), borderCount);
  const BF = [0xffffff, 0xf2d13e, 0xe88fb4];
  scatter(borders, borderCount, (i, p, e, s) => {
    const half = borderCount / 2;
    const side = i < half ? -1 : 1;
    const k = i % half;
    const d = D_MIN + k * BORDER_STEP + rnd(i, 3) * 0.4;
    p.set(side * (3.7 + rnd(i, 5) * 0.9), gy(d) + 0.08, -d);
    e.set(0, 0, 0);
    const kk = 0.8 + rnd(i, 7) * 0.5;
    s.set(kk, kk, kk);
    borders.setColorAt(i, hc.setHex(BF[(k + (side > 0 ? 1 : 0)) % 3]));
  });
  borders.frustumCulled = false;
  scene.add(borders);

  // --- 六周目 (A07): 草の束と野の花を env.js から移し、草の束を坂の傾きに
  // 連動させた。急 = 背の低い乾いた黄の草・なだらか = 背の高い生い茂る黄緑の草
  // (色の 3 段と斑・枯れ草・茂みと並べて、草の絵でも坂の急となだらかが読める)。
  // 置き場 (x・d) は env.js のときと同じなので、草原の絵は変らない
  const grassCount = Math.floor((D_MAX - D_MIN) / 0.75);
  const grass = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.06, 0.3, 5),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), grassCount);
  const GRASS = new THREE.Color(0x7fb54a), DRYC = new THREE.Color(0xc9b060);
  scatter(grass, grassCount, (i, p, e, s) => {
    const d = D_MIN + i * 0.75 + (i % 7) * 0.09;
    const x = -22 + ((i * 37) % 44) + ((i * 13) % 10) * 0.4;
    const n = clamp((rate(d) - 0.10) / 0.18, 0, 1); // 0 なだらか .. 1 急
    const k = (0.7 + (i % 8) * 0.1) * (1 - 0.4 * n);
    p.set(x, gy(d) + cy(x, d) + 0.15 * k, -d); // 束の底を地面にのせる
    e.set(0, (i % 10) * 0.6, ((i % 5) - 2) * 0.06);
    s.set(k, k, k);
    grass.setColorAt(i, hc.copy(GRASS).lerp(DRYC, 0.85 * n));
  });
  grass.frustumCulled = false;
  scene.add(grass);

  // 野の花 (env.js から移しただけ。置き場は従来どおり: なだらかは道のそばに群れる)
  const flowerColors = [0xffffff, 0xf2d13e, 0xe88fb4];
  const flowers = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.055, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), 1300);
  scatter(flowers, 1300, (i, p, e, s) => {
    const d = D_MIN + i * 1.6 + (i % 5) * 0.5;
    const side = i % 2 ? -1 : 1;
    const x = slopeAt(d) === 0
      ? side * (3.6 + ((i * 29) % 26) * 0.1)
      : -24 + ((i * 53) % 48);
    p.set(x, gy(d) + cy(x, d) + 0.07, -d);
    e.set(0, 0, 0); s.set(1, 1, 1);
    flowers.setColorAt(i, hc.setHex(flowerColors[i % 3]));
  });
  flowers.frustumCulled = false;
  scene.add(flowers);

  // --- 九周目 (A07): 村の畑 (作物の列)。柵と家の間の草原が空しかったので、
  // 家の外 (|x| >= 27。家の軒先 26 を崩さない) に 55 mごとの畑を並べた。
  // 畝は d 沿い (坂の下り方向)、横に 6 畝。作物 1 本ずつ自分の x の谷の坂に
  // 載せる (浮いたりめり込んだりしない)。色は畑ごとに小麦・緑・耕した土・
  // 淡い緑。1 つの InstancedMesh (draw call +1)
  const FIELD_D = 55, FROWS = 6, FCOLS = 8;
  const fieldCount = Math.floor((D_MAX - D_MIN) / FIELD_D);
  const crops = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.1, 0.55, 4),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), fieldCount * FROWS * FCOLS);
  const CROPS = [0xd8b83e, 0x6aa03c, 0x9a7a4a, 0x8ab050];
  scatter(crops, fieldCount * FROWS * FCOLS, (i, p, e, s) => {
    const f = Math.floor(i / (FROWS * FCOLS));
    const r = Math.floor((i % (FROWS * FCOLS)) / FCOLS);
    const c = i % FCOLS;
    const side = f % 2 ? -1 : 1;
    const x = side * (27 + r * 1.9);
    const d = D_MIN + 20 + f * FIELD_D + c * 2.2 + rnd(i, 3) * 0.8;
    const k = 0.8 + rnd(i, 5) * 0.5;
    p.set(x, gy(d) + cy(x, d) + 0.275 * k, -d); // 束の底を地面にのせる
    e.set(0, rnd(i, 7) * 3, 0);
    s.set(k, k, k);
    crops.setColorAt(i, hc.setHex(CROPS[f % 4]));
  });
  crops.frustumCulled = false;
  scene.add(crops);

  // --- 十三周目 (A07): 急な所の谷の壁に**石の畑境界 (テラス)**。段ごとに
  // 石を 5 個並べ、1 個ずつ自分の x の谷の坂に載せる (浮いたりめり込んだり
  // しない)。急な所の横の土地が「耕された坂」読め、坂の急が形で読める。
  // 1 つの InstancedMesh (draw call +1)。柵の外 (|x| >= 14.5) にだけ
  const TER_STEP = 10, TER_N = 5;
  const terD = [];
  for (let i = 0; i + 4 < steepD.length; i += 5) terD.push(steepD[i]);
  const terraces = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.9, 0.5, 0.42),
    new THREE.MeshLambertMaterial({ color: 0x8d97a4, flatShading: true }),
    terD.length * 2 * TER_N);
  scatter(terraces, terD.length * 2 * TER_N, (i, p, e, s) => {
    const t = Math.floor(i / (2 * TER_N));
    const side = (i >> 1) % 2 ? -1 : 1;
    const k = i % TER_N;
    const d = terD[t];
    const x = side * (14.5 + k * 1.1);
    p.set(x, gy(d) + cy(x, d) + 0.2, -d); // 半分の高さだけ沈めて地面にのせる
    e.set(0, rnd(i, 3) * 0.5 - 0.25, 0);
    s.set(1, 1, 1);
  });
  terraces.frustumCulled = false;
  scene.add(terraces);

  // 色を入れた InstancedMesh は GPU へ送る目印 (env.js の花と同じ)
  scene.traverse((o) => { if (o.isInstancedMesh && o.instanceColor) o.instanceColor.needsUpdate = true; });

  return {
    update() {}, // 回る物はこの file に無い (村の飾りは village.js)
    // 点検用 (test/check-scenery.js): 画面上に出る物の場所
    spots: {
      hills, hillsFar, hillTrees, clouds: cloudSpots, puffs,
      patches: PATCH_MAX, kerbs: KERB_MAX, gflow: GFLOW_MAX, dry: DRY_MAX,
      meadows: MEAD_MAX, pebbles: PEB_MAX, borders: borderCount,
      grass, flowers, gflowMesh: gflow,
      crops: fieldCount * FROWS * FCOLS, cropMesh: crops,
      terraces: terD.length * 2 * TER_N, terraceMesh: terraces,
    },
  };
}