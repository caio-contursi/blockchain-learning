package br.com.blocolab.service;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static br.com.blocolab.service.LoginRateLimiter.Outcome.CREDENTIALS_VERIFIED;
import static br.com.blocolab.service.LoginRateLimiter.Outcome.INCORRECT_CREDENTIALS;
import static org.assertj.core.api.Assertions.assertThat;

class LoginRateLimiterTest {
    private final LoginRateLimiter limiter = new LoginRateLimiter();
    private final Instant now = Instant.parse("2026-12-01T00:00:00Z");

    @Test
    void blocksAfterFiveFailuresForTheSameEmailAndAddressUntilTheWindowRolls() {
        for (int index = 0; index < 5; index++) {
            var attempt = limiter.begin("email", "address", now.plusSeconds(index));
            assertThat(attempt.key()).isNotNull();
            limiter.finish(attempt.key(), INCORRECT_CREDENTIALS, now.plusSeconds(index));
        }
        assertThat(limiter.begin("email", "address", now.plusSeconds(10)).retryAfterSeconds()).isEqualTo(890);
        assertThat(limiter.begin("email", "other-address", now.plusSeconds(10)).key()).isNotNull();
        assertThat(limiter.begin("other-email", "address", now.plusSeconds(10)).key()).isNotNull();
        assertThat(limiter.begin("email", "address", now.plusSeconds(900)).key()).isNotNull();
    }

    @Test
    void countsConcurrentReservationsAndResetsFailuresAfterCorrectCredentials() {
        var first = limiter.begin("email", "address", now);
        var second = limiter.begin("email", "address", now);
        var third = limiter.begin("email", "address", now);
        var fourth = limiter.begin("email", "address", now);
        var fifth = limiter.begin("email", "address", now);
        assertThat(limiter.begin("email", "address", now).retryAfterSeconds()).isEqualTo(1);

        limiter.finish(first.key(), INCORRECT_CREDENTIALS, now);
        limiter.finish(second.key(), INCORRECT_CREDENTIALS, now);
        limiter.finish(third.key(), INCORRECT_CREDENTIALS, now);
        limiter.finish(fourth.key(), INCORRECT_CREDENTIALS, now);
        limiter.finish(fifth.key(), CREDENTIALS_VERIFIED, now);
        for (int index = 0; index < 5; index++) {
            assertThat(limiter.begin("email", "address", now).key()).isNotNull();
        }
    }
}
