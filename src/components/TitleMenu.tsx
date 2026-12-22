import React, { useMemo, useState } from 'react';
import {
  Bike,
  Bus,
  Car,
  Check,
  ChevronLeft,
  Compass,
  Database,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Settings,
  Shirt,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  UNLOCKABLE_ACCESSORIES,
  UNLOCKABLE_OUTFITS,
  UNLOCKABLE_PAINTS,
} from '../game/challengeData';
import { getDataProvenanceSummary } from '../game/dataProvenance';
import {
  ChallengeProgressState,
  CharacterHairStyle,
  GameSettings,
  SaveGameData,
  VehicleKind,
} from '../game/types';
import { BaperShohorBadge, BaperShohorLogo } from './BaperShohorLogo';

export type TitleDrawer = 'none' | 'garage' | 'character' | 'profile';

interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  tagline: string;
  speed: number; // 1..100
  accel: number;
  handling: number;
  colors: { label: string; hex: string }[];
}

const GARAGE_VEHICLES: VehicleSpec[] = [
  {
    kind: 'cng',
    name: 'CNG Auto-Rickshaw',
    tagline: 'Iconic 3-wheeler · Town Hall & College Rd',
    speed: 62,
    accel: 72,
    handling: 86,
    colors: [
      { label: 'Habiganj Green', hex: '#15803d' },
      { label: 'Emerald', hex: '#047857' },
      { label: 'Teal', hex: '#0f766e' },
      { label: 'Saffron', hex: '#d97706' },
    ],
  },
  {
    kind: 'rickshaw',
    name: 'Bangla Cycle Rickshaw',
    tagline: 'Hand-painted hood · Narrow bazar alleys',
    speed: 32,
    accel: 55,
    handling: 96,
    colors: [
      { label: 'Crimson Gold', hex: '#be123c' },
      { label: 'Royal Blue', hex: '#1d4ed8' },
      { label: 'Marigold', hex: '#ca8a04' },
      { label: 'Emerald', hex: '#15803d' },
    ],
  },
  {
    kind: 'motorcycle',
    name: 'Commuter 150cc',
    tagline: 'Agile twin-shock street bike',
    speed: 84,
    accel: 90,
    handling: 88,
    colors: [
      { label: 'Crimson', hex: '#b91c1c' },
      { label: 'Obsidian', hex: '#1e293b' },
      { label: 'Cobalt', hex: '#1d4ed8' },
      { label: 'Pearl Silver', hex: '#cbd5e1' },
    ],
  },
  {
    kind: 'car',
    name: 'Urban Sedan',
    tagline: 'Comfortable AC saloon · Highway ready',
    speed: 92,
    accel: 82,
    handling: 76,
    colors: [
      { label: 'Pearl White', hex: '#e2e8f0' },
      { label: 'Champagne Gold', hex: '#b4944e' },
      { label: 'Midnight', hex: '#1e293b' },
      { label: 'Silver Mist', hex: '#94a3b8' },
    ],
  },
  {
    kind: 'bus',
    name: 'Sylhet-Habiganj Coach',
    tagline: 'Heavy highway express coach',
    speed: 74,
    accel: 46,
    handling: 48,
    colors: [
      { label: 'Express Blue', hex: '#1e40af' },
      { label: 'Heritage Green', hex: '#166534' },
      { label: 'Maroon', hex: '#881337' },
      { label: 'Gold Trim', hex: '#a16207' },
    ],
  },
  {
    kind: 'bicycle',
    name: 'City Roadster Cycle',
    tagline: 'Silent zero-emission campus cruiser',
    speed: 38,
    accel: 64,
    handling: 94,
    colors: [
      { label: 'Graphite', hex: '#334155' },
      { label: 'Forest', hex: '#15803d' },
      { label: 'Ruby', hex: '#b91c1c' },
      { label: 'Sky', hex: '#0284c7' },
    ],
  },
];

