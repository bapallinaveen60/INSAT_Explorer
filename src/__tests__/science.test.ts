import { describe, it, expect } from 'vitest';
import { ATBD_PRODUCTS } from '../data/atbdProductsData';
import {
  INDIA_SECTOR_BOUNDS,
  INSAT_PRODUCTS,
  METEOROLOGICAL_EVENTS,
  evaluateProductAt,
  isApproxLand,
} from '../data/sampleProducts';

// Physical constants matching PlanckSimulator / AtbdProductLab
const H = 6.62607015e-34;
const C = 2.99792458e8;
const KB = 1.380649e-23;

function planckRadianceUm(lambdaUm: number, tempK: number): number {
  const lambdaM = lambdaUm * 1e-6;
  const c1 = 2 * H * C * C;
  const c2 = (H * C) / KB;
  const denom = Math.exp(c2 / (lambdaM * tempK)) - 1;
  return (c1 / (Math.pow(lambdaM, 5) * denom)) * 1e-6;
}

function invertPlanckBtUm(lambdaUm: number, radianceUm: number): number {
  const lambdaM = lambdaUm * 1e-6;
  const c1 = 2 * H * C * C;
  const c2 = (H * C) / KB;
  const bM = radianceUm * 1e6;
  return c2 / (lambdaM * Math.log(1 + c1 / (Math.pow(lambdaM, 5) * bM)));
}

describe('ATBD Products Catalog (atbdProductsData)', () => {
  it('defines all 8 Phase-3/4 ATBD algorithm labs with equations and references', () => {
    const expectedIds = ['sst', 'olr', 'aod-fog', 'fire-smoke', 'snow', 'uth', 'lst', 'ozone'];
    expect(ATBD_PRODUCTS).toHaveLength(8);
    expect(ATBD_PRODUCTS.map((p) => p.id)).toEqual(expectedIds);

    for (const product of ATBD_PRODUCTS) {
      expect(product.title.length).toBeGreaterThan(0);
      expect(product.productCodes.length).toBeGreaterThan(0);
      expect(product.channels.length).toBeGreaterThan(0);
      expect(product.equations.length).toBeGreaterThan(0);
      expect(product.workflowSteps.length).toBeGreaterThan(0);
    }
  });
});

describe('Planck & Brightness Temperature Physics', () => {
  it('inverts Planck radiance back to exact brightness temperature at TIR-1 (10.8 µm)', () => {
    for (const tempK of [200, 245, 280, 300, 320]) {
      const L = planckRadianceUm(10.8, tempK);
      expect(L).toBeGreaterThan(0);
      const recoveredTb = invertPlanckBtUm(10.8, L);
      expect(recoveredTb).toBeCloseTo(tempK, 6);
    }
  });

  it('satisfies Wien displacement law peak near 2897.8 / T µm', () => {
    const tempK = 300;
    const expectedPeakUm = 2897.8 / tempK; // ~9.66 µm
    const lPeak = planckRadianceUm(expectedPeakUm, tempK);
    const lLower = planckRadianceUm(expectedPeakUm - 1.5, tempK);
    const lHigher = planckRadianceUm(expectedPeakUm + 1.5, tempK);
    expect(lPeak).toBeGreaterThan(lLower);
    expect(lPeak).toBeGreaterThan(lHigher);
  });

  it('computes INSAT-3D daytime NLSST split-window correction consistently', () => {
    // INSAT-3D Rev V1.1 daytime NLSST coefficients from atbdProductsData.ts
    const a0 = 15.815;
    const a1 = 0.9519;
    const a2 = -0.8544;
    const a3 = 0.0075;
    const a4 = 0.534;

    const T1 = 298.5;
    const diff = 2.1; // T1 - T2
    const thetaRad = (25 * Math.PI) / 180;
    const secMinus1 = 1 / Math.cos(thetaRad) - 1;
    const Tsfc = 301.2;

    const sst =
      a0 + a1 * T1 + a2 * secMinus1 + a3 * Tsfc * diff + a4 * secMinus1 * diff;
    expect(sst).toBeGreaterThan(T1);
    expect(sst).toBeLessThan(310);
  });
});

describe('India Product Explorer Data & Evaluation (sampleProducts)', () => {
  it('exposes 10 INSAT products and 3 meteorological events within India sector bounds', () => {
    expect(INSAT_PRODUCTS).toHaveLength(10);
    expect(METEOROLOGICAL_EVENTS).toHaveLength(3);
    expect(INDIA_SECTOR_BOUNDS).toEqual([62.0, 2.0, 100.0, 38.0]);
  });

  it('classifies land vs ocean pixels accurately for key Indian locations', () => {
    // New Delhi (land)
    expect(isApproxLand(77.2, 28.6)).toBe(true);
    // Nagpur (central India land)
    expect(isApproxLand(79.1, 21.1)).toBe(true);
    // Central Bay of Bengal (ocean)
    expect(isApproxLand(87.0, 14.0)).toBe(false);
    // Arabian Sea offshore (ocean)
    expect(isApproxLand(67.0, 15.0)).toBe(false);
  });

  it('masks SST over land and LST over ocean', () => {
    const sstLand = evaluateProductAt('SST', 'cyclone-bob', 2, 79.1, 21.1);
    expect(sstLand.value).toBeNull();
    expect(sstLand.formatted).toBe('Land (Masked)');

    const lstOcean = evaluateProductAt('LST', 'cyclone-bob', 2, 87.0, 14.0);
    expect(lstOcean.value).toBeNull();
    expect(lstOcean.formatted).toBe('Ocean (Masked)');
  });

  it('evaluates cold cloud tops and positive rain rates near Cyclone eyewall', () => {
    const cycloneEvent = METEOROLOGICAL_EVENTS.find((e) => e.id === 'cyclone-bob')!;
    const frame = cycloneEvent.frames[2];
    // Eyewall ~0.78 deg east of center
    const tir1 = evaluateProductAt('TIR-1', 'cyclone-bob', 2, frame.centerLon + 0.78, frame.centerLat);
    const rain = evaluateProductAt('RAIN', 'cyclone-bob', 2, frame.centerLon + 0.78, frame.centerLat);

    expect(tir1.value).not.toBeNull();
    expect(tir1.value!).toBeLessThan(235);
    expect(rain.value).not.toBeNull();
    expect(rain.value!).toBeGreaterThan(5);
  });
});
