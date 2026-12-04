# BlockLab

Plataforma educacional interativa em **Java 21, Spring Boot 3.4, PostgreSQL 16 e Docker**.

1. **Aprendizado sem conta**. O questionário inicial, a aula 1 e os seis simuladores ficam abertos a visitantes. O progresso é salvo no navegador.
2. **Conta com e-mail e senha**. Cadastre nome completo, apelido e uma senha forte. A conta fica ativa na hora, sem confirmação de e-mail. O cabeçalho exibe o apelido, e o progresso do visitante é mesclado com o progresso da conta. As avaliações adaptativas usam a sessão autenticada.
3. **Laboratório REA (6 Bancadas + 18 Testes Práticos)**: adaptação aberta (licença MIT) de *Blockchain Demo* de **Anders Brownworth** (`Hash SHA-256`, `Bloco & Mineração PoW`, `Blockchain 5 Blocos`, `Rede Distribuída Peers A/B/C`, `Tokens` e `Coinbase & Saldos`).
4. **Avaliações e progressão adaptativa com IA**. O modelo **IRT 3PL** estima a habilidade a partir dos acertos e erros. As avaliações usam **Bayesian Knowledge Tracing (BKT)** e sinais de tempo, trocas de alternativa e confiança para acompanhar o domínio do conteúdo e orientar a progressão do nível 1 ao 5.

## Subindo com Docker Compose

Defina `BLOCKLAB_JWT_SECRET` com um segredo aleatório de pelo menos 32 bytes no ambiente ou no arquivo local `.env`, ignorado pelo Git.

```bash
docker compose up -d --build
```

- **Aplicação Web + API Java:** http://localhost:8080
- **Healthcheck Spring Actuator:** http://localhost:8080/actuator/health
- **Caixa de entrada local do Mailpit:** http://localhost:8025
- **PostgreSQL 16:** `localhost:5432` (`blocolab` / `blocolab`)

**Nomes internos / Internal names.** Os identificadores de build e de armazenamento permanecem os mesmos, incluindo os pacotes Java, as credenciais padrão `blocolab` e o volume `postgres_data`.

Veja o [guia de configuração de e-mail](SETUP-EMAIL.md) e o [roteiro de testes](TESTING.md).

## Conta com apelido e senha

- **Padrão.** Quem chega cria a conta só com apelido e senha (a senha segue a regra forte de sempre) e entra na hora, sem e-mail. `POST /api/auth/register` aceita `{nickname, password}` e `POST /api/auth/login` aceita `{nickname, password}`; apelido ou senha errados dão a mesma resposta `401`, e o limite de tentativas continua.
- **E-mail e GitHub desligados.** `BLOCKLAB_EMAIL_LOGIN_ENABLED` e `BLOCKLAB_GITHUB_LOGIN_ENABLED` valem `false` por padrão (veja `.env.example`). Com `false`, a tela esconde essas opções e a API as recusa: cadastro e entrada por e-mail, recuperação de senha e `/api/auth/github` respondem erro. O código continua no projeto; para religar, ponha `true` e reinicie. `GET /api/auth/config` informa o estado para a tela.
- **Contas antigas** (com e-mail) continuam entrando pelo apelido e a senha que já tinham.

## Entrar com GitHub

1. No GitHub, abra **Settings → Developer settings → OAuth Apps → New OAuth App**. Em **Homepage URL**, use a URL pública do BlockLab.
2. Em **Authorization callback URL**, cadastre `https://SEU-SITE/api/auth/github/callback`. Para desenvolvimento local, use `http://localhost:8080/api/auth/github/callback`.
3. Copie o **Client ID**, selecione **Generate a new client secret** e defina `GITHUB_CLIENT_ID` e `GITHUB_CLIENT_SECRET` no ambiente da aplicação ou no arquivo local `.env`. Mantenha o segredo fora do Git.
4. Configure `PUBLIC_URL` com a URL pública da instalação. A aplicação acrescenta `/api/auth/github/callback` a esse valor. Se precisar substituir a URL completa, defina `GITHUB_REDIRECT_URI` com o valor exato registrado no GitHub.
5. Reinicie a aplicação. **Continuar com GitHub** aparece nas abas de login e cadastro quando as duas credenciais estão configuradas. O e-mail primário verificado no GitHub identifica a conta existente ou cria uma nova. O login por e-mail e senha continua disponível.

Consulte a [documentação do GitHub para criar um OAuth App](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app).

## Painel da turma e limpeza dos testes

