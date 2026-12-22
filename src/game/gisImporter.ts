import { geoToWorld, utm46NToWorld, worldToGeo } from './geoProjection';
import { getWardAt } from './mapData';
import { BuildingDef, RoadHierarchy, RoadSurfaceType } from './types';

export interface ImportedGisRoad {
  id: string;
  name: string;
  hierarchy: RoadHierarchy;
  surface: RoadSurfaceType;
  width: number;
  points: [number, number][];
}

export interface ImportedGisWater {
  id: string;
  name: string;
  isPolygon: boolean;
  points: [number, number][];
  width: number;
}

export interface ImportedGisPoi {
  id: string;
  name: string;
  x: number;
  z: number;
  lat: number;
  lon: number;
}

export interface ParsedGisImport {
  fileName: string;
  format: 'geojson' | 'osm_json';
  crsDetected: 'EPSG:4326 (WGS84)' | 'EPSG:32646 (UTM Zone 46N)' | 'Mixed WGS84 / UTM46N';
  roads: ImportedGisRoad[];
  buildings: BuildingDef[];
  waterways: ImportedGisWater[];
  pois: ImportedGisPoi[];
  roadLengthKm: number;
  boundsNote: string;
}

function toWorldCoord(
  coord0: number,
  coord1: number,
  crsTracker: { sawGeo: boolean; sawUtm: boolean }
): [number, number] | null {
  if (!Number.isFinite(coord0) || !Number.isFinite(coord1)) return null;
  if (Math.abs(coord0) <= 180 && Math.abs(coord1) <= 90) {
    crsTracker.sawGeo = true;
    const w = geoToWorld(coord1, coord0);
    return [Number(w.x.toFixed(2)), Number(w.z.toFixed(2))];
  }
  if (coord0 > 100000 && coord0 < 900000 && coord1 > 1000000 && coord1 < 5000000) {
    crsTracker.sawUtm = true;
    const w = utm46NToWorld(coord0, coord1);
    return [Number(w.x.toFixed(2)), Number(w.z.toFixed(2))];
  }
  return null;
}

function classifyRoadProps(props: Record<string, unknown>): {
  hierarchy: RoadHierarchy;
  surface: RoadSurfaceType;
  width: number;
} {
  const hw = String(props.highway ?? props.road_class ?? props.type ?? 'unclassified').toLowerCase();
  const surfRaw = String(props.surface ?? '').toLowerCase();

  let hierarchy: RoadHierarchy = 'collector';
  let width = 5.4;
  if (hw === 'primary' || hw === 'trunk' || hw === 'primary_link') {
    hierarchy = 'primary';
    width = 9.2;
  } else if (hw === 'secondary' || hw === 'secondary_link') {
    hierarchy = 'secondary';
    width = 7.4;
  } else if (hw === 'tertiary' || hw === 'tertiary_link') {
    hierarchy = 'collector';
    width = 6.0;
  } else if (hw === 'residential' || hw === 'service' || hw === 'track' || hw === 'path' || hw === 'footway') {
    hierarchy = 'access';
    width = hw === 'path' || hw === 'footway' ? 2.6 : 4.2;
  }

  let surface: RoadSurfaceType = 'asphalt';
  if (surfRaw.includes('concrete') || surfRaw.includes('cement')) surface = 'concrete';
  else if (surfRaw.includes('brick') || surfRaw.includes('cobble') || surfRaw.includes('paving')) surface = 'brick';
  else if (surfRaw.includes('unpaved') || surfRaw.includes('dirt') || surfRaw.includes('earth') || surfRaw.includes('mud')) {
    surface = 'earthen';
  }

  const parsedWidth = Number(props.width);
  if (Number.isFinite(parsedWidth) && parsedWidth >= 1.5 && parsedWidth <= 24) {
    width = parsedWidth;
  }
  return { hierarchy, surface, width };
}

