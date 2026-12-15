# Andamento do projeto Ponto

**Última atualização:** 15/12/2026
**Branch:** `main`  
**Último commit:** `0f07962` — `docs: registra commit de melhorias do Ponto`
**Migrations aplicadas no Supabase segundo confirmação do usuário:** até `202612140013_student_portal_access.sql` (migrations 011–013 recém-confirmadas)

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
- Documentos/certificados PDF em bucket privado e materiais do módulo por links do Google Drive (migration 012 aplicada segundo confirmação do usuário).
- Portal de aluno em consulta por código e PIN revogáveis, com Edge Function, escopo individual de dados e proteção contra tentativas (migration 013 aplicada segundo confirmação do usuário).
- Seção geral “Alunos” para equipe: pesquisa por nome, notas por módulo e presença/faltas percentuais por matrícula, restrita às turmas que a conta pode acessar.

## Etapa em andamento / último ponto

O usuário confirmou que as migrations 008 a 010 foram aplicadas e que o aviso de vínculo de professor foi resolvido. O commit `1c47684` registra gestão escolar, controle de acesso e o botão para mostrar/ocultar senha. O commit `ac8f3d2` implementa perfis permanentes e matrículas separadas (migration 011). O commit `eecc1eb` registra documentos privados e materiais por módulo (migration 012).

Portal implementado para consultar notas e links de materiais, sem conta ou senha tradicional. A validação ocorre na Edge Function; credenciais aleatórias e revogáveis ficam guardadas apenas como hashes no banco. Não há consultas `anon` diretas às tabelas de notas/alunos. PDFs pessoais e certificados continuam visíveis somente à equipe.

## Próxima etapa sugerida

Continuar nesta ordem:

1. Conferir no app a conversão dos cadastros e o fluxo de rematrícula após a migration 011.
2. Simular ponta a ponta o portal: emissão pela Gestão, consulta válida, PIN incorreto/bloqueio, escopo dos dados e materiais, revogação.
3. Depois de validar o portal, seguir com histórico de alterações de notas/frequência ou relatórios.

Para arquivos: metadados de documentos/materiais em tabelas próprias; documentos pessoais em bucket privado; downloads por URL assinada de curta duração depois de validar permissão. Links do Drive são aceitáveis para material de aula, mas links “qualquer pessoa com o link” podem ser repassados e não devem guardar certificados ou documentos pessoais.

## Migrations e estado do Supabase

- Migrations 007 a 010 foram confirmadas como aplicadas pelo usuário.
- Migrations 011 `202612140011_student_profiles_and_enrollments.sql`, 012 `202612140012_student_documents_and_module_materials.sql` e 013 `202612140013_student_portal_access.sql` foram confirmadas como aplicadas pelo usuário, em ordem.
- Não há migration pendente registrada neste momento.
- O usuário confirmou configuração de `PORTAL_RATE_LIMIT_SECRET` e publicação da Edge Function `student-portal` no projeto remoto.
- O portal retorna apenas notas e materiais das matrículas vinculadas ao perfil validado. PDFs privados continuam restritos à equipe.

## Etapa atual

Em 15/12/2026: o portal do aluno foi reorganizado para separar materiais do professor e notas por turma/módulo, com contagem de materiais, médias e estados vazios responsivos. Os materiais já eram retornados para todas as matrículas do perfil; nenhuma mudança de banco foi necessária para isso. Professores agora podem, ao alterar a data de uma aula futura, escolher uma ou mais aulas coincidentes em outras turmas associadas ao mesmo professor. O reagendamento em grupo é atômico por uma RPC com RLS e validação no banco para mesmo professor, mesma data original, frequência ausente, acesso às turmas e conflitos de calendário. Migration pendente para aplicação manual: `202612140014_atomic_teacher_lesson_reschedule.sql`, após 013. O profile modal pelo diretório geral de alunos também segue neste conjunto de alterações locais.

Validação atual: `npm run build` e `git diff --check` passaram. Build em 604,45 kB no bundle principal, com aviso conhecido do Vite para chunks acima de 500 kB. A migration 014 não foi aplicada remotamente; a operação do RPC depende de sua aplicação no Supabase.

