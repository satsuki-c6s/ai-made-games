// physics.js — シンプルな AABB 衝突 (プレイヤーとボット共用)
// 回 16: 坂 (スロープ) を追加した。坂は collider ではなく、
//   面上の高さを footprint から計算する。
//   - 上から乗る: 面上に着地する (重力の着地と同じ)
//   - 緩い端から歩く: 段差の步き上 (STEP_HEIGHT) まで面で自動的に上がる
//   - 高い側面: 足元から STEP_HEIGHT より高い所は "壁" として通さない
// 回 58 (I16 2 周目): 三段の強化。遊びの形 (AABB・段差・重力 22) は不変。
//   1. サブステップ分割: 1 フレームの移動量を MAX_SUBSTEP_MOVE 以下に割る。
//      ダッシュ 14 m/s × dt 0.05 (clamp 上限) = 0.7 m で、肉厚 0.45 m の低い壁を
//      一直線に突き抜けていた (回 58 の node テストで再現確認 → 直した)。
//   2. 坂の着地維持 (ground stick): 坂を降りるとき、面上が足元から
//      SLOPE_STICK 以内なら面に貼り付けて onGround のままにする。
//      従来は 1 フレームだけ空中になり、足音が途切れて "坂を階段で降りている"
//      ように読まれた。
//   3. 坂の側面は "体の半径込み" で止める: 中心点だけでなく進行方向の先端
//      (中心 + radius) でも面上の高さを調べ、STEP_HEIGHT より高ければ止める。
//      従来は中心が坂に入るまで壁にならず、体が視覚的に坂の側面にめり込んだ。
import * as THREE from 'three';
// 回 80 (M16): マップごとの値 (half) は呼び出し側 (world.half) から受け取る。
// 特定のマップ (maps/harbor.js) を読まない = どのマップでも同じ物理。

const GRAVITY = 22;
// 回 93 (N04 / G26): 段差の決まりを RULES のとおりに —
//   高さ 0.5 m 以下の段は 歩くだけで上がれる / 0.5 m より高い段は 壁として止まる。
//   従来は 0.38 m だった (0.4〜0.5 m の段が 歩けない = 決まりに合わない)。
//   0.5 m の步き上は カメラの高さなめらかに追う (player.js の camY・N04)。
const STEP_HEIGHT = 0.5;
const EPS = 1e-3;
// 回 58: サブステップ 1 回の最大移動量 (m)。これより速く動く時はフレームを割る。
// 0.15 m なら肉厚 0.45 m の壁でも 3 サブステップで必ず捕まる。
const MAX_SUBSTEP_MOVE = 0.15;
// 1 フレームのサブステップ上限 (dt clamp 0.05 × 最速 14 m/s ≈ 0.7 m → 5 回で足りる。
// 余裕を見て 12。超える物は "割れすぎ" より "捕まえすぎ" の方が安全)
const MAX_SUBSTEPS = 12;
// 回 58: 坂の着地維持の量 (m)。坂を降りるときに面に貼り付けられる最大の高さ差。
// 回 93 (N04): 段差の步き上 (0.5) と同じ量に揃えた — "下りで体が浮かない"
// (G26) の基準を 坂と段の 両方で 同じ 0.5 m にする。
const SLOPE_STICK = 0.5;

// 坂の定義: { x0, x1, z0, z1, axis: 'z'|'x', y0, y1 }
//   axis 'z': 面の高さは z0 の y0 から z1 の y1 へ (x 方向が幅)
//   axis 'x': 面の高さは x0 の y0 から x1 の y1 へ (z 方向が幅)
// 面上の高さを返す (footmark の外なら 0)。複数の坂が重なるなら高い方。
export function slopeHeightAt(slopes, x, z){
  let h = 0;
  for (const s of slopes){
    // 回 93: footprint は min/max で (x0/x1・z0/z1 の大小関係に依存しない)。
    //   遺跡の坂は x0=15.5 > x1=11 (高い端が x が小さい側) なので、従来の
    //   `x < x0 || x > x1` 検査は全 x を弾き、坂が物理的に効かないだった
    //   (プレイヤー/ボットが坂面上を y=0 で歩いて基壇の側面にぶつかる)。
    //   t の計算 (x-x0)/(x1-x0) は大小関係に関わらず正しいのでそのまま使う。
    const xlo = Math.min(s.x0, s.x1), xhi = Math.max(s.x0, s.x1);
    const zlo = Math.min(s.z0, s.z1), zhi = Math.max(s.z0, s.z1);
    if (x < xlo || x > xhi || z < zlo || z > zhi) continue;
    const t = s.axis === 'z'
      ? (z - s.z0) / (s.z1 - s.z0)
      : (x - s.x0) / (s.x1 - s.x0);
    const sh = s.y0 + (s.y1 - s.y0) * t;
    if (sh > h) h = sh;
  }
  return h;
}

