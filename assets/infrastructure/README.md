# Infrastructure diagram assets

The five diagrams referenced from `docs/INFRASTRUCTURE.md` are **not generated yet**.
This file holds everything needed to produce them: exact filenames, pixel sizes, the
label set taken from the Terraform, and a ready-to-paste prompt for each one.

## How to use this file

1. Pick an image model that renders text accurately (diagram labels are dense).
2. Copy the prompt block for the image you want and paste it in as-is.
3. Ask for the exact size listed. If the tool only accepts ratios, use the ratio in
   brackets and resize or pad to the exact pixels afterwards.
4. Save with the exact filename in this folder (`assets/infrastructure/`).
5. Add the image under the matching Mermaid block in `docs/INFRASTRUCTURE.md`.

## Shared style rules (all five images)

Use these in every prompt so the set looks like one family:

- Light background `#F8FAFC`, flat vector style, rounded cards, thin crisp connectors.
- Recognizable AWS architecture icons for AWS services. Brand-neutral service icons for
  Neon, Cloudflare, Upstash, Stripe, and AI providers.
- Short labels and icon captions only. **No paragraphs, no sentences, no legend text,
  no watermark, no explanation blocks.** The diagram should read as a design, not a doc.
- AWS orange `#FF9900` for AWS services. Teal for Neon, blue for Cloudflare R2, green for
  Upstash QStash, purple for AI providers, indigo for Stripe, gray for the browser.
- Balanced spacing, high contrast, straight horizontal/vertical routing, arrowheads on
  every connector, text large enough to read at 50% zoom.
- Spell every label exactly as written below.

## Label key (must match the Terraform)

| Value | Label |
| --- | --- |
| Region | `us-east-2` |
| VPC | `10.0.0.0/16` |
| Public subnets | `10.0.1.0/24`, `10.0.2.0/24` |
| Private subnets | `10.0.101.0/24`, `10.0.102.0/24` |
| Availability Zones | `us-east-2a`, `us-east-2b` |
| Services | web `:3000`, API `:4000`, worker `:4001` |
| Load balancer | ALB, HTTPS `443` |
| Domains | `recreate.openschools.app`, `api.recreate.openschools.app` |

---

## 01 — Multi-cloud overview

- **File:** `01-multi-cloud-overview.png`
- **Size:** 2000 × 1200 (ratio 5:3)
- **Shows:** everything Recreate runs on — the AWS core plus the managed services it calls.
- **Layout:** browser on the left, a large amber-bordered AWS container in the middle,
  external service cards stacked on the right, dashed management arrows along the bottom.

**Prompt**

```text
Professional multi-cloud architecture diagram for a SaaS called Recreate. Wide 5:3
landscape, light background #F8FAFC, flat vector style, rounded cards, thin crisp
connectors, AWS orange (#FF9900) accents, recognizable AWS architecture icons. Only short
labels, no paragraphs, no legend text, no watermark.

Title at top left: "Recreate — Multi-Cloud Architecture".

Left side: a browser/user icon card labeled "Browser".

Center: a large rounded container with an amber border labeled "AWS — us-east-2". Inside
place recognizable AWS icons:
- Route 53 card labeled "Route 53" with two short rows: "recreate.openschools.app" and
  "api.recreate.openschools.app".
- Application Load Balancer icon labeled "ALB · HTTPS 443".
- Three ECS Fargate service cards in a row: "web :3000", "API :4000", "worker :4001",
  grouped under a subtle label "ECS Fargate · private subnets".
- Small AWS icons for "ECR", "Secrets Manager", "CloudWatch", and two "NAT Gateway"
  icons labeled "NAT A" and "NAT B".

Right side: separate clean cards with brand-neutral icons for:
"Neon PostgreSQL + Auth", "Cloudflare R2", "Upstash QStash", "fal.ai / KIE AI", "Stripe".

Arrows with short labels:
Browser → Route 53 "DNS"
Route 53 → ALB "A alias"
ALB → web "web host", ALB → API "api host", ALB → worker "webhooks"
web → Neon "auth"
API → Neon "Prisma"
worker → Neon "state"
API → R2 "presign"
worker → R2 "upload"
API → Stripe "billing"
worker → QStash "publish"
QStash → ALB "callback"
worker → AI "submit/poll"
AI → ALB "webhook"

Dashed management arrows:
ECR → web, API, worker "image pull"
Secrets Manager → API, worker "secrets"
web, API, worker → CloudWatch "logs"
API and worker → NAT → external services "outbound HTTPS"

Use AWS orange for AWS services, teal for Neon, blue for Cloudflare, green for Upstash,
purple for AI, indigo for Stripe. Balanced spacing, high contrast, professional
documentation style. Render all text clearly and correctly.
```

---

## 02 — Request lifecycle

- **File:** `02-request-lifecycle.png`
- **Size:** 2200 × 1200 (ratio 11:6)
- **Shows:** one HTTPS request from the browser through DNS, the ALB, the VPC, an ECS task,
  out to an external service and back. Includes the ALB routing rules and the two AZs.
