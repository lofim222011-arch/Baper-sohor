import * as THREE from 'three';
import { MaterialLibrary } from '../materials';
import {
  CharacterAccessory,
  CharacterCustomization,
  CharacterHairStyle,
  CharacterOutfit,
} from '../types';

export type HumanStyleVariant = 'casual' | 'panjabi' | 'traditional' | 'college' | 'blazer';

export interface CharacterMotionInput {
  speed: number; // actual horizontal displacement speed in m/s
  maxRunSpeed: number; // e.g. 9.6
  grounded: boolean;
  velY: number;
  turnDelta: number; // radians/sec angular turning velocity
  isRunning: boolean;
  isSeated: boolean;
  isShowcase?: boolean;
}

interface SkeletonBones {
  hips: THREE.Bone;
  spine: THREE.Bone;
  chest: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  lShoulder: THREE.Bone;
  lUpperArm: THREE.Bone;
  lForearm: THREE.Bone;
  lHand: THREE.Bone;
  rShoulder: THREE.Bone;
  rUpperArm: THREE.Bone;
  rForearm: THREE.Bone;
  rHand: THREE.Bone;
  lThigh: THREE.Bone;
  lShin: THREE.Bone;
  lFoot: THREE.Bone;
  rThigh: THREE.Bone;
  rShin: THREE.Bone;
  rFoot: THREE.Bone;
}

export interface ArticulatedHuman {
  group: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: SkeletonBones;
  mixer: THREE.AnimationMixer;
  eyelids?: [THREE.Mesh, THREE.Mesh];
  // Backwards-compatible aliases pointing to Bone / Group nodes
  pelvis: THREE.Object3D;
  spine: THREE.Object3D;
  torso: THREE.Object3D;
  neck: THREE.Object3D;
  head: THREE.Object3D;
  leftArm: THREE.Object3D;
  leftElbow: THREE.Object3D;
  rightArm: THREE.Object3D;
  rightElbow: THREE.Object3D;
  leftLeg: THREE.Object3D;
  leftKnee: THREE.Object3D;
  rightLeg: THREE.Object3D;
  rightKnee: THREE.Object3D;
  animState: {
    cycle: number;
    idlePhase: number;
    blinkTimer: number;
    walkWeight: number;
    runWeight: number;
    airWeight: number;
    landImpulse: number;
    wasGrounded: boolean;
    stopSettle: number;
    startImpulse: number;
    prevSpeed: number;
    bankAngle: number;
  };
  disposeCustom?: () => void;
}

// Bone Index Constants (matches createSkeletonBones order)
const B_HIPS = 0;
const B_SPINE = 1;
const B_CHEST = 2;
const B_NECK = 3;
const B_HEAD = 4;
const B_L_SHOULDER = 5;
const B_L_UPPER_ARM = 6;
const B_L_FOREARM = 7;
const B_L_HAND = 8;
const B_R_SHOULDER = 9;
const B_R_UPPER_ARM = 10;
const B_R_FOREARM = 11;
const B_R_HAND = 12;
const B_L_THIGH = 13;
const B_L_SHIN = 14;
const B_L_FOOT = 15;
const B_R_THIGH = 16;
const B_R_SHIN = 17;
const B_R_FOOT = 18;

interface RingProfile {
  y: number;
  rx: number;
  rz: number;
  cx?: number;
  cz?: number;
  bones: [number, number, number, number];
  weights: [number, number, number, number];
}

/**
 * Builds an anatomically sculpted, welded skinned loft geometry with smooth dual/quad bone weights
 * and proper vertex normals + UVs. Zero blocky seams when limbs articulate.
 */
function buildSkinnedLoft(
  rings: RingProfile[],
  radialSegs: number,
  capBottom = true,
  capTop = true
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const ringStride = radialSegs + 1;
  for (let r = 0; r < rings.length; r++) {
    const prof = rings[r];
    const v = r / Math.max(1, rings.length - 1);
    const cx = prof.cx ?? 0;
    const cz = prof.cz ?? 0;

    // Normalize weights safely
    let wSum = prof.weights[0] + prof.weights[1] + prof.weights[2] + prof.weights[3];
    if (wSum <= 0.0001) wSum = 1;
    const nw: [number, number, number, number] = [
      prof.weights[0] / wSum,
      prof.weights[1] / wSum,
      prof.weights[2] / wSum,
      prof.weights[3] / wSum,
    ];

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const px = cx + Math.sin(theta) * prof.rx;
      const pz = cz + Math.cos(theta) * prof.rz;
      positions.push(px, prof.y, pz);
      uvs.push(u, v);
      skinIndices.push(prof.bones[0], prof.bones[1], prof.bones[2], prof.bones[3]);
      skinWeights.push(nw[0], nw[1], nw[2], nw[3]);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    const rowA = r * ringStride;
    const rowB = (r + 1) * ringStride;
    for (let s = 0; s < radialSegs; s++) {
      const a = rowA + s;
      const b = rowA + s + 1;
      const c = rowB + s;
      const d = rowB + s + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  if (capBottom && rings.length > 0) {
    const prof = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(prof.cx ?? 0, prof.y, prof.cz ?? 0);
    uvs.push(0.5, 0);
    skinIndices.push(prof.bones[0], prof.bones[1], prof.bones[2], prof.bones[3]);
    skinWeights.push(prof.weights[0], prof.weights[1], prof.weights[2], prof.weights[3]);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, s + 1, s);
    }
  }

  if (capTop && rings.length > 0) {
    const prof = rings[rings.length - 1];
    const topStart = (rings.length - 1) * ringStride;
    const centerIdx = positions.length / 3;
    positions.push(prof.cx ?? 0, prof.y, prof.cz ?? 0);
    uvs.push(0.5, 1);
    skinIndices.push(prof.bones[0], prof.bones[1], prof.bones[2], prof.bones[3]);
    skinWeights.push(prof.weights[0], prof.weights[1], prof.weights[2], prof.weights[3]);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, topStart + s, topStart + s + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Stamps static single-bone skinIndex/skinWeight attributes onto any rigid attachment BufferGeometry
 * (head features, fingers, shoes, collar, etc.) so it deforms cleanly inside the SkinnedMesh.
 */
function tagGeometryToBone(geo: THREE.BufferGeometry, boneIndex: number): THREE.BufferGeometry {
  const count = geo.attributes.position.count;
  const idx = new Uint16Array(count * 4);
  const wgt = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    idx[i * 4] = boneIndex;
    wgt[i * 4] = 1;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4));
  return geo.index ? geo.toNonIndexed() : geo;
}

function mergeSkinnedParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const valid = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of valid) totalVerts += g.attributes.position.count;

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const sIdx = new Uint16Array(totalVerts * 4);
  const sWgt = new Float32Array(totalVerts * 4);

  let vOffset = 0;
  for (const g of valid) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vOffset * 3);
    norm.set(g.attributes.normal.array as Float32Array, vOffset * 3);
    if (g.attributes.uv) {
      uv.set(g.attributes.uv.array as Float32Array, vOffset * 2);
    }
    sIdx.set(g.attributes.skinIndex.array as Uint16Array, vOffset * 4);
    sWgt.set(g.attributes.skinWeight.array as Float32Array, vOffset * 4);
    vOffset += n;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(sIdx, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(sWgt, 4));
  return out;
}

