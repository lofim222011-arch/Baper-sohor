import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Crosshair, MapPin, Navigation, Route as RouteIcon, Search, X } from 'lucide-react';
import { geoToWorld } from '../game/geoProjection';
import { LANDMARKS } from '../game/mapData';
import { HudSnapshot, LandmarkPOI } from '../game/types';

interface GoogleMapsCollegePanelProps {
  hud: HudSnapshot;
  selectedLandmark: LandmarkPOI | null;
  onSelectLandmark: (lm: LandmarkPOI) => void;
  onSetWaypoint: (x: number, z: number, label: string) => void;
}

type TravelModeOption = 'WALKING' | 'DRIVING' | 'TWO_WHEELER';

interface RouteTarget {
  label: string;
  position: { lat: number; lng: number };
}

interface SearchedPlacePin {
  name: string;
  address: string;
  position: { lat: number; lng: number };
}

interface PlaceDetailsResult {
  displayName?: string;
  formattedAddress?: string;
  location?: { lat: () => number; lng: () => number };
  viewport?: unknown;
}

interface AutocompleteSuggestionItem {
  placePrediction?: {
    text: { text: string };
    toPlace: () => {
      fetchFields: (opts: { fields: string[] }) => Promise<void>;
    } & PlaceDetailsResult;
  };
}

interface PlacesLibraryLike {
  AutocompleteSessionToken: new () => unknown;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (req: unknown) => Promise<{
      suggestions?: AutocompleteSuggestionItem[];
    }>;
  };
}

interface MapPolylineLike {
  setOptions: (opts: {
    strokeColor?: string;
    strokeWeight?: number;
    strokeOpacity?: number;
  }) => void;
  setMap: (map: unknown | null) => void;
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    const str = String(err ?? '');
    return /OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|QuotaExceededError|429/i.test(str);
  }
  const e = err as { message?: string; code?: string | number; status?: string };
  const joined = `${e.message ?? ''} ${e.code ?? ''} ${e.status ?? ''}`;
  return /OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|QuotaExceededError|429/i.test(joined);
}

const PIN_STYLE: Record<
  LandmarkPOI['type'],
  { bg: string; border: string; glyph: string }
> = {
  chottor: { bg: '#059669', border: '#064e3b', glyph: '#ecfdf5' },
  auditorium: { bg: '#d97706', border: '#78350f', glyph: '#fffbeb' },
  education: { bg: '#2563eb', border: '#1e3a8a', glyph: '#eff6ff' },
  hospital: { bg: '#dc2626', border: '#7f1d1d', glyph: '#fef2f2' },
  civic: { bg: '#0d9488', border: '#134e4a', glyph: '#f0fdfa' },
  market: { bg: '#ea580c', border: '#7c2d12', glyph: '#fff7ed' },
  bridge: { bg: '#0284c7', border: '#0c4a6e', glyph: '#f0f9ff' },
  monument: { bg: '#e11d48', border: '#881337', glyph: '#fff1f2' },
  shop: { bg: '#7c3aed', border: '#4c1d95', glyph: '#f5f3ff' },
  stadium: { bg: '#16a34a', border: '#14532d', glyph: '#f0fdf4' },
  terminal: { bg: '#c2410c', border: '#7c2d12', glyph: '#fff7ed' },
};

