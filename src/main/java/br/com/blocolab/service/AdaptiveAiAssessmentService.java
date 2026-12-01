package br.com.blocolab.service;

import br.com.blocolab.domain.AdaptiveQuestionEntity;
import br.com.blocolab.domain.AssessmentItemTelemetryEntity;
import br.com.blocolab.domain.AssessmentRunEntity;
import br.com.blocolab.domain.ConceptEntity;
import br.com.blocolab.domain.LabMissionEntity;
import br.com.blocolab.domain.LearnerConceptMasteryEntity;
import br.com.blocolab.domain.LearnerSessionEntity;
import br.com.blocolab.domain.SessionLabMissionEntity;
import br.com.blocolab.repository.AdaptiveQuestionRepository;
import br.com.blocolab.repository.AssessmentItemTelemetryRepository;
import br.com.blocolab.repository.AssessmentRunRepository;
import br.com.blocolab.repository.ConceptRepository;
import br.com.blocolab.repository.LabMissionRepository;
import br.com.blocolab.repository.LearnerConceptMasteryRepository;
import br.com.blocolab.repository.LearnerSessionRepository;
import br.com.blocolab.repository.SessionLabMissionRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.stream.Collectors;

@Service
public class AdaptiveAiAssessmentService {
    private static final String BILINGUAL_DIAGNOSIS = "blocklab.bilingual.v1:";

    private static final Map<Integer, String> LEVEL_TITLES = Map.of(
            1, "Nível 1 · Iniciante",
            2, "Nível 2 · Explorador",
            3, "Nível 3 · Praticante",
            4, "Nível 4 · Especialista",
            5, "Nível 5 · Mestre"
    );

    private static final String ERROR_PATTERN_INTRO = "Padrão conceitual identificado nos distratores: ";

    private static final Map<String, String> ERROR_DESCRIPTIONS = Map.ofEntries(
            Map.entry("EMPTY_INPUT_NULL", "suposição de que entrada vazia não gera hash"),
            Map.entry("NONDETERMINISTIC_MYTH", "dúvida sobre o determinismo do SHA-256"),
            Map.entry("VARIABLE_LENGTH_MYTH", "confusão sobre o tamanho fixo de 256 bits / 64 hex"),
            Map.entry("AVALANCHE_LINEAR", "subestimação do efeito avalanche em pequenas edições"),
            Map.entry("ENCRYPTION_VS_HASH_CONFUSION", "confusão entre função hash unidirecional e criptografia reversível"),
            Map.entry("HEX_BIT_SIZE_ERROR", "cálculo incorreto da relação 4 bits por dígito hexadecimal"),
            Map.entry("ZERO_NONCE_MYTH", "interpretação equivocada do valor inicial do Nonce"),
            Map.entry("NONCE_REVERTS_DATA_MYTH", "ideia de que o Nonce restaura dados em vez de variar o resumo"),
            Map.entry("BINARY_VS_HEX_FACTOR_ERROR", "confusão entre fator multiplicativo binário (2x) e hexadecimal (16x) na PoW"),
            Map.entry("VERIFICATION_REPLAY_ERROR", "achar que validar um bloco exige refazer toda a mineração"),
            Map.entry("INDEX_EXCLUDED_ERROR", "desconsiderar que o número do bloco entra na serialização do hash"),
            Map.entry("ISOLATED_TAMPER_ERROR", "ignorar o efeito cascata sobre os blocos seguintes da cadeia"),
            Map.entry("BACKWARD_CASCADE_ERROR", "achar que editar um bloco invalida blocos anteriores a ele"),
            Map.entry("CASCADE_AUTO_HEAL_MYTH", "achar que minerar apenas um bloco intermediário revalida toda a cadeia"),
            Map.entry("CONSTANT_REWRITE_COST_ERROR", "desconsiderar o custo acumulado de re-minerar todos os blocos subsequentes"),
            Map.entry("CONSENSUS_LOCAL_POW_SUFFICIENT_ERROR", "achar que PoW local basta para vencer o consenso majoritário da rede"),
            Map.entry("AMOUNT_EXCLUDED_FROM_HASH_ERROR", "achar que valores de transação não afetam o hash do bloco"),
            Map.entry("POW_OVERRIDES_SOLVENCY_ERROR", "achar que PoW válida legitima transações sem saldo suficiente"),
            Map.entry("UNLIMITED_COINBASE_MYTH", "desconhecer que o teto da emissão Coinbase é auditado pelo consenso")
    );

