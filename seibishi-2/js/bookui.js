// 095: ロボ帳の板 (js/bookui.js)。始めの画面の右上の丸いボタン «ロボ帳 3 / 19» (キー B)。
//   「勲章」(top:20px) と「設定」(top:184px) のあいだ (上から 102px・右から 20px・72px)。
//   押すと板 (はば 1040・高さ 600・紙 #dcc894・ふち 4px #2a2230) が開く。
//   上の帯 #ff8a1f に白で «ロボ帳 3 / 19» と «B か Esc でとじる»。幕は #5f8ea6 の 38%。
//   まん中にたての折り目 (2px #b9a676)。
//   左のページ: 小さな札 5 列 × 4 段 (1 枚 88 × 96px・地 #cdb67d・ふち 2px #a8925c)。
//     会った物は名前 (13px。7 字は 10.5px・8 字以上は 11px。nowrap で 1 行)。
//     まだの物は «?»。選んだ札はふち 2px のまま、外側に outline 4px #ff5a1f。
//   右のページ: 選んだロボの名前 (34px)。まだの物は «まだ会っていない»。
//   右のページ: 絵の下に、名前 (34px)・«これまでに N 体 直した» (20px・#8a4b00)
//     とひとこと (18px・2 行まで。表は js/booktext.js)。まだの物は絵をうすく
//     して «?» と «まだ会っていない» だけ。095b: 直した数は js/book.js が
//     はじける光 (S.pops) から数え、終わり (勝ち・負け) と 場所を選ぶ時 (この
//     file の refresh) に save.met へ書く (bookEnd)。
//   左右上下のキーか、押して選ぶ。記録は js/book.js・js/save.js の met。
//   ロボの絵は 095a: js/bookpics.js が札ごとに 1 体ずつ描いた dataURL。
//     左の札は絵 64px + 名前。まだの物は背景をすかして、残った点を灰茶
//     #8f7f58 の 1 色 (js/bookpics.js の sil) にして «?» を重ねる。
//     (096d: filter: brightness(0) はやめた。) 右のページは 300px
//     (256 × 256 で作り直し) が上下に 6px ずつゆっくりゆれる (CSS)。
//     板を開いた時に 1 コマ 1 体ずつ作り始める。renderer は js/view.js が渡す。
//   遊びの計算 (js/sim/) は変えない。
import { BOOK, metCount, detail, bookEnd } from './book.js';
import { loadSave, onSaveChange, fmtNum } from './save.js';
import { bookPic, peekPic } from './bookpics.js';

const SCREEN_IDS = ['title', 'choice', 'win', 'lose', 'paused'];
const BOARD_W = 1040, BOARD_H = 600;   // 画面 1280 × 720 の時の大きさ
const COLS = 5, ROWS = 4;              // 札 5 列 × 4 段 (19 個 + 空き 1)
const TAG_BG = 0xcdb67d;               // 札の地 (絵の背景も同じ色)
const RIGHT_BG = 0xdcc894;             // 板の紙 (右のページの絵の背景)

