#!/usr/bin/env node
// Fachada CLI compativel: mesma interface do motor original, agora sobre src/scrape.mjs.
// stdout = tabela Markdown; stderr = progresso.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { coletar } from './src/scrape.mjs';
import {
  slug, bairroDoEndereco, digitsDeWhatsapp, nivelPresenca, publicoAlvo, gancho,
  resumoLexico, gerarCsv, tabelaMarkdown, processarRegistro
} from './src/core.mjs';

function parseArgs(argv) {
  const out = { nicho: '', cidade: '', limite: 5, outDir: process.cwd() };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--nicho' || a === '--cidade' || a === '--limite' || a === '--out-dir') {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Valor ausente para ${a}`);
      if (a === '--nicho') out.nicho = v;
      if (a === '--cidade') out.cidade = v;
      if (a === '--limite') out.limite = Number.parseInt(v, 10);
      if (a === '--out-dir') out.outDir = v;
    } else if (a.startsWith('--')) {
      throw new Error(`Argumento desconhecido: ${a}`);
    } else {
      pos.push(a);
    }
  }
  if (!out.nicho && pos[0]) out.nicho = pos[0];
  if (!out.cidade && pos[1]) out.cidade = pos[1];
  if (pos[2] && Number.isFinite(Number.parseInt(pos[2], 10))) out.limite = Number.parseInt(pos[2], 10);
  if (!out.nicho || !out.cidade) {
    throw new Error('Uso: node collector.mjs --nicho "autopeças" --cidade "Pouso Alegre MG" --limite 5 --out-dir <pasta>\nOu: node collector.mjs autopeças "Pouso Alegre MG" 5');
  }
  if (!Number.isInteger(out.limite) || out.limite < 1) throw new Error('--limite deve ser inteiro >= 1');
  return out;
}

async function main() {
  const { nicho, cidade, limite, outDir } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(outDir, { recursive: true });

  const resultado = await coletar({
    nicho,
    cidade,
    limite,
    onProgress: (p) => {
      // O [fim] original inclui os caminhos dos arquivos; emitido apos a gravacao.
      if (p.mensagem && !p.mensagem.startsWith('[fim]')) console.error(p.mensagem);
    }
  });

  const agora = new Date();
  const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
  const base = `prospeccao_${slug(nicho)}_${slug(cidade)}_${hoje}`;
  const csvPath = path.join(outDir, `${base}.csv`);
  const jsonPath = path.join(outDir, `${base}.json`);
  fs.writeFileSync(csvPath, gerarCsv(resultado.registros), 'utf8');
  const payload = {
    query: resultado.query,
    total_cards: resultado.totalCards,
    descartados: resultado.descartados,
    timestamp: resultado.timestamp,
    registros: resultado.aprovados
  };
  fs.writeFileSync(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.error(`[fim] aprovados=${resultado.registros.length} descartados=${resultado.descartados} csv=${csvPath} json=${jsonPath}`);
  console.log(tabelaMarkdown(resultado.registros));
}

const executadoDireto = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (executadoDireto) {
  main().catch((e) => {
    console.error(`[erro] ${e.stack || e.message}`);
    process.exitCode = 1;
  });
}

// Os mesmos 10 exports da fachada original, para nao quebrar quem importa o CLI.
export {
  bairroDoEndereco, digitsDeWhatsapp, nivelPresenca, publicoAlvo, gancho,
  resumoLexico, gerarCsv, tabelaMarkdown, processarRegistro, parseArgs
};
