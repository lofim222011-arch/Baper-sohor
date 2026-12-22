import {
  GisCanalPath,
  GisOsmBuildingRecord,
  GisRoadSegment,
  GisWaterPolygon,
  OSM_BUILDINGS,
  OSM_CANALS_DRAINS,
  OSM_ROAD_SEGMENTS,
  OSM_WATER_POLYGONS,
} from './gis/habiganjGisData';
import { COLLEGE_ROAD_BUILDINGS } from './collegeRoadData';
import { BRINDABAN_CAMPUS_BUILDINGS } from './brindabanCampusData';

export type WaterFeatureKind =
  | 'river'
  | 'oxbow'
  | 'oxbow_basin'
  | 'canal'
  | 'drain'
  | 'beel'
  | 'railway_borrow_pit'
  | 'pond'
  | 'lake';

export type WaterFeatureStatus =
  | 'current_active'
  | 'historical_cutoff_oxbow'
  | 'historical_fragmented'
  | 'seasonal_wetland'
  | 'excluded_false_positive'
  | 'excluded_fabricated'
  | 'excluded_unbuilt_proposed';

export interface VerifiedWaterPolygon extends GisWaterPolygon {
  kind: WaterFeatureKind;
  status: WaterFeatureStatus;
  sourceDataset: string;
}

export interface VerifiedCanalPath extends GisCanalPath {
  id: string;
  name: string;
  status: WaterFeatureStatus;
  sourceDataset: string;
}

export interface WaterwayValidationRecord {
  name: string;
  status: WaterFeatureStatus;
  worldCenter: string;
  approxGeo: string;
  sourceDatasets: string;
  geometryVerification: 'verified' | 'sanitized_shoreline' | 'excluded';
  remainingUncertainty: string;
}

// Historical fragmented Railway Canal Corridor borrow pits (Map 2.1 & Fig 11-20)
const RAILWAY_BORROW_PIT_OSM_IDS = new Set<number>([
  665640920,
  665640921,
  665640928,
  665640945,
  665640949,
  665640950,
  665640951,
  665640959,
]);

// Widened Old Khowai oxbow basins that overlap OLD_KHOWAI_OSM_PATHS[0] centerline
const OLD_KHOWAI_BASIN_OSM_IDS = new Set<number>([665640931, 665640932]);

function distToSegLocal(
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

function subdivideLongEdges(pts: [number, number][], maxSegLen = 8): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[(i + 1) % pts.length];
    out.push([ax, az]);
    const len = Math.hypot(bx - ax, bz - az);
    if (len > maxSegLen) {
      const steps = Math.ceil(len / maxSegLen);
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        out.push([
          Number((ax + (bx - ax) * t).toFixed(1)),
          Number((az + (bz - az) * t).toFixed(1)),
        ]);
      }
    }
  }
  return out;
}

interface SimpleBuildingBox {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  rotationY: number;
  isStadium: boolean;
}

function collectObstacleBuildings(): SimpleBuildingBox[] {
  const boxes: SimpleBuildingBox[] = [
    // Curated core civic buildings matching VERIFIED_CORE_BUILDINGS in mapData.ts
    { id: 'b-pourashava', x: 24, z: -395, width: 36, depth: 24, rotationY: -Math.PI / 2, isStadium: false },
    { id: 'b-school-college', x: -264.6, z: -224.2, width: 44, depth: 20, rotationY: 0, isStadium: false },
    { id: 'b-town-hall', x: 22, z: -68, width: 34, depth: 22, rotationY: -Math.PI / 2, isStadium: false },
    { id: 'b-shaheed-minar', x: 20, z: 22, width: 18, depth: 14, rotationY: 0, isStadium: false },
    { id: 'b-jalal-stadium', x: -81.3, z: 327.6, width: 124, depth: 108, rotationY: 0, isStadium: true },
    { id: 'b-adhunik-stadium', x: -620.5, z: 517.7, width: 192, depth: 164, rotationY: 0.14, isStadium: true },
    { id: 'b-dc-office', x: 82, z: 282, width: 42, depth: 22, rotationY: Math.PI, isStadium: false },
    { id: 'b-judge-court', x: 146, z: 282, width: 40, depth: 22, rotationY: Math.PI, isStadium: false },
    { id: 'b-sadar-hospital', x: 285, z: 439, width: 52, depth: 28, rotationY: Math.PI, isStadium: false },
    { id: 'b-bus-terminal', x: -365.4, z: 1049.2, width: 64, depth: 38, rotationY: 0, isStadium: false },
  ];

  for (const cb of [...COLLEGE_ROAD_BUILDINGS, ...BRINDABAN_CAMPUS_BUILDINGS]) {
    if (cb.id.startsWith('bc-')) continue;
    boxes.push({
      id: cb.id,
      x: cb.x,
      z: cb.z,
      width: cb.width,
      depth: cb.depth,
      rotationY: cb.rotationY,
      isStadium: false,
    });
  }

  for (const ob of OSM_BUILDINGS as GisOsmBuildingRecord[]) {
    if (ob.osmWayId === 430722564 || ob.osmWayId === 665640961 || ob.osmWayId === 430724522) continue;
    boxes.push({
      id: ob.id,
      x: ob.x,
      z: ob.z,
      width: ob.width,
      depth: ob.depth,
      rotationY: ob.rotationY,
      isStadium: ob.category === 'stadium',
    });
  }
  return boxes;
}

