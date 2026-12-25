// collisions.js - 当たりの計算 (I21): カートどうし・柵・岩
//
// 純粋関数だけにしてある (DOM を触らない・node のテストからそのまま読める)。
//
// ねらい (I21): ぶつかりで 押し合う・はねる・少し遅くなる。壁に刺さって止まらない。
// 速さの差で押される量を変える。
//
// 3 種の当たり:
//  - カートどうし (kartCollisions): 速さが速いほど o を多く押す (インパルス)。
//    はね返り (反発係数 0.45) + 強いほど少し遅くなる。位置は押し離して刺さらない。
//  - 柵 (fenceCollisions): 道の縁の外側 (横 6.8m・門のまわりは隙間) の低い木の柵。
//    ゆっくり外へ出ようとしたカートは 道へはね返される (少し遅くなる・刺さらない)。
//    速いカート (外へ向ける速さ > 9 m/s) は 柵を突き抜ける (少し遅くなる・落ちられる)。
//  - 岩 (rockCollisions): 道の縁と柵の間の草の上の石 (course.rocks)。
//    円同士の当たり。はね返って少し遅くなる。刺さらない (位置は押し離す)。
//    速すぎる時は突き抜ける (柵と同じ 9 m/s)。

// カートどうしの接触距離 (中心どうし)
export const KART_R = 2.0;
// カートの半幅 (柵・岩との接触に使う)
export const KART_HALF = 0.8;
// カートどうしの反発係数 (はね返りの強さ)
export const KART_E = 0.45;
// 柵の横位置 (world.js の柵と同じ)
export const FENCE_LAT = 6.8;
// これより速く外へ向かったら 柵・岩を突き抜ける (m/s)
export const BREAK_VN = 9;
// 柵の反発係数
export const FENCE_E = 0.55;
// 岩の反発係数
export const ROCK_E = 0.5;

// ベクトル速度をカートに適用する: speed は大きさ・moveHeading は向き・
// heading は halfway に追わせる (ぶつかりの後は 曲がりに戻れる)。
export function setVelocity(k, vx, vz) {
  const sp = Math.hypot(vx, vz);
  k.speed = sp;
  if (sp < 1e-6) return;
  const mh = Math.atan2(vx, vz);
  k.moveHeading = mh;
  let dh = mh - k.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  k.heading += dh * 0.4;
}

// カートの速度ベクトル (moveHeading の向き × speed)
function velOf(k) {
  return [Math.sin(k.moveHeading) * k.speed, Math.cos(k.moveHeading) * k.speed];
}

// ---- カートどうし ----
// 速さが速いほど o を多く押す (インパルス・速さの差で押される量が変わる)。
// はね返り + 少し遅くなる。位置は押し離して 刺さって止まらない。
// onCollide(a, b) があれば、重なった時に呼ぶ (main が 粒・音・カメラの揺れを出す)。
export function kartCollisions(karts, onCollide = null) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      if (!a || !b || a.falling || b.falling) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= KART_R * KART_R || d2 < 1e-9) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d;
      // 1) 位置を押し離す (刺さって止まらない・等分)
      const pen = (KART_R - d) * 0.5;
      a.pos.x -= nx * pen; a.pos.z -= nz * pen;
      b.pos.x += nx * pen; b.pos.z += nz * pen;
      // 2) インパルス: 速い o ほど 遅い o を多く押す (速さの差 → 押される量)
      const [vax, vaz] = velOf(a);
      const [vbx, vbz] = velOf(b);
      const relN = (vbx - vax) * nx + (vbz - vaz) * nz; // 負 = 近づいている
      if (relN < 0) {
        const m = -(1 + KART_E) * relN * 0.5;
        setVelocity(a, vax - m * nx, vaz - m * nz);
        setVelocity(b, vbx + m * nx, vbz + m * nz);
        // 3) 少し遅くなる: 強いほど多く (上限つき)
        const loss = Math.min(0.2, -relN * 0.008);
        a.speed *= 1 - loss;
        b.speed *= 1 - loss * 0.7;
      } else {
        // 重なっているが離れている時 (道具で押された等): 軽い摩擦だけ
        a.speed *= 0.99;
        b.speed *= 0.99;
      }
      if (onCollide) onCollide(a, b);
    }
  }
}

