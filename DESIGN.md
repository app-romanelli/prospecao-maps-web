# Prospecção Maps — Design System

## Color Palette

| Token | Value | Usage |
|-------|-------|-------|
| `bg-dark` | #05070A | Page background, deep blacks |
| `bg-card` | #0B0F17 | Card backgrounds, sections |
| `border-line` | #FFFFFF/08 | Subtle borders |
| `text-primary` | #FFFFFF | Main text |
| `text-muted` | #FFFFFF/50 | Labels, hints |
| `text-accent-cyan` | #00F0FF | Primary accent (Vistos, SPATIAL_PIPELINE) |
| `text-accent-lime` | #00FF88 | Secondary accent (Cards, results highlight) |
| `text-accent-orange` | #FF6B00 | Tertiary (Aprovados, warnings) |
| `text-accent-purple` | #C084FC | Quaternary (Neural decorative) |

## Typography

- **Font stack:** Monospace (JetBrains Mono via @fontsource/jetbrains-mono)
- **Weight:** 400 (regular), 500 (semi-bold), 700 (bold)
- **Sizes:**
  - `text-xs` (10–12px): Labels, telemetry
  - `text-sm` (14px): Section headers
  - `text-base` (16px): Body text (inputs, table cells)
  - `text-2xl` (24px): KPI values

## Spacing & Layout

- **Grid:** 4px baseline; components use multiples (8px, 12px, 16px, 24px, 32px)
- **Card padding:** `p-4` (16px)
- **Gap between sections:** `gap-4` (16px)
- **Border radius:** `rounded` (4px)

## Component Tokens

### Header (Topo)
- **Layout:** Flex row on desktop, column on mobile (`lg:flex-row`)
- **Background:** `bg-[#05070A]` with `border-b border-[#FFFFFF]/08`
- **Padding:** `p-4`
- **Title:** Cyan text, `text-sm font-mono uppercase tracking-widest`
- **Status pill:** Cyan background `bg-[#00F0FF]/20`, animated pulse, houses live-status indicator

### KPI Counters
- **Layout:** Horizontal flex, 3 columns (Vistos, Cards, Aprovados)
- **Each counter:**
  - Label: `text-xs opacity-60`
  - Value: `text-2xl font-bold`
  - Color tied to accent (cyan, lime, orange)

### Form Section
- **Background:** Card style (`bg-[#0B0F17] border border-[#FFFFFF]/08`)
- **Grid:** 3 columns on desktop, 1 on mobile (`md:grid-cols-3`)
- **Input fields:** Dark background `bg-[#05070A]`, cyan focus border `focus:border-[#00F0FF]`
- **Button (submit):** 
  - Active: `bg-[#00F0FF] text-[#000000]` with shadow glow
  - Disabled: Muted gray, cursor-not-allowed
  - Hover: Slight darken to `#00CCCC`

### Status Display
- **Progress bar:** Dark background container, cyan fill that animates 0–100%
- **Text:** Status badge (idle/na_fila/rodando/concluido/erro), corresponding color

### Results Table
- **Container:** Scrollable overflow, card style
- **Header row:** `border-b border-[#FFFFFF]/10`, text-muted labels
- **Body rows:** Hover background `hover:bg-[#FFFFFF]/05`
- **Cells:** 10px monospace, colors vary by column (name=white, metadata=muted, links=cyan/lime)
- **Links:** WhatsApp and social links are clickable in cyan

### 3D Viewport
- **Background:** Dark card, centered spinner during Suspense
- **Canvas:** Full height, inherits container dimensions
- **Lighting:** Ambient 0.3–0.4 intensity, two point lights (cyan & lime)
- **Grid:** 50×50 cells, cyan lines

## Motion & Animation

- **Transitions:** `transition-colors`, `transition-all` for smooth state changes
- **Duration:** 200–500ms (default is 300ms in Tailwind)
- **Spinners:** `.animate-spin`, `.animate-pulse` for loading and live-status pill
- **3D:** Rotations and lerp camera movements driven by `useFrame` delta

## Responsiveness

- **Desktop (lg):** 
  - Header: 2 columns (title + KPIs on left, mode selector on right)
  - Main layout: Flex row, left panel 2/3 width, 3D viewport 1/3 width
- **Mobile:** 
  - Header stacks vertical
  - Layout: Single column (form, status, table, then 3D viewport below)
  - Form grid: 1 column instead of 3

## Accessibility Notes

- Color contrast is high (white on dark, neon on dark)
- Interactive elements have focus states (cyan outline)
- Labels are properly associated with inputs
- Icon + text in status pill (not icon-alone)

## Current Pain Points

1. **No data-driven 3D** — The viewport shows static demo objects; KPIs don't feed visualization
2. **Table not interactive** — No sort, no detail view
3. **No empty state** — Form appears without guidance
4. **Chunk size warning** — react-three-fiber bundle is ~885 kB (needs code-splitting)
5. **Connection loss** — SSE drop has no reconnect UI