function pointViolatesObstacles(
  px: number,
  pz: number,
  nonBridgeRoads: GisRoadSegment[],
  buildings: SimpleBuildingBox[]
): boolean {
  for (let i = 0; i < nonBridgeRoads.length; i++) {
    const r = nonBridgeRoads[i];
    // Quick bbox filter before exact segment distance
    const minX = Math.min(r.x1, r.x2) - r.width - 4;
    const maxX = Math.max(r.x1, r.x2) + r.width + 4;
    const minZ = Math.min(r.z1, r.z2) - r.width - 4;
    const maxZ = Math.max(r.z1, r.z2) + r.width + 4;
    if (px < minX || px > maxX || pz < minZ || pz > maxZ) continue;
    if (distToSegLocal(px, pz, r.x1, r.z1, r.x2, r.z2) - r.width * 0.5 < 1.8) {
      return true;
    }
  }

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (Math.abs(px - b.x) > Math.max(b.width, b.depth) + 4) continue;
    if (Math.abs(pz - b.z) > Math.max(b.width, b.depth) + 4) continue;
    const dx = px - b.x;
    const dz = pz - b.z;
    const cos = Math.cos(-b.rotationY);
    const sin = Math.sin(-b.rotationY);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const pad = b.isStadium ? 1.2 : 2.2;
    if (Math.abs(lx) < b.width * 0.5 + pad && Math.abs(lz) < b.depth * 0.5 + pad) {
      if (b.isStadium) {
        const rx = b.width * 0.5 + pad;
        const rz = b.depth * 0.5 + pad;
        if ((lx * lx) / (rx * rx) + (lz * lz) / (rz * rz) < 1.0) return true;
      } else {
        return true;
      }
    }
  }
  return false;
}

function sanitizeWaterPolygon(
  wp: GisWaterPolygon,
  nonBridgeRoads: GisRoadSegment[],
  buildings: SimpleBuildingBox[]
): [number, number][] {
  // Clamp College Road corridor tails strictly to their true side of College Road (x = -267)
  let seedPts: [number, number][] = wp.points.map(([x, z]) => {
    if (wp.osmWayId === 665640921 && x > -272.8) return [-272.8, z];
    if (wp.osmWayId === 665640950 && x < -261.2) return [-261.2, z];
    return [x, z];
  });

  seedPts = subdivideLongEdges(seedPts, 8);
  const out: [number, number][] = [];

  for (let i = 0; i < seedPts.length; i++) {
    let [px, pz] = seedPts[i];
    for (let iter = 0; iter < 30; iter++) {
      if (!pointViolatesObstacles(px, pz, nonBridgeRoads, buildings)) break;
      const vx = wp.cx - px;
      const vz = wp.cz - pz;
      const len = Math.hypot(vx, vz);
      if (len < 1.4) break;
      px += (vx / len) * 1.1;
      pz += (vz / len) * 1.1;
    }
    out.push([Number(px.toFixed(1)), Number(pz.toFixed(1))]);
  }
  return out;
}

function polygonAreaM2(pts: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) * 0.5;
}

function polygonCentroid(pts: [number, number][]): [number, number] {
  let sx = 0;
  let sz = 0;
  for (const [x, z] of pts) {
    sx += x;
    sz += z;
  }
  return [Number((sx / pts.length).toFixed(1)), Number((sz / pts.length).toFixed(1))];
}

function makeVerifiedBeel(
  id: string,
  name: string,
  points: [number, number][],
  sourceDataset: string
): VerifiedWaterPolygon {
  const [cx, cz] = polygonCentroid(points);
  return {
    id,
    osmWayId: 0,
    name,
    kind: 'beel',
    status: 'seasonal_wetland',
    sourceDataset,
    cx,
    cz,
    points,
    areaM2: Number(polygonAreaM2(points).toFixed(1)),
  };
}

