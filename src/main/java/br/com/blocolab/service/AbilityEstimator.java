package br.com.blocolab.service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

public final class AbilityEstimator {
    public static final double DEFAULT_GUESSING = 0.25;
    private static final double GRID_MIN = -4.0;
    private static final double GRID_STEP = 0.1;
    private static final int GRID_POINTS = 81;
    private static final Estimate PRIOR = estimate(List.of());

    private AbilityEstimator() {}

    public record Observation(String topic, double discrimination, double difficulty, double guessing, boolean correct) {}

    public record Estimate(double theta, double standardError) {
        // Cut points for levels 2 through 5, inclusive at the lower edge.
        public int level() {
            return levelFor(theta);
        }
    }

    public record Profile(Map<String, Estimate> topics, Estimate overall) {
        public Estimate forTopic(String topic) {
            return topics.getOrDefault(topic, PRIOR);
        }
    }

    public static Profile estimateProfile(List<Observation> answers) {
        Map<String, Estimate> topics = new HashMap<>();
        answers.stream().collect(Collectors.groupingBy(Observation::topic))
                .forEach((topic, observations) -> topics.put(topic, estimate(observations)));
        return new Profile(Map.copyOf(topics), estimate(answers));
    }

    /** Same estimate, but starting from a known ability (for example the diagnostic result) instead of N(0, 1). */
    public static Estimate estimate(List<Observation> answers, double priorMean, double priorSd) {
        return estimateWithPrior(answers, priorMean, priorSd);
    }

    public static Estimate estimate(List<Observation> answers) {
        return estimateWithPrior(answers, 0.0, 1.0);
    }

    private static Estimate estimateWithPrior(List<Observation> answers, double priorMean, double priorSd) {
        double[] logPosterior = new double[GRID_POINTS];
        double max = Double.NEGATIVE_INFINITY;
        for (int i = 0; i < GRID_POINTS; i++) {
            double theta = thetaAt(i);
            double logWeight = -(theta - priorMean) * (theta - priorMean) / (2.0 * priorSd * priorSd);
            for (Observation answer : answers) {
                double logit = answer.discrimination() * (theta - answer.difficulty());
                if (answer.correct()) {
                    double guessing = answer.guessing();
                    double logSigmoid = logSigmoid(logit);
                    logWeight += guessing == 0.0 ? logSigmoid
                            : Math.log(guessing + (1.0 - guessing) * Math.exp(logSigmoid));
                } else {
                    logWeight += Math.log1p(-answer.guessing()) + logSigmoid(-logit);
                }
            }
            logPosterior[i] = logWeight;
            max = Math.max(max, logWeight);
        }

        double mass = 0.0;
        double sum = 0.0;
        double squares = 0.0;
        for (int i = 0; i < GRID_POINTS; i++) {
            double theta = thetaAt(i);
            double weight = Math.exp(logPosterior[i] - max);
            mass += weight;
            sum += theta * weight;
            squares += theta * theta * weight;
        }
        double mean = sum / mass;
        return new Estimate(mean, Math.sqrt(Math.max(0.0, squares / mass - mean * mean)));
    }

    static int unlockedLevel(double theta, double mastery, int previousLevel) {
        int masteryLevel = 1;
        if (mastery >= 0.84) masteryLevel = 5;
        else if (mastery >= 0.73) masteryLevel = 4;
        else if (mastery >= 0.58) masteryLevel = 3;
        else if (mastery >= 0.42) masteryLevel = 2;

        int target = Math.min(levelFor(theta), masteryLevel);
        return Math.clamp(target, Math.max(1, previousLevel - 1), Math.min(5, previousLevel + 1));
    }

    private static int levelFor(double theta) {
        if (theta >= 1.45) return 5;
        if (theta >= 0.80) return 4;
        if (theta >= 0.10) return 3;
        if (theta >= -0.65) return 2;
        return 1;
    }

    private static double thetaAt(int index) {
        return GRID_MIN + index * GRID_STEP;
    }

    private static double logSigmoid(double value) {
        return -Math.max(0.0, -value) - Math.log1p(Math.exp(-Math.abs(value)));
    }
}
