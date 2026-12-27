import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CloudRain } from 'lucide-react';
import { VehicleKind, WeatherType } from '../game/types';
import { HeadlightsIcon } from './GameIcons';

interface SpeedometerDialProps {
  speedKmh: number;
  maxSpeedKmh: number;
  vehicleKind: VehicleKind | null;
  vehicleLabel: string;
  reversing: boolean;
  braking: boolean;
  headlightsOn: boolean;
  weather: WeatherType;
  compact?: boolean;
  onToggleHeadlights?: () => void;
  onHorn?: () => void;
}

const CX = 90;
const CY = 90;
const TRACK_R = 70;
const START_DEG = -125;
const END_DEG = 125;
const SWEEP_DEG = END_DEG - START_DEG; // 250 deg
const REDLINE_RATIO = 0.78;
const OVERSPEED_RATIO = 0.84;
const VIBRATE_RATIO = 0.86;
const ARC_LENGTH = (SWEEP_DEG / 360) * 2 * Math.PI * TRACK_R;

interface DialScaleConfig {
  max: number;
  majorStep: number;
  minorDiv: number;
}

function getDialScale(vehicleKind: VehicleKind | null, maxSpeedKmh: number): DialScaleConfig {
  switch (vehicleKind) {
    case 'bicycle':
      return { max: 40, majorStep: 10, minorDiv: 2 };
    case 'rickshaw':
      return { max: 50, majorStep: 10, minorDiv: 2 };
    case 'cng':
      return { max: 80, majorStep: 20, minorDiv: 4 };
    case 'bus':
      return { max: 90, majorStep: 15, minorDiv: 3 };
    case 'motorcycle':
      return { max: 120, majorStep: 20, minorDiv: 4 };
    case 'car':
      return { max: 120, majorStep: 20, minorDiv: 4 };
    default: {
      const max = Math.max(40, Math.ceil(maxSpeedKmh / 20) * 20);
      return { max, majorStep: 20, minorDiv: 4 };
    }
  }
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function speedColorForRatio(ratio: number): string {
  if (ratio >= 0.8) return '#ef4444';
  if (ratio >= 0.58) return '#f59e0b';
  return '#e6c665';
}

function needleCoreColorForRatio(ratio: number): string {
  if (ratio >= 0.84) return '#fecaca';
  if (ratio >= 0.58) return '#fde68a';
  return '#fef3c7';
}

export const SpeedometerDial: React.FC<SpeedometerDialProps> = ({
  speedKmh,
  maxSpeedKmh,
  vehicleKind,
  vehicleLabel,
  reversing,
  braking,
  headlightsOn,
  weather,
  compact = false,
  onToggleHeadlights,
  onHorn,
}) => {
  const uid = useId().replace(/:/g, '');
  const [hazardsOn, setHazardsOn] = useState(false);

  const scale = useMemo(
    () => getDialScale(vehicleKind, maxSpeedKmh),
    [vehicleKind, maxSpeedKmh]
  );

  // Refs driven directly by the rAF spring-damper physics loop (zero React re-renders/frame)
  const needleGroupRef = useRef<SVGGElement | null>(null);
  const needleGlowRef = useRef<SVGPathElement | null>(null);
  const needleBladeRef = useRef<SVGPathElement | null>(null);
  const progressArcRef = useRef<SVGPathElement | null>(null);
  const progressGlowRef = useRef<SVGPathElement | null>(null);
  const speedRatioLiveRef = useRef<number>(0);

  const angleDegRef = useRef<number>(START_DEG);
  const velocityDegRef = useRef<number>(0);
  const targetAngleDegRef = useRef<number>(START_DEG);
  const rawRatioRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const reducedMotionRef = useRef<boolean>(false);

  const safeMax = Math.max(1, maxSpeedKmh);
  const speedRatio = Math.min(1.05, Math.max(0, speedKmh / safeMax));
  const isOverspeed = speedRatio >= OVERSPEED_RATIO;
  const isWetCaution = weather === 'rain' && speedKmh >= 30;
  const gearLabel = reversing ? 'R' : speedKmh > 0 ? 'D' : 'P';

  const trackPath = useMemo(
    () => describeArc(CX, CY, TRACK_R, START_DEG, END_DEG),
    []
  );
  const redlinePath = useMemo(
    () => describeArc(CX, CY, TRACK_R, START_DEG + SWEEP_DEG * REDLINE_RATIO, END_DEG),
    []
  );
  const redlineOuterPath = useMemo(
    () => describeArc(CX, CY, TRACK_R + 4.5, START_DEG + SWEEP_DEG * REDLINE_RATIO, END_DEG),
    []
  );

  const ticks = useMemo(() => {
    const majorCount = Math.round(scale.max / scale.majorStep);
    const totalMinor = majorCount * scale.minorDiv;
    const list: Array<{
      key: string;
      isMajor: boolean;
      isRedline: boolean;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      label?: string;
      lx?: number;
      ly?: number;
    }> = [];

    for (let i = 0; i <= totalMinor; i++) {
      const frac = i / totalMinor;
      const deg = START_DEG + frac * SWEEP_DEG;
      const isMajor = i % scale.minorDiv === 0;
      const isRedline = frac >= REDLINE_RATIO - 0.001;
      const outer = polarToCartesian(CX, CY, TRACK_R - 3, deg);
      const inner = polarToCartesian(CX, CY, TRACK_R - (isMajor ? 11.5 : 7.5), deg);
      const entry: (typeof list)[number] = {
        key: `${i}`,
        isMajor,
        isRedline,
        x1: outer.x,
        y1: outer.y,
        x2: inner.x,
        y2: inner.y,
      };
      if (isMajor) {
        const val = Math.round(frac * scale.max);
        const majorIdx = i / scale.minorDiv;
        const showLabel = !compact || majorIdx === 0 || majorIdx === majorCount || majorIdx === Math.floor(majorCount / 2);
        if (showLabel) {
          const labelPos = polarToCartesian(CX, CY, TRACK_R - (compact ? 22 : 21.5), deg);
          entry.label = String(val);
          entry.lx = labelPos.x;
          entry.ly = labelPos.y;
        }
      }
      list.push(entry);
    }
    return list;
  }, [scale, compact]);

  // Helper that paints current spring angle directly onto SVG DOM nodes
  const applyVisuals = (angleDeg: number, ratio: number) => {
    const clampedAngle = Math.max(START_DEG - 4, Math.min(END_DEG + 4, angleDeg));
    const displayRatio = Math.max(0, Math.min(1, (clampedAngle - START_DEG) / SWEEP_DEG));
    const dashOffset = ARC_LENGTH * (1 - displayRatio);
    const arcColor = speedColorForRatio(ratio);
    const coreColor = needleCoreColorForRatio(ratio);

    if (needleGroupRef.current) {
      needleGroupRef.current.setAttribute('transform', `rotate(${clampedAngle.toFixed(2)} ${CX} ${CY})`);
    }
    if (needleGlowRef.current) {
      needleGlowRef.current.setAttribute('stroke', arcColor);
      needleGlowRef.current.setAttribute('stroke-opacity', (0.34 + displayRatio * 0.42).toFixed(2));
    }
    if (needleBladeRef.current) {
      needleBladeRef.current.setAttribute('fill', coreColor);
    }
    if (progressArcRef.current) {
      progressArcRef.current.setAttribute('stroke-dashoffset', dashOffset.toFixed(2));
      progressArcRef.current.setAttribute('stroke', arcColor);
    }
    if (progressGlowRef.current) {
      progressGlowRef.current.setAttribute('stroke-dashoffset', dashOffset.toFixed(2));
      progressGlowRef.current.setAttribute('stroke', arcColor);
      progressGlowRef.current.setAttribute('stroke-opacity', (0.18 + displayRatio * 0.34).toFixed(2));
    }
    speedRatioLiveRef.current = displayRatio;
  };

  // Start or update the spring-damper animation loop whenever target speed changes
  useEffect(() => {
    const mq =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    reducedMotionRef.current = mq?.matches ?? false;

    const handleMqChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq?.addEventListener?.('change', handleMqChange);
    return () => mq?.removeEventListener?.('change', handleMqChange);
  }, []);

  useEffect(() => {
    const dialRatio = Math.max(0, Math.min(1, speedKmh / scale.max));
    const targetAngle = START_DEG + dialRatio * SWEEP_DEG;
    targetAngleDegRef.current = targetAngle;
    rawRatioRef.current = Math.max(0, Math.min(1.05, speedKmh / safeMax));

    if (reducedMotionRef.current) {
      angleDegRef.current = targetAngle;
      velocityDegRef.current = 0;
      applyVisuals(targetAngle, rawRatioRef.current);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      return;
    }

    const step = (now: number) => {
      if (lastFrameTimeRef.current === 0) {
        lastFrameTimeRef.current = now;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTimeRef.current) / 1000));
      lastFrameTimeRef.current = now;

      // 2nd-order damped spring-damper oscillator (ζ ≈ 0.635 for authentic inertia overshoot)
      const stiffness = 118;
      const damping = 13.8;
      const displacement = targetAngleDegRef.current - angleDegRef.current;
      const accel = stiffness * displacement - damping * velocityDegRef.current;
      velocityDegRef.current += accel * dt;
      angleDegRef.current += velocityDegRef.current * dt;

      // Subtle high-RPM needle micro-vibration near vehicle redline
      const ratio = rawRatioRef.current;
      let visualAngle = angleDegRef.current;
      const shouldVibrate = ratio >= VIBRATE_RATIO && !reducedMotionRef.current;
      if (shouldVibrate) {
        const t = now * 0.001;
        const vibIntensity = Math.min(1, (ratio - VIBRATE_RATIO) / 0.14);
        visualAngle += (Math.sin(t * 58) * 0.9 + Math.cos(t * 91) * 0.55) * (0.45 + vibIntensity * 0.75);
      }

      applyVisuals(visualAngle, ratio);

      const settled =
        Math.abs(displacement) < 0.06 &&
        Math.abs(velocityDegRef.current) < 0.08 &&
        !shouldVibrate;

      if (settled) {
        angleDegRef.current = targetAngleDegRef.current;
        velocityDegRef.current = 0;
        applyVisuals(angleDegRef.current, ratio);
        rafIdRef.current = null;
        lastFrameTimeRef.current = 0;
      } else {
        rafIdRef.current = requestAnimationFrame(step);
      }
    };

    if (rafIdRef.current === null) {
      lastFrameTimeRef.current = 0;
      rafIdRef.current = requestAnimationFrame(step);
    }
  }, [speedKmh, scale.max, safeMax]);

  // Cleanup rAF on unmount
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  const leftTurnActive = hazardsOn || reversing;
  const rightTurnActive = hazardsOn || reversing;

  const dialSizeClass = compact ? 'w-[96px] h-[96px]' : 'w-[144px] h-[144px]';

  const dialSvg = (
    <div className={`relative ${dialSizeClass} shrink-0 select-none`}>
      {/* Pulsing crimson bezel aura during overspeed/redline */}
      {isOverspeed && (
        <div
          aria-hidden="true"
          className="absolute -inset-1 rounded-full pointer-events-none animate-redline-pulse"
          style={{
            boxShadow: '0 0 18px rgba(239, 68, 68, 0.55), inset 0 0 14px rgba(239, 68, 68, 0.35)',
          }}
        />
      )}

      {/* Subtle amber bezel glow when hazard flashers are engaged */}
      {hazardsOn && !isOverspeed && (
        <div
          aria-hidden="true"
          className="absolute -inset-1 rounded-full pointer-events-none animate-hazard-blink"
          style={{
            boxShadow: '0 0 16px rgba(245, 158, 11, 0.48)',
          }}
        />
      )}

      <svg
        viewBox="0 0 180 180"
        className="w-full h-full overflow-visible"
        role="img"
        aria-label={`Speedometer ${speedKmh} kilometers per hour, gear ${gearLabel}`}
      >
        <defs>
          <radialGradient id={`${uid}-face`} cx="50%" cy="42%" r="62%">
            <stop offset="0%" stopColor="#1b2230" stopOpacity="0.96" />
            <stop offset="68%" stopColor="#0e131c" stopOpacity="0.97" />
            <stop offset="100%" stopColor="#070a0f" stopOpacity="0.99" />
          </radialGradient>
          <linearGradient id={`${uid}-bezel`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e6c665" stopOpacity="0.65" />
            <stop offset="38%" stopColor="#475569" stopOpacity="0.55" />
            <stop offset="72%" stopColor="#1e293b" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#d4af37" stopOpacity="0.52" />
          </linearGradient>
          <radialGradient id={`${uid}-cap`} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#f3d98b" />
            <stop offset="45%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#0f172a" />
          </radialGradient>
        </defs>

        {/* Outer metallic brushed bezel + dark glass face */}
        <circle cx={CX} cy={CY} r={85} fill={`url(#${uid}-bezel)`} />
        <circle cx={CX} cy={CY} r={81.5} fill={`url(#${uid}-face)`} />
        <circle
          cx={CX}
          cy={CY}
          r={78}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="1"
        />

        {/* Subtle recessed inner ring */}
        <circle
          cx={CX}
          cy={CY}
          r={58}
          fill="none"
          stroke="rgba(212,175,55,0.10)"
          strokeWidth="0.9"
          strokeDasharray="2 3"
        />

        {/* Base gauge arc track */}
        <path
          d={trackPath}
          fill="none"
          stroke="rgba(148,163,184,0.18)"
          strokeWidth={compact ? 6.5 : 5.5}
          strokeLinecap="round"
        />

        {/* Redline danger zone marker */}
        <path
          d={redlinePath}
          fill="none"
          stroke="rgba(239,68,68,0.42)"
          strokeWidth={compact ? 6.5 : 5.5}
          strokeLinecap="round"
        />
        <path
          d={redlineOuterPath}
          fill="none"
          stroke="rgba(239,68,68,0.7)"
          strokeWidth={1.6}
          strokeLinecap="round"
        />

        {/* Live glowing sweep progress arc (glow halo stroke + sharp core stroke) */}
        <path
          ref={progressGlowRef}
          d={trackPath}
          fill="none"
          stroke="#e6c665"
          strokeWidth={compact ? 11.5 : 10}
          strokeLinecap="round"
          strokeOpacity={0.2}
          strokeDasharray={ARC_LENGTH}
          strokeDashoffset={ARC_LENGTH}
        />
        <path
          ref={progressArcRef}
          d={trackPath}
          fill="none"
          stroke="#e6c665"
          strokeWidth={compact ? 4.8 : 4.2}
          strokeLinecap="round"
          strokeDasharray={ARC_LENGTH}
          strokeDashoffset={ARC_LENGTH}
        />

        {/* Tick marks & tabular scale numerals */}
        {ticks.map((t) => (
          <g key={t.key}>
            <line
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={
                t.isRedline
                  ? t.isMajor
                    ? '#f87171'
                    : 'rgba(248,113,113,0.65)'
                  : t.isMajor
                  ? 'rgba(241,245,249,0.86)'
                  : 'rgba(148,163,184,0.42)'
              }
              strokeWidth={t.isMajor ? 2 : 1.1}
              strokeLinecap="round"
            />
            {t.label !== undefined && t.lx !== undefined && t.ly !== undefined && (
              <text
                x={t.lx}
                y={t.ly}
                textAnchor="middle"
                dominantBaseline="central"
                fill={t.isRedline ? '#fca5a5' : 'rgba(226,232,240,0.82)'}
                fontSize={compact ? 12 : 10.5}
                fontWeight={600}
                style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
              >
                {t.label}
              </text>
            )}
          </g>
        ))}

        {/* Left & Right Amber Turn/Hazard Arrow LEDs */}
        <g
          className={hazardsOn ? 'animate-hazard-blink' : undefined}
          style={{
            transformOrigin: '60px 48px',
            opacity: leftTurnActive ? (hazardsOn ? 1 : 0.72) : 0.16,
            filter: leftTurnActive
              ? 'drop-shadow(0 0 4px rgba(245, 158, 11, 0.9))'
              : 'none',
          }}
        >
          <path
            d="M65 44 L58 44 L58 40.5 L50.5 47.5 L58 54.5 L58 51 L65 51 Z"
            fill={leftTurnActive ? '#fbbf24' : '#475569'}
          />
        </g>
        <g
          className={hazardsOn ? 'animate-hazard-blink' : undefined}
          style={{
            transformOrigin: '120px 48px',
            opacity: rightTurnActive ? (hazardsOn ? 1 : 0.72) : 0.16,
            filter: rightTurnActive
              ? 'drop-shadow(0 0 4px rgba(245, 158, 11, 0.9))'
              : 'none',
          }}
        >
          <path
            d="M115 44 L122 44 L122 40.5 L129.5 47.5 L122 54.5 L122 51 L115 51 Z"
            fill={rightTurnActive ? '#fbbf24' : '#475569'}
          />
        </g>

        {/* Bottom center gear letter + digital speed readout */}
        <text
          x={CX}
          y={compact ? 124 : 119}
          textAnchor="middle"
          dominantBaseline="central"
          fill={isOverspeed ? '#fecaca' : '#f8fafc'}
          fontSize={compact ? 33 : 29}
          fontWeight={700}
          style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
        >
          {speedKmh}
        </text>
        <text
          x={CX}
          y={compact ? 146 : 138}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#94a3b8"
          fontSize={compact ? 11.5 : 9.5}
          fontWeight={600}
          letterSpacing="0.06em"
        >
          KM/H
        </text>
        <text
          x={CX}
          y={compact ? 64 : 62}
          textAnchor="middle"
          dominantBaseline="central"
          fill={reversing ? '#fbbf24' : speedKmh > 0 ? '#e6c665' : '#64748b'}
          fontSize={compact ? 13 : 11}
          fontWeight={700}
          style={{
            fontFamily: "'JetBrains Mono', ui-monospace, monospace",
            filter: reversing
              ? 'drop-shadow(0 0 5px rgba(251, 191, 36, 0.75))'
              : 'none',
          }}
        >
          {gearLabel}
        </text>

        {/* Animated Needle Group (rotated directly around CX, CY by spring-damper physics) */}
        <g
          ref={needleGroupRef}
          transform={`rotate(${START_DEG} ${CX} ${CY})`}
        >
          {/* Soft glow layer under blade */}
          <path
            ref={needleGlowRef}
            d={`M ${CX - 3} ${CY + 16} L ${CX} ${CY - 59} L ${CX + 3} ${CY + 16} Z`}
            fill="none"
            stroke="#e6c665"
            strokeWidth="4.2"
            strokeOpacity="0.34"
            strokeLinejoin="round"
          />
          {/* Tapered luminous needle blade + counterweight */}
          <path
            ref={needleBladeRef}
            d={`M ${CX - 2.6} ${CY + 15} L ${CX - 0.85} ${CY - 57} L ${CX + 0.85} ${CY - 57} L ${CX + 2.6} ${CY + 15} Z`}
            fill="#fef3c7"
          />
          {/* Dark counterweight tail accent */}
          <rect
            x={CX - 3.2}
            y={CY + 8}
            width={6.4}
            height={10}
            rx={2}
            fill="#0f172a"
            stroke="rgba(212,175,55,0.4)"
            strokeWidth="0.8"
          />
        </g>

        {/* Metallic brushed center cap hub */}
        <circle cx={CX} cy={CY} r={8.5} fill={`url(#${uid}-cap)`} stroke="rgba(15,23,42,0.9)" strokeWidth="1.2" />
        <circle cx={CX} cy={CY} r={3.2} fill="#0b0e14" />
      </svg>
    </div>
  );

  const brakeLamp = (
    <span
      title="Brake"
      aria-label={braking ? 'Brakes engaged' : 'Brakes released'}
      className="flex items-center justify-center transition-opacity duration-150"
      style={{
        color: braking ? '#ef4444' : '#475569',
        opacity: braking ? 1 : 0.42,
        filter: braking ? 'drop-shadow(0 0 6px rgba(239, 68, 68, 0.95))' : 'none',
      }}
    >
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.1">
        <circle cx="12" cy="12" r="6.5" />
        <path d="M5.2 6.4a9.5 9.5 0 0 0 0 11.2M18.8 6.4a9.5 9.5 0 0 1 0 11.2" strokeLinecap="round" />
        <path d="M12 8.7v3.6" strokeLinecap="round" />
        <circle cx="12" cy="15.3" r="0.85" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );

  const hazardButton = (
    <button
      type="button"
      onClick={() => setHazardsOn((prev) => !prev)}
      aria-label={hazardsOn ? 'Turn off hazard flashers' : 'Turn on hazard flashers'}
      aria-pressed={hazardsOn}
      title="Hazard Flashers"
      className={`pointer-events-auto cursor-pointer flex items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 ${
        compact ? 'w-7 h-7' : 'w-8 h-8'
      } ${
        hazardsOn
          ? 'text-amber-300 bg-red-500/20 border border-amber-400/60'
          : 'text-slate-400 hover:text-amber-300 bg-white/5 border border-white/10 hover:border-amber-400/35'
      }`}
      style={
        hazardsOn
          ? { filter: 'drop-shadow(0 0 6px rgba(245, 158, 11, 0.85))' }
          : undefined
      }
    >
      <AlertTriangle className={`w-3.5 h-3.5 ${hazardsOn ? 'animate-hazard-blink' : ''}`} />
    </button>
  );

  const lightsButton = (
    <button
      type="button"
      onClick={onToggleHeadlights}
      aria-label={headlightsOn ? 'Turn off headlights' : 'Turn on headlights'}
      aria-pressed={headlightsOn}
      title="Headlights [L]"
      className={`pointer-events-auto cursor-pointer flex items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3d98b]/80 ${
        compact ? 'w-7 h-7' : 'w-8 h-8'
      } ${
        headlightsOn
          ? 'text-[#f3d98b] bg-[#d4af37]/20 border border-[#e6c665]/60'
          : 'text-slate-400 hover:text-[#f3d98b] bg-white/5 border border-white/10 hover:border-[#e6c665]/35'
      }`}
      style={
        headlightsOn
          ? { filter: 'drop-shadow(0 0 6px rgba(243, 217, 139, 0.85))' }
          : undefined
      }
    >
      <HeadlightsIcon className="w-3.5 h-3.5" />
    </button>
  );

  const wetLamp = isWetCaution ? (
    <span
      title="Wet Road Caution"
      aria-label="Wet road caution"
      className="flex items-center justify-center text-sky-300 animate-redline-pulse"
      style={{ filter: 'drop-shadow(0 0 5px rgba(56, 189, 248, 0.85))' }}
    >
      <CloudRain className="w-3.5 h-3.5" />
    </span>
  ) : null;

  if (compact) {
    return (
      <div className="aaa-glass-gold rounded-2xl px-2.5 py-2 flex items-center gap-2.5">
        {dialSvg}
        <div className="flex flex-col items-center gap-1.5 pr-0.5">
          {hazardButton}
          {lightsButton}
          <div className="flex items-center gap-1.5 pt-0.5">
            {brakeLamp}
            {wetLamp}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="aaa-glass-gold rounded-2xl p-3 flex items-center gap-3.5">
      {dialSvg}
      <div className="flex flex-col justify-between gap-2.5 min-w-[116px] pr-1">
        <div>
          <div className="text-[11px] font-semibold text-[#e6c665] leading-tight truncate max-w-[128px]">
            {vehicleLabel}
          </div>
          <div className="flex items-center gap-1.5 mt-1 text-[10px] font-mono-tabular">
            <span
              className={
                isOverspeed
                  ? 'text-red-400 font-semibold animate-redline-pulse'
                  : reversing
                  ? 'text-amber-300 font-semibold'
                  : braking
                  ? 'text-red-300 font-semibold'
                  : 'text-slate-400'
              }
            >
              {isOverspeed
                ? 'REDLINE'
                : reversing
                ? 'REVERSE'
                : braking
                ? 'BRAKING'
                : `MAX ${maxSpeedKmh}`}
            </span>
          </div>
        </div>

        {/* Indicator lamps row */}
        <div className="flex items-center gap-2">
          {hazardButton}
          {lightsButton}
          <div className="flex items-center gap-1.5 pl-1 border-l border-white/10">
            {brakeLamp}
            {wetLamp}
          </div>
        </div>

        {/* Quiet key legend */}
        <div className="flex items-center gap-2 text-[10px] text-slate-400 border-t border-white/10 pt-1.5">
          <span>Lights [L]</span>
          <span className="text-slate-600">·</span>
          {onHorn ? (
            <button
              type="button"
              onClick={onHorn}
              className="pointer-events-auto cursor-pointer hover:text-slate-200 transition-colors focus-visible:outline-none focus-visible:text-[#f3d98b]"
            >
              Horn [H]
            </button>
          ) : (
            <span>Horn [H]</span>
          )}
        </div>
      </div>
    </div>
  );
};
