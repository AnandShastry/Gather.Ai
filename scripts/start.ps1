$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop with its WSL 2 Linux-container engine, then try again.' }
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { throw 'Docker Compose failed. Review the error above.' }
Write-Host 'Open http://localhost:8080'
Write-Host 'Initial email: admin@localhost'
Write-Host 'Retrieve initial password: docker compose exec api cat /data/secrets/bootstrap-password'
