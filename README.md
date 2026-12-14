# Ponto — Painel de notas

Aplicação web para professores organizarem turmas, alunos, módulos e notas. O Ponto é uma SPA feita com React, TypeScript, Vite, Tailwind CSS e Supabase Auth/Postgres.

## Recursos

- Cadastro, edição, pesquisa e exclusão de turmas e alunos.
- Módulos com modelos de avaliação para prova e trabalhos, projeto final, teórica e prática, nota única e Office.
- Curso Informática Profissional com seis matérias padronizadas; Word, Excel e PowerPoint compõem a média de Office, que conta uma vez na média simples das seis matérias.
- Frequência por aula, com consulta de presenças e faltas por aluno.
- Calendário automático de 48 aulas por dia semanal escolhido, com feriados nacionais pulados e término estendido para completar a carga.
- Reagendamento de uma aula recalcula as próximas daquela sequência semanal.
- Cursos e professores padronizados em cadastros do professor; cada turma informa curso, professor responsável, dias da semana e horários de início e término.
- Cálculo de médias que ignora campos vazios e exige as avaliações obrigatórias.
- Indicadores de aprovado, recuperação, reprovado e pendente.
- Exportação de notas em CSV e backup/restauração em JSON.
- Autenticação por e-mail e senha, com separação de dados por professor via Row Level Security (RLS).

## Requisitos

- Node.js 22 ou superior.
- npm.

## Executar localmente

```bash
npm ci
```

Configure primeiro as variáveis locais:

```bash
cp .env.example .env.local
```

