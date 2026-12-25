// 敵の geometry の部品 (merge・歯車・ばね) と 4 種の敵の形。
// three だけに依存 so node でも抜き出しテストできる (main.js から読み込む)。
// ART の決まり: 敵はフードなし・大きな目なし・耳なし。ゼンマイの生き物は
// 歯車・ばね・板金・リベットで組む。スライムは雲の粒の集まり (顔なし)。ゴーレムは割れた石。
import * as THREE from 'three';

// 簡易 merge (position/normal/uv + aWing があればそれもある + color があればそれもある)
export function mergeGeos(geos) {
  let vCount = 0, iCount = 0;
  for (const g of geos) { vCount += g.attributes.position.count; iCount += g.index ? g.index.count : 0; }
  const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), uv = new Float32Array(vCount * 2);
  const hasWing = geos.some(g => g.attributes.aWing);
  const wing = hasWing ? new Float32Array(vCount) : null;
  const hasColor = geos.some(g => g.attributes.color);
  const colr = hasColor ? new Float32Array(vCount * 3) : null;
  const idx = new Uint16Array(iCount);
  let vo = 0, io = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    pos.set(p.array, vo * 3); nor.set(n.array, vo * 3);
    if (u) uv.set(u.array, vo * 2);
    if (hasWing) {
      const w = g.attributes.aWing;
      if (w) wing.set(w.array, vo); // 無い部品は 0 (胴)
    }
    if (hasColor) {
      const c = g.attributes.color;
      if (c) colr.set(c.array, vo * 3);
      else for (let i = vo * 3; i < (vo + p.count) * 3; i++) colr[i] = 1; // 無い部品は白
    }
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo; io += g.index.count; }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (hasWing) out.setAttribute('aWing', new THREE.BufferAttribute(wing, 1));
  if (hasColor) out.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// 部品ごとに頂点色を塗る (merge の color 属性用)。
export function paintGeo(g, hex) {
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

// 歯車: 円盤 + 中心の軸 + ふちの歯。軸は y。遠くから「歯車」として読めるように
// 歯はふちより外へ出す (半径の 95% まで)。
export function gearGeometry(radius = 0.2, teeth = 8, thick = 0.06) {
  const geos = [];
  geos.push(new THREE.CylinderGeometry(radius * 0.8, radius * 0.8, thick, 10));
  geos.push(new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, thick * 1.7, 6));
  const tw = radius * 0.36, td = radius * 0.3;
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const tooth = new THREE.BoxGeometry(tw, thick * 0.9, td);
    tooth.translate(0, 0, radius * 0.92);
    tooth.rotateY(a);
    geos.push(tooth);
  }
  return mergeGeos(geos);
}

// ばね: 円筒まわりに巻いた helix の管。軸は y (底 y=0・上 y=height)。
class HelixCurve extends THREE.Curve {
  constructor(radius, height, coils) { super(); this.radius = radius; this.height = height; this.coils = coils; }
  getPoint(t, target = new THREE.Vector3()) {
    const a = t * this.coils * Math.PI * 2;
    return target.set(Math.cos(a) * this.radius, t * this.height, Math.sin(a) * this.radius);
  }
}
export function springGeometry(radius = 0.07, height = 0.3, coils = 4, tubeR = 0.022) {
  const seg = Math.max(16, Math.round(coils * 7));
  return new THREE.TubeGeometry(new HelixCurve(radius, height, coils), seg, tubeR, 5, false);
}

