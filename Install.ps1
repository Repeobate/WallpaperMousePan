param(
    [Parameter(Mandatory=$true)][string]$Workshop,
    [string]$FFmpeg = 'ffmpeg.exe',
    [switch]$StartAtLogin,
    [switch]$BuildOnly
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $Workshop).Path
if ((Split-Path $root -Leaf) -ne '431960' -or !(Test-Path -LiteralPath $root -PathType Container)) { throw 'Select the Workshop content\431960 directory.' }
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$ff = (Get-Command $FFmpeg -CommandType Application | Select-Object -First 1).Source
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$dest = Join-Path $env:LOCALAPPDATA 'WallpaperMousePan'
if ($BuildOnly) { $dest = Join-Path $PSScriptRoot 'build' }
if (Test-Path -LiteralPath $dest) { throw "Directory already exists. Preserve its backups and do not install twice: $dest" }
New-Item -ItemType Directory -Path $dest | Out-Null
$exe = Join-Path $dest 'WallpaperMousePan.exe'
& $compiler /nologo /target:winexe /platform:x64 /optimize+ "/out:$exe" /r:System.Windows.Forms.dll /r:System.Core.dll /r:System.Drawing.dll /r:Microsoft.CSharp.dll (Join-Path $PSScriptRoot 'MousePan.cs')
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
foreach ($name in 'manage.cjs','pan.js','cover.js','video.html','scene.txt') {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $dest
}
Copy-Item -LiteralPath $node -Destination (Join-Path $dest 'node.exe')
Set-Content -LiteralPath (Join-Path $dest 'workshop.txt') -Value $root -Encoding UTF8
Set-Content -LiteralPath (Join-Path $dest 'ffmpeg.txt') -Value $ff -Encoding UTF8
if ($BuildOnly) { Write-Output "Built in $dest"; return }
$mode = if ($StartAtLogin) { '/enable' } else { '/show' }
Start-Process -FilePath $exe -WorkingDirectory $dest -ArgumentList $mode