- **Layout:** three horizontal bands — edge (browser + Route 53), AWS (IGW, ALB, two AZ
  columns with public/private subnets and ECS tasks), and external managed services.

**Prompt**

```text
Professional cloud request-flow diagram for a SaaS called Recreate. Wide landscape, light
background #F8FAFC, flat vector style, rounded cards, thin numbered connectors, AWS orange
(#FF9900) accents, recognizable AWS architecture icons. Only short labels and numbered
steps, no paragraphs, no legend text, no watermark.

Title at top left: "Recreate — Request Lifecycle".

Top band: a browser/user icon labeled "Browser" and a Route 53 card with two short rows
"recreate.openschools.app" and "api.recreate.openschools.app". Arrow Browser → Route 53
"DNS".

Middle band: large amber-bordered container "AWS — us-east-2". At top an Internet Gateway
icon. Below it one wide Application Load Balancer bar labeled
"ALB · HTTPS 443 · public subnets · 2 AZs" with two ENI dots. Two Availability Zone columns
labeled "us-east-2a" and "us-east-2b". Each AZ has a public subnet and a private subnet.
Public subnet A "10.0.1.0/24" contains an ALB ENI and "NAT A + EIP". Public subnet B
"10.0.2.0/24" contains an ALB ENI and "NAT B + EIP". Private subnet A "10.0.101.0/24" and
private subnet B "10.0.102.0/24" each contain three ECS Fargate task cards: "web :3000",
"API :4000", "worker :4001". Label private subnets "no public IP". Highlight the AZ B path;
fade AZ A as "failover".

Bottom band: managed service cards "Neon PostgreSQL", "Cloudflare R2", "Upstash QStash",
"Stripe", "fal.ai / KIE AI".

Blue page-load path: Browser → Route 53 → ALB → web :3000 → response.
Green API path: Browser → Route 53 → ALB → API :4000 → private route table → NAT B →
Internet Gateway → Neon → response back.
Number the shared flow 1-10 with small circles:
1 DNS, 2 TLS 443, 3 enter VPC, 4 ALB rule, 5 target group, 6 HTTP to task, 7 task
processing, 8 private route to NAT, 9 NAT to external HTTPS, 10 response.

Small compact ALB rules card with four rows:
"api + /webhooks/qstash → worker"
"api + /webhooks/fal → worker"
"api + /api/v1/* → API"
"web host → web"

Dashed gray health-check arrows labeled "GET /" and "GET /api/v1/health".

Use AWS orange for AWS services, blue for page load, green for API/outbound, gray dashes for
health checks. Balanced spacing, high contrast, professional documentation style. Render all
text clearly and correctly.
```

---

## 03 — VPC network

- **File:** `03-vpc-network.png`
- **Size:** 2000 × 1300 (ratio 20:13)
- **Shows:** the inside of the VPC — two AZs, public and private subnets, routing, the ALB,
  ECS tasks, NAT, the optional VPC endpoints, and the security-group rules.
- **Layout:** VPC border around everything, one wide ALB bar across the top, two AZ columns,
  route-table and security-group inset cards in a bottom strip.

**Prompt**

```text
Professional AWS VPC network diagram for a SaaS called Recreate. Wide landscape, light
background #F8FAFC, flat vector style, rounded boxes, AWS orange (#FF9900) accents,
recognizable AWS architecture icons. Only short labels, no paragraphs, no legend text, no
watermark.

Title at top left: "Recreate — VPC Network".

Top: an Internet cloud icon connected to an Internet Gateway icon on the border of a large
VPC container labeled "VPC 10.0.0.0/16". Small badges: "DNS hostnames ON" and "DNS support ON".

Inside the VPC: two Availability Zone columns labeled "us-east-2a" and "us-east-2b".

Each AZ has a public subnet at the top and a private subnet below.
Public subnet A: "10.0.1.0/24", with an ALB ENI and "NAT A + EIP". Label "0.0.0.0/0 → IGW".
Public subnet B: "10.0.2.0/24", with an ALB ENI and "NAT B + EIP". Label "0.0.0.0/0 → IGW".
Private subnet A: "10.0.101.0/24", with three ECS Fargate task cards "web :3000", "API :4000",
"worker :4001". Label "no public IP" and "0.0.0.0/0 → NAT A".
Private subnet B: "10.0.102.0/24", with the same three task cards. Label "no public IP" and
"0.0.0.0/0 → NAT B".

Above the two AZs, one wide Application Load Balancer bar labeled
"ALB · internet-facing · HTTPS 443" with two ENI dots into public subnet A and public subnet B,
plus "spans both AZs".

Solid arrows:
Internet → IGW
IGW → public subnets
ALB ENIs → private tasks "HTTP 3000/4000/4001"
private subnets → same-AZ NAT "outbound"
NAT A/B → IGW "source NAT"

Dashed teal box across the private subnets: "VPC interface endpoints (optional)" with chips
"ECR API", "ECR DKR", "Secrets Manager", "CloudWatch Logs". Small note
"enable_vpc_endpoints = false".

Small inset cards with only labels:
"Public route table · 0.0.0.0/0 → IGW"
"Private route table A · 0.0.0.0/0 → NAT A"
"Private route table B · 0.0.0.0/0 → NAT B"
"ALB SG · 443 from 0.0.0.0/0"
"ECS SG · ingress from ALB SG"
"VPCE SG · 443 from private CIDRs"

Use light blue public subnets, light green private subnets, amber VPC border, orange ALB,
violet NAT icons, warm orange ECS task cards, teal dashed endpoints. Balanced spacing, high
contrast, professional documentation style. Render all text clearly and correctly.
```

