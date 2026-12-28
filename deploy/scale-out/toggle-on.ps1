<#
.SYNOPSIS
  Toggle ON full OCI scale-out infrastructure matching report section 2.2.3 & 3.3.1:
  - OCI Flexible Load Balancer (default 10-10 Mbps Always Free, configurable via -LbMaxMbps)
  - Routing Policy: /* -> web-vm1 (VM1 only), /api/* -> caddy-8080 (VM1 + Instance Pool, LEAST_CONNECTIONS)
  - VM1 NFS (:2049) + Postgres/Redis private bind + Caddy :443 & :8080
  - VM2 Golden (VM.Standard.A1.Flex 1 OCPU / 6 GB / 50 GB, STOPPED once pool is active)
  - Custom Image + Instance Configuration + Instance Pool (min=1, max=3) + Autoscaling (>70% / <30%, 300s)
  - Dynamic Group + IAM Policy for instance-principal rebake
  - AWS Route 53 A record -> LB public IP (only switched after LB healthchecks pass)
#>
[CmdletBinding()]
param(
  [int]$LbMaxMbps = 10,
  [bool]$EnableAutoscale = $true,
  [string]$Api2Shape = 'VM.Standard.A1.Flex',
  [int]$Api2Ocpus = 1,
  [int]$Api2MemoryGb = 6,
  [string]$HostedZoneId = 'Z077325317347BX5JHEX8',
  [string]$PublicHost = 'ctdt.oguri-lab.io.vn',
  [string]$OciConfigFile = '',
  [string]$SshKeyFile = '',
  [string]$AwsDir = '',
  [switch]$SkipDnsSwitch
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

function Invoke-Checked([string]$Exe, [string[]]$ArgsList, [string]$Desc) {
  Write-Host ">> $Desc" -ForegroundColor Cyan
  & $Exe @ArgsList
  if ($LASTEXITCODE -ne 0) { throw "Loi khi chay ($LASTEXITCODE): $Desc" }
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$TfDir    = Join-Path $RepoRoot 'deploy\terraform\oci-scaleout'
$CertDir  = Join-Path $TfDir '.certs'
$OciExe   = (Get-Command oci -ErrorAction Stop).Source
$TfExe    = (Get-Command terraform -ErrorAction Stop).Source
$AwsExe   = (Get-Command aws -ErrorAction Stop).Source
$SshExe   = (Get-Command ssh -ErrorAction Stop).Source
$ScpExe   = (Get-Command scp -ErrorAction Stop).Source

$OciConfigFile = Resolve-ExistingPath @($OciConfigFile, (Join-Path $env:USERPROFILE '.oci\config'), 'C:\Users\Admin\.oci\config') 'OCI config'
$SshKeyFile    = Resolve-ExistingPath @($SshKeyFile, (Join-Path $env:USERPROFILE '.ssh\oci_ctdt'), 'C:\Users\Admin\.ssh\oci_ctdt') 'SSH private key (oci_ctdt)'
$SshPubOci     = Resolve-ExistingPath @("$SshKeyFile.pub", 'C:\Users\Admin\.ssh\oci_ctdt.pub') 'SSH public key (oci_ctdt.pub)'
$SshPubCi      = Resolve-ExistingPath @((Join-Path (Split-Path $SshKeyFile) 'ctdt_ci.pub'), 'C:\Users\Admin\.ssh\ctdt_ci.pub') 'SSH public key (ctdt_ci.pub)'
$awsCandidates = @($AwsDir, (Join-Path $env:USERPROFILE '.aws'), 'C:\Users\Admin\.aws') | Where-Object { $_ -and (Test-Path (Join-Path $_ 'credentials')) }
$AwsDir = Resolve-ExistingPath $awsCandidates 'AWS credentials dir'

$env:OCI_CLI_CONFIG_FILE = $OciConfigFile
$env:AWS_CONFIG_FILE = Join-Path $AwsDir 'config'
$env:AWS_SHARED_CREDENTIALS_FILE = Join-Path $AwsDir 'credentials'

# Read tenancy + region from OCI config (never prints key_file/fingerprint)
$tenancy = (Select-String -Path $OciConfigFile -Pattern '^tenancy=').Line.Split('=', 2)[1].Trim()
$region  = (Select-String -Path $OciConfigFile -Pattern '^region=').Line.Split('=', 2)[1].Trim()
Write-Host "OCI Region: $region | Shape: $Api2Shape ($Api2Ocpus OCPU / $Api2MemoryGb GB) | LB: 10-$LbMaxMbps Mbps | Autoscale: $EnableAutoscale" -ForegroundColor Green

# Discover VM1 live from OCI
$vm1List = (& $OciExe --config-file $OciConfigFile compute instance list --compartment-id $tenancy --display-name ctdt-demo --lifecycle-state RUNNING | ConvertFrom-Json).data
if (-not $vm1List -or $vm1List.Count -eq 0) { throw 'Khong tim thay VM1 ctdt-demo dang RUNNING tren OCI.' }
$vm1Id = $vm1List[0].id
$vm1VnicAtt = (& $OciExe --config-file $OciConfigFile compute vnic-attachment list --compartment-id $tenancy --instance-id $vm1Id | ConvertFrom-Json).data[0]
$vm1VnicId = $vm1VnicAtt.'vnic-id'
$vm1Vnic = (& $OciExe --config-file $OciConfigFile network vnic get --vnic-id $vm1VnicId | ConvertFrom-Json).data
$vm1PubIp  = $vm1Vnic.'public-ip'
$vm1PrivIp = $vm1Vnic.'private-ip'
Write-Host "VM1 discovered: id=$vm1Id public=$vm1PubIp private=$vm1PrivIp vnic=$vm1VnicId" -ForegroundColor Yellow

$sshCommon = @('-i', $SshKeyFile, '-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=/dev/null', '-o', 'LogLevel=ERROR', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15')
$sshExec   = @('-n') + $sshCommon

# 1. Extract Caddy Let's Encrypt certificate from VM1 for the LB
New-Item -ItemType Directory -Force -Path $CertDir | Out-Null
$fullCertPath = Join-Path $CertDir 'fullchain.pem'
$leafCertPath = Join-Path $CertDir 'leaf.pem'
$chainPath    = Join-Path $CertDir 'chain.pem'
$keyPath      = Join-Path $CertDir 'privkey.pem'

Write-Host '>> Trich xuat chung chi TLS tu Caddy tren VM1...' -ForegroundColor Cyan
$certContent = & $SshExe @sshCommon "ubuntu@$vm1PubIp" "docker exec ctdt-production-caddy-1 cat /data/caddy/certificates/acme-v02.api.letsencrypt.org-directory/$PublicHost/$PublicHost.crt"
if ($LASTEXITCODE -ne 0 -or -not $certContent) { throw 'Khong doc duoc chung chi TLS tu Caddy tren VM1.' }
$keyContent = & $SshExe @sshCommon "ubuntu@$vm1PubIp" "docker exec ctdt-production-caddy-1 cat /data/caddy/certificates/acme-v02.api.letsencrypt.org-directory/$PublicHost/$PublicHost.key"
if ($LASTEXITCODE -ne 0 -or -not $keyContent) { throw 'Khong doc duoc private key TLS tu Caddy tren VM1.' }

$fullPem = ($certContent -join "`n").Trim() + "`n"
$keyPem  = ($keyContent -join "`n").Trim() + "`n"
[System.IO.File]::WriteAllText($fullCertPath, $fullPem, $utf8NoBom)
[System.IO.File]::WriteAllText($keyPath, $keyPem, $utf8NoBom)

$pemBlocks = [regex]::Matches($fullPem, '-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----') | ForEach-Object { $_.Value }
if ($pemBlocks.Count -lt 2) { throw "Chung chi Caddy chi co $($pemBlocks.Count) block PEM, can leaf + intermediate chain." }
[System.IO.File]::WriteAllText($leafCertPath, ($pemBlocks[0] + "`n"), $utf8NoBom)
[System.IO.File]::WriteAllText($chainPath, (($pemBlocks[1..($pemBlocks.Count - 1)] -join "`n") + "`n"), $utf8NoBom)
Write-Host "TLS certs saved locally in $CertDir (leaf + $($pemBlocks.Count - 1) chain certs)." -ForegroundColor Green

# 2. Write terraform.tfvars (gitignored) with Phase 1: scale_out=true, autoscale=false
function Write-TfVars([bool]$ScaleOutVal, [bool]$AutoscaleVal, [string]$FaultDomainVal, [string]$ConfigIdVal) {
  $pCert  = ($leafCertPath -replace '\\', '/')
  $pChain = ($chainPath -replace '\\', '/')
  $pKey   = ($keyPath -replace '\\', '/')
  $pOci   = ($SshPubOci -replace '\\', '/')
  $pCi    = ($SshPubCi -replace '\\', '/')
  $tfvars = @"
region                  = "$region"
tenancy_ocid            = "$tenancy"
scale_out               = $($ScaleOutVal.ToString().ToLower())
autoscale               = $($AutoscaleVal.ToString().ToLower())
lb_max_mbps             = $LbMaxMbps
api2_shape              = "$Api2Shape"
api2_ocpus              = $Api2Ocpus
api2_memory_gb          = $Api2MemoryGb
api2_boot_volume_gb     = 50
api2_fault_domain       = "$FaultDomainVal"
pool_min                = 1
pool_max                = 3
pool_instance_config_id = "$ConfigIdVal"
lb_cert_path            = "$pCert"
lb_chain_path           = "$pChain"
lb_key_path             = "$pKey"
ssh_public_key_paths    = ["$pOci", "$pCi"]
"@
  [System.IO.File]::WriteAllText((Join-Path $TfDir 'terraform.tfvars'), $tfvars, $utf8NoBom)
}

# Terraform OCI provider reads ~/.oci/config unless OCI_CONFIG_FILE / USERPROFILE points there.
$origUserProfile = $env:USERPROFILE
$ociHomeDir = Split-Path (Split-Path $OciConfigFile -Parent) -Parent
$env:USERPROFILE = $ociHomeDir
$env:HOME = $ociHomeDir

try {
  Push-Location $TfDir
  Invoke-Checked $TfExe @('init', '-input=false') 'terraform init (oci-scaleout)'

  # Phase 1: create LB + NSG + Routing Policy + VM2 (rotate fault domains on A1 capacity error)
  $phase1Ok = $false
  $fdCandidates = @('', 'FAULT-DOMAIN-1', 'FAULT-DOMAIN-2', 'FAULT-DOMAIN-3')
  foreach ($fd in $fdCandidates) {
    Write-TfVars -ScaleOutVal $true -AutoscaleVal $false -FaultDomainVal $fd -ConfigIdVal ''
    Write-Host ">> Phase 1 terraform apply (scale_out=true, autoscale=false, fd='$fd')..." -ForegroundColor Cyan
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $out = & $TfExe apply -auto-approve -input=false -no-color 2>&1
    $tfExit = $LASTEXITCODE
    $ErrorActionPreference = $prevEap
    $out | ForEach-Object { Write-Host "$_" }
    if ($tfExit -eq 0) { $phase1Ok = $true; break }
    $joined = ($out | Out-String)
    if ($joined -match 'Out of host capacity|OutOfHostCapacity') {
      Write-Warning "Fault domain '$fd' bao Out of host capacity cho $Api2Shape, thu FD tiep theo..."
      continue
    }
    throw "Terraform Phase 1 that bai (exit=$tfExit)."
  }
  if (-not $phase1Ok) {
    throw "Ca 3 Fault Domain deu het capacity cho $Api2Shape. Ban co the chay lai voi -Api2Shape VM.Standard.E5.Flex neu chap nhan tra phi ~1.1 USD/ngay."
  }

  $tfOut = (& $TfExe output -json | ConvertFrom-Json)
  $nsgId     = $tfOut.scaleout_nsg_id.value
  $lbId      = $tfOut.lb_id.value
  $lbIp      = $tfOut.lb_public_ip.value
  $api2Id    = $tfOut.api2_id.value
  $api2PubIp = $tfOut.api2_public_ip.value
  $api2PrivIp = $tfOut.api2_private_ip.value
  Write-Host "Phase 1 OK! LB=$lbIp | VM2=$api2PubIp (priv=$api2PrivIp) | NSG=$nsgId" -ForegroundColor Green

  # 3. Attach scaleout NSG to VM1 VNIC (leaves base Security List untouched)
  $nsgJsonPath = Join-Path $CertDir 'vm1-nsg.json'
  [System.IO.File]::WriteAllText($nsgJsonPath, "[`"$nsgId`"]", $utf8NoBom)
  Invoke-Checked $OciExe @('--config-file', $OciConfigFile, 'network', 'vnic', 'update', '--vnic-id', $vm1VnicId, '--nsg-ids', "file://$nsgJsonPath", '--force') 'Gan NSG scale-out vao VNIC cua VM1'

  # 4. Configure VM1: NFS (:2049), iptables 10.0.1.0/24, compose.vm1.override.yaml, release-export
  Write-Host '>> Cau hinh VM1 (NFS, iptables noi bo, Caddy :8080, Postgres/Redis private bind)...' -ForegroundColor Cyan
  & $SshExe @sshCommon "ubuntu@$vm1PubIp" "mkdir -p /srv/ctdt/scale-out /srv/ctdt/release-export"
  Invoke-Checked $ScpExe (@($sshCommon) + @(
    (Join-Path $RepoRoot 'deploy\scale-out\Caddyfile.vm1'),
    (Join-Path $RepoRoot 'deploy\scale-out\compose.vm1.override.yaml'),
    (Join-Path $RepoRoot 'deploy\scale-out\rebake-image.sh'),
    "ubuntu@${vm1PubIp}:/srv/ctdt/scale-out/"
  )) 'Upload cau hinh scale-out len VM1'

  $vm1Setup = @'
set -euo pipefail
VM1_IP="__VM1_PRIV_IP__"
sed -i 's/\r$//' /srv/ctdt/scale-out/Caddyfile.vm1 /srv/ctdt/scale-out/compose.vm1.override.yaml /srv/ctdt/scale-out/rebake-image.sh
chmod +x /srv/ctdt/scale-out/rebake-image.sh

if ! grep -q '^VM1_PRIVATE_IP=' /srv/ctdt/demo.env; then
  echo "VM1_PRIVATE_IP=$VM1_IP" | sudo tee -a /srv/ctdt/demo.env >/dev/null
else
  sudo sed -i "s/^VM1_PRIVATE_IP=.*/VM1_PRIVATE_IP=$VM1_IP/" /srv/ctdt/demo.env
