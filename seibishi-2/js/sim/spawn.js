// 敵と修理箱を出す所 (002 で core.js から分けた)。計算は 1 字も変えない。
// 005: 場の広さ・時間の表・大物の種類は ctx.stage から読む (庭は従来と同じ値)。
import { BOX_TIMES, clamp, segmentAt, sfx } from './data.js';
import { KINDS } from './kinds/index.js';
import { isBoss } from './kinds/roles.js';   // 096: 普通の敵の数 (大物を除く)
import { spawnBoss } from './boss.js';

export function spawnEnemy(ctx, kind) {
  const { S, rng, stage } = ctx;
  // 040: 上限 200 を数える時、行進のコロは数えない (行進は上限に関係なく全部出る)。
  let n = 0;
  for (let i = 0; i < S.enemies.length; i++) if (!S.enemies[i].march) n++;
  if (n >= 200) return;   // いっぱいの時は出さない(後で足さない)
  // 077: 種に cap があれば、同時にその数まで (こえる時はコロを出す)。
  //      cap のある種 (ナオ) だけがここを通る。rng の呼び順は変えない。
  let K = KINDS[kind];
  if (K.cap) {
    let c = 0;
    for (let i = 0; i < S.enemies.length; i++) if (S.enemies[i].kind === kind) c++;
    if (c >= K.cap) { kind = 'koro'; K = KINDS[kind]; }
  }
  let x = 0, z = 0;
  for (let tries = 0; tries < 32; tries++) {
    const a = rng() * Math.PI * 2;
    x = S.player.x + Math.cos(a) * 20;   // 主人公から 20 の輪の上
    z = S.player.z + Math.sin(a) * 20;
    // 031: 「場の中か」は stage.canSpawn があればそれを使う (無ければ従来どおり)。
    if (stage.canSpawn) {
      if (stage.canSpawn(x, z, K.r)) break;
    } else if (Math.abs(x) <= stage.half.x - K.r && Math.abs(z) <= stage.half.z - K.r) break;
  }
  // 031: 32 回ためしてもだめな時は、x を 20 までに切る (港: 海に出さない)。
  if (stage.canSpawn && !stage.canSpawn(x, z, K.r)) x = Math.min(x, 20);
  const e = { id: ctx.nextId++, kind, x, z, r: K.r, hp: 0, max: 0, st: 'walk', vx: 0, vz: 0 };
  stage.edge(ctx, e, K.r, true);
  e.hp = e.max = Math.round(K.hp * segmentAt(S.time, stage.waves)[5]);  // 出た時刻の倍率(四捨五入)
  S.enemies.push(e);
  S.spawned[kind]++;
}

// 019: 敵の出方の波。surge のある場所は、from〜to の間 push 秒押しよせて
// rest 秒息つぎを繰り返す。出す数の倍率を返す (surge が無い時は 1)。
// S.surge = { on, n, t } を毎刻み書き換える (新品は作らない)。波の始まりに
// sfx 'surge' を 1 回。rng() を呼ぶ形は変えない (出る数が変わってよい)。
function surgeTick(ctx) {
  const { S, stage } = ctx;
  const sg = stage.surge;
  if (!sg || S.time < sg.from || S.time >= sg.to) {
    S.surge.on = false; S.surge.n = 0; S.surge.t = 0;
    ctx.surgeN = 0;
    return 1;
  }
  const span = sg.push + sg.rest;
  const el = S.time - sg.from;
  const n = Math.floor(el / span) + 1;
  const u = el - (n - 1) * span;
  const on = u < sg.push;
  S.surge.on = on; S.surge.n = n; S.surge.t = u;
  if (ctx.surgeN < 0) ctx.surgeN = n;   // 途中から始めた時の最初の刻み: 音はならさない
  else if (n !== ctx.surgeN) { ctx.surgeN = n; sfx(S, 'surge', n); }
  return on ? sg.up : sg.down;
}

