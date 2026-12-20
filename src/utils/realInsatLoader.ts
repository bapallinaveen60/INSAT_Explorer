import { ColorStop, interpolateStops } from '../data/sampleProducts';

export type RealChannelId = 'VIS' | 'SWIR' | 'MIR' | 'WV' | 'TIR-1' | 'TIR-2';

export type RealJsonChannelKey = 'vis' | 'swir' | 'mir' | 'wv' | 'tir1' | 'tir2';

export interface RealChannelDefinition {
  id: RealChannelId;
  jsonKey: RealJsonChannelKey;
  backendKey: string;
  backendCmap: 'thermal' | 'vis' | 'rain';
  name: string;
  shortName: string;
  wavelength: string;
  unit: string;
  min: number;
  max: number;
  description: string;
  stops: ColorStop[];
}

export const REAL_INSAT_CHANNELS: RealChannelDefinition[] = [
  {
    id: 'VIS',
    jsonKey: 'vis',
    backendKey: 'IMG_VIS',
    backendCmap: 'vis',
    name: 'Visible Reflectance',
    shortName: 'VIS',
    wavelength: '0.55–0.75 µm',
    unit: '%',
    min: 0,
    max: 100,
    description: 'Daytime solar albedo from 3RIMG L1C; bright white indicates thick monsoon clouds.',
    stops: [
      { value: 0, color: [15, 23, 42, 0], label: '0%' },
      { value: 15, color: [100, 116, 139, 95], label: '15%' },
      { value: 40, color: [203, 213, 225, 185], label: '40%' },
      { value: 70, color: [241, 245, 249, 225], label: '70%' },
      { value: 100, color: [255, 255, 255, 245], label: '100%' },
    ],
  },
  {
    id: 'SWIR',
    jsonKey: 'swir',
    backendKey: 'IMG_SWIR',
    backendCmap: 'vis',
    name: 'Shortwave Infrared',
    shortName: 'SWIR',
    wavelength: '1.55–1.70 µm',
    unit: 'DN/Refl',
    min: 0,
    max: 100,
    description: 'Separates ice-topped clouds & snow (low SWIR) from liquid water clouds (high SWIR).',
    stops: [
      { value: 0, color: [15, 23, 42, 20], label: '0' },
      { value: 20, color: [56, 189, 248, 135], label: '20' },
      { value: 45, color: [16, 185, 129, 175], label: '45' },
      { value: 75, color: [250, 204, 21, 215], label: '75' },
      { value: 100, color: [255, 255, 255, 240], label: '100' },
    ],
  },
  {
    id: 'MIR',
    jsonKey: 'mir',
    backendKey: 'IMG_MIR',
    backendCmap: 'thermal',
    name: 'Mid-Wave Infrared (BT)',
    shortName: 'MIR',
    wavelength: '3.80–4.00 µm',
    unit: 'K',
    min: 200,
    max: 325,
    description: '3.9 µm thermal + daytime solar reflection; sensitive to low stratus, fog, and hotspots.',
    stops: [
      { value: 200, color: [190, 24, 93, 235], label: '200 K' },
      { value: 230, color: [239, 68, 68, 220], label: '230 K' },
      { value: 260, color: [245, 158, 11, 195], label: '260 K' },
      { value: 290, color: [56, 189, 248, 145], label: '290 K' },
      { value: 325, color: [30, 41, 59, 95], label: '325 K' },
    ],
  },
  {
    id: 'WV',
    jsonKey: 'wv',
    backendKey: 'IMG_WV',
    backendCmap: 'thermal',
    name: 'Water Vapor (BT)',
    shortName: 'WV',
    wavelength: '6.50–7.10 µm',
    unit: 'K',
    min: 205,
    max: 265,
    description: 'Upper-tropospheric moisture; cold values mark deep monsoon plumes and convective shields.',
    stops: [
      { value: 205, color: [248, 250, 252, 235], label: '205 K' },
      { value: 220, color: [34, 211, 238, 215], label: '220 K' },
      { value: 235, color: [37, 99, 235, 190], label: '235 K' },
      { value: 250, color: [67, 56, 202, 160], label: '250 K' },
      { value: 265, color: [30, 27, 75, 140], label: '265 K' },
    ],
  },
  {
    id: 'TIR-1',
    jsonKey: 'tir1',
    backendKey: 'IMG_TIR1',
    backendCmap: 'thermal',
    name: 'Thermal Infrared 1 (BT)',
    shortName: 'TIR-1',
    wavelength: '10.3–11.3 µm',
    unit: 'K',
    min: 190,
    max: 315,
    description: '10.8 µm atmospheric window brightness temperature; deep convective tops drop below 210 K.',
    stops: [
      { value: 190, color: [190, 24, 93, 240], label: '190 K' },
      { value: 210, color: [239, 68, 68, 230], label: '210 K' },
      { value: 235, color: [245, 158, 11, 210], label: '235 K' },
      { value: 260, color: [56, 189, 248, 175], label: '260 K' },
      { value: 285, color: [148, 163, 184, 110], label: '285 K' },
      { value: 315, color: [51, 65, 85, 70], label: '315 K' },
    ],
  },
  {
    id: 'TIR-2',
    jsonKey: 'tir2',
    backendKey: 'IMG_TIR2',
    backendCmap: 'thermal',
    name: 'Thermal Infrared 2 (BT)',
    shortName: 'TIR-2',
    wavelength: '11.5–12.5 µm',
    unit: 'K',
    min: 190,
    max: 315,
    description: '12.0 µm split-window partner to TIR-1; BT11 − BT12 reveals boundary-layer water vapor & dust.',
    stops: [
      { value: 190, color: [190, 24, 93, 240], label: '190 K' },
      { value: 210, color: [239, 68, 68, 230], label: '210 K' },
      { value: 235, color: [245, 158, 11, 210], label: '235 K' },
      { value: 260, color: [56, 189, 248, 175], label: '260 K' },
      { value: 285, color: [148, 163, 184, 110], label: '285 K' },
      { value: 315, color: [51, 65, 85, 70], label: '315 K' },
    ],
  },
];

