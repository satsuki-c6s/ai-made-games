// 3 択の荷札 (A09)。厚紙の荷札 (ひもの穴・角の欠け・手書き風の線) と
// 工具の絵 (canvas で描く)・名前・今の段と次の段・何が増えるかを 1 行。
// 計算は sim に残し、ここは荷札の形と絵だけ (RULES 9・12)。
import { TOOLS, TOOL_NAMES } from './sim/data.js';

export const TOOL_JP = {
  neji: 'ねじ飛ばし', spana: '回るスパナ', den: '電撃',
  drone: '手伝いドローン', jisyaku: '大きな磁石', tekkotsu: '落ちる鉄骨',
  lunch: '弁当',
};

// ひも: 穴の真ん中で結び、上へ輪が立つ (濃い茶のふち + 麻の芯 + より目)。
// A09 2 周目: ひもが「穴を通っている」読める様に、両端を穴の所に寄せて結んだ。
// A09 4 周目: ひもを太くし、より目の十字で「よって結んだ」読める様に。
// A09 5 周目: 前回の点検でひもが札のふちに座って小さく、結びは紙の後ろに隠れて
//   「穴で結んだ」が読めていなかった。輪を高く太くし、結び (class="knot") を
//   紙の上 (css の z-index) に置いて穴の真ん中へ。結びの両のすそを紙に垂らした。
const ROPE =
  '<svg class="tag-rope" viewBox="0 0 120 64" aria-hidden="true">' +
  '<path d="M60 56 C 42 46, 38 24, 60 8 C 82 24, 78 46, 60 56" fill="none" stroke="#4a2f08" stroke-width="10"/>' +
  '<path d="M60 56 C 42 46, 38 24, 60 8 C 82 24, 78 46, 60 56" fill="none" stroke="#b08a4a" stroke-width="6"/>' +
  '<path d="M60 56 C 42 46, 38 24, 60 8 C 82 24, 78 46, 60 56" fill="none" stroke="#8a6a3a" stroke-width="5.5" stroke-dasharray="3 6"/>' +
  '<path d="M58 58 C 52 62, 47 63, 43 61" fill="none" stroke="#4a2f08" stroke-width="7"/>' +
  '<path d="M58 58 C 52 62, 47 63, 43 61" fill="none" stroke="#b08a4a" stroke-width="4"/>' +
  '<path d="M62 58 C 68 62, 73 63, 77 61" fill="none" stroke="#4a2f08" stroke-width="7"/>' +
  '<path d="M62 58 C 68 62, 73 63, 77 61" fill="none" stroke="#b08a4a" stroke-width="4"/>' +
  '<circle class="knot" cx="60" cy="56" r="8" fill="#b08a4a" stroke="#4a2f08" stroke-width="3.5"/>' +
  '<path d="M53 52 L 67 60 M53 60 L 67 52" fill="none" stroke="#4a2f08" stroke-width="2.5"/></svg>';

// 今の段と次の段 (RULES 9「工具の絵・名前・段」)。
export function lvLine(c, sim) {
  if (c === 'lunch') return '体力 +30';
  const lv = sim.tools[c] || 0;
  return lv === 0 ? '段 0 → 1 (新し)' : '段 ' + lv + ' → ' + (lv + 1);
}

// 何が増えるかを 1 行 (RULES 6 の表から)。新しい工具は 1 段目の効果。
export function whatLine(c, sim) {
  if (c === 'lunch') return '体力が 30 もどる';
  const t = TOOLS[c];
  const lv = sim.tools[c] || 0;
  if (lv === 0) {
    // 工具ごとに 1 段目の効果 (他の工具の表を見ない関数にする)。
    const first = {
      neji: () => 'ねじを投げる・強さ ' + t.dmg[0],
      spana: () => '回す・本数 ' + t.count[0] + '・強さ ' + t.dmg[0],
      den: () => '敵から敵へ移る・強さ ' + t.dmg[0],
      drone: () => '溶接の光・強さ ' + t.dmg[0],
      jisyaku: () => '敵を遅く・輪 ' + t.ring[0],
      tekkotsu: () => '鉄骨を落とす・強さ ' + t.dmg[0],
    };
    return '新しい工具・' + first[c]();
  }
  const a = lv - 1, b = lv;
  const up = (arr) => arr[a] + '→' + arr[b];
  switch (c) {
    case 'neji':
      return '強さ ' + up(t.dmg) +
        (t.count[a] !== t.count[b] ? '・本数 ' + up(t.count) : '・当たる数 ' + up(t.hits));
    case 'spana':
      return '本数 ' + up(t.count) + '・強さ ' + up(t.dmg);
    case 'den':
      return '強さ ' + up(t.dmg) + '・当たる数 ' + up(t.hits);
    case 'drone':
      return '強さ ' + up(t.dmg) +
        (t.beams[a] !== t.beams[b] ? '・光 ' + up(t.beams) : '・幅 ' + up(t.width));
    case 'jisyaku':
      return '輪 ' + up(t.ring) + '・遅く ' +
        Math.round(t.slow[a] * 100) + '%→' + Math.round(t.slow[b] * 100) + '%';
    case 'tekkotsu':
      return '強さ ' + up(t.dmg) +
        (t.count[a] !== t.count[b] ? '・本数 ' + up(t.count) : '・円の半径 ' + up(t.cr));
  }
  return '';
}

