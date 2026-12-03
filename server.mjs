#!/usr/bin/env node
// Servidor HTTP local da aplicação de prospecção.
// node:http puro; bind exclusivo em 127.0.0.1:3789; SSE para progresso de coleta.
//
// Nota de CSP: `style-src 'self' 'unsafe-inline'` é necessário porque a UI usa
// estilos inline dinâmicos (largura da barra de progresso e estados das linhas).
// `script-src 'self'` permanece rígido: todo JS vem de /app.js; sem eval, sem
// scripts inline e sem connect externo (`connect-src 'self'`).

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { gerarCsv, slug } from './src/core.mjs';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(RAIZ, 'public');
const JOBS_DIR = path.join(RAIZ, 'data', 'jobs');
const WORKER = path.join(RAIZ, 'src', 'worker.mjs');

const PORTA = 3789;
const HOST = '127.0.0.1';
const HOST_HEADER = `${HOST}:${PORTA}`;
const ORIGIN = `http://${HOST_HEADER}`;
const MAX_BODY = 8 * 1024;
const MAX_JOBS = 20;
const TIMEOUT_JOB = 300_000;
const MAX_BUFFER = 4 * 1024 * 1024;
const MAX_EVENTOS = 1000;
const MAX_CLIENTES_SSE = 10;
const KEEP_ALIVE_MS = 15_000;

const ESTATICOS = new Set(['/', '/index.html', '/app.js', '/styles.css', '/favicon.svg']);
const TERMINAIS = new Set(['concluido', 'erro', 'cancelado']);
const TIPOS_PROGRESSO = new Set(['feed', 'card', 'resumo']);

const HEADERS_BASE = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; ')
});

const jobs = new Map();
const clientes = new Map();
const filhosAtivos = new Set();

// ---------- utilitários de resposta ----------

function json(res, status, corpo, headers = {}) {
  const buf = Buffer.from(JSON.stringify(corpo), 'utf8');
  res.writeHead(status, {
    ...HEADERS_BASE,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
    ...headers
  });
  res.end(buf);
}

function erro(res, status, codigo, mensagem) {
  json(res, status, { erro: codigo, mensagem });
}

function arquivo(res, status, tipo, buf, headers = {}) {
  res.writeHead(status, {
    ...HEADERS_BASE,
    'Content-Type': tipo,
    'Content-Length': buf.length,
    ...headers
  });
  res.end(buf);
}

function headersValidos(req) {
  if (req.headers.host !== HOST_HEADER) return false;
  if (req.headers.origin !== undefined && req.headers.origin !== ORIGIN) return false;
  return true;
}

function segmentoSeguro(value) {
  try {
    const s = decodeURIComponent(value);
    return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s) ? s : null;
  } catch {
    return null;
  }
}

function mensagemSegura(value, limite = 500) {
  return String(value ?? '')
    .replace(/[\r\n\u0000]+/g, ' ')
    .trim()
    .slice(0, limite);
}

