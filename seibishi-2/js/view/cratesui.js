// アイテムの箱の DOM 部分 (037): 取りの字 (S.itemTake) と 画面の外の丸い印。
// js/view/crates.js (3D の絵) から分けた物。毎コマ新しい物を作らない。
// 画面の外の印の場所決め (037a) は js/view/edgemark.js の edgePlace がやる。
// node の点検では root が無いので何も作らない (view-smoke の document 点検と同じ流儀)。
import { edgePlace } from './edgemark.js';
import { isBoss } from '../sim/kinds/roles.js';   // 051b: 大物の体力の棒が出ているか
import { itemIcon, ITEM_COLORS } from '../itemicon.js';   // 051d: 中身の札の絵と丸の色
const FONT = '"Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif';
const EDGE = '-2px -2px 0 #2a2230, 2px -2px 0 #2a2230, -2px 2px 0 #2a2230, 2px 2px 0 #2a2230';
const D2 = Math.PI / 180;

// root (document.body) に 取りの字の箱 と 丸い印 4 つ を作る。
// root が無い時は null を返す (node の点検)。
export function buildCratesUi(root) {
  if (root == null || typeof root.appendChild !== 'function') return null;
  const box = document.createElement('div');
  // 051j: 上から 69% (y = 497 @1280×720。主人公のすぐ下。連鎖の字と 3 択の札と重ならない)。
  box.style.cssText = 'position:fixed;left:50%;top:69%;transform:translate(-50%,-50%);' +
    'text-align:center;pointer-events:none;display:none;z-index:40;font-family:' + FONT + ';';
  const name = document.createElement('div');
  name.style.cssText = 'font-size:38px;font-weight:700;color:#fff;letter-spacing:2px;' +
    'text-shadow:' + EDGE + ', 0 0 12px rgba(42,34,48,.55);';
  const note = document.createElement('div');
  note.style.cssText = 'font-size:22px;color:#fff;margin-top:6px;text-shadow:' + EDGE + ';';
  box.appendChild(name);
  box.appendChild(note);
  root.appendChild(box);
  const marks = [];
  for (let i = 0; i < 4; i++) {
    const mk = document.createElement('div');
    mk.style.cssText = 'position:fixed;left:0;top:0;width:44px;height:44px;border-radius:50%;' +
      'background:#27c46b;border:3px solid #fff;box-sizing:border-box;' +
      'box-shadow:0 0 0 2px rgba(42,34,48,.55), 0 2px 6px rgba(0,0,0,.3);' +
      'display:none;pointer-events:none;';
    const ic = document.createElement('div');
    ic.style.cssText = 'position:absolute;left:50%;top:50%;width:26px;height:26px;' +
      'margin:-13px 0 0 -13px;border-radius:50%;background-size:26px 26px;';
    const tri = document.createElement('div');
    tri.style.cssText = 'position:absolute;left:50%;top:50%;width:0;height:0;margin:-6px 0 0 -8px;' +
      'border-left:8px solid transparent;border-right:8px solid transparent;' +
      'border-bottom:12px solid #fff;filter:drop-shadow(0 0 1px rgba(42,34,48,.8));';
    mk.appendChild(ic);
    mk.appendChild(tri);
    root.appendChild(mk);
    marks.push({ el: mk, tri, ic, item: null });
  }
  return { ui: { box, name, note, id: -1 }, marks };
}

// 毎コマ: 取りの字 (画面の上から 69%・1.5 秒) と 丸い印 の表示。
// 051j: 遊ぶ画面 (phase 'play') で無い時は 取りの字をすぐ消す。
export function syncCratesUi(C, sim, it, toScreen) {
  if (C.ui != null) {
    const playing = sim == null || sim.phase == null || sim.phase === 'play';
    if (it != null && playing) {
      if (C.ui.id !== it.id) {
        C.ui.id = it.id;
        C.ui.name.textContent = it.name;
        C.ui.note.textContent = it.note;
      }
      C.ui.box.style.display = 'block';
      C.ui.box.style.opacity = it.t < 0.3 ? String(Math.max(0, it.t / 0.3)) : '1';
    } else if (C.ui.id !== -1) {
      C.ui.id = -1;
      C.ui.box.style.display = 'none';
    }
  }
  syncEdgeMarks(C, sim, toScreen);
}

// 画面の外の箱: 丸い印 (44px・緑・白いふち・箱の絵) と、箱の方を向いた三角。
// 場所は js/view/edgemark.js の edgePlace が決める (ふちから内側・時計の板と
// 左上の工具の一覧と右上の板を避ける)。主人公に近いほど少し大きくする。
function syncEdgeMarks(C, sim, toScreen) {
  if (C.marks == null) return;
  const cs = sim.crates;
  const W = window.innerWidth, H = window.innerHeight;
  // 051b: 大物の体力の棒が出ているか (棒の間の印は上 176 まで)。棒は js/hud-boss.js と同じ見分け。
  let bossOn = false;
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) {
    if (isBoss(es[i].kind)) { bossOn = true; break; }
  }
  let mi = 0;
  const n = cs == null ? 0 : cs.length;
  for (let i = 0; i < n && mi < C.marks.length; i++) {
    const c = cs[i];
    const sp = toScreen(c.x, 0.6, c.z);
    if (sp.ok && sp.x >= 0 && sp.x <= W && sp.y >= 0 && sp.y <= H) continue;   // 画面の中は印なし
    let tx = sp.x, ty = sp.y;
    if (!sp.ok) { tx = W - sp.x; ty = H - sp.y; }   // カメラの後ろの時は向きを戻す
    const p = edgePlace(tx, ty, 44, 44, W, H, bossOn);
    const d = Math.hypot(c.x - sim.player.x, c.z - sim.player.z);
    const sc = 1 + 0.3 * (1 - Math.min(1, d / 14));
    const mk = C.marks[mi];
    mk.el.style.display = 'block';
    mk.el.style.transform = 'translate(' + (p.x - 22) + 'px,' + (p.y - 22) + 'px) scale(' + sc + ')';
    mk.tri.style.transform = 'rotate(' + (p.ang / D2 + 90) + 'deg) translateY(-30px)';
    // 051d: 印の丸の色と中の絵は箱の中身 (itemIcon) に合わせる。変わった時だけ書く。
    if (mk.item !== c.item) {
      mk.item = c.item;
      mk.el.style.background = ITEM_COLORS[c.item] || ITEM_COLORS.pump;
      mk.ic.style.backgroundImage = 'url(' + itemIcon(c.item, 26) + ')';
    }
    mi++;
  }
  for (let i = mi; i < C.marks.length; i++) C.marks[i].el.style.display = 'none';
}
