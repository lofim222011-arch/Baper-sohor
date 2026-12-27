/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, RotateCw } from 'lucide-react';
import { ChallengeResultModal } from './components/ActiveChallengeHud';
import { BaperShohorBadge, BaperShohorLogo } from './components/BaperShohorLogo';
import { ChallengeHubModal } from './components/ChallengeHubModal';
import { ChallengeMiniGameModal } from './components/ChallengeMiniGameModal';
import { CustomizeControlsModal } from './components/CustomizeControlsModal';
import { FullMapModal } from './components/FullMapModal';
import { GameHud } from './components/GameHud';
import { PauseSettingsModal, SettingsTab } from './components/PauseSettingsModal';
import { TitleMenu } from './components/TitleMenu';
import {
  enterLandscapeFullscreen,
  exitFullscreenMode,
  isFullscreenActive,
  isPortraitViewport,
  lockLandscapeOrientation,
} from './game/displayManager';
import { worldToGeo } from './game/geoProjection';
import { ParsedGisImport } from './game/gisImporter';
import { GRID_DIM, MISSIONS, PLAYER_SPAWN } from './game/mapData';
import {
  loadGameProgress,
  loadSettings,
  mergeChallengeProgress,
  saveGameProgress,
  saveSettings,
} from './game/saveSystem';
import {
  DEFAULT_CHALLENGE_PROGRESS,
  GamePhase,
  GameSettings,
  HudSnapshot,
  SaveGameData,
  VehicleKind,
} from './game/types';
import { HabiganjWorldEngine } from './game/worldEngine';

const SPAWN_GEO = worldToGeo(PLAYER_SPAWN.x, PLAYER_SPAWN.z);

