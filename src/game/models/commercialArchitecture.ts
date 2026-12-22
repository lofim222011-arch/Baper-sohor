import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getGroundHeightAt } from '../mapData';
import { MaterialLibrary } from '../materials';
import { ProceduralTextures } from '../textures';
import { BuildingDef } from '../types';

const commercialSignCache = new Map<string, THREE.CanvasTexture>();
const commercialSignMatCache = new Map<string, THREE.MeshStandardMaterial>();
const commercialWallMatCache = new Map<string, THREE.MeshStandardMaterial>();
const commercialAccentMatCache = new Map<string, THREE.MeshStandardMaterial>();
let cachedShutterTex: THREE.CanvasTexture | null = null;
let cachedShutterMat: THREE.MeshStandardMaterial | null = null;
let cachedWarmGlowMat: THREE.MeshStandardMaterial | null = null;
let cachedInteriorFloorMat: THREE.MeshStandardMaterial | null = null;
let cachedInteriorWallMat: THREE.MeshStandardMaterial | null = null;

export function disposeCommercialCaches(): void {
  commercialSignCache.forEach((t) => t.dispose());
  commercialSignCache.clear();
  commercialSignMatCache.forEach((m) => m.dispose());
  commercialSignMatCache.clear();
  commercialWallMatCache.forEach((m) => m.dispose());
  commercialWallMatCache.clear();
  commercialAccentMatCache.forEach((m) => m.dispose());
  commercialAccentMatCache.clear();
  cachedShutterTex?.dispose();
  cachedShutterTex = null;
  cachedShutterMat?.dispose();
  cachedShutterMat = null;
  cachedWarmGlowMat?.dispose();
  cachedWarmGlowMat = null;
  cachedInteriorFloorMat?.dispose();
  cachedInteriorFloorMat = null;
  cachedInteriorWallMat?.dispose();
  cachedInteriorWallMat = null;
}

function getWallMat(hex: string, textures: ProceduralTextures): THREE.MeshStandardMaterial {
  let m = commercialWallMatCache.get(hex);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: hex,
      normalMap: textures.plasterNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.86,
      metalness: 0.03,
    });
    commercialWallMatCache.set(hex, m);
  }
  return m;
}

function getAccentMat(hex: string): THREE.MeshStandardMaterial {
  let m = commercialAccentMatCache.get(hex);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.48,
      metalness: 0.24,
    });
    commercialAccentMatCache.set(hex, m);
  }
  return m;
}

function getShutterMat(): THREE.MeshStandardMaterial {
  if (cachedShutterMat) return cachedShutterMat;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 12) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, y, 256, 5);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, y + 6, 256, 3);
  }
  // Vertical channel guides & lock plate
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 10, 256);
  ctx.fillRect(246, 0, 10, 256);
  ctx.fillRect(0, 232, 256, 24);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(114, 210, 28, 12);

  cachedShutterTex = new THREE.CanvasTexture(canvas);
  cachedShutterTex.colorSpace = THREE.SRGBColorSpace;
  cachedShutterTex.wrapS = THREE.ClampToEdgeWrapping;
  cachedShutterTex.wrapT = THREE.ClampToEdgeWrapping;
  cachedShutterMat = new THREE.MeshStandardMaterial({
    map: cachedShutterTex,
    roughness: 0.56,
    metalness: 0.42,
  });
  return cachedShutterMat;
}

function getWarmGlowMat(): THREE.MeshStandardMaterial {
  if (!cachedWarmGlowMat) {
    cachedWarmGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.36,
      roughness: 0.7,
    });
  }
  return cachedWarmGlowMat;
}

function getInteriorWallMat(): THREE.MeshStandardMaterial {
  if (!cachedInteriorWallMat) {
    cachedInteriorWallMat = new THREE.MeshStandardMaterial({
      color: 0xf3ede2,
      roughness: 0.9,
    });
  }
  return cachedInteriorWallMat;
}

function getInteriorFloorMat(): THREE.MeshStandardMaterial {
  if (!cachedInteriorFloorMat) {
    cachedInteriorFloorMat = new THREE.MeshStandardMaterial({
      color: 0xd6cfc4,
      roughness: 0.72,
    });
  }
  return cachedInteriorFloorMat;
}

