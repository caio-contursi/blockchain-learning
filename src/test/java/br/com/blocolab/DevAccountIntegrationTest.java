package br.com.blocolab;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.ClassCompletionService;
import br.com.blocolab.service.CleanSlateService;
import br.com.blocolab.service.JwtService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Goal 20: the stored DEV role and the Admin-only endpoint that creates Dev accounts. */
@SpringBootTest(properties = {
        "GEMINI_API_KEY=",
        "blocolab.jwt.secret=" + JwtServiceTest.TEST_SECRET,
        "BLOCKLAB_ADMIN_NICKNAMES=Chefe_G20"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DevAccountIntegrationTest {
    private static final String PASSWORD = "Dev#Senha-Forte9";

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private JwtService jwt;
    @Autowired private ObjectMapper json;
    @Autowired private ClassCompletionService completions;
    @Autowired private CleanSlateService cleanSlate;

    // Covers: ACC-12
    @Test
    void onlyAnAdminTokenCreatesADevAccountThatCanSignInRightAway() throws Exception {
        UserFixture admin = fixture("chefe_g20", "USER");
        UserFixture learner = fixture(unique("aluno"), "USER");
        UserFixture dev = fixture(unique("dev"), "DEV");
        String nickname = unique("novo");
        String body = json.writeValueAsString(Map.of("nickname", nickname, "password", PASSWORD));

        mockMvc.perform(post("/api/admin/devs").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/admin/devs").header(HttpHeaders.AUTHORIZATION, bearer(learner))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/admin/devs").header(HttpHeaders.AUTHORIZATION, bearer(dev))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/admin/devs").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.nickname").value(nickname))
                .andExpect(jsonPath("$.role").value("DEV"))
                .andExpect(jsonPath("$.id").isString());

        assertThat(jdbc.queryForObject("select role from app_users where nickname_lower = ?", String.class,
                nickname.toLowerCase())).isEqualTo("DEV");
        assertThat(jdbc.queryForObject("select count(*) from activity_log where action = 'ADMIN_DEV_CREATED' and user_id = ?",
                Integer.class, admin.id())).isEqualTo(1);

        String login = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.role").value("DEV"))
                .andReturn().getResponse().getContentAsString();
        String devToken = json.readTree(login).get("token").asText();
        mockMvc.perform(get("/api/admin/class-progress").header(HttpHeaders.AUTHORIZATION, "Bearer " + devToken))
                .andExpect(status().isOk());

        // Same rules as sign-up: taken, reserved and weak are 400 with a FieldError.
        mockMvc.perform(post("/api/admin/devs").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("nickname"));
        mockMvc.perform(post("/api/admin/devs").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", "admin", "password", PASSWORD))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("nickname"));
        mockMvc.perform(post("/api/admin/devs").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", unique("fraca"), "password", "fraca"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("password"));
    }

    // Covers: ACC-11
    @Test
    void aDevHasAdminRightsButCannotTakeOverAnAdmin() throws Exception {
        UserFixture admin = fixture("chefe_g20", "USER");
        UserFixture learner = fixture(unique("aluno"), "USER");
        UserFixture dev = fixture(unique("dev"), "DEV");

        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(dev)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("DEV"));
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("ADMIN"));
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(learner)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("USER"));

        mockMvc.perform(get("/api/admin/class-progress").header(HttpHeaders.AUTHORIZATION, bearer(dev)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.learners[*].nickname").value(not(hasItem(dev.nickname()))));
        mockMvc.perform(post("/api/admin/users/{nickname}/password/reset", learner.nickname())
                        .header(HttpHeaders.AUTHORIZATION, bearer(dev)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.temporaryPassword").isString());
        mockMvc.perform(post("/api/admin/users/{nickname}/password/reset", "chefe_g20")
                        .header(HttpHeaders.AUTHORIZATION, bearer(dev)))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/admin/users/{nickname}/password/reset", dev.nickname())
                        .header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk());
    }

    // Covers: ACC-11
    @Test
    void devAccountsAreStaffNotLearnersInCountsAndSurviveTheCleanSlate() {
        UserFixture learner = fixture(unique("aluno"), "USER");
        UserFixture dev = fixture(unique("dev"), "DEV");
        long before = completions.finishedLearnersByClass().getOrDefault("hash", 0L);
        jdbc.update("insert into class_completions (user_id, lab_class) values (?, 'hash')", learner.id());
        jdbc.update("insert into class_completions (user_id, lab_class) values (?, 'hash')", dev.id());

        assertThat(completions.finishedLearnersByClass().get("hash")).isEqualTo(before + 1);

        cleanSlate.run();
        assertThat(jdbc.queryForObject("select count(*) from app_users where id = ?", Integer.class, dev.id())).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from app_users where id = ?", Integer.class, learner.id())).isZero();
    }

    // Covers: ACC-11
    @Test
    void theDatabaseOnlyStoresUserOrDevRoles() {
        UserFixture learner = fixture(unique("aluno"), "USER");
        assertThat(jdbc.queryForObject("select role from app_users where id = ?", String.class, learner.id())).isEqualTo("USER");
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                jdbc.update("update app_users set role = 'ADMIN' where id = ?", learner.id()))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    private static String unique(String prefix) {
        return prefix + "_" + UUID.randomUUID().toString().substring(0, 6);
    }

    private static String bearer(UserFixture user) {
        return "Bearer " + user.token();
    }

    private UserFixture fixture(String nickname, String role) {
        UUID sessionId;
        UUID id;
        if (jdbc.queryForObject("select count(*) from app_users where nickname_lower = ?", Integer.class, nickname) > 0) {
            id = jdbc.queryForObject("select id from app_users where nickname_lower = ?", UUID.class, nickname);
            sessionId = jdbc.queryForObject("select learner_session_id from app_users where id = ?", UUID.class, id);
        } else {
            sessionId = UUID.randomUUID();
            id = UUID.randomUUID();
            jdbc.update("insert into learner_sessions (id) values (?)", sessionId);
            jdbc.update("""
                    insert into app_users (id, learner_session_id, nickname, nickname_lower, role)
                    values (?, ?, ?, ?, ?)
                    """, id, sessionId, nickname, nickname, role);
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
