import React, { useState, useEffect, useCallback } from 'react';
import {
  Terminal,
  Copy,
  Check,
  FileCode,
  AlertTriangle,
  Server,
  Wifi,
  WifiOff,
  Crosshair,
  RefreshCw,
} from 'lucide-react';

interface BackendDataset {
  id: string;
  filename: string;
  size_bytes: number;
  is_sample: boolean;
}

interface ChannelTelemetry {
  raw: number;
  value: number | null;
  units: string;
  masked: boolean;
}

interface PixelTelemetryResponse {
  requested: { lat: number; lon: number };
  matched: {
    lat: number;
    lon: number;
    row: number;
    col: number;
    distance_deg: number;
  };
  channels: Record<string, ChannelTelemetry>;
  quality: {
    raw_mask: number | null;
    flags: Record<string, boolean>;
    active: string[];
  };
}

const BACKEND_BASE_URL = 'http://localhost:8000';

const PRESET_LOCATIONS = [
  { label: 'BoB Cyclone Eyewall (16.5°N, 86.5°E)', lat: 16.5, lon: 86.5 },
  { label: 'Mumbai Coast (19.0°N, 72.8°E)', lat: 19.0, lon: 72.8 },
  { label: 'Delhi / IGP (28.6°N, 77.2°E)', lat: 28.6, lon: 77.2 },
];

/** Deterministic educational fallback matching the sample cyclone granule */
function computeEducationalSamplePixel(lat: number, lon: number): PixelTelemetryResponse {
  const cyLat = 16.5;
  const cyLon = 86.5;
  const rDeg = Math.hypot(lat - cyLat, lon - cyLon);
  const theta = Math.atan2(lat - cyLat, lon - cyLon);
  const spiral = 0.5 + 0.5 * Math.cos(3.0 * theta - 1.4 * rDeg);
  const eyewall = Math.exp(-((rDeg - 1.4) ** 2) / 1.8);
  const outerConv = Math.exp(-(rDeg ** 2) / 28.0) * (0.45 + 0.55 * spiral);
  const cloudIntensity = Math.min(1, Math.max(0, 0.95 * eyewall + 0.75 * outerConv));

  const isLand =
    lat > 22.0 ||
    (lon < 80.5 && lat > 8.5 && lon > 68.5) ||
    (lon >= 80.5 && lat > 16.0 + 0.6 * (lon - 80.5));

  const surfaceTb = isLand ? 304.0 - 0.35 * (lat - 15.0) : 299.0 - 0.1 * lat;
  const tir1Tb = Number(Math.min(320, Math.max(190, surfaceTb - cloudIntensity * 105.0)).toFixed(2));
  const tir2Tb = Number(
    Math.min(320, Math.max(188, tir1Tb - (isLand ? 0.8 : 1.8) * (1 - 0.5 * cloudIntensity))).toFixed(2)
  );
  const wvTb = Number(
    Math.min(265, Math.max(195, 252.0 - cloudIntensity * 55.0 - 0.25 * Math.abs(lat - 15.0))).toFixed(2)
  );
  const mirTb = Number(
    Math.min(325, Math.max(205, tir1Tb + (cloudIntensity > 0.3 ? 14.0 : 6.0))).toFixed(2)
  );
  const visPct = Number(
    Math.min(98, Math.max(2, (isLand ? 22.0 : 8.0) + cloudIntensity * 78.0)).toFixed(2)
  );

  const hasRain = cloudIntensity > 0.28;
  const rainVal = hasRain ? Number((48.0 * cloudIntensity ** 2.2).toFixed(2)) : null;

  const row = Math.min(255, Math.max(0, Math.round(((38.0 - lat) / 38.0) * 255)));
  const col = Math.min(255, Math.max(0, Math.round(((lon - 60.0) / 40.0) * 255)));

  const isCloudy = cloudIntensity > 0.25;
  const rawMask = 0x01 | (isCloudy ? 0x02 : 0) | (isLand ? 0x04 : 0);
  const active: string[] = ['valid_pixel'];
  if (isCloudy) active.push('cloud_contaminated');
  if (isLand) active.push('land_surface');

  return {
    requested: { lat, lon },
    matched: {
      lat: Number(lat.toFixed(4)),
      lon: Number(lon.toFixed(4)),
      row,
      col,
      distance_deg: 0,
    },
    channels: {
      IMG_TIR1: { raw: Math.round(((330 - tir1Tb) / 150) * 1023), value: tir1Tb, units: 'K', masked: false },
      IMG_TIR2: { raw: Math.round(((330 - tir2Tb) / 150) * 1023), value: tir2Tb, units: 'K', masked: false },
      IMG_WV: { raw: Math.round(((275 - wvTb) / 90) * 1023), value: wvTb, units: 'K', masked: false },
      IMG_MIR: { raw: Math.round(((330 - mirTb) / 150) * 1023), value: mirTb, units: 'K', masked: false },
      IMG_VIS: { raw: Math.round((visPct / 100) * 1023), value: visPct, units: '%', masked: false },
      HEM_RainRate: {
        raw: hasRain && rainVal !== null ? rainVal : -999.0,
        value: rainVal,
        units: 'mm/h',
        masked: !hasRain,
      },
    },
    quality: {
      raw_mask: rawMask,
      flags: {
        valid_pixel: true,
        cloud_contaminated: isCloudy,
        land_surface: isLand,
        solar_glint_or_daytime_mir: false,
        high_zenith_angle: false,
        sensor_saturation: false,
      },
      active,
    },
  };
}

