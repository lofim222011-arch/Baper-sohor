import { computePolygonAreaKm2, geoToWorld, worldToGeo } from './geoProjection';
import {
  BuildingDef,
  CampusBuildingVariant,
  LandmarkPOI,
  VerificationClassification,
} from './types';

/**
 * Official Anchor: Brindaban Government College, Habiganj (Estd. 1931) — MAIN CAMPUS ONLY
 * OSM Way 375409043 · 24.37436° N, 91.41206° E
 * Documented Main Campus extent: ~6.1–6.27 acres enclosed by boundary walls.
 *
 * NOTE: Off-site / separate hostel compounds (Girls Hostels, Boys Hostel / Advocate Mostofa Ali Hall)
 * and unverified fictional structures (standalone campus auditorium / Baishakhi amphitheater)
 * are intentionally excluded from the Main Campus grounds.
 */
export const BRINDABAN_CAMPUS_CENTER_GEO = { lat: 24.37436, lon: 91.41206 };
export const BRINDABAN_CAMPUS_CENTER_WORLD = geoToWorld(
  BRINDABAN_CAMPUS_CENTER_GEO.lat,
  BRINDABAN_CAMPUS_CENTER_GEO.lon
);

/**
 * Geographically-aligned irregular Main Campus polygon (~6.27 acres), strictly clear of:
 * - r-backroad-e (North-East)
 * - BOTTOLA_CHOTTOR & cr-habiganj-traders (North / North-West)
 * - b-national-stadium (East, x >= -143)
 * - OLD_KHOWAI_POLYLINE (South & West)
 */
export const BRINDABAN_CAMPUS_BOUNDARY: [number, number][] = [
  [-304, 353], // NW corner (Main Gate west flank)
  [-258, 352], // Main Gate east flank (south of Bot-tola Chottor)
  [-242, 326], // North-center setback south of Back Road
  [-152, 304], // NE corner south of Back Road & west of Jalal Stadium
  [-154, 502], // SE corner west of Stadium & north of Old Khowai
  [-216, 505], // South curve north of Old Khowai oxbow
  [-288, 484], // SW corner above Old Khowai bend
  [-310, 436], // West flank east of Old Khowai
  [-305, 372], // West-north return
];

export const BRINDABAN_CAMPUS_AREA_KM2 = computePolygonAreaKm2(BRINDABAN_CAMPUS_BOUNDARY);
export const BRINDABAN_CAMPUS_AREA_ACRES = Number(
  (BRINDABAN_CAMPUS_AREA_KM2 * 247.10538).toFixed(2)
);

export interface CampusGateDef {
  id: string;
  name: string;
  x: number;
  z: number;
  yaw: number;
  openingWidth: number;
}

export const BRINDABAN_MAIN_GATE: CampusGateDef = {
  id: 'gate-brindaban-main',
  name: 'Brindaban Govt. College Main Gate',
  x: -278,
  z: 352.6,
  yaw: Math.PI, // Faces North toward Bot-tola Chottor & brindaban-gate
  openingWidth: 8.4,
};

export const BRINDABAN_EAST_GATE: CampusGateDef = {
  id: 'gate-brindaban-east',
  name: 'Back Road Pedestrian Gate',
  x: -188,
  z: 312.8,
  yaw: Math.atan2(22, 90) + Math.PI, // Normal pointing NNE toward Back Road
  openingWidth: 4.4,
};

export interface WallSegmentDef {
  id: string;
  cx: number;
  cz: number;
  length: number;
  yaw: number;
  height: number;
  thickness: number;
}

/**
 * Generates continuous masonry boundary segments along BRINDABAN_CAMPUS_BOUNDARY
 * while leaving clear driveable/walkable portals at the Main Gate and East Gate.
 */
function buildBoundarySegments(): WallSegmentDef[] {
  const segments: WallSegmentDef[] = [];
  const gates = [
    { x: BRINDABAN_MAIN_GATE.x, z: BRINDABAN_MAIN_GATE.z, halfGap: BRINDABAN_MAIN_GATE.openingWidth * 0.5 },
    { x: BRINDABAN_EAST_GATE.x, z: BRINDABAN_EAST_GATE.z, halfGap: BRINDABAN_EAST_GATE.openingWidth * 0.5 },
  ];

  const poly = BRINDABAN_CAMPUS_BOUNDARY;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const ux = dx / len;
    const uz = dz / len;
    const yaw = Math.atan2(dx, dz);

    const intervals: [number, number][] = [];
    for (const g of gates) {
      const proj = (g.x - x1) * ux + (g.z - z1) * uz;
      const perp = Math.abs((g.x - x1) * -uz + (g.z - z1) * ux);
      if (perp < 2.2 && proj > -g.halfGap && proj < len + g.halfGap) {
        const s0 = Math.max(0, proj - g.halfGap);
        const s1 = Math.min(len, proj + g.halfGap);
        if (s1 > s0) intervals.push([s0, s1]);
      }
    }
    intervals.sort((a, b) => a[0] - b[0]);

    let cursor = 0;
    const pushPiece = (a: number, b: number, subIdx: number) => {
      const pieceLen = b - a;
      if (pieceLen < 0.8) return;
      const mid = (a + b) * 0.5;
      segments.push({
        id: `campus-wall-${i}-${subIdx}`,
        cx: Number((x1 + ux * mid).toFixed(2)),
        cz: Number((z1 + uz * mid).toFixed(2)),
        length: Number(pieceLen.toFixed(2)),
        yaw,
        height: 2.15,
        thickness: 0.42,
      });
    };

    intervals.forEach(([s0, s1], idx) => {
      pushPiece(cursor, s0, idx);
      cursor = Math.max(cursor, s1);
    });
    pushPiece(cursor, len, intervals.length);
  }
  return segments;
}

