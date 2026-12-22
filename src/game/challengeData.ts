import {
  AchievementBadgeDef,
  ChallengeDef,
  CharacterAccessory,
  CharacterOutfit,
} from './types';

export const ACHIEVEMENT_BADGES: AchievementBadgeDef[] = [
  {
    id: 'badge-cha-champ',
    title: 'Cha Champion',
    description: 'Delivered piping-hot tea before the gossipy crowd complained.',
    iconKey: 'coffee',
  },
  {
    id: 'badge-cng-maestro',
    title: 'CNG Maestro',
    description: 'Parked a three-wheeler cleanly inside the Pourashava zone.',
    iconKey: 'car',
  },
  {
    id: 'badge-bargain-king',
    title: 'Bargain King',
    description: 'Out-talked the Chowdhury Bazar shopkeeper with top-tier haggling.',
    iconKey: 'tag',
  },
  {
    id: 'badge-lens-legend',
    title: 'Lens Legend',
    description: 'Captured iconic Habiganj town landmarks on camera.',
    iconKey: 'camera',
  },
  {
    id: 'badge-sandal-detective',
    title: 'Sandal Detective',
    description: 'Recovered the legendary missing rubber sandal from the plaza.',
    iconKey: 'search',
  },
  {
    id: 'badge-mistri-master',
    title: 'Mistri Master',
    description: 'Sorted out Montu Mistri’s wild vehicle parts quiz in time.',
    iconKey: 'wrench',
  },
  {
    id: 'badge-city-allstar',
    title: 'City All-Star',
    description: 'Conquered a high-difficulty Baper Shohor skill trial.',
    iconKey: 'trophy',
  },
  {
    id: 'badge-shohor-boss',
    title: 'Shohor Boss',
    description: 'Completed the ultimate Baper Shohor adventure challenge.',
    iconKey: 'crown',
  },
];

export const UNLOCKABLE_OUTFITS: {
  id: CharacterOutfit;
  label: string;
  desc: string;
  unlockHint?: string;
}[] = [
  { id: 'college', label: 'College Shirt', desc: 'Brindaban campus crisp look' },
  { id: 'casual', label: 'Casual Polo', desc: 'Everyday street polo & jeans' },
  { id: 'panjabi', label: 'Festive Panjabi', desc: 'Traditional embroidered kurta' },
  { id: 'blazer', label: 'Civic Blazer', desc: 'Tailored evening jacket' },
  {
    id: 'rickshaw_legend',
    label: 'Ustad Orange Vest',
    desc: 'Bold urban orange street jacket',
    unlockHint: 'Win Rickshaw Race',
  },
  {
    id: 'shohor_boss',
    label: 'Shohor Boss Kurta',
    desc: 'Royal charcoal & warm gold crest',
    unlockHint: 'Win Great Bargaining',
  },
];

export const UNLOCKABLE_ACCESSORIES: {
  id: CharacterAccessory;
  label: string;
  unlockHint?: string;
}[] = [
  { id: 'none', label: 'None' },
  { id: 'sun_cap', label: 'Urban Cap', unlockHint: 'Win Balloon Collector' },
  { id: 'tea_cup', label: 'Hot Cha Cup', unlockHint: 'Win Tea Delivery' },
  { id: 'sunglasses', label: 'Boss Shades', unlockHint: 'Win Overconfident Driver' },
  { id: 'camera', label: 'City Camera', unlockHint: 'Win Funny Photographer' },
  { id: 'golden_scarf', label: 'Gold Scarf', unlockHint: 'Win Collectible Hunt' },
];

export const UNLOCKABLE_PAINTS: {
  hex: string;
  label: string;
  unlockHint: string;
}[] = [
  { hex: '#d4af37', label: 'Baper Gold', unlockHint: 'Win CNG Parking Master' },
  { hex: '#ea580c', label: 'Urban Orange', unlockHint: 'Win Driving Time Trial' },
  { hex: '#0ea5e9', label: 'Khowai Sky', unlockHint: 'Win Lost Tourist' },
  { hex: '#f59e0b', label: 'Marigold Rush', unlockHint: 'Win Traffic Puzzle' },
  { hex: '#9333ea', label: 'Festive Plum', unlockHint: 'Win Street Food Critic' },
  { hex: '#14b8a6', label: 'Monsoon Teal', unlockHint: 'Win Precision Parking' },
];

/**
 * All 24 Baper Shohor Challenges anchored to real verified Habiganj corridors & plazas.
 * Zero water/building collisions; harmless, fictional, comedy-first design.
 */
