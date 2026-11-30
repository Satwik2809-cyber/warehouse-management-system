# AI Usage Disclosure

## AI Tools Used
- **Antigravity AI Coding Assistant** (powered by Google DeepMind's Gemini model) for full-stack software engineering assistance within the IDE workspace.

## Tasks Supported by AI
- **Architecture Assistance**: Designing the two-repository layout (`warehouse-api` and `warehouse-ui`), relational schema with conditional unique constraints (`unique_active_pallet_id`) and `OneToOneField` capacity enforcement, and JWT + HttpOnly refresh cookie flow.
- **Code Generation Assistance**: Scaffolding Django apps (`accounts`, `warehouse`, `analytics`), DRF serializers/services/permissions, React + TypeScript + Tailwind + shadcn/ui components, Recharts visualizations, and Playwright E2E test specifications.
- **Debugging Assistance**: Resolving Django 6.1 `CheckConstraint(condition=...)` syntax, `SessionMiddleware` configuration, PowerShell npm script invocation, and TypeScript `vite-env.d.ts` `ImportMeta.env` typing.
- **Testing Assistance**: Authoring Django backend unit/integration tests (`tests/test_wms_api.py`) and Playwright E2E tests (`tests/wms.spec.ts`).

## Human Verification & Concrete Corrections
- All generated backend migrations, idempotent `seed_warehouse` runs, Django `manage.py test` runs, frontend `tsc -b && vite build` checks, and Playwright browser executions were verified via real command execution against running services.
- Concrete corrections applied during implementation:
  1. Added `django.contrib.sessions.middleware.SessionMiddleware` to `config/settings.py` after initial system check reported `admin.E410`.
  2. Updated `@types/react-dom` version specifier in `package.json` from `^18.3.12` to `^18.3.1` after npm registry resolution returned `ETARGET`.
  3. Added `src/vite-env.d.ts` to resolve `ImportMeta.env` TypeScript error during `tsc -b`.

## Remaining Uncertainty / Notes
- Cross-origin `HttpOnly` refresh cookie delivery in production depends on browser third-party cookie policies if `warehouse-ui` and `warehouse-api` are hosted on unrelated root domains.
- Hosted cloud deployment availability (Render / Neon / Vercel) requires external platform account authentication and post-deploy verification on live HTTPS URLs.
