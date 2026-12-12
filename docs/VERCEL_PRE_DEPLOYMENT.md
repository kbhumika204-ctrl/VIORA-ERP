# Vercel Pre-Deployment Guide (`@erp/web` + Supabase + `@erp/api` Backend)

This repository is an npm workspaces monorepo:
- **`apps/web` (`@erp/web`)** — Next.js 16 App Router frontend (deploys to **Vercel**).
- **`packages/shared` (`@erp/shared`)** — Shared TypeScript types & RBAC permissions imported by `@erp/web`.
- **`apps/api` (`@erp/api`)** — NestJS modular monolith backend (deploys to a **VPS / Railway / Render** because it uses persistent Node.js processes and `.private-storage` disk storage unless configured for S3/R2).
- **Database** — PostgreSQL on **Supabase** (already connected via `DATABASE_URL` and `DIRECT_URL`).

---

## 1. How Frontend-to-Backend Routing Works on Vercel

1. In [`apps/web/src/lib/api-client.ts`](../apps/web/src/lib/api-client.ts), any non-localhost browser origin automatically sends API requests to **`/api/v1`**.
2. In [`apps/web/next.config.ts`](../apps/web/next.config.ts), Next.js rewrites `/api/v1/:path*` to:
   ```
   ${INTERNAL_API_ORIGIN}/api/v1/:path*
   ```
3. This avoids browser CORS issues and keeps a single public frontend origin (`https://your-app.vercel.app`) while proxying API calls to your backend server.

---

## 2. Vercel Project Settings

When importing `kbhumika204-ctrl/VIORA-ERP` into Vercel:

1. **Root Directory**: Set to `apps/web`
2. **Include files outside the Root Directory**: Keep **Enabled** (Vercel Project Settings → General → Build & Deployment) so `apps/web` can install workspace dependencies and build `packages/shared`.
3. **Build & Install Commands**: Configured automatically via [`apps/web/vercel.json`](../apps/web/vercel.json):
   - **Install Command**: `cd ../.. && npm ci`
   - **Build Command**: `cd ../.. && npm run build --workspace=@erp/shared && npm run build --workspace=@erp/web`
   - **Output Directory**: `.next`
4. **Node.js Version**: `22.x` (matches `"engines": { "node": ">=22.0.0" }` in root [`package.json`](../package.json)).

---

## 3. Environment Variables

### On Vercel (`@erp/web`)
See [`apps/web/.env.example`](../apps/web/.env.example):

| Variable | Value (Production) | Notes |
|---|---|---|
| `INTERNAL_API_ORIGIN` | `https://api.yourdomain.com` | **Required.** Public HTTPS origin of your deployed `@erp/api` backend (no trailing slash). |
| `NEXT_PUBLIC_APP_NAME` | `Computer Institute ERP` | App title shown in UI. |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000/api/v1` | Fallback used only on `localhost` / `127.0.0.1`. |

> **Important:** `next.config.ts` evaluates `INTERNAL_API_ORIGIN` during `next build` when generating route rewrites. If you change `INTERNAL_API_ORIGIN` in Vercel later, trigger a **Redeploy** so the rewrite updates.

### On Your Backend Host (`@erp/api` — VPS / Railway / Render)
Ensure these match your Vercel domain and Supabase database:
- `NODE_ENV=production`
- `API_PORT=4000`
- `DATABASE_URL` & `DIRECT_URL` (Supabase PostgreSQL URLs)
- `CORS_ORIGIN=https://your-app.vercel.app` (comma-separated if using a custom domain + preview domain)
- `PUBLIC_APP_URL=https://your-app.vercel.app`
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (minimum 32 characters each)
- `BOOTSTRAP_SECRET` (recommended in production, minimum 16 characters)

---

## 4. Pre-Deployment Verification Commands

Run locally from the repository root before pushing to deploy:

```bash
npm run typecheck
npm run prisma:validate --workspace=@erp/api
npm run build --workspace=@erp/shared
npm run build --workspace=@erp/web
```

---

## 5. Post-Deploy Smoke Checks

Once both `@erp/api` and Vercel (`@erp/web`) are deployed:
1. Open `https://your-app.vercel.app` and verify the login screen loads.
2. Open `https://your-app.vercel.app/api/v1/health` and confirm:
   - HTTP `200`
   - `"status": "ok"`
   - `"database": { "configured": true, "connected": true }`
3. Sign in and verify an authenticated API route (e.g., `/branches` or `/student-portal/dashboard`).
