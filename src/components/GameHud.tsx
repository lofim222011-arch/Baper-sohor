import React, { useState } from 'react';
import { Cloud, CloudRain, Compass, Moon, Sun, Trophy, Volume2, VolumeX } from 'lucide-react';
import { GameSettings, HudSnapshot } from '../game/types';
import { HabiganjWorldEngine } from '../game/worldEngine';
import { ActiveChallengeHud } from './ActiveChallengeHud';
import {
  CustomControlsIcon,
  MapIcon,
  MissionIcon,
  PauseIcon,
  SettingsIcon,
  WalkIcon,
} from './GameIcons';
import { MiniMap } from './MiniMap';
import { SpeedometerDial } from './SpeedometerDial';
import { TouchControlsOverlay } from './TouchControlsOverlay';

interface GameHudProps {
  hud: HudSnapshot;
  settings: GameSettings;
  showTouchControls: boolean;
  engineRef: React.MutableRefObject<HabiganjWorldEngine | null>;
  onOpenPause: () => void;
  onOpenSettings: () => void;
  onOpenCustomizeControls: () => void;
  onOpenChallenges: () => void;
  onOpenMap: () => void;
  onToggleMute: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  settings,
  showTouchControls,
  engineRef,
  onOpenPause,
  onOpenSettings,
  onOpenCustomizeControls,
  onOpenChallenges,
  onOpenMap,
  onToggleMute,
}) => {
  const [missionExpanded, setMissionExpanded] = useState(false);

  const hours = Math.floor(hud.timeOfDayHours);
  const mins = Math.floor((hud.timeOfDayHours % 1) * 60);
  const timeStr = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  const isNight = hud.timeOfDayHours < 5.5 || hud.timeOfDayHours > 18.6;
  const uiScale = settings.uiScale ?? 1.0;

  const handleMissionClick = () => {
    setMissionExpanded((prev) => !prev);
    if (hud.activeMission) {
      engineRef.current?.setCustomWaypoint(
        hud.activeMission.targetX,
        hud.activeMission.targetZ,
        hud.activeMission.targetName
      );
    }
  };

  return (
    <>
      <div
        className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between"
        style={{
          paddingTop: 'max(10px, env(safe-area-inset-top))',
          paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
          paddingLeft: 'max(12px, env(safe-area-inset-left))',
          paddingRight: 'max(12px, env(safe-area-inset-right))',
        }}
      >
        {/* TOP ROW: Upper-Left Circular Minimap + Upper-Right AAA Command Bar */}
        <div className="flex items-start justify-between gap-3">
          <div style={{ transform: `scale(${uiScale})`, transformOrigin: 'top left' }}>
            <MiniMap hud={hud} onOpenMap={onOpenMap} />
          </div>

          <div
            className="flex flex-col items-end gap-1.5"
            style={{ transform: `scale(${uiScale})`, transformOrigin: 'top right' }}
          >
            {/* Unified Top-Right Command Bar */}
            <div className="pointer-events-auto aaa-glass-gold rounded-2xl px-2.5 py-1.5 flex items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-slate-100 font-mono-tabular pl-1">
                {hud.weather === 'rain' ? (
                  <CloudRain className="w-3.5 h-3.5 text-sky-400" />
                ) : hud.weather === 'cloudy' ? (
                  <Cloud className="w-3.5 h-3.5 text-slate-300" />
                ) : isNight ? (
                  <Moon className="w-3.5 h-3.5 text-indigo-300" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-[#e6c665]" />
                )}
                <span className="font-semibold text-[11.5px]">{timeStr}</span>
              </div>

              <div className="h-4 w-px bg-white/12" />

              <div className="font-mono-tabular font-bold text-[#f3d98b] text-[12px] tracking-tight px-0.5">
                ৳{hud.cashBDT.toLocaleString()}
              </div>

              <div className="h-4 w-px bg-white/12" />

              <div className="flex items-center gap-0.5">
                {hud.activeMission && (
                  <button
                    type="button"
                    onClick={handleMissionClick}
                    title="Mission Objective & GPS Pin"
                    aria-label="Mission Objective"
                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                      missionExpanded
                        ? 'bg-[#d4af37]/25 text-[#f3d98b] border border-[#d4af37]/50'
                        : 'hover:bg-white/10 text-[#e6c665]'
                    }`}
                  >
                    <MissionIcon className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenChallenges}
                  title="Challenge Hub (24 Challenges)"
                  aria-label="Challenge Hub"
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    hud.activeChallenge
                      ? 'bg-[#ea580c]/25 text-[#f3d98b] border border-[#ea580c]/60'
                      : 'hover:bg-white/10 text-[#f3d98b]'
                  }`}
                >
                  <Trophy className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenMap}
                  title="City Map (M)"
                  aria-label="City Map"
                  className="w-9 h-9 rounded-xl hover:bg-white/10 text-sky-300 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <MapIcon className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenCustomizeControls}
                  title="Customize Controls"
                  aria-label="Customize Controls"
                  className="w-9 h-9 rounded-xl hover:bg-white/10 text-slate-200 hover:text-[#f3d98b] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <CustomControlsIcon className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onToggleMute}
                  title={settings.muted ? 'Unmute Sound' : 'Mute Sound'}
                  aria-label={settings.muted ? 'Unmute Sound' : 'Mute Sound'}
                  className="hidden sm:flex w-9 h-9 rounded-xl hover:bg-white/10 text-slate-200 items-center justify-center transition-colors cursor-pointer"
                >
                  {settings.muted ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-slate-200" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onOpenSettings}
                  title="Settings"
                  aria-label="Settings"
                  className="w-9 h-9 rounded-xl hover:bg-white/10 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <SettingsIcon className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenPause}
                  title="Pause (Esc)"
                  aria-label="Pause Game"
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <PauseIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Expandable Active Mission Card (anchored cleanly beneath Top Command Bar) */}
            {hud.activeMission && missionExpanded && (
              <div className="pointer-events-auto aaa-glass-gold rounded-xl px-3.5 py-2.5 max-w-[270px] animate-aaa-scale-in">
                <div className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="font-semibold text-[#e6c665] flex items-center gap-1.5">
                    <MissionIcon className="w-3.5 h-3.5" />
                    Active Mission · +৳{hud.activeMission.rewardBDT}
                  </span>
                  <span className="font-mono-tabular text-slate-300">{hud.missionDistanceM} m</span>
                </div>
                <div className="text-xs font-semibold text-white mt-1">
                  {hud.activeMission.title}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Target: {hud.activeMission.targetName}
                </div>
              </div>
            )}

            {settings.showPerformanceStats && (
              <div className="aaa-glass-subtle rounded-lg px-2.5 py-1 text-[10.5px] font-mono-tabular text-slate-300 flex items-center gap-2.5">
                <span>{hud.fps} FPS</span>
                <span>
                  {hud.activeSectors}/{hud.totalSectors} Sectors
                </span>
                <span>{hud.drawCalls} Calls</span>
              </div>
            )}
            {settings.showDebugOverlay && (
              <div className="aaa-glass-subtle rounded-lg px-2.5 py-1 text-[10px] font-mono-tabular text-cyan-300 border border-cyan-400/30">
                Debug [F3]
              </div>
            )}
          </div>
        </div>

        {/* CENTER-TOP ACTIVE CHALLENGE & NOTIFICATION BANNER */}
        <div className="self-center flex flex-col items-center gap-2 w-full max-w-md px-2">
          {hud.activeChallenge && (
            <ActiveChallengeHud
              challenge={hud.activeChallenge}
              onSnapPhoto={() => engineRef.current?.triggerChallengePhotoSnap()}
              onLaunchMiniGame={() => engineRef.current?.launchActiveMiniGame()}
              onAbandon={() => engineRef.current?.abandonChallenge()}
            />
          )}
          {hud.dialogueBanner && (
            <div className="aaa-glass-gold rounded-xl px-4 py-2 max-w-md text-center animate-aaa-fade-up">
              <div className="text-[11px] font-semibold text-[#e6c665]">
                {hud.dialogueBanner.speaker}
              </div>
              <div className="text-xs text-slate-100 mt-0.5 leading-relaxed">
                {hud.dialogueBanner.text}
              </div>
            </div>
          )}
        </div>

        {/* BOTTOM AREA: Adaptive Layout for Touch Control Hub vs Desktop Keyboard HUD */}
        {showTouchControls ? (
          <div className="flex flex-col items-center gap-1.5 pb-0.5 pointer-events-none">
            {hud.interactPrompt && (
              <div className="aaa-glass-gold rounded-lg px-3 py-1 text-[11px] font-semibold text-[#f3d98b] animate-aaa-scale-in">
                {hud.interactPrompt}
              </div>
            )}

            {/* Compact Bottom-Center Driving Dial / Walking Telemetry (clear of joystick and action buttons) */}
            {hud.inVehicle ? (
              <div
                className="flex flex-col items-center gap-1"
                style={{ transform: `scale(${uiScale})`, transformOrigin: 'bottom center' }}
              >
                <SpeedometerDial
                  compact
                  speedKmh={hud.speedKmh}
                  maxSpeedKmh={hud.maxSpeedKmh}
                  vehicleKind={hud.vehicleKind}
                  vehicleLabel={hud.vehicleLabel}
                  reversing={hud.reversing}
                  braking={hud.braking}
                  headlightsOn={hud.headlightsOn}
                  weather={hud.weather}
                  onToggleHeadlights={() => engineRef.current?.triggerTouchAction('headlights')}
                  onHorn={() => engineRef.current?.triggerTouchAction('horn')}
                />
                {(hud.waypoint || hud.activeMission) && (
                  <button
                    type="button"
                    onClick={handleMissionClick}
                    className="pointer-events-auto aaa-glass-subtle rounded-lg px-2.5 py-1 flex items-center gap-1.5 text-[10.5px] text-slate-200 max-w-[220px] truncate cursor-pointer"
                  >
                    {hud.waypoint ? (
                      <>
                        <Compass className="w-3 h-3 text-sky-400 shrink-0" />
                        <span className="truncate">{hud.waypoint.label}</span>
                      </>
                    ) : hud.activeMission ? (
                      <>
                        <MissionIcon className="w-3 h-3 text-[#e6c665] shrink-0" />
                        <span className="truncate">{hud.activeMission.targetName}</span>
                        <span className="font-mono-tabular text-slate-400 shrink-0">
                          {hud.missionDistanceM}m
                        </span>
                      </>
                    ) : null}
                  </button>
                )}
              </div>
            ) : (
              <div
                className="aaa-glass rounded-xl px-3 py-1.5 flex items-center gap-3 text-[11px] max-w-[320px]"
                style={{ transform: `scale(${uiScale})`, transformOrigin: 'bottom center' }}
              >
                <div className="flex items-center gap-1.5 text-white font-mono-tabular">
                  <WalkIcon className="w-3.5 h-3.5 text-sky-400" />
                  <span className="font-bold text-sm leading-none">{hud.speedKmh}</span>
                  <span className="text-[10px] text-slate-400">km/h</span>
                </div>

                {(hud.waypoint || hud.activeMission) && (
                  <>
                    <div className="h-3.5 w-px bg-white/15" />
                    <button
                      type="button"
                      onClick={handleMissionClick}
                      className="pointer-events-auto flex items-center gap-1.5 text-slate-200 truncate cursor-pointer"
                    >
                      {hud.waypoint ? (
                        <>
                          <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span className="truncate max-w-[140px]">{hud.waypoint.label}</span>
                        </>
                      ) : hud.activeMission ? (
                        <>
                          <MissionIcon className="w-3.5 h-3.5 text-[#e6c665] shrink-0" />
                          <span className="truncate max-w-[120px]">{hud.activeMission.targetName}</span>
                          <span className="font-mono-tabular text-slate-400 shrink-0">
                            {hud.missionDistanceM}m
                          </span>
                        </>
                      ) : null}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Desktop / Controller Clean Bottom Telemetry Row */
          <div className="flex items-end justify-between gap-4">
            <div
              className="flex flex-col gap-2 max-w-xs"
              style={{ transform: `scale(${uiScale})`, transformOrigin: 'bottom left' }}
            >
              {hud.interactPrompt && (
                <div className="aaa-glass-gold rounded-lg px-3 py-1.5 text-xs font-semibold text-[#f3d98b] self-start animate-aaa-scale-in">
                  {hud.interactPrompt}
                </div>
              )}

              {hud.activeMission && (
                <div className="aaa-glass rounded-xl px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-3 text-[11px]">
                    <span className="font-semibold text-[#e6c665] flex items-center gap-1.5">
                      <MissionIcon className="w-3.5 h-3.5" />
                      Mission · +৳{hud.activeMission.rewardBDT}
                    </span>
                    <span className="font-mono-tabular text-slate-300">
                      {hud.missionDistanceM} m
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-white mt-0.5">
                    {hud.activeMission.title}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Target: {hud.activeMission.targetName}
                  </div>
                </div>
              )}

              {hud.waypoint && (
                <div className="aaa-glass-subtle rounded-lg px-3 py-1.5 text-[11px] text-sky-300 flex items-center gap-1.5 self-start">
                  <Compass className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate max-w-[220px]">{hud.waypoint.label}</span>
                </div>
              )}
            </div>

            <div
              style={{ transform: `scale(${uiScale})`, transformOrigin: 'bottom right' }}
            >
              {hud.inVehicle ? (
                <SpeedometerDial
                  speedKmh={hud.speedKmh}
                  maxSpeedKmh={hud.maxSpeedKmh}
                  vehicleKind={hud.vehicleKind}
                  vehicleLabel={hud.vehicleLabel}
                  reversing={hud.reversing}
                  braking={hud.braking}
                  headlightsOn={hud.headlightsOn}
                  weather={hud.weather}
                  onToggleHeadlights={() => engineRef.current?.triggerTouchAction('headlights')}
                  onHorn={() => engineRef.current?.triggerTouchAction('horn')}
                />
              ) : (
                <div className="aaa-glass-gold rounded-xl px-4 py-2.5 flex items-center gap-3">
                  <WalkIcon className="w-4 h-4 text-sky-400" />
                  <div className="text-right">
                    <div className="text-[11px] text-slate-300 font-medium">
                      {hud.vehicleLabel}
                    </div>
                    <div className="flex items-baseline justify-end gap-1 mt-0.5">
                      <span className="font-mono-tabular text-2xl font-bold text-white leading-none">
                        {hud.speedKmh}
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">km/h</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showTouchControls && (
        <TouchControlsOverlay
          engineRef={engineRef}
          inVehicle={hud.inVehicle}
          headlightsOn={hud.headlightsOn}
          interactPrompt={hud.interactPrompt}
          controlHub={settings.controlHub}
          onOpenMap={onOpenMap}
        />
      )}
    </>
  );
};
