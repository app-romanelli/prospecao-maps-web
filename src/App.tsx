import React, { useEffect, useState, Suspense, lazy } from 'react';
import { EmptyState } from './components/EmptyState';
import { RecordDetail } from './components/RecordDetail';
import { AnimatedTableRow } from './components/AnimatedTableRow';
import { ToastContainer, useToast } from './hooks/useToast';
import { useTableSort } from './hooks/useTableSort';

type HUDMode = 'SPATIAL_PIPELINE' | 'NEURAL_GRAPH';

const SpatialPipeline = lazy(() =>
  import('./components/hud/SpatialPipeline').then((mod) => ({ default: mod.SpatialPipeline }))
);
const NeuralGraph = lazy(() =>
  import('./components/hud/NeuralGraph').then((mod) => ({ default: mod.NeuralGraph }))
);

export interface Registro {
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
  evidencias: {
    pagina_maps: string;
    contatos: Record<string, unknown>;
    avaliacoes: unknown[];
  };
}

interface JobState {
  jobId: string | null;
  status: 'idle' | 'na_fila' | 'rodando' | 'concluido' | 'erro';
  progresso: { cards: number; vistos: number; aprovados: number; descartados: number; ultimaMensagem: string };
  registros: Registro[];
  erro: string | null;
  sse: EventSource | null;
  reconnectAttempts: number;
}

