import React from 'react';

export interface GameIconProps {
  className?: string;
}

const baseSvgProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
};

/** Walking stride silhouette */
export const WalkIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <circle cx="13" cy="4.5" r="2" />
    <path d="M10.5 9.5L13 8.5L15 11.5L17.5 13" />
    <path d="M12.8 8.7L11.2 14.5L8.5 20.5" />
    <path d="M12.2 13.5L15.2 16.5L15.8 20.5" />
    <path d="M9.5 11L7.5 13.5" />
  </svg>
);

/** Dynamic sprinting figure */
export const RunIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <circle cx="15" cy="4.5" r="2" />
    <path d="M9 10L12.8 8.5L15.5 11L19 10.5" />
    <path d="M13 8.8L10.8 14L6.5 16.5" />
    <path d="M11.6 13.4L15.5 15.6L14.2 20.5" />
    <path d="M4 19.5H8" />
    <path d="M3 13H6.5" />
  </svg>
);

/** Upward vault / jump arc */
export const JumpIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M12 16V4.5" />
    <path d="M7.5 9L12 4.5L16.5 9" />
    <path d="M5.5 19.5C7.5 17.8 9.7 17 12 17C14.3 17 16.5 17.8 18.5 19.5" />
  </svg>
);

/** Interact / context action reticle */
export const InteractIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M12 11.5V4.5A1.5 1.5 0 0 1 15 4.5V11" />
    <path d="M15 9.5A1.5 1.5 0 0 1 18 9.5V13.5C18 17.4 15.3 20 11.8 20C8.8 20 7.2 18.2 5.6 15.2L4.6 13.3A1.4 1.4 0 0 1 6.9 11.7L9 13.8V6.5A1.5 1.5 0 0 1 12 6.5" />
  </svg>
);

/** Folded GPS / tactical city map */
export const MapIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M3.5 6.2L9 3.8L15 6.4L20.5 4V17.8L15 20.2L9 17.6L3.5 20V6.2Z" />
    <path d="M9 3.8V17.6" />
    <path d="M15 6.4V20.2" />
  </svg>
);

/** Vehicle silhouette (clean open-world chassis) */
export const VehicleIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M4.5 12L6.6 6.8C7 5.8 7.9 5.2 9 5.2H15C16.1 5.2 17 5.8 17.4 6.8L19.5 12" />
    <rect x="3" y="12" width="18" height="5.2" rx="1.8" />
    <circle cx="7" cy="17.5" r="1.7" />
    <circle cx="17" cy="17.5" r="1.7" />
    <path d="M8.5 14.5H15.5" />
  </svg>
);

/** Enter / Exit Vehicle door portal */
export const EnterExitVehicleIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M10.5 5H6.5C5.4 5 4.5 5.9 4.5 7V17C4.5 18.1 5.4 19 6.5 19H10.5" />
    <path d="M9.5 12H20" />
    <path d="M16.5 8.5L20 12L16.5 15.5" />
  </svg>
);

/** Camera perspective / framing lens */
export const CameraIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M4 8.5C4 7.4 4.9 6.5 6 6.5H8.4L9.8 4.5H14.2L15.6 6.5H18C19.1 6.5 20 7.4 20 8.5V17.5C20 18.6 19.1 19.5 18 19.5H6C4.9 19.5 4 18.6 4 17.5V8.5Z" />
    <circle cx="12" cy="13" r="3.2" />
  </svg>
);

