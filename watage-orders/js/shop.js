// 店とコインの経済 (純粋な数値のみ・three 依存なし)。
// RULES: 「1 = 始めの人数を増やす」「2 = 弾の強さを上げる」「値段は買うたびに上がる」
// 「負けても、コインと買った強さは残る」。

// 店の数 (回 67: 外から読まれる物は export しない — 使っていない export を片付けた)
const START_BASE = 10;        // 始めの人数の基礎 (レベル 0 で 10 人)
const START_PER_LEVEL = 10;   // 店で 1 を買うごとに増える人数
const PRICE_START_BASE = 10;  // 始めの人数の次の値段の基礎
const PRICE_POWER_BASE = 15;  // 弾の強さの次の値段の基礎

export const COIN_PER_ENEMY = 1;     // いが団 1 体を倒した時のコイン
export const COIN_PER_GIANT = 10;    // 巨人を倒した時のコイン
export const COIN_PER_BOSS = 30;     // 大ボスを倒した時のコイン

// 始めの人数 (startLevel: 店で 1 を買った回数)
export function startSoldiers(startLevel) {
  return START_BASE + START_PER_LEVEL * Math.max(0, startLevel | 0);
}

// 次の値段 (買うたびに上がる: 10, 20, 30… / 15, 30, 45…)
export function priceStart(startLevel) {
  return PRICE_START_BASE * (Math.max(0, startLevel | 0) + 1);
}
export function pricePower(powerLevel) {
  return PRICE_POWER_BASE * (Math.max(0, powerLevel | 0) + 1);
}

// 買えるか (コインが足りるか)
export function canBuy(coins, price) {
  return coins >= price;
}

// 1 を買った後: { coins, startLevel, priceStart }
export function buyStart(coins, startLevel) {
  const price = priceStart(startLevel);
  if (!canBuy(coins, price)) return null;
  const level = startLevel + 1;
  return { coins: coins - price, startLevel: level, priceStart: priceStart(level) };
}

// 2 を買った後: { coins, powerLevel, pricePower }
export function buyPower(coins, powerLevel) {
  const price = pricePower(powerLevel);
  if (!canBuy(coins, price)) return null;
  const level = powerLevel + 1;
  return { coins: coins - price, powerLevel: level, pricePower: pricePower(level) };
}