export function spawnTick(ctx, dt) {
  const { S, rng, acc, t0, stage } = ctx;
  const mul = surgeTick(ctx);   // 019: 波の倍率 (surge が無い場所は 1)
  // 5:00 より後は普通の敵が出るのは終わり(RULES 5。いる敵は残る)。
  if (S.time < 300) {
    const seg = segmentAt(S.time, stage.waves);
    // A14: 毎コマ新品の rates object を作らない。koro→hane→gotsu→don の順で
    //      1 刻みずつ足す (出す順序と乱数の使い方は従来と同じ)。
    acc.koro += seg[1] * mul * dt;
    while (acc.koro >= 1) { acc.koro -= 1; spawnEnemy(ctx, 'koro'); }
    acc.hane += seg[2] * mul * dt;
    while (acc.hane >= 1) { acc.hane -= 1; spawnEnemy(ctx, 'hane'); }
    acc.gotsu += seg[3] * mul * dt;
    while (acc.gotsu >= 1) { acc.gotsu -= 1; spawnEnemy(ctx, 'gotsu'); }
    acc.don += seg[4] * mul * dt;
    while (acc.don >= 1) { acc.don -= 1; spawnEnemy(ctx, 'don'); }
  }
  // 038: extra (バクなど)。今の 4 種を出した後に、同じ「足し算して 1 をこえたら出す」やり方。
  // 300 秒からは最後の数のまま (表の最後の項がそのまま残る)。
  // 054: extra の全部の種 (baku・bara…) を同じやり方で出す (ctx.extraKinds は core.js が並べる)。
  if (ctx.extraKinds) {
    for (let i = 0; i < ctx.extraKinds.length; i++) {
      const kind = ctx.extraKinds[i];
      const ex = stage.extra[kind];
      let rate = 0;   // 最初の項の秒より前は出ない
      for (let j = 0; j < ex.length; j++) if (S.time >= ex[j][0]) rate = ex[j][1];
      acc[kind] += rate * mul * dt;
      while (acc[kind] >= 1) { acc[kind] -= 1; spawnEnemy(ctx, kind); }
    }
  }
  // 096: 5:00 の後の小さな群れ。最後の大物が場にいて、普通の敵 (大物除く) が
  //      max より少ない時だけ、コロとハネを同じ「足し算して 1 をこえたら出す」
  //      やり方で出す (足し算は ctx.acc。S に新しい名前は足さない)。
  //      5:00 から 6 秒は出さない (大物の登場を見せる)。大物を直したら出ない。
  //      出す所と体力の倍率は、5:00 の直前と同じ決まり (spawnEnemy の
  //      segmentAt の最後の行)。S.time < 300 の計算と乱数の呼び順は変えない。
  const tail = stage.tail;
  if (tail && S.time >= 306) {
    let lastAlive = false, normal = 0;
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (e.kind === stage.last) lastAlive = true;
      else if (!isBoss(e.kind)) normal++;
    }
    if (lastAlive && normal < tail.max) {
      acc.koro += tail.koro * mul * dt;
      while (acc.koro >= 1) { acc.koro -= 1; spawnEnemy(ctx, 'koro'); }
      acc.hane += tail.hane * mul * dt;
      while (acc.hane >= 1) { acc.hane -= 1; spawnEnemy(ctx, 'hane'); }
    }
  }
  // 大物: 2:30 と 5:00 に出る種類は場所の mid・last(庭はつかみクレーンと大かまど)。
  // 過ぎた時刻の始めでは出さない・RULES 11。
  const mid = stage.mid, last = stage.last;
  if (S.time >= 150 && S.spawned[mid] === 0 && t0 <= 150) spawnBoss(ctx, rng, ctx.nextId++, mid);
  if (S.time >= 300 && S.spawned[last] === 0 && t0 <= 300) spawnBoss(ctx, rng, ctx.nextId++, last);
  // 修理箱: 1:00・2:00・3:00・4:00 に 1 つずつ、主人公から 8 の所へ。
  while (ctx.boxIdx < BOX_TIMES.length && S.time >= BOX_TIMES[ctx.boxIdx]) {
    ctx.boxIdx++;
    const a = rng() * Math.PI * 2;
    const b = { x: S.player.x + Math.cos(a) * 8, z: S.player.z + Math.sin(a) * 8, t: 0.6 };
    // t は空から落ちている残り秒(描画用。着くまで取れない)。
    stage.edge(ctx, b, 0.5, false);
    S.boxes.push(b);
  }
}

// 始まった時だけ、主人公から 9 の輪にコロ 8 体(spawned.koro にも数える)。
export function placeFirst(ctx) {
  const { S } = ctx;
  // 031: stage.start があれば、そのまわり 9 メートルの輪に置く (無ければ従来どおり 0, 0)。
  const st = ctx.stage.start;
  const cx = st ? st.x : 0, cz = st ? st.z : 0;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const e = {
      id: ctx.nextId++, kind: 'koro',
      x: cx + Math.cos(a) * 9, z: cz + Math.sin(a) * 9,
      r: KINDS.koro.r, hp: KINDS.koro.hp, max: KINDS.koro.hp,
      st: 'walk', vx: 0, vz: 0,
    };
    S.enemies.push(e);
    S.spawned.koro++;
  }
}

// start.time で始める時、過ぎた時刻の出現数は表から計算する(敵は置かない)。
export function countPast(ctx) {
  const { S, acc, t0, stage } = ctx;
  for (const [ts, kr, hn, gt, dn] of stage.waves) {
    const dur = clamp(t0 - ts, 0, 30);
    if (dur <= 0) continue;
    const rates = { koro: kr, hane: hn, gotsu: gt, don: dn };
    for (const k of Object.keys(rates)) {
      const total = rates[k] * dur;
      S.spawned[k] += Math.floor(total);
      acc[k] += total - Math.floor(total);
    }
  }
  // 038: extra (バク) も表から数える。300 秒からは最後の数のまま。054: 全部の種。
  if (ctx.extraKinds) {
    for (let i = 0; i < ctx.extraKinds.length; i++) {
      const kind = ctx.extraKinds[i];
      const ex = stage.extra[kind];
      let total = 0;
      for (let j = 0; j < ex.length; j++) {
        const t2 = j + 1 < ex.length ? ex[j + 1][0] : 300;
        const dur = clamp(t0 - ex[j][0], 0, t2 - ex[j][0]);
        if (dur > 0) total += ex[j][1] * dur;
      }
      if (t0 > 300) total += ex[ex.length - 1][1] * (t0 - 300);
      S.spawned[kind] += Math.floor(total);
      acc[kind] += total - Math.floor(total);
    }
  }
}