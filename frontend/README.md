# RETAIL DNA — frontend

React 18 + TypeScript + Vite, Tailwind CSS, Radix primitives, Framer Motion,
Apache ECharts (`echarts-for-react`, tree-shaken core), TanStack Query, React Router.

## Commands (Windows / PowerShell)

```powershell
cd frontend
npm.cmd install
npm.cmd run dev        # http://127.0.0.1:5173  (proxies /api → http://127.0.0.1:8000)
npm.cmd run build      # type-check (tsc --noEmit) + production build into dist/
npm.cmd run preview    # serve dist/ on http://127.0.0.1:4173 (same /api proxy)
npm.cmd run typecheck
```

The backend (FastAPI) must run on `127.0.0.1:8000`. The UI never invents numbers:
everything comes from the API; without it, pages show error states with a retry button.

## Structure

```
src/
  App.tsx                 routes (each page is React.lazy → its own chunk), QueryClient
  main.tsx                entry; applies brand colors as CSS variables
  config/
    brand.ts              product name, tagline, colors, chart palette  ← branding lives here
    navigation.ts         sidebar items (10 destinations) and top-bar titles
    storage.ts            localStorage keys
  i18n/
    ru.ts                 primary dictionary (all UI strings)
    kk.ts, en.ts          stubs; missing keys fall back to ru
    index.tsx             I18nProvider, useT()/useI18n(), translate(), pluralRu()
  types/api.ts            TypeScript mirror of docs/API_CONTRACT.md
  services/api.ts         typed fetch wrapper (base /api, ApiError with RU detail), CSV download
  hooks/                  React Query hooks (queries.ts), URL-param state, debounce, count-up
  utils/                  format.ts (ru-RU numbers, ₸, млн/тыс, шт, кг, months), data helpers, cn
  components/
    ui/                   Button, Card, Badge, Input, Select, Tabs, Table, Skeleton, Tooltip, Sheet
    charts/               ECharts setup, theme/palette, option builders, Sparkline, ChartCard
    layout/               AppLayout (sidebar + top bar + page transitions), Sidebar, Topbar
    KpiCard, DataTable, Pagination, KindBadge, RiskBadge, StatusBadge, States (Empty/Error/Skeleton),
    SearchSelect, PageHeader, Footnote, AnimatedNumber
  features/               domain widgets: OutletCombobox, ProductMatrix, RecommendationList,
                          PlanTable, forecast widgets, model GenericView, RiskSplit …
  pages/                  one file per route
```

## Pages

| Route | Page |
|---|---|
| `/` | Обзор — KPI, тренд, группы, типы точек, риски, топ возможностей, качество модели |
| `/outlets` | Торговые точки — серверная пагинация, сортировка, фильтры (в URL) |
| `/outlets/:id`, `/dna` | Store DNA — профиль точки, радар ДНК, матрица 40 SKU, рекомендации |
| `/products`, `/products/:id` | Товары и карточка товара |
| `/forecast?outlet_id=&sku_id=` | Лаборатория прогноза (глубокие ссылки) |
| `/recommendations?rep_id=&tab=` | Центр рекомендаций ТП + экспорт CSV |
| `/simulator?outlet_id=&sku_ids=` | What-if симулятор, сравнение до 3 сценариев |
| `/risk?kind=` | Управление рисками |
| `/model` | Интеллект модели (рендерит неизвестные поля отчёта генерически) |
| `/supervisors`, `/supervisors/:id` | Супервайзеры |

## Conventions

- **Provenance**: every number is marked with `KindBadge` — `факт` (historical, navy),
  `прогноз` (forecast, emerald), `сценарий` (scenario, violet). Footnote
  «Отгрузки в точку ≠ продажи с полки» is shown where shipment history appears.
- **Risk**: `RiskBadge` — Низкий (emerald) / Средний (amber) / Высокий (rose).
- **i18n**: use `const t = useT(); t("overview.title", { n: 5 })`. Keys are type-checked
  against `ru.ts`. Add a language by creating a `DeepPartial<Messages>` dictionary and
  registering it in `i18n/index.tsx`.
- **Branding**: edit `src/config/brand.ts` only (name, tagline, colors, chart palette);
  Tailwind reads the colors through CSS variables.
- **Defensive data handling**: arrays are read through `arr()`; missing numbers render as `—`.
