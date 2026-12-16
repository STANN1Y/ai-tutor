#Requires -Version 5.1
<#
.SYNOPSIS
    Start the Margin RAG servers (backend + frontend) on Windows.

.DESCRIPTION
    PowerShell equivalent of start-servers.sh.

    Starts:
      - FastAPI backend on http://localhost:8000
      - Vite frontend dev server on http://localhost:4300 (proxies /api to :8000)

    Idempotent: a server is only started when it is neither tracked by a live
    PID file nor already listening on its port.

    If backend\.venv exists it is used automatically; otherwise `python`/`py`
    from PATH is used. Logs and PID files go to %TEMP%\margin-*.log / *.pid.

.EXAMPLE
    .\backend\scripts\start-servers.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$RootDir     = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$FrontendDir = (Resolve-Path (Join-Path (Join-Path $RootDir '..') 'frontend')).Path

$TempDir        = [System.IO.Path]::GetTempPath().TrimEnd('\', '/')
$BackendLog     = Join-Path $TempDir 'margin-backend.log'
$BackendErrLog  = Join-Path $TempDir 'margin-backend.err.log'
$FrontendLog    = Join-Path $TempDir 'margin-frontend.log'
$FrontendErrLog = Join-Path $TempDir 'margin-frontend.err.log'
$BackendPidFile  = Join-Path $TempDir 'margin-backend.pid'
$FrontendPidFile = Join-Path $TempDir 'margin-frontend.pid'

$BackendPort  = 8000
$FrontendPort = 4300

function Get-PidFromFile {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) { return $null }
    $raw = Get-Content -LiteralPath $Path -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $raw) { return $null }
    $value = 0
    if ([int]::TryParse($raw.Trim(), [ref]$value)) { return $value }
    return $null
}

# True when an interpreter actually runs (skips the Microsoft Store alias stub,
# which prints "Python was not found" and exits non-zero).
function Test-PythonExe {
    param([string]$Exe, [string[]]$Prefix = @())
    try {
        $output = & $Exe @Prefix '--version' 2>&1
        return ($LASTEXITCODE -eq 0 -and ("$output" -match 'Python \d'))
    }
    catch {
        return $false
    }
}

# Returns @{ File = <exe>; Args = <prefix args> } for a working interpreter.
function Get-PythonCommand {
    if ($env:MARGIN_PYTHON -and (Test-PythonExe -Exe $env:MARGIN_PYTHON)) {
        return @{ File = $env:MARGIN_PYTHON; Args = @() }
    }
    $venv = Join-Path $RootDir '.venv\Scripts\python.exe'
    if (Test-Path -LiteralPath $venv) {
        return @{ File = $venv; Args = @() }
    }
    if (Get-Command py -ErrorAction SilentlyContinue) {
        if (Test-PythonExe -Exe 'py' -Prefix @('-3')) { return @{ File = 'py'; Args = @('-3') } }
        if (Test-PythonExe -Exe 'py') { return @{ File = 'py'; Args = @() } }
    }
    if (Get-Command python -ErrorAction SilentlyContinue) {
        if (Test-PythonExe -Exe 'python') { return @{ File = 'python'; Args = @() } }
    }
    throw 'Python not found. Install Python 3.11+ from python.org, or create the venv: py -3 -m venv .venv'
}

# True when the PID file points at a live process whose command line matches
# `Pattern` (guards against stale PID files reused by unrelated processes).
function Test-PidMatches {
    param([string]$PidFile, [string]$Pattern)
    $procId = Get-PidFromFile -Path $PidFile
    if (-not $procId) { return $false }
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$procId" -ErrorAction SilentlyContinue
    if (-not $proc) { return $false }
    $cmd = "$($proc.Name) $($proc.CommandLine)"
    return ($cmd -match $Pattern)
}

function Test-PortInUse {
    param([int]$Port)
    try {
        $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop
        return [bool]$conn
    }
    catch {
        # No listener, or the NetTCPIP cmdlet is unavailable.
        return $false
    }
}

