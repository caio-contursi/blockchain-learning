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

## Swagger / API

Use o Swagger para testar a API com um token JWT. Ele fica só em `http://localhost:8088/swagger-ui`, aberto apenas neste computador. Em `http://localhost:8080/swagger-ui` a resposta é `404`, de propósito. O passo a passo cria **duas contas**, porque o direito de Administrador vem da lista `BLOCKLAB_ADMIN_NICKNAMES` do `.env`, lida a cada chamada: quem entra na lista deixa de ter um token de usuário comum para mostrar o `403`. As senhas abaixo são exemplos: troque por outras e nunca use senhas reais.

**1. Suba a aplicação** (como no passo 4 do tutorial acima):

```bash
docker compose up -d --build --wait
```

**2. Abra o Swagger:** `http://localhost:8088/swagger-ui`.

**3. Cadastre duas contas.** A futura Administradora (`prof_ana`; evite apelidos reservados como `admin`, `root` ou `staff`) e um usuário comum (`aluno_beto`). Cada chamada responde `202`. Faça isso antes do passo 4: um apelido já listado como administrador não pode ser cadastrado.

**Windows (cmd):**

```bat
curl.exe -X POST http://localhost:8088/api/auth/register -H "Content-Type: application/json" -d "{\"nickname\":\"prof_ana\",\"password\":\"Senha-Forte-2026!x\"}"
curl.exe -X POST http://localhost:8088/api/auth/register -H "Content-Type: application/json" -d "{\"nickname\":\"aluno_beto\",\"password\":\"Outra-Senha-2026!y\"}"
```

**Windows (PowerShell):**

```powershell
$json = 'application/json'
Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/auth/register -ContentType $json -Body '{"nickname":"prof_ana","password":"Senha-Forte-2026!x"}'
Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/auth/register -ContentType $json -Body '{"nickname":"aluno_beto","password":"Outra-Senha-2026!y"}'
```

**macOS e Linux:**

```bash
curl -s -X POST http://localhost:8088/api/auth/register -H 'Content-Type: application/json' -d '{"nickname":"prof_ana","password":"Senha-Forte-2026!x"}'
curl -s -X POST http://localhost:8088/api/auth/register -H 'Content-Type: application/json' -d '{"nickname":"aluno_beto","password":"Outra-Senha-2026!y"}'
```

**4. Torne `prof_ana` administradora.** Abra o `.env` e acrescente `prof_ana` à linha `BLOCKLAB_ADMIN_NICKNAMES` (separe por vírgula se a lista já tiver nomes, por exemplo `BLOCKLAB_ADMIN_NICKNAMES=prof_ana`). Depois recrie o contêiner (em qualquer sistema):

```bash
docker compose up -d --wait
```

**5. Entre com as duas contas.** A resposta traz `{"token": "...", "user": {...}}`. Guarde os dois tokens em variáveis.

**Windows (cmd):** o `cmd` não lê JSON. Rode os dois comandos, copie o valor de `token` de cada resposta e cole nos `set`:

```bat
curl.exe -X POST http://localhost:8088/api/auth/login -H "Content-Type: application/json" -d "{\"nickname\":\"prof_ana\",\"password\":\"Senha-Forte-2026!x\"}"
curl.exe -X POST http://localhost:8088/api/auth/login -H "Content-Type: application/json" -d "{\"nickname\":\"aluno_beto\",\"password\":\"Outra-Senha-2026!y\"}"
set ADMIN_TOKEN=cole-o-token-de-prof_ana
set USER_TOKEN=cole-o-token-de-aluno_beto
```

**Windows (PowerShell):**

```powershell
$admin = (Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/auth/login -ContentType $json -Body '{"nickname":"prof_ana","password":"Senha-Forte-2026!x"}').token
$user  = (Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/auth/login -ContentType $json -Body '{"nickname":"aluno_beto","password":"Outra-Senha-2026!y"}').token
```

