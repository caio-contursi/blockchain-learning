package br.com.blocolab.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.apache.catalina.connector.Connector;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.web.embedded.tomcat.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Goal 20 (API-01): Swagger UI and the OpenAPI spec for developers. They are served on a second Tomcat
 * connector (blocolab.swagger.port, 8088 by default) and nowhere else; see {@link ApiDocsPortFilter}.
 */
@Configuration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class ApiDocsConfig {
    public static final String BEARER = "bearerAuth";

    @Bean
    OpenAPI blockLabOpenApi() {
        return new OpenAPI()
                .info(new Info().title("BlockLab API").version("1.0")
                        .description("Sign-up, sign-in, Dev accounts and the Lab simulators. "
                                + "Log in, copy the token and press Authorize to call the protected endpoints."))
                .components(new Components().addSecuritySchemes(BEARER, new SecurityScheme()
                        .type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")))
                .addSecurityItem(new SecurityRequirement().addList(BEARER));
    }

    @Bean
    WebServerFactoryCustomizer<TomcatServletWebServerFactory> apiDocsConnector(
            @Value("${blocolab.swagger.port:8088}") int port) {
        return factory -> {
            if (port <= 0) return;
            Connector connector = new Connector(TomcatServletWebServerFactory.DEFAULT_PROTOCOL);
            connector.setPort(port);
            factory.addAdditionalTomcatConnectors(connector);
        };
    }
}
