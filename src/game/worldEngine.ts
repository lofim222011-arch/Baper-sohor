import * as THREE from 'three';
import { HabiganjAudioEngine } from './audio';
import {
  BRINDABAN_CAMPUS_NPCS,
  BRINDABAN_CAMPUS_WAYPOINTS,
  CampusWaypointNode,
} from './brindabanCampusData';
import { worldToGeo } from './geoProjection';
import { ParsedGisImport } from './gisImporter';
import {
  BUILDINGS,
  GRID_DIM,
  INITIAL_PLAYER_VEHICLES,
  MISSIONS,
  NAMED_NPCS,
  PLAYER_SPAWN,
  ROAD_ADJACENCY,
  ROAD_NODES,
  ROAD_SEGMENTS,
  TRAFFIC_ROUTES,
  clampWorldPos,
  getGroundHeightAt,
  getSectorCoords,
  getWardAt,
  isWaterAt,
  khowaiRiverCenterZ,
} from './mapData';
import { MaterialLibrary, createMaterialLibrary } from './materials';
import { disposeArchitectureCaches } from './models/architecture';
import { disposeCampusCaches } from './models/brindabanCampus';
import { disposeCommercialCaches } from './models/commercialArchitecture';
import { ShopInteriorPool } from './models/shopInteriors';
import {
  ArticulatedHuman,
  HumanStyleVariant,
  buildCustomizedHero,
  createArticulatedHuman,
  updateCharacterAnimation,
} from './models/characters';
import {
  VehicleSuspensionState,
  VehicleVisual,
  alignVehicleToTerrain,
  createVehicleModel,
  createVehicleSuspensionState,
} from './models/vehicles';
import { createProceduralTextures, disposeProceduralTextures, ProceduralTextures } from './textures';
import {
  ActiveChallengeHudState,
  ChallengeDef,
  ChallengeMiniGameType,
  ChallengeProgressState,
  ChallengeResultSummary,
  CharacterCustomization,
  DEFAULT_CHALLENGE_PROGRESS,
  GamePhase,
  GameSettings,
  HudSnapshot,
  NpcPersonalityId,
  RoadNode,
  SaveGameData,
  VehicleKind,
} from './types';
import {
  ACHIEVEMENT_BADGES,
  DAILY_BONUS_COINS,
  DAILY_BONUS_XP,
  WEEKLY_BONUS_COINS,
  WEEKLY_BONUS_XP,
  getChallengeById,
  getDailyChallenge,
  getTodayKey,
  getWeekKey,
  getWeeklyChallenge,
  isChallengeUnlocked,
} from './challengeData';
import { ChallengeWorldVisuals } from './challengeRuntime';
import {
  EXISTING_NPC_PERSONALITY_MAP,
  EXTRA_FUNNY_NPCS,
  pickHumorousNpcLine,
} from './npcHumourData';
import { mergeChallengeProgress, saveGameProgress } from './saveSystem';
import {
  BuildingCollider,
  WorldBuildResult,
  buildHabiganjWorld,
  buildImportedGisOverlay,
} from './worldBuilder';
import { HabiganjWeatherSystem } from './weatherEffects';
import {
  ColorGradingPipeline,
  HabiganjAmbientParticles,
  PlanarWaterReflection,
  ProceduralSkyAndHdri,
  VolumetricAtmosphere,
} from './renderingEnhancements';

interface VehicleEntity {
  id: string;
  kind: VehicleKind;
  label: string;
  visual: VehicleVisual;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  headlightsOn: boolean;
  lastHeadlightsOn: boolean;
  braking: boolean;
  lastBraking: boolean;
  maxSpeed: number;
  accel: number;
  turnRate: number;
  susp: VehicleSuspensionState;
}

interface GraphTrafficActor {
  visual: VehicleVisual;
  prevNodeId: string;
  targetNodeId: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  lastHeadlights: boolean;
  lastBraking: boolean;
}

interface PedestrianActor {
  human: ArticulatedHuman;
  x: number;
  z: number;
  yaw: number;
  isNamed: boolean;
  name: string;
  role: string;
  dialogue: string;
  personality?: NpcPersonalityId;
  lastLineIndex?: number;
  segIndex: number;
  side: 1 | -1;
  t: number;
  dir: 1 | -1;
  campusPrevId?: string;
  campusTargetId?: string;
}

const CAMPUS_WP_MAP = new Map<string, CampusWaypointNode>(
  BRINDABAN_CAMPUS_WAYPOINTS.map((w) => [w.id, w])
);

const VEHICLE_SPECS: Record<VehicleKind, { maxSpeed: number; accel: number; turnRate: number; label: string }> = {
  bicycle: { maxSpeed: 9.0, accel: 8.0, turnRate: 2.8, label: 'Hero Cycle' },
  rickshaw: { maxSpeed: 10.2, accel: 7.5, turnRate: 2.5, label: 'Habiganj Cycle Rickshaw' },
  cng: { maxSpeed: 19.5, accel: 13.5, turnRate: 2.4, label: 'Habiganj CNG Auto-Rickshaw' },
  motorcycle: { maxSpeed: 26.0, accel: 19.0, turnRate: 2.9, label: 'Commuter Motorcycle' },
  car: { maxSpeed: 28.0, accel: 15.5, turnRate: 2.1, label: 'Private Sedan' },
  bus: { maxSpeed: 19.5, accel: 8.8, turnRate: 1.55, label: 'Sylhet-Habiganj Coach Bus' },
};

const NODE_LOOKUP = new Map<string, RoadNode>(ROAD_NODES.map((n) => [n.id, n]));

// Precompute O(1) sidewalk transitions for pedestrians (zero per-frame allocations)
interface SidewalkCandidate {
  idx: number;
  startAtFrom: boolean;
}
const SIDEWALK_BY_NODE = new Map<string, SidewalkCandidate[]>();
ROAD_SEGMENTS.forEach((seg, idx) => {
  if (!seg.hasSidewalk || seg.isBridge) return;
  const fromList = SIDEWALK_BY_NODE.get(seg.fromNode) ?? [];
  fromList.push({ idx, startAtFrom: true });
  SIDEWALK_BY_NODE.set(seg.fromNode, fromList);

  const toList = SIDEWALK_BY_NODE.get(seg.toNode) ?? [];
  toList.push({ idx, startAtFrom: false });
  SIDEWALK_BY_NODE.set(seg.toNode, toList);
});

