import { worldToGeo } from './geoProjection';
import { BuildingDef } from './types';

export type PhotoReferenceStatus =
  | 'osm_verified_footprint'
  | 'institutional_text_reference'
  | 'representative_local_only';

export type VerificationConfidence = 'verified' | 'partial_reference' | 'approximate_local';

export interface CollegeRoadBuildingRecord {
  id: string;
  name: string;
  bengaliName: string;
  lat: number;
  lon: number;
  x: number;
  z: number;
  width: number;
  depth: number;
  floors: number;
  category: BuildingDef['category'];
  entrancePos: { x: number; z: number };
  facingDirection: 'North' | 'South' | 'East' | 'West' | 'Northeast' | 'Northwest' | 'Southeast' | 'Southwest';
  photoReferenceStatus: PhotoReferenceStatus;
  confidence: VerificationConfidence;
  completionStatus: 'completed';
  approximationNote: string;
  buildingDef: BuildingDef;
}

export const BOTTOLA_CHOTTOR = (() => {
  const x = -267;
  const z = 342;
  const geo = worldToGeo(x, z);
  return {
    id: 'bottola-chottor',
    name: 'Bot-tola Chottor (College Road)',
    bengaliName: 'বটতলা চত্বর',
    x,
    z,
    radius: 4.4,
    lat: Number(geo.lat.toFixed(6)),
    lon: Number(geo.lon.toFixed(6)),
    description:
      'Historic junction plaza connecting College Road, Brindaban Govt. College Main Gate, and Back Road; campus Bot Gach stands just inside the Main Gate.',
  };
})();

function makeEntrance(x: number, z: number, depth: number, rotY: number): { x: number; z: number } {
  // Local +Z is front entrance in architecture.ts
  const sin = Math.sin(rotY);
  const cos = Math.cos(rotY);
  return {
    x: Number((x + sin * (depth * 0.5 + 1.5)).toFixed(1)),
    z: Number((z + cos * (depth * 0.5 + 1.5)).toFixed(1)),
  };
}

function record(
  def: BuildingDef,
  bengaliName: string,
  facingDirection: CollegeRoadBuildingRecord['facingDirection'],
  photoReferenceStatus: PhotoReferenceStatus,
  confidence: VerificationConfidence,
  approximationNote: string
): CollegeRoadBuildingRecord {
  const geo = worldToGeo(def.x, def.z);
  return {
    id: def.id,
    name: def.name,
    bengaliName,
    lat: Number(geo.lat.toFixed(6)),
    lon: Number(geo.lon.toFixed(6)),
    x: def.x,
    z: def.z,
    width: def.width,
    depth: def.depth,
    floors: def.floors,
    category: def.category,
    entrancePos: makeEntrance(def.x, def.z, def.depth, def.rotationY),
    facingDirection,
    photoReferenceStatus,
    confidence,
    completionStatus: 'completed',
    approximationNote,
    buildingDef: def,
  };
}

/**
 * Building-by-Building Inventory for College Road & Immediate Brindaban Neighborhood (Habiganj Pourashava)
 * Every entry records verified coordinates (where publicly documented) or honest corridor-aligned
 * local approximations, avoiding duplicate street facades.
 */
