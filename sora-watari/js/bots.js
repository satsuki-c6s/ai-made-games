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

export const RUNNER_SEP = 0.78;    // 走り手 2 人の 最小距離 (体の半径 ~0.39)
export const RUNNER_TOUCH = 1.05;  // I27 2周目: 群れの 接触と 数える 半径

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
  clumsy:     { speedMul: 1.00, reactMul: 1.00, stopBias: 0.90, patience: 0.80, missAdd: 0.12,  barJumpAdd: -0.15, jumpLeadMul: 1.00, slipAggr: 1.00, recoverMul: 1.3 },
  slipstream: { speedMul: 1.02, reactMul: 1.00, stopBias: 1.00, patience: 1.00, missAdd: 0,     barJumpAdd: 0,     jumpLeadMul: 1.00, slipAggr: 1.40, recoverMul: 0.8 },
};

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

export function makeBotAI(getRunners, getCourse, hooks) {
  const { fx } = hooks;
  let bumpDustT = 0;          // I27 2周目: 押し合いの 埃の throttle

  // I27: 群れからの 抜け — 前の人が 遅いときだけ 人の少ない側へ 回り込む。
  //   群れで 道が つまる所を 作り (障害物の 手前で 止まる人が 列になる)、
  //   同時に 抜ける道も 残す (速い人は 真ん中を 通る・両方 動いていれば 割り込まない)。
  //   細い道の 縁には 向かわない (足元の 床を 確認して .room が ない側は 反転)。
  //   戻り値: 回り込む側 (+1/-1)・0 = 列に 残って 進む。
  function crowdSlip(r, dx, dz) {
    const runners = getRunners();
    const course = getCourse();
    const pos = r.pos;
    // 正面のコーン (進む向きと 45° 以内・1.8 m 以内) で 一番近い人を探す
    let blocker = null, bestD = 1.8;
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
    if (Math.hypot(blocker.vel.x, blocker.vel.z) > r.speed * 0.6 * (r.slipAggr ?? 1)) return 0;
    // 人の少ない側を選ぶ (2.6 m 以内の 側別の人数・cr の 符号で 側を 分ける)
    let nPos = 0, nNeg = 0;
    for (const o of runners) {
      if (o === r || !o.visible || o.finished) continue;
      if (Math.abs(o.pos.y - pos.y) > 1.2) continue;
      const ox = o.pos.x - pos.x, oz = o.pos.z - pos.z;
      if (ox * ox + oz * oz > 6.8) continue;
      const cr = ox * dz - oz * dx;
      if (cr > 0.3) nPos++; else if (cr < -0.3) nNeg++;
    }
    let side;
    if (nPos !== nNeg) side = nPos < nNeg ? 1 : -1;
    else side = r._slipSide || (Math.random() < 0.5 ? 1 : -1);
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

    // I27: 群れから 抜ける (前の人が 遅いときだけ 人の少ない側へ 回り込む)
    const slip = crowdSlip(r, dx, dz);
    if (slip) {
      const sx = slip * dz, sz = -slip * dx;   // 進行方向に 垂直な 側向量
      // I39: slipAggr が 高いほど 横の 寄せが 強い (上限 1.25 倍 —
      //   縁に 滑り込まない 量の まま)
      const push = 0.85 * Math.min(1.25, r.slipAggr ?? 1);
      dx += sx * push; dz += sz * push;
      const dl3 = Math.hypot(dx, dz) || 1;
      dx /= dl3; dz /= dl3;
    }

    // 穴とび: gap の縁まで近かったらジャンプ
    // 落ちない床の上にいて、次の着地床が欠けていたら縁で待つ
    // (落ちる床の上では待たない: 床ごと落ちるので進む)
    let wait = false;
    if (r.onGround && !(r.groundPlat && r.groundPlat.tile)) {
      for (const g of course.gaps) {
        if (pos.x < g.x0 - 0.6 || pos.x > g.x1 + 0.6) continue;
        const dToEdge = pos.z - g.z;
        if (dToEdge > -0.2 && dToEdge < 1.4) {
          const landZ = g.z - 4.2;
          for (const p of course.platforms) {
            if (!p.tile) continue;
            if (p.tile.state !== 'fall' && p.tile.state !== 'gone') continue;
            if (pos.x > p.x0 - 0.5 && pos.x < p.x1 + 0.5 &&
                landZ > p.z0 - 1 && landZ < p.z1 + 1) { wait = true; break; }
          }
        }
        if (wait) break;
      }
    }
    if (wait) speed = 0;
    if (r.onGround && !wait) {
      for (let gi = 0; gi < course.gaps.length; gi++) {
        const g = course.gaps[gi];
        if (pos.x < g.x0 - 0.6 || pos.x > g.x1 + 0.6) continue;
        const dToEdge = pos.z - g.z;           // 縁 z の手前 (正)
        if (dToEdge > -0.2 && dToEdge < 1.05) {
          if (r._lastGap !== gi) {
            r._lastGap = gi;
            r._willMiss = Math.random() < r.missChance;
          }
          if (!r._willMiss) jump = true;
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

    return { x: dx * (speed > 0 ? 1 : 0), z: dz * (speed > 0 ? 1 : 0), jump, mul: stunMul };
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
    for (let k = 0; k < list.length; k++) {
      const r = list[k];
      if (touch[k] >= 3) {
        // つまり: 3 人の 接触で -7%、4 人で -14% (下限 -20%・プレイヤーは 下限 -14%)
        const f = Math.max(r.isPlayer ? 0.86 : 0.80, 1 - 0.07 * (touch[k] - 2));
        r.vel.x *= f; r.vel.z *= f;
      }
    }
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          if (Math.abs(a.pos.y - b.pos.y) > 1.2) continue;   // 高さの違う 人は ぶつからない
          const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 >= RUNNER_SEP * RUNNER_SEP || d2 < 1e-9) continue;
          const d = Math.sqrt(d2);
          const nx = dx / d, nz = dz / d;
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
  }

  return { botThink, resolveRunnerBumps };
}