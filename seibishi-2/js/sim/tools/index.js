// 工具の表 (004): 1 工具 1 file。TOOLS (id → 表)・TOOL_NAMES (順)・
// wait (待ち時間)・toolTick (毎刻みの計算) をここから出す。
// 新しい工具は file を 1 つ足して、この順の表に足すだけでよい。
import NEJI from './neji.js';
import SPANA from './spana.js';
import DEN from './den.js';
import DRONE from './drone.js';
import JISYAKU from './jisyaku.js';
import TEKKOTSU from './tekkotsu.js';

export const TOOL_NAMES = ['neji', 'spana', 'den', 'drone', 'jisyaku', 'tekkotsu'];

export const TOOLS = {
  neji: NEJI, spana: SPANA, den: DEN,
  drone: DRONE, jisyaku: JISYAKU, tekkotsu: TEKKOTSU,
};

// 待ち時間を減らして、0 以下になったら true を返す。
// ctx.cds に数が無い時は、その工具の first から始める (NaN にならない)。
export function wait(ctx, tool, dt) {
  if (!Number.isFinite(ctx.cds[tool.id])) ctx.cds[tool.id] = tool.first ?? 0;
  ctx.cds[tool.id] -= dt; return ctx.cds[tool.id] <= 0;
}

// 毎刻み: TOOL_NAMES の順に「1 段より上なら tick」。無ければ idle も呼ぶ
// (出した後の光を消す・0 段でも動き続ける物など)。計算の順は従来と同じ。
export function toolTick(ctx, dt) {
  const tools = ctx.S.tools;
  for (let i = 0; i < TOOL_NAMES.length; i++) {
    const t = TOOLS[TOOL_NAMES[i]];
    const lv = tools[t.id];
    if (lv > 0) t.tick(ctx, lv, dt);
    if (t.idle) t.idle(ctx, dt);
  }
}