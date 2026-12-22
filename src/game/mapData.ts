import {
  BRINDABAN_CAMPUS_BOUNDARY,
  BRINDABAN_CAMPUS_BUILDINGS,
  BRINDABAN_CAMPUS_LANDMARKS,
  BRINDABAN_CAMPUS_LAWNS,
  BRINDABAN_CAMPUS_NPCS,
  BRINDABAN_CAMPUS_POND,
  BRINDABAN_INTERNAL_ROADS,
  BRINDABAN_WALKWAYS,
} from './brindabanCampusData';
import { BOTTOLA_CHOTTOR, COLLEGE_ROAD_BUILDINGS } from './collegeRoadData';
import {
  COMMERCIAL_BUILDINGS,
  COMMERCIAL_MISSING_REFERENCES,
  getCommercialReconstructionStats,
} from './commercialBuildingsData';
import { computePolygonAreaKm2, geoToWorld, worldToGeo } from './geoProjection';
import {
  BBS_MAHALLAHS,
  BBS_MUNICIPAL_BOUNDARY,
  BBS_WARDS,
  KHOWAI_RIVER_OSM_POLYLINE,
  OLD_KHOWAI_OSM_PATHS,
  OSM_BUILDINGS,
  OSM_ROAD_NODES,
  OSM_ROAD_SEGMENTS,
} from './gis/habiganjGisData';
import {
  VERIFIED_CANALS_DRAINS,
  VERIFIED_WATER_POLYGONS,
  WATERWAY_VALIDATION_RECORDS,
} from './hydrographyData';
import {
  BuildingDef,
  LandmarkPOI,
  MissionDef,
  RoadHierarchy,
  RoadNode,
  RoadSegment,
  VehicleKind,
  WardDef,
} from './types';

// === AUTHORITATIVE SURFACE ELEVATION CONSTANTS (VISUAL === COLLISION) ===
export const ROAD_ELEVATION_BY_HIERARCHY: Record<RoadHierarchy, number> = {
  primary: 0.144,
  secondary: 0.14,
  collector: 0.136,
  access: 0.132,
};
export const SIDEWALK_WIDTH_BY_HIERARCHY: Record<RoadHierarchy, number> = {
  primary: 2.15,
  secondary: 1.65,
  collector: 1.65,
  access: 1.65,
};
export const CURB_WIDTH = 0.24;
export const CURB_CENTER_Y = 0.092;
export const CURB_HEIGHT = 0.16;
export const CURB_TOP_Y = CURB_CENTER_Y + CURB_HEIGHT * 0.5; // 0.172
export const SIDEWALK_CENTER_Y = 0.088;
export const SIDEWALK_HEIGHT = 0.15;
export const SIDEWALK_TOP_Y = SIDEWALK_CENTER_Y + SIDEWALK_HEIGHT * 0.5; // 0.163
export const DRAIN_SURFACE_Y = 0.148;

export const CAMPUS_ROAD_SURFACE_Y = 0.146;
export const CAMPUS_WALKWAY_SURFACE_Y = 0.14; // center 0.08 + height 0.12 / 2
export const CAMPUS_MINAR_APRON_Y = 0.15; // center 0.09 + height 0.12 / 2
export const CAMPUS_LAWN_SURFACE_Y = 0.12; // center 0.07 + height 0.10 / 2

export const BRIDGE_ROAD_SURFACE_OFFSET = 0.135;
export const OLD_BRIDGE_ROAD_SURFACE_OFFSET = 0.132;

/**
 * Playable World Extent (Habiganj Pourashava + Urban Growth Corridor — True 1:1 Metric Scale)
 * 6000m x 6000m bounding square divided into an 8x8 streaming chunk grid (750m per sector)
 * Covering 24.3504°N–24.4046°N, 91.3852°E–91.4444°E (All 9 Wards from Ummednagar/Patharia to Bahula).
 */
export const WORLD_HALF_EXTENT = 3000;
export const SECTOR_SIZE = 750;
export const GRID_DIM = 8;

export function getSectorCoords(x: number, z: number): { sx: number; sz: number } {
  const sx = Math.max(0, Math.min(GRID_DIM - 1, Math.floor((x + WORLD_HALF_EXTENT) / SECTOR_SIZE)));
  const sz = Math.max(0, Math.min(GRID_DIM - 1, Math.floor((z + WORLD_HALF_EXTENT) / SECTOR_SIZE)));
  return { sx, sz };
}

// === HYDROGRAPHY (VERIFIED & SANITIZED REAL-WORLD GIS DATA) ===
export const KHOWAI_RIVER_POLYLINE: [number, number][] = KHOWAI_RIVER_OSM_POLYLINE;
export const KHOWAI_RIVER_HALF_WIDTH = 29;

export const OLD_KHOWAI_PATHS = OLD_KHOWAI_OSM_PATHS;
export const OLD_KHOWAI_POLYLINE: [number, number][] =
  OLD_KHOWAI_OSM_PATHS[0]?.points ?? [[193, 368], [212, 215], [199, 47], [129, -104]];
export const OLD_KHOWAI_HALF_WIDTH = 4.4;

export const WATER_POLYGONS = VERIFIED_WATER_POLYGONS;
export const CANALS_DRAINS = VERIFIED_CANALS_DRAINS;
export { WATERWAY_VALIDATION_RECORDS };

export function distToSegment(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / len2)) : 0;
  return Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t));
}

export function distToPolyline(
  x: number,
  z: number,
  poly: [number, number][]
): { dist: number; closestX: number; closestZ: number } {
  let minD2 = Infinity;
  let cx = x;
  let cz = z;
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    const px = ax + dx * t;
    const pz = az + dz * t;
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d2 < minD2) {
      minD2 = d2;
      cx = px;
      cz = pz;
    }
  }
  return { dist: Math.sqrt(minD2), closestX: cx, closestZ: cz };
}

/**
 * Approximates the northern Khowai River channel Z coordinate for a given X
 * (used by northern embankment / boat placement along the main town riverfront).
 */
export function khowaiRiverCenterZ(x: number): number {
  // Interpolate across the northernmost crossing segment of KHOWAI_RIVER_POLYLINE (z < -1050)
  let bestZ = -1520;
  let bestDist = Infinity;
  for (let i = 0; i < KHOWAI_RIVER_POLYLINE.length - 1; i++) {
    const [x1, z1] = KHOWAI_RIVER_POLYLINE[i];
    const [x2, z2] = KHOWAI_RIVER_POLYLINE[i + 1];
    if (Math.max(z1, z2) > -950) continue;
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    if (x >= minX - 60 && x <= maxX + 60) {
      const span = Math.abs(x2 - x1);
      const t = span > 1 ? Math.max(0, Math.min(1, (x - x1) / (x2 - x1))) : 0.5;
      const zInterp = z1 + (z2 - z1) * t;
      const d = Math.abs(x - (x1 + (x2 - x1) * t));
      if (d < bestDist) {
        bestDist = d;
        bestZ = zInterp;
      }
    }
  }
  return bestZ;
}

export interface BridgeCrossingDef {
  segId: string;
  name: string;
  x: number;
  z: number;
  yaw: number;
  width: number;
  span: number;
  isKhowai: boolean;
  isCanal?: boolean;
  startDist: number;
  endDist: number;
}

// === MUNICIPAL BOUNDARY & 9 WARDS (BBS SMALL AREA ATLAS 2015) ===
export const MUNICIPAL_BOUNDARY: [number, number][] = BBS_MUNICIPAL_BOUNDARY;
export const MUNICIPAL_AREA_KM2 = Number(computePolygonAreaKm2(MUNICIPAL_BOUNDARY).toFixed(2));

