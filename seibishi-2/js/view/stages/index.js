// 場所の表 (030): 1 場所 1 file (js/view/stages/)。
// buildStages(scene, lights, kinds) → { sync(sim, now) }:
//   sim.stage (今の場所の id) を見て、変わった時だけ切り替える。
//   その場所の Group をまだ作っていなければ作り、ほかの場所の Group は visible = false、
//   空・霧・光を look の数にする。表に無い id の時は yard を使う。
//   毎コマは、今の場所の sync だけと 空の色 (js/view/sky.js) を呼ぶ。新しい物は作らない。
// 034: kinds (敵の絵の表) を build へ渡す (港の portwave.js が 落ちたロボの束を使う)。
import * as THREE from 'three';
import YARD from './yard.js';
import PORT from './port.js';
import SOKO from './soko.js';   // 063: 部品倉庫
import OKUJO from './okujo.js'; // 068: 発電所の屋上
import { buildSky } from '../sky.js';

const VIEWS = { yard: YARD, port: PORT, soko: SOKO, okujo: OKUJO };

export function buildStages(scene, lights, kinds) {
  const sky = buildSky(scene);
  const groups = {};   // id → Group (必要になった時だけ作り、二度と作り直さない)
  const states = {};   // id → build が返した物 (T)
  let cur = null;      // 今の場所の表
  let curId = null;    // 今の場所の id (場所の id。yard → yard では作り直さない)

  // 空・霧・光を look の数にする (場所が変わった時だけ)。
  function applyLook(v) {
    const l = v.look;
    sky.setLook(l);
    scene.background = new THREE.Color(l.background);
    scene.fog = new THREE.Fog(l.fog.color, l.fog.near, l.fog.far);
    lights.set(l);
  }

  function switchTo(id) {
    const v = VIEWS[id] || VIEWS.yard;
    for (const key in groups) groups[key].visible = false;
    if (!groups[v.id]) {
      const g = new THREE.Group();
      g.name = 'stage:' + v.id;
      scene.add(g);
      groups[v.id] = g;
      states[v.id] = v.build(g, kinds);
    }
    groups[v.id].visible = true;
    cur = v;
    curId = v.id;
    applyLook(v);
  }

  function sync(sim, now) {
    const id = sim.stage || 'yard';
    if ((VIEWS[id] || VIEWS.yard).id !== curId) switchTo(id);
    // 空の 4 分後の色 (js/view/sky.js。量は look.late にある)。
    sky.sync(sim, now);
    cur.sync(states[curId], sim, now);
  }

  return { sync };
}