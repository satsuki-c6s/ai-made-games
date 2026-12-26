// 場所の表 (005): 1 場所 1 file。STAGES (id → 場所) と getStage をここから出す。
// createSim は start.stage (無ければ 'yard') の場所を使い、ctx.stage に置く。
// 新しい場所は file を 1 つ足して、この表に足すだけでよい。
import YARD from './yard.js';
import PORT from './port.js';
import SOKO from './soko.js';   // 062: 部品倉庫
import OKUJO from './okujo.js';   // 067: 発電所の屋上

export const STAGES = { yard: YARD, port: PORT, soko: SOKO, okujo: OKUJO };

// 名前の場所。知らない名前なら yard。
export function getStage(name) {
  return (name && STAGES[name]) || YARD;
}
