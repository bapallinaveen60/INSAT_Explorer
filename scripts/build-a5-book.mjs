import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { stripTypeScriptTypes } from 'node:module';
import katex from 'katex';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const tmpModulesDir = path.join(ROOT, 'dist_book', '_tmp_ts');
fs.mkdirSync(tmpModulesDir, { recursive: true });

async function loadTsModule(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs
    .readFileSync(fullPath, 'utf8')
    .replace(/^import\s+\{[^}]*\}\s+from\s+['"]\.\.\/types\/[^'"]+['"];?\s*$/gm, '');
  const js = stripTypeScriptTypes(src, { mode: 'transform' });
  const outFile = path.join(tmpModulesDir, path.basename(relPath, '.ts') + '.mjs');
  fs.writeFileSync(outFile, js, 'utf8');
  return import(pathToFileURL(outFile).href);
}

const { COURSE_CHAPTERS } = await loadTsModule('src/data/courseChapters.ts');
const { INSAT_IMAGER_CHANNELS, INSAT_SOUNDER_CHANNELS } = await loadTsModule('src/data/channelsData.ts');
const { ATBD_PRODUCTS } = await loadTsModule('src/data/atbdProductsData.ts');

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderInlineMath(text = '') {
  // Replace $...$ inline math with KaTeX HTML while escaping normal text
  const parts = String(text).split(/(\$[^$]+\$)/g);
  return parts
    .map((part) => {
      if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
        const tex = part.slice(1, -1);
        try {
          return katex.renderToString(tex, { displayMode: false, throwOnError: false });
        } catch {
          return esc(part);
        }
      }
      return esc(part);
    })
    .join('');
}

function renderBlockMath(tex = '') {
  try {
    return katex.renderToString(tex, { displayMode: true, throwOnError: false });
  } catch {
    return `<code>${esc(tex)}</code>`;
  }
}

const RAY_SVG = `<svg viewBox="0 0 40 40" width="28" height="28" style="display:block;flex-shrink:0">
  <path d="M 20 6 C 20 6 9 20 9 27 A 11 11 0 0 0 31 27 C 31 20 20 6 20 6 Z" fill="#ffdf70" stroke="#2a2825" stroke-width="2"/>
  <circle cx="16" cy="24" r="1.8" fill="#2a2825"/>
  <circle cx="24" cy="24" r="1.8" fill="#2a2825"/>
  <path d="M 16 28 Q 20 32 24 28" fill="none" stroke="#2a2825" stroke-width="1.8" stroke-linecap="round"/>
</svg>`;

const INSAT_SVG = `<svg viewBox="0 0 48 36" width="32" height="24" style="display:block;flex-shrink:0">
  <rect x="2" y="10" width="10" height="16" rx="1.5" fill="#81c784" stroke="#2a2825" stroke-width="1.8"/>
  <line x1="7" y1="10" x2="7" y2="26" stroke="#2a2825" stroke-width="1.2"/>
  <line x1="2" y1="18" x2="12" y2="18" stroke="#2a2825" stroke-width="1.2"/>
  <line x1="12" y1="18" x2="16" y2="18" stroke="#2a2825" stroke-width="2"/>
  <rect x="16" y="8" width="16" height="20" rx="2" fill="#e0e0e0" stroke="#2a2825" stroke-width="2"/>
  <circle cx="21" cy="15" r="1.8" fill="#2a2825"/>
  <circle cx="27" cy="15" r="1.8" fill="#2a2825"/>
  <path d="M 21 21 Q 24 24 27 21" fill="none" stroke="#2a2825" stroke-width="1.6" stroke-linecap="round"/>
  <ellipse cx="24" cy="27" rx="3" ry="1.5" fill="#0d47a1" stroke="#2a2825" stroke-width="1"/>
  <line x1="32" y1="18" x2="36" y2="18" stroke="#2a2825" stroke-width="2"/>
  <rect x="36" y="10" width="10" height="16" rx="1.5" fill="#81c784" stroke="#2a2825" stroke-width="1.8"/>
  <line x1="41" y1="10" x2="41" y2="26" stroke="#2a2825" stroke-width="1.2"/>
  <line x1="36" y1="18" x2="46" y2="18" stroke="#2a2825" stroke-width="1.2"/>
</svg>`;

