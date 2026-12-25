// record.js - 進み方 (面の星と挑戦回数) の 記録 (I32)。
// localStorage に 残す。読めない/書けない 時 (node・シークレットモード・
// sandbox・容量超過) も ゲームは 動く (記録は 記憶之上)。throw しない。
// 計算 (rules.js) は 触らない: ここに 保存するのは 星と 挑戦回数 だけ。

export const RECORD_KEY = 'kazoe-maru-to-itsutsu-no-tou-v1';
export const STAGE_COUNT = 20;

// 形の 検査。おかしな 物 (配列で無い・数が 無い・星が 0〜3 の 外・
// 挑戦回数が 正の整数では 無い) は 全部 捨てる (null を 返す)。
// 「読めない時は 動く」の 一部: 壊れた 記録で ゲームが 固まらない。
// I32 2周目: finishedAt (全部おわりの 日時・ミリ秒) は 好きな 物。
// 無くても・おかしくても 記録は 捨てる だけで 星と 挑戦回数は 残す。
export function parseRecord(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const stars = raw.stars;
  if (!Array.isArray(stars) || stars.length !== STAGE_COUNT) return null;
  for (const s of stars) {
    if (!Number.isInteger(s) || s < 0 || s > 3) return null;
  }
  const attempts = raw.attempts;
  if (!attempts || typeof attempts !== 'object' || Array.isArray(attempts)) return null;
  const clean = {};
  for (const [k, v] of Object.entries(attempts)) {
    const id = Number(k);
    if (!Number.isInteger(id) || id < 1 || id > STAGE_COUNT) return null;
    if (!Number.isInteger(v) || v < 1) return null;
    clean[id] = v;
  }
  const rec = { stars: stars.slice(), attempts: clean };
  if (raw.finishedAt !== undefined && raw.finishedAt !== null) {
    const f = raw.finishedAt;
    if (Number.isSafeInteger(f) && f > 0) rec.finishedAt = f;   // おかしな 物は 捨てる (記録は 残す)
  }
  return rec;
}

function getStorage(maybe) {
  if (maybe) return maybe;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch (e) {
    // localStorage に 触る 事自体が 禁止されている 環境 (sandbox 等)。
  }
  return null;
}

// 記録を 読む。無い・読めない・壊れている 時は null (ゲームは 最初から)。
export function loadRecord(storage) {
  try {
    const st = getStorage(storage);
    if (!st) return null;
    return parseRecord(JSON.parse(st.getItem(RECORD_KEY)));
  } catch (e) {
    return null;
  }
}

// 記録を 残す。書けない 時は false を 返すだけ (throw しない・ゲームは 動く)。
// finishedAt (第 4 引数・任意): 全部おわりの 日時 (正の整数)。無い時は 書かない
// (JSON.stringify は undefined の キーを 落とすので 古い 形と 同じになる)。
export function saveRecord(stars, attempts, storage, finishedAt) {
  try {
    const st = getStorage(storage);
    if (!st) return false;
    const data = { v: 1, stars: Array.from(stars, (s) => (Number.isInteger(s) ? s : 0)), attempts: { ...attempts } };
    if (Number.isSafeInteger(finishedAt) && finishedAt > 0) data.finishedAt = finishedAt;
    st.setItem(RECORD_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    return false;
  }
}