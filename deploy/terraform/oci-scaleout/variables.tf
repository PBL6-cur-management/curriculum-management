variable "oci_profile" {
  description = "Profile name in ~/.oci/config."
  type        = string
  default     = "DEFAULT"
}

variable "region" {
  description = "OCI region where VM1 runs (e.g. ap-singapore-1)."
  type        = string
}

variable "tenancy_ocid" {
  description = "Tenancy OCID (the 'tenancy=' line of ~/.oci/config)."
  type        = string
}

variable "compartment_ocid" {
  description = "Compartment OCID. Empty uses tenancy root compartment."
  type        = string
  default     = ""
}

variable "name" {
  description = "Display-name prefix matching the base stack (e.g. ctdt-demo)."
  type        = string
  default     = "ctdt-demo"
}

variable "availability_domain_index" {
  description = "0-based availability domain index."
  type        = number
  default     = 0
}

# ---------- Master Toggles ----------

variable "scale_out" {
  description = "Toggle ON to create Flexible LB, Routing Policy, NSG, and VM2 golden host."
  type        = bool
  default     = false
}

variable "autoscale" {
  description = "Toggle ON (requires scale_out = true) to stop VM2 as golden image and run Instance Pool + Autoscaling + Dynamic Group rebake."
  type        = bool
  default     = false
}

# ---------- Load Balancer (Option A default: 10-10 Mbps Always Free $0/month) ----------

variable "lb_min_mbps" {
  description = "Flexible LB minimum bandwidth in Mbps."
  type        = number
  default     = 10
}

variable "lb_max_mbps" {
  description = "Flexible LB maximum bandwidth in Mbps. 10 = Always Free ($0/mo); 100 = report peak config (~$0.30/day)."
  type        = number
  default     = 10

  validation {
    condition     = var.lb_max_mbps >= 10 && var.lb_max_mbps <= 100
    error_message = "lb_max_mbps must be between 10 (Always Free) and 100."
  }
}

variable "lb_cert_path" {
  description = "Local PEM leaf certificate copied from Caddy on VM1 (outside git)."
  type        = string
  default     = ""
}

variable "lb_chain_path" {
  description = "Local PEM intermediate CA chain copied from Caddy on VM1 (outside git)."
  type        = string
  default     = ""
}

variable "lb_key_path" {
  description = "Local PEM private key copied from Caddy on VM1 (outside git)."
  type        = string
  default     = ""
}

# ---------- Compute (ARM64 Always Free A1.Flex by default; matches VM1 aarch64) ----------

variable "api2_shape" {
  description = "Shape for VM2 golden host and pool members. Default VM.Standard.A1.Flex stays within Always Free."
  type        = string
  default     = "VM.Standard.A1.Flex"
}

variable "api2_ocpus" {
  description = "OCPUs per API scale-out VM."
  type        = number
  default     = 1
}

variable "api2_memory_gb" {
  description = "RAM in GB per API scale-out VM."
  type        = number
  default     = 6
}

variable "api2_boot_volume_gb" {
  description = "Boot volume in GB per API scale-out VM (50 GB keeps VM1 + VM2 + Pool <= 200 GB Always Free)."
  type        = number
  default     = 50
}

variable "api2_fault_domain" {
  description = "Optional FAULT-DOMAIN-1..3 for VM2 to work around per-FD A1 capacity."
  type        = string
  default     = ""

  validation {
    condition     = contains(["", "FAULT-DOMAIN-1", "FAULT-DOMAIN-2", "FAULT-DOMAIN-3"], var.api2_fault_domain)
    error_message = "api2_fault_domain must be empty or FAULT-DOMAIN-1..3."
  }
}

variable "ssh_public_key_paths" {
  description = "Public SSH keys authorized for ubuntu on VM2 and pool VMs."
  type        = list(string)
  default     = ["~/.ssh/oci_ctdt.pub", "~/.ssh/ctdt_ci.pub"]
}

# ---------- Instance Pool & Autoscaling ----------

variable "pool_min" {
  description = "Minimum (and initial) number of API VMs in the Instance Pool."
  type        = number
  default     = 1
}

variable "pool_max" {
  description = "Maximum number of API VMs in the Instance Pool (report: 3 pool VMs + VM1 = 4 API nodes)."
  type        = number
  default     = 3

  validation {
    condition     = var.pool_max >= 1 && var.pool_max <= 3
    error_message = "pool_max must be 1..3."
  }
}

variable "pool_instance_config_id" {
  description = "Optional explicit Instance Configuration OCID; if empty, uses latest <name>-api-config*."
  type        = string
  default     = ""
}
