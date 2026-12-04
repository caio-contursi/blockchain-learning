package br.com.blocolab;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "blocolab.jwt.secret=" + JwtServiceTest.TEST_SECRET,
        "blocolab.auth.github.client-id=test-client",
        "blocolab.auth.github.client-secret=test-secret",
        "GEMINI_API_KEY="
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(GitHubAuthIntegrationTest.GitHubStub.class)
class GitHubAuthIntegrationTest {
    private static final String EMAIL = "github-new@example.test";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired MockRestServiceServer github;

    @AfterEach
    void verifyGitHubRequests() {
        github.verify();
        github.reset();
    }

    @Test
    void createsAccountFromVerifiedPrimaryEmailAndIssuesLoggedRevocableJwt() throws Exception {
        String bearer = signInThroughGitHub("""
                [{"email":"github-secondary@example.test","primary":false,"verified":true},
                 {"email":"github-new@example.test","primary":true,"verified":true}]
                """);
        mvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isOk()).andExpect(jsonPath("$.email").value(EMAIL))
                .andExpect(jsonPath("$.nickname").value("octo-learner"));
        mvc.perform(get("/api/account/activity").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].action").value("AUTH_LOGIN"));
        mvc.perform(post("/api/auth/logout").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void linksExistingAccountAndPreservesPasswordLogin() throws Exception {
        String email = "github-existing@example.test";
        String password = "L0cal!Learner-2026";
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content("""
                {"email":"github-existing@example.test","fullName":"Existing Learner",
                 "nickname":"existing_github","password":"L0cal!Learner-2026"}
                """)).andExpect(status().isAccepted());
        String expectedId = passwordLogin(email, password);
        String bearer = signInThroughGitHub("""
                [{"email":"GITHUB-EXISTING@example.test","primary":true,"verified":true}]
                """);
        mvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(expectedId))
                .andExpect(jsonPath("$.nickname").value("existing_github"));
        assertThat(passwordLogin(email, password)).isEqualTo(expectedId);
    }

    @Test
    void rejectsMismatchedStateBeforeContactingGitHub() throws Exception {
        Flow flow = begin();
        mvc.perform(get("/api/auth/github/callback").param("code", "example-code")
                        .param("state", "f".repeat(64)).cookie(flow.cookie()))
                .andExpect(redirectedUrl("/#github-sign-in-error"));
    }

    @Test
    void rejectsUnverifiedPrimaryEvenWithVerifiedSecondary() throws Exception {
        Flow flow = begin();
        expectGitHub("""
                [{"email":"unverified@example.test","primary":true,"verified":false},
                 {"email":"verified-secondary@example.test","primary":false,"verified":true}]
                """);
        mvc.perform(get("/api/auth/github/callback").param("code", "example-code")
                        .param("state", flow.state()).cookie(flow.cookie()))
                .andExpect(redirectedUrl("/#github-sign-in-error"));
    }

    private String signInThroughGitHub(String emails) throws Exception {
        Flow flow = begin();
        expectGitHub(emails);
        var callback = mvc.perform(get("/api/auth/github/callback").param("code", "example-code")
                        .param("state", flow.state()).cookie(flow.cookie()))
                .andExpect(redirectedUrl("/#github-sign-in")).andReturn().getResponse();
        Cookie session = findCookie(callback.getHeaders(HttpHeaders.SET_COOKIE), "blocklab_github_session");
        mvc.perform(post("/api/auth/github/session").cookie(session)).andExpect(status().isForbidden());
        var result = mvc.perform(post("/api/auth/github/session")
                        .header("X-BlockLab-OAuth", "github").cookie(session))
                .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(result.getHeader(HttpHeaders.SET_COOKIE)).contains("Max-Age=0");
        String token = json.readTree(result.getContentAsString()).get("token").asText();
        assertThat(token.split("\\.")).hasSize(3);
        return "Bearer " + token;
    }

    private Flow begin() throws Exception {
        mvc.perform(get("/api/auth/github/status")).andExpect(jsonPath("$.enabled").value(true));
        var response = mvc.perform(get("/api/auth/github")).andExpect(status().isSeeOther())
                .andReturn().getResponse();
        var uri = UriComponentsBuilder.fromUriString(response.getHeader(HttpHeaders.LOCATION)).build();
        assertThat(uri.getHost()).isEqualTo("github.com");
        assertThat(uri.getQueryParams().getFirst("code_challenge_method")).isEqualTo("S256");
        Cookie stateCookie = findCookie(response.getHeaders(HttpHeaders.SET_COOKIE), "blocklab_github_state");
        return new Flow(uri.getQueryParams().getFirst("state"), stateCookie);
    }

    private String passwordLogin(String email, String password) throws Exception {
        var response = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.createObjectNode().put("email", email).put("password", password).toString()))
                .andExpect(status().isOk()).andReturn().getResponse();
        return json.readTree(response.getContentAsString()).at("/user/id").asText();
    }

    private void expectGitHub(String emails) {
        github.expect(requestTo("https://github.com/login/oauth/access_token")).andExpect(method(HttpMethod.POST))
                .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.content()
                        .string(containsString("code_verifier=")))
                .andRespond(withSuccess("{\"access_token\":\"fixture-provider-token\"}", MediaType.APPLICATION_JSON));
        github.expect(requestTo("https://api.github.com/user"))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer fixture-provider-token"))
                .andRespond(withSuccess("{\"login\":\"octo-learner\",\"name\":\"Octo Learner\"}", MediaType.APPLICATION_JSON));
        github.expect(requestTo("https://api.github.com/user/emails"))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer fixture-provider-token"))
                .andRespond(withSuccess(emails, MediaType.APPLICATION_JSON));
    }

    private static Cookie findCookie(java.util.Collection<String> headers, String name) {
        String value = headers.stream().filter(header -> header.startsWith(name + "=")).findFirst().orElseThrow();
        assertThat(value).contains("HttpOnly");
        return new Cookie(name, value.substring(name.length() + 1, value.indexOf(';')));
    }

    private record Flow(String state, Cookie cookie) {}

    @TestConfiguration
    static class GitHubStub {
        private final RestClient.Builder builder = RestClient.builder();

        @Bean
        MockRestServiceServer mockGitHub() {
            return MockRestServiceServer.bindTo(builder).build();
        }

        @Bean
        RestClient.Builder restClientBuilder(MockRestServiceServer server) {
            return builder;
        }
    }
}
