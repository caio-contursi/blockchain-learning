package br.com.blocolab.config;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Goal 20: Swagger UI and the OpenAPI spec exist only on the docs port. */
@SpringBootTest(properties = {
        "GEMINI_API_KEY=",
        "blocolab.jwt.secret=test-only-secret-for-blocklab-jwt-checks",
        "blocolab.swagger.port=8088"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApiDocsPortTest {
    @Autowired private MockMvc mockMvc;

    private static RequestPostProcessor port(int port) {
        return request -> {
            request.setLocalPort(port);
            request.setServerPort(port);
            return request;
        };
    }

    // Covers: API-01
    @Test
    void theSpecOnTheDocsPortListsAuthAdminAndLabEndpointsWithBearerAuth() throws Exception {
        String spec = mockMvc.perform(get("/v3/api-docs").with(port(8088)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.scheme").value("bearer"))
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.bearerFormat").value("JWT"))
                .andExpect(jsonPath("$.paths['/api/admin/devs'].post.responses['201']").exists())
                .andExpect(jsonPath("$.paths['/api/auth/login'].post").exists())
                .andExpect(jsonPath("$.paths['/api/auth/register'].post").exists())
                .andExpect(jsonPath("$.paths['/api/auth/me'].get").exists())
                .andExpect(jsonPath("$.paths['/api/rea/hash'].post").exists())
                .andReturn().getResponse().getContentAsString();
        assertThat(spec).contains("DevAccount").contains("AuthResponse").doesNotContain("/api/progress");

        mockMvc.perform(get("/swagger-ui/index.html").with(port(8088))).andExpect(status().isOk());
        mockMvc.perform(get("/swagger-ui").with(port(8088))).andExpect(status().is3xxRedirection());
        mockMvc.perform(get("/api/status").with(port(8088))).andExpect(status().isOk());
    }

    // Covers: API-01
    @Test
    void theAppPortHasNoSwaggerAndTheDocsPortServesNoSite() throws Exception {
        for (String path : new String[]{"/swagger-ui", "/swagger-ui.html", "/swagger-ui/index.html",
                "/v3/api-docs", "/v3/api-docs/swagger-config", "/v3/api-docs.yaml"}) {
            mockMvc.perform(get(path).with(port(8080))).andExpect(status().isNotFound());
            // A Host header that names the docs port changes nothing: the connector's port decides.
            mockMvc.perform(get(path).with(port(8080)).header("Host", "localhost:8088")).andExpect(status().isNotFound());
        }
        mockMvc.perform(get("/").with(port(8088))).andExpect(status().isNotFound());
        mockMvc.perform(get("/index.html").with(port(8088))).andExpect(status().isNotFound());
        mockMvc.perform(get("/actuator/health").with(port(8088))).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/status").with(port(8080))).andExpect(status().isOk());
    }
}