const HAIR_OPTIONS: { id: CharacterHairStyle; label: string }[] = [
  { id: 'swept', label: 'Swept' },
  { id: 'classic', label: 'Classic' },
  { id: 'short', label: 'Short Crop' },
];

const SHIRT_SWATCHES = ['#0284c7', '#f8fafc', '#15803d', '#b45309', '#be123c', '#1e293b', '#7c3aed'];
const PANTS_SWATCHES = ['#1e293b', '#0f172a', '#3f3f46', '#451a03', '#334155'];
const SKIN_SWATCHES = ['#dfb28f', '#c68963', '#a66d4a', '#7c4b30'];

interface TitleMenuProps {
  savedGame: SaveGameData | null;
  challengeProgress: ChallengeProgressState;
  settings: GameSettings;
  isFullscreen: boolean;
  onNewGame: () => void;
  onContinueGame: () => void;
  onOpenChallenges: () => void;
  onOpenMap: () => void;
  onOpenSettings: (tab: 'graphics' | 'gameplay' | 'audio' | 'display' | 'about') => void;
  onUpdateSettings: (next: GameSettings) => void;
  onToggleFullscreen: () => void;
  onShowcaseModeChange: (mode: 'hero' | 'garage') => void;
  onPreviewGarageVehicle: (kind: VehicleKind, color: string) => void;
}

