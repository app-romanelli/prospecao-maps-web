# Contrato da API local — v1

Base: `http://127.0.0.1:3789`. Same-origin; nenhum header CORS curinga.

## `GET /`
Serve `public/index.html`. `GET /app.js`, `GET /styles.css` servem os arquivos estáticos da mesma pasta. Qualquer outro path estático → 404.

## `GET /api/health`
Resposta 200:
```json
{ "ok": true, "porta": 3789, "ocupado": false, "jobAtual": null }
```

## `POST /api/jobs`
Request (JSON, máx. 8 KiB):
```json
{ "nicho": "autopeças", "cidade": "Pouso Alegre MG", "limite": 5 }
```
Validação no servidor: `nicho` e `cidade` strings não vazias, 1–80 caracteres, sem CR/LF/NUL; `limite` inteiro 1–50.

Respostas:
- `202` → `{ "jobId": "<uuid v4>", "status": "na_fila" }`
- `409` → `{ "erro": "ocupado", "jobId": "<id do job em execução>", "mensagem": "Aguarde a coleta atual terminar." }`
- `400` → `{ "erro": "validacao", "detalhes": { "campo": "motivo" } }`
- `413` → `{ "erro": "payload_muito_grande" }`
- `415` → `{ "erro": "content_type", "mensagem": "Use application/json." }`

Regra: só um job por vez. Novo job enquanto outro roda → 409, sem matar o atual.

## `GET /api/jobs/:jobId`
- `200` → snapshot:
```json
{
  "jobId": "...",
  "status": "na_fila|rodando|concluido|erro|cancelado",
  "nicho": "...",
  "cidade": "...",
  "limite": 5,
  "iniciadoEm": "ISO",
  "finalizadoEm": "ISO|null",
  "progresso": {
    "cards": 8, "vistos": 5, "aprovados": 5, "descartados": 0,
    "ultimaMensagem": "[card 5] aprovado: ..."
  },
  "resultado": {
    "query": "autopeças Pouso Alegre MG",
    "total_cards": 8,
    "descartados": 0,
    "timestamp": "ISO",
    "registros": [ /* 16 campos + evidencias: { pagina_maps, contatos, avaliacoes } */ ]
  } | null,
  "erro": null | "mensagem"
}
```
- `404` → `{ "erro": "job_nao_encontrado" }`

## `GET /api/jobs/:jobId/events` (SSE)
`Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache`, `Connection: keep-alive`.

Eventos nomeados, cada um com `id` sequencial por job:
- `start` → `{ "jobId": "...", "nicho": "...", "cidade": "...", "limite": 5 }`
- `progress` → `{ "jobId": "...", "cards": 8, "vistos": 3, "aprovados": 3, "descartados": 0, "mensagem": "...", "tipo": "feed|card|resumo" }`
- `done` → `{ "jobId": "...", "total": 5, "resultado": <payload> }`
- `error` → `{ "jobId": "...", "mensagem": "..." }`

Comentário `: keep-alive` a cada 15 s. Na reconexão o navegador envia `Last-Event-ID`; o servidor responde com `retry: 2000` e um evento `snapshot` contendo o estado atual (evita duplicar linhas e não repete `start`/`done`). Fechar stream ao terminal `done`/`error`.

Limite de 10 conexões SSE simultâneas por job. A 11ª recebe `429` → `{ "erro": "muitas_conexoes", "mensagem": "..." }` e é fechada. Conexões encerradas liberam vaga.

## `GET /api/jobs/:jobId/export.csv`
CSV do resultado com BOM UTF-8 (`efbbbf`), CRLF, `;`, 16 colunas, aspas duplicadas — mesmo contrato do CLI. `Content-Disposition: attachment; filename="prospeccao_<slug>.csv"`. `409` se o job não estiver `concluido`.

## `GET /api/jobs/:jobId/export.json`
JSON completo do job (o mesmo de `resultado`). `409` se não concluído.

## Erros padrão
Erros não-2xx usam `{ "erro": "<codigo>", "mensagem": "<texto legível>" }`. Exceção: `400` de validação usa `{ "erro": "validacao", "detalhes": { "campo": "motivo" } }`, sem `mensagem`. Nenhum stack trace é exposto ao cliente; stack vai apenas para o console do servidor.

## Segurança
- Bind exclusivo em `127.0.0.1:3789`.
- Validar header `Host` contra `127.0.0.1:3789` e `Origin` contra `http://127.0.0.1:3789` quando presente.
- Sem `Access-Control-Allow-Origin: *`.
- `jobId` é UUID v4 opaco; arquivos em disco usam esse id, nunca nome vindo do cliente.
- `spawn` com array de argumentos, `shell: false`, `timeout` e `maxBuffer` explícitos.
- Bytes de `stdout`/`stderr` são contados independentemente do `maxBuffer`; ao passar de 4 MiB o filho é encerrado, o evento é registrado no console e o job recebe `error`.
- Limites: body 8 KiB, no máximo 1 job ativo, 20 jobs em histórico, 10 clientes SSE por job; timeout por job 300 s.
