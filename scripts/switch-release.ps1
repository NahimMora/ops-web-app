# Switches one repository to another commit/branch keeping this PC's local
# files (backend/.env and the like) byte for byte. Used for the v4 rollback to
# the production commits on main and for any manual switch between releases.
#
# Why: main still versions backend/.env, release/v4-rc1 ignores it. Going back
# with a plain "git checkout main" silently overwrites the real .env with the
# old versioned copy (git replaces ignored files). This script keeps a copy
# outside the repository, switches, puts the files back and checks their hash.
#
# It only switches the code. It does not restart anything: the output says
# which dependencies changed and what has to be rebuilt or restarted.
#
# Usage (example, rollback of the backend to production main):
#   .\scripts\switch-release.ps1 -Repo C:\HolaSalta\WebApp_HolaSalta -Target main -Keep backend/.env
#   .\scripts\switch-release.ps1 -Repo C:\HolaSalta\Scrapping_HolaSalta -Target main -Keep .env
#   -WhatIf: shows what would happen and changes nothing.

param(
  [Parameter(Mandatory = $true)][string]$Repo,
  [Parameter(Mandatory = $true)][string]$Target,
  [string[]]$Keep = @(),
  [string]$BackupRoot = (Join-Path $env:LOCALAPPDATA "HolaSalta\release-backups"),
  [switch]$WhatIf
)

$ErrorActionPreference = "Stop"

function Get-Hash([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return "" }
  return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
}

function Invoke-Git {
  $out = & git @args 2>&1
  if ($LASTEXITCODE -ne 0) { throw ("git {0} fallo: {1}" -f ($args -join " "), ($out | Out-String).Trim()) }
  return $out
}

Push-Location -LiteralPath $Repo
try {
  $targetSha = (Invoke-Git rev-parse --verify "$Target^{commit}" | Select-Object -First 1).ToString().Trim()
  $beforeSha = (Invoke-Git rev-parse HEAD | Select-Object -First 1).ToString().Trim()
  $beforeRef = (& git rev-parse --abbrev-ref HEAD 2>$null | Select-Object -First 1)
  Write-Host ("Repositorio: {0}" -f (Get-Location))
  Write-Host ("Ahora:   {0} ({1})" -f $beforeSha.Substring(0, 7), $beforeRef)
  Write-Host ("Destino: {0} ({1})" -f $targetSha.Substring(0, 7), $Target)

  # Tracked changes other than the kept files stop the switch: they need a person.
  $keepNorm = $Keep | ForEach-Object { $_.Replace("\", "/") }
  $dirty = @(Invoke-Git status --porcelain --untracked-files=no | ForEach-Object { $_.ToString() } |
    Where-Object { $_ -and ($keepNorm -notcontains $_.Substring(3).Trim('"')) })
  if ($dirty.Count -gt 0) {
    throw ("Hay cambios locales en archivos versionados (revisarlos antes, no se toca nada):`n{0}" -f ($dirty -join "`n"))
  }

  $stamp = Get-Date -Format "yyyyMMdd_HHmmss"
  $backupDir = Join-Path $BackupRoot ("{0}_{1}" -f (Split-Path -Leaf (Get-Location)), $stamp)
  $kept = @()
  foreach ($file in $keepNorm) {
    if (-not (Test-Path -LiteralPath $file)) { Write-Host "  (no existe, nada que conservar: $file)"; continue }
    $kept += [pscustomobject]@{ File = $file; Copy = (Join-Path $backupDir ($file.Replace("/", "__"))); Hash = (Get-Hash $file) }
  }
  if ($WhatIf) {
    foreach ($item in $kept) { Write-Host ("  conservaria {0} en {1}" -f $item.File, $item.Copy) }
    Write-Host "WhatIf: no se cambio nada."
    return
  }

  New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
  foreach ($item in $kept) {
    Copy-Item -LiteralPath $item.File -Destination $item.Copy -Force
    if ((Get-Hash $item.Copy) -ne $item.Hash) { throw "La copia de $($item.File) no coincide; no se cambio nada." }
  }
  Write-Host ("Copia de seguridad: {0}" -f $backupDir)

  $switched = $false
  try {
    foreach ($item in $kept) {
      if (& git ls-files -- $item.File) { Invoke-Git checkout --quiet -- $item.File | Out-Null }
      else { Remove-Item -LiteralPath $item.File -Force }  # ignored here: the target may version it
    }
    if ($Target -match "^[0-9a-f]{7,40}$") { Invoke-Git checkout --quiet --detach $targetSha | Out-Null }
    else { Invoke-Git checkout --quiet $Target | Out-Null }
    $switched = $true
  } finally {
    foreach ($item in $kept) {
      New-Item -ItemType Directory -Force -Path (Split-Path -Parent (Join-Path (Get-Location) $item.File)) | Out-Null
      Copy-Item -LiteralPath $item.Copy -Destination $item.File -Force
    }
  }

  $bad = @($kept | Where-Object { (Get-Hash $_.File) -ne $_.Hash })
  if ($bad.Count -gt 0) { throw ("No quedaron iguales: {0}. Copia en {1}" -f (($bad | ForEach-Object File) -join ", "), $backupDir) }
  $afterSha = (Invoke-Git rev-parse HEAD | Select-Object -First 1).ToString().Trim()
  if ($afterSha -ne $targetSha) { throw "HEAD quedo en $afterSha, no en $targetSha." }
  Write-Host ("Listo: {0} -> {1}. Archivos conservados identicos: {2}" -f $beforeSha.Substring(0, 7), $afterSha.Substring(0, 7), $kept.Count) -ForegroundColor Green

  $changed = @(Invoke-Git diff --name-only $beforeSha $afterSha | ForEach-Object { $_.ToString() })
  $deps = @($changed | Where-Object { $_ -match "(requirements[^/]*\.txt|package(-lock)?\.json)$" })
  if ($deps.Count -gt 0) {
    Write-Host "Dependencias que cambiaron (revisar antes de reiniciar; no desinstalar paquetes):" -ForegroundColor Yellow
    $deps | ForEach-Object { Write-Host "  $_" }
  }
  if ($changed -match "baileys-service/src/") { Write-Host "Baileys cambio: npm run build en baileys-service y pm2 restart baileys-service." -ForegroundColor Yellow }
  if ($changed -match "^apps/agent/") { Write-Host "Agente de Ops cambio: npm run build:agent y reiniciar el agente." -ForegroundColor Yellow }
  if ($changed -match "^backend/.*\.py$") { Write-Host "Backend cambio: reiniciar uvicorn (con /health common_queue_depth 0)." -ForegroundColor Yellow }
  Write-Host "Este script no reinicia nada." -ForegroundColor DarkGray
} finally {
  Pop-Location
}
