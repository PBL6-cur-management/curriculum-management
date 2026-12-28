# Autoscaling tier (report section 2.2.3):
# Instance Pool (default min=1, max=3) attached to LB backend set caddy-8080 (:8080)
# + CPU threshold Autoscaling (>70% -> +1 VM, <30% -> -1 VM, cooldown 300s).

data "oci_core_instance_configurations" "api" {
  count          = var.scale_out && var.autoscale && var.pool_instance_config_id == "" ? 1 : 0
  compartment_id = local.compartment_id
}

locals {
  discovered_api_configs = var.scale_out && var.autoscale && var.pool_instance_config_id == "" ? [
    for c in data.oci_core_instance_configurations.api[0].instance_configurations : c
    if startswith(c.display_name, "${var.name}-api-config")
  ] : []

  selected_instance_config_id = var.pool_instance_config_id != "" ? var.pool_instance_config_id : (
    length(local.discovered_api_configs) > 0 ? local.discovered_api_configs[0].id : ""
  )
}

resource "oci_core_instance_pool" "api" {
  count                     = var.scale_out && var.autoscale ? 1 : 0
  compartment_id            = local.compartment_id
  instance_configuration_id = local.selected_instance_config_id
  display_name              = "${var.name}-api-pool"
  size                      = var.pool_min

  placement_configurations {
    availability_domain = local.ad_name
    primary_subnet_id   = local.subnet_id
  }

  load_balancers {
    load_balancer_id = oci_load_balancer_load_balancer.web[0].id
    backend_set_name = oci_load_balancer_backend_set.web[0].name
    port             = 8080
    vnic_selection   = "PrimaryVnic"
  }

  lifecycle {
    ignore_changes = [size, instance_configuration_id] # autoscaler owns size; rebake-image.sh owns config
  }
}

resource "oci_autoscaling_auto_scaling_configuration" "api" {
  count                = var.scale_out && var.autoscale ? 1 : 0
  compartment_id       = local.compartment_id
  display_name         = "${var.name}-api-autoscale"
  cool_down_in_seconds = 300
  is_enabled           = true

  auto_scaling_resources {
    id   = oci_core_instance_pool.api[0].id
    type = "instancePool"
  }

  policies {
    display_name = "cpu-threshold"
    policy_type  = "threshold"

    capacity {
      initial = var.pool_min
      min     = var.pool_min
      max     = var.pool_max
    }

    rules {
      display_name = "scale-out-cpu-70"
      action {
        type  = "CHANGE_COUNT_BY"
        value = 1
      }
      metric {
        metric_type = "CPU_UTILIZATION"
        threshold {
          operator = "GT"
          value    = 70
        }
      }
    }

    rules {
      display_name = "scale-in-cpu-30"
      action {
        type  = "CHANGE_COUNT_BY"
        value = -1
      }
      metric {
        metric_type = "CPU_UTILIZATION"
        threshold {
          operator = "LT"
          value    = 30
        }
      }
    }
  }
}
