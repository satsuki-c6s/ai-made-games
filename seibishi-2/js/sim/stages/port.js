// 港の岸壁 (031): 計算だけ (絵は次の回)。庭 (yard.js) は 1 字も変えない。
// 右の端 (x > 22) は海。普通の敵だけが海へ落ち、落ちた敵は S.kills に入る。
// 40 秒ごとに大波が来て、みんなを右 (海の方) へ押す。
import { clamp, SEGMENTS, sfx } from '../data.js';
import { KINDS } from '../kinds/index.js';
import { dropScrew } from '../kills.js';
import { countFixed } from '../fixed.js';   // 096e: 直した数の集計 (js/sim/fixed.js)

const HALF = { x: 31, z: 31 };
const SEA = 22;          // 岸のふち。ここより右 (x > 22) が海
const LEFT = -16;        // 左のはし (コンテナの壁)。港は横 38・たて 62
const PERIOD = 40;       // 大波は 40 秒ごと (S.time が 40・80・120… で岸へ着く)
const WARN = 2;          // 着く 2 秒前からおそれる
const FRONT_V = 26;      // 波の先頭の速さ (1 秒に 26 メートル)
const X0 = -20, X1 = 26; // 先頭の通り道
const PUSH_T = 0.6;      // 押す力の続き (秒)
const V_ENEMY = 26.7;    // 普通の敵の最大の速さ (合わせて 8 メートル)
const V_PLAYER = 10.7;   // 主人公 (合わせて 3.2 メートル)
const V_BOSS = 2.7;      // 大物 (合わせて 0.8 メートル)
const FALL_T = 1.4;      // 落ちた絵の残り秒
const FALLS_MAX = 40;

// 普通の敵: KINDS にあり、大物でない。海へ出られるのはこれだけ。
function normalEnemy(o) {
  return o.kind != null && KINDS[o.kind] != null && !KINDS[o.kind].boss;
}

