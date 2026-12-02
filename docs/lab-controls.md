# Controles das seis bancadas / Controls in the six workshops

Inventário dos simuladores em `lab-hash.js`, `lab-block-chain.js` e `lab-network-ledger.js`, com os controles comuns que `app.js` coloca junto à bancada. Índices de bloco e de transação nas tabelas identificam controles repetidos. As explicações em inglês também servem de texto para a futura interface bilíngue.

## Hash SHA-256

| Rótulo e seletor | Ação | PT-BR | EN | Resultado a observar / What to watch |
| --- | --- | --- | --- | --- |
| Dados de entrada (UTF-8) · `#rea-hash-input` | change | Edite a mensagem para recalcular seu SHA-256 a partir dos bytes UTF-8. | Edit the message to recalculate its SHA-256 from the UTF-8 bytes. | A contagem de bytes e o digest de 64 caracteres mudam. / The byte count and 64-character digest update. |
| Guardar hash de referência · `[data-action="save-ref"]` | create | Guarde o texto calculado e seu hash no espaço de comparação da bancada. | Save the calculated text and its hash in the workshop’s comparison slot. | A referência mostra a mensagem guardada e os contadores começam em zero. / The reference shows the saved message and comparison starts at zero. |
| Alterar um caractere (Avalanche) · `[data-action="mutate"]` | change | Troque o último caractere por `!` ou `?`. Na entrada vazia, insira `a`. | Replace the last character with `!` or `?`. For empty input, insert `a`. | O digest destaca posições diferentes e o painel conta os bits alterados. A ação cria uma referência se necessário. / The digest highlights changed positions and the panel counts changed bits. The action creates a reference when needed. |
| Testar entrada vazia ("") · `[data-action="clear-empty"]` | delete | Limpe a mensagem e calcule o SHA-256 de zero bytes. | Clear the message and calculate the SHA-256 of zero bytes. | A entrada fica vazia e o digest começa com `e3b0c442`. / The input clears and the digest starts with `e3b0c442`. |
| Restaurar texto salvo · `[data-action="restore-ref"]` | restore | Reponha o texto guardado quando ele diferir da entrada atual. | Restore the saved text when it differs from the current input. | O digest coincide com a referência e os dois contadores zeram. / The digest matches the reference and both counters return to zero. |
| Copiar hash · `[data-action="copy-hash"]` | copy | Copie o digest atual para a área de transferência. | Copy the current digest to the clipboard. | Cole o digest em outro lugar para comparar. / Paste the digest elsewhere to compare. |
| Usar texto copiado · `[data-action="paste-text"]` | change | Insira o texto da área de transferência no campo. | Insert clipboard text into the input field. | O navegador pode pedir permissão. O digest e a contagem de bytes são recalculados. / The browser may ask for permission. The digest and byte count update. |

## Bloco e mineração / Block and Mining

