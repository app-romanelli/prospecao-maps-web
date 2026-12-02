import React from 'react';

interface KPICounterProps {
  label: string;
  value: number;
  color?: string;
}

export const KPICounter: React.FC<KPICounterProps> = ({ label, value, color = '#00F0FF' }) => (
  <div
    className="flex flex-col items-start gap-1"
    style={{ color }}
  >
    <span className="text-xs font-mono uppercase tracking-widest opacity-60">
      {label}
    </span>
    <span className="text-2xl font-mono font-bold uppercase tracking-widest">
      {value}
    </span>
  </div>
);