import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  Globe,
  GraduationCap,
  Layers,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BRINDABAN_CAMPUS_AREA_ACRES,
  BRINDABAN_CAMPUS_BOUNDARY,
  BRINDABAN_CAMPUS_INVENTORY,
  BRINDABAN_INTERNAL_ROADS,
  BRINDABAN_MAIN_GATE,
  BRINDABAN_WALKWAYS,
} from '../game/brindabanCampusData';
import {
  BOTTOLA_CHOTTOR,
  COLLEGE_ROAD_INVENTORY,
  VerificationConfidence,
} from '../game/collegeRoadData';
import { computeCoverageAudit } from '../game/coverageAudit';
import { getDataProvenanceSummary } from '../game/dataProvenance';
import { ParsedGisImport, parseGisFile } from '../game/gisImporter';
import {
  BUILDINGS,
  CANALS_DRAINS,
  KHOWAI_RIVER_HALF_WIDTH,
  KHOWAI_RIVER_POLYLINE,
  LANDMARKS,
  MASTER_PLAN_ENVELOPE,
  MUNICIPAL_AREA_KM2,
  MUNICIPAL_BOUNDARY,
  OLD_KHOWAI_HALF_WIDTH,
  OLD_KHOWAI_PATHS,
  ROAD_SEGMENTS,
  WARDS,
  WATER_POLYGONS,
  WORLD_HALF_EXTENT,
} from '../game/mapData';
import { HudSnapshot, LandmarkPOI } from '../game/types';
import { GoogleMapsCollegePanel } from './GoogleMapsCollegePanel';

interface FullMapModalProps {
  hud: HudSnapshot;
  importedGis?: ParsedGisImport | null;
  onImportGis?: (parsed: ParsedGisImport | null) => void;
  onClose: () => void;
  onSetWaypoint: (x: number, z: number, label: string) => void;
  onClearWaypoint: () => void;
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

export const FullMapModal: React.FC<FullMapModalProps> = ({
  hud,
  importedGis = null,
  onImportGis,
  onClose,
  onSetWaypoint,
  onClearWaypoint,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedLandmark, setSelectedLandmark] = useState<LandmarkPOI | null>(LANDMARKS[0]);
  const [mapMode, setMapMode] = useState<'gis' | 'google'>('gis');
  const [showWards, setShowWards] = useState(true);
  const [showMasterPlan, setShowMasterPlan] = useState(true);
  const [showRoadNames, setShowRoadNames] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'landmarks' | 'campus' | 'college_qc' | 'provenance'>('landmarks');
  const [qcFilter, setQcFilter] = useState<'all' | VerificationConfidence>('all');
  const [zoom, setZoom] = useState(1.0);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const provenance = useMemo(() => getDataProvenanceSummary(), []);
  const audit = useMemo(() => computeCoverageAudit(importedGis), [importedGis]);
  const filteredCollegeInventory = useMemo(() => {
    if (qcFilter === 'all') return COLLEGE_ROAD_INVENTORY;
    return COLLEGE_ROAD_INVENTORY.filter((r) => r.confidence === qcFilter);
  }, [qcFilter]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportBusy(true);
    setImportError(null);
    try {
      const parsed = await parseGisFile(file);
      onImportGis?.(parsed);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse GIS file.');
    } finally {
      setImportBusy(false);
    }
  };

  useEffect(() => {
    if (mapMode !== 'gis') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const baseScale = w / (WORLD_HALF_EXTENT * 2);
    const scale = baseScale * zoom;

    const centerX = zoom > 1.05 ? hud.playerX : 0;
    const centerZ = zoom > 1.05 ? hud.playerZ : 0;
    const toX = (wx: number) => w / 2 + (wx - centerX) * scale;
    const toY = (wz: number) => h / 2 + (wz - centerZ) * scale;

    ctx.fillStyle = '#080e17';
    ctx.fillRect(0, 0, w, h);

    // 1. 9 Irregular Municipal Wards Layer
    if (showWards) {
      for (const ward of WARDS) {
        ctx.fillStyle = ward.color;
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ward.polygon.forEach(([px, pz], idx) => {
          if (idx === 0) ctx.moveTo(toX(px), toY(pz));
          else ctx.lineTo(toX(px), toY(pz));
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.40)';
        ctx.font = '700 10.5px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`WARD ${String(ward.id).padStart(2, '0')}`, toX(ward.labelPos[0]), toY(ward.labelPos[1]));
      }
    }

    // 2. BBS Municipal Boundary (7.18 km²) + LGED 2017–2037 Master Plan Growth Envelope
    if (showMasterPlan) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      MASTER_PLAN_ENVELOPE.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toX(px), toY(pz));
        else ctx.lineTo(toX(px), toY(pz));
      });
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    MUNICIPAL_BOUNDARY.forEach(([px, pz], idx) => {
      if (idx === 0) ctx.moveTo(toX(px), toY(pz));
      else ctx.lineTo(toX(px), toY(pz));
    });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // 3. Real OSM River Khowai, Old Khowai Channels, 55 Ponds, Canals & Town Hall Dighi
    ctx.strokeStyle = '#0e4a5e';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, KHOWAI_RIVER_HALF_WIDTH * 2 * scale);
    ctx.beginPath();
    KHOWAI_RIVER_POLYLINE.forEach(([kx, kz], idx) => {
      if (idx === 0) ctx.moveTo(toX(kx), toY(kz));
      else ctx.lineTo(toX(kx), toY(kz));
    });
    ctx.stroke();

