// canvas の模様 (I28): 草・土・石・木・布・わら・石だたみの道 + 葉・丘。
// 回 96 (I28 3 周目): 模様を濃く厚く + 小物 (木・わら・布・石) に bump の
// 高低 (grayscale) を足す。葉と丘は模様が無くのっぺりだった (world.js の
// 白球) ので模様を新設。野と道は画素が多いため bump を付けず、色の模様で
// 厚みを出す (fragment cost を守る)。
// 回 128 (I28 4 周目): 3 周目の模様は play.png でまだ「一大のっぺり緑」だった
// (斑の alpha が低く、草の房が見えない)。野に第 2 オクターブの斑 + 草の房
// (fan stroke) + 風のスジを足し、葉と丘の斑を濃くする。道には roughnessMap
// (石の頂 つや・継ぎ目 ざら) を新設 — 石の並みは albedo と同じ決定的な格子。
// 葉には bump。repeat の引き伸ばし (土の肩 20:1) は world/scenery 側で直す。
// world.js/scenery.js が材質ごとに roughness を変える (MeshStandardMaterial)。
// 模様は全部中間色のまま (真っ白・真っ黒にしない)ので、明るさの線
// (平均 80〜190・235 以上 20% 未満) を壊さない。repeat は呼び出し側が物ごとに決める。
import * as THREE from 'three';

function canvasTex(size, draw, repeatX, repeatY, srgb = true) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX || 1, repeatY || 1);
  return tex;
}

// bump 用 (高低のみ): colorSpace は NoColorSpace のまま (色ではない)。
function bumpTex(size, draw, repeatX, repeatY) {
  return canvasTex(size, draw, repeatX, repeatY, false);
}

// 草: 地色 + 大きなやわらかい斑 (面の繰り返しを隠す) + 明暗の斑 +
// 細かい草の茎 (neutral の短い stroke) + 長い草の茎 150 本 + 土の点。
// repeat は 34×48 (1 枚 ≈ 20 単位) — 前は 18×26 で 1 枚 38 単位、茎が
// 大きく引き伸ばされて「のっぺり」に見えた (回 96)。
export function makeGroundTexture(theme) {
  return canvasTex(256, (g, S) => {
    g.fillStyle = theme.ground[0];
    g.fillRect(0, 0, S, S);
    // 3 周目: 大きな斑 (風通り・刈り跡)。tile の繰り返しを消す。
    // 4 周目: alpha を上げて読めるように (3 周目の 0.10 は写真で看不见だった)。
    for (let i = 0; i < 10; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const r = 40 + Math.random() * 70;
      g.fillStyle = i % 2 ? 'rgba(255,255,235,0.14)' : 'rgba(30,55,20,0.13)';
      g.beginPath();
      g.ellipse(x, y, r, r * 0.55, Math.random() * 3.14, 0, 6.29);
      g.fill();
    }
    // 4 周目: 第 2 オクターブの斑 (中サイズ。大きな斑と細かい茎のあいだの厚み)
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const r = 18 + Math.random() * 26;
      g.fillStyle = i % 2 ? 'rgba(250,250,235,0.12)' : 'rgba(35,60,22,0.12)';
      g.beginPath();
      g.ellipse(x, y, r, r * 0.6, Math.random() * 3.14, 0, 6.29);
      g.fill();
    }
    // 4 周目: 風のスジ (横一列のやわらかい明るい帯。野が「風通し」する感じ)
    for (let i = 0; i < 6; i++) {
      g.save();
      g.translate(Math.random() * S, Math.random() * S);
      g.rotate(-0.25 + Math.random() * 0.5);
      g.fillStyle = 'rgba(255,255,240,0.06)';
      g.fillRect(-90, -7, 180, 14);
      g.restore();
    }
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const r = 12 + Math.random() * 30;
      g.fillStyle = Math.random() < 0.5 ? theme.ground[1] : theme.ground[2];
      g.beginPath();
      g.ellipse(x, y, r, r * 0.6, Math.random() * 3.14, 0, 6.29);
      g.fill();
    }
    g.lineWidth = 1;
    for (let i = 0; i < 600; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const len = 3 + Math.random() * 4;
      const lean = (Math.random() - 0.5) * 3;
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(20,40,10,0.20)' : 'rgba(255,255,240,0.16)';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + lean, y - len);
      g.stroke();
    }
    // 3 周目: 長い草の茎 (曲がった線・ハイライト付き)。草の密度が出る。
    for (let i = 0; i < 150; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const len = 6 + Math.random() * 6;
      const lean = (Math.random() - 0.5) * 5;
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(30,55,15,0.26)' : 'rgba(250,250,230,0.24)';
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + lean * 0.4, y - len * 0.6, x + lean, y - len);
      g.stroke();
    }
    // 4 周目: 草の房 (fan stroke)。1 房 7〜11 本の暗い茎 + 3 本おきの明るい頂。
    // 茎 1 本では遠くから読めないので「房」のかたまりで草の密度を出す。
    for (let i = 0; i < 44; i++) {
      const cx = Math.random() * S, cy = Math.random() * S;
      const n = 7 + ((Math.random() * 5) | 0);
      g.lineWidth = 1;
      for (let k = 0; k < n; k++) {
        const a = -2.5 + (k / (n - 1)) * 1.9 + (Math.random() - 0.5) * 0.2;
        const len = 4 + Math.random() * 5;
        g.strokeStyle = k % 3 === 2 ? 'rgba(250,250,230,0.26)' : 'rgba(32,58,18,0.30)';
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        g.stroke();
      }
    }
    for (let i = 0; i < 60; i++) {
      g.fillStyle = 'rgba(90,80,50,0.18)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 1 + Math.random() * 2, 1 + Math.random() * 1.5, 0, 0, 6.29);
      g.fill();
    }
  }, 34, 48);
}

