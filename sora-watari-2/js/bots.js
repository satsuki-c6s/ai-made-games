// ソラワタリ — ボットの頭 (I37 2周目: main.js から 役割ごとに 切り出した)。
// I16: 障害物の動きを見て、ジャンプや待ちをする。
//   ボットは 反応の遅れ (react) 秒ごとに 障害物を 感知し直し、そのスナップショットで 動く。
//   感知の 間も 前の 判断で 動く (反応の遅いボットは 腰が重い)。
//   道順 (waypoint) と 穴とびは 幾何なので 毎回 生判断。
//
// 走り手 (runners) と コース (course) は ラウンドごとに 変わり得るので、
// 外から getter で もらう (makeBotAI(getRunners, getCourse, hooks))。
// hooks.fx — 押し合いの 埃 (I27 2周目・見た目の 手応えだけ)。
// 論理は 切り出し前の main.js と 1 字も 変えない (動きは 変えない — I37)。
// 番人: tools/test-split.mjs (切り出しの 配線と 素の 振る舞い)。
//
// 回 154 (I27 3周目): ボットの 追い抜き — 3つの 強化。
//   1. 追い越しの 閾値が 上手さで 広がる (skill が高いほど 動いている
//      前の 走り手も 横に 寄って 抜ける・低いほど 列に 残る)。
//   2. 詰まり探し — 進みたいのに 動けない (群れの 圧力など) が 続いて
//      いる時、横の 寄せを 強めて 人の 少ない側へ 回り込む (searching)。
//   3. 動く床・落ちる床の タイミング — 着地床が ずれた 動く床 / 落ちそう
//      な タイルの 時、「待つか 急ぐか」を 上手さに合わせて 決める
//      (gapWaitChance・上手いボットは 整列を 予測する)。
//
// 回 185 (I50 3周目): 追い抜きを 一段 良く — 上の 3つの 続き。
//   1. 感知の 窓が 上手さで 広がる (bestD 1.8 → 1.8+1.1×skill・
//      探しでは +0.6) — 上手いほど 早い 段階で 横に 寄りは 始める。
//   2. 追い越しの 保持 (_slipHoldT 0.55 s) — 前の人が 一瞬 コーンから
//      外れても 同じ側へ 半分の 寄せを 続ける (往復せず 抜き切る)。
//   3. 詰まり探しの 2段 — 探し明けに また 詰まったら level を 上げて
//      (探し 1.1 → 1.7 s・寄せ 1.02 → 1.15)。快走 (速さ 75% 超) で
//      level は リセット。
//   4. 動く床の 待ちの 中に 横ずらし — 上手い (skill ≥ 0.55) ボットは
//      縁で 立ち尽くさず 着地床の 今の 範囲へ 横に 歩み寄る (45% の
//      クロール・自分の 床の 内側に 限る)。落ちる床の 待ちと 縁の
//      待ちは 従来どおり 完全停止。
//   番人: tools/test-overtake.mjs (回 185 節 — 静的 + 振る舞い)。

export const RUNNER_SEP = 0.78;    // 走り手 2 人の 最小距離 (体の半径 ~0.39)
export const RUNNER_TOUCH = 1.05;  // I27 2周目: 群れの 接触と 数える 半径

// 回 201 (I67): 跳躍の 空中時間 — 2×JUMP_V/G = 2×9/22 ≈ 0.82 s (simcore /
//   main.js と 同じ 手応え)。水平距離 = speed × JUMP_AIR_T。落ちる床の
//   着地狙い (離陸点の 計算) に 使う。
const JUMP_AIR_T = 0.82;

// 回 201 (I67): 穴の 着地床 探し — 縁の 向こう (landZ = g.z - 4.2) で
//   一番近い タイル/動く床。従来の 待ちロジックの 探索と 同じ条件
//   (高さ一致は baseTopY — 回 171 の 教訓: falls/gone の タイルも 読む)。
//   待ち (縁で 待つ) と ジャンプの 着地狙い (回 201) の 両方が 使う。
function gapLanding(course, pos, g) {
  const landZ = g.z - 4.2;
  let land = null, bestZ1 = -Infinity;
  for (const p of course.platforms) {
    if (!(p.tile || p.move)) continue;
    if (!(landZ > p.z0 - 1.5 && landZ < p.z1 + 1.5)) continue;
    const py = p.tile ? p.baseTopY : p.topY;
    if (Math.abs(py - pos.y) > 1.6) continue;
    if (p.tile && !(pos.x > p.x0 - 0.5 && pos.x < p.x1 + 0.5)) continue;
    if (p.move && !(pos.x > p.x0 - 2.5 && pos.x < p.x1 + 2.5)) continue;
    if (p.z1 > bestZ1) { bestZ1 = p.z1; land = p; }
  }
  return land;
}

// I66 3周目 (回 200): 泉柱の サイクル定数 (上昇の u) を course.js から 読む。
//   bots.js は 纯粋な 論理のまま — course.js は node でも 読める (THREE は
//   test-drawcalls 等が 既に 解決している)。
import { PILLAR_RISE_U } from './course.js';

// ---- I39: ボットの 個性 (性格タイプ)
// 走り手 1 人ごとに ラウンドごとの 性格を 1 つ 配る。性格は「走りの 形」を
// 変える: 障害物の 手前で 待つ量 (patience/stopBias)、穴とびの 失敗 (missChance)、
// 棒を 跳び切る 成功率 (barJump)、群れを 抜ける 積極さ (slipAggr)、速さ。
// 顔ぶれは ラウンドごとに 変わる (assignPersonalities が ラウンドごとに
// 均等の デッキを 配り直す) — ラウンド 2 の  mix は ラウンド 1と 違う。
// 純粋な 論理 (THREE/DOM を 知らない)。番人: tools/test-persona.mjs。

export const PERSONALITIES = ['steady', 'rusher', 'waiter', 'clumsy', 'slipstream'];

// 調整量。意味:
//   speedMul/reactMul/jumpLeadMul — 基本参数の 乗数 (上手さの 値を 作る)
//   stopBias — 棒の 手前で「腰が重くなる」確率の 乗数 (感知の ロールに 掛かる)
//   patience — 障害物の 前で 何秒まで 待つか (超えると 無理に 突き進む)
//   missAdd/barJumpAdd — 穴とびの 失敗率 / 棒とびの 成功率への 加算
//   slipAggr — 抜き去りの 積極さ (前の人の 速度閾値と 横の 寄せ量の 乗数)
//   recoverMul — 回 102 (I16 3周目): 棒に 払われた後の よろめきの 長さの 乗数。
//     上手い型は すぐ 立ち直り、腰が重い型は 長く よろめる (上手さの 差を
//     棒の  encounter の あとも 見えるように)。
export const PERSONA_MODS = {
  steady:     { speedMul: 1.00, reactMul: 1.00, stopBias: 1.00, patience: 1.20, missAdd: 0,     barJumpAdd: 0,     jumpLeadMul: 1.00, slipAggr: 1.00, recoverMul: 0.8 },
  rusher:     { speedMul: 1.07, reactMul: 0.85, stopBias: 0.45, patience: 0.35, missAdd: 0.05,  barJumpAdd: -0.08, jumpLeadMul: 0.85, slipAggr: 1.15, recoverMul: 0.6 },
  waiter:     { speedMul: 0.93, reactMul: 1.10, stopBias: 1.40, patience: 2.60, missAdd: -0.04, barJumpAdd: 0.05,  jumpLeadMul: 1.05, slipAggr: 0.85, recoverMul: 1.0 },
  // 回 191 (I57 3周目): よく落ちる型を 名前に 合わせる — missAdd 0.12→0.18・
  //   barJumpAdd -0.15→-0.20 (はさみ込み 0.30..0.97 は そのまま)。
  //   加えて 動く床の 予測 (willAlign) を 読まない (下の botThink) —
  //   「よく落ちる」が 結果にも 現れる 形に する (番人 test-bottiers の
  //   個性ごとの 失敗表が 検査する)。
  clumsy:     { speedMul: 1.00, reactMul: 1.00, stopBias: 0.90, patience: 0.80, missAdd: 0.18,  barJumpAdd: -0.20, jumpLeadMul: 1.00, slipAggr: 1.00, recoverMul: 1.3 },
  slipstream: { speedMul: 1.02, reactMul: 1.00, stopBias: 1.00, patience: 1.00, missAdd: 0,     barJumpAdd: 0,     jumpLeadMul: 1.00, slipAggr: 1.40, recoverMul: 0.8 },
};

