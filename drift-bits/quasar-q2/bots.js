// bots.js - ボットの走り (I07・回 41 で 2 周目)
// コースの中心の線をなぞるだけでなく:
//  - 曲がりの内側を取る (レーシングライン): 予備の曲がりの「符号付き総量」で切り量を決める。
//    S 字では相殺して真ん中を走る。強い曲がりほど深く切り、曲がりの中はさらに apex へ寄せる。
//  - 前のカートを抜く: 抜ける側が空いている時だけ反対側へ。前ののが遅く空いていれば.commit。
//    詰まったらアクセルを離してついていく (接近しすぎたらブレーキも)。
//  - ぶつかったら立て直す: 道から外れたり向きが狂ったらコースの中心へ向けてアクセルを離す。
//    逆向きならブレーキで回す (kart.js の recovering と连動)。
//  - 上手さの差: 内側切り・抜け方・道具への反応・曲がりの速さ (corner) を 7 台で少しずつ変える。
//  - 道具を場面に合わせて使う (後ろに置く物は追われている時・前へ投げる物は前にカートがいる時)。
//    帆は直線roads で使う (曲がりで無駄にしない・3 秒以上持っていたら使う)。
//
// node のテスト (test/state-test.mjs) からそのまま読めるように、
// DOM を触らない純粋な関数だけにしてある。

// 7 台のボットの性格 (index: 1..7)
export function makePersona(index) {
  return {
    cut: 0.55 + (index % 7) * 0.075,         // 曲がりの内側を切り切る度合い 0.625..1.075
    bold: 0.55 + ((index * 3) % 7) * 0.075,  // 抜ける時の大胆さ 0.625..1.075
    react: 0.35 + ((index * 5) % 7) * 0.12,  // 道具を使うまでの反応 (s) 0.35..1.07
    corner: 0.85 + ((index * 2) % 7) * 0.05, // 曲がりの速さ: 手前でアクセルを離し易さ 0.85..1.15
  };
}

const ROAD_LAT_LIMIT = 3.1; // 道の端からこれ以上は行かない (半幅 4.5・カート幅 1.7)

// k の前 (minF..maxF) または後ろ (minF..maxF が負) にいる一番近い他のカートを探す。
// 横に広がりすぎない物だけ (sideMax 以内)。無ければ null。
export function nearestOther(karts, k, minF, maxF, sideMax = 3.0) {
  const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
  const rx = fz, rz = -fx; // 右方向
  let best = null, bestD = Infinity, bestSide = 0;
  for (const o of karts) {
    if (o === k || !o || o.finished) continue;
    const dx = o.pos.x - k.pos.x, dz = o.pos.z - k.pos.z;
    const fwd = dx * fx + dz * fz;
    if (fwd < minF || fwd > maxF) continue;
    const side = dx * rx + dz * rz;
    if (Math.abs(side) > sideMax) continue;
    if (Math.abs(fwd) < bestD) { bestD = Math.abs(fwd); best = o; bestSide = side; }
  }
  return best ? { kart: best, fwd: bestD, side: bestSide } : null;
}

// 指定した側 (sideSign: +1 = 右・-1 = 左) の通路 (-2m..maxF) にカートがいるか。
// 抜ける時に「反対側が空いているか」の確かめ (I07 2 周目)。
export function nearestOtherSide(karts, k, sideSign, minF, maxF, sideMax = 3.3) {
  const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
  const rx = fz, rz = -fx;
  for (const o of karts) {
    if (o === k || !o || o.finished) continue;
    const dx = o.pos.x - k.pos.x, dz = o.pos.z - k.pos.z;
    const fwd = dx * fx + dz * fz;
    if (fwd < minF || fwd > maxF) continue;
    const side = dx * rx + dz * rz;
    if (side * sideSign > 0 && Math.abs(side) < sideMax) return o;
  }
  return null;
}

