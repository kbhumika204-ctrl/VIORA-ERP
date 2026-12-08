# Phase 0 — Repository Audit, Dependency Audit & Implementation Plan

## 1. Initial Repository Audit Findings

Inspected workspace root `d:\Client1` before creating any application files:

| Check Area | Finding at Phase 0 Start |
|------------|--------------------------|
| Workspace files | Only `Agents.md` (12,935 bytes), `skills-lock.json` (622 bytes), and `.agents/skills/` (`gravitas`, `unslop`) existed. |
| Frontend (`apps/web` or similar) | **Did not exist.** No `package.json`, no Next.js/React files. |
| Backend (`apps/api` or similar) | **Did not exist.** No NestJS/Express/API code. |
| Database configuration | **Did not exist.** No Prisma schema, migrations, or SQL files. |
| Installed libraries / components | **None** at project level (only agent skills in `.agents/skills/`). |
| Git repository | **Not initialized** (`.git` directory absent). |
| Broken configs / duplicate files | None found in the repository; existing `Agents.md` and `skills-lock.json` are valid and preserved untouched. |

### Host Environment & Tooling Audit (Windows)

Verified on the local machine:

| Tool | Status | Observed Details |
|------|--------|------------------|
| Node.js | Installed | `v26.14.0` (`C:\Program Files\nodejs\node.exe`) |
| npm / npx | Installed | `11.21.3` (`npm.cmd`, `npx.cmd`) |
| PowerShell `npm` shim | Blocked by local policy | Running bare `npm` fails (`npm.ps1` disabled by Windows PowerShell ExecutionPolicy); use `npm.cmd` in PowerShell or `cmd`. |
| Git | Installed | `2.56.1.windows.2` |
| Docker / Docker Compose | **Not installed** | `docker` and `docker-compose` commands not found on `PATH`. |
| PostgreSQL (`psql`) | **Not installed locally** | `psql` not found on `PATH`. |
| Redis (`redis-server`) | **Not installed locally** | `redis-server` not found on `PATH`. |
| Python | **Not installed** | Only Windows Store alias present. |

### Detected Gaps & Missing Inputs

1. **Missing Visual Reference Image:** The Phase 0 prompt refers to an *"attached 3D Computer Institute ERP dashboard image as the primary visual reference"*, but no image was attached to the conversation. Design tokens and structural primitives are established now; exact visual calibration of 3D illustrations, card proportions, and dashboard layout should wait until you share that image.
2. **Local Runtime Services Missing:** Docker, PostgreSQL, and Redis are not yet installed on this machine. `docker-compose.yml` and `.env.example` are prepared, but live DB migrations and Redis/BullMQ queue execution cannot run until Docker Desktop (or native PostgreSQL 16 + Redis) is installed.
3. **Unresolved Client/Business Decisions (Not Invented in Phase 0):**
   - Single-institute multi-branch vs. multi-tenant SaaS isolation model (impacts RLS policy keys: `branch_id` vs `tenant_id + branch_id`).
   - Authentication flows (email/password vs. phone OTP, MFA requirements for admins/finance).
   - Fee currency, tax/GST invoicing rules, and payment gateway integrations.
   - Certificate templates, QR verification rules, and LMS file size/video hosting strategy.

---

## 2. Dependency Audit (Phase 0 Baseline)

All dependencies introduced in Phase 0 are pinned/verified against current stable npm releases:

### Backend (`apps/api`)
- `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express` (`^12.6.3`) — Modular monolith framework
- `@nestjs/config` — Typed environment configuration
- `@nestjs/swagger` (`^12.1.3`), `swagger-ui-express` — OpenAPI 3 documentation
- `@nestjs/bullmq` (`^12.0.2`), `bullmq` (`^6.7.12`) — Redis-backed background job queues
- `prisma` (`^7.10.1`, dev), `@prisma/client` (`^7.10.1`), `@prisma/adapter-pg`, `pg` — Stable Prisma 7 PostgreSQL client & SQL migrations (avoided `prisma@8.0.0-rc.40` prerelease)
- `class-validator`, `class-transformer` — Request DTO validation
- `zod` (`^4.6.7`) — Environment schema validation
- `dotenv` — Required by `prisma.config.ts`

### Frontend (`apps/web`)
- `next` (`^16.5.0`), `react` (`^19.3.1`), `react-dom` (`^19.3.1`) — Next.js App Router
- `tailwindcss` (`4.3.3` or `^4.3.3`), `@tailwindcss/postcss` — Tailwind CSS v4
- `clsx`, `tailwind-merge`, `class-variance-authority`, `lucide-react` — `shadcn/ui`-compatible utility & icon foundation

### Shared (`packages/shared`)
- Pure TypeScript types/constants (`ERP_MODULES`, `ApiResponse`, `HealthStatus`) — zero runtime dependencies.

---

## 3. Recommended Phased Roadmap (Post-Phase 0 Approval)

1. **Phase 1 — Core Identity, Tenancy & Security Foundation:** Finalize `branch_id`/`tenant_id` RLS model, implement `users`, `roles`, `branches`, `auth` (Argon2id/bcrypt, JWT rotation), `audit` trail, and initial SQL migrations.
2. **Phase 2 — Core Institute Operations:** `academics` (courses, batches, schedules), `crm` (leads/follow-ups), `admissions`, and `faculty`.
3. **Phase 3 — Financial & Attendance Engines:** `fees` (ledgers, installments, immutable receipts, transactions) and `attendance`.
4. **Phase 4 — Learning, Evaluation & Credentials:** Private S3 storage integration, `lms`, `assessments`, `certificates` (async PDF generation).
5. **Phase 5 — Async Jobs, Reporting & Global 3D UI Implementation:** `notifications`, `reports` via BullMQ, and full 3D-inspired UI build aligned with your attached reference image.