/**
 * LGED 2017–2037 Master Plan expanded planning boundary envelope (including peri-urban
 * Patharia, Tegharia, Rampur, Bahula & Goshaipur growth sectors beyond core 9 wards).
 */
export const MASTER_PLAN_ENVELOPE: [number, number][] = [
  [-1750, -2850],
  [900, -2880],
  [2100, -2100],
  [2450, -500],
  [2300, 1450],
  [1450, 2650],
  [-450, 2750],
  [-1750, 1950],
  [-2100, 200],
  [-1950, -1400],
];

export const WARDS: WardDef[] = BBS_WARDS;
export const MAHALLAHS = BBS_MAHALLAHS;

export function pointInPolygon(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function getWardAt(x: number, z: number): WardDef {
  for (const w of WARDS) {
    if (pointInPolygon(x, z, w.polygon)) return w;
  }
  let best = WARDS[4];
  let bestD2 = Infinity;
  for (const w of WARDS) {
    const d2 = (x - w.labelPos[0]) ** 2 + (z - w.labelPos[1]) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = w;
    }
  }
  return best;
}

// === COMPLETE OSM ROAD NETWORK + COLLEGE ROAD CONNECTOR ===
export const ROAD_NODES: RoadNode[] = OSM_ROAD_NODES;
export const ROAD_SEGMENTS: RoadSegment[] = OSM_ROAD_SEGMENTS;

function findSegPolyHit(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  poly: [number, number][]
): { x: number; z: number; t: number; crossSin: number } | null {
  const rdx = x2 - x1;
  const rdz = z2 - z1;
  const rLen = Math.hypot(rdx, rdz);
  if (rLen < 0.5) return null;
  for (let i = 0; i < poly.length - 1; i++) {
    const [px1, pz1] = poly[i];
    const [px2, pz2] = poly[i + 1];
    const sdx = px2 - px1;
    const sdz = pz2 - pz1;
    const denom = rdx * sdz - rdz * sdx;
    if (Math.abs(denom) < 1e-6) continue;
    const t = ((px1 - x1) * sdz - (pz1 - z1) * sdx) / denom;
    const u = ((px1 - x1) * rdz - (pz1 - z1) * rdx) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      const sLen = Math.max(0.001, Math.hypot(sdx, sdz));
      const crossSin = Math.abs(denom) / (rLen * sLen);
      return { x: x1 + rdx * t, z: z1 + rdz * t, t, crossSin };
    }
  }
  return null;
}

export const BRIDGE_CROSSINGS: BridgeCrossingDef[] = (() => {
  const list: BridgeCrossingDef[] = [];
  for (const s of ROAD_SEGMENTS) {
    if (!s.isBridge) continue;
    const dx = s.x2 - s.x1;
    const dz = s.z2 - s.z1;
    const len = Math.hypot(dx, dz);
    if (len < 1) continue;
    const yaw = Math.atan2(dx, dz);

    const kHit = findSegPolyHit(s.x1, s.z1, s.x2, s.z2, KHOWAI_RIVER_POLYLINE);
    if (kHit) {
      const span = Math.max(72, Math.min(len + 18, 128));
      const centerDist = kHit.t * len;
      list.push({
        segId: s.id,
        name: s.name,
        x: kHit.x,
        z: kHit.z,
        yaw,
        width: s.width,
        span,
        isKhowai: true,
        startDist: Math.max(0, centerDist - span * 0.5),
        endDist: Math.min(len, centerDist + span * 0.5),
      });
      continue;
    }

    let oldHit: ReturnType<typeof findSegPolyHit> = null;
    for (const op of OLD_KHOWAI_PATHS) {
      oldHit = findSegPolyHit(s.x1, s.z1, s.x2, s.z2, op.points);
      if (oldHit) break;
    }

    if (oldHit) {
      const span = Math.min(
        Math.max(len, 24),
        Math.max(32, Math.ceil((OLD_KHOWAI_HALF_WIDTH * 2 + 12) / Math.max(0.58, oldHit.crossSin)))
      );
      const centerDist = oldHit.t * len;
      list.push({
        segId: s.id,
        name: s.name,
        x: oldHit.x,
        z: oldHit.z,
        yaw,
        width: s.width,
        span,
        isKhowai: false,
        startDist: Math.max(0, centerDist - span * 0.5),
        endDist: Math.min(len, centerDist + span * 0.5),
      });
      continue;
    }

    // OSM-tagged culvert/bridge over local drainage channel
    const cx = (s.x1 + s.x2) * 0.5;
    const cz = (s.z1 + s.z2) * 0.5;
    const span = Math.min(len, 28);
    list.push({
      segId: s.id,
      name: s.name,
      x: cx,
      z: cz,
      yaw,
      width: s.width,
      span,
      isKhowai: false,
      isCanal: true,
      startDist: Math.max(0, len * 0.5 - span * 0.5),
      endDist: Math.min(len, len * 0.5 + span * 0.5),
    });
  }
  return list;
})();

export const BRIDGE_BY_SEGMENT = new Map<string, BridgeCrossingDef>(
  BRIDGE_CROSSINGS.map((b) => [b.segId, b])
);

export const ROAD_ADJACENCY: Map<string, string[]> = (() => {
  const adj = new Map<string, string[]>();
  ROAD_NODES.forEach((n) => adj.set(n.id, []));
  ROAD_SEGMENTS.forEach((s) => {
    adj.get(s.fromNode)?.push(s.toNode);
    adj.get(s.toNode)?.push(s.fromNode);
  });
  return adj;
})();

// Precompute connected primary/secondary routes for AI traffic spawning
export const TRAFFIC_ROUTES: {
  kind: VehicleKind;
  color: string;
  from: string;
  to: string;
  speed: number;
}[] = (() => {
  const routes: { kind: VehicleKind; color: string; from: string; to: string; speed: number }[] = [];
  const candidates = ROAD_SEGMENTS.filter(
    (s) =>
      (s.hierarchy === 'primary' || s.hierarchy === 'secondary') &&
      !s.isBridge &&
      Math.hypot(s.x2 - s.x1, s.z2 - s.z1) > 22
  );
  const kinds: VehicleKind[] = ['cng', 'rickshaw', 'car', 'motorcycle', 'bus', 'cng', 'rickshaw'];
  const colors = ['#15803d', '#dc2626', '#3b82f6', '#f59e0b', '#ea580c', '#16a34a', '#0f766e'];
  const speeds = [10.2, 5.3, 12.8, 13.4, 11.2, 9.8, 5.1];
  const step = Math.max(1, Math.floor(candidates.length / 28));
  for (let i = 0; i < candidates.length && routes.length < 28; i += step) {
    const seg = candidates[i];
    const k = kinds[routes.length % kinds.length];
    routes.push({
      kind: k,
      color: colors[routes.length % colors.length],
      from: seg.fromNode,
      to: seg.toNode,
      speed: speeds[routes.length % speeds.length],
    });
  }
  return routes;
})();

function makeLandmark(
  id: string,
  name: string,
  bengaliName: string,
  lat: number,
  lon: number,
  ward: number,
  district: string,
  provenance: LandmarkPOI['provenance'],
  source: string,
  description: string,
  type: LandmarkPOI['type']
): LandmarkPOI {
  const p = geoToWorld(lat, lon);
  return {
    id,
    name,
    bengaliName,
    ward,
    district,
    lat,
    lon,
    x: p.x,
    z: p.z,
    provenance,
    source,
    description,
    type,
  };
}

