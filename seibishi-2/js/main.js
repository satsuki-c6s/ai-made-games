// 開始・入力・コマ送りのループ・画面の切り替え。計算は sim.js、描きは view.js。
// 051i: 音の所は js/soundframe.js、字と札の所は js/textframe.js に引っ越した (動きは変えない)。
import { createSim, DT, TOOL_NAMES } from './sim.js';
import { createView } from './view.js';
import { createAudio } from './audio.js';
import { renderCards } from './cards.js';
import { renderEndStats, slamStamp } from './screens.js';
import { applyWinText, applyLoseText } from './endtext.js';   // 045a: 終わり画面の字を場所に合わせる
import { createMusic } from './music.js';
import { createPortAmbient } from './portamb.js';   // 045: 港のまわりの音 (波とかもめ)
import { createTitleSim } from './titlescene.js';
import { createStagePick } from './stagepick.js';   // 035a: 始めの画面の場所の札
import { createInput } from './input.js';           // 入力 (キー・クリック・指) は input.js に分けた
import { createSoundFrame } from './soundframe.js'; // 051i: frame() の音の所
import { createTextFrame } from './textframe.js';   // 051i: frame() の字と札の所

// URL: ?seed=7 / ?t=240&tools=neji3,spana2 / &hp=1 / ?stage=yard
function readParams() {
  const q = new URLSearchParams(location.search);
  const seed = parseInt(q.get('seed') || '1', 10) || 1;
  const time = Math.max(0, parseFloat(q.get('t') || '0') || 0);
  const hp = q.get('hp') != null ? Math.max(1, parseInt(q.get('hp'), 10) || 1) : null;
  const stage = q.get('stage') || 'yard';   // 場所 (005)。知らない名前は getStage が yard にする。
  const tools = {};
  if (q.get('tools')) {
    for (const part of q.get('tools').split(',')) {
      const m = /^([a-z]+)(\d)$/.exec(part.trim());
      if (m && TOOL_NAMES.includes(m[1])) tools[m[1]] = parseInt(m[2], 10);
    }
  }
  return { seed, time, hp, tools, stage };
}

const params = readParams();
const canvas = document.getElementById('game');
const view = createView(canvas);
const audio = createAudio();
// 曲 (018): unlock の後に作る (AudioContext は最初のキーかクリックの後にできる)。
// 045: 港のまわりの音 (js/portamb.js) も一緒に作る。M キーで一緒に止まる。
let music = null;
let portAmb = null;
function ensureMusic() {
  if (music) return;
  const c = audio.getContext();
  if (c) {
    music = createMusic(c, audio.getMusicOut());   // 093f: 曲の取り口 (効果音と別)
    portAmb = createPortAmbient(c, audio.getOut());
  }
}
let freezeT = 0;              // 止まりの残り秒 (この間 S.step を進めない。絵は描き続ける)

let screen = 'title';       // 'title' | 'play' | 'choice' | 'win' | 'lose' | 'paused'
let sim = null;
let choiceAt = 0;           // 3 択が出てから 0.3 秒は受けない
let acc = 0;

const $ = (id) => document.getElementById(id);
const screens = { title: $('screen-title'), choice: $('screen-choice'), win: $('screen-win'), lose: $('screen-lose'), paused: $('screen-paused') };
const hud = $('hud');

function setScreen(name) {
  screen = name;
  // 始めの画面だけカメラの姿勢を別にする (A15)。遊びのカメラは RULES 1 のとおり。
  view.setCamMode(name === 'title' ? 'title' : 'play');
  for (const k of Object.keys(screens)) screens[k].classList.toggle('hidden', k !== name);
  hud.classList.toggle('hidden', !(name === 'play' || name === 'choice' || name === 'paused'));
  if (name === 'choice') showCards();
  // 終わり (勝ち・負け): 点・倒した数・時間・工具ごとの倒した数を数え上げで (A12)。
  // 045a: 見出しと言葉は場所ごとの表 (js/endtext.js) から選ぶ。計算は変えない。
  if (name === 'lose') {
    applyLoseText(sim ? sim.stage : stagePick.id, loseLine());
    renderEndStats($('lose-stats'), sim);
    slamStamp($('lose-stamp'));
  }
  if (name === 'win') { applyWinText(sim ? sim.stage : stagePick.id); renderEndStats($('win-stats'), sim, { bonus: true }); slamStamp($('win-stamp')); }
}

