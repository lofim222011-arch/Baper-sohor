import React, { useEffect, useState } from 'react';
import {
  Info,
  Check,
  Gamepad2,
  Home,
  Maximize2,
  Minimize2,
  Monitor,
  Music,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  enterLandscapeFullscreen,
  exitFullscreenMode,
  lockLandscapeOrientation,
} from '../game/displayManager';
import { cloneControlHub } from '../game/controlHubLayout';
import {
  DEFAULT_CONTROL_HUB,
  DEFAULT_CUSTOM_GRAPHICS,
  DEFAULT_KEY_BINDINGS,
  GameSettings,
  GraphicsPreset,
  KeyBindings,
  SeasonType,
  WeatherType,
} from '../game/types';
import { BaperShohorBadge, BaperShohorLogo } from './BaperShohorLogo';
import { CustomControlsIcon } from './GameIcons';

export type SettingsTab = 'main' | 'graphics' | 'gameplay' | 'audio' | 'display' | 'about';

interface PauseSettingsModalProps {
  mode: 'pause' | 'title_settings';
  initialTab?: SettingsTab;
  settings: GameSettings;
  timeOfDayHours: number;
  isFullscreen: boolean;
  onUpdateSettings: (next: GameSettings) => void;
  onSetTimeOfDay: (hours: number) => void;
  onOpenCustomizeControls: () => void;
  onOpenChallenges?: () => void;
  onResume: () => void;
  onSaveGame: () => void;
  onExitToTitle: () => void;
}

const KEY_LABELS: { key: keyof KeyBindings; label: string }[] = [
  { key: 'forward', label: 'Move Forward / Accelerate' },
  { key: 'backward', label: 'Move Backward / Reverse' },
  { key: 'left', label: 'Strafe / Steer Left' },
  { key: 'right', label: 'Strafe / Steer Right' },
  { key: 'run', label: 'Sprint (On Foot)' },
  { key: 'jump', label: 'Jump / Vehicle Brake' },
  { key: 'interact', label: 'Board Vehicle / Talk / Enter' },
  { key: 'horn', label: 'Horn / Rickshaw Bell' },
  { key: 'headlights', label: 'Toggle Headlights' },
  { key: 'camera', label: 'Switch Camera Distance' },
  { key: 'map', label: 'Open GPS Map' },
];

