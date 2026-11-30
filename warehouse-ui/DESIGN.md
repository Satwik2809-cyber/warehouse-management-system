# AegisWMS — Engineering Design Document

## 1. Assessment Interpretation
This Warehouse Management System (WMS) models a deterministic 5×5 automated shuttle storage grid (`A1`–`E5`) controlled by a React + TypeScript frontend (`warehouse-ui`) and a Django + Django REST Framework backend (`warehouse-api`). All operational state, inventory counts, shuttle status, and audit logs are persisted in a relational database (SQLite locally via `SQLITE_PATH`; PostgreSQL in production via `DATABASE_URL`).

## 2. System Architecture
```
[warehouse-ui (React + TypeScript + Vite)]
   │  Axios (JWT Bearer + HttpOnly Refresh Cookie)
   ▼
[warehouse-api (Django + DRF + SimpleJWT)]
   ├── accounts/   (Custom User, RBAC Permissions, JWT Auth & Admin User APIs)
   ├── warehouse/  (5×5 Locations, Pallets, StockMovements, Shuttle, Atomic Services)
   └── analytics/  (Admin/Auditor KPIs, Reconstructed Occupancy History)
   │
   ▼
[SQLite (local) / PostgreSQL (hosted)]
```

### Repository Separation
- `warehouse-ui`: Rooted React/Vite/TypeScript SPA + Playwright E2E suite.
- `warehouse-api`: Rooted Django/DRF API + Django unit/integration tests + `seed_warehouse` command.

## 3. Database Schema & Integrity Constraints
1. **`accounts.User`**: Extends `AbstractUser` with unique `email`, indexed `role` (`ADMIN`, `AUDITOR`, `TECHNICIAN`), `is_active`, `created_at`, `updated_at`.
2. **`warehouse.WarehouseLocation`**: Seeded with 25 immutable grid cells (`A1`..`E5`). `A1` has `location_type='TRANSFER'`; the remaining 24 have `location_type='STORAGE'`. Unique constraint on `(row, column)`.
3. **`warehouse.Pallet`**: Tracks `pallet_id`, `product_name`, `sku`, `category`, `quantity`, `status` (`STORED` / `UNLOADED`), `current_location` (`OneToOneField` to `WarehouseLocation`), `loaded_at`, `unloaded_at`.
   - Conditional unique constraint `unique_active_pallet_id` on `pallet_id` where `status='STORED'` prevents duplicate active pallets while preserving historical `UNLOADED` records.
   - Check constraint `pallet_quantity_gt_zero` enforces `quantity > 0`.
   - `OneToOneField` on `current_location` enforces single-pallet capacity per bay at the database level.
4. **`warehouse.StockMovement`**: Immutable audit log (`on_delete=PROTECT` on `pallet`, `source_location`, `destination_location`, `performed_by`) storing `operation_id`, `operation_type` (`LOAD`/`UNLOAD`), `timestamp`, `status`, and `notes`.
5. **`warehouse.Shuttle` & `warehouse.ShuttleOperation`**: Tracks shuttle `SH-01` state (`IDLE`, `BUSY`, `ERROR`) and completed transfer cycles.

## 4. Authentication & Security Design
- **Short-lived JWT Access Token**: Kept in JavaScript memory (with short-lived `sessionStorage` fallback across page reloads on different local hostnames) and attached as `Authorization: Bearer <token>`. Never persisted in `localStorage`.
- **HttpOnly Refresh Cookie**: Issued on `/api/auth/login/` and rotated + blacklisted on `/api/auth/refresh/` and `/api/auth/logout/` (`ROTATE_REFRESH_TOKENS=True`, `BLACKLIST_AFTER_ROTATION=True`). When `remember_me` is unchecked, a browser session cookie (`max_age=None`) is issued; when checked, a 7-day cookie is issued.
- **Security Trade-offs**: In cross-origin production deployments (e.g., `vercel.app` frontend calling `onrender.com` API), `SameSite=None; Secure` cookies may be blocked by browsers with strict third-party cookie blocking enabled. Deploying under a shared parent domain or reverse proxy eliminates this limitation.
- **Server-Side RBAC**: Frontend navigation hides unauthorized routes for UX, while Django REST Framework enforces `IsAdminRole`, `IsAdminOrTechnician`, `IsAdminOrAuditor`, and `IsActiveUser` on every endpoint, returning HTTP `403` for unauthorized roles and blocking deactivated accounts.

## 5. Warehouse Workflows & Validation
- **Transfer Point `A1` Behavior**: `A1` is transient. Incoming pallets enter at `A1` and move atomically to a target empty `STORAGE` bay (`A1 → <dest>`). Outgoing pallets move atomically from storage to `A1` (`<source> → A1`), immediately marking the pallet `UNLOADED` and freeing the bay without requiring a manual tray-clear step.
- **Atomic Transactions (`@transaction.atomic`)**: `warehouse/services.py` locks the target `WarehouseLocation` and `Shuttle` with `select_for_update()` before mutating `Pallet`, `StockMovement`, and `ShuttleOperation`. Any exception rolls back all writes. Because hardware integration is out of scope for this assessment, operations complete immediately and `SH-01` returns to `IDLE`.
- **Rejected Operations**:
  - Loading into `A1` (`400`), occupied bays (`409`), or non-existent codes (`404`).
  - Duplicate active `pallet_id` (`409`) or `quantity <= 0` (`400`).
  - Unloading empty bays (`400`) or `A1` (`400`).
  - Operations by `AUDITOR` or deactivated users (`403`).

## 6. Historical Occupancy Calculation
- Endpoint `/api/analytics/occupancy/?days=7|30|90` reconstructs daily closing occupancy strictly from persisted `StockMovement` (`status='COMPLETED'`) records:
  - Baseline prior to the window start date: `count(LOAD < start_date) - count(UNLOAD < start_date)`.
  - Each day in the window adds `loads_on_day - unloads_on_day` (clamped `[0, 24]`).
  - Days with zero recorded movements carry forward the previous day's closing occupancy.
- Both the API payload (`methodology_note`) and Analytics UI explicitly disclose that this timeline is **reconstructed from recorded operations, not independently collected physical sensor telemetry**.

## 7. Trade-offs & Deferred Features
- Immediate synchronous shuttle completion instead of an asynchronous worker queue/WebSocket hardware loop.
- Single-shuttle (`SH-01`) model; multi-shuttle path contention and physical barcode hardware scanning are deferred.
- Soft-deactivation (`is_active=False`) instead of user deletion so foreign-key audit trails (`StockMovement.performed_by`) remain intact.