Cadastro permanente/matrícula, documentos/materiais e portal do aluno foram commitados (`ac8f3d2`, `eecc1eb`, `4090304`, `3889f69`). O usuário confirmou migrations 011–013, configuração do segredo e deploy da função. A chamada remota com código/PIN fictícios retornou `401` com a mensagem genérica esperada para credencial inválida, sem dados pessoais; isso confirma execução do endpoint e acesso ao RPC. Próxima etapa: emitir credencial de teste pela gestão e validar consulta, escopo, materiais e revogação pela interface, sem compartilhar código/PIN.

No commit `4ec701c` foram incluídos a seção geral de alunos (busca por nome/turma/curso, notas por módulo e percentuais de frequência por matrícula), spinner compartilhado, instalação/atualização PWA e navegação inferior mobile. Não exigem migration; a seção usa somente dados de turmas já filtradas por RLS.

Também foi criado um spinner compartilhado com animação de livrinho e brilhos para estados de carregamento de tela, botões, formulários, salvamento de notas, consulta de equipe e diálogos. A animação respeita `prefers-reduced-motion`.

Nesta etapa, o frontend foi preparado como PWA instalável no iPhone: manifest, ícone, metadados de app web, service worker com cache restrito a arquivos estáticos locais e verificação de versão ao abrir/retornar ao app. Uma atualização fica aguardando confirmação do usuário antes de ativar e recarregar. Foi adicionado aviso de instalação no iPhone e ajustes mobile com `viewport-fit=cover`, unidades dinâmicas de altura e áreas seguras do iOS. Nenhuma resposta do Supabase é cacheada; o sistema ainda exige conexão para consultar e salvar informações. Não há migration nem mudança no banco. O usuário precisará publicar esta versão no Cloudflare Pages para instalar no iPhone pelo domínio HTTPS.

Na etapa seguinte, foi adicionada navegação inferior fixa no mobile com Turmas, Alunos, Frequência, Materiais e Configurações; a sidebar e as abas de desktop foram mantidas. Em celular, as abas internas da turma ficam na barra inferior para reduzir duplicidade. Frequência/Materiais abrem a turma já selecionada ou a primeira turma visível para a conta; nenhuma nova permissão foi concedida e a consulta continua limitada pelo escopo de `data.classes` carregado sob RLS. Não há migration. A validação de build está registrada abaixo.

Na tela geral de Alunos, tocar no nome ou avatar abre o perfil da matrícula correspondente ao resultado selecionado, usando o modal de perfil existente e mantendo o escopo RLS da turma. Não exige migration; alteração local ainda não commitada.

## Validação registrada

