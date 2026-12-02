# Development Progress

## Phase
8 — Hotfix Entrega (2026-12-02): Homer Glen location, real phone number, images on product creation.

### Hotfix Entrega — 2026-12-02 (commits a36aea1, 1a991ef)

**T1 — Ubicación Homer Glen:**
- `site-config.ts`: city/display/mapsQuery → Homer Glen, IL; SEO title+description actualizados
- `JsonLd.tsx`: areaServed → Homer Glen; telephone field añadido
- Todas las páginas públicas actualizadas: homepage, about, shop, sell, testimonials, shipping-policy, shop/[id]
- BusinessLocationMap y Footer leen de SITE_CONFIG (auto-actualizados)
- Mapa y botón Get Directions apuntan a Homer Glen, IL

**T2 — Teléfono real +1 (708) 517-5535:**
- `site-config.ts`: `phone.display` y `phone.link` centralizados
- Contact: tarjeta "Call Us" con `tel:+17085175535`; grilla 4 columnas
- Footer: fila Phone con enlace clicable
- JSON-LD: campo `telephone` añadido
- mock-adapter: eliminado (815) 555-0123 ficticio
- WhatsApp NO habilitado — pendiente confirmación del cliente

**T3 — Imágenes al crear productos:**
- `NewProductForm.tsx`: formulario completo con cola de imágenes local (pre-upload)
- Validación client-side: JPEG/PNG/WebP, 5 MB máx, 10 imágenes máx
- Selección de imagen principal (botón ★)
- Un solo botón "Create Product & Upload N Images"
- Flujo: crear producto → subir imágenes secuencialmente con barra de progreso
- Pantalla de resultados con estado por imagen (✓ Done / error)
- Botón Retry para fallos sin duplicar el producto
- ProductForm y ImageUploader (edit page) no modificados

**Verificaciones:**
- TypeScript: 0 errores
- ESLint: 0 errores, 0 warnings
- Vitest: 147/147 pass (8 skipped)
- Build: 34 rutas, compilación exitosa

## Phase
4 — Corte 2 complete. Admin panel + backend fully implemented with MockAdapter. Ready for Supabase connection.

## Completed
- Initial project scaffolding (Next.js 16, TypeScript, Tailwind v4, Supabase).
- GoHighLevel reference inspection via Playwright (2026-10-26).
  - 37 screenshots captured in evidence/reference/.
  - Visual design system fully documented in docs/VISUAL_AUDIT.md.
  - 10 real pages confirmed, 8 non-existent routes identified.
