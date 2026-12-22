import { cloneControlHub } from './controlHubLayout';
import {
  ChallengeProgressState,
  DEFAULT_CHALLENGE_PROGRESS,
  DEFAULT_CHARACTER,
  DEFAULT_CONTROL_HUB,
  DEFAULT_CUSTOM_GRAPHICS,
  DEFAULT_MOBILE_LAYOUT,
  DEFAULT_PLAYER_PROFILE,
  DEFAULT_SETTINGS,
  GameSettings,
  GraphicsPreset,
  SaveGameData,
} from './types';

const SAVE_KEY = 'baper_shohor_save_v1';
const SETTINGS_KEY = 'baper_shohor_settings_v1';

export function mergeChallengeProgress(
  raw?: Partial<ChallengeProgressState> | null
): ChallengeProgressState {
  if (!raw) {
    return {
      ...DEFAULT_CHALLENGE_PROGRESS,
      completedIds: [],
      bestTimes: {},
      unlockedBadges: [],
      unlockedOutfits: [...DEFAULT_CHALLENGE_PROGRESS.unlockedOutfits],
      unlockedAccessories: [...DEFAULT_CHALLENGE_PROGRESS.unlockedAccessories],
      unlockedVehiclePaints: [...DEFAULT_CHALLENGE_PROGRESS.unlockedVehiclePaints],
    };
  }
  const uniq = <T,>(arr: T[]): T[] => Array.from(new Set(arr));
  return {
    xp: typeof raw.xp === 'number' && Number.isFinite(raw.xp) ? raw.xp : 0,
    completedIds: Array.isArray(raw.completedIds) ? uniq(raw.completedIds) : [],
    bestTimes:
      raw.bestTimes && typeof raw.bestTimes === 'object' ? { ...raw.bestTimes } : {},
    unlockedBadges: Array.isArray(raw.unlockedBadges) ? uniq(raw.unlockedBadges) : [],
    unlockedOutfits: uniq([
      ...DEFAULT_CHALLENGE_PROGRESS.unlockedOutfits,
      ...(Array.isArray(raw.unlockedOutfits) ? raw.unlockedOutfits : []),
    ]),
    unlockedAccessories: uniq([
      ...DEFAULT_CHALLENGE_PROGRESS.unlockedAccessories,
      ...(Array.isArray(raw.unlockedAccessories) ? raw.unlockedAccessories : []),
    ]),
    unlockedVehiclePaints: uniq([
      ...DEFAULT_CHALLENGE_PROGRESS.unlockedVehiclePaints,
      ...(Array.isArray(raw.unlockedVehiclePaints) ? raw.unlockedVehiclePaints : []),
    ]),
    claimedDailyKey: typeof raw.claimedDailyKey === 'string' ? raw.claimedDailyKey : null,
    claimedWeeklyKey: typeof raw.claimedWeeklyKey === 'string' ? raw.claimedWeeklyKey : null,
  };
}

export function saveGameProgress(data: SaveGameData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGameProgress(): SaveGameData | null {
  try {
    // Seamlessly migrate legacy saves so player cash and completed missions are never lost
    const raw =
      localStorage.getItem(SAVE_KEY) ||
      localStorage.getItem('habiganj_life_save_v2') ||
      localStorage.getItem('habiganj_life_save_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveGameData;
    if (typeof parsed.playerX !== 'number' || typeof parsed.playerZ !== 'number') return null;
    return {
      ...parsed,
      completedMissionIds: Array.isArray(parsed.completedMissionIds)
        ? parsed.completedMissionIds
        : [],
      challengeProgress: mergeChallengeProgress(parsed.challengeProgress),
    };
  } catch {
    return null;
  }
}

export function clearGameProgress(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw =
      localStorage.getItem(SETTINGS_KEY) ||
      localStorage.getItem('habiganj_life_settings_v3') ||
      localStorage.getItem('habiganj_life_settings_v2') ||
      localStorage.getItem('habiganj_life_settings_v1');
    if (!raw) {
      return {
        ...DEFAULT_SETTINGS,
        customGraphics: { ...DEFAULT_CUSTOM_GRAPHICS },
        keyBindings: { ...DEFAULT_SETTINGS.keyBindings },
        mobileLayout: { ...DEFAULT_MOBILE_LAYOUT },
        controlHub: cloneControlHub(DEFAULT_CONTROL_HUB),
        character: { ...DEFAULT_CHARACTER },
        profile: { ...DEFAULT_PLAYER_PROFILE },
      };
    }
    const parsed = JSON.parse(raw) as Partial<GameSettings> & { graphics?: string };
    let graphics: GraphicsPreset = 'high';
    if (
      parsed.graphics === 'low' ||
      parsed.graphics === 'medium' ||
      parsed.graphics === 'high' ||
      parsed.graphics === 'custom'
    ) {
      graphics = parsed.graphics;
    } else if (parsed.graphics === 'ultra') {
      graphics = 'high';
    }

    const legacyScale = parsed.mobileLayout?.buttonScale;
    const mergedHub = cloneControlHub(parsed.controlHub);
    if (!parsed.controlHub && typeof legacyScale === 'number' && legacyScale !== 1.0) {
      for (const k of Object.keys(mergedHub.walking) as (keyof typeof mergedHub.walking)[]) {
        mergedHub.walking[k].scale = Number((mergedHub.walking[k].scale * legacyScale).toFixed(2));
      }
      for (const k of Object.keys(mergedHub.driving) as (keyof typeof mergedHub.driving)[]) {
        mergedHub.driving[k].scale = Number((mergedHub.driving[k].scale * legacyScale).toFixed(2));
      }
      mergedHub.haptics = parsed.mobileLayout?.haptics ?? true;
    }

    const migratedProfileName =
      parsed.profile?.name && parsed.profile.name !== 'Habiganj Explorer'
        ? parsed.profile.name
        : DEFAULT_PLAYER_PROFILE.name;

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      graphics,
      customGraphics: {
        ...DEFAULT_CUSTOM_GRAPHICS,
        ...(parsed.customGraphics ?? {}),
      },
      keyBindings: {
        ...DEFAULT_SETTINGS.keyBindings,
        ...(parsed.keyBindings ?? {}),
      },
      mobileLayout: {
        ...DEFAULT_MOBILE_LAYOUT,
        ...(parsed.mobileLayout ?? {}),
      },
      controlHub: mergedHub,
      character: {
        ...DEFAULT_CHARACTER,
        ...(parsed.character ?? {}),
      },
      profile: {
        ...DEFAULT_PLAYER_PROFILE,
        ...(parsed.profile ?? {}),
        name: migratedProfileName,
      },
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      customGraphics: { ...DEFAULT_CUSTOM_GRAPHICS },
      keyBindings: { ...DEFAULT_SETTINGS.keyBindings },
      mobileLayout: { ...DEFAULT_MOBILE_LAYOUT },
      controlHub: cloneControlHub(DEFAULT_CONTROL_HUB),
      character: { ...DEFAULT_CHARACTER },
      profile: { ...DEFAULT_PLAYER_PROFILE },
    };
  }
}
