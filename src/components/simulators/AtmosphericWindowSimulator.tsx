import React, { useState, useMemo } from 'react';
import { Eye, Layers, Sparkles, Info } from 'lucide-react';
import { INSAT_IMAGER_CHANNELS } from '../../data/channelsData';

type GasKey = 'h2o' | 'co2' | 'o3' | 'ch4';

interface GasConfig {
  id: GasKey;
  label: string;
  formula: string;
  color: string;
  bands: string;
}

const GAS_CONFIGS: GasConfig[] = [
  { id: 'h2o', label: 'Water Vapour', formula: 'H₂O', color: '#14b8a6', bands: '2.7 µm, 6.3 µm (ν₂), >12.5 µm' },
  { id: 'co2', label: 'Carbon Dioxide', formula: 'CO₂', color: '#f59e0b', bands: '2.7 µm, 4.3 µm (ν₃), 15 µm (ν₂)' },
  { id: 'o3', label: 'Ozone', formula: 'O₃', color: '#8a3c8f', bands: '0.6 µm (weak), 9.6 µm' },
  { id: 'ch4', label: 'Methane', formula: 'CH₄', color: '#d6197f', bands: '3.3 µm, 7.7 µm' },
];

function gaussian(x: number, center: number, sigma: number, strength: number): number {
  const z = (x - center) / sigma;
  return strength * Math.exp(-0.5 * z * z);
}

/**
 * Physically motivated optical depth tau(lambda) for 0.4 to 15.0 um
 * so that:
 * - 0.55-0.75 um (VIS) & 1.55-1.70 um (SWIR) are clean windows
 * - 3.80-4.00 um (MIR) sits between 2.7/3.3 and 4.3 um CO2
 * - 6.50-7.10 um (WV) is ~98-100% opaque due to H2O v2 band
 * - 9.6 um has sharp O3 absorption
 * - 10.2-11.3 um (TIR-1) is the cleanest thermal window (~85-92% trans)
 * - 11.5-12.5 um (TIR-2) has slightly higher H2O continuum absorption
 * - 13.5-15.0 um is opaque due to CO2 v2 + H2O rotational band
 */
function computeGasOpticalDepth(lambda: number, gas: GasKey, h2oScale: number): number {
  switch (gas) {
    case 'h2o': {
      const tau =
        gaussian(lambda, 0.94, 0.05, 0.18) +
        gaussian(lambda, 1.13, 0.06, 0.25) +
        gaussian(lambda, 1.38, 0.08, 1.4) +
        gaussian(lambda, 1.87, 0.1, 1.8) +
        gaussian(lambda, 2.7, 0.22, 4.5) +
        gaussian(lambda, 5.9, 0.45, 3.8) +
        gaussian(lambda, 6.75, 0.5, 5.2) +
        gaussian(lambda, 7.6, 0.4, 2.0) +
        // Water vapour continuum in TIR-2 (11.5-12.5) and rotational tail > 13 um
        gaussian(lambda, 12.6, 1.1, 0.24) +
        (lambda > 12.5 ? Math.pow((lambda - 12.5) / 2.5, 1.7) * 1.4 : 0);
      return tau * h2oScale;
    }
    case 'co2': {
      return (
        gaussian(lambda, 2.0, 0.08, 0.35) +
        gaussian(lambda, 2.72, 0.12, 2.4) +
        gaussian(lambda, 4.28, 0.14, 5.0) +
        gaussian(lambda, 14.8, 0.95, 5.5) +
        gaussian(lambda, 13.6, 0.45, 1.4)
      );
    }
    case 'o3': {
      return (
        gaussian(lambda, 0.6, 0.06, 0.07) +
        gaussian(lambda, 9.62, 0.22, 2.1)
      );
    }
    case 'ch4': {
      return (
        gaussian(lambda, 2.3, 0.1, 0.25) +
        gaussian(lambda, 3.32, 0.16, 1.6) +
        gaussian(lambda, 7.72, 0.28, 1.4)
      );
    }
  }
}