- `npm run build`: passou com os papéis e o bloqueio de contas pendentes; será repetido após concluir a tela de gestão.
- `npm run build`: passou com a tela de gestão, serviços e RPCs da migration 008; o bundle principal ultrapassa 500 kB.
- `git diff --check`: sem erros.
- Nesta etapa: professor não vê controles para adicionar/remover professores; handlers do app também bloqueiam essas ações e a migration 009 limita escrita via RLS à gestão. `npm run build` e `git diff --check` passaram; bundle principal segue acima de 500 kB.
- Nesta etapa: professor vê apenas seu próprio cadastro, não escolhe outros professores e tem o vínculo aplicado automaticamente ao criar turma. Migration 010 também protege leitura e gravação por RLS. `npm run build` e `git diff --check` passaram; bundle principal segue acima de 500 kB.
- Correção do aviso de vínculo: ao abrir criação/edição de turma, busca o registro novamente via Supabase RLS; `npm run build` e `git diff --check` passaram. Bundle principal acima de 500 kB.
- Olho de senha aplicado no login/cadastro; `npm run build` e `git diff --check` passaram. Bundle principal acima de 500 kB.
- Perfis permanentes, matrícula reutilizável e encerramento sem apagar notas/frequência implementados. `npm run build` e `git diff --check` passaram. Aplicação da migration 011 confirmada pelo usuário em 15/12/2026; conversão ainda precisa de conferência funcional.
- Documentos e certificados: bucket privado (10 MB/PDF), permissões de gestão/professor e links de materiais por módulo via Drive. Migration 012 confirmada como aplicada pelo usuário em 15/12/2026.
- Migration 013 confirmada como aplicada pelo usuário em 15/12/2026. Naquele momento ainda faltavam segredo e deploy; ambos foram confirmados depois, e a função recebeu um probe remoto inválido com resposta esperada.
- Atualização em 15/12/2026: usuário confirmou que configurou `PORTAL_RATE_LIMIT_SECRET` e publicou `student-portal`. Probe remoto autenticado pela chave publicável com credencial de teste inválida retornou HTTP 401 e mensagem genérica esperada. `npm run build` e `git diff --check` passaram; bundle principal em 597,86 kB com aviso conhecido do Vite acima de 500 kB. Falta validar uma credencial válida, escopo dos dados e revogação pela UI; não reutilizar credenciais reais ativas sem considerar que gerar outra substitui a anterior.
- Build de produção da etapa 012 passou (`tsc -b && vite build`); o bundle principal (573,64 kB) gera o aviso conhecido do Vite sobre divisão de chunks acima de 500 kB.
- Portal: build do frontend e `git diff --check` passaram; migrations 011–013, segredo e publicação da Edge Function foram confirmados. O probe inválido retornou 401 como esperado; falta validar consulta com credencial válida, permissões da Gestão e revogação pela interface. A função Deno não é coberta pelo build Vite.
- Commit `3889f69`: portal por código/PIN, emissão/revogação, consulta individual, migrations e documentação. Build passou; o bundle principal ficou em 585,60 kB (aviso do Vite acima de 500 kB). Nenhuma migration foi aplicada no Supabase nesta etapa.
- Seção geral de alunos: `npm run build` e `git diff --check` passaram. Bundle principal em 591,73 kB; Vite segue mostrando o aviso de chunk acima de 500 kB. Não há migration nova.
- Spinner visual: `npm run build` e `git diff --check` passaram. Bundle principal em 592,71 kB; permanece o aviso do Vite acima de 500 kB. Não houve nova dependência nem migration.
- PWA/mobile iPhone: `npm run build` e `git diff --check` passaram. Artefatos PWA estão presentes em `dist`; o bundle principal ficou em 595,71 kB e mantém o aviso existente do Vite acima de 500 kB. Fluxo de instalação foi conferido contra as instruções atuais da Apple, mas não foi possível executar no iPhone neste ambiente. Sem migration. Publicação HTTPS necessária para registrar o service worker e instalar.
- Navegação mobile: `npm run build` e `git diff --check` passaram; bundle principal 597,86 kB com aviso Vite acima de 500 kB. Menu inferior de cinco itens em telas até 740 px, safe area, avisos/toasts elevados para não ficarem atrás da barra, opções contextuais para frequência/materiais; desktop mantém a sidebar. Dados seguem sob escopo RLS já aplicado, sem migration.
- Perfil pelo diretório geral de alunos: `npm run build` e `git diff --check` passaram; bundle principal 598,15 kB e segue com o aviso Vite acima de 500 kB. O clique seleciona a matrícula/turma correspondente, abre o perfil já existente e mantém permissões de Gestão/Professor. Sem migration.
- Os arquivos `AGENTS.md` e `PROJECT_STATUS.md` foram criados para estabelecer regras de trabalho e preservar o ponto de retomada.

## Alertas de contexto

- A autorização antiga é baseada no dono da turma e revoga acesso `anon`. A migration 007 introduz gestão/professor para uma única escola; secretaria não está no escopo atual.
- Dados permanentes ficam em `student_profiles`; `students` continua representando matrícula por turma para preservar compatibilidade com notas e frequência legadas.
- Alunos podem ser menores de idade. Minimização, acesso restrito, retenção e informação de privacidade devem fazer parte do desenho.
- Plano gratuito do Supabase tem cota pequena de armazenamento e não oferece backup automático do banco; confirme os valores atuais antes de decisões de produção.