// 石だたみの道: 小さい丸い石を行ごとにずらして敷く。間の継ぎ目 (濃い土) を
// 必ず残す。3 周目: 車線の轍 (縦の暗い帯) + 大きい石 5 個 + 継ぎ目の苔。
// 石は 1 個 0.3〜0.4 単位 (兵 0.9 の半ば) まで小さくして、遠くからでも
// 「石だたみ」の粒だと分かる大きさに。てかてかの頂は world.js が下げる。
export function makeRoadTexture() {
  return canvasTex(256, (g, S) => {
    // 継ぎ目の土 (石より明らかに濃い。4 周目: もう一段濃くして粒の継ぎ目を出す)
    g.fillStyle = '#8a6a47';
    g.fillRect(0, 0, S, S);
    // 3 周目: 轍 (道に沿って走る 2 本の薄い暗い帯。均一を崩す)
    for (const rx of [0.28, 0.72]) {
      g.fillStyle = 'rgba(105,80,50,0.16)';
      g.fillRect(S * rx - 14, 0, 28, S);
    }
    let row = 0;
    for (let y = 6; y < S + 6; y += 12, row++) {
      const off = row % 2 === 0 ? 0 : 8.5;
      for (let x = -17; x < S + 17; x += 17) {
        const w = 6 + Math.random() * 2, h = 4 + Math.random() * 1.4;
        const t = Math.random();
        // 4 周目: 濃い石を足して一様な「クッキー」の並みを崩す
        g.fillStyle = t < 0.26 ? '#d8b98c' : t < 0.5 ? '#cfae80' : t < 0.72 ? '#e0c294' : t < 0.9 ? '#c4a071' : '#b6906a';
        g.beginPath();
        g.ellipse(x + off + 8.5, y, w, h, 0, 0, 6.29);
        g.fill();
        // 石の上にてかてか (4 周目: やや抑えて石の形を消さない)
        g.fillStyle = 'rgba(242,224,186,0.28)';
        g.beginPath();
        g.ellipse(x + off + 7.6, y - 1.2, w * 0.5, h * 0.4, 0, 0, 6.29);
        g.fill();
      }
    }
    // 3 周目: 大きい石 (小石の均一を崩す。てかてかの頂つき)
    for (let i = 0; i < 5; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const w = 9 + Math.random() * 4, h = 6 + Math.random() * 2.5;
      g.fillStyle = Math.random() < 0.5 ? '#cfae80' : '#c4a071';
      g.beginPath();
      g.ellipse(x, y, w, h, 0, 0, 6.29);
      g.fill();
      g.fillStyle = 'rgba(242,224,186,0.30)';
      g.beginPath();
      g.ellipse(x - w * 0.2, y - h * 0.3, w * 0.5, h * 0.4, 0, 0, 6.29);
      g.fill();
    }
    // 継ぎ目に挟まる土の斑点 + 砂利の点
    for (let i = 0; i < 320; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(110,84,54,0.35)' : 'rgba(226,200,160,0.28)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 0.8 + Math.random() * 1.6, 0.8 + Math.random() * 1.2, 0, 0, 6.29);
      g.fill();
    }
    // 3 周目: 継ぎ目の苔 (道のふちだけ緑が差す量)
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(110,140,70,0.22)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 1.5 + Math.random() * 3, 1 + Math.random() * 2, 0, 0, 6.29);
      g.fill();
    }
  }, 2, 60);
}

