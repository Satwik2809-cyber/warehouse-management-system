# Warehouse Management System (`warehouse-management-system`)

Combined repository containing both applications in their respective root folders:

- [`warehouse-api/`](warehouse-api/README.md) — Django + Django REST Framework API (Neon PostgreSQL / SQLite, SimpleJWT, RBAC, atomic warehouse operations)
- [`warehouse-ui/`](warehouse-ui/README.md) — React + TypeScript + Vite frontend (Tailwind CSS, Recharts, TanStack Query, Playwright E2E)

## Deployment Root Directories (When Deploying From This Repository)
- **Render Web Service (`warehouse-api`)**: Set **Root Directory** to `warehouse-api`, Build Command to `pip install -r requirements.txt && python manage.py collectstatic --noinput`, and Start Command to `python manage.py migrate --noinput && python manage.py seed_warehouse && gunicorn config.wsgi:application --bind 0.0.0.0:$PORT`.
- **Vercel Project (`warehouse-ui`)**: Set **Root Directory** to `warehouse-ui`, Framework Preset to `Vite`, and `VITE_API_BASE_URL` to your Render `/api` URL.

> Note: The standalone repositories `warehouse-api/` and `warehouse-ui/` also remain intact in the parent workspace if separate GitHub repositories are required.
