import {
  computePolygonAreaKm2,
  geoToUtm46N,
  utm46NToGeo,
  utm46NToWorld,
  worldToGeo,
} from './geoProjection';
import { ParsedGisImport } from './gisImporter';
import {
  BRIDGE_CROSSINGS,
  BUILDINGS,
  CANALS_DRAINS,
  KHOWAI_RIVER_HALF_WIDTH,
  KHOWAI_RIVER_POLYLINE,
  LANDMARKS,
  MAHALLAHS,
  MASTER_PLAN_ENVELOPE,
  MUNICIPAL_AREA_KM2,
  OLD_KHOWAI_HALF_WIDTH,
  OLD_KHOWAI_PATHS,
  ROAD_ADJACENCY,
  ROAD_NODES,
  ROAD_SEGMENTS,
  WARDS,
  WATER_POLYGONS,
  WATERWAY_VALIDATION_RECORDS,
  distToPolyline,
  distToSegment,
  getCommercialReconstructionStats,
  getNearestNonBridgeRoadEdgeDist,
  isWaterAt,
  pointInPolygon,
} from './mapData';
import type { WaterwayValidationRecord } from './hydrographyData';
import { RoadHierarchy, RoadSurfaceType } from './types';

export interface CoverageAuditReport {
  generatedAt: string;
  boundary: {
    bbsAreaKm2: number;
    dpheAreaKm2: number;
    masterPlanEnvelopeKm2: number;
    wardCount: number;
    mahallahCount: number;
    discrepancyNote: string;
    wardBreakdown: { id: number; areaName: string; areaKm2: number; mahallahCount: number }[];
  };
  roads: {
    segmentCount: number;
    nodeCount: number;
    totalLengthKm: number;
    masterPlanKm2017: number;
    dpheKm2024: number;
    dpheCoveragePct: number;
    minWidthM: number;
    maxWidthM: number;
    bridgeCount: number;
    hierarchyBreakdown: Record<RoadHierarchy, { segments: number; km: number }>;
    surfaceBreakdown: Record<RoadSurfaceType, { segments: number; km: number }>;
    estimatedSurfaceCount: number;
  };
  connectivity: {
    componentCount: number;
    largestComponentNodes: number;
    largestComponentPct: number;
    deadEndCount: number;
  };
  buildings: {
    totalCount: number;
    osmPolygonCount: number;
    curatedLandmarkCount: number;
    dpheHouseholds2024: number;
    householdCoveragePct: number;
    explicitHeightCount: number;
    estimatedHeightCount: number;
    explicitHeightPct: number;
  };
  hydrography: {
    khowaiRiverKm: number;
    oldKhowaiChannels: number;
    osmWaterPolygons: number;
    canalsAndDrains: number;
    beelWetlandCount: number;
    excludedFalsePositives: string[];
    validationReport: WaterwayValidationRecord[];
  };
  topologyChecks: {
    buildingOnRoadCount: number;
    buildingInWaterCount: number;
    roadInWaterCount: number;
    nonBridgeWaterRoadHits: string[];
    duplicateWaterCount: number;
    dryRiverCrossingCount: number;
    jalalAdhunikSeparationM: number;
    utmRoundTripMaxErrorM: number;
    allPassed: boolean;
  };
  missingDataGaps: string[];
  commercial: ReturnType<typeof getCommercialReconstructionStats>;
  sources: { title: string; date: string; publisher: string; note: string }[];
  importedLayerNote: string | null;
}

function polylineLengthKm(pts: [number, number][]): number {
  let m = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    m += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  }
  return Number((m / 1000).toFixed(2));
}

