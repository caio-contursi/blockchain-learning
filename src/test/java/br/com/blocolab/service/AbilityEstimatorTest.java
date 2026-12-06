package br.com.blocolab.service;

import br.com.blocolab.service.AbilityEstimator.Estimate;
import br.com.blocolab.service.AbilityEstimator.Observation;
import org.junit.jupiter.api.Test;

import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class AbilityEstimatorTest {
    // Covers: ASM-02
    @Test
    void correctAndIncorrectAnswersMoveAbilityInOppositeDirections() {
        var correct = new Observation("hash", 1.0, 0.0, 0.25, true);
        var incorrect = new Observation("hash", 1.0, 0.0, 0.25, false);

        assertThat(AbilityEstimator.estimate(Collections.nCopies(8, correct)).theta()).isPositive();
        assertThat(AbilityEstimator.estimate(Collections.nCopies(8, incorrect)).theta()).isNegative();
    }

    @Test
    void accumulateEvidenceAndReportTopicAndOverallUncertainty() {
        var correct = new Observation("hash", 1.0, 0.0, 0.25, true);
        var incorrect = new Observation("chain", 1.0, 0.0, 0.25, false);
        var profile = AbilityEstimator.estimateProfile(List.of(correct, correct, incorrect, incorrect));
        Estimate prior = profile.forTopic("tokens");
        Estimate single = AbilityEstimator.estimate(List.of(correct));

        assertThat(prior.theta()).isCloseTo(0.0, within(1e-12));
        assertThat(prior.standardError()).isCloseTo(1.0, within(0.01));
        assertThat(profile.forTopic("hash").standardError()).isLessThan(single.standardError());
        assertThat(single.standardError()).isLessThan(prior.standardError());
        assertThat(profile.overall().standardError()).isLessThan(profile.forTopic("chain").standardError());
        assertThat(profile.overall().theta()).isBetween(
                profile.forTopic("chain").theta(), profile.forTopic("hash").theta());
    }

    // Covers: ASM-02
    @Test
    void correctHardAnswerIsWeakerEvidenceWhenGuessingIsPossible() {
        var withGuessing = AbilityEstimator.estimate(List.of(new Observation("block", 1.0, 2.0, 0.25, true)));
        var withoutGuessing = AbilityEstimator.estimate(List.of(new Observation("block", 1.0, 2.0, 0.0, true)));

        assertThat(withGuessing.theta()).isPositive().isLessThan(withoutGuessing.theta());
    }

    @Test
    void longHistoryKeepsPosteriorFiniteOnTheGrid() {
        var item = new Observation("block", 1.0, -1.0, 0.25, false);
        Estimate estimate = AbilityEstimator.estimate(Collections.nCopies(4_000, item));
        assertThat(estimate.theta()).isBetween(-4.0, -3.0);
        assertThat(estimate.standardError()).isBetween(0.0, 1.0);
    }

    // Covers: ASM-03, ASM-05
    @Test
    void levelUsesInclusiveCutPointsAndUnlocksGraduallyWithBkt() {
        assertThat(new Estimate(-0.651, 1.0).level()).isEqualTo(1);
        assertThat(new Estimate(-0.65, 1.0).level()).isEqualTo(2);
        assertThat(new Estimate(0.10, 1.0).level()).isEqualTo(3);
        assertThat(new Estimate(0.80, 1.0).level()).isEqualTo(4);
        Estimate high = new Estimate(1.45, 1.0);
        assertThat(high.level()).isEqualTo(5);
        assertThat(AbilityEstimator.unlockedLevel(high.theta(), 0.98, 2)).isEqualTo(3);
        assertThat(AbilityEstimator.unlockedLevel(high.theta(), 0.40, 2)).isEqualTo(1);
        assertThat(AbilityEstimator.unlockedLevel(high.theta(), 0.80, 4)).isEqualTo(4);
    }
}
