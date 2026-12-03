@echo off
setlocal
cd /d "%~dp0.."
set "NODE_ENV=development"
set "DATABASE_URL=postgres://ofp:ofp@localhost:5432/ofp"
set "API_HOST=127.0.0.1"
set "API_PORT=3001"
set "NEXT_PUBLIC_API_URL=http://localhost:3001"
set "INTERNAL_API_URL=http://127.0.0.1:3001"
set "SERVPROX_TEST_ADMIN_EMAIL=owner@demo.test"
echo [1/5] Verificando portas e ferramentas...
node scripts\servprox-local-check.mjs ports
if errorlevel 1 goto fail
call pnpm.cmd --version
if errorlevel 1 goto fail
docker info >nul 2>&1
if errorlevel 1 (
  echo Abra o Docker Desktop e confirme Engine running.
  goto fail
)
echo [2/5] Iniciando PostgreSQL e Redis...
docker compose -f infra/compose.yml up -d --wait postgres redis
if errorlevel 1 goto fail
echo [3/5] Aplicando migracoes sem apagar registros...
set "ALLOW_SCHEMA_PUSH=true"
call pnpm.cmd db:migrate
if errorlevel 1 goto fail
set "ALLOW_SCHEMA_PUSH="
echo [4/5] Iniciando API...
start "ServProx API" cmd.exe /d /k "pnpm.cmd dev:api"
node scripts\servprox-local-check.mjs api
if errorlevel 1 goto fail
echo [5/5] Iniciando interface...
start "ServProx WEB" cmd.exe /d /k "pnpm.cmd --filter @ofp/web exec next dev -H 127.0.0.1 -p 3000"
echo.
echo Abra http://localhost:3000/login quando o terminal WEB mostrar Ready.
echo Para testar a conta de demonstracao: node scripts\servprox-local-check.mjs login
exit /b 0
:fail
echo.
echo Inicializacao interrompida. Nenhum comando de exclusao foi executado.
echo Confira o erro acima e os terminais da ServProx.
exit /b 1
