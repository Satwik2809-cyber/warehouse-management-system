# AegisWMS Backend API (`warehouse-api`)

Django REST Framework backend for the 5×5 Automated Warehouse Management System.

## Supported Runtime Versions
- Python `3.11` – `3.14` (verified on Python `3.14.7`)
- Django `6.1.3`, Django REST Framework `3.18.3`, SimpleJWT `5.5.1`

## Installation & Virtual Environment
```bash
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

## Environment Setup
Copy `.env.example` to `.env` and configure values:
```bash
cp .env.example .env
```

### Database Configuration
- **Local SQLite**: Leave `DATABASE_URL` empty and set `SQLITE_PATH=./db.sqlite3`.
- **PostgreSQL Deployment**: Set `DATABASE_URL=postgres://user:password@host:5432/dbname` and `DEBUG=False`. `dj-database-url` automatically configures PostgreSQL with SSL when `DEBUG=False`.

## Migrations, Seeding & Running Locally
```bash
python manage.py migrate --noinput
python manage.py seed_warehouse
python manage.py runserver 127.0.0.1:8000
```
`seed_warehouse` is deterministic and idempotent: it creates the 25 grid locations (`A1` transfer point + 24 storage bays), initial shuttle `SH-01`, demo accounts (`admin`, `tech_alex`, `tech_maya`, `auditor_sam`), and synthetic historical stock movements without duplicating records if run repeatedly.

## Running Backend Tests
```bash
python manage.py test --verbosity=2
```

## API Endpoints Summary
| Category | Method & Path | Role Access |
|---|---|---|
| Health | `GET /api/health/` | Public |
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

## Known Limitations & Free-Tier Deployment Notes
- Shuttle transfers complete synchronously inside atomic database transactions and immediately reset `SH-01` to `IDLE` (no physical PLC hardware integration).
- Cross-origin `SameSite=None` refresh cookies require HTTPS in production and may be blocked if browsers disable third-party cookies across separate root domains.
- **Recommended Free-Tier Hosting Stack**:
  - **PostgreSQL (`DATABASE_URL`)**: Use **Neon Free Tier** (persistent serverless PostgreSQL, 1 GB storage) rather than Render's native free PostgreSQL (which expires after 30 days).
  - **Backend API**: Deploy `warehouse-api` to **Render Free Web Service** using `render.yaml` and `build.sh`. Expect 30–60s cold-start latency after 15 minutes of inactivity.
  - **Frontend UI**: Deploy `warehouse-ui` to **Vercel Hobby** with `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`, and configure `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` on Render to match your Vercel URL.
