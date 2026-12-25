// 道具の当たり判定 (第 20 回): main.js から切り出した純粋な計算。
// three も DOM も触らない (cart の pos は {x,y,z} を持つ何らかのオブジェクトでよい・
// pushVel はフィールドへの直接代入で書くので THREE.Vector3 でも動く)。
// node でテストできるようにするのが切り出しのねらい (動きと当たりは自分で書く、RULES)。
//
// 道具 4 種の当たり (第 7 回の動き + 第 20 回の盾の直し):
//   つむじ風の種 — 触れたカートは 1 回転して遅くなる (1 座に 1 回まで)。
//   綿毛の群れ   — 当てた本人は除く。当たったら 2 秒間ゆっくり (回転はしない)。
//   干し草の壁   — ぶつかると遅くなる (束は潰れて消える)。置いた本人は除く。
//                  盾が残っていればはね返す: 束は潰えるが カートは遅くならない (第 20 回)。
//   突風の輪     — 帯にかかったカートは横へ押される (1 回まで)。置いた本人は除く。
//   風見の盾     — 上のどれにも 1 回はね返す (盾は消える・紙色の粒で知らせる)。
//
// hooks (main.js から渡す):
//   hitFx(x, y, z, c, n) — 当たった/はね返した時の粒 (spawnHitFx)
//   playerHit()          — プレイヤーが当たった/はね返した時の音 (audio.hit)
//   HIT_C, SHIO_C, DUST_C — 紙色・汐・砂陽の線形色 [r, g, b]

// 道具を使えるか (第 20 回): itemsUsed を正しく数えるための番人。
// 持っていない・HUD の枠で回っている間・ゴール済み は使わない (使わない = 数えない)。
// E のキーの繰り返し (オートリピート) でも、使われた瞬間に item が null になるので
// 1 押等于 1 回に収まる (useItem が item を消すため)。
export function canUseItem(r, rouletteT, finished) {
  return !!r.item && rouletteT <= 0 && !finished;
}

export function itemCollisions(racers, fx, hooks) {
  const { hitFx, playerHit, HIT_C, SHIO_C, DUST_C } = hooks;

  // 盾ではじき返す: 盾は消えて 1 回だけ。はね返した場所へ紙色の粒を散らす (feedback)。
  function shieldBlocks(r) {
    if (r.shieldT <= 0) return false;
    r.shieldT = 0;
    hitFx(r.pos.x, r.pos.y, r.pos.z, HIT_C, 5);
    if (r.isPlayer) playerHit();
    return true;
  }

  // 道具に当たった: 盾が残っていれば 1 回はね返す。なければ 1 回転して遅くなる
  function hitRacer(r, c) {
    if (shieldBlocks(r)) return;
    if (r.isPlayer) playerHit(); // 当たる音 (第 19 回)
    hitFx(r.pos.x, r.pos.y, r.pos.z, c || HIT_C, 8); // 道具に当たった時の粒 (第 14 回)
    r.spinT = 1.0;
    if (r.isPlayer) r.speed *= 0.35;
    else { r.slowT = 1.6; r.recoverT = 1.2; } // よろめいてから直す (第 8 回)
  }

  // つむじ風: 触れたカートは 1 回転 (1 座に 1 回まで)
  for (const w of fx.whirls) {
    for (const r of racers) {
      if (w.hit.has(r)) continue;
      const dx = r.pos.x - w.x, dz = r.pos.z - w.z;
      if (dx * dx + dz * dz < 2.0) { w.hit.add(r); hitRacer(r, SHIO_C); }
    }
  }
  // 綿毛: 当てた本人は除く。当たったらゆっくり (回転はしない)
  for (const f of fx.fluffs) {
    for (const r of racers) {
      if (r === f.owner || f.hit.has(r)) continue;
      const dx = r.pos.x - f.x, dz = r.pos.z - f.z;
      if (dx * dx + dz * dz < 4.8) {
        f.hit.add(r);
        if (shieldBlocks(r)) continue;
        r.slowT = 2;
        if (r.isPlayer) playerHit(); // 当たる音 (第 19 回)
        hitFx(r.pos.x, r.pos.y, r.pos.z, HIT_C, 6); // 綿毛がかった時の粒 (第 14 回)
      }
    }
  }
  // 干し草: ぶつかると遅くなる (束は潰れて消える)。置いた本人は除く。
  // 第 20 回: 盾が残っていればはね返す — 束は潰えても カートは遅くならない。
  for (const b of fx.bales) {
    if (!b.alive) continue;
    for (const r of racers) {
      if (r === b.owner) continue;
      const dx = r.pos.x - b.x, dz = r.pos.z - b.z;
      if (dx * dx + dz * dz < 2.2) {
        b.alive = false;
        if (r.shieldT > 0) {
          r.shieldT = 0; // はね返した (盾は消える)。粒と音は下記でまとめて出す
          if (r.isPlayer) playerHit();
        } else if (r.isPlayer) {
          r.speed *= 0.45; playerHit(); // 当たる音 (第 19 回)
        } else {
          r.slowT = 1.2;
        }
        hitFx(b.x, b.y, b.z, DUST_C, 10); // 干し草が潰れた時の粒 (第 14 回)
        break;
      }
    }
  }
  // 突風の輪: 輪の帯にかかったカートは横へ押される (1 回まで)
  for (const g of fx.rings) {
    for (const r of racers) {
      if (r === g.owner || g.hit.has(r)) continue;
      const dx = r.pos.x - g.x, dz = r.pos.z - g.z;
      const d = Math.hypot(dx, dz);
      if (d < g.radius && d > g.radius - 2.5 && d > 0.01) {
        g.hit.add(r);
        if (shieldBlocks(r)) continue;
        const nx = dx / d, nz = dz / d;
        if (r.isPlayer) {
          r.pushVel.x = nx * 9; r.pushVel.y = 0; r.pushVel.z = nz * 9;
          playerHit(); // 当たる音 (第 19 回)
        } else {
          r.pushLat += (nx * r.latX + nz * r.latZ) * 3.2;
          r.recoverT = Math.max(r.recoverT, 0.8);
        }
        hitFx(r.pos.x, r.pos.y, r.pos.z, SHIO_C, 5); // 風の輪にかかった時の粒 (第 14 回)
      }
    }
  }
}