// 土: 明るい土の地 + 明暗の斑点 + 小さい砂利 (小川の岸など)。
// 3 周目: 砂利の下に影を落として「転がっている」感じを足す。
export function makeSoilTexture(repeatX, repeatY) {
  return canvasTex(128, (g, S) => {
    g.fillStyle = '#cfae80';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(140,105,70,0.30)' : 'rgba(235,210,170,0.28)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 1 + Math.random() * 2.4, 1 + Math.random() * 1.8, 0, 0, 6.29);
      g.fill();
    }
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const rx = 1.5 + Math.random() * 2, ry = 1.2 + Math.random() * 1.5;
      // 影 (砂利より少し下・少し大きい)
      g.fillStyle = 'rgba(90,72,50,0.30)';
      g.beginPath();
      g.ellipse(x + 1, y + 1.2, rx * 1.15, ry * 1.1, Math.random() * 3.14, 0, 6.29);
      g.fill();
      g.fillStyle = Math.random() < 0.5 ? 'rgba(160,150,130,0.5)' : 'rgba(120,110,95,0.45)';
      g.beginPath();
      g.ellipse(x, y, rx, ry, Math.random() * 3.14, 0, 6.29);
      g.fill();
    }
  }, repeatX, repeatY);
}

// 石: 灰色の地 + 斑点 + ひび。3 周目: ひびの傍に明るい頂 + 苔の点。
export function makeStoneTexture(repeatX, repeatY) {
  return canvasTex(128, (g, S) => {
    g.fillStyle = '#b9b4a6';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 240; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(140,136,126,0.35)' : 'rgba(210,206,196,0.30)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 0.8 + Math.random() * 2, 0.7 + Math.random() * 1.6, 0, 0, 6.29);
      g.fill();
    }
    g.strokeStyle = 'rgba(96,92,84,0.5)';
    g.lineWidth = 1;
    for (let i = 0; i < 10; i++) {
      let x = Math.random() * S, y = Math.random() * S;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        x += (Math.random() - 0.5) * 18;
        y += (Math.random() - 0.5) * 18;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // 3 周目: ひびの傍の明るい頂 (ひびが「凹み」に見える)
    g.strokeStyle = 'rgba(228,225,215,0.40)';
    for (let i = 0; i < 10; i++) {
      let x = Math.random() * S, y = Math.random() * S;
      g.beginPath();
      g.moveTo(x + 1.2, y + 1.2);
      for (let k = 0; k < 3; k++) {
        x += (Math.random() - 0.5) * 18;
        y += (Math.random() - 0.5) * 18;
        g.lineTo(x + 1.2, y + 1.2);
      }
      g.stroke();
    }
    // 3 周目: 苔の点 (石が転がっている野の石に見える)
    for (let i = 0; i < 26; i++) {
      g.fillStyle = 'rgba(120,150,80,0.22)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 1 + Math.random() * 2.5, 0.8 + Math.random() * 1.6, 0, 0, 6.29);
      g.fill();
    }
  }, repeatX, repeatY);
}

