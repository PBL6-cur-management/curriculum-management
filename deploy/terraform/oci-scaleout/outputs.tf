output "vm1_id" {
  value = local.vm1_id
}

output "vm1_vnic_id" {
  value = local.vm1_vnic_id
}

output "vm1_private_ip" {
  value = local.vm1_private_ip
}

output "vm1_public_ip" {
  value = local.vm1_public_ip
}

output "scaleout_nsg_id" {
  value = var.scale_out ? oci_core_network_security_group.scaleout[0].id : null
}

output "lb_id" {
  value = var.scale_out ? oci_load_balancer_load_balancer.web[0].id : null
}

output "lb_public_ip" {
  value = var.scale_out ? oci_load_balancer_load_balancer.web[0].ip_address_details[0].ip_address : null
}

output "api2_id" {
  value = var.scale_out ? oci_core_instance.api2[0].id : null
}

output "api2_public_ip" {
  value = var.scale_out ? oci_core_instance.api2[0].public_ip : null
}

output "api2_private_ip" {
  value = var.scale_out ? oci_core_instance.api2[0].private_ip : null
}

output "api_pool_id" {
  value = var.scale_out && var.autoscale ? oci_core_instance_pool.api[0].id : null
}
