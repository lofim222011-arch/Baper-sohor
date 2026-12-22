import {
  AnyControlId,
  ControlHubConfig,
  ControlHubMode,
  ControlItemConfig,
  DEFAULT_CONTROL_HUB,
  DrivingControlId,
  WalkingControlId,
} from './types';

export interface ControlMeta {
  id: AnyControlId;
  label: string;
  shortLabel: string;
  baseSizePx: number;
  accent: 'gold' | 'emerald' | 'rose' | 'sky' | 'amber' | 'neutral';
  description: string;
}

export const WALKING_CONTROL_ORDER: WalkingControlId[] = [
  'joystick',
  'interact',
  'jump',
  'run',
  'vehicle',
  'camera',
  'map',
];

export const DRIVING_CONTROL_ORDER: DrivingControlId[] = [
  'joystick',
  'drive',
  'brake',
  'reverse',
  'exit_vehicle',
  'horn',
  'headlights',
  'camera',
  'map',
];

export const CONTROL_META: Record<AnyControlId, ControlMeta> = {
  joystick: {
    id: 'joystick',
    label: 'Movement Pad',
    shortLabel: 'Move',
    baseSizePx: 120,
    accent: 'gold',
    description: 'Analog directional stick for movement or steering.',
  },
  interact: {
    id: 'interact',
    label: 'Interact',
    shortLabel: 'Interact',
    baseSizePx: 56,
    accent: 'gold',
    description: 'Talk to NPCs, enter buildings, or board nearby rides.',
  },
  jump: {
    id: 'jump',
    label: 'Jump',
    shortLabel: 'Jump',
    baseSizePx: 52,
    accent: 'sky',
    description: 'Vault obstacles or jump on foot.',
  },
  run: {
    id: 'run',
    label: 'Walk / Sprint',
    shortLabel: 'Run',
    baseSizePx: 52,
    accent: 'emerald',
    description: 'Toggle between walking pace and sprinting.',
  },
  vehicle: {
    id: 'vehicle',
    label: 'Vehicle / Board',
    shortLabel: 'Vehicle',
    baseSizePx: 50,
    accent: 'amber',
    description: 'Board a nearby vehicle or ping the closest ride.',
  },
  camera: {
    id: 'camera',
    label: 'Camera View',
    shortLabel: 'Cam',
    baseSizePx: 46,
    accent: 'neutral',
    description: 'Cycle camera follow distance.',
  },
  map: {
    id: 'map',
    label: 'City Map',
    shortLabel: 'Map',
    baseSizePx: 46,
    accent: 'sky',
    description: 'Open full Habiganj GIS & GPS map.',
  },
  drive: {
    id: 'drive',
    label: 'Accelerate',
    shortLabel: 'Drive',
    baseSizePx: 58,
    accent: 'emerald',
    description: 'Hold to accelerate forward.',
  },
  brake: {
    id: 'brake',
    label: 'Brake',
    shortLabel: 'Brake',
    baseSizePx: 52,
    accent: 'rose',
    description: 'Hold to brake smoothly.',
  },
  reverse: {
    id: 'reverse',
    label: 'Reverse',
    shortLabel: 'Rev',
    baseSizePx: 50,
    accent: 'amber',
    description: 'Hold to reverse vehicle.',
  },
  exit_vehicle: {
    id: 'exit_vehicle',
    label: 'Exit Vehicle',
    shortLabel: 'Exit',
    baseSizePx: 52,
    accent: 'amber',
    description: 'Step out of the current vehicle safely.',
  },
  horn: {
    id: 'horn',
    label: 'Horn / Bell',
    shortLabel: 'Horn',
    baseSizePx: 48,
    accent: 'sky',
    description: 'Sound vehicle horn or rickshaw bell.',
  },
  headlights: {
    id: 'headlights',
    label: 'Headlights',
    shortLabel: 'Lights',
    baseSizePx: 48,
    accent: 'gold',
    description: 'Toggle vehicle front headlights.',
  },
};

