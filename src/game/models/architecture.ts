import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BRIDGE_ROAD_SURFACE_OFFSET,
  OLD_BRIDGE_ROAD_SURFACE_OFFSET,
  getGroundHeightAt,
} from '../mapData';
import { MaterialLibrary } from '../materials';
import { ProceduralTextures } from '../textures';
import { BuildingDef } from '../types';
import { createCampusBuildingMesh } from './brindabanCampus';
import {
  createCommercialBuildingMesh,
  disposeCommercialCaches,
} from './commercialArchitecture';

const signboardCache = new Map<string, THREE.CanvasTexture>();
const facadeMatCache = new Map<string, THREE.MeshStandardMaterial>();
const accentMatCache = new Map<string, THREE.MeshStandardMaterial>();

function getAccentMaterial(hex: string): THREE.MeshStandardMaterial {
  let m = accentMatCache.get(hex);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.52, metalness: 0.28 });
    accentMatCache.set(hex, m);
  }
  return m;
}

export function disposeArchitectureCaches(): void {
  signboardCache.forEach((tex) => tex.dispose());
  signboardCache.clear();
  facadeMatCache.forEach((mat) => {
    mat.map?.dispose();
    mat.dispose();
  });
  facadeMatCache.clear();
  accentMatCache.forEach((mat) => mat.dispose());
  accentMatCache.clear();
  disposeCommercialCaches();
}

function getSignboardTexture(text: string, bgColor: string): THREE.CanvasTexture {
  const key = `${text}|${bgColor}`;
  const cached = signboardCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 68, 512, 28);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 88);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Space Grotesk", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 46, 474);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  signboardCache.set(key, tex);
  return tex;
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// === Geometry Merging Helpers for Android Draw-Call Optimization ===
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();

function pushGeo(
  bucket: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1
): void {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  _euler.set(rx, ry, rz);
  _quat.setFromEuler(_euler);
  _pos.set(x, y, z);
  _scl.set(sx, sy, sz);
  _mat4.compose(_pos, _quat, _scl);
  g.applyMatrix4(_mat4);
  bucket.push(g);
}

function pushBox(
  bucket: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): void {
  const g = new THREE.BoxGeometry(w, h, d);
  pushGeo(bucket, g, x, y, z, rx, ry, rz);
  g.dispose();
}

function pushCyl(
  bucket: THREE.BufferGeometry[],
  rt: number,
  rb: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): void {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  pushGeo(bucket, g, x, y, z, rx, ry, rz);
  g.dispose();
}

function flushBucket(
  bucket: THREE.BufferGeometry[],
  mat: THREE.Material,
  parent: THREE.Object3D,
  castShadow = true,
  receiveShadow = true
): void {
  if (bucket.length === 0) return;
  const merged = mergeGeometries(bucket, false);
  bucket.forEach((g) => g.dispose());
  if (!merged) return;
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
}

interface ArchBuckets {
  concrete: THREE.BufferGeometry[];
  frame: THREE.BufferGeometry[];
  glass: THREE.BufferGeometry[];
  steel: THREE.BufferGeometry[];
  wood: THREE.BufferGeometry[];
  tin: THREE.BufferGeometry[];
  accent: THREE.BufferGeometry[];
  tank: THREE.BufferGeometry[];
}

function makeBuckets(): ArchBuckets {
  return {
    concrete: [],
    frame: [],
    glass: [],
    steel: [],
    wood: [],
    tin: [],
    accent: [],
    tank: [],
  };
}

function addWindowAssembly(
  buckets: ArchBuckets,
  cx: number,
  cy: number,
  cz: number,
  rotY: number,
  w = 1.55,
  h = 1.45,
  withGrille = true
): void {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const out = (dx: number, dy: number, dz: number): [number, number, number] => [
    cx + dx * cos + dz * sin,
    cy + dy,
    cz - dx * sin + dz * cos,
  ];

  // Recessed dark glass pane
  const [gx, gy, gz] = out(0, 0, 0.05);
  pushBox(buckets.glass, w - 0.18, h - 0.18, 0.05, gx, gy, gz, 0, rotY, 0);

  // Outer perimeter frame bars (top, bottom, left, right, center mullion)
  const [ftx, fty, ftz] = out(0, h * 0.5 - 0.04, 0.09);
  pushBox(buckets.frame, w, 0.09, 0.1, ftx, fty, ftz, 0, rotY, 0);
  const [fbx, fby, fbz] = out(0, -h * 0.5 + 0.04, 0.09);
  pushBox(buckets.frame, w, 0.09, 0.1, fbx, fby, fbz, 0, rotY, 0);
  const [flx, fly, flz] = out(-w * 0.5 + 0.045, 0, 0.09);
  pushBox(buckets.frame, 0.09, h, 0.1, flx, fly, flz, 0, rotY, 0);
  const [frx, fry, frz] = out(w * 0.5 - 0.045, 0, 0.09);
  pushBox(buckets.frame, 0.09, h, 0.1, frx, fry, frz, 0, rotY, 0);
  const [fmx, fmy, fmz] = out(0, 0, 0.085);
  pushBox(buckets.frame, 0.06, h - 0.12, 0.08, fmx, fmy, fmz, 0, rotY, 0);

  // Concrete protruding Chajja rain hood & window sill
  const [hx, hy, hz] = out(0, h * 0.5 + 0.08, 0.24);
  pushBox(buckets.concrete, w + 0.34, 0.11, 0.42, hx, hy, hz, 0.12, rotY, 0);
  const [sx, sy, sz] = out(0, -h * 0.5 - 0.05, 0.16);
  pushBox(buckets.concrete, w + 0.22, 0.1, 0.26, sx, sy, sz, 0, rotY, 0);

  // Security iron grille bars
  if (withGrille) {
    for (const gxOff of [-w * 0.25, w * 0.25]) {
      const [bx, by, bz] = out(gxOff, 0, 0.11);
      pushBox(buckets.steel, 0.035, h - 0.16, 0.035, bx, by, bz, 0, rotY, 0);
    }
    const [bxH, byH, bzH] = out(0, 0, 0.11);
    pushBox(buckets.steel, w - 0.16, 0.035, 0.035, bxH, byH, bzH, 0, rotY, 0);
  }
}

function addEntranceDoor(
  buckets: ArchBuckets,
  x: number,
  baseGroundY: number,
  z: number,
  w = 1.9,
  h = 2.35
): void {
  // Entry stone/concrete steps
  pushBox(buckets.concrete, w + 0.9, 0.24, 1.15, x, baseGroundY - 0.33, z + 0.55);
  pushBox(buckets.concrete, w + 0.55, 0.24, 0.72, x, baseGroundY - 0.1, z + 0.34);

  // Door architrave frame
  pushBox(buckets.frame, w + 0.22, h + 0.12, 0.18, x, baseGroundY + h * 0.5, z + 0.05);
  // Twin wooden leaf panels
  pushBox(buckets.wood, w * 0.46, h - 0.16, 0.12, x - w * 0.24, baseGroundY + h * 0.5 - 0.04, z + 0.11);
  pushBox(buckets.wood, w * 0.46, h - 0.16, 0.12, x + w * 0.24, baseGroundY + h * 0.5 - 0.04, z + 0.11);
  // Brass handles
  pushBox(buckets.steel, 0.06, 0.28, 0.08, x - 0.08, baseGroundY + 1.05, z + 0.18);
  pushBox(buckets.steel, 0.06, 0.28, 0.08, x + 0.08, baseGroundY + 1.05, z + 0.18);
  // Overdoor concrete canopy
  pushBox(buckets.concrete, w + 0.7, 0.16, 0.85, x, baseGroundY + h + 0.16, z + 0.42, 0.1, 0, 0);
}