export const PauseSettingsModal: React.FC<PauseSettingsModalProps> = ({
  mode,
  initialTab = 'main',
  settings,
  timeOfDayHours,
  isFullscreen,
  onUpdateSettings,
  onSetTimeOfDay,
  onOpenCustomizeControls,
  onOpenChallenges,
  onResume,
  onSaveGame,
  onExitToTitle,
}) => {
  const [tab, setTab] = useState<SettingsTab>(
    mode === 'title_settings' && initialTab === 'main' ? 'graphics' : initialTab
  );
  const [listeningKey, setListeningKey] = useState<keyof KeyBindings | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (!listeningKey) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') {
        onUpdateSettings({
          ...settings,
          keyBindings: {
            ...settings.keyBindings,
            [listeningKey]: e.code,
          },
        });
      }
      setListeningKey(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [listeningKey, settings, onUpdateSettings]);

  const handleSave = () => {
    onSaveGame();
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const tabBtnClass = (id: SettingsTab) =>
    `min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
      tab === id
        ? 'bg-[#d4af37] text-[#090c12] shadow-sm'
        : 'text-slate-300 hover:bg-white/10'
    }`;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-5">
      <div className="aaa-glass-gold rounded-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] animate-aaa-scale-in">
        {/* Header Navigation Tabs */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {mode === 'pause' && (
              <button type="button" onClick={() => setTab('main')} className={tabBtnClass('main')}>
                Pause
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('graphics')}
              className={tabBtnClass('graphics')}
            >
              <Monitor className="w-3.5 h-3.5" /> Graphics
            </button>
            <button
              type="button"
              onClick={() => setTab('gameplay')}
              className={tabBtnClass('gameplay')}
            >
              <Gamepad2 className="w-3.5 h-3.5" /> Gameplay
            </button>
            <button type="button" onClick={() => setTab('audio')} className={tabBtnClass('audio')}>
              <Volume2 className="w-3.5 h-3.5" /> Audio
            </button>
            <button
              type="button"
              onClick={() => setTab('display')}
              className={tabBtnClass('display')}
            >
              <Sliders className="w-3.5 h-3.5" /> Display
            </button>
            <button
              type="button"
              onClick={() => setTab('about')}
              className={tabBtnClass('about')}
            >
              <Info className="w-3.5 h-3.5" /> About
            </button>
          </div>

          <button
            type="button"
            onClick={onResume}
            aria-label="Close Settings"
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          {/* PAUSE MAIN MENU */}
          {tab === 'main' && mode === 'pause' && (
            <div className="flex flex-col gap-2.5 max-w-sm mx-auto py-3">
              <div className="flex items-center justify-center gap-2.5 pb-1">
                <BaperShohorBadge size={36} />
                <span className="font-display text-2xl font-extrabold tracking-[0.06em] text-white">
                  BAPER SHOHOR
                </span>
              </div>
              <button
                type="button"
                onClick={onResume}
                className="min-h-[48px] py-3 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#ea580c] hover:brightness-110 text-[#090c12] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" /> Resume Baper Shohor
              </button>
              {onOpenChallenges && (
                <button
                  type="button"
                  onClick={onOpenChallenges}
                  className="min-h-[44px] py-2.5 px-4 rounded-xl bg-[#ea580c]/18 hover:bg-[#ea580c]/28 border border-[#ea580c]/50 text-orange-100 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trophy className="w-4 h-4 text-[#f3d98b]" /> Open Challenge Hub
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {savedToast ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Save className="w-4 h-4 text-[#e6c665]" />
                )}
                {savedToast ? 'Progress Saved!' : 'Save Game Progress'}
              </button>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setTab('graphics')}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-medium text-xs cursor-pointer"
                >
                  Graphics &amp; World
                </button>
                <button
                  type="button"
                  onClick={() => setTab('gameplay')}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-medium text-xs cursor-pointer"
                >
                  Gameplay &amp; Touch
                </button>
                <button
                  type="button"
                  onClick={() => setTab('audio')}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-medium text-xs cursor-pointer"
                >
                  Audio Mixer
                </button>
                <button
                  type="button"
                  onClick={() => setTab('display')}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-medium text-xs cursor-pointer"
                >
                  Display &amp; Landscape
                </button>
              </div>
              <button
                type="button"
                onClick={onOpenCustomizeControls}
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-[#d4af37]/15 hover:bg-[#d4af37]/25 border border-[#d4af37]/45 text-[#f3d98b] font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <CustomControlsIcon className="w-4 h-4" /> Customize Touch Controls
              </button>
              <button
                type="button"
                onClick={onExitToTitle}
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-200 font-medium text-sm flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                <Home className="w-4 h-4" /> Return to Home Screen
              </button>
            </div>
          )}

          {/* TAB 1: GRAPHICS */}
          {tab === 'graphics' && (
            <div className="flex flex-col gap-5 text-xs">
              <div>
                <div className="text-slate-200 font-semibold mb-2">
                  Quality &amp; 6x6 Sector Streaming Preset
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(['low', 'medium', 'high', 'custom'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, graphics: p })}
                      className={`min-h-[40px] py-2 px-3 rounded-xl capitalize font-semibold border cursor-pointer transition-colors ${
                        settings.graphics === p
                          ? 'bg-[#d4af37] border-[#f3d98b] text-[#090c12]'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Low maximizes mobile FPS; Medium balances distance; High unlocks crisp shadows; Custom tunes every pass.
                </p>
              </div>

              {settings.graphics === 'custom' && (
                <div className="p-4 rounded-xl bg-white/5 border border-[#d4af37]/30 flex flex-col gap-3.5 animate-aaa-fade-up">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#f3d98b]">Custom Render Pipeline</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          customGraphics: { ...DEFAULT_CUSTOM_GRAPHICS },
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset Custom
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <div className="flex justify-between text-slate-300 mb-1">
                        <span>Resolution Scale (DPR)</span>
                        <span className="font-mono-tabular text-[#e6c665]">
                          {settings.customGraphics.pixelRatioScale.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.75}
                        max={2.0}
                        step={0.125}
                        value={settings.customGraphics.pixelRatioScale}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            customGraphics: {
                              ...settings.customGraphics,
                              pixelRatioScale: parseFloat(e.target.value),
                            },
                          })
                        }
                        className="w-full accent-[#d4af37]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-slate-300 mb-1">
                        <span>Shadow Distance</span>
                        <span className="font-mono-tabular text-[#e6c665]">
                          {settings.customGraphics.shadowDistance} m
                        </span>
                      </div>
                      <input
                        type="range"
                        min={45}
                        max={120}
                        step={5}
                        value={settings.customGraphics.shadowDistance}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            customGraphics: {
                              ...settings.customGraphics,
                              shadowDistance: parseInt(e.target.value, 10),
                            },
                          })
                        }
                        className="w-full accent-[#d4af37]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-slate-300 mb-1">
                        <span>Traffic &amp; Pedestrian Density</span>
                        <span className="font-mono-tabular text-[#e6c665]">
                          {Math.round(settings.customGraphics.npcDensity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={1.0}
                        step={0.1}
                        value={settings.customGraphics.npcDensity}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            customGraphics: {
                              ...settings.customGraphics,
                              npcDensity: parseFloat(e.target.value),
                            },
                          })
                        }
                        className="w-full accent-[#d4af37]"
                      />
                    </div>

                    <div>
                      <div className="text-slate-300 mb-1">Streaming Sector Radius</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([1, 2, 3] as const).map((rad) => (
                          <button
                            key={rad}
                            type="button"
                            onClick={() =>
                              onUpdateSettings({
                                ...settings,
                                customGraphics: { ...settings.customGraphics, sectorRadius: rad },
                              })
                            }
                            className={`py-1.5 rounded-lg border font-mono-tabular cursor-pointer ${
                              settings.customGraphics.sectorRadius === rad
                                ? 'bg-[#d4af37]/25 border-[#d4af37] text-[#f3d98b]'
                                : 'bg-white/5 border-white/10 text-slate-300'
                            }`}
                          >
                            {rad} Sector{rad > 1 ? 's' : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center justify-between pt-1 cursor-pointer">
                    <span className="text-slate-200 font-medium">Dynamic Sun &amp; Building Shadows</span>
                    <input
                      type="checkbox"
                      checked={settings.customGraphics.shadowsEnabled}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          customGraphics: {
                            ...settings.customGraphics,
                            shadowsEnabled: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 accent-[#d4af37]"
                    />
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-slate-200 font-semibold mb-2">Weather</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['clear', 'cloudy', 'rain'] as WeatherType[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, weather: w })}
                        className={`min-h-[38px] py-2 rounded-xl capitalize font-medium border cursor-pointer ${
                          settings.weather === w
                            ? 'bg-sky-600 border-sky-400 text-white'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-slate-200 font-semibold mb-2">Bangladesh Season</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['summer', 'monsoon', 'winter'] as SeasonType[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, season: s })}
                        className={`min-h-[38px] py-2 rounded-xl capitalize font-medium border cursor-pointer ${
                          settings.season === s
                            ? 'bg-amber-600 border-amber-400 text-white'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-slate-200 font-semibold mb-2">
                  <span>Time of Day</span>
                  <span className="font-mono-tabular text-[#e6c665]">
                    {String(Math.floor(timeOfDayHours)).padStart(2, '0')}:
                    {String(Math.floor((timeOfDayHours % 1) * 60)).padStart(2, '0')}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {[
                    { label: 'Dawn (06:00)', h: 6 },
                    { label: 'Noon (12:30)', h: 12.5 },
                    { label: 'Golden (17:45)', h: 17.75 },
                    { label: 'Night (21:30)', h: 21.5 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onSetTimeOfDay(preset.h)}
                      className="py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={0}
                  max={23.9}
                  step={0.25}
                  value={timeOfDayHours}
                  onChange={(e) => onSetTimeOfDay(parseFloat(e.target.value))}
                  className="w-full accent-[#d4af37]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-200">Performance Stats</div>
                    <div className="text-[11px] text-slate-400">FPS, active sectors &amp; draw calls</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showPerformanceStats}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, showPerformanceStats: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#d4af37]"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-200">QA Debug Overlay (F3)</div>
                    <div className="text-[11px] text-slate-400">Road centerlines &amp; sector grid</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showDebugOverlay}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, showDebugOverlay: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#d4af37]"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 2: GAMEPLAY */}
          {tab === 'gameplay' && (
            <div className="flex flex-col gap-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div>
                  <div className="flex justify-between text-slate-200 font-semibold mb-1.5">
                    <span>Camera Sensitivity</span>
                    <span className="font-mono-tabular text-[#e6c665]">
                      {settings.cameraSensitivity.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={settings.cameraSensitivity}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        cameraSensitivity: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-[#d4af37]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-slate-200 font-semibold mb-1.5">
                    <span>Joystick Sensitivity</span>
                    <span className="font-mono-tabular text-[#e6c665]">
                      {settings.joystickSensitivity.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    value={settings.joystickSensitivity}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        joystickSensitivity: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-[#d4af37]"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-[#e6c665]" /> Control Hub &amp; Touch Layout
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['auto', 'on', 'off'] as const).map((tc) => (
                      <button
                        key={tc}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, touchControls: tc })}
                        className={`px-2.5 py-1 rounded-lg uppercase text-[10.5px] font-semibold border cursor-pointer ${
                          settings.touchControls === tc
                            ? 'bg-[#d4af37] border-[#f3d98b] text-[#090c12]'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        {tc}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          controlHub: cloneControlHub(DEFAULT_CONTROL_HUB),
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] text-slate-200 cursor-pointer"
                    >
                      Restore Default
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Move, resize, adjust opacity, or show/hide individual buttons separately for Walking Mode and Driving Mode.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenCustomizeControls}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b89228] hover:from-[#e2be4a] hover:to-[#c9a130] text-[#090c12] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <CustomControlsIcon className="w-4 h-4" /> Customize Controls
                  </button>
                </div>

                <label className="flex items-center justify-between pt-1 cursor-pointer border-t border-white/10">
                  <span className="text-slate-300">Haptic Touch Feedback (Vibration)</span>
                  <input
                    type="checkbox"
                    checked={settings.controlHub.haptics}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        controlHub: {
                          ...cloneControlHub(settings.controlHub),
                          haptics: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 accent-[#d4af37]"
                  />
                </label>
              </div>

              {/* PC Keybindings */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-slate-300 font-semibold">
                    PC Keyboard Bindings — click any key to rebind
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        keyBindings: { ...DEFAULT_KEY_BINDINGS },
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 cursor-pointer"
                  >
                    Reset Keys
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {KEY_LABELS.map(({ key, label }) => {
                    const isListening = listeningKey === key;
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/10"
                      >
                        <span className="text-slate-200">{label}</span>
                        <button
                          type="button"
                          onClick={() => setListeningKey(key)}
                          className={`px-2.5 py-1 rounded-lg font-mono-tabular text-[11px] font-semibold cursor-pointer ${
                            isListening
                              ? 'bg-[#d4af37] text-[#090c12]'
                              : 'bg-slate-800 text-[#e6c665] border border-white/10'
                          }`}
                        >
                          {isListening ? 'Press Key...' : settings.keyBindings[key]}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: AUDIO */}
          {tab === 'audio' && (
            <div className="flex flex-col gap-4 text-xs max-w-lg mx-auto py-2">
              <div className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/10">
                <div>
                  <div className="text-sm font-semibold text-white">Audio Output</div>
                  <div className="text-[11px] text-slate-400">
                    Global mute toggle for city ambience, music, and vehicle SFX
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
                  className={`min-h-[40px] px-4 rounded-xl font-semibold flex items-center gap-2 border cursor-pointer ${
                    settings.muted
                      ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                      : 'bg-emerald-600/20 border-emerald-400/50 text-emerald-200'
                  }`}
                >
                  {settings.muted ? (
                    <>
                      <VolumeX className="w-4 h-4" /> Muted
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4" /> Active
                    </>
                  )}
                </button>
              </div>

              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-4">
                <div>
                  <div className="flex justify-between text-slate-200 font-semibold mb-1.5">
                    <span className="flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-[#e6c665]" /> Master Volume
                    </span>
                    <span className="font-mono-tabular text-[#e6c665]">
                      {Math.round(settings.masterVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.masterVolume}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, masterVolume: parseFloat(e.target.value) })
                    }
                    className="w-full accent-[#d4af37]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-slate-200 font-semibold mb-1.5">
                    <span className="flex items-center gap-2">
                      <Music className="w-4 h-4 text-sky-400" /> Ambient Music &amp; Atmosphere
                    </span>
                    <span className="font-mono-tabular text-[#e6c665]">
                      {Math.round(settings.musicVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.musicVolume}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, musicVolume: parseFloat(e.target.value) })
                    }
                    className="w-full accent-[#d4af37]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-slate-200 font-semibold mb-1.5">
                    <span className="flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-emerald-400" /> Sound Effects (Horns, Bells &amp; Steps)
                    </span>
                    <span className="font-mono-tabular text-[#e6c665]">
                      {Math.round(settings.sfxVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.sfxVolume}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, sfxVolume: parseFloat(e.target.value) })
                    }
                    className="w-full accent-[#d4af37]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: DISPLAY */}
          {tab === 'display' && (
            <div className="flex flex-col gap-4 text-xs max-w-lg mx-auto py-2">
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-white">Landscape Fullscreen</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Hides browser chrome and locks landscape view where supported
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (isFullscreen) {
                      await exitFullscreenMode();
                      onUpdateSettings({ ...settings, fullscreenPreferred: false });
                    } else {
                      await enterLandscapeFullscreen(settings.landscapeLock);
                      onUpdateSettings({ ...settings, fullscreenPreferred: true });
                    }
                  }}
                  className={`min-h-[42px] px-4 rounded-xl font-semibold flex items-center gap-2 border cursor-pointer shrink-0 ${
                    isFullscreen
                      ? 'bg-[#d4af37] border-[#f3d98b] text-[#090c12]'
                      : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                  }`}
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="w-4 h-4" /> Exit Fullscreen
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-4 h-4" /> Enter Fullscreen
                    </>
                  )}
                </button>
              </div>

              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-200 font-semibold mb-2">
                  Landscape Orientation Preference
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'auto', label: 'Auto Landscape' },
                      { id: 'left', label: 'Landscape Left' },
                      { id: 'right', label: 'Landscape Right' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ ...settings, landscapeLock: opt.id });
                        void lockLandscapeOrientation(opt.id);
                      }}
                      className={`min-h-[40px] py-2 px-2.5 rounded-xl font-semibold border cursor-pointer ${
                        settings.landscapeLock === opt.id
                          ? 'bg-[#d4af37] border-[#f3d98b] text-[#090c12]'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Supports both Landscape Left and Landscape Right orientations on Android &amp; mobile browsers.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <div className="flex justify-between text-slate-200 font-semibold mb-1.5">
                  <span>HUD UI Scale</span>
                  <span className="font-mono-tabular text-[#e6c665]">
                    {Math.round(settings.uiScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.85}
                  max={1.15}
                  step={0.05}
                  value={settings.uiScale}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, uiScale: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[#d4af37]"
                />
                <div className="flex justify-between text-[10.5px] text-slate-400 mt-1">
                  <span>Compact (85%)</span>
                  <span>Default (100%)</span>
                  <span>Large (115%)</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: ABOUT BAPER SHOHOR */}
          {tab === 'about' && (
            <div className="flex flex-col items-center text-center gap-4 max-w-lg mx-auto py-3 text-xs">
              <BaperShohorLogo />
              <div className="text-slate-300 leading-relaxed space-y-2">
                <p className="text-sm font-semibold text-white">
                  Open World · Life Simulation · Comedy · Challenge Adventure
                </p>
                <p>
                  Set in a faithfully reconstructed Habiganj Pourashava, Bangladesh — drive cycle rickshaws, green CNG auto-rickshaws, commuter bikes, sedans, and buses past real landmarks like Town Hall, Shaheed Minar, Brindaban Govt. College, Pourashava Office, Chowdhury Bazar, and the Khowai River.
                </p>
                <p className="text-slate-400">
                  Meet hilarious local personalities with original Bangla dialogue, complete 24 harmless Funny City, Comedy, and Skill challenges, and unlock exclusive outfits, character accessories, badges, and vehicle paint finishes.
                </p>
              </div>
              <div className="w-full p-3 rounded-xl bg-white/5 border border-white/10 text-[11px] text-slate-400">
                Geographic foundations: OpenStreetMap (ODbL), BBS Small Area Atlas, and Habiganj Municipality Master Plan references. © 2026 Baper Shohor.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
