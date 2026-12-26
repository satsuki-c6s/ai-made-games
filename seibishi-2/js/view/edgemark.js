// 画面の外の印の場所決め (037a): 丸い印 (44px など) を、画面のふちから
// 内側に決める所。js/view/cratesui.js (箱の丸い印) と、これから出る
// 「画面の外の印」 (金のゴツ・迷子のロボなど) が使う。
// 純粋な関数だけ — DOM も three.js も時計も触れない (遊びの計算は変えない)。
// 寸法は 1280×720 の時の px で決め、ほかの大きさは同じ割合で使う。

const BASE_W = 1280, BASE_H = 720;
// 画面のふちから内側 (1280×720 の時)。上の 118 はまん中の時計の板 (「4:16」) のため。
const IN_L = 40, IN_R = 40, IN_T = 118, IN_B = 96;
// 051b: 大物の体力の棒が出ている間、まん中 (x 370〜910) に置く印の上の限りは 176
// (棒は y 0〜150 まで出る為)。棒が出ているかは呼び側が bossBar で渡す。
const IN_T_BOSS = 176, BOSS_X0 = 370, BOSS_X1 = 910;
// 重ねてはいけない 4 つの板 (1280×720 の時)。
const TOOL_W = 170, TOOL_H = 260;   // 左上の工具の一覧 (左から 170px・上から 260px まで)
const BOARD_W = 130, BOARD_H = 150; // 右上の板 (右から 130px・上から 150px まで)
const HP_W = 270, HP_H = 160;       // 左下の体力の板 (左 0〜270px・下から 0〜160px)
const LV_W = 660, LV_H = 110;       // 下のまん中のレベルの板と棒 (まん中から左右 330px・下から 0〜110px)

// 板 (px, py, pw, ph) と重なる印 (x, y のまん中・w×h) を、4 方向で
// いちばん浅い外へずらす。枠 (minX, maxX, minY, maxY) の外へ出る押し出しは
// 使わない (画面のふちにある板は「外へ」押し出せないため)。重ならなければそのまま返す。
function pushOut(x, y, w, h, px, py, pw, ph, minX, maxX, minY, maxY) {
  const l = x - w / 2, r = x + w / 2, t = y - h / 2, b = y + h / 2;
  if (r <= px || l >= px + pw || b <= py || t >= py + ph) return [x, y];
  const cand = [
    [px + pw + w / 2 - x, 0],  // 板の右へ
    [px - w / 2 - x, 0],       // 板の左へ
    [0, py + ph + h / 2 - y],  // 板の下へ
    [0, py - h / 2 - y],       // 板の上へ
  ];
  let best = null;
  for (const c of cand) {
    const nx = x + c[0], ny = y + c[1];
    if (nx < minX - 0.01 || nx > maxX + 0.01 ||
        ny < minY - 0.01 || ny > maxY + 0.01) continue;
    if (best == null || Math.abs(c[0]) + Math.abs(c[1]) < Math.abs(best[0]) + Math.abs(best[1])) best = c;
  }
  if (best == null) return [x, y];
  return [x + best[0], y + best[1]];
}

// 画面の外の印の場所: (sx, sy) の方角へ、ふちから内側の枠に収まる所へ置く。
// 4 つの板 (左上の工具の一覧・右上の板・左下の体力の板・下のまん中の
// レベルの板と棒) とも重ならない (重なる時は板の上か横の外へずらす)。
// 返り値 { x, y, ang } — x, y は印のまん中の px、ang は (sx, sy) へ向く角 (ラジアン)。
// bossBar: 大物の体力の棒が出ているか (051b)。出ている間、まん中 (x 370〜910) に
// 置く印の上の限りは 118 でなく 176 (棒に重ならない為)。
// W, H を渡さない時は window から (node の点検では 1280×720)。
export function edgePlace(sx, sy, w, h, W, H, bossBar) {
  if (W == null) W = (typeof window !== 'undefined' && window.innerWidth) || BASE_W;
  if (H == null) H = (typeof window !== 'undefined' && window.innerHeight) || BASE_H;
  const kx = W / BASE_W, ky = H / BASE_H;
  const L = IN_L * kx, R = IN_R * kx, B = IN_B * ky;
  let dx = sx - W / 2, dy = sy - H / 2;
  if (dx === 0 && dy === 0) dy = 1;   // まん中の時は下と決める
  const minX = L + w / 2, maxX = W - R - w / 2;
  const maxY = H - B - h / 2;
  let x = Math.min(Math.max(W / 2 + dx, minX), Math.max(minX, maxX));
  // 051b: 棒が出ている時、印の横の範囲がまん中 (x 370〜910) と重なるなら上 176。
  const T = (bossBar && x + w / 2 > BOSS_X0 * kx && x - w / 2 < BOSS_X1 * kx)
    ? IN_T_BOSS * ky : IN_T * ky;
  const minY = T + h / 2;
  let y = Math.min(Math.max(H / 2 + dy, minY), Math.max(minY, maxY));
  // 4 つの板を避ける (枠の外へ出る押し出しは使わない。ずれたらまた枠の内側へ)。
  const tx = pushOut(x, y, w, h, 0, 0, TOOL_W * kx, TOOL_H * ky, minX, maxX, minY, maxY);
  x = tx[0]; y = tx[1];
  const tb = pushOut(x, y, w, h, W - BOARD_W * kx, 0, BOARD_W * kx, BOARD_H * ky, minX, maxX, minY, maxY);
  x = tb[0]; y = tb[1];
  // 左下の体力の板と、下のまん中のレベルの板と棒も避ける (037b)。
  const th = pushOut(x, y, w, h, 0, H - HP_H * ky, HP_W * kx, HP_H * ky, minX, maxX, minY, maxY);
  x = th[0]; y = th[1];
  const tl = pushOut(x, y, w, h, W / 2 - LV_W * kx / 2, H - LV_H * ky, LV_W * kx, LV_H * ky, minX, maxX, minY, maxY);
  x = tl[0]; y = tl[1];
  x = Math.min(Math.max(x, minX), Math.max(minX, maxX));
  y = Math.min(Math.max(y, minY), Math.max(minY, maxY));
  return { x, y, ang: Math.atan2(dy, dx) };
}
