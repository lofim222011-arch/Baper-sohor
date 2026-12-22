import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BRINDABAN_BOUNDARY_SEGMENTS,
  BRINDABAN_CAMPUS_BANYAN,
  BRINDABAN_CAMPUS_BENCHES,
  BRINDABAN_CAMPUS_LAMPS,
  BRINDABAN_CAMPUS_LAWNS,
  BRINDABAN_CAMPUS_POND,
  BRINDABAN_CAMPUS_TREES,
  BRINDABAN_EAST_GATE,
  BRINDABAN_FLOWER_BEDS,
  BRINDABAN_INTERNAL_ROADS,
  BRINDABAN_MAIN_GATE,
  BRINDABAN_WALKWAYS,
} from '../brindabanCampusData';
import {
  CAMPUS_LAWN_SURFACE_Y,
  CAMPUS_MINAR_APRON_Y,
  CAMPUS_ROAD_SURFACE_Y,
  CAMPUS_WALKWAY_SURFACE_Y,
  getGroundHeightAt,
} from '../mapData';
import { MaterialLibrary } from '../materials';
import { ProceduralTextures } from '../textures';
import { BuildingDef, CampusBuildingVariant } from '../types';
import type { BuildingCollider } from '../worldBuilder';

const campusMatCache = new Map<string, THREE.MeshStandardMaterial>();
const campusSignCache = new Map<string, THREE.CanvasTexture>();

function getColorMat(hex: string, roughness = 0.78, metalness = 0.06): THREE.MeshStandardMaterial {
  const key = `${hex}|${roughness}|${metalness}`;
  let m = campusMatCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
    campusMatCache.set(key, m);
  }
  return m;
}

export function disposeCampusCaches(): void {
  campusMatCache.forEach((m) => m.dispose());
  campusMatCache.clear();
  campusSignCache.forEach((t) => t.dispose());
  campusSignCache.clear();
}

function getCampusSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  borderHex = '#fbbf24'
): THREE.CanvasTexture {
  const key = `${title}|${subtitle}|${bgHex}|${borderHex}`;
  const cached = campusSignCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 768, 144);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 96, 768, 48);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, 758, 134);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Space Grotesk", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 384, 52, 720);

  ctx.fillStyle = '#fde68a';
  ctx.font = '600 22px "Inter", Arial, sans-serif';
  ctx.fillText(subtitle, 384, 114, 720);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  campusSignCache.set(key, tex);
  return tex;
}

// Pre-allocated transforms for fast geometry merging
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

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
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  _m4.compose(_p, _q, _s);
  g.applyMatrix4(_m4);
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

interface CampusBuckets {
  wall: THREE.BufferGeometry[];
  concrete: THREE.BufferGeometry[];
  accent: THREE.BufferGeometry[];
  frame: THREE.BufferGeometry[];
  glass: THREE.BufferGeometry[];
  steel: THREE.BufferGeometry[];
  wood: THREE.BufferGeometry[];
  tin: THREE.BufferGeometry[];
  tank: THREE.BufferGeometry[];
}

function makeCampusBuckets(): CampusBuckets {
  return {
    wall: [],
    concrete: [],
    accent: [],
    frame: [],
    glass: [],
    steel: [],
    wood: [],
    tin: [],
    tank: [],
  };
}

function addCampusWindow(
  bk: CampusBuckets,
  cx: number,
  cy: number,
  cz: number,
  rotY: number,
  w = 1.6,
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

  const [gx, gy, gz] = out(0, 0, 0.05);
  pushBox(bk.glass, w - 0.16, h - 0.16, 0.05, gx, gy, gz, 0, rotY, 0);

  const [ftx, fty, ftz] = out(0, h * 0.5 - 0.04, 0.09);
  pushBox(bk.frame, w, 0.09, 0.1, ftx, fty, ftz, 0, rotY, 0);
  const [fbx, fby, fbz] = out(0, -h * 0.5 + 0.04, 0.09);
  pushBox(bk.frame, w, 0.09, 0.1, fbx, fby, fbz, 0, rotY, 0);
  const [flx, fly, flz] = out(-w * 0.5 + 0.045, 0, 0.09);
  pushBox(bk.frame, 0.09, h, 0.1, flx, fly, flz, 0, rotY, 0);
  const [frx, fry, frz] = out(w * 0.5 - 0.045, 0, 0.09);
  pushBox(bk.frame, 0.09, h, 0.1, frx, fry, frz, 0, rotY, 0);
  const [fmx, fmy, fmz] = out(0, 0, 0.085);
  pushBox(bk.frame, 0.06, h - 0.12, 0.08, fmx, fmy, fmz, 0, rotY, 0);

  // Chajja rain hood & concrete sill
  const [hx, hy, hz] = out(0, h * 0.5 + 0.08, 0.25);
  pushBox(bk.concrete, w + 0.36, 0.11, 0.44, hx, hy, hz, 0.12, rotY, 0);
  const [sx, sy, sz] = out(0, -h * 0.5 - 0.05, 0.16);
  pushBox(bk.concrete, w + 0.22, 0.1, 0.26, sx, sy, sz, 0, rotY, 0);

  if (withGrille) {
    for (const gxOff of [-w * 0.24, w * 0.24]) {
      const [bx, by, bz] = out(gxOff, 0, 0.11);
      pushBox(bk.steel, 0.035, h - 0.16, 0.035, bx, by, bz, 0, rotY, 0);
    }
    const [bxH, byH, bzH] = out(0, 0, 0.11);
    pushBox(bk.steel, w - 0.16, 0.035, 0.035, bxH, byH, bzH, 0, rotY, 0);
  }
}

function addStepsAndDoor(
  bk: CampusBuckets,
  x: number,
  baseY: number,
  z: number,
  w = 2.4,
  h = 2.6
): void {
  pushBox(bk.concrete, w + 1.2, 0.24, 1.35, x, baseY - 0.33, z + 0.65);
  pushBox(bk.concrete, w + 0.75, 0.24, 0.85, x, baseY - 0.1, z + 0.4);
  pushBox(bk.frame, w + 0.24, h + 0.12, 0.2, x, baseY + h * 0.5, z + 0.05);
  pushBox(bk.wood, w * 0.46, h - 0.16, 0.12, x - w * 0.24, baseY + h * 0.5 - 0.04, z + 0.12);
  pushBox(bk.wood, w * 0.46, h - 0.16, 0.12, x + w * 0.24, baseY + h * 0.5 - 0.04, z + 0.12);
  pushBox(bk.steel, 0.06, 0.32, 0.08, x - 0.09, baseY + 1.1, z + 0.2);
  pushBox(bk.steel, 0.06, 0.32, 0.08, x + 0.09, baseY + 1.1, z + 0.2);
}

function addRooftopInfrastructure(
  bk: CampusBuckets,
  w: number,
  d: number,
  ry: number,
  withFlagpole = false
): void {
  // Perimeter coping parapet
  pushBox(bk.concrete, w + 0.48, 0.85, 0.32, 0, ry + 0.42, d * 0.5 + 0.12);
  pushBox(bk.concrete, w + 0.48, 0.85, 0.32, 0, ry + 0.42, -d * 0.5 - 0.12);
  pushBox(bk.concrete, 0.32, 0.85, d + 0.2, -w * 0.5 - 0.12, ry + 0.42, 0);
  pushBox(bk.concrete, 0.32, 0.85, d + 0.2, w * 0.5 + 0.12, ry + 0.42, 0);

  // Chhat-Ghar stairhead
  const sw = Math.min(4.8, w * 0.24);
  const sd = Math.min(4.8, d * 0.28);
  pushBox(bk.concrete, sw, 2.5, sd, -w * 0.26, ry + 1.25, -d * 0.18);
  pushBox(bk.accent, sw + 0.4, 0.22, sd + 0.4, -w * 0.26, ry + 2.55, -d * 0.18);
  pushBox(bk.wood, 1.1, 1.95, 0.12, -w * 0.26, ry + 1.0, -d * 0.18 + sd * 0.5 + 0.05);

  // Gazi overhead water tanks
  const tx = w * 0.26;
  const tz = -d * 0.18;
  pushBox(bk.concrete, 2.2, 0.65, 2.2, tx, ry + 0.32, tz);
  pushCyl(bk.tank, 0.88, 0.92, 1.75, 12, tx, ry + 1.48, tz);
  pushCyl(bk.tank, 0.96, 0.96, 0.16, 12, tx, ry + 2.0, tz);

  if (withFlagpole) {
    pushCyl(bk.steel, 0.05, 0.08, 5.8, 8, 0, ry + 2.9, d * 0.25);
  }
}