    private static final Map<String, QuestionCopy> ENGLISH_BANK = Map.ofEntries(
            Map.entry("aq-hash-l1", englishQuestion(
                    "What happens when the Data field in the SHA-256 lab is completely empty?",
                    "It still returns a fixed 64-digit hexadecimal hash.",
                    "The hash is blank because there are no bytes.",
                    "It produces a new random value every second.",
                    "The hash shrinks to eight characters.",
                    "Even empty input has a deterministic 256-bit SHA-256 digest, starting e3b0c44298fc1c14.",
                    "Clear the Data field in the SHA-256 lab and inspect the hash.")),
            Map.entry("aq-hash-l2", englishQuestion(
                    "When one letter changes from uppercase to lowercase, what shows the SHA-256 avalanche effect?",
                    "Only the first hexadecimal digit changes.",
                    "About half the bits change unpredictably, while the result stays 64 characters long.",
                    "The hash is identical because the word means the same thing.",
                    "The hash doubles in length.",
                    "A small input change typically changes about half of the 256 output bits without changing the length.",
                    "Compare two inputs that differ only in case in the hash lab.")),
            Map.entry("aq-hash-l3", englishQuestion(
                    "Why is SHA-256 called a one-way function in a blockchain?",
                    "It only accepts positive integers.",
                    "Given only the hash, it is computationally infeasible to recover the input without testing candidates.",
                    "Two people cannot calculate the same hash on separate computers.",
                    "It encrypts the text using a reversible password stored in the block.",
                    "Hashing is not reversible encryption. There is no decryption key that reconstructs the input.",
                    "Compare the digests of short and long inputs in the hash lab.")),
            Map.entry("aq-hash-l4", englishQuestion(
                    "How many bits does each hexadecimal SHA-256 character encode, and how many different digests are possible?",
                    "8 bits, giving 2^512 digests.",
                    "4 bits, giving 2^256 digests.",
                    "2 bits, giving 2^128 digests.",
                    "One decimal byte, giving 640 bits in total.",
                    "A hexadecimal digit represents 16 values, or 4 bits. Sixty-four digits represent 256 bits.",
                    "Compare the bit and hexadecimal counters in the hash lab.")),
            Map.entry("aq-hash-l5", englishQuestion(
                    "If two different files produced the same SHA-256 digest, what would this be called?",
                    "An avalanche effect, which breaks determinism.",
                    "A cryptographic collision, which challenges collision resistance.",
                    "A network fork, which only affects network speed.",
                    "A nonce underflow, which makes the hash shorter.",
                    "A collision is a pair of different inputs with the same digest. For an ideal 256-bit hash the birthday bound is about 2^128 attempts.",
                    "Review how block integrity depends on practical collision resistance.")),
            Map.entry("aq-block-l1", englishQuestion(
                    "What makes a block valid in the proof-of-work simulator?",
                    "The Data field is empty.",
                    "Its hash starts with the required number of zeros (four by default).",
                    "Its nonce is zero.",
                    "Its block number is greater than 100.",
                    "The block number, nonce and data are hashed together. The resulting hash must satisfy the difficulty target.",
                    "Edit a block and mine it again to recover a hash with the required prefix.")),
            Map.entry("aq-block-l2", englishQuestion(
                    "What does the nonce do when you mine an invalid block?",
                    "It restores the old data.",
                    "The miner varies it until the hash has the required zeros, leaving the data unchanged.",
                    "It encrypts the block creator’s name.",
                    "It automatically lowers network difficulty.",
                    "The nonce lets the miner vary the input without changing the block’s contents or index.",
                    "Compare the nonce and attempt counter after mining a block.")),
            Map.entry("aq-block-l3", englishQuestion(
                    "How does going from three to four required leading hexadecimal zeros change the expected mining work?",
                    "It adds just one attempt.",
                    "It multiplies the average by 16, from about 4,096 to 65,536 attempts.",
                    "It doubles the average from about 4,096 to 8,192 attempts.",
                    "It reduces the work because zeros compress the computation.",
                    "Each hexadecimal digit has 16 possible values. One more required zero multiplies the expected work by 16.",
                    "Compare mining attempts at several difficulty settings.")),
            Map.entry("aq-block-l4", englishQuestion(
                    "Why is proof of work expensive to compute but easy to verify?",
                    "Miners use SHA-512, but verifiers use MD5.",
                    "Miners try many nonces, but a node verifies the supplied nonce with a single hash.",
                    "Only the creator knows the verification algorithm.",
                    "Verifiers must replay every attempt from nonce zero.",
                    "A verifier hashes the block once and checks the result against the target.",
                    "Enter a known valid nonce and observe the immediate validation.")),
            Map.entry("aq-block-l5", englishQuestion(
                    "A valid block has data “Contract A” and nonce 48210. What happens if you change only its number from 1 to 2?",
                    "It stays valid because the number is only a label.",
                    "The hash changes and almost certainly loses the required prefix.",
                    "The nonce automatically increases by one.",
                    "Only the last four hash characters change.",
                    "The block number is part of the input, so changing it affects the whole digest.",
                    "Change only the block number and check its proof-of-work status.")),
            Map.entry("aq-chain-l1", englishQuestion(
                    "Which value connects block 3 to block 2 in a five-block chain?",
                    "Block 3 stores block 2’s SHA-256 hash.",
                    "Both blocks must have the same nonce.",
                    "Block 2 stores block 3’s future hash.",
                    "Only the block numbers connect them.",
                    "Each block stores the hash of the previous block in its header.",
                    "Compare block 2’s hash with block 3’s previous-hash field.")),
            Map.entry("aq-chain-l2", englishQuestion(
                    "In a valid five-block chain, you edit only block 2 without mining it. Which blocks become invalid?",
                    "Only block 2.",
                    "Blocks 1 and 2.",
                    "Blocks 2 through 5.",
                    "All five blocks, including block 1.",
                    "Block 2’s new hash changes the reference in block 3. The effect propagates forward and leaves block 1 untouched.",
                    "Edit block 2 and compare the status of all five cards.")),
            Map.entry("aq-chain-l3", englishQuestion(
                    "You edit block 2 and then mine only that block. Which blocks are valid now?",
                    "All five blocks become valid automatically.",
                    "Blocks 1 and 2 are valid. Blocks 3 through 5 still need to be mined again.",
                    "Block 2 remains invalid because it cannot be mined alone.",
                    "Only block 5 becomes valid.",
                    "Re-mining block 2 finds a new valid hash. The later blocks still need proof of work tied to the new history.",
                    "Try editing and re-mining just block 2 in the blockchain lab.")),
            Map.entry("aq-chain-l4", englishQuestion(
                    "A chain has N blocks and takes W hashes on average to mine each block. How much work does rewriting block k require to restore validity through block N?",
                    "W hashes, regardless of k.",
                    "(N − k + 1) × W hashes.",
                    "k × W hashes.",
                    "No hashes if the data length stays the same.",
                    "Rewriting block k requires re-mining it and all blocks that follow it. Earlier blocks need no change.",
                    "Compare re-mining from block 5 with re-mining from block 1.")),
            Map.entry("aq-chain-l5", englishQuestion(
                    "Why does the genesis block have 64 zeros in its previous-hash field, and what if a digit changes?",
                    "It is decorative, so no hashes change.",
                    "It anchors the chain. A digit change alters the first hash and invalidates the following chain.",
                    "It exempts block 1 from proof of work.",
                    "Only block 1 changes because block 2 ignores genesis.",
                    "The genesis block’s previous-hash field is part of its hash input.",
                    "Inspect the previous-hash field of the first block.")),
            Map.entry("aq-dist-l1", englishQuestion(
                    "How can two nodes quickly check whether their full chains match?",
                    "Read the text in the first block only.",
                    "Compare the final block hashes, which incorporate the chains’ earlier blocks.",
                    "Compare the first letters of each peer’s name.",
                    "Check whether the final nonces are even.",
                    "The latest hash summarizes the chain because each new block includes the previous hash.",
                    "Compare block 5’s hash across peers A, B, and C.")),
            Map.entry("aq-dist-l2", englishQuestion(
                    "In the simulator, someone edits block 3 on peer B without re-mining. What happens on peers A, B, and C?",
                    "All peers become invalid.",
                    "Only B’s blocks 3 through 5 become invalid. A and C still agree.",
                    "Peer A automatically copies the change.",
                    "Peer B disappears.",
                    "Each peer holds an independent copy. Changing B does not modify A or C.",
                    "Edit a block on peer B and inspect the 2-of-3 consensus panel.")),
            Map.entry("aq-dist-l3", englishQuestion(
                    "In the simulator, B edits block 3 and re-mines blocks 3 through 5. What does the network do?",
                    "It accepts B because its hashes start with four zeros.",
                    "B’s local proof of work passes, but its chain tip differs from A and C, so the majority rejects it.",
                    "The final hashes of A and B match again automatically.",
                    "Peer C invalidates its own chain.",
                    "Valid local proof of work does not make a different history match the majority’s chain.",
                    "Try the peer divergence exercise in the distributed network lab.")),
            Map.entry("aq-dist-l4", englishQuestion(
                    "When can a changed history win in the simulator’s three-node majority model?",
                    "When one node changes its copy without mining.",
                    "When a majority agrees on the same valid alternative history.",
                    "Never, because one honest node always wins.",
                    "When a cable is disconnected for one second.",
                    "The simplified model assumes a majority agrees on the reference history.",
                    "Inspect the consensus ratio at the top of the network lab.")),
            Map.entry("aq-dist-l5", englishQuestion(
                    "Two miners find different valid block 6 candidates at the same time. How do Nakamoto-style protocols settle a temporary fork?",
                    "They freeze the blockchain permanently.",
                    "They choose the valid branch with the most accumulated work as the branches extend.",
                    "They choose the miner whose name comes first alphabetically.",
                    "They reset the entire chain to block 1.",
                    "Nodes favor the branch with greater cumulative work. In this equal-difficulty example the next block breaks the tie.",
                    "Compare how peers synchronize in the distributed network lab.")),
            Map.entry("aq-tokens-l1", englishQuestion(
                    "What replaces free text in the blocks of the Tokens simulator?",
                    "Images of users.",
                    "A list of transfers containing amounts, senders, and recipients.",
                    "Plain-text banking passwords.",
                    "Only the final balance.",
                    "Each structured transfer becomes part of the block’s hash input.",
                    "Inspect the transaction rows inside a token block.")),
            Map.entry("aq-tokens-l2", englishQuestion(
                    "In the simulator, why is changing Darcy’s transfer to Bingley from R$25 to R$250 in peer A’s block 1 detected?",
                    "The amount field refuses keyboard input.",
                    "The amount affects the block hash. Proof of work fails and A’s history diverges from B and C.",
                    "Amounts above R$100 are forbidden.",
                    "The change is invisible if the names stay the same.",
                    "The block hash covers the amount, sender, and recipient of each transfer.",
                    "Change the first sample transaction amount and check validity and consensus.")),
            Map.entry("aq-tokens-l3", englishQuestion(
                    "What is missing when a ledger records only transfers and no issuance?",
                    "It cannot hash decimal numbers.",
                    "It cannot trace how the first sender acquired the coins they are spending.",
                    "It cannot store more than one transfer per block.",
                    "It stops using nonces.",
                    "Without an issuance record, the first sender’s starting funds cannot be audited from that ledger alone.",
                    "Compare the Tokens and Coinbase & Balances labs.")),
            Map.entry("aq-tokens-l4", englishQuestion(
                    "What happens to a block hash if only the order of transactions 1 and 2 changes?",
                    "It stays the same because the total amount is unchanged.",
                    "It changes because the sequence of transactions is part of the hashed input.",
                    "Only the last digit changes.",
                    "The nonce automatically resets to zero.",
                    "Hash functions process an ordered byte sequence. Swapping two transaction records changes the input.",
                    "Compare hash results after changing the order of sample data.")),
            Map.entry("aq-tokens-l5", englishQuestion(
                    "What prevents someone from spending Alice’s coins even if they can mine a valid block?",
                    "A digital signature made with the private key that authorizes Alice’s spend.",
                    "Encoding Alice’s name in Morse code.",
                    "A nonce above one million.",
                    "Blocking home IP addresses.",
                    "Proof of work helps protect the history. Digital signatures authorize individual transactions.",
                    "Review the difference between block integrity and transaction authorization.")),
            Map.entry("aq-coinbase-l1", englishQuestion(
                    "What is a coinbase transaction in the final simulator?",
                    "A centralized exchange fee.",
                    "A transaction that issues new coins as a mining reward, without a prior sender.",
                    "A loan due in the next block.",
                    "A note excluded from the hash.",
                    "A coinbase transaction has no prior sender and introduces new units into circulation.",
                    "Inspect the coinbase row in block 1.")),
            Map.entry("aq-coinbase-l2", englishQuestion(
                    "Anders receives R$100 in each of the first two blocks and spends R$10, R$20, R$15 and R$15. What is his balance after block 2?",
                    "R$40.",
                    "R$140.",
                    "R$260.",
                    "R$0 because coinbase rewards expire.",
                    "The two rewards total R$200 and the transfers total R$60, leaving R$140.",
                    "Compare the audited balances after block 2.")),
            Map.entry("aq-coinbase-l3", englishQuestion(
                    "Lucas has received only R$20. Is his attempted R$50 transfer valid if the block meets its proof-of-work target?",
                    "Yes, proof of work permits any amount.",
                    "No. The balance audit finds a R$30 shortfall.",
                    "Yes, the protocol issues the missing R$30 automatically.",
                    "It depends only on whether the nonce is odd.",
                    "Nodes check transaction validity separately from proof of work. The sender still needs sufficient funds.",
                    "Compare proof-of-work and balance alerts in the Coinbase & Balances lab.")),
            Map.entry("aq-coinbase-l4", englishQuestion(
                    "What happens if block 1’s reward goes to Malory instead of Anders, while Anders still spends R$60 in block 2?",
                    "Only the name changes, so the hashes and balances stay valid.",
                    "The hash chain becomes invalid and Anders lacks the funds for his later payment.",
                    "Anders automatically receives twice as much.",
                    "Only block 5 is invalidated.",
                    "The first reward affects both the hash history and the balances available for future transfers.",
                    "Compare both alerts after changing the first reward recipient.")),
            Map.entry("aq-coinbase-l5", englishQuestion(
                    "Why can a miner not award themselves R$1,000,000 in an otherwise validly mined block?",
                    "SHA-256 fails for numbers above 1,000.",
                    "Validators enforce the reward limit regardless of proof of work.",
                    "The nonce erases large amounts.",
                    "There is no rule limiting rewards.",
                    "A validating node rejects a block that pays a reward above the rules for that block height.",
                    "Compare peers after editing the reward in one simulator node."))
    );

    private static QuestionCopy englishQuestion(String prompt, String first, String second, String third,
                                                String fourth, String explanation, String tip) {
        return new QuestionCopy(prompt, List.of(first, second, third, fourth), explanation, tip);
    }

    private final ConceptRepository conceptRepository;
    private final LabMissionRepository labMissionRepository;
    private final SessionLabMissionRepository sessionLabMissionRepository;
    private final AdaptiveQuestionRepository adaptiveQuestionRepository;
    private final LearnerConceptMasteryRepository masteryRepository;
    private final AssessmentRunRepository runRepository;
    private final AssessmentItemTelemetryRepository telemetryRepository;
    private final LearnerSessionRepository sessionRepository;
    private final ReaBlockchainService reaBlockchainService;
    private final ObjectMapper objectMapper;
    private final GeminiAnalysis geminiAnalysis;

    public AdaptiveAiAssessmentService(
            ConceptRepository conceptRepository,
            LabMissionRepository labMissionRepository,
            SessionLabMissionRepository sessionLabMissionRepository,
            AdaptiveQuestionRepository adaptiveQuestionRepository,
            LearnerConceptMasteryRepository masteryRepository,
            AssessmentRunRepository runRepository,
            AssessmentItemTelemetryRepository telemetryRepository,
            LearnerSessionRepository sessionRepository,
            ReaBlockchainService reaBlockchainService,
            ObjectMapper objectMapper,
            @Value("${GEMINI_API_KEY:}") String geminiApiKey,
            @Value("${GEMINI_MODEL:}") String geminiModel
    ) {
        this.conceptRepository = conceptRepository;
        this.labMissionRepository = labMissionRepository;
        this.sessionLabMissionRepository = sessionLabMissionRepository;
        this.adaptiveQuestionRepository = adaptiveQuestionRepository;
        this.masteryRepository = masteryRepository;
        this.runRepository = runRepository;
        this.telemetryRepository = telemetryRepository;
        this.sessionRepository = sessionRepository;
        this.reaBlockchainService = reaBlockchainService;
        this.objectMapper = objectMapper;
        this.geminiAnalysis = new GeminiAnalysis(geminiApiKey, geminiModel, objectMapper,
                URI.create("https://generativelanguage.googleapis.com/v1beta/models/"), Duration.ofSeconds(10));
    }

