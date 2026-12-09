# ServProx — confirmação real de e-mail e celular

As duas integrações são opcionais e ficam desativadas sem configuração. A validação é de posse do contato, não de identidade, não substitui senha e não é autenticação de dois fatores. Não ativa pagamentos.

## Ativar e-mail

1. Em https://resend.com/domains, verifique um domínio próprio com os registros DNS indicados pelo provedor. Configure uma chave restrita ao envio do domínio em https://resend.com/api-keys. Use um remetente autorizado, por exemplo `ServProx <contato@SEU-DOMINIO>`. Não habilite rastreamento de cliques para links privados de segurança.
2. No ambiente privado do **servidor API**, configure `ACCOUNT_EMAIL_PROVIDER=resend`, `RESEND_API_KEY` e `RESEND_FROM`. A alternativa SMTP usa `ACCOUNT_EMAIL_PROVIDER=smtp` e as variáveis SMTP já existentes. O Resend aqui é específico de confirmação e recuperação de conta; as faturas e demais e-mails continuam com SMTP.
3. Configure `PUBLIC_WEB_URL` como o endereço público HTTPS real do site, não como localhost em produção. Acesse Segurança da conta e solicite a confirmação. O link é de uso único, válido por 24 h. Recuperação de senha: 30 min, somente para e-mail confirmado.

## Ativar SMS

1. Em https://console.twilio.com/, configure um serviço dedicado Twilio Verify (não um número comprado na API de verificação SMS de terceiros). Defina seis dígitos, habilite Brasil nas permissões geográficas, desabilite outros países e habilite Fraud Guard. Configure alertas de consumo/limites da conta. Em conta trial, confirme as restrições do destinatário no painel.
2. Configure `ACCOUNT_SMS_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID` (AC...), `TWILIO_VERIFY_SERVICE_SID` (VA...), `TWILIO_API_KEY_SID` (SK...) e `TWILIO_API_KEY_SECRET` no servidor API. As chaves devem ter permissões de criação e verificação de desafios Verify. Não insira chaves na interface, nem em arquivos versionados ou mensagens.
3. Após confirmar seu e-mail, solicite SMS para seu próprio celular brasileiro em Segurança da conta. O código é verificado no provedor e nunca armazenado ou retornado pela ServProx. Há intervalo mínimo de 60 s, três solicitações por hora por conta e cinco verificações por desafio, mais limites por IP. O desafio expira localmente em até dez minutos. O número anterior permanece confirmado até comprovação do novo.

## Implantação

Revise/aplique a migração `0026_account_phone_verification.sql` pelo procedimento já adotado no projeto (`ALLOW_SCHEMA_PUSH=true pnpm db:migrate` e `pnpm db:parity`). Faça backup antes de migrar produção. O compose de produção repassa as configurações apenas ao contêiner da API. Reinicie a API após atualizar seu gerenciador de segredos.

## Aceitação real (somente com autorização e conta de teste)

- Solicitar e-mail para uma caixa de entrada sob seu controle; verificar recebimento, link, uso único e status na conta.
- Solicitar SMS para um celular sob seu controle; conferir código incorreto, código correto e estado persistido.
- Verificar o comportamento de erro com configuração ausente. Monitorar custo e logs do provedor, sem expor códigos, tokens ou destinatários.
- Não confundir resposta de aceitação do serviço com entrega ao destinatário. A confirmação só acontece ao consumir o link ou aprovar o código.

Os testes automatizados simulam as respostas dos provedores sem enviar mensagens pagas; envio real exige credenciais privadas, domínio/remetente e infraestrutura de rede pública.
