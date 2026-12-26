// バクの音の目印 (039): sim は変えない。S の状態を見て、替わった時に鳴らす。
// createBakuSfx({ audio }) → { on(s, S), tick(S, dt), reset() } (078a の形)。
//   ・fuse の始め (敵が walk → fuse): 「しゅーっ」(0.9 秒・小さく)
//   ・hot の後 (はじけた直後): 「ぴゅるるる」(sine 900 → 300Hz・0.7 秒・小さく)
//   ・chainEnd が出た時: 明るい 3 つの音
// boom は sim が S.sfx に出すので、ここは鳴らさない (audio.js が高く取る)。
// 覚え (fuseSeen・hotSeen・endSeen) はこの file の中 (078a)。
export function createBakuSfx({ audio }) {
  const fuseSeen = new Set();    // 「しゅーっ」を鳴らした敵の id
  const hotSeen = new Set();     // 「ぴゅるるる」を鳴らした爆発の物
  let endSeen = null;            // 鐘を鳴らした S.chainEnd の物

  // バクは S.sfx の名前を持たない (boom は audio.js)。常に false。
  function on(s, S) { return false; }

  function tick(S, dt) {
    if (S == null || S.phase !== 'play') return;
    // fuse の始め。
    const es = S.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.kind === 'baku' && e.st === 'fuse' && !fuseSeen.has(e.id)) {
        fuseSeen.add(e.id);
        audio.play('shuu', 0, e.x - S.player.x, e.z - S.player.z);
      }
    }
    // hot の後 (はじけた瞬間)。
    const bs = S.blasts;
    if (bs != null) {
      for (let i = 0; i < bs.length; i++) {
        const b = bs[i];
        if (b.done && b.type === 'hot' && !hotSeen.has(b)) {
          hotSeen.add(b);
          audio.play('pyuru', 0, b.x - S.player.x, b.z - S.player.z);
        }
      }
    }
    // 連鎖の終わり (明るい 3 つの音)。
    if (S.chainEnd != null && S.chainEnd !== endSeen) {
      endSeen = S.chainEnd;
      audio.play('chainend', 0);
    }
  }

  function reset() {
    fuseSeen.clear();
    hotSeen.clear();
    endSeen = null;
  }

  return { on, tick, reset };
}