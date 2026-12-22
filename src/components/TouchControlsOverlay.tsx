import React, { useEffect, useRef, useState } from 'react';
import { clampControlPosition, CONTROL_META } from '../game/controlHubLayout';
import {
  AnyControlId,
  ControlHubConfig,
  ControlItemConfig,
  DrivingControlId,
  WalkingControlId,
} from '../game/types';
import { HabiganjWorldEngine } from '../game/worldEngine';
import {
  BrakePadIcon,
  CameraIcon,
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

interface TouchControlsOverlayProps {
  engineRef: React.MutableRefObject<HabiganjWorldEngine | null>;
  inVehicle: boolean;
  headlightsOn: boolean;
  interactPrompt: string | null;
  controlHub: ControlHubConfig;
  onOpenMap: () => void;
}

const ACCENT_RING: Record<string, string> = {
  gold: 'border-[#d4af37]/60 text-[#f3d98b] hover:border-[#f3d98b]',
  emerald: 'border-emerald-400/55 text-emerald-300 hover:border-emerald-300',
  rose: 'border-rose-400/55 text-rose-300 hover:border-rose-300',
  sky: 'border-sky-400/50 text-sky-300 hover:border-sky-300',
  amber: 'border-amber-400/55 text-amber-300 hover:border-amber-300',
  neutral: 'border-white/25 text-slate-200 hover:border-white/45',
};

export const TouchControlsOverlay: React.FC<TouchControlsOverlayProps> = ({
  engineRef,
  inVehicle,
  headlightsOn,
  interactPrompt,
  controlHub,
  onOpenMap,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [joyRunning, setJoyRunning] = useState(false);
  const [runLatched, setRunLatched] = useState(false);
  const [activePedal, setActivePedal] = useState<'none' | 'drive' | 'brake' | 'reverse'>('none');
  const [pressedId, setPressedId] = useState<string | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 844,
    h: typeof window !== 'undefined' ? window.innerHeight : 390,
  }));
  const joyPointerId = useRef<number | null>(null);
  const pedalPointerId = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const haptic = (ms = 10) => {
    if (controlHub.haptics && typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore on unsupported browsers
      }
    }
  };

  useEffect(() => {
    if (inVehicle && runLatched) {
      setRunLatched(false);
      engineRef.current?.setTouchRun(false);
    }
    if (!inVehicle) {
      setActivePedal('none');
      engineRef.current?.setTouchDrive(false);
      engineRef.current?.setTouchReverse(false);
      engineRef.current?.setTouchBrake(false);
    }
  }, [inVehicle, runLatched, engineRef]);

  useEffect(() => {
    const clearInputs = () => {
      joyPointerId.current = null;
      pedalPointerId.current = null;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      setJoyActive(false);
      setJoyRunning(false);
      setRunLatched(false);
      setKnob({ x: 0, y: 0 });
      setActivePedal('none');
      setPressedId(null);
      engineRef.current?.setTouchJoystick(0, 0);
      engineRef.current?.setTouchRun(false);
      engineRef.current?.setTouchDrive(false);
      engineRef.current?.setTouchReverse(false);
      engineRef.current?.setTouchBrake(false);
    };
    window.addEventListener('blur', clearInputs);
    return () => {
      window.removeEventListener('blur', clearInputs);
      clearInputs();
    };
  }, [engineRef]);

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.4;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    const normDist = Math.min(1, dist / maxR);
    setJoyRunning(normDist > 0.78);
    if (normDist < 0.1) {
      engineRef.current?.setTouchJoystick(0, 0);
    } else {
      const scaled = (normDist - 0.1) / 0.9;
      const nx = (dx / Math.max(0.001, dist)) * scaled;
      const ny = (dy / Math.max(0.001, dist)) * scaled;
      engineRef.current?.setTouchJoystick(nx, ny);
    }
  };

  const resetStick = () => {
    joyPointerId.current = null;
    setJoyActive(false);
    setJoyRunning(false);
    setKnob({ x: 0, y: 0 });
    engineRef.current?.setTouchJoystick(0, 0);
  };

  const nearVehicle = !inVehicle && Boolean(interactPrompt?.includes('Board'));
  const activeModeMap = inVehicle ? controlHub.driving : controlHub.walking;
  const joyCfg: ControlItemConfig = activeModeMap.joystick;
  const joySize = Math.round(CONTROL_META.joystick.baseSizePx * joyCfg.scale);
  const joyPos = clampControlPosition(joyCfg.xPct, joyCfg.yPct, joySize, viewport.w, viewport.h);

  const flashPress = (id: string) => {
    setPressedId(id);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setPressedId((prev) => (prev === id ? null : prev));
    }, 140);
  };

  const renderWalkingButton = (id: Exclude<WalkingControlId, 'joystick'>) => {
    const cfg = controlHub.walking[id];
    if (!cfg.visible) return null;
    const meta = CONTROL_META[id];
    const px = Math.round(meta.baseSizePx * cfg.scale);
    const pos = clampControlPosition(cfg.xPct, cfg.yPct, px, viewport.w, viewport.h);
    const isPressed = pressedId === id;
    const iconSize = Math.max(16, Math.round(px * 0.36));

    let label = meta.shortLabel;
    let activeStyle = '';
    let icon: React.ReactNode = null;
    let onAction: () => void = () => {};

    if (id === 'interact') {
      icon = nearVehicle ? (
        <EnterExitVehicleIcon className="shrink-0" />
      ) : (
        <InteractIcon className="shrink-0" />
      );
      label = nearVehicle ? 'Board' : 'Use';
      activeStyle = nearVehicle
        ? 'bg-amber-500/25 border-amber-300/80 text-amber-200 shadow-[0_0_18px_rgba(245,158,11,0.3)]'
        : 'bg-[#d4af37]/22 border-[#d4af37]/75 text-[#f5df96]';
      onAction = () => {
        haptic(14);
        flashPress(id);
        engineRef.current?.triggerTouchAction('interact');
      };
    } else if (id === 'jump') {
      icon = <JumpIcon className="shrink-0" />;
      onAction = () => {
        haptic(12);
        flashPress(id);
        engineRef.current?.triggerTouchAction('jump');
      };
    } else if (id === 'run') {
      icon = runLatched ? <RunIcon className="shrink-0" /> : <WalkIcon className="shrink-0" />;
      label = runLatched ? 'Sprint' : 'Walk';
      if (runLatched) {
        activeStyle = 'bg-emerald-500/30 border-emerald-300/85 text-white shadow-[0_0_16px_rgba(16,185,129,0.35)]';
      }
      onAction = () => {
        const next = !runLatched;
        setRunLatched(next);
        engineRef.current?.setTouchRun(next);
        haptic(10);
        flashPress(id);
      };
    } else if (id === 'vehicle') {
      icon = <VehicleIcon className="shrink-0" />;
      label = nearVehicle ? 'Board' : 'Ride';
      if (nearVehicle) {
        activeStyle = 'bg-amber-500/28 border-amber-300 text-amber-100';
      }
      onAction = () => {
        haptic(12);
        flashPress(id);
        engineRef.current?.boardOrLocateNearestVehicle();
      };
    } else if (id === 'camera') {
      icon = <CameraIcon className="shrink-0" />;
      onAction = () => {
        haptic(8);
        flashPress(id);
        engineRef.current?.triggerTouchAction('camera');
      };
    } else if (id === 'map') {
      icon = <MapIcon className="shrink-0" />;
      onAction = () => {
        haptic(10);
        flashPress(id);
        onOpenMap();
      };
    }

    return (
      <button
        key={id}
        type="button"
        aria-label={meta.label}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onAction();
        }}
        onClick={(e) => {
          e.stopPropagation();
        }}
        style={{
          left: `${pos.xPct}%`,
          top: `${pos.yPct}%`,
          width: `${Math.max(44, px)}px`,
          height: `${Math.max(44, px)}px`,
          opacity: cfg.opacity,
          transform: `translate(-50%, -50%) scale(${isPressed ? 0.91 : 1})`,
        }}
        className={`pointer-events-auto fixed rounded-full touch-none border flex flex-col items-center justify-center gap-0.5 transition-[transform,border-color,background-color] duration-150 cursor-pointer ${
          activeStyle || `bg-[#0a0e16]/78 ${ACCENT_RING[meta.accent]}`
        } shadow-[0_8px_22px_rgba(0,0,0,0.5)]`}
      >
        <span style={{ width: iconSize, height: iconSize }} className="flex items-center justify-center [&>svg]:w-full [&>svg]:h-full">
          {icon}
        </span>
        {px >= 46 && (
          <span className="text-[9px] font-semibold tracking-wide leading-none text-white/90">
            {label}
          </span>
        )}
      </button>
    );
  };

  const renderDrivingButton = (id: Exclude<DrivingControlId, 'joystick'>) => {
    const cfg = controlHub.driving[id];
    if (!cfg.visible) return null;
    const meta = CONTROL_META[id];
    const px = Math.round(meta.baseSizePx * cfg.scale);
    const pos = clampControlPosition(cfg.xPct, cfg.yPct, px, viewport.w, viewport.h);
    const iconSize = Math.max(16, Math.round(px * 0.36));

    const isHoldPedal = id === 'drive' || id === 'brake' || id === 'reverse';
    const pedalActive =
      (id === 'drive' && activePedal === 'drive') ||
      (id === 'brake' && activePedal === 'brake') ||
      (id === 'reverse' && activePedal === 'reverse');
    const isPressed = pedalActive || pressedId === id;

    let icon: React.ReactNode = null;
    let activeStyle = '';

    if (id === 'drive') {
      icon = <DriveThrottleIcon />;
      activeStyle = pedalActive
        ? 'bg-emerald-500/85 border-emerald-200 text-white shadow-[0_0_22px_rgba(16,185,129,0.48)]'
        : 'bg-emerald-950/80 border-emerald-400/65 text-emerald-200';
    } else if (id === 'brake') {
      icon = <BrakePadIcon />;
      activeStyle = pedalActive
        ? 'bg-rose-600/90 border-rose-200 text-white shadow-[0_0_20px_rgba(244,63,94,0.45)]'
        : 'bg-rose-950/80 border-rose-400/60 text-rose-200';
    } else if (id === 'reverse') {
      icon = <ReverseGearIcon />;
      activeStyle = pedalActive
        ? 'bg-amber-600/85 border-amber-200 text-white'
        : 'bg-[#0a0e16]/80 border-amber-400/55 text-amber-200';
    } else if (id === 'exit_vehicle') {
      icon = <EnterExitVehicleIcon />;
      activeStyle = 'bg-amber-500/24 border-amber-300/75 text-amber-200';
    } else if (id === 'horn') {
      icon = <HornIcon />;
    } else if (id === 'headlights') {
      icon = <HeadlightsIcon />;
      if (headlightsOn) {
        activeStyle = 'bg-[#d4af37]/30 border-[#f3d98b] text-[#f5df96] shadow-[0_0_16px_rgba(212,175,55,0.35)]';
      }
    } else if (id === 'camera') {
      icon = <CameraIcon />;
    } else if (id === 'map') {
      icon = <MapIcon />;
    }

    const handleTap = () => {
      haptic(11);
      flashPress(id);
      if (id === 'exit_vehicle') engineRef.current?.triggerTouchAction('interact');
      else if (id === 'horn') engineRef.current?.triggerTouchAction('horn');
      else if (id === 'headlights') engineRef.current?.triggerTouchAction('headlights');
      else if (id === 'camera') engineRef.current?.triggerTouchAction('camera');
      else if (id === 'map') onOpenMap();
    };

    const handleHoldStart = (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isHoldPedal) {
        handleTap();
        return;
      }
      pedalPointerId.current = e.pointerId;
      haptic(12);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
      if (id === 'drive') {
        setActivePedal('drive');
        engineRef.current?.setTouchDrive(true);
      } else if (id === 'brake') {
        setActivePedal('brake');
        engineRef.current?.setTouchBrake(true);
      } else if (id === 'reverse') {
        setActivePedal('reverse');
        engineRef.current?.setTouchReverse(true);
      }
    };

    const handleHoldEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!isHoldPedal) return;
      if (pedalPointerId.current !== null && e.pointerId !== pedalPointerId.current) return;
      pedalPointerId.current = null;
      setActivePedal('none');
      if (id === 'drive') engineRef.current?.setTouchDrive(false);
      if (id === 'brake') engineRef.current?.setTouchBrake(false);
      if (id === 'reverse') engineRef.current?.setTouchReverse(false);
    };

    return (
      <button
        key={id}
        type="button"
        aria-label={meta.label}
        onPointerDown={handleHoldStart}
        onPointerUp={handleHoldEnd}
        onPointerCancel={handleHoldEnd}
        onClick={(e) => {
          e.stopPropagation();
        }}
        style={{
          left: `${pos.xPct}%`,
          top: `${pos.yPct}%`,
          width: `${Math.max(44, px)}px`,
          height: `${Math.max(44, px)}px`,
          opacity: cfg.opacity,
          transform: `translate(-50%, -50%) scale(${isPressed ? 0.91 : 1})`,
        }}
        className={`pointer-events-auto fixed rounded-full touch-none border flex flex-col items-center justify-center gap-0.5 transition-[transform,border-color,background-color] duration-150 cursor-pointer ${
          activeStyle || `bg-[#0a0e16]/78 ${ACCENT_RING[meta.accent]}`
        } shadow-[0_8px_22px_rgba(0,0,0,0.5)]`}
      >
        <span style={{ width: iconSize, height: iconSize }} className="flex items-center justify-center [&>svg]:w-full [&>svg]:h-full">
          {icon}
        </span>
        {px >= 46 && (
          <span className="text-[9px] font-semibold tracking-wide leading-none text-white/90">
            {meta.shortLabel}
          </span>
        )}
      </button>
    );
  };

  const walkingIds: Exclude<WalkingControlId, 'joystick'>[] = [
    'interact',
    'jump',
    'run',
    'vehicle',
    'camera',
    'map',
  ];
  const drivingIds: Exclude<DrivingControlId, 'joystick'>[] = [
    'drive',
    'brake',
    'reverse',
    'exit_vehicle',
    'horn',
    'headlights',
    'camera',
    'map',
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* LEFT MOVEMENT / STEERING JOYSTICK */}
      {joyCfg.visible && (
        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            joyPointerId.current = e.pointerId;
            setJoyActive(true);
            haptic(8);
            e.currentTarget.setPointerCapture(e.pointerId);
            updateStick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (joyPointerId.current !== e.pointerId) return;
            updateStick(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (joyPointerId.current === e.pointerId) resetStick();
          }}
          onPointerCancel={resetStick}
          style={{
            left: `${joyPos.xPct}%`,
            top: `${joyPos.yPct}%`,
            width: `${joySize}px`,
            height: `${joySize}px`,
            opacity: joyCfg.opacity,
            transform: 'translate(-50%, -50%)',
          }}
          className={`pointer-events-auto fixed rounded-full flex items-center justify-center touch-none transition-colors duration-150 ${
            joyActive
              ? 'bg-[#090d14]/82 border-2 border-[#d4af37]/80 shadow-[0_0_24px_rgba(212,175,55,0.28)]'
              : 'bg-[#090d14]/62 border border-white/22'
          }`}
        >
          <div className="absolute inset-3 rounded-full border border-white/10 pointer-events-none" />
          <span className="absolute top-2 w-1 h-1.5 rounded-full bg-white/30 pointer-events-none" />
          <span className="absolute bottom-2 w-1 h-1.5 rounded-full bg-white/30 pointer-events-none" />
          <span className="absolute left-2 w-1.5 h-1 rounded-full bg-white/30 pointer-events-none" />
          <span className="absolute right-2 w-1.5 h-1 rounded-full bg-white/30 pointer-events-none" />

          <div
            style={{
              width: `${Math.round(joySize * 0.42)}px`,
              height: `${Math.round(joySize * 0.42)}px`,
              transform: `translate(${knob.x}px, ${knob.y}px)`,
            }}
            className={`rounded-full border flex items-center justify-center transition-colors duration-150 ${
              joyActive
                ? 'bg-[#d4af37]/30 border-[#f3d98b] text-[#f5df96]'
                : 'bg-white/14 border-white/35 text-white/85'
            }`}
          >
            {inVehicle ? (
              <VehicleIcon className="w-4 h-4" />
            ) : runLatched || joyRunning ? (
              <RunIcon className="w-4 h-4" />
            ) : (
              <WalkIcon className="w-4 h-4" />
            )}
          </div>
        </div>
      )}

      {/* RIGHT ACTION CLUSTER (Mode-Specific Custom Positions) */}
      {!inVehicle
        ? walkingIds.map((id: Exclude<AnyControlId, 'joystick'>) =>
            renderWalkingButton(id as Exclude<WalkingControlId, 'joystick'>)
          )
        : drivingIds.map((id) => renderDrivingButton(id))}
    </div>
  );
};
