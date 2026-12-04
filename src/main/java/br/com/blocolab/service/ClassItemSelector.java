package br.com.blocolab.service;

import br.com.blocolab.domain.AdaptiveQuestionEntity;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.random.RandomGenerator;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * Picks the next question of a class test from that class's own bank: it spreads the questions over the class
 * steps (so every step is tested), then takes the most informative item for the learner's current ability,
 * with a bonus for items whose wrong options carry a misconception the learner has just shown.
 */
public final class ClassItemSelector {
    public static final int QUESTION_COUNT = 15;
    private static final int SHORTLIST_SIZE = 3;
    private static final double PROBE_BONUS = 1.35;

    private ClassItemSelector() {}

    public record Selection(List<AdaptiveQuestionEntity> candidates, AdaptiveQuestionEntity pick) {}

    /**
     * @param pool            active items of the class
     * @param served          items already served in this run, including the one on screen
     * @param thetaByTopic    current ability per concept id; a missing topic counts as 0
     * @param wrongTags       misconception tags of the wrong answers so far, oldest first
     */
    public static Optional<Selection> select(List<AdaptiveQuestionEntity> pool, List<AdaptiveQuestionEntity> served,
                                             Map<String, Double> thetaByTopic, List<String> wrongTags,
                                             RandomGenerator random) {
        if (served.size() >= QUESTION_COUNT) return Optional.empty();
        Set<String> usedIds = served.stream().map(AdaptiveQuestionEntity::getId).collect(Collectors.toSet());
        List<AdaptiveQuestionEntity> unused = pool.stream().filter(item -> !usedIds.contains(item.getId())).toList();
        if (unused.isEmpty()) return Optional.empty();

        Map<String, Integer> perStep = new HashMap<>();
        for (AdaptiveQuestionEntity item : served) perStep.merge(item.getClassStep(), 1, Integer::sum);
        int fewest = unused.stream().mapToInt(item -> perStep.getOrDefault(item.getClassStep(), 0)).min().orElse(0);
        List<AdaptiveQuestionEntity> eligible = unused.stream()
                .filter(item -> perStep.getOrDefault(item.getClassStep(), 0) == fewest).toList();

        Set<String> probe = Set.copyOf(wrongTags.subList(Math.max(0, wrongTags.size() - 3), wrongTags.size()));
        List<AdaptiveQuestionEntity> ranked = eligible.stream()
                .sorted(Comparator.<AdaptiveQuestionEntity>comparingDouble(item -> score(item, thetaByTopic, probe)).reversed()
                        .thenComparing(AdaptiveQuestionEntity::getId))
                .limit(SHORTLIST_SIZE).toList();
        return Optional.of(new Selection(ranked, ranked.get(random.nextInt(ranked.size()))));
    }

    static double score(AdaptiveQuestionEntity item, Map<String, Double> thetaByTopic, Set<String> probe) {
        double base = NextItemSelector.information(item, thetaByTopic.getOrDefault(item.getConceptId(), 0.0));
        boolean probes = IntStream.range(0, 4).mapToObj(item::getErrorTagForOption)
                .anyMatch(tag -> tag != null && probe.contains(tag));
        return probes ? base * PROBE_BONUS : base;
    }
}
