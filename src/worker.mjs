#!/usr/bin/env node
// Worker para o servidor web. stdout = JSON Lines (progress/done/error), nada mais.
// Nunca grava arquivo, nunca faz login, nunca clica em wa.me.

import { coletar } from './scrape.mjs';
import { fileURLToPath } from 'node:url';

function parseArgs(argv) {
  const out = { nicho: '', cidade: '', limite: 5 };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--nicho' || a === '--cidade' || a === '--limite') {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Valor ausente para ${a}`);
      if (a === '--nicho') out.nicho = v;
      if (a === '--cidade') out.cidade = v;
      if (a === '--limite') out.limite = Number.parseInt(v, 10);
    } else if (a.startsWith('--')) {
      throw new Error(`Argumento desconhecido: ${a}`);
    } else {
      pos.push(a);
    }
  }
  if (!out.nicho && pos[0]) out.nicho = pos[0];
  if (!out.cidade && pos[1]) out.cidade = pos[1];
  if (pos[2] && Number.isFinite(Number.parseInt(pos[2], 10))) out.limite = Number.parseInt(pos[2], 10);
  if (!out.nicho || !out.cidade) throw new Error('Uso: node src/worker.mjs --nicho "autopeças" --cidade "Pouso Alegre MG" --limite 5');
  if (!Number.isInteger(out.limite) || out.limite < 1) throw new Error('--limite deve ser inteiro >= 1');
  return out;
}

const emitir = (obj) => process.stdout.write(`${JSON.stringify(obj)}\n`);

async function main() {
  const { nicho, cidade, limite } = parseArgs(process.argv.slice(2));
  const resultado = await coletar({
    nicho,
    cidade,
    limite,
    onProgress: (p) => emitir({
      tipo: 'progress',
      cards: p.cards,
      vistos: p.vistos,
      aprovados: p.aprovados,
      descartados: p.descartados,
      mensagem: p.mensagem,
      evento: p.tipo
    })
  });
  // Contrato docs/api.md: `registros` inclui `evidencias` (o frontend le em app.js:465).
  // `coletar` separa `registros` (16 colunas, sem evidencias) de `aprovados` (com evidencias).
  emitir({
    tipo: 'done',
    resultado: {
      query: resultado.query,
      total_cards: resultado.totalCards,
      descartados: resultado.descartados,
      timestamp: resultado.timestamp,
      registros: resultado.aprovados
    }
  });
}

const executadoDireto = process.argv[1] && process.argv[1].replace(/\\/g, '/') === fileURLToPath(import.meta.url).replace(/\\/g, '/');
if (executadoDireto) {
  main().catch((e) => {
    emitir({ tipo: 'error', mensagem: String(e && e.message ? e.message : e) });
    process.exitCode = 1;
  });
}

export { parseArgs };
