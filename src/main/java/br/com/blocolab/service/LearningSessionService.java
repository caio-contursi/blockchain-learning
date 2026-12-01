package br.com.blocolab.service;

import br.com.blocolab.domain.ConceptEntity;
import br.com.blocolab.domain.LearnerSessionEntity;
import br.com.blocolab.domain.PerceptionItemEntity;
import br.com.blocolab.domain.QuestionEntity;
import br.com.blocolab.domain.SessionChallengeAttemptEntity;
import br.com.blocolab.domain.SessionExperimentEntity;
import br.com.blocolab.domain.SessionPerceptionEntity;
import br.com.blocolab.domain.SessionQuizAnswerEntity;
import br.com.blocolab.dto.ApiDtos.ActivityMetaDto;
import br.com.blocolab.dto.ApiDtos.AttemptDto;
import br.com.blocolab.dto.ApiDtos.ChallengeAttemptRequest;
import br.com.blocolab.dto.ApiDtos.ConceptDto;
import br.com.blocolab.dto.ApiDtos.CurriculumResponse;
import br.com.blocolab.dto.ApiDtos.EvidenceItemDto;
import br.com.blocolab.dto.ApiDtos.PerceptionDto;
import br.com.blocolab.dto.ApiDtos.PerceptionItemDto;
import br.com.blocolab.dto.ApiDtos.PerceptionSubmitRequest;
import br.com.blocolab.dto.ApiDtos.QuestionDto;
import br.com.blocolab.dto.ApiDtos.QuizAnswerRequest;
import br.com.blocolab.dto.ApiDtos.RecommendationDto;
import br.com.blocolab.dto.ApiDtos.ScoreDto;
import br.com.blocolab.dto.ApiDtos.SessionStateResponse;
import br.com.blocolab.repository.AssessmentItemTelemetryRepository;
import br.com.blocolab.repository.AssessmentRunRepository;
import br.com.blocolab.repository.ConceptRepository;
import br.com.blocolab.repository.LearnerConceptMasteryRepository;
import br.com.blocolab.repository.LearnerSessionRepository;
import br.com.blocolab.repository.PerceptionItemRepository;
import br.com.blocolab.repository.QuestionRepository;
import br.com.blocolab.repository.SessionChallengeAttemptRepository;
import br.com.blocolab.repository.SessionExperimentRepository;
import br.com.blocolab.repository.SessionLabMissionRepository;
import br.com.blocolab.repository.SessionPerceptionRepository;
import br.com.blocolab.repository.SessionQuizAnswerRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class LearningSessionService {

    private final ConceptRepository conceptRepository;
    private final QuestionRepository questionRepository;
    private final PerceptionItemRepository perceptionItemRepository;
    private final LearnerSessionRepository sessionRepository;
    private final SessionQuizAnswerRepository quizAnswerRepository;
    private final SessionExperimentRepository experimentRepository;
    private final SessionChallengeAttemptRepository challengeAttemptRepository;
    private final SessionPerceptionRepository perceptionRepository;
    private final SessionLabMissionRepository sessionLabMissionRepository;
    private final AssessmentItemTelemetryRepository telemetryRepository;
    private final AssessmentRunRepository assessmentRunRepository;
    private final LearnerConceptMasteryRepository masteryRepository;
    private final PedagogicalRecommendationService recommendationService;

    public LearningSessionService(
            ConceptRepository conceptRepository,
            QuestionRepository questionRepository,
            PerceptionItemRepository perceptionItemRepository,
            LearnerSessionRepository sessionRepository,
            SessionQuizAnswerRepository quizAnswerRepository,
            SessionExperimentRepository experimentRepository,
            SessionChallengeAttemptRepository challengeAttemptRepository,
            SessionPerceptionRepository perceptionRepository,
            SessionLabMissionRepository sessionLabMissionRepository,
            AssessmentItemTelemetryRepository telemetryRepository,
            AssessmentRunRepository assessmentRunRepository,
            LearnerConceptMasteryRepository masteryRepository,
            PedagogicalRecommendationService recommendationService
    ) {
        this.conceptRepository = conceptRepository;
        this.questionRepository = questionRepository;
        this.perceptionItemRepository = perceptionItemRepository;
        this.sessionRepository = sessionRepository;
        this.quizAnswerRepository = quizAnswerRepository;
        this.experimentRepository = experimentRepository;
        this.challengeAttemptRepository = challengeAttemptRepository;
        this.perceptionRepository = perceptionRepository;
        this.sessionLabMissionRepository = sessionLabMissionRepository;
        this.telemetryRepository = telemetryRepository;
        this.assessmentRunRepository = assessmentRunRepository;
        this.masteryRepository = masteryRepository;
        this.recommendationService = recommendationService;
    }

    @Transactional(readOnly = true)
    public CurriculumResponse getCurriculum() {
        List<ConceptEntity> orderedConcepts = conceptRepository.findAllByOrderByDisplayOrderAsc();
        List<String> conceptOrder = orderedConcepts.stream().map(ConceptEntity::getId).toList();

        Map<String, ActivityMetaDto> activityMap = new LinkedHashMap<>();
        List<ConceptDto> conceptDtos = new ArrayList<>();

        for (ConceptEntity entity : orderedConcepts) {
            ActivityMetaDto meta = new ActivityMetaDto(
                    entity.getActivityTitle(),
                    entity.getCardSummary(),
                    entity.getDetail(),
                    entity.getGoal()
            );
            activityMap.put(entity.getId(), meta);

            List<String> prereqs = conceptOrder.stream()
                    .filter(id -> entity.getPrerequisiteIds().contains(id))
                    .toList();

            conceptDtos.add(new ConceptDto(
                    entity.getId(),
                    entity.getTitle(),
                    entity.getDescription(),
                    prereqs,
                    meta
            ));
        }

        List<QuestionDto> preQuestions = questionRepository.findByCategoryOrderByDisplayOrderAsc("PRE")
                .stream().map(this::toQuestionDto).toList();
        List<QuestionDto> postQuestions = questionRepository.findByCategoryOrderByDisplayOrderAsc("POST")
                .stream().map(this::toQuestionDto).toList();

        Map<String, List<QuestionDto>> challenges = new LinkedHashMap<>();
        for (ConceptEntity concept : orderedConcepts) {
            challenges.put(concept.getId(), new ArrayList<>());
        }
        for (QuestionEntity challenge : questionRepository.findByCategoryOrderByDisplayOrderAsc("CHALLENGE")) {
            challenges.computeIfAbsent(challenge.getConceptId(), k -> new ArrayList<>())
                    .add(toQuestionDto(challenge));
        }

        List<PerceptionItemDto> perceptionItems = perceptionItemRepository.findAllByOrderByDisplayOrderAsc()
                .stream()
                .map(item -> new PerceptionItemDto(item.getId(), item.getLabel()))
                .toList();

        return new CurriculumResponse(
                BlockchainService.GENESIS_HASH,
                conceptDtos,
                activityMap,
                preQuestions,
                postQuestions,
                challenges,
                perceptionItems
        );
    }

    @Transactional
    public SessionStateResponse getOrCreateSession(UUID sessionId) {
        ensureSessionExists(sessionId);
        return buildSessionState(sessionId);
    }

    @Transactional
    public SessionStateResponse recordQuizAnswer(UUID sessionId, QuizAnswerRequest request) {
        LearnerSessionEntity session = ensureSessionExists(sessionId);
        QuestionEntity question = questionRepository.findById(request.questionId())
                .orElseThrow(() -> new IllegalArgumentException("Questão não encontrada: " + request.questionId()));

        if (!question.getCategory().equals(request.assessmentType())) {
            throw new IllegalArgumentException("Tipo de avaliação incompatível com a questão informada.");
        }

        Instant now = Instant.now();
        SessionQuizAnswerEntity answer = quizAnswerRepository
                .findBySessionIdAndQuestionIdAndAssessmentType(sessionId, question.getId(), request.assessmentType())
                .orElseGet(SessionQuizAnswerEntity::new);

        answer.setSessionId(sessionId);
        answer.setQuestionId(question.getId());
        answer.setAssessmentType(request.assessmentType());
        answer.setSelectedOption(request.selectedOption());
        answer.setCorrect(request.selectedOption() == question.getCorrectIndex());
        answer.setAnsweredAt(now);
        quizAnswerRepository.save(answer);

        session.setUpdatedAt(now);
        sessionRepository.save(session);

        return buildSessionState(sessionId);
    }

    @Transactional
    public SessionStateResponse recordExperiment(UUID sessionId, String conceptId) {
        LearnerSessionEntity session = ensureSessionExists(sessionId);
        if (!conceptRepository.existsById(conceptId)) {
            throw new IllegalArgumentException("Módulo de experimento não encontrado: " + conceptId);
        }

        Instant now = Instant.now();
        if (experimentRepository.findBySessionIdAndConceptId(sessionId, conceptId).isEmpty()) {
            SessionExperimentEntity experiment = new SessionExperimentEntity();
            experiment.setSessionId(sessionId);
            experiment.setConceptId(conceptId);
            experiment.setCompletedAt(now);
            experimentRepository.save(experiment);
        }

        session.setUpdatedAt(now);
        sessionRepository.save(session);

        return buildSessionState(sessionId);
    }

    @Transactional
    public SessionStateResponse recordChallengeAttempt(UUID sessionId, ChallengeAttemptRequest request) {
        LearnerSessionEntity session = ensureSessionExists(sessionId);
        QuestionEntity question = questionRepository.findById(request.questionId())
                .orElseThrow(() -> new IllegalArgumentException("Desafio não encontrado: " + request.questionId()));

        if (!"CHALLENGE".equals(question.getCategory())) {
            throw new IllegalArgumentException("A questão informada não pertence aos desafios.");
        }

        challengeAttemptRepository.findBySessionIdAndQuestionId(sessionId, question.getId())
                .ifPresent(existing -> {
                    challengeAttemptRepository.delete(existing);
                    challengeAttemptRepository.flush();
                });

        Instant now = Instant.now();
        SessionChallengeAttemptEntity attempt = new SessionChallengeAttemptEntity();
        attempt.setSessionId(sessionId);
        attempt.setQuestionId(question.getId());
        attempt.setConceptId(question.getConceptId());
        attempt.setSelectedOption(request.selectedOption());
        attempt.setCorrect(request.selectedOption() == question.getCorrectIndex());
        attempt.setAttemptedAt(now);
        challengeAttemptRepository.save(attempt);

        session.setUpdatedAt(now);
        sessionRepository.save(session);

        return buildSessionState(sessionId);
    }

    @Transactional
    public SessionStateResponse recordPerception(UUID sessionId, PerceptionSubmitRequest request) {
        LearnerSessionEntity session = ensureSessionExists(sessionId);
        Map<String, Integer> ratings = request.ratings();

        int clarity = validateRating(ratings, "clarity");
        int ease = validateRating(ratings, "ease");
        int usefulness = validateRating(ratings, "usefulness");
        int confidence = validateRating(ratings, "confidence");

        Instant now = Instant.now();
        SessionPerceptionEntity perception = perceptionRepository.findById(sessionId)
                .orElseGet(SessionPerceptionEntity::new);
        perception.setSessionId(sessionId);
        perception.setClarity(clarity);
        perception.setEase(ease);
        perception.setUsefulness(usefulness);
        perception.setConfidence(confidence);
        perception.setNote(request.note() != null ? request.note().trim() : "");
        perception.setSubmittedAt(now);
        perceptionRepository.save(perception);

        session.setUpdatedAt(now);
        sessionRepository.save(session);

        return buildSessionState(sessionId);
    }

    @Transactional
    public SessionStateResponse resetSession(UUID sessionId) {
        LearnerSessionEntity session = ensureSessionExists(sessionId);
        quizAnswerRepository.deleteBySessionId(sessionId);
        experimentRepository.deleteBySessionId(sessionId);
        challengeAttemptRepository.deleteBySessionId(sessionId);
        perceptionRepository.deleteBySessionId(sessionId);
        sessionLabMissionRepository.deleteBySessionId(sessionId);
        telemetryRepository.deleteBySessionId(sessionId);
        assessmentRunRepository.deleteBySessionId(sessionId);
        masteryRepository.deleteBySessionId(sessionId);

        session.setUpdatedAt(Instant.now());
        sessionRepository.save(session);

        return buildSessionState(sessionId);
    }

    private LearnerSessionEntity ensureSessionExists(UUID sessionId) {
        return sessionRepository.findById(sessionId)
                .orElseGet(() -> sessionRepository.save(new LearnerSessionEntity(sessionId, Instant.now())));
    }

    private int validateRating(Map<String, Integer> ratings, String key) {
        Integer value = ratings != null ? ratings.get(key) : null;
        if (value == null || value < 1 || value > 5) {
            throw new IllegalArgumentException("Avaliação Likert inválida para '" + key + "' (esperado 1 a 5).");
        }
        return value;
    }

    private SessionStateResponse buildSessionState(UUID sessionId) {
        List<ConceptEntity> orderedConcepts = conceptRepository.findAllByOrderByDisplayOrderAsc();
        List<QuestionEntity> preQuestions = questionRepository.findByCategoryOrderByDisplayOrderAsc("PRE");
        List<QuestionEntity> postQuestions = questionRepository.findByCategoryOrderByDisplayOrderAsc("POST");

        Map<String, Integer> preAnswers = new LinkedHashMap<>();
        Map<String, Integer> postAnswers = new LinkedHashMap<>();
        for (SessionQuizAnswerEntity row : quizAnswerRepository.findBySessionId(sessionId)) {
            if ("PRE".equals(row.getAssessmentType())) {
                preAnswers.put(row.getQuestionId(), row.getSelectedOption());
            } else if ("POST".equals(row.getAssessmentType())) {
                postAnswers.put(row.getQuestionId(), row.getSelectedOption());
            }
        }

        Map<String, Boolean> experimented = new LinkedHashMap<>();
        for (SessionExperimentEntity exp : experimentRepository.findBySessionId(sessionId)) {
            experimented.put(exp.getConceptId(), true);
        }

        List<AttemptDto> attempts = challengeAttemptRepository
                .findBySessionIdOrderByAttemptedAtAscIdAsc(sessionId)
                .stream()
                .map(row -> new AttemptDto(
                        row.getQuestionId(),
                        row.getConceptId(),
                        row.isCorrect(),
                        row.getSelectedOption()
                ))
                .toList();

        PerceptionDto perception = perceptionRepository.findById(sessionId)
                .map(entity -> {
                    Map<String, Integer> ratings = new LinkedHashMap<>();
                    ratings.put("clarity", entity.getClarity());
                    ratings.put("ease", entity.getEase());
                    ratings.put("usefulness", entity.getUsefulness());
                    ratings.put("confidence", entity.getConfidence());
                    return new PerceptionDto(ratings, entity.getNote());
                })
                .orElse(null);

        List<EvidenceItemDto> evidence = new ArrayList<>();
        for (QuestionEntity pre : preQuestions) {
            Integer chosen = preAnswers.get(pre.getId());
            if (chosen != null) {
                evidence.add(new EvidenceItemDto(
                        pre.getId(),
                        pre.getConceptId(),
                        chosen == pre.getCorrectIndex()
                ));
            }
        }
        for (AttemptDto attempt : attempts) {
            evidence.add(new EvidenceItemDto(attempt.id(), attempt.concept(), attempt.correct()));
        }

        Map<String, RecommendationDto> recommendations = new LinkedHashMap<>();
        for (ConceptEntity concept : orderedConcepts) {
            recommendations.put(
                    concept.getId(),
                    recommendationService.recommend(concept.getId(), orderedConcepts, evidence)
            );
        }

        ScoreDto preScore = recommendationService.scoreQuestions(preQuestions, preAnswers);
        ScoreDto postScore = recommendationService.scoreQuestions(postQuestions, postAnswers);

        return new SessionStateResponse(
                sessionId,
                preAnswers,
                postAnswers,
                experimented,
                attempts,
                perception,
                preScore,
                postScore,
                recommendations,
                "PostgreSQL"
        );
    }

    private QuestionDto toQuestionDto(QuestionEntity entity) {
        return new QuestionDto(
                entity.getId(),
                entity.getConceptId(),
                entity.getPrompt(),
                entity.getOptions(),
                entity.getCorrectIndex(),
                entity.getExplanation(),
                entity.getReviewHint()
        );
    }
}
