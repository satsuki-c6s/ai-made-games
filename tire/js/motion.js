// 人の動き。MOTION.md 3: run → つまずいて前へ 1 回転 (fall) → 手をついて起き上がる (getup) → 走り出す。
// 7.5 秒で 1 回り。足の位相は「進んだ距離」で進めるので、着地している靴は地面の同じ場所に止まる。
// ひざは前へ・ひじは後ろへ。関節は 2 本ヒジの IK で決める。
import * as THREE from 'three';

const LOOP = 7.5;
const SPEED = 7.5;
export const CYCLE = 3.0;      // 1 足周期の進み方 (m)。2 歩 = 5 歩/秒
const STANCE = 0.2;     // 周期のうち靴が地面にいる割合
const THIGH = 0.29, SHIN = 0.28, UARM = 0.24, FARM = 0.22;
export const HIP_RUN = 0.55;   // 走り中の腰の高さ
const REACH = 0.30;     // 着地/蹴り出しの、腰から前方/後方へのずれ
const TRAVEL = 0.60;    // 着地中有る進み方 (2*REACH)
const LOOP_DIST = 40.5; // 1 周間の進み方 (m)

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

function speedAt(u) {
  if (u < 4.0) return SPEED;
  if (u < 5.3) return SPEED * (5.3 - u) / 1.3;
  if (u < 6.5) return 0;
  if (u < 7.0) return SPEED * (u - 6.5) / 0.5;
  return SPEED;
}

function distInLoop(u) {
  if (u < 4.0) return SPEED * u;
  if (u < 5.3) { const x = u - 4.0; return 30 + SPEED * x - (SPEED / 2.6) * x * x; }
  if (u < 6.5) return 34.875;
  if (u < 7.0) { const x = u - 6.5; return 34.875 + SPEED * x * x; }
  return 36.75 + SPEED * (u - 7.0);
}

// 2 本ヒジの IK (縦の面)。bend=+1 でひざは前、bend=-1 でひじは後ろへ曲がる。
// 返すのは「地面に対して」の上腕/前腕の回り angles。
export function ik2(hz, hy, fz, fy, l1, l2, bend) {
  let dz = fz - hz, dy = fy - hy;
  let d = Math.hypot(dz, dy) || 1e-6;
  const dmin = Math.abs(l1 - l2) + 0.002, dmax = l1 + l2 - 0.004;
  if (d > dmax || d < dmin) {
    const s = (d > dmax ? dmax : dmin) / d;
    fz = hz + dz * s; fy = hy + dy * s; dz = fz - hz; dy = fy - hy; d = Math.abs(d > dmax ? dmax : dmin);
  }
  const alpha = Math.atan2(dz, -dy);
  const cosd = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const delta = Math.acos(cosd);
  const dir = alpha + bend * delta;
  const kz = hz + l1 * Math.sin(dir);
  const ky = hy - l1 * Math.cos(dir);
  const alpha2 = Math.atan2(fz - kz, ky - fy);
  return { wThigh: -dir, wShin: -alpha2, fz, fy };
}

// 1 足周期 (q: 0..1) の、靴首の目標 (z: 前へ、y: 首の高さ、pitch: つま先が下)。
// 着地中は z が +REACH → -REACH へ、体と同じだけ進んで地面に止まる。
const SWING_KEYS = [
  [0.00, -REACH, 0.162, 0.55],
  [0.18, -0.10, 0.42, 0.40],
  [0.55, 0.16, 0.30, 0.15],
  [1.00, REACH, 0.10, 0.03],
];
function footCycle(q) {
  if (q < STANCE) {
    const k = q / STANCE;
    if (k < 0.5) return { z: REACH - TRAVEL * k, y: 0.08, pitch: 0 };
    const pitch = 0.55 * (k - 0.5) / 0.5; // 蹴り出し: かかとが先に上がる
    return { z: REACH - TRAVEL * k, y: 0.08 * Math.cos(pitch) + 0.18 * Math.sin(pitch), pitch };
  }
  const k = (q - STANCE) / (1 - STANCE);
  for (let i = 0; i < SWING_KEYS.length - 1; i++) {
    const a = SWING_KEYS[i], b = SWING_KEYS[i + 1];
    if (k >= a[0] && k <= b[0]) {
      const s = smooth((k - a[0]) / (b[0] - a[0]));
      return { z: lerp(a[1], b[1], s), y: lerp(a[2], b[2], s), pitch: lerp(a[3], b[3], s) };
    }
  }
  return { z: REACH, y: 0.08, pitch: 0 };
}

