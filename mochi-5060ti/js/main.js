/* main.js — ころころ鏡もち の状態・入力・ループ・点検の口
   遊びの決まりは /work/spec/RULES.md。
   第2回: 落とす操作と物理 (matter.js)・次のもち・初 2 回ときなこ玉。
   第3回: くっつき (同番号の合体)・連続の倍・点。
   第4回: 終わり (線の上 2 秒で gameOver)・終わりの画面・Enter/クリックでもう一度。
   第5回: 終わり判定をもちごとに直した (線の上 2 秒は 1 つのもちの続けている時間)。
   第6回: 鏡もちは ふくらむ (0.6 秒) → 弧 (0.9 秒) → お供えの台へ。紙ふぶき 40 粒と
   「鏡もち できた!」も RULES.md 5・8 のとおり。台は三方 (右 x940〜1256・y300〜700)。
   第11回: 手ごたえの絵 (RULES.md 8) — くっつきはね 0.7→1.12→1・粉 8 粒・
   点が上へ消える・強い当たり 0.92 倍につぶれ・しゃもじ 15 度。全部絵だけで、
   計算の半径と遊びと点検の口は変えない。
   第12回: 2 倍から「N れんぞく」を くっついた場所の近くに 0.8 秒 (RULES.md 8)。
   鏡もちは第6回のまま (ふくらみ 0.6 秒 → 弧 0.9 秒 → 台・紙ふぶき 40 粒・
   「鏡もち できた!」1.5 秒・その間も遊びは止めない)。
   第13回: 音 (RULES.md 8) — js/sound.js で 8 つの音を全部 WebAudio が作る。
   落とす・当たる・くっつく (番号ごとに 1 音ずつ高い)・連続は 3 度高く重ねる・
   鏡もちは太鼓 2 回と鈴・線の上は「コッ」0.5 秒ごと・終わりは低い和音・
   M で消す・出す。遊び・数値・点検の口は変えない。
   第14回: おしながき (RULES.md 1) — 左 x24〜340・y150〜700 に 縦 5 × 横 2 の
   四角い札 10 枚 (名前と小さい絵)。draw.js の drawMenu を render に足しただけで、
   遊び・数値・点検の口は変えない。
   第19回: 遊びの間の BGM — 自分で作った 8 小節のくり返しを Sound.bgmTick で
   フレームごとに予約する (小さい音・M で一緒に消える)。終わりでは止まる。
   第20回: 指でも遊べる (RULES.md 2) — 指はその x へすぐ動き、離して落とす。
   始める・もう一度の 1 回では落とさない (クリックと同じ)。遊び・数値・点検の口は変えない。
   第21回: くっつく瞬間の気持ちよさ — まわりのもちの小さなゆれ (絵だけ)・
   粉の動き (うしろで減速・しぼむ・消える)・粉の雲の輪 (拡大して消す)。音の重なりは
   js/sound.js (「ぷに」の下に小さい低音)。もちの計算の数値は変えていない。
   第22回: 台の飾り — 1 つ供えるたびに台のまわりが少しずつお正月らしくなる
   (しで・扇・梅・提灯・注連縄・門松の 6 まで。draw.js の drawStandDecor を
   render に足しただけ)。明るさの決まりは守る (白は紙の小さい所だけ)。
   第23回: 終わりの画面にこの回の記録 (一番長い連続・落とした数・作ったもちの
   種類) を足した。終わりの時、箱の中のもちが下から順に 1 つずつ少しはずむ
   (1.2 秒。RULES.md 8)。どちらも絵と表示だけで、遊び・数値・点検の口は変えない。
   第31回 (この 2 つの 2 周目): 終わりの札を少し大きくして「この回の記録」を
   独立のくくりにした (区切り線・行ごとの記録・作った種類の小さい絵)。はずみは
   1 つずつのはずみの前に しゃがみ (縦つぶれ) を足し、はねの途中は稍のびて
   「ちからをためてはねる」波が見やすくなった。どちらも絵と表示だけで、
   遊び・数値・点検の口は変えない。
   第39回 (この 2 つの 3 周目): 記録を「記録カード」にした (draw.js — うすく
   暗い panel の内に 左に名前・右に数)。点が 前の さいこう より高かった回には
   「しんきろく!」の札を足した。はずみには 着地の粉 (着地時に床で稍拡大して
   消える輪) と、はねている間の 影としぼみ (影が稍小さくなる) を足した。
   どちらも絵と表示だけで、遊び・数値・点検の口は変えない。
   第37回 (くっつく瞬間の気持ちよさの 3 周目): まわりのもちのゆれの波が
   もちを稍「動かす」 — 伝わり方向への小さな位置のゆれ (〜4px) と稍の揺れ
   (〜3°) を足した。前は軸に沿ってつぶれるだけだったが、動きとして見える。
   絵だけで、物理・getState・計算の半径は変えない。
   第45回 (くっつく瞬間の気持ちよさの 4 周目): 粉の動きを磨いた — 粉はちいさな
   輪から生まれる (一点からではない)、浮いている間に横へゆらゆら (减速するほど
   强くなる)、速い粒の尾は 2 段のしっぽ (とがる)。粒の数は 8 のまま (RULES.md 8)。
   絵だけで、物理・getState・計算の半径は変えない。
   第53回 (くっつく瞬間の気持ちよさの 5 周目): ゆれの波が番号ごとに重くなる —
   合体したもちが大きいほど、まわりのゆれ (つぶれ・位置・揺れ) が大きい。
   3+3 は従来どおり、9+9 は 1.48 倍 (鏡もちは 1.5 まで)。波の速さ・長さ・
   届く距離は変えない。絵だけで、物理・getState・計算の半径は変えない。
   第55回 (終わりの記録と箱のはずみの 5 周目): 記録カードの小さい絵を木の盆に
   載せ、panel の角落ち (角判) を足した。はずみは はねの高さをサイズで
   (小さいほど高い)・横向きの稍の揺れ・着地の稍 longer な おさまると揺れ・
   着地の粉のもう 1 対を足した。絵と表示だけで、遊び・数値・点検の口は変えない。
   第79回 (この 2 つの 8 周目): 記録の数を うす木の小さい札 (116×30) に載せて
   墨の字にした (draw.js — 第76回の教訓: 受けの付いた札は 浮いた字より 読める)。
   はずみは しゃがみの深さをサイズで (重いほど深く)・2 回目のはねの着地にも
   粉 (BOUNCE_DUST2 は第71回の定義なのに 使われていなかった — 完成させた)。
   絵と表示だけで、遊び・数値・点検の口は変えない。
   第95回 (この 2 つの 10 周目): 終わりのはずみ — 1 回目と 2 回目 の 着地に
   インパクトの 輪 (床に 沿った うすい 茶の 横に 平たい 輪が 広がる。RIPPLE_MS)。
   記録の 「作ったもち」 は 「N / 8 種類」に (集まりの 目標。札は 150 に)。 
   絵と表示だけで、遊び・数値・点検の口は変えない。 */
'use strict';