function addSignMesh(
  parent: THREE.Group,
  title: string,
  subtitle: string,
  bgHex: string,
  w: number,
  y: number,
  z: number,
  h = 1.65
): void {
  const mat = new THREE.MeshStandardMaterial({
    map: getCampusSignTexture(title, subtitle, bgHex),
    roughness: 0.38,
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.26), mat);
  m.position.set(0, y, z);
  parent.add(m);
}

function addFlag(parent: THREE.Group, x: number, y: number, z: number): void {
  const green = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 1.2, 0.05),
    getColorMat('#006a4e', 0.65, 0.05)
  );
  green.position.set(x + 1.02, y, z);
  const red = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.07, 14),
    getColorMat('#f42a41', 0.6, 0.05)
  );
  red.rotation.x = Math.PI / 2;
  red.position.set(x + 0.9, y, z);
  parent.add(green, red);
}

export function createCampusBuildingMesh(
  b: BuildingDef,
  variant: CampusBuildingVariant,
  mats: MaterialLibrary,
  textures: ProceduralTextures
): THREE.LOD {
  const lod = new THREE.LOD();
  const groundY = getGroundHeightAt(b.x, b.z);
  lod.position.set(b.x, groundY, b.z);
  lod.rotation.y = b.rotationY;

  const detail = new THREE.Group();
  const bk = makeCampusBuckets();

  const floorH = b.floors === 1 ? 3.8 : 3.5;
  const bodyH = Math.max(3.6, b.floors * floorH);
  const ry = 0.5 + bodyH;
  const accentHex = b.accentColor ?? '#7f1d1d';
  const accentMat = getColorMat(accentHex, 0.55, 0.14);
  const wallMat =
    b.facadeVariant === 'colonial_brick'
      ? new THREE.MeshStandardMaterial({
          color: '#dfa894',
          map: textures.terracottaFacade,
          normalMap: textures.brickNormal,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.85,
        })
      : getColorMat(b.color, 0.82, 0.04);

  // =========================================================================
  // BESPOKE ARCHITECTURAL MODELS FOR ALL 14 BRINDABAN CAMPUS STRUCTURES
  // =========================================================================

  if (variant === 'campus_shaheed_minar') {
    // 3-stepped ceremonial altar plinth
    pushBox(bk.concrete, b.width, 0.45, b.depth, 0, 0.22, 0);
    pushBox(bk.wall, b.width - 1.4, 0.45, b.depth - 1.4, 0, 0.68, 0);
    pushBox(bk.concrete, b.width - 2.6, 0.35, b.depth - 2.6, 0, 1.08, 0);
    pushBox(bk.accent, b.width - 2.3, 0.14, b.depth - 2.3, 0, 1.28, 0);

    // Front ceremonial stair steps (+Z facing North toward Main Gate)
    for (let s = 0; s < 4; s++) {
      pushBox(bk.concrete, b.width * 0.62 + s * 0.65, 0.24, 0.68, 0, 1.0 - s * 0.24, b.depth * 0.5 + 0.35 + s * 0.58);
    }

    // Crimson rising sun disc
    const sun = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.6, 0.3, 24),
      getColorMat('#dc2626', 0.45, 0.08)
    );
    sun.rotation.x = Math.PI / 2;
    sun.position.set(0, 4.4, -1.6);
    sun.castShadow = true;
    detail.add(sun);

    // Iconic inclined center frame + flanking twin frames
    const pillarMat = getColorMat('#f8fafc', 0.42, 0.06);
    const centerFrame = new THREE.Group();
    centerFrame.position.set(0, 1.35, 0.4);
    const lowerV = new THREE.Mesh(new THREE.BoxGeometry(0.38, 4.8, 0.38), pillarMat);
    lowerV.position.set(-1.05, 2.4, 0);
    const lowerVR = lowerV.clone();
    lowerVR.position.x = 1.05;
    const upperBend = new THREE.Group();
    upperBend.position.set(0, 4.8, 0);
    upperBend.rotation.x = 0.28; // Authentic forward bend of Bangladesh Shaheed Minar
    const topL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.6, 0.36), pillarMat);
    topL.position.set(-1.05, 1.3, 0);
    const topR = topL.clone();
    topR.position.x = 1.05;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.38, 0.42), pillarMat);
    topBar.position.set(0, 2.6, 0);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 0.26), pillarMat);
    midBar.position.set(0, 1.2, 0);
    upperBend.add(topL, topR, topBar, midBar);
    centerFrame.add(lowerV, lowerVR, upperBend);
    detail.add(centerFrame);

    for (const fx of [-3.6, 3.6]) {
      const fH = 5.4;
      pushBox(bk.wall, 0.34, fH, 0.34, fx - 0.85, 1.35 + fH * 0.5, 0.5);
      pushBox(bk.wall, 0.34, fH, 0.34, fx + 0.85, 1.35 + fH * 0.5, 0.5);
      pushBox(bk.wall, 2.08, 0.34, 0.38, fx, 1.35 + fH, 0.5);
    }

    // Commemorative marble plaque & corner flower planters
    pushBox(bk.frame, 2.4, 0.75, 0.28, 0, 1.65, 2.4);
    pushBox(bk.accent, 1.4, 0.55, 1.4, -b.width * 0.42, 0.72, b.depth * 0.36);
    pushBox(bk.accent, 1.4, 0.55, 1.4, b.width * 0.42, 0.72, b.depth * 0.36);

    flushBucket(bk.concrete, mats.concrete, detail);
    flushBucket(bk.wall, pillarMat, detail);
    flushBucket(bk.accent, accentMat, detail);
    flushBucket(bk.frame, mats.steelDark, detail);

    lod.addLevel(detail, 0);
    return lod;
  }

  if (variant === 'campus_mosque') {
    // Small, modest single-storey campus prayer hall — NO dome, NO tall minaret
    pushBox(bk.concrete, b.width + 1.0, 0.85, b.depth + 1.0, 0, -0.05, 0);
    pushBox(bk.wall, b.width, bodyH, b.depth - 1.4, 0, 0.5 + bodyH * 0.5, -0.6);

    // Shallow 1.4m front shaded entrance verandah (+Z)
    const verZ = b.depth * 0.5 - 0.65;
    pushBox(bk.concrete, b.width, 0.36, 1.5, 0, 0.56, verZ);
    pushBox(bk.concrete, 4.6, 0.22, 1.0, 0, 0.22, b.depth * 0.5 + 0.45);
    for (const px of [-b.width * 0.38, -b.width * 0.14, b.width * 0.14, b.width * 0.38]) {
      pushCyl(bk.wall, 0.14, 0.16, bodyH - 0.1, 8, px, 0.5 + bodyH * 0.5, b.depth * 0.5 - 0.12);
    }
    pushBox(bk.accent, b.width + 0.35, 0.28, 1.65, 0, ry + 0.08, verZ);

    // Small rear projecting mihrab alcove (-Z)
    pushCyl(bk.wall, 1.25, 1.3, bodyH * 0.72, 6, 0, 0.5 + bodyH * 0.36, -b.depth * 0.5 - 0.08);

    // Compact covered ablution (wudu) tap bench along east flank (+X)
    pushBox(bk.concrete, 1.25, 0.42, b.depth * 0.62, b.width * 0.5 + 0.68, 0.21, -0.2);
    pushBox(bk.tin, 1.45, 0.1, b.depth * 0.65, b.width * 0.5 + 0.72, 2.35, -0.2, 0, 0, -0.16);

    // Arched lattice windows on back & west flank
    for (const sx of [-b.width * 0.28, b.width * 0.28]) {
      addCampusWindow(bk, sx, 0.5 + floorH * 0.52, -b.depth * 0.5 + 0.1, Math.PI, 1.35, 1.55, false);
    }
    for (const sz of [-1.8, 1.1]) {
      addCampusWindow(bk, -b.width * 0.5, 0.5 + floorH * 0.52, sz, -Math.PI / 2, 1.25, 1.55, false);
    }
    addStepsAndDoor(bk, 0, 0.5, b.depth * 0.5 - 1.3, 2.0, 2.45);

    // Clean flat concrete roof coping parapet (low profile)
    pushBox(bk.concrete, b.width + 0.36, 0.45, 0.24, 0, ry + 0.22, b.depth * 0.5 + 0.04);
    pushBox(bk.concrete, b.width + 0.36, 0.45, 0.24, 0, ry + 0.22, -b.depth * 0.5 - 0.04);
    pushBox(bk.concrete, 0.24, 0.45, b.depth + 0.16, -b.width * 0.5 - 0.04, ry + 0.22, 0);
    pushBox(bk.concrete, 0.24, 0.45, b.depth + 0.16, b.width * 0.5 + 0.04, ry + 0.22, 0);

    addSignMesh(detail, 'BRINDABAN COLLEGE MOSQUE', 'কলেজ মসজিদ', accentHex, 7.2, 3.45, b.depth * 0.5 + 0.14, 0.95);
  } else {
    // Shared multi-storey plinth
    pushBox(bk.concrete, b.width + 1.3, 1.25, b.depth + 1.3, 0, -0.125, 0);
    pushBox(bk.wall, b.width, bodyH, b.depth, 0, 0.5 + bodyH * 0.5, 0);

    // Floor slabs & corner pilasters
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pushBox(bk.concrete, 0.45, bodyH + 0.2, 0.45, sx * (b.width * 0.5 - 0.1), 0.5 + bodyH * 0.5, sz * (b.depth * 0.5 - 0.1));
      }
    }
    for (let fl = 1; fl < b.floors; fl++) {
      pushBox(bk.concrete, b.width + 0.55, 0.22, b.depth + 0.55, 0, 0.5 + fl * floorH, 0);
    }

    // Window grids on back & sides
    const frontCols = Math.max(3, Math.min(7, Math.floor((b.width - 2.6) / 3.8)));
    const sideCols = Math.max(2, Math.min(4, Math.floor((b.depth - 2.4) / 4.2)));
    for (let fl = 0; fl < b.floors; fl++) {
      const wy = 0.5 + fl * floorH + floorH * 0.54;
      for (let c = 0; c < frontCols; c++) {
        const span = b.width - 3.6;
        const wx = -span * 0.5 + (c / Math.max(1, frontCols - 1)) * span;
        addCampusWindow(bk, wx, wy, -b.depth * 0.5, Math.PI, 1.48, 1.4, true);
        if (fl > 0 || Math.abs(wx) > 2.4) {
          addCampusWindow(bk, wx, wy, b.depth * 0.5, 0, 1.48, 1.4, true);
        }
      }
      for (let s = 0; s < sideCols; s++) {
        const spanD = b.depth - 3.2;
        const wz = -spanD * 0.5 + (s / Math.max(1, sideCols - 1)) * spanD;
        addCampusWindow(bk, b.width * 0.5, wy, wz, Math.PI / 2, 1.38, 1.35, true);
        addCampusWindow(bk, -b.width * 0.5, wy, wz, -Math.PI / 2, 1.38, 1.35, true);
      }
    }

    // Variant-specific architectural frontages & roofs
    if (variant === 'campus_admin' || variant === 'arts_building') {
      // Heritage colonnade verandah arcade + central pedimented portico + flagpole
      const verD = 2.6;
      pushBox(bk.concrete, b.width * 0.94, 0.52, verD, 0, 0.26, b.depth * 0.5 + verD * 0.5);
      const colCount = Math.max(5, Math.floor(b.width / 3.6));
      for (let fl = 0; fl < b.floors; fl++) {
        const baseY = 0.5 + fl * floorH;
        for (let ci = 0; ci < colCount; ci++) {
          const cx = -b.width * 0.44 + (ci / (colCount - 1)) * (b.width * 0.88);
          pushCyl(bk.concrete, 0.2, 0.24, floorH - 0.15, 10, cx, baseY + floorH * 0.5, b.depth * 0.5 + verD - 0.25);
        }
        pushBox(bk.concrete, b.width * 0.94, 0.24, verD, 0, baseY + floorH, b.depth * 0.5 + verD * 0.5);
        if (fl > 0) {
          pushBox(bk.accent, b.width * 0.92, 0.82, 0.2, 0, baseY + 0.42, b.depth * 0.5 + verD - 0.12);
        }
      }
      // Central entrance steps & pediment crest
      addStepsAndDoor(bk, 0, 0.5, b.depth * 0.5, 2.5, 2.75);
      pushBox(bk.accent, 8.8, 1.3, 0.55, 0, ry + 1.05, b.depth * 0.5 + 0.22);
      pushBox(bk.concrete, 5.4, 0.9, 0.65, 0, ry + 1.95, b.depth * 0.5 + 0.22);
      addRooftopInfrastructure(bk, b.width, b.depth, ry, true);
      addFlag(detail, 0, ry + 5.0, b.depth * 0.25);
    } else if (variant === 'academic_exam_hall') {
      // Central staircase atrium tower + vertical sun-breaker fins + 4-column portico
      const towerW = 7.4;
      pushBox(bk.wall, towerW, bodyH + 1.9, b.depth * 0.35, 0, 0.5 + (bodyH + 1.9) * 0.5, b.depth * 0.38);
      pushBox(bk.glass, 4.2, bodyH - 1.2, 0.14, 0, 0.5 + bodyH * 0.56, b.depth * 0.55 + 0.1);
      for (const fx of [-2.4, -0.8, 0.8, 2.4]) {
        pushBox(bk.accent, 0.26, bodyH + 0.6, 0.85, fx, 0.5 + bodyH * 0.52, b.depth * 0.55 + 0.35);
      }
      pushBox(bk.concrete, 12.6, 0.55, 3.4, 0, 4.35, b.depth * 0.5 + 1.7);
      pushBox(bk.accent, 13.0, 0.34, 3.6, 0, 4.75, b.depth * 0.5 + 1.7);
      for (const px of [-5.2, -2.1, 2.1, 5.2]) {
        pushCyl(bk.concrete, 0.28, 0.34, 3.85, 10, px, 2.4, b.depth * 0.5 + 3.05);
      }
      addStepsAndDoor(bk, 0, 0.5, b.depth * 0.5 + 0.7, 3.2, 2.9);
      addRooftopInfrastructure(bk, b.width, b.depth, ry, true);
      addFlag(detail, 0, ry + 5.0, b.depth * 0.25);
    } else if (variant === 'business_admin') {
      // Modern 4-storey navy glass curtain bay + cantilevered concrete canopy + brise-soleil fins
      pushBox(bk.glass, 7.4, bodyH - 0.8, 0.24, 0, 0.5 + bodyH * 0.52, b.depth * 0.5 + 0.12);
      pushBox(bk.frame, 7.8, bodyH - 0.6, 0.18, 0, 0.5 + bodyH * 0.52, b.depth * 0.5 + 0.06);
      for (const fx of [-9.5, -6.2, 6.2, 9.5]) {
        pushBox(bk.accent, 0.24, bodyH - 0.6, 0.72, fx, 0.5 + bodyH * 0.5, b.depth * 0.5 + 0.32);
      }
      pushBox(bk.concrete, 10.5, 0.42, 3.2, 0, 4.1, b.depth * 0.5 + 1.5);
      pushBox(bk.accent, b.width + 0.9, 0.5, b.depth + 0.9, 0, ry + 0.2, 0);
      addStepsAndDoor(bk, 0, 0.5, b.depth * 0.5, 2.8, 2.75);
      addRooftopInfrastructure(bk, b.width, b.depth, ry, false);
    } else if (variant === 'science_1') {
      // Continuous multi-level corridor balconies + laboratory rooftop exhaust hoods
      for (let fl = 1; fl < b.floors; fl++) {
        const by = 0.5 + fl * floorH;
        pushBox(bk.concrete, b.width * 0.92, 0.22, 1.7, 0, by, b.depth * 0.5 + 0.85);
        pushBox(bk.accent, b.width * 0.92, 0.85, 0.16, 0, by + 0.48, b.depth * 0.5 + 1.62);
        for (let px = -b.width * 0.42; px <= b.width * 0.42; px += 4.8) {
          pushCyl(bk.concrete, 0.14, 0.16, floorH - 0.2, 8, px, by + floorH * 0.5, b.depth * 0.5 + 1.58);
        }
      }
      // Lab fume exhaust vents on roof
      pushBox(bk.steel, 1.5, 1.6, 1.5, 0, ry + 0.8, 0);
      pushBox(bk.steel, 1.5, 1.6, 1.5, 4.2, ry + 0.8, 0);
      addStepsAndDoor(bk, 0, 0.5, b.depth * 0.5, 2.6, 2.7);
      addRooftopInfrastructure(bk, b.width, b.depth, ry, false);
    } else if (variant === 'science_2') {
      // ICT & Science Annex: modern porch, split balconies, AC condenser racks & rooftop pergola
      for (let fl = 1; fl < b.floors; fl++) {
        const by = 0.5 + fl * floorH;
        for (const sx of [-b.width * 0.28, b.width * 0.28]) {
          pushBox(bk.concrete, b.width * 0.26, 0.2, 1.35, sx, by, b.depth * 0.5 + 0.65);
          pushBox(bk.steel, b.width * 0.26, 0.82, 0.08, sx, by + 0.46, b.depth * 0.5 + 1.28);
        }
        // AC condenser boxes for ICT labs
        pushBox(bk.concrete, 0.95, 0.65, 0.45, 0, by + 1.1, b.depth * 0.5 + 0.25);
      }
      pushBox(bk.accent, 6.2, 0.35, 2.6, 0, 4.0, b.depth * 0.5 + 1.25);
      // Rooftop shade pergola ribs
      for (let rx = -4; rx <= 4; rx += 1.6) {
        pushBox(bk.concrete, 0.22, 0.35, 4.6, rx, ry + 1.8, 0);
      }
      addStepsAndDoor(bk, 0, 0.5, b.depth * 0.5, 2.4, 2.6);
      addRooftopInfrastructure(bk, b.width, b.depth, ry, false);
    } else if (variant === 'central_library') {
      // Projecting octagonal/stepped front reading bay + tall vertical fins + skylight monitor
      pushCyl(bk.wall, 5.2, 5.4, bodyH, 6, 0, 0.5 + bodyH * 0.5, b.depth * 0.5 + 1.1);
      pushBox(bk.glass, 6.4, bodyH - 1.2, 0.18, 0, 0.5 + bodyH * 0.5, b.depth * 0.5 + 3.6);
      for (let fx = -3.0; fx <= 3.0; fx += 1.2) {
        pushBox(bk.accent, 0.22, bodyH + 0.2, 0.72, fx, 0.5 + bodyH * 0.52, b.depth * 0.5 + 3.9);
      }
      // Raised clerestory skylight monitor roof
      pushBox(bk.concrete, b.width * 0.55, 1.55, b.depth * 0.46, 0, ry + 0.78, 0);
      pushBox(bk.glass, b.width * 0.48, 0.75, b.depth * 0.48, 0, ry + 0.82, 0);
      pushBox(bk.accent, b.width * 0.6, 0.28, b.depth * 0.52, 0, ry + 1.65, 0);
      addStepsAndDoor(bk, 0, 0.5, b.depth * 0.5 + 3.7, 2.6, 2.75);
      addRooftopInfrastructure(bk, b.width, b.depth, ry, false);
    } else {
      // Girls Common Room: 1-storey pavilion with terracotta jali privacy screen + front benches
      pushBox(bk.concrete, b.width + 0.6, 0.45, 2.6, 0, 0.22, b.depth * 0.5 + 1.2);
      pushBox(bk.accent, b.width + 0.8, 0.24, 3.0, 0, ry + 0.12, b.depth * 0.5 + 1.25);
      // Decorative brick jali lattice screen flanking front portico
      for (const sx of [-1, 1] as const) {
        const panelX = sx * (b.width * 0.3);
        pushBox(bk.concrete, b.width * 0.34, 2.35, 0.22, panelX, 1.65, b.depth * 0.5 + 2.25);
        for (let j = -1.6; j <= 1.6; j += 0.8) {
          pushBox(bk.accent, 0.14, 2.2, 0.28, panelX + j, 1.65, b.depth * 0.5 + 2.28);
        }
      }
      addStepsAndDoor(bk, 0, 0.5, b.depth * 0.5, 2.0, 2.5);
      addRooftopInfrastructure(bk, b.width, b.depth, ry, false);
    }

    if (b.signboardText) {
      const signZ =
        variant === 'central_library'
          ? b.depth * 0.5 + 4.15
          : variant === 'campus_admin' || variant === 'arts_building'
            ? b.depth * 0.5 + 2.7
            : b.depth * 0.5 + 0.25;
      addSignMesh(
        detail,
        b.signboardText,
        'BRINDABAN GOVT. COLLEGE · HABIGANJ',
        accentHex,
        Math.min(b.width * 0.82, 12.5),
        b.floors === 1 ? 3.55 : Math.min(ry - 0.9, 4.35),
        signZ,
        1.45
      );
    }
  }

  if (b.enterable) {
    const doorZ =
      variant === 'central_library'
        ? b.depth * 0.5 + 3.65
        : b.depth * 0.5 + 0.16;
    const glowDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 2.75, 0.22),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.48,
        roughness: 0.3,
      })
    );
    glowDoor.position.set(0, 1.85, doorZ);
    detail.add(glowDoor);
  }

  flushBucket(bk.wall, wallMat, detail);
  flushBucket(bk.concrete, mats.concrete, detail);
  flushBucket(bk.accent, accentMat, detail);
  flushBucket(bk.frame, mats.windowFrame, detail, false);
  flushBucket(bk.glass, mats.windowGlass, detail, false);
  flushBucket(bk.steel, mats.steelDark, detail);
  flushBucket(bk.wood, mats.wood, detail);
  flushBucket(bk.tin, mats.tinRoof, detail);
  flushBucket(bk.tank, mats.waterTankBlue, detail);

  lod.addLevel(detail, 0);

  // LOD Level 1 (195m+): Lightweight silhouette proxy
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(b.width, bodyH + 0.8, b.depth), wallMat);
  proxy.position.y = (bodyH + 0.8) * 0.5;
  lod.addLevel(proxy, 195);

  return lod;
}

