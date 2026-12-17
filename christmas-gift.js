// Christmas 2026: every player who signs in during the week gets the Christmas Eve background for good (a player who had
// already bought it gets the coins back). The server's clock decides; the app only uses these dates for its hints.
export const christmasGift = {
  id: 'christmas-eve',
  key: 'gift:christmas-eve-2026',
  refundKey: 'refund:christmas-eve-2026',
  starts: Date.parse('2026-12-21T00:00:00Z'),
  ends: Date.parse('2026-12-28T00:00:00Z')
};

export const giftOpen = (now = Date.now()) => now >= christmasGift.starts && now < christmasGift.ends;
