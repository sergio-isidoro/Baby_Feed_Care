<#
.SYNOPSIS
  Serves Baby Feed Care on the local network as http://babycare.local (Windows 10/11).

.DESCRIPTION
  - Creates a Python virtual environment in .venv and installs python-zeroconf,
    which announces "babycare.local" over mDNS so phones (iOS, Android 12+) find it.
  - Starts server\babycare_server.py on port 80 (falls back to 8080 when 80 is busy) and
    HTTPS on 443 (falls back to 8443) with a certificate of its own (python package cryptography).
  - With -Firewall, adds inbound rules for the web port and mDNS (asks for admin rights once).
  - With -DuckDns, a free name <name>.duckdns.org with a Let's Encrypt certificate: https that
    phones trust without installing anything (saved in data\acme, needed only once).

.EXAMPLE
  .\start-babycare.ps1
  .\start-babycare.ps1 -Firewall
  .\start-babycare.ps1 -Port 8080 -Name babyfeed
  .\start-babycare.ps1 -DuckDns babycare-silva -DuckDnsToken <token> -AcceptLetsEncryptTerms
#>
param(
    [int]$Port = 80,
    [int]$HttpsPort = 443,
    [string]$Name = 'babycare',
    [switch]$Firewall,
    [switch]$NoMdns,
    [switch]$FirewallOnly,
    [string]$DuckDns = '',
    [string]$DuckDnsToken = '',
    [switch]$AcceptLetsEncryptTerms,
    [switch]$DuckDnsOff
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Server = Join-Path $Root 'server\babycare_server.py'
$Venv = Join-Path $Root '.venv'
$RuleName = 'Baby Feed Care'

function Test-Admin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    return (New-Object Security.Principal.WindowsPrincipal $id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Add-FirewallRules {
    param([string]$PythonExe)
    $ports = @($Port, 8080, $HttpsPort, 8443) | Where-Object { $_ -gt 0 } | Select-Object -Unique
    Get-NetFirewallRule -DisplayName "$RuleName*" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    New-NetFirewallRule -DisplayName "$RuleName (HTTP)" -Direction Inbound -Action Allow -Protocol TCP `
        -LocalPort $ports -Profile Private, Domain | Out-Null
    New-NetFirewallRule -DisplayName "$RuleName (mDNS)" -Direction Inbound -Action Allow -Protocol UDP `
        -LocalPort 5353 -Program $PythonExe -Profile Private, Domain | Out-Null
    Write-Host "Firewall rules added: TCP $($ports -join ', ') and UDP 5353 (Private and Domain networks)." -ForegroundColor Green
}

function Find-Python {
    foreach ($candidate in @(@('py', '-3'), @('python'), @('python3'))) {
        $exe = $candidate[0]
        $cmd = Get-Command $exe -ErrorAction SilentlyContinue
        if ($null -eq $cmd) { continue }
        # Skip the Microsoft Store stub, which only opens the Store
        if ($cmd.Source -like '*\WindowsApps\python*.exe') { continue }
        $extra = @($candidate | Select-Object -Skip 1)
        try {
            $version = & $exe @extra -c 'import sys; print(sys.version_info >= (3, 8))' 2>$null
            if ($version -eq 'True') { return ,(@($exe) + $extra) }
        } catch { }
    }
    return $null
}

# --- Elevated helper call: only adds the firewall rules
if ($FirewallOnly) {
    $venvPython = Join-Path $Venv 'Scripts\python.exe'
    Add-FirewallRules -PythonExe $venvPython
    Start-Sleep -Seconds 2
    exit 0
}

Write-Host ''
Write-Host 'Baby Feed Care - local network server' -ForegroundColor Magenta
Write-Host "Project: $Root"

$python = Find-Python
if ($null -eq $python) {
    Write-Host 'Python 3.8+ was not found. Install it from https://www.python.org/downloads/ (tick "Add to PATH").' -ForegroundColor Red
    exit 1
}

# From here on Python, pip and the server run as native programs. Windows PowerShell 5.1 turns
# anything they print on stderr into a terminating error under 'Stop', so check exit codes instead.
$ErrorActionPreference = 'Continue'

# --- Virtual environment with zeroconf (for babycare.local)
$venvPython = Join-Path $Venv 'Scripts\python.exe'
if (-not (Test-Path $venvPython)) {
    Write-Host 'Creating the Python environment (.venv)...'
    $pyExe = $python[0]
    $pyArgs = @($python | Select-Object -Skip 1) + @('-m', 'venv', $Venv)
    & $pyExe @pyArgs
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $venvPython)) {
        Write-Host "Could not create $Venv. Delete that folder and try again." -ForegroundColor Red
        exit 1
    }
}
# zeroconf: the name babycare.local; cryptography: the https certificate (keeps the screen on)
# and the notifications on the phone (Web Push)
$packages = @()
if (-not $NoMdns) { $packages += 'zeroconf' }
$packages += 'cryptography'
foreach ($package in $packages) {
    # find_spec prints nothing when the module is missing, it only sets the exit code
    & $venvPython -c "import importlib.util, sys; sys.exit(0 if importlib.util.find_spec('$package') else 1)"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Installing $package..."
        & $venvPython -m pip install --quiet --disable-pip-version-check $package
        if ($LASTEXITCODE -ne 0) {
            Write-Host "Could not install $package, the app still works without it." -ForegroundColor Yellow
        }
    }
}

# --- Firewall
$hasRule = $null -ne (Get-NetFirewallRule -DisplayName "$RuleName*" -ErrorAction SilentlyContinue)
if ($Firewall) {
    if (Test-Admin) {
        Add-FirewallRules -PythonExe $venvPython
    } else {
        Write-Host 'Asking for administrator rights to add the firewall rules...'
        $argList = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-FirewallOnly', '-Port', $Port, '-HttpsPort', $HttpsPort)
        try {
            Start-Process -FilePath 'powershell.exe' -ArgumentList $argList -Verb RunAs -Wait
        } catch {
            Write-Host 'Firewall rules were not added (cancelled).' -ForegroundColor Yellow
        }
    }
} elseif (-not $hasRule) {
    Write-Host 'Tip: if phones cannot open the page, run again with -Firewall,' -ForegroundColor Yellow
    Write-Host '     or click "Allow" when Windows asks about Python on private networks.' -ForegroundColor Yellow
}

# --- Network profile: Windows blocks incoming connections on "Public" networks
try {
    $public = Get-NetConnectionProfile -ErrorAction Stop | Where-Object { $_.NetworkCategory -eq 'Public' }
    foreach ($p in $public) {
        Write-Host "Note: network '$($p.Name)' is set to Public. Phones may not reach this PC." -ForegroundColor Yellow
        Write-Host '      Settings > Network & internet > (your network) > Private network.' -ForegroundColor Yellow
    }
} catch { }

# --- Run
$serverArgs = @($Server, '--port', $Port, '--https-port', $HttpsPort, '--name', $Name)
if ($NoMdns) { $serverArgs += '--no-mdns' }
if ($DuckDnsOff) { $serverArgs += '--duckdns-off' }
if ($DuckDns) { $serverArgs += @('--duckdns', $DuckDns) }
if ($DuckDnsToken) { $serverArgs += @('--duckdns-token', $DuckDnsToken) }
if ($AcceptLetsEncryptTerms) { $serverArgs += '--accept-letsencrypt-terms' }
& $venvPython @serverArgs
