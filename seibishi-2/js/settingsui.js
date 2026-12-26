// 093g: 設定の板 (js/settingsui.js)。始めの画面の右上の丸いボタン «設定 O» (上から 184px・右から 20px・72px)。
//   「勲章」(top:20px) の下。あいだにはあとで「ロボ帳」が入る。キー O でも開く。
//   094b: 止めた画面 (P か Esc) では丸いボタンを出さない (止めた画面の板の中にある為)。
//   O キーでも開け、とじると止めた画面にもどる (遊びは動き出さない)。
//   押すと板 (はば 560・高さ 440・まん中・紙 #dcc894・ふち 4px #2a2230) が開く。
//   上の帯 #ff8a1f に白で «設定» と «O か Esc でとじる»。後ろの幕は #5f8ea6 の 38%。
//   中身は 5 行 («曲の大きさ» «効果音の大きさ» «画面のゆれ» «字の大きさ» «軽い表示»)。
//   094c: 板の高さは 340 → 440 (行に合わせて 100px ばした)。
//   大きさの行には右に 10 個のます (28 × 22px・入っている分 #27a35a・空き #b9a676)。
//   ますを押すとその大きさになる。一番左のますをもう 1 度押すと 0。
//   «画面のゆれ» の行には «入» «切» の 2 つのボタン (選んでいる方が #27a35a に白い字)。
//   094c: «字の大きさ» (ふつう / 大きい) と «軽い表示» (入 / 切) も同じ形のボタン。
//   字の大きさは js/fontsize.js (CSS の変数 --txt-scale)、軽い表示は js/lightmode.js
//   (js/view.js の影と setPixelRatio・土けむりと紙ふぶきの半分) へ効かせる。
//   094c: 動きが重い時の小さな案内は js/perfhint.js が自分で回す (ここから作る)。
//   上下のキーで行をえらび、左右のキーで 1 つずつ動かす (ゆれの行は «入» «切» を切り替える)。
//   選んでいる行の左に小さなだいだい色の三角。
//   動かしたらすぐ js/audio.js の setMusicVol / setSfxVol (0〜10。7 が今と同じ) に効かせて、
//   短い «ぴっ» (音 'pi') を 1 つ鳴らす。値は js/save.js の set { music, sfx, shake, big, light } に覚える
//   (始める時に読んで効かせる。前の記録は消えない)。ゆれの切り替えは js/shake.js を通じて
//   js/view/camera.js のゆれの大きさに効かせる。遊びの計算 (js/sim/) は変えない。
import { loadSave, setVol, setShake as saveShake, setOpt } from './save.js';
import { setShake } from './shake.js';
import { setBig } from './fontsize.js';       // 094c: 字の大きさ (CSS の変数 1 つ)
import { setLight } from './lightmode.js';   // 094c: 軽い表示 (影・pixelRatio・粒の半分)
import { createPerfHint } from './perfhint.js';   // 094c: 動きが重い時の小さな案内

const SCREEN_IDS = ['title', 'choice', 'win', 'lose', 'paused'];
const BOARD_W = 560, BOARD_H = 440;   // 094c: 5 行に合わせて 340 → 440 (100px)
const ROWS = [['music', '曲の大きさ'], ['sfx', '効果音の大きさ'], ['shake', '画面のゆれ'],
  ['big', '字の大きさ'], ['light', '軽い表示']];
// 094c: 2 つのボタンがある行 (左から [字, 値])。上下のキーの左右もここを見る。
const TOGGLES = {
  shake: [['入', true], ['切', false]],
  big: [['ふつう', false], ['大きい', true]],
  light: [['入', true], ['切', false]],
};
const SLOTS = 10;                     // ますの数 (0〜10。10 個のますで 1〜10・左端でもう 1 度で 0)

