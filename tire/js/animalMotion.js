// 羊と牛の動き。MOTION.md 5・7: state は walk。速さはopts.speed (羊 0.7・牛 0.8)。
// 4 本の足を 1 本ずつ順に運び (FL → BL → FR → BR)、いつも 2 本以上が地面に着く。
// 着いているひづめは地面の同じ場所に止まる (すべらない): 足の位相を「進んだ距離」で進め、
// 着地中は体と同じだけ後ろへ送る。関節は 2 本ヒジの IK (前腿はひざが前・后腿はひざが後ろ)。
// A06: phase で群れ 1 匹ずつの運びをずらす (定数オフセットなのですべらない性質はそのまま)。
// 耳は歩くとゆれ、ときどくすくすくはためる。羊の毛玉も歩くとゆれる (ART)。
// 三周目: 鈴は歩きのリズムで揺れ (かむとちりちり)、草食べの頭は左右に走って草をちぎる、
// 毛のゆれ・しっぽの速さも 1 匹ずつずらす (群れが同期して見えない)。
// 四周目: 耳のすくすくの速さ・草食べの左右の速さ・毛のゆれの振幅も 1 匹ずつずらす。
// 草食べは「ちぎる上下 (tear)」と舌と耳が前を向く形を足す (MOTION 8 の本物らしさ)。
// 五周目: 草食べの頭の深さ・歩く時の見回りの横むき・鈴の横ゆれ・上下の振幅も 1 匹ずつ。
// 七周目: まばたき (目は eyes 配列の scale.y を潰す。速さと位相は 1 匹ずつ)、
// 草食べの合間に頭を上げる見回り (gp。鼻先は草の束から出ない範囲)、かむ時の頭の傾き。
// 八周目: 牛の 2 節のしっぽ (先のふさが遅れてついてくる。履歴は ring buffer)、
// 左右の耳が別の速さ・位相ですくすく (本物は片方ずつ)、かむ時の呼吸と体重の移り
// (上下だけ。ひづめは地面のまま)、かむと鈴が首も下がって chest へ滑る、
// 歩きの頭の上下の振幅も 1 匹ずつ、ちぎる瞬間に頭を少し伸ばす。
// 十二周目: 羊の 2 節のしっぽ (同じ ring buffer。尾の付け根から遅れて毛玉が振れる)、
// かむ時の鼻孔のひらめと鼻的重み (かむ位相と同期。草を食べる牛の本物らしさ)。
// 十四周目: 目の見送り (目とハイライトを一緒に少しずらす。時と位相は 1 匹ずつ)、
// かむ時の下の顎の横の擦り (鼻の横ゆれ) と舌の丸め、しっぽの振り幅としっぽの
// はためき (1 匹ずつ)、耳のゆれの振幅も 1 匹ずつ、ちぎる時の頭の横の引き。
// 群れで「同じ動きの組み合わせ」が繰り返せないようにする (ずれは全部 phase の式)。
// 止まっている牛は頭を草まで下げて食べる (MOTION 8): 混ぜ 0.5 秒・かむゆれ・止まったしっぽ。
import * as THREE from 'three';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// 2 本ヒジの IK (縦の面)。bend=+1 でひざは前、bend=-1 でひざは後ろへ曲がる。
// motion.js の人の IK と同じ取り方 (返すのは地面に対する回り角)。
function ik2(hz, hy, fz, fy, l1, l2, bend) {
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
  return { wThigh: -dir, wShin: -alpha2 };
}

// 1 足周期 (q: 0..1) の、足首の目標 (体から見て z: 前へ、y: 地面からの高さ)。
// 着地中は z が +reach → -reach へ、体と同じだけ進んで地面に止まる (stride = 2*reach/duty)。
// y は接地点 (ひづめの底) の高さ: 着地中は 0、運びの中で上がる。
function hoofCycle(q, duty, reach, swing) {
  if (q < duty) {
    const k = q / duty;
    return { z: reach - 2 * reach * k, y: 0 };
  }
  const k = (q - duty) / (1 - duty);
  return { z: lerp(-reach, reach, smooth(k)), y: swing * Math.sin(Math.PI * k) };
}

