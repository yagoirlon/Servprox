# ServProx V0.12 — Verificação profissional (beta local)

## Escopo
Esta versão entrega análise **manual dos dados comerciais publicados**, não verificação de CPF/CNPJ, identidade, habilitação técnica ou antecedentes. O selo público "Perfil analisado" não representa certificação, garantia de qualidade ou Stripe KYC. Não colete documentos, selfies, dados bancários ou números de CPF/RG no beta. A verificação documental por um provedor especializado e o Stripe Connect serão etapas posteriores. O marketplace continua bloqueado em produção e não há pagamentos reais. A disponibilidade de Stripe Identity para a conta brasileira deve ser conferida antes de integrar (a documentação oficial de Identity não lista o Brasil como local de operação da conta em dezembro de 2026). Não confunda os requisitos de identificação de contas Stripe Connect, necessários para receber pagamentos, com uma certificação profissional.

## Como testar
1. Faça backup (veja [V0.10](servprox-v010-security.md)), atualize a branch e aplique a migração 0024 com `pnpm.cmd db:migrate` após autorizar `ALLOW_SCHEMA_PUSH=true`. Valide com `pnpm.cmd db:parity`. Não use reset ou db:push.
2. No painel do prestador, salve e publique o perfil com dados fictícios. Confirme o e-mail pela Central de Segurança (SMTP precisa estar configurado).
3. Abra Meu negócio → Verificação profissional e solicite análise.
4. Use uma segunda conta profissional, de outra empresa, como operador de verificação. Consulte seu ID em `GET http://localhost:3001/api/auth/me` enquanto conectado nessa conta (mesmo host da interface) ou consulte a base local com `SELECT id, email FROM users WHERE role='owner' AND active;`. Escolha a conta administrativa correta, configure `SERVPROX_VERIFICATION_ADMIN_USER_ID=<UUID>` no .env da raiz, reinicie a API. Não compartilhe credenciais. Sem UUID configurado a fila fica desabilitada.
5. Entre nesta segunda conta e abra Meu negócio → Fila de verificação. Analise as informações, confirme a revisão e registre justificativa sem dados pessoais. O administrador não pode julgar a própria empresa.
6. Verifique o selo na busca pública e no detalhe do perfil. Edite nome, especialidade, descrição, cidade, UF, WhatsApp ou publicação: o selo é retirado e o perfil precisa de nova análise. O bloqueio também invalida. Logo/foto não integra a análise comercial.
7. Simule rejeição, reenvio, retirada da solicitação e revogação do selo. Confira se o histórico fica na área privada e se outro prestador não pode acessar a fila.

O perfil antigo permanece publicado, quando já publicado, mas não analisado; nenhum selo é concedido automaticamente. A migração adiciona status, revisão e tabela de histórico com referência ao operador. Decisões são transacionais e rejeitam revisões antigas. A consulta administrativa é paginada.

A configuração do operador é independente de SERVPROX_TEST_ADMIN_EMAIL, que continua sendo a autorização legada de moderação/anúncios no beta. A V0.11 (administração geral) não foi implementada nesta branch; a V0.12 inclui sua própria fila restrita. 