function addGableTinRoofToBuckets(
  buckets: ArchBuckets,
  width: number,
  depth: number,
  yBase: number,
  accentOnly = false
): void {
  const pitchAngle = 0.34;
  const halfD = depth / 2 + 0.7;
  const slopeLen = halfD / Math.cos(pitchAngle);
  const rise = Math.tan(pitchAngle) * halfD;

  // Front & back corrugated tin slopes
  pushBox(buckets.tin, width + 1.25, 0.14, slopeLen, 0, yBase + rise / 2, halfD / 2, pitchAngle, 0, 0);
  pushBox(buckets.tin, width + 1.25, 0.14, slopeLen, 0, yBase + rise / 2, -halfD / 2, -pitchAngle, 0, 0);

  // Painted ridge crest cap & overhanging timber fascia
  pushBox(buckets.accent, width + 1.35, 0.2, 0.38, 0, yBase + rise + 0.05, 0);
  pushBox(buckets.wood, width + 1.15, 0.16, 0.14, 0, yBase - 0.04, halfD - 0.08);
  pushBox(buckets.wood, width + 1.15, 0.16, 0.14, 0, yBase - 0.04, -halfD + 0.08);

  if (!accentOnly) {
    const shape = new THREE.Shape();
    shape.moveTo(-depth / 2, 0);
    shape.lineTo(depth / 2, 0);
    shape.lineTo(0, rise);
    shape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(shape, { depth: width - 0.12, bevelEnabled: false });
    gableGeo.rotateY(Math.PI / 2);
    pushGeo(buckets.concrete, gableGeo, -(width - 0.12) / 2, yBase, 0);
    gableGeo.dispose();

    // Ventilated triangular louvers on left/right gable ends
    pushBox(buckets.wood, 0.12, 0.55, 1.35, -width * 0.5 - 0.02, yBase + rise * 0.42, 0);
    pushBox(buckets.wood, 0.12, 0.55, 1.35, width * 0.5 + 0.02, yBase + rise * 0.42, 0);
  }
}

function addCompoundPerimeterWall(
  buckets: ArchBuckets,
  width: number,
  depth: number
): void {
  const wallH = 1.65;
  const padW = width + 7.5;
  const padD = depth + 7.5;
  const halfW = padW * 0.5;
  const halfD = padD * 0.5;

  // Back + side walls + coping caps
  pushBox(buckets.concrete, padW, wallH, 0.35, 0, wallH * 0.5, -halfD);
  pushBox(buckets.concrete, 0.35, wallH, padD, -halfW, wallH * 0.5, 0);
  pushBox(buckets.concrete, 0.35, wallH, padD, halfW, wallH * 0.5, 0);

  // Front wall split around a 7.6m wide open entrance gate on +Z
  const frontSegW = Math.max(2, (padW - 7.6) * 0.5);
  pushBox(buckets.concrete, frontSegW, wallH, 0.35, -halfW + frontSegW * 0.5, wallH * 0.5, halfD);
  pushBox(buckets.concrete, frontSegW, wallH, 0.35, halfW - frontSegW * 0.5, wallH * 0.5, halfD);

  // Gate pillars + iron side fence bars
  pushBox(buckets.accent, 0.8, wallH + 0.95, 0.8, -3.9, (wallH + 0.95) * 0.5, halfD);
  pushBox(buckets.accent, 0.8, wallH + 0.95, 0.8, 3.9, (wallH + 0.95) * 0.5, halfD);
  pushBox(buckets.concrete, 1.05, 0.2, 1.05, -3.9, wallH + 1.02, halfD);
  pushBox(buckets.concrete, 1.05, 0.2, 1.05, 3.9, wallH + 1.02, halfD);
}

function getWallMaterial(
  b: BuildingDef,
  textures: ProceduralTextures,
  mats: MaterialLibrary
): THREE.MeshStandardMaterial {
  const h = hashId(b.id);
  const variant = b.facadeVariant;
  const repX = Math.max(1, Math.round(b.width / 10));
  const repY = Math.max(1, Math.round(b.floors / 2));

  if (variant === 'terracotta' || variant === 'colonial_brick') {
    const tint = variant === 'colonial_brick' ? '#eab49f' : '#ffffff';
    const matKey = `${variant}|${b.color}|${repX}|${repY}`;
    let wallMat = facadeMatCache.get(matKey);
    if (!wallMat) {
      const tex = textures.terracottaFacade.clone();
      tex.needsUpdate = true;
      tex.repeat.set(repX, repY);
      wallMat = new THREE.MeshStandardMaterial({
        color: tint,
        map: tex,
        normalMap: textures.brickNormal,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughness: 0.85,
        metalness: 0.03,
      });
      facadeMatCache.set(matKey, wallMat);
    }
    return wallMat;
  }

  const isModernPlaza =
    variant === 'modern_glass' ||
    (!variant &&
      b.category === 'commercial' &&
      b.floors >= 4 &&
      b.width >= 22 &&
      (h % 3 === 0 || b.id.includes('plaza') || b.id.includes('diag')));

  const isTerracotta =
    !variant &&
    !isModernPlaza &&
    (b.category === 'school' ||
      (b.category === 'small_house' && h % 3 === 0) ||
      (b.category === 'apartment' && h % 4 === 1));

  if (isTerracotta && b.category !== 'school') {
    const matKey = `terra|${repX}|${repY}`;
    let wallMat = facadeMatCache.get(matKey);
    if (!wallMat) {
      const tex = textures.terracottaFacade.clone();
      tex.needsUpdate = true;
      tex.repeat.set(repX, repY);
      wallMat = new THREE.MeshStandardMaterial({
        map: tex,
        normalMap: textures.brickNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.86,
        metalness: 0.03,
      });
      facadeMatCache.set(matKey, wallMat);
    }
    return wallMat;
  }

  const useCommercial =
    variant !== 'auditorium' &&
    variant !== 'tin_verandah' &&
    (b.category === 'shop' || b.category === 'market' || b.category === 'commercial');
  const kindKey = isModernPlaza ? 'm' : useCommercial ? 'c' : variant === 'auditorium' ? 'a' : 'b';
  const matKey = `${kindKey}|${b.color}|${repX}|${repY}`;
  let wallMat = facadeMatCache.get(matKey);
  if (!wallMat) {
    const baseTex = isModernPlaza
      ? textures.modernPlazaFacade
      : useCommercial
        ? textures.commercialFacade
        : textures.brickFacade;
    const facadeTex = baseTex.clone();
    facadeTex.needsUpdate = true;
    facadeTex.repeat.set(repX, repY);
    const facadeParams: THREE.MeshStandardMaterialParameters = {
      color: isModernPlaza ? '#e2e8f0' : b.color,
      map: facadeTex,
      roughness: isModernPlaza ? 0.28 : 0.84,
      metalness: isModernPlaza ? 0.42 : 0.04,
    };
    if (!isModernPlaza) {
      facadeParams.normalMap = textures.plasterNormal;
      facadeParams.normalScale = new THREE.Vector2(0.24, 0.24);
    }
    wallMat = new THREE.MeshStandardMaterial(facadeParams);
    facadeMatCache.set(matKey, wallMat);
  }
  return wallMat || mats.concrete;
}