// createSettingsUi(body, audio) → { reset(), isOpen() }。DOM だけ。毎コマの仕事はない。
export function createSettingsUi(body, audio) {
  if (typeof document === 'undefined' || !body) return { reset() {}, isOpen: () => false };

  // --- 右上の丸いボタン (72px)。「勲章」の下 (上から 184px)。 ---
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.style.cssText =
    'position:fixed;right:20px;top:184px;z-index:60;width:72px;height:72px;border-radius:50%;' +
    'border:4px solid #2a2230;background:linear-gradient(#ffe08a,#ffc21a);cursor:pointer;' +
    'font-family:inherit;color:#2a2230;display:flex;flex-direction:column;align-items:center;' +
    'justify-content:center;gap:0;padding:0;box-shadow:0 3px 8px rgba(24,20,14,0.4);';
  const btnName = document.createElement('span');
  btnName.textContent = '設定';
  btnName.style.cssText = 'font-size:13px;font-weight:800;text-shadow:0 1px 0 #fff8;';
  const btnKey = document.createElement('span');
  btnKey.textContent = 'O';
  btnKey.style.cssText = 'font-size:10px;font-weight:700;color:#7a5a10;';
  btn.append(btnName, btnKey);
  body.appendChild(btn);

  // --- 板 (はば 560・高さ 440・まん中)。幕は #5f8ea6 の 38%。 ---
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
  headTitle.textContent = '設定';
  headTitle.style.cssText = 'font-size:26px;font-weight:800;color:#fff;';
  const headHint = document.createElement('span');
  headHint.textContent = 'O か Esc でとじる';
  headHint.style.cssText = 'font-size:16px;font-weight:700;color:#fff;';
  head.append(headTitle, headHint);
  const rowsBox = document.createElement('div');
  rowsBox.style.cssText =
    'flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:26px;padding:0 6px;';
  board.append(head, rowsBox);
  overlay.appendChild(board);
  body.appendChild(overlay);

  // 画面 1280 × 720 の時はきっかり 560 × 440。小さい画面では同じ比で縮める。
  function fitBoard() {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    board.style.transform = 'scale(' + s + ')';
  }
  window.addEventListener('resize', fitBoard);
  fitBoard();

  // --- 5 行 (三角・名前・ます 10 個。ゆれ・字の大きさ・軽い表示の行は 2 つのボタン) ---
  const rowEls = [];
  for (const [kind, label] of ROWS) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:10px;';
    const tri = document.createElement('span');
    tri.textContent = '\u25B6';   // ▶ (選んでいる行の左の小さなだいだい色の三角)
    tri.style.cssText = 'flex:none;width:18px;font-size:15px;color:#ff8a1f;text-align:center;';
    const name = document.createElement('span');
    name.textContent = label;
    name.style.cssText =
      'flex:none;width:140px;font-size:20px;font-weight:800;color:#2a2230;text-shadow:0 1px 0 #fff8;';
    row.append(tri, name);
    let slotEls = null, btnEls = null;
    if (TOGGLES[kind]) {
      // 093h → 094c: «入» «切» などの 2 つのボタン。選んでいる方が #27a35a に白い字。
      const box = document.createElement('div');
      box.style.cssText = 'flex:1;display:flex;gap:10px;justify-content:flex-end;';
      btnEls = [];
      for (const [txt, val] of TOGGLES[kind]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = txt;
        b.style.cssText =
          'width:76px;height:40px;border-radius:8px;border:3px solid #2a2230;cursor:pointer;' +
          'font-family:inherit;font-size:20px;font-weight:800;padding:0;';
        b.addEventListener('click', () => setVal(kind, val));
        box.appendChild(b);
        btnEls.push(b);
      }
      row.append(box);
    } else {
      const slots = document.createElement('div');
      slots.style.cssText = 'flex:1;display:flex;gap:6px;justify-content:flex-end;';
      slotEls = [];
      for (let i = 0; i < SLOTS; i++) {
        const s = document.createElement('div');
        s.style.cssText = 'width:28px;height:22px;border-radius:4px;cursor:pointer;';
        s.addEventListener('click', () => pickSlot(kind, i));
        slots.appendChild(s);
        slotEls.push(s);
      }
      row.append(slots);
    }
    rowsBox.appendChild(row);
    rowEls.push({ kind, tri, slotEls, btnEls });
  }

  // --- 覚えた大きさと、始める時に audio へ効かせる ---
  let open = false;
  let row = 0;
  const vals = { music: 7, sfx: 7, shake: true, big: false, light: false };
  const d0 = loadSave();
  vals.music = d0.set.music;
  vals.sfx = d0.set.sfx;
  vals.shake = d0.set.shake;
  vals.big = d0.set.big;         // 094c
  vals.light = d0.set.light;     // 094c
  setShake(vals.shake);   // 093h: 覚えたゆれをカメラへ (始める時にも効かせる)
  setBig(vals.big);       // 094c: 覚えた字の大きさを CSS の変数へ
  setLight(vals.light);   // 094c: 覚えた軽い表示を js/view.js へ (view が受け取る)
  if (audio) {
    audio.setMusicVol(vals.music);
    audio.setSfxVol(vals.sfx);
  }

  function clampV(v) { return Math.min(SLOTS, Math.max(0, Math.round(v))); }

  function render() {
    for (const r of rowEls) {
      r.tri.style.visibility = (ROWS[row][0] === r.kind) ? 'visible' : 'hidden';
      const opts = TOGGLES[r.kind];
      if (opts) {
        // 094c: 2 つのボタン。選んでいる方が #27a35a に白い字。
        for (let i = 0; i < 2; i++) {
          const on = vals[r.kind] === opts[i][1];
          r.btnEls[i].style.background = on ? '#27a35a' : '#b9a676';
          r.btnEls[i].style.color = on ? '#fff' : '#2a2230';
        }
        continue;
      }
      const v = vals[r.kind];
      for (let i = 0; i < SLOTS; i++) {
        r.slotEls[i].style.background = i < v ? '#27a35a' : '#b9a676';
      }
    }
  }

  // --- 動かす (すぐ audio へ効かせて、短い «ぴっ»。js/save.js に覚える) ---
  function setVal(kind, v) {
    const opts = TOGGLES[kind];
    if (opts) {
      // 094c: 2 つのボタンの行 (ゆれ・字の大きさ・軽い表示)。効かせて js/save.js へ。
      v = !!v;
      if (v === vals[kind]) return;
      vals[kind] = v;
      if (kind === 'shake') { saveShake(v); setShake(v); }
      else if (kind === 'big') { setOpt('big', v); setBig(v); }
      else { setOpt('light', v); setLight(v); }
      if (audio) audio.play('pi');
      render();
      return;
    }
    v = clampV(v);
    if (v === vals[kind]) return;
    vals[kind] = v;
    setVol(kind, v);
    if (audio) {
      if (kind === 'music') audio.setMusicVol(v); else audio.setSfxVol(v);
      audio.play('pi');
    }
    render();
  }
  function pickSlot(kind, i) {
    // 一番左のます (1) を、もう 1 度押すと 0。
    setVal(kind, (i === 0 && vals[kind] === 1) ? 0 : i + 1);
  }

  // --- 見せる所 (丸いボタンは始めの画面と止めた画面。O は遊びの中でも開ける) ---
  function screenShown(name) {
    const el = document.getElementById('screen-' + name);
    return !!el && !el.classList.contains('hidden');
  }
  // 094b: 丸いボタンは始めの画面だけに出す。止めた画面では出さない (板の中にある為)。
  function btnVisible() { return screenShown('title'); }
  function inPlay() { return !SCREEN_IDS.some(screenShown); }
  function refresh() {
    btn.style.display = btnVisible() ? 'flex' : 'none';
    btn.style.top = '184px';
    // 094b: 止めた画面で板を開いていても、そのまま開いたままにする。
    if (open && !btnVisible() && !inPlay() && !screenShown('paused')) close();
  }

  function show() { open = true; render(); overlay.style.display = 'flex'; }
  function close() { open = false; overlay.style.display = 'none'; }
  function toggle() { if (open) close(); else show(); }

  btn.addEventListener('click', toggle);
  overlay.addEventListener('click', (ev) => { if (ev.target === overlay) close(); });

  // キー: O で開く・閉じる。Esc でとじる。上下で行・左右で 1 つずつ。
  //   (この file は js/input.js より先に作られる為、stopImmediatePropagation が届く。)
  window.addEventListener('keydown', (ev) => {
    const k = ev.key;
    if (!open) {
      // 094b: 止めた画面 (paused) でも O で開ける。
      if ((k === 'o' || k === 'O') && (btnVisible() || inPlay() || screenShown('paused'))) {
        ev.stopImmediatePropagation();
        show();
      }
      return;
    }
    ev.stopImmediatePropagation();
    if (k === 'o' || k === 'O' || k === 'Escape') { close(); return; }
    const kind = ROWS[row][0];
    if (k === 'ArrowUp') { row = (row + ROWS.length - 1) % ROWS.length; render(); }
    else if (k === 'ArrowDown') { row = (row + 1) % ROWS.length; render(); }
    else if (TOGGLES[kind]) {
      // 094c: 2 つのボタンの行は 左 = 1 つ目・右 = 2 つ目 (ゆれは 左 = 入・右 = 切)。
      const opts = TOGGLES[kind];
      if (k === 'ArrowLeft') setVal(kind, opts[0][1]);
      else if (k === 'ArrowRight') setVal(kind, opts[1][1]);
    }
    else if (k === 'ArrowLeft') setVal(kind, vals[kind] - 1);
    else if (k === 'ArrowRight') setVal(kind, vals[kind] + 1);
  });

  // 画面の切り替え (js/main.js の setScreen) を画面の class で見る。
  const mo = new MutationObserver(refresh);
  for (const name of SCREEN_IDS) {
    const el = document.getElementById('screen-' + name);
    if (el) mo.observe(el, { attributes: true, attributeFilter: ['class'] });
  }

  // 094c: 動きが重い時の小さな案内 (40 コマより少ない時が 5 秒続いたら 1 回だけ 4 秒)。
  //   遊びの間だけ数える (inPlay)。設定は自分では切りかえない。
  createPerfHint(body, inPlay);

  refresh();

  return { reset: close, isOpen: () => open };
}
