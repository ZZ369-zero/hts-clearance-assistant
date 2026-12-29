' Windows GUI host avoids creating a console during daily task startup.
Option Explicit
Dim runner, command
Set runner = CreateObject("WScript.Shell")
command = Chr(34) & WScript.Arguments.Item(0) & Chr(34) & " .tools\monitor-7d\runtime\scripts\monitor-trial.js --tick"
WScript.Quit runner.Run(command, 0, True)
