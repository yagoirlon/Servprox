# Servprox V0.7 — estabilidade e nacionalização

Esta rodada consolida a V0.7 sem remover as funcionalidades de cliente, chat e fotografias adicionadas anteriormente.

- Pagamentos e preços aceitam vírgula ou ponto decimal (sem separador de milhar). Valores inválidos e subtotais fora do limite são rejeitados; cancelar a edição de preço não grava zero.
- Faturas, orçamentos, configurações, modelos de mensagem e avisos de cadastro receberam tradução para português.
- Novos cadastros de prestador em modo BRL recebem textos padrão em português e fuso America/Sao_Paulo. Configurações existentes, números de documento e textos personalizados não são alterados automaticamente.
- Login e cadastro confirmam a sessão. A consulta de sessão verifica a conta ativa e a função no banco.
- Comandos de desenvolvimento e banco carregam o .env da raiz. Variáveis já definidas pelo ambiente têm precedência.
- A moeda é uma configuração explícita única por instalação. USD continua sendo o comportamento legado quando a variável está ausente. Não há conversão de valores históricos.

## Testes
1. Testes unitários de moeda: vírgula, ponto, zero, duas casas, valores inválidos e limite de inteiro do PostgreSQL.
2. Testes de configurações: textos/fuso brasileiros e preservação de dados personalizados.
3. Rodar build, testes de API, testes de interface e migrações em base isolada.
4. Criar prestador fictício, abrir fatura e orçamento, editar item, cancelar prompt e registrar pagamento confirmado; conferir PDF.
5. Verificar login, logout, conta desativada, sessão expirada, e criação de cliente independente.

## Limites
Marketplace segue bloqueado em produção; cobranças reais em BRL, Mercado Pago, PIX automático e repasses não estão habilitados. Telas secundárias e conteúdo personalizado podem ainda conter inglês. É necessário validar build e testes de integração antes de divulgar a versão.
