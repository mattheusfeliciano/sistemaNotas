# Andamento do projeto Ponto

**Última atualização:** 15/12/2026
**Branch:** `main`  
**Último commit:** `3889f69` — `feat: cria portal privado de consulta do aluno`
**Migrations aplicadas no Supabase segundo confirmação do usuário:** até `202612140010_teacher_own_classes_and_catalog_visibility.sql`

Este arquivo é o ponto de retomada. Atualize-o ao terminar cada etapa significativa, incluindo código alterado, validação, migrations ainda não aplicadas e próxima ação concreta.

## Visão geral

Ponto é um painel web para gestão de turmas, alunos, módulos, notas, frequência e calendário. A interface usa React/TypeScript/Vite e o backend gerenciado usa Supabase Auth e Postgres com RLS. O frontend é publicado como site estático no Cloudflare Pages. Consulte `README.md` para setup, arquitetura e limites atuais dos planos gratuitos.

## O que já está implementado

- Cadastro e edição de turmas, alunos, cursos, professores e módulos.
- Modelos de notas, médias, classificação, exportação CSV e backup/restauração JSON.
- Word, Excel e PowerPoint como módulos de prova + trabalho; a média de Office é a média desses três módulos e conta uma vez na média final.
- Calendário de aulas, registro de frequência e edição da data de aula futura.
- Interface PT-BR/EN-US com formatos regionais; seleção de idioma fica em Configurações.
- Login e cadastro com botão acessível para mostrar/ocultar senha.
- Tela de configurações com preferências e alteração de senha.
- Autenticação de equipe com papéis de gestão/professor. O usuário confirmou aplicação das migrations 007 a 010 no Supabase.
- Migrations SQL versionadas em `supabase/migrations/`; o usuário executa as pendentes manualmente no Supabase.
- Migration local `202612140007_single_school_staff_roles.sql` preparada para uma única escola: perfil `gestao` enxerga todas as turmas; `professor` enxerga turmas próprias ou ligadas à sua conta pelo catálogo de professores.
- Contas anteriores são mantidas como professores ativos; contas novas ficam pendentes até aprovação e não conseguem acessar dados da escola.
- RPCs protegidos para gestão alterar papéis/situação; a última conta de gestão ativa não pode ser rebaixada ou bloqueada.
- Migration 008 preparada para RPCs de listagem de equipe e vínculo seguro de professor a conta.
- Tela “Gestão da escola” integrada às configurações, com aprovação/bloqueio, alteração de papel e vínculo ao catálogo de professores.
- Cadastro e remoção de professores restritos à gestão na interface e por política RLS (migration 009 aplicada).
- Professor vê somente o próprio cadastro e é associado automaticamente à turma que cria; RLS valida a associação (migration 010 aplicada).
- Cadastro permanente do aluno separado das matrículas por turma, com seleção de cadastro existente ao matricular novamente.
- Encerramento de matrícula preserva notas e frequência; número de chamada pertence à matrícula.
- Documentos/certificados PDF em bucket privado e materiais do módulo por links do Google Drive (migration 012 preparada).
- Portal de aluno em consulta por código e PIN revogáveis, com Edge Function, escopo individual de dados e proteção contra tentativas (migration 013 preparada).

## Etapa em andamento / último ponto

O usuário confirmou que as migrations 008 a 010 foram aplicadas e que o aviso de vínculo de professor foi resolvido. O commit `1c47684` registra gestão escolar, controle de acesso e o botão para mostrar/ocultar senha. O commit `ac8f3d2` implementa perfis permanentes e matrículas separadas (migration 011). O commit `eecc1eb` registra documentos privados e materiais por módulo (migration 012).

Portal implementado para consultar notas e links de materiais, sem conta ou senha tradicional. A validação ocorre na Edge Function; credenciais aleatórias e revogáveis ficam guardadas apenas como hashes no banco. Não há consultas `anon` diretas às tabelas de notas/alunos. PDFs pessoais e certificados continuam visíveis somente à equipe.

## Próxima etapa sugerida

Continuar nesta ordem:

1. Aplicar a migration 011 no Supabase e conferir a conversão e o fluxo de rematrícula.
2. Aplicar migrations 012 e 013, uma de cada vez, depois de confirmar a 011; publicar a Edge Function e configurar o segredo conforme o README.
3. Simular ponta a ponta: emissão pela Gestão, consulta válida, PIN incorreto/bloqueio, escopo dos dados e materiais, revogação.
4. Depois de validar o portal, seguir com histórico de alterações de notas/frequência ou relatórios.