export default {
  id: 'port', name: '港の岸壁',
  half: HALF,
  waves: SEGMENTS,
  mid: 'dekakoro', last: 'ikari',   // 042: 港の最後の大物は大いかり。073: 途中はでかコロ (庭は従来どおりつかみクレーン)
  tail: { koro: 1.6, hane: 0.4, max: 30 },   // 096: 5:00 の後の小さな群れ (最後の大物が場にいる間だけ)
  items: { pump: 3, battery: 2, magcan: 2, bell: 2, helmet: 2, goldscrew: 1, lift: 2 },   // 050 → 052: 箱から出るアイテム
  crateFix: { 1: 'lift' },   // 097i: 1:15 の箱 (大行進のすぐ後) はフォークリフト
  // 038: 今の 4 種の後に足して出す敵。[秒, 1 秒に出る数]。300 秒からは最後の数のまま。
  // 054: バラ (直すとミニ 3 体に分かれる) を足した。
  // 096c: ビスとモグは出さない (倉庫と屋上のロボにしました)。
  extra: {
    baku: [[50, 0.12], [90, 0.3], [150, 0.45], [210, 0.6], [255, 0.8]],
    bara: [[70, 0.10], [130, 0.25], [200, 0.45], [260, 0.6]],
  },
  // 040: 大行進は 72 秒と 232 秒 (行進の途中で大波 80 と 240 が来る様に選んだ数)。
  // 083: 部品の雨 (rain) と金のゴツ (kin) を list に。72 と 232 は大行進 (fixed)。
  events: { list: ['rain', 'kin'], times: [34, 72, 118, 232], fixed: { 72: 'march', 232: 'march' } },
  sea: SEA, left: LEFT,
  start: { x: 8, z: 0 },   // 始めの主人公の場所 (海が見える所)
  canSpawn(x, z, r) {
    return x > LEFT + r && x < 21 - r && Math.abs(z) < HALF.z - r;
  },
  init(ctx) {
    const S = ctx.S;
    S.seaKills = 0;
    S.falls = [];
    S.wave = { phase: 'calm', t: 0, x: X0, n: 0 };
    // 050: アイテムの数字。createSim の時に于此で作る (庭の S には足さない)。
    S.haste = 1;    // 予備電池 (工具の掛け数)
    S.freeze = 0;   // 非常ベル (止まる残り秒)
    S.guard = 0;    // 鉄かぶと (残りの回数)
    // 054: バラとミニの spawned (港で出す時だけ名前を足す。庭の S には足さない)。
    // S.spawned が無い物 (点検の作り物) でも止まらない様に、無い時は作る。
    // 073: でかコロ (港の mid) の spawned も同じ。
    // 096c: ビスとモグは港では出さない (倉庫と屋上のロボ) ので、名前も足さない。
    if (!S.spawned) S.spawned = {};
    S.spawned.bara = 0;
    S.spawned.mini = 0;
    S.spawned.dekakoro = 0;
    S.ride = null;      // 052: フォークリフト { t: 残りの秒, x, z: 進む向き }
    S.liftHits = 0;     // 052: はね飛ばした数
  },
  tick(ctx, dt) {
    const { S } = ctx;
    const w = S.wave;
    // 050: wave が無い (null) 時も止まらない (点検の為)。有れば今までどおり。
    if (w) {
      // 1) 大波の段階: calm → warn (着く 2 秒前) → run (先頭が -20 から 26 へ) → calm
      if (w.phase === 'calm') {
        const next = (Math.floor(S.time / PERIOD) + 1) * PERIOD;
        if (S.time >= next - WARN) {
          w.phase = 'warn'; w.t = 0; w.arrival = next;
          sfx(S, 'wavewarn');
        }
      } else if (w.phase === 'warn') {
        w.t += dt;
        if (S.time >= w.arrival - 1e-6) {
          w.phase = 'run'; w.x = X0;
          sfx(S, 'wave');
          // すでにいる敵にこの波の前の番号を付ける。
          // 波の後に出現した敵 (waveN が無い物) は押さない。
          for (let i = 0; i < S.enemies.length; i++) S.enemies[i].waveN = w.n;
        }
      } else {                                // run
        w.x += FRONT_V * dt;
        if (w.x >= X1) { w.x = X0; w.phase = 'calm'; w.n++; }
      }
      // 2) 先頭が通った物におす力 (同じ波で 2 回押さない)
      if (w.phase === 'run') {
        const waveN = w.n + 1;
        for (let i = 0; i < S.enemies.length; i++) {
          const e = S.enemies[i];
          // 058: 地中の敵 (e.under) にはおす力を付けない。
          // 083: 金のゴツ (e.gold) は波におされない。
          if (e.under || e.gold) continue;
          if (e.x < w.x && e.waveN != null && e.waveN !== waveN) {
            e.pushT = PUSH_T;
            e.waveN = waveN;
          }
        }
        // 主人公の分は S.wave.push に残り秒を持つ (床に止まったねじはおさない)
        if (S.player.x < w.x && S.player.waveN !== waveN) {
          S.player.waveN = waveN;
          S.wave.push = PUSH_T;
        }
      }
    }
    // 3) 押されている間の動き: x += 最大の速さ × (pushT / 0.6) × dt
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      // 058: 地中の敵 (e.under) は大波におされない。
      if (e.under) continue;
      if (e.pushT > 0) {
        const sp = KINDS[e.kind].boss ? V_BOSS : V_ENEMY;
        e.x += sp * (e.pushT / PUSH_T) * dt;
        e.pushT -= dt;
        // 040: 行進中の敵には場の z の止めを効かせない (stage.edge を呼ばない)。
        if (!e.march) ctx.stage.edge(ctx, e, e.r, true);
      }
    }
    if (S.wave.push > 0) {
      // 052: フォークリフトに乗っている間は、大波にも押されない。
      if (!S.ride) {
        S.player.x += V_PLAYER * (S.wave.push / PUSH_T) * dt;
        ctx.stage.edge(ctx, S.player, S.player.r, false);
      }
      S.wave.push -= dt;
    }
    // 4) 海へ落ちる: 普通の敵で x > 22 になったら、その刻み で取りのぞく
    //    (058: 地中の敵 (e.under) は海へ落ちない)。
    let fell = 0, fx = 0, fz = 0;
    for (let i = S.enemies.length - 1; i >= 0; i--) {
      const e = S.enemies[i];
      // 058: 地中の敵 (e.under) は海へ落ちない。083: 金のゴツ (e.gold) も落ちない。
      if (!normalEnemy(e) || e.x <= SEA || e.under || e.gold) continue;
      const K = KINDS[e.kind];
      S.enemies.splice(i, 1);
      S.kills++;
      countFixed(S, e);   // 096e: 直した数を S.fixed にも数える
      S.score += K.points;
      S.seaKills++;
      S.falls.push({ kind: e.kind, id: e.id, x: e.x, z: e.z, r: e.r, t: 0, vx: e.vx || 0 });
      // ねじは海に落とさない: 岸の上 (20〜21 の間) に落とす
      dropScrew(ctx, SEA - 1.0 - ctx.rng() * 2.0, e.z, K.screws);
      if (fell === 0) { fx = e.x; fz = e.z; }
      fell++;
    }
    if (S.falls.length > FALLS_MAX) S.falls.splice(0, S.falls.length - FALLS_MAX);
    if (fell > 0) sfx(S, 'splash', fell, fx, fz);   // 1 刻みに 1 体でも落ちたら 1 回
    // 5) 落ちた絵の t (描画用。1.4 秒をこしたら消す)
    for (let i = S.falls.length - 1; i >= 0; i--) {
      const f = S.falls[i];
      f.t += dt;
      if (f.t > FALL_T) S.falls.splice(i, 1);
    }
  },
  edge(ctx, o, r, isEnemy) {
    o.z = clamp(o.z, -(HALF.z - r), HALF.z - r);
    if (isEnemy && normalEnemy(o)) {
      // 普通の敵: x の右は止めない (海へ出られる)。左は全部の物と同じ。
      if (o.x < LEFT + r) o.x = LEFT + r;
    } else {
      // 主人公・大物・ねじ・箱などは 22 - r - 0.2 まで
      o.x = clamp(o.x, LEFT + r, SEA - r - 0.2);
    }
  },
};