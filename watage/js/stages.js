// 5 つの面の 1 つの表 (I13): 門の並び・敵の数・巨人の数・大ボスの体力。
// three に依存しない (node の試しでも読める)。main.js / gates.js / boss.js は
// この表からだけ面ごとの数読む (同じ数字を別の所に置かない)。
// 2 周目 (回 47): 表の数を「使う式」もここへ寄せた。回の涌ぶ数 (waveCount /
// waveGap)・大ボスの体力 (bossHp)・面の所要時間 (stageSeconds) は
// stages.js の関数が唯一の源で、main.js / boss.js / node の試しはそれを呼ぶ
// (回 36 の「計算の道を 1 本」の面の版)。
// 3 周目 (回 80): 面の数値の最後の取り残しだった **巨人の体力** (giantHp)
// も表へ寄せた。これで 1 面の数値 (門の並び・敵の数・巨人の数と体力・
// 大ボスの体力) は全部この表と表の式が唯一の源 (giants.js に式が残らない)。
// 値は回 77 までの式 (60 + 人数×0.5 + 面×30・下限 60) と 1も変わらない。
//
// I29 3 周目 (回 97): 門の並びを「山と谷」のかたちに組み直した。
//   迷う組 (×3 と +100 など・人数で良い側が変わる)・細い所 (組の間隔 40
//   以下の連続した迷い)・巨人の後の ×10・30 秒以内の大きな増え (×30 は
//   どの面も z -115〜-120)。この 4 つの決まりは stages.test.mjs が検査する。
//
// I29 4 周目 (回 129): 山と谷を一段締めた。面 1 と面 3 の門の並びを
//   直した (迷う組が各面 2 つ以上・外れの後の細い所 35・巨人の後の ×10
//   を 80 の内に)。検査は stages.test.mjs の I29 4 周目ブロック。
//
// 4 周目 (回 113): 表の外に残っていた面の数値の最後だった **大ボスの触れ
//   減の速さ** (boss.js の `2.5 + 面×1.5`) を表へ寄せた (bossDrainRate)。
//   また「後ろの面ほど敵が多い」を 1 秒あたりの Rate だけでなく **面の総数**
//   (stageEnemyTotal) でも検査する。「1 面 60〜90 秒」は表の見積り
//   (stageSeconds) に加え balance-sim の実測時間でも検査する。
//   値は 1も変わらない (移す前後の式が全入力範囲で一致することを検査)。
//
// 決まり (RULES・stages.test.mjs が表から検査する):
// - 1 面 5 組以上の門。×・+・−・÷ の 4 印をどの面でも全部出す。
// - ×30 は 1 面に 1 回まで (見せ場)。早い所 (z -100〜-140) に置いて、
//   遠く (門まで 25〜45) から見えるようにする。
// - 最初の組は両方当たり (始めてすぐ負けない)。
// - 1 面 60〜90 秒: stageSeconds = 長さ ÷ MARCH_SPEED + bossSec (表から計算)。
// - 後ろの面ほど敵が多い: どの進み具合でも 1 秒あたりの涌ぶ数
//   (waveCount ÷ waveGap) が面の順に増える (stages.test.mjs の検査)。

// 進む速さ (道の奥へ)。面の所要時間の計算 (stageSeconds) もここから読む。
export const MARCH_SPEED = 7;

// 1 組の門: z は道の奥 (マイナス側)。左は x < 0、右は x >= 0。
function P(z, lop, lv, rop, rv) {
  return { z, left: { op: lop, v: lv }, right: { op: rop, v: rv } };
}

