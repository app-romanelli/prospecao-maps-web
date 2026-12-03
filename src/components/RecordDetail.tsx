import React from 'react';
import { X, ExternalLink, Copy, MessageSquare } from 'lucide-react';

interface Registro {
  nome_empresa: string;
  categoria: string;
  endereco: string;
  bairro: string;
  telefone: string;
  whatsapp: string;
  instagram: string;
  site: string;
  nota_google: string;
  numero_avaliacoes: string;
  respondeu_avaliacoes: string;
  pontos_fortes: string;
  pontos_fracos: string;
  nivel_presenca: string;
  pagina_url: string;
}

interface RecordDetailProps {
  record: Registro;
  onClose: () => void;
}

export const RecordDetail: React.FC<RecordDetailProps> = ({ record, onClose }) => {
  const handleCopyWhatsApp = () => {
    if (record.whatsapp) {
      navigator.clipboard.writeText(record.whatsapp);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-40 p-4">
      <div className="bg-[#0B0F17] border border-[#FFFFFF]/08 rounded max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 flex items-center justify-between p-4 border-b border-[#FFFFFF]/08 bg-[#05070A]">
          <h2 className="text-sm font-mono uppercase tracking-widest text-[#00F0FF]">{record.nome_empresa}</h2>
          <button onClick={onClose} className="p-1 hover:bg-[#FFFFFF]/10 rounded transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded bg-[#00F0FF]/10 border border-[#00F0FF]/20">
              <div className="text-[10px] font-mono uppercase tracking-widest text-[#FFFFFF]/50 mb-1">Nota Google</div>
              <div className="text-xl font-mono font-bold text-[#00F0FF]">{record.nota_google}</div>
            </div>
            <div className="p-3 rounded bg-[#00FF88]/10 border border-[#00FF88]/20">
              <div className="text-[10px] font-mono uppercase tracking-widest text-[#FFFFFF]/50 mb-1">Avaliações</div>
              <div className="text-xl font-mono font-bold text-[#00FF88]">{record.numero_avaliacoes}</div>
            </div>
            <div className="p-3 rounded bg-[#FF6B00]/10 border border-[#FF6B00]/20">
              <div className="text-[10px] font-mono uppercase tracking-widest text-[#FFFFFF]/50 mb-1">Presença</div>
              <div className="text-lg font-mono font-bold text-[#FF6B00] truncate">{record.nivel_presenca}</div>
            </div>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest text-[#FFFFFF]/50 mb-2">Contato</h3>
            <div className="space-y-2">
              {record.telefone && (
                <div className="flex items-center gap-2 p-2 rounded bg-[#FFFFFF]/05">
                  <span className="text-[10px] font-mono text-[#FFFFFF]/40 w-16">Telefone:</span>
                  <span className="text-xs font-mono text-[#FFFFFF]">{record.telefone}</span>
                </div>
              )}
              {record.whatsapp && (
                <div className="flex items-center gap-2 p-2 rounded bg-[#00FF88]/10 group cursor-pointer hover:bg-[#00FF88]/20 transition-colors">
                  <MessageSquare size={12} className="text-[#00FF88] flex-shrink-0" />
                  <span className="text-xs font-mono text-[#00FF88] flex-1 truncate">{record.whatsapp}</span>
                  <button
                    onClick={() => {
                      window.open(record.whatsapp, '_blank');
                    }}
                    className="p-1 hover:bg-[#00FF88]/20 rounded transition-colors"
                  >
                    <ExternalLink size={12} />
                  </button>
                </div>
              )}
              {record.site && (
                <div className="flex items-center gap-2 p-2 rounded bg-[#00F0FF]/10 cursor-pointer hover:bg-[#00F0FF]/20 transition-colors">
                  <ExternalLink size={12} className="text-[#00F0FF] flex-shrink-0" />
                  <a href={record.site} target="_blank" rel="noopener noreferrer" className="text-xs font-mono text-[#00F0FF] hover:underline truncate">
                    {record.site}
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Basic Info */}
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest text-[#FFFFFF]/50 mb-2">Informações</h3>
            <div className="space-y-1 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-[#FFFFFF]/40">Categoria:</span>
                <span className="text-[#FFFFFF]">{record.categoria}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#FFFFFF]/40">Bairro:</span>
                <span className="text-[#FFFFFF]">{record.bairro}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#FFFFFF]/40">Endereço:</span>
                <span className="text-[#FFFFFF] text-right">{record.endereco}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#FFFFFF]/40">Respondeu aval.:</span>
                <span className="text-[#FFFFFF]">{record.respondeu_avaliacoes}</span>
              </div>
            </div>
          </div>

          {/* Analysis */}
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest text-[#FFFFFF]/50 mb-2">Análise</h3>
            <div className="space-y-2">
              {record.pontos_fortes && (
                <div className="p-2 rounded bg-[#00FF88]/10 border border-[#00FF88]/20">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-[#00FF88] mb-1">Pontos Fortes</div>
                  <p className="text-xs font-mono text-[#FFFFFF] leading-relaxed">{record.pontos_fortes}</p>
                </div>
              )}
              {record.pontos_fracos && (
                <div className="p-2 rounded bg-[#FF6B00]/10 border border-[#FF6B00]/20">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-[#FF6B00] mb-1">Pontos Fracos</div>
                  <p className="text-xs font-mono text-[#FFFFFF] leading-relaxed">{record.pontos_fracos}</p>
                </div>
              )}
            </div>
          </div>

          {/* Source */}
          {record.pagina_url && (
            <div>
              <a
                href={record.pagina_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded bg-[#00F0FF]/10 border border-[#00F0FF]/30 hover:bg-[#00F0FF]/20 transition-colors text-[10px] font-mono text-[#00F0FF] uppercase tracking-widest"
              >
                Ver no Google Maps
                <ExternalLink size={12} />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
