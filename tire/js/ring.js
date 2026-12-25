// 自分の足もとの輪 (RULES 1・ART: 太い白い輪、外に濃い緑のふち)。
// 坂に沿って寝かせて、全部見えるようにする (地面に埋めない)。
import * as THREE from 'three';

// 輪の面の地面からの高さ。管の半径 (0.075) より高くして、輪の一番低い所を
// 地面の上に残す (RULES 1: 地面に埋めない)。外側のふちの管は 0.055・-0.01 下。
export const RING_Y = 0.085;

// 坂の傾きに合わせる回り角 (坂に沿って寝る)。gy は地面の高さの関数。
// 測り点は輪の外側の半径ぶん (±0.685)。つなぎ目の坂では輪の足跡全体を
// 覆う平面の傾きが best で、±0.5 だと輪の端のぶん外側の傾きを見てしまい
// 面が浮いたり埋まるぶんが増える (十三周目。平地と一定の坂は同じ値)。
export function ringTilt(gy, d) {
  return Math.atan(gy(d + 0.685) - gy(d - 0.685));
}

// 輪の面をのせた時、坂の曲がり (つなぎ目) で輪のふちが地面にもぐりこむ。
// 面のしたに地面が出るぶんだけ持ち上げて、全部見えるようにする (RULES 1)。
// 平地では 0。輪の半径 0.685 ぶんを 9 点で測る (毎コマ 9 回の引き算だけ)。
// 偏差の最大は「つなぎ目 (坂の傾きの切れ目) か輪の端」に出る。5 点だと
// 切れ目が測り点のすき間にはいる時、そのぶん (最大 2 cm ほど) 輪のふちが
// 地面に埋まる。9 点 (0.17 ごたり) ですき間にいる切れ目の見逃しを
// 0.4 cm ほどまで減らした (A04 八周目)。
export function ringLift(gy, d) {
  const tan = Math.tan(ringTilt(gy, d));
  let lift = 0;
  for (const o of [-0.685, -0.51, -0.34, -0.17, 0, 0.17, 0.34, 0.51, 0.685]) {
    const dev = gy(d - o) - (gy(d) - tan * o);
    if (dev > lift) lift = dev;
  }
  // 平地や一定の坂では float の残りが 1e-15 ほど出る。0 にはん定して
  // 「持ち上げない」の点検 (=== 0) を壊さない
  return lift > 1e-9 ? lift : 0;
}

export function createRing(scene) {
  const ring = new THREE.Group();
  ring.name = 'ring';
  // depthTest を外す (RULES 1: 「全部見えるようにする」)。群れや岩に覆われても
  // 輪は消えない → 自分がいつでも見つかる。renderOrder を後ろにして、
  // 不透明の後に描く (うすく描いた人は透明なので輪の上をそのまま通る)。
  // emissive を少し足す (A04 五周目): 群れの影の中でも輪が白く読める
  // (Lambert の影で輪だけ暗くなって「自分」が見えなくなるの防ぎ)。
  const ringWhite = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.075, 10, 28),
    new THREE.MeshLambertMaterial({ color: 0xf4f4f4, depthTest: false, emissive: 0x2f2f2f })
  );
  ringWhite.rotation.x = -Math.PI / 2;
  ringWhite.renderOrder = 10;
  const ringEdgeMat = new THREE.MeshLambertMaterial({ color: 0x1f5a2a, depthTest: false, emissive: 0x0d2412 });
  const ringEdge = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.055, 10, 28), ringEdgeMat);
  ringEdge.rotation.x = -Math.PI / 2;
  ringEdge.position.y = -0.01;
  ringEdge.renderOrder = 10;
  // 足もとの sonar 輪 (十三周目): 1.2 秒ごとに輪から外へ広がって消える
  // 白い輪。群れの中でも「自分の所」が動きで読める (周期 1.2 秒 =
  // 0.83 回/秒。ART の点滅 3 回/秒の内)。depthTest 外は輪と同じ。
  const ringPing = new THREE.Mesh(
    new THREE.TorusGeometry(0.685, 0.02, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0, depthTest: false })
  );
  ringPing.rotation.x = -Math.PI / 2;
  ringPing.renderOrder = 9;
  ring.add(ringWhite, ringEdge, ringPing);
  scene.add(ring);
  return { ring, ringEdgeMat, ringPing };
}

// sonar 輪の進め (十三周目)。t は秒 (S.time。止めると止まる)。
// 周期 1.2 秒: scale 1 → 1.9・opacity 0.32 → 0 ((1-phase)^1.5 で
// ゆっくり消える)。毎コマ新しい物を作らない (scale と opacity だけ)。
export function ringPing(ping, t) {
  const ph = (t % 1.2) / 1.2;
  const s = 1 + 0.9 * ph;
  ping.scale.set(s, s, s);
  ping.material.opacity = 0.32 * Math.pow(1 - ph, 1.5);
  return ph;
}

// canReach (今飛べば届く) の時、輪が小さくゆれる (ART: 黄色いふち + 点滅)。
// 1.6 回/秒 (ART の 3 回/秒 の内)。t は秒 (S.time。止めると止まる)。
// 毎コマ新しい物を作らない (scale を直すだけ)。
export function ringPulse(ring, canReach, t) {
  // 1.00..1.07 の間だけ (輪が 0.7 を下回らない。外側の半径は RULES の「くらい」)
  const s = canReach ? 1 + 0.07 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.6)) : 1;
  ring.scale.set(s, s, s);
  return s;
}