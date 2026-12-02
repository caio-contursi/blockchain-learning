# Guia para escrever questões do diagnóstico

## Enunciado, opções e devolutiva

1. Escreva em PT-BR uma pergunta com exatamente quatro opções e uma única resposta correta. Evite opções como “todas as anteriores” e “nenhuma das anteriores”. Alterne a posição da resposta entre os itens e evite pistas pelo comprimento, pela gramática ou pelo vocabulário.
2. Dê a cada distrator plausível um ID do [catálogo de conceitos equivocados](misconceptions.md). Use `correct_index` de 0 a 3 e deixe apenas o `error_tag_N` da resposta correta como `NULL`. Quando possível, explore três hipóteses diferentes. Explique no enunciado as condições que eliminam ambiguidades, como a dificuldade, a ordem das transações ou a regra de maioria usada na bancada.
3. Escreva uma explicação que mostre por que a resposta é correta. Inclua uma dica de prática com o nome da bancada e uma ação cujo resultado a pessoa consiga observar. Diferencie as regras do simulador das de uma rede real. Qualifique efeitos probabilísticos, como avalanche e sucesso de uma tentativa de mineração.
4. Traduza fielmente o enunciado, as quatro opções, a explicação e a dica para EN. Preencha seus campos `_en` na mesma ordem e preservando o gabarito, a hipótese de cada distrator e a dificuldade. Adapte a pontuação numérica à língua sem mudar a quantidade.
5. Use apenas dados fictícios, inclusive nomes, saldos, valores e cargas de blocos. As questões sobre dinheiro usam unidades simuladas. Nunca peça carteira, saldo real, endereço, chave ou dado pessoal da pessoa.

## Níveis

O nível 1 pede identificar um conceito ou ler um estado diretamente. No nível 2, a pessoa prevê o efeito de editar um campo. No nível 3, aplica uma regra a um exemplo com dados explícitos. No nível 4, combina regras ou compara cenários com várias etapas. No nível 5, justifica uma conclusão ao considerar casos-limite ou dependências entre estados. Use a habilidade exigida para definir o nível, mantendo enunciados claros em todos os níveis.

| Tópico | Nível 1 | Nível 5 |
| --- | --- | --- |
| Hash SHA-256 (`hash`) | Reconhecer o digest da entrada vazia ou seu comprimento fixo. | Distinguir digest igual para bytes iguais de uma colisão hipotética entre entradas distintas e explicar o que a igualdade permite inferir. |
| Bloco e mineração (`block`) | Identificar um hash que atende à meta de zeros da bancada. | Comparar o trabalho esperado sob duas metas e distinguir busca do nonce e verificação do resultado. |
| Blockchain (`chain`) | Identificar que **Prévio** guarda o hash do bloco anterior. | Rastrear uma edição que muda um elo, calcular quantos blocos exigem nova prova e determinar onde a recomposição começa. |
| Rede distribuída (`distributed`) | Comparar hashes de topo entre cópias válidas. | Calcular o efeito de adicionar ou retirar um nó sobre o limiar de maioria estrita e decidir se a bancada pode sincronizar um fork. |
| Tokens (`tokens`) | Identificar valor, remetente e destinatário de uma transferência fictícia. | Comparar dois históricos com o mesmo total e justificar por que ordem ou participantes diferentes afetam a entrada serializada e a prova. |
| Coinbase e saldos (`coinbase`) | Identificar quem recebe a recompensa fictícia. | Refazer o saldo em ordem após editar uma recompensa anterior e localizar a primeira transferência que passa a exceder o saldo. |

## Parâmetros iniciais

| Nível | Dificuldade `b` | Discriminação `a` | Acerto ao acaso `c` |
| --- | ---: | ---: | ---: |
| 1 | -2.0 | 1.0 | 0.25 |
| 2 | -1.0 | 1.0 | 0.25 |
| 3 | 0.0 | 1.0 | 0.25 |
| 4 | 1.0 | 1.0 | 0.25 |
| 5 | 2.0 | 1.0 | 0.25 |

### Da habilidade ao nível

A estimativa EAP usa uma distribuição inicial normal N(0, 1) e uma grade de −4 a 4 com passo de 0,1. O modelo de três parâmetros usa `P(acerto) = c + (1 − c) / (1 + exp(−a × (θ − b)))`. A média da distribuição após as respostas é a estimativa de θ. Seu desvio padrão é o erro padrão mostrado em `thetaStandardError` e `overallThetaStandardError`. O cálculo global reúne as respostas de todos os tópicos. Cada avaliação guarda os parâmetros das questões usadas, com `c = 0.25` nos registros antigos que ainda não têm esse campo.

| Nível de habilidade | Intervalo de θ |
| --- | --- |
| 1 | θ < −0.65 |
| 2 | −0.65 ≤ θ < 0.10 |
| 3 | 0.10 ≤ θ < 0.80 |
| 4 | 0.80 ≤ θ < 1.45 |
| 5 | θ ≥ 1.45 |

O nível desbloqueado de um tópico também depende da probabilidade de domínio BKT. Os mínimos para os níveis 2 a 5 são 0,42, 0,58, 0,73 e 0,84, respectivamente. O nível desbloqueado pode mudar em até um degrau por resposta. A classificação de comportamento e as regras de pontuação do nível global ao concluir uma avaliação continuam em vigor.

## Revisão dos lotes

Nos lotes #33 e #34, mantenha pelo menos quatro itens `ACTIVE` por nível em cada tópico e pelo menos 20 por tópico. Os itens da V3 só contam quando atendem aos requisitos do lote, incluindo as traduções e as tags dos distratores. Ao reaproveitá-los, preserve seus IDs. Confira ausência de enunciados duplicados, verifique o gabarito nas duas línguas e teste as dicas nas bancadas. Entregue a contagem por tópico e nível e indique cinco itens para conferência.

## Recalibração das questões

O trabalho noturno roda às 3h30 no horário de São Paulo. `item_statistics_rates` expõe a porcentagem de acertos, as proporções de escolha de cada opção, o tempo médio e a correlação ponto-bisserial. A correlação usa a habilidade estimada antes da resposta e o indicador de acerto. Fica vazia quando a amostra não tem variação suficiente para calcular a correlação.

Com pelo menos 30 observações de habilidade, o trabalho ajusta `a` entre 0,3 e 2,5 e `b` entre −3 e 3, mantendo `c` fixo. O ajuste maximiza a verossimilhança 3PL usando a média de θ de cada faixa de 0,25, com uma penalização leve em torno dos valores iniciais. A partir desse mínimo, uma correlação inferior a 0,15 ou um distrator mais escolhido que o gabarito sinaliza o item. Depois de 100 respostas, um distrator sem escolhas também sinaliza o item.

As contagens, somas e faixas de habilidade guardam resultados por questão, sem IDs de conta, sessão ou avaliação. Cada resposta bruta registra se já contribuiu e é removida junto com a conta. As estatísticas calculadas continuam disponíveis e a seleção usa os parâmetros atualizados nas novas questões servidas.
