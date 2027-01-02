# Runs the real setup wizard page by page, as a person would, and keeps a
# picture of each page. Then checks that the installed app opens and works.
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force out | Out-Null
Copy-Item (Get-ChildItem target/release/bundle/nsis/*.exe)[0] out/Streakd-windows-setup.exe
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$shell = New-Object -ComObject WScript.Shell

function Save-Screen($name) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  [System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $bmp.Save("$pwd\out\windows-$name.png")
}
function Step-Next { $null = $shell.AppActivate('Streakd Setup'); Start-Sleep -Milliseconds 400; $shell.SendKeys('{ENTER}') }

$exe = Join-Path $env:LOCALAPPDATA 'Streakd\streakd.exe'
Start-Process out/Streakd-windows-setup.exe
Start-Sleep 6; Save-Screen '1-welcome'
Step-Next; Start-Sleep 2; Save-Screen '2-folder'
Step-Next; Start-Sleep 2; Save-Screen '3-installing'
for ($i = 0; $i -lt 30 -and -not (Test-Path $exe); $i++) { Start-Sleep 1 }
if (-not (Test-Path $exe)) { throw 'The wizard did not install Streakd' }
Start-Sleep 5; Step-Next; Start-Sleep 2; Save-Screen '4-finish'
Step-Next # Finish, with "Open Streakd and take the tour" ticked
Start-Sleep 15; Save-Screen '5-app'
if (-not (Get-Process streakd -ErrorAction SilentlyContinue)) { throw 'Finishing the wizard did not open Streakd' }
if (-not (Test-Path "$env:APPDATA\dev.streakd.todo\widget.json")) { throw 'The interface never reached the engine' }

# Closing the window quits, unless an alert is still to come.
function Close-Window { $null = (Get-Process streakd).CloseMainWindow(); Start-Sleep 4 }
Close-Window
if (Get-Process streakd -ErrorAction SilentlyContinue) { throw 'It should quit when no alert is waiting' }
$day = (Get-Date).AddDays(1).ToString('yyyy-MM-dd')
$soon = (Get-Date).AddSeconds(45)
@"
{"nextId":2,"tasks":[{"id":1,"title":"later","due":"$day","at":"09:00:00","created":"2027-01-01T10:00:00"},
{"id":2,"title":"soon","due":"$($soon.ToString('yyyy-MM-dd'))","at":"$($soon.ToString('HH:mm:ss'))","created":"2027-01-01T10:00:00"}],"settings":{"onboarded":true}}
"@ | Set-Content "$env:APPDATA\dev.streakd.todo\streakd.json"
Start-Process $exe; Start-Sleep 8; Close-Window
if (-not (Get-Process streakd -ErrorAction SilentlyContinue)) { throw 'It quit although an alert is waiting' }
Start-Sleep 45; Save-Screen '6-alert'
$tasks = (Get-Content "$env:APPDATA\dev.streakd.todo\streakd.json" -Raw | ConvertFrom-Json).tasks
if (-not ($tasks | Where-Object title -eq 'soon').alerted) { throw 'The alert did not fire while hidden' }
