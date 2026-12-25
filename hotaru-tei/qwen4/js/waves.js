// 蛍火艇と霧の環礁 - 波の編成と出現パターン (回 9・波 5〜8 の作り直し 回 16)
// 回 32 (I30): 難しさの調整 — 1〜4 波の数を少し減らす (初めての人が 2〜3 回で 4 波を越えられるように)。
//   1 波: くらげ 6 → 5 (間隔 1.3 → 1.5)・2 波: くらげ 5 → 4・3 波: くらげ 6 → 4・
//   4 波: くらげ 6 → 4・砲台 2 → 1・群れ 2 → 1 (渦殻 2 はそのまま = 波の顔は変えない)。
//   5〜8 波の数は変えていない (難しさの曲線はそのまま)。
// 波ごとに「向き・数・間隔」を変える。DOM や three に依存しない純粋な関数だけにする (node でテストできる)。
//
// spec: { type, angle?, gap? }
//   type : jelly | turret | flock | shell
//   angle: 出現方角 (ラジアン・0 = +x)。舟の位置から見てその方角の霧の縁 (SPAWN_R) から現れる。
//   gap  : 次の敵が出現するまでの秒数。

export const WAVE_INFO = {
  1: { name: '漂う霧',   sub: 'くらげが四方からゆっくり寄ってくる' },
  2: { name: '錆と霧',   sub: 'くらげの正反対側から砲台が漂着する' },
  3: { name: '群れの通過', sub: '影が二方向から礁湖を横切る' },
  4: { name: '霧の深まり', sub: '渦殻が二方向から突進してくる' },
  5: { name: '挾撃の霧', sub: '正反対の両側から霧が迫る' },
  6: { name: '横流れ',   sub: '影が三度、礁湖を横切る' },
  7: { name: '霧の環',   sub: '四種が同じ円の上から寄ってくる' },
  8: { name: '一番濃い霧', sub: '霧の奥に何かが待っている' },
};

export function buildWave(w) {
  const base = Math.random() * Math.PI * 2;   // この波の主方角 (波の中で揃える)
  const arc = (center, spread) => center + (Math.random() - 0.5) * spread;
  const q = [];

  if (w === 1) {
    // 1 波: くらげ 5 が四方から均等に分かれて漂う (ゆっくりした入門・回 32: 6 → 5)
    for (let i = 0; i < 5; i++) {
      q.push({ type: 'jelly', angle: base + (i / 5) * Math.PI * 2, gap: 1.5 });
    }
  } else if (w === 2) {
    // 2 波: くらげは片方の弧から、砲台は正反対の方角から漂着する (くらげ 5 → 4・回 32)
    for (let i = 0; i < 4; i++) {
      q.push({ type: 'jelly', angle: arc(base, 1.2), gap: 0.9 });
    }
    for (let i = 0; i < 2; i++) {
      q.push({ type: 'turret', angle: base + Math.PI + (i - 0.5) * 0.7, gap: 1.6 });
    }
  } else if (w === 3) {
    // 3 波: くらげの輪 + 群れが互い違いの方角を横切る + 砲台 1 (くらげ 6 → 4・回 32)
    for (let i = 0; i < 4; i++) {
      q.push({ type: 'jelly', angle: base + (i / 6) * Math.PI * 2 + 0.5, gap: 0.8 });
    }
    q.push({ type: 'flock', angle: base + 0.3, gap: 2.2 });
    q.push({ type: 'turret', angle: base + Math.PI * 0.7, gap: 1.2 });
    q.push({ type: 'flock', angle: base + Math.PI + 0.2, gap: 2.2 });
  } else if (w === 4) {
    // 4 波: 渦殻が正反対の方角から突進 (そのまま)、砲台と群れは側面から各 1 (回 32: 各 2 → 1)
    for (let i = 0; i < 4; i++) {
      q.push({ type: 'jelly', angle: arc(base, 2.6), gap: 0.7 });
    }
    q.push({ type: 'shell', angle: base + 0.2, gap: 1.6 });
    q.push({ type: 'turret', angle: base + Math.PI * 0.6, gap: 1.0 });
    q.push({ type: 'flock', angle: base + Math.PI * 1.2, gap: 1.8 });
    q.push({ type: 'shell', angle: base + Math.PI, gap: 1.6 });
  } else if (w === 5) {
    // 5 波 (挾撃の霧): くらげが正反対の二つの弧から挟み撃ち、砲台が側面を守り、渦殻が一突進
    for (let i = 0; i < 4; i++) q.push({ type: 'jelly', angle: arc(base, 1.0), gap: 0.8 });
    q.push({ type: 'turret', angle: base + Math.PI * 0.5, gap: 1.4 });
    for (let i = 0; i < 4; i++) q.push({ type: 'jelly', angle: arc(base + Math.PI, 1.0), gap: 0.8 });
    q.push({ type: 'turret', angle: base + Math.PI * 1.5, gap: 1.2 });
    q.push({ type: 'shell', angle: base + 0.3, gap: 1.3 });
  } else if (w === 6) {
    // 6 波 (横流れ): 群れが三度、互い違いの方角から横切る。砲台が正反対、くらげは幕
    q.push({ type: 'flock', angle: base + 0.2, gap: 2.4 });
    q.push({ type: 'turret', angle: base + Math.PI * 0.6, gap: 1.5 });
    q.push({ type: 'flock', angle: base + Math.PI * 0.9, gap: 2.0 });
    q.push({ type: 'shell', angle: base + Math.PI * 1.3, gap: 1.3 });
    q.push({ type: 'flock', angle: base + Math.PI * 1.6, gap: 2.2 });
    q.push({ type: 'turret', angle: base + Math.PI * 1.7, gap: 1.4 });
    for (let i = 0; i < 5; i++) q.push({ type: 'jelly', angle: arc(base, 2.4), gap: 0.75 });
  } else if (w === 7) {
    // 7 波 (霧の環): くらげ 8 が完全な輪、砲台 3 と渦殻 2 が同じ円の上の等間隔の点から、群れ 2 が横切る
    for (let i = 0; i < 8; i++) q.push({ type: 'jelly', angle: base + (i / 8) * Math.PI * 2 + 0.4, gap: 0.65 });
    for (let i = 0; i < 3; i++) q.push({ type: 'turret', angle: base + (i / 3) * Math.PI * 2, gap: 1.3 });
    q.push({ type: 'shell', angle: base + 0.5, gap: 1.5 });
    q.push({ type: 'shell', angle: base + Math.PI + 0.5, gap: 1.4 });
    q.push({ type: 'flock', angle: base + Math.PI * 0.4, gap: 2.0 });
    q.push({ type: 'flock', angle: base + Math.PI * 1.4, gap: 1.8 });
  } else {
    // 8 波 (一番濃い霧): ボスの前の通い道。砲台 3・渦殻 2・群れ 2・くらげ 6 の幕。
    // この波を越えると千年大霧貝 (回 16) が上がるので、数は 7 波より増やさない。
    for (let i = 0; i < 3; i++) q.push({ type: 'turret', angle: base + (i / 3) * Math.PI * 2 + 0.3, gap: 1.2 });
    q.push({ type: 'shell', angle: base + 0.2, gap: 1.4 });
    q.push({ type: 'flock', angle: base + Math.PI * 0.5, gap: 1.8 });
    q.push({ type: 'shell', angle: base + Math.PI + 0.2, gap: 1.3 });
    q.push({ type: 'flock', angle: base + Math.PI * 1.5, gap: 1.6 });
    for (let i = 0; i < 6; i++) q.push({ type: 'jelly', angle: arc(base, 2.4), gap: 0.7 });
  }
  return q;
}