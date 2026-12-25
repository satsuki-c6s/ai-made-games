// bot.js — ボットの頭 (回 8)
// 走法: コースの中心ではなく「レーシングライン」を追う。
//   - 曲がりの内側を取る (曲率から内側へ切り込む。上手いほど深く取る)
//   - 前のカートを判断して抜ける (空いている側へ回す)
//   - ぶつかったり回されたりしたら立て直す (道の中心へ戻してゆっくり加速)
//   - 道具を場面に合わせて使う (後ろに置く物 = 追われている時 / 前へ投げる物 = 前にカートがいる時)
// 物理 (physics.js) とは独立しているので、node でそのままテストできる。
import * as THREE from 'three';
import { wrapAngle, MAX_SPEED } from './physics.js';

// 道の端からこれ以上はみ出さないようにする (道の半幅 4.5 からカート幅と余裕を引く)
export const MAX_LAT = 3.4;

// 符号付き曲率 (rad/m)。+ = 左カーブ (heading が増える方向)。
// tangents から 5 タップでなめらかにしたものを返す。
export function computeCurvature(tangents, N, segLen) {
  const raw = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t1 = tangents[i], t2 = tangents[(i + 1) % N];
    raw[i] = wrapAngle(Math.atan2(t2.x, t2.z) - Math.atan2(t1.x, t1.z)) / segLen;
  }
  const curv = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    curv[i] = (
      raw[(i - 2 + N * 2) % N] + raw[(i - 1 + N) % N] + raw[i] +
      raw[(i + 1) % N] + raw[(i + 2) % N]
    ) / 5;
  }
  return curv;
}

