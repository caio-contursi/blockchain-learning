# BlockLab

Plataforma educacional interativa em **Java 21, Spring Boot 3.4, PostgreSQL 16 e Docker**.

1. **Aprendizado sem conta**. O questionário inicial, a aula 1 e os seis simuladores ficam abertos a visitantes. O progresso é salvo no navegador.
2. **Conta com e-mail e senha**. Cadastre nome completo, apelido e uma senha forte. Confirme o e-mail antes de entrar. O cabeçalho exibe o apelido, e o progresso do visitante é mesclado com o progresso da conta. As avaliações adaptativas usam a sessão autenticada.
3. **Laboratório REA (6 Bancadas + 18 Testes Práticos)**: adaptação aberta (licença MIT) de *Blockchain Demo* de **Anders Brownworth** (`Hash SHA-256`, `Bloco & Mineração PoW`, `Blockchain 5 Blocos`, `Rede Distribuída Peers A/B/C`, `Tokens` e `Coinbase & Saldos`).
4. **Avaliações & Progressão Adaptativa com IA**: motor psicométrico **IRT 2PL + Bayesian Knowledge Tracing (BKT)** ponderado por telemetria comportamental (tempo de resposta, trocas de alternativa, grau de segurança e taxonomia de erros), promovendo o usuário gradualmente do **Nível 1 ao Nível 5**.

## Subindo com Docker Compose

```bash
docker compose up -d --build
```

- **Aplicação Web + API Java:** http://localhost:8080
- **Healthcheck Spring Actuator:** http://localhost:8080/actuator/health
- **Caixa de entrada local do Mailpit:** http://localhost:8025
- **PostgreSQL 16:** `localhost:5432` (`blocolab` / `blocolab`)

**Nomes internos / Internal names.** Os identificadores de build e de armazenamento permanecem os mesmos, incluindo os pacotes Java, as credenciais padrão `blocolab` e o volume `postgres_data`.

Veja o [guia de configuração de e-mail](SETUP-EMAIL.md) e o [roteiro de testes](TESTING.md).

## Principais Endpoints REST

| Acesso | Método | Rota | Descrição |
|---|---|---|---|
| Público | `POST` | `/api/auth/register` | Valida nome, apelido, e-mail e senha. Um pedido válido recebe `202` |
| Público | `GET` | `/api/auth/nickname-available?nickname=…` | Verifica formato e disponibilidade do apelido sem diferenciar maiúsculas de minúsculas |
| Público | `POST` | `/api/auth/confirm-email` | Valida o token de confirmação de 24 horas no cabeçalho `X-Account-Token` e abre uma sessão |
| Público | `POST` | `/api/auth/confirm-email/resend` | Solicita outro e-mail de confirmação |
| Público | `POST` | `/api/auth/login` | Abre uma sessão com e-mail confirmado e senha. Limita tentativas incorretas |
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
