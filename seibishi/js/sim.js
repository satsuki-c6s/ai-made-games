// 遊びの計算の入口。中身は js/sim/ に分けてある(RULES 11・12)。
// three.js・DOM・時計・Math.random は使わない。node でそのまま動く。
export { createSim } from './sim/core.js';
export { FIELD, DT, KINDS, NEEDS, TOOLS, TOOL_NAMES } from './sim/data.js';