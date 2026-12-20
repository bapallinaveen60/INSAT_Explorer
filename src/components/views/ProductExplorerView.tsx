import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as MapLibreMap,
  NavigationControl,
  type ImageSource,
  type MapMouseEvent,
  type GeoJSONSourceSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Crosshair,
  Eye,
  Info,
  Layers,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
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

const INDIA_CENTER: [number, number] = [78.9, 21.5];
const INDIA_ZOOM = 4.0;

const PRODUCT_COORDS: [
  [number, number],
  [number, number],
  [number, number],
  [number, number],
] = [
  [INDIA_SECTOR_BOUNDS[0], INDIA_SECTOR_BOUNDS[3]], // top-left
  [INDIA_SECTOR_BOUNDS[2], INDIA_SECTOR_BOUNDS[3]], // top-right
  [INDIA_SECTOR_BOUNDS[2], INDIA_SECTOR_BOUNDS[1]], // bottom-right
  [INDIA_SECTOR_BOUNDS[0], INDIA_SECTOR_BOUNDS[1]], // bottom-left
];

export const ProductExplorerView: React.FC = () => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapLoadedRef = useRef(false);

  const [selectedEventId, setSelectedEventId] = useState<EventId>('cyclone-bob');
  const [selectedProductId, setSelectedProductId] = useState<ProductId>('RAIN');
  const [frameIndex, setFrameIndex] = useState<number>(2);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [opacity, setOpacity] = useState<number>(0.84);
  const [useOsmTiles, setUseOsmTiles] = useState<boolean>(false);

  // Cursor & Pixel Inspector state
  const [cursorCoords, setCursorCoords] = useState<{ lon: number; lat: number } | null>(null);
  const [pinnedCoords, setPinnedCoords] = useState<{ lon: number; lat: number } | null>({
    lon: 85.8,
    lat: 15.8,
  });

  const activeEvent = useMemo(
    () => METEOROLOGICAL_EVENTS.find((e) => e.id === selectedEventId) || METEOROLOGICAL_EVENTS[0],
    [selectedEventId]
  );

  const activeProduct = useMemo(
    () => INSAT_PRODUCTS.find((p) => p.id === selectedProductId) || INSAT_PRODUCTS[0],
    [selectedProductId]
  );

  const activeFrame = activeEvent.frames[frameIndex] || activeEvent.frames[0];

  // Time-series playback loop
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % activeEvent.frames.length);
    }, 1400);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeEvent.frames.length]);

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
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update raster overlay when product, event, or frame changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const source = map.getSource('insat-product') as ImageSource | undefined;
    if (source && typeof source.updateImage === 'function') {
      const url = renderProductDataUrl(selectedProductId, selectedEventId, frameIndex);
      source.updateImage({
        url,
        coordinates: PRODUCT_COORDS,
      });
    }
  }, [selectedProductId, selectedEventId, frameIndex]);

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

  const handleResetIndiaView = () => {
    mapRef.current?.flyTo({
      center: INDIA_CENTER,
      zoom: INDIA_ZOOM,
      duration: 700,
    });
  };

  // Active inspection coordinate (live cursor if inside sector, otherwise pinned coordinate)
  const inspectCoords = cursorCoords || pinnedCoords;
  const inSector =
    inspectCoords &&
    inspectCoords.lon >= INDIA_SECTOR_BOUNDS[0] &&
    inspectCoords.lon <= INDIA_SECTOR_BOUNDS[2] &&
    inspectCoords.lat >= INDIA_SECTOR_BOUNDS[1] &&
    inspectCoords.lat <= INDIA_SECTOR_BOUNDS[3];

  const primaryInspection = useMemo(() => {
    if (!inspectCoords || !inSector) return null;
    return evaluateProductAt(
      selectedProductId,
      selectedEventId,
      frameIndex,
      inspectCoords.lon,
      inspectCoords.lat
    );
  }, [inspectCoords, inSector, selectedProductId, selectedEventId, frameIndex]);

  const multiChannelSnapshot = useMemo(() => {
    if (!inspectCoords || !inSector) return [];
    const compareIds: ProductId[] = ['TIR-1', 'RAIN', 'VIS', 'OLR', 'AOD'];
    return compareIds.map((pid) => ({
      id: pid,
      result: evaluateProductAt(pid, selectedEventId, frameIndex, inspectCoords.lon, inspectCoords.lat),
    }));
  }, [inspectCoords, inSector, selectedEventId, frameIndex]);

  const gradientCss = useMemo(() => {
    if (activeProduct.isDiscrete) return '';
    const stops = activeProduct.stops;
    const min = stops[0].value;
    const max = stops[stops.length - 1].value;
    const parts = stops.map((s) => {
      const pct = ((s.value - min) / (max - min || 1)) * 100;
      const [r, g, b, a] = s.color;
      return `rgba(${r}, ${g}, ${b}, ${Math.max(0.2, a / 255).toFixed(2)}) ${pct.toFixed(1)}%`;
    });
    return `linear-gradient(to right, ${parts.join(', ')})`;
  }, [activeProduct]);

  return (
    <div className="h-[calc(100vh-66px)] min-h-[640px] w-full bg-[#faf8f2] text-[#1d1c19] flex flex-col overflow-hidden">
      {/* Top Educational Banner + Event Selector Strip */}
      <div className="bg-[#fffdf8] border-b-2 border-[#2a2825] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-[#fdf6dd] border-2 border-[#2a2825] text-[11px] font-mono font-bold text-[#9a3412] shadow-[2px_2px_0_rgba(42,40,37,0.15)]">
              Sample Educational Datasets
            </span>
            <h1 className="text-base md:text-lg font-black text-[#10508f] tracking-tight">
              INSAT-3D/3DR Product Explorer
            </h1>
          </div>
          <span className="hidden md:inline text-xs text-[#53504a] font-medium">
            Click anywhere on the India sector to inspect multi-spectral retrievals
          </span>
        </div>

        {/* Event Switcher Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {METEOROLOGICAL_EVENTS.map((ev) => {
            const active = ev.id === selectedEventId;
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
        </div>
      </div>

      {/* Main Split Workspace: Left Controls + Full-Height Interactive Map */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left Sidebar: Product Layers, Opacity & Pixel Inspector */}
        <aside className="w-full lg:w-80 xl:w-88 bg-[#faf8f2] border-b-2 lg:border-b-0 lg:border-r-2 border-[#2a2825] overflow-y-auto p-3.5 space-y-3.5 z-10">
          {/* Product Layer Selector */}
          <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-xl p-3 shadow-[3px_3px_0_rgba(42,40,37,0.15)]">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#10508f]">
                <Layers className="w-3.5 h-3.5" />
                INSAT Product Layer
              </div>
              <span className="text-[10px] font-mono text-[#53504a]">10 Products</span>
            </div>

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

            {/* Active Product Info + Opacity Slider */}
            <div className="mt-3 pt-2.5 border-t border-[#b9b3a8] space-y-2.5">
              <div className="text-[11px] text-[#53504a] leading-snug">
                <span className="font-mono font-bold text-[#1d1c19]">{activeProduct.wavelengthOrMethod}:</span>{' '}
                {activeProduct.description}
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
                          {activeProduct.name}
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
                    <div className="grid grid-cols-5 gap-1 pt-1">
                      {multiChannelSnapshot.map((item) => (
                        <div
                          key={item.id}
                          className="bg-[#faf8f2] border border-[#b9b3a8] rounded p-1 text-center"
                        >
                          <div className="text-[9px] font-mono font-bold text-[#53504a]">
                            {item.id}
                          </div>
                          <div className="text-[10px] font-mono font-bold text-[#1d1c19] truncate">
                            {item.result.value === null
                              ? 'Mask'
                              : item.result.formatted.split(' ')[0]}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-[#53504a] py-2">
                    Move cursor over India (62°E–100°E, 2°N–38°N) to inspect physical values.
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-[#53504a]">Hover or click the map to inspect a pixel.</div>
            )}
          </div>

          {/* Active Event Brief */}
          <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-xl p-3 shadow-[3px_3px_0_rgba(42,40,37,0.15)]">
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#1b6b3c] mb-1">
              <Info className="w-3.5 h-3.5" />
              Event Notes ({activeEvent.datasetBadge})
            </div>
            <div className="text-xs font-bold text-[#1d1c19]">{activeEvent.subtitle}</div>
            <p className="text-[11px] text-[#53504a] mt-1 leading-relaxed">
              {activeEvent.description}
            </p>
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

          {/* Top-Right Legend Card (below MapLibre nav controls) */}
          <div className="absolute bottom-24 right-3 z-10 w-64 bg-[#fffdf8]/95 border-2 border-[#2a2825] rounded-xl p-2.5 shadow-[3px_3px_0_rgba(42,40,37,0.15)]">
            <div className="flex items-center justify-between text-xs font-bold mb-1.5">
              <span className="text-[#1d1c19]">{activeProduct.shortName} Legend</span>
              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#eff1f4] border border-[#b9b3a8] text-[#10508f]">
                {activeProduct.unit}
              </span>
            </div>

            {activeProduct.isDiscrete ? (
              <div className="grid grid-cols-2 gap-1.5">
                {activeProduct.stops.map((stop) => (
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
                  {activeProduct.stops.map((s) => (
                    <span key={s.value}>{s.label}</span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Time-Series Replay Bar */}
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
        </main>
      </div>
    </div>
  );
};
