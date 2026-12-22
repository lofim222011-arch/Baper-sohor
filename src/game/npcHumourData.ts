import { NpcPersonalityId } from './types';

export interface HumorousNpcLine {
  bangla: string;
  english: string;
  context?: 'any' | 'rain' | 'night' | 'vehicle' | 'challenge';
}

export interface NpcPersonalityDef {
  id: NpcPersonalityId;
  title: string;
  lines: HumorousNpcLine[];
}

export interface FunnyNpcSpawnDef {
  id: string;
  name: string;
  role: string;
  personality: NpcPersonalityId;
  x: number;
  z: number;
  shirtColor: string;
  withBackpack?: boolean;
}

export const NPC_PERSONALITIES: Record<NpcPersonalityId, NpcPersonalityDef> = {
  funny_shopkeeper: {
    id: 'funny_shopkeeper',
    title: 'Funny Shopkeeper',
    lines: [
      {
        bangla: 'ভাই, দাম একদম ফিক্সড... শুধু আপনার জন্য ৫০ টাকা বেশি! মজা করলাম, বসুন!',
        english: 'Fixed price, brother—just 50 taka extra for you! Kidding, sit down!',
        context: 'any',
      },
      {
        bangla: 'চৌধুরী বাজারে এসে দরদাম না করলে তো হবিগঞ্জের বাতাসই রাগ করে!',
        english: 'If you don’t bargain at Chowdhury Bazar, even the Habiganj breeze gets offended!',
        context: 'any',
      },
      {
        bangla: 'বৃষ্টিতে দোকানে এলেন? জিনিস কিনেন আর না কিনেন, ছাতাটা ঠিকমতো ঝাড়েন ভাই!',
        english: 'Came in from the rain? Buy or not, just shake that umbrella properly!',
        context: 'rain',
      },
      {
        bangla: 'এই ঘড়িটা খাঁটি বিদেশি—পাশের গলির কারিগর নিজ হাতে পালিশ করেছে!',
        english: '100% imported watch—polished right in the next alley by hand!',
        context: 'any',
      },
      {
        bangla: 'রাতেও শপিং? ভাই, আপনি কি বউয়ের লিস্ট হারিয়ে ফেলেছেন?',
        english: 'Shopping this late? Did you lose your family’s grocery list?',
        context: 'night',
      },
      {
        bangla: 'দরদাম করাটা শিল্প! চ্যালেঞ্জ জিতলে আমিই আপনাকে এক কাপ চা খাওয়াবো!',
        english: 'Bargaining is art! Win the challenge and tea is on me!',
        context: 'challenge',
      },
    ],
  },
  talkative_tea_seller: {
    id: 'talkative_tea_seller',
    title: 'Talkative Tea Seller',
    lines: [
      {
        bangla: 'মামা, দুধ-চা নাকি লাল-চা? আমার চা খেলে মানুষ Wi-Fi ছাড়াই সব খবর জেনে যায়!',
        english: 'Milk tea or black tea? One sip here and you catch all town gossip without Wi-Fi!',
        context: 'any',
      },
      {
        bangla: 'বৃষ্টি মানেই আদা-চা আর আড্ডা! আজ কেটলি থামবেই না!',
        english: 'Rain means ginger tea and endless adda! The kettle refuses to rest today!',
        context: 'rain',
      },
      {
        bangla: 'সারা হবিগঞ্জে কার কবে বিয়ে, কে CNG-তে ছাতা ফেলে গেছে—সব হিসাব এই কেটলির কাছে!',
        english: 'Every wedding and every umbrella forgotten in a CNG—this kettle knows it all!',
        context: 'any',
      },
      {
        bangla: 'ভাই, গাড়ি চালিয়ে এসেছেন? আগে এক কাপ খান, তারপর ব্রেক-ক্লাচ ঠিকমতো বুঝবেন!',
        english: 'Driving around town? Have one cup first so your brakes behave!',
        context: 'vehicle',
      },
      {
        bangla: 'রাত হয়ে গেছে তবু চা শেষ হয়নি—বাপের শহরের মানুষ ঘুমের আগেও এক চুমুক চায়!',
        english: 'Late night and the tea still steams—Baper Shohor never sleeps before a final sip!',
        context: 'night',
      },
      {
        bangla: 'চা ডেলিভারি করতে গেলে কাপ ঠান্ডা করবেন না—মুরুব্বিরা আবার রিভিউ কেটে দেবে!',
        english: 'Don’t let the cups cool during delivery—the elders will deduct star ratings!',
        context: 'challenge',
      },
    ],
  },
  confused_tourist: {
    id: 'confused_tourist',
    title: 'Confused Tourist',
    lines: [
      {
        bangla: 'এক্সকিউজ মি ভাই! গুগল ম্যাপ বলছে আমি ব্রিজের ওপর, কিন্তু সামনে একটা গরুর রিকশা? (Wait, which way is Shaheed Minar?)',
        english: 'Excuse me! My map insists turn left into a tea stall—where is Shaheed Minar?',
        context: 'any',
      },
      {
        bangla: 'হবিগঞ্জের রিকশার বেল এত মিষ্টি যে আমার মনে হচ্ছে আমি কনসার্টে আছি!',
        english: 'Rickshaw bells here sound so musical I feel like I wandered into a street concert!',
        context: 'any',
      },
      {
        bangla: 'ওহ নো! বৃষ্টি এলো! চাচা বললেন "এক মিনিট লাগবে", সেটা কি বাংলা মিনিট?',
        english: 'Rain again! Uncle said “one minute away”—is that a standard or local minute?',
        context: 'rain',
      },
      {
        bangla: 'বাহ, আপনি দারুণ গাড়ি চালান! আমাকে কি ফ্রি একটা হবিগঞ্জ সিটি ট্যুর দেবেন?',
        english: 'Nice ride! Any chance of a free Habiganj sightseeing lap?',
        context: 'vehicle',
      },
      {
        bangla: 'আমি শুধু খোয়াই নদী আর বটতলা দেখতে এসেছিলাম, এখন নিজেই হারিয়ে গেছি!',
        english: 'I only came to see Khowai River and Bot-tola—now I am officially lost!',
        context: 'challenge',
      },
    ],
  },
  overconfident_rickshaw_driver: {
    id: 'overconfident_rickshaw_driver',
    title: 'Overconfident Rickshaw Driver',
    lines: [
      {
        bangla: 'ওস্তাদ, আমার রিকশা দেখেছেন? স্পোর্টস কারও আমার বেল শুনলে সাইড দেয়!',
        english: 'Seen my rickshaw, boss? Even sports cars pull over when they hear my bell!',
        context: 'any',
      },
      {
        bangla: 'বলেন কোথায় যাবেন—পৌরসভা, কলেজ রোড নাকি চাঁদ? ভাড়া কিন্তু যুক্তিসংগত!',
        english: 'Pourashava, College Road, or the Moon? Fair fare, guaranteed!',
        context: 'any',
      },
      {
        bangla: 'রাস্তায় পানি থাকলেও চিন্তা নাই, আমার প্যাডেলে টার্বো ফিট করা আছে!',
        english: 'Rain puddles? No worries—these pedals come factory-fitted with pure confidence!',
        context: 'rain',
      },
      {
        bangla: 'বাহ, CNG/গাড়ি নিয়ে বেরিয়েছেন? তবে সরু গলিতে কিন্তু আমার রিকশাই রাজা!',
        english: 'Nice wheels! Still, in narrow bazaar lanes, the cycle rickshaw stays king!',
        context: 'vehicle',
      },
      {
        bangla: 'রেস জিততে চাইলে সোজা চালান, বাম-ডানে তাকালেই বন্ধুরা চায়ে ডাকবে!',
        english: 'Want to win the race? Look ahead or friends will wave you down for tea!',
        context: 'challenge',
      },
    ],
  },
  friendly_local_uncle: {
    id: 'friendly_local_uncle',
    title: 'Friendly Local Uncle',
    lines: [
      {
        bangla: 'ভাতিজা! সোজা যাবে, তারপর হালকা বাঁকা... না না, প্রথমে ডানে... যাই হোক, মানুষজনকে জিজ্ঞেস কোরো!',
        english: 'Go straight, then slightly curvy—actually turn right first—anyway, just ask around!',
        context: 'any',
      },
      {
        bangla: 'আমাদের সময়ে আমরা টাউন হল থেকে কলেজ রোড হেঁটে যেতাম—এখন তো সবাই চ্যালেঞ্জ খেলে!',
        english: 'In my day we walked Town Hall to College Road—now everyone runs city challenges!',
        context: 'any',
      },
      {
        bangla: 'এই যে বৃষ্টি—ছাতা না নিয়ে বেরিয়েছ? মা শুনলে তো আজ আমাকেই বকবেন!',
        english: 'Out in the rain without an umbrella? Your mother will scold me too!',
        context: 'rain',
      },
      {
        bangla: 'রাত হয়ে গেছে ভাতিজা, সাবধানে হাঁটো আর হেডলাইট জ্বালিয়ে রেখো!',
        english: 'It’s getting late, nephew—keep those headlights on and watch the turns!',
        context: 'night',
      },
      {
        bangla: 'ভালো করে বাজার কোরো! সাড়ে চারটা টমেটো আর ঠান্ডা গরম চা আনতে ভুলে যেও না!',
        english: 'Shop carefully! Don’t forget four-and-a-half tomatoes and warm-cold tea!',
        context: 'challenge',
      },
    ],
  },
  funny_mechanic: {
    id: 'funny_mechanic',
    title: 'Funny Mechanic',
    lines: [
      {
        bangla: 'হর্ন বাজে না? কোনো ব্যাপার না—তার আর একটু টেপ লাগালেই একদম নতুন হয়ে যাবে!',
        english: 'Horn not working? A bit of wire and tape and it’s practically brand new!',
        context: 'any',
      },
      {
        bangla: 'ভাই, আমার গ্যারেজে স্প্যানার হারানো যায়, কিন্তু আত্মবিশ্বাস কখনো হারায় না!',
        english: 'I lose wrenches every morning, brother, never my confidence!',
        context: 'any',
      },
      {
        bangla: 'ব্রেক একটু কিচকিচ করছে? ওটা তো গাড়ির আনন্দ প্রকাশের গান!',
        english: 'Brakes squeaking? That’s just the vehicle singing out of pure joy!',
        context: 'vehicle',
      },
      {
        bangla: 'রাতেও টিউনিং? শুধু ব্যাটারি আর ফ্যান বেল্ট গুলিয়ে ফেলবেন না!',
        english: 'Night-time repairs? Just don’t mix up the battery and the fan belt!',
        context: 'night',
      },
      {
        bangla: 'সঠিক পার্টস চিনলেই পাজল জিতে যাবেন—আর আমাকে কিন্তু চা খাওয়াতে হবে!',
        english: 'Pick the right parts to ace the puzzle—and you owe me a cup of tea!',
        context: 'challenge',
      },
    ],
  },
  busy_market_customer: {
    id: 'busy_market_customer',
    title: 'Busy Market Customer',
    lines: [
      {
        bangla: 'দাঁড়ান ভাই, দশটা ব্যাগ হাতে—আর ফোনটা কানেই বাজছে! কাঁচাবাজারে পা ফেলার জায়গা নাই!',
        english: 'Hold on, juggling ten bags while my phone won’t stop ringing in this market!',
        context: 'any',
      },
      {
        bangla: 'বাসা থেকে বলল শুধু ধনেপাতা আনতে... এখন ব্যাগে ইলিশ, ডিম, ঝালমুড়ি সব ঢুকে গেছে!',
        english: 'They only asked for coriander... somehow hilsa, eggs, and jhalmuri sneaked in!',
        context: 'any',
      },
      {
        bangla: 'বৃষ্টি পড়তেই সবজির দাম রকেট হয়ে গেল! রিকশাওয়ালা ভাইও ভাড়া বাড়িয়ে দিয়েছে!',
        english: 'One raindrop and vegetable prices shoot up like a rocket!',
        context: 'rain',
      },
      {
        bangla: 'স্যান্ডেলটা কোথায় গেল রে! বাজারে ভিড়ে একটা চটি হারিয়ে গেলে আর খবর নাই!',
        english: 'Where did that sandal vanish? Lose a slipper in this crowd and it’s a mystery!',
        context: 'challenge',
      },
      {
        bangla: 'ভাই একটু সাইড দেন, আমার ফুচকা ঠান্ডা হয়ে গেলে আমি আর কথা বলবো না!',
        english: 'Excuse me please—if my fuchka gets soggy I am refusing to talk to anyone!',
        context: 'vehicle',
      },
    ],
  },
};

