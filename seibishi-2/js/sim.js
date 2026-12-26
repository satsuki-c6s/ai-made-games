// 遊びの計算の入口。中身は js/sim/ に分けてある(RULES 11・12)。
// three.js・DOM・時計・Math.random は使わない。node でそのまま動く。
import { createSim as coreCreateSim } from './sim/core.js';
import { TOOL_NAMES } from './sim/tools/index.js';
export { FIELD, DT, NEEDS } from './sim/data.js';
export { TOOLS, TOOL_NAMES } from './sim/tools/index.js';
export { KINDS } from './sim/kinds/index.js';

// 093b: 始めの工具 (勲章の板 js/goalsui.js が setStartTool で選ぶ)。
//   計算の file (js/sim/) は変えない。start.tools のある時 (js/main.js の startGame)
//   だけ、ねじ飛ばし (neji 1) に足して 1 段目から持たせる。無ければ従来どおり。
let startTool = null;
export function setStartTool(id) {
  startTool = (typeof id === 'string' && TOOL_NAMES.includes(id)) ? id : null;
}
export function getStartTool() { return startTool; }
export function createSim(seed = 1, start = {}) {
  if (startTool && start && start.tools) {
    start = { ...start, tools: { [startTool]: 1, ...start.tools } };
  }
  return coreCreateSim(seed, start);
}