    @Transactional
    public AdaptiveDashboardResponse getDashboard(UUID sessionId) {
        ensureSessionAndMasteryInitialized(sessionId);
        List<ConceptEntity> concepts = conceptRepository.findAllByOrderByDisplayOrderAsc();
        Map<String, LearnerConceptMasteryEntity> masteryMap = masteryRepository.findBySessionId(sessionId)
                .stream()
                .collect(Collectors.toMap(LearnerConceptMasteryEntity::getConceptId, m -> m));

        List<LabMissionEntity> allMissions = labMissionRepository.findAllByOrderByConceptIdAscMissionOrderAsc();
        Set<String> completedMissions = sessionLabMissionRepository.findBySessionId(sessionId)
                .stream()
                .map(SessionLabMissionEntity::getMissionId)
                .collect(Collectors.toSet());

        Map<String, List<LabMissionDto>> missionsByConcept = new LinkedHashMap<>();
        for (ConceptEntity c : concepts) {
            missionsByConcept.put(c.getId(), new ArrayList<>());
        }
        for (LabMissionEntity m : allMissions) {
            missionsByConcept.computeIfAbsent(m.getConceptId(), k -> new ArrayList<>())
                    .add(new LabMissionDto(
                            m.getId(),
                            m.getConceptId(),
                            m.getMissionOrder(),
                            m.getTitle(),
                            m.getInstruction(),
                            m.getVerificationRule(),
                            completedMissions.contains(m.getId())
                    ));
        }

        List<AssessmentRunEntity> runs = runRepository.findBySessionIdOrderByCreatedAtDesc(sessionId);
        boolean diagnosticCompleted = runs.stream()
                .anyMatch(r -> "DIAGNOSTIC".equals(r.getAssessmentType()) && "COMPLETED".equals(r.getStatus()));

        int currentGlobalLevel = computeGlobalLevel(runs, masteryMap.values());

        List<ConceptMasteryDto> conceptStats = new ArrayList<>();
        double thetaSum = 0.0;
        double masterySum = 0.0;

        for (ConceptEntity concept : concepts) {
            LearnerConceptMasteryEntity m = masteryMap.get(concept.getId());
            List<LabMissionDto> cm = missionsByConcept.getOrDefault(concept.getId(), List.of());
            int doneCount = (int) cm.stream().filter(LabMissionDto::completed).count();

            thetaSum += m.getTheta();
            masterySum += m.getMasteryProb();

            String errorDesc = m.getDominantErrorTag() != null
                    ? ERROR_DESCRIPTIONS.get(m.getDominantErrorTag())
                    : null;

            conceptStats.add(new ConceptMasteryDto(
                    concept.getId(),
                    concept.getActivityTitle(),
                    round2(m.getTheta()),
                    (int) Math.round(m.getMasteryProb() * 100.0),
                    m.getUnlockedLevel(),
                    m.getAttemptsCount(),
                    m.getCorrectCount(),
                    m.getAvgResponseTimeMs(),
                    round2(m.getAvgOptionSwitches()),
                    m.getCurrentStreak(),
                    m.getDominantErrorTag(),
                    errorDesc,
                    m.getLastBehaviorProfile(),
                    doneCount,
                    cm.size()
            ));
        }

        List<AssessmentItemTelemetryEntity> recentTelemetryEntities = telemetryRepository
                .findBySessionIdOrderByAnsweredAtDesc(sessionId);

        long globalAvgTime = recentTelemetryEntities.isEmpty() ? 0 : Math.round(
                recentTelemetryEntities.stream().mapToLong(AssessmentItemTelemetryEntity::getResponseTimeMs).average().orElse(0)
        );
        double hesitationRate = recentTelemetryEntities.isEmpty() ? 0.0 : round2(
                recentTelemetryEntities.stream().filter(t -> t.getOptionSwitches() >= 1 || t.getResponseTimeMs() > 25_000).count()
                        * 100.0 / recentTelemetryEntities.size()
        );
        int calibrationScore = computeMetacognitiveCalibration(recentTelemetryEntities);
        String dominantBehavior = computeDominantBehavior(recentTelemetryEntities);

        List<AssessmentRunSummaryDto> runSummaries = runs.stream()
                .filter(r -> "COMPLETED".equals(r.getStatus()))
                .limit(8)
                .map(r -> {
                    AssessmentNarrative narrative = readAssessmentNarrative(r.getAiDiagnosis());
                    return new AssessmentRunSummaryDto(
                        r.getId(),
                        r.getAssessmentType(),
                        r.getTargetLevel(),
                        r.getScorePercent(),
                        r.getCorrectCount(),
                        r.getTotalQuestions(),
                        r.getLevelBefore(),
                        r.getLevelAfter(),
                        r.getBehaviorProfile(),
                        narrative.ptBr(),
                        narrative.en(),
                        r.getNextStepRecommendation(),
                        r.getCompletedAt()
                    );
                })
                .toList();

        List<TelemetryItemDto> telemetryDtos = recentTelemetryEntities.stream()
                .limit(18)
                .map(t -> new TelemetryItemDto(
                        t.getQuestionId(),
                        t.getConceptId(),
                        t.getDifficultyLevel(),
                        t.isCorrect(),
                        t.getResponseTimeMs(),
                        t.getOptionSwitches(),
                        t.getConfidenceLevel(),
                        t.getBehaviorFlag(),
                        t.getDetectedErrorTag(),
                        round2(t.getThetaBefore()),
                        round2(t.getThetaAfter()),
                        (int) Math.round(t.getMasteryAfter() * 100.0)
                ))
                .toList();

        Optional<AssessmentRunDto> activeRun = runs.stream()
                .filter(r -> "IN_PROGRESS".equals(r.getStatus()))
                .findFirst()
                .map(this::toRunDto);

        int overallMastery = concepts.isEmpty() ? 0 : (int) Math.round((masterySum / concepts.size()) * 100.0);
        double overallTheta = concepts.isEmpty() ? 0.0 : round2(thetaSum / concepts.size());

        String aiSummary = buildGlobalAiNarrative(
                diagnosticCompleted,
                currentGlobalLevel,
                overallMastery,
                globalAvgTime,
                hesitationRate,
                calibrationScore,
                dominantBehavior,
                conceptStats,
                completedMissions.size(),
                allMissions.size()
        );

        return new AdaptiveDashboardResponse(
                sessionId,
                diagnosticCompleted,
                currentGlobalLevel,
                LEVEL_TITLES.getOrDefault(currentGlobalLevel, "Nível " + currentGlobalLevel),
                overallMastery,
                overallTheta,
                globalAvgTime,
                hesitationRate,
                calibrationScore,
                dominantBehavior,
                completedMissions.size(),
                allMissions.size(),
                aiSummary,
                conceptStats,
                missionsByConcept,
                activeRun.orElse(null),
                runSummaries,
                telemetryDtos
        );
    }

    @Transactional
    public AdaptiveDashboardResponse completeLabMission(UUID sessionId, String missionId) {
        ensureSessionAndMasteryInitialized(sessionId);
        LabMissionEntity mission = labMissionRepository.findById(missionId)
                .orElseThrow(() -> new IllegalArgumentException("Missão de bancada não encontrada: " + missionId));

        if (sessionLabMissionRepository.findBySessionIdAndMissionId(sessionId, missionId).isEmpty()) {
            SessionLabMissionEntity record = new SessionLabMissionEntity();
            record.setSessionId(sessionId);
            record.setMissionId(missionId);
            record.setCompletedAt(Instant.now());
            sessionLabMissionRepository.save(record);

            // Bônus leve de evidência prática na probabilidade BKT do conceito
            masteryRepository.findBySessionIdAndConceptId(sessionId, mission.getConceptId())
                    .ifPresent(mastery -> {
                        double boosted = Math.min(0.96, mastery.getMasteryProb() + 0.04);
                        mastery.setMasteryProb(boosted);
                        mastery.setUpdatedAt(Instant.now());
                        masteryRepository.save(mastery);
                    });
        }
        return getDashboard(sessionId);
    }

    @Transactional
    public AssessmentRunDto startOrResumeAssessment(UUID sessionId, StartAssessmentRequest request) {
        ensureSessionAndMasteryInitialized(sessionId);
        String type = (request != null && "DIAGNOSTIC".equalsIgnoreCase(request.assessmentType()))
                ? "DIAGNOSTIC"
                : "LEVEL_PROGRESSION";

        // Se já houver uma avaliação do mesmo tipo em andamento, retoma
        List<AssessmentRunEntity> existingRuns = runRepository.findBySessionIdOrderByCreatedAtDesc(sessionId);
        for (AssessmentRunEntity run : existingRuns) {
            if ("IN_PROGRESS".equals(run.getStatus())) {
                if (run.getAssessmentType().equals(type)) {
                    return toRunDto(run);
                } else {
                    runRepository.delete(run);
                    runRepository.flush();
                }
            }
        }

        List<ConceptEntity> concepts = conceptRepository.findAllByOrderByDisplayOrderAsc();
        Map<String, LearnerConceptMasteryEntity> masteryMap = masteryRepository.findBySessionId(sessionId)
                .stream()
                .collect(Collectors.toMap(LearnerConceptMasteryEntity::getConceptId, m -> m));

        int currentLevel = computeGlobalLevel(existingRuns, masteryMap.values());
        int targetLevel = "DIAGNOSTIC".equals(type)
                ? 1
                : (request != null && request.requestedLevel() != null
                        ? Math.min(currentLevel, Math.max(1, request.requestedLevel()))
                        : currentLevel);

        List<GeneratedQuestionItem> selectedQuestions;
        if ("DIAGNOSTIC".equals(type)) {
            selectedQuestions = adaptiveQuestionRepository.findByDiagnosticTrueOrderByConceptIdAsc()
                    .stream()
                    .sorted(Comparator.comparingInt(q -> conceptOrderIndex(concepts, q.getConceptId())))
                    .map(this::fromEntity)
                    .toList();
        } else {
            selectedQuestions = buildAdaptiveQuestionSet(
                    sessionId,
                    concepts,
                    masteryMap,
                    targetLevel,
                    request != null ? request.focusConcept() : null
            );
        }

        AssessmentRunEntity run = new AssessmentRunEntity();
        run.setId(UUID.randomUUID());
        run.setSessionId(sessionId);
        run.setAssessmentType(type);
        run.setTargetLevel(targetLevel);
        run.setFocusConcept(request != null ? request.focusConcept() : null);
        run.setStatus("IN_PROGRESS");
        run.setQuestionsJson(writeQuestionsJson(selectedQuestions));
        run.setTotalQuestions(selectedQuestions.size());
        run.setAnsweredCount(0);
        run.setCorrectCount(0);
        run.setScorePercent(0);
        run.setLevelBefore(currentLevel);
        run.setLevelAfter(currentLevel);
        run.setCreatedAt(Instant.now());
        runRepository.save(run);

        return toRunDto(run);
    }

