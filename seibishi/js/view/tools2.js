// 工具の絵 2 (ART・A07): 大きな磁石・落ちる鉄骨・土けむり。
// 毎コマ新しい物を作らない。濃い色は明るい床 (160〜190) との差が 60 以上。
// 段が上がるほどはっきり強くなる:
//   磁石は輪と中身と破線の輪の濃さ (opacity)・回る速さ・広がる輪が 2 枚になる。
//   鉄骨は H の形の大きさ (円の半径 d.r)・影の濃さ・土けむりは 1 本に 3 個のかたまり。
// A07 2 周目: 鉄骨は途中で消えず地面に着く所まで落ち・少し回り・
//   土けむりは升る 3 次元のかたまり・影は段ごとに濃い (view.js のゆれも一段良く)。
// A07 4 周目: 磁石は濃いふちの輪と「働く」脈動・鉄骨は着地後に床へ沈む。
import * as THREE from 'three';
import { TOOLS } from '../sim/data.js';
import { mergeGeoms, tf } from './geom.js';

const MAX_DROPS = 4;          // 5 段での鉄骨の本数
const PUFFS = 3;              // 1 本の鉄骨の土けむりのかたまり数
const MAX_DUST = MAX_DROPS * PUFFS;

// 種つきの小さい乱数 (土けむりの向き用。同じ種なら毎コマ同じ形)。
function hash(seed, i) {
  let t = (Math.imul(seed, 374761393) + Math.imul(i, 668265263)) | 0;
  t = (t ^ (t >>> 13)) | 0;
  t = Math.imul(t, 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

// H の形の鉄骨 (ART「上から H の形の鉄骨が落ち」): 上下の板と真ん中の背板を combine。
function beamGeo() {
  return mergeGeoms([
    { g: new THREE.BoxGeometry(1.7, 0.14, 0.6), m: tf(0, 0.4, 0) },
    { g: new THREE.BoxGeometry(1.7, 0.14, 0.6), m: tf(0, -0.4, 0) },
    { g: new THREE.BoxGeometry(1.7, 0.8, 0.16), m: tf(0, 0, 0) },
  ]);
}

export function buildTools2(scene) {
  // --- 大きな磁石: 足もとに濃い赤と濃い青の輪 (ART)。 ---
  const mk = (geo, color, y, op) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.frustumCulled = false;
    return m;
  };
  const mag = new THREE.Group();
  // A07 3 周目: 輪の中身を赤と青の 2 極に分けた (磁石の N/S 極が読める)。
  const magFillR = mk(new THREE.CircleGeometry(1, 24, 0, Math.PI), 0x7a1616, 0.04, 0.1);
  const magFillB = mk(new THREE.CircleGeometry(1, 24, Math.PI, Math.PI), 0x24305c, 0.04, 0.1);
  const magBlue = mk(new THREE.RingGeometry(0.7, 0.86, 48), 0x1d2a52, 0.045, 0.85);
  const magRed = mk(new THREE.RingGeometry(0.88, 1, 48), 0x7a1616, 0.05, 0.85);
  // A07 2 周目: 回る青い破線の輪 (8 本の弧を combine)。磁石が「機械」と読める。
  // geometry を先に寝かしてあるので rotation.y が輪の面内の回りになる。
  const dashGeo = mergeGeoms(
    Array.from({ length: 8 }, (_, i) => ({
      g: new THREE.RingGeometry(0.56, 0.66, 6, 1, (i * Math.PI) / 4 + 0.14, Math.PI / 4 - 0.28),
      m: null,
    }))
  );
  dashGeo.rotateX(-Math.PI / 2);
  const magDash = new THREE.Mesh(
    dashGeo,
    new THREE.MeshBasicMaterial({ color: 0x1d2a52, transparent: true, opacity: 0.5 })
  );
  magDash.position.y = 0.042;
  magDash.frustumCulled = false;
  // A07 3 周目: 内側の赤い破線の輪 (逆向きに回る)。2 輪が逆回りで「機械が働く」が読める。
  const dash2Geo = mergeGeoms(
    Array.from({ length: 6 }, (_, i) => ({
      g: new THREE.RingGeometry(0.34, 0.42, 5, 1, (i * Math.PI) / 3 + 0.2, Math.PI / 3 - 0.4),
      m: null,
    }))
  );
  dash2Geo.rotateX(-Math.PI / 2);
  const magDash2 = new THREE.Mesh(
    dash2Geo,
    new THREE.MeshBasicMaterial({ color: 0x7a1616, transparent: true, opacity: 0.4 })
  );
  magDash2.position.y = 0.043;
  magDash2.frustumCulled = false;
  // A07 4 周目: 赤い輪の外側の濃いふちの輪 (明るい床でも輪郭がくっきり。ART「差の数」)。
  const magEdge = mk(new THREE.RingGeometry(1.0, 1.07, 48), 0x26221c, 0.052, 0.5);
  mag.add(magFillR, magFillB, magBlue, magRed, magDash, magDash2, magEdge);
  // 1 秒ごとに広がる輪 (ART「輪が広がる」)。赤い輪のあと、うすい青い輪が 0.45 秒おくれて広がる。
  const pulseGeo = new THREE.RingGeometry(0.9, 1, 48);
  const pulses = [
    mk(pulseGeo, 0x7a1616, 0.06, 0),
    mk(pulseGeo, 0x1d2a52, 0.055, 0),
  ];
  mag.add(pulses[0], pulses[1]);
  mag.visible = false;
  scene.add(mag);

  // --- 落ちる鉄骨: 床の濃い丸い影 + 上から落ちる H の形の鉄骨。4 本分を事前確保。 ---
  const shadowGeo = new THREE.CircleGeometry(1, 32);
  shadowGeo.rotateX(-Math.PI / 2);
  const bg = beamGeo();
  const steel = new THREE.MeshLambertMaterial({ color: 0x3b434e });
  // ふちの線: 少し大きい BackSide の濃い面 (主人公のふちと同じ方式)。
  const steelRim = new THREE.MeshBasicMaterial({ color: 0x14181f, side: THREE.BackSide });
  const drops = [];
  for (let i = 0; i < MAX_DROPS; i++) {
    const g = new THREE.Group();
    const shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ color: 0x26221c, transparent: true, opacity: 0.3 })
    );
    shadow.position.y = 0.03;
    const beam = new THREE.Group();
    const rim = new THREE.Mesh(bg, steelRim);
    rim.scale.setScalar(1.07);
    const body = new THREE.Mesh(bg, steel);
    beam.add(rim, body);
    g.add(shadow, beam);
    g.visible = false;
    g.frustumCulled = false;
    scene.add(g);
    drops.push({ g, shadow, beam });
  }

  // --- 土けむり: 灰色の丸が広がり升って消える。1 本に 3 個分を事前確保 (計 12)。 ---
  // A07 2 周目: 平たい丸から「升る 3 次元のかたまり」に変えた (上からでも影と高さが出る)。
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  const dust = [];
  for (let i = 0; i < MAX_DUST; i++) {
    const m = new THREE.Mesh(
      puffGeo,
      new THREE.MeshBasicMaterial({
        color: i % 2 ? 0x8f8778 : 0x9a9284,
        transparent: true, opacity: 0,
      })
    );
    m.position.y = 0.1;
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    dust.push(m);
  }

  // --- 足もとの土けむりの輪 (平らに広がって消える)。1 本の鉄骨に 1 個 (計 4)。 ---
  // A07 3 周目: 升るかたまりあとに「床へ伝わる」一眼が読める様に足した。
  const dustRingGeo = new THREE.RingGeometry(0.72, 1, 32);
  dustRingGeo.rotateX(-Math.PI / 2);
  const dustRings = [];
  for (let i = 0; i < MAX_DROPS; i++) {
    const m = new THREE.Mesh(
      dustRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x8d8578, transparent: true, opacity: 0 })
    );
    m.position.y = 0.035;
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    dustRings.push(m);
  }

  // --- 着地の沈み (A07 4 周目): 落ちた鉄骨が土けむりの最初に床へ沈む所だけ見せる。
  // 土けむりより先に「着地 → 土けむり」の順が読める様に。4 本分を事前確保。 ---
  const landed = [];
  for (let i = 0; i < MAX_DROPS; i++) {
    const m = new THREE.Mesh(bg, steel);
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    landed.push(m);
  }

  return { mag, magFillR, magFillB, magRed, magBlue, magDash, magDash2, magEdge, pulses, drops, dust, dustRings, landed };
}

