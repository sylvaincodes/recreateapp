# ECS Cluster
resource "aws_ecs_cluster" "recreate" {
  name = "${var.environment}-recreate-cluster"
  tags = {
    Name        = "${var.environment}-recreate-cluster"
    Environment = var.environment
  }
}

# CloudWatch log groups
resource "aws_cloudwatch_log_group" "api" {
  name              = "/ecs/recreate/${var.environment}/api"
  retention_in_days = 30
  tags = {
    Name        = "${var.environment}-recreate-api-logs"
    Environment = var.environment
  }
}

resource "aws_cloudwatch_log_group" "web" {
  name              = "/ecs/recreate/${var.environment}/web"
  retention_in_days = 30
  tags = {
    Name        = "${var.environment}-recreate-web-logs"
    Environment = var.environment
  }
}

resource "aws_cloudwatch_log_group" "worker" {
  name              = "/ecs/recreate/${var.environment}/worker"
  retention_in_days = 30
  tags = {
    Name        = "${var.environment}-recreate-worker-logs"
    Environment = var.environment
  }
}

# Application Load Balancer
resource "aws_lb" "recreate" {
  name               = "${var.environment}-recreate-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = aws_subnet.public[*].id

  enable_deletion_protection = true

  tags = {
    Name        = "${var.environment}-recreate-alb"
    Environment = var.environment
  }
}

# Target groups
resource "aws_lb_target_group" "web" {
  name     = "${var.environment}-recreate-web-tg"
  port     = 3000
  protocol = "HTTP"
  vpc_id   = aws_vpc.recreate.id

  health_check {
    enabled         = true
    healthy_threshold = 2
    unhealthy_threshold = 3
    timeout            = 5
    interval           = 30
    path               = "/"
    protocol           = "HTTP"
    matcher            = "200-399"
  }

  tags = {
    Name        = "${var.environment}-recreate-web-tg"
    Environment = var.environment
  }
}

resource "aws_lb_target_group" "api" {
  name     = "${var.environment}-recreate-api-tg"
  port     = 4000
  protocol = "HTTP"
  vpc_id   = aws_vpc.recreate.id

  health_check {
    enabled         = true
    healthy_threshold = 2
    unhealthy_threshold = 3
    timeout            = 5
    interval           = 30
    path               = "/api/v1/health"
    protocol           = "HTTP"
    matcher            = "200-399"
  }

  tags = {
    Name        = "${var.environment}-recreate-api-tg"
    Environment = var.environment
  }
}

resource "aws_lb_target_group" "worker" {
  name     = "${var.environment}-recreate-worker-tg"
  port     = 4001
  protocol = "HTTP"
  vpc_id   = aws_vpc.recreate.id

  health_check {
    enabled         = true
    healthy_threshold = 2
    unhealthy_threshold = 3
    timeout            = 5
    interval           = 30
    path               = "/api/v1/health"
    protocol           = "HTTP"
    matcher            = "200-399"
  }

  tags = {
    Name        = "${var.environment}-recreate-worker-tg"
    Environment = var.environment
  }
}

# ALB Listener
resource "aws_lb_listener" "recreate" {
  load_balancer_arn = aws_lb.recreate.arn
  port              = "443"
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-2016-08"
  certificate_arn   = var.acm_certificate_arn

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }

  tags = {
    Name        = "${var.environment}-recreate-alb-listener"
    Environment = var.environment
  }
}

# ALB Listener Rules - Worker webhooks (highest priority, most specific)
resource "aws_lb_listener_rule" "webhook_qstash" {
  listener_arn = aws_lb_listener.recreate.arn
  priority     = 10

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.worker.arn
  }

  condition {
    field  = "host-header"
    values = [var.api_domain]
  }

  condition {
    field  = "path-pattern"
    values = ["/api/v1/webhooks/qstash"]
  }
}

resource "aws_lb_listener_rule" "webhook_fal" {
  listener_arn = aws_lb_listener.recreate.arn
  priority     = 20

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.worker.arn
  }

  condition {
    field  = "host-header"
    values = [var.api_domain]
  }

  condition {
    field  = "path-pattern"
    values = ["/api/v1/webhooks/fal"]
  }
}

# API routes
resource "aws_lb_listener_rule" "api_routes" {
  listener_arn = aws_lb_listener.recreate.arn
  priority     = 30

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }

  condition {
    field  = "host-header"
    values = [var.api_domain]
  }

  condition {
    field  = "path-pattern"
    values = ["/api/v1/*"]
  }
}

