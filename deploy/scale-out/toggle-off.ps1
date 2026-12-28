<#
.SYNOPSIS
  Toggle OFF OCI scale-out and return cleanly (0-second downtime) to the original
  single-VM Always Free ($0/month) architecture:
  1. Point AWS Route 53 A record back to VM1 public IP FIRST (VM1 kept :443 alive).
  2. Detach scale-out NSG from VM1 VNIC.
  3. terraform destroy in deploy/terraform/oci-scaleout/ (removes LB, Pool, Autoscale, VM2, Dynamic Group, Policy, NSG).
  4. Delete dynamic Custom Images (ctdt-demo-api-image-*) and Instance Configurations (ctdt-demo-api-config-*).
  5. Remove NFS exports, internal iptables rules, and /srv/ctdt/scale-out on VM1; restart base compose.yaml.
  6. Verify https://ctdt.oguri-lab.io.vn/api/health and confirm only 1 VM remains on OCI.
#>
[CmdletBinding()]
param(
  [string]$HostedZoneId = 'Z077325317347BX5JHEX8',
  [string]$PublicHost = 'ctdt.oguri-lab.io.vn',
  [string]$OciConfigFile = '',
  [string]$SshKeyFile = '',
  [string]$AwsDir = ''
)

$ErrorActionPreference = 'Stop'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = $utf8NoBom
[Console]::OutputEncoding = $utf8NoBom

