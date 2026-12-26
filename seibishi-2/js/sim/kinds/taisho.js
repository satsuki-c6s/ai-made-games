// コンテナ大将 (065): 背中に大きな箱を積んだ、力持ちの大物。
// 歩く → 4 秒ごと (体力が半分より下なら 3 秒ごと) に 投げる → 投げる → すべらせる。
//   投げる (1.1 秒): 主人公の今の所と、そこから 3.6 はなれた 2 か所 (乱数の角度と
//     その 150 度となり) に、半径 2.0 の赤い円 (1.1 秒)。落ちた所は 主人公 20 減・
//     普通の敵 150 減。落ちた所に壁の箱 S.bigBoxes { x, z, w: 2.6, d: 2.6, t: 8 }
//     (6 つまで。こえたら古い物から消す)。箱の壁は soko の edge/target が棚と同じに扱う。
//   すべらせる (0.9 秒の予告 → 0.7 秒): 主人公へ向かう帯 (はば 2.8・長さ 17) の上を
//     箱がすべる。先に触れた主人公は 24 減る (1 回だけ)・普通の敵は 150 減り
//     すべる向きへ 5 メートル押される。壁にはならない。
// 体力が 2/3・1/3 を下回った時に 1 回ずつ、コロを 10 体呼ぶ (ctx.summons。大かまどと同じ)。
// 大物: 押されない・磁石で遅くならない (boss: true)。部品倉庫 (soko) の last だけが出る。
// S.bigBoxes はここで始めて使う時に作る (庭の見本と違う事にならない様に)。
import { KINDS } from './index.js';
import { sfx } from '../data.js';
import { hurtPlayer } from '../hurt.js';   // 073a: 当たりの入り口は hurtPlayer の 1 か所だけ

// 065: 数の表。後でこの数だけ直せる様に、ファイルの始めにまとめる。
export const TAISHO = {
  hp: 4200,            // 体力 (097h: 4700 → 4200)
  r: 2.2,              // 体の半径
  speed: 1.5,          // 歩く速さ
  dmg: 15,             // 体に触れた時の減り (contact)
  points: 1000,        // 倒した時の点
  walkEvery: 4,        // 歩く間の行動の間隔 (秒)
  walkEveryLow: 3,     // 体力が半分より下の時 (秒)
  throwT: 1.1,         // 投げる: 止まる秒 (赤い円と同じ)
  markR: 2.0,          // 投げる赤い円の半径
  spread: 3.6,         // 主人公からはなれた 2 か所の距離
  throwDmg: 20,        // 円の中の主人公の減り
  throwEnemyDmg: 150,  // 円の中の普通の敵の減り
  box: { w: 2.6, d: 2.6, t: 8 },   // 落ちた箱の壁 (幅・奥行・秒)
  boxMax: 6,           // 壁の箱の上限 (こえたら古い物から消す)
  slideTell: 0.9,      // すべらせる予告 (秒)
  slideT: 0.7,         // 箱が帯の上をすべる秒
  bandW: 2.8,          // すべらせる帯のはば
  bandLen: 17,         // すべらせる帯の長さ
  slideDmg: 24,        // すべらせる箱に先に触れた主人公の減り (1 回だけ)
  slideEnemyDmg: 150,  // 当たる普通の敵の減り
  slidePush: 5,        // 当たる普通の敵が押される距離 (メートル)
  callAt: [2 / 3, 1 / 3],   // コロを呼ぶ体力の割合
  callN: 10,           // 1 回の呼びのコロの数
  pattern: ['throw', 'throw', 'slide'],   // 行動の順
};

const DEG150 = (150 * Math.PI) / 180;

// 箱の落ちた所 (四角) に主人公がいたら、一番近い面の外へ出す (棚と同じ考え)。
function pushPlayerOut(S, bx, bz, w, d) {
  const p = S.player;
  const hw = w / 2 + p.r, hd = d / 2 + p.r;
  const dx = p.x - bx, dz = p.z - bz;
  if (dx <= -hw || dx >= hw || dz <= -hd || dz >= hd) return;
  const pl = dx + hw, pr = hw - dx, pu = dz + hd, pd = hd - dz;
  if (pl <= pr && pl <= pu && pl <= pd) p.x = bx - hw;
  else if (pr <= pu && pr <= pd) p.x = bx + hw;
  else if (pu <= pd) p.z = bz - hd;
  else p.z = bz + hd;
}

