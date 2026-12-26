// 毎コマの音の目印 (051e): js/view.js の sync が毎コマ呼ぶ。sim は変えない。
// 予備電池 (S.effects に id が battery の物) が出た時「ウィーンとパチッ」、
// 効き終わり (消えた時) に低い音。音のかたちは js/audio-items.js が鳴らす。
// 051f: 吸い寄せ缶と金のねじ (S.itemTake が新しくなった刻み) もここで鳴らす。
// 051g: 非常ベル (S.effects に id が bell の物) が出た時「ジリリリ」もここで。
// 051h: 鉄かぶと (S.guard が増えた刻み = 取った時) に「カン」もここで。
//   (防いだ時の「カーン」は sim の guardHit が sfx 'clang' として出す。)
// play は js/audio.js の createAudio が setSoundPlay で登録する (main.js は触らない)。
// 051i: js/main.js の frame() の音の所を、動きを変えずにそのまま引っことした。
// 078a: 種ごとの音は js/sounds/index.js の表に集めた。ここは表を for で回して
//   作る・毎コマよぶ・やり直しの時に reset するだけで、新しい音を足す時に
//   この file をさわらない。種ごとの「覚え」もそれぞれの音の file の中。
import { hordePressure, hordeDir, stepInterval, stepIntensity, STEP_MIN } from './footsteps.js';
import { isBoss } from './sim/kinds/roles.js';   // 043b: 大物の見分けは 1 か所から
import { SOUNDS } from './sounds/index.js';      // 078a: 種ごとの音の表

let _play = null;
let _on = false;   // 前に見た時 battery が効いていたか
let _bellOn = false;   // 前に見た時 bell が効いていたか (051g)
let _S = null;     // 前に見た S (新しい game や始めの画面では鳴らさない)
let _takeId = null;   // 前に見た S.itemTake の id (051f)
let _takeT = -1;      // 前に見た S.itemTake の t (051f)
let _guard = -1;      // 前に見た S.guard (051h。-1 = まだ見ていない)
let _rideOn = false;  // 前に見た時 S.ride が有ったか (053b)
let _rideX = 0, _rideZ = 0, _rideT = -1;   // 走る音の速さの計算 (053b)

export function setSoundPlay(fn) { _play = fn; }

export function soundFrameTick(S) {
  if (S == null) {
    if (_rideOn && _play != null) _play('liftrideoff', 0, 0, 0);   // 053b: 走る音を止める
    _on = false; _bellOn = false; _S = null; _takeId = null; _takeT = -1; _guard = -1;
    _rideOn = false; _rideT = -1;
    return;
  }
  if (S !== _S) {
    if (_rideOn && _play != null) _play('liftrideoff', 0, 0, 0);   // 053b: S が替わったら走る音を止める
    _S = S; _on = false; _bellOn = false; _takeId = null; _takeT = -1; _guard = -1;
    _rideOn = false; _rideT = -1;
  }   // S が替わったら鳴らさずに見直す
  let on = false;
  let bell = false;   // 051g
  const fx = S.effects;
  if (fx != null) {
    for (let i = 0; i < fx.length; i++) {
      if (fx[i].id === 'battery') on = true;
      else if (fx[i].id === 'bell') bell = true;
    }
  }
  if (_play != null && on !== _on) {
    // 電池は主人公の所にある為、パンは無し (dx・dz は 0)。
    if (on) _play('battery', 0, 0, 0);
    else _play('batteryend', 0, 0, 0);
  }
  _on = on;
  // 051g: 非常ベルが出た時だけ「ジリリリ」(出た所は主人公の所。パンは無し)。
  if (_play != null && bell && !_bellOn) _play('bell', 0, 0, 0);
  _bellOn = bell;

  // 051f: 吸い寄せ缶と金のねじ。S.itemTake が新しくなった刻み (t が上がり直す
  //   or id が替わる) だけ鳴らす (音のかたちは js/audio-items.js)。
  const it = S.itemTake;
  if (it != null && (it.id !== _takeId || it.t > _takeT)) {
    if (_play != null) {
      if (it.id === 'magcan') _play('magcan', 0, 0, 0);
      else if (it.id === 'goldscrew') _play('goldscrew', 0, 0, 0);
    }
  }
  _takeId = it != null ? it.id : null;
  _takeT = it != null ? it.t : -1;

  // 051h: 鉄かぶと。S.guard が増えた刻み (取った時) だけ「カン」
  //   (かぶとの上から落ちる絵は js/view/items/helmet.js が描く)。
  const gd = S.guard || 0;
  if (_play != null && _guard >= 0 && gd > _guard) _play('helmet', 0, 0, 0);
  _guard = gd;

  // 053b: フォークリフトの走る音。乗っている間、速さ (0〜1) を少し渡して
  //   上下させる (音の形は js/audio-items.js の liftride)。終わり (liftend) は
  //   sim の sfx が鳴らす為、ここでは S が替わった時などの止め方だけ見る。
  const riding = !!S.ride;
  if (riding) {
    const t = S.time || 0;
    if (_rideOn && _rideT >= 0) {
      const dt = t - _rideT;
      if (dt > 0.001 && _play != null) {
        const sp = Math.hypot(S.player.x - _rideX, S.player.z - _rideZ) / dt;
        _play('liftride', Math.min(1, sp / 8), 0, 0);
      }
    }
    _rideX = S.player.x; _rideZ = S.player.z; _rideT = t;
  } else if (_rideOn) {
    if (_play != null) _play('liftrideoff', 0, 0, 0);
  }
  _rideOn = riding;
}

