// The Weekly game has its own look: a picture banner and a gold pawn coin
// prize shown in place of the prize amount. Matched on the session name.
export const isWeeklySession = (name) => /weekly/i.test(String(name || ''));

// Drop the banner file at frontend/public/weekly-banner.png.
export const WEEKLY_BANNER_SRC = '/weekly-banner.png';
export const GOLD_COIN_SRC = '/gold-coin.png';
