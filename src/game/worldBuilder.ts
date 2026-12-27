import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRINDABAN_CAMPUS_BOUNDARY, BRINDABAN_MAIN_GATE } from './brindabanCampusData';
import { BOTTOLA_CHOTTOR } from './collegeRoadData';
import { COMMERCIAL_MARKET_PROPS } from './commercialBuildingsData';
import {
  BRIDGE_BY_SEGMENT,
  BRIDGE_CROSSINGS,
  BUILDINGS,
  CANALS_DRAINS,
  CURB_CENTER_Y,
  CURB_HEIGHT,
  CURB_WIDTH,
  DRAIN_SURFACE_Y,
  GRID_DIM,
  KHOWAI_RIVER_HALF_WIDTH,
  KHOWAI_RIVER_POLYLINE,
  OLD_KHOWAI_HALF_WIDTH,
  OLD_KHOWAI_PATHS,
  PLAYER_SPAWN,
  ROAD_ELEVATION_BY_HIERARCHY,
  ROAD_NODES,
  ROAD_SEGMENTS,
  SECTOR_SIZE,
  SIDEWALK_CENTER_Y,
  SIDEWALK_HEIGHT,
  SIDEWALK_WIDTH_BY_HIERARCHY,
  WATER_POLYGONS,
  WORLD_HALF_EXTENT,
  distToPolyline,
  distToSegment,
  getGroundHeightAt,
  getNearestNonBridgeRoadEdgeDist,
  getSectorCoords,
  isWaterAt,
  khowaiRiverCenterZ,
  pointInPolygon,
} from './mapData';
import { ParsedGisImport } from './gisImporter';
import { MaterialLibrary } from './materials';
import {
  createBuildingMesh,
  createKhowaiBridgeMesh,
  createOldKhowaiBridgeMesh,
} from './models/architecture';
import {
  createBrindabanCampusBoundaryWalls,
  createBrindabanCampusEnvironment,
  createBrindabanMainGate,
  createCampusBanyanTreeMesh,
} from './models/brindabanCampus';
import { ProceduralTextures } from './textures';
import { BuildingDef, RoadHierarchy, RoadSurfaceType } from './types';

export interface TrafficSignalActor {
  group: THREE.Group;
  redBulb: THREE.Mesh;
  amberBulb: THREE.Mesh;
  greenBulb: THREE.Mesh;
  x: number;
  z: number;
}

export interface BuildingCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  rotY: number;
  isObb?: boolean;
  localHalfW?: number;
  localHalfD?: number;
  maxY?: number;
  def: BuildingDef;
}

export interface WorldBuildResult {
  sectors: THREE.Group[][];
  sectorColliders: BuildingCollider[][][];
  roadLayers: Record<'main' | 'secondary' | 'collector' | 'access' | 'footpaths' | 'drainage', THREE.Group>;
  debugGroup: THREE.Group;
  lampBulbs: THREE.Mesh[];
  trafficSignals: TrafficSignalActor[];
  buildingColliders: BuildingCollider[];
  instancedShadowCasters: THREE.InstancedMesh[];
  missionBeam: THREE.Mesh;
  waypointBeam: THREE.Mesh;
  boats: { mesh: THREE.Group; baseX: number; phase: number }[];
  riverMesh: THREE.Mesh;
  waterMeshes: THREE.Object3D[];
}

function buildPolylineRibbonGeometry(
  poly: [number, number][],
  halfWidth: number,
  yLevel: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < poly.length; i++) {
    const [cx, cz] = poly[i];
    const [px, pz] = poly[Math.max(0, i - 1)];
    const [nx, nz] = poly[Math.min(poly.length - 1, i + 1)];
    const tx = nx - px;
    const tz = nz - pz;
    const len = Math.max(0.001, Math.hypot(tx, tz));
    const rx = -tz / len;
    const rz = tx / len;

    positions.push(cx - rx * halfWidth, yLevel, cz - rz * halfWidth);
    positions.push(cx + rx * halfWidth, yLevel, cz + rz * halfWidth);
    uvs.push(i / (poly.length - 1), 0);
    uvs.push(i / (poly.length - 1), 1);

    if (i < poly.length - 1) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function scaleUvV(geo: THREE.BufferGeometry, repeatV: number, repeatU = 1): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repeatU, uv.getY(i) * repeatV);
  }
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIndexed, false);
  nonIndexed.forEach((g) => g.dispose());
  return merged;
}

function buildSlopedBankRibbonGeometry(
  poly: [number, number][],
  innerHalfWidth: number,
  innerY: number,
  outerHalfWidth: number,
  outerY: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (const side of [1, -1] as const) {
    const baseOffset = positions.length / 3;
    for (let i = 0; i < poly.length; i++) {
      const [cx, cz] = poly[i];
      const [px, pz] = poly[Math.max(0, i - 1)];
      const [nx, nz] = poly[Math.min(poly.length - 1, i + 1)];
      const tx = nx - px;
      const tz = nz - pz;
      const len = Math.max(0.001, Math.hypot(tx, tz));
      const rx = (-tz / len) * side;
      const rz = (tx / len) * side;

      if (side === 1) {
        positions.push(cx + rx * innerHalfWidth, innerY, cz + rz * innerHalfWidth);
        positions.push(cx + rx * outerHalfWidth, outerY, cz + rz * outerHalfWidth);
      } else {
        positions.push(cx + rx * outerHalfWidth, outerY, cz + rz * outerHalfWidth);
        positions.push(cx + rx * innerHalfWidth, innerY, cz + rz * innerHalfWidth);
      }
      const vCoord = i / Math.max(1, poly.length - 1);
      uvs.push(0, vCoord, 1, vCoord);

      if (i < poly.length - 1) {
        const b = baseOffset + i * 2;
        indices.push(b, b + 1, b + 2);
        indices.push(b + 1, b + 3, b + 2);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildPolygonBankSkirtGeometry(
  pts: [number, number][],
  cx: number,
  cz: number,
  insetDist: number,
  innerY: number,
  outsetDist: number,
  outerY: number
): THREE.BufferGeometry {
  const n = pts.length;
  const innerPts: [number, number][] = [];
  const outerPts: [number, number][] = [];

  for (let i = 0; i < n; i++) {
    const [px, pz] = pts[i];
    const dx = px - cx;
    const dz = pz - cz;
    const r = Math.max(0.5, Math.hypot(dx, dz));
    const ux = dx / r;
    const uz = dz / r;
    const safeInset = Math.min(insetDist, r * 0.35);
    innerPts.push([px - ux * safeInset, pz - uz * safeInset]);
    outerPts.push([px + ux * outsetDist, pz + uz * outsetDist]);
  }

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTriUp = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cxp: number,
    cy: number,
    czp: number
  ) => {
    // Ensure triangle cross product faces +Y up
    const abx = bx - ax;
    const abz = bz - az;
    const acx = cxp - ax;
    const acz = czp - az;
    const crossY = abz * acx - abx * acz;
    if (crossY >= 0) {
      positions.push(ax, ay, az, bx, by, bz, cxp, cy, czp);
      uvs.push(0, 0, 1, 0, 1, 1);
    } else {
      positions.push(ax, ay, az, cxp, cy, czp, bx, by, bz);
      uvs.push(0, 0, 1, 1, 1, 0);
    }
  };

  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const [iax, iaz] = innerPts[i];
    const [ibx, ibz] = innerPts[next];
    const [oax, oaz] = outerPts[i];
    const [obx, obz] = outerPts[next];
    pushTriUp(iax, innerY, iaz, oax, outerY, oaz, obx, outerY, obz);
    pushTriUp(iax, innerY, iaz, obx, outerY, obz, ibx, innerY, ibz);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createPalmCrownGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.14;
    const pitch = i % 2 === 0 ? 0.28 : 0.48;
    const inner = new THREE.BoxGeometry(0.36, 0.08, 1.8);
    inner.translate(0, 0.12, 0.9);
    inner.rotateX(pitch - 0.35);
    inner.rotateY(yaw);
    parts.push(inner.toNonIndexed());
    inner.dispose();

    const outer = new THREE.ConeGeometry(0.45, 2.2, 4);
    outer.scale(1.1, 1.0, 0.25);
    outer.rotateX(Math.PI / 2 + 0.45);
    outer.translate(0, -0.35, 2.45);
    outer.rotateY(yaw);
    parts.push(outer.toNonIndexed());
    outer.dispose();
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.ConeGeometry(2.6, 1.3, 7);
}

function createBroadleafCanopyGeometry(): THREE.BufferGeometry {
  const lobes: [number, number, number, number, number, number][] = [
    [0, 0, 0, 2.5, 1.85, 2.5],
    [1.35, 0.35, 0.75, 1.85, 1.55, 1.85],
    [-1.25, 0.25, 0.9, 1.9, 1.5, 1.8],
    [0.2, 0.45, -1.3, 1.95, 1.6, 1.9],
    [-0.5, 1.35, 0.1, 1.75, 1.45, 1.75],
  ];
  const parts = lobes.map(([x, y, z, sx, sy, sz]) => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    const ni = g.index ? g.toNonIndexed() : g.clone();
    g.dispose();
    return ni;
  });
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.IcosahedronGeometry(2.6, 1);
}

function createNoukaBoatMesh(mats: MaterialLibrary): THREE.Group {
  const bg = new THREE.Group();
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-4.2, 0);
  hullShape.quadraticCurveTo(-2.2, 1.12, 0, 1.15);
  hullShape.quadraticCurveTo(2.2, 1.12, 4.2, 0);
  hullShape.quadraticCurveTo(2.2, -1.12, 0, -1.15);
  hullShape.quadraticCurveTo(-2.2, -1.12, -4.2, 0);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
    curveSegments: 10,
  });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.42, 0);
  const hull = new THREE.Mesh(hullGeo, mats.wood);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bg.add(hull);

  const chhoiMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const chhoi = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 3.2, 12, 1, false, 0, Math.PI),
    chhoiMat
  );
  chhoi.rotation.z = Math.PI / 2;
  chhoi.position.set(-0.2, 0.42, 0);
  chhoi.castShadow = true;
  bg.add(chhoi);

  const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.2, 6), mats.wood);
  oar.rotation.z = 0.85;
  oar.rotation.y = 0.35;
  oar.position.set(3.2, 0.55, 0.65);
  bg.add(oar);

  return bg;
}