interface SharedCharacterRigGeos {
  shadowPlane: THREE.PlaneGeometry;
  torsoCasual: THREE.BufferGeometry;
  torsoTunic: THREE.BufferGeometry;
  pantsLegMesh: THREE.BufferGeometry;
  sleeveFullArmMesh: THREE.BufferGeometry;
  sleeveShortUpperMesh: THREE.BufferGeometry;
  bareForearmMesh: THREE.BufferGeometry;
  handsSkinMesh: THREE.BufferGeometry;
  shoesUpperMesh: THREE.BufferGeometry;
  shoesSoleMesh: THREE.BufferGeometry;
  headSkinMesh: THREE.BufferGeometry;
  innerShirtPlacket: THREE.BufferGeometry;
  collarGeo: THREE.BufferGeometry;
  beltGeo: THREE.BufferGeometry;
  lapelsGeo: THREE.BufferGeometry;
  eyeSclera: THREE.SphereGeometry;
  eyelidGeo: THREE.SphereGeometry;
  browGeo: THREE.CapsuleGeometry;
  mouthGeo: THREE.CapsuleGeometry;
  hairShortGeo: THREE.BufferGeometry;
  hairSweptGeo: THREE.BufferGeometry;
  tupiGeo: THREE.BufferGeometry;
  watchGeo: THREE.BufferGeometry;
  backpackGeo: THREE.BufferGeometry;
}

let cachedRigGeos: SharedCharacterRigGeos | null = null;

