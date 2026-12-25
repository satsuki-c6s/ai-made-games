// 門: 左右 2 つの式パネルの組。通った側で人数が変わる。
// 見た目の決まり (ART): 光る半透明の板 + 草花の枠 (つるの柱と花)。
// 3 周目 (回 98): 枠の「鳥居」読みを止める。直線の横棒 + 2 本の柱は
// 既存の物 (鳥居) に似るので、ART「似せないための決まり」により
// 左右非対称のしなる花のアーチ (つるの弓 + 先が巻くつる + 根のflare) に変えた。
// 4 周目 (回 109): 写真で「板が白いシミに見える」「花が遠くから青/赤だと
// 分からない」を確認 → 板の地色を濃く保ったまま中心を半透明 (alpha 0.72) にし、
// 板より大きい **additive の光の輪** を背后に置いて「光る」を輪郭で出す
// (ゆっくり脈打つ・周期 2.9 秒 = 1 秒に 3 回より遅い)。花は 13+4 輪に大きく。
// 当たりは青・外れは赤 (板と花と光)。式の字は太い白い字に濃いふちで遠くから読める。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isGoodOp } from './gatemath.js';
import { STAGES } from './stages.js';
import { colorize } from './geom.js';

export const OPS = { x: '×', '+': '+', '-': '-', '/': '÷' };
const GOOD = 0x3f7fe0;       // 当たり (青)
const BAD = 0xd94f4f;        // 外れ (赤)
const GOOD_GLOW = 0xa8ccff;  // 当たりの板の光るふち (明るい青)
const BAD_GLOW = 0xffa8a8;   // 外れの板の光るふち (明るい赤)
// 板の地色 (上ほど濃い・遠くからでも青/赤だと分かる濃さ)
// 3 周目 (回 76): 板をさらに濃く (白くかすむの prevention・alpha 0.8 とセット)
const GOOD_DEEP = 0x1e56b4;
const BAD_DEEP = 0xa82e2e;
const VINE = 0x4f7d33;       // つるの柱の濃い緑
const LEAF = 0x6f9e46;       // 葉と草の明るい緑
const CENTER = 0xffe97a;     // 花の中心の黄

function hexStr(n) {
  return '#' + n.toString(16).padStart(6, '0');
}

// 2 色の中間色 (板のグラデの途中 stop 用)
function mixHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const b2 = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | b2;
}

// 決定的な乱数 (同じ門は毎回同じ形)。
function rng(seed) {
  let s = (Math.abs(seed) * 9301 + 49297) % 233280;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

// 式の字: 太い白い字に濃いふち (遠くからでも読める大きさ)。
// canvas を大きくして字とふちをさらに太く (2 周目)。
function textTexture(str) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 384;
  const g = c.getContext('2d');
  g.font = 'bold 285px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 58;
  g.strokeStyle = '#12233c';   // 濃いふち (2 重でさらに太く)
  g.strokeText(str, 384, 200);
  g.strokeText(str, 384, 200);
  g.fillStyle = '#ffffff';
  g.fillText(str, 384, 200);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 光る半透明の板: 上ほど濃い地色 (遠くからでも青/赤) + 斜めの光の筋 +
// 光るふち (内側ほど薄くなる 3 重)。内側は半透明なので texture の alpha で濃さを変える。
// 4 周目 (回 109): 地色 stop を上へ寄せて (deep 0 / mid 0.5 / base 0.86 / gl 1)
// 板の大部分を濃い青/赤にし、ふちの光だけ明るい側に寄せる。中心の alpha は
// 0.8 → 0.72 (背景がうっすら抜ける = 半透明の板)。光の増しは背后の光の輪が担う。
function panelTexture(color, glow, deep) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 344;
  const g = c.getContext('2d');
  const base = hexStr(color);
  const gl = hexStr(glow);
  const dp = hexStr(deep);
  const grad = g.createLinearGradient(0, 0, 0, 344);
  grad.addColorStop(0, dp);
  grad.addColorStop(0.5, hexStr(mixHex(deep, color, 0.5)));
  grad.addColorStop(0.86, base);
  grad.addColorStop(1, gl);
  g.globalAlpha = 0.72;
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 344);
  // 斜めの光の筋 (光る板の気取り・薄く: 白くかすむの prevention)
  g.globalAlpha = 0.06;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(88, 344); g.lineTo(224, 0); g.lineTo(300, 0); g.lineTo(164, 344);
  g.closePath();
  g.fill();
  // 光るふち (内側ほど薄くなる 3 重)
  g.strokeStyle = gl;
  g.globalAlpha = 0.45;
  g.lineWidth = 48;
  g.strokeRect(30, 30, 452, 284);
  g.globalAlpha = 0.6;
  g.lineWidth = 22;
  g.strokeRect(14, 14, 484, 316);
  g.globalAlpha = 1;
  g.lineWidth = 12;
  g.strokeRect(6, 6, 500, 332);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 光る輪 (4 周目): 板より大きい additive の plane の背后に置く。板のふちの位置
