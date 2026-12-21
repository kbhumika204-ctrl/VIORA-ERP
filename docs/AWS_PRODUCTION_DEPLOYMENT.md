# AWS Production Deployment Guide — VIORA ERP (`ap-south-1` Mumbai)

This guide covers a **100% AWS production deployment** for VIORA ERP:
- **Frontend (`@erp/web`)**: AWS Amplify Hosting (Next.js 16)
- **Backend API (`@erp/api`)**: AWS ECS Fargate + Application Load Balancer (ALB) + ACM HTTPS
- **Database**: Amazon RDS for PostgreSQL (Multi-AZ)
- **File Storage**: Amazon S3 (private encrypted bucket)
- **Email**: Amazon SES
- **Secrets**: AWS Secrets Manager
- **CI/CD**: GitHub Actions (OIDC) → Amazon ECR → ECS Fargate

> **Fastest Setup (1-Click CloudFormation):** Instead of creating VPC, RDS, S3, ECR, ALB, ECS, Secrets Manager, and GitHub OIDC manually, upload [`infra/aws/viora-erp-stack.yaml`](../infra/aws/viora-erp-stack.yaml) in **AWS CloudFormation → Create stack** (region `ap-south-1`). Set `DesiredCount=0` on initial creation, add the output `GitHubDeployRoleArn` to GitHub secret `AWS_DEPLOY_ROLE_ARN`, run the GitHub Actions workflow to push the first Docker image to ECR, then set `DesiredCount=1` (or `2` for HA).

---

## 1. AWS Account & Security Setup
1. Sign in to the AWS Console and switch region to **`Asia Pacific (Mumbai) ap-south-1`**.
2. Enable **MFA** on the root account and create a dedicated IAM Admin user for daily work.
3. Turn on **AWS Budgets** billing alerts (even with flexible budget, alerts protect against misconfigurations).

---

## 2. Network (VPC)
1. Open **VPC → Create VPC** (choose *VPC and more*).
2. Create **2 Availability Zones** with:
   - **2 Public Subnets** (for ALB)
   - **2 Private Subnets** (for ECS tasks and RDS PostgreSQL)
   - **1 NAT Gateway** (so private ECS tasks can reach SES/Razorpay/ECR)

---

## 3. Database (Amazon RDS PostgreSQL — Multi-AZ)
1. Open **RDS → Create database → PostgreSQL**.
2. Choose **Production** template (**Multi-AZ DB instance**).
3. Place inside your **private subnets**, disable **Public access**.
4. Security group rule: allow port **`5432`** only from the **ECS service security group**.
5. Enable **automated backups** (7–30 days) and **deletion protection**.
6. Save the connection URL as `DATABASE_URL` in **AWS Secrets Manager**.
7. Run Prisma migrations from a bastion/one-off ECS task:
   ```bash
   npm run prisma:migrate:deploy --workspace=@erp/api
   ```

---

## 4. Private File Storage (Amazon S3)
1. Create a private bucket (e.g. `viora-erp-private-prod`) in `ap-south-1`.
2. Keep **Block all public access = ON**.
3. Enable **Default encryption (SSE-S3 or SSE-KMS)** and **Versioning**.
4. Attach an IAM policy to your **ECS Task Role** granting only `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` on `arn:aws:s3:::viora-erp-private-prod/*`.

> **Note:** Before cutting over production uploads to S3, wire the `@aws-sdk/client-s3` storage adapter in `apps/api/src/common/storage/` so ECS tasks store uploads permanently in S3 instead of local container disk.

---

## 5. Secrets Manager
Create a secret in **AWS Secrets Manager** (region `ap-south-1`) containing:
- `NODE_ENV=production`
- `PORT=4000`
- `API_PREFIX=api/v1`
- `DATABASE_URL` (RDS PostgreSQL endpoint)
- `DIRECT_URL` (RDS PostgreSQL endpoint)
- `JWT_ACCESS_SECRET` (random 64-char string)
- `JWT_REFRESH_SECRET` (random 64-char string)
- `BOOTSTRAP_SECRET` (random 32+ char string)
- `CORS_ORIGIN` (`https://app.yourdomain.com`)
- `PUBLIC_APP_URL` (`https://app.yourdomain.com`)
- `STORAGE_PROVIDER=s3`
- `STORAGE_REGION=ap-south-1`
- `STORAGE_BUCKET=viora-erp-private-prod`
- `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (from Amazon SES)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (if online payments enabled)

---

## 6. Container Registry & Backend (ECR + ECS Fargate + ALB)
1. **Amazon ECR:** Create private repository **`viora-erp-api`** in `ap-south-1`.
2. **ACM Certificate:** Request a public SSL certificate for **`api.yourdomain.com`** and validate via Route 53 DNS.
3. **Application Load Balancer (ALB):**
   - Place in **public subnets**.
   - HTTPS (`443`) listener with your ACM certificate → Target Group (IP mode, port **`4000`**, health check path **`/api/v1/health`**).
   - HTTP (`80`) redirects to HTTPS (`443`).
4. **Amazon ECS Cluster & Fargate Service:**
   - Cluster name: **`viora-erp-cluster`**
   - Service name: **`viora-erp-api-service`**
   - Container name: **`viora-erp-api`**, port **`4000`**, initial CPU `1 vCPU` / Memory `2 GB` (`desired count: 2` for zero-downtime HA).
   - Inject env variables from **AWS Secrets Manager**.
   - Enable **CloudWatch Logs** (`/ecs/viora-erp-api`).
5. **GitHub Actions OIDC:**
   - Create an IAM Role trusting GitHub Actions for `kbhumika204-ctrl/VIORA-ERP` with ECR push + `ecs:UpdateService` permissions.
   - Save its ARN in GitHub repository secret **`AWS_DEPLOY_ROLE_ARN`**.
   - Pushing changes under `apps/api/**` or `packages/shared/**` to `main` triggers [deploy-aws-api.yml](../.github/workflows/deploy-aws-api.yml).

---

## 7. Frontend (AWS Amplify Hosting)
1. Open **AWS Amplify → Create new app → GitHub**.
2. Connect `kbhumika204-ctrl/VIORA-ERP` branch **`main`**.
3. Amplify automatically detects **`amplify.yml`** at the repo root (configured for `apps/web` Next.js 16 SSR).
4. Set environment variables in **Amplify → Hosting → Environment variables**:
   - `INTERNAL_API_ORIGIN=https://api.yourdomain.com` *(used by `next.config.ts` to proxy `/api/v1/*` to your ALB)*
   - `NEXT_PUBLIC_SITE_URL=https://app.yourdomain.com` *(used by `robots.ts`, `sitemap.ts`, canonical URLs, and JSON-LD)*
   - `NEXT_PUBLIC_APP_NAME=Computer Institute ERP`
   - *(Optional)* `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=<your-gsc-token>`
5. Add your custom domain **`app.yourdomain.com`** in Amplify (HTTPS managed automatically).

---

## 8. Cutover Verification Checklist
- [ ] `https://api.yourdomain.com/api/v1/health` returns `database.connected: true`.
- [ ] Login / Student signup works from mobile & desktop.
- [ ] Bulk enroll (`Select All`) & bulk certificate generation (`Select All`) work cleanly.
- [ ] Receipt / certificate / student photo uploads persist across an ECS redeployment (after S3 adapter is enabled).
- [ ] SES test email delivers properly for fee reminders / issued certificates.
- [ ] CloudWatch alarms configured for 5xx error rate and RDS CPU/storage.