Para arquivos: metadados de documentos/materiais em tabelas próprias; documentos pessoais em bucket privado; downloads por URL assinada de curta duração depois de validar permissão. Links do Drive são aceitáveis para material de aula, mas links “qualquer pessoa com o link” podem ser repassados e não devem guardar certificados ou documentos pessoais.

## Migrations e estado do Supabase

- Migrations 007 a 010 foram confirmadas como aplicadas pelo usuário.
- Migration 011 `202612140011_student_profiles_and_enrollments.sql` está pendente de aplicação manual.
- Migration 012 `202612140012_student_documents_and_module_materials.sql` está preparada e pendente de aplicação manual; aplique depois da 011.
- Migration 013 `202612140013_student_portal_access.sql` está preparada e pendente de aplicação manual depois da 012.
- A Edge Function `supabase/functions/student-portal/index.ts` exige deploy manual via Supabase CLI e o segredo `PORTAL_RATE_LIMIT_SECRET`; ainda não foi implantada no projeto remoto.
- O portal retorna apenas notas e materiais das matrículas vinculadas ao perfil validado. PDFs privados continuam restritos à equipe.

## Etapa atual

Cadastro permanente/matrícula, documentos/materiais e portal do aluno foram commitados (`ac8f3d2`, `eecc1eb`, `4090304`, `3889f69`). O usuário pediu que cada etapa concluída durante “continue” seja registrada em commit antes de avançar. Próximo passo depende de aplicar as migrations 011–013 e publicar/testar a Edge Function no projeto Supabase.

## Validação registrada

- `npm run build`: passou com os papéis e o bloqueio de contas pendentes; será repetido após concluir a tela de gestão.
- `npm run build`: passou com a tela de gestão, serviços e RPCs da migration 008; o bundle principal ultrapassa 500 kB.
- `git diff --check`: sem erros.
- Nesta etapa: professor não vê controles para adicionar/remover professores; handlers do app também bloqueiam essas ações e a migration 009 limita escrita via RLS à gestão. `npm run build` e `git diff --check` passaram; bundle principal segue acima de 500 kB.
- Nesta etapa: professor vê apenas seu próprio cadastro, não escolhe outros professores e tem o vínculo aplicado automaticamente ao criar turma. Migration 010 também protege leitura e gravação por RLS. `npm run build` e `git diff --check` passaram; bundle principal segue acima de 500 kB.
- Correção do aviso de vínculo: ao abrir criação/edição de turma, busca o registro novamente via Supabase RLS; `npm run build` e `git diff --check` passaram. Bundle principal acima de 500 kB.
- Olho de senha aplicado no login/cadastro; `npm run build` e `git diff --check` passaram. Bundle principal acima de 500 kB.
- Perfis permanentes, matrícula reutilizável e encerramento sem apagar notas/frequência implementados. `npm run build` e `git diff --check` passaram; migration 011 ainda não foi aplicada ou validada no Supabase remoto.
- Documentos e certificados: bucket privado (10 MB/PDF), permissões de gestão/professor e links de materiais por módulo via Drive. Migration 012 não foi aplicada remotamente.
- Build de produção da etapa 012 passou (`tsc -b && vite build`); o bundle principal (573,64 kB) gera o aviso conhecido do Vite sobre divisão de chunks acima de 500 kB.
- Portal: build do frontend e `git diff --check` passaram; falta simular com Supabase e implantar a migration/função. A função Deno não é coberta pelo build Vite, e Supabase CLI/Deno não estão disponíveis neste ambiente.
- Commit `3889f69`: portal por código/PIN, emissão/revogação, consulta individual, migrations e documentação. Build passou; o bundle principal ficou em 585,60 kB (aviso do Vite acima de 500 kB). Nenhuma migration foi aplicada no Supabase nesta etapa.
- Os arquivos `AGENTS.md` e `PROJECT_STATUS.md` foram criados para estabelecer regras de trabalho e preservar o ponto de retomada.

## Alertas de contexto

- A autorização antiga é baseada no dono da turma e revoga acesso `anon`. A migration 007 introduz gestão/professor para uma única escola; secretaria não está no escopo atual.
- Dados permanentes ficam em `student_profiles`; `students` continua representando matrícula por turma para preservar compatibilidade com notas e frequência legadas.
- Alunos podem ser menores de idade. Minimização, acesso restrito, retenção e informação de privacidade devem fazer parte do desenho.
- Plano gratuito do Supabase tem cota pequena de armazenamento e não oferece backup automático do banco; confirme os valores atuais antes de decisões de produção.
