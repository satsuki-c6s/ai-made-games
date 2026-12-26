// 093: 目標の表と、かなったかを見る所。
// goalTick(S, save) は遊びの間、1 秒に 5 回呼ぶ (数を読むだけ)。
// goalEnd(S, save, result) は終わりの時に 1 回呼ぶ。result = { win }。
// goalNews() = 新しくかなった id の列 (読んだら空になる)。
// goalProgress(id, S, save) = { now, need } (絵は次の頼み)。
// DOM も three.js も時計も Math.random も触れない。前の記録は消えない。
// 足りない数え方 (かすり傷の積算・海での 1 回の波・1 回乗りの数) は
// goalTick の番地で数える (093c: nohit は終わりの maxHp - hp ではなく、
// goalTick で見た体力の減りだけを積算する。修理箱で回復しても減った分は消えない)。
import { setGoal, STAGE_IDS } from './save.js';

// 目標の表 (id・字・条件 cond・ごほうび reward・札に出すごほうびの字 rewardJp)。
//   順は表の順。cond / rewardJp は 093c: 勲章の板の札に載せる字だけ (計算は変えない)。
export const GOALS = [
  { id: 'first',  label: 'はじめての整備',         cond: 'どこかで、最後の大物を直す',         reward: '作業服 青 #2f7fe0',        rewardJp: '作業服 青' },
  { id: 'sea100', label: '海へ 100 体',            cond: '1 回の遊びで、海で 100 体 直す',     reward: '作業服 水色 #45b8e0',      rewardJp: '作業服 水色' },
  { id: 'wave40', label: '大波で 40 体',           cond: '1 回の大波で、40 体 直す',           reward: '始めの工具に 磁石',        rewardJp: '始めの工具 磁石' },
  { id: 'march',  label: '行進をぜんぶ',           cond: '大行進を、1 体も逃がさない',         reward: '作業服 赤 #ff5a4a',        rewardJp: '作業服 赤' },
  { id: 'lift60', label: 'フォークリフトで 30 体', cond: 'フォークリフトに 1 回乗って、30 体', reward: '始めの工具に ドローン',    rewardJp: '始めの工具 ドローン' },
  { id: 'chain15', label: 'ぽんぽん 15',           cond: 'バクの「ぽんっ」を 15 つなげる',     reward: '作業服 黄 #ffd02e',        rewardJp: '作業服 黄' },
  { id: 'belt80', label: '床が運んだ 80 体',       cond: '部品倉庫で、修理機が 80 体 直す',    reward: '作業服 橙 #ff8a1f',        rewardJp: '作業服 橙' },
  { id: 'wind80', label: '風にのって 80 体',       cond: '発電所の屋上で、風で 80 体 直す',    reward: '作業服 白 #f6f2e6',        rewardJp: '作業服 白' },
  { id: 'fusion', label: 'はじめての合体',         cond: '工具の合体を 1 つ取る',              reward: '始めの工具に 回るスパナ',  rewardJp: '始めの工具 スパナ' },
  { id: 'nohit',  label: 'かすり傷だけ',           cond: '体力を 50 より多く減らさずに勝つ',   reward: '作業服 紫 #9a6cf0',        rewardJp: '作業服 紫' },
  { id: 'fast',   label: '早じまい',               cond: '5 分 30 秒までに、最後の大物を直す', reward: '始めの工具に 落ちる鉄骨', rewardJp: '始めの工具 鉄骨' },
  { id: 'all4',   label: '町の整備士',             cond: '4 つの場所の、ぜんぶで勝つ',         reward: 'ヘルメットに 金の星',      rewardJp: 'ヘルメットに 金の星' },
];

const FAST_T = 330;    // 早じまい: 5 分 30 秒まで
const NOHIT_D = 50;    // かすり傷だけ: 体力の減りは 50 以下

// この回の番地の覚え (resetGoals で消す。記録ではない)。
let news = [];
let hurtSum = 0, lastHp = -1;       // nohit: 遊びの間の体力の減り (回復では引かない)
let waveRunOn = false, waveRunBase = 0, wave40Best = 0;  // wave40: 'run' の間だけの数
let rideOn = false, rideBase = 0;   // lift60: 乗っている間の番地
let marchEv = null;                 // march: 最後の大行進の出来事
const prog = {};                    // goalProgress のための最後の数

// 遊びの始まりに 1 回 (js/textframe.js の reset)。
export function resetGoals() {
  news = [];
  hurtSum = 0; lastHp = -1;
  waveRunOn = false; waveRunBase = 0; wave40Best = 0;
  rideOn = false; rideBase = 0;
  marchEv = null;
  for (const k in prog) delete prog[k];
}

function achieve(id, save) {
  if (setGoal(save, id)) news.push(id);
}

function fusionCount(S) {
  const f = S && S.fusions;
  if (!f) return 0;
  let n = 0;
  for (const k in f) if (f[k]) n++;
  return n;
}

function clearedCount(save) {
  if (!save || !save.clear) return 0;
  let n = 0;
  for (const id of STAGE_IDS) if (save.clear[id]) n++;
  return n;
}

