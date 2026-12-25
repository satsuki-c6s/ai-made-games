// canvas 模様ライブラリ (ART「質感」): 草・土・岩の層・木の橋の板・石の道・
// 塔の石・木・帆布・金属 (Brushed)・roughness の揺らぎ (roughnessMap)・
// 法線模様 (normalFromTexture: 色模様と同じ canvas の明度から Sobel で作る)。
// three + document だけに依存するので node の抜き出しテストできる (smoke / test_towers / test_textures)。
// 色模様は sRGB。roughnessMap と normalMap はリニア (colorSpace を触らない = 既定の NoColorSpace)。
// I31 3 周目: 模様を 128 → 256 へ上げて密度を保ちつつ細かくし、同じ canvas から
// 法線模様を作る (ひび・板目・石畳の目地・研ぎ目が光の当たりで読める)。
import * as THREE from 'three';

const R = (a, b) => a + Math.random() * (b - a);

export function canvasTex(w, h, draw, repeat) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ---- 草 (島の上面): 苔緑の地 + 明暗の团 + 3 階調の草の房 + 草先の光 + 土が見える斑 ----
export function grassTexture(repeat) {
  return canvasTex(256, 256, (g, w, h) => {
    const S = w / 128;
    g.fillStyle = '#7fa860'; g.fillRect(0, 0, w, h);
    // 明暗の团 (刈り跡の感じ)
    for (let i = 0; i < 40; i++) {
      const x = R(0, w), y = R(0, h), r = R(8, 26) * S;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, Math.random() < 0.5 ? 'rgba(160,196,120,0.20)' : 'rgba(84,116,64,0.20)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // 草の房: 短い葉のストローク (少し傾く)。密度は 128 のまま (本数 ×4 = 面積 ×4)
    const blades = ['#6d9450', '#8cb56c', '#5d8247', '#93bd72', '#79a05a'];
    for (let i = 0; i < 2600; i++) {
      const x = R(0, w), y = R(0, h);
      const len = R(2.5, 5.5) * S, lean = R(-1.6, 1.6) * S;
      g.strokeStyle = blades[(Math.random() * blades.length) | 0];
      g.globalAlpha = R(0.35, 0.8);
      g.lineWidth = R(0.8, 1.6) * S;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - len); g.stroke();
    }
    // 草先の光 (夕焼け側が当たる細い明るい線)
    g.globalAlpha = 1;
    for (let i = 0; i < 700; i++) {
      const x = R(0, w), y = R(0, h);
      g.strokeStyle = 'rgba(186,214,146,0.55)';
      g.globalAlpha = R(0.15, 0.4);
      g.lineWidth = 0.7 * S;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + R(-1.2, 1.2) * S, y - R(2, 4.5) * S); g.stroke();
    }
    // 斑 (土が見える所 + 暗い草)
    g.globalAlpha = 1;
    for (let i = 0; i < 240; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(93,130,71,0.35)' : 'rgba(138,116,96,0.22)';
      g.beginPath(); g.arc(R(0, w), R(0, h), R(0.8, 2.4) * S, 0, 7); g.fill();
    }
  }, repeat);
}