export const STAGES = [
  {
    // 面の名前 (I24): 面の始め・終わり・勝ち負けの大きな表示で使う。
    // 景色は js/scenery.js の SCENERY と同じ季節のかたち。
    name: '春の花野',
    length: 380,
    // 面 1: やさしい。最初の組は両方当たり → 早い所で ×30 の見せ場
    // (真ん中どまりでも +10 で生き残る。左に寄れば ×30 で 600 人以上)。
    // I29 3 周目 (回 97): 山と谷の並びかた。
    //   ×30 の山 → 迷う組 (×3 と +100) → 巨人 (140) の後の ×10 の山
    //   (細い間 40) → 両方外れの谷 → 立ち直りの ×5。
    // I29 4 周目 (回 129): 谷 (÷2 と −50) のすぐ後ろ (細い間 35) に
    //   迷う組の立ち直し (×5 と +100・人数 25 で交わる) を置いた。
    //   これで迷う組が 2 つ (×3/+100 と ×5/+100) になり、谷から
    //   「選び直し」で立ち直れる。
    gates: [
      P(-65,  '+', 30,  '+', 10),
      P(-120, 'x', 30,  '+', 10),
      P(-175, 'x', 3,   '+', 100),
      P(-215, 'x', 10,  '+', 50),
      P(-265, '/', 2,   '-', 50),
      P(-300, 'x', 5,   '+', 100),
    ],
    // 面 1 はやさしい (I21 の調整): 真ん中どまりでも生き残れる圧の強さ。
    enemies: { base: 8, perDist: 1 / 24, bonus: 0, cap: 160, gap: 2.4 },
    giants: [140],
    // 巨人の体力 (人数 × hpPer + hpFlat・下限 hpMin)。hpFlat は面の強さ
    // (60 + 30 × 面)。出現計画は上の giants、体力はここ (3 周目・回 80)。
    giant: { hpPer: 0.5, hpFlat: 90, hpMin: 60 },
    // bossSec: 良い門を選んだ時の大ボス戦の秒数の実測見積り (balance-sim)。
    // stageSeconds (60〜90 秒の決まり) の計算だけで使う (遊びの動作には使わない)。
    // 3 周目 (回 89): bossSec は実測 (良い門+店 18〜19 秒) を見積りに。
    // drainPer/drainFlat: 触れたらじわじわ減る速さ (人/秒) = flat + per × 面。
    // 4 周目 (回 113): boss.js の `2.5 + b.stage * 1.5` をここへ移した (値は同じ)。
    boss: { hpPer: 2.4, hpFlat: 100, hpMin: 220, bossSec: 19, drainPer: 1.5, drainFlat: 2.5 },
  },
  {
    name: '菜の花と小川',
    length: 380,
    // 面 2: ×30 を ÷2 の隣に (取りそこなわないように)。
    // I29 3 周目 (回 97): 序盤から迷う組 (×3 と +30・人数 15 で交わる)。
    //   ×30 の山 → 細い間 35 の当たり外れ → 巨人 (90) の直後 →
    //   巨人 (230) の後の ×10 の山 → 谷 (−50 と ×2) → 終盤の迷う組。
    gates: [
      P(-60,  'x', 3,   '+', 30),
      P(-115, 'x', 30,  '/', 2),
      P(-150, '+', 50,  '-', 20),
      P(-210, 'x', 5,   '/', 3),
      P(-265, 'x', 10,  '+', 50),
      P(-320, '-', 50,  'x', 2),
      P(-355, '+', 100, 'x', 3),
    ],
    // 回 41: 「2 面から後ろは敵が同時に 400 体以上出る場面」 (RULES の手応えの目安)。
    // 序盤 (兵が少なくて撃つ速率が低い時) は sparse に、後半へ進むほど dense に
    // (perDist を上げて bonus を 0 に)。序盤に涌びすぎると触れ合いで
    // 連結死する (I21 の事故) ので、増えるのは後半のみ。
    // I21 4 周目 (回 121): base を 24 に上げる試みを node の試し (48 種) で
    // 確かめたが、同時敵のピークは上がらなかった ( Peak は涌ぶ数だけでなく
    // 触れ合いと通過での消え方で決まる)。headless の通し点検では面 2〜5 で
    // 438〜763 (400 以上) を確認済みなので表は変えない。
    // balance.test の検査 9 は node の試しのピーク ≥ 350 (全種) を見る。
    enemies: { base: 22, perDist: 1 / 3.5, bonus: 0, cap: 160, gap: 1.7 },
    giants: [90, 230],
    giant: { hpPer: 0.5, hpFlat: 120, hpMin: 60 },
    // 3 周目 (回 89): bossSec は実測 (良い門+店 14〜16 秒) を見積りに。
    boss: { hpPer: 2.8, hpFlat: 200, hpMin: 220, bossSec: 15, drainPer: 1.5, drainFlat: 2.5 },
  },
  {
    name: '夏のひまわり畑',
    length: 380,
    // 面 3: 前半は当たりで伸ばし、後半で外れも出す。
    // I29 3 周目 (回 97): ×30 の山 → 細い間 40/35 の連打
    //   (巨人 80 の後の ×10 → 迷う組 ×3 と +100) → 両方外れの谷 →
    //   両方当たりの ×5/×10 → 巨人 (280) の後の +100 と −20 の選び直し。
    // I29 4 周目 (回 129): 巨人 80 の後の ×10 を 70 の所に寄せて
    //   「巨人の後の ×10」を締めた (検査は 80 の内)。谷 (÷2 と −50)
    //   のすぐ後ろ (細い間 35) の ×5/×10 を **迷う組の立ち直し**
    //   (×5 と +100・人数 25 で交わる) に変えた。これで迷う組が 2 つ
    //   になり、真ん中どまりの谷からの立ち直りが弱まる (谷が締まる)。
    gates: [
      P(-60,  '+', 50,  '+', 10),
      P(-120, 'x', 30,  'x', 2),
      P(-150, 'x', 10,  '+', 30),
      P(-195, 'x', 3,   '+', 100),
      P(-250, '/', 2,   '-', 50),
      P(-285, 'x', 5,   '+', 100),
      P(-345, '+', 100, '-', 20),
    ],
    // 回 41: 面 2 と同じかたち (序盤 sparse・後半 dense) で密度を一段上げる。
    enemies: { base: 23, perDist: 1 / 3.5, bonus: 0, cap: 160, gap: 1.6 },
    giants: [80, 180, 280],
    giant: { hpPer: 0.5, hpFlat: 150, hpMin: 60 },
    // 3 周目 (回 89): hpPer 3.2 → 3.6。良い門+店のボス戦の実測が 10〜12 秒で
    // 下限に接していた (RULES「良い門を選んだ時で 10〜25 秒」)。
    // bossSec は balance-sim の実測 (良い門+店) を見積りに直した。
    // I29 3 周目 (回 97): 門の並び変えで良い門の終わり人数が増え、実測の
    // 最小が 9.7 秒に下がった → 3.6 → 4.0 (単調さは 2.8 ≤ 4.0 ≤ 4.4 を保つ)。
    boss: { hpPer: 4.0, hpFlat: 300, hpMin: 220, bossSec: 12, drainPer: 1.5, drainFlat: 2.5 },
  },
  {
    name: 'すすきの丘',
    length: 380,
    // 面 4: 中盤に ×30 と −50 の組み合わせ。
    // I29 3 周目 (回 97): ×30 の山 → 細い間 35 の 2 連 (巨人 70 の後の
    //   +100/÷3 → 迷う組 ×3 と +100) → 細い間 35 の巨人 (160) の後の ×10
    //   → 両方外れの谷 → 立ち直りの +50 と ×5。
    gates: [
      P(-55,  'x', 2,   '+', 50),
      P(-115, 'x', 30,  '-', 50),
      P(-150, '+', 100, '/', 3),
      P(-205, 'x', 3,   '+', 100),
      P(-240, 'x', 10,  '+', 30),
      P(-300, '/', 2,   '-', 50),
      P(-345, '+', 50,  'x', 5),
    ],
    // 回 41: 面 2・3 と同じかたちで密度を一段上げる。
    enemies: { base: 26, perDist: 1 / 3.5, bonus: 0, cap: 160, gap: 1.5 },
    giants: [70, 160, 250],
    giant: { hpPer: 0.5, hpFlat: 180, hpMin: 60 },
    // 3 周目 (回 89): hpPer 3.6 → 4.2 (面 3 と同じ理由・実測 9〜11 秒・
    // 最小 9.4 秒が 10 秒割れしていた)。
    // I29 3 周目 (回 97): 面 3 の 4.0 を超えるように 4.4 へ (単調さのため)。
    boss: { hpPer: 4.4, hpFlat: 400, hpMin: 220, bossSec: 12, drainPer: 1.5, drainFlat: 2.5 },
  },
  {
    name: '紅葉の山道',
    length: 380,
    // 面 5: 最後の面。外れが紛れていて、良い方を見極めて選ぶ。
    // I29 3 周目 (回 97): ×30 の山のすぐ後ろ (細い間 35) に谷
    //   (−50 と ÷2) を置いて「山と谷が隣接」の締りを作る →
    //   巨人 (150) の後の ×10 の山 → 迷う組 ×3 と +100 → 両方外れの谷 →
    //   最後の両方当たり (×5 と ×2)。
    gates: [
      P(-55,  'x', 5,   '+', 100),
      P(-120, 'x', 30,  '+', 10),
      P(-155, '-', 50,  '/', 2),
      P(-210, 'x', 10,  '+', 50),
      P(-265, 'x', 3,   '+', 100),
      P(-315, '/', 3,   '-', 50),
      P(-350, 'x', 5,   'x', 2),
    ],
    enemies: { base: 10, perDist: 1 / 18, bonus: 120, cap: 160, gap: 1.3 },
    giants: [70, 150, 240],
    giant: { hpPer: 0.5, hpFlat: 210, hpMin: 60 },
    // 3 周目 (回 89): bossSec は実測 (良い門+店 12〜13 秒) を見積りに。
    // I29 3 周目 (回 97): 面 4 の 4.4 を超えるように 4.6 へ (単調さのため)。
    boss: { hpPer: 4.6, hpFlat: 500, hpMin: 220, bossSec: 13, drainPer: 1.5, drainFlat: 2.5 },
  },
];

