package br.com.blocolab.service;

import br.com.blocolab.domain.AssessmentItemTelemetryEntity;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AssessmentNarrative;

import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

public record FirstDiagnosticReport(
        List<TopicResult> topics,
        List<String> strengths,
        List<String> gaps,
        List<Misconception> misconceptions,
        String recommendedConceptId,
        int overallLevel,
        int correctCount,
        AssessmentNarrative narrative
) {
    static FirstDiagnosticReport create(AbilityEstimator.Profile profile, List<AssessmentItemTelemetryEntity> answers,
                                        int correctCount, AssessmentNarrative narrative) {
        List<TopicResult> topics = NextItemSelector.TOPICS.stream().map(concept -> {
            var estimate = profile.forTopic(concept);
            return new TopicResult(concept, estimate.level(), estimate.theta(), estimate.standardError());
        }).toList();
        List<String> ranked = topics.stream().sorted(Comparator.comparingDouble(TopicResult::theta).reversed())
                .map(TopicResult::conceptId).toList();
        var mistakes = answers.stream().filter(item -> item.getDetectedErrorTag() != null)
                .collect(Collectors.groupingBy(AssessmentItemTelemetryEntity::getDetectedErrorTag));
        List<Misconception> misconceptions = mistakes.entrySet().stream()
                .map(entry -> new Misconception(entry.getKey(), entry.getValue().getLast().getConceptId(), entry.getValue().size()))
                .sorted(Comparator.comparingInt(Misconception::count).reversed().thenComparing(Misconception::tag))
                .limit(3).toList();
        return new FirstDiagnosticReport(topics, ranked.subList(0, 2), ranked.reversed().subList(0, 2),
                misconceptions, ranked.getLast(), profile.overall().level(), correctCount, narrative);
    }

    public record TopicResult(String conceptId, int level, double theta, double standardError) {}

    public record Misconception(String tag, String conceptId, int count) {}
}
