import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as MapLibreMap,
  NavigationControl,
  type ImageSource,
  type MapMouseEvent,
  type GeoJSONSourceSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  AlertTriangle,
  Crosshair,
  Eye,
  Info,
  Layers,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Satellite,
  Server,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  EventId,
  INDIA_BASEMAP_GEOJSON,
  INDIA_CITIES_GEOJSON,
  INDIA_GRATICULE_GEOJSON,
  INDIA_SECTOR_BOUNDS,
  INSAT_PRODUCTS,
  METEOROLOGICAL_EVENTS,
  ProductId,
  evaluateProductAt,
  renderProductDataUrl,
} from '../../data/sampleProducts';
import {
  BackendDatasetInfo,
  BackendDatasetMetadata,
  BackendPixelResponse,
  FASTAPI_BASE_URL,
  NormalizedRealSnapshot,
  REAL_INSAT_CHANNELS,
  RealChannelId,
  RealInsatSnapshotJson,
  boundsToImageCoords,
  getRealInsatSnapshotUrl,
  parseRealInsatSnapshot,
  renderRealChannelDataUrl,
  sampleRealGridAt,
} from '../../utils/realInsatLoader';

const INDIA_CENTER: [number, number] = [78.9, 21.5];
const INDIA_ZOOM = 4.0;

const PRODUCT_COORDS = boundsToImageCoords(INDIA_SECTOR_BOUNDS);
const REAL_DEFAULT_BOUNDS: [number, number, number, number] = [66.0, 5.0, 98.0, 38.0];

type DatasetMode = 'sample' | 'real-static';
type BackendStatus = 'idle' | 'connecting' | 'online' | 'offline';

