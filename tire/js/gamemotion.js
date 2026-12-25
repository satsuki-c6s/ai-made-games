// 遊びの中での人の動き (MOTION.md 8)。動きの部屋と同じ体 (person.js) と
// 同じ動きの部品 (motion.js の run/fall/getup の.pose を使い回す)。
// sim の st (run/jump/dive/cling/roll/fall/up/stagger/pushed) と、勝った人の形に対応する。
// 状態変わりは 0.18 秒かけて混ぜる (決まりの 0.12〜0.2 秒)。
import {
  runPose, fallFields, getProfile, profileY, getupPose, tuckAt, rollAngle,
  TUCK_DEFAULT, A0, FIELDS, clamp, lerp, smooth, HIP_RUN, FALL_BLEND, CONTACT, CYCLE,
} from './motion.js';
import { jamRunPose, pushDip, staggerHop, upTwist, staggerPose, pushedPose } from './jampose.js';

const BLEND = 0.18;
// st の長さ (秒)。u = 経過/長さ の割合を出すのに使う
const DUR = { jump: 0.6, dive: 0.45, roll: 1.2, fall: 1.3, up: 0.8, pushed: 0.3 };
const ZFIELDS = ['armZL', 'armZR']; // 腕の横広げ (stagger 用)。FIELDS に足して混ぜる
// 横の傾き (pushed・手を伸ばす時)。chestRoll は FIELDS 側 (走りの runPose が入れる)
const RFIELDS = ['hipsRoll'];
const ALLF = FIELDS.concat(ZFIELDS, RFIELDS);

// 回り角の差を最短弧 (-π〜π) に直す。転がり終わり (2π+0.18) から走りの 0.18 へ
// 混ぜるとき、素直に混ぜると逆さまを通ってしまうのでこれを使う
function wrapPi(a) {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}

// なだれの勢い (A03 二周目): 動きの部屋の走りより胴を少し深く前へ・頭は
// 正面を見たまま・腕の振りを大きく。足は腰からの IK なので胴の傾きは
// 足を動かさない (すべらない性質はそのまま)。動きの部屋 (motion.js) は触らない。
// 三周目 (A03): 傾き・振り・上下のゆれを人ごとに分ける (gait)。足は触らないので
// すべらない性質はそのまま。既定の g は二周目と同じ数 (点検の基準そのまま)。
// 六周目 (A03): surge = うねりの値 (-1..1。dist/CYCLE ではなく進んだ距離の
// ゆっくりな sin。env の gait が person ごとに持つ)。前傾・振り・ゆれの振幅を
// 脈打たせて、群れが「なだれとして脈打つ」絵にする。既定の gait は surgeA 0
// なので動きの部屋の走りと同じ数 (点検の基準そのまま)
const DEFAULT_GAIT = { lean: 0.10, head: 0.12, swing: 1.3, bob: 1.0, surgeA: 0, surgeT: 8, surgeP: 0 };
function chargeRun(T, g, surge) {
  const sw = g.swing * (1 + 0.10 * surge);
  const bo = g.bob * (1 + 0.12 * surge);
  T.chestRot += g.lean + g.surgeA * surge;
  T.headRot += g.head;
  T.upperArmL = 0.12 + (T.upperArmL - 0.12) * sw;
  T.upperArmR = 0.12 + (T.upperArmR - 0.12) * sw;
  T.foreArmL -= 0.12;
  T.foreArmR -= 0.12;
  // 上下のゆれの振幅も人ごとに (腰を上げ下げしても足は地面の目標についているので、
  // 靴はすべらない。IK の目標は地面に対して決まっている)
  T.hipsY = HIP_RUN + (T.hipsY - HIP_RUN) * bo;
}
// うねりの値 (gait に surgeA が無い・0 の時は 0 = 脈打たない)。
// p に wave があればそれを使う (群れを渡る波。game.js が渡す。十二周目)。
// 無ければ旧来の人ごとの脈 (六周目。点検と始めの画面の形そのまま)
function surgeValue(g, p) {
  if (!g.surgeA) return 0;
  if (p && typeof p.wave === 'number') return p.wave;
  return Math.sin(6.283185307179586 * p.dist / (g.surgeT || 8) + (g.surgeP || 0) * 6.283185307179586);
}

