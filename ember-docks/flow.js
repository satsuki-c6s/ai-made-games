// flow.js — ラウンドの流れ (状態機械)。純粋なロジック: DOM も three も触らない。
// 回 14: ラウンドの流れを仕上げた。
//   - 開始前の 3・2・1 の数え (countdown)。phase は RULES の 4 値のまま 'play' のまま数える
//   - ラウンドの終わりの表示 (どちらが取ったか + 理由) は onRoundEnd コールバックへ
//   - 先に 5 勝でゲームの終わり (onGameOver コールバックへ)
//   - やり直しは startGame() (Enter かクリックで main.js から呼ばれる)
// main.js は player/bots/world/effects/hud/audio と setScreen/onRoundEnd/onGameOver を
// 注入し、メインループから stepCountdown / stepPlay / stepRoundEnd / checkRoundEnd を呼ぶ。
export const ROUND_TIME = 100;       // 1分40秒
export const WINS_NEEDED = 5;        // 先に 5 ラウンド勝った方がゲームの勝ち
export const ROUND_END_DELAY = 3.2;  // ラウンド終了から次ラウンド/ゲーム終了までの秒数
export const COUNT_TIME = 3.0;       // 3・2・1 の数え: 1 数字 1 秒

export function createFlow(deps){
  const { player, bots, world, effects, hud, audio, pickups, stats, squad, setScreen, onRoundEnd, onGameOver } = deps;

  const game = {
    phase: 'title',        // 'title' | 'play' | 'roundEnd' | 'gameOver'
    round: 0,
    playerWins: 0,
    botWins: 0,
    timeLeft: ROUND_TIME,
    paused: false,
    roundEndT: 0,
    countdownT: 0,         // >0 のあいだは数え中 (phase は 'play' のまま)
    lastCountN: 0,         // 直前に出した数字 (同じ数字の再表示を防ぐ)
    lockGraceT: 0,         // pointer lock 要求の猶予 (main.js の一時停止判定が使う)
  };

  function startGame(){
    game.playerWins = 0;
    game.botWins = 0;
    game.round = 0;
    // 成績 (回 38 / I36): やり直しでは前のゲームの記録を残さない。
    // stats は注入されない場合もある (検査のスタブなど) なので guard 付き。
    if (stats) stats.resetGame();
    startRound();
  }

  function startRound(){
    game.round++;
    game.timeLeft = ROUND_TIME;
    game.phase = 'play';
    game.paused = false;
    game.countdownT = COUNT_TIME;
    game.lastCountN = 0;
    game.lockGraceT = 0.4; // ロック要求の猶予
    player.reset(world.playerSpawn.x, world.playerSpawn.z, world.playerSpawn.yaw);
    player.frozen = true;  // 数えの間: 動かない・撃たない (視点だけ動かせる)
    for (let i = 0; i < bots.length; i++){
      // ラウンド数をボットに渡す (回 26 / I24): ラウンドが進むと反応が速くなり、
      // 当たる率が上がる (難易度の中身は bots.js の diffParams。ラウンド 1 は最弱)
      bots[i].reset(world.botSpawns[i].x, world.botSpawns[i].z, game.round);
    }
    effects.clearAll();
    // 体力の箱 (回 29 / I27): ラウンドごとに全部再び出るところへ戻す
    if (pickups) pickups.reset();
    // 連携 (回 41 / I39): "誰が接触しているか" と "聞いた音" をラウンドごとにリセット
    if (squad) squad.reset();
    hud.show();
    hud.setCountdown(0);   // 前ラウンドの残像防止
    setScreen(null);
    // ラウンド開始の音は数えの終わり (stepCountdown) で鳴らす。ここではない。
    player.lock();
  }

  // 数えの 1 ステップ。phase==='play' && !paused && countdownT>0 のあいだに呼ぶ。
  // 数えが終わっていれば false を返す (そのフレームから通常プレイ)。
  function stepCountdown(dt){
    game.countdownT -= dt;
    const n = Math.ceil(game.countdownT);
    if (n !== game.lastCountN){
      game.lastCountN = n;
      if (n > 0){
        // 回 55 (I13 2 周目): ラウンド数も渡す (数字の上に "ラウンド N" のラベル)
        hud.setCountdown(n, game.round);
        audio.sfxCountTick(n);
      }
    }
    if (game.countdownT <= 0){
      hud.setCountdown(0);
      // "開始!" の表示 (回 55): 従来は数字が消えて終わりだったが、はじけて溶ける
      // 表示で "開始" を読ませる。showGo は古いスタブ (検査など) を壊さないため guard 付き。
      if (hud.showGo) hud.showGo();
      player.frozen = false;
      audio.sfxRoundStart();
      return false;
    }
    return true;
  }

  function stepPlay(dt){
    game.timeLeft -= dt;
  }

  // info (回 72 / I30 の 2 周目): 倒された表示の追加情報 { label, hits } | null。
  // reason は従来どおり (stats と検査が読む)。info は画面の章つき表示にだけ使う。
  function endRound(playerWon, reason, info = null){
    if (game.phase !== 'play') return;
    game.phase = 'roundEnd';
    game.roundEndT = ROUND_END_DELAY;
    if (playerWon) game.playerWins++; else game.botWins++;
    // ラウンドごとの勝ち負けを成績に積む (回 38 / I36)。
    // 理由はそのまま残す (結果の画面では勝ち負けだけ見せるが、記録は完全にする)。
    if (stats) stats.recordRound(playerWon, reason);
    hud.setCountdown(0);   // 安全: 数えの表示を残さない
    // 被弾の表示 (ビネット + 方角の弧) を消す (回 32): roundEnd のあいだ hud.update
    // が回らないため、残したままだと重ねの後ろに取り残る。死亡時の "誰に倒されたか"
    // はこのあとの理由文言 (checkRoundEnd) が担う。
    if (hud.clearDamage) hud.clearDamage();
    player.unlock();
    audio.sfxRoundEnd();
    setScreen('roundend');
    onRoundEnd(playerWon, reason, game.playerWins, game.botWins, info || null);
  }

  function checkRoundEnd(){
    if (game.phase !== 'play') return;
    if (game.countdownT > 0) return; // 数えの間は判定しない (誰も死んでいないはず)
    if (!player.alive){
      // 回 32 / I30: "どのボットに倒されたか" を理由に出す (player.killerLabel は
      // bots.js が damage() で渡したボットの表示名)。無ければ従来どおり 'やられた'。
      // 回 72 の 2 周目: そのボットから あたった発数 (hitsFromBot) も info で渡す
      // (roundEnd 画面の "このボットから N 発あたった" に使う)。
      let info = null;
      if (player.killerLabel){
        let hits = 0;
        const kb = player.killerBot;
        if (kb && player.hitsFromBot){
          const bi = kb.index;
          if (Number.isInteger(bi) && bi >= 0 && bi < player.hitsFromBot.length){
            hits = player.hitsFromBot[bi] || 0;
          }
        }
        info = { label: player.killerLabel, hits };
      }
      endRound(false, info ? info.label + ' に倒された' : 'やられた', info);
      return;
    }
    if (bots.every(b => !b.alive)) endRound(true, '敵ロボット全部倒した');
  }

  // ラウンド終了画面の秒読み。0 になったら次ラウンドかゲームの終わりへ。
  function stepRoundEnd(dt){
    game.roundEndT -= dt;
    if (game.roundEndT <= 0) finishRoundEnd();
  }

  function finishRoundEnd(){
    if (game.playerWins >= WINS_NEEDED || game.botWins >= WINS_NEEDED){
      // ゲームの終わり
      game.phase = 'gameOver';
      const won = game.playerWins >= WINS_NEEDED;
      setScreen('gameover');
      onGameOver(won, game.playerWins, game.botWins);
      if (won) audio.sfxGameWin(); else audio.sfxGameLose();
    } else {
      startRound();
    }
  }

  return { game, startGame, startRound, stepCountdown, stepPlay, endRound, checkRoundEnd, stepRoundEnd };
}