/**
 * Hero Campus Main Gate at (-278, 352.6) facing Bot-tola Chottor
 * Leaves a clean 8.4m driveable/walkable opening between piers!
 */
export function createBrindabanMainGate(
  mats: MaterialLibrary,
  lampBulbs: THREE.Mesh[]
): { group: THREE.Group; colliders: BuildingCollider[] } {
  const g = new THREE.Group();
  const gy = getGroundHeightAt(BRINDABAN_MAIN_GATE.x, BRINDABAN_MAIN_GATE.z);
  g.position.set(BRINDABAN_MAIN_GATE.x, gy, BRINDABAN_MAIN_GATE.z);
  g.rotation.y = BRINDABAN_MAIN_GATE.yaw;

  const maroonMat = getColorMat('#7f1d1d', 0.62, 0.1);
  const creamMat = getColorMat('#efe6d8', 0.78, 0.04);
  const bk = makeCampusBuckets();

  const pierX = BRINDABAN_MAIN_GATE.openingWidth * 0.5 + 0.85; // +/- 5.05m (clear 8.4m inside!)
  for (const sx of [-1, 1] as const) {
    const px = sx * pierX;
    // Main masonry gate tower piers
    pushBox(bk.concrete, 1.9, 0.85, 1.9, px, 0.42, 0);
    pushBox(bk.wall, 1.55, 5.2, 1.55, px, 2.8, 0);
    pushBox(bk.accent, 1.68, 0.55, 1.68, px, 5.5, 0);
    pushBox(bk.concrete, 1.85, 0.28, 1.85, px, 5.88, 0);
    // Decorative fluted pilaster bands
    pushBox(bk.accent, 0.35, 4.4, 1.68, px - sx * 0.55, 2.8, 0);

    // Gate globe lamps
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.55, 8), mats.steelDark);
    post.position.set(px, 6.25, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), mats.lampBulbDay);
    bulb.position.set(px, 6.65, 0);
    g.add(post, bulb);
    lampBulbs.push(bulb);

    // Swung-open iron gate leaves folded cleanly inside along campus avenue (zero road obstruction!)
    pushBox(bk.steel, 0.12, 2.65, 3.6, sx * (pierX - 0.65), 1.45, -2.25);
    for (let bar = -1.4; bar <= 1.4; bar += 0.46) {
      pushBox(bk.steel, 0.06, 2.85, 0.06, sx * (pierX - 0.65), 1.5, -2.25 + bar);
    }
  }

  // Grand arched overhead lintel portal spanning across the 8.4m opening (bottom at y = 4.6m)
  const beamSpan = pierX * 2 + 1.8;
  pushBox(bk.concrete, beamSpan, 0.65, 1.65, 0, 5.05, 0);
  pushBox(bk.accent, beamSpan + 0.4, 0.45, 1.85, 0, 5.55, 0);
  pushBox(bk.wall, 9.2, 1.35, 1.1, 0, 6.35, 0);
  pushBox(bk.accent, 9.6, 0.25, 1.25, 0, 7.1, 0);

  // Guard booth tucked cleanly behind east pier (remember local +Z faces North, local -Z is inside campus)
  pushBox(bk.wall, 2.8, 2.85, 2.6, pierX + 2.35, 1.42, -1.6);
  pushBox(bk.accent, 3.2, 0.24, 3.0, pierX + 2.35, 2.95, -1.6);
  pushBox(bk.glass, 1.6, 1.15, 0.1, pierX + 2.35, 1.75, -0.32);

  flushBucket(bk.wall, creamMat, g);
  flushBucket(bk.concrete, mats.concrete, g);
  flushBucket(bk.accent, maroonMat, g);
  flushBucket(bk.steel, mats.steelDark, g);

  // Bilingual College Name Board on both North (+Z) & South (-Z) faces of the overhead arch
  addSignMesh(
    g,
    'BRINDABAN GOVT. COLLEGE · ESTD. 1931',
    'বৃন্দাবন সরকারি কলেজ · হবিগঞ্জ',
    '#7f1d1d',
    8.6,
    6.35,
    0.66,
    1.28
  );
  const backSign = new THREE.Mesh(
    new THREE.BoxGeometry(8.6, 1.28, 0.2),
    new THREE.MeshStandardMaterial({
      map: getCampusSignTexture('BRINDABAN GOVT. COLLEGE · ESTD. 1931', 'WELCOME TO CAMPUS', '#064e3b'),
      roughness: 0.4,
    })
  );
  backSign.position.set(0, 6.35, -0.66);
  g.add(backSign);

  // Register ONLY the left/right gate piers + guard booth as colliders so the 8.4m portal is open!
  const gateDummyDef: BuildingDef = {
    id: BRINDABAN_MAIN_GATE.id,
    name: BRINDABAN_MAIN_GATE.name,
    district: 'Brindaban Campus',
    ward: 4,
    category: 'school',
    provenance: 'verified_landmark',
    x: BRINDABAN_MAIN_GATE.x,
    z: BRINDABAN_MAIN_GATE.z,
    width: 2,
    depth: 2,
    floors: 1,
    rotationY: 0,
    color: '#efe6d8',
    roofType: 'civic_arch',
    verifiedModel: true,
  };
  const cos = Math.cos(BRINDABAN_MAIN_GATE.yaw);
  const sin = Math.sin(BRINDABAN_MAIN_GATE.yaw);
  const toWorld = (lx: number, lz: number) => ({
    x: BRINDABAN_MAIN_GATE.x + lx * cos + lz * sin,
    z: BRINDABAN_MAIN_GATE.z - lx * sin + lz * cos,
  });

  const pL = toWorld(-pierX, 0);
  const pR = toWorld(pierX, 0);
  const booth = toWorld(pierX + 2.35, -1.6);

  const colliders: BuildingCollider[] = [
    { x: pL.x, z: pL.z, halfW: 0.95, halfD: 0.95, rotY: 0, def: gateDummyDef },
    { x: pR.x, z: pR.z, halfW: 0.95, halfD: 0.95, rotY: 0, def: gateDummyDef },
    { x: booth.x, z: booth.z, halfW: 1.5, halfD: 1.4, rotY: 0, def: gateDummyDef },
  ];

  return { group: g, colliders };
}

