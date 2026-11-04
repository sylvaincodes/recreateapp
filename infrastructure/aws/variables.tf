variable "aws_region" {
  description = "AWS region for all resources"
  type        = string
  default     = "us-east-2"
}

variable "environment" {
  description = "Environment name (e.g. prod, staging)"
  type        = string
  default     = "prod"
}

variable "vpc_cidr" {
  description = "VPC CIDR block"
  type        = string
  default     = "10.0.0.0/16"
}

variable "public_subnet_cidrs" {
  description = "CIDR blocks for public subnets (one per AZ)"
  type        = list(string)
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

variable "private_subnet_cidrs" {
  description = "CIDR blocks for private subnets (one per AZ)"
  type        = list(string)
  default     = ["10.0.101.0/24", "10.0.102.0/24"]
}

variable "availability_zones" {
  description = "Availability zones to use"
  type        = list(string)
  default     = ["use2-az1", "use2-az2"]
}

variable "web_domain" {
  description = "Public domain for the web application"
  type        = string
  default     = "recreate.openschools.app"
}

variable "api_domain" {
  description = "Public domain for the API and webhooks"
  type        = string
  default     = "api.recreate.openschools.app"
}

variable "service_cpu" {
  description = "CPU units for ECS tasks"
  type        = number
  default     = 512
}

variable "service_memory" {
  description = "Memory in MB for ECS tasks"
  type        = number
  default     = 1024
}

variable "web_desired_count" {
  description = "Desired count for web service"
  type        = number
  default     = 2
}

variable "api_desired_count" {
  description = "Desired count for API service"
  type        = number
  default     = 2
}

variable "worker_desired_count" {
  description = "Desired count for worker service"
  type        = number
  default     = 2
}

variable "ecr_image_retention_days" {
  description = "Number of days to retain ECR images"
  type        = number
  default     = 30
}

variable "github_repository" {
  description = "GitHub repository for OIDC trust policy (e.g. owner/repo)"
  type        = string
}

variable "github_deploy_branch" {
  description = "GitHub branch allowed for deployment OIDC"
  type        = string
  default     = "refs/heads/main"
}

variable "enable_vpc_endpoints" {
  description = "Whether to create VPC endpoints (adds cost)"
  type        = bool
  default     = false
}
