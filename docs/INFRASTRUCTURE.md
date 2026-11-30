# Infrastructure

This document describes how Recreate is deployed: the AWS network, compute, images, secrets,
logs, and the managed services that make up the multi-cloud architecture. It also walks through
a complete user request from the browser to the database and back.

The source of truth is the Terraform in [`infrastructure/aws`](../infrastructure/aws) and the
Dockerfiles in `apps/web`, `apps/api`, and `apps/worker`. Where this document describes a target
state rather than implemented state, it is marked **Gap** or **Planned**.

> **Status:** The AWS baseline is implemented in Terraform and the three applications have
> Dockerfiles. It is not a finished production deployment. There is no CI workflow, no remote
> Terraform state, no autoscaling, and several correctness gaps are listed in
> [Current gaps](#current-gaps). Do not run `terraform apply` against a real account without
> reading that section first.

## Contents

- [Multi-cloud responsibilities](#multi-cloud-responsibilities)
- [High-level topology](#high-level-topology)
- [End-to-end request lifecycle](#end-to-end-request-lifecycle)
- [Network design](#network-design)
- [DNS and TLS](#dns-and-tls)
- [Load balancing](#load-balancing)
- [Compute: ECS Fargate](#compute-ecs-fargate)
- [Container images: ECR](#container-images-ecr)
- [Configuration, secrets, and IAM](#configuration-secrets-and-iam)
- [Observability: CloudWatch](#observability-cloudwatch)
- [Deployment workflow](#deployment-workflow)
- [Failure behavior and high availability](#failure-behavior-and-high-availability)
- [Security boundaries](#security-boundaries)
- [Cost notes](#cost-notes)
- [Current gaps](#current-gaps)
- [Diagram assets](#diagram-assets)
- [Related documents](#related-documents)

## Multi-cloud responsibilities

Recreate deliberately splits responsibilities across providers instead of running everything in
one cloud. AWS owns the network and the runtime; the data, media, queue, AI, and billing layers
are managed services.

| Layer | Provider | What it owns | Configured by |
| --- | --- | --- | --- |
| DNS | AWS Route 53 | `recreate.openschools.app`, `api.recreate.openschools.app` | `route53.tf` |
| TLS certificate | AWS Certificate Manager | HTTPS certificate for the ALB | **Gap:** ARN passed in as `acm_certificate_arn`; no validation resource |
| Edge load balancing | AWS Application Load Balancer | HTTPS termination, host/path routing, health checks | `ecs.tf` |
| Network | AWS VPC | VPC, subnets, internet gateway, NAT, route tables, security groups | `networking.tf`, `security-groups.tf` |
| Compute | AWS ECS on Fargate | Web, API, and worker containers | `ecs.tf` |
| Container registry | AWS ECR | Immutable images for the three services | `ecr.tf` |
| Runtime secrets | AWS Secrets Manager | Secret containers injected into tasks | `secrets.tf` |
| Logs and alarms | AWS CloudWatch | Container logs, 5xx and resource alarms | `ecs.tf`, `cloudwatch.tf` |
| Database and auth | Neon | PostgreSQL, connection pooling, Neon Auth | External, reached over TLS |
| Media storage | Cloudflare R2 | Source uploads and generated videos | External, presigned URLs |
| Async jobs | Upstash QStash | Durable job delivery and signed callbacks | External, reached over HTTPS |
| AI video generation | fal.ai and KIE AI | Model execution | External provider APIs |
| Billing | Stripe | Checkout, subscriptions, webhooks | External API |

### Why this split

- **Neon** provides managed Postgres branching, pooling, and auth without operating a database.
- **R2** provides S3-compatible object storage without egress fees.
- **QStash** provides retries and signed delivery without running a broker.
- **AWS** provides a conventional, auditable network boundary, load balancer, container runtime,
  registry, secret store, and log pipeline.

The trade-off is more cross-provider configuration: CORS, webhook URLs, network egress, and
credential rotation all cross cloud boundaries.

## High-level topology

```mermaid
flowchart TB
    User["Browser"]

    subgraph AWS["AWS - us-east-2"]
        R53["Route 53<br/>web + api alias records"]
        ALB["Application Load Balancer<br/>public subnets - 2 AZs - HTTPS 443"]
        WEB["ECS Fargate: web<br/>private subnets - :3000"]
        API["ECS Fargate: API<br/>private subnets - :4000"]
        WK["ECS Fargate: worker<br/>private subnets - :4001"]
        ECR["Amazon ECR<br/>immutable images"]
        CW["CloudWatch<br/>logs + alarms"]
        SM["Secrets Manager<br/>secret containers"]
        NAT["NAT Gateway per AZ<br/>outbound only"]
    end

    subgraph MANAGED["Managed services outside AWS"]
        NEON[("Neon PostgreSQL<br/>+ Neon Auth")]
        R2[("Cloudflare R2")]
        QS["Upstash QStash"]
        AI["fal.ai / KIE AI"]
        STRIPE["Stripe"]
    end

    User -->|"DNS lookup"| R53
    R53 -->|"alias A record"| ALB
    ALB -->|"web host"| WEB
    ALB -->|"api host + /api/v1/*"| API
    ALB -->|"webhook paths"| WK

    WEB -->|"auth session"| NEON
    API -->|"Prisma + JWT verify"| NEON
    WK -->|"generation state"| NEON
    API -->|"presign / read"| R2
    WK -->|"download / upload"| R2
    API -->|"checkout + webhooks"| STRIPE
    WK -->|"publish jobs"| QS
    QS -->|"signed callback"| ALB
    WK -->|"submit / poll"| AI
    AI -->|"signed webhook"| ALB

    ECR -.->|"image pull"| WEB
    ECR -.->|"image pull"| API
    ECR -.->|"image pull"| WK
    SM -.->|"runtime secrets"| API
    SM -.->|"runtime secrets"| WK

    WEB --> CW
    API --> CW
    WK --> CW

    API --> NAT
    WK --> NAT
    NAT -->|"outbound HTTPS"| NEON
    NAT --> R2
    NAT --> QS
    NAT --> AI
    NAT --> STRIPE
```

The diagram is conceptual: the ALB is one resource with nodes in both public subnets, and ECS
tasks are spread across both private subnets by the ECS scheduler.

### Terraform layout

`infrastructure/aws` is a single root module with no child modules. State is local unless a
backend is configured.

| File | Contents |
| --- | --- |
| `versions.tf` | Terraform version and AWS provider constraint |
| `main.tf` | Placeholder comment; no resources |
| `variables.tf` | Region, CIDRs, AZs, domains, task sizing, desired counts, GitHub OIDC inputs |
| `networking.tf` | VPC, Internet Gateway, subnets, Elastic IPs, NAT Gateways, route tables, VPC endpoints |
| `security-groups.tf` | ALB, ECS task, and VPC endpoint security groups |
| `ecs.tf` | ECS cluster, log groups, ALB, listener and rules, target groups, task definitions, services, ACM variable |
| `ecr.tf` | Three immutable image repositories and lifecycle policies |
| `secrets.tf` | Secret containers and the secrets-read IAM policy |
| `iam.tf` | ECS execution role, ECS task role, GitHub Actions OIDC role and policy |
| `route53.tf` | Existing hosted zone lookup and two ALB alias records |
| `cloudwatch.tf` | ALB and ECS metric alarms |
| `outputs.tf` | VPC, ALB, ECR, and service outputs |
| `terraform.tfvars.example` | Example inputs; currently contains invalid `variable` blocks |

## End-to-end request lifecycle

This section follows a real request. The important correction to the intuitive sequence is that
the **VPC exists before the ALB**, and inbound traffic reaches the ALB inside the VPC's public
subnets. It does **not** pass through a NAT Gateway. NAT is only for outbound traffic from
private tasks.

### Phase 1: browser and DNS

1. A user opens `https://recreate.openschools.app`.
2. The browser resolves the hostname through public DNS.
3. Route 53 holds an **A alias record** for the web hostname. The alias points at the ALB, not at
   a fixed IP address.
4. Route 53 returns the ALB's current IP addresses. Because the record is an alias, AWS can
   change those addresses without the domain changing.
5. The browser opens a TCP connection to port `443`.

### Phase 2: TLS and entry into AWS

6. The connection enters AWS through the **Internet Gateway** attached to the VPC.
7. The ALB has elastic network interfaces in the **public subnets** in two Availability Zones.
   The browser reaches one of those interfaces.
8. The ALB presents the certificate supplied through `acm_certificate_arn` and terminates TLS.
   The certificate must cover both the web and API hostnames. The current single listener has no
   additional certificate attachments, so a certificate that covers only the web hostname will
   fail API TLS validation.
9. The ALB parses the HTTP request and adds forwarding headers such as `X-Forwarded-For` and
   `X-Forwarded-Proto`.

TLS terminates at the ALB. Traffic from the ALB to the containers is plain HTTP inside the VPC,
which is why the target groups use `protocol = "HTTP"`.

### Phase 3: listener rules and target selection

10. The single HTTPS listener evaluates rules in priority order.
11. The most specific rules match first: QStash webhook, then fal webhook, then general API
    routes, then the web catch-all.
12. The matching rule forwards to a target group.
13. The target group contains the private IP addresses of healthy ECS tasks, registered by ECS
    when tasks start.
14. If no rule matches, the listener's default action forwards to the API target group.

See [Load balancing](#load-balancing) for the exact rule table.

### Phase 4: VPC, Availability Zone, and subnet behavior

15. The ALB opens a new HTTP connection to the selected task's **private IP** on the container
    port.
16. The task runs in a **private subnet**. It has no public IP and no route to the internet
    except through a NAT Gateway.
17. The task's security group accepts traffic only from the ALB security group.
18. Because the ALB and the ECS service both span two AZs, the ALB can choose a healthy task in
    either AZ. A task in AZ A is reachable from an ALB node in AZ B over the VPC network; this is
    normal cross-AZ load balancing, not a public path.
19. The ECS scheduler places tasks across the private subnets. With `desired_count = 2`, a
    service normally gets one task per AZ, but placement is best effort unless capacity
    providers or spread constraints are configured explicitly.

### Phase 5: the web request

20. The **web** container receives the request on port `3000`.
21. Next.js renders the page. Server components may call the API during rendering; client
    components call it from the browser after hydration.
22. Next.js returns HTML, the React Server Component payload, and references to static assets.
23. Static assets are served by the same web container through the ALB. There is no CloudFront
    distribution in front of the ALB, so assets are not cached at an edge location.

### Phase 6: browser to API

24. The browser resolves `api.recreate.openschools.app`, which is another Route 53 alias record
    for the same ALB.
25. The request enters through the Internet Gateway and reaches an ALB node in a public subnet.
26. The API host plus `/api/v1/*` matches the API listener rule, so the request is forwarded to
    the API target group.
27. A healthy API task in a private subnet receives the request on port `4000`.
28. The API verifies the Neon Auth JWT, resolves or upserts the local `Profile`, and checks roles.
29. The API runs Prisma queries against Neon over TLS. This is outbound traffic, so it leaves the
    private subnet through the NAT Gateway in the same AZ.
30. The API returns JSON to the ALB, which returns it to the browser over the original TLS
    connection.

### Phase 7: outbound calls from private tasks

Private tasks need to reach services that are not in the VPC:

| Destination | Why |
| --- | --- |
| Neon | Prisma queries, migrations, auth verification |
| Cloudflare R2 | Presigned URL generation, uploads, downloads |
| Upstash QStash | Publish jobs |
| Stripe | Checkout sessions and webhook replies |
| fal.ai / KIE AI | Submit and poll generation jobs |

31. The task sends the packet to its private subnet's default route.
32. The private route table sends `0.0.0.0/0` to the **NAT Gateway in the same AZ**.
33. The NAT Gateway translates the private source address to its Elastic IP.
34. Traffic leaves through the Internet Gateway to the external service.
35. The response returns through the NAT Gateway to the original task.

Each AZ has its own NAT Gateway. If AZ A fails, tasks in AZ B keep outbound connectivity, and
traffic does not have to cross AZs for NAT.

If `enable_vpc_endpoints = true`, ECR, Secrets Manager, and CloudWatch Logs traffic uses
interface endpoints inside the VPC instead of the NAT Gateway. This reduces NAT data processing
cost but adds endpoint hourly cost.

### Phase 8: asynchronous generation

Video generation does not run inside the HTTP request. The durable path is:

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant API as API
    participant DB as Neon
    participant WK as Worker
    participant QS as QStash
    participant P as fal.ai / KIE AI
    participant R2 as Cloudflare R2

    B->>API: POST /api/v1/generations
    API->>DB: Validate template, price, and reference video
    API->>DB: Reserve credits + create Generation (QUEUED)
    API->>DB: Create outbox event
    API-->>B: Generation ID and status
    WK->>DB: Claim outbox event
    WK->>QS: Publish signed job
    QS->>WK: POST /api/v1/webhooks/qstash via ALB
    WK->>P: Submit generation
    P-->>WK: Provider request ID
    WK->>QS: Schedule poll job
    QS->>WK: Poll webhook
    WK->>P: Poll status
    P-->>WK: Completed + output URL (or fal webhook)
    WK->>P: Download output
    WK->>R2: Upload final asset
    WK->>DB: COMPLETED + capture or refund credits
```

**Current limitation:** the worker target group and the webhook listener rules exist, but the
worker ECS service is not attached to the worker target group in `ecs.tf`. Until that is fixed,
the ALB has no registered worker targets and the QStash/fal webhook path cannot work in AWS.

### Phase 9: response path

36. The ALB returns the response over the existing TLS connection.
37. The browser renders the result.
38. For generated media, the browser reads the object from Cloudflare R2 using the public URL or
    a presigned URL returned by the API.

### Complete request diagram

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant DNS as Route 53
    participant ALB as ALB in public subnets
    participant WEB as ECS web in private subnet
    participant API as ECS API in private subnet
    participant NAT as NAT Gateway
    participant EXT as Neon / R2 / Stripe / AI

    B->>DNS: Resolve recreate.openschools.app
    DNS-->>B: ALB alias addresses
    B->>ALB: TLS handshake on 443
    ALB->>ALB: Match host and path rule
    ALB->>WEB: HTTP :3000 to healthy target
    WEB-->>ALB: HTML and assets
    ALB-->>B: HTTPS response

    B->>ALB: API call on api host
    ALB->>API: HTTP :4000
    API->>API: Verify Neon Auth JWT
    API->>NAT: Outbound default route
    NAT->>EXT: HTTPS query
    EXT-->>NAT: Response
    NAT-->>API: Response
    API-->>ALB: JSON
    ALB-->>B: JSON over TLS
```

## Network design

The VPC is defined in `networking.tf` and uses a flat `/16` with four `/24` subnets.

| Resource | Value | Notes |
| --- | --- | --- |
| Region | `us-east-2` | `aws_region` default |
| VPC CIDR | `10.0.0.0/16` | DNS hostnames and DNS support enabled |
| Public subnet A | `10.0.1.0/24` | AZ index 0, auto-assign public IP |
| Public subnet B | `10.0.2.0/24` | AZ index 1, auto-assign public IP |
| Private subnet A | `10.0.101.0/24` | AZ index 0, no public IP |
| Private subnet B | `10.0.102.0/24` | AZ index 1, no public IP |
| Internet Gateway | One | Attached to the VPC |
| NAT Gateways | One per AZ | Each with an Elastic IP, placed in the public subnet |
| Public route table | One | `0.0.0.0/0` to the Internet Gateway |
| Private route tables | One per AZ | `0.0.0.0/0` to the NAT Gateway in the same AZ |

**Availability Zone naming gap:** `variables.tf` defaults `availability_zones` to
`["use2-az1", "use2-az2"]`. These are AZ **IDs**, while `aws_subnet.availability_zone` expects AZ
**names** such as `us-east-2a` and `us-east-2b`. Confirm this before the first apply; otherwise
subnet creation will fail or place resources unexpectedly.

### VPC diagram

```mermaid
flowchart TB
    Internet((Internet))

    subgraph VPC["VPC 10.0.0.0/16"]
        IGW["Internet Gateway"]

        subgraph AZA["Availability Zone A - us-east-2a"]
            PUBA["Public subnet<br/>10.0.1.0/24<br/>ALB node + NAT Gateway + EIP"]
            PRIVA["Private subnet<br/>10.0.101.0/24<br/>ECS tasks - no public IP"]
        end

        subgraph AZB["Availability Zone B - us-east-2b"]
            PUBB["Public subnet<br/>10.0.2.0/24<br/>ALB node + NAT Gateway + EIP"]
            PRIVB["Private subnet<br/>10.0.102.0/24<br/>ECS tasks - no public IP"]
        end
    end

    Internet --> IGW
    IGW --> PUBA
    IGW --> PUBB
    PUBA -->|"HTTP to target"| PRIVA
    PUBB -->|"HTTP to target"| PRIVB
    PRIVA -->|"outbound 0.0.0.0/0"| PUBA
    PRIVB -->|"outbound 0.0.0.0/0"| PUBB
```

### Routing

| Subnet | Route table | Default route | Purpose |
| --- | --- | --- | --- |
| Public A | Public route table | Internet Gateway | ALB nodes, NAT Gateway A |
| Public B | Public route table | Internet Gateway | ALB nodes, NAT Gateway B |
| Private A | Private route table A | NAT Gateway A | ECS tasks in AZ A |
| Private B | Private route table B | NAT Gateway B | ECS tasks in AZ B |

There is no route from the internet directly to a private subnet. There is also no VPC peering,
Transit Gateway, or VPN. All external access is public HTTPS through NAT.

### Security groups

| Security group | Ingress | Egress | Used by |
| --- | --- | --- | --- |
| `alb` | TCP 443 from `0.0.0.0/0` | All traffic | ALB |
| `ecs_tasks` | All traffic from the `alb` security group | All traffic | Web, API, worker tasks |
| `vpc_endpoint` | TCP 443 from both private subnet CIDRs | Default | Interface endpoints, when enabled |

The ECS ingress rule allows any protocol and port from the ALB security group, not only the
container ports. Tightening this to TCP 3000, 4000, and 4001 is a reasonable hardening step.

The private subnets have no inbound rule from the internet. Public exposure is limited to the
ALB on port 443.

### VPC endpoints

`enable_vpc_endpoints` defaults to `false`. When enabled, Terraform creates interface endpoints
for:

- `com.amazonaws.<region>.ecr.api`
- `com.amazonaws.<region>.ecr.dkr`
- `com.amazonaws.<region>.secretsmanager`
- `com.amazonaws.<region>.logs`

There is no S3 gateway endpoint. ECR image layers are stored in S3, so ECR pulls still need
either NAT or an S3 gateway endpoint even when the ECR interface endpoints are enabled.

## DNS and TLS

`route53.tf` uses an existing hosted zone:

```hcl
data "aws_route53_zone" "openschools" {
  name = "openschools.app"
}
```

It creates two A alias records:

| Record | Target | Purpose |
| --- | --- | --- |
| `recreate.openschools.app` | ALB | Web application |
| `api.recreate.openschools.app` | ALB | API, Stripe webhooks, QStash and fal callbacks |

Notes:

- The hosted zone must already exist. Terraform does not create it.
- The records are IPv4 only. There are no `AAAA` records.
- The ACM certificate is an input variable. Terraform does not request or validate it.
- The certificate must cover both hostnames. If it only covers the web hostname, API requests
  will fail TLS validation.
- `evaluate_target_health = true` lets Route 53 remove an unhealthy ALB from DNS, but the ALB
  itself is the health boundary for tasks.

## Load balancing

The ALB is internet-facing, spans both public subnets, and has deletion protection enabled.

### Listener

| Setting | Value |
| --- | --- |
| Port | `443` |
| Protocol | `HTTPS` |
| Certificate | `var.acm_certificate_arn` |
| SSL policy | `ELBSecurityPolicy-2016-08` |
| Default action | Forward to the API target group |

There is no port `80` listener and no HTTP-to-HTTPS redirect. Requests to `http://` will not be
served. Add a redirect listener if plain HTTP needs to work.

`ELBSecurityPolicy-2016-08` is an old policy. A modern policy such as
`ELBSecurityPolicy-TLS13-1-2-2021-06` is preferable for new deployments.

### Listener rules

Rules are evaluated by priority, lowest number first.

| Priority | Host | Path | Target group |
| --- | --- | --- | --- |
| 10 | `api.recreate.openschools.app` | `/api/v1/webhooks/qstash` | worker |
| 20 | `api.recreate.openschools.app` | `/api/v1/webhooks/fal` | worker |
| 30 | `api.recreate.openschools.app` | `/api/v1/*` | API |
| 40 | `recreate.openschools.app` | any | web |
| default | any unmatched host | any | API |

Because the QStash and fal rules require the API host, those callbacks must use the API domain,
for example:

```text
https://api.recreate.openschools.app/api/v1/webhooks/qstash
https://api.recreate.openschools.app/api/v1/webhooks/fal
```

### Target groups

| Target group | Port | Protocol | Health check | Attached service |
| --- | --- | --- | --- | --- |
| `prod-recreate-web-tg` | 3000 | HTTP | `GET /` every 30s, 200-399 | web |
| `prod-recreate-api-tg` | 4000 | HTTP | `GET /api/v1/health` every 30s, 200-399 | API |
| `prod-recreate-worker-tg` | 4001 | HTTP | `GET /api/v1/health` every 30s, 200-399 | **none** |

Health check settings are: 2 successful checks to become healthy, 3 failures to become
unhealthy, 5 second timeout, 30 second interval. Target group names shown assume the default
`environment = "prod"`.

The API health endpoint currently returns `ok` without checking the database, so it proves the
process is alive, not that it can serve traffic. A readiness check is a **Gap**.

## Compute: ECS Fargate

### Cluster and services

| Service | Task definition | Container port | Desired count | Subnets | Load balanced |
| --- | --- | --- | --- | --- | --- |
| web | `prod-recreate-web` | 3000 | 2 | both private | yes, web target group |
| API | `prod-recreate-api` | 4000 | 2 | both private | yes, API target group |
| worker | `prod-recreate-worker` | 4001 | 2 | both private | **no** |

All services use:

- `launch_type = "FARGATE"`
- `network_mode = "awsvpc"`, so each task gets its own ENI and private IP
- private subnets only
- the `ecs_tasks` security group
- the ECS deployment controller
- a deployment circuit breaker with rollback enabled
- a 60 second health check grace period

Task sizing defaults to `512` CPU units (0.5 vCPU) and `1024` MB memory for every service.

### Deployment behavior

ECS performs a rolling deployment with the default `minimum_healthy_percent = 100` and
`maximum_percent = 200`. New tasks must pass the target group health check before old tasks are
drained. If the circuit breaker trips, ECS rolls back to the previous task definition revision.

There is no autoscaling policy. Desired counts are fixed at 2 unless changed through Terraform
or the ECS API. There is also no ECS Exec, service discovery, or Container Insights.

### Task definitions

**API** receives:

- environment: `NODE_ENV=production`, `API_PORT=4000`, `WEB_ORIGIN=https://<web domain>`
- secrets: `DATABASE_URL`, `DIRECT_URL`, Neon Auth values, R2 values, QStash values, `FAL_KEY`,
  Stripe values
- logs: `/ecs/recreate/<environment>/api`

**Web** receives:

- environment: `NODE_ENV=production`, `PORT=3000`, `HOSTNAME=0.0.0.0`,
  `NEXT_TELEMETRY_DISABLED=1`
- no runtime secrets
- logs: `/ecs/recreate/<environment>/web`

**Worker** receives:

- environment: `NODE_ENV=production`, `WORKER_PORT=4001`
- secrets: database, R2, QStash, and `FAL_KEY`
- logs: `/ecs/recreate/<environment>/worker`

`NEXT_PUBLIC_*` values are build-time arguments baked into the web bundle by
`apps/web/Dockerfile`. They are public by design and are not runtime secrets.

## Container images: ECR

Terraform creates three repositories:

| Repository | Image | Tag mutability | Lifecycle |
| --- | --- | --- | --- |
| `recreate-web` | Next.js standalone server | IMMUTABLE | Keep last 20 tagged images |
| `recreate-api` | NestJS API | IMMUTABLE | Keep last 20 tagged images |
| `recreate-worker` | NestJS worker | IMMUTABLE | Keep last 20 tagged images |

All three Dockerfiles use a Turborepo prune stage, a dependency/build stage, and a runtime stage.
The API and worker runtime images install `ffmpeg` for media processing. The web image uses
Next.js standalone output.

**Tag gap:** the repositories are immutable, but all three task definitions reference
`:latest`. An immutable repository rejects a second push of the same tag, so `:latest` cannot be
updated after the first push. Production deployments must use unique tags, ideally the Git SHA,
and update the task definition to that tag.

`ecr_image_retention_days` exists as a variable but is not used; the lifecycle policy is count
based, not age based. The policy only expires tagged images, so untagged layers are not cleaned
up automatically.

## Configuration, secrets, and IAM

### Secrets Manager inventory

Terraform creates the secret **containers**. It does not write values. Populate them out of band
through the AWS console, CLI, or a deployment pipeline. Never put real values in `.tf` files,
`terraform.tfvars`, or this repository.

| Secret name | Consumed by | Purpose |
| --- | --- | --- |
| `<env>/recreate/database_url` | API, worker | Pooled Neon connection string |
| `<env>/recreate/direct_url` | API, worker | Direct Neon connection for migrations |
| `<env>/recreate/neon_auth_base_url` | API; web runtime needs it too | Neon Auth base URL |
| `<env>/recreate/neon_auth_cookie_secret` | API; web runtime needs it too | Neon Auth cookie signing |
| `<env>/recreate/r2_account_id` | API, worker | R2 account |
| `<env>/recreate/r2_access_key_id` | API, worker | R2 access key |
| `<env>/recreate/r2_secret_access_key` | API, worker | R2 secret key |
| `<env>/recreate/r2_public_bucket` | API, worker | Public bucket name |
| `<env>/recreate/r2_public_url` | API, worker | Public asset base URL |
| `<env>/recreate/qstash_url` | API, worker | QStash base URL |
| `<env>/recreate/qstash_token` | API, worker | QStash publish token |
| `<env>/recreate/qstash_current_signing_key` | API, worker | Webhook verification |
| `<env>/recreate/qstash_next_signing_key` | API, worker | Webhook key rotation |
| `<env>/recreate/qstash_callback_url` | API, worker | Public worker callback URL |
| `<env>/recreate/fal_key` | API, worker | fal.ai API key |
| `<env>/recreate/stripe_secret_key` | API | Stripe API key |
| `<env>/recreate/stripe_webhook_secret` | API | Stripe signature verification |

`<env>` defaults to `prod`.

### IAM roles

| Role | Assumed by | Permissions |
| --- | --- | --- |
| `<env>-recreate-ecs-task-execution-role` | ECS agent | `AmazonECSTaskExecutionRolePolicy`: pull from ECR, write CloudWatch Logs |
| `<env>-recreate-ecs-task-role` | Application code in the task | Secrets Manager read policy |
| `<env>-recreate-github-actions-deploy-role` | GitHub Actions via OIDC | ECR push, ECS register/update, `iam:PassRole` on the two task roles |

The GitHub role trusts:

```text
repo:<github_repository>:refs/heads/main
```

by default. It requires the GitHub OIDC provider to already exist in the account; Terraform
references it but does not create it.

**Secrets permission gap:** ECS retrieves `secrets` values with the **task execution role**, but
`secrets.tf` attaches the read policy to the **task role**. As written, tasks will fail at
startup with a `ResourceInitializationError` because the execution role cannot read Secrets
Manager. Attach the policy to the execution role, or attach it to both roles if application code
also calls Secrets Manager directly.

**Migration gap:** the GitHub deploy policy allows `ecs:RegisterTaskDefinition`,
`ecs:UpdateService`, and `ecs:ListTasks`, but not `ecs:RunTask`. Running migrations as a one-off
ECS task from CI needs `ecs:RunTask` and `iam:PassRole` for the task definition's roles.

### Required Terraform inputs

| Variable | Required | Default |
| --- | --- | --- |
| `acm_certificate_arn` | yes | none |
| `github_repository` | yes | none |
| `aws_region` | no | `us-east-2` |
| `environment` | no | `prod` |
| `web_domain` | no | `recreate.openschools.app` |
| `api_domain` | no | `api.recreate.openschools.app` |
| `enable_vpc_endpoints` | no | `false` |

**tfvars gap:** `terraform.tfvars.example` contains `variable` blocks instead of
`key = value` assignments. Copying it to `terraform.tfvars` will not work as intended. Replace it
with a real example:

```hcl
aws_region          = "us-east-2"
environment         = "prod"
web_domain          = "recreate.openschools.app"
api_domain          = "api.recreate.openschools.app"
github_repository   = "owner/repository"
acm_certificate_arn = "arn:aws:acm:us-east-2:111122223333:certificate/REPLACE_ME"
```

## Observability: CloudWatch

Each service writes to its own log group with 30-day retention:

| Log group | Source |
| --- | --- |
| `/ecs/recreate/<env>/web` | Web container stdout/stderr |
| `/ecs/recreate/<env>/api` | API container stdout/stderr |
| `/ecs/recreate/<env>/worker` | Worker container stdout/stderr |

Alarms defined in `cloudwatch.tf`:

| Alarm | Metric | Threshold |
| --- | --- | --- |
| `<env>-recreate-alb-api-5xx` | ALB target 5xx count | > 5 in 60s, 2 periods |
| `<env>-recreate-alb-web-5xx` | ALB target 5xx count | > 5 in 60s, 2 periods |
| `<env>-recreate-ecs-api-cpu` | ECS CPU utilization | > 80% for 3 periods |
| `<env>-recreate-ecs-web-cpu` | ECS CPU utilization | > 80% for 3 periods |
| `<env>-recreate-ecs-api-memory` | ECS memory utilization | > 80% for 3 periods |

**Observability gaps:**

- Every `alarm_actions` list is empty, so alarms change state but notify nobody.
- There is no worker CPU or memory alarm.
- There is no alarm for running task count, ALB latency, or target response time.
- There is no ALB access logging to S3.
- There is no Container Insights.
- Application-level failures, outbox backlog, and generation failures are not alarmed.

Application telemetry is also missing: NestJS Observe is not registered in
`apps/api/src/app.module.ts`, so production traces and application errors are not sent anywhere.

## Deployment workflow

```mermaid
flowchart LR
    DEV["Developer merges to main"] --> GHA["GitHub Actions<br/>Planned - not in repo"]
    GHA --> OIDC["GitHub OIDC<br/>AssumeRoleWithWebIdentity"]
    OIDC --> BUILD["docker build<br/>web / API / worker"]
    BUILD --> PUSH["Push unique tags<br/>Git SHA recommended"]
    PUSH --> ECR["Amazon ECR"]
    ECR --> MIG["One-off ECS task<br/>prisma migrate deploy"]
    MIG --> DEP["ECS UpdateService<br/>API then worker then web"]
    DEP --> SMOKE["Smoke checks<br/>health, auth, generation"]
```

### Bootstrap once

1. Confirm the Route 53 hosted zone exists.
2. Request or import an ACM certificate covering both hostnames and validate it.
3. Create the GitHub OIDC identity provider if it does not exist.
4. Configure a remote Terraform backend with state locking. The current configuration uses local
   state by default, which is unsafe for a team and for CI.
5. Create `terraform.tfvars` with the required inputs. Do not put secrets in it.
6. Run:

   ```bash
   cd infrastructure/aws
   terraform init
   terraform fmt -check
   terraform validate
   terraform plan -out=tfplan
   terraform apply tfplan
   ```

7. Populate every Secrets Manager secret out of band.

### Build and push images

```bash
# Authenticate Docker to ECR
aws ecr get-login-password --region us-east-2 \
  | docker login --username AWS --password-stdin <account-id>.dkr.ecr.us-east-2.amazonaws.com

# Build
docker build -f apps/api/Dockerfile -t recreate-api:<git-sha> .
docker build -f apps/worker/Dockerfile -t recreate-worker:<git-sha> .
docker build -f apps/web/Dockerfile \
  --build-arg NEXT_PUBLIC_API_URL=https://api.recreate.openschools.app \
  --build-arg NEXT_PUBLIC_NEON_AUTH_BASE_URL=<neon-auth-url> \
  --build-arg NEXT_PUBLIC_APP_URL=https://recreate.openschools.app \
  -t recreate-web:<git-sha> .

# Tag and push
docker tag recreate-api:<git-sha> <account-id>.dkr.ecr.us-east-2.amazonaws.com/recreate-api:<git-sha>
docker push <account-id>.dkr.ecr.us-east-2.amazonaws.com/recreate-api:<git-sha>
```

Repeat for web and worker. Use a unique tag per build; never reuse `latest` against an immutable
repository.

### Run migrations

Run Prisma migrations as a one-off ECS task using the API image and `DIRECT_URL`:

```bash
pnpm --filter @repo/api exec prisma migrate deploy
```

Do not run migrations from every API task at startup, and do not run `prisma migrate dev` in
production.

### Deploy services

1. Register new task definition revisions with the new image tags.
2. Update the API service and wait for it to become stable.
3. Update the worker service.
4. Update the web service.
5. Confirm target health for each attached target group.
6. Register or verify external webhook URLs:
   - Stripe: `https://api.recreate.openschools.app/api/v1/webhooks/stripe`
   - QStash: `https://api.recreate.openschools.app/api/v1/webhooks/qstash`
   - fal.ai: `https://api.recreate.openschools.app/api/v1/webhooks/fal`
7. Run the smoke checks in [PRODUCTION_CHECKLIST.md](./PRODUCTION_CHECKLIST.md).

### Rollback

- Keep the previous task definition revision and image tag.
- Update the service back to the previous revision.
- Roll back API, worker, and web together when a schema or job contract changed.
- Do not roll back across a destructive migration without a data restore plan.

## Failure behavior and high availability

| Failure | Behavior |
| --- | --- |
| One ECS task fails | Target group health check removes it; ALB routes to the remaining task; ECS replaces it |
| One task in an AZ fails | The other AZ's task keeps serving; ECS reschedules |
| One Availability Zone fails | ALB shifts traffic to the healthy AZ's tasks; the other AZ's NAT Gateway keeps outbound traffic working |
| One NAT Gateway fails | Tasks in that AZ lose outbound access until the NAT Gateway is replaced; tasks in the other AZ are unaffected |
| Bad deployment | ECS circuit breaker rolls back to the previous task definition |
| ALB target group has no healthy targets | The listener returns 503 for that route |
| Neon unavailable | API and worker requests that touch the database fail; the web shell may still render |
| QStash unavailable | New generation jobs are delayed; the outbox retains work until dispatch succeeds |

This is zone-redundant, not region-redundant. There is no multi-region failover, no cross-region
database replica, and no global accelerator.

## Security boundaries

| Boundary | Control |
| --- | --- |
| Internet to ALB | HTTPS 443 only, ACM certificate |
| Internet to tasks | Not reachable; tasks have no public IP |
| ALB to tasks | Security group reference, private subnet routing |
| Task to AWS APIs | Task execution role and task role, least privilege as configured |
| Task to external services | TLS over NAT |
| Secrets at rest | Secrets Manager, values never in Terraform |
| Secrets at runtime | Injected as environment variables by ECS |
| Webhooks | QStash and fal signatures verified by the application |
| Stripe | Webhook signature verification and event idempotency |
| Database | Pooled TLS connection; migrations use the direct connection |
| Media | Private credentials; browsers use presigned or public URLs |

Recommended hardening not currently implemented:

- AWS WAF on the ALB.
- Restricted ALB egress to the ECS security group only.
- Restricted ECS ingress to the three container ports.
- A modern TLS policy.
- ALB access logs to a locked-down S3 bucket.
- GuardDuty, Security Hub, and CloudTrail organization trails.
- A secrets rotation schedule for provider keys.

## Cost notes

Main cost drivers:

- **Fargate**: six tasks at 0.5 vCPU / 1 GB by default (two each for web, API, worker).
- **NAT Gateways**: two, each with an hourly charge and data processing charge.
- **ALB**: hourly charge plus load balancer capacity units.
- **Secrets Manager**: per secret per month plus API calls.
- **CloudWatch Logs**: ingestion and 30-day storage.
- **ECR**: image storage beyond the free tier, with 20 images retained per repository.
- **Neon, R2, QStash, fal.ai, KIE, Stripe**: usage based.

Cost controls to consider:

- One NAT Gateway instead of two in non-production, accepting the AZ failure trade-off.
- VPC endpoints for ECR, Secrets Manager, and Logs once NAT data processing is significant.
- Right-size task CPU and memory per service instead of sharing one size.
- Autoscaling on request count or CPU instead of fixed desired counts.
- Shorter CloudWatch retention for non-production.

## Current gaps

These are ordered roughly by deployment risk. Each should be resolved or explicitly accepted
before a production launch.

| # | Gap | Impact | Where |
| --- | --- | --- | --- |
| 1 | `availability_zones` defaults are AZ IDs (`use2-az1`) not AZ names (`us-east-2a`) | Subnet creation may fail | `variables.tf` |
| 2 | Secrets read policy is attached to the task role, not the task execution role | Tasks fail to start when resolving `secrets` | `secrets.tf` |
| 3 | Worker service is not attached to the worker target group | QStash and fal webhooks have no healthy targets | `ecs.tf` |
| 4 | Task definitions use `:latest` in immutable ECR repositories | Second deploy of `:latest` is rejected | `ecs.tf` |
| 5 | `KIE_KEY` is not in Secrets Manager or task definitions | KIE models cannot authenticate | `secrets.tf`, `ecs.tf` |
| 6 | Web task has no `NEON_AUTH_BASE_URL` or `NEON_AUTH_COOKIE_SECRET` | Auth routes fall back to a development cookie secret or fail | `ecs.tf` |
| 7 | No Terraform backend or state locking | Local state, no safe team or CI workflow | `versions.tf` |
| 8 | No GitHub Actions workflow, despite an OIDC deploy role | Deployment is manual | `.github/workflows` |
| 9 | All CloudWatch `alarm_actions` are empty and there is no worker alarm | Nobody is notified of failures | `cloudwatch.tf` |
| 10 | No ECS autoscaling | Fixed capacity cannot absorb traffic spikes | `ecs.tf` |
| 11 | No HTTP listener or redirect on port 80 | Plain HTTP requests fail | `ecs.tf` |
| 12 | `terraform.tfvars.example` contains `variable` blocks, not assignments | Copying it does not produce valid tfvars | `terraform.tfvars.example` |
| 13 | No ACM certificate resource or DNS validation | Certificate must be created manually | `ecs.tf`, `route53.tf` |
| 14 | No S3 gateway endpoint | ECR layer pulls still use NAT when endpoints are enabled | `networking.tf` |
| 15 | GitHub deploy policy lacks `ecs:RunTask` | CI cannot run one-off migrations | `iam.tf` |
| 16 | No CloudFront distribution | No edge caching for static assets | **Planned** |
| 17 | API health check does not test dependencies | Unhealthy API can stay in service | `health.controller.ts` |
| 18 | `ecr_image_retention_days` is unused | Retention is count based, not day based | `ecr.tf` |
| 19 | No ALB access logs, WAF, or Container Insights | Limited audit and debugging depth | **Planned** |
| 20 | Old TLS policy (`ELBSecurityPolicy-2016-08`) | Weaker TLS configuration | `ecs.tf` |

## Diagram assets

The diagrams above render directly in GitHub. Generated PNGs can replace or supplement them
later. Save them under [`assets/infrastructure/`](../assets/infrastructure/) with these names.

| Asset | Diagram | Recommended size |
| --- | --- | --- |
| `01-multi-cloud-overview.png` | AWS plus Neon, R2, QStash, AI providers, Stripe | 2000x1200 |
| `02-request-lifecycle.png` | Browser to Route 53 to ALB to ECS to external services and back | 2200x1200 |
| `03-vpc-network.png` | VPC, two AZs, public and private subnets, IGW, NAT, ALB, ECS | 2000x1300 |
| `04-deployment-flow.png` | GitHub to OIDC to build to ECR to migrations to ECS to smoke checks | 2200x900 |
| `05-async-generation.png` | API, outbox, worker, QStash, provider, R2, credits | 2200x1100 |

### Diagram briefs

Use these descriptions when generating the images so the labels match the Terraform.

**01-multi-cloud-overview.png**

- Left: a browser user.
- Center-left: a bounded AWS box labeled `AWS us-east-2` containing Route 53, an Application
  Load Balancer, three Fargate service boxes (`web :3000`, `API :4000`, `worker :4001`), ECR,
  Secrets Manager, CloudWatch, and NAT Gateways.
- Right: separate managed-service boxes for Neon (Postgres + Auth), Cloudflare R2, Upstash QStash,
  fal.ai / KIE AI, and Stripe.
- Arrows: DNS to ALB, ALB to each service, services to managed services, and inbound webhook
  arrows from QStash and AI providers back to the ALB.
- Style: clean cloud-architecture diagram, flat icons, light background, labeled arrows.

**02-request-lifecycle.png**

- Numbered left-to-right or top-to-bottom flow:
  Browser, DNS lookup, Route 53 alias, Internet Gateway, ALB in public subnets, listener rule,
  target group, ECS task in a private subnet, response.
- A separate lower lane for outbound: private task, private route table, NAT Gateway, external
  service, response back through NAT.
- Call out that inbound does not use NAT.
- Include small labels for HTTPS 443, HTTP 3000/4000/4001, and `X-Forwarded-For`.

**03-vpc-network.png**

- Large VPC boundary labeled `10.0.0.0/16`.
- Two AZ columns: `us-east-2a` and `us-east-2b`.
- Each AZ has a public subnet (`10.0.1.0/24`, `10.0.2.0/24`) with an ALB node, NAT Gateway, and
  Elastic IP, plus a private subnet (`10.0.101.0/24`, `10.0.102.0/24`) with ECS tasks.
- Internet Gateway above the VPC, arrows into both public subnets.
- Solid arrows from ALB nodes to tasks; dashed arrows from tasks to same-AZ NAT for outbound.
- Label that ECS tasks have no public IP.

**04-deployment-flow.png**

- Horizontal pipeline: Git push, GitHub Actions, OIDC role assumption, Docker build, push to ECR,
  one-off migration task, ECS service update, smoke checks.
- Mark the GitHub Actions step as planned if the workflow is still absent.
- Include the three images: web, API, worker.

**05-async-generation.png**

- Sequence-style or swimlane diagram with Browser, API, Neon, Worker, QStash, AI provider, R2.
- Show credit reservation, outbox event, QStash publish, webhook callback through the ALB, provider
  submit, poll, download, R2 upload, and credit capture.
- Mark the worker target-group attachment as required for the webhook leg to work.

To integrate a generated image, add a figure like this next to the matching Mermaid block:

```markdown
![AWS multi-cloud topology for Recreate](../assets/infrastructure/01-multi-cloud-overview.png)
```

## Related documents

- [ARCHITECTURE.md](./ARCHITECTURE.md) for the application-level design
- [DEPLOYMENT.md](./DEPLOYMENT.md) for the deployment procedure and application prerequisites
- [ENVIRONMENT.md](./ENVIRONMENT.md) for every environment variable
- [SECURITY.md](./SECURITY.md) for the security posture
- [OPERATIONS_RUNBOOK.md](./OPERATIONS_RUNBOOK.md) for incident response
- [PRODUCTION_CHECKLIST.md](./PRODUCTION_CHECKLIST.md) for launch readiness
- [DATABASE.md](./DATABASE.md) for schema and migration rules
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md) for the generation state machine
