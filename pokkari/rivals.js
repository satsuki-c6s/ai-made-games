// rivals.js — 競う相手の穴 (回15)。純粋な論理だけ (node でテストできる)。
// 面 3 から 2〜3 個の相手の穴が現れる。落とせる物へ向かって同じ決まりで育ち、
// 大きい方 (半径 1.15 倍以上) が中心が重なった時 (dist <= 大きい方の半径) に小さい方を飲む。
// プレイヤーが飲まれたら負け (loseReason 'eaten')。相手は始めは小さく、逃げる余裕がある。
// 回73: 食べる判定も judge を通す (RULES「判定は 1 つの関数・プレイヤーにも
// 競う相手にも同じ関数」の式を 1 か所に。前は d <= r×0.6 を直書きしていた)。
// 回154 (5 周目): 立ち食い (SNATCH_RANGE/HOLD — 近い 落とせる物へ 寄る) と
// 追い付けの育つ量 (CATCHUP_RATIO/MULT — 面の後半でも 脅威で いられる)。
import { canFall, judge, GROWTH, HOLE_MAX } from './rules.js';

// 面ごとの相手の数 (RULES: 面 3 から 2〜3 個)
export const RIVAL_COUNT = { 3: 2, 4: 2, 5: 3 };
export function rivalCountForStage(stage) {
  return RIVAL_COUNT[stage] || 0;
}

// 飲む決まり: 半径が 1.15 倍より大きく、中心が重なった時 (RULES の式)
export const EAT_RATIO = 1.15;
export function canEat(rBig, rSmall, dist) {
  return rBig >= rSmall * EAT_RATIO && dist <= rBig;
}

// 脅威の輪の色 (回27): 自分より大きい相手は 'red'・小さい相手は 'green'。
// 同じ大きさの時は 'green' (まだ飲まれない = 危ない部類に入らない)。
export function threatRing(rivalR, playerR) {
  return rivalR > playerR ? 'red' : 'green';
}

// 今 飲めるか (回130・4 周目): 緑の輪は「自分より小さい」の 表示だが、
// 飲む 決まりは 1.15 倍以上 が 必要。プレイヤーが 相手の 1.15 倍以上 の
// 時だけ 緑の輪を 明るく する (見た目の 情報)。飲む 判定は canEat のまま
// (距離を 含む)。canEat(playerR, rivalR, 0) と 同じ 結果になる。
export function isEdible(playerR, rivalR) {
  return playerR >= rivalR * EAT_RATIO;
}

// 相手の始めの大きさと速さ。
// プレイヤーは 9 m/s・始め holeR 1.0 なので、相手はそれより小さく遅く置く
// (始めは逃げられる強さ — RULES)。
export const RIVAL_START_R = 0.85;
export const RIVAL_SPEED = 5.8;

// 速さのばらつき (回51・2 周目): 相手ごとに少し違う速さ so 一斉に動かないよう
// ばらつかせる。一番速い相手でも RIVAL_SPEED × 1.04 ≈ 6.0 < 9
// (逃げられる強さはそのまま)。
export const SPEED_JITTER = [0.94, 1.04, 0.99];
export function rivalSpeedFor(id) {
  const j = SPEED_JITTER[((id % SPEED_JITTER.length) + SPEED_JITTER.length) % SPEED_JITTER.length];
  return RIVAL_SPEED * j;
}

// 目標の引き (回51・2 周目): 大きさの大きい物ほど遠くからでも向かう。
// スコア = 距離 - size × TARGET_PULL で一番小さい物を選ぶ (決定的)。
// 1 周目は「一番近い物」だけだった → 「大きい物を狙う」に一段良くする。
export const TARGET_PULL = 3.0;

// 逃げ範囲 (回51・2 周目): プレイヤーが 1.15 倍以上 かつ この距離以内のとき、
// 相手は 遠ざかる (RULES の「逃げる余裕がある」を 動きとして実現)。
export const FLEE_RANGE = 11.0;

// 壁滑りの 決め線 (回85・3 周目): 町の端から この距離 以内で 逃げの向きが
// 外を 向いていたら 壁に 沿って 滑る (隅で 突っ立って 捕まらない)。
export const FLEE_LIM = 41.4;

