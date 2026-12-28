# Scale-out toggle: VM2 golden host (A1.Flex ARM64 by default) + OCI Flexible Load Balancer.
# Off by default (var.scale_out = false).

resource "oci_core_instance" "api2" {
  count               = var.scale_out ? 1 : 0
  compartment_id      = local.compartment_id
  availability_domain = local.ad_name
  display_name        = "${var.name}-api2"
  fault_domain        = var.api2_fault_domain != "" ? var.api2_fault_domain : null
  shape               = var.api2_shape
  # Stopped while autoscale is on (saves OCPU quota/cost); started briefly to bake a new image.
  state = var.autoscale ? "STOPPED" : "RUNNING"

  shape_config {
    ocpus         = var.api2_ocpus
    memory_in_gbs = var.api2_memory_gb
  }

  source_details {
    source_type             = "image"
    source_id               = data.oci_core_images.api2_ubuntu[0].images[0].id
    boot_volume_size_in_gbs = var.api2_boot_volume_gb
  }

  create_vnic_details {
    subnet_id        = local.subnet_id
    assign_public_ip = true
    hostname_label   = "ctdtapi2"
    nsg_ids          = [oci_core_network_security_group.scaleout[0].id]
  }

  metadata = {
    ssh_authorized_keys = local.ssh_keys
    user_data           = base64encode(file("${path.module}/cloud-init-api2.yaml"))
  }

  lifecycle {
    ignore_changes = [source_details[0].source_id, metadata, fault_domain]
  }
}

resource "oci_load_balancer_load_balancer" "web" {
  count                      = var.scale_out ? 1 : 0
  compartment_id             = local.compartment_id
  display_name               = "${var.name}-lb"
  shape                      = "flexible"
  subnet_ids                 = [local.subnet_id]
  network_security_group_ids = [oci_core_network_security_group.scaleout[0].id]
  is_private                 = false

  shape_details {
    minimum_bandwidth_in_mbps = var.lb_min_mbps
    maximum_bandwidth_in_mbps = var.lb_max_mbps
  }
}

resource "oci_load_balancer_backend_set" "web" {
  count            = var.scale_out ? 1 : 0
  load_balancer_id = oci_load_balancer_load_balancer.web[0].id
  name             = "caddy-8080"
  policy           = "LEAST_CONNECTIONS"

  health_checker {
    protocol          = "HTTP"
    port              = 8080
    url_path          = "/api/health"
    return_code       = 200
    interval_ms       = 10000
    timeout_in_millis = 5000
    retries           = 3
  }
}

resource "oci_load_balancer_backend" "vm1" {
  count            = var.scale_out ? 1 : 0
  load_balancer_id = oci_load_balancer_load_balancer.web[0].id
  backendset_name  = oci_load_balancer_backend_set.web[0].name
  ip_address       = local.vm1_private_ip
  port             = 8080
}

resource "oci_load_balancer_backend" "vm2" {
  # With autoscale on, the Instance Pool serves extra traffic and VM2 is only the golden image source.
  count            = var.scale_out && !var.autoscale ? 1 : 0
  load_balancer_id = oci_load_balancer_load_balancer.web[0].id
  backendset_name  = oci_load_balancer_backend_set.web[0].name
  ip_address       = oci_core_instance.api2[0].private_ip
  port             = 8080
}

resource "oci_load_balancer_certificate" "web" {
  count              = var.scale_out && var.lb_cert_path != "" ? 1 : 0
  load_balancer_id   = oci_load_balancer_load_balancer.web[0].id
  certificate_name   = "ctdt-le-${substr(sha1(file(pathexpand(var.lb_cert_path))), 0, 8)}"
  public_certificate = file(pathexpand(var.lb_cert_path))
  private_key        = file(pathexpand(var.lb_key_path))
  ca_certificate     = file(pathexpand(var.lb_chain_path))

  lifecycle {
    create_before_destroy = true
  }
}

resource "oci_load_balancer_listener" "https" {
  count                    = var.scale_out && var.lb_cert_path != "" ? 1 : 0
  load_balancer_id         = oci_load_balancer_load_balancer.web[0].id
  name                     = "https"
  default_backend_set_name = oci_load_balancer_backend_set.web_vm1[0].name # static pages: VM1 only (routing.tf)
  routing_policy_name      = oci_load_balancer_load_balancer_routing_policy.api_split[0].name
  port                     = 443
  protocol                 = "HTTP"

  ssl_configuration {
    certificate_name        = oci_load_balancer_certificate.web[0].certificate_name
    verify_peer_certificate = false
    protocols               = ["TLSv1.2", "TLSv1.3"]
  }

  connection_configuration {
    idle_timeout_in_seconds = 120
  }
}

resource "oci_load_balancer_rule_set" "to_https" {
  count            = var.scale_out ? 1 : 0
  load_balancer_id = oci_load_balancer_load_balancer.web[0].id
  name             = "to_https"

  items {
    action = "REDIRECT"
    conditions {
      attribute_name  = "PATH"
      attribute_value = "/"
      operator        = "FORCE_LONGEST_PREFIX_MATCH"
    }
    redirect_uri {
      protocol = "HTTPS"
      port     = 443
    }
    response_code = 301
  }
}

resource "oci_load_balancer_listener" "http" {
  count                    = var.scale_out ? 1 : 0
  load_balancer_id         = oci_load_balancer_load_balancer.web[0].id
  name                     = "http"
  default_backend_set_name = oci_load_balancer_backend_set.web_vm1[0].name
  port                     = 80
  protocol                 = "HTTP"
  rule_set_names           = [oci_load_balancer_rule_set.to_https[0].name]
}