// options: { karts, samples, tangents, curv, segLen, N, HALF_WIDTH, items, onBump }
// items = items.js のシステム (useItem を呼ぶ)。onBump(a, b, hard) = ぶつかった時 (粒用)。
export function createBotAI({ karts, samples, tangents, curv, segLen, N, HALF_WIDTH, items, onBump }) {
  // 道の中心から kart までの符号付き横距離 (side = (-t.z, t.x) が右方向)
  function signedLat(k) {
    const p = samples[k.idx], t = tangents[k.idx];
    return (k.pos.x - p.x) * (-t.z) + (k.pos.z - p.z) * t.x;
  }

  // --- 前のカートを探して、抜ける側を決める ---
  function updateOvertake(k, dt) {
    if (k.overtakeT > 0) k.overtakeT -= dt;
    const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
    const myLat = signedLat(k);
    let best = null, bestD = Infinity;
    for (const o of karts) {
      if (o === k) continue;
      const dx = o.pos.x - k.pos.x, dz = o.pos.z - k.pos.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > 16 || d < 0.01) continue;
      const fwd = dx * fx + dz * fz; // 進行方向での距離
      if (fwd < 1.5 || fwd > d + 3) continue; // 前のカートでない
      const oLat = signedLat(o);
      if (Math.abs(oLat - myLat) > 2.4) continue; // すでにずれて抜けている
      if (d < bestD) { bestD = d; best = { oLat }; }
    }
    if (best) {
      // 空き多い側へ (同じくらいなら自分の好みの側)
      const roomRight = MAX_LAT - best.oLat;
      const roomLeft = best.oLat + MAX_LAT;
      let sideSign;
      if (Math.abs(roomRight - roomLeft) < 0.4) sideSign = k.prefSide;
      else sideSign = roomRight > roomLeft ? 1 : -1;
      k.overtakeLat = THREE.MathUtils.clamp(best.oLat + sideSign * 2.8, -MAX_LAT, MAX_LAT);
      k.overtakeT = 1.6; // 抜けきるまで少し保持する
    }
  }

  // --- 走法 (レーシングライン + 抜け + 立て直し) ---
  function botInput(k, time) {
    const speed = Math.abs(k.speed);
    const lat = signedLat(k);

    // 先见窓で一番きつい曲がりを探す (内側を取る量と速さの両方に使う)
    const look = 10 + speed * 0.6;
    let maxC = 0;
    for (let d = 3; d <= look + 16; d += 3) {
      const c = curv[(k.idx + Math.round(d / segLen)) % N];
      if (Math.abs(c) > Math.abs(maxC)) maxC = c;
    }
    const absC = Math.abs(maxC);
    const cSign = Math.sign(maxC);

    // 目標の横位置: 自分のレーン → 曲がりの内側へ → (抜け/立て直しが上書き)
    let targetLat = k.laneOffset;
    if (absC > 0.004) {
      // 内側 = 左カーブなら左 (-side 方向)。上手いボットほど深く切り込む。
      // 曲がりがきつくなるほどレーンの希望を弱める (内側に逆らわせない)
      const cut = Math.min(3.0, absC * 130) * k.lineSkill;
      const blend = Math.min(1, (absC - 0.004) / 0.01);
      targetLat = targetLat * (1 - blend) - cSign * cut * blend;
    }
    if (k.overtakeT > 0) targetLat = k.overtakeLat;
    const recovering = k.spinTime > 0 || k.bumpT > 0 || Math.abs(lat) > HALF_WIDTH;
    if (recovering) targetLat = 0; // 立て直し: 道の中心へ戻る
    targetLat = THREE.MathUtils.clamp(targetLat, -MAX_LAT, MAX_LAT);

    // 目標の点へ向かって曲がる
    const ti = (k.idx + Math.round(look / segLen)) % N;
    const tp = samples[ti], tt = tangents[ti];
    const tx = tp.x + (-tt.z) * targetLat;
    const tz = tp.z + tt.x * targetLat;
    const desired = Math.atan2(tx - k.pos.x, tz - k.pos.z);
    const diff = wrapAngle(desired - k.heading);
    const wander = Math.sin(time * 0.7 + k.wanderPhase) * k.wanderAmp;
    let steer = THREE.MathUtils.clamp(diff * 2.2 + wander, -1, 1);
    if (k.spinTime > 0) steer = 0; // 回されている間は操縦できない
    else if (recovering) steer *= 0.7;

    // 次の曲がりでの目標速さ (従来どおり 28 m 窓の差角 + 内側を取る分だけ少し速めてよい)
    const t1 = tangents[k.idx];
    const t2 = tangents[(k.idx + Math.round(28 / segLen)) % N];
    const curveAngle = Math.abs(wrapAngle(Math.atan2(t2.x, t2.z) - Math.atan2(t1.x, t2.z)));
    const target = MAX_SPEED * k.skill * (1 - Math.min(0.5, curveAngle * (1.2 - k.lineSkill * 0.25)));

    let throttle = k.speed < target ? 1 : 0;
    if (k.spinTime > 0) throttle = 0;
    else if (recovering) throttle = k.speed < 7 ? 0.6 : 0; // 戻しながらゆっくり
    const brake = k.speed > target + 5 ? 1 : 0;

    // 上手いボットはきつい曲がりでドリフトする (差角が大きくて速い時だけ)
    const drift = absC > 0.012 && speed > 14 && Math.abs(diff) > 0.3 && k.lineSkill > 0.75;

    return { throttle, brake, steer, drift };
  }

  // --- 道具の場面による使い分け ---
  function botItemThink(k, dt) {
    if (!k.item) return;
    k.itemHold += dt;
    k.itemThink -= dt;
    if (k.itemThink > 0) return;
    k.itemThink = k.thinkGap; // 上手いほど頻繁に考え直す
    if (k.itemHold > k.maxHold) { items.useItem(k); return; } // 溜め込みすぎ防止

    const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
    const myLat = signedLat(k);
    let behindD = Infinity, behindWithItem = false;
    let aheadD = Infinity, aheadLatDiff = Infinity;
    for (const o of karts) {
      if (o === k) continue;
      const dx = o.pos.x - k.pos.x, dz = o.pos.z - k.pos.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > 20 || d < 0.01) continue;
      const fwd = dx * fx + dz * fz;
      if (fwd < 0) {
        // 後ろのカート
        if (-fwd < behindD && d < 10) {
          behindD = -fwd;
          behindWithItem = !!o.item;
        }
      } else if (fwd < d + 3) {
        // 前のカート
        if (fwd < aheadD) {
          aheadD = fwd;
          aheadLatDiff = Math.abs(signedLat(o) - myLat);
        }
      }
    }
    const chased = behindD < 8.5; // 追われているか
    const targetAhead = aheadD < 16 && aheadLatDiff < 3.2; // 前のカートが的か
    // 直近 40 m が直線か (帆は直線で使う)
    let straight = true;
    for (let d = 6; d <= 40; d += 6) {
      if (Math.abs(curv[(k.idx + Math.round(d / segLen)) % N]) > 0.008) { straight = false; break; }
    }

    let use = false;
    switch (k.item) {
      case 'tornado': // 後ろに置く物: 追われている時
      case 'hay':
        use = chased;
        break;
      case 'fluff': // 前へ投げる物: 前にカートがいる時
        use = targetAhead;
        break;
      case 'gust': // 周りの物: 差し込まれた時 (後ろも前も近い)
        use = (chased && behindD < 6) || (behindD < 9 && aheadD < 9);
        break;
      case 'shield': // 守る物: 後ろに道具を持ったカートがいる時
        use = behindWithItem && behindD < 10;
        break;
      case 'sail': // 速くなる物: 直線か、後ろに寄られずに追う時
        use = straight || targetAhead;
        break;
    }
    if (use) items.useItem(k);
  }

  // --- カート同士のやわらかな接触 (ぶつかったら少しはねて揺れる) ---
  function collideKarts() {
    const R = 2.1;
    for (let i = 0; i < karts.length; i++) {
      for (let j = i + 1; j < karts.length; j++) {
        const a = karts[i], b = karts[j];
        if (a.fallT > 0 || b.fallT > 0) continue; // 落ちているカートは接触しない
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= R * R || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const push = (R - d) / 2;
        const nx = dx / d, nz = dz / d;
        a.pos.x -= nx * push; a.pos.z -= nz * push;
        b.pos.x += nx * push; b.pos.z += nz * push;
        const hard = Math.abs(a.speed - b.speed) > 3; // 速さの差が大きい時だけ「ぶつかった」
        a.speed *= 0.985; b.speed *= 0.985;
        if (hard) {
          a.bumpT = b.bumpT = 0.6; // 立て直し (AI) と揺れ (見た目) の合図
          if (onBump) onBump(a, b);
        }
      }
    }
  }

  return { signedLat, updateOvertake, botInput, botItemThink, collideKarts };
}
