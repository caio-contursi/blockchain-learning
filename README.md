# BlockLab

Plataforma educacional interativa em **Java 21, Spring Boot 3.4, PostgreSQL 16 e Docker**.

1. **Aprendizado sem conta**. O questionário inicial, a aula 1 e os seis simuladores ficam abertos a visitantes. O progresso é salvo no navegador.
2. **Conta com e-mail e senha**. Cadastre nome completo, apelido e uma senha forte. A conta fica ativa na hora, sem confirmação de e-mail. O cabeçalho exibe o apelido, e o progresso do visitante é mesclado com o progresso da conta. As avaliações adaptativas usam a sessão autenticada.
3. **Laboratório REA (6 Bancadas + 18 Testes Práticos)**: adaptação aberta (licença MIT) de *Blockchain Demo* de **Anders Brownworth** (`Hash SHA-256`, `Bloco & Mineração PoW`, `Blockchain 5 Blocos`, `Rede Distribuída Peers A/B/C`, `Tokens` e `Coinbase & Saldos`).
4. **Avaliações e progressão adaptativa com IA**. O modelo **IRT 3PL** estima a habilidade a partir dos acertos e erros. As avaliações usam **Bayesian Knowledge Tracing (BKT)** e sinais de tempo, trocas de alternativa e confiança para acompanhar o domínio do conteúdo e orientar a progressão do nível 1 ao 5.

## Como rodar localmente com Docker

O Docker Compose sobe três contêineres: `app` (Java + front-end), `postgres` (banco de dados) e `mailpit` (caixa de e-mail local). Você não precisa instalar Java, Maven nem PostgreSQL.

### 1. Instale os pré-requisitos