    @Transactional
    public SubmitItemResponse submitAssessmentItem(UUID sessionId, UUID runId, SubmitAssessmentItemRequest request) {
        ensureSessionAndMasteryInitialized(sessionId);
        AssessmentRunEntity run = runRepository.findById(runId)
                .orElseThrow(() -> new IllegalArgumentException("Avaliação não encontrada: " + runId));

        if (!run.getSessionId().equals(sessionId)) {
            throw new IllegalArgumentException("Esta avaliação pertence a outra sessão.");
        }

        List<GeneratedQuestionItem> questions = readQuestionsJson(run.getQuestionsJson());
        GeneratedQuestionItem question = questions.stream()
                .filter(q -> q.id().equals(request.questionId()))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Questão não pertence a esta avaliação."));

        Optional<AssessmentItemTelemetryEntity> alreadyAnswered = telemetryRepository
                .findByRunIdAndQuestionId(runId, question.id());
        if (alreadyAnswered.isPresent()) {
            AssessmentItemTelemetryEntity prev = alreadyAnswered.get();
            return new SubmitItemResponse(
                    prev.isCorrect(),
                    prev.getCorrectIndex(),
                    question.explanation(),
                    question.remediationTip(),
                    prev.getBehaviorFlag(),
                    prev.getDetectedErrorTag(),
                    round2(prev.getThetaBefore()),
                    round2(prev.getThetaAfter()),
                    (int) Math.round(prev.getMasteryAfter() * 100.0),
                    toRunDto(run)
            );
        }

        boolean isCorrect = request.selectedOption() == question.correctIndex();
        long responseTimeMs = Math.max(250L, Math.min(300_000L, request.responseTimeMs()));
        int switches = Math.max(0, request.optionSwitches());
        String confidence = normalizeConfidence(request.confidenceLevel());
        String behaviorFlag = classifyQuestionBehavior(isCorrect, responseTimeMs, switches, confidence);
        String errorTag = isCorrect ? null : extractErrorTag(question, request.selectedOption());

        LearnerConceptMasteryEntity mastery = masteryRepository
                .findBySessionIdAndConceptId(sessionId, question.conceptId())
                .orElseThrow();

        double thetaBefore = mastery.getTheta();
        double updatedTheta = updateIrtTheta(
                thetaBefore,
                question.discriminationA(),
                question.difficultyB(),
                isCorrect,
                behaviorFlag
        );
        double updatedMastery = updateBktMastery(
                mastery.getMasteryProb(),
                isCorrect,
                behaviorFlag
        );

        int prevAttempts = mastery.getAttemptsCount();
        int newAttempts = prevAttempts + 1;
        long newAvgTime = Math.round(((mastery.getAvgResponseTimeMs() * (double) prevAttempts) + responseTimeMs) / newAttempts);
        double newAvgSwitches = ((mastery.getAvgOptionSwitches() * prevAttempts) + switches) / newAttempts;

        mastery.setTheta(updatedTheta);
        mastery.setMasteryProb(updatedMastery);
        mastery.setAttemptsCount(newAttempts);
        if (isCorrect) {
            mastery.setCorrectCount(mastery.getCorrectCount() + 1);
            mastery.setCurrentStreak(mastery.getCurrentStreak() + 1);
            if (updatedMastery >= 0.72 && Objects.equals(mastery.getDominantErrorTag(), errorTag)) {
                mastery.setDominantErrorTag(null);
            } else if (mastery.getCurrentStreak() >= 2) {
                mastery.setDominantErrorTag(null);
            }
        } else {
            mastery.setCurrentStreak(0);
            if (errorTag != null) {
                mastery.setDominantErrorTag(errorTag);
            }
        }
        mastery.setAvgResponseTimeMs(newAvgTime);
        mastery.setAvgOptionSwitches(newAvgSwitches);
        mastery.setLastBehaviorProfile(behaviorFlag);
        mastery.setUnlockedLevel(computeConceptUnlockedLevel(updatedTheta, updatedMastery));
        mastery.setUpdatedAt(Instant.now());
        masteryRepository.save(mastery);

        AssessmentItemTelemetryEntity telemetry = new AssessmentItemTelemetryEntity();
        telemetry.setRunId(runId);
        telemetry.setSessionId(sessionId);
        telemetry.setQuestionId(question.id());
        telemetry.setConceptId(question.conceptId());
        telemetry.setDifficultyLevel(question.difficultyLevel());
        telemetry.setSelectedOption(request.selectedOption());
        telemetry.setCorrectIndex(question.correctIndex());
        telemetry.setCorrect(isCorrect);
        telemetry.setResponseTimeMs(responseTimeMs);
        telemetry.setOptionSwitches(switches);
        telemetry.setConfidenceLevel(confidence);
        telemetry.setDetectedErrorTag(errorTag);
        telemetry.setBehaviorFlag(behaviorFlag);
        telemetry.setThetaBefore(thetaBefore);
        telemetry.setThetaAfter(updatedTheta);
        telemetry.setMasteryAfter(updatedMastery);
        telemetry.setAnsweredAt(Instant.now());
        telemetryRepository.save(telemetry);

        List<AssessmentItemTelemetryEntity> runItems = telemetryRepository.findByRunIdOrderByIdAsc(runId);
        int answeredCount = runItems.size();
        int correctCount = (int) runItems.stream().filter(AssessmentItemTelemetryEntity::isCorrect).count();
        int scorePercent = Math.round((correctCount * 100.0f) / run.getTotalQuestions());

        run.setAnsweredCount(answeredCount);
        run.setCorrectCount(correctCount);
        run.setScorePercent(scorePercent);

        if (answeredCount >= run.getTotalQuestions()) {
            finalizeAssessmentRun(run, runItems);
        }
        runRepository.save(run);

        return new SubmitItemResponse(
                isCorrect,
                question.correctIndex(),
                question.explanation(),
                question.remediationTip(),
                behaviorFlag,
                errorTag,
                round2(thetaBefore),
                round2(updatedTheta),
                (int) Math.round(updatedMastery * 100.0),
                toRunDto(run)
        );
    }

    // ==================== Psicometria IRT 2PL + BKT + Regras de Progressão ====================

    private String classifyQuestionBehavior(
            boolean isCorrect,
            long responseTimeMs,
            int optionSwitches,
            String confidence
    ) {
        if (isCorrect) {
            if (responseTimeMs <= 18_000 && optionSwitches == 0 && !"LOW".equals(confidence)) {
                return "MAESTRIA_FLUIDA";
            }
            if ("LOW".equals(confidence) || optionSwitches >= 3) {
                return "ACERTO_INCERTO";
            }
            return "ACERTO_ANALITICO";
        } else {
            if (responseTimeMs < 3_800) {
                return "CHUTE_IMPULSIVO";
            }
            if ("HIGH".equals(confidence)) {
                return "CONCEPCAO_EQUIVOCADA";
            }
            if (responseTimeMs > 28_000 || optionSwitches >= 2) {
                return "SOBRECARGA_COGNITIVA";
            }
            return "LACUNA_CONCEITUAL";
        }
    }

    private double updateIrtTheta(
            double theta,
            double a,
            double b,
            boolean isCorrect,
            String behaviorFlag
    ) {
        double p = 1.0 / (1.0 + Math.exp(-a * (theta - b)));
        double y = isCorrect ? 1.0 : 0.0;
        double weight = switch (behaviorFlag) {
            case "MAESTRIA_FLUIDA" -> 1.15;
            case "ACERTO_INCERTO" -> 0.65;
            case "CHUTE_IMPULSIVO" -> 0.85;
            case "CONCEPCAO_EQUIVOCADA" -> 1.20;
            default -> 1.0;
        };
        double fisherInfo = a * a * p * (1.0 - p);
        double step = (0.58 * weight * a * (y - p)) / (1.0 + 0.25 * fisherInfo);
        return Math.max(-3.0, Math.min(3.0, theta + step));
    }

    private double updateBktMastery(double priorL, boolean isCorrect, String behaviorFlag) {
        double pGuess = switch (behaviorFlag) {
            case "ACERTO_INCERTO" -> 0.35;
            case "MAESTRIA_FLUIDA" -> 0.14;
            default -> 0.22;
        };
        double pSlip = switch (behaviorFlag) {
            case "CHUTE_IMPULSIVO" -> 0.24;
            case "CONCEPCAO_EQUIVOCADA" -> 0.06;
            default -> 0.12;
        };
        double pTransit = 0.16;

        double posterior;
        if (isCorrect) {
            double num = priorL * (1.0 - pSlip);
            double den = num + (1.0 - priorL) * pGuess;
            posterior = den > 0 ? num / den : priorL;
        } else {
            double num = priorL * pSlip;
            double den = num + (1.0 - priorL) * (1.0 - pGuess);
            posterior = den > 0 ? num / den : priorL;
        }
        double next = posterior + (1.0 - posterior) * pTransit;
        return Math.max(0.05, Math.min(0.98, next));
    }

    private int computeConceptUnlockedLevel(double theta, double masteryProb) {
        if (theta >= 1.45 && masteryProb >= 0.84) return 5;
        if (theta >= 0.80 && masteryProb >= 0.73) return 4;
        if (theta >= 0.10 && masteryProb >= 0.58) return 3;
        if (theta >= -0.65 && masteryProb >= 0.42) return 2;
        return 1;
    }

    private int computeGlobalLevel(
            List<AssessmentRunEntity> runs,
            Iterable<LearnerConceptMasteryEntity> masteries
    ) {
        for (AssessmentRunEntity run : runs) {
            if ("COMPLETED".equals(run.getStatus())) {
                return run.getLevelAfter();
            }
        }
        double avgLevel = 1.0;
        int n = 0;
        for (LearnerConceptMasteryEntity m : masteries) {
            avgLevel += m.getUnlockedLevel();
            n++;
        }
        return n == 0 ? 1 : Math.max(1, Math.min(5, (int) Math.round(avgLevel / (n + 1))));
    }

