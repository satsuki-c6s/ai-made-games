// 飛びつきの見せ場 (A05 十三周目): 見せ場の出来事を 1 か所に。
// しがみついた瞬間 (タイヤの後ろで草と土ぼこり)、引きはがされた瞬間
// (tire から遠い方へ投げ出しの絵のずれ + はがれの音)、終わりの画面の前の
// 1.6 秒の喜び (カメラが勝った人へ寄る)。
// sim の数と決まりには触らない: 絵のずれと出来事の検出だけ。投げ出しは
// position のずれ (sim の座標は動かさない)。プールは固定 (毎コマ新しい物を
// 作らない。RULES 11)。
import { ripSound } from './ripsound.js';

const YANK_T = 0.3;   // 投げ出しの秒数
const YANK_D = 0.8;   // 投げ出しの距離 (m。絵のずれだけ)
const CHEER_T = 1.6;  // 喜びの秒数 (終わりの画面の前)
const CAM_T = 0.6;    // カメラの寄りの秒数

const smooth = (x) => x * x * (3 - 2 * x);

export function createHighlight(getEnv) {
  let prevBy = -2;
  let cheerT = 0;
  const wx = { x: 0, y: 0, z: 0 }; // 勝った人の世界の場所 (scratch)
  const yank = [];
  for (let i = 0; i < 30; i++) yank.push({ t: 9, dx: 0, dy: 0, dz: 0 });

  function reset() {
    prevBy = -2;
    cheerT = 0;
    for (const y of yank) { y.t = 9; y.dx = y.dy = y.dz = 0; }
  }

  // 人まわしのあとに 1 回呼ぶ (game.js の draw)。出来事を検出して絵のずれを出す
  function frame(S, gy, dt) {
    const env = getEnv();
    const tire = S.tire;
    const by = tire.by;
    if (by !== prevBy) {
      if (by >= 0 && env) {
        // しがみついた瞬間: タイヤの後ろで草と土ぼこり (つかまったのが遠くから読める)
        const p = S.people[by];
        if (p) {
          env.crowdFx.grassBurst(p.x, gy(p.d), -p.d);
          env.crowdFx.puff(p.x, gy(p.d), -p.d, 3);
        }
      } else if (by === -1 && prevBy >= 0) {
        // 引きはがされた瞬間: 投げ出しの絵のずれ + はがれの音
        const p = S.people[prevBy];
        const me = S.people[0];
        if (p) {
          const y = yank[prevBy];
          y.t = 0;
          const sx = p.x - tire.x, sd = p.d - tire.d;
          const l = Math.hypot(sx, sd) || 1;
          y.dx = (sx / l) * YANK_D;        // tire から遠い方へ
          y.dz = (sd / l) * YANK_D * 0.6; // しかも後ろへ (引きはがしの勢い)
          y.dy = 0.22;
        }
        ripSound(p && me ? (p.x - me.x) / 9 : 0, p ? Math.abs(p.d - me.d) : 0);
      }
      prevBy = by;
    }
    // 投げ出しのずれ: 0.3 秒の放物線 (0 → 1 → 0)。収まったら正しい場所へ戻す
    for (let i = 0; i < yank.length; i++) {
      const y = yank[i];
      if (y.t >= YANK_T) continue;
      y.t += dt;
      const p = S.people[i];
      const c = env && env.crowd[i];
      if (!p || !c) continue;
      if (y.t >= YANK_T) { c.parts.person.position.set(p.x, gy(p.d), -p.d); continue; }
      const w = Math.sin(Math.PI * (y.t / YANK_T));
      c.parts.person.position.set(p.x + y.dx * w, gy(p.d) + y.dy * w, -p.d + y.dz * w);
    }
  }

  // 終わりの画面の前の 1.6 秒の喜び。喜びがあれば true を返す (game.js が
  // screen を 'cheer' にする)。負けには喜びが無い (false)
  function begin(S, gy) {
    if (S.phase !== 'win') return false;
    const p = S.people[S.winner];
    if (!p) return false;
    wx.x = p.x; wx.y = gy(p.d) + 1.0; wx.z = -p.d;
    cheerT = CHEER_T;
    return true;
  }

  function update(dt) {
    if (cheerT > 0) cheerT -= dt;
    return cheerT <= 0;
  }

  // カメラの寄り: 今のカメラ (pose) から 0.6 秒かけて勝った人の 2.2 横・
  // 1.1 上・3.0 後ろへ。見上げる形で勝った人を見せる (十三周目)
  function celebCamera(camera, pose) {
    if (cheerT <= 0) return;
    const k = smooth(Math.min(1, (CHEER_T - cheerT) / CAM_T));
    camera.position.set(
      pose.px + (wx.x + 2.2 - pose.px) * k,
      pose.py + (wx.y + 1.1 - pose.py) * k,
      pose.pz + (wx.z + 3.0 - pose.pz) * k);
    camera.lookAt(
      pose.tx + (wx.x - pose.tx) * k,
      pose.ty + (wx.y - pose.ty) * k,
      pose.tz + (wx.z - pose.tz) * k);
  }

  return { frame, begin, update, celebCamera, reset };
}
