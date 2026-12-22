import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  Compass,
  Flame,
  Landmark,
  MapPin,
  Tag,
  Wrench,
  X,
} from 'lucide-react';
import { ChallengeMiniGameType } from '../game/types';

interface ChallengeMiniGameModalProps {
  type: ChallengeMiniGameType;
  onComplete: (success: boolean, note?: string) => void;
  onCancel: () => void;
}

const FOOD_ROUNDS = [
  {
    dish: 'Crisp Town Hall Fuchka',
    stall: 'Station Link Cart',
    prompt: 'The vendor asks: "How was the crunch and tamarind water balance?"',
    options: [
      { label: 'Legendary crunch! Give it 5/5 & extra tok.', correct: true, reply: 'Vendor beams: "ভাতিজা, পরের বার দুইটা ফ্রি!"' },
      { label: 'Too crispy, please boil the fuchka.', correct: false, reply: 'Vendor faints dramatically from culinary shock!' },
      { label: 'Needs three spoons of motor oil.', correct: false, reply: 'Montu Mistri approves, everyone else runs!' },
    ],
  },
  {
    dish: 'Double-Foam Malai Cha',
    stall: 'Chowdhury Bazar Tea Kettle',
    prompt: 'Rafiq Mia raises his eyebrow: "Will this cha keep the gossipers awake?"',
    options: [
      { label: 'Serve it piping hot with biscuits on the side!', correct: true, reply: 'Rafiq Mia: "১০০% খাঁটি আড্ডার চা!"' },
      { label: 'Blend it with raw potatoes.', correct: false, reply: 'The tea kettle refuses to pour another drop.' },
      { label: 'Freeze it into a brick.', correct: false, reply: 'Everyone politely switches tea stalls.' },
    ],
  },
  {
    dish: 'Spicy Evening Jhalmuri',
    stall: 'Shaheed Minar Corner',
    prompt: 'The jhalmuri mama grins: "Final critic verdict before sunset?"',
    options: [
      { label: 'Add mustard oil, lime & crispy chanachur — perfection!', correct: true, reply: 'Crowd cheers! Top fictional food critic award!' },
      { label: 'Skip the muri and just hand me a newspaper cone.', correct: false, reply: 'Very low-calorie, zero stars!' },
      { label: 'Replace lime with dish soap.', correct: false, reply: 'Health inspector instantly ends the review.' },
    ],
  },
];

const MECHANIC_ROUNDS = [
  {
    symptom: 'Montu Mistri asks: "Which part actually stops a rolling CNG safely?"',
    options: ['Brake Pads & Drum', 'Radio Antenna', 'Rear Mirror Sticker'],
    answer: 0,
  },
  {
    symptom: '"Which part gives a fresh morning spark to start the engine?"',
    options: ['Seat Cushion', 'Spark Plug', 'Side Mudguard'],
    answer: 1,
  },
  {
    symptom: '"Headlights look sleepy at night—what supplies electrical power?"',
    options: ['Horn Bell', 'Floor Mat', 'Battery'],
    answer: 2,
  },
  {
    symptom: '"Steering wobbles slightly—which rubber item meets the asphalt?"',
    options: ['Tire & Tread', 'Dashboard Idol', 'Rain Wiper Cap'],
    answer: 0,
  },
];

const MEMORY_TILES = [
  { id: 0, label: 'Shaheed Minar', icon: Landmark, color: 'bg-[#d4af37]' },
  { id: 1, label: 'Town Hall', icon: Compass, color: 'bg-[#ea580c]' },
  { id: 2, label: 'Cha Stall', icon: Coffee, color: 'bg-emerald-500' },
  { id: 3, label: 'Bot-tola', icon: MapPin, color: 'bg-sky-500' },
];