export const EXTRA_FUNNY_NPCS: FunnyNpcSpawnDef[] = [
  {
    id: 'npc-funny-razzak',
    name: 'Razzak Bhai',
    role: 'Funny Shopkeeper (Town Hall Rd)',
    personality: 'funny_shopkeeper',
    x: -16,
    z: -48,
    shirtColor: '#ea580c',
  },
  {
    id: 'npc-funny-david',
    name: 'David',
    role: 'Confused Tourist (Shaheed Minar)',
    personality: 'confused_tourist',
    x: 6,
    z: 14,
    shirtColor: '#38bdf8',
    withBackpack: true,
  },
  {
    id: 'npc-funny-babul',
    name: 'Babul Ustad',
    role: 'Overconfident Rickshaw Driver',
    personality: 'overconfident_rickshaw_driver',
    x: -268,
    z: 36,
    shirtColor: '#d97706',
  },
  {
    id: 'npc-funny-kader',
    name: 'Kader Chacha',
    role: 'Friendly Local Uncle (Pourashava)',
    personality: 'friendly_local_uncle',
    x: -18,
    z: -332,
    shirtColor: '#0f766e',
  },
  {
    id: 'npc-funny-montu',
    name: 'Montu Mistri',
    role: 'Funny Mechanic (Court Area)',
    personality: 'funny_mechanic',
    x: 94,
    z: 242,
    shirtColor: '#b91c1c',
  },
  {
    id: 'npc-funny-shila',
    name: 'Shila Apa',
    role: 'Busy Market Customer (Back Rd)',
    personality: 'busy_market_customer',
    x: -112,
    z: 248,
    shirtColor: '#c026d3',
  },
];

