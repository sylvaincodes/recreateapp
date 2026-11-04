# CloudWatch Log Groups (already created in ecs.tf, but alarms go here)

# CloudWatch Alarms - ALB 5xx errors
resource "aws_cloudwatch_metric_alarm" "alb_api_5xx" {
  alarm_name          = "${var.environment}-recreate-alb-api-5xx"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "HTTPCode_Target_5XX_Count"
  namespace           = "AWS/ApplicationELB"
  period              = 60
  statistic           = "Sum"
  threshold           = 5
  alarm_description   = "API ALB returning 5xx errors"
  alarm_actions       = []
  dimensions = {
    LoadBalancer = aws_lb.recreate.load_balancer_full_name
    TargetGroup  = aws_lb_target_group.api.target_group_full_name
  }
}

resource "aws_cloudwatch_metric_alarm" "alb_web_5xx" {
  alarm_name          = "${var.environment}-recreate-alb-web-5xx"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "HTTPCode_Target_5XX_Count"
  namespace           = "AWS/ApplicationELB"
  period              = 60
  statistic           = "Sum"
  threshold           = 5
  alarm_description   = "Web ALB returning 5xx errors"
  alarm_actions       = []
  dimensions = {
    LoadBalancer = aws_lb.recreate.load_balancer_full_name
    TargetGroup  = aws_lb_target_group.web.target_group_full_name
  }
}

# CloudWatch Alarms - ECS CPU utilization
resource "aws_cloudwatch_metric_alarm" "ecs_api_cpu" {
  alarm_name          = "${var.environment}-recreate-ecs-api-cpu"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  metric_name         = "CPUUtilization"
  namespace           = "AWS/ECS"
  period              = 60
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "API ECS CPU utilization high"
  alarm_actions       = []
  dimensions = {
    ClusterName = aws_ecs_cluster.recreate.name
    ServiceName = aws_ecs_service.api.name
  }
}

resource "aws_cloudwatch_metric_alarm" "ecs_web_cpu" {
  alarm_name          = "${var.environment}-recreate-ecs-web-cpu"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  metric_name         = "CPUUtilization"
  namespace           = "AWS/ECS"
  period              = 60
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "Web ECS CPU utilization high"
  alarm_actions       = []
  dimensions = {
    ClusterName = aws_ecs_cluster.recreate.name
    ServiceName = aws_ecs_service.web.name
  }
}

# CloudWatch Alarms - ECS Memory utilization
resource "aws_cloudwatch_metric_alarm" "ecs_api_memory" {
  alarm_name          = "${var.environment}-recreate-ecs-api-memory"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  metric_name         = "MemoryUtilization"
  namespace           = "AWS/ECS"
  period              = 60
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "API ECS memory utilization high"
  alarm_actions       = []
  dimensions = {
    ClusterName = aws_ecs_cluster.recreate.name
    ServiceName = aws_ecs_service.api.name
  }
}
