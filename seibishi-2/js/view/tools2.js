// 工具の絵 2 (ART・A07・015・026): 大きな磁石・落ちる鉄骨・土けむり。
// 毎コマ新しい物を作らない。濃い色は明るい床 (160〜190) との差が 60 以上。
// 026: 磁石の輪を桃紫 #c86bff にそろえた (赤と青の 2 極と破線の輪はやめた)。
//   輪の中にうすい桃紫の円 (濃さ 10%) と外から中へ縮む輪 3 本 (濃さ 45% → 0)。
//   主人公の頭の上に U の形の磁石 (赤 #ff5a5a と白の先・高さ 0.5) が小さく浮く。
//   遅くなっている敵の足もとに桃紫の小さな輪。
// 015: 画面をふさがない鉄骨の絵に直した (遊びの計算は変えない)。
//   鉄骨は高さも長さも今の半分・橙の赤 #ff7a2f (上の面だけ明るい #ffa764)・
//   ふちの線は kit.js の shell 0.05 (黒と灰色はやめる)。
//   落ちる前の 0.5 秒は床に黄色い丸い印 #ffd02e (濃さ 35%・白いふち・半径 d.r)。
//   中の濃い丸が中心から外へ広がる (味方の攻撃なので赤ではない)。
//   鉄骨は上 8 から 0.22 秒で落ち・着いてから 0.25 秒で縮んで消える (床に残らない)。
//   着いた時: 平たい白い輪が半径 d.r の 1.15 倍まで 0.2 秒で広がる + 土けむりは
//   小さい丸い玉 5 個 (半径 0.25 → 0.45・#e9dcc0・0.35 秒)。大きな煙のかたまりは無い。
//   カメラに近い所 (主人公より手前 z が 5 より大きい所) は鉄骨を 60% 透かす。
// 029b: 床の印と磁石の輪を layers.js の表にそろえた (yellow 段・ally 段)。
import * as THREE from 'three';
import { TOOLS } from '../sim/tools/index.js';
import { mergeGeoms, tf } from './geom.js';
import { piece, join, shell, toon, lineMat } from './kit.js';
import { LAYERS, useLayer, layerY } from './layers.js';

const MAX_DROPS = 4;          // 5 段での鉄骨の本数
const PUFFS = 5;              // 015: 1 本の鉄骨の土けむりの玉の数
const MAX_DUST = MAX_DROPS * PUFFS;
const FALL_T = 0.22;          // 015: 落ちる時間 (上 8 から)
const FALL_H = 8;             // 015: 落ち始める高さ
const LAND_SHRINK = 0.25;     // 015: 着いてから縮んで消える時間
const LAND_RING = 0.2;        // 015: 着地の白い輪の時間
const DUST_T = 0.35;          // 土けむりの時間 (sim と同じ)
const NEAR_Z = 5;             // 015: 主人公より手前 z がこの分より遠い所は透かす

