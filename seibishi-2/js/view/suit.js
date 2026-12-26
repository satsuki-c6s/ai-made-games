// 091b: 作業服の色を決める所 (1 file)。緑 ↔ 金色の作業服。
//   金色は 10,000 体 (TOTAL_GOAL・js/save.js の total) 直した時から使える。
//   three.js も DOM も時計も触らない (test から読める)。
//   色は playerbuild.js が build の時に頂点色へ塗り、applySuitTo が替える。
import { TOTAL_GOAL } from '../save.js';

// 緑 (今の服) と 金 (ごほうび)。trim = 肩ひも (金の時は明るい #fff0a8 のつやのすじ)。
export const SUITS = {
  green: { suit: 0x22b573, trim: 0x14734a, pocket: 0x1a9460 },
  gold: { suit: 0xffc21a, trim: 0xfff0a8, pocket: 0xd98e00 },
};
export const SUIT_KEYS = ['suit', 'trim', 'pocket'];

// 選んでいる色 (true = 金色)。始めは緑。遊びの計算には影響しない。
let goldOn = false;
export function isGoldSuit() { return goldOn; }
export function setGoldSuit(b) { goldOn = !!b; }
export function toggleGoldSuit() { goldOn = !goldOn; version++; return goldOn; }

// 093b: 勲章の板で選んだ作業服の色 («#rrggbb» か null)。緑の代わりに使う。
//   金色 (G キー) の時は従来どおり金色。view.js は suitVersion で替わりを見る。
let chosen = null;
let version = 0;
export function suitVersion() { return version; }
export function getChosenSuit() { return chosen; }
export function setChosenSuit(hex) {
  chosen = (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex)) ? hex.toLowerCase() : null;
  version++;
}

// 金色の作業服が使えるか (total が 10,000 以上)。
export function canUseGold(total) { return total >= TOTAL_GOAL; }

// 主人公の服を on の色へ替える (view.js が 1 コマ 1 回、替わった時だけ呼ぶ)。
// player.suit は playerbuild.js が build の時に集めた物:
//   slots: [{ geo, idx: { suit: [頂点の場所…], trim: […], pocket: […] } }]
//   targets: { green: { suit: [r,g,b], … }, gold: { … } } (リニアの float)
// 093b: 選んだ色 (chosen) の時は、その色と 0.8 倍に暗くした色を使う。
export function applySuitTo(player, on) {
  if (!player || !player.suit) return;
  const t = on ? player.suit.targets.gold : (chosen ? chosenTargets() : player.suit.targets.green);
  for (const slot of player.suit.slots) {
    const arr = slot.geo.attributes.color.array;
    for (const k of SUIT_KEYS) {
      const idx = slot.idx[k];
      const c = t[k];
      for (let j = 0; j < idx.length; j++) {
        arr[idx[j]] = c[0];
        arr[idx[j] + 1] = c[1];
        arr[idx[j] + 2] = c[2];
      }
    }
    slot.geo.attributes.color.needsUpdate = true;
  }
  // 足もとの緑の輪も服と同じ色にする (始めの画面では見えない)。
  if (player.ringG) {
    player.ringG.material.color.set(on ? SUITS.gold.suit : (chosen ? parseInt(chosen.slice(1), 16) : SUITS.green.suit));
  }
}

// 093b: 選んだ色 → { suit: 色そのもの, trim/pocket: 0.8 倍に暗く } (リニアの float)。
//   sRGB → リニアの換算は playerbuild.js の _sc.set と同じ式 (three の既定)。
function chosenTargets() {
  const n = parseInt(chosen.slice(1), 16);
  const f = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => srgbToLinear(v / 255));
  const d = [f[0] * 0.8, f[1] * 0.8, f[2] * 0.8];
  return { suit: f, trim: d, pocket: d };
}
function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}