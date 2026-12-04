package br.com.blocolab.service;

import br.com.blocolab.domain.AdaptiveQuestionEntity;
import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.domain.AssessmentItemTelemetryEntity;
import br.com.blocolab.domain.AssessmentRunEntity;
import br.com.blocolab.repository.AdaptiveQuestionRepository;
import br.com.blocolab.repository.AssessmentItemTelemetryRepository;
import br.com.blocolab.repository.AssessmentRunRepository;
import br.com.blocolab.repository.LearnerConceptMasteryRepository;
import br.com.blocolab.service.AdaptiveAiAssessmentService.GeneratedQuestionItem;
import br.com.blocolab.service.AdaptiveAiAssessmentService.SubmitAssessmentItemRequest;
import br.com.blocolab.service.FirstDiagnosticService.Answer;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Function;
import java.util.random.RandomGenerator;
import java.util.stream.Collectors;

/**
 * The 15-question adaptive test of a lab class. Each next question is chosen live from the class's bank after
 * every answer, starting from the learner's diagnostic ability. The run is saved after each answer, so closing the
 * page pauses the test and opening it again resumes at the same question.
 */
@Service
@Transactional
public class ClassTestService {
    static final String TYPE = "CLASS_TEST";
    private static final String IN_PROGRESS = "IN_PROGRESS";
    private static final String COMPLETED = "COMPLETED";
    private static final double MASTERED_SHARE = 0.66;
    private static final double PRIOR_SD = 1.0;

    private final AccountService accounts;
    private final AdaptiveAiAssessmentService assessments;
    private final AssessmentRunRepository runs;
    private final AssessmentItemTelemetryRepository telemetry;
    private final AdaptiveQuestionRepository bank;
    private final LearnerConceptMasteryRepository mastery;
    private final ObjectProvider<ClassProgress> classProgress;
    private final ActivityLogService activity;
    private final ObjectMapper json;
    private RandomGenerator random = ThreadLocalRandom.current();

    public ClassTestService(AccountService accounts, AdaptiveAiAssessmentService assessments, AssessmentRunRepository runs,
                            AssessmentItemTelemetryRepository telemetry, AdaptiveQuestionRepository bank,
                            LearnerConceptMasteryRepository mastery, ObjectProvider<ClassProgress> classProgress,
                            ActivityLogService activity, ObjectMapper json) {
        this.accounts = accounts;
        this.assessments = assessments;
        this.runs = runs;
        this.telemetry = telemetry;
        this.bank = bank;
        this.mastery = mastery;
        this.classProgress = classProgress;
        this.activity = activity;
        this.json = json;
    }

    /** For tests that need a repeatable question order. */
    void useRandom(RandomGenerator random) {
        this.random = random;
    }

    static boolean isClassTest(AssessmentRunEntity run) {
        return TYPE.equals(run.getAssessmentType());
    }

    /** Where the learner stands in each class test. */
    public List<ClassSummary> summary(AppUserEntity user) {
        List<AssessmentRunEntity> mine = runs.findBySessionIdOrderByCreatedAtDesc(user.getLearnerSessionId()).stream()
                .filter(ClassTestService::isClassTest).toList();
        return ClassProgressReportService.CLASSES.stream().map(labClass -> {
            var latest = mine.stream().filter(run -> labClass.equals(run.getFocusConcept())).findFirst();
            String status = latest.map(run -> COMPLETED.equals(run.getStatus()) ? "completed" : "in_progress")
                    .orElse("not_started");
            return new ClassSummary(labClass, finished(user, labClass), status,
                    latest.map(AssessmentRunEntity::getAnsweredCount).orElse(0),
                    latest.filter(run -> COMPLETED.equals(run.getStatus())).map(AssessmentRunEntity::getScorePercent).orElse(null));
        }).toList();
    }

    /** Starts the test, or resumes the one in progress. A finished test is shown again unless {@code retake} is set. */
    public ClassTestState start(AppUserEntity user, String labClass, boolean retake, Locale locale) {
        requireClass(labClass);
        UUID sessionId = user.getLearnerSessionId();
        accounts.lockLearningSession(sessionId);
        if (!finished(user, labClass)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Termine a aula antes de fazer o teste.");
        }
        var latest = latestRun(sessionId, labClass);
        if (latest.isPresent() && IN_PROGRESS.equals(latest.get().getStatus())) {
            return state(latest.get(), readQuestions(latest.get()), locale);
        }
        if (latest.isPresent() && !retake) {
            return state(latest.get(), readQuestions(latest.get()), locale);
        }
        return state(newRun(user, labClass), null, locale);
    }

