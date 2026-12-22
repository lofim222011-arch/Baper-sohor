import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, EyeOff, Grid, RotateCcw, Smartphone, X } from 'lucide-react';
import {
  clampControlPosition,
  cloneControlHub,
  CONTROL_META,
  detectOverlappingControlIds,
  DRIVING_CONTROL_ORDER,
  resetControlHubMode,
  WALKING_CONTROL_ORDER,
} from '../game/controlHubLayout';
import {
  AnyControlId,
  ControlHubMode,
  DEFAULT_CONTROL_HUB,
  DrivingControlId,
  GameSettings,
  WalkingControlId,
} from '../game/types';
import {
  BrakePadIcon,
  CameraIcon,
  CustomControlsIcon,
  DriveThrottleIcon,
  EnterExitVehicleIcon,
  HeadlightsIcon,
  HornIcon,
  InteractIcon,
  JumpIcon,
  MapIcon,
  ReverseGearIcon,
  RunIcon,
  VehicleIcon,
  WalkIcon,
} from './GameIcons';

interface CustomizeControlsModalProps {
  settings: GameSettings;
  initialMode?: ControlHubMode;
  onUpdateSettings: (next: GameSettings) => void;
  onClose: () => void;
}

function renderControlIcon(id: AnyControlId): React.ReactNode {
  switch (id) {
    case 'joystick':
      return <WalkIcon />;
    case 'interact':
      return <InteractIcon />;
    case 'jump':
      return <JumpIcon />;
    case 'run':
      return <RunIcon />;
    case 'vehicle':
      return <VehicleIcon />;
    case 'camera':
      return <CameraIcon />;
    case 'map':
      return <MapIcon />;
    case 'drive':
      return <DriveThrottleIcon />;
    case 'brake':
      return <BrakePadIcon />;
    case 'reverse':
      return <ReverseGearIcon />;
    case 'exit_vehicle':
      return <EnterExitVehicleIcon />;
    case 'horn':
      return <HornIcon />;
    case 'headlights':
      return <HeadlightsIcon />;
  }
}

