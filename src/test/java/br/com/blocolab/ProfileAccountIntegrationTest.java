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

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Goal 23 (ACC-14): the owner edits nickname, optional email, password and photo on the profile. */
@SpringBootTest(properties = {
        "GEMINI_API_KEY=",
        "blocolab.jwt.secret=" + JwtServiceTest.TEST_SECRET,
        "BLOCKLAB_ADMIN_NICKNAMES=Prof_Lock",
        "blocolab.auth.email-login-enabled=true",
        "blocolab.auth.github-enabled=false"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ProfileAccountIntegrationTest {
    private static final String PASSWORD = "Turma#Segura7";
    private static final String NEW_PASSWORD = "Outra#Chave84";
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 'I', 'H', 'D', 'R'};
    private static final byte[] WEBP = {'R', 'I', 'F', 'F', 4, 0, 0, 0, 'W', 'E', 'B', 'P', 'V', 'P', '8', ' '};

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;

    // Covers: ACC-14
    @Test
    void acc14OwnerChangesNicknameEmailAndPasswordAndTheyLastAfterSigningInAgain() throws Exception {
        String nickname = "perfil_" + suffix();
        String token = registerAndLogin(nickname);
        String renamed = "novo_" + suffix();

        mvc.perform(patch("/api/account/profile").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", renamed))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.nickname").value(renamed));

        mvc.perform(patch("/api/account/email").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("currentPassword", "Errada#Senha9", "email", "a@example.test"))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("currentPassword"));
        mvc.perform(patch("/api/account/email").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("currentPassword", PASSWORD, "email", "not-an-email"))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("email"));
        String email = renamed + "@Example.test";
        mvc.perform(patch("/api/account/email").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("currentPassword", PASSWORD, "email", "  " + email + " "))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.email").value(email.toLowerCase()))
                .andExpect(header().string("Cache-Control", "no-store"));

        mvc.perform(post("/api/account/password").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("currentPassword", PASSWORD, "newPassword", NEW_PASSWORD))))
                .andExpect(status().isNoContent());

        String again = "Bearer " + login(renamed, NEW_PASSWORD).path("token").asText();
        mvc.perform(get("/api/auth/me").header("Authorization", again))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nickname").value(renamed))
                .andExpect(jsonPath("$.email").value(email.toLowerCase()));

        // Someone else cannot take the address.
        String other = registerAndLogin("outro_" + suffix());
        mvc.perform(patch("/api/account/email").header("Authorization", other).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("currentPassword", PASSWORD, "email", email))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.field").value("email"));

        // A blank email clears it and is stored as NULL, never "".
        mvc.perform(patch("/api/account/email").header("Authorization", again).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("currentPassword", NEW_PASSWORD, "email", "  "))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.email").doesNotExist());
        assertThat(jdbc.queryForObject("select count(*) from app_users where nickname_lower = ? and email is null and email_lower is null",
                Integer.class, renamed)).isEqualTo(1);

        mvc.perform(patch("/api/account/email").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("currentPassword", PASSWORD, "email", "x@example.test"))))
                .andExpect(status().isUnauthorized());
    }

    // Covers: ACC-14
    @Test
    void acc14PhotoIsOwnerOnlyCheckedByContentAndRemovedWithTheAccount() throws Exception {
        String owner = registerAndLogin("foto_" + suffix());
        String other = registerAndLogin("vizinho_" + suffix());

        mvc.perform(get("/api/account/photo").header("Authorization", owner)).andExpect(status().isNotFound());
        mvc.perform(put("/api/account/photo").header("Authorization", owner).contentType(MediaType.IMAGE_PNG).content(PNG))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/account/photo").header("Authorization", owner))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "image/png"))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().bytes(PNG));

        // No user id in the path: another account only ever sees its own (empty) photo.
        mvc.perform(get("/api/account/photo").header("Authorization", other)).andExpect(status().isNotFound());
        mvc.perform(get("/api/account/photo")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/account/photo").contentType(MediaType.IMAGE_PNG).content(PNG)).andExpect(status().isUnauthorized());

        // The declared type does not matter; the bytes do.
        mvc.perform(put("/api/account/photo").header("Authorization", owner).contentType(MediaType.IMAGE_PNG)
                        .content("<svg xmlns='http://www.w3.org/2000/svg'/>".getBytes(StandardCharsets.UTF_8)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.rules[0]").value("photo.type"));
        mvc.perform(put("/api/account/photo").header("Authorization", owner).contentType(MediaType.IMAGE_GIF)
                        .content("GIF89a".getBytes(StandardCharsets.US_ASCII)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.rules[0]").value("photo.type"));
        byte[] tooLarge = Arrays.copyOf(PNG, 1024 * 1024 + 1);
        mvc.perform(put("/api/account/photo").header("Authorization", owner).contentType(MediaType.IMAGE_PNG).content(tooLarge))
                .andExpect(status().isPayloadTooLarge()).andExpect(jsonPath("$.rules[0]").value("photo.tooLarge"));

        mvc.perform(put("/api/account/photo").header("Authorization", owner).contentType("image/webp")
                        .content(Arrays.copyOf(WEBP, 12)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.rules[0]").value("photo.type"));
        mvc.perform(put("/api/account/photo").header("Authorization", owner).contentType("image/webp").content(WEBP))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/account/photo").header("Authorization", owner))
                .andExpect(status().isOk()).andExpect(header().string("Content-Type", "image/webp"));
        mvc.perform(delete("/api/account/photo").header("Authorization", owner)).andExpect(status().isNoContent());
        mvc.perform(get("/api/account/photo").header("Authorization", owner)).andExpect(status().isNotFound());

        mvc.perform(put("/api/account/photo").header("Authorization", owner).contentType(MediaType.IMAGE_JPEG)
                        .content(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 16}))
                .andExpect(status().isNoContent());
        UUID ownerId = UUID.fromString(json.readTree(mvc.perform(get("/api/auth/me").header("Authorization", owner))
                .andReturn().getResponse().getContentAsString()).path("id").asText());
        mvc.perform(delete("/api/account").header("Authorization", owner)).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select count(*) from profile_photos where user_id = ?", Integer.class, ownerId)).isZero();
    }

    // Covers: ACC-14
    @Test
    void acc14EnvListedAdminKeepsTheAdminNicknameButMayChangeItsCase() throws Exception {
        String provisional = "docente_" + suffix();
        registerAndLogin(provisional);
        jdbc.update("update app_users set nickname = 'Prof_Lock', nickname_lower = 'prof_lock' where nickname_lower = ?", provisional);
        String admin = "Bearer " + login("prof_lock", PASSWORD).path("token").asText();

        mvc.perform(patch("/api/account/profile").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", "fugitivo_" + suffix()))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.rules[0]").value("nickname.adminLocked"));
        mvc.perform(patch("/api/account/profile").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", "PROF_lock"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("ADMIN"));
        mvc.perform(get("/api/auth/me").header("Authorization", admin)).andExpect(jsonPath("$.role").value("ADMIN"));

        // A learner still cannot take an Admin-listed nickname.
        String learner = registerAndLogin("aluno_" + suffix());
        mvc.perform(patch("/api/account/profile").header("Authorization", learner).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", "Prof_Lock"))))
                .andExpect(status().isBadRequest());
    }

    private String registerAndLogin(String nickname) throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname, "password", PASSWORD))))
                .andExpect(status().isAccepted());
        return "Bearer " + login(nickname, PASSWORD).path("token").asText();
    }

    // Covers: ACC-14
    @Test
    void acc14ProfileUpdateWithoutFullNameKeepsTheStoredName() throws Exception {
        String nickname = "nome_" + suffix();
        String token = registerAndLogin(nickname);
        mvc.perform(patch("/api/account/profile").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("fullName", "Ana Souza", "nickname", nickname))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.fullName").value("Ana Souza"));
        mvc.perform(patch("/api/account/profile").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.fullName").value("Ana Souza"));
        mvc.perform(patch("/api/account/profile").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("fullName", " ", "nickname", nickname))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.fullName").doesNotExist());
    }

    private JsonNode login(String nickname, String password) throws Exception {
        var result = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nickname", nickname, "password", password))))
                .andExpect(status().isOk()).andReturn();
        return json.readTree(result.getResponse().getContentAsString());
    }

    private static String suffix() {
        return UUID.randomUUID().toString().substring(0, 6);
    }
}
