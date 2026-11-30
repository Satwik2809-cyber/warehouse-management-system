# Warehouse Management System (`warehouse-management-system`)

Combined repository containing both applications in their respective root folders:

- **Frontend UI & Docs**: [warehouse-ui/README.md](warehouse-ui/README.md)
- **Design Document**: [warehouse-ui/DESIGN.md](warehouse-ui/DESIGN.md)
- **AI Usage Disclosure**: [warehouse-ui/AI_USAGE.md](warehouse-ui/AI_USAGE.md)
- **API Setup Instructions (Backend README)**: [warehouse-api/README.md](warehouse-api/README.md)

## Live Deployment
- **Frontend (Vercel)**: https://warehouse-management-system-sepia-psi.vercel.app/
- **Login URL**: https://warehouse-management-system-sepia-psi.vercel.app/login
- **Backend API (Render)**: https://warehouse-management-system-3w2r.onrender.com/
- **Health Check**: https://warehouse-management-system-3w2r.onrender.com/api/health/

## Deployment Root Directories (When Deploying From This Repository)
- **Render Web Service (`warehouse-api`)**: Set **Root Directory** to `warehouse-api`, Build Command to `pip install -r requirements.txt && python manage.py collectstatic --noinput`, and Start Command to `python manage.py migrate --noinput && python manage.py seed_warehouse && gunicorn config.wsgi:application --bind 0.0.0.0:$PORT`.
- **Vercel Project (`warehouse-ui`)**: Set **Root Directory** to `warehouse-ui`, Framework Preset to `Vite`, and `VITE_API_BASE_URL` to `https://warehouse-management-system-3w2r.onrender.com/api`.
