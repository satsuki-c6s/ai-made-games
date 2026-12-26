// 港の岸の床 (032・033a): 石の板の床・岸のふち・岸の壁・杭・タイヤ・
// 外側の地面 (北と南。033a で柵の外に地面をのばす)。
// 床の模様は CanvasTexture 2048 角 1 枚 (x -16〜22・z -31〜31 をのばして写す)。
// buildQuay(group) は build のとき 1 回だけ動く (毎コマ新品を作らない)。
import * as THREE from 'three';
import { mergeGeoms } from '../geom.js';

// 決定的な擬似乱数 (開いても同じ模様)。view なので sim に影響しない。
function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// 岸の床の模様: canvas 2048 角 1 枚。x -16〜22 (38 メートル) を幅いっぱいに、
// z -31〜31 (62 メートル) を高さいっぱいに写す (px/メートルは x と z で違う)。
function quayTexture() {
  const SIZE = 2048;
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  const SX = SIZE / 38;                 // x 方向の 1 メートルの px
  const SZ = SIZE / 62;                 // z 方向の 1 メートルの px
  const X = (x) => (x + 16) * SX;       // world x → canvas px (右)
  const Z = (z) => (z + 31) * SZ;       // world z → canvas px (手前 = 下)
  const rnd = lcg(20261225);
  const line = (x1, y1, x2, y2) => {
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  };

  // 1. 大きな石の板 4 × 4 メートル。2 色を市松ではなくばらばらに。
  g.fillStyle = '#d3b88e';
  g.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i * 4 < 38; i++) {
    for (let j = 0; j * 4 < 62; j++) {
      g.fillStyle = rnd() < 0.5 ? '#dcc49c' : '#d3b88e';
      g.fillRect(X(-16 + i * 4), Z(-31 + j * 4),
        Math.min(4, 38 - i * 4) * SX, Math.min(4, 62 - j * 4) * SZ);
    }
  }
  // 目地 (幅 0.08)。
  g.strokeStyle = '#b99c74';
  g.lineWidth = 0.08 * SX;
  for (let k = 0; k * 4 <= 38; k++) line(X(-16 + k * 4), 0, X(-16 + k * 4), SIZE);
  for (let k = 0; k * 4 <= 62; k++) line(0, Z(-31 + k * 4), SIZE, Z(-31 + k * 4));
  // 板ごとの角に、小さな明るい線 (L の形)。
  g.strokeStyle = 'rgba(255,244,214,0.55)';
  g.lineWidth = 0.07 * SX;
  for (let i = 0; i * 4 < 38; i++) {
    for (let j = 0; j * 4 < 62; j++) {
      const x = -16 + i * 4 + 0.18, z = -31 + j * 4 + 0.18;
      line(X(x), Z(z), X(x + 0.55), Z(z));
      line(X(x), Z(z), X(x), Z(z + 0.55));
    }
  }

  // 2. 水のしみ (海の近く・少し濃い丸い形・濃さ 12%) を 14 個。
  g.fillStyle = 'rgba(70,55,40,0.12)';
  for (let k = 0; k < 14; k++) {
    const x = 12 + rnd() * 9, z = (rnd() - 0.5) * 58, r = 0.5 + rnd() * 1.1;
    g.beginPath(); g.ellipse(X(x), Z(z), r * SX, r * SZ, 0, 0, 7); g.fill();
  }

  // 3. コンテナ置き場 (左の青い面。角丸。白い番号「1」「2」「3」「4」を大きく)。
  const rrect = (x, z, w, h, r) => {
    const px = X(x), py = Z(z);
    g.beginPath();
    g.moveTo(px + r * SX, py);
    g.arcTo(px + w * SX, py, px + w * SX, py + h * SZ, r * SX);
    g.arcTo(px + w * SX, py + h * SZ, px, py + h * SZ, r * SX);
    g.arcTo(px, py + h * SZ, px, py, r * SX);
    g.arcTo(px, py, px + w * SX, py, r * SX);
    g.closePath();
  };
  g.fillStyle = '#86b4c9';
  rrect(-15.7, -30.7, 6.4, 61.4, 0.6); g.fill();
  g.fillStyle = '#f6f2e8';
  g.font = 'bold ' + Math.round(6.5 * SZ) + 'px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let k = 0; k < 4; k++) g.fillText(String(k + 1), X(-12.5), Z(-23.25 + k * 15.5));

  // 4. クレーンのレール 2 本 (x = -4 と 6)。枕木 → 濃い線 2 本ずつ。
  g.fillStyle = '#8a7a66';
  for (const rx of [-4, 6]) {
    for (let z = -30.5; z <= 30.5; z += 1.5) {
      g.fillRect(X(rx - 1.05), Z(z - 0.12), 2.1 * SX, 0.24 * SZ);
    }
  }
  g.strokeStyle = '#7a6a58';
  g.lineWidth = 0.13 * SX;
  for (const rx of [-4, 6]) {
    line(X(rx - 0.7), 0, X(rx - 0.7), SIZE);
    line(X(rx + 0.7), 0, X(rx + 0.7), SIZE);
  }

  // 5. 白い矢印 (海 = +x を向く。z = -20・0・20。長さ 5)。
  g.fillStyle = '#f8f2e2';
  for (const z of [-20, 0, 20]) {
    g.fillRect(X(9), Z(z - 0.18), 3.6 * SX, 0.36 * SZ);   // 軸
    g.beginPath();                                         // さき (+x)
    g.moveTo(X(12.4), Z(z - 0.62));
    g.lineTo(X(14), Z(z));
    g.lineTo(X(12.4), Z(z + 0.62));
    g.closePath(); g.fill();
  }

  // 6. 岸のふちの斜めのしま (黄 #ffc83a と濃い #4a3f4a。x 19.6〜20.8)。
  g.save();
  g.beginPath(); g.rect(X(19.6), 0, 1.2 * SX, SIZE); g.clip();
  g.fillStyle = '#ffc83a';
  g.fillRect(X(19.6), 0, 1.2 * SX, SIZE);
  g.strokeStyle = '#4a3f4a';
  g.lineWidth = 0.7 * SZ;
  for (let s = -62; s < 62; s += 1.4) {
    line(X(19.6), Z(s), X(20.8), Z(s + 1.2));
  }
  g.restore();

  // 7. 岸のふちの白い石 (x 20.8〜22。上は箱おおうが、下地も塗る)。
  g.fillStyle = '#f6ead0';
  g.fillRect(X(20.8), 0, 1.2 * SX, SIZE);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;   // 斜め視認ではっきり
  return tex;
}

