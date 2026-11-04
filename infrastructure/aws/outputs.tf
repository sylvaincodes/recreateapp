output "vpc_id" {
  value       = aws_vpc.recreate.id
  description = "ID of the VPC"
}

output "alb_dns_name" {
  value       = aws_lb.recreate.dns_name
  description = "DNS name of the Application Load Balancer"
}

output "api_alb_dns_name" {
  value       = aws_lb.recreate.dns_name
  description = "DNS name of the Application Load Balancer (for API domain)"
}

output "web_alb_dns_name" {
  value       = aws_lb.recreate.dns_name
  description = "DNS name of the Application Load Balancer (for web domain)"
}

output "ecr_repository_api_url" {
  value       = aws_ecr_repository.api.repository_url
  description = "URL of the API ECR repository"
}

output "ecr_repository_web_url" {
  value       = aws_ecr_repository.web.repository_url
  description = "URL of the Web ECR repository"
}

output "ecr_repository_worker_url" {
  value       = aws_ecr_repository.worker.repository_url
  description = "URL of the Worker ECR repository"
}

output "api_service_name" {
  value       = aws_ecs_service.api.name
  description = "Name of the API ECS service"
}

output "web_service_name" {
  value       = aws_ecs_service.web.name
  description = "Name of the Web ECS service"
}

output "worker_service_name" {
  value       = aws_ecs_service.worker.name
  description = "Name of the Worker ECS service"
}