    public ClassTestState current(AppUserEntity user, String labClass, Locale locale) {
        requireClass(labClass);
        accounts.lockLearningSession(user.getLearnerSessionId());
        var run = latestRun(user.getLearnerSessionId(), labClass)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Teste da aula não iniciado."));
        return state(run, readQuestions(run), locale);
    }

    public ClassTestState answer(AppUserEntity user, String labClass, Answer request, Locale locale) {
        requireClass(labClass);
        UUID sessionId = user.getLearnerSessionId();
        accounts.lockLearningSession(sessionId);
        AssessmentRunEntity run = latestRun(sessionId, labClass)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Teste da aula não iniciado."));
        List<GeneratedQuestionItem> questions = new ArrayList<>(readQuestions(run));
        if (!IN_PROGRESS.equals(run.getStatus()) || !questions.getLast().id().equals(request.questionId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Esta questão não é a pergunta atual.");
        }
        var answers = new ArrayList<>(telemetry.findByRunIdOrderByIdAsc(run.getId()));
        if (answers.size() != run.getAnsweredCount() || questions.size() != answers.size() + 1) {
            throw new IllegalStateException("Inconsistent class test run " + run.getId());
        }

        GeneratedQuestionItem question = questions.getLast();
        List<AbilityEstimator.Observation> prior = observations(questions, answers);
        var topicEvidence = prior.stream().filter(item -> item.topic().equals(question.conceptId())).toList();
        double priorMastery = answers.reversed().stream().filter(item -> item.getConceptId().equals(question.conceptId()))
                .findFirst().map(AssessmentItemTelemetryEntity::getMasteryAfter)
                .orElseGet(() -> mastery.findBySessionIdAndConceptId(sessionId, question.conceptId())
                        .map(m -> m.getMasteryProb()).orElse(0.2));
        var submitted = new SubmitAssessmentItemRequest(request.questionId(), request.selectedOption(),
                request.responseTimeMs(), request.optionSwitches(), request.confidence());
        var scored = assessments.scoreAnswer(run, question, submitted, topicEvidence, priorMastery);
        telemetry.save(scored);
        answers.add(scored);
        prior.add(AssessmentAbilityHistory.observation(question, scored.isCorrect()));
        run.setAnsweredCount(answers.size());
        if (scored.isCorrect()) run.setCorrectCount(run.getCorrectCount() + 1);

        if (answers.size() >= run.getTotalQuestions()) {
            complete(run, questions, answers, prior);
            activity.record("CLASS_TEST_COMPLETED", user.getId(), "class_test", labClass,
                    Map.of("score", run.getScorePercent()));
        } else {
            var pool = pool(labClass);
            var byId = pool.stream().collect(Collectors.toMap(AdaptiveQuestionEntity::getId, Function.identity()));
            List<AdaptiveQuestionEntity> served = questions.stream().map(item -> byId.get(item.id())).toList();
            var next = ClassItemSelector.select(pool, served, abilities(sessionId, prior),
                    wrongTags(answers), random).orElseThrow(
                    () -> new IllegalStateException("Not enough questions to finish the " + labClass + " test"));
            questions.add(assessments.fromEntity(next.pick()));
            run.setQuestionsJson(assessments.writeQuestionsJson(questions));
        }
        return state(run, questions, locale);
    }

    private AssessmentRunEntity newRun(AppUserEntity user, String labClass) {
        UUID sessionId = user.getLearnerSessionId();
        assessments.ensureSessionAndMasteryInitialized(sessionId);
        var pool = pool(labClass);
        if (pool.size() < ClassItemSelector.QUESTION_COUNT) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "O banco desta aula ainda não tem 15 questões.");
        }
        var first = ClassItemSelector.select(pool, List.of(), abilities(sessionId, List.of()), List.of(), random)
                .orElseThrow().pick();
        var run = new AssessmentRunEntity();
        run.setId(UUID.randomUUID());
        run.setSessionId(sessionId);
        run.setAssessmentType(TYPE);
        run.setFocusConcept(labClass);
        run.setTargetLevel(first.getDifficultyLevel());
        run.setStatus(IN_PROGRESS);
        run.setTotalQuestions(ClassItemSelector.QUESTION_COUNT);
        run.setQuestionsJson(assessments.writeQuestionsJson(List.of(assessments.fromEntity(first))));
        run.setLevelBefore(1);
        run.setLevelAfter(1);
        run.setCreatedAt(Instant.now());
        var saved = runs.saveAndFlush(run);
        activity.record("CLASS_TEST_STARTED", user.getId(), "class_test", labClass, Map.of());
        return saved;
    }

    private void complete(AssessmentRunEntity run, List<GeneratedQuestionItem> questions,
                          List<AssessmentItemTelemetryEntity> answers, List<AbilityEstimator.Observation> observations) {
        run.setStatus(COMPLETED);
        run.setCompletedAt(Instant.now());
        run.setScorePercent(Math.round(100.0f * run.getCorrectCount() / run.getTotalQuestions()));
        run.setLevelAfter(AbilityEstimator.estimate(observations).level());
        try {
            run.setPerTopicResultsJson(json.writeValueAsString(buildReport(run, questions, answers)));
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("Unable to save the class test report", failure);
        }
    }

    private ClassTestReport buildReport(AssessmentRunEntity run, List<GeneratedQuestionItem> questions,
                                        List<AssessmentItemTelemetryEntity> answers) {
        var steps = bank.findAllById(questions.stream().map(GeneratedQuestionItem::id).toList()).stream()
                .collect(Collectors.toMap(AdaptiveQuestionEntity::getId, AdaptiveQuestionEntity::getClassStep));
        Map<String, int[]> perStep = new LinkedHashMap<>();
        for (var answer : answers) {
            int[] counts = perStep.computeIfAbsent(steps.get(answer.getQuestionId()), key -> new int[2]);
            counts[0]++;
            if (answer.isCorrect()) counts[1]++;
        }
        List<StepResult> results = perStep.entrySet().stream().map(entry -> new StepResult(entry.getKey(),
                entry.getValue()[0], entry.getValue()[1],
                entry.getValue()[1] >= Math.ceil(MASTERED_SHARE * entry.getValue()[0]))).toList();
        var mistakes = answers.stream().filter(item -> item.getDetectedErrorTag() != null)
                .collect(Collectors.groupingBy(AssessmentItemTelemetryEntity::getDetectedErrorTag, Collectors.counting()));
        List<TagCount> misconceptions = mistakes.entrySet().stream()
                .map(entry -> new TagCount(entry.getKey(), entry.getValue().intValue()))
                .sorted(Comparator.comparingInt(TagCount::count).reversed().thenComparing(TagCount::tag)).limit(3).toList();
        return new ClassTestReport(run.getFocusConcept(), run.getCorrectCount(), run.getTotalQuestions(),
                run.getScorePercent(), run.getLevelAfter(), results,
                results.stream().filter(StepResult::mastered).map(StepResult::step).toList(),
                results.stream().filter(result -> !result.mastered()).map(StepResult::step).toList(), misconceptions);
    }

    private Map<String, Double> abilities(UUID sessionId, List<AbilityEstimator.Observation> observations) {
        Map<String, Double> theta = new LinkedHashMap<>();
        var byTopic = observations.stream().collect(Collectors.groupingBy(AbilityEstimator.Observation::topic));
        for (var concept : mastery.findBySessionId(sessionId)) {
            var evidence = byTopic.getOrDefault(concept.getConceptId(), List.of());
            theta.put(concept.getConceptId(), AbilityEstimator.estimate(evidence, concept.getTheta(), PRIOR_SD).theta());
        }
        return theta;
    }

    private static List<String> wrongTags(List<AssessmentItemTelemetryEntity> answers) {
        return answers.stream().map(AssessmentItemTelemetryEntity::getDetectedErrorTag)
                .filter(tag -> tag != null && !tag.isBlank()).toList();
    }

    private List<AbilityEstimator.Observation> observations(List<GeneratedQuestionItem> questions,
                                                            List<AssessmentItemTelemetryEntity> answers) {
        var byId = questions.stream().collect(Collectors.toMap(GeneratedQuestionItem::id, Function.identity()));
        return answers.stream().map(answer -> AssessmentAbilityHistory.observation(byId.get(answer.getQuestionId()),
                answer.isCorrect())).collect(Collectors.toCollection(ArrayList::new));
    }

    private List<AdaptiveQuestionEntity> pool(String labClass) {
        return bank.findByLabClassAndClassTestTrueAndStatus(labClass, "ACTIVE");
    }

    private java.util.Optional<AssessmentRunEntity> latestRun(UUID sessionId, String labClass) {
        return runs.findFirstBySessionIdAndAssessmentTypeAndFocusConceptOrderByCreatedAtDesc(sessionId, TYPE, labClass);
    }

    private List<GeneratedQuestionItem> readQuestions(AssessmentRunEntity run) {
        return assessments.readQuestionsJson(run.getQuestionsJson());
    }

    private boolean finished(AppUserEntity user, String labClass) {
        ClassProgress progress = classProgress.getIfAvailable();
        return progress != null && progress.isFinished(user.getId(), labClass);
    }

    private static void requireClass(String labClass) {
        if (!ClassProgressReportService.CLASSES.contains(labClass)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Aula desconhecida.");
        }
    }

    private ClassTestState state(AssessmentRunEntity run, List<GeneratedQuestionItem> given, Locale locale) {
        List<GeneratedQuestionItem> questions = given != null ? given : readQuestions(run);
        if (IN_PROGRESS.equals(run.getStatus())) {
            return new ClassTestState(run.getId(), run.getFocusConcept(), "in_progress", run.getAnsweredCount(),
                    run.getTotalQuestions(), display(questions.getLast(), locale), null, null);
        }
        var answers = telemetry.findByRunIdOrderByIdAsc(run.getId());
        var byQuestion = answers.stream()
                .collect(Collectors.toMap(AssessmentItemTelemetryEntity::getQuestionId, Function.identity()));
        var steps = bank.findAllById(questions.stream().map(GeneratedQuestionItem::id).toList()).stream()
                .collect(Collectors.toMap(AdaptiveQuestionEntity::getId, AdaptiveQuestionEntity::getClassStep));
        List<ReviewedAnswer> review = questions.stream().map(item -> {
            var answer = byQuestion.get(item.id());
            boolean english = usesEnglish(item, locale);
            return new ReviewedAnswer(display(item, locale), steps.get(item.id()), answer.getSelectedOption(),
                    item.correctIndex(), english ? item.english().explanation() : item.explanation(),
                    english ? item.english().remediationTip() : item.remediationTip());
        }).toList();
        ClassTestReport report;
        try {
            report = run.getPerTopicResultsJson() == null ? buildReport(run, questions, answers)
                    : json.readValue(run.getPerTopicResultsJson(), ClassTestReport.class);
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("Unable to read the class test report", failure);
        }
        return new ClassTestState(run.getId(), run.getFocusConcept(), "completed", run.getAnsweredCount(),
                run.getTotalQuestions(), null, review, report);
    }

    private Question display(GeneratedQuestionItem item, Locale locale) {
        boolean english = usesEnglish(item, locale);
        return new Question(item.id(), item.conceptId(), item.difficultyLevel(),
                english ? item.english().prompt() : item.prompt(), english ? item.english().options() : item.options());
    }

    private static boolean usesEnglish(GeneratedQuestionItem item, Locale locale) {
        return "en".equals(locale.getLanguage()) && item.english() != null;
    }

    public record Question(String id, String conceptId, int difficultyLevel, String prompt, List<String> options) {}

    public record ReviewedAnswer(Question question, String step, int selectedOption, int correctIndex,
                                 String explanation, String remediationTip) {}

    public record StepResult(String step, int answered, int correct, boolean mastered) {}

    public record TagCount(String tag, int count) {}

    public record ClassTestReport(String labClass, int correctCount, int totalQuestions, int scorePercent, int level,
                                  List<StepResult> steps, List<String> masteredSteps, List<String> practiceSteps,
                                  List<TagCount> misconceptions) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ClassTestState(UUID runId, String labClass, String status, int answeredCount, int totalQuestions,
                                 Question question, List<ReviewedAnswer> review, ClassTestReport report) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ClassSummary(String labClass, boolean classFinished, String status, int answeredCount, Integer scorePercent) {}
}
