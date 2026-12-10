package br.com.blocolab.config;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.AdminAccess;
import br.com.blocolab.service.AuthService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.List;

public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private final AuthService authService;
    private final AdminAccess adminAccess;

    public JwtAuthenticationFilter(AuthService authService, AdminAccess adminAccess) {
        this.authService = authService;
        this.adminAccess = adminAccess;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.regionMatches(true, 0, "Bearer ", 0, 7)) {
            authenticate(header, request);
        }
        chain.doFilter(request, response);
    }

    private void authenticate(String header, HttpServletRequest request) {
        AppUserEntity user;
        try {
            user = authService.requireAuthenticatedUser(header);
        } catch (ResponseStatusException failure) {
            if (failure.getStatusCode() != HttpStatus.UNAUTHORIZED) {
                throw failure;
            }
            return;
        }
        var context = SecurityContextHolder.createEmptyContext();
        var authorities = adminAccess.isAdmin(user) ? List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
                : adminAccess.isDev(user) ? List.of(new SimpleGrantedAuthority("ROLE_DEV"))
                : List.<SimpleGrantedAuthority>of();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(user, null, authorities));
        SecurityContextHolder.setContext(context);
        request.setAttribute("authenticatedUser", user);
    }
}
