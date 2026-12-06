# Servprox V0.9 — comunicação e fotos (beta)
- A migração 0022 cria mensagens e adiciona autorização explícita de divulgação por foto. Fotos existentes e novas começam privadas.
- Na ordem de serviço, o responsável/dispatcher pode compartilhar e revogar imagens individualmente; confirmar que não incluem dados de terceiros ou documentos privados. A revogação impede novos downloads, mas não apaga cópias já feitas.
- A área /acompanhar exibe as fotos da ordem aprovada com autorização, após validar o pedido, organização e titularidade ou token privado. IDs de fotos de outras ordens e fotos não compartilhadas não dão acesso.
- O chat de texto está disponível nas solicitações, pelas páginas do prestador e cliente; cada conversa pertence a um pedido e à organização. Últimas 100 mensagens, atualização manual, limite de 2.000 caracteres, sem anexos. Pedidos recusados ou encerrados ficam somente leitura.
- Mercado Pago, notificações push, moderação e verificação de identidade ainda não implementados; produção continua bloqueada.

## Testes de aceitação
1. Aplicar migrações 0021 e 0022 em base de teste.
2. Enviar duas fotos numa ordem aprovada, compartilhar apenas uma. O cliente deve ver apenas a autorizada, e outro cliente ou prestador não pode acessar por UUID.
3. Revogar compartilhamento e confirmar que o arquivo deixa de ser acessível; repetir em sessão cliente e link privado.
4. Cliente envia mensagem; profissional visualiza e responde. Outros pedidos não podem ler/enviar na conversa. Encerrar pedido e verificar bloqueio de novas mensagens.
5. Confirmar que fotos antigas continuam privadas e que nenhum objeto de armazenamento ou nome de arquivo é retornado ao consumidor.
