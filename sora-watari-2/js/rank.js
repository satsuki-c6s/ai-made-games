// I30: 順位と「前の走り手」 — 純粋な論理 (three/DOM を知らない)。
// gamstate.js / flow.js / camera.js と同じ流儀なので node から
// 早回しして 検証できる (tools/test-rank.mjs)。
//
// 順位の 決まり (computeRank の 旧来と 同じ):
//   1. ゴール済み は 未ゴールより 上 (finishTime の 早い順)。
//   2. 未ゴールは 進んだ順 (pos.z が 小さい = -z 進行の 手前が 上位)。

// 可见な 走り手を 順位順に 並べた 新し配列を 返す (元の runners は 並べない)
export function orderRunners(runners) {
  return runners.filter(r => r.visible).sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    // 未ゴールは 進んだ順: 進行は -z なので pos.z が 小さいほど 手前 (上位)。
    //   (旧コードは b-a で 逆だった — 点検では 順位が 表示されるまで
    //   気づけない。tools/test-rank.mjs の 期待 [1,3,2,0] が 正しい向き)
    return a.pos.z - b.pos.z;
  });
}

// プレイヤーの 順位 (1 始まり)。可见でなければ 0。
export function rankOf(runners, player) {
  return orderRunners(runners).indexOf(player) + 1;
}

// プレイヤーの すぐ前の 走り手 (1 番目が 1 位なら null)
export function aheadOf(runners, player) {
  const sorted = orderRunners(runners);
  const i = sorted.indexOf(player);
  return i > 0 ? sorted[i - 1] : null;
}

// I30: 順位の変化を 「Debounce 付きで」 知らせる 見張人。
//   順位は 押し合いの 瞬間だと 頻繁に 入れ替わる (2 人が ほぼ同じ z)。
//    every フレーム 通知すると HUD の 矢印が ちかちか するので、
//   「新しい順位が 0.4 秒 続いたときだけ」 1回 通知する。
//   update(rank, dt) の 戻り値: 動いた コマ数 (正 = 上がった / 負 = 落ちた /
//   0 = 変化なし)。I30 2周目: 「何コマ 動いたか」も 伝える —
//   5位 → 3位 なら +2 (HUD は ▲2 と 見せる)。
export function makeRankWatch(hold = 0.4) {
  let last = 0;     // 0 = まだ 基準がない (ラウンドの 始め)
  let pend = 0;     // 保留中の 新しい順位
  let pendT = 0;    // 保留が 続いた 時間
  return {
    reset() { last = 0; pend = 0; pendT = 0; },
    update(rank, dt) {
      if (!(rank > 0)) return 0;
      if (last === 0) { last = rank; return 0; }        // 最初の 基準
      if (rank === last) { pend = 0; pendT = 0; return 0; }
      if (rank !== pend) {
        // 別の 順位に 変わった → 待ち直し。この帧の dt も 保留時間に 数える
        //   (1 帧で hold に 届くことは ある — test-rank の update(6, 0.5) === -1)
        pend = rank; pendT = dt;
        if (pendT >= hold) {
          const d = rank < last ? last - rank : -(rank - last);
          last = rank; pend = 0; pendT = 0;
          return d;
        }
        return 0;
      }
      pendT += dt;
      if (pendT >= hold) {
        const d = rank < last ? last - rank : -(rank - last);
        last = rank; pend = 0; pendT = 0;
        return d;
      }
      return 0;
    },
  };
}