fi

if ! dpkg -l nfs-kernel-server 2>/dev/null | grep -q '^ii'; then
  sudo apt-get update -qq
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nfs-kernel-server
fi

sudo mkdir -p /etc/exports.d
sudo tee /etc/exports.d/ctdt-scaleout.exports >/dev/null <<EOF
/srv/ctdt/files 10.0.1.0/24(rw,sync,no_subtree_check,no_root_squash)
/srv/ctdt/release-export 10.0.1.0/24(ro,sync,no_subtree_check,no_root_squash)
EOF
sudo chmod 755 /srv /srv/ctdt /srv/ctdt/release-export
sudo chmod 777 /srv/ctdt/files
sudo exportfs -ra
sudo systemctl enable --now nfs-kernel-server

# Open internal subnet ports on VM1 iptables
for spec in "tcp:8080" "tcp:5432" "tcp:6379" "tcp:2049" "tcp:111" "udp:2049" "udp:111"; do
  proto="${spec%%:*}"; port="${spec##*:}"
  if ! sudo iptables -C INPUT -s 10.0.1.0/24 -p "$proto" -m state --state NEW --dport "$port" -j ACCEPT 2>/dev/null; then
    reject=$(sudo iptables -L INPUT --line-numbers -n | awk '$2 == "REJECT" { print $1; exit }')
    sudo iptables -I INPUT "${reject:-1}" -s 10.0.1.0/24 -p "$proto" -m state --state NEW --dport "$port" -j ACCEPT
  fi
