export type AtbdProductId =
  | 'sst'
  | 'olr'
  | 'aod-fog'
  | 'fire-smoke'
  | 'snow'
  | 'uth'
  | 'lst'
  | 'ozone';

export interface AtbdChannelBadge {
  band: string;
  wavelength: string;
  resolution: string;
  role: string;
}

export interface AtbdProductSpec {
  id: AtbdProductId;
  shortTitle: string;
  title: string;
  productCodes: string[];
  atbdReference: string;
  accentHex: string;
  accentBgLight: string;
  whyItMatters: string;
  whatInsatObserves: string;
  channels: AtbdChannelBadge[];
  physicalPrinciple: string;
  workflowSteps: string[];
  equations: {
    label: string;
    latex: string;
    notes: string;
  }[];
  documentedMethodology: string[];
  simulatorNotes: string[];
  limitations: string[];
}

export const ATBD_PRODUCTS: AtbdProductSpec[] = [
  {
    id: 'sst',
    shortTitle: 'SST (Split-Window)',
    title: 'Sea Surface Temperature (SST)',
    productCodes: ['3DIMG_L2B_SST', '3RIMG_L2B_SST', '3RIMG_L3B_SST_DLY'],
    atbdReference: 'ATBD Rev V1.1 (2018) & Ch. 5',
    accentHex: '#10508f',
    accentBgLight: '#eef5fc',
    whyItMatters:
      'Tropical ocean skin temperature over the Bay of Bengal and Arabian Sea drives monsoon onset, cyclogenesis, and marine heatwaves. Half-hourly geostationary SST captures diurnal warming cycles that polar orbiters miss.',
    whatInsatObserves:
      'Ocean surface thermal emission in the atmospheric window (10.3–12.5 µm) after strict cloud masking. Because tropical air holds high water vapor, single-channel brightness temperature is cooler than true sea skin temperature by 2–8 K.',
    channels: [
      { band: 'TIR-1 (Ch. 5)', wavelength: '10.3 – 11.2 µm', resolution: '4 km', role: 'Primary surface window BT' },
      { band: 'TIR-2 (Ch. 6)', wavelength: '11.5 – 12.5 µm', resolution: '4 km', role: 'Stronger H₂O continuum absorption' },
      { band: 'MIR (Ch. 3)', wavelength: '3.80 – 4.00 µm', resolution: '4 km', role: 'Nighttime multi-channel correction' },
    ],
    physicalPrinciple:
      'Water vapor continuum absorption is stronger at 12.0 µm (TIR-2) than at 10.8 µm (TIR-1). Therefore, the split-window difference (T₁ - T₂) is directly proportional to intervening column water vapor and can be used to extrapolate back to true skin SST, scaled by satellite zenith path length (sec θ - 1).',
    workflowSteps: [
      'Convert raw 10-bit grey counts to calibrated brightness temperatures (TIR-1, TIR-2) and compute satellite zenith angle θ.',
      'Apply Land/Sea mask (USGS 4 km) and Cloud Mask to retain only clear-sky ocean pixels.',
      'Apply Non-Linear Split-Window (NLSST) regression using daily Reynolds climatological Tsfc as first-guess weighting.',
      'Quality-control retrieved SST against climatology: reject pixels outside SST_clim ± 3σ.',
    ],
    equations: [
      {
        label: 'INSAT-3D/3DR Operational Daytime NLSST (Rev V1.1)',
        latex:
          'SST = a_0 + a_1 T_1 + a_2(\\sec\\theta - 1) + a_3 T_{\\text{sfc}}(T_1 - T_2) + a_4(\\sec\\theta - 1)(T_1 - T_2)',
        notes:
          'INSAT-3D: a₀=15.8150, a₁=0.9519, a₂=-0.8544, a₃=0.0075, a₄=0.5340 | INSAT-3DR: a₀=15.3364, a₁=0.9535, a₂=-0.8215, a₃=0.0072, a₄=0.5144',
      },
    ],
    documentedMethodology: [
      'Uses exact INSAT-3D and INSAT-3DR daytime NLSST coefficients from ATBD Rev V1.1 (Gangwar & Thapliyal, 2018).',
      'Includes the 3σ climatological quality-control gate and limb path factor (sec θ - 1).',
    ],
    simulatorNotes: [
      'In this interactive lab, you directly vary T₁, (T₁ - T₂), view angle θ, and climatological Tsfc to observe how each term contributes to the final atmospheric correction.',
    ],
    limitations: [
      'Infrared sensors measure the top ~10 µm ocean skin, which can differ from bulk buoy temperatures by 0.2–0.5 K during calm, sunny afternoons.',
      'Persistent monsoon cloud cover and Saharan/Arabian dust plumes can bias retrievals cool if undetected by the cloud mask.',
      'Theoretical noise-limited accuracy is ~0.7–0.8 K.',
    ],
  },
  {
    id: 'olr',
    shortTitle: 'OLR',
    title: 'Outgoing Longwave Radiation (OLR)',
    productCodes: ['3DIMG_L2B_OLR'],
    atbdReference: 'ATBD May 2015, Ch. 3',
    accentHex: '#7c2d12',
    accentBgLight: '#fef3ee',
    whyItMatters:
      'OLR measures the total thermal energy (4–100 µm) escaping Earth to space. Over India, low OLR (< 200 W/m²) marks deep monsoon convection and Madden-Julian Oscillation (MJO) active phases, while high OLR (> 280 W/m²) marks clear, hot subsiding regions.',
    whatInsatObserves:
      'INSAT-3D Imager does not carry a broadband radiometer like CERES. Instead, it observes three narrowband thermal channels (WV, TIR-1, TIR-2) and converts them into broadband flux (50–400 W/m²).',
    channels: [
      { band: 'WV (Ch. 4)', wavelength: '6.50 – 7.10 µm', resolution: '8 km', role: 'Mid-tropospheric humidity (400–700 hPa)' },
      { band: 'TIR-1 (Ch. 5)', wavelength: '10.3 – 11.3 µm', resolution: '4 km', role: 'Surface / cloud-top emission' },
      { band: 'TIR-2 (Ch. 6)', wavelength: '11.5 – 12.5 µm', resolution: '4 km', role: 'Boundary layer water vapor & cirrus' },
    ],
    physicalPrinciple:
      'Broadband OLR is governed by Stefan-Boltzmann emission (σT⁴) modulated by atmospheric water vapor absorption and cloud-top height. Cold, high-altitude convective cloud tops emit far less longwave flux than warm, cloud-free desert or ocean surfaces.',
    workflowSteps: [
      'Convert 10-bit grey counts of WV, TIR-1, and TIR-2 to calibrated narrowband radiances N_i(θ).',
      'Compute pixel satellite zenith angle θ for limb-darkening angular distribution correction.',
      'Apply Genetic Algorithm (GA) trained narrowband-to-broadband regression (trained on SBDART radiative transfer simulations over 2,311 TIGR-3 profiles & collocated CERES fluxes).',
      'Merge retrieved OLR (W/m²) with geolocation over 50°S–50°N, 35°E–135°E.',
    ],
    equations: [
      {
        label: 'Narrowband-to-Broadband Flux Mapping (ATBD Eq. 4–5)',
        latex:
          'OLR = F\\!\\left(\\theta,\\, N_{\\text{WV}},\\, N_{\\text{TIR1}},\\, N_{\\text{TIR2}}\\right), \\qquad N_i(\\theta) = \\int_{\\Delta\\lambda_i} I(\\lambda,\\theta)\\,\\eta_i(\\lambda)\\,d\\lambda',
        notes: 'Trained with Genetic Algorithm (GA) against SBDART DISORT & Terra/Aqua CERES SSF.',
      },
      {
        label: 'Educational Effective Blackbody Flux (Stefan-Boltzmann)',
        latex: 'F_{\\text{eff}} = \\sigma\\, T_{\\text{eff}}^4 \\cdot \\cos^{\\alpha}(\\theta), \\qquad \\sigma = 5.67037 \\times 10^{-8}\\text{ W m}^{-2}\\text{ K}^{-4}',
        notes: 'Simulator uses an educational Stefan-Boltzmann model coupling TIR-1 and WV effective radiating temperature.',
      },
    ],
    documentedMethodology: [
      'Operational ATBD uses SBDART radiative transfer (ALG-1) and CERES collocation (ALG-2) with Genetic Algorithm symbolic regression (RMSE ~7–9 W/m², ~3%).',
    ],
    simulatorNotes: [
      'Because the proprietary GA polynomial coefficients are stored in operational lookup tables, this simulator uses a physically calibrated Stefan-Boltzmann effective-temperature model combining TIR-1, WV humidity attenuation, and limb-darkening.',
    ],
    limitations: [
      'Narrowband-to-broadband Angular Distribution Model (ADM) errors increase at high satellite zenith angles (> 55°).',
      'No direct ground in-situ OLR network exists; validation relies on CERES (20 km) and Megha-Tropiques ScaRaB (50 km).',
    ],
  },
  {
    id: 'aod-fog',
    shortTitle: 'AOD & Fog',
    title: 'Aerosol Optical Depth (AOD) & Fog',
    productCodes: ['3DIMG_L2G_AOD', '3DIMG_L2C_FOG'],
    atbdReference: 'AOD ATBD Rev V3 (2021) & ATBD Ch. 17',
    accentHex: '#b45309',
    accentBgLight: '#fef8ec',
    whyItMatters:
      'Winter radiation fog over the Indo-Gangetic Plains (IGP) disrupts aviation, rail, and road transport, while aerosols (dust, biomass smoke, urban haze) alter monsoon radiative forcing and air quality.',
    whatInsatObserves:
      'For AOD: solar-reflected visible radiance (0.65 µm) compared against a 28-day darkest Clear Composite Image (CCI). For Nighttime Fog: the brightness temperature difference between TIR-1 (10.8 µm) and MIR (3.9 µm).',
    channels: [
      { band: 'VIS (Ch. 1)', wavelength: '0.55 – 0.75 µm', resolution: '1–4 km', role: 'Aerosol backscattering & daytime fog' },
      { band: 'MIR (Ch. 3)', wavelength: '3.80 – 4.00 µm', resolution: '4 km', role: 'Low droplet emissivity at night (ε ≈ 0.70)' },
      { band: 'TIR-1 (Ch. 5)', wavelength: '10.3 – 11.3 µm', resolution: '4 km', role: 'High droplet emissivity (ε ≈ 0.98) & cloud screen' },
    ],
    physicalPrinciple:
      'Over dark surfaces, atmospheric aerosols scatter extra sunlight back to space, raising TOA visible reflectance above the clear-sky surface baseline. At night, small fog droplets (2–10 µm) have lower emissivity at 3.9 µm than at 10.8 µm, making fog appear colder in MIR so (BT₁₁ - BT₃.₉) becomes strongly positive.',
    workflowSteps: [
      'AOD: Cloud-mask using TIR-1 (< 273 K) and 3×3 spatial std-dev tests; correct TOA VIS reflectance for Rayleigh & O₃/H₂O gas absorption.',
      'AOD: Build 28-day Clear Composite Image (CCI) surface reflectance and invert current-day reflectance via continental/marine aerosol LUTs.',
      'Fog (Night): Screen high clouds (BT₁₁ < 270 K) and snow; compute ΔT_fog = BT₁₁ - BT₃.₉.',
      'Fog: Flag thin-to-thick IGP fog where ΔT_fog exceeds dynamic thresholds (typically 3.0–7.0 K).',
    ],
    equations: [
      {
        label: 'Nighttime Fog Emissivity Difference (ATBD Ch. 17)',
        latex: '\\Delta T_{\\text{fog}} = BT_{10.8} - BT_{3.9} > 3.0\\text{ K} \\quad (\\text{IGP thick fog: } 5.5\\text{–}7.0\\text{ K})',
        notes: 'Clear sky < 0.5 K; water-droplet fog shows strong positive ΔT at night.',
      },
      {
        label: 'Aerosol Optical Depth Inversion Concept (AOD Rev V3)',
        latex: '\\rho_{\\text{TOA}}^{\\text{corr}} = \\rho_{\\text{surf}}^{\\text{CCI}} + \\Delta\\rho_{\\text{aer}}\\!\\left(\\tau_{0.65},\\, \\omega_0,\\, \\mu_0,\\, \\mu_v\\right), \\qquad \\rho_{\\text{surf}}^{\\text{CCI}} < \\rho_{\\text{crit}}',
        notes: 'Retrieval is restricted to dark/vegetated surfaces below critical reflectance.',
      },
    ],
    documentedMethodology: [
      'AOD Rev V3 (Mishra, 2021) uses Rayleigh-corrected 28-day CCI, dynamic background aerosol climatology, and critical reflectance masking.',
      'Fog ATBD (Chaurasia, 2014) documents the 5.5–7.0 K threshold over the Indo-Gangetic Plains.',
    ],
    simulatorNotes: [
      'The AOD calculator uses an educational single-scattering reflectance excess approximation rather than the full 6S/DISORT pre-computed LUT.',
      'The Fog detector directly evaluates the ATBD nighttime BT₁₁ - BT₃.₉ thresholds.',
    ],
    limitations: [
      'AOD retrieval fails over bright deserts (Thar) and snow where surface reflectance exceeds critical reflectance.',
      'Daytime 3.9 µm includes reflected sunlight, so the BT₁₁ - BT₃.₉ fog test only works at night; daytime fog relies on 15-day temporal differencing in VIS.',
    ],
  },
  {
    id: 'fire-smoke',
    shortTitle: 'Fire & Smoke',
    title: 'Active Fire & Smoke Identification',
    productCodes: ['3DIMG_L2P_FIR', '3DIMG_L2P_SMK', 'Biomass Burning FRP'],
    atbdReference: 'ATBD Ch. 8–9 & Incremental ATBD Ch. 2',
    accentHex: '#b91c1c',
    accentBgLight: '#fef2f2',
    whyItMatters:
      'Forest fires in Northeast India, central India, and Himalayan foothills, plus seasonal crop-residue burning in Punjab/Haryana, release intense heat, PM₂.₅ smoke plumes, and trace gases.',
    whatInsatObserves:
      'Even a tiny active fire covering 0.1% of a 4 km × 4 km pixel dramatically boosts 3.9 µm MIR radiance while barely changing 10.8 µm TIR-1. Smoke plumes are tracked using intermediate VIS reflectance and thermal contrast.',
    channels: [
      { band: 'MIR (Ch. 3)', wavelength: '3.70 – 3.95 µm', resolution: '4 km', role: 'Peak sensitivity to 450–1200 K fires' },
      { band: 'TIR-1 (Ch. 5)', wavelength: '10.2 – 11.3 µm', resolution: '4 km', role: 'Ambient ~300 K background reference' },
      { band: 'TIR-2 (Ch. 6)', wavelength: '11.5 – 12.5 µm', resolution: '4 km', role: 'Cloud screening & Smoke PCI' },
      { band: 'VIS (Ch. 1)', wavelength: '0.55 – 0.75 µm', resolution: '1 km', role: 'Smoke plume albedo & sun-glint mask' },
    ],
    physicalPrinciple:
      'By Wien’s displacement law (λ_max = 2897 / T µm), 800 K flames peak near 3.6 µm—right inside INSAT-3D’s MIR band! Near 3.9 µm, Planck radiance scales roughly as T¹⁰ (versus T⁴ at 11 µm), creating an enormous ΔBT = BT₃.₉ - BT₁₀.₈ signature for sub-pixel fires.',
    workflowSteps: [
      'Mask clouds, water bodies, and deserts; apply solar zenith logic (sunlit if 0° < θ₀ < 86.5°).',
      'Compute dynamic sunlit MIR threshold: T₃ = 300 + 15 cos(θ₀) K and contextual background statistics.',
      'Flag active fire pixels where MIR BT and (BT₃.₉ - BT₁₀.₈) exceed contextual background + thresholds.',
      'For Smoke: run 5-pass VIS/MIR/TIR thresholding + sun-glint mask (θ_r > 20°) + Pseudo Channel Index CLD.',
    ],
    equations: [
      {
        label: 'Sub-Pixel Planck Mixture & Wien Peak (ATBD Ch. 8)',
        latex:
          'L_\\lambda^{\\text{pix}} = f\\, B_\\lambda(T_{\\text{fire}}) + (1 - f)\\, B_\\lambda(T_{\\text{bg}}), \\qquad \\lambda_{\\max} = \\frac{2897}{T}\\;\\mu\\text{m}',
        notes: 'A 0.1% fire (f = 0.001) at 900 K raises pixel BT₃.₉ far more than BT₁₀.₈.',
      },
      {
        label: 'Dynamic Solar MIR Threshold & Smoke PCI (ATBD Ch. 8 & 9)',
        latex:
          'T_{3,\\text{thresh}} = 300 + 15\\cos(\\theta_0)\\;\\text{K}, \\qquad \\text{CLD} = \\frac{\\text{TIR2} - \\text{VIS}}{\\text{TIR2} + \\text{VIS}}',
        notes: 'CLD separates semi-transparent smoke plumes from opaque water/ice clouds.',
      },
    ],
    documentedMethodology: [
      'Uses exact Planck radiative mixture physics at 3.9 µm and 10.8 µm plus the ATBD sunlit threshold equation T₃ = 300 + 15 cos(θ₀).',
    ],
    simulatorNotes: [
      'The simulator integrates exact Planck radiance for fire fraction f and background (1 - f) and inverts Planck’s law to display pixel-averaged BT₃.₉, BT₁₀.₈, and ΔBT.',
    ],
    limitations: [
      'INSAT-3D’s 4 km MIR footprint cannot resolve fire perimeter geometry—only pixel-level fire presence and Fire Radiative Power (FRP).',
      'Hot bare rock/desert surfaces and solar glint can trigger daytime false alarms without strict contextual masking.',
    ],
  },
  {
    id: 'snow',
    shortTitle: 'Snow Cover & Depth',
    title: 'Snow Cover Mapping & Depth',
    productCodes: ['3DIMG_L2C_SNW', 'SCM & FSC (Incremental 2020)'],
    atbdReference: 'ATBD Ch. 6–7 & Incremental ATBD Ch. 1',
    accentHex: '#0369a1',
    accentBgLight: '#f0f9ff',
    whyItMatters:
      'Himalayan snowpack feeds the Indus, Ganga, and Brahmaputra river basins. Daily snow cover and fractional snow area drive snowmelt runoff forecasting, hydropower planning, and avalanche monitoring.',
    whatInsatObserves:
      'Snow reflects strongly in visible light (0.65 µm) just like clouds, but absorbs strongly in shortwave infrared (1.6 µm), whereas clouds remain bright in SWIR.',
    channels: [
      { band: 'VIS (Ch. 1)', wavelength: '0.52 – 0.72 µm', resolution: '1 km', role: 'High snow reflectance (~0.80)' },
      { band: 'SWIR (Ch. 2)', wavelength: '1.55 – 1.70 µm', resolution: '1 km', role: 'Low snow reflectance (< 0.15) vs high cloud' },
      { band: 'TIR-1 (Ch. 5)', wavelength: '10.3 – 11.3 µm', resolution: '4 km', role: 'Thermal cloud screening' },
    ],
    physicalPrinciple:
      'Ice crystals absorb strongly around 1.6 µm (SWIR), creating a sharp spectral drop between VIS and SWIR. The Normalized Difference Snow Index (NDSI) exploits this contrast to separate snow from both bare rock/soil and most water clouds.',
    workflowSteps: [
      'Convert VIS and SWIR counts to top-of-atmosphere reflectance; apply topographic and atmospheric corrections.',
      'Mask water bodies (AWiFS mask) and cold high clouds using TIR-1 thermal thresholds.',
      'Compute pixel-by-pixel NDSI = (VIS - SWIR) / (VIS + SWIR).',
      'Classify snow where NDSI ≥ 0.40 (lowered in forested terrain with NDVI) and estimate Fractional Snow Cover (FSC) and empirical depth.',
    ],
    equations: [
      {
        label: 'Normalized Difference Snow Index (ATBD Ch. 6)',
        latex: '\\text{NDSI} = \\frac{\\rho_{\\text{VIS}} - \\rho_{\\text{SWIR}}}{\\rho_{\\text{VIS}} + \\rho_{\\text{SWIR}}} \\ge 0.40',
        notes: 'Threshold 0.40 validated at Dhundi test site (Himachal Pradesh) for ≥ 75% snow cover.',
      },
      {
        label: 'Empirical Snow Depth Relation (ATBD Ch. 7)',
        latex: 'D = -\\frac{1}{a}\\ln\\!\\left(1 - \\frac{F}{100}\\right), \\qquad a = 0.0333\\text{ cm}^{-1}',
        notes: 'Saturates near ~27 cm at F → 100%; deeper Himalayan snowpacks require region-specific calibration.',
      },
    ],
    documentedMethodology: [
      'Implements the exact NDSI ≥ 0.40 criterion from ATBD Ch. 6 and the exponential snow-fraction-to-depth formula (a = 0.0333) from ATBD Ch. 7.',
    ],
    simulatorNotes: [
      'Interactive sliders let you test fresh snow, melting/dirty snow, clouds (high VIS + high SWIR), and bare rock to see how NDSI cleanly separates snow from clouds.',
    ],
    limitations: [
      'Optical/SWIR snow depth saturates around 27 cm; optical sensors cannot penetrate thick snowpack (microwave SAR/radiometers are needed for SWE).',
      'Dense Himalayan forests and steep mountain shadows lower NDSI below 0.40.',
    ],
  },
  {
    id: 'uth',
    shortTitle: 'UTH (Humidity)',
    title: 'Upper Tropospheric Humidity (UTH)',
    productCodes: ['3DIMG_L2B_UTH', '3DIMG_L3B_UTH_DLY'],
    atbdReference: 'ATBD May 2015, Ch. 15',
    accentHex: '#0f766e',
    accentBgLight: '#f0fdfa',
    whyItMatters:
      'Water vapor between 600 and 300 hPa (~4–9 km altitude) is Earth’s strongest greenhouse feedback and controls convective pre-conditioning ahead of monsoon depressions and tropical cyclones.',
    whatInsatObserves:
      'Brightness temperature in the 6.5–7.1 µm Water Vapor (WV) absorption band, averaged over 16 × 16 pixel segments after screening out middle and high clouds.',
    channels: [
      { band: 'WV (Ch. 4)', wavelength: '6.50 – 7.10 µm', resolution: '8 km', role: 'Weighting function peaks at 600–300 hPa' },
      { band: 'TIR-1 (Ch. 5)', wavelength: '10.3 – 11.3 µm', resolution: '4 km', role: 'Cloud-top screening for clear/low-cloud segments' },
    ],
    physicalPrinciple:
      'A moister upper troposphere raises the effective emission altitude to colder layers, lowering the observed WV brightness temperature (Tb_WV). Radiative transfer theory (Soden & Bretherton / Schmetz) yields a tight log-linear relationship between ln(UTH / cos θ) and Tb_WV.',
    workflowSteps: [
      'Divide the WV image into 16 × 16 pixel segments to suppress instrument noise and partial cloud contamination.',
      'Exclude pixels contaminated by medium or high clouds using IR/WV cloud screening.',
      'Compute satellite viewing zenith angle θ from geostationary geometry (sub-satellite point 74°E / 82°E).',
      'Apply the piecewise bilinear SBDART-derived log-linear regression at Tb_WV = 240 K.',
    ],
    equations: [
      {
        label: 'Bilinear Log-Linear UTH Retrieval (ATBD Ch. 15, Fig. 1)',
        latex:
          '\\ln\\!\\left(\\frac{\\text{UTH}}{\\cos\\theta}\\right) = \\begin{cases} -0.133\\, T_{b,\\text{WV}} + 35.32 & T_{b,\\text{WV}} > 240\\text{ K} \\; (R^2 = 0.9989) \\\\ -0.165\\, T_{b,\\text{WV}} + 42.96 & T_{b,\\text{WV}} < 240\\text{ K} \\; (R^2 = 0.9965) \\end{cases}',
        notes: 'UTH in % relative humidity (weighted mean over ~600–300 hPa).',
      },
    ],
    documentedMethodology: [
      'Uses the exact bilinear regression coefficients (-0.133 / 35.32 above 240 K; -0.165 / 42.96 below 240 K) from ATBD Ch. 15.',
    ],
    simulatorNotes: [
      'Directly computes UTH (%) from WV brightness temperature and viewing zenith angle θ, illustrating why warmer Tb_WV (> 255 K) corresponds to dry upper-tropospheric subsidence (< 15% RH).',
    ],
    limitations: [
      'Only valid in regions free of mid- and high-level clouds; deep clouds mask the troposphere below cloud top.',
      'UTH is a weighting-function-averaged relative humidity, not a specific-level radiosonde point value.',
    ],
  },
  {
    id: 'lst',
    shortTitle: 'LST (Land Temp)',
    title: 'Land Surface Temperature (LST)',
    productCodes: ['3DIMG_L2B_LST'],
    atbdReference: 'ATBD May 2015, Ch. 18',
    accentHex: '#9a3412',
    accentBgLight: '#fff7ed',
    whyItMatters:
      'Skin land temperature controls sensible and latent heat fluxes, urban heat islands, heatwave severity over central/northwest India, and agricultural drought stress.',
    whatInsatObserves:
      'Clear-sky land thermal radiance in TIR-1 and TIR-2, combined with view zenith angle (VZA) and land surface spectral emissivity (ε₁, ε₂) derived from NDVI/MODIS climatology.',
    channels: [
      { band: 'TIR-1 (Ch. 5)', wavelength: '10.3 – 11.3 µm', resolution: '4 km', role: 'Primary land thermal channel' },
      { band: 'TIR-2 (Ch. 6)', wavelength: '11.5 – 12.5 µm', resolution: '4 km', role: 'Atmospheric H₂O split-window term' },
    ],
    physicalPrinciple:
      'Unlike the ocean (where emissivity ε ≈ 0.985 is nearly uniform), land surfaces vary from 0.91 (bare desert quartz) to 0.98 (dense forest). Therefore, LST split-window algorithms must correct for both atmospheric water vapor (via T₁ - T₂) and surface emissivity (1 - ε̄ and Δε), with VZA-stratified coefficients.',
    workflowSteps: [
      'Screen cloudy pixels using the operational Cloud Mask.',
      'Estimate channel emissivities ε₁, ε₂ from land cover / NDVI climatology.',
      'Select VZA-stratified Split-Window Coefficients (a₀..a₅) trained via MODTRAN over tropical SeeBor profiles.',
      'Compute skin LST from T₁, (T₁ - T₂), (1 - ε̄), and Δε = ε₁ - ε₂.',
    ],
    equations: [
      {
        label: 'Split-Window LST Formulation (ATBD Ch. 18, Eq. 4 / Sobrino-Li)',
        latex:
          'T_s = a_0 + a_1 T_i + a_2(T_i - T_j) + a_3(T_i - T_j)^2 + a_4(1 - \\bar{\\varepsilon}) + a_5\\,\\Delta\\varepsilon',
        notes: 'Coefficients a₀..a₅ are stratified by view zenith angle θ_v (0°–60°) in MODTRAN regressions (R² = 0.94–0.99).',
      },
    ],
    documentedMethodology: [
      'Follows the ATBD Ch. 18 split-window structure with water vapor correction, quadratic split-window term, and dual-emissivity correction (mean ε̄ and spectral difference Δε).',
    ],
    simulatorNotes: [
      'Because ATBD Ch. 18 plots VZA-binned coefficients graphically rather than in a single table, this simulator uses a representative tropical MODTRAN-calibrated parameterization to demonstrate sensitivity to water vapor, emissivity, and view angle.',
    ],
    limitations: [
      'A 0.01 error in surface emissivity causes ~0.6–0.8 K error in retrieved LST.',
      'Path length increases ~2.5× near 65° VZA, degrading accuracy at extreme scan edges.',
    ],
  },
  {
    id: 'ozone',
    shortTitle: 'Total Ozone',
    title: 'Total Column Ozone (Sounder)',
    productCodes: ['3DSND_L2B_SA1', '3DSND_L2B_SB1'],
    atbdReference: 'ATBD May 2015, Ch. 16',
    accentHex: '#6d28d9',
    accentBgLight: '#f5f3ff',
    whyItMatters:
      'Stratospheric ozone shields life from UV-B radiation and acts as a dynamical tracer of tropopause folding, upper-level troughs, and stratosphere–troposphere exchange over the Indian subcontinent.',
    whatInsatObserves:
      'Unlike the Imager products above, Total Ozone is retrieved from the 19-channel INSAT-3D Sounder (5 × 5 FOV ≈ 50 km resolution), centered on the 9.7 µm ozone infrared absorption band alongside CO₂ temperature channels.',
    channels: [
      { band: 'Sounder Ch. 9', wavelength: '9.71 µm', resolution: '10 km (50 km 5×5)', role: 'Primary O₃ vibrational absorption band' },
      { band: 'Sounder Ch. 8', wavelength: '11.03 µm', resolution: '10 km', role: 'Clean thermal window reference' },
      { band: 'Sounder Ch. 1–7', wavelength: '13.3 – 14.7 µm', resolution: '10 km', role: 'CO₂ temperature profile & stratospheric T' },
    ],
    physicalPrinciple:
      'Ozone molecules absorb upwelling 11 µm surface radiation strongly at 9.7 µm and re-emit at cold stratospheric temperatures (~210–230 K). Greater total ozone column deepens the 9.7 µm brightness temperature depression relative to the 11.0 µm window, which is inverted via 1D-Var physical retrieval.',
    workflowSteps: [
      'Average clear-sky Sounder radiances over 5 × 5 FOV (~50 km) to boost signal-to-noise.',
      'Generate first-guess profile X₀ (temperature, moisture, ozone) using statistical regression + NWP forecast.',
      'Run PLOD fast radiative transfer forward model (9 ozone predictors) to compute Jacobian K.',
      'Minimize Rodgers (1976) 1D-Var cost function via EOF-compressed Newtonian iteration until residual < instrument noise.',
    ],
    equations: [
      {
        label: '1D-Var Physical Retrieval Cost Function (ATBD Ch. 16, Eq. 16–18)',
        latex:
          'J(X) = [Y_m - Y(X)]^T E^{-1}[Y_m - Y(X)] + (X - X_0)^T H^{-1}(X - X_0)',
        notes: 'Solved iteratively: X_{n+1} = X₀ + (K_n^T E⁻¹ K_n + γI)⁻¹ K_n^T E⁻¹ [dY_n^m + K_n(X_n - X₀)].',
      },
    ],
    documentedMethodology: [
      'Documents the exact CIMSS/GOES-adapted 1D-Var Rodgers formulation, 9.7 µm Sounder Ch. 9 sensitivity, and 5 × 5 FOV operational resolution.',
    ],
    simulatorNotes: [
      'Because full 101-level PLOD forward-model matrices cannot run in-browser, the simulator uses an educational 1D-Var linearized inversion coupling (BT₁₁ - BT₉.₇), stratospheric temperature offset, and prior climatology X₀ in Dobson Units (DU).',
    ],
    limitations: [
      'Infrared 9.7 µm sounding has reduced sensitivity to boundary-layer tropospheric ozone compared to UV backscatter sensors (OMI/TROPOMI).',
      'Requires clear-sky 5 × 5 FOVs; persistent monsoon clouds block Sounder retrievals.',
    ],
  },
];
