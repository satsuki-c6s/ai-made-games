// 羊の群れと牛 (RULES 6・4・3)。純粋な JavaScript (three・DOM・時計・Math.random 無し)。
// 羊: 始めは 8〜14 秒、その後は 15〜20 秒ごとに、5〜8 匹が片方の柵の外から
// 1 列 (間 1.3) で入り、1 秒に 2.2 で横切る。場所は一番前の人とタイヤの
// 前の方から 30 先。人が当たると 0.5 秒よろける (同じ羊には 1 回だけ)。
// 牛: 始めは 20〜35 秒、その後は 30〜45 秒ごとに 1 頭。同じく 30 先の x -9〜9。
// 半分は止まって草を食べ、半分は真ん中へ向かって 1 秒に 0.8 で歩く。
// 人が当たると転ぶ。どちらも跳べば越えられる (RULES 3)。
// 出る 2 秒前から bells に入れる (RULES 6: 鈴と鳴き声と、画面の上の小さな絵)。

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const SHEEP_R = 0.55;
const COW_R = 1.1;

// 動物の列。rng は種つきの乱数 (core の animalRng)。initial は start.put の
// 動物 (点検用)。auto = false なら自動では出さない (start.animals: false)。
export function makeAnimalField(rng, initial = [], auto = true) {
  const animals = [];
  const bells = [];
  let idSeq = 0;
  let nextSheep = 8 + rng() * 6; // 始めは 8〜14 秒
  let nextCow = 20 + rng() * 15; // 始めは 20〜35 秒
  let sheepBell = false, cowBell = false;

  function add(kind, x, d, vx, r) {
    animals.push({ id: idSeq++, kind, x, d, vx, r, dist: 0, tireHit: false });
  }
  for (const it of initial) {
    if (it.kind === 'sheep') add('sheep', it.x, it.d, it.vx || 0, it.r || SHEEP_R);
    else if (it.kind === 'cow') add('cow', it.x, it.d, it.vx || 0, it.r || COW_R);
  }

  // 1 刻みぶん。time は今の時刻、frontD = 一番前の人とタイヤの前の方、dt = 刻み
  function update(time, frontD, dt) {
    if (auto) {
      // 鈴 (RULES 6): 出る 2 秒前から知らせる
      if (!sheepBell && time >= nextSheep - 2) { sheepBell = true; bells.push({ kind: 'sheep', at: nextSheep }); }
      if (!cowBell && time >= nextCow - 2) { cowBell = true; bells.push({ kind: 'cow', at: nextCow }); }
      let sSpawned = false, cSpawned = false;
      while (time >= nextSheep) { // 羊の群れ: 片方の柵の外から 1 列 (間 1.3) で
        const n = 5 + Math.floor(rng() * 4); // 5〜8 匹
        const side = rng() < 0.5 ? -1 : 1;
        for (let i = 0; i < n; i++) {
          add('sheep', side * (12.8 + i * 1.3), frontD + 30, -side * 2.2, SHEEP_R);
        }
        nextSheep += 15 + rng() * 5; // その後は 15〜20 秒ごと
        sSpawned = true;
      }
      while (time >= nextCow) { // 牛: 1 頭。半分は止まって草を食べる
        const x = -9 + rng() * 18;
        const eating = rng() < 0.5;
        add('cow', x, frontD + 30, eating ? 0 : (x >= 0 ? -0.8 : 0.8), COW_R);
        nextCow += 30 + rng() * 15; // その後は 30〜45 秒ごと
        cSpawned = true;
      }
      if (sSpawned) sheepBell = false;
      if (cSpawned) cowBell = false;
    }
    // 鈴は動物が出たら消す (もうすぐ出る物ではない)
    for (let i = bells.length - 1; i >= 0; i--) if (bells[i].at <= time) bells.splice(i, 1);
    // 動く。動いた距離 dist は足の位相に使う (MOTION 8: 動く速さに足を合わせる)
    for (let i = animals.length - 1; i >= 0; i--) {
      const an = animals[i];
      an.x += an.vx * dt;
      an.dist += Math.abs(an.vx) * dt;
      if (an.kind === 'cow' && an.vx !== 0 && Math.abs(an.x) <= 0.3) an.vx = 0; // 真ん中へ着いた
      const gone = an.kind === 'sheep'
        ? (an.vx > 0 && an.x > 14) || (an.vx < 0 && an.x < -14) // 向う側の柵を過ぎたら
        : an.d < frontD - 100; // 牛はうしろのタイヤも届くくらいは残す
      if (gone) animals.splice(i, 1);
    }
  }
  return { animals, bells, update };
}