    private void finalizeAssessmentRun(
            AssessmentRunEntity run,
            List<AssessmentItemTelemetryEntity> items
    ) {
        run.setStatus("COMPLETED");
        run.setCompletedAt(Instant.now());

        String domBehavior = computeDominantBehavior(items);
        run.setBehaviorProfile(domBehavior);

        int before = run.getLevelBefore();
        int after = before;
        int score = run.getScorePercent();
        long impulsiveCount = items.stream().filter(i -> "CHUTE_IMPULSIVO".equals(i.getBehaviorFlag())).count();

        if ("DIAGNOSTIC".equals(run.getAssessmentType())) {
            if (score >= 83 && impulsiveCount == 0) {
                after = 3;
            } else if (score >= 50) {
                after = 2;
            } else {
                after = 1;
            }
        } else {
            // Progressão gradual: avança +1 nível por avaliação quando demonstra consistência (>= 67% sem excesso de impulsividade)
            if (score >= 67 && impulsiveCount <= 1 && run.getTargetLevel() >= before) {
                after = Math.min(5, before + 1);
            } else if (score < 34 && before > 1) {
                after = before - 1;
            } else {
                after = before;
            }
        }
        run.setLevelAfter(after);

        long avgTimeMs = Math.round(items.stream().mapToLong(AssessmentItemTelemetryEntity::getResponseTimeMs).average().orElse(0));
        double avgSwitches = round2(items.stream().mapToInt(AssessmentItemTelemetryEntity::getOptionSwitches).average().orElse(0));

        List<String> weakConcepts = items.stream()
                .filter(i -> !i.isCorrect())
                .map(AssessmentItemTelemetryEntity::getConceptId)
                .distinct()
                .toList();

        List<String> detectedErrors = items.stream()
                .map(AssessmentItemTelemetryEntity::getDetectedErrorTag)
                .filter(Objects::nonNull)
                .map(ERROR_DESCRIPTIONS::get)
                .filter(Objects::nonNull)
                .distinct()
                .toList();

        final int finalAfter = after;
        String diagnosis = geminiAnalysis.summarize(new AnonymousAssessmentScores(score, before, finalAfter))
                .map(this::writeAssessmentNarrative)
                .orElseGet(() -> buildDeterministicRunDiagnosis(
                        score, before, finalAfter, avgTimeMs, avgSwitches, domBehavior, weakConcepts, detectedErrors));
        run.setAiDiagnosis(diagnosis);
        run.setNextStepRecommendation(buildNextStepRecommendation(after, before, weakConcepts, score));
    }

    // ==================== Seleção Adaptativa + Síntese Dinâmica de Questões (IA / Paramétrica) ====================

    private List<GeneratedQuestionItem> buildAdaptiveQuestionSet(
            UUID sessionId,
            List<ConceptEntity> concepts,
            Map<String, LearnerConceptMasteryEntity> masteryMap,
            int targetLevel,
            String focusConcept
    ) {
        Set<String> previouslyAnsweredIds = telemetryRepository.findBySessionIdOrderByAnsweredAtDesc(sessionId)
                .stream()
                .map(AssessmentItemTelemetryEntity::getQuestionId)
                .collect(Collectors.toSet());

        List<AdaptiveQuestionEntity> bank = adaptiveQuestionRepository.findAllByOrderByDifficultyLevelAscConceptIdAsc();

        // Ordena conceitos priorizando: foco explícito > presença de erro dominante > menor probabilidade BKT
        List<ConceptEntity> prioritized = new ArrayList<>(concepts);
        prioritized.sort((a, b) -> {
            if (focusConcept != null) {
                if (a.getId().equals(focusConcept) && !b.getId().equals(focusConcept)) return -1;
                if (b.getId().equals(focusConcept) && !a.getId().equals(focusConcept)) return 1;
            }
            LearnerConceptMasteryEntity ma = masteryMap.get(a.getId());
            LearnerConceptMasteryEntity mb = masteryMap.get(b.getId());
            boolean errA = ma.getDominantErrorTag() != null;
            boolean errB = mb.getDominantErrorTag() != null;
            if (errA != errB) return errA ? -1 : 1;
            return Double.compare(ma.getMasteryProb(), mb.getMasteryProb());
        });

        List<GeneratedQuestionItem> selected = new ArrayList<>();
        Set<String> chosenIds = new HashSet<>();

        // Gera 6 questões calibradas ao nível do aluno:
        // - 4 questões do banco curado ajustadas à Zona de Desenvolvimento Proximal de cada conceito
        // - 2 questões inéditas sintetizadas dinamicamente (com hashes/blocos/saldos reais gerados na hora!)
        for (int i = 0; i < prioritized.size() && selected.size() < 4; i++) {
            ConceptEntity concept = prioritized.get(i);
            LearnerConceptMasteryEntity cm = masteryMap.get(concept.getId());
            int desiredLevel = calibrateConceptTargetLevel(targetLevel, cm);

            Optional<AdaptiveQuestionEntity> candidate = bank.stream()
                    .filter(q -> q.getConceptId().equals(concept.getId()))
                    .filter(q -> !previouslyAnsweredIds.contains(q.getId()) && !chosenIds.contains(q.getId()))
                    .min(Comparator.comparingInt(q -> Math.abs(q.getDifficultyLevel() - desiredLevel)));

            if (candidate.isPresent()) {
                AdaptiveQuestionEntity q = candidate.get();
                chosenIds.add(q.getId());
                selected.add(fromEntity(q));
            } else {
                GeneratedQuestionItem dynamic = synthesizeLiveScenarioQuestion(concept.getId(), desiredLevel, cm.getDominantErrorTag());
                chosenIds.add(dynamic.id());
                selected.add(dynamic);
            }
        }

        // Completa até 6 questões com cenários práticos parametrizados nos conceitos prioritários/avançados
        int idx = 0;
        while (selected.size() < 6) {
            ConceptEntity concept = prioritized.get((idx + 4) % prioritized.size());
            LearnerConceptMasteryEntity cm = masteryMap.get(concept.getId());
            int desiredLevel = calibrateConceptTargetLevel(targetLevel, cm);
            GeneratedQuestionItem dynamic = synthesizeLiveScenarioQuestion(concept.getId(), desiredLevel, cm.getDominantErrorTag());
            selected.add(dynamic);
            idx++;
        }

        return selected;
    }

    private int calibrateConceptTargetLevel(int globalTargetLevel, LearnerConceptMasteryEntity cm) {
        if (cm.getDominantErrorTag() != null && cm.getMasteryProb() < 0.45) {
            return Math.max(1, globalTargetLevel - 1);
        }
        if (cm.getMasteryProb() >= 0.80 && cm.getCurrentStreak() >= 2) {
            return Math.min(5, globalTargetLevel + 1);
        }
        return Math.max(1, Math.min(5, globalTargetLevel));
    }

