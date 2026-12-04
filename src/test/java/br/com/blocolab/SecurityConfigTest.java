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
}