// 回 30 (M08): "遅い所" — 浅い水など、入ると遅くなる領域。
//   { x, z, r, factor } — 円の領域 (中心 + 半径 + 速度の掛率 0..1)。
//   重なる物は 一番小さい factor (一番遅い方) を 取る。
//   領域が 無いマップ (港・遺跡・現場) は 常に 1 = 遊びは 不変。
//   移動速度に 掛けるのが 仕事で、衝突 (collider) は 触らない —
//   浅い水は 入れる (通れる) ので collider を 持たない。
export function slowFactorAt(zones, x, z){
  if (!zones || !zones.length) return 1;
  let f = 1;
  for (const zn of zones){
    const dx = x - zn.x, dz = z - zn.z;
    if (dx * dx + dz * dz <= zn.r * zn.r && zn.factor < f) f = zn.factor;
  }
  return f;
}

export function makeEntity(x, z, radius = 0.4, height = 1.7){
  return {
    pos: new THREE.Vector3(x, 0, z),
    vel: new THREE.Vector3(),
    vy: 0,
    radius, height,
    onGround: true,
  };
}

function overlaps(e, b){
  return (
    e.pos.x + e.radius > b.min.x + EPS && e.pos.x - e.radius < b.max.x - EPS &&
    e.pos.y + e.height > b.min.y + EPS && e.pos.y < b.max.y - EPS &&
    e.pos.z + e.radius > b.min.z + EPS && e.pos.z - e.radius < b.max.z - EPS
  );
}

// 回 17 (N11): "今の 体 (pos + height) が colliderと 重なっているか"。
// しゃがみからの 立ちの guard に使う (player.js の update が 呼ぶ)。
export function overlapsAny(e, colliders){
  for (const b of colliders){
    if (overlaps(e, b)) return true;
  }
  return false;
}

function collidesAt(e, colliders, x, y, z){
  const px = e.pos.x, py = e.pos.y, pz = e.pos.z;
  e.pos.x = x; e.pos.y = y; e.pos.z = z;
  let hit = null;
  for (const b of colliders){
    if (overlaps(e, b)){ hit = b; break; }
  }
  e.pos.x = px; e.pos.y = py; e.pos.z = pz;
  return hit;
}

// 坂の "壁" 検査: 中心と進行方向の先端 (radius ぶん前) の両方で面上の高さを調べ、
// 足元から STEP_HEIGHT より高い所に面上があれば true (通さない)。
// 先端まで調べるので、中心が坂に入る "前に" 体がめり込まない (回 58)。
function slopeWallAt(e, slopes, axis){
  if (!slopes || !slopes.length) return false;
  const dx = axis === 'x' ? Math.sign(e._dx || 0) * e.radius : 0;
  const dz = axis === 'z' ? Math.sign(e._dz || 0) * e.radius : 0;
  const gCenter = slopeHeightAt(slopes, e.pos.x, e.pos.z);
  const gLead = (dx || dz) ? slopeHeightAt(slopes, e.pos.x + dx, e.pos.z + dz) : 0;
  const g = Math.max(gCenter, gLead);
  return g > 0 && g - e.pos.y > STEP_HEIGHT;
}

// 水平方向の軸ごとの解決 (段差の步き上支持つき)
function resolveAxis(e, colliders, slopes, axis){
  for (const b of colliders){
    if (!overlaps(e, b)) continue;
    // 段差の步き上: 箱の上面が足元から STEP_HEIGHT 以内 かつ 上に空間がある
    const rise = b.max.y - e.pos.y;
    if (rise > 0 && rise <= STEP_HEIGHT){
      const up = collidesAt(e, colliders, e.pos.x, b.max.y + 0.01, e.pos.z);
      if (!up){
        e.pos.y = b.max.y + 0.01;
        continue;
      }
    }
    // 步き上できない → 壁面にはじけて止まる。
    // 回 34 (I16 3 周目): "全部戻す" から "面に密着して止まる" にした。
    // 従来は移動ぶんの全量を戻すので、壁の MAX_SUBSTEP_MOVE (0.15 m) ぶん
    // 手前で止まって見えた。面の位置 (半径 + EPS 手前) にsnapすれば
    // "壁に接して止まる" 読みになる。snap 後も他の遮蔽物とめり込むなら
    // (角など) 従来どおり全量戻りにフォールバックする (安全側)。
    const d = axis === 'x' ? (e._dx || 0) : (e._dz || 0);
    let snapped = false;
    if (d !== 0){
      const cand = axis === 'x'
        ? (d > 0 ? b.min.x - e.radius - EPS : b.max.x + e.radius + EPS)
        : (d > 0 ? b.min.z - e.radius - EPS : b.max.z + e.radius + EPS);
      const hit = axis === 'x'
        ? collidesAt(e, colliders, cand, e.pos.y, e.pos.z)
        : collidesAt(e, colliders, e.pos.x, e.pos.y, cand);
      if (!hit){
        if (axis === 'x') e.pos.x = cand; else e.pos.z = cand;
        snapped = true;
      }
    }
    if (!snapped){
      if (axis === 'x') e.pos.x -= d;
      if (axis === 'z') e.pos.z -= d;
    }
    return;
  }
  // 坂の側面: 面上が足元から STEP_HEIGHT より高い所は壁として通さない。
  // (坂は collider ではないのでここで止める。步き上できる緩い差は通して、
  //  垂直パスの "坂面上への着地/步き上" で上がる)
  if (slopeWallAt(e, slopes, axis)){
    if (axis === 'x') e.pos.x -= (e._dx || 0);
    if (axis === 'z') e.pos.z -= (e._dz || 0);
  }
}

