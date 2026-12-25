// RULES 1: カメラから見て自分に重なるほかの人 (カメラと自分の間にいる人) を
// 薄く描くための純粋な計算 (three・DOM なし。node で点検できる)。

// 薄く描きの入り切り (A04 六周目)。重なりはじめは 0.08 秒、重ならなくなっ
// てから 0.15 秒待ってから変える。重なりのはじまりにいる人が 1 コマごとに
// 薄く↔普通のゆれ (ちらつき) しないため。RULES 1 の「重ならなくなったら
// 元に戻す」は 0.15 秒のあと (体感では同じ瞬間)。
// c = { ghost, ghT } を書き換える (毎コマ新しい物を作らない)。
export function ghostStep(c, ov, dt) {
  if (ov === c.ghost) { c.ghT = 0; return c.ghost; }
  c.ghT = (c.ghT || 0) + dt;
  const need = ov ? 0.08 : 0.15;
  if (c.ghT < need) return c.ghost;
  c.ghT = 0;
  c.ghost = ov;
  return ov;
}
//
// カメラは自分の 7.5 後ろ・6 上から、自分の 9 先を見ている (RULES 1)。
// 高い所から見下ろすので、「間にいる人」は画面では自分の下に出がち。
// 決まりは「画面で自分に重なる人」を薄く描くことなので、本物の画面投影 (NDC)
// で重なりを測る。毎コマ新しい物を作らない (局所変数だけを使う)。
//
// cam / fwd / me / other: {x,y,z}。fwd はカメラの正面の向き (正規化済み)。
// me / other は胸の位置。体は胸から足もと 0.9 下・頭 0.8 上と assumed する。
// fovDeg: 縦の画角 (度)。aspect: 横幅÷縦高。bodyR: 体の半径 (横幅の半分)。
export function overlapsOnScreen(cam, fwd, fovDeg, aspect, me, other, bodyR) {
  const tanHalf = Math.tan(fovDeg * Math.PI / 360);
  // 基準 vectors: right = normalize(cross(fwd, up))、up = cross(right, fwd)、
  // up = (0,1,0) のとき cross(fwd, up) = (-fwd.z, 0, fwd.x)
  let rx = -fwd.z, rz = fwd.x;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl; rz /= rl;
  // right = (rx, 0, rz) → up = cross(right, fwd) = (-rz*fwd.y, rz*fwd.x - rx*fwd.z, rx*fwd.y)
  const upx = -rz * fwd.y;
  const upy = rz * fwd.x - rx * fwd.z;
  const upz = rx * fwd.y;

  // 1 点を投影。結果は out に書き込む (depth / nx / ny)。カメラの後ろなら false。
  // 毎コマ object を作らないよう、呼び出し側の局所変数に書き戻す形ではなく、
  // この関数は 6 回だけ呼ばれる小さい計算なので、配列を 1 つ使って受け取る。
  const out = overlapsOnScreen._scratch || (overlapsOnScreen._scratch = new Float64Array(3));
  function proj(px, py, pz) {
    const dx = px - cam.x, dy = py - cam.y, dz = pz - cam.z;
    const depth = dx * fwd.x + dy * fwd.y + dz * fwd.z;
    if (depth <= 0.001) return false;
    const cx = dx * rx + dz * rz;
    const cy = dx * upx + dy * upy + dz * upz;
    out[0] = depth;
    out[1] = cx / (depth * tanHalf * aspect);
    out[2] = cy / (depth * tanHalf);
    return true;
  }

  const CHEST = 0.9;  // 胸の高さ (足もとから)
  const HEAD = 0.8;   // 胸から頭の上まで
  // 自分の体 (足もと〜頭) の NDC
  if (!proj(me.x, me.y - CHEST, me.z)) return false;
  const myFeetY = out[2], myFeetD = out[0];
  if (!proj(me.x, me.y + HEAD, me.z)) return false;
  const myHeadY = out[2];
  if (!proj(me.x, me.y, me.z)) return false;
  const myChestX = out[1], myChestD = out[0];
  // 相手の体 (胸・頭・足もと) の NDC
  if (!proj(other.x, other.y, other.z)) return false;
  const oChestX = out[1], oChestD = out[0];
  if (!proj(other.x, other.y + HEAD, other.z)) return false;
  const oHeadY = out[2];
  if (!proj(other.x, other.y - CHEST, other.z)) return false;
  const oFeetY = out[2];

  // 「カメラと自分の間」= 相手の深さが自分より近い (カメラに近い)
  if (oChestD >= myChestD) return false;

  // 画面での重なり: 相手の体の縦範囲が自分の体の縦範囲と交わり、
  // 横も両者の体の幅の和以内
  const yLo = Math.max(myFeetY, oFeetY);
  const yHi = Math.min(myHeadY, oHeadY);
  if (yLo > yHi) return false; // 縦が交わらない
  const myHalfW = bodyR / (myChestD * tanHalf * aspect);
  const oHalfW = bodyR / (oChestD * tanHalf * aspect);
  if (Math.abs(oChestX - myChestX) > myHalfW + oHalfW) return false; // 横が交わらない
  return true;
}