// ---- 土 (島の土の層): 明度違いの水平帯 (波打つ境界) + 小石 + 細かいひび + 砂の粒 ----
export function soilTexture(repeat) {
  return canvasTex(256, 256, (g, w, h) => {
    const S = w / 128;
    g.fillStyle = '#8a7460'; g.fillRect(0, 0, w, h);
    const bands = ['#93805f', '#7d6a58', '#8a7460', '#9a8668', '#75624f'];
    let y = 0, bi = 0;
    while (y < h) {
      const bh = R(12, 26) * S;
      g.fillStyle = bands[bi % bands.length]; bi++;
      g.globalAlpha = 0.5;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * 0.09 + bi * 2.1) * 2.5 * S);
      g.lineTo(w, y + bh + 4 * S);
      for (let x = w; x >= 0; x -= 8) g.lineTo(x, y + bh + 4 * S + Math.sin(x * 0.11 + bi) * 2 * S);
      g.closePath(); g.fill();
      y += bh;
    }
    g.globalAlpha = 1;
    // 小石
    for (let i = 0; i < 200; i++) {
      const x = R(0, w), yy = R(0, h), r = R(1, 3.2) * S;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(110,95,85,0.5)' : 'rgba(180,160,135,0.4)';
      g.beginPath(); g.ellipse(x, yy, r, r * R(0.6, 0.9), R(0, 3), 0, 7); g.fill();
    }
    // 砂の粒 (微細な明暗)
    for (let i = 0; i < 600; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(70,58,48,0.10)' : 'rgba(200,182,158,0.10)';
      g.fillRect(R(0, w), R(0, h), R(0.6, 1.6) * S, R(0.6, 1.6) * S);
    }
    // 細かいひび
    g.strokeStyle = 'rgba(70,58,48,0.3)'; g.lineWidth = S;
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      let x = R(0, w), yy = R(0, h);
      g.moveTo(x, yy);
      for (let j = 0; j < 4; j++) { x += R(-14, 14) * S; yy += R(2, 12) * S; g.lineTo(x, yy); }
      g.stroke();
    }
  }, repeat);
}

// ---- 岩 (鉄岩の層): 波打つ水平の層 + ひび + 斑 + 鉱物の筋 ----
export function rockTexture(repeat) {
  return canvasTex(256, 256, (g, w, h) => {
    const S = w / 128;
    g.fillStyle = '#6e5f55'; g.fillRect(0, 0, w, h);
    // 岩の層: 明度違いの水平層 (境界は 2 つの sin の重ね)
    const strata = ['#57493f', '#7a6a5e', '#6e5f55', '#645648', '#827264', '#5f5145'];
    let y = R(-8, 0) * S;
    let si = (Math.random() * strata.length) | 0;
    while (y < h) {
      const bh = R(10, 24) * S;
      g.fillStyle = strata[si % strata.length]; si++;
      g.globalAlpha = 0.55;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * 0.07 + si * 1.7) * 3 * S + Math.sin(x * 0.23 + si) * 1.5 * S);
      g.lineTo(w, y + bh + 6 * S);
      for (let x = w; x >= 0; x -= 8) g.lineTo(x, y + bh + 6 * S + Math.sin(x * 0.07 + si * 2.9) * 3 * S);
      g.closePath(); g.fill();
      y += bh;
    }
    g.globalAlpha = 1;
    // 鉱物の筋 (薄い明るい線。層に沿って走る短いもの)
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = 'rgba(196,180,158,0.22)';
      g.lineWidth = R(0.6, 1.2) * S;
      g.beginPath();
      let x = R(0, w), yy = R(0, h);
      g.moveTo(x, yy);
      for (let j = 0; j < 3; j++) { x += R(6, 18) * S; yy += R(-2, 2) * S; g.lineTo(x, yy); }
      g.stroke();
    }
    // ひび
    g.strokeStyle = 'rgba(45,36,30,0.4)';
    for (let i = 0; i < 12; i++) {
      g.lineWidth = R(0.8, 1.8) * S;
      g.beginPath();
      let x = R(0, w), yy = R(0, h);
      g.moveTo(x, yy);
      for (let j = 0; j < 5; j++) { x += R(-18, 18) * S; yy += R(-10, 14) * S; g.lineTo(x, yy); }
      g.stroke();
    }
    // 斑
    for (let i = 0; i < 700; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(87,73,63,0.4)' : 'rgba(150,133,118,0.3)';
      const s = R(1, 3) * S;
      g.fillRect(R(0, w), R(0, h), s, s);
    }
  }, repeat);
}