    private GeneratedQuestionItem synthesizeLiveScenarioQuestion(
            String conceptId,
            int level,
            String targetErrorTag
    ) {
        ThreadLocalRandom rng = ThreadLocalRandom.current();
        String uid = "dyn-" + conceptId + "-l" + level + "-" + UUID.randomUUID().toString().substring(0, 6);
        double b = -1.4 + (level - 1) * 0.82;
        double a = 1.15 + (level * 0.12);

        return switch (conceptId) {
            case "hash" -> {
                String sample = "Transacao #" + rng.nextInt(100, 999);
                String realHash = reaBlockchainService.sha256(sample);
                String prefix8 = realHash.substring(0, 8);
                yield new GeneratedQuestionItem(
                        uid,
                        "hash",
                        level,
                        a,
                        b,
                        "Cenário dinâmico · Ao calcular SHA-256(\"" + sample + "\") o resultado começa com \"" + prefix8
                                + "...\" (64 hex). Se recalculirmos exatamente \"" + sample + "\" em outro nó e depois testarmos \"" + sample + " \" (com espaço final):",
                        List.of(
                                "O primeiro cálculo repete exatamente \"" + prefix8 + "...\" e o segundo gera outro hash de 64 caracteres com efeito avalanche.",
                                "O espaço final é ignorado, mantendo \"" + prefix8 + "...\" nos dois casos.",
                                "O segundo hash passa a ter 65 caracteres por causa do espaço extra.",
                                "Cada nó obtém um prefixo diferente mesmo para \"" + sample + "\" sem espaço."
                        ),
                        0,
                        List.of("", "AVALANCHE_LINEAR", "VARIABLE_LENGTH_MYTH", "NONDETERMINISTIC_MYTH"),
                        "SHA-256 é determinístico entre quaisquer nós para bytes idênticos (\"" + prefix8 + "...\"), mas adicionar 1 byte de espaço (0x20) muda radicalmente os 256 bits mantendo 64 hexadecimais.",
                        "Teste entradas com e sem espaço final no menu Hash SHA-256."
                ).withEnglish(englishQuestion(
                        "The SHA-256 hash of \"" + sample + "\" begins with " + prefix8
                                + ". What happens if another node hashes the same input and then adds a trailing space?",
                        "The same input gives " + prefix8 + "…, and the trailing space gives a different 64-digit hash.",
                        "The trailing space is ignored, so both hashes are the same.",
                        "Adding a space makes the hash 65 digits long.",
                        "Identical inputs give a different prefix on each node.",
                        "SHA-256 is deterministic for identical bytes. Adding a single space changes the hash without changing its length.",
                        "Compare inputs with and without a trailing space in the hash lab."
                ));
            }
            case "block" -> {
                int zeros = Math.min(4, Math.max(2, level >= 4 ? 4 : 3));
                long expectedAvg = (long) Math.pow(16, zeros);
                String zeroStr = "0".repeat(zeros);
                yield new GeneratedQuestionItem(
                        uid,
                        "block",
                        level,
                        a,
                        b,
                        "Cenário dinâmico · Um bloco foi configurado com dificuldade de " + zeros + " zeros hexadecimais iniciais (\"" + zeroStr
                                + "\"). Qual é a probabilidade teórica por tentativa de Nonce e a média esperada de hashes para minerá-lo?",
                        List.of(
                                "Probabilidade de 1 em " + expectedAvg + " (16^" + zeros + "), exigindo em média ~" + expectedAvg + " tentativas de Nonce.",
                                "Probabilidade de 1 em " + (zeros * 10) + ", exigindo no máximo " + (zeros * 10) + " tentativas.",
                                "Probabilidade de 1 em " + (1L << zeros) + " (2^" + zeros + "), pois cada caractere hexadecimal vale 1 bit.",
                                "Exatamente 1 tentativa se o Nonce inicial for igual ao número do bloco."
                        ),
                        0,
                        List.of("", "LINEAR_DIFFICULTY_ERROR", "BINARY_VS_HEX_FACTOR_ERROR", "ZERO_NONCE_MYTH"),
                        "Cada zero hexadecimal fixa 4 bits (16 valores possíveis). Para " + zeros + " zeros, o espaço médio de busca é 16^" + zeros + " = " + expectedAvg + " tentativas.",
                        "Ajuste o seletor de dificuldade no menu Bloco & Mineração e compare as tentativas medidas."
                ).withEnglish(englishQuestion(
                        "A block requires " + zeros + " leading hexadecimal zeros (\"" + zeroStr
                                + "\"). What are the odds per nonce attempt and the expected number of attempts?",
                        "1 in " + expectedAvg + ", with about " + expectedAvg + " attempts on average.",
                        "1 in " + (zeros * 10) + ", with at most " + (zeros * 10) + " attempts.",
                        "1 in " + (1L << zeros) + ", because each hexadecimal character is one bit.",
                        "Exactly one attempt if the starting nonce is the block number.",
                        "Each required hexadecimal zero adds a factor of 16. The expected work is 16^" + zeros + " = " + expectedAvg + ".",
                        "Change the difficulty in the mining lab and compare attempts."
                ));
            }
            case "chain" -> {
                int totalBlocks = 5;
                int tamperedBlock = rng.nextInt(1, 4); // 1, 2 ou 3
                int affectedCount = totalBlocks - tamperedBlock + 1;
                yield new GeneratedQuestionItem(
                        uid,
                        "chain",
                        level,
                        a,
                        b,
                        "Cenário dinâmico · Em uma cadeia válida de " + totalBlocks + " blocos (#1 a #" + totalBlocks
                                + "), um usuário altera os dados do Bloco #" + tamperedBlock + ". Quantos blocos ficam inválidos imediatamente e quantos precisam ser re-minerados em ordem para restaurar a PoW de toda a cadeia?",
                        List.of(
                                affectedCount + " blocos ficam inválidos (do #" + tamperedBlock + " ao #" + totalBlocks + ") e todos esses " + affectedCount + " blocos precisam ser re-minerados sequencialmente.",
                                "Apenas 1 bloco (#" + tamperedBlock + ") fica inválido e basta minerá-lo para curar os demais.",
                                tamperedBlock + " blocos ficam inválidos (do #1 ao #" + tamperedBlock + ").",
                                "Todos os blocos permanecem verdes se o Nonce do #" + tamperedBlock + " não for editado."
                        ),
                        0,
                        List.of("", "CASCADE_AUTO_HEAL_MYTH", "BACKWARD_CASCADE_ERROR", "ISOLATED_TAMPER_ERROR"),
                        "Alterar o Bloco #" + tamperedBlock + " modifica seu hash e rompe em cascata os campos Prévio até o Bloco #" + totalBlocks + ", exigindo re-minerar todos os " + affectedCount + " blocos afetados.",
                        "Simule a edição do Bloco #" + tamperedBlock + " no menu Blockchain (Cadeia)."
                ).withEnglish(englishQuestion(
                        "In a chain of " + totalBlocks + " valid blocks, the data in block " + tamperedBlock
                                + " changes. How many blocks lose valid proof of work and must be mined again?",
                        affectedCount + " blocks, from " + tamperedBlock + " through " + totalBlocks + ".",
                        "Only block " + tamperedBlock + ".",
                        tamperedBlock + " blocks, from block 1 through " + tamperedBlock + ".",
                        "None, as long as the nonce in block " + tamperedBlock + " stays the same.",
                        "Changing one block affects its own hash and every following block's previous-hash reference.",
                        "Try changing block " + tamperedBlock + " in the blockchain lab."
                ));
            }
            case "distributed" -> {
                String honestTip = reaBlockchainService.sha256("honest-" + rng.nextInt(1000)).substring(0, 10);
                String forgedTip = reaBlockchainService.sha256("forged-" + rng.nextInt(1000)).substring(0, 10);
                yield new GeneratedQuestionItem(
                        uid,
                        "distributed",
                        level,
                        a,
                        b,
                        "Cenário dinâmico · Na auditoria de 3 nós com todos os blocos exibindo prefixo \"0000\", observamos os hashes do Bloco #5: Peer A = \""
                                + honestTip + "...\", Peer B = \"" + forgedTip + "...\" e Peer C = \"" + honestTip + "...\". Qual é o diagnóstico correto da rede?",
                        List.of(
                                "Peer A e Peer C formam consenso majoritário (2/3); Peer B possui histórico divergente re-minerado isoladamente e deve sincronizar com A/C.",
                                "Como Peer B também começa com \"0000\", os três históricos são aceitos como iguais.",
                                "A rede inteira é invalidada porque 1 dos 3 nós divergiu.",
                                "Peer B vence automaticamente porque re-minerou mais recentemente."
                        ),
                        0,
                        List.of("", "CONSENSUS_LOCAL_POW_SUFFICIENT_ERROR", "GLOBAL_CORRUPTION_MYTH", "SINGLE_NODE_MAJORITY_ERROR"),
                        "Mesmo que o Peer B tenha refeito sua Prova de Trabalho local, seu hash acumulado (\"" + forgedTip + "...\") diverge do consenso 2/3 (\"" + honestTip + "...\").",
                        "Teste re-minerar o Peer B adulterado no menu Rede Distribuída."
                ).withEnglish(englishQuestion(
                        "All three nodes report locally valid proof of work. Block 5 hashes are A: " + honestTip
                                + "…, B: " + forgedTip + "…, C: " + honestTip + "…. Which nodes agree?",
                        "A and C form the majority. B's different history needs to synchronize with them.",
                        "All three match because B's blocks also meet the difficulty target.",
                        "All three chains become invalid because one node diverged.",
                        "B wins automatically because it mined its blocks more recently.",
                        "Local proof of work does not make B's different final hash agree with the other two nodes.",
                        "Compare the divergent peer with the consensus panel in the network lab."
                ));
            }
            case "tokens" -> {
                int v1 = rng.nextInt(15, 45);
                int v2 = v1 * 10;
                yield new GeneratedQuestionItem(
                        uid,
                        "tokens",
                        level,
                        a,
                        b,
                        "Cenário dinâmico · No Bloco #2 do módulo Tokens, uma transferência de \"R$ " + v1
                                + ",00 (Emily → Jackson)\" é alterada no Peer A para \"R$ " + v2 + ",00\". Qual combinação de defesas detecta essa adulteração?",
                        List.of(
                                "Dupla detecção: quebra imediata do PoW nos Blocos #2 a #5 do Peer A e divergência do hash de topo frente aos Peers B e C.",
                                "Nenhuma detecção criptográfica ocorre porque os nomes Emily e Jackson foram mantidos.",
                                "Apenas o Bloco #2 fica inválido; os Blocos #3 a #5 mantêm seus hashes originais.",
                                "Os Peers B e C atualizam seus valores automaticamente para R$ " + v2 + ",00."
                        ),
                        0,
                        List.of("", "AMOUNT_EXCLUDED_FROM_HASH_ERROR", "ISOLATED_TAMPER_ERROR", "BLIND_REPLICATION_ERROR"),
                        "O valor monetário compõe a serialização JSON do Bloco #2; mudá-lo invalida a PoW local em cascata e rompe a igualdade de hash com os nós honestos.",
                        "Altere um valor em R$ no menu Tokens para comprovar os dois alertas."
                ).withEnglish(englishQuestion(
                        "In block 2 on peer A, Emily's transfer to Jackson changes from R$" + v1 + " to R$" + v2
                                + ". Which checks detect the change?",
                        "Proof of work fails for A's blocks 2–5 and A's chain tip diverges from B and C.",
                        "No check detects it because the names stayed the same.",
                        "Only block 2 loses validity and the later hashes are untouched.",
                        "Peers B and C automatically update their amount to R$" + v2 + ".",
                        "The amount is part of the block hash. Changing it affects the following blocks and consensus.",
                        "Edit a sample transfer amount in the Tokens lab and compare the checks."
                ));
            }
            default -> {
                int reward = 100;
                int sent1 = rng.nextInt(25, 45);
                int sent2 = rng.nextInt(30, 50);
                int remaining = reward - sent1 - sent2;
                int invalidAttempt = remaining + rng.nextInt(15, 40);
                yield new GeneratedQuestionItem(
                        uid,
                        "coinbase",
                        level,
                        a,
                        b,
                        "Cenário dinâmico · Sophia recebe R$ " + reward + ",00 via Coinbase no Bloco #1 (saldo inicial zero) e transfere R$ "
                                + sent1 + ",00 e R$ " + sent2 + ",00 no Bloco #2. No Bloco #3, ela tenta transferir R$ " + invalidAttempt + ",00. Qual é o resultado da auditoria?",
                        List.of(
                                "Transação inválida por saldo insuficiente: Sophia possui apenas R$ " + remaining + ",00 disponíveis antes do Bloco #3 (faltam R$ " + (invalidAttempt - remaining) + ",00).",
                                "Transação válida desde que o minerador encontre um Nonce com \"0000\" para o Bloco #3.",
                                "Transação válida porque o saldo de Sophia se renova em R$ 100,00 automaticamente mesmo sem Coinbase para ela.",
                                "Apenas o destinatário perde moedas, mantendo o bloco contabilmente válido."
                        ),
                        0,
                        List.of("", "POW_OVERRIDES_SOLVENCY_ERROR", "AUTO_MINT_DEFICIT_MYTH", "COINBASE_EDIT_HARMLESS_MYTH"),
                        "Após receber R$ " + reward + " e enviar R$ " + (sent1 + sent2) + ", restam R$ " + remaining + ",00. Tentar gastar R$ " + invalidAttempt + ",00 gera saldo negativo (-R$ " + (invalidAttempt - remaining) + ",00), violando a regra de solvência.",
                        "Use o Inspetor de Saldos Auditados no menu Coinbase & Saldos."
                ).withEnglish(englishQuestion(
                        "Sophia receives R$" + reward + " in block 1, then sends R$" + sent1 + " and R$" + sent2
                                + " in block 2. What happens when she tries to send R$" + invalidAttempt + " in block 3?",
                        "The transfer fails because she has only R$" + remaining + " left.",
                        "The transfer is valid if block 3 meets the proof-of-work target.",
                        "The transfer is valid because the balance automatically resets to R$100.",
                        "Only the recipient loses coins, so the block still passes the balance check.",
                        "The attempt exceeds Sophia's remaining balance by R$" + (invalidAttempt - remaining) + ".",
                        "Use the balance audit in the Coinbase & Balances lab."
                ));
            }
        };
    }

    // ==================== Narrativa Analítica de IA (+ Conector Gemini Opcional) ====================