export default {
  id: 'taisho', name: 'コンテナ大将', color: 0x2f7fe0,   // 066: 体と同じ青 (倒した時の部品の色)
  hp: TAISHO.hp, r: TAISHO.r, speed: TAISHO.speed, dmg: TAISHO.dmg,
  screws: 0, points: TAISHO.points,
  boss: true,
  move(ctx, e, dt) {
    const S = ctx.S;
    const K = TAISHO;
    // 始めの状態 (spawnBoss は 'last'・'ikari' だけ初期化する為、ここで作る)。
    if (e.bossT == null) { e.bossT = K.walkEvery; e.pat = 0; e.stT = 0; e.callA = false; e.callB = false; }
    // 体力が 2/3・1/3 を下回った時に 1 回ずつ、コロを 10 体呼ぶ (大かまどと同じ)。
    if (!e.callA && e.hp < e.max * K.callAt[0]) { e.callA = true; ctx.summons += K.callN; }
    if (!e.callB && e.hp < e.max * K.callAt[1]) { e.callB = true; ctx.summons += K.callN; }
    // 031: 港の波に押されている間 (pushT > 0) は歩かない。036: 押し出しポンプも同じ。
    if (e.pushT > 0 || e.jetT > 0) return;
    const ddx = S.player.x - e.x, ddz = S.player.z - e.z;
    const d = Math.hypot(ddx, ddz) || 1;
    if (e.st === 'walk') {
      e.x += (ddx / d) * K.speed * dt;
      e.z += (ddz / d) * K.speed * dt;
      ctx.stage.edge(ctx, e, e.r, true);
      e.bossT -= dt;
      if (e.bossT <= 0) {
        const act = K.pattern[e.pat % K.pattern.length];
        e.pat++;
        e.bossT = e.hp < e.max / 2 ? K.walkEveryLow : K.walkEvery;
        if (act === 'throw') {
          // 投げる: 止まって、主人公の今の所と、3.6 はなれた 2 か所に赤い円。
          e.st = 'throw'; e.stT = K.throwT;
          const a = ctx.rng() * Math.PI * 2;
          e.aim = [
            [S.player.x, S.player.z],
            [S.player.x + Math.cos(a) * K.spread, S.player.z + Math.sin(a) * K.spread],
            [S.player.x + Math.cos(a + DEG150) * K.spread, S.player.z + Math.sin(a + DEG150) * K.spread],
          ];
          for (let i = 0; i < e.aim.length; i++) {
            S.marks.push({ shape: 'circle', x: e.aim[i][0], z: e.aim[i][1], r: K.markR, t: 0, dur: K.throwT });
          }
        } else {
          // すべらせる: 予告 0.9 秒。主人公へ向かう帯 (はば 2.8・長さ 17)。
          e.st = 'slideTell'; e.stT = K.slideTell;
          e.sx = e.x; e.sz = e.z;
          e.sdx = ddx / d; e.sdz = ddz / d;
          S.marks.push({
            shape: 'band', x: e.x, z: e.z,
            x2: e.x + e.sdx * K.bandLen, z2: e.z + e.sdz * K.bandLen,
            w: K.bandW, t: 0, dur: K.slideTell,
          });
        }
      }
    } else if (e.st === 'throw') {
      // 止まる (1.1 秒)。終わりに箱が落ちる。
      e.stT -= dt;
      if (e.stT <= 0) {
        S.bigBoxes = S.bigBoxes ?? [];
        for (let i = 0; i < e.aim.length; i++) {
          const bx = e.aim[i][0], bz = e.aim[i][1];
          if (Math.hypot(S.player.x - bx, S.player.z - bz) <= K.markR + S.player.r) hurtPlayer(ctx, K.throwDmg);
          for (let j = 0; j < S.enemies.length; j++) {
            const en = S.enemies[j];
            if (en === e || en.march || KINDS[en.kind].boss) continue;
            if (Math.hypot(en.x - bx, en.z - bz) <= K.markR + en.r) en.hp -= K.throwEnemyDmg;
          }
          // 落ちた所に壁の箱 (6 つまで。こえたら古い物から消す)。主人公は一番近い外へ。
          S.bigBoxes.push({ x: bx, z: bz, w: K.box.w, d: K.box.d, t: K.box.t });
          pushPlayerOut(S, bx, bz, K.box.w, K.box.d);
          sfx(S, 'boxland', 1, bx, bz);
        }
        while (S.bigBoxes.length > K.boxMax) S.bigBoxes.shift();
        e.st = 'walk';
      }
    } else if (e.st === 'slideTell') {
      // 予告: 帯の上で待つ (向きは予告の始めに固定)。
      e.stT -= dt;
      if (e.stT <= 0) {
        e.st = 'slide'; e.stT = K.slideT;
        e.slide = { x: e.sx, z: e.sz, dx: e.sdx, dz: e.sdz, u: 0 };
        e.slideHit = new Set();   // 当たった普通の敵の id (1 回のすべりで 1 度だけ)
        e.hitP = false;
        sfx(S, 'slide', 0, e.x, e.z);
      }
    } else {
      // すべらせる: 箱が帯の上を 0.7 秒ですべる (u は 0 → 1)。壁にはならない。
      e.stT -= dt;
      const u = Math.min(1, Math.max(0, 1 - e.stT / K.slideT));
      const sl = e.slide;
      sl.u = u;
      sl.x = e.sx + sl.dx * K.bandLen * u;
      sl.z = e.sz + sl.dz * K.bandLen * u;
      // 先に触れた主人公は 24 減る (1 回だけ)。
      if (!e.hitP && Math.hypot(S.player.x - sl.x, S.player.z - sl.z) <= K.bandW / 2 + S.player.r) {
        e.hitP = true;
        hurtPlayer(ctx, K.slideDmg);
      }
      // 普通の敵は 150 減り、すべる向きへ 5 メートル押される (1 度だけ)。
      for (let j = 0; j < S.enemies.length; j++) {
        const en = S.enemies[j];
        if (en === e || en.march || KINDS[en.kind].boss) continue;
        if (e.slideHit.has(en.id)) continue;
        if (Math.hypot(en.x - sl.x, en.z - sl.z) <= K.bandW / 2 + en.r) {
          e.slideHit.add(en.id);
          en.hp -= K.slideEnemyDmg;
          en.x += sl.dx * K.slidePush;
          en.z += sl.dz * K.slidePush;
          ctx.stage.edge(ctx, en, en.r, true);
        }
      }
      if (e.stT <= 0) { e.st = 'walk'; e.slide = null; }
    }
  },
};
