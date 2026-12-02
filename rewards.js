// Coins earned by playing. The server pays them (app-server/src/wallet.js) and the app shows them on the stage tiles and the
// DAILY card, so both read these same numbers. These are the first numbers to try, not final ones: change them here only.
export const rewards = {
  stage: 20,          // the first clear of a stage
  bossStage: 40,      // the first clear of a boss stage
  daily: 30,          // a DAILY clear
  dailyPlace: [50, 30, 20]  // on top of that, for the first three clears of the day
};