function createBottolaChottorMesh(
  mats: MaterialLibrary,
  lampBulbs: THREE.Mesh[]
): THREE.Group {
  const chottor = new THREE.Group();
  const gy = ROAD_ELEVATION_BY_HIERARCHY.primary;
  chottor.position.set(BOTTOLA_CHOTTOR.x, gy, BOTTOLA_CHOTTOR.z);

  const outerPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(4.35, 4.65, 0.54, 8),
    mats.terracottaBrick
  );
  outerPlinth.position.y = 0.07;
  outerPlinth.receiveShadow = true;
  outerPlinth.castShadow = true;
  chottor.add(outerPlinth);

  const innerDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(3.45, 3.6, 0.42, 8),
    mats.concrete
  );
  innerDeck.position.y = 0.34;
  innerDeck.receiveShadow = true;
  chottor.add(innerDeck);

  const centerHub = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.3, 0.56, 8),
    mats.terracottaBrick
  );
  centerHub.position.y = 0.56;
  centerHub.receiveShadow = true;
  chottor.add(centerHub);

  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((rot, idx) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.36, 0.55), mats.concrete);
    bench.position.set(Math.sin(rot) * 2.85, 0.72, Math.cos(rot) * 2.85);
    bench.rotation.y = rot;
    bench.castShadow = true;
    chottor.add(bench);

    if (idx % 2 === 0) {
      const lx = Math.sin(rot + 0.45) * 3.75;
      const lz = Math.cos(rot + 0.45) * 3.75;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.8, 8), mats.steelDark);
      post.position.set(lx, 1.75, lz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), mats.lampBulbDay);
      bulb.position.set(lx, 3.22, lz);
      chottor.add(post, bulb);
      lampBulbs.push(bulb);
    }
  });

  const plaqueCanvas = document.createElement('canvas');
  plaqueCanvas.width = 256;
  plaqueCanvas.height = 96;
  const pCtx = plaqueCanvas.getContext('2d')!;
  pCtx.fillStyle = '#064e3b';
  pCtx.fillRect(0, 0, 256, 96);
  pCtx.strokeStyle = '#fbbf24';
  pCtx.lineWidth = 4;
  pCtx.strokeRect(4, 4, 248, 88);
  pCtx.fillStyle = '#ffffff';
  pCtx.font = 'bold 24px "Space Grotesk", sans-serif';
  pCtx.textAlign = 'center';
  pCtx.fillText('BOT-TOLA CHOTTOR', 128, 40);
  pCtx.fillStyle = '#a7f3d0';
  pCtx.font = '18px sans-serif';
  pCtx.fillText('COLLEGE RD · HABIGANJ', 128, 68);
  const plaqueTex = new THREE.CanvasTexture(plaqueCanvas);
  plaqueTex.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 0.65, 0.16),
    new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.4 })
  );
  plaque.position.set(0, 1.05, 3.85);
  chottor.add(plaque);

  return chottor;
}

function buildQaDebugGroup(): THREE.Group {
  const debugGroup = new THREE.Group();
  debugGroup.name = 'qa-debug-overlay';
  debugGroup.visible = false;

  const centerVerts: number[] = [];
  const edgeVerts: number[] = [];
  for (const r of ROAD_SEGMENTS) {
    const dx = r.x2 - r.x1;
    const dz = r.z2 - r.z1;
    const len = Math.max(0.001, Math.hypot(dx, dz));
    const rx = (-dz / len) * (r.width * 0.5);
    const rz = (dx / len) * (r.width * 0.5);
    const yC = r.isBridge ? 1.8 : 0.48;
    const yE = r.isBridge ? 1.75 : 0.44;

    centerVerts.push(r.x1, yC, r.z1, r.x2, yC, r.z2);
    edgeVerts.push(r.x1 + rx, yE, r.z1 + rz, r.x2 + rx, yE, r.z2 + rz);
    edgeVerts.push(r.x1 - rx, yE, r.z1 - rz, r.x2 - rx, yE, r.z2 - rz);
  }

  const centerGeo = new THREE.BufferGeometry();
  centerGeo.setAttribute('position', new THREE.Float32BufferAttribute(centerVerts, 3));
  debugGroup.add(
    new THREE.LineSegments(centerGeo, new THREE.LineBasicMaterial({ color: 0x22d3ee }))
  );

  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgeVerts, 3));
  debugGroup.add(
    new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0xfacc15 }))
  );

  const bVerts: number[] = [];
  for (const b of BUILDINGS) {
    if (b.footprint && b.footprint.length >= 3) {
      for (let i = 0; i < b.footprint.length; i++) {
        const [ax, az] = b.footprint[i];
        const [bx, bz] = b.footprint[(i + 1) % b.footprint.length];
        bVerts.push(b.x + ax, 0.52, b.z + az, b.x + bx, 0.52, b.z + bz);
      }
      continue;
    }
    const hw = b.width * 0.5;
    const hd = b.depth * 0.5;
    const c = Math.cos(b.rotationY);
    const s = Math.sin(b.rotationY);
    const corners: [number, number][] = [
      [b.x + hw * c - hd * s, b.z + hw * s + hd * c],
      [b.x - hw * c - hd * s, b.z - hw * s + hd * c],
      [b.x - hw * c + hd * s, b.z - hw * s - hd * c],
      [b.x + hw * c + hd * s, b.z + hw * s - hd * c],
    ];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i];
      const [bx, bz] = corners[(i + 1) % 4];
      bVerts.push(ax, 0.52, az, bx, 0.52, bz);
    }
  }
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bVerts, 3));
  debugGroup.add(new THREE.LineSegments(bGeo, new THREE.LineBasicMaterial({ color: 0xf97316 })));

  const campVerts: number[] = [];
  for (let i = 0; i < BRINDABAN_CAMPUS_BOUNDARY.length; i++) {
    const [ax, az] = BRINDABAN_CAMPUS_BOUNDARY[i];
    const [bx, bz] = BRINDABAN_CAMPUS_BOUNDARY[(i + 1) % BRINDABAN_CAMPUS_BOUNDARY.length];
    campVerts.push(ax, 0.72, az, bx, 0.72, bz);
  }
  const campGeo = new THREE.BufferGeometry();
  campGeo.setAttribute('position', new THREE.Float32BufferAttribute(campVerts, 3));
  debugGroup.add(new THREE.LineSegments(campGeo, new THREE.LineBasicMaterial({ color: 0x34d399 })));

  const gridVerts: number[] = [];
  for (let i = 0; i <= GRID_DIM; i++) {
    const coord = -WORLD_HALF_EXTENT + i * SECTOR_SIZE;
    gridVerts.push(coord, 0.4, -WORLD_HALF_EXTENT, coord, 0.4, WORLD_HALF_EXTENT);
    gridVerts.push(-WORLD_HALF_EXTENT, 0.4, coord, WORLD_HALF_EXTENT, 0.4, coord);
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridVerts, 3));
  debugGroup.add(
    new THREE.LineSegments(
      gridGeo,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
    )
  );

  const spawnMarker = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, 16, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  spawnMarker.position.set(PLAYER_SPAWN.x, 8, PLAYER_SPAWN.z);
  debugGroup.add(spawnMarker);

  return debugGroup;
}