- **Administradores.** Crie as contas dos responsáveis primeiro. Em seguida, liste os apelidos em `BLOCKLAB_ADMIN_NICKNAMES` (separados por vírgula, sem diferenciar maiúsculas) no `.env` e reinicie a aplicação. As contas listadas recebem o papel `ADMIN` e os apelidos ficam reservados.
- **Redefinição de senha.** Com o token Bearer de uma conta administradora, envie `POST /api/admin/users/{apelido}/password/reset`, sem corpo. Leia em particular ao estudante a senha de `temporaryPassword`. A redefinição encerra as sessões anteriores e cancela links de recuperação pendentes. O estudante entra com o apelido e essa senha e pode trocá-la nas configurações.
- **Contas antigas.** Quem se cadastrou com e-mail, apelido e senha pode entrar com o apelido e a mesma senha.
- **Painel.** Quem é administrador abre `#painel` (Progresso da turma) ou `GET /api/admin/class-progress`. A página mostra cadastros, diagnósticos concluídos, entradas nas últimas 24 horas, aulas e testes concluídos por aula, médias dos testes, contagem de ações registradas e a lista de estudantes **só com apelido**. Contas administradoras ficam fora dos números. As outras pessoas recebem `403`.
- **Limpar os dados de teste.** `scripts/clean-slate.sh --confirm` apaga todas as contas que não são administradoras, com progresso, diagnósticos, respostas, sessões e registro de atividade. O banco de questões, a calibração e os contadores anônimos continuam. Sem `--confirm` o comando recusa e não apaga nada. O comando usa o perfil Spring `clean-slate` (`SPRING_PROFILES_ACTIVE=clean-slate`) e precisa de `BLOCKLAB_ADMIN_NICKNAMES` para saber quem preservar.

## Principais Endpoints REST

| Acesso | Método | Rota | Descrição |
|---|---|---|---|
| Público | `POST` | `/api/auth/register` | Valida nome, apelido, e-mail e senha. Um pedido válido recebe `202` |
| Público | `GET` | `/api/auth/nickname-available?nickname=…` | Verifica formato e disponibilidade do apelido sem diferenciar maiúsculas de minúsculas |
| Público | `POST` | `/api/auth/login` | Abre uma sessão com e-mail e senha. Limita tentativas incorretas |
| Público | `POST` | `/api/auth/password/forgot` | Solicita um e-mail de recuperação com um link de uso único de 30 minutos |
| Público | `POST` | `/api/auth/password/reset` | Recebe `token` e `newPassword`, troca a senha e revoga as sessões da conta |
| Autenticado | `GET` | `/api/auth/me` | Valida o token atual e retorna o perfil ao titular |
| Autenticado | `POST` | `/api/auth/logout` | Revoga o token de sessão no PostgreSQL |
| Público | `GET/POST` | `/api/rea/**` | Simuladores SHA-256, PoW Mining, Cadeia, Consenso `2/3`, Tokens e Coinbase |
| Autenticado | `GET` | `/api/progress` | Retorna o progresso salvo na conta |
| Autenticado | `POST` | `/api/progress/merge` | Mescla o progresso do navegador com a conta |
| Autenticado | `GET`, `DELETE` | `/api/account` | Exibe as preferências ou exclui a conta e seus dados |
| Autenticado | `PATCH` | `/api/account/settings` | Atualiza a preferência de notificações |
| Autenticado | `PATCH` | `/api/account/profile` | Atualiza `fullName` e `nickname` do titular |
| Autenticado | `POST` | `/api/account/password` | Valida `currentPassword`, salva `newPassword` e revoga as outras sessões |
| Autenticado | `GET/POST` | `/api/assessments/**` | Diagnóstico, Avaliações Adaptativas (Níveis 1–5) e Telemetria IRT/BKT |

## Primeiro diagnóstico

Na primeira entrada, o aluno pode iniciar um diagnóstico de 40 perguntas em PT-BR ou EN, com duração aproximada de 15 minutos. Pode pausar e retomar a mesma pergunta, inclusive depois de sair e entrar novamente. A seleção varia com as respostas e mantém entre seis e oito itens por tópico. O relatório final mostra os níveis, os pontos fortes, os tópicos para praticar e os gabaritos explicados.

Os endpoints usam o token de sessão da conta. Envie `Accept-Language: pt-BR` ou `en` para escolher o idioma.

| Método | Rota | Resposta |
| --- | --- | --- |
| `POST` | `/api/assessments/first-diagnostic` | Cria ou retoma o primeiro diagnóstico. Uma execução concluída retorna o relatório salvo. |
| `GET` | `/api/assessments/first-diagnostic/current` | Retorna a pergunta atual ou o relatório. Responde `404` antes de iniciar. |
| `POST` | `/api/assessments/first-diagnostic/answer` | Recebe `questionId`, `selectedOption` de 0 a 3, `responseTimeMs`, `optionSwitches` e `confidence` (`LOW`, `MEDIUM` ou `HIGH`). Retorna a próxima pergunta ou o relatório. Uma resposta repetida ou fora da ordem recebe `409`. |

O estado `in_progress` inclui somente a pergunta atual. `completed` inclui o relatório e a revisão das 40 respostas. As respostas, os tempos, as trocas e a confiança são usados para estimar a habilidade e melhorar o banco. A exclusão da conta apaga as respostas e as decisões de seleção ligadas à sua sessão. As estatísticas já agregadas por questão permanecem.

O orientador Gemini é opcional. Defina `GEMINI_API_KEY` e, se desejar, `GEMINI_MODEL` no ambiente da aplicação. O orientador usa estimativas por tópico, sinais anonimizados das respostas mais recentes e uma lista de até cinco candidatas. O seletor estatístico escolhe a pergunta se a IA estiver desativada, atrasada ou devolver uma opção fora da lista. O resumo final usa pontuação e níveis gerais, com um texto local quando o provedor fica indisponível. Consulte os critérios de autoria e a calibração noturna no [guia de questões](docs/question-guide.md).
