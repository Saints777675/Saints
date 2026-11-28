[CmdletBinding()]param([switch]$TestInstall)
$ErrorActionPreference='Stop'
$target=Join-Path $env:LOCALAPPDATA 'CodexSmartRouter'
$manifest=Join-Path $target 'installed.json'
if (!(Test-Path $manifest)) {return}
$skill=Join-Path $env:USERPROFILE '.agents\skills\codex-smart-router'
$entries=(Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json).PSObject.Properties
foreach ($entry in $entries) {
    $dest=[IO.Path]::GetFullPath($entry.Name)
    if (!($dest.StartsWith($target+'\',[StringComparison]::OrdinalIgnoreCase) -or $dest -eq (Join-Path $skill 'SKILL.md'))) {throw 'Destino fora da instalação.'}
    if ((Test-Path -LiteralPath $dest) -and (Get-FileHash -LiteralPath $dest).Hash -eq $entry.Value) {Remove-Item -LiteralPath $dest}
}
$marker=Join-Path $target 'path-added'
if (!$TestInstall -and (Test-Path $marker)) {
    $key=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment',$true)
    $p=[string]$key.GetValue('Path','',[Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
    if ($p.Split(';') -contains $target) {$key.SetValue('Path',(($p.Split(';') | Where-Object {$_ -ne $target}) -join ';'),$key.GetValueKind('Path'))}
    $key.Close()
    Remove-Item -LiteralPath $marker
}
Remove-Item -LiteralPath $manifest
foreach ($dir in @((Join-Path $target 'scripts'),(Join-Path $target 'config'),$skill,$target)) {
    if ((Test-Path -LiteralPath $dir) -and !(Get-ChildItem -LiteralPath $dir -Force)) {[IO.Directory]::Delete($dir)}
}