export type RawChannelArray = (number | null)[][] | (number | null)[];

export interface RealInsatSnapshotJson {
  bounds: [number, number, number, number]; // [lonMin, latMin, lonMax, latMax]
  shape: [number, number]; // [rows, cols]
  channels: Partial<Record<RealJsonChannelKey, RawChannelArray>>;
  metadata?: {
    title?: string;
    satellite?: string;
    product?: string;
    timestamp?: string;
    [key: string]: unknown;
  };
  stats?: Record<string, unknown>;
}

export interface NormalizedRealSnapshot {
  bounds: [number, number, number, number];
  rows: number;
  cols: number;
  grids: Partial<Record<RealJsonChannelKey, Float32Array>>;
  metadata?: RealInsatSnapshotJson['metadata'];
}

export function getRealInsatSnapshotUrl(): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  return `${base}data/real_3rimg_15aug2024.json`;
}

export function normalizeChannelGrid(
  raw: RawChannelArray | undefined,
  rows: number,
  cols: number
): Float32Array | null {
  if (!raw || rows <= 0 || cols <= 0) return null;
  const out = new Float32Array(rows * cols);
  out.fill(Number.NaN);

  if (Array.isArray(raw) && raw.length > 0 && Array.isArray(raw[0])) {
    const grid2d = raw as (number | null)[][];
    for (let r = 0; r < Math.min(rows, grid2d.length); r++) {
      const rowArr = grid2d[r];
      if (!rowArr) continue;
      for (let c = 0; c < Math.min(cols, rowArr.length); c++) {
        const v = rowArr[c];
        if (typeof v === 'number' && Number.isFinite(v)) {
          out[r * cols + c] = v;
        }
      }
    }
    return out;
  }

  if (Array.isArray(raw)) {
    const flat = raw as (number | null)[];
    for (let i = 0; i < Math.min(out.length, flat.length); i++) {
      const v = flat[i];
      if (typeof v === 'number' && Number.isFinite(v)) {
        out[i] = v;
      }
    }
    return out;
  }

  return null;
}

