# Upgrade Plan — Prospecção Maps

## Escopo Executivo

Transformar o dashboard de um protótipo SCI-FI funcional em uma aplicação **completa e production-ready** com:
1. **UX aprimorada:** Sort de tabelas, detail modal, empty state, error recovery
2. **3D data-driven:** Visualização alimentada por KPIs reais
3. **Performance:** Code-splitting, lazy loading, eliminação de bundle bloat
4. **Robustez:** Reconnect automático, tratamento de erros, loading states
5. **Polish:** Animações propositivas, feedback tátil, responsive mobile-first

---

## Fase 1: Estrutura & Componentes (Hoje)

### 1.1 Refatorar componentes 3D (SpatialPipeline + NeuralGraph)

**Problema:**  
- Objetos 3D são estáticos (esferas, caixas, grades hardcoded)
- KPIs não influenciam a cena
- Sem interação do usuário

**Solução:**
- Mapear KPIs para **node positions, colors, scale** no NeuralGraph
- Usar **cards** (input) como nós ativos, **aprovados** como nós brilhantes
- Animar entrada de novos nós à medida que scraping progride
- **Remover grid fixo** em SpatialPipeline; substitui-lo por pipeline visual (setas, cápsulas animadas mostrando fluxo de dados)

**Output:**
- `components/hud/NeuralGraph.tsx` — versão data-driven com `useEffect` que atualiza nós baseado em `kpis`
- `components/hud/SpatialPipeline.tsx` — versão com animação de pipeline (estagios: input → processing → output)
- `components/hud/hooks/use3DVisualization.ts` — hook compartilhado para mapping KPI→visual

### 1.2 Adicionar interatividade à tabela

**Problema:**
- Tabela é renderizada plana
- Sem sort, sem detalhe, sem ações

**Solução:**
- Adicionar **header clicável** para sort (nome, nota, bairro, etc.)
- Adicionar **linha clicável** que abre modal com detalhes completos (endereço, pontos fortes/fracos, evidências)
- Adicionar **ações inline:** copiar WhatsApp, abrir no Google Maps, adicionar aos favoritos (localStorage)

**Output:**
- `components/ResultsTable.tsx` — refatorado com sort state e selection
- `components/RecordDetail.tsx` — modal novo com detalhes + ações
- `hooks/useTableSort.ts` — hook para sort state

### 1.3 Empty state + Error boundaries

**Problema:**
- Sem guia antes da primeira busca
- Sem tratamento visual de erros
- Sem feedback em caso de falha de conexão

**Solução:**
- Adicionar **empty state card** no lugar da tabela quando `registros.length === 0`
- Implementar **Error Boundary** em volta da Canvas (3D)
- Adicionar **toast notifications** para erros de SSE, reconnect attempts
- Implementar **reconnect automático** com backoff exponencial

**Output:**
- `components/EmptyState.tsx`
- `components/ErrorBoundary.tsx`
- `components/Toast.tsx` + `hooks/useToast.ts`
- `hooks/useSSEWithReconnect.ts` — versão robusta do `conectarSSE`

---

## Fase 2: Performance & Optimization

### 2.1 Code-splitting para React Three Fiber

**Problema:**
- react-three-fiber bundle = 885 kB (> 50% do total)
- Bloqueia interação com form enquanto 3D carrega

**Solução:**
- Já usa `lazy()` + `Suspense`; apenas **melhorar fallback**
- Adicionar **route-level code-splitting** se houver múltiplas telas
- Configurar `vite.config.ts` com `manualChunks` para separar Three.js do App

**Output:**
- `vite.config.ts` — config com manualChunks

### 2.2 Lazy load images & styles

**Problema:**
- Sem otimização de assets

**Solução:**
- CSS em linha para critical path (header, form)
- Defer non-critical CSS (3D, table styles)
- Lazy-load ícones (lucide-react já é tree-shakeable)