export function cloneControlHub(src: ControlHubConfig = DEFAULT_CONTROL_HUB): ControlHubConfig {
  const walking = {} as Record<WalkingControlId, ControlItemConfig>;
  for (const id of WALKING_CONTROL_ORDER) {
    walking[id] = { ...(src.walking?.[id] ?? DEFAULT_CONTROL_HUB.walking[id]) };
  }
  const driving = {} as Record<DrivingControlId, ControlItemConfig>;
  for (const id of DRIVING_CONTROL_ORDER) {
    driving[id] = { ...(src.driving?.[id] ?? DEFAULT_CONTROL_HUB.driving[id]) };
  }
  return {
    walking,
    driving,
    haptics: src.haptics ?? DEFAULT_CONTROL_HUB.haptics,
    snapToGrid: src.snapToGrid ?? DEFAULT_CONTROL_HUB.snapToGrid,
  };
}

export function resetControlHubMode(
  current: ControlHubConfig,
  mode: ControlHubMode
): ControlHubConfig {
  const next = cloneControlHub(current);
  if (mode === 'walking') {
    for (const id of WALKING_CONTROL_ORDER) {
      next.walking[id] = { ...DEFAULT_CONTROL_HUB.walking[id] };
    }
  } else {
    for (const id of DRIVING_CONTROL_ORDER) {
      next.driving[id] = { ...DEFAULT_CONTROL_HUB.driving[id] };
    }
  }
  return next;
}

/**
 * Clamps a control's center (xPct, yPct) so its full circular footprint stays
 * cleanly inside the screen bounds at any landscape resolution.
 */
export function clampControlPosition(
  xPct: number,
  yPct: number,
  pixelSize: number,
  viewportW: number,
  viewportH: number
): { xPct: number; yPct: number } {
  const safeW = Math.max(360, viewportW);
  const safeH = Math.max(240, viewportH);
  const halfW = (pixelSize * 0.5 + 10) / safeW * 100;
  const halfH = (pixelSize * 0.5 + 10) / safeH * 100;
  const minX = Math.min(25, halfW);
  const maxX = Math.max(75, 100 - halfW);
  const minY = Math.min(35, Math.max(15, halfH));
  const maxY = Math.max(70, 100 - halfH);
  return {
    xPct: Number(Math.max(minX, Math.min(maxX, xPct)).toFixed(1)),
    yPct: Number(Math.max(minY, Math.min(maxY, yPct)).toFixed(1)),
  };
}

export function detectOverlappingControlIds(
  mode: ControlHubMode,
  hub: ControlHubConfig,
  viewportW: number,
  viewportH: number
): Set<string> {
  const ids: string[] = mode === 'walking' ? WALKING_CONTROL_ORDER : DRIVING_CONTROL_ORDER;
  const map = (mode === 'walking' ? hub.walking : hub.driving) as Record<
    string,
    ControlItemConfig
  >;
  const overlaps = new Set<string>();
  const safeW = Math.max(360, viewportW);
  const safeH = Math.max(240, viewportH);

  for (let i = 0; i < ids.length; i++) {
    const aId = ids[i];
    const a = map[aId];
    if (!a?.visible) continue;
    const ax = (a.xPct / 100) * safeW;
    const ay = (a.yPct / 100) * safeH;
    const ar = CONTROL_META[aId as AnyControlId].baseSizePx * a.scale * 0.48;
    for (let j = i + 1; j < ids.length; j++) {
      const bId = ids[j];
      const b = map[bId];
      if (!b?.visible) continue;
      const bx = (b.xPct / 100) * safeW;
      const by = (b.yPct / 100) * safeH;
      const br = CONTROL_META[bId as AnyControlId].baseSizePx * b.scale * 0.48;
      if (Math.hypot(ax - bx, ay - by) < ar + br + 4) {
        overlaps.add(aId);
        overlaps.add(bId);
      }
    }
  }
  return overlaps;
}
