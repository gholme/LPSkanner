# Lager app-ikoner (PNG) i www/icons med System.Drawing: en LP-plate med oransje label.
Add-Type -AssemblyName System.Drawing
$dir = Join-Path (Split-Path -Parent $PSScriptRoot) 'www\icons'
New-Item -ItemType Directory -Force $dir | Out-Null
function New-Icon([int]$size, [string]$file, [bool]$round) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $k = $(if ($round) { 0.98 } else { 0.76 })   # maskable-ikoner trenger luft rundt
  if (-not $round) { $g.Clear([System.Drawing.Color]::FromArgb(255, 246, 239, 230)) }
  foreach ($r in @(@(1.0, 14, 12, 12), @(0.86, 52, 46, 43), @(0.84, 14, 12, 12), @(0.68, 52, 46, 43), @(0.66, 14, 12, 12), @(0.46, 240, 166, 58), @(0.09, 246, 239, 230))) {
    $d = $size * $k * $r[0]; $o = ($size - $d) / 2
    $b = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, $r[1], $r[2], $r[3]))
    $g.FillEllipse($b, [single]$o, [single]$o, [single]$d, [single]$d); $b.Dispose()
  }
  $g.Dispose(); $bmp.Save((Join-Path $dir $file), [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}
New-Icon 192 'icon-192.png' $true
New-Icon 512 'icon-512.png' $true
New-Icon 512 'maskable-512.png' $false
New-Icon 180 'apple-touch-icon.png' $false
New-Icon 64 'favicon-64.png' $true