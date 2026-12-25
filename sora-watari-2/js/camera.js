// camera.js — I19: カメラの幾何ヘルパ (純関数・headless でテスト可能)
//
// main.js の updateCamera から使う「点が床に埋まるか」「視点を短くできるか」だけを
// ここに置く。THREE を import しないので node でそのまま検証できる。

// 道の床の厚み (course.js の ROAD_H と同じ値)。
// 床は topY から ROAD_H 下まで続く板なので、カメラの当たりも同じ範囲を見る。
export const ROAD_H = 0.7;

// 点 (x,y,z) が course の床の板 (margin m だけ広めた箱) の内側か。
// 落ちている床 (tile.state = fall/gone) は 当たりなし
// (topY = -999 なので 自動的に 外れるが、state でも 明示的に 除く)。
export function camBlocked(course, x, y, z, m = 0.35) {
  for (const p of course.platforms) {
    if (p.tile && (p.tile.state === 'fall' || p.tile.state === 'gone')) continue;
    if (x < p.x0 - m || x > p.x1 + m) continue;
    if (z < p.z0 - m || z > p.z1 + m) continue;
    if (y < p.topY - ROAD_H - m || y > p.topY + m) continue;
    return true;
  }
  return false;
}

// 見ている点 (head: 走り手の 頭) から desired (カメラの 欲しい位置) への
// 線分上で、「床に埋まらない 一番 desired に 近い 点」の 割合 f (0..1) を返す。
// f=1 なら desired のまま。埋まるなら 手前へ 詰める (壁や床に 埋まらない)。
// desired 側から head 側へ steps 回 調べ、最初に見つかった 安全な f を返す。
// 全部 埋まる 稀な 場合は 下限 minF を返す。
export function camSafeFraction(course, hx, hy, hz, cx, cy, cz, steps = 14, minF = 0.22) {
  for (let i = steps; i >= 1; i--) {
    const f = i / steps;
    const x = hx + (cx - hx) * f;
    const y = hy + (cy - hy) * f;
    const z = hz + (cz - hz) * f;
    if (!camBlocked(course, x, y, z)) return f;
  }
  return minF;
}

// I19 2周目: a → b の 経路上で、「a 側から 見て 床に 埋まる 手前まで」の
// 割合 f (0..1) を返す。経路が 全部 安全なら 1。
// 使う所: カメラの lerp の 係数を clamp して、速い 移動や はね返しで
// カメラが 床の 中を 通らないように する (camSafeFraction は 終点側の
// 検査なので、補間 の 途中の 通り抜けは これで 止める)。
export function camPathFraction(course, ax, ay, az, bx, by, bz, steps = 10) {
  let lastSafe = 0;
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const x = ax + (bx - ax) * f;
    const y = ay + (by - ay) * f;
    const z = az + (bz - az) * f;
    if (camBlocked(course, x, y, z)) return lastSafe;
    lastSafe = f;
  }
  return 1;
}

// 回 102 (★★): 門の柱などの 縦の 筒 — カメラが 入って はいけない 物。
//   course.js の addGate が camBlockers に 登録する ({x, z, r, y0, y1})。
//   camBlocked / camSafeFraction / camPathFraction は 床 (platforms) しか
//   見ていないので、ゴール門の 柱を 周回する カメラが 筒の 中に 入って
//   画面が 柱の 面だけで 埋まる ことが あった (優勝の 場面で 茶色の面と
//   文字だけ になる 問題)。筒の 外へ 押し出す 純関数を ここに 置く。

// 点 (x,y,z) を 筒 (y0..y1 の 間) の 外へ 水平に 押し出す。margin だけ
// 手前で 止める。筒の 中に いない なら 変えない。軸の 真上など 退化した
// 向き (+z 側) は 常に 同じ 側へ 押し出す (決定的に)。
export function camPushOutCyl(blockers, x, y, z, margin = 0.3) {
  let ox = x, oz = z;
  for (const b of blockers) {
    if (y < b.y0 - margin || y > b.y1 + margin) continue;
    const dx = ox - b.x, dz = oz - b.z;
    const d = Math.hypot(dx, dz);
    const need = b.r + margin;
    if (d >= need) continue;
    if (d < 1e-4) { ox = b.x; oz = b.z + need; continue; }
    ox = b.x + (dx / d) * need;
    oz = b.z + (dz / d) * need;
  }
  return [ox, y, oz];
}

