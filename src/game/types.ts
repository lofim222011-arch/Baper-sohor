export type GraphicsPreset = 'low' | 'medium' | 'high' | 'custom';
export type WeatherType = 'clear' | 'cloudy' | 'rain';
export type SeasonType = 'summer' | 'monsoon' | 'winter';
export type VehicleKind = 'rickshaw' | 'cng' | 'motorcycle' | 'bicycle' | 'car' | 'bus';
export type RoadHierarchy = 'primary' | 'secondary' | 'collector' | 'access';

export type GamePhase = 'title' | 'playing' | 'paused' | 'map';

export type CharacterOutfit =
  | 'casual'
  | 'college'
  | 'panjabi'
  | 'blazer'
  | 'rickshaw_legend'
  | 'shohor_boss';
export type CharacterHairStyle = 'classic' | 'swept' | 'short';
export type CharacterAccessory =
  | 'none'
  | 'sunglasses'
  | 'sun_cap'
  | 'tea_cup'
  | 'camera'
  | 'golden_scarf';

export interface CharacterCustomization {
  outfit: CharacterOutfit;
  shirtColor: string;
  pantsColor: string;
  skinTone: string;
  hairStyle: CharacterHairStyle;
  accessory?: CharacterAccessory;
}

export const DEFAULT_CHARACTER: CharacterCustomization = {
  outfit: 'college',
  shirtColor: '#0284c7',
  pantsColor: '#1e293b',
  skinTone: '#c68963',
  hairStyle: 'swept',
  accessory: 'none',
};

export interface CustomGraphicsConfig {
  pixelRatioScale: number; // 0.75 .. 2.0
  shadowsEnabled: boolean;
  shadowDistance: number; // 45 .. 120
  sectorRadius: 1 | 2 | 3;
  npcDensity: number; // 0.4 .. 1.0
}

export const DEFAULT_CUSTOM_GRAPHICS: CustomGraphicsConfig = {
  pixelRatioScale: 1.5,
  shadowsEnabled: true,
  shadowDistance: 85,
  sectorRadius: 2,
  npcDensity: 1.0,
};

export interface KeyBindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  run: string;
  jump: string;
  interact: string;
  horn: string;
  headlights: string;
  map: string;
  camera: string;
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  run: 'ShiftLeft',
  jump: 'Space',
  interact: 'KeyE',
  horn: 'KeyH',
  headlights: 'KeyL',
  map: 'KeyM',
  camera: 'KeyC',
};

export interface MobileControlLayout {
  buttonScale: number;
  bottomOffset: number;
  sidePadding: number;
  haptics: boolean;
}

export const DEFAULT_MOBILE_LAYOUT: MobileControlLayout = {
  buttonScale: 1.0,
  bottomOffset: 22,
  sidePadding: 22,
  haptics: true,
};

export type ControlHubMode = 'walking' | 'driving';

export type WalkingControlId =
  | 'joystick'
  | 'interact'
  | 'jump'
  | 'run'
  | 'vehicle'
  | 'camera'
  | 'map';

export type DrivingControlId =
  | 'joystick'
  | 'drive'
  | 'brake'
  | 'reverse'
  | 'exit_vehicle'
  | 'camera'
  | 'headlights'
  | 'horn'
  | 'map';

export type AnyControlId = WalkingControlId | DrivingControlId;

export interface ControlItemConfig {
  xPct: number;
  yPct: number;
  scale: number;
  opacity: number;
  visible: boolean;
}

export interface ControlHubConfig {
  walking: Record<WalkingControlId, ControlItemConfig>;
  driving: Record<DrivingControlId, ControlItemConfig>;
  haptics: boolean;
  snapToGrid: boolean;
}

export const DEFAULT_CONTROL_HUB: ControlHubConfig = {
  walking: {
    joystick: { xPct: 13, yPct: 74, scale: 1.0, opacity: 0.9, visible: true },
    interact: { xPct: 89, yPct: 76, scale: 1.12, opacity: 0.95, visible: true },
    jump: { xPct: 78, yPct: 80, scale: 1.0, opacity: 0.9, visible: true },
    run: { xPct: 80, yPct: 60, scale: 0.96, opacity: 0.9, visible: true },
    vehicle: { xPct: 91, yPct: 56, scale: 0.94, opacity: 0.9, visible: true },
    camera: { xPct: 88, yPct: 37, scale: 0.86, opacity: 0.85, visible: true },
    map: { xPct: 70, yPct: 84, scale: 0.86, opacity: 0.85, visible: true },
  },
  driving: {
    joystick: { xPct: 13, yPct: 74, scale: 1.0, opacity: 0.9, visible: true },
    drive: { xPct: 90, yPct: 76, scale: 1.14, opacity: 0.95, visible: true },
    brake: { xPct: 79, yPct: 80, scale: 1.02, opacity: 0.92, visible: true },
    reverse: { xPct: 69, yPct: 83, scale: 0.92, opacity: 0.9, visible: true },
    exit_vehicle: { xPct: 90, yPct: 55, scale: 0.98, opacity: 0.92, visible: true },
    horn: { xPct: 80, yPct: 60, scale: 0.88, opacity: 0.86, visible: true },
    headlights: { xPct: 71, yPct: 64, scale: 0.86, opacity: 0.86, visible: true },
    camera: { xPct: 89, yPct: 36, scale: 0.86, opacity: 0.85, visible: true },
    map: { xPct: 61, yPct: 85, scale: 0.84, opacity: 0.85, visible: true },
  },
  haptics: true,
  snapToGrid: true,
};

