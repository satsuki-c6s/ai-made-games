// 090: 金の合体札 (js/fusioncard.js)。DOM の物だけ。遊びの計算 (js/sim/) は変えない。
// buildFusionCard(tag, id, drawIcon, keyNum) — 金の札の中身を作る:
//   金の斜め地 + 濃いふち 6px + 白い光のふち (css)・上の赤い「合体!」リボン・
//   2 つの工具の絵が左右から寄って重なり、新しい絵になる (0.6 秒・1 回、css)・
//   札のまわりのきらきら・名前 28px・説明 2 行 (言葉の切れ目で分ける)・
//   札の下の空いた所に、元になった 2 つの工具の名前 (16px・茶色)。
// FUSION_DESC — 合体の形ごとの説明 (2 行の文の配列。1 行め / 2 行目)。
// drawFusionHudIcon(ctx, id) — 左上の工具の一覧に入れる、金のふちの丸の小さな絵。
import { FUSIONS } from './sim/fusions/index.js';
import { TOOL_JP } from './cards.js';   // 元になった工具の名前 (札の下に書く)

// 札に書く説明 (言葉の切れ目で 2 行に分ける)。
export const FUSION_DESC = {
  tatsumaki: ['ねじの竜巻が', 'ロボを吸いよせて進む'],
  kaminari: ['スパナが当たると', '雷がとぶ'],
  koujitai: ['空から 長い鉄骨が', '落ちてくる'],
};

// きらきら 6 個の場所 (css の .fs0〜.fs5)。
const SPARK_N = 6;

// 金の札 1 枚の中身を作る (tag は .tag の空の要素)。
// drawIcon は js/cards.js の工具の絵 (canvas 2D・120×92 の座標)。
export function buildFusionCard(tag, id, drawIcon, keyNum) {
  const F = FUSIONS[id];
  tag.classList.add('fusion');
  // 上の面: 2 つの工具の絵 + 重なり時の白いはじけ + 新しい絵の金の星。
  const panel = document.createElement('div');
  panel.className = 'tag-panel fusion-panel';
  const needs = (F && F.needs) || [];
  for (let s = 0; s < 2; s++) {
    const cv = document.createElement('canvas');
    cv.width = 240; cv.height = 184;
    cv.className = 'fusion-ico fusion-ico-' + (s === 0 ? 'l' : 'r');
    const ictx = cv.getContext('2d');
    ictx.scale(2, 2);
    if (drawIcon && needs[s]) drawIcon(ictx, needs[s]);
    panel.appendChild(cv);
  }
  const flash = document.createElement('div');
  flash.className = 'fusion-flash';
  panel.appendChild(flash);
  const emblem = document.createElement('div');
  emblem.className = 'fusion-emblem';
  panel.appendChild(emblem);
  tag.appendChild(panel);
  // 札のまわりのきらきら (css でゆっくりまたたぶ)。
  for (let i = 0; i < SPARK_N; i++) {
    const s = document.createElement('div');
    s.className = 'fusion-spark fs' + i;
    tag.appendChild(s);
  }
  // 上の赤いリボン「合体!」(白い字 26px)。
  const rib = document.createElement('div');
  rib.className = 'fusion-ribbon';
  rib.textContent = '合体!';
  tag.appendChild(rib);
  // キーの番号 (左の上の丸)。
  const key = document.createElement('div');
  key.className = 'tag-key';
  key.textContent = String(keyNum);
  tag.appendChild(key);
  // 名前 (28px)。
  const name = document.createElement('div');
  name.className = 'tag-name';
  name.textContent = F ? F.name : '合体';
  tag.appendChild(name);
  // 説明 (2 行。css の white-space: pre-line で 1 行めと 2 行目に分かれる)。
  const what = document.createElement('div');
  what.className = 'tag-what fusion-what';
  what.textContent = (FUSION_DESC[id] || ['強い工具が 生まれる']).join('\n');
  tag.appendChild(what);
  // 札の下の空いた所: 元になった 2 つの工具の名前 (16px・茶色 #7a4a12)。
  if (needs.length > 0) {
    const from = document.createElement('div');
    from.className = 'fusion-from';
    from.textContent = needs.map((n) => TOOL_JP[n] || n).join(' + ');
    tag.appendChild(from);
  }
}

// 左上の工具の一覧の、金のふちの丸の小さな絵 (80×80 の座標で描く):
// 金の丸 + 濃い茶の星 + 白いひとみ。
export function drawFusionHudIcon(ctx, id) {
  ctx.clearRect(0, 0, 80, 80);
  ctx.beginPath(); ctx.arc(40, 40, 33, 0, Math.PI * 2);
  ctx.fillStyle = '#ffc83a'; ctx.fill();
  ctx.strokeStyle = '#4a2f08'; ctx.lineWidth = 5; ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 17 : 7;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = 40 + r * Math.cos(a), y = 40 + r * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#4a2f08'; ctx.fill();
  ctx.beginPath(); ctx.arc(29, 27, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'; ctx.fill();
}