// 十二周目 (A03): なだれの波。脈を人ごとのランダム位相ではなく、坂を走る
// 波にする: 波長 12 m・速さ 4.5 m/s (周期 2.67 秒)。群れが潮の満ち引きの
// ように順番に脈打ち、後ろから見た時に「なだれ落ちる勢い」が波として読める。
// j = 人ごとの小さい位相差 (±0.45 ラジアン。個人がぴったり一列に揃わない用)
export const WAVE_L = 12;
export const WAVE_SPEED = 4.5;
export const WAVE_T = WAVE_L / WAVE_SPEED;
export function surgeWave(t, d, j) {
  return Math.sin(6.283185307179586 * (t / WAVE_T - d / WAVE_L) + (j || 0));
}

// 十三周目 (A03): なだれの勢い = 二つの波の重ね合わせ。12 m の波 (十二周目)
// は主脈として群れを渡るのに、のろい 29 m の波 (周期 9.4 秒) を重ねる。二つの
// 波が揃う所では群れ全体がまとめて脈ち (なだれのてっぺん)、逆向きでは脈が
// 消える (引き)。勢いが機械的な周期性ではなく、潮のように「はしけ・ひく」
// をくり返す。
// 重み 0.70/0.30 で範囲は -1..1 のまま (主脈が主役。胴の脈打つの幅も変らない)。
// j = 人ごとの位相差は主波だけ full に、のろい波は半分だけ (個人差は控えめ)。
export const WAVE2_L = 29;
export const WAVE2_SPEED = 3.1;
export const WAVE2_T = WAVE2_L / WAVE2_SPEED;
export function crowdSurge(t, d, j) {
  const a = 6.283185307179586;
  return 0.70 * Math.sin(a * (t / WAVE_T - d / WAVE_L) + (j || 0))
    + 0.30 * Math.sin(a * (t / WAVE2_T - d / WAVE2_L) + (j || 0) * 0.5);
}

// 靴の底のめりこみ (m)。靴は足首から底まで 0.08・つま先 +z へ 0.18 まで。
// 混ぜの途中の poses で靴が地面より下にならないよう、腰を上げる量を出す
function shoeLift(A) {
  let min = Infinity;
  const hr = A.hipsRot;
  for (const side of ['L', 'R']) {
    const th = hr + A['thigh' + side];
    const sh = th + A['shin' + side];
    const ankleY = A.hipsY - 0.29 * Math.cos(th) - 0.28 * Math.cos(sh);
    const sw = sh + A['shoe' + side];
    const s = Math.sin(sw);
    const bottom = ankleY - 0.08 * Math.cos(sw) - (s > 0 ? 0.18 * s : -0.08 * s);
    if (bottom < min) min = bottom;
  }
  return min < 0 ? -min : 0;
}

