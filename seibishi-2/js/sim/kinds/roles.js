// 「大物かどうか」の見分けを 1 か所にまとめた file (043b)。three.js も DOM も使わない。
// isBoss(kind): 大物か (kind の表の boss: true)。つかみクレーン・大かまど・大いかり。
// isMid / isLast(stage, kind): その場所の mid / last の種類か。
//   stage は js/sim/stages/index.js の表の物か、その id の文字。どちらでも受ける。
// bossName(kind): 大物の名前 (名前の帯用)。
import { KINDS } from './index.js';
import { getStage } from '../stages/index.js';

export function isBoss(kind) {
  return KINDS[kind]?.boss === true;
}

function stageOf(stage) {
  return typeof stage === 'string' ? getStage(stage) : stage;
}

export function isMid(stage, kind) {
  const s = stageOf(stage);
  return !!s && kind === s.mid;
}

export function isLast(stage, kind) {
  const s = stageOf(stage);
  return !!s && kind === s.last;
}

export function bossName(kind) {
  return KINDS[kind].name;
}