/**
 * Continuous Masonry & Grille Boundary Wall enclosing the ~6.27-acre campus
 * with clean open portals at Main Gate (8.4m) and East Back-Road Gate (4.4m).
 */
export function createBrindabanCampusBoundaryWalls(
  mats: MaterialLibrary
): { group: THREE.Group; colliders: BuildingCollider[] } {
  const group = new THREE.Group();
  const bk = makeCampusBuckets();
  const colliders: BuildingCollider[] = [];

  const wallDummyDef: BuildingDef = {
    id: 'campus-boundary-wall',
    name: 'Brindaban College Boundary Wall',
    district: 'Brindaban Campus',
    ward: 4,
    category: 'school',
    provenance: 'master_plan_corridor',
    x: -230,
    z: 410,
    width: 1,
    depth: 1,
    floors: 1,
    rotationY: 0,
    color: '#e6d8c5',
    roofType: 'flat_tank',
    verifiedModel: true,
  };

  for (const seg of BRINDABAN_BOUNDARY_SEGMENTS) {
    const gy = getGroundHeightAt(seg.cx, seg.cz);
    // Lower brick-and-plaster masonry wall
    pushBox(bk.wall, seg.thickness, 1.75, seg.length, seg.cx, gy + 0.68, seg.cz, 0, seg.yaw, 0);
    // Concrete coping sill
    pushBox(bk.concrete, seg.thickness + 0.14, 0.14, seg.length + 0.1, seg.cx, gy + 1.6, seg.cz, 0, seg.yaw, 0);
    // Upper decorative steel security grille strip
    pushBox(bk.steel, 0.08, 0.55, seg.length, seg.cx, gy + 1.94, seg.cz, 0, seg.yaw, 0);

    // Masonry pilasters spaced every 9m along each wall segment
    const ux = Math.sin(seg.yaw);
    const uz = Math.cos(seg.yaw);
    const pillarCount = Math.max(2, Math.floor(seg.length / 9) + 1);
    for (let i = 0; i < pillarCount; i++) {
      const frac = pillarCount === 1 ? 0 : i / (pillarCount - 1) - 0.5;
      const px = seg.cx + ux * frac * seg.length;
      const pz = seg.cz + uz * frac * seg.length;
      const pgy = getGroundHeightAt(px, pz);
      pushBox(bk.accent, 0.62, 2.55, 0.62, px, pgy + 1.08, pz, 0, seg.yaw, 0);
      pushBox(bk.concrete, 0.76, 0.16, 0.76, px, pgy + 2.4, pz, 0, seg.yaw, 0);
    }

    // OBB collider for exact diagonal boundary collision (keeps walkable gates clear!)
    const cosR = Math.abs(Math.cos(seg.yaw));
    const sinR = Math.abs(Math.sin(seg.yaw));
    colliders.push({
      x: seg.cx,
      z: seg.cz,
      halfW: (seg.thickness * cosR + seg.length * sinR) * 0.5 + 0.25,
      halfD: (seg.thickness * sinR + seg.length * cosR) * 0.5 + 0.25,
      rotY: seg.yaw,
      isObb: true,
      localHalfW: seg.thickness * 0.5 + 0.25,
      localHalfD: seg.length * 0.5 + 0.1,
      maxY: 2.35,
      def: wallDummyDef,
    });
  }

  // East Back-Road Pedestrian Gate flanking pillars
  const eg = BRINDABAN_EAST_GATE;
  const egy = getGroundHeightAt(eg.x, eg.z);
  const rx = Math.cos(eg.yaw);
  const rz = -Math.sin(eg.yaw);
  for (const s of [-1, 1] as const) {
    const px = eg.x + rx * s * (eg.openingWidth * 0.5 + 0.35);
    const pz = eg.z + rz * s * (eg.openingWidth * 0.5 + 0.35);
    pushBox(bk.accent, 0.85, 2.95, 0.85, px, egy + 1.48, pz, 0, eg.yaw, 0);
    pushBox(bk.concrete, 1.02, 0.2, 1.02, px, egy + 3.02, pz, 0, eg.yaw, 0);
  }

  flushBucket(bk.wall, getColorMat('#ebe0d0', 0.85, 0.02), group);
  flushBucket(bk.concrete, mats.concrete, group);
  flushBucket(bk.accent, getColorMat('#881337', 0.7, 0.08), group);
  flushBucket(bk.steel, getColorMat('#065f46', 0.5, 0.45), group);

  return { group, colliders };
}

