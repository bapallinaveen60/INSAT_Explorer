export type ProductId =
  | 'VIS'
  | 'TIR-1'
  | 'WV'
  | 'CMK'
  | 'RAIN'
  | 'OLR'
  | 'SST'
  | 'AOD'
  | 'FOG'
  | 'LST';

export type EventId = 'cyclone-bob' | 'monsoon-wg' | 'igp-fog';

export interface ColorStop {
  value: number;
  color: [number, number, number, number]; // RGBA 0-255
  label?: string;
}

export interface ProductDefinition {
  id: ProductId;
  name: string;
  shortName: string;
  wavelengthOrMethod: string;
  unit: string;
  min: number;
  max: number;
  description: string;
  isDiscrete?: boolean;
  stops: ColorStop[];
}

export interface EventFrame {
  timestamp: string;
  label: string;
  centerLon: number;
  centerLat: number;
  intensity: number;
  summary: string;
}

export interface MeteorologicalEvent {
  id: EventId;
  title: string;
  subtitle: string;
  datasetBadge: string;
  dateLabel: string;
  defaultProduct: ProductId;
  focusCenter: [number, number]; // [lon, lat]
  focusZoom: number;
  description: string;
  frames: EventFrame[];
}

// Bounding box for the INSAT India sector overlay [minLon, minLat, maxLon, maxLat]
export const INDIA_SECTOR_BOUNDS: [number, number, number, number] = [62.0, 2.0, 100.0, 38.0];