done
sudo netfilter-persistent save >/dev/null 2>&1 || true

# Export current release bundle for pool-sync.sh
CUR_DIR="$(readlink -f /srv/ctdt/current)"
SHA="$(basename "$CUR_DIR")"
tar -czf "/srv/ctdt/release-export/release-$SHA.tgz.tmp" -C "$CUR_DIR" source deploy
mv "/srv/ctdt/release-export/release-$SHA.tgz.tmp" "/srv/ctdt/release-export/release-$SHA.tgz"
echo "$SHA" > /srv/ctdt/release-export/current.sha

# Restart VM1 stack with override (keeps :443 AND adds :8080, private :5432, :6379)
RELEASE_TAG="$SHA" docker compose -p ctdt-production \
  -f "$CUR_DIR/deploy/compose.yaml" \
  -f /srv/ctdt/scale-out/compose.vm1.override.yaml \
  --env-file /srv/ctdt/demo.env up -d --no-build --wait postgres redis
RELEASE_TAG="$SHA" docker compose -p ctdt-production \
  -f "$CUR_DIR/deploy/compose.yaml" \
  -f /srv/ctdt/scale-out/compose.vm1.override.yaml \
  --env-file /srv/ctdt/demo.env up -d --no-deps --no-build --force-recreate --wait api caddy

