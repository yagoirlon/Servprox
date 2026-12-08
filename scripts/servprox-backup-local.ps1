# Backup do PostgreSQL local; nao altera o banco. Execute na raiz do projeto.
param([string]$Destination = (Join-Path $HOME "ServproxBackups"))
$ErrorActionPreference = "Stop"
if (-not (Test-Path "infra/compose.yml")) { throw "Execute na raiz do ServProx." }
New-Item -ItemType Directory -Force -Path $Destination | Out-Null
$stamp = (Get-Date -Format "yyyyMMdd-HHmmss") + "-" + ([guid]::NewGuid().ToString("N").Substring(0,8))
$name = "servprox-$stamp.dump"
$remote = "/tmp/$name"
$local = Join-Path $Destination $name
try {
    docker compose -f infra/compose.yml exec -T postgres pg_dump -U ofp -d ofp -Fc -f $remote
    if ($LASTEXITCODE -ne 0) { throw "Falha no pg_dump." }
    docker compose -f infra/compose.yml exec -T postgres pg_restore --list $remote | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Arquivo de backup invalido." }
    docker compose -f infra/compose.yml cp "postgres:$remote" $local
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $local) -or (Get-Item $local).Length -eq 0) { throw "Falha ao copiar backup." }
    Get-FileHash -Algorithm SHA256 $local
    Write-Host "Backup PostgreSQL salvo em $local. Guarde-o com acesso restrito."
} finally {
    docker compose -f infra/compose.yml exec -T postgres rm -f $remote | Out-Null
}

