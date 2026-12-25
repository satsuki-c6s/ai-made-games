// createSim と 1 刻みの順 (RULES 11)。計算は純粋に。three.js・DOM・時計・Math.random 禁止。
import {
  FIELD, DT, PLAYER, KINDS, SEGMENTS, NEEDS, TOOLS, TOOL_NAMES,
  BOX_TIMES, FIRST_SHOT, makeRng, clamp, segmentAt, sfx,
} from './data.js';
import { toolTick } from './tools.js';
import { spawnBoss, lastTick } from './boss.js';
import { spawnKillFx, fxTick } from './fx.js';
import { donTick } from './enemies.js';
import { screwTick } from './screws.js';

export function createSim(seed = 1, start = {}) {
  const rng = makeRng(seed);
  const t0 = start.time || 0;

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
    player: { x: 0, z: 0, r: PLAYER.r },
    tools,
    enemies: [],                      // 生きている敵だけ
    screws: [],                       // 地面のねじ { x, z, n }
    boxes: [],                        // 修理箱 { x, z }
    choices: null,                    // 3 択の間だけ 3 つ
    spawned: { koro: 0, hane: 0, gotsu: 0, don: 0, mid: 0, last: 0 },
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
    sparks: [],                       // 倒した時の小さな火花 { x, y, z, vx, vy, vz, t, s }(描画用)
    killRings: [],                    // まとめて倒した時の衝撃の輪 { x, z, t, t0, n, boss }(描画用)
    shakeT: 0,                        // 画面がゆれる残り秒(描画用)
    fxSeed: 0,                        // 電撃のぎざぎざの種(描画用)
    winning: false,                   // 大かまど倒した後の残り敵のはじけ時(RULES 8)
    winT: 0,                          // 勝ちの画面まで 2.5 秒の残り
    bossBanner: null,                 // 大物が出る時の名前 { name, t }(描画用)
    sfx: [],                          // 音の目印 { k, n }(RULES 10。main.js が空にして鳴らす)
    step, choose,
  };

  // 刻みごとの内部状態(S の外)。
  const acc = { koro: 0, hane: 0, gotsu: 0, don: 0 };   // 出す数の足し算
  const cds = {};                                        // 工具の待ち時間
  for (const t of TOOL_NAMES) {
    if (tools[t] > 0) cds[t] = FIRST_SHOT[t] != null ? FIRST_SHOT[t] : 0;
  }
  let nextId = 1;
  let boxIdx = BOX_TIMES.filter((t) => t <= t0).length; // 過ぎた修理箱は出さない

  // start.time で始める時、過ぎた時刻の出現数は表から計算する(敵は置かない)。
  if (t0 > 0) {
    for (const [ts, kr, hn, gt, dn] of SEGMENTS) {
      const dur = clamp(t0 - ts, 0, 30);
      if (dur <= 0) continue;
      const rates = { koro: kr, hane: hn, gotsu: gt, don: dn };
      for (const k of Object.keys(rates)) {
        const total = rates[k] * dur;
        S.spawned[k] += Math.floor(total);
        acc[k] += total - Math.floor(total);
      }
    }
  }

  function clampToField(o, r) {
    o.x = clamp(o.x, -(FIELD - r), FIELD - r);
    o.z = clamp(o.z, -(FIELD - r), FIELD - r);
  }

  function spawnEnemy(kind) {
    if (S.enemies.length >= 200) return;   // いっぱいの時は出さない(後で足さない)
    const K = KINDS[kind];
    let x = 0, z = 0;
    for (let tries = 0; tries < 32; tries++) {
      const a = rng() * Math.PI * 2;
      x = S.player.x + Math.cos(a) * 20;   // 主人公から 20 の輪の上
      z = S.player.z + Math.sin(a) * 20;
      if (Math.abs(x) <= FIELD - K.r && Math.abs(z) <= FIELD - K.r) break;
    }
    const e = { id: nextId++, kind, x, z, r: K.r, hp: 0, max: 0, st: 'walk', vx: 0, vz: 0 };
    clampToField(e, K.r);
    e.hp = e.max = Math.round(K.hp * segmentAt(S.time)[5]);  // 出た時刻の倍率(四捨五入)
    S.enemies.push(e);
    S.spawned[kind]++;
  }

  function spawnTick(dt) {
    // 5:00 より後は普通の敵が出るのは終わり(RULES 5。いる敵は残る)。
    if (S.time < 300) {
      const seg = segmentAt(S.time);
      // A14: 毎コマ新品の rates  object を作らない。koro→hane→gotsu→don の順で
      //      1 刻みずつ足す (出す順序と乱数の使い方は従来と同じ)。
      acc.koro += seg[1] * dt;
      while (acc.koro >= 1) { acc.koro -= 1; spawnEnemy('koro'); }
      acc.hane += seg[2] * dt;
      while (acc.hane >= 1) { acc.hane -= 1; spawnEnemy('hane'); }
      acc.gotsu += seg[3] * dt;
      while (acc.gotsu >= 1) { acc.gotsu -= 1; spawnEnemy('gotsu'); }
      acc.don += seg[4] * dt;
      while (acc.don >= 1) { acc.don -= 1; spawnEnemy('don'); }
    }
    // 大物: 2:30 つかみクレーン・5:00 大かまど(過ぎた時刻の始めでは出さない・RULES 11)。
    if (S.time >= 150 && S.spawned.mid === 0 && t0 <= 150) spawnBoss(S, rng, nextId++, 'mid');
    if (S.time >= 300 && S.spawned.last === 0 && t0 <= 300) spawnBoss(S, rng, nextId++, 'last');
    // 修理箱: 1:00・2:00・3:00・4:00 に 1 つずつ、主人公から 8 の所へ。
    while (boxIdx < BOX_TIMES.length && S.time >= BOX_TIMES[boxIdx]) {
      boxIdx++;
      const a = rng() * Math.PI * 2;
      const b = { x: S.player.x + Math.cos(a) * 8, z: S.player.z + Math.sin(a) * 8, t: 0.6 };
      // t は空から落ちている残り秒(描画用。着くまで取れない)。
      clampToField(b, 0.5);
      S.boxes.push(b);
    }
  }

  function separate() {
    // 敵どうしは重ならない: 半径の和の 0.95 倍より近い 2 体を半分ずつ押し離す。
    const es = S.enemies;
    for (let i = 0; i < es.length; i++) {
      for (let j = i + 1; j < es.length; j++) {
        const a = es[i], b = es[j];
        const dx = b.x - a.x, dz = b.z - a.z;
        const min = (a.r + b.r) * 0.95;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const ux = dx / d, uz = dz / d;
        const aBoss = a.kind === 'mid' || a.kind === 'last';
        const bBoss = b.kind === 'mid' || b.kind === 'last';
        if (aBoss && bBoss) continue;
        // 大物 2 種は押されない・押し返されない: 普通の敵だけ押し離す。
        if (aBoss) {
          b.x += ux * (min - d); b.z += uz * (min - d);
          clampToField(b, b.r);
        } else if (bBoss) {
          a.x -= ux * (min - d); a.z -= uz * (min - d);
          clampToField(a, a.r);
        } else {
          const push = (min - d) / 2;
          a.x -= ux * push; a.z -= uz * push;
          b.x += ux * push; b.z += uz * push;
          clampToField(a, a.r); clampToField(b, b.r);
        }
      }
    }
  }

  function teleportFar() {
    // 主人公から 30 より離れた普通の敵は、主人公から 20 の所へ置き直す(大物 2 種は除く)。
    // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。順は従来と同じ。
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (e.kind === 'mid' || e.kind === 'last') continue;
      const dx = e.x - S.player.x, dz = e.z - S.player.z;
      const d = Math.hypot(dx, dz);
      if (d > 30) {
        e.x = S.player.x + (dx / d) * 20;
        e.z = S.player.z + (dz / d) * 20;
        clampToField(e, e.r);
      }
    }
  }

  function dropScrew(x, z, n) {
    if (n <= 0) return;
    // 地面のねじは 300 個まで。超えたら一番古い物を消して数を新しい物に足す。
    if (S.screws.length >= 300) n += S.screws.shift().n;
    // 少し跳ねて転がる (描画の目印。乱数は種つきなので同じ種なら毎回同じ)。
    const a = rng() * Math.PI * 2;
    const sp = 0.9 + rng() * 1.1;
    S.screws.push({
      x, z, n,
      y: 0.22 + rng() * 0.18,        // 落ち始める高さ
      vh: 1.6 + rng() * 1.0,         // 上むきの速さ (はねる)
      vx: Math.cos(a) * sp, vz: Math.sin(a) * sp,
      rest: false, fly: false, fd: 0, ra: 0,
    });
  }

  // 倒した敵: 点・ねじ・どの工具で倒したか(killsBy)。
  function killSweep() {
    let n = 0;
    let fx = null;                                   // 「ガシャ」の場所 (最初に倒れた 1 体)
    // A14 3 周目: for...of はループごとに新品のイテレータを作る。索引ループにする。
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (e.hp <= 0) { n++; if (!fx) fx = e; }
    }
    if (n > 0) sfx(S, 'kill', n, fx.x, fx.z);       // 「ガシャ」(1 秒に続けて倒すほど高い)
    let firstFx = true;                              // 衝撃の輪は最初に倒れた 1 体だけに出す
    for (let i = S.enemies.length - 1; i >= 0; i--) {
      const e = S.enemies[i];
      if (e.hp > 0) continue;
      S.enemies.splice(i, 1);
      const K = KINDS[e.kind];
      if (e.kind === 'mid' || e.kind === 'last') {
        // 大物を倒す: 長い「ガラガラ」と、重さの伝わる画面のゆれ (A11 2 周目)。
        // 乱数は消費しない (乱数列はズレない)。
        sfx(S, 'garagara', 0, e.x, e.z);
        S.shakeT = Math.max(S.shakeT, 0.25);
      }
      S.kills++;
      S.score += K.points;
      const by = e.lastHit != null && S.killsBy[e.lastHit] != null ? e.lastHit : 'neji';
      S.killsBy[by]++;
      if (e.kind === 'mid') {
        // つかみクレーン: 3 ずつ 10 個と、修理箱 1 つ(RULES 7)。
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          dropScrew(
            clamp(e.x + Math.cos(a) * 1.4, -(FIELD - 0.5), FIELD - 0.5),
            clamp(e.z + Math.sin(a) * 1.4, -(FIELD - 0.5), FIELD - 0.5), 3);
        }
        S.boxes.push({ x: e.x, z: e.z, t: 0.6 });
      } else {
        dropScrew(e.x, e.z, K.screws);
      }
      spawnKillFx(S, rng, e, n, firstFx);   // 部品と火花(描画用)
      firstFx = false;
    }
  }

  function contact() {
    // 触れた時の減り: 同時に触れた時は一番大きい 1 つだけ。0.7 秒は次が当たらない。
    if (S.inv > 0) return;
    let worst = 0;
    // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (Math.hypot(e.x - S.player.x, e.z - S.player.z) <= S.player.r + e.r) {
        worst = Math.max(worst, KINDS[e.kind].dmg);
      }
    }
    if (worst > 0) {
      S.hp -= worst;
      S.inv = 0.7;
      sfx(S, 'hurt');   // 低い「ドン」
    }
  }

  function levelTick() {
    while (S.exp >= S.need) {
      S.exp -= S.need;
      S.level++;
      sfx(S, 'level');   // 和音 0.4 秒
      S.need = NEEDS[S.level - 1] || 700;
      // 5 以内の工具からでたらめに 3 種(同じ物は 2 枚出さない)。足りない分は弁当。
      const pool = TOOL_NAMES.filter((t) => S.tools[t] < 5);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const picks = pool.slice(0, 3);
      while (picks.length < 3) picks.push('lunch');
      S.choices = picks;
      S.phase = 'choice';
      return;   // 一度に 2 つ上がった時は、選んでから続けてもう一度(次の刻みでtrigger)
    }
  }

  function step(dx, dz) {
    if (S.phase !== 'play') return;   // 'play' の時だけ進む
    const dt = DT;
    // 1) 時計
    S.time += dt;
    // 2) 主人公(8 方向。斜めも同じ速さ。離すとすぐ止まる)
    const len = Math.hypot(dx, dz);
    if (len > 0) {
      dx /= len; dz /= len;
      S.player.x += dx * PLAYER.speed * dt;
      S.player.z += dz * PLAYER.speed * dt;
      clampToField(S.player, S.player.r);
      S.face.x = dx; S.face.z = dz;
    }
    if (S.inv > 0) S.inv = Math.max(0, S.inv - dt);
    if (S.shakeT > 0) S.shakeT = Math.max(0, S.shakeT - dt);
    if (S.bossBanner && (S.bossBanner.t -= dt) <= 0) S.bossBanner = null;
    fxTick(S, dt);   // 部品と火花の動き(描画の目印だけ)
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
      killSweep();
      S.winT -= dt;
      if (S.winT <= 0) { S.phase = 'win'; S.score += S.hp * 20; }
      return;
    }
    // 3) 敵を出す
    spawnTick(dt);
    // 4) 敵が動く(大かまどは tell/dash 付き。コロは主人公へまっすぐ)
    let summons = 0;
    // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。順は従来と同じ。
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (e.hitT > 0) e.hitT = Math.max(0, e.hitT - dt);   // 当たった白光りの残り秒
      if (e.kind === 'last') { summons += lastTick(S, e, dt); continue; }
      if (e.kind === 'don') { donTick(S, e, dt); continue; }   // ドンの tell/dash (RULES 4)
      if (e.st !== 'walk') continue;
      const K = KINDS[e.kind];
      const ddx = S.player.x - e.x, ddz = S.player.z - e.z;
      const d = Math.hypot(ddx, ddz) || 1;
      // 磁石の輪の中の敵は遅くなる(前の刻みの e.slowFrac。大物は 0 のまま)。
      const sp = K.speed * (1 - (e.slowFrac || 0));
      e.x += (ddx / d) * sp * dt;
      e.z += (ddz / d) * sp * dt;
      clampToField(e, e.r);
    }
    // 大かまどの呼びコロ(5:00 より後は ×2.4。spawnEnemy が表から決める)。
    for (let i = 0; i < summons; i++) spawnEnemy('koro');
    separate();
    teleportFar();
    // 5) 工具
    toolTick(S, cds, dt, rng);
    killSweep();
    // 6) 触れた時の減り
    contact();
    // 7) ねじと箱
    screwTick(S, dt);
    // 8) 勝ち負け(同じ刻みで両方なら勝ち)
    // A14 3 周目: .some() は毎コマ新品のクロージャを作る。索引ループにする (順も同じ)。
    if (!S.winning && S.spawned.last > 0) {
      let hasLast = false;
      for (let i = 0; i < S.enemies.length; i++) {
        if (S.enemies[i].kind === 'last') { hasLast = true; break; }
      }
      if (!hasLast) { S.winning = true; S.winT = 2.5; }
    }
    if (S.winning) return;
    if (S.hp <= 0) { S.hp = 0; S.phase = 'lose'; return; }
    // 9) レベル
    levelTick();
  }

  function choose(i) {
    if (S.phase !== 'choice' || !S.choices) return;
    const c = S.choices[i];
    if (c === 'lunch') S.hp = Math.min(S.maxHp, S.hp + 30);
    else if (TOOL_NAMES.includes(c)) S.tools[c] = Math.min(5, S.tools[c] + 1);
    S.choices = null;
    S.phase = 'play';
  }

  // 始まった時だけ、主人公から 9 の輪にコロ 8 体(spawned.koro にも数える)。
  if (t0 === 0) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const e = {
        id: nextId++, kind: 'koro',
        x: Math.cos(a) * 9, z: Math.sin(a) * 9,
        r: KINDS.koro.r, hp: KINDS.koro.hp, max: KINDS.koro.hp,
        st: 'walk', vx: 0, vz: 0,
      };
      S.enemies.push(e);
      S.spawned.koro++;
    }
  }

  return S;
}