export function createBuildingMesh(
  b: BuildingDef,
  mats: MaterialLibrary,
  textures: ProceduralTextures
): THREE.LOD {
  if (b.campusVariant) {
    return createCampusBuildingMesh(b, b.campusVariant, mats, textures);
  }
  if (b.commercialMeta) {
    return createCommercialBuildingMesh(b, mats, textures);
  }
  const lod = new THREE.LOD();
  const groundY = getGroundHeightAt(b.x, b.z);
  lod.position.set(b.x, groundY, b.z);
  lod.rotation.y = b.rotationY;

  const detailGroup = new THREE.Group();
  const floorHeight = b.category === 'small_house' ? 3.2 : 3.5;
  const height = Math.max(3.3, b.floors * floorHeight);
  const h = hashId(b.id);
  const accentMat = getAccentMaterial(b.accentColor ?? '#0f766e');

  // === 0. Exact OSM Polygon Building Footprint Extrusion (non-rectangular / traced lots) ===
  if (
    b.footprint &&
    b.footprint.length >= 4 &&
    b.roofType !== 'stadium' &&
    b.roofType !== 'terminal' &&
    b.roofType !== 'monument'
  ) {
    // Footprint vertices are world-relative (dx, dz) around (b.x, b.z) -> keep group rotationY = 0
    lod.rotation.y = 0;
    const shape = new THREE.Shape();
    b.footprint.forEach(([fx, fz], idx) => {
      if (idx === 0) shape.moveTo(fx, -fz);
      else shape.lineTo(fx, -fz);
    });
    shape.closePath();

    const wallMat = getWallMaterial(b, textures, mats);
    const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    bodyGeo.rotateX(-Math.PI / 2);
    bodyGeo.translate(0, 0.42, 0);
    const bodyMesh = new THREE.Mesh(bodyGeo, wallMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    detailGroup.add(bodyMesh);

    const plinthGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.84, bevelEnabled: false });
    plinthGeo.rotateX(-Math.PI / 2);
    plinthGeo.translate(0, -0.38, 0);
    const plinthMesh = new THREE.Mesh(plinthGeo, mats.concrete);
    plinthMesh.receiveShadow = true;
    detailGroup.add(plinthMesh);

    // Accent rooftop parapet or mosque dome / finial
    const ry = 0.42 + height;
    const roofRimGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.42, bevelEnabled: false });
    roofRimGeo.rotateX(-Math.PI / 2);
    roofRimGeo.translate(0, ry, 0);
    const roofRim = new THREE.Mesh(roofRimGeo, b.roofType === 'dome' ? accentMat : mats.concrete);
    detailGroup.add(roofRim);

    if (b.roofType === 'dome') {
      const domeR = Math.min(b.width, b.depth) * 0.25;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(domeR, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        accentMat
      );
      dome.position.set(0, ry + 0.42, 0);
      detailGroup.add(dome);
    } else if (b.floors >= 2) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 1.5, 10), mats.waterTankBlue);
      tank.position.set(0, ry + 1.15, 0);
      detailGroup.add(tank);
    }

    if (b.signboardText) {
      const signMat = new THREE.MeshStandardMaterial({
        map: getSignboardTexture(b.signboardText, b.accentColor ?? '#0f766e'),
        roughness: 0.4,
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(Math.min(10, b.width * 0.7), 1.4, 0.24), signMat);
      sign.position.set(0, Math.min(height, 4.0), b.depth * 0.48);
      sign.rotation.y = b.rotationY;
      detailGroup.add(sign);
    }

    const proxyGeo = new THREE.ExtrudeGeometry(shape, { depth: height + 0.4, bevelEnabled: false });
    proxyGeo.rotateX(-Math.PI / 2);
    const proxy = new THREE.Mesh(proxyGeo, wallMat);
    lod.addLevel(detailGroup, 0);
    lod.addLevel(proxy, 210);
    return lod;
  }

  // === 1. Special Landmark: Habiganj National (Jalal) Stadium ===
  if (b.roofType === 'stadium') {
    const buckets = makeBuckets();
    pushBox(buckets.concrete, b.width + 2, 1.2, b.depth + 2, 0, -0.5, 0);

    const pitchMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.92 });
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x9a4e32, roughness: 0.88 });
    const pitch = new THREE.Mesh(new THREE.BoxGeometry(b.width - 14, 0.16, b.depth - 14), pitchMat);
    pitch.position.y = 0.16;
    pitch.receiveShadow = true;
    detailGroup.add(pitch);

    const track = new THREE.Mesh(new THREE.BoxGeometry(b.width - 8, 0.12, b.depth - 8), trackMat);
    track.position.y = 0.12;
    track.receiveShadow = true;
    detailGroup.add(track);

    // Tiered spectator bleachers on N, S, and W sides
    for (let tier = 0; tier < 4; tier++) {
      const th = 1.4 + tier * 1.45;
      const td = 7.8 - tier * 1.6;
      pushBox(buckets.concrete, b.width, th, td, 0, th * 0.5, -b.depth / 2 + 3.8 - tier * 0.6);
      pushBox(buckets.concrete, b.width, th, td, 0, th * 0.5, b.depth / 2 - 3.8 + tier * 0.6);
      pushBox(buckets.concrete, td, th + 0.8, b.depth - 8, -b.width / 2 + 3.8 - tier * 0.6, (th + 0.8) * 0.5, 0);
    }

    // VIP Pavilion canopy & steel support columns
    pushBox(buckets.accent, 9.2, 0.42, 26, -b.width / 2 + 4.4, 8.9, 0, 0, 0, -0.08);
    [-9, -3, 3, 9].forEach((pz) => {
      pushCyl(buckets.steel, 0.18, 0.22, 4.2, 8, -b.width / 2 + 7.8, 6.8, pz);
    });

    // 4 Corner Floodlight Towers
    [
      [-b.width / 2 + 3, -b.depth / 2 + 3],
      [b.width / 2 - 3, -b.depth / 2 + 3],
      [-b.width / 2 + 3, b.depth / 2 - 3],
      [b.width / 2 - 3, b.depth / 2 - 3],
    ].forEach(([tx, tz]) => {
      pushCyl(buckets.steel, 0.32, 0.55, 20, 8, tx, 10, tz);
      pushBox(buckets.frame, 3.6, 1.9, 0.55, tx, 20.2, tz, 0, Math.atan2(-tx, -tz), 0);
    });

    flushBucket(buckets.concrete, mats.concrete, detailGroup);
    flushBucket(buckets.steel, mats.chrome, detailGroup);
    flushBucket(buckets.frame, mats.steelDark, detailGroup);
    flushBucket(buckets.accent, accentMat, detailGroup);

    if (b.signboardText) {
      const signMat = new THREE.MeshStandardMaterial({
        map: getSignboardTexture(b.signboardText, b.accentColor ?? '#065f46'),
        roughness: 0.4,
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(12, 2.2, 0.3), signMat);
      sign.position.set(b.width / 2 - 1, 5.4, 0);
      sign.rotation.y = Math.PI / 2;
      detailGroup.add(sign);
    }

    const proxy = new THREE.Mesh(new THREE.BoxGeometry(b.width, 7.5, b.depth), mats.concrete);
    proxy.position.y = 3.75;
    lod.addLevel(detailGroup, 0);
    lod.addLevel(proxy, 260);
    return lod;
  }

  // === 2. Special Landmark: Habiganj Main Bus Terminal ===
  if (b.roofType === 'terminal') {
    const buckets = makeBuckets();
    pushBox(buckets.concrete, b.width, 1.15, b.depth, 0, -0.15, 0);

    const ticketWallMat = getWallMaterial(b, textures, mats);
    const office = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.78, 5.4, 10), ticketWallMat);
    office.position.set(0, 3.15, -b.depth * 0.26);
    office.castShadow = true;
    office.receiveShadow = true;
    detailGroup.add(office);

    // Ticket counter shutter bays + glowing glass + awning
    for (let sx = -b.width * 0.28; sx <= b.width * 0.28; sx += 7.5) {
      addWindowAssembly(buckets, sx, 4.1, -b.depth * 0.26 + 5.02, 0, 2.6, 1.5, false);
      pushBox(buckets.wood, 3.2, 1.0, 0.65, sx, 0.95, -b.depth * 0.26 + 5.35);
    }

    // Cantilevered corrugated departure bay canopy + tubular trusses
    pushBox(buckets.accent, b.width + 2.2, 0.32, 16, 0, 6.2, 4.5, 0.08, 0, 0);
    pushBox(buckets.tin, b.width + 2.0, 0.16, 15.6, 0, 6.42, 4.5, 0.08, 0, 0);
    [-b.width * 0.38, -b.width * 0.12, b.width * 0.12, b.width * 0.38].forEach((px) => {
      pushCyl(buckets.steel, 0.28, 0.32, 6.0, 8, px, 3.2, 9.5);
      pushBox(buckets.concrete, 0.9, 0.55, 0.9, px, 0.65, 9.5);
    });

    // Concrete platform bollards
    for (let bx = -b.width * 0.44; bx <= b.width * 0.44; bx += 5.2) {
      pushCyl(buckets.frame, 0.12, 0.14, 0.85, 8, bx, 0.85, 13.8);
    }

    flushBucket(buckets.concrete, mats.concrete, detailGroup);
    flushBucket(buckets.frame, mats.steelDark, detailGroup);
    flushBucket(buckets.glass, mats.windowGlass, detailGroup, false);
    flushBucket(buckets.wood, mats.wood, detailGroup);
    flushBucket(buckets.tin, mats.tinRoof, detailGroup);
    flushBucket(buckets.steel, mats.chrome, detailGroup);
    flushBucket(buckets.accent, accentMat, detailGroup);

    if (b.signboardText) {
      const signMat = new THREE.MeshStandardMaterial({
        map: getSignboardTexture(b.signboardText, '#c2410c'),
        roughness: 0.4,
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(16, 2.5, 0.3), signMat);
      sign.position.set(0, 7.6, 12.2);
      detailGroup.add(sign);
    }

    const proxy = new THREE.Mesh(new THREE.BoxGeometry(b.width, 6.4, b.depth), ticketWallMat);
    proxy.position.y = 3.2;
    lod.addLevel(detailGroup, 0);
    lod.addLevel(proxy, 260);
    return lod;
  }

  // === 3. Special Landmark: Habiganj Central Shaheed Minar ===
  if (b.roofType === 'monument') {
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(b.width, 1.8, b.depth),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 })
    );
    plinth.position.y = 0.2;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    detailGroup.add(plinth);

    const redTrim = new THREE.Mesh(
      new THREE.BoxGeometry(b.width + 0.3, 0.25, b.depth + 0.3),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 })
    );
    redTrim.position.y = 1.15;
    detailGroup.add(redTrim);

    // Front stepped stairs
    for (let s = 0; s < 4; s++) {
      const st = new THREE.Mesh(
        new THREE.BoxGeometry(b.width * 0.55 + s * 0.8, 0.24, 0.7),
        mats.concrete
      );
      st.position.set(0, 0.9 - s * 0.24, b.depth * 0.5 + 0.35 + s * 0.65);
      st.receiveShadow = true;
      detailGroup.add(st);
    }

    const sunDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 0.35, 24),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 })
    );
    sunDisc.rotation.x = Math.PI / 2;
    sunDisc.position.set(0, 5.2, -1.6);
    sunDisc.castShadow = true;
    detailGroup.add(sunDisc);

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    [-4.8, 0, 4.8].forEach((px, idx) => {
      const ph = idx === 1 ? 8.8 : 6.2;
      const colL = new THREE.Mesh(new THREE.BoxGeometry(0.42, ph, 0.42), pillarMat);
      colL.position.set(px - 1.1, 1.2 + ph / 2, 0.4);
      colL.castShadow = true;
      const colR = colL.clone();
      colR.position.x = px + 1.1;
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.45, 0.5), pillarMat);
      top.position.set(px, 1.2 + ph, 0.4);
      top.castShadow = true;
      detailGroup.add(colL, colR, top);
    });
    lod.addLevel(detailGroup, 0);
    return lod;
  }

  // === 3b. Special Landmark: Civic & Campus Auditorium (Zilla Parishad & College Auditorium) ===
  if (b.roofType === 'auditorium') {
    const wallMat = getWallMaterial(b, textures, mats);
    const buckets = makeBuckets();
    const audHeight = Math.max(8.2, height + 1.8);

    // Stepped plaza plinth & twin entrance staircases on +Z
    pushBox(buckets.concrete, b.width + 2.2, 1.35, b.depth + 2.2, 0, -0.15, 0);
    pushBox(buckets.concrete, b.width * 0.56, 0.34, 3.2, 0, 0.36, b.depth * 0.5 + 1.6);
    pushBox(buckets.concrete, b.width * 0.62, 0.24, 1.35, 0, 0.14, b.depth * 0.5 + 3.4);

    // Main Auditorium Hall Volume
    const hallBody = new THREE.Mesh(new THREE.BoxGeometry(b.width, audHeight, b.depth), wallMat);
    hallBody.position.y = 0.52 + audHeight * 0.5;
    hallBody.castShadow = true;
    hallBody.receiveShadow = true;
    detailGroup.add(hallBody);

    // Acoustic rhythmic pilasters along side & rear walls
    const sideCount = Math.max(3, Math.floor(b.depth / 5.2));
    for (let i = 0; i < sideCount; i++) {
      const pz = -b.depth * 0.38 + (i / Math.max(1, sideCount - 1)) * (b.depth * 0.76);
      pushBox(buckets.concrete, 0.55, audHeight + 0.35, 0.75, -b.width * 0.5 - 0.12, 0.52 + audHeight * 0.5, pz);
      pushBox(buckets.concrete, 0.55, audHeight + 0.35, 0.75, b.width * 0.5 + 0.12, 0.52 + audHeight * 0.5, pz);
      addWindowAssembly(buckets, -b.width * 0.5, 0.52 + audHeight * 0.56, pz, -Math.PI / 2, 1.5, 2.2, false);
      addWindowAssembly(buckets, b.width * 0.5, 0.52 + audHeight * 0.56, pz, Math.PI / 2, 1.5, 2.2, false);
    }

    // Tall glazed front foyer curtain bays flanking entrance
    const foyerBaySpan = b.width * 0.34;
    for (const side of [-1, 1] as const) {
      pushBox(buckets.glass, 4.4, audHeight * 0.62, 0.14, side * foyerBaySpan, 0.52 + audHeight * 0.44, b.depth * 0.5 + 0.06);
      pushBox(buckets.frame, 4.65, audHeight * 0.64, 0.18, side * foyerBaySpan, 0.52 + audHeight * 0.44, b.depth * 0.5 + 0.04);
    }

    // Cantilevered Grand Auditorium Marquee Canopy & Four Columns
    const portW = Math.min(18, b.width * 0.54);
    pushBox(buckets.concrete, portW, 0.55, 4.2, 0, 4.55, b.depth * 0.5 + 1.9);
    pushBox(buckets.accent, portW + 0.55, 0.38, 4.4, 0, 5.0, b.depth * 0.5 + 1.9);
    const colSpan = portW * 0.38;
    [-colSpan, -colSpan * 0.35, colSpan * 0.35, colSpan].forEach((cx) => {
      pushCyl(buckets.concrete, 0.3, 0.36, 4.1, 10, cx, 2.45, b.depth * 0.5 + 3.45);
    });

    // Optional Community Annex Wing (e.g., Zilla Parishad Community Center Wing)
    if (b.lWing) {
      const wingW = b.width * 0.38;
      const wingD = b.depth * 0.52;
      const wingH = audHeight * 0.72;
      const wx = b.width * 0.28;
      const wz = -b.depth * 0.5 - wingD * 0.46;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, wingH, wingD), wallMat);
      wing.position.set(wx, 0.52 + wingH * 0.5, wz);
      wing.castShadow = true;
      wing.receiveShadow = true;
      detailGroup.add(wing);
      pushBox(buckets.concrete, wingW + 0.7, 1.25, wingD + 0.7, wx, -0.15, wz);
      pushBox(buckets.accent, wingW + 0.4, 0.45, wingD + 0.4, wx, 0.52 + wingH + 0.2, wz);
    }

    // Acoustic Barrel Vaulted Roof + Perimeter Fascia + Rooftop Vent Units
    const ry = 0.52 + audHeight;
    pushBox(buckets.concrete, b.width + 0.85, 0.75, b.depth + 0.85, 0, ry + 0.36, 0);
    const vaultR = Math.min(b.width, b.depth) * 0.38;
    const vaultGeo = new THREE.CylinderGeometry(vaultR, vaultR, b.width * 0.84, 18, 1, false, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    vaultGeo.scale(1, 0.36, 1.12);
    pushGeo(buckets.tin, vaultGeo, 0, ry + 0.65, 0);
    vaultGeo.dispose();
    pushBox(buckets.accent, b.width * 0.86, 0.32, 0.55, 0, ry + 0.65 + vaultR * 0.36, 0);

    if (b.compoundWall) {
      addCompoundPerimeterWall(buckets, b.width, b.depth);
    }

    if (b.enterable) {
      const doorMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.58,
        roughness: 0.28,
      });
      const foyerDoors = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.1, 0.24), doorMat);
      foyerDoors.position.set(0, 2.08, b.depth * 0.5 + 0.14);
      detailGroup.add(foyerDoors);
    }

    flushBucket(buckets.concrete, mats.concrete, detailGroup);
    flushBucket(buckets.frame, mats.windowFrame, detailGroup, false);
    flushBucket(buckets.glass, mats.windowGlass, detailGroup, false);
    flushBucket(buckets.tin, mats.tinRoof, detailGroup);
    flushBucket(buckets.accent, accentMat, detailGroup);

    if (b.signboardText) {
      const signWidth = Math.min(b.width * 0.84, 16);
      const signMat = new THREE.MeshStandardMaterial({
        map: getSignboardTexture(b.signboardText, b.accentColor ?? '#047857'),
        roughness: 0.36,
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(signWidth, 1.85, 0.3), signMat);
      sign.position.set(0, Math.min(ry - 0.8, 6.45), b.depth * 0.5 + 0.35);
      detailGroup.add(sign);
    }

    const proxy = new THREE.Mesh(new THREE.BoxGeometry(b.width, audHeight + 1.4, b.depth), wallMat);
    proxy.position.y = (audHeight + 1.4) * 0.5;
    lod.addLevel(detailGroup, 0);
    lod.addLevel(proxy, 220);
    return lod;
  }

  // === 4. Detailed Composite Bangladeshi Buildings ===
  const wallMat = getWallMaterial(b, textures, mats);
  const buckets = makeBuckets();

  // Deep-seated foundation plinth skirt (-0.8m below grade so zero floating on sloped ground)
  pushBox(buckets.concrete, b.width + 1.15, 1.25, b.depth + 1.15, 0, -0.175, 0);

  const body = new THREE.Mesh(new THREE.BoxGeometry(b.width, height, b.depth), wallMat);
  body.position.y = 0.45 + height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  detailGroup.add(body);

  // Corner architectural pilaster strips on multi-storey buildings
  if (b.floors >= 2 && b.width >= 14) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pushBox(
          buckets.concrete,
          0.42,
          height + 0.15,
          0.42,
          sx * (b.width * 0.5 - 0.1),
          0.45 + height * 0.5,
          sz * (b.depth * 0.5 - 0.1)
        );
      }
    }
  }

  // Horizontal cornice / chajja sunshade ledges between floors
  if (b.floors >= 2) {
    for (let fl = 1; fl < b.floors; fl++) {
      const ly = 0.45 + fl * floorHeight;
      pushBox(buckets.concrete, b.width + 0.58, 0.22, b.depth + 0.58, 0, ly, 0);
    }
  }

  // Asymmetric L-Wing to break rectangular monotony + roof parapet
  if (b.lWing) {
    const wingW = b.width * 0.42;
    const wingD = b.depth * 0.55;
    const wingH = Math.max(3.5, height * (b.floors >= 4 ? 0.78 : 0.92));
    const wx = b.width * 0.28;
    const wz = -b.depth * 0.5 - wingD * 0.45;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wingW, wingH, wingD), wallMat);
    wing.position.set(wx, 0.45 + wingH / 2, wz);
    wing.castShadow = true;
    wing.receiveShadow = true;
    detailGroup.add(wing);

    pushBox(buckets.concrete, wingW + 0.8, 1.25, wingD + 0.8, wx, -0.175, wz);
    pushBox(buckets.concrete, wingW + 0.45, 0.55, wingD + 0.45, wx, 0.45 + wingH + 0.25, wz);
    // Wing windows
    const wingFloors = Math.max(1, Math.floor(wingH / floorHeight));
    for (let fl = 0; fl < wingFloors; fl++) {
      const wy = 0.45 + fl * floorHeight + floorHeight * 0.52;
      addWindowAssembly(buckets, wx, wy, wz - wingD * 0.5, Math.PI, 1.5, 1.4, true);
    }
  }

  // Compound perimeter wall & gate for civic/education/hospital campuses
  if (b.compoundWall) {
    addCompoundPerimeterWall(buckets, b.width, b.depth);
  }

  // === 3D Recessed Windows, Chajja Rain Hoods & Exterior AC Units across facades ===
  const frontCols = Math.max(2, Math.min(6, Math.floor((b.width - 2.5) / 4.2)));
  const sideCols = Math.max(1, Math.min(4, Math.floor((b.depth - 2.5) / 4.5)));
  const isShopGround = b.category === 'shop' || b.category === 'commercial' || b.category === 'market';

  for (let fl = 0; fl < b.floors; fl++) {
    const wy = 0.45 + fl * floorHeight + floorHeight * 0.54;
    const isGround = fl === 0;

    // Front (+Z) & Back (-Z) facades
    for (let c = 0; c < frontCols; c++) {
      const span = b.width - 3.6;
      const wx = frontCols === 1 ? 0 : -span * 0.5 + (c / (frontCols - 1)) * span;
      // Back windows on all floors
      addWindowAssembly(buckets, wx, wy, -b.depth * 0.5, Math.PI, 1.45, 1.38, true);

      // Front windows (skip ground center where door/shopfront sits)
      if (!isGround) {
        const bStyle = b.balconyStyle;
        const hasBalconyCenter =
          b.floors >= 2 &&
          b.roofType === 'flat_tank' &&
          b.category !== 'hospital' &&
          bStyle !== 'none' &&
          bStyle !== 'split';
        const hasBalconySplit =
          b.floors >= 2 &&
          b.roofType === 'flat_tank' &&
          b.category !== 'hospital' &&
          bStyle === 'split';
        const skipForSplit = hasBalconySplit && Math.abs(wx) > b.width * 0.14;
        if (!(hasBalconyCenter && Math.abs(wx) < b.width * 0.24) && !skipForSplit) {
          addWindowAssembly(buckets, wx, wy, b.depth * 0.5, 0, 1.48, 1.42, true);
        }
      } else if (!isShopGround && Math.abs(wx) > 1.8) {
        addWindowAssembly(buckets, wx, wy, b.depth * 0.5, 0, 1.42, 1.35, true);
      }
    }

    // Side (+X / -X) windows
    for (let s = 0; s < sideCols; s++) {
      const spanD = b.depth - 3.4;
      const wz = sideCols === 1 ? 0 : -spanD * 0.5 + (s / (sideCols - 1)) * spanD;
      addWindowAssembly(buckets, b.width * 0.5, wy, wz, Math.PI / 2, 1.35, 1.32, true);
      addWindowAssembly(buckets, -b.width * 0.5, wy, wz, -Math.PI / 2, 1.35, 1.32, true);
    }

    // Exterior AC compressor box & mounting bracket on upper residential/commercial floors
    if (fl >= 1 && (b.category === 'apartment' || b.category === 'commercial' || b.category === 'hospital') && (fl + h) % 2 === 0) {
      const sideSign = fl % 2 === 0 ? 1 : -1;
      const acX = sideSign * (b.width * 0.36);
      const acY = 0.45 + fl * floorHeight + 1.05;
      pushBox(buckets.concrete, 0.92, 0.62, 0.42, acX, acY, b.depth * 0.5 + 0.22);
      pushCyl(buckets.steel, 0.22, 0.22, 0.06, 10, acX - 0.16, acY, b.depth * 0.5 + 0.44, Math.PI / 2, 0, 0);
      pushBox(buckets.steel, 0.08, 0.35, 0.44, acX - 0.36, acY - 0.32, b.depth * 0.5 + 0.22);
      pushBox(buckets.steel, 0.08, 0.35, 0.44, acX + 0.36, acY - 0.32, b.depth * 0.5 + 0.22);
    }
  }

  // === Category-Specific 3D Architectural Details ===
  if (b.category === 'small_house') {
    // Traditional Bangladeshi Front Baranda (Verandah) with steps, pillars & sloped dheu-tin roof
    const porchDepth = 2.35;
    const porchW = b.width * 0.82;
    pushBox(buckets.concrete, porchW, 0.46, porchDepth, 0, 0.23, b.depth / 2 + porchDepth / 2);
    // Front steps
    pushBox(buckets.concrete, 2.4, 0.22, 0.75, 0, 0.11, b.depth / 2 + porchDepth + 0.35);
    // Verandah half parapet rail
    pushBox(buckets.concrete, porchW * 0.34, 0.78, 0.18, -porchW * 0.33, 0.84, b.depth / 2 + porchDepth - 0.15);
    pushBox(buckets.concrete, porchW * 0.34, 0.78, 0.18, porchW * 0.33, 0.84, b.depth / 2 + porchDepth - 0.15);
    // Sloped tin verandah roof & wooden beam
    pushBox(buckets.tin, porchW + 0.45, 0.14, porchDepth + 0.55, 0, 2.9, b.depth / 2 + porchDepth / 2 + 0.1, 0.2, 0, 0);
    pushBox(buckets.wood, porchW + 0.3, 0.14, 0.14, 0, 2.66, b.depth / 2 + porchDepth);

    [-porchW * 0.44, -porchW * 0.16, porchW * 0.16, porchW * 0.44].forEach((px) => {
      pushCyl(buckets.concrete, 0.12, 0.15, 2.45, 8, px, 1.55, b.depth / 2 + porchDepth - 0.16);
    });

    addEntranceDoor(buckets, 0, 0.45, b.depth * 0.5, 1.55, 2.2);

    // Side kitchen / courtyard annex on wider homesteads
    if (b.width >= 15) {
      pushBox(buckets.concrete, 3.8, 0.45, 4.2, -b.width * 0.5 - 1.9, 0.22, -1.0);
      pushBox(buckets.tin, 4.2, 0.14, 4.6, -b.width * 0.5 - 1.95, 2.65, -1.0, 0, 0, 0.22);
      pushCyl(buckets.wood, 0.08, 0.1, 2.3, 6, -b.width * 0.5 - 3.6, 1.5, -2.8);
      pushCyl(buckets.wood, 0.08, 0.1, 2.3, 6, -b.width * 0.5 - 3.6, 1.5, 0.8);
    }
  } else if (b.category === 'shop' || b.category === 'commercial' || b.category === 'market') {
    // Ground-floor illuminated shop display bays + shutters + steps + stall tables
    const shopInterior = new THREE.Mesh(
      new THREE.BoxGeometry(b.width * 0.78, 2.55, 0.26),
      mats.shopGlow
    );
    shopInterior.position.set(0, 1.72, b.depth / 2 + 0.04);
    detailGroup.add(shopInterior);

    // Threshold step & dividing mullions between shop bays
    pushBox(buckets.concrete, b.width * 0.92, 0.4, 1.35, 0, 0.2, b.depth * 0.5 + 0.68);
    const bayCount = Math.max(2, Math.floor(b.width / 5.5));
    for (let i = 0; i <= bayCount; i++) {
      const px = -b.width * 0.42 + (i / bayCount) * (b.width * 0.84);
      pushBox(buckets.frame, 0.35, 2.75, 0.35, px, 1.75, b.depth * 0.5 + 0.1);
    }

    // Sloped shopfront awning on diagonal steel support brackets
    pushBox(buckets.accent, b.width + 0.55, 0.14, 2.35, 0, 3.25, b.depth / 2 + 1.05, 0.24, 0, 0);
    for (let sx = -b.width * 0.42; sx <= b.width * 0.42; sx += Math.max(3.2, b.width * 0.36)) {
      pushBox(buckets.steel, 0.07, 0.07, 1.9, sx, 3.05, b.depth / 2 + 0.88, -0.35, 0, 0);
    }

    // Roadside display counter / crates in front of shops & bazaars
    pushBox(buckets.wood, Math.min(4.2, b.width * 0.3), 0.78, 0.92, -b.width * 0.22, 0.82, b.depth / 2 + 1.12);
    pushBox(buckets.accent, 0.75, 0.52, 0.65, -b.width * 0.22 - 0.6, 1.46, b.depth / 2 + 1.12);
    pushBox(buckets.wood, 0.68, 0.46, 0.62, -b.width * 0.22 + 0.55, 1.42, b.depth / 2 + 1.12);

    // Hanging projecting blade sign on one corner for commercial streets
    if (b.category === 'commercial' || b.category === 'shop') {
      pushBox(buckets.steel, 0.08, 0.08, 1.35, b.width * 0.46, 3.85, b.depth / 2 + 0.65);
      pushBox(buckets.accent, 0.14, 1.35, 0.95, b.width * 0.46, 3.7, b.depth / 2 + 0.95);
    }
  } else {
    // Civic, school, hospital, apartment residential front doors
    addEntranceDoor(buckets, 0, 0.45, b.depth * 0.5, 2.2, 2.55);
  }

  // Multi-storey cantilevered balconies with top handrail + vertical steel pickets (honors balconyStyle)
  if (b.floors >= 2 && b.roofType === 'flat_tank' && b.category !== 'hospital' && b.balconyStyle !== 'none') {
    const bStyle = b.balconyStyle ?? 'center';
    const addBalconyBay = (centerX: number, balcW: number, fl: number, isArched = false) => {
      const by = 0.45 + fl * floorHeight;
      pushBox(buckets.concrete, balcW, 0.2, 1.42, centerX, by, b.depth / 2 + 0.68);
      pushBox(buckets.glass, Math.min(2.1, balcW * 0.42), 2.15, 0.08, centerX, by + 1.15, b.depth / 2 + 0.04);
      pushBox(buckets.frame, Math.min(2.25, balcW * 0.44), 2.25, 0.12, centerX, by + 1.15, b.depth / 2 + 0.06);
      pushBox(buckets.concrete, 0.16, 0.9, 1.42, centerX - balcW * 0.5 + 0.08, by + 0.48, b.depth / 2 + 0.68);
      pushBox(buckets.concrete, 0.16, 0.9, 1.42, centerX + balcW * 0.5 - 0.08, by + 0.48, b.depth / 2 + 0.68);
      if (isArched) {
        pushCyl(buckets.concrete, 0.15, 0.17, floorHeight - 0.25, 8, centerX - balcW * 0.42, by + floorHeight * 0.5, b.depth / 2 + 1.25);
        pushCyl(buckets.concrete, 0.15, 0.17, floorHeight - 0.25, 8, centerX + balcW * 0.42, by + floorHeight * 0.5, b.depth / 2 + 1.25);
        pushBox(buckets.accent, balcW * 0.94, 0.24, 0.26, centerX, by + floorHeight - 0.18, b.depth / 2 + 1.25);
      }
      pushBox(buckets.steel, balcW, 0.08, 0.08, centerX, by + 0.95, b.depth / 2 + 1.35);
      pushBox(buckets.steel, balcW, 0.05, 0.05, centerX, by + 0.52, b.depth / 2 + 1.35);
      const picketCount = Math.max(4, Math.floor(balcW / 0.72));
      for (let p = 0; p <= picketCount; p++) {
        const px = centerX - balcW * 0.48 + (p / picketCount) * (balcW * 0.96);
        pushBox(buckets.steel, 0.045, 0.88, 0.045, px, by + 0.5, b.depth / 2 + 1.35);
      }
    };

    for (let fl = 1; fl < b.floors; fl++) {
      if (bStyle === 'split' && b.width >= 15) {
        const bayW = Math.min(b.width * 0.28, 4.6);
        addBalconyBay(-b.width * 0.26, bayW, fl, false);
        addBalconyBay(b.width * 0.26, bayW, fl, false);
      } else if (bStyle === 'full') {
        const balcW = Math.min(b.width * 0.78, 12.0);
        addBalconyBay(0, balcW, fl, false);
      } else {
        const balcW = Math.min(b.width * 0.56, 8.8);
        addBalconyBay(0, balcW, fl, bStyle === 'arched');
      }
    }
  }

  // Main Front Signboard
  if (b.signboardText) {
    const signWidth = Math.min(b.width * 0.85, 13.5);
    const signMat = new THREE.MeshStandardMaterial({
      map: getSignboardTexture(b.signboardText, b.accentColor ?? '#0f766e'),
      roughness: 0.4,
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(signWidth, 1.65, 0.26), signMat);
    const signY = b.floors === 1 ? 3.7 : Math.min(height - 1.1, 4.35);
    sign.position.set(0, signY, b.depth / 2 + 0.22);
    detailGroup.add(sign);
  }

  // === Roof Treatments ===
  if (b.roofType === 'gable_tin') {
    addGableTinRoofToBuckets(buckets, b.width, b.depth, 0.45 + height);
  } else if (b.roofType === 'tin_shed') {
    const cone = new THREE.ConeGeometry(Math.max(b.width, b.depth) * 0.74, 2.1, 4);
    pushGeo(
      buckets.tin,
      cone,
      0,
      0.45 + height + 1.02,
      0,
      0,
      Math.PI / 4,
      0,
      b.width / Math.max(b.width, b.depth),
      1,
      b.depth / Math.max(b.width, b.depth)
    );
    cone.dispose();
  } else if (b.roofType === 'dome') {
    // Mosque Parapet, Octagonal Drum, Fluted Dome & Crescent Minaret
    pushBox(buckets.concrete, b.width + 0.45, 0.85, b.depth + 0.45, 0, 0.45 + height + 0.42, 0);
    // Decorative roof corner pinnacles
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pushCyl(buckets.accent, 0.25, 0.35, 1.4, 8, sx * (b.width * 0.5), 0.45 + height + 1.0, sz * (b.depth * 0.5));
      }
    }
    const domeR = Math.min(b.width, b.depth) * 0.28;
    pushCyl(buckets.concrete, domeR * 1.08, domeR * 1.12, 1.05, 12, 0, 0.45 + height + 0.8, 0);
    const domeGeo = new THREE.SphereGeometry(domeR, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    pushGeo(buckets.accent, domeGeo, 0, 0.45 + height + 1.25, 0);
    domeGeo.dispose();
    // Finial spire
    pushCyl(buckets.steel, 0.04, 0.14, 1.9, 6, 0, 0.45 + height + 1.25 + domeR + 0.65, 0);

    // Corner Minaret with gallery balcony
    const mx = -b.width / 2 + 2.2;
    const mz = b.depth / 2 - 2.2;
    pushCyl(buckets.concrete, 1.08, 1.38, height + 10.5, 12, mx, (height + 10.5) / 2, mz);
    pushCyl(buckets.concrete, 1.65, 1.55, 0.65, 12, mx, height + 7.4, mz);
    const capGeo = new THREE.ConeGeometry(1.3, 2.5, 12);
    pushGeo(buckets.accent, capGeo, mx, height + 11.7, mz);
    capGeo.dispose();
  } else {
    // Flat RCC Roof Parapet (segmented coping look)
    const ry = 0.45 + height;
    pushBox(buckets.concrete, b.width + 0.44, 0.82, 0.3, 0, ry + 0.4, b.depth * 0.5 + 0.12);
    pushBox(buckets.concrete, b.width + 0.44, 0.82, 0.3, 0, ry + 0.4, -b.depth * 0.5 - 0.12);
    pushBox(buckets.concrete, 0.3, 0.82, b.depth + 0.2, -b.width * 0.5 - 0.12, ry + 0.4, 0);
    pushBox(buckets.concrete, 0.3, 0.82, b.depth + 0.2, b.width * 0.5 + 0.12, ry + 0.4, 0);

    if (b.roofType === 'civic_arch') {
      // Pillared Entrance Portico + Triangular Cornice + Bangladesh Flagpole
      const portW = Math.min(14.5, b.width * 0.48);
      pushBox(buckets.concrete, portW, 0.72, 3.8, 0, 4.4, b.depth / 2 + 1.7);
      pushBox(buckets.accent, portW + 0.4, 0.28, 4.0, 0, 4.88, b.depth / 2 + 1.7);
      const colSpan = Math.min(5.2, b.width * 0.18);
      [-colSpan, -colSpan * 0.35, colSpan * 0.35, colSpan].forEach((cx) => {
        pushCyl(buckets.concrete, 0.34, 0.4, 4.0, 12, cx, 2.4, b.depth / 2 + 3.15);
      });

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.4, 8), mats.chrome);
      pole.position.set(0, ry + 3.2, 0);
      detailGroup.add(pole);

      const flagGreen = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 1.25, 0.05),
        getAccentMaterial('#006a4e')
      );
      flagGreen.position.set(1.08, ry + 5.5, 0);
      detailGroup.add(flagGreen);

      const flagRed = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.38, 0.08, 16),
        getAccentMaterial('#f42a41')
      );
      flagRed.rotation.x = Math.PI / 2;
      flagRed.position.set(0.95, ry + 5.5, 0);
      detailGroup.add(flagRed);
    }

    // Rooftop Chhat-Ghar Stairhead with door
    const sw = Math.min(5, b.width * 0.24);
    const sd = Math.min(5, b.depth * 0.24);
    pushBox(buckets.concrete, sw, 2.55, sd, -b.width * 0.25, ry + 1.25, -b.depth * 0.18);
    pushBox(buckets.concrete, sw + 0.4, 0.2, sd + 0.4, -b.width * 0.25, ry + 2.58, -b.depth * 0.18);
    pushBox(buckets.wood, 1.15, 2.0, 0.12, -b.width * 0.25, ry + 1.0, -b.depth * 0.18 + sd * 0.5 + 0.04);

    // Rooftop Overhead Gazi Water Tank on Concrete Stand
    const tx = b.width * 0.24;
    const tz = -b.depth * 0.2;
    pushBox(buckets.concrete, 2.0, 0.6, 2.0, tx, ry + 0.3, tz);
    pushCyl(buckets.tank, 0.88, 0.92, 1.75, 12, tx, ry + 1.45, tz);
    pushCyl(buckets.tank, 0.96, 0.96, 0.16, 12, tx, ry + 1.95, tz);

    // Rooftop Satellite Dish / TV Mast on residential apartments & commercial blocks
    if (b.category === 'apartment' || b.category === 'commercial') {
      pushCyl(buckets.steel, 0.04, 0.06, 2.8, 6, b.width * 0.1, ry + 1.4, b.depth * 0.15);
      pushBox(buckets.steel, 1.25, 0.06, 0.06, b.width * 0.1, ry + 2.6, b.depth * 0.15);
      pushBox(buckets.steel, 0.06, 0.06, 0.95, b.width * 0.1, ry + 2.35, b.depth * 0.15);
    }

    if (b.category === 'hospital') {
      const redMat = getAccentMaterial('#dc2626');
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 0.3), redMat);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.4, 0.3), redMat);
      crossH.position.set(0, ry - 2.2, b.depth / 2 + 0.16);
      crossV.position.set(0, ry - 2.2, b.depth / 2 + 0.16);
      detailGroup.add(crossH, crossV);
    }
  }

  if (b.enterable) {
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    });
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.25), doorMat);
    door.position.set(0, 1.85, b.depth / 2 + 0.14);
    detailGroup.add(door);
  }

  // Merge all architectural sub-detail buckets into minimal draw calls for Android!
  flushBucket(buckets.concrete, mats.concrete, detailGroup);
  flushBucket(buckets.frame, mats.windowFrame, detailGroup, false);
  flushBucket(buckets.glass, mats.windowGlass, detailGroup, false);
  flushBucket(buckets.steel, mats.steelDark, detailGroup);
  flushBucket(buckets.wood, mats.wood, detailGroup);
  flushBucket(buckets.tin, mats.tinRoof, detailGroup);
  flushBucket(buckets.accent, accentMat, detailGroup);
  flushBucket(buckets.tank, b.floors >= 4 ? mats.waterTankBlue : mats.steelDark, detailGroup);

  // LOD Level 0 (0 - 195m): Detailed composite Bangladeshi building
  lod.addLevel(detailGroup, 0);

  // LOD Level 1 (195m+): Lightweight textured silhouette block for mobile FPS
  const simpleGroup = new THREE.Group();
  const simpleBox = new THREE.Mesh(new THREE.BoxGeometry(b.width, height + 0.6, b.depth), wallMat);
  simpleBox.position.y = (height + 0.6) * 0.5;
  simpleGroup.add(simpleBox);
  if (b.roofType === 'gable_tin' || b.roofType === 'tin_shed') {
    const simpleRoof = new THREE.Mesh(
      new THREE.BoxGeometry(b.width + 0.6, 1.4, b.depth + 0.6),
      mats.tinRoof
    );
    simpleRoof.position.y = height + 1.2;
    simpleGroup.add(simpleRoof);
  }
  lod.addLevel(simpleGroup, 195);

  return lod;
}