export interface PlayerProfile {
  name: string;
  preferredVehicle: VehicleKind;
  preferredVehicleColor: string;
}

export const DEFAULT_PLAYER_PROFILE: PlayerProfile = {
  name: 'Shohor Boss',
  preferredVehicle: 'cng',
  preferredVehicleColor: '#15803d',
};

export interface GameSettings {
  graphics: GraphicsPreset;
  customGraphics: CustomGraphicsConfig;
  weather: WeatherType;
  season: SeasonType;
  timeScale: number;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  cameraSensitivity: number; // 0.5 .. 2.0
  joystickSensitivity: number; // 0.6 .. 1.6
  uiScale: number; // 0.85 .. 1.15
  landscapeLock: 'auto' | 'left' | 'right';
  fullscreenPreferred: boolean;
  touchControls: 'auto' | 'on' | 'off';
  showPerformanceStats: boolean;
  showDebugOverlay: boolean;
  keyBindings: KeyBindings;
  mobileLayout: MobileControlLayout;
  controlHub: ControlHubConfig;
  character: CharacterCustomization;
  profile: PlayerProfile;
}

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'high',
  customGraphics: { ...DEFAULT_CUSTOM_GRAPHICS },
  weather: 'clear',
  season: 'monsoon',
  timeScale: 1,
  masterVolume: 0.75,
  musicVolume: 0.55,
  sfxVolume: 0.85,
  muted: false,
  cameraSensitivity: 1.0,
  joystickSensitivity: 1.0,
  uiScale: 1.0,
  landscapeLock: 'auto',
  fullscreenPreferred: false,
  touchControls: 'auto',
  showPerformanceStats: false,
  showDebugOverlay: false,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
  mobileLayout: { ...DEFAULT_MOBILE_LAYOUT },
  controlHub: {
    walking: { ...DEFAULT_CONTROL_HUB.walking },
    driving: { ...DEFAULT_CONTROL_HUB.driving },
    haptics: DEFAULT_CONTROL_HUB.haptics,
    snapToGrid: DEFAULT_CONTROL_HUB.snapToGrid,
  },
  character: { ...DEFAULT_CHARACTER },
  profile: { ...DEFAULT_PLAYER_PROFILE },
};

export interface RoadNode {
  id: string;
  x: number;
  z: number;
  label?: string;
}

export type RoadSurfaceType = 'asphalt' | 'concrete' | 'brick' | 'earthen';

export interface RoadSegment {
  id: string;
  osmWayId?: number | null;
  name: string;
  hierarchy: RoadHierarchy;
  surface?: RoadSurfaceType;
  surfaceEstimated?: boolean;
  fromNode: string;
  toNode: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  lanes: number;
  hasSidewalk: boolean;
  hasDrain?: boolean;
  isBridge?: boolean;
  bridgeRiver?: string | null;
}

export interface WardDef {
  id: number;
  name: string;
  areaName: string;
  color: string;
  areaKm2?: number;
  mahallahCodes?: string[];
  polygon: [number, number][];
  labelPos: [number, number];
}

export type BuildingCategory =
  | 'government'
  | 'hospital'
  | 'school'
  | 'market'
  | 'mosque'
  | 'monument'
  | 'stadium'
  | 'terminal'
  | 'apartment'
  | 'small_house'
  | 'commercial'
  | 'shop';

export type BuildingProvenance = 'verified_landmark' | 'master_plan_corridor' | 'approximate_local';

export type CampusBuildingVariant =
  | 'campus_admin'
  | 'academic_exam_hall'
  | 'business_admin'
  | 'science_1'
  | 'science_2'
  | 'arts_building'
  | 'central_library'
  | 'campus_mosque'
  | 'campus_shaheed_minar'
  | 'girls_common_room';

export type VerificationClassification =
  | 'geographically_verified'
  | 'photographically_verified'
  | 'partially_reconstructed'
  | 'approximate_missing_ref';

