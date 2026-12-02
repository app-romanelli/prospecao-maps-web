import React, { useEffect, useState } from 'react';
import { HUDHeader } from './components/hud/HUDHeader';
import { TelemetryBento } from './components/hud/TelemetryBento';

const App: React.FC = () => {
  const [kpis, setKpis] = useState({
    vistos: 0,
    cards: 0,
    aprovados: 0,
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setKpis((prev) => ({
        vistos: prev.vistos + Math.floor(Math.random() * 10),
        cards: prev.cards + Math.floor(Math.random() * 5),
        aprovados: prev.aprovados + Math.floor(Math.random() * 2),
      }));
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-[#05070A] text-white selection:bg-[#00F0FF]/30">
      <HUDHeader kpis={kpis} mode="SPATIAL_PIPELINE" onModeChange={() => {}} />

      <div className="flex flex-col lg:flex-row gap-4 p-4 h-[calc(100vh-4rem)] overflow-hidden">
        <div className="flex-1 bg-[#05070A] rounded border border-[#FFFFFF]/08 backdrop-blur-sm relative flex items-center justify-center">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-[#00F0FF]/30 border-t-[#00F0FF] rounded-full animate-spin mx-auto mb-4" />
            <span className="text-xs font-mono text-[#00F0FF]/60 uppercase tracking-widest">
              Viewport 3D — carregando…
            </span>
          </div>
        </div>

        <div className="w-full lg:w-80 flex-shrink-0">
          <TelemetryBento kpis={kpis} />
        </div>
      </div>

      <footer className="topo p-4 text-center text-[10px] font-mono text-[#FFFFFF]/30 border-t border-[#FFFFFF]/08">
        PROSPECÇÃO MAPS — HUD SCI-FI · neural graph + telemetry · 127.0.0.1:3789
      </footer>
    </div>
  );
};

export default App;