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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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

    // Covers: ACC-03
    @Test
    void laboratorySimulatorApisAnswerVisitorsWithoutASession() throws Exception {
        for (String lab : java.util.List.of("block", "chain", "distributed", "tokens", "coinbase")) {
            mvc.perform(get("/api/rea/" + lab + "/default")).andExpect(status().isOk());
        }
        mvc.perform(post("/api/rea/hash").contentType(MediaType.APPLICATION_JSON).content("{\"text\":\"BlockLab\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hash").isString());
        mvc.perform(post("/api/rea/block/inspect").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"blockNumber\":1,\"nonce\":0,\"data\":\"BlockLab\",\"difficulty\":1}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/rea/block/mine").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"blockNumber\":1,\"data\":\"BlockLab\",\"difficulty\":1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true));
    }

    // Covers: ACC-03
    @Test
    void accountAndGatedApisStillNeedASessionNextToThePublicLab() throws Exception {
        mvc.perform(get("/api/lab-classes/completed")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/lab-classes/lesson1/completion")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/account")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/admin/class-progress")).andExpect(status().isUnauthorized());
    }

    // Covers: PLT-07
    @Test
    void oversizedSimulatorRequestsAreRejected() throws Exception {
        mvc.perform(post("/api/rea/chain/evaluate").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        String blocks = String.join(",", java.util.Collections.nCopies(13,
                "{\"blockNumber\":1,\"nonce\":0,\"previousHash\":\"0\",\"data\":\"x\"}"));
        mvc.perform(post("/api/rea/chain/mine").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"blocks\":[" + blocks + "],\"targetIndex\":0,\"cascade\":true,\"difficulty\":4}"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        mvc.perform(post("/api/rea/hash").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"text\":\"" + "a".repeat(5_001) + "\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/rea/block/mine").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"blockNumber\":1,\"data\":\"" + "a".repeat(2_001) + "\",\"difficulty\":4}"))
                .andExpect(status().isBadRequest());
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
