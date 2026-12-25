// ぶつかり (第 23 回 / I21): カートどうし・柵・岩の当たり。
// three も DOM も触らない純粋な計算 (js/itemcollide.js と同じ流儀)。
// cart は pos {x,y,z} を持つ何らかのオブジェクトでよく、粒・音・揺れは hooks で渡す。
// node でテストできるようにするのが切り出しのねらい (動きと当たりは自分で書く、RULES)。
//
// 決まり (I21): 押し合う・はねる・少し遅くなる。壁に刺さって止まらない。
// 押される量は速さの差 (接近速度) で変わる — 速い方が強く押す。
//
// hooks (main.js から渡す):
//   kartCollisions: hitFx(x,y,z,c,n)・kartHit(strength)・HIT_C・SUN_C
//   fenceCollide:   fenceHit(x,y,z,strength)
//   rockCollide:    rockHit(x,y,z,strength)

export const KART_MIN_D = 2.3;   // カートどうしのめり込み判定距離 (第 8 回と同じ 2.3 m)
export const KART_R = 1.0;       // カートの岩あたり半径 (岩とのめり込み判定に使う)
export const FENCE_LAT = 18.0;   // 柵の当たり線 (柵は横 18.5 m・身幅ぶんの余白 0.5)

const FENCE_REST = 0.35;  // 柵ではね返りの強さ (外向き速度の一部を逆へ)
const ROCK_REST = 0.45;   // 岩ではね返りの強さ
const MIN_SLIDE = 1.5;    // 壁や岩で速さがこれより下がらない (刺さって止まらない)

// カートの進行方向の速度 (プレイヤーは滑りの向き moveHeading・ボットは向きの heading)
function velOf(r) {
  const h = r.isPlayer ? r.moveHeading : r.heading;
  return { x: Math.sin(h) * r.speed, z: Math.cos(h) * r.speed };
}

// ---- カートどうし (8 台すべて・プレイヤーを含む) ----
// 近すぎたら: 位置を押し分ける (刺さらない)・速い方が強く押す (接近速度に比例)・
// 少し遅くなる・押されたボットはよろめく (recoverT)。粒と音は collCd で連射防止。
export function kartCollisions(racers, hooks) {
  const { hitFx, kartHit, HIT_C, SUN_C } = hooks;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > KART_MIN_D * KART_MIN_D || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d; // a → b の向き
      const overlap = KART_MIN_D - d;

      // 接近速度 (正 = 近づいている)。速さの差が押し量に加わる
      const va = velOf(a), vb = velOf(b);
      const closing = (va.x - vb.x) * nx + (va.z - vb.z) * nz;
      const pushExtra = Math.min(4.5, Math.max(0, closing) * 0.16);
      const push = overlap * 0.55 + pushExtra;

      // プレイヤー側: 位置の押し戻し + pushVel (既存の横押しの仕組み・3/秒で減衰)
      for (const [r, o, sgn] of [[a, b, -1], [b, a, 1]]) {
        if (!r.isPlayer) continue;
        r.pos.x += nx * sgn * overlap * 0.5;
        r.pos.z += nz * sgn * overlap * 0.5;
        const imp = Math.min(3.5, push * 0.45);
        r.pushVel.x += nx * sgn * imp;
        r.pushVel.z += nz * sgn * imp;
        // 少し遅くなる (接近が速いほど少し强く)
        r.speed *= 1 - Math.min(0.12, 0.006 * Math.abs(closing));
      }
      // ボット側: 横ズレへ押し込む (第 8 回そのまま) + 接近に応じて少し強める
      for (const [r, sgn] of [[a, -1], [b, 1]]) {
        if (r.isPlayer) continue;
        r.pushLat += sgn * (nx * r.latX + nz * r.latZ) * push;
        r.speed *= 0.985 - Math.min(0.06, 0.004 * Math.max(0, sgn * closing));
        r.recoverT = Math.max(r.recoverT, 0.45); // よろめいてから直す
      }

      // ぶつかった時の粒 (第 14 回): めり込みが十分大きい時だけ・collCd で連射防止
      if (overlap > 0.12) {
        const mx = (a.pos.x + b.pos.x) / 2, mz = (a.pos.z + b.pos.z) / 2;
        const my = (a.pos.y + b.pos.y) / 2;
        let fired = false;
        for (const r of [a, b]) {
          if (r.collCd <= 0) {
            r.collCd = 0.5;
            fired = true;
            hitFx(mx, my, mz, Math.random() < 0.5 ? HIT_C : SUN_C, 4);
          }
        }
        // プレイヤーが絡んだ時だけ 音と揺れ (8 台分の接触音を全部鳴らすと混むため)
        if (fired && (a.isPlayer || b.isPlayer)) {
          kartHit(Math.min(1, 0.3 + Math.abs(closing) / 20));
        }
      }
    }
  }
}

