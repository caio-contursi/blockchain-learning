package br.com.blocolab.service;

import br.com.blocolab.domain.AssessmentItemTelemetryEntity;
import br.com.blocolab.domain.AssessmentRunEntity;
import br.com.blocolab.service.AdaptiveAiAssessmentService.GeneratedQuestionItem;
import br.com.blocolab.service.AbilityEstimator.Observation;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

final class AssessmentAbilityHistory {
    private AssessmentAbilityHistory() {}

    static List<Observation> fromRuns(
            List<AssessmentRunEntity> runs,
            List<AssessmentItemTelemetryEntity> answers,
            Function<String, List<GeneratedQuestionItem>> readQuestions
    ) {
        Map<UUID, List<AssessmentItemTelemetryEntity>> byRun = answers.stream()
                .collect(Collectors.groupingBy(AssessmentItemTelemetryEntity::getRunId));
        return runs.stream()
                .filter(run -> byRun.containsKey(run.getId()))
                .flatMap(run -> {
                    Map<String, GeneratedQuestionItem> questions = readQuestions.apply(run.getQuestionsJson()).stream()
                            .collect(Collectors.toMap(GeneratedQuestionItem::id, Function.identity()));
                    return byRun.get(run.getId()).stream().map(answer -> {
                        GeneratedQuestionItem question = questions.get(answer.getQuestionId());
                        if (question == null) {
                            throw new IllegalStateException("Answered item missing from run " + run.getId());
                        }
                        return observation(question, answer.isCorrect());
                    });
                }).toList();
    }

    static Observation observation(GeneratedQuestionItem item, boolean correct) {
        return new Observation(item.conceptId(), item.discriminationA(), item.difficultyB(), item.guessingC(), correct);
    }
}
