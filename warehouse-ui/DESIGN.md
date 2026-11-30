# AegisWMS — Engineering Design Document

## 1. Assessment Interpretation
This Warehouse Management System (WMS) models a deterministic 5×5 automated shuttle storage grid (`A1`–`E5`) controlled by a React + TypeScript frontend (`warehouse-ui`) and a Django + Django REST Framework backend (`warehouse-api`). All operational state, inventory counts, shuttle status, and audit logs are persisted in a relational database (SQLite locally via `SQLITE_PATH`; Neon PostgreSQL in production via `DATABASE_URL`).

## 2. Production Deployment Architecture
```text
Browser
   │  HTTPS
   ▼
Vercel React + Vite SPA (https://warehouse-management-system-sepia-psi.vercel.app)
   │  HTTPS REST + JWT Bearer + CORS (no wildcard)
   ▼
Render Django + Gunicorn API (https://warehouse-management-system-3w2r.onrender.com)
   │  PostgreSQL SSL + conn_health_checks=True
   ▼
Neon Serverless PostgreSQL (Pooled Endpoint)
```

- **Static Files**: Served on Render via `WhiteNoise` (`CompressedManifestStaticFilesStorage`) collected during `./build.sh`.
- **Health Monitoring**: `GET /api/health/` verifies live database connectivity (`ensure_connection()` + `SELECT 1`), returning `200` (`database: connected`) or `503` (`database: unavailable`) without leaking credentials or tracebacks.
- **SPA Routing**: `vercel.json` rewrites all non-asset routes to `/index.html` so direct navigation and browser refreshes on `/warehouse`, `/analytics`, `/users`, etc. resolve cleanly.

## 3. Database Architecture & Persistence
1. **`accounts.User`**: Extends `AbstractUser` with unique `email`, indexed `role` (`ADMIN`, `AUDITOR`, `TECHNICIAN`), `is_active`, `created_at`, `updated_at`.
2. **`warehouse.WarehouseLocation`**: Seeded with 25 immutable grid cells (`A1`..`E5`). `A1` has `location_type='TRANSFER'`; the remaining 24 have `location_type='STORAGE'`. Unique constraint on `(row, column)`.
3. **`warehouse.Pallet`**: Tracks `pallet_id`, `product_name`, `sku`, `category`, `quantity`, `status` (`STORED` / `UNLOADED`), `current_location` (`OneToOneField` to `WarehouseLocation`), `loaded_at`, `unloaded_at`.
   - Conditional unique constraint `unique_active_pallet_id` on `pallet_id` where `status='STORED'` prevents duplicate active pallets while preserving historical `UNLOADED` records.
   - Check constraint `pallet_quantity_gt_zero` enforces `quantity > 0`.
   - `OneToOneField` on `current_location` enforces single-pallet capacity per bay at the database level.
4. **`warehouse.StockMovement`**: Immutable audit log (`on_delete=PROTECT` on `pallet`, `source_location`, `destination_location`, `performed_by`) storing `operation_id`, `operation_type` (`LOAD`/`UNLOAD`), `timestamp`, `status`, and `notes`.
5. **`warehouse.Shuttle` & `warehouse.ShuttleOperation`**: Tracks shuttle `SH-01` state (`IDLE`, `BUSY`, `ERROR`) and completed transfer cycles.
6. **Neon Persistence & Connection Resilience**: `DATABASE_URL` is parsed with `conn_max_age=60`, `conn_health_checks=True`, and `ssl_require=not DEBUG`. When Neon suspends idle compute after 5 minutes, Django's health check transparently reconnects instead of failing on stale TCP sockets.

## 4. Authentication & Security Design
- **Short-lived JWT Access Token**: Kept in JavaScript memory (and tab-scoped `sessionStorage` for same-tab reloads) and sent via `Authorization: Bearer <token>`. Never persisted in `localStorage`.
- **HttpOnly Refresh Cookie**: Issued on `/api/auth/login/` and rotated + blacklisted on `/api/auth/refresh/` and `/api/auth/logout/` (`ROTATE_REFRESH_TOKENS=True`, `BLACKLIST_AFTER_ROTATION=True`).
- **CORS & CSRF Hardening**: Explicit origin lists (`CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`) with trailing-slash normalization (`_split_csv(..., strip_trailing_slash=True)`), `CORS_ALLOW_CREDENTIALS=True`, and no `*` wildcards.
- **Security Trade-offs**: In cross-origin production deployments (`*.vercel.app` → `*.onrender.com`), `SameSite=None; Secure` cookies can be blocked by browsers with strict third-party cookie blocking enabled. Configuring `JWT_ACCESS_TOKEN_LIFETIME=30` keeps active sessions smooth; deploying both apps under one parent domain eliminates third-party cookie restrictions.
- **Server-Side RBAC**: DRF enforces `IsAdminRole`, `IsAdminOrTechnician`, `IsAdminOrAuditor`, and `IsActiveUser` on every endpoint, returning HTTP `403` for unauthorized roles and blocking deactivated accounts.

## 5. Warehouse Workflows & Validation
- **Transfer Point `A1` Behavior**: `A1` is transient. Incoming pallets enter at `A1` and move atomically to a target empty `STORAGE` bay (`A1 → <dest>`). Outgoing pallets move atomically from storage to `A1` (`<source> → A1`), immediately marking the pallet `UNLOADED` and freeing the bay without requiring a manual tray-clear step.
- **Atomic Transactions (`@transaction.atomic`)**: `warehouse/services.py` locks the target `WarehouseLocation` and `Shuttle` with `select_for_update()` before mutating `Pallet`, `StockMovement`, and `ShuttleOperation`. Any failure rolls back all writes.
- **Failure Handling & Rejected Operations**:
  - Loading into `A1` (`400`), occupied bays (`409`), or non-existent codes (`404`).
  - Duplicate active `pallet_id` (`409`) or `quantity <= 0` (`400`).
  - Unloading empty bays (`400`) or `A1` (`400`).
  - Operations by `AUDITOR` or deactivated users (`403`).
  - Frontend production builds fail fast if `VITE_API_BASE_URL` is absent.

## 6. Historical Occupancy Calculation
- `/api/analytics/occupancy/?days=7|30|90` reconstructs daily closing occupancy from persisted `StockMovement` (`status='COMPLETED'`) records, carrying forward prior closing occupancy on days with zero operations.
- Explicitly labeled in both API responses (`reconstructed: true`, `methodology_note`) and UI as operation-derived rather than physical sensor telemetry.