function renderSimulatorDiagram(simId) {
  const diagrams = {
    'orbit-geometry': {
      title: 'Geostationary (35,786 km) vs. Polar LEO Geometry',
      caption: 'INSAT-3D/3DR sits locked over 74°E / 82°E watching the full Indian subcontinent every 30 min, while LEO satellites sweep past in ~10 min.',
      svg: `<svg viewBox="0 0 380 155" width="100%" style="max-height:135px">
        <circle cx="130" cy="78" r="66" fill="none" stroke="#10508f" stroke-width="1.5" stroke-dasharray="4 3"/>
        <circle cx="130" cy="78" r="32" fill="none" stroke="#1b6b3c" stroke-width="1.2" stroke-dasharray="2 2"/>
        <circle cx="130" cy="78" r="22" fill="#bae6fd" stroke="#2a2825" stroke-width="1.6"/>
        <polygon points="130,66 123,76 127,88 135,84 136,72" fill="#86efac" stroke="#166534" stroke-width="1"/>
        <line x1="196" y1="78" x2="130" y2="56" stroke="#8a3c8f" stroke-width="1" stroke-dasharray="3 2"/>
        <line x1="196" y1="78" x2="130" y2="100" stroke="#8a3c8f" stroke-width="1" stroke-dasharray="3 2"/>
        <line x1="196" y1="78" x2="152" y2="78" stroke="#d6197f" stroke-width="1.6"/>
        <rect x="192" y="72" width="10" height="12" rx="1.5" fill="#fde047" stroke="#2a2825" stroke-width="1.5"/>
        <circle cx="105" cy="56" r="4" fill="#16a34a" stroke="#2a2825" stroke-width="1.2"/>
        <text x="210" y="76" font-size="9" font-family="IBM Plex Mono, monospace" font-weight="bold" fill="#10508f">INSAT-3D (35,786 km)</text>
        <text x="210" y="88" font-size="8" font-family="Nunito Sans, sans-serif" fill="#53504a">0 km/h relative to India</text>
        <text x="210" y="114" font-size="9" font-family="IBM Plex Mono, monospace" font-weight="bold" fill="#1b6b3c">LEO Polar (~400–800 km)</text>
        <text x="210" y="126" font-size="8" font-family="Nunito Sans, sans-serif" fill="#53504a">~27,000 km/h · 93 min orbit</text>
      </svg>`
    },
    'sounder-profile': {
      title: '19-Channel Sounder Weighting Functions',
      caption: 'Each IR sounder channel peaks at a broad pressure layer (W = dτ / d ln p). Retrievals invert all 18 IR channels simultaneously.',
      svg: `<svg viewBox="0 0 380 135" width="100%" style="max-height:120px">
        <line x1="50" y1="15" x2="50" y2="115" stroke="#2a2825" stroke-width="1.5"/>
        <line x1="50" y1="115" x2="350" y2="115" stroke="#2a2825" stroke-width="1.5"/>
        <text x="8" y="25" font-size="8" font-family="IBM Plex Mono, monospace" fill="#53504a">100 hPa</text>
        <text x="8" y="65" font-size="8" font-family="IBM Plex Mono, monospace" fill="#53504a">500 hPa</text>
        <text x="6" y="112" font-size="8" font-family="IBM Plex Mono, monospace" fill="#53504a">1000 hPa</text>
        <path d="M 50 110 Q 170 105 55 82" fill="none" stroke="#10508f" stroke-width="2"/>
        <path d="M 50 92 Q 210 68 55 46" fill="none" stroke="#1b6b3c" stroke-width="2"/>
        <path d="M 50 58 Q 190 32 55 18" fill="none" stroke="#8a3c8f" stroke-width="2"/>
        <text x="215" y="34" font-size="8.5" font-family="IBM Plex Mono, monospace" fill="#8a3c8f" font-weight="bold">Upper Stratosphere / O₃ (9.7 µm)</text>
        <text x="215" y="66" font-size="8.5" font-family="IBM Plex Mono, monospace" fill="#1b6b3c" font-weight="bold">Mid-Troposphere H₂O (6.5–7.4 µm)</text>
        <text x="215" y="100" font-size="8.5" font-family="IBM Plex Mono, monospace" fill="#10508f" font-weight="bold">Boundary Layer CO₂ (13.4–14.7 µm)</text>
      </svg>`
    },
    'six-channel-sandbox': {
      title: '6-Channel VHRR Spectral Fingerprint',
      caption: 'Solar channels (VIS 0.65 µm, SWIR 1.62 µm) separate water clouds from ice/snow; thermal channels (MIR, WV, TIR-1, TIR-2) operate 24/7.',
      svg: `<svg viewBox="0 0 380 95" width="100%" style="max-height:90px">
        <rect x="12" y="14" width="54" height="58" rx="6" fill="#dceeff" stroke="#2a2825" stroke-width="1.5"/>
        <text x="39" y="34" text-anchor="middle" font-size="9" font-weight="bold" font-family="IBM Plex Mono, monospace" fill="#10508f">VIS</text>
        <text x="39" y="48" text-anchor="middle" font-size="8" font-family="IBM Plex Mono, monospace" fill="#1d1c19">0.65 µm</text>
        <text x="39" y="61" text-anchor="middle" font-size="7.5" fill="#53504a">1 km</text>
        <rect x="72" y="14" width="54" height="58" rx="6" fill="#e0e7ff" stroke="#2a2825" stroke-width="1.5"/>
        <text x="99" y="34" text-anchor="middle" font-size="9" font-weight="bold" font-family="IBM Plex Mono, monospace" fill="#4338ca">SWIR</text>
        <text x="99" y="48" text-anchor="middle" font-size="8" font-family="IBM Plex Mono, monospace" fill="#1d1c19">1.62 µm</text>
        <text x="99" y="61" text-anchor="middle" font-size="7.5" fill="#53504a">1 km</text>
        <rect x="132" y="14" width="54" height="58" rx="6" fill="#fef3c7" stroke="#2a2825" stroke-width="1.5"/>
        <text x="159" y="34" text-anchor="middle" font-size="9" font-weight="bold" font-family="IBM Plex Mono, monospace" fill="#b45309">MIR</text>
        <text x="159" y="48" text-anchor="middle" font-size="8" font-family="IBM Plex Mono, monospace" fill="#1d1c19">3.90 µm</text>
        <text x="159" y="61" text-anchor="middle" font-size="7.5" fill="#53504a">4 km</text>
        <rect x="192" y="14" width="54" height="58" rx="6" fill="#ccfbf1" stroke="#2a2825" stroke-width="1.5"/>
        <text x="219" y="34" text-anchor="middle" font-size="9" font-weight="bold" font-family="IBM Plex Mono, monospace" fill="#0f766e">WV</text>
        <text x="219" y="48" text-anchor="middle" font-size="8" font-family="IBM Plex Mono, monospace" fill="#1d1c19">6.80 µm</text>
        <text x="219" y="61" text-anchor="middle" font-size="7.5" fill="#53504a">8 km</text>
        <rect x="252" y="14" width="54" height="58" rx="6" fill="#ffe4e6" stroke="#2a2825" stroke-width="1.5"/>
        <text x="279" y="34" text-anchor="middle" font-size="9" font-weight="bold" font-family="IBM Plex Mono, monospace" fill="#be123c">TIR-1</text>
        <text x="279" y="48" text-anchor="middle" font-size="8" font-family="IBM Plex Mono, monospace" fill="#1d1c19">10.8 µm</text>
        <text x="279" y="61" text-anchor="middle" font-size="7.5" fill="#53504a">4 km</text>
        <rect x="312" y="14" width="54" height="58" rx="6" fill="#f3e8ff" stroke="#2a2825" stroke-width="1.5"/>
        <text x="339" y="34" text-anchor="middle" font-size="9" font-weight="bold" font-family="IBM Plex Mono, monospace" fill="#7e22ce">TIR-2</text>
        <text x="339" y="48" text-anchor="middle" font-size="8" font-family="IBM Plex Mono, monospace" fill="#1d1c19">12.0 µm</text>
        <text x="339" y="61" text-anchor="middle" font-size="7.5" fill="#53504a">4 km</text>
      </svg>`
    },
    'planck-blackbody': {
      title: 'Planck Blackbody Emission & Wien Peak Shift',
      caption: 'As temperature drops from 300 K (ocean) to 210 K (cumulonimbus anvil), emitted radiance plunges and λ_max shifts from 9.7 µm to 13.8 µm.',
      svg: `<svg viewBox="0 0 380 120" width="100%" style="max-height:110px">
        <line x1="36" y1="98" x2="360" y2="98" stroke="#2a2825" stroke-width="1.5"/>
        <line x1="36" y1="14" x2="36" y2="98" stroke="#2a2825" stroke-width="1.5"/>
        <rect x="195" y="16" width="38" height="82" fill="#e2f3e7" opacity="0.8"/>
        <text x="214" y="27" text-anchor="middle" font-size="7.5" font-family="IBM Plex Mono, monospace" fill="#1b6b3c" font-weight="bold">TIR Window</text>
        <path d="M 45 96 Q 115 92 175 24 Q 245 38 350 86" fill="none" stroke="#d6197f" stroke-width="2.2"/>
        <path d="M 45 97 Q 130 95 225 56 Q 290 66 350 91" fill="none" stroke="#10508f" stroke-width="2" stroke-dasharray="4 2"/>
        <text x="175" y="19" text-anchor="middle" font-size="8" font-family="IBM Plex Mono, monospace" fill="#d6197f" font-weight="bold">300 K (9.7 µm)</text>
        <text x="255" y="54" font-size="8" font-family="IBM Plex Mono, monospace" fill="#10508f" font-weight="bold">210 K (13.8 µm)</text>
      </svg>`
    },
    'cloud-mask-sandbox': {
      title: 'ISRO 5-Stage Cloud Mask Decision Cascade',
      caption: 'Sequential threshold, spatial-variance, split-window, and MIR fog tests classify each pixel into Clear, Cirrus, Low Stratus, or Deep Convection.',
      svg: `<svg viewBox="0 0 380 85" width="100%" style="max-height:80px">
        <rect x="8" y="22" width="66" height="38" rx="6" fill="#dceeff" stroke="#2a2825" stroke-width="1.5"/>
        <text x="41" y="39" text-anchor="middle" font-size="8" font-weight="bold" font-family="IBM Plex Mono, monospace">1. Gross</text>
        <text x="41" y="51" text-anchor="middle" font-size="7.5">T11 &lt; Tsurf</text>
        <text x="80" y="44" font-size="11" font-weight="bold">→</text>
        <rect x="92" y="22" width="66" height="38" rx="6" fill="#fef3c7" stroke="#2a2825" stroke-width="1.5"/>
        <text x="125" y="39" text-anchor="middle" font-size="8" font-weight="bold" font-family="IBM Plex Mono, monospace">2. 3×3 Std</text>
        <text x="125" y="51" text-anchor="middle" font-size="7.5">σ &gt; 0.8 K</text>
        <text x="164" y="44" font-size="11" font-weight="bold">→</text>
        <rect x="176" y="22" width="66" height="38" rx="6" fill="#f3e8ff" stroke="#2a2825" stroke-width="1.5"/>
        <text x="209" y="39" text-anchor="middle" font-size="8" font-weight="bold" font-family="IBM Plex Mono, monospace">3. Split-Win</text>
        <text x="209" y="51" text-anchor="middle" font-size="7.5">T11 − T12</text>
        <text x="248" y="44" font-size="11" font-weight="bold">→</text>
        <rect x="260" y="22" width="110" height="38" rx="6" fill="#e2f3e7" stroke="#2a2825" stroke-width="1.5"/>
        <text x="315" y="39" text-anchor="middle" font-size="8" font-weight="bold" font-family="IBM Plex Mono, monospace">4–5. MIR + VIS</text>
        <text x="315" y="51" text-anchor="middle" font-size="7.5">Fog vs Clear vs Cb</text>
      </svg>`
    },
    'gpi-rainfall': {
      title: 'GOES Precipitation Index (GPI) Cold-Cloud Aggregation',
      caption: 'GPI counts the fraction of pixels colder than 235 K in a 2.5° × 2.5° box and multiplies by 3.0 mm/hr.',
      svg: `<svg viewBox="0 0 380 80" width="100%" style="max-height:75px">
        <rect x="14" y="14" width="52" height="52" fill="#dceeff" stroke="#2a2825" stroke-width="1.5"/>
        <rect x="14" y="14" width="26" height="26" fill="#10508f" stroke="#2a2825" stroke-width="1"/>
        <rect x="40" y="14" width="26" height="26" fill="#10508f" stroke="#2a2825" stroke-width="1"/>
        <rect x="14" y="40" width="26" height="26" fill="#93c5fd" stroke="#2a2825" stroke-width="1"/>
        <text x="27" y="30" text-anchor="middle" font-size="7.5" fill="#fff" font-family="IBM Plex Mono, monospace">215K</text>
        <text x="53" y="30" text-anchor="middle" font-size="7.5" fill="#fff" font-family="IBM Plex Mono, monospace">228K</text>
        <text x="84" y="43" font-size="10" font-weight="bold" font-family="IBM Plex Mono, monospace">fc = 0.50  ×  3.0 mm/hr  =  1.5 mm/hr</text>
      </svg>`
    },
    'imsra-lifecycle': {
      title: 'IMSRA Multispectral & Moisture-Corrected Rain Pipeline',
      caption: 'IMSRA calibrates IR brightness temperature against TRMM/GPM microwave rain, then adjusts for NWP moisture and cloud growth/dissipation.',
      svg: `<svg viewBox="0 0 380 80" width="100%" style="max-height:75px">
        <rect x="8" y="20" width="80" height="40" rx="6" fill="#dceeff" stroke="#2a2825" stroke-width="1.5"/>
        <text x="48" y="38" text-anchor="middle" font-size="8" font-weight="bold" font-family="IBM Plex Mono, monospace">IR + WV</text>
        <text x="48" y="50" text-anchor="middle" font-size="7.5">Cloud Class</text>
        <text x="94" y="43" font-size="11" font-weight="bold">→</text>
        <rect x="108" y="20" width="82" height="40" rx="6" fill="#f3e8ff" stroke="#2a2825" stroke-width="1.5"/>
        <text x="149" y="38" text-anchor="middle" font-size="8" font-weight="bold" font-family="IBM Plex Mono, monospace">MW Calib</text>
        <text x="149" y="50" text-anchor="middle" font-size="7.5">TRMM / SSMI</text>
        <text x="196" y="43" font-size="11" font-weight="bold">→</text>
        <rect x="210" y="20" width="76" height="40" rx="6" fill="#fef3c7" stroke="#2a2825" stroke-width="1.5"/>
        <text x="248" y="38" text-anchor="middle" font-size="8" font-weight="bold" font-family="IBM Plex Mono, monospace">PW / RH</text>
        <text x="248" y="50" text-anchor="middle" font-size="7.5">Moisture Adj</text>
        <text x="292" y="43" font-size="11" font-weight="bold">→</text>
        <rect x="306" y="20" width="66" height="40" rx="6" fill="#e2f3e7" stroke="#2a2825" stroke-width="1.5"/>
        <text x="339" y="38" text-anchor="middle" font-size="8" font-weight="bold" font-family="IBM Plex Mono, monospace">Rain Map</text>
        <text x="339" y="50" text-anchor="middle" font-size="7.5">mm / hr</text>
      </svg>`
    },
    'amv-tracking': {
      title: 'Atmospheric Motion Vector (AMV) Triplet Tracking',
      caption: 'Cross-correlating a 32×32 cloud tracer across t−30m, t, and t+30m yields wind speed & direction; H₂O-intercept assigns pressure height.',
      svg: `<svg viewBox="0 0 380 85" width="100%" style="max-height:80px">
        <rect x="16" y="16" width="54" height="54" rx="4" fill="#eff1f4" stroke="#2a2825" stroke-width="1.5" stroke-dasharray="3 2"/>
        <circle cx="43" cy="43" r="10" fill="#ffffff" stroke="#10508f" stroke-width="1.8"/>
        <text x="43" y="79" text-anchor="middle" font-size="7.5" font-family="IBM Plex Mono, monospace">t − 30 min</text>
        <line x1="74" y1="43" x2="148" y2="43" stroke="#d6197f" stroke-width="2" marker-end="url(#arrow)"/>
        <rect x="152" y="16" width="54" height="54" rx="4" fill="#eff1f4" stroke="#2a2825" stroke-width="1.5"/>
        <circle cx="179" cy="43" r="10" fill="#ffffff" stroke="#10508f" stroke-width="1.8"/>
        <text x="179" y="79" text-anchor="middle" font-size="7.5" font-family="IBM Plex Mono, monospace">t (Target)</text>
        <line x1="210" y1="43" x2="284" y2="43" stroke="#d6197f" stroke-width="2"/>
        <rect x="288" y="16" width="54" height="54" rx="4" fill="#eff1f4" stroke="#2a2825" stroke-width="1.5" stroke-dasharray="3 2"/>
        <circle cx="315" cy="43" r="10" fill="#ffffff" stroke="#10508f" stroke-width="1.8"/>
        <text x="315" y="79" text-anchor="middle" font-size="7.5" font-family="IBM Plex Mono, monospace">t + 30 min</text>
      </svg>`
    },
    'data-studio-inspector': {
      title: 'INSAT HDF5 / NetCDF4 Processing Hierarchy',
      caption: 'Level-1B/1C calibrated counts & LUTs map via WGS84 geolocation to Level-2B geophysical products while masking -999.0 fill values.',
      svg: `<svg viewBox="0 0 380 78" width="100%" style="max-height:74px">
        <rect x="10" y="18" width="104" height="42" rx="6" fill="#eff1f4" stroke="#2a2825" stroke-width="1.5"/>
        <text x="62" y="36" text-anchor="middle" font-size="8.5" font-weight="bold" font-family="IBM Plex Mono, monospace">Level-1B / 1C</text>
        <text x="62" y="49" text-anchor="middle" font-size="7.5">DN + 1024-entry LUT</text>
        <text x="122" y="42" font-size="11" font-weight="bold">→</text>
        <rect x="138" y="18" width="104" height="42" rx="6" fill="#dceeff" stroke="#2a2825" stroke-width="1.5"/>
        <text x="190" y="36" text-anchor="middle" font-size="8.5" font-weight="bold" font-family="IBM Plex Mono, monospace">Level-2B</text>
        <text x="190" y="49" text-anchor="middle" font-size="7.5">CMK, Rain, SST, AMV</text>
        <text x="250" y="42" font-size="11" font-weight="bold">→</text>
        <rect x="266" y="18" width="104" height="42" rx="6" fill="#e2f3e7" stroke="#2a2825" stroke-width="1.5"/>
        <text x="318" y="36" text-anchor="middle" font-size="8.5" font-weight="bold" font-family="IBM Plex Mono, monospace">Level-3</text>
        <text x="318" y="49" text-anchor="middle" font-size="7.5">Gridded Daily / Monthly</text>
      </svg>`
    }
  };

  const d = diagrams[simId];
  if (!d) return '';
  return `
    <div class="diagram-box">
      <div class="diagram-header">
        <span class="pill-try">FIELD DIAGRAM</span>
        <span class="diagram-title">${esc(d.title)}</span>
      </div>
      <div class="diagram-canvas">${d.svg}</div>
      <div class="diagram-caption">${esc(d.caption)}</div>
    </div>
  `;
}

