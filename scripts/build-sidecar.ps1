#Requires -Version 5.1
<#
.SYNOPSIS
    Build the PitchLens RPC sidecar with PyInstaller (onedir).
.DESCRIPTION
    Produces backend/packaging/dist/pitchlens-backend/pitchlens-backend.exe,
    runs the frozen bundle self-check, and writes build-report.json next to the
    artifact. The Electron installer consumes the onedir directory as
    resources/sidecar/pitchlens-backend.
#>
[CmdletBinding()]
param(
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $repo 'backend'
$python = Join-Path $backend '.venv\Scripts\python.exe'
$dist = Join-Path $backend 'packaging\dist'
$work = Join-Path $backend 'packaging\build'
$spec = Join-Path $backend 'pitchlens_backend.spec'
$exe = Join-Path $dist 'pitchlens-backend\pitchlens-backend.exe'

if (-not (Test-Path -LiteralPath $python)) {
    throw "Backend virtualenv not found at $python. See docs/DEVELOPMENT.md."
}

$started = Get-Date
if (-not $SkipBuild) {
    Push-Location $backend
    try {
        & $python -m PyInstaller --noconfirm --clean --log-level WARN `
            --distpath $dist --workpath $work $spec
        if ($LASTEXITCODE -ne 0) {
            throw "PyInstaller exited with code $LASTEXITCODE"
        }
    } finally {
        Pop-Location
    }
}

if (-not (Test-Path -LiteralPath $exe)) {
    throw "Expected sidecar executable was not produced: $exe"
}

# Bundle self-check: proves resource resolution runs through sys._MEIPASS.
# PowerShell 5.1 surfaces native stderr as error records; keep them as data.
$previousEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$checkOutput = & $exe --check-bundle 2>&1 | Out-String
$checkExit = $LASTEXITCODE
$ErrorActionPreference = $previousEap
Write-Host $checkOutput.Trim()
if ($checkExit -ne 0) {
    throw "Frozen bundle self-check failed with exit code $checkExit"
}
# PowerShell decorates native stderr with the executable name; pull the JSON line.
$jsonMatch = [regex]::Match($checkOutput, 'BUNDLE_CHECK (\{.*\})')
if (-not $jsonMatch.Success) {
    throw "Frozen bundle self-check did not emit a BUNDLE_CHECK report"
}
$bundleCheck = $jsonMatch.Groups[1].Value | ConvertFrom-Json

$files = Get-ChildItem -LiteralPath (Split-Path -Parent $exe) -Recurse -File
$bytes = ($files | Measure-Object -Property Length -Sum).Sum
$elapsed = (Get-Date) - $started

$report = [ordered]@{
    builtAtUtc   = (Get-Date).ToUniversalTime().ToString('o')
    mode         = 'onedir'
    executable   = $exe
    exeBytes     = (Get-Item -LiteralPath $exe).Length
    directoryBytes = [int64]$bytes
    fileCount    = $files.Count
    buildSeconds = [math]::Round($elapsed.TotalSeconds, 1)
    bundleCheck  = $bundleCheck
}
$reportPath = Join-Path $dist 'build-report.json'
$report | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $reportPath -Encoding utf8

Write-Host ("Sidecar: {0:N1} MiB in {1} files, exe {2:N1} MiB, built in {3:N1}s" -f `
    ($bytes / 1MB), $files.Count, ((Get-Item -LiteralPath $exe).Length / 1MB), $elapsed.TotalSeconds)
Write-Host "Report: $reportPath"
