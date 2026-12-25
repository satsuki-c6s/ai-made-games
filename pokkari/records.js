// records.js — 全部の面が終わった画面の記録 (回35)。
// pure module: import しない・top-level で DOM を触らない (hud.test の link チェックと
// node の import 試しが通る形)。storage は window.localStorage を外から渡す
// (node のテストでは fake storage を渡す・storage が無くても投げない)。

export const RECORD_KEY = 'pokkari-town-records-v1';

// 記録の形:
//   plays      — 全部の面をくりあした回数
//   bestStars  — 一番多い合計の星 (5 面 × 3 = 15 が上限)
//   bestEaten  — 一番おとした物の数
//   bestCoins  — 一番多いコイン
//   biggest    — 一番大きかった物 { kind, size } か null
export function emptyRecords() {
  return { plays: 0, bestStars: 0, bestEaten: 0, bestCoins: 0, biggest: null };
}

function num(v, dflt) {
  return (typeof v === 'number' && isFinite(v) && v >= 0) ? v : dflt;
}

function sanBiggest(b) {
  if (!b || typeof b !== 'object') return null;
  const size = num(b.size, -1);
  if (typeof b.kind !== 'string' || !b.kind || size <= 0 || size > 10) return null;
  return { kind: b.kind, size: size };
}

// 読み込んだ記録を安全な形に直す (壊れた JSON・欠けた項目・変な値でも
// ゲームを壊さない)。直らない項目は emptyRecords の値になる。
export function sanitizeRecords(r) {
  const out = emptyRecords();
  if (!r || typeof r !== 'object') return out;
  out.plays = Math.floor(num(r.plays, 0));
  out.bestStars = Math.min(15, Math.floor(num(r.bestStars, 0)));
  out.bestEaten = Math.floor(num(r.bestEaten, 0));
  out.bestCoins = Math.floor(num(r.bestCoins, 0));
  out.biggest = sanBiggest(r.biggest);
  return out;
}

// storage から記録を読む。storage が無い・壊れている時は空の記録を返すだけ。
export function loadRecords(storage) {
  try {
    if (!storage) return emptyRecords();
    const raw = storage.getItem(RECORD_KEY);
    if (!raw) return emptyRecords();
    return sanitizeRecords(JSON.parse(raw));
  } catch (e) {
    return emptyRecords();
  }
}

// この回の結果 (run) を記録にまとめて返す (纯粋・storage は触らない)。
// run = { stars, eaten, coins, biggest: { kind, size } | null }
//   plays は +1 する。best は大きい方が勝つ。biggest は size の大きい方が勝つ
//   (同じ size の時は元の記録を残す)。
export function mergeRecord(records, run) {
  const base = sanitizeRecords(records);
  const stars = Math.min(15, Math.floor(num(run && run.stars, 0)));
  const eaten = Math.floor(num(run && run.eaten, 0));
  const coins = Math.floor(num(run && run.coins, 0));
  const big = sanBiggest(run && run.biggest);
  const out = {
    plays: base.plays + 1,
    bestStars: Math.max(base.bestStars, stars),
    bestEaten: Math.max(base.bestEaten, eaten),
    bestCoins: Math.max(base.bestCoins, coins),
    biggest: base.biggest,
  };
  if (big && (!out.biggest || big.size > out.biggest.size)) out.biggest = big;
  return out;
}

// storage に記録を残す。成功で true・storage が無い/書き込めない時は false
// (投げない — 記録が無くてもゲームは続く)。
export function saveRecords(storage, records) {
  try {
    if (!storage) return false;
    storage.setItem(RECORD_KEY, JSON.stringify(sanitizeRecords(records)));
    return true;
  } catch (e) {
    return false;
  }
}

// ---------- 物の日本語の名前 (全部の面の KINDS と金の箱) ----------
// town.js / harbor.js / park.js / snow.js / city.js の KINDS の key と同じ。
// 無い kind が来たら kind  itself を返す (投げない)。
export const KIND_LABELS = {
  // 面1 町と広場 (town.js)
  cone: 'コーン', mailbox: '投函箱', flowerbed: '花壇', trashcan: 'ゴミ箱',
  bench: 'ベンチ', planter: '植木鉢', streetlamp: '街灯', bicycle: '自転車',
  signboard: '看板', stall: '屋台', tree: '木', car: '車', fountain: '泉',
  house: '家', shop: '店', tower: 'とう',
  // 面2 港 (harbor.js)
  rope: '縄', lifebuoy: '浮き輪', crate: '木箱', buoy: '浮き',
  barrel: 'たる', handcart: '荷車', anchor: 'いかり',
  boat: '小舟', fishing: '漁舟', warehouse: '倉庫', crane: '起重機',
  // 面3 遊園地 (park.js)
  balloon: '風船', cotton: '綿あめ', booth: '券売所', bumper: 'バンカー',
  merry: '回る乗り物', train: '列車', ferris: '観覧車',
  // 面4 雪の温泉の里 (snow.js)
  snowball: '雪だま', yuoke: '湯おけ', yukidaruma: '雪だるま',
  ishidourou: '灯ろう', hashi: '橋', matsu: '雪松', ryokan: '宿', tou: '湯の塔',
  // 面5 ビルの街 (city.js)
  vending: '自動販売機', hydrant: '消火栓', bus: 'バス', building: 'ビル',
  // 金の箱 (回30・面の物以外)
  goldbox: '金の箱',
};

export function kindLabel(kind) {
  return KIND_LABELS[kind] || kind || '?';
}
