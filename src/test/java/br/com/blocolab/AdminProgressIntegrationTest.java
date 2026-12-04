package br.com.blocolab;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.CleanSlateService;
import br.com.blocolab.service.ClassProgress;
import br.com.blocolab.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "GEMINI_API_KEY=",
        "blocolab.jwt.secret=" + JwtServiceTest.TEST_SECRET,
        "BLOCKLAB_ADMIN_NICKNAMES=Prof_Admin"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(AdminProgressIntegrationTest.FinishedClasses.class)
class AdminProgressIntegrationTest {

    @TestConfiguration
    static class FinishedClasses {
        @Bean
        ClassProgress classProgress() {
            return new ClassProgress() {
                @Override
                public Map<String, Long> finishedLearnersByClass() {
                    return Map.of("hash", 3L);
                }

                @Override
                public boolean isFinished(UUID userId, String labClass) {
                    return false;
                }
            };
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JwtService jwt;
    @Autowired private CleanSlateService cleanSlate;

    @Test
    void shouldShowClassProgressToAdminsOnlyWithNicknamesAndNoPersonalData() throws Exception {
        UserFixture admin = createUser("prof_admin");
        UserFixture student = createUser("aluno_" + UUID.randomUUID().toString().substring(0, 6));
        jdbc.update("""
                insert into assessment_runs (id, session_id, assessment_type, target_level, status, questions_json,
                    total_questions, answered_count, correct_count, score_percent, level_before, level_after)
                values (?, ?, 'FIRST_DIAGNOSTIC', 1, 'COMPLETED', '[]', 40, 40, 30, 75, 1, 2)
                """, UUID.randomUUID(), student.sessionId());

        mockMvc.perform(get("/api/admin/class-progress")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/admin/class-progress").header(HttpHeaders.AUTHORIZATION, "Bearer " + student.token()))
                .andExpect(status().isForbidden());
        String body = mockMvc.perform(get("/api/admin/class-progress").header(HttpHeaders.AUTHORIZATION, "Bearer " + admin.token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.signUps").isNumber())
                .andExpect(jsonPath("$.finishedDiagnostics").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.finishedClasses.hash").value(3))
                .andExpect(jsonPath("$.finishedClasses.coinbase").value(0))
                .andExpect(jsonPath("$.classTests.hash.finished").value(0))
                .andExpect(jsonPath("$.questionStats.hash").isArray())
                .andExpect(jsonPath("$.learners[*].nickname").value(hasItem(student.nickname())))
                .andExpect(jsonPath("$.learners[*].nickname").value(not(hasItem("prof_admin"))))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("@example.test").doesNotContain("email");
    }

    @Test
    void shouldWipeNonAdminDataKeepAdminsAndTheQuestionBank() {
        UserFixture admin = createUser("prof_admin");
        UserFixture student = createUser("limpar_" + UUID.randomUUID().toString().substring(0, 6));
        jdbc.update("insert into activity_log (user_id, action) values (?, 'AUTH_LOGIN')", student.id());
        jdbc.update("insert into activity_log (user_id, action) values (?, 'AUTH_LOGIN')", admin.id());
        jdbc.update("insert into activity_log (user_id, action) values (null, 'AUTH_LOGIN_FAILED')");
        int questions = jdbc.queryForObject("select count(*) from adaptive_questions", Integer.class);

        var result = cleanSlate.run();

        assertThat(result.accountsRemoved()).isGreaterThanOrEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from app_users where id = ?", Integer.class, student.id())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from learner_sessions where id = ?", Integer.class, student.sessionId())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from auth_tokens where user_id = ?", Integer.class, student.id())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from app_users where id = ?", Integer.class, admin.id())).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from activity_log where user_id = ?", Integer.class, admin.id())).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from activity_log where user_id is null", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from adaptive_questions", Integer.class)).isEqualTo(questions);
    }

    private UserFixture createUser(String nickname) {
        UUID sessionId = UUID.randomUUID();
        UUID id = UUID.randomUUID();
        if (jdbc.queryForObject("select count(*) from app_users where nickname_lower = ?", Integer.class, nickname) > 0) {
            id = jdbc.queryForObject("select id from app_users where nickname_lower = ?", UUID.class, nickname);
            sessionId = jdbc.queryForObject("select learner_session_id from app_users where nickname_lower = ?", UUID.class, nickname);
        } else {
            jdbc.update("insert into learner_sessions (id) values (?)", sessionId);
            jdbc.update("""
                    insert into app_users (id, learner_session_id, email, email_lower, nickname, nickname_lower)
                    values (?, ?, ?, ?, ?, ?)
                    """, id, sessionId, nickname + "@example.test", nickname + "@example.test", nickname, nickname);
        }
        AppUserEntity user = new AppUserEntity();
        user.setId(id);
        user.setLearnerSessionId(sessionId);
        String token = jwt.issue(user);
        jdbc.update("insert into auth_tokens (token, user_id, created_at, expires_at) values (?, ?, ?, ?)",
                sha256(jwt.parse(token).getId()), id, Timestamp.from(Instant.now()),
                Timestamp.from(Instant.now().plusSeconds(3600)));
        return new UserFixture(id, sessionId, nickname, token);
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception failure) {
            throw new IllegalStateException(failure);
        }
    }

    private record UserFixture(UUID id, UUID sessionId, String nickname, String token) {}
}
