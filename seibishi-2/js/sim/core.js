// createSim だけ: S を作る・ctx を作る・step の順 (RULES 11)。計算は純粋に。
// three.js・DOM・時計・Math.random 禁止。
// 002 で crowd.js・spawn.js・kills.js・level.js に分けた。計算の順と中身は変えない。
import {
  DT, PLAYER, NEEDS, BOX_TIMES, makeRng, clamp, sfx,
} from './data.js';
import { KINDS } from './kinds/index.js';
import { TOOL_NAMES, toolTick } from './tools/index.js';
import { fusionTick } from './fusions/index.js';   // 089: 工具の合体
import { fxTick } from './fx.js';
import { screwTick } from './screws.js';
import { separate, teleportFar } from './crowd.js';
import { spawnEnemy, spawnTick, placeFirst, countPast } from './spawn.js';
import { killSweep, contact } from './kills.js';
import { blastTick } from './blast.js';
import { levelTick, choose } from './level.js';
import { getStage } from './stages/index.js';
import { itemTick } from './items/index.js';
import { eventTick } from './events/index.js';
import { onAir } from './events/housou.js';   // 087a: 場内放送の効き目
import { marchMove, marchSweep } from './events/march.js';
import { markTick } from './marks.js';
import { rivetTick } from './rivets.js';

