// 庭(床・柵・配管・遠くの工場と雲・空)。ART のとおり。毎コマ新しい物を作らない。
// 遊びの邪魔になる物は庭の外(柵より外)にだけ置く。
import * as THREE from 'three';
import { mergeGeoms } from './geom.js';
import { buildGround } from './ground.js';   // 床の模様と床 (A05 2 周目)

function buildFence(scene) {
  const steel = new THREE.MeshLambertMaterial({ color: 0x3b434e });
  // 支柱
  const postGeo = new THREE.BoxGeometry(0.14, 1.2, 0.14);
  const spots = [];
  for (let t = -31; t <= 31; t += 3.1) {
    spots.push([t, -31], [t, 31], [-31, t], [31, t]);
  }
  const posts = new THREE.InstancedMesh(postGeo, steel, spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([x, z], i) => {
    m.makeTranslation(x, 0.6, z);
    posts.setMatrixAt(i, m);
  });
  posts.castShadow = true;
  scene.add(posts);
  // 横の棒 (A14: 8 個の Mesh を InstancedMesh 1 個にした)。
  const railGeo = new THREE.BoxGeometry(62.3, 0.09, 0.09);
  const rails = new THREE.InstancedMesh(railGeo, steel, 8);
  const rm = new THREE.Matrix4();
  const rq = new THREE.Quaternion();
  const rpos = new THREE.Vector3();
  const rscl = new THREE.Vector3(1, 1, 1);
  const YAX = new THREE.Vector3(0, 1, 0);
  let ri = 0;
  for (const [x, z, rot] of [[0, -31, 0], [0, 31, 0], [-31, 0, Math.PI / 2], [31, 0, Math.PI / 2]]) {
    for (const y of [0.5, 1.0]) {
      rpos.set(x, y, z);
      rq.setFromAxisAngle(YAX, rot);
      rm.compose(rpos, rq, rscl);
      rails.setMatrixAt(ri++, rm);
    }
  }
  scene.add(rails);
}

// 配管: 柵の外側を 4 方面に 2 段はわす(庭の中に置かない)。
function buildPipes(scene) {
  const R = 32.3;
  const runs = [
    { axis: 'x', z: -R }, { axis: 'x', z: R }, { axis: 'z', x: -R }, { axis: 'z', x: R },
  ];
  const parts = []; // { x, y, z, axis, len, r }
  for (const run of runs) {
    for (const [y, r] of [[0.5, 0.17], [0.95, 0.12]]) {
      parts.push({ ...run, y, len: 2 * R + 0.5, r });
      for (let t = -R + 4; t <= R - 3; t += 8) {
        const at = { ...run, y };
        if (run.axis === 'x') at.x = t; else at.z = t;
        parts.push({ ...at, len: 0.24, r: r * 1.6 }); // フランジ
        if (y < 0.7) parts.push({ ...at, y: y / 2, len: y, r: 0.06, leg: true }); // 足
      }
    }
  }
  for (const [x, z] of [[-R, -R], [R, -R], [-R, R], [R, R]]) {
    parts.push({ x, z, y: 0.72, len: 1.05, r: 0.15 }); // 角の立ち管
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const col = new THREE.Color();
  const gray = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const dark = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const pipeParts = parts.filter((o) => !o.leg);
  const legParts = parts.filter((o) => o.leg);
  const pipes = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), gray, pipeParts.length);
  const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), dark, legParts.length);
  const put = (im, i, o) => {
    if (o.axis === 'x') e.set(0, 0, Math.PI / 2);
    else if (o.axis === 'z') e.set(Math.PI / 2, 0, 0);
    else e.set(0, 0, 0);
    q.setFromEuler(e);
    p.set(o.x ?? 0, o.y, o.z ?? 0);
    s.set(o.r, o.len, o.r);
    m.compose(p, q, s);
    im.setMatrixAt(i, m);
  };
  pipeParts.forEach((o, i) => {
    put(pipes, i, o);
    // 色のゆらぎ: 明るい灰色を中心に、少しさび色と暗い鋼を混ぜる。
    const h = (i * 2654435761) >>> 0;
    if (h % 7 === 2) col.setHex(0x9a5a38);
    else if (h % 5 === 3) col.setHex(0x8d949c);
    else col.setHex(0xb9bdbf);
    pipes.setColorAt(i, col);
  });
  legParts.forEach((o, i) => {
    put(legs, i, { ...o, r: 0.12 });
    legs.setColorAt(i, col.setHex(0x3b434e));
  });
  pipes.castShadow = true;
  legs.castShadow = true;
  scene.add(pipes, legs);
  // 弁のハンドホイール: 柵の外、上の管の上に (InstancedMesh 1 個。+1 draw call)。
  const wheelGeo = new THREE.TorusGeometry(0.3, 0.07, 6, 12);
  const wheels = new THREE.InstancedMesh(
    wheelGeo, new THREE.MeshLambertMaterial({ color: 0xa03a24 }), runs.length * 4);
  const wq = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  let wi = 0;
  for (const run of runs) {
    for (const t of [-24, -8, 8, 24]) {
      const x = run.axis === 'x' ? t : run.x;
      const z = run.axis === 'x' ? run.z : t;
      m.compose(p.set(x, 1.32, z), wq, s.set(1, 1, 1));
      wheels.setMatrixAt(wi++, m);
    }
  }
  scene.add(wheels);
}