// ---- 木の橋の板: 明るい鉄岩色の木理 (縦 = 橋に沿う) + 板目 (横の継ぎ目) + 節 + 釘頭 ----
// 床のリボン uv: u = 幅 (0..1)・v = 橋に沿って (d/1.6)。継ぎ目は 32px ごと = 0.4m ごと。
export function plankTexture(repeat) {
  return canvasTex(256, 256, (g, w, h) => {
    const S = w / 128;
    g.fillStyle = '#a89684'; g.fillRect(0, 0, w, h);
    // 木理: 縦に走る波打つ線 (橋の進行方向)
    for (let i = 0; i < 60; i++) {
      const x = R(0, w);
      const v = 110 + (R(0, 40) | 0);
      g.strokeStyle = `rgba(${v},${(v * 0.82) | 0},${(v * 0.66) | 0},${R(0.12, 0.3)})`;
      g.lineWidth = R(0.8, 2.2) * S;
      g.beginPath();
      g.moveTo(x, 0);
      for (let y = 0; y <= h; y += 16) g.lineTo(x + Math.sin(y * 0.08 + i) * 2.5 * S, y);
      g.stroke();
    }
    // 板目: 横の継ぎ目 (暗い線 + 下の明るいハイライト + 上の影) + 釘頭 2 つ
    for (let y = 0; y < h; y += 32 * S) {
      g.fillStyle = 'rgba(74,60,50,0.55)'; g.fillRect(0, y, w, 2.5 * S);
      g.fillStyle = 'rgba(255,240,220,0.14)'; g.fillRect(0, y + 2.5 * S, w, 1.5 * S);
      g.fillStyle = 'rgba(60,48,40,0.18)'; g.fillRect(0, y - 1.5 * S, w, 1.5 * S);
      g.fillStyle = 'rgba(70,58,48,0.5)';
      g.beginPath(); g.arc(10 * S, y + 9 * S, 1.6 * S, 0, 7); g.fill();
      g.beginPath(); g.arc(w - 10 * S, y + 9 * S, 1.6 * S, 0, 7); g.fill();
    }
    // 節 (同心の楕円)
    for (let i = 0; i < 4; i++) {
      const x = R(16, w - 16), y = R(8, h - 8);
      g.strokeStyle = 'rgba(90,70,52,0.45)';
      g.lineWidth = 1.2 * S;
      for (let r = 1.5 * S; r < 6 * S; r += 1.8 * S) {
        g.beginPath(); g.ellipse(x, y, r, r * 1.5, 0, 0, 7); g.stroke();
      }
    }
    // 斑 (風化)
    for (let i = 0; i < 300; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(110,95,85,0.25)' : 'rgba(255,240,220,0.1)';
      g.globalAlpha = R(0.2, 0.5);
      g.beginPath(); g.arc(R(0, w), R(0, h), R(0.8, 2.4) * S, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }, repeat);
}

// ---- 石の道: 石畳 (ランブル bond) + 目地 + 石の立体感 + 苔の斑 + モルタルの粒 ----
// 道のリボン uv: u = 幅 2m・v = 20 タイル/全区間。repeat [1,2] で石は約 0.5m 角。
export function pathTexture(repeat) {
  return canvasTex(256, 256, (g, w, h) => {
    const S = w / 128;
    g.fillStyle = '#6f6152'; g.fillRect(0, 0, w, h); // 目地 (暗いモルタル)
    const tones = ['#9a8a76', '#a5947f', '#8f7f6b', '#b0a08a', '#94836e'];
    const rows = 4, cols = 4;
    const cw = w / cols, ch = h / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * cw * 0.5; // ランブル bond (段ごとに半マスずらす)
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off + R(1, 3) * S, y = r * ch + R(1, 3) * S;
        const sw = cw - R(3, 5) * S, sh = ch - R(3, 5) * S;
        g.fillStyle = tones[(Math.random() * tones.length) | 0];
        roundRect(g, x, y, sw, sh, 4 * S); g.fill();
        // 石の立体感: 上のふちが明るい・下のふちが暗い + 面の上から下のゆるい勾配
        const gr = g.createLinearGradient(0, y, 0, y + sh);
        gr.addColorStop(0, 'rgba(255,245,230,0.10)');
        gr.addColorStop(0.5, 'rgba(255,255,255,0)');
        gr.addColorStop(1, 'rgba(55,45,38,0.14)');
        g.fillStyle = gr; g.fill();
        g.fillStyle = 'rgba(255,245,230,0.12)';
        g.fillRect(x + 2 * S, y + 1 * S, sw - 4 * S, 1.5 * S);
        g.fillStyle = 'rgba(60,50,42,0.25)';
        g.fillRect(x + 2 * S, y + sh - 2.5 * S, sw - 4 * S, 1.5 * S);
        // 石の面斑
        for (let i = 0; i < 26; i++) {
          g.fillStyle = Math.random() < 0.5 ? 'rgba(125,108,92,0.3)' : 'rgba(200,186,166,0.25)';
          g.fillRect(x + R(1, sw - 2), y + R(1, sh - 2), R(0.8, 2) * S, R(0.8, 2) * S);
        }
        // 石のひび (一部に短い 1 本)
        if (Math.random() < 0.35) {
          g.strokeStyle = 'rgba(70,58,48,0.28)';
          g.lineWidth = 0.8 * S;
          g.beginPath();
          let cx = x + R(0.2, 0.8) * sw, cy = y + R(0.2, 0.8) * sh;
          g.moveTo(cx, cy);
          for (let j = 0; j < 2; j++) { cx += R(-5, 5) * S; cy += R(-3, 5) * S; g.lineTo(cx, cy); }
          g.stroke();
        }
      }
    }
    // モルタルの粒 (目地のごろつろこ)
    for (let i = 0; i < 400; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(50,42,35,0.12)' : 'rgba(190,176,156,0.10)';
      g.fillRect(R(0, w), R(0, h), R(0.6, 1.6) * S, R(0.6, 1.6) * S);
    }
    // 苔の斑 (目地に少し)
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(127,168,96,0.18)';
      g.beginPath(); g.arc(R(0, w), R(0, h), R(1.5, 4) * S, 0, 7); g.fill();
    }
  }, repeat);
}

