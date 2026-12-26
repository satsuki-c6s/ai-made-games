// 093c: 勲章の板 (js/goalsui.js)。始めの画面の右上の丸いボタン «勲章 5 / 12» (キー Q)。
//   押すと 12 個の札が 4 × 3 に並ぶ板 (はば 1040・高さ 600・地 #dcc894) が開く。
//   093e: 板の紙を #dcc894 (すけない) に。上は橙 #ff8a1f の帯 (白い太字 26px)。
//   札 = 左に 56px の歯車の絵 (もらった物は金 #ffc21f・濃いふち #7a4a00、まだの物は #a8925c)、
//   右に名前 (18px) と条件 (14px)、ごほうびの字 (14px・#6b3500)。
//   もらった札の右上に、直径 22px の緑 #22a35a の丸と白い太い ✓ (097e)。
//   題は 1 行 (nowrap)。題が 9 字より長い札は題の字を 13px に。「まだ」の字は出さない。
//   板の後ろの幕は #5f8ea6 の 38%。案内の字は板の紙の中 (下から 12px) に 14px。
//   もらった作業服と始めの工具は、この板で選べる (選んだ物に橙のふち)。Esc で戻る。
//   選んだ色は js/save.js の suit・工具は startTool に覚え、服は js/view/suit.js、
//   工具は js/sim.js の setStartTool が使う。遊びの計算 (js/sim/) は変えない。
import { GOALS } from './goals.js';
import { loadSave, writeSave, onSaveChange } from './save.js';
import { setStartTool } from './sim.js';
import { setChosenSuit } from './view/suit.js';

const SCREEN_IDS = ['title', 'choice', 'win', 'lose', 'paused'];
const BOARD_W = 1040, BOARD_H = 600;   // 画面 1280 × 720 の時の大きさ

// ごほうびの字から、選べる物を取り出す (作業服の色 / 始めの工具 / 札だけ)。
const TOOL_WORDS = [['磁石', 'jisyaku'], ['ドローン', 'drone'], ['スパナ', 'spana'], ['鉄骨', 'tekkotsu']];
function rewardOf(g) {
  const m = /#([0-9a-f]{6})/i.exec(g.reward);
  if (m && /作業服/.test(g.reward)) return { kind: 'suit', hex: '#' + m[1].toLowerCase() };
  for (const [word, id] of TOOL_WORDS) if (g.reward.includes(word)) return { kind: 'tool', id };
  return { kind: 'badge' };
}
function earnedCount(save) {
  let n = 0;
  for (const g of GOALS) if (save.goals && save.goals[g.id]) n++;
  return n;
}

// 歯車の絵 (56px)。もらった物は金 #ffc21f に濃いふち #7a4a00、まだの物は #a8925c。
function gearSvg(fill, edge) {
  let teeth = '';
  for (let a = 0; a < 180; a += 45) {
    teeth += '<rect x="42" y="2" width="16" height="96" rx="6" transform="rotate(' + a + ' 50 50)"/>';
  }
  return '<svg viewBox="0 0 100 100" width="56" height="56" aria-hidden="true">' +
    '<g fill="' + fill + '" stroke="' + edge + '" stroke-width="5">' + teeth +
    '<circle cx="50" cy="50" r="30"/>' +
    '<circle cx="50" cy="50" r="10" fill="' + edge + '" stroke="none"/></g></svg>';
}

