# Progresso — Interface web local

## Sessão 2026-11-30

- [x] Carregadas skills `architect`, `impeccable`, `planning-with-files`, `full-stack-developer`, `api-engineer`, `dim-pickles-tecnico`, `dim-pickles-revisor`, `security-auditor`, `webapp-testing`.
- [x] Subagente `explore` mapeou o motor original — STATUS SUCESSO.
- [x] Subagente `dim-pesquisador` estudou SSE, segurança, persistência, UX e armadilhas com fontes primárias — STATUS SUCESSO.
- [x] Pasta `D:\Desenvolvimento\prospeccao-maps-web` criada; `task_plan.md`, `findings.md`, `progress.md`, `package.json`, `docs/api.md` escritos; porta 3789 confirmada livre.
- [x] `mapweb-02-core` (dim-implementador): `src/core.mjs`, `src/scrape.mjs`, `src/worker.mjs`, `collector.mjs`, `tests/test-parsing.mjs`; 30 asserções OK; SHA256 do motor original idêntico; 1 coleta real de 5 leads em `data\`.
- [x] `mapweb-03-server` (dim-implementador): `server.mjs`, `tests/test-api.mjs`; 28 asserções, 0 falhas; SSE ids 1–7; CSV exportado com BOM/CRLF/16 colunas. As verificações de Host/Origin maliciosos e travessia de path feitas naquela fase foram manuais — **não** eram asserções de `tests/test-api.mjs`.
- [x] `mapweb-04-ui` (dim-implementador): `public\index.html`, `styles.css`, `app.js`; 33 ids sem duplicata; 30 referências sem id ausente; 16 FIELDS na ordem; `textContent` sem `innerHTML`.
- [x] `mapweb-08-server-fixes` (dim-implementador): normalização defensiva de `registros[].evidencias` no servidor; limite de 10 conexões SSE por job (11ª → 429); byte cap de 4 MiB em stdout/stderr; 403/404/413/415/409 e `Last-Event-ID` passaram a ser asserções automatizadas; 52 asserções, 0 falhas. Nenhuma segunda coleta real foi necessária.
- [x] Revisão `mapweb-09` (`dim-revisor`): `changes_requested` com SSRF remanescente, testes de fórmula incompletos e pendências documentais; auditoria `mapweb-06` (`dim-auditor-seguranca`) concluída sem achados de severidade alta.
- [x] Correção aplicada: `urlPublicaSegura()` reforçada, conexão com IP fixo validado (anti-rebinding), teto de 1 MiB no HTML, variantes de formula injection testadas; `playwright-core@1.65.1` fixo; documentação alinhada.
- [x] Revisão `mapweb-10` (`dim-revisor`): `changes_requested` por bypass IPv4-compatible/NAT64 em `ipv6Publico()`; achado corrigido com rejeição de IPv4-embedded (`::127.0.0.1`, `::7f00:1`, `::ffff:0:0/96`, `64:ff9b::/96`, Teredo). Semgrep `p/default` teve 1 finding confirmado como falso positivo.
- [x] `node tests/test-parsing.mjs` → 65 asserções, 0 falhas; `node tests/test-api.mjs` → 52 asserções, 0 falhas; `node --check` OK em todos os `.mjs`/`.js`; porta 3789 livre ao final.
- [x] Revisão final `mapweb-10-follow-up` (`dim-revisor`): `approve`, sem achados materiais remanescentes das revisões `mapweb-09` e `mapweb-10`. Ajustes cosméticos aplicados: contagem impressa 65 asserções e referência `tests/test-parsing.mjs:3`.
- [x] Teste real no navegador: servidor em `127.0.0.1:3789`, job `ab1d1f06-1af9-4c89-851b-64edd984d5bd`, progresso `rodando → concluído`, 5/5 registros, 8 cards vistos, filtro e ordenação funcionais, detalhe com 16 campos + evidências, exports CSV/JSON 200. Screenshot em `data/ui-final.png`.

## Comandos executados

| Comando | Resultado |
|---|---|
| `Test-Path 'D:\Desenvolvimento'` | True |
| `Get-NetTCPConnection -LocalPort 3789` | Livre |
| `node tests/test-parsing.mjs` (subagente) | 30 assertions OK |
| `node collector.mjs --nicho autopeças --cidade "Pouso Alegre MG" --limite 5 --out-dir ...\data` | EXIT=0, 5 aprovados |
| `node tests/test-api.mjs` (subagente) | EXIT=0, 28 asserções, 0 falhas |
| `node --check server.mjs` e `node --check tests/test-api.mjs` | ambos OK |
| `node tests/test-api.mjs` (mapweb-08-server-fixes) | EXIT=0, 52 asserções, 0 falhas; códigos HTTP observados: 200/202/400/403/404/409/413/415/429 |
| `node --check src/core.mjs` e `node --check tests/test-parsing.mjs` | ambos OK |
| `node tests/test-parsing.mjs` (correção mapweb-09) | EXIT=0, 62 asserções, 0 falhas |
| `node tests/test-parsing.mjs` (correção mapweb-10) | EXIT=0, 65 asserções, 0 falhas |
| `semgrep scan --config auto --metrics=off` | recusou: auto exige telemetria; não ativada |
| `semgrep scan --config p/default --metrics=off --quiet` | 1 finding em `src/core.mjs:45`, validado como falso positivo (léxico hardcoded + escape) |
| `node server.mjs` (background) | HTTP 200 em `/api/health` e `/` |
| Navegador real — clique em `Coletar` e espera por `de 5 registros` | `concluído`, 5/5 registros, vistos 5/8, aprovados 5 |
| Navegador real — filtro `Celinho` / limpeza | `1 de 5 registros` / `5 de 5 registros` |
| Navegador real — clique no detalhe e em `nota_google` | 16 campos + evidências; ordem 4,3 / 4,6 / 4,6 / 4,9 / 5,0 |
| `GET /api/jobs/ab1d1f06-.../export.csv` e `export.json` | 200; JSON com 5 registros e `evidencias` em todos |

## Notas

- Motor original em `C:\Users\marco\.ai-plugins-hub\local-maps-prospector` intacto: SHA256 `699089F9DBCCEAB95B3E1E530E80D8D80388133EA9BDF7B96F2F07E65CCBCA52`.
- Nenhum login, envio de mensagem, push, deploy, gasto ou exclusão de dados reais.
- Erros de console não materiais: `favicon.ico` 404 e avisos de permissions policy em script do gstatic; não afetaram coleta, tabela, filtros, detalhe ou exports.
- Evidência visual versionada localmente em `data/ui-final.png` (idêntica ao screenshot capturado).
- Google Maps reordena o feed: a execução no navegador gerou a ordem exibida; nenhum contato foi inventado (Celinho aparece sem Instagram nesta execução).
