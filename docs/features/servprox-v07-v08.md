# Servprox — beta V0.7/V0.8

## Instalação e moeda
- Aplicar a migração 0021 com o procedimento de migração existente; criar backup antes de atualizar.
- Para base nova brasileira, configurar NEXT_PUBLIC_SERVPROX_CURRENCY=BRL no ambiente de execução da API e no build Next.js. A ausência da variável mantém o modo legado USD. Não mudar a moeda de uma base existente sem classificar e reconciliar os registros históricos (incluindo propostas originalmente em BRL) e encerrar checkouts USD pendentes. Não há conversão cambial automática.
- No modo BRL, checkout e webhook Stripe USD são bloqueados; somente registro manual de pagamentos confirmados. A aprovação de nova proposta em BRL exige modo BRL. Mercado Pago/PIX/split/repasses não implementados.

No Windows PowerShell, para testar localmente uma base nova ou já conferida, execute na raiz do repositório: `$env:NEXT_PUBLIC_SERVPROX_CURRENCY = 'BRL'` antes de `pnpm dev`. Reinicie API e web após a alteração. Em Compose de produção, a variável do arquivo .env é passada para API e build web, mas o marketplace permanece bloqueado em produção.

## Conta de cliente
- /cliente: cadastro independente, login, logout, lista paginada, filtros e vinculação de pedido pelo link privado válido.
- /servicos: pedidos feitos durante a sessão do consumidor são ligados à conta; visitantes recebem um link de acompanhamento.
- /acompanhar?pedido=<id>: exige sessão de consumidor e titularidade; não depende da validade do link. Aprovação/recusa exige a revisão da proposta exibida para evitar aceitar alteração concorrente.
- /acompanhar#<token>: fluxo legado permanece disponível, e o cliente pode vincular o pedido. Não se atribui propriedade por coincidência de e-mail.
- A sessão do consumidor é distinta da sessão operacional do prestador; o token aleatório é armazenado como hash, cookie HttpOnly, SameSite=Strict, válido por 12h. E-mail não verificado; recuperação de senha pendente.
- Marketplace continua bloqueado em produção. Não habilitar antes de validar identidade, recuperação de conta, privacidade, moderação e testes completos.

## Roteiro de aceitação
1. Aplicar migrações; verificar paridade de schema.
2. Criar consumidor A, consumidor B e prestador. Em A, solicitar orçamento. B não consegue listar/consultar/decidir/avaliar pedidos de A usando o UUID.
3. Visitante solicita orçamento e guarda link. Vincular o link em A; B não consegue reivindicá-lo. Renovar link pelo prestador e confirmar que A ainda consegue acessar por sua conta.
4. Enviar proposta, visualizar em A, editar pelo prestador, tentar aprovar proposta antiga em A (deve falhar); recarregar e aprovar proposta atual. Repetir aprovação (uma única ordem).
5. Concluir ordem, consultar faturas enviadas, avaliar; tentativa duplicada deve falhar. Verificar média pública sem dados pessoais.
6. Validar logout, expiração de sessão, cadastro duplicado, moeda no painel, faturas/PDFs e bloqueio de checkout USD em BRL.
7. Executar os testes do projeto, build web/API/mobile e verificar telas em desktop e celular.