const INITIAL_HUD: HudSnapshot = {
  playerX: PLAYER_SPAWN.x,
  playerZ: PLAYER_SPAWN.z,
  playerYaw: PLAYER_SPAWN.yaw,
  lat: SPAWN_GEO.lat,
  lon: SPAWN_GEO.lon,
  speedKmh: 0,
  inVehicle: false,
  vehicleKind: null,
  vehicleLabel: 'On Foot',
  headlightsOn: false,
  reversing: false,
  braking: false,
  maxSpeedKmh: 36,
  district: 'Pourashava, Town Hall & Kalibari',
  wardNumber: 5,
  timeOfDayHours: 9.5,
  weather: 'clear',
  season: 'monsoon',
  cashBDT: 1200,
  activeMission: MISSIONS[0],
  completedMissionIds: [],
  missionDistanceM: 0,
  interactPrompt: null,
  dialogueBanner: null,
  fps: 60,
  activeSectors: GRID_DIM * GRID_DIM,
  totalSectors: GRID_DIM * GRID_DIM,
  drawCalls: 0,
  waypoint: null,
  insideBuilding: null,
  activeChallenge: null,
  challengeProgress: mergeChallengeProgress(DEFAULT_CHALLENGE_PROGRESS),
  lastChallengeResult: null,
  pendingMiniGame: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HabiganjWorldEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [savedGame, setSavedGame] = useState<SaveGameData | null>(() => loadGameProgress());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [titleSettingsTab, setTitleSettingsTab] = useState<SettingsTab | null>(null);
  const [pauseInitialTab, setPauseInitialTab] = useState<SettingsTab>('main');
  const [customizeControlsOpen, setCustomizeControlsOpen] = useState(false);
  const [challengeHubOpen, setChallengeHubOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [titleMapOpen, setTitleMapOpen] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [isPortrait, setIsPortrait] = useState(() => isPortraitViewport());
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());
  const [transitionLabel, setTransitionLabel] = useState<string | null>(null);
  const [webglContextLost, setWebglContextLost] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [importedGis, setImportedGis] = useState<ParsedGisImport | null>(null);
  const transitionTimerRef = useRef<number | null>(null);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    const splashTimer = window.setTimeout(() => setShowSplash(false), 3200);
    return () => window.clearTimeout(splashTimer);
  }, []);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    const detectEnvironment = () => {
      const hasTouch =
        'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768;
      setIsTouchDevice(hasTouch);
      const portrait = isPortraitViewport();
      setIsPortrait(portrait);
      if (!portrait) {
        setPortraitDismissed(false);
      }
      setIsFullscreen(isFullscreenActive());
    };

    detectEnvironment();
    window.addEventListener('resize', detectEnvironment);
    window.addEventListener('orientationchange', detectEnvironment);
    document.addEventListener('fullscreenchange', detectEnvironment);
    document.addEventListener('webkitfullscreenchange', detectEnvironment);
    return () => {
      window.removeEventListener('resize', detectEnvironment);
      window.removeEventListener('orientationchange', detectEnvironment);
      document.removeEventListener('fullscreenchange', detectEnvironment);
      document.removeEventListener('webkitfullscreenchange', detectEnvironment);
    };
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let cancelled = false;
    let initTimer: number | null = null;
    let hideSplashTimer: number | null = null;
    let rafId = 0;

    // Let the branded splash paint once before building the 3D world
    rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      initTimer = window.setTimeout(() => {
        if (cancelled) return;
        try {
          const engine = new HabiganjWorldEngine(
            mount,
            settings,
            (snap) => setHud(snap),
            (action) => {
              if (action === 'map') {
                setPhase((prev) => (prev === 'map' ? 'playing' : 'map'));
              } else if (action === 'pause') {
                setPhase((prev) => {
                  if (prev === 'playing') return 'paused';
                  if (prev === 'paused' || prev === 'map') return 'playing';
                  return prev;
                });
              } else if (action === 'toggleDebug') {
                setSettings((prev) => {
                  const next = { ...prev, showDebugOverlay: !prev.showDebugOverlay };
                  saveSettings(next);
                  engineRef.current?.applySettings(next);
                  return next;
                });
              }
            },
            (lost) => setWebglContextLost(lost)
          );
          if (cancelled) {
            engine.dispose();
            return;
          }
          engineRef.current = engine;
          setEngineError(null);
          hideSplashTimer = window.setTimeout(() => {
            if (!cancelled) setShowSplash(false);
          }, 260);
        } catch (err) {
          console.error('Failed to initialize HabiganjWorldEngine:', err);
          if (!cancelled) {
            setEngineError(
              err instanceof Error
                ? err.message
                : '3D graphics failed to initialize on this device.'
            );
            setShowSplash(false);
          }
        }
      }, 24);
    });

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (initTimer !== null) window.clearTimeout(initTimer);
      if (hideSplashTimer !== null) window.clearTimeout(hideSplashTimer);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const blockingOverlayOpen =
      customizeControlsOpen ||
      challengeHubOpen ||
      Boolean(hud.pendingMiniGame) ||
      Boolean(hud.lastChallengeResult);
    const effectivePhase = phase === 'playing' && blockingOverlayOpen ? 'paused' : phase;
    engineRef.current?.setPhase(effectivePhase);
  }, [phase, customizeControlsOpen, challengeHubOpen, hud.pendingMiniGame, hud.lastChallengeResult]);

  useEffect(() => {
    if (hud.lastChallengeResult?.success) {
      const data = engineRef.current?.getSaveData();
      if (data) {
        saveGameProgress(data);
        setSavedGame(data);
      }
    }
  }, [hud.lastChallengeResult]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const enterGameplayWithTransition = useCallback(
    (label: string, action: () => void) => {
      setTitleMapOpen(false);
      setTitleSettingsTab(null);
      setTransitionLabel(label);
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      if (isTouchDevice || settings.fullscreenPreferred) {
        void enterLandscapeFullscreen(settings.landscapeLock);
      } else {
        void lockLandscapeOrientation(settings.landscapeLock);
      }
      try {
        action();
        setPhase('playing');
      } catch (err) {
        console.error('Failed to enter gameplay:', err);
        setEngineError(
          err instanceof Error ? err.message : 'Unable to start gameplay.'
        );
      } finally {
        transitionTimerRef.current = window.setTimeout(() => {
          transitionTimerRef.current = null;
          setTransitionLabel(null);
        }, 420);
      }
    },
    [isTouchDevice, settings.fullscreenPreferred, settings.landscapeLock]
  );

  const handleNewGame = useCallback(() => {
    enterGameplayWithTransition('Entering Habiganj Pourashava...', () => {
      engineRef.current?.resetNewGame();
    });
  }, [enterGameplayWithTransition]);

  const handleContinueGame = useCallback(() => {
    enterGameplayWithTransition('Resuming Citizen Journey...', () => {
      if (savedGame) {
        if (savedGame.weather || savedGame.season) {
          setSettings((prev) => {
            const next = {
              ...prev,
              weather: savedGame.weather ?? prev.weather,
              season: savedGame.season ?? prev.season,
            };
            saveSettings(next);
            return next;
          });
        }
        engineRef.current?.loadFromSave(savedGame);
      }
    });
  }, [enterGameplayWithTransition, savedGame]);

  useEffect(() => {
    if (
      phase !== 'title' ||
      titleSettingsTab !== null ||
      titleMapOpen ||
      customizeControlsOpen ||
      challengeHubOpen ||
      showSplash
    ) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter') {
        e.preventDefault();
        if (savedGame) {
          handleContinueGame();
        } else {
          handleNewGame();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    phase,
    titleSettingsTab,
    titleMapOpen,
    customizeControlsOpen,
    challengeHubOpen,
    showSplash,
    savedGame,
    handleContinueGame,
    handleNewGame,
  ]);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applySettings(next);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    if (isFullscreenActive()) {
      await exitFullscreenMode();
      setIsFullscreen(false);
      handleUpdateSettings({ ...settings, fullscreenPreferred: false });
    } else {
      const ok = await enterLandscapeFullscreen(settings.landscapeLock);
      setIsFullscreen(ok || isFullscreenActive());
      handleUpdateSettings({ ...settings, fullscreenPreferred: true });
    }
  }, [handleUpdateSettings, settings]);

  const handleSaveGame = useCallback(() => {
    const data = engineRef.current?.getSaveData();
    if (data) {
      saveGameProgress(data);
      setSavedGame(data);
    }
  }, []);

  const handlePreviewGarageVehicle = useCallback((kind: VehicleKind, color: string) => {
    engineRef.current?.previewGarageVehicle(kind, color);
  }, []);

  const handleImportGis = useCallback((parsed: ParsedGisImport | null) => {
    setImportedGis(parsed);
    engineRef.current?.applyImportedGisFeatures(parsed);
  }, []);

  const handleStartChallenge = useCallback(
    (challengeId: string) => {
      setChallengeHubOpen(false);
      engineRef.current?.clearChallengeResult();
      if (phaseRef.current === 'title') {
        enterGameplayWithTransition('Loading Challenge...', () => {
          if (savedGame) {
            engineRef.current?.loadFromSave(savedGame);
          } else {
            engineRef.current?.resetNewGame();
          }
          engineRef.current?.startChallenge(challengeId);
        });
      } else {
        setPhase('playing');
        engineRef.current?.startChallenge(challengeId);
      }
    },
    [enterGameplayWithTransition, savedGame]
  );

  const handleExitToTitle = useCallback(() => {
    const data = engineRef.current?.getSaveData();
    if (data) {
      saveGameProgress(data);
      setSavedGame(data);
    }
    setChallengeHubOpen(false);
    setPhase('title');
  }, []);

  const liveChallengeProgress = savedGame?.challengeProgress
    ? mergeChallengeProgress(savedGame.challengeProgress)
    : hud.challengeProgress;

  const showTouchControls =
    settings.touchControls === 'on' || (settings.touchControls === 'auto' && isTouchDevice);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#070a0f]">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {webglContextLost && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 aaa-glass-gold rounded-xl px-4 py-2 text-xs text-amber-200">
          Restoring 3D graphics context...
        </div>
      )}

      {engineError && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e14]/95 p-6">
          <div className="aaa-glass-gold rounded-2xl p-6 max-w-sm w-full text-center flex flex-col items-center gap-4">
            <BaperShohorBadge className="w-12 h-12" />
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              3D Graphics Unavailable
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">{engineError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b89228] text-[#090c12] font-bold text-xs cursor-pointer"
            >
              Retry Launch
            </button>
          </div>
        </div>
      )}

      {phase === 'title' && (
        <TitleMenu
          savedGame={savedGame}
          challengeProgress={liveChallengeProgress}
          settings={settings}
          isFullscreen={isFullscreen}
          onNewGame={handleNewGame}
          onContinueGame={handleContinueGame}
          onOpenChallenges={() => setChallengeHubOpen(true)}
          onOpenMap={() => setTitleMapOpen(true)}
          onOpenSettings={(tab) => setTitleSettingsTab(tab)}
          onUpdateSettings={handleUpdateSettings}
          onToggleFullscreen={handleToggleFullscreen}
          onShowcaseModeChange={(mode) => engineRef.current?.setTitleShowcaseMode(mode)}
          onPreviewGarageVehicle={handlePreviewGarageVehicle}
        />
      )}

      {phase === 'title' && titleSettingsTab !== null && !customizeControlsOpen && (
        <PauseSettingsModal
          mode="title_settings"
          initialTab={titleSettingsTab}
          settings={settings}
          timeOfDayHours={hud.timeOfDayHours}
          isFullscreen={isFullscreen}
          onUpdateSettings={handleUpdateSettings}
          onSetTimeOfDay={(h) => engineRef.current?.setTimeOfDay(h)}
          onOpenCustomizeControls={() => setCustomizeControlsOpen(true)}
          onOpenChallenges={() => {
            setTitleSettingsTab(null);
            setChallengeHubOpen(true);
          }}
          onResume={() => setTitleSettingsTab(null)}
          onSaveGame={handleSaveGame}
          onExitToTitle={() => setTitleSettingsTab(null)}
        />
      )}

      {phase === 'title' && titleMapOpen && (
        <FullMapModal
          hud={hud}
          importedGis={importedGis}
          onImportGis={handleImportGis}
          onClose={() => setTitleMapOpen(false)}
          onSetWaypoint={(x, z, label) => {
            engineRef.current?.setCustomWaypoint(x, z, label);
          }}
          onClearWaypoint={() => engineRef.current?.clearCustomWaypoint()}
        />
      )}

      {phase === 'playing' &&
        !customizeControlsOpen &&
        !challengeHubOpen &&
        !hud.pendingMiniGame &&
        !hud.lastChallengeResult && (
          <GameHud
            hud={hud}
            settings={settings}
            showTouchControls={showTouchControls}
            engineRef={engineRef}
            onOpenPause={() => {
              setPauseInitialTab('main');
              setPhase('paused');
            }}
            onOpenSettings={() => {
              setPauseInitialTab('graphics');
              setPhase('paused');
            }}
            onOpenCustomizeControls={() => setCustomizeControlsOpen(true)}
            onOpenChallenges={() => setChallengeHubOpen(true)}
            onOpenMap={() => setPhase('map')}
            onToggleMute={() =>
              handleUpdateSettings({ ...settings, muted: !settings.muted })
            }
          />
        )}

      {phase === 'map' && (
        <FullMapModal
          hud={hud}
          importedGis={importedGis}
          onImportGis={handleImportGis}
          onClose={() => setPhase('playing')}
          onSetWaypoint={(x, z, label) => {
            engineRef.current?.setCustomWaypoint(x, z, label);
          }}
          onClearWaypoint={() => engineRef.current?.clearCustomWaypoint()}
        />
      )}

      {phase === 'paused' && !customizeControlsOpen && !challengeHubOpen && (
        <PauseSettingsModal
          mode="pause"
          initialTab={pauseInitialTab}
          settings={settings}
          timeOfDayHours={hud.timeOfDayHours}
          isFullscreen={isFullscreen}
          onUpdateSettings={handleUpdateSettings}
          onSetTimeOfDay={(h) => engineRef.current?.setTimeOfDay(h)}
          onOpenCustomizeControls={() => setCustomizeControlsOpen(true)}
          onOpenChallenges={() => setChallengeHubOpen(true)}
          onResume={() => setPhase('playing')}
          onSaveGame={handleSaveGame}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {customizeControlsOpen && (
        <CustomizeControlsModal
          settings={settings}
          initialMode={hud.inVehicle ? 'driving' : 'walking'}
          onUpdateSettings={handleUpdateSettings}
          onClose={() => setCustomizeControlsOpen(false)}
        />
      )}

      {challengeHubOpen && (
        <ChallengeHubModal
          cashBDT={phase === 'title' ? savedGame?.cashBDT ?? hud.cashBDT : hud.cashBDT}
          progress={phase === 'title' ? liveChallengeProgress : hud.challengeProgress}
          onStartChallenge={handleStartChallenge}
          onClose={() => setChallengeHubOpen(false)}
        />
      )}

      {hud.pendingMiniGame && (
        <ChallengeMiniGameModal
          type={hud.pendingMiniGame}
          onComplete={(success, note) =>
            engineRef.current?.completeActiveMiniGame(success, note)
          }
          onCancel={() => engineRef.current?.completeActiveMiniGame(false)}
        />
      )}

      {hud.lastChallengeResult && (
        <ChallengeResultModal
          result={hud.lastChallengeResult}
          onReplay={() => handleStartChallenge(hud.lastChallengeResult!.challengeId)}
          onOpenHub={() => {
            engineRef.current?.clearChallengeResult();
            setChallengeHubOpen(true);
          }}
          onClose={() => engineRef.current?.clearChallengeResult()}
        />
      )}

      {/* Brief Branded Baper Shohor Splash Screen */}
      {showSplash && (
        <div
          onClick={() => setShowSplash(false)}
          className="pointer-events-auto fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0b0e14] cursor-pointer px-6"
        >
          <div className="flex flex-col items-center gap-4 animate-aaa-scale-in">
            <BaperShohorBadge className="w-16 h-16" />
            <BaperShohorLogo className="w-[260px] sm:w-[340px]" />
            <div className="w-40 h-1 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#d4af37] to-[#ea580c] animate-pulse" />
            </div>
            <div className="text-[11px] uppercase tracking-[0.26em] text-slate-400">
              Habiganj Open-World Adventure
            </div>
          </div>
        </div>
      )}

      {/* Lightweight Smooth Gameplay Loading Transition */}
      {transitionLabel && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e14]/96 animate-aaa-scale-in">
          <div className="aaa-glass-gold rounded-2xl px-8 py-6 text-center flex flex-col items-center gap-3">
            <BaperShohorBadge className="w-11 h-11" />
            <div className="font-display text-2xl font-bold tracking-[0.12em] bg-gradient-to-r from-[#f3d98b] via-[#d4af37] to-[#ea580c] bg-clip-text text-transparent">
              BAPER SHOHOR
            </div>
            <div className="text-xs text-slate-300">{transitionLabel}</div>
          </div>
        </div>
      )}

      {/* Landscape-Only Guard Overlay on Mobile Portrait */}
      {isTouchDevice && isPortrait && !portraitDismissed && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#070a0f]/96 p-6">
          <div className="aaa-glass-gold rounded-2xl p-6 max-w-sm w-full text-center flex flex-col items-center gap-4 animate-aaa-scale-in">
            <div className="w-14 h-14 rounded-2xl bg-[#d4af37]/15 border border-[#d4af37]/50 flex items-center justify-center text-[#f3d98b]">
              <RotateCw className="w-7 h-7" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold tracking-wide text-white">
                LANDSCAPE ORIENTATION REQUIRED
              </h2>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                Baper Shohor is designed for immersive widescreen landscape play. Rotate your device to Landscape Left or Landscape Right.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await enterLandscapeFullscreen(settings.landscapeLock);
                setIsFullscreen(isFullscreenActive());
                setIsPortrait(isPortraitViewport());
              }}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b89228] text-[#090c12] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" /> Enter Landscape Fullscreen
            </button>
            <button
              type="button"
              onClick={() => setPortraitDismissed(true)}
              className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
            >
              Continue if browser blocks rotation lock
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
