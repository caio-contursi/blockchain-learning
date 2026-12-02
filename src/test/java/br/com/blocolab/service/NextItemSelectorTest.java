package br.com.blocolab.service;

import br.com.blocolab.domain.AdaptiveQuestionEntity;
import br.com.blocolab.service.AbilityEstimator.Estimate;
import br.com.blocolab.service.AbilityEstimator.Observation;
import br.com.blocolab.service.AbilityEstimator.Profile;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

class NextItemSelectorTest {
    @Test
    void fortyQuestionsNeverRepeatAndStayWithinTheTopicQuotas() {
        List<AdaptiveQuestionEntity> bank = bank();
        for (int seed = 0; seed < 12; seed++) {
            var random = new Random(seed);
            Map<String, Integer> counts = new HashMap<>();
            Set<String> used = new HashSet<>();
            List<Observation> answers = new ArrayList<>();
            for (int position = 0; position < 40; position++) {
                Profile profile = AbilityEstimator.estimateProfile(answers);
                var selection = NextItemSelector.select(bank, counts, used, profile, random).orElseThrow();
                var pick = selection.defaultPick();
                assertThat(selection.candidates()).hasSize(5).contains(pick)
                        .allSatisfy(item -> {
                            assertThat(item.getConceptId()).isEqualTo(selection.topic());
                            assertThat(used).doesNotContain(item.getId());
                        });
                if (position == 0) {
                    assertThat(selection.candidates()).allSatisfy(item -> assertThat(item.getDifficultyLevel()).isBetween(2, 3));
                }
                assertThat(used.add(pick.getId())).isTrue();
                counts.merge(pick.getConceptId(), 1, Integer::sum);
                answers.add(new Observation(pick.getConceptId(), pick.getDiscriminationA(), pick.getDifficultyB(),
                        pick.getGuessingC(), random.nextDouble() < (seed % 3) * 0.45));
            }
            assertThat(counts).hasSize(6).allSatisfy((topic, count) -> assertThat(count).isBetween(6, 8));
            assertThat(NextItemSelector.select(bank, counts, used, AbilityEstimator.estimateProfile(answers), random)).isEmpty();
        }
    }

    @Test
    void highestUncertaintyWinsAndItemsAreRankedNearAbility() {
        List<AdaptiveQuestionEntity> bank = bank();
        bank.add(item("best-but-flagged", "hash", 5, 1.7, "FLAGGED"));
        bank.add(item("best-but-retired", "hash", 5, 1.7, "RETIRED"));
        Estimate hash = new Estimate(2.0, 1.1);
        var profile = new Profile(Map.of("hash", hash), hash);
        var selection = NextItemSelector.select(bank, Map.of("block", 1), Set.of("hash-5-0"), profile, new Random(4)).orElseThrow();
        assertThat(selection.topic()).isEqualTo("hash");
        assertThat(selection.candidates()).extracting(AdaptiveQuestionEntity::getId)
                .doesNotContain("hash-5-0", "best-but-flagged", "best-but-retired");
        assertThat(selection.candidates()).extracting(AdaptiveQuestionEntity::getDifficultyB)
                .allSatisfy(difficulty -> assertThat(difficulty).isBetween(1.0, 2.0));
        assertThat(selection.candidates()).extracting(item -> NextItemSelector.information(item, hash.theta()))
                .isSortedAccordingTo(java.util.Comparator.reverseOrder());
        assertThat(NextItemSelector.information(item("center", "hash", 3, 0.0, "ACTIVE"), 0.0))
                .isCloseTo(0.15, within(1e-12));
    }

    @Test
    void reservesTheLastSlotForAnUnderrepresentedTopic() {
        var profile = new Profile(Map.of("hash", new Estimate(0.0, 2.0)), new Estimate(0.0, 1.0));
        var counts = Map.of("hash", 7, "block", 7, "chain", 7, "distributed", 7, "tokens", 6, "coinbase", 5);
        var selection = NextItemSelector.select(bank(), counts, Set.of(), profile, new Random(6)).orElseThrow();
        assertThat(selection.topic()).isEqualTo("coinbase");
    }

    @Test
    void openingTopicAndFallbackPickVaryWithTheRandomDraw() {
        List<AdaptiveQuestionEntity> bank = bank();
        Profile prior = AbilityEstimator.estimateProfile(List.of());
        var random = new Random(42);
        Set<String> topics = new HashSet<>();
        Set<String> picks = new HashSet<>();
        for (int i = 0; i < 40; i++) {
            var selection = NextItemSelector.select(bank, Map.of(), Set.of(), prior, random).orElseThrow();
            topics.add(selection.topic());
            picks.add(selection.defaultPick().getId());
        }
        assertThat(topics).containsExactlyInAnyOrderElementsOf(NextItemSelector.TOPICS);
        assertThat(picks).hasSizeGreaterThan(6);
    }

    @Test
    void reportsAnInfeasibleBankInsteadOfRepeatingItems() {
        assertThatThrownBy(() -> NextItemSelector.select(List.of(), Map.of(), Set.of(),
                AbilityEstimator.estimateProfile(List.of()), new Random(0)))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Too few active items");
    }

    private static List<AdaptiveQuestionEntity> bank() {
        List<AdaptiveQuestionEntity> bank = new ArrayList<>();
        for (String topic : NextItemSelector.TOPICS) {
            for (int level = 1; level <= 5; level++) {
                for (int i = 0; i < 4; i++) {
                    bank.add(item(topic + "-" + level + "-" + i, topic, level, level - 3.0, "ACTIVE"));
                }
            }
        }
        return bank;
    }

    private static AdaptiveQuestionEntity item(String id, String topic, int level, double difficulty, String status) {
        var item = new AdaptiveQuestionEntity();
        ReflectionTestUtils.setField(item, "id", id);
        ReflectionTestUtils.setField(item, "conceptId", topic);
        ReflectionTestUtils.setField(item, "difficultyLevel", level);
        ReflectionTestUtils.setField(item, "difficultyB", difficulty);
        ReflectionTestUtils.setField(item, "discriminationA", 1.0);
        ReflectionTestUtils.setField(item, "guessingC", 0.25);
        ReflectionTestUtils.setField(item, "status", status);
        return item;
    }
}
