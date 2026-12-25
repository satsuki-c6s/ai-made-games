// 遊びの計算の入口 (RULES 10)。中は js/sim/ に分けてある (1 file は 400 行まで)。
//   core.js … createSim の本体 (坂・人・タイヤ・刻みの順・勝ち負け)
//   ai.js   … 相手 29 人の考え (RULES 8)
//   rocks.js … 岩の列と岩よけ (RULES 6・8)
export { createSim } from './sim/core.js';