export const ProductExplorerView: React.FC = () => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapLoadedRef = useRef(false);
  const liveBlobUrlRef = useRef<string | null>(null);

  const [datasetMode, setDatasetMode] = useState<DatasetMode>('sample');
  const [selectedEventId, setSelectedEventId] = useState<EventId>('cyclone-bob');
  const [selectedProductId, setSelectedProductId] = useState<ProductId>('RAIN');
  const [selectedRealChannelId, setSelectedRealChannelId] = useState<RealChannelId>('TIR-1');
  const [frameIndex, setFrameIndex] = useState<number>(2);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [opacity, setOpacity] = useState<number>(0.84);
  const [useOsmTiles, setUseOsmTiles] = useState<boolean>(false);

  // Static Real INSAT-3DR L1C SGP Snapshot state
  const [realSnapshot, setRealSnapshot] = useState<NormalizedRealSnapshot | null>(null);
  const [realLoadState, setRealLoadState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [realLoadError, setRealLoadError] = useState<string | null>(null);

  // Live FastAPI Backend (localhost:8000) state
  const [useLiveBackend, setUseLiveBackend] = useState<boolean>(false);
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('idle');
  const [backendDatasets, setBackendDatasets] = useState<BackendDatasetInfo[]>([]);
  const [selectedBackendDatasetId, setSelectedBackendDatasetId] = useState<string>('');
  const [backendBounds, setBackendBounds] = useState<[number, number, number, number]>([60.0, 0.0, 100.0, 38.0]);
  const [backendSliceError, setBackendSliceError] = useState<string | null>(null);
  const [backendPixel, setBackendPixel] = useState<BackendPixelResponse | null>(null);
  const [isBackendPixelLoading, setIsBackendPixelLoading] = useState<boolean>(false);

  // Cursor & Pixel Inspector state
  const [cursorCoords, setCursorCoords] = useState<{ lon: number; lat: number } | null>(null);
  const [pinnedCoords, setPinnedCoords] = useState<{ lon: number; lat: number } | null>({
    lon: 85.8,
    lat: 15.8,
  });

  const isLiveActive = useLiveBackend && backendStatus === 'online' && Boolean(selectedBackendDatasetId);
  const isChannelMode = isLiveActive || datasetMode === 'real-static';

  const activeEvent = useMemo(
    () => METEOROLOGICAL_EVENTS.find((e) => e.id === selectedEventId) || METEOROLOGICAL_EVENTS[0],
    [selectedEventId]
  );

  const activeProduct = useMemo(
    () => INSAT_PRODUCTS.find((p) => p.id === selectedProductId) || INSAT_PRODUCTS[0],
    [selectedProductId]
  );

  const activeRealChannel = useMemo(
    () => REAL_INSAT_CHANNELS.find((c) => c.id === selectedRealChannelId) || REAL_INSAT_CHANNELS[4],
    [selectedRealChannelId]
  );

  const activeFrame = activeEvent.frames[frameIndex] || activeEvent.frames[0];

  // Time-series playback loop (only in sample mode)
  useEffect(() => {
    if (!isPlaying || isChannelMode) return;
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % activeEvent.frames.length);
    }, 1400);
    return () => window.clearInterval(timer);
  }, [isPlaying, isChannelMode, activeEvent.frames.length]);

  // Load static Real INSAT-3DR L1C SGP JSON snapshot on demand
  const loadRealSnapshot = useCallback(async () => {
    if (realSnapshot || realLoadState === 'loading') return;
    setRealLoadState('loading');
    setRealLoadError(null);
    try {
      const url = getRealInsatSnapshotUrl();
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} while fetching ${url}`);
      }
      const json: RealInsatSnapshotJson = await res.json();
      const parsed = parseRealInsatSnapshot(json);
      if (parsed.rows === 0 || parsed.cols === 0) {
        throw new Error('Snapshot JSON has empty grid shape.');
      }
      setRealSnapshot(parsed);
      setRealLoadState('ready');
    } catch (err) {
      setRealLoadState('error');
      setRealLoadError(
        err instanceof Error
          ? err.message
          : 'Real INSAT-3DR snapshot is not available yet.'
      );
    }
  }, [realSnapshot, realLoadState]);

  // Fetch metadata for selected Live FastAPI dataset
  const fetchBackendMetadata = useCallback(async (datasetId: string) => {
    if (!datasetId) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(
        `${FASTAPI_BASE_URL}/api/dataset/${encodeURIComponent(datasetId)}/metadata`,
        { signal: controller.signal }
      );
      if (!res.ok) return;
      const meta: BackendDatasetMetadata = await res.json();
      if (meta.bounds) {
        setBackendBounds([
          meta.bounds.lon_min,
          meta.bounds.lat_min,
          meta.bounds.lon_max,
          meta.bounds.lat_max,
        ]);
      }
    } catch {
      // Keep default bounds if metadata fetch fails
    } finally {
      window.clearTimeout(timeout);
    }
  }, []);

  // Connect to Live FastAPI Backend (localhost:8000)
  const connectToBackend = useCallback(async () => {
    setBackendStatus('connecting');
    setBackendSliceError(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(`${FASTAPI_BASE_URL}/api/datasets`, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const list: BackendDatasetInfo[] = json.datasets || [];
      setBackendDatasets(list);
      if (list.length > 0) {
        const preferred = list.find((d) => !d.is_sample) || list[0];
        setSelectedBackendDatasetId(preferred.id);
        setBackendStatus('online');
        setIsPlaying(false);
        await fetchBackendMetadata(preferred.id);
      } else {
        setBackendStatus('offline');
      }
    } catch {
      setBackendStatus('offline');
      setBackendDatasets([]);
      setSelectedBackendDatasetId('');
    } finally {
      window.clearTimeout(timeout);
    }
  }, [fetchBackendMetadata]);

  useEffect(() => {
    if (useLiveBackend) {
      connectToBackend();
    } else {
      setBackendStatus('idle');
      setBackendSliceError(null);
      setBackendPixel(null);
    }
  }, [useLiveBackend, connectToBackend]);

  // Initialize MapLibre GL JS instance
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const initialUrl = renderProductDataUrl(selectedProductId, selectedEventId, frameIndex);

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      center: INDIA_CENTER,
      zoom: INDIA_ZOOM,
      minZoom: 3,
      maxZoom: 9,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          'osm-tiles': {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
          },
          'india-land': {
            type: 'geojson',
            data: INDIA_BASEMAP_GEOJSON as unknown as GeoJSONSourceSpecification['data'],
          },
          'india-graticule': {
            type: 'geojson',
            data: INDIA_GRATICULE_GEOJSON as unknown as GeoJSONSourceSpecification['data'],
          },
          'india-cities': {
            type: 'geojson',
            data: INDIA_CITIES_GEOJSON as unknown as GeoJSONSourceSpecification['data'],
          },
          'insat-product': {
            type: 'image',
            url: initialUrl,
            coordinates: PRODUCT_COORDS,
          },
        },
        layers: [
          {
            id: 'ocean-bg',
            type: 'background',
            paint: {
              'background-color': '#e4eff5',
            },
          },
          {
            id: 'india-land-fill',
            type: 'fill',
            source: 'india-land',
            paint: {
              'fill-color': '#f5f0e3',
            },
          },
          {
            id: 'osm-basemap-layer',
            type: 'raster',
            source: 'osm-tiles',
            layout: {
              visibility: 'none',
            },
            paint: {
              'raster-opacity': 0.72,
            },
          },
          {
            id: 'graticule-lines',
            type: 'line',
            source: 'india-graticule',
            paint: {
              'line-color': '#b9b3a8',
              'line-width': 0.8,
              'line-dasharray': [3, 3],
              'line-opacity': 0.7,
            },
          },
          {
            id: 'insat-product-layer',
            type: 'raster',
            source: 'insat-product',
            paint: {
              'raster-opacity': opacity,
              'raster-fade-duration': 0,
            },
          },
          {
            id: 'india-coastline',
            type: 'line',
            source: 'india-land',
            paint: {
              'line-color': '#2a2825',
              'line-width': 1.6,
            },
          },
          {
            id: 'india-city-dots',
            type: 'circle',
            source: 'india-cities',
            paint: {
              'circle-radius': 3.5,
              'circle-color': '#fffdf8',
              'circle-stroke-color': '#2a2825',
              'circle-stroke-width': 1.5,
            },
          },
        ],
      },
    });

    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', () => {
      mapLoadedRef.current = true;
    });

    // Suppress network errors if user toggles OSM while offline
    map.on('error', (e: { error?: { message?: string } }) => {
      if (e?.error?.message?.includes('Failed to fetch')) {
        return;
      }
    });

    map.on('mousemove', (e: MapMouseEvent) => {
      setCursorCoords({
        lon: Number(e.lngLat.lng.toFixed(2)),
        lat: Number(e.lngLat.lat.toFixed(2)),
      });
    });

    map.on('mouseout', () => {
      setCursorCoords(null);
    });

    map.on('click', (e: MapMouseEvent) => {
      setPinnedCoords({
        lon: Number(e.lngLat.lng.toFixed(2)),
        lat: Number(e.lngLat.lat.toFixed(2)),
      });
    });

    mapRef.current = map;

    return () => {
      mapLoadedRef.current = false;
      if (liveBlobUrlRef.current) {
        URL.revokeObjectURL(liveBlobUrlRef.current);
        liveBlobUrlRef.current = null;
      }
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update raster overlay when mode, product/channel, event, frame, or backend dataset changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const source = map.getSource('insat-product') as ImageSource | undefined;
    if (!source || typeof source.updateImage !== 'function') return;

    if (isLiveActive) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 5000);
      setBackendSliceError(null);

      const url = `${FASTAPI_BASE_URL}/api/dataset/${encodeURIComponent(
        selectedBackendDatasetId
      )}/slice?channel=${encodeURIComponent(activeRealChannel.backendKey)}&format=png&stride=4&cmap=${
        activeRealChannel.backendCmap
      }`;

      fetch(url, { signal: controller.signal })
        .then(async (res) => {
          if (res.status === 404) {
            setBackendSliceError(`Channel ${activeRealChannel.backendKey} not present in this granule.`);
            return;
          }
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const blob = await res.blob();
          const objectUrl = URL.createObjectURL(blob);
          if (liveBlobUrlRef.current) {
            URL.revokeObjectURL(liveBlobUrlRef.current);
          }
          liveBlobUrlRef.current = objectUrl;
          source.updateImage({
            url: objectUrl,
            coordinates: boundsToImageCoords(backendBounds),
          });
        })
        .catch((err) => {
          if (err?.name === 'AbortError') return;
          setBackendStatus('offline');
        })
        .finally(() => {
          window.clearTimeout(timeout);
        });

      return () => {
        controller.abort();
        window.clearTimeout(timeout);
      };
    }

    if (datasetMode === 'real-static') {
      if (realSnapshot) {
        const dataUrl = renderRealChannelDataUrl(realSnapshot, activeRealChannel);
        if (dataUrl) {
          source.updateImage({
            url: dataUrl,
            coordinates: boundsToImageCoords(realSnapshot.bounds),
          });
          return;
        }
      }
      // Fallback transparent 1x1 pixel if snapshot is loading or missing
      source.updateImage({
        url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        coordinates: boundsToImageCoords(REAL_DEFAULT_BOUNDS),
      });
      return;
    }

    const url = renderProductDataUrl(selectedProductId, selectedEventId, frameIndex);
    source.updateImage({
      url,
      coordinates: PRODUCT_COORDS,
    });
  }, [
    isLiveActive,
    selectedBackendDatasetId,
    backendBounds,
    datasetMode,
    realSnapshot,
    activeRealChannel,
    selectedProductId,
    selectedEventId,
    frameIndex,
  ]);

  // Update raster opacity
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (map.getLayer('insat-product-layer')) {
      map.setPaintProperty('insat-product-layer', 'raster-opacity', opacity);
    }
  }, [opacity]);

  // Toggle OSM vs Offline Cartographic Paper basemap
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (map.getLayer('osm-basemap-layer')) {
      map.setLayoutProperty('osm-basemap-layer', 'visibility', useOsmTiles ? 'visible' : 'none');
    }
  }, [useOsmTiles]);

  const handleSelectEvent = (eventId: EventId) => {
    const ev = METEOROLOGICAL_EVENTS.find((e) => e.id === eventId);
    setDatasetMode('sample');
    setSelectedEventId(eventId);
    setFrameIndex(0);
    setIsPlaying(false);
    if (ev) {
      setSelectedProductId(ev.defaultProduct);
      setPinnedCoords({ lon: ev.frames[0].centerLon, lat: ev.frames[0].centerLat });
      mapRef.current?.flyTo({
        center: ev.focusCenter,
        zoom: ev.focusZoom,
        duration: 800,
      });
    }
  };

  const handleSelectRealDataset = () => {
    setDatasetMode('real-static');
    setIsPlaying(false);
    setPinnedCoords({ lon: 80.5, lat: 20.5 });
    mapRef.current?.flyTo({
      center: [82.0, 21.5],
      zoom: 4.2,
      duration: 800,
    });
    void loadRealSnapshot();
  };

  const handleResetIndiaView = () => {
    mapRef.current?.flyTo({
      center: INDIA_CENTER,
      zoom: INDIA_ZOOM,
      duration: 700,
    });
  };

  // Active inspection coordinate (live cursor if inside sector, otherwise pinned coordinate)
  const inspectCoords = cursorCoords || pinnedCoords;
  const activeBounds: [number, number, number, number] = isLiveActive
    ? backendBounds
    : datasetMode === 'real-static'
    ? realSnapshot?.bounds || REAL_DEFAULT_BOUNDS
    : INDIA_SECTOR_BOUNDS;

  const inSector =
    inspectCoords &&
    inspectCoords.lon >= activeBounds[0] &&
    inspectCoords.lon <= activeBounds[2] &&
    inspectCoords.lat >= activeBounds[1] &&
    inspectCoords.lat <= activeBounds[3];

  // Fetch pixel telemetry from Live FastAPI Backend (debounced on hover)
  useEffect(() => {
    if (!isLiveActive || !inspectCoords || !inSector) {
      return;
    }

    const controller = new AbortController();
    const delay = cursorCoords ? 160 : 0;
    const timer = window.setTimeout(() => {
      setIsBackendPixelLoading(true);
      const url = `${FASTAPI_BASE_URL}/api/dataset/${encodeURIComponent(
        selectedBackendDatasetId
      )}/pixel?lat=${inspectCoords.lat}&lon=${inspectCoords.lon}`;

      fetch(url, { signal: controller.signal })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data: BackendPixelResponse = await res.json();
          setBackendPixel(data);
        })
        .catch((err) => {
          if (err?.name === 'AbortError') return;
          setBackendStatus('offline');
        })
        .finally(() => {
          setIsBackendPixelLoading(false);
        });
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isLiveActive, selectedBackendDatasetId, inspectCoords, inSector, cursorCoords]);

  const primaryInspection = useMemo(() => {
    if (!inspectCoords || !inSector) return null;

    if (isLiveActive) {
      const ch = backendPixel?.channels?.[activeRealChannel.backendKey];
      if (!ch) {
        return {
          value: null,
          formatted: isBackendPixelLoading ? 'Querying...' : 'N/A',
          maskReason: isBackendPixelLoading ? undefined : 'Channel unavailable in granule',
        };
      }
      if (ch.masked || ch.value === null) {
        return {
          value: null,
          formatted: 'Masked / Missing',
          maskReason: `Fill / masked (raw=${ch.raw})`,
        };
      }
      const decimals = activeRealChannel.unit === 'K' ? 2 : 1;
      return {
        value: ch.value,
        formatted: `${ch.value.toFixed(decimals)} ${ch.units || activeRealChannel.unit}`,
      };
    }

    if (datasetMode === 'real-static') {
      if (!realSnapshot) return null;
      const val = sampleRealGridAt(
        realSnapshot,
        activeRealChannel.jsonKey,
        inspectCoords.lon,
        inspectCoords.lat
      );
      if (val === null) {
        return {
          value: null,
          formatted: 'Masked / Missing',
          maskReason: 'Missing or fill value (-999 / 999)',
        };
      }
      const decimals = activeRealChannel.unit === 'K' ? 2 : 1;
      return {
        value: val,
        formatted: `${val.toFixed(decimals)} ${activeRealChannel.unit}`,
      };
    }

    return evaluateProductAt(
      selectedProductId,
      selectedEventId,
      frameIndex,
      inspectCoords.lon,
      inspectCoords.lat
    );
  }, [
    inspectCoords,
    inSector,
    isLiveActive,
    backendPixel,
    isBackendPixelLoading,
    datasetMode,
    realSnapshot,
    activeRealChannel,
    selectedProductId,
    selectedEventId,
    frameIndex,
  ]);

  const multiChannelSnapshot = useMemo(() => {
    if (!inspectCoords || !inSector) return [];

    if (isLiveActive) {
      return REAL_INSAT_CHANNELS.map((ch) => {
        const entry = backendPixel?.channels?.[ch.backendKey];
        const val = entry && !entry.masked ? entry.value : null;
        return {
          id: ch.shortName,
          formatted: val === null ? 'Mask' : val.toFixed(ch.unit === 'K' ? 1 : 0),
          value: val,
        };
      });
    }

    if (datasetMode === 'real-static') {
      if (!realSnapshot) return [];
      return REAL_INSAT_CHANNELS.map((ch) => {
        const val = sampleRealGridAt(realSnapshot, ch.jsonKey, inspectCoords.lon, inspectCoords.lat);
        return {
          id: ch.shortName,
          formatted: val === null ? 'Mask' : val.toFixed(ch.unit === 'K' ? 1 : 0),
          value: val,
        };
      });
    }

    const compareIds: ProductId[] = ['TIR-1', 'RAIN', 'VIS', 'OLR', 'AOD'];
    return compareIds.map((pid) => {
      const res = evaluateProductAt(pid, selectedEventId, frameIndex, inspectCoords.lon, inspectCoords.lat);
      return {
        id: pid,
        formatted: res.value === null ? 'Mask' : res.formatted.split(' ')[0],
        value: res.value,
      };
    });
  }, [
    inspectCoords,
    inSector,
    isLiveActive,
    backendPixel,
    datasetMode,
    realSnapshot,
    selectedEventId,
    frameIndex,
  ]);

  const activeLegendStops = isChannelMode ? activeRealChannel.stops : activeProduct.stops;
  const activeIsDiscrete = isChannelMode ? false : Boolean(activeProduct.isDiscrete);

  const gradientCss = useMemo(() => {
    if (activeIsDiscrete) return '';
    const stops = activeLegendStops;
    const min = stops[0].value;
    const max = stops[stops.length - 1].value;
    const parts = stops.map((s) => {
      const pct = ((s.value - min) / (max - min || 1)) * 100;
      const [r, g, b, a] = s.color;
      return `rgba(${r}, ${g}, ${b}, ${Math.max(0.2, a / 255).toFixed(2)}) ${pct.toFixed(1)}%`;
    });
    return `linear-gradient(to right, ${parts.join(', ')})`;
  }, [activeIsDiscrete, activeLegendStops]);

  const activeBackendDataset = useMemo(
    () => backendDatasets.find((d) => d.id === selectedBackendDatasetId) || null,
    [backendDatasets, selectedBackendDatasetId]
  );

  return (
    <div className="h-[calc(100vh-66px)] min-h-[640px] w-full bg-[#faf8f2] text-[#1d1c19] flex flex-col overflow-hidden">
      {/* Top Educational Banner + Event / Dataset Selector Strip */}
      <div className="bg-[#fffdf8] border-b-2 border-[#2a2825] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 z-20">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2">
            {isLiveActive ? (
              <span className="px-2 py-0.5 rounded-md bg-[#e2f3e7] border-2 border-[#2a2825] text-[11px] font-mono font-bold text-[#1b6b3c] shadow-[2px_2px_0_rgba(42,40,37,0.15)] flex items-center gap-1">
                <Wifi className="w-3 h-3" />
                Live FastAPI Backend (localhost:8000)
              </span>
            ) : datasetMode === 'real-static' ? (
              <span className="px-2 py-0.5 rounded-md bg-[#f3e8ff] border-2 border-[#2a2825] text-[11px] font-mono font-bold text-[#6b21a8] shadow-[2px_2px_0_rgba(42,40,37,0.15)] flex items-center gap-1">
                <Satellite className="w-3 h-3" />
                Real INSAT-3DR L1C SGP Observation (15 Aug 2024, 06:15 UTC)
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-md bg-[#fdf6dd] border-2 border-[#2a2825] text-[11px] font-mono font-bold text-[#9a3412] shadow-[2px_2px_0_rgba(42,40,37,0.15)]">
                Sample Educational Datasets
              </span>
            )}
            <h1 className="text-base md:text-lg font-black text-[#10508f] tracking-tight">
              INSAT-3D/3DR Product Explorer
            </h1>
          </div>
        </div>

        {/* Dataset Mode Pills + Live Backend Toggle */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {METEOROLOGICAL_EVENTS.map((ev) => {
            const active = !isLiveActive && datasetMode === 'sample' && ev.id === selectedEventId;
            return (
              <button
                key={ev.id}
                onClick={() => handleSelectEvent(ev.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border-2 ${
                  active
                    ? 'bg-[#10508f] text-white border-[#2a2825] shadow-[2px_2px_0_rgba(42,40,37,0.15)]'
                    : 'bg-[#faf8f2] text-[#1d1c19] border-[#b9b3a8] hover:border-[#2a2825]'
                }`}
              >
                {ev.title}
              </button>
            );
          })}

          <button
            onClick={handleSelectRealDataset}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border-2 flex items-center gap-1.5 ${
              !isLiveActive && datasetMode === 'real-static'
                ? 'bg-[#8a3c8f] text-white border-[#2a2825] shadow-[2px_2px_0_rgba(42,40,37,0.15)]'
                : 'bg-[#faf8f2] text-[#1d1c19] border-[#b9b3a8] hover:border-[#2a2825]'
            }`}
            title="Load static India-cropped Real INSAT-3DR L1C SGP snapshot (15 Aug 2024, 06:15 UTC)"
          >
            <Satellite className="w-3.5 h-3.5" />
            Real INSAT-3DR (15 Aug 2024 06:15 UTC)
          </button>

          <button
            onClick={() => setUseLiveBackend((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border-2 flex items-center gap-1.5 ${
              isLiveActive
                ? 'bg-[#1b6b3c] text-white border-[#2a2825] shadow-[2px_2px_0_rgba(42,40,37,0.15)]'
                : useLiveBackend && backendStatus === 'offline'
                ? 'bg-[#fef2f2] text-[#991b1b] border-[#dc2626]'
                : 'bg-[#eff1f4] text-[#1d1c19] border-[#2a2825] hover:bg-[#e2f3e7]'
            }`}
            title="Toggle connection to local FastAPI HDF5/NetCDF4 backend at http://localhost:8000"
          >
            {backendStatus === 'connecting' ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : isLiveActive ? (
              <Wifi className="w-3.5 h-3.5" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            <span>Connect Live FastAPI Backend (localhost:8000)</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Left Controls + Full-Height Interactive Map */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left Sidebar: Product/Channel Layers, Opacity & Pixel Inspector */}
        <aside className="w-full lg:w-80 xl:w-88 bg-[#faf8f2] border-b-2 lg:border-b-0 lg:border-r-2 border-[#2a2825] overflow-y-auto p-3.5 space-y-3.5 z-10">
          {/* Live Backend Granule Selector or Offline Fallback Notice */}
          {useLiveBackend && (
            <div
              className={`border-2 border-[#2a2825] rounded-xl p-2.5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] text-xs ${
                isLiveActive ? 'bg-[#e2f3e7]' : 'bg-[#fef2f2]'
              }`}
            >
              <div className="flex items-center justify-between font-bold mb-1">
                <span className="flex items-center gap-1.5 text-[#1d1c19]">
                  <Server className="w-3.5 h-3.5" />
                  {backendStatus === 'connecting'
                    ? 'Connecting to localhost:8000...'
                    : isLiveActive
                    ? 'FastAPI Backend Online'
                    : 'Backend Offline — Static Fallback'}
                </span>
                {backendStatus === 'offline' && (
                  <button
                    onClick={connectToBackend}
                    className="px-1.5 py-0.5 rounded bg-[#fffdf8] border border-[#2a2825] text-[10px] font-mono cursor-pointer hover:bg-[#fdf6dd]"
                  >
                    Retry
                  </button>
                )}
              </div>
              {isLiveActive && backendDatasets.length > 0 ? (
                <select
                  value={selectedBackendDatasetId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedBackendDatasetId(id);
                    void fetchBackendMetadata(id);
                  }}
                  className="w-full mt-1 px-2 py-1 rounded-lg bg-[#fffdf8] border border-[#2a2825] font-mono text-[11px] text-[#1d1c19]"
                >
                  {backendDatasets.map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.filename} ({(ds.size_bytes / (1024 * 1024)).toFixed(1)} MB)
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-[11px] text-[#53504a] leading-snug">
                  Start <code className="font-mono">uvicorn backend.main:app --port 8000</code> for live HDF5/NetCDF4 slicing; falling back to static datasets.
                </p>
              )}
              {backendSliceError && (
                <p className="mt-1 text-[11px] text-[#9a3412] font-medium">{backendSliceError}</p>
              )}
            </div>
          )}

          {/* Static Real INSAT-3DR Load Status */}
          {!isLiveActive && datasetMode === 'real-static' && realLoadState !== 'ready' && (
            <div className="bg-[#fdf6dd] border-2 border-[#2a2825] rounded-xl p-2.5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] text-xs">
              {realLoadState === 'loading' ? (
                <div className="flex items-center gap-2 font-bold text-[#10508f]">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Loading Real INSAT-3DR L1C SGP snapshot...
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-[#9a3412]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    Real INSAT-3DR snapshot unavailable
                  </div>
                  <p className="text-[11px] text-[#53504a] leading-snug">
                    {realLoadError || 'Could not load real_3rimg_15aug2024.json.'}
                  </p>
                  <button
                    onClick={() => {
                      setRealLoadState('idle');
                      void loadRealSnapshot();
                    }}
                    className="px-2 py-0.5 rounded bg-[#fffdf8] border border-[#2a2825] text-[10px] font-mono font-bold cursor-pointer hover:bg-[#eff1f4]"
                  >
                    Retry Load
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Product / Channel Layer Selector */}
          <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-xl p-3 shadow-[3px_3px_0_rgba(42,40,37,0.15)]">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#10508f]">
                <Layers className="w-3.5 h-3.5" />
                {isChannelMode ? 'INSAT-3DR L1C Channels' : 'INSAT Product Layer'}
              </div>
              <span className="text-[10px] font-mono text-[#53504a]">
                {isChannelMode ? '6 Channels' : '10 Products'}
              </span>
            </div>

            {isChannelMode ? (
              <div className="grid grid-cols-2 gap-1.5">
                {REAL_INSAT_CHANNELS.map((ch) => {
                  const isSelected = ch.id === selectedRealChannelId;
                  return (
                    <button
                      key={ch.id}
                      onClick={() => setSelectedRealChannelId(ch.id)}
                      className={`text-left px-2.5 py-1.5 rounded-lg border-2 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#f3e8ff] border-[#2a2825] text-[#6b21a8] shadow-[2px_2px_0_rgba(42,40,37,0.15)]'
                          : 'bg-[#faf8f2] border-[#b9b3a8] text-[#1d1c19] hover:border-[#2a2825]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-xs">{ch.shortName}</span>
                        <span className="text-[10px] font-mono text-[#53504a]">{ch.unit}</span>
                      </div>
                      <div className="text-[10px] text-[#53504a] truncate leading-tight mt-0.5">
                        {ch.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {INSAT_PRODUCTS.map((prod) => {
                  const isSelected = prod.id === selectedProductId;
                  return (
                    <button
                      key={prod.id}
                      onClick={() => setSelectedProductId(prod.id)}
                      className={`text-left px-2.5 py-1.5 rounded-lg border-2 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#e2f3e7] border-[#2a2825] text-[#1b6b3c] shadow-[2px_2px_0_rgba(42,40,37,0.15)]'
                          : 'bg-[#faf8f2] border-[#b9b3a8] text-[#1d1c19] hover:border-[#2a2825]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-xs">{prod.shortName}</span>
                        <span className="text-[10px] font-mono text-[#53504a]">{prod.unit}</span>
                      </div>
                      <div className="text-[10px] text-[#53504a] truncate leading-tight mt-0.5">
                        {prod.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Active Product/Channel Info + Opacity Slider */}
            <div className="mt-3 pt-2.5 border-t border-[#b9b3a8] space-y-2.5">
              <div className="text-[11px] text-[#53504a] leading-snug">
                <span className="font-mono font-bold text-[#1d1c19]">
                  {isChannelMode ? activeRealChannel.wavelength : activeProduct.wavelengthOrMethod}:
                </span>{' '}
                {isChannelMode ? activeRealChannel.description : activeProduct.description}
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-mono mb-1">
                  <span className="flex items-center gap-1 font-bold text-[#1d1c19]">
                    <SlidersHorizontal className="w-3 h-3" />
                    Layer Opacity
                  </span>
                  <span className="font-bold text-[#10508f]">{Math.round(opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.02}
                  value={opacity}
                  onChange={(e) => setOpacity(parseFloat(e.target.value))}
                  className="w-full accent-[#10508f] cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Pixel Inspector Card */}
          <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-xl p-3 shadow-[3px_3px_0_rgba(42,40,37,0.15)]">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#8a3c8f]">
                <Crosshair className="w-3.5 h-3.5" />
                Pixel Inspector
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#eff1f4] border border-[#b9b3a8] text-[#53504a]">
                {cursorCoords ? 'LIVE HOVER' : 'PINNED'}
              </span>
            </div>

            {inspectCoords ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between bg-[#faf8f2] border border-[#b9b3a8] rounded-lg px-2.5 py-1.5 font-mono text-xs">
                  <span className="flex items-center gap-1 text-[#53504a]">
                    <MapPin className="w-3 h-3 text-[#d6197f]" />
                    {inspectCoords.lat.toFixed(2)}°N, {inspectCoords.lon.toFixed(2)}°E
                  </span>
                  {!inSector && (
                    <span className="text-[10px] text-[#9a3412] font-bold">Outside Sector</span>
                  )}
                </div>

                {inSector && primaryInspection ? (
                  <>
                    <div className="bg-[#fdf6dd] border-2 border-[#2a2825] rounded-lg p-2.5 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] font-mono uppercase text-[#53504a]">
                          {isChannelMode ? activeRealChannel.name : activeProduct.name}
                        </div>
                        <div className="text-lg font-black font-mono text-[#1d1c19]">
                          {primaryInspection.formatted}
                        </div>
                        {primaryInspection.maskReason && (
                          <div className="text-[10px] text-[#9a3412] font-medium">
                            {primaryInspection.maskReason}
                          </div>
                        )}
                      </div>
                      <Sparkles className="w-5 h-5 text-[#d6197f] shrink-0" />
                    </div>

                    {/* Multi-channel quick readout */}
                    <div
                      className={`grid gap-1 pt-1 ${
                        multiChannelSnapshot.length === 6 ? 'grid-cols-3' : 'grid-cols-5'
                      }`}
                    >
                      {multiChannelSnapshot.map((item) => (
                        <div
                          key={item.id}
                          className="bg-[#faf8f2] border border-[#b9b3a8] rounded p-1 text-center"
                        >
                          <div className="text-[9px] font-mono font-bold text-[#53504a]">
                            {item.id}
                          </div>
                          <div className="text-[10px] font-mono font-bold text-[#1d1c19] truncate">
                            {item.formatted}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-[#53504a] py-2">
                    Move cursor inside active bounds ({activeBounds[0]}°E–{activeBounds[2]}°E,{' '}
                    {activeBounds[1]}°N–{activeBounds[3]}°N) to inspect physical values.
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-[#53504a]">Hover or click the map to inspect a pixel.</div>
            )}
          </div>

          {/* Active Dataset / Event Brief */}
          <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-xl p-3 shadow-[3px_3px_0_rgba(42,40,37,0.15)]">
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#1b6b3c] mb-1">
              <Info className="w-3.5 h-3.5" />
              {isLiveActive
                ? 'Live FastAPI Granule'
                : datasetMode === 'real-static'
                ? 'Real Observation Notes'
                : `Event Notes (${activeEvent.datasetBadge})`}
            </div>
            {isLiveActive ? (
              <>
                <div className="text-xs font-bold text-[#1d1c19] truncate">
                  {activeBackendDataset?.filename || selectedBackendDatasetId}
                </div>
                <p className="text-[11px] text-[#53504a] mt-1 leading-relaxed">
                  Streaming calibrated PNG slices and pixel telemetry directly from{' '}
                  <code className="font-mono">localhost:8000</code>.
                </p>
              </>
            ) : datasetMode === 'real-static' ? (
              <>
                <div className="text-xs font-bold text-[#1d1c19]">
                  Real INSAT-3DR L1C SGP Observation (15 Aug 2024, 06:15 UTC)
                </div>
                <p className="text-[11px] text-[#53504a] mt-1 leading-relaxed">
                  India-cropped (5°N–38°N, 66°E–98°E) 6-channel Imager Level-1C Standard
                  Geolocation Product from MOSDAC. Monsoon cloud bands and Tibetan Plateau
                  thermal contrast are visible in VIS, WV, and TIR-1/TIR-2.
                </p>
              </>
            ) : (
              <>
                <div className="text-xs font-bold text-[#1d1c19]">{activeEvent.subtitle}</div>
                <p className="text-[11px] text-[#53504a] mt-1 leading-relaxed">
                  {activeEvent.description}
                </p>
              </>
            )}
          </div>
        </aside>

        {/* Right Full-Screen Map Canvas + Floating Overlays */}
        <main className="flex-1 relative min-h-[380px]">
          <div ref={mapContainerRef} className="w-full h-full" />

          {/* Top-Left Floating Coordinate & Basemap Pill */}
          <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
            <div className="bg-[#fffdf8]/95 border-2 border-[#2a2825] rounded-lg px-2.5 py-1.5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] font-mono text-xs flex items-center gap-2">
              <span className="font-bold text-[#10508f]">CURSOR:</span>
              {cursorCoords ? (
                <span className="text-[#1d1c19] font-bold">
                  {cursorCoords.lat.toFixed(2)}°N, {cursorCoords.lon.toFixed(2)}°E
                </span>
              ) : (
                <span className="text-[#86817a]">Move over map</span>
              )}
            </div>

            <button
              onClick={handleResetIndiaView}
              className="bg-[#fffdf8]/95 hover:bg-[#fdf6dd] border-2 border-[#2a2825] rounded-lg px-2.5 py-1.5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] font-mono text-xs font-bold text-[#1d1c19] flex items-center gap-1 cursor-pointer"
              title="Reset view to India (78.9°E, 21.5°N)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              India View
            </button>

            <button
              onClick={() => setUseOsmTiles((v) => !v)}
              className={`border-2 border-[#2a2825] rounded-lg px-2.5 py-1.5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] font-mono text-xs font-bold flex items-center gap-1 cursor-pointer ${
                useOsmTiles
                  ? 'bg-[#1b6b3c] text-white'
                  : 'bg-[#fffdf8]/95 text-[#1d1c19] hover:bg-[#eff1f4]'
              }`}
              title="Toggle between offline Cartographic Paper basemap and OpenStreetMap tiles"
            >
              <Eye className="w-3.5 h-3.5" />
              {useOsmTiles ? 'Basemap: OSM' : 'Basemap: Paper (Offline)'}
            </button>
          </div>

          {/* Bottom-Right Legend Card */}
          <div className="absolute bottom-24 right-3 z-10 w-64 bg-[#fffdf8]/95 border-2 border-[#2a2825] rounded-xl p-2.5 shadow-[3px_3px_0_rgba(42,40,37,0.15)]">
            <div className="flex items-center justify-between text-xs font-bold mb-1.5">
              <span className="text-[#1d1c19]">
                {isChannelMode ? activeRealChannel.shortName : activeProduct.shortName} Legend
              </span>
              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#eff1f4] border border-[#b9b3a8] text-[#10508f]">
                {isChannelMode ? activeRealChannel.unit : activeProduct.unit}
              </span>
            </div>

            {activeIsDiscrete ? (
              <div className="grid grid-cols-2 gap-1.5">
                {activeLegendStops.map((stop) => (
                  <div key={stop.value} className="flex items-center gap-1.5 text-[11px] font-mono">
                    <span
                      className="w-3.5 h-3.5 rounded border border-[#2a2825] shrink-0"
                      style={{
                        backgroundColor: `rgba(${stop.color[0]}, ${stop.color[1]}, ${stop.color[2]}, ${
                          stop.color[3] === 0 ? 0.15 : 1
                        })`,
                      }}
                    />
                    <span className="truncate text-[#1d1c19]">{stop.label}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div>
                <div
                  className="h-3.5 w-full rounded border border-[#2a2825]"
                  style={{ background: gradientCss }}
                />
                <div className="flex justify-between mt-1 text-[10px] font-mono font-bold text-[#53504a]">
                  {activeLegendStops.map((s) => (
                    <span key={s.value}>{s.label}</span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Bar: Sample Time-Series Replay OR Real/Live Observation Strip */}
          {isChannelMode ? (
            <div className="absolute bottom-3 left-3 right-3 z-10 bg-[#fffdf8]/95 border-2 border-[#2a2825] rounded-xl px-3.5 py-2.5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isLiveActive ? (
                  <Wifi className="w-4 h-4 text-[#1b6b3c]" />
                ) : (
                  <Satellite className="w-4 h-4 text-[#8a3c8f]" />
                )}
                <span className="font-mono text-xs font-black text-[#1d1c19]">
                  {isLiveActive
                    ? `Live Granule: ${activeBackendDataset?.filename || selectedBackendDatasetId}`
                    : 'Real INSAT-3DR L1C SGP Observation (15 Aug 2024, 06:15 UTC)'}
                </span>
              </div>
              <span className="text-[11px] font-mono font-bold text-[#53504a]">
                {isLiveActive
                  ? `Sector ${activeBounds[1]}°N–${activeBounds[3]}°N, ${activeBounds[0]}°E–${activeBounds[2]}°E • Channel ${activeRealChannel.backendKey}`
                  : realSnapshot
                  ? `India Crop 5°N–38°N, 66°E–98°E • Grid ${realSnapshot.rows}×${realSnapshot.cols}`
                  : 'India Crop 5°N–38°N, 66°E–98°E'}
              </span>
            </div>
          ) : (
            <div className="absolute bottom-3 left-3 right-3 z-10 bg-[#fffdf8]/95 border-2 border-[#2a2825] rounded-xl px-3.5 py-2.5 shadow-[3px_3px_0_rgba(42,40,37,0.15)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsPlaying((p) => !p)}
                  className="px-2.5 py-1 rounded-lg bg-[#10508f] hover:bg-[#0c3e70] text-white border-2 border-[#2a2825] font-mono text-xs font-bold flex items-center gap-1 cursor-pointer shadow-[2px_2px_0_rgba(42,40,37,0.15)]"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIndex(
                      (prev) => (prev - 1 + activeEvent.frames.length) % activeEvent.frames.length
                    );
                  }}
                  className="p-1.5 rounded-lg bg-[#faf8f2] border-2 border-[#2a2825] hover:bg-[#eff1f4] cursor-pointer"
                  title="Previous time step"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIndex((prev) => (prev + 1) % activeEvent.frames.length);
                  }}
                  className="p-1.5 rounded-lg bg-[#faf8f2] border-2 border-[#2a2825] hover:bg-[#eff1f4] cursor-pointer"
                  title="Next time step"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>

                <div className="ml-1">
                  <span className="font-mono text-xs font-black text-[#1d1c19]">
                    {activeFrame.label}
                  </span>
                  <span className="hidden sm:inline text-xs text-[#53504a] ml-2">
                    — {activeFrame.summary}
                  </span>
                </div>
              </div>

              <span className="text-[11px] font-mono font-bold text-[#53504a]">
                {activeEvent.dateLabel} • Frame {frameIndex + 1}/{activeEvent.frames.length}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={activeEvent.frames.length - 1}
                step={1}
                value={frameIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setFrameIndex(parseInt(e.target.value, 10));
                }}
                className="flex-1 accent-[#d6197f] cursor-pointer"
              />
            </div>
          </div>
          )}
        </main>
      </div>
    </div>
  );
};