export function getCommercialSignTexture(
  bengali: string,
  english: string,
  subSign: string | undefined,
  accentHex: string
): THREE.CanvasTexture {
  const key = `${bengali}|${english}|${subSign ?? ''}|${accentHex}`;
  const cached = commercialSignCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Background panel with refined Habiganj commercial fascia band
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 74);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 74, 512, 54);

  // Outer trim
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 120);

  // Primary Bangla banner line
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px "Noto Sans Bengali", "SolaimanLipi", "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(bengali, 256, 36, 480);

  // Secondary English + tagline
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 20px "Space Grotesk", Arial, sans-serif';
  ctx.fillText(english, 256, subSign ? 90 : 100, 476);

  if (subSign) {
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '14px "Noto Sans Bengali", "Space Grotesk", sans-serif';
    ctx.fillText(subSign, 256, 113, 476);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  commercialSignCache.set(key, tex);
  return tex;
}

// === Merged Geometry Helpers ===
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
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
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

interface CommercialBuckets {
  concrete: THREE.BufferGeometry[];
  wall: THREE.BufferGeometry[];
  accent: THREE.BufferGeometry[];
  shutter: THREE.BufferGeometry[];
  glass: THREE.BufferGeometry[];
  tin: THREE.BufferGeometry[];
  frame: THREE.BufferGeometry[];
  wood: THREE.BufferGeometry[];
  warmGlow: THREE.BufferGeometry[];
  tank: THREE.BufferGeometry[];
}

function makeCommercialBuckets(): CommercialBuckets {
  return {
    concrete: [],
    wall: [],
    accent: [],
    shutter: [],
    glass: [],
    tin: [],
    frame: [],
    wood: [],
    warmGlow: [],
    tank: [],
  };
}

