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
