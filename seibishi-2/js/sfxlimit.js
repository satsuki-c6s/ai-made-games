// 097d: 効果音の大きさをそろえる 2 つの決まり (js/audio.js の play の入口から呼ぶ)。
//   同じ名前の音は 0.12 秒の中で 3 つまで。4 つ目からは鳴らさない。
//   全部の名前を合わせて 0.1 秒の中で 8 つまで。9 つ目からは鳴らさない。
// 大事な音 (大物の登場・レベルアップ・合体・負け・勝ち・出来事の名前・体力が減った時)
//   は、いつでも鳴らす (上の 2 つの決まりで止めない)。
// 時刻は AudioContext の currentTime (秒)。three.js も DOM も使わない。
const SAME_WINDOW = 0.12;   // 同じ名前の窓 (秒)
const SAME_MAX = 3;         // 窓の中の同じ名前の上限
const ALL_WINDOW = 0.1;     // 全部の名前の窓 (秒)
const ALL_MAX = 8;          // 窓の中の全部の名前の上限

// 大事な音の表。k は js/audio.js の play() の名前 (sim の sfx と同じ)。
export const IMPORTANT = {
  alarm: 1,     // 大物の登場 (js/sim/boss.js)
  level: 1,     // レベルアップ
  fusion: 1,    // 合体
  win: 1,       // 勝ち
  lose: 1,      // 負け
  hurt: 1,      // 体力が減った時
  // 出来事の名前 (帯や大きな字と一緒に出る物)。
  march: 1, torokko: 1, twister: 1, partfall: 1, zap: 1, roller: 1,
  maigo: 1, housou: 1, fanwarn: 1, digwarn: 1, rollaim: 1, bigbeam: 1,
  wavewarn: 1,
};

export function createSfxLimit() {
  const same = new Map();   // 名前 → [鳴らした時刻] (古い順)
  const all = [];           // 全部の名の時刻 (古い順)

  // この音を鳴らしてよいか。鳴らした (または大事な音) なら時刻を覚えて true。
  function allow(k, now) {
    // 窓より古い時刻を捨てる。
    for (const [key, ts] of same) {
      while (ts.length && ts[0] <= now - SAME_WINDOW) ts.shift();
      if (ts.length === 0) same.delete(key);
    }
    while (all.length && all[0] <= now - ALL_WINDOW) all.shift();
    if (!IMPORTANT[k]) {
      const ts = same.get(k);
      if (ts && ts.length >= SAME_MAX) return false;
      if (all.length >= ALL_MAX) return false;
    }
    let ts = same.get(k);
    if (ts == null) { ts = []; same.set(k, ts); }
    ts.push(now);
    all.push(now);
    return true;
  }

  // 覚えを消す (必要なら。窓が短いので通常は要らない)。
  function reset() {
    same.clear();
    all.length = 0;
  }

  return { allow, reset };
}
