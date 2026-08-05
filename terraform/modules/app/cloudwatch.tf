# ==========================================
# CLOUDWATCH ALARMS — ALL MICROSERVICES
# ==========================================

locals {
  services = {
    transaction = aws_ecs_service.transaction.name
    fraud       = aws_ecs_service.fraud.name
    wallet      = aws_ecs_service.wallet.name
  }
}

# --- CPU Utilisation Alarms ---
resource "aws_cloudwatch_metric_alarm" "cpu_high" {
  for_each = local.services

  alarm_name          = "${each.key}-service-cpu-high"
  alarm_description   = "CPU utilisation exceeded 80% for ${each.key} service"
  namespace           = "AWS/ECS"
  metric_name         = "CPUUtilization"
  statistic           = "Average"
  period              = 60
  evaluation_periods  = 2
  threshold           = 80
  comparison_operator = "GreaterThanThreshold"

  dimensions = {
    ClusterName = var.cluster_name
    ServiceName = each.value
  }
}

# --- Memory Utilisation Alarms ---
resource "aws_cloudwatch_metric_alarm" "memory_high" {
  for_each = local.services

  alarm_name          = "${each.key}-service-memory-high"
  alarm_description   = "Memory utilisation exceeded 80% for ${each.key} service"
  namespace           = "AWS/ECS"
  metric_name         = "MemoryUtilization"
  statistic           = "Average"
  period              = 60
  evaluation_periods  = 2
  threshold           = 80
  comparison_operator = "GreaterThanThreshold"

  dimensions = {
    ClusterName = var.cluster_name
    ServiceName = each.value
  }
}

# --- Running Task Count Alarms (detects crashed/stopped containers) ---
resource "aws_cloudwatch_metric_alarm" "task_count_low" {
  for_each = local.services

  alarm_name          = "${each.key}-service-task-count-low"
  alarm_description   = "Running task count dropped below 1 for ${each.key} service — container may have crashed"
  namespace           = "AWS/ECS"
  metric_name         = "RunningTaskCount"
  statistic           = "Average"
  period              = 60
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "LessThanThreshold"

  dimensions = {
    ClusterName = var.cluster_name
    ServiceName = each.value
  }
}
