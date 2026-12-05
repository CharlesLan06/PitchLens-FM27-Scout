#requires -Version 5.1
<#
.SYNOPSIS
  PitchLens development environment doctor.

.DESCRIPTION
  Checks the tools and artifacts required to run the desktop app and the test
  suites from source. Prints one line per check and exits 1 if a REQUIRED
  check fails.

.PARAMETER SkipElectron
  Skip the Electron binary check (useful in CI where only tests run).
#>
[CmdletBinding()]
param(
    [switch]$SkipElectron
)

$ErrorActionPreference = 'Continue'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$desktop = Join-Path $repoRoot 'apps\desktop'
$backend = Join-Path $repoRoot 'backend'
$venvPython = Join-Path $backend '.venv\Scripts\python.exe'

$failures = New-Object System.Collections.Generic.List[string]
$warnings = New-Object System.Collections.Generic.List[string]

function Write-Check {
    param([string]$Status, [string]$Name, [string]$Detail)
    $color = switch ($Status) {
        'OK' { 'Green' }
        'WARN' { 'Yellow' }
        'FAIL' { 'Red' }
        default { 'Gray' }
    }
    Write-Host ('[{0,-4}] {1,-34} {2}' -f $Status, $Name, $Detail) -ForegroundColor $color
}

function Test-Tool {
    param([string]$Name, [string]$Command, [string]$VersionArgs)
    $cmd = Get-Command $Command -ErrorAction SilentlyContinue
    if (-not $cmd) {
        Write-Check 'FAIL' $Name 'not found on PATH'
        $script:failures.Add($Name)
        return
    }
    try {
        $out = & $Command $VersionArgs 2>&1 | Out-String
        $ver = ($out -split "`r?`n" | Where-Object { $_.Trim() } | Select-Object -First 1).Trim()
        Write-Check 'OK' $Name "$ver ($($cmd.Source))"
    } catch {
        Write-Check 'OK' $Name "found ($($cmd.Source))"
    }
}

Write-Host ''
Write-Host 'PitchLens dev-doctor' -ForegroundColor Cyan
Write-Host "Repository: $repoRoot"
Write-Host ''

# --- Toolchain -------------------------------------------------------------
Test-Tool 'Node.js (>= 20)' 'node' '--version'
Test-Tool 'pnpm (>= 9)' 'pnpm' '--version'
Test-Tool 'Git' 'git' '--version'

if (Test-Path $venvPython) {
    try {
        $py = (& $venvPython --version 2>&1 | Out-String).Trim()
        Write-Check 'OK' 'Python venv' "$py ($venvPython)"
    } catch {
        Write-Check 'FAIL' 'Python venv' "cannot execute $venvPython"
        $failures.Add('python-venv')
    }
} else {
    Write-Check 'FAIL' 'Python venv' "missing $venvPython (run: python -m venv backend\.venv)"
    $failures.Add('python-venv')
}

# --- Backend imports -------------------------------------------------------
if (Test-Path $venvPython) {
    $importScript = @'
import importlib
mods = ["pitchlens_backend", "fmsave", "sqlalchemy", "alembic", "openpyxl", "psutil", "pydantic"]
missing = []
for m in mods:
    try:
        importlib.import_module(m)
    except Exception as exc:
        missing.append(f"{m}: {exc.__class__.__name__}")
print("MISSING=" + ",".join(missing) if missing else "ALL_OK")
try:
    from importlib.metadata import version
    print("fmsave=" + version("fmsave"))
except Exception:
    pass
'@
    $tmp = Join-Path $env:TEMP ('pitchlens-doctor-' + [guid]::NewGuid().ToString('N') + '.py')
    Set-Content -Path $tmp -Value $importScript -Encoding ASCII
    try {
        $out = (& $venvPython $tmp 2>&1 | Out-String).Trim()
        if ($out -match 'ALL_OK') {
            $fmsave = ([regex]::Match($out, 'fmsave=([^\s]+)')).Groups[1].Value
            Write-Check 'OK' 'Backend imports' "pitchlens_backend, fmsave $fmsave, SQLAlchemy, Alembic, openpyxl, psutil, pydantic"
        } else {
            $missingLine = (($out -split "`r?`n") | Where-Object { $_ -like 'MISSING=*' } | Select-Object -First 1)
            Write-Check 'FAIL' 'Backend imports' $missingLine
            $failures.Add('backend-imports')
        }
    } finally {
        Remove-Item $tmp -Force -ErrorAction SilentlyContinue
    }
}

# --- Frontend dependencies -------------------------------------------------
$nodeModules = Join-Path $desktop 'node_modules'
if (Test-Path $nodeModules) {
    Write-Check 'OK' 'apps/desktop/node_modules' 'present'
} else {
    Write-Check 'FAIL' 'apps/desktop/node_modules' 'missing (run: pnpm install --filter pitchlens-desktop...)'
    $failures.Add('node_modules')
}

if (-not $SkipElectron) {
    # pnpm may resolve the "electron" package to a variant directory; look for
    # the downloaded runtime under the pnpm store instead of a fixed path.
    $electronExe = Get-ChildItem -Path (Join-Path $desktop 'node_modules\.pnpm\electron@*\node_modules\electron\dist\electron.exe') -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($electronExe) {
        $sizeMb = [math]::Round($electronExe.Length / 1MB, 1)
        Write-Check 'OK' 'Electron runtime' "electron.exe present ($sizeMb MB)"
    } else {
        Write-Check 'FAIL' 'Electron runtime' 'electron binary missing (run: pnpm exec electron install)'
        $failures.Add('electron')
    }
}

$playwright = Join-Path $desktop 'node_modules\@playwright\test'
if (Test-Path $playwright) {
    Write-Check 'OK' 'Playwright' '@playwright/test installed'
} else {
    Write-Check 'WARN' 'Playwright' 'not installed; e2e tests unavailable'
    $warnings.Add('playwright')
}

# --- Build artifacts (informational) ---------------------------------------
$sidecarExe = Join-Path $backend 'packaging\dist\pitchlens-backend\pitchlens-backend.exe'
if (Test-Path $sidecarExe) {
    $mb = [math]::Round((Get-Item $sidecarExe).Length / 1MB, 1)
    Write-Check 'OK' 'Frozen sidecar (optional)' "present, exe $mb MB"
} else {
    Write-Check 'INFO' 'Frozen sidecar (optional)' 'not built (scripts\build-sidecar.ps1)'
}

$realDb = Join-Path $backend 'var\real.db'
if (Test-Path $realDb) {
    $mb = [math]::Round((Get-Item $realDb).Length / 1MB, 1)
    Write-Check 'INFO' 'Local real.db (gitignored)' "present ($mb MB)"
} else {
    Write-Check 'INFO' 'Local real.db (gitignored)' 'absent; real-save tests will skip'
}

$fixtures = Join-Path $desktop 'tests\fixtures'
if (Test-Path $fixtures) {
    Write-Check 'INFO' 'Demo fixtures' 'present (seed:demo)'
} else {
    Write-Check 'INFO' 'Demo fixtures' 'absent; run pnpm seed:demo'
}

Write-Host ''
if ($failures.Count -gt 0) {
    Write-Host ("doctor: {0} required check(s) failed: {1}" -f $failures.Count, ($failures -join ', ')) -ForegroundColor Red
    exit 1
}
Write-Host 'doctor: all required checks passed.' -ForegroundColor Green
if ($warnings.Count -gt 0) {
    Write-Host ("doctor: warnings: {0}" -f ($warnings -join ', ')) -ForegroundColor Yellow
}
exit 0
