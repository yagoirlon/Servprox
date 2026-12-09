# ServProx V0.12.1 — Correções de qualidade

- Prévias e visualização HTML de faturas e orçamentos usam a sessão autenticada do servidor; respostas privadas não são armazenadas em cache.
- Corrigida a edição e persistência dos horários comerciais.
- Revisados textos da gestão, relatórios, diagnósticos, agenda, clientes, integrações e documentos para português do Brasil. Os dados demonstrativos de instalações novas também foram localizados; dados existentes não são substituídos.
- Corrigida a adaptação móvel do formulário de novo serviço e a resposta a dados incompletos no painel profissional.
- O vídeo público permite o domínio de mídia autorizado; disponibilidade e desempenho dependem da origem externa.
- Rotas públicas antigas de agendamento demonstrativo agora encaminham à busca real de serviços; o portal antigo sem token encaminha à área do cliente. Links privados assinados permanecem disponíveis.
- Recebimentos identificam Stripe Connect como integração planejada, sem ativar cobranças ou repasses reais. Uma indicação de retorno de pagamento não comprova a liquidação.
- Testes automatizados foram atualizados para a interface brasileira e os contratos atuais da API.

## Configuração e limites

Use a configuração contábil BRL em uma instalação brasileira. Não reclassifique saldos históricos em USD como BRL sem conciliação e uma decisão explícita de migração. As demonstrações de diagnóstico não substituem procedimentos técnicos validados para um equipamento real. O ambiente de testes não valida cobranças externas, repasses, entrega de e-mail/SMS por provedores reais ou serviços de terceiros.