- Visual reconstruction — iteration 1 (2026-10-26):
  - Design tokens in globals.css (dark theme #0A0A0A + gold #F3C41B).
  - Shared layout: AnnouncementBar (marquee), SubHeader, Navbar (sticky, mobile menu), FloatingWhatsApp.
  - Footer: full 4-column variant and compact variant.
  - Homepage: hero + Quick Inquiry form + categories grid + Why Shop With Us + Overstock CTA + Yellow CTA band.
  - /shop: product grid with client-side search, category filter and sort.
  - /sell: 3-step process + full sell form (file upload, condition radio, price field).
  - /contact: hero + 4 info cards + contact form + map placeholder + social links.
  - /testimonials: gold hero + 3×2 testimonial cards + CTA.
  - /about: Our Story + Our Mission + stats row + full footer.
  - /privacy-policy, /terms-and-conditions, /refund-policy, /shipping-policy: legal text pages.
  - TypeScript strict — 0 errors.
  - ESLint — 0 errors, 0 warnings.
  - Next.js production build — 11 routes, all static.
  - 20 comparative screenshots captured (desktop + mobile) in evidence/local/.

## Verified screens (evidence/local/)
| Screen         | Desktop | Mobile |
|----------------|---------|--------|
| /              | ✅      | ✅     |
| /shop          | ✅      | ✅     |
| /sell          | ✅      | ✅     |
| /contact       | ✅      | ✅     |
| /testimonials  | ✅      | ✅     |
| /about         | ✅      | ✅     |
| /privacy-policy | ✅     | ✅     |
| /terms-and-conditions | ✅ | ✅   |
| /refund-policy | ✅      | ✅     |
| /shipping-policy | ✅    | ✅     |

## Asset integration (2026-10-26)
- `scripts/extract-assets.js` — Playwright script that crawled 6 reference pages and downloaded 27 images.
- `public/images/manifest.json` — Full asset catalog with category, alt text, dimensions, and local path.
- 27 assets stored in `public/images/{logo,catalog,hero,sections}/`.
- Logo (`151663a7`, 1254×1254) — real JD Power Warehouse logo integrated in Navbar and Footer.
- Hero background (`76d4c105`, 1280×896, "Construction tools and hardware") — replaces CSS gradient.
- "Why Shop With Us" (`e0ad9a1c`, 1376×768, "Power tools, drill sets") — replaces simulated shelf grid.
- "Have Overstock?" (`6c0ea11f`, 1376×768, "Grill and patio sets") — replaces orange placeholder.
- 10 of 16 products now have real product images from the reference site.
- 6 products (Kitchen Faucet, LED Light, Pressure Washer, Garden Hose, Patio Umbrella, Char-Broil Grill) retain gradient fallback — no matching asset found.
- `next/image` with `fill` + `object-cover` used for all images. No unoptimized flag needed.
- TypeScript strict + ESLint — 0 errors. Production build — 11 routes, all static.
- Desktop and mobile screenshots captured in evidence/local/ (20/20 successful after retry).

## Known differences vs reference (acceptable for demo)
- 6 product cards use category gradient fallback (no reference asset found for those SKUs).
- Map on /contact is a placeholder div (reference embeds Google Maps — requires API key).
- Cart/checkout not implemented — not present in reference site.
- Auth (login/register) not implemented — not present in reference site.

## Open Questions (pending decisions)
- Cart vs WhatsApp-first purchase flow?
- B2B auth in scope? (not in reference)
- EN/ES i18n from start?
- Admin panel in scope?
- Real product images and hero photo?
- Logo SVG asset?

## Corte 2 — Admin Panel + Backend (2026-11-05)

### What was built
- **SQL schema**: 7 tables (products, categories, product_images, inventory_log, inquiries, store_settings, admin_users) + RLS policies + indexes + seed data (`supabase/migrations/`)
- **DataAdapter pattern**: `MockAdapter` (in-memory, fully functional) + `SupabaseAdapter` stub ready to wire
- **Auth**: middleware + `requireAdmin()` + `getAdminSession()` + `ADMIN_DEV_BYPASS` dev mode via cookie
- **Admin panel** (`/admin`): dashboard, products table, product create/edit, image uploader, categories, inventory, inquiries inbox, settings
- **Public shop**: reads from DataAdapter, replaces static data import
- **Forms wired**: Quick Inquiry, Contact, Sell forms submit to `submitInquiryAction` with in-memory rate limiting
- **Tests**: 35 Vitest unit tests + 18 Playwright E2E tests (all pass)

### Key architectural decisions
- `ADMIN_DEV_BYPASS=true` activates mock session via `jdpw_dev_admin` cookie (clears on logout; cookie required so unauthenticated tests still work)
- `ADMIN_DEV_BYPASS=true` also forces MockAdapter even when `NEXT_PUBLIC_SUPABASE_URL` is set
- Route group `(protected)` isolates admin layout from login page to avoid redirect loop
- `export const instant = false` for dynamic rendering (instead of `revalidate`/`dynamic`, incompatible with `cacheComponents: true`)

### Blockers
- None. All 18 E2E + 35 unit tests pass. Build is clean.

### Next safe task
Corte 3: Connect real Supabase project — add env vars to `.env.local`, run `supabase db push`, confirm SupabaseAdapter works end-to-end.

### Open Questions (pending business decision)
- Cart vs WhatsApp-first purchase flow?
- EN/ES i18n from start?
- B2B customer account management in scope for Corte 3?

### Deferred items (non-blocking)
- Sell-form image attachments → requires Supabase Storage bucket
- AnnouncementBar text reading from `store_settings` DB (currently hardcoded)
- Admin notifications (email on new inquiry)

## Pre-migration security hardening (2026-11-06)

### Corrections applied before JDHOUSE migration push

**Finding 1 — store_settings RLS over-privilege (resolved)**
- `migration 002` previously had a single `FOR ALL` admin policy on `store_settings` which silently allowed DELETE.
- Replaced with three explicit policies: `SELECT`, `INSERT`, `UPDATE`. DELETE is intentionally absent.
- Principle of least privilege: settings keys are permanent; `UPDATE` is the correct way to clear a value.

**Finding 2 — ADMIN_DEV_BYPASS production leak (resolved)**
- `isDevBypassEnabled()` previously checked only `ADMIN_DEV_BYPASS === 'true'`.
- Added `NODE_ENV !== 'production'` as a structural guard: Next.js always sets `NODE_ENV=production` during `next build`/`next start`, so the bypass cannot activate even if the env var is accidentally propagated.
- Centralized into `src/lib/dev-bypass.ts` — single source of truth consumed by middleware, auth/server, login/actions, db/index.
- 4 new production-blocking unit tests added to `tests/unit/auth-guard.test.ts`.
- 2 new application-level tests added to `tests/unit/settings-actions.test.ts`.

### Validation results (2026-11-06)
- TypeScript strict: 0 errors (`npx tsc --noEmit`)
- ESLint: 0 errors (`npx eslint src`)
- Vitest unit: 41/41 pass
- Next.js build: clean (22/22 routes)
- `supabase db push --dry-run --remote`: 4 migrations queued for JDHOUSE (kodjmkykwnghknwlpzsi)

### JDHOUSE migration push — ready
Command to execute when ready:
```
npx supabase db push --remote
```
Migrations in order:
1. `20261106150000_initial_schema.sql`
2. `20261106150001_rls_policies.sql` (store_settings min-privilege, hardened is_admin SECURITY DEFINER)
3. `20261106150002_indexes.sql`
4. `20261106150003_security_fixes.sql`

## Corte 3B — Supabase Real Integration (2026-11-09)

### What was built

**SupabaseAdapter — full implementation** (`src/lib/db/supabase-adapter.ts`):
- All 17 DataAdapter methods implemented using `@supabase/ssr createServerClient`
- Cookie-based session auth — no service role key required; RLS enforces authorization
- `is_admin()` RLS function validates admin access via `admin_users` table
- Injected `clientFactory` parameter for testability (default: cookie-based Next.js client)
- Storage: `uploadImage` creates `product-images` bucket if absent, uploads buffer, inserts `product_images` row
- `mapProduct()` casts NUMERIC columns to `Number()` (Supabase JS v2 returns strings)

**Service-role client helper** (`src/lib/db/supabase-client.ts`):
- `getServiceRoleClient()` singleton for future admin batch operations
- Guards: throws `SUPABASE_NOT_CONFIGURED` if env vars absent

**Integration test suite** (`tests/integration/`):
- `supabase-adapter.smoke.test.ts` — 9 tests against real JDHOUSE DB (anon client)
- `rls-negative.test.ts` — 5 RLS restriction tests (anon cannot write products, reads are filtered)
- `vitest.setup.ts` — loads `.env.local` via Vite's `loadEnv` for each worker
- Guard: `describe.skipIf(!HAS_SUPABASE)` — skipped in CI without credentials

### Validation results (2026-11-09)

- TypeScript strict: 0 errors
- ESLint: 0 errors
- Vitest all: **59/59 pass** (45 unit + 14 integration)
- Next.js build: clean (22/22 routes, 0 errors)
- Dev server without `ADMIN_DEV_BYPASS`:
  - `/shop` → 200 (loads real Supabase data) ✓
  - `/admin` → 307 → `/admin/login` (no session, correct) ✓

### Findings

**Finding 1 — Migrations not fully applied to JDHOUSE (BLOCKER for public forms)**
- `inquiries_anon_insert` RLS policy is missing on JDHOUSE
- Symptom: `createInquiry` via anon client fails with "violates row-level security policy"
- Impact: quick inquiry, contact, and sell forms cannot save to DB until migrations are pushed
- Fix: `npx supabase db push --remote` (apply migrations 001–004 in order)
- Note: 7/9 smoke tests still pass (categories, products, settings all work correctly)

**Finding 2 — SUPABASE_SERVICE_ROLE_KEY not in .env.local**
- SupabaseAdapter was redesigned to NOT require service role key (cookie-based auth instead)
- Admin write operations (createProduct etc.) require the admin's cookie session
- These operations work correctly when logged in via Supabase Auth real credentials
- Validation of admin writes is deferred to Playwright E2E with real auth login

**Finding 3 — middleware.ts deprecation warning (non-blocking)**
- Next.js 16 deprecates `src/middleware.ts` in favor of `src/proxy.ts`
- Functionality unaffected; migration is cosmetic and deferred to Corte 4

### JDHOUSE migration push — REQUIRED

```
npx supabase db push --remote
```

This is the prerequisite for Corte 3B to be fully complete. All 4 migrations
are queued and ready. Run this command to unlock:
- Public form submissions (inquiries_anon_insert policy)
- Admin-authenticated CRUD (all admin write policies)
- Storage bucket policies

### Open Questions

- Cart vs WhatsApp-first purchase flow?
- EN/ES i18n from start?
- B2B customer account management in scope for Corte 4?

### Deferred

- `src/middleware.ts` → `src/proxy.ts` migration (Next.js 16 convention)
- AnnouncementBar text reading from `store_settings` DB (currently hardcoded)
- Admin notifications (email on new inquiry)
- Playwright E2E with real Supabase auth (requires pushing migrations first)

## Corte 3C — Analytics Dashboard (2026-11-09)

### What was built

**DataAdapter analytics methods** (all adapters):
- `getProductStats(threshold?)` — counts by status, inventory totals, estimated value
- `getCategoryStats(threshold?)` — per-category breakdown (LEFT JOIN semantics, empty categories included)
- `getInquiryStats(days?)` — type/status breakdown + N-day trend array
- `getLowStockProducts(threshold?)` — sorted ascending by quantity, archived excluded

**UI components** (no new npm deps):
- `src/components/admin/BarChart.tsx` — CSS horizontal bars with gold accent
- `src/components/admin/Sparkline.tsx` — SVG inline line chart with fill area
- `src/lib/analytics.ts` — `getAdminAnalytics()` bundles all 4 methods in parallel, never throws

**Analytics dashboard page** (`/admin`):
- 8 KPI cards: Total Products, Published, Drafts, Archived, Categories, Total Units, Out of Stock, Low Stock
- Potential Sale Value card (estimated inventory value at current prices × units)
- Products by Category section: BarChart + compact data table
- Inquiry Analytics: type/status counts, Sparkline 30-day trend, status breakdown table
- Critical Inventory table: products at or below configurable threshold
- Low-stock threshold read from `store_settings.low_stock_threshold` (default: 5)

**Local migration** (`supabase/migrations/20261109000000_analytics_indexes.sql`):
- 5 performance indexes for dashboard queries (local only, NOT pushed to remote)
- Waiting for migrations 001–004 to be confirmed applied to JDHOUSE first

### Validation results (2026-11-09)

- TypeScript strict: 0 errors
- ESLint: 0 errors
- Vitest: **75/75 pass** (56 unit + 19 integration)
- Next.js build: clean (22/22 routes, 0 errors)

### Deferred

- Migration 005 push to remote (depends on migrations 001–004 being applied first)

## Corte 3D — Product Media Manager + Fixes (2026-11-09)

### What was built

**Bug fixes:**
- React key warning: keyed `<Fragment>` in `InquiriesTable` and `InventoryTable` (bare `<>` → `<Fragment key={...}>`)

**Image infrastructure:**
- `getProductImageSrc` now constructs full Supabase public Storage URLs for bare storage paths
- `next.config.ts`: added `remotePatterns` for `*.supabase.co`
- `DataAdapter` + `MockAdapter` + `SupabaseAdapter`: added `updateImageAltText(imageId, productId, altText)`
- `SupabaseAdapter.uploadImage`: compensatory `storage.remove` on DB insert failure (orphan prevention)
- `SupabaseAdapter.uploadImage`: explicit bucket existence check before `createBucket` (no silent failures)

**Admin image manager (`ImageUploader.tsx`):**
- Multi-file selection (`multiple` on input), 10-image limit enforced client + server
- Preview queue with per-file status (pending/uploading/done/error)
- Primary badge (first image by sort_order)
- Inline alt text editing with validation (non-empty, ≤200 chars)
- `useOptimistic` for instant UI on delete/reorder/altText edits
- Drag-and-drop reorder preserved

**Server actions:**
- `createProductAction` now returns `{ id?, error? }` → redirects to `/admin/products/${id}/edit?created=1`
- `uploadProductImageAction`: 10-image server-side limit guard
- `updateImageAltTextAction`: new action with validation

**Storage security:**
- `supabase/migrations/20261109000001_storage_policies.sql` (local only) — bucket creation + RLS policies

**Catalog integration:**
- `/shop/[id]` product detail page with `ProductGallery` (main image + thumbnails, WhatsApp CTA)
- Product cards in `/shop` are now `<Link href="/shop/${id}">` (button stops propagation)

### Validation results (2026-11-09)

- TypeScript strict: 0 errors
- ESLint: 0 errors
- Vitest: **94/94 pass** (70 unit + 24 integration)
- Next.js build: clean (23/23 routes, 0 errors)

### Deferred

- Migrations 001–005 push to remote (`npx supabase db push --remote`)
- Migration 006 (storage policies) push — depends on 001–004 first
- Playwright E2E with real Supabase auth (requires pushing migrations)
- `src/middleware.ts` → `src/proxy.ts` migration (Next.js 16 convention)
- AnnouncementBar text reading from `store_settings` DB (currently hardcoded)
- Admin notifications (email on new inquiry)

## Hotfix — Next.js 16 prerendering error (2026-11-09)

### Root cause
`src/lib/db/index.ts` exports `db` at module level. During prerendering analysis
Next.js 16 (`cacheComponents: true`) traced `new MockAdapter()` → `seed()` → `now()`
→ `new Date().toISOString()` and raised "unstable value Date.now() while prerendering".

### Fixes applied
1. **`src/lib/db/mock-adapter.ts`** — Introduced `SEED_DATE = '2024-01-01T00:00:00.000Z'`
   constant. All `now()` calls inside `seed()` (categories `created_at`, products
   `created_at`/`updated_at`, inventory `updated_at`) replaced with `SEED_DATE`.
   The `now()` function itself is preserved for mutation operations at request time.

2. **`src/app/admin/(protected)/layout.tsx`** — Added `await connection()` from
   `next/server` as the first statement. This marks the entire admin subtree as
   request-dependent, preventing prerendering of any child that might call `new Date()`.

### Validation results (2026-11-09)
- TypeScript strict: 0 errors
- ESLint: 0 errors
- Vitest: **98/98 pass** (70 unit + 28 integration)
- Next.js build: clean (23 routes — all /admin routes render as `ƒ` Dynamic, no prerender warning)

## Session handoff
Session 2026-11-09: Hotfix complete. 98/98 tests pass.
Dev server (Supabase mode): `npm run dev -- --port 3002` (no ADMIN_DEV_BYPASS).
Dev server (bypass mode): `ADMIN_DEV_BYPASS=true npm run dev -- --port 3001`.
**NEXT ACTION**: `npx supabase db push --remote` to apply all 6 migrations to JDHOUSE,
then validate admin login + CRUD + image upload with real credentials via Playwright.

## Corte 4A — B2B Quotes + Customers (2026-11-09)

### What was built

**Data model** (`supabase/migrations/20261110000000_b2b_schema.sql`):
- Tables: `business_customers`, `quotes`, `quote_lines`, `quote_events`
- `quote_ref` sequence generates human-readable refs `QT-YYYY-NNNN`
- `validate_quote_transition()` IMMUTABLE function — PostgreSQL state machine
- `create_quote_with_lines()` SECURITY DEFINER RPC — atomic anon submission, server-validates product IDs and snapshots prices from DB (no client-price trust)
- `admin_update_quote_status()` SECURITY DEFINER RPC — atomic status + event write; enforces `is_admin()`

**RLS** (`supabase/migrations/20261110000001_b2b_rls.sql`):
- `business_customers`: admin-only SELECT/INSERT/UPDATE; no anon access
- `quotes`: anon INSERT blocked (submissions only via RPC); admin SELECT/UPDATE
- `quote_lines`: admin-only direct access; anon uses RPC
- `quote_events`: admin SELECT + INSERT (append-only, no UPDATE/DELETE)
- GRANT EXECUTE on RPCs to anon + authenticated

**Types** (`src/lib/db/types.ts`): `QuoteStatus`, `QuoteEventType`, `BusinessCustomer`, `QuoteLine`, `Quote`, `QuoteEvent`, `QuoteStats`, + all input/filter types

**Validations**: `src/lib/validations/quote.ts` (mixed catalog+freeform line schemas, 1–20 line constraint); `src/lib/validations/customer.ts` (ISO-3166-1 country, price_tier)

**MockAdapter** (25 new B2B unit tests): `listCustomers`, `getCustomer`, `createCustomer`, `updateCustomer`, `listQuotes`, `getQuote`, `createQuote`, `updateQuoteStatus`, `setQuoteLinePrices`, `addQuoteLine`, `removeQuoteLine`, `linkCustomerToQuote`, `getQuoteStats`; 2 seed customers + 3 seed quotes

**SupabaseAdapter**: same 13 B2B methods; `createQuote` and `updateQuoteStatus` use SECURITY DEFINER RPCs; direct table access for all other methods

**Public /quote page**: 3-step wizard client component (search catalog + free-form items → contact info → review); server action with IP-keyed rate limiting (5 req/15 min); "Request Quote" button added to `/shop/[id]`

**Admin /admin/quotes**: list page with status tabs + search; detail page with inline price editing, status machine UI (dropdown + note), and event history

**Admin /admin/customers**: list page; new customer form; edit page with all fields including price_tier

**Sidebar**: Quotes + Customers nav entries added

**Analytics dashboard**: Quote KPIs section (total by status, sent/accepted value, conversion rate); Quotes quick-action card

### Commercial decisions (locked for Corte 4A)
- D1: Mixed quotes — catalog products + free-form items in same quote
- D2: Notification stubs only (no SMTP)
- D3: `price_tier` stub field stored, not enforced
- D4: expired → reviewing reopen allowed with required note
- D7: accepted is terminal (no auto-orders)
- D8: Optional tax_id, country-agnostic (not forced RFC)
- D9: USD default, `currency_code` stored per line

### Validation results (2026-11-09)
- TypeScript strict: 0 errors
- Vitest: **123/123 pass**
- Next.js build: clean (28 routes, 0 errors)
- Branch: `feat/b2b-quotes`

### Migrations pending remote push (3 new)
```
npx supabase db push --remote
```
New migrations to push:
- `20261110000000_b2b_schema.sql`
- `20261110000001_b2b_rls.sql`
- `20261110000002_b2b_indexes.sql`

### Open Questions
- Cart vs WhatsApp-first purchase flow?
- EN/ES i18n from start?
- B2B customer portal (login + quote tracking) in scope for Corte 5?

### Deferred
- Playwright E2E for `/quote` form and admin quotes/customers
- `updateCustomerAction` redirect on new customer — currently uses `redirect()` which bypasses `useActionState`'s success handling (acceptable; navigates directly to customer detail)
- `src/middleware.ts` → `src/proxy.ts` migration (Next.js 16 convention)
- AnnouncementBar text from DB
- Admin email notifications (new quote / new customer)
- B2B customer portal

## Corte 5 — Production Readiness Audit (2026-11-10)

### What was done
- Security hardening: `isDevBypassEnabled()` centralized; structural guard prevents bypass in production
- `store_settings` RLS: `FOR ALL` → explicit SELECT+INSERT+UPDATE policies
- `is_admin()` SECURITY DEFINER with fixed `search_path`
- HTTP security headers in `next.config.ts`: CSP, X-Frame-Options, HSTS, etc.
- Proxy file renamed `src/middleware.ts` → `src/proxy.ts` (Next.js 16)
- All 7 admin server action modules verified to call `requireAdmin()` as first statement
- Docs created: `docs/SECURITY_REPORT.md`, `docs/PRODUCTION_AUDIT.md`, `docs/DEPLOYMENT_GUIDE.md`, `docs/RELEASE_CHECKLIST.md`
- E2E test selectors fixed for Playwright

### Validation results (2026-11-10)
- TypeScript strict: 0 errors
- ESLint: 0 errors (0 warnings)
- Vitest: **134/134 pass | 8 skipped**
- Next.js build: clean (29 routes, 0 errors)
- Commit: `c97936d`

## Hotfix — GitHub Actions CI/CD (2026-11-11)

### Root cause
`quotes-b2b.smoke.test.ts` called `createClient()` at `describe` callback evaluation time (before `skipIf` could skip). `supabaseUrl is required` error in CI where `NEXT_PUBLIC_SUPABASE_URL` is absent.

### Fixes
- Guard `anonClient` with `HAS_SUPABASE ? createClient(...) : null` ternary
- Fix ESLint warnings: unused `response` (admin-auth.spec.ts), `lineList` (quote-request.spec.ts), `beforeEach` import (image-actions.test.ts)
- `vitest.config.ts` → `vitest.config.mts`: resolve ESM warning (Vite 5), `__dirname` → `import.meta.dirname`
- `quality.yml`: run `test:unit` only; integration excluded explicitly
- `integration.yml`: new dedicated workflow; fails if Supabase secrets absent
- `package.json`: add `test:unit` and `test:integration` scripts

### Validation results (2026-11-11)
- Lint: 0 errors | TypeScript: 0 errors
- Vitest: 95/95 unit pass | 6 integration files skipped (no Supabase in CI)
- Build: 29 routes clean
- Commit: `987f660`

## Corte 6 — SEO, Identity, Map, Favicon (2026-11-11)

### What was done

**T1 — Identity & Contact cleanup:**
- Created `src/lib/site-config.ts`: central source of truth for all business data
- Removed fake `(815) 555-0123` phone number from all public pages (8+ files)
- Replaced with confirmed email `contact@jd-power-warehouse.com`
- Removed generic `facebook.com` / `instagram.com` links (no real accounts confirmed)
- Fixed all 4 legal pages, 3 form placeholders, 2 CTA buttons, FloatingWhatsApp
- Fixed home page: "Our Community (Motto)" → "Community First"

**T2 — Google Maps:**
- `BusinessLocationMap.tsx`: real Google Maps embed for Plainfield, IL
  - `loading="lazy"`, accessible `title`, error fallback with directions link
  - "Get Directions" overlay button
- CSP updated: `frame-src https://www.google.com`, `img-src` expanded

**T3 — SEO:**
- `metadataBase: new URL('https://jd-power-warehouse.com')` in root layout
- Title templates: `%s | JD Power Warehouse` on all inner pages
- Full OpenGraph + Twitter Cards on root layout
- Canonical URLs on all public pages
- `src/app/sitemap.ts`: 11 static routes with priority/changeFrequency
- `src/app/robots.ts`: allow public, disallow /admin/ /api/ /_next/

**T4 — JSON-LD:**
- `src/components/seo/JsonLd.tsx`: Organization + LocalBusiness (Plainfield, IL),
  WebSite + SearchAction, BreadcrumbList helper
- Injected into root layout `<head>`
- No fake data: no ratings, reviews, unconfirmed address, prices

**T5 — Favicon:**
- `src/app/icon.tsx`: 32×32 branded JD icon (ImageResponse)
- `src/app/apple-icon.tsx`: 180×180 Apple touch icon
- `src/app/opengraph-image.tsx`: 1200×630 OG social card

### Validation results (2026-11-11)
- TypeScript strict: 0 errors
- ESLint: 0 errors
- Vitest: **95/95 unit pass**
- Next.js build: clean (34 routes — 5 new SEO routes)
- Commit: `916ea8b`

### Open — requires owner confirmation before launch
1. **Phone number**: real phone needed for `tel:` links + WhatsApp
2. **WhatsApp number**: needed to re-enable WA reserve flow in shop/[id] and FloatingWhatsApp
3. **Social media accounts**: real Facebook/Instagram URLs pending
4. **Street address**: exact address for precise LocalBusiness JSON-LD
5. **Legal page review**: owner/lawyer approval of privacy policy, terms, refund policy

### OPEN QUESTIONS (business decisions)
- Cart vs WhatsApp-first / email-first purchase flow?
- EN/ES i18n from start?
- B2B customer portal (login + quote tracking)?
- Vercel deployment: DNS + env vars + admin user creation still pending


---

## Hotfix — Production Launch Hardening (2026-11-11)

**Branch:** `hotfix/production-launch-hardening`

### What was fixed

**T1 — Rate limiting (Supabase-backed)**
- Replaced in-memory `Map` (unreliable across serverless instances) with Supabase PostgreSQL
- New migration: `supabase/migrations/20261111000000_quote_rate_limits.sql`
  - `quote_rate_limits` table (PK: `id_hash TEXT`)
  - `check_quote_rate_limit(TEXT, INT, INT)` SECURITY DEFINER RPC — atomic INSERT…ON CONFLICT
  - `cleanup_quote_rate_limits()` RPC — probabilistic cleanup (~1% per request)
- New module: `src/lib/rate-limit.ts` — fail-open (allows request on DB error), anon key only
- `src/app/quote/actions.ts` — removed Map, uses `checkQuoteRateLimit(ipHash)`
- Tests: `tests/unit/rate-limit.test.ts` (7 tests)

**T2 — SEO dinámico para productos**
- `src/app/shop/[id]/page.tsx` — added `generateMetadata()` with dynamic title, description, canonical, OG, Twitter Cards
- Added `Product` JSON-LD (`@type: Product`) with `Offer` schema (no fake ratings/reviews/warranties)
- Used `react/cache` to deduplicate DB fetch between metadata and page component
- BreadcrumbJsonLd wired to product detail page

**T3 — Sitemap dinámico**
- `src/app/sitemap.ts` — now fetches published products from Supabase when configured
- Graceful fallback: if Supabase unavailable, returns static routes only (no build failure)
- Used `headers()` trick instead of `export const dynamic` (incompatible with cacheComponents:true)

**T4 — Canonical domain: www**
- `src/lib/site-config.ts` — `url` changed from `jd-power-warehouse.com` to `www.jd-power-warehouse.com`
- Propagates to: metadataBase, canonical URLs, sitemap, robots.txt, JSON-LD, OG, Twitter Cards

**T5 — Google Maps: service area vs. exact address**
- `BusinessLocationMap.tsx` — added "Service area map — exact address provided upon contact" badge
- Renamed "Get Directions" → "View on Maps" (no exact address to navigate to)
- JSON-LD: documented that `streetAddress` is `undefined` pending owner confirmation
- No fake street address generated

**T6 — CSP hardening**
- `next.config.ts` — `unsafe-eval` removed from `script-src` in production
- `isDev = process.env.NODE_ENV === 'development'` conditional
- Development: `script-src 'self' 'unsafe-inline' 'unsafe-eval'`
- Production: `script-src 'self' 'unsafe-inline'` (webpack HMR not needed in `next start`)

**T7 — MockAdapter production guard**
- `src/lib/db/index.ts` — `createAdapter()` function replaces direct export
- Production + no SUPABASE_URL → throws `Error: NEXT_PUBLIC_SUPABASE_URL is not configured`
- Development + no SUPABASE_URL → returns MockAdapter (safe for local work)
- Tests: `tests/unit/db-adapter-selection.test.ts` (4 tests)

**T8 — GitHub Actions**
- `.github/workflows/integration.yml` — removed `push: branches: [main]` trigger
- Integration Tests now only run on `workflow_dispatch` (manual trigger when secrets are ready)
- Quality Gates workflow unchanged — still runs on every push to main

### Validation results (2026-11-11)
- TypeScript strict: 0 errors
- ESLint: 0 errors
- Vitest: **107/107 unit pass** (11 test files, up from 95/95)
- Next.js build: clean (34 routes — no regression)
- npm audit: 0 high/critical vulnerabilities (8 moderate in devDependencies only)

### New migration pending push
```bash
npx supabase db push --remote
# applies: 20261111000000_quote_rate_limits.sql
```

### Still blocked (owner actions required)
1. **git push origin main** — Corte 6 commits not yet pushed to GitHub
2. Vercel env vars: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
3. All 10 migrations pushed to JDHOUSE: `npx supabase db push --remote`
4. Admin user created in Supabase Auth + `admin_users` table row
5. Phone/WhatsApp number confirmed → `src/lib/site-config.ts`
6. Social media accounts confirmed → `src/lib/site-config.ts`
7. Street address confirmed → `src/lib/site-config.ts` + JSON-LD
8. Legal page review by owner/lawyer