export const CHALLENGES: ChallengeDef[] = [
  // === A. FUNNY CITY CHALLENGES (1–8) ===
  {
    id: 'fc-rickshaw-race',
    index: 1,
    title: 'Rickshaw Race',
    category: 'funny_city',
    difficulty: 'medium',
    mechanic: 'checkpoints',
    requiredVehicle: 'rickshaw',
    timeLimitSec: 115,
    description:
      'Pedal a cheerful Bangla cycle rickshaw along a safe town route from Town Hall Road to Bot-tola Chottor before the neighborhood bragging rights expire.',
    shortObjective: 'Ride rickshaw through 4 safe town checkpoints',
    funHint: 'Babul Ustad insists leaning forward adds +2 km/h. Probably false.',
    startX: -12,
    startZ: -64,
    startYaw: Math.PI,
    waypoints: [
      { x: -12, z: -20, label: 'Town Hall Corner', radius: 11 },
      { x: -135, z: -22, label: 'Station Link Turn', radius: 11 },
      { x: -262, z: -18, label: 'College Road North', radius: 11 },
      { x: -272, z: 315, label: 'Bot-tola Chottor Finish', radius: 13 },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 650,
      xp: 120,
      outfitId: 'rickshaw_legend',
    },
  },
  {
    id: 'fc-cng-parking',
    index: 2,
    title: 'CNG Parking Master',
    category: 'funny_city',
    difficulty: 'medium',
    mechanic: 'parking',
    requiredVehicle: 'cng',
    timeLimitSec: 70,
    description:
      'Slide a classic green Habiganj CNG auto-rickshaw smoothly inside the marked bay near Pourashava without scratching anyone’s pride.',
    shortObjective: 'Park CNG neatly inside the marked bay',
    funHint: 'Slow down under 5 km/h inside the green glowing bay to lock parking!',
    startX: -10,
    startZ: -255,
    startYaw: Math.PI,
    waypoints: [
      {
        x: -14,
        z: -348,
        label: 'Pourashava CNG Bay',
        radius: 6.5,
        yaw: Math.PI,
      },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 600,
      xp: 115,
      badgeId: 'badge-cng-maestro',
      vehiclePaintHex: '#d4af37',
      vehiclePaintLabel: 'Baper Gold',
    },
  },
  {
    id: 'fc-wrong-turn',
    index: 3,
    title: 'Wrong Turn Challenge',
    category: 'funny_city',
    difficulty: 'medium',
    mechanic: 'checkpoints',
    requiredVehicle: 'any',
    timeLimitSec: 105,
    description:
      'Kader Chacha gave "totally crystal clear" directions—follow the delightfully confusing uncle hints to reach the real finish line.',
    shortObjective: 'Decode 4 confusing uncle-style clues',
    funHint: 'Trust the golden beacon more than Chacha’s waving hand.',
    startX: -12,
    startZ: -64,
    startYaw: 0,
    waypoints: [
      { x: -12, z: -180, label: 'Go straight-ish', radius: 11, cue: 'Chacha: "একদম সোজা... মানে একটু বামে!"' },
      { x: -140, z: -200, label: 'Definitely not left', radius: 11, cue: 'Chacha: "যেখানে লাল গরু নাই, ওখানে দাঁড়াও!"' },
      { x: -12, z: -340, label: 'Wait—Pourashava!', radius: 11, cue: 'Chacha: "পৌরসভার পাশে যে চা দোকান, ওটা ছাড়িয়ে যাও!"' },
      { x: -220, z: -1150, label: 'Chowdhury Bazar', radius: 15, cue: 'Chacha: "এইতো! বাজার এসে গেছে—আমি আগেই বলেছিলাম!"' },
    ],
    unlockMinCompleted: 1,
    reward: {
      coinsBDT: 700,
      xp: 130,
    },
  },
  {
    id: 'fc-tea-delivery',
    index: 4,
    title: 'Tea Delivery Challenge',
    category: 'funny_city',
    difficulty: 'medium',
    mechanic: 'checkpoints',
    requiredVehicle: 'any',
    timeLimitSec: 95,
    description:
      'Deliver three piping-hot cups of Malai Cha from Town Hall to thirsty regulars before the foam disappears and the gossip stops.',
    shortObjective: 'Deliver 3 hot tea orders before time runs out',
    funHint: 'Take a motorcycle or CNG for quick delivery along Main Road.',
    startX: -12,
    startZ: -64,
    startYaw: Math.PI,
    waypoints: [
      { x: -16, z: -48, label: 'Order 1: Razzak Bhai', radius: 9, cue: '“ভাই! চিনি একটু কম, আর আড্ডা একটু বেশি!”' },
      { x: -255, z: -24, label: 'Order 2: Zilla Parishad Desk', radius: 10, cue: '“ধন্যবাদ! বিস্কুট ভিজিয়ে খাওয়ার আগেই পৌঁছেছে!”' },
      { x: 100, z: 242, label: 'Order 3: Montu Mistri', radius: 11, cue: '“আহ! এই চা খেয়ে আমার সব রেঞ্চ খুঁজে পেলাম!”' },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 650,
      xp: 125,
      badgeId: 'badge-cha-champ',
      accessoryId: 'tea_cup',
    },
  },
  {
    id: 'fc-market-shopping',
    index: 5,
    title: 'Market Shopping Challenge',
    category: 'funny_city',
    difficulty: 'medium',
    mechanic: 'checkpoints',
    requiredVehicle: 'any',
    timeLimitSec: 120,
    description:
      'Dash between Habiganj’s busiest commercial shopfronts to grab emergency snacks, soap, notebooks, and one very shiny mug.',
    shortObjective: 'Pick up requested items at 4 local shops',
    funHint: 'Follow the glowing beacons outside each shopfront.',
    startX: -12,
    startZ: -64,
    startYaw: Math.PI,
    waypoints: [
      { x: -16, z: -135, label: 'Soap & Shampoo Shop', radius: 10, cue: 'Grabbed extra-bubbly soap!' },
      { x: -16, z: -305, label: 'Stationery Corner', radius: 10, cue: 'Grabbed 3 notebooks that vanish on Day 1.' },
      { x: -256, z: 18, label: 'College Road Store', radius: 10, cue: 'Grabbed spicy chanachur!' },
      { x: -14, z: 14, label: 'Town Hall Gift Shop', radius: 10, cue: 'Grabbed a glittery tea mug!' },
    ],
    unlockMinCompleted: 1,
    reward: {
      coinsBDT: 700,
      xp: 130,
    },
  },
  {
    id: 'fc-lost-tourist',
    index: 6,
    title: 'Lost Tourist',
    category: 'funny_city',
    difficulty: 'easy',
    mechanic: 'checkpoints',
    requiredVehicle: 'foot',
    timeLimitSec: 0,
    description:
      'David the confused tourist swears he turned left toward the ocean. Guide him calmly past 3 authentic Habiganj landmarks!',
    shortObjective: 'Escort David across 3 iconic landmarks',
    funHint: 'Easy untimed stroll around Town Hall and Shaheed Minar.',
    startX: 2,
    startZ: 12,
    startYaw: Math.PI,
    waypoints: [
      { x: 6, z: 18, label: 'Central Shaheed Minar', radius: 9, cue: 'David: "Whoa, peaceful landmark! Wait—no beach here?"' },
      { x: -12, z: -64, label: 'Town Hall Road Origin', radius: 9, cue: 'David: "Love the rickshaw bells! Feels like a parade!"' },
      { x: -260, z: 22, label: 'Brindaban College Gate', radius: 12, cue: 'David: "Best campus tour ever! Five stars!"' },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 450,
      xp: 90,
      vehiclePaintHex: '#0ea5e9',
      vehiclePaintLabel: 'Khowai Sky',
    },
  },
  {
    id: 'fc-traffic-puzzle',
    index: 7,
    title: 'Traffic Puzzle',
    category: 'funny_city',
    difficulty: 'hard',
    mechanic: 'obstacle_course',
    requiredVehicle: 'cng',
    timeLimitSec: 95,
    description:
      'Thread a CNG safely through a harmless glowing cone slalom near Back Road and Jalal Stadium—bumping cones triggers playful honks and adds penalty time!',
    shortObjective: 'Weave through 5 gates avoiding soft cones',
    funHint: 'Slow steering wins clean runs—every cone bump adds +4 seconds.',
    startX: -12,
    startZ: 145,
    startYaw: Math.PI,
    waypoints: [
      { x: -12, z: 185, label: 'Slalom Gate 1', radius: 8 },
      { x: -26, z: 215, label: 'Slalom Gate 2', radius: 8 },
      { x: -8, z: 242, label: 'Slalom Gate 3', radius: 8 },
      { x: -24, z: 268, label: 'Slalom Gate 4', radius: 8 },
      { x: -12, z: 300, label: 'Clean Exit Gate', radius: 10 },
    ],
    obstacles: [
      { x: -18, z: 196 },
      { x: -6, z: 206 },
      { x: -18, z: 228 },
      { x: -20, z: 254 },
      { x: -6, z: 274 },
      { x: -18, z: 286 },
    ],
    unlockMinCompleted: 2,
    reward: {
      coinsBDT: 950,
      xp: 185,
      vehiclePaintHex: '#f59e0b',
      vehiclePaintLabel: 'Marigold Rush',
    },
  },
  {
    id: 'fc-balloon-collector',
    index: 8,
    title: 'Balloon Collector',
    category: 'funny_city',
    difficulty: 'easy',
    mechanic: 'collectibles',
    requiredVehicle: 'foot',
    timeLimitSec: 90,
    collectibleLabel: 'Balloon',
    description:
      'A festival vendor accidentally released eight bright floating balloons along Town Hall Road. Jog around and catch every last one!',
    shortObjective: 'Collect 8 floating festival balloons',
    funHint: 'Hold Sprint to grab them smoothly along the safe central corridor.',
    startX: -10,
    startZ: -64,
    startYaw: Math.PI,
    waypoints: [
      { x: -6, z: -48, label: 'Balloon 1', radius: 3.6 },
      { x: -14, z: -26, label: 'Balloon 2', radius: 3.6 },
      { x: -4, z: -4, label: 'Balloon 3', radius: 3.6 },
      { x: 6, z: 16, label: 'Balloon 4', radius: 3.6 },
      { x: -10, z: 34, label: 'Balloon 5', radius: 3.6 },
      { x: -22, z: 14, label: 'Balloon 6', radius: 3.6 },
      { x: -18, z: -86, label: 'Balloon 7', radius: 3.6 },
      { x: -4, z: -112, label: 'Balloon 8', radius: 3.6 },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 500,
      xp: 100,
      accessoryId: 'sun_cap',
    },
  },

  // === B. COMEDY MISSIONS (9–16) ===
  {
    id: 'cm-overconfident-driver',
    index: 9,
    title: 'The Overconfident Driver',
    category: 'comedy_mission',
    difficulty: 'medium',
    mechanic: 'checkpoints',
    requiredVehicle: 'cng',
    timeLimitSec: 88,
    description:
      'A loud passenger swears he knows a "shortcut faster than a helicopter." Cruise through 4 stops while listening to his hilarious commentary.',
    shortObjective: 'Complete the CNG ride through 4 commentary stops',
    funHint: 'Ignore his boasting and follow the glowing street rings calmly.',
    startX: -16,
    startZ: -72,
    startYaw: Math.PI,
    waypoints: [
      { x: -16, z: 20, label: 'Stop 1: Town Hall', radius: 10, cue: 'Passenger: "এই মোড়ে আমি চোখ বন্ধ করেই টার্ন নিই!"' },
      { x: -14, z: 165, label: 'Stop 2: Main Rd South', radius: 10, cue: 'Passenger: "দেখলেন! আমার উপদেশেই সবুজ সিগন্যাল মিলল!"' },
      { x: 96, z: 244, label: 'Stop 3: Court Junction', radius: 11, cue: 'Passenger: "আরে ভাই, আপনি তো আমার চেয়েও ভালো চালান!"' },
      { x: 266, z: 406, label: 'Stop 4: Hospital Rd', radius: 13, cue: 'Passenger: "পৌঁছে গেছি! আমার নেভিগেশনের জবাব নাই!"' },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 700,
      xp: 135,
      accessoryId: 'sunglasses',
    },
  },
  {
    id: 'cm-lazy-delivery-boy',
    index: 10,
    title: 'The Lazy Delivery Boy',
    category: 'comedy_mission',
    difficulty: 'medium',
    mechanic: 'checkpoints',
    requiredVehicle: 'any',
    timeLimitSec: 110,
    description:
      'Deliver 3 urgent parcels while fighting off irresistible distractions—free cha invites, cricket score updates, and suspiciously comfy benches.',
    shortObjective: 'Resist 3 distractions and deliver all parcels',
    funHint: 'Don’t stop to debate cricket rankings until the last drop-off!',
    startX: -12,
    startZ: -64,
    startYaw: 0,
    waypoints: [
      { x: -12, z: -210, label: 'Parcel 1: Roadside Booth', radius: 10, cue: 'Distraction: "ভাই, দুই মিনিট বসে চা খান?" — STAY STRONG!' },
      { x: -12, z: -365, label: 'Parcel 2: Pourashava Gate', radius: 11, cue: 'Distraction: "বাংলাদেশের স্কোর কত?" — KEEP MOVING!' },
      { x: -245, z: -198, label: 'Parcel 3: High School Gate', radius: 12, cue: 'Parcel delivered! Nap officially approved!' },
    ],
    unlockMinCompleted: 1,
    reward: {
      coinsBDT: 680,
      xp: 130,
    },
  },
  {
    id: 'cm-uncles-list',
    index: 11,
    title: "Uncle's Impossible Shopping List",
    category: 'comedy_mission',
    difficulty: 'hard',
    mechanic: 'checkpoints',
    requiredVehicle: 'any',
    timeLimitSec: 135,
    description:
      'Kader Chacha handed you the most unreasonable list in Sylhet division: 4.5 tomatoes, square mangoes, whisper-quiet onions, and tea that is hot yet cold.',
    shortObjective: 'Hunt 5 absurd items across Habiganj shops',
    funHint: 'Every shopkeeper has a hilarious reaction waiting.',
    startX: -12,
    startZ: -64,
    startYaw: 0,
    waypoints: [
      { x: -16, z: -48, label: '4.5 Tomatoes', radius: 9, cue: 'Shopkeeper: "আধা টমেটো কাঁচি দিয়ে কেটে দেব নাকি ভাই?"' },
      { x: -14, z: -155, label: 'Square Mangoes', radius: 10, cue: 'Shopkeeper: "আম কি ইটের ভাটা থেকে আনবো?"' },
      { x: -14, z: -290, label: 'Silent Onions', radius: 10, cue: 'Shopkeeper: "কাঁদাবেন না—এগুলো খুব ইমোশনাল পিঁয়াজ!"' },
      { x: -252, z: -22, label: 'Left-handed Spoon', radius: 10, cue: 'Shopkeeper: "উল্টো করে ধরলেই বাঁ-হাতের হয়ে যাবে!"' },
      { x: -220, z: -1158, label: 'Warm-Cold Tea', radius: 14, cue: 'Rafiq Mia: "এক কাপ চা, এক গ্লাস পানি—চাচার জন্য স্পেশাল!"' },
    ],
    unlockMinCompleted: 2,
    reward: {
      coinsBDT: 1100,
      xp: 210,
    },
  },
  {
    id: 'cm-missing-sandal',
    index: 12,
    title: 'The Missing Sandal',
    category: 'comedy_mission',
    difficulty: 'easy',
    mechanic: 'search_clue',
    requiredVehicle: 'foot',
    timeLimitSec: 90,
    description:
      'Shila Apa misplaced her prized blue rubber sandal near Town Hall Plaza. Check the glowing clue spots—three are decoys, one is the real legend!',
    shortObjective: 'Investigate glowing clues to find the real sandal',
    funHint: 'One spot holds an empty biscuit wrapper, another a confused pigeon note.',
    startX: -8,
    startZ: -8,
    startYaw: Math.PI,
    waypoints: [
      { x: 4, z: 12, label: 'Clue: Suspicious Leaf', radius: 3.4, isDecoy: true, cue: 'Just a banana leaf! Keep sniffing, detective!' },
      { x: -18, z: 22, label: 'Clue: Blue Wrapper', radius: 3.4, isDecoy: true, cue: 'Wait... that’s a chanachur packet, not a sandal.' },
      { x: 10, z: -14, label: 'Clue: Lonely Cork', radius: 3.4, isDecoy: true, cue: 'Nope! Someone dropped a tea biscuit here.' },
      { x: -10, z: 32, label: 'THE MISSING SANDAL!', radius: 3.6, isDecoy: false, cue: 'FOUND IT! Shila Apa cheers across the whole plaza!' },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 520,
      xp: 105,
      badgeId: 'badge-sandal-detective',
    },
  },
  {
    id: 'cm-funny-photographer',
    index: 13,
    title: 'The Funny Photographer',
    category: 'comedy_mission',
    difficulty: 'easy',
    mechanic: 'photo',
    requiredVehicle: 'any',
    timeLimitSec: 0,
    description:
      'Snap dramatic, overly serious postcard photos at 3 favorite Habiganj spots using the Photo Snap button when you reach each glowing frame.',
    shortObjective: 'Take 3 landmark photos around town',
    funHint: 'Look for the Snap Photo prompt whenever you step inside a golden ring!',
    startX: -12,
    startZ: -55,
    startYaw: Math.PI,
    waypoints: [
      { x: 6, z: 18, label: 'Shaheed Minar Frame', radius: 11, cue: 'Say "Misti Doi!" — Great shot!' },
      { x: -12, z: -64, label: 'Town Hall Angle', radius: 11, cue: 'Classic civic frame! Even a crow photobombed.' },
      { x: -255, z: -24, label: 'Zilla Parishad Pose', radius: 12, cue: 'Magazine cover worthy! Totally professional.' },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 550,
      xp: 110,
      badgeId: 'badge-lens-legend',
      accessoryId: 'camera',
    },
  },
  {
    id: 'cm-street-food-critic',
    index: 14,
    title: 'The Street Food Critic',
    category: 'comedy_mission',
    difficulty: 'medium',
    mechanic: 'minigame',
    miniGameType: 'street_food',
    requiredVehicle: 'foot',
    timeLimitSec: 120,
    description:
      'You are Habiganj’s pickiest fictional food blogger! Visit the Town Hall stall corner and ace the playful Fuchka, Malai Cha & Jhalmuri taste quiz.',
    shortObjective: 'Reach the stall & complete the Food Critic mini-game',
    funHint: 'No real-world eating needed—just pick the funniest honest critic review!',
    startX: -16,
    startZ: -48,
    startYaw: Math.PI,
    waypoints: [
      { x: -16, z: -48, label: 'Street Food Corner', radius: 9 },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 750,
      xp: 145,
      vehiclePaintHex: '#9333ea',
      vehiclePaintLabel: 'Festive Plum',
    },
  },
  {
    id: 'cm-confused-mechanic',
    index: 15,
    title: 'The Confused Mechanic',
    category: 'comedy_mission',
    difficulty: 'hard',
    mechanic: 'minigame',
    miniGameType: 'mechanic',
    requiredVehicle: 'any',
    timeLimitSec: 90,
    description:
      'Montu Mistri mixed up every vehicle part label in his toolbox! Reach him near Court Area and solve the timed Vehicle Parts Identification puzzle.',
    shortObjective: 'Visit Montu Mistri & identify all vehicle parts',
    funHint: 'Read fast—don’t call a radiator a tea kettle!',
    startX: 90,
    startZ: 242,
    startYaw: 0,
    waypoints: [
      { x: 94, z: 242, label: 'Montu Mistri Toolbox', radius: 10 },
    ],
    unlockMinCompleted: 1,
    reward: {
      coinsBDT: 900,
      xp: 180,
      badgeId: 'badge-mistri-master',
    },
  },
  {
    id: 'cm-great-bargaining',
    index: 16,
    title: 'The Great Bargaining Challenge',
    category: 'comedy_mission',
    difficulty: 'hard',
    mechanic: 'minigame',
    miniGameType: 'bargaining',
    requiredVehicle: 'any',
    timeLimitSec: 120,
    description:
      'Razzak Bhai wants ৳1,800 for a fancy umbrella worth ৳450. Use sharp Bangla haggling tactics to win the deal before his patience meter runs dry!',
    shortObjective: 'Beat Razzak Bhai in the Bargaining Mini-Game',
    funHint: 'Friendly jokes keep patience high while slashing the asking price!',
    startX: -16,
    startZ: -48,
    startYaw: 0,
    waypoints: [
      { x: -16, z: -48, label: 'Razzak Bhai Shopfront', radius: 9 },
    ],
    unlockMinCompleted: 2,
    reward: {
      coinsBDT: 1200,
      xp: 240,
      badgeId: 'badge-bargain-king',
      outfitId: 'shohor_boss',
    },
  },

  // === C. SKILL CHALLENGES (17–24) ===
  {
    id: 'sk-precision-parking',
    index: 17,
    title: 'Precision Parking',
    category: 'skill_challenge',
    difficulty: 'hard',
    mechanic: 'parking',
    requiredVehicle: 'car',
    timeLimitSec: 60,
    description:
      'Align the Urban Sedan cleanly inside the narrow Town Hall bay with smooth throttle control and accurate heading angle.',
    shortObjective: 'Park sedan precisely aligned inside target bay',
    funHint: 'Keep speed near 0 km/h and nose pointing straight down the bay.',
    startX: -14,
    startZ: 125,
    startYaw: Math.PI,
    waypoints: [
      { x: -16, z: 22, label: 'Sedan Precision Bay', radius: 5.5, yaw: Math.PI },
    ],
    unlockMinCompleted: 2,
    reward: {
      coinsBDT: 950,
      xp: 190,
      vehiclePaintHex: '#14b8a6',
      vehiclePaintLabel: 'Monsoon Teal',
    },
  },
  {
    id: 'sk-driving-trial',
    index: 18,
    title: 'Driving Time Trial',
    category: 'skill_challenge',
    difficulty: 'hard',
    mechanic: 'checkpoints',
    requiredVehicle: 'motorcycle',
    timeLimitSec: 80,
    description:
      'Run a clean, controlled commuter motorcycle time trial across Habiganj’s broad municipal connectors from Court Area to Bus Station.',
    shortObjective: 'Hit 4 safe checkpoints within 80 seconds',
    funHint: 'Smooth corner entry on wide roads beats jerky braking.',
    startX: 102,
    startZ: 245,
    startYaw: -Math.PI / 2,
    waypoints: [
      { x: -18, z: 245, label: 'Sector 1: Main Junction', radius: 12 },
      { x: -155, z: 265, label: 'Sector 2: Back Rd', radius: 12 },
      { x: -272, z: 325, label: 'Sector 3: Bot-tola', radius: 13 },
      { x: -355, z: 985, label: 'Finish: Bus Terminal', radius: 16 },
    ],
    unlockMinCompleted: 3,
    reward: {
      coinsBDT: 1150,
      xp: 220,
      badgeId: 'badge-city-allstar',
      vehiclePaintHex: '#ea580c',
      vehiclePaintLabel: 'Urban Orange',
    },
  },
  {
    id: 'sk-walking-nav',
    index: 19,
    title: 'Walking Navigation',
    category: 'skill_challenge',
    difficulty: 'easy',
    mechanic: 'checkpoints',
    requiredVehicle: 'foot',
    timeLimitSec: 115,
    description:
      'Read the urban compass and stroll smartly across 4 town checkpoints around Pourashava and Town Hall without needing a ride.',
    shortObjective: 'Navigate on foot to 4 city markers',
    funHint: 'Follow the cyan/gold arrow on your minimap radar!',
    startX: -12,
    startZ: -64,
    startYaw: 0,
    waypoints: [
      { x: -12, z: -140, label: 'Checkpoint 1: Central Rd', radius: 9 },
      { x: -12, z: -260, label: 'Checkpoint 2: Mid Town', radius: 9 },
      { x: -4, z: -368, label: 'Checkpoint 3: Pourashava', radius: 10 },
      { x: -12, z: -64, label: 'Checkpoint 4: Return Home', radius: 10 },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 480,
      xp: 95,
    },
  },
  {
    id: 'sk-landmark-photo',
    index: 20,
    title: 'Landmark Photography',
    category: 'skill_challenge',
    difficulty: 'medium',
    mechanic: 'photo',
    requiredVehicle: 'any',
    timeLimitSec: 140,
    description:
      'Complete a timed photo assignment across 4 verified Habiganj landmarks for the annual Baper Shohor postcard edition.',
    shortObjective: 'Capture 4 verified landmarks on time',
    funHint: 'Use the camera icon / [E] inside each glowing frame!',
    startX: -12,
    startZ: -64,
    startYaw: 0,
    waypoints: [
      { x: -4, z: -368, label: 'Pourashava Office', radius: 12 },
      { x: -246, z: -202, label: 'Habiganj Govt. High School', radius: 12 },
      { x: -260, z: 22, label: 'Brindaban College Gate', radius: 13 },
      { x: 6, z: 18, label: 'Shaheed Minar', radius: 11 },
    ],
    unlockMinCompleted: 1,
    reward: {
      coinsBDT: 800,
      xp: 160,
    },
  },
  {
    id: 'sk-obstacle-course',
    index: 21,
    title: 'Obstacle Course',
    category: 'skill_challenge',
    difficulty: 'hard',
    mechanic: 'obstacle_course',
    requiredVehicle: 'foot',
    timeLimitSec: 75,
    description:
      'Sprint and weave cleanly through 6 glowing agility gates around Town Hall Road while dodging harmless practice cones.',
    shortObjective: 'Run through 6 gates cleanly without bumps',
    funHint: 'Jump or sidestep wide around orange cones to avoid +4s time penalties.',
    startX: -10,
    startZ: -80,
    startYaw: Math.PI,
    waypoints: [
      { x: -12, z: -55, label: 'Gate 1', radius: 4.5 },
      { x: -4, z: -32, label: 'Gate 2', radius: 4.5 },
      { x: -16, z: -10, label: 'Gate 3', radius: 4.5 },
      { x: 0, z: 12, label: 'Gate 4', radius: 4.5 },
      { x: -14, z: 30, label: 'Gate 5', radius: 4.5 },
      { x: -6, z: 48, label: 'Finish Gate', radius: 5.5 },
    ],
    obstacles: [
      { x: -10, z: -42 },
      { x: -10, z: -20 },
      { x: -8, z: 2 },
      { x: -6, z: 22 },
      { x: -10, z: 38 },
    ],
    unlockMinCompleted: 2,
    reward: {
      coinsBDT: 880,
      xp: 175,
    },
  },
  {
    id: 'sk-memory-challenge',
    index: 22,
    title: 'Memory Challenge',
    category: 'skill_challenge',
    difficulty: 'medium',
    mechanic: 'minigame',
    miniGameType: 'memory',
    requiredVehicle: 'any',
    timeLimitSec: 90,
    description:
      'Memorize and replay a growing sequence of iconic Habiganj landmarks right from the town square.',
    shortObjective: 'Complete the 4-round Landmark Memory Puzzle',
    funHint: 'Can launch immediately right from the plaza—watch the golden flash!',
    startX: -10,
    startZ: -64,
    startYaw: Math.PI,
    waypoints: [
      { x: -10, z: -64, label: 'Town Hall Plaza', radius: 12 },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 700,
      xp: 140,
    },
  },
  {
    id: 'sk-delivery-route',
    index: 23,
    title: 'Delivery Route Challenge',
    category: 'skill_challenge',
    difficulty: 'medium',
    mechanic: 'checkpoints',
    requiredVehicle: 'cng',
    timeLimitSec: 120,
    description:
      'Run an efficient 4-stop municipal courier loop linking Pourashava, College Road, Court Area, and Sadar Hospital.',
    shortObjective: 'Complete all 4 CNG courier stops',
    funHint: 'Check your minimap dashes before turning at intersections.',
    startX: -16,
    startZ: -72,
    startYaw: 0,
    waypoints: [
      { x: -4, z: -368, label: 'Stop 1: Pourashava', radius: 12 },
      { x: -255, z: -24, label: 'Stop 2: Zilla Parishad', radius: 12 },
      { x: 100, z: 245, label: 'Stop 3: Court Area', radius: 12 },
      { x: 274, z: 416, label: 'Stop 4: Sadar Hospital', radius: 14 },
    ],
    unlockMinCompleted: 3,
    reward: {
      coinsBDT: 980,
      xp: 195,
      badgeId: 'badge-shohor-boss',
    },
  },
  {
    id: 'sk-collectible-hunt',
    index: 24,
    title: 'Collectible Hunt',
    category: 'skill_challenge',
    difficulty: 'easy',
    mechanic: 'collectibles',
    requiredVehicle: 'foot',
    timeLimitSec: 0,
    collectibleLabel: 'Golden Cup',
    description:
      'Six shimmering Golden Tea Cups are hidden along safe sidewalks between Town Hall and Shaheed Minar. Find all 6 at your own relaxed pace!',
    shortObjective: 'Find all 6 hidden Golden Tea Cups',
    funHint: 'Keep your eyes peeled for glowing golden beacons spinning near curbs.',
    startX: -10,
    startZ: -64,
    startYaw: Math.PI,
    waypoints: [
      { x: -18, z: -98, label: 'Golden Cup 1', radius: 3.5 },
      { x: -4, z: -60, label: 'Golden Cup 2', radius: 3.5 },
      { x: -16, z: -18, label: 'Golden Cup 3', radius: 3.5 },
      { x: 8, z: 6, label: 'Golden Cup 4', radius: 3.5 },
      { x: 2, z: 36, label: 'Golden Cup 5', radius: 3.5 },
      { x: -18, z: 42, label: 'Golden Cup 6', radius: 3.5 },
    ],
    unlockMinCompleted: 0,
    reward: {
      coinsBDT: 580,
      xp: 120,
      accessoryId: 'golden_scarf',
    },
  },
];

