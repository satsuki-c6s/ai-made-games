// obstacles.js — 障害物の 当たり (I37 2周目: main.js から 役割ごとに 切り出した)。
// 回る棒 (spinBar) の はじき飛ばし と 押し出す壁 (pushWall) の 押し出し。
// I66 (回 140): 振り石 (swingStone) の はじき飛ばし を 追加 —
//   枠から吊る 石 (course.js の addSwingStone) が 横に 揺えて、
//   当たった 走り手は 石から 遠ざかる 向きに 吹き飛ぶ。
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
//   hooks.hitDur(r) — はじかれ (hit) の 長さ (秒)。I54 3周目 (回 189):
//     無い時は 従来どおり 0.7 s。main.js は プレイヤーだけ 0.6 s を 渡す
//     (立ち直り を 一段 早く — 「1 秒以内に 操作が 戻る」の 余裕を 広げる)。
//     ボットと simcore は 0.7 s のまま (場を 動かさない)。
import { WALL_H } from './course.js';

export const RUNNER_R = 0.35;   // 走り手の 体の半径 (main.js の collideSides と 同じ値)

export function makeObstacleHits(getCourse, hooks) {
  const { fx, audio, addShake, getShakeT, getNow, hitDur } = hooks;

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
        // I54 (回 128): はじかれ 0.9 s → 0.7 s — 操作が はじかれて 1 秒以内に
        //   戻る (0.7 + 起き上がり 前半 0.225 = 0.925 s で 入力可)。
        //   転がり の 回転 ゆるめ (stateT/0.3) は そのまま — 「力が 抜ける」
        //   間 (残り 0.3 s) は 保たれる。起き上がり (getup 0.45 s) も 無変更。
        // I54 3周目 (回 189): 長さ を hooks.hitDur(r) に — 無い時/ボットは
        //   0.7 s のまま、プレイヤーは main.js が 0.6 s を 渡す。
        const dur = hitDur ? hitDur(r) : 0.7;
        r.stateT = dur;
        r.stateDur = dur;   // I17: 起き上がり/転がり の 進行 計算用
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

  // I66 (回 140): 振り石 (swingStone) — 吊る 石の 球と 走り手の 当たり。
  //   石の中心 (bx/by) は course.js の update が 毎フレーム 計算して 持つ。
  //   はじき方は 回る棒と 同じ 型 (I08): 石から 遠ざかる 向き + 石自身の
  //   速度 (扫引の向き) + 少し 上へ。強い方は 回る棒より 抑えてある
  //   (target 5.0..9.0 vs 4.2..11.5) — 石は 幅のある道に 置いてあり、
  //   扫引の 外に 余白が 残るので 「はじかれる」は いるが 「即落下」に
  //   ならない。クールダウンと hit 状態は spinBar と 同じ 値。
  function hitSwingStones(r) {
    if (r.hitCd > 0) return;
    for (const o of getCourse().obstacles) {
      if (o.kind !== 'swingStone') continue;
      // 縦の重なり: 走り手の [足, 足+1.3] と 石の [by±r] (小さな余白付き)。
      if (r.pos.y > o.by + o.r + 0.06 || r.pos.y + 1.3 < o.by - o.r - 0.06) continue;
      const dx = r.pos.x - o.bx, dz = r.pos.z - o.z;
      const dist = Math.hypot(dx, dz);
      if (dist < RUNNER_R + o.r) {
        // はじき飛ばし: 石から 遠ざかる 向き + 石の x 速度の 一部。
        let rx = dx, rz = dz;
        const rl = Math.hypot(rx, rz);
        if (rl > 0.001) { rx /= rl; rz /= rl; }
        else { rx = (r.pos.x - o.x) >= 0 ? 1 : -1; rz = 0; }   // 真ん中でも 安定した 側へ
        const target = Math.min(9.0, 5.0 + Math.abs(o.bvx) * 0.9);
        r.vel.x = rx * target + o.bvx * 0.55;
        r.vel.z = rz * target;
        r.vel.y = 3.4;
        r.state = 'hit';
        // I54 3周目 (回 189): spinBar と 同じ — hooks.hitDur(r) (既定 0.7 s)。
        const dur = hitDur ? hitDur(r) : 0.7;
        r.stateT = dur;
        r.stateDur = dur;   // I54 と 同じ: はじかれ → 起き上がり
        r.hitCd = 1.3;
        r.onGround = false;
        fx.hitBurst(r.pos.x, r.pos.y, r.pos.z, Math.min(1, Math.max(0, (target - 5.0) / 4.0)));
        if (r.isPlayer) { audio.hit(); addShake(0.16 + target * 0.015); }
        return;
      }
    }
  }

  // I66 3周目 (回 200): 泉柱 (popPillar) — 柱が 出ている間に 触ると 押し出される。
  //   押し出し型は pushWall と 同じ (位置補正 + 柱から 遠ざかる 速度・hit 状態に
  //   しない): 柱は 幅のある 道に あり 押されても 転落しにくい — 「はじかれる」
  //   だけで 十分。足が 柱の 上 (ジャンプで 越えている / 乗っている) なら 触れない。
  //   柱が 低い時 (h < 0.18) も 触れない (下がり始めの 通り道を 塞がない)。
  function hitPopPillars(r) {
    for (const o of getCourse().obstacles) {
      if (o.kind !== 'popPillar') continue;
      if (o.h < 0.18) continue;
      const topY = o.roadY + o.h;
      if (r.pos.y > topY - 0.05) continue;   // 柱より上 (跳び越えている)
      const dx = r.pos.x - o.x, dz = r.pos.z - o.z;
      const dist = Math.hypot(dx, dz);
      const minD = RUNNER_R + o.r;
      if (dist >= minD) continue;
      let rx = dx, rz = dz;
      const rl = Math.hypot(rx, rz);
      if (rl > 0.001) { rx /= rl; rz /= rl; }
      else { rx = (r.pos.x - o.x) >= 0 ? 1 : -1; rz = 0; }   // 真ん中でも 安定した 側へ
      r.pos.x = o.x + rx * (minD + 0.02);
      r.pos.z = o.z + rz * (minD + 0.02);
      const pushV = 3.2 + o.h * 1.2;
      r.vel.x = rx * pushV;
      r.vel.z = rz * pushV;
      if (r.isPlayer && getShakeT && getShakeT() <= 0) addShake(0.12);
      // 押し出しの 手ごたえ (pushWall と 同じ 流儀): 接触点に 土 + 低い 押し音・
      //   クールダウン 0.35 s。
      if (getNow) {
        const now = getNow();
        if ((r._pushFxT ?? -1) <= now) {
          r._pushFxT = now + 0.35;
          fx.dust(o.x + rx * o.r, o.roadY + 0.4, o.z + rz * o.r, 3);
          if (r.isPlayer) audio.wallPush();
        }
      }
    }
  }

  return { hitSpinBars, hitPushWalls, hitSwingStones, hitPopPillars };
}