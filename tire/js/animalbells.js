// 場にいる動物の首の鈴 (A09 八周目・RULES 6「首に金色の鈴」・RULES 9「鈴」)。
// 七周目の sound.js の animalBell (位置へパンと遠さ) を、cool 付きで呼ぶ所が
// 無かった (backup の戻しで消えていた。round 39 の気づきと同じ)。ここで配線する。
// うるさくしない (RULES 9):
//   - 動く間だけ鳴らす (止まって草を食べる牛は鈴を振らない。vx !== 0)
//   - 20 m 以内だけ (遠い群れは sound.js の遠さでうすくなるので、床には出さない)
//   - 間隔は羊 1.6〜2.6 秒・牛 2.6〜3.5 秒。id ごとの式でずらすので群れが
//     同期して鳴らない (Math.random は使わない — sim と同じ流儀)
//   - 鳴き声の強みは animalBell の側が 0.012 以下に押さえてある
import { animalBell } from './sound.js';

const st = new Map(); // id -> { cool, gap, t }

export function animalBells(S, me, dt) {
  if (!S || S.phase !== 'play') return; // 遊びの中だけ (終わり・止めると鳴らない)
  for (const a of S.animals) {
    let e = st.get(a.id);
    // 新しい game (S.time が戻った) や新しい動物は作り直す
    if (!e || S.time < e.t - 1) {
      const gap = a.kind === 'sheep' ? 1.6 + (a.id % 5) * 0.25 : 2.6 + (a.id % 4) * 0.3;
      e = { cool: (a.id * 0.37) % gap, gap, t: S.time };
      st.set(a.id, e);
    }
    e.t = S.time;
    e.cool -= dt;
    if (e.cool > 0) continue;
    e.cool = e.gap;
    const dist = Math.hypot(a.x - me.x, a.d - me.d);
    if (dist < 20 && a.vx !== 0) animalBell((a.x - me.x) / 9, a.kind, dist);
  }
}
