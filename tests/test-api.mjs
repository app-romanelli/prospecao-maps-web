#!/usr/bin/env node
// Teste de integração da API local. Sem dependências externas: node:http via fetch,
// servidor iniciado como child process e UMA coleta real autorizada com --limite 2.
// A reconexão Last-Event-ID reaproveita esse mesmo job; não há segunda coleta.
// Nunca faz login, não envia mensagem e não clica em links wa.me.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FIELDS } from '../src/core.mjs';

const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SERVIDOR = path.join(RAIZ, 'server.mjs');
const BASE = 'http://127.0.0.1:3789';
const MAX_SSE = 10;

let assercoes = 0;
const falhas = [];

function ok(condicao, rotulo) {
  assercoes += 1;
  if (!condicao) {
    falhas.push(rotulo);
    throw new Error(`ASSERT FALHOU: ${rotulo}`);
  }
  console.log(`[OK ${String(assercoes).padStart(2, '0')}] ${rotulo}`);
}

function registrarSaida(prefixo, dados) {
  const texto = String(dados);
  process.stdout.write(texto.split(/\r?\n/).filter(Boolean).map((l) => `${prefixo} ${l}`).join('\n') + '\n');
}

function comTimeout(promessa, ms, rotulo) {
  let timer;
  return Promise.race([
    promessa.finally(() => clearTimeout(timer)),
    new Promise((_, rejeitar) => { timer = setTimeout(() => rejeitar(new Error(rotulo)), ms); })
  ]);
}

function comEvidencias(registros) {
  return Array.isArray(registros) && registros.length > 0 && registros.every((r) =>
    r && typeof r === 'object' && r.evidencias && typeof r.evidencias === 'object' &&
    typeof r.evidencias.pagina_maps === 'string' &&
    r.evidencias.contatos && typeof r.evidencias.contatos === 'object' &&
    Array.isArray(r.evidencias.avaliacoes));
}

const filho = spawn(process.execPath, [SERVIDOR], {
  cwd: RAIZ,
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true
});
filho.stdout.on('data', (d) => registrarSaida('[servidor stdout]', d));
filho.stderr.on('data', (d) => registrarSaida('[servidor stderr]', d));

async function requisitar(caminho, opcoes = {}) {
  const resposta = await fetch(`${BASE}${caminho}`, opcoes);
  const buf = Buffer.from(await resposta.arrayBuffer());
  return {
    status: resposta.status,
    headers: resposta.headers,
    buf,
    texto: buf.toString('utf8'),
    json() { return JSON.parse(this.texto); }
  };
}