// 中心 (cx,cz) の 半径 R の 円周 (高さ y) が 全部の 筒から margin 以上
// 離れて いるか。円周と 軸の 距離は |R - d| (d = 中心から 軸まで) なので
// 筒ごとに 1 回の 引き算で 済む。
export function camCircleClear(blockers, cx, cz, R, y, margin = 0.35) {
  for (const b of blockers) {
    if (y < b.y0 - margin || y > b.y1 + margin) continue;
    const d = Math.hypot(cx - b.x, cz - b.z);
    if (Math.abs(R - d) < b.r + margin) return false;
  }
  return true;
}

// 周回半径の 候補 (大きい順) から、筒に 触れない 最初の 半径を 選ぶ。
// どの 候補も 触れる 時は 一番 小さい (内側 = 柱の 間を 通る) を 返す。
export function pickCamOrbitRadius(blockers, cx, cz, y, candidates, margin = 0.35) {
  for (const R of candidates) {
    if (camCircleClear(blockers, cx, cz, R, y, margin)) return R;
  }
  return candidates[candidates.length - 1];
}

// 回 125 (I51): 優勝の camera — 優勝した走り手を 「前の 斜め上」から 撮る。
//   前の 周回 camera (cineYaw が 回り続ける) は、ゴール門の 附近で 柱や
//   床の 縁を ぐるっと 一周して しまい、「床の 下から 見上げる」ような
//   構図に なることが あった。優勝の 場面では 周回を 止め、台の 前
//   (走り手が 走っている 方向 = -z の 先、ゴール門の 方) から 斜め 上を
//   向く 固定の 位置を 使う。ゴール門は 走り手と カメラの 間に 残るが、
//   門の 开口を 通り 抜ける 線分になることを test-wincam で 確かめる。
//
//   安全は 3 段 (この関数の 内側):
//     1. 門の柱などの 筒 (camBlockers) の 外へ 押し出す。
//     2. 床の 板の 中に いたら 上に 持ち上げる (床の 下は 見ない)。
//        回 186: さらに camFloorLift で 「覆う 平台の topY の 上」を
//        最終保証 (板の 下側の blind spot を 潰す)。
//     3. 見る先 (台上の 胸) → camera の 線分が 床を 通ったら 手前へ 詰める。
//   純関数 (course と podium の 数値だけを読む) なので node で 検証できる
//   (tools/test-wincam.mjs)。main.js は 外側にも 既存の 安全pipelineを
//   通すので 二重に 守られる (camPushOutCyl / camSafeFraction は 冪等)。
//
// 回 186 (I51 3周目): 「床の 下」の 最終保証 — (x,z) を 覆う 平台の
//   topY 以上 (margin だけ 上) になる 高さを 返す (覆う 平台が 無ければ
//   y のまま)。camBlocked は 板の 内側 (topY-ROAD_H-m .. topY+m) しか
//   見ていないので、板の 下側 (それより 低い) は  blind spot だった —
//   カメラが 高い 平台の 下にいると 「床の 下から 見上げる」 構図に
//   なりえた (現在の コース 幾何では 起きないが、作れない 作り にする)。
//   winCamPose の 步骤 2 の 後ろに 掛けて 最終保証に する (純関数)。
export function camFloorLift(course, x, y, z, margin = 0.45) {
  let top = -Infinity;
  for (const p of course.platforms) {
    if (p.tile && (p.tile.state === 'fall' || p.tile.state === 'gone')) continue;
    if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
    if (p.topY > top) top = p.topY;
  }
  return top === -Infinity ? y : Math.max(y, top + margin);
}