// 通路 (minF..maxF) にいる他のカートの数 (突風の輪の「すぐ近くが複数」の確かめ用)。
export function countOthers(karts, k, minF, maxF, sideMax = 9) {
  const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
  const rx = fz, rz = -fx;
  let n = 0;
  for (const o of karts) {
    if (o === k || !o || o.finished) continue;
    const dx = o.pos.x - k.pos.x, dz = o.pos.z - k.pos.z;
    const fwd = dx * fx + dz * fz;
    if (fwd < minF || fwd > maxF) continue;
    const side = dx * rx + dz * rz;
    if (Math.abs(side) <= sideMax) n += 1;
  }
  return n;
}

// ---- レーシングライン (I07 2 周目) ----
// 予備の曲がり: 8..28m 先の符号付き曲がりの「総量」と最大 |曲がり|。
// 総量は「道がどっちに曲がるか + どれだけ」: 持続する曲がりでは大きくなり、
// S 字では相殺して 0 になる (→ 真ん中を走る)。旧版は「一番強い 1 点」を見ていたため、
// S 字でも片方に切り、曲がり抜ける時に切り先が跳ねた。
export function previewCurvature(k, course) {
  const speed = Math.max(0, Number.isFinite(k.speed) ? k.speed : 0);
  const w = Math.round(8 + Math.min(1, speed / 20) * 20); // 8..28m 先
  const idx = ((Math.round(k.s * course.N) % course.N) + course.N) % course.N;
  let sum = 0, maxAbs = 0;
  for (let j = 0; j <= w; j++) {
    const ck = course.curvatures[(idx + j) % course.N];
    sum += ck;
    const a = Math.abs(ck);
    if (a > maxAbs) maxAbs = a;
  }
  return { sum, maxAbs, idx };
}

const LINE_GAIN = 6;        // 符号付き総量 → 切り量 (m)
const LINE_MAX = 2.6;       // 最大切り量 (道の端 3.1 の内)
const LINE_MIN_SUM = 0.08;  // これ以下 (緩い曲がり) では切らない

// レーシングラインの目標横位置 (内側が正・smooth 前)。
// curvatures が正 = 左回り: 内側は左 = lateral 負 (normals は右向き)。
export function racingLineLat(k, course, p) {
  const { sum } = previewCurvature(k, course);
  if (Math.abs(sum) < LINE_MIN_SUM) return 0;
  let cut = Math.min(LINE_MAX, Math.abs(sum) * LINE_GAIN) * p.cut;
  // 曲がりの中 (今も強い曲がり): apex へもう少し寄せる
  const si = ((k.sampleIdx % course.N) + course.N) % course.N;
  if (Math.abs(course.curvatures[si]) > 0.012) cut *= 1.15;
  return -Math.sign(sum) * Math.min(cut, ROAD_LAT_LIMIT);
}

