import React, { useState, useMemo } from 'react';
import {
  ATBD_PRODUCTS,
  AtbdProductId,
  AtbdProductSpec,
} from '../../data/atbdProductsData';
import { KaTeXMath } from '../common/KaTeXMath';
import {
  Sliders,
  Radio,
  BookOpen,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Layers,
} from 'lucide-react';

interface AtbdProductLabProps {
  productId: AtbdProductId;
}

// Physical constants for Planck radiance (W m^-2 sr^-1 um^-1)
const C1 = 1.191042e8; // 2 * h * c^2 in W * um^4 / (m^2 * sr)
const C2 = 14387.77; // h * c / k_B in um * K

function planckRadiance(lambdaUm: number, tempK: number): number {
  const denom = Math.exp(C2 / (lambdaUm * Math.max(tempK, 150))) - 1;
  return C1 / (Math.pow(lambdaUm, 5) * denom);
}

function inversePlanckBt(lambdaUm: number, radiance: number): number {
  const safeR = Math.max(radiance, 1e-9);
  return C2 / (lambdaUm * Math.log(C1 / (Math.pow(lambdaUm, 5) * safeR) + 1));
}

const SliderControl: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (val: number) => void;
  hint?: string;
}> = ({ label, value, min, max, step, unit, onChange, hint }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-xs font-mono">
      <span className="font-bold text-[#1d1c19]">{label}</span>
      <span className="font-black text-[#10508f] bg-[#f4f1ea] px-2 py-0.5 rounded border border-[#2a2825]">
        {value.toFixed(step < 0.01 ? 3 : step < 1 ? 2 : 1)} {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full accent-[#10508f] cursor-pointer"
    />
    {hint && <div className="text-[11px] text-[#53504a]">{hint}</div>}
  </div>
);

export const AtbdProductLab: React.FC<AtbdProductLabProps> = ({ productId }) => {
  const spec: AtbdProductSpec =
    ATBD_PRODUCTS.find((p) => p.id === productId) ?? ATBD_PRODUCTS[0];

  // --- 1. SST State ---
  const [sstSatellite, setSstSatellite] = useState<'3D' | '3DR'>('3D');
  const [sstT1, setSstT1] = useState<number>(298.5);
  const [sstDiff, setSstDiff] = useState<number>(2.1);
  const [sstTheta, setSstTheta] = useState<number>(25);
  const [sstClim, setSstClim] = useState<number>(301.2);

  // --- 2. OLR State ---
  const [olrTir1, setOlrTir1] = useState<number>(285);
  const [olrWv, setOlrWv] = useState<number>(242);
  const [olrTheta, setOlrTheta] = useState<number>(20);

  // --- 3. AOD & Fog State ---
  const [aodToaRefl, setAodToaRefl] = useState<number>(0.16);
  const [aodSurfRefl, setAodSurfRefl] = useState<number>(0.07);
  const [fogBt11, setFogBt11] = useState<number>(281.5);
  const [fogBt39, setFogBt39] = useState<number>(275.2);

  // --- 4. Fire & Smoke State ---
  const [fireFractionPct, setFireFractionPct] = useState<number>(0.15);
  const [fireTemp, setFireTemp] = useState<number>(850);
  const [fireBgTemp, setFireBgTemp] = useState<number>(302);
  const [fireSza, setFireSza] = useState<number>(35);

  // --- 5. Snow State ---
  const [snowVis, setSnowVis] = useState<number>(0.78);
  const [snowSwir, setSnowSwir] = useState<number>(0.11);
  const [snowTir1, setSnowTir1] = useState<number>(266);

  // --- 6. UTH State ---
  const [uthTbWv, setUthTbWv] = useState<number>(242);
  const [uthTheta, setUthTheta] = useState<number>(25);

  // --- 7. LST State ---
  const [lstTi, setLstTi] = useState<number>(306);
  const [lstDiff, setLstDiff] = useState<number>(2.4);
  const [lstEmissivity, setLstEmissivity] = useState<number>(0.96);
  const [lstDeltaEps, setLstDeltaEps] = useState<number>(0.006);
  const [lstVza, setLstVza] = useState<number>(25);

  // --- 8. Ozone State ---
  const [o3Bt11, setO3Bt11] = useState<number>(296);
  const [o3Bt97, setO3Bt97] = useState<number>(268);
  const [o3StratOffset, setO3StratOffset] = useState<number>(0);
  const [o3PriorDu, setO3PriorDu] = useState<number>(275);

  // --- Computed Results ---
  const sstResult = useMemo(() => {
    const coeffs =
      sstSatellite === '3D'
        ? { a0: 15.815, a1: 0.9519, a2: -0.8544, a3: 0.0075, a4: 0.534 }
        : { a0: 15.3364, a1: 0.9535, a2: -0.8215, a3: 0.0072, a4: 0.5144 };
    const secMinus1 = 1 / Math.cos((sstTheta * Math.PI) / 180) - 1;
    const sstK =
      coeffs.a0 +
      coeffs.a1 * sstT1 +
      coeffs.a2 * secMinus1 +
      coeffs.a3 * sstClim * sstDiff +
      coeffs.a4 * secMinus1 * sstDiff;
    const sstC = sstK - 273.15;
    const atmCorr = sstK - sstT1;
    const qcPass = Math.abs(sstK - sstClim) <= 4.5; // 3*sigma (~1.5 K typical daily std)
    return { sstK, sstC, atmCorr, secMinus1, qcPass };
  }, [sstSatellite, sstT1, sstDiff, sstTheta, sstClim]);

  const olrResult = useMemo(() => {
    // Educational Stefan-Boltzmann coupling TIR-1 & WV effective radiating temperature
    const sigma = 5.67037e-8;
    const tEff = 0.72 * olrTir1 + 0.28 * olrWv;
    const cosTheta = Math.cos((olrTheta * Math.PI) / 180);
    const limbFactor = Math.pow(Math.max(cosTheta, 0.2), 0.14);
    const olr = sigma * Math.pow(tEff, 4) * limbFactor;
    let regime = 'Clear / Moderate Tropics';
    if (olr < 180) regime = 'Deep Monsoon Convection (Cold Cloud Top)';
    else if (olr < 235) regime = 'Mid-Level Cloud / Active Convergence';
    else if (olr > 290) regime = 'Hot Clear Land / Subsidence Zone';
    return { olr, tEff, limbFactor, regime };
  }, [olrTir1, olrWv, olrTheta]);

  const aodFogResult = useMemo(() => {
    const excessRefl = aodToaRefl - aodSurfRefl;
    const brightSurfaceBlocked = aodSurfRefl >= 0.22;
    const aodEst = brightSurfaceBlocked ? 0 : Math.max(0, excessRefl / 0.11);
    let airQuality = 'Clean Background';
    if (brightSurfaceBlocked) airQuality = 'Masked (Surface > Critical Reflectance)';
    else if (aodEst > 0.8) airQuality = 'Severe Haze / Dust / Smoke Plume';
    else if (aodEst > 0.4) airQuality = 'Moderate Aerosol Loading';

    const fogDiff = fogBt11 - fogBt39;
    let fogClass = 'Clear Land / No Fog';
    if (fogBt11 < 270) fogClass = 'Cold High Cloud (Screened Out)';
    else if (fogDiff >= 5.5) fogClass = 'Dense IGP Radiation Fog (≥ 5.5 K)';
    else if (fogDiff >= 3.0) fogClass = 'Thin / Developing Fog (3.0–5.5 K)';
    else if (fogDiff >= 0.5) fogClass = 'Haze / Marginal Low Stratus';
    return { aodEst, excessRefl, brightSurfaceBlocked, airQuality, fogDiff, fogClass };
  }, [aodToaRefl, aodSurfRefl, fogBt11, fogBt39]);

  const fireResult = useMemo(() => {
    const f = fireFractionPct / 100;
    const r39 = f * planckRadiance(3.9, fireTemp) + (1 - f) * planckRadiance(3.9, fireBgTemp);
    const r11 = f * planckRadiance(10.8, fireTemp) + (1 - f) * planckRadiance(10.8, fireBgTemp);
    const bt39 = inversePlanckBt(3.9, r39);
    const bt11 = inversePlanckBt(10.8, r11);
    const deltaBt = bt39 - bt11;
    const t3Thresh = 300 + 15 * Math.cos((fireSza * Math.PI) / 180);
    const fireFlag = bt39 > t3Thresh && deltaBt > 8.0;
    return { bt39, bt11, deltaBt, t3Thresh, fireFlag };
  }, [fireFractionPct, fireTemp, fireBgTemp, fireSza]);

  const snowResult = useMemo(() => {
    const ndsi = (snowVis - snowSwir) / Math.max(snowVis + snowSwir, 0.001);
    const isColdCloud = snowTir1 < 252 && snowSwir > 0.25;
    let classification = 'Snow-Free Land / Rock';
    if (isColdCloud) classification = 'Ice / Water Cloud (High VIS + High SWIR)';
    else if (ndsi >= 0.4 && snowVis >= 0.35) classification = 'Snow Covered (NDSI ≥ 0.40)';
    else if (ndsi >= 0.2 && snowVis >= 0.25) classification = 'Mixed / Forested Snow';

    const fsc = ndsi >= 0.4 ? Math.min(99, Math.max(0, ((ndsi - 0.1) / 0.85) * 100)) : 0;
    const depthCm = fsc > 0 ? -(1 / 0.0333) * Math.log(1 - fsc / 100) : 0;
    return { ndsi, isColdCloud, classification, fsc, depthCm };
  }, [snowVis, snowSwir, snowTir1]);

  const uthResult = useMemo(() => {
    const cosTheta = Math.cos((uthTheta * Math.PI) / 180);
    const lnVal =
      uthTbWv > 240 ? -0.133 * uthTbWv + 35.32 : -0.165 * uthTbWv + 42.96;
    const rawUth = Math.exp(lnVal) * cosTheta;
    const uthPct = Math.min(100, Math.max(0, rawUth));
    let regime = 'Moderate Upper-Tropospheric Moisture';
    if (uthPct < 20) regime = 'Dry Subsidence Region';
    else if (uthPct > 70) regime = 'Moist Pre-Convective / Monsoon Core';
    return { uthPct, rawUth, regime };
  }, [uthTbWv, uthTheta]);

  const lstResult = useMemo(() => {
    const secVza = 1 / Math.cos((lstVza * Math.PI) / 180);
    // Representative tropical MODTRAN split-window coefficients (educational)
    const a0 = -0.35;
    const a1 = 1.012;
    const a2 = 1.45 * (1 + 0.35 * (secVza - 1));
    const a3 = 0.28;
    const a4 = 48.0;
    const a5 = -65.0;
    const lstK =
      a0 +
      a1 * lstTi +
      a2 * lstDiff +
      a3 * lstDiff * lstDiff +
      a4 * (1 - lstEmissivity) +
      a5 * lstDeltaEps;
    const lstC = lstK - 273.15;
    const emisCorr = a4 * (1 - lstEmissivity) + a5 * lstDeltaEps;
    const wvCorr = a2 * lstDiff + a3 * lstDiff * lstDiff;
    return { lstK, lstC, emisCorr, wvCorr, secVza };
  }, [lstTi, lstDiff, lstEmissivity, lstDeltaEps, lstVza]);

  const ozoneResult = useMemo(() => {
    // Educational 1D-Var linearized inversion around tropical 275 DU mean
    const absorptionDep = o3Bt11 - o3Bt97;
    const obsEstimate = 165 + 4.1 * absorptionDep - 1.8 * o3StratOffset;
    // Prior weight vs observation weight (Rodgers MAP blend)
    const wObs = 0.72;
    const retrievedDu = Math.min(480, Math.max(150, wObs * obsEstimate + (1 - wObs) * o3PriorDu));
    let regime = 'Normal Tropical / Subtropical Column';
    if (retrievedDu < 245) regime = 'Low Ozone (Deep Tropical / Tropopause Lift)';
    else if (retrievedDu > 315) regime = 'High Ozone (Mid-Latitude Trough / Stratospheric Intrusion)';
    return { absorptionDep, obsEstimate, retrievedDu, regime };
  }, [o3Bt11, o3Bt97, o3StratOffset, o3PriorDu]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-2xl p-5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider">
              <span style={{ color: spec.accentHex }}>{spec.atbdReference}</span>
              {spec.productCodes.map((code) => (
                <span
                  key={code}
                  className="px-2 py-0.5 rounded bg-[#f4f1ea] border border-[#2a2825] text-[#1d1c19] text-[10px]"
                >
                  {code}
                </span>
              ))}
            </div>
            <h2 className="text-xl md:text-2xl font-black text-[#1d1c19]">{spec.title}</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-xl bg-[#f4f1ea] border border-[#2a2825] space-y-1">
            <div className="text-[11px] font-mono font-black uppercase tracking-wider text-[#10508f]">
              Why It Matters
            </div>
            <p className="text-xs text-[#1d1c19] leading-relaxed font-medium">{spec.whyItMatters}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#f4f1ea] border border-[#2a2825] space-y-1">
            <div className="text-[11px] font-mono font-black uppercase tracking-wider text-[#1b6b3c]">
              What INSAT-3D Observes
            </div>
            <p className="text-xs text-[#1d1c19] leading-relaxed font-medium">{spec.whatInsatObserves}</p>
          </div>
        </div>

        {/* Channels Involved */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-mono font-black uppercase tracking-wider text-[#53504a]">
            <Radio className="w-3.5 h-3.5" />
            <span>INSAT-3D Channels Involved</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {spec.channels.map((ch) => (
              <div
                key={ch.band}
                className="p-2.5 rounded-xl border border-[#2a2825] bg-[#faf8f2] space-y-0.5"
              >
                <div className="flex items-center justify-between text-xs font-black text-[#1d1c19]">
                  <span>{ch.band}</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#fffdf8] border border-[#2a2825]">
                    {ch.resolution}
                  </span>
                </div>
                <div className="font-mono text-[11px] font-bold" style={{ color: spec.accentHex }}>
                  {ch.wavelength}
                </div>
                <div className="text-[11px] text-[#53504a] leading-snug">{ch.role}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main 2-Column Lab Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Physics, Workflow & Math */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-2xl p-5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] space-y-4">
            <div className="flex items-center gap-2 text-xs font-mono font-black uppercase tracking-wider text-[#10508f]">
              <BookOpen className="w-4 h-4" />
              <span>Physical Principle & ATBD Workflow</span>
            </div>
            <p className="text-xs text-[#1d1c19] leading-relaxed font-medium">
              {spec.physicalPrinciple}
            </p>
            <div className="space-y-2">
              <div className="text-[11px] font-mono font-black uppercase tracking-wider text-[#53504a] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>Operational Processing Pipeline</span>
              </div>
              <ol className="space-y-1.5">
                {spec.workflowSteps.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs text-[#1d1c19] bg-[#f4f1ea] p-2.5 rounded-xl border border-[#2a2825]"
                  >
                    <span
                      className="shrink-0 w-5 h-5 rounded-full text-white font-mono font-black text-[11px] flex items-center justify-center"
                      style={{ backgroundColor: spec.accentHex }}
                    >
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed font-medium">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Mathematical Formulation */}
          <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-2xl p-5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono font-black uppercase tracking-wider text-[#8a3c8f]">
              <FlaskConical className="w-4 h-4" />
              <span>Mathematical Formulation</span>
            </div>
            {spec.equations.map((eq, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="text-xs font-bold text-[#1d1c19]">{eq.label}</div>
                <div className="p-3 bg-[#f4f1ea] rounded-xl border border-[#2a2825] overflow-x-auto">
                  <KaTeXMath math={eq.latex} block={true} className="text-[#1d1c19] text-xs" />
                </div>
                <div className="text-[11px] text-[#53504a] font-medium">{eq.notes}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Interactive Parameter Simulator */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-2xl p-5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-mono font-black uppercase tracking-wider text-[#1b6b3c]">
                <Sliders className="w-4 h-4" />
                <span>Interactive Parameter Simulator</span>
              </div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#f4f1ea] border border-[#2a2825] text-[#53504a]">
                LIVE MODEL
              </span>
            </div>

            {/* --- 1. SST SIMULATOR --- */}
            {productId === 'sst' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  {(['3D', '3DR'] as const).map((sat) => (
                    <button
                      key={sat}
                      onClick={() => setSstSatellite(sat)}
                      className={`px-3 py-1 rounded-lg font-mono text-xs font-bold border-2 border-[#2a2825] cursor-pointer ${
                        sstSatellite === sat
                          ? 'bg-[#10508f] text-white'
                          : 'bg-[#f4f1ea] text-[#1d1c19]'
                      }`}
                    >
                      INSAT-{sat} Coeffs
                    </button>
                  ))}
                </div>
                <SliderControl
                  label="TIR-1 Brightness Temp (T₁)"
                  value={sstT1}
                  min={284}
                  max={306}
                  step={0.1}
                  unit="K"
                  onChange={setSstT1}
                />
                <SliderControl
                  label="Split-Window Diff (T₁ - T₂)"
                  value={sstDiff}
                  min={0.2}
                  max={4.5}
                  step={0.1}
                  unit="K"
                  onChange={setSstDiff}
                  hint="Higher difference = more atmospheric water vapor"
                />
                <SliderControl
                  label="Satellite Zenith Angle (θ)"
                  value={sstTheta}
                  min={0}
                  max={60}
                  step={1}
                  unit="°"
                  onChange={setSstTheta}
                />
                <SliderControl
                  label="Climatological First Guess (Tsfc)"
                  value={sstClim}
                  min={288}
                  max={306}
                  step={0.1}
                  unit="K"
                  onChange={setSstClim}
                />
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-3 rounded-xl bg-[#eef5fc] border-2 border-[#2a2825]">
                    <div className="text-[10px] font-mono font-bold text-[#53504a] uppercase">
                      Retrieved Skin SST
                    </div>
                    <div className="text-xl font-black text-[#10508f]">
                      {sstResult.sstK.toFixed(2)} K
                    </div>
                    <div className="text-xs font-mono font-bold text-[#1d1c19]">
                      ({sstResult.sstC.toFixed(2)} °C)
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#f4f1ea] border-2 border-[#2a2825]">
                    <div className="text-[10px] font-mono font-bold text-[#53504a] uppercase">
                      Atmospheric Correction
                    </div>
                    <div className="text-xl font-black text-[#1d1c19]">
                      {sstResult.atmCorr >= 0 ? '+' : ''}
                      {sstResult.atmCorr.toFixed(2)} K
                    </div>
                    <div className="text-[11px] font-mono text-[#53504a]">
                      sec(θ)-1 = {sstResult.secMinus1.toFixed(2)} |{' '}
                      {sstResult.qcPass ? 'QC PASS' : 'QC REJECT (>3σ)'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* --- 2. OLR SIMULATOR --- */}
            {productId === 'olr' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => { setOlrTir1(212); setOlrWv(218); setOlrTheta(15); }}
                    className="px-2.5 py-1 rounded-lg bg-[#f4f1ea] border border-[#2a2825] text-[11px] font-mono font-bold cursor-pointer hover:bg-[#eae5d9]"
                  >
                    Monsoon Deep Convection
                  </button>
                  <button
                    onClick={() => { setOlrTir1(298); setOlrWv(248); setOlrTheta(20); }}
                    className="px-2.5 py-1 rounded-lg bg-[#f4f1ea] border border-[#2a2825] text-[11px] font-mono font-bold cursor-pointer hover:bg-[#eae5d9]"
                  >
                    Clear Tropical Ocean
                  </button>
                  <button
                    onClick={() => { setOlrTir1(312); setOlrWv(258); setOlrTheta(25); }}
                    className="px-2.5 py-1 rounded-lg bg-[#f4f1ea] border border-[#2a2825] text-[11px] font-mono font-bold cursor-pointer hover:bg-[#eae5d9]"
                  >
                    Hot Thar Desert
                  </button>
                </div>
                <SliderControl
                  label="TIR-1 Brightness Temp"
                  value={olrTir1}
                  min={195}
                  max={318}
                  step={1}
                  unit="K"
                  onChange={setOlrTir1}
                />
                <SliderControl
                  label="WV (6.7 µm) Brightness Temp"
                  value={olrWv}
                  min={205}
                  max={265}
                  step={1}
                  unit="K"
                  onChange={setOlrWv}
                  hint="Lower WV BT = moister mid-troposphere absorbing LW flux"
                />
                <SliderControl
                  label="Satellite Zenith Angle (θ)"
                  value={olrTheta}
                  min={0}
                  max={65}
                  step={1}
                  unit="°"
                  onChange={setOlrTheta}
                />
                <div className="p-4 rounded-xl bg-[#fef3ee] border-2 border-[#2a2825] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono font-bold uppercase text-[#53504a]">
                      Estimated Broadband OLR
                    </span>
                    <span className="text-[11px] font-mono font-bold text-[#7c2d12]">
                      ATBD Range: 50–400 W/m²
                    </span>
                  </div>
                  <div className="text-2xl font-black text-[#7c2d12]">
                    {olrResult.olr.toFixed(1)} W m⁻²
                  </div>
                  <div className="text-xs font-bold text-[#1d1c19]">{olrResult.regime}</div>
                  <div className="text-[11px] font-mono text-[#53504a]">
                    Effective Teff = {olrResult.tEff.toFixed(1)} K | Limb Factor = {olrResult.limbFactor.toFixed(3)}
                  </div>
                </div>
              </div>
            )}

            {/* --- 3. AOD & FOG SIMULATOR --- */}
            {productId === 'aod-fog' && (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-[#f4f1ea] border border-[#2a2825] space-y-3">
                  <div className="text-[11px] font-mono font-black uppercase text-[#b45309]">
                    Part A: Aerosol Optical Depth (Daytime VIS)
                  </div>
                  <SliderControl
                    label="Rayleigh-Corrected TOA VIS Reflectance"
                    value={aodToaRefl}
                    min={0.04}
                    max={0.45}
                    step={0.01}
                    unit=""
                    onChange={setAodToaRefl}
                  />
                  <SliderControl
                    label="28-Day Clear Surface Reflectance (CCI)"
                    value={aodSurfRefl}
                    min={0.03}
                    max={0.28}
                    step={0.01}
                    unit=""
                    onChange={setAodSurfRefl}
                  />
                  <div className="flex items-center justify-between pt-1">
                    <div>
                      <div className="text-xs font-black text-[#1d1c19]">
                        Estimated AOD (0.65 µm):{' '}
                        <span className="text-[#b45309]">
                          {aodFogResult.brightSurfaceBlocked ? 'MASKED' : aodFogResult.aodEst.toFixed(2)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#53504a] font-medium">
                        {aodFogResult.airQuality}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#fef8ec] border border-[#2a2825] space-y-3">
                  <div className="text-[11px] font-mono font-black uppercase text-[#b45309]">
                    Part B: Nighttime Fog Detector (BT₁₁ - BT₃.₉)
                  </div>
                  <SliderControl
                    label="TIR-1 Brightness Temp (10.8 µm)"
                    value={fogBt11}
                    min={262}
                    max={295}
                    step={0.5}
                    unit="K"
                    onChange={setFogBt11}
                  />
                  <SliderControl
                    label="MIR Brightness Temp (3.9 µm)"
                    value={fogBt39}
                    min={258}
                    max={295}
                    step={0.5}
                    unit="K"
                    onChange={setFogBt39}
                  />
                  <div className="flex items-center justify-between pt-1">
                    <div>
                      <div className="text-xs font-black text-[#1d1c19]">
                        ΔT_fog = {aodFogResult.fogDiff.toFixed(1)} K
                      </div>
                      <div className="text-[11px] font-bold text-[#b45309]">
                        {aodFogResult.fogClass}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* --- 4. FIRE & SMOKE SIMULATOR --- */}
            {productId === 'fire-smoke' && (
              <div className="space-y-4">
                <SliderControl
                  label="Sub-Pixel Fire Area Fraction (f)"
                  value={fireFractionPct}
                  min={0.0}
                  max={2.0}
                  step={0.02}
                  unit="%"
                  onChange={setFireFractionPct}
                  hint="4 km × 4 km pixel = 1,600 ha; 0.10% = 1.6 ha active flame"
                />
                <SliderControl
                  label="Fire Flame Temperature (T_fire)"
                  value={fireTemp}
                  min={450}
                  max={1150}
                  step={10}
                  unit="K"
                  onChange={setFireTemp}
                />
                <SliderControl
                  label="Background Land Temp (T_bg)"
                  value={fireBgTemp}
                  min={285}
                  max={320}
                  step={1}
                  unit="K"
                  onChange={setFireBgTemp}
                />
                <SliderControl
                  label="Solar Zenith Angle (θ₀)"
                  value={fireSza}
                  min={0}
                  max={85}
                  step={1}
                  unit="°"
                  onChange={setFireSza}
                />
                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  <div className="p-2.5 rounded-xl bg-[#fef2f2] border-2 border-[#2a2825]">
                    <div className="text-[10px] font-mono font-bold text-[#53504a]">MIR BT₃.₉</div>
                    <div className="text-lg font-black text-[#b91c1c]">
                      {fireResult.bt39.toFixed(1)} K
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#f4f1ea] border-2 border-[#2a2825]">
                    <div className="text-[10px] font-mono font-bold text-[#53504a]">TIR-1 BT₁₀.₈</div>
                    <div className="text-lg font-black text-[#1d1c19]">
                      {fireResult.bt11.toFixed(1)} K
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#f4f1ea] border-2 border-[#2a2825]">
                    <div className="text-[10px] font-mono font-bold text-[#53504a]">ΔBT (MIR-TIR)</div>
                    <div className="text-lg font-black text-[#b91c1c]">
                      +{fireResult.deltaBt.toFixed(1)} K
                    </div>
                  </div>
                </div>
                <div
                  className={`p-3 rounded-xl border-2 border-[#2a2825] text-xs font-bold flex items-center justify-between ${
                    fireResult.fireFlag
                      ? 'bg-[#b91c1c] text-white'
                      : 'bg-[#f4f1ea] text-[#1d1c19]'
                  }`}
                >
                  <span>
                    {fireResult.fireFlag
                      ? 'ACTIVE FIRE DETECTED (Exceeds T₃ & ΔBT)'
                      : 'No Fire Flagged'}
                  </span>
                  <span className="font-mono text-[11px]">
                    T₃ thresh: {fireResult.t3Thresh.toFixed(1)} K
                  </span>
                </div>
              </div>
            )}

            {/* --- 5. SNOW COVER & DEPTH SIMULATOR --- */}
            {productId === 'snow' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => { setSnowVis(0.82); setSnowSwir(0.08); setSnowTir1(264); }}
                    className="px-2.5 py-1 rounded-lg bg-[#f4f1ea] border border-[#2a2825] text-[11px] font-mono font-bold cursor-pointer"
                  >
                    Fresh Himalayan Snow
                  </button>
                  <button
                    onClick={() => { setSnowVis(0.75); setSnowSwir(0.55); setSnowTir1(245); }}
                    className="px-2.5 py-1 rounded-lg bg-[#f4f1ea] border border-[#2a2825] text-[11px] font-mono font-bold cursor-pointer"
                  >
                    Bright Cloud Over Mountains
                  </button>
                  <button
                    onClick={() => { setSnowVis(0.22); setSnowSwir(0.28); setSnowTir1(282); }}
                    className="px-2.5 py-1 rounded-lg bg-[#f4f1ea] border border-[#2a2825] text-[11px] font-mono font-bold cursor-pointer"
                  >
                    Bare Alpine Rock
                  </button>
                </div>
                <SliderControl
                  label="VIS Reflectance (0.65 µm)"
                  value={snowVis}
                  min={0.05}
                  max={0.95}
                  step={0.01}
                  unit=""
                  onChange={setSnowVis}
                />
                <SliderControl
                  label="SWIR Reflectance (1.6 µm)"
                  value={snowSwir}
                  min={0.02}
                  max={0.75}
                  step={0.01}
                  unit=""
                  onChange={setSnowSwir}
                  hint="Snow absorbs strongly here (< 0.15); clouds stay bright (> 0.40)"
                />
                <SliderControl
                  label="TIR-1 Brightness Temp"
                  value={snowTir1}
                  min={235}
                  max={295}
                  step={1}
                  unit="K"
                  onChange={setSnowTir1}
                />
                <div className="p-4 rounded-xl bg-[#f0f9ff] border-2 border-[#2a2825] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-[#53504a]">NDSI</span>
                    <span className="text-xl font-black text-[#0369a1]">
                      {snowResult.ndsi.toFixed(3)}
                    </span>
                  </div>
                  <div className="text-xs font-black text-[#1d1c19]">
                    {snowResult.classification}
                  </div>
                  <div className="text-[11px] font-mono text-[#53504a]">
                    Est. Fractional Snow: {snowResult.fsc.toFixed(0)}% | ATBD Depth:{' '}
                    {snowResult.depthCm.toFixed(1)} cm (saturates ~27 cm)
                  </div>
                </div>
              </div>
            )}

            {/* --- 6. UTH SIMULATOR --- */}
            {productId === 'uth' && (
              <div className="space-y-4">
                <SliderControl
                  label="WV (6.7 µm) Brightness Temp (Tb_WV)"
                  value={uthTbWv}
                  min={225}
                  max={265}
                  step={0.5}
                  unit="K"
                  onChange={setUthTbWv}
                  hint="Bilinear breakpoint at 240 K (ATBD Ch. 15)"
                />
                <SliderControl
                  label="Satellite Zenith Angle (θ)"
                  value={uthTheta}
                  min={0}
                  max={65}
                  step={1}
                  unit="°"
                  onChange={setUthTheta}
                />
                <div className="p-4 rounded-xl bg-[#f0fdfa] border-2 border-[#2a2825] space-y-1.5">
                  <div className="text-[11px] font-mono font-bold uppercase text-[#53504a]">
                    Retrieved UTH (600–300 hPa Layer)
                  </div>
                  <div className="text-3xl font-black text-[#0f766e]">
                    {uthResult.uthPct.toFixed(1)}% RH
                  </div>
                  <div className="text-xs font-bold text-[#1d1c19]">{uthResult.regime}</div>
                  <div className="text-[11px] font-mono text-[#53504a]">
                    Branch: {uthTbWv > 240 ? 'Tb_WV > 240 K (-0.133 slope)' : 'Tb_WV ≤ 240 K (-0.165 slope)'} | Unclamped: {uthResult.rawUth.toFixed(1)}%
                  </div>
                </div>
              </div>
            )}

            {/* --- 7. LST SIMULATOR --- */}
            {productId === 'lst' && (
              <div className="space-y-4">
                <SliderControl
                  label="TIR-1 Brightness Temp (T_i)"
                  value={lstTi}
                  min={275}
                  max={328}
                  step={0.5}
                  unit="K"
                  onChange={setLstTi}
                />
                <SliderControl
                  label="Split-Window Diff (T_i - T_j)"
                  value={lstDiff}
                  min={0.0}
                  max={5.0}
                  step={0.1}
                  unit="K"
                  onChange={setLstDiff}
                />
                <SliderControl
                  label="Mean Surface Emissivity (ε̄)"
                  value={lstEmissivity}
                  min={0.88}
                  max={0.99}
                  step={0.005}
                  unit=""
                  onChange={setLstEmissivity}
                  hint="0.91 = dry quartz sand, 0.98 = dense vegetation"
                />
                <SliderControl
                  label="Emissivity Difference (Δε = ε₁ - ε₂)"
                  value={lstDeltaEps}
                  min={-0.02}
                  max={0.02}
                  step={0.002}
                  unit=""
                  onChange={setLstDeltaEps}
                />
                <SliderControl
                  label="View Zenith Angle (θ_v)"
                  value={lstVza}
                  min={0}
                  max={55}
                  step={1}
                  unit="°"
                  onChange={setLstVza}
                />
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-[#fff7ed] border-2 border-[#2a2825]">
                    <div className="text-[10px] font-mono font-bold text-[#53504a] uppercase">
                      Retrieved Skin LST
                    </div>
                    <div className="text-xl font-black text-[#9a3412]">
                      {lstResult.lstK.toFixed(2)} K
                    </div>
                    <div className="text-xs font-mono font-bold text-[#1d1c19]">
                      ({lstResult.lstC.toFixed(2)} °C)
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#f4f1ea] border-2 border-[#2a2825] text-[11px] font-mono space-y-0.5">
                    <div className="font-bold text-[#1d1c19]">
                      WV Corr: +{lstResult.wvCorr.toFixed(2)} K
                    </div>
                    <div className="font-bold text-[#1d1c19]">
                      Emis Corr: {lstResult.emisCorr >= 0 ? '+' : ''}
                      {lstResult.emisCorr.toFixed(2)} K
                    </div>
                    <div className="text-[#53504a]">sec(θ_v) = {lstResult.secVza.toFixed(2)}</div>
                  </div>
                </div>
              </div>
            )}

            {/* --- 8. TOTAL OZONE SIMULATOR --- */}
            {productId === 'ozone' && (
              <div className="space-y-4">
                <SliderControl
                  label="Sounder Ch. 8 Window BT (11.03 µm)"
                  value={o3Bt11}
                  min={275}
                  max={312}
                  step={0.5}
                  unit="K"
                  onChange={setO3Bt11}
                />
                <SliderControl
                  label="Sounder Ch. 9 Ozone BT (9.71 µm)"
                  value={o3Bt97}
                  min={242}
                  max={282}
                  step={0.5}
                  unit="K"
                  onChange={setO3Bt97}
                  hint="Stronger ozone column depresses 9.7 µm BT relative to 11 µm"
                />
                <SliderControl
                  label="Stratospheric Temp Offset"
                  value={o3StratOffset}
                  min={-8}
                  max={8}
                  step={0.5}
                  unit="K"
                  onChange={setO3StratOffset}
                />
                <SliderControl
                  label="First-Guess Climatology (X₀)"
                  value={o3PriorDu}
                  min={230}
                  max={340}
                  step={1}
                  unit="DU"
                  onChange={setO3PriorDu}
                />
                <div className="p-4 rounded-xl bg-[#f5f3ff] border-2 border-[#2a2825] space-y-1.5">
                  <div className="text-[11px] font-mono font-bold uppercase text-[#53504a]">
                    Retrieved Total Column Ozone (5×5 FOV)
                  </div>
                  <div className="text-3xl font-black text-[#6d28d9]">
                    {ozoneResult.retrievedDu.toFixed(0)} DU
                  </div>
                  <div className="text-xs font-bold text-[#1d1c19]">{ozoneResult.regime}</div>
                  <div className="text-[11px] font-mono text-[#53504a]">
                    9.7 µm Depression (BT₁₁ - BT₉.₇): {ozoneResult.absorptionDep.toFixed(1)} K
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Validation & Limitations */}
      <div className="bg-[#fffdf8] border-2 border-[#2a2825] rounded-2xl p-5 shadow-[3px_3px_0_rgba(42,40,37,0.15)] space-y-4">
        <div className="text-xs font-mono font-black uppercase tracking-wider text-[#1d1c19]">
          Validation, Simulator Transparency & Operational Limitations
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-3.5 rounded-xl bg-[#f4f1ea] border border-[#2a2825] space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-black uppercase text-[#1b6b3c]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Documented ATBD Methodology</span>
            </div>
            <ul className="space-y-1 text-xs text-[#1d1c19] list-disc pl-4">
              {spec.documentedMethodology.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="p-3.5 rounded-xl bg-[#f4f1ea] border border-[#2a2825] space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-black uppercase text-[#10508f]">
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Educational Simulator Model</span>
            </div>
            <ul className="space-y-1 text-xs text-[#1d1c19] list-disc pl-4">
              {spec.simulatorNotes.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="p-3.5 rounded-xl bg-[#f4f1ea] border border-[#2a2825] space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-black uppercase text-[#b45309]">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Operational Limitations</span>
            </div>
            <ul className="space-y-1 text-xs text-[#1d1c19] list-disc pl-4">
              {spec.limitations.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