// (texture で inset 約 20〜24px) で一番亮く、内外へ薄くなる。additive なので
// alpha がそのまま光の量 — 薄く保てば画面は白くならない (ART「ブルームは弱く」)。
function glowTexture(glow) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  const g = c.getContext('2d');
  g.strokeStyle = hexStr(glow);
  const rings = [
    [6, 0.06], [14, 0.12], [24, 0.18], [34, 0.10], [46, 0.05],
  ];
  for (const [inset, a] of rings) {
    g.globalAlpha = a;
    g.lineWidth = 12;
    g.strokeRect(inset, inset, 256 - inset * 2, 192 - inset * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// merge 用に non-index にして頂点色を付ける (色焼きは js/geom.js の colorize)。
function colored(geo, hex) {
  const ni = geo.index ? geo.toNonIndexed() : geo;
  return colorize(ni, hex);
}

// つるのアーチの曲線 (非対称の 2 次ベジェ): 左柱上 (-2.9, 5.3) → 右柱上 (2.9, 5.3)、
// 頂点は左寄り (-0.35, 6.2)。直線の枝ではなく「しなるつる」のシルエット。
function archPoint(t) {
  const mt = 1 - t;
  return {
    x: mt * mt * -2.9 + 2 * mt * t * -0.7 + t * t * 2.9,
    y: mt * mt * 5.3 + 2 * mt * t * 7.1 + t * t * 5.3,
  };
}

// 草花の枠: つるの柱 2 本 + しなるアーチ + 柱とアーチの葉 + 根の草 +
// 先が巻くつる (1 つの geometry・頂点色)。
function frameGeometry(rand) {
  const parts = [];
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  // 2 点の間の細いつる (open cylinder を向きを合わせて置く)
  const seg = (x0, y0, x1, y1, r0, r1, hex) => {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.max(0.01, Math.hypot(dx, dy));
    const c = new THREE.CylinderGeometry(r1, r0, len, 6, 1, true);
    dir.set(dx / len, dy / len, 0);
    quat.setFromUnitVectors(up, dir);
    c.applyQuaternion(quat);
    c.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
    parts.push(colored(c, hex));
  };
  // 柱: 根元が根のように広がり・上へ少し傾く (まっすぐな杭ではない)
  const post = (x) => {
    const p = new THREE.CylinderGeometry(0.24, 0.44, 5.4, 7);
    p.rotateZ(x < 0 ? -0.05 : 0.05);
    p.translate(x, 2.7, 0);
    parts.push(colored(p, VINE));
    const flare = new THREE.ConeGeometry(0.55, 0.7, 7);
    flare.translate(x, 0.35, 0);
    parts.push(colored(flare, VINE));
    // つるにまとわりつく葉 (柱の外側に向く)
    for (let i = 0; i < 10; i++) {
      const y = 0.55 + i * 0.52 + rand() * 0.2;
      const leaf = new THREE.ConeGeometry(0.3, 1.0, 4);
      leaf.scale(1, 1, 0.4);
      leaf.rotateZ((x < 0 ? 1 : -1) * (0.9 + rand() * 0.4));
      leaf.rotateY(rand() * Math.PI);
      leaf.translate(x + (x < 0 ? 0.36 : -0.36), y, (rand() - 0.5) * 0.2);
      parts.push(colored(leaf, LEAF));
    }
    // 根元の草
    for (let i = 0; i < 8; i++) {
      const blade = new THREE.ConeGeometry(0.16, 0.9 + rand() * 0.5, 4);
      blade.rotateZ((rand() - 0.5) * 0.7);
      blade.translate(x + (rand() - 0.5) * 0.7, 0.45, (rand() - 0.5) * 0.5);
      parts.push(colored(blade, LEAF));
    }
  };
  post(-2.9);
  post(2.9);
  // アーチ: 16 分割のしなるつる。根元ほど太く・頂点ほど細い
  const N = 16;
  const rAt = (t) => 0.13 + 0.09 * Math.abs(Math.cos(Math.PI * t));
  for (let i = 0; i < N; i++) {
    const a = archPoint(i / N), b = archPoint((i + 1) / N);
    seg(a.x, a.y, b.x, b.y, rAt(i / N), rAt((i + 1) / N), VINE);
  }
  // アーチの葉 (外へ・上下交互)
  for (let i = 0; i < N; i++) {
    const a = archPoint((i + 0.5) / N);
    const leaf = new THREE.ConeGeometry(0.22, 0.75, 4);
    leaf.scale(1, 1, 0.4);
    const side = i % 2 === 0 ? 1 : -1;
    leaf.rotateZ(side * (0.8 + rand() * 0.5) + (a.x < 0 ? -0.25 : 0.25));
    leaf.rotateY(rand() * Math.PI);
    leaf.translate(a.x, a.y + side * 0.16, (rand() - 0.5) * 0.15);
    parts.push(colored(leaf, LEAF));
  }
  // つるの先: アーチの両端から外へ下へ巻く (伸びるつるの巻芯・非対称)
  const tendril = (x0, y0, s) => {
    const cx = x0, cy = y0 - 0.3;
    let px = x0, py = y0;
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI;
      const R = 0.3 * (1 - 0.55 * (k / 5));
      const nx = cx + s * R * Math.sin(ang);
      const ny = cy + R * Math.cos(ang);
      seg(px, py, nx, ny, Math.max(0.025, 0.07 - k * 0.01), Math.max(0.02, 0.06 - k * 0.01), VINE);
      px = nx; py = ny;
    }
  };
  tendril(-2.95, 5.35, -1);
  tendril(2.95, 5.35, 1);
  return mergeGeometries(parts);
}

// 花 1 輪: 花びら 5 枚 + 中心。花びらと中心を分けて返す (色が違う)。
// 3 周目 (回 76): 花びらと中心をさらに大きく (門まで 45 でも青/赤の花だと分かる)。
function flowerParts(scale) {
  const petals = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const p = new THREE.IcosahedronGeometry(0.3 * scale, 0);
    p.scale(1, 0.55, 1);
    p.translate(Math.cos(a) * 0.4 * scale, 0, Math.sin(a) * 0.4 * scale);
    petals.push(p);
  }
  const center = new THREE.IcosahedronGeometry(0.24 * scale, 0);
  return { petals, center };
}