// 木: 明るい木の地 + 縦の節の筋 + 曲がった木目 + こぶ。material の color で
// 暗く染める (幹・小屋の体・戸・風車の塔)。3 周目: 曲がった木目と暗い筋。
export function makeWoodTexture(repeatX, repeatY) {
  return canvasTex(128, (g, S) => {
    g.fillStyle = '#c8ad8a';
    g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 3) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(150,116,78,0.25)' : 'rgba(226,202,168,0.22)';
      g.fillRect(x + Math.random() * 2, 0, 1 + Math.random() * 1.5, S);
    }
    // 3 周目: 曲がった木目 (まっすぐな筋の並みを崩す)
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(130,98,62,0.30)';
    for (let i = 0; i < 6; i++) {
      const x = Math.random() * S;
      g.beginPath();
      g.moveTo(x, 0);
      g.quadraticCurveTo(x + (Math.random() - 0.5) * 14, S * 0.5, x + (Math.random() - 0.5) * 10, S);
      g.stroke();
    }
    g.strokeStyle = 'rgba(120,90,58,0.4)';
    for (let i = 0; i < 4; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      for (let r = 6; r > 1; r -= 2) {
        g.beginPath();
        g.ellipse(x, y, r, r * 1.6, 0, 0, 6.29);
        g.stroke();
      }
    }
  }, repeatX, repeatY);
}

// 布: クリームの地 + 織り目 (横縞 + 縦の細い線) + 市松 (3 周目) + 薄いシミ。
export function makeClothTexture(repeatX, repeatY) {
  return canvasTex(128, (g, S) => {
    g.fillStyle = '#f2efe4';
    g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 4) {
      g.fillStyle = y % 8 === 0 ? 'rgba(190,184,168,0.35)' : 'rgba(255,252,244,0.30)';
      g.fillRect(0, y, S, 2);
    }
    for (let x = 0; x < S; x += 4) {
      g.fillStyle = 'rgba(170,164,148,0.22)';
      g.fillRect(x, 0, 1, S);
    }
    // 3 周目: 市松 (織り目の上に半透明の縦帯が交差して「布の柄」になる)
    for (let x = 0; x < S; x += 16) {
      g.fillStyle = 'rgba(180,172,150,0.14)';
      g.fillRect(x, 0, 8, S);
    }
    for (let i = 0; i < 12; i++) {
      g.fillStyle = 'rgba(200,192,172,0.25)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 4 + Math.random() * 8, 3 + Math.random() * 6, Math.random() * 3.14, 0, 6.29);
      g.fill();
    }
  }, repeatX, repeatY);
}

// わら: 茶みの地 + 横の stroke 3 色 (小屋と風車の屋根)。
// 3 周目: 横の層 (くくられたわらは層になっている — 暗い紐 + 明るい頂)。
export function makeThatchTexture(repeatX, repeatY) {
  return canvasTex(128, (g, S) => {
    g.fillStyle = '#c9a05a';
    g.fillRect(0, 0, S, S);
    g.lineWidth = 1;
    const tones = ['rgba(150,110,48,0.5)', 'rgba(226,186,110,0.5)', 'rgba(120,86,36,0.45)'];
    for (let i = 0; i < 320; i++) {
      const y = Math.random() * S;
      const x = Math.random() * S;
      const len = 6 + Math.random() * 14;
      g.strokeStyle = tones[i % 3];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + len, y + (Math.random() - 0.5) * 2);
      g.stroke();
    }
    // 3 周目: 層 (21px ごとにくくられた紐 + その下の頂)
    for (let y = 10; y < S; y += 21) {
      g.fillStyle = 'rgba(110,78,30,0.35)';
      g.fillRect(0, y, S, 2);
      g.fillStyle = 'rgba(235,196,120,0.30)';
      g.fillRect(0, y + 2, S, 2);
    }
  }, repeatX, repeatY);
}