/**
 * Map 2.1 Verified Wetland Pockets:
 * - Goshaipur Beel (Ward 06 eastern Bil Area, Low depression, 24.3852°N–24.3890°N, 91.4188°E–91.4226°E)
 * - Ummednagar Khal Bil Basins (Ward 01 northern & central Bil Area, Low pockets, 24.3945°N–24.4005°N, 91.4143°E–91.4160°E)
 * Carefully positioned strictly in unbuilt open pockets clear of all verified OSM roads & buildings.
 */
const VERIFIED_MAP21_WETLANDS: VerifiedWaterPolygon[] = [
  makeVerifiedBeel(
    'goshaipur-beel-main',
    'Goshaipur Beel (Main Wetland Basin)',
    [
      [598, -1042],
      [652, -1048],
      [678, -1022],
      [696, -982],
      [702, -942],
      [685, -912],
      [648, -906],
      [620, -922],
      [608, -962],
      [588, -1005],
    ],
    'LGED Map 2.1 (Habiganj Pourashava Master Plan, Ward 06 Bil Area, Low)'
  ),
  makeVerifiedBeel(
    'goshaipur-beel-north',
    'Goshaipur Beel (North Pocket)',
    [
      [496, -1236],
      [562, -1242],
      [584, -1208],
      [586, -1158],
      [554, -1138],
      [504, -1146],
      [488, -1192],
    ],
    'LGED Map 2.1 (Habiganj Pourashava Master Plan, Ward 06 Bil Area, Low)'
  ),
  makeVerifiedBeel(
    'ummednagar-khal-north-bil',
    'Ummednagar Khal (North Bil Basin)',
    [
      [2, -2498],
      [58, -2492],
      [82, -2435],
      [76, -2368],
      [34, -2344],
      [-6, -2372],
      [-14, -2442],
    ],
    'LGED Map 2.1 (Ward 01 Ummednagar Khal Bil Area, Low)'
  ),
  makeVerifiedBeel(
    'ummednagar-khal-south-bil',
    'Ummednagar Khal (Central Bil Basin)',
    [
      [4, -2142],
      [68, -2132],
      [96, -2064],
      [92, -1978],
      [48, -1936],
      [-12, -1952],
      [-22, -2035],
      [-10, -2106],
    ],
    'LGED Map 2.1 (Ward 01 Ummednagar Khal Bil Area, Low)'
  ),
];

export const VERIFIED_WATER_POLYGONS: VerifiedWaterPolygon[] = (() => {
  const nonBridgeRoads = OSM_ROAD_SEGMENTS.filter((r) => !r.isBridge);
  const buildings = collectObstacleBuildings();

  const sanitizedOsm: VerifiedWaterPolygon[] = OSM_WATER_POLYGONS.map((wp) => {
    const cleanPoints = sanitizeWaterPolygon(wp, nonBridgeRoads, buildings);
    const isOxbowBasin = OLD_KHOWAI_BASIN_OSM_IDS.has(wp.osmWayId);
    const isRailPit = RAILWAY_BORROW_PIT_OSM_IDS.has(wp.osmWayId);
    const kind: WaterFeatureKind = isOxbowBasin
      ? 'oxbow_basin'
      : isRailPit
        ? 'railway_borrow_pit'
        : wp.kind === 'lake'
          ? 'lake'
          : 'pond';
    const status: WaterFeatureStatus = isOxbowBasin
      ? 'historical_cutoff_oxbow'
      : isRailPit
        ? 'historical_fragmented'
        : 'current_active';
    const name = isOxbowBasin
      ? `Old Khowai Oxbow Basin (OSM ${wp.osmWayId})`
      : isRailPit
        ? `Railway Canal Borrow Pit (OSM ${wp.osmWayId})`
        : wp.name;

    return {
      ...wp,
      name,
      kind,
      status,
      sourceDataset: `OpenStreetMap Way ${wp.osmWayId}`,
      points: cleanPoints,
      areaM2: Number(polygonAreaM2(cleanPoints).toFixed(1)),
    };
  });

  return [...sanitizedOsm, ...VERIFIED_MAP21_WETLANDS];
})();

