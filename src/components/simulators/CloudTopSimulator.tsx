import React, { useState, useMemo } from 'react';
import { Cloud, Thermometer, AlertTriangle } from 'lucide-react';

// Physical constants for Planck function at TIR-1 (10.8 um)
const h = 6.62607015e-34;
const c = 2.99792458e8;
const kB = 1.380649e-23;
const LAMBDA_TIR1_UM = 10.8;
const LAPSE_RATE_K_PER_KM = 6.5;
const TROPOPAUSE_MIN_K = 190;

function planckRadianceTir1(T: number): number {
  const lM = LAMBDA_TIR1_UM * 1e-6;
  const c1 = 2 * h * c * c;
  const c2 = (h * c) / kB;
  const denom = Math.exp(c2 / (lM * T)) - 1;
  if (!isFinite(denom) || denom <= 0) return 0;
  return (c1 / (Math.pow(lM, 5) * denom)) * 1e-6; // W / (m^2 sr um)
}

function invertPlanckTir1(L: number): number {
  if (L <= 0) return 0;
  const lM = LAMBDA_TIR1_UM * 1e-6;
  const c1 = 2 * h * c * c;
  const c2 = (h * c) / kB;
  const bM = L * 1e6;
  return c2 / (lM * Math.log(1 + c1 / (Math.pow(lM, 5) * bM)));
}

