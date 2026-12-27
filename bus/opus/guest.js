// 1 人の絵をぬる所。霧の中の影・色つきの姿・札・ぼんやりした明かり。
// どこに、どの大きさで描くかは、people.js と mirror.js が決める。
window.BusGuest = (function () {
  'use strict';

  const BUS = window.BUS;
  const C = BUS.colors;
  const {
    clamp, lerp, mix, tone, loaded, blank, MASK_H, MASK_PAD, BLURS, figure, tagSpot, pinTag
  } = window.BusDraw;

  // 影の濃さ (1 = すき間なくぬる)。遠いうちから、何かいると分かる濃さにする。
  const SHADE_FAR = 0.88;
  const SHADE_NEAR = 0.97;

  const HEAD_PART = 0.45;  // 'head' で先に濃くなる所 (絵の上からの割合)
  const HEAD_SOFT = 0.06;  // そのさかいめの、ぼかしのはば
  const MELT_SOFT = 0.18;  // 影と姿のさかいめの、ぼかしのはば (絵の高さの割合)

  let ctx = null;
  const shadowWorks = [null, null];  // 影の下書き (2 枚目は、頭だけ先に濃くなる人に使う)
  let colorWork = null;              // 姿の下書き

  // 次に来る人たちの下ごしらえを、1 回に 1 つだけ進める。ids: cast の id の並び
  function warm(ids) {
    const paths = [];
    ids.forEach((id) => {
      const who = BUS.cast[id];
      paths.push(who.img);
      if (who.alt) paths.push(who.alt.img);
      if (who.img4) paths.push(who.img4);
    });
    const fig = paths.map((path) => figure(path)).find((f) => f.jobs.length);
    if (fig) fig.jobs.shift()();
  }

  // 足もとから霧がとけた所の形。lo より下は 1、lo + MELT_SOFT より上は 0。
  function meltGradient(c, lo, h, pad) {
    const y = (v) => pad + h * (1 - v);
    const g = c.createLinearGradient(0, y(lo), 0, y(lo + MELT_SOFT));
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    return g;
  }

  // 近さ k (0 = 遠い、1 = 輪の手前) に合わせて、ぼけと色を決めた影を 1 枚作る
  function shade(slot, fig, k, strength) {
    const cv = blank(shadowWorks[slot], fig.width + MASK_PAD * 2, MASK_H + MASK_PAD * 2);
    shadowWorks[slot] = cv;
    const c = cv.getContext('2d');
    const last = BLURS.length - 1;
    const q = clamp(k, 0, 1) * last;
    const i = Math.min(last - 1, Math.floor(q));
    const f = q - i;
    c.globalCompositeOperation = 'lighter';
    [[i, 1 - f], [i + 1, f]].forEach((pair) => {
      if (pair[1] <= 0.001) return;
      c.globalAlpha = pair[1];
      c.drawImage(fig.body[pair[0]], 0, 0);
    });
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = mix(C.shadowFar, C.shadowNear, k, strength);
    c.fillRect(0, 0, cv.width, cv.height);
    return cv;
  }

  // 影の、頭の所 (head = true) か、それより下だけを残す
  function keepPart(cv, head) {
    const c = cv.getContext('2d');
    const y = (v) => MASK_PAD + MASK_H * v;
    const g = c.createLinearGradient(0, y(HEAD_PART - HEAD_SOFT), 0, y(HEAD_PART + HEAD_SOFT));
    g.addColorStop(0, 'rgba(0,0,0,' + (head ? 1 : 0) + ')');
    g.addColorStop(1, 'rgba(0,0,0,' + (head ? 0 : 1) + ')');
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = g;
    c.fillRect(0, 0, cv.width, cv.height);
  }

  // 霧の中の影。霧の濃い所では、遠いうちだけ、少しうすい。
  function paintShadow(path, near, headNear, lo, thick) {
    const fig = figure(path);
    while (fig.jobs.length) fig.jobs.shift()();
    const strength = (k) => lerp(SHADE_FAR, SHADE_NEAR, k) * (1 - 0.1 * thick * (1 - k));
    const cv = shade(0, fig, near, strength(near));
    const c = cv.getContext('2d');
    if (headNear > near + 0.001) {
      const head = shade(1, fig, headNear, strength(headNear));
      keepPart(cv, false);
      keepPart(head, true);
      c.globalCompositeOperation = 'lighter';
      c.drawImage(head, 0, 0);
    }
    // 影は、姿の色が全部出た所 (lo より下) だけで消す。
    // さかいめでは姿の下に影が残るので、後ろの霧が白くすけない。
    if (lo > 0) {
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = meltGradient(c, lo - MELT_SOFT, MASK_H, MASK_PAD);
      c.fillRect(0, 0, cv.width, cv.height);
    }
    return cv;
  }

  // 色つきの姿。霧がとけた所だけを残す。
  function paintColor(img, lo) {
    colorWork = blank(colorWork, img.naturalWidth, img.naturalHeight);
    const c = colorWork.getContext('2d');
    c.drawImage(img, 0, 0, colorWork.width, colorWork.height);
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = meltGradient(c, lo, colorWork.height, 0);
    c.fillRect(0, 0, colorWork.width, colorWork.height);
    return colorWork;
  }

  // 霧ごしに、ぼんやり見える明かり。足もとの真ん中を原点にした所へ描く。
  function drawGlow(glow, pw, ph, power) {
    const x = (glow.at[0] - 0.5) * pw;
    const y = (glow.at[1] - 1) * ph;
    const r = glow.r * ph;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, mix(glow.color, '#ffffff', 0.35, power));
    g.addColorStop(0.35, tone(glow.color, power * 0.55));
    g.addColorStop(1, tone(glow.color, 0));
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 足もとの影・霧の中の影・色つきの姿・札を重ねて、1 人を描く。
  // who: cast の人。path: 絵。x・y: 足の位置。ph: 絵の高さ。sx・sy: 横と縦の倍率。
  // lift: 地面からういた高さ。angle: かたむき。near・headNear: 近さ。lo: 霧がとけた高さ。
  // thick: 霧の濃さ。tag: 札 ('green'・'red'・null)。tagAlpha: 札の見え方。
  function drawFigure(f) {
    const img = loaded(f.path);
    if (!img) return;
    const { who, ph, alpha, near, lo } = f;
    const pw = (ph * img.naturalWidth) / img.naturalHeight;

    // 足もとの影
    ctx.save();
    ctx.globalAlpha = alpha * lerp(0.12, 0.34, near);
    ctx.fillStyle = C.shadowNear;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - ph * 0.005, pw * 0.42, ph * 0.02, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(f.x, f.y - f.lift);
    ctx.rotate(f.angle);
    ctx.scale(f.sx, f.sy);
    ctx.globalAlpha = alpha;

    if (lo < 1) {
      const shadow = paintShadow(f.path, near, f.headNear, lo, f.thick);
      const s = ph / MASK_H;
      ctx.drawImage(
        shadow,
        (-shadow.width / 2) * s,
        -(MASK_H + MASK_PAD) * s,
        shadow.width * s,
        shadow.height * s
      );
    }
    if (lo > -MELT_SOFT) {
      ctx.drawImage(lo >= 1 ? img : paintColor(img, lo), -pw / 2, -ph, pw, ph);
    }
    if (f.tag && f.tagAlpha > 0) {
      // 札の所の霧がとけた分だけ見せる。影に戻る時は、体の色といっしょに消える。
      const melted = clamp((lo + MELT_SOFT - (1 - tagSpot(who)[1])) / MELT_SOFT, 0, 1);
      ctx.globalAlpha = alpha * f.tagAlpha * melted;
      pinTag(ctx, who, f.tag, -pw / 2, -ph, pw, ph);
    }
    if (who.glow) {
      const power = lerp(lerp(0.5, 0.8, near), 0.22, clamp(lo, 0, 1));
      drawGlow(who.glow, pw, ph, alpha * power);
    }
    ctx.restore();
  }

  function init(context) {
    ctx = context;
  }

  return { MELT_SOFT, init, warm, drawFigure };
})();
