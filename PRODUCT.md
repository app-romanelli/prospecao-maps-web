# Prospecção Maps — Product Context

## What This Is

A sci-fi themed web scraper dashboard for prospecting businesses from Google Maps. Users define a niche and city, the app crawls Google Maps for businesses in that category, and collects structured data: company name, ratings, reviews, contact info, and social presence signals.

## Core UX Flow

1. **Input** (top-left): Form with Nicho, Cidade, Limite
2. **Status & Progress** (below form): Real-time job status, progress bar, telemetry
3. **Results Table** (left side, grows when data lands): Live table of scraped records with CSV export
4. **3D Viewport** (right side): Two modes—SpatialPipeline (geometric visualization) and NeuralGraph (node network)—both showing KPI stats above

## Mode

**Operate** — the user completes a task (define search criteria, run scraper, review results, export CSV). The sci-fi aesthetic is a secondary layer; scanability and task completion rank first.

## Aesthetic & Tone

- **Visual world:** Sci-fi console / neural telemetry. Dark background (#05070A), neon accents (cyan #00F0FF, lime #00FF88, orange #FF6B00, purple #C084FC). Monospace typography. Wireframe 3D rendering.
- **Language:** Technical, uppercase labels, minimal. Suggests real-time network activity and advanced data processing.
- **Interaction:** Responsive, smooth transitions. 3D viewports use WebGL (Three.js / React Three Fiber).

## Data Model

Each record (Registro) captures:
- Company essentials: nome_empresa, categoria, endereco, bairro
- Ratings: nota_google (0–5), numero_avaliacoes, respondeu_avaliacoes
- Contact: telefone, whatsapp, instagram, site
- Sentiment: pontos_fortes, pontos_fracos
- Status: nivel_presenca (measure of web presence)
- Source: pagina_url, evidencias (nested object with page, contacts, reviews)

## User Flow

1. Fill form → Submit → Job queued
2. SSE stream pushes progress: { status, cards, vistos, aprovados, mensagem }
3. Results accumulate live in table
4. When done: view full table, download CSV, optionally re-run with different params

## Success Criteria

- **Fast form submission** — instant visual feedback (button disabled, status updates)
- **Real-time progress** — SSE events land within <1s, UI reflects state
- **Readable results** — table is scannable, sortable ideally, export works
- **3D viewport** — renders without blocking main thread, animate smoothly
- **Responsive** — layout adapts from mobile to desktop (currently desktop-focused)

## Gaps to Address

- **No sorting on table** — clicking column headers should sort
- **No detail modal** — clicking a row should expand full record
- **3D viewport underutilized** — KPIs feed the visualization but visuals don't integrate data (nodes, trails, spheres are static demo objects, not data-driven)
- **Mobile responsiveness** — layout stacks well but buttons/form may need mobile tweaks
- **Error recovery** — if SSE drops, user must restart; no reconnect logic
- **Empty state** — no guidance before first search
