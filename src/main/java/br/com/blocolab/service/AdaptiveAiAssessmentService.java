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
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.ArrayList;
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
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;

@Service
public class AdaptiveAiAssessmentService {

    private static final Map<Integer, String> LEVEL_TITLES = Map.of(
            1, "Nível 1 · Iniciante",
            2, "Nível 2 · Explorador",
            3, "Nível 3 · Praticante",
            4, "Nível 4 · Especialista",
            5, "Nível 5 · Mestre"
    );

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
            ObjectMapper objectMapper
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
                    ? ERROR_DESCRIPTIONS.getOrDefault(m.getDominantErrorTag(), m.getDominantErrorTag())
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
                .map(r -> new AssessmentRunSummaryDto(
                        r.getId(),
                        r.getAssessmentType(),
                        r.getTargetLevel(),
                        r.getScorePercent(),
                        r.getCorrectCount(),
                        r.getTotalQuestions(),
                        r.getLevelBefore(),
                        r.getLevelAfter(),
                        r.getBehaviorProfile(),
                        r.getAiDiagnosis(),
                        r.getNextStepRecommendation(),
                        r.getCompletedAt()
                ))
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
            finalizeAssessmentRun(run, runItems, sessionId);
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
            List<AssessmentItemTelemetryEntity> items,
            UUID sessionId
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
                .filter(java.util.Objects::nonNull)
                .distinct()
                .map(tag -> ERROR_DESCRIPTIONS.getOrDefault(tag, tag))
                .toList();

        final int finalAfter = after;
        String aiText = tryExternalAiSummary(run, score, before, finalAfter, avgTimeMs, avgSwitches, domBehavior, weakConcepts, detectedErrors)
                .orElseGet(() -> buildDeterministicRunDiagnosis(
                        run, score, before, finalAfter, avgTimeMs, avgSwitches, domBehavior, weakConcepts, detectedErrors
                ));

        run.setAiDiagnosis(aiText);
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
                );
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
                );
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
                );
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
                );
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
                );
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
                );
            }
        };
    }

    // ==================== Narrativa Analítica de IA (+ Conector Gemini Opcional) ====================

    private Optional<String> tryExternalAiSummary(
            AssessmentRunEntity run,
            int score,
            int before,
            int after,
            long avgTimeMs,
            double avgSwitches,
            String domBehavior,
            List<String> weakConcepts,
            List<String> detectedErrors
    ) {
        String apiKey = System.getenv("GEMINI_API_KEY");
        if (apiKey == null || apiKey.isBlank()) {
            return Optional.empty();
        }
        try {
            String prompt = String.format(Locale.ROOT,
                    "Você é o tutor de IA do laboratório educacional BlockLab (blockchain). " +
                    "Escreva um parecer diagnóstico curto em português (3 a 4 frases diretas, sem markdown pesado) analisando os dados estatísticos do estudante nesta avaliação: " +
                    "Tipo=%s, Pontuação=%d%%, Nível antes=%d, Nível depois=%d, Tempo médio por questão=%.1fs, Média de trocas de alternativa=%.2f, Perfil comportamental=%s, Conceitos com erro=%s, Padrões de erro=%s.",
                    run.getAssessmentType(), score, before, after, avgTimeMs / 1000.0, avgSwitches, domBehavior, weakConcepts, detectedErrors
            );

            Map<String, Object> body = Map.of(
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt))))
            );

            String rawResponse = RestClient.create()
                    .post()
                    .uri("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);

            JsonNode root = objectMapper.readTree(rawResponse);
            String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText(null);
            if (text != null && !text.isBlank()) {
                return Optional.of(text.trim());
            }
        } catch (Exception ignored) {
            // Fallback determinístico imediato caso sem rede ou cota externa
        }
        return Optional.empty();
    }

    private String buildDeterministicRunDiagnosis(
            AssessmentRunEntity run,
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
            sb.append("Padrão conceitual identificado nos distratores: ")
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
                            ans != null ? ans.getBehaviorFlag() : null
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
                run.getAiDiagnosis(),
                run.getNextStepRecommendation(),
                clientQuestions
        );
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
            String remediationTip
    ) {
    }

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
            String behaviorFlag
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
