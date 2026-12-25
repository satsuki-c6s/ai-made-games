// textures.js — 模様の 公開 API (re-export 役)。
// 回 55 / I37 の コード整理 で 中身を 役割ごとの file に 分けた:
//   texkit.js     = パレット + 明暗・彩度 (tone / toneHex / glowColor) + canvas の 補助
//   surfacetex.js = コンクリ / 金属 / 床 / 道路 (大きな面)
//   spritetex.js  = 銃口の閃光 / 火花 / 粒 / 弾痕 (小さなスプライト)
//   skytex.js     = 空のグラデーション + 雲 + 夕日の光
// import 側 (main / maps / bots / player / effects / tools) は ここから 読むので
// 公開 API は 変わらない (従来の import 文は 1 本も 直さない)。
export { PALETTE, tone, toneHex, glowColor, shade, hexStr, rgba } from './texkit.js';
export { concreteTexture, metalTexture, floorTexture, roadTexture } from './surfacetex.js';
export { stoneTexture, sandTexture, pavingTexture, glowRuneTexture } from './ruinstex.js';
export { flashTexture, sparkTexture, dustTexture, bulletHoleTexture, contactShadowTexture, buoyTexture, signTexture } from './spritetex.js';
export { skyTexture, daySkyTexture } from './skytex.js';