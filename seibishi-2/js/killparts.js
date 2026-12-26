// 092: 直した数の内わけ (整備日報の棒グラフの元)。純粋な数だけ。
// killParts(S) = [{ id, name, color, n }] を多い順に返す。
// 工具は工具の名前と色 (cards.js の TOOL_JP / CARD_COLOR と同じ数)。
// 工具以外: はじけて (#e5484d・092d: 落ちる鉄骨と同じ色だった為、赤に変えた)・
// 海へ (#2f9fd0)・風で (#8fd3c8)・
// ベルトで (#8a8f9c)・そのほか (#b9ac95)。数が 0 の物は入れない。
// 全部足すと必ず S.kills になる (js/sim/kills.js の 092 の数え方)。
import { TOOL_NAMES } from './sim/tools/index.js';

const TOOL_PARTS = {
  neji: { name: 'ねじ飛ばし', color: '#ffc21f' },
  spana: { name: '回るスパナ', color: '#4a8fd8' },
  den: { name: '電撃', color: '#35c8ff' },
  drone: { name: '手伝いドローン', color: '#27c46b' },
  jisyaku: { name: '大きな磁石', color: '#c86bff' },
  tekkotsu: { name: '落ちる鉄骨', color: '#ff7a2f' },
};

export function killParts(S) {
  const out = [];
  const kb = S.killsBy || {};
  for (const t of TOOL_NAMES) {
    const n = kb[t] || 0;
    if (n > 0) out.push({ id: t, name: TOOL_PARTS[t].name, color: TOOL_PARTS[t].color, n });
  }
  const add = (id, name, color, n) => { if (n > 0) out.push({ id, name, color, n }); };
  add('blast', 'はじけて', '#e5484d', S.blastKills || 0);
  add('sea', '海へ', '#2f9fd0', S.seaKills || 0);
  add('wind', '風で', '#8fd3c8', S.windKills || 0);
  // ベルトで: 部品倉庫のじどう修理機 (S.machineKills)。S.beltKills が
  // あればそれを先に使う (無い物は 0)。
  add('belt', 'ベルトで', '#8a8f9c', S.beltKills != null ? S.beltKills : (S.machineKills || 0));
  add('other', 'そのほか', '#b9ac95', S.otherKills || 0);
  out.sort((a, b) => b.n - a.n);
  return out;
}
