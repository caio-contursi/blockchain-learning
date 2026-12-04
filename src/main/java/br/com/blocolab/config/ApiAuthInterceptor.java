package br.com.blocolab.config;

import br.com.blocolab.domain.AppUserEntity;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;

import java.util.Map;

@Component
public class ApiAuthInterceptor implements HandlerInterceptor {

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }

        AppUserEntity user = (AppUserEntity) request.getAttribute("authenticatedUser");

        // Garante isolamento estrito: cada usuário autenticado só acessa sua própria sessão no PostgreSQL
        Object variables = request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        if (variables instanceof Map<?, ?> pathVariables
                && pathVariables.get("sessionId") instanceof String requestedSessionId
                && !user.getLearnerSessionId().toString().equalsIgnoreCase(requestedSessionId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acesso negado à sessão de outro usuário.");
        }

        return true;
    }
}