export const AtmosphericWindowSimulator: React.FC = () => {
  const [activeGases, setActiveGases] = useState<Record<GasKey, boolean>>({
    h2o: true,
    co2: true,
    o3: true,
    ch4: true,
  });
  const [h2oScale, setH2oScale] = useState<number>(1.0); // 0.2 (dry) to 1.5 (humid tropical)
  const [probeWavelength, setProbeWavelength] = useState<number>(10.8);
  const [selectedBandId, setSelectedBandId] = useState<string>('tir1');

  const toggleGas = (gas: GasKey) => {
    setActiveGases((prev) => ({ ...prev, [gas]: !prev[gas] }));
  };

  // Sample spectrum from 0.4 to 15.0 um
  const spectrumPoints = useMemo(() => {
    const pts: { lambda: number; transmittance: number }[] = [];
    for (let l = 0.4; l <= 15.01; l += 0.08) {
      let totalTau = 0.03; // minimal Rayleigh/aerosol baseline
      (Object.keys(activeGases) as GasKey[]).forEach((g) => {
        if (activeGases[g]) {
          totalTau += computeGasOpticalDepth(l, g, h2oScale);
        }
      });
      const trans = Math.exp(-totalTau) * 100;
      pts.push({ lambda: +l.toFixed(2), transmittance: trans });
    }
    return pts;
  }, [activeGases, h2oScale]);

  // Compute diagnostics at probeWavelength
  const probeStats = useMemo(() => {
    const contribs: { gas: GasConfig; tau: number }[] = [];
    let totalTau = 0.03;
    GAS_CONFIGS.forEach((g) => {
      if (activeGases[g.id]) {
        const tau = computeGasOpticalDepth(probeWavelength, g.id, h2oScale);
        totalTau += tau;
        if (tau > 0.08) {
          contribs.push({ gas: g, tau });
        }
      }
    });
    contribs.sort((a, b) => b.tau - a.tau);
    const transPct = +(Math.exp(-totalTau) * 100).toFixed(1);
    const regime =
      transPct >= 70
        ? 'Clean Atmospheric Window'
        : transPct >= 30
        ? 'Partial Absorption Band'
        : 'Opaque Absorption Band';
    return { transPct, regime, contribs };
  }, [probeWavelength, activeGases, h2oScale]);

  const selectedBand =
    INSAT_IMAGER_CHANNELS.find((c) => c.id === selectedBandId) || INSAT_IMAGER_CHANNELS[4];

  // Band wavelength ranges for shading
  const bandRanges: Record<string, [number, number]> = {
    vis: [0.55, 0.75],
    swir: [1.55, 1.7],
    mir: [3.8, 4.0],
    wv: [6.5, 7.1],
    tir1: [10.2, 11.3],
    tir2: [11.5, 12.5],
  };

  // SVG layout
  const svgW = 620;
  const svgH = 245;
  const pad = { left: 48, right: 20, top: 24, bottom: 36 };
  const plotW = svgW - pad.left - pad.right;
  const plotH = svgH - pad.top - pad.bottom;

  const toX = (l: number) => pad.left + ((l - 0.4) / (15.0 - 0.4)) * plotW;
  const toY = (trans: number) => pad.top + plotH - (trans / 100) * plotH;

  const areaPath = useMemo(() => {
    if (spectrumPoints.length === 0) return '';
    const line = spectrumPoints
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.lambda).toFixed(1)} ${toY(p.transmittance).toFixed(1)}`)
      .join(' ');
    const lastX = toX(spectrumPoints[spectrumPoints.length - 1].lambda).toFixed(1);
    const firstX = toX(spectrumPoints[0].lambda).toFixed(1);
    const baseY = toY(0).toFixed(1);
    return `${line} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  }, [spectrumPoints]);

  const strokePath = useMemo(() => {
    return spectrumPoints
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.lambda).toFixed(1)} ${toY(p.transmittance).toFixed(1)}`)
      .join(' ');
  }, [spectrumPoints]);

  return (
    <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-2xl p-5 shadow-[3px_3px_0_rgba(42,40,37,0.15)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between border-b-2 border-[#b9b3a8]/60 pb-3 mb-4 gap-2">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-md bg-[#10508f] text-white text-xs font-mono font-bold uppercase tracking-wider border border-[#2a2825]">
            Spectrum Lab
          </span>
          <h4 className="text-sm md:text-base font-black text-[#1d1c19] flex items-center gap-1.5 font-mono">
            <Eye className="w-4 h-4 text-[#10508f]" />
            Atmospheric Transmission &amp; INSAT-3D VHRR Windows (0.4–15 µm)
          </h4>
        </div>

        {/* Presets */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => {
              setActiveGases({ h2o: true, co2: true, o3: true, ch4: true });
              setH2oScale(1.0);
            }}
            className="px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-[#faf8f2] text-[#1d1c19] border border-[#2a2825] hover:bg-[#e9f5ec] cursor-pointer"
          >
            Tropical Standard
          </button>
          <button
            onClick={() => {
              setActiveGases({ h2o: true, co2: true, o3: true, ch4: true });
              setH2oScale(0.25);
            }}
            className="px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-[#faf8f2] text-[#1d1c19] border border-[#2a2825] hover:bg-[#dceeff] cursor-pointer"
          >
            Dry Upper Troposphere
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* SVG Spectrum Plot */}
        <div className="lg:col-span-8 bg-[#faf8f2] border-2 border-[#2a2825] rounded-xl p-3">
          <div className="flex justify-between items-center text-xs font-mono text-[#53504a] mb-1 font-bold">
            <span>Atmospheric Transmittance (%) — Surface to Space</span>
            <span className="text-[#10508f]">
              Probe: {probeWavelength.toFixed(2)} µm ({probeStats.transPct}% trans.)
            </span>
          </div>

          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full select-none font-sans">
            <rect
              x={pad.left}
              y={pad.top}
              width={plotW}
              height={plotH}
              fill="#ffffff"
              stroke="#2a2825"
              strokeWidth="1.5"
            />

            {/* Horizontal gridlines */}
            {[25, 50, 75, 100].map((pct) => (
              <g key={pct}>
                <line
                  x1={pad.left}
                  y1={toY(pct)}
                  x2={pad.left + plotW}
                  y2={toY(pct)}
                  stroke="#e5e0d3"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text
                  x={pad.left - 6}
                  y={toY(pct) + 3}
                  fill="#53504a"
                  fontSize="9"
                  fontWeight="bold"
                  textAnchor="end"
                  fontFamily="monospace"
                >
                  {pct}%
                </text>
              </g>
            ))}

            {/* Vertical gridlines */}
            {[1, 2, 4, 6, 8, 10, 12, 14].map((wl) => (
              <g key={wl}>
                <line
                  x1={toX(wl)}
                  y1={pad.top}
                  x2={toX(wl)}
                  y2={pad.top + plotH}
                  stroke="#e5e0d3"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
                <text
                  x={toX(wl)}
                  y={svgH - 12}
                  fill="#53504a"
                  fontSize="9.5"
                  fontWeight="bold"
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  {wl} µm
                </text>
              </g>
            ))}

            {/* INSAT-3D VHRR 6 Band Highlights */}
            {INSAT_IMAGER_CHANNELS.map((ch) => {
              const [lo, hi] = bandRanges[ch.id] || [ch.centralWavelength - 0.1, ch.centralWavelength + 0.1];
              const x1 = toX(lo);
              const w = Math.max(toX(hi) - x1, 5);
              const isSelected = selectedBandId === ch.id;
              return (
                <g
                  key={ch.id}
                  onClick={() => {
                    setSelectedBandId(ch.id);
                    setProbeWavelength(ch.centralWavelength);
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    x={x1}
                    y={pad.top}
                    width={w}
                    height={plotH}
                    fill={ch.primaryColor}
                    opacity={isSelected ? 0.34 : 0.16}
                    stroke={isSelected ? '#2a2825' : ch.primaryColor}
                    strokeWidth={isSelected ? 1.5 : 0.8}
                  />
                  <text
                    x={x1 + w / 2}
                    y={pad.top - 6}
                    fill="#1d1c19"
                    fontSize="8.5"
                    fontWeight="bold"
                    textAnchor="middle"
                    fontFamily="monospace"
                  >
                    {ch.id.toUpperCase()}
                  </text>
                </g>
              );
            })}

            {/* Transmittance Filled Area & Curve */}
            <path d={areaPath} fill="#10508f" opacity="0.18" />
            <path d={strokePath} fill="none" stroke="#10508f" strokeWidth="2.2" />

            {/* Probe Line */}
            <line
              x1={toX(probeWavelength)}
              y1={pad.top}
              x2={toX(probeWavelength)}
              y2={pad.top + plotH}
              stroke="#d6197f"
              strokeWidth="1.8"
              strokeDasharray="4 2"
            />
            <circle
              cx={toX(probeWavelength)}
              cy={toY(probeStats.transPct)}
              r="4.5"
              fill="#d6197f"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          </svg>

          {/* Wavelength Probe Slider */}
          <div className="mt-2 px-1">
            <div className="flex justify-between text-[11px] font-mono text-[#53504a] mb-1">
              <span>Scrub Wavelength λ:</span>
              <span className="font-bold text-[#d6197f]">{probeWavelength.toFixed(2)} µm</span>
            </div>
            <input
              type="range"
              min="0.4"
              max="15.0"
              step="0.05"
              value={probeWavelength}
              onChange={(e) => setProbeWavelength(parseFloat(e.target.value))}
              className="w-full accent-[#d6197f] cursor-pointer"
            />
          </div>
        </div>

        {/* Right Controls: Gas Toggles & Band Inspector */}
        <div className="lg:col-span-4 space-y-3.5">
          {/* Gas Toggles */}
          <div className="bg-[#faf8f2] border-2 border-[#2a2825] rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-mono font-black text-[#1d1c19] uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5 text-[#10508f]" />
              Atmospheric Absorbers
            </div>

            <div className="grid grid-cols-2 gap-2">
              {GAS_CONFIGS.map((g) => {
                const enabled = activeGases[g.id];
                return (
                  <button
                    key={g.id}
                    onClick={() => toggleGas(g.id)}
                    className={`p-2 rounded-lg border-2 text-left transition-all cursor-pointer ${
                      enabled
                        ? 'bg-[#fffdf8] border-[#2a2825] shadow-[2px_2px_0_#2a2825]'
                        : 'bg-[#f4f1ea] border-[#b9b3a8] opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-black text-xs text-[#1d1c19]">
                        {g.formula}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-[#2a2825]"
                        style={{ backgroundColor: enabled ? g.color : '#d1cdc3' }}
                      />
                    </div>
                    <div className="text-[10px] text-[#53504a] font-medium truncate">
                      {g.label}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* H2O Column Density Slider */}
            {activeGases.h2o && (
              <div className="pt-2 border-t border-[#b9b3a8]/60">
                <div className="flex justify-between text-[11px] font-mono font-bold text-[#1d1c19] mb-1">
                  <span>H₂O Column Burden</span>
                  <span className="text-[#14b8a6]">{Math.round(h2oScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1.5"
                  step="0.05"
                  value={h2oScale}
                  onChange={(e) => setH2oScale(parseFloat(e.target.value))}
                  className="w-full accent-[#14b8a6] cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* INSAT-3D VHRR Band Selector */}
          <div className="bg-[#faf8f2] border-2 border-[#2a2825] rounded-xl p-3.5 space-y-2">
            <div className="text-[11px] font-mono font-black text-[#1d1c19] uppercase tracking-wider">
              Inspect INSAT-3D Band
            </div>
            <div className="flex flex-wrap gap-1.5">
              {INSAT_IMAGER_CHANNELS.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => {
                    setSelectedBandId(ch.id);
                    setProbeWavelength(ch.centralWavelength);
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold border cursor-pointer transition-all ${
                    selectedBandId === ch.id
                      ? 'bg-[#10508f] text-white border-[#2a2825] shadow-[1px_1px_0_#2a2825]'
                      : 'bg-[#fffdf8] text-[#53504a] border-[#b9b3a8] hover:border-[#2a2825]'
                  }`}
                >
                  {ch.id.toUpperCase()} ({ch.centralWavelength} µm)
                </button>
              ))}
            </div>

            <div className="p-2.5 bg-[#fffdf8] rounded-lg border border-[#2a2825] text-xs space-y-1">
              <div className="font-bold text-[#1d1c19] flex items-center justify-between">
                <span>{selectedBand.name}</span>
                <span className="font-mono text-[10px] text-[#10508f]">
                  {selectedBand.wavelengthBand}
                </span>
              </div>
              <p className="text-[11px] text-[#53504a] leading-snug">
                {selectedBand.principalAbsorberOrWindow}
              </p>
            </div>
          </div>

          {/* Probe Diagnostics */}
          <div className="p-3 bg-[#e9f5ec] border-2 border-[#1c7a4a] rounded-xl text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-mono font-black text-[#1c7a4a]">
              <Sparkles className="w-3.5 h-3.5" />
              {probeStats.regime}
            </div>
            <div className="text-[11px] text-[#2a2825] leading-snug font-medium">
              {probeStats.contribs.length > 0 ? (
                <>
                  Dominant absorber(s) at {probeWavelength.toFixed(2)} µm:{' '}
                  <strong>{probeStats.contribs.map((c) => c.gas.formula).join(', ')}</strong>.
                </>
              ) : (
                <>
                  Minimal molecular absorption at {probeWavelength.toFixed(2)} µm — photons travel freely from surface/cloud top to satellite.
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Physical Takeaway */}
      <div className="mt-4 p-3 bg-[#faf8f2] border border-[#b9b3a8] rounded-xl flex items-start gap-2.5 text-xs text-[#53504a]">
        <Info className="w-4 h-4 text-[#10508f] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[#1d1c19]">Why 10.8 µm vs 6.8 µm?</strong> Between 10.2 and 12.5 µm (TIR-1 &amp; TIR-2), neither H₂O, CO₂, nor O₃ absorbs strongly, forming the primary <em>thermal infrared atmospheric window</em>. By contrast, the H₂O ν₂ vibration-rotation band around 6.5–7.1 µm is optically opaque: surface photons are absorbed within the lowest kilometres, so the WV channel only sees emission from mid-to-upper tropospheric moisture.
        </p>
      </div>
    </div>
  );
};
