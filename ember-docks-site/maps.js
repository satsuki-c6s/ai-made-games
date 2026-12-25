// maps.js — マップの台帳 (純粋モジュール: DOM も three も触らない)。G24。
// RULES の表どおり 4 つのマップを登録する。まだ作っていないマップは
// available: false ("準備中") で出し、選べないようにする (maps に入れない)。
// flow.js (状態機械) と state.js (getState) と main.js (画面) のすべてが
// ここを "単一の事実" として読む (別計算をしない = 回 2 の教訓)。
export const MAP_DEFS = [
  { id: 'harbor', num: 1, name: '夕港',     sub: '夕方の港の倉庫街',     available: true  },
  { id: 'ruins', num: 2, name: '砂の遺跡', sub: '古い神殿の跡',         available: true  },
  { id: 'park',  num: 3, name: '街の公園', sub: '噴水のある公園',       available: true  },
  { id: 'site',  num: 4, name: '建築現場', sub: '建てかけのビルの現場', available: true  },
];

// 選べるマップの id の配列 (getState().maps と同じ内容)。
export function availableMaps(){
  return MAP_DEFS.filter(d => d.available).map(d => d.id);
}

export function mapDef(id){
  return MAP_DEFS.find(d => d.id === id) || null;
}

// 数字キー (1〜4) からの検索。見つからなければ null。
export function mapDefByNum(n){
  return MAP_DEFS.find(d => d.num === n) || null;
}

export function isAvailable(id){
  const d = mapDef(id);
  return !!d && d.available;
}

// 最初に選べるマップ (openMapSelect の初期選択にも使う)。
export function firstAvailable(){
  return availableMaps()[0] || null;
}

// 選択を dir (-1/+1) だけ動かす (端で折り返す)。
// ids = 選べる id の配列、cur = 今の選択。ids が空なら cur のまま。
// cur が ids に無い時 (初期化など) は先頭から数え直す。
export function moveSel(ids, cur, dir){
  if (!ids || !ids.length) return cur;
  let i = ids.indexOf(cur);
  if (i < 0) i = 0;
  i = ((i + dir) % ids.length + ids.length) % ids.length;
  return ids[i];
}
