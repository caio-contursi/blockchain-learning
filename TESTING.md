# Como verificar o BlockLab

Execute os testes a partir da raiz do projeto.

```sh
mvn -B -ntp test
node --test src/test/javascript/routes.test.mjs
```

A suíte Java usa H2 no modo PostgreSQL, um mock para o envio de e-mail e um servidor Gemini simulado na interface local. Ela verifica as permissões das APIs, a validade do link, a mesclagem de progresso, as avaliações, a análise e a exclusão de contas. O teste de rotas usa o executor nativo do Node 22 ou posterior. O roteiro abaixo usa o PostgreSQL e o Mailpit locais.

## 1. Trilhas, aula e simuladores como visitante

1. Execute `docker compose up -d --build` e abra [BlockLab](http://localhost:8080/) em um perfil novo ou janela privativa.
2. Escolha nível, objetivo e tempo diário. Selecione um formato ou pule a última pergunta. Confira se a trilha e a recomendação correspondem às respostas. As combinações ficam em [paths.json](src/main/resources/static/config/paths.json).
3. Recarregue para conferir que a trilha permanece. Abra **Alterar minhas respostas**, mude a primeira resposta e escolha **Cancelar**. A trilha salva deve aparecer novamente.
4. Abra **Começar a aula 1**. A entrada por e-mail aparece no cabeçalho. O formulário **Salve seu progresso** aparece na aula só depois da resposta correta.
5. Escolha **Talvez mais tarde** e recarregue. A aula deve continuar concluída. Volte à trilha e veja **Rever a aula 1** e a sequência de estudo. Em Ferramentas do desenvolvedor, o item `blocolab.progress.v1` deve conter as respostas, o estado da aula, a pontuação e a sequência.
6. Abra o simulador de hash a partir da aula. Digite um exemplo fictício e confira o resultado. Use **Próximo laboratório** para passar pelos outros cinco. Abra **Avaliações adaptativas** no menu e confirme que ela pede login.

Para verificar a proteção no servidor, execute estas requisições sem token. A primeira deve retornar `200`, e as duas últimas, `401`.

```sh
curl -i http://localhost:8080/api/rea/block/default
curl -i http://localhost:8080/api/assessments/sessions/00000000-0000-4000-8000-000000000001/dashboard
curl -i http://localhost:8080/api/progress
```

## 2. Acesso e sincronização

1. No perfil em que você concluiu a aula, escolha **Entrar** e use um endereço de teste, como `qa-sync@blocklab.test`. Abra o [Mailpit](http://localhost:8025/), siga o link e confirme o acesso. Verifique a indicação de progresso salvo na conta.
2. Abra o mesmo link novamente. A confirmação deve informar que ele já foi usado ou expirou.
3. Use outro perfil do navegador. Responda à aula incorretamente como visitante e solicite um novo link para o mesmo endereço. Entre pelo link mais recente. Confirme que a aula continua concluída e a pontuação correta permanece.
4. Abra um terceiro perfil sem progresso local, solicite outro link e entre. A trilha e a aula concluída devem aparecer ao carregar e após recarregar. O limite por endereço é de três solicitações por janela de 15 minutos. A suíte automatizada usa dados antigos para verificar que o maior recorde de sequência é preservado.
5. Para testar a expiração sem aguardar, solicite um link para um endereço de teste diferente. Em um banco descartável, altere `expires_at` desse endereço em `magic_link_tokens` para um momento passado. Ao confirmar, deve aparecer a opção de solicitar outro link. A suíte também verifica esse cenário diretamente.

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

5. Execute a consulta abaixo antes e depois. Escolha **Excluir minha conta** e cancele primeiro para confirmar que os dados permanecem. Em seguida, confirme a exclusão. O aplicativo deve voltar ao questionário e limpar seu armazenamento local. Todas as contagens filtradas devem cair para zero, e o token antigo e qualquer link pendente devem falhar.

```sql
SELECT 'conta' AS dado, count(*) FROM app_users WHERE id = :'user_id'
UNION ALL SELECT 'progresso', count(*) FROM user_progress WHERE user_id = :'user_id'
UNION ALL SELECT 'tokens', count(*) FROM auth_tokens WHERE user_id = :'user_id'
UNION ALL SELECT 'links de acesso', count(*) FROM magic_link_tokens WHERE email = :'test_email'
UNION ALL SELECT 'sessão', count(*) FROM learner_sessions WHERE id = :'session_id'
UNION ALL SELECT 'missões', count(*) FROM session_lab_missions WHERE session_id = :'session_id'
UNION ALL SELECT 'domínio', count(*) FROM learner_concept_mastery WHERE session_id = :'session_id'
UNION ALL SELECT 'avaliações', count(*) FROM assessment_runs WHERE session_id = :'session_id'
UNION ALL SELECT 'telemetria', count(*) FROM assessment_item_telemetry WHERE session_id = :'session_id';
```

6. Em uma sessão de visitante, conclua o questionário e a aula e abra um simulador. No painel de rede, confirme que `POST /api/analytics/events` envia só um tipo de evento e chega sem cookies ou autorização. No PostgreSQL, `SELECT * FROM anonymous_event_counts;` deve mostrar apenas tipos de evento e totais.

## 4. Idioma, tema, celular e teclado

1. Abra um perfil com idioma preferido `pt-BR` e outro com `en`. Confirme a detecção inicial e alterne o idioma manualmente no cabeçalho. Confira o tema claro e escuro após recarregar.
2. Reduza a tela a 360 px. Abra o menu móvel e percorra o questionário, a aula e as configurações. Os controles essenciais devem permanecer acessíveis. Os trilhos de blocos e a tabela de detalhes por questão podem rolar nos seus próprios painéis.
3. Use Tab e Enter para responder ao questionário e trocar de tema. Use as setas esquerda e direita, Home e End nas abas de nós dos simuladores distribuídos. O foco deve continuar visível e os campos devem ter nomes acessíveis.
4. Confira os quatro itens do menu, **Início**, **Diagnóstico**, **Laboratório** e **Avaliações adaptativas**. Em inglês, confira **Home**, **Diagnostic**, **Laboratory** e **Adaptive assessments**. O item atual usa `aria-current="page"` na tela principal e `aria-current="location"` na aula ou em um simulador.
5. Abra diretamente `#diagnostico`, `#aula-1` e os seis endereços de simulador, de `#lab-hash` a `#lab-coinbase`. Confira que `#hash`, `#block` e `#chain` também abrem seus simuladores. `#avaliacoes` e `#estatisticas` abrem a mesma tela. `#lab-block-hash` volta ao Início.

## 5. Diagnóstico de visitante e progresso no Laboratório

1. Num perfil novo, abra **Diagnóstico**. Responda ao questionário inicial para preencher **Preferências de aprendizagem** e volte ao Diagnóstico. O teste de conhecimentos pode ser feito antes ou depois do questionário.
2. Faça as oito perguntas, confira o melhor resultado e recarregue. Repita com uma nota menor e confira que a maior permanece. Durante o teste como visitante, as requisições não devem acessar `/api/progress` nem `/api/assessments/**`. Do teste, o navegador guarda só o melhor resultado.
3. Ainda como visitante, vá ao **Laboratório**. A aula e os seis simuladores começam como **Não iniciado**. Abra a aula e volte ao Laboratório para ver **Em andamento**. Responda corretamente e confira **Concluído**.
4. Abra os simuladores como visitante. Cada visita marca **Em andamento**. Depois de explorar um deles, use **Marcar laboratório como concluído** e confirme o selo **Concluído** após recarregar.
5. Solicite um link pelo cabeçalho usando um e-mail de teste e entre via Mailpit. Em um segundo perfil, obtenha uma nota menor e abra outro simulador antes de entrar com o mesmo e-mail. A conta deve reunir o melhor resultado, as preferências e os novos selos sem desfazer atividades concluídas.

## 6. Avaliações adaptativas e análise

1. Como visitante, confira o pedido de acesso ao abrir `#avaliacoes` ou `#estatisticas`. Depois de entrar, ambos devem mostrar os níveis 1–5, o botão que inicia uma avaliação, a análise e as estatísticas na mesma página.
2. Inicie uma avaliação e responda a uma pergunta. O resultado detalhado deve aparecer na tabela sem sair da tela. Recarregue para retomar a avaliação. Alterne entre português e inglês durante uma questão e confira que a pergunta e as opções continuam na mesma ordem.
3. Para verificar o modo padrão, use a instalação local com `GEMINI_API_KEY` vazia. Conclua uma avaliação e confira a análise gerada pelo motor IRT/BKT na tela. O histórico e a análise devem permanecer após recarregar.
4. Execute `mvn -B -ntp -Dtest=GeminiAnalysisTest test` para verificar o modo com chave usando um servidor local simulado. A suíte confirma a escolha do modelo, a resposta bilíngue, o fallback quando o provedor demora ou devolve erro, e o envio de apenas `scorePercent`, `levelBefore` e `levelAfter`. O servidor de testes não recebe e-mail, nome, ID, respostas individuais, cookies nem o token de sessão.
5. Para habilitar o provedor numa instalação configurada, defina `GEMINI_API_KEY` e, opcionalmente, `GEMINI_MODEL` no `.env`. Reinicie o serviço `app` com Compose. O endpoint padrão permanece `gemini-2.5-flash`. O Google redireciona esse modelo para `gemini-3.5-flash-lite`. [Modelos descontinuados do Gemini](https://aistudio.google.com/docs/deprecations#gemini-2.5-flash-models)
