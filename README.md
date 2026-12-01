# BlockLab

Plataforma educacional interativa em **Java 21, Spring Boot 3.4, PostgreSQL 16 e Docker**.

1. **Aprendizado sem conta**. O questionário inicial, a aula 1 e os seis simuladores ficam abertos a visitantes. O progresso é salvo no navegador.
2. **Acesso por e-mail**. O link de acesso funciona uma vez e expira em 15 minutos. Ao entrar, o progresso do navegador é mesclado com o progresso salvo na conta. As avaliações adaptativas usam a sessão autenticada.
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
| Público | `POST` | `/api/auth/magic-link` | Envia um link de acesso ao e-mail informado |
| Público | `GET` | `/api/auth/verify` | Troca o link de uso único, enviado no cabeçalho `X-Magic-Link-Token`, por uma sessão |
| Autenticado | `GET` | `/api/auth/me` | Valida token atual e retorna perfil do usuário |
| Autenticado | `POST` | `/api/auth/logout` | Revoga o token de sessão no PostgreSQL |
| Público | `GET/POST` | `/api/rea/**` | Simuladores SHA-256, PoW Mining, Cadeia, Consenso `2/3`, Tokens e Coinbase |
| Autenticado | `GET` | `/api/progress` | Retorna o progresso salvo na conta |
| Autenticado | `POST` | `/api/progress/merge` | Mescla o progresso do navegador com a conta |
| Autenticado | `GET`, `DELETE` | `/api/account` | Exibe as preferências ou exclui a conta e seus dados |
| Autenticado | `PATCH` | `/api/account/settings` | Atualiza a preferência de notificações |
| Autenticado | `GET/POST` | `/api/assessments/**` | Diagnóstico, Avaliações Adaptativas (Níveis 1–5) e Telemetria IRT/BKT |