// ---- I43: ボットの 強さの 組分け (速い 6 / 中 11 / 遅い 6)
// 前は skill が 疑似乱数 (0.35 + ((i*37)%100)/100*0.62) で 散らばって いて、
// 「速い組・中堅・遅い組」の 区切りが なかった。ここから 3 つの 組ではっきり 分ける:
//   fast 6 体 — skill 0.80..0.97 (speed 6.90..7.24)
//   mid  11 体 — skill 0.635..0.695 (speed 6.57..6.69)
//   slow 6 体 — skill 0.35..0.53 (speed 6.00..6.36)
// speed = 5.3 + skill*2.0 (main.js と 同じ 式)。遅い組の 下限 6.0 は 下げない:
// コース 0 の 3.7 m の 穴は 跳躍距離 ~4.7 m (speed ≥ ~5.9) が 必要で、
// それより 遅い と 組全体が 穴で ループ する (回 117 の sim 実測:
// 5.5 m/s 均一で 0/23 完走・落下 279〜333)。速く しても 7.24 が 上限
// (プレイヤー 8.0 を 大きく 上回ら せない ため・回 176 で プレイヤーは 8.0)。
// 回 177 (I43 3周目): 組の 間隔を 均等に した — 前は mid の 下限 (6.42)
// と slow の 上限 (6.36) が 0.06 m/s しか 離れて おらず、中堅と 遅い組の
// 区切りが ほぼ 無かった。mid を 0.60..0.6625 に 上げると:
//   slow→mid の 間隔 0.06 → 0.14 m/s・mid→fast の 間隔 0.27 → 0.275 m/s。
// fast の 上限 0.97 は 無変更 (リーダー 60 s 窓の 下端に 余裕を 残す —
// bottiers seed 120 で min 64.5 s)。番人 test-bottiers は 組の 完走時間
// の 順序 (fast < mid < slow の 中央値) も 検査する (回 177)。
// 回 207 (I43 4周目): 間隔を fully 均等に した — 3周目の 結果は
//   slow→mid 0.14 / mid→fast 0.275 で 均等に なっていなかった
//   (目標は 「ほぼ 均等」 だった)。mid を 0.635..0.695 (speed
//   6.57..6.69) に 上げると 両方の 間隔が 0.21 m/s で 等しく なり、
//   最小の 区切り (0.14) が 50% 上がる。機能窓 (6.0..7.24) の
//   中での 取り合い なので fast/slow は 無変更 — mid が 速くなる
//   だけ (回 177 の 気づき: mid が 速いと 遅い組の 完走率が 上がる —
//   障害物の 前で 列になって 道を 塞ぐ時間が 減る)。番人
//   test-bottiers の mid skill 帯も 0.63..0.70 に 更新 (回 207)。
// id は 交互に 割く (fast: 1,5,9,13,17,21 / slow: 3,7,11,15,19,23 /
// mid: 残り) — グリッド (8 列) に 組が 混ざって 入り、前の 列に 速い組だけ
// 固まる ことを 防ぐ。
// 純粋な 論理 (THREE/DOM を 知らない)。番人: tools/test-bottiers.mjs
// (20 ラウンドの 早回し) と tools/test-persona.mjs。
export const TIER_COUNTS = { fast: 6, mid: 11, slow: 6 };

export function makeBotRoster() {
  const out = [];
  for (let id = 1; id <= 23; id++) {
    let tier, skill;
    if (id % 4 === 1) { tier = 'fast'; skill = 0.80 + ((id - 1) / 4) * 0.034; }
    else if (id % 4 === 3) { tier = 'slow'; skill = 0.35 + ((id - 3) / 4) * 0.036; }
    else { tier = 'mid'; skill = 0.635 + ((id - 2) / 4) * 0.012; }
    out.push({ id, tier, skill: Math.min(0.97, skill) });
  }
  return out;
}

// ラウンドごとに 均等の デッキを 作って pool の 順に 配る (各タイプが
// できるだけ 均等に 出る)。決定的: 同じ round なら 同じ 顔ぶれ。
// 乱数は 独自の PRNG (mulberry32) — Math.random を 触らない
// (test-race-e2e の 決定的な 乱数と 混ぜない ため)。
export function assignPersonalities(pool, round) {
  const kinds = new Map();
  if (!pool || !pool.length) return kinds;
  const per = Math.ceil(pool.length / PERSONALITIES.length);
  const deck = [];
  for (const k of PERSONALITIES) for (let i = 0; i < per; i++) deck.push(k);
  let seed = ((round * 2654435761) ^ 0x9e3779b9) >>> 0;
  const rand = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
  }
  pool.forEach((id, i) => kinds.set(id, deck[i % deck.length]));
  return kinds;
}

// 性格を 走り手に 当てる。r.base (上手さからの 基本参数) が 出生地 —
// 派生参数は ここで 毎回 計算し直すので ラウンドまたぎで 積み上がらない。
// base が 無い 走り手 (テストの 素の object など) は 今の 値を baseと 見る。
export function applyPersona(r, kind) {
  const mods = PERSONA_MODS[kind] || PERSONA_MODS.steady;
  const b = r.base || {
    speed: r.speed, react: r.react, barJump: r.barJump,
    missChance: r.missChance, jumpLead: r.jumpLead,
  };
  r.persona = PERSONA_MODS[kind] ? kind : 'steady';
  r.speed = b.speed * mods.speedMul;
  r.react = b.react * mods.reactMul;
  r.barJump = Math.max(0.30, Math.min(0.97, b.barJump + mods.barJumpAdd));
  r.missChance = Math.max(0, Math.min(0.40, b.missChance + mods.missAdd));
  r.jumpLead = b.jumpLead * mods.jumpLeadMul;
  r.patience = mods.patience;
  r.stopBias = mods.stopBias;
  r.slipAggr = mods.slipAggr;
  r.recoverMul = mods.recoverMul ?? 1;   // 回 102 (I16 3周目)
  r._waitT = 0;
  r._stunT = 0;                          // 回 102 (I16 3周目): よろめきの 残り
  r._stunSet = false;
  r._barApp = null;                      // 回 102 (I16 3周目): 棒の 感知の 枠
  r._phaseMul = 1;
}

// I47 2周目 (回 151): 個性の バイアス — 同じ 上手さでも
//   急ぐ型 (rusher) は 危ない道 (近道) を 取りやすく、待つの型 (waiter)
//   は 取りにくく、よろめきの型 (clumsy) も 避ける (落ちやすい ため)。
//   persona が 無ければ バイアス 0 (合成テストなど の 後方互換)。
export const ROUTE_BIAS = { rusher: 0.18, slipstream: 0.06, steady: 0, clumsy: -0.14, waiter: -0.20 };

// I47: 分かれ道の 選択 — 上手い 走りほど 「近いが危ない道」(danger)
//   を 取り、下手な 走りほど 「遠いが安全な道」を 取る。
//   pDanger: skill 0.35 → 0.2 / 0.97 → 0.9 の 直線 + 個性バイアス
//   (はさみ込み 0.05..0.95 は 従来どおり)。
//   danger しるし の ない コース (合成の テストなど) は 0 を 返す。
// 回 154 (I27 3周目): 動く床・落ちる床の 前で「待つか 急ぐか」。
//   上手い ボットほど タイミングを 待つ (整列して から 跳ぶ・落ちる前に
//   通り抜ける)、急ぐ型は 突っ込む (落ちるリスクを 取る)。personaで
//   少し 調整 (waiter は より 待つ / rusher は より 急ぐ / clumsy も 急ぐ)。
//   返り値: 「待つ」確率 (0..1) — 呼び出し側が 接近ごとに 1回 ロールする。
//   番人: tools/test-overtake.mjs。
export function gapWaitChance(r) {
  const skill = Math.max(0, Math.min(1, r.skill !== undefined ? r.skill : 0.5));
  let p = 0.18 + 0.62 * skill;
  if (r.persona === 'waiter') p += 0.10;
  else if (r.persona === 'rusher') p -= 0.14;
  else if (r.persona === 'clumsy') p -= 0.06;
  return Math.max(0.08, Math.min(0.92, p));
}

