// world.js - 空・地面・コース・木・風車・門・明かりを作る
// コースは 3 本分の枠 (I20): 1 本目「風車谷」と 3 本目「風車の並ぶ尾根」を作る。
// コースのデータと道のメッシュ作りは関数に分けて 2 本で使い回す。
import * as THREE from 'three';
import { createBirds } from './birds.js';

// 地平的颜色 = 霧の色 (I25): 空の canvas の地平と fog を同じ色にする
export const SKY_HORIZON_HEX = '#d8ecf6';

// 太陽の向き (I02): sunFollow のオフセット = この方向。空の canvas に太陽の光を
// 焼き込む位置 (skyTexture) と影の向き (sunFollow) を同じ値から作る。
export const SUN_OFFSET = { x: 70, y: 110, z: 45 };

// ---- 5 色 (NOTES.md の組み) ----
export const C = {
  aka: 0xd95b43,   // 朱赤
  sora: 0x4fa3d1,  // 空青
  mugi: 0xe8c15a,  // 麦金
  kusa: 0x6fbf4a,  // 草緑
  iwa: 0x6e6a66,   // 岩灰
  soraLight: 0x8fd0ea,
  kusaDark: 0x4e9e38,
  mugiLight: 0xf4de9a,
  akaDark: 0xb04a36,
  iwaLight: 0x9b968f,
  iwaDark: 0x55514c, // 岩灰を暗く (道の土留め)
};

function canvasTexture(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  // 斜めに見る面 (地面・道) の mip じれを減らす (I30): 反復 300 回の草が
  // 遠近で暗いじれ帯になるのを防ぐ。上限は GPU 側でクランプされる。
  t.anisotropy = 8;
  return t;
}

function grassTexture() {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = '#69b647'; g.fillRect(0, 0, s, s);
    // 大きな斑 (明るい/暗い草のAREA) で模様を一段深くする (I08)
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 8 + Math.random() * 22;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, Math.random() < 0.5 ? 'rgba(143,208,106,0.30)' : 'rgba(78,158,56,0.30)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    for (let i = 0; i < 2600; i++) {
      const v = Math.random();
      g.fillStyle = v < 0.5 ? '#5da83e' : (v < 0.85 ? '#77c455' : '#8fd06a');
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    // 草のむら (I22): 密な草と疎な草の帯 + 土の出し + 草の筋
    for (let i = 0; i < 10; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 26 + Math.random() * 40;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, Math.random() < 0.5 ? 'rgba(93,168,62,0.35)' : 'rgba(119,196,85,0.35)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    for (let i = 0; i < 6; i++) { // 土の出し (薄い茶色の斑)
      const x = Math.random() * s, y = Math.random() * s, r = 6 + Math.random() * 12;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(138,116,82,0.4)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(60,120,40,0.14)'; // 草の筋 (I08 2 周目: 薄く短く・引き伸ばしても歯に見えない)
    for (let i = 0; i < 160; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y - 3); g.stroke();
    }
    // 花の点 (I08 2 周目): 白と麦金のまばらな点・果樹園の草原の感じ
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      g.fillStyle = Math.random() < 0.6 ? 'rgba(250,248,240,0.55)' : 'rgba(244,222,154,0.55)';
      g.fillRect(x, y, 2, 2);
    }
  });
}

// 樹皮の模様 (I22): 縦の筋と節 (果樹の幹)
function barkTexture() {
  return canvasTexture(64, (g, s) => {
    g.fillStyle = '#7a5230'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 400; i++) {
      const v = Math.random();
      g.fillStyle = v < 0.4 ? '#6b4628' : (v < 0.75 ? '#8a6238' : '#5c3c22');
      g.fillRect(Math.random() * s, Math.random() * s, 1, 3);
    }
    g.strokeStyle = 'rgba(60,40,24,0.5)';
    g.lineWidth = 1.5;
    for (let x = 3; x < s; x += 7 + Math.random() * 4) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + (Math.random() - 0.5) * 4, s);
      g.stroke();
    }
    // 節 (暗い小さな楕円)
    g.fillStyle = 'rgba(50,32,18,0.6)';
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(Math.random() * s, Math.random() * s, 3, 5, 0, 0, 7);
      g.fill();
    }
  });
}

// 板の模様 (I22): 風車の羽根の塗られた板 (縦の板 + 木目 + 継ぎ目)
function plankTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#f2ead2'; g.fillRect(0, 0, s, s);
    // 縦の板 (6 本) と継ぎ目
    const w = s / 6;
    for (let i = 0; i < 6; i++) {
      const x = i * w;
      g.fillStyle = i % 2 === 0 ? 'rgba(228,218,196,0.5)' : 'rgba(250,244,228,0.5)';
      g.fillRect(x, 0, w, s);
      g.strokeStyle = 'rgba(150,130,100,0.55)';
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, s); g.stroke();
    }
    // 木目の筋
    g.strokeStyle = 'rgba(190,170,140,0.4)';
    g.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * s;
      g.beginPath(); g.moveTo(x, Math.random() * s); g.lineTo(x + (Math.random() - 0.5) * 2, Math.random() * s + 8); g.stroke();
    }
    // 板どめ (暗い点)
    g.fillStyle = 'rgba(110,106,102,0.6)';
    for (let i = 0; i < 12; i++) g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
  });
}

// 縁石の模様 (I08・2 周目で一段良く): 石の積み (段ごとに継ぎ目をずらす・目地線・
// 石ごとの陰影) + 行ごとに 1 つ麦金の差し石
function curbTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#cfc9b8'; g.fillRect(0, 0, s, s);
    for (let row = 0; row < 4; row++) {
      const y0 = row * 32;
      const off = row % 2 === 0 ? 0 : 32;
      g.fillStyle = 'rgba(118,112,102,0.55)';
      g.fillRect(0, y0, s, 2); // 横の目地
      for (let x = off; x < s; x += 64) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(218,212,198,0.40)' : 'rgba(176,170,158,0.35)';
        g.fillRect(x + 2, y0 + 2, 60, 28); // 石の陰影
        g.fillStyle = 'rgba(118,112,102,0.55)';
        g.fillRect(x, y0, 2, 32); // 縦の目地
      }
    }
    // 麦金の差し石 (行ごとに 1 つ・位置をずらす)
    for (let row = 0; row < 4; row++) {
      const y0 = row * 32;
      const off = row % 2 === 0 ? 0 : 32;
      const x = (off + 64 * ((row + 1) % 4)) % s;
      g.fillStyle = 'rgba(232,193,90,0.85)';
      g.fillRect(x + 2, y0 + 2, 60, 28);
    }
    for (let i = 0; i < 300; i++) {
      const v = Math.random();
      g.fillStyle = v < 0.5 ? 'rgba(194,188,170,0.5)' : (v < 0.85 ? 'rgba(218,212,198,0.5)' : 'rgba(179,172,159,0.5)');
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
}

// 木の模様 (I08 2 周目): 縦の節と木目 + 風化した灰色の筋 (柵の支柱と rails)
function woodTexture() {
  return canvasTexture(64, (g, s) => {
    g.fillStyle = '#8a6a45'; g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 3) { // 縦の木目 (支柱の節に合う・rails では横の継ぎ目に見える)
      g.fillStyle = Math.random() < 0.5 ? 'rgba(106,82,54,0.45)' : 'rgba(150,120,84,0.35)';
      g.fillRect(x, 0, 1 + Math.random() * 2, s);
    }
    for (let i = 0; i < 3; i++) { // 節
      const x = Math.random() * s, y = Math.random() * s;
      g.fillStyle = 'rgba(70,50,30,0.55)';
      g.beginPath(); g.ellipse(x, y, 3, 2, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(90,66,40,0.4)';
      g.beginPath(); g.ellipse(x, y, 5, 3.5, 0, 0, 7); g.stroke();
    }
    g.strokeStyle = 'rgba(150,144,132,0.30)'; // 風化した灰色の筋
    for (let i = 0; i < 10; i++) {
      const y = Math.random() * s;
      g.beginPath(); g.moveTo(0, y); g.lineTo(s, y + (Math.random() - 0.5) * 3); g.stroke();
    }
  });
}

// 土留めの模様 (I08): 茶色の土と石の層 (黒い帯に見えないように)
function earthTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#8a7460'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1200; i++) {
      const v = Math.random();
      g.fillStyle = v < 0.5 ? '#7a6653' : (v < 0.85 ? '#96806a' : '#6b5a49');
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    g.strokeStyle = 'rgba(90,76,60,0.5)';
    for (let y = 8; y < s; y += 24) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(s, y + (Math.random() - 0.5) * 6); g.stroke();
    }
  });
}

