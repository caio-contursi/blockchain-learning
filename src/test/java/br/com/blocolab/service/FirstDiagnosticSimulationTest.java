package br.com.blocolab.service;

import br.com.blocolab.domain.AdaptiveQuestionEntity;
import br.com.blocolab.service.AbilityEstimator.Observation;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeout;

class FirstDiagnosticSimulationTest {
    private static final int LEARNER_COUNT = 200;

    @Test
    void calibratedBankEstimatesSixTopicAbilitiesInFortyQuestions() {
        assertTimeout(Duration.ofSeconds(30), () -> {
            List<AdaptiveQuestionEntity> bank = fixedBank();
            var random = new Random(60825L);
            Map<String, Double> absoluteErrors = new HashMap<>();
            for (int learner = 0; learner < LEARNER_COUNT; learner++) {
                Map<String, Double> abilities = new HashMap<>();
                for (String topic : NextItemSelector.TOPICS) abilities.put(topic, random.nextDouble(-1.0, 1.0));
                var counts = new HashMap<String, Integer>();
                var used = new HashSet<String>();
                var observations = new ArrayList<Observation>();
                for (int position = 0; position < NextItemSelector.LEGACY_QUESTION_COUNT; position++) {
                    var selection = NextItemSelector.select(bank, counts, used,
                            AbilityEstimator.estimateProfile(observations), random).orElseThrow();
                    AdaptiveQuestionEntity item = selection.defaultPick();
                    assertThat(selection.candidates()).hasSize(5).allSatisfy(candidate -> {
                        assertThat(candidate.getStatus()).isEqualTo("ACTIVE");
                        assertThat(used).doesNotContain(candidate.getId());
                    });
                    assertThat(used.add(item.getId())).isTrue();
                    counts.merge(item.getConceptId(), 1, Integer::sum);
                    double theta = abilities.get(item.getConceptId());
                    double p = item.getGuessingC() + (1.0 - item.getGuessingC())
                            / (1.0 + Math.exp(-item.getDiscriminationA() * (theta - item.getDifficultyB())));
                    observations.add(new Observation(item.getConceptId(), item.getDiscriminationA(),
                            item.getDifficultyB(), item.getGuessingC(), random.nextDouble() < p));
                }
                assertThat(counts).containsOnlyKeys(NextItemSelector.TOPICS);
                assertThat(counts.values()).allSatisfy(count -> assertThat(count).isBetween(6, 8));
                assertThat(used).hasSize(40);
                var estimate = AbilityEstimator.estimateProfile(observations);
                abilities.forEach((topic, theta) ->
                        absoluteErrors.merge(topic, Math.abs(estimate.forTopic(topic).theta() - theta), Double::sum));
            }
            for (String topic : NextItemSelector.TOPICS) {
                double mean = absoluteErrors.get(topic) / LEARNER_COUNT;
                System.out.printf(Locale.ROOT, "Simulated diagnostic MAE %s: %.4f%n", topic, mean);
                assertThat(mean).as("mean absolute theta error for %s", topic).isLessThan(0.5);
            }
        });
    }

    private static List<AdaptiveQuestionEntity> fixedBank() {
        var bank = new ArrayList<AdaptiveQuestionEntity>();
        for (String topic : NextItemSelector.TOPICS) {
            for (int level = 1; level <= 5; level++) {
                for (int variant = 0; variant < 5; variant++) {
                    // A calibrated synthetic bank with modest within-level variation.
                    double discrimination = 1.9 + 0.1 * variant;
                    double difficulty = level - 3.0 + (variant - 2) * 0.12;
                    bank.add(item(topic + "-" + level + "-" + variant, topic, level, discrimination, difficulty, "ACTIVE"));
                }
            }
            bank.add(item(topic + "-flagged", topic, 3, 2.5, -0.2, "FLAGGED"));
            bank.add(item(topic + "-retired", topic, 3, 2.5, -0.2, "RETIRED"));
        }
        return bank;
    }

    private static AdaptiveQuestionEntity item(String id, String topic, int level, double a, double b, String status) {
        var item = new AdaptiveQuestionEntity();
        ReflectionTestUtils.setField(item, "id", id);
        ReflectionTestUtils.setField(item, "conceptId", topic);
        ReflectionTestUtils.setField(item, "difficultyLevel", level);
        ReflectionTestUtils.setField(item, "discriminationA", a);
        ReflectionTestUtils.setField(item, "difficultyB", b);
        ReflectionTestUtils.setField(item, "guessingC", 0.25);
        ReflectionTestUtils.setField(item, "status", status);
        return item;
    }
}