export function pickRouteIdx(r, course, rand = Math.random) {
  const routes = course && course.routes;
  if (!routes || routes.length < 2) return 0;
  const dangerIdx = routes.findIndex(rt => rt.danger);
  const safeIdx = routes.findIndex(rt => !rt.danger);
  if (dangerIdx < 0 || safeIdx < 0) return 0;
  const skill = Math.max(0, Math.min(1, r.skill !== undefined ? r.skill : 0.5));
  const bias = ROUTE_BIAS[r.persona] || 0;
  const p = Math.max(0.05, Math.min(0.95, 0.2 + ((skill - 0.35) / 0.62) * 0.7 + bias));
  return rand() < p ? dangerIdx : safeIdx;
}

// I47 3周目 (回 182): 分かれ道の 接近 — 状況応じの 再選択。
//   「近いが危ない道」を 選んだ ボットが 分かれ道の 手前 (接近窓)に
//   入ったとき 1 ラウンド 1度 だけ 見直す:
//     - 危ない 车道が 混んで いる (fork の すぐ 前で 3人以上) →
//       安全な道へ 回る確率が 上がる (近道が 詰まる)
//     - この ラウンドに 落ちた ことがある (_roundFalls > 0) →
//       安全な道へ 回る確率が 上がる (慎重に)
//     - どちらも 無ければ 元の 選び方を 維持 (rand を 引かない —
//       RNG列を 動かさない)
//   回 177 の 記録 (速い組は 危ない道で 払われ 完走率 78%) への 一手:
//   混雑を 読んで 切り替えることで 危ない道への 集中を 薄める。
//   切り替えるときは routeIdx を 安全な道に 変え、wpIdx を 現在位置から
//   選び直す (waypointは 約 5 m 間隔の 密な点 — reselectWaypoint と
//   同じ 流儀だが 基準は lastCP ではなく 現在地)。
//   返り値: 切り替えなければ null・すれば { reason, crowd }。
//   番人: tools/test-persona.mjs (I47 3周目 節)。
export const FORK_SWITCH = {
  approachZ0: 2,      // 接近窓 (分かれ道の z から・コース奥方向 — 過ぎたら 再選択しない)
  approachZ1: 16,     // 接近窓 (分かれ道の z から・スタート側)
  crowdMin: 3,        // 危ない 车道が「混雑」と なる 人数 (自分以外)
  crowdZ0: -8,        // 混雑の 数え範囲 (分かれ道の z から 奥へ)
  crowdZ1: 12,        // 混雑の 数え範囲 (分かれ道の z から 手前へ)
  crowdX: 2.2,        // 车道の 中心から 横に この 距離以内を「その 车道の 人」と 数える
  base: 0.45,         // 理由が あるときの 切り替え 基本確率
  crowdAdd: 0.25,     // 混雑の 加算
  fallAdd: 0.15,      // この ラウンドの 落下の 加算
  personaAdj: { rusher: -0.15, slipstream: -0.05, steady: 0, clumsy: 0.10, waiter: 0.15 },
};

export function forkRouteSwitch(r, course, runners, rand = Math.random) {
  const routes = course && course.routes;
  const marks = course && course.forkMarks;
  if (!routes || routes.length < 2 || !marks || !marks.length) return null;
  const cur = routes[r.routeIdx % routes.length];
  if (!cur || !cur.danger) return null;              // 危ない道を 選んだ 人だけ 見直す
  const safeIdx = routes.findIndex(rt => !rt.danger);
  if (safeIdx < 0) return null;
  const fork = marks[0];
  const pos = r.pos;
  // 接近窓 (走り手は -z 方向へ 進む)
  const dz = pos.z - fork.z;
  if (dz < FORK_SWITCH.approachZ0 || dz > FORK_SWITCH.approachZ1) return null;
  // 混雑: 分かれ道の すぐ 前の 危ない 车道に いる 他人
  let crowd = 0;
  if (runners) {
    for (const o of runners) {
      if (o === r || !o || !o.visible || o.finished) continue;
      if (Math.abs(o.pos.x - fork.dangerX) > FORK_SWITCH.crowdX) continue;
      const odz = o.pos.z - fork.z;
      if (odz < FORK_SWITCH.crowdZ0 || odz > FORK_SWITCH.crowdZ1) continue;
      crowd++;
    }
  }
  const fell = (r._roundFalls || 0) > 0;
  const crowded = crowd >= FORK_SWITCH.crowdMin;
  if (!crowded && !fell) return null;                // 理由なし → 元の 選び方のまま (RNGを 引かない)
  let p = FORK_SWITCH.base + (crowded ? FORK_SWITCH.crowdAdd : 0) + (fell ? FORK_SWITCH.fallAdd : 0)
    + (FORK_SWITCH.personaAdj[r.persona] || 0);
  p = Math.max(0.15, Math.min(0.9, p));
  if (rand() >= p) return null;
  // 切り替え: 安全な道へ — wpIdx を 現在位置から 選び直す
  r.routeIdx = safeIdx;
  const route = routes[safeIdx];
  let best = -1, bestD = Infinity;
  for (let i = 0; i < route.length; i++) {
    const wp = route[i];
    if (wp.z > pos.z + 1.0) continue;               // 進行方向の先 (か 現在地) だけ
    if (Math.abs(wp.y - pos.y) > 2.5) continue;
    const d = Math.hypot(wp.x - pos.x, wp.z - pos.z);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best < 0) {
    // 高さの 合う waypointが 1つも 無ければ 高さの 合う其中最り の 奥の点
    let farZ = -Infinity;
    for (let i = 0; i < route.length; i++) {
      const wp = route[i];
      if (Math.abs(wp.y - pos.y) > 2.5) continue;
      if (wp.z > farZ) { farZ = wp.z; best = i; }
    }
  }
  r.wpIdx = best >= 0 ? best : 0;
  return { reason: crowded && fell ? 'crowd+fall' : crowded ? 'crowd' : 'fall', crowd };
}

// ---- I57 (回 131): ボットの名前の札 — 近い 5 体の頭の上に ちいさな 札を 出す。
// 名前は 自分で考えた もの (自然や光の 一般語 — 既存の キャラクターに 似せない)。
// id 1..23 → BOT_NAMES[id-1]。純粋な 論理 (THREE/DOM を 知らない)。
// 番人: tools/test-nametags.mjs。
export const BOT_NAMES = [
  'アカリ', 'ヒノシ', 'ツクシ', 'ホシオ', 'カゲロ', 'コメブキ', 'スズナ',
  'アケビ', 'ヌノタ', 'キセル', 'ミナモ', 'カゼミ', 'ツユカ', 'ホオタキ',
  'シオジ', 'アオト', 'ヒワ', 'クモハ', 'スナジ', 'カガミ', 'ヨルミ',
  'アサヒ', 'ヒカル',
];

// id からの 名前。id 0 (プレイヤー) や 範囲外は '' (札を 出さない)。
export function botName(id) {
  if (!Number.isInteger(id) || id < 1 || id > BOT_NAMES.length) return '';
  return BOT_NAMES[id - 1];
}

// プレイヤー (playerIdx) に 近い 走り手の index を k 体 (近い 順)。
//   プレイヤー自身・invisible・ゴール済みは 除外。 runners が 足りない時は
//   あるぶんだけ 返す (空配列もあり)。純粋な 論理 — 番人: tools/test-nametags.mjs。
export function pickNearestRunners(runners, playerIdx, k) {
  const p = runners && runners[playerIdx];
  if (!p || !(k > 0)) return [];
  const out = [];
  for (let i = 0; i < runners.length; i++) {
    if (i === playerIdx) continue;
    const r = runners[i];
    if (!r || !r.visible || r.finished) continue;
    const dx = r.pos.x - p.pos.x, dz = r.pos.z - p.pos.z;
    out.push({ i, d2: dx * dx + dz * dz });
  }
  out.sort((a, b) => a.d2 - b.d2);
  return out.slice(0, k).map((e) => e.i);
}

