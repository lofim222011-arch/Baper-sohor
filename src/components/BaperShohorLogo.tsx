import React, { useState } from 'react';
import logoImg from '../assets/images/baper_shohor_logo_1797906170665.jpg';
import iconImg from '../assets/images/baper_shohor_icon_1797906167968.jpg';

interface BaperShohorBadgeProps {
  size?: number;
  className?: string;
}

export const BaperShohorBadge: React.FC<BaperShohorBadgeProps> = ({
  size = 40,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        aria-label="Baper Shohor Emblem"
        className={className}
      >
        <polygon
          points="12,3 28,3 37,12 37,28 28,37 12,37 3,28 3,12"
          fill="#10151e"
          stroke="#d4af37"
          strokeWidth="2.2"
        />
        <circle cx="20" cy="18" r="7" fill="#d4af37" fillOpacity="0.9" />
        <path
          d="M11 31 C15 24, 24 23, 27 18"
          stroke="#0b0e14"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M12 31 C16 24, 24 23, 27 18"
          stroke="#ea580c"
          strokeWidth="1.6"
          strokeDasharray="3 2.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-[#0b0e14] border border-[#d4af37]/45 shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={iconImg}
        alt="Baper Shohor Emblem"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover scale-[1.28]"
      />
    </div>
  );
};

interface BaperShohorLogoProps {
  className?: string;
  compact?: boolean;
}

export const BaperShohorLogo: React.FC<BaperShohorLogoProps> = ({
  className = '',
  compact = false,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className={`flex flex-col items-start select-none ${className}`}>
        <span
          className={`font-display font-extrabold tracking-[0.06em] leading-none bg-gradient-to-b from-[#f7df94] via-[#d4af37] to-[#ea580c] bg-clip-text text-transparent ${
            compact ? 'text-2xl' : 'text-4xl sm:text-5xl'
          }`}
        >
          BAPER SHOHOR
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden select-none rounded-xl ${
        compact ? 'w-[172px] h-[52px]' : 'w-[280px] sm:w-[340px] h-[112px] sm:h-[132px]'
      } ${className}`}
    >
      <img
        src={logoImg}
        alt="Baper Shohor"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover object-center mix-blend-lighten scale-[1.12]"
      />
    </div>
  );
};
