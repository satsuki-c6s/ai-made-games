// hintfx.js — 1 組目の矢印と、置いてよい列の光 (RULES 2・8)。絵だけ。logic は触らない。
// 2 周目 (A09): 矢印を「二重の山形」(上の小さい三角 + 主の三角) にして下向きの向きを
// 一目で分かる様に。まわりにこげ茶のふち (ART: お菓子と同じこげ茶のふち) を付けて、
// 青い壁でもクリーム色の盤でもはっきり浮く。
// 3 周目 (A09): 始めの 30 秒の「一目で分かる」をさらに一段良く —
//   山形を 34 → 42 px (1 マス 50 px の内・「小さい矢印」のまま) に大きくし、
//   矢印の後ろにうすい金の光のハロー (透明度 0.10〜0.24・ゆれと同じ脈動) を
//   付けて、青い壁の上で矢印が「光って」指す。列の筋も 0.10 → 0.14 に。
// 4 周目 (A09): 始めの 30 秒の「入り」と「指す」を一段良く —
//   矢印が現れる時 0.28 秒で很小から越して収まる (入り。1 回・明滅でない) と、
//   矢印の上から小さい山形が 1 拍ごとに下って矢印の天に「触れて」消える
//   (指す echo。1 拍 = ゆれと同じ 2.2 回/秒・ART: 3 回より多くしない)。
//   echo は盤の上 (壁の上) に収める — 盤のお菓子に重ねない。
// 9 周目 (A09): 始めの 30 秒の「指す」に「触れた所」を足した — echo が天に
//   触れた拍の始めに、很小的な金の輪がその場で広がってしむ (tap。1 拍 1 回・
//   ゆれと同じ 2.2 回/秒)。光のハローも 0.10〜0.24 → 0.12〜0.28 に一段。
// 列の光は列の高さいっぱいのうすい金の筋 (お菓子の後ろ) + 上段のマスに明るい面。
// どの列か一目で分かる。明滅は 1 秒に 2.2 回 (ART: 3 回より多くしない)。
// 盤のお菓子に重ねない (矢印の先は盤の上・筋とお菓子は z で分ける)。
import * as THREE from 'three';

export const HINT = {
  BOB_PX: 5, BOB_HZ: 2.2, PULSE: 0.10, ARROW_Y: -28, OUTLINE: 1.12,
  STRIPE_OP: 0.14,          // 3 周目: 0.10 → 0.14 (列が一目で分かる)
  TIP: 22,                  // 主の三角の先 (ARROW_Y + TIP = 盤の上 6 px 以上手前)
  GLOW_OP: 0.12, GLOW_RANGE: 0.16, // 光のハロー (0.12〜0.28・9 周目: 一段)
  IN_DUR: 0.28,             // 4 周目: 現れる時の入り (很小から越して収まる)
  ECHO_OP: 0.5,             // 4 周目: 指す echo の濃さの上限 (うすい金)
  ECHO_DROP: 10,            // 4 周目: echo が下って矢印の天に届く距離 (px・画面上に収める)
  TAP_OP: 0.5, TAP_DUR: 0.45, TAP_S0: 4, TAP_S1: 14, // 9 周目: 触れた所の tap flash (1 拍 1 回)
};

// 下を指す三角: 上辺 y=top・先 y=tip・半幅 w。
function tri(w, top, tip) {
  const s = new THREE.Shape();
  s.moveTo(-w, top); s.lineTo(w, top); s.lineTo(0, tip); s.closePath();
  return s;
}