# Verify both :8080 (for LB) and :443 (existing origin)
for _ in $(seq 1 10); do
  curl -fsS -m 5 "http://$VM1_IP:8080/api/health" && break || sleep 2
done
curl -fsS -m 5 "http://$VM1_IP:8080/api/health"
echo ""
echo "VM1_READY SHA=$SHA"
'@
  $vm1Setup = $vm1Setup.Replace('__VM1_PRIV_IP__', $vm1PrivIp).Replace("`r`n", "`n")
  $vm1ScriptPath = Join-Path $CertDir 'vm1-setup.sh'
  [System.IO.File]::WriteAllText($vm1ScriptPath, $vm1Setup, $utf8NoBom)
  Invoke-Checked $ScpExe (@($sshCommon) + @($vm1ScriptPath, "ubuntu@${vm1PubIp}:/tmp/vm1-setup.sh")) 'Upload vm1-setup.sh'
  $vm1Out = & $SshExe @sshExec "ubuntu@$vm1PubIp" "bash /tmp/vm1-setup.sh && rm -f /tmp/vm1-setup.sh"
  $vm1Out | ForEach-Object { Write-Host $_ }
  if ($LASTEXITCODE -ne 0) { throw 'Cau hinh VM1 that bai.' }
  $shaMatch = [regex]::Match(($vm1Out -join "`n"), 'VM1_READY SHA=([0-9a-f]{40})')
  if (-not $shaMatch.Success) { throw 'Khong lay duoc current SHA tu VM1.' }
  $curSha = $shaMatch.Groups[1].Value
  $poolTag = "$($curSha.Substring(0,7))-pool"
  Write-Host "VM1 ready on $curSha (poolTag=$poolTag)." -ForegroundColor Green

  # 5. Wait for VM2 cloud-init
  Write-Host ">> Doi cloud-init tren VM2 ($api2PubIp)..." -ForegroundColor Cyan
  $vm2Ready = $false
  for ($i = 1; $i -le 45; $i++) {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $chk = & $SshExe @sshCommon "ubuntu@$api2PubIp" "test -f /srv/ctdt/.cloud-init-done && echo READY" 2>&1
    $ErrorActionPreference = $prevEap
    if (($chk | Out-String) -match 'READY') { $vm2Ready = $true; break }
    Write-Host "  cho VM2 cloud-init ($i/45)..."
    Start-Sleep -Seconds 10
  }
  if (-not $vm2Ready) { throw 'Timeout doi cloud-init tren VM2.' }
  Write-Host 'VM2 cloud-init xong!' -ForegroundColor Green

  # 6. Prepare VM2: env, NFS mount, pool-sync systemd units, and fast ARM64->ARM64 image transfer from VM1
  Write-Host '>> Thiet lap VM2 (NFS mount, demo.env, systemd boot-sync, copy Docker images ARM64)...' -ForegroundColor Cyan
  $tmpEnv = Join-Path $CertDir 'vm2.demo.env'
  $vm1EnvRaw = & $SshExe @sshCommon "ubuntu@$vm1PubIp" "sudo cat /srv/ctdt/demo.env"
  if ($LASTEXITCODE -ne 0) { throw 'Khong doc duoc demo.env tu VM1.' }
  $vm1EnvLines = $vm1EnvRaw | Where-Object { $_ -notmatch '^(RELEASE_TAG|VM1_PRIVATE_IP|VM2_DATABASE_URL)=' }
  $dbLine = ($vm1EnvRaw | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1)
  if (-not $dbLine) { throw 'Khong thay DATABASE_URL trong demo.env cua VM1.' }
  $vm2DbUrl = $dbLine.Substring('DATABASE_URL='.Length).Replace('@postgres:', "@${vm1PrivIp}:")
  $vm2EnvContent = (($vm1EnvLines -join "`n") + "`nVM1_PRIVATE_IP=$vm1PrivIp`nVM2_DATABASE_URL=$vm2DbUrl`nRELEASE_TAG=$poolTag`n")
  [System.IO.File]::WriteAllText($tmpEnv, $vm2EnvContent, $utf8NoBom)

  Invoke-Checked $ScpExe (@($sshCommon) + @($tmpEnv, "ubuntu@${api2PubIp}:/tmp/vm2.demo.env")) 'Copy demo.env sang VM2'
  Remove-Item -Force $tmpEnv -ErrorAction SilentlyContinue

  # Upload latest deploy/scale-out files to VM2 staging dir (overlaid after extracting release tarball)
  & $SshExe @sshCommon "ubuntu@$api2PubIp" "mkdir -p /tmp/scaleout-latest /srv/ctdt/releases/$poolTag/deploy/scale-out"
  Invoke-Checked $ScpExe (@($sshCommon) + @(
    (Join-Path $RepoRoot 'deploy\scale-out\Caddyfile.vm2'),
    (Join-Path $RepoRoot 'deploy\scale-out\compose.vm2.yaml'),
    (Join-Path $RepoRoot 'deploy\scale-out\pool-sync.sh'),
    (Join-Path $RepoRoot 'deploy\scale-out\ctdt-pool-gate.service'),
    (Join-Path $RepoRoot 'deploy\scale-out\ctdt-pool-sync.service'),
    "ubuntu@${api2PubIp}:/tmp/scaleout-latest/"
  )) 'Upload file scale-out sang VM2'

  # Check architectures of VM1 vs VM2: fast image transfer if same arch, else build on VM2 (e.g., E4.Flex x86_64)
  $vm1Arch = ((& $SshExe @sshExec "ubuntu@$vm1PubIp" "uname -m") | Select-Object -Last 1).Trim()
  $vm2Arch = ((& $SshExe @sshExec "ubuntu@$api2PubIp" "uname -m") | Select-Object -Last 1).Trim()
  $sameArch = ($vm1Arch -eq $vm2Arch)
  Write-Host "Arch check: VM1=$vm1Arch | VM2=$vm2Arch | sameArch=$sameArch" -ForegroundColor Yellow

  if ($sameArch) {
    Write-Host ">> Cung kien truc ($vm1Arch): chuyen Docker image truc tiep VM1 -> VM2 qua NFS..." -ForegroundColor Cyan
    $vm1Save = @"
set -euo pipefail
docker save ctdt/backend:$curSha ctdt/frontend:$curSha | gzip -1 > /srv/ctdt/release-export/bootstrap-images.tar.gz.tmp
mv /srv/ctdt/release-export/bootstrap-images.tar.gz.tmp /srv/ctdt/release-export/bootstrap-images.tar.gz
ls -lh /srv/ctdt/release-export/bootstrap-images.tar.gz
"@
    $vm1SavePath = Join-Path $CertDir 'vm1-save.sh'
    [System.IO.File]::WriteAllText($vm1SavePath, $vm1Save.Replace("`r`n", "`n"), $utf8NoBom)
    Invoke-Checked $ScpExe (@($sshCommon) + @($vm1SavePath, "ubuntu@${vm1PubIp}:/tmp/vm1-save.sh")) 'Upload vm1-save.sh'
    & $SshExe @sshExec "ubuntu@$vm1PubIp" "bash /tmp/vm1-save.sh && rm -f /tmp/vm1-save.sh"
    if ($LASTEXITCODE -ne 0) { throw 'Loi export Docker images tren VM1.' }
  } else {
    Write-Host ">> Khac kien truc (VM1=$vm1Arch, VM2=$vm2Arch): VM2 se tu docker compose build ban $vm2Arch tu release-export..." -ForegroundColor Cyan
  }

  $vm2Setup = @'
