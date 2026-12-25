// タイヤが画面の外 の時の、端の矢印 (RULES 1)。純粋な計算 (three・DOM なし)。
// cam / fwd / target: {x,y,z}。fwd はカメラの正面 (正規化済み)。
// w / h は canvas の像素の幅と高さ、pad は端からの余白。
// 戻り値 { show, x, y, rot }: x/y は canvas の中の像素、rot は CSS の回り角
// (正 = 時計回り。矢印の絵は上を向いているので rot で向ける)。
// タイヤがカメラの後ろの時は、投影が裏返って向きが逆になるため、
// カメラの空間の横と上そのもので向きを決める (本当の側を指す)。

// カメラの空間と NDC を 1 回で測る (tireArrow と tireOnScreen の共用)。
// out = [cz, cx, cy, nx, ny]。cz が深さ、cx/cy はカメラの空間の横と上、
// nx/ny は NDC (cz が 0 以下でも cx/cy は使える)。
const _nd = new Float64Array(5);
function viewOf(cam, fwd, fovDeg, aspect, target, out) {
  // 基準 vectors (occlusion.js と同じ): right = normalize(cross(fwd, up))
  let rx = -fwd.z, rz = fwd.x;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl; rz /= rl;
  const upx = -rz * fwd.y, upy = rz * fwd.x - rx * fwd.z, upz = rx * fwd.y;
  const dx = target.x - cam.x, dy = target.y - cam.y, dz = target.z - cam.z;
  const cz = dx * fwd.x + dy * fwd.y + dz * fwd.z;
  const cx = dx * rx + dz * rz;
  const cy = dx * upx + dy * upy + dz * upz;
  const tanHalf = Math.tan(fovDeg * Math.PI / 360);
  out[0] = cz; out[1] = cx; out[2] = cy;
  out[3] = cx / (cz * tanHalf * aspect);
  out[4] = cy / (cz * tanHalf);
  return out;
}

export function tireArrow(cam, fwd, fovDeg, aspect, target, w, h, pad = 46, blocked = false) {
  const out = tireArrow._out || (tireArrow._out = { show: false, x: 0, y: 0, rot: 0 });
  out.show = false;
  const nd = viewOf(cam, fwd, fovDeg, aspect, target, _nd);
  const cz = nd[0], cx = nd[1], cy = nd[2];
  let ux, uy;
  if (cz > 0.001) {
    const nx = nd[3], ny = nd[4];
    // blocked: 画面の中でも地面 (坂の出っ張り・丘) や岩・牛に tire が隠れている時
    // (A04 二周目・五周目: 見えなくなっても端の矢印で示す)
    if (Math.abs(nx) <= 0.98 && Math.abs(ny) <= 0.98 && !blocked) return out; // 画面の中
    ux = nx; uy = ny;
  } else {
    ux = cx; uy = cy; // 後ろ: カメラの空間の側そのもの
  }
  const l = Math.hypot(ux, uy);
  if (l < 1e-6) { ux = 0; uy = -1; } else { ux /= l; uy /= l; }
  out.show = true;
  out.x = w / 2 + ux * (w / 2 - pad);
  out.y = h / 2 - uy * (h / 2 - pad);
  // 上を向く矢印を (ux, uy) (上が +) へ回す角 (CSS は正 = 時計回り)
  out.rot = 90 - Math.atan2(uy, ux) * 180 / Math.PI;
  return out;
}

// タイヤが画面の中か (NDC の中。cz が 0 以下 = 後ろは out)。
//  peek (隠れた tire の目印) の置き場に使う (A04 五周目)。
export function tireOnScreen(cam, fwd, fovDeg, aspect, target) {
  const nd = viewOf(cam, fwd, fovDeg, aspect, target, _nd);
  return nd[0] > 0.001 && Math.abs(nd[3]) <= 0.98 && Math.abs(nd[4]) <= 0.98;
}

// タイヤの画面の中での像素の置き場 (A04 六周目。純粋)。
//  隠れていても画面の中にいる時、その場所に目印の点を置くために使う。
//  戻り値 { x, y, on }: on が false はカメラの後ろ (置き場が無い)。
export function tireScreenPos(cam, fwd, fovDeg, aspect, target, w, h) {
  const out = tireScreenPos._out || (tireScreenPos._out = { x: 0, y: 0, on: false });
  const nd = viewOf(cam, fwd, fovDeg, aspect, target, _nd);
  out.on = nd[0] > 0.001;
  if (!out.on) return out;
  out.x = w / 2 + nd[3] * (w / 2);
  out.y = h / 2 - nd[4] * (h / 2);
  return out;
}

