import React from 'react';

type HUDMode = 'SPATIAL_PIPELINE' | 'NEURAL_GRAPH';

interface ModeSelectorProps {
  mode: HUDMode;
  onChange: (mode: HUDMode) => void;
}

export const ModeSelector: React.FC<ModeSelectorProps> = ({ mode, onChange }) => (
  <div className="flex items-center gap-2 border border-[#FFFFFF]/10 rounded px-3 py-1.5 bg-[#0B0F17]/50 backdrop-blur-sm">
    {['SPATIAL_PIPELINE', 'NEURAL_GRAPH'].map((m) => (
      <button
        key={m}
        onClick={() => onChange(m as HUDMode)}
        className={`px-3 py-1 text-xs font-mono uppercase tracking-widest rounded transition-colors ${
          mode === m
            ? 'bg-[#00F0FF] text-[#000000] shadow-[0_0_10px_rgba(0,240,255,0.6)]'
            : 'text-[#FFFFFF]/40 hover:text-[#FFFFFF] hover:bg-[#FFFFFF]/10'
        }`}
      >
        {m}
      </button>
    ))}
  </div>
);