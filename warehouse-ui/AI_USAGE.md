# AI Usage Disclosure

## AI Tools Used
- **Antigravity AI Coding Assistant** (powered by Google DeepMind's Gemini model) for full-stack software engineering, deployment configuration, and QA verification.

## Tasks Supported by AI
- **Architecture & Database Design**: Designing the relational schema (`User`, `WarehouseLocation`, `Pallet`, `StockMovement`, `Shuttle`, `ShuttleOperation`), conditional unique constraints (`unique_active_pallet_id`), `OneToOneField` capacity enforcement, and JWT + HttpOnly refresh cookie flow.
- **Code Generation**: Implementing Django apps (`accounts`, `warehouse`, `analytics`), React + TypeScript + Tailwind + shadcn/ui components, Recharts visualizations, and Playwright E2E tests.
- **Deployment Configuration Assistance**:
  - Hardened `config/settings.py` with `conn_max_age=60`, `conn_health_checks=True`, `RENDER_EXTERNAL_HOSTNAME` host support, and trailing-slash normalization for `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS`.
  - Updated `GET /api/health/` in `config/urls.py` to execute live database connectivity checks (`200` / `503`).
  - Configured `build.sh` (`chmod +x`), `render.yaml`, `vercel.json`, and production `VITE_API_BASE_URL` enforcement in `src/services/api.ts`.
- **QA & Live Verification**: Executing Django unit/integration tests, `SQLITE_PATH` checks, local Playwright E2E tests, live Python HTTPS smoke tests against Render + Neon, and live Chromium browser verification across all 8 routes on Vercel.

## Human Verification & Concrete Corrections
- All cloud accounts and secrets (Neon database provisioning, GitHub repository push, Render environment variables, and Vercel deployment) were configured directly by the repository owner.
- Concrete fixes applied during development & deployment QA:
  1. Added `SessionMiddleware` to `config/settings.py` (`admin.E410`).
  2. Fixed `@types/react-dom` version (`^18.3.1`) and added `src/vite-env.d.ts`.
  3. Added `min-w-0` on grid containers to eliminate 375px horizontal overflow.
  4. Updated `seed_warehouse.py` and `test_wms_api.py` to use `TYPE_CHECKING` for static `User` type annotations.
  5. Added `conn_health_checks=True`, trailing-slash origin normalization, and DB-backed `/api/health/` for Neon + Render reliability.

## Known Deployment Limitations
- Render Free Web Service sleeps after 15 minutes of inactivity (~30–60s cold-start delay).
- Neon Free Tier suspends compute after 5 minutes of inactivity (~1–2s wake-up delay).
- Cross-origin `SameSite=None; Secure` refresh cookies across `*.vercel.app` and `*.onrender.com` depend on browser third-party cookie policies.