// 人が tire を隠しているか (A04 七周目。純粋)。人は半径 0.5 の球
// (中心 gy+0.85。体 0.35..1.35 相当。腕を含む横幅)。tire から離れた人は
// 線が頭の上が通るので塞がない。うすく描いた人 (ghosts[i].ghost) は
// 透けるので隠れない。毎コマ新しい物を作らない (球の測りだけ)。
export function crowdBlocks(cam, target, people, gy, ghosts, margin = 0.05) {
  for (let i = 0; i < people.length; i++) {
    const g = ghosts && ghosts[i];
    if (g && g.ghost) continue;
    const p = people[i];
    if (sphereBlocks(cam, target, p.x, gy(p.d) + 0.85, -p.d, 0.5, margin)) return true;
  }
  return false;
}

// 1 コマの「見え方」の決まり (A04 六周目。純粋。DOM なし)。
//  - tire が画面の外 → 端の矢印 (従来どおり。隠れていても向きは tire の側)
//  - tire が画面の中 + 隠れていない → 何もしない (tire そのものが見える)
//  - tire が画面の中 + 隠れている (坂の出っ張り・岩・牛・羊・群れ) →
//    その場所の点 (peek)。端の矢印は出さない ( tire は画面の中にいるので
//    端から指すのは「 tire がそこにある」と読めないため)。
//  隠れの測り: terrainBlocks (地面) + propsBlock (岩・牛・羊)
//  + crowdBlocks (群れ。A04 七周目。crowd を渡した時だけ)。
// dt / st は A04 八周目: 隠れの目印 (peek) のちらつき防止の記憶。
//   st = { b, bT } を呼び出し側が持つ (毎コマ新しい物を作らない)。
//   群れが線を横切ったり tire がつなぎ目を転がると、隠れ↔見えるが
//   コマごとに切り替わる。隠れ続けて 0.10 秒で出し、見えて続けて
//   0.25 秒で隠す ( tire が画面の外になった時は従来どおりすぐ矢印に
//   切り替える。目印を引っぱ延ばさないため)。
export function tireVisibility(cam, fwd, fovDeg, aspect, target, rocks, animals, gy, w, h,
  pad = 46, crowd = null, ghosts = null, dt = 0, st = null) {
  const out = tireVisibility._out ||
    (tireVisibility._out = { arrow: null, peek: { show: false, x: 0, y: 0 } });
  const on = tireOnScreen(cam, fwd, fovDeg, aspect, target);
  const raw = terrainBlocks(cam, target, gy) || propsBlock(cam, target, rocks, animals, gy) ||
    (crowd ? crowdBlocks(cam, target, crowd, gy, ghosts) : false);
  let blocked = raw;
  if (st) {
    if (!on) { st.b = false; st.bT = 0; }
    else if (raw === st.b) st.bT = 0;
    else {
      st.bT += dt;
      // float の残りで 0.10 / 0.25 のコマ 1 本ぶんずれるので、 epsilon 付きで比べる
      if (st.bT >= (raw ? 0.10 : 0.25) - 1e-9) { st.b = raw; st.bT = 0; }
    }
    blocked = st.b;
  }
  if (on && blocked) {
    out.arrow = { show: false, x: 0, y: 0, rot: 0 };
    const p = tireScreenPos(cam, fwd, fovDeg, aspect, target, w, h);
    out.peek.show = true; out.peek.x = p.x; out.peek.y = p.y;
  } else {
    out.arrow = tireArrow(cam, fwd, fovDeg, aspect, target, w, h, pad, blocked);
    out.peek.show = false;
  }
  return out;
}

// カメラから target への線を見せにする地面があるか (terrainBlocks。純粋)。
// gy は地面の高さの関数。線の上から margin 以内は擦れ (出さない)。
// 毎コマ新しい物を作らない (局所変数だけ)。samples 回の引き算だけ。
export function terrainBlocks(cam, target, gy, margin = 0.15, samples = 14) {
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const y = cam.y + (target.y - cam.y) * t;
    const z = cam.z + (target.z - cam.z) * t;
    if (gy(-z) > y + margin) return true;
  }
  return false;
}

// 線と球 (岩・牛・羊) が当たるか。t は線分の上 (0..1)。毎コマ object を作らない。
function sphereBlocks(cam, target, cx, cy, cz, rad, margin) {
  const dx = target.x - cam.x, dy = target.y - cam.y, dz = target.z - cam.z;
  const px = cx - cam.x, py = cy - cam.y, pz = cz - cam.z;
  const ll = dx * dx + dy * dy + dz * dz;
  if (ll < 1e-9) return false;
  let t = (px * dx + py * dy + pz * dz) / ll;
  if (t <= 0 || t >= 1) return false;
  t = Math.max(0, Math.min(1, t));
  const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t;
  const rr = rad + margin;
  return qx * qx + qy * qy + qz * qz < rr * rr;
}

