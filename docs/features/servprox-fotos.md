# Servprox Fotos — preparação do módulo

## Objetivo
Evoluir a documentação fotográfica das ordens de serviço existentes, sem criar outro cadastro de usuários ou instalar ODK Central nesta primeira etapa.

## Base existente
- API Fastify: apps/api/src/routes/photos.ts (upload multipart, listagem por ordem, leitura de arquivo).
- Armazenamento: apps/api/src/uploads.ts.
- Banco: packages/db/drizzle/0003_add_photos.sql.
- Testes: apps/api/test/photos.route.test.ts.
- Web Next.js e aplicativo técnico Expo.

## Primeira entrega funcional
1. Galeria por ordem de serviço com captura de câmera e seleção de arquivo.
2. Metadados persistentes: etapa (antes, durante, depois), legenda, autor e horário registrado pelo servidor; migração compatível com registros antigos.
3. Comparação lado a lado, sem alterar os arquivos originais.
4. Relatório imprimível em português com fotos autorizadas, identificação da ordem, empresa e descrição; exportação PDF por impressão inicialmente.
5. Estados de carregamento, erro, lista vazia e reenvio; interface responsiva.

## Segurança e privacidade
Reutilizar autenticação e escopo da organização. Validar a autorização sobre cada ordem e foto, inclusive técnico atribuído quando aplicável. Não aceitar org_id ou autor fornecidos pelo cliente como autoridade. Manter arquivos privados, validar bytes e limites, não publicar links permanentes sem autorização. Geolocalização somente opcional e consentida; remover metadados sensíveis em exportações públicas. Definir retenção, exclusão e backup antes da produção. Não armazenar segredos no GitHub.

## ODK
Avaliar integração REST separada para formulários e coleta offline na fase seguinte. Não incorporar a stack Docker do ODK ao monorepo agora. Revisar licenças AGPL do núcleo e Apache 2.0 do ODK e dependências antes de distribuição comercial.

## Critérios de aceite
- Usuário autenticado autorizado consegue enviar imagem real, recarregar e encontrá-la na ordem.
- Usuário de outra organização não consegue listar, ler ou modificar fotos.
- Fotos antigas continuam acessíveis.
- Relatório contém somente fotos da ordem autorizada.
- Testes de upload inválido, tamanho, isolamento de organizações, metadados e impressão.
- Executar testes API/web, typecheck mobile e checklist de release; validar câmera em dispositivo real.
- Não fazer merge nem implantar antes de revisão e testes.

## Limites
Este documento é preparação técnica, não implementação. Assinaturas, anotação gráfica, compartilhamento externo e sincronização offline ficam para entregas posteriores. Não há dependência nova nesta etapa.
