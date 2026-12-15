# Ponto — Painel de notas

Aplicação web para professores organizarem turmas, alunos, avaliações e frequência. A interface é feita com React, TypeScript e Vite; autenticação e dados ficam no Supabase.

> **Privacidade:** o sistema pode armazenar nomes, notas, chamadas e frequência de alunos. O código deste repositório é separado dos dados do Supabase, mas backups exportados pelo app contêm dados pessoais e devem ser tratados como documentos privados.

## Funcionalidades

- Cadastro e gestão de turmas, alunos, cursos e professores.
- Agendamento de uma ou duas aulas por semana, com dias e horários.
- Calendário de 48 aulas por dia semanal, feriados nacionais e reagendamento de aulas futuras.
- Lançamento de presença e consulta de faltas por aluno.
- Modelos de avaliação para prova e trabalhos, projeto, teórica e prática, nota única e Office.
- Curso Informática Profissional com seis matérias; Word, Excel e PowerPoint formam a média de Office, que conta uma vez na média final.
- Médias, classificação de desempenho, exportação CSV e backup/restauração em JSON.
- Autenticação de professores e isolamento dos dados com Row Level Security (RLS).
- Portal individual de consulta de notas e links dos materiais, com código e PIN emitidos/revogados pela Gestão.
- Seção geral de alunos com busca por nome, notas por módulo e percentuais de presença/faltas por matrícula.

## Tecnologias

- React 19, TypeScript 6 e Vite.
- Tailwind CSS e Lucide React.
- Supabase Auth e Postgres com RLS.
- Vitest para testes unitários.

## Padrões do projeto e possibilidade de expansão

O Ponto é uma aplicação web de página única (SPA): React 19 e TypeScript organizam a interface e o comportamento no navegador; Vite cuida do desenvolvimento e do build; Supabase fornece autenticação e Postgres; Cloudflare Pages publica os arquivos estáticos. A interface adapta idioma e formatos regionais entre Português do Brasil e English (United States).

O código separa responsabilidades por funcionalidade em `src/features/`, mantém elementos compartilhados em `src/components/`, tipos em `src/types/`, cálculos e regras reutilizáveis em `src/utils/`, e integrações externas em `src/services/`. Alterações no banco são versionadas em migrations SQL. O acesso aos dados deve continuar protegido por políticas RLS no próprio Postgres; validações de interface melhoram o uso, mas não substituem regras no banco ou no servidor.

Essa estrutura permite adicionar recursos sem concentrar toda a lógica na tela principal: relatórios e boletins podem virar uma feature própria; importação pode ter serviço e validação dedicados; novos idiomas podem ser adicionados ao contexto de localização; e funções privilegiadas ou tarefas agendadas podem ser movidas para Supabase Edge Functions ou Cloudflare Workers. Para crescer além do uso individual, os próximos passos de arquitetura seriam modelar escolas/equipes e papéis de usuário no banco, aplicar autorização por organização com RLS e adicionar trilha de auditoria, testes de integração e monitoramento.

## Limites atuais dos planos gratuitos

Os limites comerciais podem mudar. Os valores abaixo foram conferidos em dezembro de 2026 na documentação oficial:

