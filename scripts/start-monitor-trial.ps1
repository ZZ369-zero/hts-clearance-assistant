# Use -Migrate only for the existing trial attached to this checkout.
param([switch]$Migrate)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root '.tools\monitor-7d'
$configPath = Join-Path $dir 'config.json'
$node = (Get-Command node.exe).Source
$gh = (Get-Command gh.exe).Source
$runner = (Get-Command wscript.exe).Source
$identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
$oldGh = $env:HTS_MONITOR_GH
Push-Location -LiteralPath $root
try {
    $env:HTS_MONITOR_GH = $gh
    if ($Migrate) {
        $name = Get-Content -LiteralPath (Join-Path $dir 'task.txt')
        if ($name -notmatch '^HTS-ReadOnly-\d{8}-\d{6}$') { throw 'Unexpected trial task name.' }
        $task = Get-ScheduledTask -TaskName $name -TaskPath '\'
        if ($task.Actions.WorkingDirectory -ne $root -or $task.State -eq 'Running') { throw 'Invalid or active trial.' }
        $old = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
        if ([DateTimeOffset]::Now.ToUnixTimeMilliseconds() -ge $old.end) { throw 'Trial has ended.' }
        & $node --input-type=module -e "import {prepareRuntime} from './scripts/monitor-snapshot.js';prepareRuntime('.tools/monitor-7d/runtime')"
    } else {
        if (Test-Path -LiteralPath $configPath) { throw 'Existing trial found. No changes made.' }
        $name = 'HTS-ReadOnly-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
        & $node 'scripts\monitor-trial.js' --start
    }
    if ($LASTEXITCODE -ne 0) { throw 'Could not initialize trial.' }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'run-monitor-silent.vbs') -Destination (Join-Path $dir 'runtime\scripts\run-monitor-silent.vbs')
    $config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
    $first = [DateTimeOffset]::FromUnixTimeMilliseconds($config.start).LocalDateTime.AddDays(1).AddMinutes(1)
    while ($first -le (Get-Date)) { $first = $first.AddDays(1) }
    $end = [DateTimeOffset]::FromUnixTimeMilliseconds($config.end).LocalDateTime
    $arguments = '//B //NoLogo ".tools\monitor-7d\runtime\scripts\run-monitor-silent.vbs" "' + $node + '"'
    $action = New-ScheduledTaskAction -Execute $runner -Argument $arguments -WorkingDirectory $root
    $trigger = New-ScheduledTaskTrigger -Daily -At $first
    # The tick after expiry only builds the final local report, without any network reads.
    $trigger.EndBoundary = $end.AddMinutes(5).ToString('yyyy-MM-ddTHH:mm:ss')
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 4) -DeleteExpiredTaskAfter (New-TimeSpan -Days 1)
    $params = @{TaskName=$name; TaskPath='\'; Action=$action; Trigger=$trigger; Settings=$settings; Principal=$principal}
    if ($Migrate) {
        Set-ScheduledTask @params | Out-Null
        Enable-ScheduledTask -TaskName $name -TaskPath '\' | Out-Null
    } else {
        Register-ScheduledTask @params -Description 'HTS 7-day daily silent read-only verification.' | Out-Null
        Set-Content -LiteralPath (Join-Path $dir 'task.txt') -Value $name -Encoding ascii
    }
    Start-ScheduledTask -TaskName $name -TaskPath '\'
    Get-ScheduledTaskInfo -TaskName $name -TaskPath '\' | Select-Object TaskName,LastRunTime,NextRunTime
} finally {
    $env:HTS_MONITOR_GH = $oldGh
    Pop-Location
}
