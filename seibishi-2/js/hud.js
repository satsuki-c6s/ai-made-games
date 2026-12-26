// HUD: 体力・時間・直した数と点・レベルの棒 (A10/A11/A14)。main.js から分けた (RULES 12)。
// A14 2 周目: 毎コマ新品の文字 (時間・パーセント・Lv…) を作って毎コマ DOM に書いて
// いた物を、「値が変わった時だけ書く・文字も変わったらだけ作る」にした。
// sim が変わったら (もう一度) 一度全部書き直す目印 (HC.sim) もここが持つ。
// 023: updateHud(sim, toScreen) — 主人公の足もとの小さな体力の棒の位置に
// view.toScreen を使う (無ければ置かない)。
// 043a: 大物の棒と名前の帯は js/hud-boss.js に分けた。名前の字は big (js/bigtext.js)
// があれば showBig (強さ 4・1.8 秒) も通す («大いかり が現れた!» と «連鎖» の重なり)。
import { renderToolHud } from './cards.js';
import { getStage } from './sim/stages/index.js';
import { findBoss, updateBossBar, updateBossBanner } from './hud-boss.js';

const $ = (id) => document.getElementById(id);
const H = {
  time: $('hud-time'), timeText: $('hud-time-text'),
  boss: $('hud-boss'), bossName: $('hud-boss-name'),
  bossFill: $('hud-boss-fill'), bossChip: $('hud-boss-chip'),
  banner: $('hud-banner'), kills: $('hud-kills'),
  score: $('hud-score'), hpFill: $('hud-hp-fill'), hpText: $('hud-hp-text'),
  hpChip: $('hud-hp-chip'), level: $('hud-level-text'), tools: $('hud-tools'),
  expNum: $('hud-exp-num'),
  // A10 4 周目: 時間の下の残り時間の細い棒。
  timeBar: $('hud-timebar'), timeBarFill: $('hud-timebar-fill'),
  // 019: 敵の出方の波の帯と、細い棒の橙の目もり・今の区の強調。
  surge: $('hud-surge'), surgeTicks: $('hud-surge-ticks'), surgeNow: $('hud-surge-now'),
  // 023: 主人公の足もとの小さな体力の棒。
  miniHp: $('hud-mini-hp'), miniChip: $('hud-mini-hp-chip'), miniFill: $('hud-mini-hp-fill'),
  // 031a: 「残業」の帯と、031c で一番上の板の中に入れた小さな「残業 +10%」。
  rush: $('hud-rush'), rushTag: $('hud-rush-tag'),
};

// レベルの棒: 長いボルトのねじ山 20 本。ねじ 1 本ずつ締まる様に金色になる (ART「たまるとねじ山が色づく」)。
const THREADS = 20;
const shaftEl = $('bolt-shaft');
const headEl = $('bolt-head');
const expEl = $('hud-exp');
const threadEls = [];
for (let i = 0; i < THREADS; i++) {
  const d = document.createElement('div');
  d.className = 'thread';
  shaftEl.appendChild(d);
  threadEls.push(d);
}
let prevLit = 0;
let prevSim = null;
let prevKills = 0;
let hudLast = 0;
function nowSec() { return performance.now() / 1000; }
function hudDt() {
  const t = nowSec();
  const dt = Math.min(0.1, Math.max(0, t - hudLast));
  hudLast = t;
  return dt;
}
let prevLevel = 1;
// A10 3 周目: 体力の棒の「失った分」の chip の状態 (大物の棒と同じ道理)。
const hpChip = { hp: -1, w: 100, at: 0 };
// 023: 足もとの小さな体力の棒の chip の状態 (減った分を白い棒が 0.4 秒かけて追いつく)。
const miniChip = { hp: -1, w: 100, at: 0 };
const HC = { sim: null, sec: -1, secBoss: -1, time: '', timeLow: false, bossOn: false, bossName: '',
  bossW: -1, bossHalf: false, bossChipW: -1, bannerOn: false, bannerName: '',
  score: -1, hpW: -1, hpLow: false, hpN: -1, hpMax: -1, hpChipW: -1,
  level: -1, expN: -1, expNeed: -1, appliedLit: -1,
  // A10 4 周目: 時間の下の細い棒 (表示・幅・熱い橙) の目印。
  tbOn: false, tbW: -1, tbLow: false,
  // 019: 波の帯・細い棒の目もり・今の区の強調の目印。
  surgeOn: false, tbSurgeOn: false, tbGrad: '', surgeNowN: -1,
  // 023: 大物が来る 5 秒前の時計のねじり・足もとの小さな棒の目印。
  bossIn: false, miniOn: false, miniW: -1, miniCol: -1, miniChipW: -1,
  // 031a: 残業の帯 (2.5 秒) と「残業 +20%」の目印。
  rushAt: -1, rushPrev: 1, rushOn: false, rushTagOn: false, rushPct: -1 };