function numero(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// ---------- estáticos ----------

function contentType(nome) {
  if (nome.endsWith('.html')) return 'text/html; charset=utf-8';
  if (nome.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (nome.endsWith('.css')) return 'text/css; charset=utf-8';
  if (nome.endsWith('.svg')) return 'image/svg+xml';
  return null;
}

function servindoAssetSeguro(pathname) {
  return pathname.startsWith('/assets/') && (pathname.endsWith('.js') || pathname.endsWith('.css'));
}

function servirEstatico(res, pathname) {
  const ehAsset = servindoAssetSeguro(pathname);
  if (!ESTATICOS.has(pathname) && !ehAsset) return erro(res, 404, 'nao_encontrado', 'Recurso não encontrado.');
  const nome = pathname === '/' ? 'index.html' : pathname.slice(1);
  const absoluto = path.resolve(PUBLIC_DIR, nome);
  const relativo = path.relative(PUBLIC_DIR, absoluto).replace(/\\/g, '/');

  if (relativo.startsWith('..') || path.isAbsolute(relativo) || !contentType(relativo)) {
    return erro(res, 404, 'nao_encontrado', 'Recurso não encontrado.');
  }

  fs.readFile(absoluto, (falha, buf) => {
    if (falha) {
      console.error(`[servidor] estático indisponível ${relativo}: ${falha.message}`);
      return erro(res, 404, 'nao_encontrado', 'Arquivo não disponível.');
    }
    arquivo(res, 200, contentType(relativo), buf);
  });
}

// ---------- estado e persistência dos jobs ----------

function snapshot(job) {
  return {
    jobId: job.jobId,
    status: job.status,
    nicho: job.nicho,
    cidade: job.cidade,
    limite: job.limite,
    iniciadoEm: job.iniciadoEm,
    finalizadoEm: job.finalizadoEm,
    progresso: { ...job.progresso },
    resultado: job.resultado ? JSON.parse(JSON.stringify(job.resultado)) : null,
    erro: job.erro
  };
}

function persistir(job) {
  try {
    fs.mkdirSync(JOBS_DIR, { recursive: true });
    const destino = path.join(JOBS_DIR, `${job.jobId}.json`);
    const temporario = path.join(JOBS_DIR, `${job.jobId}.tmp`);
    fs.writeFileSync(temporario, `${JSON.stringify(snapshot(job), null, 2)}\n`, 'utf8');
    fs.renameSync(temporario, destino);
  } catch (falha) {
    console.error(`[servidor] falha ao persistir job ${job.jobId}: ${falha.stack || falha.message}`);
  }
}

function encerrarClientes(jobId) {
  const conjunto = clientes.get(jobId);
  if (!conjunto) return;
  for (const res of conjunto) {
    try { res.end(); } catch { /* cliente já fechou */ }
  }
  clientes.delete(jobId);
}

function registrarCliente(jobId, res) {
  if (!clientes.has(jobId)) clientes.set(jobId, new Set());
  clientes.get(jobId).add(res);
}

function removerCliente(jobId, res) {
  const conjunto = clientes.get(jobId);
  if (!conjunto) return;
  conjunto.delete(res);
  if (!conjunto.size) clientes.delete(jobId);
}

function escreverEvento(res, ev) {
  res.write(`id: ${ev.id}\nevent: ${ev.nome}\ndata: ${JSON.stringify(ev.payload)}\n\n`);
}

function emitir(job, nome, payload, terminal = false) {
  job.seq += 1;
  const ev = { id: job.seq, nome, payload };
  job.eventos.push(ev);
  if (job.eventos.length > MAX_EVENTOS) job.eventos.shift();

  const conjunto = clientes.get(job.jobId);
  if (conjunto) {
    for (const res of conjunto) {
      try { escreverEvento(res, ev); } catch (falha) {
        console.error(`[servidor] falha ao escrever SSE (${job.jobId}): ${falha.message}`);
      }
    }
  }
  if (terminal) encerrarClientes(job.jobId);
}

function criarJob({ nicho, cidade, limite }) {
  const job = {
    jobId: randomUUID(),
    status: 'na_fila',
    nicho,
    cidade,
    limite,
    iniciadoEm: new Date().toISOString(),
    finalizadoEm: null,
    progresso: { cards: 0, vistos: 0, aprovados: 0, descartados: 0, ultimaMensagem: '' },
    resultado: null,
    erro: null,
    seq: 0,
    eventos: [],
    filho: null
  };
  jobs.set(job.jobId, job);

  while (jobs.size > MAX_JOBS) {
    const maisAntigo = jobs.keys().next().value;
    if (!maisAntigo || maisAntigo === job.jobId) break;
    jobs.delete(maisAntigo);
    encerrarClientes(maisAntigo);
    try {
      fs.rmSync(path.join(JOBS_DIR, `${maisAntigo}.json`), { force: true });
    } catch (falha) {
      console.error(`[servidor] falha ao remover snapshot antigo ${maisAntigo}: ${falha.message}`);
    }
  }

  persistir(job);
  return job;
}

// ---------- SSE ----------

function handleEventos(req, res, job) {
  const existentes = clientes.get(job.jobId);
  if (existentes && existentes.size >= MAX_CLIENTES_SSE) {
    console.warn(`[servidor] limite de ${MAX_CLIENTES_SSE} clientes SSE excedido no job ${job.jobId}.`);
    return json(res, 429, {
      erro: 'muitas_conexoes',
      mensagem: `Máximo de ${MAX_CLIENTES_SSE} conexões SSE simultâneas por job.`
    });
  }

  const lastId = req.headers['last-event-id'];
  res.writeHead(200, {
    ...HEADERS_BASE,
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write('retry: 2000\n\n');
  registrarCliente(job.jobId, res);

  if (lastId !== undefined && String(lastId).trim() !== '') {
    // Reconexção: snapshot substitui a repetição de linhas já vistas.
    try {
      escreverEvento(res, { id: job.seq, nome: 'snapshot', payload: snapshot(job) });
    } catch (falha) {
      console.error(`[servidor] falha no snapshot SSE (${job.jobId}): ${falha.message}`);
    }
  } else {
    // Cliente novo recebe o histórico (inclusive o start sintético) sem duplicar ids.
    for (const ev of job.eventos) {
      try { escreverEvento(res, ev); } catch { break; }
    }
  }

  if (TERMINAIS.has(job.status)) {
    removerCliente(job.jobId, res);
    res.end();
    return;
  }

  const timer = setInterval(() => {
    try { res.write(': keep-alive\n\n'); } catch { clearInterval(timer); }
  }, KEEP_ALIVE_MS);
  if (typeof timer.unref === 'function') timer.unref();

  const limpar = () => {
    clearInterval(timer);
    removerCliente(job.jobId, res);
  };
  res.on('close', limpar);
  res.on('error', limpar);
}

// ---------- worker e eventos do worker ----------

// Worker atual envia `registros` com `evidencias`. Worker antigo envia
// `registros` sem evidencias e `aprovados` com evidencias: preserva a
// precedência de `registros` e troca apenas quando nenhum traz evidencias.
// Nunca mescla nem duplica campos entre as duas listas.
function resolverRegistros(bruto) {
  const registros = Array.isArray(bruto.registros) ? bruto.registros : null;
  const aprovados = Array.isArray(bruto.aprovados) ? bruto.aprovados : null;
  const comEvidencias = (r) => r && typeof r === 'object' && 'evidencias' in r;
  if (registros && aprovados && aprovados.length && !registros.some(comEvidencias)) {
    return aprovados;
  }
  return registros ?? aprovados ?? [];
}

function finalizarSucesso(job, dados) {
  if (TERMINAIS.has(job.status)) return;
  const bruto = dados && typeof dados === 'object' ? dados : {};
  const registros = resolverRegistros(bruto);
  const totalCards = numero(bruto.total_cards ?? bruto.totalCards, job.progresso.cards);
  const descartados = numero(bruto.descartados, job.progresso.descartados);

  job.resultado = {
    query: typeof bruto.query === 'string' && bruto.query ? bruto.query : `${job.nicho} ${job.cidade}`,
    total_cards: totalCards,
    descartados,
    timestamp: typeof bruto.timestamp === 'string' && bruto.timestamp ? bruto.timestamp : new Date().toISOString(),
    registros
  };
  job.progresso.cards = totalCards;
  job.progresso.descartados = descartados;
  job.progresso.aprovados = registros.length;
  job.progresso.vistos = Math.max(job.progresso.vistos, registros.length + descartados);
  job.progresso.ultimaMensagem = `concluído: ${registros.length} registro(s) aprovado(s)`;
  job.finalizadoEm = new Date().toISOString();
  job.status = 'concluido';
  persistir(job);
  emitir(job, 'done', { jobId: job.jobId, total: registros.length, resultado: job.resultado }, true);
}

function finalizarErro(job, mensagem) {
  if (TERMINAIS.has(job.status)) return;
  job.status = 'erro';
  job.erro = mensagemSegura(mensagem) || 'Falha na coleta.';
  job.finalizadoEm = new Date().toISOString();
  job.progresso.ultimaMensagem = `erro: ${job.erro}`;
  persistir(job);
  emitir(job, 'error', { jobId: job.jobId, mensagem: job.erro }, true);
}

function processarLinha(job, linha) {
  const bruta = linha.trim();
  if (!bruta) return;

  let dado;
  try {
    dado = JSON.parse(bruta);
  } catch {
    console.warn(`[servidor] stdout não-JSON ignorado no job ${job.jobId}: ${bruta.slice(0, 200)}`);
    return;
  }
  if (!dado || typeof dado !== 'object' || Array.isArray(dado)) {
    console.warn(`[servidor] linha de stdout inesperada ignorada no job ${job.jobId}.`);
    return;
  }

  if (dado.tipo === 'progress') {
    job.progresso = {
      cards: numero(dado.cards),
      vistos: numero(dado.vistos),
      aprovados: numero(dado.aprovados),
      descartados: numero(dado.descartados),
      ultimaMensagem: mensagemSegura(dado.mensagem, 300)
    };
    persistir(job);
    const tipo = TIPOS_PROGRESSO.has(dado.evento) ? dado.evento
      : TIPOS_PROGRESSO.has(dado.tipo) ? dado.tipo : 'card';
    emitir(job, 'progress', {
      jobId: job.jobId,
      cards: job.progresso.cards,
      vistos: job.progresso.vistos,
      aprovados: job.progresso.aprovados,
      descartados: job.progresso.descartados,
      mensagem: job.progresso.ultimaMensagem,
      tipo
    });
    return;
  }

  if (dado.tipo === 'done') return finalizarSucesso(job, dado.resultado);
  if (dado.tipo === 'error') return finalizarErro(job, dado.mensagem || 'Falha no worker.');

  console.warn(`[servidor] evento de worker desconhecido ignorado no job ${job.jobId}: ${String(dado.tipo).slice(0, 60)}`);
}

function iniciarWorker(job) {
  let filho;
  try {
    filho = spawn(
      process.execPath,
      [WORKER, '--nicho', job.nicho, '--cidade', job.cidade, '--limite', String(job.limite)],
      {
        cwd: RAIZ,
        shell: false,
        timeout: TIMEOUT_JOB,
        maxBuffer: MAX_BUFFER,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      }
    );
  } catch (falha) {
    console.error(`[servidor] falha no spawn do worker: ${falha.stack || falha.message}`);
    return finalizarErro(job, `Falha ao iniciar worker: ${falha.message}`);
  }

  job.filho = filho;
  filhosAtivos.add(filho);
  let pendente = '';
  let bytesStdout = 0;
  let bytesStderr = 0;
  let limiteExcedido = false;

  // `maxBuffer` do spawn não cobre os pipes de stdio; contamos os bytes recebidos.
  function excedeuLimite(origem, bytes) {
    if (bytes <= MAX_BUFFER) return false;
    if (limiteExcedido) return true;
    limiteExcedido = true;
    console.error(
      `[servidor] limite de ${MAX_BUFFER} bytes excedido em ${origem} do worker ${job.jobId} (${bytes} bytes); encerrando filho.`
    );
    finalizarErro(job, `Saída do worker excedeu o limite de ${MAX_BUFFER} bytes (${origem}).`);
    try { filho.kill('SIGTERM'); } catch { /* já encerrado */ }
    return true;
  }

  filho.stdout.setEncoding('utf8');
  filho.stdout.on('data', (pedaco) => {
    bytesStdout += Buffer.byteLength(pedaco, 'utf8');
    if (excedeuLimite('stdout', bytesStdout)) return;
    pendente += pedaco;
    let quebra;
    while ((quebra = pendente.indexOf('\n')) >= 0) {
      const linha = pendente.slice(0, quebra);
      pendente = pendente.slice(quebra + 1);
      processarLinha(job, linha);
    }
  });

  filho.stderr.setEncoding('utf8');
  filho.stderr.on('data', (pedaco) => {
    bytesStderr += Buffer.byteLength(pedaco, 'utf8');
    if (excedeuLimite('stderr', bytesStderr)) return;
    console.error(`[worker ${job.jobId}] ${String(pedaco).trimEnd()}`);
  });

  filho.on('error', (falha) => {
    console.error(`[servidor] erro no worker ${job.jobId}: ${falha.stack || falha.message}`);
    finalizarErro(job, `Falha no worker: ${falha.message}`);
  });

  filho.on('close', (codigo, sinal) => {
    filhosAtivos.delete(filho);
    job.filho = null;
    if (job.status === 'rodando' || job.status === 'na_fila') {
      finalizarErro(job, `Worker encerrado sem resultado (código ${codigo ?? 'n/a'}, sinal ${sinal ?? 'n/a'}).`);
    }
  });
}

// ---------- POST /api/jobs ----------

function lerBody(req) {
  return new Promise((resolve, reject) => {
    const pedacos = [];
    let tamanho = 0;
    let grande = false;
    req.on('data', (pedaco) => {
      tamanho += pedaco.length;
      if (tamanho > MAX_BODY) {
        grande = true;
        pedacos.length = 0;
        return;
      }
      if (!grande) pedacos.push(pedaco);
    });
    req.on('end', () => resolve({ grande, corpo: grande ? '' : Buffer.concat(pedacos).toString('utf8') }));
    req.on('error', reject);
  });
}

function validarDados(dados) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    return { body: 'Objeto JSON esperado.' };
  }
  const detalhes = {};
  for (const campo of ['nicho', 'cidade']) {
    const valor = dados[campo];
    if (typeof valor !== 'string' || valor.trim().length === 0 || valor.length > 80) {
      detalhes[campo] = 'Deve ser string não vazia de 1 a 80 caracteres.';
    } else if (/[\r\n\u0000]/.test(valor)) {
      detalhes[campo] = 'Não pode conter CR, LF ou NUL.';
    }
  }
  if (!Number.isInteger(dados.limite) || dados.limite < 1 || dados.limite > 50) {
    detalhes.limite = 'Deve ser inteiro entre 1 e 50.';
  }
  return detalhes;
}

async function handlePostJobs(req, res) {
  const tipo = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (tipo !== 'application/json') return erro(res, 415, 'content_type', 'Use application/json.');

  let lido;
  try {
    lido = await lerBody(req);
  } catch (falha) {
    console.error(`[servidor] falha ao ler body: ${falha.stack || falha.message}`);
    return erro(res, 400, 'validacao', 'Não foi possível ler o corpo da requisição.');
  }
  if (lido.grande) return erro(res, 413, 'payload_muito_grande', 'Payload excede o limite de 8 KiB.');

  let dados;
  try {
    dados = JSON.parse(lido.corpo);
  } catch {
    return json(res, 400, { erro: 'validacao', detalhes: { body: 'JSON inválido.' } });
  }

  const detalhes = validarDados(dados);
  if (Object.keys(detalhes).length) return json(res, 400, { erro: 'validacao', detalhes });

  const ocupado = [...jobs.values()].find((j) => j.status === 'na_fila' || j.status === 'rodando');
  if (ocupado) {
    return json(res, 409, {
      erro: 'ocupado',
      jobId: ocupado.jobId,
      mensagem: 'Aguarde a coleta atual terminar.'
    });
  }

  const job = criarJob({
    nicho: dados.nicho.trim(),
    cidade: dados.cidade.trim(),
    limite: dados.limite
  });

  json(res, 202, { jobId: job.jobId, status: 'na_fila' });

  job.status = 'rodando';
  persistir(job);
  emitir(job, 'start', {
    jobId: job.jobId,
    nicho: job.nicho,
    cidade: job.cidade,
    limite: job.limite
  });
  iniciarWorker(job);
}

// ---------- exportações ----------

function handleExport(res, job, extensao) {
  if (job.status !== 'concluido' || !job.resultado) {
    return erro(res, 409, 'job_nao_concluido', 'O job ainda não foi concluído.');
  }
  const base = `prospeccao_${slug(`${job.nicho} ${job.cidade}`)}`;

  if (extensao === 'csv') {
    const buf = Buffer.from(gerarCsv(job.resultado.registros ?? []), 'utf8');
    return arquivo(res, 200, 'text/csv; charset=utf-8', buf, {
      'Content-Disposition': `attachment; filename="${base}.csv"`
    });
  }

  const buf = Buffer.from(`${JSON.stringify(job.resultado, null, 2)}\n`, 'utf8');
  return arquivo(res, 200, 'application/json; charset=utf-8', buf, {
    'Content-Disposition': `attachment; filename="${base}.json"`
  });
}

// ---------- roteamento ----------

async function handle(req, res) {
  if (!headersValidos(req)) return erro(res, 403, 'acesso_negado', 'Somente 127.0.0.1:3789 é permitido.');

  let url;
  try {
    url = new URL(req.url ?? '/', ORIGIN);
  } catch {
    return erro(res, 400, 'url_invalida', 'URL inválida.');
  }
  if (url.host !== HOST_HEADER) return erro(res, 403, 'acesso_negado', 'Host não autorizado.');

  const caminho = url.pathname;
  const metodo = req.method ?? 'GET';

  if (metodo === 'GET' && caminho === '/api/health') {
    const atual = [...jobs.values()].find((j) => j.status === 'na_fila' || j.status === 'rodando');
    return json(res, 200, {
      ok: true,
      porta: PORTA,
      ocupado: Boolean(atual),
      jobAtual: atual ? atual.jobId : null
    });
  }

  if (metodo === 'POST' && caminho === '/api/jobs') return handlePostJobs(req, res);

  if (metodo === 'GET') {
    let match;
    if (ESTATICOS.has(caminho) || servindoAssetSeguro(caminho)) return servirEstatico(res, caminho);

    match = /^\/api\/jobs\/([^/]+)\/events$/.exec(caminho);
    if (match) {
      const jobId = segmentoSeguro(match[1]);
      const job = jobId ? jobs.get(jobId) : null;
      if (!job) return erro(res, 404, 'job_nao_encontrado', 'Job não encontrado.');
      return handleEventos(req, res, job);
    }

    match = /^\/api\/jobs\/([^/]+)\/export\.(csv|json)$/.exec(caminho);
    if (match) {
      const jobId = segmentoSeguro(match[1]);
      const job = jobId ? jobs.get(jobId) : null;
      if (!job) return erro(res, 404, 'job_nao_encontrado', 'Job não encontrado.');
      return handleExport(res, job, match[2]);
    }

    match = /^\/api\/jobs\/([^/]+)$/.exec(caminho);
    if (match) {
      const jobId = segmentoSeguro(match[1]);
      const job = jobId ? jobs.get(jobId) : null;
      if (!job) return erro(res, 404, 'job_nao_encontrado', 'Job não encontrado.');
      return json(res, 200, snapshot(job));
    }
  }

  return erro(res, 404, 'nao_encontrado', 'Recurso não encontrado.');
}

const servidor = http.createServer((req, res) => {
  Promise.resolve(handle(req, res)).catch((falha) => {
    console.error(`[servidor] erro não tratado: ${falha.stack || falha.message}`);
    if (!res.headersSent) erro(res, 500, 'erro_interno', 'Erro interno do servidor.');
    else {
      try { res.end(); } catch { /* cliente já fechou */ }
    }
  });
});

servidor.listen(PORTA, HOST, () => {
  console.log(`[servidor] pronto em http://${HOST_HEADER} (bind exclusivo em ${HOST})`);
});

function encerrar() {
  for (const filho of filhosAtivos) {
    try { filho.kill('SIGTERM'); } catch { /* já encerrado */ }
  }
  servidor.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);

export { servidor };
