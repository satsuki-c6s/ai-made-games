// じゃまの形 (A08): 手を伸ばす (tell)・引っ張った後の腕・押し返しの腕・
// 服をつかまれた (pulled)・つかまれ終わりからの取り返す の 5 つの overlay。
// gamemotion.js の run の中に呼ぶ (RULES 11 の 1 file 400 行のため分けた)。
// 動きの計算 (sim) には触らない。pose の上書きだけ。
import { clamp, lerp, smooth, HIP_RUN } from './motion.js';

const TELL_DUR = 0.35; // 手を伸ばす時間 (RULES 5)

export function jamRunPose(T, p, elapsed, recT) {
  if (p.tell > 0) { // 走りながら片手を相手の方へ (RULES 9・MOTION 8・A08)
    // 三周目: 腕は水平より上へ・体ごと相手へ寄せる (踏み込み)・手はゆっくり
    // 掴む。離れて見ても 1 本の腕だけだと読めないため、傾き+ひねり+踏み込み
    // を 1 つの形にする (速い震えは遠くから震えに見えるので遅いゆれ)
    // 五周目: 突き出す前に手を一度後ろへ引く (wind-up)。遠くからでも
    // 「手を伸ばす」が 引く→突き出し の 2 動きで読める
    const w = smooth(clamp(Math.min(TELL_DUR - p.tell, p.tell) / 0.08, 0, 1));
    const s = (p.dx || 0) >= 0 ? 1 : -1; // 世界の +x = 人の右
    const side = s > 0 ? 'R' : 'L';
    const grab = 0.10 * Math.sin(elapsed * 6); // ゆっくり掴むゆれ
    const ph = TELL_DUR - p.tell; // tell の経過秒
    const k = smooth(clamp((ph - 0.08) / 0.06, 0, 1)); // 引く → 突き出し
    const armT = lerp(0.55, -1.95 + grab, k);
    T['upperArm' + side] = lerp(T['upperArm' + side], armT, w); // 腕を水平より上へ
    T['foreArm' + side] = lerp(T['foreArm' + side], -0.06, w);
    T['armZ' + side] = lerp(T['armZ' + side], s > 0 ? -0.30 : 0.30, w);
    // 八周目: 突き出しの終わりにひじを曲げて掴む (開く→突き→掴む)。
    // 遠くから「服を掴んだ」がひじの曲がりで読める (伸ばしたまま止まる
    // のより、曲がりが一件増える)
    const gk = smooth(clamp((ph - 0.18) / 0.08, 0, 1));
    T['foreArm' + side] = lerp(T['foreArm' + side], -1.50, w * gk);
    T.chestRoll = lerp(T.chestRoll, 0.24 * s, w);
    T.chestYaw = lerp(T.chestYaw, -0.34 * s, w); // 胴と頭を相手侧へひねる
    T.headYaw = lerp(T.headYaw, -0.30 * s, w);
    T.chestRot += 0.16 * w; // 体ごと相手へ寄せる (踏み込み)
    // 七周目: 追っかけカメラ (後ろから) では 1 本の腕は体の後ろに隠れる。
    // 突き出さない側の腕を後ろへ引いて開け、影の非対称を作る
    // (引く腕 + ひねり + 踏み込み + 突き出しの腕 で、後ろからでも読める)。
    // 腰は回さない: 走りの足は腰の局所面で IK が解けていて、腰を横に回すと
    // 地面の着地した靴が横へずれる (すべり) ので、傾きは胴 (chestRoll) だけ
    const free = s > 0 ? 'L' : 'R';
    T['upperArm' + free] = lerp(T['upperArm' + free], 0.55, w);
    T['foreArm' + free] = lerp(T['foreArm' + free], -0.75, w);
    T['armZ' + free] = lerp(T['armZ' + free], s > 0 ? 0.35 : -0.35, w);
    // 十周目: 引く時に頭を下げる (的を見る)。後ろから見た時、帽子が沈む
    // ので「体を溜める」が読める。脚は動かさない (走りの靴はすべらない)
    const dip = smooth(clamp(1 - Math.abs(ph - 0.05) / 0.09, 0, 1));
    T.headRot += 0.26 * dip;
  }
  if (p.grab > 0) { // 服を引っ張った直後: 腕を相手の方へ伸ばしたまま (A08)
    const w = smooth(clamp(Math.min(p.grab / 0.08, (0.3 - p.grab) / 0.10), 0, 1));
    T.upperArmL = lerp(T.upperArmL, -1.45, w);
    T.upperArmR = lerp(T.upperArmR, -1.45, w);
    T.foreArmL = lerp(T.foreArmL, -0.25, w);
    T.foreArmR = lerp(T.foreArmR, -0.25, w);
    T.chestRot = lerp(T.chestRot, 0.22, w); // 体は前へ
  }
  if (p.follow > 0) { // 押す・押し返しが決まった直後: 手を相手へ伸ばしたまま (A08 二周目)
    const w = smooth(clamp(Math.min(p.follow / 0.08, (0.3 - p.follow) / 0.10), 0, 1));
    const s = p.fs || 0;
    if (s !== 0) { // 横の押し: 押した側の腕を横へ伸ばしたまま
      const side = s > 0 ? 'R' : 'L';
      T['upperArm' + side] = lerp(T['upperArm' + side], -1.6, w);
      T['foreArm' + side] = lerp(T['foreArm' + side], -0.15, w);
      T.chestRoll = lerp(T.chestRoll, 0.16 * s, w);
    } else { // 押し返す: 両手を前へ伸ばしたまま (押し返した後の形)
      T.upperArmL = lerp(T.upperArmL, -1.3, w);
      T.upperArmR = lerp(T.upperArmR, -1.3, w);
      T.foreArmL = lerp(T.foreArmL, -0.25, w);
      T.foreArmR = lerp(T.foreArmR, -0.25, w);
    }
  }
  if (p.pulled > 0) { // 服をつかまれた: 体が後ろへ引かれ・腕をばたつかせる (A08)
    // 二周目: 傾きを深く・ばたつきをゆっくり (速いゆれは遠くから震えに見え、
    // 遅い大きなゆれは「引かれてがしがしする」形として読める)
    // 三周目: つかまれた瞬間に強く後ろへ引かれる (jerk) が、そのあと傾きに
    // 収まる。ばたつきはゆっくり大きなゆれ (速い震えは遠くから読めない)
    const w = smooth(clamp(Math.min((0.6 - p.pulled) / 0.10, p.pulled / 0.15), 0, 1));
    const jerk = Math.exp(-(0.6 - p.pulled) * 7) * w;
    T.hipsRot = lerp(T.hipsRot, -0.38, w) - 0.26 * jerk; // つかまれた瞬間に後ろへ引かれる
    T.chestRot = lerp(T.chestRot, -0.26, w) - 0.14 * jerk;
    T.headRot = lerp(T.headRot, -0.34, w); // つかまった方 (後ろ) を見る
    // 七周目: 両腕同じ位相のばたつきは「両方震えてる」に見え、遠くから読めない。
    // 上側の腕はつかまれた所へかじ取るように高く、下側の腕は低くばたつかせる
    // (非対称な 2 本の腕 = 「後ろからつかまれている」の影)
    const fl = Math.sin(elapsed * 5.6) * 0.48;
    T.upperArmL = lerp(T.upperArmL, 1.15 + fl, w); // 上側の腕はかじ取る
    T.upperArmR = lerp(T.upperArmR, 0.62 - 0.6 * fl, w); // 下側の腕はばたつく
    T.foreArmL = lerp(T.foreArmL, -0.6, w);
    T.foreArmR = lerp(T.foreArmR, -0.6, w);
    T.armZL = lerp(T.armZL, 0.6, w);
    T.armZR = lerp(T.armZR, -0.6, w);
    // 八周目: 胴と頭をばたつきよりゆっくりひねる (もがきのゆれ)。
    // 腕のばたつき (5.6 Hz) と別の遅い位相 (2.8 Hz) で、後ろから見た時
    // 「引かれてがしがしする」が肩の回りでも読める
    const tw = Math.sin(elapsed * 2.8 + 1.0);
    T.chestYaw = lerp(T.chestYaw, 0.22 * tw, w);
    T.headYaw = lerp(T.headYaw, -0.26 * tw, w);
    // 十周目: 肩と頭をひねりと同じ遅い位相で横へ振る (引かれてグラグラされる)。
    // 追っかけカメラ (上から後ろ) では後ろへの傾きは つぶれて読めないが、
    // 肩の振りは読める。腰は動かさない (走りの靴がすべらない)、胴と頭だけ
    T.chestRoll = lerp(T.chestRoll, 0.20 * tw, w);
    T.headRot += -0.10 * w * Math.sin(elapsed * 5.6 - 0.9); // ばたつきと同じ位相で上下
  }
  if (p.pulled <= 0 && recT < 0.22) { // 五周目: つかまれ終わり、体を送り出し
    //して取り返す (前へ・腕は前でバランス)。引かれた後の「取り返す」が
    // 遠くから読める。入と出をなめらかに (飛ばない)
    const w = smooth(clamp(Math.min(recT / 0.06, (0.22 - recT) / 0.08), 0, 1));
    T.chestRot += 0.30 * w;
    T.headRot += 0.10 * w;
    T.upperArmL = lerp(T.upperArmL, -0.75, w);
    T.upperArmR = lerp(T.upperArmR, -0.75, w);
    T.foreArmL = lerp(T.foreArmL, -0.5, w);
    T.foreArmR = lerp(T.foreArmR, -0.5, w);
  }
}