export function syncTools2(t, sim, now) {
  // --- 大きな磁石 (段が上がるほど輪と中身が濃くはっきり) ---
  const jlv = sim.tools.jisyaku;
  if (jlv > 0) {
    const ring = TOOLS.jisyaku.ring[jlv - 1];
    t.mag.visible = true;
    t.mag.position.set(sim.player.x, 0, sim.player.z);
    t.magRed.scale.set(ring, ring, 1);
    t.magBlue.scale.set(ring, ring, 1);
    t.magFillR.scale.set(ring * 0.97, ring * 0.97, 1);
    t.magFillB.scale.set(ring * 0.97, ring * 0.97, 1);
    // A07 4 周目: 外側の濃いふちの輪も輪の半径まで広げる。
    t.magEdge.scale.set(ring, ring, 1);
    t.magEdge.material.opacity = 0.4 + 0.06 * jlv;
    const op = 0.62 + 0.07 * jlv;              // 1 段 0.69 → 5 段 0.97
    const fop = 0.05 + 0.025 * jlv;
    t.magRed.material.opacity = op;
    t.magBlue.material.opacity = op;
    t.magFillR.material.opacity = fop;
    t.magFillB.material.opacity = fop * 1.4;   // 青極は少し濃く (赤極と分ける)
    // A07 2 周目: 破線の輪は段が上がるほど濃く・速く回る。
    // A07 3 周目: 破線も輪の半径へ広げる (前は小さいまま。5 段 6.4 で読めた)。
    t.magDash.scale.set(ring, 1, ring);
    t.magDash.rotation.y = now * (0.5 + 0.12 * jlv);
    t.magDash.material.opacity = 0.4 + 0.1 * jlv;
    // A07 3 周目: 内側の赤い破線は逆向きに回る。
    t.magDash2.scale.set(ring, 1, ring);
    t.magDash2.rotation.y = -now * (0.35 + 0.1 * jlv);
    t.magDash2.material.opacity = 0.3 + 0.08 * jlv;
    const fx = sim.magFx;
    // A07 4 周目: 当たる瞬間 (magFx の始め) に中身と破線がはっきり光る「働く」脈動。
    const boost = fx && fx.t > 0 ? fx.t : 0;   // 1 → 0 (当たるほど近い)
    if (boost > 0) {
      t.magRed.material.opacity = Math.min(1, op + 0.15 * boost);
      t.magBlue.material.opacity = Math.min(1, op + 0.15 * boost);
      t.magFillR.material.opacity = Math.min(1, fop + 0.08 * boost);
      t.magFillB.material.opacity = Math.min(1, fop * 1.4 + 0.1 * boost);
      t.magDash.material.opacity = Math.min(1, 0.4 + 0.1 * jlv + 0.25 * boost);
      t.magDash2.material.opacity = Math.min(1, 0.3 + 0.08 * jlv + 0.2 * boost);
      const bs = 1 + 0.05 * boost;
      t.magFillR.scale.x *= bs; t.magFillR.scale.y *= bs;
      t.magFillB.scale.x *= bs; t.magFillB.scale.y *= bs;
    }
    if (fx && fx.t > 0) {
      // 輪が 0 から輪の半径まで広がり、だんだん消える (1 秒)。2 枚目 (青) は 0.45 秒おくれ。
      const age = 1 - fx.t;
      for (let i = 0; i < 2; i++) {
        const a = age - i * 0.45;
        const p = t.pulses[i];
        if (a > 0 && a < 1) {
          p.visible = true;
          const pr = Math.max(0.01, ring * a);
          p.scale.set(pr, pr, 1);
          p.material.opacity = 0.55 * (1 - a);
        } else {
          p.visible = false;
        }
      }
    } else {
      t.pulses[0].visible = false;
      t.pulses[1].visible = false;
    }
  } else {
    t.mag.visible = false;
  }

  // --- 落ちる鉄骨 (影 → 0.5 秒後に H の形の鉄骨が落ちる → 土けむり) ---
  const tlv = sim.tools.tekkotsu;
  const drops = sim.drops || [];
  for (let i = 0; i < MAX_DROPS; i++) {
    const u = t.drops[i];
    const d = drops[i];
    if (d) {
      u.g.visible = true;
      u.g.position.set(d.x, 0, d.z);
      const f = Math.max(0, d.t) / 0.5;              // 1 → 0
      u.shadow.scale.set(d.r, 1, d.r);
      u.shadow.material.opacity = 0.22 + 0.33 * (1 - f) + 0.03 * (tlv - 1);   // 近づくほど濃い影
      // 段が上がるほど大きい (円の半径 d.r: 2 → 2.6)。
      const s = d.r / 2;
      // A07 3 周目: 落ちている間少し伸びる (動きが読める)。
      u.beam.scale.set(s, s * (1 + 0.18 * f), s);
      // A07 2 周目: 途中で消えず地面に着く所まで落ちる (前は y 1.2 で消えていた)。
      // 落ちている間少し回る (種の hash で向きを決める。毎コマ同じ形)。
      const dir = hash(Math.floor(d.x * 71 + d.z * 29), 3) < 0.5 ? -1 : 1;
      u.beam.position.y = 0.5 * s + 13 * f;
      u.beam.rotation.y = d.x * 3.1 + d.z * 1.7 + f * 1.2 * dir;
      u.beam.rotation.z = f * 0.3 * dir;
    } else {
      u.g.visible = false;
    }
  }

  // --- 土けむり (1 本に 3 個のかたまりが外へ広がりながら升って消える。0.35 秒) ---
  const dust = sim.dust || [];
  for (let i = 0; i < MAX_DUST; i++) {
    const u = t.dust[i];
    const d = dust[Math.floor(i / PUFFS)];
    if (d) {
      const k = i % PUFFS;
      u.visible = true;
      const f = Math.max(0, d.t) / 0.35;             // 1 → 0
      const seed = Math.floor(d.x * 97 + d.z * 31);
      const a = hash(seed, k) * Math.PI * 2;
      const dir = hash(seed, k + 7) < 0.5 ? -1 : 1;
      const off = d.r * (0.25 + 0.4 * (1 - f));      // 外へ広がる
      const s = d.r * (0.34 + 0.1 * k) * (1 + (1 - f) * 0.9);
      // A07 3 周目: 升りながら回り、かたまりの形も 1 個ごとに違う。
      u.rotation.y = a + (1 - f) * 2.2 * dir;
      u.scale.set(s, s * 0.55, s * (0.8 + 0.4 * hash(seed, k + 13)));
      u.position.set(d.x + Math.cos(a) * off, 0.1 + (1 - f) * 0.5, d.z + Math.sin(a) * off);
      u.material.opacity = 0.55 * f;
    } else {
      u.visible = false;
    }
  }

  // --- 足もとの土けむりの輪 (平らに広がって消える。0.35 秒) ---
  for (let i = 0; i < MAX_DROPS; i++) {
    const r = t.dustRings[i];
    const d = dust[i];
    if (d) {
      const age = 1 - Math.max(0, d.t) / 0.35;       // 0 → 1
      r.visible = true;
      const rr = Math.max(0.01, d.r * (0.45 + 1.25 * age));
      r.scale.set(rr, 1, rr);
      r.material.opacity = 0.38 * (1 - age);
    } else {
      r.visible = false;
    }
  }

  // --- 着地の沈み (土けむりの最初の 0.15 秒だけ。着地 → 土けむりの順が読める) ---
  for (let i = 0; i < MAX_DROPS; i++) {
    const m = t.landed[i];
    const d = dust[i];
    if (d && d.t > 0.2) {                       // age = 0.35 - t < 0.15
      const age = 0.35 - d.t;                  // 0 → 0.15
      const s = d.r / 2;
      m.visible = true;
      // 落ちた時の向き (drops の式と同じ基) から少し傾きながら床へ沈む。
      m.position.set(d.x, 0.5 * s - 0.75 * s * (age / 0.15), d.z);
      m.rotation.set(0, d.x * 3.1 + d.z * 1.7, 0.3 * (age / 0.15));
      m.scale.set(s, s * (1 - 0.25 * (age / 0.15)), s);
    } else {
      m.visible = false;
    }
  }
}