// 1 サブステップ分の移動 (水平 → 垂直 → 坂の面 → マップ端 clamp)
// half: マップの半分の一辺 (world.half)。端の clamp に使う (回 80 / M16)。
function moveStep(e, colliders, slopes, dt, half){
  // 水平 (軸ごとに分けてぶつかる)
  const dx = e.vel.x * dt;
  const dz = e.vel.z * dt;
  e._dx = dx; e._dz = dz;
  e.pos.x += dx;
  resolveAxis(e, colliders, slopes, 'x');
  e.pos.z += dz;
  resolveAxis(e, colliders, slopes, 'z');

  // 垂直
  const prevY = e.pos.y;
  const wasOnGround = e.onGround;
  e.vy -= GRAVITY * dt;
  e.pos.y += e.vy * dt;
  e.onGround = false;
  if (e.pos.y <= 0){
    e.pos.y = 0; e.vy = 0; e.onGround = true;
  }
  for (const b of colliders){
    if (!overlaps(e, b)) continue;
    if (e.vy <= 0 && prevY >= b.max.y - 0.05){
      // 上に着地
      e.pos.y = b.max.y; e.vy = 0; e.onGround = true;
    } else if (e.vy > 0 && prevY + e.height <= b.min.y + 0.05){
      // 天井に頭をぶつけた
      e.pos.y = b.min.y - e.height - EPS; e.vy = 0;
    }
  }
  // 坂の面: 面上に着地する / 歩いている間に面へと上がる (段差の步き上と同じ量まで)
  if (slopes && slopes.length){
    const g = slopeHeightAt(slopes, e.pos.x, e.pos.z);
    if (g > 0){
      if (e.pos.y <= g + 0.05 && e.vy <= 0){
        e.pos.y = g; e.vy = 0; e.onGround = true;
      } else if (wasOnGround && g > e.pos.y && g - e.pos.y <= STEP_HEIGHT){
        e.pos.y = g;
      } else if (wasOnGround && e.vy <= 0 && g < e.pos.y && e.pos.y - g <= SLOPE_STICK){
        // 回 58: 坂の降り面の着地維持。面に貼り付けて空中扱いにしない
        // (足音が途切れず、坂を "滑らかに降りている" 読みになる)
        e.pos.y = g; e.vy = 0; e.onGround = true;
      }
    }
  }

  // マップの端 clamp (half はマップのデータ。 harbor 固定ではない)
  const lim = half - e.radius - 0.1;
  e.pos.x = Math.max(-lim, Math.min(lim, e.pos.x));
  e.pos.z = Math.max(-lim, Math.min(lim, e.pos.z));
}

export function moveEntity(e, colliders, dt, slopes, half){
  // 回 80 (M16): half (マップの半分の一辺) は必須。無い時は "港の 35" で
  // 暗黙に clamp するより止める (違うマップで端が狂うより、配線のミスを早く見せる)。
  if (!Number.isFinite(half)) throw new Error('physics.js: moveEntity には half (マップの半分の一辺) が必要です');
  // 回 58: サブステップ分割。1 回の移動が MAX_SUBSTEP_MOVE を超えないように割る。
  // 水平・縦の両方を見る (落下が速い時は箱の上面を 1 フレームで通り抜けない)。
  const hspeed = Math.hypot(e.vel.x, e.vel.z);
  const maxMove = Math.max(hspeed * dt, Math.abs(e.vy) * dt);
  const n = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(maxMove / MAX_SUBSTEP_MOVE)));
  if (n === 1){
    moveStep(e, colliders, slopes, dt, half);
    return;
  }
  const sub = dt / n;
  for (let i = 0; i < n; i++) moveStep(e, colliders, slopes, sub, half);
}
