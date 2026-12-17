import { auctionArm, auctionBackdrop, auctionDress } from './auction-backdrop.js';
import { pavilionArm, pavilionBackdrop, pavilionDress } from './pavilion-backdrop.js';
import { platformArm, platformBackdrop, platformDress } from './platform-backdrop.js';
import { christmasBackdrop, christmasDress, christmasId } from './christmas-backdrop.js';

const drawers = { vault: auctionBackdrop, weather: pavilionBackdrop, 'night-platform': platformBackdrop, [christmasId]: christmasBackdrop };

export const backdropIds = Object.keys(drawers);

// Every background supplies a fixed game and menu palette alongside its drawing layers.
export const gamePaletteForBackdrop = id => drawers[id]?.gamePalette;

// Draws one layer of a background; false when the background has none (the plain stadium).
export function drawBackdrop(c, id, p, layer, extra, more, tones) {
  const draw = drawers[id]?.[layer];
  if (!draw) return false;
  c.save();
  draw(c, p, extra, more, tones);
  c.restore();
  return true;
}

// What the overlay layer looks like right now, as a value that changes only when the drawing would (undefined: it may
// change every frame, so it is always drawn again).
export function backdropOverlayTick(id, p) {
  return drawers[id]?.overlayTick?.(p);
}

// The arm a person holds up for the background (so the crowd's own arm on that side is left out), or 0.
export function backdropArm(id, person, facts) {
  if (id === 'vault') return auctionArm(person, facts);
  if (id === 'night-platform') return platformArm(facts, person);
  return id === 'weather' ? pavilionArm(facts, person) : 0;
}

// The colour of the clothes a background dresses a person in, or undefined.
export function backdropDress(id, person, facts) {
  if (id === 'vault') return auctionDress(person, facts);
  if (id === 'night-platform') return platformDress(facts, person);
  if (id === christmasId) return christmasDress(facts, person);
  return id === 'weather' ? pavilionDress(facts, person) : undefined;
}

// True when a background puts its own performers in the front row (the people sitting there are left out).
export function backdropHasFrontRow(id) {
  return !!drawers[id]?.frontRow;
}