// createBookUi(body) → { reset(), isOpen() }。DOM だけ。毎コマの仕事はない。
export function createBookUi(body) {
  if (typeof document === 'undefined' || !body) return { reset() {}, isOpen: () => false };

  // --- 右上の丸いボタン (72px)。「勲章」の下・「設定」の上 (上から 102px)。 ---
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.style.cssText =
    'position:fixed;right:20px;top:102px;z-index:60;width:72px;height:72px;border-radius:50%;' +
    'border:4px solid #2a2230;background:linear-gradient(#ffe08a,#ffc21a);cursor:pointer;' +
    'font-family:inherit;color:#2a2230;display:flex;flex-direction:column;align-items:center;' +
    'justify-content:center;gap:0;padding:0;box-shadow:0 3px 8px rgba(24,20,14,0.4);';
  const btnName = document.createElement('span');
  btnName.textContent = 'ロボ帳';
  btnName.style.cssText = 'font-size:13px;font-weight:800;text-shadow:0 1px 0 #fff8;';
  const btnNum = document.createElement('span');
  btnNum.style.cssText = 'font-size:14px;font-weight:800;text-shadow:0 1px 0 #fff8;';
  const btnKey = document.createElement('span');
  btnKey.textContent = 'B';
  btnKey.style.cssText = 'font-size:10px;font-weight:700;color:#7a5a10;';
  btn.append(btnName, btnNum, btnKey);
  body.appendChild(btn);

  // --- 板 (はば 1040・高さ 600・紙 #dcc894・ふち 4px #2a2230)。幕は #5f8ea6 の 38%。 ---
  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:100;background:rgba(95,142,166,0.38);' +
    'display:none;align-items:center;justify-content:center;';
  const board = document.createElement('div');
  board.style.cssText =
    'width:' + BOARD_W + 'px;height:' + BOARD_H + 'px;box-sizing:border-box;background:#dcc894;' +
    'border:4px solid #2a2230;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:14px;' +
    'font-family:"Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP",sans-serif;';
  const head = document.createElement('div');
  head.style.cssText =
    'flex:none;height:56px;box-sizing:border-box;background:#ff8a1f;border-radius:8px;padding:0 16px;' +
    'display:flex;align-items:center;justify-content:space-between;';
  const headTitle = document.createElement('span');
  headTitle.style.cssText = 'font-size:26px;font-weight:800;color:#fff;text-shadow:0 1px 0 #0003;';
  const headHint = document.createElement('span');
  headHint.textContent = 'B か Esc でとじる';
  headHint.style.cssText = 'font-size:16px;font-weight:700;color:#fff;text-shadow:0 1px 0 #0003;';
  head.append(headTitle, headHint);

  // 本の中 (左右のページ) と、まん中のたての折り目 (2px #b9a676)。
  const pages = document.createElement('div');
  pages.style.cssText = 'flex:1;min-height:0;position:relative;display:flex;';
  const fold = document.createElement('div');
  fold.style.cssText =
    'position:absolute;left:50%;top:0;bottom:0;width:2px;margin-left:-1px;background:#b9a676;';
  const leftPage = document.createElement('div');
  leftPage.style.cssText =
    'flex:1;min-width:0;display:grid;grid-template-columns:repeat(' + COLS + ',88px);' +
    'grid-template-rows:repeat(' + ROWS + ',96px);gap:10px;align-content:center;justify-content:center;';
  const rightPage = document.createElement('div');
  rightPage.style.cssText =
    'flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;' +
    // 097f: ひとことが折り目にくっつかないよう、左右に 24px のあき。
    'padding:0 24px;box-sizing:border-box;';
  // 095a: 選んだロボの絵 (300px)。上下に 6px ずつゆっくりゆれる (CSS の booksway)。
  //   095b: まだの物はうすい灰茶の形 + «?» を重ねる (左の札と同じ流儀)。
  const swayStyle = document.createElement('style');
  swayStyle.textContent =
    '@keyframes booksway{0%,100%{transform:translateY(-6px)}50%{transform:translateY(6px)}}';
  body.appendChild(swayStyle);
  const picWrap = document.createElement('div');
  picWrap.style.cssText = 'position:relative;width:300px;height:300px;display:none;flex:none;';
  const robImg = document.createElement('img');
  robImg.alt = '';
  robImg.style.cssText =
    'width:300px;height:300px;display:block;pointer-events:none;' +
    'animation:booksway 2.6s ease-in-out infinite;';
  const robQ = document.createElement('span');
  robQ.textContent = '?';
  robQ.style.cssText =
    'position:absolute;left:0;top:0;width:300px;height:300px;display:none;' +
    'align-items:center;justify-content:center;font-size:80px;font-weight:800;' +
    'color:#6b5a3a;text-shadow:0 2px 0 #fff8;';
  picWrap.append(robImg, robQ);
  const robName = document.createElement('div');
  robName.style.cssText =
    'font-size:34px;font-weight:800;color:#2a2230;text-align:center;' +
    'text-shadow:0 2px 0 #fff8,0 -1px 0 #fff8,1px 0 0 #fff8,-1px 0 0 #fff8;';
  // 095b: «これまでに N 体 直した» (20px・#8a4b00) と ひとこと (18px・2 行まで)。
  const robKills = document.createElement('div');
  robKills.style.cssText =
    'font-size:20px;font-weight:800;color:#8a4b00;text-align:center;' +
    'text-shadow:0 1px 0 #fff8;display:none;';
  const robText = document.createElement('div');
  robText.style.cssText =
    'font-size:18px;font-weight:700;color:#4a3b22;text-align:center;line-height:1.4;' +
    'text-shadow:0 1px 0 #fff8;display:none;' +
    'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;';
  const robNote = document.createElement('div');
  robNote.textContent = 'まだ会っていない';
  robNote.style.cssText =
    'font-size:22px;font-weight:700;color:#6b5a3a;text-align:center;text-shadow:0 1px 0 #fff8;';
  rightPage.append(picWrap, robName, robKills, robText, robNote);
  pages.append(leftPage, rightPage, fold);
  board.append(head, pages);
  overlay.appendChild(board);
  body.appendChild(overlay);

  // 画面 1280 × 720 の時はきっかり 1040 × 600。小さい画面では同じ比で縮める。
  function fitBoard() {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    board.style.transform = 'scale(' + s + ')';
  }
  window.addEventListener('resize', fitBoard);
  fitBoard();

  // --- 札 19 枚 (5 列 × 4 段。最後の 1 まは空き) ---
  let sel = 0;
  const tags = [];
  for (let i = 0; i < BOOK.length; i++) {
    const tag = document.createElement('div');
    tag.style.cssText =
      'box-sizing:border-box;width:88px;height:96px;border-radius:10px;background:#cdb67d;' +
      'border:2px solid #a8925c;display:flex;flex-direction:column;align-items:center;' +
      'justify-content:center;gap:1px;padding:3px;cursor:pointer;overflow:hidden;';
    // 095a: 絵 (64px)。096d: まだの物は背景をすかした灰茶 #8f7f58 の形 + «?» を重ねる。
    const picBox = document.createElement('div');
    picBox.style.cssText = 'position:relative;width:64px;height:64px;flex:none;display:none;';
    const pic = document.createElement('img');
    pic.alt = '';
    pic.style.cssText = 'width:64px;height:64px;display:block;pointer-events:none;';
    const q = document.createElement('span');
    q.textContent = '?';
    q.style.cssText =
      'position:absolute;left:0;top:0;width:64px;height:64px;display:none;' +
      'align-items:center;justify-content:center;font-size:26px;font-weight:800;' +
      'color:#6b5a3a;text-shadow:0 1px 0 #fff8;';
    picBox.append(pic, q);
    const label = document.createElement('span');
    label.style.cssText = 'text-align:center;line-height:1.25;';
    tag.append(picBox, label);
    tag.addEventListener('click', () => { sel = i; render(); });
    leftPage.appendChild(tag);
    tags.push({ tag, picBox, pic, q, label });
  }

  function render() {
    const save = loadSave();
    headTitle.textContent = 'ロボ帳 ' + metCount(save) + ' / ' + BOOK.length;
    for (let i = 0; i < tags.length; i++) {
      const d = detail(save, BOOK[i].id);
      const t = tags[i];
      // 096d: まだの物は sil (背景をすかして 1 色の形) で作る・見る。
      let url = peekPic(BOOK[i].id, 128, TAG_BG, !d.met);
      if (!url) url = bookPic(BOOK[i].id, 128, TAG_BG, !d.met);
      t.picBox.style.display = url ? 'block' : 'none';
      if (url) t.pic.src = url;
      t.pic.style.filter = 'none';
      if (d.met) {
        t.q.style.display = 'none';
        t.label.style.display = 'block';
        t.label.textContent = d.name;
        // 097f: 名前は 1 行 (nowrap)。長い名前は小さく (7 字 10.5px・8 字以上 11px)。
        const n = d.name.length;
        const fs = n >= 8 ? 11 : (n === 7 ? 10.5 : 13);
        t.label.style.cssText =
          'text-align:center;line-height:1.25;white-space:nowrap;font-size:' + fs + 'px;font-weight:800;color:#2a2230;' +
          'text-shadow:0 1px 0 #fff8;';
      } else {
        t.q.style.display = url ? 'flex' : 'none';
        t.label.style.display = url ? 'none' : 'block';
        t.label.textContent = url ? '' : '?';
        t.label.style.cssText =
          'text-align:center;line-height:1.25;font-size:24px;font-weight:800;color:#8d7c60;';
      }
      // 097f: ふちは 2px のまま。選んだ印は外側の outline (中はせまくなるため)。
      t.tag.style.outline = (i === sel) ? '4px solid #ff5a1f' : 'none';
    }
    const d = detail(save, BOOK[sel].id);
    if (d.met) {
      robName.textContent = d.name;
      robName.style.display = 'block';
      // 095b: «これまでに N 体 直した» と ひとこと (2 行まで)。
      robKills.textContent = 'これまでに ' + fmtNum(d.kills) + ' 体 直した';
      robKills.style.display = 'block';
      robText.textContent = d.text;
      robText.style.display = d.text ? 'block' : 'none';
      robNote.style.display = 'none';
      robQ.style.display = 'none';
      robImg.style.filter = 'none';
      // 095a: 大きい絵 (256 × 256 で作り直してよい)。 renderer が無い時は出さない。
      const url = bookPic(BOOK[sel].id, 256, RIGHT_BG, false);
      if (url) { robImg.src = url; picWrap.style.display = 'block'; }
      else picWrap.style.display = 'none';
    } else {
      // 095b: まだの物は «まだ会っていない» と «?» だけ。
      //   096d: 絵は背景をすかした灰茶 #8f7f58 の形 (sil)。filter は使わない。
      robName.style.display = 'none';
      robKills.style.display = 'none';
      robText.style.display = 'none';
      robNote.style.display = 'block';
      const url = bookPic(BOOK[sel].id, 256, RIGHT_BG, true);
      if (url) {
        robImg.src = url;
        robImg.style.filter = 'none';
        robQ.style.display = 'flex';
        picWrap.style.display = 'block';
      } else {
        robQ.style.display = 'none';
        picWrap.style.display = 'none';
      }
    }
  }

  // 095a: 板を開いた時に、札の絵を 1 コマ 1 体ずつ作り始める (一度に 19 体は作らない)。
  let pump = 0;
  function startPump() {
    if (pump || typeof requestAnimationFrame !== 'function') return;
    let i = 0;
    const step = () => {
      pump = 0;
      if (!open) return;
      if (i >= BOOK.length) return;
      const id = BOOK[i++].id;
      // 096d: まだ会っていない物は sil の絵で作る。
      const sil = !detail(loadSave(), id).met;
      if (!peekPic(id, 128, TAG_BG, sil)) bookPic(id, 128, TAG_BG, sil);
      render();
      pump = requestAnimationFrame(step);
    };
    pump = requestAnimationFrame(step);
  }

  let open = false;
  function show() { open = true; render(); overlay.style.display = 'flex'; startPump(); }
  function close() { open = false; overlay.style.display = 'none'; }
  function toggle() { if (open) close(); else show(); }

  btn.addEventListener('click', toggle);
  overlay.addEventListener('click', (ev) => { if (ev.target === overlay) close(); });

  // キー: B で開く・閉じる。Esc でとじる。左右上下で札をえらぶ。
  //   (この file は js/input.js より先に作られる為、stopImmediatePropagation が届く。)
  window.addEventListener('keydown', (ev) => {
    const k = ev.key;
    if (!open) {
      if ((k === 'b' || k === 'B') && (btnVisible() || inPlay())) {
        ev.stopImmediatePropagation();
        show();
      }
      return;
    }
    ev.stopImmediatePropagation();
    if (k === 'b' || k === 'B' || k === 'Escape') { close(); return; }
    if (k === 'ArrowLeft') sel = (sel + BOOK.length - 1) % BOOK.length;
    else if (k === 'ArrowRight') sel = (sel + 1) % BOOK.length;
    else if (k === 'ArrowUp') sel = (sel + BOOK.length + COLS - 1) % BOOK.length;
    else if (k === 'ArrowDown') sel = (sel + COLS) % BOOK.length;
    else return;
    render();
  });

  // --- 見せる所 (丸いボタンは始めの画面だけ。B は遊びの中でも開ける) ---
  function screenShown(name) {
    const el = document.getElementById('screen-' + name);
    return !!el && !el.classList.contains('hidden');
  }
  function btnVisible() { return screenShown('title'); }
  function inPlay() { return !SCREEN_IDS.some(screenShown); }
  function refresh() {
    // 095b: 遊びをやめて場所を選ぶ時 (始めの画面) に、この回の直した数を記録へ書く。
    //   終わり (勝ち・負け) は js/textframe.js の noteEnd が書く。何も無い時は何もしない。
    //   (先に bookEnd して、そのあとの loadSave で新しい数を読む。)
    if (screenShown('title')) bookEnd();
    const save = loadSave();
    btnNum.textContent = metCount(save) + ' / ' + BOOK.length;
    btn.style.display = btnVisible() ? 'flex' : 'none';
    if (open && !btnVisible() && !inPlay()) close();
  }

  // 会った物が替わった時 (js/save.js の notify) に、ボタンの字と板を更新する。
  onSaveChange(() => refresh());
  // 画面の切り替え (js/main.js の setScreen) を画面の class で見る。
  const mo = new MutationObserver(refresh);
  for (const name of SCREEN_IDS) {
    const el = document.getElementById('screen-' + name);
    if (el) mo.observe(el, { attributes: true, attributeFilter: ['class'] });
  }

  refresh();

  return { reset: close, isOpen: () => open };
}