export const CloudTopSimulator: React.FC = () => {
  const [cloudHeightKm, setCloudHeightKm] = useState<number>(13.0); // 1 to 17.5 km
  const [emissivity, setEmissivity] = useState<number>(0.25); // 0.1 to 1.0
  const [surfaceTempK, setSurfaceTempK] = useState<number>(302); // 285 to 315 K

  const presets = [
    { label: 'Thin Cirrus (13 km, ε=0.25)', height: 13.0, eps: 0.25, surf: 302 },
    { label: 'Thick Cb Anvil (15 km, ε=0.98)', height: 15.0, eps: 0.98, surf: 302 },
    { label: 'Mid Altostratus (6 km, ε=0.75)', height: 6.0, eps: 0.75, surf: 300 },
    { label: 'Low Stratus (1.8 km, ε=0.95)', height: 1.8, eps: 0.95, surf: 298 },
  ];

  // Radiative transfer computation
  const physics = useMemo(() => {
    const trueCloudTempK = Math.max(
      TROPOPAUSE_MIN_K,
      surfaceTempK - LAPSE_RATE_K_PER_KM * cloudHeightKm
    );
    const L_surface = planckRadianceTir1(surfaceTempK);
    const L_cloud = planckRadianceTir1(trueCloudTempK);

    // L_obs = eps * B(T_c) + (1 - eps) * B(T_s)
    const L_obs = emissivity * L_cloud + (1 - emissivity) * L_surface;
    const apparentTbK = invertPlanckTir1(L_obs);
    const warmBiasK = apparentTbK - trueCloudTempK;
    const apparentHeightKm = Math.max(
      0,
      Math.min(18, (surfaceTempK - apparentTbK) / LAPSE_RATE_K_PER_KM)
    );

    return {
      trueCloudTempK: +trueCloudTempK.toFixed(1),
      apparentTbK: +apparentTbK.toFixed(1),
      warmBiasK: +warmBiasK.toFixed(1),
      apparentHeightKm: +apparentHeightKm.toFixed(1),
      surfaceFractionPct: Math.round((1 - emissivity) * 100),
      cloudFractionPct: Math.round(emissivity * 100),
    };
  }, [cloudHeightKm, emissivity, surfaceTempK]);

  // SVG vertical cross-section (0 to 18 km)
  const svgW = 540;
  const svgH = 290;
  const pad = { left: 52, right: 24, top: 28, bottom: 32 };
  const plotW = svgW - pad.left - pad.right;
  const plotH = svgH - pad.top - pad.bottom;

  const toY = (km: number) => pad.top + plotH - (km / 18) * plotH;

  return (
    <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-2xl p-5 shadow-[3px_3px_0_rgba(42,40,37,0.15)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between border-b-2 border-[#b9b3a8]/60 pb-3 mb-4 gap-2">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-md bg-[#8a3c8f] text-white text-xs font-mono font-bold uppercase tracking-wider border border-[#2a2825]">
            Radiative Transfer
          </span>
          <h4 className="text-sm md:text-base font-black text-[#1d1c19] flex items-center gap-1.5 font-mono">
            <Cloud className="w-4 h-4 text-[#8a3c8f]" />
            Cloud-Top Height &amp; Semitransparent Cirrus Bias (10.8 µm)
          </h4>
        </div>

        {/* Presets */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {presets.map((p) => (
            <button
              key={p.label}
              onClick={() => {
                setCloudHeightKm(p.height);
                setEmissivity(p.eps);
                setSurfaceTempK(p.surf);
              }}
              className="px-2 py-1 rounded-md text-[11px] font-mono font-bold bg-[#faf8f2] text-[#1d1c19] border border-[#2a2825] hover:bg-[#f3e8ff] cursor-pointer"
            >
              {p.label.split(' (')[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Vertical Atmospheric Cross-Section SVG */}
        <div className="lg:col-span-7 bg-[#faf8f2] border-2 border-[#2a2825] rounded-xl p-3">
          <div className="flex justify-between items-center text-xs font-mono text-[#53504a] mb-1 font-bold">
            <span>Tropical Troposphere Cross-Section (0–18 km)</span>
            <span className="text-[#8a3c8f]">Γ = 6.5 K/km</span>
          </div>

          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full select-none font-sans">
            <defs>
              <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#dbeafe" />
                <stop offset="100%" stopColor="#fef9ef" />
              </linearGradient>
            </defs>

            {/* Sky background */}
            <rect
              x={pad.left}
              y={pad.top}
              width={plotW}
              height={plotH}
              fill="url(#skyGrad)"
              stroke="#2a2825"
              strokeWidth="1.5"
            />

            {/* Altitude gridlines */}
            {[0, 3, 6, 9, 12, 15, 18].map((km) => (
              <g key={km}>
                <line
                  x1={pad.left}
                  y1={toY(km)}
                  x2={pad.left + plotW}
                  y2={toY(km)}
                  stroke="#b9b3a8"
                  strokeWidth="0.8"
                  strokeDasharray="3 3"
                />
                <text
                  x={pad.left - 6}
                  y={toY(km) + 3}
                  fill="#53504a"
                  fontSize="9.5"
                  fontWeight="bold"
                  textAnchor="end"
                  fontFamily="monospace"
                >
                  {km} km
                </text>
              </g>
            ))}

            {/* Tropopause line (~16.5 km) */}
            <line
              x1={pad.left}
              y1={toY(16.5)}
              x2={pad.left + plotW}
              y2={toY(16.5)}
              stroke="#10508f"
              strokeWidth="1.2"
              strokeDasharray="5 3"
            />
            <text
              x={pad.left + 8}
              y={toY(16.5) - 4}
              fill="#10508f"
              fontSize="8.5"
              fontWeight="bold"
              fontFamily="monospace"
            >
              Tropopause (~16.5 km)
            </text>

            {/* Satellite icon at top */}
            <g transform={`translate(${pad.left + plotW * 0.5}, ${pad.top - 10})`}>
              <rect x="-26" y="-8" width="52" height="16" rx="4" fill="#10508f" stroke="#2a2825" strokeWidth="1.2" />
              <text x="0" y="3" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
                INSAT-3D
              </text>
            </g>

            {/* Surface band */}
            <rect
              x={pad.left}
              y={toY(0) - 8}
              width={plotW}
              height="8"
              fill="#b45309"
              opacity="0.85"
            />
            <text
              x={pad.left + 10}
              y={toY(0) + 16}
              fill="#1d1c19"
              fontSize="9.5"
              fontWeight="bold"
              fontFamily="monospace"
            >
              Surface Ts = {surfaceTempK} K ({(surfaceTempK - 273.15).toFixed(0)}°C)
            </text>

            {/* Transmitted surface radiance arrow (1 - eps) */}
            {emissivity < 0.99 && (
              <g>
                <line
                  x1={pad.left + plotW * 0.34}
                  y1={toY(0) - 8}
                  x2={pad.left + plotW * 0.34}
                  y2={pad.top + 6}
                  stroke="#d97706"
                  strokeWidth={Math.max(1.2, (1 - emissivity) * 4)}
                  strokeDasharray="4 2"
                />
                <text
                  x={pad.left + plotW * 0.34 - 6}
                  y={toY(cloudHeightKm * 0.45)}
                  fill="#b45309"
                  fontSize="8.5"
                  fontWeight="bold"
                  textAnchor="end"
                  fontFamily="monospace"
                >
                  (1−ε)B(Ts): {physics.surfaceFractionPct}%
                </text>
              </g>
            )}

            {/* Cloud Layer */}
            <g>
              <rect
                x={pad.left + plotW * 0.16}
                y={toY(cloudHeightKm) - 10}
                width={plotW * 0.68}
                height="20"
                rx="10"
                fill="#ffffff"
                fillOpacity={Math.max(0.22, emissivity)}
                stroke="#2a2825"
                strokeWidth="1.8"
              />
              <text
                x={pad.left + plotW * 0.5}
                y={toY(cloudHeightKm) + 3}
                fill="#1d1c19"
                fontSize="9.5"
                fontWeight="bold"
                textAnchor="middle"
                fontFamily="monospace"
              >
                True Cloud Top: {cloudHeightKm.toFixed(1)} km (Tc = {physics.trueCloudTempK} K)
              </text>
            </g>

            {/* Cloud emitted radiance arrow */}
            <line
              x1={pad.left + plotW * 0.66}
              y1={toY(cloudHeightKm) - 10}
              x2={pad.left + plotW * 0.66}
              y2={pad.top + 6}
              stroke="#8a3c8f"
              strokeWidth={Math.max(1.2, emissivity * 4)}
            />
            <text
              x={pad.left + plotW * 0.66 + 6}
              y={toY(Math.min(16.2, cloudHeightKm + 1.5))}
              fill="#8a3c8f"
              fontSize="8.5"
              fontWeight="bold"
              fontFamily="monospace"
            >
              εB(Tc): {physics.cloudFractionPct}%
            </text>

            {/* Apparent Cloud Height marker (if biased) */}
            {Math.abs(cloudHeightKm - physics.apparentHeightKm) > 0.3 && (
              <g>
                <line
                  x1={pad.left + plotW * 0.12}
                  y1={toY(physics.apparentHeightKm)}
                  x2={pad.left + plotW * 0.88}
                  y2={toY(physics.apparentHeightKm)}
                  stroke="#b2342c"
                  strokeWidth="1.8"
                  strokeDasharray="6 3"
                />
                <text
                  x={pad.left + plotW * 0.5}
                  y={toY(physics.apparentHeightKm) + 12}
                  fill="#b2342c"
                  fontSize="9"
                  fontWeight="bold"
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  Apparent Height from Tb: {physics.apparentHeightKm} km (Tb = {physics.apparentTbK} K)
                </text>
              </g>
            )}
          </svg>
        </div>

        {/* Right Controls & Readout */}
        <div className="lg:col-span-5 space-y-3.5">
          {/* Sliders */}
          <div className="bg-[#faf8f2] border-2 border-[#2a2825] rounded-xl p-4 space-y-3.5">
            <div>
              <div className="flex justify-between text-xs font-mono font-bold text-[#1d1c19] mb-1">
                <span>Cloud-Top Height (z_c)</span>
                <span className="text-[#10508f]">{cloudHeightKm.toFixed(1)} km</span>
              </div>
              <input
                type="range"
                min="1.0"
                max="17.0"
                step="0.5"
                value={cloudHeightKm}
                onChange={(e) => setCloudHeightKm(parseFloat(e.target.value))}
                className="w-full accent-[#10508f] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-mono font-bold text-[#1d1c19] mb-1">
                <span>Cloud Emissivity (ε)</span>
                <span className="text-[#8a3c8f]">{emissivity.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.05"
                value={emissivity}
                onChange={(e) => setEmissivity(parseFloat(e.target.value))}
                className="w-full accent-[#8a3c8f] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#86817a] font-mono mt-0.5">
                <span>0.1 (Thin Cirrus)</span>
                <span>1.0 (Thick Cb)</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-mono font-bold text-[#1d1c19] mb-1">
                <span>Surface Temp (T_s)</span>
                <span className="text-[#b45309]">{surfaceTempK} K ({(surfaceTempK - 273.15).toFixed(0)}°C)</span>
              </div>
              <input
                type="range"
                min="285"
                max="315"
                step="1"
                value={surfaceTempK}
                onChange={(e) => setSurfaceTempK(parseInt(e.target.value, 10))}
                className="w-full accent-[#b45309] cursor-pointer"
              />
            </div>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 bg-[#faf8f2] border-2 border-[#2a2825] rounded-xl">
              <div className="text-[10px] font-mono font-bold text-[#53504a] uppercase">
                True Cloud Temp (Tc)
              </div>
              <div className="text-lg font-black font-mono text-[#10508f]">
                {physics.trueCloudTempK} K
              </div>
              <div className="text-[10px] font-mono text-[#53504a]">
                {(physics.trueCloudTempK - 273.15).toFixed(1)}°C at {cloudHeightKm.toFixed(1)} km
              </div>
            </div>

            <div className="p-3 bg-[#fff5f5] border-2 border-[#b2342c] rounded-xl">
              <div className="text-[10px] font-mono font-bold text-[#b2342c] uppercase flex items-center gap-1">
                <Thermometer className="w-3 h-3" />
                Satellite Tb (10.8 µm)
              </div>
              <div className="text-lg font-black font-mono text-[#b2342c]">
                {physics.apparentTbK} K
              </div>
              <div className="text-[10px] font-mono text-[#b2342c] font-bold">
                Warm Bias: +{physics.warmBiasK} K
              </div>
            </div>
          </div>

          {/* Cirrus Bias Callout */}
          <div className="p-3 bg-[#fef9ef] border-2 border-[#b45309] rounded-xl text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-mono font-black text-[#b45309]">
              <AlertTriangle className="w-3.5 h-3.5" />
              Semitransparent Cirrus Bias
            </div>
            <p className="text-[11px] text-[#2a2825] leading-snug font-medium">
              {emissivity < 0.7 ? (
                <>
                  Because ε = {emissivity.toFixed(2)}, <strong>{physics.surfaceFractionPct}%</strong> of warm surface radiance leaks through the cloud! A single-channel IR retrieval misplaces this {cloudHeightKm.toFixed(1)} km cirrus down at <strong>{physics.apparentHeightKm} km</strong>.
                </>
              ) : (
                <>
                  At ε = {emissivity.toFixed(2)}, the cloud is nearly opaque. Satellite Tb ({physics.apparentTbK} K) closely matches true cloud-top temperature ({physics.trueCloudTempK} K).
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
