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

## Tecnologias

- React 19, TypeScript 6 e Vite.
- Tailwind CSS e Lucide React.
- Supabase Auth e Postgres com RLS.
- Vitest para testes unitários.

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
3. Em um banco existente, não execute a migration inicial de novo. Confira o schema atual e aplique apenas as migrations ainda pendentes. Uma migration já executada não deve ser reaplicada.
4. Ative o provedor **Email** em **Authentication → Sign In / Providers**.
5. Configure **Authentication → URL Configuration** com o endereço local e os domínios publicados/preview usados no projeto.

As migrations criam tabelas e políticas RLS para restringir os dados às turmas de cada professor. O README não substitui a conferência do histórico/schema de um banco existente.

## Deploy

O frontend pode ser publicado no Cloudflare Pages:

| Configuração | Valor |
| --- | --- |
| Comando de build | `npm run build` |
| Diretório de saída | `dist` |
| Node.js | `22` |

Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` no ambiente de Production e Preview do Pages. Essas variáveis são incorporadas ao frontend no build; faça um novo deploy quando alterá-las.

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
