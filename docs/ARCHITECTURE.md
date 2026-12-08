# Computer Institute ERP — Architecture Foundation (Phase 0)

## 1. Architectural Style: Modular Monolith

This repository uses an npm-workspaces **modular monolith** so frontend, backend, database migrations, and shared contracts live in one cohesive codebase with strict module boundaries and zero premature microservice overhead.

```text
Client1/
├── apps/
│   ├── web/                     # Next.js App Router (TypeScript, Tailwind CSS v4, shadcn/ui)
│   └── api/                     # NestJS REST API + OpenAPI + BullMQ workers
├── packages/
│   └── shared/                  # Shared TypeScript contracts & module identifiers
├── docs/                        # Architecture, Phase 0 audit, dev/test guides
├── docker-compose.yml           # Local PostgreSQL, Redis, and MinIO (private S3)
├── .env.example                 # Environment variable template (no real secrets)
├── package.json                 # Workspace root
├── Agents.md                    # Global AI development rules (preserved)
└── skills-lock.json             # Agent skill lockfile (preserved)
```

---

## 2. Backend Architecture (`apps/api`)

- **Framework:** NestJS 12 (TypeScript, Express HTTP adapter)
- **API Style:** Versioned REST API (`/api/v1`) with strict DTO validation (`ValidationPipe` with `whitelist` and `forbidNonWhitelisted`) and Swagger/OpenAPI served at `/api/docs`.
- **Configuration:** Centralized, environment-validated configuration (`@nestjs/config` + `zod` schema validation). Fails fast on invalid configuration when DB/queue features are enabled.

### Domain Modules (`apps/api/src/modules/`)

Each business capability is isolated in its own NestJS module with explicit exports and clear boundaries:

| # | Module | Responsibility Boundary (Planned for Later Phases) |
|---|--------|------------------------------------------------------|
| 1 | `auth` | Authentication, password hashing, JWT access/refresh tokens, session revocation |
| 2 | `users` | Staff, student, and guardian identity profiles & account status |
| 3 | `roles` | Role definitions, granular permissions, RBAC policy enforcement |
| 4 | `branches` | Multi-branch institute hierarchy, branch metadata, tenant/branch scoping |
| 5 | `academics` | Courses, syllabi, batches, subjects, timetables, classrooms |
| 6 | `crm` | Leads, inquiries, follow-ups, counseling pipeline, conversion tracking |
| 7 | `admissions` | Applications, document verification, enrollment numbers, batch allocation |
| 8 | `fees` | Fee structures, installments, invoices, receipts, discounts, refunds |
| 9 | `attendance` | Student & batch attendance logs, leave requests, summary metrics |
| 10 | `faculty` | Instructor profiles, batch assignments, workload & availability |
| 11 | `lms` | Study materials, recorded modules, assignments, private object storage links |
| 12 | `assessments` | Exams, quizzes, grading rubrics, mark sheets, results |
| 13 | `certificates` | Completion/merit certificate generation, verification codes, PDF issuance |
| 14 | `reports` | Cross-module analytics, financial/academic exports (async via BullMQ) |
| 15 | `notifications` | Email/SMS/in-app dispatch queue & delivery logs (async via BullMQ) |
| 16 | `audit` | Immutable security & business audit trail (who/what/when/branch) |

---

## 3. Database & Row-Level Security Strategy (`apps/api/prisma`)

- **Engine:** PostgreSQL 16+
- **ORM & Driver:** Prisma ORM 7 (`prisma` + `@prisma/client` + `@prisma/adapter-pg` + `pg`)
- **Configuration:** `apps/api/prisma.config.ts` controls schema path, migrations path, and `DATABASE_URL` / `SHADOW_DATABASE_URL`.
- **SQL Migration Strategy:**
  - All schema changes are managed as versioned SQL migrations under `apps/api/prisma/migrations/` via `prisma migrate dev` (development) and `prisma migrate deploy` (staging/production).
  - Never use `db push` in production.
  - Custom PostgreSQL extensions, triggers, and Row-Level Security (RLS) policies live explicitly inside numbered SQL migration files so they are reproducible and auditable.
- **Row-Level Security (RLS) Preparation:**
  - Migration `0000_rls_preparation` establishes PostgreSQL helper functions (`app_current_user_id()`, `app_current_branch_id()`, `app_current_role()`) reading transaction-local GUCs (`current_setting('app.current_*', true)`).
  - `apps/api/src/prisma/rls-context.ts` provides a typed `RlsContext` contract and `withRlsContext(...)` wrapper using PostgreSQL `SET LOCAL` inside a Prisma transaction so branch/user isolation is enforced at the database layer once domain tables are added in Phase 1+.

---

## 4. Asynchronous Jobs & Private Object Storage

- **Redis + BullMQ:**
  - Redis 7 backs BullMQ queues (`@nestjs/bullmq`).
  - Planned async queues: `notifications`, `reports`, and `certificates`.
  - Phase 0 prepares Redis configuration, BullMQ module wiring (guarded by explicit `REDIS_ENABLED` / connection settings so unit tests and offline checks remain clean), and queue name constants in `packages/shared`.
- **Private Object Storage (`apps/api/src/common/storage/`):**
  - All sensitive files (admission documents, IDs, fee receipts, LMS content, certificates) must live in **private** S3-compatible object storage (MinIO in local dev; AWS S3 / Cloudflare R2 in production).
  - Objects are never publicly readable; access uses short-lived pre-signed URLs (`STORAGE_SIGNED_URL_TTL_SECONDS`) mediated by backend authorization checks.
  - Phase 0 defines the `StoragePort` interface and configuration contract; concrete S3 SDK implementation is deferred to the storage/admissions phase.

---

## 5. Frontend Architecture (`apps/web`)

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 + CSS custom properties (`src/styles/tokens.css`) + `shadcn/ui` structure (`components.json`, `src/lib/utils.ts`).
- **Global Visual Direction Foundation:**
  - Primary palette tokens: Royal Purple (`#5536B8`), Coral (`#FF765E`), Warm Cream (`#FFF4DF`), layered neutral surfaces, realistic multi-stop elevation shadows, and glossy dimensional button primitives.
  - Strictly avoids generic SaaS boilerplate styling, random gradients, excessive glassmorphism, or flat lifeless cards.
  - **Phase 0 Scope Boundary:** Only design tokens, typography, spacing, border/shadow primitives, and reusable layout components (`AppShell`, `SurfaceCard`, `DimensionalButton`, `SectionHeader`) are established here. Full ERP UI screens and dashboards are deferred to the dedicated UI implementation phase after the primary visual reference image is reviewed.