// 種つきの小さい乱数 (土けむりの向き用。同じ種なら毎コマ同じ形)。
function hash(seed, i) {
  let t = (Math.imul(seed, 374761393) + Math.imul(i, 668265263)) | 0;
  t = (t ^ (t >>> 13)) | 0;
  t = Math.imul(t, 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

// H の形の鉄骨 (ART「上から H の形の鉄骨が落ち」): 上下の板と真ん中の背板を combine。
// 015: 高さと長さを今の半分にした (前は 1.7 × 0.94)。
function beamGeo() {
  const g = mergeGeoms([
    { g: new THREE.BoxGeometry(0.85, 0.07, 0.3), m: tf(0, 0.2, 0) },
    { g: new THREE.BoxGeometry(0.85, 0.07, 0.3), m: tf(0, -0.2, 0) },
    { g: new THREE.BoxGeometry(0.85, 0.4, 0.08), m: tf(0, 0, 0) },
  ]);
  // 015: 体は橙の赤 #ff7a2f・上の面だけ明るい #ffa764 (黒と灰色はやめる)。
  const n = g.attributes.normal;
  const count = n.count;
  const col = new Float32Array(count * 3);
  const dark = new THREE.Color(0xff7a2f);
  const light = new THREE.Color(0xffa764);
  for (let i = 0; i < count; i++) {
    const c = n.getY(i) > 0.7 ? light : dark;
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// 015: 落ちる前の床の印 (黄色い丸 #ffd02e + 白いふち。1 mesh・頂点色)。
function warnGeo() {
  const disc = new THREE.CircleGeometry(0.9, 32);
  disc.rotateX(-Math.PI / 2);
  const rim = new THREE.RingGeometry(0.9, 1, 48);
  rim.rotateX(-Math.PI / 2);
  return mergeGeoms([{ g: disc, c: 0xffd02e }, { g: rim, c: 0xffffff }]);
}

export function buildTools2(scene) {
  // --- 大きな磁石 (026): 桃紫 #c86bff の輪。中身はうすい円 + 縮んでいく輪 3 本。 ---
  const mk = (geo, color, y, op) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.frustumCulled = false;
    return m;
  };
  const mag = new THREE.Group();
  // 輪の中のうすい桃紫の円 (濃さ 10%)。029b: ally 段 (床 0.02)。
  const magFill = mk(new THREE.CircleGeometry(1, 32), 0xc86bff, LAYERS.ally.y, 0.1);
  useLayer(magFill, 'ally');
  mag.add(magFill);
  // 外から中へ縮んでいく輪 3 本 (濃さ 45% → 0・1.2 秒で中心へ)。
  // 029b: 同じ ally 段の中で 0.0015 ずつ上へ (円より上。表の 0.005 の内側)。
  const magRings = [];
  for (let i = 0; i < 3; i++) {
    const r = mk(new THREE.RingGeometry(0.93, 1, 48), 0xc86bff, LAYERS.ally.y + 0.0015 * (i + 1), 0);
    useLayer(r, 'ally');
    mag.add(r);
    magRings.push(r);
  }
  mag.visible = false;
  scene.add(mag);
  // 主人公の頭の上に浮く U の形の磁石 (赤 #ff5a5a と白の先・高さ 0.5・ふちの線)。
  const uGeo = join([
    piece(new THREE.TorusGeometry(0.13, 0.055, 8, 14, Math.PI), 0xff5a5a, { at: [0, 0.18, 0] }),
    piece(new THREE.BoxGeometry(0.11, 0.3, 0.11), 0xff5a5a, { at: [-0.13, 0.03, 0] }),
    piece(new THREE.BoxGeometry(0.11, 0.3, 0.11), 0xff5a5a, { at: [0.13, 0.03, 0] }),
    piece(new THREE.BoxGeometry(0.115, 0.09, 0.115), 0xffffff, { at: [-0.13, -0.16, 0] }),
    piece(new THREE.BoxGeometry(0.115, 0.09, 0.115), 0xffffff, { at: [0.13, -0.16, 0] }),
  ]);
  const uMag = new THREE.Mesh(uGeo, toon());
  const uRim = new THREE.Mesh(shell(uGeo, 0.04), lineMat());
  uMag.visible = false;
  uRim.visible = false;
  scene.add(uMag, uRim);
  // 遅くなっている敵の足もとの桃紫の小さな輪 (InstancedMesh・draw call 1)。
  const slowGeo = new THREE.RingGeometry(0.2, 0.3, 16);
  slowGeo.rotateX(-Math.PI / 2);
  const slowIM = new THREE.InstancedMesh(
    slowGeo,
    new THREE.MeshBasicMaterial({ color: 0xc86bff, transparent: true, opacity: 0.55 }),
    128
  );
  slowIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  slowIM.count = 0;
  slowIM.frustumCulled = false;
  useLayer(slowIM, 'ally');   // 029b: ally 段 (高さは sync で ally.y + 0.005)
  scene.add(slowIM);

  // --- 落ちる鉄骨: 床の黄色い印 + 上から落ちる H の形の鉄骨。4 本分を事前確保。 ---
  // 015: 影はやめて黄色い丸い印にした (味方の攻撃。赤ではない)。
  const bg = beamGeo();
  const rimGeo = shell(bg, 0.05);          // 015: ふちの線 (kit.js の shell 0.05)。
  const wg = warnGeo();
  const innerGeo = new THREE.CircleGeometry(1, 32);
  innerGeo.rotateX(-Math.PI / 2);
  const drops = [];
  for (let i = 0; i < MAX_DROPS; i++) {
    const g = new THREE.Group();
    const mark = new THREE.Mesh(
      wg,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false })
    );
    mark.position.y = LAYERS.yellow.y;   // 029b: yellow 段 (床 0.03)
    useLayer(mark, 'yellow');
    const inner = new THREE.Mesh(
      innerGeo,
      new THREE.MeshBasicMaterial({ color: 0xffd02e, transparent: true, opacity: 0.55, depthWrite: false })
    );
    inner.position.y = LAYERS.yellow.y + 0.005;   // 同じ yellow 段の中で少し上
    useLayer(inner, 'yellow');
    const beam = new THREE.Group();
    // 015: 材料は 1 本ずつ (カメラが近い本の透け方だけ変える為)。
    const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x8f3c10, side: THREE.BackSide, transparent: true });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const body = new THREE.Mesh(bg, bodyMat);
    beam.add(rim, body);
    g.add(mark, inner, beam);
    g.visible = false;
    g.frustumCulled = false;
    scene.add(g);
    drops.push({ g, mark, inner, beam, bodyMat, rimMat });
  }

  // --- 土けむり: 015 小さい丸い玉 5 個 (半径 0.25 → 0.45・#e9dcc0)。1 本に 5 個分 (計 20)。 ---
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  const dust = [];
  for (let i = 0; i < MAX_DUST; i++) {
    const m = new THREE.Mesh(
      puffGeo,
      new THREE.MeshBasicMaterial({ color: 0xe9dcc0, transparent: true, opacity: 0 })
    );
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    dust.push(m);
  }

  // --- 着地の白い輪 (平らに広がって消える)。1 本の鉄骨に 1 個 (計 4)。 ---
  // 015: 灰色の土けむりの輪はやめて、半径 d.r の 1.15 倍まで 0.2 秒で広がる白い輪にした。
  const ringGeo = new THREE.RingGeometry(0.8, 1, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const dustRings = [];
  for (let i = 0; i < MAX_DROPS; i++) {
    const m = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })
    );
    m.position.y = LAYERS.yellow.y + 0.005;   // 029b: 鉄骨の印と同じ yellow 段
    useLayer(m, 'yellow');
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    dustRings.push(m);
  }

  // --- 着地の鉄骨 (015): 着いてから 0.25 秒でうすくなりながら縮んで消える。
  // 床には残らない。4 本分を事前確保。 ---
  const landed = [];
  for (let i = 0; i < MAX_DROPS; i++) {
    const m = new THREE.Mesh(
      bg,
      new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true })
    );
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    landed.push(m);
  }

  return {
    mag, magFill, magRings, uMag, uRim, slowIM,
    m: new THREE.Matrix4(),
    drops, dust, dustRings, landed,
  };
}