    record AnonymousAssessmentScores(int scorePercent, int levelBefore, int levelAfter) {}
    record AssessmentNarrative(String ptBr, String en) {}

    private String writeAssessmentNarrative(AssessmentNarrative narrative) {
        try {
            return BILINGUAL_DIAGNOSIS + objectMapper.writeValueAsString(narrative);
        } catch (JsonProcessingException exception) {
            return narrative.ptBr();
        }
    }

    private AssessmentNarrative readAssessmentNarrative(String stored) {
        if (stored != null && stored.startsWith(BILINGUAL_DIAGNOSIS)) {
            try {
                return objectMapper.readValue(stored.substring(BILINGUAL_DIAGNOSIS.length()), AssessmentNarrative.class);
            } catch (JsonProcessingException ignored) {
                // A record without localized text can still use the assessment statistics.
            }
        }
        if (stored != null) {
            int errorPatternStart = stored.indexOf(ERROR_PATTERN_INTRO);
            if (errorPatternStart >= 0 && stored.endsWith(".")) {
                String items = stored.substring(errorPatternStart + ERROR_PATTERN_INTRO.length(), stored.length() - 1);
                String descriptions = Arrays.stream(items.split("; "))
                        .filter(item -> !item.matches("[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+"))
                        .collect(Collectors.joining("; "));
                String summary = stored.substring(0, errorPatternStart);
                stored = descriptions.isEmpty() ? summary.stripTrailing() : summary + ERROR_PATTERN_INTRO + descriptions + ".";
            }
        }
        return new AssessmentNarrative(stored, null);
    }

    static final class GeminiAnalysis {
        private static final String DEFAULT_MODEL = "gemini-2.5-flash";
        private static final String INSTRUCTIONS = """
                Escreva até três frases por idioma para uma plataforma de aprendizagem de blockchain.
                Explique a pontuação e a evolução de nível calculada pelo sistema e sugira um próximo passo geral.
                Use somente as estatísticas fornecidas. Não infira dados pessoais.
                Responda com um objeto JSON com dois campos de texto simples: ptBr (português brasileiro) e en (inglês).
                """;

        private final String apiKey;
        private final ObjectMapper json;
        private final Duration timeout;
        private final URI endpoint;
        private final HttpClient httpClient;

        GeminiAnalysis(String apiKey, String model, ObjectMapper json, URI modelBase, Duration timeout) {
            this.apiKey = apiKey.strip();
            this.json = json;
            this.timeout = timeout;
            String selectedModel = model.isBlank() ? DEFAULT_MODEL : model.strip();
            this.endpoint = selectedModel.matches("[a-zA-Z0-9][a-zA-Z0-9._-]*")
                    ? modelBase.resolve("./" + selectedModel + ":generateContent") : null;
            this.httpClient = this.apiKey.isEmpty() || endpoint == null
                    ? null : HttpClient.newBuilder().connectTimeout(timeout).build();
        }

        Optional<AssessmentNarrative> summarize(AnonymousAssessmentScores scores) {
            if (httpClient == null) return Optional.empty();
            CompletableFuture<HttpResponse<String>> pending = null;
            try {
                Map<String, Object> body = Map.of(
                        "systemInstruction", Map.of("parts", List.of(Map.of("text", INSTRUCTIONS))),
                        "contents", List.of(Map.of("parts", List.of(Map.of("text", json.writeValueAsString(scores))))),
                        "generationConfig", Map.of("responseMimeType", "application/json")
                );
                HttpRequest request = HttpRequest.newBuilder(endpoint)
                        .timeout(timeout)
                        .header("x-goog-api-key", apiKey)
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                        .build();
                pending = httpClient.sendAsync(request, HttpResponse.BodyHandlers.ofString());
                HttpResponse<String> response = pending.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
                if (response.statusCode() != 200) return Optional.empty();

                JsonNode root = json.readTree(response.body());
                if (root == null) return Optional.empty();
                JsonNode candidate = root.path("candidates").path(0);
                String finishReason = candidate.path("finishReason").asText("STOP");
                if (!"STOP".equals(finishReason)) return Optional.empty();
                List<String> parts = new ArrayList<>();
                for (JsonNode part : candidate.path("content").path("parts")) {
                    JsonNode text = part.path("text");
                    if (text.isTextual() && !part.path("thought").asBoolean()) parts.add(text.asText().strip());
                }
                JsonNode summary = json.readTree(String.join(" ", parts));
                if (summary != null && summary.path("ptBr").isTextual() && summary.path("en").isTextual()) {
                    String ptBr = summary.path("ptBr").asText().strip();
                    String en = summary.path("en").asText().strip();
                    if (!ptBr.isEmpty() && !en.isEmpty() && ptBr.length() <= 1_500 && en.length() <= 1_500) {
                        return Optional.of(new AssessmentNarrative(ptBr, en));
                    }
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            } catch (IOException | ExecutionException | TimeoutException | IllegalArgumentException ignored) {
                // Fall back without logging provider responses or configuration secrets.
            } finally {
                if (pending != null && !pending.isDone()) pending.cancel(true);
            }
            return Optional.empty();
        }
    }

    private String buildDeterministicRunDiagnosis(
            int score,
            int before,
            int after,
            long avgTimeMs,
            double avgSwitches,
            String domBehavior,
            List<String> weakConcepts,
            List<String> detectedErrors
    ) {
        StringBuilder sb = new StringBuilder();
        double avgSec = avgTimeMs / 1000.0;

        sb.append(String.format(Locale.forLanguageTag("pt-BR"),
                "Análise Estatística & Comportamental: você obteve %d%% de acerto com tempo médio de %.1fs por questão e %.1f trocas de alternativa (perfil predominante: %s). ",
                score, avgSec, avgSwitches, translateBehaviorLabel(domBehavior)));

        if (after > before) {
            sb.append(String.format(
                    "Seu índice psicométrico IRT e consistência habilitaram o avanço gradual do Nível %d para o %s! ",
                    before, LEVEL_TITLES.getOrDefault(after, "Nível " + after)));
        } else if (after < before) {
            sb.append(String.format(
                    "O sistema recalibrou sua trilha do Nível %d para o Nível %d para consolidar a base sem sobrecarga cognitiva. ",
                    before, after));
        } else {
            sb.append(String.format(
                    "Sua próxima avaliação manterá o %s com novos cenários focados nas lacunas detectadas antes de elevar a complexidade. ",
                    LEVEL_TITLES.getOrDefault(after, "Nível " + after)));
        }

        if (!detectedErrors.isEmpty()) {
            sb.append(ERROR_PATTERN_INTRO)
              .append(String.join("; ", detectedErrors.stream().limit(2).toList()))
              .append(".");
        } else if (weakConcepts.isEmpty()) {
            sb.append("Nenhuma concepção equivocada recorrente foi detectada nesta bateria.");
        }

        return sb.toString();
    }

    private String buildNextStepRecommendation(int after, int before, List<String> weakConcepts, int score) {
        if (!weakConcepts.isEmpty()) {
            String focus = weakConcepts.get(0);
            return "Pratique no menu de Laboratório correspondente a '" + focus
                    + "' (concluindo as Missões de Bancada) e inicie uma nova Avaliação de Nível " + after + " calibrada para essa habilidade.";
        }
        if (after < 5 && score >= 67) {
            return "Você desbloqueou questões mais desafiadoras! Inicie a Avaliação do "
                    + LEVEL_TITLES.getOrDefault(after, "Nível " + after) + " para testar cenários avançados.";
        }
        return "Excelente domínio! Continue gerando novas baterias de Nível " + after + " com cenários dinâmicos para manter alta proficiência.";
    }

    private String buildGlobalAiNarrative(
            boolean diagnosticCompleted,
            int currentLevel,
            int overallMastery,
            long avgTimeMs,
            double hesitationRate,
            int calibrationScore,
            String dominantBehavior,
            List<ConceptMasteryDto> conceptStats,
            int doneMissions,
            int totalMissions
    ) {
        if (!diagnosticCompleted && conceptStats.stream().allMatch(c -> c.attemptsCount() == 0)) {
            return "Aguardando dados iniciais: realize o Diagnóstico Comportamental (6 questões rápidas) ou explore as Missões de Bancada no Laboratório para que o motor estatístico IRT/BKT trace seu perfil de aprendizagem.";
        }

        ConceptMasteryDto strongest = conceptStats.stream()
                .max(Comparator.comparingInt(ConceptMasteryDto::masteryPercent))
                .orElse(null);
        ConceptMasteryDto weakest = conceptStats.stream()
                .min(Comparator.comparingInt(ConceptMasteryDto::masteryPercent))
                .orElse(null);

        return String.format(Locale.forLanguageTag("pt-BR"),
                "Perfil atual: %s (%d%% de domínio global BKT, calibração metacognitiva de %d%%, tempo médio de %.1fs/questão e taxa de hesitação de %.0f%% — padrão %s). "
                + "Ponto mais forte: %s (%d%%). Prioridade adaptativa para as próximas questões: %s (%d%%). Missões práticas concluídas na bancada: %d de %d.",
                LEVEL_TITLES.getOrDefault(currentLevel, "Nível " + currentLevel),
                overallMastery,
                calibrationScore,
                avgTimeMs / 1000.0,
                hesitationRate,
                translateBehaviorLabel(dominantBehavior),
                strongest != null ? strongest.title() : "-",
                strongest != null ? strongest.masteryPercent() : 0,
                weakest != null ? weakest.title() : "-",
                weakest != null ? weakest.masteryPercent() : 0,
                doneMissions,
                totalMissions
        );
    }

    private int computeMetacognitiveCalibration(List<AssessmentItemTelemetryEntity> items) {
        if (items.isEmpty()) return 50;
        double sum = 0.0;
        for (AssessmentItemTelemetryEntity item : items) {
            double expectedConf = switch (item.getConfidenceLevel()) {
                case "HIGH" -> 0.90;
                case "LOW" -> 0.30;
                default -> 0.65;
            };
            double actual = item.isCorrect() ? 1.0 : 0.0;
            sum += 1.0 - Math.abs(actual - expectedConf);
        }
        return (int) Math.round((sum / items.size()) * 100.0);
    }

    private String computeDominantBehavior(List<AssessmentItemTelemetryEntity> items) {
        if (items.isEmpty()) return "EM_DIAGNOSTICO";
        Map<String, Long> counts = items.stream()
                .collect(Collectors.groupingBy(AssessmentItemTelemetryEntity::getBehaviorFlag, Collectors.counting()));
        return counts.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey)
                .orElse("ACERTO_ANALITICO");
    }

