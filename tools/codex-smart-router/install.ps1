[CmdletBinding()]param([switch]$TestInstall)
$ErrorActionPreference='Stop'
$target=Join-Path $env:LOCALAPPDATA 'CodexSmartRouter'
$skill=Join-Path $env:USERPROFILE '.agents\skills\codex-smart-router'
$manifest=Join-Path $target 'installed.json'
if ((Test-Path $target) -and !(Test-Path $manifest)) {throw 'Diretório de instalação ocupado.'}
$old=@{}
if (Test-Path $manifest) {
    (Get-Content -Raw -LiteralPath $manifest | ConvertFrom-Json).PSObject.Properties | ForEach-Object {$old[$_.Name]=$_.Value}
}
$python=(Get-Command python.exe -CommandType Application | Select-Object -First 1).Source
& $python -c 'import sys; sys.exit(sys.version_info < (3,10))'
if ($LASTEXITCODE) {throw 'Python 3.10+ necessário.'}
$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path $csc)) {$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'}
$stage=New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid()))
& $csc /nologo /target:exe "/out:$($stage.FullName)\smart-codex.exe" (Join-Path $PSScriptRoot 'Launcher.cs')
if ($LASTEXITCODE) {throw 'Falha compilando launcher.'}
[IO.File]::WriteAllText((Join-Path $stage 'python.path'),$python)
$files=@{}
foreach ($dir in 'config','scripts') {
    Get-ChildItem -File -LiteralPath (Join-Path $PSScriptRoot $dir) | ForEach-Object {$files[(Join-Path $target "$dir\$($_.Name)")]=$_.FullName}
}
foreach ($file in 'README.md','uninstall.ps1') {$files[(Join-Path $target $file)]=Join-Path $PSScriptRoot $file}
foreach ($file in 'smart-codex.exe','python.path') {$files[(Join-Path $target $file)]=Join-Path $stage $file}
$files[(Join-Path $skill 'SKILL.md')]=Join-Path $PSScriptRoot 'SKILL.md'
foreach ($dest in $files.Keys) {
    if ((Test-Path $dest) -and !$old.ContainsKey($dest)) {throw "Arquivo existente sem registro de propriedade: $dest"}
    if ($old.ContainsKey($dest) -and (Test-Path $dest) -and (Get-FileHash -LiteralPath $dest).Hash -ne $old[$dest] -and $dest -notlike "$target\config\*") {throw "Arquivo editado: $dest"}
}
$hashes=@{}
foreach ($dest in $files.Keys) {
    if ((Test-Path $dest) -and $dest -like "$target\config\*" -and (Get-FileHash -LiteralPath $dest).Hash -ne $old[$dest]) {$hashes[$dest]=$old[$dest]; continue}
    [IO.Directory]::CreateDirectory((Split-Path $dest)) | Out-Null
    [IO.File]::Copy($files[$dest],$dest,$true)
    $hashes[$dest]=(Get-FileHash -LiteralPath $dest).Hash
}
$hashes | ConvertTo-Json | Set-Content -LiteralPath $manifest -Encoding UTF8
if (!$TestInstall) {
    $key=[Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
    $raw=[string]$key.GetValue('Path','',[Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
    if ($raw.Split(';') -notcontains $target) {
        $backup=Join-Path $target 'path-before.txt'
        if (!(Test-Path $backup)) {[IO.File]::WriteAllText($backup,$raw)}
        $kind=if ($key.GetValueNames() -contains 'Path') {$key.GetValueKind('Path')} else {[Microsoft.Win32.RegistryValueKind]::ExpandString}
        $key.SetValue('Path',($raw.TrimEnd(';')+';'+$target).TrimStart(';'),$kind)
        [IO.File]::WriteAllText((Join-Path $target 'path-added'),$target)
    }
    $key.Close()
    if ($env:Path.Split(';') -notcontains $target) {$env:Path+=';'+$target}
}
foreach ($name in 'smart-codex.exe','python.path') {Remove-Item -LiteralPath (Join-Path $stage $name)}
[IO.Directory]::Delete($stage.FullName)
Write-Output "Instalado em $target"