**Output:**
- Atualização de `index.html` + `main.tsx`

---

## Fase 3: Polish & UX

### 3.1 Animações propositivas

**Solução:**
- Entrada de cards na tabela: fade + slide-up (via Framer Motion)
- Transição entre modes (SPATIAL_PIPELINE ↔ NEURAL_GRAPH): cross-fade
- KPI numbers: animar mudança (incremento suave)
- Hover states em linhas da tabela

**Output:**
- Integração de Framer Motion (já está no package.json)
- Wrapper `AnimatedCell.tsx` para células da tabela

### 3.2 Feedback tátil & Micro-interactions

**Solução:**
- Loading spinner melhorado (skeleton tables while fetching)
- Status badge com ícones dinâmicos (checkmark, X, loading)
- Button ripple effect ao clicar
- Hover tooltips em colunas de dados

**Output:**
- `components/LoadingSkeleton.tsx`
- Tailwind utilities para ripple

### 3.3 Mobile-first responsive

**Problema:**
- Layout atual é desktop-first
- Mobile não testado

**Solução:**
- Reordenar layout em mobile: stacked single column
- Form inputs: aumentar tamanho para touch (min 44px)
- Table: escondida em mobile, trocar por card list
- 3D viewport: reduzir em mobile ou esconder, mostrar apenas em desktop

**Output:**
- Atualização de `App.tsx` com breakpoints `sm:`, `md:`, `lg:`
- Componente `ResultsCardList.tsx` para mobile

---

## Fase 4: Testing & Validation

### 4.1 Unit tests

- `useTableSort.ts`: sort asc/desc logic
- `useSSEWithReconnect.ts`: reconnect backoff
- Utilitários (CSV export, date formatting, etc.)

### 4.2 Integration tests

- Form submission → SSE stream → Table update
- 3D viewport rendering without crashes

### 4.3 E2E tests (manual + Playwright se houver time)

- Full user flow: input → scrape → export CSV
- Mode switching (SPATIAL_PIPELINE ↔ NEURAL_GRAPH)
- Mobile responsive check

---

## Priorização

### Today (1–2 horas)
- [ ] 1.1: Refatorar NeuralGraph para ser data-driven
- [ ] 1.2: Adicionar sort na tabela + detail modal básico
- [ ] 1.3: Empty state + error toast

### Tomorrow (2–3 horas)
- [ ] 1.3 (cont.): Reconnect automático em SSE
- [ ] 2.1: Vite config com manualChunks
- [ ] 3.1: Animar entrada de cards (Framer Motion)

### This week (1 hora)
- [ ] 3.3: Mobile responsiveness
- [ ] 4.1–4.2: Testes rápidos

---

## Checklist de Aceitação

**Funcional:**
- [ ] Form submits, SSE streams, table populates
- [ ] Table sorted by any column (default by note descending)
- [ ] Click row → detail modal opens (mostra todos os campos)
- [ ] Empty state aparece antes de primeira busca
- [ ] Error state aparece se scraper falha
- [ ] SSE drop → auto-reconnect dentro de 5s com backoff exponencial
- [ ] 3D viewport mostra nodes representando cards/aprovados
- [ ] Mode toggle funciona sem lag

**Performance:**
- [ ] Initial load < 2s (Lighthouse)
- [ ] Interatividade (CLS, LCP, FID) no green
- [ ] 3D rendering 60 FPS (Chrome DevTools)

**UX:**
- [ ] Mobile layout legível (testar em 375px, 768px, 1920px)
- [ ] Buttons + inputs têm feedback visual (hover, focus, active)
- [ ] Loading states claros (skeleton, spinners, badges)
- [ ] Cor + motion não carregam por mais de 300ms per change

**Polish:**
- [ ] Sem console warnings
- [ ] TypeScript strict mode (ou 90%+ coverage)
- [ ] CSV export preserva encoding UTF-8 + BOM
