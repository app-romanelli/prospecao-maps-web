# Plano — Interface web local para prospecção Google Maps

**Objetivo:** transformar o coletor CLI `local-maps-prospector` numa aplicação web local (aberta no navegador) que dispare coletas, mostre progresso em tempo real e apresente os 16 campos em tabela filtrável, com export CSV/JSON — sem alterar o motor original que serve `/prospect-maps`.

**Diretório de trabalho:** `D:\Desenvolvimento\prospeccao-maps-web`
**Motor original (intocável):** `C:\Users\marco\.ai-plugins-hub\local-maps-prospector`

## Constraints

- Bind apenas em `127.0.0.1`; sem `0.0.0.0`, sem CORS `*`.
- Um job de coleta por vez (fila), para evitar múltiplos Chromes e colisão de arquivos.
- Zero dado fictício: a UI renderiza somente registros aprovados com contato verificável.
- CSV final mantém BOM `efbbbf`, CRLF, 16 colunas, `;` e aspas duplicadas (contrato atual).
- CLI existente (`node collector.mjs ...`) continua funcionando com o mesmo stdout/stderr e nomes de arquivo.
- Nenhuma ação externa: sem login, sem envio de mensagem, sem push, sem deploy.

## Phases

### Phase 1: Fundação, contrato e planejamento
**Status:** complete

Criar estrutura de pastas, `package.json`, contrato da API (`docs/api.md`) e Registro de decisões. Confirmar porta livre e preservar motor original.

### Phase 2: Adaptar motor sem quebrar o CLI
**Status:** complete

Extrair funções puras para `src/core.mjs` e loop de coleta para `src/scrape.mjs` com `onProgress` e retorno em memória. `collector.mjs` vira fachada CLI com os mesmos exports e nomes de arquivo.

### Phase 3: Servidor HTTP local com SSE
**Status:** complete

`node:http` em `127.0.0.1`, `POST /api/jobs`, `GET /api/jobs/:id`, `GET /api/jobs/:id/events` (SSE), `GET /api/jobs/:id/export.csv`, arquivos estáticos. Fila de 1 job, timeout, validação de Host/Origin e limites de body.

### Phase 4: Interface web (modo Operate)
**Status:** complete

`public/index.html`, `styles.css`, `app.js`: formulário compacto, barra de progresso, tabela de 16 colunas com coluna fixa/sticky, filtros, ordenação, detalhe expansível por linha, estados de loading/erro/empty, download CSV/JSON.

### Phase 5: Testes, validação real e revisão independente
**Status:** complete

`npm ls`, `node --check`, testes de parsing reaproveitados, teste de API com job real, validação BOM/CRLF/16 colunas, revisão por `dim-revisor` e auditoria de segurança por `dim-auditor-seguranca`.

### Phase 6: Teste no navegador e entrega
**Status:** complete

Página aberta em navegador real com Playwright MCP (o subagente `dim-navegador` não era necessário), coleta de 5 leads disparada pela UI, evidência visual capturada em `data/ui-final.png`, resultados/filtros/ordenação/detalhe/exports confirmados e revisão aprovada.

## Decisions

| ID | Decisão | Justificativa |
|---|---|---|
| D1 | HTTP local + SSE (não WebSocket, não Electron) | Unidirecional servidor→cliente é exatamente o progresso; menor complexidade; fontes MDN/WHATWG. |
| D2 | Coletor em child process, não dentro do servidor | Isola Playwright, evita vazamento de browser e mantém o CLI intacto. |
| D3 | JSON por job + CSV export (sem SQLite no MVP) | 5–100 leads, uma execução por vez; evita driver nativo no Windows; SQLite fica como evolução. |
| D4 | Cópia isolada em `D:\Desenvolvimento` | Preserva o contrato `/prospect-maps` e o agente `prospector-local` sem risco de regressão. |
| D5 | Fila de 1 job | Evita colisão de nomes de arquivo, múltiplos Chromes e CAPTCHA do Maps. |
| D6 | Correção do payload: `registros` com `evidencias`; servidor normaliza worker antigo | Worker atual envia `registros` com `evidencias`; se `registros` não trouxer evidencias e `aprovados` trouxer, o servidor usa `aprovados`. Preserva precedência, não mescla nem duplica campos. |
| D7 | Limite de 10 clientes SSE por job e byte cap de 4 MiB | Evita excesso de streams por job (11ª conexão → 429) e crescimento ilimitado de stdout/stderr mesmo sem `maxBuffer` efetivo no `spawn`. |
| D8 | Camadas de validação anti-SSRF em `instagramDoSite` | Valida literais IPv4/IPv6 (incluindo formas IPv4-compatible/NAT64) e sufixos internos, resolve DNS com `all:true`, usa o IP validado no `lookup` da conexão (sem rebinding), revalida redirects e limita HTML a 1 MiB. Sem login e sem fetch para entrada do usuário. |

## Errors Encountered

| Error | Attempt | Resolution |
|---|---|---|
| (nenhum até aqui) | — | — |