export function createGameMotion(parts, opts = {}) {
  // 人ごとに足の運びの時をずらす (ART A03: 30 人が同期しない)。位相は「進んだ距離」
  // への定数オフセットなので、着地中の靴が地面に止まる (すべらない) 性质はそのまま。
  const phase = opts.phase || 0;
  const gait = opts.gait || DEFAULT_GAIT;
  // 髪とスカーフの尾 (A03 四周目): 走り・しがみつきのゆれで跟着する部品。
  // Mesh は person.js が作った物そのもの (回転だけ直すので draw call +0)。
  // 転がり・起き上がり中はこちらを 0 へ戻す (転がりプロファイルの点検に影響させない)
  const hairPt = parts.person.getObjectByName('ponytail');
  const hairBack = parts.person.getObjectByName('backHair');
  const scarfTail = parts.person.getObjectByName('scarfTail');
  const hat = parts.hat;
  const hairBase = hairPt ? hairPt.rotation.x : 0;
  let hairS = 0;
  let hatS = 0;
  // 足の接地の瞬間 (A03 五周目): 走りの位相が着地 (q=0 と 0.5) を越えたコマだけ
  // stepSide = 1 (左足) / 2 (右足)。土ぼこりを「靴が地面を蹴った瞬間」に出して、
  // なだれの勢いを足の rhythm と揃える (crowdfx.personTrail が読む)
  let prevK = -1;
  let stepSide = 0;
  const TUCK = TUCK_DEFAULT;
  const prof = getProfile(parts, TUCK); // 形は人ごとにおなじ → 1 回だけ計算 (motion.js が共有)
  const groundY0 = prof.table[prof.NB - 1][prof.NP - 1] + CONTACT;
  const A = {}, from = {}, T = {};
  const TK = {}; // tuckAt の書き込み先 (毎コマ新しい物を作らない)
  for (const f of ALLF) { A[f] = 0; from[f] = 0; T[f] = 0; }
  let st = 'run';
  let elapsed = 0;
  let blend = 1;
  let recT = 99; // 服をつかまれた後の「取り返す」の経過秒 (五周目)
  let init = false;
  let rotOffset = 0, rotT0 = 0, rotPending = false;

  function target(p) {
    const u = clamp(elapsed / (DUR[p.st] || 1), 0, 1);
    T.hipsRoll = 0; T.chestRoll = 0; // 横の傾きは pushed と tell の時だけ
    T.armZL = 0; T.armZR = 0; // 走りは腕を横に広げない (前の state の値が残らないように)
    T.chestYaw = 0; T.headYaw = 0; // ひねりは run の時だけ (走りの runPose が入れる)
    switch (p.st) {
      case 'run': {
        runPose((p.dist / CYCLE + phase) % 1, T);
        chargeRun(T, gait, surgeValue(gait, p));
        jamRunPose(T, p, elapsed, recT); // じゃまの 5 つの形 (jampose.js)
        break;
      }
      case 'jump': { // ひざを抱えて跳ぶ。体の高さが 1 くらい上がって下りる
        const s = Math.sin(Math.PI * u);
        T.hipsY = HIP_RUN + 0.95 * s;
        T.hipsZ = 0;
        T.hipsRot = 0.22;
        T.chestRot = 0.15;
        T.headRot = -0.12;
        T.thighL = T.thighR = -1.15 * s - 0.2;
        T.shinL = T.shinR = 1.7 * s + 0.3;
        T.shoeL = T.shoeR = 0.3;
        T.upperArmL = T.upperArmR = 0.55;
        T.foreArmL = T.foreArmR = -1.5;
        T.handL = T.handR = 0;
        T.armZL = T.armZR = 0;
        break;
      }
      case 'dive': { // 体を前へ伸ばし、両手を先に出して低く飛ぶ
        // 十周目: 低い弧 (腰 0.55 → 真ん中 0.45 → 0.55。跳びの 0.95 より低く
        // 「低く飛ぶ」が読める)。飛ぶほど腕は先へ突き出し (reach)、腿は後ろへ
        // 流れてつま先を伸ばす (まっすぐ)、頭は tire を見る。u=0 と 1 は前の版の
        // 数そのままなので run/cling との混ぜ (つなぎ) は変らない
        const arc = Math.sin(Math.PI * u);
        T.hipsY = 0.55 - 0.10 * arc;
        T.hipsZ = 0;
        T.hipsRot = 1.05;
        T.chestRot = 0.15;
        T.headRot = -0.35 - 0.10 * arc;
        T.thighL = T.thighR = 0.45 + 0.17 * u;
        T.shinL = T.shinR = 0.35;
        T.shoeL = T.shoeR = -0.15 - 0.20 * u;
        T.upperArmL = T.upperArmR = -1.55 - 0.30 * u;
        T.foreArmL = T.foreArmR = -0.15 + 0.10 * u;
        T.handL = T.handR = 0;
        T.armZL = T.armZR = 0;
        break;
      }
      case 'cling': { // 両手をタイヤに伸ばし、体を引きずられる
        // 十周目: 前傾は tire の速さ (速いほど強く引かれる)。18 rad/s の震えは
        // 9 rad/s (1.4 Hz) の引かれるリズムに: 両腕は逆位相で交互に掛かり
        // (挂かり)、腿とかかと靴は同じ位相で引く足運び、体は横にゆっくり揺れる。
        // 速い震えは震えとして読める (二十六周目の教訓)
        const vd = clamp((p.vd || 0) / 7.2, 0, 1.3);
        const dr = Math.sin(elapsed * 9);
        T.hipsY = 0.55 + 0.025 * dr;
        T.hipsZ = 0;
        T.hipsRot = 0.72 + 0.30 * vd;
        T.chestRot = 0.10;
        T.headRot = -0.20;
        T.thighL = 0.5 + 0.15 * dr; T.thighR = 0.5 - 0.15 * dr;
        T.shinL = 0.6 - 0.15 * dr; T.shinR = 0.6 + 0.15 * dr;
        T.shoeL = 0.1 + 0.15 * dr; T.shoeR = 0.1 - 0.15 * dr;
        T.upperArmL = -1.70 - 0.15 * dr; T.upperArmR = -1.70 + 0.15 * dr;
        T.foreArmL = -0.35 + 0.20 * dr; T.foreArmR = -0.35 - 0.20 * dr;
        T.handL = T.handR = 0;
        T.chestYaw = 0.07 * Math.sin(elapsed * 4.5);
        T.hipsRoll = 0.05 * Math.sin(elapsed * 4.5 + 0.7);
        T.armZL = T.armZR = 0;
        break;
      }
      case 'roll': case 'fall': { // 前へ 1 回転がる。st の長さに合わせて速さを変える
        const b = smooth(elapsed / FALL_BLEND);
        const P = rollAngle(u); // 十周目: 動きの部屋と同じ回り角 (始めから回って減速)
        tuckAt(P, TK, TUCK); // 丸まりの呼吸 (動きの部屋と同じ形)
        fallFields(A0, TK, b, P, T);
        T.hipsY = profileY(prof, b, P) + CONTACT * b;
        T.handL = T.handR = 0;
        T.armZL = T.armZR = 0;
        if (elapsed < 0.24) { // 五周目: つまずいた瞬間に両腕を先へ大きく振る
          // (windmill)。丸まりより先に腕が読れるので「転んだ」が遠くから分かる。
          // 0.24 秒で丸まりへ混ぜる (決まりのつなぎ時間の内)
          const tw = smooth(1 - elapsed / 0.24);
          // 八周目: 右腕は 0.12 秒遅れて浅く (非対称の windmill)。両腕同じは
          // 「両方震えてる」に見え、ずれて浅い方が「がしがしする」で読める
          const twR = smooth(1 - (elapsed - 0.12) / 0.24);
          T.upperArmL = lerp(T.upperArmL, -2.6, tw);
          T.upperArmR = lerp(T.upperArmR, -1.8, twR);
          T.foreArmL = lerp(T.foreArmL, -0.3, tw);
          T.foreArmR = lerp(T.foreArmR, -0.3, twR);
          T.chestRot = lerp(T.chestRot, 0.16, tw);
        }
        // 七周目: つまずんだ瞬間、頭上げて帽子と顔を見せる。丸まりに入ると
        // 頭が胸について帽子が地面側を向いて「転んだ人」の輪郭が消える。
        // 窓は 0.24 秒の腕より長い 0.40 秒 (頭を腕と同じ速さで戻すと帽子が
        // 1 コマ 0.28 m 飛ぶ: 点検)。tw2 が 0 になると lerp は T.headRot を
        // そのまま返すので、窓の終わりで飛び出しが無い
        const tw2 = smooth(1 - elapsed / 0.40);
        if (tw2 > 0) T.headRot = lerp(T.headRot, -0.28, tw2);
        // 十周目: つまずんだ瞬間に胴を前へ倒す (つまずきの形)。windmill と
        // 丸まりより先に傾みが読めて、遠くから「転んだ」が分かる
        const tp = smooth(1 - elapsed / 0.14);
        if (tp > 0) T.chestRot = lerp(T.chestRot, 0.50, tp);
        break;
      }
      case 'up': { // 手をついてから立つ (動きの部屋の起き上がりと同じ形)
        getupPose(u, T, TUCK, groundY0);
        T.armZL = T.armZR = 0;
        // 七周目: 立ち上がりの終わり、腕を前へ送って送り出す (土を払う一歩)。
        // 起き上がりが「立って終わり」で止まって見えないための最后一歩
        const out = smooth((u - 0.86) / 0.14);
        T.upperArmL = lerp(T.upperArmL, -0.55, out);
        T.upperArmR = lerp(T.upperArmR, -0.55, out);
        T.foreArmL = lerp(T.foreArmL, -0.45, out);
        T.foreArmR = lerp(T.foreArmR, -0.45, out);
        upTwist(T, u); // 八周目: ひねりと交互の腕・早い頭上げ
        break;
      }
      case 'stagger': { // 両手を広げて、体が後ろへ傾く (A08: 遠くから読める形)
        staggerPose(T, elapsed); // 十周目: jampose.js へ移設 (400 行制限のため)
        break;
      }
      case 'pushed': { // 押された向きへ体が傾く (横からの押しの向きは sim の vx)
        pushedPose(T, p, elapsed); // 十周目: jampose.js へ移設 (400 行制限のため)
        break;
      }
      case 'win': { // 両手を上げて喜ぶ
        // 十周目: 跳ねが絵に出る形。腿は抱えたまま (ひざを伸ばすと靴の底が
        // 地面につき shoeLift が腰を留める — 三十九周目の教訓)。跳ねと同位相で
        // 腕は交互に振り、頭と胴は振る側へゆっくり向く
        const h = Math.abs(Math.sin(elapsed * 7));
        const sw = Math.sin(elapsed * 7);
        T.hipsY = HIP_RUN + 0.09 * h;
        T.hipsZ = 0;
        T.hipsRot = 0.05;
        T.chestRot = 0.05;
        T.headRot = -0.25;
        T.thighL = T.thighR = -0.45;
        T.shinL = T.shinR = 0.9;
        T.shoeL = T.shoeR = 0.15;
        T.upperArmL = -2.7 + 0.25 * sw; T.upperArmR = -2.7 - 0.25 * sw;
        T.foreArmL = T.foreArmR = -0.2;
        T.handL = T.handR = 0;
        T.armZL = 0.25; T.armZR = -0.25;
        T.chestYaw = 0.10 * Math.sin(elapsed * 3.5);
        T.headYaw = 0.08 * Math.sin(elapsed * 3.5);
        break;
      }
      default: {
        runPose((p.dist / CYCLE + phase) % 1, T);
        chargeRun(T, gait, surgeValue(gait, p));
      }
    }
  }

  function apply() {
    parts.hips.position.set(0, A.hipsY, A.hipsZ);
    parts.hips.rotation.x = A.hipsRot;
    parts.hips.rotation.z = A.hipsRoll;
    parts.chest.rotation.x = A.chestRot;
    parts.chest.rotation.y = A.chestYaw;
    parts.chest.rotation.z = A.chestRoll;
    parts.head.rotation.x = A.headRot;
    parts.head.rotation.y = A.headYaw;
    for (const side of ['L', 'R']) {
      parts['thigh' + side].rotation.x = A['thigh' + side];
      parts['shin' + side].rotation.x = A['shin' + side];
      parts['shoe' + side].rotation.x = A['shoe' + side];
      parts['upperArm' + side].rotation.x = A['upperArm' + side];
      parts['upperArm' + side].rotation.z = A['armZ' + side];
      parts['foreArm' + side].rotation.x = A['foreArm' + side];
      parts['hand' + side].rotation.x = A['hand' + side];
    }
  }

  // p: { st, dist }。1 回呼ぶごとに dt ぶん進める
  function update(p, dt) {
    if (p.st !== st) {
      for (const f of ALLF) from[f] = A[f];
      st = p.st;
      elapsed = 0;
      blend = 0;
      rotPending = true;
      prevK = -1; // state 変わりの位相飛びで接地と誤認しない
    }
    // 接地の瞬間 (五周目): 位相 ph = dist/CYCLE + phase の 1/2 刻みの境界を越えたか。
    // 境界 k=偶数 は q=0 (左足の着地)、k=奇数 は q=0.5 (右足)
    const ph = p.dist / CYCLE + phase;
    const k1 = Math.floor(ph * 2);
    stepSide = 0;
    if (st === 'run' && prevK >= 0 && k1 > prevK) stepSide = (k1 % 2 === 0) ? 1 : 2;
    prevK = k1;
    elapsed += dt;
    if (p.pulled > 0) recT = 0; else recT += dt; // つかまれ終わりからの経過 (五周目)
    target(p);
    if (rotPending) {
      // state の始めに、hipsRot の差を最短弧でとる (逆さまを通らない)
      rotT0 = T.hipsRot;
      rotOffset = from.hipsRot + wrapPi(rotT0 - from.hipsRot) - rotT0;
      rotPending = false;
    }
    const tgtRot = T.hipsRot + rotOffset;
    if (!init) {
      // 最初のコマ: 混ぜの出発点も今の pose にする (ゼロ pose から混ぜて崩れないように)
      for (const f of ALLF) { A[f] = T[f]; from[f] = T[f]; }
      A.hipsRot = tgtRot;
      init = true;
    } else {
      blend = Math.min(1, blend + dt / BLEND);
      const k = smooth(blend);
      for (const f of ALLF) A[f] = lerp(from[f], T[f], k);
      A.hipsRot = lerp(from.hipsRot, tgtRot, k);
    }
    const lift = shoeLift(A);
    if (lift > 0) A.hipsY += lift;
    apply();
    // 十四周目 (A03): 坂に沿った傾き (MOTION 8「体は坂の傾きに合わせる」)。
    // p.pitch = game.js が atan(env.rate(d)) で渡すラジアン。person の
    // rotation order は YXZ (person.js) なので、向き (y) のあとに体の pitch。
    // 傾きの速さは rateFn の 6 m まぜで決まるのでなめらか (混ぜは要らない)。
    // pitch を渡さない時 (点検・動きの部屋) は触らない (0 のまま)
    if (typeof p.pitch === 'number') parts.person.rotation.x = p.pitch;
    // 髪と尾のゆれ (A03 四周目): 走りは上下のゆれ (1 足周期に 2 回) を少し遅れて
    // 跟踪。しがみつきの引かれるリズム・飛びつきは流れっ放し。転び・起き上がり・
    // よろけは 0 へ寄せる (丸まりの中で髪が地面を突かないように)。位相は人ごとに
    // phase でずれるので、群れの髪はそれぞれ違う時で跳ねる
    let swayT = 0;
    if (st === 'run' || st === 'jump') {
      swayT = 0.5 * Math.sin(4 * Math.PI * (p.dist / CYCLE + phase) - 0.9) * gait.bob;
      // 六周目 (A08): じゃまの最中は髪・尾・帽子を「がしがしするゆれ」と
      // 同期させる。引かれる (pulled) は腕のばたつきと同じ位相、手を伸ばす
      // (tell) はゆっくり。後ろから見た時の帽子と尾が一緒に動いて、
      // 遠くからでも「ここでじゃまが起きた」が読める
      if (p.pulled > 0) swayT = 0.55 * Math.sin(elapsed * 5.6 - 0.9);
      else if (p.tell > 0) swayT = 0.24 * Math.sin(elapsed * 6);
    } else if (st === 'cling') {
      swayT = 0.45 * Math.sin(elapsed * 9 + phase * 6.283);
    } else if (st === 'dive') {
      swayT = 0.4;
    } else if (st === 'pushed') {
      swayT = 0.42 * Math.sin(elapsed * 9) * Math.exp(-elapsed * 4); // 傾きのゆれに跟踪
    } else if (st === 'stagger') {
      swayT = 0.4 * Math.sin(elapsed * 5.2 + 1); // 足もがきと同じ位相
    }
    hairS += (swayT - hairS) * Math.min(1, dt * 10);
    if (hairPt) hairPt.rotation.x = hairBase + hairS * 0.6; // 四周目: 0.5 では範囲 0.19 (点検 0.2)
    if (hairBack) hairBack.rotation.x = hairS * 0.2;
    if (scarfTail) scarfTail.rotation.x = hairS * 0.3;
    // 帽子のゆれ (五周目): 髪よりさらに遅れて跟踪 (二次動作)。後ろから見た時の
    // 一番大きい見分け物が、走りの rhythm で slight に跳ねる。転び・起き上がりでは
    // 0 へ戻る (丸まりの中で帽子が地面を突かないように)
    const hatT = (st === 'run' || st === 'jump' || st === 'pushed' || st === 'stagger') ? hairS : 0;
    hatS += (hatT - hatS) * Math.min(1, dt * 6);
    if (hat) hat.rotation.x = hatS * 0.22;
  }

  return { update, get state() { return st; }, get stepSide() { return stepSide; } };
}