export const COLLEGE_ROAD_INVENTORY: CollegeRoadBuildingRecord[] = [
  // === 1. VERIFIED & INSTITUTIONAL LANDMARKS ALONG COLLEGE ROAD ===
  // Main Brindaban Govt. College campus reconstruction lives in brindabanCampusData.ts.
  record(
    {
      id: 'cr-zilla-parishad-auditorium',
      name: 'Zilla Parishad Auditorium Cum Community Center',
      signboardText: 'ZILLA PARISHAD AUDITORIUM & COMMUNITY CENTER',
      district: 'College Road',
      ward: 5,
      category: 'government',
      provenance: 'master_plan_corridor',
      sourceNote: 'Habiganj Zilla Parishad (zphabiganj.gov.bd) · College Rd / Sadar Hub',
      x: -232,
      z: -25,
      width: 38,
      depth: 24,
      floors: 2,
      rotationY: -Math.PI / 2,
      color: '#efe9dc',
      accentColor: '#047857',
      roofType: 'auditorium',
      facadeVariant: 'auditorium',
      balconyStyle: 'none',
      lWing: true,
      compoundWall: true,
      verifiedModel: true,
      enterable: true,
      interiorLabel: 'Zilla Parishad Auditorium Main Foyer',
    },
    'জেলা পরিষদ অডিটোরিয়াম কাম কমিউনিটি সেন্টার',
    'West',
    'institutional_text_reference',
    'partial_reference',
    'Confirmed Zilla Parishad civic community hall along the College Road / Sadar corridor; exact cadastral parcel edges not publicly published so footprint is corridor-aligned.'
  ),
  record(
    {
      id: 'cr-roses-school',
      name: 'The Roses Collectorate School (College Rd Annex)',
      signboardText: 'THE ROSES COLLECTORATE SCHOOL',
      district: 'College Road',
      ward: 5,
      category: 'school',
      provenance: 'master_plan_corridor',
      sourceNote: 'BANBEIS Registry · College Road, Habiganj Sadar',
      x: -222,
      z: -135,
      width: 30,
      depth: 18,
      floors: 3,
      rotationY: -Math.PI / 2,
      color: '#f0e2d0',
      accentColor: '#be123c',
      roofType: 'civic_arch',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'full',
      compoundWall: true,
      verifiedModel: true,
    },
    'দ্য রোজেস কালেক্টরেট স্কুল',
    'West',
    'institutional_text_reference',
    'partial_reference',
    'Verified on BANBEIS educational directory along College Road; 3-storey school facade modeled in local Bangladeshi educational style.'
  ),

  // === 2. WEST SIDE OF COLLEGE ROAD (NORTH -> SOUTH: SCHOOL GATE TO BRINDABAN NORTH) ===
  record(
    {
      id: 'cr-prof-bari',
      name: "College Quarter Professor's Residence",
      district: 'College Road',
      ward: 4,
      category: 'small_house',
      provenance: 'approximate_local',
      x: -222,
      z: -175,
      width: 17,
      depth: 12,
      floors: 2,
      rotationY: -Math.PI / 2,
      color: '#e9dfd0',
      accentColor: '#0f766e',
      roofType: 'flat_tank',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'split',
      verifiedModel: false,
    },
    'প্রফেসর কোয়ার্টার বাসভবন',
    'West',
    'representative_local_only',
    'approximate_local',
    'Representative 2-storey residential home along northern College Road; awaiting verified parcel photo.'
  ),
  record(
    {
      id: 'cr-alamin-pharmacy',
      name: 'Al-Amin Pharmacy & Book Corner',
      signboardText: 'AL-AMIN PHARMACY & BOOKS',
      district: 'College Road',
      ward: 5,
      category: 'shop',
      provenance: 'approximate_local',
      x: -244,
      z: -150,
      width: 16,
      depth: 11,
      floors: 2,
      rotationY: -Math.PI / 2,
      color: '#dbe6ee',
      accentColor: '#0284c7',
      roofType: 'flat_tank',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'full',
      verifiedModel: false,
    },
    'আল-আমিন ফার্মেসি',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative College Road pharmacy & student shopfront; signage & facade approximate local typology.'
  ),
  record(
    {
      id: 'cr-khowai-residency',
      name: 'Khowai View College Road Residency',
      district: 'College Road',
      ward: 4,
      category: 'apartment',
      provenance: 'approximate_local',
      x: -298,
      z: -78,
      width: 22,
      depth: 15,
      floors: 5,
      rotationY: Math.PI / 2,
      color: '#e4d8ca',
      accentColor: '#b45309',
      roofType: 'flat_tank',
      facadeVariant: 'terracotta',
      balconyStyle: 'split',
      lWing: true,
      verifiedModel: false,
    },
    'খোয়াই ভিউ রেসিডেন্সি',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative 5-storey apartment block on west College Road; exact dimensions approximate.'
  ),
  record(
    {
      id: 'cr-desh-coaching',
      name: 'Desh Computer, Print & Coaching Center',
      signboardText: 'DESH COMPUTER & COACHING',
      district: 'College Road',
      ward: 4,
      category: 'commercial',
      provenance: 'approximate_local',
      x: -302,
      z: -24,
      width: 20,
      depth: 14,
      floors: 4,
      rotationY: Math.PI / 2,
      color: '#d8e2ec',
      accentColor: '#1d4ed8',
      roofType: 'flat_tank',
      facadeVariant: 'modern_glass',
      balconyStyle: 'none',
      verifiedModel: false,
    },
    'দেশ কম্পিউটার ও কোচিং সেন্টার',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative multi-storey student coaching & commercial glass plaza along College Road.'
  ),
  record(
    {
      id: 'cr-rajnagar-east-bari',
      name: 'Rajnagar East Heritage Tin-Roof Bari',
      district: 'College Road',
      ward: 4,
      category: 'small_house',
      provenance: 'approximate_local',
      x: -306,
      z: 28,
      width: 16,
      depth: 11,
      floors: 1,
      rotationY: Math.PI / 2,
      color: '#e8d7c3',
      accentColor: '#15803d',
      roofType: 'gable_tin',
      facadeVariant: 'tin_verandah',
      balconyStyle: 'none',
      verifiedModel: false,
    },
    'রাজনগর পূর্ব টিনশেড বাড়ি',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative single-storey Bangladeshi brick-and-corrugated-tin homestead with verandah.'
  ),
  record(
    {
      id: 'cr-college-mosque',
      name: 'College Road Central Jame Mosque',
      signboardText: 'COLLEGE ROAD JAME MOSQUE',
      district: 'College Road',
      ward: 4,
      category: 'mosque',
      provenance: 'approximate_local',
      x: -315,
      z: 86,
      width: 24,
      depth: 20,
      floors: 2,
      rotationY: Math.PI / 2,
      color: '#ecfdf5',
      accentColor: '#059669',
      roofType: 'dome',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'none',
      verifiedModel: false,
    },
    'কলেজ রোড কেন্দ্রীয় জামে মসজিদ',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative neighborhood mosque with dome and corner minaret serving College Road residents & students.'
  ),
  record(
    {
      id: 'cr-photocopy-hub',
      name: 'College Road Photocopy & Book Binding',
      signboardText: 'STUDENT PHOTOCOPY & PRINT',
      district: 'College Road',
      ward: 4,
      category: 'shop',
      provenance: 'approximate_local',
      x: -316,
      z: 142,
      width: 15,
      depth: 10,
      floors: 1,
      rotationY: Math.PI / 2,
      color: '#f1e5d3',
      accentColor: '#c2410c',
      roofType: 'gable_tin',
      facadeVariant: 'tin_verandah',
      balconyStyle: 'none',
      verifiedModel: false,
      enterable: true,
      interiorLabel: 'Student Photocopy & Stationery Counter',
    },
    'স্টুডেন্ট ফটোকপি ও প্রিন্ট',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative roadside student photocopy & printing shop near Brindaban North turn.'
  ),

  // === 3. EAST SIDE OF COLLEGE ROAD (BETWEEN ZILLA PARISHAD & BRINDABAN NORTH) ===
  record(
    {
      id: 'cr-khowai-lab',
      name: 'Habiganj Academic & Diagnostic Complex',
      signboardText: 'COLLEGE ROAD PLAZA',
      district: 'College Road',
      ward: 5,
      category: 'commercial',
      provenance: 'approximate_local',
      x: -232,
      z: -80,
      width: 24,
      depth: 16,
      floors: 4,
      rotationY: -Math.PI / 2,
      color: '#e2e8f0',
      accentColor: '#0369a1',
      roofType: 'flat_tank',
      facadeVariant: 'modern_glass',
      balconyStyle: 'full',
      verifiedModel: false,
    },
    'কলেজ রোড প্লাজা',
    'West',
    'representative_local_only',
    'approximate_local',
    'Representative 4-storey commercial plaza north of Zilla Parishad Auditorium.'
  ),
  record(
    {
      id: 'cr-shikkhok-apt',
      name: 'Shikkhok Palli Teachers Apartments',
      district: 'College Road',
      ward: 5,
      category: 'apartment',
      provenance: 'approximate_local',
      x: -236,
      z: 34,
      width: 24,
      depth: 16,
      floors: 5,
      rotationY: -Math.PI / 2,
      color: '#dfd0be',
      accentColor: '#7c2d12',
      roofType: 'flat_tank',
      facadeVariant: 'terracotta',
      balconyStyle: 'arched',
      lWing: true,
      verifiedModel: false,
    },
    'শিক্ষক পল্লী অ্যাপার্টমেন্টস',
    'West',
    'representative_local_only',
    'approximate_local',
    'Representative 5-storey brick-toned residential apartment building on east College Road.'
  ),
  record(
    {
      id: 'cr-shapna-stationery',
      name: 'Shapna Stationery & Gift House',
      signboardText: 'SHAPNA STATIONERY',
      district: 'College Road',
      ward: 5,
      category: 'shop',
      provenance: 'approximate_local',
      x: -288,
      z: 54,
      width: 14,
      depth: 10,
      floors: 2,
      rotationY: Math.PI / 2,
      color: '#e7dfd4',
      accentColor: '#0f766e',
      roofType: 'flat_tank',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'split',
      verifiedModel: false,
    },
    'স্বপ্না স্টেশনারী',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative 2-storey stationery & bookshop building on west College Road.'
  ),

  // === 4. BRINDABAN CAMPUS FRONT ROAD (BRINDABAN NORTH -> BOT-TOLA CHOTTOR / GATE) ===
  record(
    {
      id: 'cr-brindaban-hostel',
      name: 'Brindaban College Shah Jalal Student Hostel',
      signboardText: 'SHAH JALAL CHHATRABASH',
      district: 'College Road',
      ward: 4,
      category: 'apartment',
      provenance: 'approximate_local',
      x: -344,
      z: 232,
      width: 28,
      depth: 16,
      floors: 4,
      rotationY: Math.PI / 2,
      color: '#d8cbb8',
      accentColor: '#991b1b',
      roofType: 'flat_tank',
      facadeVariant: 'colonial_brick',
      balconyStyle: 'full',
      verifiedModel: false,
    },
    'বৃন্দাবন কলেজ ছাত্রাবাস',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative 4-storey student dormitory block west of Brindaban Campus Front Road.'
  ),
  record(
    {
      id: 'cr-book-house',
      name: 'Brindaban Book House & Publications',
      signboardText: 'BRINDABAN BOOK HOUSE',
      district: 'College Road',
      ward: 4,
      category: 'shop',
      provenance: 'approximate_local',
      x: -316,
      z: 244,
      width: 16,
      depth: 11,
      floors: 2,
      rotationY: Math.PI / 2,
      color: '#e5ddd0',
      accentColor: '#1d4ed8',
      roofType: 'flat_tank',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'split',
      verifiedModel: false,
      enterable: true,
      interiorLabel: 'Academic Textbooks & Stationary Shop',
    },
    'বৃন্দাবন বুক হাউস',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative college bookstore opposite Brindaban Campus Front Road.'
  ),
  record(
    {
      id: 'cr-bottola-cafe',
      name: 'Bot-tola Cha & Singara Corner',
      signboardText: 'BOT-TOLA TEA & SNACKS',
      district: 'College Road',
      ward: 4,
      category: 'shop',
      provenance: 'approximate_local',
      x: -314,
      z: 274,
      width: 14,
      depth: 10,
      floors: 1,
      rotationY: Math.PI / 2,
      color: '#f2e0c9',
      accentColor: '#b45309',
      roofType: 'gable_tin',
      facadeVariant: 'tin_verandah',
      balconyStyle: 'none',
      verifiedModel: false,
      enterable: true,
      interiorLabel: 'Student Tea & Singara Cafe',
    },
    'বটতলা চা ও সিঙ্গারা কর্নার',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative single-storey student cafe & tea corner near Bot-tola Chottor.'
  ),
  record(
    {
      id: 'cr-bank-plaza',
      name: 'College Gate Commercial & ATM Plaza',
      signboardText: 'COLLEGE GATE BANK & PLAZA',
      district: 'College Road',
      ward: 4,
      category: 'commercial',
      provenance: 'approximate_local',
      x: -246,
      z: 256,
      width: 22,
      depth: 15,
      floors: 4,
      rotationY: -Math.PI / 2,
      color: '#dce5ee',
      accentColor: '#047857',
      roofType: 'flat_tank',
      facadeVariant: 'modern_glass',
      balconyStyle: 'full',
      verifiedModel: false,
    },
    'কলেজ গেট ব্যাংক ও বাণিজ্যিক প্লাজা',
    'West',
    'representative_local_only',
    'approximate_local',
    'Representative 4-storey bank booth & commercial plaza east of Brindaban Campus Front Road.'
  ),
  record(
    {
      id: 'cr-campus-bakery',
      name: 'Campus Corner Bakery & Juice Bar',
      signboardText: 'CAMPUS BAKERY & SWEETS',
      district: 'College Road',
      ward: 4,
      category: 'shop',
      provenance: 'approximate_local',
      x: -248,
      z: 278,
      width: 16,
      depth: 11,
      floors: 2,
      rotationY: -Math.PI / 2,
      color: '#f3e5d6',
      accentColor: '#dc2626',
      roofType: 'flat_tank',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'arched',
      verifiedModel: false,
    },
    'ক্যাম্পাস কর্নার বেকারি ও সুইটস',
    'West',
    'representative_local_only',
    'approximate_local',
    'Representative student bakery & confectionery facing Brindaban Campus Front Road.'
  ),
  record(
    {
      id: 'cr-greenview-flats',
      name: 'College Road Greenview Flats',
      district: 'College Road',
      ward: 4,
      category: 'apartment',
      provenance: 'approximate_local',
      x: -206,
      z: 222,
      width: 22,
      depth: 15,
      floors: 5,
      rotationY: -Math.PI / 2,
      color: '#dbe4dc',
      accentColor: '#15803d',
      roofType: 'flat_tank',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'split',
      verifiedModel: false,
    },
    'কলেজ রোড গ্রিনভিউ ফ্ল্যাটস',
    'West',
    'representative_local_only',
    'approximate_local',
    'Representative 5-storey apartment complex between College Road and Back Road.'
  ),
  record(
    {
      id: 'cr-courtyard-house',
      name: 'Brindaban Lane Brick Courtyard Bari',
      district: 'College Road',
      ward: 4,
      category: 'small_house',
      provenance: 'approximate_local',
      x: -334,
      z: 326,
      width: 15,
      depth: 11,
      floors: 1,
      rotationY: Math.PI / 2,
      color: '#e5d4c2',
      accentColor: '#7c2d12',
      roofType: 'gable_tin',
      facadeVariant: 'tin_verandah',
      balconyStyle: 'none',
      verifiedModel: false,
    },
    'বৃন্দাবন লেন বাড়ি',
    'East',
    'representative_local_only',
    'approximate_local',
    'Representative 1-storey courtyard homestead west of College Road.'
  ),
  record(
    {
      id: 'cr-habiganj-traders',
      name: 'College Gate Hardware & Electric Store',
      signboardText: 'COLLEGE GATE TRADERS',
      district: 'College Road',
      ward: 4,
      category: 'shop',
      provenance: 'approximate_local',
      x: -316,
      z: 356,
      width: 16,
      depth: 11,
      floors: 2,
      rotationY: Math.PI,
      color: '#dce1e7',
      accentColor: '#334155',
      roofType: 'tin_shed',
      facadeVariant: 'plaster_balcony',
      balconyStyle: 'none',
      verifiedModel: false,
    },
    'কলেজ গেট ট্রেডার্স',
    'North',
    'representative_local_only',
    'approximate_local',
    'Representative 2-storey local retail shop south of Podder Bari Bridge approach.'
  ),
  record(
    {
      id: 'cr-podder-approach-cottage',
      name: 'College Quarter Residential Cottage',
      district: 'College Road',
      ward: 4,
      category: 'small_house',
      provenance: 'approximate_local',
      x: -292,
      z: 182,
      width: 16,
      depth: 11,
      floors: 2,
      rotationY: Math.PI / 2,
      color: '#ebd9c6',
      accentColor: '#0369a1',
      roofType: 'flat_tank',
      facadeVariant: 'terracotta',
      balconyStyle: 'full',
      verifiedModel: false,
    },
    'কলেজ কোয়ার্টার বাসভবন',
    'West',
    'representative_local_only',
    'approximate_local',
    'Representative 2-storey residential home north of Back Road outside the Brindaban College compound.'
  ),
];

export const COLLEGE_ROAD_BUILDINGS: BuildingDef[] = COLLEGE_ROAD_INVENTORY.map((r) => r.buildingDef);

export function getCollegeRoadVerificationStats() {
  const total = COLLEGE_ROAD_INVENTORY.length;
  const verified = COLLEGE_ROAD_INVENTORY.filter((r) => r.confidence === 'verified').length;
  const partialReference = COLLEGE_ROAD_INVENTORY.filter((r) => r.confidence === 'partial_reference').length;
  const approximateLocal = COLLEGE_ROAD_INVENTORY.filter((r) => r.confidence === 'approximate_local').length;
  return {
    total,
    verified,
    partialReference,
    approximateLocal,
    completed: COLLEGE_ROAD_INVENTORY.filter((r) => r.completionStatus === 'completed').length,
  };
}
