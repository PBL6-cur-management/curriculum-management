# Instance-principal permissions for VM1 to re-bake the autoscale custom image after each deploy.

resource "oci_identity_dynamic_group" "vm1" {
  count          = var.scale_out && var.autoscale ? 1 : 0
  compartment_id = var.tenancy_ocid
  name           = "${var.name}-vm1"
  description    = "VM1 of ${var.name}: re-bakes the autoscale image after each deploy"
  matching_rule  = "instance.id = '${local.vm1_id}'"
}

resource "oci_identity_policy" "vm1_rebake" {
  count          = var.scale_out && var.autoscale ? 1 : 0
  compartment_id = local.compartment_id
  name           = "${var.name}-vm1-rebake"
  description    = "Let VM1 start/stop the golden VM, create images and instance configurations, update the pool"
  statements = [
    "Allow dynamic-group ${oci_identity_dynamic_group.vm1[0].name} to manage instance-family in compartment id ${local.compartment_id}",
    "Allow dynamic-group ${oci_identity_dynamic_group.vm1[0].name} to manage compute-management-family in compartment id ${local.compartment_id}",
    "Allow dynamic-group ${oci_identity_dynamic_group.vm1[0].name} to use virtual-network-family in compartment id ${local.compartment_id}",
  ]
}