// ---- 塔とゴーレムの石: 明るい地 (頂点色で染めるので地は明るく保つ) + 斑 + ひび + 薄い石組み目地 ----
export function stoneTexture(repeat) {
  return canvasTex(256, 256, (g, w, h) => {
    const S = w / 128;
    g.fillStyle = '#c9c2b6'; g.fillRect(0, 0, w, h);
    // 薄い石組みの目地 (2 本の横 + 段ごとにずれた縦)
    g.strokeStyle = 'rgba(96,84,72,0.16)'; g.lineWidth = 1.5 * S;
    for (const y of [42 * S, 86 * S]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (const [x, y0, y1] of [[38, 0, 42], [92, 0, 42], [64, 42, 86], [20, 86, 128], [104, 86, 128]]) {
      g.beginPath(); g.moveTo(x * S, y0 * S); g.lineTo(x * S, y1 * S); g.stroke();
    }
    // 微細な斑
    for (let i = 0; i < 900; i++) {
      const v = 140 + (Math.random() * 100 | 0);
      g.fillStyle = `rgba(${v},${v - 8},${v - 18},${0.12 + Math.random() * 0.2})`;
      const s = (1 + Math.random() * 3) * S;
      g.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
    // ひびの筋
    g.strokeStyle = 'rgba(70,58,48,0.25)';
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      let x = Math.random() * w, y = Math.random() * h;
      g.moveTo(x, y);
      for (let j = 0; j < 4; j++) { x += (Math.random() - 0.5) * 40 * S; y += (Math.random() - 0.5) * 40 * S; g.lineTo(x, y); }
      g.stroke();
    }
  }, repeat);
}

// ---- 塔の木: 縦の木理 + 節 + 砂の粒 (頂点色で染めるので地は明るいグレー寄り) ----
export function woodTexture(repeat) {
  return canvasTex(256, 256, (g, w, h) => {
    const S = w / 128;
    g.fillStyle = '#c8b49a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * w;
      const v = 96 + (Math.random() * 44 | 0);
      g.strokeStyle = `rgba(${v},${Math.floor(v * 0.72)},${Math.floor(v * 0.48)},${0.2 + Math.random() * 0.3})`;
      g.lineWidth = (1 + Math.random() * 2.5) * S;
      g.beginPath();
      g.moveTo(x, 0);
      for (let y = 0; y <= h; y += 16) g.lineTo(x + Math.sin(y * 0.07 + i) * 3 * S, y);
      g.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      g.strokeStyle = 'rgba(90,64,40,0.4)';
      g.lineWidth = 1.5 * S;
      g.beginPath();
      g.arc(x, y, (2 + Math.random() * 3) * S, 0, Math.PI * 2);
      g.stroke();
    }
    // 砂の粒 (微細な明暗)
    for (let i = 0; i < 400; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(80,60,42,0.10)' : 'rgba(240,228,208,0.10)';
      g.fillRect(Math.random() * w, Math.random() * h, R(0.6, 1.6) * S, R(0.6, 1.6) * S);
    }
  }, repeat);
}