export function createKhowaiBridgeMesh(
  xPos: number,
  riverCenterZ: number,
  width: number,
  mats: MaterialLibrary,
  yaw = 0,
  bridgeSpan = 114
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(xPos, 0, riverCenterZ);
  group.rotation.y = yaw;

  const segments = Math.max(14, Math.round(bridgeSpan / 6.5));
  const segLen = bridgeSpan / segments;
  const halfSpan = bridgeSpan * 0.5;
  for (let i = 0; i < segments; i++) {
    const zLocal = -halfSpan + (i + 0.5) * segLen;
    const t = 1 - Math.abs(zLocal) / halfSpan;
    const yDeck = Math.max(0, Math.sin(Math.max(0, t) * Math.PI * 0.5) * 4.4);
    const tNext = 1 - Math.abs(zLocal + segLen * 0.5) / halfSpan;
    const tPrev = 1 - Math.abs(zLocal - segLen * 0.5) / halfSpan;
    const yNext = Math.max(0, Math.sin(Math.max(0, tNext) * Math.PI * 0.5) * 4.4);
    const yPrev = Math.max(0, Math.sin(Math.max(0, tPrev) * Math.PI * 0.5) * 4.4);
    const slopeAngle = Math.atan2(yNext - yPrev, segLen);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(width + 1.5, 0.86, segLen + 0.08),
      mats.concrete
    );
    deck.position.set(0, yDeck - 0.31, zLocal);
    deck.rotation.x = -slopeAngle;
    deck.receiveShadow = true;
    deck.castShadow = false;
    group.add(deck);

    // Continuous asphalt bridge roadway surface strip meeting road abutments
    const roadTop = new THREE.Mesh(
      new THREE.PlaneGeometry(width, segLen + 0.1),
      mats.asphaltSecondary
    );
    roadTop.rotation.x = -Math.PI / 2 - slopeAngle;
    roadTop.position.set(0, yDeck + BRIDGE_ROAD_SURFACE_OFFSET, zLocal);
    roadTop.receiveShadow = true;
    group.add(roadTop);

    const railL = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 1.15, segLen + 0.06),
      mats.concrete
    );
    railL.position.set(-width / 2 - 0.38, yDeck + 0.64, zLocal);
    railL.rotation.x = -slopeAngle;
    railL.castShadow = true;
    const railR = railL.clone();
    railR.position.x = width / 2 + 0.38;
    group.add(railL, railR);
  }

  [-0.3, -0.1, 0.1, 0.3].forEach((frac) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(width - 0.5, 9.0, 2.4), mats.concrete);
    pier.position.set(0, -1.6, bridgeSpan * frac);
    pier.castShadow = true;
    group.add(pier);
  });

  return group;
}