// 人が羊・牛に当たる (RULES 3・6): 羊 → 0.5 秒よろける (同じ羊には 1 回だけ、
// mem.hitSheep は人ごとの記憶)。牛 → 転ぶ (fall 1.3 秒)。跳んでいる間は
// 当たらない (跳べば越えられる)。safe の間は当たらない。
// 当たったら 'sheep' | 'cow'、当たらなければ null を返す (回数はここで数える)
export function hitAnimal(p, animals, mem, count) {
  if (p.safe > 0) return null;
  if (p.st !== 'run' && p.st !== 'jump' && p.st !== 'dive') return null;
  for (const an of animals) {
    const sum = 0.35 + an.r;
    const dx = p.x - an.x, dd = p.d - an.d;
    if (dx * dx + dd * dd >= sum * sum) continue;
    if (p.st === 'jump') continue; // 跳んでいる間は羊・牛に当たらない
    const dist = Math.hypot(dx, dd) || 1;
    p.x = an.x + dx / dist * sum; // 動物から押し出す
    p.d = an.d + dd / dist * sum;
    p.vx = 0;
    if (an.kind === 'sheep') {
      if (mem.hitSheep.has(an.id)) continue; // 同じ羊には 1 回だけ
      mem.hitSheep.add(an.id);
      p.st = 'stagger'; p.t = 0.5;
      count.manSheep++;
      return 'sheep';
    }
    p.st = 'fall'; p.t = 1.3;
    count.fallCow++;
    return 'cow';
  }
  return null;
}

// タイヤと牛 (RULES 4): 向きが変わる。off = (tire.x - cow.x) ÷ (半径の和)。
// 新しい a の大きさは 0.55 + 1.4 × |off| (1.5 まで)。向きは off の側。
// 当たった後 0.35 秒 hop。タイヤと羊 (RULES 4): 羊には向きを変えられない。
// 同じ羊には 1 回だけ。受け止められてから 1 秒は 0.5 (tire.soft)。
// 当たったら 'cow' | 'sheep'、当たらなければ null を返す
export function tireAnimalHit(tire, animals, rng, count) {
  for (const an of animals) {
    const sum = 0.6 + an.r;
    const dx = tire.x - an.x, dd = tire.d - an.d;
    const dist = Math.hypot(dx, dd);
    if (dist >= sum) continue;
    if (an.kind === 'cow') {
      const off = clamp(dx / sum, -1, 1);
      const sign = off >= 0.05 ? 1 : off <= -0.05 ? -1 : (rng() < 0.5 ? -1 : 1);
      tire.a = sign * Math.min(1.5, 0.55 + 1.4 * Math.abs(off));
      tire.hop = 0.35;
      tire.hits++;
      count.tireCow++;
      const nx = dist > 1e-6 ? dx / dist : 0; // 牛から押し出す
      const nd2 = dist > 1e-6 ? dd / dist : 1;
      tire.x = an.x + nx * sum;
      tire.d = an.d + nd2 * sum;
      return 'cow';
    }
    if (an.tireHit) continue; // 同じ羊には 1 回だけ
    an.tireHit = true;
    tire.soft = 1; // 羊に受け止められてから 1 秒は 0.5
    count.tireSheep++;
    return 'sheep';
  }
  return null;
}

// RULES 8: 前 7 以内の羊・牛が進む先にあれば、空いている側へよける。
// 0.07 の割合で、気づかずに当たる (動物ごとに 1 回だけ決めて覚える。
// a.anSeen / a.anIgnored は人ごとの記憶)。避ける必要がなければ null。
export function animalDodgeX(p, animals, a, rng) {
  for (const an of animals) {
    const dd = an.d - p.d;
    if (dd <= 0.2 || dd > 7) continue;
    if (Math.abs(an.x - p.x) > an.r + 0.95) continue; // 進む先に無い
    if (!a.anSeen.has(an.id)) {
      a.anSeen.add(an.id);
      if (rng() < 0.07) a.anIgnored.add(an.id);
    }
    if (a.anIgnored.has(an.id)) continue;
    // 空いている側に寄せる (左右の空きを比べる)
    const left = an.x - an.r + 12 - 0.6;
    const right = 12 - 0.6 - an.x - an.r;
    const dir = right > left ? 1 : -1;
    return clamp(an.x + dir * (an.r + 0.9), -12 + 0.5, 12 - 0.5);
  }
  return null;
}