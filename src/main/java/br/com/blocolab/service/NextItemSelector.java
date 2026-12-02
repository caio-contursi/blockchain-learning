package br.com.blocolab.service;

import br.com.blocolab.domain.AdaptiveQuestionEntity;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.random.RandomGenerator;
import java.util.stream.Collectors;

public final class NextItemSelector {
    public static final int QUESTION_COUNT = 40;
    public static final List<String> TOPICS = List.of("hash", "block", "chain", "distributed", "tokens", "coinbase");
    private static final int MIN_PER_TOPIC = 6;
    private static final int MAX_PER_TOPIC = 8;
    private static final int SHORTLIST_SIZE = 5;

    private NextItemSelector() {}

    public record Selection(String topic, List<AdaptiveQuestionEntity> candidates, AdaptiveQuestionEntity defaultPick) {}

    /**
     * Both counts and used IDs include served items, including the item on screen
     * when precomputing its successor. Ability reflects the response scenario being scored.
     * Returns empty when all 40 items have been served.
     */
    public static Optional<Selection> select(
            List<AdaptiveQuestionEntity> bank,
            Map<String, Integer> servedByTopic,
            Set<String> usedIds,
            AbilityEstimator.Profile ability,
            RandomGenerator random
    ) {
        int served = 0;
        int required = 0;
        for (String topic : TOPICS) {
            int count = servedByTopic.getOrDefault(topic, 0);
            if (count < 0 || count > MAX_PER_TOPIC) {
                throw new IllegalArgumentException("Invalid served item count for " + topic + ": " + count);
            }
            served += count;
            required += Math.max(0, MIN_PER_TOPIC - count);
        }
        int slots = QUESTION_COUNT - served;
        if (slots < required) {
            throw new IllegalArgumentException("Too few slots left to meet the per-topic minimum");
        }
        if (slots == 0) return Optional.empty();

        Map<String, List<AdaptiveQuestionEntity>> unusedByTopic = bank.stream()
                .filter(item -> "ACTIVE".equals(item.getStatus()) && !usedIds.contains(item.getId()))
                .collect(Collectors.groupingBy(AdaptiveQuestionEntity::getConceptId));
        Map<String, List<AdaptiveQuestionEntity>> eligible = new LinkedHashMap<>();
        int capacity = 0;
        for (String topic : TOPICS) {
            int count = servedByTopic.getOrDefault(topic, 0);
            List<AdaptiveQuestionEntity> unused = unusedByTopic.getOrDefault(topic, List.of());
            if (count + unused.size() < MIN_PER_TOPIC) {
                throw new IllegalStateException("Too few active items left for " + topic);
            }
            capacity += Math.min(MAX_PER_TOPIC - count, unused.size());
            if (count == MAX_PER_TOPIC || (slots == required && count >= MIN_PER_TOPIC)) continue;
            List<AdaptiveQuestionEntity> items = served == 0 ? unused.stream()
                    .filter(item -> item.getDifficultyLevel() == 2 || item.getDifficultyLevel() == 3).toList() : unused;
            if (!items.isEmpty()) eligible.put(topic, items);
        }
        if (capacity < slots || eligible.isEmpty()) {
            throw new IllegalStateException("Insufficient active questions to finish the diagnostic");
        }

        String topic = served == 0
                ? List.copyOf(eligible.keySet()).get(random.nextInt(eligible.size()))
                : eligible.keySet().stream().min(Comparator
                        .<String>comparingDouble(key -> ability.forTopic(key).standardError()).reversed()
                        .thenComparingInt(key -> servedByTopic.getOrDefault(key, 0))).orElseThrow();
        double theta = ability.forTopic(topic).theta();
        List<AdaptiveQuestionEntity> candidates = eligible.get(topic).stream()
                .sorted(Comparator.<AdaptiveQuestionEntity>comparingDouble(item -> information(item, theta)).reversed()
                        .thenComparing(AdaptiveQuestionEntity::getId))
                .limit(SHORTLIST_SIZE)
                .toList();
        return Optional.of(new Selection(topic, candidates, candidates.get(random.nextInt(candidates.size()))));
    }

    static double information(AdaptiveQuestionEntity item, double theta) {
        double a = item.getDiscriminationA();
        double c = item.getGuessingC();
        double logit = a * (theta - item.getDifficultyB());
        double logistic = 1.0 / (1.0 + Math.exp(-logit));
        double failure = 1.0 / (1.0 + Math.exp(logit));
        double correct = c + (1.0 - c) * logistic;
        if (correct == 0.0) return 0.0;
        // P′² / (P × (1 − P)), cancelling common factors from the derivative.
        return a * a * (1.0 - c) * logistic * logistic * failure / correct;
    }
}
