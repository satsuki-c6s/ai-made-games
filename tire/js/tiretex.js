// タイヤの texture 3 つ (canvas。ART 11: 模様は canvas で作る)。
// 四周目 (round 46): tirefx.js から分けた (RULES 11: 1 file 400 行まで)。
import * as THREE from 'three';

// 土ぼこりのやわらかい玉
export function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 転がる先のすじ (RULES 4: 0.8 秒先まで)。手前ほど濃く・先へ行くほどうすく・ふちをぼかす
export function streakTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 64; x++) {
      const near = y / 127; // 0 = すじの先 (うすい)・1 = タイヤのそば (濃い)
      const edge = 1 - Math.abs(x / 63 - 0.5) * 2;
      const rag = 0.7 + 0.3 * Math.sin(x * 0.9 + y * 0.35) * Math.sin(y * 0.21);
      // 踏み板の筋 (七周目): 12 px ごとに明暗の帯。すじが「タイヤの筋」で読める
      const tread = 0.72 + 0.28 * Math.sin(y * 0.5236);
      // 轍のふち (十二周目): すじの両ふちに濃い土のレール。 tire が噛んで
      // 起こした土の盛り上がりとして、遠くからでもすじの道が読める
      const rail = Math.exp(-((x - 10) * (x - 10)) / 10) +
        Math.exp(-((x - 53) * (x - 53)) / 10);
      // 先の噛み (十二周目): すじの先 (y 小) に土のかたまりの点。 tire が
      // この先を噛むと地面が読める (うすい先だけで終わらない)
      const bite = (y < 20 && x % 12 < 5) ? 0.5 * Math.exp(-((y - 7) * (y - 7)) / 26) : 0;
      const a = Math.min(1, near * 0.62 * Math.pow(edge, 1.4) * rag * tread +
        0.8 * near * rail * rag + bite * rag);
      const i = (y * 64 + x) * 4;
      // 土より濃い茶 (道の土にも草にも乗ってすじが見える)
      img.data[i] = 166; img.data[i + 1] = 132; img.data[i + 2] = 90;
      img.data[i + 3] = a * 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 太いみぞの溝 (ART・九周目): ゴム (torus) のまわりの溝。torus の uv.y は管の
// 回りきりで、外側のこぶ (踏面の真ん中) は uv.y = 0 (と 1) にある。こぶのまわりに
// 濃い帯を 3 本 (まわりの 0・±0.11) 置くと、踏み板のあいだのすき間に溝の線が出て
// 「太いみぞ」がどの角度からも読める。u (転がる向き) へ一様なので回りの目印ではない。
export function grooveTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 64;
  const g = c.getContext('2d');
  const img = g.createImageData(8, 64);
  // 溝の中心 (uv.y 0・±0.11 → y 0・7・57・14・50。64 で折り返す)
  for (let y = 0; y < 64; y++) {
    let d = 64;
    for (const cy of [0, 7, 57, 14, 50]) {
      const dy = Math.abs(y - cy);
      d = Math.min(d, Math.min(dy, 64 - dy));
    }
    const v = 255 - 150 * Math.exp(-(d * d) / 9); // 帯のふちはやわらかく
    for (let x = 0; x < 8; x++) {
      const i = (y * 8 + x) * 4;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 速さのぼかしの角のすじ (四周目): 輪のまわりに 16 本のうすい帯。
// 帯が回りの向きと速さで扫けるので、後ろからでも「どの向きでどの速さ」が読める。
// 五周目 (round 56): 帯を傾けた (平行四辺形)。上辺を右へ 5 px ずらしてあり、
// ぼかしが扫ける時、傾きの向きから回りの回し方 (前転/後転) が読める。
// 白の帯 (material の色が暗さを決める)。ふちは段でやわらかく (gradient を使わない)。
export function dashTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 8;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 8);
  const sl = 5; // 上辺のずれ (傾き)
  const band = (x0, dx, w, style) => {
    g.fillStyle = style;
    g.beginPath();
    g.moveTo(x0 + dx + sl, 0);
    g.lineTo(x0 + dx + sl + w, 0);
    g.lineTo(x0 + dx + w, 8);
    g.lineTo(x0 + dx, 8);
    g.closePath();
    g.fill();
  };
  for (let i = 0; i < 16; i++) {
    const x0 = i * 16;
    band(x0, 0, 3, 'rgba(255,255,255,0.25)');
    band(x0, 3, 10, 'rgba(255,255,255,0.9)');
    band(x0, 13, 3, 'rgba(255,255,255,0.25)');
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}