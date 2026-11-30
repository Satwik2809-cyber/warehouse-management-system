# AegisWMS Frontend (`warehouse-ui`)

Enterprise Warehouse Management System UI built with React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui-style Radix primitives, TanStack Query, React Hook Form + Zod, and Recharts.

## Live Deployment URLs
- **Hosted UI (Vercel)**: https://warehouse-management-system-sepia-psi.vercel.app/
- **Browser Login URL**: https://warehouse-management-system-sepia-psi.vercel.app/login
- **Hosted API (Render)**: https://warehouse-management-system-3w2r.onrender.com/
- **API Health Endpoint**: https://warehouse-management-system-3w2r.onrender.com/api/health/
- **Database**: Neon Serverless PostgreSQL (SSL + pooled connection via `DATABASE_URL`)

## Deployment Architecture
```text
Browser
  │  HTTPS (Vercel SPA)
  ▼
https://warehouse-management-system-sepia-psi.vercel.app
  │  HTTPS REST + JWT Bearer + CORS (VITE_API_BASE_URL)
  ▼
https://warehouse-management-system-3w2r.onrender.com/api
  │  PostgreSQL SSL + conn_health_checks=True
  ▼
Neon Serverless PostgreSQL
```

## Features
- **JWT + HttpOnly Cookie Auth**: Username or email login, show/hide password, remember-session option, automatic silent token refresh, and role-aware route/navigation guards.
- **Operations Overview Dashboard**: Live KPIs (24 storage bays, occupied/available count, occupancy %, active pallets, today's loads/unloads, shuttle status), occupancy donut chart, row utilization bar chart, and recent stock movement feed.
- **Interactive 5×5 Warehouse Floor Plan (`A1`–`E5`)**: Color-coded status (`A1` transfer gate in Blue, available in Green, occupied in Orange, selected in Indigo, fault in Red), filter pills, legend, and live side inspector for loading and unloading pallets.
- **Inventory Registry**: Separate Active Stock and Historical Unloaded tabs, search, SKU/location filtering, sorting, pagination, and pallet detail modal with movement history.
- **Shuttle Operations Console**: Live `SH-01` status monitoring, immediate dispatch controls, and paginated shuttle operation history.
- **Historical Analytics (Admin & Auditor)**: 7/30/90-day reconstructed daily closing occupancy chart (derived from persisted `StockMovement` logs, explicitly labeled as operation-derived rather than sensor telemetry), daily throughput bars, and operator activity breakdown.
- **User Administration (Admin Only)**: Create Technician/Auditor/Admin users, search and filter by role, reset passwords, and activate/deactivate accounts while preserving historical movement records.
- **Activity History**: Filterable immutable stock movement log (operation type, operator, pallet ID, date range).
- **Responsive Design**: Verified with zero horizontal overflow at `375px`, `768px`, and `1440px`.

## Screenshots
- [Overview Dashboard](docs/screenshots/dashboard.png)
- [5×5 Warehouse Floor Plan](docs/screenshots/warehouse-map.png)
- [Historical Occupancy Analytics](docs/screenshots/analytics.png)

## Repository Links & Documentation
- **Design Document**: [DESIGN.md](./DESIGN.md)
- **AI Usage Disclosure**: [AI_USAGE.md](./AI_USAGE.md)
- **API Setup Instructions (Backend README)**: [../warehouse-api/README.md](../warehouse-api/README.md)
- **Public GitHub Repository**: [Satwik2809-cyber/warehouse-management-system](https://github.com/Satwik2809-cyber/warehouse-management-system)

## Supported Runtime Versions
- Node.js `v24.21.0` (compatible with Node 18+ / 20+ / 22+ LTS)
- npm `11.19.0`
- Backend Python `3.12.7` (Render) / `3.14.7` (local verified)

## Environment Variables
Copy `.env.example` to `.env` for local development:
```env
VITE_API_BASE_URL=http://127.0.0.1:8000/api
```
On Vercel production deployments, configure:
```env
VITE_API_BASE_URL=https://warehouse-management-system-3w2r.onrender.com/api
```

## Installation & Running Locally
1. Start and seed the backend API (`warehouse-api`):
   ```bash
   cd ../warehouse-api
   .\.venv\Scripts\python.exe manage.py migrate --noinput
   .\.venv\Scripts\python.exe manage.py seed_warehouse
   .\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
   ```
2. Install frontend dependencies and start the Vite dev server (`warehouse-ui`):
   ```bash
   npm install
   npm run dev
   ```
3. Build production bundle:
   ```bash
   npm run build
   ```

## Demo Usernames (Seeded Locally & Hosted)
Run `python manage.py seed_warehouse` in `warehouse-api`. Passwords are supplied via environment variables (`ADMIN_PASSWORD`, `DEMO_TECH_PASSWORD`, `DEMO_AUDITOR_PASSWORD`) and are **never published in documentation**:
- **Admin**: `admin` (`ADMIN`)
- **Technicians**: `tech_alex`, `tech_maya` (`TECHNICIAN`)
- **Auditor**: `auditor_sam` (`AUDITOR`)

## Verified Test Results

### Local Playwright End-to-End Suite
Executed on `2026-11-30` against live local Django (`127.0.0.1:8000`) and Vite (`127.0.0.1:5173`):
```text
Running 4 tests using 1 worker

  ok 1 [chromium] › tests\wms.spec.ts:25:3 › AegisWMS Full-Stack End-to-End Suite › Admin login works, can view analytics & create a new technician user (7.2s)
  ok 2 [chromium] › tests\wms.spec.ts:75:3 › AegisWMS Full-Stack End-to-End Suite › Technician can load and unload a pallet, sees validation errors, and cannot access User Management (6.9s)
  ok 3 [chromium] › tests\wms.spec.ts:132:3 › AegisWMS Full-Stack End-to-End Suite › Auditor can view warehouse & analytics but cannot load or unload pallets (1.2s)
  ok 4 [chromium] › tests\wms.spec.ts:157:3 › AegisWMS Full-Stack End-to-End Suite › Responsive layouts render without horizontal overflow at 375px, 768px, and 1440px (1.2s)

  4 passed (18.5s)
```

### Live Production Verification (Vercel + Render + Neon)
- All 8 SPA routes (`/`, `/warehouse`, `/inventory`, `/shuttle`, `/analytics`, `/users`, `/activity`, `/settings`) loaded directly over HTTPS with `0` console errors and `0` failed (`>=400`) network responses.
- Live responsive check at `375px`, `768px`, and `1440px` confirmed zero horizontal overflow.
- Live Render `/api/health/` returned `200 OK` (`{"status":"ok","service":"warehouse-api","database":"connected"}`).
- Non-destructive load/unload smoke test (`PLT-QA-SMOKE` on bay `D1`) verified Neon persistence and restoration.

## Known Limitations
- Render Free Web Service spins down after 15 minutes of inactivity (~30–60s cold-start latency on first wake request).
- Neon Free Tier suspends compute after 5 minutes of inactivity (~1–2s wake-up; handled automatically via `conn_health_checks=True`).
- Cross-origin `SameSite=None; Secure` refresh cookies between `*.vercel.app` and `*.onrender.com` may be blocked by browsers with strict third-party cookie blocking; access tokens remain active in-session for `JWT_ACCESS_TOKEN_LIFETIME` (30 minutes in production).
- Single production JS chunk (`~1.02 MB` minified / `~294 kB` gzipped) could be split further with `React.lazy`.