/**
 * Authoritative Habiganj Pourashava Landmarks across ALL 9 Wards
 * Note: Jalal Stadium (Back Rd) and Habiganj Adhunik Stadium (Bypass Rd) are strictly separated.
 */
export const LANDMARKS: LandmarkPOI[] = [
  makeLandmark(
    'ummednagar-center',
    'Ummednagar (Ward 01 North)',
    'উমেদনগর (১ নং ওয়ার্ড)',
    24.39558,
    91.41294,
    1,
    'Ummednagar',
    'verified_gps',
    'OSM Node 12518267679 · BBS Ward 01',
    'Historic northern municipal neighborhood in Ward 01 north of the Khowai River & Habiganj–Nabiganj Road.',
    'civic'
  ),
  makeLandmark(
    'kamrapur-bridge',
    'Kamrapur Bridge (R240 Bypass)',
    'কামরাপুর সেতু',
    24.39131,
    91.40792,
    2,
    'Kamrapur',
    'verified_gps',
    'OSM Bridge Way 930524668 (R240)',
    'Khowai River crossing on Habiganj–Baniachang Road (R240 / Bypass Rd) along historic narrow-gauge rail alignment.',
    'bridge'
  ),
  makeLandmark(
    'kibria-nabiganj-bridge',
    'Khowai Bridge (Habiganj–Nabiganj Rd / Kibria Axis)',
    'খোয়াই সেতু (নবীগঞ্জ সড়ক)',
    24.39176,
    91.41261,
    1,
    'Chowdhury Bazar / Ummednagar',
    'verified_gps',
    'OSM Bridge Way 930520963 (R240)',
    'Primary 2-lane Khowai River crossing linking Chowdhury Bazar north to Ummednagar & Nabiganj (Shah AMS Kibria / Umda Mia Bridge corridor).',
    'bridge'
  ),
  makeLandmark(
    'chowdhury-bazar',
    'Chowdhury Bazar & Main Post Office',
    'চৌধুরী বাজার ও প্রধান ডাকঘর',
    24.38831,
    91.41257,
    4,
    'Chowdhury Bazar',
    'verified_gps',
    'OSM Node 4300127766 / 9128488783',
    'Historic riverfront commercial core, wholesale market, and Habiganj Sadar Main Post Office.',
    'market'
  ),
  makeLandmark(
    'natirabad-pond',
    'Natirabad Pond & Neighborhood',
    'নাতিরাবাদ পুকুর ও মহল্লা',
    24.38837,
    91.41632,
    4,
    'Natirabad',
    'verified_gps',
    'OSM Way 930534975 / 1182295020',
    'Residential Ward 04/06 neighborhood east of Chowdhury Bazar anchored by Natirabad Pond.',
    'civic'
  ),
  makeLandmark(
    'rampur-bridge',
    'Rampur Road Bridge (North-East)',
    'রামপুর রোড সেতু',
    24.396,
    91.42599,
    6,
    'Rampur / Tegharia',
    'verified_gps',
    'OSM Bridge Way 1561737548',
    'North-eastern connector bridge linking Natirabad/Chirakandi toward Rampur & Tegharia.',
    'bridge'
  ),
  makeLandmark(
    'saifur-rahman-bridge',
    'Saifur Rahman Bridge (Shaistanagar–Poil Rd)',
    'সাইফুর রহমান সেতু (পৈল সড়ক)',
    24.36815,
    91.42812,
    9,
    'East Shayestanagar / Poil Border',
    'verified_gps',
    'OSM Bridge Way 955412769 · LGED Map 2.1',
    'Khowai River crossing on Shaistanagar–Poil Road linking Ward 09 to Poil Union.',
    'bridge'
  ),
  makeLandmark(
    'pourashava-office',
    'Habiganj Pourashava Office',
    'হবিগঞ্জ পৌরসভা কার্যালয়',
    24.38083,
    91.41444,
    5,
    'Station Road',
    'verified_gps',
    'GPS 24.38083°N, 91.41444°E',
    'Municipal headquarters governing all 9 wards of Habiganj Pourashava.',
    'civic'
  ),
  makeLandmark(
    'habiganj-school-college',
    'Habiganj Govt. High School',
    'হবিগঞ্জ সরকারি উচ্চ বিদ্যালয়',
    24.37952,
    91.41219,
    5,
    'Purato Jail / Town Hall Rd',
    'verified_gps',
    'OSM Way 375408483 (EIIN 129415)',
    'Historic central government high school founded in 1883 at the north end of College Road.',
    'education'
  ),
  makeLandmark(
    'bkgc-girls-school',
    'B.K.G.C. Govt. Girls High School',
    'বি.কে.জি.সি. সরকারি বালিকা উচ্চ বিদ্যালয়',
    24.37629,
    91.41327,
    5,
    'Purato Jail Road',
    'verified_gps',
    'OSM Way 875199140',
    'Prominent central girls secondary school between Town Hall and Jalal Stadium.',
    'education'
  ),
  makeLandmark(
    'town-hall-shaheed-minar',
    'Town Hall & Central Shaheed Minar',
    'টাউন হল ও কেন্দ্রীয় শহীদ মিনার',
    24.3775,
    91.4148,
    5,
    'Town Hall',
    'verified_gps',
    'Central Town Hall Axis (24.3775°N, 91.4148°E)',
    'Cultural plaza and Shaheed Minar complex at the geographic origin of Habiganj town.',
    'monument'
  ),
  makeLandmark(
    'brindaban-college',
    'Brindaban Govt. College (Main Campus)',
    'বৃন্দাবন সরকারি কলেজ',
    24.37436,
    91.41206,
    7,
    'College Road',
    'verified_gps',
    'OSM Way 375409043 / bgch.edu.bd',
    'Premier public college on College Road founded in 1931 (~6.27-acre enclosed main campus).',
    'education'
  ),
  {
    id: 'bottola-chottor',
    name: 'Bot-tola Chottor',
    bengaliName: 'বটতলা চত্বর',
    ward: 7,
    district: 'College Road',
    lat: BOTTOLA_CHOTTOR.lat,
    lon: BOTTOLA_CHOTTOR.lon,
    x: BOTTOLA_CHOTTOR.x,
    z: BOTTOLA_CHOTTOR.z,
    provenance: 'approximate_corridor',
    source: 'College Road & Back Road Junction Plaza',
    description: BOTTOLA_CHOTTOR.description,
    type: 'chottor',
  },
  ...BRINDABAN_CAMPUS_LANDMARKS,
  makeLandmark(
    'zilla-parishad-auditorium',
    'Zilla Parishad Auditorium Cum Community Center',
    'জেলা পরিষদ অডিটোরিয়াম',
    worldToGeo(-232, -25).lat,
    worldToGeo(-232, -25).lon,
    5,
    'College Road',
    'approximate_corridor',
    'zphabiganj.gov.bd · College Road Hub',
    'District Zilla Parishad civic auditorium and community center along College Road.',
    'auditorium'
  ),
  makeLandmark(
    'jalal-stadium',
    'Habiganj Jalal Stadium (Back Rd)',
    'হবিগঞ্জ জালাল স্টেডিয়াম',
    24.37459,
    91.414,
    7,
    'Back Road',
    'verified_gps',
    'OSM Way 430722564 (Separate from Adhunik Stadium)',
    'Historic central sports stadium along Back Road east of Brindaban Govt. College.',
    'stadium'
  ),
  makeLandmark(
    'adhunik-stadium',
    'Habiganj Adhunik Stadium (Bypass Rd)',
    'হবিগঞ্জ আধুনিক স্টেডিয়াম',
    24.37286,
    91.40854,
    8,
    'Rajnagar / Sultan Mahmudpur',
    'verified_gps',
    'OSM Way 665640961 (Separate from Jalal Stadium)',
    'Modern district cricket & football stadium complex along Habiganj Bypass Road in Ward 07/08.',
    'stadium'
  ),
  makeLandmark(
    'dc-office',
    'DC Office (Collectorate)',
    'জেলা প্রশাসকের কার্যালয়',
    24.37502,
    91.4156,
    7,
    'Administrative Zone',
    'verified_gps',
    'OSM Node 3787807793',
    'Deputy Commissioner & District Magistrate administrative complex.',
    'civic'
  ),
  makeLandmark(
    'zila-judge-court',
    'Habiganj Zila Judge Court',
    'জেলা ও দায়রা জজ আদালত',
    24.37492,
    91.41629,
    7,
    'Court Area',
    'verified_gps',
    'Judiciary.gov.bd · West of Old Khowai',
    'District & Sessions Judge Court complex east of the Collectorate.',
    'civic'
  ),
  makeLandmark(
    'model-police-station',
    'Model Police Station, Habiganj Sadar',
    'হবিগঞ্জ সদর মডেল থানা',
    24.37325,
    91.41597,
    7,
    'Thana Road',
    'verified_gps',
    'OSM Way 875202336',
    'Habiganj Sadar Model Police Station on Thana Road.',
    'civic'
  ),
  makeLandmark(
    'circuit-house',
    'Habiganj Circuit House',
    'হবিগঞ্জ সার্কিট হাউজ',
    24.37249,
    91.41581,
    8,
    'Circuit House Road',
    'verified_gps',
    'OSM Way 626873475',
    'Official district guest house south of Thana Road.',
    'civic'
  ),
  makeLandmark(
    'sadar-hospital',
    'Habiganj 250-Bed Sadar Hospital',
    'হবিগঞ্জ সদর আধুনিক হাসপাতাল',
    24.37354,
    91.41764,
    6,
    'Hospital Road',
    'verified_gps',
    'OSM Node 2332892996',
    '250-bed district modern hospital and Sheikh Hasina Medical College cluster east of Old Khowai.',
    'hospital'
  ),
  makeLandmark(
    'fire-service',
    'Habiganj Fire Service & Civil Defense',
    'হবিগঞ্জ ফায়ার সার্ভিস',
    24.37071,
    91.41624,
    8,
    'Main Road South',
    'verified_gps',
    'OSM Way 626875030',
    'District Fire Service & Civil Defense emergency station.',
    'civic'
  ),
  makeLandmark(
    'bus-terminal',
    'Habiganj Main Bus Station',
    'হবিগঞ্জ প্রধান বাস স্ট্যান্ড',
    24.36803,
    91.4112,
    8,
    'Bus Stand / Sultan Mahmudpur',
    'verified_gps',
    'OSM Way 430724522',
    'Central inter-district bus terminal serving Dhaka, Sylhet & Shayestaganj along Bypass Road.',
    'terminal'
  ),
  makeLandmark(
    'central-eidgah',
    'Habiganj Central Eidgah',
    'হবিগঞ্জ কেন্দ্রীয় ঈদগাহ',
    24.36543,
    91.41866,
    9,
    'Shayestanagar',
    'verified_gps',
    'OSM Way 375402038',
    'Historic central Eidgah prayer grounds along Eidgah Road in Ward 09.',
    'monument'
  ),
  makeLandmark(
    'sayestanagar-kacha-bazar',
    'Shayestanagar Kacha Bazar',
    'শায়েস্তানগর কাঁচা বাজার',
    24.36652,
    91.41938,
    9,
    'Shayestanagar',
    'verified_gps',
    'OSM Way 430739455',
    'Major southern daily fresh produce & fish market on Habiganj Main Road.',
    'market'
  ),
  makeLandmark(
    'sp-office-police-lines',
    'SP Office (Superintendent of Police)',
    'পুলিশ সুপারের কার্যালয় হবিগঞ্জ',
    24.36387,
    91.42098,
    8,
    'Police Lines / Bahula Border',
    'verified_gps',
    'OSM Way 626882083',
    'Office of the Superintendent of Police & Police Lines complex in south Habiganj.',
    'civic'
  ),
  makeLandmark(
    'diabetes-hospital',
    'Habiganj Diabetes Hospital',
    'হবিগঞ্জ ডায়াবেটিস হাসপাতাল',
    24.36992,
    91.42736,
    9,
    'East Shayestanagar',
    'verified_gps',
    'OSM Way 626856659',
    'Specialized diabetes hospital on the eastern municipal corridor.',
    'hospital'
  ),
];

