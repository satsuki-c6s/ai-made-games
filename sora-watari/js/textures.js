// canvas でつくる模様 (床・縞・空・雲・光の粒)。外部画像は使わない。
import * as THREE from 'three';
import { PAL, PAL_CSS, D, D_CSS, rgba, shade, mix, cssHex } from './palette.js';

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

// 道の床: すないろの石積み (段違いの石割・1 石 2 m x 1 m) + 継ぎ目 +
// 中央のきんいろの破線。4 m x 4 m ぶんを 1 枚にする
// (コース側の uv は w/4, d/4 で繰り返す)。
// 回 50 (I05 2周目):  perfect な 2x2 グリッド から 段違い (running bond) の
// 石積み に した。旧 版は 点検写真で 「方眼紙」に 読めて いた。段違いに すると
// 石の 積み方 が 読める。行の高さ 128 px = 1 m・行ごとに 半ぶん (128 px) ずらす。
export function makeFloorTexture() {
  const [c, g] = canvas2d(512, 512);
  // 回 47 (I02 2周目): 地の 基準を すないろ から -0.11 暗くした 地にする。
  // 暗く して 継ぎ目と 陰を 出せる 余白を つくる。
  const base = shade(PAL.sand, -0.11, 0.02);
  const bw = 256, bh = 128;
  const dl = [0.015, -0.02, -0.01, 0.025, -0.015, 0.02];
  for (let row = 0; row < 4; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col < 3; col++) {
      const x = col * bw + off, y = row * bh;
      g.fillStyle = cssHex(shade(base, dl[(row * 3 + col + 9) % 6]));
      g.fillRect(x, y, bw, bh);
      // 石の 内側にやわらかい陰 (へこみの感じ) + 上端の ハイライト (べベル)
      const grad = g.createRadialGradient(
        x + bw / 2, y + bh / 2, bw * 0.12,
        x + bw / 2, y + bh / 2, bw * 0.55);
      grad.addColorStop(0, rgba(PAL.sand, 0));
      grad.addColorStop(1, rgba(PAL.pine, 0.15));
      g.fillStyle = grad;
      g.fillRect(x, y, bw, bh);
      g.fillStyle = rgba(PAL.sand, 0.22);
      g.fillRect(x, y + 1, bw, 2);
      g.fillStyle = rgba(PAL.pine, 0.22);
      g.fillRect(x, y + bh - 3, bw, 3);
      // 回 91 (I05 3周目): すみのいろの 埋め込み diamond (交互の 石だけ)。
      //   「設計された 道」の  rhythm と 色の .variation を 足す (5色の うち 1色)。
      //   淡いので 歩きの 目線は 遮らない (alpha 0.12/0.20)。
      if ((row + col) % 2 === 0) {
        const cx = x + bw / 2, cy = y + bh / 2;
        g.fillStyle = rgba(PAL.violet, 0.12);
        g.beginPath();
        g.moveTo(cx, cy - 24); g.lineTo(cx + 38, cy);
        g.lineTo(cx, cy + 24); g.lineTo(cx - 38, cy);
        g.closePath(); g.fill();
        g.strokeStyle = rgba(PAL.violet, 0.20);
        g.lineWidth = 2;
        g.stroke();
      }
      // Hairline crack (割れの 予感・5 個に 1 石)
      if ((row * 7 + col * 13 + 9) % 5 === 0) {
        g.strokeStyle = rgba(PAL.pine, 0.30);
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(x + 40, y + 18);
        g.lineTo(x + 96, y + 52);
        g.lineTo(x + 84, y + 96);
        g.stroke();
      }
    }
  }
  // 微細なノイズ (石の粒) — 回 50: 2600 → 3200 (粒面を 一段 密に)
  for (let i = 0; i < 3200; i++) {
    const a = Math.random() * 0.07;
    g.fillStyle = Math.random() < 0.5 ? rgba(PAL.pine, a) : rgba(PAL.gold, a * 0.8);
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // 継ぎ目: 横は 全行に 一本 (濃い溝 + 上端の ハイライト)、
  // 縦は 行ごとに 半ぶん ずれた 位置だけ (段違いの 証)。
  g.lineWidth = 6;
  g.strokeStyle = rgba(PAL.pine, 0.62);
  for (let row = 0; row <= 4; row++) {
    const y = row * bh;
    g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke();
    const off = (row % 2) * (bw / 2);
    for (let k = -1; k < 3; k++) {
      const x = off + k * bw;
      if (x < -8 || x > 520) continue;
      g.beginPath(); g.moveTo(x, row * bh); g.lineTo(x, row * bh + bh); g.stroke();
    }
  }
  g.lineWidth = 2;
  g.strokeStyle = rgba(PAL.sand, 0.35);
  for (let row = 0; row <= 4; row++) {
    const y = row * bh + 2;
    g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke();
    const off = (row % 2) * (bw / 2);
    for (let k = -1; k < 3; k++) {
      const x = off + k * bw + 2;
      if (x < -8 || x > 520) continue;
      g.beginPath(); g.moveTo(x, row * bh); g.lineTo(x, row * bh + bh); g.stroke();
    }
  }
  // 継ぎ目の 交わりにきんいろの留め金 (光る Dot) — 横継ぎ目 x 縦継ぎ目 の 交点
  g.fillStyle = rgba(PAL.gold, 0.75);
  for (let row = 0; row <= 4; row++) {
    const off = (row % 2) * (bw / 2);
    for (let k = -1; k < 3; k++) {
      const x = off + k * bw;
      if (x < -8 || x > 520) continue;
      g.beginPath(); g.arc(x, row * bh, 7, 0, Math.PI * 2); g.fill();
    }
  }
  // 中央の縦破線 (進行方向の目印・きんいろ)
  g.strokeStyle = rgba(PAL.gold, 0.55);
  g.lineWidth = 6;
  g.setLineDash([34, 26]);
  g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.stroke();
  g.setLineDash([]);
  // 車線の外側にごく淡い pine の導線 (道が読めるように)
  g.strokeStyle = rgba(PAL.pine, 0.16);
  g.lineWidth = 4;
  g.setLineDash([18, 30]);
  for (const x of [86, 426]) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke();
  }
  g.setLineDash([]);
  return tex(c);
}