| Rótulo e seletor | Ação | PT-BR | EN | Resultado a observar / What to watch |
| --- | --- | --- | --- | --- |
| Dificuldade PoW · `#rea-block-diff` | change | Escolha quantos zeros iniciais a Prova de Trabalho exige. | Choose how many leading zeroes the proof of work requires. | A meta muda entre dois, três e quatro zeros. O hash atual só é válido se atender à meta. / The target changes between two, three, and four zeroes. The current hash is valid when it meets that target. |
| Bloco # · `#rea-block-num` | change | Altere o número incluído no bloco, a partir de 1. | Change the number included in the block, starting at 1. | O número na entrada serializada, o hash e o selo de validade são recalculados. / The serialized number, hash, and validity badge update. |
| Nonce (Prova de Trabalho) · `#rea-block-nonce` | change | Teste manualmente um inteiro não negativo na entrada do hash. | Manually test a nonnegative integer in the hash input. | O digest muda e o selo informa se o nonce satisfaz a dificuldade. / The digest changes and the badge shows whether the nonce meets the target. |
| Dados do Bloco · `#rea-block-data` | change | Edite o texto incluído no bloco. | Edit the text included in the block. | O conteúdo muda o hash e normalmente invalida a prova anterior. / The new payload changes the hash and usually invalidates the previous proof. |
| Minerar (PoW) · `#rea-block-mine-btn` | change | Busque um nonce que produza um hash com o prefixo escolhido. | Search for a nonce that produces a hash with the selected prefix. | O nonce é preenchido, o selo fica válido e o aviso mostra tentativas e tempo. / The nonce is filled in, the badge becomes valid, and the notice reports attempts and elapsed time. |
| Somar 1 ao nonce · `#rea-block-step-nonce` | change | Some um ao nonce atual. | Increase the current nonce by one. | A bancada recalcula o hash e o selo de validade. / The workshop recalculates the hash and validity badge. |
| Restaurar bloco · `#rea-block-reset-btn` | restore | Reponha o bloco inicial e a dificuldade de quatro zeros. | Restore the initial block and four-zero difficulty. | Número, nonce, dados, hash e selo voltam ao exemplo inicial. / The number, nonce, payload, hash, and badge return to the initial example. |
| Inspecionar entrada JSON serializada · `.lab-details > summary` | check | Abra ou feche o JSON usado para calcular o hash. | Expand or collapse the JSON used to calculate the hash. | A entrada em `#rea-block-serialized` pode ser comparada com os campos atuais. / Compare the input in `#rea-block-serialized` with the current fields. |

## Blockchain / Chain

Os índices `{i}` em IDs começam em zero. O rótulo de cada cartão usa o número do bloco.

| Rótulo e seletor | Ação | PT-BR | EN | Resultado a observar / What to watch |
| --- | --- | --- | --- | --- |
| Minerar em cascata · `#rea-chain-mine-all` | change | Minere a partir do primeiro bloco inválido, ou do primeiro bloco se todos estiverem válidos, até o fim da cadeia. | Mine from the first invalid block, or from the first block if all are valid, through the end of the chain. | Os elos **Prévio → Hash** e a contagem de blocos válidos são recompostos. / Previous-hash links and the valid-block count recover. |
| Adicionar bloco · `#rea-chain-add-block` | create | Anexe e tente minerar um bloco de exemplo no fim da cadeia, até o limite de oito blocos. | Append and try to mine a sample block at the end of the chain, up to eight blocks. | Aparece um cartão numerado com o hash anterior e o total de blocos aumenta. / A numbered card appears with a previous hash, and the block count increases. |
| Remover último bloco · `#rea-chain-remove-last` | delete | Retire o bloco final, mantendo ao menos um. | Remove the final block, leaving at least one. | O bloco anterior vira o topo. / The previous block becomes the tip. |
| Desfazer remoção · `#rea-chain-undo-remove` | restore | Reponha o bloco removido por último com seus dados e nonce. | Restore the block most recently removed with its data and nonce. | O cartão volta e os elos são recalculados. / The card returns and the links are recalculated. |
| Restaurar 5 blocos · `#rea-chain-reset` | restore | Reponha os cinco blocos de origem e descarte os blocos adicionados. | Restore the five starting blocks and discard appended blocks. | O total volta a cinco e os dados, nonces e hashes voltam ao exemplo. / The count returns to five and the data, nonces and hashes reset. |
| Conferir hashes · `#rea-chain-check` | check | Confira os hashes, os elos e a Prova de Trabalho. | Check the hashes, links and proof of work. | O aviso indica se a cadeia está válida e onde começa a quebra. / The notice reports whether the chain is valid and where it first breaks. |
| Nonce · `#chain-nonce-{i}` | change | Teste outro nonce no cartão selecionado. | Try a different nonce on the selected block. | Mudam o hash do bloco e o campo **Prévio** do próximo. Selos seguintes podem ficar quebrados. / The block hash and the next block’s previous-hash value change. Later badges may show broken proof. |
| Dados · `#chain-data-{i}` | change | Mude o texto de um bloco e reavalie a cadeia. | Change a block’s payload and re-evaluate the chain. | Alterações cedo na cadeia normalmente invalidam mais blocos seguintes. / Edits early in the chain usually invalidate more blocks after them. |
| Minerar #N · `#rea-chain-track [data-role="mine-one"]` | change | Procure um nonce válido para o bloco desse cartão. | Find a valid nonce for this card’s block. | O cartão escolhido recupera a prova. Os seguintes podem continuar quebrados até outra mineração. / The selected card regains its proof. Later cards can remain broken until re-mined. |
| Adulterar dados · `#rea-chain-track [data-role="tamper-data"]` | change | Mude o texto de exemplo neste cartão. | Change the sample text on this card. | A Prova de Trabalho deste bloco e dos seguintes pode ficar inválida. / This block’s proof of work and that of later blocks may become invalid. |

