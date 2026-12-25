// AI の考え (RULES 8)。0.25 秒ごとに考え直す (人ごとに時をずらす)。
// 考えた結果は、自分と同じ「左右・ゆるめる・飛びつく」の入力にする。
import { rockDodgeX } from './rocks.js';
import { animalDodgeX } from './animals.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const FENCE = 12;
// 行き先 x への横の追従の強さ (RULES で固定されていない作り方の値。
// 大きいほど行き先にtightに付く → 飛びつきとじゃまが両方増える)
const TRACK_GAIN = 0.8;

export function makeThinker({ S, people, tire, ai, aiRng, distTo, jam }) {
  // 飛びつく向き (RULES 3): タイヤが 7 以内にあり、0.35 秒先のタイヤの場所が
  // 前から左右 60 度の中なら、その場所へ。でなければ前 (0)
  function diveDir(p) {
    const dist = distTo(p, tire.x, tire.d);
    if (dist <= 7 && tire.by === -1) {
      const tvx = tire.v * Math.sin(tire.a), tvd = tire.v * Math.cos(tire.a);
      const tx = tire.x + tvx * 0.35, td = tire.d + tvd * 0.35;
      const th = Math.atan2(tx - p.x, td - p.d);
      if (Math.abs(th) <= Math.PI / 3) return th;
    }
    return 0;
  }

  // 今飛べば届くか (RULES 3): 飛んでいる 0.45 秒の間 (速さ 4.5/0.45 = 10)、
  // 飛ぶ向きと速さでまっすぐ進む tire との中心間が 0.9 以下になるか
  // (端の 0.45 秒まで 0.015 秒ごとに測る)
  function canReachFrom(p) {
    if (p.st !== 'run' || tire.by !== -1) return false;
    const th = diveDir(p);
    const vx = 10 * Math.sin(th), vd = 10 * Math.cos(th);
    const tvx = tire.v * Math.sin(tire.a), tvd = tire.v * Math.cos(tire.a);
    let best = Infinity;
    for (let i = 0; i <= 30; i++) {
      const t = i * 0.015;
      const dx = (p.x + vx * t) - (tire.x + tvx * t);
      const dd = (p.d + vd * t) - (tire.d + tvd * t);
      const dist = Math.hypot(dx, dd);
      if (dist < best) best = dist;
    }
    return best <= 0.9;
  }

  function think(p) {
    const a = ai[p.id];
    const inp = a.input;
    inp.x = 0; inp.z = 0; inp.jump = false; inp.dive = false; inp.push = false;
    if (p.st !== 'run') return;
    const dist = distTo(p, tire.x, tire.d);
    // 行き先の x
    let tx = tire.x;
    if (p.kind === 'chase') {
      const lead = clamp(dist / 9, 0.2, 1.2);
      tx = tire.x + tire.v * Math.sin(tire.a) * lead;
    } else if (p.kind === 'block') {
      // じゃまする人は、タイヤが 7 より遠い間、8 以内の一番近い人 (RULES 8)
      if (dist > 7) {
        let best = null, bd = 8;
        for (const q of people) {
          if (q.id === p.id) continue;
          const dq = distTo(p, q.x, q.d);
          if (dq <= bd) { bd = dq; best = q; }
        }
        if (best) tx = best.x;
      }
    } else if (p.kind === 'follow') {
      let sx = 0, n = 0;
      for (const q of people) {
        if (q.id === p.id || q.st !== 'run') continue;
        if (tire.d - q.d <= 7 && distTo(p, q.x, q.d) <= 7) { sx += q.x; n++; }
      }
      tx = n ? sx / n : tire.x;
    }
    // 団子にならない横のずれ
    if (dist > 5 && tire.by === -1) tx += a.lane;
    // 岩よけ (RULES 8): 前 7 以内の岩が進む先にあれば空いている側へ。
    // 0.07 の割合で気づかずに当たる。よけは横のずれより優先する。
    // 羊・牛も同じ (animals.js の animalDodgeX)。岩が先 (動かない物の方が危ない)
    const dodge = rockDodgeX(p, S.rocks, a, aiRng);
    const dodgeA = animalDodgeX(p, S.animals, a, aiRng);
    const dodgeX = dodge !== null ? dodge : dodgeA;
    if (dodgeX !== null) tx = dodgeX;
    tx = clamp(tx, -FENCE + 0.5, FENCE - 0.5);
    inp.x = clamp((tx - p.x) * TRACK_GAIN, -1, 1);
    // タイヤより 1 を超えて前に出たらゆるめる
    if (p.d > tire.d + 1) inp.z = -1;
    // 飛びつく
    if (canReachFrom(p)) {
      if (aiRng() < 0.03 * (0.5 + a.skill)) inp.dive = true;
    } else if (dist <= 5 && aiRng() < 0.04) {
      inp.dive = true;
    }
    // じゃま (RULES 5・8): タイヤにしがみついている人が 1.3 以内なら引きはがしにいく。
    // じゃまする人は、そばに人がいれば 0.25 の割合でじゃまをする
    if (jam.canJam(p)) {
      let go = false;
      if (tire.by !== -1) {
        const c = people[tire.by];
        if (c && distTo(p, c.x, c.d) <= 1.3) {
          const rate = p.kind === 'chase' ? 0.3 : p.kind === 'block' ? 0.9 : 0.65;
          go = aiRng() < rate;
        }
      }
      if (!go && p.kind === 'block') {
        for (const q of people) {
          if (q.id === p.id || q.st !== 'run' || q.safe > 0) continue;
          if (distTo(p, q.x, q.d) <= 1.3) { go = aiRng() < 0.25; break; }
        }
      }
      if (go) inp.push = true;
    }
  }

  return { diveDir, canReachFrom, think };
}