// 床の roughness map (回 50・I05 2周目): 緑チャンネル = 粗さ。
// 白 (粗い) の 地に、走られて 磨けた 真ん中を 暗く (滑らかに) する。
// 太陽の 照り返しが 場所ごとに 違う ので 「人が 通った 道」が 光で 読める。
// データ用 map なので SRGBColorSpace を 付けない (tex() を 使わない)。
export function makeFloorRoughTexture() {
  const [c, g] = canvas2d(512, 512);
  g.fillStyle = cssHex(0xffffff);   // 粗さ 1.0 (継ぎ目と 石のふち)
  g.fillRect(0, 0, 512, 512);
  const worn = cssHex(mix(PAL.sand, PAL.pine, 0.55));    // 緑 ~0.57 → 磨けた 石の真ん中
  const edge = cssHex(mix(PAL.sand, PAL.pine, 0.10));    // 緑 ~0.83 → 石のふち (継ぎ目は白のままだが 粗い)
  const bw = 256, bh = 128;
  for (let row = 0; row < 4; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col < 3; col++) {
      const x = col * bw + off, y = row * bh;
      const grad = g.createRadialGradient(
        x + bw / 2, y + bh / 2, bw * 0.05,
        x + bw / 2, y + bh / 2, bw * 0.42);
      grad.addColorStop(0, worn);
      grad.addColorStop(1, edge);
      g.fillStyle = grad;
      g.fillRect(x, y, bw, bh);
    }
  }
  // 回 91 (I05 3周目): 縦の すれ傷の 帯 (通られた 軌道)。走者の 通り道 (x≈150/360)
  //   を やや 滑らかに (磨けた 色を 淡く 重ねる) — 横断の 磨けた 真ん中と 合わせて
  //   「通られた 道」が 縦の 筋まで 読む。
  g.save();
  for (const bx of [150, 360]) {
    const grad = g.createLinearGradient(bx - 46, 0, bx + 46, 0);
    grad.addColorStop(0, rgba(PAL.sand, 0));
    grad.addColorStop(0.5, rgba(mix(PAL.sand, PAL.pine, 0.45), 0.30));
    grad.addColorStop(1, rgba(PAL.sand, 0));
    g.fillStyle = grad;
    g.fillRect(bx - 46, 0, 92, 512);
  }
  g.restore();
  // 粒 (粗さの ばらつき)
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = rgba(PAL.pine, Math.random() * 0.10);
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// 障害物 (回る棒) 用の縞: さんごいろとすないろの斜め縞 + 危ない印 (三角と !)
// 回 50 (I05 2周目): 縞の右縁に pine の 影 (べベル) を 足して 縞が 浮かないように、
// 上下の 縁に こんまれの 帯 + すないろの リベット (制造された 金属の 感じ)。
export function makeHazardTexture() {
  const [c, g] = canvas2d(256, 128);
  g.fillStyle = PAL_CSS.coral;
  g.fillRect(0, 0, 256, 128);
  for (let i = -2; i < 10; i++) {
    const x0 = i * 32;
    g.strokeStyle = PAL_CSS.sand;
    g.lineWidth = 18;
    g.beginPath(); g.moveTo(x0, 140); g.lineTo(x0 + 60, -12); g.stroke();
    g.strokeStyle = rgba(PAL.pine, 0.35);   // 縞の 影縁 (べベル)
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(x0 + 11, 140); g.lineTo(x0 + 71, -12); g.stroke();
  }
  // 上下の 縁の帯 (こんまつ) + リベット (すないろ)
  g.fillStyle = rgba(PAL.pine, 0.85);
  g.fillRect(0, 0, 256, 9);
  g.fillRect(0, 119, 256, 9);
  g.fillStyle = rgba(PAL.sand, 0.8);
  for (let x = 16; x < 256; x += 32) {
    g.beginPath(); g.arc(x, 4.5, 2.4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x, 123.5, 2.4, 0, Math.PI * 2); g.fill();
  }
  // 縞の上にごく淡い陰 (縞が浮かないように)
  g.fillStyle = rgba(PAL.pine, 0.06);
  g.fillRect(0, 0, 256, 128);
  // 危ない印: こんまれの三角 + すないろの ! を 2 個
  drawWarnMark(g, 64, 64, 30);
  drawWarnMark(g, 192, 64, 30);
  return tex(c);
}

// 押し出す壁用の 模様 (回 50・I05 2周目): 壁の 面は ほぼ 正方形 (1.6 x 1.8 m)
// なので 1:1 の 256x256。棒の 縞 (2:1・縁の帯あり) と 分けて、
// こんまつ の 枠 + 中央の 大きい 危ない印 で 「壁」である ことを 一眼で 伝える。
export function makeWallTexture() {
  const [c, g] = canvas2d(256, 256);
  g.fillStyle = PAL_CSS.coral;
  g.fillRect(0, 0, 256, 256);
  // 斜め縞 (棒の 縞と 同じ 系統・間隔を 広めに)
  for (let i = -2; i < 8; i++) {
    const x0 = i * 48;
    g.strokeStyle = PAL_CSS.sand;
    g.lineWidth = 22;
    g.beginPath(); g.moveTo(x0, 268); g.lineTo(x0 + 84, -12); g.stroke();
    g.strokeStyle = rgba(PAL.pine, 0.35);
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(x0 + 14, 268); g.lineTo(x0 + 98, -12); g.stroke();
  }
  g.fillStyle = rgba(PAL.pine, 0.06);
  g.fillRect(0, 0, 256, 256);
  // こんまつ の 枠 (壁の ふち)
  g.strokeStyle = rgba(PAL.pine, 0.9);
  g.lineWidth = 14;
  g.strokeRect(7, 7, 242, 242);
  g.strokeStyle = rgba(PAL.sand, 0.5);
  g.lineWidth = 2;
  g.strokeRect(15, 15, 226, 226);
  // 四つ角の リベット
  g.fillStyle = rgba(PAL.sand, 0.85);
  for (const [x, y] of [[24, 24], [232, 24], [24, 232], [232, 232]]) {
    g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
  }
  // 中央の 大きい 危ない印
  drawWarnMark(g, 128, 128, 52);
  return tex(c);
}

