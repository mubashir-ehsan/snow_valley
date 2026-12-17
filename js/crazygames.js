/* CrazyGames SDK adapter for Snow Valley.
 * Uses only documented methods and is a safe no-op when the SDK is absent. */
function sdk() {
  return window.CrazyGames?.SDK;
}

export function initCrazyGames() {
  try {
    const s = sdk();
    s?.init?.();
    s?.game?.loadingComplete?.();
  } catch (err) {
    console.warn('CrazyGames SDK init skipped', err);
  }
}

export function gameplayStart() {
  try { sdk()?.game?.gameplayStart?.(); } catch { /* no-op */ }
}

export function gameplayStop() {
  try { sdk()?.game?.gameplayStop?.(); } catch { /* no-op */ }
}

export function happyTime() {
  try { sdk()?.game?.happyTime?.(); } catch { /* no-op */ }
}