// ---- 柵 (プレイヤーのみ。ボットはコース上 ±4.7 m を外れないため触れない) ----
// sp/nm は一番近い標本と その横きめ。横ズレが FENCE_LAT を超えたら:
// 位置を線へ押し戻す・外向きの速度成分をはね返す (接線成分は保つ → 沿って滑れる)・
// 少し遅くなるが 刺さって止まらない (速さの下限 MIN_SLIDE)。
export function fenceCollide(p, sp, nm, hooks) {
  const lat = (p.pos.x - sp.x) * nm.x + (p.pos.z - sp.z) * nm.z;
  if (Math.abs(lat) <= FENCE_LAT) return false;
  const s = lat > 0 ? 1 : -1;
  const ox = nm.x * s, oz = nm.z * s; // 外向きの向き
  // 位置の押し戻し (刺さらない)
  const over = Math.abs(lat) - FENCE_LAT;
  p.pos.x -= ox * over;
  p.pos.z -= oz * over;
  // 速度の分解: 外向き成分をはね返して少し戻す・接線成分は保つ (壁に沿って滑れる)
  const v = velOf(p);
  const vn = v.x * ox + v.z * oz;
  if (vn > 0) {
    const tx = v.x - ox * vn, tz = v.z - oz * vn;
    const rx = tx * 0.94 - ox * vn * FENCE_REST;
    const rz = tz * 0.94 - oz * vn * FENCE_REST;
    p.moveHeading = Math.atan2(rx, rz);
    p.speed = Math.max(MIN_SLIDE, Math.hypot(rx, rz) * 0.9); // 少し遅くなる・止まらない
  }
  // 粒・音・揺れ (強めに当たった時だけ・0.5 秒の間隔)
  if (vn > 2 && (p.fenceCd || 0) <= 0) {
    p.fenceCd = 0.5;
    hooks.fenceHit(p.pos.x, p.pos.y, p.pos.z, Math.min(1, vn / 20));
  }
  return true;
}

// ---- 岩 (プレイヤーのみ。岩は土手の上 横 9.5〜15 m に置き、ボットの線 ±4.7 m の外) ----
// rocks: [{ x, z, r }]。めり込んだら: 表面へ押し出す・外向き速度をはね返す・
// 接線成分は保つ・少し遅くなるが 刺さって止まらない。
export function rockCollide(p, rocks, hooks) {
  let hit = false;
  for (const rock of rocks) {
    const dx = p.pos.x - rock.x, dz = p.pos.z - rock.z;
    const minD = rock.r + KART_R;
    const d2 = dx * dx + dz * dz;
    if (d2 >= minD * minD) continue;
    let d = Math.sqrt(d2), nx, nz;
    if (d < 1e-4) { nx = 1; nz = 0; d = 0; } else { nx = dx / d; nz = dz / d; }
    // 表面へ押し出す (刺さらない)
    p.pos.x = rock.x + nx * minD;
    p.pos.z = rock.z + nz * minD;
    // 速度の分解: n は岩からカートへ。岩へ向かっている = vn < 0 → はね返す
    const v = velOf(p);
    const vn = v.x * nx + v.z * nz;
    if (vn < 0) {
      const tx = v.x - nx * vn, tz = v.z - nz * vn;
      const rx = tx * 0.92 + nx * (-vn) * ROCK_REST;
      const rz = tz * 0.92 + nz * (-vn) * ROCK_REST;
      p.moveHeading = Math.atan2(rx, rz);
      p.speed = Math.max(MIN_SLIDE, Math.hypot(rx, rz) * 0.85); // 少し遅くなる・止まらない
    }
    // 粒・音・揺れ (強めに当たった時だけ・0.5 秒の間隔)
    if (-vn > 2 && (p.rockCd || 0) <= 0) {
      p.rockCd = 0.5;
      hooks.rockHit(p.pos.x, p.pos.y, p.pos.z, Math.min(1, -vn / 20));
    }
    hit = true;
  }
  return hit;
}