function roadTexture() {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = '#57534e'; g.fillRect(0, 0, s, s);
    // 粒のむら (I22): 大きな淡い斑で石畳の板ごとの濃淡を作る
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 14 + Math.random() * 30;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, Math.random() < 0.5 ? 'rgba(107,102,96,0.22)' : 'rgba(70,66,62,0.22)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    for (let i = 0; i < 3200; i++) {
      const v = Math.random();
      g.fillStyle = v < 0.5 ? '#4e4a45' : (v < 0.85 ? '#615d57' : '#6b6660');
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    // 継ぎ目 (I22): 進行に直角の板の継ぎ目 (横の暗い線) + 縦の継ぎ目 1 本
    g.strokeStyle = 'rgba(40,38,35,0.55)';
    g.lineWidth = 2;
    for (let y = 0; y < s; y += 64) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke();
    }
    g.strokeStyle = 'rgba(40,38,35,0.35)';
    g.beginPath(); g.moveTo(s * 0.5, 0); g.lineTo(s * 0.5, s); g.stroke();
    // 継ぎ目のそばの軽い擦れ (明るい筋)
    g.strokeStyle = 'rgba(120,114,106,0.25)';
    g.lineWidth = 1;
    for (let y = 2; y < s; y += 64) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke();
    }
    // 車輪の擦れ帯 (I08 2 周目): 車輪の通る所に淡い暗い帯・一面の灰色ではない
    g.fillStyle = 'rgba(38,36,33,0.10)';
    g.fillRect(s * 0.22, 0, s * 0.12, s);
    g.fillRect(s * 0.66, 0, s * 0.12, s);
    // 白い縁の線 (道の両端・太く明るく・遠くから読める)
    g.fillStyle = '#efe9da';
    g.fillRect(s * 0.04, 0, s * 0.03, s);
    g.fillRect(s * 0.93, 0, s * 0.03, s);
    // 中央の点線
    for (let y = 0; y < s; y += 64) {
      g.fillRect(s * 0.4825, y, s * 0.035, 40);
    }
  });
}

// 干し草の模様 (I20): 尾根の干し草の束
function hayTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#dcb45e'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 700; i++) {
      const v = Math.random();
      g.fillStyle = v < 0.4 ? '#cfa64e' : (v < 0.75 ? '#e8c15a' : '#f4de9a');
      g.fillRect(Math.random() * s, Math.random() * s, 3, 1);
    }
    g.strokeStyle = 'rgba(140,110,50,0.4)';
    for (let y = 6; y < s; y += 12) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(s, y + (Math.random() - 0.5) * 4); g.stroke();
    }
    // 藁の束のむら (I22): 暗い藁の塊と明るい藁の帯
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 6 + Math.random() * 14;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, Math.random() < 0.5 ? 'rgba(190,150,70,0.35)' : 'rgba(244,222,154,0.35)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // 縦の 2 本の紐の帯 (束を結ぶ)
    g.fillStyle = 'rgba(110,106,102,0.55)';
    g.fillRect(s * 0.28, 0, 4, s);
    g.fillRect(s * 0.68, 0, 4, s);
    g.fillStyle = 'rgba(90,86,82,0.4)';
    g.fillRect(s * 0.28 + 4, 0, 1.5, s);
    g.fillRect(s * 0.68 + 4, 0, 1.5, s);
  });
}

