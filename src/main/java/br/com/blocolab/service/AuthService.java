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
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import static br.com.blocolab.service.AccountTokenService.Purpose.CONFIRM_EMAIL;
import static br.com.blocolab.service.AccountTokenService.Purpose.RESET_PASSWORD;
import static br.com.blocolab.service.AccountTokenService.hash;
import static br.com.blocolab.service.AccountTokenService.randomToken;
import static br.com.blocolab.service.AccountTokenService.validToken;

@Service
public class AuthService {

    private static final Duration SESSION_TTL = Duration.ofDays(7);
    private static final String EMAIL_ATOM = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+";
    private static final String DNS_LABEL = "[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?";
    private static final Pattern EMAIL_LOCAL = Pattern.compile(EMAIL_ATOM + "(?:\\." + EMAIL_ATOM + ")*");
    private static final Pattern EMAIL_DOMAIN = Pattern.compile(DNS_LABEL + "(?:\\." + DNS_LABEL + ")+");
    private final AppUserRepository userRepository;
    private final AuthTokenRepository tokenRepository;
    private final LearnerSessionRepository sessionRepository;
    private final JdbcTemplate jdbc;
    private final AccountMailer mailer;
    private final AccountTokenService accountTokens;
    private final NicknamePolicy nicknamePolicy;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(12);
    private final String dummyPasswordHash = passwords.encode(randomToken());
    private final AuthRequestRateLimiter resendRateLimiter = AuthRequestRateLimiter.forEmailRequests();
    private final AuthRequestRateLimiter registrationRateLimiter = AuthRequestRateLimiter.forEmailRequests();
    private final AuthRequestRateLimiter passwordResetRateLimiter = AuthRequestRateLimiter.forEmailRequests();
    private final AuthRequestRateLimiter nicknameRateLimiter = new AuthRequestRateLimiter(0, 40, Duration.ofMinutes(1));
    private final LoginRateLimiter loginRateLimiter = new LoginRateLimiter();

