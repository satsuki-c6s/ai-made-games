// Selective bloom: glow objects are enabled on this layer.
// The bloom pass renders only this layer, then the result is composited
// over the base render. Only 糸巻き (spools), 灯りの糸車 (lit thread wheels)
// and 鞭の光 (whip light) are enabled here.
export const BLOOM_LAYER = 1;

export function enableBloomLayer(obj) {
  obj.traverse((o) => { if (o.isMesh) o.layers.enable(BLOOM_LAYER); });
}
