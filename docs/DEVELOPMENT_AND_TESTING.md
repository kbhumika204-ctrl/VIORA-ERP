# Development and Testing Instructions (Phase 0)

> **Windows PowerShell Note:** On this workstation, bare `npm` is blocked by PowerShell script execution policy (`npm.ps1` cannot run). Use **`npm.cmd`** and **`npx.cmd`** in PowerShell, or run commands from Command Prompt (`cmd.exe`).

## 1. Prerequisites

1. **Node.js & npm:** Verified installed (`node v26.14.0`, `npm.cmd 11.21.3`).
2. **Infrastructure Services (required before running live DB/Queue features):**
   - Install **Docker Desktop** for Windows (recommended) to run `docker-compose.yml` (PostgreSQL 16, Redis 7, MinIO), **or**
   - Install local PostgreSQL 16+ and Redis 7+ natively.

---

## 2. Environment Setup

1. Copy the environment template to create your local `.env` file (never commit `.env`):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Update placeholder passwords/keys in `.env` (`POSTGRES_PASSWORD`, `DATABASE_URL`, `SHADOW_DATABASE_URL`, `JWT_*`, `STORAGE_*`).

---

## 3. Install Dependencies

From the repository root (`d:\Client1`):

```powershell
npm.cmd install
```

---

## 4. Infrastructure & Database Preparation

Once Docker Desktop is installed and running:

```powershell
docker compose up -d
```

Generate Prisma Client and inspect/validate schema:

```powershell
npm.cmd run prisma:generate --workspace=@erp/api
npm.cmd run prisma:validate --workspace=@erp/api
```

Apply SQL migrations (when PostgreSQL is running):

```powershell
npm.cmd run prisma:migrate:deploy --workspace=@erp/api
```

---

## 5. Running the Applications

- **Backend API (NestJS):**
  ```powershell
  npm.cmd run dev:api
  ```
  - Health endpoint: `http://localhost:4000/api/v1/health`
  - OpenAPI / Swagger UI: `http://localhost:4000/api/docs`

- **Frontend Web (Next.js App Router):**
  ```powershell
  npm.cmd run dev:web
  ```
  - Web UI foundation: `http://localhost:3000`

---

## 6. Verification, Typechecking, Build & Tests

Run from the repository root (`d:\Client1`):

```powershell
# TypeScript typechecking across workspaces
npm.cmd run typecheck

# Production builds for shared, api, and web
npm.cmd run build

# Automated tests (unit tests in api)
npm.cmd run test
```
