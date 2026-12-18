package br.com.blocolab.service;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.domain.AuthTokenEntity;
import br.com.blocolab.domain.LearnerSessionEntity;
import br.com.blocolab.repository.AppUserRepository;
import br.com.blocolab.repository.AuthTokenRepository;
import br.com.blocolab.repository.LearnerSessionRepository;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.sql.Timestamp;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.Map;

import static br.com.blocolab.service.AccountTokenService.Purpose.RESET_PASSWORD;
import static br.com.blocolab.service.AccountTokenService.hash;
import static br.com.blocolab.service.AccountTokenService.randomToken;

@Service
public class AuthService {

    private static final SecureRandom PASSWORD_RANDOM = new SecureRandom();
    private static final String TEMPORARY_PASSWORD_ALPHABET =
            "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#@%";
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
    private final JwtService jwtService;
    private final ActivityLogService activity;
    private final NicknamePolicy nicknamePolicy;
    private final AuthFeatures features;
    private final AdminAccess adminAccess;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(12);
    private final String dummyPasswordHash = passwords.encode(randomToken());
    private final AuthRequestRateLimiter registrationRateLimiter = AuthRequestRateLimiter.forEmailRequests();
    private final AuthRequestRateLimiter passwordResetRateLimiter = AuthRequestRateLimiter.forEmailRequests();
    private final AuthRequestRateLimiter nicknameRateLimiter = new AuthRequestRateLimiter(0, 40, Duration.ofMinutes(1));
    private final LoginRateLimiter loginRateLimiter = new LoginRateLimiter();

