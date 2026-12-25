// 大物 2 種: つかみクレーン (mid) と 大かまど (last) (RULES 4)。
// 大かまど: 歩く → 5 秒ごと (体力が半分を切ったら 3.5 秒ごと) に 1 秒止まって赤い線を出し
// (tell で向きを固定)、1 秒に 11 で 0.8 秒突っこむ (dash)。別に、出てから 8 秒ごとにコロを 10 体呼ぶ。
// つかみクレーンは歩くだけ (腕を開く閉じるは描画側)。大物 2 種は押されない・磁石で遅くならない。
import { KINDS, FIELD, clamp, sfx } from './data.js';

// 大物を出す: 主人公から 20 の輪の上。 simultaneous の 200 体上限に関係なく出し、体力の倍率は掛けない。
export function spawnBoss(S, rng, nextId, kind) {
  const K = KINDS[kind];
  let x = 0, z = 0;
  for (let tries = 0; tries < 32; tries++) {
    const a = rng() * Math.PI * 2;
    x = S.player.x + Math.cos(a) * 20;
    z = S.player.z + Math.sin(a) * 20;
    if (Math.abs(x) <= FIELD - K.r && Math.abs(z) <= FIELD - K.r) break;
  }
  x = clamp(x, -(FIELD - K.r), FIELD - K.r);
  z = clamp(z, -(FIELD - K.r), FIELD - K.r);
  const e = { id: nextId++, kind, x, z, r: K.r, hp: K.hp, max: K.hp, st: 'walk', vx: 0, vz: 0 };
  if (kind === 'last') { e.bossT = 5; e.stT = 0; e.sumT = 8; }
  S.enemies.push(e);
  S.spawned[kind]++;
  // 大物が出る: 名前が出る (RULES 10。赤い回転灯は描画側の目印として t と kind を使う)。
  // 低い警報 2 回もこの目印から鳴らす。
  S.bossBanner = { name: kind === 'mid' ? 'つかみクレーン' : '大かまど', kind, t: 2 };
  sfx(S, 'alarm', 0, x, z);
  return e;
}

// 大かまどの 1 刻み。呼ぶコロの数を返す (出し方は core.js の spawnEnemy がやる)。
export function lastTick(S, e, dt) {
  const K = KINDS.last;
  let summons = 0;
  // 出てから 8 秒ごとにコロを 10 体呼ぶ (RULES 4)。
  e.sumT -= dt;
  if (e.sumT <= 0) { e.sumT = 8; summons = 10; }
  const ddx = S.player.x - e.x, ddz = S.player.z - e.z;
  const d = Math.hypot(ddx, ddz) || 1;
  if (e.st === 'walk') {
    e.bossT -= dt;
    e.x += (ddx / d) * K.speed * dt;
    e.z += (ddz / d) * K.speed * dt;
    e.x = clamp(e.x, -(FIELD - e.r), FIELD - e.r);
    e.z = clamp(e.z, -(FIELD - e.r), FIELD - e.r);
    if (e.bossT <= 0) {
      e.st = 'tell'; e.stT = 1;
      e.vx = ddx / d; e.vz = ddz / d;   // 止まった時の向きへ突っこむ (tell 始めに固定)
    }
  } else if (e.st === 'tell') {
    e.stT -= dt;                        // 1 秒止まって赤い線を出す
    if (e.stT <= 0) { e.st = 'dash'; e.stT = 0.8; }
  } else {                              // dash: 1 秒に 11 で 0.8 秒
    e.stT -= dt;
    e.x += e.vx * 11 * dt;
    e.z += e.vz * 11 * dt;
    e.x = clamp(e.x, -(FIELD - e.r), FIELD - e.r);
    e.z = clamp(e.z, -(FIELD - e.r), FIELD - e.r);
    if (e.stT <= 0) {
      e.st = 'walk';
      e.bossT = e.hp < e.max / 2 ? 3.5 : 5;   // 体力が半分を切ったら 3.5 秒ごと
    }
  }
  return summons;
}