## Rede distribuída, Tokens e Coinbase / Distributed Network, Tokens, and Coinbase

Estas três bancadas usam o mesmo editor de nós. As abas A, B e C são botões com navegação por setas, Home e End. Os detalhes abaixo da tabela pertencem a modos específicos.

| Rótulo e seletor | Ação | PT-BR | EN | Resultado a observar / What to watch |
| --- | --- | --- | --- | --- |
| Peer A, B ou C · `#net-peer-tab-0`, `#net-peer-tab-1`, `#net-peer-tab-2` | check | Selecione a cópia que quer comparar ou editar. | Select the copy to compare or edit. | A aba fica selecionada, os cartões mostram a cópia daquele nó e Coinbase mostra os saldos dele. / The tab becomes selected, cards show that peer’s copy, and Coinbase shows its balances. |
| Minerar cadeia deste Peer · `#net-mine-peer` | change | Refaz em cascata a Prova de Trabalho da cadeia do nó selecionado. | Re-mine the selected peer’s chain from its first block. | A validade local pode voltar e o selo ainda pode indicar **Fork isolado** se o hash final divergir da maioria. / Local validity can recover while the badge still shows an isolated fork when the tip differs from the majority. |
| Sincronizar pelo Consenso · `#net-sync-consensus` | restore | Copie a cadeia de um nó da maioria para os nós divergentes quando houver maioria válida. | Copy a majority peer’s chain to divergent peers when a valid majority exists. | Os hashes de topo se alinham e o contador pode chegar a 3/3. Sem maioria, a ação não altera as cópias. / Tip hashes align and the count can reach 3/3. Without a majority, the action leaves the copies as they are. |
| Restaurar rede · `#net-reset-all` | restore | Reponha os dados iniciais dos três nós, incluindo transações e recompensas do exemplo. | Restore all three example peers, including their seeded transfers and rewards. | Cadeias e selos voltam ao estado original. Em Coinbase, os saldos também são recalculados. / Chains and badges return to their original state. Coinbase also recalculates balances. |
| Nonce · `#net-nonce-{i}` | change | Teste outro nonce no bloco da cópia ativa. | Try a different nonce for a block in the active copy. | O hash do bloco e o topo do nó podem divergir dos outros dois. / The block hash and that peer’s tip may diverge from the other two. |
| Minerar #N · `#net-chain-track [data-role="mine-one"]` | change | Refaça a prova de um único bloco do nó selecionado. | Re-mine one block in the selected peer. | Compare o selo do cartão, os blocos posteriores e o consenso. Em Coinbase, a validação de saldo ainda se aplica. / Compare the card badge, later blocks, and consensus. Coinbase still checks balances. |

### Somente Rede distribuída / Distributed Network only