/**
 * Campus Environment: Internal asphalt roads, brick walkways, manicured central quadrangle lawn,
 * instanced flower beds, courtyard benches, campus lamps, drainage curbs & shade trees.
 */
export function createBrindabanCampusEnvironment(
  mats: MaterialLibrary,
  textures: ProceduralTextures,
  lampBulbs: THREE.Mesh[],
  instancedShadowCasters: THREE.InstancedMesh[]
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'brindaban-campus-environment';

  const roadGeos: THREE.BufferGeometry[] = [];
  const walkGeos: THREE.BufferGeometry[] = [];
  const curbGeos: THREE.BufferGeometry[] = [];

  for (const r of BRINDABAN_INTERNAL_ROADS) {
    const dx = r.x2 - r.x1;
    const dz = r.z2 - r.z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const yaw = Math.atan2(dx, dz);
    const cx = (r.x1 + r.x2) * 0.5;
    const cz = (r.z1 + r.z2) * 0.5;

    const g = new THREE.PlaneGeometry(r.width, len + 2.2);
    g.rotateX(-Math.PI / 2);
    g.rotateY(yaw);
    g.translate(cx, CAMPUS_ROAD_SURFACE_Y, cz);
    roadGeos.push(g);

    // Concrete drainage curbs flanking internal campus road
    const dirX = dx / len;
    const dirZ = dz / len;
    const rightX = -dirZ;
    const rightZ = dirX;
    for (const s of [-1, 1] as const) {
      const curb = new THREE.BoxGeometry(0.32, 0.14, len);
      curb.rotateY(yaw);
      curb.translate(cx + rightX * s * (r.width * 0.5 + 0.18), 0.16, cz + rightZ * s * (r.width * 0.5 + 0.18));
      curbGeos.push(curb);
    }
  }

  for (const w of BRINDABAN_WALKWAYS) {
    const dx = w.x2 - w.x1;
    const dz = w.z2 - w.z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const yaw = Math.atan2(dx, dz);
    const cx = (w.x1 + w.x2) * 0.5;
    const cz = (w.z1 + w.z2) * 0.5;

    const g = new THREE.BoxGeometry(w.width, 0.12, len + 1.0);
    g.rotateY(yaw);
    g.translate(cx, CAMPUS_WALKWAY_SURFACE_Y - 0.06, cz);
    walkGeos.push(g);
  }

  // Shaheed Minar ceremonial forecourt apron
  const minarApron = new THREE.BoxGeometry(13, 0.12, 10);
  minarApron.translate(-261, CAMPUS_MINAR_APRON_Y - 0.06, 369);
  walkGeos.push(minarApron);

  flushBucket(roadGeos, mats.asphaltSecondary, group, false, true);
  flushBucket(walkGeos, mats.sidewalk, group, false, true);
  flushBucket(curbGeos, mats.concrete, group, false, true);

  // Natural Campus Pond (College Pukur) & Stepped North Ghat in Southern Grounds
  const pondWater = new THREE.Mesh(
    new THREE.PlaneGeometry(BRINDABAN_CAMPUS_POND.width, BRINDABAN_CAMPUS_POND.depth, 8, 6),
    mats.pondWater
  );
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.set(BRINDABAN_CAMPUS_POND.x, 0.025, BRINDABAN_CAMPUS_POND.z);
  pondWater.receiveShadow = true;
  pondWater.castShadow = false;
  group.add(pondWater);

  const pondCurbGeos: THREE.BufferGeometry[] = [];
  const pw = BRINDABAN_CAMPUS_POND.width;
  const pd = BRINDABAN_CAMPUS_POND.depth;
  const px = BRINDABAN_CAMPUS_POND.x;
  const pz = BRINDABAN_CAMPUS_POND.z;
  const curbN = new THREE.BoxGeometry(pw + 1.4, 0.34, 0.75);
  curbN.translate(px, 0.14, pz - pd * 0.5 - 0.38);
  const curbS = curbN.clone();
  curbS.translate(0, 0, pd + 0.76);
  const curbW = new THREE.BoxGeometry(0.75, 0.34, pd + 0.8);
  curbW.translate(px - pw * 0.5 - 0.38, 0.14, pz);
  const curbE = curbW.clone();
  curbE.translate(pw + 0.76, 0, 0);
  pondCurbGeos.push(curbN, curbS, curbW, curbE);
  for (let st = 0; st < 4; st++) {
    const ghatStep = new THREE.BoxGeometry(5.2, 0.14, 0.65);
    ghatStep.translate(px, 0.24 - st * 0.06, pz - pd * 0.5 - 0.25 + st * 0.58);
    pondCurbGeos.push(ghatStep);
  }
  flushBucket(pondCurbGeos, mats.concrete, group, true, true);

  // Manicured Quadrangle Emerald Lawns with brick perimeter curbs
  const lawnMat = getColorMat('#2e6f34', 0.94, 0.0);
  const lawnGeos: THREE.BufferGeometry[] = [];
  const brickEdgeGeos: THREE.BufferGeometry[] = [];
  for (const lw of BRINDABAN_CAMPUS_LAWNS) {
    const lg = new THREE.BoxGeometry(lw.w, 0.1, lw.d);
    lg.translate(lw.x, CAMPUS_LAWN_SURFACE_Y - 0.05, lw.z);
    lawnGeos.push(lg);

    const bN = new THREE.BoxGeometry(lw.w + 0.5, 0.22, 0.28);
    bN.translate(lw.x, 0.12, lw.z - lw.d * 0.5);
    const bS = bN.clone();
    bS.translate(0, 0, lw.d);
    const bW = new THREE.BoxGeometry(0.28, 0.22, lw.d + 0.5);
    bW.translate(lw.x - lw.w * 0.5, 0.12, lw.z);
    const bE = bW.clone();
    bE.translate(lw.w, 0, 0);
    brickEdgeGeos.push(bN, bS, bW, bE);
  }
  flushBucket(lawnGeos, lawnMat, group, false, true);
  flushBucket(brickEdgeGeos, mats.terracottaBrick, group, true, true);

  // Instanced Campus Flower Beds (brick planter + foliage + vibrant blossoms)
  const dummy = new THREE.Object3D();
  if (BRINDABAN_FLOWER_BEDS.length > 0) {
    const planterInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(4.2, 0.34, 1.35),
      mats.terracottaBrick,
      BRINDABAN_FLOWER_BEDS.length
    );
    const shrubInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(3.9, 0.32, 1.05),
      getColorMat('#166534', 0.9, 0.0),
      BRINDABAN_FLOWER_BEDS.length
    );
    const bloomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
    const bloomInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.24, 0),
      bloomMat,
      BRINDABAN_FLOWER_BEDS.length * 6
    );
    const colTmp = new THREE.Color();
    const flowerHex = [0xf59e0b, 0xef4444, 0xec4899, 0xfbbf24, 0xf43f5e, 0xf97316];

    BRINDABAN_FLOWER_BEDS.forEach((fb, idx) => {
      const gy = getGroundHeightAt(fb.x, fb.z);
      dummy.position.set(fb.x, gy + 0.18, fb.z);
      dummy.rotation.set(0, fb.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      planterInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(fb.x, gy + 0.42, fb.z);
      dummy.updateMatrix();
      shrubInst.setMatrixAt(idx, dummy.matrix);

      const cos = Math.cos(fb.yaw);
      const sin = Math.sin(fb.yaw);
      for (let k = 0; k < 6; k++) {
        const lx = -1.5 + k * 0.6;
        const lz = k % 2 === 0 ? -0.18 : 0.18;
        dummy.position.set(fb.x + lx * cos + lz * sin, gy + 0.64, fb.z - lx * sin + lz * cos);
        dummy.rotation.set(0, k * 0.8, 0);
        dummy.scale.set(1, 0.85, 1);
        dummy.updateMatrix();
        const bIdx = idx * 6 + k;
        bloomInst.setMatrixAt(bIdx, dummy.matrix);
        colTmp.setHex(flowerHex[(idx + k) % flowerHex.length]);
        bloomInst.setColorAt(bIdx, colTmp);
      }
    });
    planterInst.instanceMatrix.needsUpdate = true;
    shrubInst.instanceMatrix.needsUpdate = true;
    bloomInst.instanceMatrix.needsUpdate = true;
    if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
    planterInst.computeBoundingSphere();
    shrubInst.computeBoundingSphere();
    bloomInst.computeBoundingSphere();
    group.add(planterInst, shrubInst, bloomInst);
  }

  // Instanced Campus Benches
  if (BRINDABAN_CAMPUS_BENCHES.length > 0) {
    const seatInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.1, 0.55), mats.wood, BRINDABAN_CAMPUS_BENCHES.length);
    const backInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.44, 0.08), mats.wood, BRINDABAN_CAMPUS_BENCHES.length);
    const legInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.45, 0.48), mats.steelDark, BRINDABAN_CAMPUS_BENCHES.length);
    BRINDABAN_CAMPUS_BENCHES.forEach((bn, idx) => {
      const gy = getGroundHeightAt(bn.x, bn.z);
      dummy.position.set(bn.x, gy + 0.48, bn.z);
      dummy.rotation.set(0, bn.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      seatInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(bn.x, gy + 0.24, bn.z);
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
    group.add(seatInst, backInst, legInst);
  }

  // Campus Decorative Lamps (connected to day/night lampBulbs array)
  const poleMat = getColorMat('#334155', 0.48, 0.65);
  BRINDABAN_CAMPUS_LAMPS.forEach(([lx, lz, rot]) => {
    const gy = getGroundHeightAt(lx, lz);
    const lg = new THREE.Group();
    lg.position.set(lx, gy, lz);
    lg.rotation.y = rot;

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 4.8, 8), poleMat);
    mast.position.y = 2.4;
    mast.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.1), poleMat);
    arm.position.set(0, 4.72, 0.48);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), mats.lampBulbDay);
    bulb.position.set(0, 4.65, 1.0);
    lg.add(mast, arm, bulb);
    lampBulbs.push(bulb);
    group.add(lg);
  });

  // Campus Curated Shade Trees & Palms (Instanced for Mobile Performance)
  const broadleaf = BRINDABAN_CAMPUS_TREES.filter((t) => !t.palm);
  const palms = BRINDABAN_CAMPUS_TREES.filter((t) => t.palm);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4033,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.94,
  });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2a6a35, roughness: 0.88 });

  if (broadleaf.length > 0) {
    const trInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.42, 4.2, 8), trunkMat, broadleaf.length);
    const crInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.4, 1), leafMat, broadleaf.length);
    crInst.castShadow = true;
    crInst.receiveShadow = true;
    instancedShadowCasters.push(crInst);
    broadleaf.forEach((tp, idx) => {
      const gy = getGroundHeightAt(tp.x, tp.z);
      dummy.position.set(tp.x, gy + 2.0 * tp.scale, tp.z);
      dummy.scale.set(tp.scale, tp.scale, tp.scale);
      dummy.rotation.set(0, idx * 1.1, 0);
      dummy.updateMatrix();
      trInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tp.x, gy + 4.8 * tp.scale, tp.z);
      dummy.scale.set(tp.scale * 1.15, tp.scale * 0.9, tp.scale * 1.15);
      dummy.updateMatrix();
      crInst.setMatrixAt(idx, dummy.matrix);
    });
    trInst.instanceMatrix.needsUpdate = true;
    crInst.instanceMatrix.needsUpdate = true;
    trInst.computeBoundingSphere();
    crInst.computeBoundingSphere();
    group.add(trInst, crInst);
  }

  if (palms.length > 0) {
    const frondParts: THREE.BufferGeometry[] = [];
    for (let f = 0; f < 9; f++) {
      const yaw = (f / 9) * Math.PI * 2 + (f % 2) * 0.14;
      const pitch = f % 2 === 0 ? 0.28 : 0.48;
      const stalk = new THREE.BoxGeometry(0.32, 0.08, 1.7);
      stalk.translate(0, 0.1, 0.85);
      stalk.rotateX(pitch - 0.35);
      stalk.rotateY(yaw);
      frondParts.push(stalk.toNonIndexed());
      stalk.dispose();

      const blade = new THREE.ConeGeometry(0.42, 2.05, 4);
      blade.scale(1.1, 1.0, 0.25);
      blade.rotateX(Math.PI / 2 + 0.45);
      blade.translate(0, -0.32, 2.3);
      blade.rotateY(yaw);
      frondParts.push(blade.toNonIndexed());
      blade.dispose();
    }
    const palmCrownGeo = mergeGeometries(frondParts, false) ?? new THREE.IcosahedronGeometry(2.2, 1);
    frondParts.forEach((p) => p.dispose());

    const pTrInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.28, 7.2, 7), trunkMat, palms.length);
    const pCrInst = new THREE.InstancedMesh(palmCrownGeo, leafMat, palms.length);
    pCrInst.castShadow = true;
    instancedShadowCasters.push(pCrInst);
    palms.forEach((tp, idx) => {
      const gy = getGroundHeightAt(tp.x, tp.z);
      dummy.position.set(tp.x, gy + 3.5 * tp.scale, tp.z);
      dummy.scale.set(tp.scale, tp.scale, tp.scale);
      dummy.rotation.set(0, idx * 0.8, 0);
      dummy.updateMatrix();
      pTrInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tp.x, gy + 7.1 * tp.scale, tp.z);
      dummy.scale.set(tp.scale * 1.05, tp.scale, tp.scale * 1.05);
      dummy.updateMatrix();
      pCrInst.setMatrixAt(idx, dummy.matrix);
    });
    pTrInst.instanceMatrix.needsUpdate = true;
    pCrInst.instanceMatrix.needsUpdate = true;
    pTrInst.computeBoundingSphere();
    pCrInst.computeBoundingSphere();
    group.add(pTrInst, pCrInst);
  }

  return group;
}