export function buildHabiganjWorld(
  scene: THREE.Scene,
  mats: MaterialLibrary,
  textures: ProceduralTextures
): WorldBuildResult {
  // 1. Sculpted 6.4km x 6.4km Habiganj Floodplain Terrain (180x180 cells + precomputed hydrography bounds)
  const khowaiBridges = BRIDGE_CROSSINGS.filter((b) => b.isKhowai);
  const beelPolys = WATER_POLYGONS.filter((wp) => wp.kind === 'beel');
  const computePolyBBox = (pts: [number, number][], pad: number) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
  };
  const khowaiBox = computePolyBBox(KHOWAI_RIVER_POLYLINE, 80);
  const oldKhowaiMeta = OLD_KHOWAI_PATHS.map((op) => ({
    points: op.points,
    box: computePolyBBox(op.points, 22),
  }));
  const canalMeta = CANALS_DRAINS.map((c) => ({
    points: c.points,
    halfW: c.kind === 'canal' ? 3.6 : c.kind === 'stream' ? 2.8 : 1.6,
    box: computePolyBBox(c.points, 20),
  }));

  const groundGeo = new THREE.PlaneGeometry(6400, 6400, 180, 180);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const vx = gPos.getX(i);
    const vz = gPos.getZ(i);

    let distK = 9999;
    if (vx >= khowaiBox.minX && vx <= khowaiBox.maxX && vz >= khowaiBox.minZ && vz <= khowaiBox.maxZ) {
      distK = distToPolyline(vx, vz, KHOWAI_RIVER_POLYLINE).dist;
    }
    const onKhowaiBridgeZone =
      distK < 72 &&
      khowaiBridges.some((kb) => Math.hypot(vx - kb.x, vz - kb.z) < kb.span * 0.65);

    let h = 0;
    if (onKhowaiBridgeZone || distK < KHOWAI_RIVER_HALF_WIDTH + 4) {
      h = -1.45;
    } else if (distK < KHOWAI_RIVER_HALF_WIDTH + 16) {
      const t = Math.max(0, 1 - distK / (KHOWAI_RIVER_HALF_WIDTH + 16));
      h = -1.45 * t;
    } else {
      const roadEdgeDist = getNearestNonBridgeRoadEdgeDist(vx, vz);
      let inBeel = false;
      for (let bi = 0; bi < beelPolys.length; bi++) {
        const bp = beelPolys[bi];
        if (
          Math.abs(vx - bp.cx) < 165 &&
          Math.abs(vz - bp.cz) < 165 &&
          pointInPolygon(vx, vz, bp.points)
        ) {
          inBeel = true;
          break;
        }
      }

      if (inBeel && roadEdgeDist > 2.2) {
        h = -0.58;
      } else {
        let hydroH: number | null = null;
        let nearWater = false;
        const oldLimit = OLD_KHOWAI_HALF_WIDTH + 7;
        for (let oi = 0; oi < oldKhowaiMeta.length; oi++) {
          const om = oldKhowaiMeta[oi];
          if (vx < om.box.minX || vx > om.box.maxX || vz < om.box.minZ || vz > om.box.maxZ) continue;
          const od = distToPolyline(vx, vz, om.points).dist;
          if (od < oldLimit) {
            hydroH = -0.82 * Math.max(0, 1 - od / oldLimit);
            break;
          }
          if (od < 18) nearWater = true;
        }
        if (hydroH === null) {
          for (let ci = 0; ci < canalMeta.length; ci++) {
            const cm = canalMeta[ci];
            if (vx < cm.box.minX || vx > cm.box.maxX || vz < cm.box.minZ || vz > cm.box.maxZ) continue;
            const cd = distToPolyline(vx, vz, cm.points).dist;
            const lim = cm.halfW + 4.5;
            if (cd < lim) {
              hydroH = -0.55 * Math.max(0, 1 - cd / lim);
              break;
            }
            if (cd < 16) nearWater = true;
          }
        }
        if (hydroH === null) {
          for (let wi = 0; wi < WATER_POLYGONS.length; wi++) {
            const wp = WATER_POLYGONS[wi];
            if (Math.abs(vx - wp.cx) > 160 || Math.abs(vz - wp.cz) > 160) continue;
            if (pointInPolygon(vx, vz, wp.points)) {
              hydroH = wp.kind === 'beel' ? -0.58 : -0.68;
              break;
            }
            if (Math.hypot(vx - wp.cx, vz - wp.cz) < 26) nearWater = true;
          }
        }

        if (hydroH !== null) {
          h = hydroH;
        } else {
          const inCampus = pointInPolygon(vx, vz, BRINDABAN_CAMPUS_BOUNDARY);
          if (!inCampus) {
            const blend = roadEdgeDist < 4.5 ? 0 : roadEdgeDist < 14.0 ? (roadEdgeDist - 4.5) / 9.5 : 1;
            if (blend > 0) {
              h =
                (Math.sin(vx * 0.0036) * Math.cos(vz * 0.0032) * 0.25 +
                  Math.sin((vx + vz) * 0.0018) * 0.12) *
                blend;
            }
          }
          if (roadEdgeDist < 5.5) {
            h -= 0.045;
          } else if (roadEdgeDist > 2.2 && nearWater) {
            h = Math.min(h, -0.18);
          }
        }
      }
    }
    gPos.setY(i, h);
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, mats.grass);
  ground.receiveShadow = true;
  ground.castShadow = false;
  scene.add(ground);

  // 2. Geographically Accurate Hydrography (Distinct Materials & Sloped Banks, Zero Stacked Duplicates)
  // 2a. Active River Khowai Channel & Sloped Alluvial Embankments
  const riverMesh = new THREE.Mesh(
    buildPolylineRibbonGeometry(KHOWAI_RIVER_POLYLINE, KHOWAI_RIVER_HALF_WIDTH, -0.42),
    mats.water
  );
  riverMesh.receiveShadow = true;
  riverMesh.castShadow = false;
  const waterMeshes: THREE.Object3D[] = [riverMesh];
  scene.add(riverMesh);

  const riverBankMesh = new THREE.Mesh(
    buildSlopedBankRibbonGeometry(
      KHOWAI_RIVER_POLYLINE,
      KHOWAI_RIVER_HALF_WIDTH - 2.0,
      -0.82,
      KHOWAI_RIVER_HALF_WIDTH + 14.0,
      0.04
    ),
    mats.riverBank
  );
  riverBankMesh.receiveShadow = true;
  riverBankMesh.castShadow = false;
  scene.add(riverBankMesh);

  // 2b. Old Khowai Cutoff Oxbow Channels + Widened Oxbow Basins (Unified Single Surface @ y = +0.014m)
  const oxbowWaterGeos: THREE.BufferGeometry[] = [];
  const oxbowBankGeos: THREE.BufferGeometry[] = [];
  OLD_KHOWAI_PATHS.forEach((op) => {
    const channelGeo = buildPolylineRibbonGeometry(op.points, OLD_KHOWAI_HALF_WIDTH, 0.014);
    oxbowWaterGeos.push(channelGeo.index ? channelGeo.toNonIndexed() : channelGeo);

    const bankGeo = buildSlopedBankRibbonGeometry(
      op.points,
      OLD_KHOWAI_HALF_WIDTH - 0.5,
      -0.28,
      OLD_KHOWAI_HALF_WIDTH + 2.2,
      0.025
    );
    oxbowBankGeos.push(bankGeo.index ? bankGeo.toNonIndexed() : bankGeo);
  });

  // 2c. Canals, Ummednagar Khal & Rampur Khal Crossings
  const canalBankGeos: THREE.BufferGeometry[] = [];
  CANALS_DRAINS.forEach((c) => {
    if (c.points.length < 2) return;
    const canalHalfWidth = c.kind === 'canal' ? 3.2 : c.kind === 'stream' ? 2.5 : 1.4;
    const cg = buildPolylineRibbonGeometry(c.points, canalHalfWidth, 0.014);
    oxbowWaterGeos.push(cg.index ? cg.toNonIndexed() : cg);

    const cBank = buildSlopedBankRibbonGeometry(
      c.points,
      Math.max(0.6, canalHalfWidth - 0.4),
      -0.22,
      canalHalfWidth + 1.4,
      0.022
    );
    canalBankGeos.push(cBank.index ? cBank.toNonIndexed() : cBank);
  });

  // 2d. Categorized Water Polygons: Oxbow Basins, Seasonal Beels, Ponds & Railway Borrow Pits
  const beelWaterGeos: THREE.BufferGeometry[] = [];
  const beelBankGeos: THREE.BufferGeometry[] = [];
  const pondWaterGeos: THREE.BufferGeometry[] = [];
  const pondBankGeos: THREE.BufferGeometry[] = [];

  WATER_POLYGONS.forEach((wp) => {
    if (wp.points.length < 3) return;
    const shape = new THREE.Shape();
    wp.points.forEach(([px, pz], idx) => {
      if (idx === 0) shape.moveTo(px, -pz);
      else shape.lineTo(px, -pz);
    });
    shape.closePath();
    const sg = new THREE.ShapeGeometry(shape, 4);
    sg.rotateX(-Math.PI / 2);

    if (wp.kind === 'oxbow_basin') {
      sg.translate(0, 0.014, 0);
      oxbowWaterGeos.push(sg.index ? sg.toNonIndexed() : sg);
      oxbowBankGeos.push(
        buildPolygonBankSkirtGeometry(wp.points, wp.cx, wp.cz, 0.6, -0.24, 1.2, 0.022)
      );
    } else if (wp.kind === 'beel') {
      sg.translate(0, -0.14, 0);
      beelWaterGeos.push(sg.index ? sg.toNonIndexed() : sg);
      beelBankGeos.push(
        buildPolygonBankSkirtGeometry(wp.points, wp.cx, wp.cz, 2.5, -0.44, 3.8, 0.03)
      );
    } else {
      sg.translate(0, 0.012, 0);
      pondWaterGeos.push(sg.index ? sg.toNonIndexed() : sg);
      pondBankGeos.push(
        buildPolygonBankSkirtGeometry(wp.points, wp.cx, wp.cz, 0.6, -0.24, 1.2, 0.02)
      );
    }
  });

  const mergedOxbowWater = mergeSafe(oxbowWaterGeos);
  if (mergedOxbowWater) {
    const mesh = new THREE.Mesh(mergedOxbowWater, mats.oxbowWater);
    mesh.receiveShadow = true;
    waterMeshes.push(mesh);
    scene.add(mesh);
  }
  const mergedOxbowBanks = mergeSafe([...oxbowBankGeos, ...canalBankGeos]);
  if (mergedOxbowBanks) {
    const mesh = new THREE.Mesh(mergedOxbowBanks, mats.riverBank);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const mergedBeelWater = mergeSafe(beelWaterGeos);
  if (mergedBeelWater) {
    const mesh = new THREE.Mesh(mergedBeelWater, mats.beelWater);
    mesh.receiveShadow = true;
    waterMeshes.push(mesh);
    scene.add(mesh);
  }
  const mergedBeelBanks = mergeSafe(beelBankGeos);
  if (mergedBeelBanks) {
    const mesh = new THREE.Mesh(mergedBeelBanks, mats.wetlandBank);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const mergedPondWater = mergeSafe(pondWaterGeos);
  if (mergedPondWater) {
    const mesh = new THREE.Mesh(mergedPondWater, mats.pondWater);
    mesh.receiveShadow = true;
    waterMeshes.push(mesh);
    scene.add(mesh);
  }
  const mergedPondBanks = mergeSafe(pondBankGeos);
  if (mergedPondBanks) {
    const mesh = new THREE.Mesh(mergedPondBanks, mats.wetlandBank);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // 3. Country Wooden Boats (Nouka) & Riverfront Ghats
  const boats: { mesh: THREE.Group; baseX: number; phase: number }[] = [];
  [-1050, -560, -210, 125, 580, 960].forEach((bx, idx) => {
    const bg = createNoukaBoatMesh(mats);
    bg.position.set(bx, -0.26, khowaiRiverCenterZ(bx) + (idx % 2 === 0 ? 13 : -14));
    bg.rotation.y = idx % 2 === 0 ? 0.12 : Math.PI - 0.14;
    scene.add(bg);
    boats.push({ mesh: bg, baseX: bx, phase: idx * 1.7 });
  });

  [-130, -780].forEach((gx) => {
    const gz = khowaiRiverCenterZ(gx) + KHOWAI_RIVER_HALF_WIDTH - 2;
    const dock = new THREE.Mesh(new THREE.BoxGeometry(10, 0.35, 12), mats.wood);
    dock.position.set(gx, 0.08, gz);
    dock.receiveShadow = true;
    scene.add(dock);
  });

  // 4. Streaming 8x8 Sector Groups
  const sectors: THREE.Group[][] = [];
  for (let sx = 0; sx < GRID_DIM; sx++) {
    sectors[sx] = [];
    for (let sz = 0; sz < GRID_DIM; sz++) {
      const g = new THREE.Group();
      g.name = `sector-${sx}-${sz}`;
      scene.add(g);
      sectors[sx][sz] = g;
    }
  }

  const roadLayers: WorldBuildResult['roadLayers'] = {
    main: new THREE.Group(),
    secondary: new THREE.Group(),
    collector: new THREE.Group(),
    access: new THREE.Group(),
    footpaths: new THREE.Group(),
    drainage: new THREE.Group(),
  };
  roadLayers.main.name = 'layer-main-roads';
  roadLayers.secondary.name = 'layer-secondary-roads';
  roadLayers.collector.name = 'layer-collector-roads';
  roadLayers.access.name = 'layer-access-lanes';
  roadLayers.footpaths.name = 'layer-footpaths';
  roadLayers.drainage.name = 'layer-roadside-drainage';

  // 5. Sector-Chunked Road Network (Carriageway, Raised Curbs, Sidewalks, Drains, Junctions, Crosswalks)
  type SurfaceBuckets = Record<RoadSurfaceType, THREE.BufferGeometry[]>;
  interface SectorRoadBucket {
    hierarchy: Record<RoadHierarchy, SurfaceBuckets>;
    junctions: SurfaceBuckets;
    footpaths: THREE.BufferGeometry[];
    curbs: THREE.BufferGeometry[];
    drains: THREE.BufferGeometry[];
    crosswalks: THREE.BufferGeometry[];
    poles: { x: number; z: number; yaw: number; gy: number }[];
    cableVerts: number[];
  }

  const makeSurfaceBuckets = (): SurfaceBuckets => ({
    asphalt: [],
    concrete: [],
    brick: [],
    earthen: [],
  });
  const sectorRoads: SectorRoadBucket[][] = Array.from({ length: GRID_DIM }, () =>
    Array.from({ length: GRID_DIM }, () => ({
      hierarchy: {
        primary: makeSurfaceBuckets(),
        secondary: makeSurfaceBuckets(),
        collector: makeSurfaceBuckets(),
        access: makeSurfaceBuckets(),
      },
      junctions: makeSurfaceBuckets(),
      footpaths: [],
      curbs: [],
      drains: [],
      crosswalks: [],
      poles: [],
      cableVerts: [],
    }))
  );

  const nodeMaxWidth = new Map<string, number>();
  const nodeMaxRank = new Map<string, number>();
  const nodeDegree = new Map<string, number>();
  const nodeSurface = new Map<string, RoadSurfaceType>();
  const rankMap: Record<RoadHierarchy, number> = { primary: 4, secondary: 3, collector: 2, access: 1 };
  const surfacePriority: Record<RoadSurfaceType, number> = {
    asphalt: 4,
    concrete: 3,
    brick: 2,
    earthen: 1,
  };

  for (const seg of ROAD_SEGMENTS) {
    const r = rankMap[seg.hierarchy];
    const surf: RoadSurfaceType = seg.surface ?? 'asphalt';
    nodeMaxWidth.set(seg.fromNode, Math.max(nodeMaxWidth.get(seg.fromNode) ?? 0, seg.width));
    nodeMaxWidth.set(seg.toNode, Math.max(nodeMaxWidth.get(seg.toNode) ?? 0, seg.width));
    nodeMaxRank.set(seg.fromNode, Math.max(nodeMaxRank.get(seg.fromNode) ?? 0, r));
    nodeMaxRank.set(seg.toNode, Math.max(nodeMaxRank.get(seg.toNode) ?? 0, r));
    nodeDegree.set(seg.fromNode, (nodeDegree.get(seg.fromNode) ?? 0) + 1);
    nodeDegree.set(seg.toNode, (nodeDegree.get(seg.toNode) ?? 0) + 1);

    const prevFromSurf = nodeSurface.get(seg.fromNode);
    if (!prevFromSurf || surfacePriority[surf] > surfacePriority[prevFromSurf]) {
      nodeSurface.set(seg.fromNode, surf);
    }
    const prevToSurf = nodeSurface.get(seg.toNode);
    if (!prevToSurf || surfacePriority[surf] > surfacePriority[prevToSurf]) {
      nodeSurface.set(seg.toNode, surf);
    }
  }

  const elevMap = ROAD_ELEVATION_BY_HIERARCHY;

  ROAD_SEGMENTS.forEach((seg) => {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) return;
    const angle = Math.atan2(dx, dz);
    const dirX = dx / len;
    const dirZ = dz / len;
    const rightX = -dirZ;
    const rightZ = dirX;
    const roadY = elevMap[seg.hierarchy];
    const surf: RoadSurfaceType = seg.surface ?? 'asphalt';

    const addRoadStrip = (
      startD: number,
      endD: number,
      crosswalkStart: boolean,
      crosswalkEnd: boolean
    ) => {
      const stripLen = endD - startD;
      if (stripLen < 0.6) return;
      const midD = (startD + endD) * 0.5;
      const cx = seg.x1 + dirX * midD;
      const cz = seg.z1 + dirZ * midD;
      const { sx, sz } = getSectorCoords(cx, cz);
      const bucket = sectorRoads[sx][sz];

      // A) Textured Carriageway Strip
      const roadGeo = new THREE.PlaneGeometry(seg.width, stripLen);
      scaleUvV(roadGeo, Math.max(1, Math.round(stripLen / 14)));
      roadGeo.rotateX(-Math.PI / 2);
      roadGeo.rotateY(angle);
      roadGeo.translate(cx, roadY, cz);
      bucket.hierarchy[seg.hierarchy][surf].push(roadGeo);

      // B) Raised Curb Edges & Flanking Sidewalks (Footpaths)
      if (seg.hasSidewalk) {
        const swWidth = SIDEWALK_WIDTH_BY_HIERARCHY[seg.hierarchy];
        const curbOffset = seg.width * 0.5 + CURB_WIDTH * 0.5;
        const swCenterOffset = seg.width * 0.5 + CURB_WIDTH + swWidth * 0.5;

        for (const side of [-1, 1] as const) {
          const curbGeo = new THREE.BoxGeometry(CURB_WIDTH, CURB_HEIGHT, stripLen);
          scaleUvV(curbGeo, Math.max(1, Math.round(stripLen / 6)), 1);
          curbGeo.rotateY(angle);
          curbGeo.translate(
            cx + rightX * side * curbOffset,
            CURB_CENTER_Y,
            cz + rightZ * side * curbOffset
          );
          bucket.curbs.push(curbGeo);

          const swGeo = new THREE.BoxGeometry(swWidth, SIDEWALK_HEIGHT, stripLen);
          scaleUvV(swGeo, Math.max(1, Math.round(stripLen / 8)), 1);
          swGeo.rotateY(angle);
          swGeo.translate(
            cx + rightX * side * swCenterOffset,
            SIDEWALK_CENTER_Y,
            cz + rightZ * side * swCenterOffset
          );
          bucket.footpaths.push(swGeo);
        }
      }

      // C) Roadside Concrete Drainage Channels with Grates & Slab Covers
      if (seg.hasDrain) {
        const drainOffset = seg.hasSidewalk
          ? seg.width * 0.5 + (seg.hierarchy === 'primary' ? 2.85 : 2.35)
          : seg.width * 0.5 + 0.58;
        for (const side of [-1, 1] as const) {
          const drainGeo = new THREE.PlaneGeometry(0.96, stripLen);
          scaleUvV(drainGeo, Math.max(1, Math.round(stripLen / 10)));
          drainGeo.rotateX(-Math.PI / 2);
          drainGeo.rotateY(angle);
          drainGeo.translate(
            cx + rightX * side * drainOffset,
            DRAIN_SURFACE_Y,
            cz + rightZ * side * drainOffset
          );
          bucket.drains.push(drainGeo);
        }
      }

      // D) Zebra Crosswalks near Major Intersections
      if ((seg.hierarchy === 'primary' || seg.hierarchy === 'secondary') && stripLen > 24) {
        const wFrom = (nodeMaxWidth.get(seg.fromNode) ?? seg.width) * 0.56 + 2.0;
        const wTo = (nodeMaxWidth.get(seg.toNode) ?? seg.width) * 0.56 + 2.0;

        if (crosswalkStart && stripLen > wFrom + 4) {
          const zx = seg.x1 + dirX * (startD + wFrom);
          const zz = seg.z1 + dirZ * (startD + wFrom);
          if (!isWaterAt(zx, zz)) {
            const zSec = getSectorCoords(zx, zz);
            const z1Geo = new THREE.PlaneGeometry(seg.width * 0.88, 2.8);
            z1Geo.rotateX(-Math.PI / 2);
            z1Geo.rotateY(angle);
            z1Geo.translate(zx, roadY + 0.01, zz);
            sectorRoads[zSec.sx][zSec.sz].crosswalks.push(z1Geo);
          }
        }
        if (crosswalkEnd && stripLen > wTo + 4) {
          const zx = seg.x1 + dirX * (endD - wTo);
          const zz = seg.z1 + dirZ * (endD - wTo);
          if (!isWaterAt(zx, zz)) {
            const zSec = getSectorCoords(zx, zz);
            const z2Geo = new THREE.PlaneGeometry(seg.width * 0.88, 2.8);
            z2Geo.rotateX(-Math.PI / 2);
            z2Geo.rotateY(angle);
            z2Geo.translate(zx, roadY + 0.01, zz);
            sectorRoads[zSec.sx][zSec.sz].crosswalks.push(z2Geo);
          }
        }
      }

      // E) Grounded Utility Poles & Overhead Powerlines along Primary/Secondary corridors
      if ((seg.hierarchy === 'primary' || seg.hierarchy === 'secondary') && stripLen > 52) {
        const poleOffset = seg.width * 0.5 + 1.65;
        const count = Math.max(2, Math.floor(stripLen / 72));
        let prevPx = 0;
        let prevPz = 0;
        let prevGy = 0;
        for (let i = 0; i < count; i++) {
          const distAlong = startD + stripLen * ((i + 0.5) / count);
          const px = seg.x1 + dirX * distAlong + rightX * poleOffset;
          const pz = seg.z1 + dirZ * distAlong + rightZ * poleOffset;
          if (isWaterAt(px, pz)) continue;
          const gy = getGroundHeightAt(px, pz);
          const pSec = getSectorCoords(px, pz);
          const pBucket = sectorRoads[pSec.sx][pSec.sz];
          pBucket.poles.push({ x: px, z: pz, yaw: angle, gy });
          if (i > 0 && prevPx !== 0) {
            pBucket.cableVerts.push(prevPx, prevGy + 7.55, prevPz, px, gy + 7.55, pz);
            pBucket.cableVerts.push(
              prevPx + rightX * 0.4,
              prevGy + 7.4,
              prevPz + rightZ * 0.4,
              px + rightX * 0.4,
              gy + 7.4,
              pz + rightZ * 0.4
            );
          }
          prevPx = px;
          prevPz = pz;
          prevGy = gy;
        }
      }
    };

    if (seg.isBridge) {
      const br = BRIDGE_BY_SEGMENT.get(seg.id);
      if (br) {
        if (br.isKhowai) {
          scene.add(createKhowaiBridgeMesh(br.x, br.z, seg.width, mats, br.yaw, br.span));
        } else {
          scene.add(
            createOldKhowaiBridgeMesh(
              br.x,
              br.z,
              br.yaw,
              seg.width,
              br.span,
              mats,
              br.isCanal ? 0.55 : 1.35
            )
          );
        }
        addRoadStrip(0, br.startDist, true, false);
        addRoadStrip(br.endDist, len, false, true);
      }
      return;
    }

    addRoadStrip(0, len, true, true);
  });

  // Continuous Road Junction Caps across ALL Intersections & Bends (degree >= 2)
  ROAD_NODES.forEach((n) => {
    const deg = nodeDegree.get(n.id) ?? 0;
    if (deg < 2 || isWaterAt(n.x, n.z)) return;
    const rank = nodeMaxRank.get(n.id) ?? 1;
    const maxW = nodeMaxWidth.get(n.id) ?? 5.0;
    const surf = nodeSurface.get(n.id) ?? 'asphalt';
    const padY = rank === 4 ? 0.146 : rank === 3 ? 0.142 : rank === 2 ? 0.138 : 0.134;
    const pad = new THREE.CircleGeometry(maxW * 0.56, 16);
    scaleUvV(pad, 0.5, 0.5);
    pad.rotateX(-Math.PI / 2);
    pad.translate(n.x, padY, n.z);
    const { sx, sz } = getSectorCoords(n.x, n.z);
    sectorRoads[sx][sz].junctions[surf].push(pad);
  });

  const addMerged = (
    geos: THREE.BufferGeometry[],
    mat: THREE.Material,
    targetGroup: THREE.Group
  ) => {
    const merged = mergeSafe(geos);
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    targetGroup.add(mesh);
  };

  const uPoleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82 });
  const uPoleGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.4, 6);
  const uArmGeo = new THREE.BoxGeometry(1.4, 0.12, 0.12);
  const cableMat = new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.72 });
  const dummy = new THREE.Object3D();

  for (let sx = 0; sx < GRID_DIM; sx++) {
    for (let sz = 0; sz < GRID_DIM; sz++) {
      const b = sectorRoads[sx][sz];
      const secGroup = sectors[sx][sz];

      addMerged(b.hierarchy.primary.asphalt, mats.asphaltPrimary, secGroup);
      addMerged(b.hierarchy.primary.concrete, mats.concreteRoad, secGroup);
      addMerged(b.hierarchy.primary.brick, mats.brickRoad, secGroup);
      addMerged(b.hierarchy.primary.earthen, mats.earthenRoad, secGroup);

      addMerged(b.hierarchy.secondary.asphalt, mats.asphaltSecondary, secGroup);
      addMerged(b.hierarchy.secondary.concrete, mats.concreteRoad, secGroup);
      addMerged(b.hierarchy.secondary.brick, mats.brickRoad, secGroup);
      addMerged(b.hierarchy.secondary.earthen, mats.earthenRoad, secGroup);

      addMerged(b.hierarchy.collector.asphalt, mats.asphaltCollector, secGroup);
      addMerged(b.hierarchy.collector.concrete, mats.concreteRoad, secGroup);
      addMerged(b.hierarchy.collector.brick, mats.brickRoad, secGroup);
      addMerged(b.hierarchy.collector.earthen, mats.earthenRoad, secGroup);

      addMerged(b.hierarchy.access.asphalt, mats.asphaltAccess, secGroup);
      addMerged(b.hierarchy.access.concrete, mats.concreteRoad, secGroup);
      addMerged(b.hierarchy.access.brick, mats.brickRoad, secGroup);
      addMerged(b.hierarchy.access.earthen, mats.earthenRoad, secGroup);

      addMerged(b.junctions.asphalt, mats.asphaltJunction, secGroup);
      addMerged(b.junctions.concrete, mats.concreteRoad, secGroup);
      addMerged(b.junctions.brick, mats.brickRoad, secGroup);
      addMerged(b.junctions.earthen, mats.earthenRoad, secGroup);

      addMerged(b.curbs, mats.roadCurb, secGroup);
      addMerged(b.footpaths, mats.sidewalk, secGroup);
      addMerged(b.drains, mats.drainChannel, secGroup);
      addMerged(b.crosswalks, mats.zebraCrossing, secGroup);

      if (b.poles.length > 0) {
        const uPoleInst = new THREE.InstancedMesh(uPoleGeo, uPoleMat, b.poles.length);
        const uArmInst = new THREE.InstancedMesh(uArmGeo, uPoleMat, b.poles.length);
        uPoleInst.castShadow = false;
        b.poles.forEach((up, idx) => {
          dummy.position.set(up.x, up.gy + 3.8, up.z);
          dummy.rotation.set(0, up.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          uPoleInst.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(up.x, up.gy + 7.45, up.z);
          dummy.updateMatrix();
          uArmInst.setMatrixAt(idx, dummy.matrix);
        });
        uPoleInst.instanceMatrix.needsUpdate = true;
        uArmInst.instanceMatrix.needsUpdate = true;
        uPoleInst.computeBoundingSphere();
        uArmInst.computeBoundingSphere();
        secGroup.add(uPoleInst, uArmInst);

        if (b.cableVerts.length > 0) {
          const cableGeo = new THREE.BufferGeometry();
          cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(b.cableVerts, 3));
          secGroup.add(new THREE.LineSegments(cableGeo, cableMat));
        }
      }
    }
  }

  // 6. Individualized LOD Buildings assigned to 8x8 Streaming Sectors + Spatial Collider Grid
  const buildingColliders: BuildingCollider[] = [];
  const sectorColliders: BuildingCollider[][][] = Array.from({ length: GRID_DIM }, () =>
    Array.from({ length: GRID_DIM }, () => [])
  );
  BUILDINGS.forEach((b) => {
    const { sx, sz } = getSectorCoords(b.x, b.z);
    const lod = createBuildingMesh(b, mats, textures);
    sectors[sx][sz].add(lod);

    const cosR = Math.abs(Math.cos(b.rotationY));
    const sinR = Math.abs(Math.sin(b.rotationY));
    const halfW = (b.width * cosR + b.depth * sinR) * 0.5 + 0.55;
    const halfD = (b.width * sinR + b.depth * cosR) * 0.5 + 0.55;
    const floorHeight = b.category === 'small_house' ? 3.2 : 3.5;
    const isCommercialObb = Boolean(b.commercialMeta);
    const col: BuildingCollider = {
      x: b.x,
      z: b.z,
      halfW,
      halfD,
      rotY: b.rotationY,
      isObb: isCommercialObb,
      localHalfW: isCommercialObb ? b.width * 0.5 + 0.38 : undefined,
      localHalfD: isCommercialObb ? b.depth * 0.5 + 0.38 : undefined,
      maxY: b.floors * floorHeight + 2.5,
      def: b,
    };
    buildingColliders.push(col);

    const minS = getSectorCoords(b.x - halfW - 4, b.z - halfD - 4);
    const maxS = getSectorCoords(b.x + halfW + 4, b.z + halfD + 4);
    for (let cx = minS.sx; cx <= maxS.sx; cx++) {
      for (let cz = minS.sz; cz <= maxS.sz; cz++) {
        sectorColliders[cx][cz].push(col);
      }
    }
  });

  const bridgeSegments = ROAD_SEGMENTS.filter((r) => r.isBridge);
  const isPropClear = (px: number, pz: number, minRoadEdge: number, bldgPad = 1.6): boolean => {
    if (isWaterAt(px, pz)) return false;
    if (distToPolyline(px, pz, KHOWAI_RIVER_POLYLINE).dist < KHOWAI_RIVER_HALF_WIDTH + 6) return false;
    if (OLD_KHOWAI_PATHS.some((op) => distToPolyline(px, pz, op.points).dist < OLD_KHOWAI_HALF_WIDTH + 4)) {
      return false;
    }
    if (Math.hypot(px - PLAYER_SPAWN.x, pz - PLAYER_SPAWN.z) < 6.0) return false;
    if (Math.hypot(px - BOTTOLA_CHOTTOR.x, pz - BOTTOLA_CHOTTOR.z) < BOTTOLA_CHOTTOR.radius + 1.5) return false;
    if (Math.hypot(px - BRINDABAN_MAIN_GATE.x, pz - BRINDABAN_MAIN_GATE.z) < 12.0) return false;
    if (pointInPolygon(px, pz, BRINDABAN_CAMPUS_BOUNDARY)) return false;
    if (getNearestNonBridgeRoadEdgeDist(px, pz) < minRoadEdge) return false;
    for (let i = 0; i < bridgeSegments.length; i++) {
      const r = bridgeSegments[i];
      if (distToSegment(px, pz, r.x1, r.z1, r.x2, r.z2) < r.width * 0.5 + 6) return false;
    }
    for (const c of buildingColliders) {
      if (Math.abs(px - c.x) < c.halfW + bldgPad && Math.abs(pz - c.z) < c.halfD + bldgPad) {
        return false;
      }
    }
    return true;
  };

  // 7. Sector-Chunked Instanced Tropical Vegetation
  interface SectorVegBucket {
    broadleaf: { x: number; z: number; scale: number }[];
    palms: { x: number; z: number; scale: number }[];
    bushes: { x: number; z: number; scale: number }[];
    soilPatches: { x: number; z: number; scale: number }[];
    tongStalls: { x: number; z: number; yaw: number; colorHex: number }[];
    benches: { x: number; z: number; yaw: number }[];
    wasteBins: { x: number; z: number }[];
    marketCrates: { x: number; z: number; yaw: number }[];
    marketBaskets: { x: number; z: number; yaw: number; colorHex: number }[];
    marketUmbrellas: { x: number; z: number; yaw: number; colorHex: number }[];
  }
  const sectorVeg: SectorVegBucket[][] = Array.from({ length: GRID_DIM }, () =>
    Array.from({ length: GRID_DIM }, () => ({
      broadleaf: [],
      palms: [],
      bushes: [],
      soilPatches: [],
      tongStalls: [],
      benches: [],
      wasteBins: [],
      marketCrates: [],
      marketBaskets: [],
      marketUmbrellas: [],
    }))
  );

  let seed = 243775;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 2100; i++) {
    const tx = (rand() - 0.5) * (WORLD_HALF_EXTENT * 1.94);
    const tz = (rand() - 0.5) * (WORLD_HALF_EXTENT * 1.94);
    if (!isPropClear(tx, tz, 4.8, 4.5)) continue;

    const { sx, sz } = getSectorCoords(tx, tz);
    const sb = sectorVeg[sx][sz];
    const roll = rand();
    if (roll < 0.46) {
      sb.broadleaf.push({ x: tx, z: tz, scale: 0.85 + rand() * 0.45 });
    } else if (roll < 0.70) {
      sb.palms.push({ x: tx, z: tz, scale: 0.9 + rand() * 0.4 });
    } else if (roll < 0.89) {
      sb.bushes.push({ x: tx, z: tz, scale: 0.75 + rand() * 0.5 });
    } else {
      sb.soilPatches.push({ x: tx, z: tz, scale: 5 + rand() * 10 });
    }
  }

  ROAD_SEGMENTS.forEach((seg, sIdx) => {
    if (seg.isBridge || (seg.hierarchy !== 'primary' && seg.hierarchy !== 'secondary')) return;
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    if (len < 75) return;
    const rightX = -dz / len;
    const rightZ = dx / len;
    const side = sIdx % 2 === 0 ? 1 : -1;
    const step = 38;
    for (let d = 24; d <= len - 24; d += step) {
      const tx = seg.x1 + (dx / len) * d + rightX * side * (seg.width * 0.5 + 3.4);
      const tz = seg.z1 + (dz / len) * d + rightZ * side * (seg.width * 0.5 + 3.4);
      if (isPropClear(tx, tz, 2.4, 2.5)) {
        const { sx, sz } = getSectorCoords(tx, tz);
        sectorVeg[sx][sz].broadleaf.push({ x: tx, z: tz, scale: 0.72 + (d % 3) * 0.08 });
      }
    }
  });

  // 8. Roadside Life & Urban Furniture
  ROAD_SEGMENTS.forEach((seg, sIdx) => {
    if (seg.isBridge || !seg.hasSidewalk) return;
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    if (len < 70) return;
    const yaw = Math.atan2(dx, dz);
    const dirX = dx / len;
    const dirZ = dz / len;
    const rightX = -dirZ;
    const rightZ = dirX;
    const swDist = seg.width * 0.5 + 1.5;

    for (let d = 32; d <= len - 32; d += 46) {
      const side = (sIdx + Math.floor(d)) % 2 === 0 ? 1 : -1;
      const px = seg.x1 + dirX * d + rightX * side * swDist;
      const pz = seg.z1 + dirZ * d + rightZ * side * swDist;
      if (!isPropClear(px, pz, 0.9, 1.3)) continue;

      const { sx, sz } = getSectorCoords(px, pz);
      const sb = sectorVeg[sx][sz];
      if ((sIdx + Math.floor(d)) % 3 === 0) {
        const tarpPalette = [0x0f766e, 0xc2410c, 0x1d4ed8, 0x15803d, 0xb45309];
        sb.tongStalls.push({
          x: px,
          z: pz,
          yaw: side > 0 ? yaw - Math.PI / 2 : yaw + Math.PI / 2,
          colorHex: tarpPalette[(sIdx + Math.floor(d)) % tarpPalette.length],
        });
      } else {
        sb.benches.push({
          x: px,
          z: pz,
          yaw: side > 0 ? yaw - Math.PI / 2 : yaw + Math.PI / 2,
        });
      }
      if (d < len * 0.5) {
        const binX = seg.x1 + dirX * (d + 8) - rightX * side * swDist;
        const binZ = seg.z1 + dirZ * (d + 8) - rightZ * side * swDist;
        if (isPropClear(binX, binZ, 0.8, 1.0)) {
          const bSec = getSectorCoords(binX, binZ);
          sectorVeg[bSec.sx][bSec.sz].wasteBins.push({ x: binX, z: binZ });
        }
      }
    }
  });

  for (let bz = -28; bz <= 12; bz += 13) {
    if (isPropClear(61, bz, 1.2, 1.0)) {
      const { sx, sz } = getSectorCoords(61, bz);
      sectorVeg[sx][sz].benches.push({ x: 61, z: bz, yaw: Math.PI / 2 });
    }
  }

  const colorTmp = new THREE.Color();
  const patchGeo = new THREE.CircleGeometry(1, 10);
  patchGeo.rotateX(-Math.PI / 2);
  const patchMat = new THREE.MeshStandardMaterial({
    color: 0x4b6b38,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const bTrunkGeo = new THREE.CylinderGeometry(0.26, 0.48, 4.8, 8);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4033,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.94,
  });
  const bCrownGeo = createBroadleafCanopyGeometry();
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  const pTrunkGeo = new THREE.CylinderGeometry(0.15, 0.3, 8.0, 7);
  const pFrondGeo = createPalmCrownGeometry();
  const bushGeo = new THREE.IcosahedronGeometry(1.0, 1);

  const stallCounterGeo = new THREE.BoxGeometry(2.1, 0.96, 1.05);
  const stallTarpGeo = new THREE.BoxGeometry(2.5, 0.12, 1.85);
  const stallPostGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.55, 6);
  const tarpMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });

  const benchSeatGeo = new THREE.BoxGeometry(1.75, 0.1, 0.55);
  const benchBackGeo = new THREE.BoxGeometry(1.75, 0.44, 0.08);
  const benchLegGeo = new THREE.BoxGeometry(1.5, 0.52, 0.48);
  const binMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.45, metalness: 0.15 });
  const binGeo = new THREE.CylinderGeometry(0.24, 0.2, 0.82, 10);

  const crateGeo = new THREE.BoxGeometry(0.66, 0.46, 0.52);
  const basketGeo = new THREE.CylinderGeometry(0.38, 0.24, 0.34, 10);
  const umbrellaPoleGeo = new THREE.CylinderGeometry(0.04, 0.05, 2.35, 6);
  const umbrellaCanopyGeo = new THREE.ConeGeometry(1.25, 0.52, 8);
  const basketMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

  COMMERCIAL_MARKET_PROPS.forEach((mp) => {
    if (isWaterAt(mp.x, mp.z) || getNearestNonBridgeRoadEdgeDist(mp.x, mp.z) < 0.2) return;
    const { sx, sz } = getSectorCoords(mp.x, mp.z);
    const sb = sectorVeg[sx][sz];
    if (mp.kind === 'crate') sb.marketCrates.push({ x: mp.x, z: mp.z, yaw: mp.yaw });
    else if (mp.kind === 'basket') sb.marketBaskets.push({ x: mp.x, z: mp.z, yaw: mp.yaw, colorHex: mp.colorHex });
    else if (mp.kind === 'tea_bench') sb.benches.push({ x: mp.x, z: mp.z, yaw: mp.yaw });
    else if (mp.kind === 'umbrella') sb.marketUmbrellas.push({ x: mp.x, z: mp.z, yaw: mp.yaw, colorHex: mp.colorHex });
  });

  const instancedShadowCasters: THREE.InstancedMesh[] = [];

  for (let sx = 0; sx < GRID_DIM; sx++) {
    for (let sz = 0; sz < GRID_DIM; sz++) {
      const sb = sectorVeg[sx][sz];
      const secGroup = sectors[sx][sz];

      if (sb.soilPatches.length > 0) {
        const patchInst = new THREE.InstancedMesh(patchGeo, patchMat, sb.soilPatches.length);
        patchInst.receiveShadow = true;
        sb.soilPatches.forEach((sp, idx) => {
          const gy = getGroundHeightAt(sp.x, sp.z);
          dummy.position.set(sp.x, gy + 0.015, sp.z);
          dummy.scale.set(sp.scale, 1, sp.scale * 0.8);
          dummy.rotation.set(0, idx * 0.8, 0);
          dummy.updateMatrix();
          patchInst.setMatrixAt(idx, dummy.matrix);
          colorTmp.setHSL(0.24 + (idx % 6) * 0.015, 0.36, 0.28 + (idx % 4) * 0.03);
          patchInst.setColorAt(idx, colorTmp);
        });
        patchInst.instanceMatrix.needsUpdate = true;
        if (patchInst.instanceColor) patchInst.instanceColor.needsUpdate = true;
        patchInst.computeBoundingSphere();
        secGroup.add(patchInst);
      }

      if (sb.broadleaf.length > 0) {
        const bTrunkInst = new THREE.InstancedMesh(bTrunkGeo, trunkMat, sb.broadleaf.length);
        const bCrownInst = new THREE.InstancedMesh(bCrownGeo, crownMat, sb.broadleaf.length);
        bTrunkInst.castShadow = false;
        bCrownInst.castShadow = true;
        bCrownInst.receiveShadow = true;
        instancedShadowCasters.push(bCrownInst);

        sb.broadleaf.forEach((tp, idx) => {
          const gy = getGroundHeightAt(tp.x, tp.z);
          dummy.position.set(tp.x, gy + 1.8 * tp.scale, tp.z);
          dummy.scale.set(tp.scale, tp.scale, tp.scale);
          dummy.rotation.set(0, idx * 1.1, 0);
          dummy.updateMatrix();
          bTrunkInst.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(tp.x, gy + 4.8 * tp.scale, tp.z);
          dummy.scale.set(tp.scale * 1.08, tp.scale * 0.95, tp.scale * 1.08);
          dummy.updateMatrix();
          bCrownInst.setMatrixAt(idx, dummy.matrix);

          colorTmp.setHSL(0.29 + ((idx * 17) % 10) * 0.006, 0.46, 0.25 + ((idx * 7) % 5) * 0.024);
          bCrownInst.setColorAt(idx, colorTmp);
        });
        bTrunkInst.instanceMatrix.needsUpdate = true;
        bCrownInst.instanceMatrix.needsUpdate = true;
        if (bCrownInst.instanceColor) bCrownInst.instanceColor.needsUpdate = true;
        bTrunkInst.computeBoundingSphere();
        bCrownInst.computeBoundingSphere();
        secGroup.add(bTrunkInst, bCrownInst);
      }

      if (sb.palms.length > 0) {
        const pTrunkInst = new THREE.InstancedMesh(pTrunkGeo, trunkMat, sb.palms.length);
        const pFrondInst = new THREE.InstancedMesh(pFrondGeo, crownMat, sb.palms.length);
        pTrunkInst.castShadow = false;
        pFrondInst.castShadow = true;
        pFrondInst.receiveShadow = true;
        instancedShadowCasters.push(pFrondInst);

        sb.palms.forEach((tp, idx) => {
          const gy = getGroundHeightAt(tp.x, tp.z);
          const leanX = Math.sin(idx * 1.7) * 0.07;
          dummy.position.set(tp.x, gy + 3.4 * tp.scale, tp.z);
          dummy.scale.set(tp.scale, tp.scale, tp.scale);
          dummy.rotation.set(leanX, idx * 0.7, 0);
          dummy.updateMatrix();
          pTrunkInst.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(tp.x, gy + 7.25 * tp.scale, tp.z + Math.sin(leanX) * 3.7 * tp.scale);
          dummy.scale.set(tp.scale * 1.05, tp.scale, tp.scale * 1.05);
          dummy.rotation.set(0, idx * 0.9, 0);
          dummy.updateMatrix();
          pFrondInst.setMatrixAt(idx, dummy.matrix);

          colorTmp.setHSL(0.27 + (idx % 5) * 0.008, 0.48, 0.28 + (idx % 4) * 0.022);
          pFrondInst.setColorAt(idx, colorTmp);
        });
        pTrunkInst.instanceMatrix.needsUpdate = true;
        pFrondInst.instanceMatrix.needsUpdate = true;
        if (pFrondInst.instanceColor) pFrondInst.instanceColor.needsUpdate = true;
        pTrunkInst.computeBoundingSphere();
        pFrondInst.computeBoundingSphere();
        secGroup.add(pTrunkInst, pFrondInst);
      }

      if (sb.bushes.length > 0) {
        const bushInst = new THREE.InstancedMesh(bushGeo, crownMat, sb.bushes.length);
        bushInst.receiveShadow = true;
        bushInst.castShadow = false;
        sb.bushes.forEach((bp, idx) => {
          const gy = getGroundHeightAt(bp.x, bp.z);
          dummy.position.set(bp.x, gy + 0.4 * bp.scale, bp.z);
          dummy.scale.set(bp.scale * 1.25, bp.scale * 0.78, bp.scale * 1.25);
          dummy.rotation.set(0, idx * 1.4, 0);
          dummy.updateMatrix();
          bushInst.setMatrixAt(idx, dummy.matrix);
          colorTmp.setHSL(0.3, 0.44, 0.24 + (idx % 4) * 0.025);
          bushInst.setColorAt(idx, colorTmp);
        });
        bushInst.instanceMatrix.needsUpdate = true;
        if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
        bushInst.computeBoundingSphere();
        secGroup.add(bushInst);
      }

      if (sb.tongStalls.length > 0) {
        const counterInst = new THREE.InstancedMesh(stallCounterGeo, mats.wood, sb.tongStalls.length);
        const tarpInst = new THREE.InstancedMesh(stallTarpGeo, tarpMat, sb.tongStalls.length);
        const postInst = new THREE.InstancedMesh(stallPostGeo, mats.wood, sb.tongStalls.length * 2);
        counterInst.castShadow = false;
        tarpInst.castShadow = true;
        instancedShadowCasters.push(tarpInst);

        sb.tongStalls.forEach((st, idx) => {
          const gy = getGroundHeightAt(st.x, st.z);
          dummy.position.set(st.x, gy + 0.44, st.z);
          dummy.rotation.set(0, st.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          counterInst.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(st.x, gy + 2.35, st.z);
          dummy.rotation.set(0.18, st.yaw, 0);
          dummy.updateMatrix();
          tarpInst.setMatrixAt(idx, dummy.matrix);
          colorTmp.setHex(st.colorHex);
          tarpInst.setColorAt(idx, colorTmp);

          const cosY = Math.cos(st.yaw);
          const sinY = Math.sin(st.yaw);
          for (let p = 0; p < 2; p++) {
            const pxOff = p === 0 ? -1.05 : 1.05;
            dummy.position.set(st.x + pxOff * cosY, gy + 1.12, st.z - pxOff * sinY);
            dummy.rotation.set(0, st.yaw, 0);
            dummy.updateMatrix();
            postInst.setMatrixAt(idx * 2 + p, dummy.matrix);
          }
        });
        counterInst.instanceMatrix.needsUpdate = true;
        tarpInst.instanceMatrix.needsUpdate = true;
        postInst.instanceMatrix.needsUpdate = true;
        if (tarpInst.instanceColor) tarpInst.instanceColor.needsUpdate = true;
        counterInst.computeBoundingSphere();
        tarpInst.computeBoundingSphere();
        postInst.computeBoundingSphere();
        secGroup.add(counterInst, tarpInst, postInst);
      }

      if (sb.benches.length > 0) {
        const seatInst = new THREE.InstancedMesh(benchSeatGeo, mats.wood, sb.benches.length);
        const backInst = new THREE.InstancedMesh(benchBackGeo, mats.wood, sb.benches.length);
        const legInst = new THREE.InstancedMesh(benchLegGeo, mats.steelDark, sb.benches.length);
        seatInst.castShadow = false;

        sb.benches.forEach((bn, idx) => {
          const gy = getGroundHeightAt(bn.x, bn.z);
          dummy.position.set(bn.x, gy + 0.48, bn.z);
          dummy.rotation.set(0, bn.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          seatInst.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(bn.x, gy + 0.2, bn.z);
          dummy.updateMatrix();
          legInst.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(bn.x - Math.sin(bn.yaw) * 0.24, gy + 0.72, bn.z - Math.cos(bn.yaw) * 0.24);
          dummy.updateMatrix();
          backInst.setMatrixAt(idx, dummy.matrix);
        });
        seatInst.instanceMatrix.needsUpdate = true;
        backInst.instanceMatrix.needsUpdate = true;
        legInst.instanceMatrix.needsUpdate = true;
        seatInst.computeBoundingSphere();
        backInst.computeBoundingSphere();
        legInst.computeBoundingSphere();
        secGroup.add(seatInst, backInst, legInst);
      }

      if (sb.wasteBins.length > 0) {
        const binInst = new THREE.InstancedMesh(binGeo, binMat, sb.wasteBins.length);
        sb.wasteBins.forEach((wb, idx) => {
          const gy = getGroundHeightAt(wb.x, wb.z);
          dummy.position.set(wb.x, gy + 0.37, wb.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          binInst.setMatrixAt(idx, dummy.matrix);
        });
        binInst.instanceMatrix.needsUpdate = true;
        binInst.computeBoundingSphere();
        secGroup.add(binInst);
      }

      if (sb.marketCrates.length > 0) {
        const crateInst = new THREE.InstancedMesh(crateGeo, mats.wood, sb.marketCrates.length);
        sb.marketCrates.forEach((mc, idx) => {
          const gy = getGroundHeightAt(mc.x, mc.z);
          dummy.position.set(mc.x, gy + 0.23, mc.z);
          dummy.rotation.set(0, mc.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          crateInst.setMatrixAt(idx, dummy.matrix);
        });
        crateInst.instanceMatrix.needsUpdate = true;
        crateInst.computeBoundingSphere();
        secGroup.add(crateInst);
      }

      if (sb.marketBaskets.length > 0) {
        const basketInst = new THREE.InstancedMesh(basketGeo, basketMat, sb.marketBaskets.length);
        sb.marketBaskets.forEach((mb, idx) => {
          const gy = getGroundHeightAt(mb.x, mb.z);
          dummy.position.set(mb.x, gy + 0.17, mb.z);
          dummy.rotation.set(0, mb.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          basketInst.setMatrixAt(idx, dummy.matrix);
          colorTmp.setHex(mb.colorHex);
          basketInst.setColorAt(idx, colorTmp);
        });
        basketInst.instanceMatrix.needsUpdate = true;
        if (basketInst.instanceColor) basketInst.instanceColor.needsUpdate = true;
        basketInst.computeBoundingSphere();
        secGroup.add(basketInst);
      }

      if (sb.marketUmbrellas.length > 0) {
        const uPoleMInst = new THREE.InstancedMesh(umbrellaPoleGeo, mats.steelDark, sb.marketUmbrellas.length);
        const uCanopyInst = new THREE.InstancedMesh(umbrellaCanopyGeo, tarpMat, sb.marketUmbrellas.length);
        sb.marketUmbrellas.forEach((mu, idx) => {
          const gy = getGroundHeightAt(mu.x, mu.z);
          dummy.position.set(mu.x, gy + 1.18, mu.z);
          dummy.rotation.set(0, mu.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          uPoleMInst.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(mu.x, gy + 2.38, mu.z);
          dummy.updateMatrix();
          uCanopyInst.setMatrixAt(idx, dummy.matrix);
          colorTmp.setHex(mu.colorHex);
          uCanopyInst.setColorAt(idx, colorTmp);
        });
        uPoleMInst.instanceMatrix.needsUpdate = true;
        uCanopyInst.instanceMatrix.needsUpdate = true;
        if (uCanopyInst.instanceColor) uCanopyInst.instanceColor.needsUpdate = true;
        uPoleMInst.computeBoundingSphere();
        uCanopyInst.computeBoundingSphere();
        secGroup.add(uPoleMInst, uCanopyInst);
      }
    }
  }

  // District Bus Shelters (grounded flush to terrain)
  const shelterSpots: [number, number, number][] = [
    [-335, 965, Math.PI / 2],
    [-26, -345, Math.PI / 2],
    [282, 428, Math.PI],
    [-86, -772, -Math.PI / 2],
  ];
  shelterSpots.forEach(([sx, sz, sRot]) => {
    if (!isPropClear(sx, sz, 0.7, 0.5)) return;
    const gy = getGroundHeightAt(sx, sz);
    const sh = new THREE.Group();
    sh.position.set(sx, gy, sz);
    sh.rotation.y = sRot;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.36, 2.2), mats.concrete);
    pad.position.set(0, -0.02, -0.2);
    pad.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 1.9), mats.tinRoof);
    roof.position.y = 2.65;
    roof.rotation.x = 0.12;
    roof.castShadow = true;
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.75, 0.08), mats.glass);
    backGlass.position.set(0, 1.35, -0.78);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.52), mats.wood);
    bench.position.set(0, 0.52, -0.36);
    [-1.95, 1.95].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.8, 8), mats.steelDark);
      post.position.set(px, 1.2, -0.78);
      sh.add(post);
    });
    sh.add(pad, roof, backGlass, bench);
    const sec = getSectorCoords(sx, sz);
    sectors[sec.sx][sec.sz].add(sh);
  });

  // 9. Grounded Streetlamps, Traffic Signs & Traffic Signals
  const lampBulbs: THREE.Mesh[] = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });
  const lampCoords: [number, number, number][] = [
    [-124, -965, Math.PI / 2],
    [-86, -785, -Math.PI / 2],
    [-26, -590, Math.PI / 2],
    [-10, -370, -Math.PI / 2],
    [-26, -195, Math.PI / 2],
    [-10, -35, -Math.PI / 2],
    [-26, 210, Math.PI / 2],
    [35, 445, -Math.PI / 2],
    [28, 685, Math.PI / 2],
    [-335, 975, Math.PI / 2],
    [-280, 320, 0],
    [95, 232, 0],
    [285, 405, 0],
    [165, -330, Math.PI],
    [-245, -210, 0],
    [-802, -1060, Math.PI / 2],
  ];

  lampCoords.forEach(([lx, lz, rot]) => {
    const gy = getGroundHeightAt(lx, lz);
    const { sx, sz } = getSectorCoords(lx, lz);
    const lg = new THREE.Group();
    lg.position.set(lx, gy, lz);
    lg.rotation.y = rot;

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 6.7, 8), poleMat);
    mast.position.y = 3.05;
    mast.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.85), poleMat);
    arm.position.set(0, 6.3, 0.85);
    arm.rotation.x = -0.14;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.72), mats.steelDark);
    head.position.set(0, 6.36, 1.65);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.56), mats.lampBulbDay);
    bulb.position.set(0, 6.26, 1.65);
    lg.add(mast, arm, head, bulb);
    lampBulbs.push(bulb);
    sectors[sx][sz].add(lg);
  });

  // 8b. Bot-tola Chottor Junction Plaza
  const bottolaSec = getSectorCoords(BOTTOLA_CHOTTOR.x, BOTTOLA_CHOTTOR.z);
  sectors[bottolaSec.sx][bottolaSec.sz].add(
    createBottolaChottorMesh(mats, lampBulbs)
  );

  // 8c. Brindaban Government College Campus
  const campusSec = getSectorCoords(-230, 410);
  const mainGateBuild = createBrindabanMainGate(mats, lampBulbs);
  const campusWallsBuild = createBrindabanCampusBoundaryWalls(mats);
  const campusEnvGroup = createBrindabanCampusEnvironment(
    mats,
    textures,
    lampBulbs,
    instancedShadowCasters
  );
  const campusBanyanBuild = createCampusBanyanTreeMesh(mats, textures);
  sectors[campusSec.sx][campusSec.sz].add(
    mainGateBuild.group,
    campusWallsBuild.group,
    campusEnvGroup,
    campusBanyanBuild.group
  );
  const registerCampusCollider = (col: BuildingCollider) => {
    buildingColliders.push(col);
    const minS = getSectorCoords(col.x - col.halfW - 4, col.z - col.halfD - 4);
    const maxS = getSectorCoords(col.x + col.halfW + 4, col.z + col.halfD + 4);
    for (let cx = minS.sx; cx <= maxS.sx; cx++) {
      for (let cz = minS.sz; cz <= maxS.sz; cz++) {
        sectorColliders[cx][cz].push(col);
      }
    }
  };
  mainGateBuild.colliders.forEach(registerCampusCollider);
  campusWallsBuild.colliders.forEach(registerCampusCollider);
  registerCampusCollider(campusBanyanBuild.collider);

  // Roadside Traffic Signs
  const signCoords: [number, number, number][] = [
    [-238, -225, 0xdc2626],
    [-802, -1082, 0xf59e0b],
    [-276, 318, 0x0284c7],
    [-260, -22, 0x059669],
    [280, 408, 0xdc2626],
    [-10.5, -52, 0x059669],
  ];
  signCoords.forEach(([tx, tz, col]) => {
    const gy = getGroundHeightAt(tx, tz);
    const { sx, sz } = getSectorCoords(tx, tz);
    const sg = new THREE.Group();
    sg.position.set(tx, gy, tz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 6), mats.chrome);
    post.position.y = 1.4;
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })
    );
    plate.rotation.x = Math.PI / 2;
    plate.position.y = 3.0;
    sg.add(post, plate);
    sectors[sx][sz].add(sg);
  });

  // Traffic Signals at Major Pourashava Intersections
  const trafficSignals: TrafficSignalActor[] = [];
  const signalCoords: [number, number][] = [
    [-86, -782],
    [-10, -362],
    [-10, -28],
    [-26, 218],
    [-335, 972],
  ];
  signalCoords.forEach(([tx, tz]) => {
    const gy = getGroundHeightAt(tx, tz);
    const { sx, sz } = getSectorCoords(tx, tz);
    const sg = new THREE.Group();
    sg.position.set(tx, gy, tz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 4.9, 8), poleMat);
    post.position.y = 2.15;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 1.25, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
    );
    box.position.y = 4.2;

    const redBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.8 })
    );
    redBulb.position.set(0, 4.55, 0.22);

    const amberBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, emissive: 0x000000 })
    );
    amberBulb.position.set(0, 4.2, 0.22);

    const greenBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x064e3b, emissive: 0x000000 })
    );
    greenBulb.position.set(0, 3.85, 0.22);

    sg.add(post, box, redBulb, amberBulb, greenBulb);
    sectors[sx][sz].add(sg);
    trafficSignals.push({ group: sg, redBulb, amberBulb, greenBulb, x: tx, z: tz });
  });

  // 10. Mission Target & Custom GPS Waypoint Light Beams
  const missionBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 2.2, 40, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  missionBeam.position.set(0, 20, 0);
  scene.add(missionBeam);

  const waypointBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 1.8, 36, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  waypointBeam.visible = false;
  scene.add(waypointBeam);

  const debugGroup = buildQaDebugGroup();
  scene.add(debugGroup);

  return {
    sectors,
    sectorColliders,
    roadLayers,
    debugGroup,
    lampBulbs,
    trafficSignals,
    buildingColliders,
    instancedShadowCasters,
    missionBeam,
    waypointBeam,
    boats,
    riverMesh,
    waterMeshes,
  };
}

