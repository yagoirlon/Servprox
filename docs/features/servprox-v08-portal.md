# Servprox V0.8 — Portal do cliente e histórico de atendimento

## Escopo
- /cliente: resumo de todos os pedidos da conta, filtros no servidor antes da paginação, busca por profissional, título ou descrição e indicação de avaliações pendentes.
- Minha conta: edição do nome e alteração de senha com senha atual. A alteração invalida as sessões antigas e abre nova sessão no navegador atual. O e-mail permanece somente leitura até existir verificação.
- /servicos: preenchimento voluntário do nome e e-mail da conta, confirmação de vínculo retornada pela API e manutenção da autorização de compartilhamento.
- /acompanhar: etapas derivadas da situação atual (não são um histórico de auditoria), seleção explícita de 1 a 5 estrelas e informações de fatura já existentes.
- /marketplace: Ver perfil do cliente, com histórico de até 50 pedidos da própria empresa, contadores totais e avaliações do atendimento quando presentes. Pedidos anônimos não são agrupados por nome, telefone ou e-mail. Contadores públicos do profissional consideram serviços contratados no marketplace, não todos os serviços internos do CRM.

## Validação
Sem novas migrações nesta etapa. Atualize API e web juntas. Com as dependências instaladas, execute as verificações do repositório e o teste de integração Servprox com SERVPROX_TEST_DATABASE_URL apontando exclusivamente para uma base de teste isolada e migrada. Não use a base de produção.
O teste cobre busca em pedidos de páginas diferentes, resumo, filtros, conta e troca de senha, isolamento de consumidores e empresas, histórico anônimo e avaliações, além do fluxo anterior de proposta, chat e fotos.

Testes unitários (sem banco de dados):
```sh
pnpm --filter @ofp/api test
pnpm --filter @ofp/web test:unit
```
A suíte da API pula somente o cenário de integração Servprox se a URL de teste não estiver configurada. Os testes unitários verificam hash de senhas, limite de tentativas, parâmetros de busca, sessões, aprovação, tratamento de erros e valores em reais. As respostas HTTP dos testes do cliente web são simuladas; não substituem um teste com a API e PostgreSQL reais.

Roteiro manual:
1. Entre em /cliente, edite o nome, altere a senha e verifique a invalidação de outro navegador autenticado.
2. Solicite orçamento em /servicos, com e sem conta, confira a autorização de compartilhamento e o link de acompanhamento.
3. No painel do prestador abra Ver perfil do cliente. Confirme que serviços de outras empresas não aparecem.
4. Envie proposta e aprove pelo portal; confira o filtro de ativos e o progresso.
5. Conclua a ordem, acesse A avaliar, selecione uma nota e envie. Confirme que a avaliação deixa a fila.

## Limites
Não verifica identidade nem e-mail. Não oferece recuperação de senha, checkout PIX, custódia ou repasse automático. Avaliações exibidas no perfil são avaliações do atendimento pelo cliente, não notas de reputação do cliente. O bloqueio de produção permanece. Sem publicação ou movimentação financeira nesta atualização.

## Correções de nacionalização e fatura PDF

Para uma instalação de testes em que os valores registrados são reais, defina `NEXT_PUBLIC_SERVPROX_CURRENCY=BRL` no arquivo `.env` da raiz (ou como variável de ambiente antes de iniciar `pnpm dev`), e reinicie API e web. A aprovação de propostas BRL permanece bloqueada em instalações USD. Não altere a moeda de registros financeiros reais sem reconciliar a origem de todos os valores; não há conversão de câmbio nem moeda por lançamento.

Os textos antigos idênticos aos padrões em inglês são exibidos em português no modo BRL; mensagens personalizadas são preservadas. Corrigimos as posições dos quadros, colunas e totais do PDF, e adicionamos a ação explícita Atualizar PDF na página de fatura. PDFs já baixados ou armazenados não são reescritos automaticamente. Guarde a versão antiga se precisar do histórico; a atualização usa os dados e a moeda atuais.

A Biblioteca de diagnóstico foi traduzida (rótulos, botões, status e exemplos conhecidos de demonstração). Os dados técnicos originais não são modificados.
