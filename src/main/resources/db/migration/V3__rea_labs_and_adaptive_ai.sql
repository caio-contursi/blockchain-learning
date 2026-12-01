-- V3__rea_labs_and_adaptive_ai.sql
-- Expansão REA (6 módulos Anders Brownworth + Missões de Bancada) e Motor Adaptativo de IA/Estatística (IRT + BKT + Telemetria)

-- 1. Atualiza e expande os 6 conceitos do Laboratório REA
UPDATE concepts SET
    activity_title = 'Hash SHA-256',
    description = 'Explore determinismo, tamanho fixo de 256 bits e efeito avalanche em tempo real.',
    card_summary = 'Digite qualquer conteúdo, compare hashes e inspecione a mudança de bits e hexadecimais.',
    detail = 'Uma função hash criptográfica transforma qualquer volume de dados em uma impressão digital única de 64 caracteres hexadecimais (256 bits).',
    goal = 'Comprove na bancada o determinismo, o hash vazio e o efeito avalanche do SHA-256.'
WHERE id = 'hash';

UPDATE concepts SET
    activity_title = 'Bloco & Mineração',
    description = 'Entenda número do bloco, nonce, dados e prova de trabalho (Proof-of-Work) com zeros iniciais.',
    card_summary = 'Altere dados de um bloco minerado e execute o minerador PoW para encontrar um hash válido (0000).',
    detail = 'Um bloco combina índice, nonce e dados. Na prova de trabalho (PoW), o minerador testa milhares de nonces até o hash iniciar com quatro zeros (0000).',
    goal = 'Adultere um bloco válido, observe a invalidação vermelha e re-minere o nonce.'
WHERE id = 'block';

UPDATE concepts SET
    activity_title = 'Blockchain (Cadeia)',
    description = 'Analise cinco blocos encadeados pelo hash prévio e o custo em cascata de qualquer adulteração.',
    card_summary = 'Edite um bloco intermediário em uma cadeia de 5 blocos e veja a invalidação propagar até o fim.',
    detail = 'Cada bloco incorpora o hash do bloco anterior (Prévio). Alterar um bloco passado muda seu hash e invalida imediatamente todos os blocos seguintes.',
    goal = 'Provoque uma quebra em cascata no Bloco #2 e recupere a integridade minerando os blocos afetados.'
WHERE id = 'chain';

INSERT INTO concepts (id, title, activity_title, description, card_summary, detail, goal, display_order) VALUES
('distributed', 'Distribuído', 'Rede Distribuída',
 'Compare réplicas da cadeia entre Peer A, Peer B e Peer C e detecte nós adulterados pelo consenso.',
 'Simule uma rede com 3 nós independentes e descubra como a maioria rejeita históricos falsificados.',
 'Em uma rede descentralizada, cada participante (Peer A, B, C) mantém sua cópia da blockchain. O consenso majoritário identifica imediatamente qualquer nó divergente.',
 'Adultere e até re-minere o Peer B sozinho para comprovar que a maioria honesta (Peers A e C) rejeita a fraude.', 4),
('tokens', 'Tokens', 'Tokens & Transferências',
 'Substitua textos livres por transações estruturadas (Valor, De, Para) replicadas entre múltiplos nós.',
 'Inspecione blocos contendo transferências financeiras e verifique a imutabilidade do livro-razão.',
 'No lugar de texto genérico, uma blockchain financeira registra listas de transferências (Tokens) protegidas por prova de trabalho e consenso entre pares.',
 'Teste a alteração de valores de transação em um peer e observe a detecção criptográfica e de rede.', 5),
('coinbase', 'Coinbase', 'Coinbase & Saldos',
 'Rastreie a emissão inicial de moedas por recompensa de bloco e audite saldos contra gasto duplo.',
 'Acompanhe de onde nascem as moedas (transação Coinbase) e valide se cada remetente possui saldo real.',
 'A transação Coinbase cria novas unidades para o minerador de cada bloco, permitindo auditar matematicamente a origem de todos os saldos da rede.',
 'Audite saldos desde o Bloco #1, identifique tentativas de gasto sem fundo e valide emissões Coinbase.', 6);

INSERT INTO concept_prerequisites (concept_id, prerequisite_id) VALUES
('distributed', 'chain'),
('tokens', 'distributed'),
('coinbase', 'tokens');

-- 2. Missões Práticas de Bancada (Testes do Laboratório — 3 por módulo = 18 missões)
CREATE TABLE lab_missions (
    id VARCHAR(64) PRIMARY KEY,
    concept_id VARCHAR(32) NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    mission_order INT NOT NULL,
    title VARCHAR(140) NOT NULL,
    instruction TEXT NOT NULL,
    verification_rule VARCHAR(64) NOT NULL
);

CREATE TABLE session_lab_missions (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES learner_sessions(id) ON DELETE CASCADE,
    mission_id VARCHAR(64) NOT NULL REFERENCES lab_missions(id) ON DELETE CASCADE,
    completed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_session_lab_mission UNIQUE (session_id, mission_id)
);

CREATE INDEX idx_session_lab_missions_session ON session_lab_missions(session_id);

INSERT INTO lab_missions (id, concept_id, mission_order, title, instruction, verification_rule) VALUES
('hash-empty', 'hash', 1, 'Impressão digital do vazio', 'Apague todo o texto de entrada para observar que até uma entrada vazia possui um SHA-256 fixo (iniciado em e3b0c442...).', 'EMPTY_HASH'),
('hash-avalanche', 'hash', 2, 'Efeito avalanche comprovado', 'Guarde um hash de referência, altere apenas 1 caractere e confira uma mudança em pelo menos 20 posições hexadecimais.', 'AVALANCHE_DIFF'),
('hash-determinism', 'hash', 3, 'Determinismo exato', 'Após editar a entrada, restaure exatamente o texto da referência e confirme 0 diferenças entre os hashes.', 'DETERMINISM_MATCH'),