// 始めの画面の後ろ (021): 主人公が円の上を走って大群に追われる場面。
// js/titlescene.js が S を 1 つ作り、毎コマ場所だけ書き換える (計算はしない)。
// getState() の sim は RULES 11 どおり null のまま。
const titleScene = createTitleSim();
// 035a: 始めの画面の場所の札 (js/stagepick.js)。選ぶと「ピッ」と鳴り、
// 後ろの場面 (titlescene.js) もその場所の景色になる。選んだ場所は覚える。
const stagePick = createStagePick($('stage-row'), $('stage-caption'), {
  onPick: () => audio.play('pi'),
  onChange: (id) => titleScene.setStage(id),
});
// 051i: 音の所 (音の目印・箱の「ぴゅー」・バクの音・行進の笛・曲・港の音・群れの足音)。
const soundFrame = createSoundFrame({ audio, getMusic: () => music, getPortAmb: () => portAmb, stagePick });
// 051i: 字と札の所 (まん中の大きな字・HUD・効いている札・港の字・連鎖の字・案内・名前の帯)。
const textFrame = createTextFrame({ audio, view, body: document.body });
// 入力 (キー・クリック・指の操作と音の切り替え) は js/input.js (1 file 400 行の決まり)。
const input = createInput({
  audio, ensureMusic, getScreen: () => screen, setScreen, startGame, pick,
  stagePick, canvas, getMusic: () => music, getPortAmb: () => portAmb,
});
input.updateSound();
// A05 2 周目: 始めの画面で開いても camera が 'play' のままだった (setScreen を
// 一度も呼ばなかった為)。始めの画面の姿勢 (A15) をその場で立てる。
setScreen('title');

function loseLine() {
  const lines = [
    'ねじに踏まれて、あっけなく転んだ。',
    'ロボットに床磨きを頼まれた。',
    '工具の箱が、いちばん最初にやられた。',
  ];
  return lines[(sim ? sim.kills : 0) % lines.length];
}

function startGame(fresh) {
  // もう一度は、すぐ 0:00 から始まる (RULES 8)。URL の ?t= は最初の开始にだけ使う。
  // 035a: 場所は札で選んでいる物 (「もう一度」も同じ場所)。
  sim = createSim(params.seed, { time: fresh ? 0 : params.time, tools: params.tools, hp: params.hp, stage: stagePick.id });
  acc = 0;
  soundFrame.reset();   // 051i: 箱・バク・行進の笛の覚えをリセット
  textFrame.reset();    // 051i: まん中の大きな字・名前の帯・始めの案内をリセット
  setScreen('play');
}

let pickLock = false;        // 020: 選んだ札の光っている間 (0.15 秒) は受け付けない。
function showCards() {
  renderCards($('cards'), sim);
  input.resetSelection();
  choiceAt = performance.now();
}

function pick(i) {
  if (screen !== 'choice' || !sim || !sim.choices) return;
  if (performance.now() - choiceAt < 300) return;   // 0.3 秒は受けない
  // 020: 選んだ札を 1.08 倍で白く光らせてから (0.15 秒) 消して進む。
  if (pickLock) return;
  pickLock = true;
  const tag = $('cards').children[i];
  if (tag) tag.classList.add('picked');
  setTimeout(() => {
    pickLock = false;
    sim.choose(i);
    if (sim.phase === 'play') setScreen('play');
  }, 150);
}

// ループ: sim を 1/60 秒刻みで進めて (1 コマで 5 刻みまで)、描くだけ。
let prev = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.1, (now - prev) / 1000);
  prev = now;

  // まとめて倒し (017): 遊びの計算は変えない。始まったコマに freeze と shake をもらう。
  if (screen === 'play' && sim && sim.phase === 'play') {
    const res = textFrame.combo.update(sim, dtReal);
    if (res.freeze > 0) freezeT = res.freeze;
    if (res.shake > 0) view.kick(0.28);
  } else {
    textFrame.combo.reset();
    freezeT = 0;
  }

  if (screen === 'play' && sim && sim.phase === 'play') {
    if (freezeT > 0) {
      freezeT = Math.max(0, freezeT - dtReal);   // 止まり: 計算は進めない
    } else {
      acc += dtReal;
      let steps = 0;
      const [dx, dz] = input.inputDir();
      while (acc >= DT && steps < 5) {
        sim.step(dx, dz);
        acc -= DT;
        steps++;
        if (sim.phase !== 'play') break;
      }
    }
    if (sim.phase === 'choice') setScreen('choice');
    else if (sim.phase === 'lose') setScreen('lose');
    else if (sim.phase === 'win') setScreen('win');
  }

  // 051i: 音の所全部 (音の目印・箱・バク・行進の笛・曲・港のまわりの音・群れの足音)。
  soundFrame.update(sim, screen, now, dtReal);

  if (screen === 'title') {
    // 始めの画面 (021): 主人公と大群の場所だけ書き換えて描く (音は鳴らさない)。
    titleScene.update(now / 1000);
    view.sync(titleScene.S, now / 1000);
  } else if (sim) {
    view.sync(sim, now / 1000);
    // 051i: 字と札の所全部 (大きな字・HUD・効いている札・港の字・連鎖の字・案内・帯)。
    textFrame.update(sim, screen, dtReal);
  }
  view.render();
}
requestAnimationFrame(frame);

// RULES 11: window.__game = { renderer, scene, camera, getState }。
window.__game = {
  renderer: view.renderer,
  scene: view.scene,
  camera: view.camera,
  getState: () => ({ screen, sim }),
};