// 空の canvas (I25): 時間の色合い (暖かな地平の霞) + 雲の層 (高い巻雲 + 地平の小さな積雲)。
// 地平 (canvas の真ん中 = 球の赤道) は SKY_HORIZON_HEX = 霧の色そのもの。
// u 方向は球のまわりなので、要素は x・x±256 に書いて継ぎ目をなくす (wrapS = Repeat)。
function skyTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 512;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#2f7ac2');    // 天頂の青 (I02 2 周目: 一段深く)
  grad.addColorStop(0.30, '#63aede');
  grad.addColorStop(0.44, '#98c9e6');
  grad.addColorStop(0.50, SKY_HORIZON_HEX); // 地平 = 霧の色
  grad.addColorStop(0.56, '#e2e6d8');
  grad.addColorStop(0.70, '#efe8d0');   // 地平の下の暖かな霞 (時間の色合い)
  grad.addColorStop(1.0, '#e8e2ca');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 512);

  // wrap して描く (球の継ぎ目をなくす)
  const wrapped = (draw) => { for (const ox of [-256, 0, 256]) draw(ox); };

  // 太陽の光 (I02 2 周目): sunFollow と同じ向きに光の玉と輪を焼く。
  // 球の UV: uv.y=1 が天頂 (canvas y=0)・u は方角 (three の SphereGeometry と同じ式)。
  const sd = new THREE.Vector3(SUN_OFFSET.x, SUN_OFFSET.y, SUN_OFFSET.z).normalize();
  const stheta = Math.acos(THREE.MathUtils.clamp(sd.y, -1, 1));
  const sphi = Math.atan2(sd.z, -sd.x);
  const gx = (((sphi / (Math.PI * 2)) % 1) + 1) % 1 * 256;
  const gy = stheta / Math.PI * 512;
  wrapped((ox) => {
    const halo = g.createRadialGradient(gx + ox, gy, 0, gx + ox, gy, 80);
    halo.addColorStop(0, 'rgba(255,250,232,0.70)');
    halo.addColorStop(0.35, 'rgba(255,246,214,0.26)');
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(gx + ox, gy, 80, 0, 7); g.fill();
    const core = g.createRadialGradient(gx + ox, gy, 0, gx + ox, gy, 13);
    core.addColorStop(0, 'rgba(255,255,246,0.95)');
    core.addColorStop(1, 'rgba(255,248,220,0)');
    g.fillStyle = core; g.beginPath(); g.arc(gx + ox, gy, 13, 0, 7); g.fill();
  });

  // 高い巻雲の層 (うすい横の筋・上半分の空)
  for (let i = 0; i < 12; i++) {
    const y = 60 + Math.random() * 150;
    const w = 70 + Math.random() * 130;
    const h = 3 + Math.random() * 7;
    const x = Math.random() * 256;
    const a = 0.10 + Math.random() * 0.16;
    wrapped((ox) => {
      const gr = g.createLinearGradient(x + ox - w / 2, 0, x + ox + w / 2, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.5, `rgba(255,255,255,${a})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(x + ox - w / 2, y, w, h);
    });
  }
  // 巻雲の長い筋 (細く・薄く・斜め気味)
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  for (let i = 0; i < 6; i++) {
    const y = 80 + Math.random() * 130;
    const x = Math.random() * 256;
    const w = 120 + Math.random() * 100;
    wrapped((ox) => {
      g.beginPath();
      g.moveTo(x + ox - w / 2, y);
      g.quadraticCurveTo(x + ox, y - 6 + Math.random() * 12, x + ox + w / 2, y);
      g.stroke();
    });
  }
  // 地平のすぐ上の小さな積雲 (遠くの雲の列)
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * 256;
    const y = 230 + Math.random() * 18;
    const r = 5 + Math.random() * 9;
    wrapped((ox) => {
      const gr = g.createRadialGradient(x + ox, y, 0, x + ox, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.55)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(x + ox, y, r, 0, 7); g.fill();
    });
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// 雲の影の模様 (I25): 地面に流れる暗い斑 (alpha のみ・タイルが seamless)
function cloudShadowTexture() {
  return canvasTexture(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    // 斑を 9 回 (wrap して) 描いてタイルの継ぎ目をなくす
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      const r = 22 + Math.random() * 44;
      const a = 0.18 + Math.random() * 0.28;
      for (const ox of [-s, 0, s]) {
        for (const oy of [-s, 0, s]) {
          const gr = g.createRadialGradient(x + ox, y + oy, r * 0.25, x + ox, y + oy, r);
          gr.addColorStop(0, `rgba(20,30,40,${a})`);
          gr.addColorStop(1, 'rgba(20,30,40,0)');
          g.fillStyle = gr;
          g.beginPath(); g.arc(x + ox, y + oy, r, 0, 7); g.fill();
        }
      }
    }
  });
}

// 地面の大きなむら (I30): 90m ごとに_brightness のむら 1 枚 (グレースケール)。
// 草の texture は 10m ごとに反復するので、更大的むらで反復を消す。
function macroTexture() {
  const t = canvasTexture(128, (g, s) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 12; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 20 + Math.random() * 40;
      const v = Math.random() < 0.5 ? 64 : 192; // 暗いむら / 明るいむら
      for (const ox of [-s, 0, s]) {
        for (const oy of [-s, 0, s]) {
          const gr = g.createRadialGradient(x + ox, y + oy, r * 0.2, x + ox, y + oy, r);
          gr.addColorStop(0, `rgb(${v},${v},${v})`);
          gr.addColorStop(1, 'rgba(128,128,128,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(x + ox, y + oy, r, 0, 7); g.fill();
        }
      }
    }
  });
  // shader で .r をそのまま掛けるので色変換しない (I30)
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// 雲の texture (I02 2 周目): 128 のぼんやりした玉 → 256 の積雲。
// 団子 3 つ (重なる円) で形を作り、下にだけ青灰の影を載せる (source-atop)。
function cloudTexture() {
  return canvasTexture(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let c = 0; c < 3; c++) {
      const cx = s * (0.30 + 0.20 * c + (Math.random() - 0.5) * 0.10);
      const cy = s * (0.58 + (Math.random() - 0.5) * 0.10);
      const blobs = 6 + Math.floor(Math.random() * 4);
      for (let i = 0; i < blobs; i++) {
        const bx = cx + (Math.random() - 0.5) * s * 0.34;
        const by = cy - Math.random() * s * 0.16;
        const r = s * (0.10 + Math.random() * 0.15);
        const gr = g.createRadialGradient(bx, by, r * 0.35, bx, by, r);
        gr.addColorStop(0, 'rgba(255,255,255,0.95)');
        gr.addColorStop(0.7, 'rgba(255,255,255,0.72)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill();
      }
    }
    // 下の影: alpha がある所だけに青灰を載せる
    g.globalCompositeOperation = 'source-atop';
    const sh = g.createLinearGradient(0, 0, 0, s);
    sh.addColorStop(0, 'rgba(255,255,255,0)');
    sh.addColorStop(0.55, 'rgba(214,228,242,0)');
    sh.addColorStop(1, 'rgba(148,172,198,0.42)');
    g.fillStyle = sh; g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'source-over';
  });
}

export const ROAD_HALF = 4.5;

// 区切り (I14): 落ちた時に走り直す地点 (スタート線 s=0 も区切りとして数える)
export const CHECKPOINTS = [0.25, 0.5, 0.75];

// ---- コース定義 ----
// 1 本目「風車谷」: 谷を登る坂・下り (高低差約 10.5m)
const CONTROL = [
  [0, 0, 2], [55, -6, 2.5], [95, 10, 5], [120, 45, 8.5], [128, 95, 11], [112, 145, 12.5],
  [75, 175, 11], [25, 190, 8], [-35, 188, 5], [-85, 165, 3], [-115, 120, 2], [-122, 65, 2],
  [-105, 20, 2.5], [-65, -2, 2],
];

// 3 本目「風車の並ぶ尾根」(I20): 高い所の道。北の尾根まで登り (高低差約 18.5m)、
// 大きな風車の間を抜けて、登り下りの跳ねる所 (jumps) を越えて戻る。
const CONTROL_RIDGE = [
  [-400, -150, 8], [-318, -140, 10], [-262, -92, 13], [-246, -18, 16.5], [-262, 58, 20],
  [-306, 126, 23.5], [-372, 172, 26.5], [-446, 182, 25], [-516, 152, 20], [-566, 92, 15],
  [-586, 16, 11.5], [-568, -58, 9], [-512, -118, 8], [-448, -156, 9.5],
];

// 跳ねる所の s (I20): 長い波の crest の近く。速く越えるとカートが跳ねる。
const RIDGE_JUMPS = [0.14, 0.36, 0.58, 0.81];

// ---- コースデータの作り (閉じた輪・サンプル・接線・勾配・曲がり) ----
function makeCourseData(curve, N) {
  const pts = curve.getSpacedPoints(N); // N+1 個、最後は最初と同じ
  const samples = pts.slice(0, N);
  const tangents = [], normals = [], slopes = [], curvatures = [];
  for (let i = 0; i < N; i++) {
    const a = samples[i], b = samples[(i + 1) % N];
    const t = new THREE.Vector3().subVectors(b, a).normalize();
    tangents.push(t);
    normals.push(new THREE.Vector3(-t.z, 0, t.x)); // 右向き (進行方向から見て)
    const dxz = Math.hypot(b.x - a.x, b.z - a.z);
    slopes.push((b.y - a.y) / dxz); // コース進行方向の勾配 (+ が登り)
  }
  // 符号付き曲がり (rad/m): 正 = 左回り・負 = 右回り (ボットのレーシングライン用・I07)
  for (let i = 0; i < N; i++) {
    const t0 = tangents[i], t1 = tangents[(i + 1) % N];
    const a0 = Math.atan2(t0.x, t0.z), a1 = Math.atan2(t1.x, t1.z);
    let d = a1 - a0;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curvatures.push(d / Math.max(0.2, Math.hypot(samples[(i + 1) % N].x - samples[i].x, samples[(i + 1) % N].z - samples[i].z)));
  }
  return {
    samples, tangents, normals, slopes, curvatures, N,
    length: curve.getLength(),
    checkpoints: CHECKPOINTS.slice(),
    river: null,   // 川は 1 本目だけ (I14)
    jumps: [],     // 跳ねる所の s (I20・尾根のコースだけ)
    pointAt(s) {
      const i = ((Math.round(s * N) % N) + N) % N;
      return samples[i];
    },
    tangentAt(s) {
      const i = ((Math.round(s * N) % N) + N) % N;
      return tangents[i];
    },
    // 近いサンプルの添字を探す (hint の近くから)
    nearest(x, z, hint = -1) {
      let best = -1, bd = Infinity;
      const scan = (from, count) => {
        for (let k = 0; k < count; k++) {
          const i = ((from + k) % N + N) % N;
          const p = samples[i];
          const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
          if (d < bd) { bd = d; best = i; }
        }
      };
      if (hint >= 0) scan(hint - 26, 53);
      if (bd > 900) { bd = Infinity; best = -1; scan(0, N); }
      return { idx: best, dist: Math.sqrt(bd) };
    },
  };
}

// ---- 近道 (I26): 各コースに 1 つ・うまく走ると速いが難しい ----
// 細い橋 (bridge): 谷を横切る細い橋。窄さが難しさ。
// 跳ぶ所 (jump): 坂を登って谷を越えて飛ぶ。速 enough でないと落ちる。
// データ: course.shortcuts = [{ kind, sEnter, sExit, halfWidth, samples, tangents, normals, slopes, length, mainLen, nearest }]
// s は主道の s (sEnter < sExit・1 周内)。近道上では s = sEnter + frac*(sExit-sEnter) に補間する。
function buildShortcut(course, opts) {
  const { sEnter, sExit, kind, halfWidth } = opts;
  const A = course.pointAt(sEnter);
  const B = course.pointAt(sExit);
  const chord = Math.hypot(B.x - A.x, B.z - A.z);
  const SAMPLES = Math.max(10, Math.round(chord / 2));
  const samples = [], tangents = [], normals = [], slopes = [];
  const dir = new THREE.Vector3(B.x - A.x, 0, B.z - A.z).normalize();
  const normal = new THREE.Vector3(-dir.z, 0, dir.x);
  // 跳ぶ所 (jump): 道の途中に隙間 (谷) を作り、そこを弧で越える
  const gapStart = kind === 'jump' ? 0.45 : -1;
  const gapEnd = kind === 'jump' ? 0.55 : -1;
  const JUMP_H = 2.6;
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const x = A.x + (B.x - A.x) * t;
    const z = A.z + (B.z - A.z) * t;
    // 橋は少しアーチ状 (見せかけ)。跳ぶ所は弧で谷を越える。
    let y = A.y + (B.y - A.y) * t;
    if (kind === 'bridge') y += 0.25 * Math.sin(Math.PI * t);
    if (kind === 'jump' && t >= gapStart && t <= gapEnd) {
      const gt = (t - gapStart) / (gapEnd - gapStart);
      y += JUMP_H * Math.sin(Math.PI * gt);
    }
    samples.push(new THREE.Vector3(x, y, z));
    tangents.push(dir.clone());
    normals.push(normal.clone());
  }
  slopes.push(0);
  for (let i = 1; i <= SAMPLES; i++) {
    const dxz = Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z);
    slopes.push((samples[i].y - samples[i - 1].y) / Math.max(1e-6, dxz));
  }
  let pathLen = 0;
  for (let i = 1; i < samples.length; i++) pathLen += samples[i].distanceTo(samples[i - 1]);
  // 主道の sEnter→sExit の長さ (近道の得の計算用)
  let mainLen = 0;
  const iA = ((Math.round(sEnter * course.N) % course.N) + course.N) % course.N;
  const iB = ((Math.round(sExit * course.N) % course.N) + course.N) % course.N;
  if (iA !== iB) {
    for (let i = iA; i !== iB; i = (i + 1) % course.N) {
      mainLen += course.samples[i].distanceTo(course.samples[(i + 1) % course.N]);
    }
  }
  const sc = {
    kind, sEnter, sExit, halfWidth,
    samples, tangents, normals, slopes,
    length: pathLen, mainLen, N: samples.length,
    gapStart, gapEnd, // 跳ぶ所の隙間 (bridge は -1)
    nearest(x, z, hint = -1) {
      let best = -1, bd = Infinity;
      for (let i = 0; i < samples.length; i++) {
        const p = samples[i];
        const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
        if (d < bd) { bd = d; best = i; }
      }
      return { idx: best, dist: Math.sqrt(bd) };
    },
  };
  course.shortcuts = course.shortcuts || [];
  course.shortcuts.push(sc);
  return sc;
}

// 開いた帯 (近道の道作り・ribbonMesh の open 版)。i0..i1 の範囲だけ作る (跳び所の隙間のため)。
function openRibbonMesh(scene, samples, normals, inner, outer, vScale, mat, i0 = 0, i1 = samples.length - 1) {
  const pos = [], uv = [], idx = [];
  for (let i = i0; i <= i1; i++) {
    const p = samples[i], n = normals[i];
    pos.push(p.x + n.x * inner, p.y + 0.02, p.z + n.z * inner);
    pos.push(p.x - n.x * outer, p.y + 0.02, p.z - n.z * outer);
    const v = ((i - i0) / Math.max(1, i1 - i0)) * vScale;
    uv.push(0, v, 1, v);
  }
  for (let i = i0; i < i1; i++) {
    const a = (i - i0) * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

// 近道の見た目 (細い橋の帯 + 草の縁 + 支柱)。跳ぶ所は帯を 2 つに分けて隙間を作る。
function buildShortcutMesh(scene, sc) {
  const rt = roadTexture();
  rt.repeat.set(1, 1);
  const roadMat = new THREE.MeshStandardMaterial({ map: rt, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide });
  const et = grassTexture();
  et.repeat.set(1, 1);
  // I08 2nd round: also make the edge band's texels square (width 0.5m = 1 repeat, integer count so no seam)
  const edgeV = Math.max(1, Math.round(sc.length / 0.5));
  const edgeMat = new THREE.MeshStandardMaterial({ map: et, roughness: 1 });
  // 帯の範囲: 跳ぶ所は [0..gapStart] と [gapEnd..N-1] の 2 本、橋は 1 本
  const ranges = sc.kind === 'jump' && sc.gapStart >= 0
    ? [[0, Math.round(sc.gapStart * (sc.N - 1))], [Math.round(sc.gapEnd * (sc.N - 1)), sc.N - 1]]
    : [[0, sc.N - 1]];
  for (const [i0, i1] of ranges) {
    openRibbonMesh(scene, sc.samples, sc.normals, sc.halfWidth, sc.halfWidth, sc.length / 14, roadMat, i0, i1);
    openRibbonMesh(scene, sc.samples, sc.normals, sc.halfWidth + 0.5, sc.halfWidth, edgeV, edgeMat, i0, i1);
    openRibbonMesh(scene, sc.samples, sc.normals, sc.halfWidth, sc.halfWidth + 0.5, edgeV, edgeMat, i0, i1);
  }
  // 支柱 (橋の下・数本)
  const postGeo = new THREE.BoxGeometry(0.3, 1, 0.3);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 1 });
  const posts = new THREE.InstancedMesh(postGeo, postMat, 8);
  const m4 = new THREE.Matrix4();
  let pi = 0;
  for (let k = 1; k <= 8; k++) {
    const i = Math.round((k / 9) * (sc.N - 1));
    const p = sc.samples[i];
    const h = Math.max(0.5, p.y - 0.1);
    m4.makeScale(1, h, 1);
    m4.setPosition(p.x, p.y - h / 2 - 0.1, p.z);
    posts.setMatrixAt(pi++, m4);
  }
  posts.count = pi;
  posts.castShadow = true;
  scene.add(posts);
  return posts;
}

// ---- 道のメッシュ作り (コースごとに 1 回呼ぶ) ----
// 道の帯を 1 枚作る (inner/outer は道の中心からの横の距離)
function ribbonMesh(scene, samples, normals, N, inner, outer, vScale, mat) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const j = i % N;
    const p = samples[j], n = normals[j];
    pos.push(p.x + n.x * inner, p.y + 0.02, p.z + n.z * inner);
    pos.push(p.x - n.x * outer, p.y + 0.02, p.z - n.z * outer);
    const v = (i / N) * vScale;
    uv.push(0, v, 1, v);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

// 道の表面・草の縁・縁石・区切りの印・スタート線 (2 本で使い回す・I20)
function buildCourseRoad(scene, course) {
  const { samples, normals, N, length } = course;
  let curbsRef = null;
  const rt = roadTexture();
  rt.repeat.set(1, 1);
  // DoubleSide: 上からのりかたで表が欠けるのを防ぐ (I08)
  ribbonMesh(scene, samples, normals, N, ROAD_HALF, ROAD_HALF, length / 14,
    new THREE.MeshStandardMaterial({ map: rt, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide }));

  // 道の縁 (草の帯・左右)
  const et = grassTexture();
  // I08 2nd round: align vScale to the band width (1.7m) and make it an integer count.
  // Previously it was length/6, which stretched the grass texture's texels vertically in the road direction,
  // making the dirt patches and grass blades look like a row of "teeth" along the road (the defect in the inspection screenshot).
  et.repeat.set(1, 1);
  const edgeV = Math.max(1, Math.round(length / 1.7));
  const edgeMat = new THREE.MeshStandardMaterial({ map: et, roughness: 1, metalness: 0 });
  ribbonMesh(scene, samples, normals, N, ROAD_HALF + 1.7, ROAD_HALF, edgeV, edgeMat);
  ribbonMesh(scene, samples, normals, N, ROAD_HALF, ROAD_HALF + 1.7, edgeV, edgeMat);

  // 縁石 (道の両端・石の模様・左右まとめて 1 mesh = draw call +1)
  {
    const ct = curbTexture();
    const CW = 0.45;
    const pos = [], uv = [], idx = [];
    for (const side of [1, -1]) {
      const base = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const j = i % N;
        const p = samples[j], n = normals[j];
        pos.push(p.x + n.x * ROAD_HALF * side, p.y + 0.06, p.z + n.z * ROAD_HALF * side);
        pos.push(p.x + n.x * (ROAD_HALF + CW) * side, p.y + 0.02, p.z + n.z * (ROAD_HALF + CW) * side);
        const u = (i / N) * (length / 3);
        uv.push(u, 0, u, 1);
      }
      for (let i = 0; i < N; i++) {
        const a = base + i * 2, b = base + i * 2 + 1, c = base + i * 2 + 2, d = base + i * 2 + 3;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const curbs = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: ct, roughness: 0.82, side: THREE.DoubleSide }));
    curbs.receiveShadow = true;
    scene.add(curbs);
    curbsRef = curbs;
  }

  // 区切りの印 (I14): 道に薄い石色の細い帯を 3 本 (控えめな印)
  {
    const markMat = new THREE.MeshStandardMaterial({ color: 0xcfc9b8, roughness: 1 });
    for (const ck of course.checkpoints) {
      const i = ((Math.round(ck * N) % N) + N) % N;
      const p = samples[i], t = course.tangents[i];
      const g = new THREE.PlaneGeometry(ROAD_HALF * 2, 0.5);
      g.rotateX(-Math.PI / 2);
      g.rotateY(Math.atan2(t.x, t.z));
      g.translate(p.x, p.y + 0.03, p.z);
      const m = new THREE.Mesh(g, markMat);
      m.receiveShadow = true;
      scene.add(m);
    }
  }

  // スタート線 (白い帯)
  {
    const p = samples[0], n = normals[0];
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_HALF * 2, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.9 })
    );
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = -Math.atan2(n.x, n.z);
    line.position.set(p.x, p.y + 0.035, p.z);
    scene.add(line);
  }
  // 戻り値: { curbs } (テストが world.curbs を見るため・I08)
  return { curbs: curbsRef };
}

// 道の土留め (縁から下へ・崖の道に見えるように・土の模様付き・1 本目だけ)
function buildCourseSkirt(scene, course, depth = -3) {
  const { samples, normals, N, length } = course;
  const et2 = earthTexture();
  et2.repeat.set(1, 1);
  const skirtMat = new THREE.MeshStandardMaterial({ map: et2, roughness: 1, side: THREE.DoubleSide });
  for (const side of [1, -1]) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const j = i % N;
      const p = samples[j], n = normals[j];
      const ex = p.x + n.x * (ROAD_HALF + 1.7) * side;
      const ez = p.z + n.z * (ROAD_HALF + 1.7) * side;
      pos.push(ex, p.y - 0.01, ez);
      pos.push(ex, depth, ez);
      const u = (i / N) * (length / 10);
      uv.push(u, 0, u, 1);
    }
    for (let i = 0; i < N; i++) {
      const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, skirtMat));
  }
}

// スタート門 (遠くから分かる形・2 本で使い回す)
function buildGate(scene, course) {
  const p = course.samples[0], t = course.tangents[0];
  const heading = Math.atan2(t.x, t.z);
  const gate = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({ color: C.iwa, roughness: 0.85 });
  const beamMat = new THREE.MeshStandardMaterial({ color: C.mugi, roughness: 0.62 });
  // 柱 2 本 (I28): 同じ material で 1 メッシュにまとめて draw call を抑える
  const pillarGeo = new THREE.CylinderGeometry(0.35, 0.45, 6.5, 10);
  const pillars = new THREE.Mesh(mergeBoxGeos([
    pillarGeo.clone().translate(-(ROAD_HALF + 1.4), 3.25, 0),
    pillarGeo.clone().translate(ROAD_HALF + 1.4, 3.25, 0),
  ]), pillarMat);
  pillars.castShadow = true;
  gate.add(pillars);
  const beam = new THREE.Mesh(new THREE.BoxGeometry((ROAD_HALF + 1.4) * 2 + 1.4, 1.1, 0.7), beamMat);
  beam.position.set(0, 6.6, 0);
  beam.castShadow = true;
  gate.add(beam);
  // 垂れ幕 (canvas に文字)
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry((ROAD_HALF + 1.4) * 2, 1.6),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(512, (g, s) => {
        g.fillStyle = '#f2ead2'; g.fillRect(0, 0, s, s);
        g.fillStyle = '#b04a36';
        g.font = 'bold 52px system-ui, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('風車谷ドリフト杯', s / 2, s / 2 + 8);
      }),
      roughness: 0.9, side: THREE.DoubleSide,
    })
  );
  banner.position.set(0, 5.3, 0.05);
  gate.add(banner);
  // 裏面用 (文字がmirror にならないように・clone で material 共有)
  const bannerBack = banner.clone();
  bannerBack.rotation.y = Math.PI;
  bannerBack.position.z = -0.05;
  gate.add(bannerBack);
  gate.position.set(p.x, p.y, p.z);
  gate.rotation.y = heading;
  scene.add(gate);
  return gate;
}

// 風車 (回す羽根・world.windmills に入る)。羽根 4 枚は 1 メッシュにまとめて draw call を抑える (I20)。
function buildWindmill(scene, world, x, z, h = 11, y = 0, bladeLen = 6.2) {
  const g = new THREE.Group();
  // I08 2 周目: 塔 + 戸 + 窓 + 羽根の軸 + 屋根を頂点色で 1 メッシュに (draw call 3 → 2)
  const towerGeo = new THREE.CylinderGeometry(1.5, 2.6, h, 10);
  towerGeo.translate(0, h / 2, 0);
  const doorGeo = new THREE.BoxGeometry(0.9, 1.5, 0.2);
  doorGeo.translate(0, 0.75, 2.5);
  const winGeo = new THREE.BoxGeometry(0.5, 0.5, 0.2);
  winGeo.translate(0, h * 0.55, 1.95);
  const hubGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.6, 8);
  hubGeo.rotateX(Math.PI / 2);
  hubGeo.translate(0, h - 0.6, 1.7);
  const roofGeo = new THREE.ConeGeometry(1.9, 2.2, 10);
  roofGeo.translate(0, h + 1.1, 0);
  const towerMesh = new THREE.Mesh(mergeColoredGeos([
    { geo: towerGeo, color: C.iwaLight },
    { geo: doorGeo, color: 0x6a4a30 },
    { geo: winGeo, color: C.iwaDark },
    { geo: hubGeo, color: C.iwaDark },
    { geo: roofGeo, color: C.aka },
  ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  towerMesh.castShadow = true;
  g.add(towerMesh);
  const blades = new THREE.Group();
  // 羽根の板 (I22): 縦の板と木目・継ぎ目の canvas 模様 + 先が朱 (頂点色・I08 2 周目)
  const bladeMat = new THREE.MeshStandardMaterial({ map: plankTexture(), vertexColors: true, roughness: 0.75 });
  // 4 枚の羽根を 1 メッシュに (draw call は 1)
  const bladeGeos = [];
  const white = new THREE.Color(0xffffff);
  const tipC = new THREE.Color(C.aka);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.BoxGeometry(0.55, bladeLen, 0.12);
    b.translate(0, bladeLen / 2 + 0.15, 0);
    // 先 3 割を朱に (板の模様に乗って暗い朱の先になる)
    const cnt = b.attributes.position.count;
    const carr = new Float32Array(cnt * 3);
    for (let vi = 0; vi < cnt; vi++) {
      const c = b.attributes.position.getY(vi) > bladeLen * 0.7 ? tipC : white;
      carr[vi * 3] = c.r; carr[vi * 3 + 1] = c.g; carr[vi * 3 + 2] = c.b;
    }
    b.setAttribute('color', new THREE.BufferAttribute(carr, 3));
    b.applyMatrix4(new THREE.Matrix4().makeRotationZ((i * Math.PI) / 2));
    bladeGeos.push({ geo: b, color: null });
  }
  const bladeMesh = new THREE.Mesh(mergeColoredGeos(bladeGeos), bladeMat);
  bladeMesh.castShadow = true;
  blades.add(bladeMesh);
  blades.position.set(0, h - 0.6, 1.7);
  g.add(blades);
  g.position.set(x, y, z);
  g.rotation.y = Math.random() * Math.PI * 2;
  scene.add(g);
  world.windmills.push(blades);
  return g;
}

// 頂点色付きで geometry を 1 つにまとめる (I08 2 周目・draw call を 1 に抑える)
// items: { geo, color } — color は単一色 (number/THREE.Color)、null なら geo の既存 color 属性を使う
function mergeColoredGeos(items) {
  let posN = 0, idxN = 0;
  for (const it of items) { posN += it.geo.attributes.position.count; idxN += it.geo.index.count; }
  const pos = new Float32Array(posN * 3);
  const nor = new Float32Array(posN * 3);
  const uv = new Float32Array(posN * 2);
  const col = new Float32Array(posN * 3);
  const idx = new Uint16Array(idxN);
  let po = 0, vo = 0, io = 0;
  for (const it of items) {
    const geo = it.geo;
    const cnt = geo.attributes.position.count;
    pos.set(geo.attributes.position.array, po);
    nor.set(geo.attributes.normal.array, po);
    uv.set(geo.attributes.uv.array, vo);
    if (it.color === null) {
      col.set(geo.attributes.color.array, po);
    } else {
      const c = new THREE.Color(it.color);
      for (let i = 0; i < cnt; i++) { col[po + i * 3] = c.r; col[po + i * 3 + 1] = c.g; col[po + i * 3 + 2] = c.b; }
    }
    const gi = geo.index.array;
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + po / 3;
    po += cnt * 3;
    vo += cnt * 2;
    io += gi.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// box geometry を 1 つにまとめる (material が同じもの同士・draw call を抑える)
function mergeBoxGeos(geos) {
  let posN = 0, idxN = 0;
  for (const g of geos) { posN += g.attributes.position.count; idxN += g.index.count; }
  const pos = new Float32Array(posN * 3);
  const nor = new Float32Array(posN * 3);
  const uv = new Float32Array(posN * 2);
  const idx = new Uint16Array(idxN);
  let po = 0, vo = 0, io = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, po);
    nor.set(g.attributes.normal.array, po);
    uv.set(g.attributes.uv.array, vo);
    const gi = g.index.array;
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + po / 3;
    po += g.attributes.position.count * 3;
    vo += g.attributes.position.count * 2;
    io += gi.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

export function createWorld(scene) {
  const world = { windmills: [], clouds: [] };

  // 空の球
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1600, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false })
  );
  scene.add(sky);
  world.sky = sky;
  // 霧の色 = 空の地平の色 (I25): 遠景が空に溶ける
  // I02 2 周目: 手前側を少し近づけて奥行きを出す (遠い面は山が収まるまま)
  scene.fog = new THREE.Fog(0xd8ecf6, 220, 1250);

  // 明かり: 半球 + 太陽 (I02 2 周目: 影の解像度を上げ・半球と太陽の比で段差を作る)
  const hemi = new THREE.HemisphereLight(0xaecfec, 0x7fa060, 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096); // 2048 以上 (ART)・2 周目で一段上げ
  const SHADOW_BOX = 34; // カートのまわりの影の範囲 (±34m)
  sun.shadow.camera.left = -SHADOW_BOX; sun.shadow.camera.right = SHADOW_BOX;
  sun.shadow.camera.top = SHADOW_BOX; sun.shadow.camera.bottom = -SHADOW_BOX;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 300;
  sun.shadow.bias = -0.0002;
  // 影のざらつき (I30): 平坦な地面を斜めに見た時の影のじれを normalBias で消す
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);
  world.sun = sun;
  world.hemi = hemi;
  world.sunFollow = (pos) => {
    // 影の texel grid に合わせて動かす (I02 2 周目): サブ texel 単位の移動で
    // 影の縁が揺れる (swimming) のを防ぐ。範囲はカートのまわり ±34m。
    const t = (SHADOW_BOX * 2) / sun.shadow.mapSize.x;
    const qx = Math.round(pos.x / t) * t;
    const qz = Math.round(pos.z / t) * t;
    sun.target.position.set(qx, 0, qz);
    sun.position.set(qx + SUN_OFFSET.x, SUN_OFFSET.y, qz + SUN_OFFSET.z);
  };

  // 地面
  const gt = grassTexture();
  gt.repeat.set(300, 300);
  const groundMat = new THREE.MeshStandardMaterial({ map: gt, roughness: 1, metalness: 0 });
  // 雲の影 (I25): 地面の material に流れる暗い斑を載せる (plane を置かないので
  // 尾根の斜面や川と交差しない・影は地面の草にだけ落ちる)
  const shadowTex = cloudShadowTexture();
  const macroTex = macroTexture();
  const shadowOffset = new THREE.Vector2(0, 0);
  groundMat.onBeforeCompile = (shader) => {
    shader.uniforms.uShadowTex = { value: shadowTex };
    shader.uniforms.uShadowOffset = { value: shadowOffset };
    shader.uniforms.uMacroTex = { value: macroTex };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;\nuniform sampler2D uShadowTex;\nuniform vec2 uShadowOffset;\nuniform sampler2D uMacroTex;')
      // 雲の影 (I25・I30 で 0.30 → 0.20 に soft) + 大きなむら (I30): 草の反復を消す
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat cloudSh = texture2D(uShadowTex, vWorldPos.xz / 700.0 + uShadowOffset).a;\nfloat macro = texture2D(uMacroTex, vWorldPos.xz / 90.0).r;\ndiffuseColor.rgb *= (1.0 - cloudSh * 0.20) * (0.88 + macro * 0.24);');
  };
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1500, 48), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(5, 0, 90);
  ground.receiveShadow = true;
  scene.add(ground);
  world.groundMat = groundMat;
  world.shadowOffset = shadowOffset;

  // ---- コース 1: 風車谷 ----
  // ---- 川 (I14): 谷の底を流れる川 (崖沿いの道は川沿いの道) ----
  // 輪の内側を S 字に曲がる開いた曲線。道の中心から 30m 以上離してあり、柵・果樹と重ならない。
  // 東側の道に沿って 15m 内側を寄せる区間があり、そこで落ちると川に落ちる (水しぶき)。
  // その他の区間は道から 20m 以上離しており、落ちると崖の下 (土煙) になる。
  const RIVER_CONTROL = [
    [-10, 20], [-40, 30], [-60, 70], [-40, 120], [10, 150], [60, 160], [97, 145], [113, 95], [105, 45],
  ];
  const riverCurve = new THREE.CatmullRomCurve3(
    RIVER_CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.5
  );
  const RN = 160;
  const rpts = riverCurve.getSpacedPoints(RN);
  const riverHalf = 7;
  const river = {
    samples: rpts, half: riverHalf,
    contains(x, z) {
      for (let i = 0; i < RN; i += 2) {
        const p = rpts[i];
        const dx = p.x - x, dz = p.z - z;
        if (dx * dx + dz * dz < riverHalf * riverHalf) return true;
      }
      return false;
    },
  };

  const curve = new THREE.CatmullRomCurve3(
    CONTROL.map(([x, z, y]) => new THREE.Vector3(x, y, z)), true, 'catmullrom', 0.5
  );
  const course = makeCourseData(curve, 720);
  course.river = river;
  world.course = course;

  const road1 = buildCourseRoad(scene, course);
  buildCourseSkirt(scene, course);
  buildGate(scene, course);
  world.curbs = road1.curbs;

  // 近道 (I26): 西南の谷を横切る細い橋。主道より約 27m 短い・窄さが難しい。
  const sc1 = buildShortcut(course, { sEnter: 0.744, sExit: 0.961, kind: 'bridge', halfWidth: 1.8 });
  buildShortcutMesh(scene, sc1);

  // 川 (I14): 土の岸 + 水面 (岸 1 mesh + 水 1 mesh = draw call +2)
  {
    const bankMat = new THREE.MeshStandardMaterial({ color: 0x7a6653, roughness: 1 });
    const waterTex = canvasTexture(256, (g, s) => {
      g.fillStyle = '#4fa3d1'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        const v = Math.random();
        g.fillStyle = v < 0.5 ? '#4795c2' : (v < 0.85 ? '#5fb0dc' : '#6fbfe8');
        g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
      }
      // 流れる筋 (白っぽい波の筋)
      g.strokeStyle = 'rgba(234,246,255,0.35)';
      for (let i = 0; i < 26; i++) {
        const y = Math.random() * s;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(s * 0.3, y + (Math.random() - 0.5) * 10, s * 0.7, y + (Math.random() - 0.5) * 10, s, y);
        g.stroke();
      }
    });
    waterTex.repeat.set(1, 8);
    const waterMat = new THREE.MeshStandardMaterial({ map: waterTex, roughness: 0.22, metalness: 0.15 });
    // 岸と水面のリボン (川の流れに沿って)
    const mkRibbon = (half, y, mat) => {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= RN; i++) {
        const j = Math.min(i, RN - 1);
        const a = rpts[j], b = rpts[Math.min(j + 1, RN)];
        const tx = b.x - a.x, tz = b.z - a.z;
        const len = Math.max(1e-6, Math.hypot(tx, tz));
        const nx = -tz / len, nz = tx / len; // 右向き
        pos.push(a.x + nx * half, y, a.z + nz * half);
        pos.push(a.x - nx * half, y, a.z - nz * half);
        const v = i / RN;
        uv.push(0, v, 1, v);
      }
      for (let i = 0; i < RN; i++) {
        const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
        idx.push(a, c, b, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      scene.add(m);
      return m;
    };
    mkRibbon(riverHalf + 3, 0.03, bankMat);
    const water = mkRibbon(riverHalf, 0.06, waterMat);
    world.riverMesh = water;
    world.riverTex = waterTex;
  }

  // ---- 果樹 (InstancedMesh): コース沿いの並び + 丘のばら木 + 実 ----
  {
    // I08 2 周目: 幹を高く (2.2m) して樹皮が葉の下に出る。葉の塊は 1 本に 3 つ
    // (主の塊 + 側の暗い塊 + 上の明るい塊) で輪郭が単一の玉に見えなくする。
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 2.2, 6);
    const leafGeo = new THREE.IcosahedronGeometry(1.3, 1);
    const fruitGeo = new THREE.IcosahedronGeometry(0.3, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 0.95 }); // 樹皮の縦の筋 (I22)
    const leafMat = new THREE.MeshStandardMaterial({ color: C.kusa, roughness: 1 });
    const fruitMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    const MAX = 260;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, MAX);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, MAX * 3); // 1 本に 3 塊 (I08 2 周目)
    const fruits = new THREE.InstancedMesh(fruitGeo, fruitMat, MAX * 2);
    leaves.castShadow = true;
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    const rows = []; // 並びの果樹の位置 (テスト用)
    const nearRoad = (x, z, r) => {
      for (let i = 0; i < course.N; i += 4) {
        const p = course.samples[i];
        const dx = p.x - x, dz = p.z - z;
        if (dx * dx + dz * dz < r * r) return true;
      }
      return false;
    };
    // 川の中の木を植えない (I14: 川と果樹が重ならない)
    const nearRiver = (x, z, r) => {
      for (let i = 0; i < RN; i += 3) {
        const p = rpts[i];
        const dx = p.x - x, dz = p.z - z;
        if (dx * dx + dz * dz < r * r) return true;
      }
      return false;
    };
    // 近道の上/そばに木を植えない (I26: 橋と果樹が重ならない)
    const nearShortcut = (x, z, r) => {
      for (const sc of course.shortcuts || []) {
        for (let i = 0; i < sc.samples.length; i += 2) {
          const p = sc.samples[i];
          const dx = p.x - x, dz = p.z - z;
          if (dx * dx + dz * dz < r * r) return true;
        }
      }
      return false;
    };
    let placed = 0;
    const addTree = (x, z, sc) => {
      if (placed >= MAX) return;
      // 幹: 地面から 2.2m まで (葉の下端 1.25m より上は葉に隠れる・樹皮が下に見える)
      m4.makeScale(sc, sc, sc);
      m4.setPosition(x, 1.1 * sc, z);
      trunks.setMatrixAt(placed, m4);
      // 葉の 3 塊: 主 (上・中心) / 側 (暗い・横) / 上 (明るい)
      const blobs = [
        { s: 1.0, y: 2.55, dx: 0, dz: 0, dl: 0 },
        { s: 0.72, y: 2.15, dx: 0.8, dz: 0.45, dl: -0.08 },
        { s: 0.66, y: 3.0, dx: -0.7, dz: -0.4, dl: 0.06 },
      ];
      for (let b = 0; b < 3; b++) {
        const bl = blobs[b];
        m4.makeScale(sc * bl.s, sc * bl.s * (0.9 + Math.random() * 0.25), sc * bl.s);
        m4.setPosition(x + bl.dx * sc, bl.y * sc, z + bl.dz * sc);
        leaves.setMatrixAt(placed * 3 + b, m4);
        col.setHSL(0.29 + Math.random() * 0.06, 0.55, 0.40 + Math.random() * 0.14 + bl.dl);
        leaves.setColorAt(placed * 3 + b, col);
      }
      // 実 2 個 (朱赤系の粒・葉の下端の辺で見える)
      for (let f = 0; f < 2; f++) {
        const a = Math.random() * Math.PI * 2;
        const rr = 1.05 * sc;
        const fy = 1.85 * sc + (Math.random() - 0.5) * 0.6 * sc;
        const fs = sc * (0.9 + Math.random() * 0.5);
        m4.makeScale(fs, fs, fs);
        m4.setPosition(x + Math.cos(a) * rr, fy, z + Math.sin(a) * rr);
        fruits.setMatrixAt(placed * 2 + f, m4);
        col.setHSL(0.02 + Math.random() * 0.03, 0.65, 0.45 + Math.random() * 0.1);
        fruits.setColorAt(placed * 2 + f, col);
      }
      placed++;
    };
    // 並び: コースの両側に約 7m 間隔 (門のまわりは空ける)
    for (let i = 16; i < course.N - 16; i += 7) {
      const p = course.samples[i], n = course.normals[i];
      for (const side of [1, -1]) {
        if (Math.random() < 0.12) continue; // 並びの途切れ
        const lat = 10.5 + (Math.random() - 0.5) * 1.2;
        const x = p.x + n.x * lat * side;
        const z = p.z + n.z * lat * side;
        if (nearRoad(x, z, 9)) continue;
        if (nearRiver(x, z, 12)) continue;
        if (nearShortcut(x, z, 10)) continue;
        rows.push({ x, z, lat });
        addTree(x, z, 0.8 + Math.random() * 0.6);
      }
    }
    // ばら木: 丘の上に
    let guard = 0;
    while (placed < MAX - 40 && guard++ < 6000) {
      const x = -220 + Math.random() * 460;
      const z = -120 + Math.random() * 420;
      if (nearRoad(x, z, 14)) continue;
      if (nearRiver(x, z, 12)) continue;
      if (nearShortcut(x, z, 10)) continue;
      addTree(x, z, 0.8 + Math.random() * 0.7);
    }
    trunks.count = placed;
    leaves.count = placed * 3;
    fruits.count = placed * 2;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    if (fruits.instanceColor) fruits.instanceColor.needsUpdate = true;
    scene.add(trunks, leaves, fruits);
    world.orchard = { trunks, leaves, fruits, count: placed, rows };
  }

  // ---- 柵 (道の縁の外側・支柱 + 2 本の rails・InstancedMesh 2 個) ----
  {
    const postGeo = new THREE.BoxGeometry(0.14, 1.15, 0.14);
    const railGeo = new THREE.BoxGeometry(0.1, 0.22, 1);
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 1 }); // 木の模様 (I08 2 周目)
    const STEP = 4;
    const segs = Math.floor((course.N - 32) / STEP);
    const posts = new THREE.InstancedMesh(postGeo, woodMat, segs * 2);
    const rails = new THREE.InstancedMesh(railGeo, woodMat, segs * 2 * 2);
    const m4 = new THREE.Matrix4();
    let pi = 0, ri = 0;
    const col = new THREE.Color(); // 支柱/rails ごとに色を少し変える (I08 2 周目)
    for (let i = 16; i + STEP < course.N - 16; i += STEP) {
      const p = course.samples[i], q2 = course.samples[(i + STEP) % course.N];
      const n = course.normals[i];
      const mx = (p.x + q2.x) / 2, my = (p.y + q2.y) / 2, mz = (p.z + q2.z) / 2;
      const t = new THREE.Vector3().subVectors(q2, p);
      const len = t.length();
      t.normalize();
      const heading = Math.atan2(t.x, t.z);
      for (const side of [1, -1]) {
        const ex = mx + n.x * 6.8 * side;
        const ez = mz + n.z * 6.8 * side;
        m4.makeRotationY(heading);
        m4.setPosition(ex, my + 0.575, ez);
        posts.setMatrixAt(pi++, m4);
        col.setHSL(0.07 + Math.random() * 0.02, 0.45, 0.36 + Math.random() * 0.12);
        posts.setColorAt(pi - 1, col);
        for (const hy of [0.55, 0.95]) {
          m4.makeRotationY(heading);
          m4.scale(new THREE.Vector3(1, 1, len + 0.1));
          m4.setPosition(ex, my + hy, ez);
          rails.setMatrixAt(ri++, m4);
          col.setHSL(0.07 + Math.random() * 0.02, 0.42, 0.40 + Math.random() * 0.12);
          rails.setColorAt(ri - 1, col);
        }
      }
    }
    posts.count = pi;
    rails.count = ri;
    if (posts.instanceColor) posts.instanceColor.needsUpdate = true;
    if (rails.instanceColor) rails.instanceColor.needsUpdate = true;
    scene.add(posts, rails);
    world.fence = { posts, rails };
  }

  // ---- 風車 (1 本目の谷・3 基) ----
  buildWindmill(scene, world, 165, 60);
  buildWindmill(scene, world, -160, 140, 13);
  buildWindmill(scene, world, 40, 235, 10);

  // ---- コース 3: 風車の並ぶ尾根 (I20) ----
  // 高い所の道。北の尾根 (y 約 26.5m) まで登り、大きな風車の間を抜けて戻る。
  // 道の起伏に 2 本の波を載せて「登り下りの跳ねる所」を作り、jumps の所で速く走るとカートが跳ねる。
  const ridgeCurve = new THREE.CatmullRomCurve3(
    CONTROL_RIDGE.map(([x, z, y]) => new THREE.Vector3(x, y, z)), true, 'catmullrom', 0.5
  );
  const course3 = makeCourseData(ridgeCurve, 800);
  course3.jumps = RIDGE_JUMPS.slice();
  // 跳ねる所の s を長い波の crest の近くに寄せる (crest = sin(2π・9・s) が 1 の所)
  {
    const snap = (s) => {
      const k = Math.round(s * 9 - 0.25) / 9 + 0.25 / 9; // 最も近い crest へ
      return ((k % 1) + 1) % 1;
    };
    course3.jumps = course3.jumps.map((s) => snap(s));
  }
  // 道の y に波を載せる (長い波 9 回 + 短い波 19 回・振幅は控えめ)
  {
    for (let i = 0; i < course3.N; i++) {
      const s = i / course3.N;
      course3.samples[i].y += 0.6 * Math.sin(s * Math.PI * 2 * 9) + 0.35 * Math.sin(s * Math.PI * 2 * 19 + 1.3);
    }
    // 波を載せた後の接線・勾配・曲がりを作り直す
    for (let i = 0; i < course3.N; i++) {
      const a = course3.samples[i], b = course3.samples[(i + 1) % course3.N];
      const t = new THREE.Vector3().subVectors(b, a).normalize();
      course3.tangents[i] = t;
      course3.normals[i] = new THREE.Vector3(-t.z, 0, t.x);
      course3.slopes[i] = (b.y - a.y) / Math.max(1e-6, Math.hypot(b.x - a.x, b.z - a.z));
    }
    for (let i = 0; i < course3.N; i++) {
      const t0 = course3.tangents[i], t1 = course3.tangents[(i + 1) % course3.N];
      const a0 = Math.atan2(t0.x, t0.z), a1 = Math.atan2(t1.x, t1.z);
      let d = a1 - a0;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      course3.curvatures[i] = d / Math.max(0.2, Math.hypot(course3.samples[(i + 1) % course3.N].x - course3.samples[i].x, course3.samples[(i + 1) % course3.N].z - course3.samples[i].z));
    }
  }
  world.course3 = course3;
  world.courses = [course, course3];

  // 近道 (I26): 南東の谷を越える跳ぶ所。速 enough なら谷を越えて近道、遅ければ落ちる。
  const sc3 = buildShortcut(course3, { sEnter: 0.025, sExit: 0.220, kind: 'jump', halfWidth: 1.8 });
  buildShortcutMesh(scene, sc3);

  buildCourseRoad(scene, course3);
  buildGate(scene, course3);

  // 尾根の体 (I20): 道の下の高い所。上は草・斜面は土と岩。谷の底 (y=0) まで下りる。
  {
    const TOP = 13, EDGE = 31, TOP_Y = -0.05;
    const { samples, normals, N } = course3;
    // 上 (草の帯)
    {
      const gt2 = grassTexture();
      gt2.repeat.set(course3.length / 6, 1);
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const j = i % N;
        const p = samples[j], n = normals[j];
        pos.push(p.x + n.x * TOP, p.y + TOP_Y, p.z + n.z * TOP);
        pos.push(p.x - n.x * TOP, p.y + TOP_Y, p.z - n.z * TOP);
        const v = (i / N) * (course3.length / 6);
        uv.push(0, v, 1, v);
      }
      for (let i = 0; i < N; i++) {
        const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
        idx.push(a, c, b, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: gt2, roughness: 1, side: THREE.DoubleSide }));
      m.receiveShadow = true;
      scene.add(m);
    }
    // 斜面 (土と岩・左右)
    {
      const et3 = earthTexture();
      et3.repeat.set(course3.length / 10, 1);
      const mat = new THREE.MeshStandardMaterial({ map: et3, roughness: 1, side: THREE.DoubleSide });
      for (const side of [1, -1]) {
        const pos = [], uv = [], idx = [];
        for (let i = 0; i <= N; i++) {
          const j = i % N;
          const p = samples[j], n = normals[j];
          pos.push(p.x + n.x * TOP * side, p.y + TOP_Y, p.z + n.z * TOP * side);
          pos.push(p.x + n.x * EDGE * side, 0, p.z + n.z * EDGE * side);
          const v = (i / N) * (course3.length / 10);
          uv.push(0, v, 1, v);
        }
        for (let i = 0; i < N; i++) {
          const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
          idx.push(a, b, c, b, d, c);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat);
        m.receiveShadow = true;
        scene.add(m);
      }
    }
  }

  // 大きな風車 (I20): 尾根の上・道の両側に並ぶ。道が風車の間を抜ける所 2 対 + 1 基。
  {
    const place = (s, lat, h, bladeLen) => {
      const i = ((Math.round(s * course3.N) % course3.N) + course3.N) % course3.N;
      const p = course3.samples[i], n = course3.normals[i];
      const x = p.x + n.x * lat, z = p.z + n.z * lat;
      buildWindmill(scene, world, x, z, h, p.y - 0.05, bladeLen);
    };
    place(0.22, -9.5, 15, 7.0);
    place(0.22, 9.5, 16, 7.4);   // 道が 2 基の間を抜ける
    place(0.52, -9.5, 17, 7.6);
    place(0.52, 9.5, 15.5, 7.0); // 北の尾根で 2 基
    place(0.70, 9.5, 14, 6.6);
    place(0.88, -9.5, 16.5, 7.2);
    place(0.88, 9.5, 15, 7.0);   // 戻りの 2 基
  }

  // 干し草の束 (尾根の上・InstancedMesh 1 個 = draw call +1)
  {
    const hayGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.0, 10);
    const hayMat = new THREE.MeshStandardMaterial({ map: hayTexture(), roughness: 1 });
    const COUNT = 14;
    const hay = new THREE.InstancedMesh(hayGeo, hayMat, COUNT);
    hay.castShadow = true;
    const m4 = new THREE.Matrix4();
    let hi = 0;
    for (let k = 0; k < COUNT; k++) {
      const s = (k / COUNT + 0.04) % 1;
      const i = ((Math.round(s * course3.N) % course3.N) + course3.N) % course3.N;
      const p = course3.samples[i], n = course3.normals[i];
      const side = k % 2 === 0 ? 1 : -1;
      const lat = side * (10.5 + Math.random() * 1.6);
      const x = p.x + n.x * lat, z = p.z + n.z * lat;
      m4.makeRotationY(Math.random() * Math.PI);
      m4.setPosition(x, p.y + 0.55, z);
      hay.setMatrixAt(hi++, m4);
    }
    hay.count = hi;
    scene.add(hay);
    world.ridgeHay = hay;
  }

  // 岩 (斜面に転ぶ石・InstancedMesh 1 個 = draw call +1)
  {
    const rockGeo = new THREE.IcosahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: C.iwa, roughness: 1 });
    const COUNT = 30;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, COUNT);
    rocks.castShadow = true;
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    let ri = 0;
    for (let k = 0; k < COUNT; k++) {
      const s = Math.random();
      const i = ((Math.round(s * course3.N) % course3.N) + course3.N) % course3.N;
      const p = course3.samples[i], n = course3.normals[i];
      const side = Math.random() < 0.5 ? 1 : -1;
      const lat = side * (15 + Math.random() * 13); // 斜面の上
      const t = (Math.abs(lat) - 13) / (31 - 13);   // 斜面の進行 (0=上・1=下)
      const y = (p.y - 0.05) * (1 - t);
      const x = p.x + n.x * lat, z = p.z + n.z * lat;
      const sc = 0.5 + Math.random() * 1.3;
      m4.makeRotationY(Math.random() * Math.PI * 2);
      m4.scale(new THREE.Vector3(sc, sc * (0.6 + Math.random() * 0.5), sc));
      m4.setPosition(x, y, z);
      rocks.setMatrixAt(ri++, m4);
      col.setHSL(0.08, 0.05, 0.35 + Math.random() * 0.2);
      rocks.setColorAt(ri - 1, col);
    }
    rocks.count = ri;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    scene.add(rocks);
    world.ridgeRocks = rocks;
  }

  // ---- 遠くの山 (I25): 空青の影・3 段の重なり (InstancedMesh 3 個 = draw call +3) ----
  // 手前 = 濃い空青・真ん中 = やや暗く・奥 = 薄い (大気の遠近法)。角度をずらして峰が重なる。
  world.mountainRings = [];
  {
    const coneGeo = new THREE.ConeGeometry(1, 1, 7);
    // I08 2 周目: 山は霧に混ぜない (fog=false)。従来は遠景の霧色に 6 割以上溶けて
    // 紙のように白んで見えていた。大気の遠近法は 3 段の色 (手前が濃く・奥が薄い) で表現する。
    const rings = [
      { color: 0x7fa8c4, count: 7, rMin: 860, rMax: 1000, hMin: 170, hMax: 320, phase: 0.4, yOff: -12 },
      { color: 0x93b8d0, count: 6, rMin: 1000, rMax: 1150, hMin: 200, hMax: 360, phase: 1.1, yOff: -16 },
      { color: 0xbcd6e4, count: 6, rMin: 1150, rMax: 1280, hMin: 230, hMax: 400, phase: 2.0, yOff: -20 },
    ];
    for (const ring of rings) {
      const mat = new THREE.MeshStandardMaterial({ color: ring.color, roughness: 1 });
      mat.fog = false; // 山は霧に混ぜない (I08 2 周目)
      const im = new THREE.InstancedMesh(coneGeo, mat, ring.count);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < ring.count; i++) {
        const a = (i / ring.count) * Math.PI * 2 + ring.phase + (Math.random() - 0.5) * 0.35;
        const r = ring.rMin + Math.random() * (ring.rMax - ring.rMin);
        const h = ring.hMin + Math.random() * (ring.hMax - ring.hMin);
        const ws = h * (1.15 + Math.random() * 0.5); // 峰の太さを変えて単調さを消す (I08 2 周目)
        m4.makeScale(ws, h, ws);
        m4.setPosition(5 + Math.cos(a) * r, h / 2 + ring.yOff, 90 + Math.sin(a) * r);
        im.setMatrixAt(i, m4);
      }
      scene.add(im);
      world.mountainRings.push(im);
    }
  }

  // ---- 雲 (上からでも下からでも見える・2 段) ----
  // I28: 20 枚の plane を InstancedMesh 3 個 (濃さ 3 段階ごと) にまとめた (draw call 20 → 3)。
  // 形・回転・大きさは従来どおり (行列を毎コマ更新して +x へ流れる・700m で_WRAP)。
  {
    const ct = cloudTexture();
    const mkMat = (op) => new THREE.MeshBasicMaterial({
      map: ct, transparent: true, opacity: op, depthWrite: false, fog: false,
      side: THREE.DoubleSide,
    });
    const mats = [mkMat(1.0), mkMat(0.85), mkMat(0.7)]; // I02 2 周目: 一段濃く
    const cloudGeo = new THREE.PlaneGeometry(1, 1); // 単位サイズ・毎インスタンスで scale
    const cloudData = [];
    const counts = [0, 0, 0];
    for (let i = 0; i < 32; i++) { // I08 2 周目: 24 → 32 枚 (draw call は +3 のまま)
      const mat = i % 3;
      cloudData.push({
        x: -700 + Math.random() * 1400,
        y: 170 + Math.random() * 160,
        z: -550 + Math.random() * 1100,
        rotY: Math.random() * Math.PI,
        s: 120 + Math.random() * 200,
        mat, idx: counts[mat]++,
      });
    }
    const ims = mats.map((m, mi) => {
      const im = new THREE.InstancedMesh(cloudGeo, m, counts[mi]);
      im.frustumCulled = false; // 雲は画面のどこにいても見える (bounding は単位平面)
      scene.add(im);
      world.clouds.push(im);
      return im;
    });
    world.cloudData = cloudData;
    world.updateCloudMatrices = () => {
      // I02 2 周目: 平面をほぼ水平 (-PI/2.6) から立て気味 (-PI/3.4) に。
      // 谷の底から見た時に雲が横に広がる (従来はほぼ真上からしか見えず薄かった)。
      const e = new THREE.Euler(-Math.PI / 3.4, 0, 0);
      const q = new THREE.Quaternion();
      const p = new THREE.Vector3();
      const sc = new THREE.Vector3();
      const m4 = new THREE.Matrix4();
      for (const c of cloudData) {
        e.set(-Math.PI / 2.6, c.rotY, 0);
        q.setFromEuler(e);
        p.set(c.x, c.y, c.z);
        sc.set(c.s, c.s * 0.55, 1);
        m4.compose(p, q, sc);
        ims[c.mat].setMatrixAt(c.idx, m4);
      }
      for (const im of ims) im.instanceMatrix.needsUpdate = true;
    };
    world.updateCloudMatrices();
  }

  // ---- 鳥の群れ (I25): 谷の上と北の空を回る ----
  world.birds = createBirds(scene, { fog: scene.fog });

  world.update = (dt, camera) => {
    // 空の球をカメラに跟随させる (I02 2 周目): 焼いた太陽の光が影の向きと
    // 常に一致する (球が原点固定のままだと kart の移動で光がずれる)。
    if (camera && camera.position && world.sky) world.sky.position.copy(camera.position);
    for (const b of world.windmills) b.rotation.z += dt * 1.4;
    if (world.riverTex) world.riverTex.offset.y -= dt * 0.06; // 川が流れる
    for (const c of world.cloudData) {
      c.x += dt * 2.2;
      if (c.x > 700) c.x = -700;
    }
    if (world.updateCloudMatrices) world.updateCloudMatrices();
    // 雲の影が地面を流れる (雲と同じ +x・2.2 m/s・タイルは 700m ごと)
    if (world.shadowOffset) world.shadowOffset.x -= dt * 2.2 / 700;
    if (world.birds) world.birds.update(dt);
  };

  return world;
}