export function createSim(seed = 1, start = {}) {
  const rng = makeRng(seed);
  const t0 = start.time || 0;
  const stage = getStage(start.stage);   // 場所 (無ければ yard)。ctx.stage に置く (005)。

  // 工具の段。始めは「ねじ飛ばし」の 1 段だけ。start.tools で上書き(点検用)。
  const tools = { neji: 1, spana: 0, den: 0, drone: 0, jisyaku: 0, tekkotsu: 0 };
  if (start.tools) {
    for (const k of TOOL_NAMES) {
      if (typeof start.tools[k] === 'number') tools[k] = clamp(Math.round(start.tools[k]), 0, 5);
    }
  }
  const maxHp = start.maxHp || PLAYER.maxHp;

  const S = {
    phase: 'play',                    // 'play' | 'choice' | 'win' | 'lose'
    time: t0,
    hp: start.hp != null ? start.hp : maxHp,
    maxHp,
    inv: 0,                           // 無敵の残り秒(点滅は描画側が使う)
    level: 1,
    exp: 0,                           // 集めたねじ
    need: NEEDS[0],                   // 次のレベルに要るねじ
    score: 0,
    kills: 0,
    // 031: stage.start があればそこに主人公を置く (無ければ従来どおり 0, 0)。
    player: { x: stage.start ? stage.start.x : 0, z: stage.start ? stage.start.z : 0, r: PLAYER.r },
    tools,
    enemies: [],                      // 生きている敵だけ
    screws: [],                       // 地面のねじ { x, z, n }
    boxes: [],                        // 修理箱 { x, z }
    choices: null,                    // 3 択の間だけ 3 つ
    spawned: { koro: 0, hane: 0, gotsu: 0, don: 0, mid: 0, last: 0, ikari: 0 },
    killsBy: { neji: 0, spana: 0, den: 0, drone: 0, jisyaku: 0, tekkotsu: 0 },
    // 描画のために足した物(RULES 11 の字段以外)。計算の決まりは変えない。
    shots: [],                        // 飛ぶねじ { x, z, vx, vz, r, dmg, life, left, src }
    face: { x: 0, z: 1 },             // 主人公の向きの目印(描画用)
    spanaAngle: 0,                    // 回るスパナ的角度(描画用)
    denFx: null,                      // 電撃の光 { pts, t, seed }(描画用)
    droneFx: null,                    // 溶接の帯 { angles, len, width, t }(描画用)
    magFx: null,                      // 磁石の輪の広がり { t }(描画用)
    drops: [],                        // 落ちる鉄骨の狙い { x, z, t, r, dmg }
    dust: [],                         // 鉄骨の土けむり { x, z, r, t }(描画用)
    parts: [],                        // 倒した時の部品 { x, y, z, vx, vy, vz, k, rot, rv, t }(描画用)
    pops: [],                         // 倒した時の はじける光 { x, z, r, kind, t, t0 }(016。描画用)
    screwPops: [],                   // 017a: 大きいねじの取り数の表示 { n, t }(描画用。4 個まで)
    sparks: [],                       // 倒した時の小さな火花 { x, y, z, vx, vy, vz, t, s }(描画用)
    killRings: [],                    // まとめて倒した時の衝撃の輪 { x, z, t, t0, n, boss }(描画用)
    shakeT: 0,                        // 画面がゆれる残り秒(描画用)
    fxSeed: 0,                        // 電撃のぎざぎざの種(描画用)
    winning: false,                   // 大かまど倒した後の残り敵のはじけ時(RULES 8)
    winT: 0,                          // 勝ちの画面まで 2.5 秒の残り
    bossBanner: null,                 // 大物が出る時の名前 { name, t }(描画用)
    sfx: [],                          // 音の目印 { k, n }(RULES 10。main.js が空にして鳴らす)
    stage: stage.id,                  // 今の場所の id (005)
    items: [],                        // 地面のアイテム { id, x, z, t }(005)
    effects: [],                      // 効いているアイテム { id, t, dur }(005)
    crates: [],                       // 降りてくる箱 { id, item, x, z, fall, t }(036)
    itemTake: null,                   // アイテムを取りの字 { id, name, note, t }(036)
    pumpFx: null,                     // 押し出しポンプの輪の絵 { x, z, t, r }(036)
    event: null,                      // 今の出来事 { id, name, phase, t, dur }(005)
    marks: [],                        // 床の予告 { shape, x, z, r, x2, z2, w, t, dur }(005)
    // 019: 敵の出方の波。spawnTick が毎刻み書き換える (新品は作らない)。
    // on: 押しよせる最中か。n: 何回目か (外の時は 0)。t: 今の区切りの中の秒。
    surge: { on: false, n: 0, t: 0 },
    // 031a 「残業」: 敵の速さの掛け数。340 秒前まではいつも 1。
    // 340 秒からは 10 秒ごとに 0.10 ずつ増える (2.4 まで)。敵の動きと触れた時の減りにだけ掛ける。
    rush: 1,
  };

  // 038: バクと爆発。extra のある場所 (港) だけこの字段を足す。庭は従来どおり。
  if (stage.extra) {
    S.spawned.baku = 0;
    S.blasts = [];                        // 爆発 { x, z, r, dmg, type, wait, chain, done, t }
    S.blastKills = 0;                    // 爆発で倒した数
    S.bestChain = 0;                     // 続けてはじけた一番多い数
    S.chain = { n: 0, t: 0 };            // 今のはじけ連鎖 { n, t }
    S.chainEnd = null;                   // 連鎖が終わった時の字 { n, t }(描画用)
    S.rivetKills = 0;                    // 056: ビスのびょうで直した数 (bis のみの場所)
  }

  // 刻みごとの内部状態。createSim で 1 回だけ作り、ctx として各関数に渡す (002)。
  const acc = { koro: 0, hane: 0, gotsu: 0, don: 0 };   // 出す数の足し算
  // 038: extra のある場所だけ。054: extra の全部の種 (baku・bara…) を 1 回だけ並べる。
  const extraKinds = stage.extra ? Object.keys(stage.extra) : null;
  if (extraKinds) for (let i = 0; i < extraKinds.length; i++) acc[extraKinds[i]] = 0;
  // 工具の待ち時間。数は tools/index.js の wait が、無ければ工具の first から
  // 初始化する (004。ここで先に並べる必要は無い)。
  const cds = {};
  const ctx = {
    S, rng, cds, acc, t0,
    stage,                             // 今の場所 (005)
    nextId: 1,
    summons: 0,                        // 大かまどの呼びコロ (敵のループの後に出す)
    evDone: {},                        // 始めた出来事の id (005)
    evPlan: null,                      // 040: 各時刻に何が来るかの計画 (stage.events のある時だけ)
    evIdx: 0,                          // 040: 次の時刻の番地
    evWait: 0,                         // 040: 次を待つ残り秒 (最後の大物が出ている時)
    boxIdx: BOX_TIMES.filter((t) => t <= t0).length,   // 過ぎた修理箱は出さない
    // 017a: ねじのまとめ (js/sim/screws.js の mergeScrews) が使う数と表。使い回す。
    mergeN: 0,
    mergeCells: new Map(),
    mergePool: [],
    surgeN: -1,                       // 019: 音ならした波の番号 (spawn.js の surgeTick が使う)
    extraKinds,                       // 054: extra の種の名前 (無ければ null)。spawn.js が使う
  };

  stage.init(ctx);   // 場所だけの仕掛け (庭は何もしない。005)。

  // start.time で始める時、過ぎた時刻の出現数は表から計算する(敵は置かない)。
  if (t0 > 0) countPast(ctx);
  // 始まった時だけ、主人公から 9 の輪にコロ 8 体を置く。
  if (t0 === 0) placeFirst(ctx);

  S.step = step;
  S.choose = (i) => choose(ctx, i);

  function step(dx, dz) {
    if (S.phase !== 'play') return;   // 'play' の時だけ進む
    const dt = DT;
    // 1) 時計
    S.time += dt;
    // 031a 「残業」: 逃げ続けて決着しない様に、340 秒から敵が急ぎはじめる。
    // 1 から 1.1 になった時だけ、工場のベルを 1 回鳴らす (sfx の目印)。
    const prevRush = S.rush;
    S.rush = S.winning ? 1
      : S.time < 340 ? 1
      : Math.min(2.4, 1 + 0.10 * (1 + Math.floor((S.time - 340) / 10)));
    if (prevRush <= 1 && S.rush > 1) sfx(S, 'rush');
    // 2) 主人公(8 方向。斜めも同じ速さ。離すとすぐ止まる)
    const len = Math.hypot(dx, dz);
    if (S.ride) {
      // 052: フォークリフトに乗っている間: 速さは 1.6 倍、向きは 1 秒に 5 ラジアン
      // までしか変わらない。止まる入力の時も、最後の向きへ半分の速さで進み続ける。
      const ride = S.ride;
      let tx = ride.x, tz = ride.z;
      if (len > 0) {
        tx = dx / len; tz = dz / len;
        const cross = ride.x * tz - ride.z * tx;
        const dot = ride.x * tx + ride.z * tz;
        const maxTurn = 5 * dt;
        const ang = Math.atan2(cross, dot);
        if (Math.abs(ang) > maxTurn) {
          const ph = ang > 0 ? maxTurn : -maxTurn;
          const c = Math.cos(ph), s = Math.sin(ph);
          const nx = ride.x * c - ride.z * s;
          const nz = ride.x * s + ride.z * c;
          ride.x = nx; ride.z = nz;
        } else {
          ride.x = tx; ride.z = tz;
        }
      }
      const rsp = len > 0 ? PLAYER.speed * 1.6 : PLAYER.speed * 0.8;
      S.player.x += ride.x * rsp * dt;
      S.player.z += ride.z * rsp * dt;
      stage.edge(ctx, S.player, S.player.r, false);
      S.face.x = ride.x; S.face.z = ride.z;
    } else if (len > 0) {
      dx /= len; dz /= len;
      S.player.x += dx * PLAYER.speed * dt;
      S.player.z += dz * PLAYER.speed * dt;
      stage.edge(ctx, S.player, S.player.r, false);
      S.face.x = dx; S.face.z = dz;
    }
    if (S.inv > 0) S.inv = Math.max(0, S.inv - dt);
    if (S.shakeT > 0) S.shakeT = Math.max(0, S.shakeT - dt);
    if (S.bossBanner && (S.bossBanner.t -= dt) <= 0) S.bossBanner = null;
    fxTick(S, dt);   // 部品と火花の動き(描画の目印だけ)
    stage.tick(ctx, dt);   // 場所だけの仕掛け(庭は何もしない。005)
    eventTick(ctx, dt);    // 出来事 (events の表が無い場所だけ何もしない)
    markTick(S, dt);       // 床の予告の t(005)
    // 勝ちの時: 残りの敵が次々にはじけ(1 刻み 2 体まで)、2.5 秒後に勝ちの画面(RULES 8)。
    if (S.winning) {
      let n = 0;
      // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
      for (let i = 0; i < S.enemies.length; i++) {
        const e = S.enemies[i];
        if (n < 2) {
          e.hp = 0; n++;
          // A11 3 周目: はじける敵 1 体ごとに小さい衝撃の輪 (連鎖が一眼で読める)。
          // 乱数は消費しない (乱数列はズレない)。view の上限 (12) に合わせる。
          S.killRings.push({ x: e.x, z: e.z, t: 0.28, t0: 0.28, n: 2, boss: 0 });
        }
      }
      if (S.killRings.length > 12) S.killRings.splice(0, S.killRings.length - 12);
      killSweep(ctx);
      S.winT -= dt;
      if (S.winT <= 0) { S.phase = 'win'; S.score += S.hp * 20; }
      return;
    }
    // 3) 敵を出す
    spawnTick(ctx, dt);
    // 4) 敵が動く(動きは kinds/<種>.js の move。大かまどは ctx.summons に呼ぶ数を足す)
    ctx.summons = 0;
    // 050: 非常ベル — S.freeze > 0 の間、普通の敵 (行進の物もバクも) は動かない。
    // 大物 (boss) だけ dt を半分にする。出たばかりの敵も同じ決まりで止まる。
    const frozen = (S.freeze || 0) > 0;
    // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。順は従来と同じ。
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (e.hitT > 0) e.hitT = Math.max(0, e.hitT - dt);   // 当たった白光りの残り秒
      // 052: はね飛ばされた敵 (flyT > 0) は、自分では動かない。flyX/flyZ で飛ぶ。
      // flyT が 0 になったら stage.edge (港では海の上なら落ちる)。ほかの敵と
      // 押し合わないのは separate が、主人公に当たらないのは contact が見る。
      if (e.flyT > 0) {
        e.x += e.flyX * dt;
        e.z += e.flyZ * dt;
        e.flyT -= dt;
        if (e.flyT <= 0) { e.flyT = 0; stage.edge(ctx, e, e.r, true); }
        continue;
      }
      if (frozen && !KINDS[e.kind].boss) continue;         // 050: 普通の敵は動かない
      // 040: 行進の敵は KINDS の move を呼ばない (z += dir × 5.5 × dt。x は元の列へ戻る)。
      if (e.march) marchMove(e, dt);
      // 031a: 残業の掛け数は敵の動き (KINDS の move) にだけ掛ける。
      // 050: ベルが鳴っている間、大物は dt を半分にする。
      // 087a: 場内放送 'rest' — 普通の敵の動く速さは 0.45 倍 (大物はそのまま)。
      else {
        let edt = dt * S.rush * (frozen ? 0.5 : 1);
        if (!KINDS[e.kind].boss && onAir(S, 'rest')) edt *= 0.45;
        KINDS[e.kind].move(ctx, e, edt);
      }
    }
    marchSweep(ctx);   // 040: 反対の端を 3 メートルすぎた行進の敵は静かに消える
    // 大かまどの呼びコロ(全部の敵が動いた後。5:00 より後は ×2.4。spawnEnemy が表から決める)。
    for (let i = 0; i < ctx.summons; i++) spawnEnemy(ctx, 'koro');
    separate(ctx);
    teleportFar(ctx);
    // 5) 工具
    // 050: 予備電池 — 工具の計算に渡す dt を S.haste 倍にする (撃つ間・回る速さ・飛ぶ速さ)。
    // 主人公の動き・敵・ねじには掛けない。
    // 087a: 場内放送 'tool' — 工具の間の時間が 0.6 倍 (時計を 1 / 0.6 倍で進める)。
    toolTick(ctx, dt * (S.haste || 1) * (onAir(S, 'tool') ? 1 / 0.6 : 1));
    fusionTick(ctx, dt);   // 089: 合体工具 (工具の後。S.fusions が無ければ何もしない)
    blastTick(ctx, dt);   // 038: 爆発 (工具の後・killSweep の前。庭は S.blasts が無いので何もしない)
    rivetTick(ctx, dt);   // 056: ビスのびょう (killSweep の前。庭は S.rivets が無いので何もしない)
    killSweep(ctx);
    // 6) 触れた時の減り
    contact(ctx);
    itemTick(ctx, dt);   // アイテム (096c: 庭にも items の表が有る。null の場所だけ何もしない)
    // 7) ねじと箱
    screwTick(ctx, dt);
    // 8) 勝ち負け(同じ刻みで両方なら勝ち)
    // A14 3 周目: .some() は毎コマ新品のクロージャを作る。索引ループにする (順も同じ)。
    if (!S.winning && S.spawned[stage.last] > 0) {
      let hasLast = false;
      for (let i = 0; i < S.enemies.length; i++) {
        if (S.enemies[i].kind === stage.last) { hasLast = true; break; }
      }
      if (!hasLast) { S.winning = true; S.winT = 2.5; S.rush = 1; }   // 031a: 決着後は残業をやめる
    }
    if (S.winning) return;
    if (S.hp <= 0) { S.hp = 0; S.phase = 'lose'; return; }
    // 9) レベル
    levelTick(ctx);
  }

  return S;
}