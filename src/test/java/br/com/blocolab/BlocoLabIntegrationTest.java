package br.com.blocolab;

import br.com.blocolab.dto.ApiDtos.BlockPayload;
import br.com.blocolab.dto.ApiDtos.ChainResponse;
import br.com.blocolab.dto.ApiDtos.ChallengeAttemptRequest;
import br.com.blocolab.dto.ApiDtos.CurriculumResponse;
import br.com.blocolab.dto.ApiDtos.InspectedBlockDto;
import br.com.blocolab.dto.ApiDtos.QuizAnswerRequest;
import br.com.blocolab.dto.ApiDtos.SessionStateResponse;
import br.com.blocolab.service.AdaptiveAiAssessmentService;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AdaptiveDashboardResponse;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AssessmentQuestionClientDto;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AssessmentRunDto;
import br.com.blocolab.service.AdaptiveAiAssessmentService.StartAssessmentRequest;
import br.com.blocolab.service.AdaptiveAiAssessmentService.SubmitAssessmentItemRequest;
import br.com.blocolab.service.AdaptiveAiAssessmentService.SubmitItemResponse;
import br.com.blocolab.service.AuthService.AuthResponse;
import br.com.blocolab.service.BlockchainService;
import br.com.blocolab.service.LearningSessionService;
import br.com.blocolab.service.ReaBlockchainService;
import br.com.blocolab.service.ReaBlockchainService.CoinbaseItem;
import br.com.blocolab.service.ReaBlockchainService.DistributedEvaluationResponse;
import br.com.blocolab.service.ReaBlockchainService.EditableChainBlock;
import br.com.blocolab.service.ReaBlockchainService.EvaluatedChainResponse;
import br.com.blocolab.service.ReaBlockchainService.SingleBlockResponse;
import br.com.blocolab.service.ReaBlockchainService.TxItem;
import br.com.blocolab.service.UserProgressService.Onboarding;
import br.com.blocolab.service.UserProgressService.Progress;
import br.com.blocolab.service.UserProgressService.Score;
import br.com.blocolab.service.UserProgressService.Streak;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItems;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "GEMINI_API_KEY=")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BlocoLabIntegrationTest {

    private static final String TEST_PASSWORD = "C0rrect!Test-2026";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JavaMailSender mailSender;

    @Autowired
    private ObjectMapper json;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private BlockchainService blockchainService;

    @Autowired
    private ReaBlockchainService reaBlockchainService;

    @Autowired
    private LearningSessionService learningSessionService;

    @Autowired
    private AdaptiveAiAssessmentService adaptiveService;

    @Test
    void shouldGatePasswordSignInBehindConfirmationAndRateLimitGenericFailures() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String email = "login-" + suffix + "@example.test";
        String password = "Bl0ck!Lab-2026";
        String wrongPassword = "Not!MyPass-2026";
        String address = "192.0.2.21";
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("fullName", "Login Test", "nickname", "login_" + suffix,
                                "email", email, "password", password, "language", "en"))))
                .andExpect(status().isAccepted());
        var sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender, timeout(2500)).send(sent.capture());
        var confirmationToken = Pattern.compile("#confirmar-email=([a-f0-9]{64})").matcher(sent.getValue().getText());
        assertThat(confirmationToken.find()).isTrue();

        String incorrect = passwordLogin(email, wrongPassword, address, Locale.ENGLISH)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Incorrect email or password"))
                .andReturn().getResponse().getContentAsString();
        passwordLogin("unknown-" + email, wrongPassword, address, Locale.ENGLISH)
                .andExpect(status().isUnauthorized()).andExpect(content().json(incorrect));
        String legacyAddress = "legacy-" + suffix + "@example.test";
        insertPasswordlessAccount(legacyAddress);
        passwordLogin(legacyAddress, password, address, Locale.ENGLISH)
                .andExpect(status().isUnauthorized()).andExpect(content().json(incorrect));
        passwordLogin(email, password, address, Locale.ENGLISH)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("email_not_confirmed"));
        String confirmResponse = mockMvc.perform(post("/api/auth/confirm-email")
                        .header("X-Account-Token", confirmationToken.group(1)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        AuthResponse confirmed = json.readValue(confirmResponse, AuthResponse.class);
        OffsetDateTime confirmationTime = jdbc.queryForObject("select last_login_at from app_users where id = ?",
                OffsetDateTime.class, confirmed.user().id());

        for (int attempt = 0; attempt < 5; attempt++) {
            passwordLogin(email.toUpperCase(Locale.ROOT), wrongPassword, address, Locale.forLanguageTag("pt-BR"))
                    .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.message").value("E-mail ou senha incorretos"));
        }
        var blocked = passwordLogin(email, password, address, Locale.ENGLISH)
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("login_rate_limited"))
                .andReturn().getResponse();
        assertThat(Long.parseLong(blocked.getHeader(HttpHeaders.RETRY_AFTER))).isBetween(1L, 900L);
        String loginResponse = passwordLogin(email, password, "192.0.2.22", Locale.ENGLISH)
                .andExpect(status().isOk()).andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn().getResponse().getContentAsString();
        AuthResponse signedIn = json.readValue(loginResponse, AuthResponse.class);
        assertThat(signedIn.user().id()).isEqualTo(confirmed.user().id());
        assertThat(signedIn.token()).isNotEqualTo(confirmed.token());
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(signedIn)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.fullName").value("Login Test"))
                .andExpect(jsonPath("$.nickname").value("login_" + suffix))
                .andExpect(jsonPath("$.displayName").doesNotExist());
        assertThat(jdbc.queryForObject("select last_login_at from app_users where id = ?",
                OffsetDateTime.class, confirmed.user().id())).isAfter(confirmationTime);
    }

    private ResultActions passwordLogin(String email, String password, String address, Locale locale) throws Exception {
        return mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email, "password", password)))
                .locale(locale)
                .with(request -> { request.setRemoteAddr(address); return request; }));
    }

    @Test
    void shouldLetAnExistingPasswordlessAccountSetItsFirstPasswordAndRevokeSessions() throws Exception {
        String email = "reset-" + UUID.randomUUID() + "@example.test";
        String password = "Pista@Forte-2026";
        AuthResponse original = registerAndConfirm(email);
        AuthResponse secondSession = loginTestAccount(email);
        jdbc.update("update app_users set password_hash = null where id = ?", original.user().id());
        UUID userId = original.user().id();
        clearInvocations(mailSender);

        for (int attempt = 0; attempt < 4; attempt++) {
            requestPasswordReset(email).andExpect(status().isAccepted())
                    .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"));
        }
        requestPasswordReset("unknown-" + email).andExpect(status().isAccepted());
        var sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender, timeout(2500).times(3)).send(sent.capture());
        List<String> tokens = sent.getAllValues().stream().map(mail -> {
            assertThat(mail.getSubject()).isEqualTo("Redefina sua senha no BlockLab");
            assertThat(mail.getText()).contains("30 minutos");
            var match = Pattern.compile("/#redefinir-senha=([a-f0-9]{64})").matcher(mail.getText());
            assertThat(match.find()).isTrue();
            return match.group(1);
        }).toList();
        String expiredHash = sha256(tokens.getFirst());
        OffsetDateTime expires = jdbc.queryForObject("select expires_at from account_tokens where token_hash = ?",
                OffsetDateTime.class, expiredHash);
        assertThat(expires.toInstant())
                .isBetween(Instant.now().plus(Duration.ofMinutes(29)), Instant.now().plus(Duration.ofMinutes(30)));
        jdbc.update("update account_tokens set expires_at = ? where token_hash = ?",
                Timestamp.from(Instant.now().minusSeconds(1)), expiredHash);
        resetPassword(tokens.getFirst(), password).andExpect(status().isUnauthorized());

        String token = tokens.get(1);
        mockMvc.perform(post("/api/auth/confirm-email").header("X-Account-Token", token))
                .andExpect(status().isUnauthorized());
        resetPassword(token, "senha123").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("newPassword")).andExpect(jsonPath("$.rules[0]").value("password.minLength"));
        resetPassword(token, password).andExpect(status().isNoContent());
        resetPassword(token, password).andExpect(status().isUnauthorized());
        resetPassword(tokens.get(2), password).andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForObject("select used_at from account_tokens where token_hash = ?", OffsetDateTime.class, sha256(token)))
                .isNotNull();
        for (AuthResponse session : List.of(original, secondSession)) {
            mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(session)))
                    .andExpect(status().isUnauthorized());
        }
        passwordLogin(email, password, "192.0.2.24", Locale.ENGLISH).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(userId.toString()));
    }

    private ResultActions requestPasswordReset(String email) throws Exception {
        return mockMvc.perform(post("/api/auth/password/forgot").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email, "language", "pt-BR"))));
    }

    private ResultActions resetPassword(String token, String password) throws Exception {
        return mockMvc.perform(post("/api/auth/password/reset").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("token", token, "newPassword", password))));
    }

    @Test
    void shouldRegisterOnceWithBcryptAndReturnTheSameResponseForAnExistingEmail() throws Exception {
        String nickname = "Registro_" + UUID.randomUUID().toString().substring(0, 8);
        String email = nickname.toLowerCase(Locale.ROOT) + "@example.test";
        String password = "Bl0ck!Lab-2026";
        var request = new HashMap<>(Map.of("fullName", "Conta Teste", "nickname", nickname, "email", email,
                "password", password, "language", "en"));
        request.put("fullName", "Conta\u0000Teste");
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("fullName"))
                .andExpect(jsonPath("$.rules[0]").value("fullName.invalid"));
        request.put("fullName", "Conta Teste");
        request.put("email", "first..last@example.test");
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("email"))
                .andExpect(jsonPath("$.rules[0]").value("email.invalid"));
        request.put("email", email);
        request.put("password", "senha123");
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("password"))
                .andExpect(jsonPath("$.rules").value(hasItems("password.minLength", "password.uppercase", "password.symbol")));
        request.put("password", password);

        long initialSessionCount = jdbc.queryForObject("select count(*) from learner_sessions", Long.class);
        String expectedBody = "{\"message\":\"auth.registrationAccepted\"}";
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isAccepted()).andExpect(content().json(expectedBody));
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isAccepted()).andExpect(content().json(expectedBody));
        request.put("email", "other-" + email);
        request.put("nickname", nickname.toUpperCase(Locale.ROOT));
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isAccepted()).andExpect(content().json(expectedBody));

        var sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender, timeout(2500).times(2)).send(sent.capture());
        assertThat(sent.getAllValues()).extracting(SimpleMailMessage::getSubject)
                .containsExactlyInAnyOrder("Confirm your email for BlockLab", "BlockLab sign-up attempt");
        assertThat(countRows("app_users", "email_lower", email)).isEqualTo(1);
        assertThat(countRows("app_users", "email_lower", "other-" + email)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from learner_sessions", Long.class))
                .isEqualTo(initialSessionCount + 1);
        assertThat(jdbc.queryForObject("select full_name from app_users where email_lower = ?", String.class, email))
                .isEqualTo("Conta Teste");
        assertThat(jdbc.queryForObject("select email_verified_at from app_users where email_lower = ?", OffsetDateTime.class, email))
                .isNull();
        String stored = jdbc.queryForObject("select password_hash from app_users where email_lower = ?", String.class, email);
        assertThat(stored).startsWith("$2a$12$").isNotEqualTo(password);
        assertThat(new BCryptPasswordEncoder().matches(password, stored)).isTrue();

        mockMvc.perform(get("/api/auth/nickname-available")
                        .param("nickname", nickname.toUpperCase(Locale.ROOT)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.problems[0]").value("nickname.taken"));
        for (int attempt = 0; attempt < 40; attempt++) {
            mockMvc.perform(get("/api/auth/nickname-available").param("nickname", "available-user")
                            .with(req -> { req.setRemoteAddr("192.0.2.42"); return req; }))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.available").value(true));
        }
        mockMvc.perform(get("/api/auth/nickname-available").param("nickname", "available-user")
                        .with(req -> { req.setRemoteAddr("192.0.2.42"); return req; }))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.problems[0]").value("nickname.rateLimited"));
    }

    @Test
    void shouldConfirmPendingEmailOnceAndRateLimitResends() throws Exception {
        String email = "confirm-" + UUID.randomUUID() + "@example.test";
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        String nickname = "test_" + userId.toString().substring(0, 8);
        jdbc.update("insert into learner_sessions (id) values (?)", sessionId);
        jdbc.update("""
                insert into app_users (id, learner_session_id, email, email_lower, nickname, nickname_lower)
                values (?, ?, ?, ?, ?, ?)
                """, userId, sessionId, email, email, nickname, nickname);

        for (int attempt = 0; attempt < 4; attempt++) {
            mockMvc.perform(post("/api/auth/confirm-email/resend").contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(Map.of("email", email, "language", "pt-BR"))))
                    .andExpect(status().isAccepted()).andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"));
        }
        mockMvc.perform(post("/api/auth/confirm-email/resend").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"unknown@example.test\"}"))
                .andExpect(status().isAccepted());

        var sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender, timeout(2500).times(3)).send(sent.capture());
        assertThat(countRows("account_tokens", "user_id", userId)).isEqualTo(3);
        List<String> tokens = sent.getAllValues().stream().map(mail -> {
            assertThat(mail.getSubject()).isEqualTo("Confirme seu e-mail no BlockLab");
            assertThat(mail.getText()).contains("24 horas");
            var match = Pattern.compile("/#confirmar-email=([a-f0-9]{64})").matcher(mail.getText());
            assertThat(match.find()).isTrue();
            return match.group(1);
        }).toList();
        assertThat(countRows("account_tokens", "token_hash", tokens.getFirst())).isZero();
        String hash = sha256(tokens.getFirst());
        Instant expires = jdbc.queryForObject("select expires_at from account_tokens where token_hash = ?",
                OffsetDateTime.class, hash).toInstant();
        assertThat(expires).isBetween(Instant.now().plus(Duration.ofHours(23)), Instant.now().plus(Duration.ofHours(24)));
        jdbc.update("update account_tokens set expires_at = ? where token_hash = ?",
                Timestamp.from(Instant.now().minusSeconds(1)), hash);
        mockMvc.perform(post("/api/auth/confirm-email").header("X-Account-Token", tokens.getFirst()))
                .andExpect(status().isUnauthorized());

        String response = mockMvc.perform(post("/api/auth/confirm-email").header("X-Account-Token", tokens.get(1)))
                .andExpect(status().isOk()).andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn().getResponse().getContentAsString();
        AuthResponse signedIn = json.readValue(response, AuthResponse.class);
        assertThat(signedIn.user().id()).isEqualTo(userId);
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(signedIn)))
                .andExpect(status().isOk());
        for (String token : tokens.subList(1, 3)) {
            mockMvc.perform(post("/api/auth/confirm-email").header("X-Account-Token", token))
                    .andExpect(status().isUnauthorized());
        }
        assertThat(jdbc.queryForObject("select email_verified_at from app_users where id = ?", OffsetDateTime.class, userId))
                .isNotNull();
        assertThat(jdbc.queryForObject("select count(*) from account_tokens where user_id = ? and used_at is not null",
                Integer.class, userId)).isEqualTo(1);
    }

    @Test
    void shouldAllowGuestLabsAndProtectAccountRoutesWithEmailSignIn() throws Exception {
        // Visitantes podem usar os simuladores, incluindo o cálculo de hash.
        for (String lab : List.of("block", "chain", "distributed", "tokens", "coinbase")) {
            mockMvc.perform(get("/api/rea/" + lab + "/default"))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(post("/api/rea/hash")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"text\":\"BlockLab\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/assessments/sessions/" + UUID.randomUUID() + "/dashboard"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/assessments/sessions/" + UUID.randomUUID() + "/start")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"assessmentType\":\"LEVEL_PROGRESSION\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/progress")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/account")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/account")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/progress/merge").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        String confirmationToken = requestConfirmationToken("CAIO@blocklab.test");
        AuthResponse byEmail = confirmEmail(confirmationToken);
        assertThat(byEmail.user().email()).isEqualTo("caio@blocklab.test");
        assertThat(byEmail.token()).hasSize(64);
        mockMvc.perform(post("/api/auth/confirm-email").header("X-Account-Token", confirmationToken))
                .andExpect(status().isUnauthorized());

        // Acesso autenticado libera rotas protegidas (200) e bloqueia sessão alheia (403)
        mockMvc.perform(get("/api/rea/block/default")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + byEmail.token()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/assessments/sessions/" + byEmail.user().learnerSessionId() + "/dashboard")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + byEmail.token()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/assessments/sessions/" + UUID.randomUUID() + "/dashboard")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + byEmail.token()))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/assessments/sessions/" + UUID.randomUUID() + "/start")
                        .header(HttpHeaders.AUTHORIZATION, bearer(byEmail))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"assessmentType\":\"LEVEL_PROGRESSION\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/assessments/sessions/" + byEmail.user().learnerSessionId() + "/start")
                        .header(HttpHeaders.AUTHORIZATION, bearer(byEmail))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"assessmentType\":\"LEVEL_PROGRESSION\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questions.length()").value(6));
    }

    @Test
    void shouldStoreHashedConfirmationTokensForTwentyFourHoursAndRejectExpiredVerification() throws Exception {
        String email = "expiry@blocklab.test";
        Duration lifetime = Duration.ofHours(24);
        Instant before = Instant.now();
        String token = requestConfirmationToken(email);
        Instant after = Instant.now();
        String tokenHash = sha256(token);
        OffsetDateTime expires = jdbc.queryForObject("""
                select expires_at from account_tokens
                where token_hash = ? and purpose = 'CONFIRM_EMAIL'
                """, OffsetDateTime.class, tokenHash);
        assertThat(expires.toInstant()).isBetween(before.plus(lifetime).minusMillis(1), after.plus(lifetime).plusMillis(1));
        assertThat(countRows("account_tokens", "token_hash", token)).isZero();

        jdbc.update("update account_tokens set expires_at = ? where token_hash = ?",
                Timestamp.from(Instant.now().minusSeconds(1)), tokenHash);
        mockMvc.perform(post("/api/auth/confirm-email").header("X-Account-Token", token))
                .andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForObject("select email_verified_at from app_users where email_lower = ?",
                OffsetDateTime.class, email)).isNull();
    }

    @Test
    void shouldMergeFurthestLessonBestScoreAndLongestStreakThenLoadOnAnotherDevice() throws Exception {
        String email = "merge@blocklab.test";
        AuthResponse firstLogin = registerAndConfirm(email);
        Onboarding answers = new Onboarding("developer", "build", "15", null);
        Progress first = new Progress(answers, Map.of("lesson-1", "complete"), Map.of("lesson-1", new Score(3, 4)),
                new Streak(3, "2025-07-08", 3));
        assertThat(mergeProgress(firstLogin, first)).isEqualTo(first);

        Progress older = new Progress(null, Map.of("lesson-1", "started", "lesson-2", "started"),
                Map.of("lesson-1", new Score(4, 6)), new Streak(9, "2025-6-12", 0));
        Progress merged = mergeProgress(firstLogin, older);
        assertThat(merged.onboarding()).isEqualTo(answers);
        assertThat(merged.lessons()).containsEntry("lesson-1", "complete").containsEntry("lesson-2", "started");
        assertThat(merged.quizScores()).containsEntry("lesson-1", new Score(3, 4));
        assertThat(merged.streak()).isEqualTo(new Streak(3, "2025-07-08", 9));

        AuthResponse secondLogin = loginTestAccount(email);
        assertThat(secondLogin.token()).isNotEqualTo(firstLogin.token());
        assertThat(secondLogin.user().id()).isEqualTo(firstLogin.user().id());
        String persisted = mockMvc.perform(get("/api/progress").header(HttpHeaders.AUTHORIZATION, bearer(secondLogin)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(json.readValue(persisted, Progress.class)).isEqualTo(merged);
    }

    @Test
    void shouldMergeGuestDiagnosticAndLaboratoryProgressWithoutRegressions() throws Exception {
        String email = "diagnostic-and-labs@blocklab.test";
        AuthResponse first = registerAndConfirm(email);
        Onboarding preferences = new Onboarding("beginner", "curious", "5", null);
        Progress firstDevice = new Progress(preferences,
                Map.of("lesson-1", "complete", "lab-hash", "complete", "lab-tokens", "started"),
                Map.of("diagnostic-v1", new Score(6, 8)), null);
        mergeProgress(first, firstDevice);

        AuthResponse second = loginTestAccount(email);
        Progress secondDevice = new Progress(null, Map.of("lab-hash", "started", "lab-coinbase", "started"),
                Map.of("diagnostic-v1", new Score(2, 8)), null);
        Progress merged = mergeProgress(second, secondDevice);
        assertThat(merged.onboarding()).isEqualTo(preferences);
        assertThat(merged.quizScores()).isEqualTo(Map.of("diagnostic-v1", new Score(6, 8)));
        assertThat(merged.lessons()).isEqualTo(Map.of(
                "lesson-1", "complete", "lab-hash", "complete", "lab-tokens", "started", "lab-coinbase", "started"));
        mockMvc.perform(get("/api/progress").header(HttpHeaders.AUTHORIZATION, bearer(first)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quizScores['diagnostic-v1'].correct").value(6))
                .andExpect(jsonPath("$.lessons['lab-coinbase']").value("started"));

        for (String invalid : List.of(
                "{\"quizScores\":{\"diagnostic-v1\":{\"correct\":2,\"total\":7}}}",
                "{\"lessons\":{\"lab-block-hash\":\"complete\"}}"
        )) {
            mockMvc.perform(post("/api/progress/merge").header(HttpHeaders.AUTHORIZATION, bearer(first))
                            .contentType(MediaType.APPLICATION_JSON).content(invalid))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    void shouldJoinAdjacentAndOverlappingStreaksWithoutCountingGapsOrRetries() throws Exception {
        AuthResponse login = registerAndConfirm("streak@blocklab.test");
        Progress initial = new Progress(null, null, null, new Streak(5, "2026-11-30", 5));
        assertThat(mergeProgress(login, initial).streak()).isEqualTo(initial.streak());

        Progress nextDay = new Progress(null, null, null, new Streak(1, "2026-12-01", 1));
        assertThat(mergeProgress(login, nextDay).streak()).isEqualTo(new Streak(6, "2026-12-01", 6));
        assertThat(mergeProgress(login, nextDay).streak()).isEqualTo(new Streak(6, "2026-12-01", 6));

        Progress earlierOverlap = new Progress(null, null, null, new Streak(5, "2026-11-27", 5));
        assertThat(mergeProgress(login, earlierOverlap).streak()).isEqualTo(new Streak(9, "2026-12-01", 9));

        Progress afterGap = new Progress(null, null, null, new Streak(2, "2026-12-04", 2));
        assertThat(mergeProgress(login, afterGap).streak()).isEqualTo(new Streak(2, "2026-12-04", 9));
    }

    @Test
    void shouldUpdateOnlyTheOwnersProfileAndKeepTheOriginalSessionWhenChangingPassword() throws Exception {
        String email = "settings@blocklab.test";
        AuthResponse owner = registerAndConfirm(email);
        AuthResponse anotherDevice = loginTestAccount(email);
        AuthResponse anotherAccount = registerAndConfirm("settings-other@blocklab.test");
        String otherNickname = anotherAccount.user().nickname().toUpperCase(Locale.ROOT);

        changeProfile(owner, "New Private Name", "admin").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.rules[0]").value("nickname.reserved"));
        changeProfile(owner, "New Private Name", otherNickname).andExpect(status().isConflict())
                .andExpect(jsonPath("$.rules[0]").value("nickname.taken"));
        String recased = owner.user().nickname().toUpperCase(Locale.ROOT);
        changeProfile(owner, "  New Private Name  ", recased).andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("New Private Name"))
                .andExpect(jsonPath("$.nickname").value(recased));
        changeProfile(owner, "New Private Name", "SettingsLearner").andExpect(status().isOk());
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(anotherAccount)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nickname").value(anotherAccount.user().nickname()))
                .andExpect(jsonPath("$.fullName").value(anotherAccount.user().fullName()));

        String newPassword = "Br1ght!Future-2026";
        changePassword(owner, "wrong", newPassword).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("currentPassword"));
        changePassword(owner, TEST_PASSWORD, "weak").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("newPassword"));
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(anotherDevice)))
                .andExpect(status().isOk());
        clearInvocations(mailSender);
        requestPasswordReset(email).andExpect(status().isAccepted());
        String pendingReset = sentAccountToken("Redefina sua senha no BlockLab", "redefinir-senha");
        changePassword(owner, TEST_PASSWORD, newPassword).andExpect(status().isNoContent());
        resetPassword(pendingReset, TEST_PASSWORD).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(owner)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.nickname").value("SettingsLearner"));
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(anotherDevice)))
                .andExpect(status().isUnauthorized());
        passwordLogin(email, TEST_PASSWORD, "192.0.2.24", Locale.ENGLISH).andExpect(status().isUnauthorized());
        passwordLogin(email, newPassword, "192.0.2.24", Locale.ENGLISH).andExpect(status().isOk());
    }

    private ResultActions changeProfile(AuthResponse owner, String fullName, String nickname) throws Exception {
        return mockMvc.perform(patch("/api/account/profile").header(HttpHeaders.AUTHORIZATION, bearer(owner))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("fullName", fullName, "nickname", nickname))));
    }

    private ResultActions changePassword(AuthResponse owner, String currentPassword, String newPassword) throws Exception {
        return mockMvc.perform(post("/api/account/password").header(HttpHeaders.AUTHORIZATION, bearer(owner))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("currentPassword", currentPassword, "newPassword", newPassword))));
    }

    @Test
    void shouldPersistOptInAndCascadeAccountDeletionWithoutAffectingAnotherAccount() throws Exception {
        String email = "delete@blocklab.test";
        AuthResponse login = registerAndConfirm(email);
        AuthResponse other = registerAndConfirm("keep@blocklab.test");
        UUID userId = login.user().id();
        UUID sessionId = login.user().learnerSessionId();

        mockMvc.perform(get("/api/account").header(HttpHeaders.AUTHORIZATION, bearer(login)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.notificationOptIn").value(false));
        mockMvc.perform(patch("/api/account/settings").header(HttpHeaders.AUTHORIZATION, bearer(login))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"notificationOptIn\":true}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/account").header(HttpHeaders.AUTHORIZATION, bearer(login)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.notificationOptIn").value(true));

        mergeProgress(login, new Progress(null, Map.of("lesson-1", "complete"), null, null));
        adaptiveService.completeLabMission(sessionId, "hash-empty");
        AssessmentRunDto run = adaptiveService.startOrResumeAssessment(sessionId, new StartAssessmentRequest("DIAGNOSTIC", null, null));
        adaptiveService.submitAssessmentItem(sessionId, run.runId(),
                new SubmitAssessmentItemRequest(run.questions().getFirst().id(), 0, 4200L, 0, "HIGH"));
        jdbc.update("insert into session_experiments (session_id, concept_id) values (?, 'hash')", sessionId);
        jdbc.update("""
                insert into session_perceptions (session_id, clarity, ease, usefulness, confidence)
                values (?, 4, 4, 4, 4)
                """, sessionId);
        jdbc.update("""
                insert into session_quiz_answers (session_id, question_id, assessment_type, selected_option, is_correct)
                select ?, id, 'PRE', 0, false from questions limit 1
                """, sessionId);
        jdbc.update("""
                insert into session_challenge_attempts (session_id, question_id, concept_id, selected_option, is_correct)
                select ?, id, concept_id, 0, false from questions limit 1
                """, sessionId);
        clearInvocations(mailSender);
        requestPasswordReset(email).andExpect(status().isAccepted());
        String pendingToken = sentAccountToken("Redefina sua senha no BlockLab", "redefinir-senha");

        List<String> sessionTables = List.of("assessment_runs", "assessment_item_telemetry", "learner_concept_mastery",
                "session_lab_missions", "session_quiz_answers", "session_experiments", "session_challenge_attempts", "session_perceptions");
        assertThat(sessionTables).allSatisfy(table -> assertThat(countRows(table, "session_id", sessionId)).isPositive());
        assertThat(countRows("auth_tokens", "user_id", userId)).isPositive();
        assertThat(countRows("user_progress", "user_id", userId)).isOne();
        assertThat(countRows("account_tokens", "token_hash", sha256(pendingToken))).isOne();

        mockMvc.perform(delete("/api/account").header(HttpHeaders.AUTHORIZATION, bearer(login)))
                .andExpect(status().isNoContent());

        assertThat(sessionTables).allSatisfy(table -> assertThat(countRows(table, "session_id", sessionId)).isZero());
        assertThat(countRows("learner_sessions", "id", sessionId)).isZero();
        assertThat(countRows("app_users", "id", userId)).isZero();
        assertThat(countRows("auth_tokens", "user_id", userId)).isZero();
        assertThat(countRows("user_progress", "user_id", userId)).isZero();
        assertThat(countRows("account_tokens", "user_id", userId)).isZero();
        resetPassword(pendingToken, TEST_PASSWORD).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(login)))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(other)))
                .andExpect(status().isOk());
    }

    private void insertPasswordlessAccount(String email) {
        UUID id = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        String nickname = "user_" + id.toString().substring(0, 8);
        jdbc.update("insert into learner_sessions (id) values (?)", sessionId);
        jdbc.update("""
                insert into app_users (id, learner_session_id, email, email_lower, nickname, nickname_lower, email_verified_at)
                values (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, id, sessionId, email, email, nickname, nickname);
    }

    private AuthResponse registerAndConfirm(String email) throws Exception {
        return confirmEmail(requestConfirmationToken(email));
    }

    private String requestConfirmationToken(String email) throws Exception {
        clearInvocations(mailSender);
        String testAddress = "192.0.2." + (1 + Math.floorMod(email.toLowerCase(Locale.ROOT).hashCode(), 254));
        String nickname = "test_" + UUID.randomUUID().toString().substring(0, 8);
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .with(request -> { request.setRemoteAddr(testAddress); return request; })
                        .content(json.writeValueAsString(Map.of("email", email, "language", "en",
                                "fullName", "Test Learner", "nickname", nickname, "password", TEST_PASSWORD))))
                .andExpect(status().isAccepted());
        return sentAccountToken("Confirm your email for BlockLab", "confirmar-email");
    }

    private String sentAccountToken(String subject, String fragment) {
        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender, timeout(2500)).send(sent.capture());
        assertThat(sent.getValue().getSubject()).isEqualTo(subject);
        assertThat(sent.getValue().getFrom()).startsWith("BlockLab <");
        var token = Pattern.compile("#" + fragment + "=([a-f0-9]{64})").matcher(sent.getValue().getText());
        assertThat(token.find()).isTrue();
        return token.group(1);
    }

    private AuthResponse confirmEmail(String token) throws Exception {
        String response = mockMvc.perform(post("/api/auth/confirm-email").header("X-Account-Token", token))
                .andExpect(status().isOk()).andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn().getResponse().getContentAsString();
        return json.readValue(response, AuthResponse.class);
    }

    private AuthResponse loginTestAccount(String email) throws Exception {
        String response = passwordLogin(email, TEST_PASSWORD, "192.0.2.24", Locale.ENGLISH)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readValue(response, AuthResponse.class);
    }

    private Progress mergeProgress(AuthResponse login, Progress progress) throws Exception {
        String response = mockMvc.perform(post("/api/progress/merge").header(HttpHeaders.AUTHORIZATION, bearer(login))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(progress)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readValue(response, Progress.class);
    }

    private static String bearer(AuthResponse login) {
        return "Bearer " + login.token();
    }

    private static String sha256(String token) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
    }

    private int countRows(String table, String field, Object value) {
        return jdbc.queryForObject("select count(*) from " + table + " where " + field + " = ?", Integer.class, value);
    }

    @Test
    void shouldMineProofOfWorkCascadeChainsAndDetectCoinbaseOverspending() {
        SingleBlockResponse mined = reaBlockchainService.mineSingleBlock(1, "Bloco REA", 3);
        assertThat(mined.valid()).isTrue();
        assertThat(mined.hash()).startsWith("000");

        EvaluatedChainResponse defaultChain = reaBlockchainService.getDefaultChain();
        assertThat(defaultChain.blocks()).hasSize(5);
        assertThat(defaultChain.allValid()).isTrue();

        DistributedEvaluationResponse dist = reaBlockchainService.getDefaultDistributed();
        assertThat(dist.hasMajority()).isTrue();
        assertThat(dist.consensusCount()).isEqualTo(3);

        List<EditableChainBlock> ledger = List.of(
                new EditableChainBlock(1, 0, ReaBlockchainService.GENESIS_HASH, null,
                        new CoinbaseItem("100.00", "Anders"),
                        List.of(new TxItem("150.00", "Anders", "Sophia")))
        );
        EvaluatedChainResponse audited = reaBlockchainService.evaluateChain(ledger, 2, true);
        assertThat(audited.balanceViolations()).hasSize(1);
        assertThat(audited.blocks().get(0).solvent()).isFalse();
    }

    @Test
    void shouldTrackBehavioralTelemetryAndProgressGraduallyAcrossLevels() {
        CurriculumResponse curriculum = learningSessionService.getCurriculum();
        assertThat(curriculum.concepts()).hasSize(6);

        UUID sessionId = UUID.randomUUID();
        AdaptiveDashboardResponse initial = adaptiveService.getDashboard(sessionId);
        assertThat(initial.globalLevel()).isEqualTo(1);
        assertThat(initial.diagnosticCompleted()).isFalse();
        assertThat(initial.totalMissionsCount()).isEqualTo(18);

        AdaptiveDashboardResponse afterMission = adaptiveService.completeLabMission(sessionId, "hash-empty");
        assertThat(afterMission.completedMissionsCount()).isEqualTo(1);

        AssessmentRunDto diagRun = adaptiveService.startOrResumeAssessment(
                sessionId, new StartAssessmentRequest("DIAGNOSTIC", null, null)
        );
        assertThat(diagRun.questions()).hasSize(6);
        assertThat(diagRun.questions()).allSatisfy(question -> {
            assertThat(question.english().prompt()).isNotBlank().isNotEqualTo(question.prompt());
            assertThat(question.english().options()).hasSize(4);
            assertThat(question.english().explanation()).isNull();
            assertThat(question.correctIndex()).isNull();
        });

        SubmitItemResponse lastResp = null;
        for (int i = 0; i < diagRun.questions().size(); i++) {
            AssessmentQuestionClientDto q = diagRun.questions().get(i);
            int chosen = i < 4 ? findCorrectOptionForDiagnostic(q.id()) : 3;
            long rtMs = i < 4 ? 8500L : 2100L;
            int switches = i == 1 ? 1 : 0;
            String conf = "HIGH";
            lastResp = adaptiveService.submitAssessmentItem(
                    sessionId,
                    diagRun.runId(),
                    new SubmitAssessmentItemRequest(q.id(), chosen, rtMs, switches, conf)
            );
        }

        assertThat(lastResp).isNotNull();
        assertThat(lastResp.run().status()).isEqualTo("COMPLETED");
        assertThat(lastResp.run().levelAfter()).isEqualTo(2);
        assertThat(lastResp.run().aiDiagnosis()).startsWith("Análise Estatística");
        assertThat(lastResp.run().aiDiagnosisEn()).isNull();
        assertThat(lastResp.run().questions()).allSatisfy(question -> {
            assertThat(question.english().explanation()).isNotBlank();
            assertThat(question.english().remediationTip()).isNotBlank();
        });

        AssessmentRunDto level2Run = adaptiveService.startOrResumeAssessment(
                sessionId, new StartAssessmentRequest("LEVEL_PROGRESSION", 2, null)
        );
        assertThat(level2Run.targetLevel()).isEqualTo(2);
        assertThat(level2Run.questions()).hasSize(6);
        assertThat(level2Run.questions()).filteredOn(question -> question.id().startsWith("dyn-"))
                .hasSizeGreaterThanOrEqualTo(2)
                .allSatisfy(question -> {
                    assertThat(question.english().prompt()).isNotBlank();
                    assertThat(question.english().options()).hasSize(4);
                    assertThat(question.english().explanation()).isNull();
                });
    }

    @Test
    void shouldPreserveLegacyBlockchainCompatibility() {
        BlockPayload block = new BlockPayload(1L, "Atividade entregue", BlockchainService.GENESIS_HASH, 0L);
        assertThat(blockchainService.serializeBlock(block)).contains("\"index\":1");

        ChainResponse chain = blockchainService.createDefaultChain();
        assertThat(chain.inspected()).allMatch(InspectedBlockDto::isValid);

        UUID sessionId = UUID.randomUUID();
        learningSessionService.recordQuizAnswer(sessionId, new QuizAnswerRequest("pre-hash-repeat", "PRE", 1));
        SessionStateResponse state = learningSessionService.recordChallengeAttempt(
                sessionId, new ChallengeAttemptRequest("challenge-hash-space", 0)
        );
        assertThat(state.preScore().correct()).isEqualTo(1);
    }

    private int findCorrectOptionForDiagnostic(String questionId) {
        return switch (questionId) {
            case "aq-hash-l1", "aq-chain-l1" -> 0;
            default -> 1;
        };
    }
}