// 八周目 (A08): 押された時、ひざが抜けて体が沈む (縦の沈み)。
// 追っかけカメラ (上から後ろ) では傾きより縦の動きが読める。靴は shoeLift が
// 沈みを受け止めるので、沈みは「ひざが抜けた形」としてそのまま見える
// (靴底は地面のまま、腰だけ下がる)
export function pushDip(T, elapsed) {
  const c = Math.sin(Math.PI * clamp(elapsed / 0.3, 0, 1));
  T.hipsY -= 0.06 * c;
  // ひざの抜きは深めに (腰は靴の一番低い所についているため、抜きが浅い
  // と沈みが見えない)。靴底は地面と平行のまま (つま先下がりで見せない)
  T.thighL -= 0.40 * c; T.thighR -= 0.40 * c;
  T.shinL += 0.75 * c; T.shinR += 0.75 * c;
  T.shoeL -= 0.60 * c; T.shoeR -= 0.60 * c;
}

// 八周目 (A08): よろける時、頭が大げさに上下する (もがきの弾み)。
// 腰は shoeLift が地面についている間の高さを選ぶので、腰に足しても
// 打ち消される。縦の弾みは足のはさみ (gamemotion の振幅) と頭の上下で出す
export function staggerHop(T, elapsed) {
  T.headRot += 0.16 * Math.sin(elapsed * 5.2 + 1.0);
}