export const TitleMenu: React.FC<TitleMenuProps> = ({
  savedGame,
  challengeProgress,
  settings,
  isFullscreen,
  onNewGame,
  onContinueGame,
  onOpenChallenges,
  onOpenMap,
  onOpenSettings,
  onUpdateSettings,
  onToggleFullscreen,
  onShowcaseModeChange,
  onPreviewGarageVehicle,
}) => {
  const [drawer, setDrawer] = useState<TitleDrawer>('none');
  const [showProvenance, setShowProvenance] = useState(false);
  const [profileDraft, setProfileDraft] = useState(settings.profile.name);
  const provenance = useMemo(() => getDataProvenanceSummary(), []);

  const currentVehicleSpec = useMemo(
    () => GARAGE_VEHICLES.find((v) => v.kind === settings.profile.preferredVehicle) ?? GARAGE_VEHICLES[0],
    [settings.profile.preferredVehicle]
  );

  const openDrawer = (next: TitleDrawer) => {
    const toggled = drawer === next ? 'none' : next;
    setDrawer(toggled);
    if (toggled === 'garage') {
      onShowcaseModeChange('garage');
      onPreviewGarageVehicle(settings.profile.preferredVehicle, settings.profile.preferredVehicleColor);
    } else {
      onShowcaseModeChange('hero');
    }
    if (toggled === 'profile') {
      setProfileDraft(settings.profile.name);
    }
  };

  const renderVehicleIcon = (kind: VehicleKind) => {
    if (kind === 'bus') return <Bus className="w-4 h-4" />;
    if (kind === 'bicycle' || kind === 'motorcycle') return <Bike className="w-4 h-4" />;
    return <Car className="w-4 h-4" />;
  };

  return (
    <div
      className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between"
      style={{
        paddingTop: 'max(14px, env(safe-area-inset-top))',
        paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(18px, env(safe-area-inset-left))',
        paddingRight: 'max(18px, env(safe-area-inset-right))',
      }}
    >
      {/* TOP BAR: Brand + Profile + Sound + Fullscreen + Settings */}
      <header className="flex items-center justify-between gap-4 animate-aaa-fade-up">
        <div className="pointer-events-auto flex items-center gap-3 aaa-glass-gold rounded-2xl px-3.5 py-2">
          <BaperShohorBadge size={40} />
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-[0.06em] text-white leading-none">
              BAPER SHOHOR
            </h1>
            <p className="text-[10.5px] tracking-[0.08em] text-[#e6c665] font-semibold mt-0.5">
              Habiganj · Open World · Comedy &amp; Challenges
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {/* Interactive Player Profile Chip */}
          <button
            type="button"
            onClick={() => openDrawer('profile')}
            className={`min-h-[44px] px-3.5 rounded-xl flex items-center gap-2.5 transition-all cursor-pointer active:scale-95 ${
              drawer === 'profile'
                ? 'aaa-glass-gold text-[#f3d98b]'
                : 'aaa-glass text-slate-100 hover:border-[#d4af37]/40'
            }`}
          >
            <span className="w-7 h-7 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#e6c665]">
              <User className="w-4 h-4" />
            </span>
            <span className="text-left leading-tight hidden sm:block">
              <span className="block text-xs font-semibold truncate max-w-[140px]">
                {settings.profile.name}
              </span>
              <span className="block text-[10px] font-mono-tabular text-[#d4af37]">
                {savedGame ? `৳${savedGame.cashBDT.toLocaleString()} Saved` : 'New Citizen'}
              </span>
            </span>
          </button>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
            title={settings.muted ? 'Unmute Audio' : 'Mute Audio'}
            aria-label={settings.muted ? 'Unmute Audio' : 'Mute Audio'}
            className="w-11 h-11 rounded-xl aaa-glass flex items-center justify-center text-slate-200 hover:border-[#d4af37]/40 active:scale-95 transition-all cursor-pointer"
          >
            {settings.muted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#e6c665]" />
            )}
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Landscape Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Landscape Fullscreen'}
            className="w-11 h-11 rounded-xl aaa-glass flex items-center justify-center text-slate-200 hover:border-[#d4af37]/40 active:scale-95 transition-all cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4 text-[#e6c665]" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Settings Icon */}
          <button
            type="button"
            onClick={() => onOpenSettings('graphics')}
            title="Settings"
            aria-label="Settings"
            className="w-11 h-11 rounded-xl aaa-glass flex items-center justify-center text-slate-200 hover:border-[#d4af37]/40 active:scale-95 transition-all cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* MIDDLE ROW: Sleek Left Navigation Rail + Contextual Drawer (3D Hero Clear Center-Right) */}
      <div className="flex items-center gap-3 my-auto min-h-0">
        {/* Main Menu Rail */}
        <nav
          aria-label="Main Menu"
          className="pointer-events-auto aaa-glass-gold rounded-2xl p-3.5 sm:p-4 w-[252px] sm:w-[290px] flex flex-col gap-2 shrink-0 animate-aaa-fade-up"
        >
          <div className="flex justify-center -mt-1 -mb-1">
            <BaperShohorLogo compact />
          </div>

          {savedGame ? (
            <>
              <button
                type="button"
                onClick={onContinueGame}
                className="w-full min-h-[46px] py-2 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#ea580c] hover:brightness-110 text-[#090c12] font-bold text-sm flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer shadow-lg"
              >
                <span className="flex items-center gap-2 tracking-wide">
                  <Play className="w-4 h-4 fill-current" />
                  CONTINUE
                </span>
                <span className="text-[11px] font-mono-tabular font-bold bg-black/15 px-2 py-0.5 rounded-md">
                  ৳{savedGame.cashBDT.toLocaleString()}
                </span>
              </button>

              <button
                type="button"
                onClick={onNewGame}
                className="w-full min-h-[40px] py-1.5 px-3.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 font-semibold text-xs flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <RotateCcw className="w-3.5 h-3.5 text-[#e6c665]" />
                  NEW GAME
                </span>
                <span className="text-[10px] text-slate-400 font-mono-tabular">Fresh Start</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onNewGame}
              className="w-full min-h-[48px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#ea580c] hover:brightness-110 text-[#090c12] font-bold text-sm flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer shadow-lg"
            >
              <span className="flex items-center gap-2 tracking-wide">
                <Play className="w-4 h-4 fill-current" />
                PLAY NOW
              </span>
              <span className="text-[10.5px] font-mono-tabular font-bold bg-black/15 px-2 py-0.5 rounded-md">
                Enter
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenChallenges}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#ea580c]/18 hover:bg-[#ea580c]/28 border border-[#ea580c]/50 text-orange-100 text-xs font-bold flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#f3d98b]" />
              CHALLENGE HUB
            </span>
            <span className="text-[10.5px] font-mono-tabular text-[#f3d98b]">
              {challengeProgress.completedIds.length}/24
            </span>
          </button>

          <div className="h-px bg-white/10 my-0.5" />

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onOpenMap}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-slate-100 text-xs font-semibold flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <MapIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>MAP</span>
            </button>

            <button
              type="button"
              onClick={() => openDrawer('garage')}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all active:scale-95 cursor-pointer ${
                drawer === 'garage'
                  ? 'bg-[#d4af37]/20 border-[#d4af37]/60 text-[#f3d98b]'
                  : 'bg-white/5 hover:bg-white/12 border-white/10 text-slate-100'
              }`}
            >
              <Wrench className="w-3.5 h-3.5 text-[#e6c665] shrink-0" />
              <span>GARAGE</span>
            </button>

            <button
              type="button"
              onClick={() => openDrawer('character')}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all active:scale-95 cursor-pointer ${
                drawer === 'character'
                  ? 'bg-[#d4af37]/20 border-[#d4af37]/60 text-[#f3d98b]'
                  : 'bg-white/5 hover:bg-white/12 border-white/10 text-slate-100'
              }`}
            >
              <Shirt className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>WARDROBE</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSettings('about')}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-slate-100 text-xs font-semibold flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span>ABOUT</span>
            </button>
          </div>
        </nav>

        {/* Contextual Slide-In Drawer: GARAGE / CHARACTER / PROFILE */}
        {drawer === 'garage' && (
          <section
            aria-label="Vehicle Garage"
            className="pointer-events-auto aaa-glass-gold rounded-2xl p-4 w-[310px] sm:w-[340px] max-h-[66vh] overflow-y-auto flex flex-col gap-3 animate-aaa-scale-in"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div>
                <h2 className="font-display text-base font-bold tracking-wide text-[#f3d98b]">
                  CITY GARAGE
                </h2>
                <p className="text-[11px] text-slate-400">
                  Select starter ride &amp; paint finish
                </p>
              </div>
              <button
                type="button"
                onClick={() => openDrawer('none')}
                className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/12 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              {GARAGE_VEHICLES.map((v) => {
                const selected = settings.profile.preferredVehicle === v.kind;
                return (
                  <button
                    key={v.kind}
                    type="button"
                    onClick={() => {
                      const nextColor = v.colors[0].hex;
                      onUpdateSettings({
                        ...settings,
                        profile: {
                          ...settings.profile,
                          preferredVehicle: v.kind,
                          preferredVehicleColor: nextColor,
                        },
                      });
                      onPreviewGarageVehicle(v.kind, nextColor);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                      selected
                        ? 'bg-[#d4af37]/16 border-[#d4af37]/60 text-white'
                        : 'bg-white/5 hover:bg-white/10 border-white/8 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          selected ? 'bg-[#d4af37] text-[#090c12]' : 'bg-white/8 text-slate-300'
                        }`}
                      >
                        {renderVehicleIcon(v.kind)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{v.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">{v.tagline}</div>
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-[#e6c665] shrink-0" />}
                  </button>
                );
              })}
            </div>

            {/* Selected Vehicle Stats & Color Swatches */}
            <div className="p-3 rounded-xl bg-black/35 border border-white/10 flex flex-col gap-2.5">
              <div className="grid grid-cols-3 gap-2 text-[10px]">
                {[
                  { label: 'Speed', val: currentVehicleSpec.speed },
                  { label: 'Accel', val: currentVehicleSpec.accel },
                  { label: 'Handling', val: currentVehicleSpec.handling },
                ].map((stat) => (
                  <div key={stat.label}>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>{stat.label}</span>
                      <span className="font-mono-tabular text-slate-200">{stat.val}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#d4af37] rounded-full"
                        style={{ width: `${stat.val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                <span className="text-[11px] text-slate-300 font-medium">Paint Finish</span>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  {currentVehicleSpec.colors.map((c) => {
                    const active = settings.profile.preferredVehicleColor === c.hex;
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => {
                          onUpdateSettings({
                            ...settings,
                            profile: { ...settings.profile, preferredVehicleColor: c.hex },
                          });
                          onPreviewGarageVehicle(currentVehicleSpec.kind, c.hex);
                        }}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                          active ? 'border-[#f3d98b] scale-110' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    );
                  })}
                  {UNLOCKABLE_PAINTS.filter((p) =>
                    challengeProgress.unlockedVehiclePaints.includes(p.hex)
                  ).map((p) => {
                    const active = settings.profile.preferredVehicleColor === p.hex;
                    return (
                      <button
                        key={p.hex}
                        type="button"
                        title={`${p.label} (Unlocked Reward)`}
                        onClick={() => {
                          onUpdateSettings({
                            ...settings,
                            profile: { ...settings.profile, preferredVehicleColor: p.hex },
                          });
                          onPreviewGarageVehicle(currentVehicleSpec.kind, p.hex);
                        }}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                          active ? 'border-[#f3d98b] scale-110' : 'border-[#d4af37]/60'
                        }`}
                        style={{ backgroundColor: p.hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {drawer === 'character' && (
          <section
            aria-label="Character Customization"
            className="pointer-events-auto aaa-glass-gold rounded-2xl p-4 w-[310px] sm:w-[340px] max-h-[66vh] overflow-y-auto flex flex-col gap-3 animate-aaa-scale-in"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div>
                <h2 className="font-display text-base font-bold tracking-wide text-[#f3d98b]">
                  WARDROBE &amp; APPEARANCE
                </h2>
                <p className="text-[11px] text-slate-400">Live 3D character customization</p>
              </div>
              <button
                type="button"
                onClick={() => openDrawer('none')}
                className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/12 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-slate-300 mb-1.5">Outfit Style</div>
              <div className="grid grid-cols-2 gap-1.5">
                {UNLOCKABLE_OUTFITS.map((o) => {
                  const unlocked = challengeProgress.unlockedOutfits.includes(o.id);
                  const active = settings.character.outfit === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          character: { ...settings.character, outfit: o.id },
                        })
                      }
                      className={`p-2 rounded-xl border text-left transition-all ${
                        !unlocked
                          ? 'bg-black/30 border-white/6 text-slate-500 cursor-not-allowed'
                          : active
                            ? 'bg-[#d4af37]/18 border-[#d4af37]/65 text-white cursor-pointer'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300 cursor-pointer'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{o.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {unlocked ? o.desc : o.unlockHint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-slate-300 mb-1.5">Accessory</div>
              <div className="grid grid-cols-3 gap-1.5">
                {UNLOCKABLE_ACCESSORIES.map((acc) => {
                  const unlocked = challengeProgress.unlockedAccessories.includes(acc.id);
                  const active = (settings.character.accessory ?? 'none') === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={!unlocked}
                      title={unlocked ? acc.label : acc.unlockHint}
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          character: { ...settings.character, accessory: acc.id },
                        })
                      }
                      className={`py-1.5 px-2 rounded-xl border text-[10.5px] font-semibold truncate ${
                        !unlocked
                          ? 'bg-black/30 border-white/6 text-slate-500 cursor-not-allowed'
                          : active
                            ? 'bg-[#ea580c]/25 border-[#ea580c] text-orange-100 cursor-pointer'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300 cursor-pointer'
                      }`}
                    >
                      {acc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-slate-300 mb-1.5">Hair Style</div>
              <div className="grid grid-cols-3 gap-1.5">
                {HAIR_OPTIONS.map((h) => {
                  const active = settings.character.hairStyle === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          character: { ...settings.character, hairStyle: h.id },
                        })
                      }
                      className={`py-2 px-2 rounded-xl border text-xs font-medium cursor-pointer ${
                        active
                          ? 'bg-[#d4af37]/18 border-[#d4af37]/65 text-[#f3d98b]'
                          : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                      }`}
                    >
                      {h.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 pt-1 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-300">Top / Kurta Color</span>
                <div className="flex gap-1.5">
                  {SHIRT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          character: { ...settings.character, shirtColor: hex },
                        })
                      }
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        settings.character.shirtColor === hex
                          ? 'border-[#f3d98b] scale-110'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-300">Trousers Color</span>
                <div className="flex gap-1.5">
                  {PANTS_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          character: { ...settings.character, pantsColor: hex },
                        })
                      }
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        settings.character.pantsColor === hex
                          ? 'border-[#f3d98b] scale-110'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-300">Skin Tone</span>
                <div className="flex gap-1.5">
                  {SKIN_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          character: { ...settings.character, skinTone: hex },
                        })
                      }
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        settings.character.skinTone === hex
                          ? 'border-[#f3d98b] scale-110'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {drawer === 'profile' && (
          <section
            aria-label="Citizen Profile"
            className="pointer-events-auto aaa-glass-gold rounded-2xl p-4 w-[310px] sm:w-[340px] max-h-[66vh] overflow-y-auto flex flex-col gap-3 animate-aaa-scale-in"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div>
                <h2 className="font-display text-base font-bold tracking-wide text-[#f3d98b]">
                  CITIZEN PROFILE
                </h2>
                <p className="text-[11px] text-slate-400">Habiganj Municipal Record</p>
              </div>
              <button
                type="button"
                onClick={() => openDrawer('none')}
                className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/12 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="citizen-name-input" className="text-[11px] font-semibold text-slate-300">
                Citizen Name
              </label>
              <div className="flex gap-2">
                <input
                  id="citizen-name-input"
                  type="text"
                  maxLength={24}
                  value={profileDraft}
                  onChange={(e) => setProfileDraft(e.target.value)}
                  onBlur={() => {
                    const trimmed = profileDraft.trim() || 'Shohor Boss';
                    setProfileDraft(trimmed);
                    onUpdateSettings({
                      ...settings,
                      profile: { ...settings.profile, name: trimmed },
                    });
                  }}
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = profileDraft.trim() || 'Shohor Boss';
                    setProfileDraft(trimmed);
                    onUpdateSettings({
                      ...settings,
                      profile: { ...settings.profile, name: trimmed },
                    });
                  }}
                  className="px-3 rounded-xl bg-[#d4af37] text-[#090c12] text-xs font-bold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[10px] text-slate-400">Balance</div>
                <div className="font-mono-tabular font-bold text-[#f3d98b] text-sm mt-0.5">
                  ৳{(savedGame?.cashBDT ?? 1200).toLocaleString()}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[10px] text-slate-400">Missions Done</div>
                <div className="font-mono-tabular font-bold text-emerald-400 text-sm mt-0.5">
                  {savedGame?.completedMissionIds.length ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 col-span-2 flex items-center justify-between">
                <div>
                  <div className="text-[10px] text-slate-400">Preferred Garage Ride</div>
                  <div className="font-semibold text-white mt-0.5">{currentVehicleSpec.name}</div>
                </div>
                <button
                  type="button"
                  onClick={() => openDrawer('garage')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/40 text-[#f3d98b] text-[11px] font-semibold cursor-pointer"
                >
                  Change
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* BOTTOM BAR: Clean Version, Copyright & GIS Provenance Trigger */}
      <footer className="flex items-center justify-between gap-3 text-[11px] text-slate-300 animate-aaa-fade-up">
        <div className="pointer-events-auto flex items-center gap-2 aaa-glass-subtle rounded-xl px-3 py-1.5">
          <span className="font-semibold text-[#e6c665]">Baper Shohor</span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-400">
            © 2026 Baper Shohor · Habiganj, Bangladesh
          </span>
        </div>

        <div className="hidden lg:flex items-center gap-2 aaa-glass-subtle rounded-xl px-3 py-1.5 font-mono-tabular text-[10.5px] text-slate-300">
          <Compass className="w-3.5 h-3.5 text-[#d4af37]" />
          <span>WASD Move · Shift Run · Space Jump/Brake · E Use · M Map · Esc Pause</span>
        </div>

        <button
          type="button"
          onClick={() => setShowProvenance(true)}
          className="pointer-events-auto min-h-[36px] px-3 py-1.5 rounded-xl aaa-glass-subtle hover:border-[#d4af37]/40 text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Database className="w-3.5 h-3.5 text-sky-400" />
          <span>GIS Provenance</span>
        </button>
      </footer>

      {showProvenance && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="aaa-glass-gold rounded-2xl w-full max-w-lg max-h-[86vh] overflow-y-auto p-5 flex flex-col gap-3 text-xs text-slate-300 animate-aaa-scale-in">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <h2 className="font-display text-lg font-bold text-white">
                Habiganj GIS Data Completeness &amp; Provenance
              </h2>
              <button
                type="button"
                onClick={() => setShowProvenance(false)}
                className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-lg bg-white/5 border border-white/10 space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold">
                Projection &amp; Extent
              </div>
              <div className="text-slate-200">{provenance.crs}</div>
              <div className="text-slate-400">
                Municipal Polygon:{' '}
                <span className="text-white font-semibold">{provenance.municipalAreaKm2} km²</span>{' '}
                (Master Plan ~{provenance.targetMasterPlanKm2} km²) · {provenance.wardCount} Wards ·{' '}
                {provenance.roadSegmentCount} Road Segments ({provenance.roadNodeCount} Intersections)
              </div>
            </div>

            <div className="p-3 rounded-lg bg-white/5 border border-white/10 space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-sky-400 font-bold">
                Feature Completeness
              </div>
              <div>
                Verified GPS Landmarks:{' '}
                <span className="text-emerald-300 font-semibold">
                  {provenance.verifiedLandmarkCount}
                </span>
              </div>
              <div>
                Verified Landmark 3D Models:{' '}
                <span className="text-emerald-300 font-semibold">
                  {provenance.verifiedBuildingCount}
                </span>
              </div>
              <div>
                Master Plan Corridor Models:{' '}
                <span className="text-sky-300 font-semibold">
                  {provenance.masterPlanCorridorBuildingCount}
                </span>
              </div>
              <div>
                Approximate Local Models (Tagged Amber):{' '}
                <span className="text-amber-300 font-semibold">
                  {provenance.approximateLocalBuildingCount}
                </span>
              </div>
              <div className="pt-1 text-emerald-200">
                College Road Individualized Inventory: {provenance.collegeRoadStats.total} buildings (
                {provenance.collegeRoadStats.verified} verified,{' '}
                {provenance.collegeRoadStats.partialReference} partial ref,{' '}
                {provenance.collegeRoadStats.approximateLocal} approx local)
              </div>
            </div>

            <div className="p-3 rounded-lg bg-white/5 border border-white/10 space-y-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Attribution
              </div>
              {provenance.sources.map((s) => (
                <div key={s.name}>
                  <div className="font-semibold text-white">{s.name}</div>
                  <div className="text-[10.5px] text-emerald-300/80">{s.licenseOrUrl}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{s.coverage}</div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-400/25 space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                Transparency &amp; Limitations
              </div>
              {provenance.limitations.map((lim, i) => (
                <p key={i} className="text-[11px] text-amber-100/90 leading-relaxed">
                  {lim}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
