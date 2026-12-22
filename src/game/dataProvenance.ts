import { getBrindabanCampusVerificationStats } from './brindabanCampusData';
import { getCollegeRoadVerificationStats } from './collegeRoadData';
import { ORIGIN_LAT, ORIGIN_LON } from './geoProjection';
import {
  BUILDINGS,
  CANALS_DRAINS,
  LANDMARKS,
  MUNICIPAL_AREA_KM2,
  ROAD_NODES,
  ROAD_SEGMENTS,
  WARDS,
  WATER_POLYGONS,
} from './mapData';

export interface ProvenanceSummary {
  crs: string;
  originLat: number;
  originLon: number;
  municipalAreaKm2: number;
  targetMasterPlanKm2: number;
  dpheAreaKm2: number;
  wardCount: number;
  roadSegmentCount: number;
  roadNodeCount: number;
  roadHierarchyCounts: {
    primary: number;
    secondary: number;
    collector: number;
    access: number;
  };
  verifiedLandmarkCount: number;
  approximateLandmarkCount: number;
  verifiedBuildingCount: number;
  masterPlanCorridorBuildingCount: number;
  approximateLocalBuildingCount: number;
  collegeRoadStats: ReturnType<typeof getCollegeRoadVerificationStats>;
  campusStats: ReturnType<typeof getBrindabanCampusVerificationStats>;
  sources: { name: string; licenseOrUrl: string; coverage: string }[];
  limitations: string[];
}

export function getDataProvenanceSummary(): ProvenanceSummary {
  const hierarchyCounts = { primary: 0, secondary: 0, collector: 0, access: 0 };
  for (const r of ROAD_SEGMENTS) {
    hierarchyCounts[r.hierarchy]++;
  }

  const verifiedLandmarkCount = LANDMARKS.filter((l) => l.provenance === 'verified_gps').length;
  const approximateLandmarkCount = LANDMARKS.length - verifiedLandmarkCount;

  const verifiedBuildingCount = BUILDINGS.filter((b) => b.provenance === 'verified_landmark').length;
  const masterPlanCorridorBuildingCount = BUILDINGS.filter(
    (b) => b.provenance === 'master_plan_corridor'
  ).length;
  const approximateLocalBuildingCount =
    BUILDINGS.length - verifiedBuildingCount - masterPlanCorridorBuildingCount;
  const collegeRoadStats = getCollegeRoadVerificationStats();
  const campusStats = getBrindabanCampusVerificationStats();

  return {
    crs: 'EPSG:4326 (WGS84) <-> EPSG:32646 (UTM 46N) -> 1:1 Metric Tangent Plane',
    originLat: ORIGIN_LAT,
    originLon: ORIGIN_LON,
    municipalAreaKm2: MUNICIPAL_AREA_KM2,
    targetMasterPlanKm2: 18.99,
    dpheAreaKm2: 8.97,
    wardCount: WARDS.length,
    roadSegmentCount: ROAD_SEGMENTS.length,
    roadNodeCount: ROAD_NODES.length,
    roadHierarchyCounts: hierarchyCounts,
    verifiedLandmarkCount,
    approximateLandmarkCount,
    verifiedBuildingCount,
    masterPlanCorridorBuildingCount,
    approximateLocalBuildingCount,
    collegeRoadStats,
    campusStats,
    sources: [
      {
        name: 'OpenStreetMap Municipal GIS Extract (Habiganj Pourashava)',
        licenseOrUrl: 'ODbL (© OpenStreetMap contributors)',
        coverage: `${ROAD_SEGMENTS.length} real OSM road segments (119.37 km), River Khowai, Old Khowai cutoff oxbow channels, ${WATER_POLYGONS.length} verified water polygons & Map 2.1 beels, ${CANALS_DRAINS.length} canals/drains, and ${verifiedLandmarkCount} GPS landmarks.`,
      },
      {
        name: 'BBS Small Area Atlas — Habiganj Zila (2015)',
        licenseOrUrl: 'Bangladesh Bureau of Statistics · 9 Wards & 73 Mahallahs',
        coverage: `Exact 9-ward municipal union geometry (${MUNICIPAL_AREA_KM2} km²) with Ward 01 Ummednagar placed in northern municipal bounds.`,
      },
      {
        name: 'Habiganj Pourashava Master Plan (LGED, 2017–2037) & DPHE CWIS-FSM (2024)',
        licenseOrUrl: 'oldweb.lged.gov.bd · habiganjpourashava.gov.bd · susana.org',
        coverage: 'Road hierarchy & length benchmarks (104.5 km LGED 2017 vs 145 km DPHE 2024; 8.97 km² CWIS-FSM vs ~19 km² Master Plan growth envelope).',
      },
      {
        name: 'Google Maps Platform (Maps JS, Places API New, Routes API)',
        licenseOrUrl: 'https://cloud.google.com/maps-platform/terms',
        coverage: 'Live in-app map display, location search, and GPS route navigation aligned 1:1 with EPSG:4326 player coordinates.',
      },
    ],
    limitations: [
      'Inner alleys & rural perimeter wards (Patharia, Jalalabad, Subujbag, Inatabad) account for ~25.6 km of the 145 km DPHE municipal road inventory not yet traced in OSM; zero synthetic streets were invented.',
      'Residential cadastral density: 100+ OSM footprints and verified civic/campus models are rendered without synthetic residential filler (~20,070 municipal households exist in reality).',
      'Saifur Rahman Bridge (OSM Way 955412769 / LGED Map 2.1) is verified on Shaistanagar–Poil Road alongside Kamrapur Bridge, Khowai/Kibria Bridge, Dharihata Bridge, and Rampur Road Bridges.',
      'Fabricated Town Hall Dighi (102, -8), OSM Way 665640958 (Brindaban sports ground), and Way 623207319 (duplicate Adhunik Stadium inner ring) were removed/excluded via topological verification.',
    ],
  };
}