// 資材の山: 柵の外(4 隅)に木箱と管の束。庭の外なので遊びの邪魔にならない (A05 2 周目)。
// InstancedMesh 2 個 (+2 draw call)。
function buildPiles(scene) {
  const corners = [[-36, -36], [36, -36], [-36, 36], [36, 36]];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  const col = new THREE.Color();
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const crateGeo = new THREE.BoxGeometry(1.1, 0.9, 1.1);
  const crates = new THREE.InstancedMesh(crateGeo, mat, corners.length * 3);
  const pipeGeo = new THREE.CylinderGeometry(0.32, 0.32, 2.6, 8);
  const bundles = new THREE.InstancedMesh(pipeGeo, mat, corners.length * 2);
  let ci = 0, bi = 0;
  corners.forEach(([cx, cz], k) => {
    // 箱: 2 段積み + 1 つずらし。色はさび赤と灰色と木の間のゆらぎ。
    const stack = [[0, 0.45, 0], [0.15, 1.35, -0.1], [-1.3, 0.45, 0.9]];
    stack.forEach(([dx, dy, dz], i) => {
      e.set(0, (k + i) * 0.4, 0);
      q.setFromEuler(e);
      p.set(cx + dx, dy, cz + dz);
      m.compose(p, q, s);
      crates.setMatrixAt(ci, m);
      col.setHex([0x8a3f2a, 0x8d949c, 0x9a8a6a][(k + i) % 3]);
      crates.setColorAt(ci, col);
      ci++;
    });
    // 管の束: 横に 2 本ずつ。
    for (let i = 0; i < 2; i++) {
      e.set(0, 0, Math.PI / 2);
      q.setFromEuler(e);
      p.set(cx + 1.6, 0.32 + i * 0.62, cz - 0.4 + i * 0.66);
      m.compose(p, q, s);
      bundles.setMatrixAt(bi, m);
      col.setHex(i ? 0xb9bdbf : 0x9a5a38);
      bundles.setColorAt(bi, col);
      bi++;
    }
  });
  crates.castShadow = true;
  bundles.castShadow = true;
  scene.add(crates, bundles);
}

// 煙突の位置 (buildBackdrop と同じ所)。A13 の煙もここから升つ。
const CHIMNEYS = [[-14, -50, 22], [22, -55, 26], [44, -48, 18]];
const SMOKE_PER = 7;         // 1 本の煙突の かたまり 数

// 空の dome: 天頂が濃い青 → 地平が霞んだ白 (A05 2 周目)。fog は掛けない。
function buildSky(scene) {
  const c = document.createElement('canvas');
  c.width = 2; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#6fa3d2');      // A05 5 周目: 天頂をもう一段深く (よく晴れた昼)
  gr.addColorStop(0.5, '#9fc9e6');    // ART「空は明るい青」
  gr.addColorStop(0.82, '#c9dbe6');
  gr.addColorStop(1, '#dde5e4');
  g.fillStyle = gr;
  g.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(220, 24, 12),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
  scene.add(dome);
  return dome;
}

