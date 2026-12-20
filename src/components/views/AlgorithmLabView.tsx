import React, { useState } from 'react';
import { GpiSimulator } from '../simulators/GpiSimulator';
import { ImsraSimulator } from '../simulators/ImsraSimulator';
import { CloudMaskSimulator } from '../simulators/CloudMaskSimulator';
import { AmvSimulator } from '../simulators/AmvSimulator';
import { AtbdProductLab } from '../simulators/AtbdProductLab';
import { AtbdProductId } from '../../data/atbdProductsData';
import {
  Cpu,
  CloudRain,
  Cloud,
  Wind,
  Waves,
  Sun,
  CloudFog,
  Flame,
  Snowflake,
  Droplets,
  Thermometer,
  Shield,
} from 'lucide-react';

type AlgorithmTab = 'imsra' | 'gpi' | 'cloud-mask' | 'amv' | AtbdProductId;

const ATBD_TAB_ITEMS: {
  id: AtbdProductId;
  label: string;
  activeClass: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'sst', label: 'SST', activeClass: 'bg-[#10508f] text-white', icon: Waves },
  { id: 'olr', label: 'OLR', activeClass: 'bg-[#7c2d12] text-white', icon: Sun },
  { id: 'aod-fog', label: 'AOD & Fog', activeClass: 'bg-[#b45309] text-white', icon: CloudFog },
  { id: 'fire-smoke', label: 'Fire & Smoke', activeClass: 'bg-[#b91c1c] text-white', icon: Flame },
  { id: 'snow', label: 'Snow', activeClass: 'bg-[#0369a1] text-white', icon: Snowflake },
  { id: 'uth', label: 'UTH', activeClass: 'bg-[#0f766e] text-white', icon: Droplets },
  { id: 'lst', label: 'LST', activeClass: 'bg-[#9a3412] text-white', icon: Thermometer },
  { id: 'ozone', label: 'Total Ozone', activeClass: 'bg-[#6d28d9] text-white', icon: Shield },
];

export const AlgorithmLabView: React.FC = () => {
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<AlgorithmTab>('imsra');

  const isAtbdProduct = (tab: AlgorithmTab): tab is AtbdProductId =>
    ATBD_TAB_ITEMS.some((item) => item.id === tab);

  return (
    <div className="min-h-screen bg-[#faf8f2] text-[#1d1c19] py-6 px-4">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="bg-[#10508f] border-2 border-[#2a2825] rounded-2xl p-6 text-white shadow-[3px_3px_0_rgba(42,40,37,0.15)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-blue-200 font-mono text-xs font-bold uppercase tracking-wider mb-1">
                <Cpu className="w-4 h-4 text-white" />
                ISRO Level-2 Geophysical Algorithm Suite
              </div>
              <h1 className="text-2xl md:text-3xl font-black text-white">
                The Algorithm Laboratory
              </h1>
              <p className="text-xs md:text-sm text-blue-100 mt-1 max-w-3xl leading-relaxed font-medium">
                Step inside the computational heart of INSAT-3D. Explore the full suite of operational ATBD algorithms — from rainfall indices (IMSRA, GPI), Cloud Mask, and AMVs to SST, OLR, AOD &amp; Fog, Fire &amp; Smoke, Snow, UTH, LST, and Sounder Total Ozone.
              </p>
            </div>
          </div>

          {/* Primary + ATBD Product Switcher */}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5 bg-white/10 p-1.5 rounded-xl border border-white/30 backdrop-blur-xs font-mono text-xs">
              <button
                onClick={() => setSelectedAlgorithm('imsra')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer border ${
                  selectedAlgorithm === 'imsra'
                    ? 'bg-[#fffdf8] text-[#10508f] border-[#2a2825] shadow-[2px_2px_0_#2a2825]'
                    : 'text-blue-100 hover:text-white border-transparent'
                }`}
              >
                <CloudRain className="w-3.5 h-3.5" />
                <span>IMSRA Rain</span>
              </button>
              <button
                onClick={() => setSelectedAlgorithm('gpi')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer border ${
                  selectedAlgorithm === 'gpi'
                    ? 'bg-[#8a3c8f] text-white border-[#2a2825] shadow-[2px_2px_0_#2a2825]'
                    : 'text-blue-100 hover:text-white border-transparent'
                }`}
              >
                <CloudRain className="w-3.5 h-3.5" />
                <span>GPI Rain</span>
              </button>
              <button
                onClick={() => setSelectedAlgorithm('cloud-mask')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer border ${
                  selectedAlgorithm === 'cloud-mask'
                    ? 'bg-[#1b6b3c] text-white border-[#2a2825] shadow-[2px_2px_0_#2a2825]'
                    : 'text-blue-100 hover:text-white border-transparent'
                }`}
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>Cloud Mask</span>
              </button>
              <button
                onClick={() => setSelectedAlgorithm('amv')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer border ${
                  selectedAlgorithm === 'amv'
                    ? 'bg-[#0284c7] text-white border-[#2a2825] shadow-[2px_2px_0_#2a2825]'
                    : 'text-blue-100 hover:text-white border-transparent'
                }`}
              >
                <Wind className="w-3.5 h-3.5" />
                <span>AMV Winds</span>
              </button>

              <div className="w-px bg-white/25 mx-1 hidden sm:block" />

              {ATBD_TAB_ITEMS.map(({ id, label, activeClass, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setSelectedAlgorithm(id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer border ${
                    selectedAlgorithm === id
                      ? `${activeClass} border-[#2a2825] shadow-[2px_2px_0_#2a2825]`
                      : 'text-blue-100 hover:text-white border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Selected Algorithm Simulator */}
        {selectedAlgorithm === 'imsra' && <ImsraSimulator />}
        {selectedAlgorithm === 'gpi' && <GpiSimulator />}
        {selectedAlgorithm === 'cloud-mask' && <CloudMaskSimulator />}
        {selectedAlgorithm === 'amv' && <AmvSimulator />}
        {isAtbdProduct(selectedAlgorithm) && <AtbdProductLab productId={selectedAlgorithm} />}
      </div>
    </div>
  );
};