**macOS e Linux:**

```bash
ADMIN_TOKEN=$(curl -s -X POST http://localhost:8088/api/auth/login -H 'Content-Type: application/json' -d '{"nickname":"prof_ana","password":"Senha-Forte-2026!x"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')
USER_TOKEN=$(curl -s -X POST http://localhost:8088/api/auth/login -H 'Content-Type: application/json' -d '{"nickname":"aluno_beto","password":"Outra-Senha-2026!y"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')
```

**6. Autorize no Swagger.** Na página, clique em **Authorize**, cole o token de `prof_ana` (sem escrever `Bearer `) e confirme. Agora **Try it out** nas rotas `/api/admin/**` e `/api/auth/me` usa esse token.

**7. Crie uma conta Dev** com o token de Administradora. A resposta é `201`. No Swagger, use `POST /api/admin/devs`. No terminal:

**Windows (cmd):**

```bat
curl.exe -i -X POST http://localhost:8088/api/admin/devs -H "Authorization: Bearer %ADMIN_TOKEN%" -H "Content-Type: application/json" -d "{\"nickname\":\"dev_carla\",\"password\":\"Dev-Senha-2026!z\"}"
```

**Windows (PowerShell):**

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/admin/devs -Headers @{ Authorization = "Bearer $admin" } -ContentType $json -Body '{"nickname":"dev_carla","password":"Dev-Senha-2026!z"}'
```

**macOS e Linux:**

```bash
curl -i -X POST http://localhost:8088/api/admin/devs -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"nickname":"dev_carla","password":"Dev-Senha-2026!z"}'
```

**8. Repita a chamada com o token do usuário comum.** A resposta é `403`: só a Administradora cria Devs. Troque o apelido (por exemplo, `dev_dora`) para ver o `403` e não um erro de apelido repetido.

**Windows (cmd):**

```bat
curl.exe -i -X POST http://localhost:8088/api/admin/devs -H "Authorization: Bearer %USER_TOKEN%" -H "Content-Type: application/json" -d "{\"nickname\":\"dev_dora\",\"password\":\"Dev-Senha-2026!z\"}"
```

**Windows (PowerShell):**

```powershell
try { Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/admin/devs -Headers @{ Authorization = "Bearer $user" } -ContentType $json -Body '{"nickname":"dev_dora","password":"Dev-Senha-2026!z"}' }
catch { $_.Exception.Response.StatusCode.value__ }
```

**macOS e Linux:**

```bash
curl -i -X POST http://localhost:8088/api/admin/devs -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"nickname":"dev_dora","password":"Dev-Senha-2026!z"}'
```

**9. Apague as contas de teste.** Cada conta apaga a si mesma com `DELETE http://localhost:8088/api/account` e o próprio token (resposta `204`). Ordem: entre como `dev_carla` e apague a conta dela, depois apague `aluno_beto` com o token de usuário e `prof_ana` com o token de Administradora. Por fim, tire `prof_ana` de `BLOCKLAB_ADMIN_NICKNAMES` no `.env` e rode `docker compose up -d --wait`.

**Windows (cmd):** o `cmd` não lê JSON. Copie o `token` da resposta do login de `dev_carla` para o `set`:

```bat
curl.exe -X POST http://localhost:8088/api/auth/login -H "Content-Type: application/json" -d "{\"nickname\":\"dev_carla\",\"password\":\"Dev-Senha-2026!z\"}"
set DEV_TOKEN=cole-o-token-de-dev_carla
curl.exe -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer %DEV_TOKEN%"
curl.exe -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer %USER_TOKEN%"
curl.exe -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer %ADMIN_TOKEN%"
```

**Windows (PowerShell):**

