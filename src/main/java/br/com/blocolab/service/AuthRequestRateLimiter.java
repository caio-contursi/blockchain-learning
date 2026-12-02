package br.com.blocolab.service;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

final class AuthRequestRateLimiter {
    private static final int MAX_KEYS = 10_000;

    private final int maxEmailRequests;
    private final int maxAddressRequests;
    private final Duration window;
    private final Map<String, Window> requests = new HashMap<>();

    AuthRequestRateLimiter(int maxEmailRequests, int maxAddressRequests, Duration window) {
        this.maxEmailRequests = maxEmailRequests;
        this.maxAddressRequests = maxAddressRequests;
        this.window = window;
    }

    static AuthRequestRateLimiter forEmailRequests() {
        return new AuthRequestRateLimiter(3, 12, Duration.ofMinutes(15));
    }

    synchronized boolean allow(String emailHash, String address, Instant now) {
        requests.values().removeIf(window -> !window.until.isAfter(now));
        String ipKey = "addr:" + address;
        Window email = requests.get(emailHash);
        Window ip = requests.get(ipKey);
        if ((email != null && email.count >= maxEmailRequests)
                || (ip != null && ip.count >= maxAddressRequests)
                || requests.size() >= MAX_KEYS - 1) {
            return false;
        }
        Instant until = now.plus(window);
        if (emailHash != null) {
            requests.computeIfAbsent(emailHash, key -> new Window(until)).count++;
        }
        requests.computeIfAbsent(ipKey, key -> new Window(until)).count++;
        return true;
    }

    private static class Window {
        private final Instant until;
        private int count;

        private Window(Instant until) {
            this.until = until;
        }
    }
}