// fetch/undici não preserva Host nem Origin customizados em requisição same-origin;
// os testes 403 usam http.request bruto para garantir que o header chegue ao servidor.
function requisitarBruta(caminho, headers) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port: 3789, path: caminho, method: 'GET', headers
    }, (res) => {
      const pedacos = [];
      res.on('data', (p) => pedacos.push(p));
      res.on('end', () => {
        const buf = Buffer.concat(pedacos);
        resolve({
          status: res.statusCode,
          headers: res.headers,
          buf,
          texto: buf.toString('utf8'),
          json() { return JSON.parse(this.texto); }
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function esperarSaude(limiteMs = 20_000) {
  const inicio = Date.now();
  while (Date.now() - inicio < limiteMs) {
    if (filho.exitCode !== null) throw new Error(`servidor encerrado com código ${filho.exitCode}`);
    try {
      const resposta = await requisitar('/api/health');
      if (resposta.status === 200) return resposta.json();
    } catch { /* ainda subindo */ }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('servidor não respondeu /api/health no prazo');
}

function lerSse(signal, { headers = {}, aoReceberCabecalho } = {}, job = jobId) {
  return (async () => {
    const resposta = await fetch(`${BASE}/api/jobs/${job}/events`, { signal, headers });
    if (aoReceberCabecalho) aoReceberCabecalho();
    ok(resposta.status === 200, `SSE respondeu HTTP ${resposta.status}`);
    ok(
      String(resposta.headers.get('content-type') ?? '').startsWith('text/event-stream'),
      'SSE Content-Type text/event-stream'
    );
    ok(!resposta.headers.has('access-control-allow-origin'), 'SSE sem Access-Control-Allow-Origin');

    const eventos = [];
    const leitor = resposta.body.getReader();
    const decodificador = new TextDecoder();
    let pendente = '';
    let bloco = {};

    const fecharBloco = () => {
      if (Object.keys(bloco).length) {
        eventos.push({ id: bloco.id ?? null, event: bloco.event ?? null, data: bloco.data ?? '' });
        bloco = {};
      }
    };

    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      pendente += decodificador.decode(value, { stream: true });
      let quebra;
      while ((quebra = pendente.indexOf('\n')) >= 0) {
        let linha = pendente.slice(0, quebra);
        pendente = pendente.slice(quebra + 1);
        if (linha.endsWith('\r')) linha = linha.slice(0, -1);
        if (linha === '') { fecharBloco(); continue; }
        if (linha.startsWith(':')) continue;
        const separador = linha.indexOf(':');
        const campo = separador < 0 ? linha : linha.slice(0, separador);
        let valor = separador < 0 ? '' : linha.slice(separador + 1);
        if (valor.startsWith(' ')) valor = valor.slice(1);
        if (campo === 'id') bloco.id = valor;
        else if (campo === 'event') bloco.event = valor;
        else if (campo === 'data') bloco.data = valor;
      }
    }
    fecharBloco();
    return eventos;
  })();
}

let jobId = null;
let controladorSse = null;
const respostasErro = [];

try {
  console.log('=== TESTE API — início ===');
  const saude = await esperarSaude();
  ok(saude.ok === true && saude.porta === 3789, `health 200: ${JSON.stringify(saude)}`);

  const temIndex = fs.existsSync(path.join(RAIZ, 'public', 'index.html'));
  const home = await requisitar('/');
  if (temIndex) {
    ok(home.status === 200, 'GET / → 200');
    ok(String(home.headers.get('content-type') ?? '').includes('text/html'), 'GET / Content-Type text/html');
    ok(
      String(home.headers.get('content-security-policy') ?? '').includes("connect-src 'self'"),
      'CSP com connect-src same-origin'
    );
  } else {
    ok(
      home.status === 404 && home.json().erro === 'nao_encontrado',
      'GET / → 404 (public/index.html ainda não entregue; comportamento correto do servidor)'
    );
  }
  ok(!home.headers.has('access-control-allow-origin'), 'sem header Access-Control-Allow-Origin');

  const invalido = await requisitar('/api/jobs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nicho: '', cidade: 'Pouso Alegre MG', limite: 0 })
  });
  respostasErro.push(invalido);
  const invalidoJson = invalido.json();
  ok(
    invalido.status === 400 && invalidoJson.erro === 'validacao' &&
      typeof invalidoJson.detalhes?.nicho === 'string' &&
      typeof invalidoJson.detalhes?.limite === 'string' && !('mensagem' in invalidoJson),
    `POST inválido → 400 {erro:'validacao', detalhes:{...}} (${JSON.stringify(invalidoJson.detalhes)})`
  );

  const gigante = await requisitar('/api/jobs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: 'x'.repeat(9 * 1024)
  });
  respostasErro.push(gigante);
  ok(
    gigante.status === 413 && gigante.json().erro === 'payload_muito_grande',
    `POST com body de 9 KiB → 413 payload_muito_grande (${gigante.status})`
  );

  const tipoErrado = await requisitar('/api/jobs', {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: '{}'
  });
  respostasErro.push(tipoErrado);
  ok(tipoErrado.status === 415 && tipoErrado.json().erro === 'content_type', 'POST sem application/json → 415');

  const uuidInexistente = '00000000-0000-4000-8000-000000000000';
  const jobInexistente = await requisitar(`/api/jobs/${uuidInexistente}`);
  respostasErro.push(jobInexistente);
  ok(
    jobInexistente.status === 404 && jobInexistente.json().erro === 'job_nao_encontrado',
    `GET /api/jobs/<uuid inexistente> → 404 job_nao_encontrado (${jobInexistente.status})`
  );

  const pacote = await requisitar('/package.json');
  respostasErro.push(pacote);
  ok(
    pacote.status === 404 && pacote.json().erro === 'nao_encontrado',
    `GET /package.json → 404 fora da allowlist (${pacote.status})`
  );

  const travessia = await requisitar('/%2e%2e/collector.mjs');
  respostasErro.push(travessia);
  ok(
    travessia.status === 404 && travessia.json().erro === 'nao_encontrado' &&
      !travessia.texto.includes('chromium.launch'),
    `GET /%2e%2e/collector.mjs → 404 sem expor o motor (${travessia.status})`
  );

  const hostMalicioso = await requisitarBruta('/api/health', { Host: 'evil.example' });
  respostasErro.push(hostMalicioso);
  ok(
    hostMalicioso.status === 403 && hostMalicioso.json().erro === 'acesso_negado',
    `Host malicioso → 403 acesso_negado (${hostMalicioso.status})`
  );

  const originMalicioso = await requisitarBruta('/api/health', { Origin: 'http://evil.example' });
  respostasErro.push(originMalicioso);
  ok(
    originMalicioso.status === 403 && originMalicioso.json().erro === 'acesso_negado',
    `Origin malicioso → 403 acesso_negado (${originMalicioso.status})`
  );
  ok(
    !hostMalicioso.headers['access-control-allow-origin'] &&
      !originMalicioso.headers['access-control-allow-origin'],
    'sem Access-Control-Allow-Origin nas respostas 403'
  );

  const aceito = await requisitar('/api/jobs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nicho: 'autopeças', cidade: 'Pouso Alegre MG', limite: 2 })
  });
  const aceitoJson = aceito.json();
  jobId = aceitoJson.jobId;
  ok(
    aceito.status === 202 && aceitoJson.status === 'na_fila' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId),
    `POST válido → 202 com jobId UUID v4 (${jobId})`
  );

  const ocupadoHealth = await requisitar('/api/health');
  ok(ocupadoHealth.json().ocupado === true && ocupadoHealth.json().jobAtual === jobId, 'health sinaliza job atual');

  const exportPrecoceJson = await requisitar(`/api/jobs/${jobId}/export.json`);
  respostasErro.push(exportPrecoceJson);
  ok(
    exportPrecoceJson.status === 409 && exportPrecoceJson.json().erro === 'job_nao_concluido',
    `export.json antes da conclusão → 409 job_nao_concluido (${exportPrecoceJson.status})`
  );
  const exportPrecoceCsv = await requisitar(`/api/jobs/${jobId}/export.csv`);
  respostasErro.push(exportPrecoceCsv);
  ok(
    exportPrecoceCsv.status === 409 && exportPrecoceCsv.json().erro === 'job_nao_concluido',
    `export.csv antes da conclusão → 409 job_nao_concluido (${exportPrecoceCsv.status})`
  );

  let sinalizarCabecalho;
  const cabecalhoSse = new Promise((resolve) => { sinalizarCabecalho = resolve; });
  controladorSse = new AbortController();
  const promessaSse = lerSse(controladorSse.signal, { aoReceberCabecalho: sinalizarCabecalho });
  promessaSse.catch(() => {}); // evita rejeição não tratada se o teste falhar antes do await
  await comTimeout(cabecalhoSse, 20_000, 'cabeçalho da SSE principal não recebido');

  // MW-04: o cliente principal já está registrado; 9 extras completam 10 conexões.
  const controladoresExtras = [];
  const respostasExtras = await Promise.all(
    Array.from({ length: MAX_SSE - 1 }, () => {
      const controle = new AbortController();
      controladoresExtras.push(controle);
      return fetch(`${BASE}/api/jobs/${jobId}/events`, { signal: controle.signal });
    })
  );
  ok(
    respostasExtras.every((r) => r.status === 200),
    `${MAX_SSE} conexões SSE simultâneas aceitas (${respostasExtras.map((r) => r.status).join(',')})`
  );

  const controleExcedente = new AbortController();
  controladoresExtras.push(controleExcedente);
  const excedente = await fetch(`${BASE}/api/jobs/${jobId}/events`, { signal: controleExcedente.signal });
  const excedenteTexto = await excedente.text();
  respostasErro.push({ texto: excedenteTexto });
  ok(
    excedente.status === 429 && JSON.parse(excedenteTexto).erro === 'muitas_conexoes',
    `11ª conexão SSE → 429 muitas_conexoes (${excedente.status} ${excedenteTexto.trim()})`
  );
  for (const controle of controladoresExtras) controle.abort();

  const conflito = await requisitar('/api/jobs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ nicho: 'outro', cidade: 'outra cidade', limite: 2 })
  });
  respostasErro.push(conflito);
  const conflitoJson = conflito.json();
  ok(
    conflito.status === 409 && conflitoJson.erro === 'ocupado' && conflitoJson.jobId === jobId,
    `segundo POST durante execução → 409 sem matar o atual (${JSON.stringify(conflitoJson)})`
  );

  const eventos = await comTimeout(promessaSse, 300_000, 'SSE não terminou em 300 s');
  const nomes = eventos.map((e) => e.event);
  ok(nomes.includes('start'), 'SSE recebeu evento start');
  ok(nomes.includes('progress'), 'SSE recebeu pelo menos um evento progress');
  ok(nomes.includes('done'), 'SSE recebeu evento done');
  ok(
    eventos.every((e) => /^\d+$/.test(String(e.id))),
    'SSE com id sequencial numérico em todos os eventos'
  );

  const trecho = eventos.slice(0, 8)
    .map((e) => `id:${e.id} event:${e.event} data:${String(e.data).slice(0, 160)}`)
    .join('\n');
  console.log('--- trecho do fluxo SSE ---\n' + trecho + '\n--- fim do trecho ---');

  const done = eventos.find((e) => e.event === 'done');
  const donePayload = JSON.parse(done.data);
  ok(donePayload.jobId === jobId && donePayload.total === 2, `done com total=2 (${donePayload.total})`);
  ok(
    comEvidencias(donePayload.resultado?.registros),
    `done com registros[].evidencias (${donePayload.resultado?.registros?.length ?? 'n/a'} registro(s))`
  );
  ok(
    donePayload.resultado.registros.every((r) =>
      Object.keys(r).length === FIELDS.length + 1 && Object.hasOwn(r, 'evidencias')),
    'done sem duplicação de campos (16 campos + evidencias)'
  );

  const snapshot = await requisitar(`/api/jobs/${jobId}`);
  const job = snapshot.json();
  ok(snapshot.status === 200 && job.status === 'concluido', `snapshot concluído (${job.status})`);
  ok(
    Array.isArray(job.resultado?.registros) && job.resultado.registros.length === 2,
    `snapshot com 2 registros (${job.resultado?.registros?.length ?? 'n/a'})`
  );
  ok(comEvidencias(job.resultado?.registros), 'snapshot com registros[].evidencias');
  ok(
    fs.existsSync(path.join(RAIZ, 'data', 'jobs', `${jobId}.json`)),
    'snapshot persistido em data/jobs/<jobId>.json'
  );

  const csv = await requisitar(`/api/jobs/${jobId}/export.csv`);
  ok(csv.status === 200, 'export.csv → 200');
  ok(csv.buf.subarray(0, 3).toString('hex') === 'efbbbf', 'CSV com BOM UTF-8 efbbbf');
  ok(csv.texto.includes('\r\n'), 'CSV com quebras CRLF');
  const linhas = csv.texto.replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);
  ok(linhas.length === 3, `CSV com cabeçalho + 2 registros (${linhas.length} linhas)`);
  ok(linhas[0].split(';').length === 16, `CSV com 16 colunas (${linhas[0].split(';').length})`);
  ok(
    /^attachment; filename="prospeccao_[a-z0-9-]+\.csv"$/.test(String(csv.headers.get('content-disposition'))),
    `Content-Disposition seguro (${csv.headers.get('content-disposition')})`
  );

  const exportJson = await requisitar(`/api/jobs/${jobId}/export.json`);
  const exportado = exportJson.json();
  ok(
    exportJson.status === 200 && Array.isArray(exportado.registros) && exportado.registros.length === 2,
    'export.json → 200 com os 2 registros'
  );
  ok(comEvidencias(exportado.registros), 'export.json com registros[].evidencias');

  // Reconexão após o job terminal: um único evento snapshot, sem replay de done/start.
  const controladorReconexao = new AbortController();
  const eventosReconexao = await comTimeout(
    lerSse(controladorReconexao.signal, { headers: { 'Last-Event-ID': '1' } }),
    20_000,
    'reconexão SSE com Last-Event-ID não terminou em 20 s'
  );
  ok(
    eventosReconexao.length === 1 && eventosReconexao[0].event === 'snapshot',
    `Last-Event-ID → somente evento snapshot (${eventosReconexao.map((e) => e.event).join(',') || 'nenhum'})`
  );
  const snapReconexao = JSON.parse(eventosReconexao[0].data);
  const registrosReconexao = snapReconexao.resultado?.registros ?? [];
  ok(
    snapReconexao.status === 'concluido' && registrosReconexao.length === 2 &&
      !eventosReconexao.some((e) => e.event === 'done' || e.event === 'start'),
    `snapshot da reconexão com 2 registros finais sem repetir eventos (${registrosReconexao.length})`
  );
  ok(comEvidencias(registrosReconexao), 'snapshot da reconexão mantém registros[].evidencias');
  ok(
    new Set(registrosReconexao.map((r) => r.nome_empresa)).size === registrosReconexao.length,
    'snapshot da reconexão sem registros duplicados'
  );

  ok(
    respostasErro.every((r) => !/\n\s*at\s+|Error:|Stack trace/i.test(r.texto)),
    'nenhuma resposta de erro expôs stack trace'
  );

  const finalHealth = await requisitar('/api/health');
  ok(finalHealth.json().ocupado === false && finalHealth.json().jobAtual === null, 'health final livre');

  if (falhas.length) process.exitCode = 1;
  console.log(`=== TESTE API — ${assercoes} asserções, ${falhas.length} falha(s) ===`);
} catch (falha) {
  console.error(`=== TESTE API — FALHA: ${falha.stack || falha.message} ===`);
  process.exitCode = 1;
} finally {
  if (controladorSse) controladorSse.abort();
  if (filho.exitCode === null && !filho.killed) {
    try { filho.kill('SIGTERM'); } catch { /* já encerrado */ }
  }
  await Promise.race([
    new Promise((resolve) => {
      if (filho.exitCode !== null) return resolve();
      filho.once('exit', resolve);
    }),
    new Promise((resolve) => setTimeout(resolve, 5000))
  ]);
  console.log(`=== child do servidor encerrado (exitCode=${filho.exitCode}, signal=${filho.signalCode}) ===`);
}