```powershell
$dev = (Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/auth/login -ContentType $json -Body '{"nickname":"dev_carla","password":"Dev-Senha-2026!z"}').token
Invoke-RestMethod -Method Delete -Uri http://localhost:8088/api/account -Headers @{ Authorization = "Bearer $dev" }
Invoke-RestMethod -Method Delete -Uri http://localhost:8088/api/account -Headers @{ Authorization = "Bearer $user" }
Invoke-RestMethod -Method Delete -Uri http://localhost:8088/api/account -Headers @{ Authorization = "Bearer $admin" }
```

**macOS e Linux:**

```bash
DEV_TOKEN=$(curl -s -X POST http://localhost:8088/api/auth/login -H 'Content-Type: application/json' -d '{"nickname":"dev_carla","password":"Dev-Senha-2026!z"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')
curl -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer $DEV_TOKEN"
curl -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer $USER_TOKEN"
curl -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer $ADMIN_TOKEN"
```

## Swagger / API (English)

Use Swagger to try the API with a JWT. It lives only at `http://localhost:8088/swagger-ui`, open on this computer only. `http://localhost:8080/swagger-ui` answers `404` by design. The steps create **two accounts**, because Admin rights come from the `BLOCKLAB_ADMIN_NICKNAMES` list in `.env`, read on every request: an account added to that list no longer has a plain-user token left to show the `403`. The passwords below are examples: use your own, and never real ones.

**1. Start the app** (as in step 4 of the tutorial above):

```bash
docker compose up -d --build --wait
```

**2. Open Swagger:** `http://localhost:8088/swagger-ui`.

**3. Register two accounts.** The future Admin (`prof_ana`; avoid reserved nicknames such as `admin`, `root` or `staff`) and a plain User (`aluno_beto`). Each call answers `202`. Do this before step 4: a nickname that is already listed as an admin cannot be registered.

**Windows (cmd):**

```bat
curl.exe -X POST http://localhost:8088/api/auth/register -H "Content-Type: application/json" -d "{\"nickname\":\"prof_ana\",\"password\":\"Senha-Forte-2026!x\"}"
curl.exe -X POST http://localhost:8088/api/auth/register -H "Content-Type: application/json" -d "{\"nickname\":\"aluno_beto\",\"password\":\"Outra-Senha-2026!y\"}"
```

**Windows (PowerShell):**

```powershell
$json = 'application/json'
Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/auth/register -ContentType $json -Body '{"nickname":"prof_ana","password":"Senha-Forte-2026!x"}'
Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/auth/register -ContentType $json -Body '{"nickname":"aluno_beto","password":"Outra-Senha-2026!y"}'
```

**macOS and Linux:**

```bash
curl -s -X POST http://localhost:8088/api/auth/register -H 'Content-Type: application/json' -d '{"nickname":"prof_ana","password":"Senha-Forte-2026!x"}'
curl -s -X POST http://localhost:8088/api/auth/register -H 'Content-Type: application/json' -d '{"nickname":"aluno_beto","password":"Outra-Senha-2026!y"}'
```

**4. Make `prof_ana` an Admin.** Open `.env` and add `prof_ana` to the `BLOCKLAB_ADMIN_NICKNAMES` line (comma-separated if the list already has names, for example `BLOCKLAB_ADMIN_NICKNAMES=prof_ana`). Then recreate the container (on any system):

```bash
docker compose up -d --wait
```

**5. Sign in with both accounts.** The reply is `{"token": "...", "user": {...}}`. Keep both tokens in variables.

**Windows (cmd):** `cmd` cannot read JSON. Run both commands, copy the `token` value from each reply and paste it into the `set` lines:

```bat
curl.exe -X POST http://localhost:8088/api/auth/login -H "Content-Type: application/json" -d "{\"nickname\":\"prof_ana\",\"password\":\"Senha-Forte-2026!x\"}"
curl.exe -X POST http://localhost:8088/api/auth/login -H "Content-Type: application/json" -d "{\"nickname\":\"aluno_beto\",\"password\":\"Outra-Senha-2026!y\"}"
set ADMIN_TOKEN=paste-the-token-of-prof_ana
set USER_TOKEN=paste-the-token-of-aluno_beto
```