set -euo pipefail
VM1_IP="__VM1_PRIV_IP__"
CUR_SHA="__CUR_SHA__"
POOL_TAG="__POOL_TAG__"
SAME_ARCH="__SAME_ARCH__"
REL_ROOT="/srv/ctdt/releases/$POOL_TAG"
REL_DIR="$REL_ROOT/deploy/scale-out"

sudo mv /tmp/vm2.demo.env /srv/ctdt/demo.env
sudo chmod 600 /srv/ctdt/demo.env

# Mount NFS files + release-export
sudo mkdir -p /srv/ctdt/files /mnt/ctdt-release
if ! grep -q "$VM1_IP:/srv/ctdt/files" /etc/fstab; then
  echo "$VM1_IP:/srv/ctdt/files /srv/ctdt/files nfs4 rw,_netdev,nofail,soft,timeo=50 0 0" | sudo tee -a /etc/fstab >/dev/null
fi
sudo mount -a || sudo mount -t nfs4 -o rw,soft,timeo=50 "$VM1_IP:/srv/ctdt/files" /srv/ctdt/files
mountpoint -q /srv/ctdt/files
sudo mount -t nfs4 -o ro,soft,timeo=50 "$VM1_IP:/srv/ctdt/release-export" /mnt/ctdt-release

