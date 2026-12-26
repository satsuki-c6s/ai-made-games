// 敵の表 (003)。1 種 1 file。新しい敵は file を 1 つ足して、この順の表に足すだけ。
// 各 file は { id, name, hp, r, speed, dmg, screws, points, boss, move(ctx, e, dt) } を出す。
// move の計算は純粋に (three.js・DOM・時計・Math.random 禁止。乱数は ctx.rng だけ)。
import koro from './koro.js';
import hane from './hane.js';
import gotsu from './gotsu.js';
import don from './don.js';
import baku from './baku.js';
import bara from './bara.js';
import mini from './mini.js';
import bis from './bis.js';
import mogu from './mogu.js';
import mid from './mid.js';
import last from './last.js';
import ikari from './ikari.js';
import taisho from './taisho.js';
import taabin from './taabin.js';   // 070: 大タービン (発電所の屋上の last)
import dekakoro from './dekakoro.js';   // 073: でかコロ (港の mid)
import tate from './tate.js';           // 075: タテ (部品倉庫の extra。前に大きな盾)
import dekatate from './dekatate.js';   // 079: でかタテ (部品倉庫の mid)
import dekamogu from './dekamogu.js';   // 081: でかモグ (発電所の屋上の mid)
import nao from './nao.js';             // 077: ナオ (ほかのロボを直す。発電所の屋上の extra)

export const KINDS = { koro, hane, gotsu, don, baku, bara, mini, bis, mogu, mid, last, ikari, taisho, taabin, dekakoro, tate, dekatate, dekamogu, nao };
