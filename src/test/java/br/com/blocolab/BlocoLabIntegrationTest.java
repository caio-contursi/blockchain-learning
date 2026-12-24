package br.com.blocolab;

import br.com.blocolab.dto.ApiDtos.BlockPayload;
import br.com.blocolab.dto.ApiDtos.ChainResponse;
import br.com.blocolab.dto.ApiDtos.ChallengeAttemptRequest;
import br.com.blocolab.dto.ApiDtos.CurriculumResponse;
import br.com.blocolab.dto.ApiDtos.InspectedBlockDto;
import br.com.blocolab.dto.ApiDtos.QuizAnswerRequest;
import br.com.blocolab.dto.ApiDtos.SessionStateResponse;
import br.com.blocolab.service.AdaptiveAiAssessmentService;
import br.com.blocolab.service.ActivityLogService;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AdaptiveDashboardResponse;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AssessmentQuestionClientDto;
import br.com.blocolab.service.AdaptiveAiAssessmentService.AssessmentRunDto;
import br.com.blocolab.service.AdaptiveAiAssessmentService.StartAssessmentRequest;
import br.com.blocolab.service.AdaptiveAiAssessmentService.SubmitAssessmentItemRequest;
import br.com.blocolab.service.AdaptiveAiAssessmentService.SubmitItemResponse;
import br.com.blocolab.service.AuthService.AuthResponse;
import br.com.blocolab.service.BlockchainService;
import br.com.blocolab.service.FirstDiagnosticService.Answer;
import br.com.blocolab.service.FirstDiagnosticService.DiagnosticReview;
import br.com.blocolab.service.FirstDiagnosticService.DiagnosticState;
import br.com.blocolab.service.FirstDiagnosticReport;
import br.com.blocolab.service.ItemRecalibrationJob;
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
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItems;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"GEMINI_API_KEY=", "blocolab.jwt.secret=" + JwtServiceTest.TEST_SECRET})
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
    private ItemRecalibrationJob itemRecalibration;

    @Autowired
    private LearningSessionService learningSessionService;

    @Autowired
    private AdaptiveAiAssessmentService adaptiveService;

    @Test
    void shouldReadOnlyTheOwnersActivityAndTolerateLogWriteFailures() throws Exception {
        AuthResponse owner = registerAndConfirm("activity-owner@example.test");
        AuthResponse other = registerAndConfirm("activity-other@example.test");

        activityLog.record("LAB_HASH", owner.user().id(), "lab", "hash", Map.of("attempts", 1));
        activityLog.record("LAB_BLOCK_MINE", owner.user().id(), "lab", "block", Map.of());
        activityLog.record("AUTH_LOGIN", other.user().id(), null, null, Map.of());
        // A missing account triggers a database constraint failure in the isolated write.
        activityLog.record("AUTH_LOGIN", UUID.randomUUID(), null, null, Map.of());
        activityLog.record("AUTH_LOGIN_FAILED", null, null, null, Map.of());

        mockMvc.perform(get("/api/account/activity")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/account/activity").param("limit", "1")
                        .header(HttpHeaders.AUTHORIZATION, bearer(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].action").value("LAB_BLOCK_MINE"))
                .andExpect(jsonPath("$.hasNext").value(true));
        mockMvc.perform(get("/api/account/activity").param("limit", "1").param("page", "1")
                        .header(HttpHeaders.AUTHORIZATION, bearer(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].action").value("LAB_HASH"))
                .andExpect(jsonPath("$.items[0].details.attempts").value(1))
                .andExpect(jsonPath("$.hasNext").value(true));
        mockMvc.perform(get("/api/account/activity").param("limit", "1").param("page", "2")
                        .header(HttpHeaders.AUTHORIZATION, bearer(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].action").value("AUTH_LOGIN"))
                .andExpect(jsonPath("$.hasNext").value(false));
        mockMvc.perform(get("/api/account/activity")
                        .header(HttpHeaders.AUTHORIZATION, bearer(other)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].action").value("AUTH_LOGIN"));
    }

    @Autowired
    private ActivityLogService activityLog;

    @Test
    void shouldSignInRightAfterSignUpWithoutEmailAndRateLimitGenericFailures() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String email = "login-" + suffix + "@example.test";
        String password = "Bl0ck!Lab-2026";
        String wrongPassword = "Not!MyPass-2026";
        String address = "192.0.2.21";
        clearInvocations(mailSender);
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("fullName", "Login Test", "nickname", "login_" + suffix,
                                "email", email, "password", password, "language", "en"))))
                .andExpect(status().isAccepted());
        verify(mailSender, after(500).never()).send(any(SimpleMailMessage.class));

        String incorrect = passwordLogin(email, wrongPassword, address, Locale.ENGLISH)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Incorrect nickname or password"))
                .andReturn().getResponse().getContentAsString();
        passwordLogin("unknown-" + email, wrongPassword, address, Locale.ENGLISH)
                .andExpect(status().isUnauthorized()).andExpect(content().json(incorrect));
        String legacyAddress = "legacy-" + suffix + "@example.test";
        insertPasswordlessAccount(legacyAddress);
        passwordLogin(legacyAddress, password, address, Locale.ENGLISH)
                .andExpect(status().isUnauthorized()).andExpect(content().json(incorrect));
        String confirmResponse = passwordLogin(email, password, address, Locale.ENGLISH)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        AuthResponse confirmed = json.readValue(confirmResponse, AuthResponse.class);
        OffsetDateTime confirmationTime = jdbc.queryForObject("select last_login_at from app_users where id = ?",
                OffsetDateTime.class, confirmed.user().id());

        for (int attempt = 0; attempt < 5; attempt++) {
            passwordLogin(email.toUpperCase(Locale.ROOT), wrongPassword, address, Locale.forLanguageTag("pt-BR"))
                    .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.message").value("Apelido ou senha incorretos"));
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
        assertThat(signedIn.token().split("\\.")).hasSize(3);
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

        clearInvocations(mailSender);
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

        verify(mailSender, after(500).never()).send(any(SimpleMailMessage.class));
        assertThat(countRows("app_users", "email_lower", email)).isEqualTo(1);
        assertThat(countRows("app_users", "email_lower", "other-" + email)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from learner_sessions", Long.class))
                .isEqualTo(initialSessionCount + 1);
        assertThat(jdbc.queryForObject("select full_name from app_users where email_lower = ?", String.class, email))
                .isEqualTo("Conta Teste");
        assertThat(jdbc.queryForObject("select email_verified_at from app_users where email_lower = ?", OffsetDateTime.class, email))
                .isNotNull();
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
    void shouldAllowGuestLabsAndProtectAccountRoutesWithEmailSignIn() throws Exception {
        // Os simuladores do Laboratório são públicos desde o Goal 19 (ACC-03).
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
        AuthResponse byEmail = registerAndConfirm("CAIO@blocklab.test");
        assertThat(byEmail.user().email()).isEqualTo("caio@blocklab.test");
        assertThat(byEmail.token().split("\\.")).hasSize(3);

        // Acesso autenticado libera rotas protegidas (200) e bloqueia sessão alheia (403)
        mockMvc.perform(get("/api/rea/block/default")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + byEmail.token()))
                .andExpect(status().isOk());

        completeFirstDiagnostic(byEmail.user().learnerSessionId());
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

    // Covers: ACC-03, ACC-09 (Goal 19: progress and the simulators no longer wait for the diagnostic)
    @Test
    void shouldSaveProgressButLockClassAndAssessmentApisUntilTheFirstDiagnosticIsCompleted() throws Exception {
        AuthResponse learner = registerAndConfirm("diagnostic-gate-" + UUID.randomUUID() + "@example.test");
        String auth = bearer(learner);
        UUID session = learner.user().learnerSessionId();

        mockMvc.perform(get("/api/progress").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/progress/merge").header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/rea/block/default").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/lab-classes/completed").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIRST_DIAGNOSTIC_REQUIRED"));
        mockMvc.perform(put("/api/lab-classes/hash/completion").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIRST_DIAGNOSTIC_REQUIRED"));
        mockMvc.perform(get("/api/assessments/sessions/" + session + "/dashboard")
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIRST_DIAGNOSTIC_REQUIRED"));
        mockMvc.perform(post("/api/assessments/sessions/" + session + "/start")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"assessmentType\":\"LEVEL_PROGRESSION\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIRST_DIAGNOSTIC_REQUIRED"));
        mockMvc.perform(get("/api/class-tests").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIRST_DIAGNOSTIC_REQUIRED"));
        mockMvc.perform(post("/api/class-tests/hash").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIRST_DIAGNOSTIC_REQUIRED"));

        completeFirstDiagnostic(session);
        mockMvc.perform(get("/api/progress").header(HttpHeaders.AUTHORIZATION, auth)).andExpect(status().isOk());
        mockMvc.perform(get("/api/lab-classes/completed").header(HttpHeaders.AUTHORIZATION, auth)).andExpect(status().isOk());
        mockMvc.perform(put("/api/lab-classes/hash/completion").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/assessments/sessions/" + session + "/dashboard")
                        .header(HttpHeaders.AUTHORIZATION, auth)).andExpect(status().isOk());
        mockMvc.perform(post("/api/assessments/sessions/" + session + "/start")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"assessmentType\":\"LEVEL_PROGRESSION\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/class-tests").header(HttpHeaders.AUTHORIZATION, auth)).andExpect(status().isOk());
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
    @Transactional
    void shouldAggregateRecalibrateAndPreserveAnonymousStatistics() {
        UUID session = UUID.randomUUID();
        installCalibrationSession(session);
        seedCalibrationItem(session, "cal-good", 40, i -> i < 20 ? i < 5 : i < 38, i -> i % 3 + 1);
        seedCalibrationItem(session, "cal-weak", 40, i -> i % 2 == 0, i -> i % 3 + 1);
        seedCalibrationItem(session, "cal-dominant", 40, i -> i >= 28, i -> i < 19 ? 1 : 2 + i % 2);
        seedCalibrationItem(session, "cal-unused", 100, i -> i >= 50, i -> i % 2 + 1);
        seedCalibrationItem(session, "cal-small", 29, i -> i >= 20, i -> 1);

        itemRecalibration.recalibrate();
        assertThat(jdbc.queryForObject("select responses from item_statistics where question_id = 'cal-good'", Long.class))
                .isEqualTo(40);
        assertThat(jdbc.queryForObject("select percent_correct from item_statistics_rates where question_id = 'cal-good'",
                Double.class)).isEqualTo(57.5);
        assertThat(jdbc.queryForObject("select pick_0_rate from item_statistics_rates where question_id = 'cal-good'",
                Double.class)).isEqualTo(0.575);
        assertThat(jdbc.queryForObject("select avg_response_ms from item_statistics where question_id = 'cal-good'",
                Double.class)).isEqualTo(5019.5);
        assertThat(jdbc.queryForObject("select point_biserial from item_statistics where question_id = 'cal-good'",
                Double.class)).isGreaterThan(0.15);
        assertThat(jdbc.queryForObject("select discrimination_a from adaptive_questions where id = 'cal-good'", Double.class))
                .isBetween(0.3, 2.5).isNotEqualTo(1.0);
        assertThat(jdbc.queryForObject("select difficulty_b from adaptive_questions where id = 'cal-good'", Double.class))
                .isBetween(-3.0, 3.0).isNotEqualTo(0.0);
        assertThat(jdbc.queryForObject("select calibrated_at from adaptive_questions where id = 'cal-good'", OffsetDateTime.class))
                .isNotNull();
        assertThat(jdbc.queryForList("select id from adaptive_questions where status = 'FLAGGED' and id like 'cal-%'", String.class))
                .containsExactlyInAnyOrder("cal-weak", "cal-dominant", "cal-unused");
        assertThat(jdbc.queryForObject("select calibrated_at from adaptive_questions where id = 'cal-small'", OffsetDateTime.class))
                .isNull();

        itemRecalibration.recalibrate();
        assertThat(jdbc.queryForObject("select responses from item_statistics where question_id = 'cal-good'", Long.class))
                .isEqualTo(40);
        jdbc.update("delete from learner_sessions where id = ?", session);
        assertThat(countRows("assessment_item_telemetry", "session_id", session)).isZero();
        itemRecalibration.recalibrate();
        assertThat(jdbc.queryForObject("select responses from item_statistics where question_id = 'cal-good'", Long.class))
                .isEqualTo(40);
        UUID laterSession = UUID.randomUUID();
        installCalibrationSession(laterSession);
        insertCalibrationAnswers(laterSession, "cal-good", 2, i -> i == 1, i -> 1);
        itemRecalibration.recalibrate();
        assertThat(jdbc.queryForObject("select responses from item_statistics where question_id = 'cal-good'", Long.class))
                .isEqualTo(42);
    }

    private void installCalibrationSession(UUID session) {
        jdbc.update("insert into learner_sessions (id, created_at, updated_at) values (?, current_timestamp, current_timestamp)",
                session);
    }

    private void seedCalibrationItem(UUID session, String item, int count,
                                     java.util.function.IntPredicate correctAnswer, java.util.function.IntUnaryOperator wrongOption) {
        insertSyntheticBankItem(item);
        insertCalibrationAnswers(session, item, count, correctAnswer, wrongOption);
    }

    private void insertSyntheticBankItem(String item) {
        jdbc.update("""
                insert into adaptive_questions (id, concept_id, difficulty_level, discrimination_a, difficulty_b, is_diagnostic,
                    prompt, option_0, option_1, option_2, option_3, correct_index, explanation, remediation_tip)
                values (?, 'hash', 3, 1.0, 0.0, false, ?, 'A', 'B', 'C', 'D', 0, 'Synthetic explanation', 'Synthetic tip')
                """, item, item);
    }

    private void insertCalibrationAnswers(UUID session, String item, int count,
                                          java.util.function.IntPredicate correctAnswer, java.util.function.IntUnaryOperator wrongOption) {
        List<Object[]> runs = new ArrayList<>();
        List<Object[]> answers = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            UUID run = UUID.randomUUID();
            boolean correct = correctAnswer.test(i);
            double theta = i < count / 2 ? -1.8 : 1.25;
            runs.add(new Object[] {run, session});
            answers.add(new Object[] {run, session, item, correct ? 0 : wrongOption.applyAsInt(i), correct, 5_000 + i, theta});
        }
        jdbc.batchUpdate("""
                insert into assessment_runs (id, session_id, assessment_type, target_level, status, questions_json,
                    total_questions, answered_count, correct_count, score_percent, level_before, level_after, created_at)
                values (?, ?, 'DIAGNOSTIC', 3, 'COMPLETED', '[]', 1, 1, 0, 0, 1, 1, current_timestamp)
                """, runs);
        jdbc.batchUpdate("""
                insert into assessment_item_telemetry (run_id, session_id, question_id, concept_id, difficulty_level,
                    selected_option, correct_index, is_correct, response_time_ms, confidence_level, behavior_flag,
                    theta_before, theta_after, mastery_after)
                values (?, ?, ?, 'hash', 3, ?, 0, ?, ?, 'MEDIUM', 'EM_DIAGNOSTICO', ?, 0.0, 0.25)
                """, answers);
    }

    @Test
    void asm07RunStartedBeforeGoal23KeepsFortyQuestionsAndAnotherAccountSeesNoReview() throws Exception {
        String base = "/api/assessments/first-diagnostic";
        AuthResponse owner = registerAndConfirm("legacy-diagnostic-" + UUID.randomUUID() + "@example.test");
        DiagnosticState state = diagnosticState(mockMvc.perform(post(base).locale(Locale.ENGLISH)
                .header(HttpHeaders.AUTHORIZATION, bearer(owner))));
        // Turn the new run into one started before Goal 23: 40 questions and no stored pool.
        jdbc.update("update assessment_runs set total_questions = 40, candidate_pool_json = null where id = ?", state.runId());
        state = diagnosticState(mockMvc.perform(get(base + "/current").locale(Locale.ENGLISH)
                .header(HttpHeaders.AUTHORIZATION, bearer(owner))));
        var counts = new HashMap<String, Integer>();
        for (int index = 0; index < 14; index++) {
            assertThat(state.status()).isEqualTo("in_progress");
            assertThat(state.totalQuestions()).isEqualTo(40);
            counts.merge(state.question().conceptId(), 1, Integer::sum);
            int correct = jdbc.queryForObject("select correct_index from adaptive_questions where id = ?",
                    Integer.class, state.question().id());
            state = diagnosticState(mockMvc.perform(post(base + "/answer").locale(Locale.ENGLISH)
                    .header(HttpHeaders.AUTHORIZATION, bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(new Answer(state.question().id(), correct, 5000L, 0, null))))
                    .andExpect(jsonPath("$.review").doesNotExist()));
        }
        assertThat(state.answeredCount()).isEqualTo(14);
        assertThat(state.status()).isEqualTo("in_progress");
        assertThat(counts.values().stream().mapToInt(Integer::intValue).max().orElseThrow()).isGreaterThan(2);

        AuthResponse other = registerAndConfirm("other-diagnostic-" + UUID.randomUUID() + "@example.test");
        mockMvc.perform(get(base + "/current").header(HttpHeaders.AUTHORIZATION, bearer(other)))
                .andExpect(status().isNotFound());
        mockMvc.perform(get(base + "/current")).andExpect(status().isUnauthorized());
    }

    // Covers: ASM-07 (the nightly recalibration can flag items while a run is open)
    @Test
    void asm07RunStaysInItsPoolWhenItsItemsAreFlaggedMidRun() throws Exception {
        String base = "/api/assessments/first-diagnostic";
        AuthResponse owner = registerAndConfirm("flagged-pool-" + UUID.randomUUID() + "@example.test");
        DiagnosticState state = diagnosticState(mockMvc.perform(post(base).header(HttpHeaders.AUTHORIZATION, bearer(owner))));
        List<String> pool = json.readValue(jdbc.queryForObject(
                "select candidate_pool_json from assessment_runs where id = ?", String.class, state.runId()),
                new com.fasterxml.jackson.core.type.TypeReference<List<String>>() {});
        try {
            for (String id : pool) jdbc.update("update adaptive_questions set status = 'FLAGGED' where id = ?", id);
            var seen = new HashSet<String>();
            while (state.question() != null) {
                assertThat(pool).contains(state.question().id());
                assertThat(seen.add(state.question().id())).isTrue();
                state = diagnosticState(mockMvc.perform(post(base + "/answer").header(HttpHeaders.AUTHORIZATION, bearer(owner))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new Answer(state.question().id(), 0, 5000L, 0, null)))));
            }
            assertThat(seen).hasSize(12);
            assertThat(state.status()).isEqualTo("completed");
        } finally {
            for (String id : pool) jdbc.update("update adaptive_questions set status = 'ACTIVE' where id = ?", id);
        }
    }

    // Covers: ASM-07, ASM-08 (12 questions from a stored 40-item pool; answer key only once completed)
    @Test
    void shouldResumeAndCompleteTheFirstDiagnosticThroughAuthenticatedApi() throws Exception {
        String base = "/api/assessments/first-diagnostic";
        String email = "first-diagnostic-" + UUID.randomUUID() + "@example.test";
        AuthResponse owner = registerAndConfirm(email);
        UUID session = owner.user().learnerSessionId();
        mockMvc.perform(post(base)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(base + "/current").header(HttpHeaders.AUTHORIZATION, bearer(owner)))
                .andExpect(status().isNotFound());

        DiagnosticState state = diagnosticState(mockMvc.perform(post(base).locale(Locale.ENGLISH)
                        .header(HttpHeaders.AUTHORIZATION, bearer(owner)))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store")));
        UUID runId = state.runId();
        assertThat(state.question().difficultyLevel()).isBetween(2, 3);
        String englishPrompt = jdbc.queryForObject("select prompt_en from adaptive_questions where id = ?",
                String.class, state.question().id());
        assertThat(state.question().prompt()).isEqualTo(englishPrompt);
        assertThat(diagnosticState(mockMvc.perform(post(base).locale(Locale.ENGLISH)
                .header(HttpHeaders.AUTHORIZATION, bearer(owner))))).isEqualTo(state);
        assertThat(countRows("assessment_runs", "session_id", session)).isEqualTo(1);
        List<String> pool = json.readValue(jdbc.queryForObject(
                "select candidate_pool_json from assessment_runs where id = ?", String.class, runId),
                new com.fasterxml.jackson.core.type.TypeReference<List<String>>() {});
        assertThat(pool).hasSize(40).doesNotHaveDuplicates().contains(state.question().id());

        var seen = new HashSet<String>();
        var counts = new HashMap<String, Integer>();
        String lastRequest = null;
        AuthResponse login = owner;
        for (int index = 0; index < 12; index++) {
            var item = state.question();
            assertThat(state.status()).isEqualTo("in_progress");
            assertThat(state.answeredCount()).isEqualTo(index);
            assertThat(state.totalQuestions()).isEqualTo(12);
            assertThat(seen.add(item.id())).isTrue();
            assertThat(pool).contains(item.id());
            counts.merge(item.conceptId(), 1, Integer::sum);
            int correct = jdbc.queryForObject("select correct_index from adaptive_questions where id = ?",
                    Integer.class, item.id());
            int selected = index % 2 == 0 ? correct : (correct + 1) % 4;
            lastRequest = json.writeValueAsString(new Answer(item.id(), selected, 7500L, 1, "HIGH"));
            var response = mockMvc.perform(post(base + "/answer").locale(Locale.ENGLISH)
                    .header(HttpHeaders.AUTHORIZATION, bearer(login)).contentType(MediaType.APPLICATION_JSON)
                    .content(lastRequest));
            // No answer, the last one included, brings the answer key.
            response.andExpect(content().string(not(containsString("correctIndex"))))
                    .andExpect(content().string(not(containsString("explanation"))))
                    .andExpect(jsonPath("$.review").doesNotExist());
            if (index < 11) {
                mockMvc.perform(get(base + "/review").header(HttpHeaders.AUTHORIZATION, bearer(login)))
                        .andExpect(status().isNotFound());
                response
                        .andExpect(jsonPath("$.report").doesNotExist());
            }
            state = diagnosticState(response);

            if (index == 8) {
                String originalAuth = bearer(login);
                mockMvc.perform(post(base + "/answer").header(HttpHeaders.AUTHORIZATION, originalAuth)
                                .contentType(MediaType.APPLICATION_JSON).content(lastRequest))
                        .andExpect(status().isConflict());
                mockMvc.perform(post("/api/assessments/sessions/" + session + "/runs/" + runId + "/answer")
                                .header(HttpHeaders.AUTHORIZATION, originalAuth)
                                .contentType(MediaType.APPLICATION_JSON).content(lastRequest))
                        .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FIRST_DIAGNOSTIC_REQUIRED"));
                mockMvc.perform(get("/api/assessments/sessions/" + session + "/dashboard")
                                .header(HttpHeaders.AUTHORIZATION, originalAuth))
                        .andExpect(status().isForbidden())
                        .andExpect(jsonPath("$.code").value("FIRST_DIAGNOSTIC_REQUIRED"));
                mockMvc.perform(post("/api/assessments/sessions/" + session + "/start")
                                .header(HttpHeaders.AUTHORIZATION, originalAuth)
                                .contentType(MediaType.APPLICATION_JSON).content("{\"assessmentType\":\"DIAGNOSTIC\"}"))
                        .andExpect(status().isForbidden())
                        .andExpect(jsonPath("$.code").value("FIRST_DIAGNOSTIC_REQUIRED"));
                mockMvc.perform(post("/api/auth/logout").header(HttpHeaders.AUTHORIZATION, originalAuth))
                        .andExpect(status().isNoContent());
                mockMvc.perform(get(base + "/current").header(HttpHeaders.AUTHORIZATION, originalAuth))
                        .andExpect(status().isUnauthorized());
                login = loginTestAccount(email);
                var resumed = diagnosticState(mockMvc.perform(get(base + "/current").locale(Locale.ENGLISH)
                        .header(HttpHeaders.AUTHORIZATION, bearer(login))));
                assertThat(resumed).isEqualTo(state);
                var translated = diagnosticState(mockMvc.perform(get(base + "/current").locale(Locale.forLanguageTag("pt-BR"))
                        .header(HttpHeaders.AUTHORIZATION, bearer(login))));
                assertThat(translated.question().id()).isEqualTo(state.question().id());
                assertThat(translated.question().prompt()).isNotEqualTo(state.question().prompt());
            }
        }
        assertThat(state.runId()).isEqualTo(runId);
        assertThat(state.status()).isEqualTo("completed");
        assertThat(state.answeredCount()).isEqualTo(12);
        assertThat(state.question()).isNull();
        assertThat(state.report().topics()).hasSize(6).allSatisfy(topic -> {
            assertThat(topic.level()).isBetween(1, 5);
            assertThat(topic.standardError()).isPositive();
        });
        assertThat(state.report().strengths()).hasSize(2).doesNotContainAnyElementsOf(state.report().gaps());
        assertThat(state.report().gaps()).hasSize(2).startsWith(state.report().recommendedConceptId());
        assertThat(state.report().misconceptions()).hasSizeBetween(1, 3);
        assertThat(state.report().narrative().en()).contains("6 of 12");
        assertThat(state.report().narrative().ptBr()).contains("6 de 12");
        var storedReport = jdbc.queryForObject("select per_topic_results_json from assessment_runs where id = ?",
                String.class, runId);
        assertThat(json.readValue(storedReport, FirstDiagnosticReport.class)).isEqualTo(state.report());
        for (var summary : List.of(get(base + "/current"), post(base))) {
            mockMvc.perform(summary.header(HttpHeaders.AUTHORIZATION, bearer(login))).andExpect(status().isOk())
                    .andExpect(content().string(not(containsString("correctIndex"))))
                    .andExpect(jsonPath("$.review").doesNotExist());
        }
        mockMvc.perform(get(base + "/review")).andExpect(status().isUnauthorized());
        AuthResponse stranger = registerAndConfirm("review-stranger-" + UUID.randomUUID() + "@example.test");
        mockMvc.perform(get(base + "/review").header(HttpHeaders.AUTHORIZATION, bearer(stranger)))
                .andExpect(status().isNotFound());
        DiagnosticReview review = json.readValue(mockMvc.perform(get(base + "/review").locale(Locale.ENGLISH)
                        .header(HttpHeaders.AUTHORIZATION, bearer(login)))
                .andExpect(status().isOk()).andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8), DiagnosticReview.class);
        assertThat(review.runId()).isEqualTo(runId);
        assertThat(review.totalQuestions()).isEqualTo(12);
        assertThat(review.review()).hasSize(12).allSatisfy(item -> {
            assertThat(item.correctIndex()).isBetween(0, 3);
            assertThat(item.explanation()).isNotBlank();
        });
        assertThat(counts).hasSize(6).allSatisfy((topic, count) -> assertThat(count).isEqualTo(2));
        assertThat(diagnosticState(mockMvc.perform(post(base).locale(Locale.ENGLISH)
                .header(HttpHeaders.AUTHORIZATION, bearer(login))))).isEqualTo(state);
        mockMvc.perform(post(base + "/answer").header(HttpHeaders.AUTHORIZATION, bearer(login))
                        .contentType(MediaType.APPLICATION_JSON).content(lastRequest))
                .andExpect(status().isConflict());
        assertThat(countRows("assessment_item_telemetry", "run_id", runId)).isEqualTo(12);
        assertThat(jdbc.queryForObject("select count(*) from ai_item_decisions where run_id = ? and chosen_by = 'STATS'",
                Integer.class, runId)).isEqualTo(12);
        assertThat(jdbc.queryForList("select chosen_id from ai_item_decisions where run_id = ? order by position",
                String.class, runId)).containsExactlyElementsOf(
                        review.review().stream().map(item -> item.question().id()).toList());
        assertThat(jdbc.queryForObject("select sum(correct_count) from learner_concept_mastery where session_id = ?",
                Integer.class, session)).isEqualTo(6);

        itemRecalibration.recalibrate();
        String firstItem = review.review().getFirst().question().id();
        long retained = jdbc.queryForObject("select responses from item_statistics where question_id = ?", Long.class, firstItem);
        assertThat(retained).isPositive();
        mockMvc.perform(delete("/api/account").header(HttpHeaders.AUTHORIZATION, bearer(login)))
                .andExpect(status().isNoContent());
        assertThat(countRows("assessment_runs", "session_id", session)).isZero();
        assertThat(countRows("assessment_item_telemetry", "session_id", session)).isZero();
        assertThat(countRows("ai_item_decisions", "run_id", runId)).isZero();
        assertThat(jdbc.queryForObject("select responses from item_statistics where question_id = ?", Long.class, firstItem))
                .isEqualTo(retained);
    }

    private DiagnosticState diagnosticState(ResultActions response) throws Exception {
        return json.readValue(response.andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8), DiagnosticState.class);
    }

    @Test
    void shouldSeedBilingualQuestionsAtEveryDifficulty() throws Exception {
        var catalogue = Pattern.compile("(?m)^\\| `([A-Z0-9_]+)` \\|")
                .matcher(Files.readString(Path.of("docs/misconceptions.md")))
                .results().map(match -> match.group(1)).collect(Collectors.toSet());
        var labs = Map.of("hash", List.of("Hash SHA-256", "SHA-256 Hash"),
                "block", List.of("Bloco e mineração", "Block and Mining"),
                "chain", List.of("Blockchain", "Blockchain"),
                "distributed", List.of("Rede distribuída", "Distributed Network"),
                "tokens", List.of("Tokens", "Tokens"),
                "coinbase", List.of("Coinbase e saldos", "Coinbase and Balances"));
        var prompts = new HashSet<String>();
        var translations = new HashSet<String>();
        Map<String, Map<Integer, Integer>> counts = new HashMap<>();

        jdbc.query("select * from adaptive_questions where status = 'ACTIVE' and class_test = false", row -> {
            String id = row.getString("id");
            String topic = row.getString("concept_id");
            int level = row.getInt("difficulty_level");
            assertThat(level).as(id).isBetween(1, 5);
            counts.computeIfAbsent(topic, key -> new HashMap<>()).merge(level, 1, Integer::sum);
            String prompt = row.getString("prompt");
            String translated = row.getString("prompt_en");
            assertThat(prompt).as(id).isNotBlank();
            assertThat(translated).as(id).isNotBlank();
            assertThat(prompts.add(prompt.strip().toLowerCase(Locale.ROOT))).as(id).isTrue();
            assertThat(translations.add(translated.strip().toLowerCase(Locale.ROOT))).as(id).isTrue();
            assertThat(row.getDouble("discrimination_a")).as(id).isEqualTo(1.0);
            assertThat(row.getDouble("difficulty_b")).as(id).isEqualTo(level - 3.0);
            assertThat(row.getDouble("guessing_c")).as(id).isEqualTo(0.25);
            var options = new HashSet<String>();
            var optionsEn = new HashSet<String>();
            for (int i = 0; i < 4; i++) {
                String option = row.getString("option_" + i);
                String optionEn = row.getString("option_" + i + "_en");
                assertThat(option).as(id).isNotBlank();
                assertThat(optionEn).as(id).isNotBlank();
                assertThat(options.add(option)).as(id).isTrue();
                assertThat(optionsEn.add(optionEn)).as(id).isTrue();
                String tag = row.getString("error_tag_" + i);
                if (i == row.getInt("correct_index")) {
                    assertThat(tag).as(id).isNull();
                } else {
                    assertThat(tag).as(id).isIn(catalogue);
                }
            }
            assertThat(row.getString("explanation")).as(id).isNotBlank();
            assertThat(row.getString("explanation_en")).as(id).isNotBlank();
            assertThat(row.getString("remediation_tip")).as(id).contains(labs.get(topic).getFirst());
            assertThat(row.getString("remediation_tip_en")).as(id).contains(labs.get(topic).getLast());
        });

        assertThat(counts).containsOnlyKeys(labs.keySet());
        for (var levels : counts.values()) {
            assertThat(levels).containsOnlyKeys(1, 2, 3, 4, 5);
            assertThat(levels.values()).allSatisfy(count -> assertThat(count).isGreaterThanOrEqualTo(4));
        }
    }

    @Test
    void shouldMigrateQuestionBankSchemaForTheFirstDiagnostic() throws Exception {
        UUID sessionId = registerAndConfirm("schema-" + UUID.randomUUID() + "@example.test").user().learnerSessionId();
        AssessmentRunDto run = adaptiveService.startOrResumeAssessment(sessionId, new StartAssessmentRequest("DIAGNOSTIC", null, null));
        String questionId = run.questions().getFirst().id();

        assertThat(jdbc.queryForObject("select guessing_c from adaptive_questions where id = ?", Double.class, questionId)).isEqualTo(0.25);
        assertThat(jdbc.queryForObject("select status from adaptive_questions where id = ?", String.class, questionId)).isEqualTo("ACTIVE");
        assertThatThrownBy(() -> jdbc.update("update adaptive_questions set status = 'DRAFT' where id = ?", questionId))
                .isInstanceOf(DataIntegrityViolationException.class);

        jdbc.update("update assessment_runs set assessment_type = 'FIRST_DIAGNOSTIC', per_topic_results_json = '{\"hash\":0.5}' where id = ?", run.runId());
        assertThatThrownBy(() -> jdbc.update("update assessment_runs set assessment_type = 'OTHER' where id = ?", run.runId()))
                .isInstanceOf(DataIntegrityViolationException.class);

        String statsFixture = "fixture-item-stat-default";
        insertSyntheticBankItem(statsFixture);
        jdbc.update("insert into item_statistics (question_id, responses, correct, pick_0) values (?, 1, 1, 1)", statsFixture);
        assertThat(jdbc.queryForObject("select avg_response_ms from item_statistics where question_id = ?", Double.class, statsFixture)).isZero();
        jdbc.update("delete from adaptive_questions where id = ?", statsFixture);
        jdbc.update("""
                insert into ai_item_decisions (run_id, position, candidates, chosen_id, chosen_by, reason, latency_ms)
                values (?, 0, ?, ?, 'STATS', 'fallback', 12)
                """, run.runId(), "[\"" + questionId + "\"]", questionId);
        assertThatThrownBy(() -> jdbc.update("""
                insert into ai_item_decisions (run_id, position, candidates, chosen_id, chosen_by)
                values (?, 1, '[]', ?, 'HUMAN')
                """, run.runId(), questionId)).isInstanceOf(DataIntegrityViolationException.class);

        jdbc.update("delete from assessment_runs where id = ?", run.runId());
        assertThat(countRows("ai_item_decisions", "run_id", run.runId())).isZero();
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
        String testAddress = "192.0.2." + (1 + Math.floorMod(email.toLowerCase(Locale.ROOT).hashCode(), 254));
        String nickname = "test_" + UUID.randomUUID().toString().substring(0, 8);
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .with(request -> { request.setRemoteAddr(testAddress); return request; })
                        .content(json.writeValueAsString(Map.of("email", email, "language", "en",
                                "fullName", "Test Learner", "nickname", nickname, "password", TEST_PASSWORD))))
                .andExpect(status().isAccepted());
        return loginTestAccount(email);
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

    private AuthResponse loginTestAccount(String email) throws Exception {
        String response = passwordLogin(email, TEST_PASSWORD, "192.0.2.24", Locale.ENGLISH)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readValue(response, AuthResponse.class);
    }

    private Progress mergeProgress(AuthResponse login, Progress progress) throws Exception {
        completeFirstDiagnostic(login.user().learnerSessionId());
        String response = mockMvc.perform(post("/api/progress/merge").header(HttpHeaders.AUTHORIZATION, bearer(login))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(progress)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readValue(response, Progress.class);
    }

    private void completeFirstDiagnostic(UUID sessionId) {
        Integer completed = jdbc.queryForObject("""
                select count(*) from assessment_runs
                where session_id = ? and assessment_type = 'FIRST_DIAGNOSTIC' and status = 'COMPLETED'
                """, Integer.class, sessionId);
        if (completed != null && completed == 0) {
            jdbc.update("""
                    insert into assessment_runs (id, session_id, assessment_type, target_level, status, questions_json,
                        total_questions, answered_count, correct_count, score_percent, level_before, level_after)
                    values (?, ?, 'FIRST_DIAGNOSTIC', 1, 'COMPLETED', '[]', 40, 40, 30, 75, 1, 2)
                    """, UUID.randomUUID(), sessionId);
        }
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
    void shouldTrackBehavioralTelemetryAndProgressGraduallyAcrossLevels() throws Exception {
        CurriculumResponse curriculum = learningSessionService.getCurriculum();
        assertThat(curriculum.concepts()).hasSize(6);

        UUID sessionId = UUID.randomUUID();
        AdaptiveDashboardResponse initial = adaptiveService.getDashboard(sessionId);
        assertThat(initial.globalLevel()).isEqualTo(1);
        assertThat(initial.diagnosticCompleted()).isFalse();
        assertThat(initial.totalMissionsCount()).isEqualTo(18);
        assertThat(initial.overallTheta()).isZero();
        assertThat(initial.overallThetaStandardError()).isEqualTo(1.0);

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

        String storedQuestions = jdbc.queryForObject(
                "select questions_json from assessment_runs where id = ?", String.class, diagRun.runId());
        var legacyQuestions = json.readTree(storedQuestions);
        legacyQuestions.forEach(question -> ((ObjectNode) question).remove("guessingC"));
        jdbc.update("update assessment_runs set questions_json = ? where id = ?",
                json.writeValueAsString(legacyQuestions), diagRun.runId());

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

        AdaptiveDashboardResponse afterDiagnostic = adaptiveService.getDashboard(sessionId);
        assertThat(afterDiagnostic.overallThetaStandardError()).isLessThan(initial.overallThetaStandardError());
        assertThat(afterDiagnostic.conceptMastery()).filteredOn(topic -> topic.conceptId().equals("hash"))
                .singleElement().satisfies(topic -> {
                    assertThat(topic.theta()).isPositive();
                    assertThat(topic.thetaStandardError()).isBetween(0.0, 1.0);
                    assertThat(topic.unlockedLevel()).isBetween(1, 2);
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

        String levelQuestions = jdbc.queryForObject(
                "select questions_json from assessment_runs where id = ?", String.class, level2Run.runId());
        for (var question : json.readTree(levelQuestions)) {
            var request = new SubmitAssessmentItemRequest(question.get("id").asText(),
                    question.get("correctIndex").asInt(), 8500L, 0, "HIGH");
            lastResp = adaptiveService.submitAssessmentItem(sessionId, level2Run.runId(), request);
            assertThat(adaptiveService.submitAssessmentItem(sessionId, level2Run.runId(), request))
                    .isEqualTo(lastResp);
        }
        assertThat(lastResp.run().status()).isEqualTo("COMPLETED");
        assertThat(lastResp.run().levelAfter()).isEqualTo(3);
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
