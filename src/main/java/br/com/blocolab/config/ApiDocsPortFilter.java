package br.com.blocolab.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Keeps the two ports apart (Goal 20, API-01). Swagger UI and the OpenAPI spec answer only on the docs port;
 * the docs port answers only those and /api/**. The port is the connector's local port, never the Host header,
 * so a request to :8080 cannot claim to be on :8088.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class ApiDocsPortFilter extends OncePerRequestFilter {
    private final int docsPort;

    public ApiDocsPortFilter(@Value("${blocolab.swagger.port:8088}") int docsPort) {
        this.docsPort = docsPort;
    }

    static boolean isDocsPath(String path) {
        return path.startsWith("/swagger-ui") || path.startsWith("/v3/api-docs");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        boolean onDocsPort = docsPort > 0 && request.getLocalPort() == docsPort;
        boolean docsPath = isDocsPath(path);
        if (docsPath != onDocsPort && !(onDocsPort && path.startsWith("/api/"))) {
            response.sendError(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        chain.doFilter(request, response);
    }
}