// 薄い板金の羽 (ゼンマイの鳥の散り物): 長いひし形 + 中心の筋 (軸)。
// 中央線に沿って少し V 字に折っているので、どの角度から見ても光を受ける。長軸は y。
// 平らな板なので、散って舞い落ちる時に「羽」として読める。
export function featherGeometry(len = 0.34, wid = 0.12, fold = 0.022) {
  const h = len / 2, w = wid / 2, sw = 0.008, sf = fold * 1.7;
  const T = [0, h, 0], L = [-w, 0, 0], R = [w, 0, 0], B = [0, -h, 0], C = [0, 0, fold];
  // 軸 (板より少し手前に出す)
  const S1 = [-sw, h * 0.86, sf], S2 = [sw, h * 0.86, sf], S3 = [sw, -h * 0.86, sf], S4 = [-sw, -h * 0.86, sf];
  const pos = new Float32Array([
    // ひし形の板 (4 三角形)
    ...T, ...L, ...C,
    ...T, ...C, ...R,
    ...B, ...C, ...L,
    ...B, ...R, ...C,
    // 軸 (2 三角形)
    ...S1, ...S2, ...S3,
    ...S1, ...S3, ...S4,
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// リベット: 板金に打つ小さな丸い頭 (低ポリの球)。
function rivetGeo(r = 0.03) { return new THREE.SphereGeometry(r, 5, 4); }

// ---- ゼンマイの歩き手 ----
// 板金の胴 + 側面の板金とリベット + 大きな側面の歯車 + 背の小さな歯車とばね
// + ゼンマイの鍵 + 車輪 2 枚。歯車とばねがふちから出て、遠くから「ゼンマイの機械」
// としてシルエットで読める。顔は付けない。
export function walkerGeometry() {
  const geos = [];
  const body = new THREE.BoxGeometry(0.5, 0.42, 0.66); body.translate(0, 0.52, 0);
  const head = new THREE.BoxGeometry(0.28, 0.22, 0.3); head.translate(0, 0.86, 0.2);
  const key = new THREE.TorusGeometry(0.18, 0.055, 8, 16); key.translate(0, 0.66, -0.44);
  const shaft = new THREE.CylinderGeometry(0.04, 0.04, 0.26, 6);
  shaft.rotateX(Math.PI / 2); shaft.translate(0, 0.66, -0.3);
  const chimney = new THREE.CylinderGeometry(0.06, 0.08, 0.22, 6); chimney.translate(0.15, 0.85, -0.15);
  geos.push(body, head, key, shaft, chimney);
  // 側面の板金 (胴より少し出しておく) + リベット 4 個ずつ
  for (const s of [-1, 1]) {
    const plate = new THREE.BoxGeometry(0.05, 0.36, 0.52); plate.translate(s * 0.27, 0.52, 0);
    geos.push(plate);
    for (const ry of [0.4, 0.64]) for (const rz of [-0.18, 0.18]) {
      const rv = rivetGeo(0.032); rv.translate(s * 0.3, ry, rz);
      geos.push(rv);
    }
  }
  // 大きな歯車 (右側面・軸は x)。ふちが板金より外へ出て、横から歯車が見える。
  // (z を少し後ろにして手前のリベットとめり合わない様にしている)
  const bigGear = gearGeometry(0.24, 8, 0.06);
  bigGear.rotateZ(Math.PI / 2); bigGear.translate(0.31, 0.56, -0.14);
  geos.push(bigGear);
  // 背の小さな歯車 (鍵のそば・軸は z)
  const smallGear = gearGeometry(0.11, 6, 0.05);
  smallGear.rotateX(Math.PI / 2); smallGear.translate(-0.13, 0.6, -0.37);
  geos.push(smallGear);
  // 背のばね (体の上から立ち上がる。後ろから見た時のシルエット)
  const spring = springGeometry(0.06, 0.26, 4, 0.02);
  spring.translate(-0.15, 0.73, -0.24);
  geos.push(spring);
  // 車輪 2 枚
  for (const s of [-1, 1]) {
    const wheel = new THREE.CylinderGeometry(0.17, 0.17, 0.09, 10);
    wheel.rotateZ(Math.PI / 2); wheel.translate(s * 0.32, 0.17, 0.08);
    geos.push(wheel);
  }
  return mergeGeos(geos);
}

// ---- ゼンマイの鳥 ----
// 板金の胴 + くちばし + 尾 + 胸の歯車 + 背のゼンマイの鍵 + 足元のばね 2 本
// + 板金の羽 2 枚 (aWing = -1/+1・頂点シェーダーで羽ばたく)。
export function birdGeometry() {
  const geos = [];
  const add = (g, wing = 0) => {
    const n = g.attributes.position.count;
    const w = new Float32Array(n); w.fill(wing);
    g.setAttribute('aWing', new THREE.BufferAttribute(w, 1));
    geos.push(g);
  };
  const body = new THREE.BoxGeometry(0.28, 0.26, 0.5); add(body);
  const head = new THREE.BoxGeometry(0.2, 0.18, 0.22); head.translate(0, 0.14, 0.24); add(head);
  const beak = new THREE.ConeGeometry(0.055, 0.2, 6); beak.rotateX(Math.PI / 2); beak.translate(0, 0.12, 0.44); add(beak);
  const tail = new THREE.BoxGeometry(0.22, 0.03, 0.3); tail.translate(0, 0.08, -0.38); add(tail);
  // 尾の板金 (左右に少し開いた 2 枚。遠くから「尾」と読める)
  for (const s of [-1, 1]) {
    const fin = new THREE.BoxGeometry(0.14, 0.02, 0.26);
    fin.rotateY(s * 0.3);
    fin.translate(s * 0.08, 0.08, -0.42);
    add(fin);
  }
  // 背中のゼンマイの鍵 (歩き手と同じ部品)
  const key = new THREE.TorusGeometry(0.09, 0.03, 6, 12); key.translate(0, 0.26, -0.12); add(key);
  const shaft = new THREE.CylinderGeometry(0.028, 0.028, 0.2, 6); shaft.rotateX(Math.PI / 2); shaft.translate(0, 0.22, -0.04); add(shaft);
  // 胸の歯車 (正面から見える。軸は z)
  const chestGear = gearGeometry(0.085, 6, 0.035);
  chestGear.rotateX(Math.PI / 2); chestGear.translate(0, 0.02, 0.27);
  add(chestGear);
  // 足元のばね 2 本 (体から垂れる。遠くから「ばねで立つ機械の鳥」と読める)
  for (const s of [-1, 1]) {
    const leg = springGeometry(0.03, 0.11, 3, 0.011);
    leg.translate(s * 0.07, -0.24, 0.05);
    add(leg);
  }
  // 胴の側面のリベット 2 個ずつ
  for (const s of [-1, 1]) for (const rz of [-0.12, 0.12]) {
    const rv = rivetGeo(0.024); rv.translate(s * 0.145, 0.02, rz);
    add(rv);
  }
  // 羽 (thin な板 2 枚 + 板金の帯 1 枚ずつ)。aWing = -1 (左) / +1 (右)。
  // 根元 (x = ±0.13) を軸に頂点シェーダーで回す (帯も羽と一緒に回る)。
  for (const s of [-1, 1]) {
    const wing = new THREE.BoxGeometry(0.62, 0.03, 0.34);
    wing.translate(s * 0.44, 0.06, -0.02);
    add(wing, s);
    const strip = new THREE.BoxGeometry(0.5, 0.016, 0.09);
    strip.translate(s * 0.44, 0.085, -0.1);
    add(strip, s);
  }
  return mergeGeos(geos);
}

// ---- 雲のスライム ----
// 雲の粒の集まり: 大きな粒 + 回りの粒 + 上に浮く小さな粒 3 個 (雲の粒子が
// 零れている感じ)。下は平らで地面に座る。頂点色で上は明るい桃雲・下は少し
// 深い桃 (陰) をつけ、遠くからでも「雲の団」と読めるようにする。顔は付けない。
export function slimeGeometry() {
  const geos = [];
  const blob = (r, x, y, z, hex) => {
    const g = new THREE.SphereGeometry(r, 9, 7);
    g.scale(1, 0.88, 1);
    g.translate(x, y, z);
    geos.push(paintGeo(g, hex));
  };
  const light = 0xfbe7ea, mid = 0xf6dce1, deep = 0xefc9d2;
  blob(0.42, 0, 0.40, 0, mid);
  blob(0.30, 0.30, 0.34, 0.12, deep);
  blob(0.27, -0.28, 0.32, -0.10, deep);
  blob(0.24, 0.08, 0.62, -0.20, light);
  blob(0.22, -0.12, 0.58, 0.22, light);
  blob(0.20, 0.22, 0.52, 0.28, mid);
  blob(0.18, -0.30, 0.50, 0.18, mid);
  // 零れた雲の粒 (少し離れた所に浮ぶ小さな粒)
  blob(0.10, 0.26, 0.86, 0.06, light);
  blob(0.08, -0.21, 0.82, -0.13, mid);
  blob(0.07, 0.02, 0.95, 0.18, light);
  return mergeGeos(geos);
}

// ---- ゼンマイの巨像 (ステージ 3 のボスの波) ----
// 板金と歯車の大きな塊: 太いばねの脚 2 本 + 鉄の箱の胴 + 肩の大きな歯車 2 枚
// + 背の大きなゼンマイの鍵 + 垂れた板金の腕 + 小さな頭 (顔は付けない)。
// 胸の光る歯車は main.js が別の emissive mesh で重ねる (ここには含めない)。
// 頂点色: 鉄岩の胴・真鍮の歯車と帯・暗い鉄の頭。遠くからでも「大きな機械」と読める。
export function bossGeometry() {
  const geos = [];
  const iron = 0x55473d, ironDark = 0x3a302a, brass = 0xc08a4f, brassLight = 0xe0b184;
  const add = (g, hex, x, y, z) => { g.translate(x, y, z); geos.push(paintGeo(g, hex)); };
  // 脚: 太いばね 2 本 + 板金の足 (底が地面 y=0)
  for (const s of [-1, 1]) {
    const leg = springGeometry(0.14, 0.8, 5, 0.05);
    add(leg, ironDark, s * 0.42, 0.02, 0);
    add(new THREE.BoxGeometry(0.44, 0.16, 0.62), iron, s * 0.42, 0.08, 0.06);
  }
  // 腰の板金
  add(new THREE.BoxGeometry(1.06, 0.3, 0.64), iron, 0, 0.95, 0);
  // 胴 (鉄の箱 + 真鍮の帯 2 本)
  add(new THREE.BoxGeometry(1.3, 1.1, 0.9), iron, 0, 1.62, 0);
  for (const y of [1.32, 1.92]) {
    const band = new THREE.BoxGeometry(1.36, 0.1, 0.96);
    add(band, brass, 0, y, 0);
  }
  // 胸の板金 (真鍮・少し出しておく) + リベット 4 個
  add(new THREE.BoxGeometry(0.76, 0.66, 0.14), brass, 0, 1.66, 0.5);
  for (const rx of [-0.28, 0.28]) for (const ry of [1.42, 1.9]) {
    const rv = rivetGeo(0.05);
    add(rv, brassLight, rx, ry, 0.58);
  }
  // 肩の大きな歯車 2 枚 (軸は x・胴より外へ出て、横から「歯車」が読める)
  for (const s of [-1, 1]) {
    const gear = gearGeometry(0.5, 10, 0.12);
    gear.rotateZ(Math.PI / 2);
    add(gear, brass, s * 0.92, 1.95, 0);
    const pad = new THREE.BoxGeometry(0.3, 0.36, 0.52);
    add(pad, ironDark, s * 0.74, 2.02, 0);
  }
  // 腕: 垂れた板金 + 握りこぶし
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.2, 0.6, 0.24), iron, s * 0.98, 1.32, 0.06);
    add(new THREE.BoxGeometry(0.26, 0.22, 0.28), ironDark, s * 0.98, 0.95, 0.08);
  }
  // 背: 大きなゼンマイの鍵 + 軸 + 小さな歯車 + ばね (後ろから「機械の塊」のシルエット)
  const key = new THREE.TorusGeometry(0.4, 0.11, 8, 18);
  add(key, brass, 0, 1.78, -0.78);
  const shaft = new THREE.CylinderGeometry(0.08, 0.08, 0.44, 8);
  shaft.rotateX(Math.PI / 2);
  add(shaft, brassLight, 0, 1.78, -0.56);
  const backGear = gearGeometry(0.24, 8, 0.08);
  backGear.rotateX(Math.PI / 2);
  add(backGear, brass, -0.38, 2.12, -0.5);
  const spring = springGeometry(0.08, 0.44, 4, 0.028);
  add(spring, ironDark, 0.34, 2.16, -0.46);
  // 頭 (小さな板金の塊・少し傾ける。顔は付けない) + 煙突 + 額の小さな歯車
  const head = new THREE.BoxGeometry(0.5, 0.4, 0.46);
  head.rotateY(-0.1);
  add(head, ironDark, 0, 2.42, 0.04);
  add(new THREE.CylinderGeometry(0.08, 0.11, 0.3, 6), brass, 0.18, 2.66, -0.12);
  const faceGear = gearGeometry(0.13, 6, 0.05);
  faceGear.rotateX(Math.PI / 2);
  add(faceGear, brassLight, 0, 2.44, 0.28);
  return mergeGeos(geos);
}

