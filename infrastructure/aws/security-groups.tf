# Security group for ALB (public-facing, HTTPS only)
resource "aws_security_group" "alb" {
  name        = "${var.environment}-recreate-alb-sg"
  description = "Allow HTTPS to ALB"
  vpc_id      = aws_vpc.recreate.id

  ingress {
    description = "HTTPS from internet"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    description = "All traffic to ECS tasks"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.environment}-recreate-alb-sg"
    Environment = var.environment
  }
}

# Security group for ECS tasks (private, only ALB can reach them)
resource "aws_security_group" "ecs_tasks" {
  name        = "${var.environment}-recreate-ecs-tasks-sg"
  description = "Allow ALB to reach ECS tasks"
  vpc_id      = aws_vpc.recreate.id

  ingress {
    description = "HTTPS from ALB"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    security_groups = [aws_security_group.alb.id]
  }

  egress {
    description = "All outbound via NAT"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.environment}-recreate-ecs-tasks-sg"
    Environment = var.environment
  }
}

# Security group for VPC endpoints (if enabled)
resource "aws_security_group" "vpc_endpoint" {
  name        = "${var.environment}-recreate-vpce-sg"
  description = "Allow VPC endpoint traffic from private subnets"
  vpc_id      = aws_vpc.recreate.id

  ingress {
    description = "HTTPS from private subnets"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = var.private_subnet_cidrs
  }

  tags = {
    Name        = "${var.environment}-recreate-vpce-sg"
    Environment = var.environment
  }
}
