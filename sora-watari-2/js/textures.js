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
      // 回 156 (I52 2周目): 縦の べベル — 石の 左縁に 淡い sand の 1本 /
      //   右縁に 淡い pine の 1本 (角の 明るい線)。横の べベルだけだと
      //   「積み重ねた 紙」に 読めて いた ので、縦を 足して 石を 立体の
      //   塊に 読ませる。alpha は 横より 一段 淡く (主役は 継ぎ目)。
      g.fillStyle = rgba(PAL.sand, 0.15);
      g.fillRect(x + 1, y, 2, bh);
      g.fillStyle = rgba(PAL.pine, 0.13);
      g.fillRect(x + bw - 3, y, 3, bh);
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
      // 回 156 (I52 2周目): corner chip — 石の 角が 欠けた 小さな 傷
      //   (明るい 露出面 + その 下に 淡い 陰)。4 個に 1 石・角は 交互。
      //   「通られた 道」の 歴史を 継ぎ目と 汚れに 続けて 角まで 足す。
      if ((row * 5 + col * 3 + 2) % 4 === 0) {
        const cxp = (row + col) % 2 ? x + bw - 8 : x + 4;
        const cyp = (row * 2 + col) % 2 ? y + bh - 8 : y + 4;
        g.fillStyle = rgba(PAL.sand, 0.45);
        g.beginPath();
        g.moveTo(cxp, cyp);
        g.lineTo(cxp + 7, cyp + 2);
        g.lineTo(cxp + 2, cyp + 6);
        g.closePath();
        g.fill();
        g.fillStyle = rgba(PAL.pine, 0.22);
        g.fillRect(cxp - 1, cyp + 6, 8, 2);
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
  // 回 126 (I52): 汚れ — 継ぎ目に 沿って 溜まる 泥と、ランダムな 暗い斑。
  //   alpha は 0.11 まで (歩きの 目線は 遮らない — 石の 積み方は そのまま
  //   読める)。雨や 靴の 泥はねが 「通られた 道」に 历史を 足す。
  for (let i = 0; i < 6; i++) {
    // 横継ぎ目 (row の 境界 y) に 沿った だぶつき
    const y = (1 + Math.floor(Math.random() * 3)) * 128;
    const x = Math.random() * 512;
    const w = 30 + Math.random() * 60;
    const grad = g.createLinearGradient(0, y - 14, 0, y + 10);
    grad.addColorStop(0, rgba(PAL.pine, 0));
    grad.addColorStop(0.7, rgba(PAL.pine, 0.07 + Math.random() * 0.04));
    grad.addColorStop(1, rgba(PAL.pine, 0));
    g.fillStyle = grad;
    g.fillRect(x - w / 2, y - 14, w, 24);
  }
  for (let i = 0; i < 9; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 14 + Math.random() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(PAL.pine, 0.05 + Math.random() * 0.05));
    grad.addColorStop(1, rgba(PAL.pine, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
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
  // 回 156 (I52 2周目): 角の 明るい線 — 上下の 帯の 内側に すないろの
  //   細い 1本 (帯が 「塗られた」ではなく 「折り返された 金属」に 読める)。
  g.fillStyle = rgba(PAL.sand, 0.50);
  g.fillRect(0, 9, 256, 2);
  g.fillRect(0, 117, 256, 2);
  // 回 156 (I52 2周目): 塗装の 欠け — 縞の 上に すないろの 小さな 傷
  //   (roughness map の 欠けと 対応する 色の 側)。7 個だけ (縞の 読みは 保つ)。
  for (let i = 0; i < 7; i++) {
    const x = Math.random() * 256, y = 12 + Math.random() * 104;
    g.fillStyle = rgba(PAL.sand, 0.55);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 4 + Math.random() * 4, y + 2);
    g.lineTo(x + 1, y + 4 + Math.random() * 3);
    g.closePath();
    g.fill();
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
  // 回 156 (I52 2周目): 汚れと 擦れ傷 — 壁の 下に 溜まる 暗い 斑 (雨だれ)
  //   と ランダム斑・明るい 短い 傷 (はじかれた 走り手の 歴史)。床と 木に
  //   同じ 語彙で 壁だけ 「新品」に 見えないように する。
  for (let i = 0; i < 8; i++) {
    const x = Math.random() * 256;
    const y = i < 5 ? 170 + Math.random() * 80 : Math.random() * 256;
    const r = 12 + Math.random() * 26;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(PAL.pine, 0.10 + Math.random() * 0.07));
    grad.addColorStop(1, rgba(PAL.pine, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = rgba(PAL.sand, 0.35);
  for (let i = 0; i < 12; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const a = Math.random() * Math.PI;
    const l = 6 + Math.random() * 16;
    g.lineWidth = 1 + Math.random();
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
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

// 回 126 (I52): 柵の木目 — 横板 4 枚 + 木目 + 節 + 板の継ぎ目 +
//   上端の明るい縁 (べベル) + 汚れ (はねた泥)。柵は 従来 門の柱と同じ
//   無地の pine 材質で 「金属の構造物」と 区別が つかなかった ので、
//   木として 読める模様を 作った。地は pine より 一段 明るく (shade +0.10)
//   — 「木」は 金属より 明るく ざらつく、という 直感に 合わせる。
//   色は 5色の 組みのみ (mix/shade/rgba のみ — test-palette-usage の 番人の 内)。
export function makeWoodTexture() {
  const [c, g] = canvas2d(256, 256);
  g.fillStyle = cssHex(shade(PAL.pine, 0.10));
  g.fillRect(0, 0, 256, 256);
  // 横板 4 枚 (64 px ごと) — 板ごとに 明度を変えて 単調に しない
  const plankH = 64;
  for (let p = 0; p < 4; p++) {
    const y0 = p * plankH;
    g.fillStyle = rgba(p % 2 ? PAL.sand : PAL.pine, 0.07);
    g.fillRect(0, y0, 256, plankH);
    // 木目 (横の 波形のすじ — いわくつきの 筋ではなく 滑らかな 波)
    for (let i = 0; i < 9; i++) {
      const y = y0 + 7 + i * 6.2;
      g.strokeStyle = rgba(i % 3 ? PAL.pine : PAL.sand, 0.10 + Math.random() * 0.08);
      g.lineWidth = 1 + Math.random() * 1.3;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 32; x <= 256; x += 32) {
        g.lineTo(x, y + Math.sin(x * 0.045 + i * 2.1 + p * 1.3) * 2.4);
      }
      g.stroke();
    }
    // 節 (3 枚の板に 1 つずつ — 同心の 楕円)
    if (p !== 2) {
      const kx = 40 + Math.random() * 176, ky = y0 + 22 + Math.random() * 20;
      for (let r = 8; r >= 2; r -= 2) {
        g.strokeStyle = rgba(PAL.pine, 0.32);
        g.lineWidth = 1.6;
        g.beginPath(); g.ellipse(kx, ky, r * 1.6, r, 0.3, 0, Math.PI * 2); g.stroke();
      }
      g.fillStyle = rgba(PAL.pine, 0.30);
      g.beginPath(); g.ellipse(kx, ky, 2.4, 1.6, 0.3, 0, Math.PI * 2); g.fill();
    }
    // 板の継ぎ目 (濃い溝) + 上端の 明るい縁 (べベル・角の Bright line)
    g.fillStyle = rgba(PAL.pine, 0.55);
    g.fillRect(0, y0, 256, 3);
    g.fillStyle = rgba(PAL.sand, 0.42);
    g.fillRect(0, y0 + 3, 256, 2);
    // 回 156 (I52 2周目): 釘 — 板の 両端に こんまれの dot + すないろの
    //   ハイライト。木が 「積まれた」だけでなく 「留められた」板として
    //   読めるように (金属の panel と 部品の 語彙を 共有する)。
    for (const nx of [12, 244]) {
      g.fillStyle = rgba(PAL.pine, 0.70);
      g.beginPath(); g.arc(nx, y0 + plankH / 2, 2.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgba(PAL.sand, 0.60);
      g.beginPath(); g.arc(nx - 0.8, y0 + plankH / 2 - 0.8, 1.1, 0, Math.PI * 2); g.fill();
    }
  }
  // 汚れ (雨はねの 暗い斑 — 継ぎ目の下と ランダム)
  for (let i = 0; i < 12; i++) {
    const x = Math.random() * 256;
    const y = i < 6 ? (Math.floor(Math.random() * 4) * plankH + 6 + Math.random() * 18)
                    : Math.random() * 256;
    const r = 10 + Math.random() * 24;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(PAL.pine, 0.10 + Math.random() * 0.08));
    grad.addColorStop(1, rgba(PAL.pine, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // 微細な粒 (木の粒面)
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rgba(Math.random() < 0.5 ? PAL.pine : PAL.sand, Math.random() * 0.06);
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return tex(c);
}

// 回 126 (I52): 木の roughness map — 白 (粗い) の地に、磨れた 板の表面を
//   暗く (滑らかに)、継ぎ目と 節を 粗く (明るい) 残す。木目に 沿って 粗さが
//   面で 違う ので 「製造された 木」が 読める。データ用 map なので
//   SRGBColorSpace を 付けない (tex() を 使わない)。
export function makeWoodRoughTexture() {
  const [c, g] = canvas2d(256, 256);
  g.fillStyle = cssHex(0xffffff);   // 粗さ 1.0 (地の基準)
  g.fillRect(0, 0, 256, 256);
  const plankH = 64;
  for (let p = 0; p < 4; p++) {
    const y0 = p * plankH;
    // 板の表面 (磨けて 滑らか — 緑 ~0.6)
    const grad = g.createLinearGradient(0, y0, 0, y0 + plankH);
    grad.addColorStop(0, rgba(mix(PAL.sand, PAL.pine, 0.42), 0.85));
    grad.addColorStop(0.5, rgba(mix(PAL.sand, PAL.pine, 0.50), 0.85));
    grad.addColorStop(1, rgba(mix(PAL.sand, PAL.pine, 0.42), 0.85));
    g.fillStyle = grad;
    g.fillRect(0, y0 + 4, 256, plankH - 7);
    // 継ぎ目 (粗い — 白のまま) + 上端の 磨れた 縁
    g.fillStyle = rgba(PAL.pine, 0.10);
    g.fillRect(0, y0 + 5, 256, 2);
  }
  // 粒 (粗さのばらつき)
  for (let i = 0; i < 700; i++) {
    g.fillStyle = rgba(PAL.pine, Math.random() * 0.12);
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// 回 126 (I52): 構造物 (pine 材質) の 金属パネル — 2x2 の panel +
//   継ぎ目 (濃い溝) + 継ぎ目の 明るい縁 (べベル) + リベット + 汚れ。
//   pine 材質の color (こんまつ) に 掛け算されるので、地は 明るい灰
//   (mix(sand, pine, 0.10) ≈ すないろ寄り) に して 色を 落としたままに
//   する。継ぎ目 = 暗い、縁 = 地より 明るい (sand) — 「制造された
//   金属の 板」が 門の柱・housing・台座に 乗る。Gray は mix(sand,pine)
//   のみ (test-palette-usage の 番人の 外に 出ない)。
export function makePanelTexture() {
  const [c, g] = canvas2d(256, 256);
  const base = mix(PAL.sand, PAL.pine, 0.10);   // 明るい灰 (掛け算で 淡い pine)
  g.fillStyle = cssHex(base);
  g.fillRect(0, 0, 256, 256);
  // panel ごとに やわらかい 陰 (へこみの感じ) — 2x2
  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      const x0 = px * 128, y0 = py * 128;
      const grad = g.createRadialGradient(x0 + 64, y0 + 64, 12, x0 + 64, y0 + 64, 92);
      grad.addColorStop(0, rgba(PAL.sand, 0.10));
      grad.addColorStop(1, rgba(PAL.pine, 0.14));
      g.fillStyle = grad;
      g.fillRect(x0, y0, 128, 128);
    }
  }
  // 継ぎ目 (x=0,128 / y=0,128 — 256 は 次タイルの 0 と 重なるので 描かない)
  g.strokeStyle = rgba(PAL.pine, 0.55);
  g.lineWidth = 5;
  for (const v of [0, 128]) {
    g.beginPath(); g.moveTo(v, 0); g.lineTo(v, 256); g.stroke();
    g.beginPath(); g.moveTo(0, v); g.lineTo(256, v); g.stroke();
  }
  // 継ぎ目の 明るい縁 (べベル — 溝の 右/下に 1 本の sand)
  g.strokeStyle = rgba(PAL.sand, 0.55);
  g.lineWidth = 2;
  for (const v of [0, 128]) {
    g.beginPath(); g.moveTo(v + 4, 0); g.lineTo(v + 4, 256); g.stroke();
    g.beginPath(); g.moveTo(0, v + 4); g.lineTo(256, v + 4); g.stroke();
  }
  // リベット (panel の 四つ角 — こんまつ の dot + すないろの ハイライト)
  for (const v of [0, 128]) {
    for (const [ox, oy] of [[14, 14], [114, 14], [14, 114], [114, 114]]) {
      const x = v + ox, y = v + oy;
      g.fillStyle = rgba(PAL.pine, 0.55);
      g.beginPath(); g.arc(x, y, 4.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgba(PAL.sand, 0.65);
      g.beginPath(); g.arc(x - 1.2, y - 1.2, 1.6, 0, Math.PI * 2); g.fill();
    }
  }
  // 回 156 (I52 2周目): 梳き筋 (brushed streak) — 横方向の 細かい 1本線。
  //   ノイズだけでは 「紙」に 読めるので、方向の ある 筋で 金属の 梳き面を
  //   出す。alpha は 0.05〜0.10 (粒面より 淡く — 模様は 継ぎ目のまま)。
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * 256;
    g.strokeStyle = rgba(Math.random() < 0.5 ? PAL.sand : PAL.pine, 0.05 + Math.random() * 0.05);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y + (Math.random() - 0.5) * 3);
    g.stroke();
  }
  // 回 156 (I52 2周目): 縁の 擦れ傷 — 継ぎ目に 沿った 短い 明るい 傷
  //   (角の 塗装が 擦れて 地が 出た 感じ)。べベルの 线与え ではなく
  //   断続の 短線なので 「傷」して 読める。
  g.strokeStyle = rgba(PAL.sand, 0.40);
  for (let i = 0; i < 10; i++) {
    const v = (i % 2) * 128;
    const along = Math.random() * 240;
    const l = 10 + Math.random() * 14;
    g.lineWidth = 1 + Math.random();
    g.beginPath();
    if (i % 2 === 0) { g.moveTo(along, v + 6); g.lineTo(along + l, v + 6); }
    else { g.moveTo(v + 6, along); g.lineTo(v + 6, along + l); }
    g.stroke();
  }
  // 汚れ (panel 下部に 溜まる 暗い 斑 + ランダム)
  for (let i = 0; i < 10; i++) {
    const x = Math.random() * 256;
    const y = i < 5 ? 100 + Math.random() * 150 : Math.random() * 256;
    const r = 12 + Math.random() * 26;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(PAL.pine, 0.09 + Math.random() * 0.07));
    grad.addColorStop(1, rgba(PAL.pine, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // 下方向の ごく淡い 汚れの勾配 (雨だれの 跡)
  const dg = g.createLinearGradient(0, 150, 0, 256);
  dg.addColorStop(0, rgba(PAL.pine, 0));
  dg.addColorStop(1, rgba(PAL.pine, 0.10));
  g.fillStyle = dg;
  g.fillRect(0, 150, 256, 106);
  // 微細なノイズ (金属の 粒面)
  for (let i = 0; i < 1100; i++) {
    g.fillStyle = rgba(Math.random() < 0.5 ? PAL.pine : PAL.sand, Math.random() * 0.05);
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return tex(c);
}

// 回 126 (I52): 落ちる床・動く床の roughness map — 白 (粗い) の地に、
//   踏まれて 磨けた 真ん中を 暗く (滑らかに)、ふちと ひびを 粗く 残す。
//   床 (makeFloorRoughTexture) と 同じ 考え方を 板に 合わせたもの。
//   tile と moving で 別々の 1 枚ずつ 呼ぶ (共有すると disposeCourseMaterials
//   が 同じ texture を 2 回 解放して 「二重解放」の 番人に 掛かる —
//   摩耗の roughness と 同じ 流儀)。データ用 map なので SRGBColorSpace を
//   付けない (tex() を 使わない)。
export function makePlateRoughTexture() {
  const [c, g] = canvas2d(128, 128);
  g.fillStyle = cssHex(0xffffff);   // 粗さ 1.0 (ふちと 継ぎ目)
  g.fillRect(0, 0, 128, 128);
  // 磨けた 真ん中 (緑 ~0.55 → 踏まれる 轨道が 滑らかに)
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, rgba(mix(PAL.sand, PAL.pine, 0.55), 0.9));
  grad.addColorStop(1, rgba(mix(PAL.sand, PAL.pine, 0.12), 0.55));
  g.fillStyle = grad;
  g.fillRect(10, 10, 108, 108);
  // こすりの 傷 (粗い 明るい 線)
  g.strokeStyle = rgba(mix(PAL.sand, PAL.pine, 0.08), 0.7);
  for (let i = 0; i < 16; i++) {
    const x = 12 + Math.random() * 104, y = 12 + Math.random() * 104;
    const a = Math.random() * Math.PI;
    const l = 6 + Math.random() * 16;
    g.lineWidth = 1 + Math.random();
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // 粒 (粗さのばらつき)
  for (let i = 0; i < 500; i++) {
    g.fillStyle = rgba(PAL.pine, Math.random() * 0.10);
    g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- 回 187 (I52 3周目): bump map
// 色 map に 描いた 継ぎ目・汚れ・角の 明るい線を、灰階の 「起伏」と しても
// 描く — bumpMap が 溝と べベルに 光を 当てて 読むので、石・木・金属の
// 質感が 色の 模様だけでなく 面の 光の 陰で も 読める になる。
//   流儀: 中の 灰 (rgb(128,128,128)) = 平坦・明るい 所 = 盛り上がった
//   所・暗い 所 = へこんだ 所 (溝・ひび・節)。
//   配置は 色 map と 同じ 割り (石の 段違い・板 4 枚・panel 2x2・縞と
//   リベットの 位置) — 溝が 色の 継ぎ目と ずれると 錯覚が 壊れる。
//   データ用 map なので SRGBColorSpace を 付けない (roughness map と
//   同じ 流儀)。同一の texture は 2 材質で 共有しない (二重解放の 番人)。
//   色は 灰の rgba()/rgb() 文字列 のみ (test-palette-usage の 番人の 内)。
export function makeFloorBumpTexture() {
  const [c, g] = canvas2d(512, 512);
  g.fillStyle = 'rgb(128,128,128)';   // 平坦の 基準
  g.fillRect(0, 0, 512, 512);
  const bw = 256, bh = 128;
  // 石: やや 盛る (中心が 明るく・ふちが 暗い) — 石の 塊が 起伏になる
  for (let row = 0; row < 4; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col < 3; col++) {
      const x = col * bw + off, y = row * bh;
      const grad = g.createRadialGradient(
        x + bw / 2, y + bh / 2, bw * 0.10,
        x + bw / 2, y + bh / 2, bw * 0.55);
      grad.addColorStop(0, 'rgba(255,255,255,0.10)');
      grad.addColorStop(1, 'rgba(0,0,0,0.10)');
      g.fillStyle = grad;
      g.fillRect(x, y, bw, bh);
      // べベル: 上/左の 縁は 明るい (盛り上がった 縁)・下/右は 暗い (溝の 影)
      g.fillStyle = 'rgba(255,255,255,0.30)';
      g.fillRect(x, y + 1, bw, 2);
      g.fillRect(x + 1, y, 2, bh);
      g.fillStyle = 'rgba(0,0,0,0.30)';
      g.fillRect(x, y + bh - 3, bw, 3);
      g.fillRect(x + bw - 3, y, 3, bh);
      // ひび (へこむ — 色の 割れと 同じ 位置)
      if ((row * 7 + col * 13 + 9) % 5 === 0) {
        g.strokeStyle = 'rgba(0,0,0,0.35)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x + 40, y + 18);
        g.lineTo(x + 96, y + 52);
        g.lineTo(x + 84, y + 96);
        g.stroke();
      }
      // corner chip (露出した 面 = 盛る)
      if ((row * 5 + col * 3 + 2) % 4 === 0) {
        const cxp = (row + col) % 2 ? x + bw - 8 : x + 4;
        const cyp = (row * 2 + col) % 2 ? y + bh - 8 : y + 4;
        g.fillStyle = 'rgba(255,255,255,0.40)';
        g.beginPath();
        g.moveTo(cxp, cyp);
        g.lineTo(cxp + 7, cyp + 2);
        g.lineTo(cxp + 2, cyp + 6);
        g.closePath();
        g.fill();
      }
    }
  }
  // 継ぎ目 (溝 — 暗い) — 色の 継ぎ目と 同じ 位置
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.lineWidth = 6;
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
  // 留め金 (継ぎ目の 交わり — 色の きんいろ dot と 同じ 位置・盛り上がった 点)
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let row = 0; row <= 4; row++) {
    const off = (row % 2) * (bw / 2);
    for (let k = -1; k < 3; k++) {
      const x = off + k * bw;
      if (x < -8 || x > 520) continue;
      g.beginPath(); g.arc(x, row * bh, 6, 0, Math.PI * 2); g.fill();
    }
  }
  // 粒 (細かい 起伏の ばらつき)
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// 回 187 (I52 3周目): 柵の 木の bump — 板の継ぎ目 (溝)・上端の べベル・
//   木目 (細かい 溝)・節 (へこみ)・釘 (盛り上がった 点)。配置は
//   makeWoodTexture と 同じ (板 4 枚 × 64 px・釘は 板の 両端)。
export function makeWoodBumpTexture() {
  const [c, g] = canvas2d(256, 256);
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, 256, 256);
  const plankH = 64;
  for (let p = 0; p < 4; p++) {
    const y0 = p * plankH;
    // 板ごとに わずかな 高さ差 (積まれた 板の 段)
    g.fillStyle = p % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
    g.fillRect(0, y0, 256, plankH);
    // 木目 (細かい へこみの すじ — 色の 木目と 同じ 波形)
    for (let i = 0; i < 9; i++) {
      const y = y0 + 7 + i * 6.2;
      g.strokeStyle = 'rgba(0,0,0,0.12)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 32; x <= 256; x += 32) {
        g.lineTo(x, y + Math.sin(x * 0.045 + i * 2.1 + p * 1.3) * 2.4);
      }
      g.stroke();
    }
    // 節 (へこみ)
    if (p !== 2) {
      const kx = 40 + Math.random() * 176, ky = y0 + 22 + Math.random() * 20;
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.beginPath(); g.ellipse(kx, ky, 5, 3.2, 0.3, 0, Math.PI * 2); g.fill();
    }
    // 板の継ぎ目 (溝) + 上端の 明るい べベル
    g.fillStyle = 'rgba(0,0,0,0.50)';
    g.fillRect(0, y0, 256, 3);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(0, y0 + 3, 256, 2);
    // 釘 (盛り上がった 点 — 色の 釘と 同じ 位置)
    for (const nx of [12, 244]) {
      g.fillStyle = 'rgba(255,255,255,0.60)';
      g.beginPath(); g.arc(nx, y0 + plankH / 2, 2.6, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// 回 187 (I52 3周目): 構造物 (金属 panel) の bump — panel の 継ぎ目 (溝)・
//   べベル (明るい)・リベット (盛り上がった 点)・panel 中心の ややな 盛り。
//   配置は makePanelTexture と 同じ (2x2 の panel・継ぎ目 x=0,128)。
export function makePanelBumpTexture() {
  const [c, g] = canvas2d(256, 256);
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, 256, 256);
  // panel 中心を やや 盛る (2x2)
  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      const x0 = px * 128, y0 = py * 128;
      const grad = g.createRadialGradient(x0 + 64, y0 + 64, 12, x0 + 64, y0 + 64, 92);
      grad.addColorStop(0, 'rgba(255,255,255,0.10)');
      grad.addColorStop(1, 'rgba(0,0,0,0.10)');
      g.fillStyle = grad;
      g.fillRect(x0, y0, 128, 128);
    }
  }
  // 継ぎ目 (溝 — 暗い) + べベル (溝の 右/下 — 明るい)
  g.strokeStyle = 'rgba(0,0,0,0.50)';
  g.lineWidth = 5;
  for (const v of [0, 128]) {
    g.beginPath(); g.moveTo(v, 0); g.lineTo(v, 256); g.stroke();
    g.beginPath(); g.moveTo(0, v); g.lineTo(256, v); g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 2;
  for (const v of [0, 128]) {
    g.beginPath(); g.moveTo(v + 4, 0); g.lineTo(v + 4, 256); g.stroke();
    g.beginPath(); g.moveTo(0, v + 4); g.lineTo(256, v + 4); g.stroke();
  }
  // リベット (panel の 四つ角 — 色の リベットと 同じ 位置・盛り上がった 点)
  for (const v of [0, 128]) {
    for (const [ox, oy] of [[14, 14], [114, 14], [14, 114], [114, 114]]) {
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath(); g.arc(v + ox, v + oy, 4.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.beginPath(); g.arc(v + ox - 1, v + oy - 1, 1.6, 0, Math.PI * 2); g.fill();
    }
  }
  // 梳き筋 (細かい 起伏 — 色より 淡く)
  for (let i = 0; i < 40; i++) {
    const y = Math.random() * 256;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, y); g.lineTo(256, y + (Math.random() - 0.5) * 3); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// 回 187 (I52 3周目): 回る棒の bump — 上下の 帯 (盛る)・帯の 内側の
//   明るい線・リベット (盛る)・縞の 境界 (細かい 溝)・塗装の 欠け (へこむ)。
//   配置は makeHazardTexture と 同じ (帯 9 px・リベット x=16..240 step 32)。
export function makeHazardBumpTexture() {
  const [c, g] = canvas2d(256, 128);
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, 256, 128);
  // 縞の境界 (細かい 溝 — 塗装面は 连续なので 境界だけ 読む)
  g.strokeStyle = 'rgba(0,0,0,0.14)';
  g.lineWidth = 2;
  for (let i = -2; i < 10; i++) {
    const x0 = i * 32;
    g.beginPath(); g.moveTo(x0, 140); g.lineTo(x0 + 60, -12); g.stroke();
  }
  // 上下の 帯 (盛る) + 帯の 内側の 明るい 線 (折り返された 金属の 縁)
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.fillRect(0, 0, 256, 9);
  g.fillRect(0, 119, 256, 9);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(0, 9, 256, 2);
  g.fillRect(0, 117, 256, 2);
  // リベット (盛り上がった 点)
  g.fillStyle = 'rgba(255,255,255,0.60)';
  for (let x = 16; x < 256; x += 32) {
    g.beginPath(); g.arc(x, 4.5, 2.4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x, 123.5, 2.4, 0, Math.PI * 2); g.fill();
  }
  // 塗装の 欠け (へこむ)
  for (let i = 0; i < 7; i++) {
    const x = Math.random() * 256, y = 12 + Math.random() * 104;
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 4 + Math.random() * 4, y + 2);
    g.lineTo(x + 1, y + 4 + Math.random() * 3);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// 回 187 (I52 3周目): 押し出す壁の bump — 枠 (やや 盛る)・枠の 内側の
//   明るい線・四つ角の リベット (盛る)・縞の 境界・擦り傷 (へこむ)。
//   配置は makeWallTexture と 同じ (枠 7..249・リベット 四つ角)。
export function makeWallBumpTexture() {
  const [c, g] = canvas2d(256, 256);
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, 256, 256);
  // 縞の境界 (細かい 溝)
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.lineWidth = 2;
  for (let i = -2; i < 8; i++) {
    const x0 = i * 48;
    g.beginPath(); g.moveTo(x0, 268); g.lineTo(x0 + 84, -12); g.stroke();
  }
  // 枠 (やや 盛る) + 内側の 明るい 線
  g.strokeStyle = 'rgba(255,255,255,0.16)';
  g.lineWidth = 14;
  g.strokeRect(7, 7, 242, 242);
  g.strokeStyle = 'rgba(255,255,255,0.30)';
  g.lineWidth = 2;
  g.strokeRect(15, 15, 226, 226);
  // 四つ角の リベット (盛り上がった 点)
  g.fillStyle = 'rgba(255,255,255,0.60)';
  for (const [x, y] of [[24, 24], [232, 24], [24, 232], [232, 232]]) {
    g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
  }
  // 擦り傷 (へこむ 短線 — 色の 明るい傷は 露出した 金属 = 溝)
  g.strokeStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 12; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const a = Math.random() * Math.PI;
    const l = 6 + Math.random() * 16;
    g.lineWidth = 1 + Math.random();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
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
  // 回 156 (I52 2周目): 汚れと 縁の 擦れ — さんごの ふちの 内側に
  //   すないろの 細い 1本 (角の 明るい線) + 暗い 斑 (踏まれた 歴史)。
  g.strokeStyle = rgba(PAL.sand, 0.30);
  g.lineWidth = 2;
  g.strokeRect(12, 12, 104, 104);
  for (let i = 0; i < 5; i++) {
    const x = 20 + Math.random() * 88, y = 20 + Math.random() * 88;
    const r = 8 + Math.random() * 16;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(PAL.pine, 0.08 + Math.random() * 0.06));
    grad.addColorStop(1, rgba(PAL.pine, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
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
  // 回 156 (I52 2周目): 汚れと 縁の 擦れ — 落ちる床と 同じ 語彙
  //   (ふちの 内側の 明るい 1本 + 暗い 斑)。動く床も 「使われた 板」に。
  g.strokeStyle = rgba(PAL.sand, 0.30);
  g.lineWidth = 2;
  g.strokeRect(12, 12, 104, 104);
  for (let i = 0; i < 5; i++) {
    const x = 20 + Math.random() * 88, y = 20 + Math.random() * 88;
    const r = 8 + Math.random() * 16;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(PAL.pine, 0.08 + Math.random() * 0.06));
    grad.addColorStop(1, rgba(PAL.pine, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return tex(c);
}

// 空: 黄昏のグラデーション + 地平の光の帯 + 星 + 雲のすじ + 太陽側の暖光。
// 回 69 (I23 2周目): 64×512 → 256×512。太陽側の暖光を 太陽の 方角 (球の u
//   ≈0.34 → x≈87) と 仰角 (y≈167) に 置く — 空の 模様と 太陽の 光盤 sprite が
//   同じ 場所を 語る。地平 (y≈256 = 水平線) に 光の帯 を 乗せて 「灯りのある
//   地平」に。色は 全部 rgba()/cssHex() の CSS 文字列 (回 26 の 教訓・
//   test-textures が 番人)。
// 回 153 (I49 2周目): 時間帯ごとの 光の 方角 と 空の halo の 位置。
//   空の 模様 (暖かい 光の patch) と 太陽の 光盤 sprite (stage.js) は 同じ
//   場所を 語る 契約 — 旧版は 方角を 全時間帯 共通 (SUN_DIR 据え置き) に
//   して いたため halo も 固定 (87,167) だった。回 153 から 時間帯ごとに
//   方角を 変える (朝=左後ろの 低い 陽 / 正午=高い 真上 / 夜=右の 月光 /
//   黄昏=旧値のまま — 点検写真の 連続性) ので、halo の 位置も 方角から
//   計算する (球の UV: u=方角・v=極角。黄昏の 旧値 (87,167) は この 式の
//    dusk の 答えと 一致する — test-mood が 検査)。
//   球の u 継ぎ目 (x=0 と x=256 が 同じ 経度) で halo が 両断される 穴も
//   併せて 直す: haloWrap は ±W ぶん ずらして 描き、継ぎ目でも 途切れなく
//   する (旧版は 黄昏の halo が x=-23 まで はみ出して 継ぎ目で 切れていた)。
export const SUN_DIRS = {
  dusk:    [36, 42, 58],    // 黄昏 — 右後ろの 高い 方 (旧値・点検の 連続性)
  morning: [-46, 26, 40],   // 朝 — 左後ろの 低い 陽 (長い 影 = 奥行き)
  night:   [52, 40, -18],   // 夜 — 右の 月光 (横からの 影)
  day:     [14, 70, 22],    // 正午 — 高い 真上 (短い 影・強い 上面)
  // 回 175 (I41 3周目): 明け方 — 左前の 低い 陽 (唯一の  backlight —
  //   他は 後ろ/上)。遠景の 石柱が 地平の 光に 照らされて 剪影になる。
  dawn:    [-52, 15, -34],
  // 回 205 (I41 4周目): 深夜 — 高い 前上の 月 (右前の 高い 方)。夜より一段 高く
  //   鋭い 影 — 星の 下を 通る 月明かり。
  midnight: [8, 62, -30],
};

// 方角 → 空の 256×512 canvas 上の halo 中心 (球の UV 対応)。
export function sunHalo(dir, W = 256, H = 512) {
  const n = Math.hypot(dir[0], dir[1], dir[2]);
  const y = Math.max(-1, Math.min(1, dir[1] / n));
  const theta = Math.acos(y);                 // 天頂からの 極角
  let phi = Math.atan2(dir[2], -dir[0]);      // three の SphereGeometry の u
  if (phi < 0) phi += Math.PI * 2;
  return [phi / (Math.PI * 2) * W, theta / Math.PI * H];
}

// halo を (cx,cy) に 描く。半径ぶんの 矩形を 埋める かわりに canvas 全面を
// 埋める (起動時 1回だけ — コストは 無い)。u 継ぎ目を 跨ぐ halo は ±W ずらし
// で 描いて 途切れなく する (はみ出す ぶんは 省く)。
function haloWrap(g, W, H, cx, cy, r, stops) {
  for (const ox of [0, -W, W]) {
    const x = cx + ox;
    if (x + r < 0 || x - r > W) continue;
    const rg = g.createRadialGradient(x, cy, 0, x, cy, r);
    for (const [t, col] of stops) rg.addColorStop(t, col);
    g.fillStyle = rg;
    g.fillRect(0, 0, W, H);
  }
}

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
  //   回 153: 位置は sunHalo(SUN_DIRS.dusk) (旧値 (87,167) と 一致)・継ぎ目 対策。
  const [sx, sy] = sunHalo(SUN_DIRS.dusk);
  haloWrap(g, W, H, sx, sy, 110, [
    [0, rgba(PAL.gold, 0.18)], [0.5, rgba(PAL.gold, 0.07)], [1, rgba(PAL.gold, 0)],
  ]);
  haloWrap(g, W, H, sx, sy, 40, [
    [0, rgba(mix(PAL.gold, PAL.sand, 0.4), 0.26)], [1, rgba(PAL.gold, 0)],
  ]);
  // 地平の光の帯: きんいろ + すないろ の やわらかい 楕円 2 重 (y≈256 = 地平)
  //   回 153: u 継ぎ目を 跨ぐ 帯も ±W ずらしで 描く (旧版は 両断だった)。
  for (const ox of [0, -W, W]) {
    g.save();
    g.translate(W / 2 + ox, 258);
    g.scale(1, 0.22);
    let rg = g.createRadialGradient(0, 0, 0, 0, 0, 210);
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
  }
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

// 回 123 (I49): 朝の空 — 全体が 明るく、地平は 薄い 桃金。
//   星は 上側に 数個だけ 残る (黄昏より 少ない)。雲のすじは すないろの
//   やわらかい 帯。光盤 sprite と 同じ 位置 (sunHalo) に 暖かい halo を 置く。
//   回 153 (I49 2周目): 朝の 陽は 左後ろの 低い 方角 (SUN_DIRS.morning) —
//   影が 伸びて 奥行きが 読める 方角に した (影の フラストラムは ±40 の
//   まま — 方角が 違っても 走者の 周り 40 m を 覆う)。
export function makeMorningSkyTexture() {
  const [c, g] = canvas2d(256, 512);
  const W = 256, H = 512;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, D_CSS.morningSkyTop);
  grad.addColorStop(0.30, cssHex(mix(PAL.violet, PAL.sand, 0.25)));
  grad.addColorStop(0.52, D_CSS.morningFog);
  grad.addColorStop(0.70, cssHex(mix(PAL.gold, PAL.sand, 0.40)));
  grad.addColorStop(1.0, PAL_CSS.sand);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // 太陽側の暖光 (朝の 低い 陽 — 核を 地平の 近くに 置く)
  //   回 153: 位置は sunHalo(SUN_DIRS.morning) — 左後ろの 低い 方角。
  const [sx, sy] = sunHalo(SUN_DIRS.morning);
  haloWrap(g, W, H, sx, sy, 120, [
    [0, rgba(PAL.gold, 0.22)], [0.5, rgba(PAL.gold, 0.08)], [1, rgba(PAL.gold, 0)],
  ]);
  haloWrap(g, W, H, sx, sy, 42, [
    [0, rgba(mix(PAL.gold, PAL.sand, 0.35), 0.30)], [1, rgba(PAL.gold, 0)],
  ]);
  // 明け方の 光の帯 (回 153 で 追加 — 朝の 性格を 空でも 語る)
  for (const ox of [0, -W, W]) {
    g.save();
    g.translate(W / 2 + ox, 262);
    g.scale(1, 0.18);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, 170);
    rg.addColorStop(0, rgba(mix(PAL.gold, PAL.sand, 0.3), 0.16));
    rg.addColorStop(0.6, rgba(PAL.gold, 0.06));
    rg.addColorStop(1, rgba(PAL.gold, 0));
    g.fillStyle = rg;
    g.beginPath(); g.arc(0, 0, 170, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // 上側の 空の 層 ( pine の 淡い帯 — 黄昏より 薄く)
  for (let i = 0; i < 4; i++) {
    g.fillStyle = rgba(PAL.pine, 0.03 + (i % 2) * 0.015);
    g.fillRect(0, 20 + i * 40, W, 8 + (i % 3) * 4);
  }
  // 星 (上側だけ・24 個と 少ない — 朝の 残星)
  for (let i = 0; i < 24; i++) {
    const y = Math.random() * 170;
    const a = (0.2 + Math.random() * 0.4) * (1 - y / 200);
    const x = Math.random() * W;
    g.fillStyle = rgba(PAL.sand, a);
    g.fillRect(x, y, 1.4, 1.4);
  }
  // 雲のすじ (すないろ 8 + きんいろがかる 中低帯 6)
  for (let i = 0; i < 8; i++) {
    const y = 120 + Math.random() * 140;
    const w = 26 + Math.random() * 44;
    const rg2 = g.createRadialGradient(128, y, 0, 128, y, w);
    rg2.addColorStop(0, rgba(PAL.sand, 0.06 + Math.random() * 0.07));
    rg2.addColorStop(1, rgba(PAL.sand, 0));
    g.fillStyle = rg2;
    g.beginPath(); g.ellipse(128, y, w, w * 0.24, 0, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 6; i++) {
    const y = 270 + Math.random() * 150;
    const w = 22 + Math.random() * 40;
    const rg2 = g.createRadialGradient(128, y, 0, 128, y, w);
    rg2.addColorStop(0, rgba(mix(PAL.gold, PAL.sand, 0.5), 0.05 + Math.random() * 0.05));
    rg2.addColorStop(1, rgba(PAL.sand, 0));
    g.fillStyle = rg2;
    g.beginPath(); g.ellipse(128, y, w, w * 0.26, 0, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 回 123 (I49): 夜の空 — ごく 深い 天頂 → 夜霧 → かすかな 地平。
//   星 260 (黄昏より 多く 明るい) + 天の川 の 淡い帯 +
//   地平に きんいろの ごく 薄い 光の帯 (夜の街の灯り)。
//   月の光盤は sprite が 担う (空の 模様には 描かない)。
export function makeNightSkyTexture() {
  const [c, g] = canvas2d(256, 512);
  const W = 256, H = 512;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, D_CSS.nightSkyTop);
  grad.addColorStop(0.34, cssHex(mix(PAL.pine, PAL.violet, 0.40)));
  grad.addColorStop(0.56, D_CSS.nightFog);
  grad.addColorStop(0.78, cssHex(mix(PAL.violet, PAL.pine, 0.35)));
  grad.addColorStop(1.0, cssHex(shade(PAL.pine, -0.14)));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // 天の川 (斜めの 淡い帯 — 粒の 星を 沿って 散らす)
  g.save();
  g.translate(150, 120);
  g.rotate(-0.5);
  const mw = g.createRadialGradient(0, 0, 0, 0, 0, 150);
  mw.addColorStop(0, rgba(PAL.sand, 0.05));
  mw.addColorStop(0.6, rgba(PAL.violet, 0.03));
  mw.addColorStop(1, rgba(PAL.violet, 0));
  g.fillStyle = mw;
  g.beginPath(); g.ellipse(0, 0, 160, 44, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  // 星 (上側 y<300・260 個 — 黄昏より 多く 明るい)
  for (let i = 0; i < 260; i++) {
    const y = Math.random() * 300;
    const a = (0.3 + Math.random() * 0.65) * (1 - y / 340);
    const x = Math.random() * W;
    const big = Math.random() < 0.10;
    const s = big ? 2.2 : 1.4;
    if (big) {
      g.fillStyle = rgba(PAL.sand, a * 0.28);
      g.fillRect(x - 1.5, y - 1.5, s + 3, s + 3);
    }
    g.fillStyle = rgba(PAL.sand, a);
    g.fillRect(x, y, s, s);
  }
  // 地平の ごく 薄い 光の帯 (夜の街の灯り — bloom 阈値より 下)
  //   回 153: u 継ぎ目を 跨ぐ 帯も ±W ずらしで 描く。
  for (const ox of [0, -W, W]) {
    g.save();
    g.translate(W / 2 + ox, 262);
    g.scale(1, 0.20);
    const hg = g.createRadialGradient(0, 0, 0, 0, 0, 190);
    hg.addColorStop(0, rgba(PAL.gold, 0.10));
    hg.addColorStop(0.6, rgba(PAL.gold, 0.04));
    hg.addColorStop(1, rgba(PAL.gold, 0));
    g.fillStyle = hg;
    g.beginPath(); g.arc(0, 0, 190, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // 雲のすじ (すみれ 6 — 夜は 暗い 流し)
  for (let i = 0; i < 6; i++) {
    const y = 130 + Math.random() * 130;
    const w = 24 + Math.random() * 40;
    const rg2 = g.createRadialGradient(128, y, 0, 128, y, w);
    rg2.addColorStop(0, rgba(PAL.violet, 0.04 + Math.random() * 0.04));
    rg2.addColorStop(1, rgba(PAL.violet, 0));
    g.fillStyle = rg2;
    g.beginPath(); g.ellipse(128, y, w, w * 0.22, 0, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 回 145 (I70): 正午の空 — 深い 青の 天頂 → 薄い periwinkle → 明るい 霞。
//   星は なし (正午)。雲のすじは すないろの ふわふわ (厚く 明るい)。
//   太陽の halo は 朝より 強い (正午の 陽は 高い)。回 153 (I49 2周目):
//   正午の 陽は 高い 真上 (SUN_DIRS.day) — halo も 空の 上側に 上がる
//   (光盤 sprite と 同じ 位置を 語る)。
export function makeDaySkyTexture() {
  const [c, g] = canvas2d(256, 512);
  const W = 256, H = 512;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, D_CSS.daySkyTop);
  grad.addColorStop(0.28, cssHex(mix(PAL.violet, PAL.sand, 0.28)));
  grad.addColorStop(0.52, D_CSS.dayFog);
  grad.addColorStop(0.70, cssHex(mix(PAL.gold, PAL.sand, 0.50)));
  grad.addColorStop(1.0, PAL_CSS.sand);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // 太陽側の暖光 (3 時間帯で 一番 強い — 正午の 陽は 高い)
  //   回 153: 位置は sunHalo(SUN_DIRS.day) — 空の 上側 (影が 短く 上面が 明るい)。
  const [sx, sy] = sunHalo(SUN_DIRS.day);
  haloWrap(g, W, H, sx, sy, 125, [
    [0, rgba(PAL.gold, 0.26)], [0.5, rgba(PAL.gold, 0.09)], [1, rgba(PAL.gold, 0)],
  ]);
  haloWrap(g, W, H, sx, sy, 44, [
    [0, rgba(mix(PAL.gold, PAL.sand, 0.45), 0.34)], [1, rgba(PAL.gold, 0)],
  ]);
  // 真上の 陽の 白い 核 (回 153: 「陽が 高い」ことを 空でも 語る)
  haloWrap(g, W, H, sx, sy, 200, [
    [0, rgba(PAL.sand, 0.10)], [0.55, rgba(PAL.sand, 0.03)], [1, rgba(PAL.sand, 0)],
  ]);
  // 上側の 空の 層 (pine の ごく 薄い帯 — 朝より 少ない)
  for (let i = 0; i < 3; i++) {
    g.fillStyle = rgba(PAL.pine, 0.025 + (i % 2) * 0.012);
    g.fillRect(0, 24 + i * 44, W, 7 + (i % 3) * 4);
  }
  // (星は 描かない — 正午)
  // 雲のすじ (すないろの ふわふわ — 厚く 明るく 16 本)
  for (let i = 0; i < 16; i++) {
    const y = 110 + Math.random() * 330;
    const w = 26 + Math.random() * 48;
    const rg2 = g.createRadialGradient(128, y, 0, 128, y, w);
    rg2.addColorStop(0, rgba(PAL.sand, 0.09 + Math.random() * 0.09));
    rg2.addColorStop(0.6, rgba(PAL.sand, 0.04 + Math.random() * 0.04));
    rg2.addColorStop(1, rgba(PAL.sand, 0));
    g.fillStyle = rg2;
    g.beginPath(); g.ellipse(128, y, w, w * 0.24, 0, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 回 175 (I41 3周目): 明け方の空 — 冷たい 青緑の 天頂 → 薄い 金サンゴの 地平。
//   陽は 左前の 低い 方角 (SUN_DIRS.dawn) — コースは backlight で、遠景の
//   石柱 (FAR_STYLES.dawn) が 地平の 光に 剪影になって 立つ。星は 上側に
//   数個だけ 残る (黄昏より 少ない — 夜が 明けてくる)。雲のすじは
//   青緑がすな の 薄い帯。光盤 sprite と 同じ 位置 (sunHalo) に 暖かい halo を 置く。
export function makeDawnSkyTexture() {
  const [c, g] = canvas2d(256, 512);
  const W = 256, H = 512;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, D_CSS.dawnSkyTop);
  grad.addColorStop(0.30, cssHex(mix(PAL.pine, PAL.violet, 0.45)));
  grad.addColorStop(0.52, D_CSS.dawnFog);
  grad.addColorStop(0.70, cssHex(mix(PAL.coral, PAL.gold, 0.30)));
  grad.addColorStop(1.0, PAL_CSS.sand);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // 太陽側の暖光 (サンゴ金 — 明け方の 陽は 低いので halo は 地平に 沿う)
  const [sx, sy] = sunHalo(SUN_DIRS.dawn);
  haloWrap(g, W, H, sx, sy, 105, [
    [0, rgba(PAL.gold, 0.20)], [0.5, rgba(PAL.coral, 0.08)], [1, rgba(PAL.coral, 0)],
  ]);
  haloWrap(g, W, H, sx, sy, 38, [
    [0, rgba(mix(PAL.gold, PAL.sand, 0.35), 0.28)], [1, rgba(PAL.gold, 0)],
  ]);
  // 地平の光の帯 (薄い 金サンゴ の 楕円 — 明け方の 帯)
  for (const ox of [0, -W, W]) {
    g.save();
    g.translate(W / 2 + ox, 262);
    g.scale(1, 0.20);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, 190);
    rg.addColorStop(0, rgba(mix(PAL.coral, PAL.gold, 0.4), 0.22));
    rg.addColorStop(0.6, rgba(PAL.gold, 0.08));
    rg.addColorStop(1, rgba(PAL.gold, 0));
    g.fillStyle = rg;
    g.beginPath(); g.arc(0, 0, 190, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // 上側の 星 (明け方の 残り星 — 黄昏より 少ない・上側だけ)
  for (let i = 0; i < 60; i++) {
    const y = Math.random() * 170;
    const a = (0.2 + Math.random() * 0.5) * (1 - y / 200);
    const x = Math.random() * W;
    g.fillStyle = rgba(PAL.sand, a);
    g.fillRect(x, y, 1.4, 1.4);
  }
  // 雲のすじ (青緑がすな の 薄い帯 — 明け方の流れ)
  for (let i = 0; i < 10; i++) {
    const y = 150 + Math.random() * 260;
    const w = 22 + Math.random() * 42;
    const rg2 = g.createRadialGradient(128, y, 0, 128, y, w);
    rg2.addColorStop(0, rgba(mix(PAL.sand, PAL.pine, 0.35), 0.05 + Math.random() * 0.06));
    rg2.addColorStop(1, rgba(mix(PAL.sand, PAL.pine, 0.35), 0));
    g.fillStyle = rg2;
    g.beginPath(); g.ellipse(128, y, w, w * 0.24, 0, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 回 205 (I41 4周目): 深夜の空 — いちばん 深い 紫砂の 天頂 → 深い 紫砂の 地平。
//   月 (SUN_DIRS.midnight) は 高い 前上 — 銀の halo が 上側に 広がる。
//   星は 220 個 (全時間帯で 一番 多い — 深夜は 星が 主役)。天の川の 帯を
//   斜めに 1本 (薄い 紫砂の 粒の 集まり)。雲のすじは ほぼ 見えない (暗い)。
export function makeMidnightSkyTexture() {
  const [c, g] = canvas2d(256, 512);
  const W = 256, H = 512;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, D_CSS.midnightSkyTop);
  grad.addColorStop(0.34, cssHex(mix(PAL.pine, PAL.violet, 0.30)));
  grad.addColorStop(0.52, D_CSS.midnightFog);
  grad.addColorStop(0.72, cssHex(mix(PAL.pine, PAL.violet, 0.22)));
  grad.addColorStop(1.0, cssHex(shade(PAL.pine, -0.16)));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // 月の halo (銀 — すないろ×紫砂。光盤 sprite と 同じ 位置)
  const [sx, sy] = sunHalo(SUN_DIRS.midnight);
  haloWrap(g, W, H, sx, sy, 92, [
    [0, rgba(mix(PAL.sand, PAL.violet, 0.25), 0.16)], [0.5, rgba(PAL.violet, 0.06)], [1, rgba(PAL.violet, 0)],
  ]);
  haloWrap(g, W, H, sx, sy, 30, [
    [0, rgba(mix(PAL.sand, PAL.violet, 0.10), 0.30)], [1, rgba(PAL.sand, 0)],
  ]);
  // 天の川 (斜めの 帯 — 薄い 粒の 集まり。端で 折り返さず 上側に だけ)
  for (let i = 0; i < 90; i++) {
    const t = i / 90;
    const x = (t * W * 1.3 - 20) % W;
    const y = 40 + t * 150 + (Math.random() - 0.5) * 46;
    const r = 6 + Math.random() * 16;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, rgba(mix(PAL.sand, PAL.violet, 0.40), 0.030 + Math.random() * 0.030));
    rg.addColorStop(1, rgba(mix(PAL.sand, PAL.violet, 0.40), 0));
    g.fillStyle = rg;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // 星 220 (全時間帯で 一番 多い — 上側に 密、地平に 近づくほど 疎)
  for (let i = 0; i < 220; i++) {
    const y = Math.random() * 250;
    const a = (0.25 + Math.random() * 0.60) * (1 - y / 290);
    const x = Math.random() * W;
    const s = Math.random() < 0.12 ? 2.0 : 1.3;
    g.fillStyle = rgba(mix(PAL.sand, PAL.violet, 0.12), a);
    g.fillRect(x, y, s, s);
  }
  // 地平の 近い 雲の海に 反射る 薄い 紫砂の 光 (月側の だけ)
  for (const ox of [0, -W, W]) {
    g.save();
    g.translate(W / 2 + ox, 268);
    g.scale(1, 0.16);
    const rg2 = g.createRadialGradient(0, 0, 0, 0, 0, 170);
    rg2.addColorStop(0, rgba(mix(PAL.sand, PAL.violet, 0.35), 0.10));
    rg2.addColorStop(0.6, rgba(PAL.violet, 0.04));
    rg2.addColorStop(1, rgba(PAL.violet, 0));
    g.fillStyle = rg2;
    g.beginPath(); g.arc(0, 0, 170, 0, Math.PI * 2); g.fill();
    g.restore();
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
    // 回 156 (I52 2周目): 層の 上ぶちの 明るい線 (角の Bright line) —
    //   帯の 縁が 光を 受けて 浮く。上ほど 明るく (空の 光と 同調)。
    g.fillStyle = rgba(PAL.sand, 0.10 + up * 0.10);
    g.fillRect(0, y, 256, 2);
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
  // 回 156 (I52 2周目): 汚れと 欠け — 風雨の 暗い 斑 + 角の 明るい 傷。
  //   浮石は 遠景なので 模様は 淡いまま (写真の 辉度 110〜170に 影響
  //   しない 量)。石の 系統 (床) と 同じ 語彙で 「岩」を 揃える。
  for (let i = 0; i < 7; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const r = 14 + Math.random() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(PAL.pine, 0.08 + Math.random() * 0.06));
    grad.addColorStop(1, rgba(PAL.pine, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 6; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    g.fillStyle = rgba(PAL.sand, 0.35);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 5 + Math.random() * 5, y + 2);
    g.lineTo(x + 2, y + 5 + Math.random() * 4);
    g.closePath();
    g.fill();
  }
  return tex(c);
}

// 遠景の シルエットの 模様 (回 91・I05 3周目): 浮島/尖塔の 断面に 縦の 勾配を 載せる。
//   上 = 空の 光を 受ける 側 (すみれを 混ぜる) / 下 = 霧の 谷に 溶ける 側。
//   層の 横帯 と 遠くの 灯り (きんいろの dot) を 足して 「平らな 切り抜き」では
//   なく 「遠くの 島」に 読ませる。fogMix は 手前/奥の 2 層で 違う 値を 渡す。
//   cone/cylinder の uv (v: 下 0 → 上 1) に 合わせて 描く (canvas 上 = v=1)。
//   回 160 (I56 2周目): fogCol を 追加 — 霧に 溶ける 色を 時間帯ごとに 合わせる
//   (既定は 黄昏の D.fog = 旧観)。stage.js の buildFarScenery が 5 variant の
//   霧の 色 (D.morningFog / nightFog / dayFog) を 渡す。引数なしの 呼び出しは
//   旧と 同じ (test-materials が 使う)。
export function makeSilhouetteTexture(fogMix, fogCol) {
  const fog = fogCol || D.fog;
  const [c, g] = canvas2d(64, 256);
  const top = mix(mix(PAL.pine, PAL.violet, 0.35), fog, fogMix * 0.7);
  const mid = mix(PAL.pine, fog, fogMix);
  const bot = mix(PAL.pine, fog, Math.min(0.95, fogMix + 0.30));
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

// 回 190 (I56 3周目): 地平の もや (haze) — 地平を 霧に 溶かす 雲の壁。
//   白い 縦の グラデーション (material.color で 時間帯ごとの fog に 染める —
//   stage.js の applyStageMood)。canvas 上端 (シリンダの 上・v=1) は 透明 →
//   下端 (地平) へ かけて 濃く (0 → 0.85)。下端は 地平より 下へ 沈めるので
//   雲の海と 繋がる (makeSilhouetteTexture と 逆向きの 発想 —
//   あちらは 島を 霧に 溶かす、こちらは 島と 島の 間を 埋める)。
export function makeHazeTexture() {
  const [c, g] = canvas2d(64, 256);
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.34)');
  grad.addColorStop(0.78, 'rgba(255,255,255,0.68)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.85)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 看板の 共通の 部品 (I29 2周目): 紋章と 木目 板を 看板 2 種で 使い回す。
//   色は 5 色の組みのみ (さんごいろ = 警告色 は 使わない)。
// 回 169 (I65 2周目): rnd を 渡せるように (既定は Math.random — 既存の
//   呼び出しは 消費量が 1 回も 変わらない)。新しい 装飾の 模様は
//   srand() の 種あり乱数を 渡す — build 時の Math.random 消費を 増やさない
//   (RNG 列が 動くと test-bottiers / test-race-e2e の seed が ずれる —
//   回 145 の 教訓)。
function woodPanel(g, w, h, rnd = Math.random) {
  g.fillStyle = cssHex(shade(PAL.pine, 0.04));
  g.fillRect(0, 0, w, h);
  g.strokeStyle = rgba(PAL.pine, 0.5);
  g.lineWidth = 3;
  for (let y = 32; y < h; y += 32) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
  }
  for (let i = 0; i < 700; i++) {
    g.fillStyle = rgba(i % 2 ? PAL.sand : PAL.pine, 0.05);
    g.fillRect(rnd() * w, rnd() * h, 2, 2);
  }
}

// 回 169 (I65 2周目): 種あり乱数 (mulberry32) — 全局の Math.random を
//   消費せずに 決定的な ささくれを 作る (上の woodPanel 用など)。
function srand(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

// 回 199 (I65 3周目): 応援の 看板 1 パネル (256×160) —
//   makeCheerSignTexture (単一) と makeCheerAtlasTexture (2×2 アトラス)
//   の 両方から 使う。msg = 応援の 言葉 (自分で 考えた もの)・
//   seed = 木地の 種 (Math.random を 消費しない — srand)・
//   rayN/rayOff = 放射光線の 本数と 始めの 角 (パネルごとに 微妙に 違う)。
//   色は 5 色の組みのみ (さんごいろ = 警告色 は 使わない)。
function cheerPanel(g, ox, oy, msg, seed, rayN = 12, rayOff = 0.26) {
  g.save();
  g.translate(ox, oy);
  woodPanel(g, 256, 160, srand(seed));
  goldFrame(g, 256, 160);
  // 紋章の うしろの 放射光線 (きんいろ)
  g.strokeStyle = rgba(PAL.gold, 0.75);
  g.lineWidth = 4;
  for (let i = 0; i < rayN; i++) {
    const a = (i / rayN) * Math.PI * 2 + rayOff;
    g.beginPath();
    g.moveTo(128 + Math.cos(a) * 36, 56 + Math.sin(a) * 36);
    g.lineTo(128 + Math.cos(a) * 54, 56 + Math.sin(a) * 54);
    g.stroke();
  }
  emblemMark(g, 128, 56, 0.62);
  // msg — すないろの 影 + すなの 文字 (距離ラベルの 流儀)。
  //   4 文字まで 40 px・5 文字以上 32 px (パネルに 収まる 大きさ)。
  const fs = msg.length <= 4 ? 40 : 32;
  g.font = 'bold ' + fs + 'px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = rgba(PAL.pine, 0.9);
  g.fillText(msg, 130, 127);
  g.fillStyle = PAL_CSS.sand;
  g.fillText(msg, 128, 125);
  // 下の 隅の すみれの diamond (名前の札と 共用の 語彙)
  g.fillStyle = rgba(PAL.violet, 0.9);
  for (const x of [26, 230]) {
    g.beginPath();
    g.moveTo(x, 138); g.lineTo(x + 6, 144); g.lineTo(x, 150); g.lineTo(x - 6, 144);
    g.closePath(); g.fill();
  }
  g.restore();
}

// 回 169 (I65 2周目): 応援の 看板 — 観客の 影が 掲げる 応援札。
//   回 199 (I65 3周目): 1 パネルは cheerPanel に 共通化した
//   (ゲームでは アトラスを 使う — この 関数は 単一パネルの 出口として 残す)。
export function makeCheerSignTexture() {
  const [c, g] = canvas2d(256, 160);
  cheerPanel(g, 0, 0, 'ガンバレ', 20261213);
  return tex(c);
}

// 回 199 (I65 3周目): 応援の 看板 アトラス — 4 種の 言葉の 2×2 (512×320)。
//   course.js の addCheerSign が 板の UV を 四半区へ 張り替えるので、
//   共有材質のまま コースごとに 違う 言葉が 出ます (draw callも 模様も
//   1 枚のまま 増えない)。言葉は コースの 舞台に 合わせる:
//   v0 左上「とべ!」(黄昏の 風) / v1 右上「おはよう!」(朝・明け方) /
//   v2 左下「むいて!」(夜・押し出す壁) / v3 右下「あとすこし!」(階段と 直線)。
export function makeCheerAtlasTexture() {
  const [c, g] = canvas2d(512, 320);
  cheerPanel(g, 0, 0, 'とべ!', 20261213, 12, 0.26);
  cheerPanel(g, 256, 0, 'おはよう!', 20261214, 10, 0.5);
  cheerPanel(g, 0, 160, 'むいて!', 20261215, 14, 0.1);
  cheerPanel(g, 256, 160, 'あとすこし!', 20261216, 12, 0.4);
  return tex(c);
}

// 回 169 (I65 2周目): コース名の 看板 — スタートで コースを 名乗る 札。
//   デザイン: 小さな 紋章 + コース名 (自分で 決めた 名前の 文字) +
//   帯道のリボン (普通の 看板と 揃える) + 左右の すみれの diamond。
//   name は buildCourses が コース名を 渡す (木地は 種あり乱数)。
export function makeNameSignTexture(name) {
  const [c, g] = canvas2d(256, 160);
  woodPanel(g, 256, 160, srand(97531));
  goldFrame(g, 256, 160);
  emblemMark(g, 128, 46, 0.5);
  // コース名 (すなの 文字 + すないろの 影・8 文字でも 収まる 26 px)
  g.font = 'bold 26px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = rgba(PAL.pine, 0.9);
  g.fillText(name || '', 129, 101);
  g.fillStyle = PAL_CSS.sand;
  g.fillText(name || '', 128, 100);
  // 帯道のリボン + 左右の すみれの diamond (普通の 看板の 語彙)
  g.fillStyle = rgba(PAL.sand, 0.92);
  g.fillRect(58, 124, 140, 12);
  g.strokeStyle = rgba(PAL.pine, 0.7);
  g.lineWidth = 2;
  g.strokeRect(58, 124, 140, 12);
  g.fillStyle = rgba(PAL.violet, 0.9);
  for (const x of [40, 216]) {
    g.beginPath();
    g.moveTo(x, 124); g.lineTo(x + 6, 130); g.lineTo(x, 136); g.lineTo(x - 6, 130);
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

// I57 (回 131): ボットの 名前の札 — 近い 5 体の 頭上の ちいさな 札。
//   作りは 距離ラベルと 同じ (こんまつ の 地・きんいろ の 縁・すないろ の
//   文字 — 5色の 組みのみ)。名前は 23 の 決まった 集合 (bots.js の
//   BOT_NAMES) なので 名前ごとに キャッシュする (LRU の 追い出しは
//   ほぼ 起きない — 上限は 念のための 保険)。
export const NAME_TAG_CACHE_MAX = 24;
const _nameTagCache = new Map();
export function makeNameTagTexture(name) {
  const hit = _nameTagCache.get(name);
  if (hit) return hit;
  const [c, g] = canvas2d(160, 64);
  // 角丸の 札: こんまつ の 地 + きんいろ の 縁 (距離ラベルと 同じ 流儀)
  const r = 14;
  g.beginPath();
  g.moveTo(r + 3, 3);
  g.lineTo(157 - r, 3); g.arcTo(157, 3, 157, 3 + r, r);
  g.lineTo(157, 61 - r); g.arcTo(157, 61, 157 - r, 61, r);
  g.lineTo(r + 3, 61); g.arcTo(3, 61, 3, 61 - r, r);
  g.lineTo(3, 3 + r); g.arcTo(3, 3, r + 3, 3, r);
  g.closePath();
  g.fillStyle = rgba(PAL.pine, 0.82);
  g.fill();
  g.strokeStyle = PAL_CSS.gold;
  g.lineWidth = 3;
  g.stroke();
  // すないろの 文字 (背后に こんまつ の 影 — 明るい 雲の海でも 読めるように)。
  //   4 文字の 名前は 一段 小さく (札の 幅に 収める)。
  const fs = name.length >= 4 ? 26 : 32;
  g.font = `bold ${fs}px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = rgba(PAL.pine, 0.9);
  g.fillText(name, 82, 35);
  g.fillStyle = PAL_CSS.sand;
  g.fillText(name, 80, 33);
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  _nameTagCache.set(name, t);
  while (_nameTagCache.size > NAME_TAG_CACHE_MAX) {
    const oldest = _nameTagCache.keys().next().value;
    _nameTagCache.get(oldest).dispose();
    _nameTagCache.delete(oldest);
  }
  return t;
}

// I57: 検査用 — いま キャッシュに 残っている 枚数。
export function nameTagCacheSize() {
  return _nameTagCache.size;
}

// I57: teardown で 名前札の 模様を 全部 解放する (冪等)。
export function disposeNameTagTextures() {
  for (const t of _nameTagCache.values()) t.dispose();
  _nameTagCache.clear();
}
