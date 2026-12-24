package br.com.blocolab.service;

import br.com.blocolab.domain.AssessmentItemTelemetryEntity;
import br.com.blocolab.domain.AssessmentRunEntity;
import br.com.blocolab.domain.AdaptiveQuestionEntity;
import br.com.blocolab.domain.LearnerConceptMasteryEntity;
import br.com.blocolab.repository.AdaptiveQuestionRepository;
import br.com.blocolab.repository.AiItemDecisionRepository;
import br.com.blocolab.repository.AssessmentItemTelemetryRepository;
import br.com.blocolab.repository.AssessmentRunRepository;
import br.com.blocolab.repository.LearnerConceptMasteryRepository;
import br.com.blocolab.service.AdaptiveAiAssessmentService.GeneratedQuestionItem;
import br.com.blocolab.service.AdaptiveAiAssessmentService.SubmitAssessmentItemRequest;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AnonymousAssessmentScores;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AssessmentNarrative;
import br.com.blocolab.service.AiItemAdvisor.AnswerSignal;
import br.com.blocolab.service.AiItemAdvisor.Decision;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;

@Service
@Transactional
public class FirstDiagnosticService {
    private static final Logger LOGGER = LoggerFactory.getLogger(FirstDiagnosticService.class);
    private static final String TYPE = "FIRST_DIAGNOSTIC";
    private static final String IN_PROGRESS = "IN_PROGRESS";
    private static final String COMPLETED = "COMPLETED";

    private final AccountService accounts;
    private final AdaptiveAiAssessmentService assessments;
    private final AssessmentRunRepository runs;
    private final AssessmentItemTelemetryRepository telemetry;
    private final AdaptiveQuestionRepository bank;
    private final LearnerConceptMasteryRepository mastery;
    private final FirstDiagnosticPrefetch prefetch;
    private final AiItemAdvisor advisor;
    private final AiItemDecisionRepository decisions;
    private final ObjectMapper json;

    public FirstDiagnosticService(AccountService accounts, AdaptiveAiAssessmentService assessments,
                                  AssessmentRunRepository runs, AssessmentItemTelemetryRepository telemetry,
                                  AdaptiveQuestionRepository bank, LearnerConceptMasteryRepository mastery,
                                  FirstDiagnosticPrefetch prefetch, AiItemAdvisor advisor, AiItemDecisionRepository decisions,
                                  ObjectMapper json) {
        this.accounts = accounts;
        this.assessments = assessments;
        this.runs = runs;
        this.telemetry = telemetry;
        this.bank = bank;
        this.mastery = mastery;
        this.prefetch = prefetch;
        this.advisor = advisor;
        this.decisions = decisions;
        this.json = json;
    }

    public DiagnosticState start(UUID sessionId, Locale locale) {
        // The lock serializes starts, answers and account deletion for this learner.
        accounts.lockLearningSession(sessionId);
        AssessmentRunEntity run = runs.findFirstBySessionIdAndAssessmentTypeOrderByCreatedAtDesc(sessionId, TYPE)
                .orElseGet(() -> newRun(sessionId));
        return resumedState(run, locale);
    }

    public DiagnosticState current(UUID sessionId, Locale locale) {
        accounts.lockLearningSession(sessionId);
        AssessmentRunEntity run = requireRun(sessionId);
        return resumedState(run, locale);
    }

