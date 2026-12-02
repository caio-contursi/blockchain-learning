package br.com.blocolab.service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;

final class LoginRateLimiter {
    private static final int MAX_FAILURES = 5;
    private static final int MAX_KEYS = 10_000;
    private static final Duration WINDOW = Duration.ofMinutes(15);

    private final Map<Key, Attempts> attemptsByKey = new HashMap<>();

    synchronized Admission begin(String emailHash, String address, Instant now) {
        Instant cutoff = now.minus(WINDOW);
        attemptsByKey.values().removeIf(attempts -> {
            attempts.expireFailures(cutoff);
            return attempts.inFlight == 0 && attempts.failures.isEmpty();
        });
        Key key = new Key(emailHash, address);
        Attempts attempts = attemptsByKey.get(key);
        if (attempts == null) {
            if (attemptsByKey.size() >= MAX_KEYS) {
                return new Admission(null, 1);
            }
            attempts = new Attempts();
            attemptsByKey.put(key, attempts);
        }
        if (attempts.failures.size() >= MAX_FAILURES) {
            Duration remaining = Duration.between(now, attempts.failures.getFirst().plus(WINDOW));
            long seconds = remaining.getSeconds() + (remaining.getNano() == 0 ? 0 : 1);
            return new Admission(null, Math.max(1, seconds));
        }
        // Reserve attempts in flight so concurrent submissions cannot bypass the limit.
        if (attempts.failures.size() + attempts.inFlight >= MAX_FAILURES) {
            return new Admission(null, 1);
        }
        attempts.inFlight++;
        return new Admission(key, 0);
    }

    synchronized void finish(Key key, Outcome outcome, Instant now) {
        Attempts attempts = attemptsByKey.get(key);
        attempts.inFlight--;
        if (outcome == Outcome.INCORRECT_CREDENTIALS) {
            attempts.failures.addLast(now);
        } else if (outcome == Outcome.CREDENTIALS_VERIFIED) {
            attempts.failures.clear();
        }
        if (attempts.inFlight == 0 && attempts.failures.isEmpty()) {
            attemptsByKey.remove(key);
        }
    }

    enum Outcome { INCOMPLETE, INCORRECT_CREDENTIALS, CREDENTIALS_VERIFIED }

    record Key(String emailHash, String address) {}

    record Admission(Key key, long retryAfterSeconds) {}

    private static final class Attempts {
        private final Deque<Instant> failures = new ArrayDeque<>();
        private int inFlight;

        void expireFailures(Instant cutoff) {
            while (!failures.isEmpty() && !failures.getFirst().isAfter(cutoff)) {
                failures.removeFirst();
            }
        }
    }
}
