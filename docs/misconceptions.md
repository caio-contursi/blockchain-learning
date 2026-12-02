# Catálogo de conceitos equivocados

Use o ID da hipótese representada pela alternativa incorreta. Uma escolha fornece um indício para recomendar prática. Preserve os IDs da V3 listados aqui ao revisar itens existentes e use-os também em outros tópicos quando a mesma hipótese se aplicar. Para um distrator legado com ID fora deste catálogo, revise o texto e associe-o a uma hipótese documentada. Consulte os [controles das bancadas](lab-controls.md).

## Hash SHA-256 (`hash`)

| ID | O que a pessoa acredita | Prática na bancada Hash SHA-256 |
| --- | --- | --- |
| `EMPTY_INPUT_NULL` | Uma entrada vazia produz uma saída vazia. | Teste a entrada vazia e leia o digest. |
| `NONDETERMINISTIC_MYTH` | Os mesmos bytes podem produzir um digest diferente em cada cálculo. | Guarde uma referência, altere a entrada e restaure o texto salvo. |
| `VARIABLE_LENGTH_MYTH` | A quantidade de bytes na entrada altera o comprimento do digest. | Compare a saída para entradas com comprimentos diferentes. |
| `AVALANCHE_LINEAR` | Editar um caractere muda apenas a posição correspondente no digest. | Altere um caractere e leia o contador de bits diferentes. |
| `ENCRYPTION_VS_HASH_CONFUSION` | O digest contém o texto cifrado e uma chave permite recuperá-lo. | Compare os digests de entradas longas e curtas à luz do tamanho fixo da saída. |
| `HEX_BIT_SIZE_ERROR` | Um dígito hexadecimal representa uma quantidade de bits diferente de quatro. | Relacione os 64 dígitos exibidos aos 256 bits do digest. |
| `HASH_EQUAL_DIGEST_PROVES_IDENTITY` | Digests iguais provam que as entradas são idênticas, mesmo que os bytes ainda não tenham sido comparados. | Use a referência da bancada para comparar a mensagem e o digest como evidências distintas. |

## Bloco e mineração (`block`)

| ID | O que a pessoa acredita | Prática na bancada Bloco e mineração |
| --- | --- | --- |
| `ZERO_NONCE_MYTH` | Só é possível atender ao alvo de prova com nonce zero. | Minere e compare a validade do nonce encontrado e do nonce zero. |
| `NONCE_REVERTS_DATA_MYTH` | Minerar corrige os dados do bloco voltando ao texto anterior. | Edite os dados, minere e compare os dados e o nonce antes e depois. |
| `DIFFICULTY_BYPASS_MYTH` | O minerador reduz a dificuldade até aceitar o hash. | Minere com a dificuldade selecionada e confira o prefixo obtido. |
| `LINEAR_DIFFICULTY_ERROR` | Exigir mais um zero hexadecimal acrescenta uma quantidade fixa ao trabalho esperado. | Compare chances por tentativa para metas de dois, três e quatro zeros. |
| `VERIFICATION_REPLAY_ERROR` | É preciso repetir toda a busca para verificar o nonce encontrado. | Digite o nonce já minerado e observe a validação imediata. |
| `INDEX_EXCLUDED_ERROR` | O número do bloco é um rótulo e fica fora da entrada de hash. | Altere apenas o número e compare o JSON serializado e o digest. |
| `BLOCK_POW_PREFIX_IGNORED` | Zeros em qualquer parte do hash satisfazem a exigência de zeros iniciais. | Compare o começo do digest com a meta de dificuldade da bancada. |

## Blockchain (`chain`)

| ID | O que a pessoa acredita | Prática na bancada Blockchain |
| --- | --- | --- |
| `REVERSE_POINTER_ERROR` | Cada bloco contém o hash do bloco seguinte. | Compare o campo **Prévio** do bloco 3 com o hash do bloco 2. |
| `NO_HASH_LINK_ERROR` | A numeração dos cartões é o único vínculo entre os blocos. | Confira os elos **Prévio → Hash** entre cartões consecutivos. |
| `ISOLATED_TAMPER_ERROR` | Editar um bloco deixa inalterados todos os blocos subsequentes. | Edite um bloco intermediário e compare os hashes e os selos seguintes. |
| `BACKWARD_CASCADE_ERROR` | A mudança de hash afeta também os blocos que vêm antes do que foi editado. | Edite o bloco 2 e confira o hash e o selo do bloco 1. |
| `CASCADE_AUTO_HEAL_MYTH` | Minerar um único bloco recompõe automaticamente a prova de toda a cadeia. | Após editar o bloco 2, compare a mineração individual com a mineração em cascata. |
| `CONSTANT_REWRITE_COST_ERROR` | O trabalho esperado para recompor a cadeia é o mesmo em qualquer posição. | Conte quantos blocos precisam de nova prova ao editar o segundo ou o último. |
| `CHAIN_EQUAL_LENGTH_SAME_HASH` | Substituir dados por outros com o mesmo comprimento mantém o hash do bloco. | Troque um caractere sem alterar o comprimento e compare o digest e o elo seguinte. |

