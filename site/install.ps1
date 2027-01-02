# Installs or updates Streakd on Windows:
#   irm https://streakd-wheat.vercel.app/install.ps1 | iex
# It downloads the latest release from GitHub, checks it is intact, and runs
# the installer. Your tasks are kept. Nothing else is changed.
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue' # much faster downloads in Windows PowerShell
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $from = 'https://github.com/vishnu-vikas-5/streakd/releases/latest/download'
  $file = 'Streakd-windows-setup.exe'
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('streakd-' + [Guid]::NewGuid())
  New-Item -ItemType Directory $tmp | Out-Null
  try {
    Write-Host 'Downloading Streakd...'
    foreach ($name in 'SHA256SUMS.txt', $file) {
      # A stalled connection is dropped and tried again, never waited on forever.
      for ($try = 1; ; $try++) {
        try { Invoke-WebRequest "$from/$name" -OutFile "$tmp\$name" -UseBasicParsing -TimeoutSec 120; break }
        catch { if ($try -ge 4) { throw "The download didn't work. Are you online?" }; Start-Sleep 1 }
      }
    }
    $line = Get-Content "$tmp\SHA256SUMS.txt" | Where-Object { $_ -like "*  $file" }
    $want = "$line".Split(' ')[0]
    $got = (Get-FileHash "$tmp\$file" -Algorithm SHA256).Hash
    if (-not $want -or $want -ne $got) { throw 'The download is damaged. Please try again.' }
    Write-Host 'Installing...'
    # /P shows only a progress bar; /R opens Streakd afterwards.
    # Not -Wait: that would also wait for Streakd itself to be closed.
    $setup = Start-Process "$tmp\$file" -ArgumentList '/P', '/R' -PassThru
    $null = $setup.Handle # without this, Windows PowerShell loses the exit code
    $setup.WaitForExit()
    if ($setup.ExitCode -ne 0) { throw "The installer stopped (code $($setup.ExitCode))." }
    Write-Host 'Streakd is installed.'
  } finally {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