export const PLAYER_SPAWN = {
  x: -10.2,
  z: -64,
  yaw: -Math.PI / 2,
};

// === CURATED VERIFIED CIVIC MODELS + REAL OSM BUILDING POLYGONS (ZERO SYNTHETIC FILLER) ===
const VERIFIED_CORE_BUILDINGS: BuildingDef[] = [
  {
    id: 'b-pourashava',
    name: 'Habiganj Pourashava Office',
    signboardText: 'HABIGANJ POURASHAVA',
    district: 'Station Road',
    ward: 5,
    category: 'government',
    provenance: 'verified_landmark',
    sourceNote: 'GPS 24.38083N 91.41444E',
    x: 24,
    z: -395,
    width: 36,
    depth: 24,
    floors: 3,
    rotationY: -Math.PI / 2,
    color: '#efe7d8',
    accentColor: '#047857',
    roofType: 'civic_arch',
    lWing: true,
    compoundWall: true,
    verifiedModel: true,
    enterable: true,
    interiorLabel: 'Pourashava Municipal Counter',
  },
  {
    id: 'b-school-college',
    name: 'Habiganj Govt. High School',
    signboardText: 'HABIGANJ GOVT HIGH SCHOOL',
    district: 'Purato Jail Road',
    ward: 5,
    category: 'school',
    provenance: 'verified_landmark',
    sourceNote: 'OSM Way 375408483 (24.37952N 91.41219E)',
    x: -264.6,
    z: -224.2,
    width: 44,
    depth: 20,
    floors: 3,
    rotationY: 0,
    color: '#deb98b',
    accentColor: '#991b1b',
    roofType: 'civic_arch',
    lWing: true,
    compoundWall: true,
    verifiedModel: true,
    enterable: true,
    interiorLabel: 'School Administration Hall',
  },
  {
    id: 'b-town-hall',
    name: 'Habiganj Town Hall Auditorium',
    signboardText: 'HABIGANJ TOWN HALL',
    district: 'Town Hall',
    ward: 5,
    category: 'government',
    provenance: 'verified_landmark',
    sourceNote: 'Central Town Hall Axis',
    x: 22,
    z: -68,
    width: 34,
    depth: 22,
    floors: 2,
    rotationY: -Math.PI / 2,
    color: '#eae3d5',
    accentColor: '#1d4ed8',
    roofType: 'civic_arch',
    verifiedModel: true,
    enterable: true,
    interiorLabel: 'Town Hall Auditorium',
  },
  {
    id: 'b-shaheed-minar',
    name: 'Habiganj Central Shaheed Minar',
    district: 'Town Hall Plaza',
    ward: 5,
    category: 'monument',
    provenance: 'verified_landmark',
    sourceNote: 'Town Hall Central Plaza',
    x: 20,
    z: 22,
    width: 18,
    depth: 14,
    floors: 1,
    rotationY: 0,
    color: '#f8fafc',
    roofType: 'monument',
    verifiedModel: true,
  },
  ...COLLEGE_ROAD_BUILDINGS,
  ...BRINDABAN_CAMPUS_BUILDINGS,
  {
    id: 'b-jalal-stadium',
    osmWayId: 430722564,
    name: 'Habiganj Jalal Stadium (Back Rd)',
    signboardText: 'JALAL STADIUM HABIGANJ',
    district: 'Back Road',
    ward: 7,
    category: 'stadium',
    provenance: 'verified_landmark',
    sourceNote: 'OSM Way 430722564 (24.37459N 91.41400E)',
    x: -81.3,
    z: 327.6,
    width: 124,
    depth: 108,
    floors: 2,
    rotationY: 0,
    color: '#cbd5e1',
    accentColor: '#16a34a',
    roofType: 'stadium',
    verifiedModel: true,
  },
  {
    id: 'b-adhunik-stadium',
    osmWayId: 665640961,
    name: 'Habiganj Adhunik Stadium (Bypass Rd)',
    signboardText: 'HABIGANJ ADHUNIK STADIUM',
    district: 'Rajnagar / Bypass Road',
    ward: 8,
    category: 'stadium',
    provenance: 'verified_landmark',
    sourceNote: 'OSM Way 665640961 (24.37286N 91.40854E)',
    x: -620.5,
    z: 517.7,
    width: 192,
    depth: 164,
    floors: 2,
    rotationY: 0.14,
    color: '#cbd5e1',
    accentColor: '#0284c7',
    roofType: 'stadium',
    verifiedModel: true,
  },
  {
    id: 'b-dc-office',
    name: 'DC Office (Deputy Commissioner)',
    signboardText: 'DC OFFICE HABIGANJ',
    district: 'Administrative Zone',
    ward: 7,
    category: 'government',
    provenance: 'verified_landmark',
    sourceNote: 'OSM Node 3787807793 (24.37502N 91.41560E)',
    x: 82,
    z: 282,
    width: 42,
    depth: 22,
    floors: 3,
    rotationY: Math.PI,
    color: '#f1ebe1',
    accentColor: '#065f46',
    roofType: 'civic_arch',
    lWing: true,
    compoundWall: true,
    verifiedModel: true,
    enterable: true,
    interiorLabel: 'District Collectorate Reception',
  },
  {
    id: 'b-judge-court',
    name: 'Habiganj Zila Judge Court',
    signboardText: 'ZILA JUDGE COURT',
    district: 'Court Area',
    ward: 7,
    category: 'government',
    provenance: 'verified_landmark',
    sourceNote: 'Judiciary.gov.bd (West of Old Khowai)',
    x: 146,
    z: 282,
    width: 40,
    depth: 22,
    floors: 3,
    rotationY: Math.PI,
    color: '#e5ddd0',
    accentColor: '#7c2d12',
    roofType: 'civic_arch',
    compoundWall: true,
    verifiedModel: true,
  },
  {
    id: 'b-sadar-hospital',
    name: 'Habiganj 250-Bed Sadar Hospital',
    signboardText: 'SADAR HOSPITAL 250 BED',
    district: 'Hospital Road',
    ward: 6,
    category: 'hospital',
    provenance: 'verified_landmark',
    sourceNote: 'OSM Node 2332892996 (24.37354N 91.41764E)',
    x: 285,
    z: 439,
    width: 52,
    depth: 28,
    floors: 5,
    rotationY: Math.PI,
    color: '#f8fafc',
    accentColor: '#dc2626',
    roofType: 'civic_arch',
    lWing: true,
    compoundWall: true,
    verifiedModel: true,
    enterable: true,
    interiorLabel: 'Sadar Hospital Emergency Lobby',
  },
  {
    id: 'b-bus-terminal',
    osmWayId: 430724522,
    name: 'Habiganj Main Bus Station',
    signboardText: 'HABIGANJ MAIN BUS TERMINAL',
    district: 'Bus Terminal',
    ward: 8,
    category: 'terminal',
    provenance: 'verified_landmark',
    sourceNote: 'OSM Way 430724522 (24.36803N 91.41120E)',
    x: -365.4,
    z: 1049.2,
    width: 64,
    depth: 38,
    floors: 1,
    rotationY: 0,
    color: '#e2e8f0',
    accentColor: '#ea580c',
    roofType: 'terminal',
    verifiedModel: true,
  },
];