// 面の番号 (1〜5) から表の 1 番を返す (はみ出しても端のはこ)。
export function stageDef(stage) {
  return STAGES[Math.max(0, Math.min(STAGES.length - 1, Math.floor(stage) - 1))];
}

// 敵の 1 波の間隔 (秒)。main.js の waveTimer と node の試しがここから読む。
export function waveGap(stage) {
  return stageDef(stage).enemies.gap;
}

// 進んだ長さ (distance) での 1 波の敌の数。序盤 sparse・後半 dense は
// 回 41 の調整 (perDist を上げて bonus を 0 に) で、式はここが唯一の源。
export function waveCount(stage, distance) {
  const E = stageDef(stage).enemies;
  return Math.min(E.base + Math.floor(distance * E.perDist) + E.bonus, E.cap);
}

// 巨人の体力 (人数 × hpPer + hpFlat・下限 hpMin・必ず整数)。
// giants.js の spawn がここを呼ぶ (式はここが唯一の源・3 周目・回 80)。
export function giantHp(stage, soldiers) {
  const G = stageDef(stage).giant;
  return Math.max(G.hpMin, Math.round(soldiers * G.hpPer) + G.hpFlat);
}

// 大ボスの体力 (人数 × hpPer + hpFlat・下限 hpMin・必ず整数)。
// boss.js の spawn がここを呼ぶ (式はここが唯一の源)。
export function bossHp(stage, soldiers) {
  const B = stageDef(stage).boss;
  return Math.max(B.hpMin, Math.round(soldiers * B.hpPer) + B.hpFlat);
}