    // Old Khowai Cutoff Oxbow Channels
    ctx.strokeStyle = '#164e54';
    ctx.lineWidth = Math.max(2.6, OLD_KHOWAI_HALF_WIDTH * 2 * scale);
    for (const op of OLD_KHOWAI_PATHS) {
      ctx.beginPath();
      op.points.forEach(([ox, oz], idx) => {
        if (idx === 0) ctx.moveTo(toX(ox), toY(oz));
        else ctx.lineTo(toX(ox), toY(oz));
      });
      ctx.stroke();
    }

    // Canals, Ummednagar Khal & Rampur Drains
    ctx.strokeStyle = 'rgba(20, 184, 166, 0.8)';
    for (const c of CANALS_DRAINS) {
      const canalWidth = c.kind === 'canal' ? 6.4 : c.kind === 'stream' ? 5.0 : 2.8;
      ctx.lineWidth = Math.max(1.2, canalWidth * scale);
      ctx.beginPath();
      c.points.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toX(px), toY(pz));
        else ctx.lineTo(toX(px), toY(pz));
      });
      ctx.stroke();
    }

    // Verified Beels, Oxbow Basins, Ponds & Railway Borrow Pits
    for (const wp of WATER_POLYGONS) {
      ctx.fillStyle =
        wp.kind === 'beel' ? '#1d5c4c' : wp.kind === 'oxbow_basin' ? '#164e54' : '#0e4f5c';
      ctx.beginPath();
      wp.points.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toX(px), toY(pz));
        else ctx.lineTo(toX(px), toY(pz));
      });
      ctx.closePath();
      ctx.fill();
      if (wp.kind === 'beel') {
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '600 9.5px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KHOWAI RIVER', toX(-260), toY(-1535));
    ctx.fillStyle = '#5eead4';
    ctx.fillText('OLD KHOWAI (CUTOFF)', toX(310), toY(220));
    ctx.fillText('UMMEDNAGAR KHAL', toX(-85), toY(-2110));
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText('GOSHAIPUR BEEL', toX(645), toY(-980));

    // 4. Complete Real OSM Road Network (Colored by Hierarchy & Bridges)
    ctx.lineCap = 'round';
    for (const r of ROAD_SEGMENTS) {
      ctx.strokeStyle = r.isBridge
        ? '#7dd3fc'
        : r.hierarchy === 'primary'
          ? '#94a3b8'
          : r.hierarchy === 'secondary'
            ? '#64748b'
            : r.hierarchy === 'collector'
              ? '#475569'
              : '#2b394d';
      ctx.lineWidth = Math.max(
        r.hierarchy === 'primary' ? 2.4 : r.hierarchy === 'secondary' ? 1.8 : 1.0,
        r.width * scale
      );
      ctx.beginPath();
      ctx.moveTo(toX(r.x1), toY(r.z1));
      ctx.lineTo(toX(r.x2), toY(r.z2));
      ctx.stroke();
    }

    // 4b. Brindaban Govt. College ~6.27-acre Campus Compound, Internal Roads, Walkways & Main Gate
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = Math.max(1.5, 1.8 * Math.min(1.6, zoom));
    ctx.beginPath();
    BRINDABAN_CAMPUS_BOUNDARY.forEach(([cx, cz], idx) => {
      if (idx === 0) ctx.moveTo(toX(cx), toY(cz));
      else ctx.lineTo(toX(cx), toY(cz));
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.lineCap = 'round';
    for (const r of BRINDABAN_INTERNAL_ROADS) {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = Math.max(1.5, r.width * scale);
      ctx.beginPath();
      ctx.moveTo(toX(r.x1), toY(r.z1));
      ctx.lineTo(toX(r.x2), toY(r.z2));
      ctx.stroke();
    }
    for (const wk of BRINDABAN_WALKWAYS) {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.lineWidth = Math.max(1, wk.width * scale);
      ctx.beginPath();
      ctx.moveTo(toX(wk.x1), toY(wk.z1));
      ctx.lineTo(toX(wk.x2), toY(wk.z2));
      ctx.stroke();
    }

    // Main Gate Portal Highlight
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(toX(BRINDABAN_MAIN_GATE.x), toY(BRINDABAN_MAIN_GATE.z), 3.6, 0, Math.PI * 2);
    ctx.fill();

    // 5. Building Footprints color-coded by Provenance (exact polygons when available)
    for (const b of BUILDINGS) {
      ctx.fillStyle =
        b.provenance === 'verified_landmark'
          ? '#e2e8f0'
          : b.provenance === 'master_plan_corridor'
            ? '#38bdf8'
            : 'rgba(245, 158, 11, 0.6)';
      if (b.footprint && b.footprint.length >= 3) {
        ctx.beginPath();
        b.footprint.forEach(([fx, fz], idx) => {
          if (idx === 0) ctx.moveTo(toX(b.x + fx), toY(b.z + fz));
          else ctx.lineTo(toX(b.x + fx), toY(b.z + fz));
        });
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(
          toX(b.x - b.width / 2),
          toY(b.z - b.depth / 2),
          Math.max(2.5, b.width * scale),
          Math.max(2.5, b.depth * scale)
        );
      }
    }

    // 5b. Live User-Imported GeoJSON / OSM JSON Overlay
    if (importedGis) {
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.0;
      for (const ir of importedGis.roads) {
        ctx.beginPath();
        ir.points.forEach(([px, pz], idx) => {
          if (idx === 0) ctx.moveTo(toX(px), toY(pz));
          else ctx.lineTo(toX(px), toY(pz));
        });
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(192, 132, 252, 0.5)';
      for (const ib of importedGis.buildings) {
        if (ib.footprint && ib.footprint.length >= 3) {
          ctx.beginPath();
          ib.footprint.forEach(([fx, fz], idx) => {
            if (idx === 0) ctx.moveTo(toX(ib.x + fx), toY(ib.z + fz));
            else ctx.lineTo(toX(ib.x + fx), toY(ib.z + fz));
          });
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.fillStyle = '#e879f9';
      for (const ip of importedGis.pois) {
        ctx.beginPath();
        ctx.arc(toX(ip.x), toY(ip.z), 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Collision-Aware Landmark Markers & Labels (Priority placed first)
    const placedBoxes: Box2D[] = [];
    for (const lm of LANDMARKS) {
      const lx = toX(lm.x);
      const ly = toY(lm.z);
      const isSelected = selectedLandmark?.id === lm.id;
      ctx.fillStyle = isSelected
        ? '#34d399'
        : lm.provenance === 'verified_gps'
          ? '#f8fafc'
          : '#fbbf24';
      ctx.beginPath();
      ctx.arc(lx, ly, isSelected ? 5.5 : 3.8, 0, Math.PI * 2);
      ctx.fill();

      if (isSelected || zoom >= 1.1) {
        ctx.font = '600 9.5px Inter, sans-serif';
        const shortName = lm.name
          .replace('Habiganj ', '')
          .replace(' (Collectorate)', '')
          .replace(' (District Police HQ)', '');
        const tw = ctx.measureText(shortName).width;
        const box: Box2D = {
          x1: lx - tw / 2 - 3,
          y1: ly - 17,
          x2: lx + tw / 2 + 3,
          y2: ly - 5,
        };
        if (isSelected || (!overlapsAny(box, placedBoxes) && lx > 30 && lx < w - 30)) {
          placedBoxes.push(box);
          ctx.fillStyle = isSelected ? '#6ee7b7' : '#a7f3d0';
          ctx.textAlign = 'center';
          ctx.fillText(shortName, lx, ly - 8);
        }
      }
    }

    // 7. Collision-Aware Street Names (Filtered by hierarchy & zoom tier)
    if (showRoadNames) {
      ctx.font = '500 8.5px Inter, sans-serif';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.textAlign = 'center';
      const labeled = new Set<string>();
      for (const r of ROAD_SEGMENTS) {
        if (zoom < 1.3 && r.hierarchy !== 'primary') continue;
        if (zoom < 1.8 && (r.hierarchy === 'collector' || r.hierarchy === 'access')) continue;
        if (labeled.has(r.name)) continue;

        const mx = toX((r.x1 + r.x2) / 2);
        const my = toY((r.z1 + r.z2) / 2);
        if (mx < 36 || mx > w - 36 || my < 22 || my > h - 22) continue;

        const shortRoad = r.name.replace(' Road', ' Rd').replace(' Avenue', ' Ave');
        const tw = ctx.measureText(shortRoad).width;
        const box: Box2D = {
          x1: mx - tw / 2 - 3,
          y1: my - 13,
          x2: mx + tw / 2 + 3,
          y2: my - 2,
        };
        if (!overlapsAny(box, placedBoxes)) {
          labeled.add(r.name);
          placedBoxes.push(box);
          ctx.fillText(shortRoad, mx, my - 4);
        }
      }
    }

    // 8. Active Mission Target
    if (hud.activeMission) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(toX(hud.activeMission.targetX), toY(hud.activeMission.targetZ), 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 9. Custom GPS Pin & Route Line
    if (hud.waypoint) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(toX(hud.playerX), toY(hud.playerZ));
      ctx.lineTo(toX(hud.waypoint.x), toY(hud.waypoint.z));
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(toX(hud.waypoint.x), toY(hud.waypoint.z), 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 10. Player Directional Marker
    ctx.save();
    ctx.translate(toX(hud.playerX), toY(hud.playerZ));
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [hud, selectedLandmark, showWards, showMasterPlan, showRoadNames, zoom, mapMode, importedGis]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = canvas.width;
    const h = canvas.height;
    const baseScale = w / (WORLD_HALF_EXTENT * 2);
    const scale = baseScale * zoom;
    const centerX = zoom > 1.05 ? hud.playerX : 0;
    const centerZ = zoom > 1.05 ? hud.playerZ : 0;

    const px = ((e.clientX - rect.left) / rect.width) * w;
    const py = ((e.clientY - rect.top) / rect.height) * h;

    const wx = Math.round(centerX + (px - w / 2) / scale);
    const wz = Math.round(centerZ + (py - h / 2) / scale);

    const near = LANDMARKS.find((lm) => Math.hypot(lm.x - wx, lm.z - wz) < 75);
    if (near) {
      setSelectedLandmark(near);
      onSetWaypoint(near.x, near.z, near.name);
    } else {
      onSetWaypoint(wx, wz, `GPS Pin (${wx}m, ${wz}m)`);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 sm:p-4">
      <div className="aaa-glass rounded-2xl w-full h-full max-w-6xl max-h-[94vh] overflow-hidden flex flex-col md:flex-row">
        {/* Left/Main Map Canvas */}
        <div className="flex-1 p-3 sm:p-4 flex flex-col gap-2.5 min-h-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight">
                Habiganj Pourashava — 1:1 GIS City Map ({MUNICIPAL_AREA_KM2} km²)
              </h2>
              <p className="text-[11px] text-slate-400">
                EPSG:4326 Projection · Click map to place GPS destination · Ward {String(hud.wardNumber).padStart(2, '0')}: {hud.district}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center p-0.5 rounded-lg bg-white/5 border border-white/10">
                <button
                  type="button"
                  onClick={() => setMapMode('gis')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    mapMode === 'gis'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  1:1 GIS Map
                </button>
                <button
                  type="button"
                  onClick={() => setMapMode('google')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    mapMode === 'google'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" /> Google Maps GPS
                </button>
              </div>
              {mapMode === 'gis' && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowWards((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 border cursor-pointer ${
                      showWards
                        ? 'bg-emerald-600/25 border-emerald-400/40 text-emerald-200'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" /> 9 Wards
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMasterPlan((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      showMasterPlan
                        ? 'bg-amber-600/25 border-amber-400/40 text-amber-200'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    Master Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRoadNames((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      showRoadNames
                        ? 'bg-sky-600/25 border-sky-400/40 text-sky-200'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    Streets
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="relative flex-1 min-h-[380px] rounded-xl overflow-hidden border border-white/10 bg-[#080e17] flex items-center justify-center">
            {mapMode === 'gis' ? (
              <>
                <canvas
                  ref={canvasRef}
                  width={720}
                  height={720}
                  onClick={handleCanvasClick}
                  className="max-w-full max-h-full aspect-square cursor-crosshair"
                />
                <div className="absolute top-2.5 left-2.5 px-2 py-1 rounded bg-black/75 border border-white/15 text-[11px] font-bold text-rose-400">
                  N ↑
                </div>
                <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.25).toFixed(2))))}
                    className="p-1.5 rounded-lg bg-black/80 hover:bg-white/15 border border-white/15 text-slate-200 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-2 py-1 rounded bg-black/80 border border-white/15 text-[11px] font-mono-tabular text-slate-200">
                    {zoom.toFixed(2)}x
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(3.0, Number((z + 0.25).toFixed(2))))}
                    className="p-1.5 rounded-lg bg-black/80 hover:bg-white/15 border border-white/15 text-slate-200 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <GoogleMapsCollegePanel
                hud={hud}
                selectedLandmark={selectedLandmark}
                onSelectLandmark={(lm) => setSelectedLandmark(lm)}
                onSetWaypoint={onSetWaypoint}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3.5 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 border-t-2 border-dashed border-emerald-400 inline-block" /> Municipal Boundary
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" /> Player / GPS
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-slate-200 inline-block" /> Verified Landmark
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-sky-400 inline-block" /> Master Plan Corridor
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-amber-500/70 inline-block" /> Approximate Local
            </span>
          </div>
        </div>

        {/* Right Sidebar: Landmarks, College Road QC Inventory & GIS Provenance Report */}
        <div className="w-full md:w-96 border-t md:border-t-0 md:border-l border-white/10 p-3 sm:p-4 flex flex-col justify-between gap-3 bg-black/30 min-h-0">
          <div className="flex gap-1 p-1 rounded-lg bg-white/5 border border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setSidebarTab('landmarks')}
              className={`flex-1 py-1.5 px-1 rounded-md text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                sidebarTab === 'landmarks'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              <MapPin className="w-3 h-3 shrink-0" /> POIs ({LANDMARKS.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('campus')}
              className={`flex-1 py-1.5 px-1 rounded-md text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                sidebarTab === 'campus'
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              <GraduationCap className="w-3 h-3 shrink-0" /> Campus ({BRINDABAN_CAMPUS_INVENTORY.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('college_qc')}
              className={`flex-1 py-1.5 px-1 rounded-md text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                sidebarTab === 'college_qc'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              <Building2 className="w-3 h-3 shrink-0" /> Rd ({COLLEGE_ROAD_INVENTORY.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('provenance')}
              className={`flex-1 py-1.5 px-1 rounded-md text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                sidebarTab === 'provenance'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              <Database className="w-3 h-3 shrink-0" /> GIS
            </button>
          </div>

          {sidebarTab === 'landmarks' ? (
            <div className="flex flex-col gap-2 overflow-y-auto flex-1 pr-1">
              {LANDMARKS.map((lm) => (
                <button
                  key={lm.id}
                  type="button"
                  onClick={() => {
                    setSelectedLandmark(lm);
                    onSetWaypoint(lm.x, lm.z, lm.name);
                  }}
                  className={`p-2.5 rounded-lg text-left transition-colors border cursor-pointer ${
                    selectedLandmark?.id === lm.id
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-white'
                      : 'bg-white/5 border-white/5 hover:bg-white/10 text-slate-300'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5 truncate">
                      <MapPin
                        className={`w-3.5 h-3.5 shrink-0 ${
                          lm.provenance === 'verified_gps' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      />
                      <span className="truncate">{lm.name}</span>
                    </span>
                    <span className="text-[10px] font-mono-tabular text-slate-400 shrink-0">
                      W{String(lm.ward).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono-tabular mt-0.5">
                    {lm.lat.toFixed(4)}°N, {lm.lon.toFixed(4)}°E · {lm.district}
                  </div>
                </button>
              ))}
            </div>
          ) : sidebarTab === 'campus' ? (
            <div className="flex flex-col gap-2.5 overflow-hidden flex-1">
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 text-[11px] space-y-1.5 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-teal-300 uppercase tracking-wider text-[10px]">
                    Brindaban Govt. College ({BRINDABAN_CAMPUS_AREA_ACRES} Acres)
                  </span>
                  <span className="text-[10px] font-mono-tabular text-emerald-300">
                    {provenance.campusStats.total} Buildings
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 text-center text-[10px]">
                  <div className="p-1 rounded bg-emerald-500/15 text-emerald-200">
                    <div className="font-bold">{provenance.campusStats.geoVerified + provenance.campusStats.photoVerified}</div>
                    <div>Full Ref</div>
                  </div>
                  <div className="p-1 rounded bg-sky-500/15 text-sky-200">
                    <div className="font-bold">{provenance.campusStats.partiallyReconstructed}</div>
                    <div>Partial OSM</div>
                  </div>
                  <div className="p-1 rounded bg-amber-500/15 text-amber-200">
                    <div className="font-bold">{provenance.campusStats.approximateMissingRef}</div>
                    <div>Approx Ref</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSetWaypoint(
                      BRINDABAN_MAIN_GATE.x,
                      BRINDABAN_MAIN_GATE.z,
                      BRINDABAN_MAIN_GATE.name
                    )
                  }
                  className="w-full py-1 px-2 rounded bg-teal-600/25 hover:bg-teal-600/40 border border-teal-400/35 text-teal-200 text-[10.5px] font-semibold cursor-pointer text-left"
                >
                  College Main Gate Portal ({BRINDABAN_MAIN_GATE.openingWidth}m Clear) → Pin
                </button>
              </div>

              <div className="flex flex-col gap-2 overflow-y-auto flex-1 pr-1">
                {BRINDABAN_CAMPUS_INVENTORY.map((rec) => {
                  const badgeLabel =
                    rec.verificationClass === 'geographically_verified'
                      ? 'Geo Verified'
                      : rec.verificationClass === 'photographically_verified'
                        ? 'Photo Verified'
                        : rec.verificationClass === 'partially_reconstructed'
                          ? 'Partial Recon'
                          : 'Approx Ref';
                  const badgeStyle =
                    rec.verificationClass === 'geographically_verified' ||
                    rec.verificationClass === 'photographically_verified'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                      : rec.verificationClass === 'partially_reconstructed'
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-400/35';
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => onSetWaypoint(rec.entrancePos.x, rec.entrancePos.z, rec.name)}
                      className="p-2.5 rounded-lg text-left bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-white leading-snug">{rec.name}</div>
                          <div className="text-[10px] text-slate-400">{rec.bengaliName}</div>
                        </div>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${badgeStyle}`}>
                          {badgeLabel}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono-tabular text-teal-200/90">
                        {rec.buildingDef.width}×{rec.buildingDef.depth}m · {rec.referenceSheet.floors}F · Faces {rec.facingDirection} · Entrance ({rec.entrancePos.x}, {rec.entrancePos.z})
                      </div>
                      <div className="text-[10px] text-slate-300 leading-snug">
                        <span className="text-slate-400">Elevation:</span> {rec.referenceSheet.frontElevation}
                      </div>
                      <div className="text-[10px] text-slate-400 leading-snug">
                        {rec.referenceSheet.exteriorColors} · {rec.referenceSheet.distinctiveDetails}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : sidebarTab === 'college_qc' ? (
            <div className="flex flex-col gap-2.5 overflow-hidden flex-1">
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 text-[11px] space-y-1.5 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-300 uppercase tracking-wider text-[10px]">
                    College Rd Verification QC
                  </span>
                  <span className="text-[10px] font-mono-tabular text-emerald-300">
                    {provenance.collegeRoadStats.completed}/{provenance.collegeRoadStats.total} Built
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 text-center text-[10px]">
                  <div className="p-1 rounded bg-emerald-500/15 text-emerald-200">
                    <div className="font-bold">{provenance.collegeRoadStats.verified}</div>
                    <div>OSM Verified</div>
                  </div>
                  <div className="p-1 rounded bg-sky-500/15 text-sky-200">
                    <div className="font-bold">{provenance.collegeRoadStats.partialReference}</div>
                    <div>Partial Ref</div>
                  </div>
                  <div className="p-1 rounded bg-amber-500/15 text-amber-200">
                    <div className="font-bold">{provenance.collegeRoadStats.approximateLocal}</div>
                    <div>Approx Local</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSetWaypoint(BOTTOLA_CHOTTOR.x, BOTTOLA_CHOTTOR.z, BOTTOLA_CHOTTOR.name)}
                  className="w-full py-1 px-2 rounded bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/35 text-emerald-200 text-[10.5px] font-semibold cursor-pointer text-left"
                >
                  Bot-tola Chottor Plaza ({BOTTOLA_CHOTTOR.lat.toFixed(5)}°N, {BOTTOLA_CHOTTOR.lon.toFixed(5)}°E) → Pin
                </button>
                <div className="flex gap-1 pt-0.5">
                  {(['all', 'verified', 'partial_reference', 'approximate_local'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setQcFilter(f)}
                      className={`flex-1 py-1 rounded text-[10px] font-semibold cursor-pointer ${
                        qcFilter === f
                          ? 'bg-white/20 text-white'
                          : 'bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      {f === 'all' ? 'All' : f === 'verified' ? 'Verified' : f === 'partial_reference' ? 'Partial' : 'Approx'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2 overflow-y-auto flex-1 pr-1">
                {filteredCollegeInventory.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => onSetWaypoint(rec.x, rec.z, rec.name)}
                    className="p-2.5 rounded-lg text-left bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-white leading-snug">{rec.name}</div>
                        <div className="text-[10px] text-slate-400">{rec.bengaliName}</div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase shrink-0 ${
                          rec.confidence === 'verified'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                            : rec.confidence === 'partial_reference'
                              ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                        }`}
                      >
                        {rec.confidence === 'verified'
                          ? 'Verified'
                          : rec.confidence === 'partial_reference'
                            ? 'Partial Ref'
                            : 'Approx'}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono-tabular text-slate-300">
                      {rec.width}×{rec.depth}m · {rec.floors}F · Faces {rec.facingDirection} · Entrance ({rec.entrancePos.x}, {rec.entrancePos.z})
                    </div>
                    <div className="text-[10px] text-slate-400 leading-snug">{rec.approximationNote}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 overflow-y-auto flex-1 pr-1 text-xs text-slate-300">
              {/* Live GeoJSON / OSM JSON Importer */}
              <div className="p-2.5 rounded-lg bg-purple-500/10 border border-purple-400/30 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wider text-purple-300 font-bold">
                    Live GIS Layer Importer
                  </span>
                  <span className="text-[9.5px] font-mono-tabular text-slate-400">
                    GeoJSON · OSM JSON
                  </span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".geojson,.json,.osm.json,.gpkg"
                  onChange={handleFileSelected}
                  className="hidden"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={importBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 py-1.5 px-2.5 rounded bg-purple-600/30 hover:bg-purple-600/45 border border-purple-400/40 text-purple-100 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {importBusy ? 'Parsing GIS...' : 'Import GeoJSON / OSM'}
                  </button>
                  {importedGis && (
                    <button
                      type="button"
                      onClick={() => {
                        setImportError(null);
                        onImportGis?.(null);
                      }}
                      title="Clear imported GIS overlay"
                      className="p-1.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 leading-snug">
                  Auto-detects EPSG:4326 (WGS84) &amp; EPSG:32646 (UTM 46N) and streams roads, buildings &amp; waterways live into 3D.
                </p>
                {audit.importedLayerNote && (
                  <div className="p-1.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-[10.5px] text-emerald-200">
                    {audit.importedLayerNote}
                  </div>
                )}
                {importError && (
                  <div className="p-1.5 rounded bg-rose-500/15 border border-rose-400/30 text-[10.5px] text-rose-200">
                    {importError}
                  </div>
                )}
              </div>

              {/* 1. Topological Verification Matrix */}
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold">
                    Topology Verification
                  </span>
                  <span className={`text-[10px] font-bold flex items-center gap-1 ${audit.topologyChecks.allPassed ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {audit.topologyChecks.allPassed ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                    {audit.topologyChecks.allPassed ? 'ALL PASSED' : 'WARNINGS'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[10.5px] font-mono-tabular">
                  <div>On-Road Bldgs: <span className="text-emerald-300">{audit.topologyChecks.buildingOnRoadCount}</span></div>
                  <div>In-Water Bldgs: <span className="text-emerald-300">{audit.topologyChecks.buildingInWaterCount}</span></div>
                  <div>Road-in-Water: <span className="text-emerald-300">{audit.topologyChecks.roadInWaterCount}</span></div>
                  <div>Dry Crossings: <span className="text-emerald-300">{audit.topologyChecks.dryRiverCrossingCount}</span></div>
                  <div>Dup Water: <span className="text-emerald-300">{audit.topologyChecks.duplicateWaterCount}</span></div>
                  <div>Stadium Gap: <span className="text-sky-300">{audit.topologyChecks.jalalAdhunikSeparationM}m</span></div>
                  <div className="col-span-2">UTM46N Drift: <span className="text-emerald-300">{audit.topologyChecks.utmRoundTripMaxErrorM}m</span> · Components: <span className="text-sky-300">{audit.connectivity.componentCount}</span> ({audit.connectivity.largestComponentPct}% main)</div>
                </div>
              </div>

              {/* 2. Municipal Boundary & Ward Discrepancy */}
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold">
                  Boundaries &amp; {audit.boundary.wardCount} Wards ({audit.boundary.mahallahCount} Mahallahs)
                </div>
                <div className="grid grid-cols-3 gap-1 text-center text-[10px]">
                  <div className="p-1 rounded bg-emerald-500/15 text-emerald-200">
                    <div className="font-bold">{audit.boundary.bbsAreaKm2} km²</div>
                    <div>BBS 2015</div>
                  </div>
                  <div className="p-1 rounded bg-sky-500/15 text-sky-200">
                    <div className="font-bold">{audit.boundary.dpheAreaKm2} km²</div>
                    <div>DPHE 2024</div>
                  </div>
                  <div className="p-1 rounded bg-amber-500/15 text-amber-200">
                    <div className="font-bold">{audit.boundary.masterPlanEnvelopeKm2} km²</div>
                    <div>LGED Plan</div>
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 leading-snug pt-0.5">
                  {audit.boundary.discrepancyNote}
                </p>
              </div>

              {/* 3. Road Network & Surface Audit */}
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-sky-400 font-bold">
                    OSM Roads: {audit.roads.totalLengthKm} km ({audit.roads.segmentCount} segs)
                  </span>
                  <span className="text-[10px] font-mono-tabular text-sky-300">
                    {audit.roads.dpheCoveragePct}% of 145km
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[10.5px]">
                  <span>Primary: {audit.roads.hierarchyBreakdown.primary.km} km</span>
                  <span>Secondary: {audit.roads.hierarchyBreakdown.secondary.km} km</span>
                  <span>Collector: {audit.roads.hierarchyBreakdown.collector.km} km</span>
                  <span>Access: {audit.roads.hierarchyBreakdown.access.km} km</span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-400 pt-1 border-t border-white/10">
                  <span>Asphalt: {audit.roads.surfaceBreakdown.asphalt.km} km</span>
                  <span>Concrete: {audit.roads.surfaceBreakdown.concrete.km} km</span>
                  <span>Brick: {audit.roads.surfaceBreakdown.brick.km} km</span>
                  <span>Earthen: {audit.roads.surfaceBreakdown.earthen.km} km</span>
                </div>
                <div className="text-[10px] text-slate-400">
                  LGED 2017 baseline: {audit.roads.masterPlanKm2017} km · Widths: {audit.roads.minWidthM}–{audit.roads.maxWidthM}m · Bridges: {audit.roads.bridgeCount}
                </div>
              </div>

              {/* 4. Buildings, Hydrography & Missing Data Gaps */}
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1 text-[10.5px]">
                <div className="text-[10px] uppercase tracking-wider text-teal-300 font-bold">
                  Buildings &amp; Hydrography
                </div>
                <div>
                  Mapped Buildings: <span className="text-white font-semibold">{audit.buildings.totalCount}</span> ({audit.buildings.osmPolygonCount} OSM polygons + {audit.buildings.curatedLandmarkCount} curated) vs ~{audit.buildings.dpheHouseholds2024.toLocaleString()} households ({audit.buildings.householdCoveragePct}%)
                </div>
                <div className="text-slate-400">
                  Explicit Heights: {audit.buildings.explicitHeightCount} ({audit.buildings.explicitHeightPct}%) · Estimated: {audit.buildings.estimatedHeightCount}
                </div>
                <div className="pt-1 border-t border-white/10 text-sky-200">
                  Hydrography: Khowai ({audit.hydrography.khowaiRiverKm} km), {audit.hydrography.oldKhowaiChannels} Old Khowai oxbows, {audit.hydrography.osmWaterPolygons} ponds/beels ({audit.hydrography.beelWetlandCount} Map 2.1 beels), {audit.hydrography.canalsAndDrains} canals
                </div>
              </div>

              {/* 4a. Commercial Street & Market Reconstruction Audit */}
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                    Commercial Shops &amp; Markets ({audit.commercial.totalCommercialBuildings})
                  </span>
                  <span className="text-[10px] font-mono-tabular text-emerald-300">
                    {audit.commercial.enterableShops} Open Interiors
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 text-center text-[10px]">
                  <div className="p-1 rounded bg-emerald-500/15 text-emerald-200">
                    <div className="font-bold">{audit.commercial.highConfidence}</div>
                    <div>High Ref</div>
                  </div>
                  <div className="p-1 rounded bg-sky-500/15 text-sky-200">
                    <div className="font-bold">{audit.commercial.mediumConfidence}</div>
                    <div>Medium</div>
                  </div>
                  <div className="p-1 rounded bg-amber-500/15 text-amber-200">
                    <div className="font-bold">{audit.commercial.lowConfidence}</div>
                    <div>Est. Local</div>
                  </div>
                </div>
                <div className="text-[10px] text-slate-400">
                  {audit.commercial.streetsReconstructed} commercial/market streets mapped · Color observed: {audit.commercial.observedColorCount}/{audit.commercial.totalCommercialBuildings}
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                  {audit.commercial.streetSummaries.map((st) => (
                    <div key={st.streetId} className="flex items-center justify-between text-[10px] py-0.5 border-b border-white/5 last:border-b-0">
                      <span className="text-slate-200 truncate pr-2">{st.streetName}</span>
                      <span className="text-slate-400 font-mono-tabular shrink-0">{st.totalShops} shops</span>
                    </div>
                  ))}
                </div>
                {audit.commercial.missingReferences.map((mr) => (
                  <div key={mr.id} className="p-1.5 rounded bg-amber-500/10 border border-amber-400/20 text-[9.5px] leading-snug text-amber-200/90">
                    <span className="font-bold text-amber-300">{mr.areaName}</span> ({mr.status.replace(/_/g, ' ')}): {mr.notes}
                  </div>
                ))}
              </div>

              {/* 4b. Waterway Validation Report */}
              <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-cyan-300 font-bold">
                  Waterway Validation Report ({audit.hydrography.validationReport.length})
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {audit.hydrography.validationReport.map((rec) => (
                    <div key={rec.name} className="p-1.5 rounded bg-black/30 border border-white/5 text-[10px] leading-snug">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-white">{rec.name}</span>
                        <span className="px-1 py-0.5 rounded bg-white/10 text-[8.5px] uppercase text-cyan-200 shrink-0">
                          {rec.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-slate-400 mt-0.5">{rec.sourceDatasets} · {rec.approxGeo}</div>
                      <div className="text-slate-300/90 mt-0.5">{rec.remainingUncertainty}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/25 space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                  Honest Missing-Data Gaps &amp; Exclusions
                </div>
                {audit.missingDataGaps.map((gap, idx) => (
                  <p key={idx} className="text-[10px] text-amber-100/90 leading-snug">
                    • {gap}
                  </p>
                ))}
                {audit.hydrography.excludedFalsePositives.map((ex, idx) => (
                  <p key={`ex-${idx}`} className="text-[10px] text-amber-200/80 leading-snug">
                    • Excluded: {ex}
                  </p>
                ))}
              </div>

              <div className="p-2.5 rounded-lg bg-white/5 border border-white/10 space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                  Dated Authoritative Sources
                </div>
                {audit.sources.map((s) => (
                  <div key={s.title} className="text-[10.5px] leading-snug">
                    <div className="font-semibold text-white">
                      {s.title} <span className="text-emerald-300/80">({s.date})</span>
                    </div>
                    <div className="text-[9.5px] text-slate-400">{s.publisher} — {s.note}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-white/10 pt-3 flex flex-col gap-2 shrink-0">
            {sidebarTab === 'landmarks' && selectedLandmark && (
              <div className="text-xs text-slate-300 leading-relaxed">
                <div className="font-semibold text-white">{selectedLandmark.bengaliName}</div>
                <div className="text-[10px] text-emerald-300/90 mt-0.5">{selectedLandmark.source}</div>
                <div className="text-slate-400 text-[11px] mt-0.5">{selectedLandmark.description}</div>
              </div>
            )}
            <div className="flex gap-2 mt-1">
              {hud.waypoint && (
                <button
                  type="button"
                  onClick={onClearWaypoint}
                  className="flex-1 py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  Clear Pin
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" /> Return to City
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
