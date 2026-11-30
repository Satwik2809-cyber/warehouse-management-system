# AegisWMS Frontend (`warehouse-ui`)

Enterprise Warehouse Management System UI built with React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui-style Radix primitives, TanStack Query, React Hook Form + Zod, and Recharts.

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

## Architecture & Repository Links
- **Frontend Repository (`warehouse-ui`)**: Local Git repository initialized at `warehouse-ui/` (push to your GitHub remote `warehouse-ui`).
- **Backend Repository (`warehouse-api`)**: Separate local Git repository initialized at `warehouse-api/` (see [Backend README](../warehouse-api/README.md)).
- **Design & AI Docs**: [DESIGN.md](DESIGN.md) · [AI_USAGE.md](AI_USAGE.md)

## Deployment URLs
- **Hosted UI URL**: Not yet deployed (requires pushing `warehouse-ui` to GitHub and connecting Vercel / setting `VITE_API_BASE_URL` to the live API).
- **Hosted API URL**: Not yet deployed (requires pushing `warehouse-api` to GitHub, provisioning a persistent PostgreSQL database such as Neon, and deploying to Render using `render.yaml` / `build.sh`).
- **Local Login URL**: `http://127.0.0.1:5173/login`

## Supported Runtime Versions
- Node.js `v24.21.0` (compatible with Node 18+ / 20+ / 22+ LTS)
- npm `11.19.0`
- Backend Python `3.14.7` (compatible with Python 3.11+)

## Environment Variables
Copy `.env.example` to `.env`:
```env
VITE_API_BASE_URL=http://127.0.0.1:8000/api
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

## Demo Usernames (Seeded Locally)
Run `python manage.py seed_warehouse` in `warehouse-api`. Passwords are configured via `warehouse-api/.env` (`ADMIN_PASSWORD`, `DEMO_TECH_PASSWORD`, `DEMO_AUDITOR_PASSWORD`) and are **never published for hosted environments**:
- **Admin**: `admin` (`ADMIN`)
- **Technicians**: `tech_alex`, `tech_maya` (`TECHNICIAN`)
- **Auditor**: `auditor_sam` (`AUDITOR`)

## Playwright End-to-End Tests
### Execution Command
With `warehouse-api` running on `http://127.0.0.1:8000` and `warehouse-ui` running on `http://127.0.0.1:5173`:
```bash
npx playwright test --reporter=list
```

### Actual Recorded Test Results
Executed on `2026-11-30` against live Django (`127.0.0.1:8000`, SQLite seeded via `seed_warehouse`) and live Vite dev server (`127.0.0.1:5173`):
```text
Running 4 tests using 1 worker

  ok 1 [chromium] › tests\wms.spec.ts:25:3 › AegisWMS Full-Stack End-to-End Suite › Admin login works, can view analytics & create a new technician user (7.1s)
  ok 2 [chromium] › tests\wms.spec.ts:61:3 › AegisWMS Full-Stack End-to-End Suite › Technician can load and unload a pallet, sees validation errors, and cannot access User Management (6.8s)
  ok 3 [chromium] › tests\wms.spec.ts:118:3 › AegisWMS Full-Stack End-to-End Suite › Auditor can view warehouse & analytics but cannot load or unload pallets (1.2s)
  ok 4 [chromium] › tests\wms.spec.ts:143:3 › AegisWMS Full-Stack End-to-End Suite › Responsive layouts render without horizontal overflow at 375px, 768px, and 1440px (1.2s)

  4 passed (18.0s)
```

## Known Limitations
- Local development uses `127.0.0.1` for both UI (`5173`) and API (`8000`) so `HttpOnly` refresh cookies remain same-site across ports.
- Free-tier cloud deployments (e.g., Render free web services) spin down after inactivity and incur cold-start latency on the first request.
- Hosted PostgreSQL should be provisioned on a persistent free-tier provider (e.g., Neon) rather than Render's 30-day expiring free Postgres instance.
