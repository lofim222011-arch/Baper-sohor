/**
 * Geographic Coordinate Reference System:
 * - EPSG:4326 (WGS84 Lat/Lon)
 * - EPSG:32646 (WGS84 / UTM Zone 46N — authoritative metric CRS for Habiganj, Bangladesh ~91.4°E)
 * - 1:1 Local Metric Tangent Plane anchored at Central Habiganj Town Hall Axis (24.3775° N, 91.4148° E)
 *
 * TRUE 1:1 METRIC SCALE (GEO_SCALE = 1.0: 1 real meter = 1 3D world unit).
 */

export const ORIGIN_LAT = 24.3775;
export const ORIGIN_LON = 91.4148;
export const GEO_SCALE = 1.0;

const METERS_PER_DEG_LAT = 110760;
const METERS_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180); // ~101,390 m

// WGS84 Ellipsoid Constants for EPSG:32646 (UTM Zone 46N, Central Meridian 93°E)
const WGS84_A = 6378137.0;
const WGS84_F = 1 / 298.257223563;
const WGS84_E2 = 2 * WGS84_F - WGS84_F * WGS84_F;
const WGS84_EP2 = WGS84_E2 / (1 - WGS84_E2);
const UTM_K0 = 0.9996;
const UTM_ZONE46_CM_RAD = (93 * Math.PI) / 180;

export function geoToUtm46N(lat: number, lon: number): { easting: number; northing: number } {
  const phi = (lat * Math.PI) / 180;
  const lam = (lon * Math.PI) / 180;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const tanPhi = Math.tan(phi);

  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinPhi * sinPhi);
  const T = tanPhi * tanPhi;
  const C = WGS84_EP2 * cosPhi * cosPhi;
  const A = cosPhi * (lam - UTM_ZONE46_CM_RAD);

  const e4 = WGS84_E2 * WGS84_E2;
  const e6 = e4 * WGS84_E2;
  const M =
    WGS84_A *
    ((1 - WGS84_E2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi -
      ((3 * WGS84_E2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) -
      ((35 * e6) / 3072) * Math.sin(6 * phi));

  const easting =
    500000 +
    UTM_K0 *
      N *
      (A +
        ((1 - T + C) * Math.pow(A, 3)) / 6 +
        ((5 - 18 * T + T * T + 72 * C - 58 * WGS84_EP2) * Math.pow(A, 5)) / 120);

  const northing =
    UTM_K0 *
    (M +
      N *
        tanPhi *
        ((A * A) / 2 +
          ((5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4)) / 24 +
          ((61 - 58 * T + T * T + 600 * C - 330 * WGS84_EP2) * Math.pow(A, 6)) / 720));

  return { easting, northing };
}

export function utm46NToGeo(easting: number, northing: number): { lat: number; lon: number } {
  const x = easting - 500000;
  const y = northing;
  const e1 = (1 - Math.sqrt(1 - WGS84_E2)) / (1 + Math.sqrt(1 - WGS84_E2));
  const M = y / UTM_K0;
  const e4 = WGS84_E2 * WGS84_E2;
  const e6 = e4 * WGS84_E2;
  const mu = M / (WGS84_A * (1 - WGS84_E2 / 4 - (3 * e4) / 64 - (5 * e6) / 256));

  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * Math.pow(e1, 3)) / 32) * Math.sin(2 * mu) +
    ((21 * e1 * e1) / 16 - (55 * Math.pow(e1, 4)) / 32) * Math.sin(4 * mu) +
    ((151 * Math.pow(e1, 3)) / 96) * Math.sin(6 * mu) +
    ((1097 * Math.pow(e1, 4)) / 512) * Math.sin(8 * mu);

  const sinPhi1 = Math.sin(phi1);
  const cosPhi1 = Math.cos(phi1);
  const tanPhi1 = Math.tan(phi1);
  const N1 = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinPhi1 * sinPhi1);
  const R1 = (WGS84_A * (1 - WGS84_E2)) / Math.pow(1 - WGS84_E2 * sinPhi1 * sinPhi1, 1.5);
  const T1 = tanPhi1 * tanPhi1;
  const C1 = WGS84_EP2 * cosPhi1 * cosPhi1;
  const D = x / (N1 * UTM_K0);

  const latRad =
    phi1 -
    ((N1 * tanPhi1) / R1) *
      ((D * D) / 2 -
        ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * WGS84_EP2) * Math.pow(D, 4)) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * WGS84_EP2 - 3 * C1 * C1) *
          Math.pow(D, 6)) /
          720);

  const lonRad =
    UTM_ZONE46_CM_RAD +
    (D -
      ((1 + 2 * T1 + C1) * Math.pow(D, 3)) / 6 +
      ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * WGS84_EP2 + 24 * T1 * T1) * Math.pow(D, 5)) /
        120) /
      cosPhi1;

  return {
    lat: (latRad * 180) / Math.PI,
    lon: (lonRad * 180) / Math.PI,
  };
}

export const UTM46N_ORIGIN = geoToUtm46N(ORIGIN_LAT, ORIGIN_LON);

export function geoToWorld(lat: number, lon: number): { x: number; z: number } {
  const x = (lon - ORIGIN_LON) * METERS_PER_DEG_LON * GEO_SCALE;
  const z = (ORIGIN_LAT - lat) * METERS_PER_DEG_LAT * GEO_SCALE; // North = -Z, South = +Z
  return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
}

export function worldToGeo(x: number, z: number): { lat: number; lon: number } {
  const lon = ORIGIN_LON + x / (METERS_PER_DEG_LON * GEO_SCALE);
  const lat = ORIGIN_LAT - z / (METERS_PER_DEG_LAT * GEO_SCALE);
  return { lat, lon };
}

export function utm46NToWorld(easting: number, northing: number): { x: number; z: number } {
  const geo = utm46NToGeo(easting, northing);
  return geoToWorld(geo.lat, geo.lon);
}

export function worldToUtm46N(x: number, z: number): { easting: number; northing: number } {
  const geo = worldToGeo(x, z);
  return geoToUtm46N(geo.lat, geo.lon);
}

/** Shoelace polygon area in square kilometers */
export function computePolygonAreaKm2(poly: [number, number][]): number {
  let areaM2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    areaM2 += x1 * z2 - x2 * z1;
  }
  return (Math.abs(areaM2) * 0.5) / 1_000_000;
}
