// 迷子のロボの字と札 (088):
//   まん中の大きな字 «ただいま! +1000» — おうちの印に着いた時 (ev.perfect) 1 回だけ。
//     js/bigtext.js の showBig('maigo', …) を通す (強さの表は bigtext.js)。
//   画面の外の印 2 つ — ロボ (迷子の顔) と おうちの印 (家)。js/view/edgemark.js の
//     edgePlace が場所を決める (js/kinmark.js と同じ流儀)。
// js/textframe.js が毎コマ update(sim) / update(sim, toScreen) を呼ぶ。
// 遊びの計算 (js/sim/) は変えない。DOM の無い環境では何もしない。
import { bigOutline } from './bigtext.js';
import { edgePlace } from './view/edgemark.js';
import { isBoss } from './sim/kinds/roles.js';

const D2 = Math.PI / 180;
const TEXT = 'ただいま! +1000';
const DUR = 1.6;   // 大きな字の秒数
const SIZE = 56;   // 印のはば (px。1280×720 の時の値)

export function createMaigoText({ big }) {
  let done = false;   // 今の出来事では既に出したか

  function update(sim) {
    const ev = sim.event;
    if (ev == null || ev.id !== 'maigo') { done = false; return; }
    if (done || !ev.perfect) return;
    done = true;
    big.showBig('maigo', TEXT, DUR, {
      top: '26%',
      fontSize: '46px',
      color: '#2ea8d8',
      textShadow: bigOutline(8, 3, '#0d4a66'),
      pop: { dur: 0.15, scale: 0.25 },
      fade: 0.3,
    });
  }

  function reset() { done = false; }

  return { update, reset };
}

// 札 1 つ (丸い箱 + 三角の矢印)。face は中身の飾りを作る関数。
function mkMark(root, face) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:0;top:0;width:' + SIZE + 'px;height:' + SIZE + 'px;' +
    'display:none;pointer-events:none;z-index:40;';
  face(el);
  const tri = document.createElement('div');
  tri.style.cssText = 'position:absolute;left:50%;top:50%;width:0;height:0;margin:-9px 0 0 -11px;' +
    'border-left:11px solid transparent;border-right:11px solid transparent;' +
    'border-bottom:18px solid #6fd0f0;filter:drop-shadow(0 0 1px #2a2230) ' +
    'drop-shadow(0 0 1px #2a2230);';
  el.appendChild(tri);
  root.appendChild(el);
  return { el, tri };
}

// 迷子の顔: 水色の丸い箱 + 大きな白い目 2 つ + 黄色い帽子のふち。
function lostFace(el) {
  const f = document.createElement('div');
  f.style.cssText = 'position:absolute;left:8px;top:16px;width:40px;height:34px;' +
    'border-radius:12px;background:#6fd0f0;border:3px solid #2a2230;box-sizing:border-box;' +
    'box-shadow:0 2px 6px rgba(0,0,0,.3);';
  for (const ex of [7, 21]) {
    const eye = document.createElement('div');
    eye.style.cssText = 'position:absolute;top:8px;width:11px;height:12px;border-radius:50%;' +
      'background:#fff;border:2px solid #2a2230;box-sizing:border-box;left:' + ex + 'px;';
    f.appendChild(eye);
  }
  const hat = document.createElement('div');
  hat.style.cssText = 'position:absolute;top:-8px;left:4px;width:26px;height:10px;' +
    'border-radius:6px 6px 0 0;background:#ffd02e;border:2px solid #2a2230;' +
    'box-sizing:border-box;';
  f.appendChild(hat);
  el.appendChild(f);
}

// おうちの印: クリームの箱 + 赤い屋根の山 + 黄色い窓。
function homeFace(el) {
  const f = document.createElement('div');
  f.style.cssText = 'position:absolute;left:10px;top:18px;width:36px;height:32px;' +
    'background:#fff3d0;border:3px solid #2a2230;box-sizing:border-box;' +
    'box-shadow:0 2px 6px rgba(0,0,0,.3);';
  const roof = document.createElement('div');
  roof.style.cssText = 'position:absolute;top:-16px;left:-6px;width:0;height:0;' +
    'border-left:21px solid transparent;border-right:21px solid transparent;' +
    'border-bottom:14px solid #e8453c;filter:drop-shadow(0 -2px 0 #2a2230);';
  f.appendChild(roof);
  const win = document.createElement('div');
  win.style.cssText = 'position:absolute;top:8px;left:10px;width:10px;height:10px;' +
    'background:#ffd02e;border:2px solid #2a2230;box-sizing:border-box;';
  f.appendChild(win);
  el.appendChild(f);
}

export function createMaigoMark(root) {
  if (root == null || typeof root.appendChild !== 'function') {
    return { update() {}, reset() {} };
  }
  const robot = mkMark(root, lostFace);
  const home = mkMark(root, homeFace);
  return {
    update(sim, toScreen) { syncMaigoMark(robot, home, sim, toScreen); },
    reset() { robot.el.style.display = 'none'; home.el.style.display = 'none'; },
  };
}

function place(mark, toScreen, x, y, z, W, H, bossOn) {
  const sp = toScreen(x, y, z);
  if (sp.ok && sp.x >= 0 && sp.x <= W && sp.y >= 0 && sp.y <= H) {
    mark.el.style.display = 'none';   // 画面の中は印なし
    return;
  }
  let tx = sp.x, ty = sp.y;
  if (!sp.ok) { tx = W - sp.x; ty = H - sp.y; }   // カメラの後ろの時は向きを戻す
  const p = edgePlace(tx, ty, SIZE, SIZE, W, H, bossOn);
  mark.el.style.display = 'block';
  mark.el.style.transform = 'translate(' + (p.x - SIZE / 2) + 'px,' + (p.y - SIZE / 2) + 'px)';
  mark.tri.style.transform = 'rotate(' + (p.ang / D2 + 90) + 'deg) translateY(-34px)';
}

function syncMaigoMark(robot, home, sim, toScreen) {
  if (sim == null || toScreen == null) {
    robot.el.style.display = 'none';
    home.el.style.display = 'none';
    return;
  }
  const m = sim.maigo;
  const ev = sim.event;
  if (m == null || ev == null || ev.id !== 'maigo') {
    robot.el.style.display = 'none';
    home.el.style.display = 'none';
    return;
  }
  const W = window.innerWidth, H = window.innerHeight;
  // 大物の体力の棒が出ているか (棒の間の印は上 176 まで)。
  let bossOn = false;
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) if (isBoss(es[i].kind)) { bossOn = true; break; }
  // ロボの印 (home の時は出さない。はねている所なので)。
  if (m.st === 'home') robot.el.style.display = 'none';
  else place(robot, toScreen, m.x, 0.9, m.z, W, H, bossOn);
  // おうちの印の札。
  place(home, toScreen, m.hx, 1.2, m.hz, W, H, bossOn);
}