export type FacadeVariant =
  | 'colonial_brick'
  | 'modern_glass'
  | 'plaster_balcony'
  | 'terracotta'
  | 'tin_verandah'
  | 'auditorium';

export type ShopType =
  | 'grocery'
  | 'clothing'
  | 'restaurant'
  | 'tea_stall'
  | 'pharmacy'
  | 'electronics'
  | 'mobile'
  | 'hardware'
  | 'stationery'
  | 'bakery'
  | 'local_food'
  | 'vegetable'
  | 'fish'
  | 'bank'
  | 'market_hall'
  | 'mixed_commercial'
  | 'diagnostic';

export type CommercialArchStyle =
  | 'single_tin_shop'
  | 'two_storey_bazar'
  | 'three_storey_commercial'
  | 'mixed_residential_commercial'
  | 'modern_glass_showroom'
  | 'narrow_traditional_lane'
  | 'open_market_hall';

export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export type CommercialZoneCategory =
  | 'chowdhury_bazar'
  | 'college_road'
  | 'shayestanagar_bazar'
  | 'court_station_bazar'
  | 'town_hall_corridor'
  | 'brindaban_surroundings'
  | 'sadar_hospital_corridor'
  | 'main_commercial_roads'
  | 'residential_isolated'
  | 'neighborhood_market'
  | 'narrow_lane';

export interface CommercialEvidenceMeta {
  streetId: string;
  streetName: string;
  zoneCategory: CommercialZoneCategory;
  sequenceOrder: number;
  shopType: ShopType;
  archStyle: CommercialArchStyle;
  observedColor: string | null;
  heightEstimated: boolean;
  widthEstimated: boolean;
  sourceReference: string;
  confidence: ConfidenceLevel;
  missingVisualInfo: string;
  shutterCount?: number;
  hasAwning?: boolean;
  bengaliSign?: string;
  subSign?: string;
}

export interface CommercialMissingReferenceRecord {
  id: string;
  areaName: string;
  zoneLabel: string;
  status: 'awaiting_verified_reference' | 'partial_osm_only';
  notes: string;
}

export interface BuildingDef {
  id: string;
  osmWayId?: number;
  name: string;
  signboardText?: string;
  district: string;
  ward: number;
  category: BuildingCategory;
  provenance: BuildingProvenance;
  sourceNote?: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  floors: number;
  heightEstimated?: boolean;
  footprint?: [number, number][];
  rotationY: number;
  color: string;
  accentColor?: string;
  roofType:
    | 'flat_tank'
    | 'tin_shed'
    | 'gable_tin'
    | 'civic_arch'
    | 'auditorium'
    | 'dome'
    | 'monument'
    | 'stadium'
    | 'terminal';
  facadeVariant?: FacadeVariant;
  campusVariant?: CampusBuildingVariant;
  verificationClass?: VerificationClassification;
  balconyStyle?: 'full' | 'split' | 'arched' | 'none';
  lWing?: boolean;
  compoundWall?: boolean;
  verifiedModel: boolean;
  enterable?: boolean;
  interiorLabel?: string;
  commercialMeta?: CommercialEvidenceMeta;
}

export interface LandmarkPOI {
  id: string;
  name: string;
  bengaliName: string;
  ward: number;
  district: string;
  lat: number;
  lon: number;
  x: number;
  z: number;
  provenance: 'verified_gps' | 'approximate_corridor';
  source: string;
  description: string;
  type:
    | 'civic'
    | 'market'
    | 'hospital'
    | 'education'
    | 'bridge'
    | 'monument'
    | 'shop'
    | 'stadium'
    | 'terminal'
    | 'auditorium'
    | 'chottor';
}

export interface MissionDef {
  id: string;
  title: string;
  giver: string;
  description: string;
  targetX: number;
  targetZ: number;
  targetName: string;
  rewardBDT: number;
  requiredVehicle?: VehicleKind | 'any';
  completionLine: string;
}

export type ChallengeCategory = 'funny_city' | 'comedy_mission' | 'skill_challenge';
export type ChallengeDifficulty = 'easy' | 'medium' | 'hard';
export type ChallengeMechanic =
  | 'checkpoints'
  | 'parking'
  | 'collectibles'
  | 'search_clue'
  | 'photo'
  | 'obstacle_course'
  | 'minigame';

export type ChallengeMiniGameType = 'street_food' | 'mechanic' | 'bargaining' | 'memory';

export type NpcPersonalityId =
  | 'funny_shopkeeper'
  | 'talkative_tea_seller'
  | 'confused_tourist'
  | 'overconfident_rickshaw_driver'
  | 'friendly_local_uncle'
  | 'funny_mechanic'
  | 'busy_market_customer';

