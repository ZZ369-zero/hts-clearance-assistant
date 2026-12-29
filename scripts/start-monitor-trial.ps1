# Run once in PowerShell on the user's Windows machine. No elevation or stored password.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root '.tools\monitor-7d'
$node = (Get-Command node.exe).Source
$gh = (Get-Command gh.exe).Source
$identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
$name = 'HTS-ReadOnly-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
if (Test-Path -LiteralPath (Join-Path $dir 'config.json')) { throw 'Existing trial found. No changes made.' }
Push-Location -LiteralPath $root
$oldGh = $env:HTS_MONITOR_GH
try {
    $env:HTS_MONITOR_GH = $gh
    & $node 'scripts\monitor-trial.js' --start
    if ($LASTEXITCODE -ne 0) { throw 'Could not initialize trial.' }
    $runner = (Get-Command powershell.exe).Source
    $argsForTask = '-NoProfile -NonInteractive -WindowStyle Hidden -Command "& ''{0}'' ''.tools\monitor-7d\runtime\scripts\monitor-trial.js'' --tick; exit $LASTEXITCODE"' -f $node.Replace("'", "''")
    $action = New-ScheduledTaskAction -Execute $runner -Argument $argsForTask -WorkingDirectory $root
    $first = (Get-Date).AddMinutes(5).AddSeconds(5)
    $trigger = New-ScheduledTaskTrigger -Once -At $first -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 7)
    $trigger.EndBoundary = $first.AddDays(7).AddMinutes(1).ToString('yyyy-MM-ddTHH:mm:ss')
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 4) -DeleteExpiredTaskAfter (New-TimeSpan -Days 1)
    Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'HTS 7-day local read-only validation of published data. Does not dispatch updates.' | Out-Null
    Set-Content -LiteralPath (Join-Path $dir 'task.txt') -Value $name -Encoding ascii
    Start-ScheduledTask -TaskName $name
    Get-ScheduledTaskInfo -TaskName $name | Select-Object TaskName,LastRunTime,NextRunTime
} finally {
    $env:HTS_MONITOR_GH = $oldGh
    Pop-Location
}