/**
 * Mature Campus Banyan Tree (Bot Gach) situated strictly INSIDE BRINDABAN_CAMPUS_BOUNDARY
 * with flared root buttresses, hanging aerial prop roots, gnarled limbs, brick ring seating & multi-tier canopy.
 */
export function createCampusBanyanTreeMesh(
  mats: MaterialLibrary,
  textures: ProceduralTextures
): { group: THREE.Group; collider: BuildingCollider } {
  const group = new THREE.Group();
  const gy = getGroundHeightAt(BRINDABAN_CAMPUS_BANYAN.x, BRINDABAN_CAMPUS_BANYAN.z);
  group.position.set(BRINDABAN_CAMPUS_BANYAN.x, gy, BRINDABAN_CAMPUS_BANYAN.z);

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x563929,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(0.58, 0.58),
    roughness: 0.94,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x225a2c,
    roughness: 0.88,
  });

  // Low brick root border ring & shaded concrete seat blocks (flush on ground y=0)
  const brickRing = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.28, 0.46, 8), mats.terracottaBrick);
  brickRing.position.y = 0.23;
  brickRing.receiveShadow = true;
  brickRing.castShadow = true;
  group.add(brickRing);

  const soilDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 1.9, 0.14, 8),
    getColorMat('#4a3a2a', 0.96, 0.0)
  );
  soilDisc.position.y = 0.45;
  soilDisc.receiveShadow = true;
  group.add(soilDisc);

  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((rot) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.42, 0.5), mats.concrete);
    bench.position.set(Math.sin(rot) * 2.45, 0.21, Math.cos(rot) * 2.45);
    bench.rotation.y = rot;
    bench.castShadow = true;
    bench.receiveShadow = true;
    group.add(bench);
  });

  // Flared central trunk & gnarled surface buttress roots reaching ground (y=0)
  const barkGeos: THREE.BufferGeometry[] = [];
  pushCyl(barkGeos, 0.62, 1.02, 4.6, 10, 0, 2.25, 0);

  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.2;
    // Root buttress sloping down to ground level inside brick ring
    pushCyl(
      barkGeos,
      0.16,
      0.34,
      1.7,
      7,
      Math.cos(ang) * 0.95,
      0.72,
      Math.sin(ang) * 0.95,
      Math.sin(ang) * 0.58,
      0,
      -Math.cos(ang) * 0.58
    );
    // Spreading gnarled banyan boughs
    pushCyl(
      barkGeos,
      0.24,
      0.42,
      4.3,
      8,
      Math.cos(ang) * 1.45,
      4.55,
      Math.sin(ang) * 1.45,
      Math.sin(ang) * 0.62,
      0,
      -Math.cos(ang) * 0.62
    );
  }

  // Hanging aerial banyan prop roots descending into brick ring / ground (flush y=0)
  for (let i = 0; i < 11; i++) {
    const ang = (i / 11) * Math.PI * 2 + 0.15;
    const rad = 1.35 + (i % 3) * 0.24;
    const h = 4.5 + (i % 2) * 0.55;
    pushCyl(
      barkGeos,
      0.045,
      0.075,
      h,
      6,
      Math.cos(ang) * rad,
      h * 0.5,
      Math.sin(ang) * rad,
      Math.sin(ang) * 0.04,
      0,
      -Math.cos(ang) * 0.04
    );
  }
  flushBucket(barkGeos, barkMat, group, true, true);

  // Rich multi-tier organic banyan leaf canopy (~10.5m diameter)
  const canopyGeos: THREE.BufferGeometry[] = [];
  const lobes: [number, number, number, number, number, number][] = [
    [0, 6.4, 0, 3.6, 2.0, 3.6],
    [2.3, 5.8, 1.35, 2.5, 1.65, 2.5],
    [-2.4, 5.9, -1.15, 2.6, 1.7, 2.5],
    [1.15, 6.0, -2.25, 2.45, 1.6, 2.45],
    [-1.4, 5.7, 2.25, 2.5, 1.65, 2.5],
    [2.75, 5.4, -0.7, 2.0, 1.4, 2.0],
    [-2.75, 5.45, 0.85, 2.05, 1.45, 2.05],
    [0.2, 7.65, 0.15, 2.75, 1.55, 2.75],
    [-0.85, 7.2, -0.75, 2.1, 1.35, 2.1],
  ];
  lobes.forEach(([lx, ly, lz, sx, sy, sz]) => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    pushGeo(canopyGeos, g, lx, ly, lz, 0, 0, 0, sx, sy, sz);
    g.dispose();
  });
  flushBucket(canopyGeos, canopyMat, group, true, true);

  const banyanDef: BuildingDef = {
    id: 'campus-banyan-tree',
    name: 'Bot Gach (Campus Banyan Tree)',
    district: 'Brindaban Campus',
    ward: 4,
    category: 'government',
    provenance: 'master_plan_corridor',
    x: BRINDABAN_CAMPUS_BANYAN.x,
    z: BRINDABAN_CAMPUS_BANYAN.z,
    width: BRINDABAN_CAMPUS_BANYAN.colliderRadius * 2,
    depth: BRINDABAN_CAMPUS_BANYAN.colliderRadius * 2,
    floors: 1,
    rotationY: 0,
    color: '#225a2c',
    roofType: 'flat_tank',
    verifiedModel: true,
  };

  return {
    group,
    collider: {
      x: BRINDABAN_CAMPUS_BANYAN.x,
      z: BRINDABAN_CAMPUS_BANYAN.z,
      halfW: BRINDABAN_CAMPUS_BANYAN.colliderRadius,
      halfD: BRINDABAN_CAMPUS_BANYAN.colliderRadius,
      rotY: 0,
      maxY: 8.5,
      def: banyanDef,
    },
  };
}