function buildTorsoLoft(isTunic: boolean): THREE.BufferGeometry {
  // World-space bind coordinates matching bone positions (hips at y=0.90)
  const rings: RingProfile[] = isTunic
    ? [
        { y: 0.72, rx: 0.215, rz: 0.145, bones: [B_HIPS, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 0.85, rx: 0.19, rz: 0.132, bones: [B_HIPS, B_SPINE, 0, 0], weights: [0.85, 0.15, 0, 0] },
        { y: 0.98, rx: 0.172, rz: 0.122, bones: [B_HIPS, B_SPINE, 0, 0], weights: [0.45, 0.55, 0, 0] },
        { y: 1.09, rx: 0.168, rz: 0.118, bones: [B_SPINE, B_CHEST, 0, 0], weights: [0.72, 0.28, 0, 0] },
        { y: 1.21, rx: 0.188, rz: 0.132, cz: 0.008, bones: [B_SPINE, B_CHEST, 0, 0], weights: [0.25, 0.75, 0, 0] },
        { y: 1.33, rx: 0.214, rz: 0.138, cz: 0.01, bones: [B_CHEST, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 1.40, rx: 0.195, rz: 0.115, cz: 0.004, bones: [B_CHEST, B_NECK, 0, 0], weights: [0.9, 0.1, 0, 0] },
        { y: 1.44, rx: 0.072, rz: 0.068, bones: [B_CHEST, B_NECK, 0, 0], weights: [0.6, 0.4, 0, 0] },
      ]
    : [
        { y: 0.93, rx: 0.174, rz: 0.122, bones: [B_HIPS, B_SPINE, 0, 0], weights: [0.75, 0.25, 0, 0] },
        { y: 1.04, rx: 0.164, rz: 0.116, bones: [B_SPINE, B_CHEST, 0, 0], weights: [0.82, 0.18, 0, 0] },
        { y: 1.15, rx: 0.176, rz: 0.124, cz: 0.005, bones: [B_SPINE, B_CHEST, 0, 0], weights: [0.4, 0.6, 0, 0] },
        { y: 1.27, rx: 0.205, rz: 0.136, cz: 0.012, bones: [B_CHEST, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 1.36, rx: 0.216, rz: 0.132, cz: 0.008, bones: [B_CHEST, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 1.41, rx: 0.172, rz: 0.102, cz: 0.004, bones: [B_CHEST, B_NECK, 0, 0], weights: [0.88, 0.12, 0, 0] },
        { y: 1.44, rx: 0.068, rz: 0.064, bones: [B_CHEST, B_NECK, 0, 0], weights: [0.55, 0.45, 0, 0] },
      ];
  return buildSkinnedLoft(rings, 18, true, false);
}

function buildPantsMesh(): THREE.BufferGeometry {
  // Pelvis/Hip seat + both legs continuously weighted across Hips -> Thigh -> Shin -> Foot
  const pelvisLoft = buildSkinnedLoft(
    [
      { y: 0.82, rx: 0.166, rz: 0.116, bones: [B_HIPS, 0, 0, 0], weights: [1, 0, 0, 0] },
      { y: 0.90, rx: 0.174, rz: 0.122, bones: [B_HIPS, 0, 0, 0], weights: [1, 0, 0, 0] },
      { y: 0.96, rx: 0.168, rz: 0.118, bones: [B_HIPS, B_SPINE, 0, 0], weights: [0.82, 0.18, 0, 0] },
    ],
    16,
    true,
    true
  );

  const makeLegLoft = (side: -1 | 1, bThigh: number, bShin: number, bFoot: number) => {
    const cx = side * 0.095;
    // Joint heights: Hip=0.88, Knee=0.45, Ankle=0.06
    return buildSkinnedLoft(
      [
        { y: 0.055, rx: 0.044, rz: 0.048, cx, bones: [bShin, bFoot, 0, 0], weights: [0.5, 0.5, 0, 0] },
        { y: 0.14, rx: 0.05, rz: 0.052, cx, bones: [bShin, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 0.28, rx: 0.062, rz: 0.064, cx, cz: -0.008, bones: [bShin, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 0.40, rx: 0.06, rz: 0.062, cx, bones: [bThigh, bShin, 0, 0], weights: [0.22, 0.78, 0, 0] },
        { y: 0.45, rx: 0.062, rz: 0.064, cx, cz: 0.004, bones: [bThigh, bShin, 0, 0], weights: [0.5, 0.5, 0, 0] },
        { y: 0.51, rx: 0.067, rz: 0.069, cx, bones: [bThigh, bShin, 0, 0], weights: [0.78, 0.22, 0, 0] },
        { y: 0.67, rx: 0.08, rz: 0.084, cx, cz: 0.004, bones: [bThigh, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 0.84, rx: 0.09, rz: 0.094, cx, bones: [B_HIPS, bThigh, 0, 0], weights: [0.35, 0.65, 0, 0] },
        { y: 0.90, rx: 0.092, rz: 0.094, cx, bones: [B_HIPS, bThigh, 0, 0], weights: [0.75, 0.25, 0, 0] },
      ],
      14,
      true,
      true
    );
  };

  return mergeSkinnedParts([
    pelvisLoft,
    makeLegLoft(-1, B_L_THIGH, B_L_SHIN, B_L_FOOT),
    makeLegLoft(1, B_R_THIGH, B_R_SHIN, B_R_FOOT),
  ]);
}

function buildArmGeometries(): {
  fullSleeves: THREE.BufferGeometry;
  shortUpperSleeves: THREE.BufferGeometry;
  bareForearms: THREE.BufferGeometry;
  hands: THREE.BufferGeometry;
} {
  // Arm joint heights: Shoulder=1.35, Elbow=1.08, Wrist=0.83
  const makeSide = (side: -1 | 1, bSh: number, bUp: number, bFo: number, bHa: number) => {
    const cx = side * 0.215;

    const full = buildSkinnedLoft(
      [
        { y: 0.845, rx: 0.04, rz: 0.038, cx, bones: [bFo, bHa, 0, 0], weights: [0.85, 0.15, 0, 0] },
        { y: 0.97, rx: 0.048, rz: 0.046, cx, bones: [bFo, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 1.05, rx: 0.052, rz: 0.05, cx, bones: [bUp, bFo, 0, 0], weights: [0.25, 0.75, 0, 0] },
        { y: 1.08, rx: 0.053, rz: 0.051, cx, bones: [bUp, bFo, 0, 0], weights: [0.5, 0.5, 0, 0] },
        { y: 1.12, rx: 0.055, rz: 0.053, cx, bones: [bUp, bFo, 0, 0], weights: [0.78, 0.22, 0, 0] },
        { y: 1.24, rx: 0.06, rz: 0.058, cx, bones: [bUp, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 1.34, rx: 0.066, rz: 0.064, cx: side * 0.205, bones: [bSh, bUp, 0, 0], weights: [0.45, 0.55, 0, 0] },
        { y: 1.39, rx: 0.056, rz: 0.056, cx: side * 0.168, bones: [B_CHEST, bSh, 0, 0], weights: [0.65, 0.35, 0, 0] },
      ],
      12,
      true,
      true
    );

    const shortUp = buildSkinnedLoft(
      [
        { y: 1.15, rx: 0.058, rz: 0.056, cx, bones: [bUp, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 1.25, rx: 0.062, rz: 0.06, cx, bones: [bUp, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 1.34, rx: 0.067, rz: 0.065, cx: side * 0.205, bones: [bSh, bUp, 0, 0], weights: [0.45, 0.55, 0, 0] },
        { y: 1.39, rx: 0.056, rz: 0.056, cx: side * 0.168, bones: [B_CHEST, bSh, 0, 0], weights: [0.65, 0.35, 0, 0] },
      ],
      12,
      true,
      true
    );

    const bareLo = buildSkinnedLoft(
      [
        { y: 0.835, rx: 0.032, rz: 0.029, cx, bones: [bFo, bHa, 0, 0], weights: [0.7, 0.3, 0, 0] },
        { y: 0.96, rx: 0.042, rz: 0.039, cx, bones: [bFo, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 1.05, rx: 0.044, rz: 0.042, cx, bones: [bUp, bFo, 0, 0], weights: [0.25, 0.75, 0, 0] },
        { y: 1.08, rx: 0.045, rz: 0.043, cx, bones: [bUp, bFo, 0, 0], weights: [0.5, 0.5, 0, 0] },
        { y: 1.12, rx: 0.047, rz: 0.045, cx, bones: [bUp, bFo, 0, 0], weights: [0.8, 0.2, 0, 0] },
        { y: 1.18, rx: 0.05, rz: 0.048, cx, bones: [bUp, 0, 0, 0], weights: [1, 0, 0, 0] },
      ],
      12,
      true,
      true
    );

    // Anatomically sculpted 5-finger hand (palm + 4 sculpted fingers + thumb)
    const handParts: THREE.BufferGeometry[] = [];
    const palm = buildSkinnedLoft(
      [
        { y: 0.755, rx: 0.015, rz: 0.034, cx, bones: [bHa, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 0.80, rx: 0.017, rz: 0.038, cx, bones: [bHa, 0, 0, 0], weights: [1, 0, 0, 0] },
        { y: 0.84, rx: 0.022, rz: 0.03, cx, bones: [bFo, bHa, 0, 0], weights: [0.35, 0.65, 0, 0] },
      ],
      10,
      true,
      true
    );
    handParts.push(palm);

    // 4 sculpted fingers subtly relaxed forward
    const fZOffsets = [-0.024, -0.008, 0.008, 0.024];
    const fLens = [0.052, 0.062, 0.058, 0.046];
    fZOffsets.forEach((fz, fi) => {
      const fg = new THREE.CapsuleGeometry(0.0072, fLens[fi], 3, 6);
      fg.rotateX(0.08);
      fg.translate(cx - side * 0.003, 0.725 - fLens[fi] * 0.2, fz);
      handParts.push(tagGeometryToBone(fg, bHa));
    });
    const thumb = new THREE.CapsuleGeometry(0.0085, 0.034, 3, 6);
    thumb.rotateX(0.48);
    thumb.rotateZ(side * -0.25);
    thumb.translate(cx - side * 0.012, 0.775, 0.042);
    handParts.push(tagGeometryToBone(thumb, bHa));

    return { full, shortUp, bareLo, hand: mergeSkinnedParts(handParts) };
  };

  const L = makeSide(-1, B_L_SHOULDER, B_L_UPPER_ARM, B_L_FOREARM, B_L_HAND);
  const R = makeSide(1, B_R_SHOULDER, B_R_UPPER_ARM, B_R_FOREARM, B_R_HAND);

  return {
    fullSleeves: mergeSkinnedParts([L.full, R.full]),
    shortUpperSleeves: mergeSkinnedParts([L.shortUp, R.shortUp]),
    bareForearms: mergeSkinnedParts([L.bareLo, R.bareLo]),
    hands: mergeSkinnedParts([L.hand, R.hand]),
  };
}

function buildShoesGeometries(): { uppers: THREE.BufferGeometry; soles: THREE.BufferGeometry } {
  const makeFoot = (side: -1 | 1, bFoot: number) => {
    const cx = side * 0.095;
    // Grounded sole resting at y = 0.00 .. 0.032, upper reaching ankle cuff y = 0.085
    const upper = new THREE.CapsuleGeometry(0.048, 0.13, 6, 10);
    upper.scale(1.0, 1.0, 0.74);
    upper.rotateX(Math.PI / 2);
    upper.translate(cx, 0.046, 0.042);

    const ankle = new THREE.CylinderGeometry(0.045, 0.052, 0.05, 10);
    ankle.translate(cx, 0.068, 0.0);

    const sole = new THREE.BoxGeometry(0.102, 0.028, 0.242);
    sole.translate(cx, 0.014, 0.044);

    return {
      upper: mergeSkinnedParts([tagGeometryToBone(upper, bFoot), tagGeometryToBone(ankle, bFoot)]),
      sole: tagGeometryToBone(sole, bFoot),
    };
  };

  const L = makeFoot(-1, B_L_FOOT);
  const R = makeFoot(1, B_R_FOOT);
  return {
    uppers: mergeSkinnedParts([L.upper, R.upper]),
    soles: mergeSkinnedParts([L.sole, R.sole]),
  };
}

function buildHeadSkinGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Smooth sculpted neck joining Chest (1.40) -> Head (1.53)
  const neck = buildSkinnedLoft(
    [
      { y: 1.40, rx: 0.062, rz: 0.06, bones: [B_CHEST, B_NECK, 0, 0], weights: [0.7, 0.3, 0, 0] },
      { y: 1.47, rx: 0.051, rz: 0.052, bones: [B_NECK, 0, 0, 0], weights: [1, 0, 0, 0] },
      { y: 1.54, rx: 0.049, rz: 0.05, bones: [B_NECK, B_HEAD, 0, 0], weights: [0.35, 0.65, 0, 0] },
    ],
    14,
    true,
    true
  );
  parts.push(neck);

  // Sculpted Cranium + Cheekbones + Jawline loft centered around Head pivot (y = 1.62)
  const headLoft = buildSkinnedLoft(
    [
      { y: 1.515, rx: 0.042, rz: 0.044, cz: 0.026, bones: [B_HEAD, 0, 0, 0], weights: [1, 0, 0, 0] }, // chin
      { y: 1.545, rx: 0.072, rz: 0.078, cz: 0.018, bones: [B_HEAD, 0, 0, 0], weights: [1, 0, 0, 0] }, // jaw
      { y: 1.585, rx: 0.09, rz: 0.096, cz: 0.01, bones: [B_HEAD, 0, 0, 0], weights: [1, 0, 0, 0] }, // cheeks
      { y: 1.635, rx: 0.096, rz: 0.105, cz: 0.002, bones: [B_HEAD, 0, 0, 0], weights: [1, 0, 0, 0] }, // brow / temples
      { y: 1.69, rx: 0.092, rz: 0.104, cz: -0.004, bones: [B_HEAD, 0, 0, 0], weights: [1, 0, 0, 0] }, // forehead
      { y: 1.735, rx: 0.068, rz: 0.078, cz: -0.008, bones: [B_HEAD, 0, 0, 0], weights: [1, 0, 0, 0] }, // upper dome
      { y: 1.755, rx: 0.028, rz: 0.032, cz: -0.008, bones: [B_HEAD, 0, 0, 0], weights: [1, 0, 0, 0] }, // crown
    ],
    18,
    true,
    true
  );
  parts.push(headLoft);

  // Sculpted Nose bridge + tip
  const noseBridge = new THREE.CapsuleGeometry(0.011, 0.034, 4, 8);
  noseBridge.rotateX(0.32);
  noseBridge.translate(0, 1.615, 0.102);
  parts.push(tagGeometryToBone(noseBridge, B_HEAD));

  const noseTip = new THREE.SphereGeometry(0.014, 8, 6);
  noseTip.scale(1.08, 0.82, 1.0);
  noseTip.translate(0, 1.594, 0.111);
  parts.push(tagGeometryToBone(noseTip, B_HEAD));

  // Anatomical Ears
  [-1, 1].forEach((side) => {
    const ear = new THREE.SphereGeometry(0.022, 8, 6);
    ear.scale(0.45, 1.25, 0.8);
    ear.translate(side * 0.098, 1.622, -0.005);
    parts.push(tagGeometryToBone(ear, B_HEAD));
  });

  return mergeSkinnedParts(parts);
}

function buildHairGeometries(): { shortHair: THREE.BufferGeometry; sweptHair: THREE.BufferGeometry } {
  const baseCap = new THREE.SphereGeometry(0.104, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  baseCap.scale(0.96, 1.06, 1.05);
  baseCap.rotateX(-0.2);
  baseCap.translate(0, 1.648, -0.012);

  const shortTop = new THREE.SphereGeometry(0.101, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  shortTop.scale(0.95, 1.02, 1.03);
  shortTop.rotateX(-0.16);
  shortTop.translate(0, 1.648, -0.01);

  const fringe = new THREE.CapsuleGeometry(0.025, 0.088, 5, 8);
  fringe.scale(1.0, 1.0, 0.78);
  fringe.rotateZ(Math.PI / 2 - 0.16);
  fringe.translate(0.008, 1.716, 0.062);

  const sideburnL = new THREE.BoxGeometry(0.016, 0.056, 0.028);
  sideburnL.translate(-0.091, 1.645, 0.025);
  const sideburnR = new THREE.BoxGeometry(0.016, 0.056, 0.028);
  sideburnR.translate(0.091, 1.645, 0.025);

  return {
    shortHair: mergeSkinnedParts([
      tagGeometryToBone(shortTop, B_HEAD),
      tagGeometryToBone(sideburnL.clone(), B_HEAD),
      tagGeometryToBone(sideburnR.clone(), B_HEAD),
    ]),
    sweptHair: mergeSkinnedParts([
      tagGeometryToBone(baseCap, B_HEAD),
      tagGeometryToBone(fringe, B_HEAD),
      tagGeometryToBone(sideburnL, B_HEAD),
      tagGeometryToBone(sideburnR, B_HEAD),
    ]),
  };
}

function getSharedRigGeos(): SharedCharacterRigGeos {
  if (cachedRigGeos) return cachedRigGeos;

  const arms = buildArmGeometries();
  const shoes = buildShoesGeometries();
  const hair = buildHairGeometries();

  const collarGeo = new THREE.CylinderGeometry(0.068, 0.082, 0.048, 14);
  collarGeo.translate(0, 1.425, 0.002);

  const beltGeo = new THREE.CylinderGeometry(0.174, 0.174, 0.04, 16);
  beltGeo.scale(1.0, 1.0, 0.72);
  beltGeo.translate(0, 0.945, 0);

  const placketGeo = new THREE.BoxGeometry(0.042, 0.34, 0.02);
  placketGeo.translate(0, 1.24, 0.125);

  const lapelL = new THREE.BoxGeometry(0.05, 0.25, 0.024);
  lapelL.rotateZ(0.16);
  lapelL.translate(-0.052, 1.27, 0.13);
  const lapelR = new THREE.BoxGeometry(0.05, 0.25, 0.024);
  lapelR.rotateZ(-0.16);
  lapelR.translate(0.052, 1.27, 0.13);

  const packMain = new THREE.CapsuleGeometry(0.11, 0.22, 6, 10);
  packMain.scale(1.12, 1.0, 0.62);
  packMain.translate(0, 1.21, -0.175);
  const strapL = new THREE.BoxGeometry(0.032, 0.32, 0.03);
  strapL.translate(-0.115, 1.24, 0.01);
  const strapR = new THREE.BoxGeometry(0.032, 0.32, 0.03);
  strapR.translate(0.115, 1.24, 0.01);

  const watchGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.024, 12);
  watchGeo.translate(-0.215, 0.86, 0);

  const tupiGeo = new THREE.CylinderGeometry(0.098, 0.108, 0.064, 16);
  tupiGeo.translate(0, 1.745, -0.008);

  const eyeSclera = new THREE.SphereGeometry(0.0155, 12, 10);
  eyeSclera.rotateY(-Math.PI / 2);

  const eyelidGeo = new THREE.SphereGeometry(0.0168, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const browGeo = new THREE.CapsuleGeometry(0.0038, 0.026, 3, 6);
  browGeo.rotateZ(Math.PI / 2);
  const mouthGeo = new THREE.CapsuleGeometry(0.0046, 0.028, 3, 6);
  mouthGeo.rotateZ(Math.PI / 2);

  const geos: SharedCharacterRigGeos = {
    shadowPlane: new THREE.PlaneGeometry(1.05, 1.05),
    torsoCasual: buildTorsoLoft(false),
    torsoTunic: buildTorsoLoft(true),
    pantsLegMesh: buildPantsMesh(),
    sleeveFullArmMesh: arms.fullSleeves,
    sleeveShortUpperMesh: arms.shortUpperSleeves,
    bareForearmMesh: arms.bareForearms,
    handsSkinMesh: arms.hands,
    shoesUpperMesh: shoes.uppers,
    shoesSoleMesh: shoes.soles,
    headSkinMesh: buildHeadSkinGeometry(),
    innerShirtPlacket: tagGeometryToBone(placketGeo, B_CHEST),
    collarGeo: tagGeometryToBone(collarGeo, B_CHEST),
    beltGeo: tagGeometryToBone(beltGeo, B_HIPS),
    lapelsGeo: mergeSkinnedParts([tagGeometryToBone(lapelL, B_CHEST), tagGeometryToBone(lapelR, B_CHEST)]),
    eyeSclera,
    eyelidGeo,
    browGeo,
    mouthGeo,
    hairShortGeo: hair.shortHair,
    hairSweptGeo: hair.sweptHair,
    tupiGeo: tagGeometryToBone(tupiGeo, B_HEAD),
    watchGeo: tagGeometryToBone(watchGeo, B_L_FOREARM),
    backpackGeo: mergeSkinnedParts([
      tagGeometryToBone(packMain, B_CHEST),
      tagGeometryToBone(strapL, B_CHEST),
      tagGeometryToBone(strapR, B_CHEST),
    ]),
  };

  cachedRigGeos = geos;
  return geos;
}

function createSkeletonBones(): { rootBone: THREE.Bone; bones: SkeletonBones; list: THREE.Bone[] } {
  const hips = new THREE.Bone();
  hips.position.set(0, 0.9, 0);

  const spine = new THREE.Bone();
  spine.position.set(0, 0.12, 0);
  hips.add(spine);

  const chest = new THREE.Bone();
  chest.position.set(0, 0.19, 0);
  spine.add(chest);

  const neck = new THREE.Bone();
  neck.position.set(0, 0.22, 0);
  chest.add(neck);

  const head = new THREE.Bone();
  head.position.set(0, 0.11, 0);
  neck.add(head);

  const lShoulder = new THREE.Bone();
  lShoulder.position.set(-0.145, 0.15, 0);
  chest.add(lShoulder);

  const lUpperArm = new THREE.Bone();
  lUpperArm.position.set(-0.07, -0.01, 0);
  lShoulder.add(lUpperArm);

  const lForearm = new THREE.Bone();
  lForearm.position.set(0, -0.27, 0);
  lUpperArm.add(lForearm);

  const lHand = new THREE.Bone();
  lHand.position.set(0, -0.25, 0);
  lForearm.add(lHand);

  const rShoulder = new THREE.Bone();
  rShoulder.position.set(0.145, 0.15, 0);
  chest.add(rShoulder);

  const rUpperArm = new THREE.Bone();
  rUpperArm.position.set(0.07, -0.01, 0);
  rShoulder.add(rUpperArm);

  const rForearm = new THREE.Bone();
  rForearm.position.set(0, -0.27, 0);
  rUpperArm.add(rForearm);

  const rHand = new THREE.Bone();
  rHand.position.set(0, -0.25, 0);
  rForearm.add(rHand);

  const lThigh = new THREE.Bone();
  lThigh.position.set(-0.095, -0.02, 0);
  hips.add(lThigh);

  const lShin = new THREE.Bone();
  lShin.position.set(0, -0.43, 0);
  lThigh.add(lShin);

  const lFoot = new THREE.Bone();
  lFoot.position.set(0, -0.39, 0);
  lShin.add(lFoot);

  const rThigh = new THREE.Bone();
  rThigh.position.set(0.095, -0.02, 0);
  hips.add(rThigh);

  const rShin = new THREE.Bone();
  rShin.position.set(0, -0.43, 0);
  rThigh.add(rShin);

  const rFoot = new THREE.Bone();
  rFoot.position.set(0, -0.39, 0);
  rShin.add(rFoot);

  const list = [
    hips,
    spine,
    chest,
    neck,
    head,
    lShoulder,
    lUpperArm,
    lForearm,
    lHand,
    rShoulder,
    rUpperArm,
    rForearm,
    rHand,
    lThigh,
    lShin,
    lFoot,
    rThigh,
    rShin,
    rFoot,
  ];

  return {
    rootBone: hips,
    list,
    bones: {
      hips,
      spine,
      chest,
      neck,
      head,
      lShoulder,
      lUpperArm,
      lForearm,
      lHand,
      rShoulder,
      rUpperArm,
      rForearm,
      rHand,
      lThigh,
      lShin,
      lFoot,
      rThigh,
      rShin,
      rFoot,
    },
  };
}

function buildStdMatParams(
  color: string | number,
  roughness: number,
  metalness: number,
  map?: THREE.Texture,
  normalMap?: THREE.Texture,
  normalScale = 0.25
): THREE.MeshStandardMaterialParameters {
  const params: THREE.MeshStandardMaterialParameters = {
    color,
    roughness,
    metalness,
  };
  if (map) params.map = map;
  if (normalMap) {
    params.normalMap = normalMap;
    params.normalScale = new THREE.Vector2(normalScale, normalScale);
  }
  return params;
}

// Shared NPC material cache to preserve mobile batching
const sharedMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
function getCachedStdMat(
  key: string,
  color: string | number,
  roughness: number,
  metalness = 0.03,
  map?: THREE.Texture,
  normalMap?: THREE.Texture,
  normalScale = 0.25
): THREE.MeshStandardMaterial {
  const fullKey = `${key}:${String(color)}:${roughness}:${metalness}:${Boolean(map)}:${Boolean(normalMap)}`;
  let m = sharedMaterialCache.get(fullKey);
  if (!m) {
    m = new THREE.MeshStandardMaterial(
      buildStdMatParams(color, roughness, metalness, map, normalMap, normalScale)
    );
    sharedMaterialCache.set(fullKey, m);
  }
  return m;
}

export interface CreateHumanOptions {
  shirtColor: string;
  pantsColor: string;
  skinTone?: string;
  variant?: HumanStyleVariant;
  hairStyle?: CharacterHairStyle;
  accessory?: CharacterAccessory;
  withBackpack?: boolean;
  heroDetail?: boolean;
}

export function createArticulatedHuman(
  shirtColor: string,
  pantsColor: string,
  mats: MaterialLibrary,
  withBackpack = false,
  variant: HumanStyleVariant = 'casual',
  options?: Partial<CreateHumanOptions>
): ArticulatedHuman {
  const geos = getSharedRigGeos();
  const group = new THREE.Group();

  const heroDetail = options?.heroDetail ?? false;
  const skinTone = options?.skinTone ?? '#c68963';
  const hairStyle: CharacterHairStyle = options?.hairStyle ?? 'swept';

  const ownedMaterials: THREE.Material[] = [];
  const makeMat = (
    cacheTag: string,
    color: string | number,
    roughness: number,
    metalness = 0.03,
    map?: THREE.Texture,
    normalMap?: THREE.Texture,
    normalScale = 0.22
  ): THREE.MeshStandardMaterial => {
    if (heroDetail) {
      const mat = new THREE.MeshStandardMaterial(
        buildStdMatParams(color, roughness, metalness, map, normalMap, normalScale)
      );
      ownedMaterials.push(mat);
      return mat;
    }
    return getCachedStdMat(cacheTag, color, roughness, metalness, map, normalMap, normalScale);
  };

  const tex = mats.textures;
  const skinMat = makeMat('skin', skinTone, 0.62, 0.02, tex.skinDetail, tex.skinNormal, 0.16);
  const shirtMat = makeMat('shirt', shirtColor, 0.8, 0.03, tex.fabricWeave, tex.fabricNormal, 0.22);
  const innerTeeMat = makeMat('tee', '#f8fafc', 0.84, 0.02, tex.fabricWeave);
  const pantsMat = makeMat('pants', pantsColor, 0.85, 0.03, tex.fabricWeave, tex.fabricNormal, 0.26);
  const hairMat = makeMat('hair', '#18181c', 0.74, 0.06, tex.hairStrand);
  const shoeMat = makeMat('shoe', variant === 'blazer' ? '#1e293b' : '#eef2f6', 0.52, 0.08);
  const soleMat = makeMat('sole', '#0f172a', 0.9, 0.02);
  const lipMat = getCachedStdMat('lip', 0x9b5a4d, 0.62, 0.02);
  const eyeMat = getCachedStdMat('eyeIris', 0xffffff, 0.22, 0.04, tex.eyeIrisMap);
  const goldAccentMat = getCachedStdMat('watchGold', 0xd4af37, 0.24, 0.84);

  // Soft grounded contact shadow
  const shadow = new THREE.Mesh(geos.shadowPlane, mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  // Real Skeleton Rig (19 Bones)
  const { rootBone, list: boneList, bones } = createSkeletonBones();
  group.add(rootBone);
  rootBone.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);

  const attachSkinned = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    castShadow = true
  ): THREE.SkinnedMesh => {
    const sm = new THREE.SkinnedMesh(geo, mat);
    sm.castShadow = castShadow;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    sm.bind(skeleton);
    group.add(sm);
    return sm;
  };

  // Continuous Skinned Body & Tailored Outfit Layers
  const isTunic = variant === 'panjabi' || variant === 'traditional';
  const torsoMesh = attachSkinned(isTunic ? geos.torsoTunic : geos.torsoCasual, shirtMat, true);
  attachSkinned(geos.pantsLegMesh, pantsMat, true);

  const fullSleeveOutfit = variant === 'panjabi' || variant === 'blazer' || variant === 'college';
  if (fullSleeveOutfit) {
    attachSkinned(geos.sleeveFullArmMesh, shirtMat, true);
  } else {
    attachSkinned(geos.sleeveShortUpperMesh, shirtMat, true);
    attachSkinned(geos.bareForearmMesh, skinMat, true);
  }

  attachSkinned(geos.handsSkinMesh, skinMat, true);
  attachSkinned(geos.shoesUpperMesh, variant === 'panjabi' ? soleMat : shoeMat, true);
  if (heroDetail) {
    attachSkinned(geos.shoesSoleMesh, soleMat, false);
  }

  // Collar, Belt, Lapels, Backpack & Watch
  attachSkinned(
    geos.collarGeo,
    variant === 'panjabi' || variant === 'college' ? shirtMat : innerTeeMat,
    false
  );
  if (!isTunic) {
    attachSkinned(geos.beltGeo, mats.rubber, false);
  }
  if (variant === 'college' || variant === 'blazer') {
    attachSkinned(geos.innerShirtPlacket, innerTeeMat, false);
    if (heroDetail) {
      attachSkinned(geos.lapelsGeo, shirtMat, false);
    }
  }
  if (withBackpack) {
    const packMat = makeMat('pack', '#1e293b', 0.64, 0.12, tex.fabricWeave);
    attachSkinned(geos.backpackGeo, packMat, true);
  }
  if (heroDetail) {
    attachSkinned(geos.watchGeo, goldAccentMat, false);
  }

  // Continuous Sculpted Neck & Cranium/Jaw/Nose/Ears + Hair
  attachSkinned(geos.headSkinMesh, skinMat, true);
  attachSkinned(hairStyle === 'short' ? geos.hairShortGeo : geos.hairSweptGeo, hairMat, true);
  if (variant === 'panjabi') {
    attachSkinned(geos.tupiGeo, innerTeeMat, true);
  }

  // Hero Facial Expression Anchors (attached directly to Head bone in local Head coordinates; head pivot is y = 1.54 world)
  let eyelids: [THREE.Mesh, THREE.Mesh] | undefined;
  if (heroDetail) {
    const lEye = new THREE.Mesh(geos.eyeSclera, eyeMat);
    lEye.position.set(-0.032, 0.088, 0.084);
    const rEye = new THREE.Mesh(geos.eyeSclera, eyeMat);
    rEye.position.set(0.032, 0.088, 0.084);

    const lLid = new THREE.Mesh(geos.eyelidGeo, skinMat);
    lLid.position.set(-0.032, 0.089, 0.084);
    lLid.rotation.x = -0.35;
    const rLid = new THREE.Mesh(geos.eyelidGeo, skinMat);
    rLid.position.set(0.032, 0.089, 0.084);
    rLid.rotation.x = -0.35;
    eyelids = [lLid, rLid];

    const lBrow = new THREE.Mesh(geos.browGeo, hairMat);
    lBrow.position.set(-0.034, 0.112, 0.091);
    lBrow.rotation.z = 0.08;
    const rBrow = new THREE.Mesh(geos.browGeo, hairMat);
    rBrow.position.set(0.034, 0.112, 0.091);
    rBrow.rotation.z = -0.08;

    const mouth = new THREE.Mesh(geos.mouthGeo, lipMat);
    mouth.position.set(0, 0.022, 0.09);

    bones.head.add(lEye, rEye, lLid, rLid, lBrow, rBrow, mouth);
  }

  // Optional Unlockable 3D Accessories attached cleanly to skeleton bones
  const accessory: CharacterAccessory = options?.accessory ?? 'none';
  if (heroDetail && accessory !== 'none') {
    const ownedGeos: THREE.BufferGeometry[] = [];
    const track = <T extends THREE.BufferGeometry>(g: T): T => {
      ownedGeos.push(g);
      return g;
    };

    if (accessory === 'sunglasses') {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.72 });
      const lensMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.08, metalness: 0.92 });
      ownedMaterials.push(frameMat, lensMat);
      const sg = new THREE.Group();
      const lLens = new THREE.Mesh(track(new THREE.BoxGeometry(0.044, 0.028, 0.012)), lensMat);
      lLens.position.set(-0.036, 0.088, 0.105);
      const rLens = new THREE.Mesh(track(new THREE.BoxGeometry(0.044, 0.028, 0.012)), lensMat);
      rLens.position.set(0.036, 0.088, 0.105);
      const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(0.026, 0.009, 0.01)), frameMat);
      bridge.position.set(0, 0.092, 0.106);
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.145, 0.008, 0.008)), goldAccentMat);
      bar.position.set(0, 0.101, 0.106);
      sg.add(lLens, rLens, bridge, bar);
      bones.head.add(sg);
    } else if (accessory === 'sun_cap') {
      const capMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.78, metalness: 0.05 });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.4, metalness: 0.5 });
      ownedMaterials.push(capMat, trimMat);
      const cap = new THREE.Group();
      const crown = new THREE.Mesh(track(new THREE.SphereGeometry(0.108, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.54)), capMat);
      crown.position.set(0, 0.118, -0.006);
      const brim = new THREE.Mesh(track(new THREE.BoxGeometry(0.155, 0.012, 0.115)), trimMat);
      brim.position.set(0, 0.116, 0.098);
      brim.rotation.x = 0.08;
      cap.add(crown, brim);
      bones.head.add(cap);
    } else if (accessory === 'golden_scarf') {
      const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.62, metalness: 0.22 });
      ownedMaterials.push(scarfMat);
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.088, 0.022, 8, 18)), scarfMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.22, 0.006);
      const tail = new THREE.Mesh(track(new THREE.BoxGeometry(0.058, 0.22, 0.016)), scarfMat);
      tail.position.set(0.068, 0.11, 0.132);
      tail.rotation.z = -0.14;
      bones.chest.add(ring, tail);
    } else if (accessory === 'tea_cup') {
      const cupMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.08 });
      const teaMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.2, metalness: 0.05 });
      ownedMaterials.push(cupMat, teaMat);
      const cupGroup = new THREE.Group();
      const body = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.028, 0.072, 12)), cupMat);
      const rim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.037, 0.037, 0.012, 12)), goldAccentMat);
      rim.position.y = 0.032;
      const liquid = new THREE.Mesh(track(new THREE.CircleGeometry(0.032, 12)), teaMat);
      liquid.rotation.x = -Math.PI / 2;
      liquid.position.y = 0.034;
      cupGroup.add(body, rim, liquid);
      cupGroup.position.set(0.02, -0.05, 0.055);
      bones.rHand.add(cupGroup);
    } else if (accessory === 'camera') {
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.55 });
      const lensMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.9 });
      ownedMaterials.push(bodyMat, lensMat);
      const camGroup = new THREE.Group();
      const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(0.115, 0.072, 0.058)), bodyMat);
      const lens = new THREE.Mesh(track(new THREE.CylinderGeometry(0.024, 0.028, 0.042, 14)), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, -0.002, 0.04);
      const flash = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.022, 0.024)), goldAccentMat);
      flash.position.set(0.032, 0.042, 0.006);
      camGroup.add(chassis, lens, flash);
      camGroup.position.set(0, 0.06, 0.155);
      bones.chest.add(camGroup);
    }

    const prevDispose = ownedMaterials.length;
    void prevDispose;
    // Track extra accessory geometries for clean disposal when hero swaps
    (group.userData as { extraGeos?: THREE.BufferGeometry[] }).extraGeos = ownedGeos;
  }

  const mixer = new THREE.AnimationMixer(group);

  return {
    group,
    skeleton,
    bones,
    mixer,
    eyelids,
    pelvis: bones.hips,
    spine: bones.spine,
    torso: torsoMesh,
    neck: bones.neck,
    head: bones.head,
    leftArm: bones.lUpperArm,
    leftElbow: bones.lForearm,
    rightArm: bones.rUpperArm,
    rightElbow: bones.rForearm,
    leftLeg: bones.lThigh,
    leftKnee: bones.lShin,
    rightLeg: bones.rThigh,
    rightKnee: bones.rShin,
    animState: {
      cycle: 0,
      idlePhase: Math.random() * Math.PI * 2,
      blinkTimer: 1.5 + Math.random() * 2.5,
      walkWeight: 0,
      runWeight: 0,
      airWeight: 0,
      landImpulse: 0,
      wasGrounded: true,
      stopSettle: 0,
      startImpulse: 0,
      prevSpeed: 0,
      bankAngle: 0,
    },
    disposeCustom: () => {
      mixer.stopAllAction();
      ownedMaterials.forEach((m) => m.dispose());
      const extraGeos = (group.userData as { extraGeos?: THREE.BufferGeometry[] }).extraGeos;
      extraGeos?.forEach((g) => g.dispose());
    },
  };
}