// 丸まり (転がる間) の部品ごとの回り。基本の値は tune.js/tune2/tune3 で選んだ
// (headRot 2.8 = あごを胸に・頭の箱がめりこまない。chestRot 0.55 で胴の回り合計 ≒ 385 度、決まり 270〜400)。
// A01 十四周目: 腿の抱え込みを深くした (膝を胸にもっと・かかとをおしりに)。前は
// 回り角 250〜300 度で腰が地面について座って見える window があった (probe-f145b:
// hips-lowest 8 コマ・頭が 0.56 まで上がる)。腿を深くすると骨盤が球の中に収まる。
export const TUCK_DEFAULT = { chestRot: 0.78, headRot: 2.8, thigh: -1.95, shin: 2.7, shoe: 0.25, upperArm: -1.0, foreArm: -2.2, hipsY: [0.52, 0.09] };
// A01 四周目: 丸まりは回る角とともに「呼吸する」(回りが進むほど抱え込み、終わりには
// 開いて受けの構え)。P の関数なので地面プロファイルの表を (b, P) で前計算でき、
// 「地面に付いて、めりこまない」性質は保たれる。P=0 と 2π では TUCK そのもの (つなぎ不変)。
// A01 十周目: 開く窓を分けた (足 → 腕 → 胴と頭。前は全部同じ窓で「箱が開く」絵)。
// 寄せるのはもっと早く (頭が地面を突く前に球ができる)。
export const TUCK_TIGHT = { chestRot: 0.95, headRot: 2.8, thigh: -2.15, shin: 2.95, shoe: 0.25, upperArm: -1.15, foreArm: -2.45 };
// q: 1 回転の割合 (0..1)。部品ごとの開く窓 (足 → 腕 → 胴と頭)
export function tuckAt(P, out, base = TUCK_DEFAULT, tight = TUCK_TIGHT) {
  const q = ((P % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (2 * Math.PI);
  const sIn = smooth(q / 0.28);                            // 寄せる: 頭が下がる間に球ができる
  // 十四周目: 開く窓を後ろへ (足 0.70 → 0.80)。前は回り角 252 度から腿が緩み、
  // 逆さまの間に腰が沈んだ (受けの構えは受けの時間: 着地は q 0.8 以降)
  const sLegs = sIn * (1 - smooth((q - 0.80) / 0.18));    // 足が先に開く (受けの構え)
  const sArms = sIn * (1 - smooth((q - 0.82) / 0.18));    // 腕はひざを離す
  const sTorso = sIn * (1 - smooth((q - 0.84) / 0.16));   // 胴と頭が最後に見上げる
  out.chestRot = lerp(base.chestRot, tight.chestRot, sTorso);
  out.headRot = lerp(base.headRot, tight.headRot, sTorso);
  out.thigh = lerp(base.thigh, tight.thigh, sLegs);
  out.shin = lerp(base.shin, tight.shin, sLegs);
  out.shoe = lerp(base.shoe, tight.shoe, sLegs);
  out.upperArm = lerp(base.upperArm, tight.upperArm, sArms);
  out.foreArm = lerp(base.foreArm, tight.foreArm, sArms);
  return out;
}

// 転がりの回り角 (前へ 1 回転。単調 = 「後ろへ戻らない」も保つ)。動きの部屋と遊びの両方がこの 1 本。
// A01 十周目: 「始めから速く回る」形は試したが、1 コマ上限 (頭 0.10 m・帽子 0.2 m・
// 頭の向き 30 度) は 0.2 秒の丸まり混ぜがほぼ使い切ってあり、混ぜの間に足す余地は
// 角速度 2.5 rad/s ほどまで (probe-f105: 始め 373 度/秒で帽子 0.28・頭 0.23・33 度 FAIL)。
// 「置き転がり」の直しは丸まりの形 (tuckAt の十周目) の方にある。
export function rollAngle(u2) {
  return Math.PI * (1 - Math.cos(Math.PI * u2));
}

// つまずから丸まるまでの時間 0.2 秒: 頭の向き 1 コマ ≦30 度・帽子 1 コマ ≦0.2 (0.15 秒だと 31 度/コマ)。決まりの 0.12〜0.2 の上限
export const FALL_BLEND = 0.2;
// 転がり中、体の一番低い所と地面のあか (めりこまない・浮かないの両取り)。点検の
// AABB (箱の角) は頂点より沈む: 0.008→0.014 (四周目)、0.014→0.018 (十周目・抱え込み
// を深くして chestRot 0.72)。現在 AABB -0.014・頂点 -0.000・浮き 0.026 (上限 0.05 の内)。
export const CONTACT = 0.018;

export const FIELDS = ['hipsY', 'hipsZ', 'hipsRot', 'chestRot', 'chestRoll', 'headRot', 'chestYaw', 'headYaw',
  'thighL', 'thighR', 'shinL', 'shinR', 'shoeL', 'shoeR',
  'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'handL', 'handR'];

export function runPose(p, A) {
  // 上下: 1 足周期 (2 歩) に 2 回。着地の中ほど (p≈0.10) が一番低く、両足が飛ぶ間が一番高い。
  // A01 九周目: 歩は「メトロノーム」でない。2 つの弾みを足周期の調和でずらし
  // (でこぼこ)、振幅 0.034 (上下のゆれ 7〜8 cm = 本物の走りの 5〜8 cm の内)。
  const bob = -Math.cos(4 * Math.PI * (p - 0.10));
  A.hipsY = HIP_RUN + 0.034 * bob + 0.008 * Math.cos(2 * Math.PI * p + 0.7);
  A.hipsZ = 0;
  A.hipsRot = 0.18;           // 胴は少し前に傾く
  // ひねり: 肩は 1 足周期に 1 回、足と逆の回り方。腰は回さない (回すと着地した足が
  // 横へずれる = すべり)。頭は向きを戻して正面を見る (世界の回りは 0.2 倍だけ)。
  // 九周目: ひねり 0.15 (深く)、頭の遅れ 0.07 (首が追いかける間を長く)。
  const yaw = 0.15 * Math.sin(2 * Math.PI * p + 1.0);
  A.chestYaw = yaw;
  // 六周目: 頭のひねり/うなずきは胴より遅れて追う (二次動作)、胴は横に傾く (肩の
  // 入れ替わり)。九周目: 横の傾きに歩ごとの成分を足す (1 歩に 1 回)。
  // A01 十四周目: 頭を腰の振動から安定させる (secondary motion)。前は頭の上下が
  // 腰とまったく同じ (probe-f145: 頭 7.6 cm・腰 7.7 cm) で、頭が腰の剛体延長に見えた。
  // 本物の走りは首と背が吸収して頭が一番安定する所 (probe-f145b: 頭 3.9 cm・腰 7.7 cm)。
  // 腰の bob を頭の向きで半分キャンセルする (chest は腰の子なので胸の pitch で補う)。
  const bobComp = -0.5 * (A.hipsY - HIP_RUN); // 腰の上下ぶんの半分を頭の pitch で戻す
  A.headPitchComp = bobComp;
  A.headYaw = -0.8 * 0.15 * Math.sin(2 * Math.PI * (p - 0.07) + 1.0);
  A.chestRot = 0.12 + 0.03 * Math.sin(4 * Math.PI * p + 2.2); // 胴は歩ごとに少し脈打つ
  A.chestRoll = -0.045 * Math.sin(2 * Math.PI * p) + 0.016 * Math.sin(4 * Math.PI * p + 1.2);
  A.headRot = -0.25 + 0.06 * Math.sin(4 * Math.PI * (p - 0.07) + 2.2) + bobComp * 2.2;
  const hr = A.hipsRot;
  const hz = -0.03 * Math.sin(hr);
  const hy = A.hipsY - 0.03 * Math.cos(hr);
  for (const side of ['L', 'R']) {
    const q = side === 'L' ? p : (p + 0.5) % 1;
    const f = footCycle(q);
    const r = ik2(hz, hy, f.z, f.y, THIGH, SHIN, 1);
    A['thigh' + side] = r.wThigh - hr;
    A['shin' + side] = r.wShin - r.wThigh;
    A['shoe' + side] = f.pitch - r.wShin;
  }
  // 腕は同じ側の足と逆に振る。六周目: 位相をねかせる (前への振りが速い)、ひじの
  // 曲がりは振りと同位相 (パンプ)。九周目: 左右を対称にしない (左腕 0.93 倍・
  // 0.04 遅れ。ぴったり鏡像だと「機械の歩み」に見える)。
  for (const [side, off, amp] of [['L', 0.54, 0.93], ['R', 0, 1.0]]) {
    const th = 2 * Math.PI * (p + off);
    const sw = Math.sin(th + 0.35 * Math.sin(th));
    A['upperArm' + side] = 0.12 + 0.55 * amp * sw;
    A['foreArm' + side] = -(1.05 + 0.55 * amp * (0.5 + 0.5 * sw));
  }
  A.handL = 0; A.handR = 0;
}

// つまずきの瞬間 (u=4.0、位相 p=0) の走り。混ぜの出発点 (毎周おなじで、位相表と合う)。
export const A0 = {};
runPose(0, A0);
// tuckAt の書き込み先 (毎コマ新しい物を作らないためのscratch。同期して使うので共用で良い)
const TK = {};

// 混ぜの部品ごとの回り (hipsY は地面プロファイルで別に決める)
export function fallFields(A0, TUCK, b, P, out) {
  out.hipsRot = lerp(A0.hipsRot, P + 0.18, b);
  // 十周目: 横の揺れに第二高調波を少し (体が平面から少しずれる。sin(P) の包みで両端 0)
  out.hipsZ = lerp(A0.hipsZ, 0.06 * Math.sin(P) + 0.018 * Math.sin(P) * Math.sin(2 * P + 0.9), b);
  out.chestRot = lerp(A0.chestRot, TUCK.chestRot, b);
  out.headRot = lerp(A0.headRot, TUCK.headRot, b);
  out.chestYaw = lerp(A0.chestYaw, 0, b); // 転がり縦の面へ (ひねりは抜く)
  out.headYaw = lerp(A0.headYaw, 0, b);
  // A01 六周目: 横の傾きも縦の面へ (A0.chestRoll は 0 なので混ぜの途中も 0。
  // 地面プロファイルの表とずれることがない)
  out.chestRoll = lerp(A0.chestRoll, 0, b);
  // A01 四周目: つまずきの瞬間、腕はまず先へ伸ばしてバランスを取り (からだが
  // 倒れ込む前に手を出す)、そのあとひざへ巻きつく。sin(π b) は両端 0 なので
  // 走りの pose と丸まりの pose は変らない (混ぜの途中だけが先へ届く)。
  const flail = -0.55 * Math.sin(Math.PI * b);
  // A01 十周目: 腕の抱きつきを左右同じにしない (sin(P) は転がりの両端 0 なので
  // 走りの混ぜと起き上がりとのつなぎは変らない)。丸まりの球がぴったり両対称で
  // ない方が「人が丸まっている」絵になる
  const asym = Math.sin(P);
  for (const side of ['L', 'R']) {
    out['thigh' + side] = lerp(A0['thigh' + side], TUCK.thigh, b);
    out['shin' + side] = lerp(A0['shin' + side], TUCK.shin, b);
    out['shoe' + side] = lerp(A0['shoe' + side], TUCK.shoe, b);
    out['upperArm' + side] = lerp(A0['upperArm' + side], TUCK.upperArm, b) + flail
      + (side === 'L' ? 0.05 : -0.035) * asym;
    out['foreArm' + side] = lerp(A0['foreArm' + side], TUCK.foreArm, b) - 0.35 * Math.sin(Math.PI * b)
      + (side === 'L' ? -0.04 : 0.03) * asym;
  }
}

// 転がり中、体が地面から浮かないための腰の高さの表。(b, P) のとき腰を 0 にした
// 体の一番低い所 (帽子除く) を測って -(それ) + 余白 とする。形は人ごとにおなじ → 共有。
const profileCache = new Map();

function buildProfile(parts, TUCK) {
  const NB = 21, NP = 49;
  const meshes = [];
  parts.person.traverse(o => { if (o.isMesh) meshes.push(o); });
  const underHat = new Set();
  parts.hat.traverse(o => underHat.add(o));
  const joints = [parts.hips, parts.chest, parts.head, parts.thighL, parts.thighR, parts.shinL,
    parts.shinR, parts.shoeL, parts.shoeR, parts.upperArmL, parts.upperArmR, parts.foreArmL, parts.foreArmR];
  const saved = joints.map(o => [o, o.position.x, o.position.y, o.position.z, o.rotation.x]);
  const F = {};
  const v = new THREE.Vector3();
  const table = [];
  const TK = {};
  for (let ib = 0; ib < NB; ib++) {
    const b = ib / (NB - 1);
    const row = [];
    for (let ip = 0; ip < NP; ip++) {
      const P = 2 * Math.PI * ip / (NP - 1);
      tuckAt(P, TK, TUCK); // 丸まりの呼吸 (P の関数) を込みで測る
      fallFields(A0, TK, b, P, F);
      parts.hips.position.set(0, 0, F.hipsZ);
      parts.hips.rotation.x = F.hipsRot;
      parts.chest.rotation.x = F.chestRot;
      parts.head.rotation.x = F.headRot;
      for (const side of ['L', 'R']) {
        parts['thigh' + side].rotation.x = F['thigh' + side];
        parts['shin' + side].rotation.x = F['shin' + side];
        parts['shoe' + side].rotation.x = F['shoe' + side];
        parts['upperArm' + side].rotation.x = F['upperArm' + side];
        parts['foreArm' + side].rotation.x = F['foreArm' + side];
      }
      parts.person.updateMatrixWorld(true);
      // 真の一番低い所: 各メッシュの頂点の min y (箱の角だけだと球で過大評価する)
      let minY = Infinity;
      for (const m of meshes) {
        if (underHat.has(m)) continue;
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (v.y < minY) minY = v.y;
        }
      }
      row.push(-minY);
    }
    table.push(row);
  }
  for (const [o, x, y, z, rx] of saved) { o.position.set(x, y, z); o.rotation.x = rx; }
  return { table, NB, NP };
}

export function getProfile(parts, TUCK) {
  // 髪形と服 (person.js の profileKey) で体の輪郭が変わる → 鍵に入れて形ごとに分ける
  const look = (parts.person.userData && parts.person.userData.profileKey) || '';
  const key = [TUCK.chestRot, TUCK.headRot, TUCK.thigh, TUCK.shin, TUCK.shoe, TUCK.upperArm, TUCK.foreArm,
    TUCK_TIGHT.chestRot, TUCK_TIGHT.thigh, TUCK_TIGHT.shin, TUCK_TIGHT.upperArm, TUCK_TIGHT.foreArm].join(',') + '|' + look;
  if (!profileCache.has(key)) profileCache.set(key, buildProfile(parts, TUCK));
  return profileCache.get(key);
}

export function profileY(prof, b, P) {
  const fb = clamp(b, 0, 1) * (prof.NB - 1);
  const fp = ((P % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (2 * Math.PI) * (prof.NP - 1);
  const i0 = Math.min(Math.floor(fb), prof.NB - 2), j0 = Math.min(Math.floor(fp), prof.NP - 2);
  const tb = fb - i0, tp = fp - j0;
  const t = prof.table;
  return lerp(lerp(t[i0][j0], t[i0 + 1][j0], tb), lerp(t[i0][j0 + 1], t[i0 + 1][j0 + 1], tb), tp);
}

function fallPose(u, A, TUCK, prof) {
  const u2 = (u - 4.0) / 1.3;
  const b = smooth((u - 4.0) / FALL_BLEND);
  const P = rollAngle(u2); // 前へ 1 回転 (360 度)。後ろへ戻らない。始めから回り、減速して終わる
  tuckAt(P, TK, TUCK); // 丸まりの呼吸 (回りが進むほど抱え込み、終わりには開く)
  fallFields(A0, TK, b, P, A);
  // 腰の高さは地面プロファイル: 体の一番低い所がいつも地面に付く (浮かない・めりこまない)
  A.hipsY = profileY(prof, b, P) + CONTACT * b;
}

export function getupPose(g, A, TUCK, groundY0) {
  A.hipsRot = 0.18;
  A.chestYaw = 0; // 起き上がりは縦の面 (走り出しの混ぜで FIELDS 経由で走りのひねりへ戻る)
  A.headYaw = 0;
  A.chestRoll = 0;
  // 重さ (A01 二周目): 震えではなく腰の曲線で読ませる: 寄せる (沈む) → 押し出す
  // (加速して上がる) → 立ち上がる (減速) → 着地を吸収。区切りは g の割合なので
  // 動きの部屋の 1.2 秒と遊びの 0.8 秒の両方で同じ形。
  const w = smooth(g / 0.22);               // 脚を丸まりから広げ、靴を地面に付ける
  // 靴は脚より早く地面と平行に (丸まりのまま平行にするとつま先がめりこむ: probe-f25)
  const wShoe = smooth(g / 0.14);
  // A01 十一周目: 沈みを二段階に (速く落ちて → ゆっくり据わる = 力を溜める間)。
  // 一段の沈みは「スルリと起きる」絵だったが、重さは「溜めてから押し出す」で読める。
  const sink1 = smooth(g / 0.16);
  const sink2 = smooth((g - 0.16) / 0.16);
  const hipsRise = smooth((g - 0.32) / 0.53); // 押し出し→立ち上がり (ease-in で加速・ease-out で減速)
  const open = smooth(g / 0.25);            // 胴は早く開く
  const headOpen = smooth(g / 0.20);        // 頭はもっと先に見上げる
  const riseC = smooth((g - 0.58) / 0.30);  // 胴は頭より遅れて立ちの高さへ
  const riseH = smooth((g - 0.50) / 0.32);  // 頭は胴より先に見上げる (頭が先 = 重さの目印)
  const pushBump = Math.sin(Math.PI * smooth((g - 0.30) / 0.40)); // 押し出しの時に胴が少し突き出す
  const dip = Math.sin(Math.PI * smooth((g - 0.85) / 0.15));      // 着地の吸収: 少し沈んでから立つ
  A.hipsY = lerp(lerp(lerp(groundY0, groundY0 - 0.06, sink1), groundY0 - 0.09, sink2), 0.55, hipsRise) - 0.022 * dip;
  // 体重の移り: 寄せる・押し出す間にゆっくり前後へ (0.95 Hz。震えではなく重さの移動)
  A.hipsZ = 0.028 * Math.sin(g * 6.0) * smooth(g / 0.25) * (1 - hipsRise);
  A.chestRot = lerp(lerp(TUCK.chestRot, 0.95, open), 0.22, riseC) + 0.06 * pushBump * (1 - riseC);
  A.headRot = lerp(lerp(TUCK.headRot, 1.15, headOpen), -0.2, riseH);
  // A01 十一周目: 重さは非対称で読ませる。押し出しの間に片方の肩が沈み (体重が
  // 手にかかっている)、立ち上がりに頭を少し横へ振る (足場を探す)。どちらも
  // sin(π) の包みで両端 0 なので、転がりとのつなぎと走り出しの混ぜは変らない。
  const load = Math.sin(Math.PI * smooth((g - 0.15) / 0.50));
  A.chestRoll = 0.040 * load;
  A.headYaw = 0.055 * Math.sin(Math.PI * smooth((g - 0.30) / 0.55));
  const hr = A.hipsRot, cr = A.chestRot; // 腰の 0.18 も込みで解く (靴が地面と平行になる)
  const hz = 0, hy = A.hipsY - 0.03;
  // 足: 丸まりから、地面について進むことのない位置へ。靴は早くから地面と平行に。
  // 十一周目: 右足は立ち上がりにゆっくり後ろへ引く (足場を探す)。左足は踏ん張る。
  const shift = Math.sin(g * 6.0) * 0.020 * (1 - hipsRise); // 体重の移り足 (ゆっくり)
  const dragR = 0.05 * smooth((g - 0.35) / 0.30);
  for (const [side, fz0] of [['L', 0.12], ['R', -0.08 - dragR]]) {
    const r = ik2(hz, hy, fz0 + (side === 'L' ? shift : -shift), 0.08, THIGH, SHIN, 1);
    A['thigh' + side] = lerp(TUCK.thigh, r.wThigh - hr, w);
    A['shin' + side] = lerp(TUCK.shin, r.wShin - r.wThigh, w);
    const flat = -(hr + A['thigh' + side] + A['shin' + side]);
    A['shoe' + side] = lerp(TUCK.shoe, flat, wShoe);
  }
  // 手: 手首の目標。付いている間 (手の先 0.05 以下) 肩が上がるので腕が伸びる =
  // 押し出しの絵。十一周目: 肩が上がると腕の届く長さが尽きて手の先は地面から
  // 離れ始める (g 0.4 ほど)。左手はそれより早く (g 0.36 から) 剥がして
  // 先に体重を移し、右手は長く (0.56 まで) 踏み込む = 重さの非対称。
  // どちらも終わり (0.10, 0.50) は同じなのでつなぎは変らない。
  const relL = smooth((g - 0.36) / 0.16);
  const relR = smooth((g - 0.56) / 0.24);
  const w2 = smooth(g / 0.22);
  // 肩の位置: 腰 (hr 回り) → 胸 (0.10) → 肩 (0.34)。hr も込みで (否则 IK が見えない肩を信じて腕が低くなる)
  const sy = A.hipsY + 0.10 * Math.cos(hr) + 0.34 * Math.cos(hr + cr);
  const sz = 0.10 * Math.sin(hr) + 0.34 * Math.sin(hr + cr);
  for (const [side, rel] of [['L', relL], ['R', relR]]) {
    let wz, wy;
    if (g < 0.18) { const k = smooth(g / 0.18); wz = lerp(0.20, 0.33, k); wy = lerp(0.30, 0.13, k); }
    else { wz = lerp(0.33, 0.10, rel); wy = lerp(0.13, 0.50, rel); }
    const r = ik2(sz, sy, wz, wy, UARM, FARM, -1);
    A['upperArm' + side] = lerp(TUCK.upperArm, r.wThigh - (hr + cr), w2);
    A['foreArm' + side] = lerp(TUCK.foreArm, r.wShin - r.wThigh, w2);
    A['hand' + side] = 0;
  }
}

export function createMotion(parts, opts = {}) {
  const P = parts;
  const TUCK = Object.assign({}, TUCK_DEFAULT, opts.tuck || {});
  const prof = getProfile(parts, TUCK);
  const groundY0 = prof.table[prof.NB - 1][prof.NP - 1] + CONTACT; // 転がり終わりの腰の高さ
  const A = {}, B = {};
  let state = 'run';

  function apply() {
    P.hips.position.set(0, A.hipsY, A.hipsZ);
    P.hips.rotation.x = A.hipsRot;
    P.chest.rotation.x = A.chestRot;
    P.chest.rotation.y = A.chestYaw;
    P.chest.rotation.z = A.chestRoll;
    P.head.rotation.x = A.headRot;
    P.head.rotation.y = A.headYaw;
    for (const side of ['L', 'R']) {
      P['thigh' + side].rotation.x = A['thigh' + side];
      P['shin' + side].rotation.x = A['shin' + side];
      P['shoe' + side].rotation.x = A['shoe' + side];
      P['upperArm' + side].rotation.x = A['upperArm' + side];
      P['foreArm' + side].rotation.x = A['foreArm' + side];
      P['hand' + side].rotation.x = A['hand' + side];
    }
  }

  function update(t) {
    const u = ((t % LOOP) + LOOP) % LOOP;
    const dist = Math.floor(t / LOOP) * LOOP_DIST + distInLoop(u);
    P.person.position.x = dist;
    P.person.rotation.y = Math.PI / 2; // 前 (+z) を世界の +x へ
    const p = (dist / CYCLE) % 1;
    runPose(p, A);
    if (u < 4.0) {
      state = 'run';
    } else if (u < 5.3) {
      state = 'fall';
      fallPose(u, A, TUCK, prof);
    } else if (u < 6.5) {
      state = 'getup';
      getupPose((u - 5.3) / 1.2, A, TUCK, groundY0);
    } else {
      state = 'run';
      getupPose(1, B, TUCK, groundY0); // 起き上がりの終わりから、走り出へ 0.2 秒かけてつなぐ
      const w = smooth((u - 6.5) / 0.2);
      const runShoeL = A.shoeL, runShoeR = A.shoeR; // 走りの靴の角度 (混ぜる前)
      for (const f of FIELDS) A[f] = lerp(B[f], A[f], w);
      // 靴は少し遅れてつま先が下がる (混ぜの途中ですべり/めりこまないように)
      const ws = smooth((w - 0.4) / 0.6);
      A.shoeL = lerp(-(A.hipsRot + A.thighL + A.shinL), runShoeL, ws);
      A.shoeR = lerp(-(A.hipsRot + A.thighR + A.shinR), runShoeR, ws);
      // 腰を少し持ち上げて、足に余裕をもたせる (走り出しの蹴り上げ)
      A.hipsY += 0.05 * Math.sin(Math.PI * w);
    }
    apply();
    return state;
  }

  return { update, speedAt, get state() { return state; } };
}