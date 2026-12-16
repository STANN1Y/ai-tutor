#Requires -Version 5.1
<#
.SYNOPSIS
    Clear the Margin RAG library on Windows.

.DESCRIPTION
    PowerShell equivalent of clear-library.sh. Deletes the SQLite database,
    Chroma vector indexes, and processed Markdown files. This wipes ALL
    courses, sources, sections, and turns.

    Paths are resolved from the backend config (.env + environment) so a
    custom DB_PATH / DATA_ROOT / CHROMA_ROOT is honored; they fall back to the
    defaults under backend\ when the app config cannot be imported.

.PARAMETER Confirm
    Actually delete. Without it, the script only prints what would be deleted.

.EXAMPLE
    .\backend\scripts\clear-library.ps1            # dry run
    .\backend\scripts\clear-library.ps1 -Confirm   # delete
#>
param(
    [switch]$Confirm,
    [switch]$Help
)

$ErrorActionPreference = 'Stop'

$RootDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

if ($Help) {
    Write-Host "Usage: $($MyInvocation.MyCommand.Name) [-Confirm]"
    Write-Host '  -Confirm  Actually delete (default is a dry run).'
    exit 0
}

# True when an interpreter actually runs (skips the Microsoft Store alias stub).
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

# Resolve a setting from the backend config; relative values are resolved
# against the backend root.
function Resolve-Setting {
    param([string]$Name, [string]$Default)

    $value = ''
    Push-Location $RootDir
    try {
        $py = Get-PythonCommand
        $pyArgs = $py.Args + @('-c', "from app.config import settings; print(getattr(settings, '$Name'))")
        $value = & $py.File @pyArgs 2>$null | Select-Object -First 1
    }
    catch {
        $value = ''
    }
    finally {
        Pop-Location
    }

    if (-not $value) { $value = $Default }
    if ([System.IO.Path]::IsPathRooted($value)) { return $value }
    return (Join-Path $RootDir $value)
}

$DbPath       = Resolve-Setting -Name 'DB_PATH'     -Default 'state.db'
$ChromaRoot   = Resolve-Setting -Name 'CHROMA_ROOT' -Default 'chroma_db'
$DataRoot     = Resolve-Setting -Name 'DATA_ROOT'   -Default 'processed_md'
$RawMaterials = Join-Path $RootDir 'raw_materials'

$DbFiles = @($DbPath, "$DbPath-wal", "$DbPath-shm")

Write-Host '==> Margin Library Clear'
Write-Host ''
Write-Host "   Backend root: $RootDir"
Write-Host "   SQLite DB:    $DbPath"
Write-Host "   Chroma root:  $ChromaRoot"
Write-Host "   Processed MD: $DataRoot"
Write-Host ''

$exists = $false
if ($DbFiles | Where-Object { Test-Path -LiteralPath $_ }) {
    $exists = $true
    Write-Host "   [EXISTS] SQLite DB ($DbPath)"
}
if (Test-Path -LiteralPath $ChromaRoot -PathType Container) {
    $exists = $true
    Write-Host "   [EXISTS] Chroma root ($ChromaRoot)"
}
if (Test-Path -LiteralPath $DataRoot -PathType Container) {
    $exists = $true
    Write-Host "   [EXISTS] Processed MD ($DataRoot)"
}

if (-not $exists) {
    Write-Host '   Nothing to clear - library is already empty.'
    exit 0
}

Write-Host ''

if (-not $Confirm) {
    Write-Host '   DRY RUN: No files will be deleted.'
    Write-Host "   To actually delete, run: $($MyInvocation.MyCommand.Name) -Confirm"
    exit 0
}

Write-Host '   Deleting...'

$deleted = 0
if ($DbFiles | Where-Object { Test-Path -LiteralPath $_ }) {
    foreach ($file in $DbFiles) {
        Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue
    }
    Write-Host '   Deleted SQLite DB.'
    $deleted++
}
if (Test-Path -LiteralPath $ChromaRoot -PathType Container) {
    Remove-Item -LiteralPath $ChromaRoot -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host '   Deleted Chroma root.'
    $deleted++
}
if (Test-Path -LiteralPath $DataRoot -PathType Container) {
    Remove-Item -LiteralPath $DataRoot -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host '   Deleted Processed MD.'
    $deleted++
}

Write-Host ''
Write-Host "==> Cleared $deleted item(s). Library is empty."
if (Test-Path -LiteralPath $RawMaterials -PathType Container) {
    Write-Host "   Note: raw source files in $RawMaterials were kept."
}
Write-Host '   Restart the servers so the schema is recreated.'
