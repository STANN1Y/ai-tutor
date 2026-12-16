#Requires -Version 5.1
<#
.SYNOPSIS
    Stop the Margin RAG servers (backend + frontend) on Windows.

.DESCRIPTION
    PowerShell equivalent of stop-servers.sh.

    Stops the processes tracked by %TEMP%\margin-*.pid (after checking the PID
    still belongs to this app), then sweeps any leftover listeners on the
    backend/frontend ports for this checkout.

.EXAMPLE
    .\backend\scripts\stop-servers.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$TempDir = [System.IO.Path]::GetTempPath().TrimEnd('\', '/')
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

# Send SIGTERM-equivalent to a process and all of its descendants
# (cmd/npm -> node/vite).
function Stop-ProcessTree {
    param([int]$TargetId)
    $children = Get-CimInstance Win32_Process -Filter "ParentProcessId=$TargetId" -ErrorAction SilentlyContinue
    foreach ($child in $children) {
        Stop-ProcessTree -TargetId $child.ProcessId
    }
    Stop-Process -Id $TargetId -Force -ErrorAction SilentlyContinue
}

function Stop-Tracked {
    param([string]$PidFile, [string]$Name, [string]$Pattern)

    if (-not (Test-Path -LiteralPath $PidFile)) {
        Write-Host "No $Name PID file found ($PidFile)."
        return
    }

    $procId = Get-PidFromFile -Path $PidFile

    if (-not $procId -or -not (Get-Process -Id $procId -ErrorAction SilentlyContinue)) {
        Write-Host "$Name (PID $(if ($procId) { $procId } else { '?' })) is not running."
        Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
        return
    }

    # Refuse to kill a PID that no longer looks like this service (stale PID
    # file reused by an unrelated process).
    if ($Pattern) {
        $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$procId" -ErrorAction SilentlyContinue
        $cmd = "$($proc.Name) $($proc.CommandLine)"
        if ($cmd -notmatch $Pattern) {
            Write-Host "$Name (PID $procId) does not look like '$Pattern'; leaving it alone."
            Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
            return
        }
    }

    Write-Host "==> Stopping $Name (PID $procId)..."
    Stop-ProcessTree -TargetId $procId

    for ($i = 0; $i -lt 10; $i++) {
        if (-not (Get-Process -Id $procId -ErrorAction SilentlyContinue)) {
            Write-Host "   $Name stopped."
            Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
            return
        }
        Start-Sleep -Seconds 1
    }

    Write-Host "   $Name did not stop gracefully, forcing..."
    Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
}

Stop-Tracked -PidFile $BackendPidFile  -Name 'backend'  -Pattern 'uvicorn app\.main:app'
Stop-Tracked -PidFile $FrontendPidFile -Name 'frontend' -Pattern 'npm|vite'

# Fallback: kill whatever is still listening on the expected ports. Scoped by
# port (not by command-line text), so it can never match this script or
# unrelated processes.
foreach ($port in @($BackendPort, $FrontendPort)) {
    try {
        $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction Stop
    }
    catch {
        $conns = @()
    }
    foreach ($conn in $conns) {
        $ownerPid = $conn.OwningProcess
        if ($ownerPid) {
            Write-Host "==> Killing leftover listener on port $port (PID $ownerPid)..."
            Stop-Process -Id $ownerPid -Force -ErrorAction SilentlyContinue
        }
    }
}

Write-Host ''
Write-Host '==> All servers stopped.'
