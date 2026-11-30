# Infrastructure diagram assets

Drop the generated infrastructure diagrams here. `docs/INFRASTRUCTURE.md` already contains
Mermaid versions and a short brief for each image.

| File | Diagram |
| --- | --- |
| `01-multi-cloud-overview.png` | AWS plus Neon, Cloudflare R2, Upstash QStash, fal.ai / KIE AI, Stripe |
| `02-request-lifecycle.png` | Browser to Route 53 to ALB to ECS to external services and back |
| `03-vpc-network.png` | VPC, two Availability Zones, public and private subnets, IGW, NAT, ALB, ECS |
| `04-deployment-flow.png` | Git to OIDC to build to ECR to migrations to ECS to smoke checks |
| `05-async-generation.png` | API, outbox, worker, QStash, provider, R2, and credit capture |

Keep labels consistent with the Terraform values:

- Region `us-east-2`
- VPC `10.0.0.0/16`
- Public subnets `10.0.1.0/24`, `10.0.2.0/24`
- Private subnets `10.0.101.0/24`, `10.0.102.0/24`
- Web `:3000`, API `:4000`, worker `:4001`
- ALB HTTPS `443`

Once an image exists, add it next to the matching Mermaid block in
`docs/INFRASTRUCTURE.md`. Paths in that file are relative to `docs/`, so use:

```markdown
![AWS multi-cloud topology for Recreate](../assets/infrastructure/01-multi-cloud-overview.png)
```