export function mapOutfitToVariant(outfit: CharacterOutfit): HumanStyleVariant {
  if (outfit === 'panjabi' || outfit === 'shohor_boss') return 'panjabi';
  if (outfit === 'college') return 'college';
  if (outfit === 'blazer' || outfit === 'rickshaw_legend') return 'blazer';
  return 'casual';
}

export function buildCustomizedHero(
  custom: CharacterCustomization,
  mats: MaterialLibrary
): ArticulatedHuman {
  const effectiveShirt =
    custom.outfit === 'shohor_boss'
      ? '#111827'
      : custom.outfit === 'rickshaw_legend'
        ? '#ea580c'
        : custom.shirtColor;
  const effectivePants =
    custom.outfit === 'shohor_boss' ? '#d4af37' : custom.pantsColor;

  return createArticulatedHuman(
    effectiveShirt,
    effectivePants,
    mats,
    custom.outfit === 'college' || custom.outfit === 'casual',
    mapOutfitToVariant(custom.outfit),
    {
      skinTone: custom.skinTone,
      hairStyle: custom.hairStyle,
      accessory: custom.accessory ?? 'none',
      heroDetail: true,
    }
  );
}

// Exact shoe sole bounds relative to ankle bone (BoxGeometry(0.102, 0.028, 0.242) centered at y=0.014, z=0.044; ankle at y=0.06)
const SOLE_HALF_X = 0.051;
const SOLE_BOTTOM_REL_Y = -0.06; // 0.000 sole bottom - 0.060 ankle bind Y
const SOLE_HEEL_Z = -0.077; // 0.044 - 0.242 * 0.5
const SOLE_TOE_Z = 0.165; // 0.044 + 0.242 * 0.5
const _mFootRel = new THREE.Matrix4();