# Web routes (catch-all for web domain)
resource "aws_lb_listener_rule" "web_routes" {
  listener_arn = aws_lb_listener.recreate.arn
  priority     = 40

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.web.arn
  }

  condition {
    field  = "host-header"
    values = [var.web_domain]
  }
}

# Task definitions

# API task definition
resource "aws_ecs_task_definition" "api" {
  family                   = "${var.environment}-recreate-api"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.service_cpu
  memory                   = var.service_memory
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  container_definitions = jsonencode([
    {
      name      = "api"
      image     = "${aws_ecr_repository.api.repository_url}:latest"
      portMappings = [
        {
          containerPort = 4000
          hostPort      = 4000
          protocol      = "tcp"
        }
      ]
      essential = true
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group" = aws_cloudwatch_log_group.api.name
          "awslogs-region" = var.aws_region
          "awslogs-stream-prefix" = "api"
        }
      }
      secrets = [
        { name = "DATABASE_URL", valueFrom = aws_secretsmanager_secret.database_url.arn },
        { name = "DIRECT_URL", valueFrom = aws_secretsmanager_secret.direct_url.arn },
        { name = "NEON_AUTH_BASE_URL", valueFrom = aws_secretsmanager_secret.neon_auth_base_url.arn },
        { name = "NEON_AUTH_COOKIE_SECRET", valueFrom = aws_secretsmanager_secret.neon_auth_cookie_secret.arn },
        { name = "R2_ACCOUNT_ID", valueFrom = aws_secretsmanager_secret.r2_account_id.arn },
        { name = "R2_ACCESS_KEY_ID", valueFrom = aws_secretsmanager_secret.r2_access_key_id.arn },
        { name = "R2_SECRET_ACCESS_KEY", valueFrom = aws_secretsmanager_secret.r2_secret_access_key.arn },
        { name = "R2_PUBLIC_BUCKET", valueFrom = aws_secretsmanager_secret.r2_public_bucket.arn },
        { name = "R2_PUBLIC_URL", valueFrom = aws_secretsmanager_secret.r2_public_url.arn },
        { name = "QSTASH_URL", valueFrom = aws_secretsmanager_secret.qstash_url.arn },
        { name = "QSTASH_TOKEN", valueFrom = aws_secretsmanager_secret.qstash_token.arn },
        { name = "QSTASH_CURRENT_SIGNING_KEY", valueFrom = aws_secretsmanager_secret.qstash_current_signing_key.arn },
        { name = "QSTASH_NEXT_SIGNING_KEY", valueFrom = aws_secretsmanager_secret.qstash_next_signing_key.arn },
        { name = "QSTASH_CALLBACK_URL", valueFrom = aws_secretsmanager_secret.qstash_callback_url.arn },
        { name = "FAL_KEY", valueFrom = aws_secretsmanager_secret.fal_key.arn },
        { name = "STRIPE_SECRET_KEY", valueFrom = aws_secretsmanager_secret.stripe_secret_key.arn },
        { name = "STRIPE_WEBHOOK_SECRET", valueFrom = aws_secretsmanager_secret.stripe_webhook_secret.arn },
      ]
      environment = [
        { name = "NODE_ENV", value = "production" },
        { name = "API_PORT", value = "4000" },
        { name = "WEB_ORIGIN", value = "https://${var.web_domain}" },
      ]
    }
  ])

  tags = {
    Name        = "${var.environment}-recreate-api-td"
    Environment = var.environment
  }
}

# Web task definition
resource "aws_ecs_task_definition" "web" {
  family                   = "${var.environment}-recreate-web"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.service_cpu
  memory                   = var.service_memory
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  container_definitions = jsonencode([
    {
      name      = "web"
      image     = "${aws_ecr_repository.web.repository_url}:latest"
      portMappings = [
        {
          containerPort = 3000
          hostPort      = 3000
          protocol      = "tcp"
        }
      ]
      essential = true
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group" = aws_cloudwatch_log_group.web.name
          "awslogs-region" = var.aws_region
          "awslogs-stream-prefix" = "web"
        }
      }
      environment = [
        { name = "NODE_ENV", value = "production" },
        { name = "PORT", value = "3000" },
        { name = "HOSTNAME", value = "0.0.0.0" },
        { name = "NEXT_TELEMETRY_DISABLED", value = "1" },
      ]
    }
  ])

  tags = {
    Name        = "${var.environment}-recreate-web-td"
    Environment = var.environment
  }
}