function buildImportedBuilding(
  id: string,
  ring: [number, number][],
  props: Record<string, unknown>,
  osmWayId?: number
): BuildingDef | null {
  if (ring.length < 3) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let sx = 0;
  let sz = 0;
  const cleanRing = ring.filter((pt, idx) => {
    if (idx === ring.length - 1 && pt[0] === ring[0][0] && pt[1] === ring[0][1]) return false;
    return true;
  });
  if (cleanRing.length < 3) return null;
  for (const [x, z] of cleanRing) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    sx += x;
    sz += z;
  }
  const cx = sx / cleanRing.length;
  const cz = sz / cleanRing.length;
  const width = Math.max(4, Math.min(240, maxX - minX));
  const depth = Math.max(4, Math.min(240, maxZ - minZ));
  if (width * depth < 12) return null;

  const footprint: [number, number][] = cleanRing.map(([px, pz]) => [
    Number((px - cx).toFixed(2)),
    Number((pz - cz).toFixed(2)),
  ]);

  const rawLevels = Number(props['building:levels'] ?? props.levels ?? props.floors);
  const rawHeight = Number(String(props.height ?? '').replace(/[^\d.]/g, ''));
  let floors = 2;
  let heightEstimated = true;
  if (Number.isFinite(rawLevels) && rawLevels >= 1 && rawLevels <= 25) {
    floors = Math.round(rawLevels);
    heightEstimated = false;
  } else if (Number.isFinite(rawHeight) && rawHeight >= 2.5 && rawHeight <= 90) {
    floors = Math.max(1, Math.round(rawHeight / 3.4));
    heightEstimated = false;
  }

  const ward = getWardAt(cx, cz);
  const name = String(props.name ?? props['name:en'] ?? props.title ?? `Imported Structure ${id}`);
  const bTag = String(props.building ?? props.amenity ?? '').toLowerCase();
  const category =
    bTag === 'mosque'
      ? 'mosque'
      : bTag === 'hospital' || bTag === 'clinic'
        ? 'hospital'
        : bTag === 'school' || bTag === 'college'
          ? 'school'
          : bTag === 'commercial' || bTag === 'office'
            ? 'commercial'
            : 'apartment';

  return {
    id: `imp-${id}`,
    osmWayId,
    name,
    district: ward.areaName,
    ward: ward.id,
    category,
    provenance: 'master_plan_corridor',
    sourceNote: `User GIS Import${heightEstimated ? ' (Height Estimated)' : ''}`,
    x: Number(cx.toFixed(2)),
    z: Number(cz.toFixed(2)),
    width: Number(width.toFixed(2)),
    depth: Number(depth.toFixed(2)),
    floors,
    heightEstimated,
    footprint,
    rotationY: 0,
    color: '#cbd5e1',
    accentColor: '#0284c7',
    roofType: category === 'mosque' ? 'dome' : floors === 1 ? 'tin_shed' : 'flat_tank',
    verifiedModel: true,
  };
}

function finalizeImport(
  fileName: string,
  format: 'geojson' | 'osm_json',
  roads: ImportedGisRoad[],
  buildings: BuildingDef[],
  waterways: ImportedGisWater[],
  pois: ImportedGisPoi[],
  crsTracker: { sawGeo: boolean; sawUtm: boolean }
): ParsedGisImport {
  let totalLenM = 0;
  for (const r of roads) {
    for (let i = 0; i < r.points.length - 1; i++) {
      totalLenM += Math.hypot(
        r.points[i + 1][0] - r.points[i][0],
        r.points[i + 1][1] - r.points[i][1]
      );
    }
  }

  const crsDetected =
    crsTracker.sawGeo && crsTracker.sawUtm
      ? 'Mixed WGS84 / UTM46N'
      : crsTracker.sawUtm
        ? 'EPSG:32646 (UTM Zone 46N)'
        : 'EPSG:4326 (WGS84)';

  const totalFeatures = roads.length + buildings.length + waterways.length + pois.length;
  if (totalFeatures === 0) {
    throw new Error(
      'No compatible geographic features (roads, buildings, water, or POIs) found within valid WGS84 or UTM46N coordinates.'
    );
  }

  return {
    fileName,
    format,
    crsDetected,
    roads,
    buildings,
    waterways,
    pois,
    roadLengthKm: Number((totalLenM / 1000).toFixed(2)),
    boundsNote: `Imported ${roads.length} road lines (${(totalLenM / 1000).toFixed(2)} km), ${buildings.length} buildings, ${waterways.length} water features, ${pois.length} POIs.`,
  };
}