- **Supabase Free:** até dois projetos gratuitos por organização/conta elegível; 500 MB de banco por projeto; 5 GB de egress e 5 GB de egress em cache; 1 GB de arquivos; até 50 mil usuários ativos mensais. Projetos com pouca atividade podem ser pausados após uma semana. O plano não inclui backups automáticos do banco. Isso torna necessário manter backups próprios e aceitar que o primeiro acesso após uma pausa pode exigir a retomada do projeto. [Limites e cobrança do Supabase](https://supabase.com/docs/guides/platform/billing-on-supabase) · [Planos do Supabase](https://supabase.com/pricing).
- **Cloudflare Pages Free:** até 500 builds por mês, um build simultâneo, 20 mil arquivos por site e 25 MiB por arquivo. Deploys antigos são retidos por 30 dias, exceto os 100 mais recentes e o deploy de produção atual. [Limites do Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/).
- **Arquitetura atual:** Pages serve o frontend estático e o navegador acessa o Supabase diretamente com a chave publicável. Não há backend próprio neste repositório para tarefas privilegiadas, integrações que dependam de segredo, filas ou processamento demorado. Quando esses casos aparecerem, implemente-os em Edge Functions/Workers e mantenha as credenciais fora do bundle do navegador. Se Pages Functions forem adicionadas, elas passam a seguir os limites de Workers.
- **Portal do aluno:** consultas usam a Edge Function `student-portal` e consomem a cota de execução do plano Supabase. A função é necessária para manter credenciais, rate limit e dados de notas fora de consultas anônimas diretas.
- **Operação e proteção de dados:** no plano gratuito do Supabase não há backup automático do banco. A exportação JSON do app é manual e contém dados pessoais; não é um substituto automático para backup restaurável e testado. O app também depende de disponibilidade e quotas compartilhadas dos provedores gratuitos.

Essas cotas são adequadas para desenvolvimento, pilotos e uso pequeno, desde que o projeto seja acompanhado. Antes de depender dele para operação contínua com dados importantes, configure cópias de segurança verificáveis, monitore consumo e disponibilidade e avalie um plano com backups e sem pausa por inatividade.

## Rodar localmente

Requisitos: Node.js 22 ou superior e npm.

```bash
npm ci
cp .env.example .env.local
```

Preencha `.env.local` com a URL do seu projeto Supabase e sua chave **publicável**:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sua-chave-publicavel
```

Inicie a aplicação:

```bash
npm run dev
```

O terminal informa o endereço local, geralmente `http://localhost:5173`.

### Configurar o Supabase

1. Crie um projeto Supabase.
2. Em um banco novo, aplique estas migrations na ordem. A inicial só deve ser executada se as tabelas do Ponto ainda não existirem:
   - [`202612100001_initial_schema.sql`](supabase/migrations/202612100001_initial_schema.sql)
   - [`202612140001_attendance_and_class_catalogs.sql`](supabase/migrations/202612140001_attendance_and_class_catalogs.sql)
   - [`202612140003_class_schedule.sql`](supabase/migrations/202612140003_class_schedule.sql)
   - [`202612140004_course_lesson_calendar.sql`](supabase/migrations/202612140004_course_lesson_calendar.sql)
   - [`202612140005_it_professional_grading.sql`](supabase/migrations/202612140005_it_professional_grading.sql)
   - [`202612140006_office_component_modules.sql`](supabase/migrations/202612140006_office_component_modules.sql)
   - [`202612140007_single_school_staff_roles.sql`](supabase/migrations/202612140007_single_school_staff_roles.sql)
   - [`202612140008_school_staff_management.sql`](supabase/migrations/202612140008_school_staff_management.sql)
   - [`202612140009_management_only_teacher_catalog.sql`](supabase/migrations/202612140009_management_only_teacher_catalog.sql)
   - [`202612140010_teacher_own_classes_and_catalog_visibility.sql`](supabase/migrations/202612140010_teacher_own_classes_and_catalog_visibility.sql)
   - [`202612140011_student_profiles_and_enrollments.sql`](supabase/migrations/202612140011_student_profiles_and_enrollments.sql)
   - [`202612140012_student_documents_and_module_materials.sql`](supabase/migrations/202612140012_student_documents_and_module_materials.sql)
   - [`202612140013_student_portal_access.sql`](supabase/migrations/202612140013_student_portal_access.sql)
   - [`202612140014_atomic_teacher_lesson_reschedule.sql`](supabase/migrations/202612140014_atomic_teacher_lesson_reschedule.sql)
   - [`202612150001_recalculate_rescheduled_lessons.sql`](supabase/migrations/202612150001_recalculate_rescheduled_lessons.sql)
   - [`202612150002_cascade_rescheduled_lessons.sql`](supabase/migrations/202612150002_cascade_rescheduled_lessons.sql)
   - [`202612150003_fix_rescheduled_lesson_record.sql`](supabase/migrations/202612150003_fix_rescheduled_lesson_record.sql)
3. Em um banco existente, não execute a migration inicial de novo. Confira o schema atual e aplique apenas as migrations ainda pendentes. Uma migration já executada não deve ser reaplicada.
4. Ative o provedor **Email** em **Authentication → Sign In / Providers**.
5. Configure **Authentication → URL Configuration** com o endereço local e os domínios publicados/preview usados no projeto.

As migrations criam tabelas e políticas RLS. A migration 007 permite que gestão veja as turmas da escola única e que professores acessem as próprias turmas ou as que estejam vinculadas à conta deles. O README não substitui a conferência do histórico/schema de um banco existente.

> A versão do frontend com aprovação de contas consulta `profiles.staff_status`. Aplique a migration 007 antes de publicar essa versão; sem a coluna, o sistema bloqueia o acesso de forma segura até a migration ser executada.

#### Primeira conta de gestão e vínculo de professores

A migration `202612140007_single_school_staff_roles.sql` mantém uma estrutura de escola única. As contas existentes são preservadas como professores ativos; novas contas começam como professores pendentes e não acessam os dados até a aprovação da gestão. Crie e confirme a conta que administrará a escola, depois promova-a e ative-a no SQL Editor, trocando pelo e-mail real:

```sql
update public.profiles as profile
set staff_role = 'gestao', staff_status = 'ativo'
from auth.users as auth_user
where auth_user.id = profile.id
  and lower(auth_user.email) = lower('EMAIL_DA_GESTAO');
```

A migration `202612140008_school_staff_management.sql` adiciona os RPCs protegidos usados pela tela **Gestão da escola** para listar contas e vincular professores. A migration `202612140009_management_only_teacher_catalog.sql` restringe a escrita no catálogo de professores à gestão. A migration `202612140010_teacher_own_classes_and_catalog_visibility.sql` limita professores a consultar o próprio cadastro e garante que novas turmas fiquem vinculadas à conta do professor que a criou; a gestão continua podendo selecionar qualquer professor. Se a 008 já foi aplicada, execute as migrations 009 e 010, nessa ordem.

A migration `202612140011_student_profiles_and_enrollments.sql` separa o registro permanente do aluno da matrícula por turma e preserva cada cadastro atual durante a conversão. Cadastros legados são migrados um para um, sem unir alunos apenas por nomes iguais. A Gestão e os professores com acesso a uma matrícula podem consultar o perfil; o número de chamada permanece na matrícula. Encerrar uma matrícula preserva notas e frequência; para mover ou rematricular, selecione o cadastro existente ao adicionar o aluno. Em bancos que já aplicaram até a 010, aplique somente a 011 antes da 012.

A migration `202612140012_student_documents_and_module_materials.sql` cria um bucket privado para PDFs de até 10 MB e metadados de certificados/documentos. Somente a Gestão pode enviar e excluir; Gestão e professores com acesso a uma turma vinculada ao aluno podem consultar e baixar por URL assinada temporária. A mesma migration adiciona links HTTPS de `drive.google.com` e `docs.google.com` aos módulos; professores só podem alterá-los em turmas acessíveis. O compartilhamento final dos materiais continua sujeito às permissões configuradas no próprio Google Drive. Para bancos que já receberam a 011, aplique apenas a 012.

A migration `202612140013_student_portal_access.sql` adiciona credenciais individuais, hashes de PIN/código e contadores de tentativas. A tela pública não consulta tabelas diretamente: a Edge Function `student-portal` verifica a credencial e devolve somente notas, turmas e links dos materiais do perfil validado. A Gestão pode gerar/trocar e revogar o acesso pelo perfil do aluno; o código e o PIN são exibidos uma vez. Aplicar depois da 012.

A migration `202612140014_atomic_teacher_lesson_reschedule.sql` cria o reagendamento atômico de aulas futuras do mesmo professor. A migration `202612150001_recalculate_rescheduled_lessons.sql` atualiza essa RPC para permitir uma data já ocupada: a aula sem frequência dessa turma é deslocada para a próxima data livre do dia recorrente e a numeração do calendário é recalculada. Aulas com frequência registrada permanecem protegidas. Aplicar 014 e depois 015, após a 013.

A migration `202612150002_cascade_rescheduled_lessons.sql` cria a RPC `reschedule_teacher_lessons_cascade`. Ao adiar uma aula, ela reposiciona essa aula e todas as seguintes nos próximos dias configurados para a turma, pula feriados nacionais e recalcula a numeração e as ocorrências. O reagendamento é bloqueado se houver frequência registrada em qualquer aula a partir da selecionada. Aplicar depois da 015.

A migration `202612150003_fix_rescheduled_lesson_record.sql` reinstala a RPC de cascata incluindo todos os campos usados no registro das aulas afetadas. Aplique depois da 016 para corrigir a referência ausente detectada em bancos que receberam a primeira versão da migration 016.

#### Publicar o portal do aluno

Depois de aplicar as migrations 011, 012 e 013 em ordem, configure um segredo aleatório de pelo menos 32 caracteres para proteger os identificadores usados no rate limit e publique a função:

```bash
supabase secrets set PORTAL_RATE_LIMIT_SECRET="$(openssl rand -hex 32)"
supabase functions deploy student-portal
```

O Supabase injeta `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente da função. A chave `service_role` permanece no ambiente seguro do Supabase; nunca a coloque em variáveis `VITE_*`. A função desativa a validação JWT do gateway para permitir consultas dos alunos, mas valida a sessão e o papel de gestão dentro da própria função antes de emitir ou revogar credenciais. Os RPCs privilegiados só aceitam chamadas do papel `service_role`.

O MVP do portal mostra notas e links de materiais associados às turmas do aluno. Os PDFs de documentos/certificados continuam privados para a equipe; não são expostos pelo portal nesta etapa. Links do Drive seguem as permissões de compartilhamento definidas no Google Drive.

## Deploy

O frontend pode ser publicado no Cloudflare Pages:

| Configuração | Valor |
| --- | --- |
| Comando de build | `npm run build` |
| Diretório de saída | `dist` |
| Node.js | `22` |

Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` no ambiente de Production e Preview do Pages. Essas variáveis são incorporadas ao frontend no build; faça um novo deploy quando alterá-las.

### Instalar no iPhone e receber atualizações

O Ponto é publicado como PWA. No iPhone, abra o endereço publicado no Safari, toque em **Compartilhar → Adicionar à Tela de Início**, habilite **Abrir como App da Web** e toque em **Adicionar**. O ícone do Ponto ficará na tela inicial. A interface mostra essa orientação quando acessada no Safari ainda não instalado.

Depois de um deploy novo, o Ponto verifica a versão ao abrir ou voltar ao primeiro plano. Quando encontra uma atualização, exibe **Atualizar agora**; ao confirmar, o app ativa a versão nova e recarrega. Não é necessário baixar pela App Store nem reinstalar. A instalação inicial e essa confirmação são manuais no iPhone.

O service worker mantém apenas recursos estáticos do próprio site e não armazena respostas do Supabase, notas, frequência ou documentos. O uso do sistema e a sincronização de dados exigem internet; o cache do app não é um modo offline para trabalhar com dados escolares. No Cloudflare Pages, `index.html`, manifest e service worker são servidos sem cache prolongado para permitir detectar deploys novos.

### Automatizar migrations no GitHub

O workflow [supabase-migrations.yml](.github/workflows/supabase-migrations.yml) confere o histórico e, após a configuração inicial, aplica migrations pendentes quando arquivos em `supabase/migrations/` chegam à branch `main`. Ele também pode ser executado pela aba **GitHub → Actions → Supabase migrations → Run workflow**.

Configure em **GitHub → Settings → Secrets and variables → Actions**:

- Secret `SUPABASE_ACCESS_TOKEN`: token do Supabase com acesso ao projeto.
- Secret `SUPABASE_DB_PASSWORD`: senha do banco desse projeto.
- Variable `SUPABASE_PROJECT_ID`: referência do projeto Supabase.

Se migrations foram executadas manualmente pelo SQL Editor, o histórico do CLI pode estar dessincronizado. Na primeira execução, o workflow mostra o histórico e uma prévia, sem aplicar SQL enquanto `SUPABASE_MIGRATION_HISTORY_READY` não for `true`. Marque como aplicada no histórico somente uma migration cujo SQL já esteja totalmente presente no banco, usando `supabase migration repair <timestamp> --status applied --remote`. Esse comando altera o registro do histórico, não executa o SQL. Depois de reconciliar o histórico, configure a variable `SUPABASE_MIGRATION_HISTORY_READY` com valor `true` e execute o workflow para aplicar o que realmente estiver pendente.

Não marque migrations pendentes como aplicadas. Não coloque o token, a senha do banco ou qualquer chave secreta em arquivos do frontend ou variáveis `VITE_*`.

## Estrutura do projeto

```text
src/
├── components/       # Componentes compartilhados
├── features/         # Autenticação e funcionalidades de turmas
├── services/         # Integração com Supabase
├── types/            # Tipos usados pela aplicação
└── utils/            # Cálculos de notas e calendário
supabase/
└── migrations/       # Histórico versionado do schema do banco
```

## Comandos

```bash
npm run dev       # Desenvolvimento local
npm run build     # Verificação TypeScript e build de produção
npm test          # Testes unitários
npm run preview   # Visualizar localmente o build de produção
```

## Segurança e dados

- `.env.local` é ignorado pelo Git. O arquivo `.env.example` contém apenas valores de exemplo.
- A chave publicável do Supabase pode ser usada no navegador; a proteção dos dados depende das políticas RLS. Nunca exponha chaves `secret` ou `service_role` no frontend.
- O workflow de migrations usa GitHub Secrets para credenciais administrativas e não concede permissão de escrita ao `GITHUB_TOKEN`.
- O arquivo [`public/_headers`](public/_headers) configura CSP e cabeçalhos de segurança para Cloudflare Pages. A CSP permite conexões a projetos `*.supabase.co` e o carregamento das fontes Google usadas pela interface; ajuste `connect-src` se utilizar outro domínio Supabase.
- A interface carrega fontes do Google Fonts, então o navegador faz requisições a esse serviço. Para remover essa dependência externa, hospede as fontes junto com os arquivos estáticos.
- Os backups JSON incluem dados de alunos. Armazene-os em local privado e exclua cópias que não sejam mais necessárias.
- Use dados fictícios em screenshots, issues, vídeos e demonstrações públicas.
- As políticas RLS devem ser mantidas habilitadas; não as remova para contornar falhas de conexão.

O calendário considera feriados nacionais fixos e a Paixão de Cristo. Pontos facultativos e feriados estaduais ou municipais não são aplicados automaticamente.

## Melhorias que podem entrar no roadmap

1. Relatórios de frequência e alertas de excesso de faltas.
2. Boletim imprimível/PDF e relatórios por turma.
3. Histórico de alterações de notas e frequência.
4. Calendários locais configuráveis por escola ou município.
5. Importação de alunos por CSV e fluxo de transferência entre turmas.

## Licença

Este repositório ainda não declara uma licença. Antes de convidar terceiros a reutilizar ou distribuir o código, escolha uma licença e adicione o arquivo correspondente, por exemplo `LICENSE`.