export const INSAT_PRODUCTS: ProductDefinition[] = [
  {
    id: 'VIS',
    name: 'Visible Reflectance',
    shortName: 'VIS',
    wavelengthOrMethod: '0.55–0.75 µm',
    unit: '%',
    min: 0,
    max: 100,
    description: 'Daytime solar albedo; thick convective clouds & dense fog appear bright white.',
    stops: [
      { value: 0, color: [15, 23, 42, 0], label: '0%' },
      { value: 15, color: [100, 116, 139, 90], label: '15%' },
      { value: 40, color: [203, 213, 225, 180], label: '40%' },
      { value: 70, color: [241, 245, 249, 225], label: '70%' },
      { value: 100, color: [255, 255, 255, 245], label: '100%' },
    ],
  },
  {
    id: 'TIR-1',
    name: 'Thermal Infrared 1 (BT)',
    shortName: 'TIR-1',
    wavelengthOrMethod: '10.3–11.3 µm',
    unit: 'K',
    min: 190,
    max: 315,
    description: 'Cloud-top & surface brightness temperature; deep convective tops drop below 210 K.',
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
    id: 'WV',
    name: 'Water Vapor (BT)',
    shortName: 'WV',
    wavelengthOrMethod: '6.5–7.1 µm',
    unit: 'K',
    min: 205,
    max: 265,
    description: 'Upper-tropospheric moisture; cold values indicate deep moist plumes & cloud shields.',
    stops: [
      { value: 205, color: [248, 250, 252, 235], label: '205 K' },
      { value: 220, color: [34, 211, 238, 215], label: '220 K' },
      { value: 235, color: [37, 99, 235, 190], label: '235 K' },
      { value: 250, color: [67, 56, 202, 160], label: '250 K' },
      { value: 265, color: [30, 27, 75, 140], label: '265 K' },
    ],
  },
  {
    id: 'CMK',
    name: 'Cloud Mask',
    shortName: 'CMK',
    wavelengthOrMethod: 'Multi-spectral Threshold',
    unit: 'class',
    min: 0,
    max: 3,
    isDiscrete: true,
    description: '4-class pixel classification separating clear land/sea from cloudy sky.',
    stops: [
      { value: 0, color: [217, 185, 128, 70], label: 'Clear Land' },
      { value: 1, color: [56, 189, 248, 65], label: 'Clear Sea' },
      { value: 2, color: [148, 163, 184, 175], label: 'Prob. Cloudy' },
      { value: 3, color: [255, 255, 255, 235], label: 'Cloudy' },
    ],
  },
  {
    id: 'RAIN',
    name: 'Rainfall (IMSRA / GPI)',
    shortName: 'Rainfall',
    wavelengthOrMethod: 'IR + MW Blended',
    unit: 'mm/h',
    min: 0,
    max: 55,
    description: 'Instantaneous rain rate derived from cold cloud-top temperatures and microwave calibration.',
    stops: [
      { value: 0, color: [0, 0, 0, 0], label: '0' },
      { value: 2, color: [96, 165, 250, 175], label: '2' },
      { value: 10, color: [34, 197, 94, 205], label: '10' },
      { value: 25, color: [250, 204, 21, 225], label: '25' },
      { value: 40, color: [239, 68, 68, 240], label: '40' },
      { value: 55, color: [192, 38, 211, 245], label: '55+' },
    ],
  },
  {
    id: 'OLR',
    name: 'Outgoing Longwave Radiation',
    shortName: 'OLR',
    wavelengthOrMethod: 'TIR-1 + WV Regression',
    unit: 'W/m²',
    min: 85,
    max: 335,
    description: 'Top-of-atmosphere thermal flux; values < 160 W/m² mark deep tropical convection.',
    stops: [
      { value: 85, color: [109, 40, 217, 235], label: '85' },
      { value: 140, color: [37, 99, 235, 210], label: '140' },
      { value: 200, color: [16, 185, 129, 175], label: '200' },
      { value: 265, color: [245, 158, 11, 165], label: '265' },
      { value: 335, color: [220, 38, 38, 185], label: '335' },
    ],
  },
  {
    id: 'SST',
    name: 'Sea Surface Temperature',
    shortName: 'SST',
    wavelengthOrMethod: 'Split-Window TIR',
    unit: '°C',
    min: 22,
    max: 32,
    description: 'Ocean skin temperature over cloud-free seas; warm pools > 28.5 °C fuel cyclones.',
    stops: [
      { value: 22, color: [30, 58, 138, 200], label: '22 °C' },
      { value: 25, color: [14, 165, 233, 200], label: '25 °C' },
      { value: 27.5, color: [16, 185, 129, 205], label: '27.5 °C' },
      { value: 29.5, color: [245, 158, 11, 215], label: '29.5 °C' },
      { value: 32, color: [220, 38, 38, 225], label: '32 °C' },
    ],
  },
  {
    id: 'AOD',
    name: 'Aerosol Optical Depth',
    shortName: 'AOD',
    wavelengthOrMethod: 'VIS 0.65 µm Retrieval',
    unit: 'AOD',
    min: 0,
    max: 1.4,
    description: 'Columnar aerosol loading; elevated values highlight winter haze & dust plumes.',
    stops: [
      { value: 0, color: [59, 130, 246, 40], label: '0.0' },
      { value: 0.3, color: [34, 197, 94, 150], label: '0.3' },
      { value: 0.65, color: [250, 204, 21, 195], label: '0.65' },
      { value: 1.0, color: [234, 88, 12, 220], label: '1.0' },
      { value: 1.4, color: [127, 29, 29, 235], label: '1.4' },
    ],
  },
  {
    id: 'FOG',
    name: 'Fog & Low Stratus',
    shortName: 'Fog',
    wavelengthOrMethod: 'MIR − TIR-1 BTD',
    unit: 'class',
    min: 0,
    max: 3,
    isDiscrete: true,
    description: 'Detects radiation fog via 3.9 µm – 10.8 µm brightness temperature difference.',
    stops: [
      { value: 0, color: [0, 0, 0, 0], label: 'Clear' },
      { value: 1, color: [254, 240, 138, 165], label: 'Shallow' },
      { value: 2, color: [251, 146, 60, 205], label: 'Moderate' },
      { value: 3, color: [217, 70, 239, 230], label: 'Dense Fog' },
    ],
  },
  {
    id: 'LST',
    name: 'Land Surface Temperature',
    shortName: 'LST',
    wavelengthOrMethod: 'Split-Window Land',
    unit: '°C',
    min: 8,
    max: 48,
    description: 'Radiometric skin temperature over cloud-free land surfaces.',
    stops: [
      { value: 8, color: [37, 99, 235, 195], label: '8 °C' },
      { value: 18, color: [20, 184, 166, 195], label: '18 °C' },
      { value: 28, color: [234, 179, 8, 205], label: '28 °C' },
      { value: 38, color: [249, 115, 22, 220], label: '38 °C' },
      { value: 48, color: [185, 28, 28, 235], label: '48 °C' },
    ],
  },
];

