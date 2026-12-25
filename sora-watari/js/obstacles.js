// obstacles.js — 障害物の 当たり (I37 2周目: main.js から 役割ごとに 切り出した)。
// 回る棒 (spinBar) の はじき飛ばし と 押し出す壁 (pushWall) の 押し出し。
// 動く床 (movingFloor) と 落ちる床 (fallingTile) の 当たりは
// コースの 床 (platforms) そのものなので main.js の groundLand / collideSides が 扱う。
//
// 論理は 切り出し前の main.js と 1 字も 変えない (動きは 変えない — I37)。
// 外との 接点だけ 注入する:
//   getCourse() — 今のコース (ラウンドごとに 変わり得るので getter)。
//   hooks.fx      — 粒 (hitBurst)。
//   hooks.audio   — 音 (hit)。
//   hooks.addShake(v) — カメラの 揺れ (強い方だけ 受け取る)。
//   hooks.getShakeT() — 今の 揺れの 残り時間 (壁の 押し出しは 揺れていない時だけ 追加で 揺らす)。
//   hooks.getNow() — 単調な 時間 (秒)。I20 3周目: 壁の 押し出し エフェクトの
//     クールダウンに 使う (無ければ エフェクトなし — 物理は 無変更)。
import { WALL_H } from './course.js';

export const RUNNER_R = 0.35;   // 走り手の 体の半径 (main.js の collideSides と 同じ値)

export function makeObstacleHits(getCourse, hooks) {
  const { fx, audio, addShake, getShakeT, getNow } = hooks;

  function hitSpinBars(r) {
    if (r.hitCd > 0) return;
    for (const o of getCourse().obstacles) {
      if (o.kind !== 'spinBar') continue;
      const halfT = o.thick / 2;
      // 縦の重なり: 走り手の [足, 足+1.3] と 棒の [o.y±halfT] (小さな余白付き)。
      //   低い棒は 足が o.y+halfT+0.09 を超えれば越えられる (ジャンプ高 ~1.84 m)。
      //   高い棒 (o.under) は 足 0・頭 1.3 が下端より下なら 潜り抜ける。
      if (r.pos.y > o.y + halfT + 0.09 || r.pos.y + 1.3 < o.y - halfT - 0.09) continue;
      const dx = r.pos.x - o.x, dz = r.pos.z - o.z;
      const dirX = Math.sin(o.angle), dirZ = Math.cos(o.angle);
      let t = dx * dirX + dz * dirZ;
      t = Math.max(-o.len, Math.min(o.len, t));
      const cx = dirX * t, cz = dirZ * t;
      const ddx = dx - cx, ddz = dz - cz;
      const dist = Math.hypot(ddx, ddz);
      if (dist < RUNNER_R + halfT + 0.16) {
        // はじき飛ばし (I08): 接触点での 棒の向きと速さに合わせて 吹き飛ばす。
        //   棒の接触点の速度 = speed * t * (cos a, -sin a) (接線方向)。
        //   それに 棒から遠ざかる小さな押し + 上。速い棒ほど 強く・遠くへ飛ぶ。
        const spin = o.speed * t;                       // 符号付き 接線速度
        const bvx = spin * Math.cos(o.angle);
        const bvz = -spin * Math.sin(o.angle);
        let rx = ddx, rz = ddz;                        // 接触点から 遠ざかる向き
        const rl = Math.hypot(rx, rz);
        if (rl > 0.001) { rx /= rl; rz /= rl; }
        else { const nl = Math.hypot(dx, dz) || 1; rx = dx / nl; rz = dz / nl; }
        const push = 2.6;
        let kvx = bvx + rx * push;
        let kvz = bvz + rz * push;
        const km = Math.hypot(kvx, kvz) || 1;
        const target = Math.min(11.5, 4.2 + Math.abs(spin) * 1.25);
        r.vel.x = kvx / km * target;
        r.vel.z = kvz / km * target;
        // I08 2周目: 上から 当たったか (足が 棒の中心より上) で 上/下を 分ける。
        //   低い棒の 上を かすった・高い棒に 跳ねて 当たった 時は 叩きおとす
        //   (持ち上げると 棒に 押し戻される 感じになる)。下から 当たった時だけ 上へ。
        const fromAbove = r.pos.y > o.y;
        r.vel.y = fromAbove
          ? -(1.8 + Math.min(2.2, Math.abs(spin) * 0.25))
          : 4.6 + Math.min(2.4, Math.abs(spin) * 0.25);
        r.state = 'hit';
        r.stateT = 0.9;
        r.stateDur = 0.9;   // I17: 起き上がり/転がり の 進行 計算用
        r.hitCd = 1.3;
        r.onGround = false;
        // I08 3周目: はじきの 強さ (target 4.2..11.5 → k 0..1) を 粒と 一瞬の
        //   光に 渡す — 速い棒ほど 派手な はじき方になる (物理は 無変更)。
        fx.hitBurst(r.pos.x, r.pos.y, r.pos.z, Math.min(1, Math.max(0, (target - 4.2) / 7.3)));
        // I08 2周目: 揺れは 強さに 比例 (速い棒ほど がっつり 揺れる)
        if (r.isPlayer) { audio.hit(); addShake(0.22 + target * 0.02); }
        return;
      }
    }
  }

  function hitPushWalls(r) {
    for (const o of getCourse().obstacles) {
      if (o.kind !== 'pushWall') continue;
      if (Math.abs(r.pos.z - o.z) > 0.8 + RUNNER_R) continue;
      if (r.pos.y > o.roadY + WALL_H || r.pos.y + 1.2 < o.roadY) continue;
      if (o.e < 0.15) continue;
      const xIf = o.side * (o.halfW + 0.35 - o.e);   // 壁の内側面
      // 走り手が壁の面より外 (はこしい侧) にいるか
      if (o.side * (r.pos.x - xIf) > -RUNNER_R) {
        r.pos.x = xIf - o.side * (RUNNER_R + 0.05);
        const pushV = Math.max(3.5, Math.abs(o.e - o.prevE) * 60 * 1.5);
        r.vel.x = -o.side * pushV;
        if (r.isPlayer && getShakeT() <= 0) addShake(0.15);
        // I20 3周目: 押し出しの フィードバック — 接触点に 埃と 低い 押し 音。
        //   走り手ごとの クールダウン (0.35 s) — 壁に 押し当てられている 間
        //   毎フレーム 埃と 音が 出ない ように。物理 (位置/速度/揺れ) は 無変更 —
        //   演出だけ。(simcore の hitPushWalls は 物理の replica なので
        //   同期 不要 — ここに 足したのは fx/audio だけ。)
        if (getNow) {
          const now = getNow();
          if ((r._pushFxT ?? -1) <= now) {
            r._pushFxT = now + 0.35;
            fx.dust(xIf, o.roadY + 0.5, r.pos.z, 3);
            if (r.isPlayer) audio.wallPush();
          }
        }
      }
    }
  }

  return { hitSpinBars, hitPushWalls };
}