// 段の目印: 5 つの小さい四角。今の段まで金色に埋まり、次の段が橙のふち (A09 2 周目)。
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
  // A09 4 周目: 紙の上にのる影 (うすい濃い茶のEllips)。絵が紙から浮かない様に。
  ctx.fillStyle = 'rgba(74, 47, 8, 0.16)';
  ctx.beginPath();
  ctx.ellipse(60, 84, 34, 6, 0, 0, Math.PI * 2);
  ctx.fill();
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

// 遊ぶ画面の左: 持っている工具の絵と段 (RULES 9)。段が変わった時だけ作り直す。
// A10 2 周目: 段が上がった行と、新しく増えた行にはずみの目印 (.bump) を付ける。
// 行は毎回新品なので、付けた瞬間に animation が走る (main.js の pop と同じ道理)。
export function renderToolHud(box, sim) {
  // A14: 毎コマ filter/map/join で新品の配列と文字を作っていた。
  // A14 2 周目: 符号も毎コマ新品の文字列 (&t+lv の連結) にしていた。
  // 工具 6 種 × 段 0〜5 は数え上げ 6^6 に入るので、数の符号にする
  // (毎コマの新品の文字は作らない。変わった時だけ owned を作る)。
  let sig = 0;
  // A14 5 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  for (let i = 0; i < TOOL_NAMES.length; i++) {
    const t = TOOL_NAMES[i];
    sig = sig * 6 + (sim.tools[t] || 0);
  }
  if (box._sig === sig) return;
  box._sig = sig;
  const prev = box._lv || {};
  box._lv = {};
  const owned = TOOL_NAMES.filter((t) => sim.tools[t] > 0);
  box.innerHTML = '';
  if (!owned.length) {
    const d = document.createElement('div');
    d.className = 'tool-lv';
    d.textContent = '工具 なし';
    box.appendChild(d);
    return;
  }
  for (const t of owned) {
    const row = document.createElement('div');
    row.className = 'tool-row';
    const cv = document.createElement('canvas');
    // A10 5 周目: 絵を一段大きく見せる為、canvas を 160×123 にし、
    // 120×92 の絵を 4/3 倍で描く (drawIcon はそのまま)。blur を防ぐ。
    cv.width = 160; cv.height = 123; cv.className = 'tool-ico';
    const ictx = cv.getContext('2d');
    ictx.scale(4 / 3, 4 / 3);
    drawIcon(ictx, t);
    // A10 4 周目: 上に名前、下に「Lv n」と段の目印 5 つ (荷札の pip と同じ言葉)。
    const col = document.createElement('div');
    col.className = 'tool-col';
    const name = document.createElement('div');
    name.className = 'tool-name';
    name.textContent = TOOL_JP[t];
    const lvrow = document.createElement('div');
    lvrow.className = 'tool-lvrow';
    const lv = document.createElement('div');
    lv.className = 'tool-lv';
    lv.textContent = 'Lv ' + sim.tools[t];
    const pips = document.createElement('div');
    pips.className = 'tool-pips';
    for (let i = 0; i < 5; i++) {
      const p = document.createElement('span');
      p.className = 'tpip' + (i < sim.tools[t] ? ' on' : '');
      pips.appendChild(p);
    }
    lvrow.appendChild(lv);
    lvrow.appendChild(pips);
    col.appendChild(name);
    col.appendChild(lvrow);
    row.appendChild(cv);
    row.appendChild(col);
    box._lv[t] = sim.tools[t];
    if (!(prev[t] > 0) || sim.tools[t] > prev[t]) row.classList.add('bump');
    box.appendChild(row);
  }
}

// 3 枚の荷札を row に並べる。選んでいる札は main.js が .sel で大きくする。
export function renderCards(row, sim) {
  row.innerHTML = '';
  sim.choices.forEach((c, i) => {
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.dataset.card = String(i);
    tag.innerHTML = ROPE;
    const body = document.createElement('div');
    body.className = 'tag-body';
    body.innerHTML =
      '<div class="tag-hole"></div>' +
      '<div class="tag-name">' + TOOL_JP[c] +
      (c !== 'lunch' && !sim.tools[c] ? '<span class="tag-new">新し</span>' : '') +
      '</div>' +
      '<div class="tag-rule"></div>' +
      pipsLine(c, sim) +
      '<div class="tag-lv">' + lvLine(c, sim) + '</div>' +
      '<div class="tag-what">' + whatLine(c, sim) + '</div>';
    const cv = document.createElement('canvas');
    cv.width = 120; cv.height = 92; cv.className = 'tag-icon';
    drawIcon(cv.getContext('2d'), c);
    body.insertBefore(cv, body.children[1] || null);
    tag.appendChild(body);
    // A09 2 周目: 選んでいる札に出す「これ!」の丸stamp と、札ごとの番号 (1・2・3)。
    const stamp = document.createElement('div');
    stamp.className = 'tag-stamp';
    stamp.textContent = 'これ!';
    const num = document.createElement('div');
    num.className = 'tag-num';
    num.textContent = String(i + 1);
    tag.appendChild(stamp);
    tag.appendChild(num);
    row.appendChild(tag);
  });
}