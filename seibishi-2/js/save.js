// 091a: 覚える所。localStorage の 'horde2-save' に 1 つの JSON を置く。
//   { v: 1, total, best: { yard, port, soko, okujo }, clear: { … }, gold: false, goals: { … },
//     suit: null, startTool: null, set: { music: 7, sfx: 7, shake: true, big: false, light: false } }
// total … これまでに直したロボの合計。best … 1 回の一番多く直した数 (場所ごと)。
// clear … その場所で最後の大物を直した事 (勝ち)。gold … 4 ともんの場所を直した時。
// goals … かなった目標の id (093: js/goals.js が setGoal で入れる。前の記録は消えない)。
// suit … 勲章の板で選んだ作業服の色 («#rrggbb» か null。093b)。startTool … 選んだ始めの工具の id (093b)。
// set … 曲と効果音の大きさ (0〜10 の整数。7 が今と同じ大きさ。093g。こわれた記録は 7 と 7)
//   と、画面のゆれ (shake: true か false。093h。無い記録は true) と、
//   字の大きさ (big: true か false。094c。無い記録は false) と
//   軽い表示 (light: true か false。094c。無い記録は false)。
// met … 095: ロボ帳の記録 { id: 直した数 }。会った物は 0 で入る (数は次の頼みで足す)。
//   前の記録は消さない。こわれた物は捨てる。
// 使えない時・こわれている時は 0 から (止まらない)。DOM も音も触れない。
export const SAVE_KEY = 'horde2-save';
export const TOTAL_GOAL = 10000;          // 棒の右のはし
export const STAGE_IDS = ['yard', 'port', 'soko', 'okujo'];

function blank() {
  return { v: 1, total: 0, best: {}, clear: {}, gold: false, goals: {}, suit: null, startTool: null,
    met: {},
    set: { music: 7, sfx: 7, shake: true, big: false, light: false } };
}
// 093g: 大きさの数 (0〜10 の整数。外ははしへ。無い・変な物は 7)。
function volNum(v) {
  if (v === null || v === undefined || v === '') return 7;
  const n = Number(v);
  if (!Number.isFinite(n)) return 7;
  return Math.min(10, Math.max(0, Math.round(n)));
}
function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}
function store() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch (e) { /* 使えない所もある */ }
  return null;
}

// 読み込む。こわれていても 0 から。
export function loadSave() {
  const ls = store();
  if (!ls) return blank();
  let raw = null;
  try { raw = ls.getItem(SAVE_KEY); } catch (e) { return blank(); }
  if (!raw) return blank();
  try {
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return blank();
    const out = blank();
    out.total = num(d.total);
    if (d.best && typeof d.best === 'object') {
      for (const id of STAGE_IDS) out.best[id] = num(d.best[id]);
    }
    if (d.clear && typeof d.clear === 'object') {
      for (const id of STAGE_IDS) out.clear[id] = !!d.clear[id];
    }
    out.gold = !!d.gold;
    if (d.goals && typeof d.goals === 'object') {
      for (const k in d.goals) if (d.goals[k]) out.goals[k] = true;
    }
    // 093b: 勲章の板で選んだ物 (色は «#rrggbb» だけ。工具の id は js/sim.js が見る)。
    if (typeof d.suit === 'string' && /^#[0-9a-fA-F]{6}$/.test(d.suit)) out.suit = d.suit.toLowerCase();
    if (typeof d.startTool === 'string' && d.startTool) out.startTool = d.startTool;
    // 095: ロボ帳の記録 (会った物の id と 直した数)。前の記録は消さない。こわれた物は捨てる。
    if (d.met && typeof d.met === 'object') {
      for (const k in d.met) {
        const v = Number(d.met[k]);
        if (k && Number.isFinite(v) && v >= 0) out.met[k] = Math.floor(v);
      }
    }
    // 093g: 曲と効果音の大きさ (前の記録に無い時は 7 と 7。0〜10 の外ははしへ)。
    const sv = (d.set && typeof d.set === 'object') ? d.set : {};
    out.set = { music: volNum(sv.music), sfx: volNum(sv.sfx), shake: sv.shake !== false,
      big: sv.big === true, light: sv.light === true };   // 094c
    return out;
  } catch (e) { return blank(); }   // こわれた JSON は 0 から
}

// 書き込む。できなくても遊びは続く (false だけ返す)。
export function writeSave(data) {
  const ls = store();
  if (!ls) return false;
  try { ls.setItem(SAVE_KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
}

// 覚えた物が替わった時の聞き手 (始めの画面の札と字)。
const listeners = [];
export function onSaveChange(cb) { if (typeof cb === 'function') listeners.push(cb); }
function notify(d) {
  for (const cb of listeners) { try { cb(d); } catch (e) { /* 止まらない */ } }
}

// 遊びが終わるたび (勝ち・負け・やめた時) に 1 回呼ぶ。
// run = { stage, kills, win }。計算はしない (数えるのは sim の方)。
export function recordRun(run) {
  const d = loadSave();
  const kills = num(run && run.kills);
  const stage = run && run.stage;
  d.total += kills;
  if (STAGE_IDS.indexOf(stage) >= 0) {
    d.best[stage] = Math.max(num(d.best[stage]), kills);
    if (run.win) d.clear[stage] = true;
  }
  d.gold = STAGE_IDS.every((id) => d.clear[id]);
  writeSave(d);
  notify(d);
  return d;
}

// 目標を 1 つ覚える (093: js/goals.js が呼ぶ)。新しくなったら true と書き込む。
// 前の記録は消さない。書き込めなくても save の中は残る。
export function setGoal(save, id) {
  if (!save || typeof save !== 'object' || !id) return false;
  if (!save.goals || typeof save.goals !== 'object') save.goals = {};
  if (save.goals[id]) return false;
  save.goals[id] = true;
  writeSave(save);
  notify(save);
  return true;
}

// 095: ロボ帳に 1 体会ったことを覚える (js/book.js が呼ぶ)。新しくなったら true と書き込む。
//   値は 0 で入れる (直した数は次の頼みで足す)。前の記録は消さない。
export function noteMet(save, id) {
  if (!save || typeof save !== 'object' || !id) return false;
  if (!save.met || typeof save.met !== 'object') save.met = {};
  if (save.met[id] != null) return false;
  save.met[id] = 0;
  writeSave(save);
  notify(save);
  return true;
}

// 曲 (music) か効果音 (sfx) の大きさを覚える (093g)。0〜10 の外ははしへ直す。前の記録は消さない。
export function setVol(kind, v) {
  if (kind !== 'music' && kind !== 'sfx') return null;
  const d = loadSave();
  d.set[kind] = volNum(v);
  writeSave(d);
  notify(d);
  return d;
}

// 画面のゆれ (shake) を覚える (093h)。true か false だけ。前の記録は消さない。
export function setShake(v) {
  const d = loadSave();
  d.set.shake = !!v;
  writeSave(d);
  notify(d);
  return d;
}

// 字の大きさ (big) と軽い表示 (light) を覚える (094c)。true か false だけ。前の記録は消さない。
export function setOpt(kind, v) {
  if (kind !== 'big' && kind !== 'light') return null;
  const d = loadSave();
  d.set[kind] = !!v;
  writeSave(d);
  notify(d);
  return d;
}

// 3 ごとにカンマ (2,480 の形)。
export function fmtNum(n) {
  return String(Math.floor(num(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}