export const VERIFIED_CANALS_DRAINS: VerifiedCanalPath[] = (() => {
  const list: VerifiedCanalPath[] = OSM_CANALS_DRAINS.map((c) => {
    // Trim western end (Main Rd r1937) and eastern end (Dharihata Rd r342) of south-bank drain (Way 758674827)
    const pts: [number, number][] =
      c.osmWayId === 758674827
        ? [[-203.2, -1454.0], ...c.points.slice(1, -1), [-61.5, -1478.2]]
        : c.points;
    return {
      ...c,
      id: `osm-canal-${c.osmWayId}`,
      name:
        c.osmWayId === 758674827
          ? 'Chowdhury Bazar South-Bank Drain'
          : `North-East Boundary Canal (OSM ${c.osmWayId})`,
      points: pts,
      status: 'current_active',
      sourceDataset: `OpenStreetMap Way ${c.osmWayId}`,
    };
  });

  // Ward 01 Ummednagar Khal drainage channel (Map 2.1, strictly clear of Ward 01 lanes)
  list.push({
    id: 'ummednagar-khal-channel',
    osmWayId: 0,
    kind: 'canal',
    tunnel: false,
    name: 'Ummednagar Khal (Ward 01 Channel)',
    points: [
      [-75, -2205],
      [-92, -2120],
      [-65, -2018],
      [-78, -1910],
      [-115, -1815],
      [-148, -1755],
    ],
    status: 'current_active',
    sourceDataset: 'LGED Map 2.1 (Ward 01 Ummednagar Khal)',
  });

  // Rampur Road OSM Bridge Channels (under r2489 & r2492 at 24.3960°N, 91.4260°E)
  list.push({
    id: 'rampur-khal-west',
    osmWayId: 0,
    kind: 'stream',
    tunnel: false,
    name: 'Rampur Khal (West Crossing under Bridge r2489)',
    points: [
      [1122, -2046],
      [1134.5, -2049.5],
      [1148, -2053],
    ],
    status: 'current_active',
    sourceDataset: 'OpenStreetMap Bridge Way 1561737548 Alignment',
  });
  list.push({
    id: 'rampur-khal-east',
    osmWayId: 0,
    kind: 'stream',
    tunnel: false,
    name: 'Rampur Khal (East Crossing under Bridge r2492)',
    points: [
      [1158, -2082],
      [1164, -2062],
      [1172, -2038],
    ],
    status: 'current_active',
    sourceDataset: 'OpenStreetMap Bridge Way 1561737550 Alignment',
  });

  return list;
})();

