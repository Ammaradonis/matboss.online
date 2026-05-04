@echo off
powershell -NoProfile -ExecutionPolicy Bypass -Command "$line = Get-Content -LiteralPath 'C:\Users\FingerWeg\CascadeProjects\matboss.online\.env' | Where-Object { $_ -match '^SERVER-PASSWORD=' } | Select-Object -First 1; if ($null -eq $line) { exit 1 }; $value = $line -replace '^SERVER-PASSWORD=', ''; [Console]::Out.Write($value)"
