package br.com.blocolab.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class AccountTokenService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Pattern TOKEN = Pattern.compile("[a-f0-9]{64}");

    public enum Purpose {
        CONFIRM_EMAIL(Duration.ofHours(24)),
        RESET_PASSWORD(Duration.ofMinutes(30));

        private final Duration lifetime;

        Purpose(Duration lifetime) {
            this.lifetime = lifetime;
        }
    }

    private final JdbcTemplate jdbc;

    public AccountTokenService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public String issue(UUID userId, Purpose purpose, Instant now) {
        String token = randomToken();
        jdbc.update("""
                insert into account_tokens (token_hash, user_id, purpose, expires_at)
                values (?, ?, ?, ?)
                """, hash(token), userId, purpose.name(), Timestamp.from(now.plus(purpose.lifetime)));
        return token;
    }

    public Optional<UUID> findActiveOwner(String token, Purpose purpose, Instant now) {
        if (!validToken(token)) {
            return Optional.empty();
        }
        return jdbc.queryForList("""
                select user_id from account_tokens
                where token_hash = ? and purpose = ? and used_at is null and expires_at > ?
                """, UUID.class, hash(token), purpose.name(), Timestamp.from(now)).stream().findFirst();
    }

    public boolean consume(String token, UUID userId, Purpose purpose, Instant now) {
        if (!validToken(token)) {
            return false;
        }
        Timestamp usedAt = Timestamp.from(now);
        return jdbc.update("""
                update account_tokens set used_at = ?
                where token_hash = ? and user_id = ? and purpose = ? and used_at is null and expires_at > ?
                """, usedAt, hash(token), userId, purpose.name(), usedAt) == 1;
    }

    public void invalidateOutstanding(UUID userId, Purpose purpose, Instant now) {
        jdbc.update("""
                delete from account_tokens
                where user_id = ? and purpose = ? and used_at is null and expires_at > ?
                """, userId, purpose.name(), Timestamp.from(now));
    }

    public void removeExpired(Instant now) {
        jdbc.update("delete from account_tokens where expires_at <= ?", Timestamp.from(now));
    }

    static boolean validToken(String token) {
        return token != null && TOKEN.matcher(token).matches();
    }

    static String randomToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    static String hash(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
