// 部品倉庫の床 (063): CanvasTexture 1 枚 (2048 × 2048) を 60 × 48 メールの床に張る。
// クリーム色の大きな四角 (5 メートル) のばらばら + 目地 +
// 天窓の光 (ななめの白い四角 8 つ) + 棚のまわりの水色の通り道の線 +
// まん中の広場 (水色の輪と白い歯車) + 番地の字 (A1〜C3)。
// 床は view なので sim に影響しない。乱数は種つき (開いても同じ模様)。
// 063a 直し: 灰色がかった茶色を直して、あたたかい蜂蜜色にした。
// 四角 #dfba7c / #d6ae6c・目地 #bb9350・天窓の光 #ffe9b0 (34%)・
// 番地と歯車 #fff8e6 (92%)。水色の線はそのまま (#5fb9d6)。
// 平均の明るさは 170〜188 に収める (188 をこえたら四角 1・2 を 3% ずつ暗く)。
import * as THREE from 'three';

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// 角丸の四角の道 (path だけ作り、stroke は呼び出し側)。
function rrect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// 歯車の絵 (まん中の広場。白い)。px は world → canvas の変換。
function gearDraw(g, px, py, sx, sy, teeth, r0, r1, hole) {
  g.beginPath();
  for (let k = 0; k < teeth; k++) {
    const a = (k / teeth) * Math.PI * 2;
    const w = (Math.PI * 2) / teeth;
    const pts = [[a + w * 0.1, r0], [a + w * 0.24, r1], [a + w * 0.44, r1], [a + w * 0.58, r0]];
    for (let n = 0; n < 4; n++) {
      const x = px + Math.cos(pts[n][0]) * pts[n][1] * sx;
      const y = py + Math.sin(pts[n][0]) * pts[n][1] * sy;
      if (n === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
  }
  g.closePath();
  g.fill();
  // まん中の穴 (抜かずに、今の塗りでぬる。呼び出し側が床の色で上書きする)。
  g.beginPath();
  g.ellipse(px, py, hole * sx, hole * sy, 0, 0, 7);
  g.fill();
}

export function buildSokoFloor(group, racks) {
  const SIZE = 2048, W = 60, H = 48;
  const SX = SIZE / W, SZ = SIZE / H;   // 1 メートルの px (x と z で違う)
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  const X = (x) => (x + 30) * SX;       // world x → canvas px (右)
  const Z = (z) => (z + 24) * SZ;       // world z → canvas px (手前 = 下)
  const rnd = lcg(20261225);
  const line = (x1, y1, x2, y2) => {
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  };

  // 1. 地 + 5 メートル角の大きな四角 (ばらばらのクリーム色) + 目地。
  g.fillStyle = '#dfba7c';
  g.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i * 5 < W; i++) {
    for (let j = 0; j * 5 < H; j++) {
      g.fillStyle = rnd() < 0.5 ? '#dfba7c' : '#d6ae6c';
      const w = Math.min(5, W - i * 5), h = Math.min(5, H - j * 5);
      g.fillRect(X(-30 + i * 5), Z(-24 + j * 5), w * SX, h * SZ);
    }
  }
  g.strokeStyle = '#bb9350';
  for (let k = 0; k * 5 <= W; k++) {
    g.lineWidth = 0.07 * SX;
    line(X(-30 + k * 5), 0, X(-30 + k * 5), SIZE);
  }
  for (let k = 0; k * 5 <= H; k++) {
    g.lineWidth = 0.07 * SZ;
    line(0, Z(Math.min(-24 + k * 5, 24)), SIZE, Z(Math.min(-24 + k * 5, 24)));
  }

  // 2. 天窓の光: ななめの、明るい四角 (あたたかい黄色・濃さ 34%・6 × 3 メートル・ふちはぼかす)
  //    を 8 つ、格子のように (4 列 × 2 行)。
  g.save();
  g.filter = 'blur(' + Math.round(0.35 * SZ) + 'px)';   // 古いブラウザでは硬いふちになる
  g.fillStyle = 'rgba(255,233,176,0.34)';
  for (const cx of [-21, -7, 7, 21]) {
    for (const cz of [-10, 10]) {
      g.save();
      g.translate(X(cx), Z(cz));
      g.rotate(-0.32);
      g.fillRect(-3 * SX, -1.5 * SZ, 6 * SX, 3 * SZ);
      g.restore();
    }
  }
  g.restore();

  // 3. 通り道の線: 棚のまわりに、水色の太い線 (はば 0.35・角丸)。
  g.strokeStyle = '#5fb9d6';
  g.lineWidth = 0.35 * ((SX + SZ) / 2);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const rk of racks) {
    rrect(g,
      X(rk.x - rk.w / 2 - 1.1), Z(rk.z - rk.d / 2 - 1.1),
      (rk.w + 2.2) * SX, (rk.d + 2.2) * SZ, 0.9 * SX);
    g.stroke();
  }

  // 4. まん中の広場: 大きな水色の輪 (半径 4.2) と、中に白い歯車の絵。
  g.beginPath();
  g.ellipse(X(0), Z(0), 4.2 * SX, 4.2 * SZ, 0, 0, 7);
  g.stroke();
  g.save();
  g.globalAlpha = 0.92;
  g.fillStyle = '#fff8e6';
  gearDraw(g, X(0), Z(0), SX, SZ, 10, 2.4, 3.2, 1.0);
  g.fillStyle = '#dfba7c';   // 歯車のまん中の穴 (床の色)
  g.beginPath();
  g.ellipse(X(0), Z(0), 1.0 * SX, 1.0 * SZ, 0, 0, 7);
  g.fill();
  g.restore();

  // 5. 番地の字: 棚の前の床に (あたたかい白・高さ 2.2 メートル・濃さ 92%)。
  g.fillStyle = '#fff8e6';
  g.globalAlpha = 0.92;
  g.font = 'bold ' + Math.round(2.2 * SZ) + 'px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const LABELS = [
    ['A1', -18, -13.6], ['A2', 0, -13.6], ['A3', 18, -13.6],
    ['B1', -6.8, 0], ['B2', 6.8, 0],
    ['C1', -18, 13.6], ['C2', 0, 13.6], ['C3', 18, 13.6],
  ];
  for (const [t, x, z] of LABELS) g.fillText(t, X(x), Z(z));
  g.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshLambertMaterial({ map: tex })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  return floor;
}