# ECR repositories
resource "aws_ecr_repository" "api" {
  name                 = "recreate-api"
  image_tag_mutability = "IMMUTABLE"

  lifecycle_policy {
    policy = jsonencode({
      rules = [
        {
          rulePriority = 1
          description  = "Keep last 20 images"
          selection = {
            tagStatus = "tagged"
            countType = "imageCountMoreThan"
            countNumber = 20
          }
          action = { type = "expire" }
        }
      ]
    })
  }

  tags = {
    Name        = "${var.environment}-recreate-api-ecr"
    Environment = var.environment
  }
}

resource "aws_ecr_repository" "web" {
  name                 = "recreate-web"
  image_tag_mutability = "IMMUTABLE"

  lifecycle_policy {
    policy = jsonencode({
      rules = [
        {
          rulePriority = 1
          description  = "Keep last 20 images"
          selection = {
            tagStatus = "tagged"
            countType = "imageCountMoreThan"
            countNumber = 20
          }
          action = { type = "expire" }
        }
      ]
    })
  }

  tags = {
    Name        = "${var.environment}-recreate-web-ecr"
    Environment = var.environment
  }
}

resource "aws_ecr_repository" "worker" {
  name                 = "recreate-worker"
  image_tag_mutability = "IMMUTABLE"

  lifecycle_policy {
    policy = jsonencode({
      rules = [
        {
          rulePriority = 1
          description  = "Keep last 20 images"
          selection = {
            tagStatus = "tagged"
            countType = "imageCountMoreThan"
            countNumber = 20
          }
          action = { type = "expire" }
        }
      ]
    })
  }

  tags = {
    Name        = "${var.environment}-recreate-worker-ecr"
    Environment = var.environment
  }
}
