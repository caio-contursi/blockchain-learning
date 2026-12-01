package br.com.blocolab.config;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class ApiAuthInterceptor implements HandlerInterceptor {

    private static final Pattern SESSION_PATH_PATTERN = Pattern.compile(
            "^/api/(?:assessments/)?sessions/([0-9a-fA-F-]{36})(?:/.*)?$"
    );

    private final AuthService authService;

    public ApiAuthInterceptor(AuthService authService) {
        this.authService = authService;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }

        String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
        AppUserEntity user = authService.requireAuthenticatedUser(authHeader);

        // Garante isolamento estrito: cada usuário autenticado só acessa sua própria sessão no PostgreSQL
        Matcher matcher = SESSION_PATH_PATTERN.matcher(request.getRequestURI());
        if (matcher.matches()) {
            String requestedSessionId = matcher.group(1);
            if (!user.getLearnerSessionId().toString().equalsIgnoreCase(requestedSessionId)) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN, "Acesso negado à sessão de outro usuário."
                );
            }
        }

        request.setAttribute("authenticatedUser", user);
        return true;
    }
}