// ---- 柵 ----
// course.fence = { lat, i0, i1 } (横 lat m・サンプル index i0..i1 に柵がある・門のまわりは隙間)。
// onFence(k, kind, impact): kind は 'bounce' | 'break'・impact は 当たった時の外へ向ける速さ (m/s)。
export function fenceCollisions(karts, course, onFence = null) {
  const f = course && course.fence;
  if (!f) return;
  for (const k of karts) {
    if (!k || k.falling || k.finished) continue;
    const idx = k.sampleIdx;
    if (idx < f.i0 || idx > f.i1) continue; // 門のまわり (柵の隙間)
    const p = course.samples[idx], n = course.normals[idx];
    const rx = k.pos.x - p.x, rz = k.pos.z - p.z;
    const lat = rx * n.x + rz * n.z;
    const side = lat >= 0 ? 1 : -1;
    const nx = n.x * side, nz = n.z * side; // 外き向きの法線
    const [vx, vz] = velOf(k);
    const vn = vx * nx + vz * nz; // 正 = 外へ向かっている
    if (vn <= 0) continue; // 内へ向かっている: 柵は 素通り
    if (lat >= FENCE_LAT) {
      // もう柵の外: 速Enough なら 突き抜けて 落ちられる (それ以外は 外へ出て 落ちる)
      if (vn > BREAK_VN) {
        k.speed *= 0.9;
        if (onFence) onFence(k, 'break', vn);
      }
      continue;
    }
    if (Math.abs(lat) + KART_HALF < FENCE_LAT) continue; // まだ柵に届いていない
    if (vn > BREAK_VN) {
      // 突き抜け: 少し遅くなって 通り抜ける (落ちられる)
      k.speed *= 0.85;
      if (onFence) onFence(k, 'break', vn);
    } else {
      // はね返り: 外へ向ける成分を 反転・接線成分は 摩擦で保つ・柵の線まで 押し戻す
      const tx = vx - vn * nx, tz = vz - vn * nz;
      const nvx = tx * 0.92 - vn * FENCE_E * nx;
      const nvz = tz * 0.92 - vn * FENCE_E * nz;
      const targetLat = FENCE_LAT - KART_HALF;
      k.pos.x = p.x + n.x * side * targetLat;
      k.pos.z = p.z + n.z * side * targetLat;
      setVelocity(k, nvx, nvz);
      k.speed *= 0.92; // 少し遅くなる
      if (onFence) onFence(k, 'bounce', vn);
    }
  }
}

// ---- 岩 ----
// course.rocks = [{ x, z, r }] (道の縁と柵の間の草の上・world.js が置く)。
// 円同士の当たり。はね返って少し遅くなる。刺さらない (位置は押し離す)。
// onRock(k, impact): impact は 当たった時の速さ (m/s)。
export function rockCollisions(karts, course, onRock = null) {
  const rocks = course && course.rocks;
  if (!rocks || !rocks.length) return;
  for (const k of karts) {
    if (!k || k.falling) continue;
    for (const rock of rocks) {
      const dx = k.pos.x - rock.x, dz = k.pos.z - rock.z;
      const rr = rock.r + KART_HALF;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr || d2 < 1e-9) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d; // 岩からカートへ
      // 位置を押し離す (刺さって止まらない)
      const pen = rr - d;
      k.pos.x += nx * pen;
      k.pos.z += nz * pen;
      const [vx, vz] = velOf(k);
      const vn = vx * nx + vz * nz; // 正 = 岩から離れている
      if (vn < 0 && -vn > BREAK_VN) {
        // 速すぎる: 突き抜ける (少し遅くなる)
        k.speed *= 0.8;
        if (onRock) onRock(k, -vn);
      } else if (vn < 0) {
        // はね返り: 岩へ向ける成分を 反転・接線成分は 摩擦で保つ
        const tx = vx - vn * nx, tz = vz - vn * nz;
        const nvx = tx * 0.9 - vn * ROCK_E * nx;
        const nvz = tz * 0.9 - vn * ROCK_E * nz;
        setVelocity(k, nvx, nvz);
        k.speed *= 0.88; // 少し遅くなる
        if (onRock) onRock(k, -vn);
      } else {
        k.speed *= 0.99;
      }
    }
  }
}