// Pre-allocated math objects for zero-GC render loop
const _camDesired = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _skyColor = new THREE.Color();
const _horizonDay = new THREE.Color(0x9bd0e8);
const _horizonSunset = new THREE.Color(0xf59e6b);
const _horizonNight = new THREE.Color(0x0b1220);
const _horizonRain = new THREE.Color(0x465463);
const _horizonLightning = new THREE.Color(0xdbeafe);
const _horizonSummerHeat = new THREE.Color(0xf6d8a6);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class HabiganjWorldEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private resizeObserver: ResizeObserver | null = null;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextures;
  private mats: MaterialLibrary;
  private world: WorldBuildResult;
  private shopInteriorPool: ShopInteriorPool;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private nightStars: THREE.Points;
  private weatherSystem: HabiganjWeatherSystem;
  private skyHdri: ProceduralSkyAndHdri;
  private planarReflection: PlanarWaterReflection;
  private volumetricAtmosphere: VolumetricAtmosphere;
  private ambientParticles: HabiganjAmbientParticles;
  private colorGrading: ColorGradingPipeline;
  private sunDirVec = new THREE.Vector3(0.5, 0.7, 0.4).normalize();
  private currentRainFactor = 0;
  private currentHeatIntensity = 0;
  private currentLightningFlash = 0;
  private baseFogDensity = 0.0018;
  private currentWindGust = 0.2;
  private surfaceWetness = 0;

  private audio = new HabiganjAudioEngine();
  private settings: GameSettings;
  private phase: GamePhase = 'title';
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onActionTrigger: (action: 'pause' | 'map' | 'toggleDebug') => void;
  private onContextStateChange?: (lost: boolean) => void;

  // Hero & Showcase State
  private playerHuman: ArticulatedHuman;
  private appliedCharacterKey: string;
  private playerX = PLAYER_SPAWN.x;
  private playerY = 0;
  private playerZ = PLAYER_SPAWN.z;
  private playerYaw = PLAYER_SPAWN.yaw;
  private prevPlayerYaw = PLAYER_SPAWN.yaw;
  private playerVelY = 0;
  private playerGrounded = true;
  private coyoteTimer = 0;
  private playerSpeed = 0;
  private isRunningNow = false;

  // Title Screen Showcase (Live 3D Hero + Garage Preview on Habiganj Avenue)
  private titleShowcaseMode: 'hero' | 'garage' = 'hero';
  private garagePreviewMesh: VehicleVisual | null = null;
  private garagePreviewKey = '';
  private titlePreviewPos = new THREE.Vector3(PLAYER_SPAWN.x, getGroundHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z), PLAYER_SPAWN.z);

  // Camera State
  private camYaw = PLAYER_SPAWN.yaw;
  private camPitch = 0.28;
  private camPreset = 1;
  private isDraggingCam = false;
  private camPointerId: number | null = null;
  private smoothedCamT = 1.0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Vehicles & NPCs
  private vehicles: VehicleEntity[] = [];
  private activeVehicle: VehicleEntity | null = null;
  private traffic: GraphTrafficActor[] = [];
  private pedestrians: PedestrianActor[] = [];

  // Simulation & Progression State
  private timeOfDayHours = 9.5;
  private cashBDT = 1200;
  private activeMissionIndex = 0;
  private completedMissionIds: string[] = [];
  private customWaypoint: { x: number; z: number; label: string } | null = null;
  private dialogueBanner: { speaker: string; text: string; ttl: number } | null = null;
  private insideBuilding: string | null = null;
  private signalTimer = 0;
  private signalGreenNS = true;
  private lastLampNightState: boolean | null = null;

  // Baper Shohor Challenge & Reward System
  private challengeVisuals = new ChallengeWorldVisuals();
  private challengeProgress: ChallengeProgressState = mergeChallengeProgress(DEFAULT_CHALLENGE_PROGRESS);
  private activeChallenge: {
    def: ChallengeDef;
    stepIndex: number;
    collected: boolean[];
    elapsedSec: number;
    penaltyHits: number;
    parkingHoldSec: number;
    parkingAligned: boolean;
    isReplay: boolean;
  } | null = null;
  private lastChallengeResult: ChallengeResultSummary | null = null;
  private pendingMiniGame: ChallengeMiniGameType | null = null;

  // Input State
  private heldKeys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchStickMag = 0;
  private touchRun = false;
  private touchDrive = false;
  private touchReverse = false;
  private touchBrake = false;
  private justPressedQueue = new Set<string>();

  // Loop & Telemetry
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private contextLost = false;
  private hudTimer = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private activeSectorCount = GRID_DIM * GRID_DIM;
  private lastSectorCheckX = -999;
  private lastSectorCheckZ = -999;
  private lastShadowHalfSize = 90;
  private lowFpsStreak = 0;
  private importedOverlayGroup: THREE.Group | null = null;
  private importedColliders: BuildingCollider[] = [];
  private lastViewportW = 0;
  private lastViewportH = 0;
  private lastAppliedDpr = 0;
  private targetBaseDpr = 1.5;
  private resizeTimerId: number | null = null;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (snap: HudSnapshot) => void,
    onActionTrigger: (action: 'pause' | 'map' | 'toggleDebug') => void,
    onContextStateChange?: (lost: boolean) => void
  ) {
    this.container = container;
    this.settings = initialSettings;
    this.onHudUpdate = onHudUpdate;
    this.onActionTrigger = onActionTrigger;
    this.onContextStateChange = onContextStateChange;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.syncViewport(true);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd0e8);
    this.scene.fog = new THREE.FogExp2(0x9bd0e8, 0.0018);

    this.camera = new THREE.PerspectiveCamera(
      58,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      1450
    );

    this.skyHdri = new ProceduralSkyAndHdri(this.renderer, this.scene);
    this.planarReflection = new PlanarWaterReflection(-0.42, this.isSoftwareGl ? 256 : 512);
    this.volumetricAtmosphere = new VolumetricAtmosphere(this.scene);
    this.ambientParticles = new HabiganjAmbientParticles(this.scene, getGroundHeightAt);
    this.colorGrading = new ColorGradingPipeline(this.renderer, this.scene, this.camera, this.isSoftwareGl);

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x5c6848, 0.8);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d8, 1.85);
    this.sunLight.position.set(80, 120, 60);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 280;
    const d = 88;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00025;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 2.8;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle cool/warm cinematic rim light (no shadows, zero extra pass cost)
    this.rimLight = new THREE.DirectionalLight(0xfde68a, 0.44);
    this.rimLight.position.set(-40, 35, -70);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.mats = createMaterialLibrary(this.textures, this.isSoftwareGl);

    this.world = buildHabiganjWorld(this.scene, this.mats, this.textures);
    this.shopInteriorPool = new ShopInteriorPool(
      this.scene,
      BUILDINGS,
      this.mats,
      getGroundHeightAt
    );

    // Night Starfield
    const starCount = 300;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 640;
      starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 40;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.nightStars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 1.9, transparent: true, opacity: 0 })
    );
    this.scene.add(this.nightStars);

    // Enhanced Monsoon Rain, Lightning Storms & Summer Heat Haze System
    this.weatherSystem = new HabiganjWeatherSystem(this.scene, getGroundHeightAt);

    this.playerHuman = buildCustomizedHero(initialSettings.character, this.mats);
    this.appliedCharacterKey = JSON.stringify(initialSettings.character);
    this.playerY = getGroundHeightAt(this.playerX, this.playerZ);
    this.playerHuman.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.scene.add(this.playerHuman.group);

    INITIAL_PLAYER_VEHICLES.forEach((vDef) => {
      const visual = createVehicleModel(vDef.kind, vDef.color, this.mats);
      const susp = createVehicleSuspensionState();
      const y = alignVehicleToTerrain(
        visual,
        vDef.x,
        vDef.z,
        vDef.yaw,
        0,
        0,
        getGroundHeightAt,
        susp,
        0,
        false
      );
      this.scene.add(visual.group);
      const spec = VEHICLE_SPECS[vDef.kind];
      this.vehicles.push({
        id: vDef.id,
        kind: vDef.kind,
        label: vDef.label,
        visual,
        x: vDef.x,
        y,
        z: vDef.z,
        yaw: vDef.yaw,
        speed: 0,
        headlightsOn: false,
        lastHeadlightsOn: false,
        braking: false,
        lastBraking: false,
        maxSpeed: spec.maxSpeed,
        accel: spec.accel,
        turnRate: spec.turnRate,
        susp,
      });
    });

    this.scene.add(this.challengeVisuals.group);
    this.spawnGraphTraffic();
    this.spawnPedestrians();
    this.previewGarageVehicle(
      initialSettings.profile.preferredVehicle,
      initialSettings.profile.preferredVehicleColor
    );

    this.applySettings(initialSettings);
    this.updateSectorStreaming(true);

    this.bindEvents();
    this.clock.start();
    this.scheduleNextFrame();
  }

  private rebuildPlayerHeroIfChanged(character: CharacterCustomization): void {
    const nextKey = JSON.stringify(character);
    if (nextKey === this.appliedCharacterKey) return;
    this.appliedCharacterKey = nextKey;

    const wasVisible = this.playerHuman.group.visible;
    const pos = this.playerHuman.group.position.clone();
    const rotY = this.playerHuman.group.rotation.y;
    this.scene.remove(this.playerHuman.group);
    this.playerHuman.disposeCustom?.();

    this.playerHuman = buildCustomizedHero(character, this.mats);
    this.playerHuman.group.position.copy(pos);
    this.playerHuman.group.rotation.y = rotY;
    this.playerHuman.group.visible = wasVisible;
    this.scene.add(this.playerHuman.group);
  }

  public setTitleShowcaseMode(mode: 'hero' | 'garage'): void {
    this.titleShowcaseMode = mode;
    if (this.garagePreviewMesh) {
      this.garagePreviewMesh.group.visible = this.phase === 'title' && mode === 'garage';
    }
  }

  private disposeObject3D(root: THREE.Object3D): void {
    const sharedMats = new Set<THREE.Material>();
    Object.values(this.mats).forEach((val) => {
      if (val instanceof THREE.Material) sharedMats.add(val);
    });
    const sharedTexs = new Set<THREE.Texture>();
    Object.values(this.textures).forEach((val) => {
      if (val instanceof THREE.Texture) sharedTexs.add(val);
    });

    const disposeMat = (mat: THREE.Material) => {
      if (sharedMats.has(mat)) return;
      const m = mat as THREE.MeshStandardMaterial;
      [m.map, m.roughnessMap, m.normalMap, m.emissiveMap, m.alphaMap].forEach((tex) => {
        if (tex instanceof THREE.Texture && !sharedTexs.has(tex)) {
          tex.dispose();
        }
      });
      mat.dispose();
    };

    root.traverse((obj) => {
      const renderObj = obj as THREE.Mesh;
      if (renderObj.geometry) {
        renderObj.geometry.dispose();
      }
      if (renderObj.material) {
        if (Array.isArray(renderObj.material)) {
          renderObj.material.forEach(disposeMat);
        } else {
          disposeMat(renderObj.material);
        }
      }
    });
  }

  public previewGarageVehicle(kind: VehicleKind, color: string): void {
    const key = `${kind}:${color}`;
    if (key === this.garagePreviewKey && this.garagePreviewMesh) return;
    this.garagePreviewKey = key;

    if (this.garagePreviewMesh) {
      this.scene.remove(this.garagePreviewMesh.group);
      this.disposeObject3D(this.garagePreviewMesh.group);
    }
    const visual = createVehicleModel(kind, color, this.mats);
    const gx = this.titlePreviewPos.x + 3.2;
    const gz = this.titlePreviewPos.z - 2.6;
    alignVehicleToTerrain(visual, gx, gz, -0.58, 0, 0, getGroundHeightAt);
    visual.group.visible = this.phase === 'title' && this.titleShowcaseMode === 'garage';
    this.scene.add(visual.group);
    this.garagePreviewMesh = visual;
  }

  public applyPreferredVehicleSpawn(kind: VehicleKind, color: string): void {
    const target = this.vehicles.find((v) => v.kind === kind) ?? this.vehicles[0];
    if (!target) return;
    const spec = VEHICLE_SPECS[kind];
    this.scene.remove(target.visual.group);
    this.disposeObject3D(target.visual.group);
    const nextVisual = createVehicleModel(kind, color, this.mats);

    // Park preferred starter ride cleanly near Town Hall Road spawn if clear
    const nearX = PLAYER_SPAWN.x + 5.8;
    const nearZ = PLAYER_SPAWN.z - 4.2;
    const nearClear =
      !isWaterAt(nearX, nearZ) &&
      !this.collidesBuilding(nearX, nearZ, Math.max(1.2, nextVisual.width * 0.55));
    if (nearClear) {
      target.x = nearX;
      target.z = nearZ;
      target.yaw = PLAYER_SPAWN.yaw;
    }
    target.susp = createVehicleSuspensionState();
    target.y = alignVehicleToTerrain(
      nextVisual,
      target.x,
      target.z,
      target.yaw,
      0,
      0,
      getGroundHeightAt,
      target.susp,
      0,
      false
    );
    target.speed = 0;
    target.headlightsOn = false;
    target.lastHeadlightsOn = false;
    target.braking = false;
    target.lastBraking = false;

    this.scene.add(nextVisual.group);
    target.visual = nextVisual;
    target.kind = kind;
    target.label = spec.label;
    target.maxSpeed = spec.maxSpeed;
    target.accel = spec.accel;
    target.turnRate = spec.turnRate;
  }

  public applyImportedGisFeatures(parsed: ParsedGisImport | null): void {
    if (this.importedOverlayGroup) {
      this.scene.remove(this.importedOverlayGroup);
      this.disposeObject3D(this.importedOverlayGroup);
      this.importedOverlayGroup = null;
      this.importedColliders = [];
    }
    if (!parsed) return;
    const built = buildImportedGisOverlay(parsed, this.mats, this.textures);
    this.importedOverlayGroup = built.group;
    this.importedColliders = built.colliders;
    this.scene.add(built.group);
    this.dialogueBanner = {
      speaker: 'GIS Layer Loaded',
      text: `${parsed.fileName}: +${parsed.roads.length} roads (${parsed.roadLengthKm} km), +${parsed.buildings.length} buildings, +${parsed.waterways.length} water bodies.`,
      ttl: 5.5,
    };
  }

  private spawnGraphTraffic(): void {
    TRAFFIC_ROUTES.forEach((sp) => {
      const a = NODE_LOOKUP.get(sp.from);
      const b = NODE_LOOKUP.get(sp.to);
      if (!a || !b) return;
      const visual = createVehicleModel(sp.kind, sp.color, this.mats);
      const sx = a.x + (b.x - a.x) * 0.25;
      const sz = a.z + (b.z - a.z) * 0.25;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const laneOffsetX = Math.cos(yaw) * 1.85;
      const laneOffsetZ = -Math.sin(yaw) * 1.85;
      alignVehicleToTerrain(visual, sx + laneOffsetX, sz + laneOffsetZ, yaw, 0, 0, getGroundHeightAt);
      this.scene.add(visual.group);
      this.traffic.push({
        visual,
        prevNodeId: sp.from,
        targetNodeId: sp.to,
        x: sx,
        z: sz,
        yaw,
        speed: sp.speed,
        maxSpeed: sp.speed,
        lastHeadlights: false,
        lastBraking: false,
      });
    });
  }

  private getSidewalkCoords(segIndex: number, side: 1 | -1, t: number): { x: number; z: number; segYaw: number } {
    const seg = ROAD_SEGMENTS[segIndex];
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.max(0.001, Math.hypot(dx, dz));
    const rightX = -dz / len;
    const rightZ = dx / len;
    const offset = side * (seg.width * 0.5 + 1.15);
    return {
      x: seg.x1 + dx * t + rightX * offset,
      z: seg.z1 + dz * t + rightZ * offset,
      segYaw: Math.atan2(dx, dz),
    };
  }

  private spawnPedestrians(): void {
    NAMED_NPCS.forEach((n) => {
      const human = createArticulatedHuman(n.shirtColor, '#334155', this.mats, Boolean(n.withBackpack));
      human.group.position.set(n.x, getGroundHeightAt(n.x, n.z), n.z);
      this.scene.add(human.group);
      this.pedestrians.push({
        human,
        x: n.x,
        z: n.z,
        yaw: 0,
        isNamed: true,
        name: n.name,
        role: n.role,
        dialogue: n.dialogue,
        personality: EXISTING_NPC_PERSONALITY_MAP[n.id],
        lastLineIndex: -1,
        segIndex: 0,
        side: 1,
        t: 0.5,
        dir: 1,
      });
    });

    // Baper Shohor Extra Humorous Personality NPCs
    EXTRA_FUNNY_NPCS.forEach((fn) => {
      const human = createArticulatedHuman(fn.shirtColor, '#1e293b', this.mats, Boolean(fn.withBackpack));
      human.group.position.set(fn.x, getGroundHeightAt(fn.x, fn.z), fn.z);
      this.scene.add(human.group);
      this.pedestrians.push({
        human,
        x: fn.x,
        z: fn.z,
        yaw: 0,
        isNamed: true,
        name: fn.name,
        role: fn.role,
        dialogue: '',
        personality: fn.personality,
        lastLineIndex: -1,
        segIndex: 0,
        side: 1,
        t: 0.5,
        dir: 1,
      });
    });

    const sidewalkIndices: number[] = [];
    ROAD_SEGMENTS.forEach((r, idx) => {
      if (r.hasSidewalk && !r.isBridge) sidewalkIndices.push(idx);
    });

    const ambColors = ['#e11d48', '#0284c7', '#16a34a', '#d97706', '#7c3aed', '#f1f5f9'];
    const variants: HumanStyleVariant[] = ['casual', 'panjabi', 'traditional'];
    const count = Math.min(22, sidewalkIndices.length);
    for (let i = 0; i < count; i++) {
      const segIndex = sidewalkIndices[Math.floor((i * sidewalkIndices.length) / count)];
      const side: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const dir: 1 | -1 = i % 3 === 0 ? -1 : 1;
      const t = 0.25 + ((i * 0.17) % 0.5);
      const pos = this.getSidewalkCoords(segIndex, side, t);
      const human = createArticulatedHuman(
        ambColors[i % ambColors.length],
        '#1e293b',
        this.mats,
        false,
        variants[i % variants.length]
      );
      human.group.position.set(pos.x, getGroundHeightAt(pos.x, pos.z), pos.z);
      this.scene.add(human.group);
      this.pedestrians.push({
        human,
        x: pos.x,
        z: pos.z,
        yaw: dir > 0 ? pos.segYaw : pos.segYaw + Math.PI,
        isNamed: false,
        name: 'Habiganj Resident',
        role: 'Citizen',
        dialogue: 'Habiganj Pourashava streets are lively today.',
        segIndex,
        side,
        t,
        dir,
      });
    }

    // College Road Student & Faculty Walkers around Brindaban College & College Road
    const collegeSegIndices: number[] = [];
    ROAD_SEGMENTS.forEach((r, idx) => {
      if (
        r.hasSidewalk &&
        !r.isBridge &&
        Math.abs(r.x1 + 220) < 240 &&
        Math.abs(r.z1 - 160) < 300
      ) {
        collegeSegIndices.push(idx);
      }
    });

    if (collegeSegIndices.length > 0) {
      const studentColors = ['#2563eb', '#e11d48', '#0f766e', '#7c3aed', '#0284c7', '#f59e0b'];
      for (let i = 0; i < 10; i++) {
        const segIndex = collegeSegIndices[i % collegeSegIndices.length];
        const side: 1 | -1 = i % 2 === 0 ? 1 : -1;
        const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
        const t = 0.18 + ((i * 0.19) % 0.65);
        const pos = this.getSidewalkCoords(segIndex, side, t);
        const isStudent = i % 3 !== 2;
        const human = createArticulatedHuman(
          studentColors[i % studentColors.length],
          '#1e293b',
          this.mats,
          isStudent,
          isStudent ? 'college' : 'panjabi'
        );
        human.group.position.set(pos.x, getGroundHeightAt(pos.x, pos.z), pos.z);
        this.scene.add(human.group);
        this.pedestrians.push({
          human,
          x: pos.x,
          z: pos.z,
          yaw: dir > 0 ? pos.segYaw : pos.segYaw + Math.PI,
          isNamed: false,
          name: isStudent ? 'Brindaban College Student' : 'College Road Resident',
          role: isStudent ? 'Student' : 'Resident',
          dialogue: 'Heading toward Brindaban College & Bot-tola Chottor.',
          segIndex,
          side,
          t,
          dir,
        });
      }
    }

    // Living Campus Student Walkers along Brindaban Campus paths & Main Gate
    BRINDABAN_CAMPUS_NPCS.filter((n) => !n.isStatic && n.startNode).forEach((cn, idx) => {
      const startWp = CAMPUS_WP_MAP.get(cn.startNode!);
      if (!startWp || startWp.neighbors.length === 0) return;
      const targetId = startWp.neighbors[idx % startWp.neighbors.length];
      const targetWp = CAMPUS_WP_MAP.get(targetId);
      const yaw = targetWp ? Math.atan2(targetWp.x - startWp.x, targetWp.z - startWp.z) : 0;
      const human = createArticulatedHuman(
        cn.shirtColor,
        '#1e293b',
        this.mats,
        cn.withBackpack,
        'college'
      );
      human.group.position.set(startWp.x, getGroundHeightAt(startWp.x, startWp.z), startWp.z);
      this.scene.add(human.group);
      this.pedestrians.push({
        human,
        x: startWp.x,
        z: startWp.z,
        yaw,
        isNamed: false,
        name: cn.name,
        role: cn.role,
        dialogue: cn.dialogue,
        segIndex: 0,
        side: 1,
        t: 0,
        dir: 1,
        campusPrevId: startWp.id,
        campusTargetId: targetId,
      });
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    document.addEventListener('fullscreenchange', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private handleContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private rebuildEnvironmentLighting(): void {
    this.skyHdri.update(
      this.scene,
      this.camera.position,
      {
        timeOfDayHours: this.phase === 'title' ? 17.25 : this.timeOfDayHours,
        weather: this.settings.weather,
        season: this.settings.season,
        sunDir: this.sunDirVec,
        sunColor: this.sunLight?.color ?? _horizonDay,
        horizonColor: _skyColor,
        rainFactor: this.currentRainFactor,
        heatIntensity: this.currentHeatIntensity,
        lightningFlash: this.currentLightningFlash,
        dt: 0,
      },
      true
    );
  }

  private computeSafePixelRatio(requestedMaxDpr: number, w: number, h: number): number {
    if (this.isSoftwareGl) return 1;
    const deviceDpr =
      typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
        ? Math.max(1, window.devicePixelRatio)
        : 1;
    const capped = Math.min(deviceDpr, requestedMaxDpr, 2.0);
    // Keep total backing pixels bounded (~2.3M px) on high-DPI Android panels to prevent tile-memory glitches
    const maxBudgetDpr = Math.sqrt(2300000 / Math.max(1, w * h));
    const bounded = Math.min(capped, Math.max(1, maxBudgetDpr));
    return Math.max(1, Math.round(bounded * 8) / 8);
  }

  private syncViewport(force = false): void {
    if (this.disposed) return;
    const w = Math.floor(this.container.clientWidth);
    const h = Math.floor(this.container.clientHeight);
    if (w < 2 || h < 2) return;

    const safeDpr = this.computeSafePixelRatio(this.targetBaseDpr, w, h);
    if (
      !force &&
      w === this.lastViewportW &&
      h === this.lastViewportH &&
      Math.abs(safeDpr - this.lastAppliedDpr) < 0.001
    ) {
      return;
    }

    this.lastViewportW = w;
    this.lastViewportH = h;
    this.lastAppliedDpr = safeDpr;

    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.renderer.setPixelRatio(safeDpr);
    this.renderer.setSize(w, h, true);
    this.colorGrading?.setSize(w, h, safeDpr);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.onContextStateChange?.(true);
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.onContextStateChange?.(false);
    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;
    Object.values(this.textures).forEach((tex) => {
      if (tex instanceof THREE.Texture) tex.needsUpdate = true;
    });
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => {
            m.needsUpdate = true;
          });
        } else {
          mesh.material.needsUpdate = true;
        }
      }
    });
    this.colorGrading.rebuildOnContextRestored(this.isSoftwareGl);
    this.rebuildEnvironmentLighting();
    this.applySettings(this.settings);
    this.syncViewport(true);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    if (this.resizeTimerId !== null) {
      window.clearTimeout(this.resizeTimerId);
    }
    this.resizeTimerId = window.setTimeout(() => {
      this.resizeTimerId = null;
      this.syncViewport(false);
    }, 64);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'F3') {
      e.preventDefault();
      this.onActionTrigger('toggleDebug');
      return;
    }

    if (e.code === 'Escape') {
      if (this.phase === 'playing' || this.phase === 'map' || this.phase === 'paused') {
        this.onActionTrigger('pause');
      }
      return;
    }

    if (e.code === this.settings.keyBindings.map && this.phase === 'playing') {
      this.onActionTrigger('map');
      return;
    }

    if (this.phase !== 'playing') return;

    if (!this.heldKeys.has(e.code)) {
      this.justPressedQueue.add(e.code);
    }
    this.heldKeys.add(e.code);
    this.audio.unlock();
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.heldKeys.clear();
    this.isDraggingCam = false;
    this.camPointerId = null;
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.touchStickMag = 0;
    this.touchRun = false;
    this.touchDrive = false;
    this.touchReverse = false;
    this.touchBrake = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    if (this.camPointerId !== null) return;
    this.isDraggingCam = true;
    this.camPointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic PointerEvents without capture support
    }
    this.audio.unlock();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingCam || e.pointerId !== this.camPointerId || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = THREE.MathUtils.clamp(this.settings.cameraSensitivity, 0.4, 2.2);
    this.camYaw -= dx * 0.0055 * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004 * sens, 0.08, 0.95);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.camPointerId) {
      this.isDraggingCam = false;
      this.camPointerId = null;
    }
  };

  public setPhase(phase: GamePhase): void {
    const prev = this.phase;
    this.phase = phase;
    if (phase === 'title') {
      this.playerHuman.group.visible = true;
      this.playerHuman.group.position.copy(this.titlePreviewPos);
      this.playerHuman.group.rotation.y = 0.25;
      if (this.garagePreviewMesh) {
        this.garagePreviewMesh.group.visible = this.titleShowcaseMode === 'garage';
      }
      this.updateSectorStreaming(true, this.titlePreviewPos.x, this.titlePreviewPos.z);
    } else if (prev === 'title') {
      if (this.garagePreviewMesh) {
        this.garagePreviewMesh.group.visible = false;
      }
      this.playerHuman.group.visible = this.activeVehicle === null;
      this.playerHuman.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerHuman.group.rotation.y = this.playerYaw;
      this.updateSectorStreaming(true);
    }

    if (phase !== 'playing') {
      this.heldKeys.clear();
      this.isDraggingCam = false;
      this.camPointerId = null;
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      this.touchStickMag = 0;
      this.touchRun = false;
      this.touchDrive = false;
      this.touchReverse = false;
      this.touchBrake = false;
    }
  }

  public applySettings(next: GameSettings): void {
    this.settings = next;
    this.audio.setChannels(next.masterVolume, next.musicVolume, next.sfxVolume, next.muted);
    this.rebuildPlayerHeroIfChanged(next.character);
    this.previewGarageVehicle(next.profile.preferredVehicle, next.profile.preferredVehicleColor);

    const preset = next.graphics;
    if (this.isSoftwareGl) {
      this.targetBaseDpr = 1;
      this.syncViewport(true);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else {
      let targetPR = 1.5;
      let shadowsOn = true;
      let targetShadowRes = 2048;
      let shadowHalf = 90;

      if (preset === 'low') {
        targetPR = 1.0;
        shadowsOn = false;
        targetShadowRes = 1024;
        shadowHalf = 55;
      } else if (preset === 'medium') {
        targetPR = 1.25;
        shadowsOn = true;
        targetShadowRes = 1024;
        shadowHalf = 68;
      } else if (preset === 'high') {
        targetPR = 1.75;
        shadowsOn = true;
        targetShadowRes = 2048;
        shadowHalf = 92;
      } else {
        targetPR = next.customGraphics.pixelRatioScale;
        shadowsOn = next.customGraphics.shadowsEnabled;
        targetShadowRes = next.customGraphics.shadowDistance > 85 ? 2048 : 1024;
        shadowHalf = next.customGraphics.shadowDistance;
      }

      this.targetBaseDpr = targetPR;
      this.syncViewport(true);
      this.renderer.shadowMap.enabled = shadowsOn;
      this.sunLight.castShadow = shadowsOn;
      this.lastShadowHalfSize = shadowHalf;

      this.sunLight.shadow.camera.left = -shadowHalf;
      this.sunLight.shadow.camera.right = shadowHalf;
      this.sunLight.shadow.camera.top = shadowHalf;
      this.sunLight.shadow.camera.bottom = -shadowHalf;
      this.sunLight.shadow.camera.far = shadowHalf * 2.8 + 40;
      this.sunLight.shadow.camera.updateProjectionMatrix();

      if (this.sunLight.shadow.mapSize.x !== targetShadowRes) {
        this.sunLight.shadow.mapSize.set(targetShadowRes, targetShadowRes);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }

      const instShadows = shadowsOn && preset !== 'medium';
      this.world.instancedShadowCasters.forEach((im) => {
        im.castShadow = instShadows;
      });
      this.planarReflection.setResolution(preset === 'medium' ? 384 : 512);
    }

    const fogDensity =
      next.weather === 'rain'
        ? 0.0034
        : next.season === 'winter'
          ? 0.0028
          : preset === 'low'
            ? 0.0024
            : 0.0014;
    this.baseFogDensity = fogDensity;
    this.world.debugGroup.visible = next.showDebugOverlay;
    (this.scene.fog as THREE.FogExp2).density = fogDensity;
    this.updateSectorStreaming(true);
  }

  public setTimeOfDay(hours: number): void {
    this.timeOfDayHours = ((hours % 24) + 24) % 24;
  }

  public setCustomWaypoint(x: number, z: number, label: string): void {
    this.customWaypoint = { x, z, label };
    this.world.waypointBeam.position.set(x, 16, z);
    this.world.waypointBeam.visible = true;
    this.audio.playUiClick();
  }

  public clearCustomWaypoint(): void {
    this.customWaypoint = null;
    this.world.waypointBeam.visible = false;
  }

  public triggerTouchAction(action: 'jump' | 'interact' | 'horn' | 'headlights' | 'camera'): void {
    this.audio.unlock();
    const kb = this.settings.keyBindings;
    if (action === 'jump') this.justPressedQueue.add(kb.jump);
    if (action === 'interact') this.justPressedQueue.add(kb.interact);
    if (action === 'horn') this.justPressedQueue.add(kb.horn);
    if (action === 'headlights') this.justPressedQueue.add(kb.headlights);
    if (action === 'camera') this.justPressedQueue.add(kb.camera);
  }

  public setTouchJoystick(x: number, y: number): void {
    const mag = Math.min(1, Math.hypot(x, y));
    this.touchStickMag = mag;
    const sens = THREE.MathUtils.clamp(this.settings.joystickSensitivity, 0.5, 1.8);
    this.touchMove.x = THREE.MathUtils.clamp(x * sens, -1, 1);
    this.touchMove.y = THREE.MathUtils.clamp(y * sens, -1, 1);
  }

  public setTouchRun(run: boolean): void {
    this.touchRun = run;
  }

  public setTouchDrive(drive: boolean): void {
    this.touchDrive = drive;
  }

  public setTouchReverse(rev: boolean): void {
    this.touchReverse = rev;
  }

  public setTouchBrake(brake: boolean): void {
    this.touchBrake = brake;
  }

  public boardOrLocateNearestVehicle(): void {
    this.audio.unlock();
    if (this.activeVehicle) {
      this.justPressedQueue.add(this.settings.keyBindings.interact);
      return;
    }
    let nearest: VehicleEntity | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        nearest = v;
      }
    }
    if (!nearest) return;
    if (bestDist < 4.5) {
      this.justPressedQueue.add(this.settings.keyBindings.interact);
    } else {
      this.setCustomWaypoint(nearest.x, nearest.z, `${nearest.label} (${Math.round(bestDist)}m)`);
      this.dialogueBanner = {
        speaker: 'Vehicle Locator',
        text: `Nearest ${nearest.label} pinned on GPS (${Math.round(bestDist)}m away).`,
        ttl: 3.2,
      };
    }
  }

  public resetNewGame(): void {
    if (this.activeVehicle) {
      this.activeVehicle = null;
    }
    // Restore all fleet vehicles cleanly to their initial Pourashava parking coordinates
    INITIAL_PLAYER_VEHICLES.forEach((vDef, idx) => {
      const veh = this.vehicles[idx];
      if (!veh) return;
      const spec = VEHICLE_SPECS[vDef.kind];
      if (veh.kind !== vDef.kind) {
        this.scene.remove(veh.visual.group);
        this.disposeObject3D(veh.visual.group);
        veh.visual = createVehicleModel(vDef.kind, vDef.color, this.mats);
        this.scene.add(veh.visual.group);
      }
      veh.kind = vDef.kind;
      veh.label = vDef.label;
      veh.maxSpeed = spec.maxSpeed;
      veh.accel = spec.accel;
      veh.turnRate = spec.turnRate;
      veh.x = vDef.x;
      veh.z = vDef.z;
      veh.yaw = vDef.yaw;
      veh.speed = 0;
      veh.headlightsOn = false;
      veh.lastHeadlightsOn = false;
      veh.braking = false;
      veh.lastBraking = false;
      veh.susp = createVehicleSuspensionState();
      veh.y = alignVehicleToTerrain(
        veh.visual,
        veh.x,
        veh.z,
        veh.yaw,
        0,
        0,
        getGroundHeightAt,
        veh.susp,
        0,
        false
      );
    });

    this.playerX = PLAYER_SPAWN.x;
    this.playerZ = PLAYER_SPAWN.z;
    this.playerY = getGroundHeightAt(this.playerX, this.playerZ);
    this.playerYaw = PLAYER_SPAWN.yaw;
    this.prevPlayerYaw = PLAYER_SPAWN.yaw;
    this.playerVelY = 0;
    this.playerGrounded = true;
    this.coyoteTimer = 0;
    this.playerSpeed = 0;
    this.camYaw = PLAYER_SPAWN.yaw;
    this.smoothedCamT = 1.0;
    this.timeOfDayHours = 9.5;
    this.cashBDT = 1200;
    this.activeMissionIndex = 0;
    this.completedMissionIds = [];
    this.insideBuilding = null;
    this.clearCustomWaypoint();
    this.playerHuman.group.visible = true;
    this.playerHuman.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.applyPreferredVehicleSpawn(
      this.settings.profile.preferredVehicle,
      this.settings.profile.preferredVehicleColor
    );
    this.dialogueBanner = {
      speaker: 'Baper Shohor Guide',
      text: 'Welcome to Habiganj! Open Challenges anytime, talk to hilarious locals [E], or hop into a ride!',
      ttl: 6.5,
    };
  }

  public startChallenge(challengeId: string): { ok: boolean; reason?: string } {
    const def = getChallengeById(challengeId);
    if (!def) return { ok: false, reason: 'Challenge not found.' };
    if (!isChallengeUnlocked(def, this.challengeProgress.completedIds.length)) {
      return {
        ok: false,
        reason: `Complete ${def.unlockMinCompleted} challenge(s) first to unlock.`,
      };
    }

    this.lastChallengeResult = null;
    this.pendingMiniGame = null;
    this.clearCustomWaypoint();

    // Reset player vehicle state cleanly
    if (this.activeVehicle) {
      this.activeVehicle.speed = 0;
      this.activeVehicle = null;
    }

    const startY = getGroundHeightAt(def.startX, def.startZ);
    this.playerX = def.startX;
    this.playerZ = def.startZ;
    this.playerY = startY;
    this.playerYaw = def.startYaw ?? Math.PI;
    this.prevPlayerYaw = this.playerYaw;
    this.camYaw = this.playerYaw;
    this.playerSpeed = 0;
    this.playerVelY = 0;
    this.playerGrounded = true;
    this.smoothedCamT = 1.0;

    // Position matching vehicle cleanly for vehicle-specific challenges
    const reqVeh = def.requiredVehicle;
    if (reqVeh && reqVeh !== 'foot' && reqVeh !== 'any') {
      const targetVeh =
        this.vehicles.find((v) => v.kind === reqVeh) ?? this.vehicles[0];
      if (targetVeh) {
        targetVeh.x = def.startX;
        targetVeh.z = def.startZ;
        targetVeh.yaw = this.playerYaw;
        targetVeh.speed = 0;
        targetVeh.braking = false;
        targetVeh.susp = createVehicleSuspensionState();
        targetVeh.y = alignVehicleToTerrain(
          targetVeh.visual,
          targetVeh.x,
          targetVeh.z,
          targetVeh.yaw,
          0,
          0,
          getGroundHeightAt,
          targetVeh.susp,
          0,
          false
        );
        this.activeVehicle = targetVeh;
        this.playerHuman.group.visible = false;
      }
    } else {
      this.playerHuman.group.visible = true;
      this.playerHuman.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerHuman.group.rotation.y = this.playerYaw;
    }

    this.activeChallenge = {
      def,
      stepIndex: 0,
      collected: def.waypoints.map(() => false),
      elapsedSec: 0,
      penaltyHits: 0,
      parkingHoldSec: 0,
      parkingAligned: false,
      isReplay: this.challengeProgress.completedIds.includes(def.id),
    };
    this.challengeVisuals.setupForChallenge(def);

    this.dialogueBanner = {
      speaker: def.title,
      text: `${def.shortObjective}. ${def.funHint}`,
      ttl: 6.0,
    };

    // Launch instant mini-game if already at trigger (e.g., Memory Challenge)
    if (def.mechanic === 'minigame' && def.miniGameType) {
      const wp = def.waypoints[0];
      if (!wp || Math.hypot(wp.x - this.playerX, wp.z - this.playerZ) <= (wp.radius ?? 10)) {
        this.pendingMiniGame = def.miniGameType;
      }
    }

    this.updateSectorStreaming(true);
    this.audio.playUiClick();
    this.pushChallengeStateNow();
    return { ok: true };
  }

  public abandonChallenge(): void {
    if (!this.activeChallenge) return;
    this.activeChallenge = null;
    this.pendingMiniGame = null;
    this.challengeVisuals.clearAll();
    this.dialogueBanner = {
      speaker: 'Challenge Ended',
      text: 'No worries! Open the Challenge Hub anytime to try again.',
      ttl: 3.5,
    };
    this.pushChallengeStateNow();
  }

  public clearChallengeResult(): void {
    this.lastChallengeResult = null;
    this.pushChallengeStateNow();
  }

  public triggerChallengePhotoSnap(): boolean {
    const ch = this.activeChallenge;
    if (!ch || ch.def.mechanic !== 'photo') return false;
    const wp = ch.def.waypoints[ch.stepIndex];
    if (!wp) return false;
    const dist = Math.hypot(wp.x - this.playerX, wp.z - this.playerZ);
    if (dist > (wp.radius ?? 11) + 4) return false;

    this.audio.playMissionComplete();
    this.dialogueBanner = {
      speaker: `Photo Captured: ${wp.label}`,
      text: wp.cue ?? 'Crisp shot! Framing worthy of a Habiganj postcard.',
      ttl: 4.0,
    };
    ch.stepIndex += 1;
    if (ch.stepIndex >= ch.def.waypoints.length) {
      this.finishActiveChallenge(true, 'All landmark photos snapped! You are a certified town photographer.');
    } else {
      this.pushChallengeStateNow();
    }
    return true;
  }

  public launchActiveMiniGame(): void {
    const ch = this.activeChallenge;
    if (!ch || ch.def.mechanic !== 'minigame' || !ch.def.miniGameType) return;
    this.pendingMiniGame = ch.def.miniGameType;
    this.pushChallengeStateNow();
  }

  public completeActiveMiniGame(success: boolean, note?: string): void {
    this.pendingMiniGame = null;
    if (!this.activeChallenge) {
      this.pushChallengeStateNow();
      return;
    }
    if (success) {
      this.finishActiveChallenge(true, note ?? 'Challenge nailed with pure Baper Shohor style!');
    } else {
      this.finishActiveChallenge(false, note ?? 'So close! Give it another shot whenever you are ready.');
    }
  }

  private finishActiveChallenge(success: boolean, message: string): void {
    const ch = this.activeChallenge;
    if (!ch) return;
    const def = ch.def;
    const elapsedSec = Math.max(0.1, Number(ch.elapsedSec.toFixed(1)));
    this.activeChallenge = null;
    this.pendingMiniGame = null;
    this.challengeVisuals.clearAll();

    if (!success) {
      this.lastChallengeResult = {
        challengeId: def.id,
        title: def.title,
        success: false,
        elapsedSec,
        coinsAwarded: 0,
        xpAwarded: 0,
        dailyBonusCoins: 0,
        weeklyBonusCoins: 0,
        unlockedItems: [],
        isFirstClear: false,
        message,
      };
      this.dialogueBanner = {
        speaker: `Failed: ${def.title}`,
        text: message,
        ttl: 5.5,
      };
      this.pushChallengeStateNow();
      return;
    }

    const isFirstClear = !this.challengeProgress.completedIds.includes(def.id);
    const unlockedItems: string[] = [];
    let coinsAwarded = 0;
    let xpAwarded = 0;
    let dailyBonusCoins = 0;
    let weeklyBonusCoins = 0;

    // Strict one-time first-clear reward protection
    if (isFirstClear) {
      this.challengeProgress.completedIds.push(def.id);
      coinsAwarded += def.reward.coinsBDT;
      xpAwarded += def.reward.xp;

      if (def.reward.badgeId && !this.challengeProgress.unlockedBadges.includes(def.reward.badgeId)) {
        this.challengeProgress.unlockedBadges.push(def.reward.badgeId);
        const badgeTitle =
          ACHIEVEMENT_BADGES.find((b) => b.id === def.reward.badgeId)?.title ?? def.reward.badgeId;
        unlockedItems.push(`Badge: ${badgeTitle}`);
      }
      if (def.reward.outfitId && !this.challengeProgress.unlockedOutfits.includes(def.reward.outfitId)) {
        this.challengeProgress.unlockedOutfits.push(def.reward.outfitId);
        unlockedItems.push(
          `Outfit: ${def.reward.outfitId === 'shohor_boss' ? 'Shohor Boss Kurta' : 'Ustad Orange Vest'}`
        );
      }
      if (
        def.reward.accessoryId &&
        !this.challengeProgress.unlockedAccessories.includes(def.reward.accessoryId)
      ) {
        this.challengeProgress.unlockedAccessories.push(def.reward.accessoryId);
        unlockedItems.push(`Accessory: ${def.reward.accessoryId.replace('_', ' ')}`);
      }
      if (
        def.reward.vehiclePaintHex &&
        !this.challengeProgress.unlockedVehiclePaints.includes(def.reward.vehiclePaintHex)
      ) {
        this.challengeProgress.unlockedVehiclePaints.push(def.reward.vehiclePaintHex);
        unlockedItems.push(`Paint: ${def.reward.vehiclePaintLabel ?? def.reward.vehiclePaintHex}`);
      }
    }

    // One-time Daily / Weekly bonus checks
    const todayKey = getTodayKey();
    if (
      getDailyChallenge().id === def.id &&
      this.challengeProgress.claimedDailyKey !== todayKey
    ) {
      this.challengeProgress.claimedDailyKey = todayKey;
      dailyBonusCoins = DAILY_BONUS_COINS;
      xpAwarded += DAILY_BONUS_XP;
    }

    const weekKey = getWeekKey();
    if (
      getWeeklyChallenge().id === def.id &&
      this.challengeProgress.claimedWeeklyKey !== weekKey
    ) {
      this.challengeProgress.claimedWeeklyKey = weekKey;
      weeklyBonusCoins = WEEKLY_BONUS_COINS;
      xpAwarded += WEEKLY_BONUS_XP;
    }

    // Update best time
    const prevBest = this.challengeProgress.bestTimes[def.id];
    if (prevBest === undefined || elapsedSec < prevBest) {
      this.challengeProgress.bestTimes[def.id] = elapsedSec;
    }

    this.cashBDT += coinsAwarded + dailyBonusCoins + weeklyBonusCoins;
    this.challengeProgress.xp += xpAwarded;
    this.audio.playMissionComplete();

    this.lastChallengeResult = {
      challengeId: def.id,
      title: def.title,
      success: true,
      elapsedSec,
      coinsAwarded,
      xpAwarded,
      dailyBonusCoins,
      weeklyBonusCoins,
      unlockedItems,
      isFirstClear,
      message,
    };

    // Auto-save immediately so challenge earnings & unlocks are never lost
    saveGameProgress(this.getSaveData());

    this.dialogueBanner = {
      speaker: `Completed: ${def.title}`,
      text: isFirstClear
        ? `${message} (+৳${coinsAwarded + dailyBonusCoins + weeklyBonusCoins}, +${xpAwarded} XP)`
        : `Replay finished in ${elapsedSec}s! First-time reward already claimed.`,
      ttl: 6.5,
    };
    this.pushChallengeStateNow();
  }

  private pushChallengeStateNow(): void {
    const geo = worldToGeo(this.playerX, this.playerZ);
    const ward = getWardAt(this.playerX, this.playerZ);
    const activeMission = MISSIONS[this.activeMissionIndex] ?? null;
    const missionDist = activeMission
      ? Math.hypot(activeMission.targetX - this.playerX, activeMission.targetZ - this.playerZ)
      : 0;
    const ch = this.activeChallenge;
    let activeChallengeHud: ActiveChallengeHudState | null = null;
    if (ch) {
      const def = ch.def;
      const wp = def.waypoints[ch.stepIndex] ?? def.waypoints[0];
      const tx = wp?.x ?? this.playerX;
      const tz = wp?.z ?? this.playerZ;
      const dist = Math.hypot(tx - this.playerX, tz - this.playerZ);
      activeChallengeHud = {
        challengeId: def.id,
        title: def.title,
        category: def.category,
        difficulty: def.difficulty,
        mechanic: def.mechanic,
        objectiveText: def.shortObjective,
        stepIndex: Math.min(ch.stepIndex + 1, Math.max(1, def.waypoints.length)),
        totalSteps: Math.max(1, def.waypoints.length),
        timeRemainingSec:
          def.timeLimitSec > 0 ? Math.max(0, def.timeLimitSec - ch.elapsedSec) : null,
        elapsedSec: ch.elapsedSec,
        distanceM: Math.round(dist),
        targetX: tx,
        targetZ: tz,
        penaltyHits: ch.penaltyHits,
        canSnapPhoto: def.mechanic === 'photo' && wp ? dist <= (wp.radius ?? 11) + 4 : false,
        canLaunchMiniGame: def.mechanic === 'minigame' && wp ? dist <= (wp.radius ?? 10) + 4 : false,
        miniGameType: def.miniGameType ?? null,
        parkingAligned: ch.parkingAligned,
        isReplay: ch.isReplay,
      };
    }

    this.hudTimer = 0;
    this.onHudUpdate({
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      lat: geo.lat,
      lon: geo.lon,
      speedKmh: Math.round(Math.abs(this.playerSpeed) * 3.6),
      inVehicle: this.activeVehicle !== null,
      vehicleKind: this.activeVehicle?.kind ?? null,
      vehicleLabel: this.activeVehicle?.label ?? 'On Foot',
      headlightsOn: this.activeVehicle?.headlightsOn ?? false,
      reversing: this.activeVehicle !== null && this.activeVehicle.speed < -0.5,
      braking: this.activeVehicle?.braking ?? false,
      maxSpeedKmh: this.activeVehicle ? Math.round(this.activeVehicle.maxSpeed * 3.6) : 36,
      district: ward.areaName,
      wardNumber: ward.id,
      timeOfDayHours: this.timeOfDayHours,
      weather: this.settings.weather,
      season: this.settings.season,
      cashBDT: this.cashBDT,
      activeMission,
      completedMissionIds: this.completedMissionIds,
      missionDistanceM: Math.round(missionDist),
      interactPrompt: null,
      dialogueBanner: this.dialogueBanner
        ? { speaker: this.dialogueBanner.speaker, text: this.dialogueBanner.text }
        : null,
      fps: this.currentFps,
      activeSectors: this.activeSectorCount,
      totalSectors: GRID_DIM * GRID_DIM,
      drawCalls: this.renderer.info.render.calls,
      waypoint: this.customWaypoint,
      insideBuilding: this.insideBuilding,
      activeChallenge: activeChallengeHud,
      challengeProgress: mergeChallengeProgress(this.challengeProgress),
      lastChallengeResult: this.lastChallengeResult,
      pendingMiniGame: this.pendingMiniGame,
    });
  }

  public loadFromSave(save: SaveGameData): void {
    if (this.activeVehicle) {
      this.activeVehicle = null;
    }
    this.activeChallenge = null;
    this.pendingMiniGame = null;
    this.lastChallengeResult = null;
    this.challengeVisuals.clearAll();

    const invalidSpawn =
      isWaterAt(save.playerX, save.playerZ) || this.collidesBuilding(save.playerX, save.playerZ, 0.45);
    this.playerX = invalidSpawn ? PLAYER_SPAWN.x : save.playerX;
    this.playerZ = invalidSpawn ? PLAYER_SPAWN.z : save.playerZ;
    this.playerY = getGroundHeightAt(this.playerX, this.playerZ);
    this.playerYaw = invalidSpawn ? PLAYER_SPAWN.yaw : save.playerYaw;
    this.prevPlayerYaw = this.playerYaw;
    this.playerVelY = 0;
    this.playerGrounded = true;
    this.coyoteTimer = 0;
    this.playerSpeed = 0;
    this.camYaw = this.playerYaw;
    this.smoothedCamT = 1.0;
    this.timeOfDayHours = save.timeOfDayHours;
    this.cashBDT = save.cashBDT;
    this.completedMissionIds = [...save.completedMissionIds];
    this.activeMissionIndex = save.activeMissionIndex;
    this.challengeProgress = mergeChallengeProgress(save.challengeProgress);
    this.insideBuilding = null;
    this.playerHuman.group.visible = true;
    this.playerHuman.group.position.set(this.playerX, this.playerY, this.playerZ);
    if (save.weather || save.season) {
      this.applySettings({
        ...this.settings,
        weather: save.weather ?? this.settings.weather,
        season: save.season ?? this.settings.season,
      });
    }
  }

  public getSaveData(): SaveGameData {
    return {
      version: 3,
      savedAt: new Date().toISOString(),
      playerX: Number(this.playerX.toFixed(2)),
      playerZ: Number(this.playerZ.toFixed(2)),
      playerYaw: Number(this.playerYaw.toFixed(3)),
      timeOfDayHours: Number(this.timeOfDayHours.toFixed(2)),
      cashBDT: this.cashBDT,
      completedMissionIds: [...this.completedMissionIds],
      activeMissionIndex: this.activeMissionIndex,
      weather: this.settings.weather,
      season: this.settings.season,
      challengeProgress: mergeChallengeProgress(this.challengeProgress),
    };
  }

  private updateSectorStreaming(force = false, refX = this.playerX, refZ = this.playerZ): void {
    const { sx, sz } = getSectorCoords(refX, refZ);
    if (!force && sx === this.lastSectorCheckX && sz === this.lastSectorCheckZ) return;
    this.lastSectorCheckX = sx;
    this.lastSectorCheckZ = sz;

    const radius =
      this.settings.graphics === 'low'
        ? 1
        : this.settings.graphics === 'medium'
          ? 2
          : this.settings.graphics === 'custom'
            ? this.settings.customGraphics.sectorRadius
            : 3;

    let activeCount = 0;
    for (let x = 0; x < GRID_DIM; x++) {
      for (let z = 0; z < GRID_DIM; z++) {
        const visible = Math.max(Math.abs(x - sx), Math.abs(z - sz)) <= radius;
        this.world.sectors[x][z].visible = visible;
        if (visible) activeCount++;
      }
    }
    this.activeSectorCount = activeCount;
  }

  private collidesBuilding(nx: number, nz: number, radius: number): boolean {
    for (let i = 0; i < this.importedColliders.length; i++) {
      const ic = this.importedColliders[i];
      if (Math.abs(nx - ic.x) < ic.halfW + radius && Math.abs(nz - ic.z) < ic.halfD + radius) {
        return true;
      }
    }
    const { sx, sz } = getSectorCoords(nx, nz);
    const sectorList = this.world.sectorColliders[sx]?.[sz];
    if (!sectorList) return false;
    for (let i = 0; i < sectorList.length; i++) {
      const c = sectorList[i];
      if (Math.abs(nx - c.x) >= c.halfW + radius || Math.abs(nz - c.z) >= c.halfD + radius) {
        continue;
      }
      if (c.isObb) {
        const dx = nx - c.x;
        const dz = nz - c.z;
        const cos = Math.cos(c.rotY);
        const sin = Math.sin(c.rotY);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        if (
          Math.abs(lx) < (c.localHalfW ?? c.halfW) + radius &&
          Math.abs(lz) < (c.localHalfD ?? c.halfD) + radius
        ) {
          return true;
        }
      } else {
        return true;
      }
    }
    return false;
  }

  private collidesCamera(nx: number, ny: number, nz: number, radius: number): boolean {
    for (let i = 0; i < this.importedColliders.length; i++) {
      const ic = this.importedColliders[i];
      if (Math.abs(nx - ic.x) < ic.halfW + radius && Math.abs(nz - ic.z) < ic.halfD + radius) {
        const baseY = getGroundHeightAt(ic.x, ic.z);
        if (ic.maxY === undefined || ny <= baseY + ic.maxY + 0.35) {
          return true;
        }
      }
    }
    const { sx, sz } = getSectorCoords(nx, nz);
    const sectorList = this.world.sectorColliders[sx]?.[sz];
    if (!sectorList) return false;
    for (let i = 0; i < sectorList.length; i++) {
      const c = sectorList[i];
      if (Math.abs(nx - c.x) >= c.halfW + radius || Math.abs(nz - c.z) >= c.halfD + radius) {
        continue;
      }
      if (c.maxY !== undefined) {
        const baseY = getGroundHeightAt(c.x, c.z);
        if (ny > baseY + c.maxY + 0.35) {
          continue;
        }
      }
      if (c.isObb) {
        const dx = nx - c.x;
        const dz = nz - c.z;
        const cos = Math.cos(c.rotY);
        const sin = Math.sin(c.rotY);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        if (
          Math.abs(lx) < (c.localHalfW ?? c.halfW) + radius &&
          Math.abs(lz) < (c.localHalfD ?? c.halfD) + radius
        ) {
          return true;
        }
      } else {
        return true;
      }
    }
    return false;
  }

  private collidesVehiclePoint(px: number, pz: number, radius: number, ignoreVehicleId?: string): boolean {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (ignoreVehicleId && v.id === ignoreVehicleId) continue;
      const dx = px - v.x;
      const dz = pz - v.z;
      const cos = Math.cos(v.yaw);
      const sin = Math.sin(v.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (
        Math.abs(lx) < v.visual.width * 0.5 + radius &&
        Math.abs(lz) < v.visual.length * 0.5 + radius
      ) {
        return true;
      }
    }
    for (let i = 0; i < this.traffic.length; i++) {
      const t = this.traffic[i];
      if (!t.visual.group.visible) continue;
      if (Math.hypot(px - t.x, pz - t.z) < t.visual.width * 0.52 + radius) {
        return true;
      }
    }
    return false;
  }

  private collidesVehicleHull(v: VehicleEntity, nx: number, nz: number, nyaw: number): boolean {
    const vRad = v.visual.width * 0.48;
    const halfSpan = Math.max(0.15, v.visual.length * 0.5 - vRad);
    const fx = Math.sin(nyaw) * halfSpan;
    const fz = Math.cos(nyaw) * halfSpan;
    const samples: [number, number][] =
      halfSpan > 0.25
        ? [
            [nx, nz],
            [nx + fx, nz + fz],
            [nx - fx, nz - fz],
          ]
        : [[nx, nz]];
    for (let i = 0; i < samples.length; i++) {
      const [sx, sz] = samples[i];
      if (
        this.collidesBuilding(sx, sz, vRad) ||
        isWaterAt(sx, sz) ||
        this.collidesVehiclePoint(sx, sz, vRad, v.id)
      ) {
        return true;
      }
    }
    return false;
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed || this.contextLost) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);

    this.fpsSamples++;
    this.fpsAccum += Math.max(0.001, rawDt);
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsAccum);
      this.fpsSamples = 0;
      this.fpsAccum = 0;

      // Adaptive shadow trimming on slow hardware devices if frame rate drops persistently
      if (!this.isSoftwareGl && this.phase === 'playing') {
        if (this.currentFps < 26) {
          this.lowFpsStreak++;
          if (this.lowFpsStreak >= 4) {
            this.world.instancedShadowCasters.forEach((im) => {
              im.castShadow = false;
            });
          }
        } else {
          this.lowFpsStreak = 0;
        }
      }
    }

    this.mats.waterUniforms.uTime.value += dt;
    this.textures.riverNormal.offset.x = (this.textures.riverNormal.offset.x + dt * 0.045) % 1;
    this.textures.riverNormal.offset.y = (this.textures.riverNormal.offset.y + dt * 0.012) % 1;

    // Only animate boats if river is within active camera distance
    const refX = this.phase === 'title' ? this.titlePreviewPos.x : this.playerX;
    const refZ = this.phase === 'title' ? this.titlePreviewPos.z : this.playerZ;
    for (let i = 0; i < this.world.boats.length; i++) {
      const b = this.world.boats[i];
      if (Math.hypot(b.baseX - refX, b.mesh.position.z - refZ) < 620) {
        b.mesh.position.y = -0.18 + Math.sin(this.clock.elapsedTime * 1.4 + b.phase) * 0.07;
        b.mesh.rotation.z = Math.sin(this.clock.elapsedTime * 1.1 + b.phase) * 0.03;
      }
    }

    this.updateEnvironment(dt);
    this.shopInteriorPool.update(refX, refZ);

    if (this.phase === 'title') {
      this.updateTitleShowcase(dt);
      this.updateTrafficAndSignals(dt, this.titlePreviewPos.x, this.titlePreviewPos.z);
    } else if (this.phase === 'playing') {
      this.updateSimulation(dt);
    }

    // Planar reflection pass for Khowai River (mobile-safe UnsignedByteType, skipped far away / low / software GL)
    const riverDist = Math.abs(this.camera.position.z - khowaiRiverCenterZ(this.camera.position.x));
    const planarEnabled = !this.isSoftwareGl && this.settings.graphics !== 'low';
    this.planarReflection.renderReflection(
      this.renderer,
      this.scene,
      this.camera,
      this.world.waterMeshes,
      {
        enabled: planarEnabled,
        maxDistToWater: this.settings.graphics === 'medium' ? 320 : 460,
        nearestRiverDist: riverDist,
      }
    );
    this.mats.waterUniforms.uPlanarMap.value = this.planarReflection.uniforms.uPlanarMap.value;
    this.mats.waterUniforms.uPlanarMatrix.value.copy(this.planarReflection.uniforms.uPlanarMatrix.value);
    this.mats.waterUniforms.uPlanarEnabled.value = this.planarReflection.uniforms.uPlanarEnabled.value;

    this.colorGrading.render();
    this.scheduleNextFrame();
  }

  private updateTitleShowcase(dt: number): void {
    const t = this.clock.elapsedTime;
    const px = this.titlePreviewPos.x;
    const py = this.titlePreviewPos.y;
    const pz = this.titlePreviewPos.z;

    this.playerHuman.group.visible = true;
    this.playerHuman.group.position.set(px, py, pz);

    if (this.titleShowcaseMode === 'garage' && this.garagePreviewMesh) {
      // Gently turn hero toward garage showcase vehicle, frame both hero & vehicle nicely
      this.playerHuman.group.rotation.y = 0.65;
      updateCharacterAnimation(this.playerHuman, dt, {
        speed: 0,
        maxRunSpeed: 9.6,
        grounded: true,
        velY: 0,
        turnDelta: 0,
        isRunning: false,
        isSeated: false,
        isShowcase: true,
      });

      const gx = this.garagePreviewMesh.group.position.x;
      const gy = this.garagePreviewMesh.group.position.y;
      const gz = this.garagePreviewMesh.group.position.z;
      const orbit = Math.sin(t * 0.35) * 0.25;
      _camDesired.set(gx - 2.4 + Math.sin(orbit) * 3.8, gy + 2.0, gz + 5.6);
      _lookTarget.set(gx - 0.7, gy + 1.05, gz);
    } else {
      // Hero Centerpiece Showcase: subtle cinematic breathing & gentle camera breathe
      this.playerHuman.group.rotation.y = 0.28 + Math.sin(t * 0.4) * 0.08;
      updateCharacterAnimation(this.playerHuman, dt, {
        speed: 0,
        maxRunSpeed: 9.6,
        grounded: true,
        velY: 0,
        turnDelta: 0,
        isRunning: false,
        isSeated: false,
        isShowcase: true,
      });

      // Position camera so the 3D hero stands clearly in center-right while left menu floats cleanly
      const swayX = Math.sin(t * 0.28) * 0.32;
      const swayY = Math.cos(t * 0.36) * 0.08;
      _camDesired.set(px + 0.65 + swayX, py + 1.48 + swayY, pz + 3.45);
      _lookTarget.set(px - 0.55, py + 1.15, pz - 4.0);
    }

    const smooth = 1 - Math.exp(-5.0 * dt);
    this.camera.position.lerp(_camDesired, smooth);
    this.camera.lookAt(_lookTarget);

    this.audio.updateLoop(
      dt,
      this.settings.weather,
      false,
      null,
      0,
      false,
      true,
      this.timeOfDayHours,
      this.currentWindGust
    );
  }

  private updateEnvironment(dt: number): void {
    if (this.phase === 'playing') {
      this.timeOfDayHours = (this.timeOfDayHours + (dt / 60) * this.settings.timeScale) % 24;
    }

    const h = this.phase === 'title' ? 17.25 : this.timeOfDayHours;
    const sunAngle = ((h - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle) * 155;
    const sunY = Math.max(-30, sunElev * 145);

    const mapRes = Math.max(1024, this.sunLight.shadow.mapSize.x || 2048);
    const texelSize = (this.lastShadowHalfSize * 2) / mapRes;
    const focusX = this.phase === 'title' ? this.titlePreviewPos.x : this.playerX;
    const focusZ = this.phase === 'title' ? this.titlePreviewPos.z : this.playerZ;
    const snapX = Math.round(focusX / texelSize) * texelSize;
    const snapZ = Math.round(focusZ / texelSize) * texelSize;

    this.sunLight.target.position.set(snapX, 0, snapZ);
    this.sunLight.position.set(snapX + sunX, Math.max(24, sunY), snapZ + 70);
    this.sunLight.target.updateMatrixWorld();

    const isNight = h < 5.5 || h > 18.6;
    const isGolden = (h >= 5.5 && h < 7.5) || (h >= 16.5 && h <= 18.6);
    const isRain = this.settings.weather === 'rain';
    const isCloudy = this.settings.weather === 'cloudy';

    if (isNight) {
      _skyColor.copy(_horizonNight);
      this.sunLight.intensity = 0.28;
      this.sunLight.color.setHex(0x64748b);
      this.hemiLight.intensity = 0.3;
      this.hemiLight.color.setHex(0x1e293b);
      this.rimLight.intensity = 0.22;
    } else if (isRain) {
      _skyColor.copy(_horizonRain);
      this.sunLight.intensity = 0.68;
      this.sunLight.color.setHex(0xcbd5e1);
      this.hemiLight.intensity = 0.55;
      this.hemiLight.color.setHex(0x94a3b8);
      this.rimLight.intensity = 0.25;
    } else if (isGolden) {
      _skyColor.copy(_horizonSunset);
      this.sunLight.intensity = 1.5;
      this.sunLight.color.setHex(0xffc078);
      this.hemiLight.intensity = 0.68;
      this.hemiLight.color.setHex(0xfed7aa);
      this.rimLight.intensity = 0.58;
    } else {
      _skyColor.copy(_horizonDay);
      if (isCloudy) _skyColor.lerp(_horizonRain, 0.45);
      if (this.settings.season === 'winter') _skyColor.lerp(_horizonRain, 0.22);
      this.sunLight.intensity = isCloudy ? 1.05 : 1.8;
      this.sunLight.color.setHex(this.settings.season === 'summer' ? 0xfff1c9 : 0xfff8e7);
      this.hemiLight.intensity = isCloudy ? 0.62 : 0.78;
      this.hemiLight.color.setHex(0x93c5fd);
      this.rimLight.intensity = 0.38;
    }

    const weatherOut = this.weatherSystem.update({
      dt,
      weather: this.settings.weather,
      season: this.settings.season,
      timeOfDayHours: h,
      focusX,
      focusZ,
      graphics: this.settings.graphics,
      isTitle: this.phase === 'title',
    });
    this.currentWindGust = weatherOut.windGust;
    this.surfaceWetness = THREE.MathUtils.damp(
      this.surfaceWetness,
      weatherOut.rainFactor,
      weatherOut.rainFactor > this.surfaceWetness ? 0.65 : 0.22,
      dt
    );
    this.mats.setWetness(this.surfaceWetness);

    if (weatherOut.thunderEvent) {
      this.audio.scheduleThunder(
        weatherOut.thunderEvent.delaySec,
        weatherOut.thunderEvent.intensity
      );
    }

    // Apply subtle summer heat haze tint to daytime sky & horizon
    if (weatherOut.heatIntensity > 0.01 && !isNight && !isRain) {
      _skyColor.lerp(_horizonSummerHeat, weatherOut.heatIntensity * 0.24);
    }

    // Apply lightning storm flash across sky, fog, hemi, and rim lights
    if (weatherOut.lightningFlash > 0.01) {
      const f = weatherOut.lightningFlash;
      _skyColor.lerp(_horizonLightning, Math.min(0.82, f * 0.52));
      this.hemiLight.intensity += f * 1.15;
      this.hemiLight.color.lerp(_horizonLightning, Math.min(0.85, f * 0.65));
      this.sunLight.intensity += f * 0.85;
      this.rimLight.position.set(
        weatherOut.lightningDirX * 110,
        75,
        weatherOut.lightningDirZ * 110
      );
      this.rimLight.color.setHex(0xdbeafe);
      this.rimLight.intensity = 0.4 + f * 1.8;
    } else {
      this.rimLight.position.set(-40, 35, -70);
      this.rimLight.color.setHex(0xfde68a);
    }

    // Soft shadow penumbra radius tuned dynamically per atmospheric lighting regime
    this.sunLight.shadow.radius = isRain ? 6.2 : isCloudy ? 5.0 : isGolden ? 3.8 : 2.4;

    // Update normalized sun direction for HDRI sky, water sparkle, and volumetric sunbeams
    this.sunDirVec
      .subVectors(this.sunLight.position, this.sunLight.target.position)
      .normalize();
    this.mats.waterUniforms.uSunDir.value.copy(this.sunDirVec);
    this.mats.waterUniforms.uSunColor.value.copy(this.sunLight.color);

    this.currentRainFactor = weatherOut.rainFactor;
    this.currentHeatIntensity = weatherOut.heatIntensity;
    this.currentLightningFlash = weatherOut.lightningFlash;

    // Dynamic HDRI Lighting & Procedural Atmospheric Sky Dome
    this.skyHdri.update(this.scene, this.camera.position, {
      timeOfDayHours: h,
      weather: this.settings.weather,
      season: this.settings.season,
      sunDir: this.sunDirVec,
      sunColor: this.sunLight.color,
      horizonColor: _skyColor,
      rainFactor: weatherOut.rainFactor,
      heatIntensity: weatherOut.heatIntensity,
      lightningFlash: weatherOut.lightningFlash,
      dt,
    });

    // Layered Volumetric Floodplain Mist & Crepuscular Sunbeams
    this.volumetricAtmosphere.update(focusX, focusZ, this.camera.position, {
      dt,
      timeOfDayHours: h,
      weather: this.settings.weather,
      season: this.settings.season,
      graphics: this.settings.graphics,
      rainFactor: weatherOut.rainFactor,
      heatIntensity: weatherOut.heatIntensity,
      lightningFlash: weatherOut.lightningFlash,
      sunDir: this.sunDirVec,
      sunColor: this.sunLight.color,
      horizonColor: _skyColor,
    });

    // Expanded Ambient & Vehicle Particle Suite
    this.ambientParticles.update({
      dt,
      focusX,
      focusZ,
      timeOfDayHours: h,
      weather: this.settings.weather,
      season: this.settings.season,
      graphics: this.settings.graphics,
      rainFactor: weatherOut.rainFactor,
      windGust: weatherOut.windGust,
      activeVehicle:
        this.phase === 'playing' && this.activeVehicle
          ? {
              x: this.activeVehicle.x,
              y: this.activeVehicle.y,
              z: this.activeVehicle.z,
              yaw: this.activeVehicle.yaw,
              speed: this.activeVehicle.speed,
              width: this.activeVehicle.visual.width,
            }
          : null,
    });

    // Cinematic ACES Colour Grading tuned to time of day, weather & season
    this.colorGrading.updateGrading({
      dt,
      timeOfDayHours: h,
      weather: this.settings.weather,
      season: this.settings.season,
      rainFactor: weatherOut.rainFactor,
      heatIntensity: weatherOut.heatIntensity,
      lightningFlash: weatherOut.lightningFlash,
      enabled: !this.isSoftwareGl && this.settings.graphics !== 'low',
    });

    (this.scene.background as THREE.Color).copy(_skyColor);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(_skyColor);
    fog.density = Math.max(
      0.0009,
      this.baseFogDensity +
        weatherOut.fogDensityBoost -
        Math.min(0.0008, weatherOut.lightningFlash * 0.00055)
    );

    (this.nightStars.material as THREE.PointsMaterial).opacity =
      isNight && !isRain ? 0.85 : isNight ? 0.14 : 0;

    // Only swap lamp bulb materials when day/night state actually changes
    const lampsLit = isNight || isRain;
    if (lampsLit !== this.lastLampNightState) {
      this.lastLampNightState = lampsLit;
      const lampMat = lampsLit ? this.mats.lampBulbNight : this.mats.lampBulbDay;
      for (let i = 0; i < this.world.lampBulbs.length; i++) {
        this.world.lampBulbs[i].material = lampMat;
      }
    }
  }

  private updateTrafficAndSignals(dt: number, refX = this.playerX, refZ = this.playerZ): void {
    this.signalTimer += dt;
    if (this.signalTimer > 12) {
      this.signalTimer = 0;
      this.signalGreenNS = !this.signalGreenNS;
      this.world.trafficSignals.forEach((sig) => {
        const rm = sig.redBulb.material as THREE.MeshStandardMaterial;
        const gm = sig.greenBulb.material as THREE.MeshStandardMaterial;
        if (this.signalGreenNS) {
          rm.emissiveIntensity = 0;
          gm.color.setHex(0x22c55e);
          gm.emissive.setHex(0x22c55e);
          gm.emissiveIntensity = 1.8;
        } else {
          gm.emissiveIntensity = 0;
          rm.color.setHex(0xef4444);
          rm.emissive.setHex(0xef4444);
          rm.emissiveIntensity = 1.8;
        }
      });
    }

    const isNightOrRain =
      this.timeOfDayHours < 5.8 || this.timeOfDayHours > 18.2 || this.settings.weather === 'rain';
    const trafficCull =
      this.settings.graphics === 'low'
        ? 210
        : this.settings.graphics === 'medium'
          ? 320
          : 440;

    for (let ti = 0; ti < this.traffic.length; ti++) {
      const t = this.traffic[ti];
      const targetNode = NODE_LOOKUP.get(t.targetNodeId);
      if (!targetNode) continue;

      const dx = targetNode.x - t.x;
      const dz = targetNode.z - t.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 2.6) {
        const neighbors = ROAD_ADJACENCY.get(t.targetNodeId) ?? [];
        const forwardChoices = neighbors.filter((id) => id !== t.prevNodeId);
        const pool = forwardChoices.length > 0 ? forwardChoices : neighbors;
        if (pool.length > 0) {
          const nextId = pool[Math.floor(Math.random() * pool.length)];
          t.prevNodeId = t.targetNodeId;
          t.targetNodeId = nextId;
        }
        continue;
      }

      const fwdX = dx / dist;
      const fwdZ = dz / dist;

      const distRef = Math.hypot(t.x - refX, t.z - refZ);
      let signalStop = false;
      if (!this.signalGreenNS) {
        for (let si = 0; si < this.world.trafficSignals.length; si++) {
          const sig = this.world.trafficSignals[si];
          if (Math.hypot(t.x - sig.x, t.z - sig.z) < 12 && Math.abs(dx) < Math.abs(dz)) {
            signalStop = true;
            break;
          }
        }
      }

      let headwayStop = false;
      for (let oi = 0; oi < this.traffic.length; oi++) {
        if (oi === ti) continue;
        const other = this.traffic[oi];
        const ox = other.x - t.x;
        const oz = other.z - t.z;
        const od = Math.hypot(ox, oz);
        if (od < 9.5 && od > 0.1) {
          const dotAhead = (ox * fwdX + oz * fwdZ) / od;
          const sameHeading = Math.cos(other.yaw - t.yaw) > 0.55;
          if (dotAhead > 0.72 && sameHeading) {
            headwayStop = true;
            break;
          }
        }
      }
      if (!headwayStop) {
        for (let vi = 0; vi < this.vehicles.length; vi++) {
          const pv = this.vehicles[vi];
          const ox = pv.x - t.x;
          const oz = pv.z - t.z;
          const od = Math.hypot(ox, oz);
          if (od < 9.5 && od > 0.1) {
            const dotAhead = (ox * fwdX + oz * fwdZ) / od;
            if (dotAhead > 0.72) {
              headwayStop = true;
              break;
            }
          }
        }
      }

      const yieldFactor = (this.phase === 'playing' && distRef < 8.5) || signalStop || headwayStop ? 0 : 1;

      const desiredYaw = Math.atan2(dx, dz);
      const yawDiff = Math.atan2(Math.sin(desiredYaw - t.yaw), Math.cos(desiredYaw - t.yaw));
      t.yaw += yawDiff * Math.min(1, dt * 8);

      const targetSpeed = t.maxSpeed * yieldFactor;
      t.speed = THREE.MathUtils.damp(t.speed, targetSpeed, yieldFactor > 0 ? 3.5 : 8.5, dt);
      t.x += fwdX * t.speed * dt;
      t.z += fwdZ * t.speed * dt;

      const visible = distRef < trafficCull;
      t.visual.group.visible = visible;
      if (!visible) continue;

      const laneOffsetX = Math.cos(t.yaw) * 1.85;
      const laneOffsetZ = -Math.sin(t.yaw) * 1.85;
      alignVehicleToTerrain(
        t.visual,
        t.x + laneOffsetX,
        t.z + laneOffsetZ,
        t.yaw,
        t.speed,
        dt,
        getGroundHeightAt,
        undefined,
        THREE.MathUtils.clamp(-yawDiff * 1.4, -0.7, 0.7),
        yieldFactor === 0
      );

      if (t.lastHeadlights !== isNightOrRain) {
        t.lastHeadlights = isNightOrRain;
        const hlMat = isNightOrRain ? this.mats.headlightOn : this.mats.headlightOff;
        for (let hi = 0; hi < t.visual.headlights.length; hi++) {
          t.visual.headlights[hi].material = hlMat;
        }
      }
      const brakingNow = yieldFactor === 0;
      if (t.lastBraking !== brakingNow) {
        t.lastBraking = brakingNow;
        const blMat = brakingNow ? this.mats.brakelightOn : this.mats.brakelightOff;
        for (let bi = 0; bi < t.visual.brakelights.length; bi++) {
          t.visual.brakelights[bi].material = blMat;
        }
      }
    }

    // Distance-based Sidewalk Pedestrian Simulation (with custom density scaling)
    const npcBaseDist = this.settings.graphics === 'low' ? 110 : 195;
    const npcActiveDist =
      this.settings.graphics === 'custom'
        ? npcBaseDist * this.settings.customGraphics.npcDensity
        : npcBaseDist;

    for (let pi = 0; pi < this.pedestrians.length; pi++) {
      const p = this.pedestrians[pi];
      const dist = Math.hypot(p.x - refX, p.z - refZ);
      if (dist > npcActiveDist) {
        p.human.group.visible = false;
        continue;
      }
      p.human.group.visible = true;

      if (!p.isNamed && p.campusTargetId) {
        const targetWp = CAMPUS_WP_MAP.get(p.campusTargetId);
        if (targetWp) {
          const dx = targetWp.x - p.x;
          const dz = targetWp.z - p.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.85) {
            const choices = targetWp.neighbors.filter((id) => id !== p.campusPrevId);
            const pool = choices.length > 0 ? choices : targetWp.neighbors;
            if (pool.length > 0) {
              p.campusPrevId = targetWp.id;
              p.campusTargetId = pool[Math.floor(Math.random() * pool.length)];
            }
          } else {
            const step = Math.min(d, 1.55 * dt);
            p.x += (dx / d) * step;
            p.z += (dz / d) * step;
            p.yaw = Math.atan2(dx, dz);
          }
          p.human.group.position.set(p.x, getGroundHeightAt(p.x, p.z), p.z);
          p.human.group.rotation.y = p.yaw;
          updateCharacterAnimation(p.human, dt, {
            speed: 1.55,
            maxRunSpeed: 9.6,
            grounded: true,
            velY: 0,
            turnDelta: 0,
            isRunning: false,
            isSeated: false,
          });
        }
      } else if (!p.isNamed) {
        const seg = ROAD_SEGMENTS[p.segIndex];
        const segLen = Math.max(10, Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1));
        p.t += (1.55 / segLen) * dt * p.dir;

        if (p.t >= 0.94 || p.t <= 0.06) {
          const arrivalNodeId = p.t >= 0.94 ? seg.toNode : seg.fromNode;
          const nodeCandidates = SIDEWALK_BY_NODE.get(arrivalNodeId);
          if (nodeCandidates && nodeCandidates.length > 1) {
            let pick = nodeCandidates[Math.floor(Math.random() * nodeCandidates.length)];
            if (pick.idx === p.segIndex) {
              pick = nodeCandidates[(nodeCandidates.indexOf(pick) + 1) % nodeCandidates.length];
            }
            p.segIndex = pick.idx;
            p.t = pick.startAtFrom ? 0.08 : 0.92;
            p.dir = pick.startAtFrom ? 1 : -1;
          } else {
            p.dir = p.dir === 1 ? -1 : 1;
            p.t = THREE.MathUtils.clamp(p.t, 0.06, 0.94);
          }
        }

        const sw = this.getSidewalkCoords(p.segIndex, p.side, p.t);
        p.x = sw.x;
        p.z = sw.z;
        p.yaw = p.dir > 0 ? sw.segYaw : sw.segYaw + Math.PI;
        p.human.group.position.set(p.x, getGroundHeightAt(p.x, p.z), p.z);
        p.human.group.rotation.y = p.yaw;

        updateCharacterAnimation(p.human, dt, {
          speed: 1.55,
          maxRunSpeed: 9.6,
          grounded: true,
          velY: 0,
          turnDelta: 0,
          isRunning: false,
          isSeated: false,
        });
      } else {
        if (dist < 14) {
          p.human.group.rotation.y = Math.atan2(refX - p.x, refZ - p.z);
        }
        updateCharacterAnimation(p.human, dt, {
          speed: 0,
          maxRunSpeed: 9.6,
          grounded: true,
          velY: 0,
          turnDelta: 0,
          isRunning: false,
          isSeated: false,
        });
      }
    }
  }

  private findSafeExitPosition(v: VehicleEntity): { x: number; z: number } {
    const rad = 0.5;
    const candidates: [number, number][] = [
      [v.x - Math.cos(v.yaw) * 2.1, v.z + Math.sin(v.yaw) * 2.1],
      [v.x + Math.cos(v.yaw) * 2.1, v.z - Math.sin(v.yaw) * 2.1],
      [v.x - Math.sin(v.yaw) * 2.4, v.z - Math.cos(v.yaw) * 2.4],
      [v.x + Math.sin(v.yaw) * 2.4, v.z + Math.cos(v.yaw) * 2.4],
    ];
    for (const [cx, cz] of candidates) {
      const wx = clampWorldPos(cx);
      const wz = clampWorldPos(cz);
      if (!this.collidesBuilding(wx, wz, rad) && !isWaterAt(wx, wz)) {
        return { x: wx, z: wz };
      }
    }
    return { x: v.x, z: v.z };
  }

  private updateSimulation(dt: number): void {
    const kb = this.settings.keyBindings;

    const justInteract = this.justPressedQueue.has(kb.interact);
    const justJump = this.justPressedQueue.has(kb.jump);
    const justHorn = this.justPressedQueue.has(kb.horn);
    const justLights = this.justPressedQueue.has(kb.headlights);
    const justCamera = this.justPressedQueue.has(kb.camera);
    this.justPressedQueue.clear();

    if (justCamera) {
      this.camPreset = (this.camPreset + 1) % 3;
    }

    if (justHorn && this.activeVehicle) {
      this.audio.playHorn(this.activeVehicle.kind);
    }

    if (justLights && this.activeVehicle) {
      this.activeVehicle.headlightsOn = !this.activeVehicle.headlightsOn;
    }

    let moveFwd = 0;
    let moveRight = 0;
    if (this.heldKeys.has(kb.forward) || this.heldKeys.has('ArrowUp')) moveFwd += 1;
    if (this.heldKeys.has(kb.backward) || this.heldKeys.has('ArrowDown')) moveFwd -= 1;
    if (this.heldKeys.has(kb.left) || this.heldKeys.has('ArrowLeft')) moveRight -= 1;
    if (this.heldKeys.has(kb.right) || this.heldKeys.has('ArrowRight')) moveRight += 1;

    if (Math.abs(this.touchMove.x) > 0.06 || Math.abs(this.touchMove.y) > 0.06) {
      moveRight += this.touchMove.x;
      moveFwd -= this.touchMove.y;
    }

    if (this.activeVehicle) {
      if (this.touchDrive) moveFwd = Math.max(moveFwd, 1);
      if (this.touchReverse) moveFwd = Math.min(moveFwd, -1);
    }

    this.isRunningNow =
      this.heldKeys.has(kb.run) || this.touchRun || this.touchStickMag > 0.84;
    const isBraking =
      this.touchBrake ||
      (this.activeVehicle !== null &&
        (this.heldKeys.has(kb.jump) || (moveFwd < -0.1 && this.activeVehicle.speed > 0.5)));

    let interactPrompt: string | null = null;
    let nearestVehicle: VehicleEntity | null = null;
    let nearestVehDist = 4.5;

    if (!this.activeVehicle) {
      for (let i = 0; i < this.vehicles.length; i++) {
        const v = this.vehicles[i];
        const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
        if (d < nearestVehDist) {
          nearestVehDist = d;
          nearestVehicle = v;
        }
      }
      if (nearestVehicle) {
        interactPrompt = `[${kb.interact.replace('Key', '')}] Board ${nearestVehicle.label}`;
      }
    } else {
      interactPrompt = `[${kb.interact.replace('Key', '')}] Exit ${this.activeVehicle.label}`;
    }

    let nearestNpc: PedestrianActor | null = null;
    if (!this.activeVehicle && !nearestVehicle) {
      for (let i = 0; i < this.pedestrians.length; i++) {
        const p = this.pedestrians[i];
        if (!p.isNamed) continue;
        const d = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
        if (d < 4.5) {
          nearestNpc = p;
          interactPrompt = `[${kb.interact.replace('Key', '')}] Talk to ${p.name}`;
          break;
        }
      }
    }

    let nearestBuilding: (typeof BUILDINGS)[number] | null = null;
    if (!this.activeVehicle && !nearestVehicle && !nearestNpc) {
      for (let i = 0; i < BUILDINGS.length; i++) {
        const b = BUILDINGS[i];
        if (!b.enterable) continue;
        const d = Math.hypot(b.x - this.playerX, b.z - this.playerZ);
        if (d < Math.max(b.width, b.depth) * 0.65 + 4.5) {
          nearestBuilding = b;
          interactPrompt = this.insideBuilding
            ? `[${kb.interact.replace('Key', '')}] Step Outside`
            : `[${kb.interact.replace('Key', '')}] Visit ${b.name}`;
          break;
        }
      }
    }
    if (this.insideBuilding && !nearestBuilding) {
      this.insideBuilding = null;
    }

    if (justInteract) {
      if (this.activeVehicle) {
        const exitedVehicle = this.activeVehicle;
        const safePos = this.findSafeExitPosition(exitedVehicle);
        exitedVehicle.speed = 0;
        exitedVehicle.braking = false;
        exitedVehicle.y = alignVehicleToTerrain(
          exitedVehicle.visual,
          exitedVehicle.x,
          exitedVehicle.z,
          exitedVehicle.yaw,
          0,
          0,
          getGroundHeightAt,
          exitedVehicle.susp,
          0,
          false
        );
        this.activeVehicle = null;
        this.playerX = safePos.x;
        this.playerZ = safePos.z;
        this.playerY = getGroundHeightAt(this.playerX, this.playerZ);
        this.playerVelY = 0;
        this.playerGrounded = true;
        this.coyoteTimer = 0;
        this.playerHuman.animState.airWeight = 0;
        this.playerHuman.animState.landImpulse = 0;
        this.playerHuman.animState.stopSettle = 0;
        this.playerHuman.group.visible = true;
        this.audio.playUiClick();
      } else if (nearestVehicle) {
        this.activeVehicle = nearestVehicle;
        this.playerHuman.group.visible = false;
        this.camYaw = nearestVehicle.yaw;
        const isNight = this.timeOfDayHours < 5.8 || this.timeOfDayHours > 18.2;
        if (isNight || this.settings.weather === 'rain') {
          this.activeVehicle.headlightsOn = true;
        }
        this.audio.playUiClick();
      } else if (nearestNpc) {
        if (nearestNpc.personality) {
          const isNight = this.timeOfDayHours < 5.8 || this.timeOfDayHours > 18.2;
          const pick = pickHumorousNpcLine(
            nearestNpc.personality,
            nearestNpc.lastLineIndex ?? -1,
            {
              isRain: this.settings.weather === 'rain',
              isNight,
              inVehicle: this.activeVehicle !== null,
              inChallenge: this.activeChallenge !== null,
            }
          );
          nearestNpc.lastLineIndex = pick.index;
          this.dialogueBanner = {
            speaker: `${nearestNpc.name} · ${nearestNpc.role}`,
            text: pick.text,
            ttl: 6.5,
          };
        } else {
          this.dialogueBanner = {
            speaker: `${nearestNpc.name} (${nearestNpc.role})`,
            text: nearestNpc.dialogue,
            ttl: 6.0,
          };
        }
        this.audio.playUiClick();
      } else if (this.activeChallenge && this.activeChallenge.def.mechanic === 'photo') {
        this.triggerChallengePhotoSnap();
      } else if (
        this.activeChallenge &&
        this.activeChallenge.def.mechanic === 'minigame' &&
        this.activeChallenge.def.miniGameType
      ) {
        this.launchActiveMiniGame();
      } else if (nearestBuilding) {
        if (this.insideBuilding) {
          this.insideBuilding = null;
        } else {
          this.insideBuilding = nearestBuilding.interiorLabel ?? nearestBuilding.name;
          this.dialogueBanner = {
            speaker: nearestBuilding.name,
            text: `Inside ${this.insideBuilding}. Local service counter is open.`,
            ttl: 5.0,
          };
        }
        this.audio.playUiClick();
      }
    }

    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const rainGrip = this.settings.weather === 'rain' ? 0.85 : 1.0;

      if (Math.abs(moveFwd) > 0.05 && !this.touchBrake && !this.heldKeys.has(kb.jump)) {
        v.speed += moveFwd * v.accel * rainGrip * dt;
      } else if (!this.touchBrake && !this.heldKeys.has(kb.jump)) {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 2.2, dt);
      }

      if (this.touchBrake || this.heldKeys.has(kb.jump)) {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 9.5, dt);
      }

      v.speed = THREE.MathUtils.clamp(v.speed, -v.maxSpeed * 0.45, v.maxSpeed);
      v.braking = isBraking;

      if (Math.abs(v.speed) > 0.35 && Math.abs(moveRight) > 0.05) {
        const dirSign = v.speed >= 0 ? 1 : -1;
        const steerScale = Math.min(1, Math.abs(v.speed) / 4.5);
        const nextYaw = v.yaw - moveRight * v.turnRate * steerScale * dirSign * dt;
        if (!this.collidesVehicleHull(v, v.x, v.z, nextYaw)) {
          v.yaw = nextYaw;
        }
      }

      const nx = clampWorldPos(v.x + Math.sin(v.yaw) * v.speed * dt);
      const nz = clampWorldPos(v.z + Math.cos(v.yaw) * v.speed * dt);

      // Multi-point OBB axis-separated sliding collision for vehicles
      let moved = false;
      if (!this.collidesVehicleHull(v, nx, v.z, v.yaw)) {
        v.x = nx;
        moved = true;
      }
      if (!this.collidesVehicleHull(v, v.x, nz, v.yaw)) {
        v.z = nz;
        moved = true;
      }
      if (!moved) {
        v.speed *= -0.18;
      }

      v.y = alignVehicleToTerrain(
        v.visual,
        v.x,
        v.z,
        v.yaw,
        v.speed,
        dt,
        getGroundHeightAt,
        v.susp,
        THREE.MathUtils.clamp(moveRight, -1, 1),
        v.braking
      );
      if (v.lastHeadlightsOn !== v.headlightsOn) {
        v.lastHeadlightsOn = v.headlightsOn;
        const hlMat = v.headlightsOn ? this.mats.headlightOn : this.mats.headlightOff;
        for (let hi = 0; hi < v.visual.headlights.length; hi++) {
          v.visual.headlights[hi].material = hlMat;
        }
      }
      if (v.lastBraking !== v.braking) {
        v.lastBraking = v.braking;
        const blMat = v.braking ? this.mats.brakelightOn : this.mats.brakelightOff;
        for (let bi = 0; bi < v.visual.brakelights.length; bi++) {
          v.visual.brakelights[bi].material = blMat;
        }
      }

      this.playerX = v.x;
      this.playerY = v.y;
      this.playerZ = v.z;
      this.playerYaw = v.yaw;
      this.playerSpeed = v.speed;

      if (!this.isDraggingCam) {
        const diff = Math.atan2(Math.sin(v.yaw - this.camYaw), Math.cos(v.yaw - this.camYaw));
        this.camYaw += diff * Math.min(1, dt * 3.2);
      }
    } else {
      const prevPX = this.playerX;
      const prevPZ = this.playerZ;
      const len = Math.hypot(moveFwd, moveRight);
      const moveMagnitude = Math.min(1, len);
      const targetSpd = len > 0.05 ? (this.isRunningNow ? 9.6 : 5.0) * moveMagnitude : 0;
      this.playerSpeed = THREE.MathUtils.damp(this.playerSpeed, targetSpd, 10, dt);

      if (len > 0.05) {
        const nxIn = moveRight / len;
        const nzIn = moveFwd / len;
        const sinC = Math.sin(this.camYaw);
        const cosC = Math.cos(this.camYaw);
        const worldDirX = sinC * nzIn - cosC * nxIn;
        const worldDirZ = cosC * nzIn + sinC * nxIn;

        const targetYaw = Math.atan2(worldDirX, worldDirZ);
        const yawDiff = Math.atan2(Math.sin(targetYaw - this.playerYaw), Math.cos(targetYaw - this.playerYaw));
        this.playerYaw += yawDiff * Math.min(1, dt * 11);

        const nextX = clampWorldPos(this.playerX + worldDirX * this.playerSpeed * dt);
        const nextZ = clampWorldPos(this.playerZ + worldDirZ * this.playerSpeed * dt);

        if (
          !this.collidesBuilding(nextX, this.playerZ, 0.45) &&
          !this.collidesVehiclePoint(nextX, this.playerZ, 0.45) &&
          !isWaterAt(nextX, this.playerZ)
        ) {
          this.playerX = nextX;
        }
        if (
          !this.collidesBuilding(this.playerX, nextZ, 0.45) &&
          !this.collidesVehiclePoint(this.playerX, nextZ, 0.45) &&
          !isWaterAt(this.playerX, nextZ)
        ) {
          this.playerZ = nextZ;
        }
      }

      if (this.playerGrounded) {
        this.coyoteTimer = 0.12;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      let triggeredJump = false;
      if (justJump && (this.playerGrounded || this.coyoteTimer > 0)) {
        this.playerVelY = 6.8;
        this.playerGrounded = false;
        this.coyoteTimer = 0;
        triggeredJump = true;
      }

      const wasGrounded = this.playerGrounded;
      const groundY = getGroundHeightAt(this.playerX, this.playerZ);
      this.playerVelY -= 18.5 * dt;
      this.playerY += this.playerVelY * dt;

      // Downhill slope snapping prevents walking/running down bridge/bank slopes from flickering into jump pose
      if (this.playerY <= groundY) {
        this.playerY = groundY;
        this.playerVelY = 0;
        this.playerGrounded = true;
      } else if (
        wasGrounded &&
        !triggeredJump &&
        this.playerVelY <= 0 &&
        this.playerY - groundY <= 0.38
      ) {
        this.playerY = groundY;
        this.playerVelY = 0;
        this.playerGrounded = true;
      } else {
        this.playerGrounded = false;
      }

      const actualHorizSpeed = Math.hypot(this.playerX - prevPX, this.playerZ - prevPZ) / Math.max(0.001, dt);
      const turnDelta =
        Math.atan2(Math.sin(this.playerYaw - this.prevPlayerYaw), Math.cos(this.playerYaw - this.prevPlayerYaw)) /
        Math.max(0.001, dt);
      this.prevPlayerYaw = this.playerYaw;

      this.playerHuman.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerHuman.group.rotation.y = this.playerYaw;

      updateCharacterAnimation(this.playerHuman, dt, {
        speed: actualHorizSpeed,
        maxRunSpeed: 9.6,
        grounded: this.playerGrounded,
        velY: this.playerVelY,
        turnDelta,
        isRunning: this.isRunningNow,
        isSeated: false,
      });
    }

    this.updateSectorStreaming(false);
    this.updateTrafficAndSignals(dt);

    const camDistances = this.activeVehicle ? [6.4, 9.6, 14.0] : [3.6, 5.6, 8.6];
    const camDist = camDistances[this.camPreset];
    const targetHeight = this.activeVehicle ? this.activeVehicle.visual.roofCameraHeight : 1.55;

    _lookTarget.set(this.playerX, this.playerY + targetHeight * 0.85, this.playerZ);
    const horizDist = Math.cos(this.camPitch) * camDist;
    const vertOffset = Math.sin(this.camPitch) * camDist + 1.15;

    _camDesired.set(
      this.playerX - Math.sin(this.camYaw) * horizDist,
      Math.max(getGroundHeightAt(this.playerX, this.playerZ) + 1.1, this.playerY + vertOffset),
      this.playerZ - Math.cos(this.camYaw) * horizDist
    );

    const raySteps = Math.max(12, Math.ceil(camDist / 0.35));
    let safeT = 1.0;
    for (let step = 1; step <= raySteps; step++) {
      const t = step / raySteps;
      const sx = _lookTarget.x + (_camDesired.x - _lookTarget.x) * t;
      const sy = _lookTarget.y + (_camDesired.y - _lookTarget.y) * t;
      const sz = _lookTarget.z + (_camDesired.z - _lookTarget.z) * t;
      const gClear = getGroundHeightAt(sx, sz) + 0.52;
      if (this.collidesCamera(sx, sy, sz, 0.36) || sy < gClear) {
        safeT = Math.max(0.22, (step - 1) / raySteps);
        break;
      }
    }
    this.smoothedCamT = THREE.MathUtils.damp(
      this.smoothedCamT,
      safeT,
      safeT < this.smoothedCamT ? 18 : 6,
      dt
    );
    if (this.smoothedCamT < 0.999) {
      _camDesired.lerpVectors(_lookTarget, _camDesired, this.smoothedCamT);
      _camDesired.y = Math.max(getGroundHeightAt(_camDesired.x, _camDesired.z) + 0.65, _camDesired.y);
    }

    const smooth = 1 - Math.exp(-10.0 * dt);
    this.camera.position.lerp(_camDesired, smooth);
    this.camera.lookAt(_lookTarget);

    const activeMission = MISSIONS[this.activeMissionIndex] ?? null;
    let missionDist = 0;
    if (activeMission) {
      this.world.missionBeam.visible = true;
      this.world.missionBeam.position.set(activeMission.targetX, 18, activeMission.targetZ);
      missionDist = Math.hypot(activeMission.targetX - this.playerX, activeMission.targetZ - this.playerZ);
      if (missionDist < 14) {
        this.cashBDT += activeMission.rewardBDT;
        this.completedMissionIds.push(activeMission.id);
        this.dialogueBanner = {
          speaker: `Mission Complete: ${activeMission.title}`,
          text: activeMission.completionLine,
          ttl: 7.0,
        };
        this.audio.playMissionComplete();
        this.activeMissionIndex = (this.activeMissionIndex + 1) % MISSIONS.length;
      }
    } else {
      this.world.missionBeam.visible = false;
    }

    if (this.customWaypoint) {
      const wd = Math.hypot(this.customWaypoint.x - this.playerX, this.customWaypoint.z - this.playerZ);
      if (wd < 12) {
        this.clearCustomWaypoint();
      }
    }

    if (this.dialogueBanner) {
      this.dialogueBanner.ttl -= dt;
      if (this.dialogueBanner.ttl <= 0) {
        this.dialogueBanner = null;
      }
    }

    this.audio.updateLoop(
      dt,
      this.settings.weather,
      this.activeVehicle !== null,
      this.activeVehicle?.kind ?? null,
      this.playerSpeed,
      this.playerSpeed > 0.6 && this.playerGrounded,
      false,
      this.timeOfDayHours,
      this.currentWindGust
    );

    // === Baper Shohor Active Challenge Loop ===
    let activeChallengeHud: ActiveChallengeHudState | null = null;
    if (this.activeChallenge) {
      const ch = this.activeChallenge;
      const def = ch.def;
      ch.elapsedSec += dt;

      const timeLimit = def.timeLimitSec > 0 ? def.timeLimitSec : null;
      const penaltySec = ch.penaltyHits * 4;
      const timeRemainingSec =
        timeLimit !== null ? Math.max(0, timeLimit - ch.elapsedSec - penaltySec) : null;

      if (timeRemainingSec !== null && timeRemainingSec <= 0) {
        this.finishActiveChallenge(
          false,
          'Time ran out! The tea got lukewarm and the crowd cheered anyway. Try again!'
        );
      } else {
        const visualRes = this.challengeVisuals.update(
          def,
          ch.stepIndex,
          ch.collected,
          ch.elapsedSec,
          ch.parkingAligned,
          this.playerX,
          this.playerZ,
          dt
        );

        if (visualRes.hitCone) {
          ch.penaltyHits += 1;
          this.audio.playHorn(this.activeVehicle?.kind ?? 'bicycle');
          this.dialogueBanner = {
            speaker: 'Oops! Soft Cone Bump',
            text: 'Honk honk! +4s time penalty — keep steering smooth!',
            ttl: 2.5,
          };
        }

        let targetX = def.startX;
        let targetZ = def.startZ;
        let objectiveText = def.shortObjective;
        let canSnapPhoto = false;
        let canLaunchMiniGame = false;
        let displayStep = ch.stepIndex;
        const totalSteps = def.waypoints.length;

        if (def.mechanic === 'checkpoints' || def.mechanic === 'obstacle_course') {
          const wp = def.waypoints[ch.stepIndex];
          if (wp) {
            targetX = wp.x;
            targetZ = wp.z;
            objectiveText = wp.label;
            const d = Math.hypot(wp.x - this.playerX, wp.z - this.playerZ);
            if (d <= (wp.radius ?? 10)) {
              if (wp.cue) {
                this.dialogueBanner = { speaker: def.title, text: wp.cue, ttl: 4.5 };
              }
              this.audio.playUiClick();
              ch.stepIndex += 1;
              if (ch.stepIndex >= def.waypoints.length) {
                this.finishActiveChallenge(
                  true,
                  ch.penaltyHits > 0
                    ? `Finished with ${ch.penaltyHits} cone bump(s)!`
                    : 'Clean, stylish finish across Habiganj!'
                );
              }
            }
          }
        } else if (def.mechanic === 'parking') {
          const wp = def.waypoints[0];
          if (wp) {
            targetX = wp.x;
            targetZ = wp.z;
            const d = Math.hypot(wp.x - this.playerX, wp.z - this.playerZ);
            const targetYaw = wp.yaw ?? 0;
            const yawDiff = Math.abs(
              Math.atan2(Math.sin(this.playerYaw - targetYaw), Math.cos(this.playerYaw - targetYaw))
            );
            const alignTol = def.difficulty === 'hard' ? 0.42 : 0.65;
            const speedKmh = Math.abs(this.playerSpeed) * 3.6;
            const inside = d <= (wp.radius ?? 6.5);
            const aligned = inside && speedKmh < 5.5 && (yawDiff < alignTol || Math.abs(yawDiff - Math.PI) < alignTol);
            ch.parkingAligned = aligned;
            objectiveText = aligned
              ? 'Hold steady to lock parking!'
              : inside
                ? 'Slow down & straighten inside bay'
                : `Drive into ${wp.label}`;
            if (aligned) {
              ch.parkingHoldSec += dt;
              if (ch.parkingHoldSec >= 1.1) {
                this.finishActiveChallenge(true, 'Butter-smooth parking! Even the traffic uncle applauded.');
              }
            } else {
              ch.parkingHoldSec = Math.max(0, ch.parkingHoldSec - dt * 1.5);
            }
          }
        } else if (def.mechanic === 'collectibles') {
          let collectedCount = 0;
          let nearestDist = Infinity;
          def.waypoints.forEach((wp, idx) => {
            if (ch.collected[idx]) {
              collectedCount += 1;
              return;
            }
            const d = Math.hypot(wp.x - this.playerX, wp.z - this.playerZ);
            if (d <= (wp.radius ?? 3.6)) {
              ch.collected[idx] = true;
              collectedCount += 1;
              this.audio.playUiClick();
            } else if (d < nearestDist) {
              nearestDist = d;
              targetX = wp.x;
              targetZ = wp.z;
            }
          });
          displayStep = collectedCount;
          objectiveText = `Collect ${def.collectibleLabel ?? 'Item'} (${collectedCount}/${totalSteps})`;
          if (collectedCount >= totalSteps) {
            this.finishActiveChallenge(
              true,
              `Grabbed every single ${def.collectibleLabel ?? 'item'} in town!`
            );
          }
        } else if (def.mechanic === 'search_clue') {
          let checkedCount = 0;
          let nearestDist = Infinity;
          def.waypoints.forEach((wp, idx) => {
            if (ch.collected[idx]) {
              checkedCount += 1;
              return;
            }
            const d = Math.hypot(wp.x - this.playerX, wp.z - this.playerZ);
            if (d <= (wp.radius ?? 3.6)) {
              ch.collected[idx] = true;
              checkedCount += 1;
              this.audio.playUiClick();
              if (!wp.isDecoy) {
                this.finishActiveChallenge(true, wp.cue ?? 'Mystery solved!');
              } else {
                this.dialogueBanner = {
                  speaker: 'Clue Checked',
                  text: wp.cue ?? 'Not here! Keep checking the glowing spots.',
                  ttl: 4.0,
                };
              }
            } else if (d < nearestDist) {
              nearestDist = d;
              targetX = wp.x;
              targetZ = wp.z;
            }
          });
          displayStep = checkedCount;
          objectiveText = 'Inspect glowing clues for the missing sandal';
        } else if (def.mechanic === 'photo') {
          const wp = def.waypoints[ch.stepIndex];
          if (wp) {
            targetX = wp.x;
            targetZ = wp.z;
            const d = Math.hypot(wp.x - this.playerX, wp.z - this.playerZ);
            canSnapPhoto = d <= (wp.radius ?? 11) + 4;
            objectiveText = canSnapPhoto ? `Ready! Snap photo of ${wp.label}` : `Go to ${wp.label}`;
            if (canSnapPhoto) {
              interactPrompt = `[E] Snap Photo: ${wp.label}`;
            }
          }
        } else if (def.mechanic === 'minigame') {
          const wp = def.waypoints[0];
          if (wp) {
            targetX = wp.x;
            targetZ = wp.z;
            const d = Math.hypot(wp.x - this.playerX, wp.z - this.playerZ);
            canLaunchMiniGame = d <= (wp.radius ?? 10) + 4;
            objectiveText = canLaunchMiniGame ? `Play ${def.title}` : `Go to ${wp.label}`;
            if (canLaunchMiniGame) {
              interactPrompt = `[E] Start ${def.title}`;
            }
          }
        }

        if (this.activeChallenge) {
          activeChallengeHud = {
            challengeId: def.id,
            title: def.title,
            category: def.category,
            difficulty: def.difficulty,
            mechanic: def.mechanic,
            objectiveText,
            stepIndex: displayStep,
            totalSteps,
            timeRemainingSec,
            elapsedSec: ch.elapsedSec,
            distanceM: Math.round(Math.hypot(targetX - this.playerX, targetZ - this.playerZ)),
            targetX,
            targetZ,
            penaltyHits: ch.penaltyHits,
            canSnapPhoto,
            canLaunchMiniGame,
            miniGameType: def.miniGameType ?? null,
            parkingAligned: ch.parkingAligned,
            isReplay: ch.isReplay,
          };
        }
      }
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.065) {
      this.hudTimer = 0;
      const geo = worldToGeo(this.playerX, this.playerZ);
      const ward = getWardAt(this.playerX, this.playerZ);
      this.onHudUpdate({
        playerX: this.playerX,
        playerZ: this.playerZ,
        playerYaw: this.playerYaw,
        lat: geo.lat,
        lon: geo.lon,
        speedKmh: Math.round(Math.abs(this.playerSpeed) * 3.6),
        inVehicle: this.activeVehicle !== null,
        vehicleKind: this.activeVehicle?.kind ?? null,
        vehicleLabel: this.activeVehicle?.label ?? 'On Foot',
        headlightsOn: this.activeVehicle?.headlightsOn ?? false,
        reversing: this.activeVehicle !== null && this.activeVehicle.speed < -0.5,
        braking: this.activeVehicle?.braking ?? false,
        maxSpeedKmh: this.activeVehicle ? Math.round(this.activeVehicle.maxSpeed * 3.6) : 36,
        district: ward.areaName,
        wardNumber: ward.id,
        timeOfDayHours: this.timeOfDayHours,
        weather: this.settings.weather,
        season: this.settings.season,
        cashBDT: this.cashBDT,
        activeMission,
        completedMissionIds: this.completedMissionIds,
        missionDistanceM: Math.round(missionDist),
        interactPrompt,
        dialogueBanner: this.dialogueBanner
          ? { speaker: this.dialogueBanner.speaker, text: this.dialogueBanner.text }
          : null,
        fps: this.currentFps,
        activeSectors: this.activeSectorCount,
        totalSectors: GRID_DIM * GRID_DIM,
        drawCalls: this.renderer.info.render.calls,
        waypoint: this.customWaypoint,
        insideBuilding: this.insideBuilding,
        activeChallenge: activeChallengeHud,
        challengeProgress: {
          ...this.challengeProgress,
          completedIds: [...this.challengeProgress.completedIds],
          unlockedBadges: [...this.challengeProgress.unlockedBadges],
          unlockedOutfits: [...this.challengeProgress.unlockedOutfits],
          unlockedAccessories: [...this.challengeProgress.unlockedAccessories],
          unlockedVehiclePaints: [...this.challengeProgress.unlockedVehiclePaints],
        },
        lastChallengeResult: this.lastChallengeResult,
        pendingMiniGame: this.pendingMiniGame,
      });
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.resizeTimerId !== null) {
      window.clearTimeout(this.resizeTimerId);
      this.resizeTimerId = null;
    }
    this.resizeObserver?.disconnect();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    document.removeEventListener('fullscreenchange', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.playerHuman.disposeCustom?.();
    this.challengeVisuals.dispose();
    this.weatherSystem.dispose();
    this.skyHdri.dispose(this.renderer, this.scene);
    this.planarReflection.dispose();
    this.volumetricAtmosphere.dispose(this.scene);
    this.ambientParticles.dispose(this.scene);
    this.colorGrading.dispose();
    this.shopInteriorPool.dispose();
    this.disposeObject3D(this.scene);
    this.scene.environment = null;
    disposeArchitectureCaches();
    disposeCampusCaches();
    disposeCommercialCaches();
    this.audio.dispose();
    this.mats.dispose();
    disposeProceduralTextures(this.textures);
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