**Windows (PowerShell):**

```powershell
$admin = (Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/auth/login -ContentType $json -Body '{"nickname":"prof_ana","password":"Senha-Forte-2026!x"}').token
$user  = (Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/auth/login -ContentType $json -Body '{"nickname":"aluno_beto","password":"Outra-Senha-2026!y"}').token
```

**macOS and Linux:**

```bash
ADMIN_TOKEN=$(curl -s -X POST http://localhost:8088/api/auth/login -H 'Content-Type: application/json' -d '{"nickname":"prof_ana","password":"Senha-Forte-2026!x"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')
USER_TOKEN=$(curl -s -X POST http://localhost:8088/api/auth/login -H 'Content-Type: application/json' -d '{"nickname":"aluno_beto","password":"Outra-Senha-2026!y"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')
```

**6. Authorize in Swagger.** On the page, click **Authorize**, paste `prof_ana`'s token (without typing `Bearer `) and confirm. **Try it out** on the `/api/admin/**` and `/api/auth/me` routes now uses that token.

**7. Create a Dev account** with the Admin token. The reply is `201`. In Swagger, use `POST /api/admin/devs`. In a terminal:

**Windows (cmd):**

```bat
curl.exe -i -X POST http://localhost:8088/api/admin/devs -H "Authorization: Bearer %ADMIN_TOKEN%" -H "Content-Type: application/json" -d "{\"nickname\":\"dev_carla\",\"password\":\"Dev-Senha-2026!z\"}"
```

**Windows (PowerShell):**

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/admin/devs -Headers @{ Authorization = "Bearer $admin" } -ContentType $json -Body '{"nickname":"dev_carla","password":"Dev-Senha-2026!z"}'
```

**macOS and Linux:**

```bash
curl -i -X POST http://localhost:8088/api/admin/devs -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"nickname":"dev_carla","password":"Dev-Senha-2026!z"}'
```

**8. Repeat the call with the plain User's token.** The reply is `403`: only an Admin creates Devs. Change the nickname (for example `dev_dora`) so you see the `403` and not a taken-nickname error.

**Windows (cmd):**

```bat
curl.exe -i -X POST http://localhost:8088/api/admin/devs -H "Authorization: Bearer %USER_TOKEN%" -H "Content-Type: application/json" -d "{\"nickname\":\"dev_dora\",\"password\":\"Dev-Senha-2026!z\"}"
```

**Windows (PowerShell):**

```powershell
try { Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/admin/devs -Headers @{ Authorization = "Bearer $user" } -ContentType $json -Body '{"nickname":"dev_dora","password":"Dev-Senha-2026!z"}' }
catch { $_.Exception.Response.StatusCode.value__ }
```

**macOS and Linux:**

```bash
curl -i -X POST http://localhost:8088/api/admin/devs -H "Authorization: Bearer $USER_TOKEN" -H 'Content-Type: application/json' -d '{"nickname":"dev_dora","password":"Dev-Senha-2026!z"}'
```

**9. Delete the test accounts.** Each account deletes itself with `DELETE http://localhost:8088/api/account` and its own token (reply `204`). Order: sign in as `dev_carla` and delete it, then delete `aluno_beto` with the User token and `prof_ana` with the Admin token. Finally, remove `prof_ana` from `BLOCKLAB_ADMIN_NICKNAMES` in `.env` and run `docker compose up -d --wait`.

**Windows (cmd):** `cmd` cannot read JSON. Copy the `token` from `dev_carla`'s login reply into the `set` line:

```bat
curl.exe -X POST http://localhost:8088/api/auth/login -H "Content-Type: application/json" -d "{\"nickname\":\"dev_carla\",\"password\":\"Dev-Senha-2026!z\"}"
set DEV_TOKEN=paste-the-token-of-dev_carla
curl.exe -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer %DEV_TOKEN%"
curl.exe -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer %USER_TOKEN%"
curl.exe -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer %ADMIN_TOKEN%"
```