// 八周目 (A08): 起き上がりで胴をひねり、腕は交互に押し上げる (非対称の押し上げ)。
// 頭は早く上げて、帽子と顔が立つ前見える。両手同じの起き上がりより
// 「転がって起きた」の影が非対称で読める
export function upTwist(T, u) {
  const s = Math.sin(Math.PI * clamp(u, 0, 1));
  T.chestYaw += 0.34 * s;
  T.headYaw -= 0.34 * s;
  T.upperArmR += 0.22 * s;
  T.upperArmL -= 0.12 * s;
  T.headRot -= 0.50 * smooth(clamp((u - 0.10) / 0.35, 0, 1)) * (1 - smooth(clamp((u - 0.70) / 0.30, 0, 1)));
  // 十周目: 立ち上がりの終わり、体がグラグラして落ち着く (よろけながら起きた)。
  // 遠くから「起きたばかりでまだ揺れている」が最後のゆれで読める。
  // u=1 で 0 になるので走りへの混ぜ (つなぎ) に飛び出しが無い
  const wob = smooth(clamp((u - 0.70) / 0.10, 0, 1)) * (1 - smooth(clamp((u - 0.90) / 0.10, 0, 1)));
  T.hipsRoll += 0.13 * Math.sin((u - 0.70) * 40) * wob;
  T.armZL += 0.30 * wob;
  T.armZR -= 0.30 * wob;
}

