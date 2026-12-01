package br.com.blocolab.service;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

final class MagicLinkRateLimiter {
    private static final int MAX_EMAIL_REQUESTS = 3;
    private static final int MAX_IP_REQUESTS = 12;
    private static final int MAX_KEYS = 10_000;

    private final Map<String, Window> requests = new HashMap<>();

    synchronized boolean allow(String emailHash, String address, Instant now) {
        requests.values().removeIf(window -> !window.until.isAfter(now));
        String ipKey = "addr:" + address;
        Window email = requests.get(emailHash);
        Window ip = requests.get(ipKey);
        if ((email != null && email.count >= MAX_EMAIL_REQUESTS)
                || (ip != null && ip.count >= MAX_IP_REQUESTS)
                || requests.size() >= MAX_KEYS - 1) {
            return false;
        }
        Instant until = now.plus(AuthService.MAGIC_LINK_TTL);
        requests.computeIfAbsent(emailHash, key -> new Window(until)).count++;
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
