// 終わり (勝ち・負け) の画面の字を、場所ごとに選ぶ表 (045a)。
// S.stage (場所の id) で選ぶ。表に無い場所は、その場所の last の名前で
// 「○○を直した!」と「しずかになった。」を作る (計算は変えない。字だけ)。
// 勝ちの画面の字 (index.html の stamphead と p) は applyWinText が書き換える。
// 負けの一言は applyLoseText が #lose-line に書き換える (表に無い時は従来どおり)。
import { getStage } from './sim/stages/index.js';
import { bossName } from './sim/kinds/roles.js';

// 場所ごとの字の表。loseLine: null の時は、負けの字は従来どおり (main.js の rotate)。
const END_TEXTS = {
  yard:  { winHead: '大かまどを直した!',     winLine: '庭は静かになった。',               loseLine: null },
  port:  { winHead: '大いかりを直した!',     winLine: '静かな波の音が もどってきた。',   loseLine: 'また あした、港で会おう。' },
  soko:  { winHead: 'コンテナ大将を直した!', winLine: '棚の荷物が、みんな元の場所へ。',   loseLine: 'また あした、倉庫で会おう。' },
  okujo: { winHead: '大タービンを直した!',   winLine: 'いい風が ふいている。',             loseLine: 'また あした、屋上で会おう。' },
};

// 場所の id → { winHead, winLine, loseLine }。表に無い場所は last の名前から作る。
export function endTexts(stageId) {
  const t = END_TEXTS[stageId];
  if (t) return t;
  const st = getStage(stageId);            // 知らない id は庭になる (createSim と同じ)
  return {
    winHead: bossName(st.last) + 'を直した!',
    winLine: 'しずかになった。',
    loseLine: null,
  };
}

// 勝ちの画面の字 (index.html の #screen-win の stamphead と p) を、その場所の物に。
export function applyWinText(stageId) {
  const t = endTexts(stageId);
  const win = document.getElementById('screen-win');
  if (!win) return t;
  const head = win.querySelector('.stamphead');
  const line = win.querySelector('.panel p');
  if (head) head.textContent = t.winHead;
  if (line) line.textContent = t.winLine;
  return t;
}

// 負けの画面の字。表に loseLine のある場所だけ差し替え、無い時は fallback (従来どおり)。
export function applyLoseText(stageId, fallback) {
  const t = endTexts(stageId);
  const el = document.getElementById('lose-line');
  if (el) el.textContent = t.loseLine || fallback;
  return t.loseLine || fallback;
}