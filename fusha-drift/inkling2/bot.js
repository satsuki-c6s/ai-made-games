// ボットの走りの計算 (純粋な関数・node でもテストできる)
// コースの中心の線をなぞるだけでなく、曲がりの内側を取る・前のカートを抜く・
// ぶつかったら立て直す。7 台の上手さ (skill) で少しずつ違う。
// 道具は場面に合わせて使う (後ろに置く物は追われている時・前へ投げる物は前にカートがいる時)。

// 曲がりの内側を取る: 先のコースの向きの変化から、内側の側を決める
// 返り値はコースの法線 (screen-right 方向) に沿った横のオフセット (m)
export function cornerOffset(samples, tangents, idx, lookahead = 16, maxOffset = 3.6, gain = 4.5) {
  const N = samples.length;
  const i0 = ((Math.round(idx) % N) + N) % N;
  const i1 = (i0 + lookahead) % N;
  const i2 = (i1 + 10) % N;
  const h1 = Math.atan2(tangents[i1].x, tangents[i1].z);
  const h2 = Math.atan2(tangents[i2].x, tangents[i2].z);
  let dHeading = h2 - h1;
  while (dHeading > Math.PI) dHeading -= 2 * Math.PI;
  while (dHeading < -Math.PI) dHeading += 2 * Math.PI;
  // 右へ曲がる (heading が減る) なら内側は screen-right (n 方向)
  const offset = -dHeading * gain;
  return Math.max(-maxOffset, Math.min(maxOffset, offset));
}

// 前のカートを探す: ボットの前方にいるカートのうち、一番近いもの (null ならなし)
export function findAhead(bot, racers, maxDist = 30, coneCos = 0.3) {
  const fx = Math.sin(bot.heading);
  const fz = Math.cos(bot.heading);
  let best = null;
  let bestDist = Infinity;
  for (const other of racers) {
    if (other === bot) continue;
    const dx = other.x - bot.x;
    const dz = other.z - bot.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist || dist < 0.001) continue;
    const dot = (dx * fx + dz * fz) / dist;
    if (dot < coneCos) continue; // 前方にいない
    if (dist < bestDist) {
      bestDist = dist;
      best = other;
    }
  }
  return best ? { cart: best, dist: bestDist } : null;
}

// 後ろのカートを探す: ボットの後方にいるカートのうち、一番近いもの (null ならなし)
export function findBehind(bot, racers, maxDist = 40, coneCos = -0.1) {
  const fx = Math.sin(bot.heading);
  const fz = Math.cos(bot.heading);
  let best = null;
  let bestDist = Infinity;
  for (const other of racers) {
    if (other === bot) continue;
    const dx = other.x - bot.x;
    const dz = other.z - bot.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist || dist < 0.001) continue;
    const dot = (dx * fx + dz * fz) / dist;
    if (dot > coneCos) continue; // 後ろにいない
    if (dist < bestDist) {
      bestDist = dist;
      best = other;
    }
  }
  return best ? { cart: best, dist: bestDist } : null;
}

// 抜ける側を決める: 前のカートの位置とボットの横の位置から、抜ける側を決める
// 返り値はコースの法線 (screen-right 方向) に沿った横のオフセット (m)
export function overtakeOffset(bot, ahead, samples, tangents, maxOffset = 4.2) {
  const N = samples.length;
  const idx = ((Math.round(bot.nearestIdx) % N) + N) % N;
  const p = samples[idx];
  const t = tangents[idx];
  const n = { x: -t.z, z: t.x }; // screen-right 方向
  const relBot = (bot.x - p.x) * n.x + (bot.z - p.z) * n.z;
  const relAhead = (ahead.cart.x - p.x) * n.x + (ahead.cart.z - p.z) * n.z;
  // 前のカートが screen-right 側にいる → screen-left に抜ける
  if (relAhead - relBot > 1.2) return -maxOffset;
  // 前のカートが screen-left 側にいる → screen-right に抜ける
  if (relAhead - relBot < -1.2) return maxOffset;
  // 真ん中にいる → 余裕のある側に抜ける
  if (relBot > 0) return -maxOffset; // ボットが screen-right 側 → screen-left に抜ける
  return maxOffset; // ボットが screen-left 側 → screen-right に抜ける
}

