// レベル上がり (002 で core.js から分けた)。計算は 1 字も変えない。
import { NEEDS, sfx } from './data.js';
import { TOOL_NAMES } from './tools/index.js';
import { FUSIONS } from './fusions/index.js';   // 089: 工具の合体

export function levelTick(ctx) {
  const { S, rng } = ctx;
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
    // 089: 合体 — needs の 2 つが両方とも一番上の段 (5) で、まだ取っていない合体が
    // あれば、3 枚目を金の札 { fusion: id に置きかえる。乱数は使わない (列はズレない)。
    for (const fid in FUSIONS) {
      const f = FUSIONS[fid];
      if (S.fusions && S.fusions[fid]) continue;
      let ready = true;
      for (const t of f.needs) if ((S.tools[t] || 0) < 5) { ready = false; break; }
      if (ready) { picks[2] = { fusion: fid }; break; }
    }
    S.choices = picks;
    S.phase = 'choice';
    return;   // 一度に 2 つ上がった時は、選んでから続けてもう一度(次の刻みでtrigger)
  }
}

export function choose(ctx, i) {
  const { S } = ctx;
  if (S.phase !== 'choice' || !S.choices) return;
  const c = S.choices[i];
  if (c === 'lunch') S.hp = Math.min(S.maxHp, S.hp + 30);
  else if (c != null && typeof c === 'object' && c.fusion) {
    // 089: 合体の札 — 取ったことを覚える (始めて使う時に作る)。元の 2 つの工具はそのまま働く。
    S.fusions = S.fusions ?? {};
    S.fusions[c.fusion] = true;
  } else if (TOOL_NAMES.includes(c)) {
    // 待ち時間は tools/index.js の wait が、cds に数が無ければ工具の first から始める (004)。
    S.tools[c] = Math.min(5, S.tools[c] + 1);
  }
  S.choices = null;
  S.phase = 'play';
}