export function parseRealInsatSnapshot(json: RealInsatSnapshotJson): NormalizedRealSnapshot {
  const bounds: [number, number, number, number] =
    Array.isArray(json.bounds) && json.bounds.length === 4
      ? json.bounds
      : [66.0, 5.0, 98.0, 38.0];
  const rows = Number(json.shape?.[0]) || 0;
  const cols = Number(json.shape?.[1]) || 0;

  const grids: Partial<Record<RealJsonChannelKey, Float32Array>> = {};
  for (const ch of REAL_INSAT_CHANNELS) {
    const norm = normalizeChannelGrid(json.channels?.[ch.jsonKey], rows, cols);
    if (norm) {
      // If VIS/SWIR was exported as 0..1 fraction, scale to 0..100 %
      if (ch.jsonKey === 'vis') {
        let maxVal = 0;
        for (let i = 0; i < norm.length; i++) {
          if (!Number.isNaN(norm[i]) && norm[i] > maxVal) maxVal = norm[i];
        }
        if (maxVal > 0 && maxVal <= 1.2) {
          for (let i = 0; i < norm.length; i++) {
            if (!Number.isNaN(norm[i])) norm[i] *= 100;
          }
        }
      }
      grids[ch.jsonKey] = norm;
    }
  }

  return {
    bounds,
    rows,
    cols,
    grids,
    metadata: json.metadata,
  };
}

export function sampleRealGridAt(
  snapshot: NormalizedRealSnapshot,
  jsonKey: RealJsonChannelKey,
  lon: number,
  lat: number
): number | null {
  const grid = snapshot.grids[jsonKey];
  if (!grid || snapshot.rows <= 0 || snapshot.cols <= 0) return null;
  const [lonMin, latMin, lonMax, latMax] = snapshot.bounds;
  if (lon < lonMin || lon > lonMax || lat < latMin || lat > latMax) return null;

  const colFloat = ((lon - lonMin) / (lonMax - lonMin || 1)) * (snapshot.cols - 1);
  // Row 0 is North (latMax), row rows-1 is South (latMin)
  const rowFloat = ((latMax - lat) / (latMax - latMin || 1)) * (snapshot.rows - 1);

  const r = Math.min(snapshot.rows - 1, Math.max(0, Math.round(rowFloat)));
  const c = Math.min(snapshot.cols - 1, Math.max(0, Math.round(colFloat)));
  const val = grid[r * snapshot.cols + c];
  return Number.isFinite(val) ? val : null;
}

export function renderRealChannelDataUrl(
  snapshot: NormalizedRealSnapshot,
  channel: RealChannelDefinition
): string {
  const grid = snapshot.grids[channel.jsonKey];
  if (!grid || snapshot.rows <= 0 || snapshot.cols <= 0) return '';

  const canvas = document.createElement('canvas');
  canvas.width = snapshot.cols;
  canvas.height = snapshot.rows;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const imgData = ctx.createImageData(snapshot.cols, snapshot.rows);
  const data = imgData.data;

  for (let i = 0; i < snapshot.rows * snapshot.cols; i++) {
    const val = grid[i];
    const idx = i * 4;
    if (!Number.isFinite(val)) {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
    } else {
      const [r, g, b, a] = interpolateStops(val, channel.stops);
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

// --- Live FastAPI Backend (localhost:8000) Types & Helpers ---

export const FASTAPI_BASE_URL = 'http://localhost:8000';

export interface BackendDatasetInfo {
  id: string;
  filename: string;
  size_bytes: number;
  is_sample: boolean;
}

export interface BackendChannelTelemetry {
  raw: number;
  value: number | null;
  units: string;
  masked: boolean;
}

export interface BackendPixelResponse {
  requested: { lat: number; lon: number };
  matched: {
    lat: number;
    lon: number;
    row: number;
    col: number;
    distance_deg: number;
  };
  channels: Record<string, BackendChannelTelemetry>;
  quality?: {
    raw_mask: number | null;
    flags: Record<string, boolean>;
    active: string[];
  };
}

export interface BackendDatasetMetadata {
  dataset_id: string;
  bounds?: {
    lat_min: number;
    lat_max: number;
    lon_min: number;
    lon_max: number;
  };
  channels?: string[];
}

export function boundsToImageCoords(
  bounds: [number, number, number, number]
): [[number, number], [number, number], [number, number], [number, number]] {
  const [lonMin, latMin, lonMax, latMax] = bounds;
  return [
    [lonMin, latMax], // top-left
    [lonMax, latMax], // top-right
    [lonMax, latMin], // bottom-right
    [lonMin, latMin], // bottom-left
  ];
}