// 回 155 (I51 2周目): 優勝 camera の ゆるい ドリフト — 「前の 斜め上」の
//   構図を 保ったまま 静かに 動きだす。(1) 14秒かけて 台へ slightly
//   寄る (push-in・dist → dist-0.9) + slightly 高める (+0.3) —
//   「優勝へ 寄ってゆく」 CINEMATIC な 導入。(2) 9秒周期の 横ゆれ
//   (±0.10 rad・smoothstep の ease-in 2.5秒) — 周回 (cineYaw) とは
//   違い 前面に 留まったまま の 呼吸。t=0 で 無変更 (前の周の 構図に
//  完全に 一致) なので、既存の test-wincam の 検査を 壊さない。
//   純関数 — node で 値の 範囲を 検査できる (tools/test-wincam.mjs)。
export function winCamDrift(t, dist = 5.4) {
  const tt = Math.max(0, t || 0);
  // ease-in (2.5秒・smoothstep) — 場面の 切り替え 直後に 揺れへ 滑り込む
  const e = Math.min(1, tt / 2.5);
  const ee = e * e * (3 - 2 * e);
  // push-in (14秒・smoothstep) — dist から 0.9 だけ 寄って そこで 止まる
  const p = Math.min(1, tt / 14);
  const ps = p * p * (3 - 2 * p);
  return {
    d: dist - 0.9 * ps,          // 台からの 距離 (dist-0.9 .. dist)
    up: 0.3 * ps,                // 台上から の 追加の 高さ (0 .. 0.3)
    sway: Math.sin((tt / 9) * Math.PI * 2) * 0.10 * ee,   // 横の 角 (±0.10 rad)
  };
}

//   opts: dist (台からの 距離) / up (台上から の 高さ) / side (斜めの 角)
//   / t (優勝の 経過時間 — 回 155 の ドリフト winCamDrift に 渡す)
//   / hop (台上の 優勝者の 跳びの 高さ 0..0.5 — 回 186: 見る先が 半分 追尾)。
//   side は -z 軸 (走り手の 前 = ゴール門の 方) から +x 側へ 振った ラジアン。
export function winCamPose(course, pod, opts = {}) {
  const dist = opts.dist !== undefined ? opts.dist : 5.4;
  const up = opts.up !== undefined ? opts.up : 2.8;
  const side = opts.side !== undefined ? opts.side : 0.6;
  // 回 186 (I51 3周目): hop — 優勝者が 台上で 跳ぶ 高さ (cheerHop)。
  //   見る先 (胸) が 半分 追尾して 優勝者が 画面の 真ん中に 保たれる。
  //   既定 0 = 前の周と 同じ 構図 (番人の t=0 検査を 壊さない)。
  const hop = Math.max(0, opts.hop || 0);
  // 回 155 (I51 2周目): t が 与えられたら ゆるい ドリフトを 重ねる
  //   (寄る + 高める + 横に  slightly 振れる)。t なしは 前の周と 同じ。
  const dr = winCamDrift(opts.t !== undefined ? opts.t : 0, dist);
  const d = dr.d, u = up + dr.up, sd = side + dr.sway;
  // 前 = -z (走り手が 走ってきた 方向の 先)。+z 軸からの 角で 表す。
  const a = Math.PI - sd;
  let cx = pod.x + Math.sin(a) * d;
  let cz = pod.z + Math.cos(a) * d;
  let cy = pod.topY + u;
  // 1. 筒の 外へ (門の柱など)
  [cx, cy, cz] = camPushOutCyl(course.camBlockers, cx, cy, cz, 0.35);
  // 2. 床の 板の 中に いたら 上げる (床の 下から 見上げる を 絶対に 作らない)
  for (let i = 0; i < 10 && camBlocked(course, cx, cy, cz); i++) cy += 0.5;
  // 回 186 (I51 3周目): 「床の 下」の blind spot を 潰す 最終保証 —
  //   (x,z) を 覆う 平台が あれば その topY の 上へ (板の 下側は 見ない)。
  cy = camFloorLift(course, cx, cy, cz);
  // 3. 見る先 (台上の 胸の高さ + 跳びの 半分) への 線分を 床から 守る
  const hx = pod.x, hy = pod.topY + 1.0 + hop * 0.5, hz = pod.z;
  const f = camSafeFraction(course, hx, hy, hz, cx, cy, cz);
  if (f < 1) {
    cx = hx + (cx - hx) * f;
    cy = hy + (cy - hy) * f;
    cz = hz + (cz - hz) * f;
  }
  return { cx, cy, cz, lx: hx, ly: hy, lz: hz };
}

