// stages.js - 面のデータ。node から読める ES module。
// 形は /work/NOTES.md の「面のデータの形」に従う。

export const STAGES = [
  {
    id: 1,
    place: 1,
    name: 'いちばんの みはりとう',
    start: 3,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 2 },
          { id: 't1r2', kind: 'gold', value: 3 },
          { id: 't1r3', kind: 'boss', value: 5 },
        ],
      },
    ],
    solution: ['t1r1', 't1r2', 't1r3'],
    fail: ['t1r3', 't1r1', 't1r2'],
  },
  {
    id: 2,
    place: 1,
    name: 'ふたごのみはりとう',
    start: 2,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 3 },
          { id: 't1r2', kind: 'gold', value: 4 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 5 },
          { id: 't2r2', kind: 'boss', value: 13 },
        ],
      },
    ],
    solution: ['t1r2', 't1r1', 't2r1', 't2r2'],
    fail: ['t1r1', 't1r2', 't2r1', 't2r2'],
  },
  {
    id: 3,
    place: 1,
    name: 'よんかいのみはりとう',
    start: 4,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 3 },
          { id: 't1r2', kind: 'gold', value: 2 },
          { id: 't1r3', kind: 'enemy', value: 6 },
          { id: 't1r4', kind: 'boss', value: 12 },
        ],
      },
    ],
    solution: ['t1r1', 't1r2', 't1r3', 't1r4'],
    fail: ['t1r3', 't1r1', 't1r2', 't1r4'],
  },
  {
    id: 4,
    place: 1,
    name: 'ごかいのみはりとう',
    start: 3,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 2 },
          { id: 't1r2', kind: 'gold', value: 3 },
          { id: 't1r3', kind: 'enemy', value: 4 },
          { id: 't1r4', kind: 'enemy', value: 5 },
          { id: 't1r5', kind: 'boss', value: 13 },
        ],
      },
    ],
    // 勝ち: 下から順に (3→5→8→12→17 で主 13)。壁は 2 つ:
    // 敵 2 のあと宝を取らずに敵 5 へ (ちょうど 5 で負ける)・
    // 敵 2+宝 だけの 8+5=13 で主へ (ちょうど 13 で負ける)。
    solution: ['t1r1', 't1r2', 't1r3', 't1r4', 't1r5'],
    fail: ['t1r1', 't1r4', 't1r2', 't1r3', 't1r5'],
  },
  {
    id: 5,
    place: 2,
    name: 'すなの いちば',
    start: 3,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'gold', value: 3 },
          { id: 't1r2', kind: 'enemy', value: 4 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 5 },
          { id: 't2r2', kind: 'minus', value: 3 },
          { id: 't2r3', kind: 'boss', value: 12 },
        ],
      },
    ],
    // 勝ち: 宝を先に取ってから敵 (3→6→10→15 で主 12)。わな −3 を敵の前に入ると
    // 7 になり主 12 と同じ数で負ける (入り方次第)。
    solution: ['t1r1', 't1r2', 't2r1', 't2r3'],
    fail: ['t1r2', 't1r1', 't2r1', 't2r3'],
  },
  {
    id: 6,
    place: 2,
    name: 'かぜの ろうじょう',
    start: 4,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'gold', value: 2 },
          { id: 't1r2', kind: 'enemy', value: 5 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 3 },
          { id: 't2r2', kind: 'minus', value: 5 },
          { id: 't2r3', kind: 'enemy', value: 6 },
          { id: 't2r4', kind: 'boss', value: 16 },
        ],
      },
    ],
    // 勝ち: 4→6→11→14→20 で主 16。わな −5 を敵のあとに入ると 15 になり
    // 主 16 に届かず負ける (入り方次第)。
    solution: ['t1r1', 't1r2', 't2r1', 't2r3', 't2r4'],
    fail: ['t1r2', 't1r1', 't2r1', 't2r3', 't2r4'],
  },
  {
    id: 7,
    place: 2,
    name: 'ほしずなの とう',
    start: 4,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 4 },
          { id: 't1r2', kind: 'minus', value: 4 },
          { id: 't1r3', kind: 'gold', value: 3 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 5 },
          { id: 't2r2', kind: 'boss', value: 10 },
        ],
      },
    ],
    // 勝ち: 宝を先に (4→7)、敵 4 (→11)、わな −4 (→7)、敵 5 (→12) で主 10。
    // わなを敵の前に入ると 3 になり敵 4 に負ける (入り方次第)。
    solution: ['t1r3', 't1r1', 't1r2', 't2r1', 't2r2'],
    fail: ['t1r1', 't1r3', 't1r2', 't2r1', 't2r2'],
  },
  {
    id: 8,
    place: 2,
    name: 'まよいの いちば',
    start: 5,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 6 },
          { id: 't1r2', kind: 'gold', value: 3 },
          { id: 't1r3', kind: 'minus', value: 2 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 5 },
          { id: 't2r2', kind: 'enemy', value: 7 },
          { id: 't2r3', kind: 'minus', value: 3 },
          { id: 't2r4', kind: 'boss', value: 16 },
        ],
      },
    ],
    // 勝ち: 宝を先に (5→8) → 敵 6 (→14) → わな −2 (→12) → 敵 5・敵 7 (→24) →
    // わな −3 (→21) → 主 16。敵 6 は始め 5 では勝てないので、弱い敵から叩く
    // 単純な手 A は 敵 6 に 5 で即敗北 (宝を先に取る考えが必要)。
    solution: ['t1r2', 't1r1', 't1r3', 't2r1', 't2r2', 't2r3', 't2r4'],
    fail: ['t1r1', 't1r2', 't1r3', 't2r1', 't2r2', 't2r3', 't2r4'],
  },
  {
    id: 9,
    place: 3,
    name: 'きのこの みさき',
    start: 4,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 3 },
          { id: 't1r2', kind: 'mul', value: 2 },
          { id: 't1r3', kind: 'enemy', value: 7 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'gold', value: 2 },
          { id: 't2r2', kind: 'enemy', value: 5 },
          { id: 't2r3', kind: 'enemy', value: 9 },
          { id: 't2r4', kind: 'boss', value: 35 },
        ],
      },
    ],
    // 勝ち: 敵 3 (4→7) → ×2 (→14) → 敵 7 (→21) → 宝 → 敵 → 主 35 (→37)。
    // ×2 を敵 3 の前に入ると 8 になり、敵を倒しても 34 で主 35 に届かず負ける
    // (かけ算にいつ入るかで勝ち負けが変わる)。手 A は 敵 7 に 7 で敗北。
    // 手 B は ×2 を先に取って 34 止まりで負ける。
    solution: ['t1r1', 't1r2', 't1r3', 't2r1', 't2r2', 't2r3', 't2r4'],
    fail: ['t1r2', 't1r1', 't1r3', 't2r1', 't2r2', 't2r3', 't2r4'],
  },
  {
    id: 10,
    place: 3,
    name: 'かさの ぶたい',
    start: 4,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'gold', value: 2 },
          { id: 't1r2', kind: 'enemy', value: 4 },
          { id: 't1r3', kind: 'enemy', value: 8 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 5 },
          { id: 't2r2', kind: 'mul', value: 2 },
          { id: 't2r3', kind: 'enemy', value: 6 },
        ],
      },
      {
        id: 't3',
        rooms: [
          { id: 't3r1', kind: 'enemy', value: 4 },
          { id: 't3r2', kind: 'boss', value: 59 },
        ],
      },
    ],
    // 3周目 (回 83): ×2 を 塔 2 の 最後 に しないと 主 に 届かない 面。
    // 勝ち: 宝 (4→6) → 敵 4 (→10) → 敵 8 (→18) → 敵 5 (→23) → 敵 6 (→29) →
    // ×2 (→58) → 敵 4 (→62) → 主 59。×2 を 敵 5 や 敵 6 の 前に入ると
    // 51〜56 止まりで主 59 に届かず負ける (かけ算にいつ入るかで勝ち負けが変わる)。
    // 塔 1 の 敵 4 は 始め 4 に 同数で、宝を先に取らないと入れない壁。
    // 手 A は 敵 4 に 4 で敗北。手 B は ×2 を先に取って 51 止まりで主 59 に敗北。
    solution: ['t1r1', 't1r2', 't1r3', 't2r1', 't2r3', 't2r2', 't3r1', 't3r2'],
    fail: ['t1r1', 't1r2', 't1r3', 't2r2', 't2r1', 't2r3', 't3r1', 't3r2'],
  },
  {
    id: 11,
    place: 3,
    name: 'つちくさの とう',
    start: 4,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'mul', value: 2 },
          { id: 't1r2', kind: 'enemy', value: 5 },
          { id: 't1r3', kind: 'enemy', value: 7 },
          { id: 't1r4', kind: 'gold', value: 2 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 6 },
          { id: 't2r2', kind: 'mul', value: 3 },
          { id: 't2r3', kind: 'enemy', value: 8 },
          { id: 't2r4', kind: 'boss', value: 90 },
        ],
      },
    ],
    // 3周目: かけ算が 2 つで 时机が 逆の面。「×2 は 早く (敵 5 の 壁の 前)、
    // ×3 は 遅く (敵 6 を 倒して から)」の 2 つの 決め事。
    // 勝ち: ×2 (4→8) → 敵 5 (→13) → 敵 7 (→20) → 宝 (→22) → 敵 6 (→28) →
    // ×3 (→84) → 敵 8 (→92) → 主 90。×3 を敵 6 の 前に入ると 80 止まりで
    // 主 90 に 届かず 負ける (入り方次第)。×2 を 敵 5 の 後に 入れると
    // 4 < 5 で 即敗北。
    // 手 A は 敵 5 に 4 で敗北。手 B は 宝→×2→敵… の あと ×3 を 先に 取って
    // 86 止まりで 主 90 に 敗北。
    solution: ['t1r1', 't1r2', 't1r3', 't1r4', 't2r1', 't2r2', 't2r3', 't2r4'],
    fail: ['t1r1', 't1r2', 't1r3', 't1r4', 't2r2', 't2r1', 't2r3', 't2r4'],
  },
  {
    id: 12,
    place: 3,
    name: 'きのこ おうさまの とう',
    start: 5,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 6 },
          { id: 't1r2', kind: 'gold', value: 3 },
          { id: 't1r3', kind: 'enemy', value: 9 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 10 },
          { id: 't2r2', kind: 'mul', value: 2 },
          { id: 't2r3', kind: 'enemy', value: 12 },
        ],
      },
      {
        id: 't3',
        rooms: [
          { id: 't3r1', kind: 'enemy', value: 16 },
          { id: 't3r2', kind: 'mul', value: 3 },
          { id: 't3r3', kind: 'boss', value: 270 },
        ],
      },
    ],
    // 3周目: 塔 1 の 敵 6 の 壁 (始め 5 では 勝てない) で 宝を 先に 取り、
    // ×2 (塔 2) と ×3 (塔 3) を どちらも「敵を 倒して から」入れる面。
    // 勝ち: 宝 (5→8) → 敵 6 (→14) → 敵 9 (→23) → 敵 10 (→33) → ×2 (→66) →
    // 敵 12 (→78) → 敵 16 (→94) → ×3 (→282) → 主 270。
    // ×2 または ×3 を 敵の 前に入ると 220 止まりで 主 270 に 届かず 負ける
    // (かけ算にいつ入るかで勝ち負けが変わる。2 個の かけ算 それぞれに 証あり)。
    // 手 A は 敵 6 に 5 で敗北。手 B は ×2・×3 を 先に 取って 220 止まりで 敗北。
    solution: ['t1r2', 't1r1', 't1r3', 't2r1', 't2r2', 't2r3', 't3r1', 't3r2', 't3r3'],
    fail: ['t1r2', 't1r1', 't1r3', 't2r2', 't2r1', 't2r3', 't3r2', 't3r1', 't3r3'],
  },
  {
    id: 13,
    place: 4,
    name: 'ゆきどけの とけいとう',
    start: 8,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 4 },
          { id: 't1r2', kind: 'enemy', value: 6 },
          { id: 't1r3', kind: 'div', value: 2 },
          { id: 't1r4', kind: 'gold', value: 2 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 15 },
          { id: 't2r2', kind: 'enemy', value: 16 },
        ],
      },
      {
        id: 't3',
        rooms: [
          { id: 't3r1', kind: 'gold', value: 3 },
          { id: 't3r2', kind: 'enemy', value: 5 },
          { id: 't3r3', kind: 'boss', value: 51 },
        ],
      },
    ],
    // 勝ち: ÷2 を小さいうちに済ませる (8→4) → 宝 (→6) → 敵 4 (→10) → 敵 6 (→16) →
    // 敵 15・敵 16 の壁を超えて (→47) 宝 → 敵 5 → 主 51 (→106)。
    // ÷2 を 2 番目に入れると 10 で割られて 5 になり、敵 15 の壁 (塔 2 に宝なし・
    // つなぎ場無し) を超えられない (入り方次第。証は 1 番目と 2 番目)。
    // 手 A は ÷2 を 3 番目に取って 9 になり、手 B は ÷2 を 4 番目に取って 10 で
    // どちらも 敵 15 の壁に敗北 (回 80: 勝てる順 8→3・でたらめ 2.8%→1.0%)。
    solution: ['t1r3', 't1r4', 't1r1', 't1r2', 't2r1', 't2r2', 't3r1', 't3r2', 't3r3'],
    fail: ['t1r4', 't1r3', 't1r1', 't1r2', 't2r1', 't2r2', 't3r1', 't3r2', 't3r3'],
  },
  {
    id: 14,
    place: 4,
    name: 'こおりの かかげい',
    start: 10,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 3 },
          { id: 't1r2', kind: 'enemy', value: 7 },
          { id: 't1r3', kind: 'div', value: 3 },
          { id: 't1r4', kind: 'gold', value: 2 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 9 },
          { id: 't2r2', kind: 'enemy', value: 12 },
          { id: 't2r3', kind: 'gold', value: 7 },
        ],
      },
      {
        id: 't3',
        rooms: [
          { id: 't3r1', kind: 'enemy', value: 6 },
          { id: 't3r2', kind: 'enemy', value: 12 },
          { id: 't3r3', kind: 'boss', value: 59 },
        ],
      },
    ],
    // 勝ち: ÷3 を小さいうちに済ませる (10→3) → 宝 (→5) → 敵 3 (→8) → 敵 7 (→15) →
    // 敵 9・敵 12 の壁を超えて宝 → 敵 6 → 敵 12 → 主 59 (→120)。
    // ÷3 を 2 番目に入れると 12 で割られて 4 になり、敵 7 に同じ数で敗北
    // (入り方次第。証は 1 番目と 2 番目)。主 59 は 勝ち筋の 61 を 2 だけ
    // 下回る所まで 引き締めた (回 80: 勝てる順 32→12・でたらめ 3.7%→1.4%)。
    // 手 A は ÷3 を 塔 1 の 3 番目に取って 6 になり 敵 9 に敗北。
    // 手 B は ÷3 を 4 番目 (宝・敵 3・敵 7 のあと) に取り 7 になり、塔 3 で
    // 主 59 に 56 までしか 届かず 敗北。
    solution: ['t1r3', 't1r4', 't1r1', 't1r2', 't2r1', 't2r2', 't2r3', 't3r1', 't3r2', 't3r3'],
    fail: ['t1r4', 't1r3', 't1r1', 't1r2', 't2r1', 't2r2', 't2r3', 't3r1', 't3r2', 't3r3'],
  },
  {
    id: 15,
    place: 4,
    name: 'ふゆの しろとけい',
    start: 8,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 12 },
          { id: 't1r2', kind: 'enemy', value: 9 },
          { id: 't1r3', kind: 'enemy', value: 11 },
          { id: 't1r4', kind: 'gold', value: 2 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'div', value: 2 },
          { id: 't2r2', kind: 'enemy', value: 15 },
          { id: 't2r3', kind: 'gold', value: 7 },
          { id: 't2r4', kind: 'enemy', value: 8 },
        ],
      },
      {
        id: 't3',
        rooms: [
          { id: 't3r1', kind: 'enemy', value: 30 },
          { id: 't3r2', kind: 'gold', value: 2 },
          { id: 't3r3', kind: 'boss', value: 79 },
        ],
      },
    ],
    // 勝ち: 塔 1 は宝を先に (8 は 9 に勝てない。宝 → 10 → 敵 9 → 敵 12 → 敵 11 で 42)、
    // 塔 2 で ÷2 を小さいうちに済ませる (42→21) → 敵 15 → 宝 → 敵 8 (→51) →
    // 敵 30 → 宝 → 主 79 (→162)。÷2 を 敵 15 のあと (6 番目) に入れると 57 で
    // 割られて 28 になり、主 79 に 75 までしか 届かず 敗北 (入り方次第。
    // 証は 5 番目と 6 番目)。回 80: 勝てる順 72→36・でたらめ 2.1%→1.0%。
    // 手 A は 敵 9 に 8 で即敗北。手 B は ÷2 を 8 番目 (敵や宝のあと) に取り 32 に
    // なり 主 79 に 65 までしか 届かず 敗北。
    solution: ['t1r4', 't1r2', 't1r1', 't1r3', 't2r1', 't2r2', 't2r3', 't2r4', 't3r1', 't3r2', 't3r3'],
    fail: ['t1r4', 't1r2', 't1r1', 't1r3', 't2r2', 't2r1', 't2r3', 't2r4', 't3r1', 't3r2', 't3r3'],
  },
  {
    id: 16,
    place: 4,
    name: 'ひょうがの さいご',
    start: 10,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 11 },
          { id: 't1r2', kind: 'enemy', value: 5 },
          { id: 't1r3', kind: 'div', value: 2 },
          { id: 't1r4', kind: 'gold', value: 2 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 23 },
          { id: 't2r2', kind: 'gold', value: 3 },
        ],
      },
      {
        id: 't3',
        rooms: [
          { id: 't3r1', kind: 'enemy', value: 13 },
          { id: 't3r2', kind: 'enemy', value: 8 },
          { id: 't3r3', kind: 'boss', value: 60 },
        ],
      },
    ],
    // 勝ち: ÷2 を小さいうちに済ませる (10→5) → 宝 (→7) → 敵 5 (→12) → 敵 11 (→23) →
    // 宝 (→26) → 敵 23 の壁を超えて (→49) 敵 13 → 敵 8 → 主 60 (→130)。
    // ÷2 を 2 番目に入れると 12 で割られて 6 になり、敵 11 に同じ数で敗北
    // (入り方次第。証は 1 番目と 2 番目)。回 80: 勝てる順 8→3・でたらめ 2.8%→1.0%。
    // 手 A は ÷2 を 3 番目に取って 13 になり、手 B は ÷2 を 4 番目に取って 14 で
    // どちらも 敵 23 の壁に敗北。
    solution: ['t1r3', 't1r4', 't1r2', 't1r1', 't2r2', 't2r1', 't3r1', 't3r2', 't3r3'],
    fail: ['t1r4', 't1r3', 't1r2', 't1r1', 't2r2', 't2r1', 't3r1', 't3r2', 't3r3'],
  },
  {
    id: 17,
    place: 5,
    name: 'くものはしの しろ',
    start: 4,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'gold', value: 3 },
          { id: 't1r2', kind: 'enemy', value: 5 },
          { id: 't1r3', kind: 'enemy', value: 8 },
          { id: 't1r4', kind: 'mul', value: 2 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 12 },
          { id: 't2r2', kind: 'gold', value: 5 },
          { id: 't2r3', kind: 'enemy', value: 15 },
          { id: 't2r4', kind: 'minus', value: 20 },
        ],
      },
      {
        id: 't3',
        rooms: [
          { id: 't3r1', kind: 'enemy', value: 20 },
          { id: 't3r2', kind: 'minus', value: 10 },
          { id: 't3r3', kind: 'div', value: 2 },
          { id: 't3r4', kind: 'enemy', value: 75 },
          { id: 't3r5', kind: 'boss', value: 65 },
        ],
      },
    ],
    // 勝ち: 敵を倒して数を増やしてから ×2 に入る (宝 → 敵 5 → 敵 8 → ×2 で 40)。
    // 塔 2 のわな −20 は必ず入る (72 → 52)。最後の塔ではわな −10・÷2・敵 75 の壁を
    // **避けて** 敵 20 → 主 65 へ (52 → 72 → 137)。×2 を敵の前に取ると 56 止まりで
    // 主 65 に届かず負ける (かけ算の入り方次第)。わなを主の前に入ると 62 で主 65 に
    // 届かず負ける。敵 75 は 72 を超えないので入ると必ず負ける (避ける壁)。
    // 引き算・割り算は「入るか避けるか」で勝ち負けが変わる。
    // 手 A は 敵 5 に 4 で即敗北。手 B は ×2 を先に取って 敵を倒しても 59 止まり、
    // ÷2 を拾って 29 で主 65 に敗北。
    solution: ['t1r1', 't1r2', 't1r3', 't1r4', 't2r1', 't2r2', 't2r3', 't2r4', 't3r1', 't3r5'],
    fail: ['t1r2', 't1r1', 't1r3', 't1r4', 't2r1', 't2r2', 't2r3', 't2r4', 't3r1', 't3r5'],
  },
  {
    id: 18,
    place: 5,
    name: 'ゆうひのかさなり',
    start: 8,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 3 },
          { id: 't1r2', kind: 'div', value: 2 },
          { id: 't1r3', kind: 'gold', value: 5 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 11 },
          { id: 't2r2', kind: 'gold', value: 4 },
          { id: 't2r3', kind: 'mul', value: 2 },
        ],
      },
      {
        id: 't3',
        rooms: [
          { id: 't3r1', kind: 'enemy', value: 18 },
          { id: 't3r2', kind: 'minus', value: 15 },
          { id: 't3r3', kind: 'enemy', value: 6 },
        ],
      },
      {
        id: 't4',
        rooms: [
          { id: 't4r1', kind: 'enemy', value: 20 },
          { id: 't4r2', kind: 'minus', value: 12 },
          { id: 't4r3', kind: 'div', value: 3 },
          { id: 't4r4', kind: 'enemy', value: 85 },
          { id: 't4r5', kind: 'boss', value: 80 },
        ],
      },
    ],
    // 勝ち: ÷2 を小さいうちに済ませる (8 → 4) → 敵 3 → 宝 → 敵 11 → 宝 → ×2 (→54)
    // → 敵 6 → 敵 18 → わな −15 → 敵 20 → 主 80 (→163)。÷2 を敵のあとに入ると
    // 敵 11 の壁 (塔 1 に宝なし・つなぎ場無し) を超えられない (割り算の入り方次第)。
    // 最後の塔では わな −12・÷3・敵 85 の壁を**避けて** 敵 20 → 主 80 へ
    // (63 → 83 → 163)。わなを主の前に入ると 71 で主 80 に届かず負ける。÷3 を主の
    // 前に入ると 27 で届かず負ける。敵 85 は 83 を超えないので入ると必ず負ける。
    // ×2 を早く取ると 68 で主 80 に届かず負ける (かけ算の入り方次第)。
    // 手 A は 敵 3 のあと ÷2・宝を低く拾って 敵 11 に 10 で敗北。手 B は ÷2 を塔 1 で
    // 先に拾って (8)、÷3 も拾って 21 で主 80 に敗北。
    solution: ['t1r2', 't1r1', 't1r3', 't2r1', 't2r2', 't2r3', 't3r3', 't3r1', 't3r2', 't4r1', 't4r5'],
    fail: ['t1r1', 't1r2', 't1r3', 't2r1', 't2r2', 't2r3', 't3r3', 't3r1', 't3r2', 't4r1', 't4r5'],
  },
  {
    id: 19,
    place: 5,
    name: 'ほしぞらの とびいど',
    start: 5,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 6 },
          { id: 't1r2', kind: 'gold', value: 4 },
          { id: 't1r3', kind: 'mul', value: 3 },
          { id: 't1r4', kind: 'enemy', value: 7 },
          { id: 't1r5', kind: 'gold', value: 2 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 14 },
          { id: 't2r2', kind: 'gold', value: 5 },
          { id: 't2r3', kind: 'enemy', value: 18 },
          { id: 't2r4', kind: 'gold', value: 3 },
        ],
      },
      {
        id: 't3',
        rooms: [
          { id: 't3r1', kind: 'enemy', value: 25 },
          { id: 't3r2', kind: 'div', value: 2 },
          { id: 't3r3', kind: 'minus', value: 60 },
          { id: 't3r4', kind: 'enemy', value: 140 },
          { id: 't3r5', kind: 'boss', value: 130 },
        ],
      },
    ],
    // 勝ち: 敵を倒して数を増やしてから ×3 に入る (宝・宝 → 敵 6 → 敵 7 → ×3 で 72)。
    // 最後の塔では わな −60・÷2・敵 140 の壁を**避けて** 敵 25 → 主 130 へ
    // (112 → 137 → 267)。×3 を敵の前に取ると 107 止まりで主 130 に届かず負ける
    // (かけ算の入り方次第)。わなを主の前に入ると 77 で、÷2 を主の前に入ると 68 で、
    // どちらも主 130 に届かず負ける (「入るか避けるか」で勝ち負けが変わる)。
    // 敵 140 は 137 を超えないので入ると必ず負ける (避ける壁)。
    // 手 A は 敵 6 に 5 で即敗北。手 B は ×3 を先に取って 敵 25 のあと 111、
    // ÷2 を拾って 55 で主 130 に敗北。
    solution: ['t1r2', 't1r5', 't1r1', 't1r4', 't1r3', 't2r1', 't2r2', 't2r4', 't2r3', 't3r1', 't3r5'],
    fail: ['t1r1', 't1r2', 't1r5', 't1r4', 't1r3', 't2r1', 't2r2', 't2r4', 't2r3', 't3r1', 't3r5'],
  },
  {
    id: 20,
    place: 5,
    name: 'くもくずれの おしろ',
    start: 6,
    towers: [
      {
        id: 't1',
        rooms: [
          { id: 't1r1', kind: 'enemy', value: 7 },
          { id: 't1r2', kind: 'gold', value: 5 },
          { id: 't1r3', kind: 'mul', value: 2 },
          { id: 't1r4', kind: 'enemy', value: 9 },
        ],
      },
      {
        id: 't2',
        rooms: [
          { id: 't2r1', kind: 'enemy', value: 16 },
          { id: 't2r2', kind: 'gold', value: 6 },
          { id: 't2r3', kind: 'enemy', value: 20 },
          { id: 't2r4', kind: 'div', value: 3 },
        ],
      },
      {
        id: 't3',
        rooms: [
          { id: 't3r1', kind: 'enemy', value: 30 },
          { id: 't3r2', kind: 'gold', value: 8 },
        ],
      },
      {
        id: 't4',
        rooms: [
          { id: 't4r1', kind: 'enemy', value: 40 },
          { id: 't4r2', kind: 'minus', value: 30 },
          { id: 't4r3', kind: 'div', value: 2 },
          { id: 't4r4', kind: 'boss', value: 135 },
        ],
      },
    ],
    // 勝ち: 敵を倒して数を増やしてから ×2 に入る (宝 → 敵 7 → 敵 9 → ×2 で 54)。
    // 塔 2 では ÷3 を小さいうちに済ませる (54 → 18) → 敵 16 → 宝 → 敵 20。
    // 塔 3: 敵 30 → 宝。最後の塔では わな −30・÷2 を**避けて** 敵 40 → 主 135 へ
    // (98 → 138 → 273)。÷3 を敵のあとに入ると 96 → 32 になり、敵 30 を超えても
    // 敵 40 を 70 で超えて 108 止まりで主 135 に届かず負ける (割り算の入り方次第)。
    // わなを主の前に入ると 108 で、÷2 を主の前に入ると 69 で、どちらも主 135 に
    // 届かず負ける (「入るか避けるか」で勝ち負けが変わる)。×2 を早く取ると
    // 敵 16 の壁 (12) を超えられない (かけ算の入り方次第)。
    // 手 A は 敵 7 に 6 で即敗北。手 B は ÷3・÷2 を拾って 52 止まりで主 135 に敗北。
    solution: ['t1r2', 't1r1', 't1r4', 't1r3', 't2r4', 't2r1', 't2r2', 't2r3', 't3r1', 't3r2', 't4r1', 't4r4'],
    fail: ['t1r1', 't1r2', 't1r4', 't1r3', 't2r4', 't2r1', 't2r2', 't2r3', 't3r1', 't3r2', 't4r1', 't4r4'],
  },
];