// 摩耗の roughness map (回 91・I05 3周目): 回る棒 と 押し出す壁 の 金属に 載せる。
//   縞の 塗装が 擦れて 所々 滑らか (暗い) になり、こすりの 傷と 欠けは 粗い (明るい)。
//   material.roughness (hazard 0.32 / wall 0.36) が map を 掛けるので
//   実効 roughness が 面に 沿って 変わる — 「制造された 金属」が 一段 読める。
//   データ用 map なので SRGBColorSpace を 付けない (tex() を 使わない)。
//   色は 灰 = mix(sand, pine) のみ (test-palette-usage の 番人の 外に 出ない)。
export function makeWearRoughTexture() {
  const [c, g] = canvas2d(256, 256);
  // 地: 中の 灰 (roughness 0.32 x ~0.62 → 実効 ~0.20)
  g.fillStyle = cssHex(mix(PAL.sand, PAL.pine, 0.45));
  g.fillRect(0, 0, 256, 256);
  // 擦れて 滑らかな 帯 (斜め・縞と 同系統の 流れ)
  for (let i = 0; i < 5; i++) {
    const x0 = i * 56 - 10;
    const grad = g.createLinearGradient(x0, 0, x0 + 34, 256);
    grad.addColorStop(0, rgba(PAL.sand, 0));
    grad.addColorStop(0.5, rgba(mix(PAL.sand, PAL.pine, 0.68), 0.55));
    grad.addColorStop(1, rgba(PAL.sand, 0));
    g.fillStyle = grad;
    g.fillRect(x0 - 8, 0, 50, 256);
  }
  // 磨けた 斑 (点接触の つや)
  for (let i = 0; i < 7; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const r = 10 + Math.random() * 22;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(mix(PAL.sand, PAL.pine, 0.70), 0.5));
    grad.addColorStop(1, rgba(PAL.sand, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // こすりの 傷 (粗い 明るい 線)
  g.strokeStyle = rgba(mix(PAL.sand, PAL.pine, 0.12), 0.8);
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const a = Math.random() * Math.PI;
    const l = 8 + Math.random() * 26;
    g.lineWidth = 1 + Math.random() * 1.5;
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // 塗装の 欠け (一番 粗い + 地が 見える)
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    g.fillStyle = rgba(mix(PAL.sand, PAL.pine, 0.04), 0.9);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 3 + Math.random() * 5, y + 2 + Math.random() * 4);
    g.lineTo(x + 1 + Math.random() * 4, y + 4 + Math.random() * 5);
    g.closePath(); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// 三角 warning mark (こんまれの地・すないろの縁と !)
function drawWarnMark(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y - s);
  g.lineTo(x + s * 0.95, y + s * 0.72);
  g.lineTo(x - s * 0.95, y + s * 0.72);
  g.closePath();
  g.fillStyle = rgba(PAL.pine, 0.88);
  g.fill();
  g.strokeStyle = PAL_CSS.sand;
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = PAL_CSS.sand;
  g.fillRect(x - 3.5, y - s * 0.42, 7, s * 0.72);
  g.fillRect(x - 3.5, y + s * 0.40, 7, 7);
}

// 落ちる床: さんごいろのふち + ひび + 危ない印 (三角 !)
export function makeTileTexture() {
  const [c, g] = canvas2d(128, 128);
  g.fillStyle = D_CSS.tileBase;
  g.fillRect(0, 0, 128, 128);
  // 地に変奏 (タイルごとに単調にならないように)
  const grad = g.createRadialGradient(64, 64, 10, 64, 64, 90);
  grad.addColorStop(0, rgba(PAL.sand, 0.10));
  grad.addColorStop(1, rgba(PAL.pine, 0.10));
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = PAL_CSS.coral;
  g.lineWidth = 10;
  g.strokeRect(5, 5, 118, 118);
  // ひび (割れの予感) — 回 50: 枝を 1本 足して 割れが 読めるように
  g.strokeStyle = rgba(PAL.pine, 0.5);
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(20, 10); g.lineTo(58, 60); g.lineTo(40, 118);
  g.moveTo(58, 60); g.lineTo(110, 44);
  g.moveTo(58, 60); g.lineTo(74, 20);
  g.stroke();
  // 四つ角の bolt (こんまつ + すないろの ハイライト)
  for (const [x, y] of [[14, 14], [114, 14], [14, 114], [114, 114]]) {
    g.fillStyle = rgba(PAL.pine, 0.85);
    g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = rgba(PAL.sand, 0.7);
    g.beginPath(); g.arc(x - 1.2, y - 1.2, 1.6, 0, Math.PI * 2); g.fill();
  }
  // 危ない印 (小さい三角 !)
  drawWarnMark(g, 88, 88, 16);
  return tex(c);
}

// 動く床: さんごいろの縁取り + 矢印の模様
// (I04: 危ない所はさんごいろに統一。すみれいろは安全な光专用に下げた)
export function makeMovingTexture() {
  const [c, g] = canvas2d(128, 128);
  g.fillStyle = D_CSS.movingBase;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = PAL_CSS.coral;
  g.lineWidth = 8;
  g.strokeRect(4, 4, 120, 120);
  // 左右の矢印 (どっちにも動くしるこ)
  g.fillStyle = PAL_CSS.coral;
  g.beginPath(); g.moveTo(14, 64); g.lineTo(38, 46); g.lineTo(38, 82); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(114, 64); g.lineTo(90, 46); g.lineTo(90, 82); g.closePath(); g.fill();
  // 上下の隅にさんごいろの斜めハッチ (動く面の feeling)
  g.strokeStyle = rgba(PAL.coral, 0.45);
  g.lineWidth = 5;
  for (let i = 0; i < 5; i++) {
    const x = 20 + i * 22;
    g.beginPath(); g.moveTo(x, 14); g.lineTo(x + 12, 26); g.stroke();
    g.beginPath(); g.moveTo(x + 12, 102); g.lineTo(x, 114); g.stroke();
  }
  // 回 50: 上面の 上端に すないろの ハイライト (べベル・板が 浮く)
  g.fillStyle = rgba(PAL.sand, 0.3);
  g.fillRect(8, 8, 112, 3);
  g.fillStyle = rgba(PAL.pine, 0.25);
  g.fillRect(8, 117, 112, 3);
  return tex(c);
}

// 空: 黄昏のグラデーション + 地平の光の帯 + 星 + 雲のすじ + 太陽側の暖光。
// 回 69 (I23 2周目): 64×512 → 256×512。太陽側の暖光を 太陽の 方角 (球の u
//   ≈0.34 → x≈87) と 仰角 (y≈167) に 置く — 空の 模様と 太陽の 光盤 sprite が
//   同じ 場所を 語る。地平 (y≈256 = 水平線) に 光の帯 を 乗せて 「灯りのある
//   地平」に。色は 全部 rgba()/cssHex() の CSS 文字列 (回 26 の 教訓・
//   test-textures が 番人)。
export function makeSkyTexture() {
  const [c, g] = canvas2d(256, 512);
  const W = 256, H = 512;
  // 主グラデーション: 天頂 → すみれ → 霧 → さんご → さんご+きんいろ → すないろ
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, D_CSS.skyTop);
  grad.addColorStop(0.30, PAL_CSS.violet);
  grad.addColorStop(0.52, D_CSS.fog);
  grad.addColorStop(0.68, PAL_CSS.coral);
  grad.addColorStop(0.84, cssHex(mix(PAL.coral, PAL.gold, 0.45)));
  grad.addColorStop(1.0, PAL_CSS.sand);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // 太陽側の暖光: 広い きんいろの halo + 小さい 明るい core (光盤 sprite の 下)
  const sx = 87, sy = 167;
  let rg = g.createRadialGradient(sx, sy, 0, sx, sy, 110);
  rg.addColorStop(0, rgba(PAL.gold, 0.18));
  rg.addColorStop(0.5, rgba(PAL.gold, 0.07));
  rg.addColorStop(1, rgba(PAL.gold, 0));
  g.fillStyle = rg;
  g.fillRect(0, 0, W, H);
  rg = g.createRadialGradient(sx, sy, 0, sx, sy, 40);
  rg.addColorStop(0, rgba(mix(PAL.gold, PAL.sand, 0.4), 0.26));
  rg.addColorStop(1, rgba(PAL.gold, 0));
  g.fillStyle = rg;
  g.fillRect(0, 0, W, H);
  // 地平の光の帯: きんいろ + すないろ の やわらかい 楕円 2 重 (y≈256 = 地平)
  g.save();
  g.translate(W / 2, 258);
  g.scale(1, 0.22);
  rg = g.createRadialGradient(0, 0, 0, 0, 0, 210);
  rg.addColorStop(0, rgba(PAL.gold, 0.28));
  rg.addColorStop(0.6, rgba(PAL.gold, 0.10));
  rg.addColorStop(1, rgba(PAL.gold, 0));
  g.fillStyle = rg;
  g.beginPath(); g.arc(0, 0, 210, 0, Math.PI * 2); g.fill();
  rg = g.createRadialGradient(0, 0, 0, 0, 0, 120);
  rg.addColorStop(0, rgba(PAL.sand, 0.20));
  rg.addColorStop(1, rgba(PAL.sand, 0));
  g.fillStyle = rg;
  g.beginPath(); g.arc(0, 0, 120, 0, Math.PI * 2); g.fill();
  g.restore();
  // 上側の 空の 層 (pine の 淡い帯)
  for (let i = 0; i < 5; i++) {
    g.fillStyle = rgba(PAL.pine, 0.045 + (i % 2) * 0.02);
    g.fillRect(0, 16 + i * 36, W, 9 + (i % 3) * 5);
  }
  // 星 (上側だけ y<210・12% が 大きい + 淡い 輪郭)
  for (let i = 0; i < 150; i++) {
    const y = Math.random() * 210;
    const a = (0.25 + Math.random() * 0.6) * (1 - y / 230);
    const x = Math.random() * W;
    const big = Math.random() < 0.12;
    const s = big ? 2.4 : 1.4;
    if (big) {
      g.fillStyle = rgba(PAL.sand, a * 0.3);
      g.fillRect(x - 1.5, y - 1.5, s + 3, s + 3);
    }
    g.fillStyle = rgba(PAL.sand, a);
    g.fillRect(x, y, s, s);
  }
  // 雲のすじ: 中上帯 すみれ 6 + 中低帯 すないろ 14 (黄昏の流れ)
  for (let i = 0; i < 6; i++) {
    const y = 120 + Math.random() * 120;
    const w = 24 + Math.random() * 40;
    const rg2 = g.createRadialGradient(128, y, 0, 128, y, w);
    rg2.addColorStop(0, rgba(PAL.violet, 0.05 + Math.random() * 0.05));
    rg2.addColorStop(1, rgba(PAL.violet, 0));
    g.fillStyle = rg2;
    g.beginPath(); g.ellipse(128, y, w, w * 0.22, 0, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 14; i++) {
    const y = 260 + Math.random() * 160;
    const w = 20 + Math.random() * 46;
    const rg2 = g.createRadialGradient(128, y, 0, 128, y, w);
    rg2.addColorStop(0, rgba(PAL.sand, 0.05 + Math.random() * 0.08));
    rg2.addColorStop(1, rgba(PAL.sand, 0));
    g.fillStyle = rg2;
    g.beginPath(); g.ellipse(128, y, w, w * 0.26, 0, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 雲の海 の 地 (回 69・I23 2周目): 半透明の 地 + 光る blob + 灯り。
//   粒だけの 雲 plane と 違って 「面」として 読める。半透明のまま なので
//   下の 奈落が すきまから のぞけ、3 層の 深さになる (回 27 の 気づき)。
//   blob は 端で 折り返して 描く (repeat の 継ぎ目防止)。
export function makeCloudSeaTexture() {
  const [c, g] = canvas2d(512, 512);
  g.clearRect(0, 0, 512, 512);
  // 地: すないろと 霧の 混ぜ (半透明)
  g.fillStyle = rgba(mix(PAL.sand, D.fog, 0.45), 0.72);
  g.fillRect(0, 0, 512, 512);
  // 光る blob 230 (端で 折り返し)
  for (let i = 0; i < 230; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 18 + Math.random() * 46;
    const a = 0.05 + Math.random() * 0.11;
    for (const ox of [0, 512, -512]) {
      for (const oy of [0, 512, -512]) {
        if (ox === 0 && oy === 0) { /* 本体 */ }
        else if (x + ox < -r || x + ox > 512 + r || y + oy < -r || y + oy > 512 + r) continue;
        const grad = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        grad.addColorStop(0, rgba(PAL.sand, a));
        grad.addColorStop(1, rgba(PAL.sand, 0));
        g.fillStyle = grad;
        g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill();
      }
    }
  }
  // 灯り 26 (きんいろの 淡い dot — 海に 浮く 遠くの 灯り)
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const grad = g.createRadialGradient(x, y, 0, x, y, 6);
    grad.addColorStop(0, rgba(mix(PAL.gold, PAL.sand, 0.3), 0.5));
    grad.addColorStop(1, rgba(PAL.gold, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
  }
  return tex(c, 3, 3);
}

// 奈落の 底 (回 69・I23 2周目): 中心が 暗い → 外が 霧に 溶ける 放射。
//   fog を 有効に して 置くので 遠縁は 地平の 霧と 繋がり、「底の ない
//   霧の谷」が できる。雲の海 (明るい 面) → すきま → 暗い 底 の 3 層目。
export function makeAbyssTexture() {
  const [c, g] = canvas2d(256, 256);
  const grad = g.createRadialGradient(128, 128, 8, 128, 128, 182);
  grad.addColorStop(0.0, cssHex(shade(PAL.pine, -0.14, -0.04)));
  grad.addColorStop(0.55, cssHex(mix(PAL.pine, D.fog, 0.55)));
  grad.addColorStop(1.0, D_CSS.fog);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  // 谷の 霧のすじ (深さの 手より)
  for (let i = 0; i < 10; i++) {
    const y = 40 + Math.random() * 176;
    const grad2 = g.createRadialGradient(128, y, 0, 128, y, 90);
    grad2.addColorStop(0, rgba(D.fog, 0.10));
    grad2.addColorStop(1, rgba(D.fog, 0));
    g.fillStyle = grad2;
    g.beginPath(); g.ellipse(128, y, 90, 26, 0, 0, Math.PI * 2); g.fill();
  }
  return tex(c);
}

// 雲: やわらかい blob の集合 (透明背景)
export function makeCloudTexture() {
  const [c, g] = canvas2d(512, 256);
  g.clearRect(0, 0, 512, 256);
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * 512;
    const y = 60 + Math.random() * 160;
    const r = 20 + Math.random() * 55;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.05 + Math.random() * 0.12;
    grad.addColorStop(0, rgba(PAL.sand, a));
    grad.addColorStop(1, rgba(PAL.sand, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// 光の粒 (particle 用・白〜きんいろの放射)
export function makeGlowTexture() {
  const [c, g] = canvas2d(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  // 中心は明るいなきんいろ (明度変奏)。外側はきんいろの透明。
  grad.addColorStop(0, rgba(D.glowMid, 1));
  grad.addColorStop(0.3, rgba(D.glowMid, 0.8));
  grad.addColorStop(1, rgba(PAL.gold, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 回 97 (I11 3周目): 埃・煙の 「ふわふわ」 模様 (白・アルファのみ使用)。
//  soft プール (fx.js) の粒は 従来 完全な 円だった ので、重なりあう
//  不規則な blob + 縁の ラジアル マスクで 「埃の 塊」 の形に した。
//  色は 白のまま (粒子ごとの aColor が 掛ける) ので palette の 出生地を
//  崩さない。アルファ チャンネルだけ 使うので colorSpace は 変えない。
export function makePuffTexture() {
  const [c, g] = canvas2d(128, 128);
  g.clearRect(0, 0, 128, 128);
  // 不規則な blob の 重なり (中心から 離れすぎない 位置に 7 個)
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    const rr = i === 0 ? 0 : 10 + Math.random() * 22;
    const x = 64 + Math.cos(a) * rr;
    const y = 64 + Math.sin(a) * rr;
    const r = 26 + Math.random() * 22;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.28)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // 縁を 丸く 消す (マスク): 半径 58 で 1 → 64 で 0。blob の はみ出しを
  //  切り落として 「角のない 塊」 に する。
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(58 / 64, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c);
  return t;
}

// 遠景の浮石: こんまれの層 + 粒 + きんいろの鉱脈 (flatShading と合う模様)
// 回 50 (I05 2周目): 点検写真で 浮石が 黒い 塊に 読めて いた ので
// 地を 一段 明るく (shade +0.05 → +0.12)、層の コントラストを 上げ、
// 鉱脈を 点ではなく 曲がった 筋 (線) に した。黄昏の 空に 浮く 岩の 色を 戻す。
export function makeRockTexture() {
  const [c, g] = canvas2d(256, 256);
  // 回 91 (I05 3周目): 地を +0.12 → +0.18 (点検で 依然 黒い 塊に 読めて いた)。
  g.fillStyle = cssHex(shade(PAL.pine, 0.18));
  g.fillRect(0, 0, 256, 256);
  // 空の 映り (上): すみれを 淡く 重ねる (黄昏の 空を 受ける 上面向き)
  let grad = g.createLinearGradient(0, 0, 0, 150);
  grad.addColorStop(0, rgba(mix(PAL.pine, PAL.violet, 0.5), 0.16));
  grad.addColorStop(1, rgba(PAL.violet, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 150);
  // 地平の 灯り (下): さんごを ごく淡く (雲の海に 沈む 側)
  grad = g.createLinearGradient(0, 256, 0, 170);
  grad.addColorStop(0, rgba(PAL.coral, 0.08));
  grad.addColorStop(1, rgba(PAL.coral, 0));
  g.fillStyle = grad;
  g.fillRect(0, 170, 256, 86);
  // 層 (水平の明度帯) — 上ほど 明るく (空の 光を 受ける 上面向き)
  for (let i = 0; i < 8; i++) {
    const y = (i / 8) * 256;
    const up = 1 - i / 8;
    g.fillStyle = rgba(i % 2 ? PAL.pine : PAL.sand, 0.08 + Math.random() * 0.06 + up * 0.05);
    g.fillRect(0, y, 256, 256 / 8);
  }
  // 粒 (岩の粒面)
  for (let i = 0; i < 2200; i++) {
    const a = Math.random() * 0.10;
    g.fillStyle = Math.random() < 0.6 ? rgba(PAL.pine, a) : rgba(PAL.sand, a * 0.7);
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // 割れ (dark pine の 短い 筋) — 回 91: 10 → 14 本 (岩の 歴史を 一段)
  g.strokeStyle = rgba(PAL.pine, 0.4);
  g.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 30);
    g.stroke();
  }
  // きんいろの鉱脈 (曲がった 筋・bloom が拾うほどではない淡さ)
  for (let i = 0; i < 4; i++) {
    let x = Math.random() * 256, y = Math.random() * 256;
    g.strokeStyle = rgba(PAL.gold, 0.30 + Math.random() * 0.15);
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (Math.random() - 0.5) * 60;
      y += (Math.random() - 0.5) * 40;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  return tex(c);
}

// 遠景の シルエットの 模様 (回 91・I05 3周目): 浮島/尖塔の 断面に 縦の 勾配を 載せる。
//   上 = 空の 光を 受ける 側 (すみれを 混ぜる) / 下 = 霧の 谷に 溶ける 側。
//   層の 横帯 と 遠くの 灯り (きんいろの dot) を 足して 「平らな 切り抜き」では
//   なく 「遠くの 島」に 読ませる。fogMix は 手前/奥の 2 層で 違う 値を 渡す。
//   cone/cylinder の uv (v: 下 0 → 上 1) に 合わせて 描く (canvas 上 = v=1)。
export function makeSilhouetteTexture(fogMix) {
  const [c, g] = canvas2d(64, 256);
  const top = mix(mix(PAL.pine, PAL.violet, 0.35), D.fog, fogMix * 0.7);
  const mid = mix(PAL.pine, D.fog, fogMix);
  const bot = mix(PAL.pine, D.fog, Math.min(0.95, fogMix + 0.30));
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, cssHex(top));
  grad.addColorStop(0.55, cssHex(mid));
  grad.addColorStop(1.0, cssHex(bot));
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 256);
  // 層の 横帯 (岩の 積み方)
  for (let i = 0; i < 6; i++) {
    g.fillStyle = rgba(PAL.pine, 0.10);
    g.fillRect(0, 40 + i * 36, 64, 4);
  }
  // 遠くの 灯り (島の 上ぶたに 浮く きんいろの dot)
  for (let i = 0; i < 5; i++) {
    const x = 8 + Math.random() * 48, y = 16 + Math.random() * 44;
    const rg = g.createRadialGradient(x, y, 0, x, y, 5);
    rg.addColorStop(0, rgba(mix(PAL.gold, PAL.sand, 0.3), 0.55));
    rg.addColorStop(1, rgba(PAL.gold, 0));
    g.fillStyle = rg;
    g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 看板の 共通の 部品 (I29 2周目): 紋章と 木目 板を 看板 2 種で 使い回す。
//   色は 5 色の組みのみ (さんごいろ = 警告色 は 使わない)。
function woodPanel(g, w, h) {
  g.fillStyle = cssHex(shade(PAL.pine, 0.04));
  g.fillRect(0, 0, w, h);
  g.strokeStyle = rgba(PAL.pine, 0.5);
  g.lineWidth = 3;
  for (let y = 32; y < h; y += 32) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
  }
  for (let i = 0; i < 700; i++) {
    g.fillStyle = rgba(i % 2 ? PAL.sand : PAL.pine, 0.05);
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}

function goldFrame(g, w, h) {
  g.strokeStyle = PAL_CSS.gold;
  g.lineWidth = 6;
  g.strokeRect(6, 6, w - 12, h - 12);
  g.lineWidth = 2;
  g.strokeRect(16, 16, w - 32, h - 32);
}

// ホタルコの紋章: 頭上の光球 (放射のうしろ光) + 八面体の体 + すみれの diamond。
//   (cx, cy) = 八面体の中心。s = 大きさ (1 = 最初の回の尺寸)。
function emblemMark(g, cx, cy, s) {
  const grad = g.createRadialGradient(cx, cy - 40 * s, 2, cx, cy - 40 * s, 20 * s);
  grad.addColorStop(0, rgba(D.glowMid, 1));
  grad.addColorStop(0.5, rgba(PAL.gold, 0.85));
  grad.addColorStop(1, rgba(PAL.gold, 0));
  g.fillStyle = grad;
  g.beginPath(); g.arc(cx, cy - 40 * s, 20 * s, 0, Math.PI * 2); g.fill();
  // 八面体 (上下の三角 = 走り手の体)
  g.fillStyle = PAL_CSS.sand;
  g.strokeStyle = rgba(PAL.pine, 0.8);
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx, cy - 26 * s); g.lineTo(cx + 18 * s, cy); g.lineTo(cx - 18 * s, cy);
  g.closePath(); g.fill(); g.stroke();
  g.beginPath();
  g.moveTo(cx - 18 * s, cy); g.lineTo(cx + 18 * s, cy); g.lineTo(cx, cy + 26 * s);
  g.closePath(); g.fill(); g.stroke();
  // すみれのきらび (diamond 2 個・左右)
  g.fillStyle = rgba(PAL.violet, 0.9);
  for (const dx of [-44 * s, 44 * s]) {
    g.beginPath();
    g.moveTo(cx + dx, cy - 16 * s); g.lineTo(cx + dx + 7 * s, cy - 6 * s);
    g.lineTo(cx + dx, cy + 4 * s); g.lineTo(cx + dx - 7 * s, cy - 6 * s);
    g.closePath(); g.fill();
  }
}

// 看板 (I29): こんまつ木の板 + きんいろの枠 + ホタルコの紋章 (光球と八面体)
//   + 帯道のリボンと上向きの矢印。文字は使わず 紋章だけで 意味を伝える。
//   色は 5 色の組みのみ (さんごいろ = 警告色 は 使わない)。
export function makeSignTexture() {
  const [c, g] = canvas2d(256, 160);
  woodPanel(g, 256, 160);
  goldFrame(g, 256, 160);
  emblemMark(g, 128, 90, 1);
  // 帯道のリボン (すないろの地 + こんまれの縁 + きんいろの破線)
  g.fillStyle = rgba(PAL.sand, 0.92);
  g.fillRect(52, 128, 112, 14);
  g.strokeStyle = rgba(PAL.pine, 0.7);
  g.lineWidth = 2;
  g.strokeRect(52, 128, 112, 14);
  g.strokeStyle = PAL_CSS.gold;
  g.lineWidth = 3;
  g.setLineDash([10, 8]);
  g.beginPath(); g.moveTo(54, 135); g.lineTo(162, 135); g.stroke();
  g.setLineDash([]);
  // 上向きの矢印 (進む方 = 上)
  g.fillStyle = PAL_CSS.gold;
  g.fillRect(192, 126, 8, 18);
  g.beginPath();
  g.moveTo(196, 116); g.lineTo(206, 130); g.lineTo(186, 130);
  g.closePath(); g.fill();
  return tex(c);
}

// 分かれ道の看板 (I29 2周目): 紋章の上に 左右の 大きい矢印 + 2 本の帯道。
//   「ここから 道が 2 つに 分かれる」を 文字なしで 伝える。矢印は きんいろ
//   (光る物 の色 — 案内は 警告ではないので さんごいろ を 使わない)。
export function makeSignForkTexture() {
  const [c, g] = canvas2d(256, 160);
  woodPanel(g, 256, 160);
  goldFrame(g, 256, 160);
  emblemMark(g, 128, 52, 0.7);
  // 左右の矢印 (きんいろ + すないろの縁)
  const arrow = (dir) => {
    g.fillStyle = PAL_CSS.gold;
    g.strokeStyle = rgba(PAL.sand, 0.6);
    g.lineWidth = 2;
    g.beginPath();
    // 軸 (中心から 外へ) + 先 (外側の三角)
    g.moveTo(128 + dir * 14, 92);
    g.lineTo(128 + dir * 62, 92);
    g.lineTo(128 + dir * 62, 82);
    g.lineTo(128 + dir * 84, 100);
    g.lineTo(128 + dir * 62, 118);
    g.lineTo(128 + dir * 62, 108);
    g.lineTo(128 + dir * 14, 108);
    g.closePath();
    g.fill(); g.stroke();
  };
  arrow(-1); arrow(1);
  // 分かれた 2 本の帯道 (すないろの地 + こんまれの縁 + すみれの diamond)
  for (const dir of [-1, 1]) {
    g.fillStyle = rgba(PAL.sand, 0.92);
    g.fillRect(128 + dir * 24 - (dir < 0 ? 62 : 0), 130, 62, 12);
    g.strokeStyle = rgba(PAL.pine, 0.7);
    g.lineWidth = 2;
    g.strokeRect(128 + dir * 24 - (dir < 0 ? 62 : 0), 130, 62, 12);
    g.fillStyle = rgba(PAL.violet, 0.9);
    const dx = 128 + dir * 55;
    g.beginPath();
    g.moveTo(dx, 131); g.lineTo(dx + 5, 136); g.lineTo(dx, 141); g.lineTo(dx - 5, 136);
    g.closePath(); g.fill();
  }
  return tex(c);
}

// 旗 (I29): すないろの地 + こんまれの縁 + きんいろの八面体紋章 + すみれの diamond
export function makeFlagTexture() {
  const [c, g] = canvas2d(128, 64);
  g.fillStyle = PAL_CSS.sand;
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = rgba(PAL.pine, 0.85);
  g.lineWidth = 6;
  g.strokeRect(3, 3, 122, 58);
  // きんいろの八面体 (縦にのびた ひし形)
  g.fillStyle = PAL_CSS.gold;
  g.beginPath();
  g.moveTo(64, 12); g.lineTo(80, 32); g.lineTo(64, 52); g.lineTo(48, 32);
  g.closePath(); g.fill();
  // すみれの小さい diamond (左右)
  g.fillStyle = rgba(PAL.violet, 0.85);
  for (const x of [24, 104]) {
    g.beginPath();
    g.moveTo(x, 24); g.lineTo(x + 6, 32); g.lineTo(x, 40); g.lineTo(x - 6, 32);
    g.closePath(); g.fill();
  }
  return tex(c);
}

// 門のぼーな (のぼり): こんまつ地 + きんいろの文字風模様
export function makeBannerTexture() {
  const [c, g] = canvas2d(256, 64);
  g.fillStyle = PAL_CSS.pine;
  g.fillRect(0, 0, 256, 64);
  // 回 91 (I05 3周目): 布の 織り (横の 細い 線) + 上下の べベル。
  //   点検で 垂れ幕が 「purple の 平板」に 読めて いた のが 対象。
  for (let y = 6; y < 64; y += 4) {
    g.fillStyle = rgba(PAL.sand, 0.05);
    g.fillRect(0, y, 256, 1);
  }
  g.fillStyle = rgba(PAL.sand, 0.18);
  g.fillRect(0, 0, 256, 3);
  g.fillStyle = rgba(PAL.pine, 0.35);
  g.fillRect(0, 61, 256, 3);
  g.strokeStyle = PAL_CSS.gold;
  g.lineWidth = 4;
  g.strokeRect(3, 3, 250, 58);
  // 紋の rhythm: きんいろの dot と すみれの diamond を 交互に
  for (let i = 0; i < 8; i++) {
    const x = 20 + i * 32;
    if (i % 2 === 0) {
      g.fillStyle = PAL_CSS.gold;
      g.beginPath();
      g.arc(x, 32, 7, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = rgba(PAL.violet, 0.9);
      g.beginPath();
      g.moveTo(x, 22); g.lineTo(x + 8, 32); g.lineTo(x, 42); g.lineTo(x - 8, 32);
      g.closePath(); g.fill();
      g.strokeStyle = rgba(PAL.sand, 0.5);
      g.lineWidth = 1.5;
      g.stroke();
    }
  }
  return tex(c);
}
// I30 2周目: 前の走り手の 頭上の 「何 m 先か」 の ちいさな ラベル。
//   距離は 整数 m で 変わる ので 文字列ごとに キャッシュする —
//   canvas を 描き直すのは 値が 変わったときだけ (通常 数秒に 1回)。
//   色は 5色の 組みのみ: こんまつ の 地・きんいろ の 縁・すないろ の 文字。
// I14 3周目: キャッシュの 上限と LRU。ラベルは「前の走り手まで N m」の
//   整数値で、走っている間に 次々と 値が 変わる (1 m ごとに 1 枚)。
//   無制限だと 1 プレイで 百枚近い 模様が たまり、teardown まで
//   GPU の 記憶が 増えっぱなしだった。上限を 超えたら 最も 古く
//   使われたものを dispose する (Map は 挿入順なので 先頭が 最古)。
//   表示は 1 枚だけ なので 24 枚あれば 十分 (値が 往復しても 描き直しは
//   値が 変わったコマだけ — canvas の 再描画は 軽い)。
export const GAP_LABEL_CACHE_MAX = 24;
const _gapLabelCache = new Map();
export function makeGapLabelTexture(text) {
  const hit = _gapLabelCache.get(text);
  if (hit) {
    // LRU: 使ったら  newest へ 移す (delete + set で 挿入順の 末尾へ)。
    _gapLabelCache.delete(text);
    _gapLabelCache.set(text, hit);
    return hit;
  }
  const [c, g] = canvas2d(128, 64);
  // 角丸の 札: こんまつ の 地 + きんいろ の 縁
  const r = 14;
  g.beginPath();
  g.moveTo(r + 3, 3);
  g.lineTo(125 - r, 3); g.arcTo(125, 3, 125, 3 + r, r);
  g.lineTo(125, 61 - r); g.arcTo(125, 61, 125 - r, 61, r);
  g.lineTo(r + 3, 61); g.arcTo(3, 61, 3, 61 - r, r);
  g.lineTo(3, 3 + r); g.arcTo(3, 3, r + 3, 3, r);
  g.closePath();
  g.fillStyle = rgba(PAL.pine, 0.82);
  g.fill();
  g.strokeStyle = PAL_CSS.gold;
  g.lineWidth = 3;
  g.stroke();
  // すないろの 文字 (背后に こんまつ の 影 — 明るい 雲の海でも 読めるように)
  g.font = 'bold 34px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = rgba(PAL.pine, 0.9);
  g.fillText(text, 66, 35);
  g.fillStyle = PAL_CSS.sand;
  g.fillText(text, 64, 33);
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  _gapLabelCache.set(text, t);
  // I14 3周目: 上限を 超えたぶんを 最古から 解放する (使わなくなった 模様)。
  while (_gapLabelCache.size > GAP_LABEL_CACHE_MAX) {
    const oldest = _gapLabelCache.keys().next().value;
    _gapLabelCache.get(oldest).dispose();
    _gapLabelCache.delete(oldest);
  }
  return t;
}

// I14 3周目: ラウンドと やり直しの 境目用 — 直近の 何枚かだけ 残して
//   他を 解放する (main.js の cleanupRoundResources から 呼ぶ)。
//   前のラウンドの ラベルは 次のラウンドでは まず 使わないので、
//   数枚 残すだけで あとは 必要になってから 描き直せば いいため。
export function pruneGapLabelTextures(keep = 4) {
  while (_gapLabelCache.size > keep) {
    const oldest = _gapLabelCache.keys().next().value;
    _gapLabelCache.get(oldest).dispose();
    _gapLabelCache.delete(oldest);
  }
}

// I14 3周目: 検査用 — いま キャッシュに 残っている 枚数。
export function gapLabelCacheSize() {
  return _gapLabelCache.size;
}

// I30 2周目: teardown で キャッシュの 模様を 全部 解放する。
export function disposeGapLabelTextures() {
  for (const t of _gapLabelCache.values()) t.dispose();
  _gapLabelCache.clear();
}