export const WATERWAY_VALIDATION_RECORDS: WaterwayValidationRecord[] = [
  {
    name: 'Khowai River (Main Active Channel)',
    status: 'current_active',
    worldCenter: 'Sweeping N->W->S perimeter curve (-3079..-204 to 1576..3073)',
    approxGeo: '24.350°N–24.394°N, 91.385°E–91.432°E',
    sourceDatasets: 'OSM Way 133807038 + LGED Map 2.1 + Fig 11-20',
    geometryVerification: 'verified',
    remainingUncertainty:
      'Channel width modeled uniformly (~58m town reach); seasonal dry-season sandbars vary slightly vs monsoon bankfull width.',
  },
  {
    name: 'Old Khowai River (Cutoff Oxbow Channels)',
    status: 'historical_cutoff_oxbow',
    worldCenter: 'North: (193,369)->(419,-1471) | South: (181,462)->(782,1089)',
    approxGeo: '24.368°N–24.391°N, 91.414°E–91.422°E',
    sourceDatasets: 'OSM Ways 1182293744 & 1188106949 + LGED Map 2.1',
    geometryVerification: 'verified',
    remainingUncertainty:
      'Width tightened to ~8.8m (half-width 4.4m) to reflect urban encroachment and clear Pourashava compound; cut off behind Khowai embankments.',
  },
  {
    name: 'Old Khowai Widened Oxbow Basins',
    status: 'historical_cutoff_oxbow',
    worldCenter: '(158, -43) & (199, 243)',
    approxGeo: '24.3752°N–24.3778°N, 91.4164°E–91.4168°E',
    sourceDatasets: 'OSM Ways 665640931 & 665640932',
    geometryVerification: 'sanitized_shoreline',
    remainingUncertainty:
      'Unified at the same oxbow water surface level (-0.08m) as Old Khowai to eliminate stacked duplicate sheets; east shore pulled back ~1.6m from residential street r2212/r1654.',
  },
  {
    name: 'Ummednagar Khal & Ward 01 Bil Basins',
    status: 'current_active',
    worldCenter: 'Ward 01 North: (-14..82, -2498..-2344) & (-75..-148, -2205..-1755)',
    approxGeo: '24.393°N–24.400°N, 91.413°E–91.416°E',
    sourceDatasets: 'LGED Map 2.1 (Ward 01) + OSM Drain Way 758674827',
    geometryVerification: 'verified',
    remainingUncertainty:
      'Channel centerline and Bil pockets digitized from 1:32,360 Map 2.1 WGS84 graticules inside open unbuilt corridors pending high-res municipal survey.',
  },
  {
    name: 'Goshaipur Beel (Ward 06 Wetland Depression)',
    status: 'seasonal_wetland',
    worldCenter: 'Main: (588..702, -1048..-906) | North: (488..586, -1242..-1138)',
    approxGeo: '24.3852°N–24.3890°N, 91.4188°E–91.4226°E',
    sourceDatasets: 'LGED Map 2.1 (Ward 06 labeled Bil Area, Low)',
    geometryVerification: 'verified',
    remainingUncertainty:
      'Subdivided into clear unbuilt seasonal wetland basins around existing OSM village lanes and homestead mounds inside the Map 2.1 hatched depression.',
  },
  {
    name: 'Railway Canal Borrow Pits (Historical Fragmented Corridor)',
    status: 'historical_fragmented',
    worldCenter: '(-314,-215) -> (-235,166) -> (-391,248) -> (-323,545)',
    approxGeo: '24.372°N–24.380°N, 91.410°E–91.413°E',
    sourceDatasets: 'OSM Ways 665640920/921/928/945/949/950/951/959 + LGED Fig 11-20',
    geometryVerification: 'sanitized_shoreline',
    remainingUncertainty:
      'Preserved strictly as separate disconnected historical borrow-pit ponds along the old rail bed; College Rd & High School / Zilla Parishad perimeter vertices pulled back >=1.8m.',
  },
  {
    name: 'Verified OSM Urban Ponds & College Pukur',
    status: 'current_active',
    worldCenter: '44 verified municipal ponds + College Pukur (-222, 472)',
    approxGeo: '24.367°N–24.400°N, 91.405°E–91.420°E',
    sourceDatasets: 'OpenStreetMap natural=water + bgch.edu.bd campus layout',
    geometryVerification: 'sanitized_shoreline',
    remainingUncertainty:
      'Perimeter vertices touching r385, r2386, or Jalal Stadium corner pulled back 1–2m toward centroids to guarantee dry roadbeds & structures.',
  },
  {
    name: 'Rampur Khal & NE Municipal Canals',
    status: 'current_active',
    worldCenter: 'Rampur Bridges (1135,-2050)/(1164,-2062) & NE (1643..2390,-2980)',
    approxGeo: '24.396°N–24.405°N, 91.426°E–91.438°E',
    sourceDatasets: 'OSM Ways 718348233, 718350197 & Bridges 1561737548/50',
    geometryVerification: 'verified',
    remainingUncertainty:
      'Short cross-culvert stream beds aligned directly beneath verified OSM Rampur Rd bridge decks.',
  },
  {
    name: 'Town Hall Dighi (Hardcoded 102, -8) [REMOVED]',
    status: 'excluded_fabricated',
    worldCenter: 'Was (102, -8)',
    approxGeo: '24.37757°N, 91.41581°E',
    sourceDatasets: 'Legacy hardcoded rectangle (absent in OSM & Map 2.1)',
    geometryVerification: 'excluded',
    remainingUncertainty:
      'Deleted completely; overlapped real OSM street Way 1559939916 and duplicated Old Khowai basin Way 665640931.',
  },
  {
    name: 'College Sports Ground & Stadium Duplicate Ovals [EXCLUDED]',
    status: 'excluded_false_positive',
    worldCenter: '(-220, 435) & (-620, 518)',
    approxGeo: '24.37358°N, 91.41251°E',
    sourceDatasets: 'OSM Ways 665640958 & 623207319',
    geometryVerification: 'excluded',
    remainingUncertainty:
      'Confirmed tagging errors in OSM (dry Brindaban sports ground & duplicate inner stadium ring).',
  },
  {
    name: 'Proposed Master Plan Restoration Channels [EXCLUDED]',
    status: 'excluded_unbuilt_proposed',
    worldCenter: 'Various proposed links in LGED Fig 11-20',
    approxGeo: 'N/A',
    sourceDatasets: 'LGED Master Plan 2017–2037 Proposed Concepts',
    geometryVerification: 'excluded',
    remainingUncertainty:
      'Unbuilt future proposals intentionally omitted from present-day active waterways.',
  },
];