function parseOsmJson(
  fileName: string,
  raw: { elements?: unknown[] }
): ParsedGisImport {
  const elements = Array.isArray(raw.elements) ? (raw.elements as Record<string, unknown>[]) : [];
  const nodeMap = new Map<number, [number, number]>();
  const crsTracker = { sawGeo: true, sawUtm: false };

  for (const el of elements) {
    if (el.type === 'node' && typeof el.id === 'number' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      const w = geoToWorld(el.lat, el.lon);
      nodeMap.set(el.id, [Number(w.x.toFixed(2)), Number(w.z.toFixed(2))]);
    }
  }

  const roads: ImportedGisRoad[] = [];
  const buildings: BuildingDef[] = [];
  const waterways: ImportedGisWater[] = [];
  const pois: ImportedGisPoi[] = [];

  elements.forEach((el, idx) => {
    const tags = (el.tags ?? {}) as Record<string, unknown>;
    if (el.type === 'node' && (tags.name || tags.amenity || tags.shop)) {
      const lat = Number(el.lat);
      const lon = Number(el.lon);
      const w = geoToWorld(lat, lon);
      pois.push({
        id: `osm-n-${el.id ?? idx}`,
        name: String(tags.name ?? tags.amenity ?? tags.shop ?? 'OSM POI'),
        x: Number(w.x.toFixed(2)),
        z: Number(w.z.toFixed(2)),
        lat,
        lon,
      });
      return;
    }

    if (el.type !== 'way') return;
    let pts: [number, number][] = [];
    if (Array.isArray(el.geometry)) {
      pts = (el.geometry as { lat?: number; lon?: number }[])
        .filter((g) => typeof g.lat === 'number' && typeof g.lon === 'number')
        .map((g) => {
          const w = geoToWorld(g.lat!, g.lon!);
          return [Number(w.x.toFixed(2)), Number(w.z.toFixed(2))];
        });
    } else if (Array.isArray(el.nodes)) {
      pts = (el.nodes as number[])
        .map((nid) => nodeMap.get(nid))
        .filter((p): p is [number, number] => Boolean(p));
    }
    if (pts.length < 2) return;

    const idStr = String(el.id ?? idx);
    if (tags.highway && !tags.building) {
      const { hierarchy, surface, width } = classifyRoadProps(tags);
      roads.push({
        id: `imp-r-${idStr}`,
        name: String(tags.name ?? `Imported ${String(tags.highway)} Road`),
        hierarchy,
        surface,
        width,
        points: pts,
      });
    } else if (tags.natural === 'water' || tags.waterway || tags.landuse === 'reservoir') {
      const isClosed =
        pts.length >= 4 &&
        Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 2;
      waterways.push({
        id: `imp-w-${idStr}`,
        name: String(tags.name ?? tags.waterway ?? 'Imported Water'),
        isPolygon: isClosed && !tags.waterway,
        points: pts,
        width: tags.waterway === 'river' ? 32 : 8,
      });
    } else if (tags.building && pts.length >= 3) {
      const b = buildImportedBuilding(idStr, pts, tags, typeof el.id === 'number' ? el.id : undefined);
      if (b) buildings.push(b);
    }
  });

  return finalizeImport(fileName, 'osm_json', roads, buildings, waterways, pois, crsTracker);
}