// 回 136 (I62): 视线 (見ている点 = 走り手の頭 → カメラの desired 位置) の
//   遮り — 「壁や柱で 走り手が 隠れたら カメラを 寄せる」の 純関数。
//   blockers は 2 形の 混在配列:
//     筒   {x, z, r, y0, y1}            — 門の柱など (camBlockers と 同じ形)
//     箱   {x0, x1, z0, z1, y0, y1}    — 出ている 押し出す壁 など
//   頭から point(f) への 線分が どの 遮りにも 触れない 最大の f を返す
//   (f=1 なら desired のまま。触るなら 遮りの 手前 へ 寄める)。
//   全部 触れる 稀な 場合は minF。margin は 各遮り を仅かに 広げる。
//   camSafeFraction (床の板) と 違い 視線上の 筒/箱を 見る — 床は 通らないが
//   柱や 壁の 陰に 隠れる 問題は こっちが 担う。winCamPose の 優勝 camera
//   では 使わない (test-wincam の 構図を 壊さないため)。
export function camSightFrac(blockers, hx, hy, hz, cx, cy, cz, margin = 0.08, minF = 0.3) {
  if (!blockers || blockers.length === 0) return 1;
  const dx = cx - hx, dy = cy - hy, dz = cz - hz;
  let f = 1;
  for (const b of blockers) {
    let hit = false, lo = 0;
    if (b.r !== undefined) {
      // 筒: 線分の xz 射影と 円の 交点 [t1,t2] × y 範囲の 重なり
      const R = b.r + margin;
      const fx = hx - b.x, fz = hz - b.z;
      const a = dx * dx + dz * dz;
      if (a < 1e-9) {
        // 縦の 線分 (xz が 動かない): 点の 検査だけ
        if (fx * fx + fz * fz < R * R &&
            hy >= b.y0 - margin && hy <= b.y1 + margin) { hit = true; lo = 0; }
      } else {
        const bq = 2 * (fx * dx + fz * dz);
        const cq = fx * fx + fz * fz - R * R;
        const disc = bq * bq - 4 * a * cq;
        if (disc > 0) {
          const sq = Math.sqrt(disc);
          const t1 = (-bq - sq) / (2 * a), t2 = (-bq + sq) / (2 * a);
          const l = Math.max(0, t1), h = Math.min(1, t2);
          if (h > l) {
            // y(t) は 線分なので [l,h] の 端の min/max で y 範囲の 重なりを 見る
            const yl = hy + dy * l, yh = hy + dy * h;
            const ylo = Math.min(yl, yh), yhi = Math.max(yl, yh);
            if (yhi >= b.y0 - margin && ylo <= b.y1 + margin) { hit = true; lo = l; }
          }
        }
      }
    } else {
      // 箱: slab 法 (3 軸の 区間を 交差)。margin だけ 広げた箱を見る。
      let l = 0, h = 1, inside = true;
      const org = [hx, hy, hz], dir = [dx, dy, dz];
      const mins = [b.x0 - margin, b.y0 - margin, b.z0 - margin];
      const maxs = [b.x1 + margin, b.y1 + margin, b.z1 + margin];
      for (let i = 0; i < 3 && inside; i++) {
        if (Math.abs(dir[i]) < 1e-9) {
          if (org[i] < mins[i] || org[i] > maxs[i]) inside = false;
        } else {
          let t1 = (mins[i] - org[i]) / dir[i];
          let t2 = (maxs[i] - org[i]) / dir[i];
          if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
          if (t1 > l) l = t1;
          if (t2 < h) h = t2;
          if (l > h) inside = false;
        }
      }
      if (inside) { hit = true; lo = l; }
    }
    if (hit && lo < f) f = lo;
  }
  return Math.max(f, minF);
}