export const BRINDABAN_BOUNDARY_SEGMENTS: WallSegmentDef[] = buildBoundarySegments();

export interface ArchitecturalReferenceSheet {
  variant: CampusBuildingVariant;
  frontElevation: string;
  sideElevation: string;
  floors: number;
  windowsAndDoors: string;
  roofStyle: string;
  exteriorColors: string;
  distinctiveDetails: string;
  photoReferenceStatus: string;
  verificationClass: VerificationClassification;
}

export interface CampusBuildingRecord {
  id: string;
  name: string;
  bengaliName: string;
  variant: CampusBuildingVariant;
  lat: number;
  lon: number;
  facingDirection: 'North' | 'South' | 'East' | 'West';
  entrancePos: { x: number; z: number };
  verificationClass: VerificationClassification;
  referenceSheet: ArchitecturalReferenceSheet;
  buildingDef: BuildingDef;
}

function makeEntrance(x: number, z: number, depth: number, rotY: number): { x: number; z: number } {
  const sin = Math.sin(rotY);
  const cos = Math.cos(rotY);
  return {
    x: Number((x + sin * (depth * 0.5 + 1.8)).toFixed(1)),
    z: Number((z + cos * (depth * 0.5 + 1.8)).toFixed(1)),
  };
}

function makeCampusRecord(
  def: BuildingDef,
  bengaliName: string,
  facingDirection: CampusBuildingRecord['facingDirection'],
  sheet: ArchitecturalReferenceSheet
): CampusBuildingRecord {
  const geo = worldToGeo(def.x, def.z);
  const enrichedDef: BuildingDef = {
    ...def,
    campusVariant: sheet.variant,
    verificationClass: sheet.verificationClass,
  };
  return {
    id: def.id,
    name: def.name,
    bengaliName,
    variant: sheet.variant,
    lat: Number(geo.lat.toFixed(6)),
    lon: Number(geo.lon.toFixed(6)),
    facingDirection,
    entrancePos: makeEntrance(def.x, def.z, def.depth, def.rotationY),
    verificationClass: sheet.verificationClass,
    referenceSheet: sheet,
    buildingDef: enrichedDef,
  };
}

const NO_PHOTO_NOTE =
  'External bgch.edu.bd image gallery & bc.gov.bd Annual Report PDF unreachable in sandbox; reconstructed provisionally using verified OSM Way 375409043 anchor, bgch.edu.bd text records (e.g. 5-storey Science Building, 1931 Administrative heritage, Library, Mosque, Shaheed Minar), and standard Bangladeshi govt. college architecture.';

/**
 * Mature Campus Banyan Tree (Bot Gach) situated strictly INSIDE BRINDABAN_CAMPUS_BOUNDARY
 * in the welcoming northern courtyard just inside the Main Gate and south of Shaheed Minar.
 */
export const BRINDABAN_CAMPUS_BANYAN = {
  x: -260,
  z: 386,
  canopyRadius: 5.2,
  colliderRadius: 1.45,
};

/**
 * Natural Campus Pond (College Pukur) documented in campus green grounds (south courtyard).
 */
export const BRINDABAN_CAMPUS_POND = {
  x: -222,
  z: 472,
  width: 24,
  depth: 15,
};

/**
 * Authentic 10-Structure Main Campus Inventory (Academic, Heritage, Library, Prayer Hall & Co-curricular)
 * All coordinates are strictly inside BRINDABAN_CAMPUS_BOUNDARY and editable here.
 */
