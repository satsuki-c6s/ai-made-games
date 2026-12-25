// 庭の床の模様と床 (A05 2 周目: scenery.js から分けた。RULES 12 の 400 行守り)。
// 砂色の地面 + 明るい灰色の鉄板 + しま線 + 排水のふたを canvas で 1 枚作る。
// A05 4 周目: 鉄板を ART「4 四方」どおりの小さい升 (1 升 およそ 2 メートル) に細分化。
// 灰色を冷たくして砂色とはっきり分ける (大群でも床の絵が読める)。ふたの格子も作り直した。
// A05 5 周目: 砂地を四角いかたまりでなく丸い斑に。升ごとの明暗のゆらぎ。
// しま線と排水のふたにすりへりとさびの輪 ( painted された感)。庭の外の床にも斑。
// A05 6 周目: 砂の斑に風のさざなみと小石。anisotropy 8 (斜め視認ではっきり)。
import * as THREE from 'three';

// 決定的な擬似乱数(開いても同じ模様)。view なので sim に影響しない。
function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// 床の模様: canvas 2048 で作る(砂 + 鉄板の升 + しま線 + 排水のふた)。
// 1 升 = 2048/31 px = およそ 2 メートル (ART「4 四方で並び」)。 expansion joint は 4 升ごと。
function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const g = c.getContext('2d');
  const rnd = lcg(20261224);
  const N = 31;                 // 升の 1 辺の個数 (62 メートル / 2 メートル)
  const P = 2048 / N;           // 1 升の px
  // 砂色の地面と大きなうねり(明暗の斑)と小さな砂のぶつぶつ。
  g.fillStyle = '#a79f90';
  g.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 26; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(198,191,176,0.10)' : 'rgba(122,112,94,0.08)';
    g.beginPath();
    g.ellipse(rnd() * 2048, rnd() * 2048, 120 + rnd() * 280, 80 + rnd() * 180, rnd() * 3, 0, 7);
    g.fill();
  }
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(122,112,94,0.25)' : 'rgba(206,196,176,0.25)';
    g.beginPath(); g.arc(rnd() * 2048, rnd() * 2048, 1 + rnd() * 4, 0, 7); g.fill();
  }
  // 鉄板の升: 2 メートル ごとの小さい四角。砂色の地面は丸い斑 (四角いかたまりでなく)、
  // 升ごとの jitter でふちをやわらかくする (A05 5 周目)。
  const blobs = [];
  for (let i = 0; i < 10; i++) blobs.push([rnd() * 2048, rnd() * 2048, 80 + rnd() * 170]);
  const sandInf = (x, y) => {
    let v = 0;
    for (const [bx, by, br] of blobs) v = Math.max(v, 1 - Math.hypot(x - bx, y - by) / br);
    return v;
  };
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const x = i * P, y = j * P;
      const inf = sandInf(x + P / 2, y + P / 2) + (rnd() - 0.5) * 0.3;
      if (inf > 0.22) continue;   // 砂色の斑の中
      // 冷たい明るい灰色 (砂色 #a79f90 と差がつく。ART「床は明るい灰色と砂色」)。
      g.fillStyle = (i + j) % 2 ? '#c7c7bf' : '#b8b8b0';
      g.fillRect(x + 1.5, y + 1.5, P - 3, P - 3);
      // 升ごとの明暗のゆらぎ (張り替えられた感)。
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(88,86,78,0.05)';
      g.fillRect(x + 1.5, y + 1.5, P - 3, P - 3);
      g.save();
      g.beginPath(); g.rect(x + 1.5, y + 1.5, P - 3, P - 3); g.clip();
      // すれあと (明るい 2 本 + 暗い 1 本)。
      for (let s = 0; s < 3; s++) {
        g.strokeStyle = s < 2 ? 'rgba(255,255,255,0.08)' : 'rgba(70,64,52,0.09)';
        g.lineWidth = 3 + rnd() * 5;
        g.beginPath();
        const sx = x + rnd() * P, sy = y + rnd() * P;
        g.moveTo(sx, sy); g.lineTo(sx + 20 + rnd() * 40, sy + 8 + rnd() * 20);
        g.stroke();
      }
      // さびのはね (升のふち沿)。
      if (rnd() < 0.3) {
        g.fillStyle = 'rgba(154,90,56,0.18)';
        for (let s = 0; s < 2; s++) {
          g.beginPath();
          g.arc(x + (rnd() < 0.5 ? 4 + rnd() * 6 : P - 4 - rnd() * 6), y + rnd() * P, 2 + rnd() * 4, 0, 7);
          g.fill();
        }
      }
      // 砂の堆積: 升のふちに砂色のやわらかい blob。
      if (rnd() < 0.35) {
        g.fillStyle = 'rgba(167,159,144,0.45)';
        g.beginPath();
        g.ellipse(x + (rnd() < 0.5 ? 2 : P - 2), y + rnd() * P, 6 + rnd() * 10, 4 + rnd() * 6, 0, 0, 7);
        g.fill();
      }
      g.restore();
      // 斑のふち: 砂色が升にはみ込んでくるぶつぶつ (四角の境い目を読なくする)。
      if (inf > 0.02) {
        g.fillStyle = 'rgba(167,159,144,0.5)';
        for (let s = 0; s < 3; s++) {
          g.beginPath();
          g.ellipse(x + rnd() * P, y + rnd() * P, 3 + rnd() * 7, 2 + rnd() * 5, rnd() * 3, 0, 7);
          g.fill();
        }
      }
      // 升のふちとリベット 4 つ。
      g.strokeStyle = '#8f8e86';
      g.lineWidth = 2;
      g.strokeRect(x + 1.5, y + 1.5, P - 3, P - 3);
      g.fillStyle = '#84837c';
      for (const [rx, ry] of [[7, 7], [P - 7, 7], [7, P - 7], [P - 7, P - 7]]) {
        g.beginPath(); g.arc(x + rx, y + ry, 2.6, 0, 7); g.fill();
      }
    }
  }
  // A05 6 周目: 砂の斑に風のさざなみと小石 (斑の円ではさんで描く。鉄板の上にも少しはみ出す)。
  for (const [bx, by, br] of blobs) {
    g.save();
    g.beginPath(); g.arc(bx, by, br, 0, 7); g.clip();
    // さざなみ: 斑を横切る平行のうねり (明るい稜 + 暗い溝の 1 組)。
    for (let k = -3; k <= 3; k++) {
      const off = k * (br / 4.5);
      g.strokeStyle = k % 2 ? 'rgba(216,207,190,0.30)' : 'rgba(122,112,94,0.16)';
      g.lineWidth = 5 + rnd() * 4;
      g.beginPath();
      g.moveTo(bx - br, by + off);
      g.quadraticCurveTo(bx, by + off + br * 0.22, bx + br, by + off);
      g.stroke();
    }
    // 小石: 暗い点に明るい天辺 (上から読める粒)。
    for (let k = 0; k < 26; k++) {
      const a = rnd() * 7, d = rnd() * br * 0.92;
      const px = bx + Math.cos(a) * d, py = by + Math.sin(a) * d;
      const r = 2 + rnd() * 3;
      g.fillStyle = 'rgba(96,88,74,0.5)';
      g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
      g.fillStyle = 'rgba(226,218,200,0.55)';
      g.beginPath(); g.arc(px - r * 0.3, py - r * 0.35, r * 0.55, 0, 7); g.fill();
    }
    g.restore();
  }
  // expansion joint: 4 升 (8 メートル) ごとの太い継ぎ目。
  g.strokeStyle = '#7c7b74';
  g.lineWidth = 5;
  for (let k = 0; k <= N; k += 4) {
    g.beginPath(); g.moveTo(k * P, 0); g.lineTo(k * P, 2048); g.stroke();
    g.beginPath(); g.moveTo(0, k * P); g.lineTo(2048, k * P); g.stroke();
  }
  // 排水のふた 5 個 (格子の線と真ん中のくぼみつき)。まわりにさびの輪と砂の舞い。
  for (const [mx, my] of [[768, 768], [1320, 1400], [500, 1660], [1660, 520], [1024, 420]]) {
    g.strokeStyle = 'rgba(154,90,56,0.28)';
    g.lineWidth = 12;
    g.beginPath(); g.arc(mx, my, 56, 0, 7); g.stroke();
    for (let s = 0; s < 5; s++) {
      g.fillStyle = 'rgba(167,159,144,0.35)';
      g.beginPath();
      g.ellipse(mx + (rnd() - 0.5) * 130, my + (rnd() - 0.5) * 130, 14 + rnd() * 22, 8 + rnd() * 14, rnd() * 3, 0, 7);
      g.fill();
    }
    g.fillStyle = '#7d766a';
    g.beginPath(); g.arc(mx, my, 48, 0, 7); g.fill();
    g.strokeStyle = '#57514a';
    g.lineWidth = 5;
    g.beginPath(); g.arc(mx, my, 48, 0, 7); g.stroke();
    g.beginPath(); g.arc(mx, my, 34, 0, 7); g.stroke();
    // 格子: 横方向の平行線 (ふたの中で切る)。
    g.save();
    g.beginPath(); g.arc(mx, my, 34, 0, 7); g.clip();
    g.lineWidth = 4;
    for (let b = -3; b <= 3; b++) {
      g.beginPath(); g.moveTo(mx - 34, my + b * 9); g.lineTo(mx + 34, my + b * 9); g.stroke();
    }
    g.restore();
    // 真ん中のくぼみと bolt 4 つ。
    g.fillStyle = '#57514a';
    g.beginPath(); g.arc(mx, my, 8, 0, 7); g.fill();
    for (const a of [0.6, 2.2, 3.8, 5.4]) {
      g.beginPath(); g.arc(mx + Math.cos(a) * 41, my + Math.sin(a) * 41, 3, 0, 7); g.fill();
    }
  }
  // 黄色と黒のしま線 (端と、庭の真ん中の短い帯 2 本)。
  const band = 52;
  const hazard = (x, y, w, h) => {
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = '#e8b820'; g.fillRect(x, y, w, h);
    g.fillStyle = '#2b2b26';
    for (let s = x - h; s < x + w + h; s += 104) {
      g.beginPath();
      g.moveTo(s, y); g.lineTo(s + 52, y);
      g.lineTo(s + 52 - h, y + h); g.lineTo(s - h, y + h);
      g.fill();
    }
    // すりへれ: 暗いかけらと明るい擦れ (塗られた感。A05 5 周目)。
    for (let s = 0; s < (w * h) / 700; s++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(43,43,38,0.30)' : 'rgba(255,255,255,0.20)';
      g.fillRect(x + rnd() * w, y + rnd() * h, 2 + rnd() * 6, 2 + rnd() * 4);
    }
    g.restore();
  };
  hazard(0, 0, 2048, band); hazard(0, 2048 - band, 2048, band);
  hazard(0, 0, band, 2048); hazard(2048 - band, 0, band, 2048);
  hazard(192, 1000, 440, band);
  hazard(1510, 1240, band, 440);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;   // A05 6 周目: 始めの画面の斜め視認ではっきり (4 → 8)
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
  // 庭の外の砂色の地面(遠くの工場の下。遊びの範囲外)。頂点ごとに明暗の斑を付けて
  // 一様な面を読なくする (draw call は増やさない。A05 5 周目)。
  const og = new THREE.PlaneGeometry(500, 500, 24, 24);
  const rr = lcg(777);
  const base = new THREE.Color(0xb0a794);
  const cols = [];
  for (let i = 0; i < og.attributes.position.count; i++) {
    const v = 0.9 + rr() * 0.2;
    cols.push(base.r * v, base.g * v, base.b * v);
  }
  og.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const outer = new THREE.Mesh(og, new THREE.MeshLambertMaterial({ vertexColors: true }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.05;
  scene.add(outer);
}