// 回 136 (I62): 速い時に 視野を slightly 広げる量 (度)。
//   startSp 未満は 0・maxSp 以上は maxDeg・間は 直線。
//   純関数なので node で 検証できる (tools/test-camera.mjs)。
//   main.js は なめらかに するため この値へ 指数補間する (即切替にしない)。
//   回 166 (I62 2周目): 直線版は 据え置き (番人の 検査が 残る)。
//   実配線は speedFovSmooth (したの) が 担う。
export function speedFovExtra(sp, startSp, maxSp, maxDeg) {
  const k = (sp - startSp) / Math.max(0.001, maxSp - startSp);
  return Math.max(0, Math.min(1, k)) * maxDeg;
}

// 回 166 (I62 2周目): speedFovExtra の なめらかな 形 — smoothstep。
//   直線版は 立ち上がり (startSp を 超えた 瞬間) と 上限 (maxSp) で
//   傾きが 飛ぶ。smoothstep は 両端で ゆっくり 立ち上がり/到達して
//   「速さの 変化に 視野が のんびり 追いつく」感じに なる。
//   値の 範囲は speedFovExtra と 同じ: [0, maxDeg]・単調増加・
//   中間 (startSp+maxSp)/2 で maxDeg/2 (対称)。
//   純関数 — node で 検査できる (tools/test-camera.mjs)。
export function speedFovSmooth(sp, startSp, maxSp, maxDeg) {
  const k = (sp - startSp) / Math.max(0.001, maxSp - startSp);
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c) * maxDeg;
}

// 回 166 (I62 2周目): 曲がりの 遅れ (yaw 追従率) を 速さに 合わせる。
//   遅い時は baseRate (τ = 1/baseRate ≈ 0.25 s)・速い時は fastRate
//   (τ ≈ 0.38 s) へ startSp..maxSp の 間で 直線的に 移す。
//   速い時に 追従が 遅いほど 「曲がりに  cameraが 取り残される」
//   感じが 強い — 0.2〜0.4 s の 遅れ帯を 守ったまま 速さで 濃くする。
//   rate は 常に変化が 連続なので 指数補間 (main.js) に そのまま 使える。
//   純関数 — node で 検査できる (tools/test-camera.mjs)。
export function yawLagRate(sp, baseRate, fastRate, startSp, maxSp) {
  const k = (sp - startSp) / Math.max(0.001, maxSp - startSp);
  const c = Math.max(0, Math.min(1, k));
  return baseRate + (fastRate - baseRate) * c;
}

// 回 196 (I62 3周目): 真の yaw 遅れ — 「古い 角度を 一定時間 保持して
//   から 回り 追いつく」ちいさな リングバッファ。
//   指数追従 (2周目) は 入力が 変わった 瞬間に 動き始める ので「ふんわり
//   した 遅れ」に しかなった。遅れバッファは 入力から delay 秒は まった
//   く 動かず、その 後 に 回す — 「カメラが 遅れて 曲がった」 ハキリ の 感じ。
//   タイムスタンプは 呼び出し側 (main.js) が 持つ 秒を 渡す。値は 隣り合う
//   2サンプルの 間を 線形補間。delay が バッファの 範囲を 超える時は
//   最古/最新の 値を 返す (作り値は しない)。
//   純論理 (THREE/DOM を 知らない) — node で 検証できる (tools/test-camera.mjs)。
export class YawDelay {
  constructor(cap = 120) {
    this.cap = Math.max(4, cap | 0);
    this.ts = new Float64Array(this.cap);
    this.vs = new Float64Array(this.cap);
    this.n = 0;    // 有効な 件数 (≤ cap)
    this.head = 0; // 次の 書き込み 索引
  }
  clear() { this.n = 0; this.head = 0; }
  push(t, v) {
    this.ts[this.head] = t;
    this.vs[this.head] = v;
    this.head = (this.head + 1) % this.cap;
    if (this.n < this.cap) this.n++;
  }
  // t - delay 時刻の 値 (線形補間)。空の バッファは 0。
  sample(t, delay) {
    if (this.n === 0) return 0;
    const target = t - (delay > 0 ? delay : 0);
    const newest = (this.head - 1 + this.cap) % this.cap;
    const oldest = (this.head - this.n + this.cap) % this.cap;
    if (target <= this.ts[oldest]) return this.vs[oldest];
    if (target >= this.ts[newest]) return this.vs[newest];
    for (let k = this.n - 1; k >= 1; k--) {
      const i1 = (this.head - k + this.cap) % this.cap;
      const i0 = (this.head - k - 1 + this.cap) % this.cap;
      if (this.ts[i0] <= target && target <= this.ts[i1]) {
        const span = this.ts[i1] - this.ts[i0];
        const u = span > 1e-9 ? (target - this.ts[i0]) / span : 0;
        return this.vs[i0] + (this.vs[i1] - this.vs[i0]) * u;
      }
    }
    return this.vs[newest];
  }
}