    public AuthService(AppUserRepository userRepository, AuthTokenRepository tokenRepository,
                       LearnerSessionRepository sessionRepository, JdbcTemplate jdbc, AccountMailer mailer,
                       AccountTokenService accountTokens, NicknamePolicy nicknamePolicy, JwtService jwtService,
                       ActivityLogService activity, AuthFeatures features, AdminAccess adminAccess) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.sessionRepository = sessionRepository;
        this.jdbc = jdbc;
        this.mailer = mailer;
        this.accountTokens = accountTokens;
        this.jwtService = jwtService;
        this.activity = activity;
        this.nicknamePolicy = nicknamePolicy;
        this.features = features;
        this.adminAccess = adminAccess;
    }

    @Transactional
    public Optional<FieldError> register(RegistrationRequest request, String remoteAddress) {
        if (request.email() == null || request.email().isBlank()) {
            return registerWithNickname(request, remoteAddress);
        }
        if (!features.emailLoginEnabled()) {
            return Optional.of(new FieldError("email", List.of("email.disabled")));
        }
        String name = Objects.requireNonNullElse(request.fullName(), "").strip();
        Optional<FieldError> nameError = validateFullName(name);
        if (nameError.isPresent()) return nameError;
        String email = normalizeEmail(request.email());
        if (!validEmail(email)) {
            return Optional.of(new FieldError("email", List.of("email.invalid")));
        }
        List<String> nicknameProblems = validateNewNickname(request.nickname());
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
        if (userRepository.findByEmailLower(email).isPresent()) {
            return Optional.empty();
        }

        AppUserEntity user = createUserWithLearningSession(email, now);
        if (!insertUser(user, name, request.nickname(), encodedPassword, now)) {
            sessionRepository.deleteById(user.getLearnerSessionId());
        }
        return Optional.empty();
    }

    /** Creates an account from a nickname and a password only; the learner can sign in right away. */
    private Optional<FieldError> registerWithNickname(RegistrationRequest request, String remoteAddress) {
        String nickname = Objects.requireNonNullElse(request.nickname(), "");
        List<String> nicknameProblems = validateAvailableNickname(nickname);
        if (!nicknameProblems.isEmpty()) {
            return Optional.of(new FieldError("nickname", nicknameProblems));
        }
        List<String> passwordProblems = PasswordPolicy.validate(request.password(), null, nickname);
        if (!passwordProblems.isEmpty()) {
            return Optional.of(new FieldError("password", passwordProblems));
        }
        Instant now = Instant.now();
        if (!registrationRateLimiter.allow(hash(NicknamePolicy.normalize(nickname)), remoteAddress, now)) {
            return Optional.of(new FieldError("nickname", List.of("nickname.rateLimited")));
        }
        String encodedPassword = passwords.encode(request.password());
        AppUserEntity user = createUserWithLearningSession(null, now);
        if (!insertUser(user, null, nickname, encodedPassword, now)) {
            sessionRepository.deleteById(user.getLearnerSessionId());
            return Optional.of(new FieldError("nickname", List.of("nickname.taken")));
        }
        activity.record("AUTH_REGISTER", user.getId(), null, null, Map.of());
        return Optional.empty();
    }

    private boolean insertUser(AppUserEntity user, String name, String nickname, String passwordHash, Instant now) {
        int inserted = jdbc.update("""
                insert into app_users (id, learner_session_id, email, email_lower, full_name,
                                       nickname, nickname_lower, password_hash, created_at, email_verified_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict do nothing
                """, user.getId(), user.getLearnerSessionId(), user.getEmail(), user.getEmailLower(), name,
                nickname, NicknamePolicy.normalize(nickname), passwordHash, Timestamp.from(now), Timestamp.from(now));
        return inserted == 1;
    }

    public Optional<NicknameAvailability> nicknameAvailability(String nickname, String remoteAddress) {
        if (!nicknameRateLimiter.allow(null, remoteAddress, Instant.now())) {
            return Optional.empty();
        }
        List<String> problems = validateAvailableNickname(nickname);
        return Optional.of(new NicknameAvailability(problems.isEmpty(), problems));
    }

    private List<String> validateNewNickname(String nickname) {
        List<String> problems = NicknamePolicy.validateFormat(nickname);
        return problems.isEmpty() && adminAccess.nicknames().contains(NicknamePolicy.normalize(nickname))
                ? List.of("nickname.reserved") : problems;
    }

    private List<String> validateAvailableNickname(String nickname) {
        List<String> problems = validateNewNickname(nickname);
        return problems.isEmpty() ? nicknamePolicy.validate(nickname) : problems;
    }

    /** Signs in with nickname + password; the e-mail form works only while the e-mail switch is on. */
    @Transactional
    public LoginResult login(String submittedNickname, String submittedEmail, String password, String remoteAddress) {
        boolean byNickname = submittedNickname != null && !submittedNickname.isBlank();
        String identifier = byNickname ? NicknamePolicy.normalize(submittedNickname.strip()) : normalizeEmail(submittedEmail);
        boolean usable = byNickname ? NicknamePolicy.validateFormat(identifier).isEmpty()
                : features.emailLoginEnabled() && validEmail(identifier);
        LoginRateLimiter.Admission admission = loginRateLimiter.begin(hash(usable ? identifier : ""), remoteAddress, Instant.now());
        if (admission.key() == null) {
            return new LoginResult(null, LoginFailure.RATE_LIMITED, admission.retryAfterSeconds());
        }
        LoginRateLimiter.Outcome outcome = LoginRateLimiter.Outcome.INCOMPLETE;
        try {
            String storedHash = !usable ? null : (byNickname
                    ? userRepository.findPasswordHashByNicknameLower(identifier)
                    : userRepository.findPasswordHashByEmailLower(identifier)).orElse(null);
            boolean fits = PasswordPolicy.fitsBcrypt(password);
            boolean matches = passwords.matches(fits ? password : "", Objects.requireNonNullElse(storedHash, dummyPasswordHash));
            if (!fits || !matches || storedHash == null) {
                outcome = LoginRateLimiter.Outcome.INCORRECT_CREDENTIALS;
                return new LoginResult(null, LoginFailure.INCORRECT_CREDENTIALS, 0);
            }

            // Lock only after BCrypt and reject the result if the stored password changed while it ran.
            AppUserEntity user = (byNickname
                    ? userRepository.findLockedByNicknameLower(identifier)
                    : userRepository.findLockedByEmailLower(identifier)).orElse(null);
            if (user == null || !storedHash.equals(user.getPasswordHash())) {
                outcome = LoginRateLimiter.Outcome.INCORRECT_CREDENTIALS;
                return new LoginResult(null, LoginFailure.INCORRECT_CREDENTIALS, 0);
            }
            outcome = LoginRateLimiter.Outcome.CREDENTIALS_VERIFIED;
            return new LoginResult(startSession(user, Instant.now()), null, 0);
        } finally {
            loginRateLimiter.finish(admission.key(), outcome, Instant.now());
        }
    }

    @Transactional
    public AuthResponse loginWithGitHub(String verifiedEmail, String login, String fullName) {
        features.requireGitHub();
        String email = normalizeEmail(verifiedEmail);
        if (!validEmail(email)) {
            throw unauthorized();
        }
        Instant now = Instant.now();
        var existing = userRepository.findLockedByEmailLower(email);
        if (existing.isPresent()) {
            return startSession(existing.get(), now);
        }

        AppUserEntity candidate = createUserWithLearningSession(email, now);
        String fallbackName = login == null || login.isBlank() ? "GitHub" : login.strip();
        String name = fullName == null || fullName.isBlank() ? fallbackName : fullName.strip();
        if (validateFullName(name).isPresent()) {
            name = validateFullName(fallbackName).isEmpty() ? fallbackName : "GitHub";
        }
        String nickname = fallbackName.substring(0, Math.min(fallbackName.length(), 20));
        for (int attempt = 0; attempt < 3; attempt++) {
            if (!validateNewNickname(nickname).isEmpty()) {
                nickname = "gh_" + randomToken().substring(0, 12);
            }
            if (insertUser(candidate, name, nickname, null, now)) {
                AppUserEntity created = userRepository.findLockedById(candidate.getId()).orElseThrow();
                return startSession(created, now);
            }
            existing = userRepository.findLockedByEmailLower(email);
            if (existing.isPresent()) {
                sessionRepository.deleteById(candidate.getLearnerSessionId());
                return startSession(existing.get(), now);
            }
            nickname = "gh_" + randomToken().substring(0, 12);
        }
        throw new IllegalStateException("Could not allocate a GitHub account nickname");
    }

    @Scheduled(fixedDelayString = "PT1H")
    public void removeExpiredCredentials() {
        Instant now = Instant.now();
        jdbc.update("delete from auth_tokens where expires_at <= ?", Timestamp.from(now));
        accountTokens.removeExpired(now);
    }

    @Transactional
    public void requestPasswordReset(String submittedEmail, String remoteAddress, boolean portuguese) {
        features.requireEmailLogin();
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
        features.requireEmailLogin();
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

    /** Admin-only: creates a Dev account with the sign-up nickname and password rules. */
    @Transactional
    public CreateDevResult createDev(AppUserEntity actor, CreateDevRequest request) {
        adminAccess.requireAdmin(actor);
        String nickname = Objects.requireNonNullElse(request == null ? null : request.nickname(), "").strip();
        List<String> nicknameProblems = validateAvailableNickname(nickname);
        if (!nicknameProblems.isEmpty()) {
            return new CreateDevResult(null, new FieldError("nickname", nicknameProblems));
        }
        String password = request.password();
        List<String> passwordProblems = PasswordPolicy.validate(password, null, nickname);
        if (!passwordProblems.isEmpty()) {
            return new CreateDevResult(null, new FieldError("password", passwordProblems));
        }
        String name = Objects.requireNonNullElse(request.fullName(), "").strip();
        Optional<FieldError> nameError = name.isEmpty() ? Optional.empty() : validateFullName(name);
        if (nameError.isPresent()) return new CreateDevResult(null, nameError.get());

        Instant now = Instant.now();
        AppUserEntity user = createUserWithLearningSession(null, now);
        if (!insertUser(user, name.isEmpty() ? null : name, nickname, passwords.encode(password), now)) {
            sessionRepository.deleteById(user.getLearnerSessionId());
            return new CreateDevResult(null, new FieldError("nickname", List.of("nickname.taken")));
        }
        jdbc.update("update app_users set role = ? where id = ?", AdminAccess.DEV, user.getId());
        activity.record("ADMIN_DEV_CREATED", actor.getId(), "account", user.getId().toString(), Map.of());
        return new CreateDevResult(new DevAccount(user.getId(), nickname, AdminAccess.DEV), null);
    }

    @Transactional
    public String adminResetPassword(AppUserEntity actor, String nickname) {
        adminAccess.require(actor);
        AppUserEntity target = userRepository.findLockedByNicknameLower(NicknamePolicy.normalize(nickname.strip()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (adminAccess.isAdmin(target) && !adminAccess.isAdmin(actor)) {
            // A Dev must not take over an Admin account (and with it the right to create Devs).
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acesso restrito a administradores.");
        }

        String password;
        do {
            StringBuilder candidate = new StringBuilder(20);
            for (int i = 0; i < 20; i++) {
                candidate.append(TEMPORARY_PASSWORD_ALPHABET.charAt(
                        PASSWORD_RANDOM.nextInt(TEMPORARY_PASSWORD_ALPHABET.length())));
            }
            password = candidate.toString();
        } while (!PasswordPolicy.validate(password, target.getEmail(), target.getNickname()).isEmpty());

        target.setPasswordHash(passwords.encode(password));
        accountTokens.invalidateOutstanding(target.getId(), RESET_PASSWORD, Instant.now());
        jdbc.update("delete from auth_tokens where user_id = ?", target.getId());
        activity.record("AUTH_ADMIN_PASSWORD_RESET", actor.getId(), "account", target.getId().toString(), Map.of());
        return password;
    }

    @Transactional
    public ProfileUpdate updateProfile(UUID userId, String authorization, String fullName, String nickname) {
        String name = Objects.requireNonNullElse(fullName, "").strip();
        Optional<FieldError> nameError = name.isEmpty() ? Optional.empty() : validateFullName(name);
        if (nameError.isPresent()) return new ProfileUpdate(null, nameError.get());
        List<String> problems = NicknamePolicy.validateFormat(nickname);
        if (!problems.isEmpty()) return new ProfileUpdate(null, new FieldError("nickname", problems));

        AppUserEntity user = lockAccountSession(userId, authorization);
        // An omitted fullName keeps the stored one; only an explicit blank clears it (Goal 23 review).
        if (fullName == null) name = Objects.requireNonNullElse(user.getFullName(), "");
        String nicknameLower = NicknamePolicy.normalize(nickname);
        if (!nicknameLower.equals(user.getNicknameLower()) && adminAccess.nicknames().contains(nicknameLower)) {
            return new ProfileUpdate(null, new FieldError("nickname", List.of("nickname.reserved")));
        }
        // An env-listed Admin keeps the nickname the role is tied to; only its letter case may change.
        if (!nicknameLower.equals(user.getNicknameLower()) && adminAccess.isAdmin(user)) {
            return new ProfileUpdate(null, new FieldError("nickname", List.of("nickname.adminLocked")));
        }
        // The unique index arbitrates concurrent claims, including new registrations.
        jdbc.update("update app_users set full_name = ?, nickname = ?, nickname_lower = ? where id = ?",
                name.isEmpty() ? null : name, nickname, nicknameLower, userId);
        return new ProfileUpdate(new UserProfileDto(userId, user.getEmail(), name.isEmpty() ? null : name, nickname,
                user.getLearnerSessionId(), adminAccess.roleOf(user)), null);
    }

    /**
     * Sets, changes or clears the optional email (Goal 23, ACC-14). The current password is required.
     * A blank email is stored as NULL. A new address needs email sign-in to be enabled, as at sign-up.
     */
    @Transactional
    public ProfileUpdate changeEmail(UUID userId, String authorization, String currentPassword, String submittedEmail) {
        AppUserEntity user = lockAccountSession(userId, authorization);
        if (user.getPasswordHash() == null || !PasswordPolicy.fitsBcrypt(currentPassword)
                || !passwords.matches(currentPassword, user.getPasswordHash())) {
            return new ProfileUpdate(null, new FieldError("currentPassword", List.of("password.incorrectCurrent")));
        }
        String email = normalizeEmail(submittedEmail);
        if (!email.isEmpty()) {
            if (!features.emailLoginEnabled()) return new ProfileUpdate(null, new FieldError("email", List.of("email.disabled")));
            if (!validEmail(email)) return new ProfileUpdate(null, new FieldError("email", List.of("email.invalid")));
        }
        String stored = email.isEmpty() ? null : email;
        // The unique index on email_lower arbitrates concurrent claims.
        jdbc.update("update app_users set email = ?, email_lower = ? where id = ?", stored, stored, userId);
        // A reset link sent to the old address must not work any more.
        accountTokens.invalidateOutstanding(userId, RESET_PASSWORD, Instant.now());
        return new ProfileUpdate(new UserProfileDto(userId, stored, user.getFullName(), user.getNickname(),
                user.getLearnerSessionId(), adminAccess.roleOf(user)), null);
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
        String currentTokenHash = hash(requireBearerClaims(authorization).getId());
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
        String token = issueToken(user);
        activity.record("AUTH_LOGIN", user.getId(), null, null, Map.of());
        return new AuthResponse(token, toProfileDto(user));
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
        Claims claims = requireBearerClaims(rawAuthorizationHeader);
        AuthTokenEntity tokenEntity = tokenRepository.findById(hash(claims.getId()))
                .orElseThrow(AuthService::unauthorized);

        if (!tokenEntity.getExpiresAt().isAfter(Instant.now())
                || !tokenEntity.getUserId().toString().equals(claims.getSubject())) {
            throw unauthorized();
        }

        return userRepository.findById(tokenEntity.getUserId())
                .filter(user -> user.getLearnerSessionId().toString().equals(claims.get("sid")))
                .orElseThrow(AuthService::unauthorized);
    }

    @Transactional
    public void logout(String rawAuthorizationHeader) {
        tokenRepository.deleteById(hash(requireBearerClaims(rawAuthorizationHeader).getId()));
    }

    public UserProfileDto toProfileDto(AppUserEntity user) {
        return new UserProfileDto(user.getId(), user.getEmail(), user.getFullName(), user.getNickname(),
                user.getLearnerSessionId(), adminAccess.roleOf(user));
    }

    private String issueToken(AppUserEntity user) {
        String rawToken = jwtService.issue(user);
        Claims claims = jwtService.parse(rawToken);
        AuthTokenEntity entity = new AuthTokenEntity();
        entity.setToken(hash(claims.getId()));
        entity.setUserId(user.getId());
        entity.setCreatedAt(claims.getIssuedAt().toInstant());
        entity.setExpiresAt(claims.getExpiration().toInstant());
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

    private Claims requireBearerClaims(String header) {
        if (header == null || !header.regionMatches(true, 0, "Bearer ", 0, 7)) {
            throw unauthorized();
        }
        try {
            Claims claims = jwtService.parse(header.substring(7).trim());
            if (claims.getId() == null || claims.getSubject() == null
                    || claims.getIssuedAt() == null || claims.getExpiration() == null) {
                throw unauthorized();
            }
            return claims;
        } catch (JwtException | IllegalArgumentException invalidToken) {
            throw unauthorized();
        }
    }

    private static ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    }

    // Owner-only profile. Any future public or other-user API must expose only the nickname.
    public record UserProfileDto(UUID id, String email, String fullName, String nickname, UUID learnerSessionId,
                                 String role) {}
    public record CreateDevRequest(String nickname, String password, String fullName) {}
    public record DevAccount(UUID id, String nickname, String role) {}
    public record CreateDevResult(DevAccount account, FieldError error) {}
    public record ProfileUpdate(UserProfileDto user, FieldError error) {}
    public record AuthResponse(String token, UserProfileDto user) {}
    public record RegistrationRequest(String fullName, String nickname, String email, String password, String language) {}
    public record FieldError(String field, List<String> rules) {}
    public record NicknameAvailability(boolean available, List<String> problems) {}
    public enum LoginFailure { INCORRECT_CREDENTIALS, RATE_LIMITED }
    public record LoginResult(AuthResponse session, LoginFailure failure, long retryAfterSeconds) {}
}
