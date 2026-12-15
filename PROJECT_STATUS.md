# Andamento do projeto Ponto

**Última atualização:** 14/12/2026  
**Branch:** `main`  
**Último commit:** `7a64980` — `feat: organiza configuracoes e amplia recursos da turma`  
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

## Etapa em andamento / último ponto

O usuário confirmou que as migrations 008 a 010 foram aplicadas e que o aviso de vínculo de professor foi resolvido. O login/cadastro agora permite mostrar e ocultar a senha. Próxima etapa: planejar e implementar cadastro permanente de aluno separado das matrículas em turmas.

Continuam **não implementados**:

- cadastro institucional mais completo e documentos/certificados em PDF;
- links ou arquivos de materiais por módulo;
- portal de consulta de notas e downloads para alunos, sem conta tradicional.

Conclusão de arquitetura já recomendada: o portal do aluno pode dispensar conta e senha tradicionais, mas não pode ser anônimo. Usar credencial individual aleatória e revogável (código + segundo fator/PIN), proteção contra tentativas, validação no servidor e resposta contendo apenas os dados daquele aluno. Não expor consultas `anon` às tabelas de notas/alunos nem usar ID sequencial, chamada, data de nascimento ou CPF como segredo.

## Próxima etapa sugerida

Continuar nesta ordem:

1. Separar cadastro permanente do aluno da matrícula/vínculo com turma, preservando notas e frequência históricas.
2. Definir campos mínimos do cadastro e quem pode ver/editar cada campo.
3. Criar documentos/certificados em armazenamento privado e materiais por módulo.
4. Implementar portal somente leitura de aluno com código individual aleatório e PIN, validação no servidor, rate limit e revogação.
5. Só então ampliar com relatórios e auditoria, sem aplicar SQL remotamente.

Para arquivos: metadados de documentos/materiais em tabelas próprias; documentos pessoais em bucket privado; downloads por URL assinada de curta duração depois de validar permissão. Links do Drive são aceitáveis para material de aula, mas links “qualquer pessoa com o link” podem ser repassados e não devem guardar certificados ou documentos pessoais.

## Migrations e estado do Supabase

- Migration mais recente antes desta etapa: `202612140006_office_component_modules.sql`.
- Migration 007 foi confirmada como aplicada pelo usuário.
- Migrations 007 a 010 foram confirmadas como aplicadas pelo usuário.
- Não há migration pendente para a funcionalidade atual.
- Não há migration de matrículas independentes, documentos, materiais ou acesso do aluno criada ainda.

## Alterações locais na última retomada

Além do último commit, há mudanças locais de data localizada (`DD/MM/AAAA` em PT-BR), remoção do seletor de idioma do topo, documentação de arquitetura/limites no `README.md`, papéis/RLS para escola única, ajustes de persistência para preservar o dono original das turmas, área de gestão de equipe e arquivos de operação. Preservar essas alterações e não incluí-las em commits sem solicitação explícita.

## Validação registrada

- `npm run build`: passou com os papéis e o bloqueio de contas pendentes; será repetido após concluir a tela de gestão.
- `npm run build`: passou com a tela de gestão, serviços e RPCs da migration 008; o bundle principal ultrapassa 500 kB.
- `git diff --check`: sem erros.
- Nesta etapa: professor não vê controles para adicionar/remover professores; handlers do app também bloqueiam essas ações e a migration 009 limita escrita via RLS à gestão. `npm run build` e `git diff --check` passaram; bundle principal segue acima de 500 kB.
- Nesta etapa: professor vê apenas seu próprio cadastro, não escolhe outros professores e tem o vínculo aplicado automaticamente ao criar turma. Migration 010 também protege leitura e gravação por RLS. `npm run build` e `git diff --check` passaram; bundle principal segue acima de 500 kB.
- Correção do aviso de vínculo: ao abrir criação/edição de turma, busca o registro novamente via Supabase RLS; `npm run build` e `git diff --check` passaram. Bundle principal acima de 500 kB.
- Olho de senha aplicado no login/cadastro; `npm run build` e `git diff --check` passaram. Bundle principal acima de 500 kB.
- Os arquivos `AGENTS.md` e `PROJECT_STATUS.md` foram criados para estabelecer regras de trabalho e preservar o ponto de retomada.

## Alertas de contexto

- A autorização antiga é baseada no dono da turma e revoga acesso `anon`. A migration 007 introduz gestão/professor para uma única escola; secretaria não está no escopo atual.
- `students` atualmente tem poucos campos e está vinculada diretamente à turma; documentos e histórico institucional pedem modelagem adicional.
- Alunos podem ser menores de idade. Minimização, acesso restrito, retenção e informação de privacidade devem fazer parte do desenho.
- Plano gratuito do Supabase tem cota pequena de armazenamento e não oferece backup automático do banco; confirme os valores atuais antes de decisões de produção.
