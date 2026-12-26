// 043a: 大物の体力の棒と名前の帯を js/hud.js から分けた (1 file 400 行の決まり)。
// 遊びの計算 (js/sim/) は変えない。棒・名前・「最後の大物!」・半分で赤くなる動きは
// 大かまどと同じ。
// 043a: 大物かどうかは KINDS[e.kind].boss で見る。最後の大物かどうかは、kind が
// 場所の表の last と同じかで見る (庭 = last・港 = ikari。これからの大物も増える)。
// 途中の大物は mid と同じ kind。名前は KINDS[e.kind].name。
// 043a: 名前の帯は まん中の大きな字 (js/bigtext.js の showBig。強さ 4 = 一番強い・
// 1.8 秒) も通す («大いかり が現れた!» と «連鎖 18!» が重ならない)。big が無い
// 時は以前の #hud-banner の帯に返す (点検用の道)。
import { KINDS } from './sim/kinds/index.js';
import { bigOutline } from './bigtext.js';

// A11 2 周目: 大物の体力の棒の「失った分」のうすい chip と名前のばねの状態。
const bossChip = { hp: -1, w: 100, at: 0 };

// 大物を探す。lastKind はその場所の最後の大物の kind (stage.last)。
// { last, boss } を返す (boss は last。無ければ途中の大物)。
export function findBoss(es, lastKind) {
  let mid = null, last = null;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    const K = KINDS[e.kind];
    if (!K || !K.boss) continue;
    if (e.kind === lastKind) { if (!last) last = e; }
    else if (!mid) mid = e;
  }
  return { last, boss: last || mid };
}

// 大物の体力の棒 (RULES 9)。H・HC の目印は js/hud.js と共用する。
export function updateBossBar(boss, H, HC, nowSec, hudDt) {
  if (boss) {
    if (!HC.bossOn) { HC.bossOn = true; H.boss.classList.remove('hidden'); }
    const K = KINDS[boss.kind];
    const bName = (K && K.name) || boss.kind;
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
}

// 大物が出る時の名前。043a: bigtext の showBig (強さ 4 = 一番強い・1.8 秒) も通す。
// 強い字はいつも 1 つだけなので «連鎖 18!» と重ならない。
export function updateBossBanner(sim, H, HC, big) {
  if (sim.bossBanner && sim.bossBanner.t > 0) {
    if (HC.bannerName !== sim.bossBanner.name) {
      HC.bannerName = sim.bossBanner.name;
      if (big) {
        big.showBig('boss', sim.bossBanner.name + ' が現れた!', 1.8, {
          top: '24%',
          fontSize: '56px',
          color: '#ffc21f',
          textShadow: bigOutline(16, 6, '#2a2230') + ',' + bigOutline(16, 9, '#ffffff'),
          pop: { dur: 0.3, scale: 1.1 },   // A11: 大きく落ちてきて着地する (slam)
          fade: 0.3,
          dy: -20,
        });
      } else {
        if (!HC.bannerOn) { HC.bannerOn = true; H.banner.classList.remove('hidden'); }
        H.banner.textContent = sim.bossBanner.name + ' が現れた!';
        H.banner.classList.remove('slam');
        void H.banner.offsetWidth;   // animation をやり直す
        H.banner.classList.add('slam');
      }
    }
  } else {
    if (HC.bannerOn) { HC.bannerOn = false; H.banner.classList.add('hidden'); }
    HC.bannerName = '';
  }
}