// 門 1 つ分の花の場所: アーチにのる 13 輪・柱の上 2 輪・根元 2 輪。
// 花は直線の枝の上ではなくしなるアーチの曲線に乗る (回 98)。
// 4 周目 (回 109): 輪数を 9 → 13・大きさも一段上げる (門まで 45 で
// 「青い門/赤い門」が花でも読める量に)。
function flowerSpots(rand) {
  const spots = [];
  for (let i = 0; i < 13; i++) {
    const t = 0.05 + (i / 12) * 0.9;
    const p = archPoint(t);
    spots.push({ x: p.x + (rand() - 0.5) * 0.2, y: p.y + 0.34, z: (rand() - 0.5) * 0.2, s: 1.15 + rand() * 0.4 });
  }
  spots.push({ x: -2.9, y: 5.6, z: 0, s: 1.5 });
  spots.push({ x: 2.9, y: 5.6, z: 0, s: 1.5 });
  spots.push({ x: -3.4, y: 0.95, z: 0.15, s: 1.4 });
  spots.push({ x: 3.4, y: 0.95, z: 0.15, s: 1.4 });
  return spots;
}

function buildGate(side, spec, groupId) {
  const good = isGoodOp(spec.op);
  const color = good ? GOOD : BAD;
  const glow = good ? GOOD_GLOW : BAD_GLOW;
  const cx = side === 'left' ? -3 : 3;
  const group = new THREE.Group();
  group.position.set(cx, 0, 0);
  const rand = rng(groupId * 7 + (side === 'left' ? 1 : 2));

  // 草花の枠 (つるの柱 + 葉 + 草・頂点色 1 mesh)
  const frame = new THREE.Mesh(
    frameGeometry(rand),
    new THREE.MeshLambertMaterial({ vertexColors: true })
  );
  group.add(frame);

  // 花 (花びら = 当たり青/外れ赤・中心 = 黄。それぞれ 1 mesh)
  const spots = flowerSpots(rand);
  const petalParts = [];
  const centerParts = [];
  for (const sp of spots) {
    const f = flowerParts(sp.s);
    for (const p of f.petals) { p.translate(sp.x, sp.y, sp.z); petalParts.push(p); }
    f.center.translate(sp.x, sp.y, sp.z);
    centerParts.push(f.center);
  }
  const petals = new THREE.Mesh(
    mergeGeometries(petalParts),
    new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.45 })
  );
  const centers = new THREE.Mesh(
    mergeGeometries(centerParts),
    new THREE.MeshLambertMaterial({ color: CENTER })
  );
  group.add(petals, centers);

  // 光る半透明の板 (ふちが光る・上ほど濃い地色で遠くからでも青/赤)
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(6.0, 4.6),
    new THREE.MeshBasicMaterial({
      map: panelTexture(color, glow, good ? GOOD_DEEP : BAD_DEEP), transparent: true,
      side: THREE.DoubleSide, depthWrite: false,
    })
  );
  panel.position.set(0, 2.5, 0);
  group.add(panel);

  // 式の字 (太い白い字に濃いふち・遠くから読める大きさ)
  // 3 周目 (回 76): 字の canvas は回 43 のまま (読了性は点検で確か済み) が、
  // 板を一段大きくして画面での字を一段太く見せる。
  const text = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 3.3),
    new THREE.MeshBasicMaterial({ map: textTexture(OPS[spec.op] + spec.v), transparent: true, depthWrite: false })
  );
  text.position.set(0, 2.6, 0.12);
  group.add(text);

  // 光る輪 (4 周目): 板の背后・additive・ゆっくり脈打つ (update で opacity)
  const glowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 5.8),
    new THREE.MeshBasicMaterial({
      map: glowTexture(glow), transparent: true, opacity: 0.34,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
  );
  glowMesh.position.set(0, 2.5, -0.06);
  group.add(glowMesh);

  group.userData = { groupId, side, good, glow: glowMesh };
  return group;
}