export const METEOROLOGICAL_EVENTS: MeteorologicalEvent[] = [
  {
    id: 'cyclone-bob',
    title: 'Cyclone over Bay of Bengal',
    subtitle: 'Severe Cyclonic Storm — Spiral Eyewall & Rainbands',
    datasetBadge: 'Sample Educational Dataset',
    dateLabel: 'May 2024 • 3-Hourly Sequence',
    defaultProduct: 'RAIN',
    focusCenter: [85.2, 16.0],
    focusZoom: 4.5,
    description:
      'Tracks a maturing cyclonic storm over the warm Bay of Bengal (>29.5 °C SST) with a distinct clear eye, intense eyewall convection (<200 K TIR-1), and outer spiral rainbands.',
    frames: [
      {
        timestamp: '00:00 UTC',
        label: 'T+00h • Deepening Eye',
        centerLon: 87.2,
        centerLat: 14.3,
        intensity: 0.78,
        summary: 'System organizes over central Bay of Bengal; eyewall convection intensifying.',
      },
      {
        timestamp: '03:00 UTC',
        label: 'T+03h • Rapid Intensification',
        centerLon: 86.5,
        centerLat: 15.0,
        intensity: 0.88,
        summary: 'Symmetric central dense overcast; rain rates exceed 42 mm/h in eyewall.',
      },
      {
        timestamp: '06:00 UTC',
        label: 'T+06h • Peak Intensity',
        centerLon: 85.8,
        centerLat: 15.8,
        intensity: 1.0,
        summary: 'Sharp 35 km eye visible in VIS/TIR-1; OLR drops below 95 W/m².',
      },
      {
        timestamp: '09:00 UTC',
        label: 'T+09h • Outer Bands Ashore',
        centerLon: 85.1,
        centerLat: 16.6,
        intensity: 0.96,
        summary: 'Outer spiral rainbands sweep across coastal Andhra Pradesh & Odisha.',
      },
      {
        timestamp: '12:00 UTC',
        label: 'T+12h • Approaching Coast',
        centerLon: 84.5,
        centerLat: 17.5,
        intensity: 0.89,
        summary: 'Core eyewall nears coast; cold wake cooling SST behind storm track.',
      },
      {
        timestamp: '15:00 UTC',
        label: 'T+15h • Landfall Transition',
        centerLon: 83.9,
        centerLat: 18.4,
        intensity: 0.74,
        summary: 'Eye fills upon landfall; heavy rainfall spreads inland over eastern India.',
      },
    ],
  },
  {
    id: 'monsoon-wg',
    title: 'Monsoon Deep Convection over Western Ghats',
    subtitle: 'Southwest Monsoon Orographic Lifting & Offshore Trough',
    datasetBadge: 'Sample Educational Dataset',
    dateLabel: 'July 2024 • Diurnal Pulse',
    defaultProduct: 'TIR-1',
    focusCenter: [75.2, 14.5],
    focusZoom: 4.8,
    description:
      'Illustrates moisture-laden Arabian Sea westerlies colliding with the Western Ghats escarpment, triggering persistent orographic rainfall and a sharp rain-shadow over the Deccan Plateau.',
    frames: [
      {
        timestamp: '03:00 UTC',
        label: '08:30 IST • Offshore Convergence',
        centerLon: 73.2,
        centerLat: 13.8,
        intensity: 0.76,
        summary: 'Offshore convective line builds along the Konkan–Malabar coast.',
      },
      {
        timestamp: '06:00 UTC',
        label: '11:30 IST • Coastal Onset',
        centerLon: 73.9,
        centerLat: 14.4,
        intensity: 0.88,
        summary: 'Moist plume ascends the Western Ghats; cloud tops cool to 208 K.',
      },
      {
        timestamp: '09:00 UTC',
        label: '14:30 IST • Peak Orographic Surge',
        centerLon: 74.4,
        centerLat: 14.8,
        intensity: 1.0,
        summary: 'Intense rainfall (35–50 mm/h) locked to windward slopes; dry Deccan leeward.',
      },
      {
        timestamp: '12:00 UTC',
        label: '17:30 IST • Mature Mesoscale Shield',
        centerLon: 74.7,
        centerLat: 15.3,
        intensity: 0.94,
        summary: 'Anvil cirrus spreads eastward; strong upper-level water vapor plume.',
      },
      {
        timestamp: '15:00 UTC',
        label: '20:30 IST • Nocturnal Regeneration',
        centerLon: 73.8,
        centerLat: 15.7,
        intensity: 0.84,
        summary: 'Convection re-anchors offshore over warm Arabian Sea waters.',
      },
      {
        timestamp: '18:00 UTC',
        label: '23:30 IST • Steady Monsoon Flow',
        centerLon: 73.5,
        centerLat: 14.9,
        intensity: 0.79,
        summary: 'Persistent stratiform + convective rainbands along Kerala & coastal Karnataka.',
      },
    ],
  },
  {
    id: 'igp-fog',
    title: 'Indo-Gangetic Winter Fog',
    subtitle: 'Synoptic Radiation Fog & Boundary-Layer Aerosol Trapping',
    datasetBadge: 'Sample Educational Dataset',
    dateLabel: 'January 2024 • Morning Evolution',
    defaultProduct: 'FOG',
    focusCenter: [80.0, 27.2],
    focusZoom: 4.8,
    description:
      'Captures widespread winter radiation fog trapped inside the Indo-Gangetic Plain inversion layer, paired with elevated AOD (>1.0) and cool land surface temperatures.',
    frames: [
      {
        timestamp: '00:00 UTC',
        label: '05:30 IST • Pre-Dawn Peak',
        centerLon: 79.8,
        centerLat: 27.4,
        intensity: 0.96,
        summary: 'Dense radiation fog blankets Punjab, Haryana, Delhi, UP, and Bihar.',
      },
      {
        timestamp: '02:00 UTC',
        label: '07:30 IST • Sunrise Maximum',
        centerLon: 80.2,
        centerLat: 27.2,
        intensity: 1.0,
        summary: 'Thickest fog layer along river valleys; AOD > 1.2 under calm inversion.',
      },
      {
        timestamp: '04:00 UTC',
        label: '09:30 IST • Edge Erosion',
        centerLon: 80.5,
        centerLat: 27.1,
        intensity: 0.86,
        summary: 'Solar heating begins eroding western/southern margins; core remains dense.',
      },
      {
        timestamp: '06:00 UTC',
        label: '11:30 IST • Lifting to Stratus',
        centerLon: 81.0,
        centerLat: 26.9,
        intensity: 0.68,
        summary: 'Fog lifts into low stratus over central UP; western plains partially clear.',
      },
      {
        timestamp: '08:00 UTC',
        label: '13:30 IST • Afternoon Haze',
        centerLon: 81.8,
        centerLat: 26.7,
        intensity: 0.45,
        summary: 'Most fog dissipates into persistent aerosol haze; LST warms to 19 °C.',
      },
      {
        timestamp: '10:00 UTC',
        label: '15:30 IST • Residual East UP/Bihar',
        centerLon: 82.8,
        centerLat: 26.5,
        intensity: 0.34,
        summary: 'Shallow fog patches linger in eastern Ganga basin ahead of evening cooling.',
      },
    ],
  },
];