// 回 196 (I62 3周目): 速さに 合わせる 遅れ量 (秒)。
//   startSp 未満は slowSec・maxSp 以上は fastSec・間は 直線。
//   速いほど 遅れて 「速い時に cameraが 取り残される」 感じを 守ったまま
//   濃く する。両端は 0.2〜0.4 s の 帯の 内に 保つ (「曲がる時に
//   0.2〜0.4 秒 遅れて 回る」 の 契約 — 遅れの 始まりが 帯に 収まる)。
//   純関数 — node で 検査できる (tools/test-camera.mjs)。
export function yawDelaySec(sp, slowSec, fastSec, startSp, maxSp) {
  const k = (sp - startSp) / Math.max(0.001, maxSp - startSp);
  const c = Math.max(0, Math.min(1, k));
  return slowSec + (fastSec - slowSec) * c;
}

// 回 166 (I62 2周目): 遮り寄りの 平滑化 — 非対称な 指数接近。
//   隠れ始め (want < cur) は attackTau で 素早く 寄せる (τ≈0.10 s)
//   隠れ終わり (want > cur) は releaseTau で のんびり 戻す (τ≈0.45 s)
//   — 「柱の 陰を 通り抜けた 瞬間に ポンと 遠くへ 戻らない」呼吸。
//   値は [min(want,cur), max(want,cur)] の 内 (overshoot しない)。
//   dt ≤ 0 なら cur を 返す。純関数 — node で 検査できる。
export function approachFrac(cur, want, dt, attackTau, releaseTau) {
  if (!(dt > 0)) return cur;
  const tau = want < cur ? attackTau : releaseTau;
  if (!(tau > 0)) return want;
  const k = 1 - Math.exp(-dt / tau);
  return cur + (want - cur) * k;
}

// I19 2周目: はじかれた時の ゆれ の サンプル (純関数・決定的)。
// 白い ノイズ の 代わりに 何枚かの サイン波を 重ねて、なめらかに 震える。
// amp=0 なら [0,0,0]。|dx|,|dy| ≤ amp・|roll| ≤ 0.35*amp を 保証する。
// t: 秒・amp: 振幅 (呼び出し側が shakeT に 比例して 減衰させる)・
// seed: はじかれた ごとに 替える 乱数 (震れの 形を 毎回 変える)。
export function shakeSample(t, amp, seed = 0) {
  if (amp <= 0) return [0, 0, 0];
  const a = t * 47 + seed * 13.7;
  const dx = (Math.sin(a) * 0.6 + Math.sin(a * 2.31 + 1.7) * 0.4) * amp;
  const dy = (Math.sin(a * 1.13 + 2.9) * 0.6 + Math.sin(a * 2.71 + 0.6) * 0.4) * amp;
  const roll = Math.sin(a * 0.87 + 4.2) * amp * 0.35;
  return [dx, dy, roll];
}