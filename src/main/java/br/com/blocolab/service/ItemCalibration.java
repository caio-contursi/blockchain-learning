package br.com.blocolab.service;

import java.util.List;

final class ItemCalibration {
    private ItemCalibration() {}

    record Bin(long responses, long correct, double thetaSum, double thetaSquareSum, double correctThetaSum) {}
    record Fit(double discrimination, double difficulty, double likelihood) {}

    static Double pointBiserial(List<Bin> bins) {
        long n = 0;
        long correct = 0;
        double sum = 0.0;
        double squares = 0.0;
        double correctSum = 0.0;
        for (Bin bin : bins) {
            n += bin.responses();
            correct += bin.correct();
            sum += bin.thetaSum();
            squares += bin.thetaSquareSum();
            correctSum += bin.correctThetaSum();
        }
        if (correct == 0 || correct == n) return null;
        double thetaVariance = squares - sum * sum / n;
        if (thetaVariance <= 1e-12) return null;
        double scoreVariance = correct * (1.0 - (double) correct / n);
        return Math.clamp((correctSum - correct * sum / n) / Math.sqrt(thetaVariance * scoreVariance), -1.0, 1.0);
    }

    static Fit fit(List<Bin> bins, double guessing, int level) {
        double initialDifficulty = level - 3.0;
        // Coarse bounded search and a 0.02-step refinement near the best point.
        Fit best = search(bins, guessing, initialDifficulty, 30, 250, -300, 300, 10,
                new Fit(1.0, initialDifficulty, Double.NEGATIVE_INFINITY));
        int a = (int) Math.round(100 * best.discrimination());
        int b = (int) Math.round(100 * best.difficulty());
        return search(bins, guessing, initialDifficulty, Math.max(30, a - 10), Math.min(250, a + 10),
                Math.max(-300, b - 10), Math.min(300, b + 10), 2, best);
    }

    private static Fit search(List<Bin> bins, double c, double initialDifficulty,
                              int minA, int maxA, int minB, int maxB, int step, Fit best) {
        for (int scaledA = minA; scaledA <= maxA; scaledA += step) {
            double a = scaledA / 100.0;
            for (int scaledB = minB; scaledB <= maxB; scaledB += step) {
                double b = scaledB / 100.0;
                // Anchor sparse or separated samples with a weak penalty around the initial calibration.
                double score = -0.5 * (a - 1.0) * (a - 1.0) - 0.25 * (b - initialDifficulty) * (b - initialDifficulty);
                for (Bin bin : bins) {
                    double theta = bin.thetaSum() / bin.responses();
                    double probability = c + (1.0 - c) / (1.0 + Math.exp(-a * (theta - b)));
                    probability = Math.clamp(probability, 1e-12, 1.0 - 1e-12);
                    score += bin.correct() * Math.log(probability)
                            + (bin.responses() - bin.correct()) * Math.log1p(-probability);
                }
                if (score > best.likelihood()) best = new Fit(a, b, score);
            }
        }
        return best;
    }
}
