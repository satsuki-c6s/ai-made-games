// 3 択の札 (020)。大きな札 3 枚: 地クリーム + 上の色面と工具の絵 +
// 名前 + 「何が良くなるか」1 行 + 段の丸 5 つ + キーの番号。
// ひもの穴・鉄板の模様・びょう・かすれた線は全部やめた (020)。
// 計算は sim に残し、ここは札の形と絵だけ (RULES 9・12)。
import { TOOLS, TOOL_NAMES } from './sim/tools/index.js';
import { FUSIONS } from './sim/fusions/index.js';   // 089: 合体の札の名前
import { buildFusionCard, drawFusionHudIcon } from './fusioncard.js';   // 090: 金の合体札

export const TOOL_JP = {
  neji: 'ねじ飛ばし', spana: '回るスパナ', den: '電撃',
  drone: '手伝いドローン', jisyaku: '大きな磁石', tekkotsu: '落ちる鉄骨',
  lunch: '弁当',
};

// 札の上の 4 割の色面 (工具の色)。
const CARD_COLOR = {
  neji: '#ffc21f', spana: '#4a8fd8', den: '#35c8ff',
  drone: '#27c46b', jisyaku: '#c86bff', tekkotsu: '#ff7a2f',
  lunch: '#ff9ab8',
};

// 新しい工具の札に書く 1 行 (何をする物か。14 字くらい)。
const NEW_LINE = {
  neji: '近いロボへねじを飛ばす',
  spana: 'まわりをスパナが回る',
  den: 'ロボからロボへ電気が走る',
  drone: '光の帯でまとめて撃つ',
  jisyaku: '輪の中のロボを遅くする',
  tekkotsu: 'ロボの群れに鉄骨を落とす',
};

// 本数 (count / beams) の行で使う物の名。
const COUNT_LABEL = { neji: 'ねじ', spana: 'スパナ', tekkotsu: '鉄骨', drone: '光の帯' };

// 今の段と次の段 (RULES 9「工具の絵・名前・段」)。札の印とは別に残す。
export function lvLine(c, sim) {
  if (c === 'lunch') return '体力 +30';
  const lv = sim.tools[c] || 0;
  return lv === 0 ? '段 0 → 1 (新し)' : '段 ' + lv + ' → ' + (lv + 1);
}

// 何が良くなるかを 1 行 (HTML)。RULES 6 の表から作る。
// 新しい工具は NEW_LINE の言葉。段が上がる時は、変わる数を
// 本数 (count / beams) → 当たる数 (hits) → 強さ (dmg) → 広さ (ring / cr)
// の順に見て、始めに変わっている物を 1 つだけ書く。
// 新しい方の数は <span class="wnew"> で包む (css が橙 #e8590c・32px)。
export function whatLine(c, sim) {
  if (c === 'lunch') return '体力 <span class="wnew">+30</span>';
  const t = TOOLS[c];
  const lv = sim.tools[c] || 0;
  if (lv === 0) return NEW_LINE[c];
  const a = lv - 1, b = lv;
  const w = (s) => '<span class="wnew">' + s + '</span>';
  if (t.count && t.count[a] !== t.count[b]) {
    return COUNT_LABEL[c] + ' ' + t.count[a] + ' 本 → ' + w(t.count[b]) + ' 本';
  }
  if (t.beams && t.beams[a] !== t.beams[b]) {
    return COUNT_LABEL[c] + ' ' + t.beams[a] + ' 本 → ' + w(t.beams[b]) + ' 本';
  }
  if (t.hits && t.hits[a] !== t.hits[b]) {
    // 工具ごとの言葉: 電撃は「走る」・ねじ飛ばしは「つきぬける」・ほかは「当たる」。
    const end = c === 'den' ? ' 体へ走る' : c === 'neji' ? ' 体をつきぬける' : ' 体に当たる';
    return t.hits[a] + ' 体 → ' + w(t.hits[b]) + end;
  }
  if (t.dmg && t.dmg[a] !== t.dmg[b]) return '強さ ' + t.dmg[a] + ' → ' + w(t.dmg[b]);
  if (t.ring && t.ring[a] !== t.ring[b]) return '広さ ' + t.ring[a] + ' → ' + w(t.ring[b]);
  if (t.cr && t.cr[a] !== t.cr[b]) return '広さ ' + t.cr[a] + ' → ' + w(t.cr[b]);
  return '';
}