---

## 04 — Deployment flow

- **File:** `04-deployment-flow.png`
- **Size:** 2200 × 900 (ratio 22:9)
- **Shows:** the CI/CD path — Git push through OIDC into AWS, image build, ECR, migrations,
  ECS rolling deploy, smoke checks, with the circuit-breaker rollback.
- **Layout:** a single left-to-right lane of eight stage cards with arrows, plus one curved
  rollback arrow underneath the last two stages.

**Prompt**

```text
Professional CI/CD deployment pipeline diagram for a SaaS called Recreate. Very wide
landscape, light background #F8FAFC, flat vector style, rounded cards, thin arrows, AWS
orange (#FF9900) and GitHub dark accents, recognizable AWS and GitHub icons. Only short
labels, no paragraphs, no legend text, no watermark.

Title at top left: "Recreate — Deployment Flow".

Horizontal left-to-right pipeline with eight stages:
1. "Git push" with a Git branch icon and "main" label.
2. "GitHub Actions" with the GitHub logo icon.
3. "OIDC" with an AWS IAM role shield icon labeled "AssumeRole".
4. "Docker build" with three small image badges labeled "web", "API", "worker".
5. "Amazon ECR" with the AWS ECR icon, label "immutable SHA tags".
6. "DB migration" with a database icon and "one-off ECS task", label
   "prisma migrate deploy".
7. "ECS deploy" with the AWS ECS icon and three service chips "web", "API", "worker",
   label "rolling update".
8. "Smoke checks" with a green check icon and labels "health", "auth", "generation".

Connect all stages with clean arrows. Add a small rollback arrow from "ECS deploy" back to
the previous task definition revision labeled "circuit breaker rollback".

Use AWS orange for AWS services, dark gray for GitHub, green for successful smoke checks,
blue for build artifacts. Balanced spacing, high contrast, professional documentation style.
Render all text clearly and correctly.
```

---

## 05 — Async generation

- **File:** `05-async-generation.png`
- **Size:** 2200 × 1100 (ratio 2:1)
- **Shows:** the queued generation job — API, database outbox, worker, QStash, AI provider,
  R2 upload, and the credit reserve/capture ledger.
- **Layout:** six vertical swimlanes (Browser, API, Neon DB, Worker, QStash, AI Provider)
  with a Cloudflare R2 card at the end, and 17 numbered horizontal steps.

**Prompt**

```text
Professional asynchronous job sequence diagram for a SaaS called Recreate. Wide 2:1
landscape, light background #F8FAFC, flat vector style, rounded cards, thin arrows, AWS
orange (#FF9900) accents, recognizable cloud service icons. Only short labels and numbered
steps, no paragraphs, no legend text, no watermark.

Title at top left: "Recreate — Async Generation".

Six vertical swimlanes with icons and short headers:
"Browser", "API", "Neon DB", "Worker", "QStash", "AI Provider", plus a "Cloudflare R2" card
at the end.

Numbered horizontal sequence:
1 Browser → API "POST /generations"
2 API → Neon "validate + reserve credits"
3 API → Neon "Generation QUEUED"
4 API → Neon "outbox event"
5 API → Browser "generation ID"
6 Worker → Neon "claim outbox"
7 Worker → QStash "publish job"
8 QStash → Worker "signed webhook"
9 Worker → AI "submit"
10 AI → Worker "request ID"
11 Worker → QStash "schedule poll"
12 QStash → Worker "poll"
13 Worker → AI "poll status"
14 AI → Worker "completed + output URL"
15 Worker → AI "download"
16 Worker → R2 "upload asset"
17 Worker → Neon "COMPLETED + capture credits"

Use short labels only. Color code: API orange, Neon teal, Worker amber, QStash green, AI
purple, R2 blue, Browser gray. Use arrows with clear direction and numbered circles. Add a
small credit ledger icon near the final "capture credits" step. Balanced spacing, high
contrast, professional documentation style. Render all text clearly and correctly.
```

---

## Wiring an image into the docs

`docs/INFRASTRUCTURE.md` keeps a Mermaid version of each diagram so the doc works without
images. Once a PNG exists, add it directly under the matching Mermaid block. Paths in that
file are relative to `docs/`, so use:

```markdown
![AWS multi-cloud topology for Recreate](../assets/infrastructure/01-multi-cloud-overview.png)
```
