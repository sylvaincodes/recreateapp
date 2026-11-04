# VPC
resource "aws_vpc" "recreate" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true
  tags = {
    Name        = "${var.environment}-recreate-vpc"
    Environment = var.environment
  }
}

# Internet Gateway
resource "aws_internet_gateway" "recreate" {
  vpc_id = aws_vpc.recreate.id
  tags = {
    Name        = "${var.environment}-recreate-igw"
    Environment = var.environment
  }
}

# Public subnets (one per AZ)
resource "aws_subnet" "public" {
  count                   = length(var.availability_zones)
  vpc_id                  = aws_vpc.recreate.id
  cidr_block              = var.public_subnet_cidrs[count.index]
  availability_zone       = var.availability_zones[count.index]
  map_public_ip_on_launch = true
  tags = {
    Name        = "${var.environment}-recreate-public-${count.index}"
    Environment = var.environment
    Type        = "public"
  }
}

# Private subnets (one per AZ)
resource "aws_subnet" "private" {
  count             = length(var.availability_zones)
  vpc_id            = aws_vpc.recreate.id
  cidr_block        = var.private_subnet_cidrs[count.index]
  availability_zone = var.availability_zones[count.index]
  tags = {
    Name        = "${var.environment}-recreate-private-${count.index}"
    Environment = var.environment
    Type        = "private"
  }
}

# NAT Gateway per AZ (for HA outbound connectivity)
resource "aws_eip" "nat" {
  count = length(var.availability_zones)
  domain = "vpc"
  tags = {
    Name        = "${var.environment}-recreate-nat-eip-${count.index}"
    Environment = var.environment
  }
}

resource "aws_nat_gateway" "recreate" {
  count         = length(var.availability_zones)
  allocation_id = aws_eip.nat[count.index].id
  subnet_id     = aws_subnet.public[count.index].id
  tags = {
    Name        = "${var.environment}-recreate-nat-${count.index}"
    Environment = var.environment
  }
}

# Public route table
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.recreate.id
  tags = {
    Name        = "${var.environment}-recreate-public-rt"
    Environment = var.environment
  }
}

resource "aws_route" "public_internet" {
  route_table_id         = aws_route_table.public.id
  destination_cidr_block = "0.0.0.0/0"
  gateway_id             = aws_internet_gateway.recreate.id
}

resource "aws_route_table_association" "public" {
  count          = length(var.availability_zones)
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

# Private route tables (one per AZ, each using its own NAT Gateway)
resource "aws_route_table" "private" {
  count = length(var.availability_zones)
  vpc_id = aws_vpc.recreate.id
  tags = {
    Name        = "${var.environment}-recreate-private-rt-${count.index}"
    Environment = var.environment
  }
}

resource "aws_route" "private_nat" {
  count               = length(var.availability_zones)
  route_table_id      = aws_route_table.private[count.index].id
  destination_cidr_block = "0.0.0.0/0"
  nat_gateway_id      = aws_nat_gateway.recreate[count.index].id
}

resource "aws_route_table_association" "private" {
  count          = length(var.availability_zones)
  subnet_id      = aws_subnet.private[count.index].id
  route_table_id = aws_route_table.private[count.index].id
}

# VPC endpoints (optional - only if enabled to control cost)
resource "aws_vpc_endpoint" "ecr_api" {
  count               = var.enable_vpc_endpoints ? 1 : 0
  vpc_id              = aws_vpc.recreate.id
  service_name        = "com.amazonaws.${var.aws_region}.ecr.api"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = aws_subnet.private[*].id
  security_group_ids  = [aws_security_group.vpc_endpoint.id]
  private_dns_enabled = true
  tags = {
    Name        = "${var.environment}-recreate-vpce-ecr-api"
    Environment = var.environment
  }
}

resource "aws_vpc_endpoint" "ecr_dkr" {
  count               = var.enable_vpc_endpoints ? 1 : 0
  vpc_id              = aws_vpc.recreate.id
  service_name        = "com.amazonaws.${var.aws_region}.ecr.dkr"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = aws_subnet.private[*].id
  security_group_ids  = [aws_security_group.vpc_endpoint.id]
  private_dns_enabled = true
  tags = {
    Name        = "${var.environment}-recreate-vpce-ecr-dkr"
    Environment = var.environment
  }
}

resource "aws_vpc_endpoint" "secrets_manager" {
  count               = var.enable_vpc_endpoints ? 1 : 0
  vpc_id              = aws_vpc.recreate.id
  service_name        = "com.amazonaws.${var.aws_region}.secretsmanager"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = aws_subnet.private[*].id
  security_group_ids  = [aws_security_group.vpc_endpoint.id]
  private_dns_enabled = true
  tags = {
    Name        = "${var.environment}-recreate-vpce-secrets-manager"
    Environment = var.environment
  }
}

resource "aws_vpc_endpoint" "cloudwatch_logs" {
  count               = var.enable_vpc_endpoints ? 1 : 0
  vpc_id              = aws_vpc.recreate.id
  service_name        = "com.amazonaws.${var.aws_region}.logs"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = aws_subnet.private[*].id
  security_group_ids  = [aws_security_group.vpc_endpoint.id]
  private_dns_enabled = true
  tags = {
    Name        = "${var.environment}-recreate-vpce-cloudwatch-logs"
    Environment = var.environment
  }
}