export function getChallengeById(id: string): ChallengeDef | undefined {
  return CHALLENGES.find((c) => c.id === id);
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekKey(): string {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1);
  const diffDays = Math.floor((now.getTime() - start.getTime()) / 86400000);
  const week = Math.ceil((diffDays + start.getDay() + 1) / 7);
  return `${now.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function getDailyChallenge(): ChallengeDef {
  const key = getTodayKey();
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  const unlockedPool = CHALLENGES.filter((c) => c.unlockMinCompleted <= 1);
  return unlockedPool[hash % unlockedPool.length] ?? CHALLENGES[0];
}

export function getWeeklyChallenge(): ChallengeDef {
  const key = getWeekKey();
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 37 + key.charCodeAt(i)) >>> 0;
  const weeklyPool = CHALLENGES.filter((c) => c.difficulty !== 'easy');
  return weeklyPool[hash % weeklyPool.length] ?? CHALLENGES[1];
}

export const DAILY_BONUS_COINS = 300;
export const DAILY_BONUS_XP = 80;
export const WEEKLY_BONUS_COINS = 750;
export const WEEKLY_BONUS_XP = 180;

export function isChallengeUnlocked(c: ChallengeDef, completedCount: number): boolean {
  return completedCount >= c.unlockMinCompleted;
}

export function getPlayerLevelFromXp(xp: number): {
  level: number;
  currentInLevel: number;
  nextLevelXp: number;
  title: string;
} {
  const perLevel = 250;
  const level = Math.floor(xp / perLevel) + 1;
  const titles = [
    'Street Rookie',
    'Cha Runner',
    'Bazar Explorer',
    'CNG Regular',
    'Town Legend',
    'Baper Shohor Boss',
  ];
  return {
    level,
    currentInLevel: xp % perLevel,
    nextLevelXp: perLevel,
    title: titles[Math.min(titles.length - 1, level - 1)],
  };
}