export function createGateManager(scene) {
  const pairs = [];
  let nextId = 100;

  function reset(stage) {
    for (const g of pairs) scene.remove(g);
    pairs.length = 0;
    const s = Math.max(1, Math.floor(stage) || 1);
    const layout = STAGES[(s - 1) % STAGES.length].gates;
    for (const L of layout) {
      const group = new THREE.Group();
      group.position.z = L.z;
      group.add(buildGate('left', L.left, nextId));
      group.add(buildGate('right', L.right, nextId));
      group.userData = { id: nextId++, z: L.z, left: L.left, right: L.right, passed: false };
      scene.add(group);
      pairs.push(group);
    }
  }

  function update(squadZ, squadX, onPass, time) {
    const t = time || 0;
    for (const g of pairs) {
      if (!g.visible) continue;
      // 光る輪がゆっくり呼吸する (周期 2.9 秒・門ごとに位相をずらす。
      // 1 秒に 3 回より遅い = 画面の明かりの激しい変化の決まりの内)
      const op = 0.3 + 0.1 * Math.sin(t * 2.2 + g.userData.id * 0.7);
      for (const gate of g.children) {
        if (gate.userData.glow) gate.userData.glow.material.opacity = op;
      }
      const d = g.userData;
      if (d.passed) continue;
      if (squadZ <= d.z) {
        d.passed = true;
        const side = squadX < 0 ? 'left' : 'right';
        onPass(d, side);
        g.visible = false;   // もう片方も含めて消える
      }
    }
  }

  function ahead(squadZ) {
    return pairs
      .filter((g) => !g.userData.passed)
      .map((g) => ({
        id: g.userData.id,
        ahead: squadZ - g.userData.z,
        left: { ...g.userData.left },
        right: { ...g.userData.right },
      }))
      .sort((a, b) => a.ahead - b.ahead);
  }

  return { reset, update, ahead };
}
