# Fintech Platform — AWS Cloud Infrastructure with Terraform

![Terraform](https://img.shields.io/badge/Terraform-%235835CC.svg?style=for-the-badge&logo=terraform&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-%23FF9900.svg?style=for-the-badge&logo=amazon-aws&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-%232496ED.svg?style=for-the-badge&logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-%232088FF.svg?style=for-the-badge&logo=github-actions&logoColor=white)
![License](https://img.shields.io/github/license/Oluwa-feranmi/Fintech-Platform?style=for-the-badge)

A cloud-native, microservices-based fintech platform built to demonstrate production-style **Infrastructure as Code** on AWS. The entire environment — networking, compute, database, load balancing, and static hosting — is provisioned with modular Terraform and shipped via an automated CI/CD pipeline.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [AWS Services Used](#aws-services-used)
- [Architecture](#architecture)
- [Repository Structure](#repository-structure)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Deployment Guide](#deployment-guide)
- [Terraform Outputs](#terraform-outputs)
- [CI/CD Pipeline](#cicd-pipeline)
- [Security](#security)
- [Cost Considerations](#cost-considerations)
- [Known Limitations](#known-limitations)
- [Future Improvements](#future-improvements)
- [Screenshots](#screenshots)
- [Why This Project Matters](#why-this-project-matters)
- [License](#license)

---

## Overview

**Fintech Platform** is a personal cloud-engineering project that simulates a real-world financial services backend: a **transaction ledger**, a **fraud-check service**, and a **wallet/balance service**, each running as an independent containerized microservice behind a shared Application Load Balancer, backed by a private PostgreSQL database, with a React single-page dashboard served from S3.

**Why this was built**

- To practice designing and provisioning a multi-tier AWS environment (network → security → data → compute → edge) using **modular, reusable Terraform**, rather than one large monolithic configuration.
- To practice a microservices pattern on **ECS Fargate** with path-based routing through a single ALB, instead of one large backend.
- To build a complete, working **CI/CD pipeline** (GitHub Actions) that builds containers, pushes them to a registry, provisions infrastructure, and deploys a frontend — end to end, on every push.

**Why Terraform / Infrastructure as Code**

Every resource in this project — VPC, subnets, routing, security groups, IAM roles, the ALB and its target groups, the RDS instance, the ECS cluster/services, and the S3 static site — is defined declaratively in version-controlled `.tf` files. This means the entire environment is:

- **Reproducible** — the same configuration can recreate the environment in any AWS account/region.
- **Auditable** — every infrastructure change is a reviewable diff (`terraform plan`) before it's applied.
- **Disposable** — the whole stack can be torn down with `terraform destroy` (or the included one-click GitHub Actions workflow) to avoid ongoing cost.

**High-level architecture**

A public Application Load Balancer routes traffic by path to three ECS Fargate services (transaction, fraud, wallet), each of which talks to a single private RDS PostgreSQL instance. The React frontend is compiled and synced to a public S3 static website bucket, and calls the ALB's public endpoint for data. See the [Architecture](#architecture) section for the full diagram.

---

## Features

- **Modular Terraform architecture** — six independent modules (`network`, `security`, `database`, `compute`, `app`, `frontend`) composed together in a single `dev` environment root module.
- **Three independently deployed microservices** (transaction, fraud, wallet), each with its own Docker image, ECS task definition, ECS service, and ALB target group.
- **Path-based API routing** at the load balancer — `/api/fraud*` and `/fraud/*` route to the fraud service, `/api/wallet*` and `/wallet/*` route to the wallet service, and everything else falls through to the transaction service.
- **Private, isolated data tier** — RDS PostgreSQL lives in private subnets with no public accessibility, reachable only from the ECS security group on port 5432.
- **Defense-in-depth security groups** — traffic is only allowed to flow Internet → ALB → ECS → RDS; nothing can reach the database or the containers directly from the internet.
- **Serverless container hosting** — all three services run on **Fargate**, so there are no EC2 instances to patch or manage.
- **Static React dashboard on S3** — built with Vite, deployed as a public static website with SPA-style fallback routing.
- **Fully automated CI/CD** — a single GitHub Actions workflow builds and pushes all three Docker images, applies the Terraform configuration, and syncs the compiled frontend to S3 on every push to `main`.
- **One-click teardown** — a separate, manually-triggered GitHub Actions workflow runs `terraform destroy` to cleanly remove all billable resources.

---

## AWS Services Used

Only services with resources actually declared in `terraform/` are listed below.

| Service | Terraform Resource(s) | Purpose |
|---|---|---|
| **Amazon VPC** | `aws_vpc`, `aws_subnet`, `aws_internet_gateway`, `aws_route_table` | Provides an isolated network with 2 public and 2 private subnets across two Availability Zones. |
| **Amazon EC2 Security Groups** | `aws_security_group` (×3: ALB, ECS, DB) | Enforces least-privilege network access between tiers (Internet → ALB → ECS → RDS only). |
| **AWS IAM** | `aws_iam_role`, `aws_iam_role_policy_attachment` | Grants the ECS task execution role permission to pull container images and write logs via the AWS-managed `AmazonECSTaskExecutionRolePolicy`. |
| **Amazon RDS (PostgreSQL)** | `aws_db_instance`, `aws_db_subnet_group` | Hosts the platform's relational data (`db.t3.micro`, single-AZ) in a private subnet. |
| **Elastic Load Balancing (ALB)** | `aws_lb`, `aws_lb_target_group` (×3), `aws_lb_listener`, `aws_lb_listener_rule` (×2) | Publicly-facing Application Load Balancer that health-checks and routes HTTP traffic to the three microservices by path. |
| **Amazon ECS (Fargate)** | `aws_ecs_cluster`, `aws_ecs_task_definition` (×3), `aws_ecs_service` (×3) | Runs the transaction, fraud, and wallet containers serverlessly, with no EC2 instances to manage. |
| **Amazon S3** | `aws_s3_bucket`, `aws_s3_bucket_website_configuration`, `aws_s3_bucket_public_access_block`, `aws_s3_bucket_policy` | Hosts the compiled React frontend as a public static website. |

> Not present in this repo (and intentionally not claimed): Route 53, CloudFront, ACM/HTTPS, CloudWatch alarms, Auto Scaling, WAF, KMS, or a Terraform remote backend. See [Future Improvements](#future-improvements).

---

## Architecture

```mermaid
flowchart LR
    User(("Internet User"))

    subgraph AWS["AWS Cloud — eu-west-1"]
        subgraph VPC["VPC 10.0.0.0/16"]
            subgraph Public["Public Subnets"]
                ALB["Application Load Balancer\n(port 80)"]
                TG1["Target Group: transaction"]
                TG2["Target Group: fraud"]
                TG3["Target Group: wallet"]
                ECS1["ECS Fargate Task\ntransaction-service :8080"]
                ECS2["ECS Fargate Task\nfraud-service :8080"]
                ECS3["ECS Fargate Task\nwallet-service :8080"]
            end
            subgraph Private["Private Subnets"]
                RDS[("RDS PostgreSQL 16\ndb.t3.micro")]
            end
        end
        S3["S3 Static Website\nReact Dashboard (Vite build)"]
        IAM["IAM Execution Role\nAmazonECSTaskExecutionRolePolicy"]
        ECR_SG["Security Groups\nalb-sg / ecs-sg / db-sg"]
    end

    User -- "1. Loads dashboard" --> S3
    User -- "2. Browser calls API" --> ALB
    ALB -- "default" --> TG1 --> ECS1
    ALB -- "/api/fraud*, /fraud/*" --> TG2 --> ECS2
    ALB -- "/api/wallet*, /wallet/*" --> TG3 --> ECS3
    ECS1 -- "5432/tcp" --> RDS
    ECS2 -- "5432/tcp" --> RDS
    ECS3 -- "5432/tcp" --> RDS
    IAM -. "grants pull/log permissions" .-> ECS1
    IAM -. "grants pull/log permissions" .-> ECS2
    IAM -. "grants pull/log permissions" .-> ECS3
```

**Editable diagram:** an equivalent [diagrams.net / draw.io](https://app.diagrams.net) file is provided at [`assets/architecture.drawio.xml`](assets/architecture.drawio.xml) — import it and swap the placeholder shapes for the official AWS Architecture Icons (Resources → More Shapes → Networking → AWS) to produce a recruiter-facing PNG/SVG export.

### Traffic flow

1. A user's browser loads the React dashboard from the **S3 static website** endpoint.
2. The dashboard calls the **ALB's public DNS name** over HTTP.
3. The ALB's single listener on port 80 evaluates path-based rules: `/api/fraud*` / `/fraud/*` → fraud target group, `/api/wallet*` / `/wallet/*` → wallet target group, everything else → transaction target group (default action).
4. Each target group forwards to its ECS Fargate service, running in a public subnet with a public IP but locked down by the `ecs` security group to only accept traffic from the `alb` security group.
5. Each service connects to the single private RDS PostgreSQL instance on port 5432; the `db` security group only accepts inbound traffic from the `ecs` security group.

---

## Repository Structure

```
Fintech-Platform/
│
├── .github/
│   └── workflows/
│       ├── deploy.yml            # CI/CD: build images → deploy infra → sync frontend
│       └── destroy.yml           # Manual one-click teardown
│
├── frontend/
│   └── react-app/
│       ├── src/
│       │   ├── App.jsx           # Dashboard UI, polls ALB health endpoint
│       │   └── main.jsx          # React entry point
│       ├── index.html
│       ├── vite.config.js
│       └── package.json
│
├── services/
│   ├── backend/                  # Standalone API (not currently wired into Terraform/CI)
│   │   ├── server.js
│   │   ├── Dockerfile
│   │   └── package.json
│   ├── transaction-service/      # Deployed — ECS Fargate service
│   │   ├── server.js
│   │   ├── Dockerfile
│   │   └── package.json
│   ├── fraud-service/            # Deployed — ECS Fargate service
│   │   ├── server.js
│   │   ├── Dockerfile
│   │   └── package.json
│   └── wallet-service/           # Deployed — ECS Fargate service
│       ├── server.js
│       ├── Dockerfile
│       └── package.json
│
├── terraform/
│   ├── environments/
│   │   └── dev/
│   │       ├── main.tf           # Root module — wires all 6 modules together
│   │       ├── variables.tf      # aws_region, db_password, docker_username
│   │       ├── outputs.tf        # ALB URL + S3 website URL
│   │       └── backend.tf        # (currently empty — see Security section)
│   └── modules/
│       ├── network/               # VPC, subnets, IGW, route table
│       ├── security/               # 3 security groups + ECS execution IAM role
│       ├── database/               # RDS PostgreSQL + DB subnet group
│       ├── compute/               # ECS cluster, ALB, target groups, listener rules
│       ├── app/                    # ECS task definitions + services (transaction/fraud/wallet)
│       └── frontend/               # S3 static website bucket + public read policy
│
├── .gitignore
├── LICENSE
└── README.md
```

> `services/backend` exists in the repo but currently has **no** matching Terraform resources or CI build/deploy step — it is not part of the live deployment. See [Known Limitations](#known-limitations).

---

## Prerequisites

| Requirement | Notes |
|---|---|
| **AWS Account** | With permissions to create VPC, IAM, RDS, ECS, ELB, and S3 resources. |
| **AWS CLI** | v2, configured with credentials (`aws configure`) — only needed for local runs; CI uses repository secrets. |
| **Terraform** | `~> 1.5.0` (pinned in the GitHub Actions workflow via `hashicorp/setup-terraform@v3`). |
| **Docker** | Required to build and push the three microservice images. |
| **Node.js** | v22 (as used in CI) for building the React frontend and running services locally. |
| **DockerHub account** | Images are pushed to `docker.io/<DOCKERHUB_USERNAME>/<service>:v1`. |
| **Git** | To clone the repository. |
| **GitHub repository secrets** | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `DB_PASSWORD` — required for the CI/CD workflow to run. |
| **Region** | Deployed to `eu-west-1` (Ireland) by default — configurable via the `aws_region` variable. |

---

## Installation

```bash
# 1. Clone the repository
git clone https://github.com/Oluwa-feranmi/Fintech-Platform.git
cd Fintech-Platform

# 2. Install frontend dependencies
cd frontend/react-app
npm install
cd ../..

# 3. Install each microservice's dependencies
for svc in transaction-service fraud-service wallet-service; do
  (cd services/$svc && npm install)
done
```

---

## Configuration

### `terraform/environments/dev/variables.tf`

| Variable | Type | Default | Description |
|---|---|---|---|
| `aws_region` | `string` | `eu-west-1` | AWS region for all resources. |
| `db_password` | `string` (sensitive) | — | RDS master password — must be supplied via `-var` or a `.tfvars` file, **never** committed. |
| `docker_username` | `string` | — | DockerHub username, used to build image URIs (`<username>/<service>:v1`) and as part of the S3 bucket name. |

### Supplying variables locally

Create a `terraform.tfvars` file (already excluded via `.gitignore` conventions — see [Security](#security)) inside `terraform/environments/dev/`:

```hcl
db_password     = "replace-with-a-strong-password"
docker_username = "your-dockerhub-username"
```

### Remote backend (`backend.tf`)

The `backend.tf` file is currently **empty**, meaning Terraform defaults to storing state **locally**. See [Security](#security) for why this matters and how to fix it.

### Provider & credentials

The AWS provider is configured in `terraform/environments/dev/main.tf` with only `region = var.aws_region`; credentials are resolved from the standard AWS credential chain (environment variables / `aws configure` locally, or the `aws-actions/configure-aws-credentials` GitHub Action in CI).

---

## Deployment Guide

### Option A — Automated (recommended)

Push to `main`. The `deploy.yml` GitHub Actions workflow will:
1. Build and push all three microservice Docker images to DockerHub.
2. Run `terraform init` and `terraform validate` as a pre-flight check.
3. Run `terraform apply -auto-approve` to provision/update the AWS infrastructure.
4. Extract the ALB URL and S3 bucket name from Terraform outputs.
5. Build the React app with `REACT_APP_API_URL` pointed at the fresh ALB endpoint.
6. Sync the built frontend to the S3 bucket with `aws s3 sync`.

### Option B — Manual, from your machine

```bash
cd terraform/environments/dev

# Initialize providers and modules
terraform init

# Check formatting is consistent
terraform fmt -recursive

# Validate the configuration syntactically
terraform validate

# Preview exactly what will be created/changed/destroyed
terraform plan \
  -var="db_password=<your-db-password>" \
  -var="docker_username=<your-dockerhub-username>"

# Apply the plan and provision real AWS resources
terraform apply \
  -var="db_password=<your-db-password>" \
  -var="docker_username=<your-dockerhub-username>"
```

| Command | What it does |
|---|---|
| `terraform init` | Downloads the AWS provider and initializes the 6 child modules. |
| `terraform fmt` | Auto-formats `.tf` files to canonical style. |
| `terraform validate` | Checks configuration syntax and internal consistency (no AWS calls). |
| `terraform plan` | Shows a dry-run diff of what would change, without applying it. |
| `terraform apply` | Provisions/updates the real infrastructure in your AWS account. |
| `terraform destroy` | Tears down every resource this configuration created. |

### Tearing everything down

```bash
cd terraform/environments/dev
terraform destroy \
  -var="db_password=<your-db-password>" \
  -var="docker_username=<your-dockerhub-username>"
```

Or trigger the **"Secure Infrastructure Teardown"** workflow manually from the GitHub Actions tab (`workflow_dispatch`).

---

## Terraform Outputs

| Output | Source | Description |
|---|---|---|
| `backend_api_gateway_url` | `module.compute.alb_dns_name` | The public HTTP endpoint of the Application Load Balancer — the entry point for all three APIs. |
| `live_web_ui_url` | `module.frontend.website_url` | The public S3 static website URL serving the React dashboard. |

---

## CI/CD Pipeline

Two workflows live in `.github/workflows/`:

- **`deploy.yml`** — triggered on every push to `main`. Builds and publishes Docker images, applies Terraform, and deploys the frontend, in that order (images are published *before* Terraform runs so the ECS services have something to pull).
- **`destroy.yml`** — triggered manually (`workflow_dispatch`) to tear down all infrastructure on demand, avoiding idle AWS spend.

---

## Security

This section documents what the current configuration actually does, plus what should change before this pattern is used for anything beyond a personal sandbox project.

**In place today:**
- Network segmentation — RDS sits in private subnets with `publicly_accessible = false`.
- Security-group chaining — the database only accepts traffic from the ECS security group; ECS only accepts traffic from the ALB security group; only the ALB accepts traffic from the public internet.
- IAM least-privilege for task execution — the ECS execution role uses the AWS-managed `AmazonECSTaskExecutionRolePolicy` rather than a broad custom policy.
- Secrets are passed into Terraform via `-var` from GitHub Actions **repository secrets**, not hardcoded in `.tf` files.
- `.gitignore` correctly excludes `.env` files, `*.tfstate`, and `.terraform/`.

**⚠️ Needs attention before this goes further:**
- **Terraform state files were previously committed to this repository** (`terraform/environments/dev/terraform.tfstate` and its `.backup` files), exposing the AWS Account ID and resource ARNs. They have since been removed from the current snapshot, but **remain visible in git history** until it is rewritten. Recommended fix: rewrite history with `git filter-repo` or BFG Repo-Cleaner and force-push (a plain `git rm` only removes the files going forward, not from prior commits), rotate any credentials that may have been exposed, and migrate to a **remote backend** (S3 + DynamoDB lock table) so state is never committed to version control again.
- **A hardcoded shared-secret token** (`x-platform-token`) is present as a literal string in `transaction-service`, `fraud-service`, and `wallet-service` source code. Treat it as compromised and move it to a secret/environment variable.
- **No table/schema migration** exists for the RDS database, so `SELECT * FROM transactions` will fail against a fresh instance until a migration step is added.
- `services/backend` reads an `API_KEY` environment variable that is never set anywhere (not in the ECS task definition, not as a GitHub secret) — if this service is ever deployed, its auth middleware will reject every request.
- HTTP only, no TLS — the ALB listener is HTTP on port 80 with no ACM certificate/HTTPS listener, and the S3 site is also HTTP-only. Fine for a personal sandbox; not appropriate beyond that.
- No AWS WAF in front of the ALB, and no rate limiting.

---

## Cost Considerations

None of this deployment is free — it uses billable AWS resources. Approximate ongoing costs at the time of writing (region `eu-west-1`, prices change — check the [AWS Pricing Calculator](https://calculator.aws) for current figures):

| Resource | Free Tier eligible? | Notes |
|---|---|---|
| RDS `db.t3.micro` (PostgreSQL, single-AZ) | Partially, for 12 months on new accounts (750 hrs/month) | Runs 24/7 unless stopped/destroyed — the single largest recurring cost after Free Tier expires. |
| Application Load Balancer | Not free-tier eligible | Billed hourly plus per-LCU — runs continuously while `terraform apply`'d. |
| ECS Fargate (×3 tasks, 0.25 vCPU / 0.5GB each) | Not free-tier eligible | Billed per vCPU/memory-second while tasks are running. |
| S3 static website | Free Tier covers 5GB storage + 20k GET/2k PUT requests/month | Negligible cost at this scale. |
| NAT Gateway | **Not used** in this configuration | Private subnets have no NAT Gateway/route to the internet — intentional cost saving, but means ECS tasks in private subnets (if ever moved there) couldn't reach the internet without one. |
| Data transfer | Minimal for a demo app | — |

**To avoid ongoing charges**, run `terraform destroy` (or trigger the `destroy.yml` workflow) when you're not actively demoing the project.

---

## Known Limitations

- `services/backend` is present in the repo but has no corresponding Terraform resources and is not built/pushed by the CI pipeline — it's currently dead code relative to the deployed system.
- No database migration/seed step, so the `transactions` table must be created manually before the API endpoints will return data.
- The frontend's health-check display reads a `database` field that only exists in `services/backend`'s response shape, not in the deployed `transaction-service`'s `/health` response — so the dashboard will show `undefined` for that field.
- No remote Terraform backend/state locking configured — state was previously committed to git (now removed from the current snapshot, but still present in git history until rewritten). See [Security](#security).

---

## Future Improvements

- [ ] Migrate Terraform state to an **S3 backend with DynamoDB state locking**.
- [ ] Add **HTTPS** via **ACM** + an HTTPS ALB listener, fronted by **Route 53** for a custom domain.
- [ ] Put **CloudFront** in front of the S3 bucket instead of serving the raw website endpoint.
- [ ] Add **CloudWatch** log groups, metrics, and alarms for the ECS services and the ALB.
- [ ] Add **ECS Service Auto Scaling** based on CPU/memory or request count.
- [ ] Move RDS credentials to **AWS Secrets Manager** instead of a plain Terraform variable.
- [ ] Add a database migration tool (e.g. `node-pg-migrate` or Flyway) and wire it into the CI pipeline.
- [ ] Add automated tests and a `terraform plan` step on pull requests (not just on push to `main`).
- [ ] Multi-environment support (`staging`, `prod`) using the existing module structure with different `environments/` roots.
- [ ] Either finish wiring `services/backend` into Terraform/CI, or remove it to keep the repo accurate.

---

## Screenshots

### Application Interface

![Application](assets/images/application-ui.png)

### Architecture Diagram

![Architecture](assets/images/architecture.png)

---

## Why This Project Matters

This project demonstrates hands-on experience with:

- **Modular Terraform design** — six composable modules wired together through a single root module, rather than one flat configuration.
- **Secure-by-default network design** — a three-tier security group chain enforcing that only the load balancer is internet-facing.
- **Container orchestration on ECS Fargate** — running multiple independent services behind one load balancer with path-based routing, with no EC2 servers to patch.
- **End-to-end CI/CD** — a single pipeline that builds containers, provisions cloud infrastructure, and deploys a frontend, triggered by a simple `git push`.
- **Honest infrastructure documentation** — the willingness to document real gaps (committed state files, a missing DB migration, an unused service folder) rather than presenting an idealized version of the project — itself a signal of engineering maturity.

---

## License

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for details.