const LandmarkAdvancedPin: React.FC<{
  landmark: LandmarkPOI;
  isOpen: boolean;
  onSelect: (lm: LandmarkPOI) => void;
  onClose: () => void;
  onRouteTo: (target: RouteTarget) => void;
  onSyncWaypoint: (lm: LandmarkPOI) => void;
}> = ({ landmark, isOpen, onSelect, onClose, onRouteTo, onSyncWaypoint }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const style = PIN_STYLE[landmark.type];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: landmark.lat, lng: landmark.lon }}
        title={landmark.name}
        onClick={() => onSelect(landmark)}
      >
        <Pin
          background={style.bg}
          borderColor={style.border}
          glyphColor={style.glyph}
          scale={landmark.district === 'College Road' ? 1.1 : 0.9}
        />
      </AdvancedMarker>

      {isOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onClose}>
          <div className="text-slate-900 text-xs space-y-1.5 p-0.5">
            <div className="font-bold text-slate-950 leading-tight">{landmark.name}</div>
            <div className="text-[11px] font-medium text-emerald-700">{landmark.bengaliName}</div>
            <div className="text-[10.5px] text-slate-600 leading-snug">{landmark.description}</div>
            <div className="text-[10px] font-mono text-slate-500">
              {landmark.lat.toFixed(5)}°N, {landmark.lon.toFixed(5)}°E · W{String(landmark.ward).padStart(2, '0')}
            </div>
            <div className="flex gap-1.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  onRouteTo({
                    label: landmark.name,
                    position: { lat: landmark.lat, lng: landmark.lon },
                  })
                }
                className="flex-1 px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold cursor-pointer"
              >
                GPS Route
              </button>
              <button
                type="button"
                onClick={() => onSyncWaypoint(landmark)}
                className="flex-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
              >
                3D Pin
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const PlacesSearchOverlay: React.FC<{
  onPlaceChosen: (placePin: SearchedPlacePin) => void;
}> = ({ onPlaceChosen }) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places') as unknown as PlacesLibraryLike | null;
  const sessionTokenRef = useRef<unknown>(null);

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestionItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!placesLib || trimmed.length < 2) {
      setSuggestions([]);
      setSearchError(null);
      return;
    }

    const timer = window.setTimeout(() => {
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      setIsSearching(true);
      setSearchError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        locationBias: {
          north: 24.398,
          south: 24.355,
          east: 91.438,
          west: 91.392,
        },
        includedRegionCodes: ['bd'],
      })
        .then((res) => {
          setSuggestions(res.suggestions ?? []);
          setIsSearching(false);
        })
        .catch((err: unknown) => {
          setIsSearching(false);
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            setSearchError('Places quota limit reached.');
          } else {
            setSearchError('Unable to fetch place suggestions.');
          }
        });
    }, 220);

    return () => window.clearTimeout(timer);
  }, [placesLib, query]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: AutocompleteSuggestionItem) => {
      if (!placesLib || !suggestion.placePrediction) return;
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        });
        sessionTokenRef.current = null;
        setSuggestions([]);
        setQuery('');

        if (!place.location) {
          setSearchError('Selected place has no coordinates.');
          return;
        }
        const lat = place.location.lat();
        const lng = place.location.lng();

        if (map) {
          if (place.viewport) {
            (map as { fitBounds: (b: unknown) => void }).fitBounds(place.viewport);
          } else {
            map.panTo({ lat, lng });
            map.setZoom(17);
          }
        }

        onPlaceChosen({
          name: place.displayName || suggestion.placePrediction.text.text,
          address: place.formattedAddress || 'Habiganj, Bangladesh',
          position: { lat, lng },
        });
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setSearchError('Places quota limit reached.');
        } else {
          setSearchError('Could not load place details.');
        }
      }
    },
    [placesLib, map, onPlaceChosen]
  );

  return (
    <div className="absolute top-2.5 left-2.5 right-2.5 sm:right-auto sm:w-80 z-20 flex flex-col gap-1">
      <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/95 border border-white/15 px-2.5 py-1.5 shadow-lg">
        <Search className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search College Rd, Habiganj..."
          className="w-full bg-transparent text-xs text-white placeholder-slate-400 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSuggestions([]);
            }}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isSearching && (
        <div className="rounded-lg bg-slate-950/95 border border-white/10 px-3 py-1.5 text-[11px] text-slate-300">
          Searching Habiganj Places...
        </div>
      )}

      {searchError && (
        <div className="rounded-lg bg-rose-950/95 border border-rose-500/30 px-3 py-1.5 text-[11px] text-rose-200">
          {searchError}
        </div>
      )}

      {suggestions.length > 0 && (
        <ul className="rounded-lg bg-slate-950/95 border border-white/15 divide-y divide-white/10 max-h-52 overflow-y-auto shadow-xl">
          {suggestions.map((s, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => void handleSelectSuggestion(s)}
                className="w-full text-left px-3 py-2 hover:bg-emerald-500/20 text-xs text-slate-100 flex items-start gap-2 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span className="leading-snug">{s.placePrediction?.text.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const RouteOverlay: React.FC<{
  origin: { lat: number; lng: number };
  routeTarget: RouteTarget | null;
  travelMode: TravelModeOption;
  onClearRoute: () => void;
}> = ({ origin, routeTarget, travelMode, onClearRoute }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<MapPolylineLike[]>([]);
  const [routeSummary, setRouteSummary] = useState<{
    distanceMeters: number;
    durationMillis: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!routesLib || !map || !routeTarget) {
      setRouteSummary(null);
      setRouteError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setRouteError(null);

    // Modern Maps JS SDK Routes API (Route.computeRoutes)
    const routeClass = routesLib.Route as unknown as {
      computeRoutes: (req: unknown) => Promise<{
        routes?: {
          createPolylines: () => MapPolylineLike[];
          viewport?: unknown;
          distanceMeters?: number;
          durationMillis?: number;
        }[];
      }>;
    };

    routeClass
      .computeRoutes({
        origin,
        destination: routeTarget.position,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      })
      .then((res) => {
        if (cancelled) return;
        setLoading(false);
        const primaryRoute = res.routes?.[0];
        if (!primaryRoute) {
          setRouteError('No navigable road route found.');
          setRouteSummary(null);
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#38bdf8',
            strokeWeight: 6,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          (map as { fitBounds: (b: unknown) => void }).fitBounds(primaryRoute.viewport);
        }

        setRouteSummary({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoading(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setRouteError('Routes API quota limit reached.');
        } else {
          setRouteError('Unable to compute route right now.');
        }
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [routesLib, map, origin, routeTarget, travelMode]);

  if (!routeTarget) return null;

  return (
    <div className="absolute bottom-3 left-3 z-20 max-w-xs rounded-xl bg-slate-950/95 border border-sky-400/35 px-3 py-2 text-xs text-slate-200 shadow-lg">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-sky-300 flex items-center gap-1.5 truncate">
          <RouteIcon className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{routeTarget.label}</span>
        </span>
        <button
          type="button"
          onClick={onClearRoute}
          className="text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      {loading && <div className="text-[11px] text-slate-400 mt-1">Computing GPS route...</div>}
      {routeError && <div className="text-[11px] text-amber-300 mt-1">{routeError}</div>}
      {routeSummary && !loading && (
        <div className="text-[11px] font-mono-tabular text-slate-200 mt-1">
          {(routeSummary.distanceMeters / 1000).toFixed(2)} km ·{' '}
          {Math.max(1, Math.round(routeSummary.durationMillis / 60000))} min ({travelMode.toLowerCase()})
        </div>
      )}
    </div>
  );
};

const QuickMapFocusButtons: React.FC<{
  playerLat: number;
  playerLon: number;
}> = ({ playerLat, playerLon }) => {
  const map = useMap();
  return (
    <div className="absolute top-2.5 right-2.5 z-20 hidden sm:flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => {
          if (!map) return;
          map.panTo({ lat: playerLat, lng: playerLon });
          map.setZoom(17);
        }}
        className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 hover:bg-slate-900 border border-white/15 text-[11px] font-semibold text-sky-300 flex items-center gap-1.5 shadow cursor-pointer"
      >
        <Crosshair className="w-3.5 h-3.5" /> Player GPS
      </button>
      <button
        type="button"
        onClick={() => {
          if (!map) return;
          map.panTo({ lat: 24.3748, lng: 91.4125 });
          map.setZoom(16);
        }}
        className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 hover:bg-slate-900 border border-white/15 text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5 shadow cursor-pointer"
      >
        <Navigation className="w-3.5 h-3.5" /> College Road
      </button>
    </div>
  );
};

export const GoogleMapsCollegePanel: React.FC<GoogleMapsCollegePanelProps> = ({
  hud,
  selectedLandmark,
  onSelectLandmark,
  onSetWaypoint,
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';
  const [openLandmarkId, setOpenLandmarkId] = useState<string | null>(selectedLandmark?.id ?? null);
  const [searchedPin, setSearchedPin] = useState<SearchedPlacePin | null>(null);
  const [routeTarget, setRouteTarget] = useState<RouteTarget | null>(null);
  const [travelMode, setTravelMode] = useState<TravelModeOption>('WALKING');

  const handleSyncLandmarkTo3D = useCallback(
    (lm: LandmarkPOI) => {
      onSelectLandmark(lm);
      onSetWaypoint(lm.x, lm.z, lm.name);
    },
    [onSelectLandmark, onSetWaypoint]
  );

  const handlePlaceChosen = useCallback(
    (pin: SearchedPlacePin) => {
      setSearchedPin(pin);
      setRouteTarget({ label: pin.name, position: pin.position });
      const world = geoToWorld(pin.position.lat, pin.position.lng);
      onSetWaypoint(world.x, world.z, pin.name);
    },
    [onSetWaypoint]
  );

  if (!apiKey) {
    return (
      <div className="w-full h-full min-h-[380px] flex flex-col items-center justify-center p-6 text-center bg-slate-950 text-slate-300 gap-2">
        <MapPin className="w-8 h-8 text-amber-400" />
        <h3 className="font-display text-sm font-bold text-white">
          Google Maps Live View Requires API Key
        </h3>
        <p className="text-xs text-slate-400 max-w-md">
          Configure <code className="text-emerald-300">VITE_GOOGLE_MAPS_API_KEY</code> in AI Studio Secrets to enable interactive Google Maps, Places search, and Routes GPS navigation for College Road, Habiganj.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[380px] flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-900 border-b border-white/10 text-[11px] text-slate-300">
        <span className="font-mono-tabular">
          Live GPS: <strong className="text-sky-300">{hud.lat.toFixed(5)}°N, {hud.lon.toFixed(5)}°E</strong>
        </span>
        <div className="flex items-center gap-1">
          <span className="text-slate-400 mr-1">Route Mode:</span>
          {(['WALKING', 'DRIVING', 'TWO_WHEELER'] as TravelModeOption[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setTravelMode(mode)}
              className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer border ${
                travelMode === mode
                  ? 'bg-sky-600/30 border-sky-400/50 text-sky-200'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {mode === 'TWO_WHEELER' ? 'Moto' : mode === 'WALKING' ? 'Walk' : 'Drive'}
            </button>
          ))}
        </div>
      </div>

      <div className="relative flex-1 min-h-[340px] w-full">
        <APIProvider
          apiKey={apiKey}
          language="en"
          region="BD"
          libraries={['places', 'routes', 'marker']}
        >
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={{ lat: hud.lat, lng: hud.lon }}
            defaultZoom={16}
            gestureHandling="greedy"
            className="w-full h-full"
          >
            {/* Live Player Position Marker */}
            <AdvancedMarker
              position={{ lat: hud.lat, lng: hud.lon }}
              title="Your Current Habiganj Location"
            >
              <div className="w-4 h-4 rounded-full bg-sky-400 border-2 border-white shadow-md" />
            </AdvancedMarker>

            {/* Searched Place Marker */}
            {searchedPin && (
              <AdvancedMarker
                position={searchedPin.position}
                title={searchedPin.name}
              >
                <Pin
                  background="#f59e0b"
                  borderColor="#78350f"
                  glyphColor="#ffffff"
                  scale={1.15}
                />
              </AdvancedMarker>
            )}

            {/* Habiganj & College Road Landmarks */}
            {LANDMARKS.map((lm) => (
              <LandmarkAdvancedPin
                key={lm.id}
                landmark={lm}
                isOpen={openLandmarkId === lm.id}
                onSelect={(clicked) => {
                  setOpenLandmarkId(clicked.id);
                  onSelectLandmark(clicked);
                }}
                onClose={() => setOpenLandmarkId(null)}
                onRouteTo={(target) => setRouteTarget(target)}
                onSyncWaypoint={handleSyncLandmarkTo3D}
              />
            ))}

            <PlacesSearchOverlay onPlaceChosen={handlePlaceChosen} />
            <QuickMapFocusButtons playerLat={hud.lat} playerLon={hud.lon} />
            <RouteOverlay
              origin={{ lat: hud.lat, lng: hud.lon }}
              routeTarget={routeTarget}
              travelMode={travelMode}
              onClearRoute={() => setRouteTarget(null)}
            />
          </GoogleMap>
        </APIProvider>
      </div>
    </div>
  );
};
