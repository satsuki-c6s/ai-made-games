import { createTrees } from './trees2.js';
import { createRocks } from './rocks.js';
import { createGrass } from './grass.js';
import { createFlowers } from './flowers.js';
import { createBeach } from './beach.js';
import { uTime } from './wind.js';

export function createFlora(scene) {
  // trees (big round-leaf / palm / bush) live in trees.js + trees2.js
  const trees = createTrees(scene);

  // rocks live in rocks.js
  const rocks = createRocks(scene);

  // ---- grass tufts & flowers: own modules, grouped instanced meshes, GPU wind ----
  createGrass(scene);
  const flowers = createFlowers(scene);

  // ---- beach dressing lives in beach.js (round 8) ----
  createBeach(scene);

  return {
    update(t) { uTime.value = t; trees.update(t); },
    heroBig: trees.heroBig, heroPalm: trees.heroPalm, heroPalmR: trees.heroPalmR,
    heroCluster: rocks.heroCluster, heroSea: rocks.heroSea,
    heroFlora: flowers.heroFlora,
  };
}