| Rótulo e seletor | Ação | PT-BR | EN | Resultado a observar / What to watch |
| --- | --- | --- | --- | --- |
| Dados do bloco · `#net-data-{i}` | change | Edite um registro apenas na cópia do nó ativo. | Edit a record in the active peer’s copy. | O bloco pode mostrar **PoW Quebrada** e o painel permite comparar o topo deste nó com os demais. / The block may show broken proof, and the summary lets you compare this peer’s tip with the others. |
| Adicionar nó · `#net-add-peer` | create | Crie um nó a partir da cópia selecionada, até cinco nós. | Create a peer from the selected copy, up to five peers. | A aba e o cartão aparecem, e a maioria é recalculada. / A tab and card appear, and the majority is recalculated. |
| Remover nó selecionado · `#net-remove-peer` | delete | Retire o nó selecionado, mantendo ao menos três. | Remove the selected peer, leaving at least three. | A quantidade de votos para maioria pode mudar. / The votes needed for a majority may change. |
| Desfazer remoção do nó · `#net-undo-peer` | restore | Reponha o nó removido por último com seus blocos editados. | Restore the peer most recently removed with its edited blocks. | O nó recupera a posição anterior. / The peer returns to its former position. |

### Tokens e Coinbase / Tokens and Coinbase

Os controles da linha aparecem em `.tx-row` depois que o bloco contém uma transferência. Os seletores de participante listam nomes fictícios.

| Rótulo e seletor | Ação | PT-BR | EN | Resultado a observar / What to watch |
| --- | --- | --- | --- | --- |
| + Nova Tx · `[data-role="tx-add"]` | create | Acrescente uma transferência fictícia de 5,00 ao bloco ativo. | Add a fictional transfer of 5.00 to the current block. | A contagem aumenta e aparece uma linha com valor, remetente e destinatário. O hash muda. / The count increases and a row appears with amount, sender, and recipient. The hash changes. |
| Valor fictício da transferência · `[data-role="tx-amount"]` | change | Ajuste o valor simulado transferido. | Adjust the simulated amount transferred. | Compare hash e validade do bloco. Coinbase também verifica se o valor supera o saldo disponível. / Compare the hash and validity. Coinbase also checks whether the amount exceeds available funds. |
| Remetente fictício · `[data-role="tx-from"]` | change | Escolha de qual participante sairá o valor. | Choose which participant sends the amount. | O registro e o hash mudam. Em Coinbase, o remetente escolhido tem seu saldo verificado. / The record and hash change. Coinbase checks the selected sender’s balance. |
| Destinatário fictício · `[data-role="tx-to"]` | change | Escolha o participante que recebe a transferência. | Choose the participant who receives the transfer. | O registro e o hash mudam. Em Coinbase, compare o saldo calculado dos destinatários. / The record and hash change. In Coinbase, compare the calculated balances of the recipients. |
| × / Remover transação · `[data-role="tx-remove"]` | delete | Remova essa transferência apenas do bloco e da cópia ativos. | Remove that transfer from the current block in the active peer’s copy. | A linha some, a contagem diminui e o hash é recalculado. Coinbase refaz o cálculo dos saldos. / The row disappears, the count drops, and the hash is recalculated. Coinbase recalculates balances. |
| Desfazer remoção · `#net-undo-item` | restore | Reponha a última transferência ou recompensa removida. | Restore the last removed transfer or block reward. | O registro volta à cópia de origem com os valores anteriores. / The item returns to its original peer with the prior values. |

### Somente Coinbase / Coinbase only

Cada bloco pode ter uma recompensa. Os campos de valor e minerador aparecem quando existe uma transação coinbase.