// 遠くの工場と空の雲。建物は material ごとに combine して draw call を減らす (A05 2 周目)。
function buildBackdrop(scene) {
  // A05 6 周目: 壁を一段明るく (ART「遠くに明るい色の工場の壁」)。
  const wall = new THREE.MeshLambertMaterial({ color: 0xe3ddce });
  const wall2 = new THREE.MeshLambertMaterial({ color: 0xd9e0e4 });
  const chim = new THREE.MeshLambertMaterial({ color: 0xc9c2b4 });
  const defs = [
    [wall, -20, 6, -48, 26, 12, 10], [wall2, 12, 8, -52, 30, 16, 12],
    [wall, 40, 5, -40, 16, 10, 14], [wall2, -45, 7, -30, 12, 14, 20],
    [wall, 48, 6, 10, 12, 12, 24], [wall2, -48, 5, 25, 14, 10, 16],
  ];
  const byMat = [[wall, []], [wall2, []]];
  for (const [mat, x, y, z, w, h, d] of defs) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    (mat === wall ? byMat[0] : byMat[1])[1].push({ g });
    // A05 4 周目: 屋上の小さな機械室 (同じ material なので combine。draw call は増えない)。
    const roof = new THREE.BoxGeometry(w * 0.34, 1.6, d * 0.34);
    roof.translate(x + w * 0.18, y + h / 2 + 0.8, z - d * 0.12);
    (mat === wall ? byMat[0] : byMat[1])[1].push({ g: roof });
    // A05 5 周目: 屋上のふち (パラペット)。建物が「箱」でなく「工場」に見える。
    const cap = new THREE.BoxGeometry(w + 0.5, 0.5, d + 0.5);
    cap.translate(x, y + h / 2 + 0.25, z);
    (mat === wall ? byMat[0] : byMat[1])[1].push({ g: cap });
  }
  for (const [mat, list] of byMat) scene.add(new THREE.Mesh(mergeGeoms(list), mat));
  // 窓(庭に面す側の壁に、暗い青灰色の小さい窓を並べる。InstancedMesh 1 個)。
  const winGeo = new THREE.BoxGeometry(1.7, 1.3, 0.25);
  const winMat = new THREE.MeshLambertMaterial({ color: 0x5a6b78 });
  const wins = [];
  for (const [, x, y, z, w, h, d] of defs) {
    const faceZ = z < 0 ? z + d / 2 + 0.1 : z - d / 2 - 0.1;
    const nx = Math.max(2, Math.floor(w / 4));
    const ny = Math.max(1, Math.floor(h / 4));
    for (let a = 0; a < nx; a++) {
      for (let b = 0; b < ny; b++) {
        wins.push([x - w / 2 + (a + 0.5) * (w / nx), 1.5 + b * 3.4, faceZ]);
      }
    }
  }
  const winIM = new THREE.InstancedMesh(winGeo, winMat, wins.length);
  const m = new THREE.Matrix4();
  wins.forEach(([x, y, z], i) => {
    m.makeTranslation(x, y, z);
    winIM.setMatrixAt(i, m);
  });
  scene.add(winIM);
  // 煙突 3 本(1 つの mesh に combine)と貯水タンク。
  const chimGeos = CHIMNEYS.map(([x, z, h]) => {
    const g = new THREE.CylinderGeometry(1.6, 2.2, h, 10);
    g.translate(x, h / 2, z);
    return { g };
  });
  // A05 6 周目: シロ 2 本 (煙突と同じ mesh に combine。draw call は増えない)。
  for (const [x, z, h] of [[-40, -50, 16], [-34, -58, 13]]) {
    const g = new THREE.CylinderGeometry(2.2, 2.2, h, 12);
    g.translate(x, h / 2, z);
    chimGeos.push({ g });
  }
  scene.add(new THREE.Mesh(mergeGeoms(chimGeos), chim));
  // 煙突のしま: 各 2 本の赤い帯 (1 つの mesh に combine。+1 draw call)。
  const bandGeos = [];
  for (const [x, z, h] of CHIMNEYS) {
    for (const fy of [0.7, 0.85]) {
      const r = 2.2 + (1.6 - 2.2) * fy + 0.12;
      const bg = new THREE.CylinderGeometry(r, r, 1.1, 10);
      bg.translate(x, h * fy, z);
      bandGeos.push({ g: bg });
    }
  }
  scene.add(new THREE.Mesh(mergeGeoms(bandGeos), new THREE.MeshLambertMaterial({ color: 0xb8452c })));
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 8, 12), wall2);
  tank.position.set(-33, 4, -42);
  scene.add(tank);
  // 雲(白いぶどうパン)。始めの画面のカメラ(地平より上 9 度まで)に見える高さに
  // 下げ、全部を 1 つの mesh に combine した (A05 2 周目: 24 mesh → 1)。
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf4f8fb, fog: false });
  const puffs = [];
  for (const [x, y, z, s] of [
    [-30, 20, -95, 6], [10, 24, -110, 8], [40, 18, -90, 5], [-8, 22, -100, 7],
    [35, 25, -120, 6], [-50, 19, -80, 7], [25, 27, -70, 5], [-25, 23, -130, 6],
    // A05 4 周目: 3 個増やして晴れた昼の空にする (combine なので draw call は増えない)。
    [60, 21, -105, 6], [-62, 24, -115, 7], [0, 19, -85, 4],
    // A05 5 周目: 2 個増やして高い所にも房を (始めの画面の frustum の内)。
    [48, 26, -125, 5], [-45, 29, -120, 5],
  ]) {
    // 房を 4 つ (天辺の房でふくらみを作る。A05 5 周目)。
    for (const [dx, dy, ds] of [[0, 0, 1], [1.2, 0.2, 0.7], [-1.1, 0.1, 0.75], [0.3, 0.55, 0.6]]) {
      const g = new THREE.SphereGeometry(s * ds, 10, 8);
      g.scale(1, 0.5, 1);
      g.translate(x + dx * s, y + dy * s, z);
      puffs.push({ g });
    }
  }
  scene.add(new THREE.Mesh(mergeGeoms(puffs), cloudMat));
  return cloudMat;   // A13 5 周目: 4 分後に 雲も 少し暖める為
}