// 十周目 (A08): stagger の形 (gamemotion から移設)。よろける: 体が後ろへ
// 傾き・両手を広げ・足もがく・横へよろけ・縦のバウンド。始めにひざが抜けて
// 沈む (縦の読み。shoeLift が沈みを受け止めるので「ひざが抜けた」が見える)
export function staggerPose(T, elapsed) {
  T.hipsY = 0.52;
  T.hipsZ = 0;
  T.hipsRot = -0.36;
  T.chestRot = -0.16;
  // 十三周目 (A08): 頭のゆれを 13 Hz の細かい震えから 5.2 Hz の弾み (staggerHop)
  // に一本化する。速い震えは遠くから「震えてる」に見え、遅い弾みは「よろけて
  // いる」に見える (二十六周目の教訓と同じ)
  T.headRot = 0.10;
  // 十三周目 (A08): 横へのよろけを 8 Hz → 4.6 Hz・振幅 0.10 → 0.13 に。
  // 遅い大きなゆれは遠くから「グラグラよろけている」が読める (震えではない)
  T.hipsRoll = 0.13 * Math.sin(elapsed * 4.6);
  // 五周目: 足もがいて取り返す (はさみ足)。ゆっくり大きなゆれ
  const sc = Math.sin(elapsed * 5.2);
  T.thighL = 0.15 + 0.30 * sc; T.thighR = -0.10 - 0.30 * sc;
  T.shinL = 0.25 - 0.10 * sc; T.shinR = 0.15 + 0.10 * sc;
  T.shoeL = T.shoeR = 0;
  T.upperArmL = T.upperArmR = -0.45;
  T.foreArmL = T.foreArmR = -0.4;
  T.handL = T.handR = 0;
  T.armZL = 1.25 + 0.1 * Math.sin(elapsed * 11);
  T.armZR = -1.25 - 0.1 * Math.sin(elapsed * 11 + 1);
  // 十周目: 始めにひざが抜けて体が沈む (0.3 秒で収まる)。はさみ足より先に
  // 縦の沈みが読めて「よろけた」が遠くから分かる
  const bk = Math.exp(-elapsed * 7);
  T.hipsY -= 0.05 * bk;
  T.thighL = lerp(T.thighL, -0.35, bk); T.thighR = lerp(T.thighR, -0.35, bk);
  T.shinL = lerp(T.shinL, 0.55, bk); T.shinR = lerp(T.shinR, 0.55, bk);
  T.shoeL = lerp(T.shoeL, -0.40, bk); T.shoeR = lerp(T.shoeR, -0.40, bk);
  staggerHop(T, elapsed); // 八周目: 縦のバウンド
}

// 十周目 (A08): pushed の形 (gamemotion から移設)。押された向きへ体が傾き
// (オーバーシュートしてゆれながら収まる)・非対称の腕・踏みとどまりの一歩・
// ひざが抜けて沈む。十周目: 押された側の腕がバランス取りに一回だけ風車する
export function pushedPose(T, p, elapsed) {
  T.hipsY = HIP_RUN;
  T.hipsZ = 0;
  T.hipsRot = 0.20;
  T.chestRot = 0.10;
  T.headRot = -0.10;
  T.thighL = T.thighR = -0.2;
  T.shinL = T.shinR = 0.3;
  T.shoeL = T.shoeR = 0;
  T.handL = T.handR = 0;
  const dir = (p.vx || 0) >= 0 ? 1 : -1;
  // 三周目: 押された瞬間に深く傾く (オーバーシュート) が、ゆれながら収まる
  const over = 0.16 * Math.exp(-elapsed * 8);
  const sway = 0.06 * Math.sin(elapsed * 10) * Math.exp(-elapsed * 5);
  T.hipsRoll = dir * (0.46 + over + sway);
  T.chestRoll = dir * (0.32 + over * 0.6 + sway * 0.5);
  T.chestYaw = 0.22 * dir; // 押した側 (傾きの逆向き) を見る
  T.headYaw = 0.16 * dir;
  // 腕は非対称: 押された側へ伸びる腕・反対側へ後ろへ広げる腕 (A08 二周目)
  const lead = dir > 0 ? 'R' : 'L';
  const back = dir > 0 ? 'L' : 'R';
  T['upperArm' + lead] = -0.5; // 押された向きへ手を出してバランス
  T['foreArm' + lead] = -0.3;
  T['armZ' + lead] = dir > 0 ? -0.2 : 0.2;
  T['upperArm' + back] = 0.85; // 反対側は後ろへ大きく振る
  T['foreArm' + back] = -0.6;
  T['armZ' + back] = dir > 0 ? 1.0 : -1.0;
  // 十周目: 押された側の腕がバランス取りに風車する (収束するゆれ)。
  // 遠くから「転びかけたのが腕で踏ん張った」が読める
  const wm = 0.40 * Math.sin(elapsed * 12) * Math.exp(-elapsed * 5);
  T['upperArm' + lead] += wm;
  T['foreArm' + lead] += -0.30 * wm;
  // 七周目: 傾きが収まる時、前側の足を一歩送出して踏みとどまる
  const step = Math.sin(Math.PI * clamp((elapsed - 0.14) / 0.16, 0, 1));
  if (dir > 0) {
    T.thighR -= 0.45 * step; T.thighL += 0.30 * step;
    T.shinR += 0.25 * step; T.shinL -= 0.15 * step;
  } else {
    T.thighL -= 0.45 * step; T.thighR += 0.30 * step;
    T.shinL += 0.25 * step; T.shinR -= 0.15 * step;
  }
  pushDip(T, elapsed); // 八周目: ひざが抜けて沈む (縦の沈み)
}