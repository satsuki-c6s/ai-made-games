// 遊びの計算のかん (RULES 10)。純粋な JavaScript (three・DOM・時計・Math.random 無し)。
// 乱数は種つきの自分だけの関数 (坂・人・AI・岩・岩当たり・動物で別々の列)。同じ種なら毎回同じ結果。
// 範囲: 坂・30 人の並び・走る・左右・速める・ゆるめる・柵・タイヤが転がる・岩・
// タイヤと岩・人と岩 (転ぶ)・羊の群れと牛 (RULES 6)・AI の岩よけ・飛びつく・
// canReach・しがみつく・勝ち負け・最後の形・じゃま (RULES 5)。
import { makeRockField, hitRock, tireRockHit } from './rocks.js';
import { makeThinker } from './ai.js';
import { makeAnimalField, hitAnimal, tireAnimalHit } from './animals.js';
import { makeJam } from './jam.js';

const DT = 1 / 60;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function makeRng(seed) {
  let s = (Math.floor(seed) >>> 0) || 1;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TIRE_BASE = [7.2, 8.3, 9.8]; // なだらか・ふつう・急
const RUN_SPEED = 7.5;
const FENCE = 12;

export function createSim(seed = 1, start = {}) {
  const slopeRng = makeRng(seed * 3 + 1);   // 坂の列
  const peopleRng = makeRng(seed * 3 + 2);  // 人の列 (並び・性格・skill・lane)
  const aiRng = makeRng(seed * 3 + 3);      // AI の考えの列
  const rockRng = makeRng(seed * 3 + 4);   // 岩の配置の列
  const hitRng = makeRng(seed * 3 + 5);   // 岩・牛当たりの乱数 (|off| < 0.05 の左右)
  const animalRng = makeRng(seed * 3 + 6); // 動物の列 (RULES 6)

  // --- 坂 (RULES 1): 40 ごとに 0 なだらか・1 ふつう・2 急。始めの 3 つは 0・0・1。d<0 は 1 つ目と同じ
  const segSlope = [0, 0, 1];
  function slopeAt(d) {
    const k = Math.floor(d / 40);
    if (k < 0) return 0;
    while (segSlope.length <= k) segSlope.push(Math.floor(slopeRng() * 3));
    return segSlope[k];
  }

  // --- 人 (RULES 3 の並び): 横 15 人 × 2 列。間は横 1.5・前後 1.6。前の列が d=0。自分は真ん中 (x=0)。相手 29 人は chase 18・block 6・follow 5 を混ぜる。
  const slots = [];
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 15; i++) slots.push({ x: (i - 7) * 1.5, d: r === 0 ? 0 : -1.6 });
  }
  const kinds = [];
  for (let i = 0; i < 18; i++) kinds.push('chase');
  for (let i = 0; i < 6; i++) kinds.push('block');
  for (let i = 0; i < 5; i++) kinds.push('follow');
  for (let i = kinds.length - 1; i > 0; i--) { // 種つきの乱日で混ぜる
    const j = Math.floor(peopleRng() * (i + 1));
    const t = kinds[i]; kinds[i] = kinds[j]; kinds[j] = t;
  }
  const rest = [];
  for (let i = 0; i < slots.length; i++) if (i !== 7) rest.push(i);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(peopleRng() * (i + 1));
    const t = rest[i]; rest[i] = rest[j]; rest[j] = t;
  }

  const people = [];
  const ai = []; // AI の記憶 (S の形を RULES 10 のままにしておくため、人の外に持つ)
  function addPerson(id, kind, x, d) {
    const skill = peopleRng();
    people.push({
      id, kind, x, d, st: 'run', t: 0, safe: 0, cool: 0, tell: 0, target: -1,
      vx: 0, vd: RUN_SPEED, pulled: 0, grabT: 0, followT: 0, followS: 0, // 絵の目印 (jam.js が塞げる。A08)
    });
    ai.push({
      skill,
      factor: kind === 'you' ? 1 : 0.97 + 0.02 * skill,
      lane: peopleRng() * 10 - 5,
      think: peopleRng() * 0.25, // 人ごとに時をずらす
      dir: 0,                    // 飛びつく向き (ラジアン。0 が前)
      rockSeen: new Set(),      // 進み先で見た岩 (RULES 8 のよけの記憶)
      rockIgnored: new Set(),   // 0.07 の割合で気づかなかった岩
      anSeen: new Set(),        // 進み先で見た羊・牛
      anIgnored: new Set(),     // 0.07 の割合で気づかなかった羊・牛
      hitSheep: new Set(),      // かかった羊 (同じ羊には 1 回だけよろける)
      input: { x: 0, z: 0, jump: false, dive: false },
    });
  }
  addPerson(0, 'you', 0, 0);
  if (start.you) { // 点検用: 自分の場所を変えて始める (RULES 10 の start)
    if (Number.isFinite(start.you.x)) people[0].x = start.you.x;
    if (Number.isFinite(start.you.d)) people[0].d = start.you.d;
  }
  if (Array.isArray(start.rivals)) { // 点検用: 相手の人数か [{ kind, x, d }] の一覧
    for (let i = 0; i < start.rivals.length; i++) {
      const r = start.rivals[i];
      addPerson(i + 1, r.kind || 'chase', r.x || 0, r.d || 0);
    }
  } else {
    const n = start.rivals === undefined ? 29 : start.rivals;
    for (let i = 0; i < n; i++) addPerson(i + 1, kinds[i], slots[rest[i]].x, slots[rest[i]].d);
  }

  // --- 岩 (RULES 6): rocks: false で自動では出さない。put は後の回でも使える
  const field = start.rocks === false ? null : makeRockField(rockRng);
  // --- 動物 (RULES 6): animals: false で自動では出さない。put の動物は常に置く
  const afield = makeAnimalField(animalRng,
    (start.put || []).filter(it => it.kind === 'sheep' || it.kind === 'cow'),
    start.animals !== false);

  const S = {
    phase: 'play',
    time: start.time || 0,
    streak: start.streak || 0,
    last: false,
    canReach: false,
    winner: -1,
    rank: 0,
    people,
    tire: {
      x: (start.tire && start.tire.x) || 0,
      d: (start.tire && start.tire.d) || 4,
      a: 0, v: 0, hop: 0, soft: 0, by: -1, held: 0, need: 1.35, hits: 0,
    },
    rocks: field ? field.rocks : [],
    animals: afield.animals,
    bells: afield.bells,
    count: {
      dive: 0, grab: 0, miss: 0, pulledOff: 0, pull: 0, push: 0, back: 0, whiff: 0,
      dodge: 0, fallRock: 0, fallCow: 0, manSheep: 0, tireSheep: 0, tireRock: 0, tireCow: 0, tireFence: 0,
    },
    slopeAt,
    step,
  };
  if (Array.isArray(start.put)) { // 点検用: 始めから置く物 (RULES 10)
    for (const it of start.put) {
      if (it.kind === 'rock') {
        S.rocks.push({ id: S.rocks.length, x: it.x, d: it.d, r: it.r });
      }
    }
  }

  const tire = S.tire;

  function distTo(p, x, d) { return Math.hypot(p.x - x, p.d - d); }

  function releaseCling(stagger) {
    if (tire.by === -1) return;
    const p = people[tire.by];
    if (p) { p.st = 'stagger'; p.t = stagger; p.vx = 0; p.vd = 0; }
    tire.by = -1; tire.held = 0;
  }

  const jam = makeJam({ S, people, tire, ai, distTo, releaseCling });
  const thinker = makeThinker({ S, people, tire, ai, aiRng, distTo, jam });

  function startDive(p) {
    p.st = 'dive';
    p.t = 0.45;
    S.count.dive++;
    ai[p.id].dir = thinker.diveDir(p);
    p.vx = 10 * Math.sin(ai[p.id].dir); p.vd = 10 * Math.cos(ai[p.id].dir);
  }

  function runSpeed(p) {
    const sl = slopeAt(p.d);
    let vd = RUN_SPEED + (sl === 2 ? 0.6 : sl === 0 ? -0.3 : 0);
    vd *= ai[p.id].factor;
    if (tire.d - p.d > 10) vd *= 1.05; // タイヤより 10 を超えて後ろの人は速く (RULES 3)
    return vd;
  }

  function moveRun(p, dt, inp) {
    let vd = runSpeed(p);
    const z = clamp(inp.z || 0, -1, 1);
    if (z > 0) vd *= 1.1; else if (z < 0) vd *= 0.2;
    let vx = 4.5 * clamp(inp.x || 0, -1, 1);
    if (z > 0) vx *= 0.5;
    vd *= jam.factor(p); // tell 0.8・引っ張った後 1.25・服を引っ張られて 0.5 (RULES 5)
    p.vx = vx; p.vd = vd;
    p.d += vd * dt;
    p.x = clamp(p.x + vx * dt, -FENCE + 0.35, FENCE - 0.35);
  }

  // 人が岩に当たる (RULES 3) は rocks.js の hitRock。跳んでいる間は半径 0.9 未満の
  // 岩に当たらない。safe の間は転ばない。当たったら rockRock++ は core で数える。

  function updateTire(dt) {
    if (S.last) { // 最後の形 (RULES 7): 速さ 3 でまっすぐ
      tire.a = 0;
      tire.v = 3;
    } else {
      let v = TIRE_BASE[slopeAt(tire.d)];
      v *= 1 - 0.005 * tire.hits; // 当たった回数 1 回ごとに -0.005
      if (S.time > 53) v *= Math.max(0.6, 1 - 0.006 * (S.time - 53));
      let nd = Infinity;
      for (const p of S.people) {
        const dist = distTo(p, tire.x, tire.d);
        if (dist < nd) nd = dist;
      }
      if (nd > 10) v *= 0.8; // 全員が遠い間はタイヤは遅く (RULES 4)
      if (tire.soft > 0) v *= 0.5;
      if (tire.by !== -1) v *= 0.4;
      v *= 1 + 0.03 * Math.min(S.streak, 5);
      tire.v = v;
      tire.a *= 1 - 1.3 * dt; // まっすぐへ戻る
      if (Math.abs(tire.a) < 0.002) tire.a = 0;
    }
    tire.x += tire.v * Math.sin(tire.a) * dt;
    tire.d += tire.v * Math.cos(tire.a) * dt;
    if (tire.hop > 0) {
      tire.hop -= dt; // 当たった後 0.35 秒は小さく跳ね、何にも当たらない (RULES 4)
    } else {
      // 柵 (RULES 4): a が -0.9 倍。当たった回数に入り、しがみついている人は離れる
      const lim = FENCE - 0.6;
      if (tire.x > lim || tire.x < -lim) {
        tire.x = clamp(tire.x, -lim, lim);
        tire.a = -0.9 * tire.a;
        tire.hits++;
        S.count.tireFence++;
        releaseCling(0.7);
      }
      // 岩 (RULES 4): 向きが変わる (rocks.js)。当たった回数に入り、しがみついている人は離れる
      if (tireRockHit(tire, S.rocks, hitRng, S.count)) {
        releaseCling(0.7);
      } else if (tireAnimalHit(tire, S.animals, hitRng, S.count) === 'cow') {
        // 牛 (RULES 4): 向き 0.55 + 1.4 × |off|・hop・しがみついている人は離れる
        releaseCling(0.7);
      }
    }
    if (tire.soft > 0) tire.soft -= dt;
    tire.need = 1.35 - 0.2 * clamp((S.time - 53) / 23, 0, 1);
  }

  function updatePerson(p, dt, inp) {
    if (p.safe > 0) p.safe -= dt;
    if (p.cool > 0) p.cool -= dt;
    if (p.tell > 0) { p.tell -= dt; if (p.tell <= 0) { p.tell = 0; jam.resolve(p); } }
    jam.tick(p, dt);
    const a = ai[p.id];
    if (p.id !== 0) {
      a.think -= dt;
      if (a.think <= 0) { a.think += 0.25; thinker.think(p); }
    }
    const my = p.id === 0 ? inp : a.input;
    switch (p.st) {
      case 'run': {
        if (my.push) { jam.onPress(p); if (p.st !== 'run') break; }
        if (my.jump) { p.st = 'jump'; p.t = 0.6; break; }
        if (my.dive) { startDive(p); break; }
        moveRun(p, dt, my);
        if (hitRock(p, S.rocks)) S.count.fallRock++;
        else hitAnimal(p, S.animals, a, S.count);
        break;
      }
      case 'jump': {
        moveRun(p, dt, my);
        if (hitRock(p, S.rocks)) { S.count.fallRock++; break; }
        if (hitAnimal(p, S.animals, a, S.count)) break;
        p.t -= dt;
        if (p.t <= 0) { p.st = 'run'; p.t = 0; }
        break;
      }
      case 'dive': {
        const th = a.dir;
        p.vx = 10 * Math.sin(th);
        p.vd = 10 * Math.cos(th);
        p.d += p.vd * dt;
        p.x = clamp(p.x + p.vx * dt, -FENCE + 0.35, FENCE - 0.35);
        if (tire.by === -1 && distTo(p, tire.x, tire.d) <= 1.1) {
          p.st = 'cling'; p.t = 0;
          // しがみついた瞬間から、タイヤの後ろ (d が 0.7 手前) に付く
          p.x = tire.x; p.d = tire.d - 0.7;
          p.vx = 0; p.vd = 0;
          tire.by = p.id;
          S.count.grab++;
          break;
        }
        if (hitRock(p, S.rocks)) { S.count.fallRock++; break; }
        if (hitAnimal(p, S.animals, a, S.count)) break;
        p.t -= dt;
        if (p.t <= 0) { p.st = 'roll'; p.t = 1.2; S.count.miss++; }
        break;
      }
      case 'roll': {
        p.vx = 0;
        p.vd = RUN_SPEED * 0.35;
        p.d += p.vd * dt;
        p.t -= dt;
        if (p.t <= 0) { p.st = 'run'; p.t = 0; }
        break;
      }
      case 'fall': { // 岩か牛に当たった時 (RULES 3)。前の速さは 100% から 0 へまっすぐ下がる
        const k = clamp(p.t / 1.3, 0, 1);
        p.vx = 0;
        p.vd = runSpeed(p) * k;
        p.d += p.vd * dt;
        p.t -= dt;
        if (p.t <= 0) { p.st = 'up'; p.t = 0.8; }
        break;
      }
      case 'up': {
        p.vx = 0; p.vd = 0;
        p.t -= dt;
        if (p.t <= 0) { p.st = 'run'; p.t = 0; p.safe = 1.5; }
        break;
      }
      case 'stagger': {
        p.vx = 0;
        p.vd = RUN_SPEED * 0.45;
        p.d += p.vd * dt;
        p.t -= dt;
        if (p.t <= 0) { p.st = 'run'; p.t = 0; }
        break;
      }
      case 'cling': { // タイヤの後ろ (d が 0.7 手前) に付いて一緒に動く
        if (tire.by !== p.id) { p.st = 'run'; p.t = 0; break; }
        p.x = tire.x;
        p.d = tire.d - 0.7;
        p.vx = 0;
        p.vd = tire.v;
        break;
      }
      case 'pushed': { // 横へ 1.6 ずれる (RULES 5 の押す)
        jam.pushedMove(p, dt);
        p.t -= dt;
        if (p.t <= 0) { p.st = 'run'; p.t = 0; }
        break;
      }
      default: break;
    }
  }

  // 人どうしは重ならない (半径 0.35 の円。重なったら両方が少しずつ離れる)
  function separate() {
    for (let i = 0; i < people.length; i++) {
      for (let j = i + 1; j < people.length; j++) {
        const p = people[i], q = people[j];
        if (p.st === 'cling' || q.st === 'cling') continue;
        const dx = q.x - p.x, dd = q.d - p.d;
        const dist = Math.hypot(dx, dd);
        if (dist < 0.7 && dist > 1e-6) {
          const push = (0.7 - dist) / 2;
          const nx = dx / dist, nd = dd / dist;
          p.x -= nx * push; p.d -= nd * push;
          q.x += nx * push; q.d += nd * push;
          p.x = clamp(p.x, -FENCE + 0.35, FENCE - 0.35);
          q.x = clamp(q.x, -FENCE + 0.35, FENCE - 0.35);
        }
      }
    }
  }

  function updateEnd() {
    if (tire.by !== -1) {
      tire.held += DT;
      if (tire.held >= tire.need || S.last) { // 最後の形はしがみついた人がすぐ勝つ
        S.winner = tire.by;
        S.phase = S.winner === 0 ? 'win' : 'lose';
      }
    } else {
      tire.held = 0;
    }
    // 順位: タイヤからの近さ (1〜30 位)
    const order = people.map(p => p.id)
      .sort((u, v) => distTo(people[u], tire.x, tire.d) - distTo(people[v], tire.x, tire.d));
    S.rank = order.indexOf(0) + 1;
  }

  function updateReach() {
    S.canReach = thinker.canReachFrom(people[0]);
  }

  function step(input = {}) {
    if (S.phase !== 'play') return S;
    S.time += DT;
    if (S.time >= 150) S.last = true;
    // 岩と動物 (RULES 10 の刻みの順: 時計 → 岩と動物 → タイヤ → 人)
    if (field) field.ensure(Math.max(tire.d, S.people[0].d) + 150);
    let frontD = tire.d; // 動物の場所は一番前の人とタイヤの前の方から 30 (RULES 6)
    for (const p of S.people) if (p.d > frontD) frontD = p.d;
    afield.update(S.time, frontD, DT);
    updateTire(DT);
    for (const p of S.people) updatePerson(p, DT, input);
    separate();
    updateEnd();
    updateReach();
    return S;
  }

  return S;
}