export const DataStudioInspector: React.FC = () => {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  // Live FastAPI Backend state
  const [useLiveBackend, setUseLiveBackend] = useState<boolean>(false);
  const [backendStatus, setBackendStatus] = useState<'idle' | 'connecting' | 'online' | 'offline'>('idle');
  const [datasets, setDatasets] = useState<BackendDataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [latInput, setLatInput] = useState<string>('16.5');
  const [lonInput, setLonInput] = useState<string>('86.5');
  const [pixelData, setPixelData] = useState<PixelTelemetryResponse>(() =>
    computeEducationalSamplePixel(16.5, 86.5)
  );
  const [pixelSource, setPixelSource] = useState<'sample' | 'live'>('sample');
  const [isLoadingPixel, setIsLoadingPixel] = useState<boolean>(false);

  const inspectPixelFromBackendOrFallback = useCallback(
    async (lat: number, lon: number, datasetId: string, liveEnabled: boolean) => {
      if (!liveEnabled || !datasetId) {
        setPixelData(computeEducationalSamplePixel(lat, lon));
        setPixelSource('sample');
        return;
      }

      setIsLoadingPixel(true);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch(
          `${BACKEND_BASE_URL}/api/dataset/${encodeURIComponent(datasetId)}/pixel?lat=${lat}&lon=${lon}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: PixelTelemetryResponse = await res.json();
        setPixelData(data);
        setPixelSource('live');
        setBackendStatus('online');
      } catch {
        setBackendStatus('offline');
        setPixelData(computeEducationalSamplePixel(lat, lon));
        setPixelSource('sample');
      } finally {
        clearTimeout(timeout);
        setIsLoadingPixel(false);
      }
    },
    []
  );

  const connectToBackend = useCallback(async () => {
    setBackendStatus('connecting');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(`${BACKEND_BASE_URL}/api/datasets`, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const list: BackendDataset[] = json.datasets || [];
      setDatasets(list);
      if (list.length > 0) {
        const activeId = list[0].id;
        setSelectedDatasetId(activeId);
        setBackendStatus('online');
        const lat = parseFloat(latInput) || 16.5;
        const lon = parseFloat(lonInput) || 86.5;
        await inspectPixelFromBackendOrFallback(lat, lon, activeId, true);
      } else {
        setBackendStatus('offline');
        setPixelSource('sample');
      }
    } catch {
      setBackendStatus('offline');
      setDatasets([]);
      setSelectedDatasetId('');
      const lat = parseFloat(latInput) || 16.5;
      const lon = parseFloat(lonInput) || 86.5;
      setPixelData(computeEducationalSamplePixel(lat, lon));
      setPixelSource('sample');
    } finally {
      clearTimeout(timeout);
    }
  }, [inspectPixelFromBackendOrFallback, latInput, lonInput]);

  useEffect(() => {
    if (useLiveBackend) {
      connectToBackend();
    } else {
      setBackendStatus('idle');
      const lat = parseFloat(latInput) || 16.5;
      const lon = parseFloat(lonInput) || 86.5;
      setPixelData(computeEducationalSamplePixel(lat, lon));
      setPixelSource('sample');
    }
  }, [useLiveBackend]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleInspectClick = () => {
    const lat = Math.min(90, Math.max(-90, parseFloat(latInput) || 16.5));
    const lon = Math.min(180, Math.max(-180, parseFloat(lonInput) || 86.5));
    inspectPixelFromBackendOrFallback(lat, lon, selectedDatasetId, useLiveBackend && backendStatus === 'online');
  };

  const handlePresetClick = (lat: number, lon: number) => {
    setLatInput(String(lat));
    setLonInput(String(lon));
    inspectPixelFromBackendOrFallback(lat, lon, selectedDatasetId, useLiveBackend && backendStatus === 'online');
  };

  const pythonSnippets = [
    {
      title: '1. Reading INSAT-3D HDF5 Granule with h5py (Avoiding -999.0 Trap)',
      code: `import h5py
import numpy as np
import matplotlib.pyplot as plt

# Open the INSAT-3D Level-2B or Level-1B HDF5 Granule
filename = "3DIMG_08NOV2026_0900_L2B_HEM.h5"
with h5py.File(filename, "r") as f:
    # Inspect top-level groups
    print("HDF5 Keys:", list(f.keys()))
    
    # Extract Coordinates and Rain Rate
    lat = f["Latitude"][:]       # (n_lines, n_pixels)
    lon = f["Longitude"][:]
    rain = f["HEM_RainRate"][:]  # Rain rate in mm/h
    
    # TRAP #1: Mask the -999.0 fill values before computing statistics!
    # Otherwise your average rain rate will be negative infinity!
    rain = np.where(rain < 0, np.nan, rain)

print(f"Valid Pixels: {np.count_nonzero(~np.isnan(rain))}")
print(f"Max Rain Rate: {np.nanmax(rain):.1f} mm/h")`
    },
    {
      title: '2. Calibrated Gray Counts to Brightness Temperature Inversion',
      code: `import h5py
import numpy as np

# Convert 10-bit raw counts (0-1023) to Brightness Temperature using LUT
with h5py.File("3DIMG_08NOV2026_0900_L1B_STD.h5", "r") as f:
    raw_counts = f["IMG_TIR1"][:]  # 10.8 um raw counts
    calib_lut = f["CALIBRATION/TIR1_TEMP_LUT"][:] # Lookup table

    # Invert counts to Kelvins
    tb_108 = calib_lut[raw_counts]
    
    # Mask saturated pixels (count >= 1023)
    tb_108 = np.where(raw_counts >= 1023, np.nan, tb_108)

print(f"Mean Scene Tb: {np.nanmean(tb_108):.1f} K")`
    },
    {
      title: '3. Calculating Operational Cloud Mask & Confusion Matrix',
      code: `import numpy as np

def insat_cloud_mask(bt11, bt_max, is_ocean):
    """
    Implements ISRO ATBD Chapter 2 Cloud Mask Decision Rules
    """
    diff = bt_max - bt11
    cloud_flag = np.zeros_like(bt11, dtype=int)
    
    # Over Land: threshold > 12 K
    cloud_flag[(~is_ocean) & (diff > 12.0)] = 1
    # Over Ocean: threshold > 6 K
    cloud_flag[is_ocean & (diff > 6.0)] = 1
    
    # High confidence clear sky: |diff| < 2 K
    cloud_flag[np.abs(diff) < 2.0] = 0
    
    return cloud_flag`
    }
  ];

  const handleCopy = (code: string, index: number) => {
    navigator.clipboard.writeText(code);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-2xl p-5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] my-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between border-b-2 border-[#b9b3a8]/60 pb-3 mb-4 gap-2">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-md bg-[#8a3c8f] text-white text-xs font-mono font-bold uppercase tracking-wider border border-[#2a2825]">
            Now You Try It
          </span>
          <h4 className="text-sm md:text-base font-black text-[#1d1c19] flex items-center gap-1.5 font-mono">
            <Terminal className="w-4 h-4 text-[#8a3c8f]" />
            Data Studio: Real MOSDAC HDF5 Ingestion & Python Pipelines
          </h4>
        </div>
        <span className="text-xs font-mono text-[#16a34a] font-bold bg-[#e2f3e7] px-2 py-0.5 rounded border border-[#16a34a]/40">
          Validated on Python 3.10+ / h5py 3.8+
        </span>
      </div>

      {/* Live FastAPI Backend Toggle & Pixel Inspector */}
      <div className="mb-5 p-4 bg-[#faf8f2] border-2 border-[#2a2825] rounded-xl shadow-[2px_2px_0_rgba(42,40,37,0.1)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-[#10508f]" />
            <span className="text-xs font-mono font-black uppercase tracking-wider text-[#10508f]">
              Live HDF5 / NetCDF4 Pixel Inspector
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-bold border ${
                pixelSource === 'live'
                  ? 'bg-[#e2f3e7] text-[#15803d] border-[#16a34a]/50'
                  : 'bg-[#fdf6dd] text-[#b45309] border-[#b45309]/40'
              }`}
            >
              {pixelSource === 'live' ? (
                <>
                  <Wifi className="w-3 h-3" /> Live FastAPI ({BACKEND_BASE_URL})
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3" /> Sample Educational Dataset
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUseLiveBackend((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border-2 border-[#2a2825] shadow-[2px_2px_0_#2a2825] transition-all cursor-pointer ${
                useLiveBackend
                  ? 'bg-[#10508f] text-white'
                  : 'bg-white text-[#1d1c19] hover:bg-[#f4f1ea]'
              }`}
            >
              {useLiveBackend
                ? 'Live FastAPI Backend: ON'
                : 'Connect Live FastAPI Backend (localhost:8000)'}
            </button>
            {useLiveBackend && (
              <button
                type="button"
                onClick={connectToBackend}
                title="Retry connection to localhost:8000"
                className="p-1.5 rounded-lg bg-white hover:bg-[#f4f1ea] border-2 border-[#2a2825] shadow-[1px_1px_0_#2a2825] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#1d1c19] ${backendStatus === 'connecting' ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {useLiveBackend && backendStatus === 'offline' && (
          <div className="text-xs font-mono text-[#b45309] bg-[#fdf6dd] border border-[#b45309]/40 rounded-lg px-3 py-2">
            Backend offline at <code className="font-bold">{BACKEND_BASE_URL}</code> — gracefully using built-in
            Sample Educational Dataset. Start the local server with{' '}
            <code className="bg-white px-1.5 py-0.5 rounded border border-[#b45309]/30">
              cd backend && uvicorn main:app --reload
            </code>
            .
          </div>
        )}

        {useLiveBackend && backendStatus === 'online' && datasets.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <label htmlFor="dataset-select" className="font-bold text-[#53504a]">
              Granule:
            </label>
            <select
              id="dataset-select"
              value={selectedDatasetId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedDatasetId(nextId);
                inspectPixelFromBackendOrFallback(
                  parseFloat(latInput) || 16.5,
                  parseFloat(lonInput) || 86.5,
                  nextId,
                  true
                );
              }}
              className="px-2.5 py-1 rounded-md bg-white border-2 border-[#2a2825] text-[#1d1c19] font-mono text-xs"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.filename} ({(ds.size_bytes / 1024).toFixed(1)} KB)
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Lat/Lon Controls & Presets */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <div className="flex items-center gap-1.5 text-xs font-mono">
            <span className="font-bold text-[#53504a]">Lat (°N):</span>
            <input
              type="number"
              step="0.1"
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
              className="w-20 px-2 py-1 rounded border-2 border-[#2a2825] bg-white text-xs font-mono"
            />
          </div>
          <div className="flex items-center gap-1.5 text-xs font-mono">
            <span className="font-bold text-[#53504a]">Lon (°E):</span>
            <input
              type="number"
              step="0.1"
              value={lonInput}
              onChange={(e) => setLonInput(e.target.value)}
              className="w-20 px-2 py-1 rounded border-2 border-[#2a2825] bg-white text-xs font-mono"
            />
          </div>
          <button
            type="button"
            onClick={handleInspectClick}
            disabled={isLoadingPixel}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#8a3c8f] text-white text-xs font-mono font-bold border border-[#2a2825] shadow-[1px_1px_0_#2a2825] cursor-pointer disabled:opacity-60"
          >
            <Crosshair className="w-3.5 h-3.5" />
            {isLoadingPixel ? 'Querying...' : 'Inspect Pixel'}
          </button>

          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            {PRESET_LOCATIONS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handlePresetClick(preset.lat, preset.lon)}
                className="px-2 py-1 rounded bg-white hover:bg-[#f4f1ea] border border-[#2a2825]/60 text-[11px] font-mono text-[#1d1c19] cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Pixel Telemetry Output */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
          {Object.entries(pixelData.channels).map(([chName, info]) => (
            <div
              key={chName}
              className="p-2 bg-white border-2 border-[#2a2825] rounded-lg flex flex-col justify-between"
            >
              <span className="text-[11px] font-mono font-bold text-[#10508f]">{chName}</span>
              <div className="text-sm font-mono font-black text-[#1d1c19] mt-0.5">
                {info.masked || info.value === null ? (
                  <span className="text-[#e11d48] text-xs">MASKED (-999)</span>
                ) : (
                  <>
                    {info.value} <span className="text-[11px] font-normal text-[#53504a]">{info.units}</span>
                  </>
                )}
              </div>
              <span className="text-[10px] font-mono text-[#53504a]">raw: {info.raw}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#53504a] pt-1">
          <span>
            Matched Grid Index: [{pixelData.matched.row}, {pixelData.matched.col}] ({pixelData.matched.lat}°N,{' '}
            {pixelData.matched.lon}°E)
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-[#1d1c19]">Quality Flags:</span>
            {pixelData.quality.active.map((flag) => (
              <span
                key={flag}
                className="px-1.5 py-0.5 rounded bg-[#e2f3e7] text-[#15803d] border border-[#16a34a]/40"
              >
                {flag}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Six Common Satellite Data Traps */}
      <div className="mb-5 p-4 bg-[#fdf6dd] border-2 border-[#2a2825] rounded-xl space-y-2 shadow-[2px_2px_0_rgba(42,40,37,0.1)]">
        <div className="flex items-center gap-2 text-[#b45309] text-xs font-mono font-black uppercase tracking-wider">
          <AlertTriangle className="w-4 h-4 text-[#b45309]" />
          <span>The Six HDF5 Traps in Real INSAT Data</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs text-[#1d1c19]">
          <div className="p-2.5 bg-white rounded-lg border-2 border-[#2a2825]">
            <strong className="text-[#e11d48] font-mono font-bold block mb-0.5">1. Fill Value -999.0:</strong>
            Missing values are -999.0, not NaN. Must mask with <code className="bg-[#f4f1ea] px-1 rounded text-[#10508f]">np.where(arr &lt; 0, np.nan, arr)</code>.
          </div>
          <div className="p-2.5 bg-white rounded-lg border-2 border-[#2a2825]">
            <strong className="text-[#e11d48] font-mono font-bold block mb-0.5">2. 10-bit Saturation:</strong>
            Sensor saturation occurs at count 1023 (or 0). Mask before inverting to Kelvin.
          </div>
          <div className="p-2.5 bg-white rounded-lg border-2 border-[#2a2825]">
            <strong className="text-[#e11d48] font-mono font-bold block mb-0.5">3. Zenith Slant Angle:</strong>
            Edge-of-disk pixels look through thicker atmosphere (sec θ path).
          </div>
          <div className="p-2.5 bg-white rounded-lg border-2 border-[#2a2825]">
            <strong className="text-[#e11d48] font-mono font-bold block mb-0.5">4. Bitwise Flag Masks:</strong>
            Quality flags encode bitmasks: test with <code className="bg-[#f4f1ea] px-1 rounded text-[#10508f]">(flag & 0x01)</code>, not <code className="bg-[#f4f1ea] px-1 rounded text-[#10508f]">== 1</code>.
          </div>
          <div className="p-2.5 bg-white rounded-lg border-2 border-[#2a2825]">
            <strong className="text-[#e11d48] font-mono font-bold block mb-0.5">5. Spatial Resolution Mismatch:</strong>
            VIS is 1 km, TIR is 4 km, WV is 8 km! Always resample before differencing.
          </div>
          <div className="p-2.5 bg-white rounded-lg border-2 border-[#2a2825]">
            <strong className="text-[#e11d48] font-mono font-bold block mb-0.5">6. Solar Contamination:</strong>
            3.9 µm MIR channel has daytime solar reflection. Cannot use simple thermal inversion!
          </div>
        </div>
      </div>

      {/* Code Snippets Accordion */}
      <div className="space-y-4">
        {pythonSnippets.map((item, idx) => (
          <div key={idx} className="bg-white border-2 border-[#2a2825] rounded-xl overflow-hidden shadow-[2px_2px_0_rgba(42,40,37,0.1)]">
            <div className="flex justify-between items-center px-4 py-2.5 bg-[#f4f1ea] border-b-2 border-[#2a2825]">
              <span className="text-xs font-mono font-bold text-[#10508f] flex items-center gap-2">
                <FileCode className="w-4 h-4 text-[#10508f]" />
                {item.title}
              </span>
              <button
                onClick={() => handleCopy(item.code, idx)}
                className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-white hover:bg-[#faf8f2] text-xs font-mono font-bold text-[#1d1c19] border border-[#2a2825] shadow-[1px_1px_0_#2a2825] transition-all cursor-pointer"
              >
                {copiedIndex === idx ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#16a34a]" />
                    <span className="text-[#16a34a]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#53504a]" />
                    <span>Copy Python</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 text-xs font-mono text-[#1d1c19] bg-[#faf8f2] overflow-x-auto leading-relaxed border-t border-[#b9b3a8]/40">
              <code>{item.code}</code>
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
};
