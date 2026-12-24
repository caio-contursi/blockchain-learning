package br.com.blocolab.service;

import br.com.blocolab.domain.AdaptiveQuestionEntity;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.random.RandomGenerator;
import java.util.stream.Collectors;

public final class NextItemSelector {
    /** Length of a new first diagnostic (Goal 23, ASM-07). */
    public static final int QUESTION_COUNT = 12;
    /** Length of a run started before Goal 23; such runs keep it. */
    public static final int LEGACY_QUESTION_COUNT = 40;
    /** Distinct candidates a new run may draw its 12 questions from. */
    public static final int POOL_SIZE = 40;
    public static final List<String> TOPICS = List.of("hash", "block", "chain", "distributed", "tokens", "coinbase");
    private static final int SHORTLIST_SIZE = 5;

    private NextItemSelector() {}

    /** Run length and per-topic quota. */
    public record Rules(int questionCount, int minPerTopic, int maxPerTopic) {
        public static final Rules SHORT = new Rules(QUESTION_COUNT, 2, 2);
        public static final Rules LEGACY = new Rules(LEGACY_QUESTION_COUNT, 6, 8);

        public static Rules forRun(int totalQuestions) {
            return totalQuestions == LEGACY_QUESTION_COUNT ? LEGACY : SHORT;
        }
    }

    /**
     * Picks a stable pool of {@link #POOL_SIZE} distinct active items for a new run: every topic,
     * a spread of difficulty levels, and at least one level 2 or 3 item per topic for the first pick.
     * Throws when the active bank cannot fill it: a run never starts with a smaller pool.
     */
    public static List<AdaptiveQuestionEntity> buildPool(List<AdaptiveQuestionEntity> bank, RandomGenerator random) {
        Map<String, List<AdaptiveQuestionEntity>> byTopic = new LinkedHashMap<>();
        for (String topic : TOPICS) byTopic.put(topic, new ArrayList<>());
        bank.stream().filter(item -> "ACTIVE".equals(item.getStatus()) && byTopic.containsKey(item.getConceptId()))
                .sorted(Comparator.comparing(AdaptiveQuestionEntity::getId))
                .forEach(item -> byTopic.get(item.getConceptId()).add(item));
        Map<String, List<AdaptiveQuestionEntity>> ordered = new LinkedHashMap<>();
        for (String topic : TOPICS) {
            List<AdaptiveQuestionEntity> items = byTopic.get(topic);
            if (items.size() < Rules.SHORT.minPerTopic()
                    || items.stream().noneMatch(item -> item.getDifficultyLevel() == 2 || item.getDifficultyLevel() == 3)) {
                throw new IllegalStateException("Too few active items to build a diagnostic pool for " + topic);
            }
            ordered.put(topic, spreadByLevel(items, random));
        }
        // Even share per topic; the remainder goes to topics in a random order, skipping topics that run out.
        List<String> topics = new ArrayList<>(TOPICS);
        shuffle(topics, random);
        Map<String, Integer> quota = new HashMap<>();
        int left = POOL_SIZE;
        boolean grew = true;
        while (left > 0 && grew) {
            grew = false;
            for (String topic : topics) {
                if (left == 0) break;
                int taken = quota.getOrDefault(topic, 0);
                if (taken < ordered.get(topic).size()) {
                    quota.put(topic, taken + 1);
                    left--;
                    grew = true;
                }
            }
        }
        if (left > 0) throw new IllegalStateException("Too few active items to build a diagnostic pool of " + POOL_SIZE);
        List<AdaptiveQuestionEntity> pool = new ArrayList<>();
        for (String topic : TOPICS) pool.addAll(ordered.get(topic).subList(0, quota.getOrDefault(topic, 0)));
        return List.copyOf(pool);
    }

    /** Levels 2 and 3 first (random order), then the others; items cycle through the levels. */
    private static List<AdaptiveQuestionEntity> spreadByLevel(List<AdaptiveQuestionEntity> items, RandomGenerator random) {
        Map<Integer, List<AdaptiveQuestionEntity>> byLevel = new LinkedHashMap<>();
        for (var item : items) byLevel.computeIfAbsent(item.getDifficultyLevel(), level -> new ArrayList<>()).add(item);
        byLevel.values().forEach(list -> shuffle(list, random));
        List<Integer> middle = new ArrayList<>(byLevel.keySet().stream().filter(level -> level == 2 || level == 3).toList());
        List<Integer> outer = new ArrayList<>(byLevel.keySet().stream().filter(level -> level != 2 && level != 3).toList());
        shuffle(middle, random);
        shuffle(outer, random);
        List<Integer> levels = new ArrayList<>(middle);
        levels.addAll(outer);
        List<AdaptiveQuestionEntity> spread = new ArrayList<>();
        for (int round = 0; spread.size() < items.size(); round++) {
            for (int level : levels) {
                var list = byLevel.get(level);
                if (round < list.size()) spread.add(list.get(round));
            }
        }
        return spread;
    }

