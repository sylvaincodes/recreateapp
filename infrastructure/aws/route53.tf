# Route53 DNS records pointing to ALB
# Requires an existing Route53 hosted zone for openschools.app

data "aws_route53_zone" "openschools" {
  name = "openschools.app"
}

resource "aws_route53_record" "web" {
  zone_id = data.aws_route53_zone.openschools.zone_id
  name    = var.web_domain
  type    = "A"

  alias {
    name                   = aws_lb.recreate.dns_name
    zone_id                = aws_lb.recreate.zone_id
    evaluate_target_health = true
  }
}

resource "aws_route53_record" "api" {
  zone_id = data.aws_route53_zone.openschools.zone_id
  name    = var.api_domain
  type    = "A"

  alias {
    name                   = aws_lb.recreate.dns_name
    zone_id                = aws_lb.recreate.zone_id
    evaluate_target_health = true
  }
}