// parts: animal.js が返す物 (root/body/head/tail/earL/earR/wool/legFL..)。
// opts: speed・reach・swing・drop・bob・baseY・phase (群れ 1 匹ずつのずれ)。
// update(t) … 動きの部屋。速さ o.speed で世界の +x へ歩き、root の場所も動きが決める。
// update(t, ext) … 遊びの中 (MOTION 8)。ext = { dist, x, y, z, rotY, graze }:
//   dist … 進んだ距離 (足の位相をこれでも進める → 動く速さに足を合わせる)
//   x/y/z・rotY … root の場所と向き (遊びの計算から置く)
//   graze … true で頭を下げて草を食べる (止まっている牛。MOTION 8)
export function createAnimalMotion(parts, opts = {}) {
  const o = Object.assign({
    speed: 0.7, duty: 0.65, reach: 0.16, swing: 0.06,
    drop: 0.05, bob: 0.012, baseY: 0.62, phase: 0,
  }, opts);
  const stride = 2 * o.reach / o.duty; // 着地中有る進み方 = 1 足周期の進み方
  const info = parts.legInfo;
  const ph6 = o.phase * 6.283185307179586; // phase を位相 (ラジアン) に
  let grazeK = 0; // 草食べへの混ぜ (0.5 秒かける)
  let lastT = -1;
  // 運びの順: 左前 → 左後ろ → 右前 → 右後ろ (1 本ずつ)。前腿はひざが前 (+1)、后腿は後ろ (-1)。
  const legs = [
    { n: 'FL', off: 0.00, bend: 1 },
    { n: 'BL', off: 0.25, bend: -1 },
    { n: 'FR', off: 0.50, bend: 1 },
    { n: 'BR', off: 0.75, bend: -1 },
  ];
  const ears = [parts.earL, parts.earR].filter(Boolean);
  const wool = parts.wool || [];
  const bell = parts.bell; // 革ひもの pivot (歩くと揺れる。頭の回りでは揺れない)
  const headBase = parts.head.userData.basePos; // 牛の頭 (草食べで下げる)。羊は無し
  // 群れ 1 匹ずつのずれ: しっぽの速さ (phase ごとに 1.3〜1.9 Hz 相当)。
  const swishF = 1.3 + 0.6 * o.phase;
  // 十二周目: 2 節のしっぽの追いつきの強さ (牛 0.9。羊の毛玉の しっぽはやや弱く
  // 0.55 を animalView が渡す。既定 0.9 なので動きの部屋と牛は従来どおり)。
  const tipGain = o.tailLag !== undefined ? o.tailLag : 0.9;
  // 四周目: 耳のすくすく・草食べの左右・毛のゆれ・鈴の振り幅も 1 匹ずつずらす。
  // 速さと振幅の両方をずらすので、同じ動きの組み合わせが群れで繰り返えない。
  const twF = 0.55 + 0.25 * o.phase;          // 耳のすくすくの速さ (rad/s)
  const grazeYawF = 0.75 + 0.30 * o.phase;    // 草食べの頭の左右の速さ (rad/s)
  const woolAmp = 0.012 * (0.85 + 0.30 * o.phase); // 毛のゆれの振幅
  const bellAmp = (o.bellSwing || 0.22) * (0.85 + 0.30 * o.phase);
  // 五周目: 草食べの頭の深さ (鼻先が草の束 0.3 の内におさまる範囲 0.68..0.78)
  const grazeDrop = 0.68 + 0.10 * ((o.phase * 1.6180339887) % 1);
  const grazeBias = 0.05 * Math.sin(ph6 * 2.7 + 1.0); // 草食べの好む側 (左右のずれ)
  const lookF = 0.30 + 0.18 * o.phase;        // 歩く時の見回りの速さ (rad/s)
  const bobAmp = o.bob * (0.85 + 0.30 * o.phase); // 上下のゆれの振幅 (1 匹ずつ)
  // 七周目: まばたきの速さ (1 匹ずつ。周期 3.5〜4.5 秒) と草食べの見回りの速さ
  const blinkF = 0.22 + 0.10 * o.phase;       // まばたきの速さ (回/秒)
  const glanceF = 0.35 + 0.10 * o.phase;      // 草食べの合間の見回りの速さ (rad/s)
  const eyes = parts.eyes || [];              // 目とハイライト (まばたきで scale.y を潰す)
  // 十四周目: 目とハイライトの組 (目・光の順)。見送りで一緒に動かすための元の場所
  const eyePairs = [];
  for (let i = 0; i + 1 < eyes.length; i += 2) {
    eyePairs.push({ eye: eyes[i], hl: eyes[i + 1], ex: eyes[i].position.x, ey: eyes[i].position.y,
      hx: eyes[i + 1].position.x, hy: eyes[i + 1].position.y });
  }
  // 八周目: 歩きの頭の上下の振幅 (1 匹ずつ。群れが同じ首ぶりで歩かない)
  const walkHeadA = 0.06 + 0.024 * ((o.phase * 1.6180339887) % 1);
  // 十四周目: 目の見送り (速さと振幅は 1 匹ずつ。sin^20 の狭いパルスで数秒に 1 回)
  const gazeF = 0.13 + 0.07 * o.phase;
  const gazeAmp = 0.008 + 0.005 * ((o.phase * 1.6180339887 + 0.31) % 1);
  // 十四周目: しっぽの振り幅としっぽのはためきの速さ (1 匹ずつ)
  const tailAmp = 0.85 + 0.30 * ((o.phase * 1.4142135624 + 0.62) % 1);
  const flickF = 0.11 + 0.05 * o.phase;
  // 十四周目: 耳のゆれの振幅 (1 匹ずつ。すくすくと別)
  const earAmp = 0.85 + 0.30 * ((o.phase * 0.7548776662 + 0.13) % 1);
  // 十四周目: ちぎる時の頭の引き側 (草食べの好む側と同じ)
  const tearSide = grazeBias >= 0 ? 1 : -1;
  // 八周目: 牛の 2 節のしっぽ用。回りの履歴 (0.25 秒ぶん) を ring buffer に残し、
  // tailTip は「遅れた回り − 今の回り」を乗せるので、先のふさが基いてから
  // 遅れてついてくる (本物の牛の振り方)。毎コマ新しい物を作らない。
  const TH = 16;
  const thX = new Float32Array(TH), thZ = new Float32Array(TH);
  let thi = 0, thn = 0;

  function update(t, ext) {
    const dt = lastT < 0 ? 0 : Math.min(Math.max(t - lastT, 0), 0.1);
    lastT = t;
    const dist = ext ? ext.dist : o.speed * t;
    if (ext) {
      // 遊びの中: root の場所と向きは外から (坂のした・進む向き)
      parts.root.position.set(ext.x, ext.y, ext.z);
      parts.root.rotation.y = ext.rotY;
    } else {
      parts.root.position.x = dist;
      parts.root.rotation.y = Math.PI / 2; // 前 (+z) を世界の +x へ
    }
    // phase は「進んだ距離」への定数オフセット: 群れ 1 匹ずつの運びがずれるが、
    // 着地中のひづめは地面の同じ点に載る性质はそのまま (人の位相ずれと同じ)。
    const q0 = dist / stride + o.phase;
    // 体は小さく上下する (歩きのゆれ)。回しは付けない: 付けたら着地の接地点が
    // 上下に 1 cm 揺れ、地面についているひづめの測り方が壊れる (点検で分かった)。
    // 八周目: かむ時は呼吸 (0.4 Hz と 0.14 Hz) と体重の移りを足す。上下だけなので
    // ひづめは地面のまま (IK は地面を目標に解くので体の高さ変化は腿の曲がりだけ)。
    const breathe = grazeK * (0.006 * Math.sin(t * 2.4 + ph6) + 0.004 * Math.sin(t * 0.9 + ph6 + 2.0));
    parts.body.position.y = o.baseY - o.drop + bobAmp * Math.sin(4 * Math.PI * q0) + breathe;
    // 頭としっぽも動く。止まっている牛は頭を下げて草を食べる (MOTION 8)
    const wantGraze = ext && ext.graze ? 1 : 0;
    grazeK += clamp(wantGraze - grazeK, -dt * 2, dt * 2);
    // かむゆれ (草食べの間だけ。〜1 Hz。ART の点滅 3 回以下の内)
    const chew = grazeK * 0.055 * Math.sin(t * 5.2 + ph6);
    // ちぎる上下 (四周目): 数秒ごとに頭を少し上げて草をちぎる形 (0.7 rad/s。1 匹ずつずれる)
    const tear = grazeK * 0.09 * Math.pow(Math.max(0, Math.sin(t * 0.7 + ph6)), 6);
    // 七周目: 草食べの合間に頭を上げる見回り (sin^24 の狭いパルス。数秒に 1 回)。
    // 上げても鼻先は草の束 (0.3) の内に保つ (位置 +0.10 まで。点検で測る)。
    const gp = grazeK * Math.pow(Math.max(0, Math.sin(t * glanceF + ph6)), 24);
    const walkHead = walkHeadA * Math.sin(4 * Math.PI * q0 + 0.9);
    parts.head.rotation.x = lerp(walkHead, 1.22 - 0.30 * gp + chew + tear, grazeK);
    // かむ時の頭の傾き (七周目。上下とかむ位相を少しずらして、噛む側の読み方)
    parts.head.rotation.z = grazeK * 0.05 * Math.sin(t * 5.2 + ph6 + 1.2);
    // 草食べの頭は左右にゆっくり走って草をちぎる (本物の牛の読み方)。
    // 歩きの間は小さい走り + ときどく見回りの横むき (五周目。sin^16 の短いパルス。
    // 1 匹ずつ速さと位相がずれるので群れで見回りのタイミングも合わない)。
    const look = Math.pow(Math.max(0, Math.sin(t * lookF + ph6)), 16) * 0.16;
    const walkYaw = 0.05 * Math.sin(2 * Math.PI * q0 + 2.2) + look;
    // 見回りの時は頭を横にも振って草の所を見る (七周目)
    const headYaw = lerp(walkYaw,
      grazeBias + 0.11 * Math.sin(t * grazeYawF + ph6) + 0.22 * gp * Math.sin(t * 1.9 + ph6)
      + tearSide * tear * 1.2, grazeK); // 十四周目: ちぎる時に横へ引く (草をちぎる引き)
    parts.head.rotation.y = headYaw;
    // 草食べの頭は、元の高さから下へ・少し前へ (鼻先が草の束まで来る。0.5 秒の混ぜ)。
    // かむ位相で少し上下して、噛む読み方をする。
    if (headBase) {
      // 八周目: ちぎる瞬間 (tear) に頭を少し前へ伸ばす (草をちぎる時の首の伸び)
      parts.head.position.set(headBase.x,
        lerp(headBase.y, headBase.y - grazeDrop + 0.025 * Math.sin(t * 5.2 + ph6) + 0.10 * gp, grazeK),
        lerp(headBase.z, headBase.z + 0.14 + tear * 0.6, grazeK));
    }
    // まばたき (七周目): 数秒に 1 回、目とハイライトの scale.y を一瞬潰す。
    // 速さと位相は 1 匹ずつなので群れでまばたきのタイミングが合わない。
    if (eyes.length) {
      const u = (t * blinkF + o.phase * 0.37) % 1;
      const bl = u < 0.035 ? Math.sin(Math.PI * u / 0.035) : 0;
      for (const e of eyes) e.scale.y = 1 - 0.88 * bl;
    }
    // 十四周目: 目の見送り。数秒に 1 回、目とハイライトを一緒に少しずらす
    // (生きている読み方。組なので光だけが浮かない。振幅は 1 cm 未満)
    if (eyePairs.length) {
      const gs = Math.pow(Math.max(0, Math.sin(t * gazeF + ph6 * 3.1)), 20);
      const gx = gazeAmp * gs * Math.sin(t * gazeF * 0.37 + ph6);
      const gy = gazeAmp * 0.5 * gs * Math.sin(t * gazeF * 0.53 + ph6 + 1.0);
      for (const p of eyePairs) {
        p.eye.position.x = p.ex + gx; p.hl.position.x = p.hx + gx;
        p.eye.position.y = p.ey + gy; p.hl.position.y = p.hy + gy;
      }
    }
    // 鈴: 歩きの上下 (体のゆれ) を遅れて振る。止まっても少し揺れ、かむとちりちり。
    // 八周目: かむと首も下がるので、鈴は革ひもを滑って chest へさががる。
    if (bell) {
      const b0 = bell.userData.basePos;
      if (b0) bell.position.set(b0.x, b0.y - grazeK * 0.10, b0.z + grazeK * 0.06);
      bell.rotation.x = 0.05 * Math.sin(t * 1.9 + ph6)
        - bellAmp * Math.sin(4 * Math.PI * q0 - 0.7) * (1 - 0.5 * grazeK)
        + grazeK * 0.06 * Math.sin(t * 5.2 + ph6);
      // 鈴の横ゆれ (五周目。歩きの上下と少し位相をずらして横にも振る。
      // 前の面の揺れと合わせて「さががっている」読み方になる)
      bell.rotation.z = 0.09 * Math.sin(2 * Math.PI * q0 - 0.5) * (1 - 0.5 * grazeK)
        + 0.03 * Math.sin(t * 1.3 + ph6);
    }
    // 舌 (牛): かむと少し伸ばす (かむ位と同じ 5.2 rad/s)。歩く時は元の長さ
    // 十四周目: かむと舌を丸める (草を巻く。rotation.x は baseRotX から戻す)
    if (parts.tongue) {
      parts.tongue.scale.y = 0.8 + 0.5 * grazeK * (0.5 + 0.5 * Math.sin(t * 5.2 + ph6));
      const brx = parts.tongue.userData.baseRotX;
      if (brx !== undefined) {
        parts.tongue.rotation.x = brx - 0.30 * grazeK * (0.5 + 0.5 * Math.sin(t * 5.2 + ph6 + 0.6));
      }
    }
    // 十二周目: 鼻孔と鼻的重み (牛)。かむ位相と少しずらして鼻孔がひらめ、
    // 鼻先はかむと少しつぶれて草に押さえつける (本物の牛の草食べの読み方)。
    // grazeK が 0 の時 (歩く・動きの部屋) は元の大きさのまま
    if (parts.nostrils) {
      const flare = 1 + 0.22 * grazeK * (0.5 + 0.5 * Math.sin(t * 5.2 + ph6 + 0.7));
      for (const n of parts.nostrils) n.scale.setScalar(flare);
    }
    if (parts.muzzle) {
      const bs = parts.muzzle.userData.baseScale;
      const cp = grazeK * (0.5 + 0.5 * Math.sin(t * 5.2 + ph6));
      parts.muzzle.scale.set(bs.x, bs.y * (1 + 0.06 * cp), bs.z * (1 + 0.05 * cp));
      // 十四周目: かむ時の下の顎の横の擦り (本物の牛は噛む時に顎を横へ振る)。
      // 横と下の少し。歩く時 (grazeK=0) は元の場所のまま
      const bp = parts.muzzle.userData.basePos;
      if (bp) {
        const grind = grazeK * 0.016 * Math.sin(t * 5.2 + ph6 + 0.4);
        parts.muzzle.position.set(bp.x + grind, bp.y - grazeK * 0.012 * cp, bp.z);
      }
    }
    // しっぽ: 歩きのゆれ + 時間のゆれ (止まった牛もしっぽを振る。蚊よけ。草食べは強く)
    // 十四周目: 振り幅としっぽのはためき (蚊を払う時の強い一振り。1 匹ずつ)
    const swish = 0.12 * (1 + 0.6 * grazeK) * Math.sin(t * swishF + ph6);
    const flick = Math.pow(Math.max(0, Math.sin(t * flickF + ph6 * 2.3)), 18) * 0.35;
    parts.tail.rotation.x = tailAmp * (0.22 * Math.sin(4 * Math.PI * q0 + 1.6) + swish);
    parts.tail.rotation.z = tailAmp * (0.28 * Math.sin(2 * Math.PI * q0 + 0.4) + 0.06 * Math.sin(t * 0.9 + ph6)
      + 0.04 * Math.sin(t * 2.3 + ph6 + 1.0)) // 八周目: 羊もしっぽを小さく振る (生きている読み方)
      + flick * Math.sin(t * 7.3 + ph6);
    // 八周目: 2 節のしっぽ (牛)。履歴を残して、先のふさは遅れた回りへ追いつく
    thX[thi] = parts.tail.rotation.x; thZ[thi] = parts.tail.rotation.z;
    thi = (thi + 1) % TH; thn = Math.min(thn + 1, TH);
    if (parts.tailTip) {
      const k = (thi - Math.min(8, thn - 1) + TH) % TH; // 約 0.15 秒ぶん遅れる
      const gain = tipGain + 0.3 * grazeK;              // かむ時は強くはためく
      parts.tailTip.rotation.x = (thX[k] - parts.tail.rotation.x) * gain;
      parts.tailTip.rotation.z = (thZ[k] - parts.tail.rotation.z) * gain;
    }
    // 耳: 歩くと小さくゆれ、ときどくすくすくはためる (時間ベース。1 匹ずつ速さと位相がずれる)。
    // 草食べの時は耳を少し前に向ける (草に耳を寄せる本物の牛の形。四周目)
    // 八周目: 左右のすくすくを別の速さ・位相に (本物は片方の耳ずつくすくくする)
    for (const [i, ear] of ears.entries()) {
      const s = i === 0 ? 1 : -1;
      const sway = 0.09 * earAmp * Math.sin(4 * Math.PI * q0 + (s > 0 ? 0 : Math.PI) + 0.6);
      const tw = s > 0
        ? Math.pow(Math.max(0, Math.sin(t * twF + 2.1 + ph6)), 12) * 0.5
        : Math.pow(Math.max(0, Math.sin(t * twF * 1.13 + 5.0 + ph6)), 16) * 0.45;
      ear.rotation.z = (ear.userData.baseRotZ || 0) + s * (sway + tw);
      ear.rotation.x = 0.06 * Math.sin(4 * Math.PI * q0 + s) + grazeK * 0.20;
    }
    // 羊の毛玉: 歩くとゆれる (ART: 歩くと毛がゆれる)。振幅 1.2 cm と小さく、
    // 着地 (ひづめ) と影には影響しない。振幅も 1 匹ずつずらす
    for (const [i, w] of wool.entries()) {
      w.m.position.y = w.y0 + woolAmp * Math.sin(4 * Math.PI * q0 + i * 1.1 + ph6);
    }

    const H = parts.body.position.y; // 体の原点の高さ (世界の y。root は y=0)
    const bp = 0; // 体は回さない (bp はそのまま 0。ひづめの回り打ち消し用に残してある)
    for (const L of legs) {
      const leg = parts['leg' + L.n], shin = parts['shin' + L.n], hoof = parts['hoof' + L.n];
      const q = (q0 + L.off) % 1;
      const f = hoofCycle(q, o.duty, o.reach, o.swing);
      // 接地点 (ひづめの底) を目標へ。体から見て hip は (hz, hipY)、目標は (hz + f.z, -H + f.y)。
      // f.z は hip の真下を中心にした運び。着地中は接地点が世界の同じ点に載る。
      const r = ik2(leg.position.z, info.hipY, leg.position.z + f.z, -H + f.y, info.upper, info.lower, L.bend);
      leg.rotation.x = r.wThigh - bp;
      shin.rotation.x = r.wShin - r.wThigh;
      // ひづめは世界の向きを保つ (地面と平行)。親の回り (体+腿+下腿) を打ち消す
      hoof.rotation.x = -(bp + leg.rotation.x + shin.rotation.x);
    }
    return 'walk';
  }

  return { update, get state() { return 'walk'; } };
}