// 葉 (3 周目): 明るい地 + 葉の房の影 (neutral。instanceColor で面の季色に
// 染める)。丸い葉の玉は前色のっぺりだった (world.js の白球の次段)。
export function makeLeafTexture(repeatX, repeatY) {
  return canvasTex(128, (g, S) => {
    g.fillStyle = '#fbf9f0';
    g.fillRect(0, 0, S, S);
    // 葉の房: 5〜9 枚の小さい楕円が group になる
    for (let c = 0; c < 26; c++) {
      const cx = Math.random() * S, cy = Math.random() * S;
      const n = 5 + ((Math.random() * 5) | 0);
      for (let k = 0; k < n; k++) {
        const a = Math.random() * 6.29, d = Math.random() * 9;
        g.fillStyle = Math.random() < 0.5 ? 'rgba(105,125,85,0.36)' : 'rgba(255,255,245,0.38)';
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d,
          2.6 + Math.random() * 2, 1.4 + Math.random(), a, 0, 6.29);
        g.fill();
      }
    }
    // 4 周目: 裏面の影 (玉の下側が暗く、葉の玉に厚みが出る) + 明るい頂の点
    for (let i = 0; i < 10; i++) {
      g.fillStyle = 'rgba(70,90,60,0.20)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 8 + Math.random() * 8, 5 + Math.random() * 6, Math.random() * 3.14, 0, 6.29);
      g.fill();
    }
    for (let i = 0; i < 14; i++) {
      g.fillStyle = 'rgba(255,255,250,0.35)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 1.5 + Math.random() * 1.6, 1 + Math.random(), 0, 0, 6.29);
      g.fill();
    }
    // 細い枝 (房の根拠)
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(110,95,60,0.25)';
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 16);
      g.stroke();
    }
  }, repeatX, repeatY);
}

// 丘 (3 周目): 明るい地 + 大きなやわらかい斑 + darker のくぼみ
// (neutral。instanceColor で面の丘の色に染める)。
export function makeHillTexture(repeatX, repeatY) {
  return canvasTex(128, (g, S) => {
    g.fillStyle = '#f5f3ea';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const r = 14 + Math.random() * 30;
      g.fillStyle = i % 2 ? 'rgba(140,140,125,0.22)' : 'rgba(255,255,250,0.24)';
      g.beginPath();
      g.ellipse(x, y, r, r * 0.6, Math.random() * 3.14, 0, 6.29);
      g.fill();
    }
    // 4 周目: くぼみ (影) と頂 (明るい斑)。丘にうねりが出る
    for (let i = 0; i < 8; i++) {
      g.fillStyle = 'rgba(110,105,90,0.20)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 6 + Math.random() * 9, 4 + Math.random() * 6, Math.random() * 3.14, 0, 6.29);
      g.fill();
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(255,255,250,0.22)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 5 + Math.random() * 8, 3 + Math.random() * 5, Math.random() * 3.14, 0, 6.29);
      g.fill();
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(120,115,100,0.14)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 4 + Math.random() * 8, 3 + Math.random() * 5, 0, 0, 6.29);
      g.fill();
    }
  }, repeatX, repeatY);
}

// 道の roughness (4 周目): 石の頂はつや (暗い = roughness 低い)、継ぎ目の土は
// ざら (明るい)。石の並みは makeRoadTexture と同じ決定的な格子 (行 12px・
// 列 17px・行ごとに 8.5px ずれ) なのでつやと石がずれない。NoColorSpace。
export function makeRoadRough(repeatX, repeatY) {
  return bumpTex(256, (g, S) => {
    g.fillStyle = '#e8e8e8';
    g.fillRect(0, 0, S, S);
    let row = 0;
    for (let y = 6; y < S + 6; y += 12, row++) {
      const off = row % 2 === 0 ? 0 : 8.5;
      for (let x = -17; x < S + 17; x += 17) {
        const w = 6 + Math.random() * 2, h = 4 + Math.random() * 1.4;
        g.fillStyle = Math.random() < 0.5 ? '#7a7a7a' : '#868686';
        g.beginPath();
        g.ellipse(x + off + 8.5, y, w, h, 0, 0, 6.29);
        g.fill();
      }
    }
    // 継ぎ目にもやわらかな斑 (一様なざらではない)
    for (let i = 0; i < 120; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(120,120,120,0.20)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 1 + Math.random() * 3, 1 + Math.random() * 2, 0, 0, 6.29);
      g.fill();
    }
  }, repeatX, repeatY);
}

