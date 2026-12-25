/* §3 の家具 15 種の絵。それぞれ別の形と色で描く。
   形は sim.js の KINDS (物理と同じ形)、色と上の小さな絵はここで付ける。 */
import { KINDS } from './sim.js';
export { KINDS };

/* kind ごとの色 (全部ちがう)。parts が複数なら part ごとに色 */
const PAL = [
  ['#c9a06b'],                        // 0 ダンボール小
  ['#b5825a'],                        // 1 ダンボール大
  ['#7a9ac8'],                        // 2 ふとん
  ['#8a6a4a'],                        // 3 たんす
  ['#9c7a52'],                        // 4 本だな
  ['#f2f6f8'],                        // 5 冷蔵庫
  ['#e2e9ee'],                        // 6 洗濯機
  ['#33424f'],                        // 7 テレビ
  ['#a85a4a'],                        // 8 ソファ
  ['#a5713f'],                        // 9 机
  ['#c8a878'],                        // 10 いす
  ['#b86a4a', '#4e8a4a'],             // 11 植木ばち (はち・葉)
  ['#8a5a8a'],                        // 12 丸めたじゅうたん
  ['#5a6a7a', '#5a6a7a', '#e8c88a'],  // 13 スタンドライト (台・柱・かさ)
  ['#bfe4f2'],                        // 14 姿見
];

/* 形の真ん中からの相対で、kind ごとの小さな絵 */
function deco(ctx, kind) {
  const K = KINDS[kind];
  const p0 = K.parts[0];
  const w = p0.w, h = p0.h;
  ctx.lineWidth = 2;
  switch (kind) {
    case 0: case 1: {  // ダンボール: テープとふたの線
      ctx.fillStyle = 'rgba(246,240,220,0.9)';
      ctx.fillRect(-9, -h / 2, 18, h);
      ctx.strokeStyle = 'rgba(90,60,35,0.5)';
      ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2 + 10); ctx.lineTo(w / 2, -h / 2 + 10); ctx.stroke();
      break;
    }
    case 2:  // ふとん: 青い筋
      ctx.strokeStyle = 'rgba(38,66,105,0.55)';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(-w / 2 + 12, i * 7); ctx.lineTo(w / 2 - 12, i * 7); ctx.stroke();
      }
      break;
    case 3:  // たんす: 引き出しの線と取手
      ctx.strokeStyle = 'rgba(50,32,18,0.6)';
      ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke();
      ctx.fillStyle = '#3a2a1a';
      ctx.beginPath(); ctx.arc(0, -h / 4, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, h / 4, 4, 0, Math.PI * 2); ctx.fill();
      break;
    case 4: {  // 本だな: 棚の線と本
      const books = ['#c05a4a', '#4a8ac0', '#d8b04a', '#6aa86a'];
      for (let row = 0; row < 3; row++) {
        const sy = -h / 2 + 12 + row * 44;
        ctx.strokeStyle = 'rgba(60,40,25,0.6)';
        ctx.beginPath(); ctx.moveTo(-w / 2, sy + 32); ctx.lineTo(w / 2, sy + 32); ctx.stroke();
        for (let b = 0; b < 3; b++) {
          ctx.fillStyle = books[(row + b) % 4];
          ctx.fillRect(-w / 2 + 6 + b * 18, sy, 12, 30);
        }
      }
      break;
    }
    case 5:  // 冷蔵庫: とびらの線と取手
      ctx.strokeStyle = 'rgba(110,130,150,0.7)';
      ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2 + 40); ctx.lineTo(w / 2, -h / 2 + 40); ctx.stroke();
      ctx.fillStyle = '#9fb4c4';
      ctx.fillRect(w / 2 - 14, -h / 2 + 8, 5, 24);
      ctx.fillRect(w / 2 - 14, -h / 2 + 48, 5, 24);
      break;
    case 6:  // 洗濯機: 丸とびらとパネル
      ctx.strokeStyle = '#7a8a9a';
      ctx.beginPath(); ctx.arc(0, 6, 24, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#b8c8d6';
      ctx.beginPath(); ctx.arc(0, 6, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a8a9a';
      ctx.fillRect(-w / 2 + 6, -h / 2 + 6, 18, 6);
      break;
    case 7:  // テレビ: 画面とふち
      ctx.fillStyle = '#7fbcdc';
      ctx.fillRect(-w / 2 + 10, -h / 2 + 8, w - 34, h - 16);
      ctx.fillStyle = '#26333f';
      ctx.fillRect(w / 2 - 18, -h / 2 + 8, 8, h - 16);
      break;
    case 8:  // ソファ: 座面のへら
      ctx.strokeStyle = 'rgba(70,30,20,0.5)';
      ctx.beginPath(); ctx.moveTo(-26, -8); ctx.lineTo(-26, 28); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(26, -8); ctx.lineTo(26, 28); ctx.stroke();
      break;
    case 9:  // 机: 天板の下の引き出し
      ctx.fillStyle = 'rgba(70,45,20,0.45)';
      ctx.fillRect(-30, -17, 60, 10);
      break;
    case 12:  // 丸めたじゅうたん: 巻き目の弧
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(-30, 0, 12, -0.5, Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(30, 0, 12, Math.PI * 0.5, Math.PI * 2.5); ctx.stroke();
      break;
    case 14:  // 姿見: つやの斜め線
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.moveTo(-6, -h / 2 + 14); ctx.lineTo(6, -h / 2 + 42); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, -h / 2 + 52); ctx.lineTo(6, -h / 2 + 80); ctx.stroke();
      break;
  }
}

/* 家具 1 つを (x, y = 真ん中・rot = ラジアン・s = 大きさ) で描く */
export function drawKind(ctx, kind, x, y, rot, s = 1) {
  const K = KINDS[kind];
  const pal = PAL[kind] || ['#8a8a8a'];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.strokeStyle = 'rgba(30,45,60,0.55)';
  ctx.lineWidth = 2 / s;
  K.parts.forEach((p, i) => {
    ctx.fillStyle = pal[Math.min(i, pal.length - 1)];
    ctx.beginPath();
    if (p.r != null && p.w == null) {
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    } else if (p.r != null) {
      ctx.roundRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, p.r);
    } else {
      ctx.rect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h);
    }
    ctx.fill(); ctx.stroke();
  });
  deco(ctx, kind);
  ctx.restore();
}