    public AuthService(AppUserRepository userRepository, AuthTokenRepository tokenRepository,
                       LearnerSessionRepository sessionRepository, JdbcTemplate jdbc, AccountMailer mailer,
                       AccountTokenService accountTokens, NicknamePolicy nicknamePolicy) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.sessionRepository = sessionRepository;
        this.jdbc = jdbc;
        this.mailer = mailer;
        this.accountTokens = accountTokens;
        this.nicknamePolicy = nicknamePolicy;
    }

    @Transactional
    public Optional<FieldError> register(RegistrationRequest request, String remoteAddress) {
        String name = Objects.requireNonNullElse(request.fullName(), "").strip();
        Optional<FieldError> nameError = validateFullName(name);
        if (nameError.isPresent()) return nameError;
        String email = normalizeEmail(request.email());
        if (!validEmail(email)) {
            return Optional.of(new FieldError("email", List.of("email.invalid")));
        }
        List<String> nicknameProblems = NicknamePolicy.validateFormat(request.nickname());
        if (!nicknameProblems.isEmpty()) {
            return Optional.of(new FieldError("nickname", nicknameProblems));
        }
        List<String> passwordProblems = PasswordPolicy.validate(request.password(), email, request.nickname());
        if (!passwordProblems.isEmpty()) {
            return Optional.of(new FieldError("password", passwordProblems));
        }

        Instant now = Instant.now();
        if (!registrationRateLimiter.allow(hash(email), remoteAddress, now)) {
            return Optional.empty();
        }
        // Hash before looking up the account so that BCrypt cost is shared by both paths.
        String encodedPassword = passwords.encode(request.password());
        boolean portuguese = "pt-BR".equals(request.language());
        Optional<AppUserEntity> existing = userRepository.findByEmailLower(email);
        if (existing.isPresent()) {
            mailer.sendSignUpAttempt(existing.get().getEmail(), portuguese);
            return Optional.empty();
        }

        AppUserEntity user = createUserWithLearningSession(email, now);
        String nicknameLower = NicknamePolicy.normalize(request.nickname());
        int inserted = jdbc.update("""
                insert into app_users (id, learner_session_id, email, email_lower, full_name,
                                       nickname, nickname_lower, password_hash, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict do nothing
                """, user.getId(), user.getLearnerSessionId(), email, email, name,
                request.nickname(), nicknameLower, encodedPassword, Timestamp.from(now));
        if (inserted == 1) {
            sendEmailConfirmation(user, portuguese, now);
        } else {
            sessionRepository.deleteById(user.getLearnerSessionId());
            userRepository.findByEmailLower(email)
                    .ifPresent(account -> mailer.sendSignUpAttempt(account.getEmail(), portuguese));
        }
        return Optional.empty();
    }

    public Optional<NicknameAvailability> nicknameAvailability(String nickname, String remoteAddress) {
        if (!nicknameRateLimiter.allow(null, remoteAddress, Instant.now())) {
            return Optional.empty();
        }
        List<String> problems = nicknamePolicy.validate(nickname);
        return Optional.of(new NicknameAvailability(problems.isEmpty(), problems));
    }

    @Transactional
    public LoginResult login(String submittedEmail, String password, String remoteAddress) {
        String email = normalizeEmail(submittedEmail);
        boolean validAddress = validEmail(email);
        LoginRateLimiter.Admission admission = loginRateLimiter.begin(hash(validAddress ? email : ""), remoteAddress, Instant.now());
        if (admission.key() == null) {
            return new LoginResult(null, LoginFailure.RATE_LIMITED, admission.retryAfterSeconds());
        }
        LoginRateLimiter.Outcome outcome = LoginRateLimiter.Outcome.INCOMPLETE;
        try {
            String storedHash = validAddress ? userRepository.findPasswordHashByEmailLower(email).orElse(null) : null;
            boolean fits = PasswordPolicy.fitsBcrypt(password);
            boolean matches = passwords.matches(fits ? password : "", Objects.requireNonNullElse(storedHash, dummyPasswordHash));
            if (!fits || !matches || storedHash == null) {
                outcome = LoginRateLimiter.Outcome.INCORRECT_CREDENTIALS;
                return new LoginResult(null, LoginFailure.INCORRECT_CREDENTIALS, 0);
            }

            // Lock only after BCrypt and reject the result if the stored password changed while it ran.
            AppUserEntity user = userRepository.findLockedByEmailLower(email).orElse(null);
            if (user == null || !storedHash.equals(user.getPasswordHash())) {
                outcome = LoginRateLimiter.Outcome.INCORRECT_CREDENTIALS;
                return new LoginResult(null, LoginFailure.INCORRECT_CREDENTIALS, 0);
            }
            outcome = LoginRateLimiter.Outcome.CREDENTIALS_VERIFIED;
            if (user.getEmailVerifiedAt() == null) {
                return new LoginResult(null, LoginFailure.EMAIL_NOT_CONFIRMED, 0);
            }
            return new LoginResult(startSession(user, Instant.now()), null, 0);
        } finally {
            loginRateLimiter.finish(admission.key(), outcome, Instant.now());
        }
    }

    @Scheduled(fixedDelayString = "PT1H")
    public void removeExpiredCredentials() {
        Instant now = Instant.now();
        jdbc.update("delete from auth_tokens where expires_at <= ?", Timestamp.from(now));
        accountTokens.removeExpired(now);
    }

    @Transactional
    public AuthResponse confirmEmail(String token) {
        UUID userId = accountTokens.findActiveOwner(token, CONFIRM_EMAIL, Instant.now())
                .orElseThrow(AuthService::unauthorized);
        AppUserEntity user = userRepository.findLockedById(userId).orElseThrow(AuthService::unauthorized);
        Instant now = Instant.now();
        if (user.getEmailVerifiedAt() != null || !accountTokens.consume(token, userId, CONFIRM_EMAIL, now)) {
            throw unauthorized();
        }
        user.setEmailVerifiedAt(now);
        return startSession(user, now);
    }

    @Transactional
    public void resendConfirmation(String submittedEmail, String remoteAddress, boolean portuguese) {
        String email = normalizeEmail(submittedEmail);
        Instant now = Instant.now();
        if (!validEmail(email) || !resendRateLimiter.allow(hash(email), remoteAddress, now)) {
            return;
        }
        userRepository.findLockedByEmailLower(email)
                .filter(user -> user.getEmailVerifiedAt() == null)
                .ifPresent(user -> sendEmailConfirmation(user, portuguese, now));
    }

    void sendEmailConfirmation(AppUserEntity user, boolean portuguese, Instant now) {
        String token = accountTokens.issue(user.getId(), CONFIRM_EMAIL, now);
        mailer.sendConfirmation(user.getEmail(), token, portuguese);
    }

    @Transactional
    public void requestPasswordReset(String submittedEmail, String remoteAddress, boolean portuguese) {
        String email = normalizeEmail(submittedEmail);
        Instant now = Instant.now();
        if (!validEmail(email) || !passwordResetRateLimiter.allow(hash(email), remoteAddress, now)) {
            return;
        }
        userRepository.findLockedByEmailLower(email).ifPresent(user -> {
            String token = accountTokens.issue(user.getId(), RESET_PASSWORD, now);
            mailer.sendPasswordReset(user.getEmail(), token, portuguese);
        });
    }

    @Transactional
    public Optional<FieldError> resetPassword(String token, String newPassword) {
        UUID userId = accountTokens.findActiveOwner(token, RESET_PASSWORD, Instant.now())
                .orElseThrow(AuthService::unauthorized);
        AppUserEntity user = userRepository.findLockedById(userId).orElseThrow(AuthService::unauthorized);
        List<String> problems = PasswordPolicy.validate(newPassword, user.getEmail(), user.getNickname());
        if (!problems.isEmpty()) {
            return Optional.of(new FieldError("newPassword", problems));
        }

        String encoded = passwords.encode(newPassword);
        Instant now = Instant.now();
        if (!accountTokens.consume(token, userId, RESET_PASSWORD, now)) {
            throw unauthorized();
        }
        user.setPasswordHash(encoded);
        if (user.getEmailVerifiedAt() == null) {
            user.setEmailVerifiedAt(now);
        }
        accountTokens.invalidateOutstanding(userId, RESET_PASSWORD, now);
        jdbc.update("delete from auth_tokens where user_id = ?", userId);
        return Optional.empty();
    }

    @Transactional
    public ProfileUpdate updateProfile(UUID userId, String authorization, String fullName, String nickname) {
        String name = Objects.requireNonNullElse(fullName, "").strip();
        Optional<FieldError> nameError = validateFullName(name);
        if (nameError.isPresent()) return new ProfileUpdate(null, nameError.get());
        List<String> problems = NicknamePolicy.validateFormat(nickname);
        if (!problems.isEmpty()) return new ProfileUpdate(null, new FieldError("nickname", problems));

        AppUserEntity user = lockAccountSession(userId, authorization);
        // The unique index arbitrates concurrent claims, including new registrations.
        jdbc.update("update app_users set full_name = ?, nickname = ?, nickname_lower = ? where id = ?",
                name, nickname, NicknamePolicy.normalize(nickname), userId);
        return new ProfileUpdate(new UserProfileDto(userId, user.getEmail(), name, nickname,
                user.getLearnerSessionId()), null);
    }

    @Transactional
    public Optional<FieldError> changePassword(UUID userId, String authorization, String currentPassword, String newPassword) {
        AppUserEntity user = lockAccountSession(userId, authorization);
        if (user.getPasswordHash() == null || !PasswordPolicy.fitsBcrypt(currentPassword)
                || !passwords.matches(currentPassword, user.getPasswordHash())) {
            return Optional.of(new FieldError("currentPassword", List.of("password.incorrectCurrent")));
        }
        List<String> problems = PasswordPolicy.validate(newPassword, user.getEmail(), user.getNickname());
        if (!problems.isEmpty()) return Optional.of(new FieldError("newPassword", problems));

        user.setPasswordHash(passwords.encode(newPassword));
        accountTokens.invalidateOutstanding(userId, RESET_PASSWORD, Instant.now());
        String currentTokenHash = extractBearerToken(authorization).map(AccountTokenService::hash).orElseThrow(AuthService::unauthorized);
        jdbc.update("delete from auth_tokens where user_id = ? and token <> ?", userId, currentTokenHash);
        return Optional.empty();
    }

    private AppUserEntity lockAccountSession(UUID userId, String authorization) {
        AppUserEntity user = userRepository.findLockedById(userId).orElseThrow(AuthService::unauthorized);
        // Recheck after acquiring the lock in case a password reset revoked this session.
        if (!requireAuthenticatedUser(authorization).getId().equals(userId)) throw unauthorized();
        return user;
    }

    private static Optional<FieldError> validateFullName(String name) {
        if (name.isBlank()) return Optional.of(new FieldError("fullName", List.of("fullName.required")));
        if (name.codePointCount(0, name.length()) > 100) {
            return Optional.of(new FieldError("fullName", List.of("fullName.maxLength")));
        }
        if (name.indexOf('\0') >= 0) return Optional.of(new FieldError("fullName", List.of("fullName.invalid")));
        return Optional.empty();
    }

    private AuthResponse startSession(AppUserEntity user, Instant now) {
        user.setLastLoginAt(now);
        userRepository.save(user);
        return new AuthResponse(issueToken(user.getId(), now), toProfileDto(user));
    }

    private AppUserEntity createUserWithLearningSession(String email, Instant now) {
        UUID sessionId = UUID.randomUUID();
        sessionRepository.saveAndFlush(new LearnerSessionEntity(sessionId, now));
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
        extractBearerToken(rawAuthorizationHeader).map(AccountTokenService::hash).ifPresent(tokenRepository::deleteById);
    }

    public UserProfileDto toProfileDto(AppUserEntity user) {
        return new UserProfileDto(user.getId(), user.getEmail(), user.getFullName(), user.getNickname(),
                user.getLearnerSessionId());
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

    private static String normalizeEmail(String submittedEmail) {
        return submittedEmail == null ? "" : submittedEmail.strip().toLowerCase(Locale.ROOT);
    }

    private static boolean validEmail(String email) {
        int separator = email.lastIndexOf('@');
        return email.length() <= 160 && separator > 0 && separator <= 64
                && EMAIL_LOCAL.matcher(email.substring(0, separator)).matches()
                && EMAIL_DOMAIN.matcher(email.substring(separator + 1)).matches();
    }

    private static Optional<String> extractBearerToken(String header) {
        if (header == null || !header.startsWith("Bearer ")) {
            return Optional.empty();
        }
        String token = header.substring(7).trim();
        return validToken(token) ? Optional.of(token) : Optional.empty();
    }

    private static ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    }

    // Owner-only profile. Any future public or other-user API must expose only the nickname.
    public record UserProfileDto(UUID id, String email, String fullName, String nickname, UUID learnerSessionId) {}
    public record ProfileUpdate(UserProfileDto user, FieldError error) {}
    public record AuthResponse(String token, UserProfileDto user) {}
    public record RegistrationRequest(String fullName, String nickname, String email, String password, String language) {}
    public record FieldError(String field, List<String> rules) {}
    public record NicknameAvailability(boolean available, List<String> problems) {}
    public enum LoginFailure { INCORRECT_CREDENTIALS, EMAIL_NOT_CONFIRMED, RATE_LIMITED }
    public record LoginResult(AuthResponse session, LoginFailure failure, long retryAfterSeconds) {}
}
