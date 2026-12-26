# Setter nytt versjonsnummer alle steder det brukes: .\tools\ny-versjon.ps1 0.3
param([Parameter(Mandatory)][ValidatePattern('^\d+\.\d+$')][string]$Version)
$ErrorActionPreference = 'Stop'
$www = Join-Path (Split-Path -Parent $PSScriptRoot) 'www'
$utf8 = New-Object System.Text.UTF8Encoding $false
$rules = @{ 'index.html' = '(?<=\?v=)\d+\.\d+'; 'app.js' = "(?<=var VERSION = ')\d+\.\d+"; 'version.json' = '(?<="version": ")\d+\.\d+' }
foreach ($name in $rules.Keys) {
  $path = Join-Path $www $name
  $text = [IO.File]::ReadAllText($path)
  if ($text -notmatch $rules[$name]) { throw "Fant ikke versjonsnummer i $name" }
  [IO.File]::WriteAllText($path, [regex]::Replace($text, $rules[$name], $Version), $utf8)
}
Write-Host "Versjonen er nå $Version"