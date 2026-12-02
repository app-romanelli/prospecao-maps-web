import React from 'react';
import { Power } from 'lucide-react';
import { KPICounter } from './KPICounter';
import { ModeSelector } from './ModeSelector';

type HUDMode = 'SPATIAL_PIPELINE' | 'NEURAL_GRAPH';

interface HUDHeaderProps {
  kpis: { vistos: number; cards: number; aprovados: number };
  mode: HUDMode;
  onModeChange: (mode: HUDMode) => void;
}

export const HUDHeader: React.FC<HUDHeaderProps> = ({ kpis, mode, onModeChange }) => (
  <header className="topo flex flex-col gap-3 p-4 border-b border-[#FFFFFF]/08">
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-sm font-mono uppercase tracking-widest text-[#00F0FF]">
          PROSPECÇÃO MAPS — HUD
        </h1>
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-widest bg-[#00F0FF]/20 text-[#00F0FF] border border-[#00F0FF]/40 animate-pulse"
          >
            <Power className="w-3 h-3" />
            LIVE
          </span>
          <span className="text-xs font-mono text-[#FFFFFF]/50">NEURAL TELEMETRY v1.0</span>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex gap-3">
          <KPICounter label="vistos" value={kpis.vistos} />
          <KPICounter label="cards" value={kpis.cards} color="#00FF88" />
          <KPICounter label="aprovados" value={kpis.aprovados} color="#FF6B00" />
        </div>
        <ModeSelector mode={mode} onChange={onModeChange} />
      </div>
    </div>

    <div className="w-full h-[1px] bg-[#FFFFFF]/08 my-2" />
  </header>
);