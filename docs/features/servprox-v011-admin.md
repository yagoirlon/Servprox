# ServProx V0.11 — Central administrativa

Complementa a V0.12 sem revertê-la. Em Meu negócio → Central administrativa o operador autorizado visualiza indicadores globais de perfis, clientes, propostas, ordens do marketplace e campanhas; pesquisa e filtra perfis; bloqueia/desbloqueia; aceita, recusa ou encerra campanhas de teste; consulta o histórico das decisões. Nenhum pagamento real ou acesso a dados de contato, conversas, senhas ou documentos. O bloqueio retira o perfil da busca, impede acesso público ao acompanhamento conforme o fluxo existente e invalida a análise V0.12. Campanhas ativas não aparecem enquanto o perfil estiver bloqueado; podem voltar a aparecer se desbloqueado antes do vencimento, ou o administrador pode encerrá-las explicitamente.

## Configuração e teste
1. Faça backup; aplique migração 0025 com o procedimento do README, valide paridade.
2. Crie uma conta de operação separada, owner ativo, com e-mail confirmado pela Central de Segurança. Não utilize a conta demo nem compartilhe senha. Consulte o UUID local em `GET /api/auth/me` com a sessão ou no PostgreSQL: `SELECT id,email FROM users WHERE role='owner' AND active AND email_verified_at IS NOT NULL;`.
3. Defina `SERVPROX_PLATFORM_ADMIN_USER_ID=<UUID>` no .env da raiz; reinicie a API. Sem UUID válido e e-mail confirmado o acesso é negado. O antigo SERVPROX_TEST_ADMIN_EMAIL não concede acesso: as rotas /test-admin foram retiradas (410). O revisor V0.12 é configurado separadamente.
4. Entre com a conta de operação. Abra Meu negócio → Central administrativa. Registre justificativa sem dados pessoais para cada ação. Não é permitido moderar a própria empresa.
5. Use uma segunda conta, de outra empresa, para registrar perfil e campanha de teste. Teste busca, status, bloqueio, desbloqueio e invalidação do selo, rejeição, ativação sem cobrança e encerramento; veja histórico. Teste que o segundo prestador não vê a Central e recebe 403 nas APIs.
6. O histórico é somente leitura pela API administrativa; não é um log antifraude imutável contra acesso direto ao banco. Não use o beta em produção.

## Limites
Não é um painel de edição de contas de clientes, acesso a dados privados, alteração de usuários, estorno, custódia ou pagamentos. Stripe Connect permanece etapa posterior. A fila de análise comercial V0.12 continua independente. A migração é aditiva; não apaga registros anteriores.
