// 点検用の口 (RULES.md): window.__game の getState / debug。
// main.js が 1 度だけ作って渡す (毎コマの新しい物の確保なし・I15 の決まり)。
// getState は RULES の形をそのまま返す。debug は点検の道具だけが使う。
export function createGameApi({ state, gates, enemies, giants, boss, squad, ui, squadZ }) {
  function getState() {
    const sz = squadZ();
    return {
      phase: state.phase,
      stage: state.stage,
      stages: state.stages,
      soldiers: state.soldiers,
      squadX: state.squadX,
      distance: state.distance,
      stageLength: state.stageLength,
      gatesAhead: gates.ahead(sz),
      gateLog: state.gateLog,
      enemiesAlive: enemies.aliveCount(),
      enemyFocusX: enemies.focusX(sz),
      unitsOnScreen: squad.drawn() + enemies.drawn(),
      giantsAlive: giants.aliveCount(),
      giantsKilled: state.giantsKilled,
      bossHp: boss.active ? boss.hp : null,
      bossHpMax: boss.active ? boss.hpMax : null,
      kills: state.kills,
      coins: state.coins,
      startLevel: state.startLevel,
      powerLevel: state.powerLevel,
      priceStart: state.priceStart,
      pricePower: state.pricePower,
      timeSec: state.timeSec,
    };
  }

  function invincible(on) { state.invincible = !!on; }

  function bench(n) {
    // 味方と敵を半分ずつ、合わせて n 体を画面に出す (通常と同じ形と描き方)。
    // 守り (回 68): 有限でない n は 0、端数は切り捨て、上限は 1200+1200。
    // 点検は整数を渡すが、変な入力でも soldiers が NaN にならないようにする。
    const total = Number.isFinite(n) ? Math.max(0, Math.min(2400, Math.floor(n))) : 0;
    const allies = Math.floor(total / 2);
    const foes = total - allies;
    state.soldiers = allies;
    squad.setCount(allies, true);
    ui.countSprite.set(allies);
    enemies.clear();
    const sz = squadZ();
    // 涌ぶ距離は通常 wave と同じ帯 (main.js の updateRun の涌びの行と同じ)。
    // 3 周目 (回 82): 前は sz-12〜-37 に置いていたが、これは接触の半径
    // (群れの半径 + 0.4) の内かすぐ外で、bench して 2 秒もしないうちに
    // 触れ合いと弾で全部消えていた (点検で «画面の味方と敵 680»・
    // bench.png に敵が写らなかった)。通常の距離 (sz-58〜-82) なら
    // 計測の窓 (数秒) の間に画面に残り、60 fps が本当の 1,200 体分の
    // 重さで測られる。形と描き方は通常と変わらない (RULES)。
    let left = foes;
    while (left > 0) {
      const c = Math.min(left, 120);
      enemies.spawnWave(Math.random() * 6 - 3, c, sz - 58 - Math.random() * 24);
      left -= c;
    }
    enemies.update(0.001, state.timeSec, sz, state.squadX);
  }

  return { getState, debug: { invincible, bench } };
}