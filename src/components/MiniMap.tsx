import React, { useEffect, useRef, useState } from 'react';
import { BRINDABAN_CAMPUS_BOUNDARY } from '../game/brindabanCampusData';
import {
  BUILDINGS,
  CANALS_DRAINS,
  KHOWAI_RIVER_HALF_WIDTH,
  KHOWAI_RIVER_POLYLINE,
  LANDMARKS,
  MUNICIPAL_BOUNDARY,
  OLD_KHOWAI_HALF_WIDTH,
  OLD_KHOWAI_PATHS,
  ROAD_SEGMENTS,
  WARDS,
  WATER_POLYGONS,
} from '../game/mapData';
import { HudSnapshot } from '../game/types';
import { CollapseIcon, ExpandIcon, MapIcon } from './GameIcons';

interface MiniMapProps {
  hud: HudSnapshot;
  onOpenMap: () => void;
}

interface Box2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function overlapsAny(box: Box2D, placed: Box2D[]): boolean {
  for (const b of placed) {
    if (box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1) {
      return true;
    }
  }
  return false;
}

type MinimapViewState = 'collapsed' | 'compact' | 'expanded';

export const MiniMap: React.FC<MiniMapProps> = ({ hud, onOpenMap }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewState, setViewState] = useState<MinimapViewState>('compact');
  const [zoom, setZoom] = useState(0.32);

  useEffect(() => {
    if (viewState === 'collapsed') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(cx, cy) - 1;
    const scale = viewState === 'expanded' ? zoom * 0.85 : zoom;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Subtle dark tactical radar surface
    ctx.fillStyle = '#080e18';
    ctx.fillRect(0, 0, w, h);

    // Subtle concentric range rings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (const frac of [0.35, 0.7]) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    const toMapX = (wx: number) => cx + (wx - hud.playerX) * scale;
    const toMapY = (wz: number) => cy + (wz - hud.playerZ) * scale;

    // 1. Ward Polygons & Municipal Boundary
    ctx.lineWidth = 1;
    for (const ward of WARDS) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.beginPath();
      ward.polygon.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toMapX(px), toMapY(pz));
        else ctx.lineTo(toMapX(px), toMapY(pz));
      });
      ctx.closePath();
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(52, 211, 153, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    MUNICIPAL_BOUNDARY.forEach(([px, pz], idx) => {
      if (idx === 0) ctx.moveTo(toMapX(px), toMapY(pz));
      else ctx.lineTo(toMapX(px), toMapY(pz));
    });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Brindaban Govt. College Campus compound highlight
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    BRINDABAN_CAMPUS_BOUNDARY.forEach(([px, pz], idx) => {
      if (idx === 0) ctx.moveTo(toMapX(px), toMapY(pz));
      else ctx.lineTo(toMapX(px), toMapY(pz));
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. River Khowai (Real OSM Polyline)
    ctx.strokeStyle = '#0e495f';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, KHOWAI_RIVER_HALF_WIDTH * 2 * scale);
    ctx.beginPath();
    KHOWAI_RIVER_POLYLINE.forEach(([kx, kz], idx) => {
      if (idx === 0) ctx.moveTo(toMapX(kx), toMapY(kz));
      else ctx.lineTo(toMapX(kx), toMapY(kz));
    });
    ctx.stroke();

    // Old Khowai Cutoff Oxbow Channels
    ctx.strokeStyle = '#164e54';
    ctx.lineWidth = Math.max(2.2, OLD_KHOWAI_HALF_WIDTH * 2 * scale);
    for (const op of OLD_KHOWAI_PATHS) {
      ctx.beginPath();
      op.points.forEach(([ox, oz], idx) => {
        if (idx === 0) ctx.moveTo(toMapX(ox), toMapY(oz));
        else ctx.lineTo(toMapX(ox), toMapY(oz));
      });
      ctx.stroke();
    }

    // Canals, Ummednagar Khal & Rampur Drains
    ctx.strokeStyle = 'rgba(20, 184, 166, 0.78)';
    for (const c of CANALS_DRAINS) {
      const canalWidth = c.kind === 'canal' ? 6.4 : c.kind === 'stream' ? 5.0 : 2.8;
      ctx.lineWidth = Math.max(1.2, canalWidth * scale);
      ctx.beginPath();
      c.points.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toMapX(px), toMapY(pz));
        else ctx.lineTo(toMapX(px), toMapY(pz));
      });
      ctx.stroke();
    }

    // Verified Beels, Oxbow Basins, Ponds & Railway Borrow Pits
    for (const wp of WATER_POLYGONS) {
      const mx = toMapX(wp.cx);
      const my = toMapY(wp.cz);
      if (mx < -120 || mx > w + 120 || my < -120 || my > h + 120) continue;
      ctx.fillStyle =
        wp.kind === 'beel' ? '#1d5c4c' : wp.kind === 'oxbow_basin' ? '#164e54' : '#0e4f5c';
      ctx.beginPath();
      wp.points.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toMapX(px), toMapY(pz));
        else ctx.lineTo(toMapX(px), toMapY(pz));
      });
      ctx.closePath();
      ctx.fill();
    }

    // 3. Nearby Roads
    ctx.lineCap = 'round';
    for (const r of ROAD_SEGMENTS) {
      const x1 = toMapX(r.x1);
      const y1 = toMapY(r.z1);
      const x2 = toMapX(r.x2);
      const y2 = toMapY(r.z2);
      if (
        Math.max(x1, x2) < -24 ||
        Math.min(x1, x2) > w + 24 ||
        Math.max(y1, y2) < -24 ||
        Math.min(y1, y2) > h + 24
      ) {
        continue;
      }
      ctx.strokeStyle = r.isBridge
        ? '#7dd3fc'
        : r.hierarchy === 'primary'
          ? '#64748b'
          : r.hierarchy === 'secondary'
            ? '#475569'
            : '#2b394d';
      ctx.lineWidth = Math.max(1.4, r.width * scale * 0.8);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // 4. Nearby Building Footprints
    for (const b of BUILDINGS) {
      const mx = toMapX(b.x);
      const my = toMapY(b.z);
      if (mx < -44 || mx > w + 44 || my < -44 || my > h + 44) continue;
      ctx.fillStyle =
        b.provenance === 'verified_landmark'
          ? 'rgba(226, 232, 240, 0.72)'
          : b.provenance === 'master_plan_corridor'
            ? 'rgba(56, 189, 248, 0.65)'
            : 'rgba(245, 158, 11, 0.45)';
      if (b.footprint && b.footprint.length >= 3) {
        ctx.beginPath();
        b.footprint.forEach(([fx, fz], idx) => {
          if (idx === 0) ctx.moveTo(toMapX(b.x + fx), toMapY(b.z + fz));
          else ctx.lineTo(toMapX(b.x + fx), toMapY(b.z + fz));
        });
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(
          mx - (b.width * scale) / 2,
          my - (b.depth * scale) / 2,
          Math.max(2, b.width * scale),
          Math.max(2, b.depth * scale)
        );
      }
    }

    // 5. Important Landmarks (kept inside circle safe margin)
    const placedBoxes: Box2D[] = [];
    for (const lm of LANDMARKS) {
      const lx = toMapX(lm.x);
      const ly = toMapY(lm.z);
      const dCenter = Math.hypot(lx - cx, ly - cy);
      if (dCenter > radius - 8) continue;

      ctx.fillStyle = lm.provenance === 'verified_gps' ? '#34d399' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.7, 0, Math.PI * 2);
      ctx.fill();

      if (viewState === 'expanded' || scale >= 0.28) {
        ctx.font = '600 8px "Plus Jakarta Sans", sans-serif';
        const shortLabel = lm.name
          .replace('Habiganj ', '')
          .replace(' (Collectorate)', '')
          .replace(' (District Police HQ)', '')
          .replace(' (Brindaban Campus)', '');
        const tw = ctx.measureText(shortLabel).width;
        const box: Box2D = { x1: lx - tw / 2 - 2, y1: ly - 13, x2: lx + tw / 2 + 2, y2: ly - 3 };
        if (
          Math.hypot(lx - cx, ly - 8 - cy) < radius - 14 &&
          !overlapsAny(box, placedBoxes)
        ) {
          placedBoxes.push(box);
          ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
          ctx.textAlign = 'center';
          ctx.fillText(shortLabel, lx, ly - 5);
        }
      }
    }

    // 6. Active Challenge / GPS / Mission Route + Edge Bearing Indicator
    const navTarget = hud.activeChallenge
      ? {
          x: hud.activeChallenge.targetX,
          z: hud.activeChallenge.targetZ,
          color: hud.activeChallenge.parkingAligned ? '#10b981' : '#ea580c',
        }
      : hud.waypoint
        ? { x: hud.waypoint.x, z: hud.waypoint.z, color: '#38bdf8' }
        : hud.activeMission
          ? { x: hud.activeMission.targetX, z: hud.activeMission.targetZ, color: '#f59e0b' }
          : null;

    if (navTarget) {
      const tx = toMapX(navTarget.x);
      const ty = toMapY(navTarget.z);
      ctx.strokeStyle = navTarget.color;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      const ang = Math.atan2(ty - cy, tx - cx);
      const dist = Math.hypot(tx - cx, ty - cy);
      const clamped = Math.min(dist, radius - 9);
      const px = cx + Math.cos(ang) * clamped;
      const py = cy + Math.sin(ang) * clamped;

      ctx.fillStyle = navTarget.color;
      ctx.strokeStyle = '#080e18';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 7. Player Direction Cone & Arrow
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-hud.playerYaw + Math.PI);

    // Subtle field-of-view cone
    const fovGrad = ctx.createRadialGradient(0, 0, 2, 0, -20, 28);
    fovGrad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    fovGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = fovGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 28, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(5.2, 5.5);
    ctx.lineTo(0, 2.8);
    ctx.lineTo(-5.2, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [hud.playerX, hud.playerZ, hud.playerYaw, hud.activeMission, hud.activeChallenge, hud.waypoint, zoom, viewState]);

  if (viewState === 'collapsed') {
    return (
      <div className="pointer-events-auto flex items-center gap-2 select-none">
        <button
          type="button"
          onClick={() => setViewState('compact')}
          aria-label="Expand Minimap"
          title="Expand Circular Minimap"
          className="w-11 h-11 rounded-full aaa-glass-gold flex items-center justify-center text-[#f3d98b] hover:border-[#d4af37]/70 active:scale-95 transition-transform cursor-pointer relative"
        >
          <MapIcon className="w-4 h-4" />
          <span className="sr-only">Expand Minimap</span>
        </button>
        <div className="hidden sm:flex flex-col leading-tight drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          <span className="text-[11px] font-semibold text-white">
            Ward {String(hud.wardNumber).padStart(2, '0')} · {hud.district}
          </span>
        </div>
      </div>
    );
  }

  const sizeClass =
    viewState === 'expanded'
      ? 'w-[164px] h-[164px] sm:w-[196px] sm:h-[196px]'
      : 'w-[116px] h-[116px] sm:w-[138px] sm:h-[138px]';

  return (
    <div className="pointer-events-auto flex flex-col items-start gap-1.5 select-none">
      {/* Circular Glass Radar Housing */}
      <div className={`relative rounded-full p-[3px] aaa-glass-gold ${sizeClass} transition-all duration-200`}>
        {/* Subtle cardinal degree ticks on circular rim */}
        <span className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 px-1 rounded bg-[#090c12] border border-[#d4af37]/50 text-[9px] font-bold text-rose-400 leading-tight z-10">
          N
        </span>
        <span className="pointer-events-none absolute right-0.5 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-white/30" />
        <span className="pointer-events-none absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white/30" />
        <span className="pointer-events-none absolute left-0.5 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-white/30" />

        <div className="w-full h-full rounded-full overflow-hidden border border-white/15 bg-[#080e18]">
          <canvas
            ref={canvasRef}
            width={196}
            height={196}
            onClick={onOpenMap}
            title="Open Full City Map (M)"
            className="w-full h-full block cursor-pointer"
          />
        </div>

        {/* Circular Bezel Utility Buttons: Expand/Collapse & Full Map */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setViewState((prev) => (prev === 'compact' ? 'expanded' : 'compact'));
          }}
          aria-label={viewState === 'expanded' ? 'Shrink Minimap' : 'Expand Minimap'}
          title={viewState === 'expanded' ? 'Compact Radar' : 'Expand Radar'}
          className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full aaa-glass hover:border-[#d4af37]/60 flex items-center justify-center text-slate-200 hover:text-[#f3d98b] active:scale-90 transition-transform cursor-pointer z-10"
        >
          {viewState === 'expanded' ? (
            <CollapseIcon className="w-3.5 h-3.5" />
          ) : (
            <ExpandIcon className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setViewState('collapsed');
          }}
          aria-label="Collapse Minimap"
          title="Hide Radar"
          className="absolute -bottom-1 -left-1 w-7 h-7 rounded-full aaa-glass hover:border-white/30 flex items-center justify-center text-[11px] font-bold text-slate-300 hover:text-white active:scale-90 transition-transform cursor-pointer z-10"
        >
          −
        </button>

        {viewState === 'expanded' && (
          <div className="absolute -right-2 top-3 flex flex-col gap-1 z-10">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoom((z) => Math.min(0.6, Number((z + 0.08).toFixed(2))));
              }}
              aria-label="Zoom In Minimap"
              className="w-6 h-6 rounded-full aaa-glass text-xs font-bold text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
            >
              +
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoom((z) => Math.max(0.16, Number((z - 0.08).toFixed(2))));
              }}
              aria-label="Zoom Out Minimap"
              className="w-6 h-6 rounded-full aaa-glass text-xs font-bold text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
            >
              −
            </button>
          </div>
        )}
      </div>

      {/* Clean Unboxed Location Caption */}
      <div className="pl-1 max-w-[175px] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
        <div className="text-[10.5px] font-semibold text-white truncate">
          Ward {String(hud.wardNumber).padStart(2, '0')} · {hud.district}
        </div>
      </div>
    </div>
  );
};