1. Crie um projeto no [Supabase](https://supabase.com/dashboard) e aguarde o banco ficar disponível.
2. No painel do projeto, abra **Project Settings → API Keys**. Copie a Project URL e a chave publicável (`publishable`, ou `anon` em projetos que ainda mostram o formato legado).
3. Cole esses valores em `.env.local`:

   ```env
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sua-chave-publicavel
   ```

   Essas variáveis são incorporadas ao site durante o build. Nunca use uma chave `secret` ou `service_role` no navegador, no `.env.local` ou nas variáveis `VITE_*`.

4. A configuração do banco é feita pelas migrations do Supabase CLI. Para automatizar a produção, siga a seção [Automatizar migrations no GitHub](#automatizar-migrations-no-github). Em um projeto novo sem automação configurada, execute as migrations em `supabase/migrations/` uma vez, por ordem de timestamp, começando pela inicial. Não execute a migration inicial em um banco que já tenha as tabelas.
5. Em **Authentication → Sign In / Providers**, confirme que o provedor **Email** está habilitado.
6. Em **Authentication → URL Configuration**, configure:
   - **Site URL**: endereço principal publicado, por exemplo `https://seu-projeto.pages.dev`.
   - **Redirect URLs**: `http://localhost:5173/**`, o endereço principal publicado e os endereços de preview que serão usados para confirmar e-mail. Para previews do Pages, é possível permitir o padrão `https://*.seu-projeto.pages.dev/**`; prefira endereços exatos sempre que possível.
7. Com `.env.local` preenchido, inicie o Vite:

   ```bash
   npm run dev
   ```

   Se as variáveis forem alteradas com o servidor aberto, pare e inicie `npm run dev` novamente para carregá-las.

8. Crie uma conta pela tela de login. Se a confirmação de e-mail estiver ativada, abra o link recebido antes de entrar. Depois de confirmar, cadastre cursos e professores em **Preferências**, crie uma turma com início, dias e horários, cadastre um aluno e registre uma aula na aba **Frequência**.

O trigger cria automaticamente o perfil do usuário no cadastro. As tabelas têm RLS: cada professor só pode acessar os registros das próprias turmas. Não desative RLS para corrigir problemas de conexão.

Referências oficiais: [Supabase Auth com React](https://supabase.com/docs/guides/auth/quickstarts/react), [URLs de redirecionamento do Auth](https://supabase.com/docs/guides/auth/redirect-urls) e [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).

O Vite informa no terminal o endereço local para abrir no navegador.

## Verificar e gerar a versão de produção

```bash
npm test
npm run build
npm run preview
```

O comando de build executa a verificação TypeScript e gera os arquivos estáticos em `dist/`. `npm run preview` serve essa versão localmente para conferência.

## Deploy no Cloudflare Pages

O site é estático, mas precisa acessar o projeto Supabase. Configure no Pages as duas variáveis de ambiente abaixo em **Settings → Variables and Secrets** para **Production** e **Preview**. Como os nomes começam com `VITE_`, seus valores são incorporados ao JavaScript no build: depois de alterar qualquer valor, faça um novo deploy. A URL e a chave publicável são destinadas ao cliente; a proteção dos dados depende das políticas RLS da migration. Não adicione chaves secretas do Supabase ao frontend.

| Variável | Valor |
| --- | --- |
| `VITE_SUPABASE_URL` | URL do projeto Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave publicável do projeto |

O deploy usa estes valores de build:

| Configuração | Valor |
| --- | --- |
| Framework preset | Vite |
| Root directory | `/` (raiz do repositório) |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node.js | `22` |

### Deploy conectado ao Git

1. Envie este projeto para um repositório GitHub ou GitLab.
2. No painel da Cloudflare, abra **Workers & Pages** e crie uma aplicação Pages conectada ao Git.
3. Escolha o repositório e a branch de produção.
4. Informe os valores da tabela acima e inicie o deploy.
5. A Cloudflare fará um novo build quando houver atualizações na branch de produção.
6. No Supabase, configure o endereço publicado em **Authentication → URL Configuration** conforme as instruções acima, para que os links de confirmação retornem ao site.

### Deploy manual

Gere os arquivos localmente:

```bash
npm ci
npm run build
```

No painel da Cloudflare, crie uma aplicação Pages por **Direct Upload** e envie o conteúdo da pasta `dist/` (ou selecione a pasta, conforme a opção de upload). Também é possível publicar pelo Wrangler:

```bash
npx wrangler pages project create
npx wrangler pages deploy dist --project-name=nome-do-projeto
```

O modo Direct Upload não pode ser convertido depois para deploy conectado ao Git; para builds automáticos a cada alteração, escolha a integração Git ao criar o projeto.

Consulte a documentação oficial de [configuração de build do Pages](https://developers.cloudflare.com/pages/configuration/build-configuration/) e [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) para os passos atuais do painel.

## Dados, autenticação e backups

Os dados ficam no Postgres do Supabase e são carregados após o login. Ao criar, editar ou excluir dados, o app sincroniza as alterações com o Supabase; entrar com a mesma conta em outro navegador carrega os dados dessa conta. O deploy do site e a migration do banco são etapas separadas: publicar uma nova versão frontend não aplica mudanças no schema do banco.

As políticas RLS vinculam turmas ao usuário autenticado e protegem alunos, módulos e notas por meio da turma. A sessão é gerenciada pelo Supabase Auth. Para conferir o isolamento, crie duas contas de teste: cadastre uma turma na primeira, entre com a segunda e confirme que a turma não aparece. Não use dados reais de alunos para esse teste.

O calendário automático considera feriados nacionais fixos e a Paixão de Cristo (Sexta-feira Santa), calculada pela data da Páscoa. Pontos facultativos e feriados estaduais ou municipais não são removidos automaticamente. A referência anual é o [calendário de feriados nacionais do MGI](https://www.gov.br/gestao/pt-br/assuntos/noticias/2025/dezembro/confira-o-calendario-oficial-de-feriados-nacionais-e-pontos-facultativos-em-2026/); as datas nacionais fixas também constam na [Lei nº 662/1949](https://www.planalto.gov.br/ccivil_03/leis/l0662.htm) e na [Lei nº 14.759/2023](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/l14759.htm).

Use **Backup JSON** para baixar uma cópia dos dados e **Restaurar** para importá-la. O backup continua útil para cópia e migração manual dos dados.

### Automatizar migrations no GitHub

O workflow [supabase-migrations.yml](.github/workflows/supabase-migrations.yml) aplica somente migrations pendentes quando uma migration é enviada à branch `main`. Ele também pode ser iniciado manualmente em **GitHub → Actions → Supabase migrations → Run workflow**. O Supabase registra as migrations já executadas, então cada uma é aplicada uma única vez.

Configure uma vez, em **GitHub → Settings → Secrets and variables → Actions**:

- Secret `SUPABASE_ACCESS_TOKEN`: token de acesso do Supabase com acesso somente ao projeto usado pelo workflow.
- Secret `SUPABASE_DB_PASSWORD`: senha do banco desse projeto.
- Variable `SUPABASE_PROJECT_ID`: referência do projeto Supabase.

Como este repositório orientava executar SQL pelo Dashboard, o histórico do CLI pode não refletir o schema existente. Antes de liberar a automação, rode o workflow manualmente para conferir `supabase migration list --remote` e a prévia. Para cada migration cujo schema já exista completamente no banco, marque somente essa versão como aplicada no histórico com `supabase migration repair <timestamp> --status applied --remote`. Não marque como aplicada uma migration que ainda esteja pendente no schema: o comando altera apenas o histórico e não executa o SQL. Depois da conferência, crie a variable `SUPABASE_MIGRATION_HISTORY_READY` com valor `true`. A partir daí, os próximos pushes de migrations em `main` serão aplicados pelo workflow; migrations já registradas não serão repetidas.

Se o projeto ainda não tiver o schema inicial, não marque a migration inicial como aplicada; o workflow poderá aplicá-la junto com as demais. Nunca coloque tokens ou senha do banco no frontend, no código ou em variáveis `VITE_*`.

Não edite uma migration já aplicada. Para cada mudança de schema, crie um novo arquivo SQL em `supabase/migrations/` com timestamp e envie-o para `main`.

### Diagnóstico rápido

- **A tela pede para conectar o Supabase**: confira se `.env.local` está na raiz e se os dois nomes de variável estão escritos corretamente; reinicie o Vite.
- **Não carrega turmas ou mostra erro ao salvar**: confira a URL e a chave publicável do mesmo projeto Supabase, o status do projeto e se a migration foi executada sem erros.
- **Login funciona, mas não chega o e-mail de confirmação**: confira spam, o estado de confirmação em **Authentication → Sign In / Providers** e se a URL usada está em **Authentication → URL Configuration**.
- **Deploy publicado não conecta**: confira as variáveis separadamente para Production e Preview e rode um novo deploy depois de salvá-las.
- **A migration acusa que a tabela já existe**: não remova tabelas nem desative RLS. Isso indica que ela já foi aplicada ou que o banco contém objetos anteriores; confira o schema antes de decidir a próxima migração.

## Testes

```bash
npm test
```

Os testes cobrem os três modelos de média, notas obrigatórias pendentes, média do curso, classificação de desempenho e validação de notas.
