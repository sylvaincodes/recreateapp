# Secrets Manager secrets (values populated out-of-band, not in Terraform)
# These are placeholder secrets that should be populated via AWS Console, CLI, or a separate secure process.

resource "aws_secretsmanager_secret" "database_url" {
  name        = "${var.environment}/recreate/database_url"
  description = "Neon PostgreSQL connection string (pooled)"
  tags = {
    Name        = "${var.environment}-recreate-database-url"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "direct_url" {
  name        = "${var.environment}/recreate/direct_url"
  description = "Neon PostgreSQL direct connection string (for migrations)"
  tags = {
    Name        = "${var.environment}-recreate-direct-url"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "neon_auth_base_url" {
  name        = "${var.environment}/recreate/neon_auth_base_url"
  description = "Neon Auth base URL"
  tags = {
    Name        = "${var.environment}-recreate-neon-auth-base-url"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "neon_auth_cookie_secret" {
  name        = "${var.environment}/recreate/neon_auth_cookie_secret"
  description = "Neon Auth cookie secret"
  tags = {
    Name        = "${var.environment}-recreate-neon-auth-cookie-secret"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "r2_account_id" {
  name        = "${var.environment}/recreate/r2_account_id"
  description = "Cloudflare R2 account ID"
  tags = {
    Name        = "${var.environment}-recreate-r2-account-id"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "r2_access_key_id" {
  name        = "${var.environment}/recreate/r2_access_key_id"
  description = "Cloudflare R2 access key ID"
  tags = {
    Name        = "${var.environment}-recreate-r2-access-key-id"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "r2_secret_access_key" {
  name        = "${var.environment}/recreate/r2_secret_access_key"
  description = "Cloudflare R2 secret access key"
  tags = {
    Name        = "${var.environment}-recreate-r2-secret-access-key"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "r2_public_bucket" {
  name        = "${var.environment}/recreate/r2_public_bucket"
  description = "Cloudflare R2 public bucket name"
  tags = {
    Name        = "${var.environment}-recreate-r2-public-bucket"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "r2_public_url" {
  name        = "${var.environment}/recreate/r2_public_url"
  description = "Cloudflare R2 public URL"
  tags = {
    Name        = "${var.environment}-recreate-r2-public-url"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "qstash_url" {
  name        = "${var.environment}/recreate/qstash_url"
  description = "Upstash QStash URL"
  tags = {
    Name        = "${var.environment}-recreate-qstash-url"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "qstash_token" {
  name        = "${var.environment}/recreate/qstash_token"
  description = "Upstash QStash token"
  tags = {
    Name        = "${var.environment}-recreate-qstash-token"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "qstash_current_signing_key" {
  name        = "${var.environment}/recreate/qstash_current_signing_key"
  description = "QStash current signing key"
  tags = {
    Name        = "${var.environment}-recreate-qstash-current-signing-key"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "qstash_next_signing_key" {
  name        = "${var.environment}/recreate/qstash_next_signing_key"
  description = "QStash next signing key"
  tags = {
    Name        = "${var.environment}-recreate-qstash-next-signing-key"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "qstash_callback_url" {
  name        = "${var.environment}/recreate/qstash_callback_url"
  description = "QStash callback URL (public HTTPS, not localhost)"
  tags = {
    Name        = "${var.environment}-recreate-qstash-callback-url"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "fal_key" {
  name        = "${var.environment}/recreate/fal_key"
  description = "fal.ai API key"
  tags = {
    Name        = "${var.environment}-recreate-fal-key"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "stripe_secret_key" {
  name        = "${var.environment}/recreate/stripe_secret_key"
  description = "Stripe secret key"
  tags = {
    Name        = "${var.environment}-recreate-stripe-secret-key"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret" "stripe_webhook_secret" {
  name        = "${var.environment}/recreate/stripe_webhook_secret"
  description = "Stripe webhook endpoint secret"
  tags = {
    Name        = "${var.environment}-recreate-stripe-webhook-secret"
    Environment = var.environment
  }
}

# Grant ECS task role read access to all secrets
resource "aws_iam_policy" "ecs_task_secrets_read" {
  name        = "${var.environment}-recreate-ecs-task-secrets-read"
  description = "Allow ECS tasks to read required secrets"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "secretsmanager:GetSecretValue",
        ]
        Resource = [
          aws_secretsmanager_secret.database_url.arn,
          aws_secretsmanager_secret.direct_url.arn,
          aws_secretsmanager_secret.neon_auth_base_url.arn,
          aws_secretsmanager_secret.neon_auth_cookie_secret.arn,
          aws_secretsmanager_secret.r2_account_id.arn,
          aws_secretsmanager_secret.r2_access_key_id.arn,
          aws_secretsmanager_secret.r2_secret_access_key.arn,
          aws_secretsmanager_secret.r2_public_bucket.arn,
          aws_secretsmanager_secret.r2_public_url.arn,
          aws_secretsmanager_secret.qstash_url.arn,
          aws_secretsmanager_secret.qstash_token.arn,
          aws_secretsmanager_secret.qstash_current_signing_key.arn,
          aws_secretsmanager_secret.qstash_next_signing_key.arn,
          aws_secretsmanager_secret.qstash_callback_url.arn,
          aws_secretsmanager_secret.fal_key.arn,
          aws_secretsmanager_secret.stripe_secret_key.arn,
          aws_secretsmanager_secret.stripe_webhook_secret.arn,
        ]
      }
    ]
  })

  tags = {
    Name        = "${var.environment}-recreate-ecs-task-secrets-read"
    Environment = var.environment
  }
}

resource "aws_iam_role_policy_attachment" "ecs_task_secrets_read" {
  role       = aws_iam_role.ecs_task.name
  policy_arn = aws_iam_policy.ecs_task_secrets_read.arn
}