export function syncTools2(t, sim, now) {
  // --- 大きな磁石 (026): うすい桃紫の円 + 外から中へ縮む輪 3 本。 ---
  const jlv = sim.tools.jisyaku;
  if (jlv > 0) {
    const ring = TOOLS.jisyaku.ring[jlv - 1];
    t.mag.visible = true;
    t.mag.position.set(sim.player.x, 0, sim.player.z);
    t.magFill.scale.set(ring * 0.98, ring * 0.98, 1);
    // 輪 3 本: 外から中へ縮む (濃さ 45% → 0・1.2 秒で中心へ)。1/3 秒ずつずらす。
    for (let i = 0; i < 3; i++) {
      const ph = (now / 1.2 + i / 3) % 1;
      const r = Math.max(0.01, ring * (1 - ph));
      const rm = t.magRings[i];
      rm.scale.set(r, r, 1);
      rm.material.opacity = 0.45 * (1 - ph);
    }
    // 主人公の頭の上に U の形の磁石が小さく浮く (ゆっくり上下)。
    const uy = 2.55 + Math.sin(now * 2) * 0.05;
    t.uMag.visible = true;
    t.uRim.visible = true;
    t.uMag.position.set(sim.player.x, uy, sim.player.z);
    t.uRim.position.set(sim.player.x, uy, sim.player.z);
    // 遅くなっている敵 (e.slowFrac) の足もとに桃紫の小さな輪。
    let n = 0;
    const es = sim.enemies || [];
    for (let i = 0; i < es.length && n < 128; i++) {
      const e = es[i];
      if (e.hp > 0 && e.slowFrac > 0) {
        // 029b: ally 段 (磁石の輪より少し上。表の 0.005 の内側)。
        t.m.makeTranslation(e.x, LAYERS.ally.y + 0.005, e.z);
        t.slowIM.setMatrixAt(n++, t.m);
      }
    }
    t.slowIM.count = n;
    t.slowIM.instanceMatrix.needsUpdate = true;
  } else {
    t.mag.visible = false;
    t.uMag.visible = false;
    t.uRim.visible = false;
    t.slowIM.count = 0;
  }

  // --- 落ちる鉄骨 (015): 0.5 秒は床の黄色い印だけ → 上 8 から 0.22 秒で落ちる ---
  const drops = sim.drops || [];
  const pz = sim.player.z;
  // 086b: 部品倉庫だけ、黄色い印と着地の輪を動く床の板より上へ (順番はそのまま)。
  const yy = layerY('yellow', sim.stage);
  for (let i = 0; i < MAX_DROPS; i++) {
    const u = t.drops[i];
    const d = drops[i];
    if (d) {
      u.g.visible = true;
      u.g.position.set(d.x, 0, d.z);
      u.mark.position.y = yy;
      u.inner.position.y = yy + 0.005;
      const f = Math.max(0, d.t) / 0.5;              // 1 → 0 (0.5 秒の予告)
      // 015: 黄色い丸い印 (白いふち・半径 = 当たる半径 d.r・濃さ 35%)。
      u.mark.scale.set(d.r, 1, d.r);
      // 015: 中の濃い丸が中心から外へ広がる (味方の攻撃なので赤ではない)。
      const p = 1 - f;
      const ir = Math.max(0.01, d.r * p);
      u.inner.scale.set(ir, 1, ir);
      // 015: 鉄骨は上 8 から 0.22 秒で落ちる (今より低い所から。前は 0.5 秒ずっと見えた)。
      const s = d.r / 2;
      if (d.t > FALL_T) {
        u.beam.visible = false;
      } else {
        u.beam.visible = true;
        const fp = 1 - Math.max(0, d.t) / FALL_T;    // 0 → 1 (落ちた進み)
        const rest = 0.24 * s;                       // 床に座る時の中心の高さ
        u.beam.position.y = rest + (FALL_H - rest) * (1 - fp);
        u.beam.scale.set(s, s, s);
        // 落ちている間少し回る (種の hash で向きを決める。毎コマ同じ形)。
        const dir = hash(Math.floor(d.x * 71 + d.z * 29), 3) < 0.5 ? -1 : 1;
        u.beam.rotation.y = d.x * 3.1 + d.z * 1.7 + (1 - fp) * 1.2 * dir;
        u.beam.rotation.z = (1 - fp) * 0.3 * dir;
        // 015: カメラに近い所 (主人公より手前 z が 5 より大きい所) は 60% 透かす。
        const op = d.z > pz + NEAR_Z ? 0.4 : 1;
        u.bodyMat.opacity = op;
        u.rimMat.opacity = op;
      }
    } else {
      u.g.visible = false;
    }
  }

  // --- 土けむり (015): 小さい丸い玉 5 個が少し広がりながら消える (半径 0.25 → 0.45・0.35 秒) ---
  const dust = sim.dust || [];
  for (let i = 0; i < MAX_DUST; i++) {
    const u = t.dust[i];
    const d = dust[Math.floor(i / PUFFS)];
    if (d) {
      const k = i % PUFFS;
      u.visible = true;
      const f = Math.max(0, d.t) / DUST_T;           // 1 → 0
      const age = 1 - f;
      const seed = Math.floor(d.x * 97 + d.z * 31);
      const a = hash(seed, k) * Math.PI * 2;
      const off = d.r * (0.12 + 0.3 * age);          // 少し外へ広がる
      const r = 0.25 + 0.2 * age;                    // 半径 0.25 → 0.45
      u.scale.set(r, r, r);
      u.position.set(d.x + Math.cos(a) * off, 0.18 + 0.25 * age, d.z + Math.sin(a) * off);
      u.material.opacity = 0.8 * f;
    } else {
      u.visible = false;
    }
  }

  // --- 着地の白い輪 (015): 平らに半径 d.r の 1.15 倍まで 0.2 秒で広がって消える ---
  for (let i = 0; i < MAX_DROPS; i++) {
    const r = t.dustRings[i];
    const d = dust[i];
    if (d) {
      r.position.y = yy + 0.005;   // 086b: 黄色い印と同じ高さ (部品倉庫では床より上)
      const age = DUST_T - Math.max(0, d.t);         // 0 → 0.35
      if (age < LAND_RING) {
        const q = age / LAND_RING;                   // 0 → 1
        r.visible = true;
        const rr = Math.max(0.01, d.r * (0.3 + 0.85 * q));   // 最大 1.15 × d.r
        r.scale.set(rr, 1, rr);
        r.material.opacity = 0.75 * (1 - q);
      } else {
        r.visible = false;
      }
    } else {
      r.visible = false;
    }
  }

  // --- 着地の鉄骨 (015): 着いてから 0.25 秒でうすくなりながら縮んで消える。床に残らない ---
  for (let i = 0; i < MAX_DROPS; i++) {
    const m = t.landed[i];
    const d = dust[i];
    if (d) {
      const age = DUST_T - Math.max(0, d.t);         // 0 → 0.35
      if (age < LAND_SHRINK) {
        const k = 1 - age / LAND_SHRINK;             // 1 → 0
        const s = d.r / 2;
        m.visible = true;
        m.position.set(d.x, 0.24 * s * k, d.z);
        m.rotation.set(0, d.x * 3.1 + d.z * 1.7, 0);
        m.scale.set(s * k, s * k, s * k);
        m.material.opacity = k;
      } else {
        m.visible = false;
      }
    } else {
      m.visible = false;
    }
  }
}
