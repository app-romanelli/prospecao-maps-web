# Descobertas — estudo pré-implementação

## Arquitetura do motor original (evidência do subagente `explore`, somente leitura)

As referências de linha deste bloco são do arquivo original `C:\Users\marco\.ai-plugins-hub\local-maps-prospector\collector.mjs`, não da fachada de 86 linhas deste projeto.

- `collector.mjs:11-16` — `FIELDS` com as 16 colunas.
- `collector.mjs:399-408` — `csvField`/`gerarCsv`: BOM `\uFEFF`, CRLF, `;`, aspas duplicadas.
- `collector.mjs:421-535` — `main()` lê `process.argv.slice(2)`, faz `launch`/`newContext`/`newPage`, loop, grava CSV/JSON com nome determinístico por nicho+cidade+data (`:518-522`), imprime stderr/stdout.
- `collector.mjs:83-86` — a fachada expõe os mesmos 10 exports do motor original e precisam ser preservados; `tests/test-parsing.mjs:3` importa diretamente de `src/core.mjs`, não da fachada.
- `package.json` — única dependência: `playwright-core@1.65.1` (versão fixa, sem `^`); `"type": "module"`.
- `collector.mjs:217-228` — Chrome do sistema via `executablePath`, fallback `channel:'chrome'`, sem login.
- `collector.mjs:191-215` — `instagramDoSite` via `fetch` nativo, timeout 8 s.
- Progresso hoje é `console.error` em `:443,460,468,483,488,493-495,499,502-503,507-509,533`.
- Registros existem em memória em `aprovados` (`:435,502`) e `registros` (`:523`) **antes** da escrita em disco (`:524,532`).
- Riscos reais: `process.argv` global (`:422`), `launch`/`newContext` fora do `try` (`:428-434` vs `:439`) com vazamento se falhar, colisão de arquivos por mesmo nicho+cidade+data, logs intercalados em paralelo, pressão sobre o Maps.

## Padrão web recomendado (subagente `dim-pesquisador`, fontes primárias)

- **HTTP local + SSE**: `POST /jobs` cria job → `EventSource('/jobs/:id/events')` recebe `start/progress/done/error` → `GET /jobs/:id` dá snapshot na reconexão (`Last-Event-ID`). Fontes: MDN `Using server-sent events` (2026-09-03), WHATWG HTML SSE (2026-11-27), web.dev.
- **Segurança mínima**: bind `127.0.0.1`, validar `Host`/`Origin`, same-origin sem CORS `*`, `jobId` opaco mapeado no servidor, `path.relative` para conter paths, limites de body/tempo/sockets, `spawn` sem `shell:true`. Fontes: Node `net`/`child_process` (v26.13.1), Node Security Best Practices, OWASP Path Traversal/Input Validation, MDN CORS (2026-10-28).
- **Persistência**: CSV/JSON atuais como export; SQLite indicado se houver histórico/filtros/dedupe (`sqlite.org/whentouse.html`, 2025-05-31). Para 5–100 leads e um job por vez, JSON + CSV resolve sem dependência nativa.
- **UX (impeccable `reference/operate.md`)**: tabelas densas aceitáveis, coluna identificadora fixa + scroll horizontal, cabeçalho sticky, skeleton em loading, contador "12/100", empty state que ensina, badges `warning` por linha, motion 150–250 ms, evitar modal.
- **Armadilhas**: Playwright em produção usar `newContext()` + `context.newPage()`; fechar contexto antes do browser; `maxBuffer` explícito; timeout por job; CSV com BOM opcional (Unicode FAQ / WHATWG Encoding) — aqui mantemos BOM para compatibilidade com o contrato existente.

## Correções finais (revisão `mapweb-09`)

- `src/core.mjs` — `urlPublicaSegura()` bloqueia `0.0.0.0/8`, `::`, IPv4-mapped IPv6, IPv4-compatible (`::7f00:1`), translated (`::ffff:0:0/96`), NAT64 (`64:ff9b::/96`), Teredo, `100.64.0.0/10`, faixas reservadas, credenciais em URL e hosts sufixados `.local`/`.internal`/`.home.arpa`. `buscarHtmlPublico()` resolve DNS com `all:true`, exige que **todos** os IPs sejam públicos e fixa o IP validado no `lookup` da conexão, impedindo DNS rebinding; redirects são revalidados (máx. 2) e o HTML tem teto de 1 MiB. Testes cobrem 19 vetores sem rede real.
- Semgrep: `--config auto --metrics=off` recusou (auto exige telemetria; não ativada). `--config p/default --metrics=off` retornou 1 finding em `src/core.mjs:45` (`detect-non-literal-regexp`): falso positivo confirmado — o termo vem só de léxicos hardcoded e é escapado antes de `new RegExp`. Nenhuma mudança de código necessária.
- `src/core.mjs` — `csvField()` neutraliza fórmulas iniciadas por `=`, `+`, `-` ou `@` com prefixo `'`; BOM/CRLF/16 colunas e valores reais (`4,3`, telefone, wa.me) permanecem intactos.
- Snapshot `data/jobs/e148eafb-e38f-4fcc-8e22-4be263e59f5e.json` é histórico (gerado antes da correção do payload); não contém `evidencias`. Snapshots novos gerados pelo runtime contêm `registros[].evidencias`; o servidor também normaliza worker antigo usando `aprovados` quando necessário.

## Compatibilidade obrigatória

- `/prospect-maps autopeças Pouso Alegre MG 5` e o agente `prospector-local` continuam chamando `node collector.mjs --nicho ... --cidade ... --limite ... --out-dir C:\Users\marco\exports`.
- stdout = tabela Markdown; stderr = progresso; JSON com `query`, `total_cards`, `descartados`, `timestamp`, `registros[].evidencias`.
- `validate.mjs` e `run-test.mjs` não devem ser alterados.