/**
 * Rough analytical India + surrounding landmass mask for educational SST/LST separation.
 * Returns true if (lon, lat) is approximately over land in the Indian subcontinent / Asia.
 */
export function isApproxLand(lon: number, lat: number): boolean {
  // Himalayas / Tibet / Northern Asia
  if (lat > 27.5) return true;
  // Pakistan / NW India
  if (lon < 68.5 && lat > 24.0) return true;
  // Peninsular India triangle
  if (lat >= 8.0 && lat <= 27.5) {
    // West coast approximation
    let westCoast = 72.5;
    if (lat > 23.0) westCoast = 68.5;
    else if (lat > 20.0) westCoast = 72.6;
    else if (lat > 14.0) westCoast = 73.2 + (20.0 - lat) * 0.2;
    else westCoast = 74.4 + (14.0 - lat) * 0.52;

    // East coast approximation
    let eastCoast = 80.3;
    if (lat > 22.0) eastCoast = 92.0; // NE India / Bangladesh / Myanmar
    else if (lat > 16.0) eastCoast = 80.8 + (lat - 16.0) * 1.3;
    else eastCoast = 77.6 + (lat - 8.0) * 0.4;

    if (lon >= westCoast && lon <= eastCoast) return true;
  }
  // Sri Lanka
  if (lon >= 79.6 && lon <= 81.9 && lat >= 5.9 && lat <= 9.8) return true;
  // Myanmar / SE Asia
  if (lon > 92.0 && lat > 10.0) return true;
  return false;
}

