// 岩 (RULES 6): d = 30 から 10 ごとに 1〜2 個。半径 0.6〜1.4、x -10.5〜10.5。動かない。
// と、RULES 8 の岩よけ。純粋な JavaScript (three・DOM・時計・Math.random 無し)。

const FENCE = 12;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// 岩の列。ensure(untilD) まで band 順に作る (種つきの乱数 → 同じ種なら同じ岩)。
export function makeRockField(rng, maxCount = 800) {
  const rocks = [];
  let band = 3; // d = 30, 40, 50, ...
  function ensure(untilD) {
    while (band * 10 <= untilD && rocks.length < maxCount) {
      const d = band * 10 + rng() * 5;
      const n = 1 + Math.floor(rng() * 2); // 1〜2 個
      for (let i = 0; i < n; i++) {
        const r = 0.6 + rng() * 0.8;
        let x = -10.5 + rng() * 21;
        // 同じ band の岩と重ならないように (重なったら横へずらす)
        for (const o of rocks) {
          if (Math.abs(o.d - d) < 8 && Math.abs(o.x - x) < o.r + r + 0.3) {
            x = clamp(o.x + (o.x >= 0 ? 1 : -1) * (o.r + r + 0.4), -10.5, 10.5);
          }
        }
        rocks.push({ id: rocks.length, x, d, r });
      }
      band++;
    }
  }
  return { rocks, ensure };
}

// 人が岩に当たる (RULES 3): 転ぶ (fall 1.3 秒 → up 0.8 秒)。跳んでいる間は
// 半径 0.9 未満の岩に当たらない (小さい岩は跳び越えられる)。safe の間は転ばない。
// 当たったら true を返す (転んだ回数は core が数える)
export function hitRock(p, rocks) {
  if (p.safe > 0) return false;
  if (p.st !== 'run' && p.st !== 'jump' && p.st !== 'dive') return false;
  for (const rock of rocks) {
    const dx = p.x - rock.x, dd = p.d - rock.d;
    const sum = 0.35 + rock.r;
    if (dx * dx + dd * dd >= sum * sum) continue;
    if (p.st === 'jump' && rock.r < 0.9) continue; // 小さい岩は跳び越えられる
    const dist = Math.hypot(dx, dd) || 1;
    p.x = rock.x + dx / dist * sum; // 岩から押し出す (中に留まらないように)
    p.d = rock.d + dd / dist * sum;
    p.vx = 0;
    p.st = 'fall'; p.t = 1.3;
    return true;
  }
  return false;
}

// タイヤと岩 (RULES 4): 向きが変わる。off = (tire.x - rock.x) ÷ (半径の和)。
// 新しい a の大きさは 0.35 + 1.25 × |off| (1.5 まで)。向きは off の側
// (|off| < 0.05 なら乱数で左右)。当たった後 0.35 秒 hop。当たったら true
export function tireRockHit(tire, rocks, rng, count) {
  for (const rock of rocks) {
    const dx = tire.x - rock.x, dd = tire.d - rock.d;
    const sum = 0.6 + rock.r;
    const dist = Math.hypot(dx, dd);
    if (dist >= sum) continue;
    const off = clamp(dx / sum, -1, 1);
    const sign = off >= 0.05 ? 1 : off <= -0.05 ? -1 : (rng() < 0.5 ? -1 : 1);
    tire.a = sign * Math.min(1.5, 0.35 + 1.25 * Math.abs(off));
    tire.hop = 0.35;
    tire.hits++;
    count.tireRock++;
    const nx = dist > 1e-6 ? dx / dist : 0; // 岩から押し出す
    const nd2 = dist > 1e-6 ? dd / dist : 1;
    tire.x = rock.x + nx * sum;
    tire.d = rock.d + nd2 * sum;
    return true;
  }
  return false;
}

// RULES 8: 前 7 以内の岩が進む先にあれば、空いている側へよける。
// 0.07 の割合で、気づかずに当たる (岩ごとに 1 回だけ決めて覚える。
// a.rockSeen / a.rockIgnored は人ごとの記憶)。避ける必要がなければ null。
export function rockDodgeX(p, rocks, a, rng) {
  for (const rock of rocks) {
    const dd = rock.d - p.d;
    if (dd <= 0.2 || dd > 7) continue;
    if (Math.abs(rock.x - p.x) > rock.r + 0.95) continue; // 進む先に無い
    if (!a.rockSeen.has(rock.id)) {
      a.rockSeen.add(rock.id);
      if (rng() < 0.07) a.rockIgnored.add(rock.id);
    }
    if (a.rockIgnored.has(rock.id)) continue;
    // 空いている側に寄せる (左右の空きを比べる)
    const left = rock.x - rock.r + FENCE - 0.6;
    const right = FENCE - 0.6 - rock.x - rock.r;
    const dir = right > left ? 1 : -1;
    return clamp(rock.x + dir * (rock.r + 0.9), -FENCE + 0.5, FENCE - 0.5);
  }
  return null;
}