export function computeCoverageAudit(importedLayer?: ParsedGisImport | null): CoverageAuditReport {
  const masterPlanEnvelopeKm2 = Number(computePolygonAreaKm2(MASTER_PLAN_ENVELOPE).toFixed(2));
  const dpheAreaKm2 = 8.97;

  const hierarchyBreakdown: Record<RoadHierarchy, { segments: number; km: number }> = {
    primary: { segments: 0, km: 0 },
    secondary: { segments: 0, km: 0 },
    collector: { segments: 0, km: 0 },
    access: { segments: 0, km: 0 },
  };
  const surfaceBreakdown: Record<RoadSurfaceType, { segments: number; km: number }> = {
    asphalt: { segments: 0, km: 0 },
    concrete: { segments: 0, km: 0 },
    brick: { segments: 0, km: 0 },
    earthen: { segments: 0, km: 0 },
  };

  let totalRoadM = 0;
  let minWidthM = Infinity;
  let maxWidthM = 0;
  let estimatedSurfaceCount = 0;

  for (const seg of ROAD_SEGMENTS) {
    const lenM = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    const lenKm = lenM / 1000;
    totalRoadM += lenM;
    if (seg.width < minWidthM) minWidthM = seg.width;
    if (seg.width > maxWidthM) maxWidthM = seg.width;

    hierarchyBreakdown[seg.hierarchy].segments++;
    hierarchyBreakdown[seg.hierarchy].km += lenKm;

    const surf: RoadSurfaceType = seg.surface ?? 'asphalt';
    surfaceBreakdown[surf].segments++;
    surfaceBreakdown[surf].km += lenKm;
    if (seg.surfaceEstimated !== false) estimatedSurfaceCount++;
  }

  (['primary', 'secondary', 'collector', 'access'] as RoadHierarchy[]).forEach((h) => {
    hierarchyBreakdown[h].km = Number(hierarchyBreakdown[h].km.toFixed(2));
  });
  (['asphalt', 'concrete', 'brick', 'earthen'] as RoadSurfaceType[]).forEach((s) => {
    surfaceBreakdown[s].km = Number(surfaceBreakdown[s].km.toFixed(2));
  });

  const importedRoadKm = importedLayer?.roadLengthKm ?? 0;
  const totalLengthKm = Number((totalRoadM / 1000 + importedRoadKm).toFixed(2));
  const dpheKm2024 = 145.0;

  // Connectivity BFS on ROAD_ADJACENCY
  const visited = new Set<string>();
  let componentCount = 0;
  let largestComponentNodes = 0;
  let deadEndCount = 0;

  for (const node of ROAD_NODES) {
    const neighbors = ROAD_ADJACENCY.get(node.id) ?? [];
    if (neighbors.length === 1) deadEndCount++;
    if (visited.has(node.id)) continue;
    componentCount++;
    let size = 0;
    const queue: string[] = [node.id];
    visited.add(node.id);
    while (queue.length > 0) {
      const cur = queue.pop()!;
      size++;
      const adj = ROAD_ADJACENCY.get(cur) ?? [];
      for (const next of adj) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    if (size > largestComponentNodes) largestComponentNodes = size;
  }

  // Buildings & Height Attribution
  const osmPolygonCount = BUILDINGS.filter((b) => Boolean(b.osmWayId)).length;
  const explicitHeightCount = BUILDINGS.filter((b) => b.heightEstimated === false).length;
  const estimatedHeightCount = BUILDINGS.length - explicitHeightCount;
  const totalBuildingCount = BUILDINGS.length + (importedLayer?.buildings.length ?? 0);
  const dpheHouseholds2024 = 20070;

  // Topological Checks (Real Runtime Geometry Validation)
  let buildingOnRoadCount = 0;
  let buildingInWaterCount = 0;
  for (const b of BUILDINGS) {
    // Allow Brindaban Gate/Plaza structures that sit cleanly on their campus entrance
    if (b.id.startsWith('bc-')) continue;
    const roadEdge = getNearestNonBridgeRoadEdgeDist(b.x, b.z);
    if (roadEdge < -0.5) buildingOnRoadCount++;
    if (b.category === 'stadium') continue;

    let polyPts: [number, number][];
    if (b.footprint && b.footprint.length >= 3) {
      polyPts = b.footprint.map(([fx, fz]) => [b.x + fx, b.z + fz]);
    } else {
      const hw = b.width * 0.5;
      const hd = b.depth * 0.5;
      const cos = Math.cos(b.rotationY);
      const sin = Math.sin(b.rotationY);
      polyPts = [
        [b.x + hw * cos + hd * sin, b.z - hw * sin + hd * cos],
        [b.x - hw * cos + hd * sin, b.z + hw * sin + hd * cos],
        [b.x - hw * cos - hd * sin, b.z + hw * sin - hd * cos],
        [b.x + hw * cos - hd * sin, b.z - hw * sin - hd * cos],
      ];
    }
    const samplePts: [number, number][] = [[b.x, b.z]];
    for (let i = 0; i < polyPts.length; i++) {
      const [ax, az] = polyPts[i];
      const [bx, bz] = polyPts[(i + 1) % polyPts.length];
      samplePts.push([ax, az], [(ax + bx) * 0.5, (az + bz) * 0.5]);
    }
    if (samplePts.some(([px, pz]) => isWaterAt(px, pz))) {
      buildingInWaterCount++;
    }
  }

  const nonBridgeWaterRoadHits: string[] = [];
  for (const seg of ROAD_SEGMENTS) {
    if (seg.isBridge) continue;
    const segLen = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    const steps = Math.max(2, Math.ceil(segLen / 4));
    const nx = -(seg.z2 - seg.z1) / (segLen || 1);
    const nz = (seg.x2 - seg.x1) / (segLen || 1);
    const halfW = seg.width * 0.5;
    let hitFound = false;
    for (let s = 0; s <= steps && !hitFound; s++) {
      const t = s / steps;
      const px = seg.x1 + (seg.x2 - seg.x1) * t;
      const pz = seg.z1 + (seg.z2 - seg.z1) * t;
      const onBridgeDeck = BRIDGE_CROSSINGS.some((br) => {
        const dx = px - br.x;
        const dz = pz - br.z;
        const cos = Math.cos(br.yaw);
        const sin = Math.sin(br.yaw);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        return Math.abs(lx) <= br.width * 0.5 + 1.4 && Math.abs(lz) <= br.span * 0.5 + 2.5;
      });
      if (onBridgeDeck) continue;
      for (const offset of [0, -halfW, halfW]) {
        if (isWaterAt(px + nx * offset, pz + nz * offset)) {
          nonBridgeWaterRoadHits.push(`${seg.id} (${seg.name})`);
          hitFound = true;
          break;
        }
      }
    }
  }
  const roadInWaterCount = nonBridgeWaterRoadHits.length;

  let duplicateWaterCount = 0;
  for (let i = 0; i < WATER_POLYGONS.length; i++) {
    for (let j = i + 1; j < WATER_POLYGONS.length; j++) {
      if (
        pointInPolygon(WATER_POLYGONS[i].cx, WATER_POLYGONS[i].cz, WATER_POLYGONS[j].points) ||
        pointInPolygon(WATER_POLYGONS[j].cx, WATER_POLYGONS[j].cz, WATER_POLYGONS[i].points)
      ) {
        duplicateWaterCount++;
      }
    }
  }

  let dryRiverCrossingCount = 0;
  for (const seg of ROAD_SEGMENTS) {
    if (seg.isBridge) continue;
    const mx = (seg.x1 + seg.x2) * 0.5;
    const mz = (seg.z1 + seg.z2) * 0.5;
    let onBridgeDeck = false;
    for (const br of BRIDGE_CROSSINGS) {
      const dx = mx - br.x;
      const dz = mz - br.z;
      const cos = Math.cos(br.yaw);
      const sin = Math.sin(br.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= br.width * 0.5 + 1.4 && Math.abs(lz) <= br.span * 0.5 + 2.5) {
        onBridgeDeck = true;
        break;
      }
    }
    if (onBridgeDeck) continue;
    if (distToPolyline(mx, mz, KHOWAI_RIVER_POLYLINE).dist < KHOWAI_RIVER_HALF_WIDTH) {
      dryRiverCrossingCount++;
    } else if (
      OLD_KHOWAI_PATHS.some((op) => distToPolyline(mx, mz, op.points).dist < OLD_KHOWAI_HALF_WIDTH)
    ) {
      dryRiverCrossingCount++;
    }
  }

  const jalal = LANDMARKS.find((l) => l.id === 'jalal-stadium');
  const adhunik = LANDMARKS.find((l) => l.id === 'adhunik-stadium');
  const jalalAdhunikSeparationM =
    jalal && adhunik ? Math.round(Math.hypot(jalal.x - adhunik.x, jalal.z - adhunik.z)) : 0;

  // Coordinate round-trip check: Geo -> UTM46N -> World -> Geo
  let utmRoundTripMaxErrorM = 0;
  const sampleCoords: [number, number][] = [
    [24.3775, 91.4148], // Town Hall Origin
    [24.39558, 91.41294], // Ward 01 Ummednagar
    [24.37436, 91.41206], // Brindaban College
    [24.37286, 91.40854], // Adhunik Stadium
    [24.36803, 91.4112], // Bus Station
  ];
  for (const [lat, lon] of sampleCoords) {
    const utm = geoToUtm46N(lat, lon);
    const backGeo = utm46NToGeo(utm.easting, utm.northing);
    const w = utm46NToWorld(utm.easting, utm.northing);
    const g2 = worldToGeo(w.x, w.z);
    const err1 = Math.hypot((backGeo.lat - lat) * 110760, (backGeo.lon - lon) * 101340);
    const err2 = Math.hypot((g2.lat - lat) * 110760, (g2.lon - lon) * 101340);
    utmRoundTripMaxErrorM = Math.max(utmRoundTripMaxErrorM, err1, err2);
  }
  utmRoundTripMaxErrorM = Number(utmRoundTripMaxErrorM.toFixed(3));

  // Verify Ward 01 Ummednagar northern anchor
  const ward01InNorth = WARDS.find((w) => w.id === 1 && w.labelPos[1] < -1000) !== undefined;
  const collegeSportsGroundWaterExcluded = !WATER_POLYGONS.some((wp) =>
    pointInPolygon(-220, 435, wp.points)
  );

  const allPassed =
    buildingOnRoadCount === 0 &&
    buildingInWaterCount === 0 &&
    roadInWaterCount === 0 &&
    duplicateWaterCount === 0 &&
    dryRiverCrossingCount === 0 &&
    jalalAdhunikSeparationM > 500 &&
    utmRoundTripMaxErrorM < 0.5 &&
    ward01InNorth &&
    collegeSportsGroundWaterExcluded;

  return {
    generatedAt: new Date().toISOString(),
    boundary: {
      bbsAreaKm2: MUNICIPAL_AREA_KM2,
      dpheAreaKm2,
      masterPlanEnvelopeKm2,
      wardCount: WARDS.length,
      mahallahCount: MAHALLAHS.length,
      discrepancyNote:
        'BBS Small Area Atlas (2015) union of all 9 Pourashava Wards measures 7.18 km²; DPHE CWIS-FSM (2024) reports 8.97 km²; LGED Master Plan (2017–2037) projects an expanded ~14.1–18.99 km² urban growth zone including Patharia, Tegharia, Rampur, Bahula & Goshaipur.',
      wardBreakdown: WARDS.map((w) => ({
        id: w.id,
        areaName: w.areaName,
        areaKm2: Number((w.areaKm2 ?? computePolygonAreaKm2(w.polygon)).toFixed(2)),
        mahallahCount: w.mahallahCodes?.length ?? 0,
      })),
    },
    roads: {
      segmentCount: ROAD_SEGMENTS.length + (importedLayer?.roads.length ?? 0),
      nodeCount: ROAD_NODES.length,
      totalLengthKm,
      masterPlanKm2017: 104.5,
      dpheKm2024,
      dpheCoveragePct: Number(((totalLengthKm / dpheKm2024) * 100).toFixed(1)),
      minWidthM: Number(minWidthM.toFixed(1)),
      maxWidthM: Number(maxWidthM.toFixed(1)),
      bridgeCount: BRIDGE_CROSSINGS.length,
      hierarchyBreakdown,
      surfaceBreakdown,
      estimatedSurfaceCount,
    },
    connectivity: {
      componentCount,
      largestComponentNodes,
      largestComponentPct: Number(((largestComponentNodes / Math.max(1, ROAD_NODES.length)) * 100).toFixed(1)),
      deadEndCount,
    },
    buildings: {
      totalCount: totalBuildingCount,
      osmPolygonCount,
      curatedLandmarkCount: BUILDINGS.length - osmPolygonCount,
      dpheHouseholds2024,
      householdCoveragePct: Number(((totalBuildingCount / dpheHouseholds2024) * 100).toFixed(2)),
      explicitHeightCount,
      estimatedHeightCount,
      explicitHeightPct: Number(((explicitHeightCount / Math.max(1, BUILDINGS.length)) * 100).toFixed(1)),
    },
    hydrography: {
      khowaiRiverKm: polylineLengthKm(KHOWAI_RIVER_POLYLINE),
      oldKhowaiChannels: OLD_KHOWAI_PATHS.length,
      osmWaterPolygons: WATER_POLYGONS.length + (importedLayer?.waterways.length ?? 0),
      canalsAndDrains: CANALS_DRAINS.length,
      beelWetlandCount: WATER_POLYGONS.filter((wp) => wp.kind === 'beel').length,
      excludedFalsePositives: [
        'Fabricated Town Hall Dighi at (102, -8) [removed; covered real OSM street way/1559939916 & duplicated Old Khowai Way 665640931]',
        'OSM Way 665640958 (erroneously tagged natural=water over Brindaban College sports ground)',
        'OSM Way 623207319 (duplicate inner oval inside Habiganj Adhunik Stadium Way 665640961)',
        'Unbuilt Master Plan proposed restoration channels (excluded from active present-day waterways)',
      ],
      validationReport: WATERWAY_VALIDATION_RECORDS,
    },
    topologyChecks: {
      buildingOnRoadCount,
      buildingInWaterCount,
      roadInWaterCount,
      nonBridgeWaterRoadHits,
      duplicateWaterCount,
      dryRiverCrossingCount,
      jalalAdhunikSeparationM,
      utmRoundTripMaxErrorM,
      allPassed,
    },
    missingDataGaps: [
      'Unmapped inner residential lanes in Ward 01 (Patharia/Ummednagar), Jalalabad, Subujbag & Inatabad (~25.6 km short of 2024 DPHE 145 km road total).',
      'Cadastral household footprints: 140+ verified OSM, civic & commercial structures mapped vs ~20,070 municipal households (<1% residential cadastral density; no synthetic residential infill added).',
      'Commercial facades: building heights, exact exterior paint tones & signage for streets lacking Google Street View are explicitly flagged with confidence scores (HIGH / MEDIUM / LOW).',
      'Ashraf Mohsin Fish Market: no verified Habiganj GIS or directory match found; flagged awaiting user-supplied GPS/photo reference while Chowdhury Bazar & Shayestanagar fish markets are reconstructed.',
      'Hydrography uncertainty: Ummednagar Khal and Goshaipur Beel wetland polygons are digitized from LGED Map 2.1 (1:32,360 WGS84 graticules) inside open unbuilt corridors pending high-res bathymetry; Railway Canal remains disconnected historical borrow-pit ponds.',
      'Verified Khowai River bridges in Habiganj bounds: Kamrapur Bridge (R240), Khowai/Kibria Bridge (R240), Dharihata Bridge, and Saifur Rahman Bridge on Shaistanagar–Poil Road (OSM Way 955412769 / LGED Map 2.1), plus Rampur Road Khal Bridges.',
    ],
    commercial: getCommercialReconstructionStats(),
    sources: [
      {
        title: 'OpenStreetMap Municipal Vector Extract (Roads, Bridges, Water, Buildings)',
        date: '2026-12',
        publisher: '© OpenStreetMap Contributors (ODbL)',
        note: `2,916 road segments, 71 building polygons, ${WATER_POLYGONS.length} verified water polygons/beels, ${CANALS_DRAINS.length} canals/drains, Khowai & Old Khowai channels.`,
      },
      {
        title: 'BBS Small Area Atlas — Habiganj Zila (Pourashava Ward & Mahallah GIS)',
        date: '2015',
        publisher: 'Bangladesh Bureau of Statistics (BBS)',
        note: 'Exact 9-ward municipal boundary geometry (7.18 km²) and 73 Mahallah geocode centroids.',
      },
      {
        title: 'Habiganj Municipality Master Plan (2017–2037)',
        date: '2017',
        publisher: 'LGED / Habiganj Pourashava',
        note: '104.50 km baseline road length, expanded 14.1–18.99 km² urban growth envelope, road hierarchy.',
      },
      {
        title: 'Habiganj Pourashava CWIS-FSM City Profile',
        date: '2024',
        publisher: 'DPHE / SuSanA',
        note: '8.97 km² urban service area, 145 km municipal road total (73 km bituminous + 72 km CC/HBB/earthen), 20,070 households.',
      },
      {
        title: 'Brindaban Govt. College Official Portal & Annual Report',
        date: '2024',
        publisher: 'bgch.edu.bd / bc.gov.bd',
        note: '6.27-acre Main Campus compound, academic buildings, College Pukur, Shaheed Minar, Bot-tola Chottor.',
      },
    ],
    importedLayerNote: importedLayer
      ? `Active Import: ${importedLayer.fileName} (${importedLayer.crsDetected}) — +${importedLayer.roads.length} roads (${importedLayer.roadLengthKm} km), +${importedLayer.buildings.length} buildings, +${importedLayer.waterways.length} water bodies, +${importedLayer.pois.length} POIs.`
      : null,
  };
}