export const CustomizeControlsModal: React.FC<CustomizeControlsModalProps> = ({
  settings,
  initialMode = 'walking',
  onUpdateSettings,
  onClose,
}) => {
  const [mode, setMode] = useState<ControlHubMode>(initialMode);
  const [selectedId, setSelectedId] = useState<AnyControlId>('joystick');
  const [draggingId, setDraggingId] = useState<AnyControlId | null>(null);
  const [inspectorMinimized, setInspectorMinimized] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 844,
    h: typeof window !== 'undefined' ? window.innerHeight : 390,
  }));

  const dragOffset = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const dragPointerId = useRef<number | null>(null);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const hub = settings.controlHub;
  const controlIds: AnyControlId[] =
    mode === 'walking' ? WALKING_CONTROL_ORDER : DRIVING_CONTROL_ORDER;

  useEffect(() => {
    if (!controlIds.includes(selectedId)) {
      setSelectedId(controlIds[0]);
    }
  }, [mode, controlIds, selectedId]);

  const getItem = (id: AnyControlId) => {
    if (mode === 'walking') {
      return hub.walking[id as WalkingControlId] ?? DEFAULT_CONTROL_HUB.walking.joystick;
    }
    return hub.driving[id as DrivingControlId] ?? DEFAULT_CONTROL_HUB.driving.joystick;
  };

  const commitHub = (nextHub: typeof hub) => {
    onUpdateSettings({
      ...settings,
      controlHub: nextHub,
    });
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1200);
  };

  const updateSelectedItem = (patch: Partial<{ xPct: number; yPct: number; scale: number; opacity: number; visible: boolean }>) => {
    const nextHub = cloneControlHub(hub);
    if (mode === 'walking') {
      const key = selectedId as WalkingControlId;
      nextHub.walking[key] = { ...nextHub.walking[key], ...patch };
    } else {
      const key = selectedId as DrivingControlId;
      nextHub.driving[key] = { ...nextHub.driving[key], ...patch };
    }
    commitHub(nextHub);
  };

  const overlaps = useMemo(
    () => detectOverlappingControlIds(mode, hub, viewport.w, viewport.h),
    [mode, hub, viewport.w, viewport.h]
  );

  const selectedItem = getItem(selectedId);
  const selectedMeta = CONTROL_META[selectedId];

  const handleDragStart = (id: AnyControlId, e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setSelectedId(id);
    setDraggingId(id);
    dragPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);

    const item = getItem(id);
    const meta = CONTROL_META[id];
    const px = Math.round(meta.baseSizePx * item.scale);
    const clamped = clampControlPosition(item.xPct, item.yPct, px, viewport.w, viewport.h);
    const centerX = (clamped.xPct / 100) * viewport.w;
    const centerY = (clamped.yPct / 100) * viewport.h;
    dragOffset.current = {
      dx: e.clientX - centerX,
      dy: e.clientY - centerY,
    };
  };

  const handleDragMove = (id: AnyControlId, e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingId !== id || dragPointerId.current !== e.pointerId) return;
    const item = getItem(id);
    const meta = CONTROL_META[id];
    const px = Math.round(meta.baseSizePx * item.scale);

    let rawXPct = ((e.clientX - dragOffset.current.dx) / Math.max(1, viewport.w)) * 100;
    let rawYPct = ((e.clientY - dragOffset.current.dy) / Math.max(1, viewport.h)) * 100;

    if (hub.snapToGrid) {
      rawXPct = Math.round(rawXPct / 2) * 2;
      rawYPct = Math.round(rawYPct / 2) * 2;
    }

    const clamped = clampControlPosition(rawXPct, rawYPct, px, viewport.w, viewport.h);
    const nextHub = cloneControlHub(hub);
    if (mode === 'walking') {
      nextHub.walking[id as WalkingControlId] = {
        ...nextHub.walking[id as WalkingControlId],
        xPct: clamped.xPct,
        yPct: clamped.yPct,
      };
    } else {
      nextHub.driving[id as DrivingControlId] = {
        ...nextHub.driving[id as DrivingControlId],
        xPct: clamped.xPct,
        yPct: clamped.yPct,
      };
    }
    commitHub(nextHub);
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerId.current === e.pointerId) {
      dragPointerId.current = null;
      setDraggingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#060a11]/78 select-none overflow-hidden"
      style={{
        backgroundImage: hub.snapToGrid
          ? 'linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)'
          : undefined,
        backgroundSize: hub.snapToGrid ? '4% 8%' : undefined,
      }}
    >
      {/* Ghosted Safe-Zone Outlines (Circular Minimap Top-Left & Command Bar Top-Right) */}
      <div className="pointer-events-none fixed top-3 left-3 w-[122px] h-[122px] sm:w-[138px] sm:h-[138px] rounded-full border border-dashed border-white/18 bg-white/[0.02] flex items-center justify-center">
        <span className="text-[10px] font-medium text-slate-400/70">Minimap Zone</span>
      </div>

      {/* TOP EDITOR HEADER BAR */}
      <header
        className="pointer-events-auto fixed top-2.5 left-1/2 -translate-x-1/2 z-20 aaa-glass-gold rounded-2xl px-3 py-1.5 flex items-center gap-2 sm:gap-3 max-w-[96vw] overflow-x-auto no-scrollbar"
      >
        <div className="flex items-center gap-1.5 pr-1 shrink-0">
          <CustomControlsIcon className="w-4 h-4 text-[#f3d98b]" />
          <span className="font-display text-sm sm:text-base font-bold tracking-wide text-white whitespace-nowrap">
            CUSTOMIZE CONTROLS
          </span>
        </div>

        {/* Walking / Driving Mode Switcher */}
        <div className="flex items-center p-0.5 rounded-xl bg-black/45 border border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setMode('walking')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
              mode === 'walking'
                ? 'bg-[#d4af37] text-[#090c12]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <WalkIcon className="w-3.5 h-3.5" /> Walking
          </button>
          <button
            type="button"
            onClick={() => setMode('driving')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
              mode === 'driving'
                ? 'bg-[#d4af37] text-[#090c12]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <VehicleIcon className="w-3.5 h-3.5" /> Driving
          </button>
        </div>

        {/* Touch Visibility Quick Switch */}
        <div className="hidden md:flex items-center gap-1 p-0.5 rounded-xl bg-black/40 border border-white/10 shrink-0">
          <Smartphone className="w-3.5 h-3.5 text-slate-400 ml-1.5" />
          {(['auto', 'on', 'off'] as const).map((tc) => (
            <button
              key={tc}
              type="button"
              onClick={() => onUpdateSettings({ ...settings, touchControls: tc })}
              className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold capitalize cursor-pointer ${
                settings.touchControls === tc
                  ? 'bg-white/18 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tc}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => commitHub({ ...cloneControlHub(hub), snapToGrid: !hub.snapToGrid })}
          title="Toggle Grid Snap"
          className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
            hub.snapToGrid
              ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
              : 'bg-white/5 border-white/10 text-slate-300'
          }`}
        >
          <Grid className="w-3.5 h-3.5" /> Snap
        </button>

        <button
          type="button"
          onClick={() => commitHub(resetControlHubMode(hub, mode))}
          className="px-2.5 py-1 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset {mode === 'walking' ? 'Walk' : 'Drive'}
        </button>

        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1 rounded-xl bg-[#d4af37] hover:bg-[#e5c150] text-[#090c12] text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Check className="w-3.5 h-3.5" /> {savedFlag ? 'Saved' : 'Done'}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Customize Controls"
          className="w-7 h-7 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </header>

      {/* CENTRAL INSPECTOR PANEL (Positioned clear of left joystick and right action buttons) */}
      <div className="pointer-events-auto fixed top-14 left-1/2 -translate-x-1/2 z-20 w-[300px] sm:w-[348px] max-w-[92vw]">
        {inspectorMinimized ? (
          <button
            type="button"
            onClick={() => setInspectorMinimized(false)}
            className="mx-auto px-3.5 py-1.5 rounded-xl aaa-glass-gold text-[11px] font-semibold text-[#f3d98b] flex items-center gap-2 cursor-pointer"
          >
            <span>Edit: {selectedMeta.label}</span>
            <span className="text-slate-400">Expand</span>
          </button>
        ) : (
          <div className="aaa-glass-gold rounded-2xl p-3 flex flex-col gap-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/40 text-[#f3d98b] flex items-center justify-center shrink-0 [&>svg]:w-4 [&>svg]:h-4">
                  {renderControlIcon(selectedId)}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">{selectedMeta.label}</div>
                  <div className="text-[10px] font-mono-tabular text-slate-400">
                    X {selectedItem.xPct}% · Y {selectedItem.yPct}%
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => updateSelectedItem({ visible: !selectedItem.visible })}
                  className={`px-2 py-1 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer ${
                    selectedItem.visible
                      ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200'
                      : 'bg-rose-500/18 border-rose-400/45 text-rose-200'
                  }`}
                >
                  {selectedItem.visible ? (
                    <>
                      <Eye className="w-3 h-3" /> Shown
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3 h-3" /> Hidden
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorMinimized(true)}
                  className="px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[10.5px] text-slate-300 cursor-pointer"
                >
                  Hide UI
                </button>
              </div>
            </div>

            {/* Size & Transparency Sliders */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Button Size</span>
                  <span className="font-mono-tabular text-[#e6c665]">
                    {Math.round(selectedItem.scale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.45}
                  step={0.05}
                  value={selectedItem.scale}
                  onChange={(e) =>
                    updateSelectedItem({ scale: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[#d4af37]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Opacity</span>
                  <span className="font-mono-tabular text-[#e6c665]">
                    {Math.round(selectedItem.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1.0}
                  step={0.05}
                  value={selectedItem.opacity}
                  onChange={(e) =>
                    updateSelectedItem({ opacity: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[#d4af37]"
                />
              </div>
            </div>

            {/* Quick Selector Strip (Lets player pick even hidden controls) */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-1 border-t border-white/10">
              {controlIds.map((id) => {
                const cfg = getItem(id);
                const active = selectedId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedId(id)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-medium whitespace-nowrap border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#d4af37]/25 border-[#d4af37] text-[#f3d98b]'
                        : !cfg.visible
                          ? 'bg-rose-950/35 border-rose-400/25 text-rose-300/75 line-through'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {CONTROL_META[id].shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[10.5px] text-slate-400 pt-0.5">
              <span>Drag any button on screen to move</span>
              <div className="flex items-center gap-2">
                {overlaps.size > 0 && (
                  <span className="text-rose-400 font-semibold">Controls overlap</span>
                )}
                <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hub.haptics}
                    onChange={(e) =>
                      commitHub({ ...cloneControlHub(hub), haptics: e.target.checked })
                    }
                    className="w-3.5 h-3.5 accent-[#d4af37]"
                  />
                  Haptics
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* LIVE INTERACTIVE DRAGGABLE CONTROLS PREVIEW (1:1 Viewport Coordinates) */}
      {controlIds.map((id) => {
        const cfg = getItem(id);
        const meta = CONTROL_META[id];
        const px = Math.round(meta.baseSizePx * cfg.scale);
        const pos = clampControlPosition(cfg.xPct, cfg.yPct, px, viewport.w, viewport.h);
        const isSelected = selectedId === id;
        const isOverlap = overlaps.has(id);
        const isJoy = id === 'joystick';

        return (
          <div
            key={`${mode}-${id}`}
            role="button"
            tabIndex={0}
            aria-label={`Move ${meta.label}`}
            onPointerDown={(e) => handleDragStart(id, e)}
            onPointerMove={(e) => handleDragMove(id, e)}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setSelectedId(id);
            }}
            style={{
              left: `${pos.xPct}%`,
              top: `${pos.yPct}%`,
              width: `${Math.max(44, px)}px`,
              height: `${Math.max(44, px)}px`,
              opacity: cfg.visible ? cfg.opacity : 0.25,
              transform: 'translate(-50%, -50%)',
            }}
            className={`fixed rounded-full touch-none flex flex-col items-center justify-center cursor-grab active:cursor-grabbing transition-shadow ${
              isJoy ? 'bg-[#090d14]/75' : 'bg-[#0a0e16]/82'
            } ${
              isOverlap
                ? 'border-2 border-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.45)]'
                : isSelected
                  ? 'border-2 border-[#f3d98b] shadow-[0_0_22px_rgba(212,175,55,0.45)] z-10'
                  : cfg.visible
                    ? 'border border-white/35'
                    : 'border border-dashed border-rose-400/60'
            }`}
          >
            {isJoy ? (
              <>
                <div className="absolute inset-3 rounded-full border border-white/12 pointer-events-none" />
                <div
                  style={{
                    width: `${Math.round(px * 0.42)}px`,
                    height: `${Math.round(px * 0.42)}px`,
                  }}
                  className="rounded-full bg-white/15 border border-white/40 flex items-center justify-center text-white [&>svg]:w-4 [&>svg]:h-4"
                >
                  {mode === 'driving' ? <VehicleIcon /> : <WalkIcon />}
                </div>
              </>
            ) : (
              <>
                <span
                  style={{
                    width: Math.max(16, Math.round(px * 0.36)),
                    height: Math.max(16, Math.round(px * 0.36)),
                  }}
                  className="text-white flex items-center justify-center [&>svg]:w-full [&>svg]:h-full pointer-events-none"
                >
                  {renderControlIcon(id)}
                </span>
                {px >= 46 && (
                  <span className="text-[9px] font-semibold tracking-wide leading-none text-white/90 mt-0.5 pointer-events-none">
                    {meta.shortLabel}
                  </span>
                )}
              </>
            )}

            {!cfg.visible && (
              <span className="absolute -bottom-3.5 text-[9px] font-bold text-rose-300 whitespace-nowrap pointer-events-none">
                Hidden
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};
