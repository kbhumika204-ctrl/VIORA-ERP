# Free Cloud Deployment Guide: Render (`@erp/api`) + Vercel (`@erp/web`) + Supabase

This guide deploys **VIORA-ERP** for **\$0/month** without a paid VPS:
- **Database**: Supabase PostgreSQL (already connected)
- **Backend (`@erp/api`)**: Render Free Web Service (configured via [`render.yaml`](../render.yaml))
- **Frontend (`@erp/web`)**: Vercel Free Hobby (configured via [`apps/web/vercel.json`](../apps/web/vercel.json))

---

## Step 1: Deploy Backend (`@erp/api`) on Render

1. Sign in to **render.com** with your GitHub account.
2. Click **New +** → **Blueprint** (or **Web Service** if creating manually).
3. Select repository **`kbhumika204-ctrl/VIORA-ERP`** (branch `main`).
4. Render reads [`render.yaml`](../render.yaml) automatically. Fill in the prompted environment variables:
   - `DATABASE_URL` — your Supabase **Transaction Pooler** URL (port `6543`, `?pgbouncer=true&sslmode=require...`)
   - `DIRECT_URL` — your Supabase **Direct/Session** URL (port `5432`)
   - `CORS_ORIGIN` — temporary value `http://localhost:3000` (we update this in Step 3)
   - `PUBLIC_APP_URL` — temporary value `http://localhost:3000` (we update this in Step 3)
5. Click **Apply** / **Deploy Web Service**.
6. Once live, Render gives you a URL like `https://viora-erp-api.onrender.com`.
   - Test `https://viora-erp-api.onrender.com/api/v1/health` in your browser and wait until you see `"status": "ok"` and `"database": { "connected": true }`.

---

## Step 2: Deploy Frontend (`@erp/web`) on Vercel

1. Sign in to **vercel.com** with your GitHub account.
2. Click **Add New…** → **Project** → import **`kbhumika204-ctrl/VIORA-ERP`**.
3. Set **Root Directory** to **`apps/web`**.
4. Under **Environment Variables**, add:
   - `INTERNAL_API_ORIGIN` = `https://viora-erp-api.onrender.com` *(your Render URL from Step 1, no trailing slash)*
   - `NEXT_PUBLIC_APP_NAME` = `Computer Institute ERP`
5. Click **Deploy**.
6. You will receive a public URL like `https://viora-erp.vercel.app`.

---

## Step 3: Connect Render CORS to Your Vercel URL

1. Go back to **Render Dashboard → `viora-erp-api` → Environment**.
2. Update:
   - `CORS_ORIGIN` = `https://viora-erp.vercel.app`
   - `PUBLIC_APP_URL` = `https://viora-erp.vercel.app`
3. Save changes (Render restarts the service automatically).
4. Open `https://viora-erp.vercel.app/api/v1/health` and verify `"status": "ok"` and `"database": { "connected": true }`.

---

## Known Limitations on Free Tiers

1. **15-minute idle sleep (Render Free)**: If nobody uses the ERP for 15 minutes, the first request after idle takes ~30–50 seconds to wake up.
2. **Ephemeral file uploads**: Render Free wipes `.private-storage` on restarts/redeploys. Uploaded student photos, admission docs, and certificate assets will not persist across redeploys until a cloud object storage adapter (Supabase Storage / Cloudflare R2 / AWS S3) is enabled.