**Windows (PowerShell):**

```powershell
$dev = (Invoke-RestMethod -Method Post -Uri http://localhost:8088/api/auth/login -ContentType $json -Body '{"nickname":"dev_carla","password":"Dev-Senha-2026!z"}').token
Invoke-RestMethod -Method Delete -Uri http://localhost:8088/api/account -Headers @{ Authorization = "Bearer $dev" }
Invoke-RestMethod -Method Delete -Uri http://localhost:8088/api/account -Headers @{ Authorization = "Bearer $user" }
Invoke-RestMethod -Method Delete -Uri http://localhost:8088/api/account -Headers @{ Authorization = "Bearer $admin" }
```

**macOS and Linux:**

```bash
DEV_TOKEN=$(curl -s -X POST http://localhost:8088/api/auth/login -H 'Content-Type: application/json' -d '{"nickname":"dev_carla","password":"Dev-Senha-2026!z"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')
curl -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer $DEV_TOKEN"
curl -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer $USER_TOKEN"
curl -i -X DELETE http://localhost:8088/api/account -H "Authorization: Bearer $ADMIN_TOKEN"
```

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
- **Limpar os dados de teste.** `scripts/clean-slate.sh --confirm` apaga todas as contas, exceto as listadas em `BLOCKLAB_ADMIN_NICKNAMES` e as contas Dev (Goal 20), com progresso, diagnósticos, respostas, sessões e registro de atividade. O banco de questões, a calibração e os contadores anônimos continuam. **Isso apaga dados reais de estudantes e não serve para remover as contas do passo a passo do Swagger** (use o passo 9). Sem `--confirm` o comando recusa e não apaga nada. O comando usa o perfil Spring `clean-slate` (`SPRING_PROFILES_ACTIVE=clean-slate`) e precisa de `BLOCKLAB_ADMIN_NICKNAMES` para saber quem preservar.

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
| `GET` | `/api/assessments/first-diagnostic/review` | Retorna o gabarito e as explicações da execução concluída. Responde `404` antes da conclusão. Nenhuma outra resposta traz o gabarito. |
| `POST` | `/api/assessments/first-diagnostic/answer` | Recebe `questionId`, `selectedOption` de 0 a 3, `responseTimeMs`, `optionSwitches` e `confidence` (`LOW`, `MEDIUM` ou `HIGH`). Retorna a próxima pergunta ou o relatório. Uma resposta repetida ou fora da ordem recebe `409`. |

O estado `in_progress` inclui somente a pergunta atual. `completed` inclui o relatório, sem o gabarito, que só vem de `/review`. As respostas, os tempos, as trocas e a confiança são usados para estimar a habilidade e melhorar o banco. A exclusão da conta apaga as respostas e as decisões de seleção ligadas à sua sessão. As estatísticas já agregadas por questão permanecem.

O orientador Gemini é opcional. Defina `GEMINI_API_KEY` e, se desejar, `GEMINI_MODEL` no ambiente da aplicação. O orientador usa estimativas por tópico, sinais anonimizados das respostas mais recentes e uma lista de até cinco candidatas. O seletor estatístico escolhe a pergunta se a IA estiver desativada, atrasada ou devolver uma opção fora da lista. O resumo final usa pontuação e níveis gerais, com um texto local quando o provedor fica indisponível. Consulte os critérios de autoria e a calibração noturna no [guia de questões](docs/question-guide.md).

## Créditos

As seis estações do Laboratório adaptam o Blockchain Demo de Anders Brownworth, publicado sob a licença MIT. Veja o aviso de licença completo em [docs/CREDITS.md](docs/CREDITS.md).

## Credits

The six Lab workstations adapt Anders Brownworth's Blockchain Demo, released under the MIT License. The full license notice is in [docs/CREDITS.md](docs/CREDITS.md).
