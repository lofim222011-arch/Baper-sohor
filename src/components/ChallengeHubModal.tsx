import React, { useMemo, useState } from 'react';
import {
  Award,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  Coffee,
  Compass,
  Crown,
  Flame,
  Footprints,
  Glasses,
  Lock,
  Palette,
  Play,
  RotateCcw,
  Search,
  Shirt,
  ShoppingBag,
  Sparkles,
  Tag,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import {
  ACHIEVEMENT_BADGES,
  CHALLENGES,
  DAILY_BONUS_COINS,
  DAILY_BONUS_XP,
  UNLOCKABLE_ACCESSORIES,
  UNLOCKABLE_OUTFITS,
  UNLOCKABLE_PAINTS,
  WEEKLY_BONUS_COINS,
  WEEKLY_BONUS_XP,
  getDailyChallenge,
  getPlayerLevelFromXp,
  getTodayKey,
  getWeekKey,
  getWeeklyChallenge,
  isChallengeUnlocked,
} from '../game/challengeData';
import {
  ChallengeCategory,
  ChallengeDef,
  ChallengeDifficulty,
  ChallengeProgressState,
} from '../game/types';

type HubTab = 'all' | ChallengeCategory | 'rewards';

interface ChallengeHubModalProps {
  cashBDT: number;
  progress: ChallengeProgressState;
  onStartChallenge: (challengeId: string) => void;
  onClose: () => void;
}

const CATEGORY_META: Record<
  ChallengeCategory,
  { label: string; short: string; color: string }
> = {
  funny_city: { label: 'Funny City Challenges', short: 'Funny City', color: 'text-[#f59e0b]' },
  comedy_mission: { label: 'Comedy Missions', short: 'Comedy', color: 'text-[#fb923c]' },
  skill_challenge: { label: 'Skill Challenges', short: 'Skill', color: 'text-sky-400' },
};

function renderBadgeIcon(key: string) {
  const cls = 'w-5 h-5';
  switch (key) {
    case 'coffee':
      return <Coffee className={cls} />;
    case 'car':
      return <Car className={cls} />;
    case 'tag':
      return <Tag className={cls} />;
    case 'camera':
      return <Camera className={cls} />;
    case 'search':
      return <Search className={cls} />;
    case 'wrench':
      return <Wrench className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    default:
      return <Trophy className={cls} />;
  }
}

function renderChallengeIcon(c: ChallengeDef) {
  const cls = 'w-4 h-4';
  if (c.mechanic === 'photo') return <Camera className={cls} />;
  if (c.mechanic === 'parking') return <Car className={cls} />;
  if (c.mechanic === 'search_clue') return <Search className={cls} />;
  if (c.mechanic === 'collectibles') return <Sparkles className={cls} />;
  if (c.miniGameType === 'mechanic') return <Wrench className={cls} />;
  if (c.miniGameType === 'bargaining') return <Tag className={cls} />;
  if (c.miniGameType === 'street_food') return <Coffee className={cls} />;
  if (c.miniGameType === 'memory') return <Flame className={cls} />;
  if (c.id.includes('tea')) return <Coffee className={cls} />;
  if (c.id.includes('shop') || c.id.includes('list')) return <ShoppingBag className={cls} />;
  if (c.requiredVehicle === 'foot') return <Footprints className={cls} />;
  if (c.requiredVehicle && c.requiredVehicle !== 'any') return <Car className={cls} />;
  return <Compass className={cls} />;
}

export const ChallengeHubModal: React.FC<ChallengeHubModalProps> = ({
  cashBDT,
  progress,
  onStartChallenge,
  onClose,
}) => {
  const [tab, setTab] = useState<HubTab>('all');
  const [difficulty, setDifficulty] = useState<'all' | ChallengeDifficulty>('all');

  const daily = useMemo(() => getDailyChallenge(), []);
  const weekly = useMemo(() => getWeeklyChallenge(), []);
  const todayKey = useMemo(() => getTodayKey(), []);
  const weekKey = useMemo(() => getWeekKey(), []);
  const dailyClaimed = progress.claimedDailyKey === todayKey;
  const weeklyClaimed = progress.claimedWeeklyKey === weekKey;

  const levelInfo = useMemo(() => getPlayerLevelFromXp(progress.xp), [progress.xp]);
  const completedCount = progress.completedIds.length;
  const completionPct = Math.round((completedCount / CHALLENGES.length) * 100);

  const filteredChallenges = useMemo(() => {
    return CHALLENGES.filter((c) => {
      if (tab !== 'all' && tab !== 'rewards' && c.category !== tab) return false;
      if (difficulty !== 'all' && c.difficulty !== difficulty) return false;
      return true;
    });
  }, [tab, difficulty]);

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#06090f]/86 p-2.5 sm:p-5">
      <div className="aaa-glass-gold rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col animate-aaa-scale-in">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#d4af37]/25 to-[#ea580c]/20 border border-[#d4af37]/45 flex items-center justify-center text-[#f3d98b] shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-[0.05em] text-white leading-none truncate">
                CHALLENGE HUB
              </h2>
              <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2 font-mono-tabular whitespace-nowrap overflow-hidden text-ellipsis">
                <span className="text-[#f3d98b] font-semibold">
                  Lv.{levelInfo.level} {levelInfo.title}
                </span>
                <span aria-hidden="true">·</span>
                <span>{completedCount}/{CHALLENGES.length} Done</span>
                <span aria-hidden="true">·</span>
                <span>৳{cashBDT.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Challenge Hub"
            className="w-9 h-9 rounded-xl bg-white/6 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Landscape Split Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left Rail: Progress, Daily/Weekly & Category Navigation */}
          <aside className="md:w-[270px] shrink-0 border-b md:border-b-0 md:border-r border-white/10 p-3.5 sm:p-4 flex flex-col gap-3 overflow-y-auto no-scrollbar bg-black/20">
            {/* Level & Overall Completion */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">Adventure Progress</span>
                <span className="font-mono-tabular text-[#e6c665]">{completionPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#d4af37] to-[#ea580c] rounded-full transition-transform duration-300"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <div className="text-[10.5px] font-mono-tabular text-slate-400">
                {progress.xp} XP · Next level at{' '}
                {progress.xp + (levelInfo.nextLevelXp - levelInfo.currentInLevel)} XP
              </div>
            </div>

            <div className="h-px bg-white/10" />

            {/* Category Navigation Buttons */}
            <nav aria-label="Challenge Categories" className="grid grid-cols-2 md:grid-cols-1 gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Challenges', count: CHALLENGES.length, icon: Compass },
                  { id: 'funny_city', label: 'Funny City', count: 8, icon: Sparkles },
                  { id: 'comedy_mission', label: 'Comedy Missions', count: 8, icon: Coffee },
                  { id: 'skill_challenge', label: 'Skill Challenges', count: 8, icon: Trophy },
                  { id: 'rewards', label: 'Rewards & Badges', count: ACHIEVEMENT_BADGES.length, icon: Award },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`min-h-[38px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-gradient-to-r from-[#d4af37] to-[#c99722] text-[#0b0e14]'
                        : 'bg-white/5 hover:bg-white/10 text-slate-200 border border-white/8'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span
                      className={`font-mono-tabular text-[10.5px] ${
                        active ? 'text-[#0b0e14]/80' : 'text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="h-px bg-white/10 hidden md:block" />

            {/* Daily & Weekly Featured Challenge Triggers */}
            <div className="hidden md:flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onStartChallenge(daily.id)}
                className="text-left p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-[#d4af37]/30 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-[10.5px] font-semibold">
                  <span className="text-[#f3d98b] flex items-center gap-1">
                    <Flame className="w-3 h-3 text-[#ea580c]" /> Daily Challenge
                  </span>
                  <span className="font-mono-tabular text-emerald-400">
                    {dailyClaimed ? 'Claimed' : `+৳${DAILY_BONUS_COINS}`}
                  </span>
                </div>
                <div className="text-xs font-semibold text-white mt-0.5 truncate">{daily.title}</div>
                <div className="text-[10px] font-mono-tabular text-slate-400 mt-0.5">
                  Bonus +{DAILY_BONUS_XP} XP · {todayKey}
                </div>
              </button>

              <button
                type="button"
                onClick={() => onStartChallenge(weekly.id)}
                className="text-left p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-[#ea580c]/35 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-[10.5px] font-semibold">
                  <span className="text-orange-300 flex items-center gap-1">
                    <Crown className="w-3 h-3 text-[#d4af37]" /> Weekly Challenge
                  </span>
                  <span className="font-mono-tabular text-emerald-400">
                    {weeklyClaimed ? 'Claimed' : `+৳${WEEKLY_BONUS_COINS}`}
                  </span>
                </div>
                <div className="text-xs font-semibold text-white mt-0.5 truncate">{weekly.title}</div>
                <div className="text-[10px] font-mono-tabular text-slate-400 mt-0.5">
                  Bonus +{WEEKLY_BONUS_XP} XP · {weekKey}
                </div>
              </button>
            </div>
          </aside>

          {/* Right Pane: Challenge Grid OR Rewards & Badges Showcase */}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {tab !== 'rewards' && (
              <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 shrink-0">
                <div className="text-xs text-slate-300 font-medium truncate">
                  {tab === 'all' ? 'All 24 Habiganj Challenges' : CATEGORY_META[tab].label}
                </div>
                <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-lg shrink-0">
                  {(['all', 'easy', 'medium', 'hard'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer whitespace-nowrap transition-colors ${
                        difficulty === d
                          ? 'bg-[#ea580c] text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
              {tab === 'rewards' ? (
                <div className="flex flex-col gap-5">
                  {/* Badges */}
                  <div>
                    <h3 className="font-display text-base font-bold tracking-wide text-[#f3d98b] mb-2.5 flex items-center gap-2">
                      <Award className="w-4 h-4 text-[#ea580c]" /> Achievement Badges (
                      {progress.unlockedBadges.length}/{ACHIEVEMENT_BADGES.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {ACHIEVEMENT_BADGES.map((b) => {
                        const unlocked = progress.unlockedBadges.includes(b.id);
                        return (
                          <div
                            key={b.id}
                            className={`p-3 rounded-xl border flex flex-col gap-1.5 ${
                              unlocked
                                ? 'bg-[#d4af37]/12 border-[#d4af37]/45 text-white'
                                : 'bg-white/4 border-white/8 text-slate-400 opacity-75'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                                  unlocked
                                    ? 'bg-[#d4af37]/25 text-[#f3d98b]'
                                    : 'bg-white/8 text-slate-500'
                                }`}
                              >
                                {renderBadgeIcon(b.iconKey)}
                              </span>
                              {unlocked ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                              ) : (
                                <Lock className="w-3.5 h-3.5 text-slate-500" />
                              )}
                            </div>
                            <div className="text-xs font-semibold text-white">{b.title}</div>
                            <div className="text-[10.5px] text-slate-400 leading-snug">
                              {b.description}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Outfits & Accessories */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div>
                      <h3 className="font-display text-base font-bold tracking-wide text-[#f3d98b] mb-2 flex items-center gap-2">
                        <Shirt className="w-4 h-4 text-emerald-400" /> Unlockable Outfits
                      </h3>
                      <div className="flex flex-col gap-2">
                        {UNLOCKABLE_OUTFITS.filter((o) => o.unlockHint).map((o) => {
                          const unlocked = progress.unlockedOutfits.includes(o.id);
                          return (
                            <div
                              key={o.id}
                              className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                            >
                              <div>
                                <div className="text-xs font-semibold text-white">{o.label}</div>
                                <div className="text-[10.5px] text-slate-400">
                                  {o.desc} · {unlocked ? 'Unlocked in Wardrobe' : o.unlockHint}
                                </div>
                              </div>
                              {unlocked ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                              ) : (
                                <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-display text-base font-bold tracking-wide text-[#f3d98b] mb-2 flex items-center gap-2">
                        <Glasses className="w-4 h-4 text-sky-400" /> Character Accessories
                      </h3>
                      <div className="flex flex-col gap-2">
                        {UNLOCKABLE_ACCESSORIES.filter((a) => a.unlockHint).map((a) => {
                          const unlocked = progress.unlockedAccessories.includes(a.id);
                          return (
                            <div
                              key={a.id}
                              className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                            >
                              <div>
                                <div className="text-xs font-semibold text-white">{a.label}</div>
                                <div className="text-[10.5px] text-slate-400">
                                  {unlocked ? 'Equipped via Wardrobe' : a.unlockHint}
                                </div>
                              </div>
                              {unlocked ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                              ) : (
                                <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Vehicle Paints */}
                  <div>
                    <h3 className="font-display text-base font-bold tracking-wide text-[#f3d98b] mb-2 flex items-center gap-2">
                      <Palette className="w-4 h-4 text-[#ea580c]" /> Reward Paint Finishes
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {UNLOCKABLE_PAINTS.map((p) => {
                        const unlocked = progress.unlockedVehiclePaints.includes(p.hex);
                        return (
                          <div
                            key={p.hex}
                            className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2.5"
                          >
                            <span
                              className="w-7 h-7 rounded-lg border border-white/25 shrink-0"
                              style={{ backgroundColor: p.hex }}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">{p.label}</div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {unlocked ? 'Unlocked' : p.unlockHint}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {filteredChallenges.map((c) => {
                    const unlocked = isChallengeUnlocked(c, completedCount);
                    const completed = progress.completedIds.includes(c.id);
                    const best = progress.bestTimes[c.id];
                    const isDaily = daily.id === c.id;
                    const isWeekly = weekly.id === c.id;
                    const cat = CATEGORY_META[c.category];

                    return (
                      <div
                        key={c.id}
                        className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 transition-colors ${
                          completed
                            ? 'bg-emerald-950/20 border-emerald-500/30'
                            : unlocked
                              ? 'bg-white/[0.04] hover:bg-white/[0.07] border-white/10'
                              : 'bg-black/25 border-white/6 opacity-70'
                        }`}
                      >
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2 text-[10.5px]">
                            <span className="text-slate-400 flex items-center gap-1.5 truncate">
                              <span className={cat.color}>{cat.short}</span>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize text-slate-300">{c.difficulty}</span>
                              {isDaily && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#f3d98b] font-semibold">Daily</span>
                                </>
                              )}
                              {isWeekly && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-orange-300 font-semibold">Weekly</span>
                                </>
                              )}
                            </span>
                            <span className="font-mono-tabular text-slate-400 shrink-0">
                              #{String(c.index).padStart(2, '0')}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-lg bg-white/8 text-[#f3d98b] flex items-center justify-center shrink-0">
                              {unlocked ? renderChallengeIcon(c) : <Lock className="w-3.5 h-3.5 text-slate-400" />}
                            </span>
                            <h3 className="text-sm font-bold text-white truncate">{c.title}</h3>
                            {completed && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 ml-auto" />
                            )}
                          </div>

                          <p className="text-[11.5px] text-slate-300 leading-relaxed line-clamp-2 mt-0.5">
                            {c.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/8">
                          <div className="text-[10.5px] font-mono-tabular text-slate-300 flex items-center gap-2 flex-wrap">
                            <span className="text-[#f3d98b] font-semibold">
                              {completed ? 'Reward Claimed' : `৳${c.reward.coinsBDT} · ${c.reward.xp} XP`}
                            </span>
                            <span className="text-slate-500">·</span>
                            <span className="flex items-center gap-1 text-slate-400">
                              <Clock className="w-3 h-3" />
                              {c.timeLimitSec > 0 ? `${c.timeLimitSec}s` : 'Relaxed'}
                            </span>
                            {best !== undefined && (
                              <>
                                <span className="text-slate-500">·</span>
                                <span className="text-emerald-400">Best {best}s</span>
                              </>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={!unlocked}
                            onClick={() => onStartChallenge(c.id)}
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors ${
                              !unlocked
                                ? 'bg-white/6 text-slate-500 cursor-not-allowed'
                                : completed
                                  ? 'bg-white/10 hover:bg-white/20 text-white cursor-pointer'
                                  : 'bg-gradient-to-r from-[#d4af37] to-[#ea580c] hover:brightness-110 text-[#0b0e14] cursor-pointer'
                            }`}
                          >
                            {!unlocked ? (
                              <>
                                <Lock className="w-3 h-3" /> Need {c.unlockMinCompleted}
                              </>
                            ) : completed ? (
                              <>
                                <RotateCcw className="w-3 h-3" /> Replay
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3 fill-current" /> Start
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