// ボット 1 台分の入力 (main.js のループから毎コマ呼ぶ)
export function botInput(k, dt, karts, course) {
  const p = k.persona || { cut: 0.8, bold: 0.8, react: 0.6, corner: 1.0 };
  const speed = k.speed;
  const look = 0.010 + Math.min(1, speed / 20) * 0.022;
  const targetS = k.s + look;
  const idx = ((Math.round(targetS * course.N) % course.N) + course.N) % course.N;
  const tp = course.pointAt(targetS);
  const si = ((k.sampleIdx % course.N) + course.N) % course.N;

  // ---- レーシングライン: 予備の曲がりの総量で内側を切る (S 字は真ん中) ----
  const targetLat = racingLineLat(k, course, p);
  // 線は滑らかに追う (切り替わった瞬間に跳ねない)
  k.lineLat += (targetLat - k.lineLat) * Math.min(1, dt * 2.2);

  // ---- 前のカートを抜く: 反対側が空いていればずらす。空いていなければついていく ----
  let lat = k.lineLat;
  let throttle = true;
  let brake = false;
  const front = nearestOther(karts, k, 0.5, 15);
  if (front) {
    const sideSign = front.side >= 0 ? 1 : -1; // 前のがこの側にいる
    const shift = 2.2 * p.bold;
    let cand = k.lineLat - sideSign * shift; // 反対側を好む
    // 反対側 (抜ける側) が空いているか: カートがいるなら動かず
    const opp = nearestOtherSide(karts, k, -sideSign, -2, 13);
    if (opp || Math.abs(cand) > ROAD_LAT_LIMIT) cand = k.lineLat;
    const closeness = Math.max(0, 1 - front.fwd / 15);
    // commit: 前のが遅く・抜ける側が空いている → 思い切って抜く
    const commit = !opp && front.fwd < 9 && speed > front.kart.speed * 1.05;
    lat = commit ? cand : k.lineLat + (cand - k.lineLat) * Math.min(1, closeness * 1.6);
    // 前に詰めすぎない: 近いしかもとの並びならアクセルを離し、もっと近かったらブレーキも
    if (front.fwd < 4.5 && Math.abs(front.side) < 1.6 && Math.abs(lat - k.lineLat) < 1.2) {
      throttle = false;
      if (front.fwd < 3.0 && speed > 5) brake = true;
    }
  }
  lat = Math.max(-ROAD_LAT_LIMIT, Math.min(ROAD_LAT_LIMIT, lat));

  // ---- 立て直し: 道から外れていればコースの中心へ向けてアクセルを離す ----
  const pNow = course.samples[si];
  const nNow = course.normals[si];
  const latNow = (k.pos.x - pNow.x) * nNow.x + (k.pos.z - pNow.z) * nNow.z;
  const offRoad = Math.abs(latNow) > ROAD_LAT_LIMIT + 0.6;
  const n = course.normals[idx];
  let aimX = tp.x + n.x * lat, aimZ = tp.z + n.z * lat;
  if (offRoad) {
    // 道から外れた: レーシングラインを追わずコースの中心へ向けて戻る。
    // 速い時だけアクセルを離す (外へ突っ走るのを防ぐ)。止まっている時は
    // アクセルを離すと道へ戻れなくなる (回 41 で発見: 速度 0 のまま固まった)。
    aimX = tp.x; aimZ = tp.z;
    if (speed > 7) throttle = false;
  }

  const desired = Math.atan2(aimX - k.pos.x, aimZ - k.pos.z);
  let diff = desired - k.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 3.2));

  // ---- 速さの管理: 激しい曲がりでは減速 (台ごとの corner の性格) ----
  const t0 = course.tangents[si];
  const t1 = course.tangents[(si + 12) % course.N];
  let ca = Math.atan2(t1.x, t1.z) - Math.atan2(t0.x, t0.z);
  while (ca > Math.PI) ca -= Math.PI * 2;
  while (ca < -Math.PI) ca += Math.PI * 2;
  // 激しい曲がり (12m で 0.18rad 以上変わる) では減速 (最大で約 0.26rad まで)
  if (Math.abs(ca) > 0.18 && speed > k.maxSpeed * 0.85 * (p.corner || 1)) throttle = false;

  // 向きが狂っている (ぶつかった・回された): 逆向きならブレーキで回す
  const trackH = Math.atan2(t0.x, t0.z);
  let hd = trackH - k.heading;
  while (hd > Math.PI) hd -= Math.PI * 2;
  while (hd < -Math.PI) hd += Math.PI * 2;
  if (Math.abs(hd) > 1.9 && speed > 4) { throttle = false; brake = true; }

  return { throttle, brake, steer, locked: false };
}

