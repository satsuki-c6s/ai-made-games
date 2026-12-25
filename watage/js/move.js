// わたげ大行進 — 左右の動かし方 (回 18・I18)。
// ← → / A D のキー操作 (すぐ反応して滑らかに止まる) と
// マウス/タッチのドラッグの写像をここにいる (three 依存なし・node でテストできる)。
// squadX は群れの真ん中を表す (人数が多くても同じ)。道の外 (±ROAD_HALF) には出ない。

export const ROAD_HALF = 5.2;   // squadX の取りうる幅の半分 (道は -6〜+6。群れの半径ぶんの余白)
export const SIDE_SPEED = 12;   // 満速: 道の端から端 (10.4) を 1 秒より少し短い時間で渡る
const RAMP_UP = 0.09;           // キーを押してから満速まで (すぐ反応)
const RAMP_DOWN = 0.13;         // 離してから止まるまで (滑らかに止まる)
const RAMP_TURN = 0.05;         // 向きを切り替える時 (右→左) は加速より速く (2 周目)
const GLIDE_MAX = 7;            // ドラッグを離した後のすべりの速さの上限
const GLIDE_RATE = 16;          // すべりの減速 (満速から約 0.44 秒で止まる)
const KICK = 0.4;               // 止まった所から押した最初のコマの初速 (4 周目: 1 コマ目で動く)
const DRAG_TAU = 0.055;         // ドラッグの速さのなめらかしの時定数 (秒・4 周目)

export function clampX(x) {
  return Math.max(-ROAD_HALF, Math.min(ROAD_HALF, x));
}

// 操縦の状態 (1 度だけ作って使い回す・毎コマの確保なし)
export function createSteer() {
  return { x: 0, v: 0, dir: 0, dragV: 0, glide: false, drag: false, prevDir: 0 };
}

export function resetSteer(s) {
  s.x = 0;
  s.v = 0;
  s.dir = 0;
  s.dragV = 0;
  s.glide = false;
  s.drag = false;
  s.prevDir = 0;
}

// dir: -1 左 / 0 離した / +1 右。目標の速さへ加速し、離したら滑らかに減速。
// 端では速さを 0 にして「壁に押しつけ」ない (戻るときも自然)。
export function steerUpdate(s, dt) {
  // ドラッグ中: キーは加わらない (二重入力の衝突防止・4 周目)。
  // 位置は dragMove が指に跟随して書くので、ここは挟むだけ。
  if (s.drag) {
    s.v = 0;
    s.glide = false;
    s.x = clampX(s.x);
    s.prevDir = s.dir;
    return s.x;
  }
  const target = s.dir * SIDE_SPEED;
  // 1 コマ目の応え (4 周目): 遅い速さ (止まり含む) から向きが変わった瞬間は
  // 初速をその場で与える。勾配の立ち上がり待ちで 1 コマ目が無動画にならない。
  // 満速からの切り替え (|v| が大きい) には kick せず、切り替えの勾配 (RAMP_TURN) に任せる。
  if (s.dir !== 0 && s.dir !== s.prevDir && Math.abs(s.v) < SIDE_SPEED * 0.5) {
    s.v = s.dir * SIDE_SPEED * KICK;
  }
  // 速さの追いつき: 離した時 (またはすべり) / 逆向きへ切り替わる時 / 通常
  let rate;
  if (s.dir === 0) rate = s.glide ? GLIDE_RATE : SIDE_SPEED / RAMP_DOWN;
  // v が 0 を越えたコマでも切り替えの速さを保つために <= 0 (真ん中からの始めも速い)
  else rate = (s.v * s.dir <= 0) ? SIDE_SPEED / RAMP_TURN : SIDE_SPEED / RAMP_UP;
  const dv = target - s.v;
  const max = rate * dt;
  s.v += Math.max(-max, Math.min(max, dv));
  if (s.dir !== 0) s.glide = false;
  else if (s.v === 0) s.glide = false;
  s.x = clampX(s.x + s.v * dt);
  if ((s.x === -ROAD_HALF && s.v < 0) || (s.x === ROAD_HALF && s.v > 0)) s.v = 0;
  s.prevDir = s.dir;
  return s.x;
}

// マウス/タッチ: 画面の横幅をまるごと引いたら道の端から端まで動く写像。
// 画面の大きさに関わらず「引いた分だけ群れが動く」を保つ (小さい画面で過剰に動かない)。
export function dragScale(viewWidth) {
  const w = Math.max(320, viewWidth || 800);
  return (ROAD_HALF * 2) / w;
}

// ドラッグは指に直接跟随 (滑らか)。dt を渡すと速さ (dragV) をなめらかに記録して
// 離した時のすべり (dragRelease) に使う。dt なしでも従来どおり跟随する。
export function dragMove(s, dxPx, viewWidth, dt = 0) {
  s.x = clampX(s.x + dxPx * dragScale(viewWidth));
  s.v = 0;
  s.glide = false;
  if (dt > 0) {
    const inst = (dxPx * dragScale(viewWidth)) / dt;
    // 時定数ベースのなめらかし (4 周目): 経った秒数だけで決まるので
    // 30fps と 120fps で同じドラッグが同じ速さの記録になる (1 コマの jitter でも跳ねない)
    const a = 1 - Math.exp(-dt / DRAG_TAU);
    s.dragV += (inst - s.dragV) * a;
  }
  return s.x;
}

// 指を離す時: ドラッグの速さをすべりの速さとして handoff する
// (ピンと止まらず滑らかに止まる・2 周目)。キー操作や blur では呼ばない。
export function dragRelease(s) {
  s.v = Math.max(-GLIDE_MAX, Math.min(GLIDE_MAX, s.dragV));
  s.glide = Math.abs(s.v) > 0.5;
  s.dragV = 0;
  return s.v;
}