('block-tamper', 'block', 1, 'Quebra da Prova de Trabalho', 'Altere o texto de Dados ou o Nonce de um bloco válido para ver o cartão ficar vermelho (hash sem 0000).', 'BLOCK_TAMPERED'),
('block-mine', 'block', 2, 'Mineração PoW concluída', 'Com dados preenchidos no bloco, clique em "Minerar" para encontrar um Nonce cujo hash comece com 0000.', 'BLOCK_MINED'),
('block-difficulty', 'block', 3, 'Experimento de dificuldade', 'Altere o seletor de dificuldade (ex.: 3 ou 4 zeros) e minere novamente observando a variação de tentativas.', 'BLOCK_DIFFICULTY_TESTED'),

('chain-cascade', 'chain', 1, 'Efeito dominó na cadeia', 'Edite os dados do Bloco #2 e observe os Blocos #2 a #5 ficarem inválidos enquanto o #1 permanece íntegro.', 'CHAIN_CASCADE'),
('chain-partial-mine', 'chain', 2, 'Reparo parcial insuficiente', 'Após adulterar um bloco anterior, minere apenas ele e verifique que os blocos seguintes continuam vermelhos.', 'CHAIN_PARTIAL_MINE'),
('chain-full-valid', 'chain', 3, 'Cadeia 100% íntegra após edição', 'Re-minere os blocos pendentes (ou use Minerar em cascata) até todos os blocos com dados editados ficarem verdes.', 'CHAIN_REPAIRED'),

('dist-tamper-peer', 'distributed', 1, 'Corrupção isolada de nó', 'Adultere um bloco no Peer B e observe o alerta de divergência contra o consenso majoritário (Peer A e Peer C).', 'DIST_PEER_DIVERGED'),
('dist-remine-attack', 'distributed', 2, 'Ataque solitário rejeitado', 'Re-minere a cadeia adulterada do Peer B: mesmo verde localmente, veja que seu hash final ainda diverge da maioria 2/3.', 'DIST_ATTACK_REJECTED'),
('dist-sync-consensus', 'distributed', 3, 'Reconciliação por consenso', 'Use "Sincronizar pelo Consenso" para restaurar o nó divergente a partir da maioria honesta.', 'DIST_SYNCED'),

('tokens-tamper-tx', 'tokens', 1, 'Fraude em transferência detectada', 'Altere o valor em R$ de uma transação histórica no Peer A e observe a invalidação imediata da cadeia desse nó.', 'TOKENS_TX_TAMPERED'),
('tokens-add-tx', 'tokens', 2, 'Inclusão e mineração de transação', 'Adicione uma nova linha de transferência em um bloco e minere a cadeia do peer para selar o registro.', 'TOKENS_TX_MINED'),
('tokens-peer-audit', 'tokens', 3, 'Auditoria entre pares de Tokens', 'Compare os hashes dos três peers após uma alteração ou sincronize os livros-razão.', 'TOKENS_CONSENSUS_CHECK'),

('coinbase-trace', 'coinbase', 1, 'Inspeção de emissão Coinbase', 'Inspecione a tabela de saldos auditados e altere o valor ou destinatário de uma Coinbase para ver o impacto nos saldos.', 'COINBASE_EDITED'),
('coinbase-overspend', 'coinbase', 2, 'Detecção de gasto sem saldo', 'Aumente uma transferência acima do saldo acumulado do remetente para acionar o alerta contábil de saldo insuficiente.', 'COINBASE_OVERSPEND'),
('coinbase-valid-ledger', 'coinbase', 3, 'Livro-razão íntegro e solvência válida', 'Mantenha (ou restaure/minere) um peer com PoW válido em todos os blocos e zero alertas de saldo negativo.', 'COINBASE_SOLVENT_MINED');

-- 3. Banco de Questões Multinível (Níveis 1 a 5) com Parâmetros IRT e Taxonomia de Erros
CREATE TABLE adaptive_questions (
    id VARCHAR(80) PRIMARY KEY,
    concept_id VARCHAR(32) NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    difficulty_level INT NOT NULL CHECK (difficulty_level BETWEEN 1 AND 5),
    discrimination_a DOUBLE PRECISION NOT NULL,
    difficulty_b DOUBLE PRECISION NOT NULL,
    is_diagnostic BOOLEAN NOT NULL DEFAULT FALSE,
    prompt TEXT NOT NULL,
    option_0 TEXT NOT NULL,
    option_1 TEXT NOT NULL,
    option_2 TEXT NOT NULL,
    option_3 TEXT NOT NULL,
    correct_index INT NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
    error_tag_0 VARCHAR(64),
    error_tag_1 VARCHAR(64),
    error_tag_2 VARCHAR(64),
    error_tag_3 VARCHAR(64),
    explanation TEXT NOT NULL,
    remediation_tip TEXT NOT NULL
);

CREATE INDEX idx_adaptive_questions_concept_level ON adaptive_questions(concept_id, difficulty_level);
CREATE INDEX idx_adaptive_questions_diagnostic ON adaptive_questions(is_diagnostic);

-- 4. Estado Estatístico de Maestria por Conceito (IRT Theta + BKT + Nível Desbloqueado)
CREATE TABLE learner_concept_mastery (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES learner_sessions(id) ON DELETE CASCADE,
    concept_id VARCHAR(32) NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    theta DOUBLE PRECISION NOT NULL DEFAULT -0.5,
    mastery_prob DOUBLE PRECISION NOT NULL DEFAULT 0.25,
    unlocked_level INT NOT NULL DEFAULT 1 CHECK (unlocked_level BETWEEN 1 AND 5),
    attempts_count INT NOT NULL DEFAULT 0,
    correct_count INT NOT NULL DEFAULT 0,
    avg_response_time_ms BIGINT NOT NULL DEFAULT 0,
    avg_option_switches DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    current_streak INT NOT NULL DEFAULT 0,
    dominant_error_tag VARCHAR(64),
    last_behavior_profile VARCHAR(48) NOT NULL DEFAULT 'EM_DIAGNOSTICO',
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_learner_concept_mastery UNIQUE (session_id, concept_id)
);