# Order Docker after remote-fs so NFS is mounted before API starts on boot
sudo mkdir -p /etc/systemd/system/docker.service.d
sudo tee /etc/systemd/system/docker.service.d/10-nfs.conf >/dev/null <<EOF
[Unit]
After=remote-fs.target
Wants=remote-fs.target
EOF

# Extract full source/deploy bundle from VM1's NFS release-export, then keep uploaded latest scale-out files
tar -xzf "/mnt/ctdt-release/release-$CUR_SHA.tgz" -C "$REL_ROOT"
cp /tmp/scaleout-latest/* "$REL_DIR/"
sed -i 's/\r$//' "$REL_DIR"/*

cd "$REL_DIR"
if [ "$SAME_ARCH" = "true" ]; then
  gunzip -c /mnt/ctdt-release/bootstrap-images.tar.gz | docker load
  docker tag "ctdt/backend:$CUR_SHA" "ctdt/backend:$POOL_TAG"
  docker tag "ctdt/frontend:$CUR_SHA" "ctdt/frontend:$POOL_TAG"
  docker rmi "ctdt/backend:$CUR_SHA" "ctdt/frontend:$CUR_SHA" >/dev/null || true
  RELEASE_TAG="$POOL_TAG" docker compose -f compose.vm2.yaml --env-file /srv/ctdt/demo.env up -d --no-build --wait
else
  RELEASE_TAG="$POOL_TAG" docker compose -f compose.vm2.yaml --env-file /srv/ctdt/demo.env up -d --build --wait
fi

for _ in $(seq 1 15); do
  curl -fsS -m 5 http://127.0.0.1:8080/api/health && break || sleep 2
done
curl -fsS -m 5 http://127.0.0.1:8080/api/health
echo ""

# Install boot-sync systemd services into VM2 before baking custom image
sudo install -m 755 "$REL_DIR/pool-sync.sh" /usr/local/sbin/ctdt-pool-sync
sudo install -m 644 "$REL_DIR/ctdt-pool-gate.service" /etc/systemd/system/ctdt-pool-gate.service
sudo install -m 644 "$REL_DIR/ctdt-pool-sync.service" /etc/systemd/system/ctdt-pool-sync.service
sudo systemctl daemon-reload
sudo systemctl enable ctdt-pool-gate.service ctdt-pool-sync.service

# Unmount release-export cleanly before imaging
sudo umount /mnt/ctdt-release || true
rm -rf /tmp/scaleout-latest
echo "VM2_READY"
'@
  $vm2Setup = $vm2Setup.Replace('__VM1_PRIV_IP__', $vm1PrivIp).Replace('__CUR_SHA__', $curSha).Replace('__POOL_TAG__', $poolTag).Replace('__SAME_ARCH__', $sameArch.ToString().ToLower()).Replace("`r`n", "`n")
  $vm2ScriptPath = Join-Path $CertDir 'vm2-setup.sh'
  [System.IO.File]::WriteAllText($vm2ScriptPath, $vm2Setup, $utf8NoBom)
  Invoke-Checked $ScpExe (@($sshCommon) + @($vm2ScriptPath, "ubuntu@${api2PubIp}:/tmp/vm2-setup.sh")) 'Upload vm2-setup.sh'
  Invoke-Checked $SshExe (@($sshExec) + @("ubuntu@$api2PubIp", "bash /tmp/vm2-setup.sh && rm -f /tmp/vm2-setup.sh")) 'Chay vm2-setup.sh (NFS + build Docker + systemd boot-sync)'

  # Remove bootstrap tarball from VM1 to save disk space
  if ($sameArch) {
    & $SshExe @sshCommon "ubuntu@$vm1PubIp" "rm -f /srv/ctdt/release-export/bootstrap-images.tar.gz"
  }

  # 7. Phase 2: Bake Custom Image -> Instance Config -> Instance Pool + Autoscaling + Dynamic Group/Policy
  if ($EnableAutoscale) {
    $sha7 = $curSha.Substring(0, 7)
    Write-Host ">> Phase 2: Dung VM2 -> chup Custom Image (ctdt-demo-api-image-$sha7)..." -ForegroundColor Cyan
    Invoke-Checked $OciExe @('--config-file', $OciConfigFile, 'compute', 'instance', 'action', '--instance-id', $api2Id, '--action', 'SOFTSTOP', '--wait-for-state', 'STOPPED') 'Dung VM2 Golden truoc khi chup image'

    $imgRaw = & $OciExe --config-file $OciConfigFile compute image create --compartment-id $tenancy --instance-id $api2Id --display-name "ctdt-demo-api-image-$sha7" --launch-mode PARAVIRTUALIZED --wait-for-state AVAILABLE --max-wait-seconds 3600
    if ($LASTEXITCODE -ne 0) { throw 'Chup Custom Image tu VM2 that bai.' }
    $imageId = ($imgRaw | ConvertFrom-Json).data.id
    Write-Host "Custom Image AVAILABLE: $imageId" -ForegroundColor Green

    $sshKeysJoined = ((Get-Content $SshPubOci -Raw).Trim() + "`n" + (Get-Content $SshPubCi -Raw).Trim())
    $cfgObj = @{
      instanceType = 'compute'
      launchDetails = @{
        compartmentId = $tenancy
        shape = $Api2Shape
        shapeConfig = @{
          ocpus = $Api2Ocpus
          memoryInGBs = $Api2MemoryGb
        }
        sourceDetails = @{
          sourceType = 'image'
          imageId = $imageId
        }
        createVnicDetails = @{
          assignPublicIp = $true
          nsgIds = @($nsgId)
        }
        metadata = @{
          ssh_authorized_keys = $sshKeysJoined
        }
      }
    }
    $cfgJsonPath = Join-Path $CertDir 'instance-config.json'
    [System.IO.File]::WriteAllText($cfgJsonPath, ($cfgObj | ConvertTo-Json -Depth 10), $utf8NoBom)
    $cfgRaw = & $OciExe --config-file $OciConfigFile compute-management instance-configuration create --compartment-id $tenancy --display-name "ctdt-demo-api-config-$sha7" --instance-details "file://$cfgJsonPath"
    if ($LASTEXITCODE -ne 0) { throw 'Tao Instance Configuration that bai.' }
    $cfgId = ($cfgRaw | ConvertFrom-Json).data.id
    Write-Host "Instance Configuration created: $cfgId" -ForegroundColor Green

    Write-TfVars -ScaleOutVal $true -AutoscaleVal $true -FaultDomainVal '' -ConfigIdVal $cfgId
    Invoke-Checked $TfExe @('apply', '-auto-approve', '-input=false') 'Phase 2 terraform apply (Instance Pool + Autoscaling + Dynamic Group/Policy)'
  }

  # 8. Wait for LB backend sets to become OK (both web-vm1 and caddy-8080)
  Write-Host '>> Doi Load Balancer health check xanh cho ca web-vm1 va caddy-8080...' -ForegroundColor Cyan
  $lbHealthy = $false
  for ($i = 1; $i -le 45; $i++) {
    $hApi = (& $OciExe --config-file $OciConfigFile lb backend-set-health get --load-balancer-id $lbId --backend-set-name caddy-8080 | ConvertFrom-Json).data
    $hWeb = (& $OciExe --config-file $OciConfigFile lb backend-set-health get --load-balancer-id $lbId --backend-set-name web-vm1 | ConvertFrom-Json).data
    Write-Host ("  [{0}/45] web-vm1={1} ({2} total) | caddy-8080={3} ({4} total, {5} critical)" -f $i, $hWeb.status, $hWeb.'total-backend-count', $hApi.status, $hApi.'total-backend-count', ($hApi.'critical-state-backend-names' | Measure-Object).Count)
    if ($hWeb.status -eq 'OK' -and $hApi.status -eq 'OK' -and $hApi.'total-backend-count' -ge 2) {
      $lbHealthy = $true
      break
    }
    Start-Sleep -Seconds 10
  }
  if (-not $lbHealthy) {
    Write-Warning 'LB chua xanh du 2 backend trong 7.5 phut; kiem tra them truoc khi doi DNS!'
    throw 'LB backend set health chua OK.'
  }

  # Test HTTPS directly through LB before touching Route 53
  Write-Host ">> Kiem thu HTTPS truc tiep qua LB ($lbIp) truoc khi doi DNS..." -ForegroundColor Cyan
  $curlOut = & curl.exe -fsS --max-time 10 --resolve "${PublicHost}:443:${lbIp}" "https://${PublicHost}/api/health"
  if ($LASTEXITCODE -ne 0 -or $curlOut -notmatch '"status":"ok"') {
    throw "Healthcheck qua LB that bai: $curlOut"
  }
  Write-Host "LB HTTPS /api/health OK: $curlOut" -ForegroundColor Green

  # 9. Switch Route 53 A record to LB IP
  if (-not $SkipDnsSwitch) {
    $batchJson = @{
      Comment = "Toggle ON OCI scale-out LB ($lbIp)"
      Changes = @(
        @{
          Action = 'UPSERT'
          ResourceRecordSet = @{
            Name = "$PublicHost."
            Type = 'A'
            TTL  = 60
            ResourceRecords = @(@{ Value = $lbIp })
          }
        }
      )
    } | ConvertTo-Json -Depth 10
    $batchFile = Join-Path $CertDir 'r53-on.json'
    [System.IO.File]::WriteAllText($batchFile, $batchJson, $utf8NoBom)
    Invoke-Checked $AwsExe @('route53', 'change-resource-record-sets', '--hosted-zone-id', $HostedZoneId, '--change-batch', "file://$batchFile") "Cap nhat Route 53 A $PublicHost -> $lbIp"
  }

  Write-Host "`n============================================================" -ForegroundColor Green
  Write-Host "SCALE-OUT TOGGLE ON HOAN TAT!" -ForegroundColor Green
  Write-Host "  Public URL : https://$PublicHost -> LB $lbIp (10-$LbMaxMbps Mbps)"
  Write-Host "  VM1        : $vm1PubIp (private $vm1PrivIp) [Postgres, Redis, NFS, Worker, Caddy :443/:8080]"
  Write-Host "  VM2 Golden : $api2PubIp (private $api2PrivIp) [STOPPED]"
  Write-Host "  Pool/Auto  : ctdt-demo-api-pool (1..3 VM) + ctdt-demo-api-autoscale (>70% / <30%, 300s)"
  Write-Host "  De tat sau demo: powershell -ExecutionPolicy Bypass -File deploy/scale-out/toggle-off.ps1"
  Write-Host "============================================================" -ForegroundColor Green
} finally {
  Pop-Location
  $env:USERPROFILE = $origUserProfile
}