// 説明の字の大きさ (097l)。ふつうは 24px。1 行が長い時だけ、
// 見積もり (test/cards-text-test.mjs と同じ: 全角 1em・数字 0.5em・
// すきま 0.25em・wnew は 32px 固定) が上がりしろ 270px を超えないまで
// 1px ずつ小さくする (一番小さく 20px)。札の説明の字だけが変わる。
const WHAT_W = 270;
export function whatFontPx(c, sim) {
  const parts = whatLine(c, sim).split(/(<span class="wnew">.*?<\/span>)/);
  let baseEm = 0, bigEm = 0;
  for (const p of parts) {
    const isW = p.startsWith('<span');
    let em = 0;
    for (const ch of p.replace(/<[^>]*>/g, '')) {
      em += ch === ' ' ? 0.25 : (/[0-9]/.test(ch) ? 0.5 : 1.0);
    }
    if (isW) bigEm += em; else baseEm += em;
  }
  if (bigEm * 32 + baseEm * 24 <= WHAT_W) return 24;
  let fs = 24;
  while (fs > 20 && bigEm * 32 + baseEm * fs > WHAT_W) fs -= 1;
  return fs;
}

// 段の丸 5 つ: 今の段まで金色に埋まり、新しく点く 1 つ (next) は
// ゆっくり明るくなったり戻る (css の pipglow。1 秒に 1 回)。
export function pipsLine(c, sim) {
  if (c === 'lunch') return '';
  const lv = sim.tools[c] || 0;
  let s = '<div class="tag-pips">';
  for (let i = 0; i < 5; i++) {
    s += '<span class="pip' + (i < lv ? ' on' : '') + (i === lv ? ' next' : '') + '"></span>';
  }
  return s + '</div>';
}

// 工具の絵 (canvas 2D・ART の色とふちそのもの)。120×92。
export function drawIcon(ctx, c) {
  ctx.clearRect(0, 0, 120, 92);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const poly = (pts, fill, stroke, w) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke();
  };
  const circle = (x, y, r, fill, stroke, w) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke();
  };
  switch (c) {
    case 'neji': {
      // 金色の太いねじ: 六角の頭 + 軸 + ねじ山 (濃い茶のふち)。
      const hex = [];
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        hex.push([60 + 17 * Math.cos(a), 20 + 15 * Math.sin(a)]);
      }
      poly(hex, '#ffc21a', '#4a2f08', 5);
      poly([[52, 32], [68, 32], [66, 80], [60, 88], [54, 80]], '#ffc21a', '#4a2f08', 5);
      ctx.strokeStyle = '#4a2f08'; ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(53, 44 + i * 12); ctx.lineTo(67, 50 + i * 12); ctx.stroke();
      }
      break;
    }
    case 'spana': {
      // 開き口スパナ 1 本の形 (銀 + 濃い紺のふち)。45 度傾けて見せる。
      ctx.save(); ctx.translate(60, 46); ctx.rotate(-Math.PI / 4);
      poly([[-16, -26], [-6, -16], [6, -16], [16, -26], [16, -6], [8, 0],
        [8, 40], [-8, 40], [-8, 0], [-16, -6]], '#c8ccd4', '#1d2a52', 5);
      ctx.restore();
      break;
    }
    case 'den': {
      // 白いしんに濃い青の太いふちのぎざぎざ。
      poly([[66, 6], [36, 50], [54, 50], [42, 86], [88, 38], [66, 38], [82, 6]],
        '#ffffff', '#1346b8', 5);
      break;
    }
    case 'drone': {
      // 白い丸い本体 + 濃い橙のふち + 上の羽 + 下の溶接のさき。
      circle(60, 42, 17, '#ffffff', '#c84a00', 5);
      ctx.strokeStyle = '#3b434e'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(34, 20); ctx.lineTo(86, 20); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(60, 20); ctx.lineTo(60, 26); ctx.stroke();
      poly([[52, 58], [68, 58], [60, 76]], '#c84a00', '#7a2e00', 4);
      break;
    }
    case 'jisyaku': {
      // 馬蹄磁石: 濃い赤の体 + 濃い青の先 (ART「濃い赤と濃い青」)。
      ctx.beginPath();
      ctx.moveTo(34, 74); ctx.lineTo(34, 44);
      ctx.arc(60, 44, 26, Math.PI, 0);
      ctx.lineTo(86, 74); ctx.lineTo(70, 74); ctx.lineTo(70, 46);
      ctx.arc(60, 46, 10, 0, Math.PI, true);
      ctx.lineTo(50, 74); ctx.closePath();
      ctx.fillStyle = '#b32222'; ctx.fill();
      ctx.strokeStyle = '#26221c'; ctx.lineWidth = 5; ctx.stroke();
      poly([[34, 62], [50, 62], [50, 74], [34, 74]], '#1d2a52', '#26221c', 4);
      poly([[70, 62], [86, 62], [86, 74], [70, 74]], '#1d2a52', '#26221c', 4);
      break;
    }
    case 'tekkotsu': {
      // H の形の鉄骨 (暗い鋼 + 濃いふち)。
      poly([[30, 16], [90, 16], [90, 30], [68, 30], [68, 62], [90, 62], [90, 76],
        [30, 76], [30, 62], [52, 62], [52, 30], [30, 30]], '#3b434e', '#14181f', 5);
      break;
    }
    case 'lunch': {
      // 弁当: 若草色の箱 + 白い蓋の帯 + 金色のひと口。
      poly([[30, 26], [90, 26], [90, 70], [30, 70]], '#2f9e6b', '#14231c', 5);
      poly([[30, 26], [90, 26], [90, 40], [30, 40]], '#f6f2e8', '#14231c', 4);
      circle(60, 56, 7, '#ffc21a', '#4a2f08', 3);
      break;
    }
  }
}

