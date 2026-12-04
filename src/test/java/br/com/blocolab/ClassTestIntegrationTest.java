package br.com.blocolab;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.ClassProgress;
import br.com.blocolab.service.ClassTestService;
import br.com.blocolab.service.JwtService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"GEMINI_API_KEY=", "blocolab.jwt.secret=" + JwtServiceTest.TEST_SECRET})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(ClassTestIntegrationTest.FinishedClasses.class)
class ClassTestIntegrationTest {
    private static final Set<String> FINISHED = ConcurrentHashMap.newKeySet();

    @TestConfiguration
    static class FinishedClasses {
        @Bean
        ClassProgress classProgress() {
            return new ClassProgress() {
                @Override
                public Map<String, Long> finishedLearnersByClass() {
                    return Map.of();
                }

                @Override
                public boolean isFinished(UUID userId, String labClass) {
                    return FINISHED.contains(userId + ":" + labClass);
                }
            };
        }
    }

    @Autowired private MockMvc mvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JwtService jwt;
    @Autowired private ObjectMapper json;
    @Autowired private ClassTestService service;

    @Test
    void shouldRefuseTheTestUntilTheClassIsFinishedAndRequireASession() throws Exception {
        Learner learner = learner();
        mvc.perform(post("/api/class-tests/hash")).andExpect(status().isUnauthorized());
        start(learner, "hash").andExpect(status().isForbidden());
        start(learner, "nope").andExpect(status().isNotFound());
        FINISHED.add(learner.id() + ":hash");
        start(learner, "hash").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("in_progress"))
                .andExpect(jsonPath("$.answeredCount").value(0))
                .andExpect(jsonPath("$.totalQuestions").value(15));
        start(learner, "block").andExpect(status().isForbidden());
    }

    @Test
    void shouldAskFifteenDistinctQuestionsFromTheClassAndShowWhichStepsWereMastered() throws Exception {
        Learner learner = finishedLearner("hash");
        JsonNode state = body(start(learner, "hash"));
        List<String> asked = new ArrayList<>();
        while ("in_progress".equals(state.path("status").asText())) {
            JsonNode question = state.path("question");
            asked.add(question.path("id").asText());
            assertThat(jdbc.queryForObject("select lab_class from adaptive_questions where id = ?", String.class,
                    question.path("id").asText())).isEqualTo("hash");
            state = body(answer(learner, "hash", question.path("id").asText(), pick(question, 3)));
        }
        assertThat(asked).hasSize(15).doesNotHaveDuplicates();
        assertThat(state.path("status").asText()).isEqualTo("completed");
        assertThat(state.path("review")).hasSize(15);
        JsonNode report = state.path("report");
        assertThat(report.path("totalQuestions").asInt()).isEqualTo(15);
        assertThat(report.path("steps")).hasSize(5);
        int answeredInSteps = 0;
        for (JsonNode step : report.path("steps")) {
            // Questions are spread over the steps; a step with only two items in the bank gets two.
            assertThat(step.path("answered").asInt()).isBetween(2, 4);
            answeredInSteps += step.path("answered").asInt();
        }
        assertThat(answeredInSteps).isEqualTo(15);
        assertThat(report.path("masteredSteps").size() + report.path("practiceSteps").size()).isEqualTo(5);
        // A finished test is shown again; a retake starts a new run.
        assertThat(body(start(learner, "hash")).path("status").asText()).isEqualTo("completed");
        assertThat(body(postAs(learner, "/api/class-tests/hash?retake=true")).path("status").asText()).isEqualTo("in_progress");
        mvc.perform(get("/api/class-tests").header(HttpHeaders.AUTHORIZATION, "Bearer " + learner.token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.labClass=='hash')].classFinished").value(true));
    }

    @Test
    void shouldPickHarderQuestionsEarlierForAStrongLearnerThanForAWeakOne() throws Exception {
        // The bank has barely more items than the test asks, so adaptivity shows in the order: a learner who keeps
        // answering correctly is moved to harder items first, one who keeps missing stays on easier ones.
        try {
            ReflectionTestUtils.invokeMethod(service, "useRandom", new Random(42));
            double strong = averageEarlyLevel(finishedLearner("tokens"), "tokens", true);
            ReflectionTestUtils.invokeMethod(service, "useRandom", new Random(42));
            double weak = averageEarlyLevel(finishedLearner("tokens"), "tokens", false);
            assertThat(strong).as("level of the first questions, strong vs weak learner").isGreaterThan(weak + 0.5);
        } finally {
            ReflectionTestUtils.invokeMethod(service, "useRandom", java.util.concurrent.ThreadLocalRandom.current());
        }
    }

    @Test
    void shouldPauseAndResumeAtTheSameQuestionAndRejectAStaleAnswer() throws Exception {
        Learner learner = finishedLearner("chain");
        JsonNode first = body(start(learner, "chain"));
        String firstId = first.path("question").path("id").asText();
        mvc.perform(post("/api/class-tests/chain/answer").header(HttpHeaders.AUTHORIZATION, "Bearer " + learner.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("questionId", "aq-class-chain-99", "selectedOption", 0,
                                "responseTimeMs", 4000, "optionSwitches", 0))))
                .andExpect(status().isConflict());
        JsonNode second = body(answer(learner, "chain", firstId, 0));
        JsonNode third = body(answer(learner, "chain", second.path("question").path("id").asText(), 1));
        // Leave and come back: both entry points show the same pending question and the same progress.
        JsonNode resumed = body(start(learner, "chain"));
        JsonNode current = body(getAs(learner, "/api/class-tests/chain/current"));
        for (JsonNode view : List.of(resumed, current)) {
            assertThat(view.path("answeredCount").asInt()).isEqualTo(2);
            assertThat(view.path("question").path("id").asText()).isEqualTo(third.path("question").path("id").asText());
        }
        // The answered question cannot be answered twice.
        mvc.perform(post("/api/class-tests/chain/answer").header(HttpHeaders.AUTHORIZATION, "Bearer " + learner.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("questionId", firstId, "selectedOption", 0,
                                "responseTimeMs", 4000, "optionSwitches", 0))))
                .andExpect(status().isConflict());
    }

    @Test
    void shouldProbeTheMisconceptionJustShown() throws Exception {
        Learner learner = finishedLearner("block");
        JsonNode state = body(start(learner, "block"));
        // Always pick the first wrong option and remember its tag.
        List<String> tagsSeen = new ArrayList<>();
        while ("in_progress".equals(state.path("status").asText())) {
            String id = state.path("question").path("id").asText();
            int wrong = firstWrongOption(id);
            String tag = jdbc.queryForObject("select error_tag_" + wrong + " from adaptive_questions where id = ?", String.class, id);
            tagsSeen.add(tag);
            state = body(answer(learner, "block", id, wrong));
        }
        assertThat(state.path("report").path("misconceptions")).isNotEmpty();
        assertThat(state.path("report").path("masteredSteps")).isEmpty();
        assertThat(state.path("report").path("scorePercent").asInt()).isZero();
    }

    private double averageEarlyLevel(Learner learner, String labClass, boolean strong) throws Exception {
        JsonNode state = body(start(learner, labClass));
        List<Integer> levels = new ArrayList<>();
        while ("in_progress".equals(state.path("status").asText())) {
            JsonNode question = state.path("question");
            levels.add(question.path("difficultyLevel").asInt());
            state = body(answer(learner, labClass, question.path("id").asText(),
                    strong ? correctOption(question.path("id").asText()) : firstWrongOption(question.path("id").asText())));
        }
        return levels.subList(0, 7).stream().mapToInt(Integer::intValue).average().orElseThrow();
    }

    private int pick(JsonNode question, int abilityLevel) {
        String id = question.path("id").asText();
        return question.path("difficultyLevel").asInt() <= abilityLevel ? correctOption(id) : firstWrongOption(id);
    }

    private int correctOption(String id) {
        return jdbc.queryForObject("select correct_index from adaptive_questions where id = ?", Integer.class, id);
    }

    private int firstWrongOption(String id) {
        return correctOption(id) == 0 ? 1 : 0;
    }

    private ResultActions start(Learner learner, String labClass) throws Exception {
        return postAs(learner, "/api/class-tests/" + labClass);
    }

    private ResultActions postAs(Learner learner, String url) throws Exception {
        return mvc.perform(post(url).header(HttpHeaders.AUTHORIZATION, "Bearer " + learner.token()));
    }

    private ResultActions getAs(Learner learner, String url) throws Exception {
        return mvc.perform(get(url).header(HttpHeaders.AUTHORIZATION, "Bearer " + learner.token()));
    }

    private ResultActions answer(Learner learner, String labClass, String questionId, int option) throws Exception {
        return mvc.perform(post("/api/class-tests/" + labClass + "/answer")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + learner.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("questionId", questionId, "selectedOption", option,
                        "responseTimeMs", 6000, "optionSwitches", 0))));
    }

    private JsonNode body(ResultActions actions) throws Exception {
        String content = actions.andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(content);
    }

    private Learner finishedLearner(String labClass) {
        Learner learner = learner();
        FINISHED.add(learner.id() + ":" + labClass);
        return learner;
    }

    private Learner learner() {
        UUID sessionId = UUID.randomUUID();
        UUID id = UUID.randomUUID();
        String nickname = "ct_" + id.toString().substring(0, 8);
        jdbc.update("insert into learner_sessions (id) values (?)", sessionId);
        jdbc.update("""
                insert into assessment_runs (id, session_id, assessment_type, target_level, status,
                    questions_json, total_questions, answered_count, correct_count, score_percent, level_before, level_after)
                values (?, ?, 'FIRST_DIAGNOSTIC', 1, 'COMPLETED', '[]', 40, 40, 30, 75, 1, 2)
                """, UUID.randomUUID(), sessionId);
        jdbc.update("""
                insert into app_users (id, learner_session_id, nickname, nickname_lower, created_at)
                values (?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, id, sessionId, nickname, nickname);
        jdbc.update("""
                insert into assessment_runs (id, session_id, assessment_type, target_level, status, questions_json,
                    total_questions, answered_count, correct_count, score_percent, level_before, level_after)
                values (?, ?, 'FIRST_DIAGNOSTIC', 1, 'COMPLETED', '[]', 40, 40, 30, 75, 1, 2)
                """, UUID.randomUUID(), sessionId);
        AppUserEntity user = new AppUserEntity();
        user.setId(id);
        user.setLearnerSessionId(sessionId);
        String token = jwt.issue(user);
        jdbc.update("insert into auth_tokens (token, user_id, created_at, expires_at) values (?, ?, ?, ?)",
                sha256(jwt.parse(token).getId()), id, Timestamp.from(Instant.now()),
                Timestamp.from(Instant.now().plusSeconds(3600)));
        return new Learner(id, sessionId, token);
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception failure) {
            throw new IllegalStateException(failure);
        }
    }

    private record Learner(UUID id, UUID sessionId, String token) {}
}
