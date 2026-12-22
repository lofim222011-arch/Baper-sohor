import React from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Gamepad2,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { ActiveChallengeHudState, ChallengeResultSummary } from '../game/types';

interface ActiveChallengeHudProps {
  challenge: ActiveChallengeHudState;
  onSnapPhoto: () => void;
  onLaunchMiniGame: () => void;
  onAbandon: () => void;
}

export const ActiveChallengeHud: React.FC<ActiveChallengeHudProps> = ({
  challenge,
  onSnapPhoto,
  onLaunchMiniGame,
  onAbandon,
}) => {
  const timeSec =
    challenge.timeRemainingSec !== null ? Math.ceil(challenge.timeRemainingSec) : null;
  const lowTime = timeSec !== null && timeSec <= 15;

  return (
    <div className="pointer-events-auto aaa-glass-gold rounded-2xl px-3.5 py-2.5 flex flex-col gap-1.5 max-w-[330px] w-full animate-aaa-fade-up">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Trophy className="w-3.5 h-3.5 text-[#f3d98b] shrink-0" />
          <span className="text-xs font-bold text-white truncate">{challenge.title}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {timeSec !== null && (
            <span
              className={`font-mono-tabular text-xs font-bold flex items-center gap-1 ${
                lowTime ? 'text-rose-400' : 'text-[#f3d98b]'
              }`}
            >
              <Clock className="w-3 h-3" />
              {timeSec}s
            </span>
          )}
          <button
            type="button"
            onClick={onAbandon}
            title="Quit Challenge"
            aria-label="Quit Challenge"
            className="w-6 h-6 rounded-lg bg-white/8 hover:bg-rose-500/25 flex items-center justify-center text-slate-300 hover:text-rose-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
        <span className="truncate">{challenge.objectiveText}</span>
        <span className="font-mono-tabular text-slate-400 shrink-0">
          {challenge.stepIndex}/{challenge.totalSteps} · {challenge.distanceM}m
        </span>
      </div>

      {challenge.penaltyHits > 0 && (
        <div className="text-[10.5px] font-mono-tabular text-orange-300">
          Cone bumps: {challenge.penaltyHits} (+{challenge.penaltyHits * 4}s)
        </div>
      )}

      {challenge.canSnapPhoto && (
        <button
          type="button"
          onClick={onSnapPhoto}
          className="mt-0.5 min-h-[34px] px-3 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#ea580c] text-[#0b0e14] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5" /> Snap Landmark Photo [E]
        </button>
      )}

      {challenge.canLaunchMiniGame && (
        <button
          type="button"
          onClick={onLaunchMiniGame}
          className="mt-0.5 min-h-[34px] px-3 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#ea580c] text-[#0b0e14] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Gamepad2 className="w-3.5 h-3.5" /> Play Challenge Mini-Game [E]
        </button>
      )}
    </div>
  );
};

interface ChallengeResultModalProps {
  result: ChallengeResultSummary;
  onReplay: () => void;
  onOpenHub: () => void;
  onClose: () => void;
}

export const ChallengeResultModal: React.FC<ChallengeResultModalProps> = ({
  result,
  onReplay,
  onOpenHub,
  onClose,
}) => {
  const totalCoins = result.coinsAwarded + result.dailyBonusCoins + result.weeklyBonusCoins;
  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#06090f]/82 p-4">
      <div className="aaa-glass-gold rounded-2xl w-full max-w-sm p-5 text-center flex flex-col items-center gap-3 animate-aaa-scale-in">
        <div
          className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${
            result.success
              ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-400'
              : 'bg-rose-500/15 border-rose-400/50 text-rose-400'
          }`}
        >
          {result.success ? (
            <CheckCircle2 className="w-7 h-7" />
          ) : (
            <XCircle className="w-7 h-7" />
          )}
        </div>

        <div>
          <h3 className="font-display text-2xl font-bold tracking-wide text-white leading-none">
            {result.success ? 'CHALLENGE COMPLETE' : 'TRY AGAIN'}
          </h3>
          <div className="text-xs font-semibold text-[#f3d98b] mt-1">{result.title}</div>
          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{result.message}</p>
        </div>

        {result.success && (
          <div className="w-full p-3 rounded-xl bg-white/5 border border-white/10 text-xs flex flex-col gap-1 font-mono-tabular">
            <div className="flex justify-between">
              <span className="text-slate-400">Clear Time</span>
              <span className="text-white font-semibold">{result.elapsedSec}s</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Coins Earned</span>
              <span className="text-[#f3d98b] font-bold">
                {totalCoins > 0 ? `+৳${totalCoins}` : 'Claimed'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">XP Gained</span>
              <span className="text-emerald-400 font-bold">+{result.xpAwarded} XP</span>
            </div>
            {result.unlockedItems.length > 0 && (
              <div className="pt-1.5 mt-1 border-t border-white/10 text-left text-[11px] text-orange-300 font-sans">
                Unlocked: {result.unlockedItems.join(' · ')}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 w-full pt-1">
          <button
            type="button"
            onClick={onReplay}
            className="min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/16 text-white text-xs font-semibold cursor-pointer"
          >
            Replay
          </button>
          <button
            type="button"
            onClick={onOpenHub}
            className="min-h-[42px] px-3 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#ea580c] text-[#0b0e14] text-xs font-bold cursor-pointer"
          >
            Challenge Hub
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
        >
          Back to Free Roam
        </button>
      </div>
    </div>
  );
};
