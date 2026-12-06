# Como verificar o BlockLab

Execute os testes a partir da raiz do projeto.

```sh
mvn -B -ntp test
node --test 'src/test/javascript/*.test.mjs'
```

A suíte Java usa H2 no modo PostgreSQL, um mock para o envio de e-mail e um servidor Gemini simulado na interface local. Ela verifica cadastro, entrada, recuperação, sessões, perfil, exclusão, progresso e avaliações. Os testes JavaScript usam o executor nativo do Node 22 ou posterior para rotas e validação. O roteiro abaixo usa um banco local de teste e a caixa de entrada do Mailpit.

Para todos os comandos `docker compose` deste roteiro, defina `BLOCKLAB_JWT_SECRET` com um segredo de pelo menos 32 bytes no arquivo local `.env` ou no ambiente do shell. Mantenha o mesmo valor nos reinícios para preservar as sessões. Use `.env.example` como referência e mantenha o segredo fora do Git.

## 1. Trilhas como visitante

1. Execute `docker compose up -d --build` e abra [BlockLab](http://localhost:8080/) em um perfil novo ou janela privativa.
2. Abra `#comecar` pelo botão do perfil no Início. Responda sobre nível, objetivo e tempo diário. Selecione um formato ou pule a última pergunta. O questionário volta ao Início e a trilha fica salva. As combinações ficam em [paths.json](src/main/resources/static/config/paths.json).
3. Recarregue para conferir que a trilha permanece. Abra **Refazer meu quiz de perfil**, mude a primeira resposta e escolha **Cancelar**. O Início deve mostrar a trilha salva.
4. Como visitante, abra Laboratório, Avaliações e `#lab-hash` diretamente. Confira a abertura da janela de entrada. Para testar as bancadas, entre e conclua o diagnóstico conforme a seção 5.

Para verificar a proteção no servidor, execute estas requisições sem token. Todas devem retornar `401`.

```sh
curl -i http://localhost:8080/api/rea/block/default
curl -i http://localhost:8080/api/assessments/sessions/00000000-0000-4000-8000-000000000001/dashboard
curl -i http://localhost:8080/api/progress
```

## 2. Cadastro, entrada, recuperação e perfil

Este roteiro usa a configuração opcional de e-mail (`BLOCKLAB_EMAIL_LOGIN_ENABLED=true`). Para o cadastro padrão por apelido, siga a seção 11.

1. Em uma instalação de teste com banco vazio, execute `docker compose up -d --build --wait`. Abra o [BlockLab](http://localhost:8080/) e a [caixa do Mailpit](http://localhost:8025/).
2. Escolha **Entrar** e **Criar conta**. Use um nome fictício, o apelido `QaLearner` e o endereço `qa-sync@blocklab.test`. Digite uma senha curta para conferir as regras, depois use uma forte, como `Tr1lha!Nova-2026`. Ao concluir, o app já entra na conta. Confira que a caixa do Mailpit continua vazia.
3. Confira o apelido no cabeçalho. Conclua o diagnóstico e a aula 1 para testar a sincronização no passo seguinte.
4. Saia e tente entrar com senha errada. A mensagem **E-mail ou senha incorretos** também aparece para um endereço inexistente. Entre com a senha correta. Abra a mesma conta em outro perfil, onde a trilha e o estado da aula devem aparecer após recarregar. A suíte automatizada verifica também o bloqueio `429` depois de cinco erros por e-mail e endereço de rede.
5. Em outro perfil, abra **Entrar** e **Esqueci minha senha**. Solicite o e-mail de redefinição, abra o link no Mailpit e salve uma nova senha forte, como `P1sta!Forte-2026`. Reabra o link para verificar que ele foi consumido. Nas sessões anteriores, recarregue e confirme que elas foram encerradas. A senha antiga deve falhar e a nova deve entrar.
6. Em **Configurações da conta**, edite o nome e mude o apelido para `QaLearnerNovo`. Confira o retorno da disponibilidade e salve. O cabeçalho mostra o novo apelido imediatamente. Entre em um segundo perfil e altere a senha em **Configurações da conta** no primeiro. O primeiro continua conectado e o segundo perde a sessão ao recarregar.
7. Tente criar outra conta com o mesmo e-mail e um apelido livre. O formulário mostra a mesma mensagem de cadastro aceito. Nenhum e-mail é enviado, e a senha da conta continua válida.

A suíte automatizada cobre a expiração de 30 minutos da recuperação. Em um banco descartável também é possível ajustar `account_tokens.expires_at` para o passado, filtrando pelo titular e pela finalidade `RESET_PASSWORD`.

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
4. Confira os itens atuais do menu: Início / Home, Laboratório / Laboratory e Avaliações / Assessments. O Diagnóstico agora fica em um container da página inicial, sem item de menu próprio.
5. Abra diretamente `#diagnostico` e confirme que a página inicial rola até o container do diagnóstico. `#aula-1`, as seis rotas `#lab-*`, `#avaliacoes` e os aliases de avaliação continuam abrindo as telas correspondentes.

## 5. Diagnóstico na página inicial e bloqueios da G14

1. Em um navegador sem conta, abra `#diagnostico` e depois `#primeiro-diagnostico`. Ambos devem abrir a seção do diagnóstico no Início. Confira que o menu principal já não oferece uma página separada de diagnóstico. A explicação apresenta as 40 perguntas adaptativas, a pausa e a recomendação de nível para o Laboratório. Confira **Log in to start** em EN e **Entrar para começar** em PT-BR.
2. Entre em uma conta nova e abra o diagnóstico no Início. Inicie, responda algumas perguntas, pause e retome. Recarregue e confirme que a pergunta atual e as respostas salvas continuam disponíveis.
3. Antes de concluir o diagnóstico, abra `#laboratorio`, qualquer `#lab-*`, `#aula-1` e `#avaliacoes`. Cada rota deve mostrar um diálogo acessível com o título **Finish the diagnostic first** ou **Conclua o diagnóstico primeiro** e um botão que retorna ao diagnóstico no Início.
4. Com essa conta incompleta, confirme que `GET /api/progress`, `POST /api/progress/merge`, `GET /api/lab-classes/completed`, `GET /api/assessments/sessions/{sessionId}/dashboard` e `GET /api/class-tests` respondem HTTP 403 com `code: FIRST_DIAGNOSTIC_REQUIRED`. Os endpoints de `first-diagnostic` continuam disponíveis.
5. Conclua as 40 perguntas. A seção no Início deve mostrar o relatório por tema, os pontos fortes, os assuntos para praticar e o link **Go to the Lab** ou **Ir para o Lab**. Confirme o acesso às telas e APIs de Laboratório e Avaliações.
6. Repita a explicação, o diálogo e o resultado em 375 px e 1440 px, PT-BR e EN, tema claro e escuro. Verifique que o foco fica no diálogo, os controles têm nomes acessíveis, a página cabe na janela e o botão do diálogo retorna à seção.

## 6. Avaliações adaptativas e análise

1. Como visitante, confira o pedido de acesso ao abrir `#avaliacoes` ou `#estatisticas`. Depois de entrar e concluir o diagnóstico, ambos devem mostrar os níveis 1–5, o botão que inicia uma avaliação, a análise e as estatísticas na mesma página.
2. Inicie uma avaliação e responda a uma pergunta. O resultado detalhado deve aparecer na tabela sem sair da tela. Recarregue para retomar a avaliação. Alterne entre português e inglês durante uma questão e confira que a pergunta e as opções continuam na mesma ordem.
3. Para verificar o modo padrão, use a instalação local com `GEMINI_API_KEY` vazia. Conclua uma avaliação e confira a análise gerada pelo motor IRT/BKT na tela. O histórico e a análise devem permanecer após recarregar.
4. Execute `mvn -B -ntp -Dtest=GeminiAnalysisTest test` para verificar o modo com chave usando um servidor local simulado. A suíte confirma a escolha do modelo, a resposta bilíngue, o fallback quando o provedor demora ou devolve erro, e o envio de apenas `scorePercent`, `levelBefore` e `levelAfter`. O servidor de testes não recebe e-mail, nome, ID, respostas individuais, cookies nem o token de sessão.
5. Para habilitar o provedor numa instalação configurada, defina `GEMINI_API_KEY` e, opcionalmente, `GEMINI_MODEL` no `.env`. Reinicie o serviço `app` com Compose. O endpoint padrão permanece `gemini-2.5-flash`. O Google redireciona esse modelo para `gemini-3.5-flash-lite`. [Modelos descontinuados do Gemini](https://aistudio.google.com/docs/deprecations#gemini-2.5-flash-models)

## 7. Página inicial

1. Em um perfil novo, abra o Início e confira a ilustração panorâmica, o ícone de casa e o botão principal para `#comecar`. Confirme a remoção da descrição antiga, do texto **Laboratório interativo de blockchain**, do hash decorativo do hero, dos botões de seta e pausa do carrossel e da seção **Mais para experimentar**.
2. Use os seis pontos do carrossel, as teclas esquerda e direita e o gesto de deslizar. Só o painel visível deve receber foco. Confira as imagens WebP locais e os créditos no aviso de privacidade e em [CREDITS.md](docs/CREDITS.md).
3. Role para baixo e escolha **Início** no menu da própria rota. Repita com um link do rodapé, o link de pular para o conteúdo e um link interno que parte de outra rota. A rolagem deve chegar ao alvo sem salto de foco, com destaque de cerca de 600 ms. Com movimento reduzido, confirme o salto imediato sem destaque.
4. Confira que **Continue de onde parou** fica oculto em um perfil sem progresso. Inicie o diagnóstico ou uma aula e volte ao Início. O cartão deve apontar para a atividade a retomar. Confira também que o botão do perfil oferece iniciar o questionário na primeira visita e refazê-lo depois de concluído.
5. Repita em 375 px e 1440 px, PT-BR e EN, claro e escuro. Compare as caixas dos controles de idioma e tema, confira o fundo próprio do rodapé e verifique contraste, ausência de rolagem horizontal e áreas de interação de pelo menos 44×44 px.

## 8. Laboratório, bancadas explicadas e tour

Use um perfil novo ou uma janela privativa, entre e conclua o diagnóstico conforme a seção 5. Para repetir a primeira visita, apague em Ferramentas do desenvolvedor as chaves `blocolab.labTutorial` e `blocolab.tour.lab-*`. A exclusão da conta também as apaga. Os controles e as explicações de cada bancada estão em [lab-controls.md](docs/lab-controls.md).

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

### Aulas em etapas e conclusão

1. Abra a Aula 1 e cada uma das seis bancadas. Percorra as etapas com **Voltar** e **Avançar**, abra uma etapa pelo endereço `?step=...` e confira que o Tour posiciona a explicação ao lado do controle destacado. Repita em 375 px e 1440 px, nos dois idiomas e temas.
2. Na última etapa, escolha **Concluir**. Confira o HTTP 204 de `PUT /api/lab-classes/{labClass}/completion` e o identificador da aula em `GET /api/lab-classes/completed`. Recarregue e abra a mesma conta em outro navegador. A aula permanece concluída, o teste correspondente fica disponível e o cartão **Continuar** sugere a próxima aula. Outra conta não herda a conclusão.
3. Em um banco de teste, confira que o Flyway chega a V20 e cria `class_completions` tanto em uma instalação nova quanto em uma que já aplicou V19. A suíte `NicknameAuthIntegrationTest` cobre persistência, idempotência, isolamento de contas e exclusão de administradores das contagens.

## 9. Primeiro diagnóstico adaptativo

Use uma conta descartável e entre. Para a verificação local, a aplicação pode funcionar com `GEMINI_API_KEY` vazio.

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

## 10. Painel da turma e limpeza dos testes

1. Crie as contas `professor` e `aluno1`. Depois, defina `BLOCKLAB_ADMIN_NICKNAMES=professor` no `.env` e reinicie com `docker compose up -d --build --wait`.
2. Entre como `aluno1` e abra `#painel`. A página diz que é só para administradores. Entre como `professor`: aparecem os cartões, a tabela por aula e a lista de estudantes, com `aluno1` e sem `professor`, apenas com apelidos.
3. Rode `scripts/clean-slate.sh` sem argumentos. O comando recusa, sai com código 2 e nada é apagado.
4. Rode `scripts/clean-slate.sh --confirm`. Reabra `#painel` como `professor`: os números voltam a zero e `aluno1` sumiu. Confira também que a conta `professor` entra, que as avaliações ainda oferecem as questões (o banco continua) e que o diagnóstico do `aluno1` não existe mais.
5. A suíte automatizada cobre o painel e a limpeza em `AdminAccessTest` e `AdminProgressIntegrationTest`. `NicknameAuthIntegrationTest` verifica a redefinição por administrador, a revogação da sessão anterior, o registro da ação e a entrada por apelido em contas antigas.
6. Em 375 px, confirme que o painel inteiro cabe na janela e que as tabelas largas rolam dentro de seus próprios contêineres. `CleanSlateProfileTest` inicia o perfil de limpeza em um banco descartável e verifica a recusa sem confirmação e a limpeza seletiva com confirmação.

## 11. Entrada por apelido

1. Com a configuração padrão (`BLOCKLAB_EMAIL_LOGIN_ENABLED` e `BLOCKLAB_GITHUB_LOGIN_ENABLED` em `false`), abra `http://localhost:8080` sem entrar. A tela inicial é pública.
2. Clique em Laboratório e em Avaliações e abra `#lab-hash` diretamente. Em cada caso aparece o aviso **Entre para continuar** e a janela de entrada abre sozinha. A explicação do diagnóstico é pública no Início e seu botão pede entrada para começar.
3. A janela mostra só **Apelido** e **Senha** na entrada, e **Apelido** e **Senha** no cadastro: sem nome completo, sem e-mail, sem botão do GitHub, sem "Esqueci a senha". Confira em 375 px e 1440 px, PT-BR e EN, claro e escuro.
4. Crie a conta (por exemplo `colega_teste` e uma senha forte). Você entra na hora, sem e-mail (a caixa do Mailpit em `http://localhost:8025` continua vazia) e volta para a página que tentou abrir.
5. Saia e entre de novo com apelido errado e com senha errada: as duas respostas são a mesma mensagem, "Apelido ou senha incorretos".
6. Com `BLOCKLAB_EMAIL_LOGIN_ENABLED=true` e `BLOCKLAB_GITHUB_LOGIN_ENABLED=true`, a janela volta a oferecer e-mail, recuperação de senha e GitHub.
7. Automatizado: `NicknameAuthIntegrationTest` (cadastro, entrada, mesma resposta de erro, opções desligadas), `SecurityConfigTest` (401 nas APIs do diagnóstico, laboratório e avaliações) e `routes.test.mjs` (rotas protegidas e volta para a rota pedida).

## 12. Testes das aulas e estatísticas por questão

1. Entre com um aluno que concluiu o diagnóstico e abra `#avaliacoes`. A seção "Testes das aulas" mostra 7 cartões. Aulas não terminadas aparecem "Bloqueado", com o motivo e o link "Ir para a aula".
2. Termine a Aula 1 (botão Concluir). O cartão da Aula 1 passa a "Começar teste". Responda as 15 questões; feche a página no meio e volte: o teste retoma na mesma questão.
3. Ao fim, o resultado mostra a nota e, por passo da aula, "Dominado" e "Para revisar". Cada passo é um link que volta ao passo (`#aula-1?step=...`). "Revisar todas as questões" mostra o gabarito e a explicação. "Refazer o teste" abre um novo.
4. Entre como `professor` e abra `#painel`: a seção "Questões por aula" lista, por aula e por questão, quantas respostas e o % de erros, sem apelidos. Admins não entram na conta.
5. Confira 375 px e 1440 px, PT-BR e EN, claro e escuro, sem rolagem horizontal. Automatizado: `ClassTestIntegrationTest` e `AdminProgressIntegrationTest`.
6. Em duas contas de teste que terminaram a mesma aula, responda de formas diferentes. Confira 15 questões distintas por tentativa e uma sequência que reage às respostas. Ao voltar ao cartão de um teste concluído, **Ver resultado** deve abrir a tentativa existente.
7. Com o navegador configurado em PT-BR, selecione EN na aplicação. Abra ou retome um teste e confira enunciado, alternativas e explicações da revisão em inglês. Troque para PT-BR e reabra a mesma tentativa para conferir os textos em português. Nas ferramentas de rede, os pedidos a `/api/class-tests` devem enviar o idioma da página em `Accept-Language`, manter `Authorization` e, ao responder, enviar `Content-Type: application/json`.