/**
 * Deterministic spatial pseudo-noise for realistic cloud/rainband textures.
 */
function smoothNoise(lon: number, lat: number, seed = 0): number {
  const x = lon * 0.55 + seed * 1.7;
  const y = lat * 0.55 - seed * 1.3;
  return (
    0.5 * Math.sin(x * 1.9 + Math.cos(y * 2.3)) +
    0.3 * Math.cos(y * 3.1 - Math.sin(x * 2.7)) +
    0.2 * Math.sin((x + y) * 4.3)
  );
}

export interface EvaluatedPixel {
  value: number | null; // null when masked (e.g. SST over land, LST over sea)
  formatted: string;
  maskReason?: string;
}

/**
 * Evaluates a physical INSAT product value at a given (lon, lat) for a specific event & time frame.
 * Used both to render the MapLibre raster overlay and to power the live Pixel Inspector.
 */
export function evaluateProductAt(
  productId: ProductId,
  eventId: EventId,
  frameIndex: number,
  lon: number,
  lat: number
): EvaluatedPixel {
  const event = METEOROLOGICAL_EVENTS.find((e) => e.id === eventId) || METEOROLOGICAL_EVENTS[0];
  const frame = event.frames[Math.max(0, Math.min(event.frames.length - 1, frameIndex))];
  const land = isApproxLand(lon, lat);
  const noise = smoothNoise(lon, lat, frameIndex * 0.6);

  // Compute physical state fields (cloudiness 0..1, convection 0..1, fog 0..1, aerosol 0..1)
  let cloud = 0.08 + Math.max(0, noise * 0.12);
  let conv = 0.0;
  let fog = 0.0;
  let aodBase = 0.18 + Math.max(0, noise * 0.08);
  let sstAdjust = 0;

  if (eventId === 'cyclone-bob') {
    const dx = (lon - frame.centerLon) * Math.cos((frame.centerLat * Math.PI) / 180);
    const dy = lat - frame.centerLat;
    const r = Math.sqrt(dx * dx + dy * dy); // degrees (~111 km/deg)
    const theta = Math.atan2(dy, dx);

    // Eye radius ~0.35 deg, eyewall ~0.75 deg, spiral bands out to 6 deg
    const eyeClear = r < 0.35 ? 1 - r / 0.35 : 0;
    const eyewall = Math.exp(-Math.pow((r - 0.78) / 0.48, 2));
    const spiralPhase = Math.sin(theta * 2 - r * 1.45 + frameIndex * 0.25);
    const outerBands =
      Math.exp(-r / 4.2) * (0.45 + 0.55 * Math.max(0, spiralPhase + 0.25 * noise));

    conv = Math.min(1, frame.intensity * (eyewall * 1.05 + outerBands * 0.72) * (1 - eyeClear * 0.85));
    cloud = Math.min(1, Math.max(cloud, conv * 1.15 + Math.exp(-r / 5.5) * 0.45 * (1 - eyeClear * 0.6)));
    // Cold wake behind cyclone
    sstAdjust = -1.8 * Math.exp(-Math.pow((lon - (frame.centerLon + 1.2)) / 2.0, 2) - Math.pow((lat - (frame.centerLat - 1.5)) / 2.0, 2));
  } else if (eventId === 'monsoon-wg') {
    // Western Ghats orographic band along ~73.5-75.5E, 9N-20N
    const ghatsLon = 74.2 - (lat - 14.0) * 0.14;
    const distFromGhats = lon - ghatsLon;
    const latEnvelope = Math.exp(-Math.pow((lat - frame.centerLat) / 4.8, 2));
    const orographic =
      distFromGhats < 0
        ? Math.exp(-Math.pow((lon - frame.centerLon) / 1.8, 2)) // offshore Arabian Sea
        : Math.exp(-Math.pow(distFromGhats / 0.9, 2)); // sharp leeward cutoff (rain shadow)

    const bandWave = 0.7 + 0.3 * Math.sin(lat * 1.3 + noise * 2.0);
    conv = Math.min(1, frame.intensity * latEnvelope * orographic * bandWave);
    // Anvil cirrus spreading east
    const anvil =
      distFromGhats > 0 && distFromGhats < 5.5
        ? frame.intensity * latEnvelope * Math.exp(-distFromGhats / 2.8) * 0.55
        : 0;
    cloud = Math.min(1, Math.max(cloud, conv * 1.1 + anvil));
    sstAdjust = -0.8 * Math.exp(-Math.pow((lon - 73.0) / 2.2, 2));
  } else if (eventId === 'igp-fog') {
    // Indo-Gangetic Plain elongated NW-SE corridor from (74E, 30.5N) to (87E, 25N)
    const axisLat = 29.8 - (lon - 74.0) * 0.38;
    const dAxis = (lat - axisLat) / 1.65;
    const dLon = (lon - frame.centerLon) / 5.8;
    const corridor = Math.exp(-(dAxis * dAxis + dLon * dLon * 0.55));
    const patchiness = 0.75 + 0.25 * noise;
    fog = Math.min(1, Math.max(0, frame.intensity * corridor * patchiness * (land ? 1 : 0.15)));
    cloud = Math.min(1, Math.max(cloud, fog * 0.85));
    aodBase = Math.min(1.4, 0.22 + corridor * 1.05 * (0.7 + 0.3 * frame.intensity) + Math.max(0, noise * 0.12));
  }

  const product = INSAT_PRODUCTS.find((p) => p.id === productId)!;

  switch (productId) {
    case 'VIS': {
      const val = Math.min(100, Math.max(4, (land ? 18 : 7) + cloud * 78 + fog * 42 + noise * 5));
      return { value: val, formatted: `${val.toFixed(1)} %` };
    }
    case 'TIR-1': {
      const clearTemp = land ? (eventId === 'igp-fog' ? 286 : 304) - (lat - 15) * 0.6 : 299 - (lat - 10) * 0.25;
      // Deep convection drops BT to ~195K; fog stays near ~276-282K
      const cloudTopTemp = fog > 0.3 && conv < 0.2 ? 278 - fog * 4 : clearTemp - conv * 106 - cloud * 32;
      const val = Math.min(315, Math.max(190, cloudTopTemp + noise * 2.5));
      return { value: val, formatted: `${val.toFixed(1)} K` };
    }
    case 'WV': {
      const baseWv = 254 - conv * 46 - cloud * 18 + noise * 3;
      const val = Math.min(265, Math.max(205, baseWv));
      return { value: val, formatted: `${val.toFixed(1)} K` };
    }
    case 'CMK': {
      let cls = land ? 0 : 1;
      if (cloud > 0.55 || fog > 0.5) cls = 3;
      else if (cloud > 0.28 || fog > 0.25) cls = 2;
      const labels = ['Clear Land', 'Clear Sea', 'Prob. Cloudy', 'Cloudy'];
      return { value: cls, formatted: labels[cls] };
    }
    case 'RAIN': {
      const rate = conv > 0.2 ? Math.pow((conv - 0.2) / 0.8, 1.5) * 54 * (0.85 + 0.25 * noise) : 0;
      const val = Math.min(55, Math.max(0, rate));
      return { value: val, formatted: `${val.toFixed(1)} mm/h` };
    }
    case 'OLR': {
      const clearOlr = land ? 295 : 275;
      const val = Math.min(335, Math.max(85, clearOlr - conv * 195 - cloud * 55 + noise * 8));
      return { value: val, formatted: `${val.toFixed(0)} W/m²` };
    }
    case 'SST': {
      if (land) {
        return { value: null, formatted: 'Land (Masked)', maskReason: 'SST retrieved over ocean only' };
      }
      if (cloud > 0.65) {
        return { value: null, formatted: 'Cloud Masked', maskReason: 'Dense cloud obscures sea surface' };
      }
      const baseSst = 29.8 - Math.max(0, lat - 12) * 0.22 + sstAdjust + noise * 0.35;
      const val = Math.min(32, Math.max(22, baseSst));
      return { value: val, formatted: `${val.toFixed(1)} °C` };
    }
    case 'AOD': {
      if (cloud > 0.6 && fog < 0.3) {
        return { value: null, formatted: 'Cloud Masked', maskReason: 'AOD requires cloud-free or haze columns' };
      }
      const val = Math.min(1.4, Math.max(0.05, aodBase));
      return { value: val, formatted: `${val.toFixed(2)} AOD` };
    }
    case 'FOG': {
      let cls = 0;
      if (fog > 0.68) cls = 3;
      else if (fog > 0.42) cls = 2;
      else if (fog > 0.22) cls = 1;
      const labels = ['Clear', 'Shallow Fog', 'Moderate Fog', 'Dense Fog'];
      return { value: cls, formatted: labels[cls] };
    }
    case 'LST': {
      if (!land) {
        return { value: null, formatted: 'Ocean (Masked)', maskReason: 'LST retrieved over land only' };
      }
      if (cloud > 0.6) {
        return { value: null, formatted: 'Cloud Masked', maskReason: 'Cloud cover blocks surface IR' };
      }
      const seasonBase = eventId === 'igp-fog' ? 18.5 : 34.0;
      const val = Math.min(
        48,
        Math.max(8, seasonBase - (lat - 20) * 0.45 - fog * 6.5 + noise * 1.4)
      );
      return { value: val, formatted: `${val.toFixed(1)} °C` };
    }
    default:
      return { value: product.min, formatted: `${product.min} ${product.unit}` };
  }
}