// Map existing named NPCs to hilarious personalities without breaking their roles or locations
export const EXISTING_NPC_PERSONALITY_MAP: Record<string, NpcPersonalityId> = {
  'npc-rafiq': 'talkative_tea_seller',
  'npc-clerk': 'friendly_local_uncle',
  'npc-doctor': 'friendly_local_uncle',
  'npc-student': 'overconfident_rickshaw_driver',
  'npc-professor': 'confused_tourist',
  'npc-dispatcher': 'funny_mechanic',
};

export function pickHumorousNpcLine(
  personalityId: NpcPersonalityId,
  lastIndex: number,
  context: { isRain: boolean; isNight: boolean; inVehicle: boolean; inChallenge: boolean }
): { index: number; text: string } {
  const def = NPC_PERSONALITIES[personalityId];
  const all = def.lines;
  const preferredTags: HumorousNpcLine['context'][] = [];
  if (context.inChallenge) preferredTags.push('challenge');
  if (context.isRain) preferredTags.push('rain');
  if (context.isNight) preferredTags.push('night');
  if (context.inVehicle) preferredTags.push('vehicle');

  let candidates = all
    .map((line, idx) => ({ line, idx }))
    .filter(({ line, idx }) => idx !== lastIndex && preferredTags.includes(line.context));

  if (candidates.length === 0) {
    candidates = all
      .map((line, idx) => ({ line, idx }))
      .filter(({ idx }) => idx !== lastIndex);
  }
  if (candidates.length === 0) {
    return { index: 0, text: `${all[0].bangla} — "${all[0].english}"` };
  }

  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  return {
    index: pick.idx,
    text: `${pick.line.bangla}  (${pick.line.english})`,
  };
}