const OSM_PALETTE = ['#e7dfd4', '#dde5ed', '#e8d8c8', '#dce8e1', '#f0e6d8', '#e5e7eb'];

function mergeAllVerifiedAndOsmBuildings(): BuildingDef[] {
  const list: BuildingDef[] = [...VERIFIED_CORE_BUILDINGS, ...COMMERCIAL_BUILDINGS];
  const skipOsmIds = new Set<number>([430722564, 665640961, 430724522]);

  OSM_BUILDINGS.forEach((ob, idx) => {
    if (skipOsmIds.has(ob.osmWayId)) return;
    // Deduplicate against curated civic / campus / College Road / Commercial buildings within 18m
    const nearCurated = list.some((b) => Math.hypot(b.x - ob.x, b.z - ob.z) < 18);
    if (nearCurated) return;

    const ward = getWardAt(ob.x, ob.z);
    const isInstitutional =
      ob.category === 'government' ||
      ob.category === 'hospital' ||
      ob.category === 'school' ||
      ob.category === 'mosque' ||
      ob.category === 'market';

    list.push({
      id: ob.id,
      osmWayId: ob.osmWayId,
      name: ob.name,
      signboardText: ob.name.startsWith('OSM ') ? undefined : ob.name.slice(0, 32).toUpperCase(),
      district: ward.areaName,
      ward: ward.id,
      category: ob.category,
      provenance: isInstitutional ? 'verified_landmark' : 'master_plan_corridor',
      sourceNote: `OSM Way ${ob.osmWayId}${ob.heightEstimated ? ' (Height Estimated)' : ' (OSM building:levels)'}`,
      x: ob.x,
      z: ob.z,
      width: ob.width,
      depth: ob.depth,
      floors: ob.floors,
      heightEstimated: ob.heightEstimated,
      footprint: ob.footprint,
      rotationY: ob.rotationY,
      color:
        ob.category === 'mosque'
          ? '#ecfdf5'
          : ob.category === 'hospital'
            ? '#f8fafc'
            : OSM_PALETTE[idx % OSM_PALETTE.length],
      accentColor:
        ob.category === 'mosque'
          ? '#059669'
          : ob.category === 'hospital'
            ? '#dc2626'
            : ob.category === 'government'
              ? '#047857'
              : '#334155',
      roofType: ob.roofType,
      verifiedModel: true,
    });
  });

  return list;
}

export const BUILDINGS: BuildingDef[] = mergeAllVerifiedAndOsmBuildings();
export { COMMERCIAL_BUILDINGS, COMMERCIAL_MISSING_REFERENCES, getCommercialReconstructionStats };