// 大ボスに触れられた時、じわじわ減る速さ (人/秒)。boss.js の接触減がここを呼ぶ
// (式はここが唯一の源・4 周目・回 113)。値は移す前の `2.5 + 面×1.5` と同じ。
// (main.js の bossDrain(n) は「n 人減らす」callback で別物なので名を分けた)
export function bossDrainRate(stage) {
  const B = stageDef(stage).boss;
  return B.drainFlat + B.drainPer * stage;
}

// 1 面の所要時間の見積り (秒): 進む長さ ÷ 速さ + 良い門の時のボス戦。
// 60〜90 秒の決まり (RULES) は stages.test.mjs がこの値で検査する。
// (4 周目・回 113: balance-sim の実測時間 (stageTime) でも同じ 60〜90 を検査)
export function stageSeconds(stage) {
  const st = stageDef(stage);
  return st.length / MARCH_SPEED + st.boss.bossSec;
}

// 1 面に涌ぶ敵の総数 (進む間すべて)。main.js と同じ涌び方 (最初の 1.2 秒、
// そのあとは waveGap ごと) で積分した物。「後ろの面ほど敵が多い」を
// 1 秒あたりの Rate だけでなく面の総数でも検査する (4 周目・回 113)。
// t は 足し算ではなく **番地から掛ける** (1.2 + w×gap): 足し算は丸めが
// 溜まって境界 (floor の切り上がり) がぶれる。検査の復元と同じ書き方。
export function stageEnemyTotal(stage) {
  const st = stageDef(stage);
  const marchT = st.length / MARCH_SPEED;
  let total = 0;
  for (let w = 0; ; w++) {
    const t = 1.2 + w * st.enemies.gap;
    if (t > marchT + 1e-9) break;
    total += waveCount(stage, t * MARCH_SPEED);
  }
  return total;
}