export function buildImportedGisOverlay(
  parsed: ParsedGisImport,
  mats: MaterialLibrary,
  textures: ProceduralTextures
): { group: THREE.Group; colliders: BuildingCollider[] } {
  const group = new THREE.Group();
  group.name = 'imported-gis-overlay';
  const colliders: BuildingCollider[] = [];

  const roadGeos: THREE.BufferGeometry[] = [];
  parsed.roads.forEach((r) => {
    for (let i = 0; i < r.points.length - 1; i++) {
      const [x1, z1] = r.points[i];
      const [x2, z2] = r.points[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.4) continue;
      const g = new THREE.PlaneGeometry(r.width, len);
      g.rotateX(-Math.PI / 2);
      g.rotateY(Math.atan2(x2 - x1, z2 - z1));
      g.translate((x1 + x2) * 0.5, 0.16, (z1 + z2) * 0.5);
      roadGeos.push(g);
    }
  });
  const mergedRoads = mergeSafe(roadGeos);
  if (mergedRoads) {
    const rm = new THREE.Mesh(mergedRoads, mats.asphaltSecondary);
    rm.receiveShadow = true;
    group.add(rm);
  }

  const waterGeos: THREE.BufferGeometry[] = [];
  parsed.waterways.forEach((w) => {
    if (w.isPolygon && w.points.length >= 3) {
      const shape = new THREE.Shape();
      w.points.forEach(([px, pz], idx) => {
        if (idx === 0) shape.moveTo(px, -pz);
        else shape.lineTo(px, -pz);
      });
      shape.closePath();
      const sg = new THREE.ShapeGeometry(shape, 4);
      sg.rotateX(-Math.PI / 2);
      sg.translate(0, 0.06, 0);
      waterGeos.push(sg.index ? sg.toNonIndexed() : sg);
    } else if (w.points.length >= 2) {
      const rg = buildPolylineRibbonGeometry(w.points, Math.max(1.5, w.width * 0.5), 0.05);
      waterGeos.push(rg.index ? rg.toNonIndexed() : rg);
    }
  });
  const mergedWater = mergeSafe(waterGeos);
  if (mergedWater) {
    const wm = new THREE.Mesh(mergedWater, mats.water);
    wm.receiveShadow = true;
    group.add(wm);
  }

  parsed.buildings.forEach((b) => {
    const lod = createBuildingMesh(b, mats, textures);
    group.add(lod);
    colliders.push({
      x: b.x,
      z: b.z,
      halfW: b.width * 0.5 + 0.5,
      halfD: b.depth * 0.5 + 0.5,
      rotY: b.rotationY,
      maxY: b.floors * 3.5 + 2.0,
      def: b,
    });
  });

  return { group, colliders };
}
