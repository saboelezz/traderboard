# Brings the server's newest backup to this computer and keeps the newest 60:  powershell -File server\fetch-backup.ps1
# It holds customers' trades: the folder is outside Google Drive on purpose. Needs the "traderboard" entry in ~/.ssh/config.
$ErrorActionPreference = "Stop"
$folder = Join-Path $env:USERPROFILE "TraderBoard-backups"
New-Item -ItemType Directory -Force $folder | Out-Null
$line = ssh -o BatchMode=yes -o ConnectTimeout=20 traderboard "cd /opt/traderboard/backups && stat -c '%s %n' traderboard-*.dump | tail -1"
if ($LASTEXITCODE -ne 0 -or $line -notmatch '^(\d+) (traderboard-[\d-]+\.dump)$') { throw "The server gave no backup: $line" }
$size, $name = [long]$Matches[1], $Matches[2]
$file = Join-Path $folder $name
if (-not (Test-Path $file)) {
  scp -q -o BatchMode=yes "traderboard:/opt/traderboard/backups/$name" "$file.part"
  if ($LASTEXITCODE -ne 0 -or (Get-Item "$file.part").Length -ne $size) { throw "The copy of $name is not complete." }
  Move-Item "$file.part" $file
}
# Only reached after a good copy, so failing days never use up the old ones.
Get-ChildItem $folder -Filter "traderboard-*.dump" | Sort-Object Name -Descending | Select-Object -Skip 60 | Remove-Item
"Newest copy here: $name ($([math]::Round($size / 1MB, 1)) MB), $((Get-ChildItem $folder -Filter 'traderboard-*.dump').Count) in all"
