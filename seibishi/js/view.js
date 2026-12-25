// three.js の描き物だけ。遊びの計算は js/sim.js。毎コマ新しい物を作らない。
import * as THREE from 'three';
import { buildScenery, syncScenery } from './view/scenery.js';
import { buildPlayer, syncPlayer } from './view/player.js';
import { buildTools, syncTools } from './view/tools.js';
import { buildTools2, syncTools2 } from './view/tools2.js';
import { buildEnemies, syncEnemies } from './view/enemies.js';
import { buildHorde, syncHorde } from './view/horde.js';
import { buildBosses, syncBosses } from './view/bosses.js';
import { buildBossFx, syncBossFx } from './view/bossfx.js';
import { buildFx, syncFx } from './view/fx.js';
import { buildLevelFx, syncLevelFx } from './view/level.js';
import { buildScrewTrail, syncScrewTrail } from './view/screwtrail.js';
import { mergeGeoms, tf } from './view/geom.js';

const MAX_SCREWS = 400;   // 地面 300 + 飛ぶ物
const MAX_BOXES = 4;
const MAX_SHOTS = 24;     // 飛ぶねじの同時数(5 段でも 0.9 秒で消えるので十分)

// 使い回しの一時変数 (A14: 毎コマ新品を作らない。sync と putScrew で共用)。
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const qs = new THREE.Quaternion();
const eul = new THREE.Euler();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();
const YAX = new THREE.Vector3(0, 1, 0);
const ZAX = new THREE.Vector3(0, 0, 1);
const AX = new THREE.Vector3();
const ms = new THREE.Matrix4();

// 飛ぶねじ (ART「金色の太いねじ(濃い茶のふち)が回りながら飛ぶ」)。
// 軸 +z・頭が z 0・ききが +z 側。金色の部分と濃い茶のふち+ねじ山を 1 個ずつ combine。
// A06 2 周目: 本体とふちを太くし、進路の後ろに金色のすそ(-flight trail)を足した。
// A06 3 周目: すそをしっぽの形に(先太・後細の先細り)、ねじ山 3 本目、段ごとに回る速さ。
// すそは段が上がるほど長い。ふち(濃い茶)を芯(金色)より太くして上から重ねる。

// しっぽの形(単位): 先(x=0)で幅 1・後(x=1)で細る床に伏せた 2 面的。
// MeshBasicMaterial なので法線は問わないが、計算はしておいておく。
function taperGeo() {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array([
    0, 0, -0.5,   0, 0, 0.5,   1, 0, -0.07,
    0, 0, 0.5,    1, 0, 0.07,  1, 0, -0.07,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

export function buildShots(scene) {
  const head = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 6);
  head.rotateX(Math.PI / 2);                       // 軸を +z へ
  const shaft = new THREE.ConeGeometry(0.1, 0.5, 8);
  shaft.rotateX(Math.PI / 2);                      // きき +z へ
  const shaftRim = new THREE.ConeGeometry(0.18, 0.5, 8);
  shaftRim.rotateX(Math.PI / 2);
  const gold = mergeGeoms([
    { g: head, m: tf(0, 0, 0.06) },                // 頭(六角)
    { g: shaft, m: tf(0, 0, 0.37) },               // 軸(底 z 0.12・きき z 0.62)
  ]);
  const dark = mergeGeoms([
    { g: new THREE.CylinderGeometry(0.27, 0.27, 0.2, 6).rotateX(Math.PI / 2), m: tf(0, 0, 0.02) },
    { g: shaftRim, m: tf(0, 0, 0.37) },            // 軸のふち(金色より大きい)
    { g: new THREE.TorusGeometry(0.13, 0.036, 6, 12), m: tf(0, 0, 0.24) },   // ねじ山 3 本
    { g: new THREE.TorusGeometry(0.13, 0.036, 6, 12), m: tf(0, 0, 0.38) },
    { g: new THREE.TorusGeometry(0.125, 0.034, 6, 12), m: tf(0, 0, 0.52) },  // A06 3 周目: 3 本目
    // A06 5 周目: 頭の面に濃い茶の十字の溝(ねじの頭として上から読める。軸のまわりに回る)。
    // A06 6 周目: 溝を太く (0.055 → 0.075)・長く (0.26 → 0.30) して十字をはっきり。
    { g: new THREE.BoxGeometry(0.3, 0.075, 0.02), m: tf(0, 0, 0.125) },
    { g: new THREE.BoxGeometry(0.075, 0.3, 0.02), m: tf(0, 0, 0.125) },
    // A06 6 周目: 金の頭のまわりの濃い輪(頭の境いに濃い茶の円。上からでも輪郭が読める)。
    { g: new THREE.TorusGeometry(0.17, 0.026, 6, 14), m: tf(0, 0, 0.125) },
  ]);
  const goldIM = new THREE.InstancedMesh(
    gold, new THREE.MeshLambertMaterial({ color: 0xffc21a, emissive: 0x2a1c00 }), MAX_SHOTS);
  const darkIM = new THREE.InstancedMesh(
    dark, new THREE.MeshLambertMaterial({ color: 0x4a2f08 }), MAX_SHOTS);
  // 進路のすそ: 金色の芯に濃い茶のふち(ART「金色には濃いふち」)。
  // A06 3 周目: 一様な帯でしっぽの形に(先太・後細)。DoubleSide で上から必ず見える。
  const tGeo = taperGeo();
  const trailCore = new THREE.InstancedMesh(
    tGeo, new THREE.MeshBasicMaterial({ color: 0xffc21a, transparent: true, opacity: 0.85, side: THREE.DoubleSide }), MAX_SHOTS);
  const trailRim = new THREE.InstancedMesh(
    tGeo, new THREE.MeshBasicMaterial({ color: 0x4a2f08, transparent: true, opacity: 0.5, side: THREE.DoubleSide }), MAX_SHOTS);
  for (const im of [goldIM, darkIM, trailCore, trailRim]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    scene.add(im);
  }
  return { gold: goldIM, dark: darkIM, trailCore, trailRim };
}

// ねじ: 金色の太いねじ(濃い茶のふち)。地面と飛ぶ物で使い回す。
export function buildScrews(scene) {
  const gold = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.4, 6),
    new THREE.MeshLambertMaterial({ color: 0xffc21a, emissive: 0x2a1c00 }),
    MAX_SCREWS
  );
  const rim = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.78, 0.78, 0.22, 6),
    new THREE.MeshLambertMaterial({ color: 0x4a2f08 }),
    MAX_SCREWS
  );
  for (const im of [gold, rim]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    scene.add(im);
  }
  return { gold, rim };
}