// I57 2周目 (回 161): 名前札の 選び方の ひステリシス —
//   pickNearestRunners は 毎フレーム 距離で 並べ直すので、境界 (5体目)
//   で 距離の nearly 同じ 2人が 入れ替わると 札が ちかちか 切り替わる
//   (模様の 差し替えも 増える)。ここでは 「前のフレームの 選び方」を
//   引きずる: prev の 成員は まだ 有効で、かつ はっきり 押し出されて
//   いなければ (d2 ≤ cutoff + margin²) そのまま 残す。空いた スロットだけ
//   近い順に 埋める。margin は メートル (既定 1.5) — 走者の 速さ (6〜7 m/s)
//   では 0.2 s 以上 経って からでないと 交代しない。
//   prev が 足りない/古い id を 含む時は 無視して 近い順で 埋める。
//   純粋な 論理 (乱数なし・THREE/DOM を 知らない) —
//   番人: tools/test-nametags.mjs。
export function pickNearestStable(prev, runners, playerIdx, k, margin = 1.5) {
  const p = runners && runners[playerIdx];
  if (!p || !(k > 0)) return [];
  const d2s = [];
  for (let i = 0; i < runners.length; i++) {
    if (i === playerIdx) continue;
    const r = runners[i];
    if (!r || !r.visible || r.finished) continue;
    const dx = r.pos.x - p.pos.x, dz = r.pos.z - p.pos.z;
    d2s.push({ i, d2: dx * dx + dz * dz });
  }
  d2s.sort((a, b) => a.d2 - b.d2);
  const d2of = new Map(d2s.map((e) => [e.i, e.d2]));
  // margin は メートル (距離空間) — d2 の ままだと 遠い所では 効きすぎない
  const cutoff = d2s.length >= k ? Math.sqrt(d2s[k - 1].d2) : Infinity;
  const lim = (cutoff + margin) * (cutoff + margin);
  const out = [];
  const used = new Set();
  if (Array.isArray(prev)) {
    for (const id of prev) {
      if (out.length >= k) break;
      if (!Number.isInteger(id) || used.has(id)) continue;
      const d2 = d2of.get(id);
      if (d2 === undefined || d2 > lim) continue;   // 無効/はっきり 押し出され → 交代
      out.push(id); used.add(id);
    }
  }
  for (const e of d2s) {
    if (out.length >= k) break;
    if (used.has(e.i)) continue;
    out.push(e.i); used.add(e.i);
  }
  return out;
}