// 追い (回119・4 周目): 自分が 1.15 倍以上 かつ プレイヤーが この距離 以内なら、
// 物ではなく プレイヤーを 追いかける (攻めの動き — 大きい方が小さい方を飲む)。
// HUNT_GIVEUP は ヒステリシスの 線: 追い始めてから この距離を 超えるまで
// 追い続ける (境目で 震えない)。プレイヤーが 大きくなったら 追いを やめて
// 逃げるに 切り替わる (stepRival の 逃げの 分支)。
// 相手は プレイヤーより 遅い (RIVAL_SPEED < 9) ので、逃げれば 必ず 離れられる
// (始めは逃げられる強さ — RULES)。THREAT_PULSE_DIST (12) と 同じ 距離。
export const HUNT_RANGE = 12.0;
export const HUNT_GIVEUP = 17.0;

// 立ち食い (回154・5 周目): 目標へ 向かって いる 間に 落とせる物が
// SNATCH_RANGE へ 入ったら 一番近い方へ 寄る (通り過ぎて 遠い 目標を 追いかけない)。
// ヒステリシス: 今の目標が SNATCH_HOLD以内なら 寄らない (境目で 震えない)。
// 別の 相手が 狙っている物 (claimed) は 奪わない。逃げ・追いの間には
// 寄らない (獲物は 物ではない / 食べ物ではない)。
export const SNATCH_RANGE = 3.0;
export const SNATCH_HOLD = 4.5;

// 追い付けの育つ量 (回154・5 周目): 相手は 回119 で 「最大 2.81 しか 育たず
// 面の後半に 脅威でなくなる」ことを 観察された。相手 <= プレイヤー ×
// CATCHUP_RATIO の時、育つ量が CATCHUP_MULT 倍になる (面の後半でも 脅威で
// いられる)。速さは 変わらない (RIVAL_SPEED < 9 なので 逃げれば 必ず 離れられる —
// 始めは逃げられる強さ — RULES)。飲むには 依然 1.15 倍以上 (canEat)。
// player を 渡さない時は 追い付けなし (後方互換 — 1〜4 周目の 育つ量と 同じ)。
export const CATCHUP_RATIO = 0.55;
export const CATCHUP_MULT = 1.6;

// 育つ量 (1 か所): 飲む瞬間の 大きさの比で 決める (食べる前 の r 使う)。
export function growthFor(rivalR, player) {
  if (player && rivalR <= player.r * CATCHUP_RATIO) return GROWTH * CATCHUP_MULT;
  return GROWTH;
}

// 出現位置 (プレイヤーの始めの位置 (0,16) から遠い所へ)
export const RIVAL_SPAWNS = [
  { x: -30, z: -26 },
  { x: 30, z: -26 },
  { x: 0, z: -34 },
];

export function makeRivals(stage) {
  const n = rivalCountForStage(stage);
  const rivals = [];
  for (let i = 0; i < n; i++) {
    rivals.push({
      id: i,
      x: RIVAL_SPAWNS[i].x,
      z: RIVAL_SPAWNS[i].z,
      r: RIVAL_START_R,
      alive: true,
      target: null,
      eatPulse: 1, // 飲む時の輪 (1 = 終わり)
      fleeing: false, // 今 逃げているか (見た目の手 がり に使う)
      chasing: false, // 追いの 状態 (回119・ヒステリシスの 記憶)
      hunting: false, // 今 追っているか (見た目の手 がり に使う)
      slideX: 0, // 壁滑りの 向き (回85・0 = 無し。向きの 決定を 1 フレーム 固定して 震えを 止める)
      slideZ: 0,
    });
  }
  return rivals;
}

// 目標の 一意性 (回85・3 周目): 別の 相手が 今 狙っている物を 返す (Set)。
// 相手どうしで 同じ物の 取り合いを しない (町に ばらけて 動く)。
// exceptId は 自分 (自分の 目標は 除外)。死んだ相手は 狙っていない。
export function claimedTargets(rivals, exceptId) {
  const set = new Set();
  for (const r of rivals) {
    if (!r.alive || r.id === exceptId) continue;
    if (r.target) set.add(r.target);
  }
  return set;
}

// 目標選び: 今の大きさで落とせる物 (canFall = プレイヤーと同じ judge) のうち
// 「距離 - size × TARGET_PULL」が最小の物 (大きい物ほど遠くから狙う — 回51)。
// 消えた物・落下中・沈み中の物は選ばない。
// claimed (回85・3 周目): 別の 相手が 狙っている物の Set。与えると  those を 避けて
// 選び直す (取り合い防止)。与えなければ 1 周目どおり (後方互換)。
export function pickTarget(rival, objects, claimed) {
  let best = null, bs = Infinity;
  for (const o of objects) {
    if (o.state !== 'idle' && o.state !== 'wobble') continue;
    if (claimed && claimed.has(o)) continue; // 回85: 別の 相手の 獲物を 奪わない
    if (!canFall(o.size, rival.r)) continue;
    const d = Math.hypot(o.x - rival.x, o.z - rival.z);
    const s = d - o.size * TARGET_PULL;
    if (s < bs) { bs = s; best = o; }
  }
  return best;
}