export const MISSIONS: MissionDef[] = (() => {
  const poura = geoToWorld(24.38083, 91.41444);
  const adhunik = geoToWorld(24.37286, 91.40854);
  const hospital = geoToWorld(24.37354, 91.41764);
  const bus = geoToWorld(24.36803, 91.4112);
  const umed = geoToWorld(24.39558, 91.41294);
  return [
    {
      id: 'm-1',
      title: 'Municipal File to Pourashava',
      giver: 'Rafiq Mia (Chowdhury Bazar)',
      description:
        'Carry the Ward 04 trade ledger south along Habiganj Main Road to Habiganj Pourashava Office.',
      targetX: poura.x,
      targetZ: poura.z,
      targetName: 'Habiganj Pourashava Office',
      rewardBDT: 800,
      completionLine: 'Trade ledger logged at Habiganj Pourashava! (+৳800)',
    },
    {
      id: 'm-2',
      title: 'Emergency Supplies to Sadar Hospital',
      giver: 'Salma Begum (Pourashava)',
      description:
        'Deliver urgent medical supplies across the Old Khowai River crossing to 250-Bed Sadar Hospital.',
      targetX: hospital.x,
      targetZ: hospital.z,
      targetName: 'Habiganj 250-Bed Sadar Hospital',
      rewardBDT: 1000,
      completionLine: 'Medical supplies delivered to Sadar Hospital! (+৳1000)',
    },
    {
      id: 'm-3',
      title: 'Cricket Match at Adhunik Stadium',
      giver: 'Tanvir Ahmed (Brindaban College)',
      description:
        'Head southwest across Bypass Road (R240) to Habiganj Adhunik Stadium (distinct from Jalal Stadium on Back Rd).',
      targetX: adhunik.x,
      targetZ: adhunik.z,
      targetName: 'Habiganj Adhunik Stadium',
      rewardBDT: 900,
      completionLine: 'Arrived at Habiganj Adhunik Stadium on Bypass Road! (+৳900)',
    },
    {
      id: 'm-4',
      title: 'Passenger Pickup at Bus Station',
      giver: 'Kamrul Islam (Terminal)',
      description:
        'Drive along Court Station Road / Bypass Road to Habiganj Main Bus Station in Ward 08.',
      targetX: bus.x,
      targetZ: bus.z,
      targetName: 'Habiganj Main Bus Station',
      rewardBDT: 1000,
      completionLine: 'Passengers picked up at Habiganj Main Bus Station! (+৳1000)',
    },
    {
      id: 'm-5',
      title: 'North Ward Survey: Ummednagar',
      giver: 'Pourashava GIS Team',
      description:
        'Cross the Khowai River bridge north along Habiganj–Nabiganj Road into Ward 01 Ummednagar.',
      targetX: umed.x,
      targetZ: umed.z,
      targetName: 'Ummednagar (Ward 01 North)',
      rewardBDT: 1300,
      completionLine: 'Ward 01 Ummednagar northern boundary survey verified! (+৳1300)',
    },
  ];
})();

export interface VehicleSpawnDef {
  id: string;
  kind: VehicleKind;
  label: string;
  x: number;
  z: number;
  yaw: number;
  color: string;
}

export const INITIAL_PLAYER_VEHICLES: VehicleSpawnDef[] = [
  { id: 'v-cng-1', kind: 'cng', label: 'CNG Auto-Rickshaw', x: -16, z: -72, yaw: Math.PI, color: '#15803d' },
  { id: 'v-rickshaw-1', kind: 'rickshaw', label: 'Bangla Rickshaw', x: -20, z: -340, yaw: 0, color: '#dc2626' },
  { id: 'v-moto-1', kind: 'motorcycle', label: 'Commuter Motorcycle', x: 106, z: 245, yaw: -Math.PI / 2, color: '#1d4ed8' },
  { id: 'v-car-1', kind: 'car', label: 'Private Sedan', x: -24, z: 185, yaw: Math.PI, color: '#e2e8f0' },
  { id: 'v-bus-1', kind: 'bus', label: 'Habiganj Local Bus', x: -342, z: 985, yaw: Math.PI / 2, color: '#ea580c' },
  { id: 'v-bike-1', kind: 'bicycle', label: 'Town Bicycle', x: -248, z: -200, yaw: Math.PI / 3, color: '#0f766e' },
  { id: 'v-cng-2', kind: 'cng', label: 'CNG Auto-Rickshaw', x: -246, z: -1180, yaw: 0, color: '#16a34a' },
  { id: 'v-rickshaw-2', kind: 'rickshaw', label: 'Bangla Rickshaw', x: 280, z: 405, yaw: Math.PI, color: '#b91c1c' },
  { id: 'v-rickshaw-college', kind: 'rickshaw', label: 'College Rd Rickshaw', x: -272, z: 20, yaw: Math.PI, color: '#0284c7' },
  { id: 'v-cng-bottola', kind: 'cng', label: 'Bot-tola CNG', x: -272, z: 325, yaw: -Math.PI / 2, color: '#15803d' },
];

export interface NpcSpawnDef {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  dialogue: string;
  shirtColor: string;
  withBackpack?: boolean;
}

export const NAMED_NPCS: NpcSpawnDef[] = [
  {
    id: 'npc-rafiq',
    name: 'Rafiq Mia',
    role: 'Tea Stall Owner (Ward 04)',
    x: -220,
    z: -1160,
    dialogue:
      'As-salamu alaykum! Chowdhury Bazar sits just south of the Khowai bridge—Main Road leads straight to Town Hall & Shayestanagar.',
    shirtColor: '#f59e0b',
  },
  {
    id: 'npc-clerk',
    name: 'Salma Begum',
    role: 'Pourashava Officer (Ward 05)',
    x: -4,
    z: -368,
    dialogue:
      'Welcome to Habiganj Pourashava! Ward 01 lies north across the Khowai in Ummednagar, while Ward 08 & 09 cover the southern corridor.',
    shirtColor: '#0ea5e9',
  },
  {
    id: 'npc-doctor',
    name: 'Dr. Mahmud Hasan',
    role: '250-Bed Sadar Hospital (Ward 06)',
    x: 274,
    z: 416,
    dialogue:
      'Sadar Hospital serves the whole district east of the Old Khowai channel along Hospital Road.',
    shirtColor: '#f8fafc',
  },
  {
    id: 'npc-student',
    name: 'Tanvir Ahmed',
    role: 'Brindaban Govt. College (College Road)',
    x: -276,
    z: 336,
    dialogue:
      'Welcome to Bot-tola Chottor! Jalal Stadium is east along Back Road, while Adhunik Stadium sits across Bypass Road to the southwest.',
    shirtColor: '#6366f1',
    withBackpack: true,
  },
  {
    id: 'npc-professor',
    name: 'Prof. Anisur Rahman',
    role: 'Zilla Parishad Auditorium (College Road)',
    x: -255,
    z: -24,
    dialogue:
      'Zilla Parishad Auditorium stands here on College Road north of Brindaban Govt. College.',
    shirtColor: '#0f766e',
  },
  {
    id: 'npc-dispatcher',
    name: 'Kamrul Islam',
    role: 'Bus Terminal Supervisor (Ward 08)',
    x: -355,
    z: 995,
    dialogue:
      'Coaches to Dhaka, Sylhet, and Shayestaganj depart right here from Habiganj Main Bus Station!',
    shirtColor: '#ea580c',
  },
  ...BRINDABAN_CAMPUS_NPCS.filter((n) => n.isStatic).map((n) => ({
    id: n.id,
    name: n.name,
    role: n.role,
    x: n.x,
    z: n.z,
    dialogue: n.dialogue,
    shirtColor: n.shirtColor,
    withBackpack: n.withBackpack,
  })),
];

