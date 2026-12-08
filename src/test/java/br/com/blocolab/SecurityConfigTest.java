package br.com.blocolab;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"blocolab.jwt.secret=" + JwtServiceTest.TEST_SECRET, "GEMINI_API_KEY="})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityConfigTest {
    @Autowired
    private MockMvc mvc;

    @Test
    void progressRequiresAuthenticationAndReturnsProblemJson() throws Exception {
        mvc.perform(get("/api/progress"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void reportsGitHubUnavailableWhenCredentialsAreMissing() throws Exception {
        mvc.perform(get("/api/auth/github/status")).andExpect(jsonPath("$.enabled").value(false));
        mvc.perform(get("/api/auth/github")).andExpect(status().isServiceUnavailable());
    }

    @Test
    void allowsPublicLoginAndStaticPages() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("incorrect_credentials"));
        mvc.perform(get("/index.html")).andExpect(status().isOk());
    }

    @Test
    void laboratorySimulatorApisReturn401WithoutASession() throws Exception {
        mvc.perform(get("/api/rea/block/default")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/rea/chain/default")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/rea/distributed/default")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/rea/hash").contentType(MediaType.APPLICATION_JSON).content("{\"text\":\"BlockLab\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/rea/chain/evaluate").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }

    // Covers: ASM-01
    @Test
    void diagnosticLaboratoryAndAssessmentApisReturn401WithoutASession() throws Exception {
        String session = "00000000-0000-0000-0000-000000000001";
        mvc.perform(post("/api/assessments/first-diagnostic")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/assessments/first-diagnostic/current")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/assessments/sessions/" + session + "/dashboard")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/assessments/sessions/" + session + "/lab-missions/hash-1")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/assessments/sessions/" + session + "/start")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/sessions/" + session)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/progress/merge").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/progress")).andExpect(status().isUnauthorized());
    }
}