// 煙突の煙 (A13): 灰色のかたまりが升って広がり消えるを繰り返す。
function buildSmoke(scene) {
  const im = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }),
    CHIMNEYS.length * SMOKE_PER
  );
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const c = new THREE.Color(0xe8ecee);
  for (let i = 0; i < CHIMNEYS.length * SMOKE_PER; i++) im.setColorAt(i, c);
  im.frustumCulled = false;
  scene.add(im);
  return im;
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const sm = new THREE.Matrix4();
const sq = new THREE.Quaternion();
const sp = new THREE.Vector3();
const ss = new THREE.Vector3();
const scol = new THREE.Color();
const SMOKE_LIGHT = new THREE.Color(0xe8ecee);   // 前の空と同じうすい灰
const SMOKE_DARK = new THREE.Color(0x8a8177);    // 4 分後の濃い灰
const DOME_WHITE = new THREE.Color(0xffffff);    // dome の map を掛ける色の素
const DOME_WARM = new THREE.Color(0xd9b489);     // 4 分後の暖色 (A13)

export function buildScenery(scene) {
  const dome = buildSky(scene);
  buildGround(scene);
  buildFence(scene);
  buildPipes(scene);
  buildPiles(scene);
  const clouds = buildBackdrop(scene);
  const smoke = buildSmoke(scene);
  scene.background = new THREE.Color(0x9fc9e6);   // 明るい青の空 (ART)。dome が隠す。
  // 遠く(工場と庭の外の床)だけ霞ませる。庭の中(60 以内)は fog に入らない。
  scene.fog = new THREE.Fog(0xcfd8da, 100, 240);
  return {
    scene, smoke, dome, clouds,
    skyBase: new THREE.Color(0x9fc9e6),
    skyLate: new THREE.Color(0xd9b489),          // 4 分後のかすかな暖色
    fogBase: new THREE.Color(0xcfd8da),
    fogLate: new THREE.Color(0xd8c8b0),          // 4 分後の 霞 (遠くの工場が 暖かる)
    cloudBase: new THREE.Color(0xf4f8fb),
    cloudLate: new THREE.Color(0xf2e0c8),        // 4 分後の 雲
  };
}

// sim.time と now だけで描く (計算しない)。4 分 (240 秒) を過ぎたら
// 空の色と工場の煙が 15 秒がけて 少しずつ 変わる (A13)。
export function syncScenery(sc, sim, now) {
  const p = Math.min(1, Math.max(0, (sim.time - 240) / 15));
  sc.scene.background.copy(sc.skyBase).lerp(sc.skyLate, p * 0.55);
  // 空の dome も同じ暖色へ (A05 2 周目: background は dome が隠すので色を掛ける)。
  // 5 周目: 一段 濃く (0.55 → 0.72)。霞と 雲も 同じ 暖色へ (工場の 煙と 揃う)。
  sc.dome.material.color.copy(DOME_WHITE).lerp(DOME_WARM, p * 0.72);
  sc.scene.fog.color.copy(sc.fogBase).lerp(sc.fogLate, p * 0.5);
  sc.clouds.color.copy(sc.cloudBase).lerp(sc.cloudLate, p * 0.45);

  // 煙: かたまりごとに升って (loop) 広がり、しぼむ。4 分後は 濃く・大きい・横へ。
  sq.identity();
  const sizeMul = 0.6 + 0.7 * p;
  let i = 0;
  // A14 5 周目: 索引ループ (前は分解で毎コマ新品の配列を作っていた)。
  for (let ci = 0; ci < CHIMNEYS.length; ci++) {
    const cx = CHIMNEYS[ci][0], cz = CHIMNEYS[ci][1], ch = CHIMNEYS[ci][2];
    for (let k = 0; k < SMOKE_PER; k++) {
      const age = (now * 0.06 + k / SMOKE_PER + cx * 0.013 + 1) % 1;
      const shape = Math.min(1, age * 4) * (age > 0.75 ? (1 - age) / 0.25 : 1);
      const s = (0.8 + age * 2.4) * sizeMul * shape;
      sp.set(cx + age * 5 + Math.sin(age * 5 + k * 1.7) * 0.5, ch + age * 13, cz);
      ss.set(s, s, s);
      sm.compose(sp, sq, ss);
      sc.smoke.setMatrixAt(i, sm);
      scol.copy(SMOKE_LIGHT).lerp(SMOKE_DARK, p);
      sc.smoke.setColorAt(i, scol);
      i++;
    }
  }
  sc.smoke.instanceMatrix.needsUpdate = true;
  if (sc.smoke.instanceColor) sc.smoke.instanceColor.needsUpdate = true;
}