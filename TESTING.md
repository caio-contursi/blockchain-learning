# Como verificar o BlockLab

Execute os testes a partir da raiz do projeto.

```sh
mvn -B -ntp test
node --test src/test/javascript
```

A suíte Java usa H2 no modo PostgreSQL, um mock para o envio de e-mail e um servidor Gemini simulado na interface local. Ela verifica cadastro, confirmação, entrada, recuperação, sessões, perfil, exclusão, progresso e avaliações. Os testes JavaScript usam o executor nativo do Node 22 ou posterior para rotas e validação. O roteiro abaixo usa um banco local de teste e a caixa de entrada do Mailpit.

## 1. Trilhas, aula e simuladores como visitante

1. Execute `docker compose up -d --build` e abra [BlockLab](http://localhost:8080/) em um perfil novo ou janela privativa.
2. Escolha **Descobrir meu ponto de partida** para abrir `#comecar`. Responda sobre nível, objetivo e tempo diário. Selecione um formato ou pule a última pergunta. O questionário volta ao Início e a trilha aparece no cartão **Continue de onde parou**. As combinações ficam em [paths.json](src/main/resources/static/config/paths.json).
3. Recarregue para conferir que a trilha permanece. Abra **Refazer meu perfil**, mude a primeira resposta e escolha **Cancelar**. O Início deve mostrar a trilha salva.
4. Use **Continuar** para abrir a aula 1. O botão **Entrar** aparece no cabeçalho. A opção **Salve seu progresso** aparece na aula depois da resposta correta e permite criar uma conta.
5. Escolha **Talvez mais tarde** e recarregue. A aula deve continuar concluída. No Início, **Continue de onde parou** deve contar uma atividade concluída. Em Ferramentas do desenvolvedor, o item `blocolab.progress.v1` deve conter as respostas, o estado da aula, a pontuação e a sequência.
6. Abra o simulador de hash a partir da aula. Digite um exemplo fictício e confira o resultado. Use **Próximo laboratório** para passar pelos outros cinco. Abra **Avaliações** no menu e confirme que a página **Avaliações adaptativas** pede login.

Para verificar a proteção no servidor, execute estas requisições sem token. A primeira deve retornar `200`, e as duas últimas, `401`.

```sh
curl -i http://localhost:8080/api/rea/block/default
curl -i http://localhost:8080/api/assessments/sessions/00000000-0000-4000-8000-000000000001/dashboard
curl -i http://localhost:8080/api/progress
```

## 2. Cadastro, entrada, recuperação e perfil

1. Em uma instalação de teste com banco vazio, execute `docker compose up -d --build --wait`. Abra o [BlockLab](http://localhost:8080/) e a [caixa do Mailpit](http://localhost:8025/).
2. Conclua a aula 1 como visitante e escolha **Salve seu progresso** ou **Entrar** e **Criar conta**. Use um nome fictício, o apelido `QaLearner` e o endereço `qa-sync@blocklab.test`. Digite uma senha curta para conferir as regras, depois use uma forte, como `Tr1lha!Nova-2026`. O formulário deve indicar que o e-mail foi encaminhado.
3. Antes de confirmar, tente entrar com a senha correta e confira o aviso para confirmar o e-mail. Abra **Confirme seu e-mail no BlockLab** no Mailpit, siga o link e confirme no aplicativo. O apelido aparece no cabeçalho e a aula continua concluída. Reabra o mesmo link em outro perfil para verificar que o uso é único.
4. Saia e tente entrar com senha errada. A mensagem **E-mail ou senha incorretos** também aparece para um endereço inexistente. Entre com a senha correta. Abra a mesma conta em outro perfil, onde a trilha e o estado da aula devem aparecer após recarregar. A suíte automatizada verifica também o bloqueio `429` depois de cinco erros por e-mail e endereço de rede.
5. Em outro perfil, abra **Entrar** e **Esqueci minha senha**. Solicite o e-mail de redefinição, abra o link no Mailpit e salve uma nova senha forte, como `P1sta!Forte-2026`. Reabra o link para verificar que ele foi consumido. Nas sessões anteriores, recarregue e confirme que elas foram encerradas. A senha antiga deve falhar e a nova deve entrar.
6. Em **Configurações da conta**, edite o nome e mude o apelido para `QaLearnerNovo`. Confira o retorno da disponibilidade e salve. O cabeçalho mostra o novo apelido imediatamente. Entre em um segundo perfil e altere a senha em **Configurações da conta** no primeiro. O primeiro continua conectado e o segundo perde a sessão ao recarregar.
7. Tente criar outra conta com o mesmo e-mail e um apelido livre. O formulário mostra a mesma mensagem de cadastro aceito. O Mailpit recebe o aviso **Tentativa de cadastro no BlockLab**, e a senha da conta continua válida.

A suíte automatizada cobre a expiração de 24 horas da confirmação e de 30 minutos da recuperação. Em um banco descartável também é possível ajustar `account_tokens.expires_at` para o passado, filtrando pelo titular e pela finalidade `CONFIRM_EMAIL` ou `RESET_PASSWORD`.

## 3. Privacidade, exclusão e contagens

1. Abra **Aviso de privacidade** no rodapé. Confira as versões em português e inglês, o contato e a explicação sobre armazenamento essencial e contagens anônimas.
2. Nos simuladores, confira a orientação de usar exemplos fictícios. Em Tokens e Coinbase, os participantes devem ser escolhidos entre nomes fictícios. O simulador calcula os saldos. Confirme a mensagem sobre frases de recuperação e chaves privadas no questionário e no rodapé.
3. Entre com um endereço exclusivamente de teste. Abra **Configurações da conta**. A opção de notificações deve começar desmarcada. Ative-a, recarregue, confira que ela foi salva e desative-a novamente.
4. Conclua uma missão de bancada e responda à primeira pergunta do diagnóstico adaptativo para criar dados de avaliação. Abra `docker compose exec postgres psql -U blocolab -d blocolab` e capture os identificadores do endereço de teste antes da exclusão.

```sql
\set test_email 'qa-sync@blocklab.test'
SELECT id AS user_id, learner_session_id AS session_id
FROM app_users WHERE email_lower = :'test_email' \gset
```

5. Execute a consulta abaixo antes e depois. Escolha **Excluir minha conta** e cancele primeiro para confirmar que os dados permanecem. Em seguida, confirme a exclusão. O aplicativo deve voltar ao Início e limpar seu progresso e a última atividade deste navegador. Todas as contagens filtradas devem cair para zero, e o token antigo e qualquer link pendente devem falhar.

```sql
SELECT 'conta' AS dado, count(*) FROM app_users WHERE id = :'user_id'
UNION ALL SELECT 'progresso', count(*) FROM user_progress WHERE user_id = :'user_id'
UNION ALL SELECT 'tokens', count(*) FROM auth_tokens WHERE user_id = :'user_id'
UNION ALL SELECT 'links da conta', count(*) FROM account_tokens WHERE user_id = :'user_id'
UNION ALL SELECT 'sessão', count(*) FROM learner_sessions WHERE id = :'session_id'
UNION ALL SELECT 'missões', count(*) FROM session_lab_missions WHERE session_id = :'session_id'
UNION ALL SELECT 'domínio', count(*) FROM learner_concept_mastery WHERE session_id = :'session_id'
UNION ALL SELECT 'avaliações', count(*) FROM assessment_runs WHERE session_id = :'session_id'
UNION ALL SELECT 'telemetria', count(*) FROM assessment_item_telemetry WHERE session_id = :'session_id';
```

6. Em uma sessão de visitante, conclua o questionário e a aula e abra um simulador. No painel de rede, confirme que `POST /api/analytics/events` envia só um tipo de evento e chega sem cookies ou autorização. No PostgreSQL, `SELECT * FROM anonymous_event_counts;` deve mostrar apenas tipos de evento e totais.

## 4. Idioma, tema, celular e teclado

1. Abra um perfil com idioma preferido `pt-BR` e outro com `en`. Confirme a detecção inicial e alterne o idioma manualmente no cabeçalho. Confira o tema claro e escuro após recarregar.
2. Teste a 375 px e 1440 px em ambos os idiomas e temas. No celular, abra o menu e percorra o questionário, a aula, os formulários de conta e as configurações. Os controles essenciais devem permanecer acessíveis. Os trilhos de blocos e a tabela de detalhes por questão podem rolar nos seus próprios painéis.
3. Use Tab e Enter para responder ao questionário e trocar de tema. Use as setas esquerda e direita, Home e End nas abas de nós dos simuladores distribuídos. O foco deve continuar visível e os campos devem ter nomes acessíveis.
4. Confira os quatro itens do menu com ícones, **Início**, **Diagnóstico**, **Laboratório** e **Avaliações**. Em inglês, confira **Home**, **Diagnostic**, **Laboratory** e **Assessments**. A página e a aba do navegador mantêm o título completo **Avaliações adaptativas** / **Adaptive assessments**. O item atual usa `aria-current="page"` na tela principal e `aria-current="location"` nas rotas internas, incluindo `#comecar`.
5. Abra diretamente `#diagnostico`, `#aula-1` e os seis endereços de simulador, de `#lab-hash` a `#lab-coinbase`. Confira que `#hash`, `#block` e `#chain` também abrem seus simuladores. `#avaliacoes` e `#estatisticas` abrem a mesma tela. `#lab-block-hash` volta ao Início.

## 5. Diagnóstico de visitante e progresso no Laboratório

1. Num perfil novo, abra **Diagnóstico**. Responda ao questionário inicial para preencher **Preferências de aprendizagem** e volte ao Diagnóstico. O teste de conhecimentos pode ser feito antes ou depois do questionário.
2. Faça as oito perguntas, confira o melhor resultado e recarregue. Repita com uma nota menor e confira que a maior permanece. Durante o teste como visitante, as requisições não devem acessar `/api/progress` nem `/api/assessments/**`. Do teste, o navegador guarda só o melhor resultado.
3. Ainda como visitante, vá ao **Laboratório**. A aula e os seis simuladores começam como **Não iniciado**. Abra a aula e volte ao Laboratório para ver **Em andamento**. Responda corretamente e confira **Concluído**.
4. Abra os simuladores como visitante. Cada visita marca **Em andamento**. Depois de explorar um deles, use **Marcar laboratório como concluído** e confirme o selo **Concluído** após recarregar.
5. Crie uma conta com um e-mail de teste e confirme o e-mail via Mailpit. Em um segundo perfil, obtenha uma nota menor e abra outro simulador antes de entrar com o mesmo e-mail e senha. A conta deve reunir o melhor resultado, as preferências e os novos selos sem desfazer atividades concluídas.

## 6. Avaliações adaptativas e análise

1. Como visitante, confira o pedido de acesso ao abrir `#avaliacoes` ou `#estatisticas`. Depois de entrar, ambos devem mostrar os níveis 1–5, o botão que inicia uma avaliação, a análise e as estatísticas na mesma página.
2. Inicie uma avaliação e responda a uma pergunta. O resultado detalhado deve aparecer na tabela sem sair da tela. Recarregue para retomar a avaliação. Alterne entre português e inglês durante uma questão e confira que a pergunta e as opções continuam na mesma ordem.
3. Para verificar o modo padrão, use a instalação local com `GEMINI_API_KEY` vazia. Conclua uma avaliação e confira a análise gerada pelo motor IRT/BKT na tela. O histórico e a análise devem permanecer após recarregar.
4. Execute `mvn -B -ntp -Dtest=GeminiAnalysisTest test` para verificar o modo com chave usando um servidor local simulado. A suíte confirma a escolha do modelo, a resposta bilíngue, o fallback quando o provedor demora ou devolve erro, e o envio de apenas `scorePercent`, `levelBefore` e `levelAfter`. O servidor de testes não recebe e-mail, nome, ID, respostas individuais, cookies nem o token de sessão.
5. Para habilitar o provedor numa instalação configurada, defina `GEMINI_API_KEY` e, opcionalmente, `GEMINI_MODEL` no `.env`. Reinicie o serviço `app` com Compose. O endpoint padrão permanece `gemini-2.5-flash`. O Google redireciona esse modelo para `gemini-3.5-flash-lite`. [Modelos descontinuados do Gemini](https://aistudio.google.com/docs/deprecations#gemini-2.5-flash-models)

## 7. Página inicial

1. Abra o Início sem progresso. Confira a ilustração panorâmica, o ícone de casa no menu e um único botão principal que abre `#comecar`. Use **Tab** e **Enter** no link de pular para o conteúdo. Depois de abrir o questionário ou voltar para o Início, o foco deve estar no conteúdo principal.
2. No carrossel, use as setas, os seis pontos e as teclas esquerda e direita. Em um celular ou na emulação de toque, deslize para os dois lados e abra uma bancada. Só o painel visível deve receber foco. No painel de rede, confira as imagens WebP locais e as dimensões 800×500 nas imagens. Os créditos ficam no aviso de privacidade e em [CREDITS.md](docs/CREDITS.md).
3. Conte seis segundos sem tocar no carrossel para conferir o avanço. Passe o mouse, coloque o foco em um controle e troque de aba para confirmar as pausas. Use **Pausar carrossel** e **Reproduzir carrossel**. Com a preferência de movimento reduzido, o desenho do hero fica estático e o carrossel só muda por interação.
4. Comece a aula e volte ao Início. **Continuar** deve abrir `#aula-1`. Visite dois laboratórios e volte ao primeiro. O cartão resume a última visita deste navegador. Em outro dispositivo autenticado, o cartão usa o progresso sincronizado para sugerir uma atividade. Confira o rótulo e o valor da barra após concluir uma atividade.
5. Confira os cartões, rode os sete fatos com **Próximo fato** e digite outro caractere no exemplo SHA-256. O resultado muda mesmo com a rede desligada. O carrossel tem o único link para Hash, transferido a **Continuar** quando for a atividade retomada.
6. Compare os destinos com o [plano da página inicial](docs/home-plan.md). Se **Continuar** já aponta para uma bancada ou aula, o cartão correspondente mantém o conteúdo e omite o link. Os atalhos do menu não se repetem no conteúdo.
7. Confira PT-BR e EN, claro e escuro, em 375, 768, 1100 e 1440 px, usando os controles do cabeçalho. Verifique contraste, ausência de rolagem horizontal e áreas de interação de pelo menos 44×44 px. No Lighthouse, verifique desempenho de pelo menos 85 e acessibilidade de pelo menos 95.

## 8. Laboratório, bancadas explicadas e tour

Use um perfil novo ou uma janela privativa. Para repetir a primeira visita, apague em Ferramentas do desenvolvedor as chaves `blocolab.labTutorial` e `blocolab.tour.lab-*`. A exclusão da conta também as apaga. Os controles e as explicações de cada bancada estão em [lab-controls.md](docs/lab-controls.md).

1. **Tutorial.** Abra **Laboratório**. O tutorial **Como funciona o laboratório** aparece ao lado da **Área de prática**, ou acima dela no celular, com quatro etapas. Use **Avançar** e **Voltar** e confira que o leitor de tela anuncia **Etapa N de 4**. Recarregue no meio do tutorial e escolha **Pular**. O aviso **Tutorial pulado.** aparece e o tutorial não volta após recarregar. Use **Ver tutorial** para repeti-lo até **Concluir**.
2. **Sete cartões.** A Área de prática mostra a aula 1 e as seis bancadas, de **Hash SHA-256** a **Coinbase e saldos**, com finalidade, nível, situação e, após entrar, **Missões N/3**. Cada cartão tem um único link. A grade usa três colunas a partir de 1100 px, duas abaixo disso e uma no celular.
3. **Tour da bancada.** Abra cada bancada pela primeira vez. Um tour de quatro etapas começa sozinho, destaca o controle atual e rola até ele. Por exemplo, em Bloco ele passa por dados, nonce, **Minerar (PoW)** e o selo de validade. O texto vem da mesma explicação do botão **?**. Use **Avançar**, **Voltar** e **Fechar**, e confira que **Tab** fica dentro do tour e que **Esc** o fecha. O foco volta para **Ver tour**. Recarregue e confira que o tour não reaparece sozinho. Use **Ver tour** para repeti-lo. Com movimento reduzido, a rolagem é imediata.
4. **Uma explicação por bancada.** Em cada bancada, passe o mouse sobre um **?**, leve o foco até ele com **Tab** e toque nele no celular. A explicação mostra **O que faz** e **O que observar** em PT-BR ou EN, conforme o idioma do site, enquanto o simulador continua em português. **Esc** ou um toque fora fecham a explicação. Ela deve caber na tela a 375 px.
5. **Criar, alterar e excluir.** Em cada bancada, faça uma ação de cada tipo e confira o resultado descrito na explicação.

| Bancada | Criar | Alterar | Excluir ou restaurar |
| --- | --- | --- | --- |
| Hash SHA-256 | **Guardar hash de referência** | **Alterar um caractere** | **Testar entrada vazia ("")** |
| Bloco e mineração | Minere com **Minerar (PoW)** | Edite **Dados do Bloco** e veja o selo ficar vermelho | **Restaurar bloco** |
| Blockchain | **Adicionar bloco** | Edite os dados do bloco 2 e use **Minerar em cascata** | **Remover último bloco** e **Desfazer remoção** |
| Rede distribuída | **Adicionar nó** | Edite um bloco do nó e use **Sincronizar pelo Consenso** | **Remover nó selecionado** |
| Tokens | **+ Nova Tx** | Mude o valor de uma transferência | **×** em uma transferência |
| Coinbase e saldos | **Adicionar recompensa** | Mude o valor ou o minerador da recompensa | **Remover recompensa** |

6. **Teclado.** Só com **Tab**, **Shift+Tab**, **Enter** e **Esc**, alcance todos os controles, cada **?**, o tutorial e cada etapa do tour. O foco deve estar sempre visível.
7. **Leitor de tela.** Com NVDA ou VoiceOver, leve o foco até os controles. Cada um anuncia seu nome seguido da explicação, ligada por `aria-describedby`. As explicações em inglês são lidas com pronúncia inglesa dentro do simulador em português. Ao trocar de etapa, o tutorial e o tour anunciam a nova etapa.
8. **Celular, tema e contraste.** A 375 px e 1280 px, em PT-BR e EN, claro e escuro, não há rolagem horizontal da página. Os trilhos de blocos rolam no próprio painel. Botões, campos e **?** têm pelo menos 44×44 px. O texto das explicações, do tutorial e do tour tem contraste de pelo menos 4,5:1.

Para rodar os testes automatizados em `src/test/e2e/`, instale Chrome e Node.js e suba a aplicação local com `docker compose up -d --build`. Os testes usam a aplicação em `localhost:8080` e o Mailpit em `localhost:8025`. O teste dos cartões cria e exclui uma conta de teste. Rode na raiz do repositório:

```sh
npm ci --prefix src/test/e2e
node src/test/e2e/run-all.cjs
```

As capturas ficam em `target/e2e/`. Os passos manuais acima cobrem também a leitura com tecnologia assistiva.

## 9. Primeiro diagnóstico adaptativo

Use uma conta descartável, confirme o e-mail pelo Mailpit e entre. Para a verificação local, a aplicação pode funcionar com `GEMINI_API_KEY` vazio.

1. Confira as boas-vindas com 40 perguntas, cerca de 15 minutos e o aviso sobre respostas, temporização, trocas de alternativa, confiança, IA opcional e estatísticas agregadas. Abra a página de privacidade e confira o mesmo aviso. Repita em PT-BR e EN.
2. Escolha **Iniciar diagnóstico**. Selecione uma opção com as teclas 1–4 ou por toque, troque de alternativa, ajuste a confiança e confirme. O indicador avança sem recarregar a página. O gabarito fica disponível após a conclusão.
3. Na pergunta 10, anote o enunciado e use **Pausar**. Na página inicial, **Continuar diagnóstico** aparece no cartão e no cabeçalho. Saia da conta, entre novamente e confira que os dois caminhos retomam a mesma pergunta 10.
4. Termine as 40 perguntas. Confira seis barras de nível e suas indicações de precisão, dois pontos fortes, dois tópicos para praticar e o link da bancada recomendada. Abra um item em **Revise suas respostas** e confira o gabarito e a explicação. Recarregue a página e confirme que o relatório ainda abre.
5. No Início e no Laboratório, confira a indicação da mesma bancada. Repita em janela de 375 px e 1440 px, nos dois idiomas e temas, com teclado e toque. Com a IA desativada, veja o resumo local.
6. Antes de excluir a conta de teste, obtenha o `run_id` e o `question_id` em um banco de teste. Se a calibração já rodou, anote também a contagem agregada dessa questão. Em **Configurações da conta**, confirme a exclusão e consulte o banco novamente. Os três primeiros resultados devem ser zero e uma estatística que já existia mantém seu total.

```sql
SELECT count(*) FROM assessment_runs WHERE id = '<run_id>';
SELECT count(*) FROM assessment_item_telemetry WHERE run_id = '<run_id>';
SELECT count(*) FROM ai_item_decisions WHERE run_id = '<run_id>';
SELECT responses FROM item_statistics WHERE question_id = '<question_id>';
```

`mvn test` cobre o fluxo autenticado de 40 questões, a retomada, o relatório, a eliminação das linhas da conta e a retenção dos agregados. `FirstDiagnosticSimulationTest` executa 200 alunos sintéticos com valores conhecidos de θ e mostra o erro absoluto médio por tópico.