// ---- 石のゴーレム ----
// 鉄岩の岩片を積み上げた重い塊。角を傾けた岩の塊 + 背の大きな岩片 +
// 割れ目 (暗い薄い板を表面に出す) + 苔の斑。足元に崩れた石の欠片。
// 顔は付けない。頂点色 + canvas の石模様で石の質感。
export function golemGeometry() {
  const geos = [];
  const rock = 0x6e5f55, rockLight = 0x8d7c6b, rockDark = 0x55473d, moss = 0x7fa860;
  const crack = 0x3a302a; // 割れ目の暗い色 (石より一段暗い)
  const add = (g, hex, x, y, z) => { g.translate(x, y, z); geos.push(paintGeo(g, hex)); };
  // 脚 (岩の柱)
  add(new THREE.BoxGeometry(0.3, 0.54, 0.36), rockDark, -0.27, 0.27, 0);
  add(new THREE.BoxGeometry(0.3, 0.54, 0.36), rockDark, 0.27, 0.27, 0);
  // 胴 (大きな岩片 + 胸の板岩。板岩は少し傾けて不揃いに)
  add(new THREE.BoxGeometry(0.98, 0.74, 0.64), rock, 0, 0.91, 0);
  const chest = new THREE.BoxGeometry(0.72, 0.42, 0.16);
  chest.rotateZ(0.05); chest.translate(0, 0.99, 0.3);
  geos.push(paintGeo(chest, rockLight));
  // 肩 (厚い岩の塊・左右逆向きに傾ける) と腕 (垂れた岩片 + 握りこぶし)
  const shL = new THREE.BoxGeometry(0.36, 0.34, 0.46); shL.rotateZ(0.12); shL.translate(-0.64, 1.14, 0);
  const shR = new THREE.BoxGeometry(0.36, 0.34, 0.46); shR.rotateZ(-0.12); shR.translate(0.64, 1.14, 0);
  geos.push(paintGeo(shL, rockLight), paintGeo(shR, rockLight));
  add(new THREE.BoxGeometry(0.26, 0.6, 0.3), rock, -0.64, 0.68, 0);
  add(new THREE.BoxGeometry(0.26, 0.6, 0.3), rock, 0.64, 0.68, 0);
  add(new THREE.BoxGeometry(0.3, 0.24, 0.34), rockDark, -0.64, 0.3, 0.02);
  add(new THREE.BoxGeometry(0.3, 0.24, 0.34), rockDark, 0.64, 0.3, 0.02);
  // 背の大きな岩片 (傾けて出す。後ろから「岩の塊」のシルエットになる)
  const back = new THREE.BoxGeometry(0.52, 0.46, 0.26);
  back.rotateY(0.5); back.rotateZ(0.1); back.translate(0, 1.02, -0.42);
  geos.push(paintGeo(back, rockDark));
  // 頭 (小さな岩片・少し傾ける。顔は付けない)
  const head = new THREE.BoxGeometry(0.42, 0.34, 0.36);
  head.rotateY(-0.12); head.translate(0, 1.46, 0.02);
  geos.push(paintGeo(head, rockLight));
  // 割れ目 (暗い薄い板を表面より少し出しておく。胸・胴の側・肩・頭)
  const c1 = new THREE.BoxGeometry(0.035, 0.34, 0.03); c1.rotateZ(0.5); c1.translate(0.12, 1.0, 0.38);
  const c2 = new THREE.BoxGeometry(0.03, 0.26, 0.03); c2.rotateZ(-0.4); c2.translate(-0.16, 0.88, 0.38);
  const c3 = new THREE.BoxGeometry(0.03, 0.3, 0.03); c3.rotateX(0.4); c3.translate(0.5, 0.9, 0.1);
  const c4 = new THREE.BoxGeometry(0.03, 0.24, 0.03); c4.rotateX(-0.35); c4.translate(-0.5, 0.95, -0.06);
  const c5 = new THREE.BoxGeometry(0.26, 0.03, 0.03); c5.rotateZ(0.2); c5.translate(-0.64, 1.2, 0.24);
  const c6 = new THREE.BoxGeometry(0.025, 0.16, 0.025); c6.rotateZ(0.7); c6.translate(0.09, 1.48, 0.2);
  geos.push(paintGeo(c1, crack), paintGeo(c2, crack), paintGeo(c3, crack),
    paintGeo(c4, crack), paintGeo(c5, crack), paintGeo(c6, crack));
  // 苔 (肩と背の苔緑の薄い斑。島の草原と同じ色)
  add(new THREE.BoxGeometry(0.38, 0.07, 0.48), moss, -0.64, 1.35, 0);
  add(new THREE.BoxGeometry(0.56, 0.06, 0.4), moss, 0.08, 1.31, -0.08);
  const mossBack = new THREE.BoxGeometry(0.3, 0.05, 0.2); mossBack.rotateY(0.5); mossBack.translate(-0.05, 1.26, -0.44);
  geos.push(paintGeo(mossBack, moss));
  // 足元に崩れた石の欠片 (地面に座る。割れて崩れた岩の感じ)
  add(new THREE.BoxGeometry(0.16, 0.1, 0.13), rockDark, -0.52, 0.05, 0.3);
  add(new THREE.BoxGeometry(0.12, 0.08, 0.1), rock, 0.5, 0.04, 0.26);
  add(new THREE.BoxGeometry(0.1, 0.07, 0.09), rockLight, 0.42, 0.035, -0.3);
  return mergeGeos(geos);
}