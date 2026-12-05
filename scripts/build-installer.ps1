#Requires -Version 5.1
<#
.SYNOPSIS
    Build the Windows x64 NSIS installer for PitchLens.
.DESCRIPTION
    Builds the PyInstaller sidecar, bundles the Electron app with Vite/esbuild,
    then packages everything with electron-builder (NSIS, assisted installer).
    Writes <OutputDir>/release-report.json with sizes and the installer SHA256.
#>
[CmdletBinding()]
param(
    [switch]$SkipSidecar,
    [string]$OutputDir = 'release'
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$desktop = Join-Path $repo 'apps\desktop'
$release = if ([System.IO.Path]::IsPathRooted($OutputDir)) { $OutputDir } else { Join-Path $desktop $OutputDir }

if (-not $SkipSidecar) {
    & (Join-Path $PSScriptRoot 'build-sidecar.ps1')
    if ($LASTEXITCODE -ne 0) { throw "Sidecar build failed" }
}

Push-Location $desktop
try {
    & pnpm build
    if ($LASTEXITCODE -ne 0) { throw "pnpm build failed with code $LASTEXITCODE" }

    & pnpm exec electron-builder --win nsis --x64 "--config.directories.output=$release"
    if ($LASTEXITCODE -ne 0) { throw "electron-builder failed with code $LASTEXITCODE" }
} finally {
    Pop-Location
}

$version = (Get-Content -LiteralPath (Join-Path $desktop 'package.json') -Raw | ConvertFrom-Json).version
$installer = Join-Path $release "PitchLens-Setup-$version-x64.exe"
if (-not (Test-Path -LiteralPath $installer)) {
    throw "Expected installer not found: $installer"
}
$hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLowerInvariant()
$installerSize = (Get-Item -LiteralPath $installer).Length
$unpacked = Join-Path $release 'win-unpacked'
$unpackedBytes = (Get-ChildItem -LiteralPath $unpacked -Recurse -File | Measure-Object -Property Length -Sum).Sum

$report = [ordered]@{
    builtAtUtc     = (Get-Date).ToUniversalTime().ToString('o')
    version        = $version
    installer      = $installer
    installerBytes = $installerSize
    installerMiB   = [math]::Round($installerSize / 1MB, 2)
    sha256         = $hash
    unpackedBytes  = [int64]$unpackedBytes
    appId          = 'com.pitchlens.desktop'
    target         = 'win-x64-nsis'
}
$reportPath = Join-Path $release 'release-report.json'
$report | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $reportPath -Encoding utf8

Write-Host ("Installer: {0} ({1:N2} MiB)" -f $installer, ($installerSize / 1MB))
Write-Host "SHA256: $hash"
Write-Host "Report: $reportPath"
exit 0