// 葉の bump (4 周目): 葉の房の高低 (grayscale)。葉の玉 132 個分しか画素がなく
// 野と違って fragment cost が小さい (回 96 の「小物だけ bump」の枠の中)。
export function makeLeafBump(repeatX, repeatY) {
  return bumpTex(128, (g, S) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, S, S);
    for (let c = 0; c < 26; c++) {
      const cx = Math.random() * S, cy = Math.random() * S;
      const n = 5 + ((Math.random() * 5) | 0);
      for (let k = 0; k < n; k++) {
        const a = Math.random() * 6.29, d = Math.random() * 9;
        g.fillStyle = Math.random() < 0.5 ? 'rgba(60,60,60,0.35)' : 'rgba(210,210,210,0.30)';
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d,
          2.6 + Math.random() * 2, 1.4 + Math.random(), a, 0, 6.29);
        g.fill();
      }
    }
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(40,40,40,0.40)';
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 16);
      g.stroke();
    }
  }, repeatX, repeatY);
}

// --- bump (高低・grayscale)。小物だけ (木・わら・布・石)。野と道は画素が
// 多いので bump を付けない (fragment cost) — 色の模様で厚みを出す。 ---

// 木の bump: 縦の筋 (溝と頂) + こぶの輪。
export function makeWoodBump(repeatX, repeatY) {
  return bumpTex(128, (g, S) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 3) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(40,40,40,0.35)' : 'rgba(215,215,215,0.30)';
      g.fillRect(x + Math.random() * 2, 0, 1 + Math.random() * 1.5, S);
    }
    g.strokeStyle = 'rgba(30,30,30,0.5)';
    g.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      for (let r = 6; r > 1; r -= 2) {
        g.beginPath();
        g.ellipse(x, y, r, r * 1.6, 0, 0, 6.29);
        g.stroke();
      }
    }
  }, repeatX, repeatY);
}

// わらの bump: 層の溝と頂 + 茎の stroke。
export function makeThatchBump(repeatX, repeatY) {
  return bumpTex(128, (g, S) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, S, S);
    for (let y = 10; y < S; y += 21) {
      g.fillStyle = 'rgba(25,25,25,0.45)';
      g.fillRect(0, y, S, 2);
      g.fillStyle = 'rgba(230,230,230,0.40)';
      g.fillRect(0, y + 2, S, 2);
    }
    g.lineWidth = 1;
    for (let i = 0; i < 320; i++) {
      const y = Math.random() * S, x = Math.random() * S;
      const len = 6 + Math.random() * 14;
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(50,50,50,0.35)' : 'rgba(210,210,210,0.30)';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + len, y + (Math.random() - 0.5) * 2);
      g.stroke();
    }
  }, repeatX, repeatY);
}

// 布の bump: 織り目の格子 (横の溝 + 縦の頂)。
export function makeClothBump(repeatX, repeatY) {
  return bumpTex(128, (g, S) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 4) {
      g.fillStyle = 'rgba(45,45,45,0.30)';
      g.fillRect(0, y, S, 2);
    }
    for (let x = 0; x < S; x += 4) {
      g.fillStyle = 'rgba(210,210,210,0.25)';
      g.fillRect(x, 0, 1, S);
    }
  }, repeatX, repeatY);
}

// 石の bump: 斑点 + ひびの溝 + 欠けの頂。
export function makeStoneBump(repeatX, repeatY) {
  return bumpTex(128, (g, S) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 240; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(55,55,55,0.30)' : 'rgba(205,205,205,0.28)';
      g.beginPath();
      g.ellipse(Math.random() * S, Math.random() * S, 0.8 + Math.random() * 2, 0.7 + Math.random() * 1.6, 0, 0, 6.29);
      g.fill();
    }
    g.strokeStyle = 'rgba(20,20,20,0.55)';
    g.lineWidth = 1;
    for (let i = 0; i < 10; i++) {
      let x = Math.random() * S, y = Math.random() * S;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        x += (Math.random() - 0.5) * 18;
        y += (Math.random() - 0.5) * 18;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = 'rgba(235,235,235,0.35)';
    for (let i = 0; i < 10; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 8);
      g.stroke();
    }
  }, repeatX, repeatY);
}