// createGoalsUi(body) → { reset(), isOpen() }。DOM だけ。毎コマの仕事はない。
export function createGoalsUi(body) {
  if (typeof document === 'undefined' || !body) return { reset() {}, isOpen: () => false };

  // --- 右上の丸いボタン (72px)。この下に「ロボ帳」と「設定」が並ぶ予定 (次の頼み)。 ---
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.style.cssText =
    'position:fixed;right:20px;top:20px;z-index:60;width:72px;height:72px;border-radius:50%;' +
    'border:4px solid #2a2230;background:linear-gradient(#ffe08a,#ffc21a);cursor:pointer;' +
    'font-family:inherit;color:#2a2230;display:flex;flex-direction:column;align-items:center;' +
    'justify-content:center;gap:0;padding:0;box-shadow:0 3px 8px rgba(24,20,14,0.4);';
  const btnName = document.createElement('span');
  btnName.textContent = '勲章';
  btnName.style.cssText = 'font-size:13px;font-weight:800;text-shadow:0 1px 0 #fff8;';
  const btnNum = document.createElement('span');
  btnNum.style.cssText = 'font-size:14px;font-weight:800;text-shadow:0 1px 0 #fff8;';
  const btnKey = document.createElement('span');
  btnKey.textContent = 'Q';
  btnKey.style.cssText = 'font-size:10px;font-weight:700;color:#7a5a10;';
  btn.append(btnName, btnNum, btnKey);
  body.appendChild(btn);

  // --- 板 (はば 1040・高さ 600・地 #dcc894・角丸 14・ふち 4px)。幕は #5f8ea6 の 38%。 ---
  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:100;background:rgba(95,142,166,0.38);' +
    'display:none;align-items:center;justify-content:center;';
  const board = document.createElement('div');
  board.style.cssText =
    'width:' + BOARD_W + 'px;height:' + BOARD_H + 'px;box-sizing:border-box;background:#dcc894;' +
    'border:4px solid #2a2230;border-radius:14px;padding:14px 14px 12px;display:flex;flex-direction:column;gap:14px;' +
    'font-family:"Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP",sans-serif;';
  const head = document.createElement('div');
  head.style.cssText =
    'flex:none;height:56px;box-sizing:border-box;background:#ff8a1f;border-radius:8px;padding:0 16px;' +
    'display:flex;align-items:center;justify-content:space-between;';
  const headTitle = document.createElement('span');
  headTitle.style.cssText = 'font-size:26px;font-weight:800;color:#fff;';
  const headHint = document.createElement('span');
  headHint.textContent = 'Q か Esc でとじる';
  headHint.style.cssText = 'font-size:16px;font-weight:700;color:#fff;';
  head.append(headTitle, headHint);
  const grid = document.createElement('div');
  grid.style.cssText =
    'flex:1;min-height:0;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(3,1fr);gap:14px;';
  const footHint = document.createElement('div');
  footHint.textContent = 'もらった作業服と始めの工具は、札を押すと選べます';
  footHint.style.cssText = 'flex:none;font-size:14px;font-weight:700;color:#4a3d28;text-align:center;';
  board.append(head, grid, footHint);
  overlay.appendChild(board);
  body.appendChild(overlay);

  // 画面 1280 × 720 の時はきっかり 1040 × 600。小さい画面では同じ比で縮める。
  function fitBoard() {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    board.style.transform = 'scale(' + s + ')';
  }
  window.addEventListener('resize', fitBoard);
  fitBoard();

  let open = false;

  // --- 板の札を 12 個作り直す (開く時と、選んだ時だけ) ---
  function renderBoard() {
    const save = loadSave();
    headTitle.textContent = '勲章 ' + earnedCount(save) + ' / ' + GOALS.length;
    while (grid.firstChild) grid.removeChild(grid.firstChild);
    for (const g of GOALS) {
      const got = !!(save.goals && save.goals[g.id]);
      const r = rewardOf(g);
      const picked = (r.kind === 'suit' && save.suit === r.hex) ||
                     (r.kind === 'tool' && save.startTool === r.id);
      const card = document.createElement('div');
      const border = picked ? '4px solid #ff5a1f' : (got ? '3px solid #d99a1c' : '2px solid #a8925c');
      const bg = got ? '#f3dc8e' : '#cdb67d';
      card.style.cssText =
        'position:relative;box-sizing:border-box;border-radius:12px;background:' + bg + ';padding:10px 12px;overflow:visible;' +
        'display:flex;align-items:center;gap:10px;' +
        (got && r.kind !== 'badge' ? 'cursor:pointer;' : '');
      card.style.border = border;
      const icon = document.createElement('div');
      icon.innerHTML = gearSvg(got ? '#ffc21f' : '#a8925c', got ? '#7a4a00' : '#8d7c60');
      icon.style.cssText = 'flex:none;width:56px;height:56px;display:flex;align-items:center;justify-content:center;';
      const col = document.createElement('div');
      col.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;';
      const name = document.createElement('div');
      name.textContent = g.label;
      // 題は 1 行。9 字より長い札は字を 13px にして、札の中に入れる。
      const longLabel = [...g.label].length > 9;
      name.style.cssText =
        'font-size:' + (longLabel ? '13px' : '18px') + ';font-weight:800;color:#2a2230;' +
        'line-height:1.2;white-space:nowrap;text-shadow:0 1px 0 #fff8;';
      const cond = document.createElement('div');
      cond.textContent = g.cond;
      cond.style.cssText = 'font-size:14px;font-weight:600;color:#4a3d28;line-height:1.3;';
      const rew = document.createElement('div');
      rew.style.cssText = 'margin-top:auto;display:flex;align-items:center;gap:6px;';
      const dot = document.createElement('span');
      const dotHex = r.kind === 'suit' ? r.hex : '#6b3500';
      dot.style.cssText =
        'flex:none;width:12px;height:12px;border-radius:50%;background:' + dotHex + ';border:2px solid #2a2230;';
      const rewText = document.createElement('span');
      rewText.textContent = g.rewardJp;
      rewText.style.cssText = 'font-size:14px;font-weight:700;color:#6b3500;white-space:nowrap;';
      rew.append(dot, rewText);
      col.append(name, cond, rew);
      card.append(icon, col);
      if (got) {
        // 右上の角に、直径 22px の緑の丸と白い太い ✓ (札のふちに半分かかる)。
        const check = document.createElement('span');
        check.textContent = '\u2713';
        check.style.cssText =
          'position:absolute;top:-8px;right:-8px;width:22px;height:22px;border-radius:50%;' +
          'background:#22a35a;color:#fff;font-size:14px;font-weight:900;' +
          'line-height:22px;text-align:center;box-sizing:border-box;' +
          'box-shadow:0 1px 3px rgba(24,20,14,0.35);';
        card.appendChild(check);
      }
      if (got && r.kind !== 'badge') {
        card.addEventListener('click', () => pickReward(g, r));
      }
      grid.appendChild(card);
    }
  }

  // --- 選んだ物を変える (橙のふち。もう一度押すとやめる) ---
  function pickReward(g, r) {
    const d = loadSave();
    if (r.kind === 'suit') {
      d.suit = d.suit === r.hex ? null : r.hex;
      setChosenSuit(d.suit);
    } else if (r.kind === 'tool') {
      d.startTool = d.startTool === r.id ? null : r.id;
      setStartTool(d.startTool);
    } else return;
    writeSave(d);
    renderBoard();
  }

  // --- ボタンの字と、見せる所 (丸いボタンは始めの画面だけ。Q は遊びの中でも開ける) ---
  function screenShown(name) {
    const el = document.getElementById('screen-' + name);
    return !!el && !el.classList.contains('hidden');
  }
  function btnVisible() { return screenShown('title'); }
  function inPlay() { return !SCREEN_IDS.some(screenShown); }
  function refresh() {
    const save = loadSave();
    btnNum.textContent = earnedCount(save) + ' / ' + GOALS.length;
    btn.style.display = btnVisible() ? 'flex' : 'none';
    if (open && !btnVisible() && !inPlay()) close();
  }

  function show() {
    open = true;
    renderBoard();
    overlay.style.display = 'flex';
  }
  function close() {
    open = false;
    overlay.style.display = 'none';
  }
  function toggle() { if (open) close(); else show(); }

  btn.addEventListener('click', toggle);
  overlay.addEventListener('click', (ev) => { if (ev.target === overlay) close(); });

  // キー: Q で開く・閉じる。Esc で戻る。板を開いている間は、他のキーを遊びに渡さない。
  //   (この file は js/input.js より先に作られる為、stopImmediatePropagation が届く。)
  window.addEventListener('keydown', (ev) => {
    const k = ev.key;
    if (!open) {
      if ((k === 'q' || k === 'Q') && (btnVisible() || inPlay())) {
        ev.stopImmediatePropagation();
        show();
      }
      return;
    }
    ev.stopImmediatePropagation();
    if (k === 'q' || k === 'Q' || k === 'Escape') close();
  });

  // 目標がかなった時 (js/save.js の notify) に、ボタンの字と板の札を更新する。
  onSaveChange(() => refresh());
  // 画面の切り替え (js/main.js の setScreen) を画面の class で見る。
  const mo = new MutationObserver(refresh);
  for (const name of SCREEN_IDS) {
    const el = document.getElementById('screen-' + name);
    if (el) mo.observe(el, { attributes: true, attributeFilter: ['class'] });
  }

  // 始めた時: 覚えた服の色と始めの工具を、服と計算の入口へ渡す。
  const d0 = loadSave();
  setChosenSuit(d0.suit);
  setStartTool(d0.startTool);
  refresh();

  return { reset: close, isOpen: () => open };
}