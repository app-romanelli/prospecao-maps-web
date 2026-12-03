import React from 'react';
import { Search } from 'lucide-react';

export const EmptyState: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16 px-4">
      <div className="p-4 rounded bg-[#00F0FF]/10 border border-[#00F0FF]/20">
        <Search size={32} className="text-[#00F0FF]" />
      </div>
      <div className="text-center">
        <h3 className="text-sm font-mono uppercase tracking-widest text-[#00F0FF] mb-2">Nenhum resultado</h3>
        <p className="text-xs font-mono text-[#FFFFFF]/50">
          Preencha o formulário acima e clique em <span className="text-[#00F0FF]">Coletar</span> para iniciar a prospecção.
        </p>
      </div>
    </div>
  );
};