## Rede distribuída (`distributed`)

| ID | O que a pessoa acredita | Prática na bancada Rede distribuída |
| --- | --- | --- |
| `FIRST_BLOCK_ONLY_ERROR` | Dois nós com o mesmo primeiro bloco têm necessariamente históricos iguais. | Altere um bloco posterior em um nó e compare o primeiro bloco e os hashes de topo. |
| `GLOBAL_CORRUPTION_MYTH` | Editar os dados de um nó altera na hora todas as cópias. | Faça uma edição em um nó e abra as abas dos demais. |
| `CONSENSUS_LOCAL_POW_SUFFICIENT_ERROR` | Uma cadeia local com PoW válida já faz parte do consenso. | Minere uma cadeia divergente e compare seu selo local com o selo de consenso. |
| `HASH_CONVERGENCE_MYTH` | Cadeias com dados diferentes voltam ao mesmo hash de topo só por receberem uma nova prova válida. | Minere o nó divergente e compare o topo com os outros nós. |
| `SINGLE_NODE_MAJORITY_ERROR` | Basta um nó válido para estabelecer maioria mesmo com outros nós ativos. | Compare um, dois e três votos entre cinco nós. |
| `ALPHABETICAL_RULE_MYTH` | Em um empate, o nome do nó decide qual cadeia a bancada sincroniza. | Monte dois grupos de dois nós e tente sincronizar pelo consenso. |

## Tokens (`tokens`)

| ID | O que a pessoa acredita | Prática na bancada Tokens |
| --- | --- | --- |
| `SNAPSHOT_ONLY_ERROR` | O bloco guarda apenas os saldos finais, sem registrar as transferências. | Inspecione as linhas de valor, remetente e destinatário do bloco. |
| `AMOUNT_EXCLUDED_FROM_HASH_ERROR` | O valor de uma transferência fica fora da entrada usada para calcular o hash. | Edite só o valor e compare o digest. |
| `SINGLE_TX_LIMIT_MYTH` | Um bloco só pode conter uma transferência. | Adicione outra transferência e confira quantos registros o bloco contém. |
| `NO_NONCE_IN_TOKENS_MYTH` | Adicionar transferências ao bloco torna o nonce desnecessário para a prova de trabalho. | Mantenha as transferências fixas e compare o hash ao alterar o nonce. |
| `SUM_INVARIANT_HASH_ERROR` | Redistribuir valores entre transferências mantendo a mesma soma total preserva o hash. | Aumente um valor e diminua outro pela mesma quantia. Compare o digest com o original. |
| `TOKENS_PARTICIPANT_EXCLUDED` | Trocar remetente ou destinatário sem mudar o valor mantém a mesma entrada de hash. | Troque somente o destinatário fictício e compare o digest. |
| `TOKENS_ORDER_IGNORED` | Permutar as transferências no mesmo bloco preserva os bytes serializados. | Recrie duas transferências distintas na ordem inversa e compare o digest. |

## Coinbase e saldos (`coinbase`)

| ID | O que a pessoa acredita | Prática na bancada Coinbase e saldos |
| --- | --- | --- |
| `LOAN_MYTH` | A recompensa é um empréstimo que sai do saldo de uma carteira. | Adicione uma recompensa e compare os saldos sem transferências novas. |
| `MISSED_SECOND_COINBASE_ERROR` | Só a primeira recompensa de um minerador entra no saldo acumulado. | Atribua recompensas de dois blocos ao mesmo minerador e compare seu saldo. |
| `ADDED_DEBITS_ERROR` | Uma transferência soma o valor ao saldo de quem envia. | Insira uma transferência fictícia e acompanhe o saldo do remetente. |
| `POW_OVERRIDES_SOLVENCY_ERROR` | Uma prova de trabalho válida elimina a violação por saldo insuficiente. | Crie uma transferência acima do saldo, minere e compare os selos de prova e solvência. |
| `AUTO_MINT_DEFICIT_MYTH` | Uma transferência gera automaticamente as unidades que faltam no saldo do remetente. | Aumente o valor enviado além do saldo disponível e examine o aviso de solvência. |
| `COINBASE_EDIT_HARMLESS_MYTH` | Editar uma recompensa antiga deixa inalterados os saldos e a solvência de todas as transferências seguintes. | Reduza uma recompensa usada para financiar uma transferência posterior e confira o saldo. |