const App: React.FC = () => {
  const [job, setJob] = useState<JobState>({
    jobId: null,
    status: 'idle',
    progresso: { cards: 0, vistos: 0, aprovados: 0, descartados: 0, ultimaMensagem: '' },
    registros: [],
    erro: null,
    sse: null,
    reconnectAttempts: 0,
  });
  const [form, setForm] = useState({ nicho: 'autopeças', cidade: 'Pouso Alegre MG', limite: '5' });
  const [mode, setMode] = useState<HUDMode>('SPATIAL_PIPELINE');
  const [selectedRecord, setSelectedRecord] = useState<Registro | null>(null);
  const { toasts, addToast, removeToast } = useToast();
  const { sort, toggleSort } = useTableSort();

  const kpis = {
    vistos: job.progresso.vistos,
    cards: job.progresso.cards,
    aprovados: job.progresso.aprovados,
  };

  const sortedRegistros = [...job.registros].sort((a, b) => {
    if (!sort.column) return 0;
    
    let aVal: string | number;
    let bVal: string | number;
    
    if (sort.column === 'nota_google') {
      aVal = parseFloat(a.nota_google) || 0;
      bVal = parseFloat(b.nota_google) || 0;
    } else if (sort.column === 'numero_avaliacoes') {
      aVal = parseInt(a.numero_avaliacoes) || 0;
      bVal = parseInt(b.numero_avaliacoes) || 0;
    } else {
      aVal = String(a[sort.column] || '').toLowerCase();
      bVal = String(b[sort.column] || '').toLowerCase();
    }
    
    if (aVal < bVal) return sort.direction === 'asc' ? -1 : 1;
    if (aVal > bVal) return sort.direction === 'asc' ? 1 : -1;
    return 0;
  });

  const iniciarColeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setJob((prev) => ({ ...prev, status: 'na_fila', erro: null, registros: [], progresso: { cards: 0, vistos: 0, aprovados: 0, descartados: 0, ultimaMensagem: '' } }));

    try {
      const resp = await fetch('http://127.0.0.1:3789/api/jobs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          nicho: form.nicho.trim(),
          cidade: form.cidade.trim(),
          limite: Number(form.limite),
        }),
      });

      const data = await resp.json();
      if (resp.status !== 202) {
        setJob((prev) => ({ ...prev, status: 'erro', erro: data.erro || 'Erro ao iniciar coleta' }));
        return;
      }

      setJob((prev) => ({ ...prev, jobId: data.jobId, status: 'na_fila' }));
      conectarSSE(data.jobId);
    } catch (err) {
      setJob((prev) => ({ ...prev, status: 'erro', erro: String(err) }));
    }
  };

  const conectarSSE = (jobId: string, attempt = 0) => {
    if (job.sse) job.sse.close();

    const es = new EventSource(`http://127.0.0.1:3789/api/jobs/${jobId}/events`);
    setJob((prev) => ({ ...prev, sse: es, status: 'rodando', reconnectAttempts: attempt }));

    es.onmessage = (evt) => {
      try {
        const linha = evt.data;
        if (!linha.trim()) return;

        let eventName = 'message';
        let dataStr = '';
        const lines = linha.split('\n');
        for (const l of lines) {
          if (l.startsWith('event:')) eventName = l.slice(6).trim();
          else if (l.startsWith('data:')) dataStr = l.slice(5).trim();
        }

        if (!dataStr) return;

        const payload = JSON.parse(dataStr);

        if (eventName === 'start') {
          setJob((prev) => ({ ...prev, status: 'rodando' }));
        } else if (eventName === 'progress') {
          setJob((prev) => ({
            ...prev,
            progresso: {
              cards: payload.cards ?? 0,
              vistos: payload.vistos ?? 0,
              aprovados: payload.aprovados ?? 0,
              descartados: payload.descartados ?? 0,
              ultimaMensagem: payload.mensagem || '',
            },
          }));
        } else if (eventName === 'done') {
          setJob((prev) => ({
            ...prev,
            status: 'concluido',
            registros: payload.resultado?.registros ?? [],
            progresso: {
              cards: payload.resultado?.total_cards ?? 0,
              aprovados: payload.resultado?.registros?.length ?? 0,
              vistos: prev.progresso.vistos,
              descartados: payload.resultado?.descartados ?? 0,
              ultimaMensagem: `concluído: ${payload.resultado?.registros?.length ?? 0} registro(s)`,
            },
          }));
          es.close();
          addToast('Coleta concluída com sucesso', 'success');
        } else if (eventName === 'error') {
          setJob((prev) => ({ ...prev, status: 'erro', erro: payload.mensagem || 'Erro na coleta' }));
          es.close();
          addToast(payload.mensagem || 'Erro na coleta', 'error');
        } else if (eventName === 'snapshot') {
          setJob((prev) => ({
            ...prev,
            status: payload.status === 'concluido' ? 'concluido' : 'rodando',
            registros: payload.resultado?.registros ?? [],
          }));
        }
      } catch (e) {
        console.error('Parse error:', e);
      }
    };

    es.onerror = () => {
      es.close();
      const newAttempt = attempt + 1;
      if (newAttempt < 3) {
        const delay = Math.pow(2, newAttempt) * 1000; // exponential backoff: 2s, 4s
        addToast(`Reconectando... (tentativa ${newAttempt})`, 'info');
        setTimeout(() => conectarSSE(jobId, newAttempt), delay);
      } else {
        setJob((prev) => ({
          ...prev,
          status: 'erro',
          erro: 'Falha ao conectar ao servidor. Tente novamente.',
        }));
        addToast('Falha na conexão. Tente novamente.', 'error');
      }
    };
  };

  useEffect(() => {
    return () => {
      if (job.sse) job.sse.close();
    };
  }, [job.sse]);

  return (
    <div className="min-h-screen bg-[#05070A] text-white selection:bg-[#00F0FF]/30">
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      {selectedRecord && <RecordDetail record={selectedRecord} onClose={() => setSelectedRecord(null)} />}
      <header className="topo flex flex-col gap-3 p-4 border-b border-[#FFFFFF]/08">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-sm font-mono uppercase tracking-widest text-[#00F0FF]">PROSPECÇÃO MAPS — HUD</h1>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-widest bg-[#00F0FF]/20 text-[#00F0FF] border border-[#00F0FF]/40 animate-pulse">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-power w-3 h-3"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/></svg>LIVE
              </span>
              <span className="text-xs font-mono text-[#FFFFFF]/50">NEURAL TELEMETRY v1.0</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex gap-3">
              <div className="flex flex-col items-start gap-1" style={{ color: '#00F0FF' }}>
                <span className="text-xs font-mono uppercase tracking-widest opacity-60">vistos</span>
                <span className="text-2xl font-mono font-bold uppercase tracking-widest">{kpis.vistos}</span>
              </div>
              <div className="flex flex-col items-start gap-1" style={{ color: '#00FF88' }}>
                <span className="text-xs font-mono uppercase tracking-widest opacity-60">cards</span>
                <span className="text-2xl font-mono font-bold uppercase tracking-widest">{kpis.cards}</span>
              </div>
              <div className="flex flex-col items-start gap-1" style={{ color: '#FF6B00' }}>
                <span className="text-xs font-mono uppercase tracking-widest opacity-60">aprovados</span>
                <span className="text-2xl font-mono font-bold uppercase tracking-widest">{kpis.aprovados}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 border border-[#FFFFFF]/10 rounded px-3 py-1.5 bg-[#0B0F17]/50 backdrop-blur-sm">
              <button onClick={() => setMode('SPATIAL_PIPELINE')} className={mode === 'SPATIAL_PIPELINE' ? 'px-3 py-1 text-xs font-mono uppercase tracking-widest rounded transition-colors bg-[#00F0FF] text-[#000000] shadow-[0_0_10px_rgba(0,240,255,0.6)]' : 'px-3 py-1 text-xs font-mono uppercase tracking-widest rounded transition-colors text-[#FFFFFF]/40 hover:text-[#FFFFFF] hover:bg-[#FFFFFF]/10'}>SPATIAL_PIPELINE</button>
              <button onClick={() => setMode('NEURAL_GRAPH')} className={mode === 'NEURAL_GRAPH' ? 'px-3 py-1 text-xs font-mono uppercase tracking-widest rounded transition-colors bg-[#00F0FF] text-[#000000] shadow-[0_0_10px_rgba(0,240,255,0.6)]' : 'px-3 py-1 text-xs font-mono uppercase tracking-widest rounded transition-colors text-[#FFFFFF]/40 hover:text-[#FFFFFF] hover:bg-[#FFFFFF]/10'}>NEURAL_GRAPH</button>
            </div>
          </div>
        </div>
        <div className="w-full h-[1px] bg-[#FFFFFF]/08 my-2" />
      </header>

      <div className="flex flex-col lg:flex-row gap-4 p-4 h-[calc(100vh-4rem)] overflow-hidden">
        <div className="flex-1 flex flex-col gap-4">
          <section className="card bg-[#0B0F17] rounded border border-[#FFFFFF]/08 backdrop-blur-md p-4 flex-shrink-0">
            <div className="cabecalho-secao mb-4">
              <h2 className="text-sm font-mono uppercase tracking-widest text-[#00F0FF]">Nova coleta</h2>
            </div>

            <form onSubmit={iniciarColeta} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="campo">
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-[#FFFFFF]/50 mb-1">Nicho</label>
                  <input id="nicho" name="nicho" type="text" value={form.nicho} onChange={(e) => setForm((prev) => ({ ...prev, nicho: e.target.value }))} className="block w-full bg-[#05070A] border border-[#FFFFFF]/10 rounded px-3 py-2 text-xs font-mono text-white focus:border-[#00F0FF] focus:outline-none" placeholder="ex: autopeças" />
                </div>
                <div className="campo">
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-[#FFFFFF]/50 mb-1">Cidade</label>
                  <input id="cidade" name="cidade" type="text" value={form.cidade} onChange={(e) => setForm((prev) => ({ ...prev, cidade: e.target.value }))} className="block w-full bg-[#05070A] border border-[#FFFFFF]/10 rounded px-3 py-2 text-xs font-mono text-white focus:border-[#00F0FF] focus:outline-none" placeholder="ex: Pouso Alegre MG" />
                </div>
                <div className="campo campo-curto">
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-[#FFFFFF]/50 mb-1">Limite</label>
                  <input id="limite" name="limite" type="number" value={form.limite} onChange={(e) => setForm((prev) => ({ ...prev, limite: e.target.value }))} className="block w-full bg-[#05070A] border border-[#FFFFFF]/10 rounded px-3 py-2 text-xs font-mono text-white focus:border-[#00F0FF] focus:outline-none" min="1" max="50" step="1" />
                </div>
              </div>
              <button type="submit" disabled={job.status === 'rodando' || job.status === 'na_fila'} className={`w-full py-2.5 rounded text-xs font-mono uppercase tracking-widest transition-colors ${job.status === 'rodando' || job.status === 'na_fila' ? 'bg-[#FFFFFF]/10 text-[#FFFFFF]/40 cursor-not-allowed' : 'bg-[#00F0FF] text-[#000000] hover:bg-[#00CCCC] shadow-[0_0_15px_rgba(0,240,255,0.4)]'}`}>
                {job.status === 'rodando' ? 'Coletando...' : job.status === 'na_fila' ? 'Na fila...' : 'Coletar'}
              </button>
            </form>

            {job.erro && (
              <div className="mt-3 p-3 rounded bg-[#FF6B00]/10 border border-[#FF6B00]/30 text-[#FF6B00] text-[10px] font-mono">{job.erro}</div>
            )}

            {job.status !== 'idle' && (
              <div className="mt-4 p-3 rounded bg-[#0B0F17]/50 border border-[#FFFFFF]/08">
                <div className="flex justify-between text-[10px] font-mono mb-1">
                  <span className="text-[#FFFFFF]/50">Status</span>
                  <span className={`font-mono ${job.status === 'concluido' ? 'text-[#00FF88]' : job.status === 'erro' ? 'text-[#FF6B00]' : 'text-[#00F0FF]'}`}>{job.status}</span>
                </div>
                <div className="w-full bg-[#FFFFFF]/10 h-1.5 rounded overflow-hidden">
                  <div className="h-full bg-[#00F0FF] transition-all duration-500" style={{ width: job.status === 'concluido' ? '100%' : job.status === 'rodando' ? Math.min(90, (job.progresso.vistos / Math.max(1, Number(form.limite))) * 100) || 10 : 0 }}></div>
                </div>
                <div className="text-[10px] font-mono text-[#FFFFFF]/50 mt-1">{job.progresso.ultimaMensagem}</div>
                <div className="flex gap-2 text-[10px] font-mono mt-2">
                  <span>Cards: <span className="text-[#00FF88]">{job.progresso.cards}</span></span>
                  <span>Vistos: <span className="text-[#00F0FF]">{job.progresso.vistos}</span></span>
                  <span>Aprovados: <span className="text-[#FF6B00]">{job.progresso.aprovados}</span></span>
                </div>
              </div>
            )}
          </section>

          {job.registros.length > 0 && (
            <section className="card bg-[#0B0F17] rounded border border-[#FFFFFF]/08 backdrop-blur-md p-4 flex-1 overflow-hidden flex flex-col">
              <div className="barra-ferramentas flex justify-between items-center mb-3">
                <h2 className="text-sm font-mono uppercase tracking-widest text-[#00FF88]">Resultados ({job.registros.length})</h2>
                <div className="flex gap-2">
                  <button onClick={() => {
                    const csv = gerarCSV(job.registros);
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `prospeccao_${form.nicho}_${form.cidade}.csv`;
                    a.click();
                    addToast('CSV baixado com sucesso', 'success');
                  }} className="text-[10px] font-mono text-[#00F0FF] hover:text-[#00CCCC] px-2 py-1 rounded hover:bg-[#FFFFFF]/10">Baixar CSV</button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[10px] font-mono border-collapse">
                  <thead>
                    <tr className="border-b border-[#FFFFFF]/10">
                      <th className="pb-2 text-left text-[#FFFFFF]/50 uppercase tracking-widest cursor-pointer hover:text-[#00F0FF] transition-colors" onClick={() => toggleSort('nome_empresa')}>
                        Empresa {sort.column === 'nome_empresa' && (sort.direction === 'asc' ? '↑' : '↓')}
                      </th>
                      <th className="pb-2 text-left text-[#FFFFFF]/50 uppercase tracking-widest cursor-pointer hover:text-[#00F0FF] transition-colors" onClick={() => toggleSort('categoria')}>Categoria</th>
                      <th className="pb-2 text-left text-[#FFFFFF]/50 uppercase tracking-widest cursor-pointer hover:text-[#00F0FF] transition-colors" onClick={() => toggleSort('bairro')}>Bairro</th>
                      <th className="pb-2 text-center text-[#FFFFFF]/50 uppercase tracking-widest cursor-pointer hover:text-[#00F0FF] transition-colors" onClick={() => toggleSort('nota_google')}>
                        Nota {sort.column === 'nota_google' && (sort.direction === 'asc' ? '↑' : '↓')}
                      </th>
                      <th className="pb-2 text-center text-[#FFFFFF]/50 uppercase tracking-widest cursor-pointer hover:text-[#00F0FF] transition-colors" onClick={() => toggleSort('numero_avaliacoes')}>
                        Avaliações {sort.column === 'numero_avaliacoes' && (sort.direction === 'asc' ? '↑' : '↓')}
                      </th>
                      <th className="pb-2 text-left text-[#FFFFFF]/50 uppercase tracking-widest">WhatsApp</th>
                      <th className="pb-2 text-left text-[#FFFFFF]/50 uppercase tracking-widest cursor-pointer hover:text-[#00F0FF] transition-colors" onClick={() => toggleSort('nivel_presenca')}>Presença</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRegistros.map((r, i) => (
                      <AnimatedTableRow key={i} record={r} index={i} onSelect={setSelectedRecord} />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {job.registros.length === 0 && job.status === 'idle' && (
            <section className="card bg-[#0B0F17] rounded border border-[#FFFFFF]/08 backdrop-blur-md p-4 flex-1 flex items-center justify-center">
              <EmptyState />
            </section>
          )}
        </div>

        <div className="w-full lg:w-96 flex-shrink-0 flex flex-col gap-4">
          <div className="flex-1 bg-[#05070A] rounded border border-[#FFFFFF]/08 backdrop-blur-sm relative">
            <Suspense fallback={
              <div className="flex h-full items-center justify-center">
                <div className="flex flex-col items-center gap-2">
                  <div className="w-8 h-8 border-4 border-[#00F0FF]/30 border-t-[#00F0FF] rounded-full animate-spin mx-auto mb-4" />
                  <span className="text-xs font-mono text-[#00F0FF]/60 uppercase tracking-widest">Viewport 3D — carregando…</span>
                </div>
              </div>
            }>
              {mode === 'SPATIAL_PIPELINE' ? <SpatialPipeline kpis={kpis} /> : <NeuralGraph kpis={kpis} />}
            </Suspense>
          </div>
        </div>
      </div>

      <footer className="topo p-4 text-center text-[10px] font-mono text-[#FFFFFF]/30 border-t border-[#FFFFFF]/08">
        PROSPECÇÃO MAPS — HUD SCI-FI · neural graph + telemetry · 127.0.0.1:3789
      </footer>
    </div>
  );
};

function gerarCSV(registros: Registro[]): string {
  const cabecalho = [
    'nome_empresa', 'categoria', 'endereco', 'bairro', 'telefone', 'whatsapp',
    'instagram', 'site', 'nota_google', 'numero_avaliacoes', 'respondeu_avaliacoes',
    'pontos_fortes', 'pontos_fracos', 'nivel_presenca', 'pagina_url',
  ].join(';');

  const linhas = registros.map((r) =>
    [
      r.nome_empresa,
      r.categoria,
      r.endereco,
      r.bairro,
      r.telefone,
      r.whatsapp,
      r.instagram,
      r.site,
      r.nota_google,
      r.numero_avaliacoes,
      r.respondeu_avaliacoes,
      `"${r.pontos_fortes}"`,
      `"${r.pontos_fracos}"`,
      r.nivel_presenca,
      r.pagina_url,
    ].join(';')
  );

  return '\uFEFF' + [cabecalho, ...linhas].join('\r\n');
}

export default App;