export function interpolateStops(value: number, stops: ColorStop[]): [number, number, number, number] {
  if (value <= stops[0].value) return stops[0].color;
  if (value >= stops[stops.length - 1].value) return stops[stops.length - 1].color;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (value >= a.value && value <= b.value) {
      const t = (value - a.value) / (b.value - a.value || 1);
      return [
        Math.round(a.color[0] + (b.color[0] - a.color[0]) * t),
        Math.round(a.color[1] + (b.color[1] - a.color[1]) * t),
        Math.round(a.color[2] + (b.color[2] - a.color[2]) * t),
        Math.round(a.color[3] + (b.color[3] - a.color[3]) * t),
      ];
    }
  }
  return stops[0].color;
}

/**
 * Renders an offscreen RGBA data URL for MapLibre ImageSource covering INDIA_SECTOR_BOUNDS.
 */
export function renderProductDataUrl(
  productId: ProductId,
  eventId: EventId,
  frameIndex: number,
  width = 220,
  height = 200
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;
  const product = INSAT_PRODUCTS.find((p) => p.id === productId)!;
  const [minLon, minLat, maxLon, maxLat] = INDIA_SECTOR_BOUNDS;

  for (let py = 0; py < height; py++) {
    // Top of canvas is maxLat, bottom is minLat
    const lat = maxLat - (py / (height - 1)) * (maxLat - minLat);
    for (let px = 0; px < width; px++) {
      const lon = minLon + (px / (width - 1)) * (maxLon - minLon);
      const res = evaluateProductAt(productId, eventId, frameIndex, lon, lat);
      const idx = (py * width + px) * 4;
      if (res.value === null) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      } else if (product.isDiscrete) {
        const stop = product.stops[Math.round(res.value)] || product.stops[0];
        data[idx] = stop.color[0];
        data[idx + 1] = stop.color[1];
        data[idx + 2] = stop.color[2];
        data[idx + 3] = stop.color[3];
      } else {
        const [r, g, b, a] = interpolateStops(res.value, product.stops);
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export interface SimpleGeoJsonFeature {
  type: 'Feature';
  properties: Record<string, string>;
  geometry: {
    type: 'Polygon' | 'MultiPolygon' | 'LineString' | 'Point';
    coordinates: unknown;
  };
}

export interface SimpleGeoJsonCollection {
  type: 'FeatureCollection';
  features: SimpleGeoJsonFeature[];
}

/**
 * Offline-ready GeoJSON coastlines & regional boundaries for India & Indian Ocean sector
 * so the MapLibre basemap always renders cleanly with zero API keys or network tiles.
 */
export const INDIA_BASEMAP_GEOJSON: SimpleGeoJsonCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'India Mainland & Subcontinent' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [68.1, 23.7],
            [68.9, 22.8],
            [69.0, 22.2],
            [70.3, 20.8],
            [72.2, 21.6],
            [72.8, 20.2],
            [72.8, 18.9],
            [73.3, 17.0],
            [73.9, 15.2],
            [74.7, 13.3],
            [75.8, 11.2],
            [76.6, 9.5],
            [77.5, 8.1],
            [78.2, 8.8],
            [79.8, 10.3],
            [80.3, 13.1],
            [80.1, 15.4],
            [82.2, 16.9],
            [84.4, 18.9],
            [86.9, 20.7],
            [88.3, 21.7],
            [89.2, 21.8],
            [91.5, 22.4],
            [92.3, 20.8],
            [94.3, 18.2],
            [94.8, 16.0],
            [97.5, 16.5],
            [98.5, 12.0],
            [101.0, 12.0],
            [101.0, 38.5],
            [61.5, 38.5],
            [61.5, 25.1],
            [66.8, 24.8],
            [68.1, 23.7],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Sri Lanka' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [79.9, 9.6],
            [80.8, 9.2],
            [81.8, 7.6],
            [81.5, 6.2],
            [80.2, 5.9],
            [79.7, 7.2],
            [79.9, 9.6],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Andaman & Nicobar' },
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [[[92.6, 13.4], [93.1, 13.4], [92.9, 11.5], [92.5, 11.6], [92.6, 13.4]]],
          [[[93.6, 7.2], [93.9, 7.2], [93.9, 6.8], [93.6, 6.8], [93.6, 7.2]]],
        ],
      },
    },
  ],
};