    /** The answer key. It exists only once the run is completed, and no other response carries it (ASM-08). */
    public DiagnosticReview review(UUID sessionId, Locale locale) {
        accounts.lockLearningSession(sessionId);
        AssessmentRunEntity run = requireRun(sessionId);
        if (awaitsCompletion(run)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "A revisão abre ao concluir o primeiro diagnóstico.");
        }
        var byQuestion = telemetry.findByRunIdOrderByIdAsc(run.getId()).stream()
                .collect(Collectors.toMap(AssessmentItemTelemetryEntity::getQuestionId, Function.identity()));
        List<ReviewedAnswer> review = assessments.readQuestionsJson(run.getQuestionsJson()).stream().map(item -> {
            var answer = byQuestion.get(item.id());
            boolean english = usesEnglish(item, locale);
            return new ReviewedAnswer(displayQuestion(item, locale), answer.getSelectedOption(), item.correctIndex(),
                    english ? item.english().explanation() : item.explanation(),
                    english ? item.english().remediationTip() : item.remediationTip());
        }).toList();
        return new DiagnosticReview(run.getId(), run.getTotalQuestions(), review);
    }

    public DiagnosticState answer(UUID sessionId, Answer request, Locale locale) {
        long startedAt = System.nanoTime();
        accounts.lockLearningSession(sessionId);
        AssessmentRunEntity run = requireRun(sessionId);
        List<GeneratedQuestionItem> questions = new ArrayList<>(assessments.readQuestionsJson(run.getQuestionsJson()));
        if (!awaitsCompletion(run) || !questions.getLast().id().equals(request.questionId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Esta questão não é a pergunta atual.");
        }

        var answers = new ArrayList<>(telemetry.findByRunIdOrderByIdAsc(run.getId()));
        if (answers.size() != run.getAnsweredCount() || questions.size() != answers.size() + 1) {
            throw new IllegalStateException("Inconsistent first diagnostic run " + run.getId());
        }
        GeneratedQuestionItem question = questions.getLast();
        List<AbilityEstimator.Observation> prior = observations(questions, answers);
        var topicEvidence = prior.stream().filter(item -> item.topic().equals(question.conceptId())).toList();
        double priorMastery = answers.reversed().stream().filter(answer -> answer.getConceptId().equals(question.conceptId()))
                .findFirst().map(AssessmentItemTelemetryEntity::getMasteryAfter)
                .orElseGet(() -> mastery.findBySessionIdAndConceptId(sessionId, question.conceptId())
                        .orElseThrow().getMasteryProb());
        var submitted = new SubmitAssessmentItemRequest(request.questionId(), request.selectedOption(),
                request.responseTimeMs(), request.optionSwitches(), request.confidence());
        var answer = assessments.scoreAnswer(run, question, submitted, topicEvidence, priorMastery);
        telemetry.save(answer);
        answers.add(answer);
        prior.add(AssessmentAbilityHistory.observation(question, answer.isCorrect()));
        run.setAnsweredCount(answers.size());
        if (answer.isCorrect()) run.setCorrectCount(run.getCorrectCount() + 1);
        String source;
        if (answers.size() == run.getTotalQuestions()) {
            complete(run, answers, AbilityEstimator.estimateProfile(prior));
            source = "completed";
        } else {
            var cached = prefetch.take(run.getId(), question.id(), answer.isCorrect());
            var activeChoice = cached.flatMap(decision -> bank.findById(decision.chosenId()))
                    .filter(item -> "ACTIVE".equals(item.getStatus()) && !item.isClassTest());
            GeneratedQuestionItem next;
            Decision decision;
            if (activeChoice.isPresent()) {
                next = assessments.fromEntity(activeChoice.get());
                decision = cached.orElseThrow();
                source = "prefetched";
            } else {
                Set<String> pool = pool(run);
                var selection = select(rules(run), pool, questions, AbilityEstimator.estimateProfile(prior), candidates(pool));
                next = assessments.fromEntity(selection.defaultPick());
                decision = AiItemAdvisor.statisticalPick(selection, cached.isPresent() ? "item_inactive" : "prefetch_unavailable");
                source = "synchronous";
            }
            decisions.save(run.getId(), run.getAnsweredCount(), decision);
            questions.add(next);
            run.setQuestionsJson(assessments.writeQuestionsJson(questions));
            queueNext(run, questions, () -> answers);
        }
        DiagnosticState state = state(run, questions, locale);
        LOGGER.info("first_diagnostic_answer elapsed_ms={} source={}",
                TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startedAt), source);
        return state;
    }

    private AssessmentRunEntity newRun(UUID sessionId) {
        assessments.ensureSessionAndMasteryInitialized(sessionId);
        List<AdaptiveQuestionEntity> active = bank.findByStatusAndClassTestFalse("ACTIVE");
        List<AdaptiveQuestionEntity> pooled = NextItemSelector.buildPool(active, ThreadLocalRandom.current());
        Set<String> pool = pooled.stream()
                .map(AdaptiveQuestionEntity::getId).collect(Collectors.toCollection(java.util.LinkedHashSet::new));
        var selection = select(NextItemSelector.Rules.SHORT, pool, List.of(), AbilityEstimator.estimateProfile(List.of()), pooled);
        GeneratedQuestionItem first = assessments.fromEntity(selection.defaultPick());
        var run = new AssessmentRunEntity();
        run.setId(UUID.randomUUID());
        run.setSessionId(sessionId);
        run.setAssessmentType(TYPE);
        run.setTargetLevel(first.difficultyLevel());
        run.setStatus(IN_PROGRESS);
        run.setTotalQuestions(NextItemSelector.QUESTION_COUNT);
        run.setCandidatePoolJson(writePool(pool));
        run.setQuestionsJson(assessments.writeQuestionsJson(List.of(first)));
        run.setLevelBefore(1);
        run.setLevelAfter(1);
        run.setCreatedAt(Instant.now());
        AssessmentRunEntity saved = runs.saveAndFlush(run);
        decisions.save(saved.getId(), 0, AiItemAdvisor.statisticalPick(selection, "initial_medium"));
        return saved;
    }

    private AssessmentRunEntity requireRun(UUID sessionId) {
        return runs.findFirstBySessionIdAndAssessmentTypeOrderByCreatedAtDesc(sessionId, TYPE)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Primeiro diagnóstico não iniciado."));
    }

    private DiagnosticState resumedState(AssessmentRunEntity run, Locale locale) {
        List<GeneratedQuestionItem> questions = assessments.readQuestionsJson(run.getQuestionsJson());
        UUID runId = run.getId();
        int answeredCount = run.getAnsweredCount();
        queueNext(run, questions, () -> {
            var answers = telemetry.findByRunIdOrderByIdAsc(runId);
            return answers.subList(0, Math.min(answeredCount, answers.size()));
        });
        return state(run, questions, locale);
    }

    private void queueNext(AssessmentRunEntity run, List<GeneratedQuestionItem> questions,
                           Supplier<List<AssessmentItemTelemetryEntity>> history) {
        if (!awaitsCompletion(run) || questions.size() == run.getTotalQuestions()) return;
        List<GeneratedQuestionItem> served = List.copyOf(questions);
        GeneratedQuestionItem current = served.getLast();
        NextItemSelector.Rules rules = rules(run);
        Set<String> pool = pool(run);
        prefetch.schedule(run.getId(), current.id(), () -> {
            List<AssessmentItemTelemetryEntity> answers = history.get();
            return new ForecastInput(observations(served, answers),
                    answers.stream().map(AnswerSignal::from).toList(), candidates(pool));
        }, (input, correct) -> {
            var evidence = new ArrayList<>(input.observations());
            evidence.add(AssessmentAbilityHistory.observation(current, correct));
            var profile = AbilityEstimator.estimateProfile(evidence);
            return advisor.advise(select(rules, pool, served, profile, input.candidates()), profile, input.signals());
        });
    }

    private record ForecastInput(List<AbilityEstimator.Observation> observations, List<AnswerSignal> signals,
                                 List<AdaptiveQuestionEntity> candidates) {}

    /** The items the run may draw from: its stored pool, or the active bank for a run started before Goal 23. */
    private List<AdaptiveQuestionEntity> candidates(Set<String> pool) {
        return pool == null ? bank.findByStatusAndClassTestFalse("ACTIVE") : bank.findAllById(pool);
    }

    /** Picks the next item under the run's own rules. A run with a stored pool never draws outside it (ASM-07). */
    private NextItemSelector.Selection select(NextItemSelector.Rules rules, Set<String> pool,
                                             List<GeneratedQuestionItem> served, AbilityEstimator.Profile ability,
                                             List<AdaptiveQuestionEntity> candidates) {
        var counts = served.stream().collect(Collectors.toMap(GeneratedQuestionItem::conceptId, item -> 1, Integer::sum));
        var used = served.stream().map(GeneratedQuestionItem::id).collect(Collectors.toSet());
        var random = ThreadLocalRandom.current();
        return (pool == null
                ? NextItemSelector.select(rules, candidates, counts, used, ability, random)
                : NextItemSelector.selectFromPool(rules, candidates, counts, used, ability, random)).orElseThrow();
    }

    private static NextItemSelector.Rules rules(AssessmentRunEntity run) {
        return NextItemSelector.Rules.forRun(run.getTotalQuestions());
    }

    /** The run's candidate IDs, or null for a run started before Goal 23. */
    private Set<String> pool(AssessmentRunEntity run) {
        String stored = run.getCandidatePoolJson();
        if (stored == null) return null;
        try {
            return Set.copyOf(json.readValue(stored, new TypeReference<List<String>>() {}));
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Unable to read the first diagnostic pool", exception);
        }
    }

    private String writePool(Set<String> pool) {
        try {
            return json.writeValueAsString(List.copyOf(pool));
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Unable to save the first diagnostic pool", exception);
        }
    }

    private List<AbilityEstimator.Observation> observations(
            List<GeneratedQuestionItem> questions, List<AssessmentItemTelemetryEntity> answers
    ) {
        var byId = questions.stream().collect(Collectors.toMap(GeneratedQuestionItem::id, Function.identity()));
        return answers.stream().map(answer -> AssessmentAbilityHistory.observation(
                byId.get(answer.getQuestionId()), answer.isCorrect())).collect(Collectors.toCollection(ArrayList::new));
    }

    private void complete(AssessmentRunEntity run, List<AssessmentItemTelemetryEntity> answers, AbilityEstimator.Profile ability) {
        // Apply the private answers to public progress only once all answers are ready for review.
        var byConcept = mastery.findBySessionId(run.getSessionId()).stream()
                .collect(Collectors.toMap(LearnerConceptMasteryEntity::getConceptId, Function.identity()));
        for (var answer : answers) {
            assessments.applyAnswerToMastery(byConcept.get(answer.getConceptId()), answer);
        }
        run.setStatus(COMPLETED);
        run.setCompletedAt(Instant.now());
        run.setLevelAfter(ability.overall().level());
        run.setScorePercent(Math.round(100.0f * run.getCorrectCount() / run.getTotalQuestions()));
        saveReport(run, answers, ability);
    }

    private FirstDiagnosticReport saveReport(
            AssessmentRunEntity run, List<AssessmentItemTelemetryEntity> answers, AbilityEstimator.Profile ability
    ) {
        int correct = run.getCorrectCount();
        int total = run.getTotalQuestions();
        int level = ability.overall().level();
        var scores = new AnonymousAssessmentScores(run.getScorePercent(), run.getLevelBefore(), level);
        AssessmentNarrative narrative = assessments.summarizeScores(scores).orElseGet(() -> new AssessmentNarrative(
                "Você acertou %d de %d perguntas e atingiu o nível %d no diagnóstico. Pratique na bancada recomendada para trabalhar a principal lacuna."
                        .formatted(correct, total, level),
                "You answered %d of %d questions correctly and reached level %d in the diagnostic. Try the recommended workshop to build skill in your weakest topic."
                        .formatted(correct, total, level)));
        FirstDiagnosticReport report = FirstDiagnosticReport.create(ability, answers, correct, narrative);
        try {
            run.setPerTopicResultsJson(json.writeValueAsString(report));
            run.setAiDiagnosis(assessments.writeAssessmentNarrative(narrative));
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Unable to save the first diagnostic report", exception);
        }
        return report;
    }

    private FirstDiagnosticReport report(
            AssessmentRunEntity run, List<GeneratedQuestionItem> questions, List<AssessmentItemTelemetryEntity> answers
    ) {
        String stored = run.getPerTopicResultsJson();
        if (stored == null) return saveReport(run, answers, AbilityEstimator.estimateProfile(observations(questions, answers)));
        try {
            return json.readValue(stored, FirstDiagnosticReport.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Unable to read the first diagnostic report", exception);
        }
    }

    private DiagnosticState state(AssessmentRunEntity run, List<GeneratedQuestionItem> questions, Locale locale) {
        if (awaitsCompletion(run)) {
            return new DiagnosticState(run.getId(), "in_progress", run.getAnsweredCount(), run.getTotalQuestions(),
                    displayQuestion(questions.getLast(), locale), null);
        }
        List<AssessmentItemTelemetryEntity> answers = telemetry.findByRunIdOrderByIdAsc(run.getId());
        return new DiagnosticState(run.getId(), "completed", run.getAnsweredCount(), run.getTotalQuestions(),
                null, report(run, questions, answers));
    }

    private Question displayQuestion(GeneratedQuestionItem item, Locale locale) {
        boolean english = usesEnglish(item, locale);
        return new Question(item.id(), item.conceptId(), item.difficultyLevel(),
                english ? item.english().prompt() : item.prompt(), english ? item.english().options() : item.options());
    }

    private boolean usesEnglish(GeneratedQuestionItem item, Locale locale) {
        return "en".equals(locale.getLanguage()) && item.english() != null;
    }

    static boolean isFirstDiagnostic(AssessmentRunEntity run) {
        return TYPE.equals(run.getAssessmentType());
    }

    static boolean awaitsCompletion(AssessmentRunEntity run) {
        return isFirstDiagnostic(run) && IN_PROGRESS.equals(run.getStatus());
    }

    public record Answer(@NotBlank String questionId, @NotNull @Min(0) @Max(3) Integer selectedOption,
                         @NotNull Long responseTimeMs, @NotNull Integer optionSwitches, String confidence) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record DiagnosticState(UUID runId, String status, int answeredCount, int totalQuestions,
                                  Question question, FirstDiagnosticReport report) {}

    public record DiagnosticReview(UUID runId, int totalQuestions, List<ReviewedAnswer> review) {}

    public record Question(String id, String conceptId, int difficultyLevel, String prompt, List<String> options) {}

    public record ReviewedAnswer(Question question, int selectedOption, int correctIndex,
                                 String explanation, String remediationTip) {}
}
