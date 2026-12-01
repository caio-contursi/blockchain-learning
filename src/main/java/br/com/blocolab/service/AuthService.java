package br.com.blocolab.service;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.domain.AuthTokenEntity;
import br.com.blocolab.domain.LearnerSessionEntity;
import br.com.blocolab.repository.AppUserRepository;
import br.com.blocolab.repository.AuthTokenRepository;
import br.com.blocolab.repository.LearnerSessionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class AuthService {

    static final Duration MAGIC_LINK_TTL = Duration.ofMinutes(15);
    private static final Duration SESSION_TTL = Duration.ofDays(7);
    private static final Pattern EMAIL = Pattern.compile("^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*\\.[A-Za-z]{2,}$");
    private static final Pattern TOKEN = Pattern.compile("[a-f0-9]{64}");

    private final AppUserRepository userRepository;
    private final AuthTokenRepository tokenRepository;
    private final LearnerSessionRepository sessionRepository;
    private final JdbcTemplate jdbc;
    private final MagicLinkMailer mailer;
    private final MagicLinkRateLimiter rateLimiter = new MagicLinkRateLimiter();
    private final SecureRandom secureRandom = new SecureRandom();

    public AuthService(AppUserRepository userRepository, AuthTokenRepository tokenRepository,
                       LearnerSessionRepository sessionRepository, JdbcTemplate jdbc, MagicLinkMailer mailer) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.sessionRepository = sessionRepository;
        this.jdbc = jdbc;
        this.mailer = mailer;
    }

    public void requestMagicLink(String submittedEmail, String remoteAddress, boolean portuguese) {
        String email = submittedEmail == null ? "" : submittedEmail.strip().toLowerCase(Locale.ROOT);
        if (email.length() > 160 || !EMAIL.matcher(email).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        Instant now = Instant.now();
        if (!rateLimiter.allow(hash(email), remoteAddress, now)) {
            return;
        }

        String token = randomToken();
        String tokenHash = hash(token);
        Timestamp expiresAt = Timestamp.from(now.plus(MAGIC_LINK_TTL));
        int updated = jdbc.update("""
                update magic_link_tokens set token_hash = ?, expires_at = ?, used_at = null
                where email = ?
                """, tokenHash, expiresAt, email);
        if (updated == 0) {
            int inserted = jdbc.update("""
                    insert into magic_link_tokens (email, token_hash, expires_at) values (?, ?, ?)
                    on conflict do nothing
                    """, email, tokenHash, expiresAt);
            if (inserted == 0) return;
        }
        mailer.send(email, token, portuguese);
    }

    @Scheduled(fixedDelayString = "PT1H")
    public void removeExpiredCredentials() {
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update("delete from magic_link_tokens where expires_at <= ?", now);
        jdbc.update("delete from auth_tokens where expires_at <= ?", now);
    }

    @Transactional
    public AuthResponse verifyMagicLink(String token) {
        if (token == null || !TOKEN.matcher(token).matches()) {
            throw unauthorized();
        }
        Instant now = Instant.now();
        Timestamp verifiedAt = Timestamp.from(now);
        String tokenHash = hash(token);
        int consumed = jdbc.update("""
                update magic_link_tokens set used_at = ?
                where token_hash = ? and used_at is null and expires_at > ?
                """, verifiedAt, tokenHash, verifiedAt);
        if (consumed != 1) {
            throw unauthorized();
        }
        String email = jdbc.queryForObject(
                "select email from magic_link_tokens where token_hash = ?", String.class, tokenHash);
        AppUserEntity user = userRepository.findByEmailLower(email).orElseGet(() -> createAccount(email, now));
        user.setLastLoginAt(now);
        userRepository.save(user);

        String session = issueToken(user.getId(), now);
        return new AuthResponse(session, toProfileDto(user));
    }

    private AppUserEntity createAccount(String email, Instant now) {
        UUID sessionId = UUID.randomUUID();
        sessionRepository.save(new LearnerSessionEntity(sessionId, now));
        AppUserEntity user = new AppUserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(email);
        user.setEmailLower(email);
        user.setCreatedAt(now);
        user.setLearnerSessionId(sessionId);
        return user;
    }

    @Transactional(readOnly = true)
    public AppUserEntity requireAuthenticatedUser(String rawAuthorizationHeader) {
        String token = extractBearerToken(rawAuthorizationHeader).orElseThrow(AuthService::unauthorized);
        AuthTokenEntity tokenEntity = tokenRepository.findById(hash(token))
                .orElseThrow(AuthService::unauthorized);

        if (!tokenEntity.getExpiresAt().isAfter(Instant.now())) {
            throw unauthorized();
        }

        return userRepository.findById(tokenEntity.getUserId()).orElseThrow(AuthService::unauthorized);
    }

    @Transactional
    public void logout(String rawAuthorizationHeader) {
        extractBearerToken(rawAuthorizationHeader).map(AuthService::hash).ifPresent(tokenRepository::deleteById);
    }

    public UserProfileDto toProfileDto(AppUserEntity user) {
        return new UserProfileDto(user.getId(), user.getEmail(), user.getDisplayName(), user.getLearnerSessionId());
    }

    private String issueToken(UUID userId, Instant now) {
        String rawToken = randomToken();
        AuthTokenEntity entity = new AuthTokenEntity();
        entity.setToken(hash(rawToken));
        entity.setUserId(userId);
        entity.setCreatedAt(now);
        entity.setExpiresAt(now.plus(SESSION_TTL));
        tokenRepository.save(entity);
        return rawToken;
    }

    private String randomToken() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    private static String hash(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Optional<String> extractBearerToken(String header) {
        if (header == null || !header.startsWith("Bearer ")) {
            return Optional.empty();
        }
        String token = header.substring(7).trim();
        return TOKEN.matcher(token).matches() ? Optional.of(token) : Optional.empty();
    }

    private static ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    }

    public record UserProfileDto(UUID id, String email, String displayName, UUID learnerSessionId) {}
    public record AuthResponse(String token, UserProfileDto user) {}
}