// ---- 帆布: 地の布 + 織り目の交差線 + 微細な斑 + 継ぎ目のpatch ----
export function clothTexture(repeat) {
  return canvasTex(128, 128, (g, w, h) => {
    const S = w / 64;
    g.fillStyle = '#e9dcc6'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,100,78,0.18)';
    g.lineWidth = S;
    for (let i = 0; i < w; i += 4 * S) {
      g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke();
    }
    // 織り目の太い番手 (経糸を少し太く。布の格子が読める)
    g.strokeStyle = 'rgba(150,128,102,0.10)';
    g.lineWidth = 2 * S;
    for (let i = 0; i < w; i += 16 * S) {
      g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
    }
    // 継ぎ目の布 (patch) 2 枚
    for (let i = 0; i < 2; i++) {
      const x = R(0, w - 20 * S), y = R(0, h - 16 * S);
      g.fillStyle = 'rgba(214,196,168,0.5)';
      g.fillRect(x, y, R(12, 18) * S, R(9, 14) * S);
      g.strokeStyle = 'rgba(120,100,78,0.3)';
      g.strokeRect(x, y, 15 * S, 12 * S);
    }
    for (let i = 0; i < 400; i++) {
      const v = 150 + (Math.random() * 80 | 0);
      g.fillStyle = `rgba(${v},${v - 12},${v - 30},${0.08 + Math.random() * 0.14})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1.5 * S, 1.5 * S);
    }
  }, repeat);
}

// ---- 金属 (Brushed): 明るい地 (頂点色や material の色で染める) + 細かい横の筋 + 斑 ----
// 塔の真鍮と灯台の真鍮部品で使う。映り込みは PMREM の環境 map が担う (main.js)。
export function metalTexture(repeat) {
  return canvasTex(256, 256, (g, w, h) => {
    const S = w / 128;
    g.fillStyle = '#e6e0d4'; g.fillRect(0, 0, w, h);
    // 研ぎ目の細かい横筋
    for (let i = 0; i < 500; i++) {
      const y = R(0, h);
      g.strokeStyle = Math.random() < 0.5
        ? `rgba(255,252,244,${R(0.05, 0.16)})`
        : `rgba(104,92,78,${R(0.04, 0.12)})`;
      g.lineWidth = R(0.5, 1.4) * S;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.1 + i) * 0.8 * S);
      g.stroke();
    }
    // 板の斑 (明暗のうねり)
    for (let i = 0; i < 60; i++) {
      const x = R(0, w), y = R(0, h), r = R(4, 14) * S;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, Math.random() < 0.5 ? 'rgba(255,250,240,0.08)' : 'rgba(96,84,70,0.07)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // 深い傷 (細い暗い線。研ぎ目より少し太く長め)
    for (let i = 0; i < 24; i++) {
      g.strokeStyle = `rgba(84,72,60,${R(0.10, 0.2)})`;
      g.lineWidth = R(0.6, 1.0) * S;
      g.beginPath();
      const y = R(0, h), x0 = R(0, w * 0.6);
      g.moveTo(x0, y);
      g.lineTo(x0 + R(20, 70) * S, y + R(-2, 2) * S);
      g.stroke();
    }
  }, repeat);
}

// ---- roughnessMap 用のグレースケールノイズ (リニア: colorSpace を設定しない) ----
// 灰値 200〜255 → material の roughness × 0.78〜1.0 の揺らぎ (岩・土・道・板・石で使う)。
export function roughNoiseTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#ececec'; g.fillRect(0, 0, 128, 128);
  g.globalAlpha = 0.5;
  for (let i = 0; i < 900; i++) {
    const v = 200 + (Math.random() * 55 | 0);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.arc(R(0, 128), R(0, 128), R(1, 4), 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---- 真鍮用の研ぎ目 roughnessMap (リニア): 横筋ごとに roughness が揺れる ----
// 灰値 ~160〜255 → material の roughness × 0.63〜1.0。研ぎ目 (光沢の筋) と
// 使い摩れの斑 (明るく = 滑らか) を重ねる。metalTexture の研ぎ目と同じ横方向。
export function brushedRoughTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, 256, 256);
  // 研ぎ目の筋 (明るい = 滑らか / 暗い = 粗い)
  for (let i = 0; i < 500; i++) {
    const y = R(0, 256);
    g.strokeStyle = Math.random() < 0.5
      ? `rgba(255,255,255,${R(0.05, 0.14)})`
      : `rgba(110,110,110,${R(0.05, 0.14)})`;
    g.lineWidth = R(0.5, 1.6);
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * 0.08 + i) * 0.8);
    g.stroke();
  }
  // 使い摩れの斑 (明るく = 滑らかになる所)
  for (let i = 0; i < 30; i++) {
    const x = R(0, 256), y = R(0, 256), r = R(5, 16);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.10)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t; // colorSpace は触らない (リニア)
}

// ---- 法線模様: 色模様の canvas の明度 (= 高さ) から Sobel で法線を作る ----
// 暗い所 (ひび・継ぎ目・研ぎ目) をくぼみとして扱う。Sobel は wrap 付き
// (RepeatWrapping の模様なので端が連続する)。純粋関数なので node でテストできる。
// img: { data: Uint8ClampedArray (RGBA) }。strength: 勾配の強さ (大きいほど段差が深い)。
export function computeNormals(img, w, h, strength = 1) {
  const src = img.data;
  const out = new Uint8ClampedArray(w * h * 4);
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    lum[i] = (0.2126 * src[i * 4] + 0.7152 * src[i * 4 + 1] + 0.0722 * src[i * 4 + 2]) / 255;
  }
  const at = (x, y) => lum[(((y % h) + h) % h) * w + (((x % w) + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = at(x - 1, y - 1), t = at(x, y - 1), tr = at(x + 1, y - 1);
      const l = at(x - 1, y), r = at(x + 1, y);
      const bl = at(x - 1, y + 1), b = at(x, y + 1), br = at(x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl); // 右 - 左
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr); // 下 - 上 (canvas は y が下向き)
      // CanvasTexture は flipY: texture の v は canvas の y と逆向き。
      // N = (-dH/du, -dH/dv, 1/strength) で -dH/dv = +dH/dy(canvas)。
      const nx = -dx * strength;
      const ny = dy * strength;
      const len = Math.sqrt(nx * nx + ny * ny + 1);
      const i = (y * w + x) * 4;
      out[i] = (nx / len * 0.5 + 0.5) * 255;
      out[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      out[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      out[i + 3] = 255;
    }
  }
  return out;
}

// texture の canvas から法線 texture を作る (wrap/repeat/offset は元をコピー)。
// 出来なかった時 (node のテスト用 canvas モックなど) は null を返すので
// 呼び出し側は normalMap にそのまま渡せばよい (null は未設定と同じ)。
export function normalFromTexture(tex, strength = 1) {
  try {
    const src = tex && tex.image;
    if (!src || typeof src.getContext !== 'function') return null;
    const w = src.width, h = src.height;
    if (!w || !h) return null;
    const g = src.getContext('2d');
    if (!g || typeof g.getImageData !== 'function') return null;
    const img = g.getImageData(0, 0, w, h);
    if (!img || !img.data || img.data.length !== w * h * 4) return null;
    const data = computeNormals(img, w, h, strength);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g2 = cv.getContext('2d');
    if (!g2 || typeof g2.putImageData !== 'function') return null;
    g2.putImageData(new ImageData(data, w, h), 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.NoColorSpace; // リニア (法線は色ではない)
    t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
    t.repeat.copy(tex.repeat); t.offset.copy(tex.offset);
    return t;
  } catch (e) {
    return null;
  }
}