// 上手さに応じたパラメータ
// 上手いほど曲がりの内側を強く取り・抜きを早く始め・曲がりを正確にする
export function botParams(skill) {
  const s = Number(skill);
  const k = Number.isFinite(s) ? Math.min(1.5, Math.max(0.5, s)) : 1;
  return {
    cornerGain: 3.2 + 2.4 * k, // 曲がりの内側を取る強さ (0.75→5.0・1.35→6.4)
    overtakeDist: 16 + 14 * k, // 抜きを始める距離 (0.75→26.5・1.35→34.9)
    overtakeClose: 8 + 7 * k, // 抜きを強くする距離 (0.75→13.25・1.35→17.45)
    steerGain: 1.0 + 0.6 * k, // 曲がりの強さ (0.75→1.45・1.35→1.81)
    steerRate: 2.4 + 0.8 * k, // 曲がる速さの基本値 (0.75→3.0・1.35→3.48)
  };
}

// ボットの判断をまとめる: ターゲット点・曲がり・抜き・立て直しの状態
// 返す: { steer, overtaking, recovering, blocked, aheadDist, offset, target }
export function botDecision(bot, racers, samples, tangents, opts = {}) {
  const N = samples.length;
  const skill = opts.skill ?? (bot.spec?.skill ?? 1);
  const p = botParams(skill);
  const speed = Math.abs(bot.speed);
  const lookahead = Math.round(opts.lookahead ?? (11 + speed * 0.35));
  const i0 = ((Math.round(bot.nearestIdx) % N) + N) % N;
  const i1 = (i0 + lookahead) % N;
  const t = tangents[i0];
  const n = { x: -t.z, z: t.x };
  const corner = cornerOffset(samples, tangents, i0, lookahead, opts.maxOffset ?? 3.6, p.cornerGain);
  const ahead = findAhead(bot, racers, p.overtakeDist, opts.overtakeCone ?? 0.3);
  const recovering = (bot.recoverT ?? 0) > 0;
  let offset = corner;
  let overtaking = false;
  let blocked = false;
  if (ahead && !recovering && ahead.dist < p.overtakeClose) {
    offset = overtakeOffset(bot, ahead, samples, tangents, opts.maxOffset ?? 4.2);
    overtaking = true;
    // 前にカートがいて抜けない (同じレーン・近い) なら blocked
    const relAhead = (ahead.cart.x - samples[i0].x) * n.x + (ahead.cart.z - samples[i0].z) * n.z;
    const relBot = (bot.x - samples[i0].x) * n.x + (bot.z - samples[i0].z) * n.z;
    if (ahead.dist < 6.5 && Math.abs(relAhead - relBot) < 1.5) blocked = true;
  }
  // ターゲットは先の点の法線に沿ってオフセットする
  const t1 = tangents[i1];
  const n1 = { x: -t1.z, z: t1.x };
  const target = samples[i1];
  const tx = target.x + n1.x * offset;
  const tz = target.z + n1.z * offset;
  // 横のずれの補正: ボットがラインからずれている時はラインに向かって曲がる
  const relBot = (bot.x - samples[i0].x) * n.x + (bot.z - samples[i0].z) * n.z;
  const lateralError = offset - relBot;
  const desired = Math.atan2(tx - bot.x, tz - bot.z) - lateralError * 0.03;
  let diff = desired - bot.heading;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * p.steerGain));
  return {
    steer,
    overtaking,
    recovering,
    blocked,
    aheadDist: ahead ? ahead.dist : null,
    offset,
    target: { x: tx, z: tz },
  };
}

// 道具を場面に合わせて使うか
// 後ろに置く物 (つむじ風・干し草の壁) は追われている時・前へ投げる物 (綿毛の群れ) は前にカートがいる時。
// 帆・盾は追われている時 (追い付く・後ろからの道具を防ぐ)。突風の輪は近くにカートがいる時。
export function shouldUseItem(cart, racers, opts = {}) {
  const item = cart.item;
  if (!item) return false;
  const behind = findBehind(cart, racers, opts.behindDist ?? 40);
  const ahead = findAhead(cart, racers, opts.aheadDist ?? 30);
  switch (item) {
    case 'つむじ風の種': // 後ろに置く
    case '干し草の壁': // 後ろに置く
      return !!behind;
    case '綿毛の群れ': // 前へ投げる
      return !!ahead;
    case '追い風の帆': // 自分を速くする (追い付く)
      return !!behind;
    case '風見の盾': // 後ろからの道具を防ぐ
      return !!behind;
    case '突風の輪': // 近くのカートを押す
      return !!ahead || !!behind;
    default:
      return false;
  }
}
