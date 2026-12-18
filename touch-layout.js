// How a touch screen is laid out (client.js), as a pure function so the rules can be tested.
//
// Upright phone (touch, clearly taller than wide): the court at the top, under it the menu buttons stacked ('menu') or,
// in a match, the thumb pad ('play'). On its side: the icon column beside the court and the whole screen is the pad.
//
// The app (scripts/build-portal.mjs app) turns with the device and keeps <html data-orientation> current: "landscape"
// (on its side, or a nearly square window) always draws the sideways layout, the TOUCH SPEED button and the sideways
// first-play guide; "portrait" is laid out exactly as the website and Reddit lay out an upright phone. The website and the
// other portals have no data-orientation and keep both ways exactly as before.
export function landscapeOnly(dataset) {
  return dataset?.orientation === 'landscape';
}

export function touchLayout({ coarse, width, height, mode, landscapeOnly: locked = false }) {
  const playing = mode === 'solo' || mode === 'online';
  const upright = !locked && coarse && height > width * 1.05;
  return {
    upright,
    // The icon column has the TOUCH SPEED button (the upright layout shows the bar itself).
    landscape: locked || (coarse && width > height),
    view: upright && mode === 'menu' ? 'menu' : upright && playing ? 'play' : '',
    // The first-play guide is about the whole screen being the pad, so only for phones on their side.
    sideGuide: locked || (coarse && !upright)
  };
}

// Where TOUCH SPEED is set. On its side: a button in the icon column that opens the bar (open). Upright on the website and
// Reddit: the bar itself, always shown under the court. The app held upright: in a match the bar over the thumb pad, on the
// menu a button in the bottom row that opens the bar just above it.
export function touchTune({ landscape, view, app = false, open = false }) {
  const button = landscape || (app && view === 'menu');
  const opened = button && open;
  return { button, open: opened, bar: app && view === 'menu' ? opened : Boolean(view) || opened };
}
