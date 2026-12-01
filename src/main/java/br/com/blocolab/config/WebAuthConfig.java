package br.com.blocolab.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebAuthConfig implements WebMvcConfigurer {

    private final ApiAuthInterceptor apiAuthInterceptor;

    public WebAuthConfig(ApiAuthInterceptor apiAuthInterceptor) {
        this.apiAuthInterceptor = apiAuthInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(apiAuthInterceptor)
                .addPathPatterns(
                        "/api/assessments/**",
                        "/api/progress/**",
                        "/api/account",
                        "/api/account/**",
                        "/api/sessions/**",
                        "/api/blockchain/**",
                        "/api/curriculum"
                )
                .excludePathPatterns(
                        "/api/auth/**",
                        "/api/status"
                );
    }
}
