param(
  [string]$Device = "",
  [string]$Target = "/sdcard/Baby_Feed_WEB"
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

$AdbArgs = @()
if ($Device) {
  $AdbArgs += @("-s", $Device)
}

Write-Host "Checking connected ADB devices..." -ForegroundColor Cyan
$devicesOut = & adb @AdbArgs devices
Write-Host $devicesOut

if (-not ($devicesOut | Select-String -Pattern "\tdevice$")) {
  throw "No authorized ADB device found. Connect a device and accept USB debugging."
}

$Files = @("index.html", "sw.js", "manifest.json")
$Dirs = @("css", "fonts", "icons", "js")

Write-Host "Ensuring target directory exists: $Target" -ForegroundColor Cyan
& adb @AdbArgs shell "mkdir -p '$Target'" | Out-Null

foreach ($f in $Files) {
  $src = Join-Path $RepoRoot $f
  if (Test-Path $src) {
    Write-Host "Pushing $f -> $Target/$f"
    & adb @AdbArgs push "$src" "$Target/$f"
    if ($LASTEXITCODE -ne 0) { throw "Failed to push $f" }
  }
}

foreach ($d in $Dirs) {
  $src = Join-Path $RepoRoot $d
  if (Test-Path $src) {
    Write-Host "Pushing $d/ -> $Target/$d"
    & adb @AdbArgs shell "mkdir -p '$Target/$d'" | Out-Null
    & adb @AdbArgs push "$src/." "$Target/$d"
    if ($LASTEXITCODE -ne 0) { throw "Failed to push $d/" }
  }
}

Write-Host "`nDeploy complete! Reload the app on both phones to activate the latest Service Worker." -ForegroundColor Green
