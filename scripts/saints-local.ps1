[CmdletBinding()]
param(
    [ValidateSet('Register', 'Run')]
    [string]$Mode = 'Register',
    [Parameter(Mandatory)]
    [string]$NodePath
)

$ErrorActionPreference = 'Stop'
$appRoot = (Resolve-Path -LiteralPath (Split-Path -Parent $PSScriptRoot)).Path
$node = (Resolve-Path -LiteralPath $NodePath).Path
$backendRoot = Join-Path $appRoot 'backend'
$python = Join-Path $backendRoot '.venv\Scripts\python.exe'
$logs = Join-Path (Split-Path -Parent $appRoot) 'logs'
$taskName = 'Saints Local'

foreach ($required in @('.next\BUILD_ID', 'node_modules\next\dist\bin\next', '.env.local', 'backend\.env', 'backend\.venv\Scripts\python.exe')) {
    if (!(Test-Path -LiteralPath (Join-Path $appRoot $required) -PathType Leaf)) {
        throw "A instalação da Saints está incompleta. Arquivo ausente: $required"
    }
}

if ($Mode -eq 'Register') {
    $installation = Split-Path -Parent $appRoot
    $launcher = Join-Path $installation 'SaintsLocal.exe'
    $source = Join-Path $PSScriptRoot 'saints-local-job.cs'
    $arguments = '"{0}" "{1}"' -f $PSCommandPath, $node
    $existing = Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue
    if ($existing -and ($existing.Actions.Count -ne 1 -or $existing.Actions[0].Execute -ne $launcher -or $existing.Actions[0].Arguments -ne $arguments)) {
        throw 'Já existe uma tarefa Saints Local com outra configuração.'
    }
    if (!(Test-Path -LiteralPath $launcher) -or (Get-Item -LiteralPath $source).LastWriteTimeUtc -gt (Get-Item -LiteralPath $launcher).LastWriteTimeUtc) {
        if ($existing -and $existing.State -eq 'Running') { throw 'Pare a tarefa antes de atualizar a instalação.' }
        $compiler = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
        & $compiler /nologo /target:winexe "/out:$launcher" $source
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao preparar o iniciador da Saints.' }
    }
    $account = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $signIn = New-ScheduledTaskTrigger -AtLogOn -User $account
    $retry = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
    $retry.Repetition.StopAtDurationEnd = $false
    $triggers = @($signIn, $retry)
    if (!$existing) {
        $action = New-ScheduledTaskAction -Execute $launcher -Argument $arguments -WorkingDirectory $appRoot
        $principal = New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive -RunLevel Limited
        $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew `
            -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable `
            -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
        Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Principal $principal -Settings $settings `
            -Description 'Executa a Saints em localhost e recupera os serviços locais.' | Out-Null
    }
    if ((Get-ScheduledTask -TaskName $taskName -TaskPath '\').State -ne 'Running') {
        Start-ScheduledTask -TaskName $taskName -TaskPath '\'
    }
    return
}

$env:SITE_ENVIRONMENT = 'local'
$env:SITE_URL = 'http://localhost:3000'
$env:FRONTEND_ORIGIN = $env:SITE_URL
$env:SITE_INDEXING_ENABLED = 'false'
$env:SAINTS_INTERNAL_DEMO = '0'
$env:SAINTS_AI_PUBLIC_PREVIEW = '0'
$env:SAINTS_AI_BACKEND_URL = 'http://127.0.0.1:8000'
$env:NEXT_TELEMETRY_DISABLED = '1'
New-Item -ItemType Directory -Path $logs -Force | Out-Null
$supervisorLog = Join-Path $logs 'supervisor.log'
if ((Test-Path -LiteralPath $supervisorLog) -and (Get-Item -LiteralPath $supervisorLog).Length -ge 1MB) {
    Move-Item -LiteralPath $supervisorLog -Destination (Join-Path $logs 'supervisor.previous.log') -Force
}

function Write-Status([string]$Message) {
    Add-Content -LiteralPath $supervisorLog -Value ('{0:o} {1}' -f [DateTimeOffset]::Now, $Message) -Encoding UTF8
}

function Stop-ManagedProcess([System.Diagnostics.Process]$Process) {
    if (!$Process.HasExited) {
        $taskkill = Join-Path $env:SystemRoot 'System32\taskkill.exe'
        & $taskkill /PID $Process.Id /T /F *> $null
    }
    $Process.Dispose()
}

$services = @(
    @{ Name = 'ia'; Port = 8000; Path = '/ready'; Expected = 'ready'; Executable = $python; Directory = $backendRoot;
        Arguments = @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000', '--workers', '1', '--no-access-log') },
    @{ Name = 'site'; Port = 3000; Path = '/healthz'; Expected = 'ok'; Executable = $node; Directory = $appRoot;
        Arguments = @('node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3000') }
)
Write-Status 'Supervisor iniciado.'

try {
    while ($true) {
        foreach ($service in $services) {
            $now = [DateTimeOffset]::UtcNow
            if ($service.Process -and $service.Process.HasExited) {
                Write-Status ('{0} encerrou. Reinício agendado.' -f $service.Name)
                $service.Process.Dispose()
                $service.Process = $null
                $service.RetryAt = $now.AddSeconds(5)
            }

            if (!$service.Process) {
                if ($service.RetryAt -and $service.RetryAt -gt $now) { continue }
                $service.RetryAt = $now.AddSeconds(15)
                $listeners = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
                if ($listeners.Port -contains $service.Port) {
                    Write-Status ('{0}: a porta {1} está ocupada.' -f $service.Name, $service.Port)
                    continue
                }
                try {
                    $service.Process = Start-Process -FilePath $service.Executable -ArgumentList $service.Arguments `
                        -WorkingDirectory $service.Directory -WindowStyle Hidden -PassThru `
                        -RedirectStandardOutput (Join-Path $logs ($service.Name + '.out.log')) `
                        -RedirectStandardError (Join-Path $logs ($service.Name + '.err.log'))
                    $service.ProbeAt = $now.AddSeconds(20)
                    $service.Failures = 0
                    Write-Status ('{0} iniciado. PID {1}.' -f $service.Name, $service.Process.Id)
                } catch {
                    Write-Status ('{0}: falha ao iniciar. Uma nova tentativa foi agendada.' -f $service.Name)
                }
                continue
            }

            if ($service.ProbeAt -gt $now) { continue }
            $service.ProbeAt = $now.AddSeconds(10)
            $uri = 'http://127.0.0.1:{0}{1}' -f $service.Port, $service.Path
            try {
                $status = Invoke-RestMethod -Uri $uri -TimeoutSec 3 -UseBasicParsing
                if ($status.status -ne $service.Expected) { throw 'Status inesperado.' }
                $service.Failures = 0
            } catch {
                $service.Failures++
                if ($service.Failures -ge 3) {
                    Write-Status ('{0}: três verificações falharam. Reiniciando o serviço.' -f $service.Name)
                    Stop-ManagedProcess $service.Process
                    $service.Process = $null
                    $service.RetryAt = $now.AddSeconds(5)
                }
            }
        }
        Start-Sleep -Seconds 3
    }
} catch {
    Write-Status ('Falha no supervisor. {0}' -f $_.Exception.GetBaseException().Message)
    throw
} finally {
    foreach ($service in $services) {
        if ($service.Process) { Stop-ManagedProcess $service.Process }
    }
}
