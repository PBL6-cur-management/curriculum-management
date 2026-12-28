# Independent scale-out toggle stack: reads existing VCN, public subnet, and VM1 (ctdt-demo)
# via data sources only. Turning this stack ON or OFF (terraform destroy) never modifies or
# replaces VM1, its boot volume, PostgreSQL, Redis, or the base VCN/Security List.

locals {
  compartment_id = var.compartment_ocid != "" ? var.compartment_ocid : var.tenancy_ocid
  ssh_keys       = join("\n", [for path in var.ssh_public_key_paths : trimspace(file(pathexpand(path)))])

  ad_name     = data.oci_identity_availability_domains.all.availability_domains[var.availability_domain_index].name
  vcn_id      = data.oci_core_vcns.base.virtual_networks[0].id
  subnet_id   = data.oci_core_subnets.public.subnets[0].id
  subnet_cidr = data.oci_core_subnets.public.subnets[0].cidr_block

  vm1_id         = data.oci_core_instances.vm1.instances[0].id
  vm1_vnic_id    = data.oci_core_vnic_attachments.vm1.vnic_attachments[0].vnic_id
  vm1_private_ip = data.oci_core_vnic.vm1.private_ip_address
  vm1_public_ip  = data.oci_core_vnic.vm1.public_ip_address
}

data "oci_identity_availability_domains" "all" {
  compartment_id = var.tenancy_ocid
}

data "oci_core_vcns" "base" {
  compartment_id = local.compartment_id
  display_name   = "${var.name}-vcn"
  state          = "AVAILABLE"
}

data "oci_core_subnets" "public" {
  compartment_id = local.compartment_id
  vcn_id         = local.vcn_id
  display_name   = "${var.name}-public"
  state          = "AVAILABLE"
}

data "oci_core_instances" "vm1" {
  compartment_id = local.compartment_id
  display_name   = var.name
  state          = "RUNNING"
}

data "oci_core_vnic_attachments" "vm1" {
  compartment_id = local.compartment_id
  instance_id    = local.vm1_id
}

data "oci_core_vnic" "vm1" {
  vnic_id = local.vm1_vnic_id
}

data "oci_core_images" "api2_ubuntu" {
  count                    = var.scale_out ? 1 : 0
  compartment_id           = local.compartment_id
  operating_system         = "Canonical Ubuntu"
  operating_system_version = "24.04"
  shape                    = var.api2_shape
  sort_by                  = "TIMECREATED"
  sort_order               = "DESC"
}

# ---------- Dedicated NSG for internal scale-out traffic (leaves base Security List untouched) ----------

resource "oci_core_network_security_group" "scaleout" {
  count          = var.scale_out ? 1 : 0
  compartment_id = local.compartment_id
  vcn_id         = local.vcn_id
  display_name   = "${var.name}-scaleout-nsg"
}

resource "oci_core_network_security_group_security_rule" "internal_tcp" {
  count                     = var.scale_out ? 1 : 0
  network_security_group_id = oci_core_network_security_group.scaleout[0].id
  direction                 = "INGRESS"
  protocol                  = "6" # TCP: Caddy :8080, Postgres :5432, Redis :6379, NFS :2049/:111
  source                    = local.subnet_cidr
  source_type               = "CIDR_BLOCK"
  description               = "Subnet-internal TCP for LB, API pool, Postgres, Redis, and NFS"
}

resource "oci_core_network_security_group_security_rule" "internal_udp" {
  count                     = var.scale_out ? 1 : 0
  network_security_group_id = oci_core_network_security_group.scaleout[0].id
  direction                 = "INGRESS"
  protocol                  = "17" # UDP: NFS rpcbind/nfsd
  source                    = local.subnet_cidr
  source_type               = "CIDR_BLOCK"
  description               = "Subnet-internal UDP for NFS"
}

resource "oci_core_network_security_group_security_rule" "egress_all" {
  count                     = var.scale_out ? 1 : 0
  network_security_group_id = oci_core_network_security_group.scaleout[0].id
  direction                 = "EGRESS"
  protocol                  = "all"
  destination               = "0.0.0.0/0"
  destination_type          = "CIDR_BLOCK"
  description               = "Allow all outbound traffic"
}