    private String translateBehaviorLabel(String code) {
        if (code == null) return "Em diagnóstico";
        return switch (code) {
            case "MAESTRIA_FLUIDA" -> "Maestria fluida e segura";
            case "ACERTO_ANALITICO" -> "Raciocínio analítico cuidadoso";
            case "ACERTO_INCERTO" -> "Acerto com hesitação";
            case "CHUTE_IMPULSIVO" -> "Resposta impulsiva";
            case "CONCEPCAO_EQUIVOCADA" -> "Concepção alternativa confiante";
            case "SOBRECARGA_COGNITIVA" -> "Indecisão / sobrecarga no nível";
            case "LACUNA_CONCEITUAL" -> "Em consolidação conceitual";
            default -> "Em diagnóstico";
        };
    }

    private void ensureSessionAndMasteryInitialized(UUID sessionId) {
        if (!sessionRepository.existsById(sessionId)) {
            sessionRepository.save(new LearnerSessionEntity(sessionId, Instant.now()));
        }
        List<ConceptEntity> concepts = conceptRepository.findAllByOrderByDisplayOrderAsc();
        Set<String> existing = masteryRepository.findBySessionId(sessionId).stream()
                .map(LearnerConceptMasteryEntity::getConceptId)
                .collect(Collectors.toSet());

        for (ConceptEntity concept : concepts) {
            if (!existing.contains(concept.getId())) {
                LearnerConceptMasteryEntity m = new LearnerConceptMasteryEntity();
                m.setSessionId(sessionId);
                m.setConceptId(concept.getId());
                m.setTheta(-0.5);
                m.setMasteryProb(0.25);
                m.setUnlockedLevel(1);
                m.setUpdatedAt(Instant.now());
                masteryRepository.save(m);
            }
        }
    }

    private int conceptOrderIndex(List<ConceptEntity> concepts, String conceptId) {
        for (int i = 0; i < concepts.size(); i++) {
            if (concepts.get(i).getId().equals(conceptId)) return i;
        }
        return 99;
    }

    private String normalizeConfidence(String raw) {
        if (raw == null) return "MEDIUM";
        return switch (raw.toUpperCase(Locale.ROOT)) {
            case "LOW", "HIGH" -> raw.toUpperCase(Locale.ROOT);
            default -> "MEDIUM";
        };
    }

    private String extractErrorTag(GeneratedQuestionItem q, int selected) {
        if (q.errorTags() != null && selected >= 0 && selected < q.errorTags().size()) {
            String t = q.errorTags().get(selected);
            return (t == null || t.isBlank()) ? null : t;
        }
        return null;
    }

    private GeneratedQuestionItem fromEntity(AdaptiveQuestionEntity e) {
        List<String> tags = List.of(
                e.getErrorTagForOption(0) != null ? e.getErrorTagForOption(0) : "",
                e.getErrorTagForOption(1) != null ? e.getErrorTagForOption(1) : "",
                e.getErrorTagForOption(2) != null ? e.getErrorTagForOption(2) : "",
                e.getErrorTagForOption(3) != null ? e.getErrorTagForOption(3) : ""
        );
        return new GeneratedQuestionItem(
                e.getId(),
                e.getConceptId(),
                e.getDifficultyLevel(),
                e.getDiscriminationA(),
                e.getDifficultyB(),
                e.getPrompt(),
                e.getOptions(),
                e.getCorrectIndex(),
                tags,
                e.getExplanation(),
                e.getRemediationTip()
        );
    }

    private AssessmentRunDto toRunDto(AssessmentRunEntity run) {
        List<GeneratedQuestionItem> fullQuestions = readQuestionsJson(run.getQuestionsJson());
        AssessmentNarrative narrative = readAssessmentNarrative(run.getAiDiagnosis());
        Map<String, AssessmentItemTelemetryEntity> answeredByQuestion = telemetryRepository
                .findByRunIdOrderByIdAsc(run.getId())
                .stream()
                .collect(Collectors.toMap(AssessmentItemTelemetryEntity::getQuestionId, t -> t));

        List<AssessmentQuestionClientDto> clientQuestions = fullQuestions.stream()
                .map(q -> {
                    AssessmentItemTelemetryEntity ans = answeredByQuestion.get(q.id());
                    return new AssessmentQuestionClientDto(
                            q.id(),
                            q.conceptId(),
                            q.difficultyLevel(),
                            q.prompt(),
                            q.options(),
                            ans != null,
                            ans != null ? ans.getSelectedOption() : null,
                            ans != null ? q.correctIndex() : null,
                            ans != null ? ans.isCorrect() : null,
                            ans != null ? q.explanation() : null,
                            ans != null ? q.remediationTip() : null,
                            ans != null ? ans.getBehaviorFlag() : null,
                            localizedQuestion(q, ans != null)
                    );
                })
                .toList();

        return new AssessmentRunDto(
                run.getId(),
                run.getAssessmentType(),
                run.getTargetLevel(),
                LEVEL_TITLES.getOrDefault(run.getTargetLevel(), "Nível " + run.getTargetLevel()),
                run.getStatus(),
                run.getTotalQuestions(),
                run.getAnsweredCount(),
                run.getCorrectCount(),
                run.getScorePercent(),
                run.getLevelBefore(),
                run.getLevelAfter(),
                run.getBehaviorProfile(),
                narrative.ptBr(),
                narrative.en(),
                run.getNextStepRecommendation(),
                clientQuestions
        );
    }

    private QuestionCopy localizedQuestion(GeneratedQuestionItem question, boolean answered) {
        QuestionCopy translated = question.english() == null ? ENGLISH_BANK.get(question.id()) : question.english();
        if (translated == null || answered) return translated;
        return new QuestionCopy(translated.prompt(), translated.options(), null, null);
    }

    private String writeQuestionsJson(List<GeneratedQuestionItem> items) {
        try {
            return objectMapper.writeValueAsString(items);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Erro ao serializar questões da avaliação", ex);
        }
    }

    private List<GeneratedQuestionItem> readQuestionsJson(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<List<GeneratedQuestionItem>>() {});
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Erro ao ler questões da avaliação", ex);
        }
    }

    private double round2(double val) {
        return Math.round(val * 100.0) / 100.0;
    }

    // ==================== Records de Contrato REST ====================

    public record GeneratedQuestionItem(
            String id,
            String conceptId,
            int difficultyLevel,
            double discriminationA,
            double difficultyB,
            String prompt,
            List<String> options,
            int correctIndex,
            List<String> errorTags,
            String explanation,
            String remediationTip,
            QuestionCopy english
    ) {
        private GeneratedQuestionItem(
                String id, String conceptId, int difficultyLevel, double discriminationA, double difficultyB,
                String prompt, List<String> options, int correctIndex, List<String> errorTags, String explanation, String remediationTip
        ) {
            this(id, conceptId, difficultyLevel, discriminationA, difficultyB, prompt, options, correctIndex, errorTags,
                    explanation, remediationTip, null);
        }

        private GeneratedQuestionItem withEnglish(QuestionCopy translated) {
            return new GeneratedQuestionItem(id, conceptId, difficultyLevel, discriminationA, difficultyB, prompt,
                    options, correctIndex, errorTags, explanation, remediationTip, translated);
        }
    }

    public record QuestionCopy(String prompt, List<String> options, String explanation, String remediationTip) {}

    public record LabMissionDto(
            String id,
            String conceptId,
            int missionOrder,
            String title,
            String instruction,
            String verificationRule,
            boolean completed
    ) {
    }

    public record ConceptMasteryDto(
            String conceptId,
            String title,
            double theta,
            int masteryPercent,
            int unlockedLevel,
            int attemptsCount,
            int correctCount,
            long avgResponseTimeMs,
            double avgOptionSwitches,
            int currentStreak,
            String dominantErrorTag,
            String dominantErrorDescription,
            String behaviorProfile,
            int completedMissions,
            int totalMissions
    ) {
    }

    public record AssessmentQuestionClientDto(
            String id,
            String conceptId,
            int difficultyLevel,
            String prompt,
            List<String> options,
            boolean answered,
            Integer selectedOption,
            Integer correctIndex,
            Boolean correct,
            String explanation,
            String remediationTip,
            String behaviorFlag,
            QuestionCopy english
    ) {
    }

    public record AssessmentRunDto(
            UUID runId,
            String assessmentType,
            int targetLevel,
            String targetLevelTitle,
            String status,
            int totalQuestions,
            int answeredCount,
            int correctCount,
            int scorePercent,
            int levelBefore,
            int levelAfter,
            String behaviorProfile,
            String aiDiagnosis,
            String aiDiagnosisEn,
            String nextStepRecommendation,
            List<AssessmentQuestionClientDto> questions
    ) {
    }

    public record AssessmentRunSummaryDto(
            UUID runId,
            String assessmentType,
            int targetLevel,
            int scorePercent,
            int correctCount,
            int totalQuestions,
            int levelBefore,
            int levelAfter,
            String behaviorProfile,
            String aiDiagnosis,
            String aiDiagnosisEn,
            String nextStepRecommendation,
            Instant completedAt
    ) {
    }

    public record TelemetryItemDto(
            String questionId,
            String conceptId,
            int difficultyLevel,
            boolean correct,
            long responseTimeMs,
            int optionSwitches,
            String confidenceLevel,
            String behaviorFlag,
            String detectedErrorTag,
            double thetaBefore,
            double thetaAfter,
            int masteryPercentAfter
    ) {
    }

    public record AdaptiveDashboardResponse(
            UUID sessionId,
            boolean diagnosticCompleted,
            int globalLevel,
            String globalLevelTitle,
            int overallMasteryPercent,
            double overallTheta,
            long avgResponseTimeMs,
            double hesitationRate,
            int calibrationScore,
            String dominantBehaviorProfile,
            int completedMissionsCount,
            int totalMissionsCount,
            String aiNarrativeSummary,
            List<ConceptMasteryDto> conceptMastery,
            Map<String, List<LabMissionDto>> labMissionsByConcept,
            AssessmentRunDto activeRun,
            List<AssessmentRunSummaryDto> recentRuns,
            List<TelemetryItemDto> recentTelemetry
    ) {
    }

    public record StartAssessmentRequest(
            String assessmentType,
            Integer requestedLevel,
            String focusConcept
    ) {
    }

    public record SubmitAssessmentItemRequest(
            String questionId,
            int selectedOption,
            long responseTimeMs,
            int optionSwitches,
            String confidenceLevel
    ) {
    }

    public record SubmitItemResponse(
            boolean correct,
            int correctIndex,
            String explanation,
            String remediationTip,
            String behaviorFlag,
            String detectedErrorTag,
            double thetaBefore,
            double thetaAfter,
            int masteryPercentAfter,
            AssessmentRunDto run
    ) {
    }
}
