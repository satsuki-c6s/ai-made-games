// バク: ふくらんではじけるロボ (038)。主人公に近づくとはじける (fuse)。
// 先に倒すとその場で爆発 (safe。まわりの敵だけに当たり、続けてはじける)。
// fuse が尽きた時は自身ではじける (hot。主人公にも当たる)。倒した数には入れず、ねじも落とさない。
import { walk } from './walk.js';
import { addBlast } from '../blast.js';

export default {
  id: 'baku', name: 'バク',
  hp: 22, r: 0.5, speed: 2.9, dmg: 0, screws: 2, points: 25,
  boss: false,                       // 大物でない (海へ落ちられる・磁石で遅くなる)
  move(ctx, e, dt) {
    const S = ctx.S;
    if (e.st === 'walk') {
      // 主人公との間が 2.4 より近くなったら fuse へ。それまではコロと同じく歩く。
      const d = Math.hypot(S.player.x - e.x, S.player.z - e.z);
      if (d < 2.4) { e.st = 'fuse'; e.stT = 0.9; }
      else { walk(ctx, e, dt); return; }
    }
    // fuse の間は 0.6 の速さでしか動かない。stT が 0 になったら爆発 (hot) して消える。
    e.stT -= dt;
    const ddx = S.player.x - e.x, ddz = S.player.z - e.z;
    const d = Math.hypot(ddx, ddz) || 1;
    e.x += (ddx / d) * 0.6 * dt;
    e.z += (ddz / d) * 0.6 * dt;
    ctx.stage.edge(ctx, e, e.r, true);
    if (e.stT <= 0) {
      addBlast(ctx, { x: e.x, z: e.z, r: 2.6, dmg: 60, type: 'hot', wait: 0 });
      // killSweep を通らない (倒した数にもねじにもしない)。
      const i = S.enemies.indexOf(e);
      if (i >= 0) S.enemies.splice(i, 1);
    }
  },
  onDeath(ctx, e) {
    // 倒された時 (hp <= 0): その場で爆発 (safe) を予約。主人公には当たらない。
    addBlast(ctx, { x: e.x, z: e.z, r: 2.8, dmg: 90, type: 'safe', wait: 0.12 });
  },
};
