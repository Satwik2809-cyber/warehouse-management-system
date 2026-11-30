# AegisWMS Backend API (`warehouse-api`)

Django REST Framework backend for the 5×5 Automated Warehouse Management System.

## Live Deployment
- **Hosted API URL**: https://warehouse-management-system-3w2r.onrender.com/
- **Health Check Endpoint**: https://warehouse-management-system-3w2r.onrender.com/api/health/
- **Hosted Frontend Origin**: https://warehouse-management-system-sepia-psi.vercel.app/
- **Database**: Neon Serverless PostgreSQL (SSL enabled)

## Supported Runtime Versions
- Python `3.12` – `3.14` (Render production pinned to `3.12.7`; locally verified on `3.14.7`)
- Django `6.1.3`, Django REST Framework `3.18.3`, SimpleJWT `5.5.1`, `psycopg[binary]` `3.3.9`

## Installation & Virtual Environment (Local)
```bash
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

## Database Configuration

### Local SQLite (`SQLITE_PATH`)
Copy `.env.example` to `.env`, leave `DATABASE_URL` empty, and set `SQLITE_PATH`:
```env
SQLITE_PATH=./db.sqlite3
DATABASE_URL=
```

### Hosted Neon PostgreSQL (`DATABASE_URL`)
Set `DATABASE_URL` in Render's Environment Variables using your Neon **pooled** connection string (`-pooler.` host with `sslmode=require`). `config/settings.py` uses `dj_database_url.parse(DATABASE_URL, conn_max_age=60, conn_health_checks=True, ssl_require=not DEBUG)` to enable SSL and recover cleanly after Neon idle suspension.

## Migrations, Seeding & Running Locally
```bash
python manage.py migrate --noinput
python manage.py seed_warehouse
python manage.py runserver 127.0.0.1:8000
```
`seed_warehouse` is deterministic and idempotent: it creates the 25 grid locations (`A1` transfer point + 24 storage bays), shuttle `SH-01`, demo accounts (`admin`, `tech_alex`, `tech_maya`, `auditor_sam`), and synthetic historical stock movements without duplicating records if run repeatedly.

## Render Deployment Configuration
Configured via [render.yaml](render.yaml) and [build.sh](build.sh):
- **Build Command**: `pip install -r requirements.txt && python manage.py collectstatic --noinput`
- **Start Command**: `python manage.py migrate --noinput && python manage.py seed_warehouse && gunicorn config.wsgi:application --bind 0.0.0.0:$PORT`
- **Health Check Path**: `/api/health/` (returns `200` `{"status":"ok","service":"warehouse-api","database":"connected"}` or `503` if DB is unreachable, without leaking secrets)
- **Required Render Env Vars**: `PYTHON_VERSION`, `DEBUG=False`, `SECRET_KEY`, `DATABASE_URL`, `ALLOWED_HOSTS=.onrender.com`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `JWT_ACCESS_TOKEN_LIFETIME=30`, `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DEMO_TECH_PASSWORD`, `DEMO_AUDITOR_PASSWORD`.

## Running Backend Tests
```bash
python manage.py test --verbosity=2
```
Latest verified result: **Ran 7 tests in 2.201s — OK**.

## API Endpoints Summary
| Category | Method & Path | Role Access |
|---|---|---|
| Health | `GET /api/health/` | Public (checks DB connectivity) |
| Auth | `POST /api/auth/login/`, `/refresh/`, `/logout/` | Public |
| Auth | `GET /api/auth/me/` | Any active user |
| Warehouse | `GET /api/warehouse/map/`, `/dashboard/`, `/locations/`, `/locations/{code}/` | Any active user |
| Inventory | `GET /api/warehouse/pallets/`, `/pallets/{id}/`, `/movements/` | Any active user |
| Operations | `POST /api/warehouse/load/`, `POST /api/warehouse/unload/` | Admin, Technician |
| Shuttle | `GET /api/shuttle/status/`, `GET /api/shuttle/history/` | Any active user |
| Analytics | `GET /api/analytics/overview/`, `/occupancy/`, `/activity/` | Admin, Auditor |
| Users | `GET/POST /api/accounts/users/`, `PATCH /users/{id}/`, `POST /reset-password/`, `/deactivate/` | Admin only |

## Roles & Permissions
- **ADMIN**: Full access, account management, load/unload operations, analytics.
- **TECHNICIAN**: Warehouse map, inventory, shuttle operations (load/unload), activity log. Blocked (`403`) from `/api/analytics/*` and `/api/accounts/*`.
- **AUDITOR**: Read-only access to warehouse, inventory, shuttle, activity, and historical analytics. Blocked (`403`) from load/unload and user management.

## Known Limitations
- Shuttle transfers complete synchronously inside atomic database transactions and immediately reset `SH-01` to `IDLE`.
- Render Free Web Service sleeps after 15 minutes of inactivity (~30–60s cold start).
- Cross-origin `SameSite=None; Secure` refresh cookies may be blocked by strict browser third-party cookie policies across `*.vercel.app` and `*.onrender.com`.
