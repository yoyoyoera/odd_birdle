// The coin packs sold in the stores. The same product ids are made in App Store Connect and in the Play Console; the price is
// set there (the app shows the store's own price text), and only the coins each pack gives are decided here. The server and
// the app both read this file.
export const coinPackList = [
  { id: 'oddbirdle_coins_150', coins: 150 },
  { id: 'oddbirdle_coins_400', coins: 400 },
  { id: 'oddbirdle_coins_1000', coins: 1000 }
];
export const coinPackIds = coinPackList.map(pack => pack.id);
