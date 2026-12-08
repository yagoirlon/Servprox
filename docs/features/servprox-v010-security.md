# ServProx V0.10 — Segurança e estabilidade

## Mudanças

- Área de segurança em /seguranca, com recuperação de senha separada para cliente e prestador.
- Confirmação de e-mail a partir de uma sessão autenticada. Recuperação somente para endereços já confirmados; contas existentes continuam acessíveis com a senha atual. Confirmação de e-mail NÃO representa verificação de identidade.
- Links aleatórios de uso único, com hash no banco, validade de 24 horas (confirmação) ou 30 minutos (recuperação), intervalo mínimo de reenvio de 60 segundos, limites por IP e mensagens genéricas de recuperação. O token fica no fragmento do link e não na URL enviada ao servidor web.
- Senhas novas de 12 a 128 caracteres; senhas históricas de prestadores continuam aceitas no login. Redefinição e alteração de senha revogam sessões anteriores. Mudanças administrativas de papel/atividade invalidam JWTs anteriores.
- O acesso anônimo de desenvolvimento deixa de ser padrão. OFP_ALLOW_DEV_AUTH_BYPASS=true é uma exceção explícita para ambientes locais, nunca em produção. Em testes unitários o fallback continua permitido; credenciais inválidas não acionam o fallback.
- CORS local limitado a localhost:3000 e 127.0.0.1:3000, salvo configuração explícita. O registro de prestadores continua sujeito a OFP_ALLOW_PUBLIC_REGISTRATION.
- Migração aditiva 0023: sem exclusão de contas, ordens, fotos ou registros financeiros.

## Backup local antes da migração (PowerShell)

Feche os processos de API/web para evitar gravações durante o backup. Execute a partir da raiz do projeto com Docker Desktop ativo. O arquivo contém dados pessoais: guarde-o em local restrito, preferencialmente criptografado, fora do Git.

```powershell
docker compose -f infra/compose.yml up -d postgres redis
docker compose -f infra/compose.yml exec -T postgres pg_isready -U ofp
# Continue somente quando aceitar conexões.
powershell -ExecutionPolicy Bypass -File scripts/servprox-backup-local.ps1
```

Este procedimento faz uma cópia do PostgreSQL local (ofp), não inclui arquivos de fotos, uploads nem configurações. Preserve também o diretório de uploads real e o .env de forma segura. Para produção, use o procedimento de backup/restauração criptografados documentado no projeto; valide a restauração em banco isolado, nunca no banco em uso. Não use db:push ou reset para substituir a migração.

```powershell
pnpm.cmd install
$env:ALLOW_SCHEMA_PUSH="true"
try { pnpm.cmd db:migrate; if ($LASTEXITCODE -ne 0) { throw "Falha na migração" } }
finally { Remove-Item Env:\ALLOW_SCHEMA_PUSH -ErrorAction SilentlyContinue }
pnpm.cmd db:parity
pnpm.cmd dev
```

Se houver erro de migração/paridade, pare e investigue; não execute reset ou seed sobre a base atual.

## E-mail

Configure SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM e PUBLIC_WEB_URL no .env local (não envie segredos ao Git). Sem configuração, o sistema retorna uma mensagem de indisponibilidade e não tenta enviar e-mail. Use uma caixa de teste e abra o link no mesmo computador se PUBLIC_WEB_URL=http://localhost:3000. Em produção a recuperação exige origem HTTPS e TLS SMTP. Os limites de requisição são por processo; para escala horizontal, adote rate limit compartilhado antes de abrir ao público. O marketplace continua em beta local e pagamentos reais não foram habilitados.

## Testes

- `pnpm.cmd --filter @ofp/api test`: testes unitários, incluindo tokens, senhas, CORS e revogação.
- `SERVPROX_TEST_DATABASE_URL`: opt-in para testes de integração em uma base separada e migrada, nunca na base com dados reais.
- Teste manual: login cliente e prestador, confirmação de e-mail, recuperação, tentativa de reutilização do link, sessão antiga rejeitada e nova senha aceita.
- Regressão de contratação: solicitação, proposta, aprovação, ordem, fotos, chat, avaliação e fatura.
- Teste de restauração separado e entrega SMTP real ficam como portas de liberação; não confundir teste unitário com homologação.

