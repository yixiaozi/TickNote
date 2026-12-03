<#
.SYNOPSIS
  Build TickNote Windows portable exe.

.DESCRIPTION
  Runs electron-builder (portable). Output directory is configurable.

.PARAMETER OutputDir
  Folder for build artifacts (default: <repo>\dist-out).

.PARAMETER DeployDir
  Optional. After build, copy the portable exe here as TickNote.exe
  and TickNote-<version>-Windows-x64.exe.

.PARAMETER SkipInstall
  Skip npm install.

.PARAMETER NoLaunch
  Do not start the built app after a successful build.

.EXAMPLE
  .\scripts\Build-TickNote.ps1

.EXAMPLE
  .\scripts\Build-TickNote.ps1 -OutputDir D:\Builds\TickNote

.EXAMPLE
  .\scripts\Build-TickNote.ps1 -OutputDir E:\Develop\Clock\dist-out -DeployDir E:\TickNote
#>
[CmdletBinding()]
param(
  [string]$OutputDir = "",
  [string]$DeployDir = "",
  [switch]$SkipInstall,
  [switch]$NoLaunch
)

$ErrorActionPreference = "Stop"

$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $Root

if (-not $OutputDir) {
  $OutputDir = Join-Path $Root "dist-out"
}
$OutputDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDir)
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$pkg = Get-Content (Join-Path $Root "package.json") -Raw | ConvertFrom-Json
$version = $pkg.version
$product = if ($pkg.build.productName) { $pkg.build.productName } else { "TickNote" }

Write-Host "Root:       $Root"
Write-Host "OutputDir:  $OutputDir"
Write-Host "Version:    $version"
Write-Host ""

if (-not $SkipInstall) {
  Write-Host "==> npm install"
  npm install
  if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
}

Write-Host "==> electron-builder (portable)"
# directories.output must be relative to project dir for electron-builder in some versions;
# pass absolute path — builder accepts it.
$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
npx electron-builder --win portable --publish never `
  --config.electronDist=node_modules/electron/dist `
  --config.directories.output="$OutputDir"

if ($LASTEXITCODE -ne 0) { throw "electron-builder failed" }

$portableName = "$product-$version-Windows-x64.exe"
$portablePath = Join-Path $OutputDir $portableName
if (-not (Test-Path $portablePath)) {
  $portablePath = Get-ChildItem -Path $OutputDir -Filter "$product-*-Windows-x64.exe" |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1 -ExpandProperty FullName
}
if (-not $portablePath -or -not (Test-Path $portablePath)) {
  throw "Portable exe not found under $OutputDir"
}

Write-Host ""
Write-Host "Built: $portablePath"

$launchPath = $portablePath
if ($DeployDir) {
  $DeployDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($DeployDir)
  New-Item -ItemType Directory -Force -Path $DeployDir | Out-Null
  $versioned = Join-Path $DeployDir (Split-Path $portablePath -Leaf)
  $latest = Join-Path $DeployDir "$product.exe"
  Copy-Item -Force $portablePath $versioned
  Copy-Item -Force $portablePath $latest
  Write-Host "Deployed:"
  Write-Host "  $versioned"
  Write-Host "  $latest"
  $launchPath = $latest
}

if (-not $NoLaunch) {
  # Prefer freshly unpacked build when present — starts faster than the portable stub.
  $unpackedExe = Join-Path $OutputDir "win-unpacked\$product.exe"
  if (Test-Path $unpackedExe) {
    $launchPath = $unpackedExe
  }

  Write-Host ""
  Write-Host "==> Stopping old $product processes (if any)"
  Get-Process -Name $product -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 400

  Write-Host "==> Launching $launchPath"
  Start-Process -FilePath $launchPath
}

Write-Host "Done."