// 線の上を岩・牛・羊が隠しているか (A04 五周目。純粋)。
// 岩は半径 r の球 (中心 gy + 0.55r)、動物は半径 r の球 (中心 gy + 0.8r)。
// 平面の低い岩は線を塞がない (低いまま)。坂の上の岩や牛は塞ぐ。
export function propsBlock(cam, target, rocks, animals, gy, margin = 0.05) {
  for (let i = 0; i < rocks.length; i++) {
    const r = rocks[i];
    if (sphereBlocks(cam, target, r.x, gy(r.d) + r.r * 0.55, -r.d, r.r, margin)) return true;
  }
  for (let i = 0; i < animals.length; i++) {
    const a = animals[i];
    if (sphereBlocks(cam, target, a.x, gy(a.d) + a.r * 0.8, -a.d, a.r, margin)) return true;
  }
  return false;
}

// 岩・牛・地面・タイヤが自分を隠しているか (A04 十周目。純粋)。カメラから
// 自分の胸への線。人はもううすく描かれる (RULES 1) が、岩と牛とタイヤは
// うすくならないので、隠れた時に game.js が頭の上の目印 (#meself) を出す。
// propsBlock と同じ球の測り (毎コマ新しい物を作らない)。me は胸の位置 {x,y,z}。
// tire (十一周目。任意): タイヤの体 (半径 0.86・中心は地面から 0.86)。
// tire のすぐ前 (0〜1.5 m 以内) を走っていると、追っかけカメラから見て
// 黒い輪が自分の胸より下の体を隠す (tire が岩で減速した後の先頭や、
// 群れの先頭列)。tire が自分の後ろや先 2 m より離れている時は線を塞がない
// (線は tire の上を通る / 胸より先に tire がある) ので目印は出ない。
export function meBlocked(cam, me, rocks, animals, gy, margin = 0.05, tire = null) {
  if (terrainBlocks(cam, me, gy, margin)) return true;
  for (let i = 0; i < rocks.length; i++) {
    const r = rocks[i];
    if (sphereBlocks(cam, me, r.x, gy(r.d) + r.r * 0.55, -r.d, r.r, margin)) return true;
  }
  for (let i = 0; i < animals.length; i++) {
    const a = animals[i];
    if (sphereBlocks(cam, me, a.x, gy(a.d) + a.r * 0.8, -a.d, a.r, margin)) return true;
  }
  if (tire) {
    if (sphereBlocks(cam, me, tire.x, gy(tire.d) + 0.86, -tire.d, 0.86, margin)) return true;
  }
  return false;
}

// 自分が隠れているか (A04 十二周目。純粋)。隠れは二種類:
//  - meBlocked: 岩・牛・坂・tire の体 (うすくならない物)
//  - veilN >= 2: 画面で自分に重なる人が 2 人以上。RULES 1 は 0.3 で薄く描く
//    が、2〜3 枚重なると自分が流されて「自分がどっちか」が読めない
//    (probe-f128b: 本番で 2 枚以上のコマが 11〜39%)。
// どちらでも game.js は頭の上の目印 (#meself) を出す。veilN は今うすく
// 描かれている人の枚数 (game.js の ghost まわしでの c.ghost の数え)。
// 毎コマ新しい物を作らない。
export function selfHidden(cam, me, rocks, animals, gy, tire, veilN, margin = 0.05) {
  return veilN >= 2 || meBlocked(cam, me, rocks, animals, gy, margin, tire);
}

// 隠れ目印の入り切り (ヒステリシス。A04 十周目。純粋)。tireVisibility の st と
// 同じ決まり: 隠れ続けて 0.10 秒で出し、見えて続けて 0.25 秒で隠す (岩や牛が
// 線の端を擦る時のコマごとのちらつき防止)。st = { b, bT } を呼び出し側が持つ。
export function blockHyst(st, raw, dt, onT = 0.10, offT = 0.25) {
  if (raw === st.b) { st.bT = 0; return st.b; }
  st.bT += dt;
  // float の残りで 0.10 / 0.25 のコマ 1 本ぶんずれるので、epsilon 付きで比べる
  if (st.bT >= (raw ? onT : offT) - 1e-9) { st.b = raw; st.bT = 0; }
  return st.b;
}