    private static <T> void shuffle(List<T> list, RandomGenerator random) {
        for (int i = list.size() - 1; i > 0; i--) Collections.swap(list, i, random.nextInt(i + 1));
    }

    /** A pre-Goal 23 40-question run. */
    public static Optional<Selection> select(
            List<AdaptiveQuestionEntity> bank,
            Map<String, Integer> servedByTopic,
            Set<String> usedIds,
            AbilityEstimator.Profile ability,
            RandomGenerator random
    ) {
        return select(Rules.LEGACY, bank, servedByTopic, usedIds, ability, random);
    }

    public record Selection(String topic, List<AdaptiveQuestionEntity> candidates, AdaptiveQuestionEntity defaultPick) {}

    /**
     * Picks the next item of a run that has a stored pool, and only from that pool. Items flagged or retired since the
     * run started are left out while their topic can still meet its minimum without them; otherwise they come back,
     * flagged before retired, because a run never leaves its own candidates.
     */
    public static Optional<Selection> selectFromPool(
            Rules rules,
            List<AdaptiveQuestionEntity> pool,
            Map<String, Integer> servedByTopic,
            Set<String> usedIds,
            AbilityEstimator.Profile ability,
            RandomGenerator random
    ) {
        List<AdaptiveQuestionEntity> usable = new ArrayList<>();
        for (String topic : TOPICS) {
            int missing = rules.minPerTopic() - servedByTopic.getOrDefault(topic, 0);
            var unused = pool.stream()
                    .filter(item -> topic.equals(item.getConceptId()) && !usedIds.contains(item.getId())).toList();
            var picked = new ArrayList<>(unused.stream().filter(item -> "ACTIVE".equals(item.getStatus())).toList());
            for (String status : List.of("FLAGGED", "RETIRED")) {
                if (picked.size() >= missing) break;
                unused.stream().filter(item -> status.equals(item.getStatus())).forEach(picked::add);
            }
            usable.addAll(picked);
        }
        return pick(rules, usable, servedByTopic, usedIds, ability, random);
    }

    /**
     * Picks from the active items of the whole bank.
     * Both counts and used IDs include served items, including the item on screen
     * when precomputing its successor. Ability reflects the response scenario being scored.
     * Returns empty when the run's items have all been served.
     */
    public static Optional<Selection> select(
            Rules rules,
            List<AdaptiveQuestionEntity> bank,
            Map<String, Integer> servedByTopic,
            Set<String> usedIds,
            AbilityEstimator.Profile ability,
            RandomGenerator random
    ) {
        return pick(rules, bank.stream().filter(item -> "ACTIVE".equals(item.getStatus())).toList(),
                servedByTopic, usedIds, ability, random);
    }

    private static Optional<Selection> pick(
            Rules rules,
            List<AdaptiveQuestionEntity> items,
            Map<String, Integer> servedByTopic,
            Set<String> usedIds,
            AbilityEstimator.Profile ability,
            RandomGenerator random
    ) {
        int served = 0;
        int required = 0;
        for (String topic : TOPICS) {
            int count = servedByTopic.getOrDefault(topic, 0);
            if (count < 0 || count > rules.maxPerTopic()) {
                throw new IllegalArgumentException("Invalid served item count for " + topic + ": " + count);
            }
            served += count;
            required += Math.max(0, rules.minPerTopic() - count);
        }
        int slots = rules.questionCount() - served;
        if (slots < required) {
            throw new IllegalArgumentException("Too few slots left to meet the per-topic minimum");
        }
        if (slots == 0) return Optional.empty();

        Map<String, List<AdaptiveQuestionEntity>> unusedByTopic = items.stream()
                .filter(item -> !usedIds.contains(item.getId()))
                .collect(Collectors.groupingBy(AdaptiveQuestionEntity::getConceptId));
        Map<String, List<AdaptiveQuestionEntity>> eligible = new LinkedHashMap<>();
        int capacity = 0;
        for (String topic : TOPICS) {
            int count = servedByTopic.getOrDefault(topic, 0);
            List<AdaptiveQuestionEntity> unused = unusedByTopic.getOrDefault(topic, List.of());
            if (count + unused.size() < rules.minPerTopic()) {
                throw new IllegalStateException("Too few active items left for " + topic);
            }
            capacity += Math.min(rules.maxPerTopic() - count, unused.size());
            if (count == rules.maxPerTopic() || (slots == required && count >= rules.minPerTopic())) continue;
            List<AdaptiveQuestionEntity> open = served == 0 ? unused.stream()
                    .filter(item -> item.getDifficultyLevel() == 2 || item.getDifficultyLevel() == 3).toList() : unused;
            if (!open.isEmpty()) eligible.put(topic, open);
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
