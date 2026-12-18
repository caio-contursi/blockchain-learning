package br.com.blocolab;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Default configuration: nickname + password only; email and GitHub sign-in are switched off. */
@SpringBootTest(properties = {
        "GEMINI_API_KEY=",
        "blocolab.jwt.secret=" + JwtServiceTest.TEST_SECRET,
        "BLOCKLAB_ADMIN_NICKNAMES= Prof_Reset , Reserved_Prof ",
        "blocolab.auth.email-login-enabled=false",
        "blocolab.auth.github-enabled=false"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NicknameAuthIntegrationTest {
    private static final String PASSWORD = "Turma#Segura7";

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;

    // Covers: ACC-06
    @Test
    void shouldSignUpWithNicknameAndPasswordAndLogInAtOnce() throws Exception {
        String nickname = "colega_" + UUID.randomUUID().toString().substring(0, 6);
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname, "password", PASSWORD))))
                .andExpect(status().isAccepted());

        MvcResult login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname.toUpperCase(), "password", PASSWORD))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.nickname").value(nickname))
                .andExpect(jsonPath("$.token").isString())
                .andReturn();
        JsonNode body = json.readTree(login.getResponse().getContentAsString());
        assertThat(body.path("user").path("email").isNull()).isTrue();
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + body.path("token").asText()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.nickname").value(nickname));

        assertThat(jdbc.queryForObject("select email from app_users where nickname_lower = ?", String.class, nickname)).isNull();
    }

    @Test
    void shouldAnswerWrongNicknameAndWrongPasswordWithTheSameError() throws Exception {
        String nickname = "colega_" + UUID.randomUUID().toString().substring(0, 6);
        register(nickname);
        String wrongPassword = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname, "password", "Errada#Senha9"))))
                .andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        String wrongNickname = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", "ninguem_" + nickname, "password", PASSWORD))))
                .andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        assertThat(wrongNickname).isEqualTo(wrongPassword);
    }

    @Test
    void shouldRejectTakenWeakAndReservedCredentials() throws Exception {
        String nickname = "colega_" + UUID.randomUUID().toString().substring(0, 6);
        register(nickname);
        expectRejected(nickname.toUpperCase(), PASSWORD, "nickname", "nickname.taken");
        expectRejected("novo_" + nickname, "fraca", "password", "password.minLength");
        expectRejected("root", PASSWORD, "nickname", "nickname.reserved");
    }

    @Test
    void shouldRefuseEmailAndGitHubSignInByDefault() throws Exception {
        mvc.perform(get("/api/auth/config")).andExpect(status().isOk())
                .andExpect(jsonPath("$.emailLoginEnabled").value(false))
                .andExpect(jsonPath("$.githubEnabled").value(false));
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("fullName", "Conta Teste", "nickname", "email_user",
                                "email", "someone@example.test", "password", PASSWORD))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.rules[0]").value("email.disabled"));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", "someone@example.test", "password", PASSWORD))))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/password/forgot").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"someone@example.test\"}")).andExpect(status().isNotFound());
        mvc.perform(get("/api/auth/github")).andExpect(status().isNotFound());
        mvc.perform(get("/api/auth/github/status")).andExpect(jsonPath("$.enabled").value(false));
    }

    @Test
    void legacyEmailAccountKeepsItsNicknameAndPassword() throws Exception {
        String nickname = "legado_" + UUID.randomUUID().toString().substring(0, 6);
        register(nickname);
        String email = nickname + "@example.test";
        jdbc.update("update app_users set email = ?, email_lower = ? where nickname_lower = ?", email, email, nickname);

        JsonNode session = login(nickname.toUpperCase(java.util.Locale.ROOT), PASSWORD);
        assertThat(session.path("user").path("email").asText()).isEqualTo(email);
        assertThat(session.path("user").path("nickname").asText()).isEqualTo(nickname);
    }

    @Test
    void classCompletionIsPrivateIdempotentAndUnlocksTheTest() throws Exception {
        String nickname = "turma_" + UUID.randomUUID().toString().substring(0, 6);
        register(nickname);
        completeFirstDiagnostic(nickname);
        JsonNode student = login(nickname, PASSWORD);
        String studentToken = "Bearer " + student.path("token").asText();
        String completion = "/api/lab-classes/hash/completion";

        mvc.perform(put(completion)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/class-tests/hash").header("Authorization", studentToken))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/lab-classes/unknown/completion").header("Authorization", studentToken))
                .andExpect(status().isNotFound());
        mvc.perform(put(completion).header("Authorization", studentToken)).andExpect(status().isNoContent());
        mvc.perform(put(completion).header("Authorization", studentToken)).andExpect(status().isNoContent());

        mvc.perform(get("/api/lab-classes/completed").header("Authorization", studentToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.finishedClasses.length()").value(1))
                .andExpect(jsonPath("$.finishedClasses[0]").value("hash"));
        mvc.perform(post("/api/class-tests/hash").header("Authorization", studentToken))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("""
                select count(*) from activity_log where action = 'LAB_CLASS_FINISHED' and user_id = ?
                """, Integer.class, UUID.fromString(student.path("user").path("id").asText()))).isEqualTo(1);

        String other = "outra_" + UUID.randomUUID().toString().substring(0, 6);
        register(other);
        completeFirstDiagnostic(other);
        String otherToken = "Bearer " + login(other, PASSWORD).path("token").asText();
        mvc.perform(get("/api/lab-classes/completed").header("Authorization", otherToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.finishedClasses").isEmpty());

        jdbc.update("update app_users set nickname = ?, nickname_lower = ? where nickname_lower = ?",
                "Reserved_Prof", "reserved_prof", other);
        completeFirstDiagnostic("reserved_prof");
        String adminToken = "Bearer " + login("reserved_prof", PASSWORD).path("token").asText();
        var reportBefore = mvc.perform(get("/api/admin/class-progress").header("Authorization", adminToken))
                .andExpect(status().isOk()).andReturn();
        int finishedBefore = json.readTree(reportBefore.getResponse().getContentAsString())
                .path("finishedClasses").path("hash").asInt();
        assertThat(finishedBefore).isPositive();
        mvc.perform(put(completion).header("Authorization", adminToken)).andExpect(status().isNoContent());
        mvc.perform(get("/api/admin/class-progress").header("Authorization", adminToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.finishedClasses.hash").value(finishedBefore));
    }

    @Test
    void onlyConfiguredAdminsCanResetAPasswordAndTheResetRevokesSessions() throws Exception {
        String nickname = "reset_" + UUID.randomUUID().toString().substring(0, 6);
        expectRejected("Reserved_Prof", PASSWORD, "nickname", "nickname.reserved");

        register(nickname);
        JsonNode student = login(nickname, PASSWORD);
        String studentToken = "Bearer " + student.path("token").asText();
        String resetPath = "/api/admin/users/" + nickname + "/password/reset";

        mvc.perform(post(resetPath)).andExpect(status().isUnauthorized());
        mvc.perform(post(resetPath).header("Authorization", studentToken)).andExpect(status().isForbidden());

        String provisionalNickname = "docente_" + UUID.randomUUID().toString().substring(0, 6);
        register(provisionalNickname);
        jdbc.update("update app_users set nickname = ?, nickname_lower = ? where nickname_lower = ?",
                "Prof_Reset", "prof_reset", provisionalNickname);
        JsonNode admin = login("prof_reset", PASSWORD);
        String adminToken = "Bearer " + admin.path("token").asText();
        mvc.perform(post("/api/admin/users/sem_conta/password/reset").header("Authorization", adminToken))
                .andExpect(status().isNotFound());

        String response = mvc.perform(post(resetPath).header("Authorization", adminToken))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                        .string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsString();
        String temporaryPassword = json.readTree(response).path("temporaryPassword").asText();
        assertThat(temporaryPassword).hasSize(20);

        mvc.perform(get("/api/auth/me").header("Authorization", studentToken))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname, "password", PASSWORD))))
                .andExpect(status().isUnauthorized());
        assertThat(login(nickname, temporaryPassword).path("user").path("id").asText())
                .isEqualTo(student.path("user").path("id").asText());

        assertThat(jdbc.queryForMap("""
                select entity_id, details from activity_log
                where action = 'AUTH_ADMIN_PASSWORD_RESET' and user_id = ?
                """, UUID.fromString(admin.path("user").path("id").asText())))
                .containsEntry("entity_id", student.path("user").path("id").asText())
                .containsEntry("details", null);
    }

    // Covers: ACC-14 (with email sign-in off, a new email is refused and a blank one is stored as NULL)
    @Test
    void acc14EmailSignInOffRefusesANewEmailButClearsToNull() throws Exception {
        String nickname = "semmail_" + UUID.randomUUID().toString().substring(0, 6);
        register(nickname);
        String token = "Bearer " + login(nickname, PASSWORD).path("token").asText();
        mvc.perform(patch("/api/account/email").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("currentPassword", PASSWORD, "email", nickname + "@example.test"))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.rules[0]").value("email.disabled"));
        mvc.perform(patch("/api/account/email").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("currentPassword", PASSWORD, "email", ""))))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select count(*) from app_users where nickname_lower = ? and email is null and email_lower is null",
                Integer.class, nickname)).isEqualTo(1);
    }

    private JsonNode login(String nickname, String password) throws Exception {
        var result = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname, "password", password))))
                .andExpect(status().isOk()).andReturn();
        return json.readTree(result.getResponse().getContentAsString());
    }

    private void register(String nickname) throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("nickname", nickname, "password", PASSWORD)))).andExpect(status().isAccepted());
    }

    private void completeFirstDiagnostic(String nickname) {
        UUID sessionId = jdbc.queryForObject("select learner_session_id from app_users where nickname_lower = ?",
                UUID.class, nickname.toLowerCase(java.util.Locale.ROOT));
        jdbc.update("""
                insert into assessment_runs (id, session_id, assessment_type, target_level, status, questions_json,
                    total_questions, answered_count, correct_count, score_percent, level_before, level_after)
                values (?, ?, 'FIRST_DIAGNOSTIC', 1, 'COMPLETED', '[]', 40, 40, 30, 75, 1, 2)
                """, UUID.randomUUID(), sessionId);
    }

    private void expectRejected(String nickname, String password, String field, String rule) throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname, "password", password))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value(field))
                .andExpect(jsonPath("$.rules[0]").value(rule));
    }
}
