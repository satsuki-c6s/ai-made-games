// 金のゴツの画面の外の印 (084a → 084b): 金色の三角の矢印と、小さなゴツの顔。
// 084b: 印の大きさは今の 1.6 倍 (札の中心を中心に scale する)。
// 金のゴツ (e.gold) が画面の外にいる時、画面のふちに出す (js/view/edgemark.js の
// edgePlace が場所を決める。丸い箱の印ではなく、三角 + 顔の札)。
// js/textframe.js が毎コマ update(sim, toScreen) を呼ぶ。遊びの計算 (js/sim/) は変えない。
// DOM の無い環境 (node の test) では何もしない (view-smoke の流儀と同じ)。
import { edgePlace } from './view/edgemark.js';
import { isBoss } from './sim/kinds/roles.js';   // 大物の体力の棒が出ているか

const D2 = Math.PI / 180;
const SIZE = 56;    // 印のはば (px。1280×720 の時の値と同じ割合で使う)
const SCALE = 1.6;  // 084b: 1.6 倍の大きさ (札の中心を中心に広げる)

export function createKinMark(root) {
  if (root == null || typeof root.appendChild !== 'function') {
    return { update() {}, reset() {} };
  }
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:0;top:0;width:' + SIZE + 'px;height:' + SIZE + 'px;' +
    'display:none;pointer-events:none;z-index:40;';
  // 小さなゴツの顔 (金の丸い箱 + 白い目 2 つ + 冠の山 3 つ)。
  const face = document.createElement('div');
  face.style.cssText = 'position:absolute;left:8px;top:14px;width:40px;height:34px;' +
    'border-radius:9px;background:#ffc21a;border:3px solid #2a2230;box-sizing:border-box;' +
    'box-shadow:0 2px 6px rgba(0,0,0,.3);';
  for (const ex of [9, 23]) {
    const eye = document.createElement('div');
    eye.style.cssText = 'position:absolute;top:9px;width:8px;height:9px;border-radius:50%;' +
      'background:#fff;border:2px solid #2a2230;box-sizing:border-box;left:' + ex + 'px;';
    face.appendChild(eye);
  }
  for (let i = 0; i < 3; i++) {
    const spike = document.createElement('div');
    spike.style.cssText = 'position:absolute;top:-9px;left:' + (8 + i * 11) + 'px;' +
      'width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;' +
      'border-bottom:9px solid #fff0a8;filter:drop-shadow(0 -1px 0 #2a2230);';
    face.appendChild(spike);
  }
  // 金色の三角の矢印 (方角は edgePlace の ang)。
  const tri = document.createElement('div');
  tri.style.cssText = 'position:absolute;left:50%;top:50%;width:0;height:0;margin:-9px 0 0 -11px;' +
    'border-left:11px solid transparent;border-right:11px solid transparent;' +
    'border-bottom:18px solid #ffc21a;filter:drop-shadow(0 0 1px #2a2230) ' +
    'drop-shadow(0 0 1px #2a2230);';
  el.appendChild(face);
  el.appendChild(tri);
  root.appendChild(el);
  return {
    el, tri,
    update(sim, toScreen) { syncKinMark(el, tri, sim, toScreen); },
    reset() { el.style.display = 'none'; },
  };
}

function syncKinMark(el, tri, sim, toScreen) {
  if (sim == null || toScreen == null) { el.style.display = 'none'; return; }
  // 金のゴツを探す。
  let e = null;
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) if (es[i].gold) { e = es[i]; break; }
  if (e == null || e.st === 'bye') { el.style.display = 'none'; return; }
  const sp = toScreen(e.x, 2.2 * e.r, e.z);
  const W = window.innerWidth, H = window.innerHeight;
  if (sp.ok && sp.x >= 0 && sp.x <= W && sp.y >= 0 && sp.y <= H) {
    el.style.display = 'none';   // 画面の中は印なし
    return;
  }
  let tx = sp.x, ty = sp.y;
  if (!sp.ok) { tx = W - sp.x; ty = H - sp.y; }   // カメラの後ろの時は向きを戻す
  // 大物の体力の棒が出ているか (棒の間の印は上 176 まで)。
  let bossOn = false;
  for (let i = 0; i < es.length; i++) {
    if (isBoss(es[i].kind)) { bossOn = true; break; }
  }
  const p = edgePlace(tx, ty, SIZE, SIZE, W, H, bossOn);
  el.style.display = 'block';
  el.style.transform = 'translate(' + (p.x - SIZE / 2) + 'px,' + (p.y - SIZE / 2) +
    'px) scale(' + SCALE + ')';
  tri.style.transform = 'rotate(' + (p.ang / D2 + 90) + 'deg) translateY(-34px)';
}
