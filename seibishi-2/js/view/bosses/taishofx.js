// コンテナ大将の土けむり・火花と、背中の箱のゆるれ (066):
// js/view/bosses/taisho.js の動きが使う小さい道具。毎コマ新しい物を作らない
// (一時変数は taishoparts.js の _m/_q/_p/_s を使う)。
import { _m, _q, _p, _s } from './taishoparts.js';

// 背中の箱のゆるれ (歩きに少しおくれてゆれる)。
// backG は背中の箱 3 つを入れる group (taisho.js の build が作る)。
export function backSway(b, now) {
  b.backG.rotation.x = Math.sin(now * 3.4 - 0.7) * 0.10;
  b.backG.rotation.z = Math.sin(now * 3.4 - 0.9) * 0.06;
}

// 土けむり 1 個を置く (slot は回す)。a = [t0, x, y, z, vx, vy] × n。
export function putDust(b, now, x, y, z, vx, vy) {
  const i = b.dustI = (b.dustI + 1) % b.dust.n;
  const a = b.dust.a, o = i * 6;
  a[o] = now; a[o + 1] = x; a[o + 2] = y; a[o + 3] = z;
  a[o + 4] = vx; a[o + 5] = vy;
}

// 火花 1 個を置く (黄。土けむりと同じ並び)。
export function putSpark(b, now, x, y, z, vx, vy) {
  const i = b.sparkI = (b.sparkI + 1) % b.spark.n;
  const a = b.spark.a, o = i * 6;
  a[o] = now; a[o + 1] = x; a[o + 2] = y; a[o + 3] = z;
  a[o + 4] = vx; a[o + 5] = vy;
}

// 粒子のかたまりを 1 個更新する (立ちのぼってしぼむ。0.7 秒で消える)。
// 死んだ粒子は画面の下 (y = -10) に 0 倍で置く。
export function tickParts(im, P, now) {
  let any = false;
  for (let i = 0; i < P.n; i++) {
    const o = i * 6;
    const age = now - P.a[o];
    if (P.a[o] > 0 && age >= 0 && age < 0.7) {
      any = true;
      const u = age / 0.7;
      const s = (0.4 + u * 1.1) * (1 - u) * 2.2;
      _p.set(P.a[o + 1] + P.a[o + 4] * age,
        P.a[o + 2] + P.a[o + 5] * age - 2.2 * age * age,
        P.a[o + 3] + P.a[o + 4] * age * 0.3);
      _m.compose(_p, _q.identity(), _s.set(s, s, s));
    } else {
      _m.compose(_p.set(0, -10, 0), _q.identity(), _s.set(0, 0, 0));
    }
    im.setMatrixAt(i, _m);
  }
  im.instanceMatrix.needsUpdate = true;
  im.visible = any;
}