// 町の外に出ない (はみ出し防止)。逃げる経路でも同じ clamp を通す。
function clampRival(rival) {
  rival.x = Math.max(-42, Math.min(42, rival.x));
  rival.z = Math.max(-42, Math.min(42, rival.z));
}

// 1 フォーム: 目標へ向かって動く。届いたら (judge が 'fall' = dist <= r×0.6
// かつ size <= r×0.9 — プレイヤーと同じ判定) 物を飲んで育つ。
// 飲んだ物を返す (無ければ null)。育つ量はプレイヤーと同じ GROWTH・上限 HOLE_MAX
// (回154: プレイヤーより かなり小さい時は growthFor が CATCHUP_MULT 倍)。
// 立ち食い (回154): 今の目標が SNATCH_HOLD より遠く、SNATCH_RANGE 以内に
//   落とせる物がいたら 一番近い方へ 寄る (claimed は 奪わない)。
// player ({ x, z, r }) を渡すと 逃げる (回51・2 周目):
//   プレイヤーが 1.15 倍以上 の大きさ で FLEE_RANGE 以内 なら、遠ざかる (食べない)。
//   player を渡さない時は 1 周目どおり (目標へ向かうだけ) — 後方互換。
// claimed (回85・3 周目): 別の 相手が 狙っている物の Set (claimedTargets)。
// 壁滑り (回85・3 周目): 逃げの向きが 町の端を 向いていて FLEE_LIM 以内なら、
//   壁に 沿って 滑る 向きを 1 回 決めて 保つ (隅で 突っ立って 捕まらない・
//   震えない)。滑りの向きが 町の外へ 出たら 決め直して 反転する。
//   町中を 逃げている時 (端を 向いていない) は 従来どおり 一直線。
export function stepRival(rival, objects, dt, player, claimed) {
  if (!rival.alive) return null;
  const speed = rivalSpeedFor(rival.id);
  // 追う (回119・4 周目): 自分が 1.15 倍以上 かつ 近い とき、物ではなく
  // プレイヤーを 追いかける。逃げ (相手が 1.15 倍以上) と 同時に 成り立たない
  // (大きさが 逆なので)。追っている時は 物を 狙わず 食べない。
  // ヒステリシス: HUNT_RANGE 以内で 追い始める / HUNT_GIVEUP を 超えるか
  // 食べられない-sized に なったら やめる (境目で 震えない)。
  rival.hunting = false;
  if (player) {
    const hx = player.x - rival.x, hz = player.z - rival.z;
    const hd = Math.hypot(hx, hz);
    const canEatPlayer = rival.r >= player.r * EAT_RATIO;
    if (canEatPlayer && hd <= HUNT_RANGE) rival.chasing = true;
    else if (!canEatPlayer || hd > HUNT_GIVEUP) rival.chasing = false;
    if (rival.chasing) {
      rival.hunting = true;
      rival.target = null; // 追っている時は 物を 狙わない
      if (hd > 0.001) {
        const step = speed * dt;
        rival.x += (hx / hd) * step;
        rival.z += (hz / hd) * step;
        clampRival(rival);
      }
      return null; // 追っている時は 物を食べない (プレイヤーが 獲物)
    }
  } else {
    rival.chasing = false;
  }
  // 逃げる (回51): 食べられる かつ 近い ときだけ。遠かったら 普通に食べる。
  rival.fleeing = false;
  if (player) {
    const fx0 = rival.x - player.x, fz0 = rival.z - player.z;
    const fd = Math.hypot(fx0, fz0);
    if (fd > 0.001 && fd <= FLEE_RANGE && player.r >= rival.r * EAT_RATIO) {
      rival.fleeing = true;
      rival.target = null; // 逃げ終わったら 改めて 選び直す
      let fx = fx0 / fd, fz = fz0 / fd;
      const outX = (fx > 0.001 && rival.x >= FLEE_LIM) || (fx < -0.001 && rival.x <= -FLEE_LIM);
      const outZ = (fz > 0.001 && rival.z >= FLEE_LIM) || (fz < -0.001 && rival.z <= -FLEE_LIM);
      if (!outX && !outZ) {
        rival.slideX = 0; rival.slideZ = 0; // 端を 向いていない → 一直線 (滑りを 解除)
      } else {
        const step = speed * dt;
        // 滑りの向きが 町の外へ 出るなら 決め直す (隅で 反転する)
        if (rival.slideX || rival.slideZ) {
          const nx = rival.x + rival.slideX * step, nz = rival.z + rival.slideZ * step;
          if (nx < -42 || nx > 42 || nz < -42 || nz > 42) { rival.slideX = 0; rival.slideZ = 0; }
        }
        if (!rival.slideX && !rival.slideZ) {
          if (outX && outZ) {
            // 隅: 町の中へ 向く 壁沿いの 方へ (大きい方の 座標の 壁に 沿う)
            if (Math.abs(rival.x) >= Math.abs(rival.z)) rival.slideZ = rival.z >= 0 ? -1 : 1;
            else rival.slideX = rival.x >= 0 ? -1 : 1;
          } else if (outX) {
            // x の壁: z に 沿って (逃げの z 成分の 向き・無ければ 町の中へ)
            rival.slideZ = Math.abs(fz) > 0.001 ? (fz > 0 ? 1 : -1) : (rival.z >= 0 ? -1 : 1);
          } else {
            // z の壁: x に 沿って
            rival.slideX = Math.abs(fx) > 0.001 ? (fx > 0 ? 1 : -1) : (rival.x >= 0 ? -1 : 1);
          }
        }
        fx = rival.slideX; fz = rival.slideZ;
      }
      rival.x += fx * speed * dt;
      rival.z += fz * speed * dt;
      clampRival(rival);
      return null;
    }
  }
  let t = rival.target;
  const tOk = !!t && (t.state === 'idle' || t.state === 'wobble') && canFall(t.size, rival.r);
  if (!tOk) {
    t = pickTarget(rival, objects, claimed);
    if (!t) t = pickTarget(rival, objects, null); // 回85: 全部 狙われていたら 素の選びに もどる (止まらない)
    rival.target = t;
  } else if (Math.hypot(t.x - rival.x, t.z - rival.z) > SNATCH_HOLD) {
    // 立ち食い (回154・5 周目): 今の目標が 遠い 時だけ、範囲内の 一番近い
    // 落とせる物へ 寄る。claimed (別の 相手の 獲物) は 奪わない。
    let best = null, bd = SNATCH_RANGE;
    for (const o of objects) {
      if (o.state !== 'idle' && o.state !== 'wobble') continue;
      if (claimed && claimed.has(o)) continue;
      if (!canFall(o.size, rival.r)) continue;
      const d = Math.hypot(o.x - rival.x, o.z - rival.z);
      if (d < bd) { bd = d; best = o; }
    }
    if (best) { t = best; rival.target = t; }
  }
  if (!t) return null;
  const dx = t.x - rival.x, dz = t.z - rival.z;
  const d = Math.hypot(dx, dz);
  // 回73: 食べるときも judge を通す。目標選びの canFall が size <= r×0.9 を
  // 保証しているので結果は従来と同一 (d <= r×0.6 と同じ) が、式は 1 か所だけ。
  if (judge(t.size, rival.r, d) === 'fall') {
    // 回154: 追い付けの育つ量 (growthFor — 比で 決まる。HOLE_MAX の上限は そのまま)
    rival.r = Math.min(rival.r + t.size * growthFor(rival.r, player), HOLE_MAX);
    rival.eatPulse = 0;
    return t;
  }
  const step = Math.min(speed * dt, d);
  if (d > 0) {
    rival.x += (dx / d) * step;
    rival.z += (dz / d) * step;
  }
  clampRival(rival);
  return null;
}

// 飲む判定 (1 フォーム分)。
// 大きい方が 1.15 倍以上 かつ 小さい方の中心が大きい方の穴の中 (dist <= rBig) なら飲む。
// 返り値: { playerEaten: bool, rivalEaten: [rival,...] (相手が相手に饮まれた物) }
// playerEaten = true ならプレイヤーが飲まれた (負け)。
// プレイヤー側も同じ式で相手のを飲める (大きい方が小さい方を飲む — 対称)。
export function checkEats(rivals, player) {
  const out = { playerEaten: false, rivalEaten: [] };
  const alive = rivals.filter((r) => r.alive);
  // 相手どうし
  for (const a of alive) {
    for (const b of alive) {
      if (a === b || !a.alive || !b.alive) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (canEat(a.r, b.r, d)) { b.alive = false; out.rivalEaten.push(b); }
    }
  }
  // 相手とプレイヤー
  for (const r of alive) {
    if (!r.alive) continue;
    const d = Math.hypot(r.x - player.x, r.z - player.z);
    if (canEat(r.r, player.r, d)) out.playerEaten = true;
    else if (canEat(player.r, r.r, d)) { r.alive = false; out.rivalEaten.push(r); }
  }
  return out;
}