Write-Host '==> Checking if servers are already running...'

if (Test-PidMatches -PidFile $BackendPidFile -Pattern 'uvicorn app\.main:app') {
    Write-Host "Backend already running (PID $(Get-PidFromFile $BackendPidFile))."
}
elseif (Test-PortInUse -Port $BackendPort) {
    Write-Host "Backend port $BackendPort is already in use; not starting a second instance."
    Write-Host "   No matching PID file at $BackendPidFile - stop it manually or via stop-servers.ps1."
}
else {
    Write-Host "==> Starting backend on http://localhost:$BackendPort ..."
    $python = Get-PythonCommand
    $proc = Start-Process -FilePath $python.File `
        -ArgumentList ($python.Args + @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', "$BackendPort")) `
        -WorkingDirectory $RootDir `
        -RedirectStandardOutput $BackendLog -RedirectStandardError $BackendErrLog `
        -PassThru -WindowStyle Hidden
    Set-Content -LiteralPath $BackendPidFile -Value $proc.Id -Encoding ascii
    Start-Sleep -Seconds 3
    if (Get-Process -Id $proc.Id -ErrorAction SilentlyContinue) {
        Write-Host "   Backend started (PID $($proc.Id)). Log: $BackendLog"
    }
    else {
        Write-Host "   ERROR: Backend failed to start. Check $BackendLog"
        foreach ($log in @($BackendLog, $BackendErrLog)) {
            if (Test-Path -LiteralPath $log) {
                Get-Content -LiteralPath $log -Tail 20 | ForEach-Object { Write-Host "   $_" }
            }
        }
        exit 1
    }
}

if (Test-PidMatches -PidFile $FrontendPidFile -Pattern 'npm|vite') {
    Write-Host "Frontend already running (PID $(Get-PidFromFile $FrontendPidFile))."
}
elseif (Test-PortInUse -Port $FrontendPort) {
    Write-Host "Frontend port $FrontendPort is already in use; not starting a second instance."
    Write-Host "   No matching PID file at $FrontendPidFile - stop it manually or via stop-servers.ps1."
}
else {
    Write-Host "==> Starting frontend on http://localhost:$FrontendPort ..."
    $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if ($npmCmd) {
        $file = $npmCmd.Source
        $argList = @('run', 'dev')
    }
    else {
        $file = 'cmd.exe'
        $argList = @('/c', 'npm run dev')
    }

    $previousMocks = $env:VITE_ENABLE_MOCKS
    $env:VITE_ENABLE_MOCKS = 'false'
    try {
        $proc = Start-Process -FilePath $file -ArgumentList $argList `
            -WorkingDirectory $FrontendDir `
            -RedirectStandardOutput $FrontendLog -RedirectStandardError $FrontendErrLog `
            -PassThru -WindowStyle Hidden
    }
    finally {
        $env:VITE_ENABLE_MOCKS = $previousMocks
    }

    Set-Content -LiteralPath $FrontendPidFile -Value $proc.Id -Encoding ascii
    Start-Sleep -Seconds 6
    if (Get-Process -Id $proc.Id -ErrorAction SilentlyContinue) {
        Write-Host "   Frontend started (PID $($proc.Id)). Log: $FrontendLog"
    }
    else {
        Write-Host "   ERROR: Frontend failed to start. Check $FrontendLog"
        foreach ($log in @($FrontendLog, $FrontendErrLog)) {
            if (Test-Path -LiteralPath $log) {
                Get-Content -LiteralPath $log -Tail 20 | ForEach-Object { Write-Host "   $_" }
            }
        }
        exit 1
    }
}

Write-Host ''
Write-Host '==> Servers running:'
Write-Host "   Backend:  http://localhost:$BackendPort"
Write-Host "   Frontend: http://localhost:$FrontendPort"
Write-Host ''
Write-Host '   Stop:     .\backend\scripts\stop-servers.ps1'
Write-Host "   Logs:     $BackendLog  $FrontendLog"