// 修理箱: 緑の箱に白いスパナの絵。4 個まで作り置いて見せるだけ。
export function buildBoxes(scene) {
  // A14 5 周目: 前は 4 グループ × 2 メッシュ (最大 draw call 8) だった。
  // 今は InstancedMesh 2 個 (最大 2)。見た目は同じ: 緑の箱 + 白い帯、
  // 落ちながら回り、影を落とす。
  const green = new THREE.MeshLambertMaterial({ color: 0x2e7d4f });
  const white = new THREE.MeshBasicMaterial({ color: 0xf6f6f2 });
  const stripe = mergeGeoms([
    { g: new THREE.BoxGeometry(0.4, 0.02, 0.1), m: tf(0, 0.49, 0) },
    { g: new THREE.BoxGeometry(0.1, 0.02, 0.4), m: tf(0, 0.49, 0) },
  ]);
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.45, 0.6), green, MAX_BOXES);
  const band = new THREE.InstancedMesh(stripe, white, MAX_BOXES);
  for (const im of [body, band]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    im.count = 0;
    scene.add(im);
  }
  body.castShadow = true;
  return { body, band };
}

// 地面の 1 本目のねじ (金色+ふち) を置く。A14: 毎コマ新品の closure にせず関数にする。
// A08 2 周目: 転がり (sc.ra と速さの向き) と吸付きの回り (sc.ra) で回し方を決める。
// 前は位置から向きを決めていて、転がっても回って見えない為。
function putScrew(screws, s, sc, px, pz) {
  if (s >= MAX_SCREWS) return s;
  const y = 0.12 + (sc.y || 0);
  if (sc.fly) {
    // 弧をえがいて飛ぶ: 軸を進路へ (少し上むき)、自分の軸のまわりに回す (ra)。
    const dx = px - sc.x, dz = pz - sc.z;
    const phi = Math.atan2(dz, dx);
    AX.set(Math.sin(phi), 0, -Math.cos(phi));       // 進路に垂直な横軸 (Y を進路へ)
    q.setFromAxisAngle(AX, Math.PI / 2 - 0.35);
    qs.setFromAxisAngle(YAX, sc.ra || 0);
    q.multiply(qs);
  } else {
    const vx = sc.vx || 0, vz = sc.vz || 0;
    const spd = Math.hypot(vx, vz);
    if (spd > 0.01) {
      AX.set(vz / spd, 0, -vx / spd);               // 転がり軸 (速さ方向へ転がる)
      q.setFromAxisAngle(AX, sc.ra || 0);
    } else {
      q.identity();                                 // おさまったねじは元の向き
    }
  }
  pos.set(sc.x, y, sc.z);
  // A08 6 周目: 空中の間は縦にのばす (跳ねの高さが読める)。world の縦 = T・S・R。
  const sy = (!sc.fly && sc.vh != null && sc.y > 0.02) ? 1 + Math.min(0.5, Math.abs(sc.vh) * 0.1) : 1;
  scl.set(0.3 / Math.sqrt(sy), 0.3 * sy, 0.3 / Math.sqrt(sy));
  m.makeRotationFromQuaternion(q);
  ms.makeScale(scl.x, scl.y, scl.z);
  m.premultiply(ms);
  m.elements[12] = pos.x; m.elements[13] = pos.y; m.elements[14] = pos.z;
  screws.gold.setMatrixAt(s, m);
  m.elements[13] = pos.y - 0.09;
  screws.rim.setMatrixAt(s, m);
  return s + 1;
}