// 023: 遊ぶ画面の左上: 工具の丸い札を縦に並べる (1 つ 54px・地クリーム・濃いふち)。
// 札の右下に段の数字の小さな橙の丸。段 5 の札は金ふち。
// 名前は手に入れた時と段が上がった時だけ、札の右に 2 秒出て消える (css の toolname)。
// 段が変わった時だけ作り直す。
export function renderToolHud(box, sim) {
  let sig = 0;
  for (let i = 0; i < TOOL_NAMES.length; i++) {
    const t = TOOL_NAMES[i];
    sig = sig * 6 + (sim.tools[t] || 0);
  }
  // 090: 合体 (S.fusions) も一覧に足す (金のふちの丸)。名前の順はしない (表の順)。
  const fus = sim.fusions || {};
  const fids = [];
  for (const id in fus) if (fus[id]) fids.push(id);
  const fsig = fids.join(',');
  if (box._sig === sig && box._fsig === fsig) return;
  box._sig = sig;
  box._fsig = fsig;
  const prev = box._lv || {};
  const pflv = box._flv || {};
  const owned = TOOL_NAMES.filter((t) => sim.tools[t] > 0);
  box.innerHTML = '';
  if (!owned.length && !fids.length) {
    const d = document.createElement('div');
    d.className = 'tool-none';
    d.textContent = '工具 なし';
    box.appendChild(d);
    box._lv = {};
    return;
  }
  for (const t of owned) {
    const lv = sim.tools[t];
    const row = document.createElement('div');
    row.className = 'tool-tagrow';
    const tag = document.createElement('div');
    tag.className = 'tool-tag' + (lv >= 5 ? ' max' : '');
    const cv = document.createElement('canvas');
    // 絵は 120×92 の座標。88×68 の canvas に 0.73 倍で描き、40×31 で見せる。
    cv.width = 88; cv.height = 68; cv.className = 'tool-ico';
    const ictx = cv.getContext('2d');
    ictx.scale(88 / 120, 68 / 92);
    drawIcon(ictx, t);
    const badge = document.createElement('div');
    badge.className = 'tool-lvbadge';
    badge.textContent = String(lv);
    row.appendChild(tag);
    tag.appendChild(cv);
    row.appendChild(badge);
    // 名前: 手に入れた時 (prev が 0) と段が上がった時だけ、札の右に 2 秒。
    if (!(prev[t] > 0) || lv > prev[t]) {
      const nm = document.createElement('div');
      nm.className = 'tool-namepop';
      nm.textContent = TOOL_JP[t];
      row.appendChild(nm);
    }
    box.appendChild(row);
  }
  // 090: 合体の丸 (金のふち)。名前は手に入れた時だけ札の右に 2 秒。
  for (const id of fids) {
    const row = document.createElement('div');
    row.className = 'tool-tagrow';
    const tag = document.createElement('div');
    tag.className = 'tool-tag fusion';
    const cv = document.createElement('canvas');
    cv.width = 80; cv.height = 80; cv.className = 'tool-fusion-ico';
    drawFusionHudIcon(cv.getContext('2d'), id);
    row.appendChild(tag);
    tag.appendChild(cv);
    if (!(pflv[id] > 0)) {
      const nm = document.createElement('div');
      nm.className = 'tool-namepop';
      nm.textContent = FUSIONS[id] ? FUSIONS[id].name : '合体';
      row.appendChild(nm);
    }
    box.appendChild(row);
  }
  box._lv = {};
  for (const t of owned) box._lv[t] = sim.tools[t];
  box._flv = {};
  for (const id of fids) box._flv[id] = true;
}

