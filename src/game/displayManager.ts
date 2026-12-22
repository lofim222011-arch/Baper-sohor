export type LandscapePreference = 'auto' | 'left' | 'right';

export function isPortraitViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
}

export async function lockLandscapeOrientation(pref: LandscapePreference): Promise<boolean> {
  if (typeof screen === 'undefined') return false;
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (mode: string) => Promise<void>;
  };
  if (!orientation || typeof orientation.lock !== 'function') return false;

  const target =
    pref === 'left'
      ? 'landscape-primary'
      : pref === 'right'
        ? 'landscape-secondary'
        : 'landscape';
  try {
    await orientation.lock(target);
    return true;
  } catch {
    try {
      await orientation.lock('landscape');
      return true;
    } catch {
      return false;
    }
  }
}

export async function enterLandscapeFullscreen(pref: LandscapePreference): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void>;
  };
  let entered = isFullscreenActive();
  if (!entered) {
    try {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        entered = true;
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
        entered = true;
      }
    } catch {
      // Ignore browser/iframe restrictions cleanly
    }
  }
  await lockLandscapeOrientation(pref);
  return entered;
}

export async function exitFullscreenMode(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void>;
  };
  try {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      await document.exitFullscreen();
    } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore
  }
}