| Rótulo e seletor | Ação | PT-BR | EN | Resultado a observar / What to watch |
| --- | --- | --- | --- | --- |
| Valor fictício da recompensa · `[data-role="cb-amount"]` | change | Ajuste quanto a recompensa do bloco credita ao minerador fictício. | Adjust how much the block reward credits to the simulated miner. | Mudam o hash, os saldos acumulados e possivelmente o selo de solvência. / The hash, cumulative balances, and possibly the solvency badge change. |
| Minerador fictício · `[data-role="cb-to"]` | change | Escolha quem recebe a recompensa do bloco. | Choose who receives the block reward. | O crédito muda de carteira. Transferências seguintes podem ter saldo insuficiente. / The credit moves to another wallet. Later transfers may have insufficient funds. |
| Adicionar recompensa · `[data-role="cb-add"]` | create | Inclua uma emissão fictícia em um bloco sem recompensa. | Add a fictional reward to a block with no reward. | O saldo e o hash mudam. / The balance and hash change. |
| Remover recompensa · `[data-role="cb-remove"]` | delete | Retire a emissão do bloco. | Remove the block reward. | Os saldos são recalculados. Desfazer recupera o valor e a carteira. / Balances recalculate. Undo restores the amount and wallet. |

## Controles comuns / Shared controls

| Rótulo e seletor | Ação | PT-BR | EN | Resultado a observar / What to watch |
| --- | --- | --- | --- | --- |
| Marcar laboratório como concluído / Mark lab as done · `#complete-lab` | check | Registre a conclusão desta bancada no progresso de aprendizagem. | Record completion of this workshop in learning progress. | O botão vira **Concluído** e o cartão no Laboratório atualiza o selo. / The button becomes **Completed** and the Laboratory card badge updates. |
| Próximo laboratório / Next lab · `.activity-next a[href^="#lab-"]` | check | Abra a próxima bancada da sequência. | Open the next workshop in the sequence. | O título muda e a última bancada volta à de Hash. / The title changes and the last workshop leads back to Hash. |
| Avaliações adaptativas / Adaptive assessments · `.activity-next a[href="#avaliacoes"]` | check | Abra as avaliações adaptativas quando estiver autenticado. | Open adaptive assessments when signed in. | A rota muda para `#avaliacoes` e mostra a tela completa de avaliações. / The route changes to `#avaliacoes` and shows the full assessments screen. |
| Obra original · `.lab-source a[href^="https://andersbrownworth.com/"]` | check | Consulte a demonstração de origem da bancada. | View the demonstration that inspired the workshop. | Abre o simulador original em outra aba. / The original simulator opens in a new tab. |
| Licença MIT · `.lab-source a[href$="/LICENSE"]` | check | Consulte os termos da obra original. | View the original work’s license terms. | A licença abre em outra aba. / The license opens in a new tab. |

**Indicadores somente de leitura / Read-only indicators.** Hashes, entradas JSON serializadas, campo **Prévio**, saldos, selos de validade e testes práticos são saídas do simulador. A lista de testes práticos, quando disponível, se atualiza após ações que cumprem as condições. As barras horizontais permitem alcançar cartões fora da área visível.

## Itens principais / Primary items

| Bancada | Criação, alteração e exclusão/restauração |
| --- | --- |
| Hash SHA-256 | Edite ou limpe a mensagem e restaure o texto da referência guardada. / Edit or clear the message and restore text from the saved reference. |
| Bloco e mineração | Edite número, nonce, dados e dificuldade e restaure o bloco de exemplo. / Edit the number, nonce, data, and difficulty and restore the example block. |
| Blockchain | Adicione, edite, remova o último bloco e desfaça a remoção. / Add and edit blocks, remove the final block, and undo the removal. |
| Rede distribuída | Adicione ou remova nós em uma rede de três a cinco. Edite os blocos, desfaça a remoção ou restaure a rede. / Add or remove peers in a network of three to five. Edit blocks, undo a peer removal, or reset the network. |
| Tokens | Adicione, edite, remova e reponha transferências fictícias. / Add, edit, remove, and restore fictional transfers. |
| Coinbase | Faça as mesmas ações com transferências e com a recompensa de cada bloco. / Use the same actions for transfers and each block's reward. |
