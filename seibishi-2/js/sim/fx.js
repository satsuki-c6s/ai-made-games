// 倒した時の手ごたえ (RULES 10): 部品 (歯車・ばね・板) が飛び散って 0.5 秒で消える・小さな火花。
// まとめて倒した時は火花が多くなり速く飛ぶ (もっと派手に)。純粋な計算 (乱数は種つきの rng)。
// 部品は RULES 12 のどおり同時 400 個まで。超えたら古い物から消す。
// A01 2 周目: まとめて倒した時 (4 体以上または大物) に衝撃の輪の目印 (S.killRings) を置く。
// A01 4 周目: 8 体以上 (と大物) の輪に echo の目印を足す (2 枚目の衝撃波。描画用)。
// 輪と火花の大きさ (s) は倒した数から決めるだけなので乱数を消費しない (乱数列はズレない)。
// A016: 部品に 倒れた敵の種類 (kind) と 半径 (r) と 明るい色か (lite) を足す。
//   はじける光 (S.pops) を 倒れた 1 体につき 1 つ置く (描画は js/view/fx.js)。
//   乱数は 1 回も足さない (部品と火花の計算はそのまま)。
import { isBoss } from './kinds/roles.js';   // 043b: 大物の見分けは 1 か所から

const MAX_PARTS = 400;
const MAX_SPARKS = 300;
const MAX_RINGS = 12;
const MAX_POPS = 120;

// A14 5 周目: 上限超えの時、前は splice(0,n) で新品の配列を作っていた。
// その場で前側を詰めて古くした物から捨てる (新品の配列は作らない。順は従来どおり)。
function trimOldest(arr, max) {
  const n = arr.length - max;
  if (n <= 0) return;
  for (let i = 0; i < arr.length - n; i++) arr[i] = arr[i + n];
  arr.length = max;
}

// 倒した 1 体分の部品と火花。nKills は同じ刻みに倒れた数 (多いほど派手に)。
// withRing は「この刻みの最初に倒れた 1 体」の目印 (衝撃の輪は 1 出来事 1 つだけ)。
export function spawnKillFx(S, rng, e, nKills, withRing) {
  const boss = isBoss(e.kind);   // 043b: 大物の見分けは 1 か所から
  const nParts = boss ? 20 : 5;                 // 大物を倒す: 大きな部品 20 個 (RULES 10)
  const boost = 1 + Math.min(1, (nKills - 1) * 0.12);
  const y0 = Math.max(0.25, e.r);
  const l0 = S.parts.length;   // A016: 明るい色は 3 個に 1 個 (今ある部品の数から数える)
  for (let i = 0; i < nParts; i++) {
    const a = rng() * Math.PI * 2;
    const sp = (1.6 + rng() * 2.4) * boost * (boss ? 1.5 : 1);
    S.parts.push({
      x: e.x, y: y0, z: e.z,
      vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 2.6 + rng() * 3.2,
      k: i % 3,                                 // 0 歯車・1 ばね・2 板
      big: boss ? 1 : 0,                       // 大物の部品は大きい (描画側の目印)
      rot: rng() * Math.PI * 2, rv: (rng() - 0.5) * 24,
      t: 0.5,                                  // 0.5 秒で消える
      kind: e.kind, r: e.r,                    // A016: どの敵の色か (描画側が塗る)
      lite: (l0 + i) % 3 === 0 ? 1 : 0,         // A016: 3 個に 1個は白に近い明るい色
    });
  }
  // A016: はじける光 (倒れた 1 体につき 1 つ)。乱数は読まない。0.22 秒で消える。
  if (!S.pops) S.pops = [];
  S.pops.push({ x: e.x, z: e.z, r: e.r, kind: e.kind, t: 0.22, t0: 0.22 });
  if (S.pops.length > MAX_POPS) trimOldest(S.pops, MAX_POPS);
  const nSp = boss ? 16 : 2 + Math.min(10, nKills);   // まとめて倒すほど火花が多い
  const spS = boss ? 1.5 : 1 + Math.min(0.9, (nKills - 1) * 0.09);   // まとめて倒すほど大きい火花
  for (let i = 0; i < nSp; i++) {
    const a = rng() * Math.PI * 2;
    const sp = (2.5 + rng() * 4) * boost;
    S.sparks.push({
      x: e.x, y: y0, z: e.z,
      vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 1.5 + rng() * 3.5,
      t: 0.18 + rng() * 0.14,
      s: spS,
    });
  }
  // まとめて倒した時 (4 体以上) と大物: 衝撃の輪が広がる目印 (描画用。もっと派手に)。
  // 輪は 1 出来事 1 つ (最初に倒れた 1 体だけ。大物は常に自分の輪を持つ)。
  if (boss || (withRing && nKills >= 4)) {
    // echo: 8 体以上のまとめ倒し (と大物) は 2 枚目の衝撃波が広がる目印。
    S.killRings.push({
      x: e.x, z: e.z, t: 0.28, t0: 0.28, n: nKills, boss: boss ? 1 : 0,
      echo: (boss || nKills >= 8) ? 1 : 0,
    });
    if (S.killRings.length > MAX_RINGS) trimOldest(S.killRings, MAX_RINGS);
  }
  if (S.parts.length > MAX_PARTS) trimOldest(S.parts, MAX_PARTS);
  if (S.sparks.length > MAX_SPARKS) trimOldest(S.sparks, MAX_SPARKS);
}

// 部品と火花の動き (1 刻みごと)。床についたら少しはねて転がる。
// A14 5 周目: 前は期限切れの度に splice(i,1) で新品の 1 要素配列と詰め直し。
// 今はその場で順に詰める (順は従来どおり。新品の配列は作らない)。
export function fxTick(S, dt) {
  // 衝撃の輪は 0.28 秒で消える。
  const rings = S.killRings;
  if (rings) {
    let w = 0;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if ((r.t -= dt) > 0) rings[w++] = r;
    }
    rings.length = w;
  }
  // A016: はじける光は 0.22 秒で消える (t を減らし 0 で捨てる。順は従来どおり)。
  const pops = S.pops;
  if (pops) {
    let wp = 0;
    for (let i = 0; i < pops.length; i++) {
      const q = pops[i];
      if ((q.t -= dt) > 0) pops[wp++] = q;
    }
    pops.length = wp;
  }
  let w = 0;
  for (let i = 0; i < S.parts.length; i++) {
    const p = S.parts[i];
    p.t -= dt;
    if (p.t <= 0) continue;
    p.vy -= 14 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.06) { p.y = 0.06; p.vy = -p.vy * 0.35; p.vx *= 0.7; p.vz *= 0.7; }
    p.rot += p.rv * dt;
    S.parts[w++] = p;
  }
  S.parts.length = w;
  w = 0;
  for (let i = 0; i < S.sparks.length; i++) {
    const s = S.sparks[i];
    s.t -= dt;
    if (s.t <= 0) continue;
    s.vy -= 9 * dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    if (s.y < 0.04) { s.y = 0.04; s.vy = 0; s.vx *= 0.8; s.vz *= 0.8; }
    S.sparks[w++] = s;
  }
  S.sparks.length = w;
}