// 3 枚の札を row に並べる。選んでいる札は main.js が .sel で大きくする。
// 選んだ札には main.js が .picked を付けて、0.15 秒で光って消える (020)。
export function renderCards(row, sim) {
  row.innerHTML = '';
  sim.choices.forEach((c, i) => {
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.dataset.card = String(i);
    // 090: 合体の札 ({ fusion: id }) は js/fusioncard.js の金の札
    // (リボン・工具の絵の合体・きらきら・名前 28px・説明 2 行)。
    if (c != null && typeof c === 'object') {
      buildFusionCard(tag, c.fusion, drawIcon, i + 1);
      row.appendChild(tag);
      return;
    }
    const lv = sim.tools[c] || 0;
    // 上の色面 + 工具の絵 (canvas は 2 倍で描いて 120px に見せる)。
    const panel = document.createElement('div');
    panel.className = 'tag-panel';
    panel.style.background = CARD_COLOR[c];
    {
      const cv = document.createElement('canvas');
      cv.width = 240; cv.height = 184; cv.className = 'tag-icon';
      const ictx = cv.getContext('2d');
      ictx.scale(2, 2);
      drawIcon(ictx, c);
      panel.appendChild(cv);
    }
    tag.appendChild(panel);
    // 札の印 (上の角): 新しい工具は緑の札、2 段目からは「Lv n → n+1」。
    // 弁当は道具ではないので印は付けない。
    if (c !== 'lunch') {
      const badge = document.createElement('div');
      badge.className = 'tag-badge' + (lv === 0 ? ' new' : '');
      badge.textContent = lv === 0 ? '新しい工具' : 'Lv ' + lv + ' → ' + (lv + 1);
      tag.appendChild(badge);
    }
    // キーの番号 (左の上の丸)。
    const key = document.createElement('div');
    key.className = 'tag-key';
    key.textContent = String(i + 1);
    tag.appendChild(key);
    // 名前 (30px の太い字)。
    const name = document.createElement('div');
    name.className = 'tag-name';
    name.textContent = TOOL_JP[c];
    tag.appendChild(name);
    // 何が良くなるか 1 行 (24px。新しい方の数は橙で大きい)。
    // 097l: 長い行の札だけは字を 1px ずつ小さく (whatFontPx)。
    const what = document.createElement('div');
    what.className = 'tag-what';
    what.innerHTML = whatLine(c, sim);
    const wfs = whatFontPx(c, sim);
    if (wfs !== 24) what.style.fontSize = wfs + 'px';
    tag.appendChild(what);
    // 段の丸 5 つ (弁当は段が無いので付けない)。
    if (c !== 'lunch') {
      const pips = document.createElement('div');
      pips.className = 'tag-pips';
      for (let k = 0; k < 5; k++) {
        const p = document.createElement('span');
        p.className = 'pip' + (k < lv ? ' on' : '') + (k === lv ? ' next' : '');
        pips.appendChild(p);
      }
      tag.appendChild(pips);
    }
    row.appendChild(tag);
  });
}