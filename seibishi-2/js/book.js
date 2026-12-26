// 095: ロボ帳の表と記録 (js/book.js)。DOM も three.js も触れない。
//   BOOK = 会えるロボの表 (19 個)。名前は KINDS[id].name と同じ
//   (金のゴツ だけは e.kind === 'gotsu' && e.gold の物。名前は «金のゴツ»)。
//   記録は js/save.js の met { id: 直した数 }。会った物は 0 で入る。
//   096e: 直した数 = js/sim/fixed.js の countFixed が S.fixed { 種類: 数 } に数える
//   (はじける光でも、海・風・じどう修理機でも、直した 1 体 1 体が入る。
//   金のゴツ (e.gold) は 'kin' として数える)。bookTick がこの回の S を覚えておき、
//   bookEnd() が S.fixed を読んで記録へ書く。書く時は 終わり (勝ち・負け) と
//   遊びをやめて場所を選ぶ時 (js/textframe.js と js/bookui.js が呼ぶ)。
//   計算の file (js/sim/) は countFixed の 1 行だけを足した (乱数・順番・ほかの数は変えない)。
//   bookTick(S, onScreen) は遊びの間に 1 秒に 5 回 (js/textframe.js) 呼ぶ。
//   画面に出たロボを「会った」にする。ひとことは js/booktext.js の表。
import { KINDS } from './sim/kinds/index.js';
import { loadSave, noteMet, writeSave } from './save.js';
import { bookText } from './booktext.js';

// 表の順 (小さい物 → 大物)。kin は金のゴツ (出来事 kin の e.gold)。
const BOOK_IDS = [
  'koro', 'hane', 'gotsu', 'don', 'baku', 'bara', 'bis', 'mogu', 'tate', 'nao', 'kin',
  'mid', 'last', 'dekakoro', 'ikari', 'dekatate', 'taisho', 'dekamogu', 'taabin',
];

export const BOOK = BOOK_IDS.map((id) => ({
  id,
  gold: id === 'kin',
  name: id === 'kin' ? '金のゴツ' : KINDS[id].name,
}));

const BOOK_SET = new Set(BOOK_IDS);

// 敵 1 体 (e) から、ロボ帳の id を返す。帳に無い物 (ミニ など) は null。
export function bookKey(e) {
  if (!e) return null;
  if (e.kind === 'gotsu' && e.gold) return 'kin';
  return BOOK_SET.has(e.kind) ? e.kind : null;
}

// 会った数 («3 / 19» の 3)。
export function metCount(save) {
  const met = (save && save.met) || {};
  let n = 0;
  for (const id of BOOK_IDS) if (met[id] != null) n++;
  return n;
}

// 1 番の札の中身。{ met, name, kills, text }。
export function detail(save, id) {
  const met = !!(save && save.met && save.met[id] != null);
  const b = BOOK.find((x) => x.id === id);
  return {
    met, name: met && b ? b.name : null,
    kills: met ? (save.met[id] || 0) : 0,
    text: met ? bookText(id) : '',
  };
}

// --- 096e: この回の直した数 (S.fixed から数えて、終わりに記録へ書く) ---
let runS = null;   // この回の S (bookTick が覚えておく。bookEnd が S.fixed を読む)
let written = new WeakSet();   // 書いた S (同じ S を 2 回書かない。次の回は bookReset が立て直す)

// 遊びの終わり (勝ち・負け) と、遊びをやめて場所を選ぶ時に 1 回呼ぶ
// (js/textframe.js・js/bookui.js)。この回に直した数 (S.fixed) を save.met へ足す。
// 帳に無い物 (ミニ など) は記録しない。何も無かった時は書き込まない (false)。
// 同じ S を 2 回見ても 1 回分だけ (終わり → 場所を選ぶ の時)。
export function bookEnd() {
  const S = runS;
  runS = null;
  if (!S || written.has(S)) return false;
  written.add(S);
  const fixed = S.fixed;
  if (!fixed) return false;
  let any = false;
  for (const id in fixed) if (fixed[id] > 0 && BOOK_SET.has(id)) any = true;
  if (!any) return false;
  const save = loadSave();
  for (const id in fixed) {
    const n = fixed[id];
    if (!n || !BOOK_SET.has(id)) continue;
    noteMet(save, id);   // 会った事に (新しくなったら書き込む)
    save.met[id] = (save.met[id] || 0) + n;
  }
  writeSave(save);
  return true;
}

// 次の回の始まり (js/textframe.js の reset) に、この回の数を立て直す。
export function bookReset() {
  runS = null;
  written = new WeakSet();
}

// 遊びの間に 1 秒に 5 回呼ぶ (js/textframe.js)。S を覚えておき、S.enemies を見て、
// 画面に出たロボ (onScreen(e) が true) を「会った」にする (値 0 で入れる)。
// 新しく会った数を返す。前の記録は消さない。
export function bookTick(S, onScreen) {
  if (!S) return 0;
  runS = S;   // 096e: bookEnd が S.fixed を読む為。
  if (!S.enemies || !S.enemies.length) return 0;
  const save = loadSave();
  let added = 0;
  for (const e of S.enemies) {
    const id = bookKey(e);
    if (!id || save.met[id] != null) continue;
    if (onScreen && !onScreen(e)) continue;
    if (noteMet(save, id)) added++;
  }
  return added;
}
