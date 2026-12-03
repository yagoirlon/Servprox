# Servprox — área do cliente

## Decisão
O fluxo principal é autenticado no próprio site, sem links externos de avaliação. A conta do consumidor não cria uma organização nem recebe JWT de funcionário. Manter sessão e permissões separadas.

## Modelo proposto
- consumer_accounts: identidade global, e-mail normalizado único, hash de senha, verificação de e-mail, estado ativo.
- consumer_sessions: token aleatório armazenado como hash, expiração, revogação; cookie HttpOnly, SameSite e Secure em produção.
- service_requests: consumer_id, profile_id, org_id, estado, job_id associado após aceite; vínculo explícito e não baseado em coincidência de e-mail.
- customer_completion: confirmação do consumidor, vinculada ao serviço contratado.
- reviews: preservar avaliações legadas separadas de avaliações autenticadas; unicidade por serviço contratado, nota 1–5, comentário opcional, autoria registrada pelo servidor.

## Fluxo
Consumidor autenticado solicita orçamento; prestador aceita e cria ordem vinculada em transação; prestador informa conclusão; consumidor confirma; interface exibe avaliação ou opção de avaliar depois. Notas públicas somente de avaliações autenticadas, sem misturar registros legados.

## Segurança
Nunca autorizar por org_id, customer_id ou job_id enviados pelo navegador sem validar vínculo com a sessão. Não usar JWT de funcionário para consumidor. Aplicar proteção CSRF, limitação de tentativas, verificação de e-mail, isolamento de dados e revogação de sessões. Fotos privadas por padrão; compartilhamento por autorização explícita. Não habilitar marketplace em produção antes dos critérios existentes.

## Entregas
1. Modelo, migrações, sessão e testes de conta do consumidor.
2. Solicitação autenticada e vínculo com ordem de serviço.
3. Confirmação e avaliação transacional pelo consumidor.
4. Área web responsiva e solicitação de avaliação dentro do histórico.
5. Fotos autorizadas e relatórios.
6. Testes de integração, abuso, isolamento, concorrência e dispositivo.

O endpoint legado de convite por funcionário não deve permanecer ativo no fluxo de avaliações verificadas. Desativar até existir autorização autenticada do consumidor. Este documento não representa implementação das contas.