export async function parseGisFile(file: File): Promise<ParsedGisImport> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.gpkg')) {
    const headerBuf = await file.slice(0, 16).arrayBuffer();
    const headerText = new TextDecoder().decode(headerBuf);
    if (headerText.startsWith('SQLite format 3')) {
      throw new Error(
        'Binary GeoPackage (.gpkg) detected. Export the layer to GeoJSON (EPSG:4326 or EPSG:32646) via QGIS or `ogr2ogr -f GeoJSON out.geojson in.gpkg` for instant browser import.'
      );
    }
    throw new Error('Unrecognized .gpkg header. Please provide a valid GeoJSON or Overpass OSM JSON file.');
  }

  const text = await file.text();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid JSON syntax. Please upload valid GeoJSON (.geojson/.json) or OSM JSON.');
  }

  if (Array.isArray(parsed.elements)) {
    return parseOsmJson(file.name, parsed as { elements: unknown[] });
  }

  const features: Record<string, unknown>[] =
    parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)
      ? (parsed.features as Record<string, unknown>[])
      : parsed.type === 'Feature'
        ? [parsed]
        : [];

  if (features.length === 0) {
    throw new Error('Expected a GeoJSON FeatureCollection/Feature or Overpass OSM JSON `elements` array.');
  }

  const crsTracker = { sawGeo: false, sawUtm: false };
  const roads: ImportedGisRoad[] = [];
  const buildings: BuildingDef[] = [];
  const waterways: ImportedGisWater[] = [];
  const pois: ImportedGisPoi[] = [];

  const convertCoordsArray = (coords: unknown[]): [number, number][] => {
    const out: [number, number][] = [];
    for (const c of coords) {
      if (!Array.isArray(c) || c.length < 2) continue;
      const pt = toWorldCoord(Number(c[0]), Number(c[1]), crsTracker);
      if (pt) out.push(pt);
    }
    return out;
  };

  features.forEach((feat, fIdx) => {
    const geom = (feat.geometry ?? {}) as { type?: string; coordinates?: unknown };
    const props = (feat.properties ?? {}) as Record<string, unknown>;
    const fid = String(feat.id ?? props.osm_id ?? props.id ?? fIdx);
    const gType = geom.type;
    const coords = geom.coordinates;
    if (!gType || !coords) return;

    const isWaterProp =
      props.natural === 'water' ||
      Boolean(props.waterway) ||
      props.landuse === 'reservoir' ||
      String(props.layer ?? '').toLowerCase().includes('water');

    const isRoadProp =
      Boolean(props.highway) ||
      Boolean(props.road_class) ||
      String(props.layer ?? '').toLowerCase().includes('road');

    if (gType === 'Point' && Array.isArray(coords) && coords.length >= 2) {
      const pt = toWorldCoord(Number(coords[0]), Number(coords[1]), crsTracker);
      if (pt) {
        const g = worldToGeo(pt[0], pt[1]);
        pois.push({
          id: `imp-p-${fid}`,
          name: String(props.name ?? props.label ?? props.title ?? `GIS Point ${fid}`),
          x: pt[0],
          z: pt[1],
          lat: g.lat,
          lon: g.lon,
        });
      }
      return;
    }

    if (gType === 'LineString' && Array.isArray(coords)) {
      const pts = convertCoordsArray(coords);
      if (pts.length < 2) return;
      if (isWaterProp && !isRoadProp) {
        waterways.push({
          id: `imp-w-${fid}`,
          name: String(props.name ?? 'Imported Canal / River'),
          isPolygon: false,
          points: pts,
          width: props.waterway === 'river' ? 28 : 7,
        });
      } else {
        const { hierarchy, surface, width } = classifyRoadProps(props);
        roads.push({
          id: `imp-r-${fid}`,
          name: String(props.name ?? `Imported Road ${fid}`),
          hierarchy,
          surface,
          width,
          points: pts,
        });
      }
      return;
    }

    if (gType === 'MultiLineString' && Array.isArray(coords)) {
      (coords as unknown[][]).forEach((line, lIdx) => {
        const pts = convertCoordsArray(line);
        if (pts.length < 2) return;
        const { hierarchy, surface, width } = classifyRoadProps(props);
        roads.push({
          id: `imp-r-${fid}-${lIdx}`,
          name: String(props.name ?? `Imported Road ${fid}`),
          hierarchy,
          surface,
          width,
          points: pts,
        });
      });
      return;
    }

    const handlePolygon = (rings: unknown[], subIdx: string) => {
      if (!Array.isArray(rings) || !Array.isArray(rings[0])) return;
      const pts = convertCoordsArray(rings[0] as unknown[]);
      if (pts.length < 3) return;
      if (isWaterProp && !props.building) {
        waterways.push({
          id: `imp-w-${fid}${subIdx}`,
          name: String(props.name ?? 'Imported Waterbody'),
          isPolygon: true,
          points: pts,
          width: 10,
        });
      } else {
        const b = buildImportedBuilding(`${fid}${subIdx}`, pts, props);
        if (b) buildings.push(b);
      }
    };

    if (gType === 'Polygon' && Array.isArray(coords)) {
      handlePolygon(coords, '');
    } else if (gType === 'MultiPolygon' && Array.isArray(coords)) {
      (coords as unknown[][]).forEach((poly, pIdx) => handlePolygon(poly, `-${pIdx}`));
    }
  });

  return finalizeImport(file.name, 'geojson', roads, buildings, waterways, pois, crsTracker);
}