export function isWaterAt(x: number, z: number): boolean {
  // 1. Check rotated bridge OBB decks first — bridges carry traffic over water cleanly
  for (const br of BRIDGE_CROSSINGS) {
    const dx = x - br.x;
    const dz = z - br.z;
    const cos = Math.cos(br.yaw);
    const sin = Math.sin(br.yaw);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= br.width * 0.5 + 1.4 && Math.abs(lz) <= br.span * 0.5 + 2.5) {
      return false;
    }
  }

  // 2. River Khowai (OSM Way 133807038)
  if (distToPolyline(x, z, KHOWAI_RIVER_POLYLINE).dist < KHOWAI_RIVER_HALF_WIDTH) {
    return true;
  }

  // 3. Old Khowai River (OSM Ways 1182293744 & 1188106949)
  for (const op of OLD_KHOWAI_PATHS) {
    if (distToPolyline(x, z, op.points).dist < OLD_KHOWAI_HALF_WIDTH) {
      return true;
    }
  }

  // 4. Canals, Ummednagar Khal & Rampur Khal Streams
  for (const c of CANALS_DRAINS) {
    const hw = c.kind === 'canal' ? 3.2 : c.kind === 'stream' ? 2.5 : 1.4;
    if (distToPolyline(x, z, c.points).dist < hw) {
      return true;
    }
  }

  // 5. Brindaban Campus Pond (College Pukur)
  if (
    Math.abs(x - BRINDABAN_CAMPUS_POND.x) < BRINDABAN_CAMPUS_POND.width * 0.5 &&
    Math.abs(z - BRINDABAN_CAMPUS_POND.z) < BRINDABAN_CAMPUS_POND.depth * 0.5
  ) {
    return true;
  }

  // 6. Verified Ponds, Lakes, Oxbow Basins, Railway Borrow Pits & Goshaipur/Ummednagar Beels
  for (const wp of WATER_POLYGONS) {
    if (Math.abs(x - wp.cx) > 160 || Math.abs(z - wp.cz) > 160) continue;
    if (pointInPolygon(x, z, wp.points)) {
      return true;
    }
  }

  return false;
}

export function getDistrictName(x: number, z: number): string {
  if (pointInPolygon(x, z, BRINDABAN_CAMPUS_BOUNDARY)) {
    return 'Brindaban Govt. College Campus';
  }
  return getWardAt(x, z).areaName;
}

export function clampWorldPos(val: number): number {
  return Math.max(-WORLD_HALF_EXTENT + 20, Math.min(WORLD_HALF_EXTENT - 20, val));
}

export function getBridgeDeckSurfaceY(br: BridgeCrossingDef, lz: number): number {
  const t = Math.max(0, 1 - Math.abs(lz) / (br.span * 0.5));
  const arch = br.isKhowai ? 4.4 : br.isCanal ? 0.55 : 1.35;
  const offset = br.isKhowai ? BRIDGE_ROAD_SURFACE_OFFSET : OLD_BRIDGE_ROAD_SURFACE_OFFSET;
  return Math.sin(t * Math.PI * 0.5) * arch + offset;
}

// Fast spatial road bucket index so getNearestNonBridgeRoadEdgeDist stays O(1) across 2900+ segments
const ROAD_BUCKET_SIZE = 250;
const ROAD_BUCKETS = new Map<string, RoadSegment[]>();
const ROAD_SURFACE_BUCKETS = new Map<string, RoadSegment[]>();
(() => {
  for (const seg of ROAD_SEGMENTS) {
    const minBx = Math.floor((Math.min(seg.x1, seg.x2) - seg.width - 15) / ROAD_BUCKET_SIZE);
    const maxBx = Math.floor((Math.max(seg.x1, seg.x2) + seg.width + 15) / ROAD_BUCKET_SIZE);
    const minBz = Math.floor((Math.min(seg.z1, seg.z2) - seg.width - 15) / ROAD_BUCKET_SIZE);
    const maxBz = Math.floor((Math.max(seg.z1, seg.z2) + seg.width + 15) / ROAD_BUCKET_SIZE);
    for (let bx = minBx; bx <= maxBx; bx++) {
      for (let bz = minBz; bz <= maxBz; bz++) {
        const key = `${bx},${bz}`;
        const surfList = ROAD_SURFACE_BUCKETS.get(key) ?? [];
        surfList.push(seg);
        ROAD_SURFACE_BUCKETS.set(key, surfList);
        if (!seg.isBridge) {
          const list = ROAD_BUCKETS.get(key) ?? [];
          list.push(seg);
          ROAD_BUCKETS.set(key, list);
        }
      }
    }
  }
})();

export function getNearestNonBridgeRoadEdgeDist(x: number, z: number): number {
  const bx = Math.floor(x / ROAD_BUCKET_SIZE);
  const bz = Math.floor(z / ROAD_BUCKET_SIZE);
  const local = ROAD_BUCKETS.get(`${bx},${bz}`);
  if (!local || local.length === 0) return 999;
  let minEdge = 999;
  for (const r of local) {
    const d = distToSegment(x, z, r.x1, r.z1, r.x2, r.z2) - r.width * 0.5;
    if (d < minEdge) minEdge = d;
  }
  return minEdge;
}

function isInsideOrientedStrip(
  x: number,
  z: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  halfW: number,
  endExtend: number
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return false;
  const dirX = dx / len;
  const dirZ = dz / len;
  const px = x - x1;
  const pz = z - z1;
  const along = px * dirX + pz * dirZ;
  if (along < -endExtend || along > len + endExtend) return false;
  const lat = Math.abs(-px * dirZ + pz * dirX);
  return lat <= halfW;
}

function getHydrographyGroundHeightAt(x: number, z: number, includeDryBanks = true): number | null {
  // 1. Brindaban Campus Pond (College Pukur)
  const pondHalfW = BRINDABAN_CAMPUS_POND.width * 0.5;
  const pondHalfD = BRINDABAN_CAMPUS_POND.depth * 0.5;
  const pondPad = includeDryBanks ? 1.2 : 0;
  if (
    Math.abs(x - BRINDABAN_CAMPUS_POND.x) < pondHalfW + pondPad &&
    Math.abs(z - BRINDABAN_CAMPUS_POND.z) < pondHalfD + pondPad
  ) {
    const edgeFactor = Math.max(
      Math.abs(x - BRINDABAN_CAMPUS_POND.x) / (pondHalfW + 1.2),
      Math.abs(z - BRINDABAN_CAMPUS_POND.z) / (pondHalfD + 1.2)
    );
    return -0.75 * Math.max(0.18, 1 - edgeFactor * 0.72);
  }

  // 2. River Khowai bed & sloping alluvial bank
  const distKhowai = distToPolyline(x, z, KHOWAI_RIVER_POLYLINE).dist;
  const khowaiLimit = KHOWAI_RIVER_HALF_WIDTH + (includeDryBanks ? 16 : 0);
  if (distKhowai < khowaiLimit) {
    const t = Math.max(0, 1 - distKhowai / (KHOWAI_RIVER_HALF_WIDTH + 16));
    return -1.45 * t;
  }

  // 3. Old Khowai cutoff oxbow channels
  const oldLimit = OLD_KHOWAI_HALF_WIDTH + (includeDryBanks ? 7 : 0);
  for (const op of OLD_KHOWAI_PATHS) {
    const oldDist = distToPolyline(x, z, op.points).dist;
    if (oldDist < oldLimit) {
      const t = Math.max(0, 1 - oldDist / (OLD_KHOWAI_HALF_WIDTH + 7));
      return -0.82 * t;
    }
  }

  // 4. Canals & Ummednagar Khal beds
  for (const c of CANALS_DRAINS) {
    const canalHalfW = c.kind === 'canal' ? 3.6 : c.kind === 'stream' ? 2.8 : 1.6;
    const cDist = distToPolyline(x, z, c.points).dist;
    if (cDist < canalHalfW + (includeDryBanks ? 4.5 : 0)) {
      const t = Math.max(0, 1 - cDist / (canalHalfW + 4.5));
      return -0.55 * t;
    }
  }

  // 5. Verified Ponds, Oxbow Basins, Beels & Railway Borrow Pits
  for (const wp of WATER_POLYGONS) {
    if (Math.abs(x - wp.cx) > 160 || Math.abs(z - wp.cz) > 160) continue;
    if (pointInPolygon(x, z, wp.points)) {
      return wp.kind === 'beel' ? -0.58 : -0.68;
    }
  }

  return null;
}

