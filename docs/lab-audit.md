# Auditoria do Laboratório

Verifiquei a Aula 1 e os seis simuladores no Chrome, em português, com uma conta fictícia e as larguras de 375 e 1440 px. Comparei a tela inicial de cada oficina com as seções expansíveis abertas. Os resultados abaixo registram a disposição antes da reorganização em aulas.

## Disposição e correções

| Aula | 375 px | 1440 px |
| --- | --- | --- |
| Aula 1 | Sem corte ou extrapolação. | Sem corte ou extrapolação. |
| Hash | Sem corte ou extrapolação, inclusive no digest de 64 caracteres. | Sem corte ou extrapolação. |
| Bloco e mineração | A barra de ferramentas alargava a coluna de 343 para 371 px. O painel de missões, o cartão do bloco, a telemetria e a atribuição ultrapassavam a borda. A página chegava a 387 px. Limitei a largura da coluna e dos grupos da barra e encurtei o rótulo da dificuldade padrão. | Sem corte ou extrapolação. |
| Cadeia | A trilha de blocos rola dentro do simulador. | A trilha de blocos rola dentro do simulador. |
| Rede distribuída | A trilha do nó selecionado rola dentro do simulador. | A trilha do nó selecionado rola dentro do simulador. |
| Tokens | A trilha com as transferências rola dentro do simulador. | A trilha com as transferências rola dentro do simulador. |
| Coinbase | A trilha com recompensas e transferências rola dentro do simulador. | A trilha com recompensas e transferências rola dentro do simulador. |

Após a correção, as 14 combinações ficaram na largura da janela, com zero elementos visíveis ultrapassando a página. As quatro trilhas horizontais mantêm os blocos disponíveis por rolagem dentro do painel.

## Texto a reorganizar na sequência das aulas

| Aula | Cortar, recolher ou mover para a etapa em que faz sentido |
| --- | --- |
| Aula 1 | Dividir os três parágrafos de introdução entre o conceito de hash, a mudança de uma letra e a prática. Retirar a indicação genérica do menu Laboratório da instrução de prática. Manter a pergunta de verificação no encerramento. |
| Hash | Mostrar o digest principal na prática. Apresentar a referência salva quando houver uma comparação. Recolher a atribuição. Retirar o convite genérico para continuar quando o encerramento já indicar a próxima aula. |
| Bloco e mineração | Remover o texto genérico de abertura de “Testes Práticos de Bancada”. Mover quebra de prova de trabalho, mineração e comparação da dificuldade para suas etapas. Recolher o JSON serializado, a telemetria e a atribuição. |
| Cadeia | Distribuir efeito dominó, reparo parcial e reparo em cascata entre três exercícios. Exibir a mensagem “Prévio → Hash” na verificação dos elos. Recolher a atribuição. |
| Rede distribuída | Distribuir alteração isolada, divergência após remineração e sincronização por maioria entre os exercícios. Mostrar o resumo de consenso junto da comparação de nós. Recolher a atribuição. |
| Tokens | Distribuir edição histórica, inclusão de transferência e auditoria entre pares entre os exercícios. Mostrar o consenso apenas no exercício que compara os registros. Recolher a atribuição. |
| Coinbase | Separar emissão, gasto acima do saldo e recuperação do registro em etapas. Mostrar os saldos no exercício de contabilidade e o estado de consenso durante a verificação. Recolher a atribuição. |

Nas seis oficinas, juntar o aviso de dados fictícios à primeira instrução que abre o simulador. Eliminar o parágrafo repetido de convite ao próximo simulador quando o botão de conclusão já orientar a navegação. Preservar nomes, valores, mensagens de erro e os créditos com os links de licença.