function flushCommercialBucket(
  geos: THREE.BufferGeometry[],
  mat: THREE.Material,
  parent: THREE.Group,
  castShadow = true
): void {
  if (geos.length === 0) return;
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  if (!merged) return;
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function addUpperWindowBand(
  b: CommercialBuckets,
  width: number,
  floorY: number,
  frontZ: number,
  backZ: number,
  hasGrille: boolean
): void {
  const count = Math.max(2, Math.floor((width - 2.0) / 2.8));
  const span = width - 2.4;
  for (let i = 0; i < count; i++) {
    const wx = count === 1 ? 0 : -span * 0.5 + (i / (count - 1)) * span;
    const wy = floorY + 1.55;
    // Front window + chajja sunshade
    pushBox(b.frame, 1.55, 1.32, 0.12, wx, wy, frontZ + 0.03);
    pushBox(b.glass, 1.32, 1.1, 0.14, wx, wy, frontZ + 0.04);
    pushBox(b.concrete, 1.85, 0.12, 0.42, wx, wy + 0.72, frontZ + 0.2);
    if (hasGrille) {
      pushBox(b.frame, 0.05, 1.15, 0.06, wx - 0.35, wy, frontZ + 0.1);
      pushBox(b.frame, 0.05, 1.15, 0.06, wx + 0.35, wy, frontZ + 0.1);
    }
    // Rear window (lighter)
    pushBox(b.frame, 1.35, 1.15, 0.1, wx, wy, backZ - 0.03);
    pushBox(b.glass, 1.12, 0.95, 0.12, wx, wy, backZ - 0.04);
  }
}

function addShopfrontBays(
  b: CommercialBuckets,
  def: BuildingDef,
  floorBaseY: number,
  groundH: number,
  shutterCount: number,
  isOpenEnterable: boolean,
  isGlassShowroom: boolean
): void {
  const halfD = def.depth * 0.5;
  const frontZ = halfD;
  const bayWidth = def.width - 1.2;
  const bays = Math.max(1, shutterCount);
  const perBay = bayWidth / bays;

  // Ground colonnade piers separating shopfront bays
  for (let i = 0; i <= bays; i++) {
    const px = -bayWidth * 0.5 + i * perBay;
    pushBox(b.concrete, 0.44, groundH, 0.56, px, floorBaseY + groundH * 0.5, frontZ - 0.12);
  }

  for (let i = 0; i < bays; i++) {
    const bx = -bayWidth * 0.5 + (i + 0.5) * perBay;
    const innerW = Math.max(1.4, perBay - 0.48);

    // Center bay left open into recessed warm shop interior if building is enterable!
    const openThisBay = isOpenEnterable && i === Math.floor(bays / 2);

    if (openThisBay) {
      // Rolled-up shutter box at lintel + glass side display + open walk-in doorway
      pushBox(b.shutter, innerW, 0.42, 0.3, bx, floorBaseY + groundH - 0.28, frontZ - 0.08);
      pushBox(b.frame, innerW, 0.1, 0.22, bx, floorBaseY + 2.55, frontZ - 0.08);
      pushBox(b.warmGlow, innerW * 0.85, 0.12, 1.6, bx, floorBaseY + 2.95, frontZ - 1.2);
      // Side walls of recessed porch alcove
      pushBox(b.wall, 0.18, groundH, 2.2, bx - innerW * 0.48, floorBaseY + groundH * 0.5, frontZ - 1.1);
      pushBox(b.wall, 0.18, groundH, 2.2, bx + innerW * 0.48, floorBaseY + groundH * 0.5, frontZ - 1.1);
    } else if (isGlassShowroom) {
      pushBox(b.frame, innerW, groundH - 0.35, 0.14, bx, floorBaseY + (groundH - 0.35) * 0.5, frontZ - 0.1);
      pushBox(b.glass, innerW - 0.22, groundH - 0.6, 0.16, bx, floorBaseY + (groundH - 0.35) * 0.5, frontZ - 0.11);
      pushBox(b.warmGlow, innerW - 0.4, groundH - 0.8, 0.08, bx, floorBaseY + (groundH - 0.35) * 0.5, frontZ - 0.25);
    } else {
      // Authentic Habiganj rolling metal shutter + rolled top hood box
      pushBox(b.shutter, innerW, groundH - 0.38, 0.16, bx, floorBaseY + (groundH - 0.38) * 0.5, frontZ - 0.12);
      pushBox(b.frame, innerW + 0.12, 0.36, 0.34, bx, floorBaseY + groundH - 0.22, frontZ - 0.05);
    }
  }
}

export function createCommercialBuildingMesh(
  def: BuildingDef,
  mats: MaterialLibrary,
  textures: ProceduralTextures
): THREE.LOD {
  const meta = def.commercialMeta!;
  const lod = new THREE.LOD();
  const groundY = getGroundHeightAt(def.x, def.z);
  lod.position.set(def.x, groundY, def.z);
  lod.rotation.y = def.rotationY;

  const detailGroup = new THREE.Group();
  const b = makeCommercialBuckets();

  const floorH = meta.archStyle === 'three_storey_commercial' ? 3.55 : 3.35;
  const plinthTopY = 0.34;
  const hw = def.width * 0.5;
  const hd = def.depth * 0.5;
  const isEnterable = Boolean(def.enterable);

  // 1. Grounded masonry plinth + front threshold step (-0.75m skirt prevents floating on sloped edges)
  pushBox(b.concrete, def.width + 0.55, 1.1, def.depth + 0.75, 0, -0.21, 0.18);
  pushBox(b.concrete, def.width * 0.88, 0.2, 0.75, 0, 0.12, hd + 0.82);

  if (meta.archStyle === 'open_market_hall') {
    // Open-sided breathable Habiganj Wet Market / Fish Shed (Sayestanogor / Chowdhury / Bogla)
    const eaveY = 4.05;
    const ridgeY = 5.45;
    // Raised concrete vendor platform & perimeter drain curb
    pushBox(b.concrete, def.width, 0.42, def.depth, 0, 0.18, 0);

    // Structural perimeter & center columns
    const colsX = Math.max(3, Math.round(def.width / 4.8));
    for (let ix = 0; ix < colsX; ix++) {
      const px = -hw + 0.65 + (ix / (colsX - 1)) * (def.width - 1.3);
      pushCyl(b.frame, 0.14, 0.18, eaveY, 8, px, eaveY * 0.5 + 0.25, -hd + 0.6);
      pushCyl(b.frame, 0.14, 0.18, eaveY, 8, px, eaveY * 0.5 + 0.25, hd - 0.6);
      if (ix > 0 && ix < colsX - 1) {
        pushCyl(b.frame, 0.13, 0.16, ridgeY - 0.3, 8, px, (ridgeY + 0.2) * 0.5, 0);
      }
    }

    // Gable roof slopes (two pitched CI tin panels + clerestory ridge vent)
    const halfSlopeW = Math.hypot(hd + 0.85, ridgeY - eaveY);
    const slopeAngle = Math.atan2(ridgeY - eaveY, hd + 0.85);
    pushBox(b.tin, def.width + 1.4, 0.14, halfSlopeW, 0, (eaveY + ridgeY) * 0.5, (hd + 0.4) * 0.5, slopeAngle, 0, 0);
    pushBox(b.tin, def.width + 1.4, 0.14, halfSlopeW, 0, (eaveY + ridgeY) * 0.5, -(hd + 0.4) * 0.5, -slopeAngle, 0, 0);
    pushBox(b.accent, def.width + 1.6, 0.36, 1.3, 0, ridgeY + 0.28, 0);

    // Built-in concrete vendor display tables inside shed aisles
    const benchRows = [-hd * 0.34, hd * 0.28];
    for (const bz of benchRows) {
      pushBox(b.concrete, def.width * 0.78, 0.68, 1.35, 0, 0.72, bz);
      pushBox(b.wood, def.width * 0.74, 0.12, 1.25, 0, 1.1, bz);
    }
    // Overhead market warm pendant strips
    pushBox(b.warmGlow, def.width * 0.65, 0.12, 0.25, 0, eaveY - 0.15, 0);
  } else {
    const totalH = Math.max(3.2, def.floors * floorH);
    const groundH = Math.min(3.55, totalH);
    const frontFaceZ = hd;

    if (isEnterable) {
      // Hollow shell on ground floor front so doorway looks into real interior alcove / pooled props
      const rearDepth = Math.max(1.8, def.depth - 3.6);
      pushBox(b.wall, def.width, groundH, rearDepth, 0, plinthTopY + groundH * 0.5, -hd + rearDepth * 0.5);
      // Left & right flank walls for ground floor
      pushBox(b.wall, 0.45, groundH, def.depth, -hw + 0.22, plinthTopY + groundH * 0.5, 0);
      pushBox(b.wall, 0.45, groundH, def.depth, hw - 0.22, plinthTopY + groundH * 0.5, 0);
      // Warm interior ceiling slab
      pushBox(b.warmGlow, def.width - 1.2, 0.1, def.depth - 1.2, 0, plinthTopY + groundH - 0.08, 0);
    } else {
      // Solid ground floor mass recessed slightly behind shopfront piers
      pushBox(b.wall, def.width, groundH, def.depth - 0.24, 0, plinthTopY + groundH * 0.5, -0.12);
    }

    // Shopfront ground-floor bays (shutters, glass curtain, or open doorway bay)
    addShopfrontBays(
      b,
      def,
      plinthTopY,
      groundH,
      meta.shutterCount ?? (def.width > 13 ? 3 : 2),
      isEnterable,
      meta.archStyle === 'modern_glass_showroom'
    );

    // Front corrugated awning / chajja rain canopy over ground shopfront
    if (meta.hasAwning || meta.archStyle === 'single_tin_shop' || meta.archStyle === 'narrow_traditional_lane') {
      const awningY = plinthTopY + groundH - 0.42;
      pushBox(b.accent, def.width + 0.35, 0.14, 1.38, 0, awningY, frontFaceZ + 0.64, 0.22, 0, 0);
      pushBox(b.tin, def.width + 0.25, 0.08, 1.32, 0, awningY + 0.08, frontFaceZ + 0.64, 0.22, 0, 0);
      // Support posts for tin-shed stalls & traditional bazar awnings
      if (meta.archStyle === 'single_tin_shop' || meta.archStyle === 'narrow_traditional_lane') {
        const postH = awningY - plinthTopY;
        pushCyl(b.frame, 0.05, 0.06, postH, 6, -hw + 0.35, plinthTopY + postH * 0.5, frontFaceZ + 1.15);
        pushCyl(b.frame, 0.05, 0.06, postH, 6, hw - 0.35, plinthTopY + postH * 0.5, frontFaceZ + 1.15);
        // Roadside wooden display counter bench
        pushBox(b.wood, Math.min(3.2, def.width * 0.52), 0.72, 0.58, -def.width * 0.16, plinthTopY + 0.36, frontFaceZ + 0.52);
      }
    }

    // Upper storeys (2F+)
    if (def.floors >= 2) {
      const upperH = totalH - groundH;
      const upperCenterY = plinthTopY + groundH + upperH * 0.5;
      pushBox(b.wall, def.width, upperH, def.depth, 0, upperCenterY, 0);

      for (let f = 1; f < def.floors; f++) {
        const fy = plinthTopY + groundH + (f - 1) * floorH;
        const hasGrille = meta.archStyle === 'two_storey_bazar' || meta.archStyle === 'mixed_residential_commercial';
        addUpperWindowBand(b, def.width, fy, frontFaceZ, -hd, hasGrille);

        // Floor cornice slab band
        pushBox(b.concrete, def.width + 0.24, 0.18, def.depth + 0.24, 0, fy, 0);

        if (meta.archStyle === 'mixed_residential_commercial') {
          // Cantilevered residential verandah balcony + MS safety railing
          const balW = Math.max(2.8, def.width * 0.55);
          pushBox(b.concrete, balW, 0.16, 1.05, 0, fy + 0.08, frontFaceZ + 0.52);
          pushBox(b.frame, balW, 0.92, 0.07, 0, fy + 0.58, frontFaceZ + 1.0);
          pushBox(b.frame, 0.07, 0.92, 1.02, -balW * 0.5, fy + 0.58, frontFaceZ + 0.52);
          pushBox(b.frame, 0.07, 0.92, 1.02, balW * 0.5, fy + 0.58, frontFaceZ + 0.52);
        }
      }

      // Commercial Plaza vertical pilasters, AC condenser units & stepped parapet
      if (meta.archStyle === 'three_storey_commercial' || meta.archStyle === 'modern_glass_showroom') {
        const ribCount = Math.max(3, Math.floor(def.width / 4.2));
        for (let r = 0; r < ribCount; r++) {
          const rx = -hw + 0.4 + (r / (ribCount - 1)) * (def.width - 0.8);
          pushBox(b.accent, 0.42, totalH, 0.3, rx, plinthTopY + totalH * 0.5, frontFaceZ + 0.1);
        }
        // Wall-mounted split-AC outdoor units
        for (let f = 1; f < def.floors; f++) {
          const acY = plinthTopY + groundH + (f - 1) * floorH + 0.72;
          pushBox(b.concrete, 0.85, 0.55, 0.34, -hw + 1.35, acY, frontFaceZ + 0.22);
          pushBox(b.concrete, 0.85, 0.55, 0.34, hw - 1.35, acY, frontFaceZ + 0.22);
        }
      }

      // Rooftop parapet, stair headhouse (chhat-ghor) & blue water tank
      const roofY = plinthTopY + totalH;
      pushBox(b.concrete, def.width + 0.25, 0.78, 0.24, 0, roofY + 0.39, frontFaceZ);
      pushBox(b.concrete, def.width + 0.25, 0.78, 0.24, 0, roofY + 0.39, -hd);
      pushBox(b.concrete, 0.24, 0.78, def.depth, -hw, roofY + 0.39, 0);
      pushBox(b.concrete, 0.24, 0.78, def.depth, hw, roofY + 0.39, 0);
      pushBox(b.accent, def.width + 0.32, 0.2, 0.32, 0, roofY + 0.82, frontFaceZ + 0.04);

      if (def.floors >= 2) {
        pushBox(b.wall, 2.8, 2.1, 2.6, -hw * 0.35, roofY + 1.05, -hd * 0.28);
        pushCyl(b.tank, 0.78, 0.82, 1.45, 10, hw * 0.32, roofY + 0.95, -hd * 0.25);
      }
    } else {
      // Single-storey sloped corrugated tin roof over masonry/tin walls
      const roofY = plinthTopY + groundH;
      pushBox(b.tin, def.width + 0.85, 0.16, def.depth + 0.95, 0, roofY + 0.22, 0.05, 0.08, 0, 0);
      pushBox(b.concrete, def.width + 0.2, 0.24, def.depth + 0.2, 0, roofY + 0.06, 0);
    }
  }

  // Flush merged geometry buckets (ultra-low draw calls!)
  flushCommercialBucket(b.concrete, mats.concrete, detailGroup, true);
  flushCommercialBucket(b.wall, getWallMat(def.color, textures), detailGroup, true);
  flushCommercialBucket(b.accent, getAccentMat(def.accentColor ?? '#0f766e'), detailGroup, true);
  flushCommercialBucket(b.shutter, getShutterMat(), detailGroup, true);
  flushCommercialBucket(b.glass, mats.windowGlass, detailGroup, false);
  flushCommercialBucket(b.tin, mats.tinRoof, detailGroup, true);
  flushCommercialBucket(b.frame, mats.steelDark, detailGroup, true);
  flushCommercialBucket(b.wood, mats.wood, detailGroup, true);
  flushCommercialBucket(b.warmGlow, getWarmGlowMat(), detailGroup, false);
  flushCommercialBucket(b.tank, mats.waterTankBlue, detailGroup, true);

  // If enterable, add an open-front interior floor & rear backdrop wall inside ground alcove
  if (isEnterable && meta.archStyle !== 'open_market_hall') {
    const innerW = Math.max(2.6, def.width - 1.2);
    const innerD = Math.max(2.2, def.depth - 1.0);
    const innerFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(innerW, innerD),
      getInteriorFloorMat()
    );
    innerFloor.rotation.x = -Math.PI / 2;
    innerFloor.position.set(0, plinthTopY + 0.04, 0.1);
    innerFloor.receiveShadow = true;

    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(innerW, 3.05),
      getInteriorWallMat()
    );
    backWall.position.set(0, plinthTopY + 1.56, -hd + 1.85);
    backWall.receiveShadow = true;
    detailGroup.add(innerFloor, backWall);
  }

  // Crisp Bangla + English Commercial Signboard Fascia mounted above shopfront
  if (meta.bengaliSign || def.signboardText) {
    const signW = Math.min(def.width * 0.9, 13.2);
    const signH = meta.archStyle === 'three_storey_commercial' ? 1.55 : 1.25;
    const signY =
      meta.archStyle === 'open_market_hall'
        ? 4.45
        : Math.min(def.floors * floorH + 0.45, 4.15);
    const signZ =
      meta.archStyle === 'open_market_hall' ? hd + 0.35 : hd + 0.22;

    const signKey = `${meta.bengaliSign ?? def.signboardText ?? def.name}|${def.signboardText ?? def.name}|${meta.subSign ?? ''}|${def.accentColor ?? '#0f766e'}`;
    let signMat = commercialSignMatCache.get(signKey);
    if (!signMat) {
      signMat = new THREE.MeshStandardMaterial({
        map: getCommercialSignTexture(
          meta.bengaliSign ?? def.signboardText ?? def.name,
          def.signboardText ?? def.name,
          meta.subSign,
          def.accentColor ?? '#0f766e'
        ),
        roughness: 0.42,
        emissive: new THREE.Color(def.accentColor ?? '#0f766e'),
        emissiveIntensity: 0.12,
      });
      commercialSignMatCache.set(signKey, signMat);
    }
    const signMesh = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.18), signMat);
    signMesh.position.set(0, signY, signZ);
    detailGroup.add(signMesh);
  }

  // Distance LOD 1 (155m+): Single low-poly facade proxy
  const totalH = meta.archStyle === 'open_market_hall' ? 4.8 : Math.max(3.4, def.floors * floorH);
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(def.width, totalH, def.depth),
    getWallMat(def.color, textures)
  );
  proxy.position.y = totalH * 0.5 + plinthTopY;

  lod.addLevel(detailGroup, 0);
  lod.addLevel(proxy, 155);
  return lod;
}
