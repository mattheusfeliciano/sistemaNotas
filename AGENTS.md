# Regras de trabalho do Ponto

Estas regras valem para alterações futuras neste repositório. Antes de começar uma tarefa, consulte este arquivo e `PROJECT_STATUS.md`. Atualize o registro de andamento ao concluir mudanças relevantes.

## Padrões técnicos

- Stack do projeto: React 19, TypeScript 6, Vite, Tailwind CSS, Lucide React, Sonner e Supabase Auth/Postgres.
- Preserve a organização existente: código específico em `src/features/`; componentes compartilhados em `src/components/`; integrações em `src/services/`; contexto global em `src/contexts/`; tipos em `src/types/`; regras reutilizáveis em `src/utils/`.
- Reutilize padrões e componentes existentes antes de criar novos. Separe responsabilidades relevantes em arquivos próprios.
- Prefira classes nativas do Tailwind quando elas atenderem ao caso; evite CSS manual redundante. Preserve a identidade visual já usada.
- Use TypeScript explícito; evite `any`. Escreva em UTF-8, com acentos corretos.
- Faça a menor alteração que resolva a tarefa. Não refatore, renomeie ou reorganize código fora do escopo.

## Decisões padrão do produto

- Público e formato padrão: Brasil, idioma PT-BR, datas `DD/MM/AAAA`, horário de 24 horas e vírgula decimal.
- O idioma EN-US é uma preferência alternativa. O seletor com bandeiras deve ficar em Configurações; não recolocá-lo no topo sem pedido explícito.
- Interface responsiva para celular é requisito para funcionalidades novas e alteradas.
- Para escolhas de implementação comuns e reversíveis, aplique o padrão existente e siga em frente sem perguntar. Pergunte apenas quando faltar informação que mude materialmente o comportamento, as permissões, o modelo de dados ou a privacidade; nunca peça confirmação para decisões básicas que possam ser inferidas.
- Preserve os dados existentes e compatibilidade com registros antigos sempre que possível. Considere estados de carregamento, vazio, sucesso, erro e envio em andamento.

## Segurança e dados

- Supabase é a fonte de verdade para autenticação, autorização e persistência. Nunca confie apenas na interface ou em conteúdo escondido.
- Mantenha RLS ativa e permissões de menor privilégio. Não exponha `service_role`, secrets, senhas ou credenciais no frontend, logs ou variáveis `VITE_*`.
- Valide dados na interface e no banco/servidor. Mensagens para usuários devem ser claras e não revelar SQL, stack traces ou detalhes de infraestrutura.
- Trate nomes, notas, frequência, documentos e certificados de alunos como dados privados. Colete somente o necessário, limite acesso e não use links públicos para documentos pessoais.
- Mudanças envolvendo menores de idade devem considerar privacidade e o melhor interesse da criança/adolescente. Não presuma base legal nem peça dados pessoais desnecessários.
- Nunca abra tabelas ou arquivos de alunos para `anon` como atalho para criar um portal público. Código de aluno precisa ser aleatório, revogável, protegido contra tentativa automatizada e validado no servidor; retornar apenas os próprios dados do aluno.

## Banco e migrations

- Alterações de schema devem ser entregues em uma migration SQL nova, sequencial e idempotente quando possível. Não edite migrations já aplicadas.
- O usuário aplica migrations manualmente no Supabase. Não conectar, alterar ou aplicar SQL remotamente; ao concluir, informar nome e ordem da migration pendente.
- Atualize tipos, serviços e documentação que dependam do schema, sem remover políticas ou restrições existentes.
- O projeto está limitado a uma escola: gestão acessa as turmas da escola e professor acessa as próprias turmas ou aquelas ligadas à sua conta. Não adicione complexidade de organizações/multi-tenant sem solicitação.
- O portal do aluno sem conta tradicional já existe com código aleatório revogável e PIN, validação na Edge Function e resposta limitada ao próprio perfil. Preserve essa validação no servidor e não abra acesso direto `anon` às tabelas de alunos/notas.

## Modo de execução

1. Consulte `PROJECT_STATUS.md`, `README.md`, instruções locais e os arquivos ligados à tarefa.
2. Verifique padrões existentes antes de criar abstrações ou duplicar lógica.
3. Faça a alteração solicitada com escopo reduzido e preserve alterações locais do usuário.
4. Valide TypeScript/build e os fluxos afetados na profundidade compatível com o ambiente. Não adicione testes ou dependências sem necessidade; use os testes existentes quando a tarefa pedir validação de comportamento.
5. Faça uma revisão básica de segurança, estados de interface e responsividade.
6. Verifique o diff e mantenha separados arquivos não relacionados. Não aplique migrations remotas.
7. Atualize `PROJECT_STATUS.md` com o que mudou, validações, migrations pendentes e próximo ponto de retomada.
8. Na resposta, informe objetivamente o que foi feito, arquivos/linhas relevantes, validações e observações. Só crie commit quando solicitado.

## Continuidade e commits por comando do usuário

- Quando o usuário disser **“commita!”**, revise e valide as alterações concluídas que ainda não foram commitadas, crie um commit com mensagem descritiva e depois retome a próxima etapa registrada em `PROJECT_STATUS.md` quando a conversa indicar continuidade do trabalho.
- Quando o usuário disser **“continue”** ou **“continua”**, retome da próxima prioridade de `PROJECT_STATUS.md`, implemente a etapa completa, valide, atualize o documento e crie um commit descritivo ao concluir cada etapa. Em seguida avance para a próxima prioridade, sem parar para pedir autorização para decisões rotineiras.
- Se a mensagem combinar os comandos ou disser para fazer o commit antes de continuar, primeiro commit as mudanças já concluídas e depois avance na ordem registrada.
- Pare e consulte o usuário somente quando faltar uma decisão que altere materialmente os dados, permissões, privacidade, custo ou comportamento do produto, ou quando houver impedimento técnico real. Não inclua secrets nem arquivos locais sensíveis no commit.
- Cada commit deve conter uma etapa coerente, usar mensagem curta e descritiva em português ou Conventional Commits, e ser seguido por atualização do `PROJECT_STATUS.md` com hash/mensagem e próximo passo.