export function makeBotAI(getRunners, getCourse, hooks) {
  const { fx } = hooks;
  let bumpDustT = 0;          // I27 2周目: 押し合いの 埃の throttle

  // I27: 群れからの 抜け — 前の人が 遅いときだけ 人の少ない側へ 回り込む。
  //   群れで 道が つまる所を 作り (障害物の 手前で 止まる人が 列になる)、
  //   同時に 抜ける道も 残す (速い人は 真ん中を 通る・両方 動いていれば 割り込まない)。
  //   細い道の 縁には 向かわない (足元の 床を 確認して .room が ない側は 反転)。
  //   戻り値: 回り込む側 (+1/-1)・0 = 列に 残って 進む。
  //   回 154 (I27 3周目): searching — 詰まり探しの 時だけ
  //     「前も 動いている → 割り込まない」の  vetoを 無視する
  //     (横に ずれて 別の道を探す)。
  function crowdSlip(r, dx, dz, searching) {
    const runners = getRunners();
    const course = getCourse();
    const pos = r.pos;
    // 正面のコーン (進む向きと 45° 以内) で 一番近い人を探す。
    // 回 185 (I50 3周目): 感知の 窓が 上手さで 広がる — skill 0.35 →
    //   2.19 m / 0.97 → 2.87 m (早い 段階から 横の 寄せを 始める)。
    //   詰まり探し (searching) では さらに +0.6 m (回り込みを 早く 探す)。
    const skill = Math.max(0, Math.min(1, r.skill !== undefined ? r.skill : 0.5));
    let blocker = null, bestD = 1.8 + 1.1 * skill + (searching ? 0.6 : 0);
    for (const o of runners) {
      if (o === r || !o.visible || o.finished) continue;
      if (Math.abs(o.pos.y - pos.y) > 1.2) continue;
      const ox = o.pos.x - pos.x, oz = o.pos.z - pos.z;
      const d = Math.hypot(ox, oz);
      if (d >= bestD || d < 1e-6) continue;
      if ((ox * dx + oz * dz) / d < 0.45) continue;
      blocker = o; bestD = d;
    }
    if (!blocker) return 0;
    // 前も 動いている → 割り込まない (列になって 一緒に 通る)
    // I39: slipAggr が 高い性格 (追い越し型など) は 前の人が ある程度 動いて
    //   いても 抜ける (閾値が 広い)。低い性格は 動いた人を 待って 列に 残る。
    // 回 154 (I27 3周目): 閾値が 上手さで 広がる — skill 0.35 → ×0.93 /
    //   0.97 → ×1.21 (速いボットほど 動いている前も 抜ける・遅いボットは
    //   列に 残って 前の人の 後ろを 固める)。詰まり探し (searching) の
    //   時だけ この vetoを 無視して 誰より 遅く なければ 抜ける。
    if (!searching) {
      const aggr = (r.slipAggr ?? 1) * (0.78 + 0.44 * skill);
      if (Math.hypot(blocker.vel.x, blocker.vel.z) > r.speed * 0.6 * aggr) return 0;
    }
    // 人の少ない側を選ぶ (2.6 m 以内・近いほど 重み大・cr の 符号で 側を 分ける)
    // 回 154 (I27 3周目): 重み付き + ひステリシス — すでに 寄っている側は
    //   明らかな 差が 無い限り 戻しない (両側に 挟まれて 往復しない)。
    let wPos = 0, wNeg = 0;
    for (const o of runners) {
      if (o === r || !o.visible || o.finished) continue;
      if (Math.abs(o.pos.y - pos.y) > 1.2) continue;
      const ox = o.pos.x - pos.x, oz = o.pos.z - pos.z;
      const d2 = ox * ox + oz * oz;
      if (d2 > 6.8) continue;
      const w = 1 - Math.sqrt(d2) / 2.6;
      const cr = ox * dz - oz * dx;
      if (cr > 0.3) wPos += w; else if (cr < -0.3) wNeg += w;
    }
    let side;
    if (Math.abs(wPos - wNeg) > 0.35) side = wPos < wNeg ? 1 : -1;
    else if (r._slipSide) side = r._slipSide;
    else side = Math.random() < 0.5 ? 1 : -1;
    // I27 2周目: 縁に 向かわない + 危ない所へ 滑り込まない。
    //   横の 目標点 (0.9 m 寄った 所) を (a) 足元の 床と (b) 回る棒の 掃引範囲と
    //   押し出す壁の 到達範囲に 当てて 見る。選んだ 側が 危ないなら 反対へ、
    //   どちらも 危ないなら 列に 残る (抜ける道は 危ない道を 塞がない)。
    let plat = null;
    for (const p of course.platforms) {
      if (p.tile && (p.tile.state === 'fall' || p.tile.state === 'gone')) continue;
      if (pos.x < p.x0 - 0.3 || pos.x > p.x1 + 0.3) continue;
      if (pos.z < p.z0 - 0.3 || pos.z > p.z1 + 0.3) continue;
      if (Math.abs(p.topY - pos.y) > 0.9) continue;
      plat = p; break;
    }
    const room = plat
      ? (s => {
          // side の 垂直方向は (side*dz, -side*dx) — cr > 0 の 側へ 動かす
          const nx = pos.x + s * dz * 0.9;
          return nx >= plat.x0 + 0.45 && nx <= plat.x1 - 0.45;
        })
      : (() => true);
    const danger = s => {
      const tx = pos.x + s * dz * 0.9, tz = pos.z - s * dx * 0.9;
      for (const o of course.obstacles) {
        if (o.kind === 'spinBar') {
          // 棒の 掃引は 軸のまわりの 半径 len の 円。高さの 近い 棒だけ 見る
          if (Math.abs(o.y - pos.y) > 1.6) continue;
          if (Math.abs(tx - o.x) < o.len + 0.8 && Math.abs(tz - o.z) < 1.2) return true;
        } else if (o.kind === 'pushWall') {
          // 壁が 出ている (または 出る直前) のに 到達範囲へ 寄るのは 危ない
          if (Math.abs(tz - o.z) > 1.8) continue;
          if ((o.warnK || o.e > 0.25) && Math.abs(tx) < o.halfW + 1.0) return true;
        } else if (o.kind === 'swingStone') {
          // I66: 石が レーンを 横切っている 間に 抜けるのは 危ない
          if (Math.abs(tz - o.z) > 1.6) continue;
          if (Math.abs(o.bx - tx) < o.r + 0.9) return true;
        } else if (o.kind === 'popPillar') {
          // I66 3周目: 柱が 出ている間か、すぐ 出そうなら 通り抜けるのは 危険
          if (Math.abs(tz - o.z) > 1.5) continue;
          if (Math.abs(tx - o.x) > o.r + 0.9) continue;
          if (o.h > 0.12 || ((PILLAR_RISE_U - o.u + 1) % 1) * o.period < 1.2) return true;
        }
      }
      return false;
    };
    const safe = s => room(s) && !danger(s);
    if (!safe(side)) {
      if (safe(-side)) side = -side;
      else return 0;   // どちらも 縁か 危ない → 列に 残る (抜ける道は 危ない道を 塞がない)
    }
    r._slipSide = side;
    return side;
  }

  function botPerceive(r) {
    const course = getCourse();
    const pos = r.pos;
    const dec = { stop: false, wallShift: 0 };
    for (let bi = 0; bi < course.obstacles.length; bi++) {
      const o = course.obstacles[bi];
      if (o.kind === 'spinBar') {
        if (o.under) continue;                  // 高い棒: 潜り抜ければ 安全 (I08)
        const ahead = pos.z - o.z;              // 進む方向は -z
        // 回 102 (I16 3周目): 感知の 枠は 棒ごとに 1回 — 接近の たびに
        //   予測の 誤差 (phaseMul) を 振り直す。窓から 出たら 解除。
        if (ahead < -1.0 || ahead > 9.0) {
          if (r._barApp === o) r._barApp = null;
          continue;
        }
        if (ahead < 2.8 || ahead > 8.0) continue;
        if (Math.abs(pos.x - o.x) > o.len + 1.2) continue;
        // 低い棒が 正面 (ルートは 軸の真ん中を 通る) → 跳び越える必要がある。
        // 腕の届く範囲 (軸から len+0.7) の外で だけ 腰が重くなる (棒先に 払われない)
        // I39: stopBias — 「腰が重くなる」確率の 乗数 (慎重に待つ型は 高い、
        //   急ぐ型は 低い = ほぼ 止まらずに 突っ込む)
        if (ahead > o.len + 1.8 && Math.random() < (1 - r.barJump) * 0.75 * (r.stopBias ?? 1)) dec.stop = true;
        // 回 102 (I16 3周目): 棒の 動きを 読む — 跳んだ後の 盤面の 縁を
        //   越える 瞬間に 腕が 入り口 の 線を 掃引して いるか。掃引して いたら
        //   盤面の 外で 待つ (patience まで)。上手いボットは 角速度で 予測し、
        //   下手なボットは 予測を 間違える (phaseMul = 腕の 角度の 誤差)。
        if (r._barApp !== o) {
          r._barApp = o;
          r._phaseMul = 1 + (0.92 - Math.min(0.92, r.barJump)) * 1.7 * (Math.random() * 2 - 1);
        }
        const v = Math.max(2.5, r.speed);
        const tIn = Math.max(0, (ahead - r.jumpLead) / v) + 0.12;
        const a = o.angle + o.speed * tIn * (r._phaseMul ?? 1);
        if (Math.abs(Math.sin(a)) < 0.38) dec.stop = true;
      } else if (o.kind === 'pushWall') {
        if (Math.abs(pos.z - o.z) > 3.2) continue;
        // I20: 壁が 出る直前 (警告ウィンドウ) から 遠ざかる。
        //   警告の光を 読んで 避ける 動き (出た後 (e > 0.5) より 早い)。
        if ((o.warnK || o.e > 0.5) && o.side * pos.x > -0.5) dec.wallShift = -o.side;
      } else if (o.kind === 'swingStone') {
        // I66 (回 140): 振り石 — 石が レーンを 横切っている 間に 待つ。
        //   石の扫引 (x ±(sin amp)*len) の 外へ 摇れて から 通る。
        //   「離れて いる のに 遠ざかって いる」時は 待たない (通りれる)。
        //   待つの 上限は patience (botThink の dec.stop と 同じ 機械 —
        //   急ぐ型は 突き進むことが あるが、幅のある道に 置いてあるため
        //   はじかれても 落ちにくい)。
        const ahead = pos.z - o.z;              // 進む方向は -z
        if (ahead < -1.0 || ahead > 8.0) continue;
        if (ahead < 1.0) continue;              // 近すぎる (反応して 間に合わない)
        if (Math.abs(pos.x - o.x) > o.len + 1.4) continue;   // 枠の todoke 外
        const inLane = Math.abs(o.bx - pos.x) < o.r + 1.05;
        const low = o.by - o.r < pos.y + 1.35 && o.by + o.r > pos.y;
        if (inLane && low) {
          // 石が レーンから 遠ざかって いる (走者から 離れる 向きに 動いて
          // いる) 時だけ 待たない。逆向き (中心へ 戻る 向き) は 待つ。
          const movingAway = (o.bx - pos.x) * o.bvx > 0;
          if (!movingAway) dec.stop = true;
        }
      } else if (o.kind === 'popPillar') {
        // I66 3周目 (回 200): 泉柱 — 柱が 出ている間か、すぐ 出そうなら 待つ。
        //   tRise = 次回上昇 (u = PILLAR_RISE_U) までの 秒。出ている (h > 0.12)
        //   か、次回上昇が 1.5 s 以内 (渡り切れない) なら dec.stop。
        //   下がりきって 余白が ある時 (tRise > 1.5 s) は 通る。
        //   待ちの 上限は patience (botThink の dec.stop と 同じ 機械 —
        //   急ぐ型は 突き進むことが あるが、幅のある 道なので 押し出されても
        //   転落しにくい)。
        const ahead = pos.z - o.z;              // 進む方向は -z
        if (ahead < -1.2 || ahead > 7.0) continue;
        if (Math.abs(pos.x - o.x) > o.r + 1.1) continue;   // この柱の レーン外
        const tRise = ((PILLAR_RISE_U - o.u + 1) % 1) * o.period;
        if (o.h > 0.12 || tRise < 1.5) dec.stop = true;
      }
    }
    return dec;
  }

  function botThink(r, dt) {
    const course = getCourse();
    const routes = course.routes;
    const route = routes[r.routeIdx % routes.length];
    const pos = r.pos;

    // waypoint 進める
    while (r.wpIdx < route.length) {
      const wp = route[r.wpIdx];
      if (Math.hypot(wp.x - pos.x, wp.z - pos.z) < 2.4 && Math.abs(wp.y - pos.y) < 2.5) r.wpIdx++;
      else break;
    }
    const wp = route[Math.min(r.wpIdx, route.length - 1)];
    let dx = wp.x - pos.x, dz = wp.z - pos.z;
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl; dz /= dl;

    // 回 102 (I16 3周目): 棒に 払われた後の よろめき — 性格ごとに 回復が 違う
    //   (腰が重い型は 長く よろめる)。起き上がり (getup) の 初めに 掛けて、
    //   走り返して から 数秒 減速する。mul として 返す (向きは 正規化の まま)。
    if (r.state === 'getup') {
      if (!r._stunSet) { r._stunSet = true; r._stunT = 0.5 * (r.recoverMul ?? 1); }
    } else if (r.state === 'run') {
      r._stunSet = false;
    }
    let speed = r.speed;
    const stunMul = r._stunT > 0 ? 0.55 : 1;
    if (r._stunT > 0) r._stunT -= dt;
    let jump = false;

    // I16: 反応の遅れごとに 障害物を 感知し直す。間はそのスナップショットで 動く
    r._thinkCd -= dt;
    if (r._thinkCd <= 0) {
      r._thinkCd = r.react * (0.75 + Math.random() * 0.5);
      r._dec = botPerceive(r);
    }
    const dec = r._dec;

    // 棒の 手前で 腰が重くなる (感知した 瞬間は 腕の届く範囲の 外)
    // I39: patience — 待てる 秒数の 上限。超えると 無理に 突き進む
    //   (急ぐ型は すぐ 突っ込んで 棒に 払われ、慎重に待つ型は 長く 待つ)。
    //   感知の 窓を 抜けると dec.stop が false に なるので _waitT も リセット。
    if (dec.stop) {
      r._waitT = (r._waitT || 0) + dt;
      if (r._waitT <= (r.patience ?? 1.2)) speed = 0;
    } else {
      r._waitT = 0;
    }

    // 押し出す壁: 伸びてきた側から 遠ざかる
    if (dec.wallShift) {
      dx += dec.wallShift * 0.8;
      const dl2 = Math.hypot(dx, dz) || 1;
      dx /= dl2; dz /= dl2;
    }

    // 穴とび: gap の縁まで近かったらジャンプ
    // 落ちない床の上にいて、次の着地床が欠けていたら縁で待つ
    // (落ちる床の上では待たない: 床ごと落ちるので進む)
    // 回 154 (I27 3周目): 動く床と 落ちる床も 読む —
    //   着地が ずれた 動く床 (x 軸) / 落ちそうな タイル (shake 残り 0.55 s
    //   未満) の時、「待つか 急ぐか」を 上手さに合わせて 決める
    //   (gapWaitChance・接近ごとに 1回 ロール)。上手いボットは 整列を
    //   予測する (willAlign・0.36 s 以内に 整列したら 行くと 見る)。
    //   待つの 上限は patience 由来 (1.0 + patience×1.2 s) — 超えると
    //   無理に 突き進む (dec.stop の 待ちと 同じ 流儀)。
    let wait = false;
    let waitAim = false;   // 回 185 (I50 3周目): 動く床の 待ちで 横ずらしの 目標が 有る
    if (r.onGround && !(r.groundPlat && r.groundPlat.tile)) {
      for (let gi = 0; gi < course.gaps.length; gi++) {
        const g = course.gaps[gi];
        if (pos.x < g.x0 - 0.6 || pos.x > g.x1 + 0.6) continue;
        const dToEdge = pos.z - g.z;
        if (dToEdge > 2.6) { if (r._mvGap === gi) r._mvGap = -1; continue; }
        if (dToEdge <= -0.2) continue;
        // 着地床 (タイルか 動く床) — 縁の 向こうで 一番近いもの
        // (回 201: 探索を gapLanding に 切り出し — ジャンプの 着地狙いも 同一の 探索)
        const land = gapLanding(course, pos, g);
        if (!land) continue;
        // 回 201 (I67): 待ちの 窓 — タイル着地は 狙い離陸点が 縁の 手前
        //   2.5 m まで 上がる (速いボットの 跳躍距離 ~5.9 m の 場合)。
        //   窓が 従来どおり 1.4 m だと 待ち検査を 飛び越えて 欠けた
        //   タイルへ 飛び込む (回 201 の ねじれ)。タイルは 2.6 m まで
        //   窓を 広げ、動く床は 従来どおり 1.4 m (手前の 整列待ちの
        //   手応えは 変えない)。
        if (dToEdge >= (land.tile ? 2.6 : 1.4)) continue;
        if (land.tile) {
          const st = land.tile.state;
          if (st === 'fall' || st === 'gone') { wait = true; break; }
          if (st === 'shake' && land.tile.timer < 0.55) {
            // 落ちそう — 上手さに合わせて 待つ/急ぐ (接近ごとに 1回)
            if (r._mvGap !== gi) { r._mvGap = gi; r._mvGo = Math.random() < gapWaitChance(r); }
            if (r._mvGo) { wait = true; break; }
          }
          continue;   // idle / return / 揺れ始めの タイルは 通る
        }
        if (land.move && land.move.axis === 'x') {
          // 動く床の タイミング — 着地床の 今の 範囲に 居る か
          const m = land.move;
          const mg = 0.62;   // 着地の 余裕 (体の半径 0.35 + 0.27)
          const aligned = pos.x >= land.x0 + mg && pos.x <= land.x1 - mg;
          let willAlign = false;
          // 回 191 (I57 3周目): よく落ちる型 (clumsy) は 動く床の 予測を
          //   読まない — 整列を 予測 せず 今の 位置で 待つ/突き進む だけ
          //   (タイミングの 誤読 → 落ちる 原因の ひとつ)。
          if (!aligned && (r.skill !== undefined ? r.skill : 0.5) >= 0.62 &&
              r.persona !== 'clumsy' && typeof course.time === 'number') {
            // 上手いボットは 予測 — 0.36 s 以内に 整列したら 行くと 見る
            for (let k = 1; k <= 3 && !willAlign; k++) {
              const off = m.amp * Math.sin(m.speed * (course.time + k * 0.12) + m.phase);
              const cx = land.baseX + off;
              if (pos.x >= cx - land.w / 2 + mg && pos.x <= cx + land.w / 2 - mg) willAlign = true;
            }
          }
          if (aligned || willAlign) { r._mvWaitT = 0; continue; }
          if (r._mvGap !== gi) { r._mvGap = gi; r._mvGo = Math.random() < gapWaitChance(r); }
          if (r._mvGo) {
            r._mvWaitT = (r._mvWaitT || 0) + dt;
            const cap = 1.0 + (r.patience !== undefined ? r.patience : 1.2) * 1.2;
            if (r._mvWaitT <= cap) {
              wait = true;
              // 回 185 (I50 3周目): 待ちの 間に 横ずらし — 上手い (skill
              //   ≥ 0.55) は 縁で 立ち尽くさず 着地床の 今の 範囲へ 歩み寄る。
              //   目標は 着地床の 範囲と 自分の 床の 範囲の 交差 (縁から
              //   0.5 m の 余裕つき)。交差が 空なら 従来どおり 立つ。
              if ((r.skill !== undefined ? r.skill : 0.5) >= 0.55 &&
                  r.groundPlat && !r.groundPlat.tile) {
                const lo = Math.max(land.x0 + mg, r.groundPlat.x0 + 0.5);
                const hi = Math.min(land.x1 - mg, r.groundPlat.x1 - 0.5);
                if (hi > lo) { r._mvAimX = Math.max(lo, Math.min(hi, pos.x)); waitAim = true; }
              }
            }
            else { r._mvWaitT = 0; r._mvGap = -1; }   // 待ち切れ → 突き進む
          }
          if (wait) break;
        }
      }
      // 回 171 (I67): プラットフォーム→タイル — 素の床の 上で 奥の 縁
      //   (z0)に 近いとき、その 縁に 続いて いる タイル (今の xを 覆う もの)
      //   が 欠けていた/落ちそうなら 縁で待つ。落ちるタイルは gap を 作ら
      //   ない ので 上の gap ロジックは 効かず、揺れ始めの タイルに 乗り
      //   出すと 床ごと 落ちる (c2 の 落下ループ主因)。
      if (!wait && r.groundPlat && !r.groundPlat.tile) {
        const P = r.groundPlat;
        const dFar = pos.z - P.z0;   // 進行方向の 奥の 縁までの 距離
        if (dFar > -0.25 && dFar < 1.1) {
          for (const p of course.platforms) {
            if (!p.tile) continue;
            if (!(p.z1 >= P.z0 - 0.35 && p.z0 < P.z0)) continue;   // 縁に 接して 先へ 続く
            if (!(pos.x > p.x0 - 0.4 && pos.x < p.x1 + 0.4)) continue;   // 今の xを 覆う
            const st = p.tile.state;
            if (st === 'fall' || st === 'gone') { wait = true; break; }
            if (st === 'shake' && p.tile.timer < 0.6) { wait = true; break; }
          }
        }
      }
    }
    // 回 185 (I50 3周目): 動く床の 待ちの 間に 横ずらし (45% の
    //   クロール・向きは 純粋に 横)。落ちる床の 待ちと 縁の 待ちは
    //   従来どおり 完全停止 (speed = 0)。
    let crawl = false;
    if (wait) {
      if (waitAim && r._mvAimX !== undefined && r.groundPlat && !r.groundPlat.tile) {
        const ddx = r._mvAimX - pos.x;
        if (Math.abs(ddx) > 0.22) {
          dx = ddx > 0 ? 1 : -1; dz = 0;   // 横へ (縦は 止めない = 縁のままだ)
          crawl = true;
        }
      }
      if (!crawl) speed = 0;
    } else {
      r._mvAimX = undefined;
    }

    // I27: 群れから 抜ける (前の人が 遅いときだけ 人の少ない側へ 回り込む)
    // 回 154 (I27 3周目): 詰まり探し — 進みたいのに 動けない (群れの 圧力・
    //   押し合い) が 0.9 s 続いて いる間、「探し」state になる (1.1 s)。
    //   探しでは crowdSlip の「前も 動いている」vetoを 無視して 横の 寄せを
    //   強める (0.85 → 1.02・縁に 滑り込まない 量の まま)。
    // 回 185 (I50 3周目): 2段の 探し — 明けに また 詰まったら level を
    //   上げる (探し 1.1 → 1.7 s・寄せ 1.02 → 1.15)。快走 (速さの
    //   75% を 超えて 走れる) で level は リセット。待機の 間 (wait) は
    //   詰まりでは 無い ので _slowT に 積まない (クロールでも 同じ)。
    const spNow = Math.hypot(r.vel.x, r.vel.z);
    if (speed > 0 && !wait && r.onGround && spNow < r.speed * 0.45) r._slowT = (r._slowT || 0) + dt;
    else r._slowT = Math.max(0, (r._slowT || 0) - dt * 2);
    if (spNow > r.speed * 0.75) r._searchLvl = 0;
    if (r._slowT > 0.9) {
      r._searchLvl = Math.min(2, (r._searchLvl || 0) + 1);
      r._searchT = r._searchLvl >= 2 ? 1.7 : 1.1;
      r._slowT = 0;
    }
    const searching = (r._searchT || 0) > 0;
    if (searching) r._searchT = Math.max(0, r._searchT - dt);
    const slip = crowdSlip(r, dx, dz, searching);
    if (slip) {
      r._slipHoldT = 0.55;   // 回 185: 追い越しの 保持 — 側を 覚えて おく
      const sx = slip * dz, sz = -slip * dx;   // 進行方向に 垂直な 側向量
      // I39: slipAggr が 高いほど 横の 寄せが 強い (上限 1.25 倍 —
      //   縁に 滑り込まない 量の まま)
      // 回 154: 探しでは 2割 強い 寄せ (別の道へ 抜けやすく)
      // 回 185: 探しの level 2 では さらに 一段 強い 寄せ
      const push = (searching ? (r._searchLvl >= 2 ? 1.15 : 1.02) : 0.85) * Math.min(1.25, r.slipAggr ?? 1);
      dx += sx * push; dz += sz * push;
      const dl3 = Math.hypot(dx, dz) || 1;
      dx /= dl3; dz /= dl3;
    } else if ((r._slipHoldT || 0) > 0 && r._slipSide) {
      // 回 185 (I50 3周目): 追い越しの 保持 — 前の人が 一瞬 コーンから
      //   外れても (かすすれ・押し合いで ずれても) 同じ側へ 半分の 寄せを
      //   0.55 s 続ける (往復せず 抜き切る)。量は 通常寄りの 0.45 と
      //   同じ — 縁に 滑り込む 量ではない (側は 安全確認済み)。
      r._slipHoldT = Math.max(0, r._slipHoldT - dt);
      const sx = r._slipSide * dz, sz = -r._slipSide * dx;
      dx += sx * 0.45; dz += sz * 0.45;
      const dl4 = Math.hypot(dx, dz) || 1;
      dx /= dl4; dz /= dl4;
    } else {
      r._slipHoldT = 0;
    }

    if (r.onGround && !wait) {
      for (let gi = 0; gi < course.gaps.length; gi++) {
        const g = course.gaps[gi];
        if (pos.x < g.x0 - 0.6 || pos.x > g.x1 + 0.6) continue;
        const dToEdge = pos.z - g.z;           // 縁 z の手前 (正)
        // 回 201 (I67): タイル着地の 狙い — 着地が 落ちる床の とき、着地が
        //   タイルの 真ん中に 収まる 離陸点で 跳ぶ。従来の 固定窓 (縁の
        //   手前 0.45〜0.2 m) は 速い ボット (跳躍距離 ~5.9 m) が 3.4 m の
        //   タイルを 飛び越えて 次の 穴へ 落ちる 原因だった (c2/c1/c3/c5 の
        //   fallLoop 主因・実測: 縁から 跳んで 5.9 m 着地 = 次の 行の 奥縁
        //   を 0.3〜0.9 m 超過)。理想離陸 dToEdge = 着地タイル中心 + 跳躍距離
        //   − 縁。現在の 床に 収まる 範囲へ クランプ (床の 奥縁から 0.25 m)。
        //   着地が 素の床/動く床の ときは 従来窓のまま (I67 の runway 確保は
        //   そのまま — 長い 助走で 着地を 奥へ)。
        let winHi = 0.45;
        let land = null;
        if (dToEdge < 4.0) {
          land = gapLanding(course, pos, g);
          if (land && land.tile) {
            const D = r.speed * JUMP_AIR_T;
            const tc = (land.z0 + land.z1) / 2;
            const cur = r.groundPlat;
            const maxDte = cur ? Math.max(0.45, (cur.z1 - 0.25) - g.z) : 0.45;
            winHi = Math.max(0.45, Math.min(tc + D - g.z, maxDte));
          }
        }
        if (dToEdge > -0.2 && dToEdge < winHi) {   // I67: 縁の すぐ手前でのみ 跳ぶ — runway を 確保し (cp直後でも 減速しない) 着地を 奥へ
          if (r._lastGap !== gi) {
            r._lastGap = gi;
            r._willMiss = Math.random() < r.missChance;
          }
          // 回 201 (I67): 着地が 今 安全なら (idle/return/揺れ 0.55+) _willMiss
          //   でも 跳ぶ。明確に 着せる 穴の 縁での 歩み落ち は 「無意味な
          //   落下」(実測: 全落下の 47% が 縁での 歩み落ちで 同じとこを
          //   落としていた)。下手な 型も 危険な 着地 (揺れ/動く床/着地なし)
          //   では 跳ばない — 危険な 跳びを 取りこぼす 味付けは 残る。
          const safeNow = land && land.tile &&
            (land.tile.state === 'idle' || land.tile.state === 'return' ||
             (land.tile.state === 'shake' && land.tile.timer >= 0.55));
          if (!r._willMiss || safeNow) jump = true;
          break;
        }
      }
    }

    // I16: 低い棒の ジャンプ — 接近ごとに 1回 ロールする。
    //   上手なボットは ほぼ必ず 跳び切る; 下手なボットは 時々 跳ばずに 払われる
    //   (はじかれて 後ろに 飛ぶ → 再び 接近 → また ロール。checkFall でも リセット)
    //   jumpLead メートル手前で 跳ぶ: 足が 棒の 上端 (0.71 m) を 超えるまで 0.7 m,
    //   空中は 約 0.82 s → 軸を 安全に 越えられる。
    if (r.onGround && r.state === 'run' && !dec.stop && !wait) {
      for (let bi = 0; bi < course.bars.length; bi++) {
        const o = course.bars[bi];
        if (o.under) continue;
        const ahead = pos.z - o.z;
        if (ahead < -1.0) { r._barSeen[bi] = false; continue; }  // 越え済み → 次回のための 予約
        if (ahead > r.jumpLead || ahead < 0.55) continue;
        if (Math.abs(pos.x - o.x) > o.len + 1.0) continue;
        if (r._barSeen[bi] !== true) {
          r._barSeen[bi] = Math.random() < r.barJump;
        }
        if (r._barSeen[bi]) { jump = true; break; }
      }
    }

    // 回 185 (I50 3周目): クロール (動く床の 待ちの 横ずらし) は
    //   mul 0.45 — 目標速度は 速さの 45% (歩み寄りの 速さ)。
    return { x: dx * (speed > 0 ? 1 : 0), z: dz * (speed > 0 ? 1 : 0), jump, mul: stunMul * (crawl ? 0.45 : 1) };
  }

  // I16: ボットどうし (と プレイヤー) が ぶつかる。I27: 押し合いを 作り込む。
  // I27 2周目: 群れで 道が つまる所を 作り、抜ける道も 残す の 一段上。
  //   つかまずに 体で 押す: 位置の 結合は「押し離す」だけ (つかんで 運ぶことは ない)。
  //   吹き飛ばしは しない (奈落の縁での 連鎖落下を 避けるため)。
  //   - 2 回パスの 位置補正: 群れでも 重なりが きれいに 解ける (1 回だと 圧縮される)。
  //   - 取り分けは 連続量に: 近づいてくる 速さに 比例して 押す側は 進み、
  //     押される側は 更多に 寄される (旧 0.8 m/s の 2 値閾は 硬かった)。
  //   - 接線すべり: 重なりが 深いとき 斜めに すべり抜ける (群れが 正面で
  //     こすれるのではなく 体で 押し分けて 通る)。抜ける道が 物理に 乗る。
  //   - 群れの 圧力: 1.05 m 以内に 3 人以上 触れている 人は 減速 (つまる)。
  //     速度は 弱めるだけ — 足さない (完全非弾性のまま)。
  //   - プレイヤーは 最優先 (群れを 体で 押し分けて 通れる)。
  function resolveRunnerBumps(dt) {
    const runners = getRunners();
    const list = [];
    for (const r of runners) if (r.visible && !r.finished) list.push(r);
    bumpDustT = Math.max(0, bumpDustT - dt);
    // I27 2周目: 接触の 数を 先に 数える (群れの 圧力 = つまり)
    const touch = new Array(list.length).fill(0);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (Math.abs(a.pos.y - b.pos.y) > 1.2) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        if (dx * dx + dz * dz < RUNNER_TOUCH * RUNNER_TOUCH) { touch[i]++; touch[j]++; }
      }
    }
    // I54 3周目 (回 189): フロアの 再確認 用 — 押し合いの インパルス (後の
    //   パスで vn < 0 → imp) が 速度を フロアより 下へ 押し沈めることが
    //   ある。パスの 前に フロアを 超えて いた 人だけ を 記録し、パスの 後に
    //   書き直して 「群れの 減速 + 衝突」を 合わせても フロアより 落とさない
    //   (押し合いで 動けなくならない — 確実な 保証に)。
    const floorOf = new Array(list.length).fill(0);
    const preV = new Array(list.length).fill(null);
    for (let k = 0; k < list.length; k++) {
      const r = list[k];
      if (touch[k] >= 3) {
        // つまり: 3 人の 接触で -7%、4 人で -14% (下限 -20%・プレイヤーは 下限 -14%)
        // I54 (回 128): 速度フロア — 通常 速さの 35% より 遅く は 減速しない。
        //   *= f は 1 フレームごと なので 密な 群れでは 速さが 0 に 近づき
        //   「動けなく」なる。フロアで つまる 感じは 保ったまま
        //   「必ず 動ける」を 保証する (押し合いで 動けなくならない)。
        const sp = Math.hypot(r.vel.x, r.vel.z);
        const floor = (r.speed || 6) * 0.35;
        if (sp > floor) {
          const f = Math.max(r.isPlayer ? 0.86 : 0.80, 1 - 0.07 * (touch[k] - 2));
          // クランプ: 1回の *= f でも フロアより 遅く ならない (掛け算の
          //  overshoot で 0側に 抜ける のを 防ぐ)。
          const scale = Math.max(sp * f, floor) / sp;
          r.vel.x *= scale; r.vel.z *= scale;
          preV[k] = { x: r.vel.x, z: r.vel.z };   // I54 3周目: パス 直後の 向き/速さ (再確認の 基準)
          floorOf[k] = floor;   // I54 3周目: パスの 後に 読み直す ための 記録
        }
      }
    }
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          if (Math.abs(a.pos.y - b.pos.y) > 1.2) continue;   // 高さの違う 人は ぶつからない
          const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 >= RUNNER_SEP * RUNNER_SEP) continue;
          let d, nx, nz;
          if (d2 < 1e-9) {
            // I54 (回 128): 完全重なり — 前は skip して 押し離されなかった。
            //   id の 偶奇で 決まった 向きに 決定的に 離す (乱数なし)。
            const ang = (((a.id * 37 + b.id * 17) % 360) * Math.PI) / 180;
            nx = Math.cos(ang); nz = Math.sin(ang); d = 1e-3;
          } else {
            d = Math.sqrt(d2);
            nx = dx / d; nz = dz / d;
          }
          // I27: 押し退けの 取り分 — 押す側は 進み、押される側は 更多に 寄される
          let wA = 0.5;   // a の 取り分 (b は 1 - wA)
          if (a.isPlayer !== b.isPlayer) {
            wA = a.isPlayer ? 0.3 : 0.7;   // プレイヤーの 体は 動きやすい
          } else {
            const vaN = a.vel.x * nx + a.vel.z * nz;   // > 0: a が b のほうへ 動いている
            const vbN = b.vel.x * nx + b.vel.z * nz;   // < 0: b が a のほうへ 動いている
            // I27 2周目: 連続の 取り分け (接近速度 2 m/s で 0.35/0.65 まで 傾く)
            wA = 0.5 - 0.15 * Math.max(-1, Math.min(1, (vaN - vbN) / 2));
          }
          const push = RUNNER_SEP - d;
          // I27 2周目: 接線すべり — 深い 重なり (push > 0.22) のときだけ。
          //   向きは 相対速度の 接線成分; 真ん前なら 組ごとに 安定した 側 (id の 偶奇)。
          //   量は 0.22*push (最大 ~0.17 m/回) — 細い道の 縁まで 届かない 量。
          if (push > 0.22) {
            const tx = -nz, tz = nx;
            const rvx = b.vel.x - a.vel.x, rvz = b.vel.z - a.vel.z;
            const vt = rvx * tx + rvz * tz;
            const s = Math.abs(vt) > 0.3 ? (vt > 0 ? 1 : -1) : (((a.id + b.id) & 1) ? 1 : -1);
            const slide = push * 0.22 * s;
            a.pos.x -= tx * slide; a.pos.z -= tz * slide;
            b.pos.x += tx * slide; b.pos.z += tz * slide;
          }
          a.pos.x -= nx * push * wA; a.pos.z -= nz * push * wA;
          b.pos.x += nx * push * (1 - wA); b.pos.z += nz * push * (1 - wA);
          if (iter === 0) {
            // 速度は 1 回だけ 弱める (2 回だと 動きが 重くなりすぎる)
            const rvx = b.vel.x - a.vel.x, rvz = b.vel.z - a.vel.z;
            const vn = rvx * nx + rvz * nz;
            if (vn < 0) {
              const imp = vn * 0.5;
              a.vel.x += nx * imp; a.vel.z += nz * imp;
              b.vel.x -= nx * imp; b.vel.z -= nz * imp;
              // I27 2周目: 強い 押し合い (接近 2.2 m/s より 速い) のときだけ
              //   接触点に 埃 — プレイヤーの 近くで throttle 付き (群れで 粒の
              //   嵐に ならない)。見た目の 手応え (物理には 影響しない)。
              if (vn < -2.2 && (a.isPlayer || b.isPlayer) && bumpDustT <= 0) {
                const p = runners[0];
                const mx = (a.pos.x + b.pos.x) / 2, mz = (a.pos.z + b.pos.z) / 2;
                if (Math.hypot(mx - p.pos.x, mz - p.pos.z) < 9) {
                  fx.dust(mx, (a.pos.y + b.pos.y) / 2 + 0.5, mz, 4);
                  bumpDustT = 0.22;
                }
              }
            }
          }
        }
      }
    }
    // I54 3周目 (回 189): 押し合いの インパルスの 後 — フロアを 超えて いた
    //   人は フロアより 遅く しない (衝突で 速度が 0側に 抜ける のを 止める)。
    //   向きが 保たれている時だけ 速さを 読み直す — インパルスで 逆向きに
    //   flip した 人は 「はじき戻り」(そのままと 動ける) なので 対象に しない。
    for (let k = 0; k < list.length; k++) {
      const floor = floorOf[k];
      const pre = preV[k];
      if (!floor || !pre) continue;
      const r = list[k];
      const sp = Math.hypot(r.vel.x, r.vel.z);
      const dot = r.vel.x * pre.x + r.vel.z * pre.z;
      if (sp > 1e-6 && sp < floor && dot >= 0) {
        const s = floor / sp;
        r.vel.x *= s; r.vel.z *= s;
      }
    }
  }

  return { botThink, resolveRunnerBumps };
}