(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  Draw.fit(canvas);
  window.addEventListener('resize', () => Draw.fit(canvas));
  // 端末を回した时也 fit する (resize が遅い環境がある。第28回)
  window.addEventListener('orientationchange', () => Draw.fit(canvas));

  // ---- 決まりの数 (RULES.md 2・4) ----
  const STEP = 1000 / 60;      // 1/60 秒ずつ進める
  const MAX_STEPS = 5;         // 1 コマで進めるのは 5 回まで
  const MOVE_SPEED = 480;      // ←→ で 1 秒に 480
  const RESPAWN_MS = 500;      // 落とした後 0.5 秒で次が手に出る
  const CHAIN_MS = 800;        // 前にくっついてから 0.8 秒以内なら連続
  // できた時の点 (RULES.md 3 の表。1 番は点なし)
  const MERGE_SCORE = { 2: 5, 3: 10, 4: 20, 5: 30, 6: 50, 7: 80, 8: 120, 9: 200 };
  const KAGAMI_BASE = 300;     // 鏡もちは 300×倍 + 500 (500 は倍にしない)
  const KAGAMI_EXTRA = 500;
  const LINE_STEP = 28;        // 供えるたびに線が 28 下がる (y が大きくなる。6 回まで)
  const LINE_MAX = 448;

  // ---- 状態 (RULES.md 9 の getState に対応させる) ----
  const state = {
    phase: 'title',            // 'title' | 'play' | 'gameOver'
    score: 0,
    best: loadBest(),
    kagami: 0,                 // 供えた数
    lineY: Draw.LINE0,         // 線の今の y (始め 280)
    mochi: [],                 // 箱の中 { id, stage, x, y, r, angle, body }
    cur: { stage: 2, x: (Draw.BOX.left + Draw.BOX.right) / 2 }, // 手に持つもち (きなこ玉)
    next: { stage: 2 },        // 次のもち (最初ときなこ玉)
    chain: 1,                  // 連続の倍
    over: 0,                   // 線の上にいた一番長い秒
    drops: 0,
    merges: 0,
    last: null,                // { stage, chain, add }
    nextId: 1,
  };
  let lastMergeAt = -1e9;      // 前にくっついた時刻 (ms)
  let lineDrops = 0;           // 線を下げた回数 (6 回まで)
  let maxStage = 0;            // 一番大きい番号 (終わりの画面で使う)
  let maxChain = 0;            // 一番長い連続 (第23回。終わりの画面の記録に使う)
  let newBest = false;         // この回の点が 前の さいこう より高かったか (第39回。表示だけ)
  let overAt = 0;              // 終わりになった時刻 (第71回。札の数のくり上がりの基準。表示だけ)
  const madeStages = new Set(); // 作ったもちの種類 (合体で出た番号。第23回)
  let dangerMs = 0;            // いま 線の上に一番長くいるもちの時間 (ms。赤い線の表示用)
  const bodyIndex = new Map(); // body.id → mochi の記録

  // ---- 手ごたえの絵 (RULES.md 8。すべて絵だけで、計算の半径と遊びは変えない) ----
  const MERGE_POP_MS = 250;    // くっつき: 0.7 → 1.12 → 1 倍 (0.25 秒)
  const SQUASH_MS = 120;       // 強く当たった時: 0.92 倍につぶれる (0.12 秒)
  const STRONG_HIT = 6;        // 「強い当たり」の しきい値 (相対速さ px/コマ)
  const POPUP_MS = 800;        // 点が上へ 0.8 秒で消える
  const TILT_MS = 120;         // しゃもじ: 0.12 秒 15 度かたむいて戻る
  const TILT_RAD = 15 * Math.PI / 180;
  const WOBBLE_MS = 380;       // まわりのもちのゆれ (絵だけ。第21回)
  const WOBBLE_SPEED = 1500;   // ゆれの波の速さ (px/秒。第29回: 遠いもちほど遅れてゆれる)
  const BOUNCE_TOTAL = 1200;   // 終わりの箱のはずみ: 全体 1.2 秒 (RULES.md 8。第23回)
  // 第71回 (7 周目): 1 体を「2 回 bounce」にした — しゃがみ → 1 回目のはね →
  // 稍沈む → 小さい 2 回目のはね → おさまる = 500ms/体 (前は 70+260+170=500)。
  // 全体 1.2 秒之内は変わらない (間隔あけの式も同じ 700/(n-1))。
  const BOUNCE_CROUCH = 60;    // はずみの前のしゃがみ (縦つぶれ。第31回。第71回: 稍短く)
  const BOUNCE_MS = 180;       // 1 回目のはね (少しだけ。第71回)
  const BOUNCE_DUST = 240;     // 着地の粉 (第39回。着地からこの長さで消える。絵だけ)
  const BOUNCE_SETTLE1 = 60;   // 1 回目の着地のおさまる (稍沈む。第71回)
  const BOUNCE_MS2 = 110;      // 2 回目の小さいはね (1 回目のはねの 35% の高さ。第71回)
  const BOUNCE_DUST2 = 160;    // 2 回目のはずみの粉 (稍小さい。第71回)
  const BOUNCE_SETTLE = 90;    // 最後のおさまる (沈みと揺れ。第47回・第55回。第71回)
  const RIPPLE_MS = 340;       // 終わりのはずみ: 着地の インパクトの 輪 (第95回・10 周目。絵だけ)
  const BOUNCE_ONE = BOUNCE_CROUCH + BOUNCE_MS + BOUNCE_SETTLE1 + BOUNCE_MS2 + BOUNCE_SETTLE; // 500
  const WOBBLE_R = 240;        // くっついた場所からこの距離之内のもちがゆれる
  const PUFF_MS = 320;         // 粉の雲の輪 (拡大して消える。絵だけ。第21回)
  const DUST_MS = 420;         // 新しいもちに粉がまとう長さ (第69回・7 周目。絵だけ)
  const puffs = [];            // 粉の雲の輪 { x, y, t0 }
  const powder = [];           // くっつく時の粉 8 粒
  const popups = [];           // 上へ消える点の字 { x, y, str, t0 }
  const chainPops = [];        // 「N れんぞく」(くっついた場所の近く・0.8 秒。RULES.md 8)
  // 第36回: 点の字と「N れんぞく」の 薄くする式。前半 55% (0.44 秒) は 完全不透明、
  //そのあとの 0.36 秒で 0 へ — 「0.8 秒で消える」(RULES.md 8) のまま、読める時間が長くなった
  // (4-kagami.png で +800 が 白もちの上に かすんで読めなかった のが直し)。
  function popAlpha(k) {
    return k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
  }
  let spat = null;             // しゃもじのかたむき { x, stage, t0 }
  let lastHitAt = -1e9;        // 「ぽと」の音の間隔 (同じコマの複数接触で重ねない)
  let lastKokAt = 0;           // 「コッ」の音の前回 (線の上に 0.5 秒から 0.5 秒ごと)
  // 第42回 (危ない線 4 周目): 「コッ」と同じ 0.5 秒ごとの目盛り。残りの秒の 字が
  //稍 大きくはねる (pop) のと この目盛りの時刻で timing を合わせる (絵だけ)
  let dangerTickN = -1;        // いまの 0.5 秒ごとの目盛り (危なく無い時は -1 に戻す)
  let dangerPopAt = -1e9;      // 直近の はねの時刻 (ms)
  // 第50回 (危ない線 5 周目): 線が もちに 押されて たわむ (絵だけ) と、
  // 落ち着いたら 赤が 0.25 秒で フェードアウト (絵だけ。遊び・数値・点検の口は変えない)
  let dangerPressX = 640;      // 線に 押しているもちの x (線の上に一番長くいる物)
  let dangerLastUrg = 0;       // 直近の 危なさ (0〜1。たわみとフェードの色に使う)
  let dangerEndAt = -1e9;      // 危なさが 終わった時刻 (フェードアウトの始まり)
  let dangerWas = false;       // 直前まで 危なかったか
  let dangerCreak1 = false;    // 第7回: ひび が入った時 (u>0.5) の「ぎ」を 鳴らしたか
  let dangerCreak2 = false;    // 第7回: ひび が 広がった時 (u>0.62) の「ぎ」を 鳴らしたか
  let dangerCreak3 = false;    // 第10回: ひびが 裂け目に なる時 (u>0.8) の 3 番目の「ぎ」
  const DANGER_FADE_MS = 250;  // 落ち着き後の フェードアウトの長さ (絵だけ)

  // ---- 鏡もちはこ (RULES.md 5: 0.6 秒ふくらんで 0.9 秒の弧で台へ。絵だけで遊びは止めない) ----
  const FLIGHT_INFLATE = 600;
  const FLIGHT_FLY = 900;
  const flights = [];          // { x0, y0, tx, ty, t0 }
  const confetti = [];         // 紙ふぶき 40 粒 (RULES.md 8)
  let landedCount = 0;         // 台に着いた鏡もちはこの数 (6 個まで並べる)
  let msgUntil = 0;            // 「鏡もち できた!」を表示する終わり (1.5 秒)
  let decorPrevK = 0;          // 台の飾りの前回の供えた数 (第30回)
  let decorAt = -1e9;          // 飾りが 1 つ増えた時刻 (第30回: うすく現れる 0.5 秒)

  let handX = (Draw.BOX.left + Draw.BOX.right) / 2; // 手の x (マウスとキーで動く)
  let respawnAt = 0;           // 次のもちが手に出る時刻 (ms)
  let nowMs = 0;               // 一番近い rAF の時刻
  const keys = { left: false, right: false };

  function loadBest() {
    try { return Number(localStorage.getItem('korokoro.best')) || 0; }
    catch (e) { return 0; }
  }

  // ---- 物理 (matter.js。RULES.md 4 のとおりに作る) ----
  const engine = Matter.Engine.create();
  engine.gravity.y = 1.5;
  engine.gravity.scale = 0.001;

  const STATIC_OPTS = { isStatic: true, friction: 0.05, restitution: 0 };
  const WALL_TOP = Draw.WALL_TOP - 1000;   // 壁は見えない所まで上へ 1000 続ける
  const WALL_BOTTOM = Draw.BOX.floor + 200;
  Matter.Composite.add(engine.world, [
    // 床 (上端 y=640・厚さ 200)
    Matter.Bodies.rectangle(640, Draw.BOX.floor + 100, 550 + 400, 200, STATIC_OPTS),
    // 左の壁 (内側 x=365)
    Matter.Bodies.rectangle(
      Draw.BOX.left - 100, (WALL_TOP + WALL_BOTTOM) / 2,
      200, WALL_BOTTOM - WALL_TOP, STATIC_OPTS),
    // 右の壁 (内側 x=915)
    Matter.Bodies.rectangle(
      Draw.BOX.right + 100, (WALL_TOP + WALL_BOTTOM) / 2,
      200, WALL_BOTTOM - WALL_TOP, STATIC_OPTS),
  ]);

  function makeBody(stage, x, y) {
    return Matter.Bodies.circle(x, y, Draw.RADII[stage], {
      friction: 0.05,
      frictionStatic: 0.1,
      frictionAir: 0.005,
      restitution: 0.12,
      density: 0.001,
    });
  }

  // ---- くっつき (RULES.md 4)。collisionStart と collisionActive の両方を見る ----
  const pendingPairs = [];    // Engine.update の後に処理する
  function collectPairs(pairs, isStart) {
    for (const p of pairs) {
      const a = bodyIndex.get(p.bodyA.id);
      const b = bodyIndex.get(p.bodyB.id);
      // 触れたら touched (床・壁・ほかのもちのどれか。落ちている途中は数えない。RULES.md 6)
      if (a) a.touched = true;
      if (b) b.touched = true;
      // 強く当たった時: 当たった向きに 0.92 倍につぶれる (絵だけ。RULES.md 8)。
      // collisionStart の時だけ見る (寝ている接触で繰り返しつぶれないように)
      if (isStart) {
        const n = (p.collision && p.collision.normal) || { x: 0, y: 1 };
        const rvx = p.bodyA.velocity.x - p.bodyB.velocity.x;
        const rvy = p.bodyA.velocity.y - p.bodyB.velocity.y;
        if (Math.abs(rvx * n.x + rvy * n.y) > STRONG_HIT) {
          const ang = Math.atan2(n.y, n.x);
          if (a) a.squash = { t0: nowMs, ang };
          if (b) b.squash = { t0: nowMs, ang };
          // 低い「ぽと」0.05 秒・小さく (RULES.md 8)。間隔 80ms をあけて重ねない
          if (nowMs - lastHitAt > 80) { lastHitAt = nowMs; Sound.hit(); }
        }
      }
      if (a && b && a.stage === b.stage) pendingPairs.push([a, b]);
    }
  }
  Matter.Events.on(engine, 'collisionStart', (e) => collectPairs(e.pairs, true));
  Matter.Events.on(engine, 'collisionActive', (e) => collectPairs(e.pairs, false));

  function removeMochi(rec) {
    Matter.Composite.remove(engine.world, rec.body);
    bodyIndex.delete(rec.body.id);
    const i = state.mochi.indexOf(rec);
    if (i >= 0) state.mochi.splice(i, 1);
  }

  function addMochi(stage, x, y, body) {
    Matter.Composite.add(engine.world, body);
    const rec = { id: state.nextId++, stage, x, y, r: Draw.RADII[stage], angle: 0, touched: false, aboveMs: 0, body };
    bodyIndex.set(body.id, rec);
    state.mochi.push(rec);
    if (stage > maxStage) maxStage = stage;
    return rec;
  }

  // 消すのと出すのは Engine.update が終わった後 (RULES.md 4)
  function processMerges() {
    if (!pendingPairs.length) return;
    const used = new Set(); // 1 つのもちは、先に触れた相手とだけくっつく
    for (const [a, b] of pendingPairs) {
      if (used.has(a.body.id) || used.has(b.body.id)) continue;
      if (a.stage !== b.stage) continue;
      used.add(a.body.id);
      used.add(b.body.id);
      // 連続 (0.8 秒以内なら 2・3・4・5 倍まで)
      if (nowMs - lastMergeAt <= CHAIN_MS) state.chain = Math.min(state.chain + 1, 5);
      else state.chain = 1;
      lastMergeAt = nowMs;
      const stage = a.stage + 1;
      if (state.chain > maxChain) maxChain = state.chain; // 一番長い連続 (第23回)
      madeStages.add(stage); // 作ったもちの種類 (第23回)
      removeMochi(a);
      removeMochi(b);
      state.merges++;
      const fx = (a.x + b.x) / 2;
      const fy = (a.y + b.y) / 2;
      let add;
      let rec = null;
      if (stage === 10) {
        // 鏡もちは箱に残らない。点・供えた数・線はくっついた時にすぐ変える (RULES.md 5)
        add = KAGAMI_BASE * state.chain + KAGAMI_EXTRA;
        state.kagami++;
        if (lineDrops < 6) {
          lineDrops++;
          state.lineY = Math.min(LINE_MAX, state.lineY + LINE_STEP);
        }
        // 飛ぶ絵: ふくらむ → 弧 → 台へ (getState の mochi には入れない)
        const tp = Draw.standSlot(state.kagami - 1);
        flights.push({ x0: fx, y0: fy, tx: tp.x, ty: tp.y, t0: nowMs });
        spawnConfetti(fx, fy);
        msgUntil = nowMs + 1500;
      } else {
        add = MERGE_SCORE[stage] * state.chain;
        // 真ん中の場所に 1 つ大きい番号。速さは 2 つの平均。半径は 3 の表
        const body = makeBody(stage, fx, fy);
        Matter.Body.setVelocity(body, {
          x: (a.body.velocity.x + b.body.velocity.x) / 2,
          y: (a.body.velocity.y + b.body.velocity.y) / 2,
        });
        rec = addMochi(stage, body.position.x, body.position.y, body);
        rec.popAt = nowMs; // 0.7 → 1.12 → 1 倍 (絵だけ。RULES.md 8)
        // 第69回 (7 周目): 散る粉と 一緒に、新しいもちの表面に 粉が稍つく
        // (絵だけ。粉の粒の数は 8 のまま。物理と getState は 変えない)
        rec.dustAt = nowMs;
      }
      // 粉 8 粒と、上へ消える点の字 (RULES.md 8)
      spawnPowder(fx, fy);
      spawnPuff(fx, fy);
      // まわりのもちの小さなゆれ (絵だけ。物理の数値は変えない。第21回)
      // 第29回 (2 周目): ゆれを「波」にした — くっついた場所から外へ伝わり、
      // 遠いもちほど delay して、伝ってきた向き (ang) に沿してつぶれる
      // 第53回 (5 周目): 波が番号ごとに重くなる — 合体したもちが大きいほど
      // 振幅が大きい (3 番は 1.0 のまま・9 番 1.48・鏡もちは 1.5 まで)。
      // つぶれ・位置のゆれ・揺れはすべて amp から計算されるので、一緒に重くなる。
      // 波の速さ (WOBBLE_SPEED)・長さ (WOBBLE_MS)・届く距離 (WOBBLE_R) は
      // 従来どおり — 数値は変えず、振幅だけ。絵だけで物理と getState は不変
      const wobBoost = Math.min(1.5, 1 + 0.08 * Math.max(0, stage - 3));
      for (const m of state.mochi) {
        if (m === rec) continue;
        const d = Math.hypot(m.x - fx, m.y - fy);
        if (d < WOBBLE_R) {
          m.wobble = {
            t0: nowMs,
            delay: (d / WOBBLE_SPEED) * 1000,
            ang: Math.atan2(m.y - fy, m.x - fx),
            amp: (0.02 + 0.045 * (1 - d / WOBBLE_R)) * wobBoost,
          };
        }
      }
      popups.push({ x: fx, y: fy, str: `+${add}`, t0: nowMs });
      // 2 倍から「N れんぞく」を くっついた場所の近くに 0.8 秒 (RULES.md 8)
      if (state.chain >= 2) chainPops.push({ x: fx, y: fy, str: `${state.chain} れんぞく`, t0: nowMs });
      // 音 (RULES.md 8): 鏡もちは太鼓 2 回と鈴。他は「ぷに」(番号ごとに 1 音ずつ高い)。
      // 連続 2 倍から、上の音を 3 度高く重ねる
      if (stage === 10) {
        Sound.kagami();
      } else {
        Sound.merge(stage);
        if (state.chain >= 2) Sound.chain(stage);
      }
      state.score += add;
      state.last = { stage, chain: state.chain, add };
    }
    pendingPairs.length = 0;
  }

  function clampHand(x, stage) {
    const r = Draw.RADII[stage];
    return Math.min(Math.max(x, Draw.BOX.left + r), Draw.BOX.right - r);
  }

  // ---- 紙ふぶき 40 粒 (RULES.md 8)。時間は main が進める ----
  function spawnConfetti(x, y) {
    const cols = ['#D8434E', '#F2D84B', '#FFF8EC', '#5E7D4F', '#E8862E'];
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 260;
      confetti.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 160,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 10,
        life: 1200 + Math.random() * 600,
        color: cols[i % cols.length],
      });
    }
  }

  // ---- くっつく時の粉 8 粒 (RULES.md 8)。上へ散って gravity で落ち、うしろで消える ----
  // 第21回: 速さを稍.up に・うしろで減速 (空気を切る)・しぼみながら消える (draw.js)
  // 第45回 (4 周目): 一点ではなくちいさな輪から生む (ph・drift は浮きのゆらゆら用)
  // 第85回 (9 周目): 粉が渦を巻く — くっついた瞬間の気流が粉を くっついた点の
  // まわりへ巻き込む (cx・cy は中心・sw は巻く向き)。1 回のくっつきでは 8 粒とも
  // 同じ向き (うねりではなく 渦)。粒の数は 8 のまま (RULES.md 8)
  function spawnPowder(x, y) {
    const dir = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.random() * 0.6;
      const sp = 70 + Math.random() * 110;
      const life = 450 + Math.random() * 200;
      const off = 2 + Math.random() * 4;
      powder.push({
        x: x + Math.cos(a) * off,
        y: y + Math.sin(a) * off * 0.6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 90,
        r: 1.6 + Math.random() * 2.4,
        life, life0: life,
        ph: Math.random() * Math.PI * 2,
        drift: 26 + Math.random() * 26,
        cx: x, cy: y, sw: dir,
        color: i % 2 ? '#FFF8EC' : '#F4EFE3',
      });
    }
  }

  // ---- 粉の雲の輪 (第21回。絵だけ)。くっついた場所で拡大してうしろで消える ----
  function spawnPuff(x, y) {
    puffs.push({ x, y, t0: nowMs });
  }

  // まわりのもちのゆれ (絵だけ。計算の半径は変えない。第21回・第29回で波に)。
  // 波はくっついた場所から WOBBLE_SPEED で伝わり、届いたもちが ang の向きに
  // 小さなぷにぷに振動してうしろで静まる (無ければ null)。
  // 第37回 (3 周目): 伝わり方向への小さな位置のゆれ (pos・最大 ~4px) と
  //稍の揺れ (rot・最大 ~3°) を足した — 波はつぶれるだけでなく もちを
  //「動かす」。位置のゆれは drawMochi の引数で渡す (第24回の教訓: 移動は
  //引数で。点検の stub が最後の translate しか見ないため)。物理も getState も
  //変えない
  function wobbleState(m) {
    if (!m.wobble) return null;
    const t = nowMs - m.wobble.t0 - m.wobble.delay;
    if (t < 0 || t >= WOBBLE_MS) return null;
    const decay = 1 - t / WOBBLE_MS;
    const w = m.wobble.amp * Math.sin(t / 55) * decay;
    // 伝わり方向 (ang) に 押してひかれる 位置のゆれ (距謝が近いほど大きい)
    const pos = 70 * m.wobble.amp * Math.sin(t / 55) * decay;
    //稍の揺れ (位置のゆれと稍位相をずらして ぷにぷにに organic に)
    const rot = 0.9 * m.wobble.amp * Math.sin(t / 55 + 1.1) * decay;
    return {
      w, ang: m.wobble.ang,
      ox: Math.cos(m.wobble.ang) * pos,
      oy: Math.sin(m.wobble.ang) * pos,
      rot,
    };
  }

  // くっついたもちのはね (絵だけ。計算の半径は変えない。RULES.md 8)
  function popScale(t) {
    if (t < 140) return 0.7 + 0.42 * (t / 140);             // 0.7 → 1.12
    return 1.12 - 0.12 * ((t - 140) / (MERGE_POP_MS - 140)); // 1.12 → 1
  }

  // しゃもじのかたむき (0.12 秒で 15 度 → 0.12 秒で戻る。無ければ 0。RULES.md 8)
  function spatulaTilt() {
    if (!spat) return 0;
    const t = nowMs - spat.t0;
    if (t < 0 || t >= TILT_MS * 2) return 0;
    const p = t < TILT_MS ? t / TILT_MS : 1 - (t - TILT_MS) / TILT_MS;
    return TILT_RAD * p;
  }

  // 飛ぶ鏡もちの位置と半径 (ふくらみ 0.6 秒 → 弧 0.9 秒 → 台では半径 34)
  function flightPose(f, e) {
    if (e < FLIGHT_INFLATE) {
      return { x: f.x0, y: f.y0, r: Draw.RADII[10] * (1 + 0.15 * (e / FLIGHT_INFLATE)) };
    }
    const p = Math.min(1, (e - FLIGHT_INFLATE) / FLIGHT_FLY);
    const cx = (f.x0 + f.tx) / 2;
    const cy = Math.min(f.y0, f.ty) - 200;
    const q = 1 - p;
    return {
      x: q * q * f.x0 + 2 * q * p * cx + p * p * f.tx,
      y: q * q * f.y0 + 2 * q * p * cy + p * p * f.ty,
      r: Draw.RADII[10] + (34 - Draw.RADII[10]) * p,
    };
  }

  // ---- 落ちてくるもち (RULES.md 3。初 2 回ときなこ玉) ----
  function rollNext() {
    if (state.drops < 2) return 2;   // 1 つめと 2 つめは必ずきなこ玉
    const weights = { 1: 2, 2: 3, 3: 4, 4: 4, 5: 4 }; // 17 回に 2・3・4・4・4
    let t = Math.random() * 17;
    for (const s of [1, 2, 3, 4, 5]) {
      t -= weights[s];
      if (t < 0) return s;
    }
    return 5;
  }

  // ---- 落とす ----
  function drop() {
    if (state.phase !== 'play' || !state.cur) return;
    const stage = state.cur.stage;
    const body = makeBody(stage, state.cur.x, Draw.DROP_Y);
    addMochi(stage, state.cur.x, Draw.DROP_Y, body);
    state.drops++;
    spat = { x: state.cur.x, stage, t0: nowMs }; // しゃもじが 0.12 秒 15 度かたむく (RULES.md 8)
    Sound.drop(); // 180→120Hz・0.06 秒 (RULES.md 8)
    state.cur = null;
    respawnAt = nowMs + RESPAWN_MS;
  }

  // ---- 始める (Enter かクリック。その 1 回ではもちを落とさない) ----
  function startPlay() {
    if (state.phase !== 'title') return;
    state.phase = 'play';
    Sound.ensure(); // ユーザーの操作で AudioContext を起こす (RULES.md 8 の音の準備)
    Sound.startBgm(); // 8 小節のくり返し (第19回。小さい音)
  }

  // ---- 終わり (RULES.md 6)。最高点だけ残して、点 0・箱は空・線 y=280・供えた数 0 にもどす ----
  function doGameOver() {
    state.phase = 'gameOver';
    // 箱の中のもちが下から順に 1 つずつ少しはずむ (1.2 秒。RULES.md 8。絵だけ)。
    // 下 (y が大きい) から順に、1 つずつ少し間をあけてはずませる。
    // 第31回: しゃがみ (BOUNCE_CROUCH) を含めて 1 体 330ms にし、最後のもちの
    // 着地が 1.2 秒之内に収まる間隔あけ方にした
    const order = state.mochi.slice().sort((a, b) => b.y - a.y);
    const n = order.length;
    // 第47回: 間隔あけにおさまる (BOUNCE_SETTLE) も含めて、最後のもちのおさまるまで
    // も 1.2 秒之内に収める。傾きの向きは 1 つずつ交互 (絵だけ)
    // 第71回: 1 体 500ms (2 回 bounce) に合わせて同じ 700/(n-1) の間隔あけ
    const stagger = n > 1 ? Math.min(130, (BOUNCE_TOTAL - BOUNCE_ONE) / (n - 1)) : 0;
    order.forEach((m, i) => { m.bounceAt = nowMs + i * stagger; m.bounceDir = i % 2 ? 1 : -1; });
    overAt = nowMs; // 終わりの札の数のくり上がり (第71回。表示だけ)
    Sound.stopBgm(); // 終わりでは BGM は止まる (第19回)
    Sound.over(); // 低い和音 0.6 秒 (RULES.md 8)
    newBest = state.score > state.best && state.score > 0; // しんきろく札 (第39回)
    if (state.score > state.best) {
      state.best = state.score;
      try { localStorage.setItem('korokoro.best', String(state.best)); } catch (e) { /* 保存できない時も遊びは続く */ }
    }
  }

  function restart() {
    for (const m of state.mochi) Matter.Composite.remove(engine.world, m.body);
    bodyIndex.clear();
    state.mochi.length = 0;
    state.score = 0;
    state.kagami = 0;
    state.lineY = Draw.LINE0;
    lineDrops = 0;
    state.chain = 1;
    state.over = 0;
    dangerMs = 0;
    lastMergeAt = -1e9;
    state.drops = 0;
    state.merges = 0;
    state.last = null;
    maxStage = 0;
    maxChain = 0;
    newBest = false;
    overAt = 0;
    madeStages.clear();
    lastHitAt = -1e9;
    lastKokAt = 0;
    dangerTickN = -1;
    dangerPopAt = -1e9;
    dangerPressX = 640;
    dangerLastUrg = 0;
    dangerEndAt = -1e9;
    dangerWas = false;
    dangerCreak1 = false;
    dangerCreak2 = false;
    dangerCreak3 = false;
    flights.length = 0;
    confetti.length = 0;
    powder.length = 0;
    puffs.length = 0;
    popups.length = 0;
    chainPops.length = 0;
    spat = null;
    landedCount = 0;
    msgUntil = 0;
    handX = (Draw.BOX.left + Draw.BOX.right) / 2;
    respawnAt = 0;
    state.cur = { stage: 2, x: handX }; // 初めときなこ玉
    state.next = { stage: 2 };
    state.phase = 'play';
    Sound.ensure();
    Sound.startBgm(); // もう一度: 始めの所からくり返す (第19回)
  }

  window.addEventListener('keydown', (e) => {
    const k = (e.key || '').toLowerCase();
    if (k === 'm') { Sound.toggle(); return; } // 音を消す・出す (RULES.md 2)
    if (k === 'arrowleft' || k === 'a') keys.left = true;
    if (k === 'arrowright' || k === 'd') keys.right = true;
    if (e.key === 'Enter') {
      if (state.phase === 'title') startPlay();
      else if (state.phase === 'gameOver') restart(); // もう一度 (その 1 回では落とさない)
    }
    if (e.key === ' ' || e.code === 'Space' || e.key === 'ArrowDown') {
      if (e.preventDefault) e.preventDefault();
      drop();
    }
  });
  window.addEventListener('keyup', (e) => {
    const k = (e.key || '').toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    if (k === 'arrowright' || k === 'd') keys.right = false;
  });

  // マウスは、その x へすぐ動く
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect || !rect.width) return;
    handX = (e.clientX - rect.left) * (Draw.W / rect.width);
    if (state.phase === 'play' && state.cur) {
      state.cur.x = clampHand(handX, state.cur.stage);
    }
  });
  canvas.addEventListener('mousedown', () => {
    if (state.phase === 'title') { startPlay(); return; } // その 1 回では落とさない
    if (state.phase === 'gameOver') { restart(); return; } // もう一度 (落とさない)
    drop();
  });

  // 指でも遊べる (RULES.md 2): 指は、その x へすぐ動く。離して落とす。
  // 始める・もう一度の 1 回 (タップ) では落とさない (クリックと同じ)
  let touchConsumed = false;
  // 操作中の指は最初の 1 本に固定する (第28回)。2 本目が触っても手のもちが
  // 飛んだり、2 本目を離しただけで落としたりしない。
  let touchId = null;
  const tidOf = (t) => (t && t.identifier !== undefined) ? t.identifier : 0;
  function findTouch(list, id) {
    for (let i = 0; i < (list || []).length; i++) if (tidOf(list[i]) === id) return list[i];
    return null;
  }
  function touchX(t) {
    const rect = canvas.getBoundingClientRect();
    if (!rect || !rect.width || !t) return null;
    return (t.clientX - rect.left) * (Draw.W / rect.width);
  }
  canvas.addEventListener('touchstart', (e) => {
    if (e.preventDefault) e.preventDefault(); // スクロールと合成マウスの止める
    if (touchId !== null) return; // 2 本目は無視 (操作中の指を固定)
    const t = e.touches && e.touches[0];
    const x = touchX(t);
    if (x === null) return;
    touchId = tidOf(t);
    touchConsumed = false;
    if (state.phase === 'title') { startPlay(); touchConsumed = true; return; }
    if (state.phase === 'gameOver') { restart(); touchConsumed = true; return; }
    handX = x;
    if (state.cur) state.cur.x = clampHand(handX, state.cur.stage);
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    if (e.preventDefault) e.preventDefault();
    if (touchId === null) return;
    const t = findTouch(e.touches, touchId);
    if (!t) return; // 操作中の指が無いコマは無視
    const x = touchX(t);
    if (x === null) return;
    handX = x;
    if (state.phase === 'play' && state.cur) state.cur.x = clampHand(handX, state.cur.stage);
  }, { passive: false });
  canvas.addEventListener('touchend', (e) => {
    if (e.preventDefault) e.preventDefault();
    if (touchId === null) return;
    if (!findTouch(e.changedTouches, touchId)) return; // 操作中のでない指は離しても何も起きない
    touchId = null;
    if (touchConsumed) { touchConsumed = false; return; } // 始めた 1 回では落とさない
    if (state.phase === 'play') drop(); // 指を離す (RULES.md 2)
  }, { passive: false });
  canvas.addEventListener('touchcancel', (e) => {
    if (e.preventDefault) e.preventDefault();
    touchId = null; // システムに interrupt されたら落とさずに止める
  }, { passive: false });

  // ---- 描画 ----
  function render() {
    ctx.clearRect(0, 0, Draw.W, Draw.H);
    if (state.phase === 'title') {
      Draw.drawTitle(ctx);
      return;
    }
    // play と gameOver は同じ場をえがく (gameOver は幕と札を上に重ねる)
    Draw.drawBackground(ctx);
    // おしながき (左 x24〜340・y150〜700。縦 5 × 横 2 の札。RULES.md 1)
    Draw.drawMenu(ctx);
    // 霞幕 (第46回・4 周目): 1 つ供えると 台のうしろに 暖色の霞が現れる
    // (台より先に描く。絵だけで、遊び・数値・点検の口は変えない)
    if (state.kagami !== decorPrevK) { decorPrevK = state.kagami; decorAt = nowMs; }
    Draw.drawStandBack(ctx, state.kagami, nowMs - decorAt);
    Draw.drawStand(ctx, landedCount, state.kagami);
    // 台の飾り (第22回・第30回): 1 つ供えるたびに台のまわりが少しずつお正月らしくなる (6 まで)。
    // 第30回: いちばん新しい飾りは 0.5 秒うすく現れる (ageMs を渡す。絵だけで、
    // 遊び・数値・点検の口は変えない)
    Draw.drawStandDecor(ctx, state.kagami, nowMs - decorAt);
    Draw.drawBox(ctx, state.lineY);
    // 線の上に 0.5 秒いたら、線が赤くなり残りの秒を出す (RULES.md 6)。
    // 太さは 1 秒に 2 回だけ変わる (0.5 秒ごとに 4 ↔ 6。RULES.md 8。絵だけで遊びは変えない)
    // 第26回: 危なさが (dangerMs−500)/1500 で 0→1 に上がるほど、線の下の帯が濃くなる
    if (state.phase === 'play' && dangerMs > 500) {
      const urg = Math.min(1, (dangerMs - 500) / 1500);
      const thick = Math.floor(nowMs / 500) % 2 === 0 ? 4 : 6;
      // 第42回: 「コッ」と同じ 0.5 秒ごとに 残りの秒の 字が稍 大きくはねる
      // (0.2 秒で 1.22 → 1 へおさまる。絵だけで 計算の秒は変えない)
      const pt = nowMs - dangerPopAt;
      const pop = pt >= 0 && pt < 200 ? 1 + 0.22 * Math.sin((1 - pt / 200) * Math.PI / 2) : 1;
      // 第50回: 線が もちに 押されて たわむ (押しているもちの x を渡す。絵だけ)
      // 第6回の直し (第7回): 目盛りからの経過 (pt) と rAF の時刻を 渡す —
      // 第6回の ちる火花と たわみのねれは tick が 渡っていなくて 動いていなかった
      Draw.drawDangerLine(ctx, state.lineY, Math.max(0, 2 - dangerMs / 1000), thick, urg, pop, dangerPressX, undefined, pt, nowMs);
    } else if (state.phase === 'play' && nowMs - dangerEndAt < DANGER_FADE_MS) {
      // 第50回: 落ち着いたら 赤が 0.25 秒で 茶へ フェードアウト (絵だけ。
      // 帯・ヒューズバー・残りの秒の 字は 既に 無い。たわみも 一緒に 戻る)
      const fd = 1 - (nowMs - dangerEndAt) / DANGER_FADE_MS;
      Draw.drawDangerLine(ctx, state.lineY, 0, 4, dangerLastUrg, 1, dangerPressX, fd);
    }
    // 箱の床にもちの下の影 (ART.md。もちより先に描いてうしろに)
    // 第39回: 終わりのはずみで空中の間の影は稍小さくなる (絵だけ)
    for (const m of state.mochi) {
      let sr = m.r;
      if (state.phase === 'gameOver' && m.bounceAt) {
        const bt = nowMs - m.bounceAt;
        // 第71回: はねている間 (1 回目と 2 回目) は影が稍小さく、着地の間 (2 回) は稍広がる
        if (bt >= BOUNCE_CROUCH && bt < BOUNCE_CROUCH + BOUNCE_MS) {
          const ht = (bt - BOUNCE_CROUCH) / BOUNCE_MS;
          sr = m.r * (1 - 0.20 * Math.sin(Math.PI * ht));
        } else if (bt >= BOUNCE_CROUCH + BOUNCE_MS && bt < BOUNCE_CROUCH + BOUNCE_MS + BOUNCE_SETTLE1) {
          // 第47回: 着地の時 影が稍広がる (重さが沈む絵。絵だけ)
          const ut = (bt - BOUNCE_CROUCH - BOUNCE_MS) / BOUNCE_SETTLE1;
          sr = m.r * (1 + 0.06 * Math.sin(Math.PI * ut));
        } else if (bt >= BOUNCE_CROUCH + BOUNCE_MS + BOUNCE_SETTLE1 &&
                   bt < BOUNCE_CROUCH + BOUNCE_MS + BOUNCE_SETTLE1 + BOUNCE_MS2) {
          // 第71回: 2 回目のはねも 床から 離れる (稍小さい)
          const ht = (bt - BOUNCE_CROUCH - BOUNCE_MS - BOUNCE_SETTLE1) / BOUNCE_MS2;
          sr = m.r * (1 - 0.10 * Math.sin(Math.PI * ht));
        } else if (bt >= BOUNCE_CROUCH + BOUNCE_MS + BOUNCE_SETTLE1 + BOUNCE_MS2 &&
                   bt < BOUNCE_CROUCH + BOUNCE_MS + BOUNCE_SETTLE1 + BOUNCE_MS2 + BOUNCE_SETTLE) {
          const ut = (bt - BOUNCE_CROUCH - BOUNCE_MS - BOUNCE_SETTLE1 - BOUNCE_MS2) / BOUNCE_SETTLE;
          sr = m.r * (1 + 0.08 * Math.sin(Math.PI * ut));
        }
      }
      Draw.drawFloorShadow(ctx, m.x, m.y, sr);
    }
    // 箱の中のもち (debug.put で置いた物も同じように描く)。
    // くっついたはね (0.7→1.12→1) と 強い当たりでの つぶれ (0.92) は絵だけ (RULES.md 8)
    for (const m of state.mochi) {
      let sc = 0, sq = 0, sAng = 0;
      if (m.popAt) {
        const t = nowMs - m.popAt;
        if (t >= 0 && t < MERGE_POP_MS) sc = popScale(t);
      }
      if (m.squash) {
        const t = nowMs - m.squash.t0;
        if (t >= 0 && t < SQUASH_MS) {
          sq = 1 - 0.08 * Math.sin(Math.PI * t / SQUASH_MS); // 途中で 0.92 倍
          sAng = m.squash.ang;
        }
      }
      const wob = wobbleState(m); // まわりのゆれの波 (第21回・第29回。絵だけ)
      // 終わり: 箱の中のもちが下から順に少しはずむ (1.2 秒。RULES.md 8。絵だけ —
      // 影は床に残り、 getState と物理は変えない。第23回)
      // 第31回 (2 周目): はずむ前に しゃがみ (縦つぶれ)・はねの途中は稍のびて
      // (面積はほぼ保つ) — 「ちからをためてはねる」下から上の波が見やすくなった
      let off = 0, bSq = 1, bTilt = 0, bOx = 0;
      if (state.phase === 'gameOver' && m.bounceAt) {
        const bt = nowMs - m.bounceAt;
        // 第55回 (5 周目): はねの高さはサイズで変える — 小さいもち (軽い)ほど
        // 稍高く、大きいもち (重い)ほど低く
        const amp = 16.5 - m.r * 0.045;
        // 第71回 (7 周目): 「2 回 bounce」 — しゃがみ → はね → 稍沈む →
        // 小さいはね → おさまる (500ms/体。全体 1.2 秒之内。絵だけ)
        if (bt >= 0 && bt < BOUNCE_CROUCH) {
          // 第79回 (8 周目): しゃがみの深さはサイズで — 小さいもち (軽い)ほど
          // 浅く、大きいもち (重い)ほど深く (第55回のサイズ路線。絵だけ)
          const crouchDepth = 0.07 + m.r * 0.0004; // r24 → 0.080・r84 → 0.104
          bSq = 1 - crouchDepth * Math.sin(Math.PI * bt / BOUNCE_CROUCH); // しゃがみ (縦につぶれる)
        } else if (bt < BOUNCE_CROUCH + BOUNCE_MS) {
          const ht = (bt - BOUNCE_CROUCH) / BOUNCE_MS;
          off = amp * Math.sin(Math.PI * ht);
          bSq = 1 + 0.06 * Math.sin(Math.PI * ht); // はねの稍のび
          // 第47回: はねている間、波の向きに稍傾く (本体を wrapper の rotate で回す。絵だけ)
          bTilt = (m.bounceDir || 1) * 0.06 * Math.sin(Math.PI * ht);
          // 第55回: はねの間に横向きの稍の揺れ (向きは 1 つずつ交互。絵だけ)
          bOx = (m.bounceDir || 1) * 2.2 * Math.sin(Math.PI * ht);
        } else if (bt < BOUNCE_CROUCH + BOUNCE_MS + BOUNCE_SETTLE1) {
          // 第71回: 1 回目の着地を稍沈んで受ける (浅い。2 回目のはねの準備)
          const ut = (bt - BOUNCE_CROUCH - BOUNCE_MS) / BOUNCE_SETTLE1;
          bSq = 1 - 0.03 * Math.sin(Math.PI * ut);
        } else if (bt < BOUNCE_CROUCH + BOUNCE_MS + BOUNCE_SETTLE1 + BOUNCE_MS2) {
          // 第71回: 2 回目の小さいはね (1 回目のはねの 35% の高さ)
          const ht = (bt - BOUNCE_CROUCH - BOUNCE_MS - BOUNCE_SETTLE1) / BOUNCE_MS2;
          off = amp * 0.35 * Math.sin(Math.PI * ht);
          bSq = 1 + 0.04 * Math.sin(Math.PI * ht);
          bTilt = (m.bounceDir || 1) * 0.05 * Math.sin(Math.PI * ht);
          bOx = (m.bounceDir || 1) * 1.2 * Math.sin(Math.PI * ht);
        } else if (bt < BOUNCE_CROUCH + BOUNCE_MS + BOUNCE_SETTLE1 + BOUNCE_MS2 + BOUNCE_SETTLE) {
          // 第47回: 着地しておさまる (縦に稍沈んで戻る。重さが乗る絵)
          // 第55回: 沈む深さはサイズで (重いほど稍深く)。稍の揺れ (rocking) を足す
          const ut = (bt - BOUNCE_CROUCH - BOUNCE_MS - BOUNCE_SETTLE1 - BOUNCE_MS2) / BOUNCE_SETTLE;
          bSq = 1 - (0.04 + m.r * 0.0003) * Math.sin(Math.PI * ut);
          bTilt = (m.bounceDir || 1) * 0.05 * Math.sin(Math.PI * ut * 2) * (1 - 0.6 * ut);
        }
      }
      // はずみのオフセットは drawMochi の y に直接渡す ( translate を重ねないと
      // 点検の stub が最後の translate しか見ないため。実際の browser の絵は同じ)
      if (sc || sq || wob || bSq !== 1) {
        ctx.save();
        ctx.translate(m.x, m.y);
        if (sq) { ctx.rotate(sAng); ctx.scale(sq, 1 / sq); ctx.rotate(-sAng); }
        // 第29回: ゆれは伝ってきた向き (ang) に沿って — 縦に稍つぶして横へ広げる
        // (面積はほぼ保つ。つぶれ (sq・1/sq) と区別できる形にしている)
        // 第37回: その上に稍の揺れ (rot。真ん中のまわりで回すので中心は変わらない)
        if (wob) { ctx.rotate(wob.ang); ctx.scale(1 + wob.w, 1 - 0.5 * wob.w); ctx.rotate(-wob.ang); ctx.rotate(wob.rot); }
        // 第47回: はねている間の稍の傾き (真ん中のまわりに回すので中心は変わらない)
        if (bTilt) ctx.rotate(bTilt);
        // 第31回: しゃがみ・はねの伸びは縦方向 (面積はほぼ保つ)
        if (bSq !== 1) ctx.scale(1 / bSq, bSq);
        if (sc) ctx.scale(sc, sc);
        ctx.translate(-m.x, -m.y);
        // 第37回: 位置のゆれは drawMochi の引数に直接足す (wrapper の translate を
        // 重ねないと点検の stub が見えないため。browser の絵は同じ位置になる)
        // 第55回: はねの横向きの揺れ (bOx) も同じく引数で渡す
        Draw.drawMochi(ctx, m.stage, m.x + (wob ? wob.ox : 0) + bOx, m.y - off + (wob ? wob.oy : 0), m.r, m.angle || 0);
        ctx.restore();
      } else {
        Draw.drawMochi(ctx, m.stage, m.x + bOx, m.y - off, m.r, m.angle || 0);
      }
      // 第69回 (7 周目): くっついた粉が新しいもちにまとう (絵だけ)。
      // 位置は drawMochi と 同じ引数 (ゆれ・はずみのオフセットも 同じ)。
      // 点は id から 決定的に 置くので 点検でも 測れる (draw.js の drawMochiDust)
      if (m.dustAt) {
        const dtk = nowMs - m.dustAt;
        if (dtk >= 0 && dtk < DUST_MS) {
          Draw.drawMochiDust(ctx, m.x + (wob ? wob.ox : 0) + bOx,
            m.y - off + (wob ? wob.oy : 0), m.r, m.angle || 0, m.id, 1 - dtk / DUST_MS);
        }
      }
    }
    // 終わりのはずみ: 着地の粉 (第39回。はねたもちが着く時に床で稍扩大して
    // 消える輪。絵だけで、getState と物理は変えない)
    if (state.phase === 'gameOver') {
      for (const m of state.mochi) {
        if (!m.bounceAt) continue;
        const bt = nowMs - m.bounceAt;
        const land = BOUNCE_CROUCH + BOUNCE_MS;
        // 第95回 (10 周目): 着地の インパクトの 輪 — 粉より 稍 広め の
        // うすい 茶の 横に 平たい 輪が 接触点から 広がる (重さの 絵)。絵だけ。
        // 粉の 窓 (BOUNCE_DUST) より 稍 長く (RIPPLE_MS) 広がる
        if (bt >= land && bt < land + RIPPLE_MS) {
          const kr = (bt - land) / RIPPLE_MS;
          Draw.drawRipple(ctx, m.x, m.y + m.r * 0.85, m.r * 0.3 + 24 * kr, 0.30 * (1 - kr));
        }
        if (bt >= land && bt < land + BOUNCE_DUST) {
          const k = (bt - land) / BOUNCE_DUST;
          Draw.drawPuff(ctx, m.x, m.y + m.r * 0.72, 7 + 20 * k, 0.20 * (1 - k));
          // 第71回: 2 回目のはねの着地にも 稍小さい粉の輪 (2 回 bounce の着地)
          // 第47回: 着地の時、左右に小さい粉の粒 2 つが散る (絵だけ)
          // 第55回: そのうしろにもう 1 対 —稍外へ、稍小さい粒 (着地の広がり)
          for (const s of [-1, 1]) {
            Draw.drawPuff(ctx, m.x + s * (m.r * 0.4 + 14 * k),
              m.y + m.r * 0.72 - 6 * Math.sin(Math.PI * k),
              3.5 * (1 - 0.5 * k), 0.18 * (1 - k));
            Draw.drawPuff(ctx, m.x + s * (m.r * 0.7 + 26 * k),
              m.y + m.r * 0.72 - 3 * Math.sin(Math.PI * k),
              2.5 * (1 - 0.5 * k), 0.14 * (1 - k));
          }
        }
        // 第79回 (8 周目): 2 回目のはねの着地にも粉 (BOUNCE_DUST2 は第71回の
        // 定義なのに 使われていなかった — 完成させる)。稍小さい輪 + 粒 2 つ
        const land2 = BOUNCE_CROUCH + BOUNCE_MS + BOUNCE_SETTLE1 + BOUNCE_MS2;
        // 第95回 (10 周目): 2 回目のはねの 着地にも 稍小さい インパクトの 輪
        if (bt >= land2 && bt < land2 + RIPPLE_MS) {
          const kr2 = (bt - land2) / RIPPLE_MS;
          Draw.drawRipple(ctx, m.x, m.y + m.r * 0.85, m.r * 0.24 + 16 * kr2, 0.24 * (1 - kr2));
        }
        if (bt >= land2 && bt < land2 + BOUNCE_DUST2) {
          const k2 = (bt - land2) / BOUNCE_DUST2;
          Draw.drawPuff(ctx, m.x, m.y + m.r * 0.72, 5 + 14 * k2, 0.16 * (1 - k2));
          for (const s of [-1, 1]) {
            Draw.drawPuff(ctx, m.x + s * (m.r * 0.5 + 12 * k2),
              m.y + m.r * 0.72 - 4 * Math.sin(Math.PI * k2),
              2.5 * (1 - 0.5 * k2), 0.12 * (1 - k2));
          }
        }
      }
    }
    // くっついた時の粉 8 粒 (RULES.md 8)
    Draw.drawPowder(ctx, powder);
    // 粉の雲 (第21回。拡大してうしろで消える。絵だけ)
    // 第61回 (6 周目): 輪は 丸い輪 1 つではなく 粉の雲 (本体 + 房 3 つ)。
    // 本体の 半径 (8+40k)・上への抜け (−12k)・寿命 (PUFF_MS)・濃さは そのまま
    for (const p of puffs) {
      const k = (nowMs - p.t0) / PUFF_MS;
      if (k < 0 || k >= 1) continue;
      // 第29回: 輪は slightly 上へ抜ける (空気が上へ押し上げられる絵)
      Draw.drawPuffCloud(ctx, p.x, p.y - 12 * k, 8 + 40 * k, 0.20 * (1 - k));
    }
    // 手に持つもち (真ん中 y=210。しゃもじの先に乗る)
    if (state.phase === 'play' && state.cur) {
      Draw.drawFloorShadow(ctx, state.cur.x, Draw.DROP_Y, Draw.RADII[state.cur.stage]);
      Draw.drawGuide(ctx, state.cur.x, Draw.RADII[state.cur.stage]);
      Draw.drawSpatula(ctx, state.cur.x, Draw.DROP_Y, Draw.RADII[state.cur.stage], spatulaTilt());
      Draw.drawMochi(ctx, state.cur.stage, state.cur.x, Draw.DROP_Y, Draw.RADII[state.cur.stage], 0);
    } else if (state.phase === 'play' && spat) {
      // 落としたあとも、しゃもじはかたむいて戻る (RULES.md 8。0.24 秒だけで消える)
      const tilt = spatulaTilt();
      if (tilt !== 0) Draw.drawSpatula(ctx, spat.x, Draw.DROP_Y, Draw.RADII[spat.stage], tilt);
    }
    // 次のもち (右上)
    Draw.drawNext(ctx, state.next.stage);
    // 飛ぶ鏡もちと紙ふぶき (RULES.md 5・8。絵だけで遊びは止めない)
    for (const f of flights) {
      const e = nowMs - f.t0;
      const pose = flightPose(f, e);
      // 鏡もちは upright で飛ぶ (第28回: 写真の 2 周目)。前の回は飛んでいる間 1 回転
      // させていたが、ひっくり返った 2 だん重ねは 4-kagami.png で「輪っかの重なり」
      // (渦) に見えた。鏡もちは供え物なので立ったままが読める (台の絵と同じ向き)。
      // ART.md の「転がった分だけ模様も回る」は転がるもち (matter の angle) の決まりで、
      // 飛翔にもちは無い。遊び・数値・点検の口は変えない。
      Draw.drawMochi(ctx, 10, pose.x, pose.y, pose.r, 0);
    }
    Draw.drawConfetti(ctx, confetti);
    // 点が上へ 0.8 秒で消える (RULES.md 8。ART.md のとおり、もちに重なってよい)
    // 第36回 (写真の 3 周目): 4-kagami.png で「+800」が 白い鏡もちの上に 薄茶で
    // かすんで ほぼ読めない のだった。原因は 出た瞬間から 1−k で 薄くしていた
    // ため (写真はその途中を撮った)。前半 55% は 完全不透明 で置いてから
    // 0.45 秒で 0 へ 消える — 「0.8 秒で消える」は そのままで、読める時間が
    // 増えた。上り (46*k) と 色・大きさ・場所 は 従来どおり。
    for (const p of popups) {
      const t = nowMs - p.t0;
      if (t < 0 || t >= POPUP_MS) continue;
      const k = t / POPUP_MS;
      ctx.save();
      ctx.globalAlpha = popAlpha(k);
      Draw.text(ctx, p.str, p.x, p.y - 46 * k, 26, 'center', '#8A4A22');
      ctx.restore();
    }
    // 「N れんぞく」は くっついた場所の近く (した側。点の字は上へ上がるので重ならない)。
    // 0.8 秒で消える。ART.md のとおり、もちに重なってよい (薄くする式は点の字と同じ)
    for (const p of chainPops) {
      const t = nowMs - p.t0;
      if (t < 0 || t >= POPUP_MS) continue;
      const k = t / POPUP_MS;
      ctx.save();
      ctx.globalAlpha = popAlpha(k);
      // 第68回: 濃い茶のもちの上にのっても 読めるように、小さい木の札を字の下に
      Draw.drawChainTag(ctx, p.str, p.x, p.y + 40 - 14 * k, 24);
      Draw.text(ctx, p.str, p.x, p.y + 40 - 14 * k, 24, 'center', '#8A4A22');
      ctx.restore();
    }
    if (nowMs < msgUntil) {
      Draw.text(ctx, '鏡もち できた!', Draw.W / 2, 64, 44, 'center', '#8A4A22');
    }
    if (state.phase === 'play') {
      // 点・最高点・連続 (左上の場所。札の枠は次の回で足す)
      Draw.text(ctx, `点 ${state.score}`, 24, 44, 30);
      Draw.text(ctx, `さいこう ${state.best}`, 24, 88, 24);
      if (state.chain > 1) Draw.text(ctx, `れんぞく ${state.chain} ばい`, 24, 120, 22);
    } else {
      // 終わりの画面: 点・最高点・供えた数・一番大きいもちの名前 (RULES.md 6) と
      // この回の記録 (一番長い連続・落とした数・作ったもちの種類。第23回)
      Draw.drawGameOver(ctx, {
        score: state.score, best: state.best, kagami: state.kagami, maxStage,
        maxChain, drops: state.drops, madeTypes: madeStages.size,
        madeList: Array.from(madeStages).sort((a, b) => a - b), // 作った種類の小さい絵 (第31回)
        newBest, // しんきろく札 (第39回。表示だけ)
      });
    }
  }

  // ---- ループ (rAF。物理は 1/60 秒コマをためて進める) ----
  let lastT = null;
  let acc = 0;
  function frame(t) {
    if (lastT === null) lastT = t;
    let dt = t - lastT;
    lastT = t;
    nowMs = t;
    if (dt < 0) dt = 0;

    // BGM の予約 (第19回。遊びの間だけ Sound が鳴らす。M で一緒に消える)
    Sound.bgmTick(nowMs);

    // 手に持つもちの動き (←→ は 1 秒に 480)
    if (state.phase === 'play' && state.cur) {
      const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (dir !== 0) {
        state.cur.x = clampHand(state.cur.x + dir * MOVE_SPEED * dt / 1000, state.cur.stage);
        handX = state.cur.x;
      }
      // 0.5 秒を過ぎたら、見せた次のもちが手に出る
    } else if (state.phase === 'play' && !state.cur && nowMs >= respawnAt) {
      state.cur = { stage: state.next.stage, x: clampHand(handX, state.next.stage) };
      state.next = { stage: rollNext() };
    }

    // 物理 (ためた分だけ進める。1 コマ 5 回まで。終わりの時は止める)
    if (state.phase !== 'gameOver') {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS) {
        Matter.Engine.update(engine, STEP);
        acc -= STEP;
        steps++;
      }
      if (acc > STEP) acc = STEP; // 進めなかった分は捨てる (溜めすぎない)
      for (const m of state.mochi) {
        m.x = m.body.position.x;
        m.y = m.body.position.y;
        m.angle = m.body.angle;
      }
      // 0.8 秒を超えたら連続は 1 倍に戻る
      if (state.chain !== 1 && nowMs - lastMergeAt > CHAIN_MS) state.chain = 1;
      processMerges();
    }

    // 鏡もちは飛んで台へ (時間の絵。着いたら台に並べる)。遊びは止めない
    for (let i = flights.length - 1; i >= 0; i--) {
      if (nowMs - flights[i].t0 >= FLIGHT_INFLATE + FLIGHT_FLY) {
        flights.splice(i, 1);
        landedCount++;
      }
    }
    // 紙ふぶき (重力で落ちて、うしろで消える)
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.life -= dt;
      if (c.life <= 0) { confetti.splice(i, 1); continue; }
      c.vy += 900 * dt / 1000;
      c.x += c.vx * dt / 1000;
      c.y += c.vy * dt / 1000;
      c.rot += c.vr * dt / 1000;
    }
    // 粉 8 粒 (上へ散って落ちて消える。RULES.md 8。第21回: うしろで減速して
    // 空気を切る動きにした。絵だけで、もちの計算には関らない)
    const drag = Math.max(0, 1 - 2.2 * dt / 1000);
    for (let i = powder.length - 1; i >= 0; i--) {
      const p = powder[i];
      p.life -= dt;
      if (p.life <= 0) { powder.splice(i, 1); continue; }
      p.vx *= drag;
      // 第29回: 重力を残り life に比例して弱める — 初めは高く飛び、しぼる頃には
      // 粉がふわりと浮いて残る (絵の動きだけ。もちの計算には関らない)
      const pk = Math.max(0, p.life0 ? p.life / p.life0 : 0);
      p.vy = p.vy * drag + (250 + 450 * pk) * dt / 1000;
      p.x += p.vx * dt / 1000;
      p.y += p.vy * dt / 1000;
      // 第45回: 浮いている間に横へゆらゆら — 空中で舞う粉の埃。初めは直線、
      // 减速するほど (1 − pk が上がる) ゆれが強くなる (絵の動きだけ)
      const age = (p.life0 || 0) - p.life;
      p.x += Math.sin(age / 95 + p.ph) * (p.drift || 0) * (1 - pk) * dt / 1000;
      // 第85回 (9 周目): 粉は渦を巻く — くっついた瞬間の気流が、粉を くっついた
      // 点のまわりへ巻き込む。初めは外へ 直線に飛び、浮いて减速するほど
      // (1 − pk が上がる) 巻きが強くなる — 尾 (うしろしっぽ) が曲がって
      // 「ぷん、と 舞い上がる埃」の絵になる (絵の動きだけ。粒の数は 8 のまま)
      if (p.cx !== undefined) {
        const sdx = p.x - p.cx, sdy = p.y - p.cy;
        const sd = Math.hypot(sdx, sdy);
        if (sd > 5) {
          const swirl = 560 * (1 - pk) * (p.sw || 1);
          p.vx += (-sdy / sd) * swirl * dt / 1000;
          p.vy += (sdx / sd) * swirl * dt / 1000;
        }
      }
    }
    // 粉の雲の輪 (拡大して消える。第21回)
    for (let i = puffs.length - 1; i >= 0; i--) {
      if (nowMs - puffs[i].t0 >= PUFF_MS) puffs.splice(i, 1);
    }
    // 点の字と「N れんぞく」(0.8 秒で消える)
    for (let i = popups.length - 1; i >= 0; i--) {
      if (nowMs - popups[i].t0 >= POPUP_MS) popups.splice(i, 1);
    }
    for (let i = chainPops.length - 1; i >= 0; i--) {
      if (nowMs - chainPops[i].t0 >= POPUP_MS) chainPops.splice(i, 1);
    }

    // 終わり判定 (RULES.md 6): 触れたもちの上の端が線より上に続けて 2 秒。
    // 1 つのもちごとに数える — そのもちが線の下に戻ったらそのもちの時間だけ 0 にもどる
    // (落ちている途中 = touched でない物は数えない)
    if (state.phase === 'play') {
      let maxAboveMs = 0;
      let pressX = 640;
      for (const m of state.mochi) {
        if (m.touched && m.y - m.r < state.lineY) {
          m.aboveMs += dt;
          if (m.aboveMs > maxAboveMs) { maxAboveMs = m.aboveMs; pressX = m.x; }
        } else {
          m.aboveMs = 0;
        }
      }
      dangerMs = maxAboveMs;
      dangerPressX = pressX; // 第50回: たわみの場所 (絵だけ)
      if (maxAboveMs / 1000 > state.over) state.over = maxAboveMs / 1000; // 一番長い秒
      if (maxAboveMs >= 2000) doGameOver();
      // 線の上に 0.5 秒いたら「コッ」を 0.5 秒ごと (RULES.md 8。第26回: 危なさが上がると稍大きく)
      if (dangerMs > 500) {
        dangerWas = true;
        dangerLastUrg = Math.min(1, (dangerMs - 500) / 1500);
        if (nowMs - lastKokAt >= 500) { Sound.kok(dangerLastUrg); lastKokAt = nowMs; }
        // 第42回: 0.5 秒ごとの 目盛りで 残りの秒の 字を稍 はねらせる (絵だけ。音と同じ間隔)
        const tickN = Math.floor((dangerMs - 500) / 500);
        if (tickN !== dangerTickN) { dangerTickN = tickN; dangerPopAt = nowMs; }
        // 第7回 (7 周目): ひび が入る時 (u>0.5) と 広がる時 (u>0.62) に
        // 小さい「ぎ」 — 線が 軋む音 (絵の ひび と 同じしきい値。一度だけ)
        if (dangerLastUrg > 0.5 && !dangerCreak1) { dangerCreak1 = true; Sound.creak(); }
        if (dangerLastUrg > 0.62 && !dangerCreak2) { dangerCreak2 = true; Sound.creak(); }
        // 第10回 (10 周目): ひびが 裂け目に なる時 (u>0.8) に 3 番目の「ぎ」 —
        // 軋む音が 3 段の クレッシェンドになる (同じ音。新しい周波数は 足さない)
        if (dangerLastUrg > 0.8 && !dangerCreak3) { dangerCreak3 = true; Sound.creak(); }
      } else {
        // 第50回: 危ないのが 終わった時刻を ためる (赤のフェードアウトの始まり)
        if (dangerWas) { dangerEndAt = nowMs; dangerWas = false; }
        lastKokAt = 0;
        dangerTickN = -1;
        dangerCreak1 = false; // 第7回: 落ち着いたら 次回の 危なさで また鳴らす
        dangerCreak2 = false;
        dangerCreak3 = false; // 第10回: 同上
      }
    }

    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---- 点検の口 (RULES.md 9。名前と型を変えない) ----
  function getState() {
    return {
      phase: state.phase,
      score: state.score,
      best: state.best,
      kagami: state.kagami,
      box: { left: Draw.BOX.left, right: Draw.BOX.right, floor: Draw.BOX.floor, lineY: state.lineY },
      mochi: state.mochi.map((m) => ({ id: m.id, stage: m.stage, x: m.x, y: m.y, r: m.r })),
      cur: state.cur ? { stage: state.cur.stage, x: state.cur.x } : null,
      next: { stage: state.next.stage },
      chain: state.chain,
      over: state.over,
      drops: state.drops,
      merges: state.merges,
      last: state.last,
    };
  }

  const debug = {
    // 箱の中に、その番号のもちを速さ 0 で 1 つ置く (play の時だけ)
    put(stage, x, y) {
      if (state.phase !== 'play') return;
      addMochi(stage, x, y, makeBody(stage, x, y));
    },
    // 箱の中のもちを全部消す (点と線は変えない)
    clear() {
      for (const m of state.mochi) Matter.Composite.remove(engine.world, m.body);
      bodyIndex.clear();
      state.mochi.length = 0;
    },
    // 手に持つもちを、その番号にする
    hold(stage) {
      if (state.cur) state.cur.stage = stage;
    },
  };

  window.__game = { getState, debug };
})();