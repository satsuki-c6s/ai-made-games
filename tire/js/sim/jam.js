// じゃま (RULES 5)。push 1 個で: 手を伸ばす tell の後に、相手の場所で
// 「引きはがす・横へ押す・服を引っ張る・押し返す」を決める。
// core.js から呼ばれ、S の people/tire/count を書き換える (純粋な JS)。
const TELL = 0.35;     // 手を伸ばす時間 (前 0.8 倍)
const COOL = 1.5;      // 次に押せるまで
const RANGE = 1.3;     // 相手を選ぶ間
const RES_RANGE = 1.9; // tell 終わりの成功の間
const PUSH_SHIFT = 1.6, PUSH_T = 0.3;
const FENCE = 12;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function makeJam({ S, people, tire, ai, distTo, releaseCling }) {
  for (const a of ai) {
    a.jamLast = -1; // じゃました相手 (続けて 2 回まで)
    a.jamHits = 0;
    a.slow = 0;     // 服を引っ張られた: 前の速さ 0.5 倍の残り秒
    a.haste = 0;    // 引っ張った後: 自分 1.25 倍の残り秒
    a.pushDir = 0;  // 押された向き (pushed の中で横へずらす)
  }

  // 選べる相手: 自分でなく、fall/up/roll でなく、safe でなく、
  // 「続けて 2 回した相手」でない (ほかの人にすれば数え直す)
  function eligible(q, p) {
    if (q.id === p.id) return false;
    if (q.st === 'fall' || q.st === 'up' || q.st === 'roll') return false;
    if (q.safe > 0) return false;
    const a = ai[p.id];
    if (a.jamLast === q.id && a.jamHits >= 2) return false;
    return true;
  }

  function pickTarget(p) {
    // タイヤにしがみついている人が 1.3 以内にいれば、まずその人 (RULES 5)
    if (tire.by !== -1) {
      const c = people[tire.by];
      if (c && eligible(c, p) && distTo(p, c.x, c.d) <= RANGE) return c;
    }
    let best = null, bd = RANGE;
    for (const q of people) {
      if (!eligible(q, p)) continue;
      const d = distTo(p, q.x, q.d);
      if (d <= bd) { bd = d; best = q; }
    }
    return best;
  }

  function whiff(p) { // だめなら自分が 0.5 秒よろける (走っている時だけ)
    S.count.whiff++;
    if (p.st === 'run') { p.st = 'stagger'; p.t = 0.5; p.vx = 0; p.vd = 0; }
  }

  function onPress(p) {
    if (p.cool > 0 || p.tell > 0) return;
    p.cool = COOL;
    const t = pickTarget(p);
    if (!t) { whiff(p); return; } // 押した時に相手がいなくても 0.5 秒よろける
    p.tell = TELL;
    p.target = t.id;
  }

  function resolve(p) {
    const a = ai[p.id];
    const t = p.target >= 0 ? people[p.target] : null;
    p.target = -1;
    if (!t || !eligible(t, p)) { whiff(p); return; }
    if (distTo(p, t.x, t.d) > RES_RANGE) { whiff(p); return; }
    if (t.st === 'jump') { S.count.dodge++; whiff(p); return; } // 跳んでかわされた
    if (t.st === 'fall' || t.st === 'up' || t.st === 'roll' || t.safe > 0) { whiff(p); return; }
    if (t.st === 'dive') return; // dive 中の人には何も起きない
    const dx = t.x - p.x, dd = t.d - p.d;
    const b = ai[t.id];
    if (t.st === 'cling') { // 引きはがす: 相手は 0.7 秒よろけ、タイヤはまた自由に転がる
      releaseCling(0.7);
      S.count.pulledOff++;
    } else if (Math.abs(dx) > Math.abs(dd)) { // 横 → 押す: 0.3 秒かけて横へ 1.6
      t.st = 'pushed'; t.t = PUSH_T; t.vx = 0; t.vd = 0;
      b.pushDir = dx >= 0 ? 1 : -1;
      // 絵の目印 (A08 二周目): 押した手は 0.3 秒相手側へ伸ばしたまま (followS = 横の向き)
      p.followT = 0.3; p.followS = dx >= 0 ? 1 : -1;
      S.count.push++;
    } else if (dd > 0) { // 前 → 服を引っ張る: 相手 0.5 倍 0.6 秒・自分 1.25 倍 0.3 秒
      b.slow = 0.6; a.haste = 0.3;
      // 絵の目印 (A08。計算には影響しない): 引っ張られた人は 0.6 秒「つかまれて
      // 遅れる形」、引っ張った人は 0.3 秒「服をまだ持っている形」
      t.pulled = 0.6; p.grabT = 0.3;
      S.count.pull++;
    } else { // 後ろ → 押し返す: 相手は 0.5 秒よろける
      t.st = 'stagger'; t.t = 0.5; t.vx = 0; t.vd = 0;
      // 絵の目印 (A08 二周目): 押し返した両手は 0.3 秒前へ伸ばしたまま (followS = 0)
      p.followT = 0.3; p.followS = 0;
      S.count.back++;
    }
    // 同じ相手には続けて 2 回まで。ほかの人にすれば数え直す
    if (a.jamLast === t.id) a.jamHits++;
    else { a.jamLast = t.id; a.jamHits = 1; }
  }

  // pushed の間: 横へ PUSH_SHIFT ずらす (速さは絵の傾きにも使う)。
  // 最後のコマは残り秒までだけ動かして、合計がちょうど PUSH_SHIFT になる
  function pushedMove(p, dt) {
    const a = ai[p.id];
    const step = Math.min(dt, p.t);
    p.vx = a.pushDir * (PUSH_SHIFT / PUSH_T);
    p.vd = 0;
    p.x = clamp(p.x + p.vx * step, -FENCE + 0.35, FENCE - 0.35);
  }

  // 前の速さにかける倍率: tell 0.8・引っ張った後 1.25・服を引っ張られて 0.5
  function factor(p) {
    const a = ai[p.id];
    let f = 1;
    if (p.tell > 0) f *= 0.8;
    if (a.haste > 0) f *= 1.25;
    if (a.slow > 0) f *= 0.5;
    return f;
  }

  function tick(p, dt) {
    const a = ai[p.id];
    if (a.slow > 0) a.slow -= dt;
    if (a.haste > 0) a.haste -= dt;
    if (p.pulled > 0) p.pulled = Math.max(0, p.pulled - dt);
    if (p.grabT > 0) p.grabT = Math.max(0, p.grabT - dt);
    if (p.followT > 0) p.followT = Math.max(0, p.followT - dt);
  }

  function canJam(p) { // AI 用: 今選べる相手がいるか
    return p.cool <= 0 && p.tell <= 0 && pickTarget(p) !== null;
  }

  return { onPress, resolve, pushedMove, factor, tick, canJam, TELL };
}