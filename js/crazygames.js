/* CrazyGames HTML5 SDK v3 adapter.
 * Docs: https://docs.crazygames.com/sdk/intro/ and /sdk/game/
 * Safe no-op outside local/CrazyGames environments.
 */
import * as Audio from './audio.js';

let ready = false;
let loadingStopped = false;
const pending = [];

function sdk() {
  return window.CrazyGames?.SDK;
}

function usable() {
  const env = sdk()?.environment;
  return ready && (env === 'local' || env === 'crazygames');
}

function queueOrRun(fn) {
  if (usable()) fn();
  else if (!ready) pending.push(fn);
}

function applySettings() {
  const s = sdk();
  Audio.setMuted?.(s?.game?.settings?.muteAudio === true);
  s?.game?.addSettingsChangeListener?.((settings) => {
    Audio.setMuted?.(settings?.muteAudio === true);
  });
}

/** Call from the loading screen. The v3 SDK must be awaited before use. */
export async function initCrazyGames() {
  let s = sdk();
  for (let i = 0; i < 50 && !s; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    s = sdk();
  }
  if (!s) return;
  try {
    await s.init();
    ready = true;
    if (usable()) {
      applySettings();
      s.game?.loadingStart?.();
      pending.splice(0).forEach((fn) => fn());
    } else {
      pending.length = 0;
    }
  } catch (err) {
    console.warn('CrazyGames SDK init failed', err);
  }
}

export function loadingComplete() {
  queueOrRun(() => {
    if (loadingStopped) return;
    loadingStopped = true;
    sdk()?.game?.loadingStop?.();
  });
}

export function isMobile() {
  const info = sdk()?.user?.systemInfo;
  return info?.isMobile === true || info?.isTablet === true;
}

export function gameplayStart() {
  queueOrRun(() => {
    loadingComplete();
    sdk()?.game?.gameplayStart?.();
  });
}

export function gameplayStop() {
  queueOrRun(() => sdk()?.game?.gameplayStop?.());
}

export function happyTime() {
  queueOrRun(() => sdk()?.game?.happytime?.());
}

export function reportProgress(percent) {
  queueOrRun(() => sdk()?.game?.reportGameCompletedPercentage?.(Math.max(0, Math.min(100, percent))));
}
