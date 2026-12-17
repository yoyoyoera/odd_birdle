// The app only (Android, iOS): it turns with the device, upright or on its side (the OS rotation lock is respected: the app
// asks for nothing while it is free). A match (CPU, online, two players, the practice while a quick match waits) keeps the way
// the device was held when it started: the screen is locked to that orientation until the match is left, then let go
// again. Through Capacitor's ScreenOrientation plugin (window.Capacitor.Plugins.ScreenOrientation, no bundler); every call
// is guarded, so a browser preview, or an app build without the plugin, simply keeps turning.

export const lockedModes = new Set(['solo', 'online']);

// Which orientation to hold for a screen: the current one in a match, none (null) anywhere else.
export function wantedLock(mode, current) {
  return lockedModes.has(mode) && current ? current : null;
}

export function createOrientationKeeper(plugin = globalThis.window?.Capacitor?.Plugins?.ScreenOrientation) {
  let held = null;      // the orientation type locked now, or null
  let asked = 0;        // only the latest request counts
  return {
    get held() { return held; },
    async update(mode) {
      if (!plugin) return;
      const ticket = ++asked;
      try {
        if (!lockedModes.has(mode)) {
          if (held) { held = null; await plugin.unlock(); }
          return;
        }
        if (held) return;
        const { type } = await plugin.orientation();
        if (ticket !== asked) return;
        const want = wantedLock(mode, type);
        if (!want) return;
        held = want;
        await plugin.lock({ orientation: want });
      } catch { /* the device keeps turning */ }
    }
  };
}