CREATE INDEX idx_concept_mastery_session ON learner_concept_mastery(session_id);

-- 5. Execuções de Avaliação (Diagnóstico e Progressão de Nível) e Telemetria Fina por Questão
CREATE TABLE assessment_runs (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES learner_sessions(id) ON DELETE CASCADE,
    assessment_type VARCHAR(24) NOT NULL CHECK (assessment_type IN ('DIAGNOSTIC', 'LEVEL_PROGRESSION')),
    target_level INT NOT NULL CHECK (target_level BETWEEN 1 AND 5),
    focus_concept VARCHAR(32),
    status VARCHAR(20) NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
    questions_json TEXT NOT NULL,
    total_questions INT NOT NULL,
    answered_count INT NOT NULL DEFAULT 0,
    correct_count INT NOT NULL DEFAULT 0,
    score_percent INT NOT NULL DEFAULT 0,
    level_before INT NOT NULL DEFAULT 1,
    level_after INT NOT NULL DEFAULT 1,
    behavior_profile VARCHAR(48),
    ai_diagnosis TEXT,
    next_step_recommendation TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_assessment_runs_session ON assessment_runs(session_id, created_at DESC);

CREATE TABLE assessment_item_telemetry (
    id BIGSERIAL PRIMARY KEY,
    run_id UUID NOT NULL REFERENCES assessment_runs(id) ON DELETE CASCADE,
    session_id UUID NOT NULL REFERENCES learner_sessions(id) ON DELETE CASCADE,
    question_id VARCHAR(80) NOT NULL,
    concept_id VARCHAR(32) NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    difficulty_level INT NOT NULL,
    selected_option INT NOT NULL CHECK (selected_option BETWEEN 0 AND 3),
    correct_index INT NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
    is_correct BOOLEAN NOT NULL,
    response_time_ms BIGINT NOT NULL,
    option_switches INT NOT NULL DEFAULT 0,
    confidence_level VARCHAR(16) NOT NULL DEFAULT 'MEDIUM',
    detected_error_tag VARCHAR(64),
    behavior_flag VARCHAR(48) NOT NULL,
    theta_before DOUBLE PRECISION NOT NULL,
    theta_after DOUBLE PRECISION NOT NULL,
    mastery_after DOUBLE PRECISION NOT NULL,
    answered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_run_question_telemetry UNIQUE (run_id, question_id)
);

CREATE INDEX idx_item_telemetry_session ON assessment_item_telemetry(session_id, answered_at DESC);

-- 6. Popula o Banco Multinível (30 questões curadas Níveis 1 a 5 cobrindo todos os 6 conceitos + gerador dinâmico em Java para Níveis 3–5)

-- ==================== CONCEITO 1: HASH ====================
INSERT INTO adaptive_questions VALUES
('aq-hash-l1', 'hash', 1, 1.1, -1.4, TRUE,
 'No laboratório de Hash SHA-256, o que acontece quando você deixa o campo "Dados" completamente vazio?',
 'A função gera normalmente um hash fixo de 64 caracteres hexadecimais (e3b0c442...).',
 'O hash fica em branco porque não há bytes para processar.',
 'O algoritmo retorna um código aleatório diferente a cada segundo.',
 'O hash encurta para apenas 8 caracteres.',
 0, NULL, 'EMPTY_INPUT_NULL', 'NONDETERMINISTIC_MYTH', 'VARIABLE_LENGTH_MYTH',
 'Mesmo a entrada vazia ("") possui um digest SHA-256 determinístico de 256 bits (64 hexadecimais): e3b0c44298fc1c14...',
 'Vá ao menu Hash SHA-256, apague todo o texto e observe o hash gerado imediatamente.'),

('aq-hash-l2', 'hash', 2, 1.2, -0.6, FALSE,
 'Ao trocar apenas uma letra maiúscula por minúscula ("Bloco" → "bloco") na entrada do SHA-256, qual comportamento caracteriza o efeito avalanche?',
 'Apenas o primeiro caractere hexadecimal do hash é alterado.',
 'Cerca de metade dos bits (e dezenas de posições hexadecimais) mudam de forma imprevisível, mantendo 64 caracteres.',
 'O hash permanece idêntico porque o significado da palavra não mudou.',
 'O comprimento do hash dobra para registrar a diferença de caixa.',
 1, 'AVALANCHE_LINEAR', NULL, 'CASE_INSENSITIVE_MYTH', 'VARIABLE_LENGTH_MYTH',
 'Pequenas mudanças de 1 bit na entrada propagam alterações em aproximadamente 50% dos 256 bits de saída, sem alterar o tamanho fixo.',
 'Compare duas palavras diferindo apenas em maiúscula/minúscula no painel de comparação de bits do laboratório Hash.'),

('aq-hash-l3', 'hash', 3, 1.35, 0.2, FALSE,
 'Por que dizemos que o SHA-256 é uma função unidirecional (resistente à pré-imagem) no contexto da blockchain?',
 'Porque só aceita números inteiros positivos como entrada.',
 'Porque dado apenas um hash de 64 caracteres, é computacionalmente inviável deduzir o texto original sem testar entradas por força bruta.',
 'Porque impede que duas pessoas calculem o mesmo hash em computadores distintos.',
 'Porque criptografa o texto com uma senha reversível guardada no bloco.',
 1, 'TYPE_RESTRICTION_MYTH', NULL, 'NONDETERMINISTIC_MYTH', 'ENCRYPTION_VS_HASH_CONFUSION',
 'Hash não é criptografia reversível: não existe "chave de descriptografia" capaz de reconstruir os dados originais a partir dos 256 bits.',
 'Teste entradas longas e curtas no laboratório Hash e observe que ambas produzem resumos irreversíveis de 64 hexadecimais.'),

('aq-hash-l4', 'hash', 4, 1.5, 1.0, FALSE,
 'Um sistema armazena o hash SHA-256 em formato hexadecimal. Quantos bits de informação cada caractere hexadecimal representa e qual o espaço total de saídas possíveis?',
 'Cada caractere representa 8 bits, totalizando 512 bits (2^512 saídas).',
 'Cada caractere representa 4 bits (16 valores: 0–f), totalizando 256 bits (2^256 saídas possíveis).',
 'Cada caractere representa 2 bits, totalizando 128 bits.',
 'Cada caractere representa 1 byte decimal, totalizando 640 bits.',
 1, 'HEX_BIT_SIZE_ERROR', NULL, 'HEX_BIT_SIZE_ERROR', 'HEX_DECIMAL_CONFUSION',
 'Como 16 = 2^4, cada dígito hexadecimal codifica exatamente 4 bits. Logo, 64 dígitos × 4 bits = 256 bits (2^256 combinações).',
 'Observe o contador de 256 bits vs 64 caracteres hexadecimais no inspetor de avalanche do menu Hash.'),

('aq-hash-l5', 'hash', 5, 1.65, 1.8, FALSE,
 'Se dois arquivos distintos hipoteticamente produzissem exatamente o mesmo digest SHA-256, como a literatura criptográfica denomina esse evento e qual propriedade seria violada?',
 'Efeito avalanche; violaria o determinismo da função.',
 'Colisão criptográfica; violaria a resistência a colisões, permitindo substituir um conteúdo sem alterar a assinatura do bloco.',
 'Bifurcação (fork); violaria apenas a velocidade de rede.',
 'Subfluxo de nonce; faria o hash ficar com menos de 64 caracteres.',
 1, 'AVALANCHE_TERMINOLOGY_ERROR', NULL, 'FORK_CONFUSION', 'VARIABLE_LENGTH_MYTH',
 'Encontrar X ≠ Y com H(X) = H(Y) chama-se colisão. No SHA-256, a probabilidade por tentativa aleatória é de ~1 em 2^128 pelo paradoxo do aniversário, tornando colisões práticas inviáveis.',
 'Revise como toda a integridade de um bloco depende da unicidade prática do SHA-256.'),

-- ==================== CONCEITO 2: BLOCK & POW ====================
('aq-block-l1', 'block', 1, 1.1, -1.3, TRUE,
 'Na demonstração de Bloco com Prova de Trabalho (PoW), o que torna um bloco visualmente válido (verde)?',
 'Ter o campo de Dados vazio.',
 'Seu hash SHA-256 começar com a quantidade exigida de zeros iniciais (por padrão, "0000").',
 'Ter um Nonce igual a zero.',
 'Usar um número de bloco maior que 100.',
 1, 'EMPTY_DATA_REQUIRED_MYTH', NULL, 'ZERO_NONCE_MYTH', 'BLOCK_NUMBER_MYTH',
 'A regra de Prova de Trabalho exige que o hash resultante da combinação (Bloco + Nonce + Dados) atinja o alvo de dificuldade, como iniciar por "0000".',
 'Abra o menu Bloco & Mineração, edite os dados e clique em Minerar para observar o hash começando com 0000.'),

('aq-block-l2', 'block', 2, 1.25, -0.5, FALSE,
 'Qual é o papel exato do campo "Nonce" quando você clica no botão "Minerar" em um bloco inválido?',
 'Apagar os dados adulterados para restaurar o texto antigo.',
 'Variar numericamente a entrada do SHA-256 (0, 1, 2, ...) sem alterar os dados do bloco até achar um hash com os zeros exigidos.',
 'Criptografar o nome do autor do bloco.',
 'Reduzir automaticamente a dificuldade da rede para zero.',
 1, 'NONCE_REVERTS_DATA_MYTH', NULL, 'ENCRYPTION_VS_HASH_CONFUSION', 'DIFFICULTY_BYPASS_MYTH',
 'Como os dados e o índice do bloco precisam ser preservados, o minerador altera o Nonce repetidamente até que o SHA-256 satisfaça a meta de zeros iniciais.',
 'No laboratório de Bloco, veja o contador de tentativas e o Nonce encontrado após clicar em Minerar.'),

('aq-block-l3', 'block', 3, 1.4, 0.3, FALSE,
 'Em hexadecimal, cada zero inicial exigido no hash divide por 16 a chance de acerto em uma tentativa aleatória. Ao aumentar a dificuldade de 3 zeros ("000") para 4 zeros ("0000"), o número médio de tentativas:',
 'Aumenta em apenas 1 tentativa.',
 'Multiplica-se por 16 (passando de ~4.096 para ~65.536 tentativas em média).',
 'Dobra (passando de ~4.096 para ~8.192 tentativas).',
 'Diminui, pois mais zeros comprimem o cálculo.',
 1, 'LINEAR_DIFFICULTY_ERROR', NULL, 'BINARY_VS_HEX_FACTOR_ERROR', 'INVERSE_DIFFICULTY_ERROR',
 'Cada caractere hexadecimal tem 16 possibilidades (0–f). Exigir mais um "0" hexadecimal multiplica a dificuldade média por 16 (ou 2^4).',
 'Use o seletor de dificuldade (1 a 4 zeros) no menu Bloco & Mineração e compare a ordem de grandeza das tentativas.'),

('aq-block-l4', 'block', 4, 1.55, 1.1, FALSE,
 'Por que a Prova de Trabalho é classificada como "assimétrica" (difícil de produzir, mas trivial de verificar)?',
 'Porque o minerador usa SHA-512 e o verificador usa MD5.',
 'Porque encontrar o Nonce exige dezenas de milhares de hashes por tentativa e erro, mas qualquer nó valida o bloco executando apenas 1 único cálculo SHA-256 com o Nonce informado.',
 'Porque apenas o criador do bloco conhece o algoritmo de verificação.',
 'Porque verificar o bloco exige refazer todas as tentativas desde o Nonce 0.',
 1, 'ALGORITHM_MISMATCH_MYTH', NULL, 'SECRET_ALGORITHM_MYTH', 'VERIFICATION_REPLAY_ERROR',
 'Basta aplicar uma única vez SHA-256(Bloco, Nonce_encontrado, Dados) e checar se o resultado começa com "0000": custo O(1) para validar contra custo exponencial na dificuldade para minerar.',
 'Digite manualmente o Nonce minerado no laboratório de Bloco e note que a validação ocorre instantaneamente em 1 hash.'),

('aq-block-l5', 'block', 5, 1.7, 1.85, FALSE,
 'Um bloco #1 com Dados = "Contrato A" foi minerado com Nonce = 48210 gerando hash "0000a9...". Se alterarmos apenas o número do bloco de #1 para #2 mantendo Dados = "Contrato A" e Nonce = 48210, o que ocorre?',
 'O bloco continua válido (verde), pois o número do bloco é apenas um rótulo visual fora do hash.',
 'O hash muda completamente e quase certamente perde o prefixo "0000" (probabilidade de 65.535/65.536 de invalidar), exigindo nova mineração.',
 'O Nonce ajusta-se sozinho somando +1 para compensar o índice.',
 'O hash mantém os quatro zeros iniciais e muda apenas os quatro últimos caracteres.',
 1, 'INDEX_EXCLUDED_ERROR', NULL, 'AUTO_NONCE_MYTH', 'PARTIAL_HASH_CHANGE_MYTH',
 'O índice do bloco compõe a string canônica serializada antes do SHA-256; alterá-lo aciona o efeito avalanche sobre todo o digest.',
 'Altere o campo Bloco # no menu Bloco & Mineração sem mexer nos Dados e comprove a perda imediata da validade PoW.'),

-- ==================== CONCEITO 3: BLOCKCHAIN (CADEIA) ====================
('aq-chain-l1', 'chain', 1, 1.1, -1.2, TRUE,
 'Em uma cadeia de 5 blocos minerados (#1 a #5), qual informação conecta criptograficamente o Bloco #3 ao Bloco #2?',
 'O Bloco #3 armazena no campo "Prévio" exatamente o hash SHA-256 atual do Bloco #2.',
 'Os dois blocos compartilham obrigatoriamente o mesmo Nonce.',
 'O Bloco #2 guarda o hash futuro do Bloco #3.',
 'Apenas a ordem numérica 2 e 3, sem vínculo nos hashes.',
 0, NULL, 'SHARED_NONCE_MYTH', 'REVERSE_POINTER_ERROR', 'NO_HASH_LINK_ERROR',
 'Cada bloco contém o hash do bloco imediatamente anterior em seu cabeçalho ("Prévio"), formando uma cadeia ordenada à prova de adulteração.',
 'No menu Blockchain, compare o campo Hash do Bloco #2 com o campo Prévio do Bloco #3.'),

('aq-chain-l2', 'chain', 2, 1.25, -0.4, FALSE,
 'Na cadeia de 5 blocos válidos, você edita os dados apenas do Bloco #2 (sem minerar). Quais blocos ficam vermelhos (inválidos)?',
 'Somente o Bloco #2.',
 'Os Blocos #1 e #2.',
 'Os Blocos #2, #3, #4 e #5 ficam vermelhos, enquanto o Bloco #1 permanece verde.',
 'Todos os 5 blocos, inclusive o Bloco #1.',
 2, 'ISOLATED_TAMPER_ERROR', 'BACKWARD_CASCADE_ERROR', NULL, 'BACKWARD_CASCADE_ERROR',
 'A propagação segue para a frente: o novo hash do #2 muda o campo Prévio do #3, que muda o hash do #3, propagando invalidação até o #5 sem afetar o passado (#1).',
 'Edite o Bloco #2 no laboratório Blockchain e observe as cores dos 5 cartões.'),

('aq-chain-l3', 'chain', 3, 1.4, 0.4, FALSE,
 'Após adulterar os dados do Bloco #2 em uma cadeia de 5 blocos, você clica em "Minerar" APENAS no Bloco #2. Como ficam os estados dos blocos?',
 'Toda a cadeia (#1 a #5) volta a ficar verde automaticamente.',
 'Os Blocos #1 e #2 ficam verdes, mas #3, #4 e #5 continuam vermelhos porque o novo hash "0000..." do #2 ainda é diferente do hash original sob o qual #3 foi minerado.',
 'O Bloco #2 continua vermelho porque não é permitido minerar blocos intermediários.',
 'Apenas o Bloco #5 volta a ficar verde.',
 1, 'CASCADE_AUTO_HEAL_MYTH', NULL, 'CANNOT_MINE_MIDDLE_MYTH', 'TAIL_ONLY_VALID_ERROR',
 'Minerar o #2 encontra um NOVO hash válido "0000...", distinto do hash antigo. Como esse novo hash alimenta o "Prévio" do #3, os blocos #3 a #5 permanecem sem PoW válido até serem re-minerados em sequência.',
 'Faça esse teste exato na Missão 2 do menu Blockchain: adultere o #2 e clique em Minerar apenas nele.'),

('aq-chain-l4', 'chain', 4, 1.55, 1.15, FALSE,
 'Considere uma cadeia de N blocos com dificuldade PoW média de W hashes por bloco. Qual o trabalho computacional médio exigido de um invasor para reescrever um registro no bloco k (1 ≤ k ≤ N) e deixar toda a cadeia válida até o bloco N?',
 'Apenas W hashes, independentemente da posição k.',
 '(N - k + 1) × W hashes, pois ele precisa re-minerar sequencialmente o bloco k e todos os (N - k) blocos subsequentes.',
 'k × W hashes, pois precisa re-minerar do bloco #1 até o bloco k.',
 'Zero hashes se ele mantiver o mesmo número de caracteres no texto.',
 1, 'CONSTANT_REWRITE_COST_ERROR', NULL, 'BACKWARD_MINING_COST_ERROR', 'SAME_LENGTH_COLLISION_MYTH',
 'Quanto mais profundo (antigo) o bloco na cadeia, maior a quantidade (N - k + 1) de blocos acumulados acima dele que precisam ter sua Prova de Trabalho refeita.',
 'Compare o tempo/tentativas de re-minerar a partir do Bloco #5 versus a partir do Bloco #1 no menu Blockchain.'),

('aq-chain-l5', 'chain', 5, 1.7, 1.9, FALSE,
 'Por que o Bloco #1 (bloco gênese) possui o campo Prévio preenchido com 64 zeros ("0000...0000") e qual seria o impacto se alguém alterasse apenas um dígito desse Prévio no Bloco #1?',
 'É apenas decorativo; mudá-lo não afeta nenhum hash porque não existe Bloco #0.',
 'Define a âncora canônica da cadeia; alterar 1 caractere no Prévio do #1 muda o hash do #1 e invalida em cascata todos os blocos #1 até #5.',
 'Serve para dispensar o Bloco #1 da Prova de Trabalho.',
 'Afeta somente o Bloco #1, pois o Bloco #2 ignora o gênese.',
 1, 'GENESIS_PREV_IGNORED_MYTH', NULL, 'GENESIS_NO_POW_MYTH', 'ISOLATED_TAMPER_ERROR',
 'O campo Prévio do bloco gênese entra normalmente na serialização SHA-256 do Bloco #1; qualquer mudança nele destrói a PoW do #1 e propaga novos hashes por toda a cadeia.',
 'Inspecione o campo Prévio de 64 zeros no Bloco #1 do laboratório Blockchain.'),

-- ==================== CONCEITO 4: REDE DISTRIBUÍDA ====================
('aq-dist-l1', 'distributed', 1, 1.1, -1.2, TRUE,
 'No laboratório de Rede Distribuída (Peer A, Peer B e Peer C), como a rede descobre rapidamente se a cadeia completa de dois nós é idêntica?',
 'Lendo manualmente apenas o texto do primeiro bloco.',
 'Comparando o hash do último bloco (topo da cadeia): como ele depende recursivamente de todos os blocos anteriores, hashes finais iguais garantem históricos idênticos.',
 'Verificando se os nomes dos peers começam com a mesma letra.',
 'Checando apenas se o último Nonce é par.',
 1, 'FIRST_BLOCK_ONLY_ERROR', NULL, 'PEER_NAME_MYTH', 'PARITY_NONCE_MYTH',
 'O hash do bloco mais recente atua como um resumo acumulado (raiz histórica) de toda a cadeia desde o bloco #1.',
 'Compare o hash do Bloco #5 entre Peer A, Peer B e Peer C no menu Rede Distribuída.'),

('aq-dist-l2', 'distributed', 2, 1.25, -0.35, FALSE,
 'Um invasor altera dados no Bloco #3 do Peer B e NÃO re-minera. O que se observa nos Peers A, B e C?',
 'Todos os três peers ficam vermelhos simultaneamente.',
 'Apenas os Blocos #3 a #5 do Peer B ficam vermelhos; Peer A e Peer C permanecem verdes e em consenso majoritário (2 de 3).',
 'O Peer A copia automaticamente o erro do Peer B.',
 'O Peer B é apagado sem deixar vestígios.',
 1, 'GLOBAL_CORRUPTION_MYTH', NULL, 'BLIND_REPLICATION_ERROR', 'AUTO_DELETE_MYTH',
 'Cada nó é independente: corromper o armazenamento local do Peer B não altera as cópias mantidas pelos nós honestos A e C.',
 'Edite um bloco no Peer B do menu Rede Distribuída e veja o painel de consenso 2/3.'),

('aq-dist-l3', 'distributed', 3, 1.45, 0.45, FALSE,
 'Suponha que o invasor no Peer B adultere o Bloco #3 E re-minere com sucesso os Blocos #3, #4 e #5 do Peer B (todos voltam a ter "0000" e ficam verdes localmente). Como a rede reage?',
 'A rede aceita o Peer B porque seus blocos voltaram a começar com "0000".',
 'Apesar da cadeia do Peer B ter PoW válida localmente, o hash do seu Bloco #5 diverge do hash compartilhado pela maioria honesta (Peer A == Peer C), sendo rejeitado no consenso.',
 'Os hashes finais de Peer A e Peer B voltam a coincidir magicamente.',
 'O Peer C invalida sua própria cadeia.',
 1, 'CONSENSUS_LOCAL_POW_SUFFICIENT_ERROR', NULL, 'HASH_CONVERGENCE_MYTH', 'HONEST_SELF_INVALIDATION_MYTH',
 'Prova de Trabalho válida é condição necessária, mas não suficiente para reescrever história compartilhada: o histórico re-minerado produz outro hash de topo e perde para o consenso majoritário da rede.',
 'Execute a Missão 2 no menu Rede Distribuída: adultere e re-minere o Peer B inteiro e observe o painel de divergência.'),

('aq-dist-l4', 'distributed', 4, 1.55, 1.2, FALSE,
 'Em uma rede com 3 nós (Peer A, B, C), em que situação um histórico adulterado passaria a dominar o consenso simples de maioria retratado no simulador?',
 'Quando apenas 1 nó for modificado sem minerar.',
 'Se o atacante controlar simultaneamente a maioria dos nós/poder computacional (ex.: comprometer e re-minerar de forma idêntica Peer B e Peer C, formando 2/3 contra 1/3 — análogo ao ataque de 51%).',
 'Nunca, pois 1 único nó honesto sempre vence 2 nós coordenados.',
 'Basta desconectar o cabo de rede por 1 segundo.',
 1, 'SINGLE_NODE_MAJORITY_ERROR', NULL, 'MINORITY_WINS_MYTH', 'DISCONNECT_MYTH',
 'O modelo de segurança distribuída pressupõe que a maioria do poder de consenso é honesta; se >50% convergir em uma cadeia válida alternativa, ela se torna a referência majoritária.',
 'Analise o indicador de proporção de consenso no topo do menu Rede Distribuída.'),

('aq-dist-l5', 'distributed', 5, 1.75, 1.95, FALSE,
 'Dois mineradores honestos (Peer A e Peer C) encontram blocos #6 válidos diferentes quase no mesmo instante, criando uma bifurcação temporária (fork) legítima onde ambos têm PoW "0000". Como protocolos estilo Nakamoto resolvem o impasse?',
 'Congelam a blockchain permanentemente.',
 'A rede adota a regra da cadeia válida com maior trabalho acumulado (cadeia mais longa): assim que um dos ramos receber o Bloco #7 primeiro, os demais nós migram para ele.',
 'Escolhem sempre o bloco com menor letra em ordem alfabética do autor.',
 'Apagam toda a cadeia voltando ao Bloco #1.',
 1, 'PERMANENT_FREEZE_MYTH', NULL, 'ALPHABETICAL_RULE_MYTH', 'FULL_RESET_MYTH',
 'Forks temporários são resolvidos pela continuidade da Prova de Trabalho: o ramo que acumular o próximo bloco válido supera o concorrente em trabalho total.',
 'Teste a sincronização de consenso entre nós no menu Rede Distribuída.'),

-- ==================== CONCEITO 5: TOKENS ====================
('aq-tokens-l1', 'tokens', 1, 1.1, -1.15, TRUE,
 'No módulo de Tokens, o que substitui o campo de texto livre "Dados" dentro de cada bloco?',
 'Imagens dos usuários.',
 'Uma lista estruturada de transações de transferência (Valor R$, Remetente "De" e Destinatário "Para").',
 'Senhas bancárias em texto aberto.',
 'Apenas o saldo final sem histórico de transferências.',
 1, 'IMAGE_STORAGE_MYTH', NULL, 'PASSWORD_LEDGER_MYTH', 'SNAPSHOT_ONLY_ERROR',
 'Uma blockchain de tokens estrutura o payload do bloco como registros contábeis determinísticos (valor, origem e destino) que entram integralmente no cálculo do SHA-256.',
 'Abra o menu Tokens e observe as linhas Tx dentro de cada bloco.'),

('aq-tokens-l2', 'tokens', 2, 1.25, -0.3, FALSE,
 'Se alguém alterar uma transação no Bloco #1 do Peer A de "R$ 25,00 (Darcy → Bingley)" para "R$ 250,00" sem alterar mais nada, por que a fraude é barrada?',
 'Porque o campo de valor bloqueia digitação no teclado.',
 'Porque a mudança de "25.00" para "250.00" altera a entrada do SHA-256 do Bloco #1, quebrando a PoW de toda a cadeia do Peer A e divergindo dos Peers B e C.',
 'Porque apenas valores menores que R$ 100 são permitidos.',
 'A fraude não é detectada se os nomes Darcy e Bingley forem mantidos.',
 1, 'UI_READONLY_MYTH', NULL, 'MAX_AMOUNT_MYTH', 'AMOUNT_EXCLUDED_FROM_HASH_ERROR',
 'Todos os campos de cada transação (valor, remetente e destinatário) são serializados para gerar o hash do bloco.',
 'Altere o valor da primeira transação no menu Tokens e veja a reação imediata da cadeia e do consenso.'),

('aq-tokens-l3', 'tokens', 3, 1.4, 0.5, FALSE,
 'Qual limitação fundamental existe ao registrar APENAS transferências "De → Para" (como na aba Tokens pura, sem Coinbase)?',
 'Não é possível calcular o SHA-256 de números decimais.',
 'O livro-razão mostra que A enviou moedas para B, mas não registra como as moedas foram criadas originalmente para provar se A realmente possuía aquele saldo inicial.',
 'Não é possível ter mais de uma transação por bloco.',
 'Os blocos deixam de usar o campo Nonce.',
 1, 'DECIMAL_HASH_MYTH', NULL, 'SINGLE_TX_LIMIT_MYTH', 'NO_NONCE_IN_TOKENS_MYTH',
 'Sem uma fonte explícita de emissão no histórico desde o bloco gênese, não há como auditar de forma autossuficiente se o primeiro remetente tinha fundos legítimos.',
 'Leia o alerta de rastreabilidade no menu Tokens e compare com o menu Coinbase & Saldos.'),

('aq-tokens-l4', 'tokens', 4, 1.55, 1.25, FALSE,
 'Em um bloco com 5 transações, se um invasor inverter apenas a ordem da Tx #1 com a Tx #2 mantendo exatamente os mesmos valores e participantes, o hash do bloco:',
 'Permanece igual, pois a soma total em R$ do bloco não mudou.',
 'Muda completamente, pois a serialização respeita a sequência exata das transações (e em blockchains reais, a ordem das folhas na Árvore de Merkle).',
 'Muda apenas o último dígito.',
 'Zera automaticamente o Nonce.',
 1, 'SUM_INVARIANT_HASH_ERROR', NULL, 'PARTIAL_HASH_CHANGE_MYTH', 'AUTO_NONCE_MYTH',
 'Funções hash operam sobre a sequência ordenada de bytes; permutar duas transações gera uma entrada distinta e outro digest SHA-256.',
 'Teste editar duas linhas de transação invertendo valores no laboratório de Tokens.'),

('aq-tokens-l5', 'tokens', 5, 1.75, 2.0, FALSE,
 'Mesmo que um participante malicioso crie uma transação falsa "Alice → Malory: R$ 500" e minere um bloco válido com PoW "0000", qual mecanismo adicional (além de hash e PoW) uma blockchain real utiliza para impedir que terceiros movam fundos da carteira de Alice?',
 'Assinaturas digitais de chave pública/privada (ECDSA/EdDSA), exigindo que a transação seja assinada pela chave privada correspondente ao endereço de Alice.',
 'Ocultação do nome de Alice com código Morse.',
 'Aumento do Nonce para 1 milhão.',
 'Bloqueio por endereço IP doméstico.',
 0, NULL, 'SECURITY_BY_OBSCURITY_MYTH', 'POW_REPLACES_SIGNATURE_ERROR', 'IP_AUTH_MYTH',
 'PoW protege a ordenação e imutabilidade do histórico, enquanto assinaturas digitais assimétricas garantem autenticidade e autorização de gasto do titular.',
 'Revise a distinção entre integridade de bloco (SHA-256/PoW) e autorização de transação.'),

-- ==================== CONCEITO 6: COINBASE & SALDOS ====================
('aq-coinbase-l1', 'coinbase', 1, 1.1, -1.1, TRUE,
 'O que é a transação "Coinbase" exibida no topo de cada bloco no último módulo do laboratório?',
 'Uma taxa cobrada por uma corretora centralizada.',
 'A transação especial de emissão que cria novas moedas do protocolo como recompensa ao minerador daquele bloco (sem remetente anterior).',
 'Um empréstimo bancário que precisa ser devolvido no bloco seguinte.',
 'Um comentário de texto ignorado pelo cálculo do hash.',
 1, 'EXCHANGE_BRAND_CONFUSION', NULL, 'LOAN_MYTH', 'COINBASE_EXCLUDED_FROM_HASH_ERROR',
 'A transação Coinbase é a única transação sem remetente: ela introduz novas unidades monetárias em circulação e incentiva economicamente a mineração.',
 'Veja o campo Coinbase (R$ 100,00 → Anders) no Bloco #1 do menu Coinbase & Saldos.'),

('aq-coinbase-l2', 'coinbase', 2, 1.3, -0.25, FALSE,
 'No Bloco #1, Anders recebe R$ 100,00 via Coinbase (sem outras transações). No Bloco #2, Anders recebe mais R$ 100,00 via Coinbase e envia R$ 10, R$ 20, R$ 15 e R$ 15 para quatro colegas. Qual o saldo disponível de Anders ao final do Bloco #2?',
 'R$ 40,00.',
 'R$ 140,00 (R$ 200,00 emitidos em 2 Coinbases menos R$ 60,00 enviados).',
 'R$ 260,00.',
 'R$ 0,00, pois a Coinbase expira a cada bloco.',
 1, 'MISSED_SECOND_COINBASE_ERROR', NULL, 'ADDED_DEBITS_ERROR', 'COINBASE_EXPIRES_MYTH',
 'Somando créditos (+100 no #1, +100 no #2 = 200) e subtraindo débitos (10 + 20 + 15 + 15 = 60), restam exatamente R$ 140,00 para Anders.',
 'Confira a tabela "Saldos Auditados" ao final do Bloco #2 no menu Coinbase & Saldos.'),

('aq-coinbase-l3', 'coinbase', 3, 1.45, 0.55, FALSE,
 'Se Lucas recebeu apenas R$ 20,00 no Bloco #2 e alguém tentar registrar no Bloco #3 uma transferência "Lucas → Grace: R$ 50,00" e minerar o bloco com hash "0000...", essa transação é válida contabilmente?',
 'Sim, porque desde que o hash comece com "0000" qualquer valor pode ser gasto.',
 'Não: embora a Prova de Trabalho possa ser calculada, a auditoria do histórico desde a Coinbase aponta saldo insuficiente (-R$ 30,00), caracterizando gasto inválido rejeitado pelas regras de validação dos nós.',
 'Sim, pois o protocolo cria automaticamente os R$ 30,00 faltantes.',
 'Depende apenas do valor do Nonce ser ímpar.',
 1, 'POW_OVERRIDES_SOLVENCY_ERROR', NULL, 'AUTO_MINT_DEFICIT_MYTH', 'NONCE_PARITY_MYTH',
 'Nós completos validam tanto regras criptográficas (hash/PoW) quanto regras semânticas do estado (nenhum endereço/UTXO pode gastar mais do que recebeu).',
 'Execute a Missão 2 no menu Coinbase & Saldos aumentando o envio de um participante além de seu saldo.'),

('aq-coinbase-l4', 'coinbase', 4, 1.6, 1.3, FALSE,
 'O que acontece se um minerador malicioso alterar no seu nó local a Coinbase do Bloco #1 de "R$ 100,00 → Anders" para "R$ 100,00 → Malory" sem alterar as transações do Bloco #2 (onde Anders envia R$ 60,00)?',
 'Apenas o nome muda, mantendo hashes e saldos válidos.',
 'Ocorrem duas falhas simultâneas: (1) quebra da PoW em cascata dos Blocos #1 a #5 e divergência de consenso; e (2) Anders passa a gastar R$ 60,00 no Bloco #2 sem ter saldo no Bloco #1 caso o #2 dependesse daqueles fundos.',
 'Anders recebe o dobro automaticamente.',
 'Apenas o Bloco #5 é invalidado.',
 1, 'COINBASE_EDIT_HARMLESS_MYTH', NULL, 'DOUBLE_CREDIT_MYTH', 'TAIL_ONLY_VALID_ERROR',
 'A Coinbase do gênese sustenta tanto o encadeamento criptográfico de todos os hashes seguintes quanto a árvore de solvência das transferências posteriores.',
 'Altere o destinatário da Coinbase do Bloco #1 no menu Coinbase & Saldos e observe os dois alertas.'),

('aq-coinbase-l5', 'coinbase', 5, 1.8, 2.05, FALSE,
 'Por que um minerador não pode simplesmente escrever "Coinbase: R$ 1.000.000,00 → Eu" em um novo bloco recém-minerado com hash "0000..." legítimo e ficar milionário na rede?',
 'Porque o SHA-256 falha matematicamente para números acima de 1.000.',
 'Porque o limite máximo de emissão da Coinbase faz parte das regras determinísticas de consenso do protocolo: todos os outros nós auditam o valor do subsídio do bloco e rejeitam imediatamente qualquer bloco que emita acima do teto permitido, mesmo com PoW válida.',
 'Porque o campo Nonce apaga valores grandes.',
 'Na verdade ele pode, não existindo regra sobre o valor da Coinbase.',
 1, 'SHA_NUMBER_LIMIT_MYTH', NULL, 'NONCE_WIPES_VALUE_MYTH', 'UNLIMITED_COINBASE_MYTH',
 'Em redes reais (como o Bitcoin e seus halvings), os nós validadores rejeitam qualquer bloco cuja Coinbase exceda o subsídio estipulado para aquela altura de bloco + taxas.',
 'Experimente alterar o valor em R$ da Coinbase em apenas um Peer e veja a divergência imediata frente aos nós honestos.');