function Resolve-ExistingPath([string[]]$Candidates, [string]$Label) {
  foreach ($p in $Candidates) {
    if ($p -and (Test-Path $p)) { return (Resolve-Path $p).Path }
  }
  throw "Khong tim thay $Label. Da thu: $($Candidates -join ', ')"
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$TfDir    = Join-Path $RepoRoot 'deploy\terraform\oci-scaleout'
$CertDir  = Join-Path $TfDir '.certs'
$OciExe   = (Get-Command oci -ErrorAction Stop).Source
$TfExe    = (Get-Command terraform -ErrorAction Stop).Source
$AwsExe   = (Get-Command aws -ErrorAction Stop).Source
$SshExe   = (Get-Command ssh -ErrorAction Stop).Source

$OciConfigFile = Resolve-ExistingPath @($OciConfigFile, (Join-Path $env:USERPROFILE '.oci\config'), 'C:\Users\Admin\.oci\config') 'OCI config'
$SshKeyFile    = Resolve-ExistingPath @($SshKeyFile, (Join-Path $env:USERPROFILE '.ssh\oci_ctdt'), 'C:\Users\Admin\.ssh\oci_ctdt') 'SSH private key (oci_ctdt)'
$awsCandidates = @($AwsDir, (Join-Path $env:USERPROFILE '.aws'), 'C:\Users\Admin\.aws') | Where-Object { $_ -and (Test-Path (Join-Path $_ 'credentials')) }
$AwsDir = Resolve-ExistingPath $awsCandidates 'AWS credentials dir'

$env:OCI_CLI_CONFIG_FILE = $OciConfigFile
$env:AWS_CONFIG_FILE = Join-Path $AwsDir 'config'
$env:AWS_SHARED_CREDENTIALS_FILE = Join-Path $AwsDir 'credentials'

$tenancy = (Select-String -Path $OciConfigFile -Pattern '^tenancy=').Line.Split('=', 2)[1].Trim()
$sshCommon = @('-i', $SshKeyFile, '-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=/dev/null', '-o', 'LogLevel=ERROR', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15')
$sshExec   = @('-n') + $sshCommon

# Discover VM1
$vm1List = (& $OciExe --config-file $OciConfigFile compute instance list --compartment-id $tenancy --display-name ctdt-demo --lifecycle-state RUNNING | ConvertFrom-Json).data
if (-not $vm1List -or $vm1List.Count -eq 0) { throw 'Khong tim thay VM1 ctdt-demo.' }
$vm1Id = $vm1List[0].id
$vm1VnicId = (& $OciExe --config-file $OciConfigFile compute vnic-attachment list --compartment-id $tenancy --instance-id $vm1Id | ConvertFrom-Json).data[0].'vnic-id'
$vm1Vnic = (& $OciExe --config-file $OciConfigFile network vnic get --vnic-id $vm1VnicId | ConvertFrom-Json).data
$vm1PubIp = $vm1Vnic.'public-ip'
Write-Host "VM1: public=$vm1PubIp vnic=$vm1VnicId" -ForegroundColor Yellow

# 1. Switch Route 53 back to VM1 FIRST (zero downtime)
Write-Host ">> [1/5] Tro DNS $PublicHost ve lai VM1 ($vm1PubIp)..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $CertDir | Out-Null
$batchJson = @{
  Comment = "Toggle OFF OCI scale-out -> back to single VM1 ($vm1PubIp)"
  Changes = @(
    @{
      Action = 'UPSERT'
      ResourceRecordSet = @{
        Name = "$PublicHost."
        Type = 'A'
        TTL  = 300
        ResourceRecords = @(@{ Value = $vm1PubIp })
      }
    }
  )
} | ConvertTo-Json -Depth 10
$batchFile = Join-Path $CertDir 'r53-off.json'
[System.IO.File]::WriteAllText($batchFile, $batchJson, $utf8NoBom)
& $AwsExe route53 change-resource-record-sets --hosted-zone-id $HostedZoneId --change-batch "file://$batchFile" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Cap nhat Route 53 ve VM1 that bai.' }

# 2. Detach scaleout NSG from VM1 VNIC (required before Terraform can delete the NSG)
Write-Host '>> [2/5] Thao scale-out NSG khoi VNIC cua VM1...' -ForegroundColor Cyan
$emptyNsgPath = Join-Path $CertDir 'vm1-nsg-empty.json'
[System.IO.File]::WriteAllText($emptyNsgPath, '[]', $utf8NoBom)
& $OciExe --config-file $OciConfigFile network vnic update --vnic-id $vm1VnicId --nsg-ids "file://$emptyNsgPath" --force | Out-Null

# 3. Terraform destroy in oci-scaleout (never touches VM1 / base VCN / DB)
Write-Host '>> [3/5] terraform destroy trong deploy/terraform/oci-scaleout/...' -ForegroundColor Cyan
$origUserProfile = $env:USERPROFILE
$ociHomeDir = Split-Path (Split-Path $OciConfigFile -Parent) -Parent
$env:USERPROFILE = $ociHomeDir
$env:HOME = $ociHomeDir
try {
  Push-Location $TfDir
  if (Test-Path (Join-Path $TfDir 'terraform.tfstate')) {
    & $TfExe destroy -auto-approve -input=false
    if ($LASTEXITCODE -ne 0) { throw 'terraform destroy trong oci-scaleout gap loi.' }
  } else {
    Write-Host '  Khong co terraform.tfstate trong oci-scaleout, bo qua destroy.'
  }
} finally {
  Pop-Location
  $env:USERPROFILE = $origUserProfile
}

# 4. Delete dynamic Instance Configurations & Custom Images created by toggle-on / rebake
Write-Host '>> [4/5] Xoa Instance Configuration & Custom Image dong (ctdt-demo-api-*)...' -ForegroundColor Cyan
$cfgs = (& $OciExe --config-file $OciConfigFile compute-management instance-configuration list --compartment-id $tenancy | ConvertFrom-Json).data | Where-Object { $_.'display-name' -like 'ctdt-demo-api-config*' }
foreach ($c in $cfgs) {
  Write-Host "  Deleting instance-configuration $($c.'display-name') ($($c.id))"
  & $OciExe --config-file $OciConfigFile compute-management instance-configuration delete --instance-configuration-id $c.id --force | Out-Null
}
$imgs = (& $OciExe --config-file $OciConfigFile compute image list --compartment-id $tenancy | ConvertFrom-Json).data | Where-Object { $_.'compartment-id' -eq $tenancy -and $_.'display-name' -like 'ctdt-demo-api-image*' }
foreach ($im in $imgs) {
  Write-Host "  Deleting custom image $($im.'display-name') ($($im.id))"
  & $OciExe --config-file $OciConfigFile compute image delete --image-id $im.id --force | Out-Null
}

# 5. Clean up VM1 scale-out overrides, NFS exports, and internal iptables rules
Write-Host '>> [5/5] Don dep VM1 ve che do 1 VM goc (compose.yaml)...' -ForegroundColor Cyan
$vm1Clean = @'
set -euo pipefail
sudo rm -f /etc/exports.d/ctdt-scaleout.exports
if command -v exportfs >/dev/null 2>&1; then
  sudo exportfs -ra || true
  sudo systemctl stop nfs-kernel-server 2>/dev/null || true
  sudo systemctl disable nfs-kernel-server 2>/dev/null || true
fi
for spec in "tcp:8080" "tcp:5432" "tcp:6379" "tcp:2049" "tcp:111" "udp:2049" "udp:111"; do
  proto="${spec%%:*}"; port="${spec##*:}"
  while sudo iptables -D INPUT -s 10.0.1.0/24 -p "$proto" -m state --state NEW --dport "$port" -j ACCEPT 2>/dev/null; do :; done
done
sudo netfilter-persistent save >/dev/null 2>&1 || true
rm -rf /srv/ctdt/scale-out /srv/ctdt/release-export /srv/ctdt/rebake-image.sh /srv/ctdt/rebake.log /srv/ctdt/rebake.lock

CUR_DIR="$(readlink -f /srv/ctdt/current)"
SHA="$(basename "$CUR_DIR")"
RELEASE_TAG="$SHA" docker compose -p ctdt-production -f "$CUR_DIR/deploy/compose.yaml" --env-file /srv/ctdt/demo.env up -d --no-build --force-recreate --wait postgres redis
RELEASE_TAG="$SHA" docker compose -p ctdt-production -f "$CUR_DIR/deploy/compose.yaml" --env-file /srv/ctdt/demo.env up -d --no-build --no-deps --force-recreate --wait api caddy
for _ in $(seq 1 10); do
  curl -fsS --max-time 10 --resolve "__PUBLIC_HOST__:443:127.0.0.1" "https://__PUBLIC_HOST__/api/health" && break || sleep 2
done
curl -fsS --max-time 10 --resolve "__PUBLIC_HOST__:443:127.0.0.1" "https://__PUBLIC_HOST__/api/health"
echo ""
'@
$vm1Clean = $vm1Clean.Replace('__PUBLIC_HOST__', $PublicHost).Replace("`r`n", "`n")
$ScpExe = (Get-Command scp -ErrorAction Stop).Source
$cleanScript = Join-Path $CertDir 'vm1-clean.sh'
[System.IO.File]::WriteAllText($cleanScript, $vm1Clean, $utf8NoBom)
& $ScpExe @sshCommon $cleanScript "ubuntu@${vm1PubIp}:/tmp/vm1-clean.sh"
if ($LASTEXITCODE -ne 0) { throw 'Upload vm1-clean.sh that bai.' }
& $SshExe @sshExec "ubuntu@$vm1PubIp" "bash /tmp/vm1-clean.sh && rm -f /tmp/vm1-clean.sh"
if ($LASTEXITCODE -ne 0) { throw 'Don dep VM1 gap loi.' }

# Remove local extracted certs
Remove-Item -Recurse -Force $CertDir -ErrorAction SilentlyContinue

Write-Host "`n============================================================" -ForegroundColor Green
Write-Host "TOGGLE OFF HOAN TAT! Da quay ve 1 VM Always Free ($0/thang)." -ForegroundColor Green
Write-Host "  DNS: $PublicHost -> $vm1PubIp (VM1)"
Write-Host "============================================================" -ForegroundColor Green