// ボットが道具を「今使うべきか」: 場面に合わせて選ぶ。
//  - 追い風の帆: 前の道が直線の時 (曲がりで無駄にしない・3 秒以上持っていたら使う)
//  - 綿毛の群れ: 前へ投げる物 → 前にカートがいる時
//  - つむじ風の種・干し草の壁: 後ろに置く物 → 追われている時
//  - 突風の輪: すぐ近くにカートが複数 (または 1 人がとても近い) 時
//  - 風見の盾: 後ろにカートがいる時 (後ろへ置く物は追われている時当てられる)
// 使う理由がなければ null (6 秒以上持っていたら main 側で無理に使う)
// course は任意 (帆の直線確かめ用・無ければ従来どおりすぐ使う)。
export function botItemDecision(k, karts, course = null) {
  const name = k.item;
  if (!name) return null;
  const front = nearestOther(karts, k, 0.5, 18);
  const behind = nearestOther(karts, k, -13, -0.5);
  const near = nearestOther(karts, k, -9, 9);
  if (name === '追い風の帆') {
    // 直線で使う: 曲がりの途中では加速が曲がり消しに使うのでもったいない
    if (course) {
      const { sum } = previewCurvature(k, course);
      if (Math.abs(sum) > 0.10 && (k.itemHoldT || 0) < 3) return null;
    }
    return name;
  }
  if (name === '綿毛の群れ') return front ? name : null;
  if (name === 'つむじ風の種' || name === '干し草の壁') return behind ? name : null;
  if (name === '突風の輪') {
    // 輪は近くの全員を押す: 2 人以上が近い時 (または 1 人がとても近い時)
    const cnt = countOthers(karts, k, -9, 9);
    return (cnt >= 2 || (near && near.fwd < 6)) ? name : null;
  }
  if (name === '風見の盾') return behind ? name : null;
  return null;
}

// ---- ゴム紐 (I29) ----
// 大きく離れたボットは少し速く・先頭のボットは少し遅く。
// ただしプレイヤーが上手く走れば 1 になれるので:
//  - プレイヤーから一定の範囲 (デッドゾーン) 以内では効かない (通常どおりの競り)。
//  - 上乗せの上限は「ボットの最高速がプレイヤーの最高速を超えない」ようにする。
//  - 最後の周はデッドゾーンを狭く・効き目を広げて、競り合いにする。
// 進みの差は m に直して考える (s は 0..1 の正規化値なので course.length を掛ける)。
function progOf(k) {
  return (k.started ? 1e6 : 0) + k.lap * 1e3 + k.s;
}
export function rubberBandMul(k, player, course, laps) {
  if (!k || k.isPlayer || !player || !course || player.finished) return 1;
  const len = course.length || 700;
  const gap = (progOf(k) - progOf(player)) * len; // + がボットが前にいる距離 (m)
  if (!Number.isFinite(gap)) return 1;
  const final = laps && k.lap >= laps;
  const dead = final ? 12 : 25;        // この範囲 (m) では効かない
  const span = final ? 80 : 130;       // デッドゾーンの外から最大効き目まで (m)
  const maxBoost = final ? 0.12 : 0.08;
  const maxSlow = final ? 0.10 : 0.08;
  if (gap > dead) return 1 - maxSlow * Math.min(1, (gap - dead) / span);
  if (gap < -dead) {
    const want = 1 + maxBoost * Math.min(1, (-gap - dead) / span);
    // 上限: ボットの最高速がプレイヤーの最高速を超えない (上手く走ればプレイヤーが勝てる)
    const cap = Math.max(1, (player.maxSpeed || 24) / (k.maxSpeed || 1));
    return Math.min(want, cap);
  }
  return 1;
}

// カート同士の軽い押し分け (ぶつかったら少しずつずれる・速度も少し落ちる)
const KART_RADIUS = 2.0;
// onCollide(a, b) があれば、重なって押し戻した時に呼ぶ (main がぶつかった粒を出す・I12)
export function kartCollisions(karts, onCollide = null) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= KART_RADIUS * KART_RADIUS || d2 < 1e-9) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d;
      const push = (KART_RADIUS - d) * 0.45;
      a.pos.x -= nx * push; a.pos.z -= nz * push;
      b.pos.x += nx * push; b.pos.z += nz * push;
      a.speed *= 0.985; b.speed *= 0.985;
      if (onCollide) onCollide(a, b);
    }
  }
}