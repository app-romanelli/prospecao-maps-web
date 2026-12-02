import React, { useEffect, useState } from 'react';

interface TelemetryBentoProps {
  kpis: { vistos: number; cards: number; aprovados: number };
}

export const TelemetryBento: React.FC<TelemetryBentoProps> = ({ kpis }) => {
  const [skillLines, setSkillLines] = useState<string[]>([]);
  const [typewriterIndex, setTypewriterIndex] = useState(0);
  const [currentText, setCurrentText] = useState('');

  useEffect(() => {
    const lines = [
      '# Dim Pickles — agente principal',
      'Stack: React + Vite + TS + Tailwind',
      '@react-three/fiber · @react-three/postprocessing',
      'framer-motion · lucide-react · JetBrains Mono',
      'CSP rígida · sem CDN · bind 127.0.0.1:3789',
      '3D viewport code-split via React.lazy',
      'SSE para progresso em tempo real',
      'API REST para coleta de leads',
    ];

    let lineIdx = 0;
    let charIdx = 0;
    const interval = setInterval(() => {
      const line = lines[lineIdx];
      if (!line) {
        setCurrentText('');
        lineIdx = 0;
        charIdx = 0;
        return;
      }

      setCurrentText(line.slice(0, charIdx));
      charIdx++;

      if (charIdx > line.length) {
        charIdx = 0;
        lineIdx = (lineIdx + 1) % lines.length;
      }
    }, 40);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
      {/* Routing Tree */}
      <div className="col-span-2 bg-[#0B0F17] rounded border border-[#FFFFFF]/08 backdrop-blur-md p-4">
        <h3 className="text-xs font-mono uppercase tracking-widest text-[#00F0FF]/70 mb-3">
          Routing Tree
        </h3>
        <svg className="w-full h-24" viewBox="0 0 400 120" fill="none">
          <defs>
            <marker id="arrow" markerWidth="10" markerHeight="7" refX="8" refY="3.5" orient="auto">
              <polygon points="0 0, 10 3.5, 0 7" fill="#00F0FF" />
            </marker>
          </defs>
          <line x1="40" y1="60" x2="120" y2="60" stroke="#00F0FF" strokeWidth="2" marker-end="url(#arrow)" />
          <line x1="120" y1="60" x2="200" y2="30" stroke="#00FF88" strokeWidth="2" marker-end="url(#arrow)" />
          <line x1="120" y1="60" x2="200" y2="90" stroke="#FF6B00" strokeWidth="2" marker-end="url(#arrow)" />
          <circle cx="40" cy="60" r="4" fill="#C084FC" />
          <circle cx="120" cy="60" r="4" fill="#C084FC" />
          <circle cx="200" cy="30" r="4" fill="#C084FC" />
          <circle cx="200" cy="90" r="4" fill="#C084FC" />
        </svg>
      </div>

      {/* Live Skill Stream */}
      <div className="col-span-2 bg-[#0B0F17] rounded border border-[#FFFFFF]/08 backdrop-blur-md p-4">
        <h3 className="text-xs font-mono uppercase tracking-widest text-[#00FF88]/70 mb-3">
          Live Skill Stream
        </h3>
        <div className="h-24 overflow-hidden font-mono text-[11px] leading-tight text-[#FFFFFF]/60">
          {currentText}
        </div>
      </div>

      {/* Performance Gauges */}
      <div className="col-span-2 bg-[#0B0F17] rounded border border-[#FFFFFF]/08 backdrop-blur-md p-4">
        <h3 className="text-xs font-mono uppercase tracking-widest text-[#FF6B00]/70 mb-3">
          Performance
        </h3>
        <div className="flex gap-4">
          <div className="flex-1">
            <div className="flex justify-between text-[10px] font-mono mb-1">
              <span>Velocity</span>
              <span id="vel-value">{kpis.cards}</span>
            </div>
            <svg className="w-full h-8" viewBox="0 0 100 20" fill="none">
              <path d="M5 15 L95 15" stroke="#FFFFFF/10" strokeWidth="2" />
              <path d="M5 15 L45 5 L95 15" stroke="#00F0FF" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="flex-1">
            <div className="flex justify-between text-[10px] font-mono mb-1">
              <span>Context</span>
              <span>{kpis.vistos}%</span>
            </div>
            <div className="h-2 w-full bg-[#FFFFFF]/10 rounded overflow-hidden">
              <div className="h-full bg-[#00FF88]" style={{ width: `${Math.min(100, kpis.vistos)}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Memory Block Matrix */}
      <div className="bg-[#0B0F17] rounded border border-[#FFFFFF]/08 backdrop-blur-md p-4">
        <h3 className="text-xs font-mono uppercase tracking-widest text-[#C084FC]/70 mb-3">
          Memory Block Matrix
        </h3>
        <div className="grid grid-cols-4 gap-1">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((i) => (
            <div
              key={i}
              className="h-6 rounded bg-[#FFFFFF]/05 border border-[#FFFFFF]/10 animate-pulse"
              style={{ animationDelay: `${i * 50}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
};