function computeLegLowestRelY(
  hips: THREE.Bone,
  thigh: THREE.Bone,
  shin: THREE.Bone,
  foot: THREE.Bone
): number {
  thigh.updateMatrix();
  shin.updateMatrix();
  foot.updateMatrix();
  _mFootRel.multiplyMatrices(hips.matrix, thigh.matrix);
  _mFootRel.multiply(shin.matrix);
  _mFootRel.multiply(foot.matrix);
  const e = _mFootRel.elements;
  const zMin = Math.min(e[9] * SOLE_HEEL_Z, e[9] * SOLE_TOE_Z);
  return e[5] * SOLE_BOTTOM_REL_Y + e[13] - Math.abs(e[1]) * SOLE_HALF_X + zMin;
}

/**
 * Stride-locked skeletal animation controller (Zero Foot-Sliding & Zero Foot-Sinking):
 * - Stride angular rate is mathematically derived from horizontal travel speed and leg swing arc
 * - Ankle pitch articulates heel strike -> flat plant -> toe-off
 * - Exact forward-kinematic sole clearance clamps pelvis Y to keep stance shoe soles flush on ground (y = 0)
 * - Smooth blending between Idle (breathing, weight shift, blink, glance), Walk, Run, Start/Stop inertia,
 *   Corner banking, Jump/Airborne tuck, Landing compression squat, and Seated driving posture
 */