// 外側の地面 (033a): 北 (z -31〜-75) と南 (z 31〜60)・x -60〜22。
// 遊ぶ床と同じ色 #dba968 で床より 0.02 低い。境には白い線 (はば 0.35) と
// 低い黄色の車止め (高さ 0.4・長さ 2・3.5 メートルおき)。倉庫の前には
// 明るい影 (#c08f52 のだ円)。combine して 1 つの mesh にする。
function outerGeo() {
  const p = [];
  const n = new THREE.PlaneGeometry(82, 44);
  n.rotateX(-Math.PI / 2); n.translate(-19, -0.02, -53);
  p.push({ g: n, c: 0xdba968 });
  const s = new THREE.PlaneGeometry(82, 29);
  s.rotateX(-Math.PI / 2); s.translate(-19, -0.02, 45.5);
  p.push({ g: s, c: 0xdba968 });
  for (const z of [-31, 31]) {
    const l = new THREE.PlaneGeometry(82, 0.35);
    l.rotateX(-Math.PI / 2); l.translate(-19, 0.01, z);
    p.push({ g: l, c: 0xfff0d0 });
    for (let x = -59; x <= 21; x += 3.5) {
      const b = new THREE.BoxGeometry(2, 0.4, 0.35);
      b.translate(x, 0.18, z);
      p.push({ g: b, c: 0xffc21f });
    }
  }
  for (const x of [-8, 8]) {
    const e = new THREE.CircleGeometry(1, 20);
    e.rotateX(-Math.PI / 2); e.scale(5.5, 1, 1.8); e.translate(x, -0.01, -34);
    p.push({ g: e, c: 0xc08f52 });
  }
  return mergeGeoms(p);
}

export function buildQuay(group) {
  // 床 (x -16〜22・z -31〜31。y = 0)。
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 62),
    new THREE.MeshLambertMaterial({ map: quayTexture() })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(3, 0, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // 外側の地面 (033a: 北と南。床より 0.02 低い)。
  const outer = new THREE.Mesh(outerGeo(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  outer.receiveShadow = true;
  group.add(outer);

  // 岸のふちの白い石: 0.18 だけ高くする (箱 1.2 × 0.18 × 62)。
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.18, 62),
    new THREE.MeshLambertMaterial({ color: 0xf6ead0 })
  );
  edge.position.set(21.4, 0.09, 0);
  edge.castShadow = true; edge.receiveShadow = true;
  group.add(edge);

  // 岸の壁 (x = 22・y 0〜-3)。
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 3, 62),
    new THREE.MeshLambertMaterial({ color: 0xa98f70 })
  );
  wall.position.set(22, -1.5, 0);
  group.add(wall);

  // 船をつなぐ杭 (x = 21.7・6 メートルおき・黄・高さ 0.55・きのこの形)。
  // ふちの箱の上 (y 0.18) から。combine して 1 つの mesh にする。
  const posts = [];
  for (let z = -30; z <= 30; z += 6) {
    const post = new THREE.CylinderGeometry(0.07, 0.1, 0.42, 10);
    post.translate(21.7, 0.18 + 0.21, z);
    posts.push({ g: post });
    const cap = new THREE.SphereGeometry(0.14, 10, 8);
    cap.scale(1, 0.7, 1);
    cap.translate(21.7, 0.18 + 0.42, z);
    posts.push({ g: cap });
  }
  const bollards = new THREE.Mesh(
    mergeGeoms(posts),
    new THREE.MeshLambertMaterial({ color: 0xffc83a })
  );
  bollards.castShadow = true;
  group.add(bollards);

  // 壁のタイヤ (海側・6 メートルおき)。033a: #5d5470 (まん中の穴は #8a7f9a)。
  // emissive は頂点色の 0.25 倍 (光が当たらない面が暗くなりすぎないように)。
  // three r187 では vColor が vec4 なので vColor.rgb を掛ける (vec3 × vec4 は
  // コンパイルエラー: 033a の点検で落ちた所)。combine して 1 つの mesh にする。
  const tires = [];
  for (let z = -30; z <= 30; z += 6) {
    const t = new THREE.TorusGeometry(0.32, 0.11, 8, 18);
    t.rotateY(Math.PI / 2);
    t.translate(22.28, -0.8, z);
    tires.push({ g: t, c: 0x5d5470 });
    const hole = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12);
    hole.rotateZ(Math.PI / 2);
    hole.translate(22.28, -0.8, z);
    tires.push({ g: hole, c: 0x8a7f9a });
  }
  const tireMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  tireMat.emissive.setRGB(0.25, 0.25, 0.25);
  tireMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec3 totalEmissiveRadiance = emissive;',
      'vec3 totalEmissiveRadiance = emissive * vColor.rgb;');
  };
  group.add(new THREE.Mesh(mergeGeoms(tires), tireMat));

  return {};
}