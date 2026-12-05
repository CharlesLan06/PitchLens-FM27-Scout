#requires -Version 5.1
<#
.SYNOPSIS
  Start the PitchLens desktop app in development mode (Vite + Electron + Python sidecar).

.DESCRIPTION
  Runs scripts/dev-doctor.ps1 first (non-fatal unless -StrictDoctor), then
  launches `pnpm dev` from apps/desktop. The Electron main process spawns the
  Python sidecar from backend/.venv, so no separate backend command is needed.

.PARAMETER SeedDemo
  Regenerate the demo database + fixtures before starting (pnpm seed:demo).

.PARAMETER StrictDoctor
  Abort if dev-doctor.ps1 reports any required check as failed.

.EXAMPLE
  .\scripts\dev-start.ps1
  .\scripts\dev-start.ps1 -SeedDemo
#>
[CmdletBinding()]
param(
    [switch]$SeedDemo,
    [switch]$StrictDoctor
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$desktop = Join-Path $repoRoot 'apps\desktop'
$doctor = Join-Path $PSScriptRoot 'dev-doctor.ps1'

Write-Host 'PitchLens dev-start' -ForegroundColor Cyan
if (-not (Test-Path (Join-Path $desktop 'node_modules'))) {
    Write-Host 'node_modules missing; running pnpm install at the workspace root...' -ForegroundColor Yellow
    Push-Location $repoRoot
    try {
        & pnpm install
        if ($LASTEXITCODE -ne 0) { throw "pnpm install failed with code $LASTEXITCODE" }
    } finally {
        Pop-Location
    }
}

& $doctor
if ($LASTEXITCODE -ne 0) {
    if ($StrictDoctor) { throw 'dev-doctor reported failures (see above)' }
    Write-Host 'Doctor reported failures; continuing anyway (use -StrictDoctor to abort).' -ForegroundColor Yellow
}

Push-Location $desktop
try {
    if ($SeedDemo) {
        Write-Host 'Seeding demo database and fixtures...' -ForegroundColor Cyan
        & pnpm seed:demo
        if ($LASTEXITCODE -ne 0) { throw "seed:demo failed with code $LASTEXITCODE" }
    }
    Write-Host 'Starting Vite + Electron (Ctrl+C to stop; the sidecar is a child of Electron)...' -ForegroundColor Cyan
    $env:PITCHLENS_DEV_STARTED_BY = 'scripts/dev-start.ps1'
    & pnpm dev
    $exit = $LASTEXITCODE
} finally {
    Remove-Item Env:\PITCHLENS_DEV_STARTED_BY -ErrorAction SilentlyContinue
    Pop-Location
}
exit $exit
