// カメラの置き方 (RULES 1)。純粋な計算 (three・DOM なし)。node で点検できる。
// 自分の 7.5 後ろ・足もとから 6 上・自分の 9 先の地面を見る。
// 横は自分の x の 0.7 倍へなめらかに付いていく (遊んでいる間はいつも同じ形)。
export function cameraPose(me, gy, camX) {
  return {
    px: camX, py: gy(me.d) + 6, pz: -me.d + 7.5,
    tx: me.x, ty: gy(me.d + 9), tz: -(me.d + 9),
  };
}

// 横の付いていき (1 コマぶん)。dt が大きいコマでも追い越しからない。
// 速さは 4 (五周目) → 5 (七周目) → 6 (八周目): 横 4.5 m/s で走ると前の 3 だと
// 1.5 m 遅れて画面の端まで寄っていた。5 だと 0.63 m、6 だと 0.52 m まで詰まる。
// 押し (pushed) の横 5.3 m/s でも 0.62 m に収まる (横のずれが小さい =
// 自分と tire が画面の中心近くに保たれる)。なめらかさはそのまま
// (時間定数 0.17 秒。指数追従なので単調で追い越しからない)。
export function followCamX(camX, meX, dt) {
  return camX + (meX * 0.7 - camX) * Math.min(1, dt * 6);
}