function getBadgeBg(color, isSim) {
  if (isSim || color === 'purple') return '#8a3c8f';
  if (color === 'emerald' || color === 'teal') return '#1b6b3c';
  if (color === 'rose') return '#d6197f';
  if (color === 'amber') return '#b45309';
  return '#10508f';
}

function renderSection(sec) {
  let inner = '';

  if (sec.headerTitle) {
    inner += `<h3>${esc(sec.headerTitle)}</h3>`;
  }
  if (sec.leadParagraph) {
    inner += `<p class="lead">${renderInlineMath(sec.leadParagraph)}</p>`;
  }
  if (sec.dialogue) {
    for (const d of sec.dialogue) {
      if (d.speaker === 'ray') {
        inner += `
          <div class="dialogue-box ray">
            <div class="avatar ray-av">${RAY_SVG}</div>
            <div class="dlg-body">
              <div class="dlg-speaker ray-sp">Ray — A 10.8 µm Photon</div>
              <p>${renderInlineMath(d.text)}</p>
            </div>
          </div>`;
      } else if (d.speaker === 'insat') {
        inner += `
          <div class="dialogue-box insat">
            <div class="avatar insat-av">${INSAT_SVG}</div>
            <div class="dlg-body">
              <div class="dlg-speaker insat-sp">INSAT-3D — 35,786 km Geostationary</div>
              <p>${renderInlineMath(d.text)}</p>
            </div>
          </div>`;
      } else {
        inner += `<div class="sys-note">${renderInlineMath(d.text)}</div>`;
      }
    }
  }
  if (sec.bulletPoints) {
    inner += `<ul class="bullets">${sec.bulletPoints
      .map((b) => `<li>${renderInlineMath(b)}</li>`)
      .join('')}</ul>`;
  }
  if (sec.formulas) {
    for (const f of sec.formulas) {
      inner += `
        <div class="formula-box">
          <div class="formula-head">
            <span>${esc(f.label)}</span>
            <span class="formula-tag">Physical Equation</span>
          </div>
          <div class="formula-math">${renderBlockMath(f.math)}</div>
          ${f.explanation ? `<div class="formula-exp">${renderInlineMath(f.explanation)}</div>` : ''}
        </div>`;
    }
  }
  if (sec.splatInsight) {
    inner += `
      <div class="alert-box splat-box">
        <div class="splat-title">${esc(sec.splatInsight.level || 'SPLAT!!!')}</div>
        <p>${renderInlineMath(sec.splatInsight.summary)}</p>
      </div>`;
  }
  if (sec.terminologyAlert) {
    inner += `
      <div class="alert-box term-box">
        <div class="term-title">TERMINOLOGY ALERT!!!</div>
        <div class="term-name">${esc(sec.terminologyAlert.term)}</div>
        <p>${renderInlineMath(sec.terminologyAlert.definition)}</p>
        <div class="term-pitfall">${renderInlineMath(sec.terminologyAlert.pitfall)}</div>
      </div>`;
  }
  if (sec.dataTrap) {
    inner += `
      <div class="alert-box trap-box">
        <div class="trap-title">A TRAP!!! <span>(watch your step)</span></div>
        <div class="term-name">${esc(sec.dataTrap.title)}</div>
        <p>${renderInlineMath(sec.dataTrap.description)}</p>
        ${sec.dataTrap.codeWarning ? `<pre class="trap-code">${esc(sec.dataTrap.codeWarning)}</pre>` : ''}
      </div>`;
  }
  if (sec.pythonSnippet) {
    inner += `
      <div class="code-box">
        <div class="code-head">Python (ISRO HDF5 ATBD Recipe): ${esc(sec.pythonSnippet.title)}</div>
        <pre>${esc(sec.pythonSnippet.code)}</pre>
        ${sec.pythonSnippet.notes ? `<div class="code-notes">${esc(sec.pythonSnippet.notes)}</div>` : ''}
      </div>`;
  }
  if (sec.simulatorId) {
    inner += renderSimulatorDiagram(sec.simulatorId);
  }

  if (sec.stepNumber) {
    return `
      <div class="step-card">
        <div class="step-num">${sec.stepNumber}</div>
        <div class="step-content">${inner}</div>
      </div>`;
  }
  return `<div class="plain-section">${inner}</div>`;
}