export function createHintFx({ scene, cellCenter, boardY, boardH = 600 }) {
  // 矢印: 二重の山形 (主の三角 -16〜22 + 上の小さい三角 -32〜-18)。幅 42 px。
  // 3 周目: 2 周目の 34 px のうち、さらに大きく (1 マス 50 px の内におさまる)。
  const geo = new THREE.ExtrudeGeometry(
    [tri(21, -16, 22), tri(13, -32, -18)],
    { depth: 3, bevelEnabled: false });
  const arrow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xc4762a }));
  arrow.position.z = 20;
  arrow.matrixAutoUpdate = false; // A10 9 周目: 行列は凍結 — 見えている間だけ update()
  arrow.visible = false;
  scene.add(arrow);
  // 光のハロー (3 周目): 矢印の真後ろ (z 18 = ふち 19 の後ろ) のうすい金の丸。
  // ゆれと同じ脈動で「光って指す」絵 (ART: 1 秒に 3 回より多くしない)。
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(34, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: HINT.GLOW_OP, depthWrite: false })
  );
  glow.position.z = 18;
  glow.matrixAutoUpdate = false; // A10 9 周目: 行列は凍結
  glow.visible = false;
  scene.add(glow);
  // こげ茶のふち: 同じ形を少し大きくして矢印の後ろ (z 19) に。壁と盤の両方で浮く。
  const outline = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x3b2314 }));
  outline.position.z = 19;
  outline.scale.set(HINT.OUTLINE, HINT.OUTLINE, 1);
  outline.matrixAutoUpdate = false; // A10 9 周目: 行列は凍結
  outline.visible = false;
  scene.add(outline);
  // 指す echo (4 周目): 矢印の上から小さい山形が 1 拍ごとに下って天に「触れて」消える。
  // 盤の上 (壁の上) に収める為、矢印の天より上だけを動く (お菓子に重ねない)。
  const echoGeo = new THREE.ExtrudeGeometry([tri(10, -8, 3)],
    { depth: 3, bevelEnabled: false });
  const echo = new THREE.Mesh(echoGeo, new THREE.MeshBasicMaterial({
    color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false }));
  echo.position.z = 20;
  echo.matrixAutoUpdate = false; // A10 9 周目: 行列は凍結
  echo.visible = false;
  scene.add(echo);
  // 触れた所の tap flash (9 周目): echo が矢印の天に触れた拍の始めに、很小的な
  // 金の輪がその場で広がってしむ (0.45 拍・1 回)。盤の上 (壁の上) に収める。
  const tap = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 1, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false })
  );
  tap.position.z = 24; // 矢印の前面 (z 20〜23) の手前 — 触れた所の光が隠れない
  tap.matrixAutoUpdate = false; // A10 9 周目: 行列は凍結
  tap.visible = false;
  scene.add(tap);
  // 列の光: 上段のマスにうすい金の面 (z 4 = マスの線の前・お菓子の後ろ)。
  const mark = new THREE.Mesh(
    new THREE.BoxGeometry(46, 46, 1),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.3 })
  );
  mark.position.z = 4;
  mark.matrixAutoUpdate = false; // A10 9 周目: 行列は凍結
  mark.visible = false;
  scene.add(mark);
  // 列の筋: 列の高さいっぱいのうすい金の面 (z 3 = 線の前・面の後ろ・お菓子の後ろ)。
  // どの列か一目で分かる (ART: 盤のお菓子を見せない程光らせない)。
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(46, boardH, 1),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: HINT.STRIPE_OP })
  );
  stripe.position.z = 3;
  stripe.matrixAutoUpdate = false; // A10 9 周目: 行列は凍結
  stripe.visible = false;
  scene.add(stripe);
  let t = 0;
  let bornT = -1; // 現れてからの秒 (<0 は隠れている)。入りの時計。

  // col: 出す列の番号。null / undefined で隠す。毎フレーム呼ぶ。
  function update(dt, col) {
    if (col === null || col === undefined) {
      bornT = -1;
      arrow.visible = outline.visible = glow.visible = mark.visible = stripe.visible = echo.visible = tap.visible = false;
      return;
    }
    if (bornT < 0) bornT = 0;
    bornT += dt;
    t += dt;
    // 入り (4 周目): 很小から少し越して収まる (easeOutBack・1 回)。端は 0 → 1。
    const ki = Math.min(1, bornT / HINT.IN_DUR);
    const e = 1 + 2.70158 * Math.pow(ki - 1, 3) + 1.70158 * Math.pow(ki - 1, 2);
    const w = Math.sin(t * Math.PI * 2 * HINT.BOB_HZ);
    const p = cellCenter(col, 11);
    const y = boardY + HINT.ARROW_Y + w * HINT.BOB_PX;
    const s = (1 + HINT.PULSE * w) * e;
    arrow.position.set(p.x, y, 20);
    arrow.scale.set(s, s, 1);
    outline.position.set(p.x, y, 19);
    outline.scale.set(s * HINT.OUTLINE, s * HINT.OUTLINE, 1);
    glow.position.set(p.x, y, 18);
    glow.scale.set(s, s, 1);
    glow.material.opacity = HINT.GLOW_OP + HINT.GLOW_RANGE * (0.5 - 0.5 * w);
    // 指す echo (4 周目): 1 拍 (ゆれと同じ周期) で矢印の天から下って触れて消える。
    const ke = (t * HINT.BOB_HZ) % 1;
    echo.position.set(p.x, y - 32 - HINT.ECHO_DROP * (1 - ke), 20);
    echo.scale.set(e, e, 1);
    echo.material.opacity = HINT.ECHO_OP * Math.min(1, ke / 0.15) * (1 - ke);
    echo.visible = true;
    // 触れた所の tap flash (9 周目): 拍の始め (ke = 0 = echo が天に触れた所) から
    // TAP_DUR 拍の内に很小的な輪が広がってしむ。1 拍 1 回 (明滅でない)。
    if (ke < HINT.TAP_DUR) {
      const kt = ke / HINT.TAP_DUR;
      const ts = HINT.TAP_S0 + (HINT.TAP_S1 - HINT.TAP_S0) * kt;
      tap.position.set(p.x, y - 32, 24);
      tap.scale.set(ts, ts, 1);
      tap.material.opacity = HINT.TAP_OP * (1 - kt);
      tap.visible = true;
    } else tap.visible = false;
    arrow.visible = outline.visible = glow.visible = true;
    mark.position.set(p.x, p.y, 4);
    mark.material.opacity = 0.26 + 0.12 * (0.5 - 0.5 * w);
    mark.visible = true;
    stripe.position.set(p.x, boardY + boardH / 2, 3);
    stripe.material.opacity = HINT.STRIPE_OP + 0.05 * (0.5 - 0.5 * w);
    stripe.visible = true;
    // A10 9 周目 (軽さ): 行列は凍結 — 見えている間だけ 1 回書く (隠れている間
    // 毎フレームの行列の組み直しをしない)。
    arrow.updateMatrix(); outline.updateMatrix(); glow.updateMatrix();
    echo.updateMatrix(); mark.updateMatrix(); stripe.updateMatrix();
    if (tap.visible) tap.updateMatrix();
  }

  function reset() {
    t = 0; bornT = -1;
    arrow.visible = outline.visible = glow.visible = mark.visible = stripe.visible = echo.visible = tap.visible = false;
  }

  return { update, reset };
}