export const BRINDABAN_CAMPUS_INVENTORY: CampusBuildingRecord[] = [
  // 1. Administrative Building (1931 Heritage Block near Main Gate)
  makeCampusRecord(
    {
      id: 'b-campus-admin',
      name: 'Administrative Building (Brindaban Govt. College)',
      signboardText: 'ADMINISTRATIVE BUILDING · ESTD 1931',
      district: 'Brindaban Campus',
      ward: 4,
      category: 'government',
      provenance: 'verified_landmark',
      sourceNote: 'OSM Way 375409043 Anchor · Principal Office & 1931 Heritage Wing',
      x: -291,
      z: 382,
      width: 22,
      depth: 12,
      floors: 2,
      rotationY: Math.PI / 2,
      color: '#e6ccb2',
      accentColor: '#7f1d1d',
      roofType: 'civic_arch',
      facadeVariant: 'colonial_brick',
      balconyStyle: 'arched',
      verifiedModel: true,
      enterable: true,
      interiorLabel: "Principal's Office & Administrative Counter",
    },
    'প্রশাসনিক ভবন (প্রতিষ্ঠা ১৯৩১)',
    'East',
    {
      variant: 'campus_admin',
      frontElevation: 'Symmetric heritage colonnade verandah with pedimented central entrance portico facing the Main Campus Avenue.',
      sideElevation: 'Exposed red-brick pilasters with rhythmic tall casement windows and moulded stringcourses.',
      floors: 2,
      windowsAndDoors: 'Recessed twin wooden doors under semi-circular arch portico; louvered double casement windows.',
      roofStyle: 'Stepped civic cornice parapet, 1931 pediment crest, Bangladesh flagpole & chhat-ghar.',
      exteriorColors: 'Heritage terracotta brick (#b4533c) & warm cream lime-plaster (#e6ccb2) with maroon trim.',
      distinctiveDetails: '2-storey arched verandah colonnade, stepped entry landing, ceremonial flagpole.',
      photoReferenceStatus: NO_PHOTO_NOTE,
      verificationClass: 'partially_reconstructed',
    }
  ),

  // 2. Academic Building Cum Exam Hall
  makeCampusRecord(
    {
      id: 'b-campus-academic-exam',
      name: 'Academic Building Cum Exam Hall',
      signboardText: 'ACADEMIC & EXAM HALL BUILDING',
      district: 'Brindaban Campus',
      ward: 4,
      category: 'school',
      provenance: 'master_plan_corridor',
      sourceNote: 'Provisional Main Campus Position · Central Lecture & Examination Wing',
      x: -226,
      z: 378,
      width: 28,
      depth: 14,
      floors: 4,
      rotationY: 0,
      color: '#efe5d8',
      accentColor: '#991b1b',
      roofType: 'civic_arch',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'none',
      verifiedModel: true,
      enterable: true,
      interiorLabel: 'Central Examination Hall & Lecture Wing',
    },
    'একাডেমিক কাম পরীক্ষা হল ভবন',
    'South',
    {
      variant: 'academic_exam_hall',
      frontElevation: '4-storey symmetric govt. college concrete facade with central triple-bay staircase atrium & covered entrance portico.',
      sideElevation: 'Long classroom corridors with deep continuous rain-hood chajjas across all 4 levels.',
      floors: 4,
      windowsAndDoors: 'Wide glazed double entrance doors; rhythmic horizontal classroom window bands with iron grilles.',
      roofStyle: 'Flat RCC roof with stepped institutional parapet, stairhead room & overhead water tanks.',
      exteriorColors: 'Warm ivory plaster (#efe5d8) with crimson-maroon vertical fins & spandrels (#991b1b).',
      distinctiveDetails: 'Central glazed stairwell tower rising slightly above cornice & 4-column exam porch.',
      photoReferenceStatus: NO_PHOTO_NOTE,
      verificationClass: 'approximate_missing_ref',
    }
  ),

  // 3. Business Administrative Building
  makeCampusRecord(
    {
      id: 'b-campus-business',
      name: 'Business Studies Building',
      signboardText: 'FACULTY OF BUSINESS STUDIES',
      district: 'Brindaban Campus',
      ward: 4,
      category: 'school',
      provenance: 'master_plan_corridor',
      sourceNote: 'Provisional Main Campus Position · Accounting & Management Faculty Block',
      x: -192,
      z: 338,
      width: 24,
      depth: 13,
      floors: 4,
      rotationY: 0,
      color: '#e2e8f0',
      accentColor: '#1e3a8a',
      roofType: 'flat_tank',
      facadeVariant: 'modern_glass',
      balconyStyle: 'none',
      verifiedModel: true,
      enterable: true,
      interiorLabel: 'Faculty of Business Studies Seminar Hall',
    },
    'ব্যবসায় শিক্ষা ভবন',
    'South',
    {
      variant: 'business_admin',
      frontElevation: 'Modern 4-storey institutional block with recessed navy glass curtain stairwell bay & cantilevered concrete canopy.',
      sideElevation: 'Pilaster ribs separating paired aluminum-framed classroom windows.',
      floors: 4,
      windowsAndDoors: 'Double glass foyer doors under cantilevered canopy; dark sliding classroom windows.',
      roofStyle: 'Flat RCC slab with deep fascia overhang & rooftop water tank enclosure.',
      exteriorColors: 'Cool slate-cream plaster (#e2e8f0) with royal navy stair bay & cornice (#1e3a8a).',
      distinctiveDetails: 'Glazed central stairwell bay & concrete sun-breaker fins.',
      photoReferenceStatus: NO_PHOTO_NOTE,
      verificationClass: 'approximate_missing_ref',
    }
  ),

  // 4. Five-Storey Science Building (পাঁচতলা বিজ্ঞান ভবন - bgch.edu.bd documented)
  makeCampusRecord(
    {
      id: 'b-campus-science-1',
      name: 'Science Building (5-Storey)',
      signboardText: 'SCIENCE BUILDING (পাঁচতলা বিজ্ঞান ভবন)',
      district: 'Brindaban Campus',
      ward: 4,
      category: 'school',
      provenance: 'master_plan_corridor',
      sourceNote: 'bgch.edu.bd Documented 5-Storey Science Building · Physics, Chemistry, Botany & Zoology',
      x: -172,
      z: 398,
      width: 26,
      depth: 14,
      floors: 5,
      rotationY: -Math.PI / 2,
      color: '#ead9c7',
      accentColor: '#0f766e',
      roofType: 'flat_tank',
      facadeVariant: 'terracotta',
      balconyStyle: 'full',
      verifiedModel: true,
      enterable: true,
      interiorLabel: 'Physics, Chemistry & Biological Science Labs',
    },
    'পাঁচতলা বিজ্ঞান ভবন',
    'West',
    {
      variant: 'science_1',
      frontElevation: 'Modern 5-storey govt. college science block with continuous verandah corridor balconies across upper levels.',
      sideElevation: 'Laboratory casement bays with concrete rain-hood chajjas & vertical rainwater pipes.',
      floors: 5,
      windowsAndDoors: 'Wide twin lab foyer doors + long open corridor balustrades per floor.',
      roofStyle: 'Flat RCC roof with laboratory exhaust vents, overhead blue water tanks & stairhead chhat-ghar.',
      exteriorColors: 'Warm sand-cream (#ead9c7) with emerald-teal fascia bands (#0f766e).',
      distinctiveDetails: '5-floor elevation matching bgch.edu.bd record, continuous corridor verandahs & rooftop vents.',
      photoReferenceStatus: NO_PHOTO_NOTE,
      verificationClass: 'partially_reconstructed',
    }
  ),

  // 5. Science & Academic Annex (3-Storey)
  makeCampusRecord(
    {
      id: 'b-campus-science-2',
      name: 'Science & ICT Annex Building',
      signboardText: 'SCIENCE WING - 2 (ICT & LABS)',
      district: 'Brindaban Campus',
      ward: 4,
      category: 'school',
      provenance: 'master_plan_corridor',
      sourceNote: 'Provisional Main Campus Position · South-East Science & ICT Wing',
      x: -172,
      z: 444,
      width: 22,
      depth: 13,
      floors: 3,
      rotationY: -Math.PI / 2,
      color: '#dce7ef',
      accentColor: '#0369a1',
      roofType: 'flat_tank',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'split',
      verifiedModel: true,
    },
    'বিজ্ঞান ভবন-২',
    'West',
    {
      variant: 'science_2',
      frontElevation: '3-storey modern science & ICT annex with central entrance porch & split sun-shaded bays.',
      sideElevation: 'Modular concrete grid bays with AC condenser brackets for ICT computer labs.',
      floors: 3,
      windowsAndDoors: 'Glazed aluminum foyer doorway & wide horizontal ICT lab windows.',
      roofStyle: 'Flat RCC roof with rooftop sun-pergola frame & blue water tank.',
      exteriorColors: 'Light sky-grey plaster (#dce7ef) with cerulean blue accents (#0369a1).',
      distinctiveDetails: 'Exterior computer-lab AC condenser racks & clean concrete chajjas.',
      photoReferenceStatus: NO_PHOTO_NOTE,
      verificationClass: 'approximate_missing_ref',
    }
  ),

  // 6. Arts / Old Academic Building (কলা ভবন)
  makeCampusRecord(
    {
      id: 'b-campus-arts',
      name: 'Arts Building (Old Academic Wing)',
      signboardText: 'ARTS & HUMANITIES BHABAN',
      district: 'Brindaban Campus',
      ward: 4,
      category: 'school',
      provenance: 'master_plan_corridor',
      sourceNote: 'Older Heritage Humanities Wing along West Campus Avenue',
      x: -291,
      z: 428,
      width: 24,
      depth: 13,
      floors: 3,
      rotationY: Math.PI / 2,
      color: '#edd9c4',
      accentColor: '#b45309',
      roofType: 'civic_arch',
      facadeVariant: 'colonial_brick',
      balconyStyle: 'arched',
      verifiedModel: true,
    },
    'কলা ভবন',
    'East',
    {
      variant: 'arts_building',
      frontElevation: '3-storey older Bangladeshi college verandah facade with rhythmic arched/pillared gallery bays facing Central Field.',
      sideElevation: 'Brick-toned pilasters with deep recessed chajja sunshades.',
      floors: 3,
      windowsAndDoors: 'Wide arched entrance portal & paired wooden lecture-room doors.',
      roofStyle: 'Flat RCC roof with decorative dentil parapet & flagpole.',
      exteriorColors: 'Warm ochre-cream plaster (#edd9c4) with burnt-amber & terracotta trim (#b45309).',
      distinctiveDetails: '3-tier open gallery verandah & stepped entry landing.',
      photoReferenceStatus: NO_PHOTO_NOTE,
      verificationClass: 'approximate_missing_ref',
    }
  ),

  // 7. Central Library
  makeCampusRecord(
    {
      id: 'b-campus-library',
      name: 'Central Library',
      signboardText: 'CENTRAL LIBRARY · BRINDABAN COLLEGE',
      district: 'Brindaban Campus',
      ward: 4,
      category: 'school',
      provenance: 'master_plan_corridor',
      sourceNote: 'Provisional Main Campus Position · Academic Reference & Reading Hall',
      x: -236,
      z: 434,
      width: 22,
      depth: 14,
      floors: 2,
      rotationY: Math.PI,
      color: '#f2eadc',
      accentColor: '#047857',
      roofType: 'civic_arch',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'none',
      verifiedModel: true,
      enterable: true,
      interiorLabel: 'Central Library Main Reading Hall & Book Stacks',
    },
    'কেন্দ্রীয় গ্রন্থাগার',
    'North',
    {
      variant: 'central_library',
      frontElevation: '2-storey library pavilion with projecting front reading bay, vertical concrete sun-louvers & entrance steps.',
      sideElevation: 'High daylight windows for quiet reading tables.',
      floors: 2,
      windowsAndDoors: 'Twin glass-and-teak double doors; vertical daylight ribbon windows behind fins.',
      roofStyle: 'Stepped clerestory skylight monitor roof over central reading room.',
      exteriorColors: 'Ivory limestone cream (#f2eadc) with forest emerald architectural fins (#047857).',
      distinctiveDetails: 'Projecting reading rotunda bay & vertical sun-breaker colonnade.',
      photoReferenceStatus: NO_PHOTO_NOTE,
      verificationClass: 'approximate_missing_ref',
    }
  ),

  // 8. Mosque (Small, modest 1-storey campus prayer hall — NO dome, NO minaret)
  makeCampusRecord(
    {
      id: 'b-campus-mosque',
      name: 'Brindaban College Mosque',
      signboardText: 'BRINDABAN COLLEGE MOSQUE',
      district: 'Brindaban Campus',
      ward: 4,
      category: 'mosque',
      provenance: 'master_plan_corridor',
      sourceNote: 'Small Single-Storey Campus Prayer Hall inside North Campus Grounds',
      x: -234,
      z: 342,
      width: 11,
      depth: 8,
      floors: 1,
      rotationY: 0,
      color: '#f0fdf4',
      accentColor: '#059669',
      roofType: 'flat_tank',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'none',
      verifiedModel: true,
      enterable: true,
      interiorLabel: 'Campus Mosque Prayer Hall',
    },
    'কলেজ মসজিদ',
    'South',
    {
      variant: 'campus_mosque',
      frontElevation: 'Modest single-storey campus prayer hall with a shallow shaded front porch, twin timber doors, and clean flat-roof coping.',
      sideElevation: 'Arched lattice daylight windows & compact single-storey ablution (wudu) tap bench along the east flank.',
      floors: 1,
      windowsAndDoors: 'Simple arched porch entrance with twin wooden doors & modest geometric lattice windows.',
      roofStyle: 'Flat RCC concrete slab with low parapet coping (no dome, no tall minaret).',
      exteriorColors: 'Crisp white plaster (#f0fdf4) with emerald-green trim (#059669).',
      distinctiveDetails: 'Compact 1-storey prayer room, small rear mihrab niche & covered wudu bench strip.',
      photoReferenceStatus: NO_PHOTO_NOTE,
      verificationClass: 'approximate_missing_ref',
    }
  ),

  // 9. Campus Shaheed Minar
  makeCampusRecord(
    {
      id: 'b-campus-shaheed-minar',
      name: 'Brindaban College Shaheed Minar',
      district: 'Brindaban Campus',
      ward: 4,
      category: 'monument',
      provenance: 'master_plan_corridor',
      sourceNote: 'Campus Language Martyrs Monument Plaza inside Main Gate',
      x: -261,
      z: 369,
      width: 11,
      depth: 8,
      floors: 1,
      rotationY: Math.PI,
      color: '#f8fafc',
      accentColor: '#dc2626',
      roofType: 'monument',
      verifiedModel: true,
    },
    'কলেজ শহীদ মিনার',
    'North',
    {
      variant: 'campus_shaheed_minar',
      frontElevation: '3-stepped ceremonial altar plinth rising to a central inclined white twin-column frame + 2 flanking pairs & crimson rising sun disc.',
      sideElevation: 'Clean geometric forward-bent central column silhouette.',
      floors: 1,
      windowsAndDoors: 'Open ceremonial monument steps across front apron.',
      roofStyle: 'Open-sky ceremonial architectural columns.',
      exteriorColors: 'Pure white monument marble (#f8fafc), crimson rising sun (#dc2626) & dark slate risers.',
      distinctiveDetails: 'Bent central Shahid Minar frame & corner flower planters.',
      photoReferenceStatus: NO_PHOTO_NOTE,
      verificationClass: 'approximate_missing_ref',
    }
  ),

  // 10. Girls Common Room (Main Campus Co-curricular Facility)
  makeCampusRecord(
    {
      id: 'b-campus-girls-common',
      name: 'Girls Common Room',
      signboardText: 'GIRLS COMMON ROOM',
      district: 'Brindaban Campus',
      ward: 4,
      category: 'school',
      provenance: 'master_plan_corridor',
      sourceNote: 'Provisional Main Campus Position · Single-Storey Student Lounge Pavilion',
      x: -262,
      z: 456,
      width: 14,
      depth: 10,
      floors: 1,
      rotationY: 0,
      color: '#f5ebe0',
      accentColor: '#0f766e',
      roofType: 'flat_tank',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'none',
      verifiedModel: true,
      enterable: true,
      interiorLabel: 'Girls Common Room & Recreation Lounge',
    },
    'ছাত্রী কমন রুম',
    'South',
    {
      variant: 'girls_common_room',
      frontElevation: 'Single-storey welcoming shaded pavilion with terracotta jali privacy screens & front verandah.',
      sideElevation: 'Deep sunshade overhangs with glazed clerestory ventilation strips.',
      floors: 1,
      windowsAndDoors: 'Screened portico entrance & high louvered windows for privacy & airflow.',
      roofStyle: 'Flat RCC overhanging slab with parapet coping & small rooftop tank.',
      exteriorColors: 'Warm cream (#f5ebe0) with teal-emerald jali trim (#0f766e).',
      distinctiveDetails: 'Brick jali lattice privacy wall & shaded courtyard apron.',
      photoReferenceStatus: NO_PHOTO_NOTE,
      verificationClass: 'approximate_missing_ref',
    }
  ),
];