export const ChallengeMiniGameModal: React.FC<ChallengeMiniGameModalProps> = ({
  type,
  onComplete,
  onCancel,
}) => {
  // Shared step state
  const [step, setStep] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Street Food Critic state
  const [foodScore, setFoodScore] = useState(0);

  // Mechanic timer state
  const [mechTime, setMechTime] = useState(30);
  useEffect(() => {
    if (type !== 'mechanic') return;
    const t = window.setInterval(() => {
      setMechTime((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          onComplete(false, 'Montu Mistri ran out of patience and reached for duct tape!');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [type, onComplete]);

  // Bargaining state
  const [price, setPrice] = useState(1800);
  const [patience, setPatience] = useState(100);
  const [shopReply, setShopReply] = useState(
    'Razzak Bhai: "খাঁটি ডিজাইনার ছাতা! দাম মাত্র ১,৮০০ টাকা—এক পয়সাও কম না!" (Fixed price ৳1,800!)'
  );
  const targetPrice = 650;

  // Memory state
  const [sequence, setSequence] = useState<number[]>([]);
  const [playerSeq, setPlayerSeq] = useState<number[]>([]);
  const [litTile, setLitTile] = useState<number | null>(null);
  const [showingSeq, setShowingSeq] = useState(false);

  const playMemoryRound = (seq: number[]) => {
    setShowingSeq(true);
    setPlayerSeq([]);
    seq.forEach((tileIdx, i) => {
      window.setTimeout(() => {
        setLitTile(tileIdx);
        window.setTimeout(() => setLitTile(null), 380);
      }, 450 + i * 620);
    });
    window.setTimeout(() => setShowingSeq(false), 450 + seq.length * 620);
  };

  useEffect(() => {
    if (type !== 'memory') return;
    const initial = [Math.floor(Math.random() * 4), Math.floor(Math.random() * 4)];
    setSequence(initial);
    playMemoryRound(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const handleBargainMove = (move: 'joke' | 'fair' | 'walk_away' | 'lowball') => {
    if (move === 'joke') {
      const nextPrice = Math.max(450, price - 360);
      const nextPatience = Math.min(100, patience - 8);
      setPrice(nextPrice);
      setPatience(nextPatience);
      setShopReply('Razzak Bhai laughs: "ভালো জোক বলেছেন! যান, আপনার জন্য দাম কমালাম!"');
      if (nextPrice <= targetPrice) {
        onComplete(true, `Deal locked at ৳${nextPrice}! Legendary Chowdhury Bazar bargaining.`);
      }
    } else if (move === 'fair') {
      const nextPrice = Math.max(450, price - 290);
      const nextPatience = patience - 14;
      setPrice(nextPrice);
      setPatience(nextPatience);
      setShopReply('Razzak Bhai sighs: "আচ্ছা আচ্ছা, রেগুলার কাস্টমার হিসেবে কমালাম।"');
      if (nextPrice <= targetPrice) {
        onComplete(true, `Closed smoothly at ৳${nextPrice}!`);
      } else if (nextPatience <= 0) {
        onComplete(false, 'Razzak Bhai closed the umbrella and started sipping tea!');
      }
    } else if (move === 'walk_away') {
      const nextPrice = Math.max(450, price - 420);
      const nextPatience = patience - 24;
      setPrice(nextPrice);
      setPatience(nextPatience);
      setShopReply('Razzak Bhai shouts: "আরে ভাই যান কই! ফিরে আসেন, শেষ দাম বলছি!"');
      if (nextPrice <= targetPrice) {
        onComplete(true, `Classic fake walk-away won the deal at ৳${nextPrice}!`);
      } else if (nextPatience <= 0) {
        onComplete(false, 'You walked slightly too far and lost him in the crowd!');
      }
    } else {
      const nextPrice = Math.max(450, price - 120);
      const nextPatience = patience - 34;
      setPrice(nextPrice);
      setPatience(nextPatience);
      setShopReply('Razzak Bhai stares: "ভাই, এ দামে তো শুধু ছাতার হাতলও আসে না!"');
      if (nextPatience <= 0) {
        onComplete(false, 'Too low! Razzak Bhai politely ended negotiations.');
      }
    }
  };

  const handleMemoryTap = (id: number) => {
    if (showingSeq) return;
    const expected = sequence[playerSeq.length];
    if (id !== expected) {
      onComplete(false, 'Wrong landmark order! Try watching the golden flashes again.');
      return;
    }
    const next = [...playerSeq, id];
    setPlayerSeq(next);
    setLitTile(id);
    window.setTimeout(() => setLitTile(null), 180);

    if (next.length === sequence.length) {
      if (sequence.length >= 4) {
        onComplete(true, 'Razor-sharp memory! You know Habiganj streets by heart.');
      } else {
        const grown = [...sequence, Math.floor(Math.random() * 4)];
        setSequence(grown);
        window.setTimeout(() => playMemoryRound(grown), 500);
      }
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#06090f]/86 p-4">
      <div className="aaa-glass-gold rounded-2xl w-full max-w-xl p-5 flex flex-col gap-4 animate-aaa-scale-in">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#d4af37]/20 border border-[#d4af37]/45 text-[#f3d98b] flex items-center justify-center">
              {type === 'street_food' && <Coffee className="w-4 h-4" />}
              {type === 'mechanic' && <Wrench className="w-4 h-4" />}
              {type === 'bargaining' && <Tag className="w-4 h-4" />}
              {type === 'memory' && <Flame className="w-4 h-4" />}
            </span>
            <div>
              <h3 className="font-display text-lg font-bold tracking-wide text-white leading-none">
                {type === 'street_food' && 'THE STREET FOOD CRITIC'}
                {type === 'mechanic' && 'THE CONFUSED MECHANIC'}
                {type === 'bargaining' && 'THE GREAT BARGAINING'}
                {type === 'memory' && 'LANDMARK MEMORY CHALLENGE'}
              </h3>
              <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                {type === 'mechanic' && `Time left: ${mechTime}s · Part ${step + 1}/${MECHANIC_ROUNDS.length}`}
                {type === 'street_food' && `Review ${step + 1}/${FOOD_ROUNDS.length} · Score ${foodScore}`}
                {type === 'bargaining' && `Target: ৳${targetPrice} or less`}
                {type === 'memory' && `Round ${sequence.length - 1}/3 · ${showingSeq ? 'Watch closely' : 'Repeat sequence'}`}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel Mini-Game"
            className="w-9 h-9 rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. STREET FOOD CRITIC */}
        {type === 'street_food' && (
          <div className="flex flex-col gap-3">
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
              <div className="text-[11px] text-[#f3d98b] font-semibold">
                {FOOD_ROUNDS[step].stall}
              </div>
              <div className="text-base font-bold text-white mt-0.5">
                {FOOD_ROUNDS[step].dish}
              </div>
              <p className="text-xs text-slate-300 mt-1.5">{FOOD_ROUNDS[step].prompt}</p>
            </div>
            {feedback && (
              <div className="text-xs text-emerald-300 bg-emerald-950/35 border border-emerald-500/35 rounded-xl px-3 py-2">
                {feedback}
              </div>
            )}
            <div className="flex flex-col gap-2">
              {FOOD_ROUNDS[step].options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    const nextScore = foodScore + (opt.correct ? 1 : 0);
                    setFoodScore(nextScore);
                    setFeedback(opt.reply);
                    window.setTimeout(() => {
                      setFeedback(null);
                      if (step + 1 >= FOOD_ROUNDS.length) {
                        onComplete(
                          nextScore >= 2,
                          nextScore >= 2
                            ? `Rated ${nextScore}/3 dishes like a true Habiganj legend!`
                            : `Only ${nextScore}/3 dishes pleased the crowd — try reviewing again!`
                        );
                      } else {
                        setStep(step + 1);
                      }
                    }, 700);
                  }}
                  className="text-left min-h-[42px] px-3.5 py-2 rounded-xl bg-white/6 hover:bg-[#d4af37]/20 border border-white/12 hover:border-[#d4af37]/50 text-xs text-white font-medium cursor-pointer transition-colors"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 2. CONFUSED MECHANIC */}
        {type === 'mechanic' && (
          <div className="flex flex-col gap-3">
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white font-semibold">
              {MECHANIC_ROUNDS[step].symptom}
            </div>
            <div className="flex flex-col gap-2">
              {MECHANIC_ROUNDS[step].options.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    if (idx !== MECHANIC_ROUNDS[step].answer) {
                      setFeedback('Wrong part! Montu stares in hilarious confusion (-4s).');
                      setMechTime((t) => Math.max(1, t - 4));
                      return;
                    }
                    setFeedback('Spot on! Tool handed over cleanly.');
                    if (step + 1 >= MECHANIC_ROUNDS.length) {
                      onComplete(true, 'All vehicle parts sorted before Montu touched the duct tape!');
                    } else {
                      setStep(step + 1);
                    }
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white/6 hover:bg-[#d4af37]/20 border border-white/12 hover:border-[#d4af37]/55 text-xs text-white font-semibold flex items-center justify-between cursor-pointer transition-colors"
                >
                  <span>{opt}</span>
                  <CheckCircle2 className="w-4 h-4 text-slate-500" />
                </button>
              ))}
            </div>
            {feedback && (
              <div className="text-xs text-[#f3d98b] bg-black/30 rounded-lg px-3 py-2 border border-white/10">
                {feedback}
              </div>
            )}
          </div>
        )}

        {/* 3. GREAT BARGAINING */}
        {type === 'bargaining' && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[10.5px] text-slate-400">Asking Price</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#f3d98b]">
                  ৳{price.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="flex justify-between text-[10.5px] text-slate-400 mb-1.5">
                  <span>Shopkeeper Patience</span>
                  <span className="font-mono-tabular text-white">{Math.max(0, patience)}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      patience > 45 ? 'bg-emerald-400' : 'bg-[#ea580c]'
                    }`}
                    style={{ width: `${Math.max(0, patience)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-black/35 border border-white/10 text-xs text-slate-100 leading-relaxed">
              {shopReply}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleBargainMove('joke')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#d4af37]/18 hover:bg-[#d4af37]/30 border border-[#d4af37]/50 text-xs font-semibold text-[#f3d98b] cursor-pointer"
              >
                Crack a Friendly Joke
              </button>
              <button
                type="button"
                onClick={() => handleBargainMove('fair')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                Offer Regular Rate
              </button>
              <button
                type="button"
                onClick={() => handleBargainMove('walk_away')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#ea580c]/20 hover:bg-[#ea580c]/32 border border-[#ea580c]/55 text-xs font-semibold text-orange-200 cursor-pointer"
              >
                Fake Walk-Away Move
              </button>
              <button
                type="button"
                onClick={() => handleBargainMove('lowball')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-white/5 hover:bg-white/12 border border-white/12 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Dramatic Lowball Offer
              </button>
            </div>
          </div>
        )}

        {/* 4. MEMORY CHALLENGE */}
        {type === 'memory' && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2.5">
              {MEMORY_TILES.map((tile) => {
                const Icon = tile.icon;
                const active = litTile === tile.id;
                return (
                  <button
                    key={tile.id}
                    type="button"
                    disabled={showingSeq}
                    onClick={() => handleMemoryTap(tile.id)}
                    className={`min-h-[76px] rounded-xl border flex flex-col items-center justify-center gap-1.5 font-semibold text-xs transition-all cursor-pointer ${
                      active
                        ? `${tile.color} text-[#0b0e14] border-white scale-[1.03]`
                        : 'bg-white/6 hover:bg-white/12 border-white/12 text-slate-100'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span>{tile.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
