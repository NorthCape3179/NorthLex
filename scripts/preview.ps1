param([int]$Port = 8765)

$ErrorActionPreference = 'Stop'
$projectPath = Split-Path -Parent $PSScriptRoot
$assets = Join-Path $projectPath 'app/src/main/assets'
Write-Host "NorthLex preview: http://127.0.0.1:$Port/?demo=1"
python -m http.server $Port --bind 127.0.0.1 --directory $assets
