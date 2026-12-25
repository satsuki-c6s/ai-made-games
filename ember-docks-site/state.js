// state.js — 点検用の口 getState() の中身 (main.js の window.__game.getState が呼ぶ)。
// 回 23: 遊びの決まりを描画から分けた。このファイルは DOM も three も触らないので
// node でそのまま試せる (tools/state-check.mjs が全 phase の値を検証する)。
//
// 12 キーは RULES (G24 + G26 の追加) で凍結:
//   { phase, round, playerWins, botWins, timeLeft, hp, ammo, reserve, botsAlive,
//     map, maps, pos }
// G26: pos = プレイヤーの足もとの位置 { x, y, z } (単位 m)。階段の点検が
// "W を 4 秒押した後に pos.y が 0.5 m 以上上がったか" を 測るためにある。
// phase は 'title' | 'mapSelect' | 'play' | 'roundEnd' | 'gameOver' の 5 値
// (countdown は phase 'play' のうち countdownT > 0 で表す)。
export function readState(game, player, bots){
  return {
    phase: game.phase,
    round: game.round,
    playerWins: game.playerWins,
    botWins: game.botWins,
    // timeLeft は 0 未満にならないよう clamp する:
    // 時間切れの瞬間、stepPlay が dt を引いた後の値が -0.003 のような負の小数になりうる
    // (判定は引いた後)。HUD は 0:00 を出すので getState() も 0 と一致させる (回 23 の修正)。
    timeLeft: Math.max(0, game.timeLeft),
    hp: player.hp,
    ammo: player.ammo,
    reserve: player.reserve,
    botsAlive: bots.filter(b => b.alive).length,
    // G24: マップ。map = 今のマップの id (まだ遊んでいない時は null)。
    // maps = 選べるマップの id の配列 (例 ['harbor'])。配列はコピーして返す
    // (呼び出し側が書き換えても game.maps を壊さないため)。
    map: game.map || null,
    maps: Array.isArray(game.maps) ? game.maps.slice() : [],
    // G26: 足もとの位置 (entity.pos は 足の裏。地面より 下に ならないので
    // 負の値には ならない)。コピーして返す (state の 他の 配列/オブジェクトと 同じ 流儀)。
    pos: { x: player.entity.pos.x, y: player.entity.pos.y, z: player.entity.pos.z },
  };
}