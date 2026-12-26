// 庭の床の模様と床 (011: 模様を全部書き直した)。
// 絵本のような床: 大きな色の面 (市松の板 + 青い十字の通路 + まん中の歯車の広場 +
// 四すみの別の絵の区画) と、白い線だけ。さび・斑・小石・すれあと・排水のふたは無い。
// canvas 4096 角。まん中を原点、1 メートル = 幅 / 62 の目盛り (x は右、z は手前)。
import * as THREE from 'three';

// 決定的な擬似乱数(開いても同じ模様)。view なので sim に影響しない。
function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// 床の模様: canvas 4096 で 1 枚作る (まん中を原点。1 m = 4096/62 px)。
function groundTexture() {
  const SIZE = 4096;
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  const S = SIZE / 62;                 // 1 メートルの px
  const X = (x) => (x + 31) * S;       // world x → canvas px (右)
  const Z = (z) => (z + 31) * S;       // world z → canvas px (手前 = 下)
  const rnd = lcg(20261225);
  const line = (x1, y1, x2, y2) => {
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  };

  // 1. 全面 + 4 メートル角の市松の板 + すき間の線。
  g.fillStyle = '#cbbd98';
  g.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i * 4 < 62; i++) {
    for (let j = 0; j * 4 < 62; j++) {
      g.fillStyle = (i + j) % 2 ? '#d0c39f' : '#c6b892';
      g.fillRect(X(-31 + i * 4), Z(-31 + j * 4), 4 * S, 4 * S);
    }
  }
  g.strokeStyle = '#b3a684';
  g.lineWidth = 0.08 * S;
  for (let k = 0; k * 4 <= 60; k++) {
    line(X(-31 + k * 4), 0, X(-31 + k * 4), SIZE);
    line(0, Z(-31 + k * 4), SIZE, Z(-31 + k * 4));
  }

  // 2. 十字の通路 (x -5〜5 と z -5〜5)。ふちから 0.35 内に白い線、
  //    帯のまん中に白い破線 (長さ 1.6・すき間 1.6)。まん中から 9 より内側には破線を引かない。
  g.fillStyle = '#97bfca';
  g.fillRect(X(-5), 0, 10 * S, SIZE);
  g.fillRect(0, Z(-5), SIZE, 10 * S);
  g.strokeStyle = '#f4f1e6';
  g.lineWidth = 0.22 * S;
  for (const t of [-4.65, 4.65]) {
    line(X(t), 0, X(t), SIZE);         // 縦の帯のふち
    line(0, Z(t), SIZE, Z(t));         // 横の帯のふち
  }
  g.lineWidth = 0.2 * S;
  for (let s = 9; s + 1.6 <= 31; s += 3.2) {
    line(X(0), Z(s), X(0), Z(s + 1.6));        // 縦の帯のまん中 (手前側)
    line(X(0), Z(-s), X(0), Z(-s - 1.6));      // 縦の帯 (奥側)
    line(X(s), Z(0), X(s + 1.6), Z(0));        // 横の帯 (右)
    line(X(-s), Z(0), X(-s - 1.6), Z(0));      // 横の帯 (左)
  }

  // 3. 横断歩道: 4 本の通路の、まん中から 9.2〜11.6 の所に、通路の向きにのびた
  //    白い棒 (幅 0.7・すき間 0.7) を通路の幅いっぱいに並べる。
  g.fillStyle = '#f4f1e6';
  for (const sgn of [1, -1]) {
    const a0 = sgn > 0 ? 9.2 : -11.6;  // 通路の向き (z) にのびる範囲
    for (let k = 0; k < 7; k++) {
      const b = -4.55 + k * 1.4;       // 横断方向 (x) の棒の左ふち (7 本・まん中)
      g.fillRect(X(b), Z(a0), 0.7 * S, 2.4 * S);          // 縦の通路
      g.fillRect(X(a0), Z(b), 2.4 * S, 0.7 * S);          // 横の通路
    }
  }

  // 4. まん中の広場: 半径 7.4 の円 + 白い輪 (6.7〜7.0) + 大きな歯車の絵。
  g.fillStyle = '#d9cba4';
  g.beginPath(); g.arc(X(0), Z(0), 7.4 * S, 0, 7); g.fill();
  g.strokeStyle = '#f4f1e6';
  g.lineWidth = 0.3 * S;
  g.beginPath(); g.arc(X(0), Z(0), 6.85 * S, 0, 7); g.stroke();
  // 歯車: 歯 10 枚・根もと 4.4・歯の先 5.3・まん中の穴 1.8。
  g.fillStyle = '#7fb2bf';
  g.beginPath(); g.arc(X(0), Z(0), 4.4 * S, 0, 7); g.fill();
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5;
    const pts = [[a - 0.21, 4.4], [a + 0.21, 4.4], [a + 0.14, 5.3], [a - 0.14, 5.3]];
    g.beginPath();
    for (let n = 0; n < 4; n++) {
      const px = X(0) + Math.cos(pts[n][0]) * pts[n][1] * S;
      const py = Z(0) + Math.sin(pts[n][0]) * pts[n][1] * S;
      if (n === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.fill();
  }
  g.fillStyle = '#d9cba4';
  g.beginPath(); g.arc(X(0), Z(0), 1.8 * S, 0, 7); g.fill();

  // 5. 四すみの区画 (中心 (±18, ±18)・13 × 13・角丸 1)。1 つずつ違う絵。
  const rrect = (cx, cz, w, h, r) => {
    const x = X(cx - w / 2), y = Z(cz - h / 2);
    g.beginPath();
    g.moveTo(x + r * S, y);
    g.arcTo(x + w * S, y, x + w * S, y + h * S, r * S);
    g.arcTo(x + w * S, y + h * S, x, y + h * S, r * S);
    g.arcTo(x, y + h * S, x, y, r * S);
    g.arcTo(x, y, x + w * S, y, r * S);
    g.closePath();
  };
  // 左の奥: 青い駐車場 (白い線の車を置く枠 4 つ・それぞれ 2.8 × 6)。
  g.fillStyle = '#7fa9d6';
  rrect(-18, -18, 13, 13, 1); g.fill();
  g.strokeStyle = '#f4f1e6';
  g.lineWidth = 0.15 * S;
  for (let k = 0; k < 4; k++) {
    g.strokeRect(X(-23.6 + k * 2.8), Z(-21), 2.8 * S, 6 * S);
  }
  // 右の奥: 黄地に、ふちへ黄 #ffc93c と濃い灰紫 #4a4453 の斜めじま (幅 0.9)。
  g.save();
  rrect(18, -18, 13, 13, 1); g.clip();
  g.fillStyle = '#e6c35c';
  g.fillRect(X(11.5), Z(-24.5), 13 * S, 13 * S);
  g.lineWidth = 0.9 * S;
  for (let s = -13, n = 0; s < 13; s += 0.9, n++) {
    g.strokeStyle = n % 2 ? '#ffc93c' : '#4a4453';
    line(X(11.5 + s), Z(-24.5), X(11.5 + s + 13), Z(-24.5 + 13));
  }
  // 中の黄地を戻す (じまはふちへ)。
  g.fillStyle = '#e6c35c';
  rrect(18, -18, 9.4, 9.4, 0.6); g.fill();
  g.restore();
  // 左の手前: 緑地に白い太い字の大きな「1」(高さ 8)。
  g.fillStyle = '#93c06e';
  rrect(-18, 18, 13, 13, 1); g.fill();
  // 右の手前: 朱地に白い太い字の大きな「2」(高さ 8)。
  g.fillStyle = '#e39a83';
  rrect(18, 18, 13, 13, 1); g.fill();
  g.fillStyle = '#f4f1e6';
  g.font = 'bold ' + Math.round(11 * S) + 'px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('1', X(-18), Z(18));
  g.fillText('2', X(18), Z(18));

  // 6. 場のふち (柵 ±31 の内側 1.5 メートル): 黄と濃い灰紫の斜めじま (1 本 1.2 メートル)。
  const hazard = (x, z, w, h) => {
    g.save();
    g.beginPath(); g.rect(X(x), Z(z), w * S, h * S); g.clip();
    g.fillStyle = '#ffc93c';
    g.fillRect(X(x), Z(z), w * S, h * S);
    g.strokeStyle = '#4a4453';
    g.lineWidth = 1.2 * S;
    const d = Math.max(w, h);
    for (let s = -d; s < d; s += 2.4) {
      line(X(x + s), Z(z), X(x + s + d), Z(z + d));
    }
    g.restore();
  };
  hazard(-29.5, -29.5, 59, 1.2);       // 奥
  hazard(-29.5, 28.3, 59, 1.2);        // 手前
  hazard(-29.5, -28.3, 1.2, 56.6);     // 左
  hazard(28.3, -28.3, 1.2, 56.6);      // 右

  // 7. タイヤのあと: 太さ 0.28 の 2 本 1 組の曲線を 6 組 (うすい。種つき乱数)。
  g.strokeStyle = 'rgba(90,70,60,0.07)';
  g.lineWidth = 0.28 * S;
  g.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    const x0 = (rnd() - 0.5) * 48, z0 = (rnd() - 0.5) * 48;
    const a = rnd() * Math.PI * 2, len = 8 + rnd() * 10;
    const bend = (rnd() - 0.5) * 6;
    const x1 = x0 + Math.cos(a) * len, z1 = z0 + Math.sin(a) * len;
    const mx = (x0 + x1) / 2 - Math.sin(a) * bend;
    const mz = (z0 + z1) / 2 + Math.cos(a) * bend;
    for (const off of [-0.65, 0.65]) {  // 2 本 1 組 (はば 1.3)
      const nx = -Math.sin(a) * off, nz = Math.cos(a) * off;
      g.beginPath();
      g.moveTo(X(x0 + nx), Z(z0 + nz));
      g.quadraticCurveTo(X(mx + nx), Z(mz + nz), X(x1 + nx), Z(z1 + nz));
      g.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;   // 斜め視認ではっきり
  return tex;
}

export function buildGround(scene) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(62, 62),
    new THREE.MeshLambertMaterial({ map: groundTexture() })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  // 庭の外の地面: 芝生の緑。頂点ごとに明暗のゆらぎ ±4% (draw call は増やさない)。
  const og = new THREE.PlaneGeometry(500, 500, 24, 24);
  const rr = lcg(777);
  const base = new THREE.Color(0x86c25c);
  const cols = [];
  for (let i = 0; i < og.attributes.position.count; i++) {
    const v = 0.96 + rr() * 0.08;
    cols.push(base.r * v, base.g * v, base.b * v);
  }
  og.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const outer = new THREE.Mesh(og, new THREE.MeshLambertMaterial({ vertexColors: true }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.05;
  scene.add(outer);
}