export const INDIA_GRATICULE_GEOJSON: SimpleGeoJsonCollection = (() => {
  const features: SimpleGeoJsonFeature[] = [];
  for (let lon = 65; lon <= 95; lon += 5) {
    features.push({
      type: 'Feature',
      properties: { label: `${lon}°E` },
      geometry: {
        type: 'LineString',
        coordinates: [
          [lon, 2],
          [lon, 38],
        ],
      },
    });
  }
  for (let lat = 5; lat <= 35; lat += 5) {
    features.push({
      type: 'Feature',
      properties: { label: `${lat}°N` },
      geometry: {
        type: 'LineString',
        coordinates: [
          [62, lat],
          [100, lat],
        ],
      },
    });
  }
  return { type: 'FeatureCollection', features };
})();

export const INDIA_CITIES_GEOJSON: SimpleGeoJsonCollection = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { name: 'New Delhi' }, geometry: { type: 'Point', coordinates: [77.21, 28.61] } },
    { type: 'Feature', properties: { name: 'Mumbai' }, geometry: { type: 'Point', coordinates: [72.88, 19.08] } },
    { type: 'Feature', properties: { name: 'Bengaluru' }, geometry: { type: 'Point', coordinates: [77.59, 12.97] } },
    { type: 'Feature', properties: { name: 'Chennai' }, geometry: { type: 'Point', coordinates: [80.27, 13.08] } },
    { type: 'Feature', properties: { name: 'Kolkata' }, geometry: { type: 'Point', coordinates: [88.36, 22.57] } },
    { type: 'Feature', properties: { name: 'Ahmedabad' }, geometry: { type: 'Point', coordinates: [72.57, 23.02] } },
    { type: 'Feature', properties: { name: 'Bhubaneswar' }, geometry: { type: 'Point', coordinates: [85.82, 20.29] } },
    { type: 'Feature', properties: { name: 'Kochi' }, geometry: { type: 'Point', coordinates: [76.27, 9.93] } },
    { type: 'Feature', properties: { name: 'Lucknow' }, geometry: { type: 'Point', coordinates: [80.95, 26.85] } },
  ],
};