/** Precision gear settings */
export const SettingsIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15A1.65 1.65 0 0 0 19.73 16.82L19.79 16.88A2 2 0 1 1 16.96 19.71L16.9 19.65A1.65 1.65 0 0 0 15.08 19.32A1.65 1.65 0 0 0 14.08 20.83V21A2 2 0 1 1 10.08 21V20.91A1.65 1.65 0 0 0 9 19.4A1.65 1.65 0 0 0 7.18 19.73L7.12 19.79A2 2 0 1 1 4.29 16.96L4.35 16.9A1.65 1.65 0 0 0 4.68 15.08A1.65 1.65 0 0 0 3.17 14.08H3A2 2 0 1 1 3 10.08H3.09A1.65 1.65 0 0 0 4.6 9A1.65 1.65 0 0 0 4.27 7.18L4.21 7.12A2 2 0 1 1 7.04 4.29L7.1 4.35A1.65 1.65 0 0 0 8.92 4.68H9A1.65 1.65 0 0 0 10 3.17V3A2 2 0 1 1 14 3V3.09A1.65 1.65 0 0 0 15 4.6A1.65 1.65 0 0 0 16.82 4.27L16.88 4.21A2 2 0 1 1 19.71 7.04L19.65 7.1A1.65 1.65 0 0 0 19.32 8.92V9A1.65 1.65 0 0 0 20.83 10H21A2 2 0 1 1 21 14H20.91A1.65 1.65 0 0 0 19.4 15Z" />
  </svg>
);

/** Custom Control Hub layout editor grid + sliders */
export const CustomControlsIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <circle cx="8.5" cy="13.5" r="2.2" />
    <circle cx="15.5" cy="10" r="1.4" />
    <circle cx="16.5" cy="14.8" r="1.6" />
    <path d="M8.5 8V9.2" />
    <path d="M12 8V16" strokeOpacity="0.45" />
  </svg>
);

/** Pause game twin bars */
export const PauseIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <rect x="6.5" y="5" width="3.5" height="14" rx="1" />
    <rect x="14" y="5" width="3.5" height="14" rx="1" />
  </svg>
);

/** Mission objective diamond target */
export const MissionIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M12 3.5L20.5 12L12 20.5L3.5 12L12 3.5Z" />
    <circle cx="12" cy="12" r="2.4" />
  </svg>
);

/** Accelerate / Drive throttle pedal */
export const DriveThrottleIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M12 18V6" />
    <path d="M7.5 10.5L12 6L16.5 10.5" />
    <path d="M6.5 18.5H17.5" />
  </svg>
);

/** Vehicle Brake caliper / stop pad */
export const BrakePadIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <circle cx="12" cy="12" r="6.5" />
    <path d="M17.5 6.5A9 9 0 0 1 17.5 17.5" />
    <path d="M6.5 6.5A9 9 0 0 0 6.5 17.5" />
    <rect x="10" y="10" width="4" height="4" rx="0.8" />
  </svg>
);

/** Reverse gear downward shift */
export const ReverseGearIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M12 6V18" />
    <path d="M7.5 13.5L12 18L16.5 13.5" />
    <path d="M6.5 5.5H17.5" />
  </svg>
);

/** Horn / Rickshaw Bell */
export const HornIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M4.5 10V14H8.5L14.5 18V6L8.5 10H4.5Z" />
    <path d="M17.5 9.2A4.2 4.2 0 0 1 17.5 14.8" />
    <path d="M19.8 7A7.2 7.2 0 0 1 19.8 17" />
  </svg>
);

/** Vehicle Headlights */
export const HeadlightsIcon: React.FC<GameIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M13 6.5C8.8 6.5 5.5 9 5.5 12C5.5 15 8.8 17.5 13 17.5V6.5Z" />
    <path d="M16 8.5H20" />
    <path d="M16 12H20.5" />
    <path d="M16 15.5H20" />
  </svg>
);

/** Expand minimap corner diagonal arrows */
export const ExpandIcon: React.FC<GameIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M14.5 4.5H19.5V9.5" />
    <path d="M9.5 19.5H4.5V14.5" />
    <path d="M19.5 4.5L13.8 10.2" />
    <path d="M4.5 19.5L10.2 13.8" />
  </svg>
);

/** Collapse minimap inward arrows */
export const CollapseIcon: React.FC<GameIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseSvgProps} className={className}>
    <path d="M14.5 9.5H19.5M14.5 9.5V4.5M14.5 9.5L19.5 4.5" />
    <path d="M9.5 14.5H4.5M9.5 14.5V19.5M9.5 14.5L4.5 19.5" />
  </svg>
);