// ねじ・飛ぶねじ・修理箱の同期 (A14: createView の sync から分けた。perf 点検からも呼べる)。
// ねじ: 地面の物。金色と濃い茶のふち。落ちた時は跳ねて転がる (sc.y は高さの目印)。
export function syncScrewStuff(G, sim, now) {
  let s = 0;
  const px = sim.player.x, pz = sim.player.z;
  // A14 5 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  for (let i = 0; i < sim.screws.length; i++) s = putScrew(G.screws, s, sim.screws[i], px, pz);
  // 飛ぶねじ: 進路の向きへ向けて回りながら飛ぶ。段が上がるほど大きい・すそが長い・速く回る。
  const nlv = Math.max(0, sim.tools.neji);
  // A06 5 周目: 本体とすそを一段太く(段の差をはっきり)。
  const ss = 1.05 + 0.13 * Math.max(0, nlv - 1); // 1 段 1.05 → 5 段 1.57
  const tl = 0.9 + 0.2 * nlv;                    // すその長さ 1 段 1.1 → 5 段 1.9
  const tw = 0.16 + 0.018 * nlv;                 // すその幅 1 段 0.178 → 5 段 0.25
  const spin = now * (18 + 2 * nlv);             // 段ごとに速く回る
  let n = 0;
  // A14 5 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  for (let i = 0; i < sim.shots.length && n < MAX_SHOTS; i++) {
    const sh = sim.shots[i];
    const phi = Math.atan2(sh.vz, sh.vx);
    q.setFromAxisAngle(YAX, Math.PI / 2 - phi);   // +z を進路へ
    qs.setFromAxisAngle(ZAX, spin);               // 自分の軸のまわりで回る
    q.multiply(qs);
    pos.set(sh.x, 0.6, sh.z);
    scl.set(ss, ss, ss);
    m.compose(pos, q, scl);
    G.shots.gold.setMatrixAt(n, m);
    G.shots.dark.setMatrixAt(n, m);
    // すそ: 進路の逆方向へ延ばす(+x を進路の向きへ回す)。芯とふちの 2 段(しっぽの形)。
    const spd = Math.hypot(sh.vx, sh.vz) || 1;
    const ux = sh.vx / spd, uz = sh.vz / spd;
    eul.set(0, Math.atan2(-uz, ux), 0);
    q.setFromEuler(eul);
    const back = 0.3 + tl / 2;
    pos.set(sh.x - ux * back, 0.55, sh.z - uz * back);
    scl.set(tl, 1, tw);
    m.compose(pos, q, scl);
    G.shots.trailCore.setMatrixAt(n, m);
    pos.y = 0.5;
    scl.set(tl * 1.05, 1, tw * (1.7 + 0.1 * nlv));   // A06 6 周目: すそのふちが段ごとに太くなる
    m.compose(pos, q, scl);
    G.shots.trailRim.setMatrixAt(n, m);
    n++;
  }
  G.screws.gold.count = G.screws.rim.count = s;
  G.screws.gold.instanceMatrix.needsUpdate = true;
  G.screws.rim.instanceMatrix.needsUpdate = true;
  G.shots.gold.count = G.shots.dark.count = n;
  G.shots.gold.instanceMatrix.needsUpdate = true;
  G.shots.dark.instanceMatrix.needsUpdate = true;
  G.shots.trailCore.count = G.shots.trailRim.count = n;
  G.shots.trailCore.instanceMatrix.needsUpdate = true;
  G.shots.trailRim.instanceMatrix.needsUpdate = true;

  // 修理箱(空から落ちて着く。t は落ちている残り秒)
  // A14 5 周目: InstancedMesh (前は 4 グループ × 2 メッシュ)。形は同じ。
  const nbox = Math.min(sim.boxes.length, MAX_BOXES);
  for (let i = 0; i < nbox; i++) {
    const bt = sim.boxes[i].t || 0;
    const fy = (bt / 0.6) * 6;
    eul.set(0, Math.sin(now * 2 + i) * 0.2, 0);
    q.setFromEuler(eul);
    scl.set(1, 1, 1);
    pos.set(sim.boxes[i].x, fy + 0.25, sim.boxes[i].z);
    m.compose(pos, q, scl);
    G.boxes.body.setMatrixAt(i, m);
    pos.y = fy;
    m.compose(pos, q, scl);
    G.boxes.band.setMatrixAt(i, m);
  }
  G.boxes.body.count = G.boxes.band.count = nbox;
  G.boxes.body.instanceMatrix.needsUpdate = true;
  G.boxes.band.instanceMatrix.needsUpdate = true;
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  // A05 2 周目: PCFSoft は影のふちがやわらかくなりすぎて「短くくっきり」が読めない。
  // PCF + normalBias でふちのはっきりした影にする (draw call は変らない)。
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 300);
  // 始めの画面でも、主人公と後ろの工場が見える所から始める。
  camera.position.set(0, 17, 10);
  camera.lookAt(0, 0, -0.5);

  // 昼の光: 斜め上から。影は短くくっきり (A05 2 周目: 空の光を少し弱めて影との差)
  // A05 4 周目: 太陽をもっと高くして影を短く (横 15 / 縦 30 → 影の長さ 背の 0.5 倍)。
  // A05 6 周目: 太陽をカメラの反対側へ (影が手前側へ落ちる。遊びのカメラで読める)。
  // 影のカメラを ±40 → ±24 に詰める (texel 密度 25.6 → 42.7 /m。ふちがくっきり)。
  const hemi = new THREE.HemisphereLight(0xcfe4f2, 0x9a9284, 0.85);
  const sun = new THREE.DirectionalLight(0xfff2dd, 1.9);
  sun.position.set(-9, 32, -13);
  sun.castShadow = true;
  sun.shadow.normalBias = 0.03;   // 丸い体の影のにじみ (acne) 防止
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -24; sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 24; sun.shadow.camera.bottom = -24;
  sun.shadow.camera.far = 90;
  sun.shadow.bias = -0.0004;
  scene.add(hemi, sun, sun.target);

  const scenery = buildScenery(scene);   // 空の色と煙突の煙もここが持つ (A13)
  const player = buildPlayer(scene);
  const enemies = buildEnemies(scene);
  const horde = buildHorde(scene);       // 大群の土けむり (A13)
  const screws = buildScrews(scene);
  const shots = buildShots(scene);
  const boxes = buildBoxes(scene);
  const toolFx = buildTools(scene);
  const toolFx2 = buildTools2(scene);
  const bosses = buildBosses(scene);
  const bossFx = buildBossFx(scene);
  const fx = buildFx(scene);
  const levelFx = buildLevelFx(scene);
  const screwTrail = buildScrewTrail(scene);   // 吸付きの弧のすそ (A08 6 周目)
  const G = { screws, shots, boxes };   // ねじ・飛ぶねじ・修理箱のまとめ (A14)

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // 始めの画面のカメラ (A15): 遊びのカメラ (RULES 1) は変えない。始めの画面だけは
  // 引いて上げた姿勢にして、主人公とhorizon の工場と煙突が見える所に置く。
  // (RULES 9「始めの画面: 題・主人公・後ろに工場」を満たす為。遊びは 'play' のまま。)
  let camMode = 'play';
  function setCamMode(mode) { camMode = mode; }

  // sim の state を描くだけ。計算はしない。
  function sync(sim, now) {
    const px = sim.player.x, pz = sim.player.z;

    // 主人公 (js/view/player.js): 動く向きへ向き・歩行の弾みと手足・点滅。
    syncPlayer(player, sim, now);

    // 敵 4 種 (js/view/enemies.js): コロ・ハネ・ゴツ・ドン。大物 2 種は view/bosses.js。
    syncEnemies(enemies, sim, now);

    // 大群の土けむり (js/view/horde.js) と 空と工場の煙 (js/view/scenery.js)。
    syncHorde(horde, sim, now);
    syncScenery(scenery, sim, now);

    // ねじ・飛ぶねじ・修理箱 (A14: syncScrewStuff に分けた。毎コマの新品closure は作らない)。
    syncScrewStuff(G, sim, now);
    // 吸いついているねじの後ろの弧のすそ (A08 6 周目)。
    syncScrewTrail(screwTrail, sim);

    if (camMode === 'title') {
      // 題の鉄板は画面上部なので、主人公は中央より下 (画面の 6 割目ごろ) に出る。
      // 天辺が水平より 9° 上なので、煙突 (26 まで) と建物の上が空に見えます。
      camera.position.set(px, 12, pz + 40);
      camera.lookAt(px, 4, pz - 2);
    } else {
      // カメラ: 主人公の位置 + (0, 17, 10) から (0, 0, -0.5) を見る。向きは変えない。
      camera.position.set(px, 17, pz + 10);
      // 鉄骨が落ちた時 0.1 秒ゆれる(RULES 10)。揺れは描画だけで計算に影響しない。
      // 揺りはしだいに弱まる(落ちた瞬間がいちばん大きい)。A07 2 周目: 小さなロールも足す。
      let shakeZ = 0, shakeX = 0;
      if (sim.shakeT > 0) {
        // A07 4 周目: 近い着地ほど強く揺れる (いちばん近い土けむりまでの距離で決める)。
        let near = 14;
        const du = sim.dust;
        if (du) {
          for (let i = 0; i < du.length; i++) {
            const ddx = du[i].x - px, ddz = du[i].z - pz;
            const dd = Math.sqrt(ddx * ddx + ddz * ddz);
            if (dd < near) near = dd;
          }
        }
        const a = (0.35 + 0.65 * Math.min(1, sim.shakeT / 0.1)) * (1 - 0.45 * Math.min(1, near / 12));
        camera.position.x += (Math.random() - 0.5) * 0.5 * a;
        camera.position.y += (Math.random() - 0.5) * 0.4 * a;
        shakeZ = (Math.random() - 0.5) * 0.02 * a;
        // A07 3 周目: 小さなピッチも足す (三軸のゆれ)。明るさに影響しない很小的な量。
        shakeX = (Math.random() - 0.5) * 0.012 * a;
      }
      // A01 6 周目: まとめ倒し (6 体以上の衝撃の輪・と大物) の很小的なゆれ。
      // 振幅は輪の残り秒の 2 乗でしぼむ (当たる瞬間がいちばん大きい)。乱数は view 側だけ。
      const kr = sim.killRings;
      if (kr) {
        for (let i = 0; i < kr.length; i++) {
          const r = kr[i];
          if (!r.boss && r.n < 6) continue;
          const u = Math.max(0, r.t) / r.t0;
          const amp = (r.boss ? 0.3 : 0.1 + Math.min(0.16, (r.n - 5) * 0.02)) * u * u;
          camera.position.x += (Math.random() - 0.5) * amp;
          camera.position.y += (Math.random() - 0.5) * amp * 0.6;
          shakeZ += (Math.random() - 0.5) * 0.01 * u;
        }
      }
      camera.lookAt(px, 0, pz - 0.5);
      if (shakeZ) camera.rotation.z += shakeZ;
      if (shakeX) camera.rotation.x += shakeX;
    }
    sun.position.set(px - 9, 32, pz - 13);   // A05 6 周目: 影を手前側へ (build と同じ向き)
    sun.target.position.set(px, 0, pz);
    // 工具の絵(スパナ・電撃・ドローン・磁石・鉄骨)。
    syncTools(toolFx, sim, now);
    syncTools2(toolFx2, sim, now);
    // 大物 2 種の絵(つかみクレーン・大かまど)と突っこみの前の赤い線。
    syncBosses(bosses, sim, now, bossFx);
    syncBossFx(bossFx, sim, now);
    // 倒した時の部品と火花。
    syncFx(fx, sim);
    // レベルが上がると足もとから光の輪が 5 まで広がる (RULES 10)。
    syncLevelFx(levelFx, sim, now);
  }

  function render() {
    renderer.render(scene, camera);
  }

  return { renderer, scene, camera, sync, render, setCamMode };
}