export function createOldKhowaiBridgeMesh(
  cx: number,
  cz: number,
  yaw: number,
  width: number,
  span: number,
  mats: MaterialLibrary,
  maxArch = 1.35
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  group.rotation.y = yaw;

  const segments = Math.max(10, Math.round(span / 3.8));
  const segLen = span / segments;
  for (let i = 0; i < segments; i++) {
    const zLocal = -span / 2 + (i + 0.5) * segLen;
    const t = Math.max(0, 1 - Math.abs(zLocal) / (span * 0.5));
    const yDeck = Math.sin(t * Math.PI * 0.5) * maxArch;
    const tNext = Math.max(0, 1 - Math.abs(zLocal + segLen * 0.5) / (span * 0.5));
    const tPrev = Math.max(0, 1 - Math.abs(zLocal - segLen * 0.5) / (span * 0.5));
    const slopeAngle = Math.atan2(
      Math.sin(tNext * Math.PI * 0.5) * maxArch - Math.sin(tPrev * Math.PI * 0.5) * maxArch,
      segLen
    );

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(width + 1.25, 0.72, segLen + 0.08),
      mats.concrete
    );
    deck.position.set(0, yDeck - 0.24, zLocal);
    deck.rotation.x = -slopeAngle;
    deck.receiveShadow = true;
    deck.castShadow = false;
    group.add(deck);

    const roadTop = new THREE.Mesh(
      new THREE.PlaneGeometry(width, segLen + 0.08),
      mats.asphaltSecondary
    );
    roadTop.rotation.x = -Math.PI / 2 - slopeAngle;
    roadTop.position.set(0, yDeck + OLD_BRIDGE_ROAD_SURFACE_OFFSET, zLocal);
    roadTop.receiveShadow = true;
    group.add(roadTop);

    const railL = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.95, segLen + 0.06),
      mats.concrete
    );
    railL.position.set(-width / 2 - 0.36, yDeck + 0.58, zLocal);
    railL.rotation.x = -slopeAngle;
    railL.castShadow = true;
    const railR = railL.clone();
    railR.position.x = width / 2 + 0.36;
    group.add(railL, railR);
  }

  [-span * 0.25, span * 0.25].forEach((pz) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(width - 0.4, 4.5, 1.5), mats.concrete);
    pier.position.set(0, -1.1, pz);
    pier.castShadow = true;
    group.add(pier);
  });

  return group;
}