export interface ChallengeWaypoint {
  x: number;
  z: number;
  label: string;
  radius?: number;
  yaw?: number;
  isDecoy?: boolean;
  cue?: string;
}

export interface ChallengeRewardDef {
  coinsBDT: number;
  xp: number;
  badgeId?: string;
  outfitId?: CharacterOutfit;
  accessoryId?: CharacterAccessory;
  vehiclePaintHex?: string;
  vehiclePaintLabel?: string;
}

export interface ChallengeDef {
  id: string;
  index: number; // 1..24
  title: string;
  category: ChallengeCategory;
  difficulty: ChallengeDifficulty;
  mechanic: ChallengeMechanic;
  miniGameType?: ChallengeMiniGameType;
  requiredVehicle?: VehicleKind | 'foot' | 'any';
  timeLimitSec: number; // 0 = untimed / relaxed
  description: string;
  shortObjective: string;
  funHint: string;
  startX: number;
  startZ: number;
  startYaw?: number;
  waypoints: ChallengeWaypoint[];
  obstacles?: { x: number; z: number }[];
  collectibleLabel?: string;
  unlockMinCompleted: number; // 0 = unlocked from start
  reward: ChallengeRewardDef;
}

export interface AchievementBadgeDef {
  id: string;
  title: string;
  description: string;
  iconKey: 'coffee' | 'car' | 'tag' | 'camera' | 'search' | 'trophy' | 'wrench' | 'crown';
}

export interface ActiveChallengeHudState {
  challengeId: string;
  title: string;
  category: ChallengeCategory;
  difficulty: ChallengeDifficulty;
  mechanic: ChallengeMechanic;
  objectiveText: string;
  stepIndex: number;
  totalSteps: number;
  timeRemainingSec: number | null;
  elapsedSec: number;
  distanceM: number;
  targetX: number;
  targetZ: number;
  penaltyHits: number;
  canSnapPhoto: boolean;
  canLaunchMiniGame: boolean;
  miniGameType: ChallengeMiniGameType | null;
  parkingAligned: boolean;
  isReplay: boolean;
}

export interface ChallengeResultSummary {
  challengeId: string;
  title: string;
  success: boolean;
  elapsedSec: number;
  coinsAwarded: number;
  xpAwarded: number;
  dailyBonusCoins: number;
  weeklyBonusCoins: number;
  unlockedItems: string[];
  isFirstClear: boolean;
  message: string;
}

export interface ChallengeProgressState {
  xp: number;
  completedIds: string[];
  bestTimes: Record<string, number>;
  unlockedBadges: string[];
  unlockedOutfits: CharacterOutfit[];
  unlockedAccessories: CharacterAccessory[];
  unlockedVehiclePaints: string[];
  claimedDailyKey: string | null;
  claimedWeeklyKey: string | null;
}

export const DEFAULT_CHALLENGE_PROGRESS: ChallengeProgressState = {
  xp: 0,
  completedIds: [],
  bestTimes: {},
  unlockedBadges: [],
  unlockedOutfits: ['casual', 'college', 'panjabi', 'blazer'],
  unlockedAccessories: ['none'],
  unlockedVehiclePaints: ['#15803d', '#047857', '#0f766e', '#be123c', '#1d4ed8', '#e2e8f0', '#b91c1c', '#1e293b', '#334155', '#1e40af', '#166534'],
  claimedDailyKey: null,
  claimedWeeklyKey: null,
};

export interface HudSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  lat: number;
  lon: number;
  speedKmh: number;
  inVehicle: boolean;
  vehicleKind: VehicleKind | null;
  vehicleLabel: string;
  headlightsOn: boolean;
  reversing: boolean;
  braking: boolean;
  maxSpeedKmh: number;
  district: string;
  wardNumber: number;
  timeOfDayHours: number;
  weather: WeatherType;
  season: SeasonType;
  cashBDT: number;
  activeMission: MissionDef | null;
  completedMissionIds: string[];
  missionDistanceM: number;
  interactPrompt: string | null;
  dialogueBanner: { speaker: string; text: string } | null;
  fps: number;
  activeSectors: number;
  totalSectors: number;
  drawCalls: number;
  waypoint: { x: number; z: number; label: string } | null;
  insideBuilding: string | null;
  activeChallenge: ActiveChallengeHudState | null;
  challengeProgress: ChallengeProgressState;
  lastChallengeResult: ChallengeResultSummary | null;
  pendingMiniGame: ChallengeMiniGameType | null;
}

export interface SaveGameData {
  version: number;
  savedAt: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  timeOfDayHours: number;
  cashBDT: number;
  completedMissionIds: string[];
  activeMissionIndex: number;
  weather: WeatherType;
  season: SeasonType;
  challengeProgress?: ChallengeProgressState;
}