function renderSelfCheck(q) {
  if (!q) return '';
  const correct = q.options.find((o) => o.isCorrect);
  return `
    <div class="quiz-box">
      <div class="quiz-head">
        <span>Chapter Self-Check</span>
        <span class="quiz-sub">Think before checking</span>
      </div>
      <div class="quiz-q">${renderInlineMath(q.question)}</div>
      <div class="quiz-opts">
        ${q.options
          .map(
            (o) => `<div class="quiz-opt">
              <span class="opt-id">${esc(o.id.toUpperCase())}</span>
              <span>${renderInlineMath(o.text)}</span>
            </div>`
          )
          .join('')}
      </div>
      <div class="quiz-ans">
        <strong>Answer (${esc(correct?.id.toUpperCase() || '')}):</strong>
        ${renderInlineMath(correct?.explanation || q.conceptualTakeaway)}
      </div>
    </div>`;
}

// Inline KaTeX CSS with local file:// font URLs
const katexCssPath = path.join(ROOT, 'node_modules/katex/dist/katex.min.css');
const katexFontsDirUrl = pathToFileURL(path.join(ROOT, 'node_modules/katex/dist/fonts')).href;
const katexCss = fs
  .readFileSync(katexCssPath, 'utf8')
  .replace(/url\(fonts\//g, `url(${katexFontsDirUrl}/`);

const difficultyFor = (id) => (id <= 3 ? 'Beginner' : id <= 6 ? 'Intermediate' : 'Advanced');

const chaptersHtml = COURSE_CHAPTERS.map((chap) => {
  const pagesHtml = chap.pages
    .map((pg, idx) => {
      const badgeBg = getBadgeBg(pg.badgeColor, pg.isSimulatorPage);
      return `
        <section class="guide-page ${idx > 0 ? 'page-break-before-soft' : ''}">
          <div class="page-badge" style="background:${badgeBg}">
            <span>● ${esc(pg.headerBarBadge)}</span>
            <span>Page ${idx + 1} of ${chap.pages.length}</span>
          </div>
          <div class="page-title-block">
            <h2>${esc(pg.title)}</h2>
            ${pg.subtitle ? `<p class="page-sub">${esc(pg.subtitle)}</p>` : ''}
          </div>
          ${pg.sections.map(renderSection).join('\n')}
          ${renderSelfCheck(pg.selfCheck)}
        </section>`;
    })
    .join('\n');

  return `
    <article class="chapter-block">
      <div class="chapter-banner">
        <div class="chap-kicker">CHAPTER ${esc(chap.numberString)} · ${difficultyFor(chap.id).toUpperCase()}</div>
        <h1>${esc(chap.title)}</h1>
        <p>${esc(chap.subtitle)}</p>
      </div>
      ${pagesHtml}
    </article>`;
}).join('\n');

const atbdChapterHtml = `
  <article class="chapter-block">
    <div class="chapter-banner" style="background:#8a3c8f">
      <div class="chap-kicker">CHAPTER 09 · ADVANCED ATBD ALGORITHMS</div>
      <h1>Operational INSAT-3D / 3DR Geophysical Products</h1>
      <p>Complete ATBD retrieval workflows, physical principles, KaTeX formulations, and limitations for all 8 operational products.</p>
    </div>
    ${ATBD_PRODUCTS.map(
      (p, idx) => `
      <section class="guide-page">
        <div class="page-badge" style="background:#8a3c8f">
          <span>● ATBD Product ${idx + 1}: ${esc(p.shortTitle)}</span>
          <span>${esc(p.atbdReference)}</span>
        </div>
        <div class="page-title-block">
          <h2>${esc(p.title)}</h2>
          <p class="page-sub">Codes: ${esc(p.productCodes.join(' · '))}</p>
        </div>

        <div class="step-card">
          <div class="step-num">1</div>
          <div class="step-content">
            <h3>Why It Matters &amp; What INSAT Observes</h3>
            <p class="lead">${renderInlineMath(p.whyItMatters)}</p>
            <p class="lead">${renderInlineMath(p.whatInsatObserves)}</p>
            <div style="margin-top:4px">
              ${p.channels
                .map(
                  (ch) =>
                    `<div class="quiz-opt" style="margin-bottom:2px"><span class="opt-id">${esc(ch.band)}</span><span><strong>${esc(ch.wavelength)}</strong> (${esc(ch.resolution)}) — ${esc(ch.role)}</span></div>`
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="step-card">
          <div class="step-num">2</div>
          <div class="step-content">
            <h3>Physical Principle &amp; ATBD Workflow</h3>
            <p class="lead">${renderInlineMath(p.physicalPrinciple)}</p>
            <ul class="bullets">
              ${p.workflowSteps.map((s) => `<li>${renderInlineMath(s)}</li>`).join('')}
            </ul>
            ${p.equations
              .map(
                (eq) => `
              <div class="formula-box">
                <div class="formula-head">
                  <span>${esc(eq.label)}</span>
                  <span class="formula-tag">ATBD Equation</span>
                </div>
                <div class="formula-math">${renderBlockMath(eq.latex)}</div>
                ${eq.notes ? `<div class="formula-exp">${renderInlineMath(eq.notes)}</div>` : ''}
              </div>`
              )
              .join('')}
          </div>
        </div>

        <div class="step-card">
          <div class="step-num">3</div>
          <div class="step-content">
            <h3>Documented Methodology &amp; Limitations</h3>
            <ul class="bullets">
              ${p.documentedMethodology.map((m) => `<li><strong>ATBD:</strong> ${renderInlineMath(m)}</li>`).join('')}
            </ul>
            <div class="alert-box trap-box">
              <div class="trap-title">LIMITATIONS &amp; UNCERTAINTY</div>
              <ul class="bullets" style="margin:3px 0 0 0">
                ${p.limitations.map((l) => `<li>${renderInlineMath(l)}</li>`).join('')}
              </ul>
            </div>
          </div>
        </div>
      </section>`
    ).join('\n')}
  </article>`;

const realDataPhysicsChapterHtml = `
  <article class="chapter-block">
    <div class="chapter-banner" style="background:#b45309">
      <div class="chap-kicker">CHAPTER 10 · PHYSICS &amp; REAL L1C DATA REFERENCE</div>
      <h1>Atmospheric Windows, Cirrus Bias &amp; Real MOSDAC L1C</h1>
      <p>How trace gases carve spectral windows, why thin cirrus tricks infrared thermometers, and how real INSAT-3DR L1C SGP HDF5 files are calibrated.</p>
    </div>

    <section class="guide-page">
      <div class="page-badge" style="background:#b45309">
        <span>● Atmospheric Physics Lab</span>
        <span>Page 1 of 2</span>
      </div>
      <div class="page-title-block">
        <h2>Atmospheric Windows &amp; Semitransparent Cirrus</h2>
        <p class="page-sub">Why INSAT channels avoid certain wavelengths and what happens when clouds are semi-transparent.</p>
      </div>
      <div class="step-card">
        <div class="step-num">1</div>
        <div class="step-content">
          <h3>Gas Absorption &amp; Spectral Windows</h3>
          <ul class="bullets">
            <li><strong>Clean Windows (0.55–0.75 µm, 10.2–12.5 µm):</strong> Minimal molecular absorption lets surface and cloud-top radiation reach 35,786 km nearly unattenuated.</li>
            <li><strong>Water Vapour Band (6.5–7.1 µm):</strong> Strong vibrational-rotational H₂O absorption blocks surface radiation, isolating mid-to-upper tropospheric moisture (300–600 hPa).</li>
            <li><strong>CO₂ &amp; O₃ Sounder Bands:</strong> The 13.3–14.7 µm CO₂ wing and 9.69 µm O₃ band allow vertical temperature and total ozone profiling.</li>
          </ul>
        </div>
      </div>
      <div class="step-card">
        <div class="step-num">2</div>
        <div class="step-content">
          <h3>Semitransparent Cirrus Warm Bias</h3>
          <p class="lead">For a thin cirrus cloud with emissivity ${renderInlineMath('$\\varepsilon_c < 1$')}, observed radiance mixes cold cloud emission with warm surface radiation leaking through:</p>
          <div class="formula-box">
            <div class="formula-head">
              <span>TWO-LAYER RADIATIVE TRANSFER</span>
              <span class="formula-tag">Cirrus Bias Equation</span>
            </div>
            <div class="formula-math">${renderBlockMath('I_{\\text{obs}}(\\lambda) = \\varepsilon_c B_\\lambda(T_c) + (1 - \\varepsilon_c) B_\\lambda(T_s)')}</div>
            <div class="formula-exp">When ${renderInlineMath('$\\varepsilon_c = 0.4$')}, 60% of the signal comes from the warm Earth below, making a 215 K cirrus deck appear as ~265 K in single-channel TIR-1!</div>
          </div>
        </div>
      </div>
    </section>

    <section class="guide-page">
      <div class="page-badge" style="background:#10508f">
        <span>● Real INSAT-3DR L1C SGP Reference</span>
        <span>Page 2 of 2</span>
      </div>
      <div class="page-title-block">
        <h2>Opening Real MOSDAC INSAT-3DR L1C_SGP HDF5 Granules</h2>
        <p class="page-sub">Schema verified on 3RIMG_15AUG2024_0615_L1C_SGP_V01R00.h5 (Full-Frame Monsoon Peak).</p>
      </div>
      <div class="step-card">
        <div class="step-num">3</div>
        <div class="step-content">
          <h3>L1C_SGP Datasets, 1024-Entry LUTs &amp; Mercator Grid</h3>
          <ul class="bullets">
            <li><strong>Channel Arrays:</strong> <code>IMG_VIS</code>, <code>IMG_SWIR</code>, <code>IMG_MIR</code>, <code>IMG_WV</code>, <code>IMG_TIR1</code>, <code>IMG_TIR2</code> stored as <code>uint16 (1, 3207, 3062)</code> 10-bit digital counts.</li>
            <li><strong>1024-Entry LUTs:</strong> Root-level lookup tables (<code>IMG_VIS_ALBEDO</code>, <code>IMG_TIR1_TEMP</code>, etc.) map raw DN (0–1023) directly to physical units, with <code>999.0</code> marking fill values.</li>
            <li><strong>WGS84 Mercator Projection:</strong> <code>Projection_Information</code> defines origin <code>75.0°E</code> covering <code>50°S–50°N, 20°E–130°E</code> via <code>X (3062)</code> and <code>Y (3207)</code> in meters.</li>
          </ul>
          <div class="code-box">
            <div class="code-head">Python: Real INSAT-3DR L1C_SGP Calibration</div>
            <pre>import h5py, numpy as np
with h5py.File("3RIMG_15AUG2024_0615_L1C_SGP_V01R00.h5", "r") as f:
    dn  = f["IMG_TIR1"][0]            # (3207, 3062) uint16
    lut = f["IMG_TIR1_TEMP"][:]       # (1024,) float32 (K)
    tb  = np.where(lut[dn] == 999.0, np.nan, lut[dn])</pre>
          </div>
        </div>
      </div>
    </section>
  </article>`;

const appendixHtml = `
  <article class="chapter-block">
    <div class="chapter-banner" style="background:#1b6b3c">
      <div class="chap-kicker">APPENDIX A · COMPLETE INSTRUMENT SPECIFICATIONS</div>
      <h1>INSAT-3D / 3DR Imager &amp; 19-Channel Sounder</h1>
      <p>Full spectral, spatial, detector, and weighting-function specifications for both orbital payloads.</p>
    </div>
    <div class="step-card">
      <div class="step-num">1</div>
      <div class="step-content">
        <h3>6-Channel VHRR Imager Specifications</h3>
        <table class="ref-table">
          <thead>
            <tr><th>Channel</th><th>Band (µm)</th><th>Res.</th><th>Detector &amp; Primary Observation</th></tr>
          </thead>
          <tbody>
            ${INSAT_IMAGER_CHANNELS.map(
              (c) => `<tr>
                <td><strong>${esc(c.shortName)}</strong></td>
                <td class="mono">${esc(c.wavelengthBand)}</td>
                <td class="mono">${esc(c.spatialResolutionKm)} km</td>
                <td><span class="muted">${esc(c.detectorType)}</span><br/>${esc(c.measurementPhysicalProperty)}</td>
              </tr>`
            ).join('')}
          </tbody>
        </table>
      </div>
    </div>
    <div class="step-card">
      <div class="step-num">2</div>
      <div class="step-content">
        <h3>19-Channel Atmospheric Sounder (Longwave &amp; Midwave: Ch 1–12)</h3>
        <div class="table-wrap">
          <table class="ref-table">
            <thead>
              <tr><th>Ch</th><th>Band</th><th>λ (µm)</th><th>Gas</th><th>Peak / Target Layer</th></tr>
            </thead>
            <tbody>
              ${INSAT_SOUNDER_CHANNELS.slice(0, 12)
                .map(
                  (s) => `<tr>
                  <td class="mono"><strong>${s.number}</strong></td>
                  <td>${esc(s.band)}</td>
                  <td class="mono">${s.centralWavelengthMicrons.toFixed(2)}</td>
                  <td class="mono">${esc(s.principalAbsorbingGas)}</td>
                  <td>${esc(s.targetLayer)} — <span class="muted">${esc(s.purpose)}</span></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <div class="step-card">
      <div class="step-num">3</div>
      <div class="step-content">
        <h3>19-Channel Atmospheric Sounder (Shortwave &amp; Visible: Ch 13–19)</h3>
        <div class="table-wrap">
          <table class="ref-table">
            <thead>
              <tr><th>Ch</th><th>Band</th><th>λ (µm)</th><th>Gas</th><th>Peak / Target Layer</th></tr>
            </thead>
            <tbody>
              ${INSAT_SOUNDER_CHANNELS.slice(12)
                .map(
                  (s) => `<tr>
                  <td class="mono"><strong>${s.number}</strong></td>
                  <td>${esc(s.band)}</td>
                  <td class="mono">${s.centralWavelengthMicrons.toFixed(2)}</td>
                  <td class="mono">${esc(s.principalAbsorbingGas)}</td>
                  <td>${esc(s.targetLayer)} — <span class="muted">${esc(s.purpose)}</span></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </article>`;

const tocHtml = `
  <section class="toc-page">
    <div class="toc-header">
      <div class="toc-kicker">FIELD GUIDE CONTENTS · FULL UNABRIDGED EDITION</div>
      <h2>Chapters, Algorithms &amp; Reference</h2>
    </div>
    <div class="toc-list">
      ${COURSE_CHAPTERS.map(
        (c) => `
        <div class="toc-item">
          <div class="toc-num">${esc(c.numberString)}</div>
          <div class="toc-info">
            <div class="toc-title">${esc(c.title)}</div>
            <div class="toc-sub">${esc(c.subtitle)}</div>
          </div>
          <div class="toc-level">${difficultyFor(c.id)}</div>
        </div>`
      ).join('')}
      <div class="toc-item">
        <div class="toc-num" style="background:#8a3c8f">09</div>
        <div class="toc-info">
          <div class="toc-title">Operational INSAT-3D/3DR Geophysical Products (8 ATBD Labs)</div>
          <div class="toc-sub">SST, OLR, AOD &amp; Fog, Fire &amp; Smoke, Snow Cover, UTH, LST, and Total Ozone.</div>
        </div>
        <div class="toc-level">Advanced</div>
      </div>
      <div class="toc-item">
        <div class="toc-num" style="background:#b45309">10</div>
        <div class="toc-info">
          <div class="toc-title">Atmospheric Windows, Cirrus Bias &amp; Real MOSDAC L1C Data</div>
          <div class="toc-sub">Gas absorption spectra, two-layer cirrus radiative transfer, and real L1C_SGP HDF5 calibration.</div>
        </div>
        <div class="toc-level">Reference</div>
      </div>
      <div class="toc-item">
        <div class="toc-num" style="background:#1b6b3c">A</div>
        <div class="toc-info">
          <div class="toc-title">Appendix A: Full 6-Ch Imager &amp; 19-Ch Sounder Specifications</div>
          <div class="toc-sub">Complete spectral, detector, and vertical weighting-function tables.</div>
        </div>
        <div class="toc-level">Reference</div>
      </div>
    </div>
    <div class="toc-footer-note">
      <strong>Scientific Integrity Note:</strong> All physical principles, spectral boundaries, and algorithms are sourced from official ISRO/IMD Algorithm Theoretical Basis Documents (ATBD). Educational illustrations distinguish physical radiance measurements from derived geophysical retrievals.
    </div>
  </section>`;

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>INSAT Explorer — A5 Illustrated Field Guide</title>
  <style>
    ${katexCss}

    @page {
      size: 148mm 210mm;
      margin: 13mm 11mm 14mm 11mm;
      @top-left {
        content: "INSAT EXPLORER · ISRO ATBD FIELD GUIDE";
        font-family: "IBM Plex Mono", "Consolas", monospace;
        font-size: 6.5pt;
        font-weight: 700;
        color: #86817a;
        letter-spacing: 0.04em;
      }
      @bottom-left {
        content: "An Illustrated Guide to Weather from Orbit";
        font-family: "Nunito Sans", "Segoe UI", sans-serif;
        font-size: 6.5pt;
        color: #86817a;
      }
      @bottom-right {
        content: counter(page);
        font-family: "IBM Plex Mono", "Consolas", monospace;
        font-size: 7.5pt;
        font-weight: 700;
        color: #10508f;
      }
    }

    @page :first {
      margin: 0;
      @top-left { content: none; }
      @bottom-left { content: none; }
      @bottom-right { content: none; }
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    body {
      margin: 0;
      padding: 0;
      background: #faf8f2;
      color: #1d1c19;
      font-family: "Nunito Sans", "Segoe UI", system-ui, sans-serif;
      font-size: 8.6pt;
      line-height: 1.44;
    }

    /* Cover Page (Full A5) */
    .cover {
      width: 148mm;
      height: 209.5mm;
      background: #faf8f2;
      padding: 16mm 14mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
      position: relative;
      border-top: 8mm solid #10508f;
      border-bottom: 5mm solid #1b6b3c;
    }

    .cover-badge {
      display: inline-block;
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 7.5pt;
      font-weight: 700;
      letter-spacing: 0.08em;
      padding: 3px 9px;
      border-radius: 5px;
      background: #e2f3e7;
      color: #1b6b3c;
      border: 1.5px solid #1b6b3c;
    }

    .cover h1 {
      font-size: 26pt;
      font-weight: 900;
      color: #10508f;
      margin: 8px 0 6px 0;
      line-height: 1.05;
      letter-spacing: -0.02em;
    }

    .cover-sub {
      font-size: 11pt;
      font-weight: 600;
      color: #53504a;
      margin: 0;
      line-height: 1.35;
    }

    .cover-art {
      background: #fffdf8;
      border: 2px solid #2a2825;
      border-radius: 12px;
      padding: 10px;
      box-shadow: 4px 4px 0 rgba(42,40,37,0.16);
      margin: 10px 0;
    }

    .cover-meta {
      background: #fffdf8;
      border: 1.5px solid #2a2825;
      border-radius: 8px;
      padding: 8px 11px;
      font-size: 7.8pt;
      color: #53504a;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: "IBM Plex Mono", "Consolas", monospace;
    }

    /* Table of Contents */
    .toc-page {
      page-break-after: always;
    }
    .toc-header {
      border-bottom: 2px solid #2a2825;
      padding-bottom: 5px;
      margin-bottom: 10px;
    }
    .toc-kicker {
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 7pt;
      font-weight: 700;
      color: #10508f;
      letter-spacing: 0.08em;
    }
    .toc-header h2 {
      margin: 2px 0 0 0;
      font-size: 14pt;
      font-weight: 900;
      color: #1d1c19;
    }
    .toc-item {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 6px 8px;
      margin-bottom: 5px;
      background: #fffdf8;
      border: 1.5px solid #2a2825;
      border-radius: 8px;
      break-inside: avoid;
    }
    .toc-num {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      background: #10508f;
      color: #fff;
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 8pt;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .toc-info { flex: 1; min-width: 0; }
    .toc-title { font-weight: 800; font-size: 8.5pt; color: #1d1c19; line-height: 1.25; }
    .toc-sub { font-size: 7.2pt; color: #53504a; margin-top: 1px; line-height: 1.3; }
    .toc-level {
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 6.5pt;
      font-weight: 700;
      padding: 2px 5px;
      border-radius: 4px;
      background: #eff1f4;
      border: 1px solid #b9b3a8;
      color: #53504a;
      flex-shrink: 0;
    }
    .toc-footer-note {
      margin-top: 8px;
      padding: 8px 10px;
      background: #fdf6dd;
      border: 1.5px solid #b45309;
      border-radius: 8px;
      font-size: 7.3pt;
      color: #53504a;
      line-height: 1.35;
    }

    /* Chapters */
    .chapter-block {
      margin-top: 12px;
    }
    .chapter-banner {
      background: #10508f;
      color: #ffffff;
      border: 2px solid #2a2825;
      border-radius: 10px;
      padding: 10px 13px;
      margin-bottom: 10px;
      box-shadow: 3px 3px 0 rgba(42,40,37,0.16);
      break-inside: avoid;
      break-after: avoid;
    }
    .chap-kicker {
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 7pt;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: #fdf6dd;
      margin-bottom: 2px;
    }
    .chapter-banner h1 {
      margin: 0 0 3px 0;
      font-size: 14pt;
      font-weight: 900;
      line-height: 1.15;
    }
    .chapter-banner p {
      margin: 0;
      font-size: 8pt;
      color: #dbeafe;
      line-height: 1.35;
    }

    .guide-page {
      margin-bottom: 10px;
    }
    .page-badge {
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: #ffffff;
      border: 1.5px solid #2a2825;
      border-radius: 7px;
      padding: 4px 10px;
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 7.2pt;
      font-weight: 700;
      margin: 10px 0 6px 0;
      break-inside: avoid;
      break-after: avoid;
    }
    .page-title-block {
      border-bottom: 1.5px solid #b9b3a8;
      padding-bottom: 4px;
      margin-bottom: 8px;
      break-inside: avoid;
      break-after: avoid;
    }
    .page-title-block h2 {
      margin: 0;
      font-size: 11.5pt;
      font-weight: 900;
      color: #1d1c19;
    }
    .page-sub {
      margin: 2px 0 0 0;
      font-size: 8pt;
      color: #53504a;
      font-weight: 600;
    }

    /* Step Cards — clean borderless editorial flow so no outer box is ever sliced across pages */
    .step-card {
      display: block;
      position: relative;
      padding: 2px 0 7px 30px;
      margin-bottom: 6px;
      border-bottom: 1px dashed #d5cfc4;
      orphans: 3;
      widows: 3;
    }
    .step-num {
      position: absolute;
      left: 0;
      top: 1px;
      width: 21px;
      height: 21px;
      border-radius: 50%;
      border: 1.5px solid #2a2825;
      background: #fffdf8;
      color: #10508f;
      font-weight: 900;
      font-size: 8pt;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 1.5px 1.5px 0 rgba(42,40,37,0.14);
    }
    .step-content { flex: 1; min-width: 0; }
    .step-content h3 {
      margin: 0 0 4px 0;
      font-size: 9.2pt;
      font-weight: 800;
      color: #1d1c19;
      break-after: avoid;
      page-break-after: avoid;
    }
    p.lead {
      margin: 0 0 5px 0;
      font-weight: 500;
      color: #2a2825;
    }

    /* Dialogues */
    .dialogue-box {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 7px 9px;
      border-radius: 8px;
      border: 1.5px solid #2a2825;
      margin: 5px 0;
      break-inside: avoid;
    }
    .dialogue-box.ray { background: #dceeff; }
    .dialogue-box.insat { background: #e2f3e7; }
    .avatar {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: 1.5px solid #2a2825;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .ray-av { background: #bde0fe; }
    .insat-av { background: #c8e6c9; border-radius: 8px; }
    .dlg-speaker {
      font-size: 7pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin-bottom: 1px;
    }
    .ray-sp { color: #0d6fd4; }
    .insat-sp { color: #1b6b3c; }
    .dlg-body p { margin: 0; font-size: 8.1pt; color: #1d1c19; line-height: 1.4; }
    .sys-note {
      background: #eff1f4;
      border: 1.5px solid #2a2825;
      border-radius: 7px;
      padding: 6px 8px;
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 7.4pt;
      margin: 4px 0;
    }

    /* Bullets */
    ul.bullets {
      margin: 4px 0;
      padding-left: 14px;
    }
    ul.bullets li {
      margin-bottom: 3px;
      font-size: 8.2pt;
    }

    /* Formulas */
    .formula-box {
      background: #f4f1ea;
      border: 1.5px solid #2a2825;
      border-radius: 8px;
      padding: 7px 9px;
      margin: 5px 0;
      break-inside: avoid;
    }
    .formula-head {
      display: flex;
      justify-content: space-between;
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 7pt;
      font-weight: 700;
      color: #10508f;
      text-transform: uppercase;
      margin-bottom: 3px;
    }
    .formula-tag { color: #53504a; font-weight: 400; }
    .formula-math {
      text-align: center;
      padding: 2px 0;
      font-size: 9pt;
    }
    .katex-display { margin: 0.25em 0 !important; }
    .formula-exp {
      border-top: 1px solid #b9b3a8;
      margin-top: 4px;
      padding-top: 4px;
      font-size: 7.6pt;
      color: #53504a;
    }

    /* Alerts */
    .alert-box {
      border-radius: 8px;
      padding: 7px 9px;
      margin: 5px 0;
      break-inside: avoid;
    }
    .alert-box p { margin: 2px 0; font-size: 8pt; line-height: 1.38; }
    .splat-box, .term-box {
      background: #fdf0f6;
      border: 1.5px solid #d6197f;
    }
    .splat-title, .term-title {
      font-weight: 900;
      font-size: 9.5pt;
      color: #d6197f;
      letter-spacing: 0.03em;
    }
    .term-name { font-weight: 800; font-size: 8.4pt; color: #1d1c19; margin-top: 2px; }
    .term-pitfall {
      margin-top: 4px;
      background: #fce7f3;
      border-left: 3px solid #d6197f;
      padding: 4px 6px;
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 7.2pt;
      color: #831843;
    }
    .trap-box {
      background: #fff5f5;
      border: 1.5px solid #b2342c;
    }
    .trap-title {
      font-weight: 900;
      font-size: 9pt;
      color: #b2342c;
    }
    .trap-title span { font-family: "IBM Plex Mono", monospace; font-size: 7pt; font-weight: 400; color: #86817a; }
    .trap-code {
      margin: 4px 0 0 0;
      background: #fee2e2;
      border: 1px solid #fca5a5;
      border-radius: 5px;
      padding: 5px 7px;
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 7pt;
      color: #7f1d1d;
      white-space: pre-wrap;
    }

    /* Code Recipe */
    .code-box {
      background: #1e1e1e;
      color: #f8f8f2;
      border: 1.5px solid #2a2825;
      border-radius: 8px;
      padding: 7px 9px;
      margin: 5px 0;
      break-inside: avoid;
    }
    .code-head {
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 6.8pt;
      font-weight: 700;
      color: #fbbf24;
      text-transform: uppercase;
      margin-bottom: 4px;
    }
    .code-box pre {
      margin: 0;
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 6.8pt;
      line-height: 1.35;
      color: #6ee7b7;
      white-space: pre-wrap;
    }
    .code-notes {
      margin-top: 4px;
      font-size: 7pt;
      color: #cbd5e1;
    }

    /* Field Diagram Box */
    .diagram-box {
      background: #faf8f2;
      border: 1.5px solid #2a2825;
      border-radius: 8px;
      padding: 7px 9px;
      margin: 5px 0;
      break-inside: avoid;
    }
    .diagram-header {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 4px;
    }
    .pill-try {
      background: #8a3c8f;
      color: #fff;
      font-family: "IBM Plex Mono", "Consolas", monospace;
      font-size: 6.5pt;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 4px;
    }
    .diagram-title { font-weight: 800; font-size: 8.2pt; color: #1d1c19; }
    .diagram-canvas {
      background: #fffdf8;
      border: 1px solid #b9b3a8;
      border-radius: 6px;
      padding: 4px;
    }
    .diagram-caption {
      margin-top: 4px;
      font-size: 7.4pt;
      color: #53504a;
      line-height: 1.35;
    }

    /* Quiz Box */
    .quiz-box {
      background: #fffdf8;
      border: 2px solid #2a2825;
      border-radius: 9px;
      padding: 8px 10px;
      margin: 8px 0;
      box-shadow: 2px 2px 0 rgba(42,40,37,0.14);
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .quiz-head {
      display: flex;
      justify-content: space-between;
      font-weight: 900;
      font-size: 8.5pt;
      color: #10508f;
      border-bottom: 1.5px solid #b9b3a8;
      padding-bottom: 4px;
      margin-bottom: 5px;
      break-after: avoid;
    }
    .quiz-sub { font-family: "IBM Plex Mono", monospace; font-size: 6.8pt; color: #86817a; font-weight: 400; }
    .quiz-q { font-weight: 700; font-size: 8.3pt; margin-bottom: 5px; break-after: avoid; }
    .quiz-opt {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      font-size: 7.6pt;
      padding: 3px 6px;
      margin-bottom: 3px;
      background: #faf8f2;
      border: 1px solid #b9b3a8;
      border-radius: 5px;
      break-inside: avoid;
    }
    .opt-id {
      font-family: "IBM Plex Mono", monospace;
      font-weight: 800;
      color: #10508f;
      flex-shrink: 0;
    }
    .quiz-ans {
      margin-top: 5px;
      padding: 5px 7px;
      background: #e9f5ec;
      border: 1px solid #1b6b3c;
      border-radius: 6px;
      font-size: 7.5pt;
      color: #14532d;
      line-height: 1.35;
      break-inside: avoid;
    }

    /* Reference Tables */
    .table-wrap {
      break-inside: avoid;
      page-break-inside: avoid;
      background: #fffdf8;
      border: 1.5px solid #2a2825;
      border-radius: 8px;
      padding: 5px;
      margin-top: 4px;
      box-shadow: 2px 2px 0 rgba(42,40,37,0.12);
    }
    .ref-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 7pt;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ref-table th {
      background: #10508f;
      color: #fff;
      text-align: left;
      padding: 4px 5px;
      border: 1px solid #2a2825;
      font-family: "IBM Plex Mono", "Consolas", monospace;
    }
    .ref-table td {
      padding: 4px 5px;
      border: 1px solid #b9b3a8;
      vertical-align: top;
      line-height: 1.3;
    }
    .ref-table tr:nth-child(even) td { background: #faf8f2; }
    .mono { font-family: "IBM Plex Mono", "Consolas", monospace; font-size: 6.8pt; }
    .muted { color: #53504a; font-size: 6.6pt; }
  </style>
</head>
<body>
  <!-- A5 COVER PAGE -->
  <section class="cover">
    <div>
      <span class="cover-badge">ISRO / IMD ATBD ILLUSTRATED EDITION</span>
      <h1>INSAT Explorer</h1>
      <p class="cover-sub">An Illustrated Field Guide to Weather from Geostationary Orbit</p>
    </div>

    <div class="cover-art">
      <svg viewBox="0 0 360 190" width="100%">
        <rect width="360" height="190" rx="8" fill="#faf8f2"/>
        <circle cx="135" cy="110" r="68" fill="none" stroke="#10508f" stroke-width="1.5" stroke-dasharray="5 3"/>
        <circle cx="135" cy="110" r="40" fill="#bae6fd" stroke="#2a2825" stroke-width="2"/>
        <polygon points="135,84 121,102 128,128 144,122 146,98" fill="#86efac" stroke="#166534" stroke-width="1.5"/>
        <circle cx="135" cy="84" r="3" fill="#d6197f"/>
        <text x="142" y="84" font-size="8" font-family="IBM Plex Mono, monospace" font-weight="bold" fill="#1d1c19">74°E India</text>
        <line x1="250" y1="54" x2="135" y2="70" stroke="#8a3c8f" stroke-width="1.2" stroke-dasharray="3 2"/>
        <line x1="250" y1="54" x2="135" y2="150" stroke="#8a3c8f" stroke-width="1.2" stroke-dasharray="3 2"/>
        <line x1="250" y1="54" x2="175" y2="110" stroke="#d6197f" stroke-width="1.8"/>
        <g transform="translate(242, 40)">
          <rect x="0" y="6" width="16" height="16" rx="2" fill="#e2e8f0" stroke="#2a2825" stroke-width="1.8"/>
          <rect x="-14" y="8" width="12" height="12" rx="1" fill="#81c784" stroke="#2a2825" stroke-width="1.5"/>
          <rect x="18" y="8" width="12" height="12" rx="1" fill="#81c784" stroke="#2a2825" stroke-width="1.5"/>
        </g>
        <text x="250" y="32" text-anchor="middle" font-size="8.5" font-family="IBM Plex Mono, monospace" font-weight="bold" fill="#10508f">INSAT-3D / 3DR</text>
        <text x="250" y="76" text-anchor="middle" font-size="7.5" font-family="IBM Plex Mono, monospace" fill="#53504a">35,786 km GEO</text>
        <g transform="translate(255, 118)">
          <rect width="92" height="54" rx="7" fill="#dceeff" stroke="#2a2825" stroke-width="1.5"/>
          <text x="46" y="18" text-anchor="middle" font-size="8" font-weight="bold" fill="#10508f">6 Imager Bands</text>
          <text x="46" y="31" text-anchor="middle" font-size="7.5" fill="#1d1c19">19 Sounder Bands</text>
          <text x="46" y="44" text-anchor="middle" font-size="7.5" fill="#1b6b3c" font-weight="bold">8 ATBD Products</text>
        </g>
      </svg>
    </div>

    <div>
      <div style="display:flex;gap:8px;margin-bottom:8px;">
        <div class="dialogue-box ray" style="flex:1;margin:0;padding:6px 8px;">
          <div class="avatar ray-av" style="width:26px;height:26px">${RAY_SVG}</div>
          <div class="dlg-body"><div class="dlg-speaker ray-sp">Ray</div><p style="font-size:7.2pt">I carry temperature from cloud tops.</p></div>
        </div>
        <div class="dialogue-box insat" style="flex:1;margin:0;padding:6px 8px;">
          <div class="avatar insat-av" style="width:26px;height:26px">${INSAT_SVG}</div>
          <div class="dlg-body"><div class="dlg-speaker insat-sp">INSAT-3D</div><p style="font-size:7.2pt">I invert counts into weather physics.</p></div>
        </div>
      </div>
      <div class="cover-meta">
        <span>FORMAT: A5 FIELD GUIDE (148 × 210 mm)</span>
        <span>10 CHAPTERS + APPENDIX (FULL)</span>
      </div>
    </div>
  </section>

  ${tocHtml}
  ${chaptersHtml}
  ${atbdChapterHtml}
  ${realDataPhysicsChapterHtml}
  ${appendixHtml}
</body>
</html>`;

const outDir = path.join(ROOT, 'dist_book');
fs.mkdirSync(outDir, { recursive: true });
const htmlPath = path.join(outDir, 'insat_explorer_a5.html');
const pdfOutRoot = path.join(ROOT, 'INSAT_Explorer_A5_Book.pdf');
const pdfOutPublic = path.join(ROOT, 'public/INSAT_Explorer_A5_Book.pdf');

fs.writeFileSync(htmlPath, html, 'utf8');
console.log('Generated A5 HTML:', htmlPath);

const chromeCandidates = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
];
const browserExe = chromeCandidates.find((p) => fs.existsSync(p));
if (!browserExe) {
  throw new Error('No headless Chromium browser (Chrome/Edge) found.');
}

execFileSync(
  browserExe,
  [
    '--headless',
    '--disable-gpu',
    '--no-pdf-header-footer',
    '--allow-file-access-from-files',
    `--print-to-pdf=${pdfOutRoot}`,
    pathToFileURL(htmlPath).href
  ],
  { stdio: 'inherit' }
);

fs.copyFileSync(pdfOutRoot, pdfOutPublic);
const stats = fs.statSync(pdfOutRoot);
console.log(`Generated A5 PDF: ${pdfOutRoot} (${(stats.size / 1024).toFixed(1)} KB)`);