export function updateCharacterAnimation(
  human: ArticulatedHuman,
  dt: number,
  input: CharacterMotionInput
): void {
  const s = human.animState;
  const b = human.bones;
  human.mixer.update(dt);

  // Subtle natural blinking
  if (human.eyelids) {
    s.blinkTimer -= dt;
    let blinkScale = 0.25;
    if (s.blinkTimer <= 0) {
      const blinkProg = Math.abs(s.blinkTimer) / 0.14;
      if (blinkProg < 1) {
        blinkScale = 0.25 + Math.sin(blinkProg * Math.PI) * 0.95;
      } else {
        s.blinkTimer = 2.6 + Math.random() * 3.4;
      }
    }
    human.eyelids[0].scale.y = blinkScale;
    human.eyelids[1].scale.y = blinkScale;
  }

  if (input.isSeated) {
    b.hips.position.set(0, 0.86, 0);
    b.hips.rotation.set(0, 0, 0);
    b.spine.rotation.set(0.06, 0, 0);
    b.chest.rotation.set(0.05, 0, 0);
    b.neck.rotation.set(-0.04, 0, 0);
    b.head.rotation.set(0, 0, 0);

    b.lThigh.rotation.set(-Math.PI * 0.44, 0, 0);
    b.rThigh.rotation.set(-Math.PI * 0.44, 0, 0);
    b.lShin.rotation.set(Math.PI * 0.44, 0, 0);
    b.rShin.rotation.set(Math.PI * 0.44, 0, 0);
    b.lFoot.rotation.set(-0.15, 0, 0);
    b.rFoot.rotation.set(-0.15, 0, 0);

    b.lShoulder.rotation.set(0, 0, 0);
    b.rShoulder.rotation.set(0, 0, 0);
    b.lUpperArm.rotation.set(-Math.PI * 0.28, 0, 0.08);
    b.rUpperArm.rotation.set(-Math.PI * 0.28, 0, -0.08);
    b.lForearm.rotation.set(-0.48, 0, 0);
    b.rForearm.rotation.set(-0.48, 0, 0);
    b.lHand.rotation.set(0, 0, 0);
    b.rHand.rotation.set(0, 0, 0);
    return;
  }

  // Landing compression, start impulse, and stopping inertia settle
  if (!s.wasGrounded && input.grounded) {
    s.landImpulse = 1.0;
  }
  s.wasGrounded = input.grounded;
  s.landImpulse = THREE.MathUtils.damp(s.landImpulse, 0, 10, dt);

  if (s.prevSpeed < 0.45 && input.speed >= 0.45 && input.grounded) {
    s.startImpulse = 0.85;
  }
  s.startImpulse = THREE.MathUtils.damp(s.startImpulse, 0, 9, dt);

  if (s.prevSpeed > 3.0 && input.speed < 0.7 && input.grounded) {
    s.stopSettle = Math.min(1, s.stopSettle + 0.85);
  }
  s.stopSettle = THREE.MathUtils.damp(s.stopSettle, 0, 8, dt);
  s.prevSpeed = input.speed;

  // Target locomotion blend weights
  const speedNorm = THREE.MathUtils.clamp(input.speed / Math.max(1, input.maxRunSpeed), 0, 1);
  const moving = input.speed > 0.22;
  const targetRun = moving && (input.isRunning || speedNorm > 0.62) ? 1 : 0;
  const targetWalk = moving && targetRun === 0 ? THREE.MathUtils.clamp(input.speed / 3.8, 0.15, 1) : 0;
  const targetAir = input.grounded ? 0 : 1;

  s.walkWeight = THREE.MathUtils.damp(s.walkWeight, targetWalk, 11, dt);
  s.runWeight = THREE.MathUtils.damp(s.runWeight, targetRun, 11, dt);
  s.airWeight = THREE.MathUtils.damp(s.airWeight, targetAir, 14, dt);

  const groundMoveWeight = Math.min(1, s.walkWeight + s.runWeight);
  const idleWeight = Math.max(0, (1 - groundMoveWeight) * (1 - s.airWeight));

  // Stride amplitude and exact physical step-length cycle lock (eliminates foot sliding!)
  const strideAmp =
    THREE.MathUtils.lerp(0.52, 0.88, s.runWeight) *
    THREE.MathUtils.clamp(0.45 + groundMoveWeight * 0.55, 0.45, 1);
  const legEffectiveLen = 0.84;
  const halfCycleChord = Math.max(0.28, 2 * legEffectiveLen * Math.sin(Math.max(0.16, strideAmp)) * 0.96);
  const radPerMeter = Math.PI / halfCycleChord;

  s.idlePhase += dt * (input.isShowcase ? 1.85 : 2.15);
  if (input.speed > 0.12 && input.grounded) {
    s.cycle += input.speed * dt * radPerMeter;
  } else if (groundMoveWeight > 0.08 && !input.grounded) {
    s.cycle += dt * 4.5;
  }

  // Smooth cornering bank lean
  const targetBank = THREE.MathUtils.clamp(-input.turnDelta * 0.042, -0.15, 0.15) * groundMoveWeight;
  s.bankAngle = THREE.MathUtils.damp(s.bankAngle, targetBank, 10, dt);

  // 1. Idle Breathing & Subtle Weight Shift
  const idleBreath = Math.sin(s.idlePhase);
  const idleSway = Math.sin(s.idlePhase * 0.5) * 0.025;
  const idleHeadLook = Math.sin(s.idlePhase * 0.42) * (input.isShowcase ? 0.14 : 0.06);

  // 2. Stride Kinematics (sinC positive -> Left leg swings forward [-X rot])
  const sinC = Math.sin(s.cycle);
  const cosC = Math.cos(s.cycle);
  const moveBlend = groundMoveWeight * (1 - s.airWeight);

  // Note: Three.js positive rotation.x tilts distal thigh/limb backward (+Z is forward), so -sinC moves forward!
  const lLegSwing = -sinC * strideAmp;
  const rLegSwing = sinC * strideAmp;

  // Natural knee lift when foot swings forward (cosC > 0 means left leg swinging forward)
  const lKneeFlex = Math.max(0, cosC) * THREE.MathUtils.lerp(0.62, 1.24, s.runWeight) + 0.05;
  const rKneeFlex = Math.max(0, -cosC) * THREE.MathUtils.lerp(0.62, 1.24, s.runWeight) + 0.05;

  // Ankle articulation: dorsiflex heel-strike on forward plant, plantarflex push-off behind hips
  const lAnklePitch = (-cosC * 0.24 - Math.max(0, -sinC) * 0.18) * moveBlend;
  const rAnklePitch = (cosC * 0.24 - Math.max(0, sinC) * 0.18) * moveBlend;

  // Counter-balanced arm swing
  const armAmp = THREE.MathUtils.lerp(0.42, 0.84, s.runWeight) * moveBlend;
  const lArmSwing = sinC * armAmp;
  const rArmSwing = -sinC * armAmp;
  const runElbowBend = THREE.MathUtils.lerp(-0.24, -1.16, s.runWeight);

  // 3. Airborne Jump Pose
  const riseFactor = THREE.MathUtils.clamp(input.velY / 6.5, -1, 1);
  const airLegL = -0.36 - riseFactor * 0.14;
  const airLegR = 0.22 + riseFactor * 0.1;
  const airKneeL = 0.72;
  const airKneeR = 0.38;
  const airArm = -0.52 - riseFactor * 0.24;

  // Athletic knee-absorb squat on landing / deceleration (keeps soles flat & grounded)
  const landThighFlex = -s.landImpulse * 0.36;
  const landKneeFlex = s.landImpulse * 0.7;
  const landFootFlat = -s.landImpulse * 0.34;
  const stopKneeFlex = s.stopSettle * 0.14;

  const lThighX =
    lLegSwing * moveBlend + airLegL * s.airWeight + landThighFlex + s.stopSettle * 0.06;
  const rThighX =
    rLegSwing * moveBlend + airLegR * s.airWeight + landThighFlex - s.stopSettle * 0.06;
  const lShinX =
    lKneeFlex * moveBlend + airKneeL * s.airWeight + landKneeFlex + stopKneeFlex + 0.04 * idleWeight;
  const rShinX =
    rKneeFlex * moveBlend + airKneeR * s.airWeight + landKneeFlex + stopKneeFlex + 0.04 * idleWeight;
  const lFootX = lAnklePitch - s.airWeight * 0.28 + landFootFlat - s.stopSettle * 0.04;
  const rFootX = rAnklePitch - s.airWeight * 0.22 + landFootFlat - s.stopSettle * 0.04;

  // Apply blended transforms across Bone Skeleton
  b.lThigh.rotation.set(lThighX, 0, 0.02);
  b.rThigh.rotation.set(rThighX, 0, -0.02);
  b.lShin.rotation.set(lShinX, 0, 0);
  b.rShin.rotation.set(rShinX, 0, 0);
  b.lFoot.rotation.set(lFootX, 0, 0);
  b.rFoot.rotation.set(rFootX, 0, 0);

  // Natural clavicle shoulder elevation & arm swing
  b.lShoulder.rotation.set(0, 0, idleBreath * 0.015 * idleWeight + s.airWeight * 0.08);
  b.rShoulder.rotation.set(0, 0, -idleBreath * 0.015 * idleWeight - s.airWeight * 0.08);

  b.lUpperArm.rotation.set(
    lArmSwing + airArm * s.airWeight + idleBreath * 0.02 * idleWeight,
    0,
    0.07 + s.airWeight * 0.2 + idleWeight * 0.02
  );
  b.rUpperArm.rotation.set(
    rArmSwing + airArm * s.airWeight - idleBreath * 0.02 * idleWeight,
    0,
    -0.07 - s.airWeight * 0.2 - idleWeight * 0.02
  );

  b.lForearm.rotation.set(
    runElbowBend * moveBlend - 0.14 * idleWeight - 0.52 * s.airWeight,
    0,
    0
  );
  b.rForearm.rotation.set(
    runElbowBend * moveBlend - 0.14 * idleWeight - 0.52 * s.airWeight,
    0,
    0
  );

  const hipRollZ = idleSway * idleWeight + s.bankAngle * 0.42;
  b.hips.position.y = 0;
  b.hips.rotation.set(0, sinC * 0.06 * moveBlend, hipRollZ);
  b.hips.updateMatrix();

  // Exact forward-kinematic grounding: compute lowest shoe-sole corner across both feet
  const minLeftRelY = computeLegLowestRelY(b.hips, b.lThigh, b.lShin, b.lFoot);
  const minRightRelY = computeLegLowestRelY(b.hips, b.rThigh, b.rShin, b.rFoot);
  const minFootRelY = minLeftRelY < minRightRelY ? minLeftRelY : minRightRelY;
  const groundClampHipsY = -minFootRelY;

  // Running flight-phase vertical bounce (kept >= groundClampHipsY so soles never dip below ground)
  const runFlightLift =
    (1 - Math.abs(sinC)) * 0.038 * s.runWeight * moveBlend * (1 - s.airWeight);
  const groundedHipsY = groundClampHipsY + runFlightLift;
  b.hips.position.y = THREE.MathUtils.lerp(groundedHipsY, Math.max(0.9, groundedHipsY), s.airWeight);

  // Spine & Chest natural counter-twist + start/run forward lean
  const forwardLean =
    THREE.MathUtils.lerp(0.035, 0.2, s.runWeight) * moveBlend +
    s.startImpulse * 0.08 +
    s.stopSettle * 0.12 +
    s.landImpulse * 0.14;
  b.spine.rotation.set(
    forwardLean * 0.55 + idleBreath * 0.014 * idleWeight,
    -sinC * 0.05 * moveBlend,
    s.bankAngle * 0.5
  );
  b.chest.rotation.set(
    forwardLean * 0.45 + idleBreath * 0.016 * idleWeight,
    -sinC * 0.07 * moveBlend,
    s.bankAngle * 0.5
  );

  // Neck & Head stabilization
  b.neck.rotation.set(-forwardLean * 0.35, 0, 0);
  b.head.rotation.set(
    -forwardLean * 0.28 + idleBreath * 0.012 * idleWeight,
    idleHeadLook * idleWeight,
    -s.bankAngle * 0.35
  );
}

// Preserved backward-compatible helper for NPCs or legacy callers
export function animateHumanWalk(
  human: ArticulatedHuman,
  phase: number,
  speedRatio: number,
  isSeated = false
): void {
  human.animState.cycle = phase;
  updateCharacterAnimation(human, 0.016, {
    speed: speedRatio * 5.0,
    maxRunSpeed: 9.6,
    grounded: true,
    velY: 0,
    turnDelta: 0,
    isRunning: speedRatio > 1.0,
    isSeated,
  });
}
