<#
.SYNOPSIS
  Independent adaptive A1.Flex capacity hunter (uses OCI CLI directly, never touches E4 Terraform state).
  Launches a standby Always Free VM.Standard.A1.Flex (1 OCPU / 6 GB / 50 GB) named 'ctdt-demo-a1-standby'
  rotating FAULT-DOMAIN-1..3. Reports one of:
    CAPTURED_A1_STANDBY   (acquired! id printed)
    RATE_LIMITED_429      (caller should increase backoff interval)
    OUT_OF_CAPACITY       (all 3 FDs full, no rate limit)
#>
[CmdletBinding()]
param(
  [string]$OciConfigFile = '',
  [string]$FaultDomain = '' # optional single FD; empty rotates FD1..FD3
)

$ErrorActionPreference = 'Stop'
$OciExe = (Get-Command oci -ErrorAction Stop).Source
foreach ($cand in @($OciConfigFile, (Join-Path $env:USERPROFILE '.oci\config'), 'C:\Users\Admin\.oci\config')) {
  if ($cand -and (Test-Path $cand)) { $OciConfigFile = (Resolve-Path $cand).Path; break }
}
if (-not $OciConfigFile) { throw 'Khong tim thay OCI config.' }

$tenancy = (Select-String -Path $OciConfigFile -Pattern '^tenancy=').Line.Split('=', 2)[1].Trim()
$ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')

# Guard: if ctdt-demo-a1-standby already exists and is not terminated, stop immediately!
$existing = (& $OciExe --config-file $OciConfigFile compute instance list --compartment-id $tenancy --display-name ctdt-demo-a1-standby | ConvertFrom-Json).data |
  Where-Object { $_.'lifecycle-state' -ne 'TERMINATED' }
if ($existing -and $existing.Count -gt 0) {
  Write-Output "[$ts] CAPTURED_A1_STANDBY (already exists) id=$($existing[0].id) state=$($existing[0].'lifecycle-state')"
  exit 0
}

# Cache static IDs (AD, subnet, Ubuntu 24.04 A1 image, SSH keys) locally outside git
$cachePath = Join-Path (Join-Path $PSScriptRoot '..\terraform\oci-scaleout\.certs') 'hunt-a1-cache.json'
New-Item -ItemType Directory -Force -Path (Split-Path $cachePath -Parent) | Out-Null
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

if (Test-Path $cachePath) {
  $cache = Get-Content $cachePath -Raw | ConvertFrom-Json
} else {
  $ad = (& $OciExe --config-file $OciConfigFile iam availability-domain list --compartment-id $tenancy | ConvertFrom-Json).data[0].name
  $vcnId = ((& $OciExe --config-file $OciConfigFile network vcn list --compartment-id $tenancy --display-name ctdt-demo-vcn | ConvertFrom-Json).data | Select-Object -First 1).id
  $subnetId = ((& $OciExe --config-file $OciConfigFile network subnet list --compartment-id $tenancy --vcn-id $vcnId --display-name ctdt-demo-public | ConvertFrom-Json).data | Select-Object -First 1).id
  $imgId = ((& $OciExe --config-file $OciConfigFile compute image list --compartment-id $tenancy --operating-system "Canonical Ubuntu" --operating-system-version "24.04" --shape "VM.Standard.A1.Flex" --sort-by TIMECREATED --sort-order DESC | ConvertFrom-Json).data | Select-Object -First 1).id
  $cache = @{ ad = $ad; subnetId = $subnetId; imageId = $imgId }
  [System.IO.File]::WriteAllText($cachePath, ($cache | ConvertTo-Json), $utf8NoBom)
}

$sshPub = (Get-Content 'C:\Users\Admin\.ssh\oci_ctdt.pub' -Raw).Trim() + "`n" + (Get-Content 'C:\Users\Admin\.ssh\ctdt_ci.pub' -Raw).Trim()
$shapeFile = Join-Path (Split-Path $cachePath -Parent) 'a1-shape.json'
$metaFile  = Join-Path (Split-Path $cachePath -Parent) 'a1-meta.json'
[System.IO.File]::WriteAllText($shapeFile, '{"ocpus":1,"memoryInGBs":6}', $utf8NoBom)
[System.IO.File]::WriteAllText($metaFile, (@{ ssh_authorized_keys = $sshPub } | ConvertTo-Json -Compress), $utf8NoBom)

$fds = if ($FaultDomain) { @($FaultDomain) } else { @('FAULT-DOMAIN-1', 'FAULT-DOMAIN-2', 'FAULT-DOMAIN-3') }
$hit429 = $false
foreach ($fd in $fds) {
  $ErrorActionPreference = 'Continue'
  $res = & $OciExe --config-file $OciConfigFile compute instance launch `
    --no-retry `
    --compartment-id $tenancy `
    --availability-domain $cache.ad `
    --fault-domain $fd `
    --display-name ctdt-demo-a1-standby `
    --shape VM.Standard.A1.Flex `
    --shape-config "file://$shapeFile" `
    --image-id $cache.imageId `
    --boot-volume-size-in-gbs 50 `
    --subnet-id $cache.subnetId `
    --assign-public-ip true `
    --metadata "file://$metaFile" 2>&1
  $code = $LASTEXITCODE
  $ErrorActionPreference = 'Stop'
  if ($code -eq 0) {
    $id = (($res | Out-String) | ConvertFrom-Json).data.id
    Write-Output "[$ts] CAPTURED_A1_STANDBY on $fd! id=$id"
    exit 0
  }
  $txt = ($res | Out-String)
  if ($txt -match 'TooManyRequests|429') {
    Write-Output "[$ts] $fd -> RATE_LIMITED_429"
    $hit429 = $true
    break
  }
  if ($txt -match 'Out of host capacity|OutOfHostCapacity') {
    Write-Output "[$ts] $fd -> Out of host capacity"
    continue
  }
  Write-Output "[$ts] $fd -> ERROR: $($txt.Substring(0, [Math]::Min(300, $txt.Length)))"
}

if ($hit429) {
  Write-Output "[$ts] RESULT=RATE_LIMITED_429"
  exit 3
}
Write-Output "[$ts] RESULT=OUT_OF_CAPACITY"
exit 2