// 遊びの間、1 秒に 5 回呼ぶ (数を読むだけ。sim は変えない)。
export function goalTick(S, save) {
  if (!S || !save) return;
  // nohit: 前に見た体力より減っていた分だけ hurtSum に足す (増えた分は引かない)。
  if (typeof S.hp === 'number') {
    if (lastHp >= 0 && S.hp < lastHp) hurtSum += lastHp - S.hp;
    lastHp = S.hp;
  }
  // sea100: 1 回の遊びで海で直した数。
  const sea = S.seaKills || 0;
  if (sea >= 100) achieve('sea100', save);
  prog.sea100 = { now: Math.min(sea, 100), need: 100 };
  // wave40: 1 回の大波 ('run') の間だけを数える。'run' になった時の seaKills を
  // 覚え、増えた数を見る。'run' でない時の海の直し (ポンプなど) は入れない。
  // prog.wave40 は、この遊びの中で一番多かった回の数。
  if (S.wave) {
    if (S.wave.phase === 'run') {
      if (!waveRunOn) { waveRunOn = true; waveRunBase = sea; }
      const now = Math.max(0, sea - waveRunBase);
      if (now > wave40Best) wave40Best = now;
      if (wave40Best >= 40) achieve('wave40', save);
      prog.wave40 = { now: Math.min(wave40Best, 40), need: 40 };
    } else {
      waveRunOn = false;
    }
  }
  // march: 大行進を 1 体も逃がさずにぜんぶ直したら ev.perfect が立つ。
  if (S.event && S.event.id === 'march') marchEv = S.event;
  if (marchEv) {
    if (marchEv.perfect) achieve('march', save);
    const total = marchEv.total || 0;
    const done = Math.max(0, total - (marchEv.left || 0) - (marchEv.escaped || 0));
    prog.march = { now: Math.min(done, total || 1), need: total || 1 };
  }
  // lift60: 乗っている間 (S.ride) の S.liftHits の増減を 1 回乗りの数とする。
  if (S.ride) {
    if (!rideOn) { rideOn = true; rideBase = S.liftHits || 0; }
    const now = Math.max(0, (S.liftHits || 0) - rideBase);
    if (now >= 30) achieve('lift60', save);
    prog.lift60 = { now: Math.min(now, 30), need: 30 };
  } else {
    rideOn = false;
  }
  // chain15: バクの連なり (港)。
  const chain = S.bestChain || 0;
  if (chain >= 15) achieve('chain15', save);
  prog.chain15 = { now: Math.min(chain, 15), need: 15 };
  // belt80: 部品倉庫のじどう修理機で直した数。
  const belt = S.machineKills || 0;
  if (belt >= 80) achieve('belt80', save);
  prog.belt80 = { now: Math.min(belt, 80), need: 80 };
  // wind80: 発電所の屋上で風が直した数。
  const wind = S.windKills || 0;
  if (wind >= 80) achieve('wind80', save);
  prog.wind80 = { now: Math.min(wind, 80), need: 80 };
  // fusion: 合体を 1 つ取る。
  const fus = fusionCount(S);
  if (fus >= 1) achieve('fusion', save);
  prog.fusion = { now: Math.min(fus, 1), need: 1 };
  // all4: 4 つの場所ぜんぶで勝つ (save.clear)。
  const cleared = clearedCount(save);
  if (cleared >= 4) achieve('all4', save);
  prog.all4 = { now: cleared, need: 4 };
}

// 終わりの時に 1 回呼ぶ。result = { win } (勝ちの時だけ first/nohit/fast)。
export function goalEnd(S, save, result) {
  if (!save) return;
  if (result && result.win) {
    achieve('first', save);
    if (S) {
      // nohit: 最後の体力の減りを 1 度足す (goalTick より後の減り)。
      if (typeof S.hp === 'number' && lastHp >= 0 && S.hp < lastHp) hurtSum += lastHp - S.hp;
      if (hurtSum <= NOHIT_D) achieve('nohit', save);
      if ((S.time || 0) <= FAST_T) achieve('fast', save);
    }
  }
  const cleared = clearedCount(save);
  if (cleared >= 4) achieve('all4', save);
}

// 新しくかなった id の列。読んだら空になる。
export function goalNews() {
  const out = news.slice();
  news = [];
  return out;
}

// { now, need } (かなった物は { now: 1, need: 1 })。
export function goalProgress(id, S, save) {
  if (save && save.goals && save.goals[id]) return { now: 1, need: 1 };
  if (!S) return { now: 0, need: 1 };
  switch (id) {
    case 'first': return { now: 0, need: 1 };
    case 'sea100': return { now: Math.min(S.seaKills || 0, 100), need: 100 };
    case 'wave40': return prog.wave40 || { now: 0, need: 40 };
    case 'march': return prog.march || { now: 0, need: 1 };
    case 'lift60': return prog.lift60 || { now: 0, need: 30 };
    case 'chain15': return { now: Math.min(S.bestChain || 0, 15), need: 15 };
    case 'belt80': return { now: Math.min(S.machineKills || 0, 80), need: 80 };
    case 'wind80': return { now: Math.min(S.windKills || 0, 80), need: 80 };
    case 'fusion': return { now: Math.min(fusionCount(S), 1), need: 1 };
    // nohit / fast は 1 回だけの目標 (first と同じ): まだの時は { 0, 1 }。
    // 画面では need === 1 の時に数と棒を出さない (js/report.js)。
    case 'nohit': return { now: 0, need: 1 };
    case 'fast': return { now: 0, need: 1 };
    case 'all4': return { now: clearedCount(save), need: 4 };
    default: return { now: 0, need: 1 };
  }
}