export const BRINDABAN_CAMPUS_BUILDINGS: BuildingDef[] = BRINDABAN_CAMPUS_INVENTORY.map(
  (r) => r.buildingDef
);

/**
 * Clean, Uncluttered Internal Campus Roads & Walkways
 * Main entrance apron seamlessly connects Main Gate (-278, 352.6) to Bot-tola / brindaban-gate
 */
export interface CampusStripDef {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

export const BRINDABAN_INTERNAL_ROADS: CampusStripDef[] = [
  // Gate Approach Apron linking College Road / Bot-tola Junction into Campus Main Gate
  { id: 'c-road-approach', x1: -281, z1: 328, x2: -278, z2: 355, width: 7.4 },
  // Main North-South Campus Avenue (Main Gate -> West Faculty Wing / Arts Building)
  { id: 'c-road-main-ns', x1: -278, z1: 355, x2: -276, z2: 448, width: 6.0 },
  // North Branch Drive (Main Avenue -> Mosque, Business Admin -> East Avenue)
  { id: 'c-road-north-branch', x1: -276, z1: 358, x2: -188, z2: 358, width: 4.6 },
  // Central East-West Campus Boulevard (Main Avenue -> Central Lawn -> Science Buildings)
  { id: 'c-road-central-ew', x1: -276, z1: 404, x2: -188, z2: 404, width: 5.2 },
  // East Academic Road (East Pedestrian Gate / North Branch -> Science 1 & 2)
  { id: 'c-road-east-ns', x1: -188, z1: 352, x2: -188, z2: 462, width: 5.0 },
];

export const BRINDABAN_WALKWAYS: CampusStripDef[] = [
  // East Pedestrian Gate Path -> East Road
  { id: 'c-walk-east-gate', x1: -188, z1: 313, x2: -188, z2: 352, width: 3.2 },
  // Shaheed Minar Ceremonial Walk (flush to west edge of Shaheed Minar forecourt apron)
  { id: 'c-walk-minar', x1: -276, z1: 369, x2: -268.2, z2: 369, width: 3.2 },
  // Campus Mosque Front Path (flush to Mosque south entrance step at z=346)
  { id: 'c-walk-mosque', x1: -234, z1: 347.5, x2: -234, z2: 358, width: 2.6 },
  // Central Library Front Walk
  { id: 'c-walk-library', x1: -236, z1: 404, x2: -236, z2: 424, width: 3.4 },
  // East Lawn Cross Path (Central Blvd -> Science 2 / Pond Ghat)
  { id: 'c-walk-pond-east', x1: -210, z1: 404, x2: -210, z2: 458, width: 2.6 },
  // Girls Common Room Path (flush to north verandah apron at z=451)
  { id: 'c-walk-common', x1: -276, z1: 446, x2: -262, z2: 448.6, width: 2.6 },
  // South Pond Ghat Promenade
  { id: 'c-walk-ghat', x1: -262, z1: 458, x2: -210, z2: 458, width: 2.8 },
];

export const BRINDABAN_CAMPUS_LAWNS: { x: number; z: number; w: number; d: number }[] = [
  // Central Academic Quadrangle Green Field (between Academic Exam Hall & Central Library)
  { x: -236, z: 414, w: 34, d: 14 },
  // Southern Open Playing Field & Garden Lawn (west/east of pond)
  { x: -252, z: 476, w: 24, d: 16 },
];

// Curated minimal flower beds flanking Shaheed Minar & Main Lawn entrance only (no scattered clutter)
export const BRINDABAN_FLOWER_BEDS: { x: number; z: number; yaw: number }[] = [
  { x: -261, z: 376.5, yaw: 0 },
  { x: -246, z: 408.5, yaw: 0 },
  { x: -226, z: 408.5, yaw: 0 },
];

// Curated courtyard seating benches along the Central Lawn & Campus Bot Gach
export const BRINDABAN_CAMPUS_BENCHES: { x: number; z: number; yaw: number }[] = [
  { x: -244, z: 419, yaw: Math.PI },
  { x: -228, z: 419, yaw: Math.PI },
  { x: -253, z: 386, yaw: -Math.PI / 2 },
  { x: -222, z: 457, yaw: 0 },
];

export const BRINDABAN_CAMPUS_LAMPS: [number, number, number][] = [
  [-272, 360, -Math.PI / 2],
  [-272, 394, -Math.PI / 2],
  [-272, 430, -Math.PI / 2],
  [-248, 400.5, 0],
  [-212, 400.5, 0],
  [-192, 364, Math.PI / 2],
  [-192, 434, Math.PI / 2],
];

// Natural perimeter & pond-edge trees only (nothing randomly dropped in open avenues or walkways)
export const BRINDABAN_CAMPUS_TREES: { x: number; z: number; scale: number; palm?: boolean }[] = [
  { x: -294, z: 362, scale: 0.9 },
  { x: -248, z: 344, scale: 0.88 },
  { x: -164, z: 322, scale: 0.92, palm: true },
  { x: -162, z: 360, scale: 0.86 },
  { x: -298, z: 458, scale: 0.9 },
  { x: -286, z: 476, scale: 0.88, palm: true },
  { x: -242, z: 492, scale: 0.9 },
  { x: -196, z: 488, scale: 0.92, palm: true },
  { x: -164, z: 486, scale: 0.9 },
  { x: -202, z: 468, scale: 0.85 },
  { x: -266, z: 412, scale: 0.84 },
];

/**
 * Connected Pedestrian Waypoint Graph inside Brindaban Main Campus & out Main Gate to Bot-tola Chottor
 */
export interface CampusWaypointNode {
  id: string;
  x: number;
  z: number;
  neighbors: string[];
}

export const BRINDABAN_CAMPUS_WAYPOINTS: CampusWaypointNode[] = [
  { id: 'cw-bottola', x: -272, z: 338, neighbors: ['cw-gate'] },
  { id: 'cw-gate', x: -278, z: 353, neighbors: ['cw-bottola', 'cw-north-turn'] },
  { id: 'cw-north-turn', x: -276, z: 358, neighbors: ['cw-gate', 'cw-ave-n', 'cw-mosque-path'] },
  { id: 'cw-ave-n', x: -276, z: 369, neighbors: ['cw-north-turn', 'cw-minar', 'cw-ave-mid'] },
  { id: 'cw-minar', x: -268, z: 369, neighbors: ['cw-ave-n'] },
  { id: 'cw-mosque-path', x: -234, z: 358, neighbors: ['cw-north-turn', 'cw-mosque-front', 'cw-east-n'] },
  { id: 'cw-mosque-front', x: -234, z: 348, neighbors: ['cw-mosque-path'] },
  { id: 'cw-ave-mid', x: -276, z: 404, neighbors: ['cw-ave-n', 'cw-quad-nw', 'cw-arts-walk'] },
  { id: 'cw-arts-walk', x: -276, z: 446, neighbors: ['cw-ave-mid', 'cw-common'] },
  { id: 'cw-common', x: -262, z: 448.6, neighbors: ['cw-arts-walk', 'cw-ghat'] },
  { id: 'cw-ghat', x: -210, z: 458, neighbors: ['cw-common', 'cw-quad-ne'] },
  { id: 'cw-quad-nw', x: -236, z: 404, neighbors: ['cw-ave-mid', 'cw-quad-ne', 'cw-library'] },
  { id: 'cw-library', x: -236, z: 424, neighbors: ['cw-quad-nw'] },
  { id: 'cw-quad-ne', x: -210, z: 404, neighbors: ['cw-quad-nw', 'cw-east-mid', 'cw-ghat'] },
  { id: 'cw-east-n', x: -188, z: 358, neighbors: ['cw-mosque-path', 'cw-east-gate', 'cw-east-mid'] },
  { id: 'cw-east-gate', x: -188, z: 314, neighbors: ['cw-east-n'] },
  { id: 'cw-east-mid', x: -188, z: 404, neighbors: ['cw-east-n', 'cw-quad-ne', 'cw-east-s'] },
  { id: 'cw-east-s', x: -188, z: 460, neighbors: ['cw-east-mid'] },
];

export interface CampusNpcSpawn {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  dialogue: string;
  shirtColor: string;
  withBackpack: boolean;
  isStatic?: boolean;
  startNode?: string;
}

export const BRINDABAN_CAMPUS_NPCS: CampusNpcSpawn[] = [
  {
    id: 'npc-campus-principal',
    name: 'Prof. Dr. Shahjahan Ali',
    role: 'Brindaban College Faculty (Admin Bhaban)',
    x: -281,
    z: 382,
    dialogue:
      'Welcome inside Brindaban Government College Main Campus (Estd. 1931)! Explore our Administrative Building, Exam Hall, 5-Storey Science Building, Central Library, Mosque, Shaheed Minar & campus Bot Gach.',
    shirtColor: '#0f766e',
    withBackpack: false,
    isStatic: true,
  },
  {
    id: 'npc-campus-librarian',
    name: 'Tahmina Khatun',
    role: 'Central Library Staff',
    x: -236,
    z: 422,
    dialogue:
      'Brindaban Central Library holds rare historical collections from Habiganj alongside Honours & Masters reference texts.',
    shirtColor: '#0369a1',
    withBackpack: false,
    isStatic: true,
  },
  {
    id: 'npc-campus-gate-guard',
    name: 'Md. Abdul Karim',
    role: 'Main Gate Campus Security',
    x: -283,
    z: 355,
    dialogue:
      'Main Gate is open for students, faculty & visitors—walk straight in past the Shaheed Minar and campus Bot Gach!',
    shirtColor: '#334155',
    withBackpack: false,
    isStatic: true,
  },
  {
    id: 'npc-campus-walker-1',
    name: 'Honours Student',
    role: 'Brindaban Student',
    x: -278,
    z: 353,
    dialogue: 'Walking in through the Main Gate toward Academic Exam Hall.',
    shirtColor: '#2563eb',
    withBackpack: true,
    startNode: 'cw-gate',
  },
  {
    id: 'npc-campus-walker-2',
    name: 'Science Student',
    role: 'Brindaban Student',
    x: -210,
    z: 404,
    dialogue: 'Heading over to the 5-Storey Science Building for lab practicals!',
    shirtColor: '#0284c7',
    withBackpack: true,
    startNode: 'cw-quad-ne',
  },
  {
    id: 'npc-campus-walker-3',
    name: 'Humanities Student',
    role: 'Brindaban Student',
    x: -276,
    z: 446,
    dialogue: 'Walking from Arts Building past the Central Library and pond.',
    shirtColor: '#e11d48',
    withBackpack: true,
    startNode: 'cw-arts-walk',
  },
  {
    id: 'npc-campus-walker-4',
    name: 'BBA Student',
    role: 'Brindaban Student',
    x: -188,
    z: 358,
    dialogue: 'Walking from Business Studies Building toward Central Library.',
    shirtColor: '#7c3aed',
    withBackpack: true,
    startNode: 'cw-east-n',
  },
  {
    id: 'npc-campus-walker-5',
    name: 'Campus Visitor',
    role: 'Student',
    x: -272,
    z: 338,
    dialogue: 'Crossing Bot-tola Chottor into Brindaban College Main Gate.',
    shirtColor: '#d97706',
    withBackpack: true,
    startNode: 'cw-bottola',
  },
];

export const BRINDABAN_CAMPUS_LANDMARKS: LandmarkPOI[] = [
  {
    id: 'brindaban-main-gate',
    name: 'Brindaban College Main Gate',
    bengaliName: 'বৃন্দাবন কলেজ প্রধান ফটক',
    ward: 4,
    district: 'Brindaban Campus',
    lat: Number(worldToGeo(BRINDABAN_MAIN_GATE.x, BRINDABAN_MAIN_GATE.z).lat.toFixed(5)),
    lon: Number(worldToGeo(BRINDABAN_MAIN_GATE.x, BRINDABAN_MAIN_GATE.z).lon.toFixed(5)),
    x: BRINDABAN_MAIN_GATE.x,
    z: BRINDABAN_MAIN_GATE.z,
    provenance: 'verified_gps',
    source: 'Brindaban Govt. College Entrance · Bot-tola Chottor Axis',
    description: 'Grand masonry entrance portal connecting College Road & Bot-tola Chottor into the ~6.27-acre Main Campus.',
    type: 'education',
  },
  {
    id: 'campus-shaheed-minar',
    name: 'Brindaban Campus Shaheed Minar',
    bengaliName: 'কলেজ শহীদ মিনার',
    ward: 4,
    district: 'Brindaban Campus',
    lat: Number(worldToGeo(-261, 369).lat.toFixed(5)),
    lon: Number(worldToGeo(-261, 369).lon.toFixed(5)),
    x: -261,
    z: 369,
    provenance: 'approximate_corridor',
    source: 'Brindaban Govt. College Campus Plaza',
    description: 'Campus Language Martyrs Monument plaza inside the Main Gate.',
    type: 'monument',
  },
  {
    id: 'campus-banyan-tree',
    name: 'Bot Gach (Campus Banyan Tree)',
    bengaliName: 'কলেজ বটগাছ',
    ward: 4,
    district: 'Brindaban Campus',
    lat: Number(worldToGeo(BRINDABAN_CAMPUS_BANYAN.x, BRINDABAN_CAMPUS_BANYAN.z).lat.toFixed(5)),
    lon: Number(worldToGeo(BRINDABAN_CAMPUS_BANYAN.x, BRINDABAN_CAMPUS_BANYAN.z).lon.toFixed(5)),
    x: BRINDABAN_CAMPUS_BANYAN.x,
    z: BRINDABAN_CAMPUS_BANYAN.z,
    provenance: 'approximate_corridor',
    source: 'Brindaban Govt. College Interior Courtyard',
    description: 'Mature campus Banyan tree (Bot Gach) with aerial prop roots and brick seating inside the Main Gate.',
    type: 'monument',
  },
  {
    id: 'campus-science-building',
    name: '5-Storey Science Building',
    bengaliName: 'পাঁচতলা বিজ্ঞান ভবন',
    ward: 4,
    district: 'Brindaban Campus',
    lat: Number(worldToGeo(-172, 398).lat.toFixed(5)),
    lon: Number(worldToGeo(-172, 398).lon.toFixed(5)),
    x: -172,
    z: 398,
    provenance: 'approximate_corridor',
    source: 'bgch.edu.bd Main Campus Facility Record',
    description: 'Five-storey science academic & laboratory block on the east campus courtyard.',
    type: 'education',
  },
  {
    id: 'campus-central-library',
    name: 'Brindaban Central Library',
    bengaliName: 'কেন্দ্রীয় গ্রন্থাগার',
    ward: 4,
    district: 'Brindaban Campus',
    lat: Number(worldToGeo(-236, 434).lat.toFixed(5)),
    lon: Number(worldToGeo(-236, 434).lon.toFixed(5)),
    x: -236,
    z: 434,
    provenance: 'approximate_corridor',
    source: 'Brindaban Govt. College Central Quadrangle',
    description: '2-storey academic library & reading hall south of the Central Quadrangle Lawn.',
    type: 'education',
  },
  {
    id: 'campus-mosque',
    name: 'Brindaban College Mosque',
    bengaliName: 'কলেজ মসজিদ',
    ward: 4,
    district: 'Brindaban Campus',
    lat: Number(worldToGeo(-234, 342).lat.toFixed(5)),
    lon: Number(worldToGeo(-234, 342).lon.toFixed(5)),
    x: -234,
    z: 342,
    provenance: 'approximate_corridor',
    source: 'Brindaban Govt. College Mosque Courtyard',
    description: 'Small single-storey flat-roof campus prayer hall serving students, teachers & staff.',
    type: 'civic',
  },
];

export function getBrindabanCampusVerificationStats() {
  const total = BRINDABAN_CAMPUS_INVENTORY.length;
  const geoVerified = BRINDABAN_CAMPUS_INVENTORY.filter(
    (r) => r.verificationClass === 'geographically_verified'
  ).length;
  const photoVerified = BRINDABAN_CAMPUS_INVENTORY.filter(
    (r) => r.verificationClass === 'photographically_verified'
  ).length;
  const partiallyReconstructed = BRINDABAN_CAMPUS_INVENTORY.filter(
    (r) => r.verificationClass === 'partially_reconstructed'
  ).length;
  const approximateMissingRef = BRINDABAN_CAMPUS_INVENTORY.filter(
    (r) => r.verificationClass === 'approximate_missing_ref'
  ).length;
  return {
    total,
    geoVerified,
    photoVerified,
    partiallyReconstructed,
    approximateMissingRef,
    acres: BRINDABAN_CAMPUS_AREA_ACRES,
  };
}