// 051i: frame() の音の所のまとめ。js/main.js から引っことしただけ (動き・音・計算は変えない)。
// createSoundFrame({ audio, getMusic, getPortAmb, stagePick }) → { update(sim, screen, now, dtReal), reset() }
export function createSoundFrame({ audio, getMusic, getPortAmb, stagePick }) {
  // 078a: 種ごとの音は js/sounds/index.js の表から作る (1 行 = 1 file)。
  const parts = [];
  for (let i = 0; i < SOUNDS.length; i++) parts.push(SOUNDS[i]({ audio }));
  const seenCrates = new Set(); // 037: 「ぴゅー」を鳴らした箱の id (降り始めた刻みだけ)
  let lastStep = 0;           // 群れの足音を鳴らした時刻 (秒。A13)
  let marchWhT = 0;           // 041: 大行進の笛を鳴らした間隔 (1.2 秒ごと)
  const DIRV = { x: 0, z: 0 }; // 足音をパンする向き (A13 5 周目。使い回し)

  function update(sim, screen, now, dtReal) {
    const music = getMusic();
    const portAmb = getPortAmb();

    // 音の目印を鳴らす (RULES 10)。sim は純粋なので、鳴らすのはここだけ。
    // 目印の x・z (出来事の場所) を主人公からのずれにして渡す (左右のパン。A02 3 周目)。
    if (sim && sim.sfx && sim.sfx.length > 0) {
      // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
      const evs = sim.sfx;
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        // 078a: 表を回して、自分の音を鳴らす file に聞く (無ければ audio.js へ)。
        let handled = false;
        for (let j = 0; j < parts.length && !handled; j++) {
          const p = parts[j];
          if (p.on) handled = p.on(ev, sim);
        }
        if (!handled) {
          audio.play(ev.k, ev.n,
            ev.x != null ? ev.x - sim.player.x : undefined,
            ev.z != null ? ev.z - sim.player.z : undefined);
        }
        // 大事な効果音 (大物の警報・まとめて・落ちる鉄骨) の時、曲を稍々下げる (018)。
        if (music && (ev.k === 'alarm' || ev.k === 'matomete' || ev.k === 'zun')) music.setDuck();
      }
      evs.length = 0;
    }

    // 037: 箱が降り始めた時に小さな「ぴゅー」(view は音を鳴らさない為、ここで鳴らす)。
    if (sim && sim.phase === 'play') {
      const cs = sim.crates;
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        if (c.fall > 0 && !seenCrates.has(c.id)) {
          seenCrates.add(c.id);
          audio.play('crate', 0, c.x - sim.player.x, c.z - sim.player.z);
        }
      }
    }

    // 078a: 種ごとの毎コマの目印 (バク・バラ・ビス・モグ・ボンベ・動く床・
    //   送風口・ナオの覚えは、それぞれの音の file の中)。
    if (sim) {
      for (let j = 0; j < parts.length; j++) {
        const p = parts[j];
        if (p.tick) p.tick(sim, dtReal);
      }
    }

    // 041: 大行進か (笛のくり返しかた・曲の小太鼓・床の印は view が見る)。
    const isMarch = !!(sim && sim.phase === 'play' && sim.event != null &&
      sim.event.id === 'march' && sim.event.phase === 'on');
    // 041: 行進の笛「ピッ、ピッ、ピッピッピッ」は行進の間 1.2 秒ごとにくり返す。
    //   主人公からの x ずれを dx として渡し、遠くなると小さく (mkBus の距離減衰)。
    if (isMarch) {
      marchWhT -= dtReal;
      if (marchWhT <= 0) {
        marchWhT += 1.2;
        audio.play('march', 0, sim.event.x - sim.player.x, 0);
      }
    } else {
      marchWhT = 0;
    }

    // 曲 (018): 毎コマ update。大物は敵の種から見る (mid・last)。
    if (music) {
      const actx = audio.getContext();
      if (actx) {
        let bossOn = false;   // 043b: 見分けは roles.js の isBoss (局変数名とぶつかる為 bossOn)
        if (sim && sim.phase === 'play') {
          const es = sim.enemies;
          for (let i = 0; i < es.length; i++) {
            if (isBoss(es[i].kind)) { bossOn = true; break; }
          }
        }
        music.update(actx.currentTime, {
          screen: screen === 'paused' ? 'play' : screen,
          time: sim ? sim.time : 0,
          boss: bossOn,
          march: isMarch,   // 041: 大行進の間は小太鼓「タンタカタン」を重ねる
          stage: sim ? sim.stage : stagePick.id,   // 045: 今の場所の id で曲を選ぶ
        });
        // 045: 港のまわりの音 (波とかもめ)。港の遊びの画面の時だけ。
        if (portAmb) {
          portAmb.update(actx.currentTime, {
            on: screen === 'play' && !!sim && sim.stage === 'port',
            playerX: sim ? sim.player.x : 0,
          });
        }
      }
    }

    // 群れの足音 (A13): 近い敵が多いほど速く・強く低い音が鳴る。
    // 鳴らす間隔は js/footsteps.js の純粋な計算。デモ (始めの画面) では鳴らさない。
    if (screen === 'play' && sim && sim.phase === 'play') {
      const t = now / 1000;
      const c = hordePressure(sim);
      // A13 5 周目: 間隔に少しゆらぎ (機械的でない歩み) と、近い群れの方へのパン。
      if (c >= STEP_MIN && t - lastStep >= stepInterval(c) * (0.88 + 0.24 * Math.random())) {
        lastStep = t;
        const dir = hordeDir(sim, DIRV);
        audio.play('horde', stepIntensity(c),
          dir ? dir.x : undefined, dir ? dir.z : undefined);
      }
    }
  }

  function reset() {
    seenCrates.clear();   // 037: 箱の「ぴゅー」の覚えをリセット
    marchWhT = 0;         // 041: 行進の笛の間隔をリセット
    // 078a: 種ごとの覚え (バク・バラ・ビス・モグ・ボンベなど) はそれぞれの
    //   file の reset が消す。
    for (let j = 0; j < parts.length; j++) {
      const p = parts[j];
      if (p.reset) p.reset();
    }
  }

  return { update, reset };
}