// HUD: 体力・時間・倒した数・点・レベルの棒 (A10/A11/A14)。main.js から分けた (RULES 12)。
// A14 2 周目: 毎コマ新品の文字 (時間・パーセント・Lv…) を作って毎コマ DOM に書いて
// いた物を、「値が変わった時だけ書く・文字も変わったらだけ作る」にした。
// sim が変わったら (もう一度) 一度全部書き直す目印 (HC.sim) もここが持つ。
import { renderToolHud } from './cards.js';

const $ = (id) => document.getElementById(id);
const H = {
  time: $('hud-time'), boss: $('hud-boss'), bossName: $('hud-boss-name'),
  bossFill: $('hud-boss-fill'), bossChip: $('hud-boss-chip'),
  banner: $('hud-banner'), kills: $('hud-kills'),
  score: $('hud-score'), hpFill: $('hud-hp-fill'), hpText: $('hud-hp-text'),
  hpChip: $('hud-hp-chip'), level: $('hud-level-text'), tools: $('hud-tools'),
  expNum: $('hud-exp-num'),
  // A10 4 周目: 時間の下の残り時間の細い棒。
  timeBar: $('hud-timebar'), timeBarFill: $('hud-timebar-fill'),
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
// A11 2 周目: 大物の体力の棒の「失った分」のうすい chip と名前のばねの状態。
const bossChip = { hp: -1, w: 100, at: 0 };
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
const HC = { sim: null, sec: -1, secBoss: -1, time: '', timeLow: false, bossOn: false, bossName: '',
  bossW: -1, bossHalf: false, bossChipW: -1, bannerOn: false, bannerName: '',
  score: -1, hpW: -1, hpLow: false, hpN: -1, hpMax: -1, hpChipW: -1,
  level: -1, expN: -1, expNeed: -1, appliedLit: -1,
  // A10 4 周目: 時間の下の細い棒 (表示・幅・熱い橙) の目印。
  tbOn: false, tbW: -1, tbLow: false };

function fmtTime(t) {
  const s = Math.max(0, Math.ceil(300 - t));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function updateHud(sim) {
  if (!sim) return;
  if (HC.sim !== sim) {
    // 新しい sim (もう一度): 前の sim の表示が残るので、一度全部書き直す。
    HC.sim = sim; HC.sec = -1; HC.secBoss = -1; HC.time = ''; HC.timeLow = false;
    HC.bossOn = false; HC.bossName = ''; HC.bossW = -1; HC.bossHalf = false;
    HC.bossChipW = -1; HC.bannerOn = false; HC.bannerName = '';
    HC.score = -1; HC.hpW = -1; HC.hpLow = false; HC.hpN = -1; HC.hpMax = -1;
    HC.hpChipW = -1; HC.level = -1; HC.expN = -1; HC.expNeed = -1; HC.appliedLit = -1;
    HC.tbOn = false; HC.tbW = -1; HC.tbLow = false;
    hpChip.hp = -1; hpChip.w = 100; hpChip.at = 0;
    // A08 6 周目: 新しい sim では頭の回りも 0 へ戻す。
    headEl.style.setProperty('--turn', '0deg');
  }
  // 大物の体力の棒 (RULES 9): 大かまどが出たら「最後の大物!」とその棒。
  // A14 4 周目: .find() のクロージャ 2 つは毎コマ新品だった。索引ループ 1 つにする。
  let mid = null, last = null;
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (e.kind === 'mid' && !mid) mid = e;
    else if (e.kind === 'last' && !last) last = e;
  }
  const boss = last || mid;
  // 時間の表は 1 秒に 1 回しか変わらない。秒が変わった時だけ文字を作る。
  const secLeft = Math.max(0, Math.ceil(300 - sim.time));
  const secBoss = last ? 1 : 0;
  if (HC.sec !== secLeft || HC.secBoss !== secBoss) {
    HC.sec = secLeft; HC.secBoss = secBoss;
    HC.time = last || sim.time >= 300 ? '最後の大物!' : fmtTime(sim.time);
    H.time.textContent = HC.time;
  }
  // A10 3 周目: 残り 60 秒を切ったら金色 (ふちはそのままで読める)。
  const timeLow = !last && sim.time < 300 && secLeft <= 60;
  if (HC.timeLow !== timeLow) { HC.timeLow = timeLow; H.time.classList.toggle('low', timeLow); }
  // A10 4 周目: 時間の下の細い棒。残り割合で金色がしぼむ (0.5% 刻みで書く)。
  // 「最後の大物!」の間は隠す (大物には自分の棒がある)。
  const showBar = !last && sim.time < 300;
  if (HC.tbOn !== showBar) { HC.tbOn = showBar; H.timeBar.classList.toggle('hidden', !showBar); }
  if (showBar) {
    const tw = Math.round(Math.max(0, Math.min(1, (300 - sim.time) / 300)) * 200) / 2;
    if (HC.tbW !== tw) { HC.tbW = tw; H.timeBarFill.style.width = tw + '%'; }
    if (HC.tbLow !== timeLow) { HC.tbLow = timeLow; H.timeBarFill.classList.toggle('low', timeLow); }
  }
  if (boss) {
    if (!HC.bossOn) { HC.bossOn = true; H.boss.classList.remove('hidden'); }
    const bName = last ? '大かまど' : 'つかみクレーン';
    if (HC.bossName !== bName) { HC.bossName = bName; H.bossName.textContent = bName; }
    const frac = Math.max(0, (boss.hp / boss.max) * 100);
    const fw = Math.round(frac * 10) / 10;
    if (HC.bossW !== fw) { HC.bossW = fw; H.bossFill.style.width = fw + '%'; }
    const half = boss.hp <= boss.max / 2;
    if (HC.bossHalf !== half) {
      HC.bossHalf = half;
      H.bossFill.classList.toggle('half', half);
      // A11 3 周目: 体力が半分を下回った時、棒が一度だけ揺れる (3.5 秒ごとの合図の始まり)。
      if (half) {
        H.boss.classList.remove('rage');
        void H.boss.offsetWidth;   // animation をやり直す
        H.boss.classList.add('rage');
      }
    }
    // 失った分: 棒が一度光る。うすい chip は 0.35 秒おいてからゆっくり追いつく。
    if (bossChip.hp !== boss.hp) {
      if (bossChip.hp > boss.hp) {
        H.bossFill.classList.remove('hit');
        void H.bossFill.offsetWidth;   // animation をやり直す
        H.bossFill.classList.add('hit');
        bossChip.at = nowSec() + 0.35;
      }
      bossChip.hp = boss.hp;
    }
    if (bossChip.w < frac) bossChip.w = frac;
    else if (nowSec() > bossChip.at) bossChip.w = Math.max(frac, bossChip.w - 55 * hudDt());
    const cw = Math.round(bossChip.w * 10) / 10;
    if (HC.bossChipW !== cw) { HC.bossChipW = cw; H.bossChip.style.width = cw + '%'; }
  } else {
    if (HC.bossOn) { HC.bossOn = false; H.boss.classList.add('hidden'); }
    bossChip.hp = -1;
    bossChip.w = 100;
  }
  // 大物が出る時の名前 (2 秒)。出てくる時は大きく落ちてきて着地する。
  if (sim.bossBanner && sim.bossBanner.t > 0) {
    if (!HC.bannerOn) { HC.bannerOn = true; H.banner.classList.remove('hidden'); }
    if (HC.bannerName !== sim.bossBanner.name) {
      HC.bannerName = sim.bossBanner.name;
      H.banner.textContent = sim.bossBanner.name + ' が現れた!';
      H.banner.classList.remove('slam');
      void H.banner.offsetWidth;   // animation をやり直す
      H.banner.classList.add('slam');
    }
  } else {
    if (HC.bannerOn) { HC.bannerOn = false; H.banner.classList.add('hidden'); }
    HC.bannerName = '';
  }
  // 倒した数と点 (RULES 9)。倒した数は増えるたびに少しはずむ。
  if (sim.kills !== prevKills) {
    H.kills.textContent = sim.kills;
    if (sim.kills > prevKills) {
      const el = H.kills;
      el.classList.remove('pop');
      void el.offsetWidth;   // animation をやり直す
      el.classList.add('pop');
    }
    prevKills = sim.kills;
  }
  if (HC.score !== sim.score) { HC.score = sim.score; H.score.textContent = sim.score; }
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
  if (HC.level !== sim.level) { HC.level = sim.level; H.level.textContent = 'Lv ' + sim.level; }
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