/**
 * Underlying alluvial floodplain terrain height for the sculpted grass mesh (without raised road/sidewalk/campus slabs),
 * preventing ground triangles from ever z-fighting or poking up through pavement layers.
 */
export function getTerrainBaseHeightAt(x: number, z: number): number {
  const hydro = getHydrographyGroundHeightAt(x, z, true);
  if (hydro !== null) return hydro;

  if (pointInPolygon(x, z, BRINDABAN_CAMPUS_BOUNDARY)) return 0;
  const roadEdgeDist = getNearestNonBridgeRoadEdgeDist(x, z);
  const blend = roadEdgeDist < 4.5 ? 0 : roadEdgeDist < 14.0 ? (roadEdgeDist - 4.5) / 9.5 : 1;
  if (blend === 0) return 0;

  const rawRelief =
    Math.sin(x * 0.0036) * Math.cos(z * 0.0032) * 0.25 + Math.sin((x + z) * 0.0018) * 0.12;
  return rawRelief * blend;
}

/**
 * Authoritative playable ground/surface height query synchronized with all visual road,
 * sidewalk, curb, bridge deck, campus road/walkway/lawn, plaza, and floodplain geometry.
 */
export function getGroundHeightAt(x: number, z: number): number {
  // 1. Bridge decks (Khowai major arch vs Old Khowai vs canal culvert)
  let maxBridgeY: number | null = null;
  for (let i = 0; i < BRIDGE_CROSSINGS.length; i++) {
    const br = BRIDGE_CROSSINGS[i];
    const dx = x - br.x;
    const dz = z - br.z;
    const cos = Math.cos(br.yaw);
    const sin = Math.sin(br.yaw);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= br.width * 0.5 + 1.0 && Math.abs(lz) <= br.span * 0.5) {
      const deckY = getBridgeDeckSurfaceY(br, lz);
      if (maxBridgeY === null || deckY > maxBridgeY) maxBridgeY = deckY;
    }
  }
  if (maxBridgeY !== null) return maxBridgeY;

  // 2. Submerged water beds (dry bank aprons are applied after road/sidewalk checks)
  const submergedHydro = getHydrographyGroundHeightAt(x, z, false);
  if (submergedHydro !== null) return submergedHydro;

  // 3. Bot-tola Chottor stepped octagon monument plaza (sits on College Rd primary junction)
  const botDist = Math.hypot(x - BOTTOLA_CHOTTOR.x, z - BOTTOLA_CHOTTOR.z);
  if (botDist <= 4.35) {
    const baseY = ROAD_ELEVATION_BY_HIERARCHY.primary;
    if (botDist <= 1.25) return baseY + 0.84;
    if (botDist <= 3.5) return baseY + 0.55;
    return baseY + 0.34;
  }

  // 4. Brindaban Govt. College Main Campus surfaces (including Main Gate approach outside wall)
  for (let i = 0; i < BRINDABAN_INTERNAL_ROADS.length; i++) {
    const r = BRINDABAN_INTERNAL_ROADS[i];
    if (isInsideOrientedStrip(x, z, r.x1, r.z1, r.x2, r.z2, r.width * 0.5, 1.1)) {
      return CAMPUS_ROAD_SURFACE_Y;
    }
  }
  if (Math.abs(x - -261) <= 6.5 && Math.abs(z - 369) <= 5.0) {
    return CAMPUS_MINAR_APRON_Y;
  }
  for (let i = 0; i < BRINDABAN_WALKWAYS.length; i++) {
    const w = BRINDABAN_WALKWAYS[i];
    if (isInsideOrientedStrip(x, z, w.x1, w.z1, w.x2, w.z2, w.width * 0.5, 0.5)) {
      return CAMPUS_WALKWAY_SURFACE_Y;
    }
  }
  for (let i = 0; i < BRINDABAN_CAMPUS_LAWNS.length; i++) {
    const lw = BRINDABAN_CAMPUS_LAWNS[i];
    if (Math.abs(x - lw.x) <= lw.w * 0.5 && Math.abs(z - lw.z) <= lw.d * 0.5) {
      return CAMPUS_LAWN_SURFACE_Y;
    }
  }
  const inCampusBoundary = pointInPolygon(x, z, BRINDABAN_CAMPUS_BOUNDARY);

  // 5. City Road Network (Carriageways, Curbs, Sidewalks, Drains) via O(1) spatial bucket
  const bx = Math.floor(x / ROAD_BUCKET_SIZE);
  const bz = Math.floor(z / ROAD_BUCKET_SIZE);
  const local = ROAD_SURFACE_BUCKETS.get(`${bx},${bz}`);
  let maxCarriagewayY = -1;
  let onCurb = false;
  let onSidewalk = false;
  let onDrain = false;
  let minOuterEdgeDist = 999;
  let outerEdgeRefY = 0.14;

  if (local) {
    for (let i = 0; i < local.length; i++) {
      const r = local[i];
      const d = distToSegment(x, z, r.x1, r.z1, r.x2, r.z2);
      const halfW = r.width * 0.5;
      const roadY = ROAD_ELEVATION_BY_HIERARCHY[r.hierarchy];

      if (d <= halfW + 0.02) {
        if (roadY > maxCarriagewayY) maxCarriagewayY = roadY;
        continue;
      }

      if (r.hasSidewalk) {
        const swWidth = SIDEWALK_WIDTH_BY_HIERARCHY[r.hierarchy];
        const swOuter = halfW + CURB_WIDTH + swWidth;
        if (d <= halfW + CURB_WIDTH) {
          onCurb = true;
        } else if (d <= swOuter) {
          onSidewalk = true;
        }
        const edgeD = d - swOuter;
        if (edgeD >= 0 && edgeD < minOuterEdgeDist) {
          minOuterEdgeDist = edgeD;
          outerEdgeRefY = SIDEWALK_TOP_Y;
        }
      } else {
        const edgeD = d - halfW;
        if (edgeD >= 0 && edgeD < minOuterEdgeDist) {
          minOuterEdgeDist = edgeD;
          outerEdgeRefY = roadY;
        }
      }

      if (r.hasDrain) {
        const drainOffset = r.hasSidewalk
          ? halfW + (r.hierarchy === 'primary' ? 2.85 : 2.35)
          : halfW + 0.58;
        if (Math.abs(d - drainOffset) <= 0.48) {
          onDrain = true;
        }
      }
    }
  }

  if (maxCarriagewayY >= 0) return maxCarriagewayY;
  if (onCurb) return CURB_TOP_Y;
  if (onSidewalk) return SIDEWALK_TOP_Y;
  if (onDrain) return DRAIN_SURFACE_Y;
  if (inCampusBoundary) return 0;

  const terrainY = getTerrainBaseHeightAt(x, z);
  if (minOuterEdgeDist < 1.2) {
    const t = minOuterEdgeDist / 1.2;
    return outerEdgeRefY * (1 - t) + terrainY * t;
  }
  return terrainY;
}