# Worker task definition
resource "aws_ecs_task_definition" "worker" {
  family                   = "${var.environment}-recreate-worker"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.service_cpu
  memory                   = var.service_memory
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  container_definitions = jsonencode([
    {
      name      = "worker"
      image     = "${aws_ecr_repository.worker.repository_url}:latest"
      portMappings = [
        {
          containerPort = 4001
          hostPort      = 4001
          protocol      = "tcp"
        }
      ]
      essential = true
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group" = aws_cloudwatch_log_group.worker.name
          "awslogs-region" = var.aws_region
          "awslogs-stream-prefix" = "worker"
        }
      }
      secrets = [
        { name = "DATABASE_URL", valueFrom = aws_secretsmanager_secret.database_url.arn },
        { name = "DIRECT_URL", valueFrom = aws_secretsmanager_secret.direct_url.arn },
        { name = "R2_ACCOUNT_ID", valueFrom = aws_secretsmanager_secret.r2_account_id.arn },
        { name = "R2_ACCESS_KEY_ID", valueFrom = aws_secretsmanager_secret.r2_access_key_id.arn },
        { name = "R2_SECRET_ACCESS_KEY", valueFrom = aws_secretsmanager_secret.r2_secret_access_key.arn },
        { name = "R2_PUBLIC_BUCKET", valueFrom = aws_secretsmanager_secret.r2_public_bucket.arn },
        { name = "R2_PUBLIC_URL", valueFrom = aws_secretsmanager_secret.r2_public_url.arn },
        { name = "QSTASH_URL", valueFrom = aws_secretsmanager_secret.qstash_url.arn },
        { name = "QSTASH_TOKEN", valueFrom = aws_secretsmanager_secret.qstash_token.arn },
        { name = "QSTASH_CURRENT_SIGNING_KEY", valueFrom = aws_secretsmanager_secret.qstash_current_signing_key.arn },
        { name = "QSTASH_NEXT_SIGNING_KEY", valueFrom = aws_secretsmanager_secret.qstash_next_signing_key.arn },
        { name = "QSTASH_CALLBACK_URL", valueFrom = aws_secretsmanager_secret.qstash_callback_url.arn },
        { name = "FAL_KEY", valueFrom = aws_secretsmanager_secret.fal_key.arn },
      ]
      environment = [
        { name = "NODE_ENV", value = "production" },
        { name = "WORKER_PORT", value = "4001" },
      ]
    }
  ])

  tags = {
    Name        = "${var.environment}-recreate-worker-td"
    Environment = var.environment
  }
}

# ECS Services

resource "aws_ecs_service" "api" {
  name            = "${var.environment}-recreate-api"
  cluster         = aws_ecs_cluster.recreate.id
  task_definition = aws_ecs_task_definition.api.arn
  desired_count   = var.api_desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets         = aws_subnet.private[*].id
    security_groups = [aws_security_group.ecs_tasks.id]
  }

  load_balancers {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 4000
  }

  deployment_controller {
    type = "ECS"
  }

  deployment_circuit_breaker {
    enable = true
    rollback = true
  }

  health_check_grace_period_seconds = 60

  tags = {
    Name        = "${var.environment}-recreate-api-service"
    Environment = var.environment
  }
}

resource "aws_ecs_service" "web" {
  name            = "${var.environment}-recreate-web"
  cluster         = aws_ecs_cluster.recreate.id
  task_definition = aws_ecs_task_definition.web.arn
  desired_count   = var.web_desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets         = aws_subnet.private[*].id
    security_groups = [aws_security_group.ecs_tasks.id]
  }

  load_balancers {
    target_group_arn = aws_lb_target_group.web.arn
    container_name   = "web"
    container_port   = 3000
  }

  deployment_controller {
    type = "ECS"
  }

  deployment_circuit_breaker {
    enable = true
    rollback = true
  }

  health_check_grace_period_seconds = 60

  tags = {
    Name        = "${var.environment}-recreate-web-service"
    Environment = var.environment
  }
}

resource "aws_ecs_service" "worker" {
  name            = "${var.environment}-recreate-worker"
  cluster         = aws_ecs_cluster.recreate.id
  task_definition = aws_ecs_task_definition.worker.arn
  desired_count   = var.worker_desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets         = aws_subnet.private[*].id
    security_groups = [aws_security_group.ecs_tasks.id]
  }

  deployment_controller {
    type = "ECS"
  }

  deployment_circuit_breaker {
    enable = true
    rollback = true
  }

  health_check_grace_period_seconds = 60

  tags = {
    Name        = "${var.environment}-recreate-worker-service"
    Environment = var.environment
  }
}

# Variable for ACM certificate ARN (must be provided externally)
variable "acm_certificate_arn" {
  description = "ARN of the ACM certificate for the ALB"
  type        = string
}
