package br.com.blocolab.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

/**
 * The Lab simulators are public (Goal 19), so each client address gets two per-minute budgets for
 * {@code POST /api/rea/**}: a tight one for mining, which can run millions of hashes, and a loose one
 * for hashing and evaluation, which the Lab sends on every keystroke.
 */
@Component
public class ReaRateLimitFilter extends OncePerRequestFilter {
    public static final String CODE = "REA_RATE_LIMITED";
    static final int MAX_KEYS = 10_000;
    private static final Duration WINDOW = Duration.ofMinutes(1);

    private final int minePerMinute;
    private final int otherPerMinute;
    private final ObjectMapper mapper;
    private final Clock clock;
    private final Map<String, Window> windows = new HashMap<>();

    @Autowired
    public ReaRateLimitFilter(@Value("${blocolab.rea.mine-per-minute:40}") int minePerMinute,
                              @Value("${blocolab.rea.other-per-minute:1200}") int otherPerMinute,
                              ObjectMapper mapper) {
        this(minePerMinute, otherPerMinute, mapper, Clock.systemUTC());
    }

    ReaRateLimitFilter(int minePerMinute, int otherPerMinute, ObjectMapper mapper, Clock clock) {
        this.minePerMinute = minePerMinute;
        this.otherPerMinute = otherPerMinute;
        this.mapper = mapper;
        this.clock = clock;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !"POST".equals(request.getMethod()) || !request.getRequestURI().startsWith("/api/rea/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        boolean mining = request.getRequestURI().endsWith("/mine");
        String key = (mining ? "mine:" : "other:") + request.getRemoteAddr();
        if (!allow(key, mining ? minePerMinute : otherPerMinute, clock.instant())) {
            ProblemDetail detail = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS,
                    "Muitas requisições ao simulador. Aguarde um minuto e tente de novo.");
            detail.setTitle("Muitas requisições");
            detail.setProperty("code", CODE);
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader("Retry-After", String.valueOf(WINDOW.toSeconds()));
            response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            mapper.writeValue(response.getOutputStream(), detail);
            return;
        }
        chain.doFilter(request, response);
    }

    synchronized boolean allow(String key, int limit, Instant now) {
        Window window = windows.get(key);
        if (window == null || !window.until.isAfter(now)) {
            if (window == null && windows.size() >= MAX_KEYS) {
                windows.values().removeIf(w -> !w.until.isAfter(now));
                if (windows.size() >= MAX_KEYS) return false;
            }
            window = new Window(now.plus(WINDOW));
            windows.put(key, window);
        }
        if (window.count >= limit) return false;
        window.count++;
        return true;
    }

    private static final class Window {
        private final Instant until;
        private int count;

        private Window(Instant until) {
            this.until = until;
        }
    }
}