| Sistema | O que instalar |
| --- | --- |
| Windows 10/11 | [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) com o backend WSL 2 e o [Git](https://git-scm.com/download/win) |
| macOS (Intel ou Apple Silicon) | [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) e o Git (`xcode-select --install`) |
| Linux | [Docker Engine](https://docs.docker.com/engine/install/) com o plugin Compose e o Git |

**Windows (PowerShell):**

```powershell
winget install -e --id Docker.DockerDesktop
winget install -e --id Git.Git
```

Reinicie o computador se o instalador pedir e abra o Docker Desktop antes de seguir.

**macOS (com [Homebrew](https://brew.sh)):**

```bash
brew install --cask docker
open -a Docker
```

**Linux (Ubuntu, Debian, Fedora e outras; script oficial do Docker):**

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker "$USER"
```

Saia da sessão e entre de novo para usar `docker` sem `sudo`.

Confira a instalação em qualquer sistema. O Compose precisa ser a versão 2 (`docker compose`, com espaço):

```bash
docker --version
docker compose version
```

### 2. Clone o repositório

```bash
git clone https://github.com/caio-contursi/blockchain-learning.git
cd blockchain-learning
```

### 3. Crie o `.env` com o segredo JWT

A aplicação não inicia sem `BLOCKLAB_JWT_SECRET` com pelo menos 32 bytes. Os comandos abaixo copiam `.env.example` para `.env` e preenchem o segredo com 64 caracteres aleatórios. O `.env` fica fora do Git. Faça isso uma vez só: trocar o segredo encerra as sessões abertas.

**Windows (PowerShell):**

```powershell
Copy-Item .env.example .env
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = -join ($bytes | ForEach-Object { $_.ToString('x2') })
$envFile = Join-Path (Get-Location) '.env'
$text = [IO.File]::ReadAllText($envFile) -replace '(?m)^BLOCKLAB_JWT_SECRET=[^\r\n]*', "BLOCKLAB_JWT_SECRET=$secret"
[IO.File]::WriteAllText($envFile, $text)
```

**macOS e Linux:**

```bash
cp .env.example .env
sed -i.bak "s/^BLOCKLAB_JWT_SECRET=.*/BLOCKLAB_JWT_SECRET=$(openssl rand -hex 32)/" .env && rm .env.bak
```

Confira que a linha ficou preenchida:

```bash
grep BLOCKLAB_JWT_SECRET .env
```

No PowerShell, use `Select-String BLOCKLAB_JWT_SECRET .env`.

### 4. Suba a aplicação

O comando é o mesmo nos três sistemas. A primeira vez leva alguns minutos, porque o Docker baixa as imagens e as dependências Maven. O `--wait` só termina quando o banco e a aplicação estão saudáveis.

```bash
docker compose up -d --build --wait
```

Abra:

- **Aplicação Web + API Java:** http://localhost:8080
- **Healthcheck Spring Actuator:** http://localhost:8080/actuator/health
- **Caixa de entrada local do Mailpit:** http://localhost:8025
- **PostgreSQL 16:** `localhost:5432` (`blocolab` / `blocolab`)

Para conferir pelo terminal, `app` e `postgres` devem aparecer como `healthy` e o JSON da saúde deve trazer `"status":"UP"`:

```bash
docker compose ps
curl http://localhost:8080/actuator/health
```

No PowerShell, use `curl.exe` em vez de `curl`.

### 5. Comandos do dia a dia

| Para | Comando |
| --- | --- |
| Ver os logs da aplicação | `docker compose logs -f app` |
| Parar tudo (os dados ficam) | `docker compose down` |
| Subir de novo | `docker compose up -d --wait` |
| Atualizar para a versão mais nova | `git pull` e depois `docker compose up -d --build --wait` |
| Apagar o banco e começar do zero | `docker compose down -v` (**apaga todas as contas e o progresso locais**) |

### 6. Problemas comuns

- **`BLOCKLAB_JWT_SECRET must contain at least 32 bytes` nos logs:** o `.env` não tem o segredo. Refaça o passo 3 e rode `docker compose up -d --wait`.
- **Porta 8080 ou 5432 já em uso:** no `.env`, mude `APP_PORT` (e `PUBLIC_URL` para a mesma porta) ou `POSTGRES_PORT`. Depois rode `docker compose up -d --wait`.
- **`Cannot connect to the Docker daemon` ou `dockerDesktopLinuxEngine`:** o Docker não está rodando. Abra o Docker Desktop (Windows e macOS) ou rode `sudo systemctl start docker` (Linux).
- **Windows: o Docker Desktop não inicia e fala em WSL 2, `Virtual Machine Platform` ou `HCS_E_HYPERV_NOT_INSTALLED`:** a virtualização está desligada. Abra o PowerShell como administrador, rode `wsl --install --no-distribution` e reinicie o computador. Se continuar, ative a virtualização (Intel VT-x ou AMD-V/SVM) na BIOS/UEFI.
- **`permission denied` no Linux:** sua conta ainda não está no grupo `docker`. Saia e entre de novo depois do `usermod`, ou use `sudo docker compose ...`.
- **`container name "/blocolab-app" is already in use`:** outra cópia do BlockLab está rodando. Rode `docker compose down` na pasta dela. Todas as cópias usam o mesmo projeto Compose `bloco-lab` e o mesmo volume de banco, então rode uma de cada vez.

**Nomes internos / Internal names.** Os identificadores de build e de armazenamento permanecem os mesmos, incluindo os pacotes Java, as credenciais padrão `blocolab` e o volume `postgres_data`.

Veja o [guia de configuração de e-mail](SETUP-EMAIL.md) e o [roteiro de testes](TESTING.md).

## Running locally with Docker (English)

Docker Compose starts three containers: `app` (Java and the front end), `postgres` (the database) and `mailpit` (a local email inbox). You do not need Java, Maven or PostgreSQL on your machine.

### 1. Install the prerequisites

| System | What to install |
| --- | --- |
| Windows 10/11 | [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) with the WSL 2 backend, and [Git](https://git-scm.com/download/win) |
| macOS (Intel or Apple Silicon) | [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) and Git (`xcode-select --install`) |
| Linux | [Docker Engine](https://docs.docker.com/engine/install/) with the Compose plugin, and Git |

**Windows (PowerShell):**

```powershell
winget install -e --id Docker.DockerDesktop
winget install -e --id Git.Git
```

Restart if the installer asks you to, and open Docker Desktop before you continue.

**macOS (with [Homebrew](https://brew.sh)):**

```bash
brew install --cask docker
open -a Docker
```

**Linux (Ubuntu, Debian, Fedora and others; Docker's official script):**

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker "$USER"
```

Log out and back in to run `docker` without `sudo`.

Check the install on any system. Compose must be version 2 (`docker compose`, with a space):

```bash
docker --version
docker compose version
```

### 2. Clone the repository

```bash
git clone https://github.com/caio-contursi/blockchain-learning.git
cd blockchain-learning
```

### 3. Create `.env` with the JWT secret

The app does not start unless `BLOCKLAB_JWT_SECRET` has at least 32 bytes. These commands copy `.env.example` to `.env` and fill in the secret with 64 random characters. Git ignores `.env`. Do this once: a new secret signs everyone out.

**Windows (PowerShell):**

```powershell
Copy-Item .env.example .env
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = -join ($bytes | ForEach-Object { $_.ToString('x2') })
$envFile = Join-Path (Get-Location) '.env'
$text = [IO.File]::ReadAllText($envFile) -replace '(?m)^BLOCKLAB_JWT_SECRET=[^\r\n]*', "BLOCKLAB_JWT_SECRET=$secret"
[IO.File]::WriteAllText($envFile, $text)
```

**macOS and Linux:**

```bash
cp .env.example .env
sed -i.bak "s/^BLOCKLAB_JWT_SECRET=.*/BLOCKLAB_JWT_SECRET=$(openssl rand -hex 32)/" .env && rm .env.bak
```

Check that the line is filled in:

```bash
grep BLOCKLAB_JWT_SECRET .env
```

In PowerShell, use `Select-String BLOCKLAB_JWT_SECRET .env`.

### 4. Start the app

The command is the same on all three systems. The first run takes a few minutes while Docker downloads the images and the Maven dependencies. `--wait` returns only when the database and the app are healthy.

```bash
docker compose up -d --build --wait
```

Open:

- **Web app and Java API:** http://localhost:8080
- **Spring Actuator health check:** http://localhost:8080/actuator/health
- **Local Mailpit inbox:** http://localhost:8025
- **PostgreSQL 16:** `localhost:5432` (`blocolab` / `blocolab`)

To check from the terminal, `app` and `postgres` should show `healthy`, and the health JSON should contain `"status":"UP"`:

```bash
docker compose ps
curl http://localhost:8080/actuator/health
```

In PowerShell, use `curl.exe` instead of `curl`.

### 5. Everyday commands

| To | Command |
| --- | --- |
| Follow the app logs | `docker compose logs -f app` |
| Stop everything (data is kept) | `docker compose down` |
| Start again | `docker compose up -d --wait` |
| Update to the latest version | `git pull`, then `docker compose up -d --build --wait` |
| Delete the database and start over | `docker compose down -v` (**deletes every local account and all progress**) |

### 6. Common problems

- **`BLOCKLAB_JWT_SECRET must contain at least 32 bytes` in the logs:** `.env` has no secret. Repeat step 3, then run `docker compose up -d --wait`.
- **Port 8080 or 5432 already in use:** in `.env`, change `APP_PORT` (and `PUBLIC_URL` to the same port) or `POSTGRES_PORT`. Then run `docker compose up -d --wait`.
- **`Cannot connect to the Docker daemon` or `dockerDesktopLinuxEngine`:** Docker is not running. Open Docker Desktop (Windows and macOS) or run `sudo systemctl start docker` (Linux).
- **Windows: Docker Desktop does not start and mentions WSL 2, `Virtual Machine Platform` or `HCS_E_HYPERV_NOT_INSTALLED`:** virtualization is off. Open PowerShell as administrator, run `wsl --install --no-distribution` and restart the computer. If it still fails, turn on virtualization (Intel VT-x or AMD-V/SVM) in the BIOS/UEFI.
- **`permission denied` on Linux:** your account is not in the `docker` group yet. Log out and back in after `usermod`, or use `sudo docker compose ...`.
- **`container name "/blocolab-app" is already in use`:** another copy of BlockLab is running. Run `docker compose down` in its folder. Every copy uses the same Compose project, `bloco-lab`, and the same database volume, so run one at a time.

See the [email setup guide](SETUP-EMAIL.md) and the [testing guide](TESTING.md) (both in Portuguese).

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

## Créditos

As seis estações do Laboratório adaptam o Blockchain Demo de Anders Brownworth, publicado sob a licença MIT. Veja o aviso de licença completo em [docs/CREDITS.md](docs/CREDITS.md).

## Credits

The six Lab workstations adapt Anders Brownworth's Blockchain Demo, released under the MIT License. The full license notice is in [docs/CREDITS.md](docs/CREDITS.md).