// 019: 細い棒の橙の目もり (波の始まりの位置)。場所ごとに 1 度だけ作って使い回す。
let tickKey = null;
let tickGrad = '';
function surgeTickGrad(stageId) {
  const sg = getStage(stageId).surge;
  if (!sg) return '';
  const key = stageId + '|' + sg.from + '|' + sg.to + '|' + (sg.push + sg.rest);
  if (key !== tickKey) {
    tickKey = key;
    const span = sg.push + sg.rest;
    const parts = [];
    for (let s = sg.from; s < sg.to; s += span) {
      const x = ((300 - s) / 300) * 100;   // 細い棒は右端が 5:00
      parts.push('linear-gradient(90deg, transparent 0 ' + (x - 0.5) + '%, #ff8a1f ' +
        (x - 0.5) + '% ' + (x + 0.5) + '%, transparent ' + (x + 0.5) + '% 100%)');
    }
    tickGrad = parts.join(',');
  }
  return tickGrad;
}

// 029a: 3 けたごとに「,」を入れる (直した数と点)。
function fmtNum(n) {
  return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function fmtTime(t) {
  const s = Math.max(0, Math.ceil(300 - t));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function updateHud(sim, toScreen, big) {
  if (!sim) return;
  if (HC.sim !== sim) {
    // 新しい sim (もう一度): 前の sim の表示が残るので、一度全部書き直す。
    HC.sim = sim; HC.sec = -1; HC.secBoss = -1; HC.time = ''; HC.timeLow = false;
    HC.bossOn = false; HC.bossName = ''; HC.bossW = -1; HC.bossHalf = false;
    HC.bossChipW = -1; HC.bannerOn = false; HC.bannerName = '';
    HC.score = -1; HC.hpW = -1; HC.hpLow = false; HC.hpN = -1; HC.hpMax = -1;
    HC.hpChipW = -1; HC.level = -1; HC.expN = -1; HC.expNeed = -1; HC.appliedLit = -1;
    HC.tbOn = false; HC.tbW = -1; HC.tbLow = false;
    HC.surgeOn = false; HC.tbSurgeOn = false; HC.tbGrad = ''; HC.surgeNowN = -1;
    HC.bossIn = false; HC.miniOn = false; HC.miniW = -1; HC.miniCol = -1; HC.miniChipW = -1;
    // 031a: 新しい sim では残業の表示も隠す (途中から残業の所の sim は帯を出さない)。
    HC.rushAt = -1; HC.rushPrev = sim.rush > 1 ? sim.rush : 1;
    HC.rushOn = false; HC.rushTagOn = false; HC.rushPct = -1;
    H.rush.classList.add('hidden'); H.rushTag.classList.add('hidden');
    // 043a: 大物の棒も新しい sim では隠す (前の sim の棒が残らない様に)。
    H.boss.classList.add('hidden');
    H.time.classList.remove('bossin');
    H.miniHp.classList.add('hidden');
    miniChip.hp = -1; miniChip.w = 100; miniChip.at = 0;
    H.surge.classList.add('hidden'); H.surge.classList.remove('run');
    H.surgeTicks.classList.remove('on'); H.surgeNow.classList.remove('on');
    hpChip.hp = -1; hpChip.w = 100; hpChip.at = 0;
    // A08 6 周目: 新しい sim では頭の回りも 0 へ戻す。
    headEl.style.setProperty('--turn', '0deg');
  }
  // 大物の体力の棒 (RULES 9): 大物が出たら「最後の大物!」(最後の時だけ) とその棒。
  // 043a: js/hud-boss.js の findBoss。大物は KINDS[e.kind].boss、最後かは場所の表の last で見る。
  const { last, boss } = findBoss(sim.enemies, getStage(sim.stage).last);
  // 時間の表は 1 秒に 1 回しか変わらない。秒が変わった時だけ文字を作る。
  const secLeft = Math.max(0, Math.ceil(300 - sim.time));
  const secBoss = last ? 1 : 0;
  if (HC.sec !== secLeft || HC.secBoss !== secBoss) {
    HC.sec = secLeft; HC.secBoss = secBoss;
    HC.time = last || sim.time >= 300 ? '最後の大物!' : fmtTime(sim.time);
    // 031c: 板 (#hud-time) の中は #hud-time-text と「残業」の小さい字の 2 つの子。
    // 時計の字は #hud-time-text にだけ書く (板の text を書くと子が消える)。
    H.timeText.textContent = HC.time;
  }
  // A10 3 周目: 残り 60 秒を切ったら金色 (ふちはそのままで読める)。
  const timeLow = !last && sim.time < 300 && secLeft <= 60;
  if (HC.timeLow !== timeLow) { HC.timeLow = timeLow; H.time.classList.toggle('low', timeLow); }
  // 023: 大物 (2:30 と 5:00 に出る。spawn.js と同じ時刻) が出る 5 秒前から、
  // 時計が朱色で 1 秒に 1 回はねる (動きは CSS の bossin)。
  const stg0 = getStage(sim.stage);
  const spawned0 = sim.spawned || {};
  let bossIn = false;
  if (!last && sim.time < 300) {
    if (!spawned0[stg0.mid] && sim.time >= 145 && sim.time < 150) bossIn = true;
    else if (!spawned0[stg0.last] && sim.time >= 295 && sim.time < 300) bossIn = true;
  }
  if (HC.bossIn !== bossIn) { HC.bossIn = bossIn; H.time.classList.toggle('bossin', bossIn); }
  // A10 4 周目: 時間の下の細い棒。残り割合で金色がしぼむ (0.5% 刻みで書く)。
  // 「最後の大物!」の間は隠す (大物には自分の棒がある)。
  const showBar = !last && sim.time < 300;
  if (HC.tbOn !== showBar) { HC.tbOn = showBar; H.timeBar.classList.toggle('hidden', !showBar); }
  if (showBar) {
    const tw = Math.round(Math.max(0, Math.min(1, (300 - sim.time) / 300)) * 200) / 2;
    if (HC.tbW !== tw) { HC.tbW = tw; H.timeBarFill.style.width = tw + '%'; }
    if (HC.tbLow !== timeLow) { HC.tbLow = timeLow; H.timeBarFill.classList.toggle('low', timeLow); }
  }
  // 019: 敵の出方の波。細い棒に橙の目もり (波の始まり) と、押しよせる区の強調。
  const sg = getStage(sim.stage).surge;
  const inWin = !!(sg && sim.time >= sg.from && sim.time < sg.to);
  if (showBar) {
    const grad = surgeTickGrad(sim.stage);
    if (HC.tbGrad !== grad) { HC.tbGrad = grad; H.surgeTicks.style.backgroundImage = grad; }
  }
  if (HC.tbSurgeOn !== inWin) {
    HC.tbSurgeOn = inWin;
    H.surgeTicks.classList.toggle('on', inWin);
    if (!inWin) { H.surgeNow.classList.remove('on'); HC.surgeNowN = -1; }
  }
  if (inWin) {
    const span = sg.push + sg.rest;
    const el = sim.time - sg.from;
    const n = Math.floor(el / span) + 1;
    const key = (el - (n - 1) * span) < sg.push ? n : 0;   // 息つぎの時は消す
    if (HC.surgeNowN !== key) {
      HC.surgeNowN = key;
      if (key > 0) {
        const start = sg.from + (key - 1) * span;
        H.surgeNow.style.left = (((300 - start - sg.push) / 300) * 100) + '%';
        H.surgeNow.style.width = ((sg.push / 300) * 100) + '%';
        H.surgeNow.classList.add('on');
      } else {
        H.surgeNow.classList.remove('on');
      }
    }
  }
  // 019: 「押しよせてくるぞ!」の帯。波が始まる 1.5 秒前から 1.6 秒 (動きは CSS)。
  let showSurge = false;
  if (sg && sim.time < 300) {
    const span = sg.push + sg.rest;
    const n = Math.floor((sim.time - sg.from + 1.5) / span) + 1;
    const start = sg.from + (n - 1) * span;
    showSurge = n >= 1 && start < sg.to && sim.time >= start - 1.5 && sim.time < start + 0.1;
  }
  if (HC.surgeOn !== showSurge) {
    HC.surgeOn = showSurge;
    if (showSurge) {
      H.surge.classList.remove('hidden');
      H.surge.classList.remove('run');
      void H.surge.offsetWidth;   // animation をやり直す
      H.surge.classList.add('run');
    } else {
      H.surge.classList.add('hidden');
      H.surge.classList.remove('run');
    }
  }
  // 043a: 大物の棒は js/hud-boss.js の updateBossBar (棒・名前・半分・chip)。
  updateBossBar(boss, H, HC, nowSec, hudDt);
  // 大物が出る時の名前。043a: js/hud-boss.js の updateBossBanner。
  // big (js/bigtext.js) があれば showBig (強さ 4・1.8 秒) も通す。
  updateBossBanner(sim, H, HC, big);
  // 直した数と点 (RULES 9)。023: 100 体ごとに数が 1.3 倍にはねて金色に光る (0.4 秒)。
  if (sim.kills !== prevKills) {
    H.kills.textContent = fmtNum(sim.kills);
    if (sim.kills > prevKills && Math.floor(sim.kills / 100) > Math.floor(prevKills / 100)) {
      const el = H.kills;
      el.classList.remove('pop100');
      void el.offsetWidth;   // animation をやり直す
      el.classList.add('pop100');
    }
    prevKills = sim.kills;
  }
  if (HC.score !== sim.score) { HC.score = sim.score; H.score.textContent = fmtNum(sim.score); }
  const hpFrac = Math.max(0, (sim.hp / sim.maxHp) * 100);
  const hpW = Math.round(hpFrac * 10) / 10;
  if (HC.hpW !== hpW) { HC.hpW = hpW; H.hpFill.style.width = hpW + '%'; }
  // A10 3 周目: 失った分のうすい chip は 0.35 秒おいてからゆっくり追いつく。
  // 当たった瞬間は棒が一度光る。体力が増えた時 (修理箱) は chip も上がる。
  if (hpChip.hp !== sim.hp) {
    if (hpChip.hp > sim.hp) {
      H.hpFill.classList.remove('hit');
      void H.hpFill.offsetWidth;   // animation をやり直す
      H.hpFill.classList.add('hit');
      hpChip.at = nowSec() + 0.35;
    }
    hpChip.hp = sim.hp;
  }
  if (hpChip.w < hpFrac) hpChip.w = hpFrac;
  else if (nowSec() > hpChip.at) hpChip.w = Math.max(hpFrac, hpChip.w - 55 * hudDt());
  const chw = Math.round(hpChip.w * 10) / 10;
  if (HC.hpChipW !== chw) { HC.hpChipW = chw; H.hpChip.style.width = chw + '%'; }
  // A10 2 周目: 体力が少なくなった時だけ琥珀色 (一眼で読める)。35% 未満。
  const low = sim.hp / sim.maxHp < 0.35;
  if (HC.hpLow !== low) { HC.hpLow = low; H.hpFill.classList.toggle('low', low); }
  const hpN = Math.ceil(sim.hp);
  if (HC.hpN !== hpN || HC.hpMax !== sim.maxHp) {
    HC.hpN = hpN; HC.hpMax = sim.maxHp;
    // A10 4 周目: 「体力」と名を付ける (数字だけでは何の棒か一眼で読めない)。
    H.hpText.textContent = '体力 ' + hpN + ' / ' + sim.maxHp;
  }
  // 023: 主人公の足もとのすぐ下の小さな体力の棒。満タンの時は出さない。
  // 減った分は、白い棒が 0.4 秒かけて追いつく。
  if (toScreen) {
    const full = sim.hp >= sim.maxHp;
    if (HC.miniOn !== !full) { HC.miniOn = !full; H.miniHp.classList.toggle('hidden', full); }
    if (!full) {
      const p = toScreen(sim.player.x, 0, sim.player.z);
      if (p && p.ok) {
        H.miniHp.style.left = Math.round(p.x) + 'px';
        H.miniHp.style.top = Math.round(p.y + 18) + 'px';
      }
      if (HC.miniW !== hpW) { HC.miniW = hpW; H.miniFill.style.width = hpW + '%'; }
      // 半分から黄、4 分の 1 から赤。
      const f = sim.hp / sim.maxHp;
      const col = f <= 0.25 ? 2 : (f <= 0.5 ? 1 : 0);
      if (HC.miniCol !== col) {
        HC.miniCol = col;
        H.miniFill.classList.toggle('c1', col === 1);
        H.miniFill.classList.toggle('c2', col === 2);
      }
      if (miniChip.hp !== sim.hp) {
        if (miniChip.hp > sim.hp) miniChip.at = nowSec();
        miniChip.hp = sim.hp;
      }
      if (miniChip.w < hpFrac) miniChip.w = hpFrac;
      else if (nowSec() >= miniChip.at) miniChip.w = Math.max(hpFrac, miniChip.w - 250 * hudDt());
      const mw = Math.round(miniChip.w * 10) / 10;
      if (HC.miniChipW !== mw) { HC.miniChipW = mw; H.miniChip.style.width = mw + '%'; }
    } else {
      miniChip.hp = -1; miniChip.w = 100;
    }
  }
  if (HC.level !== sim.level) { HC.level = sim.level; H.level.textContent = 'Lv ' + sim.level; }
  // 031a 「残業」: S.rush が 1 を超えた時だけ帯を 2.5 秒出し、その後は
  // 一番上の板 (#hud-time) の中に小さな「残業 +10%」(今の増えた分) を出す (031c)。
  {
    const rush = sim.rush || 1;
    if (rush > 1 && HC.rushPrev <= 1) HC.rushAt = nowSec();
    HC.rushPrev = rush;
    const rushOn = HC.rushAt >= 0 && nowSec() - HC.rushAt < 2.5;
    if (HC.rushOn !== rushOn) { HC.rushOn = rushOn; H.rush.classList.toggle('hidden', !rushOn); }
    const tagOn = rush > 1;
    if (HC.rushTagOn !== tagOn) { HC.rushTagOn = tagOn; H.rushTag.classList.toggle('hidden', !tagOn); }
    const pct = Math.round((rush - 1) * 100);
    if (tagOn && HC.rushPct !== pct) {
      HC.rushPct = pct;
      H.rushTag.textContent = '残業 +' + pct + '%';
    }
  }
  // A10 3 周目: レベルの右に「ねじ exp / need」(ボルトの棒の数字版)。
  if (HC.expN !== sim.exp || HC.expNeed !== sim.need) {
    HC.expN = sim.exp; HC.expNeed = sim.need;
    H.expNum.textContent = sim.exp + ' / ' + sim.need;
  }
  // ボルトのねじ山: exp の割合で 1 本ずつ光る。光ったばかりの本は「締まる」しぐさ。
  const frac = Math.min(1, sim.exp / sim.need);
  const lit = Math.ceil(frac * THREADS - 1e-9);
  if (sim !== prevSim) { prevSim = sim; prevLit = lit; prevLevel = sim.level; }
  // A14 2 周目: 光った本数が変わらなかったら 20 本の toggle を回さない。
  if (lit !== HC.appliedLit) {
    for (let i = 0; i < THREADS; i++) threadEls[i].classList.toggle('on', i < lit);
    HC.appliedLit = lit;
  }
  // A08 2 周目: 同時に何本も光るときは 1 本ずつずらして締める様に。
  // 光ったときは頭の六角も回す (ねじを締めるしぐさ)。
  if (lit > prevLit) {
    const k = lit - prevLit;
    for (let i = prevLit; i < lit; i++) {
      const el = threadEls[i];
      el.style.animationDelay = k > 1 ? ((i - prevLit) * 0.06) + 's' : '0s';
      el.classList.remove('tight');
      void el.offsetWidth;   // animation をやり直す
      el.classList.add('tight');
    }
    // A08 6 周目: 締まるごとに轴を少し伸ばし、頭の六角を溜まった分だけ回す。
    shaftEl.classList.remove('stretch');
    void shaftEl.offsetWidth;   // animation をやり直す
    shaftEl.classList.add('stretch');
    headEl.style.setProperty('--turn', (lit * 14) + 'deg');
    headEl.classList.remove('turn');
    void headEl.offsetWidth;
    headEl.classList.add('turn');
  }
  // レベルが上がると棒全体が一度しめる。
  if (sim.level > prevLevel) {
    expEl.classList.remove('levelup');
    void expEl.offsetWidth;
    expEl.classList.add('levelup');
  }
  prevLit = lit;
  prevLevel = sim.level;
  renderToolHud(H.tools, sim);
}
