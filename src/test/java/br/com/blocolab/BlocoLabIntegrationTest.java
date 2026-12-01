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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "GEMINI_API_KEY=")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BlocoLabIntegrationTest {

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
        mockMvc.perform(post("/api/auth/magic-link")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"invalid-email\"}"))
                .andExpect(status().isBadRequest());

        String magicToken = requestMagicToken("CAIO@blocklab.test");
        AuthResponse byEmail = verifyMagicToken(magicToken);
        assertThat(byEmail.user().email()).isEqualTo("caio@blocklab.test");
        assertThat(byEmail.token()).hasSize(64);
        mockMvc.perform(get("/api/auth/verify").header("X-Magic-Link-Token", magicToken))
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
    void shouldStoreHashedMagicLinksForFifteenMinutesAndRejectExpiredVerification() throws Exception {
        String email = "expiry@blocklab.test";
        Duration lifetime = Duration.ofMinutes(15);
        Instant before = Instant.now();
        String token = requestMagicToken(email);
        Instant after = Instant.now();
        String storedHash = jdbc.queryForObject("select token_hash from magic_link_tokens where email = ?", String.class, email);
        assertThat(storedHash).hasSize(64).isNotEqualTo(token);
        OffsetDateTime expires = jdbc.queryForObject("select expires_at from magic_link_tokens where email = ?", OffsetDateTime.class, email);
        assertThat(expires.toInstant()).isBetween(before.plus(lifetime).minusMillis(1), after.plus(lifetime).plusMillis(1));

        jdbc.update("update magic_link_tokens set expires_at = ? where email = ?",
                Timestamp.from(Instant.now().minusSeconds(1)), email);
        mockMvc.perform(get("/api/auth/verify").header("X-Magic-Link-Token", token))
                .andExpect(status().isUnauthorized());
        assertThat(countRows("app_users", "email_lower", email)).isZero();
    }

    @Test
    void shouldMergeFurthestLessonBestScoreAndLongestStreakThenLoadOnAnotherDevice() throws Exception {
        String email = "merge@blocklab.test";
        AuthResponse firstLogin = verifyMagicToken(requestMagicToken(email));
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

        AuthResponse secondLogin = verifyMagicToken(requestMagicToken(email));
        assertThat(secondLogin.token()).isNotEqualTo(firstLogin.token());
        assertThat(secondLogin.user().id()).isEqualTo(firstLogin.user().id());
        String persisted = mockMvc.perform(get("/api/progress").header(HttpHeaders.AUTHORIZATION, bearer(secondLogin)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(json.readValue(persisted, Progress.class)).isEqualTo(merged);
    }

    @Test
    void shouldMergeGuestDiagnosticAndLaboratoryProgressWithoutRegressions() throws Exception {
        String email = "diagnostic-and-labs@blocklab.test";
        AuthResponse first = verifyMagicToken(requestMagicToken(email));
        Onboarding preferences = new Onboarding("beginner", "curious", "5", null);
        Progress firstDevice = new Progress(preferences,
                Map.of("lesson-1", "complete", "lab-hash", "complete", "lab-tokens", "started"),
                Map.of("diagnostic-v1", new Score(6, 8)), null);
        mergeProgress(first, firstDevice);

        AuthResponse second = verifyMagicToken(requestMagicToken(email));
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
        AuthResponse login = verifyMagicToken(requestMagicToken("streak@blocklab.test"));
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
    void shouldPersistOptInAndCascadeAccountDeletionWithoutAffectingAnotherAccount() throws Exception {
        String email = "delete@blocklab.test";
        AuthResponse login = verifyMagicToken(requestMagicToken(email));
        AuthResponse other = verifyMagicToken(requestMagicToken("keep@blocklab.test"));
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
        String pendingLink = requestMagicToken(email);

        List<String> sessionTables = List.of("assessment_runs", "assessment_item_telemetry", "learner_concept_mastery",
                "session_lab_missions", "session_quiz_answers", "session_experiments", "session_challenge_attempts", "session_perceptions");
        assertThat(sessionTables).allSatisfy(table -> assertThat(countRows(table, "session_id", sessionId)).isPositive());
        assertThat(countRows("auth_tokens", "user_id", userId)).isPositive();
        assertThat(countRows("user_progress", "user_id", userId)).isOne();
        assertThat(countRows("magic_link_tokens", "email", email)).isOne();

        mockMvc.perform(delete("/api/account").header(HttpHeaders.AUTHORIZATION, bearer(login)))
                .andExpect(status().isNoContent());

        assertThat(sessionTables).allSatisfy(table -> assertThat(countRows(table, "session_id", sessionId)).isZero());
        assertThat(countRows("learner_sessions", "id", sessionId)).isZero();
        assertThat(countRows("app_users", "id", userId)).isZero();
        assertThat(countRows("auth_tokens", "user_id", userId)).isZero();
        assertThat(countRows("user_progress", "user_id", userId)).isZero();
        assertThat(countRows("magic_link_tokens", "email", email)).isZero();
        mockMvc.perform(get("/api/auth/verify").header("X-Magic-Link-Token", pendingLink))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(login)))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(other)))
                .andExpect(status().isOk());
    }

    private String requestMagicToken(String email) throws Exception {
        clearInvocations(mailSender);
        mockMvc.perform(post("/api/auth/magic-link").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", email, "language", "en"))))
                .andExpect(status().isAccepted());
        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(sent.capture());
        assertThat(sent.getValue().getSubject()).isEqualTo("Sign in to BlockLab");
        assertThat(sent.getValue().getFrom()).startsWith("BlockLab <");
        var token = Pattern.compile("#magic-link=([a-f0-9]{64})").matcher(sent.getValue().getText());
        assertThat(token.find()).isTrue();
        return token.group(1);
    }

    private AuthResponse verifyMagicToken(String token) throws Exception {
        String response = mockMvc.perform(get("/api/auth/verify").header("X-Magic-Link-Token", token))
                .andExpect(status().isOk()).andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn().getResponse().getContentAsString();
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
